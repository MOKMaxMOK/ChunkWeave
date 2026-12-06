import type { Article, Chunk, MemoryUpdate, ReviewLog } from '../types'
import { db } from './db'
import { clamp, uid } from './utils'

const DAY = 86_400_000

/**
 * Weighted sampling without replacement.
 * Due urgency is exponential in overdue days; lapses and fuzzy history add a
 * stable difficulty boost. EF shrinks when a chunk repeatedly feels fuzzy.
 */
export function memoryWeight(chunk: Chunk, now = Date.now()) {
  const overdueDays = Math.max(0, (now - chunk.nextReviewAt) / DAY)
  const urgency = 1 + Math.log1p(overdueDays) * 1.85 + Math.min(overdueDays, 60) * 0.025
  const difficultyBoost = 1 + chunk.fuzzyCount * 0.32 + chunk.lapses * 0.22
  const easeFactor = clamp(chunk.ease / 2.5, 0.62, 1.28)
  const newBoost = chunk.repetitions === 0 ? 1.16 : 1
  return urgency * difficultyBoost * easeFactor * newBoost
}

function weightedSample(pool: Chunk[], count: number): Chunk[] {
  if (count >= pool.length) return [...pool]
  const selected: Chunk[] = []
  const remaining = [...pool]
  while (selected.length < count && remaining.length) {
    const weights = remaining.map(c => memoryWeight(c))
    const total = weights.reduce((a, b) => a + b, 0)
    let ticket = Math.random() * total
    let index = remaining.length - 1
    for (let i = 0; i < remaining.length; i++) {
      ticket -= weights[i]
      if (ticket <= 0) { index = i; break }
    }
    selected.push(remaining[index])
    remaining.splice(index, 1)
  }
  return selected
}

export interface SamplingOptions {
  minChunks: number
  maxChunks: number
  reviewRatio: number
  oversampleFactor?: number
}

export function sampleCandidates(chunks: Chunk[], options: SamplingOptions) {
  if (!chunks.length) return []
  const target = Math.round((options.minChunks + options.maxChunks) / 2)
  const desired = Math.min(chunks.length, Math.max(target + 5, options.maxChunks * (options.oversampleFactor ?? 4)))
  const reviewCount = Math.round(desired * options.reviewRatio / 100)
  const now = Date.now()
  const reviews = chunks.filter(c => c.repetitions > 0)
  const fresh = chunks.filter(c => c.repetitions === 0)
  const reviewPicks = weightedSample(reviews, Math.min(reviewCount, reviews.length))
  const freshPicks = weightedSample(fresh, Math.min(desired - reviewPicks.length, fresh.length))
  const pickedIds = new Set([...reviewPicks, ...freshPicks].map(c => c.id))
  const rest = weightedSample(chunks.filter(c => !pickedIds.has(c.id)), desired - pickedIds.size)
  return [...reviewPicks, ...freshPicks, ...rest]
}

export function scheduleReview(chunk: Chunk, fuzzy: boolean): Chunk {
  const now = Date.now()
  if (fuzzy) {
    const lapses = chunk.lapses + 1
    return {
      ...chunk,
      lastReviewedAt: now,
      nextReviewAt: now + Math.round(10 * 60 * 1000),
      interval: 0,
      repetitions: 0,
      ease: clamp(chunk.ease - 0.25, 1.3, 3.0),
      lapses,
      fuzzyCount: chunk.fuzzyCount + 1,
      totalReads: chunk.totalReads + 1,
    }
  }
  let interval: number
  if (chunk.repetitions === 0) interval = 1
  else if (chunk.repetitions === 1) interval = clamp(Math.round(3 * chunk.ease), 3, 6)
  else interval = clamp(Math.round(chunk.interval * chunk.ease), 1, 365)
  return {
    ...chunk,
    lastReviewedAt: now,
    nextReviewAt: now + interval * DAY,
    interval,
    repetitions: chunk.repetitions + 1,
    ease: clamp(chunk.ease + 0.03, 1.3, 3.0),
    totalReads: chunk.totalReads + 1,
  }
}

export async function settleArticle(article: Article, updates: MemoryUpdate[]): Promise<ReviewLog> {
  const fuzzyMap = new Map(updates.filter(u => u.fuzzy).map(u => [u.chunkId, true]))
  const relevantIds = [...new Set(article.usedChunks.map(u => u.chunkId))]
  const chunks = await db.chunks.bulkGet(relevantIds)
  const log: ReviewLog = {
    id: uid('review'), articleId: article.id, settledAt: Date.now(),
    chunkIds: relevantIds, fuzzyIds: relevantIds.filter(id => fuzzyMap.has(id)),
  }
  await db.transaction('rw', db.chunks, db.articles, db.logs, async () => {
    for (const chunk of chunks) {
      if (chunk) await db.chunks.put(scheduleReview(chunk, fuzzyMap.has(chunk.id)))
    }
    await db.articles.update(article.id, { settled: true })
    await db.logs.add(log)
  })
  return log
}

export function masteryLabel(chunk: Chunk) {
  if (chunk.repetitions === 0) return '新語塊'
  if (chunk.fuzzyCount > 0 && chunk.repetitions <= 2) return '需要關注'
  if (chunk.interval >= 21) return '穩定掌握'
  if (chunk.interval >= 7) return '逐漸熟悉'
  return '正在記憶'
}

export function nextReviewLabel(chunk: Chunk) {
  const diff = chunk.nextReviewAt - Date.now()
  if (diff <= 0) return '現在可複習'
  if (diff < 86_400_000) return `${Math.ceil(diff / 3_600_000)} 小時後`
  return `${Math.ceil(diff / DAY)} 天後`
}
