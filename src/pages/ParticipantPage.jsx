import { useCallback, useEffect, useState } from 'react'
import Assessment from './Assessment.jsx'
import { supabase } from '../lib/supabase.js'

export default function ParticipantPage({ timed = true }) {
  const storageKey = `active-assessment:${timed ? 'timed' : 'untimed'}`
  const finishAssessment = useCallback(() => window.localStorage.removeItem(storageKey), [storageKey])
  const [id, setId] = useState('')
  const [started, setStarted] = useState(false)
  const [sessionId, setSessionId] = useState('')
  const [resuming, setResuming] = useState(true)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function restoreSession() {
      try {
        const saved = JSON.parse(window.localStorage.getItem(storageKey) || 'null')
        if (!saved?.sessionId || !saved?.id || !supabase) return

        const { data, error } = await supabase.rpc('get_assessment_progress', {
          p_session_id: saved.sessionId,
        })
        if (cancelled) return
        if (error) throw error
        if (!data || data.status !== 'in_progress' || data.mode !== (timed ? 'timed' : 'untimed')) {
          window.localStorage.removeItem(storageKey)
          return
        }

        setId(saved.id)
        setSessionId(saved.sessionId)
        setStarted(true)
      } catch (error) {
        if (!cancelled) setStartError(`Could not resume your assessment: ${error.message}`)
      } finally {
        if (!cancelled) setResuming(false)
      }
    }

    restoreSession()
    return () => { cancelled = true }
  }, [storageKey, timed])

  async function handleSubmit(event) {
    event.preventDefault()
    if (!supabase) {
      setStartError('Supabase is not configured. Check the VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY values.')
      return
    }
    if (!/^[0-9]{4,7}$/.test(id.trim())) {
      setStartError('Enter an ID with 4 to 7 digits.')
      return
    }

    setStarting(true)
    setStartError('')
    const newSessionId = window.crypto.randomUUID()
    let error
    try {
      ({ error } = await supabase.rpc('start_assessment', {
        p_session_id: newSessionId,
        p_participant_id: id.trim(),
        p_mode: timed ? 'timed' : 'untimed',
        p_total_questions: 80,
      }))
    } catch (requestError) {
      setStarting(false)
      setStartError(requestError instanceof Error ? requestError.message : 'Could not start the assessment. Check the connection and try again.')
      return
    }
    setStarting(false)
    if (error) {
      const message = error.message ?? ''
      if (message.includes('This ID has already been used')) {
        setStartError('This ID has already been used and cannot start another assessment.')
      } else if (message.includes('This ID already has an assessment in progress')) {
        setStartError('This ID already has an assessment in progress. Continue on the device where it was started.')
      } else {
        setStartError(message)
      }
      return
    }

    setSessionId(newSessionId)
    window.localStorage.setItem(storageKey, JSON.stringify({ sessionId: newSessionId, id: id.trim() }))
    setStarted(true)
  }

  return (
    <section className="flex h-full min-h-0 w-full items-stretch justify-center">
        <div className="relative flex h-full min-h-0 w-full max-w-[920px] items-stretch justify-center overflow-hidden bg-white max-[480px]:min-h-0 min-[700px]:rounded-[20px] min-[700px]:border min-[700px]:border-[#e6e9ef] min-[700px]:shadow-[0_14px_44px_#17243b12]">
        {started ? (
          <Assessment timed={timed} sessionId={sessionId} onComplete={finishAssessment} />
        ) : resuming ? (
          <div className="flex min-h-inherit w-full items-center justify-center text-sm text-slate-500">Restoring your assessment...</div>
        ) : (
          <div className="flex min-h-inherit w-full flex-col items-center justify-center px-6 py-[clamp(24px,6vh,48px)] text-center max-[480px]:px-6 max-[480px]:py-7">
            <span className="mb-4 rounded-full bg-blue-50 px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-[#064db5]">
              {timed ? 'Timed Assessment' : 'Untimed Assessment'}
            </span>
            <h1 className="mb-1.5 text-xl font-bold italic text-[#064db5]">RAPID RESPONSE</h1>
            <h3 className="mb-1.5 text-[clamp(22px,5vw,30px)] leading-[1.2] font-bold tracking-[.1px]">COGNITIVE ASSESSMENT</h3>
            <p className="m-0 text-[clamp(15px,3.8vw,17px)] leading-[1.5] text-[#333]">Welcome! Enter your School ID below to begin<br />the 80-item assessment.</p>
            {timed && <p className="mt-2 text-sm font-medium text-[#064db5]">You have 15 seconds to answer each question.</p>}
            <p className="mt-1 mb-[30px] text-xs leading-[1.4] text-[#555] italic">Your responses and results are kept strictly confidential.</p>
            <form className="flex w-full max-w-[320px] flex-col mt-5 text-left min-[700px]:max-w-[360px]" onSubmit={handleSubmit}>
              <label htmlFor="participant-id" className="mb-1.5 text-sm font-bold">Enter School ID</label>
              <input className="min-h-12 w-full rounded-full border border-[#75808b] bg-white px-3.5 py-2 text-base text-[#222] outline-none focus:border-[#064db5] focus:shadow-[0_0_0_2px_#064db522]" id="participant-id" type="text" inputMode="numeric" pattern="[0-9]{4,7}" minLength={4} maxLength={7} value={id} onChange={(event) => setId(event.target.value.replace(/[^0-9]/g, '').slice(0, 7))} placeholder="123000" required />
              {startError && <p role="alert" className="mt-3 text-sm text-red-700">{startError}</p>}
              <button className="mt-3.5 min-h-12 cursor-pointer rounded-full border-0 bg-[#064db5] text-[15px] font-bold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60" type="submit" disabled={starting}>{starting ? 'STARTING…' : 'GET STARTED'}</button>
            </form>
          </div>
        )}
      </div>
    </section>
  )
}
