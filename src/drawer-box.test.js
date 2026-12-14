import assert from "node:assert/strict";
import { drawerBox } from "./drawer-box.js";
const group = { w: 60, h: 24, d: 24, qty: 3 };
assert.equal(drawerBox(group, 0.75, 0.25, false), null);
group.drawer = { clearance: 0.5, count: 2, depth: 18, height: 4 };
const box = drawerBox(group, 0.75, 0.25, false);
const ownBottom = {...group,drawer:{...group.drawer,bottomStock:31/64,depth:23.75}};
assert.equal(drawerBox(ownBottom,.75,.25,true).rows[0][4][3],31/64);
assert.match(drawerBox(ownBottom,.75,.5,true).error,/clear the cabinet back/);
assert.deepEqual(box.rows[0], [["L",4,18,0.75],["R",4,18,0.75],["F",4,16,0.75],["B",4,16,0.75],["Base",17.5,18,0.25]]);
for (const patch of [{ count: 6 }, { depth: 24 }, { clearance: 12 }]) {
  assert.ok(drawerBox({ ...group, drawer: { ...group.drawer, ...patch } }, 0.75, 0.25, true).error);
}

const fib = drawerBox({ ...group, drawer:{...group.drawer,count:3,distribution:"fibonacci"} },0.75,0.25,false);
assert.deepEqual(fib.heights,[2,4,6]);
assert.deepEqual(fib.rows.map(row => row[0][1]),[2,4,6]);

const golden = drawerBox({ ...group, drawer:{...group.drawer,count:3,distribution:"golden"} },0.75,0.25,false);
assert.deepEqual(golden.heights,[2.3125,3.6875,6]);

const mixed = { ...group, qty:3, fronts:{ gap:1/8, perimeter:1/16, band:"pvc",fitCases:true,bays:[
  {kind:"open",width:null,distribution:"golden",heights:[null]},
  {kind:"door",width:null,distribution:"golden",heights:[null]},
  {kind:"drawers",width:12,distribution:"golden",heights:[null,null,null]}]} };
assert.equal(drawerBox(mixed,0.75,0.25,false,0),null);
assert.equal(drawerBox(mixed,0.75,0.25,false,1),null);
assert.equal(drawerBox(mixed,0.75,0.25,false,2).count,3);
assert.equal(drawerBox(mixed,0.75,0.25,false,2).width,9.625);

const manual = {...group,drawer:{...group.drawer,count:3,height:4,distribution:"custom",targets:[2,3,4]}};
assert.deepEqual(drawerBox(manual,0.75,0.25,false).heights,[3,4,5]);
assert.deepEqual(drawerBox({...manual,drawer:{...manual.drawer,targets:[6,8,10]}},0.75,0.25,false).heights,[2,4,6]);

// The assembled ends and applied bottom must agree with 45/64-inch plywood.
const actual = drawerBox(group,45/64,1/4,false);
assert.equal(actual.rows[0][2][2]+2*(45/64),actual.width);
assert.equal(actual.rows[0][4][1],actual.width);
assert.equal(actual.width+2*group.drawer.clearance, 18 + 19/32);

const unequal={...group,widthMode:"custom",cabinetWidths:[18,20,null]};
assert.deepEqual([0,1,2].map(col=>drawerBox(unequal,.75,.25,false,col).width),[15.5,17.5,19.5]);
