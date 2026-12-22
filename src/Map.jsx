import React, { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react'
import {
  Plus,
  Minus,
  LocateFixed,
  Layers,
  MapPin,
  Search,
  Play,
  Pause,
  X,
  Utensils,
  Check,
  ChevronDown,
  Expand,
  Shrink,
  RotateCcw,
  AlertTriangle,
  Route,
} from 'lucide-react'
import { Avatar, colors, clock, first, one, IconButton } from './shared'
import { loadMap, paint } from './cartography'

const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const interpolate = (a, b, p) => a.map((x, i) => x + p * (b[i] - x))
function progress(path, portion) {
  const lengths = path.map((pt, i) => (i ? dist(pt, path[i - 1]) : 0))
  let remain = lengths.reduce((x, y) => x + y, 0) * portion
  for (let i = 1; i < path.length; i++) {
    if (lengths[i] > 0 && remain < lengths[i])
      return interpolate(path[i - 1], path[i], remain / lengths[i])
    remain -= lengths[i]
  }
  return path.at(-1)
}
function smooth(path) {
  if (path.length < 3) return 'M' + path.join(' L')
  let d = 'M' + path[0]
  for (let i = 1; i < path.length - 1; i++) {
    const [a, b, c] = path.slice(i - 1, i + 2)
    const w = Math.min(dist(a, b) / 2, dist(b, c) / 2, 7)
    if (w < 0.01) continue
    d += ' L' + interpolate(b, a, w / dist(a, b)) + ' Q' + b + ' ' + interpolate(b, c, w / dist(b, c))
  }
  return d + ' L' + path.at(-1)
}
function chevrons(path) {
  const pieces = []
  const length = path.reduce((n, pt, i) => n + (i ? dist(pt, path[i - 1]) : 0), 0)
  const count = Math.floor(length / 115)
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1)
    const a = progress(path, t - 6 / length),
      b = progress(path, t + 6 / length)
    if (dist(a, b) < 11) continue
    const xy = progress(path, t)
    const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
    pieces.push(
      <path
        key={i}
        d="M-2.5 -3 1 0 -2.5 3"
        stroke="white"
        fill="none"
        strokeWidth="2"
        transform={`translate(${xy}) rotate(${angle})`}
      />,
    )
  }
  return pieces
}
function pointOnRoute(route, t) {
  let prev = 0
  for (const leg of route.legs) {
    if (t <= leg.finish) return progress(leg.path, Math.min(1, (t - prev) / (leg.arrive - prev)))
    prev = leg.finish
  }
  return null
}
function computeView({ w, h }, run, pan) {
  const points = [...run.stops, run.kitchen].map((s) => s.xy)
  const min = [0, 1].map((i) => Math.min(...points.map((p) => p[i])))
  const max = [0, 1].map((i) => Math.max(...points.map((p) => p[i])))
  const s0 = Math.max(
    0.025,
    Math.min(
      0.22,
      (w - (w < 570 ? 90 : 194)) / Math.max(max[0] - min[0], 1),
      (h - 285) / Math.max(max[1] - min[1], 1),
    ),
  )
  const center = interpolate(min, max, 0.5)
  const zoom = pan.zoom
  const s = s0 * zoom
  return {
    x: w / 2 - s * (center[0] + pan.dx),
    y: h / 2 - 23 - s * (center[1] + pan.dy),
    s,
    w,
    h,
    zoom,
    center,
  }
}
const initial = { zoom: 1, dx: 0, dy: 0 }
const geometry = (v, pt) => [v.x + pt[0] * v.s, v.y + pt[1] * v.s]

