import { expect, test } from "@playwright/test";

async function addOffcut(page, along, across, qty = 1) {
  await page.locator("#scrapAlong").fill(along);
  await page.locator("#scrapAcross").fill(across);
  await page.locator("#scrapQty").fill(String(qty));
  await page.getByRole("button", { name: "Add offcut" }).click();
}

test("two offcuts with edge trim replace a sheet for twelve faces in Shop, the cut checklist and printed maps", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.getByLabel("Identical sets").fill("2");
  await page.getByRole("navigation").getByText("Shop").click();
  await page.locator("#cutScope").selectOption("drawers");
  await page.locator("#edgeTrim").fill("1/8");
  await page.locator("#scrapInventory summary").click();
  const summary = page.locator("#stockSummary");
  const totals = page.locator("#shopTotals");
  const mark = page.locator("#cutChecklist input").first();
  await page.locator("#toggleGroups").click();
  await mark.check();
  await addOffcut(page, "48", "43");
  await expect(totals).toContainText("1 sheet");
  await addOffcut(page, "48", "47");
  await expect(totals).toHaveText(
    "12 pieces · 2 offcuts · 0 sheets to buy · 22 saw cuts",
  );
  await expect(summary.locator("input")).toHaveCount(0);
  await expect(summary).toContainText("No sheets to buy");
  const sheets = page.locator(".sheet-page");
  await expect(sheets).toHaveCount(2);
  for (const [i, height] of ["43", "47"].entries()) {
    const sheet = sheets.nth(i);
    await expect(sheet.locator(".sheet-title")).toContainText(
      "Offcut S" + (i + 1),
    );
    await expect(sheet.locator(".map-window svg")).toHaveAttribute(
      "viewBox",
      "-6 -4 56 " + (+height + 6),
    );
    await expect(sheet.locator(".sheet-overview")).toContainText(
      "48″ × " + height + "″",
    );
    await expect(sheet.locator(".saw-step").first()).toContainText(
      "Keep 47 3/4″ × " + (+height - 1) + " 3/4″",
    );
    await expect(sheet.locator("rect[data-part]")).toHaveCount(
      i === 0 ? 10 : 2,
    );
  }
  await page.getByLabel("Use scrap", { exact: true }).uncheck();
  await expect(totals).toContainText("12 pieces · 1 sheet");
  await expect(sheets).toHaveCount(1);
  await expect(summary.locator("input")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("#useScraps")).not.toBeChecked();
  await expect(page.locator("#cutScope")).toHaveValue("drawers");
  await expect(mark).toBeChecked();
  await page.locator("#useScraps").check();
  await expect(page.locator("#scrapStatus")).toHaveText("2 on hand · 2 in use");
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator("#scrapInventory")).toBeHidden();
  await expect(summary.locator(".stock-pick")).toContainText(
    "S2 · 48″ × 47″ · 45/64″",
  );
  await expect(page.locator("#cutChecklist input:visible")).toHaveCount(12);
  await expect(page.locator("#sheetPlans rect[data-part]:visible")).toHaveCount(
    12,
  );
  await expect(page.locator("#sheetPlans .sheet-title").last()).toContainText(
    "Offcut S2",
  );
});

