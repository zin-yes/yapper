import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Play, Save, Copy, Trash2, Check } from 'lucide-react'
import type { HistoryItem } from '@shared/types'
import { usePlayback } from '../hooks/usePlayback'
import { Button } from '../components/Button'
import { Card } from '../components/Card'

export function Library(): React.JSX.Element {
  const { speak } = usePlayback()
  const [items, setItems] = useState<HistoryItem[]>([])
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setItems(await window.yapper.history.list())
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const remove = async (id: string): Promise<void> => setItems(await window.yapper.history.remove(id))
  const clear = async (): Promise<void> => {
    if (confirm('Clear all history?')) setItems(await window.yapper.history.clear())
  }
  const copy = async (item: HistoryItem): Promise<void> => {
    await navigator.clipboard.writeText(item.text)
    setCopiedId(item.id)
    window.setTimeout(() => setCopiedId(null), 1200)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Library</h1>
          <p className="text-sm text-white/50">Everything Yapper has spoken, stored locally.</p>
        </div>
        {items.length > 0 && (
          <Button variant="ghost" onClick={clear}>
            Clear all
          </Button>
        )}
      </header>

      {items.length === 0 ? (
        <p className="text-sm text-white/40">No clips yet. Head to Speak and say something.</p>
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
              >
                <Card className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-white/90" title={item.text}>
                      {item.text}
                    </p>
                    <p className="mt-1 text-xs text-white/40">
                      {item.voiceName} · {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      onClick={() => void speak({ text: item.text, voiceId: item.voiceId })}
                      ariaLabel="Replay"
                      title="Replay"
                    >
                      <Play size={16} />
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        void window.yapper.tts.export({
                          text: item.text,
                          voiceId: item.voiceId,
                          suggestedName: item.text.slice(0, 24)
                        })
                      }
                      ariaLabel="Export to WAV"
                      title="Export to WAV"
                    >
                      <Save size={16} />
                    </Button>
                    <Button variant="ghost" onClick={() => void copy(item)} ariaLabel="Copy text" title="Copy text">
                      {copiedId === item.id ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
                    </Button>
                    <Button variant="ghost" onClick={() => void remove(item.id)} ariaLabel="Delete" title="Delete">
                      <Trash2 size={16} className="text-rose-300" />
                    </Button>
                  </div>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
