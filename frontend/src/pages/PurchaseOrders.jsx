
import { useEffect, useState } from 'react'
import {
  Plus,
  RefreshCw,
  ShoppingCart,
  X,
  Search,
  CalendarDays,
  Eye,
  Pencil,
  Trash2,
  Filter,
} from 'lucide-react'
import api from '../services/api'

const EMPTY_FORM = {
  po_number: '',
  supplier_id: '',
  order_date: new Date().toISOString().split('T')[0],
  expected_delivery_date: '',
  currency: 'UGX',
  total_amount: '',
  status: 'Pending',
}

export default function PurchaseOrders() {
  const [purchaseOrders, setPurchaseOrders] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')

  const [showForm, setShowForm] = useState(false)
  const [showDetails, setShowDetails] = useState(false)

  const [editingOrder, setEditingOrder] = useState(null)
  const [selectedOrder, setSelectedOrder] = useState(null)

  const [form, setForm] = useState(EMPTY_FORM)

  const loadData = async () => {
    setLoading(true)
    setError('')

    try {
      const [ordersResponse, suppliersResponse] = await Promise.all([
        api.get('/purchase-orders/'),
        api.get('/suppliers/'),
      ])

      setPurchaseOrders(
        Array.isArray(ordersResponse.data) ? ordersResponse.data : []
      )

      setSuppliers(
        Array.isArray(suppliersResponse.data) ? suppliersResponse.data : []
      )
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Unable to load purchase orders.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const clearMessages = () => {
    setError('')
    setSuccess('')
  }

  const handleChange = (e) => {
    const { name, value } = e.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  const openCreateForm = () => {
    clearMessages()
    setEditingOrder(null)
    setForm({
      ...EMPTY_FORM,
      order_date: new Date().toISOString().split('T')[0],
    })
    setShowForm(true)
  }

  const openEditForm = (order) => {
    clearMessages()

    setEditingOrder(order)

    setForm({
      po_number: order.po_number || '',
      supplier_id: String(order.supplier_id || ''),
      order_date: order.order_date || '',
      expected_delivery_date: order.expected_delivery_date || '',
      currency: order.currency || 'UGX',
      total_amount: order.total_amount ?? '',
      status: order.status || 'Pending',
    })

    setShowDetails(false)
    setShowForm(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    setSaving(true)
    clearMessages()

    try {
      const payload = {
        po_number: form.po_number.trim(),
        supplier_id: Number(form.supplier_id),
        order_date: form.order_date,
        expected_delivery_date: form.expected_delivery_date || null,
        currency: form.currency,
        total_amount: Number(form.total_amount),
        status: form.status,
      }

      if (
        !payload.po_number ||
        !payload.supplier_id ||
        !payload.order_date ||
        !Number.isFinite(payload.total_amount) ||
        payload.total_amount <= 0
      ) {
        setError('Please provide valid purchase order details.')
        return
      }

      if (editingOrder) {
        await api.put(
          `/purchase-orders/${editingOrder.id}`,
          payload
        )

        setSuccess('Purchase order updated successfully.')
      } else {
        await api.post('/purchase-orders/', payload)

        setSuccess('Purchase order created successfully.')
      }

      setShowForm(false)
      setEditingOrder(null)
      setForm(EMPTY_FORM)

      await loadData()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          (editingOrder
            ? 'Failed to update purchase order.'
            : 'Failed to create purchase order.')
      )
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (order) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete purchase order ${order.po_number}? This action cannot be undone.`
    )

    if (!confirmed) return

    setDeleting(true)
    clearMessages()

    try {
      await api.delete(`/purchase-orders/${order.id}`)

      setSuccess('Purchase order deleted successfully.')

      setShowDetails(false)
      setSelectedOrder(null)

      await loadData()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Failed to delete purchase order. It may be linked to other records.'
      )
    } finally {
      setDeleting(false)
    }
  }

  const openDetails = async (order) => {
    clearMessages()

    try {
      const response = await api.get(`/purchase-orders/${order.id}`)
      setSelectedOrder(response.data)
    } catch {
      setSelectedOrder(order)
    }

    setShowDetails(true)
  }

  const getSupplierName = (supplierId) => {
    const supplier = suppliers.find(
      (item) => Number(item.id) === Number(supplierId)
    )

    return supplier?.supplier_name || `Supplier #${supplierId}`
  }

  const getStatusStyle = (status) => {
    const value = (status || '').toLowerCase()

    if (value === 'approved') {
      return 'bg-green-100 text-green-700'
    }

    if (value === 'rejected' || value === 'cancelled') {
      return 'bg-red-100 text-red-700'
    }

    if (value === 'completed') {
      return 'bg-blue-100 text-blue-700'
    }

    return 'bg-amber-100 text-amber-700'
  }

  const formatAmount = (amount, currency) => {
    const value = Number(amount || 0)

    return `${currency || ''} ${value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }

  const filteredOrders = purchaseOrders.filter((order) => {
    const supplierName = getSupplierName(order.supplier_id).toLowerCase()
    const query = search.toLowerCase()

    const matchesSearch =
      (order.po_number || '').toLowerCase().includes(query) ||
      supplierName.includes(query) ||
      (order.status || '').toLowerCase().includes(query)

    const matchesStatus =
      statusFilter === 'All' ||
      (order.status || '').toLowerCase() === statusFilter.toLowerCase()

    return matchesSearch && matchesStatus
  })

  const totalValue = purchaseOrders.reduce(
    (sum, order) => sum + Number(order.total_amount || 0),
    0
  )

  const pendingOrders = purchaseOrders.filter(
    (order) => (order.status || '').toLowerCase() === 'pending'
  ).length

  const approvedOrders = purchaseOrders.filter(
    (order) => (order.status || '').toLowerCase() === 'approved'
  ).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Purchase Orders
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create and manage supplier purchase orders.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={openCreateForm}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={17} />
            New Purchase Order
          </button>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="flex items-start justify-between rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={() => setError('')}>
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-start justify-between rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <span>{success}</span>
          <button onClick={() => setSuccess('')}>
            <X size={17} />
          </button>
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Total purchase orders</p>
            <ShoppingCart size={20} className="text-blue-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-800">
            {purchaseOrders.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Pending orders</p>
            <CalendarDays size={20} className="text-amber-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-800">
            {pendingOrders}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Approved orders</p>
            <ShoppingCart size={20} className="text-green-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-800">
            {approvedOrders}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Total order value</p>
          <p className="mt-3 text-2xl font-bold text-slate-800">
            {totalValue.toLocaleString(undefined, {
              maximumFractionDigits: 2,
            })}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Combined across currencies
          </p>
        </div>
      </div>

      {/* Purchase Orders Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-semibold text-slate-800">
              All Purchase Orders
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Manage and track your purchase order records.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative w-full sm:w-64">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search purchase orders..."
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="relative">
              <Filter
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:w-40"
              >
                <option value="All">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">PO Number</th>
                <th className="px-5 py-4 font-semibold">Supplier</th>
                <th className="px-5 py-4 font-semibold">Order Date</th>
                <th className="px-5 py-4 font-semibold">Expected Delivery</th>
                <th className="px-5 py-4 font-semibold">Total Amount</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan="7"
                    className="px-5 py-10 text-center text-slate-500"
                  >
                    Loading purchase orders...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan="7"
                    className="px-5 py-10 text-center text-slate-500"
                  >
                    No purchase orders found.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 font-medium text-slate-800">
                      {order.po_number}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {getSupplierName(order.supplier_id)}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {order.order_date || '—'}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {order.expected_delivery_date || '—'}
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-700">
                      {formatAmount(order.total_amount, order.currency)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(order.status)}`}
                      >
                        {order.status || 'Pending'}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => openDetails(order)}
                          title="View purchase order"
                          className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                        >
                          <Eye size={17} />
                        </button>

                        <button
                          onClick={() => openEditForm(order)}
                          title="Edit purchase order"
                          className="rounded-lg p-2 text-amber-600 hover:bg-amber-50"
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          onClick={() => handleDelete(order)}
                          disabled={deleting}
                          title="Delete purchase order"
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          Showing {filteredOrders.length} of {purchaseOrders.length} purchase
          orders
        </div>
      </div>

      {/* Create / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">
                  {editingOrder ? 'Edit Purchase Order' : 'Create Purchase Order'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter the purchase order details.
                </p>
              </div>

              <button
                onClick={() => {
                  setShowForm(false)
                  setEditingOrder(null)
                }}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    PO Number *
                  </label>
                  <input
                    name="po_number"
                    value={form.po_number}
                    onChange={handleChange}
                    required
                    placeholder="e.g. PO-2026-001"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Supplier *
                  </label>
                  <select
                    name="supplier_id"
                    value={form.supplier_id}
                    onChange={handleChange}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">Select supplier</option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.supplier_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Order Date *
                  </label>
                  <input
                    type="date"
                    name="order_date"
                    value={form.order_date}
                    onChange={handleChange}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Expected Delivery Date
                  </label>
                  <input
                    type="date"
                    name="expected_delivery_date"
                    value={form.expected_delivery_date}
                    onChange={handleChange}
                    min={form.order_date || undefined}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Currency *
                  </label>
                  <select
                    name="currency"
                    value={form.currency}
                    onChange={handleChange}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="UGX">UGX</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="KES">KES</option>
                    <option value="TZS">TZS</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Total Amount *
                  </label>
                  <input
                    type="number"
                    name="total_amount"
                    value={form.total_amount}
                    onChange={handleChange}
                    required
                    min="0.01"
                    step="0.01"
                    placeholder="Enter total amount"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Status
                  </label>
                  <select
                    name="status"
                    value={form.status}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false)
                    setEditingOrder(null)
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || suppliers.length === 0}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingOrder
                      ? 'Update Purchase Order'
                      : 'Create Purchase Order'}
                </button>
              </div>

              {suppliers.length === 0 && (
                <p className="text-sm text-amber-600">
                  Add a supplier before creating a purchase order.
                </p>
              )}
            </form>
          </div>
        </div>
      )}

      {/* View Details Modal */}
      {showDetails && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">
                  Purchase Order Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedOrder.po_number}
                </p>
              </div>

              <button
                onClick={() => {
                  setShowDetails(false)
                  setSelectedOrder(null)
                }}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-500">Status</span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(selectedOrder.status)}`}
                >
                  {selectedOrder.status || 'Pending'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">PO Number</p>
                  <p className="mt-1 font-medium text-slate-800">
                    {selectedOrder.po_number}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Supplier</p>
                  <p className="mt-1 font-medium text-slate-800">
                    {getSupplierName(selectedOrder.supplier_id)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Order Date</p>
                  <p className="mt-1 font-medium text-slate-800">
                    {selectedOrder.order_date || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Expected Delivery</p>
                  <p className="mt-1 font-medium text-slate-800">
                    {selectedOrder.expected_delivery_date || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Currency</p>
                  <p className="mt-1 font-medium text-slate-800">
                    {selectedOrder.currency}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Total Amount</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {formatAmount(
                      selectedOrder.total_amount,
                      selectedOrder.currency
                    )}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Purchase Order ID</p>
                  <p className="mt-1 font-medium text-slate-800">
                    #{selectedOrder.id}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Created At</p>
                  <p className="mt-1 font-medium text-slate-800">
                    {selectedOrder.created_at
                      ? new Date(selectedOrder.created_at).toLocaleDateString()
                      : '—'}
                  </p>
                </div>
              </div>

              <div className="flex justify-between gap-3 border-t border-slate-100 pt-4">
                <button
                  onClick={() => handleDelete(selectedOrder)}
                  disabled={deleting}
                  className="flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 size={16} />
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>

                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setShowDetails(false)
                      setSelectedOrder(null)
                    }}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>

                  <button
                    onClick={() => openEditForm(selectedOrder)}
                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    <Pencil size={16} />
                    Edit
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
