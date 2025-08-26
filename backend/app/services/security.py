

from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta
from cryptography.fernet import Fernet
from app.core.config import settings
import secrets
import re
import logging
import hashlib

# Configure logging
logging.basicConfig(level=settings.LOG_LEVEL, format=settings.LOG_FORMAT)
logger = logging.getLogger(__name__)

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Encryption for sensitive data
def get_fernet_key():
    """Get or generate Fernet encryption key"""
    try:
        # Use key from settings, ensuring it's a proper Fernet key
        key = settings.ENCRYPTION_KEY
        # Convert to bytes and ensure it's 32 bytes for Fernet
        key_bytes = hashlib.sha256(key.encode()).digest()
        # Encode as base64 for Fernet
        import base64
        fernet_key = base64.urlsafe_b64encode(key_bytes)
        return Fernet(fernet_key)
    except Exception as e:
        logger.error(f"Failed to initialize Fernet key: {e}")
        # Fallback: generate new key
        key = Fernet.generate_key()
        return Fernet(key)

fernet = get_fernet_key()


def validate_password_strength(password: str) -> tuple[bool, str]:
    """Validate password meets security requirements"""
    if len(password) < settings.MIN_PASSWORD_LENGTH:
        return False, f"Password must be at least {settings.MIN_PASSWORD_LENGTH} characters long"
    
    if not re.search(r"[A-Z]", password):
        return False, "Password must contain at least one uppercase letter"
    
    if not re.search(r"[a-z]", password):
        return False, "Password must contain at least one lowercase letter"
    
    if not re.search(r"\d", password):
        return False, "Password must contain at least one number"
    
    if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", password):
        return False, "Password must contain at least one special character"
    
    return True, "Password is valid"


def validate_email(email: str) -> bool:
    """Validate email format"""
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return bool(re.match(pattern, email))


def validate_transaction_amount(amount: float) -> tuple[bool, str]:
    """Validate transaction amount"""
    if amount is None or amount <= 0:
        return False, "Amount must be greater than zero"
    
    if amount < settings.MIN_TRANSACTION_AMOUNT:
        return False, f"Amount must be at least ${settings.MIN_TRANSACTION_AMOUNT}"
    
    if amount > settings.MAX_TRANSACTION_AMOUNT:
        return False, f"Amount cannot exceed ${settings.MAX_TRANSACTION_AMOUNT}"
    
    # Check for reasonable decimal places (max 2)
    if round(amount, 2) != amount:
        return False, "Amount can have at most 2 decimal places"
    
    return True, "Amount is valid"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against hash"""
    try:
        return pwd_context.verify(plain_password, hashed_password)
    except Exception as e:
        logger.error(f"Password verification failed: {e}")
        return False


def get_password_hash(password: str) -> str:
    """Hash password with validation"""
    is_valid, message = validate_password_strength(password)
    if not is_valid:
        raise ValueError(message)
    
    return pwd_context.hash(password)


def encrypt_private_key(private_key: str) -> str:
    """Encrypt private key for storage"""
    try:
        return fernet.encrypt(private_key.encode()).decode()
    except Exception as e:
        logger.error(f"Private key encryption failed: {e}")
        raise ValueError("Failed to encrypt private key")


def decrypt_private_key(encrypted_key: str) -> str:
    """Decrypt private key"""
    try:
        return fernet.decrypt(encrypted_key.encode()).decode()
    except Exception as e:
        logger.error(f"Private key decryption failed: {e}")
        raise ValueError("Failed to decrypt private key")


def create_access_token(data: dict, expires_delta: timedelta = None) -> str:
    """Create JWT access token"""
    try:
        to_encode = data.copy()
        if expires_delta:
            expire = datetime.utcnow() + expires_delta
        else:
            expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        
        to_encode.update({
            "exp": expire,
            "type": "access",
            "iat": datetime.utcnow()
        })
        
        encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm="HS256")
        return encoded_jwt
    except Exception as e:
        logger.error(f"Token creation failed: {e}")
        raise ValueError("Failed to create access token")


def create_refresh_token(data: dict) -> str:
    """Create JWT refresh token"""
    try:
        to_encode = data.copy()
        expire = datetime.utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
        
        to_encode.update({
            "exp": expire,
            "type": "refresh",
            "iat": datetime.utcnow()
        })
        
        encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm="HS256")
        return encoded_jwt
    except Exception as e:
        logger.error(f"Refresh token creation failed: {e}")
        raise ValueError("Failed to create refresh token")


def verify_token(token: str, token_type: str = "access") -> dict:
    """Verify JWT token"""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        
        # Verify token type
        if payload.get("type") != token_type:
            logger.warning(f"Invalid token type: expected {token_type}, got {payload.get('type')}")
            return None
        
        # Verify expiration
        if payload.get("exp", 0) < datetime.utcnow().timestamp():
            logger.warning("Token has expired")
            return None
        
        email: str = payload.get("sub")
        if email is None:
            logger.warning("Token missing subject")
            return None
            
        return payload
    except JWTError as e:
        logger.warning(f"JWT validation failed: {e}")
        return None
    except Exception as e:
        logger.error(f"Token verification failed: {e}")
        return None


def sanitize_input(input_str: str, max_length: int = 255) -> str:
    """Sanitize string input"""
    if not input_str:
        return ""
    
    # Strip whitespace and limit length
    sanitized = input_str.strip()[:max_length]
    
    # Remove potentially dangerous characters
    dangerous_chars = ['<', '>', '"', "'", '&', '\x00']
    for char in dangerous_chars:
        sanitized = sanitized.replace(char, '')
    
    return sanitized


def generate_secure_id() -> str:
    """Generate a secure random ID"""
    return secrets.token_urlsafe(16)
