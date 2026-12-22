import React, { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CalendarDays,
  Clock3,
  MapPin,
  Utensils,
  Users,
  Plus,
  SlidersHorizontal,
  CircleAlert,
  Sparkles,
  CheckCircle2,
  Ellipsis,
  ChevronDown,
  Waypoints,
  Pencil,
  MessageSquareText,
  PackageCheck,
  ClipboardList,
  AlertTriangle,
  History,
  ShieldCheck,
  UserPlus,
  Activity,
  Route,
  ListChecks,
} from 'lucide-react'
import { Avatar, colors, clock, first, one, IconButton, miles } from './shared'

function Replan({ go, label = 'Replan with OpenClaw' }) {
  return (
    <button className="primary" onClick={() => go('plan')}>
      <Sparkles size={18} />
      {label}
    </button>
  )
}
export function Stats({ board }) {
  return (
    <div className="stats">
      {[
        [Utensils, board.total, 'Meals'],
        [MapPin, board.run.stops.length, 'Stops'],
        [Users, board.run.drivers.length, 'Drivers'],
      ].map(([Icon, n, title]) => (
        <div key={title}>
          <span>
            <Icon />
            {title}
          </span>
          <b>{n}</b>
        </div>
      ))}
    </div>
  )
}
function Alert({ board, go, show }) {
  const { run, atRisk, risk, approved, unassigned, routes } = board
  const cancelled = run.drivers.filter((d) => !d.active && d.ids.length)
  if (atRisk)
    return (
      <section className="alert">
        <h3>
          <CircleAlert />
          {one(atRisk, 'meal')} at risk
        </h3>
        <p>
          {cancelled.length === 1
            ? cancelled[0].name + ' canceled. '
            : cancelled.length
              ? cancelled.length + ' drivers canceled. '
              : unassigned.length
                ? one(unassigned.length, 'stop') + ' unassigned. '
                : 'A route exceeds its limits. '}
          {one(risk.length, 'stop')} {risk.length === 1 ? 'needs' : 'need'} coverage before {clock(run)}.
        </p>
        <Replan go={go} />
      </section>
    )
  if (approved)
    return (
      <section className="alert green">
        <h3>
          <CheckCircle2 />
          All {board.total} meals covered
        </h3>
        <p>{one(approved.messages.length, 'driver handoff')} ready for review. Nothing has been sent.</p>
        <button className="primary" onClick={() => show('handoffs')}>
          <MessageSquareText />
          View handoffs
        </button>
      </section>
    )
  return (
    <section className="alert neutral">
      <h3>
        <CheckCircle2 />
        All stops covered
      </h3>
      <p>Check for faster routes and prepare handoffs for this run.</p>
      <Replan go={go} label="Optimize with OpenClaw" />
    </section>
  )
}
function DriverRow({ i, r, d, open, roster = false }) {
  const inactive = !d.active,
    bad = r.issues.length > 0
  return (
    <button className="driver" onClick={open} style={{ '--route': colors[i] }}>
      <span className="portrait">
        <Avatar d={d} i={i} size={42} />
        <i />
      </span>
      <div>
        <b>{d.name}</b>
        <small>
          {roster ? d.cap + ' meal capacity' : one(r.ids.length, 'stop')} <span>·</span>{' '}
          {roster ? d.end + ' min' : one(r.meals, 'meal')}
        </small>
      </div>
      <span className={'status ' + (inactive ? 'red' : bad ? 'red' : '')}>
        {inactive
          ? 'Canceled'
          : bad
            ? 'Review'
            : roster
              ? 'Available'
              : r.ids.length
                ? 'Ready'
                : 'Standby'}
      </span>
      <ChevronRight className="arrow" size={17} />
    </button>
  )
}
function Routes({ board, routes, select, show }) {
  const [filter, set] = useState('All routes'),
    [open, pop] = useState(false)
  const list = routes
    .map((r, i) => i)
    .filter(
      (i) =>
        filter === 'All routes' ||
        (filter === 'At risk' ? routes[i].issues.length : board.run.drivers[i].active),
    )
  return (
    <div className="route-list">
      <div className="subhead">
        <h2>
          {filter === 'All routes' ? 'Driver routes' : filter} <em>{list.length}</em>
        </h2>
        <div
          className="position"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) pop(false)
          }}
        >
          <IconButton
            title="Filter routes"
            onClick={() => pop(!open)}
            className={filter === 'All routes' ? '' : 'active'}
          >
            <SlidersHorizontal size={17} />
          </IconButton>
          {open && (
            <div className="popover float">
              {['All routes', 'Available', 'At risk'].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    set(k)
                    pop(false)
                  }}
                >
                  {k}
                  {k === filter && <Check size={16} />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {list.map((i) => (
        <DriverRow key={i} i={i} r={routes[i]} d={board.run.drivers[i]} open={() => select(i)} />
      ))}
      {!list.length && <p>No routes match this filter.</p>}
      {!!board.unassigned.length && (
        <button className="driver" onClick={() => show('stop', board.unassigned[0])}>
          <CircleAlert color="#e94738" />
          <div>
            <b>Unassigned</b>
            <small>{one(board.unassigned.length, 'stop')}</small>
          </div>
          <ChevronRight size={17} />
        </button>
      )}
    </div>
  )
}
function Dispatch({ board, routes, show, go, select, pick }) {
  const { run } = board
  const date = new Date(run.date + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  return (
    <>
      <div className="heading">
        <h1>{run.title}</h1>
        <IconButton title="Run options" onClick={() => show('options')}>
          <Ellipsis size={22} />
        </IconButton>
      </div>
      <div className="date">
        <CalendarDays />
        {date}
        <span>·</span>
        {clock(run)}
        <span>·</span>Portland, OR
      </div>
      <Stats board={board} />
      <Alert board={board} go={go} show={show} />
      <Routes board={board} routes={routes} select={select} show={show} />
      <div className="side-bottom">
        <button className="secondary" disabled={run.stops.length >= 13} onClick={pick}>
          <Plus />
          Add stop
        </button>
      </div>
    </>
  )
}
function Review({ board, select, show, go, changeView, isProposed }) {
  const { draft: p, run } = board
  const ok = p.feasible
  return (
    <>
      <div className="eyebrow">
        <span className="lobster-dot" />
        {ok ? 'OpenClaw · Awaiting approval' : 'OpenClaw · Approval blocked'}
      </div>
      <div className="heading">
        <h1>{ok ? 'Review changes' : 'Backup needed'}</h1>
        <IconButton title="Workflow details" onClick={() => changeView('Activity')}>
          <Activity />
        </IconButton>
      </div>
      <p className="lead">
        {ok
          ? (p.atRisk
              ? `All ${p.atRisk} at-risk meals can arrive on time. `
              : 'All stops can be covered on time. ') +
            (p.changes.length
              ? one(p.changes.length, 'stop') +
                (p.changes.length === 1 ? ' moves to a new driver.' : ' move to new drivers.')
              : 'No stops change hands.')
          : `At most ${board.total - p.missedMeals} of ${board.total} meals fit the current run. No routes have changed.`}
      </p>
      {ok ? (
        <div className="proof">
          <b>
            <ShieldCheck />
            Verified against the manifest
          </b>
          <p>
            {run.stops.length} stops covered once · All loads within limits · At least {p.slack} min
            before each deadline
          </p>
        </div>
      ) : (
        <div className="proof gap">
          <b>
            <AlertTriangle />
            {one(p.missedMeals, 'meal')} without coverage
          </b>
          <p>
            {p.backup
              ? `One backup driver with room for ${p.backup.cap} meals and at least ${p.backup.end} minutes can close the gap.`
              : 'A single backup driver cannot close this gap. Review deadlines, shift lengths and capacity.'}
          </p>
          {p.backup && run.drivers.length < 6 && (
            <button className="text-button" onClick={() => show('backup')}>
              <UserPlus />
              Add backup driver
            </button>
          )}
        </div>
      )}
      <div className="subhead">
        <h2>
          {ok ? 'Proposed handoffs' : 'Uncovered stops'}{' '}
          <em>{ok ? p.changes.length : p.missed.length}</em>
        </h2>
      </div>
      {!ok &&
        p.missed.map((id) => (
          <button key={id} className="change" onClick={() => show('stop', id)}>
            <div>
              <b>{run.stops[id].name}</b>
              <small>By {clock(run, run.stops[id].due)}</small>
            </div>
            <strong>{run.stops[id].meals} meals</strong>
          </button>
        ))}
      {ok &&
        p.changes.map((c) => (
          <button className="change" key={c.id} onClick={() => show('stop', c.id)}>
            <Avatar d={run.drivers[c.to]} i={c.to} size={35} />
            <div>
              <b>{run.stops[c.id].name}</b>
              <small>
                {c.from < 0 ? 'New' : first(run.drivers[c.from])} <ArrowRight size={14} />{' '}
                <strong style={{ color: colors[c.to] }}>{first(run.drivers[c.to])}</strong> ·{' '}
                {run.stops[c.id].meals} meals
              </small>
            </div>
            <span>{clock(run, c.arrive)}</span>
            <ChevronRight size={15} />
          </button>
        ))}
      {ok && !p.changes.length && (
        <p>Each stop stays with its current driver. Check the sequence and arrival times below.</p>
      )}
      <details className="route-checks" open={!p.changes.length && ok}>
        <summary>
          Proposed routes <ChevronDown size={16} />
        </summary>
        {p.routes.map(
          (r, i) =>
            r.ids.length > 0 && (
              <button key={i} onClick={() => select(i, true)}>
                <span className="color-dot" style={{ background: colors[i] }} />
                {first(run.drivers[i])}
                <small>
                  {r.meals}/{run.drivers[i].cap} meals · {r.minutes} min
                </small>
                <ChevronRight size={14} />
              </button>
            ),
        )}
      </details>
      <div className="review-actions">
        {ok && (
          <button className="primary" disabled={!isProposed} onClick={() => go('approve')}>
            <Check />
            {isProposed ? 'Approve routes' : 'Switch to Proposed to approve'}
          </button>
        )}
        <button className="secondary" onClick={() => go('dismiss')}>
          {ok ? 'Discard changes' : 'Back to dispatch'}
        </button>
      </div>
    </>
  )
}
function Detail({ board, routes, focus, show, back, isProposed }) {
  const { run } = board,
    r = routes[focus],
    d = run.drivers[focus]
  return (
    <>
      <button className="back" onClick={back}>
        <ArrowLeft size={16} />
        {board.draft ? 'Back to review' : 'All routes'}
      </button>
      <div className="heading driver-heading">
        <Avatar d={d} i={focus} size={52} />
        <div>
          <h1>{d.name}</h1>
          <small>
            {!d.active
              ? 'Canceled'
              : board.draft
                ? isProposed
                  ? 'Proposed route'
                  : 'Original route'
                : 'Available'}{' '}
            · Until {clock(run, d.end)}
          </small>
        </div>
        {!board.draft && (
          <IconButton title="Edit driver" onClick={() => show('driver', focus)}>
            <Pencil size={17} />
          </IconButton>
        )}
      </div>
      <div className="metric-row">
        <span>
          <strong>
            {r.meals}/{d.cap}
          </strong>{' '}
          meals
        </span>
        <span>
          <strong>{miles(r.meters)}</strong> distance
        </span>
        <span>
          <strong>{r.minutes} min</strong> duration
        </span>
      </div>
      {!!r.issues.length && <p className="error">{r.issues.join(' · ')} · Replanning needed</p>}
      <div className="subhead">
        <h2>Route overview</h2>
      </div>
      <div className="stops" style={{ '--route': colors[focus] }}>
        <button onClick={() => show('kitchen')}>
          <span className="step hub">
            <Utensils size={14} />
          </span>
          <div>
            <b>{run.kitchen.name}</b>
            <small>Pickup · {r.meals} meals</small>
          </div>
          <span>{clock(run)}</span>
        </button>
        {r.legs.map((l, i) => (
          <button key={l.id} onClick={() => show('stop', l.id)}>
            <span className="step">{i + 1}</span>
            <div>
              <b>{run.stops[l.id].name}</b>
              <small>
                {run.stops[l.id].meals} meals · By {clock(run, run.stops[l.id].due)}
              </small>
            </div>
            <span className={l.late ? 'danger-text' : ''}>{clock(run, l.arrive)}</span>
          </button>
        ))}
      </div>
      {!r.legs.length && <p>This driver has no assigned stops.</p>}
      {board.approved?.messages.some((m) => m.driver === focus) && (
        <button className="primary" onClick={() => show('handoffs', focus)}>
          <MessageSquareText />
          View handoff
        </button>
      )}
      {!board.draft && !!r.issues.length && <Replan go={back} label="Return to dispatch" />}
    </>
  )
}
function Roster({ board, routes, show, select }) {
  const { run } = board,
    active = run.drivers.filter((d) => d.active)
  return (
    <>
      <div className="heading">
        <h1>Drivers</h1>
        {!board.draft && run.drivers.length < 6 && (
          <IconButton title="Add driver" onClick={() => show('driver')}>
            <UserPlus />
          </IconButton>
        )}
      </div>
      <p className="lead">
        {active.length} available · Room for {active.reduce((a, d) => a + d.cap, 0)} meals
      </p>
      {board.draft && <p>Review or discard the current proposal to edit the roster.</p>}
      <div className="roster">
        {run.drivers.map((d, i) => (
          <DriverRow
            key={i}
            i={i}
            d={d}
            r={routes[i]}
            roster
            open={() => (board.draft ? select(i) : show('driver', i))}
          />
        ))}
      </div>
      {!board.draft && run.drivers.length < 6 && (
        <button className="secondary" onClick={() => show('driver')}>
          <Plus />
          Add driver
        </button>
      )}
      <p className="small-note">
        Changes to availability and vehicle capacity take effect before departure. Use Dispatch to
        calculate replacement routes.
      </p>
    </>
  )
}
const toolIcon = {
  relay_publish: PackageCheck,
  relay_verify: ShieldCheck,
  relay_plan: Waypoints,
  relay_edit: Pencil,
  lobster: History,
  relay_inspect: ListChecks,
}
function Log({ board, show }) {
  return (
    <>
      <div className="heading">
        <h1>Activity</h1>
        <IconButton title="OpenClaw details" onClick={() => show('gateway')}>
          <Waypoints />
        </IconButton>
      </div>
      <p className="lead">OpenClaw tool calls and dispatcher decisions</p>
      {board.draft && (
        <div className="proof">
          <b>
            <Clock3 />
            Lobster paused for review
          </b>
          <p>
            Workflow {board.draft.job.slice(0, 8)} · Revision {board.rev}
          </p>
        </div>
      )}
      <div className="history">
        {board.history.map((e, i) => {
          const Icon = toolIcon[e.tool] || ClipboardList
          return (
            <div className="event" key={e.id}>
              <span className="event-icon">
                <Icon size={16} />
              </span>
              <div>
                <b>{e.title}</b>
                <p>{e.body}</p>
                <small>
                  <code>{e.tool}</code> ·{' '}
                  {new Date(e.time).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </small>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
export default function Panels(props) {
  const { view, focus, board } = props
  if (view === 'Drivers') return <Roster {...props} />
  if (view === 'Activity') return <Log {...props} />
  if (focus != null) return <Detail {...props} />
  if (board.draft) return <Review {...props} />
  return <Dispatch {...props} />
}
