/**
 * Session trash — Host half.
 *
 * Operations:
 *   - trash(): move a COLD session's on-disk directory into a local trash.
 *   - listEntries(): read the trash.
 *   - restore(): move the newest trash entry for a session back and reattach it.
 *
 * A human slash command exposes those operations for testing:
 *   /session-trash <sessionId>
 *   /session-trash list
 *   /session-trash restore <sessionId>
 *
 * The Connection RPC channel `/session-trash` exposes delete / restore / list
 * to this plugin's Client half (owner only).
 *
 * Deliberately not here yet: deleting a live session, clearing derived caches
 * (projection cache / search index), and purging trash.
 */
import { mkdir, readFile, readdir, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const name = 'session-trash'

export const inject = ['commands', 'sessionPersistence', 'workspaceRegistry', 'sessions', 'agents', 'connection']

const SESSION_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/

const USAGE = [
  '用法：',
  '  /session-trash <会话 id>             把未打开、未运行的会话移入回收站',
  '  /session-trash list                  查看回收站',
  '  /session-trash restore <会话 id>     把最近一次删除的会话放回原处',
  '  /session-trash purge <会话 id>       彻底删除回收站里该会话的最新条目（不可恢复）',
  '  /session-trash help                  显示这段帮助',
].join('\n')

/** A failure with a stable code and a message fit for the command result. */
export class TrashError extends Error {
  constructor(message, code = 'session-trash/failed') {
    super(message)
    this.name = 'TrashError'
    this.code = code
  }
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function isInside(parent, candidate) {
  const relative = path.relative(parent, candidate)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function defaultTrashRoot() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'session-trash')
}

function assertSessionId(sessionId) {
  if (typeof sessionId !== 'string' || !SESSION_ID_PATTERN.test(sessionId)) {
    throw new TrashError('会话 id 不合法（只接受字母、数字、点、下划线、连字符，最多 128 个字符）。', 'session-trash/bad-id')
  }
}

/**
 * Build the trash operations over the live Host services. Exported separately
 * so a test can call them with a small fake context.
 * @param ctx - Host context providing the injected services.
 * @param options - optional trash root override.
 */
export function createTrashCore(ctx, options = {}) {
  const trashRoot = path.resolve(options.trashRoot ?? defaultTrashRoot())
  const inFlight = new Set()

  async function withLock(sessionId, operation) {
    if (inFlight.has(sessionId)) throw new TrashError('这个会话正在处理中，请稍后再试。', 'session-trash/busy')
    inFlight.add(sessionId)
    try {
      return await operation()
    } finally {
      inFlight.delete(sessionId)
    }
  }

  async function readTitle(sessionId) {
    try {
      const query = ctx.get?.('sessionQuery')
      const snapshot = await query?.readTitle(sessionId)
      return typeof snapshot?.title === 'string' && snapshot.title.trim() !== '' ? snapshot.title : undefined
    } catch {
      return undefined
    }
  }

  /** Move one cold session directory into the trash. */
  async function trash(sessionId, { signal } = {}) {
    assertSessionId(sessionId)
    return await withLock(sessionId, async () => {
      if (ctx.agents.get(sessionId) !== undefined || ctx.sessions.get(sessionId) !== undefined) {
        throw new TrashError(
          '这个会话已打开或正在运行，暂时不能移入回收站。请先停止正在运行的工作；如果它只是打开过，重启 DSH 后再试。',
          'session-trash/session-live',
        )
      }

      const snapshot = await ctx.sessionPersistence.stat(sessionId, { signal })
      if (snapshot === undefined) throw new TrashError(`找不到会话 ${sessionId}。`, 'session-trash/not-found')
      if (snapshot.header?.id !== sessionId) {
        throw new TrashError('会话头里的 id 与请求不一致，已取消。', 'session-trash/header-mismatch')
      }
      if (snapshot.location?.kind !== 'jsonl') {
        throw new TrashError('当前不是按会话分目录的 JSONL 持久化布局，暂不支持这个后端。', 'session-trash/unsupported-layout')
      }
      const logPath = snapshot.location.path
      if (typeof logPath !== 'string' || logPath === '') {
        throw new TrashError('这个会话还没有落盘日志，不能移入回收站。', 'session-trash/not-materialized')
      }
      const sourceDir = path.resolve(path.dirname(logPath))
      if (path.basename(sourceDir) !== sessionId) {
        throw new TrashError('会话目录名与 id 不一致，已取消。', 'session-trash/path-mismatch')
      }
      if (!isInside(sourceDir, path.resolve(logPath))) {
        throw new TrashError('会话日志不在它自己的目录里，已取消。', 'session-trash/path-mismatch')
      }

      // <root>/<project-dir>/<session-id> is the JSONL layout; refuse a trash
      // root that lives inside the session-log tree (the backend would scan it).
      const sessionsRoot = path.dirname(path.dirname(sourceDir))
      if (isInside(sessionsRoot, trashRoot)) {
        throw new TrashError('回收站目录不能放在会话日志根目录里面，请修改 trashDir。', 'session-trash/bad-trash-root')
      }

      const title = await readTitle(sessionId)
      const wasArchived = ctx.workspaceRegistry.archivedSessionIds?.includes(sessionId) === true
      const wasPinned = ctx.workspaceRegistry.pinnedSessionIds?.includes(sessionId) === true

      // Remember where the session sat in each workspace so restore can put it back.
      const workspaceOrder = []
      for (const workspace of ctx.workspaceRegistry.list()) {
        const ids = workspace.sessionIds
        const index = ids.indexOf(sessionId)
        if (index === -1) continue
        workspaceOrder.push({ workspaceId: workspace.id, beforeSessionId: ids[index + 1] ?? null })
      }

      const parent = path.join(trashRoot, sessionId)
      await mkdir(parent, { recursive: true })
      let entryDir
      for (let attempt = 0; attempt < 10 && entryDir === undefined; attempt++) {
        const candidate = path.join(parent, String(Date.now() + attempt))
        try {
          await mkdir(candidate)
          entryDir = candidate
        } catch (error) {
          if (error?.code !== 'EEXIST') throw error
        }
      }
      if (entryDir === undefined) throw new TrashError('无法在回收站里创建条目。', 'session-trash/entry-create-failed')

      const destination = path.join(entryDir, 'session')
      await rename(sourceDir, destination)

      const meta = {
        sessionId,
        deletedAt: new Date().toISOString(),
        title,
        cwd: snapshot.header.cwd,
        originalPath: sourceDir,
        wasArchived,
        wasPinned,
        workspaceOrder,
      }
      try {
        await writeFile(path.join(entryDir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
      } catch (error) {
        // Undo the move if its metadata cannot be recorded.
        await rename(destination, sourceDir).catch(() => {})
        await rm(entryDir, { recursive: true, force: true }).catch(() => {})
        throw error
      }

      const warnings = []
      try {
        await ctx.workspaceRegistry.unarchiveSession(sessionId)
      } catch (error) {
        warnings.push(`取消归档标记失败：${messageOf(error)}`)
      }
      try {
        await ctx.workspaceRegistry.unpinSession(sessionId)
      } catch (error) {
        warnings.push(`取消置顶失败：${messageOf(error)}`)
      }
      for (const workspace of ctx.workspaceRegistry.list()) {
        if (!workspace.sessionIds.includes(sessionId)) continue
        try {
          await workspace.detachSession(sessionId)
        } catch (error) {
          warnings.push(`从工作区「${workspace.title}」移除失败：${messageOf(error)}`)
        }
      }
      try {
        ctx.emit('api-session/removed', sessionId)
      } catch (error) {
        warnings.push(`通知客户端失败：${messageOf(error)}`)
      }

      return { entryDir, meta, warnings }
    })
  }

  /** Every trash entry that has metadata, newest first. */
  async function listEntries() {
    let sessionDirs
    try {
      sessionDirs = await readdir(trashRoot, { withFileTypes: true })
    } catch (error) {
      if (error?.code === 'ENOENT') return []
      throw error
    }
    const entries = []
    for (const sessionDir of sessionDirs) {
      if (!sessionDir.isDirectory()) continue
      const sessionPath = path.join(trashRoot, sessionDir.name)
      let stamps
      try {
        stamps = await readdir(sessionPath, { withFileTypes: true })
      } catch {
        continue
      }
      for (const stamp of stamps) {
        if (!stamp.isDirectory()) continue
        const entryDir = path.join(sessionPath, stamp.name)
        try {
          const meta = JSON.parse(await readFile(path.join(entryDir, 'meta.json'), 'utf8'))
          if (meta?.sessionId !== sessionDir.name || typeof meta.originalPath !== 'string') continue
          entries.push({ entryDir, entryId: `${sessionDir.name}/${stamp.name}`, meta })
        } catch {
          // An incomplete entry (for example from a crash) is ignored here.
        }
      }
    }
    entries.sort((a, b) => String(b.meta.deletedAt ?? '').localeCompare(String(a.meta.deletedAt ?? '')))
    return entries
  }

  async function notifyAdded(sessionId, warnings) {
    const controller = ctx.get?.('sessionController')
    if (controller === undefined) return
    try {
      const value = await controller.list({}, new AbortController().signal)
      const summary = value.items.find((item) => item.sessionId === sessionId)
      if (summary !== undefined) ctx.emit('api-session/added', summary)
      else warnings.push('恢复后没有在会话列表里找到它，刷新页面可重试。')
    } catch (error) {
      warnings.push(`通知客户端刷新会话列表失败：${messageOf(error)}`)
    }
  }

  /** Move the newest trash entry for a session back to its original path. */
  async function restore(sessionId, { signal, entryId } = {}) {
    assertSessionId(sessionId)
    return await withLock(sessionId, async () => {
      if (ctx.agents.get(sessionId) !== undefined || ctx.sessions.get(sessionId) !== undefined) {
        throw new TrashError('这个会话当前还在内存里，不能恢复。', 'session-trash/session-live')
      }
      const entries = (await listEntries()).filter((entry) => entry.meta.sessionId === sessionId)
      if (entries.length === 0) throw new TrashError(`回收站里没有 ${sessionId} 的条目。`, 'session-trash/not-found')
      const entry = entryId === undefined ? entries[0] : entries.find((candidate) => candidate.entryId === entryId)
      if (entry === undefined) throw new TrashError('回收站里找不到这个条目，可能已被恢复。', 'session-trash/not-found')
      const source = path.join(entry.entryDir, 'session')
      const destination = path.resolve(entry.meta.originalPath)
      if (path.basename(destination) !== sessionId) {
        throw new TrashError('回收站记录的原始路径不合法，已取消。', 'session-trash/path-mismatch')
      }
      if (isInside(trashRoot, destination)) {
        throw new TrashError('回收站记录的原始路径落在回收站里面，已取消。', 'session-trash/path-mismatch')
      }
      try {
        await stat(destination)
        throw new TrashError('原位置已经有同名目录，不能覆盖。', 'session-trash/already-exists')
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error
      }
      try {
        await stat(source)
      } catch {
        throw new TrashError('这个回收站条目缺少会话目录，无法恢复。', 'session-trash/entry-incomplete')
      }

      await mkdir(path.dirname(destination), { recursive: true })
      await rename(source, destination)
      await rm(entry.entryDir, { recursive: true, force: true })
      await rmdir(path.join(trashRoot, sessionId)).catch(() => {})

      const warnings = []
      const workspaces = ctx.workspaceRegistry.list()
      let attached = workspaces.some((workspace) => workspace.sessionIds.includes(sessionId))
      if (!attached && typeof entry.meta.cwd === 'string') {
        const wanted = path.resolve(entry.meta.cwd).toLowerCase()
        const workspace = workspaces.find((candidate) => path.resolve(candidate.path).toLowerCase() === wanted)
        if (workspace !== undefined) {
          try {
            await workspace.attachSession(sessionId)
            attached = true
          } catch (error) {
            warnings.push(`重新加入工作区失败：${messageOf(error)}`)
          }
        }
      }
      if (entry.meta.wasArchived === true) {
        try {
          await ctx.workspaceRegistry.archiveSession(sessionId)
        } catch (error) {
          warnings.push(`恢复归档标记失败：${messageOf(error)}`)
        }
      }
      if (entry.meta.wasPinned === true) {
        try {
          await ctx.workspaceRegistry.pinSession(sessionId)
        } catch (error) {
          warnings.push(`恢复置顶失败：${messageOf(error)}`)
        }
      }
      // attachSession prepends; move the session back before its old neighbour.
      for (const record of Array.isArray(entry.meta.workspaceOrder) ? entry.meta.workspaceOrder : []) {
        const workspace = ctx.workspaceRegistry.list().find((candidate) => candidate.id === record.workspaceId)
        if (workspace === undefined || !workspace.sessionIds.includes(sessionId)) continue
        try {
          await workspace.insertSessionBefore(sessionId, record.beforeSessionId ?? undefined)
        } catch (error) {
          warnings.push('恢复工作区中的位置失败：' + messageOf(error))
        }
      }
      await notifyAdded(sessionId, warnings)

      return { meta: entry.meta, warnings }
    })
  }

  /** Permanently remove one trash entry (default: the newest for the session) and its derived cache. */
  async function purge(sessionId, { entryId, signal } = {}) {
    assertSessionId(sessionId)
    return await withLock(sessionId, async () => {
      const entries = (await listEntries()).filter((entry) => entry.meta.sessionId === sessionId)
      if (entries.length === 0) throw new TrashError(`回收站里没有 ${sessionId} 的条目。`, 'session-trash/not-found')
      const entry = entryId === undefined ? entries[0] : entries.find((candidate) => candidate.entryId === entryId)
      if (entry === undefined) throw new TrashError('回收站里找不到这个条目，可能已被清理。', 'session-trash/not-found')
      if (!isInside(trashRoot, entry.entryDir)) throw new TrashError('回收站条目路径不在回收站里，已取消。', 'session-trash/path-mismatch')
      await rm(entry.entryDir, { recursive: true, force: true })
      await rmdir(path.join(trashRoot, sessionId)).catch(() => {})

      const warnings = []
      // The projection cache is keyed by session id, not by trash entry. Only
      // drop it when this was the session's last trash entry and no real or
      // live session with that id remains; otherwise it may belong to them.
      const remaining = (await listEntries()).filter((item) => item.meta.sessionId === sessionId)
      const live = ctx.agents.get(sessionId) !== undefined || ctx.sessions.get(sessionId) !== undefined
      let stillPersisted = false
      if (!live) {
        try {
          stillPersisted = (await ctx.sessionPersistence.stat(sessionId, { signal })) !== undefined
        } catch {
          stillPersisted = true // unknown: do not risk clearing another lifecycle's cache
        }
      }
      let cacheCleared = false
      if (remaining.length === 0 && !live && !stillPersisted) {
        // The projection cache has no public invalidate API in this DSH release;
        // its KvTable is the durable record the service reads, so delete the key.
        try {
          const cache = ctx.get?.('sessionProjectionCache')
          const table = cache?.table
          if (typeof table?.delete === 'function') {
            await table.delete(sessionId)
            cacheCleared = true
          } else {
            warnings.push('没有找到投影缓存的删除入口，跳过缓存清理。')
          }
        } catch (error) {
          warnings.push('清理投影缓存失败：' + messageOf(error))
        }
      }
      return { meta: entry.meta, entryId: entry.entryId, warnings, cacheCleared }
    })
  }

  function describeEntry(entry) {
    const when = new Date(entry.meta.deletedAt)
    const whenText = Number.isNaN(when.getTime()) ? String(entry.meta.deletedAt) : when.toLocaleString('zh-CN', { hour12: false })
    const title = typeof entry.meta.title === 'string' && entry.meta.title !== '' ? `「${entry.meta.title}」` : '（无标题）'
    return `- ${entry.meta.sessionId} ${title} · 删除于 ${whenText}\n  恢复：/session-trash restore ${entry.meta.sessionId}`
  }

  function parseCommand(rawInput) {
    const text = String(rawInput ?? '').trim()
    if (text === '' || text === 'help') return { verb: 'help' }
    if (text === 'list') return { verb: 'list' }
    const parts = text.split(/\s+/)
    if (parts[0] === 'restore') {
      if (parts.length !== 2) return { verb: 'invalid', message: `restore 需要恰好一个会话 id。\n${USAGE}` }
      return { verb: 'restore', sessionId: parts[1] }
    }
    if (parts[0] === 'purge') {
      if (parts.length !== 2) return { verb: 'invalid', message: `purge 需要恰好一个会话 id。\n${USAGE}` }
      return { verb: 'purge', sessionId: parts[1] }
    }
    if (parts.length === 1) return { verb: 'trash', sessionId: parts[0] }
    return { verb: 'invalid', message: `看不懂这个参数。\n${USAGE}` }
  }

  /** The slash command body: parse one line and return a command result. */
  async function handleCommand({ rawInput, signal }) {
    const request = parseCommand(rawInput)
    try {
      if (request.verb === 'help') return { kind: 'success', text: USAGE }
      if (request.verb === 'invalid') return { kind: 'error', text: request.message }
      if (request.verb === 'list') {
        const entries = await listEntries()
        if (entries.length === 0) return { kind: 'success', text: `回收站是空的。\n位置：${trashRoot}` }
        return { kind: 'success', text: `回收站（${trashRoot}）：\n${entries.map(describeEntry).join('\n')}` }
      }
      if (request.verb === 'restore') {
        const result = await restore(request.sessionId, { signal })
        const lines = [`已恢复会话 ${request.sessionId}。`, `原位置：${result.meta.originalPath}`]
        if (result.warnings.length > 0) lines.push('注意：', ...result.warnings)
        return { kind: 'success', text: lines.join('\n') }
      }
      if (request.verb === 'purge') {
        const result = await purge(request.sessionId)
        const lines = [`已彻底删除会话 ${request.sessionId} 的最新回收站条目。`]
        if (result.warnings.length > 0) lines.push('注意：', ...result.warnings)
        return { kind: 'success', text: lines.join('\n') }
      }
      const result = await trash(request.sessionId, { signal })
      const lines = [
        `已把会话 ${request.sessionId} 移入回收站。`,
        `位置：${result.entryDir}`,
        `恢复：/session-trash restore ${request.sessionId}`,
      ]
      if (result.warnings.length > 0) lines.push('注意：', ...result.warnings)
      return { kind: 'success', text: lines.join('\n') }
    } catch (error) {
      return { kind: 'error', text: `[session-trash] ${messageOf(error)}` }
    }
  }

  return { trashRoot, trash, restore, listEntries, handleCommand, purge }
}

/** Register the slash command and the Client-facing Connection RPC channel. */
export function apply(ctx, config = {}) {
  const trashRoot = path.resolve(config?.trashDir ?? defaultTrashRoot())
  const core = createTrashCore(ctx, { trashRoot })

  ctx.effect(() => ctx.commands.register({
    name: 'session-trash',
    description: '把未打开、未运行的会话移入回收站',
    input: { hint: '<sessionId> | list | restore <sessionId> | purge <sessionId>' },
    handler: (invocation) => core.handleCommand(invocation),
  }), 'session-trash: command')

  // Client half uses this channel for the trash operations. The channel itself
  // requires an authenticated Peer; only the owner may act.
  ctx.effect(() => ctx.connection.rpc.handle('/session-trash', async (endpoint, payload, signal, peer) => {
    const fail = (code, message) => ({ ok: false, error: { code, message, details: {} } })
    if (peer?.principal?.kind !== 'owner') {
      return fail('session-trash/forbidden', '只有本机所有者可以操作回收站。')
    }
    try {
      if (endpoint === 'list') {
        const entries = await core.listEntries()
        return {
          ok: true,
          value: {
            entries: entries.map((entry) => ({
              sessionId: entry.meta.sessionId,
              title: typeof entry.meta.title === 'string' ? entry.meta.title : null,
              deletedAt: typeof entry.meta.deletedAt === 'string' ? entry.meta.deletedAt : null,
              entryId: entry.entryId,
            })),
          },
        }
      }
      if (endpoint !== 'delete' && endpoint !== 'restore' && endpoint !== 'purge') {
        return fail('session-trash/unknown-endpoint', `未知操作：${endpoint}`)
      }
      const sessionId = payload !== null && typeof payload === 'object' ? payload.sessionId : undefined
      if (typeof sessionId !== 'string') return fail('session-trash/bad-request', '请求里缺少 sessionId。')
      const entryId = payload !== null && typeof payload === 'object' ? payload.entryId : undefined
      if (entryId !== undefined && typeof entryId !== 'string') {
        return fail('session-trash/bad-request', 'entryId 必须是字符串。')
      }
      if (endpoint === 'delete') {
        const result = await core.trash(sessionId, { signal })
        return { ok: true, value: { sessionId, entryDir: result.entryDir, warnings: result.warnings } }
      }
      if (endpoint === 'purge') {
        const result = await core.purge(sessionId, { entryId, signal })
        return { ok: true, value: { sessionId, warnings: result.warnings, cacheCleared: result.cacheCleared } }
      }
      const result = await core.restore(sessionId, { signal, entryId })
      return { ok: true, value: { sessionId, warnings: result.warnings } }
    } catch (error) {
      return fail(error instanceof TrashError ? error.code : 'session-trash/failed', messageOf(error))
    }
  }), 'session-trash: rpc')

}
