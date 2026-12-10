# Audecy AI website, industrial AI redesign (Dec 2026)

Static single page site. No build step.

- `index.html` : the page (hero with 3D wind turbine digital twin, client logos, capabilities, custom solutions, plant monitoring screen, live pump demo, how it works, industries, deployment, contact)
- `assets/` : Three.js r147, RoomEnvironment, `audecy-twin.js` (turbine and pump 3D scenes), client logos
- `_headers` : long cache for `/assets/*`

## Deploy (Cloudflare Pages)

- Project name: `audecy-industrial-ai`
- Production branch: `industrial-ai-redesign`
- Framework preset: None
- Build command: (leave empty)
- Build output directory: `industrial-ai`

The live demo button links to https://pumppdm.audecyai.com (separate Worker).
Also includes /privacy-policy/ and /terms-and-conditions/ pages.
The previous Next.js site lives in `audecy.ai/` and is unchanged.
