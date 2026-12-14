import test from "node:test";
import assert from "node:assert/strict";
import {boxDefaults,planBoxes} from "./box-planner.js";
import {drawerWalls} from "./drawer-corner.js";
import {facesToCut,frontLayout,newFronts} from "./front-layout.js";
import {MM,parseLength} from "./shop-measure.js";

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);
const group=(plan={},fronts={})=>({w:59.875,h:23.75,d:23.5,qty:3,mult:2,
  fronts:{...newFronts(),door:"left",gap:1/16,...fronts},boxPlan:{...boxDefaults(),...plan}});
const makeBox=(g,col=1)=>planBoxes(g,45/64,.25,false,col,frontLayout(g));
test("locking shoulders share one stepped seam at all four corners and preserve the drawer envelope",()=>{
  const w=17.75,d=18,stock=45/64;
  const area=points=>Math.abs(points.reduce((sum,[x,y],i)=>{
    const [X,Y]=points[(i+1)%points.length];
    return sum+x*Y-y*X;
  },0))/2;
  const butt=drawerWalls(w,d,{stock,joint:"pocket"});
  assert.equal(butt.front.top.length,4);
  for(const lip of [0,1/4,stock-1/64]){
    const walls=drawerWalls(w,d,{stock,joint:"rabbet",lip});
    close(Object.values(walls).reduce((sum,board)=>sum+area(board.top),0),w*d-(w-2*stock)*(d-2*stock));
    for(const side of [walls.left,walls.right]){
      const depths=side.top.map(([,y])=>y);
      close(Math.min(...depths),lip);
      close(Math.max(...depths),d-lip);
      for(const end of [walls.front,walls.back]){
        const joint=side.top.filter(([x,y])=>end.top.some(([X,Y])=>X===x && Y===y));
        assert.ok(joint.length>=8);
        assert.ok(joint.some(([,y],i)=>y<joint[i-1]?.[1]));
        assert.ok(joint.some(([,y],i)=>y>joint[i-1]?.[1]));
      }
    }
  }
});
test("Blum catalog width, bottom recess and mounting line reproduce the reference cross-section",()=>{
  for(const [slide,stock,deduction] of [["563F",18,49],["563H",15,42]]){
    const g=group({slide,stock:stock/MM,bays:{1:{width:500/MM,depth:480/MM}}});
    const plan=makeBox(g);
    const bottom=plan.schedule[0];
    close(bottom.parts[2][2]*MM,500-deduction);
    close(bottom.outer*MM,500-deduction+2*stock);
    close(bottom.hole*MM,37); close(bottom.panelUnderside*MM,27);
    close(plan.hardware.above*MM,7);
    assert.equal(plan.length,18);
    g.boxPlan.bays[1].depth=556.99/MM;
    assert.equal(makeBox(g).length,18);
    g.boxPlan.bays[1].depth=557/MM;
    assert.equal(makeBox(g).length,21);
    g.boxPlan.bays[1].length=18;
    assert.equal(makeBox(g).length,18);
    g.boxPlan.bays[1].depth=265.99/MM; delete g.boxPlan.bays[1].length;
    assert.ok(makeBox(g).error);
  }
});
test("the owner's installed-span method produces the known front and back with different wall stock and lips",()=>{
  const g=group({slide:"installed",stock:5/8,bays:{1:{width:18+9/16,span:16+5/16,length:18,pocket:7/8}}});
  const row=makeBox(g).schedule[0];
  assert.equal(row.parts[2][2],16.5);assert.equal(row.outer,17.75);
  assert.equal(row.hole,null);assert.equal(row.parts[0][2],18);
  g.boxPlan.joint="rabbet";g.boxPlan.lip=.25;
  const faced=makeBox(g);
  assert.equal(faced.construction.lip,0);
  const flush=faced.schedule[0];
  assert.equal(flush.inner,row.inner);
  assert.equal(flush.outer,row.outer);
  assert.equal(flush.parts[0][2],18);
  assert.equal(flush.parts[2][2],17.75);
  assert.deepEqual(flush.parts[4],row.parts[4]);
  g.boxPlan.bays[1].separateFaces=false;
  const joint=makeBox(g).schedule[0];
  assert.equal(joint.parts[2][2],17.75);assert.equal(joint.parts[0][2],17.5);
  assert.deepEqual(row.parts[4],joint.parts[4]);
  g.boxPlan.lip=0;
  assert.deepEqual(makeBox(g).schedule[0].parts,flush.parts);
  g.boxPlan.bays[1].pocket=.5;assert.match(makeBox(g).error,/stock exceeds/);
});
test("an applied bottom and an installed underside mark use opposite sides of the wooden side datum",()=>{
  const g=group({slide:"side",stock:.5,bottom:"applied",bottomStock:1/4,length:18,bays:{1:{width:20,rows:{2:{datum:"bottom",elevation:.5,height:4}}}}});
  const r=makeBox(g).schedule[0];
  assert.equal(r.seat,.75);assert.equal(r.panelUnderside,.5);
  assert.equal(r.parts[2][2],18);assert.equal(r.outer,19);assert.equal(r.insideHeight,4);
  g.boxPlan.holeOffset=-.25; assert.equal(makeBox(g).schedule[0].hole,.5);
});
test("moving installed hardware moves free seams, preserves existing faces and blocks incompatible locks",()=>{
  const g=group({bays:{1:{rows:{1:{elevation:10,height:5}}}}});
  const l=frontLayout(g);const box=makeBox(g);
  assert.equal(box.schedule[1].seat,10);
  assert.equal(box.schedule[1].height,5);
  assert.ok(box.schedule[1].lap>=-1e-8);
  assert.deepEqual(l.bays[1].rows,l.bays[2].rows);
  const bottom=box.schedule[0]; assert.ok(bottom.seat+bottom.height+box.hardware.above<=10-box.hardware.under+1e-8);
  g.fronts.bays=l.bays.map(b=>({...b}));g.fronts.bays[1].fixedHeights={2:15};
  assert.match(frontLayout(g).error,/installed box/);
});
test("a metric seam and measured face survive unit conversion and tape-mark fitting",()=>{
  const g=group();
  g.w=parseLength("1520.3","mm");g.h=parseLength("607.5","mm");g.fronts.bays=frontLayout(g).bays;
  const b=g.fronts.bays[1];
  b.fixedHeights={0:100.3/MM};b.seams={1:300.2/MM};g.fronts.increment=16;
  const l=frontLayout(g,"gaps");
  close(l.bays[1].rows[0]*MM,100.3);
  const last=l.faces.find(f=>f.col===1 && f.row===2);
  close((g.h-last.y+g.fronts.gap/2)*MM,300.2);
  assert.ok(frontLayout(g,"clearance").error);
});
test("free neighbours can trade a fraction across a fixed middle height",()=>{
  const g=group();
  g.fronts.bays=frontLayout(g).bays;
  g.fronts.bays[1].fixedHeights={1:7.25};
  g.fronts.increment=16;
  const layout=frontLayout(g,"clearance");
  assert.equal(layout.error,undefined);
  assert.equal(layout.bays[1].rows[1],7.25);
  for(const f of layout.faces)close(f.cutH*16,Math.round(f.cutH*16));
});
test("a fixed runner can keep its elevation while the spare 1/32 goes to the bottom reveal",()=>{
  const g=group({bays:{1:{rows:{2:{elevation:1,height:7}}}}});
  g.h=23+25/32;
  g.fronts.increment=16;g.fronts.fitPolicy="clearance";
  const layout=frontLayout(g);
  assert.equal(layout.error,undefined);
  close(layout.bays[1].extraBottom,1/32);
  assert.equal(makeBox(g).schedule[0].seat,1);
  assert.equal(makeBox(g).schedule[0].height,7);
  for(const f of layout.faces)close(f.cutH*16,Math.round(f.cutH*16));
});
test("shop entries accept matching unit marks and reject a mismatched unit",()=>{
  assert.equal(parseLength('16 5/16"',"in"),16+5/16);
  assert.equal(parseLength("25.4 mm","mm"),1);
  assert.equal(parseLength("16 5/16”","in"),16+5/16);
  assert.ok(Number.isNaN(parseLength('18″',"mm")));
});
test("a free neighbouring face can take one eighth so an installed box stays covered",()=>{
  const g={...group({bays:{0:{rows:{1:{elevation:7+1/16,height:3}}}}}),w:20,h:24,qty:1,
    fronts:{...newFronts(),increment:8,fitPolicy:"clearance"}};
  const layout=frontLayout(g);
  assert.deepEqual(layout.bays[0].rows,[4.5,11+5/8,7.5]);
  const installed=makeBox(g,0).schedule[1];
  assert.equal(installed.seat,7+1/16);
  assert.ok(installed.lap>=0);
});
test("same-height targets adjusted around a tall installed box still fill the whole stack",()=>{
  const g={...group({bays:{0:{rows:{1:{elevation:7+1/16,height:9}}}}}),w:20,h:24,qty:1,
    fronts:{...newFronts(),distribution:"same",increment:8,fitPolicy:"clearance"}};
  const layout=frontLayout(g);
  assert.equal(layout.error,undefined);
  close(layout.bays[0].extraBottom,0);
  const installed=makeBox(g,0).schedule[1];
  assert.equal(installed.height,9);assert.equal(installed.seat,7+1/16);
  for(const face of layout.faces)close(face.cutH*8,Math.round(face.cutH*8));
});
test("a measured slide that already fits leaves identical faces and their bottom reveal intact",()=>{
  const g={...group({bays:{0:{rows:{2:{elevation:1}}}}}),w:20,h:23.75,qty:1,
    fronts:{...newFronts(),distribution:"same",increment:8,fitPolicy:"clearance"}};
  const layout=frontLayout(g);
  assert.deepEqual(layout.bays[0].rows,[7.75,7.75,7.75]);
  close(layout.bays[0].extraBottom,1/8);
  close(makeBox(g,0).schedule[0].seat,1);
});

