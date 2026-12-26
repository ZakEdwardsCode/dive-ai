<h1 align="center">Dive</h1>

<p align="center"><a href="https://dive-ai-9h5rq2-preview.freebuff.site"><img src="docs/images/banner.webp" alt="A prompt crossing the globe in Dive" width="100%"></a></p>

<p align="center"><b>An AI chat that shows you where your question goes.</b></p>

<p align="center"><a href="https://dive-ai-9h5rq2-preview.freebuff.site">▶ Try it</a> &nbsp;·&nbsp; runs in demo mode without a key</p>

Every answer from an AI has been on a journey. Dive draws it: out of your router, across the world, under the sea, into a GPU hall and home again. The answer lands in the chat when the light gets back.

## One question, start to finish

| | |
|---|---|
| <img src="docs/images/backbone.webp" alt="1. Across the backbone."> | <img src="docs/images/undersea.webp" alt="2. Under the sea."> |
| **1. Across the backbone.** The prompt leaves home on the long-haul network. | **2. Under the sea.** A lit cable, only when the route really crosses water. |
| <img src="docs/images/compute.webp" alt="3. Into the GPU hall."> | <img src="docs/images/homeward.webp" alt="4. Homeward."> |
| **3. Into the GPU hall.** The racks wake up. The hall changes to suit your question. | **4. Homeward.** The answer comes back the way it went. |
| <img src="docs/images/arrival.webp" alt="5. Back through your router."> | <img src="docs/images/answer.webp" alt="6. In the chat."> |
| **5. Back through your router.** The first words arrive. | **6. In the chat.** A normal, calm chat app, with history and follow-ups. |

