/** A byte pipe to one hub. Messages arrive as raw notification chunks. */
export interface Transport {
  readonly kind: 'bluetooth' | 'sim'
  /** Device name as reported by the transport (may be empty until connected). */
  readonly name: string
  connect(): Promise<void>
  disconnect(): Promise<void>
  write(bytes: Uint8Array): Promise<void>
  onData(cb: (chunk: Uint8Array) => void): void
  onDisconnect(cb: () => void): void
}

export type WriteMode = 'withResponse' | 'withoutResponse'
