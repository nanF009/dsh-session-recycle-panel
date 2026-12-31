/**
 * Residency compatibility test for DSH Web sessions.
 *
 * DSH keeps visited sessions' idle Agents in memory. The UI opts into safely
 * releasing an idle resident Agent before trashing it, while running agents,
 * the currently displayed session, and unknown holders remain protected.
 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, stat, writeFile } from 'node:fs/promises'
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

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-session-trash-idle-test-'))
try {
  const sessionsRoot = path.join(root, 'sessions')
  const projectDir = path.join(sessionsRoot, '--X-DshSpace--')
  const id = 'session-idle-0001'
  const coldId = 'session-idle-cold'
  const sessionDir = path.join(projectDir, id)
  const coldDir = path.join(projectDir, coldId)
  const logFile = path.join(sessionDir, 'session.v4.jsonl.zstd')
  const coldLog = path.join(coldDir, 'session.v4.jsonl.zstd')
  const trashRoot = path.join(root, 'session-trash')
  await mkdir(sessionDir, { recursive: true })
  await mkdir(coldDir, { recursive: true })
  await writeFile(logFile, 'fake-log')
  await writeFile(coldLog, 'fake-log-cold')

  const state = {
    present: new Set([id, coldId]),
    agents: new Map(),
    sessions: new Map(),
    loopFiber: { uid: 1, _disposables: new Set() },
    effectLabel: Symbol('cordis.effect'),
    members: [id, coldId],
    events: [],
    disposed: [],
  }
  const workspace = {
    id: 'w-idle',
    title: 'IdleTest',
    defaultEnvironmentId: 'env-idle',
    get sessionIds() { return [...state.members] },
    async detachSession(sessionId) {
      state.members = state.members.filter((entry) => entry !== sessionId)
      const row = state.sessions.get(sessionId)
      if (row !== undefined) state.sessions.delete(sessionId)
    },
    async attachSession(sessionId) {
      if (!state.members.includes(sessionId)) state.members = [sessionId, ...state.members]
    },
    async insertSessionBefore(sessionId, beforeSessionId) {
      state.members = state.members.filter((entry) => entry !== sessionId)
      if (beforeSessionId === undefined) state.members.push(sessionId)
      else state.members.splice(state.members.indexOf(beforeSessionId), 0, sessionId)
    },
  }
  const workspaceRegistry = {
    environments: {
      get(environmentId) { return environmentId === 'env-idle' ? { resources: [{ kind: 'dir', path: 'X:\\DshSpace' }] } : undefined },
      mainDirectory() { return 'X:\\DshSpace' },
    },
    get archivedSessionIds() { return [] },
    get pinnedSessionIds() { return [] },
    get(id) { return id === 'w-idle' ? workspace : undefined },
    list() { return [workspace] },
    async resolveByPath() { return workspace },
    async unarchiveSession() {},
    async unpinSession() {},
    async archiveSession() {},
    async pinSession() {},
  }
  const sessionPersistence = {
    async stat(sessionId) {
      if (!state.present.has(sessionId)) return undefined
      const log = sessionId === id ? logFile : coldLog
      return { header: { id: sessionId, cwd: 'X:\\DshSpace' }, location: { kind: 'jsonl', path: log } }
    },
  }
  const ctx = {
    agents: { get: (sessionId) => state.agents.get(sessionId) },
    sessions: { get: (sessionId) => state.sessions.get(sessionId) },
    sessionPersistence,
    workspaceRegistry,
    get(name) {
      if (name === 'sessionQuery') return { readTitle: async () => ({ title: '空闲驻留测试' }) }
      if (name === 'sessionController') return { list: async () => ({ items: [{ sessionId: id }, { sessionId: coldId }] }) }
      if (name === 'agentLoop') return { runtime: { ctx: { fiber: state.loopFiber } } }
      return undefined
    },
    emit(name, ...args) { state.events.push([name, ...args]) },
  }
  const core = createTrashCore(ctx, { trashRoot })

  function installIdleAgent(sessionId, options = {}) {
    state.agents.delete(sessionId)
    state.sessions.delete(sessionId)
    for (const disposer of [...state.loopFiber._disposables]) {
      if (disposer[state.effectLabel]?.label === `agentLoop.scope(${sessionId})`) state.loopFiber._disposables.delete(disposer)
    }
    const agent = {
      id: sessionId,
      status: 'idle',
      whenIdleCalls: 0,
      async whenIdle() { this.whenIdleCalls += 1 },
    }
    if (options.releaseEffect !== false) {
      const release = async () => {
        if (options.failDispose === true) throw new Error('simulated dispose failure')
        state.loopFiber._disposables.delete(release)
        state.sessions.delete(sessionId)
        state.agents.delete(sessionId)
        state.disposed.push(sessionId)
      }
      release[state.effectLabel] = { label: `agentLoop.scope(${sessionId})` }
      state.loopFiber._disposables.add(release)
    }
    state.agents.set(sessionId, agent)
    state.sessions.set(sessionId, { id: sessionId })
    return agent
  }

  // 1. Candidate gating: default conservative; UI opt-in exposes an idle resident as releasable.
  assert.equal((await core.workspaceCandidates('w-idle')).sessions.find((s) => s.sessionId === id).eligible, true)
  const idleAgent = installIdleAgent(id)
  const conservative = await core.workspaceCandidates('w-idle')
  assert.equal(conservative.sessions.find((s) => s.sessionId === id).eligible, false)
  assert.equal(conservative.sessions.find((s) => s.sessionId === id).reason, 'loaded')
  const releasable = await core.workspaceCandidates('w-idle', { releaseIdle: true })
  assert.equal(releasable.sessions.find((s) => s.sessionId === id).eligible, true)
  assert.equal(releasable.sessions.find((s) => s.sessionId === id).resident, true)
  const openProtected = await core.workspaceCandidates('w-idle', { releaseIdle: true, protectedSessionIds: [id] })
  assert.equal(openProtected.sessions.find((s) => s.sessionId === id).eligible, false)
  assert.equal(openProtected.sessions.find((s) => s.sessionId === id).reason, 'open')
  idleAgent.status = 'running'
  assert.equal((await core.workspaceCandidates('w-idle', { releaseIdle: true })).sessions.find((s) => s.sessionId === id).reason, 'running')
  idleAgent.status = 'idle'

  // 2. Protected/current session and running agents are refused before releasing or touching disk.
  await assert.rejects(core.trash(id, { releaseIdle: true, protectedSessionIds: [id] }), (error) => error.code === 'session-trash/session-open')
  idleAgent.status = 'running'
  await assert.rejects(core.trash(id, { releaseIdle: true }), (error) => error.code === 'session-trash/session-running')
  idleAgent.status = 'idle'
  assert.equal(state.disposed.length, 0)
  assert.equal(await exists(sessionDir), true)

  // 3. A live session without an Agent or without the exact AgentLoop teardown effect stays refused.
  const originalAgent = state.agents.get(id)
  state.agents.delete(id)
  await assert.rejects(core.trash(id, { releaseIdle: true }), (error) => error.code === 'session-trash/session-loaded')
  assert.equal(await exists(sessionDir), true)
  state.agents.set(id, originalAgent)
  const noReleaseEffect = installIdleAgent(id, { releaseEffect: false })
  const noEffectCandidate = await core.workspaceCandidates('w-idle', { releaseIdle: true })
  assert.equal(noEffectCandidate.sessions.find((s) => s.sessionId === id).reason, 'loaded')
  await assert.rejects(core.trash(id, { releaseIdle: true }), (error) => error.code === 'session-trash/session-loaded')
  assert.equal(await exists(sessionDir), true)
  assert.equal(state.agents.get(id), noReleaseEffect)

  // 4. A dispose failure leaves the directory and registries untouched and reports release-failed.
  const failing = installIdleAgent(id, { failDispose: true })
  await assert.rejects(core.trash(id, { releaseIdle: true }), (error) => error.code === 'session-trash/release-failed')
  assert.equal(await exists(sessionDir), true)
  assert.equal(state.members.includes(id), true)
  assert.equal(state.agents.get(id), failing)

  // 5. Successful idle release: wait for idle, dispose the resident Agent, then move the directory.
  const successful = installIdleAgent(id)
  const trashed = await core.trash(id, { releaseIdle: true })
  assert.equal(successful.whenIdleCalls, 1)
  assert.deepEqual(state.disposed, [id])
  assert.equal(state.agents.has(id), false)
  assert.equal(state.sessions.has(id), false)
  assert.equal(await exists(sessionDir), false)
  assert.equal(await exists(path.join(trashed.entryDir, 'meta.json')), true)
  assert.equal(state.members.includes(id), false)
  state.present.delete(id)
  assert.equal((await core.listEntries()).length, 1)

  // 6. The released resident can still be restored and reattached.
  const restored = await core.restore(id)
  state.present.add(id)
  assert.deepEqual(restored.warnings, [])
  assert.equal(await exists(logFile), true)
  assert.equal(state.members.includes(id), true)

  // 7. Cold sessions continue to work through the default path without touching any Agent hooks.
  const coldTrash = await core.trash(coldId)
  assert.equal(await exists(coldDir), false)
  assert.equal(await exists(path.join(coldTrash.entryDir, 'meta.json')), true)
  assert.equal(state.disposed.length, 1)

  console.log('ALL IDLE RESIDENT RELEASE TESTS PASSED')
} finally {
  await rm(root, { recursive: true, force: true })
}
