/* One AudioContext for live sessions, created on a click (browsers require a
   user gesture before sound can start). */
import { staadCancel, staadSpeak, voiceLanguageFor } from '../lib/voice/staadVoice'
import { setZonos3Output } from '../lib/voice/zonos3'
let ctx: AudioContext | null = null
/* Recorded voice takes also go here, so they can be sent to the client's own device.
   Only the voice: the client's device makes its own nature sound. It lives in this
   context, so a paused session (context suspended) sends silence. */
let tap: MediaStreamAudioDestinationNode | null = null

export function liveContext(): AudioContext {
  if (!ctx || ctx.state === 'closed') {
    ctx = new AudioContext({ latencyHint: 'playback' })
    tap = null
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/* The AI voice (Indian languages) plays here while a session runs, and into the
   recorded-voice track, so the client's device hears it without running the model. */
setZonos3Output(() => (ctx && ctx.state === 'running' ? { ctx, extra: tap } : null))

/** The recorded-voice track of the live context, for the client's device. Never
    resumes the context: a paused journey must stay paused when a device connects. */
export function recordedVoiceTrack(): MediaStreamTrack | null {
  const c = ctx
  if (!c || c.state === 'closed') return null
  try {
    tap ??= c.createMediaStreamDestination()
    return tap.stream.getAudioTracks()[0] ?? null
  } catch {
    return null
  }
}

/** Plays a decoded voice take; resolves when it finishes or is stopped. */
export function playBuffer(ctx: AudioContext, buf: AudioBuffer, gain = 1) {
  const src = ctx.createBufferSource()
  src.buffer = buf
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(g).connect(ctx.destination)
  if (tap && tap.context === ctx) g.connect(tap)
  let stopped = false
  const done = new Promise<void>((resolve) => {
    src.onended = () => resolve()
  })
  src.start()
  return {
    done,
    stop() {
      if (stopped) return
      stopped = true
      try {
        src.stop()
      } catch {}
    },
  }
}

/** Browser text-to-speech, only as a preview when a block is not recorded yet.
    Goes through staadSpeak so it uses the same Indian English (or Hindi) voice as
    the live journeys, not whichever English voice the browser lists first. */
export function speakPreview(text: string, lang: 'en' | 'hi') {
  if (!('speechSynthesis' in window)) return false
  staadCancel()
  staadSpeak({ text: text.replace(/…/g, ', '), language: voiceLanguageFor(lang), type: 'instruction' })
  return true
}

export function stopSpeaking() {
  staadCancel()
}
