
import { useState, useEffect } from 'react'
import { Plus, CreditCard, Trash2, DollarSign } from 'lucide-react'
import { BankAccount } from '../../types'
import * as accountsService from '../../services/accounts'
import * as transactionsService from '../../services/transactions'
import { LoadingSpinner } from '../common/LoadingSpinner'
import { format } from 'date-fns'
import toast from 'react-hot-toast'

export function Accounts() {
  const [accounts, setAccounts] = useState<BankAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [depositAmount, setDepositAmount] = useState('')
  const [depositingAccountId, setDepositingAccountId] = useState<number | null>(null)

  useEffect(() => {
    loadAccounts()
  }, [])

  const loadAccounts = async () => {
    try {
      setLoading(true)
      const data = await accountsService.getAccounts()
      setAccounts(data)
    } catch (error) {
      console.error('Failed to load accounts:', error)
      toast.error('Failed to load accounts')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateAccount = async () => {
    try {
      setCreating(true)
      const result = await accountsService.createAccount()
      if (result.success) {
        toast.success('Account created successfully!')
        await loadAccounts()
      } else {
        toast.error('Failed to create account')
      }
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to create account')
    } finally {
      setCreating(false)
    }
  }

  const handleDeleteAccount = async (accountId: number) => {
    if (!confirm('Are you sure you want to delete this account?')) return

    try {
      const result = await accountsService.deleteAccount(accountId)
      if (result.success) {
        toast.success('Account deleted successfully')
        setAccounts(accounts.filter(acc => acc.id !== accountId))
      } else {
        toast.error('Failed to delete account')
      }
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to delete account')
    }
  }

  const handleDeposit = async (accountId: number) => {
    const amount = parseFloat(depositAmount)
    if (!amount || amount <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    try {
      setDepositingAccountId(accountId)
      const result = await transactionsService.depositFunds({
        account_id: accountId,
        amount,
        description: 'Account deposit'
      })

      if (result.success) {
        toast.success('Deposit successful!')
        setDepositAmount('')
        await loadAccounts()
      } else {
        toast.error('Deposit failed')
      }
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Deposit failed')
    } finally {
      setDepositingAccountId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Bank Accounts</h1>
          <p className="text-gray-600 mt-1">Manage your Hedera blockchain accounts</p>
        </div>
        
        <button
          onClick={handleCreateAccount}
          disabled={creating}
          className="btn-primary flex items-center gap-2"
        >
          {creating ? <LoadingSpinner size="sm" /> : <Plus className="h-4 w-4" />}
          Create Account
        </button>
      </div>

      {accounts.length === 0 ? (
        <div className="card p-12 text-center">
          <CreditCard className="h-16 w-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No accounts yet</h3>
          <p className="text-gray-500 mb-6 max-w-md mx-auto">
            Create your first bank account to start managing your funds on the Hedera blockchain
          </p>
          <button
            onClick={handleCreateAccount}
            disabled={creating}
            className="btn-primary flex items-center gap-2 mx-auto"
          >
            {creating ? <LoadingSpinner size="sm" /> : <Plus className="h-4 w-4" />}
            Create Your First Account
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {accounts.map((account) => (
            <div key={account.id} className="card p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center">
                  <div className="p-2 bg-primary-100 rounded-lg">
                    <CreditCard className="h-6 w-6 text-primary-600" />
                  </div>
                  <div className="ml-3">
                    <h3 className="font-semibold text-gray-900">Hedera Account</h3>
                    <p className="text-sm text-gray-500 font-mono">{account.hedera_account_id}</p>
                  </div>
                </div>
                
                <button
                  onClick={() => handleDeleteAccount(account.id)}
                  className="text-gray-400 hover:text-red-500 p-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-4">
                <div className="flex items-baseline">
                  <span className="text-2xl font-bold text-gray-900">
                    ${account.balance.toFixed(2)}
                  </span>
                  <span className="ml-2 text-sm text-gray-500">USD</span>
                </div>
                <p className="text-sm text-gray-500 mt-1">Available balance</p>
              </div>

              <div className="border-t border-gray-200 pt-4">
                <p className="text-xs text-gray-500 mb-2">
                  Created {format(new Date(account.created_at), 'MMM d, yyyy')}
                </p>
                
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder="Amount"
                    className="input text-sm flex-1"
                    min="0"
                    step="0.01"
                  />
                  <button
                    onClick={() => handleDeposit(account.id)}
                    disabled={depositingAccountId === account.id}
                    className="btn-secondary text-sm flex items-center gap-1"
                  >
                    {depositingAccountId === account.id ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <DollarSign className="h-3 w-3" />
                    )}
                    Deposit
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
