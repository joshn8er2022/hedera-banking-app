
import { useState, useEffect } from 'react'
import { Activity, ArrowUpRight, ArrowDownLeft, Send } from 'lucide-react'
import { Transaction, BankAccount } from '../../types'
import * as transactionsService from '../../services/transactions'
import * as accountsService from '../../services/accounts'
import { LoadingSpinner } from '../common/LoadingSpinner'
import { format } from 'date-fns'
import toast from 'react-hot-toast'

export function Transactions() {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [accounts, setAccounts] = useState<BankAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [transferLoading, setTransferLoading] = useState(false)
  
  // Transfer form state
  const [fromAccountId, setFromAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [showTransferForm, setShowTransferForm] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      setLoading(true)
      const [transactionsData, accountsData] = await Promise.all([
        transactionsService.getTransactions(),
        accountsService.getAccounts()
      ])
      
      setTransactions(transactionsData)
      setAccounts(accountsData)
    } catch (error) {
      console.error('Failed to load data:', error)
      toast.error('Failed to load transactions')
    } finally {
      setLoading(false)
    }
  }

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const transferAmount = parseFloat(amount)
    if (!fromAccountId || !toAccountId || !transferAmount || transferAmount <= 0) {
      toast.error('Please fill all fields with valid values')
      return
    }

    try {
      setTransferLoading(true)
      const result = await transactionsService.transferFunds({
        from_account_id: parseInt(fromAccountId),
        to_account_id: toAccountId,
        amount: transferAmount,
        description: description || `Transfer to ${toAccountId}`
      })

      if (result.success) {
        toast.success('Transfer completed successfully!')
        setFromAccountId('')
        setToAccountId('')
        setAmount('')
        setDescription('')
        setShowTransferForm(false)
        await loadData()
      } else {
        toast.error('Transfer failed')
      }
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Transfer failed')
    } finally {
      setTransferLoading(false)
    }
  }

  const getTransactionIcon = (type: string, amount: number) => {
    if (type === 'deposit') {
      return <ArrowDownLeft className="h-4 w-4 text-green-600" />
    } else if (type === 'transfer') {
      return amount > 0 ? 
        <ArrowDownLeft className="h-4 w-4 text-green-600" /> : 
        <ArrowUpRight className="h-4 w-4 text-red-600" />
    } else {
      return <Activity className="h-4 w-4 text-gray-600" />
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
          <h1 className="text-3xl font-bold text-gray-900">Transactions</h1>
          <p className="text-gray-600 mt-1">View your transaction history and make transfers</p>
        </div>
        
        <button
          onClick={() => setShowTransferForm(!showTransferForm)}
          className="btn-primary flex items-center gap-2"
        >
          <Send className="h-4 w-4" />
          Transfer Funds
        </button>
      </div>

      {/* Transfer Form */}
      {showTransferForm && (
        <div className="card p-6 mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Transfer Funds</h2>
          <form onSubmit={handleTransfer} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                From Account
              </label>
              <select
                value={fromAccountId}
                onChange={(e) => setFromAccountId(e.target.value)}
                className="input"
                required
              >
                <option value="">Select account</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.hedera_account_id} (${account.balance.toFixed(2)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                To Account ID
              </label>
              <input
                type="text"
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                className="input"
                placeholder="0.0.123456"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Amount
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="input"
                placeholder="0.00"
                min="0"
                step="0.01"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="input"
                placeholder="Transfer description"
              />
            </div>

            <div className="md:col-span-2 flex gap-3">
              <button
                type="submit"
                disabled={transferLoading}
                className="btn-primary flex items-center gap-2"
              >
                {transferLoading ? <LoadingSpinner size="sm" /> : <Send className="h-4 w-4" />}
                Transfer
              </button>
              <button
                type="button"
                onClick={() => setShowTransferForm(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transactions List */}
      <div className="card">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Transaction History</h2>
        </div>

        {transactions.length === 0 ? (
          <div className="p-12 text-center">
            <Activity className="h-16 w-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No transactions yet</h3>
            <p className="text-gray-500">Your transaction history will appear here</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {transactions.map((transaction) => (
              <div key={transaction.id} className="px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className={`p-2 rounded-full ${
                        transaction.amount > 0 ? 'bg-green-100' : 'bg-red-100'
                      }`}>
                        {getTransactionIcon(transaction.transaction_type, transaction.amount)}
                      </div>
                    </div>
                    <div className="ml-4">
                      <div className="flex items-center">
                        <p className="text-sm font-medium text-gray-900 capitalize">
                          {transaction.transaction_type}
                        </p>
                        <span className={`ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          transaction.status === 'completed' ? 'bg-green-100 text-green-800' :
                          transaction.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {transaction.status}
                        </span>
                      </div>
                      <div className="flex items-center text-sm text-gray-500">
                        <span>{format(new Date(transaction.timestamp), 'MMM d, yyyy h:mm a')}</span>
                        {transaction.recipient_account && (
                          <>
                            <span className="mx-2">•</span>
                            <span className="font-mono">{transaction.recipient_account}</span>
                          </>
                        )}
                      </div>
                      {transaction.description && (
                        <p className="text-sm text-gray-600 mt-1">{transaction.description}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-semibold ${
                      transaction.amount > 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {transaction.amount > 0 ? '+' : ''}${Math.abs(transaction.amount).toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
