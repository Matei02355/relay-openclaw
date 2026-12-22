import React from 'react'
import { Check, Copy, MapPin, X } from 'lucide-react'

export const colors = ['#ed5144', '#3478ee', '#0da682', '#9256dc', '#ce870c', '#0797b5']
export const one = (n, unit) => n + ' ' + unit + (n === 1 ? '' : 's')
export const first = (d) => d.name.split(' ')[0]
export const clock = (run, m = 0) => {
  const t = run.start + Math.floor(m)
  return (
    (Math.floor(t / 60) % 12 || 12) + ':' + String(t % 60).padStart(2, '0') + (t >= 720 ? ' PM' : ' AM')
  )
}
export const asTime = (t) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')
export const minutes = (t) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1])
export const miles = (m) => (m / 1609.344).toFixed(1) + ' mi'
export function Avatar({ d, i, size = 38 }) {
  const pos =
    d.face == null
      ? {}
      : {
          backgroundImage: 'url(/crew.jpg)',
          backgroundPosition: (d.face % 2) * 100 + '% ' + Math.floor(d.face / 2) * 100 + '%',
        }
  return (
    <span
      aria-hidden
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        backgroundColor: colors[i] + '19',
        color: colors[i],
        ...pos,
      }}
    >
      {d.face == null &&
        d.name
          .split(' ')
          .map((s) => s[0])
          .slice(0, 2)
          .join('')}
    </span>
  )
}
export function IconButton({ title, children, className = '', ...props }) {
  return (
    <button type="button" className={'icon ' + className} title={title} aria-label={title} {...props}>
      {children}
    </button>
  )
}
export function CopyButton({ text, label = 'Copy message', variant = 'secondary', onFail }) {
  const [copied, mark] = React.useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      mark(true)
      setTimeout(() => mark(false), 1800)
    } catch {
      onFail?.()
    }
  }
  return (
    <button className={variant} onClick={copy}>
      {copied ? <Check /> : <Copy />}
      {copied ? 'Copied' : label}
    </button>
  )
}
export function download(data, name, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export function Modal({ title, onClose, children, wide = false }) {
  const ref = React.useRef(null)
  React.useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      aria-label={title}
    >
      <div>
        <div className="modal-top">
          <h2>{title}</h2>
          <IconButton title="Close" onClick={onClose}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function StopIcon() {
  return <MapPin size={16} />
}
