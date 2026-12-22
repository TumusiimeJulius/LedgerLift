
import { useEffect, useState, useCallback } from 'react'
import {
  Plus,
  RefreshCw,
  Package,
  X,
  Search,
  CalendarDays,
  Eye,
  Printer,
  LockKeyhole,
  CheckCircle,
} from 'lucide-react'
import api from '../services/api'

export default function GoodsReceipts() {
  const [receipts, setReceipts] = useState([])
  const [purchaseOrders, setPurchaseOrders] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [eligibility, setEligibility] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [selectedReceipt, setSelectedReceipt] = useState(null)
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    receipt_number: '',
    purchase_order_id: '',
    supplier_id: '',
    receipt_date: new Date().toISOString().split('T')[0],
    total_received_quantity: '0',
    status: 'Pending',
    notes: '',
  })

  const loadData = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true)

    setError('')

    try {
      const [receiptResponse, orderResponse, supplierResponse] =
        await Promise.all([
          api.get('/goods-receipts/'),
          api.get('/purchase-orders/'),
          api.get('/suppliers/'),
        ])

      const receiptData = Array.isArray(receiptResponse.data)
        ? receiptResponse.data
        : []

      setReceipts(receiptData)
      setPurchaseOrders(
        Array.isArray(orderResponse.data) ? orderResponse.data : []
      )
      setSuppliers(
        Array.isArray(supplierResponse.data) ? supplierResponse.data : []
      )

      const eligibilityResults = await Promise.all(
        receiptData.map(async (receipt) => {
          try {
            const response = await api.get(
              `/goods-receipts/${receipt.id}/print-eligibility`
            )

            return [receipt.id, response.data]
          } catch {
            return [
              receipt.id,
              {
                eligible: false,
                message: 'Unable to verify payment status.',
              },
            ]
          }
        })
      )

      setEligibility(Object.fromEntries(eligibilityResults))
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Unable to load goods receipts.'
      )
    } finally {
      if (showLoading) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()

    const interval = setInterval(() => {
      loadData(false)
    }, 30000)

    return () => clearInterval(interval)
  }, [loadData])

  const updateForm = (event) => {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))

    if (name === 'purchase_order_id' && value) {
      const selectedOrder = purchaseOrders.find(
        (order) => String(order.id) === value
      )

      if (selectedOrder) {
        setForm((previous) => ({
          ...previous,
          purchase_order_id: value,
          supplier_id: String(selectedOrder.supplier_id),
        }))
      }
    }
  }

  const resetForm = () => {
    setForm({
      receipt_number: '',
      purchase_order_id: '',
      supplier_id: '',
      receipt_date: new Date().toISOString().split('T')[0],
      total_received_quantity: '0',
      status: 'Pending',
      notes: '',
    })
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const payload = {
        receipt_number: form.receipt_number.trim(),
        purchase_order_id: Number(form.purchase_order_id),
        supplier_id: Number(form.supplier_id),
        receipt_date: form.receipt_date,
        total_received_quantity: Number(form.total_received_quantity),
        status: form.status,
        notes: form.notes.trim() || null,
      }

      await api.post('/goods-receipts/', payload)

      setSuccess('Goods receipt created successfully.')
      setShowForm(false)
      resetForm()

      await loadData()
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Failed to create goods receipt.'
      )
    } finally {
      setSaving(false)
    }
  }

  const getSupplierName = (supplierId) => {
    const supplier = suppliers.find(
      (item) => Number(item.id) === Number(supplierId)
    )

    return supplier?.supplier_name || `Supplier #${supplierId}`
  }

  const getPONumber = (orderId) => {
    const order = purchaseOrders.find(
      (item) => Number(item.id) === Number(orderId)
    )

    return order?.po_number || `PO #${orderId}`
  }

  const getStatusStyle = (status) => {
    const value = String(status || '').toLowerCase()

    if (value === 'completed' || value === 'accepted') {
      return 'bg-green-100 text-green-700'
    }

    if (value === 'rejected' || value === 'cancelled') {
      return 'bg-red-100 text-red-700'
    }

    if (value === 'partial') {
      return 'bg-yellow-100 text-yellow-700'
    }

    return 'bg-blue-100 text-blue-700'
  }

  const escapeHtml = (value) => {
    return String(value ?? '').replace(/[&<>"']/g, (character) => {
      const entities = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }

      return entities[character]
    })
  }

  const handlePrint = async (receipt) => {
    const printWindow = window.open('', '_blank', 'width=900,height=700')

    if (!printWindow) {
      setError('Please allow pop-ups to print the goods receipt.')
      return
    }

    try {
      const response = await api.get(
        `/goods-receipts/${receipt.id}/print-eligibility`
      )

      setEligibility((previous) => ({
        ...previous,
        [receipt.id]: response.data,
      }))

      if (!response.data.eligible) {
        printWindow.close()
        setError(
          response.data.message || 'Payment has not been confirmed.'
        )
        return
      }

      const supplier = getSupplierName(receipt.supplier_id)
      const poNumber = getPONumber(receipt.purchase_order_id)

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Goods Receipt - ${escapeHtml(receipt.receipt_number)}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 40px;
              color: #222;
            }

            .header {
              text-align: center;
              border-bottom: 2px solid #222;
              padding-bottom: 20px;
              margin-bottom: 30px;
            }

            h1 {
              margin-bottom: 5px;
              font-size: 26px;
            }

            .subtitle {
              color: #666;
              font-size: 13px;
            }

            .details {
              width: 100%;
              border-collapse: collapse;
              margin-top: 25px;
            }

            .details td {
              border: 1px solid #ddd;
              padding: 13px;
            }

            .details td:first-child {
              font-weight: bold;
              width: 35%;
              background: #f5f5f5;
            }

            .paid {
              margin-top: 25px;
              padding: 12px;
              border: 1px solid #15803d;
              color: #15803d;
              font-weight: bold;
              text-align: center;
            }

            .signature {
              display: flex;
              justify-content: space-between;
              margin-top: 90px;
            }

            .signature div {
              width: 40%;
              border-top: 1px solid #333;
              padding-top: 10px;
              text-align: center;
            }

            @media print {
              body { padding: 15px; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>GOODS RECEIPT</h1>
            <p class="subtitle">LedgerLift - Procurement and Financial Management</p>
          </div>

          <table class="details">
            <tr>
              <td>Receipt Number</td>
              <td>${escapeHtml(receipt.receipt_number)}</td>
            </tr>
            <tr>
              <td>Purchase Order</td>
              <td>${escapeHtml(poNumber)}</td>
            </tr>
            <tr>
              <td>Supplier</td>
              <td>${escapeHtml(supplier)}</td>
            </tr>
            <tr>
              <td>Receipt Date</td>
              <td>${escapeHtml(receipt.receipt_date)}</td>
            </tr>
            <tr>
              <td>Quantity Received</td>
              <td>${escapeHtml(receipt.total_received_quantity)}</td>
            </tr>
            <tr>
              <td>Receipt Status</td>
              <td>${escapeHtml(receipt.status)}</td>
            </tr>
            <tr>
              <td>Notes</td>
              <td>${escapeHtml(receipt.notes || 'None')}</td>
            </tr>
          </table>

          <div class="paid">
            PAYMENT CONFIRMED - ELIGIBLE FOR PRINTING
          </div>

          <div class="signature">
            <div>Received By</div>
            <div>Authorized Signature</div>
          </div>
        </body>
        </html>
      `)

      printWindow.document.close()
      printWindow.focus()

      setTimeout(() => {
        printWindow.print()
      }, 300)

      setSuccess('Goods receipt is ready for printing.')
      setError('')
    } catch (err) {
      printWindow.close()
      setError(
        err.response?.data?.detail ||
        'Unable to verify payment before printing.'
      )
    }
  }

  const filteredReceipts = receipts.filter((receipt) => {
    const searchText = [
      receipt.receipt_number,
      getPONumber(receipt.purchase_order_id),
      getSupplierName(receipt.supplier_id),
      receipt.status,
    ]
      .join(' ')
      .toLowerCase()

    return searchText.includes(search.toLowerCase())
  })

  const pendingCount = receipts.filter(
    (receipt) => String(receipt.status).toLowerCase() === 'pending'
  ).length

  const totalQuantity = receipts.reduce(
    (total, receipt) =>
      total + Number(receipt.total_received_quantity || 0),
    0
  )

  const paidCount = receipts.filter(
    (receipt) => eligibility[receipt.id]?.eligible
  ).length

  const inputStyle =
    'w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">
            Goods Receipts
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Record deliveries and print receipts after payment confirmation.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => loadData()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={() => {
              setError('')
              setSuccess('')
              setShowForm(true)
            }}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={17} />
            New Goods Receipt
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Receipts</p>
            <Package className="text-blue-600" size={21} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-800">
            {receipts.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Pending Receipts</p>
            <CalendarDays className="text-yellow-600" size={21} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-800">
            {pendingCount}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Quantity</p>
            <Package className="text-green-600" size={21} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-800">
            {totalQuantity.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Paid / Printable</p>
            <CheckCircle className="text-green-600" size={21} />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-800">
            {paidCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-gray-800">
              All Goods Receipts
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Printing is enabled only after full invoice payment.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search receipts..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Receipt Number</th>
                <th className="px-5 py-4 font-semibold">Purchase Order</th>
                <th className="px-5 py-4 font-semibold">Supplier</th>
                <th className="px-5 py-4 font-semibold">Receipt Date</th>
                <th className="px-5 py-4 font-semibold">Quantity</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 font-semibold">Payment</th>
                <th className="px-5 py-4 font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="8" className="px-5 py-10 text-center text-gray-500">
                    Loading goods receipts...
                  </td>
                </tr>
              ) : filteredReceipts.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-5 py-10 text-center text-gray-500">
                    No goods receipts found.
                  </td>
                </tr>
              ) : (
                filteredReceipts.map((receipt) => {
                  const paid = eligibility[receipt.id]?.eligible

                  return (
                    <tr key={receipt.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4 font-medium text-gray-800">
                        {receipt.receipt_number}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {getPONumber(receipt.purchase_order_id)}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {getSupplierName(receipt.supplier_id)}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {receipt.receipt_date
                          ? new Date(receipt.receipt_date).toLocaleDateString()
                          : '-'}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {Number(
                          receipt.total_received_quantity || 0
                        ).toLocaleString()}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(
                            receipt.status
                          )}`}
                        >
                          {receipt.status || 'Pending'}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        {paid ? (
                          <span className="flex items-center gap-1 text-xs font-medium text-green-700">
                            <CheckCircle size={15} />
                            Paid
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs font-medium text-yellow-700">
                            <LockKeyhole size={14} />
                            Not Paid
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSelectedReceipt(receipt)}
                            title="View receipt"
                            className="rounded-lg border border-gray-300 p-2 text-gray-600 hover:bg-gray-100"
                          >
                            <Eye size={16} />
                          </button>

                          <button
                            onClick={() => handlePrint(receipt)}
                            disabled={!paid}
                            title={
                              paid
                                ? 'Print receipt'
                                : 'Full payment required before printing'
                            }
                            className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                          >
                            <Printer size={15} />
                            Print
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-gray-200 px-5 py-3 text-xs text-gray-500">
          Showing {filteredReceipts.length} of {receipts.length} goods receipts
        </div>
      </div>

      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <h3 className="text-lg font-semibold text-gray-800">
                Goods Receipt Details
              </h3>

              <button
                onClick={() => setSelectedReceipt(null)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {[
                ['Receipt Number', selectedReceipt.receipt_number],
                ['Purchase Order', getPONumber(selectedReceipt.purchase_order_id)],
                ['Supplier', getSupplierName(selectedReceipt.supplier_id)],
                ['Receipt Date', selectedReceipt.receipt_date],
                ['Quantity Received', selectedReceipt.total_received_quantity],
                ['Status', selectedReceipt.status],
                ['Notes', selectedReceipt.notes || 'None'],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-4 border-b border-gray-100 pb-3"
                >
                  <span className="text-sm text-gray-500">{label}</span>
                  <span className="text-right text-sm font-medium text-gray-800">
                    {value}
                  </span>
                </div>
              ))}

              <div className="rounded-lg bg-gray-50 p-4">
                {eligibility[selectedReceipt.id]?.eligible ? (
                  <p className="flex items-center gap-2 text-sm font-medium text-green-700">
                    <CheckCircle size={17} />
                    Payment confirmed. Receipt can be printed.
                  </p>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-yellow-700">
                    <LockKeyhole size={17} />
                    {eligibility[selectedReceipt.id]?.message ||
                      'Payment eligibility has not been confirmed.'}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => setSelectedReceipt(null)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  Close
                </button>

                <button
                  onClick={() => handlePrint(selectedReceipt)}
                  disabled={!eligibility[selectedReceipt.id]?.eligible}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                >
                  <Printer size={16} />
                  Print Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h3 className="text-lg font-semibold text-gray-800">
                  Create Goods Receipt
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Record a new delivery received from a supplier.
                </p>
              </div>

              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Receipt Number *
                  </label>
                  <input
                    name="receipt_number"
                    value={form.receipt_number}
                    onChange={updateForm}
                    required
                    placeholder="e.g. GR-2026-001"
                    className={inputStyle}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Purchase Order *
                  </label>
                  <select
                    name="purchase_order_id"
                    value={form.purchase_order_id}
                    onChange={updateForm}
                    required
                    className={inputStyle}
                  >
                    <option value="">Select purchase order</option>
                    {purchaseOrders.map((order) => (
                      <option key={order.id} value={order.id}>
                        {order.po_number}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Supplier *
                  </label>
                  <select
                    name="supplier_id"
                    value={form.supplier_id}
                    onChange={updateForm}
                    required
                    className={inputStyle}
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
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Receipt Date *
                  </label>
                  <input
                    type="date"
                    name="receipt_date"
                    value={form.receipt_date}
                    onChange={updateForm}
                    required
                    className={inputStyle}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Total Received Quantity *
                  </label>
                  <input
                    type="number"
                    name="total_received_quantity"
                    value={form.total_received_quantity}
                    onChange={updateForm}
                    min="0"
                    step="0.01"
                    required
                    className={inputStyle}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    Status *
                  </label>
                  <select
                    name="status"
                    value={form.status}
                    onChange={updateForm}
                    className={inputStyle}
                  >
                    <option value="Pending">Pending</option>
                    <option value="Completed">Completed</option>
                    <option value="Partial">Partial</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Notes
                </label>
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={updateForm}
                  rows="3"
                  placeholder="Additional delivery information..."
                  className={inputStyle}
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Create Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
