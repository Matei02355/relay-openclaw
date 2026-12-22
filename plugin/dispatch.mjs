import { randomUUID } from 'node:crypto'
import { records } from './record.mjs'
import { demo } from './demo.mjs'
import { getMatrix } from './roads.mjs'
import { normalize, handoff } from './manifest.mjs'
import { inspect, solve, route, verify, stress } from './planner.mjs'

export function dispatcher(dir) {
  const db = records(dir)
  function save(s) {
    db.write('dispatch', s)
  }
  function note(s, tool, title, body = '') {
    s.history.unshift({ id: randomUUID(), time: Date.now(), rev: s.rev, tool, title, body })
    s.history.length = Math.min(150, s.history.length)
  }
  function fresh(rev = 1) {
    const s = { rev, run: demo(), history: [], draft: null, approved: null }
    note(s, 'relay_board', 'Christmas Eve run loaded', 'Rose City Kitchen · 12 stops · 168 meals')
    note(s, 'demo', 'Alex Morgan canceled', 'Three stops need coverage before departure.')
    save(s)
    return s
  }
  function load() {
    return db.read('dispatch') ?? fresh()
  }
  function check(s, rev) {
    if (rev !== s.rev) throw new Error('The run changed. Refresh and replan.')
  }
  function board(s) {
    const { run, draft } = s
    const m = getMatrix(run)
    return {
      ...s,
      ...inspect(run, m, true),
      draft: draft && {
        ...draft,
        routes: draft.assignments.map((ids, i) => route(run, m, run.drivers[i], ids, true)),
      },
    }
  }
  return {
    relay_board() {
      return board(load())
    },
    relay_edit({ rev, action, run }) {
      const s = load()
      check(s, rev)
      if (action === 'reset') return board(fresh(rev + 1))
      if (action === 'dismiss') {
        note(s, 'lobster', 'Proposal discarded', 'The active manifest was left unchanged.')
        s.draft = null
      } else if (action === 'update') {
        if (s.draft) throw new Error('Discard the open proposal before making changes.')
        let next
        // Return only data-validation errors to the dispatcher. The Gateway
        // intentionally hides unexpected exceptions from HTTP callers.
        try {
          next = normalize(run)
          getMatrix(next)
        } catch (error) {
          return {
            rejected: error instanceof TypeError ? 'Check the run JSON structure.' : error.message,
          }
        }
        const changed = next.drivers.filter((d, i) => d.active !== s.run.drivers[i]?.active)
        s.rev++
        s.run = next
        s.approved = null
        note(
          s,
          'relay_edit',
          changed.length === 1
            ? changed[0].name + (changed[0].active ? ' is available' : ' canceled')
            : 'Run updated',
          next.drivers.filter((d) => d.active).length +
            ' available drivers · ' +
            next.stops.length +
            ' stops',
        )
      } else throw new Error('Unknown edit.')
      save(s)
      return board(s)
    },
    relay_stress() {
      const s = load()
      const cases = stress(s.run, getMatrix(s.run))
      note(
        s,
        'relay_stress',
        'Tested single cancellations',
        cases.length + ' scenarios checked. The manifest stayed unchanged.',
      )
      save(s)
      return { rev: s.rev, cases }
    },
    relay_inspect() {
      const s = load()
      if (s.draft) throw new Error('Already awaiting review.')
      const info = inspect(s.run, getMatrix(s.run))
      const context = { rev: s.rev, atRisk: info.atRisk, risk: info.risk, job: randomUUID() }
      note(
        s,
        'relay_inspect',
        'Checked the dispatch board',
        info.atRisk + ' meals at risk across ' + info.risk.length + ' stops.',
      )
      save(s)
      return context
    },
    relay_plan({ item }) {
      const s = load(),
        context = item.details
      check(s, context.rev)
      const proposal = solve(s.run, getMatrix(s.run))
      note(
        s,
        'relay_plan',
        'Compared route assignments',
        'Checked ' +
          proposal.checked.toLocaleString('en-US') +
          ' route extensions and ' +
          proposal.combinations.toLocaleString('en-US') +
          ' ways to combine routes across the fleet.',
      )
      save(s)
      return { ...context, proposal }
    },
    relay_verify({ item }) {
      const s = load(),
        { job, rev, proposal, atRisk } = item.details
      check(s, rev)
      if (s.draft) throw new Error('Already awaiting review.')
      const plan = verify(s.run, getMatrix(s.run), proposal)
      s.draft = { ...plan, job, rev, atRisk }
      note(
        s,
        'relay_verify',
        plan.feasible ? 'All deliveries verified' : 'Coverage gap detected',
        plan.feasible
          ? 'Every stop is covered once. Loads, shifts and deadlines pass.'
          : 'At least ' + plan.missedMeals + ' meals still need coverage. Approval blocked.',
      )
      save(s)
      return { job, rev, feasible: plan.feasible, changes: plan.changes, missed: plan.missed }
    },
    relay_publish({ item }) {
      const s = load(),
        { job, rev } = item.details
      check(s, rev)
      const ticket = db.read('consent')
      if (
        !s.draft ||
        s.draft.job !== job ||
        !ticket ||
        ticket.job !== job ||
        ticket.rev !== rev ||
        ticket.expires < Date.now()
      )
        throw new Error('An explicit approval for this proposal is required.')
      const { run, draft } = s,
        matrix = getMatrix(run)
      if (!verify(run, matrix, draft).feasible) throw new Error('Incomplete plans cannot be applied.')
      db.clear('consent')
      const messages = []
      for (const [i, d] of run.drivers.entries()) {
        d.ids = draft.assignments[i]
        if (!d.active) continue
        if (d.ids.length) {
          const text = handoff(run, d, route(run, matrix, d, d.ids))
          messages.push({ driver: i, text })
        } else if (draft.affected.includes(i))
          messages.push({
            driver: i,
            text: `Hi ${d.name}, your ${run.date} route has been covered. No pickup needed. Thank you!`,
          })
      }
      s.rev++
      s.approved = { job, messages, atRisk: draft.atRisk, changes: draft.changes, time: Date.now() }
      s.draft = null
      note(
        s,
        'relay_publish',
        'Routes approved',
        messages.length + ' handoffs prepared locally. No messages sent.',
      )
      save(s)
      return { job, rev: s.rev, drafts: messages.length }
    },
  }
}
