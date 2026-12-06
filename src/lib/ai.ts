import type { Article, ArticleLength, ArticleTone, ArticleType, CandidateChunk } from '../types'
import { uid } from './utils'

interface AIConfig { baseUrl: string; apiKey: string; model: string }
export interface GenerateOptions {
  candidates: CandidateChunk[]
  minChunks: number
  maxChunks: number
  tone: ArticleTone
  type: ArticleType
  length: ArticleLength
  mode: 'new' | 'different-context' | 'improve'
  previous?: Article
  feedback?: string[]
  customFeedback?: string
}

const TONE_PROMPTS: Record<ArticleTone, string> = {
  '冷靜克制': 'a calm, restrained, precise voice with measured pacing and understated emotion',
  '溫暖細膩': 'a warm, intimate, observant voice with empathy and delicate sensory detail',
  '機鋒幽默': 'a witty, playful voice with clever turns of phrase and light irony, never forced jokes',
  '優雅文學': 'an elegant, lyrical literary voice with rhythmic sentences and layered imagery',
  '懸疑張力': 'a tense, atmospheric voice with restrained suspense and compelling narrative momentum',
  '活力明快': 'a bright, energetic, conversational voice with vivid language and brisk pacing',
}

const TYPE_PROMPTS: Record<ArticleType, string> = {
  '評論': 'a magazine-quality opinion piece or cultural commentary with a clear thesis, nuanced analysis, and concrete examples',
  '對話': 'a natural scene-led story or dialogue-rich narrative with authentic contemporary English speech',
  '信件': 'a fully realized letter or email with a distinct writer, recipient, purpose, and convincing voice',
  '敘事': 'an original narrative with vivid scenes, a coherent arc, and emotional or intellectual depth',
  '隨筆': 'a reflective personal essay exploring one coherent idea through observations, memory, and examples',
  '報導': 'a polished feature article or report with a strong opening, specific details, and a clear narrative thread',
  '演講': 'a compelling original speech designed to be heard aloud, with rhythm, direct address, and a satisfying conclusion',
  '隨機驚喜': 'an original piece in a surprising form or genre you creatively choose; commit to it fully',
}

const LENGTH_PROMPTS: Record<ArticleLength, string> = {
  short: 'approximately 400–500 English words, 4–6 paragraphs',
  medium: 'approximately 650–800 English words, 6–8 paragraphs',
  long: 'approximately 950–1,150 English words, 8–11 paragraphs',
}

export function buildPrompt(options: GenerateOptions) {
  const candidateList = options.candidates.map((c, i) => `${i + 1}. id="${c.id}" | chunk=${JSON.stringify(c.text)} | requiredMeaning=${JSON.stringify(c.meaning || '(choose an idiomatic meaning yourself)')}`).join('\n')
  const mode = options.mode === 'different-context'
    ? 'Rewrite the previous article in a COMPLETELY DIFFERENT story background, topic, or genre. Keep the exact same candidate pool and choose naturally fitting chunks. Do not imitate the previous opening, imagery, or argument.'
    : options.mode === 'improve'
      ? `Rewrite with serious attention to this reader feedback: ${[...(options.feedback ?? []), options.customFeedback].filter(Boolean).join('; ') || 'improve naturalness and coherence'}.`
      : 'Create an entirely new original article from the candidate pool.'
  return `You are Lexical Chunks, an expert English editor and language-learning content designer.

TASK
Form: ${TYPE_PROMPTS[options.type]}.
Tone: ${TONE_PROMPTS[options.tone]}.
Length: ${LENGTH_PROMPTS[options.length]}.
${mode}

CANDIDATE POOL
${candidateList}

NON-NEGOTIABLE REQUIREMENTS
1. Select ONLY from the candidate pool, and use BETWEEN ${options.minChunks} and ${options.maxChunks} distinct chunks. Never invent extra target chunks.
2. Choose chunks that naturally cluster around ONE coherent theme. Quality and naturalness are far more important than using every candidate. If a chunk feels forced, do not use it.
3. If a candidate has a requiredMeaning, you MUST use the chunk in that exact intended sense. Preserve the idiom rather than paraphrasing it away.
4. Grammar, tense, number and phrasing may inflect naturally (e.g. "strike" -> "struck"). List every actual surface form exactly as it appears in the article.
5. Each selected chunk must literally occur in the content as its matchedSurfaceForm. Do not list unused chunks.
6. The article must be coherent, specific, emotionally or intellectually engaging, and suitable for a learner. No headings inside the content. No vocabulary list. No mention that this is a learning exercise.
7. Return ONE valid JSON object and nothing else. Do not wrap it in markdown.

JSON SCHEMA
{
  "title": "A compelling English title",
  "content": "The full article with paragraphs separated by \\n\\n",
  "usedChunks": [
    { "chunkId": "exact id from candidate pool", "matchedSurfaceForm": "exact form in content", "meaning": "concise Traditional Chinese contextual meaning" }
  ]
}`
}

