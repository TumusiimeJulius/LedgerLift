import { useEffect, useState } from 'react'
import {
  BrainCircuit,
  Send,
  RefreshCw,
  User,
  Bot,
  AlertCircle,
  Sparkles,
  Trash2,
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

const suggestions = [
  'Give me a summary of outstanding invoices.',
  'How much have we paid in completed payments?',
  'Identify possible overpayments.',
  'Summarise our current financial position.',
  'What financial discrepancies require attention?',
]

function formatResponse(data) {
  if (typeof data === 'string') return data

  if (!data || typeof data !== 'object') {
    return 'The assistant returned an empty response.'
  }

  // Extract the actual Cohere-generated analysis.
  const analysis = data.ai_result?.financial_analysis

  if (analysis) {
    const sections = []

    if (analysis.response) {
      sections.push(analysis.response)
    }

    if (analysis.financial_insights?.length) {
      sections.push(
        'FINANCIAL INSIGHTS\n' +
        analysis.financial_insights.map(item => `• ${item}`).join('\n')
      )
    }

    if (analysis.identified_risks?.length) {
      sections.push(
        'IDENTIFIED RISKS\n' +
        analysis.identified_risks.map(item => `• ${item}`).join('\n')
      )
    }

    if (analysis.recommendations?.length) {
      sections.push(
        'RECOMMENDATIONS\n' +
        analysis.recommendations.map(item => `• ${item}`).join('\n')
      )
    }

    sections.push(
      `Human review required: ${
        analysis.human_review_required ? 'Yes' : 'No'
      }`
    )

    return sections.join('\n\n')
  }

  // Handle alternative response formats.
  const answer =
    data.answer ||
    data.response ||
    data.message ||
    data.result ||
    data.analysis

  if (typeof answer === 'string') return answer

  if (answer && typeof answer === 'object') {
    return JSON.stringify(answer, null, 2)
  }

  return 'The assistant returned no financial analysis.'
}

function formatError(error) {
  const detail = error.response?.data?.detail

  if (typeof detail === 'string') return detail

  if (detail && typeof detail === 'object') {
    return detail.message || detail.error || JSON.stringify(detail)
  }

  return (
    error.response?.data?.message ||
    error.message ||
    'Unable to connect to the Financial Assistant.'
  )
}

export default function FinancialAssistant() {
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Hello! I am LedgerLift Financial Assistant. Ask me about invoices, payments, outstanding balances, overpayments, and financial discrepancies.',
    },
  ])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [recordsUpdated, setRecordsUpdated] = useState(false)

  useEffect(() => {
    const unsubscribe = subscribeFinancialChanges((event) => {
      const affectedModules = event.affectedModules || event.modules || []

      const relevantUpdate = affectedModules.some((module) =>
        RELEVANT_MODULES.includes(module)
      )

      if (relevantUpdate) {
        setRecordsUpdated(true)
      }
    })

    return unsubscribe
  }, [])

  const askAssistant = async (customQuestion) => {
    const prompt = (customQuestion || question).trim()

    if (!prompt || loading) return

    setError('')
    setQuestion('')
    setRecordsUpdated(false)

    setMessages((previous) => [
      ...previous,
      { role: 'user', content: prompt },
    ])

    setLoading(true)

    try {
      const response = await api.post('/financial-assistant/ask', {
        question: prompt,
      })

      const answer = formatResponse(response.data)

      setMessages((previous) => [
        ...previous,
        {
          role: 'assistant',
          content: answer,
        },
      ])
    } catch (err) {
      setError(formatError(err))
    } finally {
      setLoading(false)
    }
  }

  const clearConversation = () => {
    if (loading) return

    setMessages([
      {
        role: 'assistant',
        content:
          'Conversation cleared. What financial information would you like to understand?',
      },
    ])

    setError('')
    setQuestion('')
    setRecordsUpdated(false)
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    askAssistant()
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <BrainCircuit size={27} />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Financial Assistant
            </h1>

            <p className="text-sm text-slate-500">
              AI-powered financial analysis and assistance
            </p>

            {recordsUpdated && (
              <p className="mt-1 text-xs font-medium text-green-700">
                Financial records have changed. Ask a new question to analyse
                the latest available records.
              </p>
            )}
          </div>
        </div>

        <button
          onClick={clearConversation}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <Trash2 size={16} />
          Clear conversation
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">

        {/* Chat */}
        <div className="space-y-5 lg:col-span-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Bot size={20} />
                </div>

                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    LedgerLift AI
                  </h2>

                  <p className="text-xs text-green-600">
                    Financial Assistant
                  </p>
                </div>
              </div>

              <Sparkles size={20} className="text-blue-500" />
            </div>

            <div className="h-[480px] space-y-5 overflow-y-auto bg-slate-50 p-5">

              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`flex gap-3 ${
                    message.role === 'user'
                      ? 'justify-end'
                      : 'justify-start'
                  }`}
                >
                  {message.role === 'assistant' && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                      <Bot size={19} />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-2 text-xs font-semibold opacity-70">
                      {message.role === 'user' ? (
                        <>
                          <User size={13} />
                          You
                        </>
                      ) : (
                        <>
                          <Bot size={13} />
                          Financial Assistant
                        </>
                      )}
                    </div>

                    <p className="whitespace-pre-wrap break-words text-sm leading-6">
                      {message.content}
                    </p>
                  </div>

                  {message.role === 'user' && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600">
                      <User size={19} />
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <Bot size={19} />
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
                    <span className="flex items-center gap-2">
                      <RefreshCw size={15} className="animate-spin" />
                      Analysing financial information...
                    </span>
                  </div>
                </div>
              )}

            </div>

            {error && (
              <div className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <p className="break-words">{error}</p>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-3 border-t border-slate-200 bg-white p-4"
            >
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    handleSubmit(event)
                  }
                }}
                placeholder="Ask a question about your financial records..."
                rows={2}
                className="min-h-[48px] flex-1 resize-none rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

              <button
                type="submit"
                disabled={!question.trim() || loading}
                className="flex h-12 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send size={17} />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>

          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-5">

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-bold text-slate-900">
              Suggested Questions
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Select a question to analyse your financial records.
            </p>

            <div className="mt-4 space-y-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => askAssistant(suggestion)}
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-200 p-3 text-left text-sm text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
            <div className="flex items-center gap-2 text-blue-700">
              <BrainCircuit size={20} />
              <h3 className="font-bold">AI Capabilities</h3>
            </div>

            <ul className="mt-4 space-y-3 text-sm text-blue-900">
              <li>• Invoice and payment analysis</li>
              <li>• Outstanding balance summaries</li>
              <li>• Overpayment identification</li>
              <li>• Financial discrepancy analysis</li>
              <li>• Evidence-based recommendations</li>
            </ul>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-2">
              <AlertCircle
                size={19}
                className="mt-0.5 shrink-0 text-amber-700"
              />

              <p className="text-xs leading-5 text-amber-900">
                AI responses are advisory and depend on available backend
                records. Verify important financial findings before making
                financial decisions. The assistant does not approve or execute
                payments.
              </p>
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}