import { useEffect, useState } from 'react'
import { Heart, Play, Trash2 } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import type { SavedMessage } from '../types'

interface SavedMessagesPageProps {
  onReplaySavedMessage: () => void
}

export function SavedMessagesPage({ onReplaySavedMessage }: SavedMessagesPageProps) {
  const [messages, setMessages] = useState<SavedMessage[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const res = await fetch('/api/messages/saved')
        if (res.ok) {
          const data: SavedMessage[] = await res.json()
          setMessages(data)
        }
      } catch {
        // Ignore fetch errors
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const handleReplay = async (id: string) => {
    try {
      const res = await fetch(`/api/messages/saved/${id}/replay`, { method: 'POST' })
      if (res.ok) {
        onReplaySavedMessage()
      }
    } catch {
      // Ignore replay errors
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/messages/saved/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== id))
      }
    } catch {
      // Ignore delete errors
    }
  }

  return (
    <main className="subpage-container">
      <PageHeader
        icon={<Heart size={32} />}
        title="Saved Messages"
        subtitle="Replay your favorite hearted messages"
      />

      <section className="page-card pixel-frame">
        <h2 className="settings-group-heading">Saved Messages</h2>

        {loading ? (
          <p className="setting-subtitle">Loading saved messages...</p>
        ) : messages.length === 0 ? (
          <p className="setting-subtitle">
            No hearted messages yet. Tap Heart on an incoming message to save it here!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className="wifi-network-item"
                style={{ alignItems: 'center', gap: '12px' }}
              >
                {msg.media_url && (
                  <img
                    src={msg.media_url}
                    alt=""
                    style={{
                      width: '56px',
                      height: '56px',
                      objectFit: 'cover',
                      border: '2px solid var(--border-recessed)',
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                    From {msg.sender || 'Server'}
                  </div>
                  <div style={{ opacity: 0.85, wordBreak: 'break-word' }}>
                    {msg.text || (msg.media_url ? 'Media message' : 'Message')}
                  </div>
                </div>
                <div className="setting-sound-controls">
                  <button
                    type="button"
                    className="setting-test-btn"
                    onClick={() => handleReplay(msg.id)}
                  >
                    <Play size={16} />
                    <span>Replay</span>
                  </button>
                  <button
                    type="button"
                    className="setting-test-btn playing"
                    onClick={() => handleDelete(msg.id)}
                    aria-label="Delete saved message"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
