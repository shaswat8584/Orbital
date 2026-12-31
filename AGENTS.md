# AGENTS.md — Orbital Engineering & UI Design Guide

> **MANDATE**: Every agent, developer, and automated pipeline modifying or adding pages, views, dialogs, or UI components to Orbital (`apps/web/src/`) MUST strictly adhere to the `unslop` design system, guidelines, and tokens outlined below.

---

## 1. The 5-Line Direction for Orbital

- **Product**: Fast issue tracking and project execution for high-velocity software engineering teams.
- **Character**: `fast, exact, quiet`.
- **World**: Engineering flight deck, deep night telemetry, mission control instruments (ink/graphite neutral ramp, hairline borders, calm dark background with iris/indigo accent `#8B7CFF`).
- **Moments**: Status progression & cycle progress telemetry bars, and key issue activity timestamps with git-like markers.
- **Signature**: Monospace issue identifier token (`[TEAM-123]`) with crisp keycap border, tabular figures, and neutral contrast.

---

## 2. The 9 Design Passes (Mandatory for Every UI Addition)

Whenever you build a new screen or modify an existing one, run these 9 passes in order:

### Pass 1: Spacing (Strict 4px Grid)
- Use only multiples of 4px: `4px` (`gap-1`, `p-1`), `8px` (`gap-2`, `p-2`), `12px` (`gap-3`, `p-3`), `16px` (`gap-4`, `p-4`), `24px` (`gap-6`, `p-6`), `32px` (`gap-8`, `p-8`), `48px` (`p-12`).
- Never use arbitrary non-4px values (`p-[13px]`, `gap-[7px]`).
- Nested padding rule: Outer container padding must always exceed inner element padding (`p_outer > p_inner`).
- Table and list row heights must adhere to the 40px standard.

### Pass 2: Color (Quiet Chrome, Single Accent)
- Orbital is a dark-first flight deck.
- Base neutrals:
  - `--background`: `#101113` (canvas)
  - `--surface`: `#17181B` (cards, sidebars, modals)
  - `--surface-hover`: `#222429` (row hover, subtle elevation)
  - `--surface-active`: `#2A2C32` (selected tabs, pressed states)
  - `--border`: `#2A2C32` (quiet hairlines)
- Single functional accent:
  - Iris accent: `#8B7CFF` (focused inputs, primary action buttons, active indicator dots).
  - Selected states in menus, navigation, and list filters use quiet surface steps (`bg-surface-active text-text-primary`), **not** full accent fills or tint washes.
- Functional states:
  - Success: `#3FB950`
  - Warning: `#F0883E`
  - Danger: `#F85149`

### Pass 3: Icons
- Use exclusively `lucide-react`.
- Sizing standard: `14px` (`w-3.5 h-3.5`) or `16px` (`w-4 h-4`) for inline actions.
- Never wrap icons in multi-colored pastel candy bubbles.
- Never use raw unicode emojis in UI chrome or labels.
- Never use `Sparkles` or magic wand icons to represent AI or ordinary features.

### Pass 4: Copy & Tone
- Tone: Plain, technical, concise, calm.
- **Sentence case everywhere**:
  - Headings: `Workspace settings`, `Create issue`, `Acceptance criteria`, `Active API keys`.
  - Buttons: `Save changes`, `Add label`, `New issue`.
  - Badges & tabs: `In progress`, `Workspace invitation`, `Backlog`.
- **Zero exclamation marks**: Never write "Welcome!", "All caught up!", "Copied!", or "Success!". Write "Welcome to Orbital", "All caught up", "Copied", or "Changes saved."
- Error messages must explain what happened and offer a direct resolution.

### Pass 5: Typography
- Font stack: Clean sans-serif for UI (`Inter`, system sans-serif), crisp monospace for technical tokens and metadata (`JetBrains Mono`, `font-mono`).
- Heading weights: Cap headings at `font-medium` or `font-semibold`. Avoid `font-black` or heavy bolding on quiet surfaces.
- **Tabular figures (`tabular-nums font-mono`)**: Mandatory for all numbers, counts, issue IDs, dates, relative timestamps, timers, and percentages (e.g. `<span className="font-mono tabular-nums">{count}</span>`).

