import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import question1Image from '../assets/1/1_single__101010001010_shape_set_4_T.jpeg'
import correct1 from '../assets/1/choice.jpeg'
import question1Choice2 from '../assets/1/choice2.jpeg'
import question1Choice3 from '../assets/1/choice3.jpeg'
import question1Choice4 from '../assets/1/choice4.jpeg'
import question2Image from '../assets/2/2_double__0000020001001020_shape_set_17_T.jpeg'
import correct2 from '../assets/2/choice.jpeg'
import question2Choice2 from '../assets/2/choice2.jpeg'
import question2Choice3 from '../assets/2/choice3.jpeg'
import question2Choice4 from '../assets/2/choice4.jpeg'
import question3Image from '../assets/3/3_clockwork3_single__000011010200_shape_set_20_T.jpeg'
import correct3 from '../assets/3/choice.jpeg'
import question3Choice2 from '../assets/3/choice2.jpeg'
import question3Choice3 from '../assets/3/choice3.jpeg'
import question3Choice4 from '../assets/3/choice4.jpeg'
import { supabase } from '../lib/supabase.js'

const questionImageUrls = import.meta.glob('../assets/*/*_T.jpeg', {
  eager: true,
  query: '?url',
  import: 'default',
})
const answerImageUrls = import.meta.glob('../assets/*/*_minimal_difference.jpeg', {
  eager: true,
  query: '?url',
  import: 'default',
})

const questions = [
  { image: question1Image, choices: [correct1, question1Choice2, question1Choice3, question1Choice4], correctIndex: 0 },
  { image: question2Image, choices: [question2Choice2, question2Choice3, correct2, question2Choice4], correctIndex: 2 },
  { image: question3Image, choices: [question3Choice2, question3Choice3, correct3, question3Choice4], correctIndex: 2 },
  ...Array.from({ length: 77 }, (_, index) => {
    const number = index + 4
    const folder = `../assets/${number}/`
    const imageKey = Object.keys(questionImageUrls).find((key) => key.startsWith(folder) && new RegExp(`/${number}_.+_T\\.jpeg$`).test(key))
    const image = imageKey ? questionImageUrls[imageKey] : undefined
    const choices = Array.from({ length: 4 }, (_, choiceIndex) => {
      const choiceKey = Object.keys(answerImageUrls).find((key) => key.startsWith(folder)
        && key.includes(`_T${choiceIndex + 1}_minimal_difference.jpeg`))
      return choiceKey ? answerImageUrls[choiceKey] : undefined
    })

    if (!image || choices.some((choice) => !choice)) {
      throw new Error(`Assessment assets are missing for question ${number}`)
    }

    return { image, choices, correctIndex: 0 }
  }),
]

function choicePositionForQuestion(sessionId, questionIndex) {
  const firstQuestionInBlock = Math.floor(questionIndex / 4) * 4
  let randomState = seedForQuestion(sessionId, firstQuestionInBlock)
  const positions = [0, 1, 2, 3]

  for (let index = positions.length - 1; index > 0; index -= 1) {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0
    const swapIndex = Math.floor((randomState / 0x100000000) * (index + 1))
    ;[positions[index], positions[swapIndex]] = [positions[swapIndex], positions[index]]
  }

  return positions[questionIndex % 4]
}

function shuffleChoices(question, seed, correctPosition) {
  let randomState = seed
  const indexedChoices = question.choices.map((image, index) => ({
    image,
    isCorrect: index === question.correctIndex,
  }))

  for (let index = indexedChoices.length - 1; index > 0; index -= 1) {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0
    const swapIndex = Math.floor((randomState / 0x100000000) * (index + 1))
    ;[indexedChoices[index], indexedChoices[swapIndex]] = [indexedChoices[swapIndex], indexedChoices[index]]
  }

  const currentCorrectPosition = indexedChoices.findIndex(({ isCorrect }) => isCorrect)
  ;[indexedChoices[currentCorrectPosition], indexedChoices[correctPosition]] = [
    indexedChoices[correctPosition],
    indexedChoices[currentCorrectPosition],
  ]

  return {
    ...question,
    choices: indexedChoices.map(({ image }) => image),
    correctIndex: indexedChoices.findIndex(({ isCorrect }) => isCorrect),
  }
}