test("offcut stock and grain are enforced and the saved plan changes inventory only after cutting", async ({
  page,
}) => {
  await page.goto("./#shop");
  await page.locator("#scrapInventory summary").click();
  await page.locator("#scrapStock").selectOption({ index: 1 });
  await addOffcut(page, "48", "48");
  await page.locator("#cutScope").selectOption("drawers");
  const list = page.locator("#scrapList li");
  await expect(list.first()).toContainText("No matching stock");
  await addOffcut(page, "12", "48");
  await expect(list.nth(1)).toContainText("Too small along or across grain");
  await expect(page.locator("#shopTotals")).toContainText("1 sheet");
  await addOffcut(page, "48", "48");
  await expect(page.locator("#sheetPlans")).toContainText("Offcut S3");
  await page.locator("#saveOffcuts").click();
  await expect(page.locator("#saveOffcuts")).toBeHidden();
  await expect(page.locator("#scrapStatus")).toContainText(
    "3 on hand · 1 in use",
  );
  await expect(page.locator("#sheetPlans")).toContainText("Offcut S3");
  await page.reload();
  await expect(list.nth(3)).toContainText("Planned · replaces S3");
  await page.locator("#cutScope").selectOption("all");
  await expect(page.locator("#saveOffcuts")).toBeHidden();
  await expect(page.locator("#stockChange")).toContainText(
    "layout has changed",
  );
  await page.locator("#cutScope").selectOption("drawers");
  await expect(page.locator("#stockChange")).not.toContainText(
    "layout has changed",
  );
  page.once("dialog", (d) => d.dismiss());
  await page.locator("#useOffcuts").click();
  await expect(page.locator("#sheetPlans")).toContainText("Offcut S3");
  page.once("dialog", (d) => d.accept());
  await page.locator("#useOffcuts").click();
  await expect(page.getByRole("button", { name: "Remove · S3" })).toHaveCount(
    0,
  );
  await expect(list.nth(2)).toContainText("S4");
  await expect(list.nth(2)).toContainText("square");
  await page.getByRole("button", { name: "Remove · S4" }).click();
  await expect(page.locator("#shopTotals")).toContainText("1 sheet");
  await expect(page.locator("#sheetPlans")).not.toContainText("Offcut S");
});

test("a phone accepts mixed inches or metric offcuts, validates quantity and round-trips the project", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 850 });
  await page.goto("./planner/#shop");
  await page.locator("#cutScope").selectOption("drawers");
  await page.locator("#scrapInventory summary").click();
  await addOffcut(page, "-3", "47");
  await expect(page.locator("#scrapError")).toContainText("both dimensions");
  await addOffcut(page, "48", "47", 0.5);
  await expect(page.locator("#scrapError")).toContainText("whole quantity");
  await expect(page.locator("#scrapList li")).toHaveCount(0);
  await page.getByLabel("Along grain fraction").selectOption("48 1/64");
  await expect(page.locator("#scrapAlong")).toHaveValue("48 1/64");
  await page.locator("#units").selectOption("mm");
  await expect(page.getByLabel("Along grain fraction")).toBeHidden();
  await expect(page.locator("#scrapAlong")).toHaveValue("1219.5969");
  await page.locator("#units").selectOption("in");
  await expect(page.locator("#scrapAlong")).toHaveValue("48 1/64");
  await page.locator("#units").selectOption("mm");
  await addOffcut(page, "1219.2", "1193.8", 2);
  await expect(page.locator("#scrapList li")).toHaveCount(2);
  await expect(page.locator("#scrapStatus")).toContainText(
    "2 on hand · 1 in use",
  );
  await page.locator("#units").selectOption("in");
  await expect(page.locator("#scrapList li").first()).toContainText(
    "48″ × 47″",
  );
  for (const width of [320, 390, 767, 875]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  page.on("dialog", (d) => d.accept());
  await page.locator("#projectMenu").click();
  const download = page.waitForEvent("download");
  await page.locator("#exportDesign").click();
  const file = await (await download).path();
  await page.locator("#newDesign").click();
  await page.getByRole("navigation").getByText("Shop").click();
  await expect(page.locator("#scrapList li")).toHaveCount(0);
  await page.locator("#projectMenu").click();
  await page.locator("#fileInput").setInputFiles(file);
  await page.getByRole("navigation").getByText("Shop").click();
  await expect(page.locator("#scrapList li")).toHaveCount(2);
  await expect(page.locator("#shopTotals")).toContainText(
    "6 pieces · 1 offcut · 0 sheets to buy",
  );
});

test("the offcuts bookmark opens the planner once and does not discard subsequent edits", async ({
  page,
  baseURL,
}) => {
  await page.goto("./?example=offcuts");
  await expect(page).toHaveURL(baseURL + "#shop");
  await expect(page.getByRole("navigation")).toBeInViewport();
  await expect(page.locator("#cutScope")).toHaveValue("drawers");
  await expect(page.locator("#shopTotals")).toHaveText(
    "12 pieces · 2 offcuts · 0 sheets to buy · 22 saw cuts",
  );
  await page.locator("#edgeTrim").fill("1/4");
  await page.reload();
  await expect(page.locator("#edgeTrim")).toHaveValue("1/4");
  page.once("dialog", (d) => d.dismiss());
  await page.goto("./?example=offcuts");
  await expect(page.locator("#edgeTrim")).toHaveValue("1/4");
  await page.locator("#edgeTrim").fill("24");
  await expect(page.locator("#stockSummary")).toBeEmpty();
  await expect(page.locator("#sheetPlans")).toBeEmpty();
  await expect(page.locator("#saveOffcuts")).toBeHidden();
  await expect(page.locator("#printCuts")).toBeDisabled();
});

