import { nanoid } from 'nanoid'
import { get, where, write } from './db'
import { threadSubtree } from './tree'
import type { Bookmark, Conversation, MsgNode, Role, TextSpan, Thread } from './types'

const now = () => Date.now()

export async function createConversation(title = 'New chat'): Promise<Conversation> {
  const t = now()
  const conv: Conversation = {
    id: nanoid(),
    title,
    titled: false,
    mainThreadId: nanoid(),
    createdAt: t,
    updatedAt: t,
  }
  const main: Thread = {
    id: conv.mainThreadId,
    conversationId: conv.id,
    parentThreadId: null,
    headNodeId: null,
    forkNodeId: null,
    title: 'Main',
    titled: true,
    createdAt: t,
    updatedAt: t,
  }
  await write(['conversations', 'threads'], async (tx) => {
    await tx.objectStore('conversations').add(conv)
    await tx.objectStore('threads').add(main)
  })
  return conv
}

/** Append a message to the end of a thread and move the thread's head to it. */
export async function appendMessage(
  threadId: string,
  role: Role,
  content: string,
  extra: Partial<Pick<MsgNode, 'status' | 'model' | 'anchor'>> = {},
): Promise<MsgNode> {
  return write(['threads', 'nodes', 'conversations'], async (tx) => {
    const threads = tx.objectStore('threads')
    const conversations = tx.objectStore('conversations')
    const thread = await threads.get(threadId)
    if (!thread) throw new Error(`Thread ${threadId} not found`)
    const t = now()
    const node: MsgNode = {
      id: nanoid(),
      conversationId: thread.conversationId,
      threadId,
      parentId: thread.headNodeId,
      role,
      content,
      status: 'complete',
      createdAt: t,
      ...extra,
    }
    await tx.objectStore('nodes').add(node)
    await threads.put({ ...thread, headNodeId: node.id, updatedAt: t })
    const conv = await conversations.get(thread.conversationId)
    if (conv) await conversations.put({ ...conv, updatedAt: t })
    return node
  })
}

/**
 * Start a branch off `parentThreadId`. The branch hangs off the parent's current head,
 * so it inherits the entire current thread as context without copying any message.
 */
export async function createBranch(
  parentThreadId: string,
  anchor?: TextSpan,
  opts: { unread?: boolean } = {},
): Promise<Thread> {
  const parent = await get('threads', parentThreadId)
  if (!parent) throw new Error(`Thread ${parentThreadId} not found`)
  const t = now()
  const thread: Thread = {
    id: nanoid(),
    conversationId: parent.conversationId,
    parentThreadId,
    headNodeId: parent.headNodeId,
    forkNodeId: parent.headNodeId,
    anchor,
    title: anchor ? truncate(anchor.text, 40) : 'Branch',
    titled: false,
    ...(opts.unread ? { unread: true } : {}),
    createdAt: t,
    updatedAt: t,
  }
  await write(['threads'], (tx) => tx.objectStore('threads').add(thread))
  return thread
}

export interface DeletePlan {
  threadIds: string[]
  nodeIds: string[]
  bookmarkIds: string[]
}

/** What deleting a branch would remove: it, its sub-branches, their messages and bookmarks. */
export async function planThreadDelete(threadId: string): Promise<DeletePlan> {
  const thread = await get('threads', threadId)
  if (!thread) return { threadIds: [], nodeIds: [], bookmarkIds: [] }
  const threads = await where('threads', 'conversationId', thread.conversationId)
  const threadIds = threadSubtree(threads, threadId).map((t) => t.id)
  const inThreads = new Set(threadIds)
  const nodeIds = (await where('nodes', 'conversationId', thread.conversationId))
    .filter((n) => inThreads.has(n.threadId))
    .map((n) => n.id)
  const inNodes = new Set(nodeIds)
  // Bookmarks on the branch's own messages, plus ones made while viewing it (on inherited messages).
  const bookmarkIds = (await where('bookmarks', 'conversationId', thread.conversationId))
    .filter((b) => inNodes.has(b.nodeId) || inThreads.has(b.threadId))
    .map((b) => b.id)
  return { threadIds, nodeIds, bookmarkIds }
}

