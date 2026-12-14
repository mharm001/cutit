import { test, expect } from "@playwright/test";

test.use({
  baseURL: process.env.CUTIT_STUDY_URL || "http://127.0.0.1:4189/cutit/",
});

const stage = (page, name) =>
  page
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();
const button = (page, name) => page.getByRole("button", { name, exact: true });
const cabinet = (page, n) =>
  page
    .getByRole("button", { name: new RegExp("^Cabinet " + n + " ·") })
    .click();
const fronts = (page) => page.locator("#inspection tbody tr");
const boxes = (page) => page.locator("#boxSheet article");

test("the three equal cases share front sizes and the end gaps account for every inch", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  for (const [mode, caseWidth, faceWidth, endGap] of [
    ["Exact", "19 23/24″", "19 7/8″", "1/16″"],
    ["1/8″", "19 7/8″", "19 3/4″", "1/8″"],
    ["1/16″", "19 15/16″", "19 13/16″", "1/8″"],
  ]) {
    await button(page, mode).click();
    await expect(page.locator("#caseDiagram .bay")).toHaveText(
      Array(3).fill(caseWidth),
    );
    await stage(page, "Fronts");
    for (const i of [1, 2, 3]) {
      await cabinet(page, i);
      await expect(fronts(page).first().locator("td").first()).toHaveText(
        faceWidth,
      );
      await expect(page.locator("#inspection")).toContainText(
        "1/16″ between adjacent fronts and " + endGap + " at each end",
      );
    }
    await stage(page, "Cabinets");
  }
  await stage(page, "Shop");
  await page.locator("#cutChecklist .cut-group > summary").nth(2).click();
  await expect(
    page.getByRole("row", { name: /Drawer 1 · decorative front/ }).first(),
  ).toContainText("19 11/16″ × 4 3/8″");
});

test("copy a four-drawer design while keeping the other cabinet's measured opening; undo or edit independently", async ({
  page,
}) => {
  await page.goto("./#fronts");
  await page.getByLabel("Drawer count", { exact: true }).selectOption("4");
  await button(page, "Same height").click();
  await stage(page, "Drawer boxes");
  await expect(boxes(page)).toHaveCount(4);
  await cabinet(page, 3);
  await page.getByText("Opening, wood & joinery", { exact: true }).click();
  await page.getByLabel("Clear opening width (in)").fill("18 1/4");
  await stage(page, "Fronts");
  await button(page, "Copy Cabinet 2 · 4 drawers").click();
  await expect(fronts(page)).toHaveCount(4);
  await button(page, "Undo copy").click();
  await expect(fronts(page)).toHaveCount(3);
  await button(page, "Copy Cabinet 2 · 4 drawers").click();
  await stage(page, "Drawer boxes");
  await expect(boxes(page)).toHaveCount(4);
  await expect(page.getByLabel("Clear opening width (in)")).toHaveValue(
    "18 1/4",
  );
  await expect(page.locator("#boxClear")).toContainText("18 1/4″ wide");
  await expect(boxes(page).first()).toContainText("Clear above box");
  await stage(page, "Fronts");
  await page.getByLabel("Drawer count", { exact: true }).selectOption("2");
  await cabinet(page, 2);
  await expect(fronts(page)).toHaveCount(4);
  await stage(page, "Drawer boxes");
  await expect(boxes(page).locator("h3")).toHaveText([
    "Drawer 1",
    "Drawer 2",
    "Drawer 3",
    "Drawer 4",
  ]);
  await expect(page.getByRole("table")).toHaveCount(0);
  await button(page, "Continue to Review →").click();
  await expect(page.locator("#reviewCabinets")).toContainText("4 drawers");
  await expect(page.locator("#reviewCabinets")).toContainText("2 drawers");
  await button(page, "Fronts closed").click();
  await expect(
    page.getByRole("img", { name: /with fronts closed/ }),
  ).toBeVisible();
});

test("change the space, find a fit issue, correct the hardware, and track one checkbox per physical piece", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.getByLabel("Clear width (in)").fill("60 1/4");
  await page.getByLabel("Side allowance at right (in)").fill("1/4");
  await page.getByLabel("Identical sets", { exact: true }).fill("1");
  await expect(page.locator("#builtWidth")).toHaveText("60″");
  await page.getByLabel("Usable depth (in)").fill("17");
  await stage(page, "Drawer boxes");
  await expect(boxes(page)).toHaveCount(0);
  await stage(page, "Review");
  await expect(page.locator("#reviewCabinets .err")).toHaveCount(2);
  await stage(page, "Shop");
  await expect(
    page.getByRole("button", { name: "Print shop packet" }),
  ).toBeEnabled();
  await expect(page.locator("#projectSummary")).toContainText(
    "Partial checklist",
  );
  await expect(page.locator("#cutChecklist input")).toHaveCount(22);
  await stage(page, "Drawer boxes");
  await page.getByText("Opening, wood & joinery", { exact: true }).click();
  for (const n of ["1", "2"]) {
    await cabinet(page, Number(n) + 1);
    await page.getByLabel("Runner length").selectOption("0");
    await expect(boxes(page)).toHaveCount(3);
    await expect(page.locator("#boxStatus")).toContainText("15″ Blum");
  }
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("0 of 52 pieces cut");
  await page.locator("#cutChecklist summary").first().click();
  const check = page.getByRole("checkbox", {
    name: "Set 1, Cabinet 1, Cabinet sides, piece 1",
    exact: true,
  });
  await check.check();
  await expect(page.locator("#cutProgress")).toHaveText("1 of 52 pieces cut");
  await page.reload();
  await expect(page.locator("#cutProgress")).toHaveText("1 of 52 pieces cut");
  await stage(page, "Space");
  await page.getByLabel("Identical sets", { exact: true }).fill("2");
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("1 of 104 pieces cut");
  await expect(page.locator("#finalCuts")).toContainText(
    "12 drawer boxes · 12 pairs of slides",
  );
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.getByText("Cut by set", { exact: true })).toHaveCount(3);
  await expect(page.locator("#cutChecklist input:visible")).toHaveCount(104);
  await expect(page.locator("#slideTicket")).toBeHidden();
});

test("a narrow screen shows every drawer, the assembled project, and the cut list ahead of slide setup", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("./#boxes");
  await expect(boxes(page).locator("h3")).toHaveText([
    "Drawer 1",
    "Drawer 2",
    "Drawer 3",
  ]);
  await expect(
    page.locator('#boxSheet [data-axis="Height"] .axis-value').first(),
  ).toContainText("2 13/16″");
  await expect(
    page.locator('#boxSheet [data-axis="Height"] .axis-value').last(),
  ).toContainText("10 1/8″");
  for (const name of [
    "Space",
    "Cabinets",
    "Fronts",
    "Drawer boxes",
    "Review",
    "Shop",
  ]) {
    await stage(page, name);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await expect(page.locator("#finalCuts + #slideSetup")).toBeVisible();
  await expect(page.locator("#cutProgress")).toHaveText("0 of 52 pieces cut");
  await expect(
    page.locator(".sheet-page").last().locator(".saw-step").first(),
  ).toContainText("Measure 34 271/1016″ (≈34 1/4″) along the 48″ edge.");
});

test("change the cabinet count, leave a bay open, and see the unused width and revised project totals", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.getByLabel("Clear width (in)").fill("80 1/4");
  await page.getByLabel("Side allowance at right (in)").fill("1/4");
  await stage(page, "Cabinets");
  await page
    .getByRole("combobox", { name: "Cabinets per set" })
    .selectOption("4");
  await expect(page.locator("#caseDiagram .bay")).toHaveText(
    Array(4).fill("20″"),
  );
  await expect(page.locator("#widthRemainder")).toHaveText("1/4″");
  await stage(page, "Review");
  await expect(page.locator("#reviewCabinets > div")).toHaveCount(4);
  await expect(page.locator("#reviewCabinets > div").last()).toContainText(
    "Open bay",
  );
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("0 of 57 pieces cut");
  await stage(page, "Cabinets");
  await page
    .getByRole("combobox", { name: "Cabinets per set" })
    .selectOption("1");
  await stage(page, "Drawer boxes");
  await expect(boxes(page)).toHaveCount(0);
  await expect(page.locator("#boxStatus")).toContainText("has a door");
  await stage(page, "Review");
  await expect(page.locator("#reviewModes")).toBeHidden();
  await expect(page.locator("#modelPart option")).toHaveCount(7);
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("0 of 6 pieces cut");
});

test("a rabbet is flush behind a face and only exposed box fronts can have a lip", async ({
  page,
}) => {
  await page.goto("./#boxes");
  await page.getByText("Opening, wood & joinery", { exact: true }).click();
  await page.getByLabel("Corner joint").selectOption("rabbet");
  const lip = page.getByLabel("Outside lip at each end (in)");
  await expect(lip).toHaveValue("0");
  await expect(lip).toBeDisabled();
  await expect(boxes(page)).toHaveCount(3);
  await expect(page.locator("#cornerView svg")).toHaveAccessibleName(/Lip 0″/);
  await expect(page.locator("#cornerView")).toContainText("outside box width");
  const seam = () =>
    page
      .locator("#cornerView polygon")
      .evaluateAll((pieces) =>
        pieces.map((piece) => Array.from(piece.points, (p) => [p.x, p.y])),
      );
  const [end, side] = await seam();
  expect(side.slice(1, -1)).toEqual(end.slice(2, -1));
  // From the outside in, the seam turns back on itself between the shoulders.
  const depths = side.slice(1, -1).map(([, y]) => y);
  expect(depths.some((y, i) => y > depths[i - 1])).toBe(true);
  const sides = boxes(page).first().locator(".part-sizes dd").nth(1);
  await expect(sides).toContainText("18″ × ");
  const geometry = () =>
    boxes(page)
      .first()
      .locator("polygon")
      .evaluateAll((parts) => parts.map((p) => p.getAttribute("points")));
  const flush = await geometry();
  const widthDimension = (side) =>
    boxes(page).first().locator(`[data-axis="${side} width"]`);
  await expect(widthDimension("Outside").locator(".axis-name")).toHaveText(
    "Outside width · front & back cut",
  );
  const flushCut = await widthDimension("Outside")
    .locator(".axis-value")
    .textContent();
  await stage(page, "Fronts");
  await button(page, "Exposed box fronts").click();
  await expect(page.locator("#inspection caption")).toHaveText(
    "Exposed box fronts",
  );
  await stage(page, "Drawer boxes");
  await expect(lip).toBeEnabled();
  await expect(lip).toHaveValue("0");
  await lip.fill("1/4");
  await expect(page.locator("#cornerView svg")).toHaveAccessibleName(
    /Lip 1\/4″/,
  );
  expect(await seam()).not.toEqual([end, side]);
  expect(await geometry()).not.toEqual(flush);
  await expect(widthDimension("Inside").locator(".axis-name")).toHaveText(
    "Inside width",
  );
  await expect(widthDimension("Outside").locator(".axis-name")).toHaveText(
    "Outside width · front & back cut",
  );
  const lippedCut = await widthDimension("Outside")
    .locator(".axis-value")
    .textContent();
  expect(lippedCut).toBe(flushCut);
  await expect(sides).toContainText("17 1/2″ × ");
  await stage(page, "Review");
  await button(page, "Fronts closed").click();
  const render = () => page.locator("#renderView svg").innerHTML();
  const exposed = await render();
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("0 of 49 pieces cut");
  await page.emulateMedia({ media: "print" });
  await expect(
    page.locator("#printGuide .locking-corner"),
  ).toHaveAccessibleName(/Lip 1\/4″/);
  await expect(page.locator("#printGuide")).toContainText("outside box width");
  await page.emulateMedia({ media: "screen" });
  const pieces = page.locator('#cutChecklist [data-cab="1"]');
  const endBoard = pieces
    .locator("tr")
    .filter({ hasText: "Drawer 1 · box front & back" })
    .locator("td")
    .first();
  await expect(endBoard).toContainText(lippedCut + " × ");
  await expect(
    pieces.locator("tr").filter({ hasText: "decorative front" }),
  ).toHaveCount(0);
  await expect(
    pieces.locator("tr").filter({ hasText: "Drawer 1 · box sides" }),
  ).toContainText("17 1/2″");
  await page.reload();
  await stage(page, "Drawer boxes");
  await page.getByText("Opening, wood & joinery", { exact: true }).click();
  await expect(lip).toHaveValue("1/4");
  await page
    .getByRole("combobox", { name: "Drawer fronts", exact: true })
    .selectOption("separate");
  await expect(lip).toBeDisabled();
  await expect(lip).toHaveValue("0");
  expect(await geometry()).toEqual(flush);
  await stage(page, "Review");
  expect(await render()).not.toEqual(exposed);
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("0 of 52 pieces cut");
  await expect(endBoard).toContainText(flushCut + " × ");
  await expect(
    pieces.locator("tr").filter({ hasText: "decorative front" }),
  ).toHaveCount(3);
  await stage(page, "Drawer boxes");
  await page
    .getByRole("combobox", { name: "Drawer fronts", exact: true })
    .selectOption("exposed");
  await expect(lip).toHaveValue("1/4");
  await stage(page, "Shop");
  await expect(
    pieces.locator("tr").filter({ hasText: "Drawer 1 · box sides" }),
  ).toContainText("17 1/2″");
});