export default function DispatchMap({
  board,
  routes,
  focus,
  onDriver,
  onStop,
  onKitchen,
  isProposed,
  compare,
  full,
  setFull,
  edit,
  picking,
  onPick,
  simulation,
}) {
  const { run, draft } = board
  const host = useRef(),
    canvas = useRef(),
    search = useRef(),
    drag = useRef(null)
  const [map, setMap] = useState(null),
    [bounds, setBounds] = useState({ w: 1000, h: 750 })
  const [pan, setPan] = useState(initial)
  const [popup, pop] = useState(null),
    [query, querySet] = useState('')
  const [opts, setOpts] = useState({ labels: true, names: true, lines: true })
  const [time, tick] = useState(0),
    [playing, play] = useState(false),
    [speed, setSpeed] = useState(1)
  const [hover, hoverSet] = useState(null)
  const [failed, fail] = useState(false)
  const view = useMemo(() => computeView(bounds, run, pan), [bounds, run, pan])
  const latest = useRef(view)
  latest.current = view
  const xy = (pt) => geometry(view, pt)
  const at = (pt, other = {}) => {
    const [left, top] = xy(pt)
    return { left, top, ...other }
  }
  const end = Math.max(15, Math.ceil(Math.max(...routes.map((r) => r.minutes)) / 5) * 5)
  const reset = () => {
    tick(0)
    play(false)
  }
  useEffect(() => {
    loadMap()
      .then(setMap)
      .catch(() => fail(true))
    const ro = new ResizeObserver(([e]) =>
      setBounds({ w: e.contentRect.width, h: e.contentRect.height }),
    )
    ro.observe(host.current)
    const key = (e) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]') &&
        search.current
      ) {
        e.preventDefault()
        search.current.focus()
      }
      if (e.key === 'Escape') {
        pop(null)
        search.current?.blur()
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      ro.disconnect()
      window.removeEventListener('keydown', key)
    }
  }, [])
  useLayoutEffect(() => {
    paint(canvas.current, map, view, opts)
  }, [map, view, opts])
  useEffect(() => {
    reset()
    setPan(initial)
    pop(null)
    hoverSet(null)
  }, [board.rev, draft?.job, isProposed, simulation?.out])
  useEffect(() => {
    if (!playing) return
    let frame,
      last = performance.now()
    const step = (t) => {
      const delta = (Math.min(120, t - last) * speed) / 550
      last = t
      tick((old) => Math.min(end, old + delta))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing, speed, end])
  useEffect(() => {
    if (time >= end) play(false)
  }, [time, end])
  function scaleBy(f, px, py) {
    const v = latest.current
    setPan((p) => {
      const zoom = clamp(p.zoom * f, 0.72, 6)
      const factor = (1 / p.zoom - 1 / zoom) / (v.s / v.zoom)
      return {
        zoom,
        dx: p.dx + ((px ?? v.w / 2) - v.w / 2) * factor,
        dy: p.dy + ((py ?? v.h / 2) - (v.h / 2 - 23)) * factor,
      }
    })
  }
  useEffect(() => {
    const el = canvas.current
    const handle = (e) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      scaleBy(
        Math.exp(clamp(-e.deltaY * 0.003, -0.45, 0.45)),
        e.clientX - rect.left,
        e.clientY - rect.top,
      )
    }
    el.addEventListener('wheel', handle, { passive: false })
    return () => el.removeEventListener('wheel', handle)
  }, [])
  function startDrag(e) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pop(null)
    drag.current = { x: e.clientX, y: e.clientY, ...pan }
  }
  function move(e) {
    const p = drag.current
    if (!p) return
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) p.moved = true
    if (p.moved)
      setPan({
        zoom: p.zoom,
        dx: clamp(p.dx - (e.clientX - p.x) / view.s, -9300, 9300),
        dy: clamp(p.dy - (e.clientY - p.y) / view.s, -9300, 9300),
      })
  }
  function up(e) {
    const p = drag.current
    drag.current = null
    if (!p || p.moved || !picking) return
    const rect = canvas.current.getBoundingClientRect()
    onPick([
      Math.round((e.clientX - rect.left - view.x) / view.s),
      Math.round((e.clientY - rect.top - view.y) / view.s),
    ])
  }
  const lines = useMemo(
    () =>
      routes.map((r, i) => {
        const pts = r.legs.map((l) => l.path.map((p) => geometry(view, p)))
        return {
          path: pts.map(smooth).join(' '),
          arrows: pts.map((p) => chevrons(p)),
          bad: !!r.issues.length,
        }
      }),
    [routes, view],
  )
  const dim = (i) => focus != null && i !== focus
  const missing = isProposed ? draft.missed : board.unassigned
  const toggle = (k) => setOpts((o) => ({ ...o, [k]: !o[k] }))
  const results = [
    ...run.stops.map((s, id) => ({
      title: s.name,
      sub: s.address,
      icon: <MapPin />,
      open: () => onStop(id),
    })),
    ...run.drivers.map((d, i) => ({
      title: d.name,
      sub: one(routes[i].ids.length, 'stop'),
      icon: <Avatar d={d} i={i} size={26} />,
      open: () => onDriver(i),
    })),
    { title: run.kitchen.name, sub: run.kitchen.address, icon: <Utensils />, open: onKitchen },
  ].filter((r) => (r.title + ' ' + r.sub).toLowerCase().includes(query.toLowerCase().trim()))
  function pickResult(r) {
    querySet('')
    search.current.blur()
    pop(null)
    setPan(initial)
    r.open()
  }
  function pin(id, i, index, done) {
    const stop = run.stops[id],
      bad = i < 0 || routes[i].issues.length
    const [left, top] = xy(stop.xy)
    return (
      <button
        key={id}
        style={{
          left,
          top,
          '--color': (simulation?.backup && simulation.out === i ? '#c37e0b' : colors[i]) || '#e65340',
        }}
        className={
          'pin ' +
          (bad ? 'danger ' : '') +
          (dim(i) ? 'dim ' : '') +
          (done ? 'done ' : '') +
          (hover === id ? 'over' : '')
        }
        title={stop.name}
        aria-label={stop.name + ' · ' + one(stop.meals, 'meal')}
        onMouseEnter={() => hoverSet(id)}
        onMouseLeave={() => hoverSet(null)}
        onClick={() => {
          hoverSet(null)
          pop(null)
          onStop(id)
        }}
      >
        {done ? <Check size={17} strokeWidth={3} /> : i < 0 ? '!' : index + 1}
      </button>
    )
  }

  return (
    <section
      className={'map ' + (picking ? 'picking' : '')}
      ref={host}
      aria-label="Portland delivery map"
    >
      <canvas
        ref={canvas}
        onPointerDown={startDrag}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => (drag.current = null)}
      />
      {failed && <div className="map-warning">Map unavailable. Reload to try again.</div>}
      <svg
        width="100%"
        height="100%"
        className="paths"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        aria-hidden
      >
        {opts.lines &&
          lines.map((l, i) => (
            <g key={i} opacity={dim(i) ? 0.19 : 1}>
              <path stroke="white" strokeWidth="8.5" strokeOpacity=".93" d={l.path} />
              <path
                stroke={simulation?.backup && simulation.out === i ? '#c37e0b' : colors[i]}
                strokeWidth="5.2"
                d={l.path}
                strokeDasharray={l.bad ? '8 9' : undefined}
              />
              {!l.bad && l.arrows}
            </g>
          ))}
      </svg>
      <div className="map-pins">
        {routes.map((r, i) =>
          r.legs.map((l, j) => pin(l.id, i, j, !r.issues.length && time >= l.finish)),
        )}
        {missing.map((id) => pin(id, -1))}
        <button
          className="depot"
          style={at(run.kitchen.xy)}
          onClick={onKitchen}
          aria-label={run.kitchen.name}
        >
          <Utensils size={21} strokeWidth={2.25} />
          {opts.names && <span>{run.kitchen.name}</span>}
        </button>
        {routes.map((r, i) => {
          if (!r.legs.length || dim(i)) return null
          const d = run.drivers[i],
            driverPt = time > 0 && !r.issues.length ? pointOnRoute(r, time) : null
          if (driverPt)
            return (
              <button
                key={i}
                aria-label={d.name + ' preview'}
                className="moving"
                style={at(driverPt, {
                  borderColor: simulation?.backup && simulation.out === i ? '#c37e0b' : colors[i],
                })}
                onClick={() => onDriver(i)}
              >
                <Avatar d={d} i={i} size={30} />
              </button>
            )
          if (!opts.names || hover != null || (time > 0 && !r.issues.length)) return null
          const pt = run.stops[r.legs.at(-1).id].xy
          const [px, py] = xy(pt)
          const above = py > view.h - 161 || (py < view.h * 0.45 && py > 134)
          const centered = clamp(px, 65, view.w - (py > view.h - 300 ? 121 : 65))
          return (
            <button
              key={i}
              className={'nametag ' + (r.issues.length ? 'warn' : '')}
              style={{ left: centered, top: py + (above ? -41 : 41) }}
              onClick={() => onDriver(i)}
            >
              <Avatar d={d} i={i} size={22} />
              {first(d)}
              {r.issues.length > 0 && <AlertTriangle size={13} strokeWidth={2.6} />}
            </button>
          )
        })}
        {hover != null && run.stops[hover] && (
          <div className="tooltip float" style={at(run.stops[hover].xy)}>
            <b>{run.stops[hover].name}</b>
            <small>
              {run.stops[hover].meals} meals · By {clock(run, run.stops[hover].due)}
            </small>
          </div>
        )}
      </div>
      {!picking && (
        <div
          className="map-search"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) pop(null)
          }}
        >
          <div className="searchbox float">
            <Search />
            <input
              placeholder="Search stops or drivers"
              ref={search}
              value={query}
              aria-label="Search stops or drivers"
              onChange={(e) => {
                querySet(e.target.value)
                pop('results')
              }}
              onFocus={() => pop('results')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results.length) {
                  e.preventDefault()
                  pickResult(results[0])
                }
              }}
            />
            {query ? (
              <IconButton
                title="Clear search"
                onClick={() => {
                  querySet('')
                  search.current.focus()
                }}
              >
                <X />
              </IconButton>
            ) : (
              <kbd>⌘ K</kbd>
            )}
          </div>
          {popup === 'results' && (
            <div className="results float">
              {results.map((r, i) => (
                <button key={i} onMouseDown={(e) => e.preventDefault()} onClick={() => pickResult(r)}>
                  {r.icon}
                  <span>
                    {r.title}
                    <small>{r.sub}</small>
                  </span>
                </button>
              ))}
              {!results.length && <p>No matching stops or drivers</p>}
            </div>
          )}
        </div>
      )}
      <div className="map-top">
        <div
          className="layer-wrap"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget) && popup === 'layers') pop(null)
          }}
        >
          <button
            className="float layer-btn"
            title="Map layers"
            onClick={() => pop(popup === 'layers' ? null : 'layers')}
          >
            <Layers /> <span>Layers</span>
            <ChevronDown size={15} />
          </button>
          {popup === 'layers' && (
            <div className="layers float">
              {[
                ['lines', 'Route lines'],
                ['names', 'Driver labels'],
                ['labels', 'Map labels'],
              ].map(([key, title]) => (
                <button key={key} onClick={() => toggle(key)}>
                  {title}
                  <span className={'check ' + (opts[key] ? 'on' : '')}>
                    {opts[key] && <Check size={13} />}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <IconButton
          title={full ? 'Show dispatch panel' : 'Expand map'}
          className="float expand"
          onClick={() => setFull(!full)}
        >
          {full ? <Shrink /> : <Expand />}
        </IconButton>
      </div>
      {draft && !picking && (
        <div className="float compare">
          <button className={!isProposed ? 'selected' : ''} onClick={() => isProposed && compare()}>
            Before
          </button>
          <button className={isProposed ? 'selected' : ''} onClick={() => !isProposed && compare()}>
            Proposed
          </button>
        </div>
      )}
      {simulation && <div className="float compare sim">Simulation</div>}
      {picking && (
        <div className="pick-banner float">
          <MapPin />
          <b>Click a street to place the stop</b>
          <IconButton title="Cancel placement" onClick={() => onPick(null)}>
            <X />
          </IconButton>
        </div>
      )}
      <div className="map-actions">
        <IconButton className="float" title="Fit all stops" onClick={() => setPan(initial)}>
          <LocateFixed />
        </IconButton>
        <div className="float zoom">
          <IconButton title="Zoom in" onClick={() => scaleBy(1.33)}>
            <Plus />
          </IconButton>
          <IconButton title="Zoom out" onClick={() => scaleBy(0.75)}>
            <Minus />
          </IconButton>
        </div>
      </div>
      {!picking && (
        <div className="timeline float">
          <IconButton
            title={playing ? 'Pause preview' : 'Play route preview'}
            className="player"
            onClick={() => {
              if (time >= end) tick(0)
              play(!playing)
            }}
          >
            {playing ? (
              <Pause fill="currentColor" />
            ) : time >= end ? (
              <RotateCcw />
            ) : (
              <Play fill="currentColor" />
            )}
          </IconButton>
          <div className="preview-title">
            <b>Route preview</b>
            <small>
              {time > 0
                ? one(
                    routes.reduce(
                      (s, r) =>
                        s + (r.issues.length ? 0 : r.legs.filter((l) => l.finish <= time).length),
                      0,
                    ),
                    'stop',
                  ) + ' reached'
                : 'Simulate deliveries'}
            </small>
          </div>
          <div className="scrubber">
            <span>{clock(run, time)}</span>
            <input
              aria-label="Preview time"
              type="range"
              min="0"
              max={end}
              step=".01"
              value={time}
              onChange={(e) => {
                play(false)
                tick(+e.target.value)
              }}
              style={{ '--pc': (time / end) * 100 + '%' }}
            />
            <span>{clock(run, end)}</span>
          </div>
          <button
            className="speed"
            title="Change preview speed"
            onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
          >
            {speed}×
          </button>
        </div>
      )}
      <div className="credit">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap contributors
        </a>
      </div>
    </section>
  )
}
