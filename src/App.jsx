import { useEffect, useState } from 'react'
import ParticipantPage from './pages/ParticipantPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import './index.css'

function App() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const updatePath = () => setPath(window.location.pathname)
    window.addEventListener('popstate', updatePath)
    return () => window.removeEventListener('popstate', updatePath)
  }, [])

  return (
    <main className="flex h-dvh max-h-dvh flex-col items-center overflow-hidden p-0 font-[Arial,Helvetica,sans-serif] text-[#111] antialiased">
      {path.replace(/\/$/, '') === '/admin'
        ? <AdminPage />
        : <ParticipantPage timed={path.replace(/\/$/, '') !== '/untimed'} />}
    </main>
  )
}

export default App
