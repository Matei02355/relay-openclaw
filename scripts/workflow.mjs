import { invoke, pipeline, state } from './gateway.mjs'
import { records } from '../plugin/record.mjs'

const db = records(state)
export async function assignment(action, data = {}) {
  const b = await invoke('relay_board')
  if (action === 'board') return b
  if (data.rev !== b.rev) throw new Error('A newer version is available. Refresh this page.')
  if (action === 'stress') {
    const result = await invoke('relay_stress')
    if (result.rev !== b.rev) throw new Error('Refresh to use the latest run.')
    return { board: await invoke('relay_board'), cases: result.cases }
  }
  if (action === 'plan') {
    if (b.draft) throw new Error('Review the pending proposal first.')
    const result = await invoke('lobster', { action: 'run', pipeline })
    const gate = result.requiresApproval
    const receipt = gate?.items[0]?.details
    if (result.status !== 'needs_approval' || !gate.resumeToken || !receipt?.job)
      throw new Error('Missing approval checkpoint. No routes applied.')
    db.write('checkpoint', { token: gate.resumeToken, job: receipt.job })
    console.log(
      'OpenClaw · relay_inspect → relay_plan → relay_verify → ' + result.status + ' · ' + receipt.job,
    )
    return invoke('relay_board')
  }
  if (action === 'approve' || action === 'dismiss') {
    if (!b.draft || data.job !== b.draft.job) throw new Error('This proposal is no longer active.')
    const gate = db.read('checkpoint')
    if (action === 'approve') {
      if (!b.draft.feasible) throw new Error('All stops must be covered to approve.')
      if (gate?.job !== data.job)
        throw new Error('The saved checkpoint was lost. Discard this proposal and replan.')
      db.write('consent', { rev: b.rev, job: gate.job, expires: Date.now() + 30000 })
      try {
        const result = await invoke('lobster', { action: 'resume', token: gate.token, approve: true })
        if (result.status !== 'ok' || result.output[0]?.details?.job !== gate.job)
          throw new Error('No matching publication receipt. Reload to check the run.')
        console.log('OpenClaw · approved → relay_publish · ' + gate.job)
        db.clear('checkpoint')
      } finally {
        db.clear('consent')
      }
      return invoke('relay_board')
    }
    if (gate?.job === data.job) {
      await invoke('lobster', { action: 'resume', token: gate.token, approve: false }).catch((e) =>
        console.warn('Discarding orphaned proposal:', e.message),
      )
    }
    db.clear('checkpoint')
    db.clear('consent')
    return invoke('relay_edit', { action: 'dismiss', rev: b.rev })
  }
  if (b.draft) throw new Error('Review the open proposal first.')
  if (action === 'update') return invoke('relay_edit', { action, rev: b.rev, run: data.run })
  if (action === 'reset') return invoke('relay_edit', { action, rev: b.rev })
  throw new Error('Unknown action.')
}
