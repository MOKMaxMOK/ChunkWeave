import { useMemo, useState } from 'react'
import { ArrowDownToLine, ArrowUpDown, BookOpenCheck, Check, ChevronDown, FileUp, MoreHorizontal, Pencil, Plus, Search, Sparkles, Trash2, X } from 'lucide-react'
import type { Chunk } from '../types'
import { daysUntil, formatDate } from '../lib/utils'
import { masteryLabel } from '../lib/memory'
import { useI18n } from '../i18n'
import { EmptyState } from './ui'

interface LibraryProps {
  chunks: Chunk[]; onImport: () => void; onAdd: () => void; onEdit: (chunk: Chunk) => void; onDelete: (chunk: Chunk) => void
  onGenerate: () => void; onExport: () => void
}

export function Library({ chunks, onImport, onAdd, onEdit, onDelete, onGenerate, onExport }: LibraryProps) {
  const { t, language } = useI18n()
  const locale = language === 'en' ? 'en-US' : 'zh-TW'
  const [query, setQuery] = useState(''); const [filter, setFilter] = useState<'all' | 'due' | 'new' | 'fuzzy'>('all'); const [sort, setSort] = useState<'recent' | 'due' | 'alpha' | 'difficulty'>('recent'); const [menu, setMenu] = useState<string | null>(null)
  const now = Date.now()
  const filtered = useMemo(() => {
    const key = query.trim().toLowerCase()
    const list = chunks.filter(c => (!key || c.text.toLowerCase().includes(key) || c.meaning.includes(query.trim())) && (filter === 'all' || (filter === 'due' && c.nextReviewAt <= now) || (filter === 'new' && c.repetitions === 0) || (filter === 'fuzzy' && c.fuzzyCount > 0)))
    return [...list].sort((a, b) => sort === 'alpha' ? a.text.localeCompare(b.text) : sort === 'due' ? a.nextReviewAt - b.nextReviewAt : sort === 'difficulty' ? b.fuzzyCount - a.fuzzyCount || a.nextReviewAt - b.nextReviewAt : b.createdAt - a.createdAt)
  }, [chunks, query, filter, sort, now])
  const counts = { all: chunks.length, due: chunks.filter(c => c.nextReviewAt <= now).length, new: chunks.filter(c => c.repetitions === 0).length, fuzzy: chunks.filter(c => c.fuzzyCount > 0).length }
  const reviewLabel = (chunk: Chunk) => { const diff = chunk.nextReviewAt - now; if (diff <= 0) return t('現在可複習'); if (diff < 86_400_000) return t('{n} 小時後').replace('{n}', String(Math.ceil(diff / 3_600_000))); return t('{n} 天後').replace('{n}', String(Math.ceil(diff / 86_400_000))) }

  return <div className="page library-page"><div className="page-heading"><div><div className="eyebrow"><span className="workspace-dot" /> YOUR PERSONAL LEXICON</div><h1>{t('我的語塊庫')}</h1><p>{t('每一個表達，都有自己的個性。把它們放進故事裡，記憶才會真正發生。')}</p></div><div className="heading-actions"><button className="secondary-button" onClick={onExport}><ArrowDownToLine size={16} /> {t('匯出')}</button><button className="secondary-button" onClick={onImport}><FileUp size={16} /> {t('批次匯入')}</button><button className="primary-button" onClick={onAdd}><Plus size={17} /> {t('新增語塊')}</button></div></div>
    <div className="library-overview"><div><span>{t('全部語塊')}</span><strong>{chunks.length}</strong></div><div><span>{t('已到複習時間')}</span><strong className="amber-text">{counts.due}</strong></div><div><span>{t('從未閱讀')}</span><strong>{counts.new}</strong></div><div><span>{t('曾標記模糊')}</span><strong className="rose-text">{counts.fuzzy}</strong></div><button className="primary-button" onClick={onGenerate}><Sparkles size={16} /> {t('用這些語塊生成文章')}</button></div>
    <section className="panel library-panel"><div className="library-toolbar"><div className="search-field"><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('搜尋英文語塊或中文釋義…')} />{query && <button onClick={() => setQuery('')} aria-label={t('清除')}><X size={15} /></button>}<kbd>⌘ K</kbd></div><div className="sort-control"><ArrowUpDown size={15} /><select value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="recent">{t('最近加入')}</option><option value="due">{t('複習時間')}</option><option value="alpha">{t('英文 A–Z')}</option><option value="difficulty">{t('記憶難度')}</option></select><ChevronDown size={14} /></div></div><div className="filter-tabs">{([['all', '全部'], ['due', '待複習'], ['new', '新語塊'], ['fuzzy', '需要關注']] as const).map(([id, label]) => <button className={filter === id ? 'active' : ''} onClick={() => setFilter(id)} key={id}>{t(label)}<span>{counts[id]}</span></button>)}</div>
      {filtered.length ? <div className="chunk-table"><div className="chunk-table-head"><span>{t('英語語塊')}</span><span>{t('指定中文釋義')}</span><span>{t('記憶等級')}</span><span>{t('下次複習')}</span><span /></div>{filtered.map(chunk => { const isDue = chunk.nextReviewAt <= now; return <div className="chunk-row" key={chunk.id}><div className="chunk-term"><strong>{chunk.text}</strong><span>{t('加入於 {date}').replace('{date}', formatDate(chunk.createdAt, false, locale))}</span></div><div className="chunk-meaning">{chunk.meaning || <em>{t('尚未指定釋義 · AI 將自行判斷')}</em>}</div><div><span className={`memory-badge ${chunk.interval >= 21 ? 'mastered' : chunk.fuzzyCount > 0 ? 'fuzzy' : 'learning'}`}>{chunk.interval >= 21 ? <BookOpenCheck size={13} /> : <span className="badge-dot" />}{t(masteryLabel(chunk))}</span><small className="review-count">{chunk.totalReads} {t('閱讀次數')}{chunk.fuzzyCount ? ` · ${chunk.fuzzyCount} ${t('次模糊')}` : ''}</small></div><div className={`next-review ${isDue ? 'is-due' : ''}`}><span>{reviewLabel(chunk)}</span><small>{isDue ? `${Math.abs(daysUntil(chunk.nextReviewAt))} ${t('天未複習')}` : `EF ${chunk.ease.toFixed(2)}`}</small></div><div className="row-menu-wrap"><button className="icon-button" onClick={() => setMenu(menu === chunk.id ? null : chunk.id)} aria-label={t('語塊選單')}><MoreHorizontal size={18} /></button>{menu === chunk.id && <><div className="menu-dismiss" onClick={() => setMenu(null)} /><div className="row-menu"><button onClick={() => { onEdit(chunk); setMenu(null) }}><Pencil size={14} /> {t('編輯語塊')}</button><button className="danger" onClick={() => { onDelete(chunk); setMenu(null) }}><Trash2 size={14} /> {t('刪除語塊')}</button></div></>}</div></div> })}</div> : <EmptyState icon={<Search size={24} />} title={t(query || filter !== 'all' ? '找不到符合條件的語塊' : '詞庫還是空的')} description={t(query || filter !== 'all' ? '試試其他關鍵字，或切換到「全部」。' : '貼上一份語塊清單，或手動新增你的第一個語塊。')} action={<button className="secondary-button" onClick={onImport}><Plus size={15} /> {t('匯入語塊')}</button>} />}
      <div className="table-footer"><span>{t('顯示 {n} / {total} 個語塊').replace('{n}', String(filtered.length)).replace('{total}', String(chunks.length))}</span><span><Check size={13} /> {t('所有更改自動保存在此瀏覽器')}</span></div>
    </section>
  </div>
}
