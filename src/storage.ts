import type { Item } from './model'

const DATABASE = 'fabric-board'
const VERSION = 2
const BOARD = 'local'

function boardDefaults(now: number) {
  return {
    id: BOARD,
    schemaVersion: VERSION,
    created: now,
    updated: now,
    coordinates: 'normalized',
    initialLight: false,
  }
}

export class ConflictError extends Error {
  constructor() {
    super('This item changed in another tab.')
    this.name = 'ConflictError'
  }
}

// Migrations run in IndexedDB's exclusive upgrade transaction. A failed
// migration leaves both the data and the previous database version intact.
function upgrade(open: IDBOpenDBRequest, from: number) {
  const db = open.result
  const tx = open.transaction!
  if (from < 1) {
    db.createObjectStore('items', { keyPath: 'id' })
    db.createObjectStore('media')
    db.createObjectStore('board', { keyPath: 'id' })
  }
  if (from < 2) {
    const items = tx.objectStore('items')
    items.createIndex('byMedia', 'mediaId')
    if (from === 1) {
      const rows = items.openCursor()
      rows.onsuccess = () => {
        const cursor = rows.result
        if (!cursor) return
        if (cursor.value.rev == null) cursor.update({ ...cursor.value, rev: 1 })
        cursor.continue()
      }
    }
    const board = tx.objectStore('board')
    const current = board.get(BOARD)
    current.onsuccess = () => {
      board.put({ ...boardDefaults(Date.now()), ...current.result, schemaVersion: VERSION })
    }
  }
}

function valid(item: Item): boolean {
  if (!item || typeof item.id !== 'string' || !item.id || typeof item.text !== 'string')
    return false
  const image = item.type === 'photo' || item.type === 'polaroid'
  if (!image && !['note', 'text', 'widget', 'letter', 'decor', 'drawing'].includes(item.type))
    return false
  if (item.type === 'drawing' && !item.drawing) return false
  if (['widget', 'letter', 'decor'].includes(item.type) && !item.stationery) return false
  if (item.boardId !== undefined && typeof item.boardId !== 'string') return false
  if (image ? typeof item.mediaId !== 'string' || !item.mediaId : item.mediaId != null) return false
  return (
    [item.x, item.y, item.width, item.height, item.angle, item.z, item.created, item.updated].every(
      Number.isFinite,
    ) &&
    item.width > 0 &&
    item.height > 0 &&
    Number.isSafeInteger(item.rev) &&
    item.rev >= 0
  )
}

function read<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export class BoardStore {
  private connection?: Promise<IDBDatabase>
  private channel?: BroadcastChannel
  private closed = false
  skippedRecords = 0

  constructor(onRemote: (id: string) => void) {
    // Notifications are only hints. Revision checks also work without them.
    try {
      this.channel = new BroadcastChannel(DATABASE)
      this.channel.onmessage = ({ data }) => {
        if (typeof data === 'string') onRemote(data)
      }
    } catch {
      /* Some private contexts disable BroadcastChannel. */
    }
  }

  private open() {
    if (this.closed) return Promise.reject(new Error('Storage is closed.'))
    if (this.connection) return this.connection
    const connection = new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(DATABASE, VERSION)
      let blocked = false
      open.onblocked = () => {
        blocked = true
        reject(new Error('Close other board tabs and reload to upgrade storage.'))
      }
      open.onupgradeneeded = ({ oldVersion }) => {
        if (blocked) open.transaction!.abort()
        else upgrade(open, oldVersion)
      }
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        if (blocked) return db.close()
        db.onclose = db.onversionchange = () => {
          db.close()
          if (this.connection === connection) this.connection = undefined
        }
        resolve(db)
      }
    })
    this.connection = connection
    connection.catch(() => {
      if (this.connection === connection) this.connection = undefined
    })
    return connection
  }

  async load(): Promise<Item[]> {
    const db = await this.open()
    const rows: Item[] = await read(db.transaction('items').objectStore('items').getAll())
    const items = rows.filter((item) => valid(item) && item.rev > 0)
    this.skippedRecords = rows.length - items.length
    return items.sort((a, b) => a.z - b.z || a.id.localeCompare(b.id))
  }

  async get(id: string): Promise<Item | undefined> {
    const db = await this.open()
    const item = await read(db.transaction('items').objectStore('items').get(id))
    if (item !== undefined && (!valid(item) || !item.rev)) throw new Error('Damaged board item.')
    return item
  }

  async media(id: string): Promise<Blob | undefined> {
    const db = await this.open()
    const blob = await read(db.transaction('media').objectStore('media').get(id))
    return blob instanceof Blob && blob.size > 0 ? blob : undefined
  }

  async save(item: Item, blob?: Blob): Promise<Item> {
    return this.write(structuredClone(item), false, blob)
  }

  async remove(item: Item): Promise<void> {
    await this.write(structuredClone(item), true)
  }

  private async write(item: Item, remove: boolean, blob?: Blob) {
    if (!valid(item)) throw new Error('Invalid board item.')
    const db = await this.open()
    // Read, compare, and write in one transaction. Even two tabs reaching
    // this line at the same time cannot both replace the same revision.
    const saved = await new Promise<Item>((resolve, reject) => {
      const tx = db.transaction(['items', 'media', 'board'], 'readwrite', { durability: 'strict' })
      const items = tx.objectStore('items')
      const media = tx.objectStore('media')
      const board = tx.objectStore('board')
      let reason: unknown
      tx.onabort = () => reject(reason ?? tx.error ?? new Error('The change was interrupted.'))
      tx.oncomplete = () => resolve(item)

      const meta = board.get(BOARD)
      const current = items.get(item.id)
      current.onsuccess = () => {
        try {
          const old: Item | undefined = current.result
          if (old ? !item.rev || old.rev !== item.rev : remove || item.rev !== 0)
            throw new ConflictError()
          if (old && old.type !== item.type) throw new Error('Item type changed.')
          const now = Math.max(Date.now(), (old?.updated ?? 0) + 1)
          if (remove) {
            items.delete(item.id)
          } else {
            if (item.mediaId && item.mediaId !== old?.mediaId) {
              if (!(blob instanceof Blob) || !blob.size) throw new Error('Missing image data.')
              // A duplicate key aborts the entire transaction, protecting
              // the original photograph and any other items using the key.
              media.add(blob, item.mediaId)
            } else if (blob) {
              throw new Error('A replacement image needs a new media ID.')
            }
            item.created = old?.created ?? item.created
            item.updated = now
            item.rev++
            items.put(item)
          }
          const previous = old?.mediaId
          if (previous && (remove || previous !== item.mediaId)) {
            const refs = items.index('byMedia').count(previous)
            refs.onsuccess = () => {
              if (refs.result === 0) media.delete(previous)
            }
          }
          const config = meta.result ?? boardDefaults(now)
          board.put({ ...config, updated: Math.max(config.updated || 0, now) })
        } catch (error) {
          reason = error
          tx.abort()
        }
      }
    })
    try {
      this.channel?.postMessage(item.id)
    } catch {
      /* Already committed. */
    }
    return saved
  }

  close() {
    this.closed = true
    this.channel?.close()
    this.connection?.then(
      (db) => db.close(),
      () => {},
    )
  }
}
