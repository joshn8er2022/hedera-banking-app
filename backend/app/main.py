

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
from app.core.config import settings
from app.core.database import create_tables
from app.api.routes import auth, accounts, transactions
from app.schemas import HealthCheckResponse, ErrorResponse
from datetime import datetime
import logging
import time
import traceback

# Configure logging
logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL),
    format=settings.LOG_FORMAT
)
logger = logging.getLogger(__name__)

# Application startup time
startup_time = time.time()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler"""
    try:
        # Startup
        logger.info("Starting Hedera Banking API...")
        logger.info(f"Debug mode: {settings.DEBUG}")
        logger.info(f"Database URL: {settings.DATABASE_URL}")
        logger.info("Creating database tables...")
        
        await create_tables()
        logger.info("Database tables created successfully!")
        
        # Log configuration
        logger.info(f"API Prefix: {settings.API_PREFIX}")
        logger.info(f"CORS Origins: {settings.CORS_ORIGINS}")
        logger.info(f"Hedera Network: {settings.HEDERA_NETWORK}")
        
        yield
        
    except Exception as e:
        logger.error(f"Startup error: {e}")
        raise
    finally:
        # Shutdown
        logger.info("Shutting down Hedera Banking API...")


app = FastAPI(
    title="Hedera Banking API",
    description="A comprehensive banking application built on Hedera blockchain technology",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


# Request logging middleware
@app.middleware("http")
async def log_requests(request: Request, call_next):
    """Log all requests"""
    start_time = time.time()
    
    # Log request
    logger.info(f"{request.method} {request.url.path} - Client: {request.client.host}")
    
    try:
        response = await call_next(request)
        
        # Log response
        process_time = time.time() - start_time
        logger.info(
            f"{request.method} {request.url.path} - "
            f"Status: {response.status_code} - "
            f"Time: {process_time:.3f}s"
        )
        
        return response
        
    except Exception as e:
        process_time = time.time() - start_time
        logger.error(
            f"{request.method} {request.url.path} - "
            f"Error: {str(e)} - "
            f"Time: {process_time:.3f}s"
        )
        raise


# Custom exception handlers
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Handle validation errors"""
    logger.warning(f"Validation error: {exc.errors()}")
    
    error_details = []
    for error in exc.errors():
        field = ".".join(str(x) for x in error["loc"][1:])  # Skip 'body'
        message = error["msg"]
        error_details.append(f"{field}: {message}")
    
    return JSONResponse(
        status_code=422,
        content=ErrorResponse(
            success=False,
            error="Validation failed",
            details="; ".join(error_details),
            error_code="VALIDATION_ERROR"
        ).dict()
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """Handle HTTP exceptions"""
    logger.warning(f"HTTP exception: {exc.status_code} - {exc.detail}")
    
    return JSONResponse(
        status_code=exc.status_code,
        content=ErrorResponse(
            success=False,
            error=exc.detail,
            error_code=f"HTTP_{exc.status_code}"
        ).dict()
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    """Handle general exceptions"""
    logger.error(f"Unhandled exception: {exc}")
    logger.error(traceback.format_exc())
    
    if settings.DEBUG:
        error_detail = str(exc)
        stack_trace = traceback.format_exc()
    else:
        error_detail = "Internal server error"
        stack_trace = None
    
    return JSONResponse(
        status_code=500,
        content=ErrorResponse(
            success=False,
            error=error_detail,
            details=stack_trace if settings.DEBUG else None,
            error_code="INTERNAL_ERROR"
        ).dict()
    )


# Include routers
app.include_router(
    auth.router, 
    prefix=f"{settings.API_PREFIX}/auth", 
    tags=["Authentication"]
)
app.include_router(
    accounts.router, 
    prefix=f"{settings.API_PREFIX}/accounts", 
    tags=["Bank Accounts"]
)
app.include_router(
    transactions.router, 
    prefix=f"{settings.API_PREFIX}/transactions", 
    tags=["Transactions"]
)


@app.get("/", response_model=dict)
async def root():
    """Root endpoint with API information"""
    return {
        "name": "Hedera Banking API",
        "version": "1.0.0",
        "status": "healthy",
        "description": "A comprehensive banking application built on Hedera blockchain",
        "documentation": "/docs" if settings.DEBUG else "Contact administrator",
        "endpoints": {
            "health": "/health",
            "authentication": f"{settings.API_PREFIX}/auth",
            "accounts": f"{settings.API_PREFIX}/accounts",
            "transactions": f"{settings.API_PREFIX}/transactions"
        }
    }


@app.get("/health", response_model=HealthCheckResponse)
async def health_check():
    """Comprehensive health check endpoint"""
    try:
        from app.services.hedera_mock import hedera_service
        
        # Check Hedera network status
        hedera_status = await hedera_service.get_network_status()
        
        uptime_seconds = time.time() - startup_time
        
        response = HealthCheckResponse(
            status="healthy",
            timestamp=datetime.utcnow(),
            database="connected",
            hedera_network=settings.HEDERA_NETWORK,
            version="1.0.0",
            uptime_seconds=uptime_seconds
        )
        
        return response
        
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        raise HTTPException(
            status_code=503,
            detail="Service unhealthy"
        )


@app.get("/metrics")
async def get_metrics():
    """Basic metrics endpoint"""
    try:
        from app.services.hedera_mock import hedera_service
        
        uptime_seconds = time.time() - startup_time
        
        return {
            "uptime_seconds": uptime_seconds,
            "version": "1.0.0",
            "debug_mode": settings.DEBUG,
            "hedera_network": settings.HEDERA_NETWORK,
            "mock_accounts": len(hedera_service.mock_accounts),
            "timestamp": datetime.utcnow().isoformat()
        }
        
    except Exception as e:
        logger.error(f"Metrics error: {e}")
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve metrics"
        )


# Development and testing endpoints
if settings.DEBUG:
    
    @app.post("/dev/reset-mock-data")
    async def reset_mock_data():
        """Reset mock Hedera data (development only)"""
        try:
            from app.services.hedera_mock import hedera_service
            hedera_service.reset_mock_data()
            logger.info("Mock data reset")
            
            return {
                "success": True,
                "message": "Mock data has been reset"
            }
            
        except Exception as e:
            logger.error(f"Mock data reset failed: {e}")
            raise HTTPException(
                status_code=500,
                detail="Failed to reset mock data"
            )
    
    @app.post("/dev/set-network-status/{status}")
    async def set_network_status(status: str):
        """Set mock network status (development only)"""
        try:
            from app.services.hedera_mock import hedera_service
            hedera_service.set_network_status(status)
            logger.info(f"Network status set to: {status}")
            
            return {
                "success": True,
                "message": f"Network status set to: {status}"
            }
            
        except Exception as e:
            logger.error(f"Failed to set network status: {e}")
            raise HTTPException(
                status_code=500,
                detail="Failed to set network status"
            )


if __name__ == "__main__":
    import uvicorn
    
    logger.info("Starting server directly...")
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.DEBUG,
        log_level="info" if not settings.DEBUG else "debug"
    )
