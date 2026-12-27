/** Serialize a synchronous localStorage edit, including the end of its task.
 * Firefox can keep a private snapshot until that point. Releasing a Web Lock
 * in a microtask lets a second tab read the old list and overwrite our edit.
 */
export function editStorage<T>(locks: LockManager, key: string, signal: AbortSignal, edit: () => T) {
  return locks.request(key, { signal }, async () => {
    signal.throwIfAborted()
    try {
      return edit()
    } finally {
      await new Promise<void>(resolve => setTimeout(resolve, 0))
    }
  })
}
