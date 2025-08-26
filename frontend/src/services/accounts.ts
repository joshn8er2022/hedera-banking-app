

import api, { retryRequest } from './api'
import { BankAccount, ApiResponse } from '../types'

export class AccountError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message)
    this.name = 'AccountError'
  }
}

export async function getAccounts(): Promise<BankAccount[]> {
  try {
    const response = await api.get('/accounts/')
    
    if (!Array.isArray(response.data)) {
      throw new AccountError('Invalid response format', 'INVALID_RESPONSE')
    }
    
    return response.data
  } catch (error: any) {
    console.error('Get accounts failed:', error)
    
    if (error.status === 401) {
      throw new AccountError('Please log in to view your accounts', 'UNAUTHORIZED', 401)
    } else if (error.status === 503) {
      throw new AccountError('Banking service is temporarily unavailable', 'SERVICE_UNAVAILABLE', 503)
    } else {
      throw new AccountError(
        error.message || 'Failed to load accounts. Please try again.',
        'FETCH_FAILED'
      )
    }
  }
}

export async function getAccount(accountId: number): Promise<BankAccount> {
  try {
    if (!accountId || accountId <= 0) {
      throw new AccountError('Invalid account ID', 'INVALID_ID')
    }
    
    const response = await api.get(`/accounts/${accountId}`)
    
    if (!response.data || typeof response.data !== 'object') {
      throw new AccountError('Invalid account data received', 'INVALID_DATA')
    }
    
    return response.data
  } catch (error: any) {
    console.error(`Get account ${accountId} failed:`, error)
    
    if (error.status === 404) {
      throw new AccountError('Account not found', 'NOT_FOUND', 404)
    } else if (error.status === 403) {
      throw new AccountError('You do not have access to this account', 'FORBIDDEN', 403)
    } else {
      throw new AccountError(
        error.message || 'Failed to load account details',
        'FETCH_FAILED'
      )
    }
  }
}

export async function createAccount(): Promise<ApiResponse> {
  try {
    const response = await api.post('/accounts/create', {})
    
    if (!response.data || typeof response.data.success !== 'boolean') {
      throw new AccountError('Invalid response from server', 'INVALID_RESPONSE')
    }
    
    return response.data
  } catch (error: any) {
    console.error('Create account failed:', error)
    
    if (error.status === 400) {
      if (error.message?.includes('Maximum number')) {
        throw new AccountError(
          'You have reached the maximum number of accounts (5)',
          'LIMIT_EXCEEDED',
          400
        )
      } else {
        throw new AccountError(
          error.message || 'Account creation failed due to invalid data',
          'INVALID_REQUEST',
          400
        )
      }
    } else if (error.status === 500) {
      throw new AccountError(
        'Account creation failed. The blockchain network may be experiencing issues.',
        'BLOCKCHAIN_ERROR',
        500
      )
    } else {
      throw new AccountError(
        error.message || 'Failed to create account. Please try again.',
        'CREATION_FAILED'
      )
    }
  }
}

export async function deleteAccount(accountId: number): Promise<ApiResponse> {
  try {
    if (!accountId || accountId <= 0) {
      throw new AccountError('Invalid account ID', 'INVALID_ID')
    }
    
    const response = await api.delete(`/accounts/${accountId}`)
    
    if (!response.data || typeof response.data.success !== 'boolean') {
      throw new AccountError('Invalid response from server', 'INVALID_RESPONSE')
    }
    
    return response.data
  } catch (error: any) {
    console.error(`Delete account ${accountId} failed:`, error)
    
    if (error.status === 404) {
      throw new AccountError('Account not found', 'NOT_FOUND', 404)
    } else if (error.status === 400) {
      if (error.message?.includes('balance')) {
        throw new AccountError(
          'Cannot delete account with remaining balance. Please transfer funds first.',
          'HAS_BALANCE',
          400
        )
      } else {
        throw new AccountError(
          error.message || 'Account deletion failed',
          'INVALID_REQUEST',
          400
        )
      }
    } else if (error.status === 403) {
      throw new AccountError('You do not have permission to delete this account', 'FORBIDDEN', 403)
    } else {
      throw new AccountError(
        error.message || 'Failed to delete account. Please try again.',
        'DELETE_FAILED'
      )
    }
  }
}

