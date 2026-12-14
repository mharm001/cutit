# CutIt cabinet planner

Open [CutIt](https://harmant.app/cutit/) or start Vite and visit `/cutit/`. Plan the opening, cabinets, fronts and drawer boxes, check the assembly in 3D, then print the cutting layouts in Shop. Earlier planner and study bookmarks redirect to the same app.

Use **Project** to name, download or reopen a design. The active design, selected parts, scrap inventory and cut progress are saved in this browser. Download a copy to move to a different device or address. The [usability review](docs/cabinet-planner-review.md) covers measurement conventions and verification limits.

## Design and review

In **Space**, choose **Cabinet body** to have doors and applied drawer faces project beyond the entered depth. Choose **Closed fronts** when the finished set must fit inside that depth. Saved designs from before this choice retain their closed depth and back settings.

In **Cabinets**, choose **No back**, **Back stringers** or **Full back** for each cabinet. New cabinets have an open back. Rear stringers and top stringers have independent widths. Select **Copy configuration** beside the drawing to reuse the back, top or both on selected cabinets or all other cabinets. Each destination keeps its width, fronts and drawer settings. Use **Undo** to reverse the copy.

Under **Cabinets → Plywood for this set**, select each sheet's **Nominal** size for purchasing. Enter its measured thickness under **Actual**. A 3/4″ sheet might measure 45/64″, for example. New drawer bottoms start at an estimated 1/2″. Older projects retain their original thickness, including 1/4″. Shop flags estimates and separates sheets with different measured thicknesses.

Type mixed inches such as `18 17/32`, enter a decimal caliper reading or use the arrow to choose a 1/64″ mark. **Tape precision** controls automatic sizing. **Live preview** shows the set while you edit.

In **Drawer boxes → Opening, wood & joinery**, change the stock for one cabinet, choose **Use for all drawers**, or return to **Use project stock**. A bottom that measures 31/64″ needs a 31/64″ wide groove. **Bottom groove depth** sets how far that groove extends into the two sides, front and back. Verify the fit on a scrap before cutting the batch.

If the drawer walls and slide are incompatible, the planner can show a labeled **Fit preview**. Confirm your actual walls and hardware. Shop withholds those drawer boxes until the fit is valid. You can still print the separate drawer faces.

In **Drawer boxes**, choose **Locking rabbet** under **Opening, wood & joinery** to see the front-right corner from above. The illustrated joint uses outside-width front and back blanks, even with a flush lip. Each side is shorter by twice the lip. Check the allowance on a test joint with your stock and cutter.

In **Review**, drag to orbit, Shift-drag to pan and pinch or scroll to zoom. With the viewer focused, use the arrow keys, +, − and Home. Select a board in the model or the part list to see its cut size, actual stock and grain. Drag that board outward, double-click to isolate it or use **Explode** to separate the assembly. **Side cutaway** exposes the drawer gaps for the selected cabinet. Escape backs out of an inspection. Browsers without WebGL 2 keep the drawing and part list.

Use **Finishes** in Review or Live preview to choose from six woods, 36 solid colors or a custom hex color. Choose a finish separately for doors and drawer faces, drawer boxes and cabinets. In the color grid, use the arrow keys to browse and Enter to apply. The project saves these choices. They affect appearance only. Set sheet thicknesses separately under **Cabinets**.

## Shop

In **Shop**, choose **Parts to cut** to plan the full project, cabinets only, drawer boxes only, drawer faces only, or doors and drawer faces together. If the boxes are already built, choose **Drawer faces only**. This keeps the separate face panels, accounts for edge banding and recalculates the sheets and saw cuts. Exposed box fronts stay with the drawer boxes. Switching jobs preserves checked pieces.

The shopping list shows nominal plywood sizes next to measured stock. Checkboxes for buying sheets are temporary. Set saw kerf and edge trim, then compare **By cabinet** with the **Summary** of matching parts. Cut sizes are shown along the grain first, then across it. Open an underlined ≈ size for the calculated cut. Select a cut ID in Review to find it on the checklist, then a sheet number to highlight the part and strip. **Print checklist** gives one checkbox per piece. **Print shop packet** adds the relevant assembly and drawer details, matching cuts, scaled sheet layouts, numbered cuts and offcuts.

### Use scrap before buying sheets

1. In **Shop**, choose **Parts to cut**. Set **Saw kerf** and **Edge trim**. Trim includes the kerf and applies to each of the four edges.
2. Open **Scrap inventory** and match the actual and nominal sizes of your plywood. Enter the length **along the grain** first, then the width **across the grain**. Set the quantity. Check **Already square** to skip edge trim on this piece. Choose **Add offcut**.
3. Check **From scrap** and **Sheets to buy**. CutIt compares layouts by new sheets needed, then saw cuts, stock area, blade loss and largest leftover. It may leave an offcut unused if using it saves no sheets. Clear **Use scrap** to compare full sheets alone.
4. The printed maps identify each offcut by its S number. Grain always runs left to right. A number such as 1-A identifies a strip on the first layout.
5. **Save planned offcuts** sets aside one list of expected leftovers at least 2″ × 2″. The current maps stay intact. If you revise the plan before cutting, choose **Discard plan** and save the new leftovers.
6. After finishing every cut on the saved list, choose **Update inventory after cutting**. Confirm to remove all used offcuts, add the leftovers as square stock and recalculate. Inventory belongs to this project.

[Try the two-set example](https://harmant.app/cutit/?example=offcuts#shop). With 1/8″ kerf, 1/8″ trim per edge and 45/64″ actual stock, the twelve drawer faces fit on 48″ × 43″ and 48″ × 47″ offcuts with grain along 48″. The example asks before replacing an open project.

## Setup

```bash
npm install
npm run dev
```

## Test the planner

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

Vite, JavaScript, SVG, WebGL 2, localStorage and a service worker for offline use.