### Pass 6: Layout & Density
- High information density without clutter.
- Clear structural grouping using hairline dividers rather than heavy background contrast jumps.
- Keep primary navigation stable on the left; secondary actions and meta details on the right.

### Pass 7: Details & Radii
- Nested border-radius math: Inner element radius must equal outer radius minus padding (`r_inner = r_outer - padding`). If outer container is `rounded-xl` (`12px`) with `p-3` (`12px`), children should be `rounded-md` (`6px`) or `rounded`.
- Elevation shadows:
  - Modals & sheets: `shadow-xl border border-border`
  - Dropdowns & popovers: `shadow-md border border-border`
  - Form inputs: hairline `border border-border focus-within:border-accent` (no heavy dropshadows)
  - Forbidden: `shadow-2xl` and colored glow dropshadows.

### Pass 8: Visuals & Monograms
- Team and user monograms: Keycap style with monospace font (`w-6 h-6 rounded-md bg-surface border border-border text-text-primary font-mono text-xs font-medium tabular-nums`).
- Telemetry progress bars: Crisp hairline track with smooth ease-out fills.

### Pass 9: Motion & Transitions
- Micro-interactions must feel instant (`150ms-200ms ease-out`).
- Always specify target properties: `transition-colors` or `transition-opacity`.
- **Forbidden**: `transition-all` on root overlays, bouncy physics, and hover zoom scaling (`scale-105`, `hover:scale-110`).

---

## 3. Forbidden Slop Checklist (Reject on Review)

Before approving any UI code, verify that NONE of these slop tells are present:

- [ ] **No purple/hue gradient surfaces** (`bg-gradient-to-r from-purple-500 to-indigo-600`)
- [ ] **No gradient text** (`bg-clip-text text-transparent`)
- [ ] **No glowing drop shadows** (`shadow-[0_0_20px_#8B7CFF]`)
- [ ] **No raw unicode emoji** in labels, empty states, or badges
- [ ] **No uppercase tracked labels** (`uppercase tracking-wider` or `uppercase tracking-widest`)
- [ ] **No exclamation marks** in system alerts, toasts, or empty states
- [ ] **No bouncy scaling on hover** (`hover:scale-105`, `hover:scale-125`)
- [ ] **No blanket transitions** (`transition-all` on layouts)
- [ ] **No missing tabular numerals** on counts, dates, progress, or timers
- [ ] **No arbitrary non-4px spacing** (`h-[38px]`, `p-[13px]`)

---

## 4. Verification Workflow

Always run both commands before completing any UI changes:

```bash
# 1. Run full web test suite (all suites must pass)
npm test --workspace=apps/web -- --run

# 2. Verify Vite production build
npm run build --workspace=apps/web
```

---

## 5. Optional Themes

The rules above describe the default `dark` theme and `light`. People can also pick `sky-light`, `sky-dark`, `ink-light`, `ink-dark`, `sketch-lime`, `sketch-citrus`, `lagoon-dark`, `comic` or `retro` in their profile. A click saves the theme at once.

- These themes have their own shapes, fonts and motion. The rules on gradients, scaling and keycap style do not apply to them.
- Every rule for them lives in `apps/web/src/styles/themes.css`, scoped to its `data-theme`. Nothing in that file may change `dark` or `light`.
- Use `text-on-accent` for text on a filled `bg-accent`, and `bg-accent-solid` for small dots. In these themes the button color is lighter than the accent.
- A card can opt in with `data-tint="sky|lavender|mint|cream"`, `data-folder="Label"` (folder tab) or `data-window="Label"` (title bar). The default themes ignore them. A `data-window` card needs `relative`.
- Motion must stop under `prefers-reduced-motion`.
