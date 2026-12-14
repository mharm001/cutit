// Appearance belongs to the project, independently of sheet measurements.
export const defaultFinishes = {
  fronts: "Walnut",
  drawers: "Birch",
  cabinets: "Plywood",
};
export const finishes = { ...defaultFinishes };
const surfaces = {
  fronts: "Doors & drawer faces",
  drawers: "Drawer walls & bottoms",
  cabinets: "Frames, backs & stringers",
};
// Base color and grain contrast under the studio lights.
const woods = {
  Plywood: ["#d2b388", 0.45],
  Birch: ["#e2c79e", 0.34],
  Maple: ["#edc18a", 0.26],
  "White oak": ["#c49968", 0.7],
  Cherry: ["#b56a44", 0.56],
  Walnut: ["#925939", 0.82],
};
const paints = {
  White: "#ffffff",
  Cloud: "#d8dddd",
  Pewter: "#a2aaad",
  Slate: "#61707c",
  Graphite: "#353333",
  Black: "#000000",

  Ivory: "#f3ecde",
  Sand: "#e4cfa7",
  Linen: "#cbb69f",
  Taupe: "#998477",
  Mocha: "#78543e",
  Espresso: "#432e29",

  Mint: "#bcdccb",
  Sage: "#8d9e87",
  Olive: "#798047",
  Fern: "#4c794e",
  Forest: "#345f54",
  Pine: "#173e34",

  Sky: "#b8d9ec",
  Denim: "#729ab7",
  Teal: "#16838a",
  Cobalt: "#305db2",
  Navy: "#283f60",
  Midnight: "#171f37",

  Butter: "#fae6a3",
  Honey: "#eeba54",
  Ochre: "#c38932",
  Clay: "#d88e6d",
  Terracotta: "#b95639",
  Rust: "#813b28",

  Blush: "#f2caca",
  Rose: "#cd828c",
  Scarlet: "#c03532",
  Merlot: "#7f263c",
  Plum: "#734368",
  Aubergine: "#42273e",
};
const solid = (value) => /^#[0-9a-f]{6}$/i.test(value);
const color = (value) => woods[value]?.[0] ?? value;
const paintName = (hex) => Object.keys(paints).find((k) => paints[k] === hex);
const label = (value) => paintName(value) ?? value;
export function validFinishes(values) {
  return (
    values === undefined ||
    (values &&
      Object.keys(surfaces).every(
        (k) =>
          typeof values[k] === "string" &&
          (Object.hasOwn(woods, values[k]) || solid(values[k])),
      ))
  );
}

export const finishUniforms = new Float32Array(12);
export function setFinishes(values = defaultFinishes) {
  for (const [index, group] of ["cabinets", "fronts", "drawers"].entries()) {
    const value = values[group];
    finishes[group] = solid(value) ? value.toLowerCase() : value;
    const rgb = color(value)
      .slice(1)
      .match(/../g)
      .map((n) => parseInt(n, 16) / 255);
    finishUniforms.set([...rgb, woods[value]?.[1] ?? 0], index * 4);
  }
}
setFinishes();

const $ = (id) => document.getElementById(id);
let group = "fronts";
function chip(node, value) {
  node.style.setProperty("--chip", color(value));
  node.classList.toggle("grain", !solid(value));
}
function paintFocus(button) {
  const palette = $("finishPaints");
  for (const swatch of palette.children)
    swatch.tabIndex = swatch === button ? 0 : -1;
}
function paintCaption(button) {
  const value = finishes[group];
  $("paintName").textContent =
    button?.getAttribute("aria-label") ??
    (solid(value) ? (paintName(value) ?? "Custom") : "");
}
export function showFinishes(target = group) {
  group = target;
  for (const button of $("finishTargets").children) {
    const key = button.dataset.group,
      value = finishes[key];
    button.setAttribute("aria-pressed", key === group);
    button.querySelector("small").textContent = label(value);
    chip(button.firstElementChild, value);
    document.documentElement.style.setProperty(
      "--" + key + "-tone",
      color(value),
    );
  }
  const value = finishes[group];
  for (const button of document.querySelectorAll("[data-finish]"))
    button.setAttribute("aria-pressed", button.dataset.finish === value);
  const palette = $("finishPaints");
  paintFocus(
    palette.querySelector('[aria-pressed="true"]') ?? palette.firstElementChild,
  );
  paintCaption();
  $("finishScope").textContent = surfaces[group];
  $("finishColor").value = color(value);
  $("finishHex").value = color(value).toUpperCase();
  $("finishHex").removeAttribute("aria-invalid");
  $("finishError").hidden = true;
  $("finishReset").disabled = Object.keys(finishes).every(
    (k) => finishes[k] === defaultFinishes[k],
  );
  const selected = $("partFinish");
  if (selected) selected.textContent = label(finishes[selected.dataset.group]);
}
export function finishControls(save) {
  const hex = $("finishHex");
  function choose(value) {
    setFinishes(value ? { ...finishes, [group]: value } : defaultFinishes);
    showFinishes();
    save();
  }
  for (const button of $("finishTargets").children)
    button.onclick = () => showFinishes(button.dataset.group);
  const palette = $("finishPaints");
  // Scrolling to a keyboard-focused swatch can move a different one under a stationary pointer.
  palette.onpointermove = (e) => paintCaption(e.target.closest("button"));
  palette.onpointerleave = () =>
    paintCaption(palette.querySelector(":focus-visible"));
  palette.addEventListener("focusin", (e) => {
    paintFocus(e.target);
    paintCaption(e.target);
  });
  palette.addEventListener("focusout", () => paintCaption());
  // Keep the palette one Tab stop. Arrow keys explore without applying paint.
  palette.onkeydown = (e) => {
    const swatches = Array.from(palette.children);
    const columns =
      getComputedStyle(palette).gridTemplateColumns.split(" ").length;
    const index = swatches.indexOf(e.target);
    const next = {
      ArrowUp: index - columns,
      ArrowDown: index + columns,
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: swatches.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    swatches[next]?.focus();
  };
  for (const [name, value] of [
    ...Object.keys(woods).map((k) => [k, k]),
    ...Object.entries(paints),
  ]) {
    const option = document.createElement("button");
    option.dataset.finish = value;
    option.setAttribute("aria-label", name);
    const sample = document.createElement("span");
    chip(sample, value);
    option.append(sample);
    if (!solid(value)) option.append(name);
    option.onclick = () => choose(value);
    $(solid(value) ? "finishPaints" : "finishWoods").append(option);
  }
  $("finishColor").oninput = (event) => choose(event.target.value);
  hex.oninput = () => {
    const value = "#" + hex.value.trim().replace(/^#/, "");
    const valid = solid(value);
    if (valid) choose(value);
    else {
      hex.setAttribute("aria-invalid", "true");
      $("finishError").hidden = false;
    }
  };
  hex.onkeydown = (e) => {
    if (e.key === "Enter" && !hex.hasAttribute("aria-invalid")) hex.select();
  };
  hex.onfocus = () => hex.select();
  $("finishReset").onclick = () => choose();
  showFinishes();
}