test("an older cabinet with a saved lip and separate faces reopens flush", async ({
  page,
}) => {
  await page.goto("./#boxes");
  await page.evaluate(() => {
    const key = "cutit-cabinet-design-v1";
    const design = JSON.parse(localStorage.getItem(key));
    design.cabinets[1].box = { joint: "rabbet", lip: "1/4" };
    delete design.cabinets[1].separateFaces;
    localStorage.setItem(key, JSON.stringify(design));
  });
  await page.reload();
  await expect(boxes(page)).toHaveCount(3);
  await page.getByText("Opening, wood & joinery", { exact: true }).click();
  const lip = page.locator("#boxLip");
  await expect(lip).toBeDisabled();
  await expect(lip).toHaveValue("0");
  await page.locator("#boxFaceStyle").selectOption("exposed");
  await expect(lip).toHaveValue("0");
  await lip.fill("1/4");
  await stage(page, "Fronts");
  await cabinet(page, 3);
  await button(page, "Copy Cabinet 2 · 3 drawers").click();
  await stage(page, "Drawer boxes");
  await expect(lip).toHaveValue("1/4");
  await page.locator("#boxFaceStyle").selectOption("separate");
  await expect(lip).toBeDisabled();
  await expect(lip).toHaveValue("0");
  await cabinet(page, 2);
  await expect(lip).toBeEnabled();
  await expect(lip).toHaveValue("1/4");
});

test("the shared drawing view labels each edge with its axis and current measurement", async ({
  page,
}) => {
  await page.goto("./#boxes");
  await expect(boxes(page)).toHaveCount(3);
  const axisValues = (axis) =>
    page.locator('#boxSheet [data-axis="' + axis + '"] .axis-value');
  const heights = await axisValues("Height").allTextContents();
  await expect(axisValues("Inside width")).toHaveText(
    Array(3).fill("≈16 5/8″"),
  );
  await expect(axisValues("Outside width")).toHaveText(Array(3).fill("≈18″"));
  for (const axis of ["Outside width", "Inside width", "Depth", "Height"])
    await expect(axisValues(axis)).toHaveCount(3);
  await expect(boxes(page).locator(".box-dimension .span")).toHaveCount(12);
  for (const [i, card] of (await boxes(page).all()).entries()) {
    const sizes = card.locator(".part-sizes dd");
    await expect(sizes).toHaveText([
      "≈16 5/8″ × " + heights[i],
      "18″ × " + heights[i],
      "≈17 1/16″ × 17 1/16″",
    ]);
    await expect(card.getByRole("img")).toHaveAccessibleName(/Assembled box/);
  }
  await stage(page, "Shop");
  const cuts = page.locator('#cutChecklist [data-cab="1"]');
  await cuts.locator(":scope > summary").click();
  const cut = cuts
    .getByRole("row", { name: /Drawer 1 · box front & back/ })
    .getByRole("cell")
    .first();
  await expect(cut).toContainText("≈16 5/8″ × 2 13/16″");
  await expect(cut.getByText(/Tape reference/)).toBeVisible();
  await expect(cut.locator("strong")).toBeVisible();
  await expect(cut).toContainText("16 2447/4064″ × 2 13/16″");
  await cut.getByText(/Tape reference/).click();
  await expect(cut.getByRole("img")).toHaveAccessibleName(
    "Width · about 63% of the way from 16 9/16″ to 16 5/8″",
  );
  await expect(cut.locator(".tape-scale")).toHaveCount(1);
  await page.locator("#installSteps .tape-reference summary").first().click();
  await expect(
    page.locator("#installSteps .tape-interval").first(),
  ).toBeVisible();
  expect(await cuts.innerText()).not.toMatch(/\d\.\d+″/);
  await stage(page, "Cabinets");
  await button(page, "1/8″").click();
  await stage(page, "Drawer boxes");
  await expect(boxes(page).locator(".part-sizes")).toHaveCount(3);
  expect(
    (await page.locator("#boxSheet .axis-value").allTextContents()).join(" "),
  ).not.toMatch(/\/(16|32|64)/);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => document.fonts.ready);
  {
    const inside = await page.locator("#boxSheet svg").evaluateAll((drawings) =>
      drawings.every((image) => {
        const frame = image.viewBox.baseVal;
        return [...image.querySelectorAll("text")].every((text) => {
          const bounds = text.getBBox();
          return (
            bounds.x >= 0 &&
            bounds.y >= 0 &&
            bounds.x + bounds.width <= frame.width &&
            bounds.y + bounds.height <= frame.height
          );
        });
      }),
    );
    expect(inside).toBe(true);
  }
});

test("one offline planner handles the home page and old bookmarks", async ({
  page,
  context,
  baseURL,
}) => {
  // Stop a dedicated server. WebKit's offline emulation blocks the worker itself.
  const { preview } = await import("vite");
  const server = process.env.CUTIT_STUDY_URL
    ? null
    : await preview({
        preview: {
          host: "127.0.0.1",
          port: 0,
          headers: { "Cache-Control": "no-store" },
        },
      });
  const root = server?.resolvedUrls.local[0] ?? baseURL;
  try {
    await page.goto(root);
    await expect(page.locator("#space")).toBeVisible();
    await expect(page.locator("#files a")).toHaveCount(0);
    await page.goto(root + "studies/cabinet-layout/?old=1#boxes");
    await expect(page).toHaveURL(root + "?old=1#boxes");
    await expect(boxes(page)).toHaveCount(3);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
  } finally {
    await server?.close();
  }
  if (!server) await context.setOffline(true);
  await page.reload();
  await expect(boxes(page)).toHaveCount(3);
  await expect(page.locator("img.brand")).toHaveJSProperty("complete", true);
  expect(
    await page.locator("img.brand").evaluate((img) => img.naturalWidth),
  ).toBeGreaterThan(0);
  const missingIcons = await page.evaluate(async () => {
    const manifest = document.querySelector('link[rel="manifest"]').href;
    const { icons } = await (await fetch(manifest)).json();
    const missing = [];
    for (const { src } of icons) {
      const response = await fetch(new URL(src, manifest));
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("image/")
      )
        missing.push(src);
    }
    return missing;
  });
  expect(missingIcons).toEqual([]);
  // Direct links to a stage have a fragment without a preceding query.
  await page.goto(root + "planner/#review");
  await expect(page).toHaveURL(root + "#review");
  await page.reload();
  await expect(page.locator("#modelPart option")).toHaveCount(53);
  await stage(page, "Shop");
  await page.reload();
  await page.locator("#cutScope").selectOption("drawers");
  await expect(page.locator("#sheetPlans rect[data-part]")).toHaveCount(6);
  await page.goto(root);
  await expect(page.locator("#space")).toBeVisible();
  await expect(page.locator("#cutScope")).toHaveValue("drawers");
});

test("a custom height is fixed, overflow stops the affected cuts, and print from another stage refreshes the checklist", async ({
  page,
}) => {
  await page.goto("./#fronts");
  await button(page, "Custom").click();
  const row = page.getByLabel("Drawer 1 (in)");
  await row.fill("5 1/8");
  await expect(fronts(page).first()).toContainText("5 1/8″");
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("0 of 52 pieces cut");
  await stage(page, "Fronts");
  await row.fill("20");
  await expect(page.locator("#issues")).toContainText("exceed");
  await expect(fronts(page)).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator("#projectSummary")).toContainText(
    "Partial checklist",
  );
  await expect(page.locator("#cutChecklist input")).toHaveCount(34);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await row.fill("5 1/8");
  await stage(page, "Space");
  await page.getByLabel("Clear height (in)").fill("28");
  await stage(page, "Fronts");
  await expect(fronts(page).first()).toContainText("5 1/8″");
  await expect(page.locator("#issues")).toBeHidden();
});

test("profile height belongs to the selected cabinet and slide model", async ({
  page,
}) => {
  await page.goto("./#shop");
  const steps = page.locator("#installSteps");
  const before = await steps.innerText();
  await stage(page, "Drawer boxes");
  await page.locator("#boxSettings summary").click();
  await page.getByLabel("Runner length").selectOption("12");
  await expect(page.locator("#boxProposal")).toBeHidden();
  await expect(page.locator("#boxSheet .part-sizes")).toHaveCount(3);
  await expect(page.locator("#profileSpec")).toHaveAttribute(
    "href",
    /563f3050b/,
  );
  await expect(boxes(page)).toHaveCount(3);
  await page.locator("#boxHardwareLink summary").click();
  await page.locator("#boxProfile").fill("1 1/2");
  await expect(boxes(page)).toHaveCount(3);
  await stage(page, "Shop");
  await expect(steps).not.toHaveText(before);
  await page.locator("#shopCabinet").selectOption("2");
  expect(await steps.innerText()).toBe(before);
  await page.reload();
  expect(await steps.innerText()).toBe(before);
  await page.locator("#shopCabinet").selectOption("1");
  await expect(page.locator("#bracketH")).toHaveValue("1 1/2");
  await stage(page, "Drawer boxes");
  await page.locator("#boxSettings summary").click();
  await page.getByLabel("Slide model").selectOption("563H");
  await expect(page.locator("#boxProfile")).toHaveValue("");
  await page.getByLabel("Drawer wall thickness (in)").fill("1/2");
  await page.locator("#boxHardwareLink summary").click();
  await page.locator("#boxProfile").fill("1 1/2");
  await expect(boxes(page)).toHaveCount(3);
  await expect(page.locator("#boxStatus")).toContainText("563H");
});

