

from pydantic import BaseModel, EmailStr, validator, Field
from datetime import datetime
from typing import Optional, List
from decimal import Decimal
import re


# User Schemas
class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    
    @validator('email')
    def validate_email(cls, v):
        if not v or len(v.strip()) == 0:
            raise ValueError('Email cannot be empty')
        return v.strip().lower()
    
    @validator('password')
    def validate_password(cls, v):
        if not v:
            raise ValueError('Password cannot be empty')
        
        # Check for at least one uppercase letter
        if not re.search(r"[A-Z]", v):
            raise ValueError('Password must contain at least one uppercase letter')
        
        # Check for at least one lowercase letter
        if not re.search(r"[a-z]", v):
            raise ValueError('Password must contain at least one lowercase letter')
        
        # Check for at least one digit
        if not re.search(r"\d", v):
            raise ValueError('Password must contain at least one number')
        
        # Check for at least one special character
        if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", v):
            raise ValueError('Password must contain at least one special character')
        
        return v


class UserResponse(BaseModel):
    id: int
    email: str
    created_at: datetime
    
    class Config:
        from_attributes = True


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)
    
    @validator('email')
    def validate_email(cls, v):
        return v.strip().lower()


# Token Schemas
class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class TokenRefresh(BaseModel):
    refresh_token: str


class TokenData(BaseModel):
    email: Optional[str] = None
    user_id: Optional[int] = None


# Bank Account Schemas
class BankAccountCreate(BaseModel):
    pass  # No additional data needed, account is created for authenticated user


class BankAccountResponse(BaseModel):
    id: int
    hedera_account_id: str
    balance: float = Field(..., ge=0)
    created_at: datetime
    
    class Config:
        from_attributes = True


# Transaction Schemas
class TransactionCreate(BaseModel):
    account_id: int = Field(..., gt=0)
    transaction_type: str = Field(..., pattern="^(deposit|withdrawal|transfer)$")
    amount: float = Field(..., gt=0, le=10000)
    recipient_account: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = Field(None, max_length=255)
    
    @validator('amount')
    def validate_amount(cls, v):
        if v <= 0:
            raise ValueError('Amount must be greater than zero')
        if v < 0.01:
            raise ValueError('Amount must be at least $0.01')
        if v > 10000:
            raise ValueError('Amount cannot exceed $10,000')
        # Ensure max 2 decimal places
        if round(v, 2) != v:
            raise ValueError('Amount can have at most 2 decimal places')
        return v
    
    @validator('description')
    def validate_description(cls, v):
        if v:
            # Sanitize description
            sanitized = v.strip()[:255]
            # Remove potentially dangerous characters
            dangerous_chars = ['<', '>', '"', "'", '&', '\x00']
            for char in dangerous_chars:
                sanitized = sanitized.replace(char, '')
            return sanitized if sanitized else None
        return v


class TransactionResponse(BaseModel):
    id: int
    transaction_type: str
    amount: float
    recipient_account: Optional[str] = None
    description: Optional[str] = None
    timestamp: datetime
    status: str
    
    class Config:
        from_attributes = True


# Transfer Schema
class TransferRequest(BaseModel):
    from_account_id: int = Field(..., gt=0)
    to_account_id: str = Field(..., min_length=1, max_length=50, pattern="^0\.0\.\d+$")
    amount: float = Field(..., gt=0, le=10000)
    description: Optional[str] = Field(None, max_length=255)
    
    @validator('amount')
    def validate_amount(cls, v):
        if v <= 0:
            raise ValueError('Amount must be greater than zero')
        if v < 0.01:
            raise ValueError('Amount must be at least $0.01')
        if v > 10000:
            raise ValueError('Amount cannot exceed $10,000')
        if round(v, 2) != v:
            raise ValueError('Amount can have at most 2 decimal places')
        return v
    
    @validator('to_account_id')
    def validate_hedera_account_id(cls, v):
        if not re.match(r"^0\.0\.\d+$", v):
            raise ValueError('Invalid Hedera account ID format (should be 0.0.XXXXXX)')
        return v
    
    @validator('description')
    def validate_description(cls, v):
        if v:
            sanitized = v.strip()[:255]
            dangerous_chars = ['<', '>', '"', "'", '&', '\x00']
            for char in dangerous_chars:
                sanitized = sanitized.replace(char, '')
            return sanitized if sanitized else None
        return v


# Deposit Schema
class DepositRequest(BaseModel):
    account_id: int = Field(..., gt=0)
    amount: float = Field(..., gt=0, le=10000)
    description: Optional[str] = Field(None, max_length=255)
    
    @validator('amount')
    def validate_amount(cls, v):
        if v <= 0:
            raise ValueError('Amount must be greater than zero')
        if v < 0.01:
            raise ValueError('Amount must be at least $0.01')
        if v > 10000:
            raise ValueError('Amount cannot exceed $10,000')
        if round(v, 2) != v:
            raise ValueError('Amount can have at most 2 decimal places')
        return v
    
    @validator('description')
    def validate_description(cls, v):
        if v:
            sanitized = v.strip()[:255]
            dangerous_chars = ['<', '>', '"', "'", '&', '\x00']
            for char in dangerous_chars:
                sanitized = sanitized.replace(char, '')
            return sanitized if sanitized else None
        return v


# Withdrawal Schema
class WithdrawalRequest(BaseModel):
    account_id: int = Field(..., gt=0)
    amount: float = Field(..., gt=0, le=10000)
    description: Optional[str] = Field(None, max_length=255)
    
    @validator('amount')
    def validate_amount(cls, v):
        if v <= 0:
            raise ValueError('Amount must be greater than zero')
        if v < 0.01:
            raise ValueError('Amount must be at least $0.01')
        if v > 10000:
            raise ValueError('Amount cannot exceed $10,000')
        if round(v, 2) != v:
            raise ValueError('Amount can have at most 2 decimal places')
        return v
    
    @validator('description')
    def validate_description(cls, v):
        if v:
            sanitized = v.strip()[:255]
            dangerous_chars = ['<', '>', '"', "'", '&', '\x00']
            for char in dangerous_chars:
                sanitized = sanitized.replace(char, '')
            return sanitized if sanitized else None
        return v


# Response Schemas
class SuccessResponse(BaseModel):
    success: bool = True
    message: str
    data: Optional[dict] = None


class ErrorResponse(BaseModel):
    success: bool = False
    error: str
    details: Optional[str] = None
    error_code: Optional[str] = None


class PaginatedResponse(BaseModel):
    items: List[dict]
    total: int
    page: int
    per_page: int
    pages: int
    has_next: bool
    has_prev: bool


# Health Check Schema
class HealthCheckResponse(BaseModel):
    status: str
    timestamp: datetime
    database: str
    hedera_network: str
    version: str
    uptime_seconds: float
