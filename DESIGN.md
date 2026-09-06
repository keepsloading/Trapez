# Design System & Geometric Conventions

## Trapezium Shape Conventions

Sorts-Me uses directional trapeziums as a primary visual language to differentiate between informational surfaces and interactive elements.

---

### ▽ Inverted Trapezium (Top Wide → Bottom Narrows)

**Role:** Information / Display  
**Visual Metaphor:** *"Look at / read this."*  
The wide top funnels attention inward and downward into the content, creating a container that invites reading and consumption.

**Applications:**
- **Page Headers & Tabs:** Top navigation tab in the app shell (`.trapezium-info`) for Home, History, and Edit views.
- **Informational Cards & Gauges:** The budget circular gauge on the Home page (`points="18,18 242,18 208,242 52,242"`).
- **Budget Summary:** 3-column balance card on the Home page (`.trapezium-info-frame`).
- **Transaction Containers:** Grouped transaction lists by date on the History page (`.trapezium-info-frame`).
- **Empty State Displays:** The "Nothing here yet" placeholder box on the History page (`.trapezium-info-frame-dashed` / `.trapezium-info-frame-dotted`), retaining the dashed/dotted border aesthetic while adhering to the inverted trapezium geometry.

---

### ⌂ Upright Trapezium (Top Narrow → Bottom Wide)

**Role:** Interaction / Action  
**Visual Metaphor:** *"This is a surface you can interact with."*  
Opening outward toward the user, the wider base signifies an affordance, clickable ground, or active tool surface.

**Applications:**
- **Search Bar:** History search input container (`.trapezium-action`).
- **Export Control:** History export button (`.trapezium-action`).
- **Filter Chips:** History category filter buttons (`.trapezium-action`).
- **Navigation Bars:** Bottom dock navigation (`.wireframe-bottom-nav.trapezium-action`) featuring 3 primary tabs in sequential order: **Home**, **History**, and **Edit**.
- **Settings & Input Containers:** Actionable input card container on the Edit page (`.trapezium-action-frame`).
- **Interactive Controls:** Action buttons, forms, and triggers throughout the UI.

---

## CSS Utility Classes

Defined in `artifacts/sorts-me/src/index.css`:

| Class | Shape | Style | Use Case |
|---|---|---|---|
| `.trapezium-info` | ▽ Inverted | Solid / Clipped SVG | Page header tabs |
| `.trapezium-info-frame` | ▽ Inverted | Solid 1px wireframe border | Transaction & summary cards |
| `.trapezium-info-frame-dashed` | ▽ Inverted | Dashed 1px wireframe border | Empty state containers ("Nothing here yet") |
| `.trapezium-action` | ⌂ Upright | Solid / Clipped SVG | Buttons, search inputs, bottom nav |
| `.trapezium-action-frame` | ⌂ Upright | Solid 1px wireframe border | Actionable input forms (Edit settings card) |
| `.trapezium-frame` | ⌂ Upright | Wireframe overlay | Interactive card frames |

---

## App Icon & Brand Geometry

- **Canvas Background:** `#00011B` deep wireframe dark blue with subtle radial depth and rounded squircle border (`rx="116"`).
- **Core Visual Signature:**
  1. **Inverted Trapezium Track (`points="96,112 416,112 360,400 152,400"`):** Represents the information display and the app's signature daily budget gauge.
  2. **Active Progress Stroke (`stroke="#FFFFFF"` with glow):** Represents the budget progress and remaining balance.
  3. **Sorted Transaction Tiers (`3 descending horizontal bars`):** Visualizes the core utility of "Sorts Me" — funneling and categorizing transactions down from wide to narrow with a downward sort indicator.

---

## Icon Asset Organization

All brand and UI icons are unified in the `icons/` directory:

- **Root Icon Directory:** [`icons/`](./icons/)
  - [`icons/app-icon.svg`](./icons/app-icon.svg) (512×512 Master Vector Icon)
  - [`icons/favicon.svg`](./icons/favicon.svg) (Browser Tab SVG Favicon)
  - [`icons/sorts-me-icon.tsx`](./icons/sorts-me-icon.tsx) (React SVG Component)
  - [`icons/README.md`](./icons/README.md) (Asset documentation and usage guide)
- **Public Assets:** [`artifacts/sorts-me/public/icons/`](./artifacts/sorts-me/public/icons/)
- **Component Module:** [`artifacts/sorts-me/src/components/icons/`](./artifacts/sorts-me/src/components/icons/)
