import test from "node:test";
import assert from "node:assert/strict";
import {
  cutTicketLength,
  entryLength,
  formatLength,
  inchMenu,
  parseLength,
} from "./shop-measure.js";

test("a fine cut stays on the shop ticket alongside its nearest tape mark", () => {
  const cut = 22.5 - 49 / 25.4;
  for (const step of [0, undefined]) {
    assert.equal(cutTicketLength(cut, "in", step), '20-145/254" (≈20-37/64")');
    assert.equal(cutTicketLength(cut, "mm", step), "522.5 mm");
    assert.equal(cutTicketLength(45 / 64, "in", step), '45/64"');
    assert.equal(cutTicketLength(65 / 128, "in", step), '65/128" (≈33/64")');
  }
});

test("a calculated size between marks keeps more detail than its tape reference", () => {
  const n = Math.sqrt(2);
  assert.equal(cutTicketLength(n, "in", 0), '≈1.41421" (≈1-27/64")');
  assert.equal(parseLength(entryLength(n, "in"), "in"), n);
  assert.equal(inchMenu(String(n)).value, String(n));
  const nearInch = 19.92913 - 49 / 25.4;
  assert.equal(cutTicketLength(nearInch, "in", 0), '≈17.999996" (≈18")');
  assert.equal(parseLength(entryLength(nearInch, "in"), "in"), nearInch);
  const noise = 17.99999999999995;
  assert.equal(cutTicketLength(noise, "in", 0), '≈18"');
  assert.equal(parseLength(entryLength(noise, "in"), "in"), noise);
  assert.notEqual(formatLength(18 - 3e-10), '≈18"');
});

test("stock and groove sizes include every 64th through one inch with no duplicates", () => {
  const ticks = Array.from({ length: 64 }, (_, i) => (i + 1) / 64);
  for (const input of ["15/32", "1", "1 1/8", "2 1/4"]) {
    const { marks, value } = inchMenu(input, true);
    assert.deepEqual(
      marks.slice(0, 64).map((mark) => parseLength(mark, "in")),
      ticks,
    );
    assert.equal(marks.length, new Set(marks).size);
    assert.equal(value, input);
    assert.ok(marks.includes(value));
  }
});

test("inch menus preserve whole inches and pasted fractions between tape marks", () => {
  const { marks, value } = inchMenu("15-7/24″");
  assert.equal(value, "15 7/24");
  assert.ok(marks.includes(value));
  assert.deepEqual(
    marks
      .filter((mark) => mark !== value)
      .map((mark) => parseLength(mark, "in")),
    Array.from({ length: 64 }, (_, i) => 15 + i / 64),
  );
  assert.equal(inchMenu("0.484375", true).value, "31/64");
  assert.equal(inchMenu("").value, "");
});

test("decimal caliper readings stay exact and tape sizes remain reduced fractions", () => {
  for (const reading of ["0.47", "0.472", "0.70025", "0.71501", "0.716531"]) {
    const n = Number(reading);
    assert.equal(formatLength(n), reading + '"');
    const entry = inchMenu(reading, true);
    assert.equal(entry.value, reading);
    assert.equal(parseLength(entry.value, "in"), n);
  }
  assert.equal(formatLength(45 / 64), '45/64"');
  assert.equal(formatLength(15 + 7 / 24), '15-7/24"');
});
