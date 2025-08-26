

from pydantic_settings import BaseSettings
from typing import List
import os
import secrets


class Settings(BaseSettings):
    # General
    DEBUG: bool = True
    SECRET_KEY: str = secrets.token_urlsafe(32)
    API_PREFIX: str = "/api/v1"
    
    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./database/banking.db"
    
    # Security
    ENCRYPTION_KEY: str = secrets.token_urlsafe(32)
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    
    # Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 60
    RATE_LIMIT_PER_HOUR: int = 1000
    
    # Validation
    MIN_PASSWORD_LENGTH: int = 8
    MAX_TRANSACTION_AMOUNT: float = 10000.0
    MIN_TRANSACTION_AMOUNT: float = 0.01
    
    # Mock Hedera Configuration
    HEDERA_NETWORK: str = "testnet"
    HEDERA_ACCOUNT_ID: str = "0.0.123456"
    HEDERA_PRIVATE_KEY: str = "mock-private-key"
    
    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173"]
    
    # Logging
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
    
    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
