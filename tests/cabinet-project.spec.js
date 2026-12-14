import { test, expect } from "@playwright/test";

async function measure(page, label, whole, fraction = "—") {
  await page.getByLabel(label + " whole inches", { exact: true }).fill(String(whole));
  await page.getByLabel(label + " fraction", { exact: true }).selectOption({ label: fraction });
}

async function opening(page, { width, height, cabinets = 1, copies = 1 }) {
  await page.goto("./");
  await page.getByLabel("Parts to cut").selectOption({ label: "Doors + drawer faces" });
  await measure(page, "Opening width", ...width);
  await measure(page, "Height", ...height);
  await page.getByLabel("Cabinets per opening", { exact: true }).fill(String(cabinets));
  await page.getByLabel("Identical openings", { exact: true }).fill(String(copies));
  await page.getByRole("button", { name: "+ Add front layout" }).click();
}

function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

async function cabinet(page, number) {
  await page.getByRole("navigation", { name: "Select cabinet in Group A" })
    .getByRole("button", { name: new RegExp("^Cabinet " + number + "\\b") }).click();
}

function faceRow(page, id) {
  return page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: id, exact: true }) });
}

async function expectFace(page, id, finished, cut, copies) {
  await expect(faceRow(page, id).getByRole("cell")).toHaveText([finished, cut, String(copies)]);
}

