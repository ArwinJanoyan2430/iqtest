import { useEffect, useState } from 'react'
import MobileNav from '../components/mobileNav.jsx'
import AnalyticsPage from './AnalyticsPage.jsx'
import { supabase } from '../lib/supabase.js'

function ParticipantGroup({ title, sessions }) {
  const completeCount = sessions.filter((session) => session.status === 'complete').length

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-4">
      <div className="mb-1.5 flex items-center justify-between gap-1">
        <h2 className="text-xs font-bold text-slate-800 sm:text-sm">{title}</h2>
        <span className="text-[10px] text-slate-500 sm:text-xs">{completeCount}/{sessions.length} done</span>
      </div>
      <ol className="m-0 list-none space-y-0.5 p-0">
        {sessions.slice(0, 20).map((session) => (
          <li key={session.session_id} className="flex items-center gap-1.5 text-[10px] leading-tight sm:text-xs">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${session.status === 'complete' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
            <span className={`truncate ${session.status === 'complete' ? 'text-emerald-700' : 'text-slate-700'}`}>Subject {session.participant_id}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default function AdminParticipants({ onSignOut }) {
  const [activeTab, setActiveTab] = useState('participants')
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadSessions() {
      if (!supabase) {
        setLoadError('Supabase is not configured.')
        setLoading(false)
        return
      }
      const { data, error } = await supabase
        .from('assessment_sessions')
        .select('session_id, participant_id, mode, status, score, total_questions, answers, started_at, submitted_at')
        .order('started_at', { ascending: false })

      if (!isMounted) return
      if (error) setLoadError(error.message)
      else setSessions(data ?? [])
      setLoading(false)
    }

    loadSessions()
    return () => { isMounted = false }
  }, [])

  const timedSessions = sessions.filter((session) => session.mode === 'timed')
  const untimedSessions = sessions.filter((session) => session.mode === 'untimed')

  return (
    <section aria-label="Admin dashboard" className="relative flex h-full min-h-0 w-full items-stretch justify-center">
      <div className="relative flex h-full min-h-0 w-full max-w-[920px] flex-col items-center overflow-hidden bg-slate-50 px-4 pt-[clamp(32px,8vh,64px)] pb-[70px] text-slate-900 sm:px-7 min-[700px]:rounded-[20px] min-[700px]:border min-[700px]:border-slate-200 min-[700px]:shadow-[0_14px_44px_#17243b12]">
        <button className="absolute right-4 top-3 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 sm:right-6 sm:top-5 sm:px-3 sm:py-1.5 sm:text-xs" type="button" onClick={onSignOut}>Sign out</button>
        <div className="w-full max-w-[620px]">
          {activeTab === 'participants' ? (
            <>
              <header className="mb-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-[.14em] text-blue-700">Admin workspace</p>
                    <h1 className="text-lg font-bold tracking-tight sm:text-2xl">Participants</h1>
                  </div>
                  <button className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-white sm:text-xs" type="button" onClick={onSignOut}>Sign out</button>
                </div>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">Manage assessment links and review participant status.</p>
              </header>

              <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-4">
                <a href="/timed" className="flex min-h-11 items-center justify-between rounded-xl bg-[#064db5] px-3 text-xs font-bold text-white shadow-sm transition hover:bg-blue-800 sm:px-4 sm:text-sm">
                  <span>Timed assessment</span><span aria-hidden="true">↗</span>
                </a>
                <a href="/untimed" className="flex min-h-11 items-center justify-between rounded-xl bg-slate-800 px-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-700 sm:px-4 sm:text-sm">
                  <span>Untimed assessment</span><span aria-hidden="true">↗</span>
                </a>
              </div>

              {loading ? (
                <p className="py-5 text-center text-sm text-slate-500">Loading participant sessions…</p>
              ) : loadError ? (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</p>
              ) : sessions.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white p-4 text-center text-sm text-slate-600">No assessment sessions yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                  <ParticipantGroup title="Timed" sessions={timedSessions} />
                  <ParticipantGroup title="Untimed" sessions={untimedSessions} />
                </div>
              )}

              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[10px] text-slate-500 sm:text-xs">
                <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-500" />Completed</span>
                <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-slate-300" />In progress</span>
              </div>
            </>
          ) : (
            <AnalyticsPage sessions={sessions} loading={loading} error={loadError} />
          )}
        </div>
        <MobileNav active={activeTab} onChange={setActiveTab} />
      </div>
    </section>
  )
}
