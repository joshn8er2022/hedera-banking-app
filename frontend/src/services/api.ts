

import axios, { AxiosError, AxiosResponse } from 'axios'
import { AuthTokens, AppError } from '../types'

const API_BASE_URL = '/api/v1'

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 30 seconds
  headers: {
    'Content-Type': 'application/json',
  },
})

let isRefreshing = false
let refreshSubscribers: Array<(token: string) => void> = []

// Helper functions for token management
const getStoredTokens = (): AuthTokens | null => {
  try {
    const tokens = localStorage.getItem('auth_tokens')
    return tokens ? JSON.parse(tokens) : null
  } catch {
    return null
  }
}

const setStoredTokens = (tokens: AuthTokens): void => {
  localStorage.setItem('auth_tokens', JSON.stringify(tokens))
}

const clearStoredTokens = (): void => {
  localStorage.removeItem('auth_tokens')
  localStorage.removeItem('user_data')
}

// Add token to refresh queue
const subscribeTokenRefresh = (callback: (token: string) => void): void => {
  refreshSubscribers.push(callback)
}

// Notify all subscribers with new token
const onRefreshed = (token: string): void => {
  refreshSubscribers.forEach((callback) => callback(token))
  refreshSubscribers = []
}

// Clear refresh queue
const onRefreshError = (): void => {
  refreshSubscribers = []
  clearStoredTokens()
  // Redirect to login
  if (typeof window !== 'undefined') {
    window.location.href = '/login'
  }
}

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const tokens = getStoredTokens()
    
    if (tokens?.access_token) {
      config.headers.Authorization = `Bearer ${tokens.access_token}`
    }
    
    // Add request timestamp for debugging
    ;(config as any).metadata = { startTime: new Date() }
    
    return config
  },
  (error) => {
    return Promise.reject(createAppError(error))
  }
)

// Response interceptor for token refresh and error handling
api.interceptors.response.use(
  (response: AxiosResponse) => {
    // Calculate request duration for performance monitoring
    const duration = new Date().getTime() - (response.config as any).metadata?.startTime?.getTime()
    
    if (duration > 5000) { // Log slow requests
      console.warn(`Slow API request: ${response.config.url} took ${duration}ms`)
    }
    
    return response
  },
  async (error: AxiosError) => {
    const originalRequest: any = error.config
    
    // Check if it's an auth error and we haven't already tried to refresh
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      originalRequest.url !== '/auth/login' &&
      originalRequest.url !== '/auth/register' &&
      originalRequest.url !== '/auth/refresh'
    ) {
      
      if (isRefreshing) {
        // If token is being refreshed, queue this request
        return new Promise((resolve) => {
          subscribeTokenRefresh((token: string) => {
            originalRequest.headers.Authorization = `Bearer ${token}`
            resolve(api(originalRequest))
          })
        })
      }
      
      originalRequest._retry = true
      isRefreshing = true
      
      try {
        const tokens = getStoredTokens()
        
        if (!tokens?.refresh_token) {
          throw new Error('No refresh token available')
        }
        
        // Attempt to refresh token
        const response = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          { refresh_token: tokens.refresh_token },
          { headers: { 'Content-Type': 'application/json' } }
        )
        
        const newTokens: AuthTokens = response.data
        setStoredTokens(newTokens)
        
        // Update the original request with new token
        originalRequest.headers.Authorization = `Bearer ${newTokens.access_token}`
        
        // Notify all queued requests
        onRefreshed(newTokens.access_token)
        isRefreshing = false
        
        // Retry the original request
        return api(originalRequest)
        
      } catch (refreshError) {
        console.error('Token refresh failed:', refreshError)
        isRefreshing = false
        onRefreshError()
        
        return Promise.reject(createAppError(error))
      }
    }
    
    return Promise.reject(createAppError(error))
  }
)

// Create standardized error object
const createAppError = (error: any): AppError => {
  const appError = new Error() as AppError
  
  if (axios.isAxiosError(error)) {
    appError.message = error.response?.data?.error || 
                      error.response?.data?.detail || 
                      error.message || 
                      'An unexpected error occurred'
    appError.code = error.response?.data?.error_code || error.code
    appError.status = error.response?.status
    appError.details = error.response?.data?.details
    
    // Handle specific error cases
    switch (error.response?.status) {
      case 400:
        appError.name = 'ValidationError'
        break
      case 401:
        appError.name = 'AuthenticationError'
        break
      case 403:
        appError.name = 'AuthorizationError'
        break
      case 404:
        appError.name = 'NotFoundError'
        break
      case 422:
        appError.name = 'ValidationError'
        break
      case 429:
        appError.name = 'RateLimitError'
        break
      case 500:
        appError.name = 'ServerError'
        break
      case 503:
        appError.name = 'ServiceUnavailableError'
        break
      default:
        appError.name = 'APIError'
    }
  } else {
    appError.message = error.message || 'An unexpected error occurred'
    appError.name = 'NetworkError'
  }
  
  return appError
}

// Helper function to check if user is authenticated
export const isAuthenticated = (): boolean => {
  const tokens = getStoredTokens()
  return !!tokens?.access_token
}

// Helper function to get current token
export const getCurrentToken = (): string | null => {
  const tokens = getStoredTokens()
  return tokens?.access_token || null
}

// Request retry helper
export const retryRequest = async <T = any>(
  requestFn: () => Promise<AxiosResponse<T>>,
  maxRetries: number = 3,
  delay: number = 1000
): Promise<T> => {
  let lastError: any
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await requestFn()
      return response.data
    } catch (error) {
      lastError = error
      
      // Don't retry for certain error codes
      if (axios.isAxiosError(error)) {
        const status = error.response?.status
        if (status && [400, 401, 403, 404, 422].includes(status)) {
          throw createAppError(error)
        }
      }
      
      // If this is the last attempt, throw the error
      if (attempt === maxRetries) {
        throw createAppError(lastError)
      }
      
      // Wait before retrying
      await new Promise(resolve => setTimeout(resolve, delay * attempt))
    }
  }
  
  throw createAppError(lastError)
}

// Health check function
export const checkAPIHealth = async (): Promise<boolean> => {
  try {
    await axios.get(`${API_BASE_URL.replace('/api/v1', '')}/health`, { timeout: 5000 })
    return true
  } catch {
    return false
  }
}

// Network status check
export const getNetworkStatus = async () => {
  try {
    const response = await api.get('/dev/network-status')
    return response.data
  } catch (error) {
    console.error('Failed to get network status:', error)
    return { status: 'unknown', error: 'Failed to connect' }
  }
}

export default api
