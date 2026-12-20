// Vite supplies a list of files and a fingerprint for this exact release.
const root = self.registration.scope
const prefix = 'glacier-rush:' + root + ':'
const version = prefix + BUILD_ID
const urls = FILES.map((file) => new URL(file, root).href)
const assets = new Set(urls)
const entry = new URL('index.html', root).href
self.addEventListener('install', (event) => {
  // Cache.addAll commits only if every resource succeeds. Leave the previous
  // release in control until all of its windows have closed.
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(urls.map((url) => new Request(url, { cache: 'no-cache' })))),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n.startsWith(prefix) && n !== version).map((n) => caches.delete(n))),
      ),
  )
})

// A heat capture (#68) names the build it came from: the page asks the worker that controls it.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'build') event.ports?.[0]?.postMessage({ build: BUILD_ID })
})

// Safari requests byte ranges from the radio tracks, even from a cold start.
async function partial(response, range) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (!match || (!match[1] && !match[2])) return response
  const audio = await response.blob()
  const n = audio.size
  const start = match[1] ? Number(match[1]) : Math.max(0, n - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(n - 1, Number(match[2])) : n - 1
  if (start > end || start >= n)
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + n } })
  return new Response(audio.slice(start, end + 1), {
    status: 206,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Type': audio.type,
      'Content-Length': String(end + 1 - start),
      'Content-Range': 'bytes ' + start + '-' + end + '/' + n,
    },
  })
}
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate') url.search = ''
  const key = url.href === root ? entry : url.href
  if (!assets.has(key)) return
  event.respondWith(
    caches.open(version).then(async (cache) => {
      const response = await cache.match(key, { ignoreVary: true })
      if (!response) return fetch(request)
      const range = request.headers.get('range')
      return range ? partial(response, range) : response
    }),
  )
})
