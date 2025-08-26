

import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle, User } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { LoadingSpinner } from '../common/LoadingSpinner'
import { validateEmail, validatePassword } from '../../services/auth'

interface RegisterForm {
  email: string
  password: string
  confirmPassword: string
}

interface FormErrors {
  email?: string
  password?: string[]
  confirmPassword?: string
  general?: string
}

export function Register() {
  const [form, setForm] = useState<RegisterForm>({ 
    email: '', 
    password: '', 
    confirmPassword: '' 
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [touched, setTouched] = useState<{ 
    email: boolean
    password: boolean
    confirmPassword: boolean
  }>({
    email: false,
    password: false,
    confirmPassword: false
  })
  
  const { register, isLoading, error, clearError } = useAuth()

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
    if (touched.password) {
      const passwordValidation = validatePassword(form.password)
      if (!form.password) {
        newErrors.password = ['Password is required']
      } else if (!passwordValidation.isValid) {
        newErrors.password = passwordValidation.errors
      }
    }
    
    // Confirm password validation
    if (touched.confirmPassword) {
      if (!form.confirmPassword) {
        newErrors.confirmPassword = 'Please confirm your password'
      } else if (form.password && form.password !== form.confirmPassword) {
        newErrors.confirmPassword = 'Passwords do not match'
      }
    }
    
    return newErrors
  }

  // Update form field
  const updateField = (field: keyof RegisterForm, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }))
    setTouched(prev => ({ ...prev, [field]: true }))
  }

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Mark all fields as touched
    setTouched({ email: true, password: true, confirmPassword: true })
    
    // Validate form
    const formErrors = validateForm()
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors)
      return
    }
    
    setIsSubmitting(true)
    setErrors({})
    
    try {
      await register({
        email: form.email.trim().toLowerCase(),
        password: form.password
      })
    } catch (error: any) {
      console.error('Registration failed:', error)
      
      // Set specific error messages
      if (error.code === 'EMAIL_EXISTS') {
        setErrors({ 
          email: 'This email is already registered. Please use a different email or try logging in.'
        })
      } else if (error.code === 'WEAK_PASSWORD') {
        setErrors({
          password: [error.message]
        })
      } else if (error.code === 'RATE_LIMITED') {
        setErrors({
          general: 'Too many registration attempts. Please wait a few minutes before trying again.'
        })
      } else if (error.code === 'NETWORK_ERROR') {
        setErrors({
          general: 'Network error. Please check your connection and try again.'
        })
      } else {
        setErrors({
          general: error.message || 'Registration failed. Please try again.'
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  // Get validation errors
  const validationErrors = validateForm()
  
  // Check if form is valid for submission
  const isFormValid = 
    form.email && 
    form.password && 
    form.confirmPassword &&
    Object.keys(validationErrors).length === 0

  // Password strength indicator
  const getPasswordStrength = () => {
    if (!form.password) return { strength: 0, label: '', color: '' }
    
    const validation = validatePassword(form.password)
    const score = validation.errors.length
    
    if (score === 0) {
      return { strength: 100, label: 'Strong', color: 'bg-green-500' }
    } else if (score <= 2) {
      return { strength: 60, label: 'Medium', color: 'bg-yellow-500' }
    } else {
      return { strength: 30, label: 'Weak', color: 'bg-red-500' }
    }
  }

  const passwordStrength = getPasswordStrength()

  return (
    <div className="card p-8 max-w-md w-full">
      <div className="text-center mb-8">
        <div className="p-3 bg-primary-100 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
          <User className="h-8 w-8 text-primary-600" />
        </div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Create Account</h2>
        <p className="text-gray-600">Join Hedera Banking to manage your digital assets</p>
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
              autoComplete="new-password"
              required
              value={form.password}
              onChange={(e) => updateField('password', e.target.value)}
              className={`input pl-10 pr-10 ${
                validationErrors.password || errors.password
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500'
                  : ''
              }`}
              placeholder="Create a strong password"
              disabled={isSubmitting || isLoading}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3 flex items-center"
              onClick={() => setShowPassword(prev => !prev)}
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

          {/* Password Strength Indicator */}
          {touched.password && form.password && (
            <div className="mt-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-gray-600">Password strength:</span>
                <span className={`text-xs font-medium ${
                  passwordStrength.strength >= 60 ? 'text-green-600' : 
                  passwordStrength.strength >= 30 ? 'text-yellow-600' : 'text-red-600'
                }`}>
                  {passwordStrength.label}
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className={`h-2 rounded-full transition-all duration-300 ${passwordStrength.color}`}
                  style={{ width: `${passwordStrength.strength}%` }}
                />
              </div>
            </div>
          )}

          {/* Password Requirements */}
          {(validationErrors.password || errors.password) && (
            <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-md">
              <p className="text-sm font-medium text-red-800 mb-2">Password requirements:</p>
              <ul className="text-xs text-red-700 space-y-1">
                {(validationErrors.password || errors.password || []).map((error, index) => (
                  <li key={index} className="flex items-center gap-2">
                    <AlertCircle className="h-3 w-3 flex-shrink-0" />
                    {error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Confirm Password Field */}
        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-2">
            Confirm Password *
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Lock className="h-5 w-5 text-gray-400" />
            </div>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={form.confirmPassword}
              onChange={(e) => updateField('confirmPassword', e.target.value)}
              className={`input pl-10 pr-10 ${
                validationErrors.confirmPassword || errors.confirmPassword
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500'
                  : touched.confirmPassword && form.confirmPassword && !validationErrors.confirmPassword
                  ? 'border-green-300 focus:border-green-500 focus:ring-green-500'
                  : ''
              }`}
              placeholder="Confirm your password"
              disabled={isSubmitting || isLoading}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3 flex items-center"
              onClick={() => setShowConfirmPassword(prev => !prev)}
              disabled={isSubmitting || isLoading}
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
            >
              {showConfirmPassword ? (
                <EyeOff className="h-5 w-5 text-gray-400 hover:text-gray-600" />
              ) : (
                <Eye className="h-5 w-5 text-gray-400 hover:text-gray-600" />
              )}
            </button>
            {touched.confirmPassword && form.confirmPassword && !validationErrors.confirmPassword && (
              <div className="absolute inset-y-0 right-10 pr-3 flex items-center">
                <CheckCircle className="h-5 w-5 text-green-500" />
              </div>
            )}
          </div>
          {(validationErrors.confirmPassword || errors.confirmPassword) && (
            <p className="mt-2 text-sm text-red-600 flex items-center gap-1">
              <AlertCircle className="h-4 w-4" />
              {validationErrors.confirmPassword || errors.confirmPassword}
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
            {isSubmitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </div>

        {/* Additional Options */}
        <div className="text-center space-y-4">
          {/* Login Link */}
          <p className="text-sm text-gray-600">
            Already have an account?{' '}
            <Link 
              to="/login" 
              className="font-medium text-primary-600 hover:text-primary-500 focus:outline-none focus:underline"
            >
              Sign In
            </Link>
          </p>
          
          {/* Terms Notice */}
          <p className="text-xs text-gray-500">
            By creating an account, you agree to our Terms of Service and Privacy Policy
          </p>
        </div>
      </form>
    </div>
  )
}