test("switching units preserves the geometry, hardware, and checked pieces, including new thickness settings", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await stage(page, "Space");
  await button(page, "Closed fronts").click();
  await stage(page, "Cabinets");
  await button(page, "Full back").click();
  await page.getByLabel("Back thickness (in)").fill("1/2");
  await button(page, "Use this back on all cabinets").click();
  await page.getByLabel("Door & drawer face thickness (in)").fill("3/4");
  await stage(page, "Shop");
  const group = page.locator(".cut-group").first();
  await group.locator("summary").first().click();
  await expect(group.locator("tr").nth(1)).toContainText("22 1/4″");
  await group.locator("input").first().check();
  await page.locator("#units").selectOption("mm");
  await expect(group.locator("tr").nth(1)).toContainText("565.15 mm");
  await expect(page.locator("#cutProgress")).toContainText("1 of 55");
  await stage(page, "Space");
  await expect(page.getByLabel("Clear width (mm)")).toHaveValue("1520.825");
  await page.getByLabel("Usable depth (mm)").fill("635");
  await page.reload();
  await expect(page.getByLabel("Usable depth (mm)")).toHaveValue("635");
  await stage(page, "Cabinets");
  await button(page, "1 mm").click();
  await stage(page, "Drawer boxes");
  await expect(page.locator("#boxSheet")).toContainText("mm");
  await page.locator("#units").selectOption("in");
  await expect(page.locator("#boxSheet")).not.toContainText("/127");
  await stage(page, "Cabinets");
  await expect(button(page, "1 mm")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#caseDiagram .bay").first()).toHaveText(
    "≈19 59/64″",
  );
  await expect(page.locator("#widthExplanation")).toContainText("506 mm");
  await expect(page.locator("#widthExplanation")).toContainText(
    "nearest 1/64″",
  );
  await page.locator("#copyFrame").click();
  await expect(page.locator("#copyTargets")).toContainText("≈19 59/64″ wide");
  await page.keyboard.press("Escape");
  await stage(page, "Fronts");
  await expect(page.locator("#positionInfo")).not.toContainText("/2032");
  await stage(page, "Review");
  await expect(page.locator("#reviewCabinets")).toContainText(
    "≈19 59/64″ outside width",
  );
  await expect(page.locator("#assemblyStats")).not.toContainText("/127");
  await stage(page, "Space");
  await expect(page.getByLabel("Usable depth (in)")).toHaveValue("25");
  await expect(page.getByLabel("Clear width (in)")).toHaveValue("59 7/8");
  await stage(page, "Shop");
  await expect(page.locator("#checkWarning")).toContainText("no longer match");
  await expect(page.locator("#projectSummary")).not.toContainText("/127");
  await expect(
    page
      .locator("#printGuide .slide-schedule tbody tr")
      .nth(1)
      .locator("td")
      .first(),
  ).toContainText("on tape");
  await expect(
    page.locator("#cabinetLedger .cabinet-reference").first(),
  ).toContainText("≈19 59/64″ wide");
  expect(await page.locator("#cabinetLedger").innerText()).not.toMatch(
    /\/(127|254|508|1016|2032|4064)″/,
  );
});

test("measured opening warnings pair the inch mark with the original metric grid", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await page.locator("#units").selectOption("mm");
  await button(page, "1 mm").click();
  await page.locator("#units").selectOption("in");
  await stage(page, "Drawer boxes");
  await page.locator("#boxSettings summary").click();
  await page.locator("#boxWidth").fill("18 1/2");
  await expect(page.locator("#boxClear")).toContainText(
    /differs from the plan by ≈1\/64″ \(0\.381[23] mm\)/,
  );
  await stage(page, "Shop");
  await expect(page.locator("#projectSummary")).toContainText(
    /Measured opening 18 1\/2″ differs from the planned ≈18 33\/64″ \(470\.281[23] mm\)/,
  );
});

test("a stale tab and a damaged saved project cannot overwrite another design", async ({
  page,
  context,
}) => {
  const key = "cutit-cabinet-design-v1";
  await page.goto("./#space");
  const stale = await context.newPage();
  await stale.goto(page.url());
  await page.getByLabel("Clear width (in)").fill("70");
  await expect(stale.locator("#storageWarning")).toContainText("Another tab");
  await stale.getByLabel("Clear width (in)").fill("80");
  await page.reload();
  await expect(page.getByLabel("Clear width (in)")).toHaveValue("70");
  const damaged = await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.cabinets[1].box.width = 123;
    const raw = JSON.stringify(data);
    localStorage.setItem(key, raw);
    return raw;
  }, key);
  await page.reload();
  await expect(page.locator("#storageWarning")).toContainText("left untouched");
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    damaged,
  );
});

test("project download and import round-trip the design and checklist", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await page.locator("#defaultBottom").fill("0.472");
  await page.locator("#units").selectOption("mm");
  await expect(page.locator("#defaultBottom")).toHaveValue("11.9888");
  await page.locator("#units").selectOption("in");
  await expect(page.locator("#defaultBottom")).toHaveValue("0.472");
  await stage(page, "Review");
  await page.locator("#finishPanel summary").click();
  await button(page, "Cherry").click();
  await stage(page, "Shop");
  await expect(page.locator("#stockSummary")).toContainText("Actual 0.472″");
  await page.locator(".cut-group > summary").first().click();
  await page.locator("#cutChecklist input").first().check();
  await page.locator("#projectMenu").click();
  await page.getByLabel("Project name").fill("Pantry");
  const download = page.waitForEvent("download");
  await page.getByText("Download project").click();
  const path = await (await download).path();
  page.on("dialog", (d) => d.accept());
  await page.getByText("New project").click();
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("0 of 52 pieces cut");
  await expect(page.locator("#stockSummary")).toContainText(
    "Verify actual thickness",
  );
  await page.locator("#projectMenu").click();
  await page.locator("#fileInput").setInputFiles(path);
  await expect(page.locator("#files")).toBeHidden();
  await stage(page, "Shop");
  await expect(page.locator("#projectSummary")).toContainText("Pantry");
  await expect(page.locator("#cutProgress")).toHaveText("1 of 52 pieces cut");
  await expect(page.locator("#stockSummary")).toContainText("Actual 0.472″");
  await expect(page.locator("#printGuide")).toContainText("0.472″ wide");
  await expect(page.locator(".sheet-title").last()).toContainText(
    "0.472″ stock (1/2″ nominal)",
  );
  await stage(page, "Review");
  await expect(
    page.locator('#finishTargets [data-group="fronts"]'),
  ).toContainText("Cherry");
});

test("the phone workflow explains the unused space, exposes a cabinet-specific fix, and keeps each cut together", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("./");
  await expect(page.locator("#spaceCaption")).toContainText(
    "1/16″ left by rounding",
  );
  await page.locator("#advance").click();
  await button(page, "Fill the space").click();
  await expect(page.locator("#widthExplanation")).toContainText(
    "Cabinet 2 is 1/16″ wider",
  );
  await button(page, "Identical widths").click();
  await stage(page, "Drawer boxes");
  await page.locator("#boxSettings summary").click();
  await page.locator("#boxStock").fill("1/2");
  await expect(page.locator("#boxStatus")).toContainText("563H");
  await expect(page.locator("#issues")).toBeHidden();
  await page.locator("#boxStock").fill("45/64");
  await stage(page, "Shop");
  await page.locator("#jumpCuts").click();
  await page.locator("#toggleGroups").click();
  await expect(page.locator("#cutChecklist input:visible")).toHaveCount(52);
  const sizes = page.locator("#cutChecklist td strong");
  expect(
    await sizes.evaluateAll((items) =>
      items.every(
        (tag) =>
          tag.clientHeight <=
          Math.ceil(parseFloat(getComputedStyle(tag).lineHeight)),
      ),
    ),
  ).toBe(true);
  await page.locator("#checkUnits").click();
  await expect(sizes.first()).toContainText("mm");
  await page.locator("#toggleGroups").click();
  await expect(page.locator("#cutChecklist input:visible")).toHaveCount(0);
});

test("a removed cabinet returns with its settings after reload, and large lists open on demand", async ({
  page,
}) => {
  await page.goto("./#fronts");
  await cabinet(page, 3);
  await page.locator("#drawerCount").selectOption("4");
  await button(page, "Same height").click();
  await stage(page, "Cabinets");
  await page.locator("#caseCount").selectOption("2");
  await page.reload();
  await expect(page.locator("#saveStatus")).toContainText("Saved");
  await page.locator("#caseCount").selectOption("3");
  await stage(page, "Fronts");
  await cabinet(page, 3);
  await expect(fronts(page)).toHaveCount(4);
  await stage(page, "Space");
  await page.getByLabel("Identical sets").fill("20");
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("0 of 1160 pieces cut");
  await expect(page.locator("#cutChecklist input")).toHaveCount(0);
  await page.locator(".cut-group>summary").first().click();
  await expect(page.locator("#cutChecklist input")).toHaveCount(120);
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator("#cutChecklist input:visible")).toHaveCount(1160);
});

test("oversize pasted measurements cannot disable autosave", async ({
  page,
}) => {
  await page.goto("./#boxes");
  await page.locator("#boxSettings summary").click();
  const width = page.locator("#boxWidth");
  await width.fill("1".repeat(300));
  await expect(width).toHaveValue("1".repeat(48));
  await expect(page.locator("#saveStatus")).toContainText("Saved");
  await expect(page.locator("#storageWarning")).toBeHidden();
  await width.fill("18 1/2");
  await page.reload();
  await expect(width).toHaveValue("18 1/2");
});

test("the planner keeps a usable project when saving fails and offers a download", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error("Storage denied");
    };
  });
  await page.goto("./#space");
  await page.getByLabel("Clear width (in)").fill("60");
  await expect(page.locator("#saveStatus")).toHaveText("Unsaved");
  await expect(page.locator("#storageWarning")).toContainText("Download");
  await expect(page.locator("#builtWidth")).toHaveText("60″");
  await page.locator("#projectMenu").click();
  await expect(page.locator("#exportDesign")).toBeEnabled();
});

test("a measured Auto runner is rechecked if a depth change selects different hardware", async ({
  page,
}) => {
  await page.goto("./#boxes");
  await page.locator("#boxSettings summary").click();
  await page.getByLabel("Runner length").selectOption("0");
  await expect(page.locator("#boxStatus")).toContainText("21″ Blum");
  await page.locator("#boxHardwareLink summary").click();
  await page.locator("#boxProfile").fill("1 7/8");
  await stage(page, "Space");
  await page.getByLabel("Usable depth (in)").fill("21");
  await stage(page, "Drawer boxes");
  await expect(page.locator("#boxStatus")).toContainText("different runner");
  await expect(boxes(page)).toHaveCount(0);
  await page.locator("#resetBoxProfile").click();
  await expect(page.locator("#boxStatus")).toContainText("18″ Blum");
  await expect(boxes(page)).toHaveCount(3);
});

test("mixed inches, automatic widths and units preserve the selected cabinet and live drawing", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await button(page, "Measured").click();
  await button(page, "Live preview").click();
  const preview = page.locator("#previewDrawing svg");
  const before = await preview.innerHTML();
  const whole = page.getByLabel("Cabinet 1 (in)", { exact: true });
  const fraction = page.getByLabel("Cabinet 1 fraction");
  await whole.fill("14");
  await fraction.selectOption("3/8");
  await expect(page.locator("#caseDiagram button").first()).toHaveText(
    "14 3/8″",
  );
  expect(await preview.innerHTML()).not.toBe(before);
  await page.locator("#units").selectOption("mm");
  await expect(fraction).toBeHidden();
  await expect(page.getByLabel("Cabinet 1 (mm)", { exact: true })).toHaveValue(
    "365.125",
  );
  await page.locator("#units").selectOption("in");
  await expect(whole).toHaveValue("14");
  await expect(fraction).toHaveValue("3/8");
  await whole.fill("14 21/32");
  await whole.blur();
  await expect(fraction).toHaveValue("21/32");
  await whole.fill("");
  await expect(fraction).toHaveValue("");
  await page.locator("#caseDiagram button").nth(2).click();
  await stage(page, "Fronts");
  await expect(page.locator("#cabHeading")).toHaveText("Cabinet 3");
  await button(page, "Custom").click();
  await page.getByLabel("Drawer 1 (in)").fill("5");
  await page.getByLabel("Drawer 1 fraction").selectOption("3/8");
  await expect(fronts(page).first()).toContainText("5 3/8″");
  await stage(page, "Drawer boxes");
  await expect(page.locator("#boxBays [aria-pressed=true]")).toContainText(
    "Cabinet 3",
  );
  await expect(preview).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
});

