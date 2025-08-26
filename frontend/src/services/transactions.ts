

import api from './api'
import { 
  Transaction, 
  TransferRequest, 
  DepositRequest, 
  WithdrawalRequest,
  TransactionAnalytics,
  ApiResponse
} from '../types'
import { validateAmount, validateAccountId } from './accounts'

export class TransactionError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message)
    this.name = 'TransactionError'
  }
}

// Get all transactions for the current user
export async function getTransactions(
  limit: number = 50,
  offset: number = 0,
  transactionType?: string,
  days: number = 30
): Promise<Transaction[]> {
  try {
    const params = new URLSearchParams()
    params.append('limit', Math.min(limit, 100).toString())
    params.append('offset', Math.max(offset, 0).toString())
    params.append('days', Math.min(Math.max(days, 1), 365).toString())
    
    if (transactionType && ['deposit', 'withdrawal', 'transfer'].includes(transactionType)) {
      params.append('transaction_type', transactionType)
    }
    
    const response = await api.get(`/transactions/?${params}`)
    
    if (!Array.isArray(response.data)) {
      throw new TransactionError('Invalid response format', 'INVALID_RESPONSE')
    }
    
    return response.data
  } catch (error: any) {
    console.error('Get transactions failed:', error)
    
    if (error.status === 401) {
      throw new TransactionError('Please log in to view transactions', 'UNAUTHORIZED', 401)
    } else {
      throw new TransactionError(
        error.message || 'Failed to load transactions. Please try again.',
        'FETCH_FAILED'
      )
    }
  }
}

// Get transactions for a specific account
export async function getAccountTransactions(
  accountId: number,
  limit: number = 50,
  offset: number = 0,
  transactionType?: string
): Promise<Transaction[]> {
  try {
    if (!accountId || accountId <= 0) {
      throw new TransactionError('Invalid account ID', 'INVALID_ID')
    }
    
    const params = new URLSearchParams()
    params.append('limit', Math.min(limit, 100).toString())
    params.append('offset', Math.max(offset, 0).toString())
    
    if (transactionType && ['deposit', 'withdrawal', 'transfer'].includes(transactionType)) {
      params.append('transaction_type', transactionType)
    }
    
    const response = await api.get(`/transactions/account/${accountId}?${params}`)
    
    if (!Array.isArray(response.data)) {
      throw new TransactionError('Invalid response format', 'INVALID_RESPONSE')
    }
    
    return response.data
  } catch (error: any) {
    console.error(`Get account transactions failed for account ${accountId}:`, error)
    
    if (error.status === 404) {
      throw new TransactionError('Account not found', 'ACCOUNT_NOT_FOUND', 404)
    } else if (error.status === 403) {
      throw new TransactionError('You do not have access to this account', 'FORBIDDEN', 403)
    } else {
      throw new TransactionError(
        error.message || 'Failed to load account transactions',
        'FETCH_FAILED'
      )
    }
  }
}

// Get specific transaction
export async function getTransaction(transactionId: number): Promise<Transaction> {
  try {
    if (!transactionId || transactionId <= 0) {
      throw new TransactionError('Invalid transaction ID', 'INVALID_ID')
    }
    
    const response = await api.get(`/transactions/${transactionId}`)
    
    if (!response.data || typeof response.data !== 'object') {
      throw new TransactionError('Invalid transaction data', 'INVALID_DATA')
    }
    
    return response.data
  } catch (error: any) {
    console.error(`Get transaction ${transactionId} failed:`, error)
    
    if (error.status === 404) {
      throw new TransactionError('Transaction not found', 'NOT_FOUND', 404)
    } else {
      throw new TransactionError(
        error.message || 'Failed to load transaction details',
        'FETCH_FAILED'
      )
    }
  }
}

