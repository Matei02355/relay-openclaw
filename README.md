# Relay

**When a volunteer cancels, which meals still have a ride?**

Relay is a local dispatch board for small community kitchens. A dispatcher can repair a delivery plan, compare the proposed routes with the originals, approve handoffs, and test what would happen if another driver dropped out. It runs a native OpenClaw plugin through a real Gateway with a resumable Lobster workflow.

[Watch the 67-second demo](https://matei02355.github.io/relay-openclaw/) · [Read the transcript](submission/Relay-demo.srt) · [Inspect the workflow](scripts/gateway.mjs) · [Read the planner](plugin/planner.mjs)

[![Portland meal routes after a volunteer cancels, with 42 meals awaiting reassignment](docs/dispatch.jpg)](https://matei02355.github.io/relay-openclaw/)

## Start locally

Use Node.js 26.15.1 and npm 11.20 or another compatible npm release. Node 26.15.1 is pinned in `.nvmrc` and installed as a local development dependency. Allow about 1 GB for dependencies. The first install needs internet access.

```sh
npm ci
npm start
```

Open [Relay on this computer](http://127.0.0.1:4173) when the terminal prints “Relay is ready”. Allow a minute for a cold Gateway start. The application opens with fictional data. No sign-in, cloud model, map key, Docker, or global OpenClaw installation is needed. Stop both processes with Ctrl+C.

On macOS, you can also double-click `Relay.command` in the project folder. It opens the board once the server is ready. Keep the Terminal window open while you work.

## Try it in a minute

1. **Dispatch** shows the Christmas Eve run. Alex canceled, leaving 42 of 168 meals on a route with no driver. Select a driver, stop or map label to inspect the details.
2. Choose **Replan with OpenClaw**. Open **Activity** to see the tools involved. Reload the page or restart the app. The proposal should still be there.
3. Switch between **Before** and **Proposed**. Only three stops change drivers. Every delivery has at least three minutes of margin in the timing model.
4. Choose **Approve routes**, then **View handoffs**. Check the three individual pickup lists. Copy one or download them together. Relay sends nothing to volunteers.
5. In **Stress test**, choose **Test cancellations**. A standby driver able to take 52 meals for 24 minutes could cover any single remaining cancellation. Select Sofia to see one such route. The approved manifest stays unchanged.
6. In **Dispatch**, use the three-dot menu next to the run name to restore the demo. To force a blocked plan, import [two-cancellations.json](examples/two-cancellations.json), then replan. Try **Add backup driver** and enter a fictional name. Run the planner again.

On smaller screens, **Map** and **Run** switch views. On desktop, press Cmd+K or Ctrl+K to search by driver, stop or intersection. The play button animates a schedule estimate. It does not track real people.

## Where OpenClaw runs

The web server starts a separate loopback Gateway with the checked-in [plugin](plugin/index.mjs) and the official [Lobster plugin](https://docs.openclaw.ai/tools/lobster). It passes a fixed pipeline through the [Gateway tool API](https://docs.openclaw.ai/gateway/tools-invoke-http-api). Each `openclaw.invoke` step calls the next registered tool with the preceding result. The browser never supplies a pipeline or sees the Gateway token or Lobster resume token.

| Stage | Work performed |
| --- | --- |
| `relay_board` and `relay_edit` | Read or validate the current roster, street locations and run revision. |
| `relay_inspect` | Identify uncovered stops and bind the job to this revision. |
| `relay_plan` | Search feasible visit sequences and assign disjoint sets of stops to drivers. |
| `relay_verify` | Reconstruct the schedule from the original records, check coverage, capacity, shift lengths and deadlines, then stage a proposal. |
| Lobster `approve` | Persist the continuation and pause. A decline leaves the active routes alone. An incomplete proposal cannot be approved. |
| `relay_publish` | Check the revision and the matching short-lived dispatcher consent again. Apply a complete plan and prepare local handoffs. |
| `relay_stress` | Run one counterfactual per available driver and verify any standby recommendation by solving again. |

The optimization is deterministic. Language models make no routing decisions. The included [OpenClaw skill](plugin/skills/relay/SKILL.md) and read-only `/relay` command describe an optional status surface for a configured chat host. The demo profile has no messaging channels. You can inspect the integration without setting one up.

## Testing

```sh
npm test
npm run test:gateway
npm run test:browser
```

The first command checks the solver against exhaustive enumeration on 100 small fleets, plus directed paths, constraint violations, input validation, approval replay and standby sizing. The second runs the actual Gateway in a temporary state directory and restarts it mid-approval. The last includes the Gateway test and drives desktop and phone layouts in installed Google Chrome via Playwright. Test data is separate from the working run.

Use `npm run dev` to rebuild the client on edits. Refresh the browser to see changes. Restart for plugin edits.

## Bring a run

Start from [evening-run.json](examples/evening-run.json) or choose **Download run JSON** from the run menu. Use **Import run JSON** to replace the working manifest after reviewing the confirmation. The board also lets you edit driver availability, loads, shift limits, departure, stop names, quantities and deadlines. Click **Add stop** and pick a street to create an unassigned delivery.

- One kitchen, 1–13 stops and 1–6 drivers. All vehicles leave together. Stops are indivisible. A vehicle finishes at its final stop.
- `start` is minutes after local midnight. `due` and `end` are minutes after departure, up to 240 and within that date. `cap` is meal capacity. `ids` are zero-based stop indices in visit order.
- `xy` is measured in metres relative to Portland at longitude −122.662 and latitude 45.524. Use `x = round((lon + 122.662) * 78100)` and `y = round((45.524 - lat) * 111132)`. Locations snap to a distinct named intersection within 300 m. Imported computed addresses and vertex IDs are rebuilt.
- Use fictional or authorized data. Export a copy first. Edits invalidate previous handoffs. Reset replaces this local run and its history.

## Limits and operations

These are planning estimates. The local road extract models one-way streets and selected access tags. It omits turn restrictions, live traffic, dynamic closures, parking, loading variability and a return trip. Confirm actual access, addresses, volunteer availability and travel time before relying on a plan. The human dispatcher remains responsible for contacting people.

This is a single-operator local prototype. The UI has no user authentication. Keep the ports on loopback. The app writes to `.relay/`, including manifests, approval checkpoints, logs and drafts. Do not share that directory. The supplied launcher does not use a personal OpenClaw profile. The UI defaults to port 4173 and the Gateway to 19642. Set `PORT` or `RELAY_GATEWAY_PORT` to change them. If startup fails, check `.relay/gateway.log`. Use a separate empty directory for any custom `RELAY_HOME`.

The routing data and fonts ship locally. OpenClaw itself can perform background catalog checks. The December 22 dependency audit reported 13 moderate and 4 high findings in the dependency tree, originating in the npm CLI bundle pulled in by OpenClaw. Treat this as a local demo and review updates before deployment.

Read [the algorithm and data notes](docs/design.md) for precise guarantees, assumptions, attribution and build credits. [Download the narrated demo and captions](https://github.com/Matei02355/relay-openclaw/releases/tag/v1.0.0) for offline viewing.