/** Everything a branch delete removed, so it can be put back. */
export interface BranchSnapshot {
  threads: Thread[]
  nodes: MsgNode[]
  bookmarks: Bookmark[]
}

/** Delete a branch and its sub-branches, returning a snapshot for undo. */
export async function deleteThread(threadId: string): Promise<BranchSnapshot | null> {
  const thread = await get('threads', threadId)
  if (!thread) return null
  if (!thread.parentThreadId) {
    await deleteConversation(thread.conversationId)
    return null
  }
  const plan = await planThreadDelete(threadId)
  return write(['threads', 'nodes', 'bookmarks'], async (tx) => {
    const threads = tx.objectStore('threads')
    const nodes = tx.objectStore('nodes')
    const bookmarks = tx.objectStore('bookmarks')
    const snapshot: BranchSnapshot = {
      threads: (await Promise.all(plan.threadIds.map((id) => threads.get(id)))).filter((t): t is Thread => !!t),
      nodes: (await Promise.all(plan.nodeIds.map((id) => nodes.get(id)))).filter((n): n is MsgNode => !!n),
      bookmarks: (await Promise.all(plan.bookmarkIds.map((id) => bookmarks.get(id)))).filter((b): b is Bookmark => !!b),
    }
    await Promise.all([
      ...plan.bookmarkIds.map((id) => bookmarks.delete(id)),
      ...plan.nodeIds.map((id) => nodes.delete(id)),
      ...plan.threadIds.map((id) => threads.delete(id)),
    ])
    return snapshot
  })
}

/** Undo a branch delete. Interrupted replies come back as "stopped" so they can be retried. */
export async function restoreSnapshot(snapshot: BranchSnapshot): Promise<void> {
  await write(['threads', 'nodes', 'bookmarks'], async (tx) => {
    await Promise.all([
      ...snapshot.threads.map((t) => tx.objectStore('threads').put(t)),
      ...snapshot.nodes.map((n) =>
        tx.objectStore('nodes').put(n.status === 'streaming' ? { ...n, status: 'stopped' } : n),
      ),
      ...snapshot.bookmarks.map((b) => tx.objectStore('bookmarks').put(b)),
    ])
  })
}

export async function deleteConversation(conversationId: string): Promise<void> {
  await write(['conversations', 'threads', 'nodes', 'bookmarks'], async (tx) => {
    const stores = ['bookmarks', 'nodes', 'threads'] as const
    const keys = await Promise.all(
      stores.map((s) => tx.objectStore(s).index('conversationId').getAllKeys(conversationId)),
    )
    await Promise.all([
      ...stores.flatMap((s, i) => keys[i].map((id) => tx.objectStore(s).delete(id))),
      tx.objectStore('conversations').delete(conversationId),
    ])
  })
}

export async function addBookmark(b: Omit<Bookmark, 'id' | 'createdAt'>): Promise<Bookmark> {
  const bookmark: Bookmark = { ...b, id: nanoid(), createdAt: now() }
  await write(['bookmarks'], (tx) => tx.objectStore('bookmarks').add(bookmark))
  return bookmark
}

/** Streams interrupted by a reload or closed tab can never finish; mark them stopped. */
export async function recoverInterruptedStreams(): Promise<void> {
  await write(['nodes'], async (tx) => {
    const nodes = tx.objectStore('nodes')
    const streaming = await nodes.index('status').getAll('streaming')
    await Promise.all(streaming.map((n) => nodes.put({ ...n, status: 'stopped' })))
  })
}

export function truncate(s: string, n: number): string {
  const flat = s.replace(/\s+/g, ' ').trim()
  return flat.length > n ? `${flat.slice(0, n - 1)}…` : flat
}
