import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Map,
  Users,
  History,
  CircleHelp,
  ChevronDown,
  X,
  Check,
  LoaderCircle,
  AlertCircle,
  ShieldCheck,
  List,
} from 'lucide-react'
import Stress from './Stress'
import Panels from './Panels'
import DispatchMap from './Map'
import Modals from './Modals'
import { IconButton } from './shared'
import './style.css'

async function request(action, data = {}) {
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, ...data }),
    signal: AbortSignal.timeout(45000),
  })
  if (!res.headers.get('content-type')?.includes('json'))
    throw new Error('Can’t reach the local Gateway. Restart Relay and try again.')
  const result = await res.json()
  if (result.error) throw new Error(result.error)
  return result
}
function App() {
  const [simulations, storeSim] = useState([]),
    [scenario, choose] = useState(null)
  const simulation = simulations[scenario]
  const generation = useRef(0)
  const [board, render] = useState(null)
  const [view, setView] = useState('Dispatch'),
    [focus, setFocus] = useState(null)
  const [modal, open] = useState(null),
    [busy, wait] = useState(null),
    [error, setError] = useState(''),
    [online, connect] = useState(true)
  const [proposed, preview] = useState(true),
    [full, zoom] = useState(false),
    [mobileMap, showMap] = useState(false)
  const [picking, pick] = useState(false),
    [toast, notify] = useState('')
  const panel = useRef()
  const isProposed = !!board?.draft && proposed
  const routes = simulation?.routes ?? (isProposed ? board.draft.routes : board?.routes)
  const display = simulation
    ? {
        ...board,
        run: { ...board.run, drivers: simulation.drivers },
        routes,
        unassigned: simulation.unassigned,
      }
    : board
  function move(v, idx = null) {
    setView(v)
    setFocus(idx)
    choose(null)
    zoom(false)
    pick(false)
    showMap(false)
    close()
  }
  function show(kind, id) {
    setError('')
    open({ kind, id })
  }
  function close() {
    open(null)
    setError('')
  }
  function select(i, force) {
    if (simulation) {
      show('simDriver', i)
      return
    }
    if (force) preview(true)
    move('Dispatch', i)
  }
  async function go(action, run) {
    if (busy) return
    generation.current++
    wait(action)
    setError('')
    try {
      if (action === 'update' && board.draft) {
        await request('dismiss', { rev: board.rev, job: board.draft.job })
      }
      const next = await request(action, { rev: board?.rev, job: board?.draft?.job, run })
      if (action === 'stress') {
        render(next.board)
        storeSim(next.cases)
        connect(true)
        return
      }
      if (next.rev !== board?.rev) storeSim([])
      render(next)
      connect(true)
      if (action === 'update' && view === 'Drivers' && !board.draft) move('Drivers')
      else move('Dispatch')
      preview(true)
      if (action === 'reset') notify('Demo restored')
      if (action === 'dismiss') notify('Proposal discarded')
      if (action === 'update') notify('Run updated')
      if (action === 'approve') notify('Routes saved · Handoffs ready')
    } catch (e) {
      if (e.name === 'TypeError' || e.name === 'TimeoutError') connect(false)
      setError(e.message)
      try {
        const b = await request('board')
        if (b.rev !== board?.rev || b.draft?.job !== board?.draft?.job) {
          render(b)
          open(null)
          setFocus(null)
          storeSim([])
        }
      } catch {
        connect(false)
      }
    } finally {
      wait(null)
    }
  }
  useEffect(() => {
    go('board')
  }, [])
  useEffect(() => {
    panel.current?.scrollTo(0, 0)
  }, [focus, view, board?.draft?.job, board?.rev, scenario])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => notify(''), 2700)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        if (picking) pick(false)
        else if (full) zoom(false)
        else if (focus != null) setFocus(null)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [picking, full, focus])
  useEffect(() => {
    const poll = async () => {
      if (!board || busy || document.hidden) return
      try {
        const before = generation.current
        const current = await request('board')
        if (before !== generation.current) return
        connect(true)
        if (current.rev !== board.rev || current.draft?.job !== board.draft?.job) {
          if (modal) {
            setError('Run changed in another window. Close this dialog and refresh.')
            return
          }
          storeSim([])
          render(current)
          move('Dispatch')
          preview(true)
          notify('Updated from OpenClaw')
        }
      } catch {
        connect(false)
      }
    }
    const timer = setInterval(poll, 15000)
    return () => clearInterval(timer)
  }, [board, busy, modal])
  if (!board)
    return (
      <div className="loading">
        <img src="/relay.svg" />
        {error ? (
          <>
            <p>{error}</p>
            <button className="secondary" onClick={() => go('board')}>
              Reconnect
            </button>
          </>
        ) : (
          <p>Connecting to OpenClaw…</p>
        )}
      </div>
    )
  const props = {
    view,
    focus,
    board: display,
    scenario,
    choose,
    simulation,
    simulations,
    notify,
    show,
    go,
    select,
    routes,
    isProposed,
    changeView: move,
    back: () => move('Dispatch'),
    pick: () => {
      pick(true)
      showMap(true)
    },
  }
  return (
    <div className={'app ' + (full ? 'full ' : '') + (mobileMap ? 'mobile-map' : '')}>
      <header>
        <button className="brand" onClick={() => move('Dispatch')}>
          <img src="/relay.svg" width="36" height="36" alt="" />
          Relay
        </button>
        <nav>
          {[
            [Map, 'Dispatch'],
            [Users, 'Drivers'],
            [ShieldCheck, 'Stress test'],
            [History, 'Activity'],
          ].map(([Icon, name]) => (
            <button key={name} onClick={() => move(name)} className={view === name ? 'active' : ''}>
              <Icon />
              {name}
              {name === 'Activity' && board.draft && <i />}
            </button>
          ))}
        </nav>
        <div className="utilities">
          <button className="online" onClick={() => show('gateway')} title="OpenClaw workflow">
            <span className={'signal ' + (online ? '' : 'offline')} />
            OpenClaw {online ? 'online' : 'offline'}
          </button>
          <span className="divider" />
          <IconButton title="How to use Relay" onClick={() => show('help')}>
            <CircleHelp size={20} />
          </IconButton>
          <button className="avatar-btn" onClick={() => show('profile')} aria-label="Workspace">
            <span className="user">JD</span>
            <ChevronDown size={15} />
          </button>
        </div>
      </header>
      <main>
        <aside ref={panel} aria-label="Run details">
          {view === 'Stress test' ? <Stress {...props} board={board} /> : <Panels {...props} />}
        </aside>
        <DispatchMap
          {...props}
          onDriver={select}
          onStop={(id) => show('stop', id)}
          onKitchen={() => show('kitchen')}
          compare={() => preview(!proposed)}
          full={full}
          setFull={zoom}
          picking={picking}
          onPick={(pt) => {
            pick(false)
            showMap(false)
            if (pt) show('newStop', pt)
          }}
        />
      </main>
      {!picking && (
        <button className="mobile-toggle float" onClick={() => showMap(!mobileMap)}>
          {mobileMap ? <List /> : <Map />}
          {mobileMap ? 'Run' : 'Map'}
        </button>
      )}
      {modal && (
        <Modals
          {...props}
          key={modal.kind}
          modal={modal}
          close={close}
          save={(run) => go('update', run)}
          busy={busy}
          notify={notify}
          error={error}
        />
      )}
      {busy && !modal && (
        <div className="veil">
          <div className="toast">
            <LoaderCircle className="spin" />
            {busy === 'plan'
              ? 'OpenClaw is checking routes…'
              : busy === 'stress'
                ? 'Testing cancellations…'
                : busy === 'approve'
                  ? 'Preparing handoffs…'
                  : 'Updating run…'}
          </div>
        </div>
      )}
      {!modal && !busy && error && (
        <div role="alert" className="toast bad">
          <AlertCircle />
          {error}
          <IconButton title="Dismiss" onClick={() => setError('')}>
            <X />
          </IconButton>
        </div>
      )}
      {!error && !busy && toast && (
        <div role="status" className="toast">
          <Check />
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