test("cabinet backs and tops control material, depth, Auto runner fit and saved cuts independently", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await stage(page, "Space");
  await button(page, "Closed fronts").click();
  await stage(page, "Cabinets");
  await button(page, "Full back").click();
  await button(page, "Use this back on all cabinets").click();
  await page.locator("#backType").selectOption("inset");
  await page.locator("#frameThickness").fill("3/4");
  await page.locator("#setback").fill("1/2");
  await page.locator("#coverage").selectOption("short");
  await page.locator("#topType").selectOption("panel");
  await page.locator("#caseDiagram button").nth(2).click();
  await button(page, "Back stringers").click();
  await page.locator("#backWidth").fill("3 1/2");
  await page.locator("#topWidth").fill("3");
  await page.reload();
  await expect(button(page, "Back stringers")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#frameDrawing")).toContainText(
    "3 1/2″ back stringers",
  );
  await stage(page, "Drawer boxes");
  await page.locator("#boxSettings summary").click();
  await page.locator("#boxRunner").selectOption("0");
  await expect(page.locator("#boxStatus")).toContainText("21″ Blum");
  await cabinet(page, 2);
  await page.locator("#boxRunner").selectOption("0");
  await expect(page.locator("#boxStatus")).toContainText("18″ Blum");
  await stage(page, "Shop");
  await page.locator("#toggleGroups").click();
  const cut = (n, title) =>
    page
      .locator(".cut-group")
      .nth(n - 1)
      .locator("tr")
      .filter({ hasText: title });
  await expect(cut(1, "Applied back")).toContainText("19 15/16″ × 23 3/4″");
  await expect(cut(2, "Recessed back")).toContainText("18 17/32″ × 23 11/16″");
  await expect(cut(2, "Full top")).toContainText("18 17/32″ × 21 35/64″");
  await expect(cut(2, "Cabinet sides")).toContainText("23 3/4″ × 22 51/64″");
  await expect(cut(3, "Back stringers")).toContainText("18 17/32″ × 3 1/2″");
  await expect(cut(3, "Top stringers")).toContainText("18 17/32″ × 3″");
  await page.locator("#kerf").fill("1/4");
  await expect(cut(2, "Recessed back")).toContainText("23 5/8″");
  await stage(page, "Cabinets");
  await expect(page.locator("#frameHeading")).toContainText("Cabinet 2");
  await button(page, "Cabinet 3 construction").click();
  await page.locator("#backWidth").fill("15");
  await expect(page.locator("#issues")).toContainText("Two back stringers");
  await expect(button(page, "Use this back on all cabinets")).toBeDisabled();
  await page.locator("#backWidth").fill("3");
  await expect(page.locator("#issues")).toBeHidden();
});

test("five golden fronts explain the fit and offer a verified five-box alternative with updated grooves", async ({
  page,
}) => {
  await page.goto("./#fronts");
  await page.locator("#drawerCount").selectOption("5");
  await expect(page.locator("#countFit")).toContainText("1 7/16″");
  await page.getByRole("button", { name: /Use 5 equal heights/ }).click();
  await expect(page.locator("#countFit")).toBeHidden();
  await stage(page, "Drawer boxes");
  await expect(boxes(page)).toHaveCount(5);
  await page.locator("#boxSettings summary").click();
  const first = boxes(page).first().locator(".part-sizes dd").last();
  await expect(first).toHaveText("≈17 1/16″ × 17 1/16″");
  await page.locator("#boxGroove").fill("3/8");
  await expect(first).toHaveText("≈17 5/16″ × 17 5/16″");
  await expect(page.locator("#grooveGuide")).toContainText("3/8″ deep");
  await stage(page, "Review");
  await expect(page.locator("#reviewGaps")).toContainText("Gap 4 – 5");
  await button(page, "Side view of Cabinet 3").click();
  await expect(page.locator("#reviewGaps")).not.toContainText("Gap 4 – 5");
  await stage(page, "Shop");
  await expect(page.locator("#printGuide")).toContainText("3/8″ deep");
  await expect(page.locator("#sheetPlans [data-part]")).toHaveCount(64);
});

test("Shop repacks the chosen parts, preserving project IDs and checked pieces across jobs", async ({
  page,
}) => {
  await page.goto("./#shop");
  const scope = page.getByRole("combobox", { name: "Parts to cut" });
  const checklist = page.locator("#cutChecklist");
  const summary = page.locator("#projectSummary");
  const marks = checklist.locator('input[type="checkbox"]');
  await expect(scope).toHaveValue("all");
  await button(page, "Expand all cabinets").click();
  await marks.first().check();
  const face = checklist.getByRole("checkbox", {
    name: "Set 1, Cabinet 2, Drawer 1 · decorative front, piece 1",
  });
  await face.check();
  const faceIds = ["C2-04", "C2-05", "C2-06", "C3-04", "C3-05", "C3-06"];
  for (const [selection, count, completed] of [
    ["cabinets", 15, 1],
    ["boxes", 30, 0],
    ["fronts", 7, 1],
    ["drawers", 6, 1],
    ["all", 52, 2],
  ]) {
    await scope.selectOption(selection);
    await expect(page.locator("#cutProgress")).toHaveText(
      completed + " of " + count + " pieces cut",
    );
    await expect(page.locator("#checkWarning")).toBeEmpty();
    await expect(marks).toHaveCount(count);
    const placements = await page
      .locator("#sheetPlans rect[data-part]")
      .evaluateAll((nodes) => nodes.map((p) => p.dataset.part).sort());
    expect(placements).toHaveLength(count);
    expect(
      await page
        .locator(".strip-bar [data-cut]")
        .evaluateAll((nodes) => nodes.map((p) => p.dataset.cut).sort()),
    ).toEqual(placements);
    const qty = await page
      .locator("#groupedCuts tbody tr")
      .evaluateAll((rows) =>
        rows.reduce((n, r) => n + Number(r.cells[4].textContent), 0),
      );
    expect(qty).toBe(count);
    if (selection === "fronts")
      expect(placements).toEqual(["C1-04", ...faceIds]);
    if (selection === "drawers") {
      expect(placements).toEqual(faceIds);
      await expect(page.locator("#shopTotals")).toContainText(
        "6 pieces · 1 sheet",
      );
      await expect(summary).toContainText("1/16″ on each edge");
      await expect(page.locator("#slideSetup")).toBeHidden();
      await expect(page.locator("#cabinetLedger article")).toHaveCount(2);
      await expect(page.locator("#finalCuts")).not.toContainText(
        /Door front|Cabinet 1|box sides|TANDEM|slide bottom/i,
      );
      await expect(checklist).toContainText("19 11/16″ × 4 3/8″");
    }
    if (selection === "boxes") {
      await expect(page.locator("#printGuide article")).toHaveCount(2);
      await expect(checklist).not.toContainText(
        /Cabinet floor|decorative front|Door front/,
      );
    }
    if (selection === "cabinets") {
      await page.emulateMedia({ media: "print" });
      await expect(page.locator("#printGuide svg")).toHaveAccessibleName(
        "Cabinet frames",
      );
      await page.emulateMedia({ media: "screen" });
      await expect(checklist).not.toContainText(
        /box sides|decorative front|Door front/,
      );
    }
  }
  await button(page, "Expand all cabinets").click();
  await expect(marks.first()).toBeChecked();
  await expect(face).toBeChecked();
});

test("faces can print without a usable runner and both print modes respect the selection", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.getByLabel("Usable depth (in)").fill("17");
  await page.getByLabel("Identical sets").fill("2");
  await stage(page, "Shop");
  await expect(page.locator("#issues")).toBeVisible();
  const scope = page.getByLabel("Parts to cut");
  await scope.selectOption("drawers");
  await page.locator("#edgeTrim").fill("1/8");
  await expect(page.locator("#issues")).toBeHidden();
  await expect(page.locator("#projectSummary")).not.toContainText("Partial");
  await page.evaluate(() => {
    window.print = () => {};
  });
  await button(page, "Print checklist").click();
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator("#projectSummary")).toContainText(
    "Drawer faces only",
  );
  await expect(page.locator("#sheetPlans")).toBeHidden();
  await expect(page.locator("#cutChecklist input:visible")).toHaveCount(12);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.emulateMedia({ media: "screen" });
  await stage(page, "Review");
  await expect(page.locator("#issues")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator(".sheet-page .sheet-title").first()).toContainText(
    "Drawer faces only",
  );
  await expect(page.locator("rect[data-part]:visible")).toHaveCount(12);
  await expect(page.locator("#projectSummary")).toContainText(
    "1/16″ gap between fronts",
  );
  await expect(page.locator("#cabinetLedger")).toContainText(
    "From cabinet edges · left 0″ · right 1/8″",
  );
  await expect(page.locator("#printGuide")).toBeEmpty();
});

test("an exposed front cannot be printed as a separate face and an empty job clears stale cuts", async ({
  page,
}) => {
  await page.goto("./#shop");
  const scope = page.getByLabel("Parts to cut");
  await scope.selectOption("drawers");
  await stage(page, "Fronts");
  await button(page, "Exposed box fronts").click();
  await stage(page, "Shop");
  await expect(page.locator("#cutChecklist .cut-group")).toHaveCount(1);
  await expect(page.locator("#cutChecklist summary")).toContainText(
    "Cabinet 3",
  );
  await stage(page, "Fronts");
  await cabinet(page, 3);
  await button(page, "Exposed box fronts").click();
  await stage(page, "Shop");
  await expect(page.locator("#shopTotals")).toContainText(
    "No separate drawer faces",
  );
  await expect(button(page, "Print shop packet")).toBeDisabled();
  await expect(button(page, "Print checklist")).toBeDisabled();
  for (const id of [
    "sheetPlans",
    "stockSummary",
    "cutChecklist",
    "groupedCuts",
    "cabinetLedger",
  ])
    await expect(page.locator("#" + id)).toBeEmpty();
  await scope.selectOption("fronts");
  await expect(page.locator("rect[data-part]")).toHaveCount(1);
  await expect(button(page, "Print shop packet")).toBeEnabled();
});

test("printing from design matches every physical piece to the grain-aware sheet maps, even when repeated", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.getByLabel("Identical sets").fill("2");
  await stage(page, "Cabinets");
  await button(page, "Full back").click();
  await button(page, "Use this back on all cabinets").click();
  await stage(page, "Shop");
  await page.locator("#edgeTrim").fill("1/8");
  await stage(page, "Cabinets");
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  const maps = page.locator(".sheet-page svg");
  await expect(maps.first()).toBeVisible();
  await expect(page.locator("#printGuide article")).toHaveCount(2);
  await expect(
    page.locator("#cutChecklist .tape-interval").first(),
  ).toBeVisible();
  const ids = await page
    .locator("#cutChecklist tbody tr")
    .evaluateAll((rows) =>
      rows
        .flatMap((tr) =>
          Array(tr.querySelectorAll("input").length).fill(
            tr.querySelector(".part-code").textContent.trim(),
          ),
        )
        .sort(),
    );
  expect(ids).toHaveLength(110);
  const placements = await maps
    .locator("rect[data-part]")
    .evaluateAll((rects) => rects.map((r) => r.dataset.part).sort());
  expect(placements).toEqual(ids);
  expect(
    await page.locator("#cutChecklist tbody tr").evaluateAll((rows) => {
      const maps = Array.from(document.querySelectorAll(".sheet-page svg"));
      return rows.every((row) => {
        const id = row.querySelector(".part-code").textContent.trim();
        const sheets = maps.flatMap((map, i) =>
          map.querySelector('[data-part="' + id + '"]') ? [i + 1] : [],
        );
        return (
          row.querySelector(".sheet-ref").textContent ===
          (sheets.length === 1 ? "Sheet " : "Sheets ") + sheets.join(", ")
        );
      });
    }),
  ).toBe(true);
  expect(
    await maps.evaluateAll((images) =>
      images.every((svg) => {
        const parts = Array.from(
          svg.querySelectorAll("rect[data-part]"),
          (rect) => rect.getBBox(),
        );
        return parts.every(
          ({ x, y, width: w, height: h }, i) =>
            x >= 0.125 &&
            y >= 0.125 &&
            x + w <= 95.875001 &&
            y + h <= 47.875001 &&
            parts
              .slice(i + 1)
              .every(
                (b) =>
                  x + w + 0.124999 <= b.x ||
                  b.x + b.width + 0.124999 <= x ||
                  y + h + 0.124999 <= b.y ||
                  b.y + b.height + 0.124999 <= y,
              ),
        );
      }),
    ),
  ).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.emulateMedia({ media: "screen" });
  await stage(page, "Space");
  await page.getByLabel("Clear width (in)").fill("400");
  await stage(page, "Shop");
  await expect(maps).toHaveCount(0);
  await expect(page.locator("#sheetPlans")).toContainText(
    "exceeds the usable sheet",
  );
  await expect(page.locator("#stockSummary")).toContainText(
    "exceeds the usable sheet",
  );
});

