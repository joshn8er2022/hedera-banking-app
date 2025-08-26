
import { Building2 } from 'lucide-react'

interface AuthLayoutProps {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="flex min-h-screen">
        {/* Left side - Branding */}
        <div className="hidden lg:flex lg:w-1/2 bg-primary-600 relative overflow-hidden">
          <div className="absolute inset-0 bg-black bg-opacity-10"></div>
          <div className="relative flex items-center justify-center w-full">
            <div className="text-center text-white">
              <Building2 className="h-16 w-16 mx-auto mb-6" />
              <h1 className="text-4xl font-bold mb-4">Hedera Banking</h1>
              <p className="text-xl opacity-90 max-w-md">
                Secure, fast, and transparent banking powered by Hedera blockchain technology
              </p>
            </div>
          </div>
        </div>

        {/* Right side - Auth form */}
        <div className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8">
          <div className="max-w-md w-full space-y-8">
            <div className="lg:hidden text-center">
              <Building2 className="h-12 w-12 mx-auto text-primary-600 mb-4" />
              <h1 className="text-3xl font-bold text-gray-900">Hedera Banking</h1>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
