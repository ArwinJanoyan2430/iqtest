import { useEffect, useState } from 'react'
import AdminParticipants from './AdminParticipants.jsx'
import { supabase } from '../lib/supabase.js'

export default function AdminPage() {
  const [session, setSession] = useState(null)
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('admin123')
  const [loading, setLoading] = useState(Boolean(supabase))
  const [signingIn, setSigningIn] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (!supabase) {
      return undefined
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setErrorMessage(error.message)
      setSession(data?.session ?? null)
      setLoading(false)
    })

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession)
    })

    return () => authListener.subscription.unsubscribe()
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    if (!supabase) {
      setErrorMessage('Supabase is not configured. Check your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
      return
    }
    if (username.trim().toLowerCase() !== 'admin') {
      setErrorMessage('Invalid username or password.')
      return
    }

    setSigningIn(true)
    setErrorMessage('')
    const adminEmail = import.meta.env.VITE_SUPABASE_ADMIN_EMAIL || 'admin@iqtest.local'
    const { data, error } = await supabase.auth.signInWithPassword({ email: adminEmail, password })
    setSigningIn(false)

    if (error) {
      const message = error.message.toLowerCase()
      if (message.includes('email not confirmed')) {
        setErrorMessage('Confirm the admin account in Supabase Authentication, then try again.')
      } else if (message.includes('invalid login credentials')) {
        setErrorMessage('Supabase could not find a matching admin account/password. Create or confirm the mapped Auth account, then set its password to match this form.')
      } else {
        setErrorMessage(error.message)
      }
      return
    }
    if (data.user?.app_metadata?.role !== 'admin') {
      await supabase.auth.signOut()
      setErrorMessage('This account does not have administrator access.')
      return
    }

    setSession(data.session)
  }

  async function handleSignOut() {
    await supabase?.auth.signOut()
    setSession(null)
  }

  if (session?.user?.app_metadata?.role === 'admin') {
    return <AdminParticipants onSignOut={handleSignOut} />
  }

  return (
    <section className="flex h-full min-h-0 w-full items-center justify-center px-4 py-5 sm:px-6">
      <div className="grid h-full min-h-0 w-full max-w-[1020px] overflow-hidden rounded-[28px] min-[760px]:max-h-[700px] min-[760px]:grid-cols-[.9fr_1.1fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#073c91] via-[#064db5] to-[#2875dc] p-10 text-white min-[760px]:flex lg:p-14">
          <div className="absolute -right-24 -top-20 h-72 w-72 rounded-full border border-white/10" />
          <div className="absolute -bottom-36 -left-24 h-96 w-96 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-lg font-black">IQ</div>
            <span className="text-sm font-bold tracking-[.18em]">IQ ASSESSMENT</span>
          </div>
          <div className="relative max-w-sm">
            <span className="mb-4 inline-flex rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-blue-50">ADMIN WORKSPACE</span>
            <h1 className="text-4xl font-bold leading-tight tracking-tight lg:text-[42px]">Manage assessments with confidence.</h1>
            <p className="mt-4 max-w-xs text-base leading-7 text-blue-100">Review participant progress and keep your assessment sessions organized.</p>
          </div>
          <p className="relative text-xs text-blue-100/80">Secure access for authorized administrators</p>
        </aside>
        <div className="flex min-h-0 w-full flex-col justify-center overflow-y-auto px-6 py-8 sm:px-12 min-[760px]:px-12 lg:px-20">
          {loading ? (
            <p className="text-center text-sm text-slate-500">Checking administrator session...</p>
          ) : (
            <div className="mx-auto w-full max-w-[390px]">
              <div className="mb-2 min-[760px]:hidden">
                <p className="text-xs font-bold tracking-[.16em] text-[#064db5] flex items-center justify-center">ADMIN WORKSPACE</p>
              </div>
              <div className="mb-8">
                <p className="mt-0 text-[14px] leading-6 text-slate-500 flex items-center justify-center">Enter your administrator credentials to continue.</p>
              </div>
              <form className="flex w-full flex-col" onSubmit={handleSubmit}>
                <label className="mb-2 text-sm font-semibold text-slate-700" htmlFor="admin-username">Username</label>
                <input className="min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 text-base text-slate-900 outline-none transition focus:border-[#064db5] focus:bg-white focus:ring-4 focus:ring-blue-100" id="admin-username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
                <label className="mb-2 mt-5 text-sm font-semibold text-slate-700" htmlFor="admin-password">Password</label>
                <input className="min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 text-base text-slate-900 outline-none transition focus:border-[#064db5] focus:bg-white focus:ring-4 focus:ring-blue-100" id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
                {errorMessage && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm leading-5 text-red-700">{errorMessage}</p>}
                <button className="mt-7 min-h-12 cursor-pointer rounded-xl border-0 bg-[#064db5] px-5 text-[15px] font-bold text-white shadow-lg shadow-blue-900/15 transition hover:bg-[#003f99] focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-wait disabled:opacity-60" type="submit" disabled={signingIn}>{signingIn ? 'Signing in...' : 'Sign in to admin'}</button>
              </form>
              <section className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-left" aria-labelledby="admin-guide-title">
                <h2 id="admin-guide-title" className="text-sm font-bold text-slate-900">How to use this website</h2>
                <ol className="mt-2 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-700">
                  <li><span className="font-semibold">Open an assessment:</span> sign in, choose Participants, then show the Timed or Untimed QR code to students.</li>
                  <li><span className="font-semibold">Have students begin:</span> each student opens the matching page and enters their School ID. An ID already used cannot start again.</li>
                  <li><span className="font-semibold">Monitor progress:</span> the Participants page updates with each student’s status and separates Timed and Untimed sessions.</li>
                  <li><span className="font-semibold">Review results:</span> open Analytics and select a completed subject to see item times and score. Timed answers that use the full 15 seconds are red.</li>
                  <li><span className="font-semibold">Google Sheets:</span> when a student finishes, the result is sent to the connected sheet automatically. In a completed report, you can use Send to Google Sheet below the item timings to restore a row if it was deleted; the page will say if the subject is already there or was sent.</li>
                  <li><span className="font-semibold">Remove a subject:</span> use Remove subject and select the subject under the correct mode; confirm to delete that mode’s sessions.</li>
                </ol>
              </section>
              <p className="mt-7 text-center text-xs text-slate-400">Authorized administrators only</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
