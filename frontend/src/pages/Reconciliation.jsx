
import { useEffect, useState } from 'react'
import {
  Plus,
  RefreshCw,
  GitCompareArrows,
  X,
  Search,
  CheckCircle,
  AlertCircle,
} from 'lucide-react'
import api from '../services/api'

export default function Reconciliation() {
  const [reconciliations, setReconciliations] = useState([])
  const [invoices, setInvoices] = useState([])
  const [discrepancies, setDiscrepancies] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [completingId, setCompletingId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)

  const [form, setForm] = useState({
    invoice_id: '',
    discrepancy_id: '',
    resolution_type: '',
    original_amount: '',
    adjusted_amount: '',
    explanation: '',
  })

  const loadData = async () => {
    setLoading(true)
    setError('')

    try {
      const [reconciliationResponse, invoiceResponse, discrepancyResponse] =
        await Promise.all([
          api.get('/reconciliations/'),
          api.get('/invoices/'),
          api.get('/discrepancies/'),
        ])

      setReconciliations(
        Array.isArray(reconciliationResponse.data)
          ? reconciliationResponse.data
          : []
      )

      setInvoices(
        Array.isArray(invoiceResponse.data) ? invoiceResponse.data : []
      )

      setDiscrepancies(
        Array.isArray(discrepancyResponse.data)
          ? discrepancyResponse.data
          : []
      )
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to load reconciliation information.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const updateForm = (event) => {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))

    if (name === 'invoice_id') {
      setForm((previous) => ({
        ...previous,
        invoice_id: value,
        discrepancy_id: '',
      }))
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const payload = {
        invoice_id: Number(form.invoice_id),
        discrepancy_id: form.discrepancy_id
          ? Number(form.discrepancy_id)
          : null,
        resolution_type: form.resolution_type.trim(),
        original_amount: form.original_amount
          ? Number(form.original_amount)
          : null,
        adjusted_amount: form.adjusted_amount
          ? Number(form.adjusted_amount)
          : null,
        explanation: form.explanation.trim(),
      }

      await api.post('/reconciliations/', payload)

      setSuccess('Reconciliation proposal created successfully.')
      setShowForm(false)

      setForm({
        invoice_id: '',
        discrepancy_id: '',
        resolution_type: '',
        original_amount: '',
        adjusted_amount: '',
        explanation: '',
      })

      await loadData()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Failed to create reconciliation.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleComplete = async (reconciliationId) => {
    setCompletingId(reconciliationId)
    setError('')
    setSuccess('')

    try {
      await api.post(
        `/reconciliations/${reconciliationId}/complete`
      )

      setSuccess(
        'Reconciliation completed. The backend post-resolution audit has been triggered.'
      )

      await loadData()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to complete this reconciliation.'
      )
    } finally {
      setCompletingId(null)
    }
  }

  const getInvoice = (invoiceId) =>
    invoices.find((invoice) => invoice.id === invoiceId)

  const getInvoiceNumber = (invoiceId) => {
    const invoice = getInvoice(invoiceId)
    return invoice?.invoice_number || `Invoice #${invoiceId}`
  }

  const getDiscrepancy = (discrepancyId) =>
    discrepancies.find((item) => item.id === discrepancyId)

  const getStatusStyle = (status) => {
    const value = String(status || '').toLowerCase()

    if (['completed', 'approved', 'resolved'].includes(value)) {
      return 'bg-green-100 text-green-700'
    }

    if (['rejected', 'failed', 'cancelled'].includes(value)) {
      return 'bg-red-100 text-red-700'
    }

    if (['proposed', 'pending', 'in progress'].includes(value)) {
      return 'bg-yellow-100 text-yellow-700'
    }

    return 'bg-gray-100 text-gray-700'
  }

  const formatAmount = (amount, invoiceId) => {
    if (amount === null || amount === undefined) return '-'

    const invoice = getInvoice(invoiceId)
    const currency = invoice?.currency || ''

    return `${currency} ${Number(amount).toLocaleString('en-US', {
      maximumFractionDigits: 2,
    })}`
  }

  const filteredReconciliations = reconciliations.filter((item) => {
    const invoiceNumber = getInvoiceNumber(item.invoice_id)

    const discrepancy = item.discrepancy_id
      ? getDiscrepancy(item.discrepancy_id)?.discrepancy_type || ''
      : ''

    const text = [
      invoiceNumber,
      item.resolution_type,
      item.resolution_status,
      discrepancy,
      item.explanation,
    ]
      .join(' ')
      .toLowerCase()

    return text.includes(search.toLowerCase())
  })

  const completedCount = reconciliations.filter(
    (item) =>
      String(item.resolution_status || '').toLowerCase() === 'completed'
  ).length

  const proposedCount = reconciliations.filter(
    (item) =>
      String(item.resolution_status || '').toLowerCase() === 'proposed'
  ).length

  const inputStyle =
    'w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">
            Reconciliation
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Review, propose and complete invoice discrepancy resolutions.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={loadData}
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
              setShowForm(true)
            }}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={17} />
            New Reconciliation
          </button>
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Reconciliations</p>
            <GitCompareArrows className="text-blue-600" size={21} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-800">
            {reconciliations.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Proposed</p>
            <AlertCircle className="text-yellow-600" size={21} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-800">
            {proposedCount}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Completed</p>
            <CheckCircle className="text-green-600" size={21} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-800">
            {completedCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-gray-800">
              Reconciliation Records
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Records retrieved from the LedgerLift backend.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search reconciliations..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Invoice</th>
                <th className="px-5 py-4 font-semibold">Resolution Type</th>
                <th className="px-5 py-4 font-semibold">Original Amount</th>
                <th className="px-5 py-4 font-semibold">Adjusted Amount</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 font-semibold">Created</th>
                <th className="px-5 py-4 font-semibold">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-5 py-10 text-center text-gray-500">
                    Loading reconciliation records...
                  </td>
                </tr>
              ) : filteredReconciliations.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-5 py-10 text-center text-gray-500">
                    No reconciliation records found.
                  </td>
                </tr>
              ) : (
                filteredReconciliations.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4 font-medium text-gray-800">
                      {getInvoiceNumber(item.invoice_id)}
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {item.resolution_type || '-'}
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {formatAmount(item.original_amount, item.invoice_id)}
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {formatAmount(item.adjusted_amount, item.invoice_id)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(item.resolution_status)}`}
                      >
                        {item.resolution_status || 'Unknown'}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {item.created_at
                        ? new Date(item.created_at).toLocaleDateString()
                        : '-'}
                    </td>

                    <td className="px-5 py-4">
                      {String(item.resolution_status || '').toLowerCase() ===
                      'proposed' ? (
                        <button
                          onClick={() => handleComplete(item.id)}
                          disabled={completingId === item.id}
                          className="rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          {completingId === item.id
                            ? 'Completing...'
                            : 'Complete'}
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">
                          No action
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
          Showing {filteredReconciliations.length} of {reconciliations.length} records
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h3 className="text-lg font-semibold text-gray-800">
                  Create Reconciliation
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Propose a resolution for an invoice.
                </p>
              </div>

              <button
                onClick={() => setShowForm(false)}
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
                  name="invoice_id"
                  value={form.invoice_id}
                  onChange={updateForm}
                  required
                  className={inputStyle}
                >
                  <option value="">Select invoice</option>
                  {invoices.map((invoice) => (
                    <option key={invoice.id} value={invoice.id}>
                      {invoice.invoice_number} — {invoice.currency}{' '}
                      {Number(invoice.total_amount).toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Related Discrepancy
                </label>
                <select
                  name="discrepancy_id"
                  value={form.discrepancy_id}
                  onChange={updateForm}
                  className={inputStyle}
                >
                  <option value="">No linked discrepancy</option>
                  {discrepancies
                    .filter(
                      (item) =>
                        !form.invoice_id ||
                        Number(item.invoice_id) === Number(form.invoice_id)
                    )
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {`#${item.id} — ${item.discrepancy_type}`}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Resolution Type *
                </label>
                <input
                  name="resolution_type"
                  value={form.resolution_type}
                  onChange={updateForm}
                  required
                  placeholder="e.g. Amount Adjustment"
                  className={inputStyle}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Original Amount
                  </label>
                  <input
                    type="number"
                    name="original_amount"
                    value={form.original_amount}
                    onChange={updateForm}
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    className={inputStyle}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Adjusted Amount
                  </label>
                  <input
                    type="number"
                    name="adjusted_amount"
                    value={form.adjusted_amount}
                    onChange={updateForm}
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    className={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Explanation *
                </label>
                <textarea
                  name="explanation"
                  value={form.explanation}
                  onChange={updateForm}
                  required
                  rows="4"
                  placeholder="Explain the proposed resolution and supporting reasoning..."
                  className={inputStyle}
                />
              </div>

              <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                Creating a reconciliation proposes a resolution. Completing
                it triggers the backend post-resolution audit.
              </div>

              <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Create Proposal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
