import { definePluginEntry } from 'openclaw/plugin-sdk/plugin-entry'
import { dispatcher } from './dispatch.mjs'

const descriptions = {
  relay_board: 'Read the meal run, availability, deadlines and open dispatch proposal.',
  relay_edit:
    'Replace the working manifest, dismiss a proposal or reset demo data. Requires the current revision.',
  relay_inspect: 'Begin a dispatch review. Identify at-risk stops and bind the run revision.',
  relay_plan: 'Compute a deadline-constrained fleet assignment for the preceding inspection.',
  relay_verify: 'Replay an assignment against the original manifest and open it for review.',
  relay_stress:
    'Check the remaining fleet against every single driver cancellation and size a standby vehicle.',
  relay_publish:
    'Apply a verified route set after a dispatcher has approved the matching Lobster checkpoint.',
}
const dictionary = { type: 'object', additionalProperties: true }
export default definePluginEntry({
  id: 'relay',
  name: 'Relay',
  description: 'Replan meal deliveries with operator approval.',
  register(api) {
    const ops = dispatcher(process.env.RELAY_HOME || api.runtime.state.resolveStateDir())
    for (const [name, description] of Object.entries(descriptions)) {
      const edit = name === 'relay_edit'
      const chained = ['relay_plan', 'relay_verify', 'relay_publish'].includes(name)
      const properties = {
        action: { type: 'string' },
        ...(edit ? { rev: { type: 'integer' }, run: dictionary } : {}),
        ...(chained ? { item: dictionary } : {}),
      }
      api.registerTool({
        name,
        description,
        label: name,
        parameters: {
          type: 'object',
          properties,
          required: edit ? ['action', 'rev'] : chained ? ['item'] : [],
          additionalProperties: false,
        },
        async execute(_id, args) {
          const details = ops[name](args)
          const summary = details.run
            ? {
                rev: details.rev,
                meals: details.total,
                atRisk: details.atRisk,
                awaitingReview: !!details.draft,
              }
            : details
          return { content: [{ type: 'text', text: JSON.stringify(summary) }], details }
        },
      })
    }
    api.registerCommand({
      name: 'relay',
      description: 'Check meal coverage for the current run',
      requireAuth: true,
      handler() {
        const { run, total, atRisk, draft } = ops.relay_board()
        return {
          text: `${run.title} · ${run.date}\n${total - atRisk}/${total} meals covered · ${run.stops.length} stops\n${draft ? (draft.feasible ? 'Dispatch approval pending.' : 'Backup needed.') : atRisk ? 'Open Relay to replan.' : 'All stops covered.'}`,
        }
      },
    })
  },
})
