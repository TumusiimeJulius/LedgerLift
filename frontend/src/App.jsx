
import { useEffect, useState, useCallback } from 'react'
import Auth from './Auth'
import Invoices from './pages/Invoices'
import Suppliers from './pages/Suppliers'
import PurchaseOrders from './pages/PurchaseOrders'
import GoodsReceipts from './pages/GoodsReceipts'
import Reconciliation from './pages/Reconciliation'
import Payments from './pages/Payments'
import AIInvoiceUnderstanding from './pages/AIInvoiceUnderstanding'
import FraudDetection from './pages/FraudDetection'
import RiskAssessment from './pages/RiskAssessment'
import AIInvestigation from './pages/AIInvestigation'
import AIAnomalyDetection from './pages/AIAnomalyDetection'
import FinancialAssistant from './pages/FinancialAssistant'
import Discrepancies from './pages/Discrepancies'
import Approvals from './pages/Approvals'
import Notifications from './pages/Notifications'
import ReportsAnalytics from './pages/ReportsAnalytics'
import Settings from './pages/Settings'
import { getDashboardData } from './services/dashboard'
import { subscribeAllFinancialUpdates } from './services/financialSync'

import {
  LayoutDashboard,
  FileText,
  Users,
  ShoppingCart,
  Package,
  GitCompareArrows,
  AlertTriangle,
  CheckCircle,
  CreditCard,
  BrainCircuit,
  BarChart3,
  Settings as SettingsIcon,
  Bell,
  Search,
  Menu,
  X,
  ShieldCheck,
  LogOut,
  ChevronDown,
  Wallet,
  TrendingUp,
  Activity,
  RefreshCw,
} from 'lucide-react'

