# Syed Muzammil Ansar — Software & AI Engineering Portfolio

**Live Site:** [https://portfolio.syedmuzammilansar.workers.dev/](https://portfolio.syedmuzammilansar.workers.dev/)  
**Repository:** [https://github.com/syedmuzammilansar/PORTFOLIO](https://github.com/syedmuzammilansar/PORTFOLIO)

Zero-bundler static engineering portfolio built with semantic HTML5, modular CSS design tokens, CSS View Timelines, HTML5 Canvas, and self-hosted Three.js (`GLTFLoader` + `OrbitControls`), deployed with a strict `script-src` Content Security Policy on Cloudflare Workers.

---

## Live Links & Featured Work

| Item | Stack | Links |
|---|---|---|
| **Portfolio Website** | HTML5, CSS3, ES Modules, Three.js, Cloudflare Workers | [Live Site](https://portfolio.syedmuzammilansar.workers.dev/) · [Source](https://github.com/syedmuzammilansar/PORTFOLIO) |
| **Smart College Complaint System** | Python, Flask, PostgreSQL, Gemini AI, Render | [Live Demo](https://smart-college-complaint-management-system.onrender.com) · [GitHub](https://github.com/syedmuzammilansar/Smart-college-complaint-management-system) |
| **Iris Classifier FastAPI** | Python, FastAPI, scikit-learn, Pydantic, Uvicorn | [GitHub](https://github.com/syedmuzammilansar/iris-fastapi) |
| **Campus Placement System** | Java 17, SQLite JDBC, Streams API, Multithreading | [GitHub](https://github.com/syedmuzammilansar/campus-placement-system) |

---

## System Architecture

```mermaid
flowchart TB
    User["Visitor Browser"] -->|HTTPS + Edge Headers| CF["Cloudflare Workers (_headers)<br/>or Vercel (vercel.json)"]
    CF --> HTML["index.html<br/>Semantic Landmarks + Single-Line Importmap"]

    HTML --> Boot["boot.js<br/>data-8b-live + Splash Fail-Safe (4s)"]
    HTML --> CSS["Design System CSS<br/>tokens.css -> base.css -> styles.css"]
    HTML --> Main["main.js (ES Module Runtime)"]

    Main --> Three["Self-Hosted Three.js (vendor/three/)<br/>Acer Nitro 5 GLB + OrbitControls + RoomEnvironment"]
    Main --> Canvas["Canvas 2D Layers<br/>SonarGrid Background + Footer Aperture Wave"]
    Main --> UI["Interactive UI Systems<br/>Coverflow Carousel · Modal Dialog · Contact Sanitizer · FAQ WAAPI"]

    Three --> GLB["laptop_acer_nitro_5.glb"]
    CSS --> Fonts["Self-Hosted WOFF2 Fonts (assets/fonts/)"]
    HTML --> Media["Self-Hosted Media<br/>assets/projects/*.webp + assets/logos/*"]
```

---

## Runtime & Rendering Flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant Boot as boot.js
    participant CSS as styles.css
    participant Mod as main.js
    participant WGL as Three.js WebGL

    B->>Boot: Execute synchronous head script (CSP 'self')
    Boot->>B: Set data-8b-live & data-8b-splash="1" (4s safety timeout)
    B->>CSS: Load tokens.css, base.css & styles.css + WOFF2 fonts
    B->>Mod: Resolve "three" via hashed importmap & load main.js
    Mod->>WGL: Initialize WebGLRenderer & load laptop_acer_nitro_5.glb
    WGL-->>Mod: Draw dynamic canvas texture & notify #model-status
    Mod->>B: Emit ea:splash-claimed, bind IntersectionObserver & UI controllers
```

---

## Project Structure

```text
Syed_Muzammil_Ansar_Portfolio/
├── index.html                          # Semantic HTML5 document & section structure
├── boot.js                             # Pre-paint live-state flags & 4s splash fail-safe
├── main.js                             # Modular ES runtime (3D hero, UI, dialogs, forms)
├── tokens.css                          # Dark surface, cyan/emerald accent & spacing tokens
├── base.css                            # Self-hosted @font-face declarations & base reset
├── styles.css                          # Responsive layouts, grid cards & View Timelines
├── laptop_acer_nitro_5.glb             # Self-hosted 3D Acer Nitro 5 workstation model
├── google11449e07c8989d48.html         # Google Search Console site verification file
├── robots.txt                          # Crawler directives & XML sitemap pointer
├── sitemap.xml                         # Search engine canonical URL sitemap
├── _headers                            # Cloudflare Workers / Netlify HTTP security & cache headers
├── vercel.json                         # Alternate Vercel header & caching configuration
├── .vercelignore                       # Excludes non-runtime tooling and config files
├── THREE-LICENSE.txt                   # Three.js MIT license
├── README.md                           # Project documentation
├── vendor/
│   ├── three/
│   │   ├── build/three.module.js       # Vendored Three.js core ESM bundle
│   │   └── examples/jsm/
│   │       ├── controls/OrbitControls.js
│   │       ├── environments/RoomEnvironment.js
│   │       ├── loaders/GLTFLoader.js
│   │       └── utils/BufferGeometryUtils.js
│   └── string-tune/
└── assets/
    ├── fonts/                          # Space Grotesk, Manrope & JetBrains Mono (.woff2)
    ├── logos/                          # Local org brand logos for Experience cards (.svg/.png/.webp)
    │   ├── aws.svg
    │   ├── ea.svg
    │   ├── flyrank.svg
    │   ├── future-interns.png
    │   ├── gdg-bracket.svg
    │   ├── innomatics.webp
    │   └── skyscanner.svg
    └── projects/                       # Render-deployed Smart CMS interface snapshots (.webp)
        ├── smart-cms-anonymous.webp
        ├── smart-cms-dashboard.webp
        ├── smart-cms-portal.webp
        ├── smart-cms-portrait.webp
        ├── smart-cms-submit.webp
        └── smart-cms-track-portrait.webp
```

---

## Key Features & Engineering Details

### 1. Zero-CDN Self-Hosted Delivery
- All fonts (`Space Grotesk`, `Manrope`, `JetBrains Mono`), 3D dependencies (`Three.js` ESM + addons + `laptop_acer_nitro_5.glb`), project snapshots, and company logos are served directly from `'self'`.
- Avoids third-party font/script latency and works cleanly under strict Content Security Policies.

### 2. Interactive 3D Workstation Hero & Motion Safeguards
- **Hero Stage (`#hero-model`):** Orbitable Three.js scene with pointer parallax, drag controls, keyboard rotation arrows (`Home` resets view), and a live HTML5 `<canvas>` monitor texture.
- **Reduced Motion (`prefers-reduced-motion: reduce`):** Disables splash overlays and continuous animation loops while keeping single-frame on-demand re-renders when interacting with `OrbitControls` or arrow keys.
- **Intersection & Tab Awareness:** Pauses WebGL/Canvas animation loops via `IntersectionObserver` and `visibilitychange`, and cleans up observers and replaced materials on `pagehide`.

### 3. Section Architecture (`main.js` Modules 1–16)
- **Navigation & Mobile Drawer:** Sliding spotlight pill navigation on desktop (`#spotlight-nav`) plus an accessible mobile drawer (`#menu`) using `inert` background locking and a keyboard `Tab` focus trap.
- **Build Log (`#ea-tech-note`):** Interactive cycling log highlighting active work (`FlyRank AI`, `Future Interns`, `Smart CMS`) with tab selection and live snapshot switching.
- **Projects (`#work`):** 3D spring-physics Coverflow carousel (`01 / 03` – `03 / 03`) with synced keyboard/pointer drag and dynamic dock links (`Inspect +`, `Live Demo`, `GitHub`).
- **Experience & Job Simulations (`#again`):** Non-overlapping 3-row grid cards pairing fetched organization logos with chronological internships and Forage `JOB SIMULATIONS` quick-inspect pills plus modal deep dives.
- **Capabilities (`#capabilities`) & Method (`#method`):** Sticky stacked capability cards and scroll-linked orbital methodology ring using CSS `@supports (animation-timeline: view())` progressive enhancement.
- **Profile (`#studio`), Credentials (`#journal`) & FAQ (`#faq`):** Live Render app collage, selectable credential badges with one-click certificate ID copy, and race-safe WAAPI `<details>` accordions.
- **Project Dialog (`#project-dialog`) & Contact (`#contact`):** Null-prototype modal registry (`Object.create(null)` + `Object.hasOwn`) cycling `01 / 15` items with zoomable previews, paired with a client-side contact form that strips control/bidi characters, validates addresses, formats drafts, and builds length-capped `mailto:` URIs without XSS sinks.

---

## Security & Cache Policy

Both [`_headers`](_headers) (Cloudflare Workers) and [`vercel.json`](vercel.json) enforce:

- **Strict CSP:** `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, and `script-src 'self' 'sha256-UIiVg22PC4ABTdJ22WSTrliOLGvfsog+qnGKL+MGxbk='` (externalized scripts in `boot.js` and `main.js`, hashed single-line importmap, zero `'unsafe-inline'` scripts).
- **Hardening Headers:** `Cross-Origin-Opener-Policy: same-origin`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Permissions-Policy`.
- **Immutable Caching:** `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`, `/vendor/*`, and `/laptop_acer_nitro_5.glb`.

---

## Local Development & Verification

Because the portfolio uses ES Modules (`<script type="module">`) and fetches `./laptop_acer_nitro_5.glb`, serve it over HTTP rather than `file://`:

```bash
# 1. Start a local static HTTP server
python -m http.server 8765 --bind 127.0.0.1

# 2. Verify JavaScript syntax (optional)
node --check boot.js
node --check main.js
```

Open **http://127.0.0.1:8765/index.html** in your browser.

---

## Author

**Syed Muzammil Ansar**  
- **Live Portfolio:** [portfolio.syedmuzammilansar.workers.dev](https://portfolio.syedmuzammilansar.workers.dev/)
- **GitHub:** [@syedmuzammilansar](https://github.com/syedmuzammilansar)
- **LinkedIn:** [Syed Muzammil Ansar](https://www.linkedin.com/in/syed-muzammil-ansar-0095022a7/)
- **Email:** syedmuzammilansar@gmail.com
