import { AUDIO_SECONDS, MEDIA_TYPES, OFFICE_TYPES, mediaLimit, validMediaName, type Media } from './lecture'

// Only committed explanations need persistent bytes. Drafts use temporary object URLs.
function access<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('huh:media', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('attachments')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('attachments', mode)
        const op = request(tx.objectStore('attachments'))
        tx.oncomplete = () => resolve(op.result)
        tx.onabort = () => reject(tx.error)
      } catch (error) {
        reject(error)
      } finally {
        db.close()
      }
    }
  })
}

export async function saveMedia(blob: Blob): Promise<string> {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('')
  await access('readwrite', (store) => store.add(blob, id))
  return id
}

export function deleteMedia(id: string) {
  return access('readwrite', (store) => store.delete(id))
}

export async function getMediaUrl(id: string): Promise<string> {
  const blob = await access<Blob | undefined>('readonly', (store) => store.get(id))
  if (!blob) throw new Error('Attachment unavailable on this device.')
  return URL.createObjectURL(blob)
}

export function releaseMediaUrl(url: string) {
  if (url.startsWith('blob:')) URL.revokeObjectURL(url)
}

export interface Draft {
  blob: Blob
  info: Omit<Media, 'id'>
}

function checkSize(blob: Blob, kind: Media['kind']) {
  if (!blob.size) throw new Error('This file is empty.')
  if (blob.size > mediaLimit(kind)) {
    throw new Error(kind === 'audio' ? 'Choose audio up to 3 MB.' : 'Choose a file up to 5 MB.')
  }
}

async function photo(file: File): Promise<Draft> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const signature = String.fromCharCode(...head)
  const matches = file.type === 'image/jpeg' ? signature.startsWith('\xff\xd8\xff')
    : file.type === 'image/png' ? signature.startsWith('\x89PNG\r\n\x1a\n')
    : signature.startsWith('RIFF') && signature.endsWith('WEBP')
  if (!matches) throw new Error('Choose a JPEG, PNG or WebP photo.')

  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) throw new Error('Could not read this photo.')
  const canvas = document.createElement('canvas')
  try {
    const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not resize this photo.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
  // Re-encode even small photos, dropping the original metadata and filename.
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.87))
  if (!blob) throw new Error('Could not resize this photo.')
  checkSize(blob, 'image')
  return { blob, info: { kind: 'image', name: 'Photo.jpg', mime: blob.type, bytes: blob.size } }
}

// Some WebM recordings omit duration. Seeking past the end lets the browser find it.
async function audioDuration(blob: Blob): Promise<number> {
  // An audio-only WebM or MP4 can be labelled as video by the file picker.
  const audio = document.createElement('video')
  const url = URL.createObjectURL(blob)
  try {
    return await new Promise<number>((resolve, reject) => {
      const fail = () => reject(new Error('Could not read the audio length. Choose another file.'))
      const timer = window.setTimeout(fail, 10000)
      const read = () => {
        if (audio.videoWidth || audio.videoHeight) {
          clearTimeout(timer)
          reject(new Error('Choose audio without video.'))
        } else if (Number.isFinite(audio.duration) && audio.duration > 0) {
          clearTimeout(timer)
          resolve(audio.duration)
        }
      }
      audio.onerror = () => {
        clearTimeout(timer)
        fail()
      }
      audio.onloadedmetadata = () => {
        if (audio.duration === Infinity) {
          audio.ondurationchange = read
          audio.currentTime = 1e9
        } else read()
      }
      audio.preload = 'metadata'
      audio.src = url
    })
  } finally {
    audio.removeAttribute('src')
    audio.load()
    releaseMediaUrl(url)
  }
}

async function audioDraft(blob: Blob, name: string, duration?: number): Promise<Draft> {
  checkSize(blob, 'audio')
  const seconds = duration ?? await audioDuration(blob)
  if (!(seconds > 0 && seconds <= AUDIO_SECONDS)) throw new Error('Choose audio up to 60 seconds.')
  return { blob, info: { kind: 'audio', name, mime: blob.type, bytes: blob.size, seconds: Math.ceil(seconds) } }
}

const documents = new Map([
  ['txt', 'text/plain'], ['docx', OFFICE_TYPES.docx], ['pptx', OFFICE_TYPES.pptx], ['pdf', 'application/pdf'],
])

