import { useEffect, useState, type DependencyList } from 'react'
import { subscribe, type Store } from '../db/db'

/**
 * Run an async IndexedDB query and re-run it whenever a write to one of `stores`
 * commits (see `write` in db/db.ts). Returns undefined until the first result;
 * after that it keeps the last result while a new one loads, also when `deps` change.
 */
export function useLiveQuery<T>(
  query: () => Promise<T>,
  deps: DependencyList,
  stores: readonly Store[],
): T | undefined {
  const [result, setResult] = useState<T>()

  useEffect(() => {
    let active = true
    let started = 0
    let applied = 0
    const run = () => {
      const id = ++started
      query().then(
        (value) => {
          // Never let a slower, older run overwrite a newer result.
          if (!active || id < applied) return
          applied = id
          setResult(() => value)
        },
        (err: unknown) => console.error('Live query failed', err),
      )
    }
    run()
    const unsubscribe = subscribe(stores, run)
    return () => {
      active = false
      unsubscribe()
    }
    // `query` and `stores` are expected to change only along with `deps`, as with useMemo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return result
}
