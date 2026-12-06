import Dexie, { type Table } from 'dexie'
import type { Article, Chunk, ReviewLog, AppSettings } from '../types'
import { DEFAULT_SETTINGS } from '../types'

class LexicalDatabase extends Dexie {
  chunks!: Table<Chunk, string>
  articles!: Table<Article, string>
  logs!: Table<ReviewLog, string>
  settings!: Table<AppSettings & { id: string }, string>

  constructor() {
    super('lexical-chunks-local')
    this.version(1).stores({
      chunks: 'id, text, nextReviewAt, createdAt, [text+meaning]',
      articles: 'id, createdAt, settled',
      logs: 'id, settledAt, articleId',
      settings: 'id',
    })
    // v2 removes the original bundled demo library and test articles. User
    // imported chunks are preserved; only records created by the old demo are
    // deleted. Article history is cleared because its schema predates tone/type.
    this.version(2).stores({
      chunks: 'id, text, nextReviewAt, createdAt, [text+meaning]',
      articles: 'id, createdAt, settled',
      logs: 'id, settledAt, articleId',
      settings: 'id',
    }).upgrade(async tx => {
      await tx.table('chunks').where('id').startsWith('seed_').delete()
      await tx.table('articles').clear()
      await tx.table('logs').clear()
      const settings = await tx.table<AppSettings & { id: string }, string>('settings').get('app')
      if (settings) {
        const { id: _id, ...values } = settings
        const migrated = { ...DEFAULT_SETTINGS, ...values, defaultTone: settings.defaultTone ?? DEFAULT_SETTINGS.defaultTone, defaultType: settings.defaultType ?? DEFAULT_SETTINGS.defaultType, language: settings.language ?? 'system' }
        delete (migrated as AppSettings & { defaultStyle?: unknown }).defaultStyle
        await tx.table('settings').put({ id: 'app', ...migrated })
      }
    })
  }
}

export const db = new LexicalDatabase()

let initPromise: Promise<void> | null = null
export function ensureSeed() {
  if (!initPromise) {
    initPromise = (async () => {
      const settings = await db.settings.get('app')
      if (!settings) await db.settings.add({ id: 'app', ...DEFAULT_SETTINGS })
    })().catch(err => { initPromise = null; throw err })
  }
  return initPromise
}

export async function getSettings(): Promise<AppSettings> {
  await ensureSeed()
  const stored = await db.settings.get('app')
  const { id: _id, ...values } = stored ?? { id: 'app' }
  return { ...DEFAULT_SETTINGS, ...values }
}

export async function saveSettings(settings: AppSettings) {
  await ensureSeed()
  await db.settings.put({ id: 'app', ...settings })
}

export async function getAllChunks() {
  await ensureSeed()
  return db.chunks.orderBy('createdAt').reverse().toArray()
}

export async function getAllArticles() {
  await ensureSeed()
  return db.articles.orderBy('createdAt').reverse().toArray()
}

export async function getAllLogs() {
  await ensureSeed()
  return db.logs.orderBy('settledAt').reverse().toArray()
}