function seedForQuestion(sessionId, questionIndex) {
  const seedText = `${sessionId || 'local-assessment'}:${questionIndex}`
  let seed = 2166136261
  for (let index = 0; index < seedText.length; index += 1) {
    seed = Math.imul(seed ^ seedText.charCodeAt(index), 16777619) >>> 0
  }
  return seed || 1
}

export default function Assessment({ timed = true, sessionId, onComplete }) {
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [seconds, setSeconds] = useState(15)
  const [expired, setExpired] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [answerTimes, setAnswerTimes] = useState([])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [restoring, setRestoring] = useState(true)
  const assessmentQuestions = useMemo(() => questions.map((question, index) => (
    shuffleChoices(
      question,
      seedForQuestion(sessionId, index),
      choicePositionForQuestion(sessionId, index),
    )
  )), [sessionId])
  const correctAnswers = assessmentQuestions.map((question) => question.correctIndex)
  const finishAssessment = useCallback(() => onComplete?.(), [onComplete])
  const questionStartedAt = useRef(0)
  const answerSubmittedAt = useRef(null)
  const deadlineAt = useRef(0)
  const currentQuestion = assessmentQuestions[questionIndex]
  const selected = answers[questionIndex] ?? null
  const isLastQuestion = questionIndex === assessmentQuestions.length - 1
  const score = answersCount(answers, correctAnswers)

  useEffect(() => {
    let cancelled = false
    async function restoreProgress() {
      try {
        if (!supabase || !sessionId) {
          questionStartedAt.current = Date.now()
          deadlineAt.current = Date.now() + 15_000
          setSeconds(15)
          return
        }
        const { data, error } = await supabase.rpc('get_assessment_progress', { p_session_id: sessionId })
        if (cancelled) return
        if (error) {
          setSaveError(error.message)
          return
        }

        if (data?.answers?.length) {
          const restoredAnswers = Object.fromEntries(data.answers.map((answer) => [answer.questionNumber - 1, answer.selectedChoice]))
          setAnswers(restoredAnswers)
          setAnswerTimes(data.answers)
          const nextQuestion = data.answers.length
          if (nextQuestion >= assessmentQuestions.length) {
            setSubmitted(true)
            finishAssessment()
          } else {
            setQuestionIndex(nextQuestion)
            questionStartedAt.current = Date.now()
            deadlineAt.current = Date.now() + 15_000
            setSeconds(15)
          }
        } else {
          questionStartedAt.current = Date.now()
          deadlineAt.current = Date.now() + 15_000
          setSeconds(15)
        }
      } catch (restoreError) {
        if (!cancelled) setSaveError(restoreError instanceof Error ? restoreError.message : 'Could not restore assessment progress.')
      } finally {
        if (!cancelled) setRestoring(false)
      }
    }
    restoreProgress()
    return () => { cancelled = true }
  }, [assessmentQuestions.length, sessionId, finishAssessment])

  useEffect(() => {
    if (!timed || restoring) return undefined

    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((deadlineAt.current - Date.now()) / 1000))
      setSeconds(remaining)
      if (remaining === 0) {
        setExpired(true)
        if (answerSubmittedAt.current === null) answerSubmittedAt.current = deadlineAt.current
      }
    }

    updateCountdown()
    const timer = window.setInterval(updateCountdown, 200)
    return () => window.clearInterval(timer)
  }, [questionIndex, timed, restoring])

  function goToQuestion(index) {
    setQuestionIndex(index)
    setSeconds(15)
    setExpired(false)
    questionStartedAt.current = Date.now()
    answerSubmittedAt.current = null
    deadlineAt.current = Date.now() + 15_000
  }

  async function handleNext() {
    if ((!expired && selected === null) || saving || !supabase || answerSubmittedAt.current === null) return
    const submission = {
      questionNumber: questionIndex + 1,
      selectedChoice: selected,
      secondsRemaining: timed ? seconds : null,
      secondsSpent: Math.max(0, Math.round((answerSubmittedAt.current - questionStartedAt.current) / 1000)),
    }
    const updatedAnswerTimes = [...answerTimes, submission]
    setSaving(true)
    setSaveError('')

    const { error } = isLastQuestion
      ? await supabase.rpc('submit_assessment', {
        p_session_id: sessionId,
        p_answers: updatedAnswerTimes,
        p_score: score,
      })
      : await supabase.rpc('save_assessment_progress', {
        p_session_id: sessionId,
        p_answers: updatedAnswerTimes,
      })

    setSaving(false)
    if (error) {
      setSaveError(error.message)
      return
    }

    setAnswerTimes(updatedAnswerTimes)
    if (isLastQuestion) {
      setSubmitted(true)
      finishAssessment()
      return
    }
    goToQuestion(questionIndex + 1)
  }

  if (submitted) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center text-[#111]">
        <h1 className="mb-4 text-xl font-bold">THANK YOU FOR PARTICIPATING!</h1>
        <p className="text-sm text-[#333]">We appreciate your time and effort in completing this session. Your responses are safely stored and will remain confidential.</p>
      </div>
    )
  }

  if (restoring) {
    return <div className="flex h-full w-full items-center justify-center text-sm text-slate-500">Restoring your assessment...</div>
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center overflow-hidden px-4 pt-[clamp(16px,4vh,40px)] pb-[clamp(12px,2vh,24px)] text-center text-[#111] sm:px-[5vw]">
      <div className="w-full max-w-[520px] text-left text-[15px] font-bold max-[480px]:text-sm">Question {questionIndex + 1} of 80</div>
      {saveError && <p role="alert" className="mt-2 text-sm text-red-700">Could not save your answer: {saveError}</p>}
      <div className="my-[clamp(8px,2vh,20px)] pt-20 grid aspect-square w-[min(300px,30vh,72vw)] max-h-[30vh] shrink place-items-center">
        <img className="block h-full w-full object-contain" src={currentQuestion.image} alt={`Pattern for question ${questionIndex + 1}`} />
      </div>
      {timed && <div className="mt-[clamp(4px,1vh,12px)] pt-25 shrink-0 text-lg leading-[1.3] font-bold text-[#ff2447]">00:{String(seconds).padStart(2, '0')}</div>}
      {timed && expired && selected === null && <p role="status" className="mt-1 text-sm font-semibold text-red-700">Time is up.</p>}
      <div className="my-2 pt-15 pb-3 text-sm text-[#333] max-[650px]:my-1">Select answer</div>
      <div key={`question-${questionIndex}`} className="grid w-[min(100%,278px)] shrink-0 grid-cols-[repeat(4,minmax(0,1fr))] gap-[10px]" role="group" aria-label="Answer choices">
        {currentQuestion.choices.map((choice, index) => (
          <button
            className={`grid aspect-square w-full min-w-0 place-items-center rounded-[14px] border-[1.5px] border-[#171717] bg-white p-2 max-[480px]:rounded-xl max-[650px]:p-1.5 ${selected === index ? 'border-[3px] border-[#064db5] shadow-[0_0_0_2px_#064db522]' : ''}`}
            key={`${questionIndex}-${choice}`}
            type="button"
            aria-label={`Answer ${index + 1}`}
            aria-pressed={selected === index}
            disabled={expired}
            onClick={() => {
              if (expired || (timed && Date.now() >= deadlineAt.current)) {
                if (timed) {
                  setExpired(true)
                  if (answerSubmittedAt.current === null) answerSubmittedAt.current = deadlineAt.current
                }
                return
              }
              if (answerSubmittedAt.current === null) answerSubmittedAt.current = Date.now()
              setAnswers((previousAnswers) => ({ ...previousAnswers, [questionIndex]: index }))
            }}
          >
            <span className="grid h-full w-full place-items-center"><img className="block h-full w-full object-contain" src={choice} alt="" /></span>
          </button>
        ))}
      </div>
      <div className="mt-auto flex w-full max-w-[520px] shrink-0 justify-center pt-[clamp(12px,2vh,24px)]">
        <button
          className="min-h-[42px] w-full max-w-[300px] min-w-0 cursor-pointer rounded-full border-0 bg-[#064db5] px-5 text-sm font-bold text-white enabled:hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-55"
          type="button"
          onClick={handleNext}
          disabled={(!expired && selected === null) || saving}
        >
          {saving ? 'Saving…' : isLastQuestion ? 'Finish & Submit' : 'Next'}
        </button>
      </div>
    </div>
  )
}

function answersCount(answers, correctAnswers) {
  return Object.entries(answers).reduce((total, [question, answer]) => (
    total + (correctAnswers[Number(question)] === answer ? 1 : 0)
  ), 0)
}