function extractJson(raw: string): string {
  let text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start >= 0 && end > start) text = text.slice(start, end + 1)
  return text
}

function validateResponse(data: unknown, options: GenerateOptions) {
  if (!data || typeof data !== 'object') throw new Error('AI 回傳了無法識別的內容。')
  const item = data as { title?: unknown; content?: unknown; usedChunks?: unknown }
  if (typeof item.title !== 'string' || typeof item.content !== 'string') throw new Error('AI 回傳缺少文章標題或內容。')
  if (!Array.isArray(item.usedChunks)) throw new Error('AI 回傳缺少 usedChunks 清單。')
  const content = item.content
  const validIds = new Set(options.candidates.map(c => c.id))
  const usedChunks = item.usedChunks.filter((u): u is { chunkId: string; matchedSurfaceForm: string; meaning: string } => {
    if (!u || typeof u !== 'object') return false
    const value = u as Record<string, unknown>
    return typeof value.chunkId === 'string' && validIds.has(value.chunkId) &&
      typeof value.matchedSurfaceForm === 'string' && value.matchedSurfaceForm.trim().length > 0 &&
      typeof value.meaning === 'string'
  })
  const seen = new Set<string>()
  const verified = usedChunks.filter(u => {
    if (seen.has(u.chunkId)) return false
    seen.add(u.chunkId)
    return content.toLowerCase().includes(u.matchedSurfaceForm.trim().toLowerCase())
  })
  if (!verified.length) throw new Error('AI 沒有回傳可在文章中精準匹配的語塊，請再試一次。')
  if (verified.length < options.minChunks || verified.length > options.maxChunks) {
    throw new Error(`AI 使用了 ${verified.length} 個語塊，未落在要求的 ${options.minChunks}–${options.maxChunks} 個範圍內。請重試。`)
  }
  return {
    title: item.title.trim(),
    content: content.trim(),
    usedChunks: verified,
  }
}

export async function generateArticle(config: AIConfig, options: GenerateOptions): Promise<Article> {
  const base = config.baseUrl.trim().replace(/\/+$/, '')
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
  let response: Response
  const requestBody = {
    model: config.model,
    temperature: options.mode === 'new' ? 0.86 : 0.78,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: 'You write exceptional original English and return strictly valid JSON. All Chinese meanings must use Traditional Chinese.' },
      { role: 'user', content: buildPrompt(options) },
    ],
  }
  const send = (body: object) => fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  })
  try {
    response = await send(requestBody)
    // Some OpenAI-compatible local models reject response_format. Retry once
    // with the same strict JSON prompt but without that optional parameter.
    if (response.status === 400 || response.status === 422) {
      const errorBody = await response.text().catch(() => '')
      if (/response_format|json_object|unsupported/i.test(errorBody)) {
        const { response_format: _omitted, ...compatibleBody } = requestBody
        response = await send(compatibleBody)
      }
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') throw new Error('生成逾時，請檢查 API 連線或稍後再試。')
    throw new Error('無法連線到 API。請確認 Base URL、網路狀態，以及 API 是否允許瀏覽器跨域請求（CORS）。')
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '')
    let message = `API 請求失敗（${response.status}）`
    try { const parsed = JSON.parse(body); message = parsed.error?.message || message } catch { /* use status */ }
    if (response.status === 401) message = 'API Key 無效或已過期。'
    if (response.status === 429) message = 'API 額度不足或請求過於頻繁，請稍後再試。'
    throw new Error(message)
  }
  const payload = await response.json()
  const raw = payload?.choices?.[0]?.message?.content
  if (typeof raw !== 'string') throw new Error('API 沒有回傳文章內容。')
  let parsed: unknown
  try { parsed = JSON.parse(extractJson(raw)) }
  catch { throw new Error('AI 回傳的 JSON 格式不完整。請重試，或切換支援 JSON mode 的模型。') }
  const result = validateResponse(parsed, options)
  return {
    id: uid('article'), ...result, tone: options.tone, type: options.type, length: options.length,
    createdAt: Date.now(), candidateIds: options.candidates.map(c => c.id), settled: false,
    source: 'ai', generationPrompt: buildPrompt(options),
  }
}
