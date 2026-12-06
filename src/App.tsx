import { useCallback, useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import type { Article, ArticleLength, ArticleTone, ArticleType, AppSettings, Chunk, ClearCategory, MemoryUpdate, ReviewLog, View } from './types'
import { DEFAULT_SETTINGS } from './types'
import { db, ensureSeed, getAllArticles, getAllChunks, getAllLogs, getSettings, saveSettings } from './lib/db'
import { createChunk, deleteChunk, exportBackup, importBackup, importChunks, updateChunk } from './lib/chunks'
import { sampleCandidates, settleArticle } from './lib/memory'
import { generateArticle } from './lib/ai'
import { downloadJson } from './lib/utils'
import { useI18n } from './i18n'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { Home } from './components/Home'
import { Reader, ReaderEmpty } from './components/Reader'
import { Library } from './components/Library'
import { Insights } from './components/Insights'
import { AddChunkModal, CaptureModal, ConfirmModal, HelpModal, ImportModal, SettingsModal } from './components/Modals'
import { Toasts, type ToastMessage } from './components/ui'

export default function App() {
  const { t, language, setLanguagePreference } = useI18n()
  const say = (key: string, vars: Record<string, string | number>) => { let value = t(key); for (const [k, v] of Object.entries(vars)) value = value.replaceAll(`{${k}}`, String(v)); return value }
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>('home')
  const [chunks, setChunks] = useState<Chunk[]>([])
  const [articles, setArticles] = useState<Article[]>([])
  const [logs, setLogs] = useState<ReviewLog[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [article, setArticle] = useState<Article | null>(null)
  const [highlight, setHighlight] = useState(false)
  const [fuzzy, setFuzzy] = useState<Set<string>>(new Set())
  const [generating, setGenerating] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [railOpen, setRailOpen] = useState(true)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [modal, setModal] = useState<'import' | 'settings' | 'help' | 'add' | 'capture' | null>(null)
  const [editing, setEditing] = useState<Chunk | null>(null)
  const [deleting, setDeleting] = useState<Chunk | null>(null)
  const [capturedText, setCapturedText] = useState('')
  const [capturedMeaning, setCapturedMeaning] = useState('')
  const [explaining, setExplaining] = useState(false)
  const mainRef = useRef<HTMLDivElement>(null)

  const localizeError = useCallback((message: string) => {
    if (language !== 'en') return message
    const count = message.match(/AI 使用了 (\d+) 個語塊，未落在要求的 (\d+)–(\d+)/)
    if (count) return t('AI 使用了 {n} 個語塊，未落在要求的 {min}–{max} 個範圍內。請重試。', { n: count[1], min: count[2], max: count[3] })
    const status = message.match(/API 請求失敗（(\d+)）/)
    if (status) return t('API 請求失敗（{n}）', { n: status[1] })
    const explain = message.match(/解釋請求失敗（(\d+)）/)
    if (explain) return t('解釋請求失敗（{n}）。', { n: explain[1] })
    return t(message)
  }, [language, t])

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = Date.now() + Math.random()
    setToasts(prev => [...prev, { id, text: localizeError(text), type }])
    setTimeout(() => setToasts(prev => prev.filter(item => item.id !== id)), type === 'error' ? 7000 : 4500)
  }, [localizeError])

  const refresh = useCallback(async () => {
    const [c, a, l] = await Promise.all([getAllChunks(), getAllArticles(), getAllLogs()])
    setChunks(c); setArticles(a); setLogs(l)
  }, [])

  useEffect(() => {
    (async () => {
      try {
        await ensureSeed()
        const [c, a, l, s] = await Promise.all([getAllChunks(), getAllArticles(), getAllLogs(), getSettings()])
        setChunks(c); setArticles(a); setLogs(l); setSettings(s)
        setLanguagePreference(s.language)
        const last = a.find(item => !item.settled) ?? a[0]
        if (last) setArticle(last)
      } catch (error) {
        notify(error instanceof Error ? error.message : '本地資料庫初始化失敗。', 'error')
      } finally { setTimeout(() => setReady(true), 250) }
    })()
  }, [notify, setLanguagePreference])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply(); media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [settings.theme])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setView('home') }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const navigate = (next: View) => { setView(next); mainRef.current?.scrollTo({ top: 0 }); if (next !== 'reader') setSidebarOpen(false) }
  const persistSettings = async (next: AppSettings) => { await saveSettings(next); setSettings(next); setLanguagePreference(next.language); notify('設定已保存。') }
  const patchDefault = (key: 'defaultTone' | 'defaultType' | 'defaultLength', value: ArticleTone | ArticleType | ArticleLength) => {
    const next = { ...settings, [key]: value }
    setSettings(next); saveSettings(next).catch(() => notify('設定儲存失敗。', 'error'))
  }

  const checkApi = () => {
    if (!settings.apiKey.trim()) { notify('請先在設定中填入 API Key。', 'info'); setModal('settings'); return false }
    if (!settings.baseUrl.trim() || !settings.model.trim()) { notify('請先完成 Base URL 與 Model Name。', 'info'); setModal('settings'); return false }
    return true
  }

  const persistArticle = async (next: Article) => {
    await db.articles.put(next)
    setArticle(next); setFuzzy(new Set()); setArticles(prev => [next, ...prev.filter(item => item.id !== next.id)])
    setView('reader'); setSidebarOpen(false)
    await refresh()
  }

  const generateNew = async (tone = settings.defaultTone, type = settings.defaultType, length = settings.defaultLength) => {
    if (generating) return
    if (chunks.length < 3) { notify('至少需要 3 個語塊才能生成文章，請先匯入語塊。', 'info'); setModal('import'); return }
    if (!checkApi()) return
    setGenerating(true)
    try {
      const min = Math.min(settings.minChunks, chunks.length)
      const max = Math.max(min, Math.min(settings.maxChunks, chunks.length))
      const candidates = sampleCandidates(chunks, { minChunks: min, maxChunks: max, reviewRatio: settings.reviewRatio, oversampleFactor: settings.oversampleFactor })
      if (!candidates.length) throw new Error('無法抽取候選語塊，請稍後再試。')
      const next = await generateArticle({ baseUrl: settings.baseUrl, apiKey: settings.apiKey, model: settings.model }, { candidates, minChunks: min, maxChunks: max, tone, type, length, mode: 'new' })
      await persistArticle(next)
      notify(say('新的語境已準備好：{n} 個語塊自然融入文章。', { n: next.usedChunks.length }))
    } catch (error) { notify(error instanceof Error ? error.message : '生成失敗，請稍後再試。', 'error') }
    finally { setGenerating(false) }
  }

  const regenerate = async (mode: 'different-context' | 'improve', feedback?: string[], custom?: string) => {
    if (generating || !article || !checkApi()) return
    setGenerating(true)
    try {
      const candidates = article.candidateIds.map(id => chunks.find(c => c.id === id)).filter((c): c is Chunk => Boolean(c))
      if (!candidates.length) throw new Error('這篇候選語塊已不存在，請開始新一批閱讀。')
      const min = Math.min(settings.minChunks, candidates.length)
      const max = Math.max(min, Math.min(settings.maxChunks, candidates.length))
      const next = await generateArticle({ baseUrl: settings.baseUrl, apiKey: settings.apiKey, model: settings.model }, { candidates, minChunks: min, maxChunks: max, tone: article.tone, type: article.type, length: article.length, mode, previous: article, feedback, customFeedback: custom })
      await persistArticle(next)
      notify(mode === 'different-context' ? '同一批語塊，已展開一個全新的語境。' : '已根據你的回饋完成重寫。')
    } catch (error) { notify(error instanceof Error ? error.message : '重新生成失敗。', 'error') }
    finally { setGenerating(false) }
  }

  const nextBatch = async () => {
    if (generating || !article || !checkApi()) return
    setGenerating(true)
    try {
      if (!article.settled) {
        const updates: MemoryUpdate[] = article.usedChunks.map(u => ({ chunkId: u.chunkId, fuzzy: fuzzy.has(u.chunkId) }))
        await settleArticle(article, updates)
        setArticle({ ...article, settled: true })
        setArticles(prev => prev.map(item => item.id === article.id ? { ...item, settled: true } : item))
        notify(fuzzy.size ? say('已結算 {n} 個語塊，{fuzzy} 個模糊詞已排入十分鐘後。', { n: article.usedChunks.length, fuzzy: fuzzy.size }) : say('已結算 {n} 個語塊。', { n: article.usedChunks.length }))
        await refresh()
      }
      const latestChunks = await getAllChunks()
      const min = Math.min(settings.minChunks, latestChunks.length)
      const max = Math.max(min, Math.min(settings.maxChunks, latestChunks.length))
      const candidates = sampleCandidates(latestChunks, { minChunks: min, maxChunks: max, reviewRatio: settings.reviewRatio, oversampleFactor: settings.oversampleFactor })
      if (!candidates.length) throw new Error('候選池是空的，請先新增語塊。')
      const next = await generateArticle({ baseUrl: settings.baseUrl, apiKey: settings.apiKey, model: settings.model }, { candidates, minChunks: min, maxChunks: max, tone: settings.defaultTone, type: settings.defaultType, length: settings.defaultLength, mode: 'new' })
      await persistArticle(next)
      notify('下一批語塊已就位，新的故事開始了。')
    } catch (error) { notify(error instanceof Error ? error.message : '結算失敗，請稍後再試。', 'error') }
    finally { setGenerating(false) }
  }

  const handleImport = async (text: string) => {
    const result = await importChunks(text)
    await refresh()
    const message = result.enriched || result.duplicates || result.invalid
      ? '語塊匯入完成：新增 {added} 個、補全 {enriched} 個釋義、略過 {duplicates} 個重複、{invalid} 行格式異常。'
      : '語塊匯入完成：新增 {added} 個。'
    notify(say(message, { added: result.added, enriched: result.enriched, duplicates: result.duplicates, invalid: result.invalid }))
  }

  const handleSaveChunk = async (text: string, meaning: string, id?: string) => {
    if (id) {
      await updateChunk(id, { text: text.trim(), meaning: meaning.trim() })
      notify('語塊已更新。')
    } else {
      const duplicate = chunks.find(c => c.text.toLowerCase() === text.trim().toLowerCase())
      if (duplicate) throw new Error('這個語塊已經在詞庫中了。')
      await createChunk(text, meaning)
      notify('已加入你的語塊庫。')
    }
    await refresh()
  }

  const capture = (text: string) => { setCapturedText(text); setCapturedMeaning(''); setModal('capture') }
  const explainCapture = async () => {
    if (!checkApi() || !article || !capturedText) return
    setExplaining(true)
    try {
      const position = article.content.toLowerCase().indexOf(capturedText.toLowerCase())
      const start = Math.max(0, position - 450)
      const context = article.content.slice(start, start + 1200)
      const base = settings.baseUrl.trim().replace(/\/+$/, '')
      const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
      const res = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
        body: JSON.stringify({ model: settings.model, temperature: 0.2, messages: [
          { role: 'system', content: 'You are a concise bilingual lexicographer. Reply with only a Traditional Chinese explanation.' },
          { role: 'user', content: `Explain the English expression ${JSON.stringify(capturedText)} as used in this context. Give its idiomatic meaning in Traditional Chinese in one sentence, under 70 Chinese characters.\n\nContext:\n${context}` },
        ] }), signal: AbortSignal.timeout(45_000),
      })
      if (!res.ok) throw new Error(`解釋請求失敗（${res.status}）。`)
      const data = await res.json()
      const answer = data?.choices?.[0]?.message?.content?.trim()
      if (!answer) throw new Error('API 沒有回傳解釋。')
      setCapturedMeaning(answer)
    } catch (error) { notify(error instanceof Error ? error.message : '自動解釋失敗，請自行填寫。', 'error') }
    finally { setExplaining(false) }
  }

  const saveCapture = async () => {
    try { await createChunk(capturedText, capturedMeaning); await refresh(); setModal(null); notify('已加入記憶庫，現在開始參與高亮與抽樣。') }
    catch (error) { notify(error instanceof Error ? error.message : '加入失敗。', 'error') }
  }

  const changeLanguage = (languageSetting: AppSettings['language']) => {
    const next = { ...settings, language: languageSetting }
    setSettings(next); setLanguagePreference(languageSetting)
    saveSettings(next).catch(() => notify('設定儲存失敗。', 'error'))
  }
  const toggleTheme = () => persistSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })
  const exportData = async () => { const backup = await exportBackup(); downloadJson(backup, `lexical-chunks-backup-${new Date().toISOString().slice(0, 10)}.json`); notify('完整備份已匯出。') }
  const restoreData = async (file: File) => {
    const text = await file.text(); let parsed: unknown
    try { parsed = JSON.parse(text) } catch { throw new Error('這不是有效的 JSON 檔案。') }
    await importBackup(parsed); await refresh(); const s = await getSettings(); setSettings(s); setLanguagePreference(s.language); notify('備份已恢復，所有資料已更新。')
  }
  const clearData = async (categories: ClearCategory[]) => {
    if (!categories.length) return
    const all = categories.length === 4
    await db.transaction('rw', db.chunks, db.articles, db.logs, db.settings, async () => {
      if (categories.includes('chunks')) await db.chunks.clear()
      if (categories.includes('articles')) await db.articles.clear()
      if (categories.includes('logs')) await db.logs.clear()
      if (categories.includes('settings')) await db.settings.put({ id: 'app', ...DEFAULT_SETTINGS })
    })
    await refresh()
    if (categories.includes('articles') || categories.includes('chunks')) setArticle(null)
    setFuzzy(new Set())
    if (categories.includes('settings')) { setSettings(DEFAULT_SETTINGS); setLanguagePreference('system') }
    if (all) { setView('home'); setModal(null) }
    notify(all ? '所有資料已清除，已恢復初始狀態。' : '所選資料已清除。')
  }
  const confirmDelete = async () => { if (!deleting) return; try { await deleteChunk(deleting.id); await refresh(); setDeleting(null); notify('語塊已刪除。') } catch { notify('刪除失敗。', 'error') } }
  const dueCount = chunks.filter(c => c.nextReviewAt <= Date.now()).length

  if (!ready) return <div className="app-loading"><div className="loading-mark">語</div><div className="loading-line"><span /></div><p>{t('正在打開你的本地閱讀空間…')}</p></div>

  return <div className="app-shell">
    <Sidebar view={view} onNavigate={navigate} open={sidebarOpen} onClose={() => setSidebarOpen(false)} chunkCount={chunks.length} dueCount={dueCount} theme={settings.theme} onTheme={toggleTheme} onImport={() => setModal('import')} onSettings={() => setModal('settings')} onHelp={() => setModal('help')} />
    <div className="main-shell" ref={mainRef}>
      <Topbar view={view} onMenu={() => setSidebarOpen(true)} onImport={() => setModal('import')} onReaderToggle={() => setRailOpen(!railOpen)} readerOpen={railOpen} generationActive={generating} languageSetting={settings.language} onLanguageChange={changeLanguage} />
      <main>
        {view === 'home' && <Home chunks={chunks} articles={articles} logs={logs} settings={settings} currentArticle={article} generating={generating} onGenerate={() => generateNew()} onOpenArticle={item => { setArticle(item); setFuzzy(new Set()); setView('reader') }} onTone={value => patchDefault('defaultTone', value as ArticleTone)} onType={value => patchDefault('defaultType', value as ArticleType)} onLength={value => patchDefault('defaultLength', value as ArticleLength)} onLibrary={() => navigate('library')} onInsights={() => navigate('insights')} />}
        {view === 'reader' && (article ? <Reader article={article} chunks={chunks} highlight={highlight} onHighlight={setHighlight} generating={generating} fuzzy={fuzzy} onFuzzy={(id, value) => setFuzzy(prev => { const next = new Set(prev); if (value) next.add(id); else next.delete(id); return next })} onNext={nextBatch} onRegenerate={regenerate} onCapture={capture} onHome={() => navigate('home')} onSettings={() => setModal('settings')} /> : <ReaderEmpty onHome={() => navigate('home')} onImport={() => setModal('import')} />)}
        {view === 'library' && <Library chunks={chunks} onImport={() => setModal('import')} onAdd={() => { setEditing(null); setModal('add') }} onEdit={chunk => { setEditing(chunk); setModal('add') }} onDelete={setDeleting} onGenerate={() => generateNew()} onExport={exportData} />}
        {view === 'insights' && <Insights chunks={chunks} articles={articles} logs={logs} onRead={() => navigate('reader')} />}
      </main>
    </div>
    {generating && <div className="generation-overlay"><div className="generation-card"><div className="generation-orbit"><Sparkles size={26} /></div><span>{t('WEAVING YOUR WORDS INTO A STORY')}</span><h2>{t('正在讓語塊彼此相遇…')}</h2><p>{t('從候選池中挑選自然契合的表達，')}<br />{t('建構一個有脈絡、值得讀完的故事。')}</p><div className="generation-steps"><i className="done" /><span /><i className="active" /><span /><i /></div><small>{t('通常需要 20–60 秒')}</small></div></div>}
    <ImportModal open={modal === 'import'} onClose={() => setModal(null)} onImport={handleImport} />
    <SettingsModal open={modal === 'settings'} onClose={() => setModal(null)} settings={settings} onSave={persistSettings} onExport={exportData} onImportBackup={restoreData} onClearData={clearData} />
    <AddChunkModal open={modal === 'add'} onClose={() => setModal(null)} onSave={handleSaveChunk} initial={editing} />
    <CaptureModal open={modal === 'capture'} text={capturedText} meaning={capturedMeaning} loading={explaining} hasApi={Boolean(settings.apiKey)} onChangeMeaning={setCapturedMeaning} onExplain={explainCapture} onClose={() => setModal(null)} onSave={saveCapture} />
    <HelpModal open={modal === 'help'} onClose={() => setModal(null)} />
    <ConfirmModal open={Boolean(deleting)} title={t('刪除這個語塊？')} description={`${t('刪除語塊')}「${deleting?.text ?? ''}」${t('與它的學習進度會從本地詞庫移除。歷史文章仍會保留，但不再更新這個語塊的記憶狀態。')}`} onClose={() => setDeleting(null)} onConfirm={confirmDelete} />
    <Toasts messages={toasts} dismiss={id => setToasts(prev => prev.filter(item => item.id !== id))} />
  </div>
}
