import { BoardStore, ConflictError } from './storage'
import type { Item, Media } from './model'
import { Piece } from './piece'

type Entry = {
  piece: Piece
  busy: boolean
  dirty: boolean
  removing: boolean
  remote: boolean
  timer?: number
  upload?: Media
}

interface Events {
  mount: (item: Item) => Piece
  unmount: (piece: Piece) => void
  report: (message: string) => void
  active: (piece: Piece) => boolean
}

// Every item has its own writer. Coalesce changes behind a running commit,
// preserving the newest Blob until a transaction for that exact key succeeds.
export class Repository {
  private entries = new Map<string, Entry>()
  private store = new BoardStore((id) => void this.refresh(id))
  private events: Events
  constructor(events: Events) {
    this.events = events
    const flush = () => {
      for (const entry of this.entries.values()) if (entry.dirty) void this.commit(entry)
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush()
    })
  }

  async load() {
    try {
      for (const item of await this.store.load()) {
        if (this.get(item.id)) continue
        try {
          this.attach(this.events.mount(item))
        } catch {
          this.store.skippedRecords++
        }
      }
      if (this.store.skippedRecords)
        this.events.report('Some items could not be read. Their saved records are unchanged.')
    } catch {
      this.events.report(
        'Browser storage is unavailable. Changes may only last until this tab closes.',
      )
    }
  }
  get(id: string) {
    return this.entries.get(id)?.piece
  }
  all() {
    return Array.from(this.entries.values(), (e) => e.piece)
  }
  async settled(ids: string[]) {
    for (let round = 0; round < 200; round++) {
      const entries = ids.map((id) => this.entries.get(id)).filter((e): e is Entry => !!e)
      if (!entries.some((e) => e.busy || e.dirty)) return
      for (const e of entries)
        if (e.dirty && !e.busy) {
          clearTimeout(e.timer)
          void this.commit(e)
        }
      await new Promise((resolve) => setTimeout(resolve, 15))
    }
    throw Error('Could not finish saving this change.')
  }
  restore(snapshot: Item, blob?: Blob) {
    const existing = this.get(snapshot.id),
      item = structuredClone(snapshot)
    item.rev = existing?.item.rev ?? 0
    const replace = item.mediaId && item.mediaId !== existing?.item.mediaId
    if (replace && !blob) throw Error('This photo is still loading.')
    const upload = replace
      ? {
          blob: blob!,
          mediaId: item.mediaId!,
          imageWidth: item.imageWidth,
          imageHeight: item.imageHeight,
          alt: item.alt,
          preview: URL.createObjectURL(blob!),
        }
      : undefined
    if (existing) {
      existing.item = item
      existing.render()
      this.save(existing, 0, upload)
    } else this.attach(this.events.mount(item), upload)
  }
  attach(piece: Piece, upload?: Media) {
    const { id, mediaId, rev } = piece.item
    const entry = { piece, busy: false, dirty: false, removing: false, remote: false }
    this.entries.set(id, entry)
    if (!rev) this.save(piece, 0, upload)
    else if (mediaId) void this.restoreMedia(piece, mediaId)
  }
  private async restoreMedia(piece: Piece, key: string) {
    try {
      const blob = await this.store.media(key)
      if (this.get(piece.item.id) !== piece || piece.item.mediaId !== key) return
      if (!blob) throw Error('Missing image')
      piece.setImage(blob)
    } catch {
      piece.face.querySelector('.film')?.classList.add('missing')
      this.events.report('A photograph could not be loaded. Select it to replace its image.')
    }
  }
  save(piece: Piece, delay = 0, upload?: Media) {
    const entry = this.entries.get(piece.item.id)
    if (!entry || entry.piece !== piece || entry.removing) return
    if (upload) {
      entry.upload = upload
      piece.setImage(upload.blob, upload.preview)
    }
    entry.dirty = true
    clearTimeout(entry.timer)
    if (delay) entry.timer = window.setTimeout(() => void this.commit(entry), delay)
    else void this.commit(entry)
  }
  remove(piece: Piece) {
    const entry = this.entries.get(piece.item.id)
    if (!entry || entry.piece !== piece) return
    piece.el.inert = true
    entry.removing = true
    entry.dirty = true
    clearTimeout(entry.timer)
    void this.commit(entry)
  }
  private detach(e: Entry) {
    clearTimeout(e.timer)
    this.entries.delete(e.piece.item.id)
    this.events.unmount(e.piece)
    e.piece.destroy()
  }
  private async commit(e: Entry) {
    const p = e.piece,
      id = p.item.id
    if (e.busy || !e.dirty || this.get(id) !== p) return
    e.busy = true
    e.dirty = false
    const removing = e.removing
    try {
      if (removing) {
        if (p.item.rev) await this.store.remove(p.item)
        this.detach(e)
        return
      }
      const result = await this.store.save(p.item, e.upload?.blob)
      p.item.rev = result.rev
      p.item.updated = result.updated
      if (e.upload?.mediaId === result.mediaId) e.upload = undefined
    } catch (error) {
      if (error instanceof ConflictError) {
        this.events.report(
          'Another tab saved a newer version of this item. Its version has been kept.',
        )
        this.detach(e)
        await this.refresh(id)
      } else {
        if (!removing && e.removing) {
          e.busy = false
          e.dirty = true
          return void this.commit(e)
        }
        p.el.inert = false
        e.dirty = !removing
        e.removing = false
        if (removing) this.events.report('Could not remove this item. Please try again.')
        else if (error instanceof DOMException && error.name === 'QuotaExceededError')
          this.events.report('Browser storage is full. This change has not been saved.')
        else
          this.events.report('This change was not saved. Keep the tab open and check site storage.')
      }
      e.busy = false
      return
    }
    e.busy = false
    if (e.dirty) void this.commit(e)
    else this.resume(p)
  }
  resume(p: Piece) {
    if (this.entries.get(p.item.id)?.remote) void this.refresh(p.item.id)
  }
  private async refresh(id: string) {
    try {
      const entry = this.entries.get(id)
      const next = await this.store.get(id)
      // A concurrent notification may have replaced the entry while we
      // were reading. Fetch against its current revision before deciding.
      if (this.entries.get(id) !== entry) return void this.refresh(id)
      if (entry) {
        if (entry.busy || entry.dirty || this.events.active(entry.piece)) {
          entry.remote = true
          return
        }
        entry.remote = false
        if (next && next.rev <= entry.piece.item.rev) return
        this.detach(entry)
      }
      if (next) this.attach(this.events.mount(next))
    } catch {
      this.events.report('Could not read changes from another tab. Reload to try again.')
    }
  }
}
