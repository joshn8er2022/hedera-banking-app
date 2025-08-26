

from fastapi import APIRouter, Depends, HTTPException, status, Request, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, and_, or_
from sqlalchemy.orm import selectinload
from sqlalchemy.exc import IntegrityError
from typing import List, Optional
from app.core.database import get_db
from app.models import User, BankAccount, TransactionLog
from app.schemas import (
    TransactionResponse, TransferRequest, DepositRequest, WithdrawalRequest,
    SuccessResponse, ErrorResponse, PaginatedResponse
)
from app.api.routes.auth import get_current_user
from app.services.hedera_mock import hedera_service
from app.services.security import validate_transaction_amount, sanitize_input
from app.core.config import settings
from datetime import datetime, timedelta
import logging

# Configure logging
logger = logging.getLogger(__name__)

router = APIRouter()


async def verify_account_ownership(
    account_id: int, 
    user_id: int, 
    db: AsyncSession
) -> BankAccount:
    """Verify that the account belongs to the user"""
    result = await db.execute(
        select(BankAccount).where(
            and_(
                BankAccount.id == account_id,
                BankAccount.user_id == user_id
            )
        )
    )
    account = result.scalar_one_or_none()
    
    if not account:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found or access denied"
        )
    
    return account


@router.get("/account/{account_id}", response_model=List[TransactionResponse])
async def get_account_transactions(
    account_id: int,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    transaction_type: Optional[str] = Query(None, pattern="^(deposit|withdrawal|transfer)$"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get transaction history for a specific account"""
    if account_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid account ID"
        )
    
    try:
        # Verify account ownership
        account = await verify_account_ownership(account_id, current_user.id, db)
        
        # Build query
        query = select(TransactionLog).where(TransactionLog.account_id == account_id)
        
        if transaction_type:
            query = query.where(TransactionLog.transaction_type == transaction_type)
        
        query = query.order_by(desc(TransactionLog.timestamp)).offset(offset).limit(limit)
        
        # Execute query
        result = await db.execute(query)
        transactions = result.scalars().all()
        
        return [TransactionResponse.model_validate(tx) for tx in transactions]
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching transactions for account {account_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve transactions"
        )


@router.post("/transfer", response_model=SuccessResponse)
async def transfer_funds(
    transfer_request: TransferRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Transfer funds between accounts"""
    try:
        # Validate amount
        is_valid, message = validate_transaction_amount(transfer_request.amount)
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=message
            )
        
        # Verify source account ownership
        source_account = await verify_account_ownership(
            transfer_request.from_account_id, 
            current_user.id, 
            db
        )
        
        # Get current balance from Hedera network
        try:
            current_balance = await hedera_service.get_balance(source_account.hedera_account_id)
            source_account.balance = current_balance
        except Exception as e:
            logger.warning(f"Failed to get current balance: {e}")
            # Use cached balance
        
        # Check sufficient funds
        if source_account.balance < transfer_request.amount:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Insufficient funds. Available: ${source_account.balance:.2f}, Required: ${transfer_request.amount:.2f}"
            )
        
        # Validate recipient account ID format
        if not transfer_request.to_account_id.startswith("0.0."):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid recipient account ID format"
            )
        
        # Prevent self-transfer
        if source_account.hedera_account_id == transfer_request.to_account_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot transfer to the same account"
            )
        
        # Sanitize description
        description = sanitize_input(transfer_request.description or "", 255)
        if not description:
            description = f"Transfer to {transfer_request.to_account_id}"
        
        # Perform transfer on Hedera network
        logger.info(f"Initiating transfer: {source_account.hedera_account_id} -> {transfer_request.to_account_id}, amount: ${transfer_request.amount}")
        
        hedera_result = await hedera_service.transfer_funds(
            source_account.hedera_account_id,
            transfer_request.to_account_id,
            transfer_request.amount
        )
        
        if not hedera_result.get("success"):
            error_msg = hedera_result.get("error", "Transfer failed")
            logger.error(f"Hedera transfer failed: {error_msg}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_msg
            )
        
        # Update source account balance
        new_balance = await hedera_service.get_balance(source_account.hedera_account_id)
        source_account.balance = new_balance
        
        # Create transaction log
        transaction = TransactionLog(
            account_id=transfer_request.from_account_id,
            transaction_type="transfer",
            amount=-transfer_request.amount,  # Negative for outgoing
            recipient_account=transfer_request.to_account_id,
            description=description,
            status="completed"
        )
        
        try:
            db.add(transaction)
            await db.commit()
            await db.refresh(transaction)
        except Exception as e:
            await db.rollback()
            logger.error(f"Failed to save transaction log: {e}")
            # Transfer succeeded on Hedera but logging failed
            # This is not critical, continue
        
        logger.info(f"Transfer completed successfully: {hedera_result.get('transaction_hash')}")
        
        return SuccessResponse(
            success=True,
            message="Transfer completed successfully",
            data={
                "transaction_id": transaction.id,
                "transaction_hash": hedera_result.get("transaction_hash"),
                "new_balance": new_balance,
                "amount": transfer_request.amount,
                "recipient": transfer_request.to_account_id,
                "timestamp": transaction.timestamp.isoformat()
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        logger.error(f"Transfer error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Transfer failed. Please try again."
        )


@router.post("/deposit", response_model=SuccessResponse)
async def deposit_funds(
    deposit_request: DepositRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Deposit funds to an account"""
    try:
        # Validate amount
        is_valid, message = validate_transaction_amount(deposit_request.amount)
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=message
            )
        
        # Verify account ownership
        account = await verify_account_ownership(
            deposit_request.account_id, 
            current_user.id, 
            db
        )
        
        # Sanitize description
        description = sanitize_input(deposit_request.description or "", 255)
        if not description:
            description = "Account deposit"
        
        # Perform deposit on Hedera network
        logger.info(f"Initiating deposit: {account.hedera_account_id}, amount: ${deposit_request.amount}")
        
        hedera_result = await hedera_service.deposit_funds(
            account.hedera_account_id,
            deposit_request.amount
        )
        
        if not hedera_result.get("success"):
            error_msg = hedera_result.get("error", "Deposit failed")
            logger.error(f"Hedera deposit failed: {error_msg}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_msg
            )
        
        # Update account balance
        account.balance = hedera_result.get("new_balance", account.balance + deposit_request.amount)
        
        # Create transaction log
        transaction = TransactionLog(
            account_id=deposit_request.account_id,
            transaction_type="deposit",
            amount=deposit_request.amount,
            description=description,
            status="completed"
        )
        
        try:
            db.add(transaction)
            await db.commit()
            await db.refresh(transaction)
        except Exception as e:
            await db.rollback()
            logger.error(f"Failed to save transaction log: {e}")
            # Deposit succeeded on Hedera but logging failed
        
        logger.info(f"Deposit completed successfully: {hedera_result.get('transaction_hash')}")
        
        return SuccessResponse(
            success=True,
            message="Deposit completed successfully",
            data={
                "transaction_id": transaction.id,
                "transaction_hash": hedera_result.get("transaction_hash"),
                "new_balance": account.balance,
                "amount": deposit_request.amount,
                "timestamp": transaction.timestamp.isoformat()
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        logger.error(f"Deposit error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Deposit failed. Please try again."
        )


@router.post("/withdraw", response_model=SuccessResponse)
async def withdraw_funds(
    withdrawal_request: WithdrawalRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Withdraw funds from an account"""
    try:
        # Validate amount
        is_valid, message = validate_transaction_amount(withdrawal_request.amount)
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=message
            )
        
        # Verify account ownership
        account = await verify_account_ownership(
            withdrawal_request.account_id, 
            current_user.id, 
            db
        )
        
        # Get current balance from Hedera network
        try:
            current_balance = await hedera_service.get_balance(account.hedera_account_id)
            account.balance = current_balance
        except Exception as e:
            logger.warning(f"Failed to get current balance: {e}")
        
        # Check sufficient funds
        if account.balance < withdrawal_request.amount:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Insufficient funds. Available: ${account.balance:.2f}, Required: ${withdrawal_request.amount:.2f}"
            )
        
        # Sanitize description
        description = sanitize_input(withdrawal_request.description or "", 255)
        if not description:
            description = "Account withdrawal"
        
        # Perform withdrawal (simulate by transferring to external account)
        logger.info(f"Initiating withdrawal: {account.hedera_account_id}, amount: ${withdrawal_request.amount}")
        
        # In a real implementation, this would transfer to an external account
        # For mock, we'll simulate by reducing balance
        hedera_result = await hedera_service.transfer_funds(
            account.hedera_account_id,
            "0.0.999999",  # Mock external account
            withdrawal_request.amount
        )
        
        if not hedera_result.get("success"):
            error_msg = hedera_result.get("error", "Withdrawal failed")
            logger.error(f"Hedera withdrawal failed: {error_msg}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_msg
            )
        
        # Update account balance
        new_balance = await hedera_service.get_balance(account.hedera_account_id)
        account.balance = new_balance
        
        # Create transaction log
        transaction = TransactionLog(
            account_id=withdrawal_request.account_id,
            transaction_type="withdrawal",
            amount=-withdrawal_request.amount,  # Negative for outgoing
            description=description,
            status="completed"
        )
        
        try:
            db.add(transaction)
            await db.commit()
            await db.refresh(transaction)
        except Exception as e:
            await db.rollback()
            logger.error(f"Failed to save transaction log: {e}")
        
        logger.info(f"Withdrawal completed successfully: {hedera_result.get('transaction_hash')}")
        
        return SuccessResponse(
            success=True,
            message="Withdrawal completed successfully",
            data={
                "transaction_id": transaction.id,
                "transaction_hash": hedera_result.get("transaction_hash"),
                "new_balance": new_balance,
                "amount": withdrawal_request.amount,
                "timestamp": transaction.timestamp.isoformat()
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        logger.error(f"Withdrawal error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Withdrawal failed. Please try again."
        )


@router.get("/", response_model=List[TransactionResponse])
async def get_user_transactions(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    transaction_type: Optional[str] = Query(None, pattern="^(deposit|withdrawal|transfer)$"),
    days: int = Query(30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get all transactions for the current user"""
    try:
        # Get user's account IDs
        accounts_result = await db.execute(
            select(BankAccount.id).where(BankAccount.user_id == current_user.id)
        )
        account_ids = [row[0] for row in accounts_result.fetchall()]
        
        if not account_ids:
            return []
        
        # Build query with date filter
        cutoff_date = datetime.utcnow() - timedelta(days=days)
        query = select(TransactionLog).where(
            and_(
                TransactionLog.account_id.in_(account_ids),
                TransactionLog.timestamp >= cutoff_date
            )
        )
        
        if transaction_type:
            query = query.where(TransactionLog.transaction_type == transaction_type)
        
        query = query.order_by(desc(TransactionLog.timestamp)).offset(offset).limit(limit)
        
        # Execute query
        result = await db.execute(query)
        transactions = result.scalars().all()
        
        return [TransactionResponse.model_validate(tx) for tx in transactions]
        
    except Exception as e:
        logger.error(f"Error fetching user transactions: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve transactions"
        )


@router.get("/{transaction_id}", response_model=TransactionResponse)
async def get_transaction(
    transaction_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get specific transaction details"""
    if transaction_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid transaction ID"
        )
    
    try:
        # Get user's account IDs for permission check
        accounts_result = await db.execute(
            select(BankAccount.id).where(BankAccount.user_id == current_user.id)
        )
        account_ids = [row[0] for row in accounts_result.fetchall()]
        
        if not account_ids:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Transaction not found"
            )
        
        # Get transaction
        result = await db.execute(
            select(TransactionLog).where(
                and_(
                    TransactionLog.id == transaction_id,
                    TransactionLog.account_id.in_(account_ids)
                )
            )
        )
        transaction = result.scalar_one_or_none()
        
        if not transaction:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Transaction not found"
            )
        
        return TransactionResponse.model_validate(transaction)
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching transaction {transaction_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve transaction"
        )


@router.get("/analytics/summary")
async def get_transaction_summary(
    days: int = Query(30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get transaction analytics summary"""
    try:
        # Get user's account IDs
        accounts_result = await db.execute(
            select(BankAccount.id).where(BankAccount.user_id == current_user.id)
        )
        account_ids = [row[0] for row in accounts_result.fetchall()]
        
        if not account_ids:
            return SuccessResponse(
                success=True,
                message="No data available",
                data={
                    "total_transactions": 0,
                    "total_deposits": 0,
                    "total_withdrawals": 0,
                    "total_transfers": 0,
                    "net_flow": 0
                }
            )
        
        # Get transactions for the specified period
        cutoff_date = datetime.utcnow() - timedelta(days=days)
        result = await db.execute(
            select(TransactionLog).where(
                and_(
                    TransactionLog.account_id.in_(account_ids),
                    TransactionLog.timestamp >= cutoff_date
                )
            )
        )
        transactions = result.scalars().all()
        
        # Calculate summary
        total_transactions = len(transactions)
        total_deposits = sum(tx.amount for tx in transactions if tx.transaction_type == "deposit")
        total_withdrawals = abs(sum(tx.amount for tx in transactions if tx.transaction_type == "withdrawal"))
        total_transfers_out = abs(sum(tx.amount for tx in transactions if tx.transaction_type == "transfer" and tx.amount < 0))
        net_flow = total_deposits - total_withdrawals - total_transfers_out
        
        return SuccessResponse(
            success=True,
            message="Analytics retrieved successfully",
            data={
                "period_days": days,
                "total_transactions": total_transactions,
                "total_deposits": round(total_deposits, 2),
                "total_withdrawals": round(total_withdrawals, 2),
                "total_transfers": round(total_transfers_out, 2),
                "net_flow": round(net_flow, 2),
                "by_type": {
                    "deposits": len([tx for tx in transactions if tx.transaction_type == "deposit"]),
                    "withdrawals": len([tx for tx in transactions if tx.transaction_type == "withdrawal"]),
                    "transfers": len([tx for tx in transactions if tx.transaction_type == "transfer"])
                }
            }
        )
        
    except Exception as e:
        logger.error(f"Error generating transaction summary: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate analytics"
        )
