import React, { useState, useRef } from 'react'
import {
  Upload,
  Download,
  Pencil,
  RotateCcw,
  Trash2,
  ChevronRight,
  CircleHelp,
  Check,
} from 'lucide-react'
import { Avatar, clock, first, one, asTime, minutes, Modal, CopyButton, download } from './shared'

const views = {
  simDriver: 'Simulated route',
  options: 'Run options',
  reset: 'Restore the demo run?',
  manifest: 'Edit run',
  kitchen: 'Kitchen pickup',
  driver: 'Edit driver',
  backup: 'Add backup driver',
  stop: 'Stop details',
  newStop: 'Add a stop',
  handoffs: 'Driver handoffs',
  help: 'Using Relay',
  gateway: 'OpenClaw workflow',
  profile: 'Workspace',
  editStop: 'Edit stop',
}
export default function Modals({
  board,
  routes,
  modal,
  close,
  show,
  save,
  go,
  notify,
  select,
  busy,
  error,
  simulation,
}) {
  const { kind: k, id } = modal
  const { run, draft, approved } = board
  const d = run.drivers[id],
    s = run.stops[id],
    idx = routes.findIndex((r) => r.ids.includes(id))
  const l = routes[idx]?.legs.find((l) => l.id === id)
  const [msg, setMsg] = useState(
    approved?.messages.find((m) => m.driver === id) ?? approved?.messages[0],
  )
  const [localError, setError] = useState('')
  const importer = useRef()
  const copyFail = () => setError('Select the text above to copy it manually.')
  function opt(Icon, title, fn, cls = '') {
    return (
      <button className={'opt ' + cls} onClick={fn}>
        <Icon size={18} />
        {title}
        <ChevronRight size={16} />
      </button>
    )
  }
  async function importData(e) {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    try {
      if (file.size > 30000) throw new Error('Choose a JSON file smaller than 30 KB.')
      const data = JSON.parse(await file.text())
      if (!data.drivers || !data.stops)
        throw new Error('Choose a Relay manifest with drivers and stops.')
      show('import', data)
    } catch (err) {
      setError(err.message)
    }
  }
  function submit(e) {
    e.preventDefault()
    const f = new FormData(e.target)
    const next = structuredClone(run)
    const name = f.get('name')?.trim()
    if (k === 'driver' || k === 'backup') {
      const value = {
        name,
        active: f.get('available') === 'on',
        cap: +f.get('cap'),
        end: minutes(f.get('until')) - run.start,
        ids: d?.ids ?? [],
        face: d?.face ?? null,
      }
      next.drivers[id ?? next.drivers.length] = value
    } else if (k === 'manifest') {
      next.title = name
      next.start = minutes(f.get('time'))
      next.date = f.get('date')
      next.kitchen.name = f.get('kitchen')
    } else {
      const stop = {
        name,
        xy: k === 'newStop' ? id : s.xy,
        due: minutes(f.get('due')) - run.start,
        meals: +f.get('meals'),
      }
      next.stops[k === 'newStop' ? next.stops.length : id] = stop
    }
    save(next)
  }
  function removeStop() {
    const next = structuredClone(run)
    next.stops.splice(id, 1)
    for (const row of next.drivers)
      row.ids = row.ids.filter((n) => n !== id).map((n) => (n > id ? n - 1 : n))
    save(next)
  }
  const limits = { min: asTime(run.start + 1), max: asTime(Math.min(1439, run.start + 240)) }
  const number = (field, label, def, max) => (
    <label>
      {label}
      <input type="number" min="1" max={max} name={field} defaultValue={def} required />
    </label>
  )
  const person = k === 'driver' || k === 'backup',
    backup = k === 'backup' ? draft.backup : null
  const exporting = () => download(JSON.stringify(run, null, 2), 'relay-' + run.date + '.json')
  const title =
    k === 'import'
      ? 'Replace this run?'
      : k === 'remove'
        ? 'Remove this stop?'
        : k === 'driver' && !d
          ? 'Add a driver'
          : views[k]
  return (
    <Modal title={title} onClose={close} wide={k === 'handoffs'}>
      {k === 'options' && (
        <div className="options">
          {opt(Pencil, 'Edit run details', () => show('manifest'))}
          {opt(Download, 'Download run JSON', exporting)}
          {opt(Upload, 'Import run JSON', () => importer.current.click())}
          <input
            hidden
            ref={importer}
            type="file"
            accept=".json,application/json"
            onChange={importData}
          />
          {opt(RotateCcw, 'Reset demo', () => show('reset'), 'danger-text')}
        </div>
      )}
      {k === 'import' && (
        <>
          <p>
            This will replace the active run with {id.stops.length} stops and {id.drivers.length}{' '}
            drivers. Prior handoffs will be cleared.
          </p>
          <button className="secondary" onClick={exporting}>
            <Download />
            Download current run
          </button>
          <button className="primary" onClick={() => save(id)}>
            Import run
          </button>
        </>
      )}
      {k === 'reset' && (
        <>
          <p>
            Restore the Christmas Eve cancellation and clear local changes, handoffs and activity for
            this run.
          </p>
          <div className="pair">
            <button className="secondary" onClick={close}>
              Keep run
            </button>
            <button className="primary" onClick={() => go('reset')}>
              Reset demo
            </button>
          </div>
        </>
      )}
      {k === 'kitchen' && (
        <>
          <h3>{run.kitchen.name}</h3>
          <p>{run.kitchen.address}</p>
          <div className="metric-row">
            <span>
              <strong>{clock(run)}</strong>Departure
            </span>
            <span>
              <strong>{board.total}</strong>Meals
            </span>
            <span>
              <strong>{run.stops.length}</strong>Stops
            </span>
          </div>
          <p>
            All vehicles load here before departure. Shift limits include three minutes to unload at each
            stop.
          </p>
        </>
      )}
      {k === 'simDriver' && (
        <>
          <h3>
            {d.name} · {routes[id].meals} meals
          </h3>
          <p>Simulated route · {routes[id].minutes} minutes</p>
          {routes[id].legs.map((l) => (
            <div key={l.id} className="opt">
              {clock(run, l.arrive)} · {run.stops[l.id].name}
            </div>
          ))}
        </>
      )}
      {k === 'stop' && (
        <>
          <h3>{s.name}</h3>
          <p>{s.address}</p>
          <div className="metric-row">
            <span>
              <strong>{s.meals}</strong>Meals
            </span>
            <span>
              <strong>{l ? clock(run, l.arrive) : '—'}</strong>ETA
            </span>
            <span>
              <strong>{clock(run, s.due)}</strong>Finish by
            </span>
          </div>
          {l ? (
            <button className="opt" onClick={() => select(idx)}>
              <Avatar d={run.drivers[idx]} i={idx} size={32} />
              {run.drivers[idx].name} · Stop {routes[idx].ids.indexOf(id) + 1}
              <ChevronRight size={17} />
            </button>
          ) : (
            <p className="error">Unassigned stop</p>
          )}
          {l && (
            <p className={routes[idx].issues.length ? 'danger-text' : ''}>
              {routes[idx].issues.length
                ? routes[idx].issues.join(' · ')
                : 'Estimated finish at ' + clock(run, l.finish) + ' including unloading.'}
            </p>
          )}
          {!draft && !simulation && (
            <button className="secondary" onClick={() => show('editStop', id)}>
              <Pencil />
              Edit stop
            </button>
          )}
        </>
      )}
      {k === 'remove' && (
        <>
          <p>
            Remove {s.name} and its {s.meals} meals from the run?
          </p>
          <div className="pair">
            <button className="secondary" onClick={close}>
              Keep stop
            </button>
            <button className="primary" onClick={removeStop}>
              Remove stop
            </button>
          </div>
        </>
      )}
      {(person || k === 'manifest' || k === 'newStop' || k === 'editStop') && (
        <form onSubmit={submit}>
          {backup && (
            <p>
              Confirm a volunteer has agreed to drive before adding them. This will discard the current
              proposal.
            </p>
          )}
          {k === 'newStop' && (
            <p>
              Relay will use the closest mapped intersection within 300 m. The new stop starts
              unassigned.
            </p>
          )}
          <label>
            {person ? 'Driver name' : k === 'manifest' ? 'Run name' : 'Stop name'}
            <input
              name="name"
              autoComplete="off"
              maxLength="55"
              placeholder={person ? 'Full name' : 'Name'}
              defaultValue={person ? d?.name : k === 'manifest' ? run.title : s?.name}
              required
            />
          </label>
          {person ? (
            <>
              <div className="pair">
                {number('cap', 'Meal capacity', d?.cap ?? backup?.cap ?? 45, 999)}
                <label>
                  Available until
                  <input
                    type="time"
                    name="until"
                    {...limits}
                    defaultValue={asTime(
                      run.start + (d?.end ?? backup?.end ?? Math.min(60, 1439 - run.start)),
                    )}
                    required
                  />
                </label>
              </div>
              <label className="available">
                <input type="checkbox" name="available" defaultChecked={d?.active ?? true} />
                Available for this run
              </label>
            </>
          ) : k === 'manifest' ? (
            <>
              <label>
                Kitchen name
                <input name="kitchen" maxLength="55" defaultValue={run.kitchen.name} required />
              </label>
              <div className="pair">
                <label>
                  Date
                  <input name="date" type="date" defaultValue={run.date} required />
                </label>
                <label>
                  Departure
                  <input name="time" type="time" defaultValue={asTime(run.start)} required />
                </label>
              </div>
              <p>Departure changes move all deadlines and shifts by the same amount.</p>
            </>
          ) : (
            <>
              <div className="pair">
                {number('meals', 'Meals', s?.meals ?? 12, 250)}
                <label>
                  Finish by
                  <input
                    name="due"
                    type="time"
                    {...limits}
                    defaultValue={asTime(run.start + (s?.due ?? Math.min(55, 1439 - run.start)))}
                    required
                  />
                </label>
              </div>
              {k === 'editStop' && run.stops.length > 1 && (
                <button
                  type="button"
                  className="text-button danger-text"
                  onClick={() => show('remove', id)}
                >
                  <Trash2 />
                  Remove stop
                </button>
              )}
            </>
          )}
          {approved && (
            <p>Saving will clear the previous handoffs. Replan to prepare updated messages.</p>
          )}
          <button className="primary" type="submit">
            {person && !d ? 'Add driver' : k === 'newStop' ? 'Add stop' : 'Save changes'}
          </button>
        </form>
      )}
      {k === 'handoffs' && msg && (
        <>
          <p>Local drafts only. Review these estimates before sharing.</p>
          <div className="message-tabs">
            {approved.messages.map((m) => (
              <button
                key={m.driver}
                className={msg.driver === m.driver ? 'chosen' : ''}
                onClick={() => setMsg(m)}
              >
                <Avatar d={run.drivers[m.driver]} i={m.driver} size={23} />
                {first(run.drivers[m.driver])}
              </button>
            ))}
          </div>
          <div className="paper">{msg.text}</div>
          <div className="pair">
            <button
              className="secondary"
              onClick={() =>
                download(
                  approved.messages.map((m) => m.text).join('\n\n————————————\n\n'),
                  'handoffs-' + run.date + '.txt',
                  'text/plain',
                )
              }
            >
              <Download />
              Download all
            </button>
            <CopyButton text={msg.text} variant="primary" onFail={copyFail} />
          </div>
        </>
      )}
      {k === 'profile' && (
        <>
          <div className="identity">
            <span className="user">JD</span>
            <div>
              <h3>Jordan Davis</h3>
              <small>Demo dispatcher · {run.kitchen.name}</small>
            </div>
          </div>
          <p>Fictional volunteer roster. This workspace is stored on this device.</p>
          {opt(Download, 'Download run JSON', exporting)}
          {opt(CircleHelp, 'Using Relay', () => show('help'))}
          {!draft && opt(RotateCcw, 'Reset demo', () => show('reset'))}
        </>
      )}
      {k === 'help' && (
        <div className="explain">
          <p>
            Relay plans small meal runs from one Portland kitchen. Try the Christmas Eve example or load
            a manifest from Run options.
          </p>
          <h3>1. Check the run</h3>
          <p>
            Dashed lines mark routes at risk. Select a driver to check their stops, or change
            availability in Drivers.
          </p>
          <h3>2. Replan with OpenClaw</h3>
          <p>
            Compare the new routes with the originals. If the fleet falls short, Relay calculates the
            smallest extra load one backup driver could cover.
          </p>
          <h3>3. Decide what to share</h3>
          <p>
            Approval saves the new assignments and prepares copyable driver messages. Nothing is sent
            automatically.
          </p>
          <p>
            Times are planning estimates using offline roads, fixed speeds and three minutes per stop.
            Preview simulates the schedule. Always verify local access and travel conditions.
          </p>
        </div>
      )}
      {k === 'gateway' && (
        <div className="explain">
          <p>
            OpenClaw runs the dispatch tools through a local Gateway. Lobster coordinates the steps and
            pauses for your decision.
          </p>
          {[
            ['relay_inspect', 'Read the roster and identify uncovered stops.'],
            ['relay_plan', 'Search feasible sequences and driver assignments.'],
            ['relay_verify', 'Check capacity, deadlines, shifts and duplicate stops.'],
            ['lobster', 'Wait for the dispatcher to approve or discard.'],
            ['relay_publish', 'Save approved routes and prepare local handoffs.'],
            ['relay_stress', 'Test a further cancellation for each available driver.'],
          ].map(([label, txt]) => (
            <div key={label} className="tool">
              <code>{label}</code>
              <span>{txt}</span>
            </div>
          ))}
          <p>OpenClaw 2026.12.17 · Local workflow · No model key required</p>
          <button className="secondary" onClick={() => go('board')}>
            Refresh connection
          </button>
        </div>
      )}
      {(localError || error) && (
        <p className="error" role="alert">
          {localError || error}
        </p>
      )}
      {busy && <div className="modal-wait">Saving…</div>}
    </Modal>
  )
}