test("standing cabinets keep full side depth and rear stringers are independent of the top", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  const drawing = page.locator("#frameDrawing");
  const cut = (title) =>
    page.locator('#cutChecklist [data-cab="1"] tr').filter({ hasText: title });
  await expect(button(page, "No back")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#frameThickness")).toBeHidden();
  await expect(drawing).toContainText("23 1/2″ side depth · 23 1/2″ clear");
  await expect(drawing.locator("polygon")).toHaveCount(15);
  await stage(page, "Shop");
  await expect(cut("Applied back")).toHaveCount(0);
  await expect(cut("Back stringers")).toHaveCount(0);
  await expect(cut("Cabinet floor")).toContainText("18 17/32″ × 23 1/2″");
  await stage(page, "Cabinets");
  await button(page, "Live preview").click();
  await button(page, "Back stringers").click();
  await expect(button(page, "Frames")).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Back stringer width (in)").fill("3 1/2");
  await expect(drawing.locator("polygon")).toHaveCount(21);
  await expect(drawing).toContainText("23 1/2″ side depth · 22 51/64″ clear");
  await expect(page.locator("#caseOpenings")).toContainText(
    "Opening between back stringers",
  );
  await page.locator("#topType").selectOption("panel");
  await expect(page.locator("#topWidth")).toBeHidden();
  await expect(drawing).toContainText("3 1/2″ back stringers");
  await expect(drawing).toContainText("Full top");
  await expect(page.locator("#caseDiagram [data-back=rails]")).toHaveCount(1);
  await button(page, "Use this back on all cabinets").click();
  await expect(page.locator("#caseDiagram [data-back=rails]")).toHaveCount(3);
  await button(page, "Undo").click();
  await expect(page.locator("#caseDiagram [data-back=rails]")).toHaveCount(1);
  await stage(page, "Shop");
  await expect(cut("Full top")).toContainText("18 17/32″ × 23 1/2″");
  await expect(cut("Back stringers")).toContainText("18 17/32″ × 3 1/2″");
  await expect(cut("Back stringers").locator("input")).toHaveCount(2);
  await expect(cut("Applied back")).toHaveCount(0);
  await stage(page, "Cabinets");
  await button(page, "Full back").click();
  await expect(drawing).toContainText("1/4″ applied back");
  await expect(drawing).toContainText("23 1/4″ side depth");
  await page.locator("#frameThickness").fill("45/64");
  await expect(drawing).toContainText("45/64″ recessed back");
  await expect(drawing).toContainText("23 1/2″ side depth");
  await page.locator("#frameThickness").fill("0");
  await expect(page.locator("#issues")).toContainText("No back");
  await button(page, "No back").click();
  await page.reload();
  await expect(page.locator("#issues")).toBeHidden();
  await expect(drawing).toContainText("No back");
  await expect(drawing).toContainText("Full top");
  await expect(drawing).toContainText("23 1/2″ side depth · 23 1/2″ clear");
  await stage(page, "Review");
  await expect(page.locator("#reviewSize")).toContainText(
    "24 13/64″ deep with fronts closed",
  );
});

test("opening an old project preserves implicit full backs, cabinet overrides and checked sides and stringers", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.evaluate(() => {
    const key = "cutit-cabinet-design-v1";
    const old = JSON.parse(localStorage.getItem(key));
    delete old.depthMode;
    old.back = "3/4";
    old.cabinets[1].frame = { back: "inset", thickness: "1/2" };
    old.cabinets[2].frame = { back: "rails", backWidth: "3" };
    old.checked = [
      JSON.stringify([
        0,
        "Cabinet sides",
        23.5 - 45 / 64 - 0.75,
        23.75,
        45 / 64,
        1,
        1,
      ]),
      JSON.stringify([0, "Top rails", 18 + 17 / 32, 4, 45 / 64, 1, 1]),
    ];
    localStorage.setItem(key, JSON.stringify(old));
  });
  await page.reload();
  await expect(button(page, "Closed fronts")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await stage(page, "Cabinets");
  await expect(page.locator("#frameDrawing")).toContainText(
    "1/2″ recessed back",
  );
  await button(page, "Cabinet 1 construction").click();
  await expect(page.locator("#frameDrawing")).toContainText(
    "3/4″ applied back",
  );
  await expect(page.locator("#frameDrawing")).toContainText(
    "22 3/64″ side depth",
  );
  await button(page, "Cabinet 3 construction").click();
  await expect(page.locator("#frameDrawing")).toContainText(
    "3″ back stringers",
  );
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toHaveText("2 of 56 pieces cut");
  await expect(
    page
      .locator('#cutChecklist [data-cab="0"] tr')
      .filter({ hasText: "Top stringers" })
      .locator("input")
      .first(),
  ).toBeChecked();
});

test("Shop matches parts, grain directions, strip order, saw passes and both print modes", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await button(page, "Back stringers").click();
  await page.locator("#backWidth").fill("3 1/2");
  await button(page, "Cabinet 3 construction").click();
  await button(page, "Full back").click();
  await page.locator("#frameThickness").fill("3/4");
  await page.locator("#setback").fill("1/4");
  await stage(page, "Shop");
  await page.locator("#edgeTrim").fill("1/8");
  const ledger = page.locator("#cabinetLedger");
  const summary = page.locator("#groupedCuts");
  const sheets = page.locator(".sheet-page");
  await expect(ledger.locator("article")).toHaveCount(3);
  await expect(ledger.locator("article").first()).toContainText(
    "23 3/4″ × 23 1/2″",
  );
  await button(page, "Summary").click();
  await expect(ledger).toBeHidden();
  const rows = summary.locator("tbody tr");
  const side = rows.filter({ hasText: "Cabinet sides" });
  await expect(side.locator("td")).toHaveText([
    "23 3/4″",
    "23 1/2″",
    "45/64″",
    "6",
    "23.26",
  ]);
  expect(
    await rows.evaluateAll((rs) =>
      rs.reduce((n, r) => n + Number(r.cells[4].textContent), 0),
    ),
  ).toBe(55);
  expect(await page.locator("#sheetPlans rect[data-part]").count()).toBe(55);
  await expect(sheets.first().locator(".strip-length").first()).toHaveText(
    "47 1/8″ full length",
  );
  await expect(page.locator(".strip-length")).toHaveCount(
    await page.locator(".strip-bar").count(),
  );
  let totalCuts = 0;
  for (const sheet of await sheets.all()) {
    const ids = await sheet
      .locator("rect[data-part]")
      .evaluateAll((rs) => rs.map((r) => r.dataset.part));
    expect(
      await sheet
        .locator("[data-cut]")
        .evaluateAll((rs) => rs.map((r) => r.dataset.cut)),
    ).toEqual(ids);
    const passes = await sheet
      .locator(".saw-step")
      .evaluateAll((steps) => steps.map((s) => Number(s.dataset.cuts)));
    expect(passes[0]).toBe(4);
    const cuts = passes.reduce((n, value) => n + value, 0);
    totalCuts += cuts;
    await expect(sheet.locator(".sheet-title")).toContainText(cuts + " cuts");
  }
  await expect(page.locator("#stockSummary")).toContainText(
    "55 pieces · " +
      (await sheets.count()) +
      " sheets · " +
      totalCuts +
      " saw cuts",
  );
  await page.locator("#cutChecklist .cut-group > summary").first().click();
  const checklist = page
    .locator('#cutChecklist [data-cab="0"] tbody tr')
    .first();
  await expect(checklist).toContainText("23 3/4″ × 23 1/2″");
  await checklist.locator(".sheet-link").first().click();
  await expect(
    page.locator(".sheet-page:focus rect.located").first(),
  ).toHaveAttribute("data-part", "C1-01");
  await expect(
    page.locator(".sheet-page:focus .strip-bar .located").first(),
  ).toHaveAttribute("data-cut", "C1-01");
  await button(page, "Back to C1-01 ↑").click();
  await expect(checklist.locator(".sheet-link").first()).toBeFocused();
  await expect(page.locator(".located")).toHaveCount(0);
  await page.evaluate(() => {
    window.print = () => {};
  });
  await button(page, "Print checklist").click();
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(sheets.first()).toBeHidden();
  await expect(summary).toBeHidden();
  await expect(ledger).toBeHidden();
  await expect(page.locator("#cutChecklist input:visible")).toHaveCount(55);
  await expect(checklist.locator(".sheet-link").first()).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.emulateMedia({ media: "screen" });
  await expect(summary).toBeVisible();
  await expect(ledger).toBeHidden();
  await button(page, "By cabinet").click();
  await button(page, "Print shop packet").click();
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(sheets.first()).toBeVisible();
  await expect(ledger).toBeVisible();
  await expect(summary).toBeVisible();
  await expect(page.locator("#printGuide")).toBeVisible();
  const slides = page.locator("#printGuide .slide-schedule tbody tr");
  await expect(slides).toHaveCount(6);
  await expect(slides.first().locator("th,td")).toHaveText([
    "Drawer 3",
    "0″ on floor",
    "—",
    "≈1/2″",
  ]);
  await expect(slides.nth(1).locator("td").nth(1)).toContainText("on tape");
});

test("phone shows the whole sheet with an optional close-up, keeping print at page width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("./#shop");
  const map = page.locator(".map-window").first();
  const fits = () => map.evaluate((m) => m.scrollWidth <= m.clientWidth + 1);
  await expect(map).toBeVisible();
  expect(await fits()).toBe(true);
  await button(page, "Enlarge map").first().click();
  expect(await fits()).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.emulateMedia({ media: "print" });
  expect(await fits()).toBe(true);
  await page.emulateMedia({ media: "screen" });
  await button(page, "Fit map").click();
  expect(await fits()).toBe(true);
});

