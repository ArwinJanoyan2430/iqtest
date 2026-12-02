function ParticipantsIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7 fill-none stroke-current stroke-[1.5]">
      <circle cx="16" cy="9" r="4" />
      <circle cx="8" cy="12" r="3.5" />
      <circle cx="24" cy="12" r="3.5" />
      <path d="M9 26v-3.5a7 7 0 0 1 14 0V26H9Z" />
      <path d="M4 24v-2a5 5 0 0 1 4-4.9M28 24v-2a5 5 0 0 0-4-4.9" />
    </svg>
  )
}

function AnalyticsIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7 fill-none stroke-current stroke-[1.5]">
      <path d="M4 27h25M7 24v-8h5v8M15 24V11h5v13M23 24V5h5v19" />
      <path d="m5 12 7-5 5 2 8-6M22 3h4v4" />
    </svg>
  )
}

export default function MobileNav({ active = 'participants', onChange }) {
  const navItems = [
    { id: 'participants', label: 'Participants', Icon: ParticipantsIcon },
    { id: 'analytics', label: 'Analytics', Icon: AnalyticsIcon },
  ]

  return (
    <nav aria-label="Admin navigation" className="absolute inset-x-0 bottom-0 z-10 flex h-[58px] items-center justify-around rounded-t-[20px] bg-[#064db5] px-6 text-white">
      {navItems.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          aria-current={active === id ? 'page' : undefined}
          onClick={() => onChange?.(id)}
          className={`flex h-11 w-[116px] shrink-0 items-center justify-center rounded-2xl transition-all duration-200 ${active === id ? 'bg-white text-[#064db5] shadow-sm' : 'text-blue-100 hover:bg-white/15 hover:text-white'}`}
        >
          <Icon />
        </button>
      ))}
    </nav>
  )
}
