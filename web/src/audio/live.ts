/* One AudioContext for live sessions, created on a click (browsers require a
   user gesture before sound can start). */
let ctx: AudioContext | null = null

export function liveContext(): AudioContext {
  if (!ctx || ctx.state === 'closed') ctx = new AudioContext({ latencyHint: 'playback' })
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** Plays a decoded voice take; resolves when it finishes or is stopped. */
export function playBuffer(ctx: AudioContext, buf: AudioBuffer, gain = 1) {
  const src = ctx.createBufferSource()
  src.buffer = buf
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(g).connect(ctx.destination)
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

/** Browser text-to-speech, only as a preview when a block is not recorded yet. */
export function speakPreview(text: string, lang: 'en' | 'hi') {
  if (!('speechSynthesis' in window)) return false
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text.replace(/…/g, ', '))
  u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
  u.rate = 0.85
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang))
  if (voice) u.voice = voice
  window.speechSynthesis.speak(u)
  return true
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}
