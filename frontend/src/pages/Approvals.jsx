
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  Eye,
  X,
  AlertCircle,
  LoaderCircle,
  Filter,
  FileCheck,
  Plus,
  Edit,
  Trash2,
  Save,
  MessageSquare,
} from 'lucide-react'

import api from '../services/api'

import {
  publishFinancialChange,
  subscribeFinancialChanges,
} from '../services/financialSync'

const RELEVANT_MODULES = [
  'invoices',
  'suppliers',
  'purchaseOrders',
  'goodsReceipts',
  'payments',
  'reconciliation',
  'documents',
  'approvals',
]

const EMPTY_FORM = {
  invoice_id: '',
  approval_type: '',
  decision_comment: '',
}

export default function Approvals() {
  const [approvals, setApprovals] = useState([])
  const [invoices, setInvoices] = useState([])

  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)

  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')

  const [selected, setSelected] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [editingApproval, setEditingApproval] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)

  const [decisionComment, setDecisionComment] = useState('')

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null)

  const getStatus = (item) =>
    item.approval_status || item.status || 'Unknown'

  const getRequestedBy = (item) =>
    item.requested_by ?? '—'

  const loadApprovals = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/approvals')

      const data = Array.isArray(response.data)
        ? response.data
        : response.data?.approvals || []

      setApprovals(data)

      setSelected((current) => {
        if (!current) return null

        return data.find((item) => item.id === current.id) || null
      })
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to load approval requests.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  const loadInvoices = useCallback(async () => {
    try {
      const response = await api.get('/invoices')

      const data = Array.isArray(response.data)
        ? response.data
        : response.data?.invoices || []

      setInvoices(data)
    } catch (err) {
      console.error('Unable to load invoices:', err)
    }
  }, [])

  useEffect(() => {
    loadApprovals()
    loadInvoices()

    const unsubscribe = subscribeFinancialChanges((event) => {
      const affectedModules =
        event.modules || event.affectedModules || []

      if (
        affectedModules.some((module) =>
          RELEVANT_MODULES.includes(module)
        )
      ) {
        loadApprovals()
        loadInvoices()
      }
    })

    return unsubscribe
  }, [loadApprovals, loadInvoices])

  const filteredApprovals = useMemo(() => {
    return approvals.filter((item) => {
      const status = getStatus(item)

      const searchText = [
        item.id,
        item.invoice_id,
        item.approval_type,
        item.decision_comment,
        item.requested_by,
        item.approver_id,
        status,
      ]
        .filter((value) => value !== null && value !== undefined)
        .join(' ')
        .toLowerCase()

      const matchesSearch = searchText.includes(
        search.toLowerCase()
      )

      const matchesStatus =
        statusFilter === 'All' ||
        String(status).toLowerCase() ===
          statusFilter.toLowerCase()

      return matchesSearch && matchesStatus
    })
  }, [approvals, search, statusFilter])

  const pendingCount = approvals.filter(
    (item) => getStatus(item).toLowerCase() === 'pending'
  ).length

  const approvedCount = approvals.filter(
    (item) => getStatus(item).toLowerCase() === 'approved'
  ).length

  const rejectedCount = approvals.filter(
    (item) => getStatus(item).toLowerCase() === 'rejected'
  ).length

  const getStatusStyle = (status) => {
    const value = String(status || '').toLowerCase()

    if (value === 'approved') {
      return 'bg-green-100 text-green-700'
    }

    if (value === 'rejected') {
      return 'bg-red-100 text-red-700'
    }

    if (value === 'pending') {
      return 'bg-yellow-100 text-yellow-700'
    }

    return 'bg-gray-100 text-gray-700'
  }

  const formatDate = (value) => {
    if (!value) return '—'

    const date = new Date(value)

    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleString()
  }

  const notifyChange = (action, approval) => {
    publishFinancialChange(
      ['approvals', 'invoices', 'payments', 'reconciliation'],
      {
        action,
        approvalId: approval.id,
        invoiceId: approval.invoice_id,
        status: getStatus(approval),
      }
    )
  }

  const openCreateForm = () => {
    setEditingApproval(null)
    setForm(EMPTY_FORM)
    setActionError('')
    setSuccess('')
    setShowForm(true)
  }

  const openEditForm = (approval) => {
    if (getStatus(approval).toLowerCase() !== 'pending') {
      setActionError('Only pending approvals can be edited.')
      return
    }

    setEditingApproval(approval)

    setForm({
      invoice_id: String(approval.invoice_id),
      approval_type: approval.approval_type || '',
      decision_comment: approval.decision_comment || '',
    })

    setActionError('')
    setSuccess('')
    setShowForm(true)
  }

  const closeForm = () => {
    if (actionLoading) return

    setShowForm(false)
    setEditingApproval(null)
    setForm(EMPTY_FORM)
    setActionError('')
  }

  const handleFormChange = (event) => {
    const { name, value } = event.target

    setForm((current) => ({
      ...current,
      [name]: value,
    }))
  }

  const handleSave = async (event) => {
    event.preventDefault()

    if (!form.invoice_id || !form.approval_type.trim()) {
      setActionError(
        'Please select an invoice and enter an approval type.'
      )
      return
    }

    setActionLoading(true)
    setActionError('')
    setSuccess('')

    const payload = {
      invoice_id: Number(form.invoice_id),
      approval_type: form.approval_type.trim(),
      decision_comment: form.decision_comment.trim() || null,
    }

    try {
      let response

      if (editingApproval) {
        response = await api.put(
          `/approvals/${editingApproval.id}`,
          payload
        )

        setSuccess('Approval request updated successfully.')
        notifyChange('approval_updated', response.data)
      } else {
        response = await api.post('/approvals', payload)

        setSuccess('Approval request created successfully.')
        notifyChange('approval_created', response.data)
      }

      setShowForm(false)
      setEditingApproval(null)
      setForm(EMPTY_FORM)

      await loadApprovals()
    } catch (err) {
      setActionError(
        err.response?.data?.detail ||
          'Unable to save the approval request.'
      )
    } finally {
      setActionLoading(false)
    }
  }

  const handleDecision = async (approval, decision) => {
    setActionLoading(true)
    setActionError('')
    setSuccess('')

    try {
      const response = await api.patch(
        `/approvals/${approval.id}/decision`,
        {
          approval_status: decision,
          decision_comment: decisionComment.trim() || null,
        }
      )

      setSuccess(`Approval request ${decision.toLowerCase()} successfully.`)
      setSelected(null)
      setDecisionComment('')

      notifyChange('approval_decision', response.data)

      await loadApprovals()
    } catch (err) {
      setActionError(
        err.response?.data?.detail ||
          `Unable to ${decision.toLowerCase()} this approval.`
      )
    } finally {
      setActionLoading(false)
    }
  }

  const handleDelete = async (approval) => {
    if (getStatus(approval).toLowerCase() !== 'pending') {
      setActionError('Only pending approvals can be deleted.')
      return
    }

    setActionLoading(true)
    setActionError('')
    setSuccess('')

    try {
      await api.delete(`/approvals/${approval.id}`)

      setShowDeleteConfirm(null)

      if (selected?.id === approval.id) {
        setSelected(null)
      }

      setSuccess('Approval request deleted successfully.')

      notifyChange('approval_deleted', approval)

      await loadApprovals()
    } catch (err) {
      setActionError(
        err.response?.data?.detail ||
          'Unable to delete this approval request.'
      )
    } finally {
      setActionLoading(false)
    }
  }

  const openReview = async (approval) => {
    setSelected(approval)
    setDecisionComment('')
    setActionError('')

    try {
      const response = await api.get(
        `/approvals/${approval.id}`
      )

      setSelected(response.data)
    } catch (err) {
      setActionError(
        err.response?.data?.detail ||
          'Unable to retrieve approval details.'
      )
    }
  }

  const closeReview = () => {
    if (actionLoading) return

    setSelected(null)
    setDecisionComment('')
    setActionError('')
  }

  const getInvoiceNumber = (invoiceId) => {
    const invoice = invoices.find(
      (item) => Number(item.id) === Number(invoiceId)
    )

    return (
      invoice?.invoice_number ||
      invoice?.invoice_no ||
      `Invoice #${invoiceId}`
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Approvals
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Create, review and manage financial approval requests.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadApprovals}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={openCreateForm}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus size={17} />
            New Approval
          </button>
        </div>
      </div>

      {/* Notifications */}

      {success && (
        <div className="flex items-center justify-between rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <div className="flex items-center gap-2">
            <CheckCircle size={17} />
            {success}
          </div>

          <button onClick={() => setSuccess('')}>
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />

          <div>
            <p className="font-semibold">
              Unable to retrieve approvals
            </p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Statistics */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total requests"
          value={approvals.length}
          icon={<FileCheck size={20} className="text-blue-600" />}
        />

        <StatCard
          label="Pending"
          value={pendingCount}
          icon={<Clock size={20} className="text-yellow-600" />}
        />

        <StatCard
          label="Approved"
          value={approvedCount}
          icon={<CheckCircle size={20} className="text-green-600" />}
        />

        <StatCard
          label="Rejected"
          value={rejectedCount}
          icon={<XCircle size={20} className="text-red-600" />}
        />
      </div>

      {/* Approval table */}

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-gray-200 p-4 lg:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search approval requests..."
              className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="relative">
            <Filter
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-8 text-sm outline-none focus:border-blue-500 sm:w-auto"
            >
              <option value="All">All statuses</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-gray-500">
            <LoaderCircle size={20} className="animate-spin" />
            Loading approval requests...
          </div>
        ) : filteredApprovals.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <FileCheck size={38} className="text-gray-300" />

            <p className="mt-3 font-medium text-gray-700">
              No approval requests found
            </p>

            <p className="mt-1 text-sm text-gray-500">
              No records match your current search or filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">
                    Reference
                  </th>

                  <th className="px-5 py-4 font-semibold">
                    Approval type
                  </th>

                  <th className="px-5 py-4 font-semibold">
                    Invoice
                  </th>

                  <th className="px-5 py-4 font-semibold">
                    Requested date
                  </th>

                  <th className="px-5 py-4 font-semibold">
                    Status
                  </th>

                  <th className="px-5 py-4 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredApprovals.map((item) => {
                  const pending =
                    getStatus(item).toLowerCase() === 'pending'

                  return (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4 font-medium text-gray-900">
                        APR-{item.id}

                        <p className="mt-1 text-xs text-gray-500">
                          Requested by: {getRequestedBy(item)}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-gray-700">
                        {item.approval_type || '—'}
                      </td>

                      <td className="px-5 py-4 text-gray-700">
                        {getInvoiceNumber(item.invoice_id)}
                      </td>

                      <td className="px-5 py-4 text-gray-500">
                        {formatDate(item.requested_at)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(getStatus(item))}`}
                        >
                          {getStatus(item)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => openReview(item)}
                            title="View approval"
                            className="rounded-lg border border-gray-300 p-2 text-gray-600 hover:bg-gray-100"
                          >
                            <Eye size={15} />
                          </button>

                          {pending && (
                            <>
                              <button
                                onClick={() => openEditForm(item)}
                                title="Edit approval"
                                className="rounded-lg border border-blue-200 p-2 text-blue-600 hover:bg-blue-50"
                              >
                                <Edit size={15} />
                              </button>

                              <button
                                onClick={() => setShowDeleteConfirm(item)}
                                title="Delete approval"
                                className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
          Showing {filteredApprovals.length} of {approvals.length} approval requests
        </div>
      </div>

      {/* Create / Edit modal */}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <h2 className="text-lg font-semibold text-gray-900">
                {editingApproval ? 'Edit approval request' : 'New approval request'}
              </h2>

              <button
                onClick={closeForm}
                disabled={actionLoading}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Invoice
                </label>

                <select
                  name="invoice_id"
                  value={form.invoice_id}
                  onChange={handleFormChange}
                  required
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                >
                  <option value="">Select invoice</option>

                  {invoices.map((invoice) => (
                    <option key={invoice.id} value={invoice.id}>
                      {invoice.invoice_number ||
                        invoice.invoice_no ||
                        `Invoice #${invoice.id}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Approval type
                </label>

                <input
                  type="text"
                  name="approval_type"
                  value={form.approval_type}
                  onChange={handleFormChange}
                  placeholder="e.g. Invoice payment approval"
                  required
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Comment
                </label>

                <textarea
                  name="decision_comment"
                  value={form.decision_comment}
                  onChange={handleFormChange}
                  rows={3}
                  placeholder="Add an optional comment..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              {actionError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {actionError}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-gray-200 pt-4">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={actionLoading}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={actionLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {actionLoading ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Save size={16} />
                  )}

                  {editingApproval ? 'Save changes' : 'Create approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review modal */}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <h2 className="text-lg font-semibold text-gray-900">
                Approval details
              </h2>

              <button
                onClick={closeReview}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <Detail
                label="Reference"
                value={`APR-${selected.id}`}
              />

              <Detail
                label="Approval type"
                value={selected.approval_type}
              />

              <Detail
                label="Invoice"
                value={getInvoiceNumber(selected.invoice_id)}
              />

              <div className="grid grid-cols-2 gap-4">
                <Detail
                  label="Requested by"
                  value={selected.requested_by}
                />

                <Detail
                  label="Approver ID"
                  value={selected.approver_id}
                />

                <Detail
                  label="Requested date"
                  value={formatDate(selected.requested_at)}
                />

                <Detail
                  label="Decision date"
                  value={formatDate(selected.decided_at)}
                />
              </div>

              <div>
                <p className="text-xs text-gray-500">Status</p>

                <span
                  className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(getStatus(selected))}`}
                >
                  {getStatus(selected)}
                </span>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Decision comment
                </p>

                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">
                  {selected.decision_comment || 'No comment provided.'}
                </p>
              </div>

              {getStatus(selected).toLowerCase() === 'pending' && (
                <div>
                  <label className="mb-1 flex items-center gap-2 text-sm font-medium text-gray-700">
                    <MessageSquare size={15} />
                    Decision comment
                  </label>

                  <textarea
                    value={decisionComment}
                    onChange={(event) =>
                      setDecisionComment(event.target.value)
                    }
                    rows={3}
                    placeholder="Enter a reason or comment for your decision..."
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {actionError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {actionError}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-gray-200 p-4">
              <button
                onClick={closeReview}
                disabled={actionLoading}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>

              {getStatus(selected).toLowerCase() === 'pending' && (
                <>
                  <button
                    onClick={() => handleDecision(selected, 'Rejected')}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    <XCircle size={16} />
                    Reject
                  </button>

                  <button
                    onClick={() => handleDecision(selected, 'Approved')}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    {actionLoading ? (
                      <LoaderCircle size={16} className="animate-spin" />
                    ) : (
                      <CheckCircle size={16} />
                    )}
                    Approve
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-red-100 p-3 text-red-600">
                <AlertCircle size={22} />
              </div>

              <div>
                <h2 className="font-semibold text-gray-900">
                  Delete approval request?
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  APR-{showDeleteConfirm.id}
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm text-gray-600">
              This action cannot be undone. Only pending approval requests can be deleted.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setShowDeleteConfirm(null)}
                disabled={actionLoading}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>

              <button
                onClick={() => handleDelete(showDeleteConfirm)}
                disabled={actionLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <Trash2 size={16} />
                )}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, icon }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">{label}</p>
        {icon}
      </div>

      <p className="mt-3 text-2xl font-bold text-gray-900">
        {value}
      </p>
    </div>
  )
}

function Detail({ label, value }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>

      <p className="mt-1 break-words text-sm font-medium text-gray-800">
        {value === null || value === undefined || value === ''
          ? '—'
          : value}
      </p>
    </div>
  )
}
