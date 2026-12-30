import type { Boards } from './boards'
import type { Repository } from './repository'
import type { Piece } from './piece'
import type { Item } from './model'

type State = { item: Item; blob?: Blob }
type Snapshot = { objects: State[]; library?: ReturnType<Boards['snapshot']>; page: string }
type Edit = { before: Snapshot; after: Snapshot; key: string; at: number }
export type Complete = (after?: Piece[]) => void
export function snapshot(pieces: Piece[]): State[] {
  return pieces.map((p) => ({ item: structuredClone(p.item), blob: p.blob }))
}
// Snapshot only the pieces touched by a command. Image bytes are immutable,
// so entries keep Blob references rather than copying pixels on every drag.
export class History {
  private undo: Edit[] = []
  private redo: Edit[] = []
  private busy = false
  constructor(
    private repo: Repository,
    private boards: Boards,
    private clear: () => void,
    private update: () => void,
    private report: (s: string) => void,
  ) {}
  get canUndo() {
    return !this.busy && !!this.undo.length
  }
  get canRedo() {
    return !this.busy && !!this.redo.length
  }
  get restoring() {
    return this.busy
  }
  begin(pieces: Piece[] = [], library = false, key = ''): Complete {
    const snap = (items: Piece[]): Snapshot => ({
      objects: snapshot(items),
      library: library ? this.boards.snapshot() : undefined,
      page: this.boards.page,
    })
    const before = snap(pieces)
    return (items = pieces) => {
      if (this.busy) return
      const after = snap(items),
        at = performance.now(),
        prev = this.undo.at(-1)
      if (key && prev?.key === key && at - prev.at < 650 && prev.after.page === after.page) {
        prev.after = after
        prev.at = at
      } else this.undo.push({ before, after, key, at })
      if (this.undo.length > 60) this.undo.shift()
      this.redo = []
    }
  }
  async travel(forward = false) {
    if (this.busy) return
    this.clear()
    const [from, to] = forward ? [this.redo, this.undo] : [this.undo, this.redo]
    const edit = from.at(-1)
    if (!edit) return
    const dest = forward ? edit.after : edit.before,
      source = forward ? edit.before : edit.after
    const ids = [...new Set([...dest.objects, ...source.objects].map((s) => s.item.id))]
    this.busy = true
    try {
      await this.repo.settled(ids)
      const keep = new Set(dest.objects.map((o) => o.item.id))
      for (const { item, blob } of dest.objects)
        if (item.mediaId && !blob && !this.repo.get(item.id)?.blob)
          throw Error('Please wait for the photograph to load.')
      if (dest.library) Object.assign(this.boards, structuredClone(dest.library))
      const book = this.boards.list.find((b) => b.pages.some((p) => p.id === dest.page))
      if (book) {
        this.boards.active = book.id
        book.page = dest.page
      }
      for (const id of ids) {
        const p = this.repo.get(id)
        if (p && !keep.has(id)) this.repo.remove(p)
      }
      for (const { item, blob } of dest.objects) this.repo.restore(item, blob)
      await this.repo.settled(ids)
      from.pop()
      to.push(edit)
      edit.at = -1000
    } catch (error) {
      this.report(error instanceof Error ? error.message : 'This change could not be restored.')
    } finally {
      this.busy = false
      this.update()
    }
  }
}
