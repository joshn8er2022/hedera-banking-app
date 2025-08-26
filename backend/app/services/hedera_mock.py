

import uuid
import random
import asyncio
from typing import Dict, Any
from datetime import datetime
import logging

# Configure logging
logger = logging.getLogger(__name__)


class MockHederaService:
    """Mock Hedera blockchain service for development"""
    
    def __init__(self):
        self.mock_accounts = {}
        self.mock_balances = {}
        self.transaction_history = {}
        self.network_status = "active"
        self.failure_rate = 0.02  # 2% failure rate for testing
        
    def _generate_account_id(self) -> str:
        """Generate a realistic Hedera account ID"""
        return f"0.0.{random.randint(100000, 999999)}"
    
    def _generate_private_key(self) -> str:
        """Generate a mock private key"""
        return f"302e020100300506032b657004220420{uuid.uuid4().hex}{uuid.uuid4().hex[:8]}"
    
    def _generate_transaction_hash(self, tx_type: str = "tx") -> str:
        """Generate a mock transaction hash"""
        return f"{tx_type}_{uuid.uuid4().hex[:16]}_{int(datetime.utcnow().timestamp())}"
    
    async def _simulate_network_delay(self, min_ms: int = 100, max_ms: int = 500):
        """Simulate network delay"""
        delay = random.randint(min_ms, max_ms) / 1000
        await asyncio.sleep(delay)
    
    def _should_fail(self) -> bool:
        """Randomly decide if operation should fail (for testing)"""
        return random.random() < self.failure_rate
    
    async def create_account(self, user_email: str) -> Dict[str, Any]:
        """Mock account creation on Hedera network"""
        try:
            await self._simulate_network_delay(200, 800)
            
            if self.network_status != "active":
                return {
                    "success": False,
                    "error": "Hedera network is currently unavailable"
                }
            
            if self._should_fail():
                return {
                    "success": False,
                    "error": "Account creation failed due to network congestion"
                }
            
            # Generate account details
            account_id = self._generate_account_id()
            private_key = self._generate_private_key()
            initial_balance = round(random.uniform(500.0, 2000.0), 2)  # Random initial balance
            
            # Ensure unique account ID
            while account_id in self.mock_accounts:
                account_id = self._generate_account_id()
            
            # Store account details
            self.mock_accounts[account_id] = {
                "account_id": account_id,
                "private_key": private_key,
                "user_email": user_email,
                "created_at": datetime.utcnow().isoformat(),
                "status": "active"
            }
            
            # Set initial balance
            self.mock_balances[account_id] = initial_balance
            self.transaction_history[account_id] = []
            
            # Log creation transaction
            self.transaction_history[account_id].append({
                "type": "account_creation",
                "amount": initial_balance,
                "timestamp": datetime.utcnow().isoformat(),
                "hash": self._generate_transaction_hash("create")
            })
            
            logger.info(f"Mock Hedera account created: {account_id} for {user_email}")
            
            return {
                "success": True,
                "account_id": account_id,
                "private_key": private_key,
                "initial_balance": initial_balance,
                "transaction_hash": self._generate_transaction_hash("create"),
                "network_fee": round(random.uniform(0.01, 0.05), 4)
            }
            
        except Exception as e:
            logger.error(f"Mock Hedera account creation failed: {e}")
            return {
                "success": False,
                "error": "Internal error during account creation"
            }
    
    async def get_balance(self, account_id: str) -> float:
        """Mock balance check with realistic behavior"""
        try:
            await self._simulate_network_delay(50, 200)
            
            if self.network_status != "active":
                raise Exception("Network unavailable")
            
            if self._should_fail():
                raise Exception("Balance query timeout")
            
            balance = self.mock_balances.get(account_id, 0.0)
            
            # Add small random fluctuations to simulate interest/fees
            if balance > 0 and random.random() < 0.1:  # 10% chance of small change
                fluctuation = round(random.uniform(-0.05, 0.02), 4)
                balance = max(0, balance + fluctuation)
                self.mock_balances[account_id] = balance
            
            return balance
            
        except Exception as e:
            logger.warning(f"Mock balance check failed for {account_id}: {e}")
            # Return cached balance if available
            return self.mock_balances.get(account_id, 0.0)
    
    async def transfer_funds(self, from_account: str, to_account: str, amount: float) -> Dict[str, Any]:
        """Mock fund transfer with comprehensive validation"""
        try:
            await self._simulate_network_delay(300, 1000)
            
            if self.network_status != "active":
                return {
                    "success": False,
                    "error": "Hedera network is currently unavailable"
                }
            
            # Validate input parameters
            if amount <= 0:
                return {
                    "success": False,
                    "error": "Transfer amount must be greater than zero"
                }
            
            if amount > 10000:
                return {
                    "success": False,
                    "error": "Transfer amount exceeds maximum limit ($10,000)"
                }
            
            # Check source account exists
            if from_account not in self.mock_balances:
                return {
                    "success": False,
                    "error": "Source account not found"
                }
            
            # Check sufficient funds (including network fee)
            network_fee = round(random.uniform(0.001, 0.01), 4)
            total_required = amount + network_fee
            
            if self.mock_balances[from_account] < total_required:
                return {
                    "success": False,
                    "error": f"Insufficient funds. Available: ${self.mock_balances[from_account]:.2f}, Required: ${total_required:.2f} (including fee)"
                }
            
            # Random failure simulation
            if self._should_fail():
                return {
                    "success": False,
                    "error": "Transfer failed due to network congestion. Please try again."
                }
            
            # Perform transfer
            self.mock_balances[from_account] -= total_required
            
            # Initialize destination account if it doesn't exist
            if to_account not in self.mock_balances:
                self.mock_balances[to_account] = 0.0
                self.transaction_history[to_account] = []
            
            self.mock_balances[to_account] += amount
            
            # Generate transaction hash
            tx_hash = self._generate_transaction_hash("transfer")
            timestamp = datetime.utcnow().isoformat()
            
            # Record transaction history for both accounts
            if from_account not in self.transaction_history:
                self.transaction_history[from_account] = []
            
            self.transaction_history[from_account].append({
                "type": "transfer_out",
                "amount": -amount,
                "fee": network_fee,
                "recipient": to_account,
                "timestamp": timestamp,
                "hash": tx_hash
            })
            
            self.transaction_history[to_account].append({
                "type": "transfer_in",
                "amount": amount,
                "sender": from_account,
                "timestamp": timestamp,
                "hash": tx_hash
            })
            
            logger.info(f"Mock transfer completed: {from_account} -> {to_account}, amount: ${amount}")
            
            return {
                "success": True,
                "transaction_hash": tx_hash,
                "from_account": from_account,
                "to_account": to_account,
                "amount": amount,
                "network_fee": network_fee,
                "new_balance": self.mock_balances[from_account],
                "timestamp": timestamp
            }
            
        except Exception as e:
            logger.error(f"Mock transfer error: {e}")
            return {
                "success": False,
                "error": "Internal error during transfer"
            }
    
    async def deposit_funds(self, account_id: str, amount: float) -> Dict[str, Any]:
        """Mock deposit with validation"""
        try:
            await self._simulate_network_delay(200, 600)
            
            if self.network_status != "active":
                return {
                    "success": False,
                    "error": "Hedera network is currently unavailable"
                }
            
            # Validate amount
            if amount <= 0:
                return {
                    "success": False,
                    "error": "Deposit amount must be greater than zero"
                }
            
            if amount > 10000:
                return {
                    "success": False,
                    "error": "Deposit amount exceeds maximum limit ($10,000)"
                }
            
            # Initialize account if it doesn't exist
            if account_id not in self.mock_balances:
                self.mock_balances[account_id] = 0.0
                self.transaction_history[account_id] = []
            
            # Random failure simulation
            if self._should_fail():
                return {
                    "success": False,
                    "error": "Deposit failed due to processing error. Please try again."
                }
            
            # Network fee for deposit
            network_fee = round(random.uniform(0.001, 0.005), 4)
            net_deposit = amount - network_fee
            
            # Perform deposit
            self.mock_balances[account_id] += net_deposit
            
            # Generate transaction details
            tx_hash = self._generate_transaction_hash("deposit")
            timestamp = datetime.utcnow().isoformat()
            
            # Record transaction history
            self.transaction_history[account_id].append({
                "type": "deposit",
                "amount": net_deposit,
                "fee": network_fee,
                "timestamp": timestamp,
                "hash": tx_hash
            })
            
            logger.info(f"Mock deposit completed: {account_id}, amount: ${amount}")
            
            return {
                "success": True,
                "transaction_hash": tx_hash,
                "account_id": account_id,
                "amount": amount,
                "net_amount": net_deposit,
                "network_fee": network_fee,
                "new_balance": self.mock_balances[account_id],
                "timestamp": timestamp
            }
            
        except Exception as e:
            logger.error(f"Mock deposit error: {e}")
            return {
                "success": False,
                "error": "Internal error during deposit"
            }
    
    async def get_transaction_history(self, account_id: str, limit: int = 50) -> Dict[str, Any]:
        """Mock transaction history retrieval"""
        try:
            await self._simulate_network_delay(100, 300)
            
            if self.network_status != "active":
                return {
                    "success": False,
                    "error": "Network unavailable"
                }
            
            if account_id not in self.transaction_history:
                return {
                    "success": True,
                    "transactions": [],
                    "count": 0
                }
            
            transactions = self.transaction_history[account_id][-limit:]
            
            return {
                "success": True,
                "transactions": transactions,
                "count": len(transactions),
                "total": len(self.transaction_history[account_id])
            }
            
        except Exception as e:
            logger.error(f"Transaction history error: {e}")
            return {
                "success": False,
                "error": "Failed to retrieve transaction history"
            }
    
    async def get_network_status(self) -> Dict[str, Any]:
        """Mock network status check"""
        try:
            await self._simulate_network_delay(50, 150)
            
            # Simulate occasional network issues
            if random.random() < 0.01:  # 1% chance of network issue
                self.network_status = "degraded"
            else:
                self.network_status = "active"
            
            return {
                "status": self.network_status,
                "timestamp": datetime.utcnow().isoformat(),
                "tps": random.randint(8000, 12000),  # Transactions per second
                "fees": {
                    "transfer": "~$0.0001 - $0.01",
                    "account_creation": "~$1.00",
                    "smart_contract": "~$0.05"
                }
            }
            
        except Exception as e:
            logger.error(f"Network status error: {e}")
            return {
                "status": "unknown",
                "error": str(e)
            }
    
    def set_network_status(self, status: str):
        """Set network status for testing"""
        self.network_status = status
        logger.info(f"Mock network status set to: {status}")
    
    def set_failure_rate(self, rate: float):
        """Set failure rate for testing"""
        self.failure_rate = max(0.0, min(1.0, rate))
        logger.info(f"Mock failure rate set to: {rate}")
    
    def get_account_info(self, account_id: str) -> Dict[str, Any]:
        """Get account information"""
        if account_id in self.mock_accounts:
            account_info = self.mock_accounts[account_id].copy()
            account_info["balance"] = self.mock_balances.get(account_id, 0.0)
            # Don't return private key for security
            del account_info["private_key"]
            return account_info
        return None
    
    def reset_mock_data(self):
        """Reset all mock data (for testing)"""
        self.mock_accounts.clear()
        self.mock_balances.clear()
        self.transaction_history.clear()
        self.network_status = "active"
        logger.info("Mock Hedera service data reset")


# Global instance
hedera_service = MockHederaService()