test("copy construction to selected cabinets without changing their measured widths or drawer settings", async ({
  page,
}) => {
  const saved = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("cutit-cabinet-design-v1")),
    );
  const dialog = page.getByRole("dialog");
  await page.goto("./#boxes");
  await page.locator("#boxSettings summary").click();
  await page.locator("#boxWidth").fill("15 29/64");
  await stage(page, "Cabinets");
  await page.locator("#caseCount").selectOption("4");
  await button(page, "Measured").click();
  await page.getByLabel("Cabinet 2 (in)", { exact: true }).fill("17 1/4");
  await button(page, "Back stringers").click();
  await page.locator("#backWidth").fill("3 1/2");
  await button(page, "Cabinet 1 construction").click();
  await button(page, "Full back").click();
  await page.locator("#frameThickness").fill("45/64");
  await page.locator("#setback").fill("1/4");
  await page.locator("#coverage").selectOption("short");
  await page.locator("#topType").selectOption("panel");
  const before = await saved();
  await button(page, "Live preview").click();
  await button(page, "Copy configuration").click();
  await expect(dialog).toHaveAccessibleName("Copy from Cabinet 1");
  await expect(dialog).toContainText("3 1/2″ back stringers");
  await expect(dialog).toContainText("17 1/4″ wide");
  await expect(dialog.getByLabel("Cabinet 1", { exact: true })).toHaveCount(0);
  await expect(page.locator("#confirmCopy")).toBeDisabled();
  await dialog.getByLabel("Cabinet 2", { exact: true }).check();
  await dialog.getByLabel("Cabinet 4", { exact: true }).check();
  await expect(dialog.getByLabel("All other cabinets")).toHaveJSProperty(
    "indeterminate",
    true,
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator("#preview")).toBeVisible();
  expect(await saved()).toEqual(before);
  await button(page, "Copy configuration").click();
  await dialog.getByLabel("All other cabinets").check();
  await dialog.getByLabel("Cabinet 3", { exact: true }).uncheck();
  await button(page, "Copy to 2 cabinets").click();
  const after = await saved();
  expect(after.measuredWidths).toEqual(before.measuredWidths);
  expect(after.cabinets).toEqual(
    before.cabinets.map((cab, i) =>
      [1, 3].includes(i) ? { ...cab, frame: before.cabinets[0].frame } : cab,
    ),
  );
  await expect(page.locator("#frameResult")).toContainText(
    "Back and top copied to 2 cabinets",
  );
  await expect(page.locator("#caseDiagram [data-back=inset]")).toHaveCount(3);
  await button(page, "Undo").click();
  expect((await saved()).cabinets).toEqual(before.cabinets);
  await expect(button(page, "Copy configuration")).toBeFocused();
});

test("copy only the top or back to all, preserve unrelated edits and recalculate each cut", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await page.setViewportSize({ width: 375, height: 740 });
  await button(page, "Measured").click();
  await page.getByLabel("Cabinet 1 (in)", { exact: true }).fill("18");
  await page.locator("#topWidth").fill("3 1/2");
  await button(page, "Back stringers").click();
  await page.locator("#backWidth").fill("3 5/64");
  await button(page, "Live preview").click();
  await expect(button(page, "Copy configuration")).toBeInViewport();
  const action = await button(page, "Copy configuration").boundingBox();
  expect(action.y + action.height).toBeLessThanOrEqual(
    (await page.locator("#preview").boundingBox()).y,
  );
  const copyAll = async (skip) => {
    await button(page, "Copy configuration").click();
    await page.locator("#copyAll").check();
    await page.getByRole("dialog").getByLabel(skip).uncheck();
    await button(page, "Copy to 2 cabinets").click();
  };
  await copyAll("Cabinet top");
  await button(page, "Cabinet 1 construction").click();
  await expect(page.locator("#frameDetails")).toContainText(
    "3 5/64″ back stringers · Two 4″ top stringers",
  );
  await page.locator("#topType").selectOption("panel");
  await button(page, "Undo").click();
  await expect(page.locator("#frameDetails")).toContainText(
    "No back · Full top",
  );
  await button(page, "Cabinet 2 construction").click();
  await copyAll("Cabinet back");
  await expect(page.locator("#caseDiagram [data-back=rails]")).toHaveCount(1);
  await copyAll("Cabinet top");
  await page.reload();
  await expect(page.locator("#caseDiagram [data-back=rails]")).toHaveCount(3);
  await stage(page, "Shop");
  const rows = (n, part) =>
    page
      .locator('#cutChecklist [data-cab="' + n + '"] tr')
      .filter({ hasText: part });
  await expect(rows(0, "Back stringers")).toContainText("16 19/32″ × 3 5/64″");
  await expect(rows(0, "Top stringers")).toContainText("16 19/32″ × 3 1/2″");
  await expect(rows(1, "Back stringers")).toContainText("19 17/32″ × 3 5/64″");
  await stage(page, "Cabinets");
  await page.locator("#caseCount").selectOption("1");
  await expect(button(page, "Copy configuration")).toHaveCount(0);
});

test("inch pickers keep whole inches, accept every 64th and send measured groove and stock to print", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.getByLabel("Clear width fraction").selectOption("59 57/64");
  await expect(page.getByLabel("Clear width (in)")).toHaveValue("59 57/64");
  await expect(page.locator("#spaceFields .inch-picker")).toHaveCount(4);
  await stage(page, "Cabinets");
  await button(page, "Measured").click();
  await page.getByLabel("Cabinet 1 (in)", { exact: true }).fill("19");
  await page.getByLabel("Cabinet 1 fraction").selectOption("59/64");
  await expect(page.locator("#caseDiagram button").first()).toHaveText(
    "19 59/64″",
  );
  await stage(page, "Drawer boxes");
  await page.locator("#boxSettings summary").click();
  const thickness = page.getByLabel("Bottom thickness fraction");
  const groove = page.getByLabel("Bottom groove depth fraction");
  await page.locator("#boxBottom").fill("1/3");
  await thickness.focus();
  await expect(thickness).toHaveValue("1/3");
  await expect(page.locator("#boxBottom")).toHaveValue("1/3");
  for (const picker of [thickness, groove]) {
    const ticks = await picker.evaluate((select) =>
      Array.from(select.options, (option) => {
        const [n, d = 1] = option.value.split("/").map(Number);
        return (64 * n) / d;
      }),
    );
    expect(ticks).toEqual(
      expect.arrayContaining(Array.from({ length: 64 }, (_, i) => i + 1)),
    );
  }
  await thickness.selectOption("31/64");
  await groove.selectOption("19/64");
  await expect(page.locator("#boxBottom")).toHaveValue("31/64");
  await expect(page.locator("#boxGroove")).toHaveValue("19/64");
  const instruction = "19/64″ deep × 31/64″ wide in both sides, front and back";
  await expect(page.locator("#grooveGuide")).toContainText(instruction);
  await page.locator("#units").selectOption("mm");
  await expect(page.locator(".inch-picker:visible")).toHaveCount(0);
  await expect(page.locator("#boxBottom")).toHaveValue("12.3031");
  await page.locator("#units").selectOption("in");
  await expect(thickness).toHaveValue("31/64");
  await expect(groove).toHaveValue("19/64");
  await page.reload();
  await stage(page, "Shop");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#printGuide")).toContainText(instruction);
  await expect(page.locator(".sheet-page svg").first()).toBeVisible();
});

test("fine tape marks survive metric view and reload without rounding the calculated cut", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await button(page, "1/32″").click();
  await expect(page.locator("#caseDiagram .bay").first()).toHaveText(
    "19 15/16″",
  );
  await button(page, "1/64″").click();
  await expect(page.locator("#caseDiagram .bay").first()).toHaveText(
    "19 61/64″",
  );
  await page.locator("#units").selectOption("mm");
  await expect(button(page, "1/64″")).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.locator("#units").selectOption("in");
  await expect(button(page, "1/64″")).toHaveAttribute("aria-pressed", "true");
  await stage(page, "Drawer boxes");
  await page.locator("#boxSettings summary").click();
  await page.locator("#boxWidth").fill("18 17/32");
  await expect(
    boxes(page).first().locator('[data-axis="Inside width"] .axis-value'),
  ).toHaveText("≈16 39/64″");
  await stage(page, "Shop");
  const cuts = page.locator('#cutChecklist [data-cab="1"]');
  await cuts.locator(":scope > summary").click();
  const cut = cuts.getByRole("row", { name: /Drawer 1 · box front & back/ });
  await expect(cut).toContainText("16 2447/4064″");
  await expect(cut.locator(".tape-reference")).toContainText("≈16 39/64″");
  await cut.locator(".tape-reference summary").click();
  await expect(cut.locator(".tape-interval").first()).toHaveAccessibleName(
    /from 16 19\/32″ to 16 39\/64″/,
  );
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#sheetPlans")).toContainText("≈ nearest 1/64″");
  await expect(page.locator("#sheetPlans")).toContainText(
    "16 2447/4064″ (≈16 39/64″)",
  );
});

test("measurement and option arrows have space on both sides at phone and desktop widths", async ({
  page,
}) => {
  await page.goto("./#boxes");
  await page.locator("#boxSettings summary").click();
  for (const width of [320, 905, 1280]) {
    await page.setViewportSize({ width, height: 780 });
    const overlaps = await page
      .locator("#units, #boxSettings select:visible")
      .evaluateAll((controls) =>
        controls
          .filter((control) => {
            const picker = control.closest(".inch-picker");
            const style = getComputedStyle(picker ?? control);
            const inset = Number(
              style.backgroundPositionX.match(/(\d+)px/)?.[1],
            );
            return !(
              inset >= 10 &&
              style.backgroundImage !== "none" &&
              (picker
                ? picker.clientWidth >= 44
                : parseFloat(style.paddingRight) >= inset + 16)
            );
          })
          .map((control) => control.id || control.getAttribute("aria-label")),
      );
    expect(overlaps).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});

test("Review restores board picking after losing the graphics context at the same size", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#review");
  const canvas = page.locator("#modelCanvas");
  test.skip(
    !(await canvas.evaluate(
      (el) => !!el.getContext("webgl2")?.getExtension("WEBGL_lose_context"),
    )),
    "Context loss simulation unavailable",
  );
  await button(page, "Fronts closed").click();
  await page.locator("#modelView").selectOption("front");
  await expect(page.locator("#modelLines text")).toHaveCount(2);
  const { width, height } = await canvas.boundingBox();
  await canvas.evaluate((el) => {
    const extension = el
      .getContext("webgl2")
      .getExtension("WEBGL_lose_context");
    el.addEventListener(
      "webglcontextlost",
      () => setTimeout(() => extension.restoreContext(), 0),
      { once: true },
    );
    return new Promise((resolve) => {
      el.addEventListener(
        "webglcontextrestored",
        () => requestAnimationFrame(() => resolve()),
        { once: true },
      );
      extension.loseContext();
    });
  });
  await expect(canvas).toBeVisible();
  await canvas.click({ position: { x: width / 2, y: height * 0.38 } });
  await expect(page.locator("#modelPart")).toHaveValue("1/1/Drawer face");
});

test("zoom keeps the side cutaway under the pointer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#review");
  const canvas = page.locator("#modelCanvas");
  test.skip(
    !(await canvas.evaluate((el) => !!el.getContext("webgl2"))),
    "WebGL2 unavailable",
  );
  await button(page, "Side cutaway").click();
  const line = page.locator("#modelLines .air").first();
  const anchor = () => line.evaluate((el) => el.getPointAtLength(0).x + 5);
  const x = await anchor();
  const before = await line.getAttribute("d");
  await canvas.evaluate((el, x) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(
      new WheelEvent("wheel", {
        clientX: r.left + x,
        clientY: r.top + r.height / 2,
        deltaY: -100,
        cancelable: true,
      }),
    );
  }, x);
  await expect.poll(() => line.getAttribute("d")).not.toBe(before);
  expect(Math.abs((await anchor()) - x)).toBeLessThan(1);
});

