import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCheck, Clock3, EyeOff, Highlighter, Info, List, MessageSquarePlus, Plus, RefreshCcw, Settings2, Sparkles, Upload, X } from 'lucide-react'
import type { Article, Chunk, UsedChunk } from '../types'
import { escapeRegExp, cn } from '../lib/utils'
import { masteryLabel, nextReviewLabel } from '../lib/memory'
import { useI18n } from '../i18n'
import { Modal, Spinner } from './ui'

interface ReaderProps {
  article: Article; chunks: Chunk[]; highlight: boolean; onHighlight: (value: boolean) => void
  generating: boolean; fuzzy: Set<string>; onFuzzy: (id: string, value: boolean) => void
  onNext: () => void; onRegenerate: (mode: 'different-context' | 'improve', feedback?: string[], custom?: string) => void
  onCapture: (text: string) => void; onHome: () => void; onSettings: () => void
}
interface SelectionState { text: string; x: number; y: number }
interface PopoverState { used: UsedChunk; x: number; y: number }
const FEEDBACK_OPTIONS = ['語塊拼湊太生硬', '語塊被強行拆散', '難度過高', '題材無聊', '邏輯不通', '表達不地道']

export function Reader({ article, chunks, highlight, onHighlight, generating, fuzzy, onFuzzy, onNext, onRegenerate, onCapture, onHome, onSettings }: ReaderProps) {
  const { t, language } = useI18n()
  const fmt = (key: string, vars: Record<string, string | number>) => { let value = t(key); for (const [k, v] of Object.entries(vars)) value = value.replaceAll(`{${k}}`, String(v)); return value }
  const [selection, setSelection] = useState<SelectionState | null>(null)
  const [popover, setPopover] = useState<PopoverState | null>(null)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [feedback, setFeedback] = useState<string[]>([])
  const [custom, setCustom] = useState('')
  const [progress, setProgress] = useState(0)
  const [railOpen, setRailOpen] = useState(true)
  const contentRef = useRef<HTMLDivElement>(null)
  const chunkMap = useMemo(() => new Map(chunks.map(c => [c.id, c])), [chunks])
  const usedMap = useMemo(() => new Map(article.usedChunks.map(u => [u.chunkId.toLowerCase(), u])), [article.usedChunks])
  const wordCount = useMemo(() => article.content.split(/\s+/).filter(Boolean).length, [article.content])

  useEffect(() => { setSelection(null); setPopover(null); setFeedbackOpen(false); setFeedback([]); setCustom(''); setProgress(0); if (contentRef.current) contentRef.current.scrollTop = 0 }, [article.id])
  const onScroll = () => { const el = contentRef.current; if (!el) return; const scrollable = el.scrollHeight - el.clientHeight; setProgress(scrollable > 0 ? Math.min(100, el.scrollTop / scrollable * 100) : 100) }
  const readSelection = useCallback(() => {
    setTimeout(() => {
      const selected = window.getSelection(); const text = selected?.toString().replace(/\s+/g, ' ').trim() ?? ''
      if (!text || text.length < 2 || text.length > 240 || !selected?.rangeCount) { setSelection(null); return }
      const range = selected.getRangeAt(0)
      if (!contentRef.current?.contains(range.commonAncestorContainer)) { setSelection(null); return }
      const rect = range.getBoundingClientRect(); setSelection({ text, x: Math.min(window.innerWidth - 150, Math.max(80, rect.left + rect.width / 2)), y: Math.max(80, rect.top - 12) })
    }, 20)
  }, [])
  const openChunk = (used: UsedChunk, element: HTMLElement) => { const rect = element.getBoundingClientRect(); setSelection(null); setPopover({ used, x: Math.min(window.innerWidth - 308, Math.max(16, rect.left)), y: Math.min(window.innerHeight - 290, rect.bottom + 10) }) }
  const locateChunk = (id: string) => { const el = contentRef.current?.querySelector<HTMLElement>(`[data-chunk-id="${CSS.escape(id)}"]`); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('located'); setTimeout(() => el.classList.remove('located'), 1500); openChunk(usedMap.get(id.toLowerCase())!, el) }
  const submitFeedback = () => { setFeedbackOpen(false); onRegenerate('improve', feedback, custom.trim()) }
  const nextLabel = (chunk?: Chunk) => { if (!chunk) return '—'; const diff = chunk.nextReviewAt - Date.now(); if (diff <= 0) return t('現在可複習'); if (diff < 86_400_000) return fmt('小時後', { n: Math.ceil(diff / 3_600_000) }); return fmt('天後', { n: Math.ceil(diff / 86_400_000) }) }

  return <div className={cn('reader-page', !railOpen && 'rail-closed')}><div className="reader-scroll" ref={contentRef} onScroll={onScroll} onClick={e => { if (!(e.target as HTMLElement).closest('.chunk-popover') && !(e.target as HTMLElement).closest('.chunk-token')) setPopover(null) }}><div className="reader-progress"><span style={{ width: `${progress}%` }} /></div><div className="reader-container"><button className="back-link" onClick={onHome}><ArrowLeft size={15} /> {t('返回閱讀工作台')}</button><div className="reader-controls"><div className="article-tags"><span>{t(article.type)}</span><span>{t(article.tone)}</span><span><Clock3 size={12} /> {Math.max(1, Math.round(wordCount / 180))} {t('分鐘')}</span></div><div className="reader-control-actions"><button className={cn('highlight-toggle', highlight && 'active')} onClick={() => onHighlight(!highlight)} aria-pressed={highlight}>{highlight ? <Highlighter size={16} /> : <EyeOff size={16} />}<span>{t('語塊高亮')}</span><i><b /></i></button><button className="icon-button" onClick={() => setRailOpen(!railOpen)} aria-label={t('切換語塊清單')}><List size={18} /></button></div></div><header className="article-header"><div className="article-kicker">A LEXICAL CHUNKS ORIGINAL · {t(article.type).toUpperCase()}</div><h1>{article.title}</h1><div className="article-byline"><div className="author-mark">語</div><div><strong>Lexical Chunks Editorial</strong><span>{new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'zh-TW', { year: 'numeric', month: 'long', day: 'numeric' }).format(article.createdAt)} · {wordCount.toLocaleString()} {t('words')}</span></div><div className="byline-target"><Sparkles size={14} /> {article.usedChunks.length} {t('個語塊')}</div></div></header><div className="reading-divider"><span /><i>✦</i><span /></div>{!highlight && <div className="blind-note"><EyeOff size={15} /><span>{t('盲讀模式已開啟。憑直覺讀下去，讀完後再打開高亮，看看你捕捉到了多少。')}</span><button onClick={() => onHighlight(true)}>{t('顯示語塊')}</button></div>}<article className="article-content">{article.content.split(/\n\n+/).map((paragraph, index) => <Paragraph key={index} text={paragraph} highlight={highlight} usedMap={usedMap} onChunk={openChunk} onMouseUp={readSelection} onTouchEnd={readSelection} />)}</article><div className="article-end"><span>✦</span><p>{t('故事到這裡，記憶才剛剛開始。')}</p><small>{fmt('{n} 個語塊已在這篇文章中與你相遇', { n: article.usedChunks.length })}</small></div><section className="reader-bottom-actions"><div className="settle-note"><div className="settle-icon"><CheckCheck size={20} /></div><div><strong>{t('讀完了嗎？讓記憶留在恰好的時刻。')}</strong><p>{fuzzy.size > 0 ? fmt('已標記 {n} 個模糊語塊，結算後會在 10 分鐘後再次出現。', { n: fuzzy.size }) : t('結算會更新每個語塊的下次複習時間，並為你準備下一批。')}</p></div></div><div className="generation-actions"><button className="secondary-button" disabled={generating} onClick={() => onRegenerate('different-context')}><RefreshCcw size={16} /> {t('再生成')}<span>{t('換個語境')}</span></button><button className="secondary-button" disabled={generating} onClick={() => setFeedbackOpen(true)}><MessageSquarePlus size={16} /> {t('重新生成')}<span>{t('改善品質')}</span></button><button className="primary-button next-button" disabled={generating} onClick={onNext}>{generating ? <Spinner size={17} /> : <CheckCheck size={17} />}{t(generating ? '正在準備下一批…' : '下一批')}<ArrowRight size={17} /></button></div><p className="locked-note"><Info size={13} /> {t('前兩種生成方式都會鎖定同一批候選語塊，不重新抽詞。')}</p></section><footer className="reader-footer"><span>{t('語塊')} Lexical Chunks</span><span>{t('Read slowly. Remember deeply.')}</span></footer></div></div>
    <aside className={cn('reader-rail', !railOpen && 'hidden')}><div className="rail-heading"><div><span>IN THIS STORY</span><h3>{t('本次語塊')} <em>{article.usedChunks.length}</em></h3></div><button className="icon-button" onClick={() => setRailOpen(false)} aria-label={t('收起側欄')}><X size={16} /></button></div><p className="rail-hint">{t('點擊語塊可查看記憶狀態。')}{!highlight && t('目前為盲讀模式。')}</p><div className="rail-chunks">{article.usedChunks.map((used, index) => { const chunk = chunkMap.get(used.chunkId); return <button key={used.chunkId} className={cn('rail-chunk', fuzzy.has(used.chunkId) && 'is-fuzzy')} onClick={() => locateChunk(used.chunkId)}><span className="rail-index">{String(index + 1).padStart(2, '0')}</span><div><strong>{used.matchedSurfaceForm}</strong><small>{chunk?.meaning || used.meaning}</small></div>{fuzzy.has(used.chunkId) ? <span className="fuzzy-dot" /> : chunk && chunk.interval >= 21 ? <Check size={14} /> : <span className="rail-status-dot" />}</button> })}</div><div className="rail-summary"><div><span>{t('複習詞比例')}</span><strong>{article.candidateIds.filter(id => (chunkMap.get(id)?.repetitions ?? 0) > 0).length}<small> / {article.candidateIds.length} {t('候選')}</small></strong></div><div><span>{t('需要關注')}</span><strong className={fuzzy.size ? 'rose-text' : ''}>{fuzzy.size}<small> {t('個')}</small></strong></div></div><button className="rail-settings" onClick={onSettings}><Settings2 size={15} /> {t('調整生成與記憶參數')} <ArrowRight size={14} /></button></aside>
    {selection && <div className="selection-action" style={{ left: selection.x, top: selection.y }} onMouseDown={e => e.preventDefault()}><button onClick={() => { const text = selection.text; setSelection(null); window.getSelection()?.removeAllRanges(); onCapture(text) }}><Plus size={15} /> {t('加入記憶庫')}</button></div>}
    {popover && <ChunkPopover state={popover} chunk={chunkMap.get(popover.used.chunkId)} fuzzy={fuzzy.has(popover.used.chunkId)} nextLabel={nextLabel(chunkMap.get(popover.used.chunkId))} onFuzzy={value => onFuzzy(popover.used.chunkId, value)} onClose={() => setPopover(null)} />}
    <Modal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} title={t('這篇哪裡還不夠好？')} subtitle={t('你的回饋會成為重寫指令。同一批語塊將被鎖定。')}><div className="feedback-body"><div className="feedback-options">{FEEDBACK_OPTIONS.map(item => <button className={feedback.includes(item) ? 'selected' : ''} key={item} onClick={() => setFeedback(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item])}>{feedback.includes(item) && <Check size={13} />}{t(item)}</button>)}</div><label className="form-field"><span>{t('想補充什麼？')}<em>{t('選填')}</em></span><textarea value={custom} onChange={e => setCustom(e.target.value)} placeholder={t('例如：開頭太像說明文，希望從一個具體場景開始…')} rows={4} maxLength={500} /><small>{custom.length} / 500</small></label><div className="modal-actions"><button className="secondary-button" onClick={() => setFeedbackOpen(false)}>{t('取消')}</button><button className="primary-button" onClick={submitFeedback} disabled={generating}><RefreshCcw size={16} /> {t('依回饋重新生成')}</button></div></div></Modal>
  </div>
}

