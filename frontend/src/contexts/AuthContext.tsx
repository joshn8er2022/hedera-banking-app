

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { User, AuthTokens, LoginCredentials, RegisterData, AppError } from '../types'
import * as authService from '../services/auth'
import toast from 'react-hot-toast'

interface AuthState {
  user: User | null
  tokens: AuthTokens | null
  isAuthenticated: boolean
  isLoading: boolean
  error: AppError | null
}

interface AuthContextType extends AuthState {
  login: (credentials: LoginCredentials) => Promise<void>
  register: (data: RegisterData) => Promise<void>
  logout: () => Promise<void>
  refreshSession: () => Promise<void>
  clearError: () => void
  validateSession: () => Promise<boolean>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    tokens: null,
    isAuthenticated: false,
    isLoading: true,
    error: null
  })

  // Update authentication state
  const updateAuthState = useCallback((updates: Partial<AuthState>) => {
    setState(prev => ({ ...prev, ...updates }))
  }, [])

  // Clear error
  const clearError = useCallback(() => {
    updateAuthState({ error: null })
  }, [updateAuthState])

  // Initialize authentication on mount
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        updateAuthState({ isLoading: true, error: null })
        
        const storedTokens = authService.getStoredTokens()
        const storedUser = authService.getStoredUser()
        
        if (!storedTokens || !storedUser) {
          updateAuthState({
            user: null,
            tokens: null,
            isAuthenticated: false,
            isLoading: false
          })
          return
        }
        
        // Check if token is expired
        if (authService.isTokenExpired(storedTokens.access_token)) {
          console.log('Access token expired, attempting refresh...')
          
          try {
            const newTokens = await authService.refreshToken()
            const userData = await authService.getCurrentUser(newTokens.access_token)
            
            updateAuthState({
              user: userData,
              tokens: newTokens,
              isAuthenticated: true,
              isLoading: false,
              error: null
            })
            
            console.log('Token refreshed successfully')
          } catch (refreshError) {
            console.warn('Token refresh failed:', refreshError)
            
            // Clear invalid tokens and redirect to login
            authService.clearAuthData()
            updateAuthState({
              user: null,
              tokens: null,
              isAuthenticated: false,
              isLoading: false,
              error: refreshError as AppError
            })
          }
        } else {
          // Token is still valid, verify with server
          try {
            const isValid = await authService.validateToken()
            
            if (isValid) {
              updateAuthState({
                user: storedUser,
                tokens: storedTokens,
                isAuthenticated: true,
                isLoading: false,
                error: null
              })
            } else {
              throw new Error('Token validation failed')
            }
          } catch (validationError) {
            console.warn('Token validation failed, clearing auth data')
            authService.clearAuthData()
            updateAuthState({
              user: null,
              tokens: null,
              isAuthenticated: false,
              isLoading: false,
              error: null
            })
          }
        }
        
      } catch (error) {
        console.error('Auth initialization failed:', error)
        updateAuthState({
          user: null,
          tokens: null,
          isAuthenticated: false,
          isLoading: false,
          error: error as AppError
        })
      }
    }

    initializeAuth()
  }, [updateAuthState])

  // Login function
  const login = useCallback(async (credentials: LoginCredentials): Promise<void> => {
    try {
      updateAuthState({ isLoading: true, error: null })
      
      // Validate credentials
      if (!credentials.email || !credentials.password) {
        throw new authService.AuthError('Email and password are required', 'MISSING_CREDENTIALS')
      }
      
      if (!authService.validateEmail(credentials.email)) {
        throw new authService.AuthError('Please enter a valid email address', 'INVALID_EMAIL')
      }
      
      const { tokens, user } = await authService.login(credentials)
      
      updateAuthState({
        user,
        tokens,
        isAuthenticated: true,
        isLoading: false,
        error: null
      })
      
      toast.success(`Welcome back, ${user.email}!`)
      
    } catch (error) {
      console.error('Login failed:', error)
      
      const authError = error as authService.AuthError
      updateAuthState({
        isLoading: false,
        error: authError
      })
      
      // Show appropriate error message
      if (authError.code === 'RATE_LIMITED') {
        toast.error('Too many login attempts. Please wait and try again.')
      } else if (authError.code === 'INVALID_CREDENTIALS') {
        toast.error('Invalid email or password. Please check your credentials.')
      } else {
        toast.error(authError.message || 'Login failed. Please try again.')
      }
      
      throw authError
    }
  }, [updateAuthState])

  // Register function
  const register = useCallback(async (data: RegisterData): Promise<void> => {
    try {
      updateAuthState({ isLoading: true, error: null })
      
      // Validate registration data
      if (!data.email || !data.password) {
        throw new authService.AuthError('Email and password are required', 'MISSING_DATA')
      }
      
      if (!authService.validateEmail(data.email)) {
        throw new authService.AuthError('Please enter a valid email address', 'INVALID_EMAIL')
      }
      
      const passwordValidation = authService.validatePassword(data.password)
      if (!passwordValidation.isValid) {
        throw new authService.AuthError(passwordValidation.errors[0], 'WEAK_PASSWORD')
      }
      
      // Register user
      await authService.register(data)
      
      // Auto-login after successful registration
      const { tokens, user } = await authService.login({
        email: data.email,
        password: data.password
      })
      
      updateAuthState({
        user,
        tokens,
        isAuthenticated: true,
        isLoading: false,
        error: null
      })
      
      toast.success(`Welcome to Hedera Banking, ${user.email}!`)
      
    } catch (error) {
      console.error('Registration failed:', error)
      
      const authError = error as authService.AuthError
      updateAuthState({
        isLoading: false,
        error: authError
      })
      
      // Show appropriate error message
      if (authError.code === 'EMAIL_EXISTS') {
        toast.error('This email is already registered. Please use a different email or try logging in.')
      } else if (authError.code === 'WEAK_PASSWORD') {
        toast.error(authError.message)
      } else if (authError.code === 'RATE_LIMITED') {
        toast.error('Too many registration attempts. Please wait and try again.')
      } else {
        toast.error(authError.message || 'Registration failed. Please try again.')
      }
      
      throw authError
    }
  }, [updateAuthState])

  // Logout function
  const logout = useCallback(async (): Promise<void> => {
    try {
      updateAuthState({ isLoading: true })
      
      await authService.logout()
      
      updateAuthState({
        user: null,
        tokens: null,
        isAuthenticated: false,
        isLoading: false,
        error: null
      })
      
      toast.success('You have been logged out successfully')
      
    } catch (error) {
      console.error('Logout failed:', error)
      
      // Clear local data even if server logout fails
      authService.clearAuthData()
      updateAuthState({
        user: null,
        tokens: null,
        isAuthenticated: false,
        isLoading: false,
        error: null
      })
      
      toast.success('You have been logged out')
    }
  }, [updateAuthState])

  // Refresh session
  const refreshSession = useCallback(async (): Promise<void> => {
    try {
      const newTokens = await authService.refreshToken()
      const userData = await authService.getCurrentUser(newTokens.access_token)
      
      updateAuthState({
        user: userData,
        tokens: newTokens,
        isAuthenticated: true,
        error: null
      })
      
    } catch (error) {
      console.error('Session refresh failed:', error)
      
      // Clear invalid tokens
      authService.clearAuthData()
      updateAuthState({
        user: null,
        tokens: null,
        isAuthenticated: false,
        error: error as AppError
      })
      
      throw error
    }
  }, [updateAuthState])

  // Validate session
  const validateSession = useCallback(async (): Promise<boolean> => {
    try {
      if (!state.tokens?.access_token) {
        return false
      }
      
      const isValid = await authService.validateToken()
      
      if (!isValid) {
        await logout()
        return false
      }
      
      return true
    } catch (error) {
      console.error('Session validation failed:', error)
      await logout()
      return false
    }
  }, [state.tokens, logout])

  // Auto-refresh token before expiration
  useEffect(() => {
    if (!state.tokens?.access_token || !state.isAuthenticated) {
      return
    }
    
    const expiryTime = authService.getTokenExpiryTime(state.tokens.access_token)
    if (!expiryTime) {
      return
    }
    
    // Refresh token 5 minutes before expiration
    const refreshTime = expiryTime.getTime() - Date.now() - (5 * 60 * 1000)
    
    if (refreshTime > 0) {
      const timeoutId = setTimeout(async () => {
        try {
          await refreshSession()
          console.log('Token auto-refreshed')
        } catch (error) {
          console.error('Auto-refresh failed:', error)
          toast.error('Your session has expired. Please log in again.')
        }
      }, refreshTime)
      
      return () => clearTimeout(timeoutId)
    }
  }, [state.tokens, state.isAuthenticated, refreshSession])

  const contextValue: AuthContextType = {
    ...state,
    login,
    register,
    logout,
    refreshSession,
    clearError,
    validateSession
  }

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  )
}
