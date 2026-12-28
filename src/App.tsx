import { useEffect } from 'react'
import { unpack } from './lib/carry'
import { myCode, myId, useNow, useRoute } from './lib/store'
import { classKey, findKept, keptView, restoreKept, useKept } from './lib/kept'
import { live, liveAvailable } from './lib/remote'
import { LiveRoom } from './screens/LiveRoom'
import { OpenTeacher } from './screens/TeacherPhone'
import Demo from './screens/Demo'
import Evaluation from './screens/Evaluation'
import How from './screens/How'
import DemoBar from './screens/DemoBar'
import Landing from './screens/Landing'
import Next from './screens/Next'
import Setup from './screens/Setup'
import { Explain, InClass, Join, KeptMoments, KeptRoom, Moments, Review } from './screens/Student'
import { TeacherLive, TeacherSummary } from './screens/Teacher'

/** Inside the side-by-side demo the screens run in frames: no demo bar there. */
const inFrame = new URLSearchParams(window.location.search).has('frame')

export default function App() {
  const route = useRoute()
  const [path, query = ''] = route.split('?')
  const params = new URLSearchParams(query)
  const embed = inFrame || params.has('embed')
  const classes = useKept()

  // The library needs no room watch. A dated link must still open the right
  // lecture if a newer class is now using its four-character code.
  if (!embed && (path === '/moments' || path === '/review')) {
    if (params.has('keep')) return <RestoreMoment key={query} params={params} />
    const code = params.get('code')?.toUpperCase()
    if (!code && path === '/moments' && (live || classes.length)) return <KeptMoments />
    if (!code && path === '/review' && classes.length) return <KeptReview />
    const kept = code && findKept(code, params.get('date'))
    if (kept) return <KeptRoom key={path + classKey(kept)} kept={kept} review={path === '/review'} />
  }

  let screen
  switch (path) {
    case '/join':
      screen = <Join />
      break
    case '/class':
      screen = <InClass />
      break
    case '/explain':
      screen = <Explain />
      break
    case '/moments':
      screen = <Moments />
      break
    case '/review':
      screen = <Review />
      break
    case '/teacher':
      screen = <TeacherLive />
      break
    case '/teacher/summary':
      screen = <TeacherSummary />
      break
    case '/teacher/new':
      screen = <Setup />
      break
    case '/teacher/open':
      screen = live || liveAvailable ? <OpenTeacher /> : <Landing />
      break
    case '/how':
      screen = <How />
      break
    case '/evaluation':
      screen = <Evaluation />
      break
    // Plans only, so no menu or footer links here. The README and the write-up do.
    case '/next':
      screen = <Next />
      break
    case '/demo':
      screen = <Demo />
      break
    default:
      screen = <Landing />
  }

  const teacher = path === '/teacher' || path === '/teacher/summary'
  const student = ['/class', '/moments', '/review', '/explain'].includes(path)
  if (live && (teacher || student)) return <LiveRoom teacher={teacher}>{screen}</LiveRoom>
  const showBar = !live && !embed && (teacher || student || path === '/join')
  return (
    <>
      {showBar && <DemoBar />}
      {screen}
    </>
  )
}

/** A calendar reminder's link carries its moment, so it still opens after the browser has cleared its storage. */
function RestoreMoment({ params }: { params: URLSearchParams }) {
  const link = params.toString()
  useEffect(() => {
    let current = true
    const rest = new URLSearchParams(link)
    const packed = rest.get('keep') ?? ''
    rest.delete('keep')
    void unpack(packed, myId()).then((k) => {
      if (!current) return
      if (k) restoreKept(k)
      window.location.replace(`#/moments?${rest}`)
    })
    return () => { current = false }
  }, [link])
  return <p className="sr-only" role="status">Opening your moment</p>
}

function KeptReview() {
  const classes = useKept()
  const now = useNow(60_000)
  const kept = findKept(myCode()) ?? classes.find((k) => keptView(k, now).moments.some((m) => m.due)) ?? classes[0]
  return <KeptRoom key={classKey(kept)} kept={kept} review />
}