const navigation = [
  {
    title: 'MAIN',
    items: [{ name: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'FINANCIAL OPERATIONS',
    items: [
      { name: 'Invoices', icon: FileText },
      { name: 'Suppliers', icon: Users },
      { name: 'Purchase Orders', icon: ShoppingCart },
      { name: 'Goods Receipts', icon: Package },
      { name: 'Reconciliation', icon: GitCompareArrows },
      { name: 'Payments', icon: CreditCard },
    ],
  },
  {
    title: 'INTELLIGENCE',
    items: [
      { name: 'AI Invoice Understanding', icon: BrainCircuit },
      { name: 'Fraud Detection', icon: ShieldCheck },
      { name: 'Risk Assessment', icon: AlertTriangle },
      { name: 'AI Investigation', icon: Search },
      { name: 'AI Anomaly Detection', icon: Activity },
      { name: 'Financial Assistant', icon: BrainCircuit },
    ],
  },
  {
    title: 'WORKFLOW',
    items: [
      { name: 'Discrepancies', icon: AlertTriangle },
      { name: 'Approvals', icon: CheckCircle },
      { name: 'Notifications', icon: Bell },
    ],
  },
  {
    title: 'MANAGEMENT',
    items: [
      { name: 'Reports & Analytics', icon: BarChart3 },
      { name: 'Settings', icon: SettingsIcon },
    ],
  },
]

const formatAmount = (amount) =>
  new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(Number(amount || 0))

const groupAmountsByCurrency = (records, amountField) =>
  records.reduce((totals, record) => {
    const currency = record.currency || 'Unknown'
    totals[currency] =
      (totals[currency] || 0) + Number(record[amountField] || 0)
    return totals
  }, {})

const formatCurrencyGroups = (totals) => {
  const entries = Object.entries(totals)

  if (!entries.length) return '0'

  return entries
    .map(([currency, amount]) => `${currency} ${formatAmount(amount)}`)
    .join(' | ')
}

const calculateOutstanding = (invoices, payments) => {
  const completedPayments = payments.filter(
    (payment) => payment.payment_status === 'Completed'
  )

  const outstandingByCurrency = {}

  invoices.forEach((invoice) => {
    const invoiceTotal = Number(invoice.total_amount || 0)

    const paidAmount = completedPayments
      .filter(
        (payment) =>
          Number(payment.invoice_id) === Number(invoice.id) &&
          payment.currency === invoice.currency
      )
      .reduce((total, payment) => total + Number(payment.amount || 0), 0)

    const outstanding = Math.max(invoiceTotal - paidAmount, 0)
    const currency = invoice.currency || 'Unknown'

    outstandingByCurrency[currency] =
      (outstandingByCurrency[currency] || 0) + outstanding
  })

  return outstandingByCurrency
}

const getRecentOperations = (data) => {
  const operations = [
    ...(data.invoices || []).map((item) => ({
      id: `invoice-${item.id}`,
      operation: 'Invoice processing',
      description: item.invoice_number || `Invoice #${item.id}`,
      status: item.status || 'Recorded',
      date: item.created_at,
    })),
    ...(data.payments || []).map((item) => ({
      id: `payment-${item.id}`,
      operation: 'Payment monitoring',
      description: item.payment_reference || `Payment #${item.id}`,
      status: item.payment_status || 'Recorded',
      date: item.created_at || item.processed_at,
    })),
    ...(data.discrepancies || []).map((item) => ({
      id: `discrepancy-${item.id}`,
      operation: 'Discrepancy monitoring',
      description: item.discrepancy_type || `Discrepancy #${item.id}`,
      status: item.status || 'Open',
      date: item.created_at,
    })),
  ]

  return operations
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
    .slice(0, 5)
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    Boolean(localStorage.getItem('access_token'))
  )

  const [activePage, setActivePage] = useState('Dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [dashboardData, setDashboardData] = useState(null)
  const [dashboardLoading, setDashboardLoading] = useState(false)
  const [dashboardError, setDashboardError] = useState('')

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true)
    setDashboardError('')

    try {
      const data = await getDashboardData()
      setDashboardData(data)
    } catch (error) {
      console.error('Dashboard loading error:', error)

      setDashboardError(
        error.response?.data?.detail ||
          'Unable to load dashboard information. Check your backend connection.'
      )
    } finally {
      setDashboardLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return

    if (activePage === 'Dashboard') {
      loadDashboard()
    }

    const unsubscribe = subscribeAllFinancialUpdates(() => {
      if (activePage === 'Dashboard') {
        loadDashboard()
      }
    })

    return unsubscribe
  }, [isAuthenticated, activePage, loadDashboard])

  const handleLogout = () => {
    localStorage.removeItem('access_token')
    setIsAuthenticated(false)
    setDashboardData(null)
    setActivePage('Dashboard')
  }

  if (!isAuthenticated) {
    return <Auth onAuthenticated={() => setIsAuthenticated(true)} />
  }

  const invoices = dashboardData?.invoices || []
  const payments = dashboardData?.payments || []
  const discrepancies = dashboardData?.discrepancies || []

  const completedPayments = payments.filter(
    (payment) => payment.payment_status === 'Completed'
  )

  const outstandingAmounts = calculateOutstanding(invoices, payments)

  const completedPaymentAmounts = groupAmountsByCurrency(
    completedPayments,
    'amount'
  )

  const openDiscrepancies = discrepancies.filter(
    (item) =>
      !['resolved', 'closed'].includes(
        String(item.status || '').toLowerCase()
      )
  )

  const stats = [
    {
      title: 'Total Invoices',
      value: invoices.length.toString(),
      description: 'Invoices recorded',
      icon: FileText,
      color: 'blue',
    },
    {
      title: 'Outstanding Amount',
      value: formatCurrencyGroups(outstandingAmounts),
      description: 'Unpaid invoice balance',
      icon: Wallet,
      color: 'orange',
    },
    {
      title: 'Completed Payments',
      value: formatCurrencyGroups(completedPaymentAmounts),
      description: 'Payments recorded',
      icon: CreditCard,
      color: 'green',
    },
    {
      title: 'Open Discrepancies',
      value: openDiscrepancies.length.toString(),
      description: 'Require attention',
      icon: AlertTriangle,
      color: 'red',
    },
  ]

  const colorStyles = {
    blue: 'bg-blue-50 text-blue-600',
    orange: 'bg-orange-50 text-orange-600',
    green: 'bg-green-50 text-green-600',
    red: 'bg-red-50 text-red-600',
  }

  const recentOperations = dashboardData
    ? getRecentOperations(dashboardData)
    : []

  const getStatusStyle = (status) => {
    const normalized = String(status || '').toLowerCase()

    if (['completed', 'approved', 'resolved', 'paid'].includes(normalized)) {
      return 'bg-green-50 text-green-700'
    }

    if (['failed', 'rejected', 'critical'].includes(normalized)) {
      return 'bg-red-50 text-red-700'
    }

    if (['pending', 'open', 'proposed'].includes(normalized)) {
      return 'bg-orange-50 text-orange-700'
    }

    return 'bg-blue-50 text-blue-700'
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {sidebarOpen && (
        <button
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-slate-950 text-white transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600">
              <Wallet size={23} />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-wide">LedgerLift</h1>
              <p className="text-xs text-slate-400">Intelligent Finance</p>
            </div>
          </div>

          <button
            className="lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={21} />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-4 py-6">
          {navigation.map((group) => (
            <div key={group.title}>
              <p className="mb-3 px-3 text-[10px] font-bold tracking-[0.18em] text-slate-500">
                {group.title}
              </p>

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const active = activePage === item.name

                  return (
                    <button
                      key={item.name}
                      onClick={() => {
                        setActivePage(item.name)
                        setSidebarOpen(false)
                      }}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
                        active
                          ? 'bg-blue-600 font-semibold text-white shadow-lg shadow-blue-950/30'
                          : 'text-slate-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon size={18} />
                      <span>{item.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold">
              A
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">Administrator</p>
              <p className="text-xs text-slate-400">System account</p>
            </div>

            <button
              onClick={handleLogout}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="min-h-screen lg:ml-72">
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-2 hover:bg-slate-100 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>

            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {activePage}
              </h2>
              <p className="hidden text-xs text-slate-500 sm:block">
                Finance management workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <button
              className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Notifications"
              onClick={() => {
                setActivePage('Notifications')
                setSidebarOpen(false)
              }}
            >
              <Bell size={20} />
              {dashboardData?.notifications?.some((item) => !item.is_read) && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500" />
              )}
            </button>

            <div className="hidden items-center gap-2 border-l border-slate-200 pl-4 sm:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
                A
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Administrator
                </p>
                <p className="text-xs text-slate-500">Admin</p>
              </div>

              <ChevronDown size={15} className="text-slate-400" />
            </div>
          </div>
        </header>

        <div className="p-5 sm:p-8">
          {activePage === 'Dashboard' ? (
            <>
              <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    Financial Overview
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Monitor your financial operations and activities.
                  </p>
                </div>

                <button
                  onClick={loadDashboard}
                  disabled={dashboardLoading}
                  className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    size={16}
                    className={dashboardLoading ? 'animate-spin' : ''}
                  />
                  Refresh data
                </button>
              </div>

              {dashboardError && (
                <div className="mb-6 flex flex-col justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-red-700">{dashboardError}</p>
                  <button
                    onClick={loadDashboard}
                    className="text-sm font-semibold text-red-700 underline"
                  >
                    Try again
                  </button>
                </div>
              )}

              {dashboardLoading && !dashboardData && (
                <div className="mb-8 rounded-xl border border-slate-200 bg-white p-8 text-center">
                  <RefreshCw
                    size={25}
                    className="mx-auto animate-spin text-blue-600"
                  />
                  <p className="mt-3 text-sm text-slate-500">
                    Loading financial information...
                  </p>
                </div>
              )}

              <div className="mb-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {stats.map((stat) => {
                  const Icon = stat.icon

                  return (
                    <div
                      key={stat.title}
                      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-slate-500">
                          {stat.title}
                        </p>

                        <div
                          className={`rounded-lg p-2.5 ${colorStyles[stat.color]}`}
                        >
                          <Icon size={20} />
                        </div>
                      </div>

                      <h3 className="mt-5 break-words text-2xl font-bold text-slate-900">
                        {dashboardLoading && !dashboardData ? '...' : stat.value}
                      </h3>

                      <p className="mt-1 text-xs text-slate-500">
                        {stat.description}
                      </p>
                    </div>
                  )
                })}
              </div>

              <div className="mb-8 grid gap-6 xl:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-2">
                  <div className="mb-6 flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        Financial Activity
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Your financial operations at a glance
                      </p>
                    </div>

                    <TrendingUp size={20} className="text-blue-600" />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-lg bg-blue-50 p-4">
                      <p className="text-xs text-blue-700">Reconciliations</p>
                      <p className="mt-2 text-2xl font-bold text-blue-900">
                        {dashboardData?.reconciliations?.length ?? 0}
                      </p>
                    </div>

                    <div className="rounded-lg bg-green-50 p-4">
                      <p className="text-xs text-green-700">Approvals</p>
                      <p className="mt-2 text-2xl font-bold text-green-900">
                        {dashboardData?.approvals?.length ?? 0}
                      </p>
                    </div>

                    <div className="rounded-lg bg-orange-50 p-4">
                      <p className="text-xs text-orange-700">Notifications</p>
                      <p className="mt-2 text-2xl font-bold text-orange-900">
                        {dashboardData?.notifications?.length ?? 0}
                      </p>
                    </div>
                  </div>

                  <p className="mt-5 text-xs text-slate-400">
                    Figures are retrieved from your LedgerLift backend.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="font-bold text-slate-900">AI Intelligence</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    AI-powered financial assistance
                  </p>

                  <div className="mt-6 rounded-xl bg-blue-50 p-4">
                    <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white">
                      <BrainCircuit size={22} />
                    </div>

                    <h4 className="font-semibold text-slate-900">
                      Financial Assistant
                    </h4>

                    <p className="mt-2 text-xs leading-5 text-slate-600">
                      Analyse financial information, identify risks and receive
                      evidence-based recommendations.
                    </p>

                    <button
                      onClick={() => setActivePage('Financial Assistant')}
                      className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Open AI Assistant
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      Recent Operations
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Latest financial activity from the backend
                    </p>
                  </div>

                  <Activity size={20} className="text-slate-400" />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[500px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs text-slate-500">
                        <th className="pb-3 font-medium">Operation</th>
                        <th className="pb-3 font-medium">Description</th>
                        <th className="pb-3 font-medium">Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {recentOperations.length > 0 ? (
                        recentOperations.map((operation) => (
                          <tr
                            key={operation.id}
                            className="border-b border-slate-100 last:border-0"
                          >
                            <td className="py-4 font-medium">
                              {operation.operation}
                            </td>

                            <td className="py-4 text-slate-500">
                              {operation.description}
                            </td>

                            <td className="py-4">
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(operation.status)}`}
                              >
                                {operation.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan="3"
                            className="py-8 text-center text-sm text-slate-400"
                          >
                            {dashboardLoading
                              ? 'Loading operations...'
                              : 'No recent operations found.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : activePage === 'Invoices' ? (
            <Invoices />
          ) : activePage === 'Suppliers' ? (
            <Suppliers />
          ) : activePage === 'Purchase Orders' ? (
            <PurchaseOrders />
          ) : activePage === 'Goods Receipts' ? (
            <GoodsReceipts />
          ) : activePage === 'Reconciliation' ? (
            <Reconciliation />
          ) : activePage === 'Payments' ? (
            <Payments />
          ) : activePage === 'AI Invoice Understanding' ? (
            <AIInvoiceUnderstanding />
          ) : activePage === 'Fraud Detection' ? (
            <FraudDetection />
          ) : activePage === 'Risk Assessment' ? (
            <RiskAssessment />
          ) : activePage === 'AI Investigation' ? (
            <AIInvestigation />
          ) : activePage === 'AI Anomaly Detection' ? (
            <AIAnomalyDetection />
          ) : activePage === 'Financial Assistant' ? (
            <FinancialAssistant />
          ) : activePage === 'Discrepancies' ? (
            <Discrepancies />
          ) : activePage === 'Approvals' ? (
            <Approvals />
          ) : activePage === 'Notifications' ? (
            <Notifications />
          ) : activePage === 'Reports & Analytics' ? (
            <ReportsAnalytics />
          ) : activePage === 'Settings' ? (
            <Settings />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <LayoutDashboard size={25} />
              </div>

              <h2 className="text-xl font-bold text-slate-900">
                {activePage}
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                This module is part of the LedgerLift workspace. Its interface
                and backend integration will be implemented in the next stages.
              </p>
            </div>
          )}

          <footer className="mt-8 border-t border-slate-200 py-5 text-center text-xs text-slate-400">
            LedgerLift © 2026. Intelligent Financial Management.
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
