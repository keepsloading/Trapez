# Sorts-Me App Icons

This folder unifies all brand and UI icon assets for the **Sorts-Me** application.

---

## Icon Assets

| Asset | Format | Resolution | Description | Purpose |
|---|---|---|---|---|
| [`app-icon.svg`](./app-icon.svg) | SVG | 512×512 | Full vector app icon with squircle container, `#00011B` background, inverted trapezium budget gauge arc, and 3 descending transaction tiers. | App stores, PWA manifest, desktop/mobile launcher. |
| [`favicon.svg`](./favicon.svg) | SVG | Scalable | Lightweight browser favicon matching brand geometry. | Web browser tab favicon. |
| [`sorts-me-icon.tsx`](./sorts-me-icon.tsx) | TypeScript / React | Scalable | Reusable React SVG component (`<SortsMeIcon size={...} className={...} />`). | In-app UI components & headers. |

---

## Design Specifications

- **Background Color:** `#00011B` (Deep wireframe navy/black) with subtle radial depth (`#0a0d36` at 35% radius).
- **Outer Frame:** Squircle with `rx="116"` and 1px wireframe border at 12% opacity.
- **Budget Gauge:** Inverted trapezium (`points="96,112 416,112 360,400 152,400"`):
  - Inactive track: 14% white stroke
  - Active spending progress: Crisp white stroke with subtle bloom glow filter.
- **Transaction Tiers:** 3 horizontal sorting layers descending from wide to narrow, reflecting the core "Sorts Me" categorization model.