function Paragraph({ text, highlight, usedMap, onChunk, onMouseUp, onTouchEnd }: { text: string; highlight: boolean; usedMap: Map<string, UsedChunk>; onChunk: (used: UsedChunk, el: HTMLElement) => void; onMouseUp: () => void; onTouchEnd: () => void }) {
  const pieces = useMemo(() => {
    if (!highlight) return [{ text, used: undefined as UsedChunk | undefined }]
    const forms = [...usedMap.values()].sort((a, b) => b.matchedSurfaceForm.length - a.matchedSurfaceForm.length)
    const pattern = forms.length ? new RegExp(`(?<![A-Za-z])(${forms.map(f => escapeRegExp(f.matchedSurfaceForm)).join('|')})(?![A-Za-z])`, 'gi') : null
    if (!pattern) return [{ text, used: undefined as UsedChunk | undefined }]
    const lookup = new Map(forms.map(f => [f.matchedSurfaceForm.toLowerCase(), f])); const result: { text: string; used?: UsedChunk }[] = []; let last = 0
    for (const match of text.matchAll(pattern)) { const index = match.index ?? 0; if (index > last) result.push({ text: text.slice(last, index) }); const used = lookup.get(match[0].toLowerCase()); if (used) result.push({ text: match[0], used }); last = index + match[0].length }
    if (last < text.length) result.push({ text: text.slice(last) }); return result
  }, [text, highlight, usedMap])
  return <p onMouseUp={onMouseUp} onTouchEnd={onTouchEnd}>{pieces.map((piece, index) => piece.used ? <button key={index} className="chunk-token" data-chunk-id={piece.used.chunkId} onClick={e => { e.stopPropagation(); onChunk(piece.used!, e.currentTarget) }}>{piece.text}</button> : <span key={index}>{piece.text}</span>)}</p>
}

