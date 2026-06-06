import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route, NavLink } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { MessageSquare, Mic, Library as LibraryIcon, Settings as Cog } from 'lucide-react'
import { Composer } from './routes/Composer'
import { VoiceStudio } from './routes/VoiceStudio'
import { Library } from './routes/Library'
import { Settings } from './routes/Settings'
import { PlaybackProvider } from './hooks/PlaybackProvider'
import { useSettings } from './hooks/useSettings'
import { cn } from './lib/cn'
import './styles.css'

const NAV = [
  { to: '/', icon: MessageSquare, label: 'Speak' },
  { to: '/studio', icon: Mic, label: 'Voice Studio' },
  { to: '/library', icon: LibraryIcon, label: 'Library' },
  { to: '/settings', icon: Cog, label: 'Settings' }
] as const

function Nav(): React.JSX.Element {
  return (
    <nav className="w-56 shrink-0 border-r border-white/10 p-3" aria-label="Main">
      <div className="px-3 py-3 text-lg font-semibold tracking-tight">Yapper</div>
      <div className="space-y-1">
        {NAV.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70',
                isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/5'
              )
            }
          >
            <Icon size={18} /> {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

function App(): React.JSX.Element {
  const { settings } = useSettings()
  return (
    <MotionConfig reducedMotion={settings?.reducedMotion ? 'always' : 'user'}>
      <PlaybackProvider>
        <HashRouter>
          <div className="flex h-screen bg-[#0b0b0f] text-white">
            <Nav />
            <main className="flex-1 overflow-auto p-6">
              <Routes>
                <Route path="/" element={<Composer />} />
                <Route path="/studio" element={<VoiceStudio />} />
                <Route path="/library" element={<Library />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </main>
          </div>
        </HashRouter>
      </PlaybackProvider>
    </MotionConfig>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
