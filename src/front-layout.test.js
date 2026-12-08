import assert from "node:assert/strict";
import { facesToCut, frontLayout, newFronts, rowWeights, fitHeights } from "./front-layout.js";
const fronts = { ...newFronts(), door:"left", distribution:"custom", heights:[4, 8, null] };
const group = { w:59.875, h:23.75, qty:3, mult:2, fronts };
const pvc = frontLayout(group);
assert.deepEqual(pvc.faces.map(f => f.id), ["Door","D1","D2","D3","D4","D5","D6"]);
assert.deepEqual(pvc.bays[1].rows, [4,8,11.375]);
assert.equal(pvc.faces[0].h, 23.625);
assert.equal(pvc.faces[1].cutH, 3.875);
assert.equal(pvc.faces[1].cutW, pvc.faces[2].cutW);
assert.equal(pvc.faces[1].x - pvc.faces[0].x - pvc.faces[0].w, fronts.gap);
for (const f of pvc.faces) assert.equal(f.w, f.cutW + 2/16);
assert.equal(pvc.faces[2].x + pvc.faces[2].w + fronts.perimeter, group.w);
assert.equal(pvc.faces.at(-1).y + pvc.faces.at(-1).h + fronts.perimeter, group.h);
const changed = patch => frontLayout({ ...group, fronts:{...fronts,...patch} });
assert.equal(changed({band:"iron"}).faces[1].cutH, 3.9375);
assert.equal(changed({band:"custom",measured:3/64}).faces[1].cutH, 3.90625);
assert.equal(changed({doorWidth:18}).faces[0].w,18);
assert.equal(changed({door:"right"}).bays[2].kind,"door");
assert.equal(changed({door:"none"}).faces.length,9);
assert.deepEqual(changed({heights:[24,null]}).bays[1].rows, [23.359375, 0.140625]);
assert.ok(changed({gap:40}).error);
assert.equal(frontLayout({}), null);

const fib = changed({distribution:"fibonacci"});
assert.deepEqual(fib.bays[1].rows, [249/64, 499/64, 748/64]);
assert.equal(fib.faces.at(-1).y + fib.faces.at(-1).h + fronts.perimeter, group.h);
const equal = changed({distribution:"equal"});
assert.ok(Math.max(...equal.bays[1].rows) - Math.min(...equal.bays[1].rows) <= 1/64);

// The reference example has 22 inches available for four faces.
const four = { ...group, h:22, fronts:{...fronts, gap:0, perimeter:0, heights:Array(4).fill(null), distribution:"fibonacci"} };
assert.deepEqual(frontLayout(four).bays[1].rows, [2,4,6,10]);
assert.deepEqual(rowWeights(5,"fibonacci"),[1,2,3,5,8]);
const phi = (1 + Math.sqrt(5)) / 2;
const golden = changed({distribution:"golden"});
const usable = group.h - 2*fronts.perimeter - 2*fronts.gap;
assert.equal(golden.bays[1].rows.reduce((sum,h) => sum+h,0),usable);
for (const [i,h] of golden.bays[1].rows.entries()) {
  assert.ok(Math.abs(h - usable * phi**i / (1+phi+phi**2)) < 1/64);
  assert.equal(golden.faces.find(p => p.id === `D${2*i+1}`).cutH, h - 2/16);
}

const bay = (kind,width,rows=3) => ({kind,width,distribution:"golden",heights:Array(rows).fill(null)});
const mixed = { ...group, qty:4, fronts:{...fronts, fitCases:true, bays:[
  bay("drawers",12,2),bay("door",null),bay("open",null),bay("drawers",null,4)]} };
