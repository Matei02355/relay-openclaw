// Inputs are integers. Minute zero means leaving the kitchen. Every deadline
// includes unloading, and shifts end at the last delivery (open routes).
export const SERVICE = 3
const sum = (xs, fn) => xs.reduce((s, x) => s + fn(x), 0)
const bitIndex = (x) => 31 - Math.clz32(x)
export const countMeals = (run, ids) => sum(ids, (i) => run.stops[i].meals)

export function route(run, matrix, driver, ids, geometry = false) {
  let prev = run.stops.length,
    time = 0,
    meters = 0
  const legs = ids.map((id) => {
    const leg = matrix[prev][id]
    prev = id
    const arrive = time + leg.drive
    time = arrive + SERVICE
    meters += leg.meters
    return {
      id,
      arrive,
      finish: time,
      late: time > run.stops[id].due,
      ...(geometry ? { path: leg.path } : {}),
    }
  })
  const meals = countMeals(run, ids)
  const issues = []
  if (ids.length && !driver.active) issues.push('Unavailable')
  if (meals > driver.cap) issues.push('Over capacity')
  if (time > driver.end) issues.push('Over shift')
  if (legs.some((l) => l.late)) issues.push('Late delivery')
  return { ids, meals, legs, minutes: time, meters, issues }
}

export function inspect(run, matrix, geometry = false) {
  const routes = run.drivers.map((d) => route(run, matrix, d, d.ids, geometry))
  const unassigned = run.stops.flatMap((_, i) => (routes.some((r) => r.ids.includes(i)) ? [] : [i]))
  const risk = [...unassigned, ...routes.flatMap((r) => (r.issues.length ? r.ids : []))]
  return {
    routes,
    unassigned,
    risk,
    atRisk: countMeals(run, risk),
    total: sum(run.stops, (s) => s.meals),
  }
}

// For each (set, last stop) keep the earliest feasible finish. A later arrival
// can never improve a remaining deadline since no stop has an opening time.
function tours(run, matrix) {
  const n = run.stops.length,
    size = 1 << n
  const best = new Float64Array(size * n).fill(Infinity)
  const prev = new Int8Array(size * n).fill(-1)
  const load = new Int32Array(size),
    count = new Uint8Array(size)
  const finish = new Float64Array(size).fill(Infinity),
    tail = new Int8Array(size)
  let checked = 0
  finish[0] = 0
  for (let mask = 1; mask < size; mask++) {
    const low = mask & -mask
    load[mask] = load[mask ^ low] + run.stops[bitIndex(low)].meals
    count[mask] = count[mask ^ low] + 1
    for (let b = mask; b; b &= b - 1) {
      const j = bitIndex(b & -b),
        before = mask ^ (1 << j),
        slot = mask * n + j
      const due = run.stops[j].due
      if (!before) {
        const t = matrix[n][j].drive + SERVICE
        checked++
        if (t <= due) best[slot] = t
      } else {
        for (let p = before; p; p &= p - 1) {
          const k = bitIndex(p & -p)
          const t = best[before * n + k] + matrix[k][j].drive + SERVICE
          if (!Number.isFinite(t)) continue
          checked++
          if (t <= due && t < best[slot]) {
            best[slot] = t
            prev[slot] = k
          }
        }
      }
      if (best[slot] < finish[mask]) {
        finish[mask] = best[slot]
        tail[mask] = j
      }
    }
  }
  function order(mask) {
    const ids = []
    for (let j = tail[mask]; mask;) {
      ids.push(j)
      const k = prev[mask * n + j]
      mask ^= 1 << j
      j = k
    }
    return ids.reverse()
  }
  return { load, count, finish, order, checked }
}

