/**
 * DSH 0.4 workspace compatibility test for the Host core.
 *
 * The fake registry mirrors the version 3 storage shape: a Workspace has a
 * defaultEnvironmentId and environments, but no `path` property. It uses
 * only a temporary directory and never touches a real DSH profile.
 *
 * Run: ELECTRON_RUN_AS_NODE=1 "<DeepSeek Harness.exe>" test/trash-core-v3.test.mjs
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

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-session-trash-v3-test-'))
try {
  const sessionsRoot = path.join(root, 'sessions')
  const projectDir = path.join(sessionsRoot, '--X-DshSpace--')
  const ids = ['session-v3-0001', 'session-v3-0002', 'session-v3-0003']
  const [id1, id2, id3] = ids
  const logs = new Map()
  for (const id of ids) {
    const dir = path.join(projectDir, id)
    await mkdir(dir, { recursive: true })
    const log = path.join(dir, 'session.v4.jsonl.zstd')
    await writeFile(log, `fake-log-${id}`)
    logs.set(id, log)
  }
  const trashRoot = path.join(root, 'session-trash')
  const environmentId = 'env-v3-main'
  const workspaceId = 'w-v3'
  const state = {
    present: new Set(ids),
    agents: new Map(),
    sessions: new Map(),
    archived: new Set([id2]),
    pinned: new Set(),
    members: [...ids],
    events: [],
    resolveCalls: 0,
    failAttach: false,
  }

  // DSH 0.4 Workspace surface: environment id + directories; deliberately no `path` field.
  const workspace = {
    id: workspaceId,
    title: 'DshSpace V3',
    defaultEnvironmentId: environmentId,
    get sessionIds() { return [...state.members] },
    async detachSession(sessionId) {
      state.members = state.members.filter((entry) => entry !== sessionId)
    },
    async attachSession(sessionId) {
      if (state.failAttach) throw new Error('simulated attach failure')
      if (state.members.includes(sessionId)) return
      // 0.4 prepends on attach, like the real Workspace entity.
      state.members = [sessionId, ...state.members]
    },
    async insertSessionBefore(sessionId, beforeSessionId) {
      state.members = state.members.filter((entry) => entry !== sessionId)
      if (beforeSessionId === undefined) {
        state.members.push(sessionId)
        return
      }
      const index = state.members.indexOf(beforeSessionId)
      if (index === -1) throw new Error('anchor missing')
      state.members.splice(index, 0, sessionId)
    },
  }

  const environments = new Map([[
    environmentId,
    {
      id: environmentId,
      resources: [{ kind: 'dir', path: 'X:\\DshSpace' }],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ]])

  const workspaceRegistry = {
    environments: {
      get(id) { return environments.get(id) },
      mainDirectory(id) {
        const environment = environments.get(id)
        if (environment === undefined) throw new Error('unknown environment')
        return environment.resources[0].path
      },
    },
    get archivedSessionIds() { return [...state.archived] },
    get pinnedSessionIds() { return [...state.pinned] },
    get(id) { return id === workspaceId ? workspace : undefined },
    list() { return [workspace] },
    async resolveByPath() {
      state.resolveCalls += 1
      throw new Error('path is not addressable for this test')
    },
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
        location: { kind: 'jsonl', path: logs.get(sessionId) },
      }
    },
  }

  const ctx = {
    agents: { get: (sessionId) => state.agents.get(sessionId) },
    sessions: { get: (sessionId) => state.sessions.get(sessionId) },
    sessionPersistence,
    workspaceRegistry,
    get(name) {
      if (name === 'sessionQuery') return { readTitle: async () => ({ title: 'V3 测试会话' }) }
      if (name === 'sessionController') return { list: async () => ({ items: ids.map((sessionId) => ({ sessionId })) }) }
      return undefined
    },
    emit(name, ...args) { state.events.push([name, ...args]) },
  }

  const core = createTrashCore(ctx, { trashRoot })
  assert.equal(workspace.path, undefined, 'the 0.4 fixture must not expose Workspace.path')
  assert.equal(workspace.defaultEnvironmentId, environmentId)

  // 1. Trash + restore a middle archived session: prefer the recorded workspace id and put it back before its old neighbor.
  const trashed2 = await core.trash(id2)
  state.present.delete(id2)
  assert.deepEqual(trashed2.meta.workspaceOrder, [{ workspaceId, beforeSessionId: id3 }])
  assert.equal(trashed2.meta.wasArchived, true)
  assert.deepEqual(state.members, [id1, id3])
  const restored2 = await core.restore(id2)
  state.present.add(id2)
  assert.deepEqual(restored2.warnings, [])
  assert.deepEqual(state.members, [id1, id2, id3])
  assert.equal(state.archived.has(id2), true)
  assert.equal(await exists(logs.get(id2)), true)
  assert.deepEqual(state.events.at(-1), ['api-session/added', { sessionId: id2 }])
  assert.equal((await core.listEntries()).length, 0)

  // 2. Old metadata without workspaceOrder: fall back to the 0.4 environment directory when resolveByPath is unavailable.
  state.pinned.add(id1)
  const trashed1 = await core.trash(id1)
  state.present.delete(id1)
  assert.equal(state.pinned.has(id1), false)
  const meta1Path = path.join(trashed1.entryDir, 'meta.json')
  const meta1 = JSON.parse(await readFile(meta1Path, 'utf8'))
  delete meta1.workspaceOrder
  await writeFile(meta1Path, JSON.stringify(meta1, null, 2), 'utf8')
  const resolvedBefore = state.resolveCalls
  const restored1 = await core.restore(id1)
  state.present.add(id1)
  assert.ok(state.resolveCalls > resolvedBefore, 'resolveByPath is attempted first when present')
  assert.deepEqual(restored1.warnings, [])
  assert.deepEqual(state.members, [id1, id2, id3])
  assert.equal(state.pinned.has(id1), true)

  // 3. Batch restore of adjacent sessions on v3 keeps the original order and restores pins.
  // The workspace dialog passes sessions in workspace order; the Trash panel lists newest-deleted first.
  const batchTrash = await core.trashMany([id1, id2])
  assert.deepEqual(batchTrash.map((item) => item.ok), [true, true])
  state.present.delete(id2)
  state.present.delete(id1)
  assert.deepEqual(state.members, [id3])
  const batchRestore = await core.restoreMany([id2, id1].map((sessionId) => ({
    sessionId,
    entryId: batchTrash.find((item) => item.sessionId === sessionId).entryId,
  })))
  state.present.add(id2)
  state.present.add(id1)
  assert.deepEqual(batchRestore.map((item) => item.ok), [true, true])
  assert.deepEqual(state.members, [id1, id2, id3])
  assert.equal(state.pinned.has(id1), true)

  // 4. A workspace reattach failure after the file move is a warning, never a thrown half-restored failure.
  state.pinned.add(id3)
  const trashed3 = await core.trash(id3)
  state.present.delete(id3)
  assert.equal(state.pinned.has(id3), false)
  state.failAttach = true
  const restored3 = await core.restore(id3)
  state.failAttach = false
  state.present.add(id3)
  assert.ok(restored3.warnings.some((warning) => warning.includes('重新加入工作区失败')))
  assert.equal(await exists(logs.get(id3)), true, 'the session file is back on disk')
  assert.equal(await exists(trashed3.entryDir), false, 'the trash entry was consumed')
  assert.equal(state.pinned.has(id3), true, 'later flag restoration still runs after an attach warning')
  assert.deepEqual(state.members, [id1, id2], 'simulated attach failure leaves membership unchanged, but restore resolves')

  console.log('ALL V3 (DSH 0.4) COMPAT TESTS PASSED')
} finally {
  await rm(root, { recursive: true, force: true })
}
