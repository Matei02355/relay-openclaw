# Planning, verification and attribution

## Why search the whole run?

Suppose a volunteer with three stops cancels. Appending all three deliveries to the closest remaining car can exceed its load. Inserting a single delivery before an existing one can also make the existing promise late. Relay considers changes to the complete fleet, with a specific preference for keeping existing relationships intact.

### Travel

[The extractor](../scripts/extract.py) turns local OpenStreetMap ways into a directed network. Road class determines a fixed speed estimate. One-way edges are directional. [The router](../plugin/roads.mjs) snaps to named intersections, runs Dijkstra from each location, keeps the fastest road path between each ordered pair, and rounds each leg up to the next whole minute. The route and the estimate use the same path.

### Exact optimization within the model

1. For a visited set and final stop, keep the earliest feasible completion time and its predecessor. Each stop adds the directed travel time and three minutes to unload. Drop an extension if it exceeds the delivery deadline. With one departure time, no opening times, and static travel durations, a later finish in the same state cannot improve a continuation.
2. For each available driver, try disjoint feasible subsets that fit the vehicle and its shift. An empty subset is allowed. Keep the best cost for every covered set.
3. Rank by meals covered, then number of stops, then fewest stops moved away from an available driver, then total route minutes. The move penalty is one greater than all shift lengths combined. A minute saved can never displace the higher-priority goal.
4. Reconstruct the assignments. A separate verifier accounts for all stop IDs, including those explicitly uncovered. It recomputes quantities, finish times, capacity, shift length and deadlines. An uncovered stop always blocks approval.
5. For a failed case, enumerate reachable partial-coverage sets. If their complement fits a single route, minimize its meal count, then its duration. The stress test inserts the proposed standby capacity and shift into that scenario and requires a complete plan. The displayed all-case recommendation takes both maxima across single cancellations. It offers no guarantee for simultaneous cancellations.

Time is bounded by O(n² 2ⁿ + d 3ⁿ) after street routing, for n stops and d drivers. The 13-stop limit keeps retries interactive. Counts shown in Activity include partial assignments and extension attempts. They do not measure unique full plans or claim time saved.

### Example output

The fixed Christmas Eve fixture yields 101 combined driver minutes, including unloading, with no change of driver for the nine already covered stops. The board uses local Portland time. Activity records use the computer clock.

| New driver | Newly covered stop | Meals | Arrival | Finish | Deadline |
| --- | --- | ---: | --- | --- | --- |
| Maya | Eliot Commons | 12 | 4:35 PM | 4:38 PM | 4:54 PM |
| Daniel | Grant Park Hall | 14 | 5:00 PM | 5:03 PM | 5:24 PM |
| Sofia | Irvington House | 16 | 5:04 PM | 5:07 PM | 5:10 PM |

The verified loads are 56 of 58, 52 of 58 and 60 of 60. The last delivery has three minutes of margin. With Sofia also unavailable, the largest feasible partial plan covers 116 meals. A volunteer carrying 52 meals can deliver to Buckman Center, Hawthorne House and South Waterfront in 24 modeled minutes if the other routes are rebalanced.

### Approval boundary

The Gateway executes the plugin with a local state directory. The server serializes web actions. Lobster stores a continuation after verification. The local server saves its opaque token separately from the browser-facing draft. The review carries a run revision and a job identifier. Only a matching approval from the UI creates a short-lived consent record and requests a positive resume. Publication checks that record and replays constraints before saving routes, revision and drafts together via file replacement. Retrying an old job cannot approve a different one. A failed or orphaned checkpoint can be discarded and planned again.

The approval mechanism prevents accidental commits and stale UI decisions within the app. Administrators and local software with filesystem access can alter the saved state. The project makes no NVIDIA OpenShell claim.

## Map data

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The Portland extract was obtained via [BBBike](https://download.bbbike.org/osm/bbbike/Portland/) on December 22, 2026. The derived databases in `plugin/data/network.json.gz` and `public/portland.json.gz` are distributed under ODbL 1.0. The source and derived data have no warranty. Businesses, destinations and volunteers in the fixtures are fictional.

The application includes both derived data files. For an optional refresh, download the Portland PBF from BBBike and run the extractor with [uv](https://docs.astral.sh/uv/).

```sh
uv run scripts/extract.py Portland.osm.pbf
```

The script clips central Portland to a square with half-width 10.8 km. It rebuilds the Willamette River shoreline from relation 215160 where the city extract cuts its parent polygon. Updating the source can change vertex numbers, path estimates, test expectations and the preferred plan. Start a new state directory after replacing the graph.

## Credits and disclosure

- [OpenClaw](https://github.com/openclaw/openclaw) and its [Lobster workflow engine](https://github.com/openclaw/lobster) provide tool execution and resumable approvals. The host and plugin are pinned to 2026.12.17. See the [tool plugin documentation](https://docs.openclaw.ai/plugins/agent-tools).
- [Node.js](https://nodejs.org/), [React](https://react.dev/), [Vite](https://vite.dev/), [Lucide](https://lucide.dev/), [Inter](https://rsms.me/inter/) and [Manrope](https://github.com/sharanda/manrope) via [Fontsource](https://fontsource.org/), plus [Playwright](https://playwright.dev/) and [Prettier](https://prettier.io/). The package lock records versions and transitive dependencies. The optional extractor uses [pyosmium](https://osmcode.org/pyosmium/) and [Shapely](https://shapely.readthedocs.io/).
- OpenAI Codex assisted with implementation, tests, write-up and video production. OpenAI image generation made the [fictional avatar sheet](../public/crew.jpg). See the [prompt](portraits.md).
- The demo is a screen recording of the running local application with scripted pointer actions, editorial zooms and captions. The synthetic voice is [Supertone Supertonic 3](https://huggingface.co/Supertone/supertonic-3), preset F1. The capture and production used Google Chrome, Playwright, [Canvas](https://github.com/Brooooooklyn/canvas) and [FFmpeg](https://ffmpeg.org/). A local Whisper transcription helped check narration. The app has no inference or paid API requirement.
