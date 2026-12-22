
import { useCallback, useEffect, useState } from 'react'
import {
  RefreshCw,
  ShieldAlert,
  Search,
  AlertTriangle,
  CheckCircle,
  X,
  Eye,
  BrainCircuit,
} from 'lucide-react'
import api from '../services/api'
import { subscribeFinancialChanges } from '../services/financialSync'

function getRiskStyle(level) {
  switch (String(level || '').toLowerCase()) {
    case 'critical':
      return 'bg-red-100 text-red-700'
    case 'high':
      return 'bg-orange-100 text-orange-700'
    case 'medium':
      return 'bg-yellow-100 text-yellow-700'
    default:
      return 'bg-green-100 text-green-700'
  }
}

function getAnalysis(document) {
  const result = document?.ai_fraud_analysis
  return result?.ai_fraud_analysis || result || {}
}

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
]

export default function FraudDetection() {
  const [documents, setDocuments] = useState([])
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [selectedDocument, setSelectedDocument] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const [documentsResponse, invoicesResponse] = await Promise.all([
        api.get('/documents/'),
        api.get('/invoices/'),
      ])

      const loadedDocuments = Array.isArray(documentsResponse.data)
        ? documentsResponse.data
        : []

      const loadedInvoices = Array.isArray(invoicesResponse.data)
        ? invoicesResponse.data
        : []

      setDocuments(loadedDocuments)
      setInvoices(loadedInvoices)

      setSelectedDocument((current) => {
        if (!current) return null

        return (
          loadedDocuments.find((item) => item.id === current.id) || null
        )
      })
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Could not load fraud detection records. Check your connection and login.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial loading and automatic synchronization.
  useEffect(() => {
    loadData()

    const unsubscribe = subscribeFinancialChanges((event) => {
      const affectedModules = event.modules || event.affectedModules || []

      const shouldRefresh = affectedModules.some((module) =>
        RELEVANT_MODULES.includes(module)
      )

      if (shouldRefresh) {
        loadData()
      }
    })

    return unsubscribe
  }, [loadData])

  const invoiceName = (invoiceId) => {
    const invoice = invoices.find((item) => item.id === invoiceId)
    return invoice?.invoice_number || `Invoice #${invoiceId || 'N/A'}`
  }

  const records = documents.map((document) => ({
    ...document,
    analysis: getAnalysis(document.extracted_data),
  }))

  const analyzedRecords = records.filter(
    (document) =>
      document.extracted_data?.ai_fraud_analysis ||
      document.extracted_data?.ai_fraud_analysis?.ai_fraud_analysis
  )

  const filteredRecords = analyzedRecords.filter((document) => {
    const query = search.toLowerCase()

    return (
      document.original_filename?.toLowerCase().includes(query) ||
      document.filename?.toLowerCase().includes(query) ||
      invoiceName(document.invoice_id).toLowerCase().includes(query)
    )
  })

  const highRiskCount = analyzedRecords.filter((document) =>
    ['high', 'critical'].includes(
      String(document.analysis.risk_level || '').toLowerCase()
    )
  ).length

  const suspectedCount = analyzedRecords.filter(
    (document) => document.analysis.fraud_suspected === true
  ).length

  const reviewCount = analyzedRecords.filter(
    (document) => document.analysis.human_review_required === true
  ).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-red-600" />
            <h1 className="text-2xl font-bold text-slate-800">
              AI Fraud Detection
            </h1>
          </div>

          <p className="mt-1 text-sm text-slate-500">
            Review AI-generated fraud indicators from processed invoice documents.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Analysed documents</p>
          <p className="mt-2 text-2xl font-bold text-slate-800">
            {analyzedRecords.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Suspected fraud</p>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {suspectedCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">High / critical risk</p>
          <p className="mt-2 text-2xl font-bold text-orange-600">
            {highRiskCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Human review required</p>
          <p className="mt-2 text-2xl font-bold text-blue-600">
            {reviewCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-800">
              Fraud analysis records
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Analysis results produced during invoice document processing.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search documents or invoices..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Loading fraud analysis records...
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-medium text-slate-700">
              No fraud analysis records found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Upload and process an invoice under AI Invoice Understanding to generate fraud analysis.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4">Document</th>
                  <th className="px-5 py-4">Invoice</th>
                  <th className="px-5 py-4">Risk level</th>
                  <th className="px-5 py-4">Risk score</th>
                  <th className="px-5 py-4">Fraud suspected</th>
                  <th className="px-5 py-4">Review</th>
                  <th className="px-5 py-4">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((document) => (
                  <tr key={document.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 font-medium text-slate-800">
                      {document.original_filename || document.filename}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {invoiceName(document.invoice_id)}
                    </td>

                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${getRiskStyle(document.analysis.risk_level)}`}>
                        {document.analysis.risk_level || 'Low'}
                      </span>
                    </td>

                    <td className="px-5 py-4 font-semibold text-slate-700">
                      {document.analysis.risk_score ?? 'N/A'}/100
                    </td>

                    <td className="px-5 py-4">
                      {document.analysis.fraud_suspected ? (
                        <span className="flex items-center gap-1 text-red-600">
                          <AlertTriangle className="h-4 w-4" />
                          Yes
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-green-600">
                          <CheckCircle className="h-4 w-4" />
                          No
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {document.analysis.human_review_required
                        ? 'Required'
                        : 'Not required'}
                    </td>

                    <td className="px-5 py-4">
                      <button
                        onClick={() => setSelectedDocument(document)}
                        className="flex items-center gap-1 font-medium text-blue-600 hover:text-blue-800"
                      >
                        <Eye className="h-4 w-4" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <BrainCircuit className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />

        <div>
          <p className="text-sm font-semibold text-amber-800">
            AI-assisted fraud assessment
          </p>
          <p className="mt-1 text-sm text-amber-700">
            AI findings are indicators for investigation, not proof of fraud.
            Review supporting evidence before making financial decisions.
            No automated financial action is taken.
          </p>
        </div>
      </div>

      {selectedDocument && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="font-semibold text-slate-800">
                  Fraud analysis details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedDocument.original_filename ||
                    selectedDocument.filename}
                </p>
              </div>

              <button
                onClick={() => setSelectedDocument(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Risk level</p>
                  <span className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-semibold capitalize ${getRiskStyle(selectedDocument.analysis.risk_level)}`}>
                    {selectedDocument.analysis.risk_level || 'Low'}
                  </span>
                </div>

                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Risk score</p>
                  <p className="mt-2 text-2xl font-bold text-slate-800">
                    {selectedDocument.analysis.risk_score ?? 'N/A'}/100
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Explanation
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {selectedDocument.analysis.explanation ||
                    'No explanation provided.'}
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Suspicious indicators
                </h3>

                {selectedDocument.analysis.suspicious_indicators?.length ? (
                  <ul className="mt-2 space-y-2">
                    {selectedDocument.analysis.suspicious_indicators.map(
                      (indicator, index) => (
                        <li
                          key={index}
                          className="flex gap-2 text-sm text-slate-600"
                        >
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                          {indicator}
                        </li>
                      )
                    )}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    No suspicious indicators were reported.
                  </p>
                )}
              </div>

              <div className="rounded-lg bg-blue-50 p-4 text-sm text-blue-800">
                Human review:{' '}
                {selectedDocument.analysis.human_review_required
                  ? 'Required'
                  : 'Not required'}
                <br />
                Automated action taken: No
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
