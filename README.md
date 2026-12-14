# CutIt — Plywood Cut Calculator

A plywood cut optimizer for cabinet construction. Enter your space dimensions, number of cabinets, and stock thickness — get optimized cut diagrams with step-by-step instructions for your tracksaw and MFT.

## Cabinet planner

Open **Cabinet planner** from the calculator or visit `/cutit/planner/` after starting Vite. The planner follows Space → Cabinets → Fronts → Drawer boxes → Review → Shop. The old study address redirects to the planner.

Use **Project** to name, download or reopen a design. The active design and its cut progress are saved in this browser. The planner and sheet calculator keep separate projects. The [usability review](docs/cabinet-planner-review.md) covers the sample set, measurement conventions and verification limits.

In **Space**, choose **Cabinet body** to have doors and applied drawer faces project beyond the entered depth. Choose **Closed fronts** when the finished set must fit inside that depth. Saved designs from before this choice retain their closed depth and back settings.

In **Cabinets**, choose **No back**, **Back stringers** or **Full back** for each cabinet. New cabinets have an open back. Rear stringers and top stringers have independent widths. Select **Copy configuration** beside the drawing to reuse the back, top or both on selected cabinets or all other cabinets. Each destination keeps its width, fronts and drawer settings. Use **Undo** to reverse the copy.

Under **Cabinets → Plywood for this set**, select each sheet's **Nominal** size for purchasing. Enter its measured thickness under **Actual**. A 3/4″ sheet might measure 45/64″, for example. New drawer bottoms start at an estimated 1/2″. Older projects retain their original thickness, including 1/4″. Shop flags estimates and separates sheets with different measured thicknesses.

Type mixed inches such as `18 17/32`, enter a decimal caliper reading or use the arrow to choose a 1/64″ mark. **Tape precision** controls automatic sizing. **Live preview** shows the set while you edit.

In **Drawer boxes → Opening, wood & joinery**, change the stock for one cabinet, choose **Use for all drawers**, or return to **Use project stock**. A bottom that measures 31/64″ needs a 31/64″ wide groove. **Bottom groove depth** sets how far that groove extends into the two sides, front and back. Verify the fit on a scrap before cutting the batch.

If the drawer walls and slide are incompatible, the planner can show a labeled **Fit preview**. Confirm your actual walls and hardware. Shop withholds those drawer boxes until the fit is valid. You can still print the separate drawer faces.

In **Drawer boxes**, choose **Locking rabbet** under **Opening, wood & joinery** to see the front-right corner from above. The illustrated joint uses outside-width front and back blanks, even with a flush lip. Each side is shorter by twice the lip. Check the allowance on a test joint with your stock and cutter.

In **Review**, drag to orbit, Shift-drag to pan and pinch or scroll to zoom. With the viewer focused, use the arrow keys, +, − and Home. Select a board in the model or the part list to see its cut size, actual stock and grain. Drag that board outward, double-click to isolate it or use **Explode** to separate the assembly. **Side cutaway** exposes the drawer gaps for the selected cabinet. Escape backs out of an inspection. Browsers without WebGL 2 keep the drawing and part list.

Use **Finishes** in Review or Live preview to choose from six woods, 36 solid colors or a custom hex color. Choose a finish separately for doors and drawer faces, drawer boxes and cabinets. In the color grid, use the arrow keys to browse and Enter to apply. The project saves these choices. They affect appearance only. Set sheet thicknesses separately under **Cabinets**.

In **Shop**, choose **Parts to cut** to plan the full project, cabinets only, drawer boxes only, drawer faces only, or doors and drawer faces together. If the boxes are already built, choose **Drawer faces only**. This keeps the separate face panels, accounts for edge banding and recalculates the sheets and saw cuts. Exposed box fronts stay with the drawer boxes. Switching jobs preserves checked pieces.

The shopping list shows nominal plywood sizes next to measured stock. Checkboxes for buying sheets are temporary. Set saw kerf and edge trim, then compare **By cabinet** with the **Summary** of matching parts. Cut sizes are shown along the grain first, then across it. Open an underlined ≈ size for the calculated cut. Select a cut ID in Review to find it on the checklist, then a sheet number to highlight the part and strip. **Print checklist** gives one checkbox per piece. **Print shop packet** adds the relevant assembly and drawer details, matching cuts, scaled sheet layouts, numbered cuts and offcuts. The planner uses the calculator’s strip optimizer with new 4 × 8 ft sheets grouped by thickness. The calculator manages its own scrap inventory.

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
