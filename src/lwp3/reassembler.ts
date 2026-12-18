import { readLength } from './codec'

/**
 * Turns a stream of BLE notifications into complete LWP3 messages.
 * One notification may hold several messages, or part of one.
 */
export class Reassembler {
  private buf = new Uint8Array(0)

  push(chunk: Uint8Array): Uint8Array[] {
    const merged = new Uint8Array(this.buf.length + chunk.length)
    merged.set(this.buf, 0)
    merged.set(chunk, this.buf.length)
    this.buf = merged

    const out: Uint8Array[] = []
    for (;;) {
      const len = readLength(this.buf)
      if (!len) break
      if (len.length < len.headerLen) {
        // Corrupt length: drop everything to resynchronise.
        this.buf = new Uint8Array(0)
        break
      }
      if (this.buf.length < len.length) break
      out.push(this.buf.slice(0, len.length))
      this.buf = this.buf.slice(len.length)
    }
    return out
  }

  reset() {
    this.buf = new Uint8Array(0)
  }
}