test("a surveyed box passes through both the cabinet front and the rear",()=>{
  const g=group({slide:"side",stock:.5,bays:{1:{rearWidth:20}}});
  const bay=g.boxPlan.bays[1];
  close(makeBox(g).schedule[0].outer,makeBox(g).opening.calculated.width-1);
  bay.width=19; bay.rearWidth=18;
  close(makeBox(g).schedule[0].outer,17);
  bay.width=17;
  close(makeBox(g).schedule[0].outer,16);
});
test("a locking lip equal to its wall thickness identifies the measurement to correct",()=>{
  const g=group({joint:"rabbet",stock:45/64,lip:45/64,bays:{1:{separateFaces:false}}});
  const plan=makeBox(g);
  assert.equal(plan.field,"lip");
  assert.match(plan.error,/thinner than the drawer wall/);
  assert.equal(plan.schedule,undefined);
});

test("tape marks leave the manufacturer's fit and packing dimensions intact",()=>{
  const g=group({tapeIncrement:16,bays:{1:{width:18+9/16}}});
  const onTape=makeBox(g);
  const ends=onTape.schedule[0].parts[2];
  close(ends[2],18+9/16-49/MM);
  g.boxPlan.tapeIncrement=8;
  assert.deepEqual(makeBox(g).rows,onTape.rows);
  delete g.boxPlan.tapeIncrement;
  g.fronts.increment=8;
  assert.equal(makeBox(g).tapeIncrement,8);
  g.boxPlan.tapeIncrement=0;
  assert.equal(makeBox(g).tapeIncrement,0);
});

