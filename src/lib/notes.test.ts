import { beforeEach, describe, expect, it, vi } from 'vitest'

function storage() {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) }
}

/** Loads the module afresh with the same storage, as a page reload does. */
async function load() {
  vi.resetModules()
  return import('./notes')
}

describe('a note and the tap it was written for', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { addEventListener: () => {} })
    vi.stubGlobal('localStorage', storage())
    vi.stubGlobal('sessionStorage', storage())
  })

  it('comes back on Undo, also after a reload', async () => {
    let n = await load()
    n.setNote('ABCD', 'A', 'old')
    n.startNote('ABCD', 't-1', 'A')
    n.setNote('ABCD', 'A', 'new')
    n = await load()
    n.undoNote('ABCD', 't-1')
    expect(n.readNote('ABCD', 'A')).toBe('old')
  })

  it('stays where it is when the tap that moves added nothing', async () => {
    let n = await load()
    n.setNote('ABCD', 'A', 'old')
    n.startNote('ABCD', 't-1', 'A')
    n = await load()
    n.carryNote('ABCD', 't-1', 'B')
    expect([n.readNote('ABCD', 'A'), n.readNote('ABCD', 'B')]).toEqual(['old', ''])
  })

  it('takes only the tap’s own words from topic to topic', async () => {
    const n = await load()
    const long = 'b'.repeat(120)
    n.setNote('ABCD', 'B', long)
    n.startNote('ABCD', 't-1', 'A')
    n.setNote('ABCD', 'A', 'mine')
    n.carryNote('ABCD', 't-1', 'B')
    expect([n.readNote('ABCD', 'A'), n.readNote('ABCD', 'B')]).toEqual(['', `${long}; mine`])
    n.carryNote('ABCD', 't-1', 'C')
    expect([n.readNote('ABCD', 'B'), n.readNote('ABCD', 'C')]).toEqual([long, 'mine'])
    n.undoNote('ABCD', 't-1')
    expect(n.readNote('ABCD', 'C')).toBe('')
  })

  it('leaves the other topic’s note alone when the teacher goes back to it', async () => {
    const n = await load()
    n.setNote('ABCD', 'A', 'about A')
    n.startNote('ABCD', 't-1', 'B')
    n.carryNote('ABCD', 't-1', 'A')
    n.undoNote('ABCD', 't-1')
    expect(n.readNote('ABCD', 'A')).toBe('about A')
  })

  it('does nothing for a tap it does not know', async () => {
    const n = await load()
    n.setNote('ABCD', 'A', 'old')
    n.carryNote('ABCD', 't-9', 'B')
    n.undoNote('ABCD', 't-9')
    expect([n.readNote('ABCD', 'A'), n.readNote('ABCD', 'B')]).toEqual(['old', ''])
  })
})
