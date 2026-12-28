// Only shows the teacher's alert notifications. It caches nothing and never touches page requests.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((open) => (open[0] ? open[0].focus() : self.clients.openWindow(event.notification.data?.url ?? './'))),
  )
})
