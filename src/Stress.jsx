import React from 'react'
import {
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Check,
  UserPlus,
  CircleAlert,
  FlaskConical,
} from 'lucide-react'
import { Avatar, CopyButton, one, clock, first } from './shared'
export default function Stress({ board, simulations, scenario, choose, go, changeView, show, notify }) {
  const { run, draft } = board
  const tested = simulations.length > 0
  const selected = simulations[scenario]
  const worstLoad = Math.max(0, ...simulations.map((c) => c.backup?.cap || 0))
  const worstTime = Math.max(0, ...simulations.map((c) => c.backup?.end || 0))
  const possible = simulations.every((c) => c.feasible)
  const ask = `Can you be on standby at ${run.kitchen.name} on ${new Date(run.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}? We need space for up to ${worstLoad} meals and availability from ${clock(run)} to ${clock(run, worstTime)} if another driver cancels. Please confirm before departure.`
  if (draft)
    return (
      <>
        <h1>Stress test</h1>
        <p className="lead">
          Finish reviewing the current proposal before testing another cancellation.
        </p>
        <button className="primary" onClick={() => changeView('Dispatch')}>
          Review proposal
        </button>
      </>
    )
  if (selected) {
    const out = run.drivers[selected.out],
      route = selected.routes[selected.out]
    return (
      <>
        <button className="back" onClick={() => choose(null)}>
          <ArrowLeft size={16} />
          All scenarios
        </button>
        <div className="eyebrow">
          <FlaskConical size={16} />
          Simulation · No changes saved
        </div>
        <h1>If {first(out)} cancels</h1>
        <p className="lead">
          {!selected.feasible
            ? 'One additional driver cannot cover this run.'
            : selected.backup
              ? `A backup can cover ${route.meals} meals in ${route.minutes} minutes. The remaining drivers split the rest.`
              : 'The other drivers can cover every stop.'}
        </p>
        {selected.backup && (
          <>
            <div className="subhead">
              <h2>
                Backup route <em>{route.legs.length}</em>
              </h2>
            </div>
            <div className="stops" style={{ '--route': '#c37e0b' }}>
              {route.legs.map((l, i) => (
                <button onClick={() => show('stop', l.id)} key={l.id}>
                  <span className="step">{i + 1}</span>
                  <div>
                    <b>{run.stops[l.id].name}</b>
                    <small>
                      {run.stops[l.id].meals} meals · By {clock(run, run.stops[l.id].due)}
                    </small>
                  </div>
                  <span>{clock(run, l.arrive)}</span>
                </button>
              ))}
            </div>
            <p>
              This is the smallest backup load that keeps all stops covered. Relay also found the
              shortest shift for that load.
            </p>
          </>
        )}
        <button className="secondary return" onClick={() => changeView('Dispatch')}>
          Return to dispatch
        </button>
      </>
    )
  }
  return (
    <>
      <div className="heading">
        <h1>Stress test</h1>
        <ShieldCheck size={23} />
      </div>
      <p className="lead">
        What if one more driver cancels? OpenClaw tests each absence separately and leaves the run
        untouched.
      </p>
      {!tested ? (
        <button
          className="primary"
          onClick={() => go('stress')}
          disabled={!run.drivers.some((d) => d.active)}
        >
          <FlaskConical />
          Test cancellations
        </button>
      ) : (
        <>
          <div className={'proof ' + (possible ? '' : 'gap')}>
            {possible && worstLoad > 0 ? (
              <>
                <b>
                  <UserPlus />
                  One standby driver covers every case
                </b>
                <div className="worst">
                  <strong>{worstLoad} meals</strong> <span>·</span> <strong>{worstTime} min</strong>
                </div>
                <p>Enough capacity and time for any one of these cancellations.</p>
              </>
            ) : possible ? (
              <b>
                <Check />
                Every case is covered by this team.
              </b>
            ) : (
              <b>
                <CircleAlert />
                Some cases need more than one backup.
              </b>
            )}
          </div>
          <div className="subhead">
            <h2>
              Cancellation scenarios <em>{simulations.length}</em>
            </h2>
          </div>
          {simulations.map((c, i) => (
            <button key={c.out} className="change" onClick={() => choose(i)}>
              <Avatar d={run.drivers[c.out]} i={c.out} size={36} />
              <div>
                <b>{run.drivers[c.out].name}</b>
                <small>
                  {c.backup ? 'Backup needed' : c.feasible ? 'Covered' : 'One backup insufficient'}
                </small>
              </div>
              {c.backup && (
                <span>
                  {c.backup.cap} meals · {c.backup.end} min
                </span>
              )}
              <ChevronRight size={16} />
            </button>
          ))}
          {possible && worstLoad > 0 && (
            <div className="ask">
              <p>{ask}</p>
              <CopyButton
                text={ask}
                label="Copy standby request"
                onFail={() => notify('Select the request to copy it manually')}
              />
            </div>
          )}
        </>
      )}
    </>
  )
}
