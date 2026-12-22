import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const graph = JSON.parse(gunzipSync(readFileSync(new URL('./data/network.json.gz', import.meta.url))))
const { vertices, names } = graph
const links = Array.from({ length: vertices.length }, () => [])
const crossings = new Map()
const distance = ([x, y], [a, b]) => Math.hypot(x - a, y - b)
for (const [speed, oneWay, street, ...ids] of graph.edges) {
  for (let i = 0; i < ids.length; i++) {
    const a = ids[i],
      b = ids[i + 1]
    if (names[street] && speed <= 35) {
      if (!crossings.has(a)) crossings.set(a, new Set())
      crossings.get(a).add(street)
    }
    if (b == null) continue
    const meters = distance(vertices[a], vertices[b])
    const secs = (3.6 * meters) / speed
    links[a].push([b, secs, meters])
    if (!oneWay) links[b].push([a, secs, meters])
  }
}
const intersections = []
const short = (name) =>
  name
    .replace(
      /^(Northwest|Northeast|Southeast|Southwest|North|South|West|East) /,
      (s) =>
        ({
          Northwest: 'NW',
          Northeast: 'NE',
          Southeast: 'SE',
          Southwest: 'SW',
          North: 'N',
          South: 'S',
          West: 'W',
          East: 'E',
        })[s.trim()] + ' ',
    )
    .replace(/ Street$/, ' St')
    .replace(/ Avenue$/, ' Ave')
    .replace(/ Boulevard$/, ' Blvd')
    .replace(/ Road$/, ' Rd')
for (const [v, set] of crossings) {
  if (set.size >= 2 && links[v].length) {
    intersections.push({
      v,
      xy: vertices[v],
      address: [...set]
        .slice(0, 2)
        .map((i) => short(names[i]))
        .join(' & '),
    })
  }
}
crossings.clear()
graph.edges.length = 0
export function snap(xy) {
  if (!Array.isArray(xy) || xy.length !== 2 || !xy.every(Number.isFinite))
    throw new Error('Pick a point on the map.')
  let best = 300,
    place
  for (const p of intersections) {
    const d = distance(p.xy, xy)
    if (d < best) {
      best = d
      place = p
    }
  }
  if (!place) throw new Error('No mapped intersection within 300 m. Choose a nearby street.')
  return place
}

// Fastest paths with directionality. Keep predecessor links only during the search.
function shortest(start, targets) {
  const dist = new Float64Array(vertices.length).fill(Infinity)
  const meters = new Float64Array(vertices.length)
  const parent = new Int32Array(vertices.length).fill(-1)
  dist[start] = 0
  const queue = [[start, 0]]
  const remaining = new Set(targets)
  while (remaining.size && queue.length) {
    const [a, cost] = queue[0],
      last = queue.pop()
    if (queue.length) {
      let i = 0
      while (i * 2 + 1 < queue.length) {
        let j = i * 2 + 1
        if (j + 1 < queue.length && queue[j + 1][1] < queue[j][1]) j++
        if (queue[j][1] >= last[1]) break
        queue[i] = queue[j]
        i = j
      }
      queue[i] = last
    }
    if (cost > dist[a]) continue
    remaining.delete(a)
    for (const [b, seconds, len] of links[a]) {
      const t = cost + seconds
      if (t >= dist[b]) continue
      dist[b] = t
      parent[b] = a
      meters[b] = meters[a] + len
      let i = queue.length
      while (i > 0 && queue[(i - 1) >> 1][1] > t) {
        queue[i] = queue[(i - 1) >> 1]
        i = (i - 1) >> 1
      }
      queue[i] = [b, t]
    }
  }
  return targets.map((b) => {
    if (!Number.isFinite(dist[b]))
      throw new Error('No road connection found. Move the stop to another intersection.')
    const path = []
    for (let i = b; i !== -1; i = parent[i]) path.push(vertices[i])
    return {
      drive: Math.max(1, Math.ceil(dist[b] / 60)),
      meters: Math.round(meters[b]),
      path: path.reverse(),
    }
  })
}
let saved
export function getMatrix(run) {
  const vertices = [...run.stops, run.kitchen].map((p) => p.v)
  const key = vertices.join('.')
  if (key !== saved?.key) saved = { key, matrix: vertices.map((v) => shortest(v, vertices)) }
  return saved.matrix
}