// Transfer funds between accounts
export async function transferFunds(request: TransferRequest): Promise<ApiResponse> {
  try {
    // Validate request
    const validation = validateTransferRequest(request)
    if (!validation.isValid) {
      throw new TransactionError(validation.error!, 'VALIDATION_ERROR', 400)
    }
    
    const response = await api.post('/transactions/transfer', request)
    
    if (!response.data || typeof response.data.success !== 'boolean') {
      throw new TransactionError('Invalid response from server', 'INVALID_RESPONSE')
    }
    
    return response.data
  } catch (error: any) {
    console.error('Transfer failed:', error)
    
    if (error.status === 400) {
      if (error.message?.includes('Insufficient funds')) {
        throw new TransactionError(
          error.message,
          'INSUFFICIENT_FUNDS',
          400
        )
      } else if (error.message?.includes('same account')) {
        throw new TransactionError(
          'Cannot transfer to the same account',
          'SELF_TRANSFER',
          400
        )
      } else {
        throw new TransactionError(
          error.message || 'Transfer failed due to invalid data',
          'INVALID_REQUEST',
          400
        )
      }
    } else if (error.status === 404) {
      throw new TransactionError('Source account not found', 'ACCOUNT_NOT_FOUND', 404)
    } else if (error.status === 500) {
      throw new TransactionError(
        'Transfer failed due to blockchain network issues. Please try again.',
        'BLOCKCHAIN_ERROR',
        500
      )
    } else {
      throw new TransactionError(
        error.message || 'Transfer failed. Please try again.',
        'TRANSFER_FAILED'
      )
    }
  }
}

// Deposit funds to account
export async function depositFunds(request: DepositRequest): Promise<ApiResponse> {
  try {
    // Validate request
    const validation = validateDepositRequest(request)
    if (!validation.isValid) {
      throw new TransactionError(validation.error!, 'VALIDATION_ERROR', 400)
    }
    
    const response = await api.post('/transactions/deposit', request)
    
    if (!response.data || typeof response.data.success !== 'boolean') {
      throw new TransactionError('Invalid response from server', 'INVALID_RESPONSE')
    }
    
    return response.data
  } catch (error: any) {
    console.error('Deposit failed:', error)
    
    if (error.status === 400) {
      throw new TransactionError(
        error.message || 'Deposit failed due to invalid data',
        'INVALID_REQUEST',
        400
      )
    } else if (error.status === 404) {
      throw new TransactionError('Account not found', 'ACCOUNT_NOT_FOUND', 404)
    } else if (error.status === 500) {
      throw new TransactionError(
        'Deposit failed due to blockchain network issues. Please try again.',
        'BLOCKCHAIN_ERROR',
        500
      )
    } else {
      throw new TransactionError(
        error.message || 'Deposit failed. Please try again.',
        'DEPOSIT_FAILED'
      )
    }
  }
}

// Withdraw funds from account
export async function withdrawFunds(request: WithdrawalRequest): Promise<ApiResponse> {
  try {
    // Validate request
    const validation = validateWithdrawalRequest(request)
    if (!validation.isValid) {
      throw new TransactionError(validation.error!, 'VALIDATION_ERROR', 400)
    }
    
    const response = await api.post('/transactions/withdraw', request)
    
    if (!response.data || typeof response.data.success !== 'boolean') {
      throw new TransactionError('Invalid response from server', 'INVALID_RESPONSE')
    }
    
    return response.data
  } catch (error: any) {
    console.error('Withdrawal failed:', error)
    
    if (error.status === 400) {
      if (error.message?.includes('Insufficient funds')) {
        throw new TransactionError(
          error.message,
          'INSUFFICIENT_FUNDS',
          400
        )
      } else {
        throw new TransactionError(
          error.message || 'Withdrawal failed due to invalid data',
          'INVALID_REQUEST',
          400
        )
      }
    } else if (error.status === 404) {
      throw new TransactionError('Account not found', 'ACCOUNT_NOT_FOUND', 404)
    } else if (error.status === 500) {
      throw new TransactionError(
        'Withdrawal failed due to blockchain network issues. Please try again.',
        'BLOCKCHAIN_ERROR',
        500
      )
    } else {
      throw new TransactionError(
        error.message || 'Withdrawal failed. Please try again.',
        'WITHDRAWAL_FAILED'
      )
    }
  }
}

