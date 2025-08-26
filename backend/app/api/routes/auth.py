

from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from app.core.database import get_db
from app.models import User
from app.schemas import (
    UserCreate, UserResponse, UserLogin, Token, TokenRefresh, 
    SuccessResponse, ErrorResponse
)
from app.services.security import (
    get_password_hash, verify_password, create_access_token, 
    create_refresh_token, verify_token, validate_email,
    sanitize_input
)
from datetime import timedelta
from app.core.config import settings
import logging

# Configure logging
logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


# Rate limiting store (in production, use Redis)
rate_limit_store = {}


def check_rate_limit(client_ip: str, endpoint: str) -> bool:
    """Simple rate limiting check"""
    import time
    current_time = time.time()
    key = f"{client_ip}:{endpoint}"
    
    if key not in rate_limit_store:
        rate_limit_store[key] = []
    
    # Clean old entries (older than 1 minute)
    rate_limit_store[key] = [
        timestamp for timestamp in rate_limit_store[key] 
        if current_time - timestamp < 60
    ]
    
    # Check if rate limit exceeded
    if len(rate_limit_store[key]) >= settings.RATE_LIMIT_PER_MINUTE:
        return False
    
    rate_limit_store[key].append(current_time)
    return True


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security), 
    db: AsyncSession = Depends(get_db)
) -> User:
    """Get current authenticated user"""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    try:
        token = credentials.credentials
        payload = verify_token(token, "access")
        
        if payload is None:
            logger.warning("Invalid token provided")
            raise credentials_exception
        
        email = payload.get("sub")
        user_id = payload.get("user_id")
        
        if email is None:
            logger.warning("Token missing email subject")
            raise credentials_exception
        
        # Get user from database
        result = await db.execute(
            select(User).where(User.email == email)
        )
        user = result.scalar_one_or_none()
        
        if user is None:
            logger.warning(f"User not found: {email}")
            raise credentials_exception
        
        # Verify user ID matches token
        if user_id and user.id != user_id:
            logger.warning(f"User ID mismatch: token={user_id}, db={user.id}")
            raise credentials_exception
        
        return user
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Authentication error: {e}")
        raise credentials_exception


@router.post("/register", response_model=UserResponse)
async def register(
    user_data: UserCreate, 
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    """Register a new user"""
    client_ip = request.client.host
    
    # Rate limiting
    if not check_rate_limit(client_ip, "register"):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many registration attempts. Please try again later."
        )
    
    try:
        # Sanitize and validate input
        email = sanitize_input(user_data.email.lower(), 255)
        
        if not validate_email(email):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid email format"
            )
        
        # Check if user already exists
        result = await db.execute(
            select(User).where(User.email == email)
        )
        existing_user = result.scalar_one_or_none()
        
        if existing_user:
            logger.warning(f"Registration attempt with existing email: {email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )
        
        # Create new user with validated password
        try:
            hashed_password = get_password_hash(user_data.password)
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(e)
            )
        
        user = User(
            email=email,
            password_hash=hashed_password
        )
        
        db.add(user)
        await db.commit()
        await db.refresh(user)
        
        logger.info(f"New user registered: {email}")
        return UserResponse.model_validate(user)
        
    except HTTPException:
        raise
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    except Exception as e:
        await db.rollback()
        logger.error(f"Registration error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Registration failed. Please try again."
        )


@router.post("/login", response_model=Token)
async def login(
    user_credentials: UserLogin, 
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    """Login user and return JWT tokens"""
    client_ip = request.client.host
    
    # Rate limiting
    if not check_rate_limit(client_ip, "login"):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please try again later."
        )
    
    try:
        # Sanitize input
        email = sanitize_input(user_credentials.email.lower(), 255)
        
        # Find user
        result = await db.execute(
            select(User).where(User.email == email)
        )
        user = result.scalar_one_or_none()
        
        if not user:
            logger.warning(f"Login attempt with non-existent email: {email}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Verify password
        if not verify_password(user_credentials.password, user.password_hash):
            logger.warning(f"Failed login attempt for user: {email}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Create tokens
        token_data = {"sub": user.email, "user_id": user.id}
        
        access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(
            data=token_data, 
            expires_delta=access_token_expires
        )
        
        refresh_token = create_refresh_token(data=token_data)
        
        logger.info(f"Successful login: {email}")
        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer"
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Login error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Login failed. Please try again."
        )


@router.post("/refresh", response_model=Token)
async def refresh_token(
    token_data: TokenRefresh,
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    """Refresh access token using refresh token"""
    client_ip = request.client.host
    
    # Rate limiting
    if not check_rate_limit(client_ip, "refresh"):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many refresh attempts. Please try again later."
        )
    
    try:
        # Verify refresh token
        payload = verify_token(token_data.refresh_token, "refresh")
        
        if payload is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        email = payload.get("sub")
        user_id = payload.get("user_id")
        
        if not email:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Verify user still exists
        result = await db.execute(
            select(User).where(User.email == email)
        )
        user = result.scalar_one_or_none()
        
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Create new tokens
        new_token_data = {"sub": user.email, "user_id": user.id}
        
        access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(
            data=new_token_data,
            expires_delta=access_token_expires
        )
        
        refresh_token = create_refresh_token(data=new_token_data)
        
        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer"
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Token refresh error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Token refresh failed. Please try again."
        )


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    """Get current user information"""
    return UserResponse.model_validate(current_user)


@router.post("/logout", response_model=SuccessResponse)
async def logout(current_user: User = Depends(get_current_user)):
    """Logout user (client-side token invalidation)"""
    # In a production system, you would add token to blacklist
    logger.info(f"User logged out: {current_user.email}")
    return SuccessResponse(
        success=True,
        message="Successfully logged out"
    )


@router.get("/validate", response_model=SuccessResponse)
async def validate_token(current_user: User = Depends(get_current_user)):
    """Validate current token"""
    return SuccessResponse(
        success=True,
        message="Token is valid",
        data={"user_id": current_user.id, "email": current_user.email}
    )