const mixedLayout = frontLayout(mixed);
assert.deepEqual(mixedLayout.faces.map(f => f.col), [0,1,3,0,3,3,3]);
assert.equal(mixedLayout.bays[0].w,12);
assert.equal(mixedLayout.bays.reduce((sum,b) => sum+b.caseWidth,0), group.w);
assert.equal(mixedLayout.bays[0].rows.length,2);
assert.equal(mixedLayout.bays[3].rows.length,4);
assert.equal(frontLayout({ ...mixed, fronts:{...mixed.fronts,bays:[bay("door",null),bay("open",null),bay("door",null),bay("door",null)]} }).faces.length,3);
assert.ok(frontLayout({...mixed,fronts:{...mixed.fronts,bays:Array(4).fill(bay("door",20))}}).error);

const same = changed({distribution:"same"});
assert.equal(new Set(same.bays[1].rows).size,1);
assert.equal(same.faces.at(-1).y + same.faces.at(-1).h + fronts.perimeter + same.bays[1].extraBottom, group.h);
assert.deepEqual(fitHeights([4,8,12],30,1,50),[6,10,14]);
assert.deepEqual(fitHeights([4,8,12],18,1,50),[2,6,10]);
assert.deepEqual(fitHeights([2,8,50],7,2,10),[2,2,3]);
assert.deepEqual(fitHeights([0,4,30],22,2,9),[5,8,9]);
assert.equal(fitHeights([0,4],3,2,10),null);

// Exhaustively compare small two-row fits with every feasible cut.
for (let a=0; a<=8; a++) for (let b=0; b<=8; b++) {
  for (let total=2; total<=10; total++) {
    const fitted = fitHeights([a,b],total,1,5);
    const loss = (x,y) => (x-a)**2 + (y-b)**2;
    assert.equal(fitted[0]+fitted[1],total);
    for (let x=Math.max(1,total-5); x<=Math.min(5,total-1); x++) {
      assert.ok(loss(...fitted) <= loss(x,total-x));
    }
  }
}

// Both sides of the sketch use four rips across one 4 x 8 sheet.
const bothSides = { ...group, fronts:{ ...fronts,gap:1/16,distribution:"golden" } };
const twoSets = frontLayout(bothSides);
assert.equal(facesToCut(twoSets,"drawers").length*group.mult,12);
const rips = new Map();
for (const face of facesToCut(twoSets,"fronts")) {
  const lengths = rips.get(face.cutH) ?? [];
  lengths.push(face.cutW,face.cutW);
  rips.set(face.cutH,lengths);
}
assert.equal([...rips.keys()].reduce((a,b)=>a+b,0)+(rips.size-1)/8,47);
const runs = [...rips.values()].map(cuts => cuts.reduce((a,b)=>a+b,0)+(cuts.length-1)/8);
assert.equal(Math.max(...runs),79.375);

const measuredGroup = {...bothSides,widthMode:"custom",cabinetWidths:[18,20,null]};
const measuredLayout = frontLayout(measuredGroup);
assert.deepEqual(measuredLayout.bays.map(b=>b.caseWidth),[18,20,21.875]);
assert.deepEqual(measuredLayout.bays.map(b=>b.w),[17+29/32,19+15/16,21+25/32]);
assert.equal(measuredLayout.faces[1].cutW,19+13/16);
assert.ok(frontLayout({...measuredGroup,cabinetWidths:[18,20,23]}).error);
assert.ok(frontLayout({...measuredGroup,cabinetWidths:[59,20,null]}).error);
const oddReveal=frontLayout({...measuredGroup,fronts:{...measuredGroup.fronts,gap:3/64}});
assert.equal(oddReveal.bays[1].x-oddReveal.bays[0].x-oddReveal.bays[0].w,3/64);
assert.equal(oddReveal.bays.at(-1).x+oddReveal.bays.at(-1).w+fronts.perimeter,group.w);

// When the gaps alone exhaust a stack, recovery should point to that cabinet's row count.
const crowded = frontLayout({...group,h:1,fronts:{...fronts,door:"left",gap:1,heights:[null,null,null]}});
assert.equal(crowded.field,"rows");
assert.equal(crowded.col,1);
