
import { useEffect, useState } from 'react'
import {
  Plus,
  RefreshCw,
  FileText,
  X,
  Search,
  Pencil,
  Trash2,
  Eye,
  Save,
  AlertTriangle,
} from 'lucide-react'
import api from '../services/api'

function Invoices() {
  const initialForm = {
    invoice_number: '',
    supplier_id: '',
    purchase_order_id: '',
    invoice_date: '',
    due_date: '',
    currency: 'UGX',
    subtotal: '',
    tax_amount: '0',
    total_amount: '',
    status: 'Pending',
  }

  const [invoices, setInvoices] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [viewingInvoice, setViewingInvoice] = useState(null)
  const [deletingInvoice, setDeletingInvoice] = useState(null)

  const [form, setForm] = useState(initialForm)

  const loadData = async (showLoader = true) => {
    if (showLoader) setLoading(true)

    setError('')

    try {
      const [invoiceResponse, supplierResponse] = await Promise.all([
        api.get('/invoices/'),
        api.get('/suppliers/'),
      ])

      setInvoices(
        Array.isArray(invoiceResponse.data)
          ? invoiceResponse.data
          : []
      )

      setSuppliers(
        Array.isArray(supplierResponse.data)
          ? supplierResponse.data
          : []
      )
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to load invoices. Check your backend connection.'
      )
    } finally {
      if (showLoader) setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleChange = (event) => {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm(initialForm)
  }

  const openCreateForm = () => {
    setForm(initialForm)
    setEditingId(null)
    setShowForm(true)
    setViewingInvoice(null)
    setError('')
    setSuccess('')
  }

  const openEditForm = (invoice) => {
    setForm({
      invoice_number: invoice.invoice_number || '',
      supplier_id: String(invoice.supplier_id || ''),
      purchase_order_id: invoice.purchase_order_id
        ? String(invoice.purchase_order_id)
        : '',
      invoice_date: invoice.invoice_date || '',
      due_date: invoice.due_date || '',
      currency: invoice.currency || 'UGX',
      subtotal: String(invoice.subtotal ?? ''),
      tax_amount: String(invoice.tax_amount ?? '0'),
      total_amount: String(invoice.total_amount ?? ''),
      status: invoice.status || 'Pending',
    })

    setEditingId(invoice.id)
    setShowForm(true)
    setViewingInvoice(null)
    setError('')
    setSuccess('')
  }

  const validateForm = () => {
    if (!form.invoice_number.trim()) {
      return 'Invoice number is required.'
    }

    if (!form.supplier_id) {
      return 'Please select a supplier.'
    }

    if (!form.invoice_date) {
      return 'Invoice date is required.'
    }

    if (!form.currency.trim()) {
      return 'Currency is required.'
    }

    const subtotal = Number(form.subtotal)
    const tax = Number(form.tax_amount || 0)
    const total = Number(form.total_amount)

    if (!Number.isFinite(subtotal) || subtotal < 0) {
      return 'Enter a valid subtotal.'
    }

    if (!Number.isFinite(tax) || tax < 0) {
      return 'Enter a valid tax amount.'
    }

    if (!Number.isFinite(total) || total < 0) {
      return 'Enter a valid total amount.'
    }

    if (form.purchase_order_id) {
      const purchaseOrderId = Number(form.purchase_order_id)

      if (!Number.isInteger(purchaseOrderId) || purchaseOrderId < 1) {
        return 'Enter a valid purchase order ID.'
      }
    }

    if (form.due_date && form.due_date < form.invoice_date) {
      return 'Due date cannot be earlier than invoice date.'
    }

    return ''
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    const validationError = validateForm()

    if (validationError) {
      setError(validationError)
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const payload = {
        invoice_number: form.invoice_number.trim(),
        supplier_id: Number(form.supplier_id),
        purchase_order_id: form.purchase_order_id
          ? Number(form.purchase_order_id)
          : null,
        invoice_date: form.invoice_date,
        due_date: form.due_date || null,
        currency: form.currency.trim().toUpperCase(),
        subtotal: Number(form.subtotal),
        tax_amount: Number(form.tax_amount || 0),
        total_amount: Number(form.total_amount),
        status: form.status,
      }

      if (editingId) {
        await api.put(`/invoices/${editingId}`, payload)
        setSuccess('Invoice updated successfully.')
      } else {
        await api.post('/invoices/', payload)
        setSuccess('Invoice created successfully.')
      }

      closeForm()
      await loadData(false)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        `Unable to ${editingId ? 'update' : 'create'} invoice. Please check the information.`
      )
    } finally {
      setSaving(false)
    }
  }

  const handleView = async (invoiceId) => {
    setError('')
    setSuccess('')

    try {
      const response = await api.get(`/invoices/${invoiceId}`)
      setViewingInvoice(response.data)
      setShowForm(false)
      setEditingId(null)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to retrieve invoice details.'
      )
    }
  }

  const handleDelete = async () => {
    if (!deletingInvoice) return

    setDeleting(true)
    setError('')
    setSuccess('')

    try {
      await api.delete(`/invoices/${deletingInvoice.id}`)

      setSuccess(
        `Invoice ${deletingInvoice.invoice_number} deleted successfully.`
      )

      setDeletingInvoice(null)

      if (viewingInvoice?.id === deletingInvoice.id) {
        setViewingInvoice(null)
      }

      await loadData(false)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to delete invoice. It may have related records.'
      )
    } finally {
      setDeleting(false)
    }
  }

  const filteredInvoices = invoices.filter((invoice) => {
    const query = search.toLowerCase()

    return (
      String(invoice.invoice_number || '').toLowerCase().includes(query) ||
      String(invoice.status || '').toLowerCase().includes(query) ||
      String(invoice.currency || '').toLowerCase().includes(query) ||
      getSupplierName(invoice.supplier_id).toLowerCase().includes(query)
    )
  })

  const formatAmount = (amount) =>
    Number(amount || 0).toLocaleString('en-US', {
      maximumFractionDigits: 2,
    })

  const getSupplierName = (supplierId) => {
    const supplier = suppliers.find(
      (item) => Number(item.id) === Number(supplierId)
    )

    return supplier?.supplier_name || `Supplier #${supplierId}`
  }

  const getStatusStyle = (status) => {
    const styles = {
      pending: 'bg-amber-100 text-amber-700',
      approved: 'bg-green-100 text-green-700',
      rejected: 'bg-red-100 text-red-700',
      paid: 'bg-blue-100 text-blue-700',
      completed: 'bg-green-100 text-green-700',
      processing: 'bg-purple-100 text-purple-700',
      'ready for processing': 'bg-indigo-100 text-indigo-700',
      overdue: 'bg-red-100 text-red-700',
    }

    return (
      styles[String(status || '').toLowerCase()] ||
      'bg-slate-100 text-slate-700'
    )
  }

  const renderFormField = (
    label,
    name,
    type = 'text',
    options = {}
  ) => (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>

      <input
        type={type}
        name={name}
        value={form[name]}
        onChange={handleChange}
        required={options.required}
        min={options.min}
        step={options.step}
        maxLength={options.maxLength}
        placeholder={options.placeholder || ''}
        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      />
    </div>
  )

  return (
    <div>
      {/* Header */}

      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Invoice Management
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Create, view, update and manage supplier invoices.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => loadData()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={openCreateForm}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus size={17} />
            New Invoice
          </button>
        </div>
      </div>

      {/* Feedback */}

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Statistics */}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Total invoices</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {invoices.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Pending invoices</p>
          <p className="mt-2 text-2xl font-bold text-orange-600">
            {
              invoices.filter(
                (invoice) =>
                  String(invoice.status || '').toLowerCase() === 'pending'
              ).length
            }
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Suppliers</p>
          <p className="mt-2 text-2xl font-bold text-blue-600">
            {suppliers.length}
          </p>
        </div>
      </div>

      {/* Create / Edit Form */}

      {showForm && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {editingId ? 'Update Invoice' : 'Create New Invoice'}
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                {editingId
                  ? `Editing invoice ID ${editingId}`
                  : 'Enter the invoice information below.'}
              </p>
            </div>

            <button
              onClick={closeForm}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Close form"
            >
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {renderFormField(
                'Invoice Number',
                'invoice_number',
                'text',
                { required: true, placeholder: 'INV-2026-001' }
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Supplier
                </label>

                <select
                  name="supplier_id"
                  value={form.supplier_id}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                >
                  <option value="">Select supplier</option>

                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.supplier_name}
                    </option>
                  ))}
                </select>
              </div>

              {renderFormField(
                'Purchase Order ID (optional)',
                'purchase_order_id',
                'number',
                { min: '1', placeholder: 'Purchase order ID' }
              )}

              {renderFormField(
                'Invoice Date',
                'invoice_date',
                'date',
                { required: true }
              )}

              {renderFormField(
                'Due Date',
                'due_date',
                'date'
              )}

              {renderFormField(
                'Currency',
                'currency',
                'text',
                { required: true, maxLength: 10, placeholder: 'UGX' }
              )}

              {renderFormField(
                'Subtotal',
                'subtotal',
                'number',
                { required: true, min: '0', step: '0.01' }
              )}

              {renderFormField(
                'Tax Amount',
                'tax_amount',
                'number',
                { min: '0', step: '0.01' }
              )}

              {renderFormField(
                'Total Amount',
                'total_amount',
                'number',
                { required: true, min: '0', step: '0.01' }
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Status
                </label>

                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                >
                  <option value="Pending">Pending</option>
                  <option value="Processing">Processing</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Paid">Paid</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving || suppliers.length === 0}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Save size={16} />
                {saving
                  ? 'Saving...'
                  : editingId
                    ? 'Update Invoice'
                    : 'Create Invoice'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Invoice Details */}

      {viewingInvoice && (
        <div className="mb-6 rounded-xl border border-blue-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Invoice Details
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                {viewingInvoice.invoice_number}
              </p>
            </div>

            <button
              onClick={() => setViewingInvoice(null)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Close invoice details"
            >
              <X size={20} />
            </button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Invoice ID', viewingInvoice.id],
              ['Invoice Number', viewingInvoice.invoice_number],
              ['Supplier', getSupplierName(viewingInvoice.supplier_id)],
              ['Purchase Order ID', viewingInvoice.purchase_order_id || 'Not linked'],
              ['Invoice Date', viewingInvoice.invoice_date],
              ['Due Date', viewingInvoice.due_date || 'Not specified'],
              ['Currency', viewingInvoice.currency],
              ['Subtotal', formatAmount(viewingInvoice.subtotal)],
              ['Tax Amount', formatAmount(viewingInvoice.tax_amount)],
              ['Total Amount', `${viewingInvoice.currency} ${formatAmount(viewingInvoice.total_amount)}`],
              ['Created At', viewingInvoice.created_at
                ? new Date(viewingInvoice.created_at).toLocaleString()
                : '-'],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs font-medium uppercase text-slate-400">
                  {label}
                </p>

                <p className="mt-1 break-words text-sm font-semibold text-slate-800">
                  {value}
                </p>
              </div>
            ))}

            <div>
              <p className="text-xs font-medium uppercase text-slate-400">
                Status
              </p>

              <span
                className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(viewingInvoice.status)}`}
              >
                {viewingInvoice.status}
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              onClick={() => openEditForm(viewingInvoice)}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Pencil size={15} />
              Edit Invoice
            </button>

            <button
              onClick={() => setDeletingInvoice(viewingInvoice)}
              className="flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 size={15} />
              Delete Invoice
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}

      {deletingInvoice && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle
              size={22}
              className="mt-0.5 text-red-600"
            />

            <div className="flex-1">
              <h3 className="font-bold text-red-800">
                Confirm Invoice Deletion
              </h3>

              <p className="mt-1 text-sm text-red-700">
                Are you sure you want to delete invoice{' '}
                <strong>{deletingInvoice.invoice_number}</strong>?
                This action cannot be undone.
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {deleting ? 'Deleting...' : 'Yes, Delete Invoice'}
                </button>

                <button
                  onClick={() => setDeletingInvoice(null)}
                  disabled={deleting}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Table */}

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-bold text-slate-900">
              All Invoices
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Invoice records retrieved from the backend.
            </p>
          </div>

          <div className="relative">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search invoices..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:w-64"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-4 font-medium">Invoice Number</th>
                <th className="px-5 py-4 font-medium">Supplier</th>
                <th className="px-5 py-4 font-medium">Invoice Date</th>
                <th className="px-5 py-4 font-medium">Due Date</th>
                <th className="px-5 py-4 font-medium">Amount</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 text-right font-medium">Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan="7"
                    className="py-10 text-center text-slate-500"
                  >
                    Loading invoices...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td
                    colSpan="7"
                    className="py-10 text-center text-slate-500"
                  >
                    <FileText
                      size={28}
                      className="mx-auto mb-2 text-slate-300"
                    />
                    No invoices found.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-4 font-semibold text-slate-800">
                      {invoice.invoice_number}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {getSupplierName(invoice.supplier_id)}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {invoice.invoice_date || '-'}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {invoice.due_date || '-'}
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-800">
                      {invoice.currency}{' '}
                      {formatAmount(invoice.total_amount)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(invoice.status)}`}
                      >
                        {invoice.status}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => handleView(invoice.id)}
                          title="View invoice"
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <Eye size={17} />
                        </button>

                        <button
                          onClick={() => openEditForm(invoice)}
                          title="Edit invoice"
                          className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          onClick={() => setDeletingInvoice(invoice)}
                          title="Delete invoice"
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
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
          Showing {filteredInvoices.length} of {invoices.length} invoices
        </div>
      </div>
    </div>
  )
}

export default Invoices
