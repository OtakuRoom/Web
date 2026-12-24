const shareHost = 'go.otakuroom.net'
const appHost = 'app.otakuroom.net'
const address = /^[a-zA-Z0-9_-]{1,160}$/

export function parseShare(value: string): string | null {
  try {
    const input = value.trim()
    if (!input || (!input.startsWith('/') && !input.startsWith('https://'))) return null
    const url = new URL(input, 'https://' + appHost)
    if (url.protocol !== 'https:' || ![shareHost, appHost].includes(url.hostname) ||
        url.username || url.password || url.port) return null
    if (input.startsWith('//')) return null
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts[1] !== 'view' || !address.test(parts[2] ?? '')) return null
    if (!(parts.length === 3 && ['source', 'album'].includes(parts[0])) &&
        !(parts.length === 5 && parts[0] === 'album' && parts[3] === 'scene' && address.test(parts[4]))) return null
    const query = new URLSearchParams()
    if (url.hostname === appHost && parts[0] === 'album' && url.searchParams.has('source')) {
      const sources = url.searchParams.getAll('source')
      const source = sources[0].replace(/^\/ipns\//, '')
      if (sources.length !== 1 || !address.test(source)) return null
      query.set('source', source)
    }
    const search = query.toString()
    return '/' + parts.join('/') + (search ? '?' + search : '')
  } catch {
    return null
  }
}

export function nativeShare(path: string): string | undefined {
  const url = parseShare(path)
  if (!url) return undefined
  const parsed = new URL(url, 'https://' + shareHost)
  parsed.searchParams.delete('source')
  const parts = parsed.pathname.split('/')
  if (parts.length === 6 && parts[4] === 'scene') parsed.pathname = parts.slice(0, 4).join('/')
  return parsed.href
}