test("two equal fronts fit a small opening, with either exact gaps or eighth-inch tape marks", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await opening(page, { width: [23, "3/4"], height: [17, "7/8"] });
  await page.getByLabel("Drawer count", { exact: true }).fill("2");
  await button(page, "Same").click();
  await button(page, "Nearest 1/8″").click();
  // 17⅞ less two 1/16 outer gaps and one ⅛ seam leaves 17⅝ for two finished fronts.
  // PVC takes another ⅛ off each blank dimension (both banded edges).
  for (const id of ["D1", "D2"]) {
    await expectFace(page, id, '23-5/8" × 8-13/16"', '23-1/2" × 8-11/16"', 1);
  }
  await page.getByRole("radio", { name: /Cut on 1\/8″ tape marks/ }).check();
  await page.getByRole("button", { name: /Bottom 3\/16"/i }).click();
  await expect(page.getByRole("img", { name: /Gap preview highlighting bottom/i })).toBeVisible();
  await page.getByLabel("Inspect face in cabinet 1").selectOption({ label: "Drawer D2" });
  await expect(button(page, "Inspect D2, cabinet 1")).toHaveAttribute("aria-pressed", "true");
  // Two cuts shortened by 1/16 move a total of ⅛ to the bottom reveal.
  await expectFace(page, "D1", '23-5/8" × 8-3/4"', '23-1/2" × 8-5/8"', 1);
  await expectFace(page, "D2", '23-5/8" × 8-3/4"', '23-1/2" × 8-5/8"', 1);
  await button(page, "Cut plan").click();
  await expectFace(page, "D2", '23-5/8" × 8-3/4"', '23-1/2" × 8-5/8"', 1);
});

test("unequal cabinets use measured widths; custom heights, repeat counts and drawer-only scope survive reloading a project", async ({ page }) => {
  await opening(page, { width: [48, "1/4"], height: [20, "1/4"], cabinets: 2, copies: 2 });
  await button(page, "Custom widths").click();
  await page.getByLabel("Auto width for cabinet 1").uncheck();
  await measure(page, "Cabinet 1 width", 18);
  await cabinet(page, 1);
  await page.getByLabel("Front type").selectOption({ label: "Door" });
  await page.getByText("Gaps & banding", { exact: true }).click();
  await page.getByRole("combobox", { name: "Banding + glue per edge", exact: true }).selectOption({ label: "Iron-on · 1/32″" });
  await cabinet(page, 2);
  await button(page, "Custom").click();
  await measure(page, "Row 1 requested", 5);
  await measure(page, "Row 2 requested", 7);
  await measure(page, "Row 3 requested", 10, "7/8");
  // 19⅞ usable after the reveals. Requested heights exceed it by exactly 3",
  // so the closest fitted heights are 4, 6 and 9⅞. Iron-on removes 1/16 per dimension.
  await expectFace(page, "Door", '17-7/8" × 20-1/8"', '17-13/16" × 20-1/16"', 2);
  await expectFace(page, "D1", '30-1/8" × 4"', '30-1/16" × 3-15/16"', 2);
  await expectFace(page, "D2", '30-1/8" × 6"', '30-1/16" × 5-15/16"', 2);
  await expectFace(page, "D3", '30-1/8" × 9-7/8"', '30-1/16" × 9-13/16"', 2);
  await page.getByLabel("Parts to cut").selectOption({ label: "Drawer faces only" });
  await page.getByText("Projects", { exact: true }).click();
  await page.getByLabel("Project name").fill("Alcove pair");
  await button(page, "Save new project").click();
  await page.reload();
  await page.getByText("Projects", { exact: true }).click();
  await page.getByLabel("Load project").selectOption({ label: "Alcove pair" });
  await button(page, "Cut plan").click();
  await expect(faceRow(page, "Door")).toHaveCount(0);
  await expectFace(page, "D3", '30-1/8" × 9-7/8"', '30-1/16" × 9-13/16"', 2);
  await expect(page.getByText(/6 parts ·/)).toBeVisible();
  await button(page, "Materials").click();
  await expect(page.getByRole("checkbox", { name: /^1 × 3\/4" plywood/i })).toBeVisible();
});

test("the left and right cabinet banks from the sketch produce fourteen fronts on one sheet", async ({ page }) => {
  await opening(page, { width: [59, "7/8"], height: [23, "3/4"], cabinets: 3, copies: 2 });
  await cabinet(page, 1);
  await page.getByLabel("Front type").selectOption({ label: "Door" });
  await page.getByText("Gaps & banding", { exact: true }).click();
  await measure(page, "Gap between fronts", 0, "1/16");
  await cabinet(page, 2);
  await expect(button(page, "Golden ratio")).toHaveAttribute("aria-pressed", "true");
  // Rounded golden sections of 23½" total, in 1/64" steps. Both stacks have the same schedule.
  await expectFace(page, "Door", '19-7/8" × 23-5/8"', '19-3/4" × 23-1/2"', 2);
  for (const [ids, height, blank] of [
    [["D1", "D2"], '4-31/64"', '4-23/64"'],
    [["D3", "D4"], '7-17/64"', '7-9/64"'],
    [["D5", "D6"], '11-3/4"', '11-5/8"'],
  ]) {
    for (const id of ids) await expectFace(page, id, '19-7/8" × ' + height, '19-3/4" × ' + blank, 2);
  }
  await button(page, "Cut plan").click();
  // 4 blanks at 19¾ plus 3 kerfs at ⅛ fit in a 79⅜ run. The four strips fit across 48".
  await expect(page.getByText(/14 parts · 16 saw cuts/)).toBeVisible();
  await expect(page.getByText('Keep 79-3/8" × 48"', { exact: true })).toBeVisible();
  await button(page, "Materials").click();
  await expect(page.getByRole("checkbox", { name: /^1 × 3\/4" plywood/i })).toBeVisible();
});

test("a door longer than the sheet blocks the plan; a 96-inch blank needs just one rip", async ({ page }) => {
  await opening(page, { width: [100], height: [20] });
  await page.getByLabel("Front type").selectOption({ label: "Door" });
  await button(page, "Cut plan").click();
  await expect(page.getByRole("alert")).toContainText('99-3/4" × 19-3/4"');
  await expect(page.getByRole("button", { name: "Print cut sheets" })).toHaveCount(0);
  await button(page, "Cabinet setup").click();
  await measure(page, "Opening width", 96, "1/4");
  await button(page, "Cut plan").click();
  await expectFace(page, "Door", '96-1/8" × 19-7/8"', '96" × 19-3/4"', 1);
  await expect(page.getByText(/1 part · 1 saw cut ·/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sheet 2", exact: true })).toHaveCount(0);
});

test("a built 30-inch cabinet produces a drawer box with slide clearance, butt joints, and an applied bottom", async ({ page }) => {
  await page.goto("./");
  await measure(page, "Opening width", 30);
  await measure(page, "Height", 24);
  await measure(page, "Depth", 22);
  await page.getByLabel("Cabinets per opening", { exact: true }).fill("1");
  await page.getByText(/Project settings.*Stock, kerf & construction/).click();
  await measure(page, "Cabinet stock (actual)", 0, "3/4");
  await button(page, "+ Add drawer boxes").click();
  await expect(page.getByLabel("Drawer bottom stock (actual) fraction")).toHaveValue("32");
  await measure(page,"Drawer bottom stock (actual)",0,"31/64");
  await expect(page.getByText('Cabinet 1 outside box width 27-1/2"')).toBeVisible();
  await button(page, "Cut plan").click();
  // 30 − two ¾ sides − two ½ slides = 27½ outside. Butt-jointed ends lose another 1½.
  // Two 18 × 4 sides, two 26 × 4 ends, and one 18 × 27½ applied bottom.
  for (const [part, size] of [["L", '18" × 4"'], ["R", '18" × 4"'], ["F", '26" × 4"'], ["B", '26" × 4"'], ["Base", '18" × 27-1/2"']]) {
    await expect(page.getByText('A1-D1-' + part + ' — ' + size, { exact: true })).toBeVisible();
  }
  await button(page, "Materials").click();
  await expect(page.getByRole("checkbox", { name: /^1 × 1\/2" plywood.*Actual 31\/64"/ })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /3\/4" plywood.*Actual 3\/4"/ })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /^1 × 1\/4" plywood/ })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /^1 × 3\/4" plywood/ })).toBeVisible();
});

test("a fixed interior cabinet that cannot fit eighth-inch cuts identifies the cabinet and offers a working recovery", async ({ page }) => {
  await opening(page, { width: [60], height: [24], cabinets: 3 });
  await page.getByText("Gaps & banding", { exact: true }).click();
  await measure(page, "Gap between fronts", 0);
  await measure(page, "Outer gap per edge", 0);
  await page.getByRole("combobox", { name: "Banding + glue per edge" }).selectOption({ label: "Bare edges · 0″" });
  await button(page, "Nearest 1/8″").click();
  await button(page, "Custom widths").click();
  await page.getByLabel("Auto width for cabinet 2").uncheck();
  await measure(page, "Cabinet 2 width", 20, "1/32");
  // A 20-1/32" fixed interior span cannot be an exact multiple of ⅛, and cannot
  // shed its remainder at an outside edge. Keep the measured cut instead.
  await expect(page.getByRole("radio", { name: /Cut on 1\/8″ tape marks.*Cabinet 2/ })).toBeDisabled();
  await expect(faceRow(page, "D2").getByRole("cell").nth(1)).toContainText('20-1/32" ×');
  await measure(page, "Cabinet 2 width", 20);
  await expect(page.getByRole("radio", { name: /Cut on 1\/8″ tape marks/ })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Both fits give the same cuts and gaps" })).toBeVisible();
});

test("two full-width panels share one sheet only if the actual blade kerf fits", async ({ page }) => {
  await opening(page, { width: [48, "3/16"], height: [48, "1/4"], copies: 2 });
  await page.getByLabel("Front type").selectOption({ label: "Door" });
  await expectFace(page, "Door", '48-1/16" × 48-1/8"', '47-15/16" × 48"', 2);
  // Two 47 15/16 lengths leave precisely 1/8 for the blade through a 96-inch sheet.
  await button(page, "Cut plan").click();
  await expect(page.getByText(/2 parts · 1 saw cut/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sheet 2" })).toHaveCount(0);
  await button(page, "Cabinet setup").click();
  await page.getByText(/Project settings.*Stock, kerf & construction/).click();
  await measure(page, "Saw kerf", 0, "3/16");
  await expectFace(page, "Door", '48-1/16" × 48-1/8"', '47-15/16" × 48"', 2);
  await button(page, "Cut plan").click();
  await expect(page.getByRole("heading", { name: "Sheet 2", exact: true })).toBeVisible();
  await button(page, "Materials").click();
  await expect(page.getByRole("checkbox", { name: /^2 × 3\/4" plywood/i })).toBeVisible();
});

test("a remnant replaces a purchased sheet only when its grain runs along the face width", async ({ page }) => {
  await opening(page, { width: [36, "1/4"], height: [20, "1/4"] });
  await page.getByLabel("Front type").selectOption({ label: "Door" });
  await expectFace(page, "Door", '36-1/8" × 20-1/8"', '36" × 20"', 1);
  await page.getByText(/Project settings.*Stock, kerf & construction/).click();
  await page.getByRole("checkbox", { name: "Use Scrap" }).check();
  await button(page, "Materials").click();
  async function addRemnant(along, across) {
    await page.getByLabel("Along grain (in)").fill(String(along));
    await page.getByLabel("Across grain (in)").fill(String(across));
    await button(page, "Add").click();
  }
  await addRemnant(20, 36);
  await expect(page.getByRole("checkbox", { name: /^1 × 3\/4" plywood/i })).toBeVisible();
  await page.getByLabel("Along grain (in)").fill("36 1/0");
  await expect(button(page, "Add")).toBeDisabled();
  await addRemnant("35 4/4", 20);
  await expect(page.getByText("All parts fit on saved scrap.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /plywood/i })).toHaveCount(0);
  await button(page, "Cut plan").click();
  await expect(page.getByText(/Custom 2 · 1 part · 0 saw cuts/)).toBeVisible();
});

test("different openings in one project keep their own measurements and combine on the same cut plan", async ({ page }) => {
  await opening(page, { width: [18, "1/4"], height: [20, "1/4"] });
  await page.getByLabel("Front type").selectOption({ label: "Door" });
  await button(page, "+ Add group").click();
  const second = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Group B", exact: true }) });
  await measure(second, "Opening width", 30, "1/4");
  await measure(second, "Height", 24, "1/4");
  await second.getByLabel("Cabinets per opening", { exact: true }).fill("1");
  await second.getByLabel("Identical openings", { exact: true }).fill("2");
  await button(second, "+ Add front layout").click();
  await second.getByLabel("Front type").selectOption({ label: "Door" });
  await button(page, "Cut plan").click();
  for (const [part, cut] of [["A1", '18" × 20"'], ["B1", '30" × 24"'], ["B2", '30" × 24"']]) {
    await expect(page.getByText(part + "-Door-Face — " + cut, { exact: true })).toBeVisible();
  }
  await expect(page.getByText(/3 parts ·/)).toBeVisible();
  await button(page, "Cabinet setup").click();
  await button(second, "Remove group").click();
  await button(page, "Cut plan").click();
  await expect(page.getByText(/B[12]-Door-Face/)).toHaveCount(0);
  await expect(page.getByText('A1-Door-Face — 18" × 20"', { exact: true })).toBeVisible();
});

test("locking an unchanged custom cabinet width leaves the neighbouring faces unchanged", async ({ page }) => {
  await opening(page, { width: [60], height: [24], cabinets: 3 });
  await page.getByText("Gaps & banding", { exact: true }).click();
  await measure(page, "Outer gap per edge", 0, "1/4");
  await button(page, "Custom widths").click();
  // Outside cabinets lose ¼ at the wall plus half of the ⅛ seam.
  // The middle cabinet loses two half seams. PVC removes another ⅛ per blank.
  async function checkWidths() {
    for (const [id, blank] of [["D1", '19-9/16"'], ["D2", '19-3/4"'], ["D3", '19-9/16"']]) {
      await expect(faceRow(page, id).getByRole("cell").nth(1)).toContainText(blank + " ×");
    }
  }
  await checkWidths();
  await page.getByLabel("Auto width for cabinet 1").uncheck();
  await expect(page.getByLabel("Cabinet 1 width whole inches")).toHaveValue("20");
  await checkWidths();
});

test("the five-cabinet picker updates the selected face and its drawing guide together", async ({ page }) => {
  await opening(page, { width: [95], height: [25], cabinets: 5 });
  const picker = page.getByRole("combobox", { name: "Select cabinet" });
  await picker.focus();
  await picker.selectOption("1");
  await expect(page.getByRole("heading", { name: "Cabinet 2 settings" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Inspect face in cabinet 2" })).toBeVisible();
  await expect(button(page, "Inspect D2, cabinet 2")).toHaveAttribute("aria-pressed", "true");
});

test("an inset full back has its own space behind the cabinet top and bottom", async ({ page }) => {
  await page.goto("./");
  await measure(page, "Opening width", 20);
  await measure(page, "Height", 24);
  await measure(page, "Depth", 23, "1/2");
  await page.getByLabel("Cabinets per opening", { exact: true }).fill("1");
  await page.getByText(/Project settings.*Stock, kerf & construction/).click();
  await measure(page, "Cabinet stock (actual)", 0, "3/4");
  await measure(page, "Cabinet back stock (actual)", 0, "3/4");
  await page.getByRole("checkbox", { name: "Full Top", exact: true }).check();
  await page.getByRole("checkbox", { name: "Full Back", exact: true }).check();
  await page.getByRole("checkbox", { name: "Full Coverage", exact: true }).check();
  await button(page, "Cut plan").click();
  // A ¾ back between full-depth sides leaves 22¾ of the 23½ depth for the decks.
  for (const [part, cut] of [["SL", '24" × 23-1/2"'], ["Top", '18-1/2" × 22-3/4"'],
    ["Bot", '18-1/2" × 22-3/4"'], ["Bk", '18-1/2" × 24"']]) {
    await expect(page.getByText("A1-" + part + " — " + cut, { exact: true })).toBeVisible();
  }
  await page.emulateMedia({ media: "print" });
  await expect(page.getByText('Top/Bot 18-1/2" × 22-3/4"', { exact: true })).toBeVisible();
});

test("seven cabinets fill a 100-inch opening after accounting for every plywood side", async ({ page }) => {
  await page.goto("./");
  await measure(page, "Opening width", 100);
  await page.getByLabel("Cabinets per opening", { exact: true }).fill("7");
  await page.getByText(/Project settings.*Stock, kerf & construction/).click();
  await measure(page, "Cabinet stock (actual)", 0, "3/4");
  await button(page, "+ Add drawer boxes").click();
  await button(page, "Cut plan").click();
  // Fourteen ¾-inch sides use 10½ inches. These seven bottoms use the other 89½.
  await expect(page.getByText(/^A[1-7]-Bot — 12-25\/32" ×/)).toHaveCount(5);
  await expect(page.getByText(/^A[1-7]-Bot — 12-51\/64" ×/)).toHaveCount(2);
  // With a ½-inch slide on each side, each box base is one inch narrower than its cabinet bottom.
  await expect(page.getByText(/^A[1-7]-D1-Base — 18" × 11-25\/32"$/)).toHaveCount(5);
  await expect(page.getByText(/^A[1-7]-D1-Base — 18" × 11-51\/64"$/)).toHaveCount(2);
});

test("the shop print layouts give each physical piece its own check box and cutting measurements", async ({ page }) => {
  await page.goto("./?example=both-sides");
  // Stand in for the OS dialog so the selected print layout can be inspected in-browser.
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event("beforeprint")); });
  await button(page, "Print checklist").click();
  await page.emulateMedia({ media: "print" });
  const sheet = page.getByRole("region", { name: "Shop cutting checklist" });
  await expect(sheet.getByRole("checkbox")).toHaveCount(14);
  for (const [id, opening] of [["A1-Door-Face", "A · 1"], ["A4-Door-Face", "A · 2"]]) {
    const door = sheet.getByRole("row").filter({ has: page.getByRole("rowheader", { name: id }) });
    await expect(door.getByRole("checkbox", { name: "Cut " + id })).not.toBeChecked();
    await expect(door.getByRole("cell")).toHaveText(["", opening, "1", '19-3/4"', '23-1/2"', '45/64"']);
  }
  await expect(page.getByRole("heading", { name: "Sheet 1", exact: true })).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.emulateMedia({ media: "screen" });
  await button(page, "Cabinet setup").click();
  await page.getByLabel("Parts to cut").selectOption({ label: "Drawer faces only" });
  await button(page, "Nearest 1/8″").click();
  const displayedCut = await faceRow(page,"D1").getByRole("cell").nth(1).innerText();
  await button(page, "Cut plan").click();
  await button(page, "Print cut sheets").click();
  await page.emulateMedia({ media: "print" });
  await expect(sheet.getByRole("checkbox")).toHaveCount(12);
  await expect(sheet.getByText(/Nearest 1\/8″/)).toBeVisible();
  const secondOpening = sheet.getByRole("row").filter({has:page.getByRole("rowheader",{name:"A5-D1-Face"})});
  await expect(secondOpening.getByRole("cell")).toHaveText(["", "A · 2", "2", ...displayedCut.split(" × "), '45/64"']);
  await expect(sheet.getByText(/Door/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sheet 1", exact: true })).toBeVisible();
  await expect(page.getByRole("heading").last()).toHaveText("Cut checklist");
  await expect(sheet).toHaveCSS("break-before", "page");
});

test("typing a multi-digit count preserves a cabinet's custom settings across intermediate digits", async ({ page }) => {
  await opening(page, { width: [120], height: [24], cabinets: 12 });
  const picker = page.getByRole("combobox", { name: "Select cabinet" });
  await picker.selectOption("10");
  await page.getByLabel("Front type").selectOption({ label: "Door" });
  const count = page.getByLabel("Cabinets per opening", { exact: true });
  await count.fill("");
  await count.pressSequentially("13");
  await count.press("Tab");
  await picker.selectOption("10");
  await expect(page.getByLabel("Front type")).toHaveValue("door");
});

test("square two on-hand offcuts and cut both sets of fronts without buying a sheet", async ({page}) => {
  await page.goto("./?example=offcuts");
  for (const [trim, usable] of [["1/8",["47-3/4","42-3/4","46-3/4"]],["1/4",["47-1/2","42-1/2","46-1/2"]]]) {
    await button(page,"Cabinet setup").click();
    const field = page.getByLabel("Squaring trim per edge fraction");
    if (!await field.isVisible()) await page.getByText(/Project settings.*Stock, kerf & construction/).click();
    await field.selectOption({label:trim});
    await button(page,"Materials").click();
    await expect(page.getByText("All parts fit on saved scrap.")).toBeVisible();
    await button(page,"Cut plan").click();
    const sheets = page.locator("article.print-sheet:visible");
    await expect(sheets).toHaveCount(2);
    for (const [i, height] of usable.slice(1).entries()) {
      await expect(sheets.nth(i).getByText("Step 1 · Square all four edges")).toBeVisible();
      await expect(sheets.nth(i).getByText(`4 cuts · Remove ${trim}" per edge, including kerf.`)).toBeVisible();
      await expect(sheets.nth(i).getByText(`Keep ${usable[0]}" × ${height}"`,{exact:true})).toBeVisible();
    }
  }
});

test("measured stringers keep each 64th through the sheet plan and printed checklist", async ({ page }) => {
  await page.goto("./");
  await page.getByText(/Project settings.*Stock, kerf & construction/).click();
  await measure(page, "Top stringer width", 3, "5/64");
  await measure(page, "Back stringer width", 4, "7/64");
  await button(page, "Cut plan").click();
  await expect(page.getByText('A1-TSF — 18-19/32" × 3-5/64"', {exact:true})).toBeVisible();
  await expect(page.getByText('A1-BST — 18-19/32" × 4-7/64"', {exact:true})).toBeVisible();
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event("beforeprint")); });
  await button(page, "Print checklist").click();
  await page.emulateMedia({media:"print"});
  const sheet=page.getByRole("region",{name:"Shop cutting checklist"});
  for (const [id,size] of [["A1-TSB",'3-5/64"'],["A1-BSB",'4-7/64"']]) {
    await expect(sheet.getByRole("row").filter({has:page.getByRole("rowheader",{name:id})})).toContainText(size);
  }
});