function ChunkPopover({ state, chunk, fuzzy, nextLabel, onFuzzy, onClose }: { state: PopoverState; chunk?: Chunk; fuzzy: boolean; nextLabel: string; onFuzzy: (value: boolean) => void; onClose: () => void }) {
  const { t } = useI18n()
  return <><div className="popover-dismiss" onClick={onClose} /><div className="chunk-popover" style={{ left: state.x, top: state.y }} onClick={e => e.stopPropagation()}><div className="popover-top"><span className="popover-label"><Highlighter size={13} /> {t('已收錄語塊')}</span><button className="icon-button" onClick={onClose} aria-label={t('關閉')}><X size={15} /></button></div><h3>{state.used.matchedSurfaceForm}</h3><p className="popover-meaning">{chunk?.meaning || state.used.meaning}</p>{chunk?.meaning && chunk.meaning !== state.used.meaning && <p className="context-meaning">{t('在此語境：')}{state.used.meaning}</p>}<div className="popover-stats"><div><span>{t('記憶等級')}</span><strong>{chunk ? t(masteryLabel(chunk)) : t('已收錄語塊')}</strong></div><div><span>{t('閱讀次數')}</span><strong>{chunk?.totalReads ?? 0} {t('次')}</strong></div><div><span>{t('下次複習')}</span><strong>{nextLabel}</strong></div></div><button className={cn('fuzzy-toggle', fuzzy && 'active')} onClick={() => onFuzzy(!fuzzy)}><span className="toggle-box">{fuzzy && <Check size={13} />}</span><div><strong>{t('這個語塊還很模糊')}</strong><small>{t(fuzzy ? '結算後 10 分鐘再次複習，並提高抽樣權重' : '標記後，結算時會縮短複習間隔')}</small></div></button></div></>
}

export function ReaderEmpty({ onHome, onImport }: { onHome: () => void; onImport: () => void }) {
  const { t } = useI18n()
  return <div className="reader-page"><div className="reader-empty"><div className="empty-icon"><BookOpen size={27} /></div><div className="eyebrow">YOUR READING SPACE</div><h1>{t('目前沒有文章')}</h1><p>{t('你的閱讀空間已經準備好。')}<br />{t('先匯入你想記住的英語語塊，再讓 AI 把它們寫進一個真正連貫的故事。')}</p><div><button className="primary-button" onClick={onImport}><Upload size={16} /> {t('前往匯入語塊')}</button><button className="secondary-button" onClick={onHome}>{t('返回工作台')}</button></div></div></div>
}
