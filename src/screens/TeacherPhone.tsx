import { X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { QrCode } from '../components/QrCode'
import { Logo, ThemeToggle } from '../components/ui'
import { live, liveSearch, remote, teacherKey } from '../lib/remote'
import { go, setMyCode } from '../lib/store'
import { validTeacherKey } from '../lib/teacherKey'
import { useWakeLock } from '../lib/useWakeLock'

export function TeacherPhone({ code, running }: { code: string; running: boolean }) {
  useWakeLock(running)
  const dialog = useRef<HTMLDialogElement>(null)
  const [copied, setCopied] = useState<boolean>()
  const [key, setKey] = useState('')
  const [scan, setScan] = useState(false)
  const address = location.origin + location.pathname + liveSearch
  const saved = teacherKey(code)
  if (!saved) return null

  const link = address + '#/teacher?code=' + code + '&key=' + key

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <button className="link phone-open" type="button" aria-haspopup="dialog" onClick={() => {
        setKey(saved)
        setCopied(undefined)
        dialog.current?.showModal()
      }}>Open on my phone</button>
      <dialog className="card phone-dialog" ref={dialog} aria-labelledby="phone-title" onClose={() => {
        setKey('')
        setScan(false)
      }}>
        <div className="t-top">
          <h2 id="phone-title">Open on my phone</h2>
          <button className="icon-btn" type="button" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X size={22} aria-hidden />
          </button>
        </div>
        <p className="muted">Turn the projector off first. Keep this private.</p>
        <div className="phone-ways">
          <div className="phone-scan">
            {/* One button replaces the other, so autoFocus keeps a keyboard user in place. */}
            {scan ? (
              <>
                <div className="phone-qr"><QrCode text={link} label="QR code that opens this class on your phone" /></div>
                <button className="link" type="button" autoFocus onClick={() => setScan(false)}>Hide QR</button>
              </>
            ) : (
              <div className="phone-qr hidden-qr">
                <button className="btn" type="button" autoFocus onClick={() => setScan(true)}>Show QR</button>
              </div>
            )}
          </div>
          <div className="phone-type">
            <p>Class code <strong className="phone-key">{code}</strong></p>
            <p>Teacher key <strong className="phone-key">{key}</strong></p>
            <p><span role="status">{copied === false ? 'Could not copy. Open this link:' : 'Or open this link'}</span> <span className="phone-link">{address.replace(/^https?:\/\//, '')}#/teacher/open</span></p>
            <button className="btn block" type="button" onClick={copy}><span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span></button>
          </div>
        </div>
      </dialog>
    </>
  )
}

export function OpenTeacher({ initial = '', note = '' }: { initial?: string; note?: string }) {
  const [code, setCode] = useState(initial)
  const [key, setKey] = useState('')
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!/^[A-Z0-9]{4}$/.test(code)) return setError('Enter the four characters of your class code.')
    if (!validTeacherKey(key)) return setError('Enter the eight characters of your teacher key.')
    setMyCode(code)
    if (!live) {
      location.assign(`?live#/teacher?code=${code}&key=${key}`)
      return
    }
    remote.openTeacher(code, key)
    go('/teacher?code=' + code)
  }

  return (
    <div className="summary">
      <header className="t-top wide"><Logo /><ThemeToggle /></header>
      <main className="sum-main">
        <div className="sum-list">
          <h1>Open a class you started</h1>
          <p className="muted">Choose “Open on my phone” on your teacher screen to find the key.</p>
          <form className="card setup-form" onSubmit={submit} autoComplete="off">
            <label className="setup-field">Class code
              <input value={code} maxLength={4} autoCapitalize="characters" spellCheck={false}
                onChange={(e) => setCode(e.target.value.toUpperCase().trim())} required />
            </label>
            <label className="setup-field">Teacher key
              <input value={key} maxLength={8} autoCapitalize="characters" spellCheck={false}
                onChange={(e) => setKey(e.target.value.toUpperCase().trim())} required />
            </label>
            {(error || note) && <p className="setup-error" role="alert">{error || note}</p>}
            <button className="btn block" type="submit">Open class</button>
          </form>
          <a className="link" href="#/teacher/new">New lecture</a>
        </div>
      </main>
    </div>
  )
}
