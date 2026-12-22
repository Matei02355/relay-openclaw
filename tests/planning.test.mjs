import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { demo } from '../plugin/demo.mjs'
import { getMatrix } from '../plugin/roads.mjs'
import { normalize } from '../plugin/manifest.mjs'
import { dispatcher } from '../plugin/dispatch.mjs'
import { records } from '../plugin/record.mjs'
import { solve, verify, stress, inspect, route } from '../plugin/planner.mjs'

const run = demo(),
  matrix = getMatrix(run)
const plan = verify(run, matrix, solve(run, matrix))
test('A canceled route puts 42 of 168 meals at risk. Only those three stops move.', () => {
  const info = inspect(run, matrix)
  assert.equal(info.total, 168)
  assert.equal(info.atRisk, 42)
  assert.deepEqual(info.risk, [0, 1, 2])
  assert.equal(plan.feasible, true)
  assert.deepEqual(plan.assignments, [[], [0, 3, 4, 5], [6, 8, 7, 2], [9, 10, 11, 1]])
  assert.equal(plan.changes.length, 3)
  assert.equal(plan.slack, 3)
  assert.equal(plan.minutes, 101)
  assert.deepEqual(plan.changes.map((c) => c.id).sort(), [0, 1, 2])
})
test('Geometries match the manifest at both ends. Costs are directed.', () => {
  const pts = [...run.stops, run.kitchen]
  for (const [i, row] of matrix.entries())
    for (const [j, l] of row.entries()) {
      assert.deepEqual(l.path[0], pts[i].xy)
      assert.deepEqual(l.path.at(-1), pts[j].xy)
    }
  assert.notEqual(matrix[12][0].drive, matrix[0][12].drive)
})
test('The independent replay rejects duplicate, out-of-range and missing IDs', () => {
  for (const id of [3, -1, 88, '0']) {
    const bad = structuredClone(plan)
    bad.assignments[1][0] = id
    assert.throws(() => verify(run, matrix, bad), /Duplicate or missing/)
  }
  assert.throws(() => verify(run, matrix, { ...plan, missed: [0] }))
})
test('Verification enforces availability, service time, capacity and shift end', () => {
  for (const violate of [
    (r) => (r.drivers[1].active = false),
    (r) => (r.drivers[1].cap = 55),
    (r) => (r.drivers[1].end = 30),
    (r) => (r.stops[0].due = 7),
  ]) {
    const changed = structuredClone(run)
    violate(changed)
    assert.throws(() => verify(changed, matrix, plan), /violates/)
  }
  const exact = structuredClone(run)
  exact.stops[0].due = 8
  assert.ok(verify(exact, matrix, plan).feasible)
})
test('No plausible driver can fix an unreachable deadline', () => {
  const changed = structuredClone(run)
  changed.stops[0].due = 1
  const p = verify(changed, matrix, solve(changed, matrix))
  assert.equal(p.feasible, false)
  assert.equal(p.backup, null)
  assert.ok(p.missed.includes(0))
})
test('Every single-failure standby recommendation has a complete witness', () => {
  const saved = structuredClone(run)
  saved.drivers.forEach((d, i) => (d.ids = plan.assignments[i]))
  const cases = stress(saved, matrix)
  assert.deepEqual(
    cases.map((c) => [c.out, c.backup.cap, c.backup.end]),
    [
      [3, 52, 24],
      [1, 50, 23],
      [2, 50, 23],
    ],
  )
  for (const c of cases) {
    assert.equal(c.feasible, true)
    assert.equal(inspect({ ...saved, drivers: c.drivers }, matrix).atRisk, 0)
    const backup = c.drivers[c.out]
    assert.equal(c.routes[c.out].minutes, backup.end)
    assert.equal(c.routes[c.out].meals, backup.cap)
    backup.cap--
    assert.ok(solve({ ...saved, drivers: c.drivers }, matrix).missed.length)
    backup.cap++
    backup.end--
    assert.ok(solve({ ...saved, drivers: c.drivers }, matrix).missed.length)
  }
  assert.deepEqual(
    saved.drivers.map((d) => d.ids),
    plan.assignments,
  )
})
test('Input normalization rejects ambiguous manifests and out-of-area points', () => {
  assert.deepEqual(normalize(run), run)
  for (const corrupt of [
    (r) => r.stops.push(...r.stops),
    (r) => r.drivers[2].ids.push(0),
    (r) => (r.stops[3].xy = [5e4, 0]),
    (r) => (r.stops[0].xy = r.kitchen.xy),
    (r) => (r.drivers[1].name = r.drivers[2].name),
    (r) => (r.stops[2].meals = -1),
    (r) => (r.date = '2026-02-31'),
    (r) => (r.drivers[0].cap = 2.1),
  ]) {
    const copy = structuredClone(run)
    corrupt(copy)
    assert.throws(() => normalize(copy))
  }
})
test('A checkpoint is bound to the proposal and revision, with single-use consent', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'relay-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const ops = dispatcher(dir),
    db = records(dir)
  const chain = (fn, details) => fn({ item: { details } })
  const receipt = chain(ops.relay_verify, chain(ops.relay_plan, ops.relay_inspect()))
  assert.equal(ops.relay_board().atRisk, 42)
  assert.throws(() => chain(ops.relay_publish, receipt), /approval/)
  db.write('consent', { rev: 1, job: 'another job', expires: Date.now() + 1000 })
  assert.throws(() => chain(ops.relay_publish, receipt), /approval/)
  db.write('consent', { rev: 1, job: receipt.job, expires: Date.now() - 1 })
  assert.throws(() => chain(ops.relay_publish, receipt), /approval/)
  db.write('consent', { rev: 1, job: receipt.job, expires: Date.now() + 1000 })
  const result = chain(dispatcher(dir).relay_publish, receipt)
  assert.equal(result.drafts, 3)
  assert.equal(db.read('consent'), null)
  assert.throws(() => chain(ops.relay_publish, receipt), /changed/)
  assert.equal(ops.relay_board().atRisk, 0)
  assert.equal(ops.relay_board().approved.messages.length, 3)
  assert.throws(() => ops.relay_edit({ rev: 1, action: 'reset' }), /changed/)
})

