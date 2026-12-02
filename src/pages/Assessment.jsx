import { useEffect, useRef, useState } from 'react'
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
import { supabase } from '../lib/supabase.js'

const questions = [
  { image: question1Image, choices: [correct1, question1Choice2, question1Choice3, question1Choice4] },
  { image: question2Image, choices: [correct2, question2Choice2, question2Choice3, question2Choice4] },
]
const correctAnswers = [0, 0]
export default function Assessment({ timed = true, sessionId }) {
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [seconds, setSeconds] = useState(15)
  const [submitted, setSubmitted] = useState(false)
  const [answerTimes, setAnswerTimes] = useState([])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const questionStartedAt = useRef(Date.now())
  const currentQuestion = questions[questionIndex]
  const selected = answers[questionIndex] ?? null
  const isLastQuestion = questionIndex === questions.length - 1
  const score = answersCount(answers)

  useEffect(() => {
    if (!timed || seconds === 0) return undefined
    const timer = window.setInterval(() => setSeconds((remaining) => remaining - 1), 1000)
    return () => window.clearInterval(timer)
  }, [seconds, timed])

  function goToQuestion(index) {
    setQuestionIndex(index)
    setSeconds(15)
    questionStartedAt.current = Date.now()
  }

  async function handleNext() {
    if (selected === null || saving || !supabase) return
    const submission = {
      questionNumber: questionIndex + 1,
      selectedChoice: selected,
      secondsRemaining: timed ? seconds : null,
      secondsSpent: Math.floor((Date.now() - questionStartedAt.current) / 1000),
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

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center overflow-hidden px-4 pt-[clamp(16px,4vh,40px)] pb-[clamp(12px,2vh,24px)] text-center text-[#111] sm:px-[5vw]">
      <div className="w-full max-w-[520px] text-left text-[15px] font-bold max-[480px]:text-sm">Question {questionIndex + 1} of 80</div>
      {saveError && <p role="alert" className="mt-2 text-sm text-red-700">Could not save your answer: {saveError}</p>}
      <div className="my-[clamp(8px,2vh,20px)] pt-20 grid aspect-square w-[min(300px,30vh,72vw)] max-h-[30vh] shrink place-items-center">
        <img className="block h-full w-full object-contain" src={currentQuestion.image} alt={`Pattern for question ${questionIndex + 1}`} />
      </div>
      {timed && <div className="mt-[clamp(4px,1vh,12px)] pt-25 shrink-0 text-lg leading-[1.3] font-bold text-[#ff2447]">00:{String(seconds).padStart(2, '0')}</div>}
      <div className="my-2 pt-10 text-sm text-[#333] max-[650px]:my-1">Select answer</div>
      <div className="grid w-[min(100%,278px)] shrink-0 grid-cols-[repeat(4,minmax(0,1fr))] gap-[10px]" role="group" aria-label="Answer choices">
        {currentQuestion.choices.map((choice, index) => (
          <button
            className={`grid aspect-square w-full min-w-0 place-items-center rounded-[14px] border-[1.5px] border-[#171717] bg-white p-2 max-[480px]:rounded-xl max-[650px]:p-1.5 ${selected === index ? 'border-[3px] border-[#064db5] shadow-[0_0_0_2px_#064db522]' : ''}`}
            key={choice}
            type="button"
            aria-label={`Answer ${index + 1}`}
            aria-pressed={selected === index}
            onClick={() => setAnswers((previousAnswers) => ({ ...previousAnswers, [questionIndex]: index }))}
          >
            <span className="grid h-full w-full place-items-center"><img className="block h-full w-full object-contain" src={choice} alt="" /></span>
          </button>
        ))}
      </div>
      <div className="mt-auto flex w-full max-w-[520px] shrink-0 justify-center pt-[clamp(12px,2vh,24px)]">
        <button
          className="min-h-[42px] w-2/3 max-w-[300px] min-w-0 cursor-pointer rounded-full border-0 bg-[#064db5] px-5 text-sm font-bold text-white enabled:hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-55"
          type="button"
          onClick={handleNext}
          disabled={selected === null || saving}
        >
          {saving ? 'Saving…' : isLastQuestion ? 'Finish & Submit' : 'Next'}
        </button>
      </div>
    </div>
  )
}

function answersCount(answers) {
  return Object.entries(answers).reduce((total, [question, answer]) => (
    total + (correctAnswers[Number(question)] === answer ? 1 : 0)
  ), 0)
}
