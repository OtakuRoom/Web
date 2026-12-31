import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { accountRevision } from '../account/browser'
import { bindSubscriptionGrid, retainedPublications, retainedSubscriptions } from '../app/connection'
import { currentPolicy, loadSourceNames, pendingPolicy, previewSourceNames, sourceCatalogRevision } from '../app/runtime'
import type { PublicationSource } from '../catalog/publications'
import { currentPublication, readPublication } from '../catalog/snapshots'
import { abortScope, waitFor } from '../network/abort-scope'
import { isTransientRead, retryRead } from '../network/read-retry'

interface Row<T> {
  name: string
  data?: T
  failed?: boolean
  loading?: boolean
}

interface Options<T> {
  select(names: readonly string[]): readonly string[]
  load(name: string, signal: AbortSignal, previous: T | undefined, progress: (value: T) => void): Promise<T>
  activeSubscriptions?(): boolean
  partial?(value: T): boolean
  offlineRows?: ReadonlyMap<string, T>
}

/** Catalog pages keep verified rows while other sources or missing manifests recover. */
export function useDirectory<T extends PublicationSource | { source: PublicationSource }>(options: Options<T>) {
  const rows = shallowRef<ReadonlyMap<string, Row<T>>>(new Map())
  const available = shallowRef<readonly string[]>([])
  const loading = ref(true)
  const offline = ref(!navigator.onLine)
  const waiting = ref(false)
  const slow = ref(false)
  const failed = ref(false)
  const names = computed(() => options.select(available.value))
  function retained(name: string): Row<T> | undefined {
    const row = rows.value.get(name)
    const data = row?.data
    if (!data || currentPublication('source' in data ? data.source : data)) return row
    return { name, loading: row.loading, failed: !row.loading }
  }
  const list = computed(() => names.value.map(name => retained(name) ?? { name, loading: true } as Row<T>))
  const partial = computed(() => list.value.some(row => row.failed || row.data && options.partial?.(row.data)))
  const lifetime = new AbortController()
  const subscriptionReads = new Map<Row<T>, AbortController>()
  let attempt: AbortController | undefined
  let retryInAttempt: ((name: string) => Promise<void>) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let delay: ReturnType<typeof setTimeout> | undefined

  function set(row: Row<T>) {
    rows.value = new Map(rows.value).set(row.name, row)
  }

  // Independent verification may invalidate one publication while the
  // directory is still loading. A late page from that attempt must stay out.
  function withdraw(name: string, data: T) {
    if (rows.value.get(name)?.data === data) set({ name, failed: true })
  }

  async function refresh(mode: 'retry' | 'all' | 'membership' = 'retry', only?: string) {
    if (only && mode === 'retry') {
      if (!navigator.onLine || !names.value.includes(only) || !retained(only)?.failed) return
      if (retryInAttempt && !attempt?.signal.aborted) return retryInAttempt(only)
    }
    attempt?.abort()
    retryInAttempt = undefined
    clearTimeout(delay)
    clearTimeout(timer)
    waiting.value = false
    if (!navigator.onLine) {
      loading.value = false
      offline.value = true
      failed.value = true
      return
    }
    const run = new AbortController()
    attempt = run
    const signal = run.signal
    const requested = new Set(only ? [only] : [])
    let complete!: () => void
    const completion = new Promise<void>(resolve => { complete = resolve })
    // Row retries belong to the current verified directory attempt, including
    // requests arriving while its membership is still being refreshed.
    retryInAttempt = name => { requested.add(name); return completion }
    loading.value = true
    slow.value = false
    failed.value = false
    delay = setTimeout(() => { waiting.value = true }, 200)
    timer = setTimeout(() => { slow.value = true }, 4_000)
    try {
      const scope = abortScope(40_000, signal)
      try {
        available.value = await retryRead(() => waitFor(loadSourceNames(scope.signal, mode === 'all'), scope.signal), scope.signal)
      } finally { scope.dispose() }
      signal.throwIfAborted()
      const pending: Row<T>[] = []
      const next = new Map<string, Row<T>>()
      for (const name of names.value) {
        const previous = retained(name)
        const data = previous?.data
        if (only && !requested.has(name)) {
          if (previous) next.set(name, previous)
          continue
        }
        if (!requested.has(name) && data && !previous?.loading && (mode === 'membership' ||
            mode === 'retry' && !previous?.failed && !options.partial?.(data))) {
          next.set(name, previous)
          continue
        }
        const row = { name, data, loading: true }
        pending.push(row)
        next.set(name, row)
      }
      rows.value = next
      let cursor = 0
      async function worker() {
        while (!signal.aborted && cursor < pending.length) {
          const row = pending[cursor++]
          const { name, data } = row
          let detached: AbortController | undefined
          if (options.activeSubscriptions) {
            // A recommendation can leave the grid while queued. Even a
            // re-add must start a new lookup, never the old row's request.
            if (rows.value.get(name) !== row) continue
            detached = new AbortController()
            subscriptionReads.set(row, detached)
          }
          const read = abortScope(90_000, signal, detached?.signal)
          let latest = data
          try {
            const result = await readPublication(name, report => options.load(name, read.signal, data, value => {
              if (read.signal.aborted || !rows.value.get(name)?.loading) return
              report('source' in value ? value.source : value)
              latest = value
              set({ name, data: value, loading: true })
            }), read.signal)
            signal.throwIfAborted()
            if (rows.value.get(name)?.loading) set({ name, data: result })
          } catch (error) {
            // A rejected signature or ownership check invalidates provisional
            // results. A timeout can retain independently verified pages.
            if (!signal.aborted && rows.value.get(name)?.loading) {
              set({ name, data: isTransientRead(error) ? latest : undefined, failed: true })
            }
          } finally {
            read.dispose()
            if (detached) subscriptionReads.delete(row)
          }
        }
      }
      const workers = new Set<Promise<void>>()
      function startWorkers() {
        while (!signal.aborted && cursor < pending.length && workers.size < 4) {
          const work = worker().finally(() => { workers.delete(work) })
          workers.add(work)
        }
      }
      retryInAttempt = name => {
        const previous = retained(name)
        if (!signal.aborted && previous?.failed && names.value.includes(name)) {
          const row = { name, data: previous.data, loading: true }
          pending.push(row)
          set(row)
          startWorkers()
        }
        return completion
      }
      startWorkers()
      while (workers.size) await Promise.race(workers)
    } catch {
      if (!signal.aborted) failed.value = true
    } finally {
      complete()
      if (attempt === run) {
        retryInAttempt = undefined
        // A cancelled read cannot settle the directory while a policy is pending.
        loading.value = pendingPolicy.value
        waiting.value = false
        clearTimeout(delay)
        clearTimeout(timer)
        slow.value = false
      }
    }
  }

  // Keep the offline notice visible so a partial list cannot pass for a
  // complete or empty one. Reconnecting alone cannot confirm availability.
  function disconnect() {
    offline.value = true
    attempt?.abort()
    for (const row of rows.value.values()) if (row.loading) set({ name: row.name, data: row.data, failed: true })
    if (!rows.value.size) failed.value = true
  }
  function reconnect() {
    offline.value = false
    if (failed.value || partial.value) void refresh()
  }

  function subscriptionPaths(eligible: readonly string[], revised: boolean) {
    if (!options.activeSubscriptions?.()) return
    const selected = new Set(options.select(eligible))
    if (!revised) {
      // An unsubscribed recommendation remains permitted. Drop its row so
      // subscribing again requires a fresh lookup without revoking access.
      const kept = new Map([...rows.value].filter(([name]) => selected.has(name)))
      if (kept.size !== rows.value.size) rows.value = kept
      for (const [row, read] of subscriptionReads) if (!selected.has(row.name)) read.abort()
      return
    }
    if (offline.value || !navigator.onLine || loading.value || failed.value || attempt?.signal.aborted) return
    const paths = new Map<string, string>()
    for (const [name, row] of rows.value) {
      const source = row.data
      if (row.loading || row.failed || !source || 'source' in source ||
          source.sourceName !== name || !source.signedPath || !currentPublication(source)) return
      if (selected.has(name)) paths.set(name, source.signedPath)
    }
    return paths
  }

  function invalidate(paths?: ReadonlyMap<string, string>) {
    attempt?.abort()
    rows.value = paths ? new Map([...rows.value].filter(([name]) => paths.has(name))) : new Map()
    if (!paths) available.value = []
    if (pendingPolicy.value) {
      loading.value = true
      failed.value = false
    } else void refresh('membership')
  }
  watch(sourceCatalogRevision, revision => {
    const paths = retainedPublications(revision)
    if (paths && !options.activeSubscriptions) {
      const allowed = previewSourceNames()
      const selected = options.select(allowed)
      const kept = new Map<string, Row<T>>()
      for (const name of selected) {
        const row = retained(name)
        if (!row?.data || row.failed || row.loading || options.partial?.(row.data)) continue
        const data: PublicationSource | { source: PublicationSource } = row.data
        const source: PublicationSource = 'source' in data ? data.source : data
        if (paths.get(name) === source.signedPath && source.sourceName === name && currentPublication(source)) {
          kept.set(name, row)
        }
      }
      const settled = !loading.value && !failed.value && !offline.value &&
        selected.length === rows.value.size && selected.every(name => kept.has(name))
      attempt?.abort()
      if (kept.size !== rows.value.size) rows.value = kept
      if (allowed.length !== available.value.length || allowed.some((name, i) => name !== available.value[i])) {
        available.value = allowed
      }
      if (!settled) void refresh('membership')
      return
    }
    invalidate(options.activeSubscriptions && retainedSubscriptions(revision))
  }, { flush: 'sync' })
  watch(accountRevision, () => invalidate(), { flush: 'sync' })
  watch(currentPolicy, (next, previous) => {
    if (previous && !next) invalidate()
  }, { flush: 'sync' })
  watch(pendingPolicy, pending => {
    if (pending || rows.value.size || attempt && !attempt.signal.aborted) return
    if (currentPolicy.value) void refresh('membership')
    else {
      failed.value = true
      loading.value = false
    }
  })
  // Another tab can subscribe to a featured publisher while existing rows
  // load. Its membership changes even though the allowed set stays the same.
  watch([names, loading], ([now, busy]) => {
    if (!busy && !offline.value && !failed.value && !pendingPolicy.value &&
        now.some(name => !rows.value.has(name))) void refresh('membership')
  })

  onMounted(() => {
    if (options.activeSubscriptions) bindSubscriptionGrid(subscriptionPaths, lifetime.signal)
    window.addEventListener('offline', disconnect, { signal: lifetime.signal })
    window.addEventListener('online', reconnect, { signal: lifetime.signal })
    if (offline.value && options.offlineRows?.size) {
      const saved = options.offlineRows
      available.value = [...saved.keys()]
      rows.value = new Map(names.value.map(name => [name, { name, data: saved.get(name), failed: true }]))
    }
    void refresh()
  })
  onBeforeUnmount(() => {
    clearTimeout(timer)
    clearTimeout(delay)
    lifetime.abort()
    attempt?.abort()
  })
  return { list, names, available, loading, waiting, failed, partial, slow, offline, refresh, withdraw }
}
