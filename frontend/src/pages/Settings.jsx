
import { useState, useEffect, useCallback } from 'react'
import {
  Settings as SettingsIcon,
  User,
  Bell,
  Shield,
  Lock,
  Save,
  RefreshCw,
  Eye,
  EyeOff,
  CheckCircle,
} from 'lucide-react'
import api from '../services/api'

const DEFAULT_PREFERENCES = {
  emailNotifications: true,
  systemNotifications: true,
  discrepancyAlerts: true,
  approvalAlerts: true,
  fraudAlerts: true,
}

const PREFERENCE_FIELDS = {
  emailNotifications: 'email_notifications',
  systemNotifications: 'system_notifications',
  discrepancyAlerts: 'discrepancy_alerts',
  approvalAlerts: 'approval_alerts',
  fraudAlerts: 'fraud_alerts',
}

function Settings() {
  const [profile, setProfile] = useState({
    name: '',
    email: '',
    organization: 'LedgerLift',
    role: '',
  })

  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES)

  const [security, setSecurity] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })

  const [showPasswords, setShowPasswords] = useState(false)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('success')
  const [activeTab, setActiveTab] = useState('Profile')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const showMessage = (text, type = 'success') => {
    setMessage(text)
    setMessageType(type)
  }

  const getErrorMessage = (error, fallback) => {
    const detail = error.response?.data?.detail

    if (typeof detail === 'string') return detail

    if (Array.isArray(detail)) {
      return detail.map((item) => item.msg).join(', ')
    }

    return fallback
  }

  const loadSettings = useCallback(async () => {
    setLoading(true)

    try {
      const [profileResponse, preferencesResponse] =
        await Promise.all([
          api.get('/users/me'),
          api.get('/users/me/preferences'),
        ])

      const user = profileResponse.data
      const savedPreferences = preferencesResponse.data

      setProfile({
        name: user.full_name || '',
        email: user.email || '',
        organization: 'LedgerLift',
        role: user.role || 'Finance User',
      })

      setPreferences({
        emailNotifications:
          savedPreferences.email_notifications,
        systemNotifications:
          savedPreferences.system_notifications,
        discrepancyAlerts:
          savedPreferences.discrepancy_alerts,
        approvalAlerts:
          savedPreferences.approval_alerts,
        fraudAlerts:
          savedPreferences.fraud_alerts,
      })
    } catch (error) {
      showMessage(
        getErrorMessage(error, 'Could not load account settings.'),
        'error'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const updateProfile = (field, value) => {
    setProfile((previous) => ({
      ...previous,
      [field]: value,
    }))
  }

  const updatePreference = (field) => {
    setPreferences((previous) => ({
      ...previous,
      [field]: !previous[field],
    }))
  }

  const handleProfileSave = async (event) => {
    event.preventDefault()
    setMessage('')
    setSaving(true)

    try {
      const response = await api.put('/users/me', {
        full_name: profile.name.trim(),
        email: profile.email.trim(),
      })

      setProfile((previous) => ({
        ...previous,
        name: response.data.full_name,
        email: response.data.email,
      }))

      showMessage('Profile updated successfully.')
    } catch (error) {
      showMessage(
        getErrorMessage(error, 'Failed to update profile.'),
        'error'
      )
    } finally {
      setSaving(false)
    }
  }

  const handlePreferencesSave = async () => {
    setMessage('')
    setSaving(true)

    try {
      const payload = {}

      Object.entries(PREFERENCE_FIELDS).forEach(
        ([frontendField, backendField]) => {
          payload[backendField] = preferences[frontendField]
        }
      )

      await api.put('/users/me/preferences', payload)

      showMessage('Notification preferences saved successfully.')
    } catch (error) {
      showMessage(
        getErrorMessage(
          error,
          'Failed to save notification preferences.'
        ),
        'error'
      )
    } finally {
      setSaving(false)
    }
  }

  const handlePasswordChange = async (event) => {
    event.preventDefault()
    setMessage('')

    if (
      !security.currentPassword ||
      !security.newPassword ||
      !security.confirmPassword
    ) {
      showMessage('Complete all password fields.', 'error')
      return
    }

    if (security.newPassword.length < 8) {
      showMessage(
        'Your new password must contain at least 8 characters.',
        'error'
      )
      return
    }

    if (security.newPassword !== security.confirmPassword) {
      showMessage('The new passwords do not match.', 'error')
      return
    }

    setSaving(true)

    try {
      const response = await api.put('/users/me/password', {
        current_password: security.currentPassword,
        new_password: security.newPassword,
      })

      setSecurity({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      })

      showMessage(
        response.data.message || 'Password updated successfully.'
      )
    } catch (error) {
      showMessage(
        getErrorMessage(error, 'Failed to update password.'),
        'error'
      )
    } finally {
      setSaving(false)
    }
  }

  const tabs = [
    { name: 'Profile', icon: User },
    { name: 'Notifications', icon: Bell },
    { name: 'Security', icon: Shield },
  ]

  const notificationOptions = [
    {
      key: 'emailNotifications',
      title: 'Email notifications',
      description: 'Receive system updates through email.',
    },
    {
      key: 'systemNotifications',
      title: 'System notifications',
      description: 'Receive notifications inside LedgerLift.',
    },
    {
      key: 'discrepancyAlerts',
      title: 'Discrepancy alerts',
      description: 'Get notified when financial discrepancies are identified.',
    },
    {
      key: 'approvalAlerts',
      title: 'Approval alerts',
      description: 'Receive updates about pending and completed approvals.',
    },
    {
      key: 'fraudAlerts',
      title: 'Fraud alerts',
      description: 'Receive alerts when suspicious activity is detected.',
    },
  ]

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-slate-500">
        <RefreshCw size={20} className="animate-spin" />
        Loading account settings...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your LedgerLift profile, notifications and security preferences.
        </p>
      </div>

      {message && (
        <div className={`flex items-start gap-2 rounded-lg border p-4 text-sm ${
          messageType === 'error'
            ? 'border-red-200 bg-red-50 text-red-800'
            : 'border-blue-200 bg-blue-50 text-blue-800'
        }`}>
          <CheckCircle size={18} className="mt-0.5 shrink-0" />
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className="h-fit rounded-xl border border-slate-200 bg-white p-3">
          <div className="mb-3 flex items-center gap-3 border-b border-slate-100 px-3 py-4">
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
              <SettingsIcon size={21} />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">
                Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Account configuration
              </p>
            </div>
          </div>

          <div className="space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon

              return (
                <button
                  key={tab.name}
                  onClick={() => {
                    setActiveTab(tab.name)
                    setMessage('')
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition ${
                    activeTab === tab.name
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon size={18} />
                  {tab.name}
                </button>
              )
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-3">
          {activeTab === 'Profile' && (
            <form onSubmit={handleProfileSave} className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Profile Settings
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Manage your account information.
                </p>
              </div>

              <div className="flex items-center gap-4 rounded-lg bg-slate-50 p-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-xl font-bold text-white">
                  {profile.name.charAt(0).toUpperCase() || 'A'}
                </div>

                <div>
                  <p className="font-semibold text-slate-900">
                    {profile.name || 'Administrator'}
                  </p>
                  <p className="text-sm text-slate-500">
                    {profile.role}
                  </p>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={profile.name}
                    onChange={(event) =>
                      updateProfile('name', event.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Enter your full name"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={profile.email}
                    onChange={(event) =>
                      updateProfile('email', event.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Enter your email"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Organization
                  </label>
                  <input
                    type="text"
                    value={profile.organization}
                    disabled
                    className="w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2.5 text-slate-500 outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-5">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Save size={17} />
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'Notifications' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Notification Preferences
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Choose which alerts you want to receive.
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {notificationOptions.map((option) => (
                  <div
                    key={option.key}
                    className="flex items-center justify-between gap-4 py-5"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {option.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {option.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={preferences[option.key]}
                      onClick={() => updatePreference(option.key)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                        preferences[option.key]
                          ? 'bg-blue-600'
                          : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
                          preferences[option.key]
                            ? 'left-6'
                            : 'left-1'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-5">
                <button
                  onClick={handlePreferencesSave}
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Save size={17} />
                  {saving ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'Security' && (
            <form onSubmit={handlePasswordChange} className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Security Settings
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Manage your account security.
                </p>
              </div>

              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <div className="flex gap-3">
                  <Lock size={20} className="shrink-0 text-blue-600" />
                  <div>
                    <p className="text-sm font-semibold text-blue-900">
                      Password management
                    </p>
                    <p className="mt-1 text-xs leading-5 text-blue-800">
                      Your password is securely updated through the LedgerLift backend after verifying your current password.
                    </p>
                  </div>
                </div>
              </div>

              {[
                {
                  key: 'currentPassword',
                  label: 'Current Password',
                },
                {
                  key: 'newPassword',
                  label: 'New Password',
                },
                {
                  key: 'confirmPassword',
                  label: 'Confirm New Password',
                },
              ].map((field) => (
                <div key={field.key}>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    {field.label}
                  </label>

                  <div className="relative">
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      required
                      minLength={
                        field.key === 'currentPassword' ? undefined : 8
                      }
                      value={security[field.key]}
                      onChange={(event) =>
                        setSecurity((previous) => ({
                          ...previous,
                          [field.key]: event.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-12 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      placeholder={field.label}
                    />

                    <button
                      type="button"
                      onClick={() => setShowPasswords(!showPasswords)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Toggle password visibility"
                    >
                      {showPasswords ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </div>
              ))}

              <div className="flex justify-end border-t border-slate-100 pt-5">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Lock size={17} />
                  {saving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
        <div className="flex items-start gap-3">
          <RefreshCw size={19} className="mt-0.5 text-slate-500" />
          <div>
            <h3 className="text-sm font-semibold text-slate-800">
              Settings integration status
            </h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Profile, notification preferences and password management are connected to the LedgerLift backend.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Settings
