export type View = 'home' | 'reader' | 'library' | 'insights'
export type ClearCategory = 'chunks' | 'articles' | 'logs' | 'settings'
export type Language = 'en' | 'zh-Hant'
export type LanguageSetting = Language | 'system'

/** The voice and emotional register of the writing. */
export type ArticleTone = '冷靜克制' | '溫暖細膩' | '機鋒幽默' | '優雅文學' | '懸疑張力' | '活力明快'
/** The structural form of the article. */
export type ArticleType = '評論' | '對話' | '信件' | '敘事' | '隨筆' | '報導' | '演講' | '隨機驚喜'
export type ArticleLength = 'short' | 'medium' | 'long'

export interface Chunk {
  id: string
  text: string
  meaning: string
  createdAt: number
  lastReviewedAt: number | null
  nextReviewAt: number
  ease: number
  interval: number
  repetitions: number
  lapses: number
  fuzzyCount: number
  totalReads: number
}

export interface UsedChunk {
  chunkId: string
  matchedSurfaceForm: string
  meaning: string
}

export interface CandidateChunk {
  id: string
  text: string
  meaning: string
}

export interface Article {
  id: string
  title: string
  content: string
  tone: ArticleTone
  type: ArticleType
  length: ArticleLength
  createdAt: number
  candidateIds: string[]
  usedChunks: UsedChunk[]
  settled: boolean
  source: 'ai'
  generationPrompt?: string
}

export interface ReviewLog {
  id: string
  articleId: string
  settledAt: number
  chunkIds: string[]
  fuzzyIds: string[]
}

export interface AppSettings {
  baseUrl: string
  apiKey: string
  model: string
  minChunks: number
  maxChunks: number
  reviewRatio: number
  oversampleFactor: number
  defaultTone: ArticleTone
  defaultType: ArticleType
  defaultLength: ArticleLength
  theme: 'light' | 'dark' | 'system'
  language: LanguageSetting
}

export interface MemoryUpdate {
  chunkId: string
  fuzzy: boolean
}

export interface BackupData {
  app: 'lexical-chunks'
  version: 2
  exportedAt: number
  chunks: Chunk[]
  articles: Article[]
  logs: ReviewLog[]
  settings: AppSettings
}

export const DEFAULT_SETTINGS: AppSettings = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  minChunks: 20,
  maxChunks: 30,
  reviewRatio: 60,
  oversampleFactor: 4,
  defaultTone: '冷靜克制',
  defaultType: '評論',
  defaultLength: 'medium',
  theme: 'system',
  language: 'system',
}

export const TONES: ArticleTone[] = ['冷靜克制', '溫暖細膩', '機鋒幽默', '優雅文學', '懸疑張力', '活力明快']
export const ARTICLE_TYPES: ArticleType[] = ['評論', '對話', '信件', '敘事', '隨筆', '報導', '演講', '隨機驚喜']
export const LENGTH_LABELS: Record<ArticleLength, string> = {
  short: '短篇 · 約 400 字',
  medium: '中篇 · 約 700 字',
  long: '長篇 · 約 1,000 字',
}
