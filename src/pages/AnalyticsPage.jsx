import { useState } from 'react'
import { supabase } from '../lib/supabase.js'

const spreadsheetUrl = 'https://docs.google.com/spreadsheets/d/1-FgD8z_rhi-cB51CUBOVy0PfmpucXfJb_HmegXX4W54/edit'

function uniqueSubjects(sessions) {
  const sessionsByParticipant = new Map()
  sessions.forEach((session) => {
    const current = sessionsByParticipant.get(session.participant_id)
    if (!current || session.status === 'complete' || current.status !== 'complete') {
      sessionsByParticipant.set(session.participant_id, session)
    }
  })
  return [...sessionsByParticipant.values()]
}

function correctChoicePosition(sessionId, questionIndex) {
  const firstQuestionInBlock = Math.floor(questionIndex / 4) * 4
  const seedText = `${sessionId || 'local-assessment'}:${firstQuestionInBlock}`
  let randomState = 2166136261
  for (let index = 0; index < seedText.length; index += 1) {
    randomState = Math.imul(randomState ^ seedText.charCodeAt(index), 16777619) >>> 0
  }
  randomState ||= 1

  const positions = [0, 1, 2, 3]
  for (let index = positions.length - 1; index > 0; index -= 1) {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0
    const swapIndex = Math.floor((randomState / 0x100000000) * (index + 1))
    ;[positions[index], positions[swapIndex]] = [positions[swapIndex], positions[index]]
  }

  return positions[questionIndex % 4]
}

