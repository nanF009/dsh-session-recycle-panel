/**
 * A small, self-contained test for the phase 2 Host core. It uses a fake
 * context and a temp directory under the OS temp folder; it never touches the
 * real DSH session store.
 *
 * Run: ELECTRON_RUN_AS_NODE=1 "<DeepSeek Harness.exe>" test/trash-core.test.mjs
 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createTrashCore } from '../index.js'

const exists = async (p) => {
  try {
    await stat(p)
    return true
  } catch (error) {
    if (error?.code === 'ENOENT') return false
    throw error
  }
}

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-session-trash-test-'))
try {
  const sessionsRoot = path.join(root, 'sessions')
  const projectDir = path.join(sessionsRoot, '--X-DshSpace--')
  const id = 'session-test-0001'
  const sessionDir = path.join(projectDir, id)
  const logFile = path.join(sessionDir, 'session.v4.jsonl.zstd')
  const trashRoot = path.join(root, 'session-trash')
  await mkdir(sessionDir, { recursive: true })
  await writeFile(logFile, 'fake-log')

  const state = {
    present: new Set([id]),
    agents: new Map(),
    sessions: new Map(),
    archived: new Set([id]),
    pinned: new Set(),
    workspaceSessionIds: ['session-before', id, 'session-after'],
    events: [],
    detached: [],
    attached: [],
  }

  const workspace = {
    id: 'w1',
    title: 'DshSpace',
    path: 'X:\\DshSpace',
    get sessionIds() { return state.workspaceSessionIds },
    async detachSession(sessionId) {
      state.workspaceSessionIds = state.workspaceSessionIds.filter((entry) => entry !== sessionId)
      state.detached.push(sessionId)
    },
    async attachSession(sessionId) {
      state.workspaceSessionIds = [...new Set([...state.workspaceSessionIds, sessionId])]
      state.attached.push(sessionId)
    },
    async insertSessionBefore(sessionId, beforeSessionId) {
      state.workspaceSessionIds = state.workspaceSessionIds.filter((entry) => entry !== sessionId)
      if (beforeSessionId === undefined) {
        state.workspaceSessionIds.push(sessionId)
        return
      }
      const index = state.workspaceSessionIds.indexOf(beforeSessionId)
      if (index === -1) throw new Error('anchor missing')
      state.workspaceSessionIds.splice(index, 0, sessionId)
    },
  }

  const workspaceRegistry = {
    get archivedSessionIds() { return [...state.archived] },
    get pinnedSessionIds() { return [...state.pinned] },
    list() { return [workspace] },
    async unarchiveSession(sessionId) { state.archived.delete(sessionId) },
    async unpinSession(sessionId) { state.pinned.delete(sessionId) },
    async archiveSession(sessionId) { state.archived.add(sessionId) },
    async pinSession(sessionId) { state.pinned.add(sessionId) },
  }

  const sessionPersistence = {
    async stat(sessionId) {
      if (!state.present.has(sessionId)) return undefined
      return {
        header: { id: sessionId, cwd: 'X:\\DshSpace' },
        location: { kind: 'jsonl', path: logFile },
      }
    },
  }

  const ctx = {
    agents: { get: (sessionId) => state.agents.get(sessionId) },
    sessions: { get: (sessionId) => state.sessions.get(sessionId) },
    sessionPersistence,
    workspaceRegistry,
    get(name) {
      if (name === 'sessionQuery') return { readTitle: async () => ({ title: '测试会话' }) }
      if (name === 'sessionController') return { list: async () => ({ items: [{ sessionId: id }] }) }
      return undefined
    },
    emit(name, ...args) { state.events.push([name, ...args]) },
  }

  const core = createTrashCore(ctx, { trashRoot })

  // 1. Invalid ids are refused before any path is built.
  await assert.rejects(core.trash('../etc'), /会话 id 不合法/)

  // 2. Trash the cold session.
  const result = await core.trash(id)
  state.present.delete(id) // simulate persistence no longer seeing it
  assert.equal(state.present.has(id), false)
  assert.equal(await exists(sessionDir), false)
  assert.equal(await exists(path.join(result.entryDir, 'meta.json')), true)
  const meta = JSON.parse(await readFile(path.join(result.entryDir, 'meta.json'), 'utf8'))
  assert.equal(meta.sessionId, id)
  assert.equal(meta.title, '测试会话')
  assert.equal(meta.originalPath, sessionDir)
  assert.equal(meta.wasArchived, true)
  assert.equal(state.workspaceSessionIds.includes(id), false)
  assert.deepEqual(meta.workspaceOrder, [{ workspaceId: 'w1', beforeSessionId: 'session-after' }])
  assert.equal(state.archived.has(id), false)
  assert.deepEqual(state.events[0], ['api-session/removed', id])

  // 3. A second trash is refused: the session is no longer persisted.
  await assert.rejects(core.trash(id), /找不到会话/)

  // 4. listEntries sees the entry, and the command can describe it.
  const entries = await core.listEntries()
  assert.equal(entries.length, 1)
  assert.equal(entries[0].meta.sessionId, id)
  const listed = await core.handleCommand({ rawInput: 'list' })
  assert.equal(listed.kind, 'success')
  assert.match(listed.text, /测试会话/)
  assert.equal((await core.handleCommand({ rawInput: 'nonsense two words' })).kind, 'error')

  // 5. Restore through the command grammar.
  const restored = await core.handleCommand({ rawInput: `restore ${id}` })
  assert.equal(restored.kind, 'success')
  state.present.add(id)
  assert.equal(await exists(logFile), true)
  assert.equal(await readFile(logFile, 'utf8'), 'fake-log')
  assert.equal(state.workspaceSessionIds.includes(id), true)
  assert.deepEqual(state.workspaceSessionIds, ['session-before', id, 'session-after'])
  assert.equal(state.attached.includes(id), true)
  assert.equal(state.archived.has(id), true)
  assert.deepEqual(state.events.at(-1), ['api-session/added', { sessionId: id }])
  assert.equal((await core.listEntries()).length, 0)
  assert.equal(await exists(trashRoot), true) // the empty root may stay

  // 6. Live sessions are refused.
  state.agents.set('session-live', {})
  await assert.rejects(core.trash('session-live'), /已打开或正在运行/)
  state.agents.delete('session-live')
  state.sessions.set('session-live', {})
  await assert.rejects(core.trash('session-live'), /已打开或正在运行/)
  state.sessions.delete('session-live')

  // 7. Workspace candidates expose titles and the same cold-session gate as trash().
  const id2 = 'session-test-0002'
  const id3 = 'session-test-0003'
  const session2Dir = path.join(projectDir, id2)
  const session3Dir = path.join(projectDir, id3)
  const log2 = path.join(session2Dir, 'session.v4.jsonl.zstd')
  const log3 = path.join(session3Dir, 'session.v4.jsonl.zstd')
  await mkdir(session2Dir, { recursive: true })
  await mkdir(session3Dir, { recursive: true })
  await writeFile(log2, 'fake-log-2')
  await writeFile(log3, 'fake-log-3')
  state.present.add(id2)
  state.present.add(id3)
  state.workspaceSessionIds = [id, id2, id3]
  sessionPersistence.stat = async (sessionId) => {
    if (!state.present.has(sessionId)) return undefined
    const paths = new Map([[id, logFile], [id2, log2], [id3, log3]])
    const logPath = paths.get(sessionId)
    if (logPath === undefined) return undefined
    return {
      header: { id: sessionId, cwd: 'X:\\DshSpace' },
      location: { kind: 'jsonl', path: logPath },
    }
  }
  const candidates = await core.workspaceCandidates('w1')
  assert.deepEqual(candidates.sessions.map((session) => session.sessionId), [id, id2, id3])
  assert.equal(candidates.sessions[0].eligible, true)
  assert.equal(candidates.sessions[0].title, '测试会话')
  assert.equal(candidates.sessions[0].archived, true)
  await assert.rejects(core.workspaceCandidates('missing'), /找不到这个工作区/)
  state.agents.set(id2, {})
  const gated = await core.workspaceCandidates('w1')
  assert.equal(gated.sessions.find((session) => session.sessionId === id2).eligible, false)
  assert.equal(gated.sessions.find((session) => session.sessionId === id2).reason, 'loaded')
  // Default (slash-command / non-UI) behavior stays conservative: an unknown live holder is not evicted.
  assert.equal((await core.workspaceCandidates('w1', { releaseIdle: true })).sessions.find((session) => session.sessionId === id2).eligible, false)

  // 8. Batch trash returns per-item outcomes and keeps going after a live-session refusal.
  const firstBatch = await core.trashMany([id, id2, id3, id])
  assert.equal(firstBatch.length, 3)
  assert.deepEqual(firstBatch.map((item) => item.ok), [true, false, true])
  assert.equal(firstBatch[1].error.code, 'session-trash/session-live')
  assert.match(firstBatch[0].entryId, /^session-test-0001\//)
  state.present.delete(id)
  state.present.delete(id3)
  assert.deepEqual(state.workspaceSessionIds, [id2])
  state.agents.delete(id2)

  // 9. Batch restore puts both sessions back in their original workspace positions.
  const entryById = new Map(firstBatch.filter((item) => item.ok).map((item) => [item.sessionId, item.entryId]))
  const restoredBatch = await core.restoreMany([
    { sessionId: id, entryId: entryById.get(id) },
    { sessionId: id3, entryId: entryById.get(id3) },
  ])
  assert.deepEqual(restoredBatch.map((item) => item.ok), [true, true])
  state.present.add(id)
  state.present.add(id3)
  assert.deepEqual(state.workspaceSessionIds, [id, id2, id3])
  assert.equal((await core.listEntries()).length, 0)

  // 10. When two adjacent sessions are both deleted, the anchor is restored first.
  const secondBatch = await core.trashMany([id, id2])
  assert.deepEqual(secondBatch.map((item) => item.ok), [true, true])
  state.present.delete(id)
  state.present.delete(id2)
  assert.deepEqual(state.workspaceSessionIds, [id3])
  const restoredSecond = await core.restoreMany([
    { sessionId: id, entryId: secondBatch[0].entryId },
    { sessionId: id2, entryId: secondBatch[1].entryId },
  ])
  assert.deepEqual(restoredSecond.map((item) => item.ok), [true, true])
  state.present.add(id)
  state.present.add(id2)
  assert.deepEqual(state.workspaceSessionIds, [id, id2, id3])

  // 11. Batch purge removes the selected entries and reports a missing entry without aborting the batch.
  const thirdBatch = await core.trashMany([id2, id3])
  assert.deepEqual(thirdBatch.map((item) => item.ok), [true, true])
  state.present.delete(id2)
  state.present.delete(id3)
  const purgeInputs = thirdBatch.map((item) => ({ sessionId: item.sessionId, entryId: item.entryId }))
  const purgeResults = await core.purgeMany([...purgeInputs, { sessionId: id2, entryId: 'session-test-0002/missing' }])
  assert.deepEqual(purgeResults.map((item) => item.ok), [true, true, false])
  assert.match(purgeResults[2].error.message, /回收站里没有|找不到/)
  assert.equal((await core.listEntries()).length, 0)

  console.log('ALL PHASE 2 + BATCH CORE TESTS PASSED')
} finally {
  await rm(root, { recursive: true, force: true })
}
