import test from "node:test";
import assert from "node:assert/strict";
import { stripPack } from "./cut-plan.js";
import { frontLayout, newFronts } from "./front-layout.js";

const part = (crossDim,ripDim,id) => ({crossDim,ripDim,id});
const pack = (p,k=1/8,s=[]) => stripPack(p,96,48,k,s);
function audit(parts,sheets) {
  const placed=[];
  for (const s of sheets) {
    assert.ok(s.run<=s.maxW && s.usedH<=s.maxH);
    let y=0, cuts=Number(s.run<s.maxW), saved=0;
    for (const [i,strip] of s.strips.entries()) {
      if (i) y+=s.kerf;
      assert.equal(strip.y,y);
      y+=strip.ripDim;
      cuts+=Number(y<s.maxH);
      let x=0;
      for (const [j,p] of strip.panels.entries()) {
        if (j) x+=s.kerf;
        assert.equal(p.stripX,x);
        x+=p.crossDim;
        cuts+=Number(x<s.run);
        assert.equal(strip.ripDim,p.ripDim);
        placed.push(part(s.crossFirst?p.ripDim:p.crossDim,s.crossFirst?p.crossDim:p.ripDim,p.id));
      }
      assert.equal(x,strip.usedLen);
      assert.ok(x<=s.run);
    }
    for (const o of s.offcuts) saved+=o.w*o.h;
    assert.equal(cuts,s.cuts);
    assert.equal(y,s.usedH);
    assert.ok(s.bladeLoss>=0);
    assert.equal(s.partArea+s.bladeLoss+saved,s.maxW*s.maxH);
  }
  const byId=(a,b)=>a.id-b.id;
  assert.deepEqual(placed.sort(byId),[...parts].sort(byId));
}

test("two sides of the sketch use a shared cut and fit on one sheet",()=>{
  const layout=frontLayout({w:59.875,h:23.75,qty:3,fronts:{...newFronts(),door:"left",gap:1/16}});
  const parts=[...layout.faces,...layout.faces].map((f,i)=>part(f.cutW,f.cutH,i));
  const sheets=pack(parts);
  assert.equal(sheets.length,1);
  assert.ok(sheets[0].cuts<=16);
  assert.equal(sheets[0].partArea,2755.125);
  audit(parts,sheets);
});

test("factory edges, exact kerf and unlimited parts per strip",()=>{
  assert.equal(pack([part(96,48,0)])[0].cuts,0);
  const parts=Array.from({length:8},(_,i)=>part((96-7/8)/8,48,i));
  const sheets=pack(parts);
  assert.equal(sheets[0].cuts,7);
  audit(parts,sheets);
  assert.equal(pack([part(96+1/64,2,0)]),null);
});

test("uses smaller scraps at the right grain orientation and accounts for last kerfs",()=>{
  const parts=[part(9,3,0),part(9,3,1)];
  const sheets=pack(parts,1/8,[{w:4,h:20,id:1},{w:10,h:7,id:2}]);
  assert.equal(sheets.length,1);
  assert.equal(sheets[0].scrapId,2);
  audit(parts,sheets);
  const tiny=pack([part(95+15/16,48,0)]);
  assert.equal(tiny[0].cuts,1);
  assert.deepEqual(tiny[0].offcuts,[]);
});

test("preserves every part, grain direction, bounds and material area for varied jobs",()=>{
  let seed=49;
  const pick=n=>{seed=(1664525*seed+1013904223)>>>0; return seed%n;};
  for (let job=0;job<160;job++) {
    const parts=Array.from({length:2+pick(36)},(_,i)=>part((pick(128)+1)/2,1+pick(30),i));
    audit(parts,pack(parts,pick(4)/16,[{w:32,h:26,id:1}]));
  }
});

test("a crosscut-first solution can tile one sheet at the theoretical cut minimum",()=>{
  // Two equal-width columns with different seams have no full-width rip line.
  const parts=[part(48,10,0),part(48,38,1),part(48,20,2),part(48,28,3)];
  const [sheet]=pack(parts,0);
  assert.equal(sheet.crossFirst,true);
  assert.equal(sheet.cuts,parts.length-1);
  assert.equal(sheet.partArea,96*48);
  audit(parts,[sheet]);
});
