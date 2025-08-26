

import api from './api'
import { User, AuthTokens, LoginCredentials, RegisterData } from '../types'

const TOKEN_KEY = 'auth_tokens'
const USER_KEY = 'user_data'

export class AuthError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message)
    this.name = 'AuthError'
  }
}

export async function login(credentials: LoginCredentials): Promise<{ tokens: AuthTokens; user: User }> {
  try {
    const response = await api.post('/auth/login', credentials)
    const tokens: AuthTokens = response.data
    
    // Get user information
    const userResponse = await api.get('/auth/me', {
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
      },
    })
    const user: User = userResponse.data
    
    // Store tokens and user data
    localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens))
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    
    return { tokens, user }
  } catch (error: any) {
    console.error('Login failed:', error)
    
    if (error.response?.status === 401) {
      throw new AuthError('Invalid email or password', 'INVALID_CREDENTIALS', 401)
    } else if (error.response?.status === 429) {
      throw new AuthError('Too many login attempts. Please try again later.', 'RATE_LIMITED', 429)
    } else if (error.response?.data?.detail) {
      throw new AuthError(error.response.data.detail, 'LOGIN_FAILED', error.response.status)
    } else {
      throw new AuthError('Login failed. Please check your connection and try again.', 'NETWORK_ERROR')
    }
  }
}

export async function register(data: RegisterData): Promise<User> {
  try {
    const response = await api.post('/auth/register', data)
    return response.data
  } catch (error: any) {
    console.error('Registration failed:', error)
    
    if (error.response?.status === 400) {
      const detail = error.response.data?.detail || 'Registration failed'
      if (detail.includes('already registered')) {
        throw new AuthError('This email is already registered', 'EMAIL_EXISTS', 400)
      } else if (detail.includes('Password')) {
        throw new AuthError(detail, 'INVALID_PASSWORD', 400)
      } else {
        throw new AuthError(detail, 'INVALID_INPUT', 400)
      }
    } else if (error.response?.status === 429) {
      throw new AuthError('Too many registration attempts. Please try again later.', 'RATE_LIMITED', 429)
    } else {
      throw new AuthError('Registration failed. Please try again.', 'REGISTRATION_FAILED')
    }
  }
}

export async function getCurrentUser(token?: string): Promise<User> {
  try {
    const headers: any = {}
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
    
    const response = await api.get('/auth/me', { headers })
    const user = response.data
    
    // Update cached user data
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    
    return user
  } catch (error: any) {
    console.error('Get current user failed:', error)
    
    if (error.response?.status === 401) {
      // Clear invalid tokens
      clearAuthData()
      throw new AuthError('Session expired. Please log in again.', 'SESSION_EXPIRED', 401)
    } else {
      throw new AuthError('Failed to get user information', 'USER_FETCH_FAILED')
    }
  }
}

export async function refreshToken(): Promise<AuthTokens> {
  try {
    const storedTokens = getStoredTokens()
    if (!storedTokens?.refresh_token) {
      throw new AuthError('No refresh token available', 'NO_REFRESH_TOKEN')
    }
    
    const response = await api.post('/auth/refresh', {
      refresh_token: storedTokens.refresh_token
    })
    
    const newTokens: AuthTokens = response.data
    
    // Update stored tokens
    localStorage.setItem(TOKEN_KEY, JSON.stringify(newTokens))
    
    return newTokens
  } catch (error: any) {
    console.error('Token refresh failed:', error)
    
    // Clear invalid tokens
    clearAuthData()
    
    if (error.response?.status === 401) {
      throw new AuthError('Session expired. Please log in again.', 'SESSION_EXPIRED', 401)
    } else {
      throw new AuthError('Failed to refresh session', 'REFRESH_FAILED')
    }
  }
}

export async function logout(): Promise<void> {
  try {
    // Call logout endpoint to invalidate token on server
    await api.post('/auth/logout')
  } catch (error) {
    console.warn('Server logout failed, clearing local data anyway:', error)
  } finally {
    // Always clear local auth data
    clearAuthData()
  }
}

export async function validateToken(): Promise<boolean> {
  try {
    await api.get('/auth/validate')
    return true
  } catch (error) {
    console.warn('Token validation failed:', error)
    return false
  }
}

export function getStoredTokens(): AuthTokens | null {
  try {
    const tokens = localStorage.getItem(TOKEN_KEY)
    if (!tokens) return null
    
    const parsed = JSON.parse(tokens)
    
    // Validate token structure
    if (!parsed.access_token || !parsed.token_type) {
      clearAuthData()
      return null
    }
    
    return parsed
  } catch (error) {
    console.error('Failed to parse stored tokens:', error)
    clearAuthData()
    return null
  }
}

export function getStoredUser(): User | null {
  try {
    const userData = localStorage.getItem(USER_KEY)
    if (!userData) return null
    
    const parsed = JSON.parse(userData)
    
    // Validate user structure
    if (!parsed.id || !parsed.email) {
      localStorage.removeItem(USER_KEY)
      return null
    }
    
    return parsed
  } catch (error) {
    console.error('Failed to parse stored user data:', error)
    localStorage.removeItem(USER_KEY)
    return null
  }
}

export function clearAuthData(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export function isTokenExpired(token: string): boolean {
  try {
    // Simple JWT payload extraction (not cryptographically verified)
    const payload = JSON.parse(atob(token.split('.')[1]))
    const currentTime = Math.floor(Date.now() / 1000)
    
    return payload.exp < currentTime
  } catch (error) {
    console.error('Failed to parse token:', error)
    return true // Assume expired if we can't parse
  }
}

export function getTokenExpiryTime(token: string): Date | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]))
    return new Date(payload.exp * 1000)
  } catch (error) {
    console.error('Failed to parse token expiry:', error)
    return null
  }
}

// Password validation helper
export function validatePassword(password: string): { isValid: boolean; errors: string[] } {
  const errors: string[] = []
  
  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long')
  }
  
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter')
  }
  
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter')
  }
  
  if (!/\d/.test(password)) {
    errors.push('Password must contain at least one number')
  }
  
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    errors.push('Password must contain at least one special character')
  }
  
  return {
    isValid: errors.length === 0,
    errors
  }
}

// Email validation helper
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}
