/* Records narration from the microphone with MediaRecorder. Chrome and Android
   produce WebM/Opus; Safari produces MP4/AAC. Both decode in the browser that
   recorded them, which is all the render step needs. */

export interface Take {
  blob: Blob
  durationS: number
}

function pickMime() {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  for (const m of options) if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m
  return ''
}

export async function blobDuration(blob: Blob): Promise<number> {
  const ctx = new AudioContext()
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
    return buf.duration
  } finally {
    void ctx.close()
  }
}

export class MicRecorder {
  private stream: MediaStream | null = null
  private rec: MediaRecorder | null = null
  private chunks: Blob[] = []
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private buf = new Uint8Array(1024)

  static supported() {
    return typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    })
    const mime = pickMime()
    this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined)
    this.chunks = []
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data)
    this.rec.start(250)
    this.ctx = new AudioContext()
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 1024
    this.ctx.createMediaStreamSource(this.stream).connect(this.analyser)
  }

  /** Microphone level 0..1, for the meter. */
  level() {
    if (!this.analyser) return 0
    this.analyser.getByteTimeDomainData(this.buf)
    let peak = 0
    for (const v of this.buf) peak = Math.max(peak, Math.abs(v - 128))
    return Math.min(1, peak / 100)
  }

  async stop(): Promise<Take> {
    const rec = this.rec
    if (!rec) throw new Error('Not recording')
    const done = new Promise<void>((r) => (rec.onstop = () => r()))
    rec.stop()
    await done
    this.cleanup()
    const blob = new Blob(this.chunks, { type: (rec.mimeType || 'audio/webm').split(';')[0] })
    const durationS = await blobDuration(blob)
    return { blob, durationS }
  }

  cancel() {
    try {
      this.rec?.stop()
    } catch {}
    this.cleanup()
  }

  private cleanup() {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    void this.ctx?.close()
    this.ctx = null
    this.analyser = null
  }
}
