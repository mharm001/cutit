# CutIt — Plywood Cut Calculator

A plywood cut optimizer for cabinet construction. Enter your space dimensions, number of cabinets, and stock thickness — get optimized cut diagrams with step-by-step instructions for your tracksaw and MFT.

## Features

- **Space-based layout** — enter total opening width, divide into cabinets, multiply for repeated sets
- **Cabinet groups** — different dimensions per group (A, B, C), each with its own reference diagram
- **Pocket hole construction** — automatic panel sizing (sides, top/bottom, back, stringers)
- **Two stock thicknesses** — cabinet stock and back stock with actual (not nominal) dimensions
- **Cut planning** — compares grain-preserving strip layouts on 4×8 stock and available scraps. It ranks candidates by sheets to buy, saw passes, stock area, kerf loss and largest offcut. A remaining factory edge counts as a finished edge.
- **Cabinet widths and fronts** — use equal or measured cabinet widths, allow for reveals and edge banding, and cut the full project, drawer faces only, or doors and drawer faces together.
- **Step-by-step cut guides** — numbered rip and crosscut passes, including shared trims
- **Visual blueprints** — SVG diagrams with dimensions, color-coded by panel type
- **Shop printouts** — in Cut plan, choose **Print checklist** for one checkbox per physical piece with its ID, grain-oriented cut dimensions and actual stock thickness. **Print cut sheets** includes that checklist with the diagrams and cutting sequence.
- **Project save/load** — localStorage persistence for managing multiple projects
- **Scrap inventory** — save planned offcuts with the project and mark pieces on hand once cut
- **Shopping list** — checkbox list of sheets to buy, grouped by nominal thickness
- **PWA support** — install on iPhone/iPad home screen, works offline

## Setup

```bash
npm install
npm run dev
```

## Test the calculator

Run `npm test` for the calculation tests. For the browser flows, install Chromium once with
`npx playwright install chromium`, then run `npm run test:flow`. This builds the app and
serves it locally on port 4189. The tests enter measurements through the form and check
the dimensions and shopping list shown to the user. Pull requests targeting `main` run both
suites, and the Pages workflow runs them again before deployment.

## Deploy to GitHub Pages

1. Set `base: "/your-repo-name/"` in `vite.config.js`
2. Push to GitHub — the included GitHub Actions workflow builds and deploys automatically
3. Enable Pages in repo Settings → Pages → Source → GitHub Actions

## Install as App (PWA)

Visit the deployed URL on your phone, tap Share → "Add to Home Screen". The app works offline after the first visit.

## Tech

React 18, Vite, SVG rendering, localStorage, Service Worker.
