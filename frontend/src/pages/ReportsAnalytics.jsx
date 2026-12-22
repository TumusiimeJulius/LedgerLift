
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  TrendingUp,
  FileText,
  CreditCard,
  AlertTriangle,
  RefreshCw,
  Download,
  Wallet,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import api from '../services/api'
import { subscribeFinancialChanges } from '../services/financialSync'

const COLORS = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#8b5cf6']

const RELEVANT_MODULES = [
  'invoices',
  'suppliers',
  'purchaseOrders',
  'goodsReceipts',
  'payments',
  'reconciliation',
  'discrepancies',
  'approvals',
  'documents',
  'fraudDetection',
  'riskAssessment',
  'aiInvestigation',
  'aiAnomalyDetection',
  'aiInvoiceUnderstanding',
  'financialAssistant',
]

function formatAmount(value) {
  return new Intl.NumberFormat('en-UG', {
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

function ReportsAnalytics() {
  const [invoices, setInvoices] = useState([])
  const [payments, setPayments] = useState([])
  const [discrepancies, setDiscrepancies] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('all')

  const loadReports = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const [invoiceResponse, paymentResponse, discrepancyResponse] =
        await Promise.all([
          api.get('/invoices'),
          api.get('/payments'),
          api.get('/discrepancies'),
        ])

      const invoiceData = invoiceResponse.data
      const paymentData = paymentResponse.data
      const discrepancyData = discrepancyResponse.data

      setInvoices(
        Array.isArray(invoiceData)
          ? invoiceData
          : invoiceData?.invoices || []
      )

      setPayments(
        Array.isArray(paymentData)
          ? paymentData
          : paymentData?.payments || []
      )

      setDiscrepancies(
        Array.isArray(discrepancyData)
          ? discrepancyData
          : discrepancyData?.discrepancies || []
      )
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to load reports. Check that the required backend endpoints are available.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadReports()

    const unsubscribe = subscribeFinancialChanges((event) => {
      const affectedModules = event.modules || event.affectedModules || []

      if (
        affectedModules.some((module) =>
          RELEVANT_MODULES.includes(module)
        )
      ) {
        loadReports()
      }
    })

    return unsubscribe
  }, [loadReports])

  const filteredInvoices = useMemo(() => {
    if (period === 'all') return invoices

    const days = Number(period)
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)

    return invoices.filter((invoice) => {
      const date = new Date(
        invoice.created_at || invoice.invoice_date || invoice.createdAt
      )

      return !Number.isNaN(date.getTime()) && date >= cutoff
    })
  }, [invoices, period])

  const filteredPayments = useMemo(() => {
    if (period === 'all') return payments

    const days = Number(period)
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)

    return payments.filter((payment) => {
      const date = new Date(
        payment.payment_date || payment.created_at || payment.createdAt
      )

      return !Number.isNaN(date.getTime()) && date >= cutoff
    })
  }, [payments, period])

  const totalInvoices = filteredInvoices.length

  const totalInvoiceValue = filteredInvoices.reduce(
    (sum, invoice) =>
      sum + Number(invoice.total_amount || invoice.amount || 0),
    0
  )

  const completedPayments = filteredPayments.filter(
    (payment) =>
      String(
        payment.payment_status || payment.status || ''
      ).toLowerCase() === 'completed'
  )

  const totalPaid = completedPayments.reduce(
    (sum, payment) =>
      sum + Number(payment.amount || payment.payment_amount || 0),
    0
  )

  const openDiscrepancies = discrepancies.filter(
    (item) =>
      !['resolved', 'closed'].includes(
        String(item.status || '').toLowerCase()
      )
  )

  const invoiceStatusData = useMemo(() => {
    const counts = {}

    filteredInvoices.forEach((invoice) => {
      const status = invoice.status || 'Unknown'
      counts[status] = (counts[status] || 0) + 1
    })

    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
    }))
  }, [filteredInvoices])

  const monthlyData = useMemo(() => {
    const months = {}

    filteredInvoices.forEach((invoice) => {
      const date = new Date(
        invoice.created_at || invoice.invoice_date || invoice.createdAt
      )

      if (Number.isNaN(date.getTime())) return

      const monthKey = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, '0')}`

      const month = date.toLocaleString('en', {
        month: 'short',
        year: 'numeric',
      })

      if (!months[monthKey]) {
        months[monthKey] = { month, invoices: 0, value: 0 }
      }

      months[monthKey].invoices += 1
      months[monthKey].value += Number(
        invoice.total_amount || invoice.amount || 0
      )
    })

    return Object.entries(months)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([, data]) => data)
  }, [filteredInvoices])

  const exportCSV = () => {
    const rows = [
      ['Report', 'Value'],
      ['Total Invoices', totalInvoices],
      ['Total Invoice Value', totalInvoiceValue],
      ['Completed Payments', completedPayments.length],
      ['Total Paid', totalPaid],
      ['Open Discrepancies', openDiscrepancies.length],
    ]

    const csv = rows
      .map((row) =>
        row
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\n')

    const blob = new Blob([csv], {
      type: 'text/csv;charset=utf-8;',
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'ledgerlift-reports.csv'
    link.click()

    URL.revokeObjectURL(url)
  }

  const statCards = [
    {
      title: 'Total Invoices',
      value: formatAmount(totalInvoices),
      icon: FileText,
      color: 'blue',
    },
    {
      title: 'Invoice Value',
      value: `UGX ${formatAmount(totalInvoiceValue)}`,
      icon: Wallet,
      color: 'purple',
    },
    {
      title: 'Completed Payments',
      value: formatAmount(completedPayments.length),
      icon: CreditCard,
      color: 'green',
    },
    {
      title: 'Open Discrepancies',
      value: formatAmount(openDiscrepancies.length),
      icon: AlertTriangle,
      color: 'orange',
    },
  ]

  const colorClasses = {
    blue: 'bg-blue-50 text-blue-600',
    purple: 'bg-purple-50 text-purple-600',
    green: 'bg-green-50 text-green-600',
    orange: 'bg-orange-50 text-orange-600',
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Reports & Analytics
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Monitor invoice activity, payments and financial operations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All time</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>

          <button
            onClick={loadReports}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={exportCSV}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border bg-white p-12 text-gray-500">
          <RefreshCw className="mr-2 animate-spin" size={18} />
          Loading reports...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((stat) => {
              const Icon = stat.icon

              return (
                <div
                  key={stat.title}
                  className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-500">{stat.title}</p>
                      <h2 className="mt-2 text-xl font-bold text-gray-900">
                        {stat.value}
                      </h2>
                    </div>

                    <div className={`rounded-lg p-3 ${colorClasses[stat.color]}`}>
                      <Icon size={22} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-center gap-2">
                <TrendingUp className="text-blue-600" size={20} />
                <h2 className="font-semibold text-gray-900">
                  Invoice Activity
                </h2>
              </div>

              {monthlyData.length === 0 ? (
                <p className="py-12 text-center text-sm text-gray-500">
                  No invoice activity available for this period.
                </p>
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="invoices"
                        name="Invoices"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-center gap-2">
                <BarChart3 className="text-purple-600" size={20} />
                <h2 className="font-semibold text-gray-900">
                  Invoice Status Distribution
                </h2>
              </div>

              {invoiceStatusData.length === 0 ? (
                <p className="py-12 text-center text-sm text-gray-500">
                  No invoice status data available.
                </p>
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={invoiceStatusData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={95}
                        label
                      >
                        {invoiceStatusData.map((entry, index) => (
                          <Cell
                            key={entry.name}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="mb-5 flex items-center gap-2">
              <Wallet className="text-green-600" size={20} />
              <h2 className="font-semibold text-gray-900">
                Financial Summary
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">
                  Total completed payments
                </p>
                <p className="mt-2 text-xl font-bold text-gray-900">
                  UGX {formatAmount(totalPaid)}
                </p>
              </div>

              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">
                  Completed payment transactions
                </p>
                <p className="mt-2 text-xl font-bold text-gray-900">
                  {formatAmount(completedPayments.length)}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold text-gray-900">
              Monthly Invoice Values
            </h2>

            {monthlyData.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">
                No monthly invoice values available.
              </p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip
                      formatter={(value) => `UGX ${formatAmount(value)}`}
                    />
                    <Legend />
                    <Bar
                      dataKey="value"
                      name="Invoice Value (UGX)"
                      fill="#16a34a"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default ReportsAnalytics