export async function prepareFile(file: File, photoOnly: boolean): Promise<Draft> {
  if (MEDIA_TYPES.image.includes(file.type)) return photo(file)
  if (photoOnly) throw new Error('Choose a JPEG, PNG or WebP photo.')
  if (!validMediaName(file.name)) throw new Error('Use a plain file name up to 80 characters.')
  const audioType = file.type.replace(/^video\/(webm|mp4)$/, 'audio/$1')
  if (MEDIA_TYPES.audio.includes(audioType)) return audioDraft(file.slice(0, file.size, audioType), file.name)

  const extension = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''
  const mime = file.type || documents.get(extension)
  const pdf = mime === 'application/pdf'
  if (!mime || (!pdf && !MEDIA_TYPES.file.includes(mime))) {
    throw new Error('Choose a PDF, text, Word (.docx), PowerPoint (.pptx) or audio file.')
  }
  const kind = pdf ? 'pdf' : 'file'
  checkSize(file, kind)
  const blob = file.slice(0, file.size, mime)
  if (pdf) {
    if (!(await blob.slice(0, 5).text()).startsWith('%PDF-')) throw new Error('Choose a valid PDF.')
  } else if (mime === 'text/plain') {
    if ((await blob.text()).includes('\0')) throw new Error('Choose a plain text file.')
  } else {
    // Office documents are ZIPs. Check the package entries without extracting anything.
    const data = await blob.text()
    const entry = extension === 'docx' ? 'word/document.xml' : 'ppt/presentation.xml'
    if (documents.get(extension) !== mime || !data.startsWith('PK\x03\x04') ||
        !data.includes('[Content_Types].xml') || !data.includes(entry) || data.includes('vbaProject.bin')) {
      throw new Error('Choose a Word (.docx) or PowerPoint (.pptx) document.')
    }
  }
  return { blob, info: { kind, name: file.name, mime, bytes: blob.size } }
}

export async function recordVoice(
  signal: AbortSignal,
  onStart: (stop: () => void) => void,
  onTick: (seconds: number) => void,
): Promise<Draft> {
  const mime = typeof MediaRecorder !== 'undefined' && MEDIA_TYPES.audio.find((type) => MediaRecorder.isTypeSupported(type))
  if (!mime || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Recording is unavailable here. Add an audio file instead.')
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => {
    throw new Error('Allow microphone access to record a voice note.')
  })
  let ticker = 0
  let deadline = 0
  let stop = () => {}
  try {
    signal.throwIfAborted()
    const recorder = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 96000 })
    const chunks: Blob[] = []
    let bytes = 0
    let elapsed = 0
    await new Promise<void>((resolve, reject) => {
      const start = performance.now()
      stop = () => {
        if (recorder.state === 'inactive') return
        elapsed = (performance.now() - start) / 1000
        recorder.stop()
        stream.getTracks().forEach((track) => track.stop())
      }
      recorder.ondataavailable = ({ data }) => {
        chunks.push(data)
        bytes += data.size
        if (bytes > mediaLimit('audio')) stop()
      }
      recorder.onerror = () => reject(new Error('Could not record. Try again.'))
      recorder.onstop = () => resolve()
      recorder.start(1000)
      signal.addEventListener('abort', stop)
      window.addEventListener('pagehide', stop)
      ticker = window.setInterval(() => onTick(Math.min(AUDIO_SECONDS, Math.floor((performance.now() - start) / 1000))), 250)
      deadline = window.setTimeout(stop, AUDIO_SECONDS * 1000)
      onStart(stop)
    })
    signal.throwIfAborted()
    if (!elapsed) throw new Error('Recording interrupted. Try again.')
    const blob = new Blob(chunks, { type: mime })
    // A suspended tab can delay the stop timer. Check the actual length in that case.
    return audioDraft(blob, 'Voice note', elapsed > AUDIO_SECONDS + 0.1 ? undefined : Math.min(elapsed, AUDIO_SECONDS))
  } finally {
    clearInterval(ticker)
    clearTimeout(deadline)
    signal.removeEventListener('abort', stop)
    window.removeEventListener('pagehide', stop)
    stream.getTracks().forEach((track) => track.stop())
  }
}
