import type { AppSettings, Article, ArticleTone, ArticleType, BackupData, Chunk } from '../types'
import { DEFAULT_SETTINGS } from '../types'
import { db, getAllArticles, getAllChunks, getAllLogs, getSettings } from './db'
import { normalizeKey, normalizeText, uid } from './utils'

const SEPARATOR = /\s*(?:\||\t+|\s[-–—]\s|：|:|,)\s*/

export interface ParsedLine {
  text: string
  meaning: string
}

/** Split on the first recognized separator; unseparated entries become text-only. */
export function parseImportLine(line: string): ParsedLine | null {
  const clean = line.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g, '').trim()
  if (!clean || clean.startsWith('#')) return null
  const parts = clean.split(SEPARATOR)
  const text = normalizeText(parts[0])
  if (!text) return null
  return { text, meaning: normalizeText(parts.slice(1).join(' ')) }
}

export function parseImportText(input: string): ParsedLine[] {
  return input.split(/\r?\n/).map(parseImportLine).filter((x): x is ParsedLine => Boolean(x))
}

export interface ImportResult {
  added: number
  enriched: number
  duplicates: number
  invalid: number
}

export async function importChunks(input: string): Promise<ImportResult> {
  const result: ImportResult = { added: 0, enriched: 0, duplicates: 0, invalid: 0 }
  const parsed = parseImportText(input)
  const existing = await getAllChunks()
  const byKey = new Map(existing.map(c => [normalizeKey(c.text), c]))
  const pending = new Map<string, Chunk>()

  for (const item of parsed) {
    const key = normalizeKey(item.text)
    if (!key || item.text.length > 180 || item.meaning.length > 500) { result.invalid++; continue }
    const current = byKey.get(key) ?? pending.get(key)
    if (current) {
      if (!current.meaning && item.meaning) {
        current.meaning = item.meaning
        result.enriched++
      } else result.duplicates++
    } else {
      const chunk: Chunk = {
        id: uid('chunk'), text: item.text, meaning: item.meaning,
        createdAt: Date.now(), lastReviewedAt: null, nextReviewAt: Date.now(),
        ease: 2.5, interval: 0, repetitions: 0, lapses: 0, fuzzyCount: 0, totalReads: 0,
      }
      pending.set(key, chunk)
      byKey.set(key, chunk)
      result.added++
    }
  }

  await db.transaction('rw', db.chunks, async () => {
    if (result.added) await db.chunks.bulkAdd([...pending.values()].filter(c => !existing.some(e => e.id === c.id)))
    const toUpdate = existing.filter(c => [...byKey.values()].some(v => v.id === c.id && v.meaning !== c.meaning))
    if (toUpdate.length) {
      for (const chunk of toUpdate) await db.chunks.update(chunk.id, { meaning: byKey.get(normalizeKey(chunk.text))!.meaning })
    }
  })
  return result
}

export async function createChunk(text: string, meaning: string) {
  const now = Date.now()
  const chunk: Chunk = {
    id: uid('chunk'), text: normalizeText(text), meaning: normalizeText(meaning), createdAt: now,
    lastReviewedAt: null, nextReviewAt: now, ease: 2.5, interval: 0, repetitions: 0,
    lapses: 0, fuzzyCount: 0, totalReads: 0,
  }
  await db.chunks.add(chunk)
  return chunk
}

export async function updateChunk(id: string, patch: Partial<Chunk>) {
  await db.chunks.update(id, patch)
}

export async function deleteChunk(id: string) {
  await db.chunks.delete(id)
}

export async function exportBackup(): Promise<BackupData> {
  const [chunks, articles, logs, settings] = await Promise.all([getAllChunks(), getAllArticles(), getAllLogs(), getSettings()])
  return { app: 'lexical-chunks', version: 2, exportedAt: Date.now(), chunks, articles, logs, settings }
}

function isChunk(value: unknown): value is Chunk {
  if (!value || typeof value !== 'object') return false
  const c = value as Chunk
  return typeof c.id === 'string' && typeof c.text === 'string' && typeof c.meaning === 'string' && Number.isFinite(c.createdAt)
}

export async function importBackup(input: unknown) {
  if (!input || typeof input !== 'object') throw new Error('這不是有效的備份檔案。')
  const data = input as BackupData
  if (data.app !== 'lexical-chunks' || ![1, 2].includes(data.version)) throw new Error('備份格式不支援，請選擇語塊 App 匯出的 JSON。')
  if (!Array.isArray(data.chunks) || !data.chunks.every(isChunk)) throw new Error('備份中的詞庫資料已損毀。')
  const legacyMap: Record<string, [ArticleTone, ArticleType]> = {
    '科技評論': ['冷靜克制', '評論'], '日常對話': ['活力明快', '對話'], '商務職場': ['冷靜克制', '敘事'],
    '哲學隨筆': ['優雅文學', '隨筆'], '文學敘事': ['優雅文學', '敘事'], '隨機驚喜': ['活力明快', '隨機驚喜'],
  }
  const legacy = Number(data.version) === 1
  const chunks = legacy ? data.chunks.filter(c => !c.id.startsWith('seed_')) : data.chunks
  const articles: Article[] = legacy
    ? (Array.isArray(data.articles) ? data.articles : []).filter(item => (item as { source?: string }).source !== 'demo').map(item => {
      const old = item as Article & { style?: string }
      const [tone, type] = legacyMap[old.style ?? ''] ?? ['冷靜克制', '評論']
      return { ...old, tone, type, source: 'ai' }
    })
    : (Array.isArray(data.articles) ? data.articles : [])
  const logs = legacy ? [] : (Array.isArray(data.logs) ? data.logs : [])
  const rawSettings = data.settings as (AppSettings & { defaultStyle?: string }) | undefined
  const [legacyTone, legacyType] = legacyMap[rawSettings?.defaultStyle ?? ''] ?? [DEFAULT_SETTINGS.defaultTone, DEFAULT_SETTINGS.defaultType]
  const settings: AppSettings = { ...DEFAULT_SETTINGS, ...rawSettings, defaultTone: rawSettings?.defaultTone ?? legacyTone, defaultType: rawSettings?.defaultType ?? legacyType, language: rawSettings?.language ?? 'system' }
  delete (settings as AppSettings & { defaultStyle?: string }).defaultStyle
  await db.transaction('rw', db.chunks, db.articles, db.logs, db.settings, async () => {
    await db.chunks.clear(); await db.chunks.bulkAdd(chunks)
    await db.articles.clear(); if (articles.length) await db.articles.bulkAdd(articles)
    await db.logs.clear(); if (logs.length) await db.logs.bulkAdd(logs)
    await db.settings.put({ id: 'app', ...settings })
  })
  return { chunks: chunks.length, articles: articles.length }
}