test("sixteenth-inch saw cuts fit a captured bottom inside the rounded box with room in the grooves",()=>{
  const g=group({snapCuts:true,tapeIncrement:16,bays:{1:{width:18+9/16}}});
  const plan=makeBox(g), drawer=plan.schedule[0];
  assert.equal(drawer.inner,16+5/8);
  assert.equal(drawer.parts[4][1],17+1/16);
  for (const row of plan.rows) for (const [,a,b] of row) {
    assert.equal(a*16,Math.round(a*16)); assert.equal(b*16,Math.round(b*16));
  }
  assert.ok(drawer.inner+.5-drawer.parts[4][1]>=1/32);
  assert.ok(drawer.parts[4][1]>drawer.inner);
});

test("a flush rabbet needs an exact end when sixteenth-inch marks would change the slide fit",()=>{
  const g=group({slide:"563F",stock:45/64,joint:"rabbet",snapCuts:true,tapeIncrement:16,bays:{1:{width:22.5,separateFaces:true}}});
  assert.match(makeBox(g).error,/fine front and back cut/);
  g.boxPlan.snapCuts=false;
  const row=makeBox(g).schedule[0];
  close(row.inner,22.5-49/MM);
  close(row.parts[2][2],row.inner+2*45/64);
});

test("a cabinet survey between saw marks preserves the TANDEM inside-width requirement",()=>{
  const g=group({snapCuts:true,tapeIncrement:8,bays:{1:{width:18.6}}});
  assert.match(makeBox(g).error,/fine front and back cut/);
  g.boxPlan.snapCuts=false;
  close(makeBox(g).schedule[0].inner,18.6-49/MM);
});

test("exposed box fronts keep their drawer positions and omit the separate face cuts",()=>{
  const g=group({joint:"rabbet",lip:.25,bays:{1:{separateFaces:false}}});
  for(const increment of [0,16,8]){
    g.fronts.increment=increment;
    const layout=frontLayout(g);
    assert.equal(makeBox(g).count,3);
    assert.equal(facesToCut(layout,"fronts").filter(face=>face.col===1).length,0);
    assert.equal(facesToCut(layout,"drawers").filter(face=>face.col===2).length,3);
    assert.equal(makeBox(g,2).construction.lip,0);
    assert.equal(makeBox(g,1).construction.lip,.25);
  }
});