test("Review picks the visible board, pulls it out and follows its cut ID into a filtered Shop", async ({
  page,
}) => {
  test.slow(
    !!process.env.CI,
    "Allow time for software WebGL across the full 3D walkthrough on CI",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#shop");
  await page.locator("#cutScope").selectOption("drawers");
  await stage(page, "Review");
  const canvas = page.locator("#modelCanvas");
  test.skip(
    !(await page.evaluate(
      () => !!document.createElement("canvas").getContext("webgl2"),
    )),
    "WebGL2 unavailable",
  );
  await expect(canvas).toBeVisible();
  const parts = page.locator("#modelPart");
  await expect(parts.locator("option")).toHaveCount(53);
  await button(page, "Fronts closed").click();
  await page.locator("#modelView").selectOption("front");
  await expect(page.locator("#modelLines text")).toHaveCount(2);
  // Aim inside the second face, away from the seam at half height.
  const { width, height } = await canvas.boundingBox();
  await canvas.click({ position: { x: width / 2, y: height * 0.38 } });
  await expect(parts).toHaveValue("1/1/Drawer face");
  const readout = page.locator("#partReadout");
  await expect(readout).toContainText("19 11/16″ × 7 1/8″");
  await expect(readout).toContainText("19 13/16″ × 7 1/4″");
  await expect(readout).toContainText("45/64″");
  // A render between pointer down and up must preserve the drawer click.
  await button(page, "Open drawer").hover();
  await page.mouse.down();
  await page.locator("#modelFit").evaluate(async (fit) => {
    fit.click();
    await new Promise((done) => requestAnimationFrame(done));
  });
  await page.mouse.up();
  await expect(canvas).toHaveAccessibleName(/drawers pulled forward/);
  await button(page, "Close drawer").click();
  await expect(canvas).toHaveAccessibleName(/fronts closed/);
  await button(page, "Pull out").click();
  await expect(page.locator("#partTravel")).toHaveValue("100");
  await button(page, "Isolate").click();
  await expect(page.locator("#modelSpread")).toBeDisabled();
  await page.keyboard.press("Escape");
  await button(page, "Explode").click();
  await expect(page.locator("#modelSpread")).toHaveValue("100");
  await button(page, "Expand viewer").click();
  await expect(page.locator("#studio")).toHaveClass(/expanded/);
  await page.locator("#studio #reviewModes").getByText("Drawers open").click();
  await expect(button(page, "Close drawer")).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(page.locator(".review-title #reviewModes")).toBeVisible();
  await button(page, "Find C2-05 in Shop").click();
  await expect(page.locator("#cutScope")).toHaveValue("drawers");
  const row = page.locator("#cut-C2-05");
  await expect(row).toBeFocused();
  await expect(row).toContainText("19 11/16″ × 7 1/8″");
  await row.getByRole("checkbox").check();
  await stage(page, "Review");
  await parts.selectOption("1/1/Box bottom");
  await button(page, "Find C2-12 in the full project").click();
  await expect(page.locator("#cutScope")).toHaveValue("all");
  await expect(page.locator("#cut-C2-12")).toBeFocused();
  await expect(row.getByRole("checkbox")).toBeChecked();
});

test("the fallback drawing still exposes measured part details and returns to the selected cabinet", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : get.call(this, type, ...args);
    };
  });
  await page.goto("./#review");
  await expect(page.locator("#reviewDrawing svg")).toBeVisible();
  await expect(page.locator("#modelCanvas")).toBeHidden();
  await page.locator("#modelPart").selectOption("2/0/Box left");
  await expect(page.locator("#partReadout")).toContainText(
    "1/4″ deep × 1/2″ wide",
  );
  await expect(page.locator("#partPull")).toBeHidden();
  await page.locator("#partEdit").click();
  await expect(page).toHaveURL(/#boxes$/);
  await expect(
    page.locator("#boxBays button[aria-pressed=true]"),
  ).toContainText("Cabinet 3");
});

test("the cutaway labels match the printed box gaps and expose the correct cabinet on a phone", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("./#review");
  test.skip(
    !(await page.evaluate(
      () => !!document.createElement("canvas").getContext("webgl2"),
    )),
    "WebGL2 unavailable",
  );
  await button(page, "Side cutaway").click();
  await button(page, "Side view of Cabinet 3").click();
  const marks = page.locator("#modelLines text");
  const labels = ["≈1/2″", "1″", "≈1 1/16″", "≈9/16″"];
  await expect(marks).toHaveText(labels);
  await expect(page.locator("#exitSection")).toContainText("Cabinet 3");
  const canvas = page.locator("#modelCanvas");
  const { width, height } = await canvas.boundingBox();
  await canvas.click({ position: { x: width * 0.32, y: height * 0.47 } });
  await expect(page.locator("#modelPart")).toHaveValue("2/1/Box right");
  await expect(page.locator("#partReadout")).toContainText("≈33/64″ · 13 mm");
  await button(page, "Clear selection").click();
  await expect(marks).toHaveText(labels);
  await page.keyboard.press("Escape");
  await expect(page.locator("#exitSection")).toBeHidden();
  await stage(page, "Shop");
  await expect(
    page.locator("#printGuide .gap-view").last().locator("text[font-weight]"),
  ).toHaveText([
    "≈1/2″",
    "2 13/16″",
    "1″",
    "6 5/16″",
    "≈1 1/16″",
    "10 1/8″",
    "≈9/16″",
  ]);
});

test("Exact cuts retain the slide deduction alongside a 1/64″ tape reference", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.locator("#spaceFields input").first().fill("72");
  await stage(page, "Cabinets");
  await button(page, "Exact").click();
  await stage(page, "Drawer boxes");
  await page.getByText("Opening, wood & joinery", { exact: true }).click();
  await page.locator("#boxWidth").fill("22 1/2");
  await stage(page, "Shop");
  await page.locator("#cutScope").selectOption("boxes");
  const ends = page.locator("#cut-C2-07");
  await expect(ends.locator("strong")).toContainText("20 145/254″");
  await expect(ends.locator(".tape-reference")).toContainText("≈20 37/64″");
  await expect(page.locator("#sheetPlans")).toContainText(
    "20 145/254″ (≈20 37/64″)",
  );
  await expect(page.locator("#sheetPlans")).not.toContainText(
    /(≈[\d\s/]+″)\s*\(\1\)/,
  );
  await expect(ends.locator("strong")).toContainText(/× ≈2\.\d+″/);
  await expect(
    page
      .locator(".ledger-parts tr")
      .filter({ hasText: "C2-07" })
      .locator("summary"),
  ).toContainText("≈20 37/64″");
  await expect(page.locator("#groupedCuts")).toContainText(
    "≈20 37/64″ on tape",
  );
});

test("Shop lists nominal and actual stock, reveals fine cuts and jumps from the part ID to its sheet", async ({
  page,
}) => {
  await page.goto("./#shop");
  const stock = page.locator("#stockSummary label").first();
  await expect(stock).toContainText("3 × 3/4″ plywood");
  await expect(stock).toContainText("Actual 45/64″");
  await stock.getByRole("checkbox").check();
  await stage(page, "Review");
  await stage(page, "Shop");
  await expect(stock.getByRole("checkbox")).toBeChecked();
  const row = page.locator(".ledger-parts tr").filter({ hasText: "C2-07" });
  await expect(row.locator("summary")).toContainText("≈16 39/64″");
  await row.locator("summary").click();
  await expect(row.locator("small")).toContainText("16 2447/4064″");
  const link = row.getByRole("button", { name: /Find C2-07/ });
  await link.click();
  await expect(
    page.locator(".sheet-page:focus rect.located").first(),
  ).toHaveAttribute("data-part", "C2-07");
  await button(page, "Back to C2-07 ↑").click();
  await expect(link).toBeFocused();
  await page.locator("#jumpSlides").click();
  await expect(page.locator("#slideHeading")).toBeFocused();
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#projectMenu").click();
  await page.locator("#newDesign").click();
  await stage(page, "Shop");
  await expect(stock.getByRole("checkbox")).not.toBeChecked();
});

test("a smaller nominal sheet resets the old caliper reading and recalculates the opening", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  const wall = page.locator("#caseStock"),
    bottom = page.locator("#defaultBottom");
  await expect(wall).toHaveValue("45/64");
  await page.locator("#caseNominal").selectOption("0.625");
  await expect(wall).toHaveValue("");
  await expect(wall).toHaveAttribute("data-estimate", "true");
  await expect(page.locator("#caseOpenings")).toContainText("18 11/16″");
  await bottom.fill("15/32");
  await page.locator("#defaultBottomNominal").selectOption("0.375");
  await expect(bottom).toHaveValue("");
  await expect(bottom).toHaveAttribute("data-estimate", "true");
  await expect(page.locator("#stockNotice")).toContainText("drawer bottoms");
  await bottom.fill("23/64");
  await page.reload();
  await expect(bottom).toHaveValue("23/64");
  await expect(page.locator("#defaultBottomNominal")).toHaveValue("0.375");
  await expect(bottom).toHaveAttribute("data-estimate", "false");
});

test("project plywood drives wall fit, groove width, Review and the printed sheet order", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await expect(page.locator("#caseNominal")).toHaveValue("0.75");
  await expect(page.locator("#defaultBottomNominal")).toHaveValue("0.5");
  await expect(page.locator("#defaultBottom")).toHaveValue("");
  await expect(page.locator("#stockNotice")).toContainText("drawer bottoms");
  await page.locator("#caseStock").fill("23/32");
  await page.locator("#defaultBottom").fill("31/64");
  await expect(page.locator("#stockNotice")).toBeHidden();
  await stage(page, "Fronts");
  await expect(page.locator("#frontStockInfo")).toContainText("23/32″ thick");
  await stage(page, "Drawer boxes");
  await expect(page.locator("#boxStockSummary")).toContainText(
    "Bottom 1/2″ · actual 31/64″",
  );
  await page.locator("#boxStockSummary").click();
  await expect(page.locator("#boxBottom")).toBeFocused();
  await expect(page.locator("#boxStock")).toHaveAttribute(
    "placeholder",
    "23/32",
  );
  await page.locator("#boxGroove").fill("5/16");
  await expect(page.locator("#grooveGuide svg")).toContainText("31/64″ wide");
  await expect(page.locator("#grooveGuide")).toContainText(
    "5/16″ deep × 31/64″ wide",
  );
  await page.locator("#boxBottom").fill("15/32");
  await stage(page, "Cabinets");
  await expect(page.locator("#stockOverrides")).toContainText("Cabinet 2");
  await stage(page, "Shop");
  const bottoms = page
    .locator("#stockSummary label")
    .filter({ hasText: "Drawer bottoms" });
  await expect(bottoms).toHaveCount(2);
  await expect(bottoms).toContainText([
    "1/2″ plywoodActual 15/32″",
    "1/2″ plywoodActual 31/64″",
  ]);
  await stage(page, "Drawer boxes");
  await page.locator("#sharePlywood").click();
  await expect(page.locator("#boxBottom")).toHaveAttribute(
    "placeholder",
    "15/32",
  );
  await page.locator("#stockApplied button").click();
  await expect(page.locator("#boxBottom")).toHaveValue("15/32");
  await page.locator("#inheritPlywood").click();
  await stage(page, "Review");
  await page.locator("#modelPart").selectOption("1/0/Box bottom");
  await expect(page.locator("#partReadout")).toContainText(
    "Stock31/64″Nominal1/2″",
  );
  await expect(page.locator("#partReadout")).toContainText(
    "5/16″ deep × 31/64″ wide",
  );
  await stage(page, "Shop");
  await page.reload();
  await expect(bottoms).toHaveCount(1);
  await expect(bottoms).toContainText("Actual 31/64″");
  await expect(page.locator("#stockSummary")).not.toContainText("1/4″ plywood");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#printGuide")).toContainText(
    "5/16″ deep × 31/64″ wide",
  );
  await expect(page.locator(".sheet-title").last()).toContainText(
    "31/64″ stock (1/2″ nominal)",
  );
  await expect(
    page.locator(".sheet-page").last().locator(".map-window svg"),
  ).toBeVisible();
});

