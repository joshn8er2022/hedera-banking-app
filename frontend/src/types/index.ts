

export interface User {
  id: number
  email: string
  created_at: string
}

export interface BankAccount {
  id: number
  hedera_account_id: string
  balance: number
  created_at: string
}

export interface Transaction {
  id: number
  transaction_type: string
  amount: number
  recipient_account?: string
  description?: string
  timestamp: string
  status: string
}

export interface AuthTokens {
  access_token: string
  refresh_token: string
  token_type: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface RegisterData {
  email: string
  password: string
}

export interface TransferRequest {
  from_account_id: number
  to_account_id: string
  amount: number
  description?: string
}

export interface DepositRequest {
  account_id: number
  amount: number
  description?: string
}

export interface WithdrawalRequest {
  account_id: number
  amount: number
  description?: string
}

export interface ApiResponse<T = any> {
  success: boolean
  message?: string
  data?: T
  error?: string
  error_code?: string
  details?: string
}

// Form validation types
export interface ValidationError {
  field: string
  message: string
}

export interface FormState {
  isSubmitting: boolean
  errors: ValidationError[]
  isValid: boolean
}

// UI component types
export interface LoadingState {
  isLoading: boolean
  message?: string
}

export interface NotificationState {
  type: 'success' | 'error' | 'warning' | 'info'
  title: string
  message: string
  timestamp: Date
}

// Transaction analytics
export interface TransactionAnalytics {
  total_transactions: number
  total_deposits: number
  total_withdrawals: number
  total_transfers: number
  net_flow: number
  by_type: {
    deposits: number
    withdrawals: number
    transfers: number
  }
  period_days: number
}

// Network status
export interface NetworkStatus {
  status: 'active' | 'degraded' | 'down' | 'unknown'
  timestamp: string
  tps?: number
  fees?: {
    transfer: string
    account_creation: string
    smart_contract: string
  }
}

// Health check
export interface HealthCheck {
  status: string
  timestamp: string
  database: string
  hedera_network: string
  version: string
  uptime_seconds: number
}

// Application state
export interface AppState {
  user: User | null
  accounts: BankAccount[]
  transactions: Transaction[]
  analytics: TransactionAnalytics | null
  networkStatus: NetworkStatus | null
  loading: {
    auth: boolean
    accounts: boolean
    transactions: boolean
    operations: boolean
  }
}

// Error types
export interface AppError extends Error {
  code?: string
  status?: number
  details?: string
}

// Pagination
export interface PaginationParams {
  page: number
  limit: number
  offset: number
}

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  per_page: number
  pages: number
  has_next: boolean
  has_prev: boolean
}
