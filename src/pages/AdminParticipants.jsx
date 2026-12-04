import { useEffect, useState } from 'react'
import MobileNav from '../components/mobileNav.jsx'
import AnalyticsPage from './AnalyticsPage.jsx'
import { supabase } from '../lib/supabase.js'
import timedQr from '../assets/qr/timedQr.png'
import untimedQr from '../assets/qr/untimedQr.png'

function ParticipantGroup({ title, sessions }) {
  const sessionsByParticipant = new Map()
  sessions.forEach((session) => {
    const current = sessionsByParticipant.get(session.participant_id)
    if (!current || session.status === 'complete' || current.status !== 'complete') {
      sessionsByParticipant.set(session.participant_id, session)
    }
  })
  const uniqueSessions = [...sessionsByParticipant.values()]
  const subjectNumberByParticipant = new Map(uniqueSessions.map((session, index) => [session.participant_id, index + 1]))
  const completeCount = uniqueSessions.filter((session) => session.status === 'complete').length

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-4">
      <div className="mb-1.5 flex items-center justify-between gap-1">
        <h2 className="text-xs font-bold text-slate-800 sm:text-sm">{title}</h2>
        <span className="text-[10px] text-slate-500 sm:text-xs">{completeCount}/{uniqueSessions.length} done</span>
      </div>
      <ol className="m-0 list-none space-y-0.5 p-0">
        {uniqueSessions.map((session) => (
          <li key={session.session_id} className="flex justify-between items-center gap-1.5 text-[10px] leading-tight text-slate-700 sm:text-xs">
            <span className="truncate">Subject {subjectNumberByParticipant.get(session.participant_id)} (ID {session.participant_id})</span>
            <span aria-label={session.status === 'complete' ? 'Completed' : 'In progress'} className={`h-1.5 w-1.5 shrink-0 rounded-full ${session.status === 'complete' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
          </li>
        ))}
      </ol>
    </section>
  )
}

export default function AdminParticipants({ onSignOut }) {
  const [activeTab, setActiveTab] = useState('participants')
  const [qrMode, setQrMode] = useState(null)
  const [linkCopyMessage, setLinkCopyMessage] = useState('')
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [showRemoveDialog, setShowRemoveDialog] = useState(false)
  const [selectedParticipantId, setSelectedParticipantId] = useState('')
  const [selectedMode, setSelectedMode] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    let isMounted = true
    let initialLoad = true

    async function loadSessions() {
      if (!supabase) {
        setLoadError('Supabase is not configured.')
        setLoading(false)
        return
      }
      const { data, error } = await supabase
        .from('assessment_sessions')
        .select('session_id, participant_id, mode, status, score, total_questions, answers, started_at, submitted_at')
        .order('started_at', { ascending: true })

      if (!isMounted) return
      if (error) setLoadError(error.message)
      else {
        setLoadError('')
        setSessions(data ?? [])
      }
      if (initialLoad) {
        setLoading(false)
        initialLoad = false
      }
    }

    loadSessions()
    const refreshTimer = window.setInterval(loadSessions, 5000)
    return () => {
      isMounted = false
      window.clearInterval(refreshTimer)
    }
  }, [])

  useEffect(() => {
    if (!qrMode && !showRemoveDialog) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setQrMode(null)
        setShowRemoveDialog(false)
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [qrMode, showRemoveDialog])

  const timedSessions = sessions.filter((session) => session.mode === 'timed')
  const untimedSessions = sessions.filter((session) => session.mode === 'untimed')
  const subjectIds = [...new Set(sessions.map((session) => session.participant_id))]
  const timedSubjectNumberById = Object.fromEntries([...new Set(timedSessions.map((session) => session.participant_id))]
    .map((participantId, index) => [participantId, index + 1]))
  const untimedSubjectNumberById = Object.fromEntries([...new Set(untimedSessions.map((session) => session.participant_id))]
    .map((participantId, index) => [participantId, index + 1]))
  const selectedSubjectSessions = sessions.filter((session) => (
    session.participant_id === selectedParticipantId && session.mode === selectedMode
  ))

  async function deleteSubject() {
    if (!selectedParticipantId || !supabase) return
    setDeleting(true)
    setDeleteError('')
    const { error } = await supabase
      .from('assessment_sessions')
      .delete()
      .eq('participant_id', selectedParticipantId)
      .eq('mode', selectedMode)

    setDeleting(false)
    if (error) {
      setDeleteError(error.message)
      return
    }

    setSessions((currentSessions) => currentSessions.filter((session) => (
      session.participant_id !== selectedParticipantId || session.mode !== selectedMode
    )))
    setSelectedParticipantId('')
    setSelectedMode('')
    setShowRemoveDialog(false)
  }

  async function copyParticipantLink() {
    const link = `${window.location.origin}/${qrMode}`
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link)
      } else {
        const field = document.createElement('textarea')
        field.value = link
        field.setAttribute('readonly', '')
        field.style.position = 'fixed'
        field.style.opacity = '0'
        document.body.appendChild(field)
        field.select()
        const copied = document.execCommand('copy')
        field.remove()
        if (!copied) throw new Error('Clipboard copy failed')
      }
      setLinkCopyMessage('Link copied.')
    } catch {
      setLinkCopyMessage('Could not copy automatically. Select the link above and copy it.')
    }
  }

  return (
    <section aria-label="Admin dashboard" className="relative flex h-full min-h-0 w-full items-stretch justify-center">
      <div className="relative flex h-full min-h-0 w-full max-w-[920px] flex-col items-center overflow-hidden bg-slate-50 px-4 pt-[clamp(32px,8vh,64px)] pb-[70px] text-slate-900 sm:px-7 min-[700px]:rounded-[20px] min-[700px]:border min-[700px]:border-slate-200 min-[700px]:shadow-[0_14px_44px_#17243b12]">
        <div className="absolute left-4 right-4 top-3 flex items-center justify-between sm:left-6 sm:right-6 sm:top-5">
          <span className="text-[10px] font-bold tracking-[.12em] text-[#064db5] sm:text-xs">RAPID RESPONSE</span>
          <button className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 sm:px-3 sm:py-1.5 sm:text-xs" type="button" onClick={onSignOut}>Sign out</button>
        </div>
        <div className="flex min-h-0 w-full max-w-[620px] flex-1 flex-col">
          {activeTab === 'participants' ? (
            <>
              <header className="mb-3">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-[.14em] text-blue-700">Admin workspace</p>
                <div className="flex items-center justify-between gap-3">
                  <h1 className="text-lg font-bold tracking-tight sm:text-2xl">Participants</h1>
                  <button
                    type="button"
                    onClick={() => { setSelectedParticipantId(''); setSelectedMode(''); setDeleteError(''); setShowRemoveDialog(true) }}
                    disabled={subjectIds.length === 0 || loading}
                    className="shrink-0 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 sm:text-xs"
                  >
                    Remove subject
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">Manage assessment links and review participant status.</p>
              </header>

              <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-4">
                <button type="button" onClick={() => { setLinkCopyMessage(''); setQrMode('timed') }} className="flex min-h-11 items-center justify-between rounded-xl bg-[#064db5] px-3 text-xs font-bold text-white shadow-sm transition hover:bg-blue-800 sm:px-4 sm:text-sm">
                  <span>Timed assessment</span><span aria-hidden="true">QR</span>
                </button>
                <button type="button" onClick={() => { setLinkCopyMessage(''); setQrMode('untimed') }} className="flex min-h-11 items-center justify-between rounded-xl bg-slate-800 px-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-700 sm:px-4 sm:text-sm">
                  <span>Untimed assessment</span><span aria-hidden="true">QR</span>
                </button>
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
        {qrMode && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/55 p-5 backdrop-blur-[2px]"
            onMouseDown={(event) => { if (event.target === event.currentTarget) setQrMode(null) }}
          >
            <section role="dialog" aria-modal="true" aria-labelledby="assessment-qr-title" className="relative w-full max-w-[340px] rounded-3xl bg-white p-5 text-center shadow-2xl sm:p-6">
              <button type="button" aria-label="Close QR code" onClick={() => { setQrMode(null); setLinkCopyMessage('') }} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-lg text-slate-600 hover:bg-slate-200">×</button>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[.14em] text-blue-700">Participant link</p>
              <h2 id="assessment-qr-title" className="mb-1 text-xl font-bold text-slate-900">{qrMode === 'timed' ? 'Timed assessment' : 'Untimed assessment'}</h2>
              <p className="mb-4 text-sm text-slate-500">Scan this QR code to open the participant page.</p>
              <div className="mx-auto mb-4 w-full max-w-[230px] rounded-2xl border border-slate-200 bg-white p-2">
                <img className="block h-auto w-full" src={qrMode === 'timed' ? timedQr : untimedQr} alt={`${qrMode} assessment QR code`} />
              </div>
              <label className="mb-2 block text-left text-xs font-semibold text-slate-700" htmlFor="participant-link">Or copy the participant link</label>
              <div className="mb-2 flex gap-2">
                <input
                  id="participant-link"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-left text-xs text-slate-700"
                  type="text"
                  readOnly
                  value={`${window.location.origin}/${qrMode}`}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <button type="button" onClick={copyParticipantLink} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">Copy link</button>
              </div>
              {linkCopyMessage && <p role="status" className="mb-2 text-left text-xs text-emerald-700">{linkCopyMessage}</p>}
              <a href={qrMode === 'timed' ? '/timed' : '/untimed'} className="flex min-h-11 w-full items-center justify-center rounded-xl bg-[#064db5] px-4 text-sm font-bold text-white hover:bg-blue-800">
                Open {qrMode} assessment
              </a>
            </section>
          </div>
        )}
        {showRemoveDialog && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
            onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setShowRemoveDialog(false) }}
          >
            <section role="dialog" aria-modal="true" aria-labelledby="remove-subject-title" className="w-full max-w-[380px] rounded-2xl bg-white p-4 shadow-2xl sm:p-5">
              <h2 id="remove-subject-title" className="text-base font-bold text-slate-900">Remove a subject</h2>
              <p className="mb-3 mt-1 text-xs leading-relaxed text-slate-500">Choose a subject in the Timed or Untimed column. Only that mode’s sessions for the ID will be deleted.</p>
              <div className="grid max-h-[32vh] grid-cols-2 gap-2 overflow-y-auto">
                {[
                  { mode: 'timed', title: 'Timed', modeSessions: timedSessions, numbers: timedSubjectNumberById },
                  { mode: 'untimed', title: 'Untimed', modeSessions: untimedSessions, numbers: untimedSubjectNumberById },
                ].map(({ mode, title, modeSessions, numbers }) => {
                  const participantIds = [...new Set(modeSessions.map((session) => session.participant_id))]
                  return (
                    <section key={mode} className="min-w-0">
                      <h3 className="mb-1 text-xs font-bold text-slate-700">{title}</h3>
                      <ul className="m-0 list-none space-y-1 p-0">
                        {participantIds.map((participantId) => {
                          const isSelected = selectedParticipantId === participantId && selectedMode === mode
                          const sessionCount = modeSessions.filter((session) => session.participant_id === participantId).length
                          return (
                            <li key={participantId}>
                              <button
                                type="button"
                                onClick={() => { setSelectedParticipantId(participantId); setSelectedMode(mode); setDeleteError('') }}
                                className={`w-full rounded-lg border px-2 py-2 text-left text-xs font-medium ${isSelected ? 'border-red-300 bg-red-50 text-red-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                              >
                                <span className="block">Subject {numbers[participantId]}</span>
                                <span className="mt-0.5 block truncate text-[10px] font-normal text-slate-500">ID {participantId} · {sessionCount} session{sessionCount === 1 ? '' : 's'}</span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  )
                })}
              </div>
              {selectedParticipantId && (
                <div className="mt-3 rounded-xl border border-red-100 bg-red-50 p-3">
                  <p className="text-sm font-semibold text-red-900">Delete {selectedMode} session{selectedSubjectSessions.length === 1 ? '' : 's'} for ID {selectedParticipantId}?</p>
                  <p className="mt-1 text-xs leading-relaxed text-red-800">
                    This permanently deletes {selectedSubjectSessions.length} {selectedMode} session{selectedSubjectSessions.length === 1 ? '' : 's'} for this ID. Other-mode sessions will remain.
                  </p>
                  {deleteError && <p role="alert" className="mt-2 text-xs text-red-800">{deleteError}</p>}
                  <div className="mt-3 flex justify-end gap-2">
                    <button type="button" disabled={deleting} onClick={() => { setSelectedParticipantId(''); setSelectedMode('') }} className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">Cancel</button>
                    <button type="button" disabled={deleting} onClick={deleteSubject} className="min-h-9 rounded-lg bg-red-700 px-3 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60">{deleting ? 'Deleting…' : `Delete ${selectedSubjectSessions.length} session${selectedSubjectSessions.length === 1 ? '' : 's'}`}</button>
                  </div>
                </div>
              )}
              {!selectedParticipantId && <button type="button" onClick={() => setShowRemoveDialog(false)} className="mt-3 min-h-9 w-full rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">Close</button>}
            </section>
          </div>
        )}
      </div>
    </section>
  )
}

