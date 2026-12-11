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
- AI audit form sends each lead to Web3Forms (access key in `assets/site.js`, form "Audecy AI audit", account business@audecyai.com), which emails it to business@audecyai.com. It then opens Calendly (business-audecyai/new-meeting-1) prefilled with name, email and the form summary as answer a1.
- Calendly: add a custom question to the event type so the form summary (a1) shows in the booking.
