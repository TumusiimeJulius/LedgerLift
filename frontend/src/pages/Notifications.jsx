
import { useCallback, useEffect, useState } from 'react'
import {
  Bell,
  Check,
  CheckCheck,
  RefreshCw,
  Search,
  AlertTriangle,
  Info,
  CheckCircle,
  XCircle,
  Clock,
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
  'approvals',
  'fraudDetection',
  'riskAssessment',
  'aiInvestigation',
  'aiAnomalyDetection',
  'aiInvoiceUnderstanding',
  'financialAssistant',
  'notifications',
]

function Notifications() {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')

  const loadNotifications = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/notifications')

      const data = Array.isArray(response.data)
        ? response.data
        : response.data?.notifications || []

      setNotifications(data)
    } catch (err) {
      console.error('Notifications loading error:', err)
      setError(
        err.response?.data?.detail ||
          'Unable to load notifications. Check your backend connection.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadNotifications()

    const unsubscribe = subscribeFinancialChanges((event) => {
      const affectedModules = event.modules || event.affectedModules || []

      if (
        affectedModules.some((module) =>
          RELEVANT_MODULES.includes(module)
        )
      ) {
        loadNotifications()
      }
    })

    return unsubscribe
  }, [loadNotifications])

  const markAsRead = async (notification) => {
    if (notification.is_read) return

    try {
      await api.patch(`/notifications/${notification.id}/read`)

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, is_read: true }
            : item
        )
      )
    } catch (err) {
      console.error('Mark notification as read error:', err)
      setError(
        err.response?.data?.detail ||
          'Unable to update this notification.'
      )
    }
  }

  const markAllAsRead = async () => {
    const unread = notifications.filter((item) => !item.is_read)

    if (!unread.length) return

    try {
      await Promise.all(
        unread.map((item) =>
          api.patch(`/notifications/${item.id}/read`)
        )
      )

      setNotifications((current) =>
        current.map((item) => ({ ...item, is_read: true }))
      )
    } catch (err) {
      console.error('Mark all notifications as read error:', err)
      setError(
        err.response?.data?.detail ||
          'Unable to mark all notifications as read.'
      )
      loadNotifications()
    }
  }

  const getNotificationIcon = (type) => {
    const normalized = String(type || '').toLowerCase()

    if (
      normalized.includes('error') ||
      normalized.includes('failed') ||
      normalized.includes('fraud')
    ) {
      return {
        icon: XCircle,
        style: 'bg-red-50 text-red-600',
      }
    }

    if (
      normalized.includes('warning') ||
      normalized.includes('risk') ||
      normalized.includes('alert')
    ) {
      return {
        icon: AlertTriangle,
        style: 'bg-orange-50 text-orange-600',
      }
    }

    if (
      normalized.includes('success') ||
      normalized.includes('approved') ||
      normalized.includes('completed')
    ) {
      return {
        icon: CheckCircle,
        style: 'bg-green-50 text-green-600',
      }
    }

    return {
      icon: Info,
      style: 'bg-blue-50 text-blue-600',
    }
  }

  const formatDate = (date) => {
    if (!date) return 'Date unavailable'

    const parsedDate = new Date(date)

    if (Number.isNaN(parsedDate.getTime())) {
      return 'Date unavailable'
    }

    return parsedDate.toLocaleString()
  }

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length

  const filteredNotifications = notifications.filter((notification) => {
    const searchableText = [
      notification.title,
      notification.message,
      notification.type,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    const matchesSearch = searchableText.includes(search.toLowerCase())

    const matchesFilter =
      filter === 'All' ||
      (filter === 'Unread' && !notification.is_read) ||
      (filter === 'Read' && notification.is_read)

    return matchesSearch && matchesFilter
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Notifications
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Monitor important updates and financial activities.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadNotifications}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck size={16} />
            Mark all as read
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
          <AlertTriangle size={19} className="mt-0.5 text-red-600" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Total Notifications</p>
            <Bell size={20} className="text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {notifications.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Unread</p>
            <Clock size={20} className="text-orange-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-orange-600">
            {unreadCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Read</p>
            <CheckCircle size={20} className="text-green-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-green-600">
            {notifications.length - unreadCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notifications..."
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="flex gap-2">
            {['All', 'Unread', 'Read'].map((item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`rounded-lg px-4 py-2 text-sm font-medium ${
                  filter === item
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-12 text-center">
              <RefreshCw
                size={25}
                className="mx-auto animate-spin text-blue-600"
              />
              <p className="mt-3 text-sm text-slate-500">
                Loading notifications...
              </p>
            </div>
          ) : filteredNotifications.length > 0 ? (
            filteredNotifications.map((notification) => {
              const notificationStyle = getNotificationIcon(
                notification.type
              )
              const Icon = notificationStyle.icon

              return (
                <div
                  key={notification.id}
                  className={`flex flex-col gap-4 p-5 transition hover:bg-slate-50 sm:flex-row sm:items-start ${
                    !notification.is_read ? 'bg-blue-50/40' : ''
                  }`}
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${notificationStyle.style}`}
                  >
                    <Icon size={21} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-900">
                        {notification.title || 'Notification'}
                      </h3>

                      {!notification.is_read && (
                        <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-semibold text-blue-700">
                          UNREAD
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {notification.message || 'No additional details.'}
                    </p>

                    <p className="mt-2 text-xs text-slate-400">
                      {formatDate(
                        notification.created_at || notification.timestamp
                      )}
                    </p>
                  </div>

                  {!notification.is_read && (
                    <button
                      onClick={() => markAsRead(notification)}
                      className="flex shrink-0 items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      <Check size={15} />
                      Mark as read
                    </button>
                  )}
                </div>
              )
            })
          ) : (
            <div className="p-12 text-center">
              <Bell
                size={32}
                className="mx-auto text-slate-300"
              />
              <h3 className="mt-3 font-semibold text-slate-700">
                No notifications found
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                There are no notifications matching your search.
              </p>
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 px-5 py-4">
          <p className="text-xs text-slate-400">
            Showing {filteredNotifications.length} of {notifications.length} notifications
          </p>
        </div>
      </div>
    </div>
  )
}

export default Notifications
