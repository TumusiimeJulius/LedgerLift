
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  RefreshCw,
  ShieldAlert,
  Search,
  AlertTriangle,
  CheckCircle,
  X,
  BrainCircuit,
  TrendingUp,
  FileText,
  Clock,
  Eye,
  Activity,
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
]

function getRiskStyle(level) {
  const styles = {
    low: 'bg-green-100 text-green-700',
    medium: 'bg-yellow-100 text-yellow-700',
    high: 'bg-orange-100 text-orange-700',
    critical: 'bg-red-100 text-red-700',
  }

  return styles[String(level || 'low').toLowerCase()] ||
    'bg-gray-100 text-gray-600'
}

function getRiskColor(level) {
  const colors = {
    low: 'text-green-600',
    medium: 'text-yellow-600',
    high: 'text-orange-600',
    critical: 'text-red-600',
  }

  return colors[String(level || 'low').toLowerCase()] ||
    'text-gray-600'
}

function getRiskData(execution) {
  const output = execution?.output_data || {}
  const processingResult = output.processing_result || output

  const risk =
    processingResult.risk_assessment ||
    output.risk_assessment ||
    {}

  const aiRisk = risk.ai_risk_assessment || {}

  return {
    ...execution,
    riskScore: Number(risk.risk_score ?? 0),
    riskLevel: risk.risk_level || 'unknown',
    riskFactors: Array.isArray(risk.risk_factors)
      ? risk.risk_factors
      : [],
    humanReview:
      risk.human_review_required === true ||
      aiRisk.human_review_required === true,
    aiRisk,
    aiStatus: risk.ai_risk_assessment_status || 'unavailable',
    aiError: risk.ai_risk_assessment_error || '',
    explanation: aiRisk.explanation || '',
  }
}

function formatDate(value) {
  if (!value) return 'Not available'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Not available'

  return date.toLocaleString()
}

