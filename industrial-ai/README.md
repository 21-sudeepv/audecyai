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

## Dec 11 2026 update: lead generation
- Pages: `/about/`, `/careers/`, `/insights/` with three articles. Old `/about`, `/team`, `/blogs`, `/faq` URLs redirect to them (`_redirects`).
- `assets/site.css` and `assets/site.js`: mobile menu, demo scenario, expandable sections, AI audit form.
- AI audit form posts to `/api/lead` (`functions/api/lead.js` at the repo root, a Cloudflare Pages Function), then opens Calendly (business-audecyai/new-meeting-1) prefilled with name, email and the form summary as answer a1.
- To store leads, bind a D1 database as `LEADS_DB` (create the table with `db/leads.sql`) and/or set `LEAD_WEBHOOK` to a URL that should receive each lead. With neither set, the form still opens Calendly and offers a prefilled email instead.
- Calendly: add a custom question to the event type so the form summary (a1) shows in the booking.
