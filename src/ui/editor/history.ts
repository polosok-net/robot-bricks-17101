// Undo for one open program. Programs are never changed in place, so a step is simply the program
// as it was before an edit.
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals'
import type { Program } from '../../program/types'

const MAX_STEPS = 100

export class EditHistory {
  /** Told about every change, an undo included (it saves the program). */
  onEdit: ((p: Program) => void) | undefined
  private readonly steps = signal<readonly Program[]>([])
  readonly canUndo: ReadonlySignal<boolean> = computed(() => this.steps.value.length > 0)
  private readonly program: Signal<Program>
  /** What the last step changed, while more changes to it still belong to that step. */
  private open: string | null = null
  /** The program before a drag whose first change is already made. */
  private held: Program | null = null

  constructor(program: Signal<Program>) {
    this.program = program
  }

  /**
   * Changes the program, as one step back. Changes with the same `group` make one step together
   * until `seal` (a slider that is dragged changes its value many times).
   */
  edit(next: Program, group: string | null = null) {
    const before = this.held ?? this.program.peek()
    this.held = null
    if (next === before) return
    if (group === null || group !== this.open)
      this.steps.value = [...this.steps.peek(), before].slice(-MAX_STEPS)
    this.open = group
    this.put(next)
  }

  /** The finger or the key is up: the next change is a step of its own. */
  seal() {
    this.open = null
  }

  /** Between `hold` and the edit or `release` that ends the drag. */
  get dragging() {
    return this.held !== null
  }

  /** A first change of a drag, which the edit at its end takes into its step. */
  hold(next: Program) {
    this.held ??= this.program.peek()
    this.put(next)
  }

  /** The drag was cancelled: the program is as it was. */
  release() {
    const before = this.held
    this.held = null
    if (before) this.put(before)
  }

  undo() {
    const steps = this.steps.peek()
    const last = steps[steps.length - 1]
    if (!last || this.held) return
    this.open = null
    this.steps.value = steps.slice(0, -1)
    this.put(last)
  }

  private put(p: Program) {
    if (p === this.program.peek()) return
    this.program.value = p
    this.onEdit?.(p)
  }
}