export default function RiskAssessment() {
  const [executions, setExecutions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [selectedRecord, setSelectedRecord] = useState(null)

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const response = await api.get('/agent/executions')
      const data = response.data?.executions || []

      setExecutions(Array.isArray(data) ? data : [])

      setSelectedRecord((current) => {
        if (!current) return null

        const updated = data.find((item) => item.id === current.id)

        return updated ? getRiskData(updated) : null
      })
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to retrieve risk assessment records.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  // Load records and subscribe to connected financial modules.
  useEffect(() => {
    loadData()

    const unsubscribe = subscribeFinancialChanges((event) => {
      const affectedModules = event.modules || event.affectedModules || []

      if (
        affectedModules.some((module) =>
          RELEVANT_MODULES.includes(module)
        )
      ) {
        loadData()
      }
    })

    return unsubscribe
  }, [loadData])

  const records = useMemo(() => {
    return executions
      .filter((execution) => {
        const output = execution.output_data || {}

        return (
          execution.agent_name === 'Fraud Detection Agent' ||
          execution.task_type === 'fraud_detection' ||
          output.risk_assessment ||
          output.processing_result?.risk_assessment
        )
      })
      .map(getRiskData)
  }, [executions])

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const matchesSearch = [
        record.agent_name,
        record.task_type,
        record.invoice_id,
        record.riskLevel,
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase())

      const matchesFilter =
        filter === 'all' ||
        record.riskLevel.toLowerCase() === filter

      return matchesSearch && matchesFilter
    })
  }, [records, search, filter])

  const totalRecords = records.length

  const highRisk = records.filter((record) =>
    ['high', 'critical'].includes(
      record.riskLevel.toLowerCase()
    )
  ).length

  const mediumRisk = records.filter(
    (record) => record.riskLevel.toLowerCase() === 'medium'
  ).length

  const lowRisk = records.filter(
    (record) => record.riskLevel.toLowerCase() === 'low'
  ).length

  const reviewRequired = records.filter(
    (record) => record.humanReview
  ).length

  const averageRisk = totalRecords
    ? Math.round(
        records.reduce(
          (sum, record) => sum + record.riskScore,
          0
        ) / totalRecords
      )
    : 0

  const StatCard = ({ title, value, icon: Icon, color, subtitle }) => (
    <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{title}</p>
          <h3 className="text-2xl font-bold text-gray-900 mt-2">
            {value}
          </h3>
          <p className="text-xs text-gray-400 mt-1">{subtitle}</p>
        </div>

        <div className={`p-3 rounded-lg ${color}`}>
          <Icon size={22} />
        </div>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Risk Assessment
          </h1>

          <p className="text-sm text-gray-500 mt-1">
            Monitor invoice financial risk and AI-powered risk assessments.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle size={20} />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Assessed Records"
          value={totalRecords}
          icon={FileText}
          color="bg-blue-50 text-blue-600"
          subtitle="Saved risk assessments"
        />

        <StatCard
          title="High / Critical Risk"
          value={highRisk}
          icon={ShieldAlert}
          color="bg-red-50 text-red-600"
          subtitle="Require close attention"
        />

        <StatCard
          title="Average Risk Score"
          value={`${averageRisk}/100`}
          icon={TrendingUp}
          color="bg-orange-50 text-orange-600"
          subtitle="Across assessed records"
        />

        <StatCard
          title="Human Review Required"
          value={reviewRequired}
          icon={AlertTriangle}
          color="bg-yellow-50 text-yellow-600"
          subtitle="Flagged for human review"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-green-600">
            <CheckCircle size={19} />
            <span className="font-medium">Low Risk</span>
          </div>
          <p className="text-2xl font-bold mt-2">{lowRisk}</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-yellow-600">
            <Activity size={19} />
            <span className="font-medium">Medium Risk</span>
          </div>
          <p className="text-2xl font-bold mt-2">{mediumRisk}</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-red-600">
            <ShieldAlert size={19} />
            <span className="font-medium">High / Critical</span>
          </div>
          <p className="text-2xl font-bold mt-2">{highRisk}</p>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl shadow-sm">
        <div className="p-5 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            Risk Assessment Records
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            Risk information retrieved from autonomous agent executions.
          </p>
        </div>

        <div className="p-5 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search invoice, agent or risk level..."
              className="w-full border border-gray-300 rounded-lg pl-10 pr-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="border border-gray-300 rounded-lg px-4 py-2.5 bg-white outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Risk Levels</option>
            <option value="low">Low Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="high">High Risk</option>
            <option value="critical">Critical Risk</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-5 py-4 font-semibold">Invoice ID</th>
                <th className="px-5 py-4 font-semibold">Risk Score</th>
                <th className="px-5 py-4 font-semibold">Risk Level</th>
                <th className="px-5 py-4 font-semibold">AI Assessment</th>
                <th className="px-5 py-4 font-semibold">Human Review</th>
                <th className="px-5 py-4 font-semibold">Date</th>
                <th className="px-5 py-4 font-semibold">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-10 text-gray-500">
                    Loading risk assessment records...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-10">
                    <ShieldAlert size={30} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-gray-500 font-medium">
                      No risk assessment records found.
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      Process an invoice through the autonomous agent to generate risk records.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => (
                  <tr key={record.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4 font-medium text-gray-900">
                      #{record.invoice_id ?? 'N/A'}
                    </td>

                    <td className="px-5 py-4">
                      <span className={`font-bold ${getRiskColor(record.riskLevel)}`}>
                        {record.riskScore}/100
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${getRiskStyle(record.riskLevel)}`}>
                        {record.riskLevel}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      {record.aiStatus === 'completed' ? (
                        <span className="text-green-600 flex items-center gap-1.5">
                          <BrainCircuit size={16} />
                          Completed
                        </span>
                      ) : (
                        <span className="text-gray-500">
                          {record.aiStatus === 'failed' ? 'Unavailable' : 'Not available'}
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      {record.humanReview ? (
                        <span className="text-orange-600 flex items-center gap-1.5">
                          <AlertTriangle size={16} />
                          Required
                        </span>
                      ) : (
                        <span className="text-green-600 flex items-center gap-1.5">
                          <CheckCircle size={16} />
                          Not flagged
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-gray-500 whitespace-nowrap">
                      {formatDate(record.created_at)}
                    </td>

                    <td className="px-5 py-4">
                      <button
                        onClick={() => setSelectedRecord(record)}
                        className="flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-medium"
                      >
                        <Eye size={16} />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-4 border-t border-gray-100 text-xs text-gray-500">
          Showing {filteredRecords.length} of {totalRecords} risk assessment records.
        </div>
      </div>

      {selectedRecord && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  Risk Assessment Details
                </h2>
                <p className="text-sm text-gray-500">
                  Invoice #{selectedRecord.invoice_id ?? 'N/A'}
                </p>
              </div>

              <button
                onClick={() => setSelectedRecord(null)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-500">Deterministic Risk Score</p>
                  <p className={`text-3xl font-bold mt-2 ${getRiskColor(selectedRecord.riskLevel)}`}>
                    {selectedRecord.riskScore}/100
                  </p>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-500">Risk Level</p>
                  <span className={`inline-block mt-3 px-3 py-1 rounded-full text-sm font-semibold capitalize ${getRiskStyle(selectedRecord.riskLevel)}`}>
                    {selectedRecord.riskLevel}
                  </span>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900 mb-3">
                  Deterministic Risk Factors
                </h3>

                {selectedRecord.riskFactors.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    No risk factors were recorded.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedRecord.riskFactors.map((factor, index) => (
                      <div key={index} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-medium text-gray-900">
                            {factor.factor || 'Risk factor'}
                          </p>
                          <span className={`px-2 py-1 rounded-full text-xs capitalize ${getRiskStyle(factor.severity)}`}>
                            {factor.severity || 'Unknown'}
                          </span>
                        </div>

                        <p className="text-sm text-gray-600 mt-2">
                          {factor.description || 'No description available.'}
                        </p>

                        <p className="text-xs text-gray-500 mt-2">
                          Score contribution: {factor.score ?? 'N/A'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-blue-100 bg-blue-50 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <BrainCircuit size={20} className="text-blue-600" />
                  <h3 className="font-semibold text-gray-900">
                    Cohere AI Risk Assessment
                  </h3>
                </div>

                {selectedRecord.aiStatus === 'completed' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-3">
                      <span className="text-sm">
                        AI score: <strong>{selectedRecord.aiRisk.risk_score}/100</strong>
                      </span>

                      <span className={`px-2 py-1 rounded-full text-xs font-semibold capitalize ${getRiskStyle(selectedRecord.aiRisk.risk_level)}`}>
                        {selectedRecord.aiRisk.risk_level}
                      </span>
                    </div>

                    <p className="text-sm text-gray-700">
                      {selectedRecord.explanation || 'No AI explanation provided.'}
                    </p>

                    {Array.isArray(selectedRecord.aiRisk.risk_factors) &&
                      selectedRecord.aiRisk.risk_factors.length > 0 && (
                        <div>
                          <p className="text-sm font-semibold text-gray-800 mb-2">
                            AI identified factors
                          </p>

                          <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
                            {selectedRecord.aiRisk.risk_factors.map((factor, index) => (
                              <li key={index}>{factor}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                    <p className="text-sm text-gray-700">
                      Human review: <strong>
                        {selectedRecord.aiRisk.human_review_required
                          ? 'Recommended'
                          : 'Not flagged by AI'}
                      </strong>
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-gray-600">
                    AI assessment is unavailable for this record.
                    {selectedRecord.aiError
                      ? ` Reason: ${selectedRecord.aiError}`
                      : ''}
                  </p>
                )}
              </div>

              {selectedRecord.humanReview && (
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 text-orange-700 font-semibold">
                    <AlertTriangle size={19} />
                    Human review required
                  </div>

                  <p className="text-sm text-orange-700 mt-2">
                    This record has been flagged for human review.
                    Review the available evidence before making financial decisions.
                  </p>
                </div>
              )}

              <div className="text-xs text-gray-500 flex items-center gap-2">
                <Clock size={14} />
                Recorded: {formatDate(selectedRecord.created_at)}
              </div>

              <p className="text-xs text-gray-500 border-t border-gray-200 pt-4">
                Risk assessments are advisory. AI findings do not prove fraud,
                authorize payments, or automatically change financial records.
                Human review remains necessary for sensitive financial decisions.
              </p>
            </div>

            <div className="p-5 border-t border-gray-200 flex justify-end">
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-5 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200"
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
