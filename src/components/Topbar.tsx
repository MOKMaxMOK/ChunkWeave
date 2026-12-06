import { useEffect, useRef, useState } from 'react'
import { BookOpen, Check, ChevronDown, ChevronRight, CloudOff, Globe2, Menu, PanelRight } from 'lucide-react'
import type { LanguageSetting, View } from '../types'
import { useI18n } from '../i18n'

export function Topbar({ view, onMenu, onImport, onReaderToggle, readerOpen, generationActive, languageSetting, onLanguageChange }: {
  view: View; onMenu: () => void; onImport: () => void; onReaderToggle: () => void; readerOpen: boolean; generationActive: boolean
  languageSetting: LanguageSetting; onLanguageChange: (setting: LanguageSetting) => void
}) {
  const { t, language } = useI18n()
  const [languageOpen, setLanguageOpen] = useState(false)
  const languageRef = useRef<HTMLDivElement>(null)
  const names: Record<View, string> = { home: t('閱讀工作台'), reader: t('沉浸閱讀'), library: t('我的語塊庫'), insights: t('記憶洞察') }
  useEffect(() => {
    if (!languageOpen) return
    const close = (event: MouseEvent) => { if (!languageRef.current?.contains(event.target as Node)) setLanguageOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setLanguageOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape) }
  }, [languageOpen])
  const options: { value: LanguageSetting; label: string; short: string }[] = [
    { value: 'zh-Hant', label: t('繁體中文'), short: '中' },
    { value: 'en', label: t('英文'), short: 'EN' },
    { value: 'system', label: t('跟隨系統語言'), short: 'AUTO' },
  ]
  const current = options.find(option => option.value === (languageSetting === 'system' ? 'system' : language)) ?? options[2]
  return <header className="topbar">
    <div className="topbar-left"><button className="icon-button mobile-menu" onClick={onMenu} aria-label={t('開啟選單')}><Menu size={20} /></button>{view === 'reader' ? <><BookOpen size={15} /><span>{t('閱讀工作台')}</span><ChevronRight size={13} /><strong>{t('沉浸閱讀')}</strong></> : <><span className="workspace-dot" /><strong>{names[view]}</strong></>}</div>
    <div className="topbar-right">
      {generationActive && <span className="generating-pill"><span className="pulse-dot" /> {t('AI 正在編織語境')}</span>}
      <div className="language-switcher" ref={languageRef}>
        <button className={`language-button${languageOpen ? ' active' : ''}`} onClick={() => setLanguageOpen(!languageOpen)} aria-haspopup="menu" aria-expanded={languageOpen} aria-label={t('切換介面語言')}><Globe2 size={16} /><span>{current.short}</span><ChevronDown size={13} /></button>
        {languageOpen && <div className="language-menu" role="menu">{options.map(option => <button key={option.value} role="menuitemradio" aria-checked={languageSetting === option.value} className={languageSetting === option.value ? 'selected' : ''} onClick={() => { onLanguageChange(option.value); setLanguageOpen(false) }}><span className="language-option-label">{option.label}</span>{languageSetting === option.value && <Check size={14} />}</button>)}</div>}
      </div>
      <span className="local-pill"><CloudOff size={14} /> {t('本地模式')}</span>
      {view === 'reader' ? <button className={readerOpen ? 'icon-button selected' : 'icon-button'} onClick={onReaderToggle} aria-label={t('切換語塊清單')}><PanelRight size={18} /></button> : <button className="secondary-button top-import" onClick={onImport}>＋ {t('匯入語塊')}</button>}
      <div className="topbar-avatar">L</div>
    </div>
  </header>
}
