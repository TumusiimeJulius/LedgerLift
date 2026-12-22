
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Search,
  RefreshCw,
  Filter,
  FileWarning,
  CheckCircle,
  Clock,
  Eye,
  X,
  LoaderCircle,
  AlertCircle,
} from 'lucide-react'
import api from '../services/api'
import { subscribeFinancialChanges } from '../services/financialSync'

const RELEVANT_MODULES = [
  'invoices',
  'suppliers',
  'purchaseOrders',
  'goodsReceipts',
  'payments',
  'reconciliation',
  'documents',
  'fraudDetection',
  'riskAssessment',
  'aiInvestigation',
  'aiAnomalyDetection',
  'aiInvoiceUnderstanding',
  'financialAssistant',
  'discrepancies',
]

export default function Discrepancies() {
  const [discrepancies, setDiscrepancies] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selected, setSelected] = useState(null)

  const loadDiscrepancies = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/discrepancies')
      const data = Array.isArray(response.data)
        ? response.data
        : response.data?.discrepancies || []

      setDiscrepancies(data)

      setSelected((previous) => {
        if (!previous) return null

        return (
          data.find((item) => item.id === previous.id) || previous
        )
      })
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to load discrepancies. Check the backend connection and API endpoint.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDiscrepancies()

    const unsubscribe = subscribeFinancialChanges((event) => {
      const affectedModules = event.affectedModules || event.modules || []

      const relevantUpdate = affectedModules.some((module) =>
        RELEVANT_MODULES.includes(module)
      )

      if (relevantUpdate) {
        loadDiscrepancies()
      }
    })

    return unsubscribe
  }, [loadDiscrepancies])

  const filteredDiscrepancies = useMemo(() => {
    return discrepancies.filter((item) => {
      const searchText = [
        item.id,
        item.invoice_id,
        item.description,
        item.title,
        item.type,
        item.category,
        item.status,
        item.severity,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      const matchesSearch = searchText.includes(search.toLowerCase())

      const matchesSeverity =
        severityFilter === 'All' ||
        String(item.severity || '').toLowerCase() ===
          severityFilter.toLowerCase()

      const matchesStatus =
        statusFilter === 'All' ||
        String(item.status || '').toLowerCase() ===
          statusFilter.toLowerCase()

      return matchesSearch && matchesSeverity && matchesStatus
    })
  }, [discrepancies, search, severityFilter, statusFilter])

  const getSeverityStyle = (severity) => {
    const value = String(severity || '').toLowerCase()

    if (value === 'critical') return 'bg-red-100 text-red-700'
    if (value === 'high') return 'bg-orange-100 text-orange-700'
    if (value === 'medium') return 'bg-yellow-100 text-yellow-700'

    return 'bg-blue-100 text-blue-700'
  }

  const getStatusStyle = (status) => {
    const value = String(status || '').toLowerCase()

    if (value === 'resolved' || value === 'closed') {
      return 'bg-green-100 text-green-700'
    }

    if (value === 'rejected') return 'bg-red-100 text-red-700'

    return 'bg-yellow-100 text-yellow-700'
  }

  const formatDate = (value) => {
    if (!value) return '—'

    const date = new Date(value)

    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString()
  }

  const openCount = discrepancies.filter(
    (item) =>
      !['resolved', 'closed'].includes(
        String(item.status || '').toLowerCase()
      )
  ).length

  const criticalCount = discrepancies.filter(
    (item) => String(item.severity || '').toLowerCase() === 'critical'
  ).length

  const resolvedCount = discrepancies.filter(
    (item) =>
      ['resolved', 'closed'].includes(
        String(item.status || '').toLowerCase()
      )
  ).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Discrepancies
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Monitor and review financial discrepancies identified in your records.
          </p>
        </div>

        <button
          onClick={loadDiscrepancies}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total discrepancies</p>
            <FileWarning className="text-blue-600" size={20} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900">
            {discrepancies.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Open discrepancies</p>
            <Clock className="text-yellow-600" size={20} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900">
            {openCount}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Critical issues</p>
            <AlertTriangle className="text-red-600" size={20} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900">
            {criticalCount}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Resolved</p>
            <CheckCircle className="text-green-600" size={20} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900">
            {resolvedCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-gray-200 p-4 lg:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search discrepancies..."
              className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="relative">
              <Filter
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <select
                value={severityFilter}
                onChange={(event) => setSeverityFilter(event.target.value)}
                className="rounded-lg border border-gray-300 py-2 pl-9 pr-8 text-sm outline-none focus:border-blue-500"
              >
                <option value="All">All severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
            >
              <option value="All">All statuses</option>
              <option value="Open">Open</option>
              <option value="Pending">Pending</option>
              <option value="Resolved">Resolved</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="m-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">
                Unable to retrieve discrepancies
              </p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-gray-500">
            <LoaderCircle size={20} className="animate-spin" />
            Loading discrepancies...
          </div>
        ) : filteredDiscrepancies.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <FileWarning size={38} className="text-gray-300" />
            <p className="mt-3 font-medium text-gray-700">
              No discrepancies found
            </p>
            <p className="mt-1 text-sm text-gray-500">
              No records match your current search or filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Reference</th>
                  <th className="px-5 py-4 font-semibold">Description</th>
                  <th className="px-5 py-4 font-semibold">Severity</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 font-semibold">Date</th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredDiscrepancies.map((item, index) => (
                  <tr
                    key={item.id || index}
                    className="hover:bg-gray-50"
                  >
                    <td className="px-5 py-4 font-medium text-gray-900">
                      {item.id ? `DISC-${item.id}` : '—'}
                      <p className="mt-1 text-xs text-gray-500">
                        Invoice: {item.invoice_id || '—'}
                      </p>
                    </td>

                    <td className="max-w-xs px-5 py-4 text-gray-600">
                      <p className="truncate font-medium text-gray-800">
                        {item.title ||
                          item.type ||
                          item.category ||
                          'Financial discrepancy'}
                      </p>
                      <p className="mt-1 truncate text-xs text-gray-500">
                        {item.description || 'No additional description'}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getSeverityStyle(item.severity)}`}
                      >
                        {item.severity || 'Unspecified'}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(item.status)}`}
                      >
                        {item.status || 'Unknown'}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-gray-500">
                      {formatDate(item.created_at || item.date)}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => setSelected(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                      >
                        <Eye size={14} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
          Showing {filteredDiscrepancies.length} of {discrepancies.length}{' '}
          discrepancies
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <h2 className="text-lg font-semibold text-gray-900">
                Discrepancy details
              </h2>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <p className="text-xs text-gray-500">Reference</p>
                <p className="mt-1 font-medium text-gray-900">
                  {selected.id ? `DISC-${selected.id}` : '—'}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">Description</p>
                <p className="mt-1 text-sm text-gray-800">
                  {selected.description ||
                    selected.title ||
                    'No description available'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-500">Severity</p>
                  <p className="mt-1 text-sm font-medium">
                    {selected.severity || 'Unspecified'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Status</p>
                  <p className="mt-1 text-sm font-medium">
                    {selected.status || 'Unknown'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Invoice ID</p>
                  <p className="mt-1 text-sm font-medium">
                    {selected.invoice_id || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Created</p>
                  <p className="mt-1 text-sm font-medium">
                    {formatDate(selected.created_at || selected.date)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-gray-200 p-4">
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
