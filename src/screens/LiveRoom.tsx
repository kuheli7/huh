import type { ReactNode } from 'react'
import { connecting, remote } from '../lib/remote'
import { myCode, myId } from '../lib/store'
import { OpenTeacher } from './TeacherPhone'

export function LiveRoom({ teacher, children }: { teacher: boolean; children: ReactNode }) {
  const code = myCode()
  const status = remote.useStatus(code, teacher ? undefined : myId())
  if (!status || status === 'Reconnecting') {
    return <>
      {status && <small className="card t-notice" role="status">{status}</small>}
      {children}
    </>
  }
  if (teacher && status !== connecting) return <OpenTeacher initial={code} note={status} />
  return (
    <main className="summary t-missing">
      <div className="card">
        <p role="status">{status}</p>
        {status !== connecting && <a className="link" href="#/join">Join a class</a>}
      </div>
    </main>
  )
}
