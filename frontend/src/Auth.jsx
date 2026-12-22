
import { useState, useEffect } from 'react'
import PhoneInput from 'react-phone-number-input'
import 'react-phone-number-input/style.css'
import { GoogleLogin } from '@react-oauth/google'
import {
  Wallet,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  MessageCircle,
  KeyRound,
  CheckCircle,
} from 'lucide-react'

export default function Auth({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    code: '',
    new_password: '',
    confirm_new_password: '',
  })

  useEffect(() => {
    if (countdown <= 0) return

    const timer = setTimeout(() => {
      setCountdown((previous) => Math.max(previous - 1, 0))
    }, 1000)

    return () => clearTimeout(timer)
  }, [countdown])

  const update = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }))
    setError('')
    setMessage('')
  }

  const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white py-3 pl-11 pr-11 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  const iconClass = 'absolute left-3.5 top-3.5 text-slate-400'

  const request = async (path, data) => {
    const response = await fetch(
      `${import.meta.env.VITE_API_BASE_URL}${path}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }
    )

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.detail || 'Request failed.')
    }

    return result
  }

  const handleGoogleSuccess = async (credentialResponse) => {
    if (!credentialResponse?.credential) {
      setError('Google authentication did not return a valid credential.')
      return
    }

    setError('')
    setMessage('')
    setLoading(true)

    try {
      const result = await request('/auth/google', {
        credential: credentialResponse.credential,
      })

      localStorage.setItem('access_token', result.access_token)

      if (onAuthenticated) {
        onAuthenticated()
      }
    } catch (err) {
      setError(err.message || 'Google sign-in failed.')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleError = () => {
    setError('Google sign-in was unsuccessful. Please try again.')
  }

  const handleResendVerification = async () => {
    if (!form.email) {
      setError('Please enter your registered email address.')
      return
    }

    setError('')
    setMessage('')
    setResending(true)

    try {
      const result = await request('/auth/resend-verification', {
        email: form.email,
      })

      setMessage(result.message)
      setCountdown(60)
    } catch (err) {
      setError(err.message || 'Unable to resend verification code.')
    } finally {
      setResending(false)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)

    try {
      if (mode === 'forgot') {
        const result = await request('/auth/forgot-password', {
          email: form.email,
        })

        setForm((previous) => ({
          ...previous,
          code: '',
          new_password: '',
          confirm_new_password: '',
        }))

        setMessage(result.message)
        setMode('reset')
        return
      }

      if (mode === 'reset') {
        if (form.new_password !== form.confirm_new_password) {
          throw new Error('New passwords do not match.')
        }

        const result = await request('/auth/reset-password', {
          email: form.email,
          code: form.code,
          new_password: form.new_password,
        })

        setMessage(result.message)
        setMode('login')

        setForm((previous) => ({
          ...previous,
          password: '',
          code: '',
          new_password: '',
          confirm_new_password: '',
        }))

        return
      }

      if (mode === 'register') {
        if (form.password !== form.confirm_password) {
          throw new Error('Passwords do not match.')
        }

        if (!phone) {
          throw new Error('Please enter your phone number.')
        }

        const result = await request('/auth/register', {
          full_name: form.full_name,
          email: form.email,
          phone_number: phone,
          password: form.password,
        })

        setMessage(result.message)
        setMode('verify-email')
        setCountdown(0)
        return
      }

      if (mode === 'verify-email') {
        const result = await request('/auth/verify-email', {
          email: form.email,
          code: form.code,
        })

        setMessage(result.message)
        setMode('login')
        setCountdown(0)
        return
      }

      if (mode === 'login') {
        const body = new URLSearchParams()
        body.append('username', form.email)
        body.append('password', form.password)

        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/auth/login`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body,
          }
        )

        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.detail || 'Login failed.')
        }

        localStorage.setItem('access_token', result.access_token)

        if (onAuthenticated) {
          onAuthenticated()
        }
      }
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  const changeMode = (nextMode) => {
    setMode(nextMode)
    setError('')
    setMessage('')
    setShowPassword(false)
    setShowConfirmPassword(false)
  }

  const heading = {
    login: 'Welcome back',
    register: 'Create your account',
    'verify-email': 'Verify your email',
    forgot: 'Forgot your password?',
    reset: 'Create a new password',
  }

  const description = {
    login: 'Sign in to your LedgerLift workspace.',
    register: 'Create an account to access intelligent financial management.',
    'verify-email': 'Enter the verification code sent to your email.',
    forgot: 'Enter your registered email address. We will send you a password reset code.',
    reset: 'Enter the verification code and choose a secure new password.',
  }

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10">

      {/* Silent background video */}
      <video
        className="absolute inset-0 -z-20 h-full w-full object-cover"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
      >
        <source
          src="/ledgerlift-background.mp4"
          type="video/mp4"
        />
      </video>

      {/* Dark overlay */}
      <div className="absolute inset-0 -z-10 bg-slate-950/65" />

      {/* Authentication panel */}
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/30 bg-white/95 p-7 shadow-2xl backdrop-blur-md sm:p-9">

        {/* Branding */}
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg">
            <Wallet size={28} />
          </div>

          <h1 className="text-2xl font-bold text-slate-900">
            LedgerLift
          </h1>

          <p className="mt-1 text-xs font-medium tracking-wider text-slate-500">
            INTELLIGENT FINANCIAL MANAGEMENT
          </p>
        </div>

        {/* Back button */}
        {mode !== 'login' && mode !== 'register' && (
          <button
            type="button"
            onClick={() => changeMode('login')}
            className="mb-5 flex items-center gap-2 text-sm text-slate-500 transition hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to login
          </button>
        )}

        {/* Forgot password illustration */}
        {(mode === 'forgot' || mode === 'reset') && (
          <div className="mb-5 flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              {mode === 'forgot'
                ? <KeyRound size={27} />
                : <ShieldCheck size={27} />}
            </div>
          </div>
        )}

        <h2 className="text-xl font-bold text-slate-900">
          {heading[mode]}
        </h2>

        <p className="mb-6 mt-2 text-sm leading-relaxed text-slate-500">
          {description[mode]}
        </p>

        {/* Google sign-in and registration */}
        {(mode === 'login' || mode === 'register') && (
          <>
            <div className="mb-5 flex justify-center">
              <div className="w-full">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                  text="continue_with"
                  shape="rectangular"
                  theme="outline"
                  size="large"
                  width="100%"
                  useOneTap={false}
                />
              </div>
            </div>

            <div className="mb-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium text-slate-400">
                OR CONTINUE WITH EMAIL
              </span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
          </>
        )}

        {/* Authentication form */}
        <form onSubmit={handleSubmit} className="space-y-4">

          {mode === 'register' && (
            <>
              <div className="relative">
                <User size={18} className={iconClass} />
                <input
                  required
                  minLength={2}
                  maxLength={150}
                  autoComplete="name"
                  className={inputClass}
                  placeholder="Full name"
                  value={form.full_name}
                  onChange={(e) => update('full_name', e.target.value)}
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Phone number
                </label>

                <div className="rounded-lg border border-slate-300 px-3 py-3 focus-within:border-blue-500">
                  <PhoneInput
                    international
                    defaultCountry="UG"
                    countryCallingCodeEditable={false}
                    value={phone}
                    onChange={setPhone}
                    placeholder="Enter phone number"
                  />
                </div>
              </div>
            </>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'forgot' || mode === 'reset') && (
            <div className="relative">
              <Mail size={18} className={iconClass} />
              <input
                required
                type="email"
                autoComplete="email"
                className={inputClass}
                placeholder="Email address"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                disabled={mode === 'reset'}
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <div className="relative">
              <Lock size={18} className={iconClass} />
              <input
                required
                minLength={8}
                maxLength={128}
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className={inputClass}
                placeholder="Password"
                value={form.password}
                onChange={(e) => update('password', e.target.value)}
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-slate-400"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          )}

          {mode === 'register' && (
            <div className="relative">
              <Lock size={18} className={iconClass} />
              <input
                required
                minLength={8}
                maxLength={128}
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className={inputClass}
                placeholder="Confirm password"
                value={form.confirm_password}
                onChange={(e) => update('confirm_password', e.target.value)}
              />

              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-3 text-slate-400"
              >
                {showConfirmPassword
                  ? <EyeOff size={18} />
                  : <Eye size={18} />}
              </button>
            </div>
          )}

          {(mode === 'verify-email' || mode === 'reset') && (
            <div className="relative">
              <ShieldCheck size={18} className={iconClass} />
              <input
                required
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                className={inputClass}
                placeholder="Six-digit verification code"
                value={form.code}
                onChange={(e) => update('code', e.target.value)}
              />
            </div>
          )}

          {mode === 'reset' && (
            <>
              <div className="relative">
                <Lock size={18} className={iconClass} />
                <input
                  required
                  minLength={8}
                  maxLength={128}
                  type="password"
                  className={inputClass}
                  placeholder="New password"
                  value={form.new_password}
                  onChange={(e) => update('new_password', e.target.value)}
                />
              </div>

              <div className="relative">
                <Lock size={18} className={iconClass} />
                <input
                  required
                  minLength={8}
                  maxLength={128}
                  type="password"
                  className={inputClass}
                  placeholder="Confirm new password"
                  value={form.confirm_new_password}
                  onChange={(e) => update('confirm_new_password', e.target.value)}
                />
              </div>
            </>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Please wait...' : {
              login: 'Sign in',
              register: 'Create account',
              'verify-email': 'Verify email',
              forgot: 'Send reset code',
              reset: 'Reset password',
            }[mode]}
          </button>
        </form>

        {/* Email verification resend */}
        {mode === 'verify-email' && (
          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resending || countdown > 0}
              className="text-sm font-medium text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-slate-400"
            >
              {resending
                ? 'Sending...'
                : countdown > 0
                  ? `Resend code in ${countdown}s`
                  : 'Resend verification code'}
            </button>
          </div>
        )}

        {/* Forgot password link */}
        {mode === 'login' && (
          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => changeMode('forgot')}
              className="text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              Forgot password?
            </button>
          </div>
        )}

        {/* Login and registration navigation */}
        {mode === 'login' && (
          <p className="mt-6 text-center text-sm text-slate-600">
            Don't have an account?{' '}
            <button
              type="button"
              onClick={() => changeMode('register')}
              className="font-semibold text-blue-600 hover:text-blue-700"
            >
              Register
            </button>
          </p>
        )}

        {mode === 'register' && (
          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => changeMode('login')}
              className="font-semibold text-blue-600 hover:text-blue-700"
            >
              Sign in
            </button>
          </p>
        )}

        {/* Support */}
        <div className="mt-7 border-t border-slate-100 pt-5 text-center">
          <a
            href="https://wa.me/256763077503"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 text-sm font-medium text-green-600 transition hover:text-green-700"
          >
            <MessageCircle size={17} />
            Contact Support on WhatsApp
          </a>
        </div>

        {/* Security footer */}
        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-400">
          <CheckCircle size={15} />
          Secure financial workspace
        </div>
      </div>
    </div>
  )
}