// Tiny exhaustive oracle independent of the bit-mask search. Each stop can
// be skipped or inserted into any position on either route.
function oracle(r, m) {
  let optimum = -Infinity
  function visit(i, rows) {
    if (i === r.stops.length) {
      const routes = rows.map((ids, j) => route(r, m, r.drivers[j], ids))
      if (!routes.some((x) => x.issues.length)) optimum = Math.max(optimum, quality(r, m, rows))
      return
    }
    visit(i + 1, rows)
    for (const ids of rows)
      for (let k = 0; k <= ids.length; k++) {
        ids.splice(k, 0, i)
        visit(i + 1, rows)
        ids.splice(k, 1)
      }
  }
  visit(0, [[], []])
  return optimum
}
function quality(r, m, rows) {
  let score = 0
  for (const [j, ids] of rows.entries()) {
    const x = route(r, m, r.drivers[j], ids)
    const moved = ids.filter((id) =>
      r.drivers.some((d, i) => i !== j && d.active && d.ids.includes(id)),
    ).length
    score += x.meals * 1e7 + ids.length * 1e5 - moved * 1e3 - x.minutes
  }
  return score
}
test('Exact search matches brute force on 100 small, varied fleets', () => {
  let seed = 9421
  const rand = (limit) => (seed = (seed * 16807) % 2147483647) % limit
  for (let n = 0; n < 100; n++) {
    const m = Array.from({ length: 5 }, () =>
      Array.from({ length: 5 }, () => ({ drive: 1 + rand(10), meters: 1 })),
    )
    const r = {
      drivers: [
        [0, 2],
        [1, 3],
      ].map((ids) => ({ active: rand(4) !== 0, end: 6 + rand(26), cap: 6 + rand(24), ids })),
      stops: Array.from({ length: 4 }, () => ({ meals: 1 + rand(13), due: 4 + rand(34) })),
    }
    const actual = verify(r, m, solve(r, m))
    assert.equal(quality(r, m, actual.assignments), oracle(r, m), 'fixture ' + n)
  }
})
