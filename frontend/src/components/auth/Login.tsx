

import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { LoadingSpinner } from '../common/LoadingSpinner'
import { validateEmail } from '../../services/auth'

interface LoginForm {
  email: string
  password: string
}

interface FormErrors {
  email?: string
  password?: string
  general?: string
}

export function Login() {
  const [form, setForm] = useState<LoginForm>({ email: '', password: '' })
  const [errors, setErrors] = useState<FormErrors>({})
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [touched, setTouched] = useState<{ email: boolean; password: boolean }>({
    email: false,
    password: false
  })
  
  const { login, isLoading, error, clearError } = useAuth()

  // Clear errors when user starts typing
  useEffect(() => {
    if (error) {
      clearError()
    }
    setErrors({})
  }, [form, error, clearError])

  // Real-time validation
  const validateForm = (): FormErrors => {
    const newErrors: FormErrors = {}
    
    // Email validation
    if (touched.email) {
      if (!form.email.trim()) {
        newErrors.email = 'Email is required'
      } else if (!validateEmail(form.email)) {
        newErrors.email = 'Please enter a valid email address'
      }
    }
    
    // Password validation
    if (touched.password && !form.password) {
      newErrors.password = 'Password is required'
    }
    
    return newErrors
  }

  // Update form field
  const updateField = (field: keyof LoginForm, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }))
    setTouched(prev => ({ ...prev, [field]: true }))
  }

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Mark all fields as touched
    setTouched({ email: true, password: true })
    
    // Validate form
    const formErrors = validateForm()
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors)
      return
    }
    
    setIsSubmitting(true)
    setErrors({})
    
    try {
      await login({
        email: form.email.trim().toLowerCase(),
        password: form.password
      })
    } catch (error: any) {
      console.error('Login failed:', error)
      
      // Set specific error messages
      if (error.code === 'INVALID_CREDENTIALS') {
        setErrors({ 
          general: 'Invalid email or password. Please check your credentials and try again.' 
        })
      } else if (error.code === 'RATE_LIMITED') {
        setErrors({
          general: 'Too many login attempts. Please wait a few minutes before trying again.'
        })
      } else if (error.code === 'NETWORK_ERROR') {
        setErrors({
          general: 'Network error. Please check your connection and try again.'
        })
      } else {
        setErrors({
          general: error.message || 'Login failed. Please try again.'
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle password visibility toggle
  const togglePasswordVisibility = () => {
    setShowPassword(prev => !prev)
  }

  // Get validation errors
  const validationErrors = validateForm()
  
  // Check if form is valid for submission
  const isFormValid = form.email && form.password && Object.keys(validationErrors).length === 0

  return (
    <div className="card p-8 max-w-md w-full">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Welcome Back</h2>
        <p className="text-gray-600">Sign in to access your Hedera banking dashboard</p>
      </div>

      {/* General error message */}
      {errors.general && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-red-700">
            {errors.general}
          </div>
        </div>
      )}

      <form className="space-y-6" onSubmit={handleSubmit}>
        {/* Email Field */}
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
            Email Address *
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Mail className="h-5 w-5 text-gray-400" />
            </div>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              className={`input pl-10 ${
                validationErrors.email || errors.email
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500'
                  : touched.email && form.email && !validationErrors.email
                  ? 'border-green-300 focus:border-green-500 focus:ring-green-500'
                  : ''
              }`}
              placeholder="Enter your email address"
              disabled={isSubmitting || isLoading}
            />
            {touched.email && form.email && !validationErrors.email && (
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                <CheckCircle className="h-5 w-5 text-green-500" />
              </div>
            )}
          </div>
          {(validationErrors.email || errors.email) && (
            <p className="mt-2 text-sm text-red-600 flex items-center gap-1">
              <AlertCircle className="h-4 w-4" />
              {validationErrors.email || errors.email}
            </p>
          )}
        </div>

        {/* Password Field */}
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
            Password *
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Lock className="h-5 w-5 text-gray-400" />
            </div>
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={form.password}
              onChange={(e) => updateField('password', e.target.value)}
              className={`input pl-10 pr-10 ${
                validationErrors.password || errors.password
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500'
                  : ''
              }`}
              placeholder="Enter your password"
              disabled={isSubmitting || isLoading}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3 flex items-center"
              onClick={togglePasswordVisibility}
              disabled={isSubmitting || isLoading}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5 text-gray-400 hover:text-gray-600" />
              ) : (
                <Eye className="h-5 w-5 text-gray-400 hover:text-gray-600" />
              )}
            </button>
          </div>
          {(validationErrors.password || errors.password) && (
            <p className="mt-2 text-sm text-red-600 flex items-center gap-1">
              <AlertCircle className="h-4 w-4" />
              {validationErrors.password || errors.password}
            </p>
          )}
        </div>

        {/* Submit Button */}
        <div>
          <button
            type="submit"
            disabled={!isFormValid || isSubmitting || isLoading}
            className={`btn-primary w-full flex justify-center items-center gap-2 ${
              !isFormValid || isSubmitting || isLoading
                ? 'opacity-50 cursor-not-allowed'
                : 'hover:bg-primary-700 focus:ring-2 focus:ring-primary-500'
            }`}
          >
            {(isSubmitting || isLoading) && <LoadingSpinner size="sm" />}
            {isSubmitting ? 'Signing In...' : 'Sign In'}
          </button>
        </div>

        {/* Additional Options */}
        <div className="text-center space-y-4">
          {/* Register Link */}
          <p className="text-sm text-gray-600">
            Don't have an account?{' '}
            <Link 
              to="/register" 
              className="font-medium text-primary-600 hover:text-primary-500 focus:outline-none focus:underline"
            >
              Create Account
            </Link>
          </p>
          
          {/* Demo Account Info */}
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-xs text-blue-800 font-medium mb-1">Demo Account</p>
            <p className="text-xs text-blue-700">
              Try the app with demo credentials or create your own account
            </p>
          </div>
        </div>
      </form>
    </div>
  )
}