The scenes are live 3-D, not video. Routes and energy figures are modelled for illustration, and [the app says so](#what-is-real-and-what-is-modeled).

## What is in the box

- **A quiet, light chat shell** — white canvas, warm-gray sidebar, near-black text and one sea-green accent. The brand is a simple wave mark and lowercase “dive”. No gradients, glows or noise.
- **A cinematic passage overlay** — the over-the-top part happens only while your prompt is in transit: a seven-stage WebGL story with a dark sky, serif captions, live telemetry and playback controls.
- **Prompt-adaptive visuals.** A small on-device engine reads every prompt, not just a few samples: it classifies the domain, extracts the subject, keywords and intent, and builds a short brief. That brief picks the campus, the palette (accent, secondary, deep sea and sky), the motion energy and a procedural GPU-hall motif (`signal`, `code`, `orbit`, `ticker`, `ink`, `trail` or `tide`). The overlay shows the brief as chips (for example `Travel · plan` with `quiet`, `weekend`, `Kyoto`) and the caption quotes the subject.
- **A route that fits your location** — exact GPS, a searched town or postcode, or an approximate region. An undersea leg appears only when the modeled route crosses water.
- **Seven stages**, rendered live with React Three Fiber (the undersea act and its two return stages are skipped when the modeled route is overland):
  1. **Departure** — your router and home edge wake up.
  2. **Backbone** — the prompt rides the long-haul globe.
  3. **Undersea** — a lit fiber crosses the seabed with repeaters pulsing along it.
  4. **Compute** — the camera sweeps in over the campus, then cuts into the GPU hall where racks ignite, a prompt motif glows above the hero rack, coolant columns bubble and steam lifts off the hot aisle.
  5. **Homeward** — the light turns warm and retraces the seabed cable toward the coast.
  6. **Return** — the warm packet crosses the globe homebound.
  7. **Arrival** — the packet lands on your router while the answer card previews the stream. When the passage closes, the finished answer is revealed in chat.
- **Playback controls** — 1× / 2× speed, skip button, `Esc` to skip, replay any finished passage from its route card.
- **Location that actually works** — the location dialog is compact with a fixed footer, so the main action is never cut off. Choose **Use my current location** (browser GPS, reverse-geocoded to a place name), search for a town or postcode, or use an approximate region. If permission was blocked on iPhone, the dialog explains how to turn it back on in Safari and still lets you search.
- **Explicit consent** — a required checkbox confirms that the route, campus and water figures are illustrative before the first passage launches. Your choice is remembered; change it any time from the top bar or sidebar.
- **Honest labels everywhere** — the HUD says `Modeled`, the route card says `modeled route`, and the footer reads “Illustrative route and telemetry · not live network data”. The **What’s real, and what’s modeled** dialog spells out the difference.
- **Graceful fallbacks** — a 2D animated backdrop if WebGL is unavailable; a client error boundary around the scene; demo answers when no AI key is set or the provider is unreachable.
- **Local-first history** — conversations, departure point and consent live in `localStorage`. No account, no database, no analytics.
- **Demo mode built in** — four fully written passages work with zero configuration: the 2027 F1 calendar, how fiber optics carry a message, a quiet weekend in Kyoto and why the ocean glows at night. Other prompts in demo mode get an honest in-voice reply pointing to the four samples.

## More screens

<details>
<summary>Show the chat, location and phone screens</summary>

| Welcome | Chat with route card |
| --- | --- |
| ![Welcome screen](docs/shots/welcome.webp) | ![Chat view](docs/shots/chat.webp) |

| Exact location result (mobile) | Adaptive arrival overlay (haiku) |
| --- | --- |
| ![Location dialog with exact place](docs/shots/location.webp) | ![Arrival overlay with prompt chips](docs/shots/arrival.webp) |

| Homeward across the seabed | Route details expanded |
| --- | --- |
| ![Homeward ocean scene for a science prompt](docs/shots/ocean.webp) | ![Route card details](docs/shots/details.webp) |

| What’s real, and what’s modeled |
| --- |
| ![About dialog](docs/shots/about.webp) |

| Mobile welcome | Mobile passage | Mobile menu |
| --- | --- | --- |
| <img src="docs/shots/mobile-welcome.webp" width="230" alt="Mobile welcome screen" /> | <img src="docs/shots/mobile-passage.webp" width="230" alt="Mobile passage overlay" /> | <img src="docs/shots/mobile-menu.webp" width="230" alt="Mobile chat drawer" /> |

</details>

---

## Quick start

Requirements: **Node.js 20.9 or newer** and npm.

```bash
npm install
cp .env.example .env.local   # optional: add BASETEN_API_KEY for live answers
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Without `BASETEN_API_KEY`, Dive runs in **Demo mode**. The four suggested prompts return complete curated answers, and the UI marks them `Demo answer`. Every journey still plays in full.

### Turn on live AI with Baseten

Dive calls [Baseten Model APIs](https://docs.baseten.co/inference/model-apis/overview), which are OpenAI-compatible. Requests go through the server route only; the key never reaches the browser.

1. Create a Baseten account and an API key.
2. Add the key to `.env.local`:

   ```bash
   BASETEN_API_KEY=your_key_here
   ```

3. Restart `npm run dev`.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `BASETEN_API_KEY` | No (enables live AI) | — | Server-side bearer token for Baseten. Without it, Dive streams curated demo answers. |
| `BASETEN_MODEL_ID` | No | `deepseek-ai/DeepSeek-V4.1-Flash-1017` | Any chat model slug offered by Baseten Model APIs. |
| `BASETEN_API_URL` | No | `https://inference.baseten.co/v1` | OpenAI-compatible base URL. Dive appends `/chat/completions`. |
| `NEXT_PUBLIC_SITE_URL` | No | `http://localhost:3000` | Public origin of your deployment, used to resolve the Open Graph / Twitter image (`/og.jpg`). |

Default endpoint: `POST https://inference.baseten.co/v1/chat/completions`, `stream: true`. Check Baseten’s [supported models table](https://docs.baseten.co/inference/model-apis/overview) for current slugs — the default, `deepseek-ai/DeepSeek-V4.1-Flash-1017`, is the recommended slug as of December 2026.

If the provider returns an error, times out or is unreachable, `/api/chat` falls back to the demo library for that prompt and labels it honestly (`Demo · AI provider unavailable`). An interrupted live stream sends an error event that the chat shows in place, without discarding text already received.

### Other commands

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint (flat config)
npm run build       # production build
npm run start       # serve the production build on port 3000
```

---

## How a passage is chosen

Dive does not randomise the show. For every submitted prompt, `src/lib/prompt.ts` and `src/lib/passage.ts` build a deterministic model from the exact prompt and your departure point:

1. **Read the prompt.** A weighted classifier picks a domain — live events, code & reasoning, travel & culture, science & climate, money & markets, creative, or general. It also extracts the subject, up to a few keywords and the intent (`check`, `fix`, `explain`, `plan`, `create`, `ask` …), and writes a short brief.
2. **Pick a campus.** Each domain prefers its home campus; regional hints in the prompt can pull toward a nearer one in the same region.
3. **Style the passage.** The campus, domain and a prompt seed set the palette (accent, accent-soft, secondary, deep sea and sky), the energy of motion, a variation value and one of seven GPU-hall motifs: `signal` (pulse rings), `code` (syntax columns), `orbit` (science rings), `ticker` (market trace), `ink` (creative stroke), `trail` (travel route) or `tide` (general). These colours and the motif carry through the globe, ocean, compute and homeward acts.
4. **Build the route.** Origin and campus are placed on the globe. An undersea act appears only when the model decides the path crosses ocean, using one of several illustrative cable archetypes with a chosen depth, repeater count and fiber pair count.
5. **Set the passage.** Stages are timed from a fixed score: departure, backbone, undersea (when present), compute, return ocean, return backbone, arrival. The total runs roughly 15–19 seconds at 1×. Every stage caption quotes the extracted subject or keywords instead of generic copy.
6. **Score the compute hall.** Racks, active GPUs, PUE, coolant temperature, water use and energy are derived from a per-campus model scaled by prompt energy and answer length, so the HUD and the answer’s route card always agree.

### The six campuses

All six campuses, their names, cooling systems, cable names and figures are **fictional but grounded** in real places and plausible infrastructure. They are not real facilities and are not claimed to be.

| Campus | City | Focus | Modeled cooling loop |
| --- | --- | --- | --- |
| Pacific Compute Campus | Quincy, WA, USA | Live events & fresh facts | Columbia Basin canal water; dry air + closed loop |
| Atlantic Reasoning Campus | Ashburn, VA, USA | Code & reasoning | Potomac basin closed loop + outside-air economizers |
| Liffey Compute Campus | Dublin, Ireland | Money & markets | Irish Sea sealed cooling loop + coastal air |
| Pacific Rim Campus | Inzai, Chiba, Japan | Travel, culture & design | Chiba aquifer / rainwater recovery, air-cooled halls |
| Equatorial Science Campus | Jurong, Singapore | Science, climate & long context | NEWater closed loop + district cooling |
| Mata Atlântica Studio | São Paulo, Brazil | Creative work | Guarapiranga greywater loop + highland air |

The compute halls use these friendly names; the overlay and route card always mark them as modeled. Geography (where a city is, how far it is, whether a path crosses an ocean) is real; which campus serves a prompt, the cable it rides and everything shown about that facility are part of the model.

---

## What is real, and what is modeled

Dive tries to be precise about its own fiction. The same distinction appears in the in-app **What’s real, and what’s modeled** dialog and in the required consent checkbox.

| Real | Modeled / illustrative |
| --- | --- |
| Your prompt and the AI’s answer (live mode) | Which campus answers, its name, location and facilities |
| The answer streaming into chat, live | Cable names, exact path, depth, repeater count, fiber pairs and capacity |
| Elapsed passage time | Network latency, routing and round-trip figures |
| Approximate token count and straight-line distance | Water use, energy, PUE and coolant temperature figures |
| Light-in-fiber transit estimate | The GPU hall animation, the motif and the “token = heat = bubbles” visual metaphor |
| Your starting point (exact GPS, searched place or approximate region) | Any implication that a real packet followed that path |

- In **Demo mode**, answers are curated sample text, not model output. They are labelled `Demo answer`.
- In **live mode**, your messages go to your configured AI provider (Baseten by default) — not to the pictured campus. Dive is an AI wrapper, not an internet provider.
- The passage is a short film about how an answer *might* travel. It is not a network monitor, and no live telemetry is collected or displayed.

---

## Privacy and location

- **No accounts, no database, no analytics.** Conversations, active conversation, departure point and consent timestamp are stored only in your browser under `dive.conversations.v1`, `dive.location.v1` and `dive.active.v1`.
- **Exact location** asks the browser for geolocation permission. Dive uses a network-based fix (not high-accuracy GPS) so it resolves quickly indoors, with a 10-second timeout. To turn coordinates into a readable place name, the browser sends them to this app’s `/api/place` route, which reverse-geocodes them with OpenStreetMap Nominatim. The returned label, region and reported accuracy are saved locally; raw coordinates never go to the AI provider.
- **Search by town or postcode** sends the typed text to `/api/place`, which queries OpenStreetMap Nominatim and returns up to seven matching places. Choose one to use it as your starting point. Geocoding data © OpenStreetMap contributors, available under the ODbL.
- **Approximate region** stays coarse: it reads the country code from `/cdn-cgi/trace` (available on Cloudflare-fronted deployments; optional), then asks `/api/locate?cc=…` for a representative city from `src/lib/cities.ts`. If neither is available, it falls back to the demo origin, **Bristol, UK**, labelled `Demo origin`.
- **If exact location is blocked**, the dialog gives the iPhone Safari path (Settings → Privacy & Security → Location Services → Safari Websites) and keeps both search and the approximate option available. You can change your choice any time from the location pill in the top bar or sidebar.
- **Consent first.** Before the first passage, the location dialog requires an explicit checkbox confirming the modeled nature of the journey. Nothing launches without it.
- **`/api/place` is a small proxy**: it sends a descriptive `User-Agent`, spaces outgoing Nominatim requests to respect the public usage policy, caches successful responses for 24 hours in memory, and only accepts valid coordinates or short search strings.
- In live mode, the last 16 messages of the active conversation (each trimmed to 6,000 characters) are sent to your configured AI provider to generate the answer. In demo mode, prompts never leave your server.

---

## Architecture

```
src/
├─ app/
│  ├─ api/
│  │  ├─ chat/route.ts        NDJSON stream: validation → Baseten SSE proxy or demo library
│  │  ├─ locate/route.ts      country code → representative city, else demo origin
│  │  └─ place/route.ts       Nominatim proxy: reverse geocode + town/postcode search
│  ├─ globals.css             shell tokens, resets, base typography
│  ├─ icon.svg                favicon
│  ├─ layout.tsx              fonts, metadata, Open Graph image
│  └─ page.tsx                mounts DiveApp
├─ components/
│  ├─ DiveApp.tsx             app state, local storage, stream lifecycle, passage orchestration
│  ├─ BrandMark.tsx           wave mark + lowercase “dive”
│  ├─ JourneyOverlay.tsx      timeline, HUD, brief chips, captions, 1×/2×, skip/Esc, error boundary
│  ├─ journey/
│  │  ├─ SceneCanvas.tsx      R3F canvas, act switching, adaptive scene background and fog
│  │  ├─ HomeAct.tsx          router diorama
│  │  ├─ GlobeAct.tsx         globe, arcs and outbound / return light
│  │  ├─ OceanAct.tsx         undersea fiber, seabed, marine snow, repeaters
│  │  ├─ ComputeAct.tsx       campus exterior and GPU hall with coolant shaders and steam
│  │  ├─ PromptMotifs.tsx     procedural GPU-hall motif per prompt domain
│  │  ├─ FlowTube.tsx, PacketOrb.tsx, SkyDome.tsx, utils.ts, types.ts
│  │  └─ journey.css          overlay layout, dark cinematic skin, chips, responsive rules
│  └─ chat/
│     ├─ ChatView.tsx         welcome, thread, markdown, auto-scroll and reveal scroll
│     ├─ Composer.tsx         textarea, count, send / stop
│     ├─ Sidebar.tsx          conversations, departure card, settings, GitHub link
│     ├─ LocationModal.tsx    GPS + search + approximate resolver with fixed footer and consent
│     ├─ RouteCard.tsx        modeled route summary, expandable details and replay
│     ├─ AboutDialog.tsx      “What’s real, and what’s modeled”
│     ├─ Markdown.tsx         react-markdown + GFM tables, code blocks
│     ├─ useDialog.ts         focus trap + Esc handling for dialogs
│     └─ chat.css             light chat shell, welcome, modals, responsive layout
└─ lib/
   ├─ types.ts                shared types (Place, PromptBrief, SceneStyle, PassageRoute …)
   ├─ catalog.ts              six campuses and domain mapping
   ├─ prompt.ts               domain classifier, subject/keyword/intent extraction, brief and style builder
   ├─ passage.ts              timeline, dynamic stage copy, compute model, routeBrief/routeStyle
   ├─ cities.ts, geo.ts       city lookup, nearest-city, haversine, region helpers
   ├─ suggestions.ts          the four welcome prompts
   └─ demo-answers.ts         curated answers and fallback
```

### Request flow

1. `POST /api/chat` validates the JSON body (`{ messages: [...] }`), keeps the last 16 user/assistant messages and limits each to 6,000 characters.
2. If `BASETEN_API_KEY` is set, the route calls Baseten’s `/chat/completions` with `stream: true`, a Dive system prompt, and proxies the SSE as newline-delimited JSON events for the browser:
   - `{ "type": "meta", "model": "...", "demo": false }`
   - `{ "type": "delta", "text": "..." }`
   - `{ "type": "done", "tokens"?: number }` or `{ "type": "error", "message": "..." }`
3. Without a key — or if the provider fails before streaming — the same NDJSON shape carries a curated demo answer with `demo: true`. The UI reads this flag to show `Demo answer`.
4. While the stream runs, the journey overlay plays. `onSkip` or natural finish closes it, and the answer continues or appears in chat; a `revealTick` effect scrolls the start of the new answer into view.
5. `GET /api/place?lat=…&lon=…` reverse-geocodes a coordinate; `GET /api/place?q=…` searches for towns and postcodes. Both proxy OpenStreetMap Nominatim with a 1 request/second queue and a 24-hour in-memory cache.

### The scene layer

- React Three Fiber (`@react-three/fiber`) and `three`, with no external 3D assets: geometry, shaders and textures are generated in code.
- `world-atlas` + `topojson-client` supply the globe outlines.
- Each act reads a shared mutable clock (`elapsedMs`, answer progress) in `useFrame`, so the show stays in sync with the stream.
- `routeStyle(route)` and `routeBrief(route)` feed the accent, secondary, deep/sky backgrounds and fog, the GPU-hall motif, and the overlay’s chips. Seeded variation changes motif layout, particle energy and camera drift so two prompts in the same domain do not look identical.
- `PromptMotifs` builds a one-off 3D emblem per motif (pulse rings, code columns, orbit rings, ticker trace, ink stroke, travel trail or tide bands) that fades in as compute rises, then clears before the answer orb launches.
- `SceneBoundary` catches WebGL failures and reveals the CSS 2D fallback underneath; users with `prefers-reduced-motion` still get the full story with transitions minimised.
- The compute hall includes glass coolant columns with buoyant bubble shaders, a glow core that shifts from campus accent to warm as compute rises, rising steam particles and a hot-aisle light, with a restrained flash cut into the GPU hall.

---

## Deploying

Dive is a standard Next.js 16 App Router app with three dynamic route handlers.

- Next.js is pinned to **16.4.6**. The OpenNext Cloudflare adapter used for the hosted preview (1.20.12) currently fails at runtime with the new client-reference manifest format introduced in Next 16.5.x, so stay on the 16.4 line until the adapter supports it.
- Deploy to Vercel, Freebuff Sites / Cloudflare Workers (via OpenNext), or any host that supports Next.js 16 route handlers and streaming responses.
- Set `BASETEN_API_KEY` (and optionally `BASETEN_MODEL_ID`, `BASETEN_API_URL`) as **server-side** environment variables. Never prefix the key with `NEXT_PUBLIC_`.
- `/api/chat` declares `maxDuration = 60`; ensure your plan allows a request of that length for longer answers.
- `/api/place` relies on the public OpenStreetMap Nominatim service. The proxy follows its usage policy (descriptive `User-Agent`, throttled requests, cached results), which is fine for a demo or small deployment. For significant traffic, point it at your own geocoder or a paid provider; the response shape is small and isolated in `src/app/api/place/route.ts`.
- Approximate location reads `/cdn-cgi/trace` when the host provides it (Cloudflare). On other hosts it asks `/api/locate`, which falls back to the demo origin — the app remains fully functional.
- For local development behind a preview proxy, set `NEXT_ALLOWED_DEV_ORIGINS=your-preview-hostname` before `npm run dev` (comma-separated, no protocol). It is dev-only and ignored when unset.

---

## Design notes

- **Shell:** white chat canvas, warm-gray sidebar `#f4f4f0`, near-black ink, one sea-green accent `#0f7a69`, sans-serif throughout. Quiet borders, small radii, no gradients or decorations.
- **Overlay:** dark cinematic scene with a serif display face (Instrument Serif) and palette accents derived from the prompt’s domain and campus. This is the only place Dive lets itself be theatrical.
- **Type:** Geist and Geist Mono (variable), Instrument Serif for overlay display — bundled locally through Fontsource, so no external font requests at runtime.
- **Voice:** plain and direct in the shell; the welcome says “What can I help with?” and “Ask anything. When you send it, you’ll watch your prompt travel to the answer.” The honest-bits dialog says “What’s real, and what’s modeled”.
- **Accessibility:** semantic landmarks, labelled controls, focus-trapped dialogs (`useDialog`), `aria-live` captions, visible focus rings, a keyboard `Esc` exit from the passage, `prefers-reduced-motion` handling, and a non-WebGL fallback.

---

## Credits

Built by [Zak Edwards](https://github.com/ZakEdwardsCode).

- [Baseten](https://www.baseten.co) Model APIs for live inference
- [OpenStreetMap](https://www.openstreetmap.org/copyright) Nominatim for place names and search (data © OpenStreetMap contributors, ODbL)
- [Next.js](https://nextjs.org), [React](https://react.dev), [Three.js](https://threejs.org) and [React Three Fiber](https://docs.pmnd.rs/react-three-fiber)
- [world-atlas](https://github.com/topojson/world-atlas) and [topojson-client](https://github.com/topojson/topojson-client) for globe geometry
- [lucide-react](https://lucide.dev) icons, [react-markdown](https://github.com/remarkjs/react-markdown) + [remark-gfm](https://github.com/remarkjs/remark-gfm)
- Geist, Geist Mono (Vercel) and Instrument Serif (Instrument) via [Fontsource](https://fontsource.org)

The 2027 F1 calendar in the demo library was checked against official Formula 1 sources; schedules can change, so confirm race weekends with Formula 1 before booking travel.

## License

[MIT](LICENSE) © 2026 Zak Edwards
