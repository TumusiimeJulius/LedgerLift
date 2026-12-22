
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
  Info,
} from 'lucide-react'
import api from '../services/api'
import { subscribeFinancialChanges } from '../services/financialSync'

const RELEVANT_MODULES = [
  'documents',
  'invoices',
  'suppliers',
  'purchaseOrders',
  'goodsReceipts',
  'payments',
  'reconciliation',
  'fraudDetection',
  'riskAssessment',
  'aiInvestigation',
  'aiAnomalyDetection',
  'aiInvoiceUnderstanding',
  'financialAssistant',
]

function getAnomalyData(value, results = []) {
  if (!value || typeof value !== 'object') return results

  if (Array.isArray(value)) {
    value.forEach(item => getAnomalyData(item, results))
    return results
  }

  Object.entries(value).forEach(([key, item]) => {
    const normalizedKey = key.toLowerCase()

    if (
      normalizedKey.includes('anomal') &&
      item &&
      (typeof item === 'object' || typeof item === 'string')
    ) {
      results.push({
        type: key,
        data: item,
      })
    } else if (item && typeof item === 'object') {
      getAnomalyData(item, results)
    }
  })

  return results
}

function getSeverity(data) {
  const value =
    typeof data === 'object'
      ? data.severity || data.risk_level || data.level
      : ''

  const severity = String(value || '').toLowerCase()

  if (severity.includes('critical')) return 'Critical'
  if (severity.includes('high')) return 'High'
  if (severity.includes('medium')) return 'Medium'
  if (severity.includes('low')) return 'Low'

  return 'Unclassified'
}

function getDescription(data) {
  if (typeof data === 'string') return data

  if (!data || typeof data !== 'object') {
    return 'Anomaly information is available.'
  }

  return (
    data.description ||
    data.explanation ||
    data.reason ||
    data.message ||
    data.finding ||
    'Anomaly information is available.'
  )
}

function getTitle(data, fallback) {
  if (!data || typeof data !== 'object') return fallback

  return (
    data.title ||
    data.name ||
    data.anomaly_type ||
    data.category ||
    fallback
  )
}

export default function AIAnomalyDetection() {
  const [executions, setExecutions] = useState([])
  const [anomalies, setAnomalies] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/agent/executions')

      const result = response.data

      const records = Array.isArray(result)
        ? result
        : result?.executions || []

      setExecutions(records)

      const detected = getAnomalyData(records)
      setAnomalies(detected)
    } catch (err) {
      console.error('AI Anomaly Detection loading error:', err)

      setError(
        err.response?.data?.detail ||
          err.message ||
          'Failed to load anomaly detection data.'
      )

      setExecutions([])
      setAnomalies([])
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial loading and automatic financial synchronization.
  useEffect(() => {
    loadData()

    const unsubscribe = subscribeFinancialChanges(event => {
      const affectedModules =
        event.modules || event.affectedModules || []

      const shouldRefresh = affectedModules.some(module =>
        RELEVANT_MODULES.includes(module)
      )

      if (shouldRefresh) {
        loadData()
      }
    })

    return unsubscribe
  }, [loadData])

  const filteredAnomalies = useMemo(() => {
    return anomalies.filter(item => {
      const title = getTitle(item.data, item.type)
      const description = getDescription(item.data)
      const severity = getSeverity(item.data)

      const matchesSearch =
        `${title} ${description} ${severity}`
          .toLowerCase()
          .includes(search.toLowerCase())

      const matchesFilter =
        filter === 'All' || severity === filter

      return matchesSearch && matchesFilter
    })
  }, [anomalies, search, filter])

  const highRiskCount = anomalies.filter(item =>
    ['Critical', 'High'].includes(getSeverity(item.data))
  ).length

  const mediumRiskCount = anomalies.filter(
    item => getSeverity(item.data) === 'Medium'
  ).length

  const lowRiskCount = anomalies.filter(
    item => getSeverity(item.data) === 'Low'
  ).length

  const StatCard = ({ title, value, icon: Icon, color }) => (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <h3 className="mt-2 text-2xl font-bold text-slate-900">
            {value}
          </h3>
        </div>
        <div className={`rounded-lg p-3 ${color}`}>
          <Icon size={22} />
        </div>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            AI Anomaly Detection
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Identify unusual financial patterns and potential irregularities
            from available AI execution results.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Detected Anomalies"
          value={anomalies.length}
          icon={Activity}
          color="bg-blue-50 text-blue-600"
        />

        <StatCard
          title="High / Critical"
          value={highRiskCount}
          icon={ShieldAlert}
          color="bg-red-50 text-red-600"
        />

        <StatCard
          title="Medium Risk"
          value={mediumRiskCount}
          icon={AlertTriangle}
          color="bg-amber-50 text-amber-600"
        />

        <StatCard
          title="Low Risk"
          value={lowRiskCount}
          icon={TrendingUp}
          color="bg-green-50 text-green-600"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-slate-900">
            Anomaly Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Review anomaly findings available in agent execution records.
          </p>
        </div>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search anomaly findings..."
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="All">All severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
            <option value="Unclassified">Unclassified</option>
          </select>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertTriangle size={20} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
            <RefreshCw size={20} className="animate-spin" />
            Loading anomaly findings...
          </div>
        ) : filteredAnomalies.length > 0 ? (
          <div className="space-y-3">
            {filteredAnomalies.map((item, index) => {
              const severity = getSeverity(item.data)

              const severityStyles = {
                Critical: 'bg-red-100 text-red-700',
                High: 'bg-orange-100 text-orange-700',
                Medium: 'bg-amber-100 text-amber-700',
                Low: 'bg-green-100 text-green-700',
                Unclassified: 'bg-slate-100 text-slate-700',
              }

              return (
                <div
                  key={`${item.type}-${index}`}
                  className="rounded-lg border border-slate-200 p-4"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="flex gap-3">
                      <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
                        <AlertTriangle size={20} />
                      </div>

                      <div>
                        <h3 className="font-semibold text-slate-900">
                          {getTitle(item.data, item.type)}
                        </h3>
                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          {getDescription(item.data)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`w-fit shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${severityStyles[severity]}`}
                    >
                      {severity}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 py-14 text-center">
            {error ? (
              <Info size={32} className="mx-auto text-slate-400" />
            ) : (
              <CheckCircle size={32} className="mx-auto text-green-500" />
            )}

            <h3 className="mt-3 font-semibold text-slate-800">
              {error
                ? 'Anomaly findings unavailable'
                : anomalies.length === 0
                  ? 'No anomaly findings available'
                  : 'No matching findings'}
            </h3>

            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              {error
                ? 'Check your connection and try refreshing.'
                : anomalies.length === 0
                  ? 'No anomaly analysis results were found in the available agent execution records. This does not confirm that all transactions are free of anomalies.'
                  : 'Try changing your search term or severity filter.'}
            </p>
          </div>
        )}
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4">
        <Info size={20} className="mt-0.5 shrink-0 text-blue-600" />
        <p className="text-sm leading-6 text-blue-800">
          AI anomaly findings are advisory and depend on the information
          returned by the backend. Findings should be reviewed by an
          authorised finance officer before any financial action is taken.
        </p>
      </div>
    </div>
  )
}
