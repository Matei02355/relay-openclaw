import { createServer } from 'node:net'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

export const root = resolve(import.meta.dirname, '..')
export const state = resolve(process.env.RELAY_HOME || resolve(root, '.relay'))
const port = Number(process.env.RELAY_GATEWAY_PORT || 19642)
const token = randomBytes(32).toString('hex')
const url = 'http://127.0.0.1:' + port
const configPath = resolve(state, 'openclaw.json')
export const pipeline = [
  'openclaw.invoke --tool relay_inspect --action run',
  'openclaw.invoke --tool relay_plan --action run --each',
  'openclaw.invoke --tool relay_verify --action run --each',
  'approve --prompt "Apply these routes and prepare driver handoffs?"',
  'openclaw.invoke --tool relay_publish --action run --each',
].join(' | ')

export async function invoke(tool, args = {}) {
  const res = await fetch(url + '/tools/invoke', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ tool, args }),
    signal: AbortSignal.timeout(35000),
  })
  const data = await res.json()
  if (!data.ok || !res.ok || data.result?.isError)
    throw new Error(
      data.error?.message || data.result?.content?.[0]?.text || 'Gateway error ' + res.status,
    )
  if (data.result.details?.rejected) throw new Error(data.result.details.rejected)
  return data.result.details
}

export async function launch() {
  // Don't send this process's token to an already-running listener.
  const probe = createServer().listen(port, '127.0.0.1')
  try {
    await once(probe, 'listening')
  } catch {
    throw new Error(
      'Port ' + port + ' is busy. Check for an existing Relay process or set RELAY_GATEWAY_PORT.',
    )
  }
  await new Promise((resolve) => probe.close(resolve))
  mkdirSync(state, { recursive: true, mode: 0o700 })
  const config = {
    gateway: {
      mode: 'local',
      port,
      bind: 'loopback',
      auth: { mode: 'token' },
      controlUi: { enabled: false },
    },
    agents: { defaults: { workspace: resolve(state, 'workspace'), skipBootstrap: true } },
    tools: { allow: ['lobster', 'relay'] },
    plugins: {
      allow: ['lobster', 'relay'],
      load: { paths: [resolve(root, 'plugin'), resolve(root, 'node_modules/@openclaw/lobster')] },
      slots: { memory: 'none' },
      entries: { lobster: { enabled: true }, relay: { enabled: true } },
    },
    meta: {
      migrations: { skillWorkshopPlugin: true, modelPolicyAllowlist: true, skillLibraryToolSplit: true },
    },
    discovery: { mdns: { mode: 'off' } },
    update: { checkOnStart: false },
    browser: { enabled: false },
  }
  writeFileSync(configPath, JSON.stringify(config, null, 2), { mode: 0o600 })
  const gateway = spawn(
    process.execPath,
    [resolve(root, 'node_modules/openclaw/openclaw.mjs'), 'gateway', 'run'],
    {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        USERPROFILE: process.env.USERPROFILE,
        HOME: process.env.HOME,
        LANG: process.env.LANG,
        TMPDIR: process.env.TMPDIR,
        OPENCLAW_GATEWAY_TOKEN: token,
        OPENCLAW_STATE_DIR: state,
        OPENCLAW_CONFIG_PATH: configPath,
        OPENCLAW_URL: url,
        OPENCLAW_TOKEN: token,
        LOBSTER_STATE_DIR: resolve(state, 'checkpoints'),
        RELAY_HOME: state,
      },
    },
  )
  const log = createWriteStream(resolve(state, 'gateway.log'), { mode: 0o600 })
  gateway.stdout.pipe(log, { end: false })
  gateway.stderr.pipe(log, { end: false })
  function shutdown() {
    gateway.kill('SIGTERM')
  }
  process.once('exit', shutdown)
  process.once('SIGINT', () => process.exit(0))
  process.once('SIGTERM', () => process.exit(0))
  gateway.on('exit', (code) => {
    console.error('OpenClaw exited. See ' + resolve(state, 'gateway.log'))
    process.exit(code || 1)
  })
  let err
  for (let i = 0; i < 165; i++) {
    try {
      return await invoke('relay_board')
    } catch (e) {
      err = e
    }
    await sleep(350)
  }
  throw err
}