export async function getAccountBalance(accountId: number): Promise<{ balance: number; lastUpdated: string }> {
  try {
    if (!accountId || accountId <= 0) {
      throw new AccountError('Invalid account ID', 'INVALID_ID')
    }
    
    const response = await api.get(`/accounts/${accountId}/balance`)
    
    if (!response.data?.success || !response.data?.data) {
      throw new AccountError('Invalid balance response', 'INVALID_RESPONSE')
    }
    
    return {
      balance: response.data.data.balance,
      lastUpdated: response.data.data.last_updated
    }
  } catch (error: any) {
    console.error(`Get balance for account ${accountId} failed:`, error)
    
    if (error.status === 404) {
      throw new AccountError('Account not found', 'NOT_FOUND', 404)
    } else if (error.status === 403) {
      throw new AccountError('You do not have access to this account', 'FORBIDDEN', 403)
    } else {
      throw new AccountError(
        error.message || 'Failed to get account balance',
        'BALANCE_FETCH_FAILED'
      )
    }
  }
}

export async function refreshAccountBalance(accountId: number): Promise<BankAccount> {
  try {
    // This will fetch the account with updated balance from the blockchain
    return await retryRequest(() => api.get(`/accounts/${accountId}`), 2, 1000)
  } catch (error: any) {
    console.error(`Refresh balance for account ${accountId} failed:`, error)
    throw new AccountError(
      error.message || 'Failed to refresh account balance',
      'BALANCE_REFRESH_FAILED'
    )
  }
}

export async function refreshAllAccountBalances(): Promise<BankAccount[]> {
  try {
    // This will fetch all accounts with updated balances
    return await retryRequest(() => api.get('/accounts/'), 2, 1000)
  } catch (error: any) {
    console.error('Refresh all balances failed:', error)
    throw new AccountError(
      error.message || 'Failed to refresh account balances',
      'BALANCE_REFRESH_FAILED'
    )
  }
}

// Validation helpers
export function validateAccountId(accountId: string): boolean {
  const hederaIdPattern = /^0\.0\.\d+$/
  return hederaIdPattern.test(accountId)
}

export function formatAccountId(accountId: string): string {
  if (!accountId) return ''
  
  // If it's already formatted correctly, return as is
  if (validateAccountId(accountId)) {
    return accountId
  }
  
  // Try to extract just the number part
  const numberMatch = accountId.match(/\d+/)
  if (numberMatch) {
    return `0.0.${numberMatch[0]}`
  }
  
  return accountId
}

export function formatBalance(balance: number): string {
  if (typeof balance !== 'number' || isNaN(balance)) {
    return '$0.00'
  }
  
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(balance)
}

export function parseAmount(amountStr: string): number {
  if (!amountStr || typeof amountStr !== 'string') {
    return 0
  }
  
  // Remove currency symbols and whitespace
  const cleaned = amountStr.replace(/[$,\s]/g, '')
  const parsed = parseFloat(cleaned)
  
  return isNaN(parsed) ? 0 : Math.round(parsed * 100) / 100 // Round to 2 decimal places
}

export function validateAmount(amount: number): { isValid: boolean; error?: string } {
  if (typeof amount !== 'number' || isNaN(amount)) {
    return { isValid: false, error: 'Amount must be a valid number' }
  }
  
  if (amount <= 0) {
    return { isValid: false, error: 'Amount must be greater than zero' }
  }
  
  if (amount < 0.01) {
    return { isValid: false, error: 'Amount must be at least $0.01' }
  }
  
  if (amount > 10000) {
    return { isValid: false, error: 'Amount cannot exceed $10,000' }
  }
  
  // Check decimal places
  if (Math.round(amount * 100) !== amount * 100) {
    return { isValid: false, error: 'Amount can have at most 2 decimal places' }
  }
  
  return { isValid: true }
}