test("square bottom stock can be entered from a faces-only list and replaces just the matching sheet", async ({
  page,
}) => {
  await page.goto("./#shop");
  await page.locator("#edgeTrim").fill("1/8");
  const stock = page.locator("#stockSummary");
  await expect(stock.locator("label")).toHaveCount(2);
  const sheets = page.locator(".sheet-page");
  const count = await sheets.count();
  await page.locator("#cutScope").selectOption("drawers");
  await page.locator("#scrapInventory summary").click();
  await page.locator("#scrapStock").selectOption({ index: 1 });
  await page.locator("#scrapSquared").check();
  await addOffcut(page, "60", "40");
  await expect(page.locator("#scrapList")).toContainText("No matching stock");
  await expect(page.locator("#scrapStock option:checked")).toContainText(
    "1/2″",
  );
  await addOffcut(page, "10", "9");
  await expect(page.locator("#scrapList li").last()).toContainText("1/2″");
  await page.getByRole("button", { name: "Remove · S2" }).click();
  await page.reload();
  await page.locator("#scrapStock").selectOption({ index: 1 });
  await addOffcut(page, "11", "9");
  await page.getByRole("button", { name: "Remove · S3" }).click();
  await page.locator("#saveOffcuts").click();
  const number = await page.locator("#scrapList li").count();
  await page.locator("#cutScope").selectOption("all");
  await expect(page.locator("#saveOffcuts")).toBeHidden();
  await expect(page.locator("#scrapList li")).toHaveCount(number);
  await page.locator("#discardOffcuts").click();
  await expect(page.locator("#scrapList li")).toHaveCount(1);
  await expect(stock.locator("label")).toHaveCount(1);
  await expect(stock.locator("label")).toContainText("3/4″ plywood");
  await expect(stock.locator(".stock-pick")).toContainText(
    "S1 · 60″ × 40″ · 1/2″ · no edge trim",
  );
  await expect(sheets).toHaveCount(count);
  const scrap = sheets.filter({ hasText: "Offcut S1" });
  await expect(scrap).toContainText("already square");
  await expect(scrap).not.toContainText("Square all four edges");
  await expect(sheets.first()).toContainText("Square all four edges");
});

test("a fully spent offcut stays on the current map until the batch is cut", async ({
  page,
}) => {
  await page.goto("./#shop");
  await page.locator("#cutScope").selectOption("drawers");
  await page.locator("#scrapInventory summary").click();
  await addOffcut(page, "20", "48");
  await expect(page.locator("#saveOffcuts")).toHaveText("Record used stock");
  await page.locator("#saveOffcuts").click();
  await page.reload();
  await expect(page.locator("#shopTotals")).toContainText(
    "1 offcut · 0 sheets to buy",
  );
  await expect(page.locator("#stockChange")).toHaveText(
    "Remove S1. Add 0 leftovers.",
  );
  page.once("dialog", (d) => d.accept());
  await page.locator("#useOffcuts").click();
  await expect(page.locator("#scrapList li")).toHaveCount(0);
  await expect(page.locator("#shopTotals")).toContainText("1 sheet");
});

test("repeating oversized faces requires a physical offcut for each set", async ({
  page,
}) => {
  await page.goto("./#space");
  await page.getByLabel("Clear width (in)").fill("400");
  await page.getByLabel("Identical sets").fill("2");
  await page.getByRole("navigation").getByText("Shop").click();
  await page.locator("#cutScope").selectOption("drawers");
  await page.locator("#scrapInventory summary").click();
  await addOffcut(page, "134", "48");
  await expect(page.locator("#sheetPlans")).toContainText(
    "Not enough matching offcuts",
  );
  await expect(page.locator(".sheet-page")).toHaveCount(0);
  await addOffcut(page, "134", "48");
  await expect(page.locator("#shopTotals")).toContainText(
    "12 pieces · 2 offcuts · 0 sheets to buy",
  );
});
