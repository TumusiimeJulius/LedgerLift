
import { useEffect, useState, useCallback } from 'react'
import {
  Upload,
  RefreshCw,
  FileText,
  X,
  BrainCircuit,
  CheckCircle,
  AlertCircle,
  Eye,
  Pencil,
  Trash2,
  Save,
} from 'lucide-react'
import api from '../services/api'
import {
  publishFinancialChange,
  subscribeFinancialChanges,
} from '../services/financialSync'

export default function AIInvoiceUnderstanding() {
  const [documents, setDocuments] = useState([])
  const [invoices, setInvoices] = useState([])
  const [selectedFile, setSelectedFile] = useState(null)
  const [invoiceId, setInvoiceId] = useState('')
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [selectedDocument, setSelectedDocument] = useState(null)
  const [editingDocument, setEditingDocument] = useState(null)
  const [editInvoiceId, setEditInvoiceId] = useState('')
  const [replacementFile, setReplacementFile] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const [documentsResponse, invoicesResponse] = await Promise.all([
        api.get('/documents/'),
        api.get('/invoices/'),
      ])

      setDocuments(documentsResponse.data || [])
      setInvoices(invoicesResponse.data || [])
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Could not load invoice documents. Please check your connection.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()

    const unsubscribe = subscribeFinancialChanges(({ modules = [] }) => {
      const relevantModules = [
        'all',
        'documents',
        'invoices',
        'suppliers',
        'purchaseOrders',
        'goodsReceipts',
        'payments',
        'reconciliation',
        'reconciliations',
      ]

      if (modules.some((module) => relevantModules.includes(module))) {
        loadData()
      }
    })

    return unsubscribe
  }, [loadData])

  const validateFile = (file) => {
    if (!file) return 'Please select a document.'

    const allowedTypes = [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ]

    if (!allowedTypes.includes(file.type)) {
      return 'Please upload a PDF, PNG, JPG, DOCX, or XLSX file.'
    }

    if (file.size > 20 * 1024 * 1024) {
      return 'The file must not exceed 20 MB.'
    }

    return ''
  }

  const handleUpload = async (event) => {
    event.preventDefault()

    const validationError = validateFile(selectedFile)

    if (validationError) {
      setError(validationError)
      return
    }

    const formData = new FormData()
    formData.append('file', selectedFile)

    if (invoiceId) {
      formData.append('invoice_id', invoiceId)
    }

    setUploading(true)
    setError('')
    setSuccess('')

    try {
      const response = await api.post('/documents/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      })

      setSuccess('Invoice uploaded and submitted for processing.')
      setSelectedFile(null)
      setInvoiceId('')
      setSelectedDocument(response.data || null)

      await loadData()

      publishFinancialChange([
        'documents',
        'aiInvoiceUnderstanding',
      ])
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Invoice upload failed. Please try again.'
      )
    } finally {
      setUploading(false)
    }
  }

  const openEdit = (document) => {
    setEditingDocument(document)
    setEditInvoiceId(
      document.invoice_id ? String(document.invoice_id) : ''
    )
    setReplacementFile(null)
    setError('')
    setSuccess('')
  }

  const handleUpdate = async (event) => {
    event.preventDefault()

    if (!editingDocument) return

    if (replacementFile) {
      const validationError = validateFile(replacementFile)

      if (validationError) {
        setError(validationError)
        return
      }
    }

    const formData = new FormData()

    // Send an empty value when unlinking an invoice.
    formData.append('invoice_id', editInvoiceId)

    if (replacementFile) {
      formData.append('file', replacementFile)
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const response = await api.put(
        `/documents/${editingDocument.id}`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      )

      setEditingDocument(null)
      setReplacementFile(null)
      setSelectedDocument((current) =>
        current?.id === editingDocument.id ? response.data : current
      )

      setSuccess(
        replacementFile
          ? 'Document updated and submitted for AI processing.'
          : 'Document details updated successfully.'
      )

      await loadData()

      publishFinancialChange([
        'documents',
        'invoices',
        'aiInvoiceUnderstanding',
      ])
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Could not update the document. Please try again.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (document) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${document.original_filename || document.filename}"? This will also delete the stored file.`
    )

    if (!confirmed) return

    setDeleting(document.id)
    setError('')
    setSuccess('')

    try {
      await api.delete(`/documents/${document.id}`)

      if (selectedDocument?.id === document.id) {
        setSelectedDocument(null)
      }

      if (editingDocument?.id === document.id) {
        setEditingDocument(null)
      }

      setSuccess('Document deleted successfully.')

      await loadData()

      publishFinancialChange([
        'documents',
        'invoices',
        'aiInvoiceUnderstanding',
      ])
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Could not delete the document. Please try again.'
      )
    } finally {
      setDeleting(null)
    }
  }

  const getInvoiceNumber = (id) => {
    const invoice = invoices.find(
      (item) => String(item.id) === String(id)
    )

    return invoice?.invoice_number || `Invoice #${id}`
  }

  const getStatusStyle = (status) => {
    const value = String(status || '').toLowerCase()

    if (value.includes('completed') || value.includes('success')) {
      return 'bg-green-100 text-green-700'
    }

    if (value.includes('failed') || value.includes('error')) {
      return 'bg-red-100 text-red-700'
    }

    if (value.includes('processing') || value.includes('pending')) {
      return 'bg-amber-100 text-amber-700'
    }

    return 'bg-gray-100 text-gray-700'
  }

  const extractedData = selectedDocument?.extracted_data

  const extractedEntries =
    extractedData && typeof extractedData === 'object'
      ? Object.entries(extractedData)
      : []

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-6 w-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-gray-900">
              AI Invoice Understanding
            </h1>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Upload invoices and automatically extract important financial information.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <CheckCircle className="h-5 w-5 shrink-0" />
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Uploaded Documents</p>
            <FileText className="h-5 w-5 text-blue-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900">
            {documents.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Successfully Processed</p>
            <CheckCircle className="h-5 w-5 text-green-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900">
            {
              documents.filter((doc) =>
                String(doc.processing_status || '')
                  .toLowerCase()
                  .includes('completed')
              ).length
            }
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Processing Issues</p>
            <AlertCircle className="h-5 w-5 text-red-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900">
            {
              documents.filter((doc) =>
                String(doc.processing_status || '')
                  .toLowerCase()
                  .includes('failed')
              ).length
            }
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-gray-900">
            Upload Invoice Document
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Supported formats: PDF, PNG, JPG, DOCX and XLSX. Maximum size: 20 MB.
          </p>
        </div>

        <form onSubmit={handleUpload} className="space-y-4">
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 text-center hover:border-blue-400 hover:bg-blue-50">
            <Upload className="mb-3 h-9 w-9 text-blue-600" />
            <span className="font-medium text-gray-700">
              {selectedFile ? selectedFile.name : 'Click to select an invoice'}
            </span>
            <span className="mt-1 text-xs text-gray-500">
              PDF, PNG, JPG, DOCX or XLSX
            </span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx"
              className="hidden"
              onChange={(event) => {
                setSelectedFile(event.target.files?.[0] || null)
                setError('')
                setSuccess('')
              }}
            />
          </label>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Link to Existing Invoice (Optional)
            </label>
            <select
              value={invoiceId}
              onChange={(event) => setInvoiceId(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">No invoice selected</option>
              {invoices.map((invoice) => (
                <option key={invoice.id} value={invoice.id}>
                  {invoice.invoice_number}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {uploading ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Processing Document...
              </>
            ) : (
              <>
                <BrainCircuit className="h-4 w-4" />
                Upload and Understand Invoice
              </>
            )}
          </button>
        </form>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900">
            Uploaded Invoice Documents
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            View, update, replace or delete uploaded documents.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-3">Document</th>
                <th className="px-5 py-3">Invoice</th>
                <th className="px-5 py-3">Document Type</th>
                <th className="px-5 py-3">Processing Status</th>
                <th className="px-5 py-3">Uploaded</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {documents.map((document) => (
                <tr key={document.id} className="hover:bg-gray-50">
                  <td className="px-5 py-4 font-medium text-gray-900">
                    {document.original_filename || document.filename}
                  </td>
                  <td className="px-5 py-4 text-gray-600">
                    {document.invoice_id
                      ? getInvoiceNumber(document.invoice_id)
                      : 'Not linked'}
                  </td>
                  <td className="px-5 py-4 text-gray-600">
                    {document.document_type || 'Invoice'}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${getStatusStyle(
                        document.processing_status
                      )}`}
                    >
                      {document.processing_status || 'Unknown'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-gray-500">
                    {document.uploaded_at
                      ? new Date(document.uploaded_at).toLocaleDateString()
                      : '—'}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setSelectedDocument(document)}
                        title="View document"
                        className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      <button
                        onClick={() => openEdit(document)}
                        title="Edit document"
                        className="rounded-lg p-2 text-amber-600 hover:bg-amber-50"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>

                      <button
                        onClick={() => handleDelete(document)}
                        disabled={deleting === document.id}
                        title="Delete document"
                        className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        {deleting === document.id ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {!loading && documents.length === 0 && (
                <tr>
                  <td colSpan="6" className="px-5 py-10 text-center text-gray-500">
                    No invoice documents have been uploaded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingDocument && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h2 className="font-semibold text-gray-900">
                  Update Invoice Document
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Update its invoice link or replace the uploaded file.
                </p>
              </div>

              <button
                onClick={() => setEditingDocument(null)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="space-y-4 p-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Current Document
                </label>
                <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                  {editingDocument.original_filename ||
                    editingDocument.filename}
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Linked Invoice
                </label>
                <select
                  value={editInvoiceId}
                  onChange={(event) => setEditInvoiceId(event.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                >
                  <option value="">No invoice selected</option>
                  {invoices.map((invoice) => (
                    <option key={invoice.id} value={invoice.id}>
                      {invoice.invoice_number}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Replace Document (Optional)
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx"
                  onChange={(event) =>
                    setReplacementFile(event.target.files?.[0] || null)
                  }
                  className="w-full rounded-lg border border-gray-300 p-2 text-sm"
                />
                {replacementFile && (
                  <p className="mt-2 text-xs text-blue-600">
                    Selected: {replacementFile.name}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingDocument(null)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedDocument && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-gray-200 bg-white p-5">
              <div>
                <h2 className="font-semibold text-gray-900">
                  Extracted Invoice Information
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {selectedDocument.original_filename ||
                    selectedDocument.filename}
                </p>
              </div>

              <button
                onClick={() => setSelectedDocument(null)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <p className="text-sm font-medium text-gray-700">
                  Processing Status
                </p>
                <span
                  className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(
                    selectedDocument.processing_status
                  )}`}
                >
                  {selectedDocument.processing_status || 'Unknown'}
                </span>
              </div>

              {selectedDocument.processing_error && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {selectedDocument.processing_error}
                </div>
              )}

              <div>
                <h3 className="mb-3 font-semibold text-gray-900">
                  AI Extracted Data
                </h3>

                {extractedEntries.length > 0 ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {extractedEntries.map(([key, value]) => (
                      <div
                        key={key}
                        className="rounded-lg border border-gray-200 p-3"
                      >
                        <p className="text-xs capitalize text-gray-500">
                          {key.replaceAll('_', ' ')}
                        </p>
                        <p className="mt-1 break-words text-sm font-medium text-gray-900">
                          {typeof value === 'object'
                            ? JSON.stringify(value)
                            : String(value ?? 'Not available')}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">
                    No extracted information is available for this document.
                  </p>
                )}
              </div>

              <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800">
                AI-extracted information should be reviewed before it is used
                for financial decisions or payment authorization.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
