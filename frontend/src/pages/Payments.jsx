
import { useEffect, useState, useCallback } from 'react'
import {
  Plus,
  RefreshCw,
  CreditCard,
  X,
  Search,
  CheckCircle,
  AlertCircle,
  TrendingUp,
  Edit,
  Trash2,
  FlaskConical,
} from 'lucide-react'
import api from '../services/api'
import {
  notifyFinancialUpdate,
  subscribeFinancialUpdates,
} from '../services/financialSync'

const PAYMENT_METHODS = [
  'MTN Mobile Money (Sandbox)',
  'Airtel Money (Sandbox)',
  'Bank Transfer (Sandbox)',
  'Payment Link (Sandbox)',
  'Cash (Manual)',
  'Cheque',
  'Other',
]

export default function Payments() {
  const [payments, setPayments] = useState([])
  const [invoices, setInvoices] = useState([])
  const [paymentSummaries, setPaymentSummaries] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingPayment, setEditingPayment] = useState(null)

  const [form, setForm] = useState({
    invoice_id: '',
    amount: '',
    currency: 'UGX',
    payment_method: 'MTN Mobile Money (Sandbox)',
  })

  const formatAmount = (amount) =>
    Number(amount || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })

  const isSandboxPayment = (payment) =>
    /\(sandbox\)/i.test(payment.payment_method || '')

  const loadData = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true)
    setError('')

    try {
      const [paymentResponse, invoiceResponse] = await Promise.all([
        api.get('/payments/'),
        api.get('/invoices/'),
      ])

      const paymentList = Array.isArray(paymentResponse.data)
        ? paymentResponse.data
        : []

      const invoiceList = Array.isArray(invoiceResponse.data)
        ? invoiceResponse.data
        : []

      setPayments(paymentList)
      setInvoices(invoiceList)

      const summaries = await Promise.all(
        invoiceList.map(async (invoice) => {
          try {
            const response = await api.get(
              `/payments/invoice/${invoice.id}/summary`
            )
            return [invoice.id, response.data]
          } catch {
            return [invoice.id, null]
          }
        })
      )

      setPaymentSummaries(Object.fromEntries(summaries))
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to load payment information.'
      )
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()

    const unsubscribe = subscribeFinancialUpdates('payments', () => {
      loadData(false)
    })

    return unsubscribe
  }, [loadData])

  const selectedInvoice = invoices.find(
    (invoice) => Number(invoice.id) === Number(form.invoice_id)
  )

  const selectedSummary = selectedInvoice
    ? paymentSummaries[selectedInvoice.id]
    : null

  const handleInvoiceChange = (event) => {
    const invoiceId = event.target.value

    const invoice = invoices.find(
      (item) => Number(item.id) === Number(invoiceId)
    )

    const summary = invoice ? paymentSummaries[invoice.id] : null

    setForm((previous) => ({
      ...previous,
      invoice_id: invoiceId,
      currency: invoice?.currency || previous.currency,
      amount: '',
    }))

    if (summary && Number(summary.outstanding_amount) <= 0) {
      setError('This invoice has already been fully paid.')
    } else {
      setError('')
    }
  }

  const resetForm = () => {
    setForm({
      invoice_id: '',
      amount: '',
      currency: 'UGX',
      payment_method: 'MTN Mobile Money (Sandbox)',
    })
    setEditingPayment(null)
    setShowForm(false)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      if (!form.invoice_id) {
        throw new Error('Please select an invoice.')
      }

      const summary = paymentSummaries[Number(form.invoice_id)]

      if (!summary) {
        throw new Error('Unable to verify the invoice payment balance.')
      }

      const amount = Number(form.amount)
      const outstanding = Number(summary.outstanding_amount)

      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('Payment amount must be greater than zero.')
      }

      if (amount > outstanding) {
        throw new Error(
          `Payment exceeds the outstanding balance of ${formatAmount(outstanding)}.`
        )
      }

      if (editingPayment) {
        await api.put(`/payments/${editingPayment.id}`, {
          amount,
          currency: form.currency.trim().toUpperCase(),
          payment_method: form.payment_method.trim(),
        })

        setSuccess('Payment updated successfully.')

        notifyFinancialUpdate('payments', {
          action: 'updated',
          paymentId: editingPayment.id,
          invoiceId: Number(form.invoice_id),
        })
      } else {
        const response = await api.post('/payments/initiate', {
          invoice_id: Number(form.invoice_id),
          amount,
          currency: form.currency.trim().toUpperCase(),
          payment_method: form.payment_method.trim(),
        })

        const sandbox = /\(sandbox\)/i.test(form.payment_method)

        setSuccess(
          sandbox
            ? 'Sandbox payment initiated. Choose Simulate Success or Simulate Failure in the transaction list to test the payment.'
            : 'Payment initiated successfully. Awaiting payment confirmation.'
        )

        notifyFinancialUpdate('payments', {
          action: 'initiated',
          invoiceId: Number(form.invoice_id),
          paymentId: response.data?.id,
        })
      }

      resetForm()
      await loadData(false)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          err.message ||
          'Failed to save payment.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleEditPayment = (payment) => {
    if (payment.payment_status !== 'Pending') return

    setError('')
    setSuccess('')
    setEditingPayment(payment)

    setForm({
      invoice_id: String(payment.invoice_id),
      amount: String(payment.amount),
      currency: payment.currency,
      payment_method: payment.payment_method,
    })

    setShowForm(true)
  }

  const handleDeletePayment = async (payment) => {
    if (!['Pending', 'Failed'].includes(payment.payment_status)) {
      return
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete payment ${
        payment.payment_reference || `#${payment.id}`
      }? This action cannot be undone.`
    )

    if (!confirmed) return

    setUpdatingId(payment.id)
    setError('')
    setSuccess('')

    try {
      await api.delete(`/payments/${payment.id}`)

      setSuccess('Payment deleted successfully.')

      notifyFinancialUpdate('payments', {
        action: 'deleted',
        paymentId: payment.id,
        invoiceId: payment.invoice_id,
      })

      await loadData(false)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to delete payment.'
      )
    } finally {
      setUpdatingId(null)
    }
  }

  const handleSandboxSimulation = async (payment, outcome) => {
    if (
      payment.payment_status !== 'Pending' ||
      !isSandboxPayment(payment)
    ) {
      return
    }

    const outcomeLabel =
      outcome === 'success' ? 'successful' : 'failed'

    const confirmed = window.confirm(
      `Simulate a ${outcomeLabel} sandbox payment for ${
        payment.payment_reference || `Payment #${payment.id}`
      }?\n\nThis is a test only. No real money will be transferred.`
    )

    if (!confirmed) return

    setUpdatingId(payment.id)
    setError('')
    setSuccess('')

    try {
      const response = await api.post(
        `/payments/${payment.id}/sandbox-simulate`,
        { outcome }
      )

      setSuccess(
        outcome === 'success'
          ? 'Sandbox success simulated. The payment has been marked Completed and the invoice balance refreshed.'
          : 'Sandbox failure simulated. The payment has been marked Failed. No money was transferred.'
      )

      notifyFinancialUpdate('payments', {
        action: outcome === 'success' ? 'completed' : 'failed',
        paymentId: payment.id,
        invoiceId: payment.invoice_id,
      })

      await loadData(false)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to simulate the sandbox payment.'
      )
    } finally {
      setUpdatingId(null)
    }
  }

  const handleStatusUpdate = async (paymentId, paymentStatus) => {
    let transactionReference = ''
    let failureReason = ''

    if (paymentStatus === 'Completed') {
      transactionReference = window.prompt(
        'Enter the confirmed bank or transaction reference:'
      )

      if (!transactionReference || !transactionReference.trim()) {
        return
      }
    }

    if (paymentStatus === 'Failed') {
      failureReason = window.prompt(
        'Enter the reason why this payment failed:'
      )

      if (!failureReason || !failureReason.trim()) {
        return
      }
    }

    setUpdatingId(paymentId)
    setError('')
    setSuccess('')

    try {
      await api.patch(`/payments/${paymentId}/status`, {
        payment_status: paymentStatus,
        transaction_reference: transactionReference.trim() || null,
        failure_reason: failureReason.trim() || null,
      })

      setSuccess(
        paymentStatus === 'Completed'
          ? 'Payment confirmed. Connected financial records are being refreshed.'
          : 'Payment marked as failed.'
      )

      notifyFinancialUpdate('payments', {
        action: paymentStatus === 'Completed' ? 'completed' : 'failed',
        paymentId,
      })

      await loadData(false)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to update payment status.'
      )
    } finally {
      setUpdatingId(null)
    }
  }

  const getInvoiceNumber = (invoiceId) => {
    const invoice = invoices.find(
      (item) => Number(item.id) === Number(invoiceId)
    )

    return invoice?.invoice_number || `Invoice #${invoiceId}`
  }

  const getStatusStyle = (status) => {
    const value = String(status || '').toLowerCase()

    if (value === 'completed' || value === 'paid') {
      return 'bg-green-100 text-green-700'
    }

    if (value === 'failed') {
      return 'bg-red-100 text-red-700'
    }

    if (value === 'partially paid') {
      return 'bg-blue-100 text-blue-700'
    }

    return 'bg-yellow-100 text-yellow-700'
  }

  const filteredPayments = payments.filter((payment) => {
    const text = [
      payment.payment_reference,
      payment.transaction_reference,
      payment.payment_method,
      payment.payment_status,
      getInvoiceNumber(payment.invoice_id),
    ]
      .join(' ')
      .toLowerCase()

    return text.includes(search.toLowerCase())
  })

  const completedPayments = payments.filter(
    (payment) => payment.payment_status === 'Completed'
  )

  const pendingPayments = payments.filter(
    (payment) => payment.payment_status === 'Pending'
  )

  const failedPayments = payments.filter(
    (payment) => payment.payment_status === 'Failed'
  )

  const paidInvoices = Object.values(paymentSummaries).filter(
    (summary) => summary?.payment_status === 'Paid'
  ).length

  const partiallyPaidInvoices = Object.values(paymentSummaries).filter(
    (summary) => summary?.payment_status === 'Partially Paid'
  ).length

  const payableInvoices = invoices.filter((invoice) => {
    const summary = paymentSummaries[invoice.id]
    return summary && Number(summary.outstanding_amount) > 0
  })

  const inputStyle =
    'w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">
            Payment Management
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Monitor payments, invoice balances and payment percentages.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => loadData()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={() => {
              setError('')
              setSuccess('')
              setEditingPayment(null)
              setForm({
                invoice_id: '',
                amount: '',
                currency: 'UGX',
                payment_method: 'MTN Mobile Money (Sandbox)',
              })
              setShowForm(true)
            }}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={17} />
            Initiate Payment
          </button>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-800">
        <FlaskConical size={19} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">Payment Sandbox Mode</p>
          <p className="mt-1">
            MTN, Airtel, bank transfer and payment-link options are simulations
            only. They do not connect to real providers or transfer money.
            Cash payments require manual verification.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          <CheckCircle size={18} className="mt-0.5 shrink-0" />
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Payments</p>
            <CreditCard className="text-blue-600" size={21} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-800">
            {payments.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Completed Payments</p>
          <p className="mt-3 text-2xl font-bold text-green-700">
            {completedPayments.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Pending Payments</p>
          <p className="mt-3 text-2xl font-bold text-yellow-600">
            {pendingPayments.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Failed Payments</p>
          <p className="mt-3 text-2xl font-bold text-red-600">
            {failedPayments.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Fully Paid Invoices</p>
          <p className="mt-3 text-2xl font-bold text-green-700">
            {paidInvoices}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Partially Paid Invoices</p>
          <p className="mt-3 text-2xl font-bold text-blue-700">
            {partiallyPaidInvoices}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 p-5">
          <div className="flex items-center gap-2">
            <TrendingUp size={19} className="text-blue-600" />
            <h3 className="font-semibold text-gray-800">
              Invoice Payment Progress
            </h3>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Automatically calculated from completed payments.
          </p>
        </div>

        {loading ? (
          <p className="p-5 text-sm text-gray-500">
            Loading invoice payment progress...
          </p>
        ) : invoices.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">
            No invoices available.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {invoices.map((invoice) => {
              const summary = paymentSummaries[invoice.id]

              if (!summary) {
                return (
                  <div key={invoice.id} className="p-5 text-sm text-gray-500">
                    {invoice.invoice_number}: Payment summary unavailable.
                  </div>
                )
              }

              const percentage = Math.min(
                100,
                Math.max(0, Number(summary.percentage_paid || 0))
              )

              return (
                <div key={invoice.id} className="space-y-3 p-5">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <p className="font-semibold text-gray-800">
                        {invoice.invoice_number}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Invoice total: {summary.currency || invoice.currency}{' '}
                        {formatAmount(summary.invoice_total)}
                      </p>
                    </div>

                    <span
                      className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(summary.payment_status)}`}
                    >
                      {summary.payment_status}
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        percentage >= 100
                          ? 'bg-green-500'
                          : 'bg-blue-500'
                      }`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-gray-500">Paid</p>
                      <p className="font-semibold text-green-700">
                        {formatAmount(summary.total_paid)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Outstanding</p>
                      <p className="font-semibold text-gray-800">
                        {formatAmount(summary.outstanding_amount)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Payment Progress</p>
                      <p className="font-semibold text-blue-700">
                        {percentage.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-gray-800">
              Payment Transactions
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Simulate sandbox payments, edit pending payments and delete
              pending or failed records. Completed transactions are protected.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search payments..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1450px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Payment Reference</th>
                <th className="px-5 py-4 font-semibold">Invoice</th>
                <th className="px-5 py-4 font-semibold">Amount</th>
                <th className="px-5 py-4 font-semibold">Method</th>
                <th className="px-5 py-4 font-semibold">Transaction Reference</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 font-semibold">Date</th>
                <th className="px-5 py-4 font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="8" className="px-5 py-10 text-center text-gray-500">
                    Loading payments...
                  </td>
                </tr>
              ) : filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-5 py-10 text-center text-gray-500">
                    No payment records found.
                  </td>
                </tr>
              ) : (
                filteredPayments.map((payment) => (
                  <tr key={payment.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4 font-medium text-gray-800">
                      {payment.payment_reference || `Payment #${payment.id}`}
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {getInvoiceNumber(payment.invoice_id)}
                    </td>

                    <td className="px-5 py-4 font-medium text-gray-800">
                      {payment.currency} {formatAmount(payment.amount)}
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      <div className="flex flex-col gap-1">
                        <span>{payment.payment_method || '-'}</span>
                        {isSandboxPayment(payment) && (
                          <span className="w-fit rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                            SANDBOX
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {payment.transaction_reference || '-'}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(payment.payment_status)}`}
                      >
                        {payment.payment_status || 'Unknown'}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {payment.created_at
                        ? new Date(payment.created_at).toLocaleDateString()
                        : '-'}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        {payment.payment_status === 'Pending' && (
                          <>
                            <button
                              onClick={() => handleEditPayment(payment)}
                              disabled={updatingId === payment.id}
                              className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              <Edit size={13} />
                              Edit
                            </button>

                            {isSandboxPayment(payment) ? (
                              <>
                                <button
                                  onClick={() =>
                                    handleSandboxSimulation(payment, 'success')
                                  }
                                  disabled={updatingId === payment.id}
                                  className="flex items-center gap-1 rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50"
                                >
                                  <CheckCircle size={13} />
                                  Simulate Success
                                </button>

                                <button
                                  onClick={() =>
                                    handleSandboxSimulation(payment, 'failure')
                                  }
                                  disabled={updatingId === payment.id}
                                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  Simulate Failure
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() =>
                                    handleStatusUpdate(payment.id, 'Completed')
                                  }
                                  disabled={updatingId === payment.id}
                                  className="flex items-center gap-1 rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50"
                                >
                                  <CheckCircle size={13} />
                                  Confirm Paid
                                </button>

                                <button
                                  onClick={() =>
                                    handleStatusUpdate(payment.id, 'Failed')
                                  }
                                  disabled={updatingId === payment.id}
                                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  Fail
                                </button>
                              </>
                            )}
                          </>
                        )}

                        {['Pending', 'Failed'].includes(payment.payment_status) && (
                          <button
                            onClick={() => handleDeletePayment(payment)}
                            disabled={updatingId === payment.id}
                            className="flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 size={13} />
                            Delete
                          </button>
                        )}

                        {payment.payment_status === 'Failed' && (
                          <span className="flex items-center gap-1 text-xs text-red-500">
                            <AlertCircle size={13} />
                            Failed
                          </span>
                        )}

                        {payment.payment_status === 'Completed' && (
                          <span className="flex items-center gap-1 text-xs text-green-600">
                            <CheckCircle size={13} />
                            Confirmed — Protected
                          </span>
                        )}
                      </div>

                      {updatingId === payment.id && (
                        <p className="mt-2 text-xs text-gray-500">
                          Processing...
                        </p>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
          Showing {filteredPayments.length} of {payments.length} payments
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h3 className="text-lg font-semibold text-gray-800">
                  {editingPayment ? 'Update Payment' : 'Initiate Payment'}
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  {editingPayment
                    ? 'Update the details of this pending payment.'
                    : 'Create a payment against an outstanding invoice balance.'}
                </p>
              </div>

              <button
                onClick={resetForm}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Invoice *
                </label>

                <select
                  value={form.invoice_id}
                  onChange={handleInvoiceChange}
                  required
                  disabled={Boolean(editingPayment)}
                  className={inputStyle}
                >
                  <option value="">Select invoice</option>

                  {(
                    editingPayment
                      ? invoices.filter(
                          (invoice) =>
                            Number(invoice.id) === Number(form.invoice_id)
                        )
                      : payableInvoices
                  ).map((invoice) => {
                    const summary = paymentSummaries[invoice.id]

                    return (
                      <option key={invoice.id} value={invoice.id}>
                        {invoice.invoice_number} — {invoice.currency}{' '}
                        {formatAmount(summary?.outstanding_amount)}
                        {' outstanding'}
                      </option>
                    )
                  })}
                </select>
              </div>

              {selectedInvoice && selectedSummary && (
                <div className="space-y-3 rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm">
                  <p className="font-semibold text-blue-900">
                    {selectedInvoice.invoice_number}
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-blue-700">Invoice Total</p>
                      <p className="font-semibold text-blue-900">
                        {selectedInvoice.currency}{' '}
                        {formatAmount(selectedSummary.invoice_total)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-blue-700">Already Paid</p>
                      <p className="font-semibold text-green-700">
                        {formatAmount(selectedSummary.total_paid)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-blue-700">Outstanding</p>
                      <p className="font-semibold text-red-700">
                        {formatAmount(selectedSummary.outstanding_amount)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-blue-700">Paid Percentage</p>
                      <p className="font-semibold text-blue-900">
                        {Number(selectedSummary.percentage_paid).toFixed(2)}%
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Payment Amount *
                </label>
                <input
                  type="number"
                  value={form.amount}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      amount: event.target.value,
                    }))
                  }
                  required
                  min="0.01"
                  max={
                    editingPayment
                      ? undefined
                      : selectedSummary?.outstanding_amount || undefined
                  }
                  step="0.01"
                  placeholder="Enter payment amount"
                  className={inputStyle}
                />

                {selectedSummary && (
                  <p className="mt-1 text-xs text-gray-500">
                    {editingPayment
                      ? 'The backend will verify the updated amount against the remaining invoice balance.'
                      : `Maximum permitted payment: ${selectedInvoice.currency} ${formatAmount(selectedSummary.outstanding_amount)}`}
                  </p>
                )}
              </div>

              {!editingPayment && selectedSummary && Number(form.amount) > 0 && (
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm">
                  <p className="font-medium text-gray-700">
                    Estimated payment progress after confirmation
                  </p>
                  <p className="mt-1 text-lg font-bold text-blue-700">
                    {Math.min(
                      100,
                      Number(selectedSummary.percentage_paid) +
                        (Number(form.amount) /
                          Number(selectedSummary.invoice_total)) *
                          100
                    ).toFixed(2)}
                    %
                  </p>
                  <p className="text-xs text-gray-500">
                    The actual percentage changes only after payment confirmation.
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Currency *
                </label>
                <input
                  value={form.currency}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      currency: event.target.value.toUpperCase(),
                    }))
                  }
                  required
                  minLength="3"
                  maxLength="10"
                  className={inputStyle}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Payment Method *
                </label>
                <select
                  value={form.payment_method}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      payment_method: event.target.value,
                    }))
                  }
                  required
                  className={inputStyle}
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </div>

              {!editingPayment && /\(sandbox\)/i.test(form.payment_method) && (
                <div className="rounded-lg border border-purple-200 bg-purple-50 p-3 text-xs leading-5 text-purple-800">
                  <p className="font-semibold">Sandbox payment</p>
                  This option creates a simulated pending payment. After
                  initiation, use Simulate Success or Simulate Failure in the
                  transaction list. No real money is transferred.
                </div>
              )}

              {!editingPayment && form.payment_method === 'Cash (Manual)' && (
                <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-xs leading-5 text-yellow-800">
                  Cash payments are recorded manually. Confirm them only after
                  the cash has actually been received and verified.
                </div>
              )}

              {!editingPayment &&
                !/\(sandbox\)/i.test(form.payment_method) &&
                form.payment_method !== 'Cash (Manual)' && (
                  <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-xs leading-5 text-yellow-800">
                    Initiating a payment does not confirm that money has been
                    received. Only confirm a payment after verifying the actual
                    transaction.
                  </div>
                )}

              <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    saving ||
                    !selectedSummary ||
                    Number(form.amount) <= 0 ||
                    (!editingPayment &&
                      Number(form.amount) >
                        Number(selectedSummary?.outstanding_amount || 0))
                  }
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : editingPayment
                      ? 'Save Changes'
                      : 'Initiate Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
