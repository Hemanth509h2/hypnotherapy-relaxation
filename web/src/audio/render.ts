/* Home practice audio: the journey mixed into ONE ordinary audio file.
   Layering sounds live stops when an iPhone screen locks; a single file played
   by a plain <audio> element keeps playing. Rendered with an OfflineAudioContext
   (faster than real time), then encoded to MP3 in a worker. */
import { Ambient, sceneLevels } from './ambient'
import { STAGE_INFO, type Stage } from '../lib/stages'

export const RENDER_RATE = 22050 // mono, plenty for voice and nature sound
export const MP3_KBPS = 64 // about 0.5 MB per minute

export interface RenderBlock {
  audio: ArrayBuffer
  stage: Stage
  pauseAfterS: number
}

export interface RenderInput {
  blocks: RenderBlock[]
  scene: string
  leadInS: number
  tailS?: number
}

/** Scales a voice take to a common loudness so blocks recorded on different days match. */
function normalise(buf: AudioBuffer) {
  const d = buf.getChannelData(0)
  let sum = 0
  let peak = 0
  for (let i = 0; i < d.length; i++) {
    sum += d[i] * d[i]
    peak = Math.max(peak, Math.abs(d[i]))
  }
  const rms = Math.sqrt(sum / Math.max(1, d.length))
  if (rms < 1e-5) return 1
  return Math.min(0.09 / rms, 0.95 / Math.max(peak, 1e-5), 8)
}

export async function renderJourney(input: RenderInput, onPhase?: (msg: string) => void): Promise<AudioBuffer> {
  onPhase?.('Loading recordings…')
  // Decoding with an offline context at the render rate resamples for us.
  const decoder = new OfflineAudioContext(1, 1, RENDER_RATE)
  const voices: AudioBuffer[] = []
  for (const b of input.blocks) voices.push(await decoder.decodeAudioData(b.audio.slice(0)))

  const tail = input.tailS ?? 10
  const starts: number[] = []
  let t = input.leadInS
  input.blocks.forEach((b, i) => {
    starts.push(t)
    t += voices[i].duration + b.pauseAfterS
  })
  const total = t + tail

  onPhase?.('Mixing…')
  const ctx = new OfflineAudioContext(1, Math.ceil(total * RENDER_RATE), RENDER_RATE)
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -6
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.003
  limiter.release.value = 0.25
  limiter.connect(ctx.destination)

  const ambient = new Ambient(ctx, limiter, sceneLevels(input.scene), { offlineUntil: total, at: 0 })
  const voiceOut = ctx.createGain()
  voiceOut.connect(limiter)

  input.blocks.forEach((b, i) => {
    const at = starts[i]
    const v = voices[i]
    // Depth follows the session map: sound darkens as the journey goes deeper.
    ambient.setDepth(STAGE_INFO[b.stage].depth, Math.max(0, at - 2), 6)
    // The nature bed dips under the voice and comes back up in the pauses.
    ambient.duck(0.45, Math.max(0, at - 0.4), 0.25)
    ambient.duck(1, at + v.duration + 0.3, 0.8)
    const src = ctx.createBufferSource()
    src.buffer = v
    const g = ctx.createGain()
    g.gain.value = normalise(v)
    src.connect(g).connect(voiceOut)
    src.start(at)
  })
  ambient.setDepth(0, Math.max(0, total - tail - 4), 3)
  ambient.fadeOut(total - 6, 6)

  onPhase?.('Mixing…')
  return ctx.startRendering()
}

export function encodeMp3(buf: AudioBuffer, onProgress: (p: number) => void): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./mp3.worker.ts', import.meta.url), { type: 'module' })
    const pcm = buf.getChannelData(0).slice()
    worker.onmessage = (e: MessageEvent<{ progress?: number; mp3?: Uint8Array[]; error?: string }>) => {
      if (e.data.progress !== undefined) onProgress(e.data.progress)
      if (e.data.error) {
        worker.terminate()
        reject(new Error(e.data.error))
      }
      if (e.data.mp3) {
        worker.terminate()
        resolve(new Blob(e.data.mp3 as BlobPart[], { type: 'audio/mpeg' }))
      }
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'The MP3 encoder failed.'))
    }
    worker.postMessage({ pcm, sampleRate: buf.sampleRate, kbps: MP3_KBPS }, [pcm.buffer])
  })
}