// Get transaction analytics
export async function getTransactionAnalytics(days: number = 30): Promise<TransactionAnalytics> {
  try {
    const validDays = Math.min(Math.max(days, 1), 365)
    
    const response = await api.get(`/transactions/analytics/summary?days=${validDays}`)
    
    if (!response.data?.success || !response.data?.data) {
      throw new TransactionError('Invalid analytics response', 'INVALID_RESPONSE')
    }
    
    return response.data.data
  } catch (error: any) {
    console.error('Get analytics failed:', error)
    
    throw new TransactionError(
      error.message || 'Failed to load transaction analytics',
      'ANALYTICS_FAILED'
    )
  }
}

// Validation functions
export function validateTransferRequest(request: TransferRequest): { isValid: boolean; error?: string } {
  if (!request.from_account_id || request.from_account_id <= 0) {
    return { isValid: false, error: 'Invalid source account' }
  }
  
  if (!request.to_account_id || typeof request.to_account_id !== 'string') {
    return { isValid: false, error: 'Recipient account ID is required' }
  }
  
  if (!validateAccountId(request.to_account_id)) {
    return { isValid: false, error: 'Invalid recipient account ID format (should be 0.0.XXXXXX)' }
  }
  
  const amountValidation = validateAmount(request.amount)
  if (!amountValidation.isValid) {
    return { isValid: false, error: amountValidation.error }
  }
  
  if (request.description && request.description.length > 255) {
    return { isValid: false, error: 'Description cannot exceed 255 characters' }
  }
  
  return { isValid: true }
}

export function validateDepositRequest(request: DepositRequest): { isValid: boolean; error?: string } {
  if (!request.account_id || request.account_id <= 0) {
    return { isValid: false, error: 'Invalid account ID' }
  }
  
  const amountValidation = validateAmount(request.amount)
  if (!amountValidation.isValid) {
    return { isValid: false, error: amountValidation.error }
  }
  
  if (request.description && request.description.length > 255) {
    return { isValid: false, error: 'Description cannot exceed 255 characters' }
  }
  
  return { isValid: true }
}

export function validateWithdrawalRequest(request: WithdrawalRequest): { isValid: boolean; error?: string } {
  if (!request.account_id || request.account_id <= 0) {
    return { isValid: false, error: 'Invalid account ID' }
  }
  
  const amountValidation = validateAmount(request.amount)
  if (!amountValidation.isValid) {
    return { isValid: false, error: amountValidation.error }
  }
  
  if (request.description && request.description.length > 255) {
    return { isValid: false, error: 'Description cannot exceed 255 characters' }
  }
  
  return { isValid: true }
}

// Utility functions
export function formatTransactionType(type: string): string {
  switch (type.toLowerCase()) {
    case 'deposit':
      return 'Deposit'
    case 'withdrawal':
      return 'Withdrawal'
    case 'transfer':
      return 'Transfer'
    default:
      return type
  }
}

export function getTransactionTypeColor(type: string): string {
  switch (type.toLowerCase()) {
    case 'deposit':
      return 'text-green-600'
    case 'withdrawal':
      return 'text-red-600'
    case 'transfer':
      return 'text-blue-600'
    default:
      return 'text-gray-600'
  }
}

export function formatTransactionAmount(amount: number, type: string): string {
  const formattedAmount = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(amount))
  
  // Show sign based on transaction type and amount
  if (type === 'deposit' || (type === 'transfer' && amount > 0)) {
    return `+${formattedAmount}`
  } else if (type === 'withdrawal' || (type === 'transfer' && amount < 0)) {
    return `-${formattedAmount}`
  } else {
    return formattedAmount
  }
}

export function formatTransactionDate(dateString: string): string {
  try {
    const date = new Date(dateString)
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date)
  } catch {
    return dateString
  }
}

export function getTransactionStatus(status: string): { text: string; color: string } {
  switch (status.toLowerCase()) {
    case 'completed':
      return { text: 'Completed', color: 'text-green-600 bg-green-100' }
    case 'pending':
      return { text: 'Pending', color: 'text-yellow-600 bg-yellow-100' }
    case 'failed':
      return { text: 'Failed', color: 'text-red-600 bg-red-100' }
    default:
      return { text: status, color: 'text-gray-600 bg-gray-100' }
  }
}
