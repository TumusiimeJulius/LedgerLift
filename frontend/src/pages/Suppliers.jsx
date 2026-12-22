
import { useEffect, useState } from 'react'
import {
  Plus,
  RefreshCw,
  Users,
  X,
  Search,
  Eye,
  Pencil,
  Power,
  Mail,
  Building2,
  Phone,
  MapPin,
  FileText,
} from 'lucide-react'
import api from '../services/api'

const EMPTY_FORM = {
  supplier_name: '',
  supplier_code: '',
  email: '',
  phone_number: '',
  address: '',
  tax_identification_number: '',
}

function Suppliers() {
  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [changingStatus, setChangingStatus] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showForm, setShowForm] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState(null)
  const [selectedSupplier, setSelectedSupplier] = useState(null)

  const [form, setForm] = useState({ ...EMPTY_FORM })

  const loadSuppliers = async () => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/suppliers/')
      setSuppliers(Array.isArray(response.data) ? response.data : [])
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to load suppliers. Check your backend connection.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSuppliers()
  }, [])

  const clearMessages = () => {
    setError('')
    setSuccess('')
  }

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  const openCreateForm = () => {
    clearMessages()
    setEditingSupplier(null)
    setForm({ ...EMPTY_FORM })
    setShowDetails(false)
    setShowForm(true)
  }

  const openEditForm = (supplier) => {
    clearMessages()
    setEditingSupplier(supplier)

    setForm({
      supplier_name: supplier.supplier_name || '',
      supplier_code: supplier.supplier_code || '',
      email: supplier.email || '',
      phone_number: supplier.phone_number || '',
      address: supplier.address || '',
      tax_identification_number:
        supplier.tax_identification_number || '',
    })

    setShowDetails(false)
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingSupplier(null)
    setForm({ ...EMPTY_FORM })
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!form.supplier_name.trim() || !form.supplier_code.trim()) {
      setError('Supplier name and supplier code are required.')
      return
    }

    setSaving(true)
    clearMessages()

    const payload = {
      supplier_name: form.supplier_name.trim(),
      supplier_code: form.supplier_code.trim(),
      email: form.email.trim() || null,
      phone_number: form.phone_number.trim() || null,
      address: form.address.trim() || null,
      tax_identification_number:
        form.tax_identification_number.trim() || null,
    }

    try {
      if (editingSupplier) {
        await api.put(`/suppliers/${editingSupplier.id}`, payload)
        setSuccess('Supplier updated successfully.')
      } else {
        await api.post('/suppliers/', payload)
        setSuccess('Supplier created successfully.')
      }

      closeForm()
      await loadSuppliers()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        `Unable to ${editingSupplier ? 'update' : 'create'} supplier. Check the information.`
      )
    } finally {
      setSaving(false)
    }
  }

  const viewSupplier = async (supplier) => {
    clearMessages()

    try {
      const response = await api.get(`/suppliers/${supplier.id}`)
      setSelectedSupplier(response.data)
      setShowDetails(true)
      setShowForm(false)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to retrieve supplier details.'
      )
    }
  }

  const toggleSupplierStatus = async (supplier) => {
    const nextStatus = !supplier.is_active

    const confirmed = window.confirm(
      `Are you sure you want to ${nextStatus ? 'activate' : 'deactivate'} ${supplier.supplier_name}?`
    )

    if (!confirmed) return

    clearMessages()
    setChangingStatus(supplier.id)

    try {
      const response = await api.patch(
        `/suppliers/${supplier.id}/status`,
        { is_active: nextStatus }
      )

      setSuppliers((previous) =>
        previous.map((item) =>
          item.id === supplier.id ? response.data : item
        )
      )

      setSuccess(
        `${supplier.supplier_name} has been ${nextStatus ? 'activated' : 'deactivated'} successfully.`
      )

      if (selectedSupplier?.id === supplier.id) {
        setSelectedSupplier(response.data)
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to change supplier status.'
      )
    } finally {
      setChangingStatus(null)
    }
  }

  const filteredSuppliers = suppliers.filter((supplier) => {
    const query = search.toLowerCase()

    const matchesSearch = [
      supplier.supplier_name,
      supplier.supplier_code,
      supplier.email,
      supplier.phone_number,
      supplier.tax_identification_number,
    ].some((value) =>
      String(value || '').toLowerCase().includes(query)
    )

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && supplier.is_active) ||
      (statusFilter === 'inactive' && !supplier.is_active)

    return matchesSearch && matchesStatus
  })

  const inputClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  const formFields = [
    ['supplier_name', 'Supplier Name', 'Enter supplier name', true],
    ['supplier_code', 'Supplier Code', 'Enter supplier code', true],
    ['email', 'Email Address', 'supplier@example.com', false],
    ['phone_number', 'Phone Number', '+256...', false],
    ['address', 'Address', 'Supplier address', false],
    [
      'tax_identification_number',
      'Tax Identification Number',
      'Enter TIN',
      false,
    ],
  ]

  return (
    <div>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Supplier Management
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Register, update, review and manage suppliers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadSuppliers}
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
            New Supplier
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss error">
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          <span>{success}</span>
          <button onClick={() => setSuccess('')} aria-label="Dismiss success">
            <X size={17} />
          </button>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Total suppliers</p>
            <Users size={19} className="text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {suppliers.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Active suppliers</p>
            <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-green-600">
            {suppliers.filter((supplier) => supplier.is_active).length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Inactive suppliers</p>
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-600">
            {suppliers.filter((supplier) => !supplier.is_active).length}
          </p>
        </div>
      </div>

      {showForm && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {editingSupplier ? 'Update Supplier' : 'Register New Supplier'}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {editingSupplier
                  ? 'Edit the supplier information below.'
                  : 'Enter the supplier details to register a new supplier.'}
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
              {formFields.map(([name, label, placeholder, required]) => (
                <div key={name}>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {label}
                    {required && <span className="ml-1 text-red-500">*</span>}
                  </label>

                  <input
                    name={name}
                    value={form[name]}
                    onChange={handleChange}
                    required={required}
                    type={name === 'email' ? 'email' : 'text'}
                    placeholder={placeholder}
                    maxLength={name === 'supplier_name' ? 200 : undefined}
                    className={inputClass}
                  />
                </div>
              ))}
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
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : editingSupplier
                    ? 'Save Changes'
                    : 'Create Supplier'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showDetails && selectedSupplier && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Supplier Details
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Complete registered supplier information.
              </p>
            </div>

            <button
              onClick={() => setShowDetails(false)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Close details"
            >
              <X size={20} />
            </button>
          </div>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-xl font-bold text-slate-900">
                {selectedSupplier.supplier_name}
              </h4>
              <p className="mt-1 text-sm text-slate-500">
                Code: {selectedSupplier.supplier_code}
              </p>
            </div>

            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                selectedSupplier.is_active
                  ? 'bg-green-50 text-green-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {selectedSupplier.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              [Mail, 'Email Address', selectedSupplier.email],
              [Phone, 'Phone Number', selectedSupplier.phone_number],
              [MapPin, 'Address', selectedSupplier.address],
              [
                FileText,
                'Tax Identification Number',
                selectedSupplier.tax_identification_number,
              ],
              [Building2, 'Supplier ID', selectedSupplier.id],
              [
                FileText,
                'Date Registered',
                selectedSupplier.created_at
                  ? new Date(selectedSupplier.created_at).toLocaleDateString()
                  : '-',
              ],
            ].map(([Icon, label, value]) => (
              <div key={label} className="rounded-lg bg-slate-50 p-4">
                <div className="mb-2 flex items-center gap-2 text-slate-500">
                  <Icon size={16} />
                  <span className="text-xs font-medium">{label}</span>
                </div>
                <p className="break-words text-sm font-semibold text-slate-800">
                  {value || '-'}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              onClick={() => toggleSupplierStatus(selectedSupplier)}
              disabled={changingStatus === selectedSupplier.id}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              {changingStatus === selectedSupplier.id
                ? 'Updating...'
                : selectedSupplier.is_active
                  ? 'Deactivate Supplier'
                  : 'Activate Supplier'}
            </button>

            <button
              onClick={() => openEditForm(selectedSupplier)}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Pencil size={15} />
              Edit Supplier
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-center">
          <div>
            <h3 className="font-bold text-slate-900">All Suppliers</h3>
            <p className="mt-1 text-xs text-slate-500">
              Supplier records retrieved from the backend.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search suppliers..."
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:w-64"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-4 font-medium">Supplier Name</th>
                <th className="px-5 py-4 font-medium">Supplier Code</th>
                <th className="px-5 py-4 font-medium">Email</th>
                <th className="px-5 py-4 font-medium">Phone Number</th>
                <th className="px-5 py-4 font-medium">TIN</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 text-right font-medium">Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-slate-500">
                    Loading suppliers...
                  </td>
                </tr>
              ) : filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-slate-500">
                    <Users size={28} className="mx-auto mb-2 text-slate-300" />
                    No suppliers found.
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((supplier) => (
                  <tr
                    key={supplier.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-4 font-semibold text-slate-800">
                      {supplier.supplier_name}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {supplier.supplier_code}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {supplier.email || '-'}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {supplier.phone_number || '-'}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {supplier.tax_identification_number || '-'}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          supplier.is_active
                            ? 'bg-green-50 text-green-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {supplier.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => viewSupplier(supplier)}
                          title="View supplier"
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <Eye size={17} />
                        </button>

                        <button
                          onClick={() => openEditForm(supplier)}
                          title="Edit supplier"
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          onClick={() => toggleSupplierStatus(supplier)}
                          disabled={changingStatus === supplier.id}
                          title={
                            supplier.is_active
                              ? 'Deactivate supplier'
                              : 'Activate supplier'
                          }
                          className={`rounded-lg p-2 disabled:opacity-50 ${
                            supplier.is_active
                              ? 'text-slate-500 hover:bg-red-50 hover:text-red-600'
                              : 'text-green-600 hover:bg-green-50'
                          }`}
                        >
                          <Power size={17} />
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
          Showing {filteredSuppliers.length} of {suppliers.length} suppliers
        </div>
      </div>
    </div>
  )
}

export default Suppliers
