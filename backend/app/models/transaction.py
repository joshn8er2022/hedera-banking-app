
from sqlalchemy import Column, Integer, String, DateTime, Float, ForeignKey, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class TransactionLog(Base):
    __tablename__ = "transaction_logs"

    id = Column(Integer, primary_key=True, index=True)
    account_id = Column(Integer, ForeignKey("bank_accounts.id"), nullable=False)
    transaction_type = Column(String, nullable=False)  # "deposit", "withdrawal", "transfer"
    amount = Column(Float, nullable=False)
    recipient_account = Column(String, nullable=True)  # For transfers
    description = Column(String, nullable=True)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
    status = Column(String, default="completed")  # "pending", "completed", "failed"

    # Relationships
    account = relationship("BankAccount", back_populates="transactions")
