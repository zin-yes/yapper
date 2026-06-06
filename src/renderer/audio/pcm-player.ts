/**
 * Plays signed 16-bit mono PCM chunks via Web Audio with minimal latency,
 * scheduling each buffer back-to-back so streamed synthesis sounds continuous.
 * Also exposes a live RMS level for the on-screen meter.
 */
export class PcmPlayer {
  private ctx: AudioContext
  private gain: GainNode
  private analyser: AnalyserNode
  private queueTime = 0
  private timeData: Uint8Array<ArrayBuffer>
  private active = new Set<AudioBufferSourceNode>()

  constructor(volume = 1) {
    this.ctx = new AudioContext()
    this.gain = this.ctx.createGain()
    this.gain.gain.value = volume
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 256
    this.timeData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize))
    this.gain.connect(this.analyser)
    this.gain.connect(this.ctx.destination)
  }

  reset(): void {
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    this.queueTime = this.ctx.currentTime
  }

  setVolume(v: number): void {
    this.gain.gain.value = v
  }

  enqueue(pcm: ArrayBuffer, sampleRate: number): void {
    const i16 = new Int16Array(pcm)
    if (i16.length === 0) return
    const f32 = new Float32Array(i16.length)
    for (let i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768
    const buf = this.ctx.createBuffer(1, f32.length, sampleRate)
    buf.copyToChannel(f32, 0)
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.connect(this.gain)
    const start = Math.max(this.ctx.currentTime, this.queueTime)
    src.start(start)
    this.queueTime = start + buf.duration
    this.active.add(src)
    src.onended = () => this.active.delete(src)
  }

  /** Current output level in 0..1, suitable for a meter. */
  level(): number {
    this.analyser.getByteTimeDomainData(this.timeData)
    let sum = 0
    for (let i = 0; i < this.timeData.length; i++) {
      const v = (this.timeData[i] - 128) / 128
      sum += v * v
    }
    return Math.min(1, Math.sqrt(sum / this.timeData.length) * 1.8)
  }

  /** Seconds of audio still queued ahead of the playback head. */
  get pending(): number {
    return Math.max(0, this.queueTime - this.ctx.currentTime)
  }

  stop(): void {
    for (const src of this.active) {
      try {
        src.stop()
      } catch {
        /* already stopped */
      }
    }
    this.active.clear()
    this.queueTime = this.ctx.currentTime
  }

  async dispose(): Promise<void> {
    this.stop()
    await this.ctx.close()
  }
}
