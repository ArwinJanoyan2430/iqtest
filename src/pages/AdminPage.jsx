import { useEffect, useState } from 'react'
import AdminParticipants from './AdminParticipants.jsx'
import { supabase } from '../lib/supabase.js'

export default function AdminPage() {
  const [session, setSession] = useState(null)
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('admin123')
  const [loading, setLoading] = useState(true)
  const [signingIn, setSigningIn] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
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
    <section className="flex h-full min-h-0 w-full items-stretch justify-center">
      <div className="relative flex h-full min-h-0 w-full max-w-[920px] items-stretch justify-center overflow-hidden bg-white min-[700px]:rounded-[20px] min-[700px]:border min-[700px]:border-[#e6e9ef] min-[700px]:shadow-[0_14px_44px_#17243b12]">
        <div className="flex h-full min-h-0 w-full flex-col items-center justify-center overflow-hidden px-6 py-8 text-center">
          {loading ? (
            <p className="text-sm text-slate-500">Checking administrator session…</p>
          ) : (
            <>
              <h1 className="mb-1.5 text-[clamp(28px,6vw,36px)] font-bold tracking-[.5px]">ADMIN</h1>
              <p className="mb-8 text-[clamp(15px,3.8vw,17px)] leading-[1.5] text-[#333]">Admin access only. Sign in to continue.</p>
              <form className="flex w-full max-w-[320px] flex-col text-left min-[700px]:max-w-[360px]" onSubmit={handleSubmit}>
                <label className="mb-1.5 ml-px text-[15px] font-bold" htmlFor="admin-username">Username</label>
                <input className="min-h-11 w-full rounded-full border border-[#75808b] bg-white px-3.5 py-2 text-base text-[#222] outline-none focus:border-[#064db5] focus:shadow-[0_0_0_2px_#064db522]" id="admin-username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
                <label className="mt-5 mb-1.5 ml-px text-[15px] font-bold" htmlFor="admin-password">Password</label>
                <input className="min-h-11 w-full rounded-full border border-[#75808b] bg-white px-3.5 py-2 text-base text-[#222] outline-none focus:border-[#064db5] focus:shadow-[0_0_0_2px_#064db522]" id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
                {errorMessage && <p role="alert" className="mt-3 text-sm text-red-700">{errorMessage}</p>}
                <button className="mt-[22px] min-h-12 cursor-pointer rounded-full border-0 bg-[#064db5] text-[15px] font-bold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60" type="submit" disabled={signingIn}>{signingIn ? 'SIGNING IN…' : 'LOGIN'}</button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
