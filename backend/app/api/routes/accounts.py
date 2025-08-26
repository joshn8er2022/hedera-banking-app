

from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from sqlalchemy.orm import selectinload
from sqlalchemy.exc import IntegrityError
from typing import List
from app.core.database import get_db
from app.models import User, BankAccount
from app.schemas import BankAccountCreate, BankAccountResponse, SuccessResponse, ErrorResponse
from app.api.routes.auth import get_current_user
from app.services.hedera_mock import hedera_service
from app.services.security import encrypt_private_key, sanitize_input
from app.core.config import settings
import logging

# Configure logging
logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/create", response_model=SuccessResponse)
async def create_bank_account(
    account_data: BankAccountCreate,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new bank account on Hedera network"""
    try:
        # Check if user has reached account limit (max 5 accounts per user)
        result = await db.execute(
            select(BankAccount).where(BankAccount.user_id == current_user.id)
        )
        existing_accounts = result.scalars().all()
        
        if len(existing_accounts) >= 5:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Maximum number of accounts (5) reached"
            )
        
        # Create account on mock Hedera network
        logger.info(f"Creating Hedera account for user: {current_user.email}")
        hedera_result = await hedera_service.create_account(current_user.email)
        
        if not hedera_result.get("success"):
            error_msg = hedera_result.get("error", "Unknown error")
            logger.error(f"Hedera account creation failed: {error_msg}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to create Hedera account: {error_msg}"
            )
        
        # Validate Hedera response
        required_fields = ["account_id", "private_key", "initial_balance"]
        for field in required_fields:
            if field not in hedera_result:
                logger.error(f"Missing field in Hedera response: {field}")
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Invalid response from Hedera network"
                )
        
        # Encrypt and store private key
        try:
            encrypted_key = encrypt_private_key(hedera_result["private_key"])
        except Exception as e:
            logger.error(f"Private key encryption failed: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to secure private key"
            )
        
        # Create bank account record
        bank_account = BankAccount(
            user_id=current_user.id,
            hedera_account_id=hedera_result["account_id"],
            encrypted_private_key=encrypted_key,
            balance=float(hedera_result["initial_balance"])
        )
        
        try:
            db.add(bank_account)
            await db.commit()
            await db.refresh(bank_account)
        except IntegrityError as e:
            await db.rollback()
            logger.error(f"Database integrity error: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Account creation failed due to database error"
            )
        
        logger.info(f"Bank account created successfully: {bank_account.hedera_account_id}")
        
        return SuccessResponse(
            success=True,
            message="Bank account created successfully",
            data={
                "account_id": bank_account.id,
                "hedera_account_id": bank_account.hedera_account_id,
                "balance": bank_account.balance,
                "transaction_hash": hedera_result.get("transaction_hash"),
                "created_at": bank_account.created_at.isoformat()
            }
        )
    
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        logger.error(f"Unexpected error creating account: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Account creation failed. Please try again."
        )


@router.get("/", response_model=List[BankAccountResponse])
async def get_user_accounts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get all bank accounts for the current user"""
    try:
        result = await db.execute(
            select(BankAccount).where(BankAccount.user_id == current_user.id)
            .order_by(BankAccount.created_at.desc())
        )
        accounts = result.scalars().all()
        
        # Update balances from Hedera network
        updated_accounts = []
        for account in accounts:
            try:
                balance = await hedera_service.get_balance(account.hedera_account_id)
                if balance is not None and account.balance != balance:
                    logger.info(f"Updating balance for account {account.hedera_account_id}: {account.balance} -> {balance}")
                    account.balance = balance
                    await db.commit()
                updated_accounts.append(account)
            except Exception as e:
                logger.warning(f"Failed to update balance for account {account.hedera_account_id}: {e}")
                # Keep existing balance if update fails
                updated_accounts.append(account)
        
        return [BankAccountResponse.model_validate(account) for account in updated_accounts]
        
    except Exception as e:
        logger.error(f"Error fetching user accounts: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve accounts"
        )


@router.get("/{account_id}", response_model=BankAccountResponse)
async def get_account(
    account_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get specific bank account"""
    if account_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid account ID"
        )
    
    try:
        result = await db.execute(
            select(BankAccount).where(
                and_(
                    BankAccount.id == account_id,
                    BankAccount.user_id == current_user.id
                )
            )
        )
        account = result.scalar_one_or_none()
        
        if not account:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Account not found"
            )
        
        # Update balance from Hedera network
        try:
            balance = await hedera_service.get_balance(account.hedera_account_id)
            if balance is not None and account.balance != balance:
                logger.info(f"Updating balance for account {account.hedera_account_id}: {account.balance} -> {balance}")
                account.balance = balance
                await db.commit()
        except Exception as e:
            logger.warning(f"Failed to update balance for account {account.hedera_account_id}: {e}")
            # Keep existing balance if update fails
        
        return BankAccountResponse.model_validate(account)
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching account {account_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve account"
        )


@router.delete("/{account_id}", response_model=SuccessResponse)
async def delete_account(
    account_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Delete a bank account"""
    if account_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid account ID"
        )
    
    try:
        result = await db.execute(
            select(BankAccount).where(
                and_(
                    BankAccount.id == account_id,
                    BankAccount.user_id == current_user.id
                )
            )
        )
        account = result.scalar_one_or_none()
        
        if not account:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Account not found"
            )
        
        # Check if account has balance
        try:
            current_balance = await hedera_service.get_balance(account.hedera_account_id)
            if current_balance > 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot delete account with balance: ${current_balance:.2f}. Please transfer funds first."
                )
        except Exception as e:
            logger.warning(f"Failed to check balance before deletion: {e}")
            # For safety, don't allow deletion if we can't check balance
            if account.balance > 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot delete account with balance: ${account.balance:.2f}. Please transfer funds first."
                )
        
        # Delete account
        await db.delete(account)
        await db.commit()
        
        logger.info(f"Bank account deleted: {account.hedera_account_id} for user {current_user.email}")
        
        return SuccessResponse(
            success=True,
            message="Account deleted successfully"
        )
        
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        logger.error(f"Error deleting account {account_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete account"
        )


@router.get("/{account_id}/balance")
async def get_account_balance(
    account_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get real-time balance for a specific account"""
    if account_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid account ID"
        )
    
    try:
        result = await db.execute(
            select(BankAccount).where(
                and_(
                    BankAccount.id == account_id,
                    BankAccount.user_id == current_user.id
                )
            )
        )
        account = result.scalar_one_or_none()
        
        if not account:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Account not found"
            )
        
        # Get real-time balance from Hedera network
        try:
            hedera_balance = await hedera_service.get_balance(account.hedera_account_id)
            
            # Update database if balance changed
            if hedera_balance != account.balance:
                account.balance = hedera_balance
                await db.commit()
            
            return SuccessResponse(
                success=True,
                message="Balance retrieved successfully",
                data={
                    "account_id": account.id,
                    "hedera_account_id": account.hedera_account_id,
                    "balance": hedera_balance,
                    "last_updated": account.created_at.isoformat()
                }
            )
            
        except Exception as e:
            logger.error(f"Failed to get balance from Hedera: {e}")
            return SuccessResponse(
                success=True,
                message="Balance retrieved from cache",
                data={
                    "account_id": account.id,
                    "hedera_account_id": account.hedera_account_id,
                    "balance": account.balance,
                    "last_updated": account.created_at.isoformat(),
                    "cached": True
                }
            )
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting balance for account {account_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve balance"
        )
