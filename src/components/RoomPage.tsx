import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon, IconSprite, type IconName } from './Icon'
import { Sidebar } from './Sidebar'
import { Stage } from './Stage'
import { QueuePanel } from './QueuePanel'
import type { Vote } from './QueuePanel'
import { StatusStrip } from './StatusStrip'
import { AddTrackDialog } from './AddTrackDialog'
import { usePlayer } from '../hooks/usePlayer'
import { errorMessage } from '../api/rooms'
import { GRADIENTS } from '../data/tracks'
import type { NewTrack, Track } from '../data/tracks'
import { useApp } from '../context/app-context'
import type { DisplayParticipant, PlaybackMode } from '../context/app-context'
import type { QueueTrack, RoomParticipant } from '../types/ws'

const PARTICIPANT_COLORS = ['#3b3d40', '#244cff', '#6a6b6d', '#8a8b8d', '#a5a6a8', '#c2c3c5']

function toDisplayParticipant(person: RoomParticipant): DisplayParticipant {
  const name = person.username
  const parts = name.trim().split(/\s+/)
  const initials = (
    parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : parts[0].slice(0, 2)
  ).toUpperCase()
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return {
    id: person.userId ?? person.username,
    name,
    initials,
    color: PARTICIPANT_COLORS[hash % PARTICIPANT_COLORS.length],
    username: person.username,
  }
}

