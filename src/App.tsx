import { useRoute } from './lib/store'
import Demo from './screens/Demo'
import Evaluation from './screens/Evaluation'
import How from './screens/How'
import DemoBar from './screens/DemoBar'
import Landing from './screens/Landing'
import Setup from './screens/Setup'
import { Explain, InClass, Join, Moments, Review } from './screens/Student'
import { TeacherLive, TeacherSummary } from './screens/Teacher'

/** Inside the side-by-side demo the screens run in frames: no demo bar there. */
const inFrame = new URLSearchParams(window.location.search).has('frame')

export default function App() {
  const route = useRoute()
  const [path, query = ''] = route.split('?')
  const embed = inFrame || new URLSearchParams(query).has('embed')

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
    case '/how':
      screen = <How />
      break
    case '/evaluation':
      screen = <Evaluation />
      break
    case '/demo':
      screen = <Demo />
      break
    default:
      screen = <Landing />
  }

  const showBar = !embed && path !== '/' && path !== '/demo' && path !== '' && path !== '/teacher/new' && path !== '/how' && path !== '/evaluation'
  return (
    <>
      {showBar && <DemoBar />}
      {screen}
    </>
  )
}
