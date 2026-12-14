import test from "node:test";
import assert from "node:assert/strict";
import {frontLayout,newFronts} from "./front-layout.js";

import {frontGaps} from "./front-gaps.js";

function stack(ticks,increment=16) {
  return {w:20,h:ticks.reduce((a,b)=>a+b,0)/64,qty:1,
    fronts:{...newFronts(),heights:ticks.map(t=>t/64),distribution:"custom",gap:0,perimeter:0,band:"bare",increment}};
}
const sizes=l=>l.faces.map(p=>p.cutH*64);

test("adjacent blanks trade 1/32 inch and fill the same opening",()=>{
  const group=stack([258,254]);
  for (const mode of ["gaps","clearance"]) assert.deepEqual(sizes(frontLayout(group,mode)),[256,256]);
  assert.deepEqual(sizes(frontLayout({...group,fronts:{...group.fronts,increment:0}})),[258,254]);
});

test("both fit policies minimize squared row error against exhaustive positive two-row allocations",()=>{
  for (const inc of [8,16,32,64]) for(let a=1;a<=20;a++) for(let b=1;b<=20;b++) for (const mode of ["gaps","clearance"]) {
    const step=64/inc;
    const budget=mode==="gaps"?a+b:Math.floor((a+b)/step)*step;
    let best=Infinity;
    for(let x=1;x<budget;x++) {
      const y=budget-x,off=Number(x%step!==0)+Number(y%step!==0);
      if(off>Number(mode==="gaps" && budget%step!==0))continue;
      best=Math.min(best,(x-a)**2+(y-b)**2);
    }
    const l=frontLayout(stack([a,b],inc),mode);
    if(!Number.isFinite(best)){assert.ok(l.error);continue;}
    const [x,y]=sizes(l);
    assert.equal((x-a)**2+(y-b)**2,best);
    assert.equal(x+y,budget);
    assert.equal(l.bays[0].extraBottom*64,a+b-budget);
  }
});

test("comparison uses plywood after banding and reports actual outer clearances",()=>{
  const group={w:59.875,h:23.75,qty:3,fronts:{...newFronts(),door:"left",gap:1/16,increment:8,band:"iron"}};
  const a=frontLayout(group,"gaps"),b=frontLayout(group,"clearance");
  assert.ok(a.precision.fine.length);
  assert.deepEqual(a.precision.extras,[]);
  assert.ok(b.faces.every(f=>Number.isInteger(f.cutW*8)&&Number.isInteger(f.cutH*8)));
  assert.equal(b.precision.extras.length,4);
  assert.ok(b.precision.extras.every(e=>e.amount===1/16));
  for(const l of [a,b]) {
    for(const f of l.faces){assert.equal(f.cutW+1/16,f.w);assert.equal(f.cutH+1/16,f.h);}
    for(let i=1;i<3;i++)assert.equal(l.bays[i].x-l.bays[i-1].x-l.bays[i-1].w,1/16);
    for(const bay of l.bays)assert.equal(bay.rows.reduce((s,h)=>s+h,0)+(bay.rows.length-1)/16+bay.extraBottom+2/16,group.h);
  }
});

test("fixed interior boundaries block only the affected all-grid dimensions",()=>{
  const group={w:60,h:24,qty:3,widthMode:"custom",cabinetWidths:[18,20.03125,null],
    fronts:{...newFronts(),increment:8,gap:0,perimeter:0,band:"bare"}};
  const a=frontLayout(group,"gaps"),b=frontLayout(group,"clearance");
  assert.equal(a.bays[1].w,20.03125);
  assert.ok(b.error);
  assert.deepEqual(b.preview.precision.conflicts.map(c=>[c.start,c.end,c.axis]),[[1,1,"width"]]);
  assert.equal(b.preview.bays[0].w,18);
  assert.ok(b.preview.faces.every(f=>Number.isInteger(f.cutH*8)));
  assert.equal(b.preview.bays[2].x,38.03125);
});

test("same sizing keeps identical rows and an open bay can absorb a horizontal residual",()=>{
  const g=stack([66,66,66,66,67],8);g.fronts.distribution="same";
  const a=frontLayout(g,"gaps"),b=frontLayout(g,"clearance");
  assert.deepEqual(sizes(a),Array(5).fill(66)); assert.equal(a.bays[0].extraBottom,1/64);
  assert.deepEqual(sizes(b),Array(5).fill(64)); assert.equal(b.bays[0].extraBottom,11/64);
  g.w=40+1/32;g.qty=2;
  g.fronts.bays=["open","drawers"].map(kind=>({kind,width:null,heights:[null],distribution:"same"}));
  const open=frontLayout(g,"clearance");
  assert.ok(!open.error && open.precision.openChanges.length===1);
  assert.equal(open.bays[1].x+open.bays[1].w,g.w);
});

test("horizontal rounding limits joint drift across six equal cabinets",()=>{
  const g=stack([512],8);g.w=6*(9+1/16);g.qty=6;
  const exact=frontLayout({...g,fronts:{...g.fronts,increment:0}});
  const rounded=frontLayout(g,"gaps");
  rounded.bays.forEach((b,i)=>assert.ok(Math.abs(b.x-exact.bays[i].x)<=1/16));
});

test("gap illustration measures finished edges, including the clearance fit and open bays",()=>{
  const group={w:59.875,h:23.75,qty:3,fronts:{...newFronts(),door:"left",gap:1/16,increment:8,band:"iron"}};
  const gaps=policy=>frontGaps(group,frontLayout(group,policy));
  assert.deepEqual(gaps("gaps").map(r=>[r.label,r.size]),[["Between fronts",1/16],["All outer edges",1/16]]);
  const clearance=gaps("clearance");
  assert.deepEqual(clearance.map(r=>r.size),[1/16,1/16,1/8]);
  assert.deepEqual([...clearance[2].edges].sort(),["bottom","right"]);
  group.fronts.bays=["open","drawers","open"].map(kind=>({kind,width:null,heights:[null],distribution:"same"}));
  assert.deepEqual(gaps("gaps").flatMap(r=>[...r.edges]).sort(),["bottom","top"]);
  const flush=stack([258,254]);
  assert.ok(frontGaps(flush,frontLayout(flush)).every(r=>r.size===0));
});
