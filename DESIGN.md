# DESIGN.md — Syed Muzammil Ansar Portfolio Design System

**Theme Polarity:** Dark Obsidian (`color-scheme: dark`)  
**Scope:** Canonical design system and token contract for `index.html`, `tokens.css`, `base.css`, and `styles.css`.

---

## 1. Color Roles & Palette

| Role | Token | Value | Usage |
| --- | --- | --- | --- |
| Background Canvas | `--background` | `#08090b` | Root viewport canvas, deep recess, primary CTA ink |
| Primary Surface | `--surface-1` | `#111317` | Section plates, base cards, book interior, modal surface |
| Secondary Surface | `--surface-2` | `#171a1f` | Inset widgets, capability diagrams, form inputs |
| Elevated Surface | `--surface-3` | `#1c2026` | Interactive panels, spotlight nav pill base, focus containers |
| Primary Brand Cyan | `--brand` (`--accent-1`) | `#20cbe0` | Active navigation beam, cursor spotlight rim, hero wordmark, primary action highlight |
| Secondary Emerald | `--accent-2` | `#34d399` | Secondary spotlight gradient stop, active status signal, verification indicators |
| Deep Ambient Accent | `--accent-deep` | `#164e63` | Atmospheric cursor mask falloff and diagram depth accents |
| Primary Text | `--foreground` | `#f5f7fa` | Headings, active navigation items, high-contrast body text |
| Muted Text | `--muted-1` / `--muted-2` | `#d1d5db` / `#9ca3af` | Body leads, metadata descriptions, inactive tab labels |
| Outline / Hairline | `--border` | `#272b33` | Card borders, section hairlines, divider rules |

### Color Restraint Rules
- **No Tailwind `#22D3EE`:** All primary cyan accents derive strictly from `--brand` (`#20cbe0`).
- **Zero Static Teal Section Washes:** Sections (`#contact`, `#statement`, `#hero`) step elevation via solid surface tokens (`#08090b` -> `#111317` -> `#171a1f`) and `1px solid var(--border)` dividers rather than full-bleed linear/radial teal gradients.
- **No Chromatic Box-Shadow Halos:** Depth uses neutral charcoal shadows (`--shadow-layered`, `--shadow-card`) plus sharp `1px` borders; colored illumination appears only dynamically in cursor-tracking layers.

---

## 2. Typography System

Self-hosted `.woff2` binaries in `assets/fonts/` (required by `font-src 'self'` CSP):

- **Display Font (`--font-1`):** `Archivo` (`600, 700`) — Tight geometric display voice (`letter-spacing: -0.04em`, `text-wrap: balance`) for hero typography, section headlines, and card titles.
- **Body & UI Font (`--font-2`):** `IBM Plex Sans` (`400, 500, 600`) — Technical clarity (`17px` body / `1.55` leading) for descriptions, form controls, navigation links, roles, and UI tags in sentence case.
- **Monospace (`--font-mono`):** `JetBrains Mono` (`400, 500`) — Reserved strictly for genuine code identifiers, terminal logs (`// dev_focus.log`), live spec counters (`01 / 05`), and diagram wire telemetry. Do not apply wide-tracked all-caps mono to UI labels or stack chips.

---

## 3. Elevation, Radius & Spacing Rhythm

- **Spacing Scale:** `4px` base grid (`4, 8, 12, 16, 20, 24, 32, 40, 48px`) plus viewport clamps (`--space-1`, `--space-2`).
- **Border Radii:**
  - `--radius` (`999px`): Interactive pill controls, CTA buttons, nav capsule, status dots inside controls.
  - `--radius-card` (`24px` / `28px`): Portfolio cards, coverflow surfaces, forms, modals.
  - `--radius-small` (`12px` / `14px`): Nested media containers, technical spec panels, icon buttons.
- **Surface Elevation:** Solid surface stepping + crisp `1px` hairline border. Avoid double-stacking blurred translucent glass with heavy outlines.

---

## 4. Preserved Signature Interactions (Non-Negotiable)

1. **Elias Editorial Hero + Cursor Spotlight Mask (`#hero`):** Two-layer typographic reveal paired with dynamic pointer coordinates.
2. **Cinematic Splash Trace (`#hero .ea-splash`):** Word-stroke intro sequence that smoothly dissolves into the live hero stage.
3. **Spotlight Navigation Pill (`#spotlight-nav`):** Spring-interpolated active tab pill + upward beam canvas (`#spotlight-nav-canvas`).
4. **SonarGrid Computational Canvas (`#sonar-grid-bg`):** Full-viewport ambient wave + pointer ripple dot grid in `--brand` (`#20cbe0`) and `--accent-2` (`#34d399`).
5. **Interactive 3D Acer Nitro 5 Workstation (`#hero-model`):** Orbit-responsive Three.js laptop with live canvas display telemetry.
6. **Selected Work 3D Coverflow + Jahed Spotlight Cards (`#work`):** Velocity-reactive 3D carousel where card borders and inner surfaces continuously illuminate toward cursor coordinates.
7. **3D Inspectable Spec Book & Currently Building Note (`#statement`):** Interactive page-turning book paired with live project telemetry snapshot.
8. **Hyperiux Shiny Buttons (`.m-shiny-btn`):** Cursor-reactive border gleam and subtle micro-dot grid without static outer halo rings.
