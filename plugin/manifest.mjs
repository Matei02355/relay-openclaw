import { snap } from './roads.mjs'

const label = (value) => {
  if (typeof value !== 'string' || !value.trim() || value.length > 55 || /[\x00-\x1F]/.test(value))
    throw new Error('Use a name between 1 and 55 characters.')
  return value.trim()
}
const int = (n, a, b, field) => {
  if (!Number.isInteger(n) || n < a || n > b)
    throw new Error(`${field} must be a whole number between ${a} and ${b}.`)
  return n
}
export function normalize(data) {
  if (!data || !Array.isArray(data.stops) || !Array.isArray(data.drivers) || !data.kitchen)
    throw new Error('Open a Relay run JSON file with a kitchen, stops and drivers.')
  int(data.stops.length, 1, 13, 'Stop count')
  int(data.drivers.length, 1, 6, 'Driver count')
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
    !Number.isFinite(Date.parse(data.date)) ||
    new Date(data.date).toISOString().slice(0, 10) !== data.date
  )
    throw new Error('Choose a valid run date.')
  const start = int(data.start, 0, 1439, 'Start time')
  const limit = Math.min(240, 1439 - start)
  const kitchen = { name: label(data.kitchen.name), ...snap(data.kitchen.xy) }
  const stops = data.stops.map((s) => ({
    name: label(s?.name),
    meals: int(s.meals, 1, 250, 'Meals'),
    due: int(s.due, 1, limit, 'Deadline'),
    ...snap(s.xy),
  }))
  const owners = new Set()
  const drivers = data.drivers.map((d) => {
    if (typeof d.active !== 'boolean' || !Array.isArray(d.ids))
      throw new Error('Each driver needs an availability flag and stop list.')
    const ids = d.ids.map((i) => {
      int(i, 0, stops.length - 1, 'Stop number')
      if (owners.has(i)) throw new Error('A stop is on two routes.')
      owners.add(i)
      return i
    })
    return {
      name: label(d.name),
      face: d.face == null ? null : int(d.face, 0, 3, 'Portrait'),
      active: d.active,
      ids,
      cap: int(d.cap, 1, 999, 'Capacity'),
      end: int(d.end, 1, limit, 'Shift length'),
    }
  })
  for (const rows of [drivers, stops]) {
    if (new Set(rows.map((r) => r.name.toLowerCase())).size !== rows.length)
      throw new Error('Use distinct driver and stop names.')
  }
  if (new Set([...stops, kitchen].map((s) => s.v)).size !== stops.length + 1)
    throw new Error('Two locations share the same intersection. Pick another street.')
  return { title: label(data.title), date: data.date, start, kitchen, drivers, stops }
}
export function clock(start, minutes = 0) {
  const t = start + minutes
  return (
    (Math.floor(t / 60) % 12 || 12) + ':' + String(t % 60).padStart(2, '0') + (t >= 720 ? ' PM' : ' AM')
  )
}
export function handoff(run, driver, route) {
  const lines = route.legs.map(({ id, arrive }, i) => {
    const stop = run.stops[id]
    return `${i + 1}. ${clock(run.start, arrive)} · ${stop.name} · ${stop.meals} meals\n${stop.address} · Finish by ${clock(run.start, stop.due)}`
  })
  return [
    `Hi ${driver.name.split(' ')[0]}, please confirm this route for ${run.date}.`,
    `Leave ${run.kitchen.name} (${run.kitchen.address}) at ${clock(run.start)} with ${route.meals} meals.`,
    ...lines,
    `Estimated finish at ${clock(run.start, route.minutes)}. Thanks for covering!`,
  ].join('\n\n')
}
