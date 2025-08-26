
import { Routes, Route } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { AuthLayout } from './components/auth/AuthLayout'
import { DashboardLayout } from './components/dashboard/DashboardLayout'
import { Login } from './components/auth/Login'
import { Register } from './components/auth/Register'
import { Dashboard } from './components/dashboard/Dashboard'
import { Accounts } from './components/accounts/Accounts'
import { Transactions } from './components/transactions/Transactions'
import { LoadingSpinner } from './components/common/LoadingSpinner'

function App() {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (!user) {
    return (
      <AuthLayout>
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="*" element={<Login />} />
        </Routes>
      </AuthLayout>
    )
  }

  return (
    <DashboardLayout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/accounts" element={<Accounts />} />
        <Route path="/transactions" element={<Transactions />} />
        <Route path="*" element={<Dashboard />} />
      </Routes>
    </DashboardLayout>
  )
}

export default App