export default function AnalyticsPage({ sessions, loading, error }) {
  const [selectedSessionId, setSelectedSessionId] = useState(null)
  const [sheetSyncState, setSheetSyncState] = useState({ sessionId: null, busy: false, message: '', isError: false })
  const selected = sessions.find((session) => session.session_id === selectedSessionId)

  async function sendSelectedToSheet() {
    if (!selected || !supabase || selected.status !== 'complete') return
    setSheetSyncState({ sessionId: selected.session_id, busy: true, message: '', isError: false })
    const { data, error: syncError } = await supabase.functions.invoke('sync-assessment-to-sheets', {
      body: { action: 'resend', session_id: selected.session_id },
    })
    if (syncError) {
      let message = syncError.message || 'Could not send this subject to Google Sheets.'
      try {
        const response = syncError.context
        const body = response instanceof Response ? await response.clone().json() : null
        if (body?.error) {
          message = body.details
            ? `${body.error}: ${String(body.details).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220)}`
            : body.error
        }
      } catch {
        // Keep the Supabase function error if its response is not JSON.
      }
      setSheetSyncState({ sessionId: selected.session_id, busy: false, message, isError: true })
      return
    }
    const alreadyExists = data?.result?.already_exists
    setSheetSyncState({
      sessionId: selected.session_id,
      busy: false,
      message: alreadyExists ? 'This subject already exists in the Google Sheet.' : 'Subject sent to the Google Sheet.',
      isError: false,
    })
  }

  function renderGroup(mode, label) {
    const groupSessions = uniqueSubjects(sessions.filter((session) => session.mode === mode))
    const completedCount = groupSessions.filter((session) => session.status === 'complete').length
    const subjectNumberById = Object.fromEntries([...new Set(groupSessions.map((session) => session.participant_id))]
      .map((participantId, index) => [participantId, index + 1]))

    return (
      <section key={mode} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-4">
        <div className="mb-2 flex items-center justify-between gap-1">
          <h2 className="text-xs font-bold text-slate-800 sm:text-sm">{label}</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{completedCount}/{groupSessions.length} done</span>
        </div>
        {groupSessions.length ? (
          <ul className="m-0 list-none space-y-0.5 p-0">
            {groupSessions.map((session) => {
              const isSelected = selectedSessionId === session.session_id
              return (
                <li key={session.session_id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSessionId((currentId) => currentId === session.session_id ? null : session.session_id)
                      setSheetSyncState({ sessionId: null, busy: false, message: '', isError: false })
                    }}
                    aria-pressed={isSelected}
                    className={`flex w-full items-center justify-between gap-1 rounded-md px-1.5 py-1 text-left text-[10px] leading-tight transition-colors sm:px-2 sm:text-xs ${isSelected ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'}`}
                  >
                    <span className="truncate text-slate-700">Subject {subjectNumberById[session.participant_id]} (ID {session.participant_id})</span>
                    <span className={`shrink-0 text-[9px] font-semibold sm:text-[10px] ${session.status === 'complete' ? 'text-emerald-700' : 'text-slate-500'}`}>
                      {session.status === 'complete' ? 'Completed' : `${session.answers?.length ?? 0}/${session.total_questions} answered`}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="py-2 text-center text-[10px] text-slate-500">No sessions</p>
        )}
      </section>
    )
  }

  const selectedModeSessions = selected ? uniqueSubjects(sessions.filter((session) => session.mode === selected.mode)) : []
  const selectedSubjectNumberById = Object.fromEntries([...new Set(selectedModeSessions.map((session) => session.participant_id))]
    .map((participantId, index) => [participantId, index + 1]))

  return (
    <div className="min-h-0 w-full max-w-[620px] flex-1 overflow-y-auto overscroll-contain pb-4">
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[.14em] text-blue-700">Reports</p>
          <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-2xl">Assessment analytics</h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">Select a session to see answer timing and score.</p>
        </div>
        <a href={spreadsheetUrl} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg bg-emerald-700 px-2.5 py-2 text-[10px] font-bold text-white hover:bg-emerald-800 sm:px-3 sm:text-xs">
          View Google Sheet
        </a>
      </header>

      {loading ? (
        <p className="py-8 text-center text-sm text-slate-500">Loading analytics…</p>
      ) : error ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            {renderGroup('timed', 'Timed sessions')}
            {renderGroup('untimed', 'Untimed sessions')}
          </div>

          {selected && (
            <section aria-live="polite" className="mt-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-3 sm:mt-4 sm:p-4">
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-blue-700">{selected.mode} report</p>
                  <h2 className="text-sm font-bold text-slate-900 sm:text-base">Subject {selectedSubjectNumberById[selected.participant_id]}</h2>
                </div>
                {selected.status === 'complete' && (
                  <span className="rounded-lg bg-white px-2 py-1 text-xs font-bold text-slate-700">Score {selected.score ?? 0}/{selected.total_questions}</span>
                )}
              </div>
              {selected.answers?.length ? (
                <div className="max-h-[55vh] overflow-y-auto overscroll-contain pr-1">
                  <ol className="m-0 grid list-none grid-cols-1 gap-1 p-0 sm:grid-cols-2">
                    {selected.answers.map((answer) => {
                      const isCorrect = answer.selectedChoice !== null
                        && answer.selectedChoice !== undefined
                        && Number(answer.selectedChoice) === correctChoicePosition(
                          selected.session_id,
                          Number(answer.questionNumber) - 1,
                        )
                      return (
                      <li key={answer.questionNumber} className={`flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-xs ${selected.mode === 'timed' && Number(answer.secondsSpent) >= 15 ? 'text-red-700' : 'text-slate-700'}`}>
                        <span className="min-w-0">
                        <span className="font-semibold text-slate-900">No. {answer.questionNumber}</span>
                        <span> · Answered in {answer.secondsSpent} {answer.secondsSpent === 1 ? 'second' : 'seconds'}</span>
                        </span>
                        {isCorrect && <svg aria-label="Correct" title="Correct" className="h-4 w-4 shrink-0 text-zinc-600" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m4 10 4 4 8-8" /></svg>}
                      </li>
                      )
                    })}
                  </ol>
                </div>
              ) : (
                <p className="rounded-lg bg-white px-2.5 py-2 text-xs text-slate-600">
                  {selected.status === 'complete' ? 'No answer timing was saved for this session.' : 'This participant has not submitted an answer yet.'}
                </p>
              )}
              {selected.status === 'complete' && (
                <div className="mt-3 border-t border-blue-100 pt-3">
                  <button
                    type="button"
                    onClick={sendSelectedToSheet}
                    disabled={sheetSyncState.busy && sheetSyncState.sessionId === selected.session_id}
                    className="min-h-10 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60"
                  >
                    {sheetSyncState.busy && sheetSyncState.sessionId === selected.session_id ? 'Sending…' : 'Send to Google Sheet'}
                  </button>
                  {sheetSyncState.sessionId === selected.session_id && sheetSyncState.message && (
                    <p role={sheetSyncState.isError ? 'alert' : 'status'} className={`mt-2 text-xs ${sheetSyncState.isError ? 'text-red-700' : 'text-emerald-800'}`}>
                      {sheetSyncState.message}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}
