import {
  openDB,
  type DBSchema,
  type IDBPTransaction,
  type IndexKey,
  type IndexNames,
  type StoreNames,
  type StoreValue,
} from 'idb'
import type { Bookmark, BookmarkColor, Conversation, MsgNode, NodeStatus, Thread } from './types'

interface Schema extends DBSchema {
  conversations: { key: string; value: Conversation; indexes: { updatedAt: number } }
  threads: { key: string; value: Thread; indexes: { conversationId: string; parentThreadId: string } }
  nodes: {
    key: string
    value: MsgNode
    indexes: { conversationId: string; threadId: string; parentId: string; status: NodeStatus }
  }
  bookmarks: {
    key: string
    value: Bookmark
    indexes: { conversationId: string; nodeId: string; threadId: string; color: BookmarkColor; createdAt: number }
  }
}

export type Store = StoreNames<Schema>
type Value<S extends Store> = StoreValue<Schema, S>
type ReadTx<S extends Store[]> = IDBPTransaction<Schema, S, 'readonly'>
type WriteTx<S extends Store[]> = IDBPTransaction<Schema, S, 'readwrite'>

export const STORES = ['conversations', 'threads', 'nodes', 'bookmarks'] as const satisfies Store[]

const INDEXES: { [S in Store]: IndexNames<Schema, S>[] } = {
  conversations: ['updatedAt'],
  threads: ['conversationId', 'parentThreadId'],
  nodes: ['conversationId', 'threadId', 'parentId', 'status'],
  bookmarks: ['conversationId', 'nodeId', 'threadId', 'color', 'createdAt'],
}

// The name keeps the app's old name (BranchChat) so existing data survives the rename.
// The data was first written by Dexie, which stored its schema version 1 as IndexedDB
// version 10; this opens the same stores and indexes at that version, so it loads untouched.
const dbPromise = openDB<Schema>('branchchat', 10, {
  upgrade(db) {
    for (const name of STORES) {
      if (db.objectStoreNames.contains(name)) continue
      const store = db.createObjectStore(name, { keyPath: 'id' })
      for (const index of INDEXES[name] as string[]) store.createIndex(index as never, index)
    }
  },
})

// ---- Change notifications (what makes `useLiveQuery` live) ----

const listeners = new Set<{ stores: readonly Store[]; run: () => void }>()
const changed = new Set<Store>()

/** Call `run` whenever a write to any of `stores` commits. Returns an unsubscribe function. */
export function subscribe(stores: readonly Store[], run: () => void): () => void {
  const listener = { stores, run }
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify(stores: readonly Store[]) {
  // Batch writes that commit in the same tick into one round of re-queries.
  if (!changed.size) queueMicrotask(flushChanges)
  for (const s of stores) changed.add(s)
}

function flushChanges() {
  const stores = [...changed]
  changed.clear()
  for (const l of listeners) if (l.stores.some((s) => stores.includes(s))) l.run()
}

// ---- Transactions ----

/** Read from several stores in one transaction, so all results come from the same snapshot. */
export async function read<S extends Store[], T>(stores: S, fn: (tx: ReadTx<S>) => Promise<T>): Promise<T> {
  const tx = (await dbPromise).transaction(stores, 'readonly')
  const result = await fn(tx)
  await tx.done
  return result
}

/**
 * Write atomically: if `fn` throws, nothing it did is kept. Live queries on `stores`
 * re-run once the transaction commits. `fn` must only await requests on `tx`
 * (IndexedDB commits a transaction as soon as it has nothing pending).
 */
export async function write<S extends Store[], T>(stores: S, fn: (tx: WriteTx<S>) => Promise<T>): Promise<T> {
  const tx = (await dbPromise).transaction(stores, 'readwrite')
  const done = tx.done
  let result: T
  try {
    result = await fn(tx)
  } catch (err) {
    done.catch(() => {})
    try {
      tx.abort()
    } catch {
      // already finished
    }
    throw err
  }
  await done
  notify(stores)
  return result
}

// ---- Shorthands ----

export async function get<S extends Store>(store: S, id: string): Promise<Value<S> | undefined> {
  return (await dbPromise).get(store, id)
}

export async function getAll<S extends Store>(store: S): Promise<Value<S>[]> {
  return (await dbPromise).getAll(store)
}

/** All records whose `index` equals `value`. */
export async function where<S extends Store, I extends IndexNames<Schema, S>>(
  store: S,
  index: I,
  value: IndexKey<Schema, S, I>,
): Promise<Value<S>[]> {
  return (await dbPromise).getAllFromIndex(store, index, value)
}

/**
 * Merge `changes` into an existing record. Keys set to `undefined` are removed.
 * Returns false (and writes nothing) when there's no record with that id.
 */
export function update<S extends Store>(store: S, id: string, changes: Partial<Value<S>>): Promise<boolean> {
  return write([store], async (tx) => {
    const os = tx.objectStore(store)
    const current = await os.get(id)
    if (!current) return false
    const next: Record<string, unknown> = { ...current, ...changes }
    for (const key of Object.keys(changes)) if (next[key] === undefined) delete next[key]
    await os.put(next as unknown as Value<S>)
    return true
  })
}

export function remove(store: Store, id: string): Promise<void> {
  return write([store], (tx) => tx.objectStore(store).delete(id))
}

/** Empty every store (used by tests). */
export function clearAll(): Promise<void> {
  return write([...STORES], async (tx) => {
    await Promise.all(STORES.map((s) => tx.objectStore(s).clear()))
  })
}

export async function count(store: Store): Promise<number> {
  return (await dbPromise).count(store)
}
