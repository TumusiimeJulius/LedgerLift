
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BrainCircuit,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle,
  Clock,
  Eye,
  X,
  FileText,
  ShieldAlert,
  Activity,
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

const getInvestigationData = (execution) => {
  const output = execution?.output_data || {}

  const reasoning =
    output.reasoning_result ||
    output.processing_result?.reasoning_result ||
    output.investigation_result ||
    output.reasoning ||
    {}

  return {
    id: execution?.id,
    invoiceId: execution?.invoice_id,
    agentName: execution?.agent_name || 'Investigation Agent',
    taskType: execution?.task_type || 'investigation',
    status: execution?.status || 'Recorded',
    createdAt: execution?.created_at,
    reasoning,
    summary:
      reasoning.summary ||
      reasoning.investigation_summary ||
      reasoning.explanation ||
      output.reasoning_summary ||
      output.summary ||
      'No investigation summary is available for this execution.',
    findings: Array.isArray(
      reasoning.key_findings ||
      reasoning.findings ||
      reasoning.investigation_findings
    )
      ? (
          reasoning.key_findings ||
          reasoning.findings ||
          reasoning.investigation_findings
        )
      : [],
    recommendations: Array.isArray(
      reasoning.recommended_actions ||
      reasoning.recommendations ||
      reasoning.suggested_actions
    )
      ? (
          reasoning.recommended_actions ||
          reasoning.recommendations ||
          reasoning.suggested_actions
        )
      : [],
    priority: reasoning.priority || output.priority || 'Not specified',
    humanReview:
      reasoning.human_review_required ??
      output.human_review_required ??
      false,
    rawOutput: output,
  }
}

const getPriorityStyle = (priority) => {
  const value = String(priority || '').toLowerCase()

  if (value.includes('critical') || value.includes('high')) {
    return 'bg-red-50 text-red-700'
  }

  if (value.includes('medium')) {
    return 'bg-orange-50 text-orange-700'
  }

  if (value.includes('low')) {
    return 'bg-green-50 text-green-700'
  }

  return 'bg-slate-100 text-slate-600'
}

const formatDate = (date) => {
  if (!date) return 'Date unavailable'

  const parsed = new Date(date)

  if (Number.isNaN(parsed.getTime())) return 'Date unavailable'

  return parsed.toLocaleString()
}

