import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { IDBFactory } from 'fake-indexeddb'
import { BoardStore, ConflictError } from '../src/storage.ts'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
})

function store(t, callback = () => {}) {
  const db = new BoardStore(callback)
  t.after(() => db.close())
  return db
}

function sample(id, type = 'note') {
  return {
    id,
    type,
    x: 0.4,
    y: 0.6,
    width: 220,
    height: 240,
    angle: 3,
    z: 1,
    created: Date.now(),
    updated: Date.now(),
    rev: 0,
    text: 'first\nsecond',
    ...(type === 'photo' || type === 'polaroid' ? { mediaId: 'file-' + id } : {}),
  }
}

const image = (text) => new Blob([text], { type: 'image/png' })
const request = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

test('v1 upgrades in place and preserves the board, media and item fields', async (t) => {
  const open = indexedDB.open('fabric-board', 1)
  const picture = sample('one', 'polaroid')
  delete picture.rev
  open.onupgradeneeded = () => {
    const db = open.result
    db.createObjectStore('items', { keyPath: 'id' }).add(picture)
    db.createObjectStore('media').add(image('v1'), picture.mediaId)
    db.createObjectStore('board', { keyPath: 'id' }).add({ id: 'local', created: 100 })
  }
  const db = await request(open)
  db.close()
  const upgraded = store(t)
  assert.deepEqual(await upgraded.load(), [{ ...picture, rev: 1 }])
  assert.equal(await (await upgraded.media(picture.mediaId)).text(), 'v1')
  const check = await request(indexedDB.open('fabric-board'))
  const board = await request(check.transaction('board').objectStore('board').get('local'))
  assert.equal(board.created, 100)
  assert.equal(board.schemaVersion, 2)
  assert.equal(board.initialLight, false)
  check.close()
})

test('write snapshots are immutable and all four item types survive reopening', async (t) => {
  const db = store(t)
  const types = ['photo', 'polaroid', 'note', 'text']
  const saved = await Promise.all(
    types.map((type, i) => {
      const item = { ...sample(String(i), type), z: i }
      const pending = db.save(item, item.mediaId ? image(type) : undefined)
      item.text = 'uncommitted'
      return pending
    }),
  )
  const note = { ...saved[2], x: 0.57, width: 260, angle: -13, text: 'edited\nlines' }
  saved[2] = await db.save(note)
  assert.equal(saved[2].rev, 2)
  assert.equal(saved[2].created, note.created)
  assert.ok(saved[2].updated > note.updated)
  assert.equal(saved[0].text, 'first\nsecond')
  db.close()
  const next = store(t)
  assert.deepEqual(await next.load(), saved)
  assert.equal(await (await next.media(saved[0].mediaId)).text(), 'photo')
  assert.equal(await (await next.media(saved[1].mediaId)).text(), 'polaroid')
})

test('replace and delete remove only the intended blobs, even after a failed write', async (t) => {
  const db = store(t)
  const first = await db.save(sample('a', 'photo'), image('first'))
  const other = await db.save(sample('b', 'photo'), image('other'))
  await assert.rejects(db.save({ ...first, mediaId: 'missing' }), /Missing image/)
  await assert.rejects(db.save({ ...first, mediaId: other.mediaId }, image('bad')), {
    name: 'ConstraintError',
  })
  assert.deepEqual(await db.get(first.id), first)
  assert.equal(await (await db.media(first.mediaId)).text(), 'first')
  const replaced = await db.save({ ...first, mediaId: 'new' }, image('replacement'))
  assert.equal(await db.media(first.mediaId), undefined)
  assert.equal(await (await db.media('new')).text(), 'replacement')
  await db.remove(replaced)
  assert.equal(await db.media('new'), undefined)
  assert.equal(await db.get(first.id), undefined)
  assert.equal(await (await db.media(other.mediaId)).text(), 'other')
  assert.deepEqual(await store(t).load(), [other])
})

test(
  'other tabs see commits and stale writers cannot overwrite, delete or resurrect',
  { timeout: 4000 },
  async (t) => {
    const a = store(t)
    let b
    const notified = new Promise((resolve) => {
      b = store(t, resolve)
    })
    const first = await a.save(sample('a'))
    assert.equal(await notified, first.id)
    const copy = await b.get(first.id)
    const results = await Promise.allSettled([
      a.save({ ...first, text: 'left' }),
      b.save({ ...copy, text: 'right' }),
    ])
    const winner = results.find((result) => result.status === 'fulfilled').value
    assert.ok(
      results.find((result) => result.status === 'rejected').reason instanceof ConflictError,
    )
    await assert.rejects(a.remove(first), ConflictError)
    await assert.rejects(a.save(sample('a')), ConflictError)
    assert.deepEqual(await b.get(first.id), winner)
    await a.remove(winner)
    await assert.rejects(b.save(winner), ConflictError)
    assert.deepEqual(await b.load(), [])
  },
)

test('a missing board record is rebuilt and legacy shared images remain until last use', async (t) => {
  const db = store(t)
  const first = await db.save(sample('a', 'photo'), image('shared'))
  const second = { ...first, id: 'b' }
  const raw = await request(indexedDB.open('fabric-board'))
  const tx = raw.transaction(['board', 'items'], 'readwrite')
  tx.objectStore('board').delete('local')
  await request(tx.objectStore('items').add(second))
  await db.remove(first)
  assert.equal(await (await db.media(first.mediaId)).text(), 'shared')
  assert.equal(
    (await request(raw.transaction('board').objectStore('board').get('local'))).schemaVersion,
    2,
  )
  await db.remove(second)
  assert.equal(await db.media(first.mediaId), undefined)
  raw.close()
})

test('a damaged record is retained without blocking unrelated work', async (t) => {
  const db = store(t)
  const good = await db.save(sample('ok'))
  const raw = await request(indexedDB.open('fabric-board'))
  await request(raw.transaction('items', 'readwrite').objectStore('items').add({ id: 'bad' }))
  await request(raw.transaction('media', 'readwrite').objectStore('media').add('oops', 'broken'))
  assert.deepEqual(await db.load(), [good])
  assert.equal(db.skippedRecords, 1)
  await assert.rejects(db.get('bad'), /Damaged/)
  assert.equal(await db.media('broken'), undefined)
  await assert.rejects(db.save({ ...good, width: NaN }), /Invalid/)
  await db.save({ ...good, text: 'edit' })
  assert.deepEqual(await request(raw.transaction('items').objectStore('items').get('bad')), {
    id: 'bad',
  })
  raw.close()
})

test('a newer application can upgrade without an old tab blocking or downgrading it', async (t) => {
  const old = store(t)
  const item = await old.save(sample('test'))
  const newer = await request(indexedDB.open('fabric-board', 3))
  await assert.rejects(old.save(item), { name: 'VersionError' })
  assert.deepEqual(
    await request(newer.transaction('items').objectStore('items').get(item.id)),
    item,
  )
  newer.close()
})
