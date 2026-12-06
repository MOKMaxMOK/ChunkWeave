import { useEffect, useRef, type ReactNode } from 'react'
import { X, CheckCircle2, AlertCircle, Info, LoaderCircle } from 'lucide-react'
import { cn } from '../lib/utils'
import { useI18n } from '../i18n'

export function Modal({ open, onClose, title, subtitle, children, wide = false, className }: {
  open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode; wide?: boolean; className?: string
}) {
  const panel = useRef<HTMLDivElement>(null)
  const { t } = useI18n()
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab' && panel.current) {
        const focusables = panel.current.querySelectorAll<HTMLElement>('button, input, textarea, select, [tabindex="0"]')
        const first = focusables[0], last = focusables[focusables.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    setTimeout(() => panel.current?.querySelector<HTMLElement>('input, textarea, button')?.focus(), 30)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previous?.focus()
    }
  }, [open, onClose])
  if (!open) return null
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <div ref={panel} className={cn('modal-panel', wide && 'modal-wide', className)} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-header">
        <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <button className="icon-button" onClick={onClose} aria-label={t('關閉')}><X size={19} /></button>
      </div>
      {children}
    </div>
  </div>
}

export interface ToastMessage { id: number; type: 'success' | 'error' | 'info'; text: string }
export function Toasts({ messages, dismiss }: { messages: ToastMessage[]; dismiss: (id: number) => void }) {
  const { t } = useI18n()
  return <div className="toast-stack" aria-live="polite">
    {messages.map(toast => <div key={toast.id} className={cn('toast', `toast-${toast.type}`)}>
      {toast.type === 'success' ? <CheckCircle2 size={18} /> : toast.type === 'error' ? <AlertCircle size={18} /> : <Info size={18} />}
      <span>{toast.text}</span><button onClick={() => dismiss(toast.id)} aria-label={t('關閉通知')}><X size={15} /></button>
    </div>)}
  </div>
}

export function Spinner({ size = 18 }: { size?: number }) {
  const { t } = useI18n()
  return <LoaderCircle size={size} className="spin" aria-label={t('載入中')} />
}

export function ProgressRing({ value, size = 64, children }: { value: number; size?: number; children?: ReactNode }) {
  const radius = (size - 6) / 2
  const circumference = 2 * Math.PI * radius
  return <div className="progress-ring" style={{ width: size, height: size }}>
    <svg width={size} height={size}><circle cx={size / 2} cy={size / 2} r={radius} className="ring-bg" /><circle cx={size / 2} cy={size / 2} r={radius} className="ring-value" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - Math.min(100, Math.max(0, value)) / 100)} /></svg>
    <div>{children}</div>
  </div>
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{description}</p>{action}</div>
}