function AIInvestigation() {
  const [executions, setExecutions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [selectedInvestigation, setSelectedInvestigation] = useState(null)

  const loadInvestigations = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/agent/executions')

      const records = Array.isArray(response.data)
        ? response.data
        : response.data?.executions || []

      setExecutions(records)

      setSelectedInvestigation((current) => {
        if (!current) return null

        const updated = records.find(
          (item) => item.id === current.id
        )

        return updated ? getInvestigationData(updated) : null
      })
    } catch (err) {
      console.error('AI Investigation loading error:', err)

      setError(
        err.response?.data?.detail ||
          'Unable to retrieve investigation records. Check your backend connection.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial loading and automatic synchronization.
  useEffect(() => {
    loadInvestigations()

    const unsubscribe = subscribeFinancialChanges((event) => {
      const affectedModules = event.modules || event.affectedModules || []

      const shouldRefresh = affectedModules.some((module) =>
        RELEVANT_MODULES.includes(module)
      )

      if (shouldRefresh) {
        loadInvestigations()
      }
    })

    return unsubscribe
  }, [loadInvestigations])

  const investigations = useMemo(() => {
    return executions
      .map(getInvestigationData)
      .filter((item) => {
        const agent = String(item.agentName).toLowerCase()
        const task = String(item.taskType).toLowerCase()

        return (
          agent.includes('investigation') ||
          task.includes('investigation') ||
          item.reasoning.summary ||
          item.reasoning.investigation_summary ||
          item.reasoning.key_findings
        )
      })
  }, [executions])

  const filteredInvestigations = useMemo(() => {
    return investigations.filter((item) => {
      const searchText = [
        item.id,
        item.invoiceId,
        item.agentName,
        item.summary,
        item.priority,
      ]
        .join(' ')
        .toLowerCase()

      const matchesSearch = searchText.includes(search.toLowerCase())

      const priority = String(item.priority || '').toLowerCase()

      const matchesPriority =
        priorityFilter === 'All' ||
        priority.includes(priorityFilter.toLowerCase())

      return matchesSearch && matchesPriority
    })
  }, [investigations, search, priorityFilter])

  const reviewCount = investigations.filter(
    (item) => item.humanReview
  ).length

  const highPriorityCount = investigations.filter((item) =>
    ['high', 'critical'].includes(
      String(item.priority).toLowerCase()
    )
  ).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            AI Investigation
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Review AI-generated investigation findings, evidence and recommendations.
          </p>
        </div>

        <button
          onClick={loadInvestigations}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <AlertTriangle className="shrink-0 text-red-600" size={20} />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Investigations</p>
            <BrainCircuit className="text-blue-600" size={21} />
          </div>
          <h3 className="mt-4 text-3xl font-bold text-slate-900">
            {investigations.length}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Available investigation records
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Human Review</p>
            <Eye className="text-orange-600" size={21} />
          </div>
          <h3 className="mt-4 text-3xl font-bold text-slate-900">
            {reviewCount}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Recommended for human review
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">High Priority</p>
            <ShieldAlert className="text-red-600" size={21} />
          </div>
          <h3 className="mt-4 text-3xl font-bold text-slate-900">
            {highPriorityCount}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            High or critical priority
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Agent Executions</p>
            <Activity className="text-green-600" size={21} />
          </div>
          <h3 className="mt-4 text-3xl font-bold text-slate-900">
            {executions.length}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Retrieved from LedgerLift
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-5">
          <h3 className="font-bold text-slate-900">
            Investigation Records
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            AI investigation summaries and recommended actions
          </p>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search investigations..."
                className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            >
              <option value="All">All priorities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Execution</th>
                <th className="px-5 py-4 font-semibold">Agent</th>
                <th className="px-5 py-4 font-semibold">Invoice</th>
                <th className="px-5 py-4 font-semibold">Priority</th>
                <th className="px-5 py-4 font-semibold">Human Review</th>
                <th className="px-5 py-4 font-semibold">Date</th>
                <th className="px-5 py-4 font-semibold">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center">
                    <RefreshCw
                      size={24}
                      className="mx-auto animate-spin text-blue-600"
                    />
                    <p className="mt-3 text-sm text-slate-500">
                      Loading investigation records...
                    </p>
                  </td>
                </tr>
              ) : filteredInvestigations.length > 0 ? (
                filteredInvestigations.map((item) => (
                  <tr
                    key={item.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-4 font-medium text-slate-800">
                      #{item.id}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {item.agentName}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {item.invoiceId
                        ? `Invoice #${item.invoiceId}`
                        : 'Not linked'}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${getPriorityStyle(item.priority)}`}
                      >
                        {item.priority}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      {item.humanReview ? (
                        <span className="inline-flex items-center gap-1 text-orange-700">
                          <AlertTriangle size={15} />
                          Required
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-green-700">
                          <CheckCircle size={15} />
                          Not flagged
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-slate-500">
                      {formatDate(item.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      <button
                        onClick={() => setSelectedInvestigation(item)}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        <Eye size={15} />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="7"
                    className="px-5 py-12 text-center"
                  >
                    <FileText
                      size={30}
                      className="mx-auto text-slate-300"
                    />
                    <p className="mt-3 font-medium text-slate-700">
                      No investigation records found
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Investigation records will appear here when available from the backend.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          Showing {filteredInvestigations.length} of {investigations.length} investigations
        </div>
      </div>

      {selectedInvestigation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white p-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Investigation Details
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Execution #{selectedInvestigation.id}
                </p>
              </div>

              <button
                onClick={() => setSelectedInvestigation(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Agent</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {selectedInvestigation.agentName}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Invoice</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {selectedInvestigation.invoiceId
                      ? `Invoice #${selectedInvestigation.invoiceId}`
                      : 'Not linked'}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Priority</p>
                  <span
                    className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${getPriorityStyle(selectedInvestigation.priority)}`}
                  >
                    {selectedInvestigation.priority}
                  </span>
                </div>

                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Created</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {formatDate(selectedInvestigation.createdAt)}
                  </p>
                </div>
              </div>

              <section>
                <h4 className="font-bold text-slate-900">
                  Investigation Summary
                </h4>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                  {selectedInvestigation.summary}
                </p>
              </section>

              <section>
                <h4 className="font-bold text-slate-900">
                  Key Findings
                </h4>

                {selectedInvestigation.findings.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {selectedInvestigation.findings.map((finding, index) => (
                      <li
                        key={index}
                        className="flex gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"
                      >
                        <AlertTriangle
                          size={16}
                          className="mt-0.5 shrink-0 text-orange-600"
                        />
                        {typeof finding === 'string'
                          ? finding
                          : JSON.stringify(finding)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    No key findings were supplied.
                  </p>
                )}
              </section>

              <section>
                <h4 className="font-bold text-slate-900">
                  Recommended Actions
                </h4>

                {selectedInvestigation.recommendations.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {selectedInvestigation.recommendations.map((action, index) => (
                      <li
                        key={index}
                        className="flex gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-900"
                      >
                        <CheckCircle
                          size={16}
                          className="mt-0.5 shrink-0"
                        />
                        {typeof action === 'string'
                          ? action
                          : JSON.stringify(action)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    No recommendations were supplied.
                  </p>
                )}
              </section>

              <div className="rounded-lg border border-orange-200 bg-orange-50 p-4">
                <div className="flex items-center gap-2 font-semibold text-orange-800">
                  <Clock size={17} />
                  Human Review
                </div>
                <p className="mt-2 text-sm text-orange-700">
                  {selectedInvestigation.humanReview
                    ? 'This investigation has been flagged for human review. A responsible officer should review the evidence before taking action.'
                    : 'No human review requirement was reported in this investigation result.'}
                </p>
              </div>

              <p className="text-xs text-slate-400">
                AI investigation findings are advisory and should be verified against the underlying financial evidence.
              </p>
            </div>

            <div className="flex justify-end border-t border-slate-200 p-5">
              <button
                onClick={() => setSelectedInvestigation(null)}
                className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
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

export default AIInvestigation