// Exact partition across the available fleet. Score a previously covered
// stop changing hands above all possible drive-time improvements combined.
export function solve(run, matrix) {
  const { load, count, finish, order, checked } = tours(run, matrix)
  const all = load.length - 1
  const asMask = (d) => d.ids.reduce((m, i) => m | (1 << i), 0)
  const protectedMask = run.drivers.reduce((m, d) => (d.active ? m | asMask(d) : m), 0)
  const churnCost = 1 + sum(run.drivers, (d) => d.end)
  const layers = []
  let costs = new Float64Array(all + 1).fill(Infinity),
    combinations = 0
  costs[0] = 0
  for (const driver of run.drivers) {
    const choices = new Int16Array(all + 1)
    layers.push(choices)
    if (!driver.active) continue
    const next = costs.slice()
    const others = protectedMask & ~asMask(driver)
    const valid = new Float64Array(all + 1).fill(Infinity)
    for (let subset = 1; subset <= all; subset++) {
      if (load[subset] <= driver.cap && finish[subset] <= driver.end) {
        valid[subset] = count[subset & others] * churnCost + finish[subset]
      }
    }
    for (let mask = 0; mask <= all; mask++) {
      if (!Number.isFinite(costs[mask])) continue
      const rest = all ^ mask
      for (let sub = rest; sub; sub = (sub - 1) & rest) {
        if (!Number.isFinite(valid[sub])) continue
        combinations++
        const cost = costs[mask] + valid[sub]
        if (cost < next[mask | sub]) {
          next[mask | sub] = cost
          choices[mask | sub] = sub
        }
      }
    }
    costs = next
  }
  let best = 0,
    backup = null
  for (let m = 0; m <= all; m++) {
    if (!Number.isFinite(costs[m])) continue
    if (
      load[m] > load[best] ||
      (load[m] === load[best] &&
        (count[m] > count[best] || (count[m] === count[best] && costs[m] < costs[best])))
    )
      best = m
    const gap = all ^ m
    if (
      gap &&
      finish[gap] <= 240 &&
      load[gap] <= 999 &&
      (!backup || load[gap] < backup.cap || (load[gap] === backup.cap && finish[gap] < backup.end))
    ) {
      backup = { cap: load[gap], end: finish[gap], ids: order(gap) }
    }
  }
  const missed = run.stops.flatMap((_, i) => (best & (1 << i) ? [] : [i]))
  const assignments = Array.from({ length: run.drivers.length })
  for (let d = layers.length - 1; d >= 0; d--) {
    const sub = layers[d][best]
    assignments[d] = order(sub)
    best ^= sub
  }
  return { assignments, missed, backup: missed.length ? backup : null, checked, combinations }
}

// Never trust the optimizer's score, ETA or success flag. Replay each route
// against the current source records and explicitly account for every stop.
export function verify(run, matrix, proposal) {
  const { assignments, missed } = proposal
  if (
    !Array.isArray(assignments) ||
    assignments.length !== run.drivers.length ||
    !assignments.every(Array.isArray) ||
    !Array.isArray(missed)
  )
    throw new Error('Invalid plan shape.')
  const covered = [...assignments.flat(), ...missed]
  if (
    covered.length !== run.stops.length ||
    new Set(covered).size !== covered.length ||
    covered.some((id) => !Number.isInteger(id) || id < 0 || id >= run.stops.length)
  )
    throw new Error('Duplicate or missing stop.')
  const routes = assignments.map((ids, i) => route(run, matrix, run.drivers[i], ids))
  if (routes.some((r) => r.issues.length)) throw new Error('A route violates a constraint.')
  const changes = []
  const affected = []
  routes.forEach((r, d) => {
    if (r.ids.join(',') !== run.drivers[d].ids.join(',')) affected.push(d)
    for (const leg of r.legs) {
      const from = run.drivers.findIndex((driver) => driver.ids.includes(leg.id))
      if (from !== d) changes.push({ from, to: d, ...leg })
    }
  })
  const spare = Math.min(...routes.flatMap((r) => r.legs.map((l) => run.stops[l.id].due - l.finish)))
  return {
    ...proposal,
    feasible: missed.length === 0,
    missedMeals: countMeals(run, missed),
    affected,
    changes,
    minutes: sum(routes, (r) => r.minutes),
    slack: Number.isFinite(spare) ? spare : null,
  }
}

// Simulate one more cancellation at a time without updating assignments.
// For a failed case, solve again with the smallest possible standby load,
// tie-breaking by shortest standby shift. Verify the complete witness route.
export function stress(run, matrix) {
  const cases = []
  for (const [i, d] of run.drivers.entries()) {
    if (!d.active) continue
    const test = structuredClone(run)
    test.drivers[i].active = false
    const initial = verify(test, matrix, solve(test, matrix))
    let final = initial
    if (initial.backup) {
      const { cap, end } = initial.backup
      test.drivers[i] = { name: 'Backup', face: null, cap, end, ids: [], active: true }
      final = verify(test, matrix, solve(test, matrix))
      if (!final.feasible) throw new Error('Backup route could not be reproduced.')
    }
    test.drivers.forEach((v, j) => (v.ids = final.assignments[j]))
    cases.push({
      out: i,
      backup: initial.backup,
      missedMeals: initial.missedMeals,
      feasible: final.feasible,
      drivers: test.drivers,
      routes: test.drivers.map((v) => route(test, matrix, v, v.ids, true)),
      unassigned: final.missed,
    })
  }
  return cases.sort((a, b) => b.missedMeals - a.missedMeals)
}
