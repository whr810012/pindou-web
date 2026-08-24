import {
  deserializeSourcePixels,
  serializeSourcePixels,
  type SerializedSourcePixels,
} from '@pindou/app-shared'

const DB_NAME = 'pindou-source-v1'
const STORE_NAME = 'originals'
const DB_VERSION = 1

export interface SourceImageRecord {
  width: number
  height: number
  pixels: Uint8ClampedArray
}

const memory = new Map<string, SerializedSourcePixels>()

function cloneRecord(record: SerializedSourcePixels): SerializedSourcePixels {
  return {
    width: record.width,
    height: record.height,
    buffer: record.buffer.slice(0),
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 操作失败'))
  })
}

export const SourceImageStore = {
  async put(id: string, width: number, height: number, pixels: Uint8ClampedArray): Promise<void> {
    const record = serializeSourcePixels(width, height, pixels)
    memory.set(id, cloneRecord(record))
    const db = await openDb()
    if (!db) return
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record, id)
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 写入失败'))
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 写入中止'))
      })
    } finally {
      db.close()
    }
  },

  async get(id: string): Promise<SourceImageRecord | null> {
    const db = await openDb()
    if (db) {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const stored = await idbRequest(
          tx.objectStore(STORE_NAME).get(id) as IDBRequest<SerializedSourcePixels | undefined>,
        )
        db.close()
        if (stored?.buffer) {
          memory.set(id, cloneRecord(stored))
          return deserializeSourcePixels(stored)
        }
      } catch {
        db.close()
      }
    }
    const fallback = memory.get(id)
    return fallback ? deserializeSourcePixels(cloneRecord(fallback)) : null
  },

  async remove(id: string): Promise<void> {
    memory.delete(id)
    const db = await openDb()
    if (!db) return
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 删除失败'))
      })
    } finally {
      db.close()
    }
  },

  async copy(fromId: string, toId: string): Promise<void> {
    const source = await this.get(fromId)
    if (!source) return
    await this.put(toId, source.width, source.height, source.pixels)
  },
}
