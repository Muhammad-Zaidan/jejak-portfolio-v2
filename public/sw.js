// Personal OS: notifications, and a page to write on when there is no signal. Private pages are never cached.
const OFFLINE = '/os/offline.html'
const CACHE = 'os-offline-1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(OFFLINE, { cache: 'reload' }))).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)))
})

self.addEventListener('push', (e) => {
  const n = e.data ? e.data.json() : { title: 'Personal OS', body: '' }
  e.waitUntil(self.registration.showNotification(n.title, { body: n.body, tag: n.tag, icon: '/os/icon-192.png', badge: '/os/icon-192.png', data: { url: n.url || '/admin' } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data.url, self.location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
      const here = open.find((c) => new URL(c.url).pathname.startsWith('/admin'))
      return here ? here.focus().then((c) => c.navigate(url)) : self.clients.openWindow(url)
    }),
  )
})