function toUiTrack(track: QueueTrack, duration?: number): Track {
  // Keyed on the id: the queue reorders on every vote, a track keeps its colours.
  let hash = 0
  for (const ch of track.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return {
    title: track.title,
    artist: track.artist,
    duration: duration ?? track.durationSeconds,
    gradient: GRADIENTS[hash % GRADIENTS.length],
    youtubeId: track.videoId ?? undefined,
    art: track.artworkUrl ?? undefined,
  }
}

const COMMAND_ERROR_MESSAGES: Record<string, string> = {
  TRACK_NOT_FOUND: 'Titre introuvable sur YouTube',
  DUPLICATE_TRACK: 'Ce titre est déjà dans la file',
  MISSING_TITLE: 'Indiquez un titre',
  NOT_A_MEMBER: 'Vous ne faites plus partie de cette Room',
  SERVER_ERROR: 'Erreur serveur · action annulée, réessayez',
}

export function RoomPage() {
  const {
    room,
    userId,
    roomSocket,
    leaveRoom,
    clearRoom,
    dissolveRoom,
    transferHost,
  } = useApp()
  const {
    room: liveRoom,
    status,
    closeReason,
    clockOffset,
    skipVotes,
    error: commandError,
    sendPlay,
    sendPause,
    sendSeek,
    sendHostSkip,
    sendVoteSkip,
    sendAddTrack,
    sendVote,
    sendRemoveTrack,
    sendKick,
    sendSettings,
  } = roomSocket

  const [toast, setToast] = useState<{ text: string; icon?: IconName } | null>(null)
  const [adding, setAdding] = useState(false)
  const [queueOpen, setQueueOpen] = useState(true)
  const [votes, setVotes] = useState<Record<string, Vote>>({})
  const [audioBlocked, setAudioBlocked] = useState(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const showToast = useCallback((message: string, icon?: IconName) => {
    setToast(icon ? { text: message, icon } : { text: message })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2400)
  }, [])

  // A refused command overrides the regular toast until its timer marks it seen.
  const [seenErrorAt, setSeenErrorAt] = useState<number | null>(null)
  const errorToast =
    commandError && commandError.at !== seenErrorAt
      ? { text: COMMAND_ERROR_MESSAGES[commandError.code] ?? 'Action refusée par la Room' }
      : null
  const shownToast: { text: string; icon?: IconName } | null = errorToast ?? toast
  useEffect(() => {
    if (!commandError) return undefined
    const timer = setTimeout(() => setSeenErrorAt(commandError.at), 2400)
    return () => clearTimeout(timer)
  }, [commandError])

  const isHost = !!liveRoom && !!userId && liveRoom.hostId === userId
  const mode = liveRoom?.mode ?? (room?.playback === 'remote' ? 'REMOTE' : 'PARTY')
  const playback: PlaybackMode = mode === 'REMOTE' ? 'remote' : 'in-person'
  const participants = (liveRoom?.participants ?? []).map(toDisplayParticipant)
  const rawParticipants = useMemo(() => liveRoom?.participants ?? [], [liveRoom])

  const speakerId = liveRoom?.playerUserId ?? liveRoom?.hostId ?? ''
  const shouldPlayAudio =
    !!liveRoom && (mode === 'REMOTE' || speakerId === userId)

  // Ended / media-error signals can fire several times for one track before
  // the server echoes the next one, so skip at most once every two seconds.
  const skipGuardRef = useRef<{ id: string; at: number } | null>(null)
  const skipOnce = useCallback(() => {
    const id = liveRoom?.currentTrack?.id
    if (!id) return
    const now = Date.now()
    const last = skipGuardRef.current
    if (last && last.id === id && now - last.at < 2000) return
    skipGuardRef.current = { id, at: now }
    sendHostSkip()
  }, [liveRoom?.currentTrack?.id, sendHostSkip])

  const player = usePlayer({
    state: liveRoom,
    clockOffset,
    shouldPlayAudio,
    onEnded: isHost ? skipOnce : undefined,
    onError: () => {
      if (!isHost) {
        showToast('Lecture vidéo indisponible sur cet appareil')
        return
      }
      showToast('Vidéo indisponible · titre suivant')
      skipOnce()
    },
    onPlayBlocked: () => setAudioBlocked(true),
  })

  const currentTrack = liveRoom?.currentTrack ?? null
  const queue = useMemo(() => liveRoom?.queue ?? [], [liveRoom])
  const currentIndex = currentTrack
    ? queue.findIndex((item) => item.id === currentTrack.id)
    : -1
  const activeIndex = Math.max(0, currentIndex)
  const uiQueue = queue.map((item) => ({
    ...toUiTrack(item, item.id === currentTrack?.id ? player.duration : undefined),
    id: item.id,
    score: item.score,
  }))
  const uiTrack = currentTrack
    ? uiQueue[activeIndex] ?? toUiTrack(currentTrack, player.duration)
    : undefined
  const nextTrack =
    currentIndex >= 0 ? uiQueue[currentIndex + 1] : uiQueue[0]

  // The server does not advance the queue on its own: the host's client does
  // it once the current track reaches its known length.
  useEffect(() => {
    if (!isHost || !liveRoom?.isPlaying || !currentTrack || player.duration <= 0) return
    if (player.time < player.duration) return
    skipOnce()
  }, [
    isHost,
    liveRoom?.isPlaying,
    currentTrack,
    player.duration,
    player.time,
    skipOnce,
  ])

  const code = liveRoom?.code ?? room?.code ?? ''

  const copyCode = useCallback(() => {
    if (!code) return
    const fallback = () => {
      const area = document.createElement('textarea')
      area.value = code
      area.style.cssText = 'position:fixed;opacity:0'
      document.body.appendChild(area)
      area.select()
      try {
        if (document.execCommand('copy')) showToast(`Code ${code} copié`)
        else showToast(`Copie impossible · ${code}`)
      } catch {
        showToast(`Copie impossible · ${code}`)
      }
      area.remove()
    }

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(
        () => showToast(`Code ${code} copié`),
        fallback,
      )
    } else {
      fallback()
    }
  }, [code, showToast])

  const togglePlay = useCallback(() => {
    if (!isHost || !liveRoom) return
    // user gesture: try to resume local audio if browser blocked it
    setAudioBlocked(false)
    player.resumeAudio?.()
    if (!currentTrack) {
      const first = queue[0]
      if (!first) {
        showToast('Ajoutez un titre à la file')
        return
      }
      sendPlay(first, 0)
      return
    }
    if (liveRoom.isPlaying) sendPause(player.time)
    else sendPlay(currentTrack, liveRoom.pausedAtPosition)
  }, [
    currentTrack,
    isHost,
    liveRoom,
    player,
    queue,
    sendPause,
    sendPlay,
    showToast,
  ])

  const seekTo = useCallback(
    (seconds: number) => {
      if (isHost) sendSeek(seconds)
    },
    [isHost, sendSeek],
  )

  const skipTrack = useCallback(() => {
    if (!sendHostSkip()) showToast('Connexion perdue · action impossible')
  }, [sendHostSkip, showToast])

  const leave = useCallback(async () => {
    if (isHost) {
      showToast("Transférez le rôle d'hôte ou dissolvez la Room")
      return
    }
    try {
      await leaveRoom()
    } catch (error) {
      // If the room is already gone on the server, just drop local state.
      clearRoom()
      showToast(errorMessage(error))
    }
  }, [isHost, leaveRoom, clearRoom, showToast])

  const dissolve = useCallback(async () => {
    if (!isHost) return
    try {
      await dissolveRoom()
    } catch (error) {
      showToast(errorMessage(error))
    }
  }, [dissolveRoom, isHost, showToast])

  const addTrack = useCallback(
    (inputs: NewTrack[]) => {
      setAdding(false)
      const sent = inputs.filter((input) =>
        sendAddTrack({
          title: input.title.trim(),
          artist: input.artist.trim(),
          durationSeconds: input.duration,
          artworkUrl: input.art,
        }),
      ).length
      showToast(
        sent === 0
          ? 'Connexion perdue · ajout impossible'
          : sent === 1
            ? 'Titre envoyé · la file se met à jour'
            : `${sent} titres envoyés · la file se met à jour`,
      )
    },
    [sendAddTrack, showToast],
  )

  const vote = useCallback(
    (trackId: string, choice: Vote) => {
      const sent = sendVote(trackId, choice === 'up' ? 1 : -1)
      if (!sent) {
        showToast('Connexion perdue · vote impossible')
        return
      }
      setVotes((current) => {
        const next = { ...current }
        if (current[trackId] === choice) delete next[trackId]
        else next[trackId] = choice
        return next
      })
    },
    [sendVote, showToast],
  )

  const voteSkip = useCallback(() => {
    if (!sendVoteSkip()) showToast('Connexion perdue · vote impossible')
  }, [sendVoteSkip, showToast])

  const removeTrack = useCallback(
    (trackId: string) => {
      if (!isHost) return
      if (!sendRemoveTrack(trackId)) showToast('Connexion perdue · retrait impossible')
    },
    [isHost, sendRemoveTrack, showToast],
  )

  const findParticipant = useCallback(
    (id: string) =>
      rawParticipants.find((person) => (person.userId ?? person.username) === id),
    [rawParticipants],
  )

  const nameHost = useCallback(
    async (id: string) => {
      if (!isHost) return
      const target = findParticipant(id)
      if (!target) return
      try {
        await transferHost(target.username)
        showToast(`Hôte transféré · ${target.username}`)
      } catch (error) {
        showToast(errorMessage(error))
      }
    },
    [findParticipant, isHost, showToast, transferHost],
  )

  const delegate = useCallback(
    (id: string) => {
      if (!isHost) return
      const target = findParticipant(id)
      if (!target?.userId) {
        showToast('Participant pas encore synchronisé · réessayez')
        return
      }
      sendSettings({ mode: 'PARTY', playerUserId: target.userId })
      showToast(
        target.userId === userId
          ? 'Lecture reprise sur votre appareil'
          : `Lecture déléguée à ${target.username}`,
      )
    },
    [findParticipant, isHost, sendSettings, showToast, userId],
  )

  const kick = useCallback(
    (id: string) => {
      if (!isHost) return
      const target = findParticipant(id)
      if (!target) return
      sendKick(target.username)
      showToast(`Exclusion demandée · ${target.username}`)
    },
    [findParticipant, isHost, sendKick, showToast],
  )

  const navigateHome = useCallback(() => {
    void leave()
  }, [leave])

  const speakerName = participants.find((person) => person.id === speakerId)?.name
  const baseBanner =
    mode === 'REMOTE'
      ? isHost
        ? undefined
        : 'Chaque téléphone joue la musique'
      : speakerId === userId
        ? isHost
          ? undefined
          : 'Vous êtes le haut-parleur de la Room'
        : `Lecture sur l’appareil de ${speakerName ?? 'l’hôte'}`
  const banner = audioBlocked
    ? 'Lecture bloquée par le navigateur · touchez la scène pour activer le son'
    : baseBanner

  const closedTitle =
    closeReason === 'kicked'
      ? 'Vous avez été retiré de la Room'
      : closeReason === 'room-closed'
        ? 'La Room a été dissoute'
        : closeReason === 'auth'
          ? 'Session expirée'
          : closeReason === 'lost'
            ? 'Connexion perdue'
            : 'Déconnecté'

  const connecting = status === 'connecting' || status === 'reconnecting' || (status === 'connected' && !liveRoom)

  if (status === 'closed' && closeReason) {
    return (
      <>
        <IconSprite />
        <main className="shell paused" id="app">
          <div className="room-state" role="status" aria-live="polite">
            <div className="room-state-card">
              <p className="eyebrow">Room</p>
              <h2>{closedTitle}</h2>
              <p className="room-state-sub">
                {closeReason === 'auth'
                  ? 'Reconnectez-vous pour continuer.'
                  : 'Vous pouvez revenir à l’accueil.'}
              </p>
              <button className="btn primary" onClick={clearRoom}>Retour à l’accueil</button>
            </div>
          </div>
        </main>
      </>
    )
  }

  return (
    <>
      <IconSprite />
      <main className={player.playing ? 'shell' : 'shell paused'} id="app">
        {connecting && (
          <div className="room-banner room-banner-connecting" role="status" aria-live="polite">
            Connexion à la room…
          </div>
        )}
        <Sidebar
          code={code}
          playback={playback}
          canDissolve={isHost}
          onCopy={copyCode}
          onNav={navigateHome}
          onDissolve={dissolve}
        />
        <Stage
          track={uiTrack}
          index={activeIndex}
          time={player.time}
          readOnly={!isHost}
          canTogglePlayback={isHost}
          canStart={isHost && queue.length > 0 && !currentTrack}
          banner={banner}
          onTogglePlay={togglePlay}
          onSeek={seekTo}
          onSkip={skipTrack}
        />
        <QueuePanel
          tracks={uiQueue}
          currentIndex={activeIndex}
          votes={votes}
          skipVotes={skipVotes}
          participantCount={participants.length}
          canAdd
          canRemove={isHost}
          canQuit={!isHost}
          open={queueOpen}
          onToggle={() => setQueueOpen((value) => !value)}
          onVote={vote}
          onVoteSkip={voteSkip}
          onAdd={() => setAdding(true)}
          onRemove={removeTrack}
          onQuit={leave}
        />
        <StatusStrip
          track={uiTrack}
          time={player.time}
          upcoming={nextTrack}
          participants={participants}
          hostId={liveRoom?.hostId ?? ''}
          playback={playback}
          speakerId={speakerId}
          viewerId={userId ?? ''}
          canNameHost={isHost}
          canKick={isHost}
          onNameHost={nameHost}
          onDelegate={delegate}
          onKick={kick}
        />
      </main>

      {connecting && (
        <div className="conn" role="status" aria-live="polite">
          <span className="dot" />
          {status === 'reconnecting' ? 'Reconnexion à la Room…' : 'Connexion à la Room…'}
        </div>
      )}

      {audioBlocked && player.resumeAudio && (
        <div className="conn action" role="alert">
          Le navigateur a bloqué le son.
          <button
            className="btn"
            onClick={() => {
              player.resumeAudio?.()
              setAudioBlocked(false)
            }}
          >
            Activer le son
          </button>
        </div>
      )}

      {status === 'closed' && (
        <div className="conn-screen" role="alert">
          <div>
            <h2>{closedTitle}</h2>
            <p>
              {closeReason === 'lost'
                ? 'Le serveur ne répond plus. Vous pouvez revenir à l’accueil et rejoindre la Room.'
                : closeReason === 'auth'
                  ? 'Reconnectez-vous pour continuer.'
                  : 'La session est terminée.'}
            </p>
            <button className="btn primary" onClick={clearRoom}>
              Retour à l’accueil
            </button>
          </div>
        </div>
      )}

      <AddTrackDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={addTrack}
      />

      <div
        id="toast"
        className={shownToast ? 'on' : undefined}
        role="status"
        aria-live="polite"
      >
        {shownToast?.icon && (
          <Icon name={shownToast.icon} className={shownToast.icon === 'like' ? 'up' : undefined} />
        )}
        {shownToast?.text}
      </div>
    </>
  )
}
