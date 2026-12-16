# Dive — Ask the deep end

**Every answer travels. Watch it.**

Dive is an open-source AI chat wrapper that turns every prompt into a short cinematic passage. A prompt leaves your router, crosses the backbone, drops under the sea, reaches a compute campus and its GPU hall, then travels home as light — and the answer lands in chat when the return packet reaches the router.

It is a real chat app first: streaming Markdown answers, conversation history, follow-ups, stop, replay, and local-first storage. The journey is the house style, not a loading spinner.

![Dive arrival scene](docs/shots/arrival.webp)

**Live preview:** [dive-ai-9h5rq2-preview.freebuff.site](https://dive-ai-9h5rq2-preview.freebuff.site) — runs in Demo mode until a Baseten key is added.

---

## What is in the box

- **A calm, sharp chat wrapper** with its own voice, typography and dark ocean palette — not a plain white textarea.
- **Prompt-adaptive passages.** A small on-device classifier reads the prompt's subject and region, picks one of six campuses, and builds an illustrative route from your departure point — with an undersea segment only when the route crosses water.
- **A seven-stage WebGL story**, rendered live with React Three Fiber (the two return stages and the undersea stage are skipped when the modeled route is overland):
  1. **Departure** — your router and home edge wake up.
  2. **Backbone** — the prompt rides the long-haul globe.
  3. **Undersea** — a lit fiber crosses the seabed with repeaters pulsing along it.
  4. **Compute** — the camera sweeps in over the campus, then cuts into the GPU hall where racks ignite, coolant columns bubble and steam lifts off the hot aisle.
  5. **Homeward** — the light turns warm and retraces the seabed cable toward the coast.
  6. **Return** — the warm packet crosses the globe homebound.
  7. **Arrival** — the packet lands on your router while the answer card previews the stream. When the passage closes, the finished answer is revealed in chat.
- **Playback controls** — 1× / 2× speed, skip button, `Esc` to skip, replay any finished passage from its route card.
- **Graceful fallbacks** — a 2D animated backdrop if WebGL is unavailable; a client error boundary around the scene; demo answers when no AI key is set or the provider is unreachable.
- **Explicit location consent** — choose approximate location (network region) or precise location (browser permission). A required checkbox confirms you understand the route, campus and water figures are illustrative before the first passage launches. Nothing launches without it.
- **Honest labels everywhere** — the HUD says `Modeled`, the route card says `Simulated route`, and the footer reads "Illustrative route and telemetry · not live network data". The **How it works** dialog spells out what is real and what is theatre.
- **Local-first history** — conversations, departure point and consent live in `localStorage`. No account, no database, no analytics.
- **Demo mode built in** — four fully written passages work with zero configuration: the 2027 F1 calendar, how fiber optics carry a message, a quiet weekend in Kyoto, and why the ocean glows at night. Other prompts in demo mode get an honest in-voice reply pointing to the four samples.

## Gallery

| Welcome | Location & consent |
| --- | --- |
| ![Welcome screen](docs/shots/welcome.webp) | ![Location dialog](docs/shots/location.webp) |

| Departure: home router | Backbone: prompt on the globe |
| --- | --- |
| ![Home router scene](docs/shots/home.webp) | ![Backbone globe scene](docs/shots/backbone.webp) |

| Undersea fiber | Compute: GPU hall and bubbling coolant columns |
| --- | --- |
| ![Undersea cable scene](docs/shots/ocean.webp) | ![GPU hall scene](docs/shots/compute-hall.webp) |

| Return: warm light homebound | Arrival over the neighbourhood |
| --- | --- |
| ![Return ocean scene](docs/shots/return-ocean.webp) | ![Arrival scene](docs/shots/arrival.webp) |

| Answer revealed in chat | What's real vs. modeled |
| --- | --- |
| ![Chat answer with route card](docs/shots/chat.webp) | ![About dialog](docs/shots/about.webp) |

| Mobile welcome | Mobile chat | Mobile passages menu |
| --- | --- | --- |
| <img src="docs/shots/mobile-welcome.webp" width="230" alt="Mobile welcome screen" /> | <img src="docs/shots/mobile-chat.webp" width="230" alt="Mobile chat view" /> | <img src="docs/shots/mobile-menu.webp" width="230" alt="Mobile passages drawer" /> |

---

## Quick start

Requirements: **Node.js 20.9 or newer** and npm.

```bash
npm install
cp .env.example .env.local   # optional: add BASETEN_API_KEY for live answers
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Without `BASETEN_API_KEY`, Dive runs in **Demo mode**. The four suggested prompts return complete curated answers, and the UI marks them `DEMO ANSWER`. Every journey still plays in full.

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

Default endpoint: `POST https://inference.baseten.co/v1/chat/completions`, `stream: true`. Check Baseten's [supported models table](https://docs.baseten.co/inference/model-apis/overview) for current slugs — the default, `deepseek-ai/DeepSeek-V4.1-Flash-1017`, is the recommended successor to the older DeepSeek V4.1 Flash slug as of December 2026.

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

Dive does not randomise the show. For every submitted prompt, `src/lib/passage.ts` and `src/lib/prompt.ts` build a deterministic model from the prompt and your departure point:

1. **Classify the prompt.** Keywords and regional cues map it to a domain — live events, code & reasoning, travel & culture, science & climate, money & markets, creative, or general — and to a preferred region.
2. **Pick a campus.** Each domain prefers its home campus; regional hints can pull toward a nearer one in the same region.
3. **Build the route.** Origin and campus are placed on the globe. An undersea act appears only when the model decides the path crosses ocean, using one of several illustrative cable archetypes with a chosen depth, repeater count and fiber pair count.
4. **Set the passage.** Stages are timed from a fixed score: departure, backbone, undersea (when present), compute, return ocean, return backbone, arrival. The total runs about 12–16 seconds at 1×.
5. **Score the compute hall.** Racks, active GPUs, PUE, coolant temperature, water use and energy are derived from a single per-campus model so the HUD and the answer's route card always agree.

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

---

## What is real, and what is modeled

Dive tries to be precise about its own fiction. The same distinction appears in the in-app **How it works** dialog and in the required consent checkbox.

| Real | Modeled / illustrative |
| --- | --- |
| Your prompt and the AI's answer (live mode) | Which campus answers, its name, location and facilities |
| The answer streaming into chat, live | Cable names, exact path, depth, repeater count, fiber pairs and capacity |
| Elapsed passage time | Network latency, routing and round-trip figures |
| Approximate token count and straight-line distance | Water use, energy, PUE and coolant temperature figures |
| Light-in-fiber transit estimate | The GPU hall animation and the "token = heat = bubbles" visual metaphor |
| Your departure label (from your choice) | Any implication that a real packet followed that path |

- In **Demo mode**, answers are curated sample text, not model output. They are labelled `DEMO ANSWER`.
- In **live mode**, your messages go to your configured AI provider (Baseten by default) — not to the pictured campus. Dive is an AI wrapper, not an internet provider.
- The passage is a short film about how an answer *might* travel. It is not a network monitor, and no live telemetry is collected or displayed.

---

## Privacy and location

- **No accounts, no database, no analytics.** Conversations, active conversation, departure point and consent timestamp are stored only in your browser under `dive.conversations.v1`, `dive.location.v1` and `dive.active.v1`.
- **Approximate location** starts in the browser: it reads the country code from `/cdn-cgi/trace` (available on Cloudflare-fronted deployments; optional), then asks `/api/locate?cc=…` for a representative city from `src/lib/cities.ts`. If neither is available, it falls back to the demo origin, **Bristol, UK**, and labels it `Demo origin`.
- **Precise location** asks the browser for geolocation permission, then maps the coordinates to the nearest city in the bundled city list. Coordinates never leave the browser and are not sent to `/api/locate`.
- **Consent first.** Before the first passage, the location dialog asks how precisely to place your starting point and requires an explicit checkbox confirming the modeled nature of the journey.
- In live mode, the last 16 messages of the active conversation (each trimmed to 6,000 characters) are sent to your configured AI provider to generate the answer. In demo mode, prompts never leave your server.

---

## Architecture

```
src/
├─ app/
│  ├─ api/
│  │  ├─ chat/route.ts        NDJSON stream: validation → Baseten SSE proxy or demo library
│  │  └─ locate/route.ts      country code → representative city, else demo origin
│  ├─ globals.css             design tokens, resets, base typography
│  ├─ icon.svg                favicon
│  ├─ layout.tsx              fonts, metadata, Open Graph image
│  └─ page.tsx                mounts DiveApp
├─ components/
│  ├─ DiveApp.tsx             app state, local storage, stream lifecycle, passage orchestration
│  ├─ JourneyOverlay.tsx      timeline, HUD, captions, 1×/2×, skip/Esc, arrival card, error boundary
│  ├─ journey/
│  │  ├─ SceneCanvas.tsx      R3F canvas, act switching, camera and fallbacks
│  │  ├─ HomeAct.tsx          router diorama
│  │  ├─ GlobeAct.tsx         globe, arcs and outbound / return light
│  │  ├─ OceanAct.tsx         undersea fiber, seabed, marine snow, repeaters
│  │  ├─ ComputeAct.tsx       campus exterior and GPU hall with coolant shaders and steam
│  │  ├─ FlowTube.tsx, PacketOrb.tsx, SkyDome.tsx, utils.ts, types.ts
│  │  └─ journey.css
│  └─ chat/
│     ├─ ChatView.tsx         welcome, thread, markdown, auto-scroll and reveal scroll
│     ├─ Composer.tsx         textarea, count, send / stop
│     ├─ Sidebar.tsx          passages, departure card, settings, GitHub link
│     ├─ LocationModal.tsx    precise / approximate resolver and consent
│     ├─ RouteCard.tsx        modeled route summary, stats and replay
│     ├─ AboutDialog.tsx      "What's real. What's theatre."
│     ├─ Markdown.tsx         react-markdown + GFM tables, code blocks
│     └─ chat.css
└─ lib/
   ├─ types.ts                shared types
   ├─ catalog.ts              six campuses and domain mapping
   ├─ prompt.ts               domain / region classifier, campus choice, title
   ├─ passage.ts              timeline, stages, compute model, history helpers
   ├─ cities.ts, geo.ts       city lookup, haversine, region helpers
   ├─ suggestions.ts          the four welcome prompts
   └─ demo-answers.ts         curated answers and fallback
```

### Request flow

1. `POST /api/chat` validates the JSON body (`{ messages: [...] }`), keeps the last 16 user/assistant messages and limits each to 6,000 characters.
2. If `BASETEN_API_KEY` is set, the route calls Baseten's `/chat/completions` with `stream: true`, a Dive system prompt, and proxies the SSE as newline-delimited JSON events for the browser:
   - `{ "type": "meta", "model": "...", "demo": false }`
   - `{ "type": "delta", "text": "..." }`
   - `{ "type": "done", "tokens"?: number }` or `{ "type": "error", "message": "..." }`
3. Without a key — or if the provider fails before streaming — the same NDJSON shape carries a curated demo answer with `demo: true`. The UI reads this flag to show `DEMO ANSWER`.
4. While the stream runs, the journey overlay plays. `onSkip` or natural finish closes it, and the answer continues or appears in chat; a `revealTick` effect scrolls the start of the new answer into view.

### The scene layer

- React Three Fiber (`@react-three/fiber`) and `three`, with no external 3D assets: geometry, shaders and textures are generated in code.
- `world-atlas` + `topojson-client` supply the globe outlines.
- Each act reads a shared mutable clock (`elapsedMs`, answer progress) in `useFrame`, so the show stays in sync with the stream.
- `SceneBoundary` catches WebGL failures and reveals the CSS 2D fallback underneath; users with `prefers-reduced-motion` still get the full story with transitions minimised.
- The compute hall includes glass coolant columns with buoyant bubble shaders, a glow core that shifts from campus accent to warm as compute rises, rising steam particles and a hot-aisle light.

---

## Deploying

Dive is a standard Next.js 16 App Router app with two dynamic route handlers.

- Next.js is pinned to **16.4.6**. The OpenNext Cloudflare adapter used for the hosted preview (1.20.12) currently fails at runtime with the new client-reference manifest format introduced in Next 16.5.x, so stay on the 16.4 line until the adapter supports it.
- Deploy to Vercel, Freebuff Sites / Cloudflare Workers (via OpenNext), or any host that supports Next.js 16 route handlers and streaming responses.
- Set `BASETEN_API_KEY` (and optionally `BASETEN_MODEL_ID`, `BASETEN_API_URL`) as **server-side** environment variables. Never prefix the key with `NEXT_PUBLIC_`.
- `/api/chat` declares `maxDuration = 60`; ensure your plan allows a request of that length for longer answers.
- Approximate location reads `/cdn-cgi/trace` when the host provides it (Cloudflare). On other hosts the route falls back to `/api/locate`'s header check or to the demo origin — the app remains fully functional.
- For local development behind a preview proxy, set `NEXT_ALLOWED_DEV_ORIGINS=your-preview-hostname` before `npm run dev` (comma-separated, no protocol). It is dev-only and ignored when unset.

---

## Design notes

- **Palette:** ink `#05090c`, cream `#f4f0e6`, aqua `#7ff0cf`, coral `#ff8e63`, gold `#f6d27a`.
- **Type:** Geist and Geist Mono (variable), Instrument Serif for display — bundled locally through Fontsource, so no external font requests at runtime.
- **Voice:** calm, sharp, warm, quietly witty. The empty state says "Ask the deep end." The error state says "The passage hit a snag." The honest-bits dialog says "What's real. What's theatre."
- **Accessibility:** semantic landmarks, labelled controls, focus-trapped dialogs (`useDialog`), `aria-live` captions, visible focus rings, a keyboard `Esc` exit from the passage, `prefers-reduced-motion` handling, and a non-WebGL fallback.

---

## Credits

Built by [Zak Edwards](https://github.com/ZakEdwardsCode).

- [Baseten](https://www.baseten.co) Model APIs for live inference
- [Next.js](https://nextjs.org), [React](https://react.dev), [Three.js](https://threejs.org) and [React Three Fiber](https://docs.pmnd.rs/react-three-fiber)
- [world-atlas](https://github.com/topojson/world-atlas) and [topojson-client](https://github.com/topojson/topojson-client) for globe geometry
- [lucide-react](https://lucide.dev) icons, [react-markdown](https://github.com/remarkjs/react-markdown) + [remark-gfm](https://github.com/remarkjs/remark-gfm)
- Geist, Geist Mono (Vercel) and Instrument Serif (Instrument) via [Fontsource](https://fontsource.org)

The 2027 F1 calendar in the demo library was checked against official Formula 1 sources; schedules can change, so confirm race weekends with Formula 1 before booking travel.

## License

[MIT](LICENSE) © 2026 Zak Edwards