test("choosing 563H keeps the whole design visible and proposed cuts out of Shop", async ({
  page,
}) => {
  await page.goto("./#shop");
  const cabinet3 = page.locator('#cutChecklist [data-cab="2"]');
  await cabinet3.locator("summary").first().click();
  await cabinet3
    .locator("tr")
    .filter({ hasText: "Drawer 1 · box sides" })
    .locator("input")
    .first()
    .check();
  await stage(page, "Drawer boxes");
  await page.locator("#boxBays button").last().click();
  await page.locator("#boxSettings summary").click();
  await page.locator("#boxSlide").selectOption("563H");
  await expect(page.locator("#boxStock")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.locator("#boxProposal")).toContainText(
    "563H with 1/2″ walls",
  );
  await expect(page.locator("#boxSheet svg")).toHaveCount(3);
  await expect(page.locator("#boxSheet .part-sizes")).toHaveCount(0);
  await page.locator("#boxSettings summary").click();
  await expect(page.locator("#boxSettings")).not.toHaveAttribute("open", "");
  await button(page, "Live preview").click();
  await expect(page.locator("#previewCaption")).toContainText(
    "Cabinet 3 preview",
  );
  await button(page, "Close preview").click();
  await stage(page, "Review");
  await expect(page.locator("#modelPart option")).toHaveCount(53);
  await page.locator("#modelPart").selectOption("2/0/Box bottom");
  await expect(page.locator("#partReadout")).toContainText("Fit preview");
  await expect(page.locator("#partReadout button")).toHaveCount(0);
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toContainText("0 of 37");
  await expect(page.locator("#checkWarning")).toContainText(
    "1 saved check for pieces that are omitted",
  );
  await expect(page.locator("#printGuide article")).toHaveCount(1);
  await expect(page.locator("#projectSummary")).toContainText(
    "Cabinet 3 · drawer box parts omitted",
  );
  await expect(page.locator("#projectSummary")).toContainText(
    "Verify actual thickness before cutting drawer bottoms.",
  );
  await page.locator("#cutScope").selectOption("drawers");
  await expect(page.locator("#cutProgress")).toContainText("0 of 6");
  await expect(page.locator(".sheet-page svg").first()).toBeVisible();
  await stage(page, "Drawer boxes");
  await expect(page.locator("#boxSettings")).not.toHaveAttribute("open", "");
  await button(page, "Use 1/2″ walls").click();
  await expect(page.locator("#boxStock")).toBeFocused();
  await expect(page.locator("#boxStock")).toHaveValue("");
  await expect(page.locator("#boxStockNote")).toContainText(
    "Measure the walls",
  );
  await page.locator("#boxStock").fill("31/64");
  await expect(page.locator("#boxProposal")).toBeHidden();
  await expect(page.locator("#boxSheet .part-sizes")).toHaveCount(3);
  await stage(page, "Shop");
  await page.locator("#cutScope").selectOption("all");
  await expect(page.locator("#cutProgress")).toContainText("0 of 52");
  await expect(page.locator("#printGuide article")).toHaveCount(2);
  await expect(page.locator("#cabinetLedger")).toContainText("18″ TANDEM 563H");
  await expect(page.locator("#profileSpec")).toHaveAttribute(
    "href",
    /563h4570b/,
  );
  await stage(page, "Drawer boxes");
  await page.locator("#boxSlide").selectOption("563F");
  await button(page, "Use 563H").click();
  await expect(page.locator("#boxStatus")).toContainText("563H");
  await expect(page.locator("#boxStock")).toHaveValue("31/64");
});

test("paint swatches keep a single tab stop and preview names before applying a color", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await page.goto("./#review");
  await page.locator("#finishPanel summary").click();
  const swatches = page.locator("#finishPaints button");
  const colors = await swatches.evaluateAll((buttons) =>
    buttons.map((b) => b.dataset.finish),
  );
  expect(colors).toHaveLength(36);
  expect(new Set(colors).size).toBe(colors.length);
  expect(colors.every((c) => /^#[a-f0-9]{6}$/.test(c))).toBe(true);
  await button(page, "Linen").click();
  const hex = page.locator("#finishHex");
  await expect(hex).toHaveValue("#CBB69F");
  await button(page, "Teal").hover();
  await expect(page.locator("#paintName")).toHaveText("Teal");
  await expect(button(page, "Linen")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Linen").focus();
  await page.keyboard.press("ArrowDown");
  await expect(button(page, "Olive")).toBeFocused();
  await page.keyboard.press("End");
  await expect(button(page, "Aubergine")).toBeFocused();
  await button(page, "Ochre").dispatchEvent("pointerover");
  await expect(page.locator("#paintName")).toHaveText("Aubergine");
  await expect(hex).toHaveValue("#CBB69F");
  await page.keyboard.press("Enter");
  await expect(hex).toHaveValue("#42273E");
  await expect(page.locator('#finishPaints [tabindex="0"]')).toHaveCount(1);
  await expect(
    page.locator('#finishTargets [data-group="fronts"]'),
  ).toContainText("Aubergine");
  await page.setViewportSize({ width: 320, height: 640 });
  await button(page, "Terracotta").click();
  await expect(hex).toHaveValue("#B95639");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await stage(page, "Fronts");
  await button(page, "Live preview").click();
  await page.locator("#preview #finishPanel summary").click();
  await expect(button(page, "Terracotta")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "Midnight").click();
  await expect(hex).toHaveValue("#171F37");
  await button(page, "Close preview").click();
  await stage(page, "Review");
  await page.reload();
  await page.locator("#finishPanel summary").click();
  await expect(button(page, "Midnight")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("changing finishes preserves camera tools, measurements, cut marks and saved colors", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#shop");
  await page.locator(".cut-group summary").first().click();
  await page.locator("#cutChecklist input").first().check();
  const before = await page.locator("#groupedCuts").textContent();
  await stage(page, "Review");
  const picker = page.locator("#modelPart");
  await picker.selectOption("1/0/Drawer face");
  if (await page.locator("#modelCanvas").isVisible()) {
    await button(page, "Explode").click();
    await expect(page.locator("#modelSpread")).toHaveValue("100");
  }
  await page.locator("#finishPanel summary").click();
  const target = (key) =>
    page.locator('#finishTargets [data-group="' + key + '"]');
  await button(page, "Sage").click();
  await target("cabinets").click();
  await button(page, "White oak").click();
  await target("drawers").click();
  await page.locator("#finishHex").fill("bad");
  await expect(page.locator("#finishError")).toBeVisible();
  await page.locator("#finishHex").fill("#187A89");
  await expect(page.locator("#finishError")).toBeHidden();
  await expect(page.locator("#finishColor")).toHaveValue("#187a89");
  await expect(target("drawers")).toContainText("#187a89");
  await expect(target("fronts")).toContainText("Sage");
  if (await page.locator("#modelCanvas").isVisible())
    await expect(page.locator("#modelSpread")).toHaveValue("100");
  await page.keyboard.press("Escape");
  await expect(picker).toHaveValue("1/0/Drawer face");
  await expect(page.locator("#partFinish")).toHaveText("Sage");
  await stage(page, "Drawer boxes");
  await button(page, "Live preview").click();
  await expect(
    page.locator('#previewDrawing polygon[fill="var(--drawers-tone)"]').first(),
  ).toHaveCSS("fill", "rgb(24, 122, 137)");
  await page.locator("#preview #finishPanel summary").click();
  await target("drawers").click();
  await button(page, "Maple").click();
  await button(page, "Close preview").click();
  await stage(page, "Shop");
  await expect(page.locator("#cutProgress")).toContainText("1 of 52");
  expect(await page.locator("#groupedCuts").textContent()).toBe(before);
  await stage(page, "Review");
  await page.reload();
  await page.locator("#finishPanel summary").click();
  await expect(target("fronts")).toContainText("Sage");
  await expect(target("drawers")).toContainText("Maple");
  await expect(target("cabinets")).toContainText("White oak");
  await page.locator("#finishReset").click();
  await expect(target("fronts")).toContainText("Walnut");
  await expect(target("drawers")).toContainText("Birch");
  await expect(target("cabinets")).toContainText("Plywood");
});

test("opening a project from before stock settings preserves implicit quarter-inch bottoms and manual overrides", async ({
  page,
}) => {
  await page.goto("./#cabinets");
  await page.evaluate(() => {
    const key = "cutit-cabinet-design-v1";
    const old = JSON.parse(localStorage.getItem(key));
    delete old.plywood;
    delete old.finishes;
    old.wall = "23/32";
    old.cabinets[2].box = { bottomStock: "7/16" };
    localStorage.setItem(key, JSON.stringify(old));
  });
  await page.reload();
  await stage(page, "Drawer boxes");
  await expect(page.locator("#boxStockSummary")).toContainText("45/64″");
  await expect(page.locator("#grooveGuide")).toContainText(
    "1/4″ deep × 1/4″ wide",
  );
  await page.locator("#boxBays button").last().click();
  await expect(page.locator("#grooveGuide")).toContainText(
    "1/4″ deep × 7/16″ wide",
  );
  await stage(page, "Shop");
  await expect(page.locator("#stockSummary")).toContainText("1/4″ plywood");
  await expect(page.locator("#stockSummary")).toContainText("Actual 7/16″");
  await page.locator("#editShopStock").click();
  await expect(page.locator("#defaultBottom")).toBeFocused();
  await page.locator("#defaultBottomNominal").selectOption("0.5");
  await page.locator("#defaultBottom").fill("31/64");
  await page.locator("#stockOverrides button").click();
  await expect(page.locator("#boxBottom")).toBeFocused();
  await expect(page.locator("#boxBottom")).toHaveValue("7/16");
  await page.locator("#inheritPlywood").click();
  await stage(page, "Shop");
  await expect(page.locator("#stockSummary")).not.toContainText("1/4″ plywood");
  await expect(page.locator("#stockSummary")).toContainText("Actual 31/64″");
  await page.locator("#cutScope").selectOption("drawers");
  await page.locator("#editShopStock").click();
  await expect(page.locator("#frontStock")).toBeFocused();
});

test("an offline update replaces stale calculator HTML and redirects old planner links", async ({
  page,
}) => {
  test.skip(!!process.env.CUTIT_STUDY_URL, "Needs the local production worker");
  const { preview } = await import("vite");
  let old = true;
  const server = await preview({
    preview: { host: "127.0.0.1", port: 0 },
    plugins: [
      {
        name: "previous-release",
        configurePreviewServer(server) {
          server.middlewares.use((request, response, next) => {
            if (!old || !/\/(index\.html)?$/.test(request.url)) return next();
            response.writeHead(200, {
              "Content-Type": "text/html",
              "Cache-Control": "max-age=600",
            });
            response.end('<title>Previous build</title><div id="root"></div>');
          });
        },
      },
    ],
  });
  const root = server.resolvedUrls.local[0];
  try {
    for (const path of ["", "planner/", "index.html", "planner/index.html"]) {
      await page.goto(root + path);
      await expect(page).toHaveTitle("Previous build");
    }
    await page.goto(root + "planner/#shop");
    await page.bringToFront();
    old = false;
    await page.evaluate(async () => {
      const previous = await caches.open("cutit-shell-previous");
      await previous.put(
        "/cutit/index.html",
        new Response(document.documentElement.outerHTML),
      );
      await navigator.serviceWorker.register("/cutit/sw.js");
    });
    await expect(page).toHaveURL(root + "#shop");
    await expect(page.locator("#scrapInventory")).toBeVisible();
    expect(await page.evaluate(() => caches.keys())).not.toContain(
      "cutit-shell-previous",
    );
  } finally {
    await server.close();
  }
  await page.goto(root);
  await expect(page.locator("#space")).toBeVisible();
  await page.goto(root + "planner/#boxes");
  await expect(page).toHaveURL(root + "#boxes");
  await expect(boxes(page)).toHaveCount(3);
});
