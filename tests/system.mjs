import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'

async function freePort() {
  const s = createServer().listen(0, '127.0.0.1')
  await once(s, 'listening')
  const { port } = s.address()
  await new Promise((resolve) => s.close(resolve))
  return port
}

const home = mkdtempSync(join(tmpdir(), 'relay-live-'))
const port = await freePort(),
  gatewayPort = await freePort()
const url = 'http://127.0.0.1:' + port
let instance
let state
async function api(action = 'board', args = {}, expected = 200) {
  const res = await fetch(url + '/api', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, rev: state?.rev, job: state?.draft?.job, ...args }),
  })
  const raw = await res.text()
  assert.equal(res.status, expected, raw.slice(0, 200))
  assert.doesNotMatch(raw, /resumeToken|OPENCLAW_GATEWAY_TOKEN|approvalId/)
  const data = JSON.parse(raw)
  if (expected === 200 && data.run) state = data
  return data
}
async function start() {
  instance = spawn(process.execPath, ['scripts/start.mjs'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(port),
      RELAY_GATEWAY_PORT: String(gatewayPort),
      RELAY_HOME: home,
    },
  })
  for (let i = 0; i < 240; i++) {
    if (instance.exitCode != null) throw new Error('Test server exited')
    try {
      if ((await fetch(url)).ok) return await api()
    } catch {}
    await sleep(250)
  }
  throw new Error('Gateway startup timed out')
}
async function stop() {
  if (instance && instance.exitCode === null) {
    const done = once(instance, 'exit')
    instance.kill('SIGTERM')
    await done
    await sleep(1200)
  }
}
try {
  await start()
  assert.equal(state.atRisk, 42)
  assert.equal((await fetch(url + '/.relay/dispatch.json')).status, 404)
  assert.equal((await fetch(url + '/api', { headers: { origin: 'https://example.org' } })).status, 403)
  const invalid = structuredClone(state.run)
  invalid.drivers[0].cap = 0
  assert.match((await api('update', { run: invalid }, 400)).error, /Capacity/)
  await api('plan')
  const open = state.draft.job
  assert.ok(state.draft.feasible)
  assert.ok(existsSync(join(home, 'checkpoint.json')))
  assert.deepEqual(
    state.history.slice(0, 3).map((e) => e.tool),
    ['relay_verify', 'relay_plan', 'relay_inspect'],
  )
  await api('approve', { job: 'mismatch' }, 400)
  await api('dismiss')
  assert.equal(state.atRisk, 42)
  assert.equal(state.approved, null)
  await api('plan')
  assert.notEqual(open, state.draft.job)
  const pending = state.draft.job
  await stop()
  await start()
  assert.equal(pending, state.draft.job)
  await api('approve')
  assert.equal(state.atRisk, 0)
  assert.equal(state.approved.job, pending)
  assert.equal(state.approved.messages.length, 3)
  assert.equal(state.history[0].tool, 'relay_publish')
  await api('approve', { job: pending }, 400)
  await api('reset', { rev: 1 }, 400)
  const cases = (await api('stress')).cases
  assert.equal(cases.length, 3)
  assert.ok(cases.every((c) => c.feasible))
  const run = structuredClone(state.run)
  run.drivers[3].active = false
  await api('update', { run })
  await api('plan')
  assert.equal(state.draft.feasible, false)
  assert.equal(state.draft.backup.cap, 52)
  await api('approve', {}, 400)
  await api('dismiss')
  await api('reset')
  assert.equal(state.atRisk, 42)
  console.log(
    'PASS · real Gateway, checkpoint restart, discard, replay guard, stress and blocked approval',
  )
  if (process.argv.includes('--browser')) {
    const { exercise } = await import('./ui.mjs')
    await exercise(url)
  }
} catch (err) {
  if (existsSync(join(home, 'gateway.log')))
    console.error(
      readFileSync(join(home, 'gateway.log'), 'utf8')
        .split('\n')
        .filter((l) => l.includes('error') || l.includes('failed'))
        .slice(-4)
        .map((l) => l.slice(0, 400)),
    )
  throw err
} finally {
  await stop()
  rmSync(home, { recursive: true, force: true })
}
