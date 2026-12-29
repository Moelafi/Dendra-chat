import { useMemo } from 'react'
import { get, read, where } from '../db/db'
import { indexNodes, pathTo } from '../db/tree'
import type { Bookmark, MsgNode, Thread } from '../db/types'
import { useUI } from '../store/ui'
import { useLiveQuery } from './useLiveQuery'

export function useThread(threadId: string | null) {
  return useLiveQuery(async () => (threadId ? get('threads', threadId) : undefined), [threadId], ['threads'])
}

/** Conversation currently on screen. */
export function useActiveConversationId(): string | null {
  const currentThreadId = useUI((s) => s.currentThreadId)
  return useThread(currentThreadId)?.conversationId ?? null
}

export function useConversationData(conversationId: string | null) {
  const nodes = useLiveQuery(
    async () => (conversationId ? where('nodes', 'conversationId', conversationId) : []),
    [conversationId],
    ['nodes'],
  )
  const threads = useLiveQuery(
    // Oldest first: branch menus and chips list the newest last.
    async () =>
      conversationId
        ? (await where('threads', 'conversationId', conversationId)).sort((a, b) => a.createdAt - b.createdAt)
        : [],
    [conversationId],
    ['threads'],
  )
  const bookmarks = useLiveQuery(
    async () => (conversationId ? where('bookmarks', 'conversationId', conversationId) : []),
    [conversationId],
    ['bookmarks'],
  )
  return { nodes: nodes ?? [], threads: threads ?? [], bookmarks: bookmarks ?? [] }
}

const NONE = { nodes: [] as MsgNode[], threads: [] as Thread[], bookmarks: [] as Bookmark[] }

export interface ThreadView {
  thread: Thread | undefined
  path: MsgNode[]
  /** Number of leading messages inherited from parent threads. */
  inheritedCount: number
  threads: Thread[]
  bookmarks: Bookmark[]
  /** Threads with a reply still streaming (e.g. a branch asked in the background). */
  busyThreadIds: Set<string>
  loading: boolean
}

export function useThreadView(threadId: string | null): ThreadView {
  // One read transaction, so the thread's head and its nodes come from the same snapshot.
  // Separate queries can briefly see a head whose node isn't loaded yet: an empty path,
  // which collapses the chat and resets its scroll position.
  const data = useLiveQuery(
    async () =>
      threadId
        ? read(['threads', 'nodes', 'bookmarks'], async (tx) => {
            const thread = await tx.objectStore('threads').get(threadId)
            if (!thread) return undefined
            const id = thread.conversationId
            const [nodes, threads, bookmarks] = await Promise.all([
              tx.objectStore('nodes').index('conversationId').getAll(id),
              // Oldest first: branch menus and chips list the newest last.
              tx
                .objectStore('threads')
                .index('conversationId')
                .getAll(id)
                .then((ts) => ts.sort((a, b) => a.createdAt - b.createdAt)),
              tx.objectStore('bookmarks').index('conversationId').getAll(id),
            ])
            return { thread, nodes, threads, bookmarks }
          })
        : undefined,
    [threadId],
    ['threads', 'nodes', 'bookmarks'],
  )
  const thread = data?.thread
  const nodes = data?.nodes ?? NONE.nodes
  const threads = data?.threads ?? NONE.threads
  const bookmarks = data?.bookmarks ?? NONE.bookmarks
  return useMemo(() => {
    const path = thread ? pathTo(indexNodes(nodes), thread.headNodeId) : []
    let inheritedCount = 0
    if (thread?.forkNodeId) {
      const i = path.findIndex((n) => n.id === thread.forkNodeId)
      inheritedCount = i + 1
    }
    const busyThreadIds = new Set(nodes.filter((n) => n.status === 'streaming').map((n) => n.threadId))
    return { thread, path, inheritedCount, threads, bookmarks, busyThreadIds, loading: !!threadId && !thread }
  }, [thread, nodes, threads, bookmarks, threadId])
}
