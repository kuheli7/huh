import { useRoute } from './lib/store'
import Demo from './screens/Demo'
import DemoBar from './screens/DemoBar'
import Landing from './screens/Landing'
import { Explain, InClass, Join, Moments, Review } from './screens/Student'
import { TeacherLive, TeacherSummary } from './screens/Teacher'

export default function App() {
  const route = useRoute()
  const [path, query = ''] = route.split('?')
  const embed = query.includes('embed')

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
    case '/demo':
      screen = <Demo />
      break
    default:
      screen = <Landing />
  }

  const showBar = !embed && path !== '/' && path !== '/demo' && path !== ''
  return (
    <>
      {showBar && <DemoBar />}
      {screen}
    </>
  )
}
