# Audecy NPI Studio

Agentic new product introduction for any industry. Pick an industry, a product and a model,
then take any part through the design process of a real product company:

1. Requirements: product spec turns into part loads; interfaces flow between parts
2. Archive search: 836 sample past designs (2010 to 2025) checked under the new loads: reuse, modify or new
3. CAD design: a Creo style workspace (ribbon, model tree, datums, sketches, revolve, extrude, hole patterns, relations,
   mass properties). The part builds feature by feature, regenerates on every dimension edit, and the design agent
   drives it round by round while the engine runs every check
4. A3 drawing (section, end view, dimensions, fits, title block): PDF, SVG, DXF
   Send to Creo: STEP AP214, STL, a CREOSON build script that sets the dimensions of the family's Creo template part,
   regenerates, saves under the new part number and exports STEP and PDF, and a Creo family table across all models
5. DFM  6. DFA (Boothroyd)  7. Process plan against plant machines  8. Should cost
9. DFMEA, PFMEA, control plan  10. Release gate; released parts join the archive

Coverage: 7 industries, 8 products, 24 models, 111 designable part lines (331 part instances across models),
24 calculation families. Every part of every model solves and passes its checks (tests/solve_all.mjs).

## Host it on a sub domain (Cloudflare Pages, same account as audecyai.com)

Plain static files plus two Pages Functions. No build step.

1. Push this folder to a new GitHub repo (for example `21-sudeepv/audecy-npi-studio`).
2. Cloudflare dashboard > Workers and Pages > Create > Pages > Connect to Git > pick the repo.
   Build command: none. Build output directory: `public`. Functions are picked up from `functions/`.
3. Settings > Variables and Secrets (Production), add as **Secret**:
   - `ANTHROPIC_API_KEY` = your key (or `OPENAI_API_KEY` and `AGENT_PROVIDER=openai`)
   - optional `AGENT_MODEL` (default `claude-sonnet-5-5`, or `gpt-5` for OpenAI)
   - optional `RATE_PER_MIN` (default 30 agent calls per minute per IP)
4. Custom domains > add `npi.audecyai.com`. DNS is already on Cloudflare, so the CNAME is created for you.
5. Recommended: Security > WAF > Rate limiting rule on `/api/agent` (for example 60 requests per minute per IP).

The key never reaches the browser: the page calls `/api/agent`, the function adds the key server side.
Without a key the site still works fully on engine rules; the header shows "Agents offline".

CLI alternative: `npx wrangler pages deploy public --project-name audecy-npi-studio`, then
`npx wrangler pages secret put ANTHROPIC_API_KEY --project-name audecy-npi-studio`.

## Local run

`cd public && python3 -m http.server 8080` (engine only). For agents locally: `npx wrangler pages dev public`
with a `.dev.vars` file holding `ANTHROPIC_API_KEY=...` (never commit it).

## Structure

```
public/index.html          app shell (import map for three.js)
public/js/core/            engine, no browser APIs, runs in Node for tests
  materials.js             material and bearing data
  families.js              24 part families: params, sizing, checks, solids, fits, notes, DFA, FMEA seeds, key characteristics
  catalog.js               industries, products, models, part trees, spec to load mapping
  engine.js                evaluate, solve, product context with part interfaces
  npi.js                   archive, archive search, DFM, plant, process plan, should cost, DFA, FMEA, control plan, gate
  drawing.js               A3 drawing (SVG) and DXF
  geom.js                  geometry kernel, mass, STL
public/js/viewer.js        three.js viewer, section view, STL
public/js/agents.js        10 agents, JSON contracts, engine validation of every agent output
public/js/app.js           UI
functions/api/agent.js     POST /api/agent, server side key, origin check, rate limit, size limits
functions/api/health.js    GET /api/health
tests/                     node tests/solve_all.mjs, node tests/npi_all.mjs, node tests/draw_all.mjs
docs/                      PRD and API notes
```

## Sample data to replace with client data

Archive records, plant machines and rates, material prices, product specifications and spec to load factors.
Drawings carry a draft mark until released; small features (chamfers, seal grooves) use typical proportions.

Audecy AI Technologies Pvt. Ltd., NITK STEP, Surathkal. business@audecyai.com

## Assemblies

`public/js/core/assembly.js` places designed parts together in 3D and checks them as an assembly.
Sixteen assemblies across eleven products:

| Product | Assembly |
| --- | --- |
| Excavator | Front attachment (boom, arm, bucket, links, pins, boom, arm and bucket cylinders); Boom cylinder |
| Truck | Chassis frame (side rails, cross members, hangers, engine mounts, fuel tank) |
| Tractor | Three point linkage and lift; Rear axle final drive |
| Hydraulic cylinder | Complete cylinder with rod end and base end pins and bushes |
| Pump | Bearing frame and rotor |
| Conveyor | Head drive pulley |
| Elevator | Traction machine |
| Drone | Airframe |
| EOT crane | Crane bridge and crab; Crab and hoist |
| Wind turbine | Main shaft drivetrain |
| Railway bogie | Freight bogie; Wheelset |

Each assembly has its own checks (fits, stroke inside the barrel, clearances, function such as lift force,
frame overhang, shaft flexibility, rotor gap), a bill of materials with part numbers, mass, centre of gravity
and a cost roll up. "Design whole assembly" sizes every part, then applies the fix each failing assembly
check names, round by round, until the assembly passes (`resolveAssembly`). Interface sizes carry through:
a stored design follows the parts it mates with.

Gate G5 (Assembly and drawing) shows the assembly in 3D with explode, section and click to open a part,
and exports the A3 assembly drawing (balloons and parts list) as PDF, the assembly as STEP, and the BOM as CSV.

Tests: `node tests/asm_all.mjs` (every assembly, every model) and `node tests/asm_resolve.mjs` (assembly design resolves all).


## Products

Eleven products, three models each: hydraulic crawler excavator, commercial truck, agricultural tractor, welded hydraulic cylinder, end suction pump, troughed belt conveyor, MRL traction elevator, agricultural spraying drone, double girder EOT crane, geared wind turbine, and broad gauge freight wagon bogie. New part families in this release: chassis side rail (cold formed C), excavator bucket (welded) and monobloc rail wheel.
