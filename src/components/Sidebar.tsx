import { BookOpen, ChartNoAxesCombined, ChevronDown, CircleHelp, Library, Moon, Plus, Settings2, Sparkles, Sun, X } from 'lucide-react'
import type { View } from '../types'
import { cn } from '../lib/utils'
import { useI18n } from '../i18n'

interface SidebarProps {
  view: View; onNavigate: (view: View) => void; open: boolean; onClose: () => void
  chunkCount: number; dueCount: number; theme: 'light' | 'dark' | 'system'; onTheme: () => void
  onImport: () => void; onSettings: () => void; onHelp: () => void
}

export function Sidebar({ view, onNavigate, open, onClose, chunkCount, dueCount, theme, onTheme, onImport, onSettings, onHelp }: SidebarProps) {
  const { t } = useI18n()
  const items = [
    { id: 'home' as View, label: t('閱讀工作台'), icon: Sparkles },
    { id: 'reader' as View, label: t('沉浸閱讀'), icon: BookOpen },
    { id: 'library' as View, label: t('我的語塊庫'), icon: Library, badge: chunkCount },
    { id: 'insights' as View, label: t('記憶洞察'), icon: ChartNoAxesCombined },
  ]
  return <>
    {open && <div className="sidebar-scrim" onClick={onClose} />}
    <aside className={cn('sidebar', open && 'sidebar-open')}>
      <div className="brand"><div className="brand-mark"><span>語</span></div><div><strong>{t('語塊')}</strong><small>LEXICAL CHUNKS</small></div><button className="icon-button sidebar-close" onClick={onClose} aria-label={t('關閉')}><X size={18} /></button></div>
      <button className="primary-button new-reading" onClick={() => { onNavigate('home'); onClose() }}><Plus size={17} /> {t('開始新閱讀')} <span>⌘ K</span></button>
      <div className="nav-caption">{t('工作空間')}</div>
      <nav className="main-nav">{items.map(item => <button key={item.id} onClick={() => { onNavigate(item.id); onClose() }} className={cn('nav-item', view === item.id && 'active')}><item.icon size={18} strokeWidth={1.8} /><span>{item.label}</span>{item.badge !== undefined && <em>{item.badge}</em>}{item.id === 'home' && dueCount > 0 && <i className="due-dot" title={`${dueCount} ${t('個')}`} />}</button>)}</nav>
      <div className="sidebar-spacer" />
      <div className="local-note"><div className="local-note-icon"><span /></div><div><strong>{t('只屬於你的資料')}</strong><p>{t('所有內容保存在此瀏覽器')}<br />{t('不會上傳至語塊伺服器')}</p></div></div>
      <div className="sidebar-bottom"><button className="nav-item" onClick={onHelp}><CircleHelp size={17} /><span>{t('使用指南')}</span></button><button className="nav-item" onClick={onTheme}>{theme === 'dark' ? <Moon size={17} /> : <Sun size={17} />}<span>{t(theme === 'dark' ? '切換淺色模式' : '切換深色模式')}</span></button><button className="nav-item" onClick={onSettings}><Settings2 size={17} /><span>{t('設定與備份')}</span></button></div>
      <button className="profile" onClick={onSettings}><div className="avatar">L</div><div><strong>Local Learner</strong><small>{t('個人學習空間')}</small></div><ChevronDown size={15} /></button>
      <button className="mobile-import" onClick={onImport}><Plus size={16} /> {t('匯入語塊')}</button>
    </aside>
  </>
}
