/// <reference lib="webworker" />
import { Mp3Encoder } from '@breezystack/lamejs'

self.onmessage = (e: MessageEvent<{ pcm: Float32Array; sampleRate: number; kbps: number }>) => {
  try {
    const { pcm, sampleRate, kbps } = e.data
    const enc = new Mp3Encoder(1, sampleRate, kbps)
    const out: Uint8Array[] = []
    const block = 1152 * 20
    const int16 = new Int16Array(block)
    let lastReport = 0
    for (let i = 0; i < pcm.length; i += block) {
      const n = Math.min(block, pcm.length - i)
      const chunk = n === block ? int16 : new Int16Array(n)
      for (let j = 0; j < n; j++) {
        const s = Math.max(-1, Math.min(1, pcm[i + j]))
        chunk[j] = s < 0 ? s * 0x8000 : s * 0x7fff
      }
      const mp3 = enc.encodeBuffer(chunk)
      if (mp3.length) out.push(new Uint8Array(mp3))
      const p = i / pcm.length
      if (p - lastReport > 0.02) {
        lastReport = p
        self.postMessage({ progress: p })
      }
    }
    const end = enc.flush()
    if (end.length) out.push(new Uint8Array(end))
    self.postMessage({ progress: 1 })
    self.postMessage({ mp3: out })
  } catch (err) {
    self.postMessage({ error: (err as Error).message || 'Encoding failed' })
  }
}
