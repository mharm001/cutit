import {EPS, MM, formatLength, boxTapeIncrement} from "./shop-measure.js";

// Blum US TANDEM 563H/563F, standard frameless installation. Distances are
// referenced to the bottom edge of the wooden side, positive upward.
// https://d2.blum.com/services/BEC003/tdmbmn_ep_dok_bus_$sen-us_$aof_$v14.pdf (563H/563F, 7 mm top clearance)
export const slideLengths = [9,12,15,18,21];
const minimumDepth = [266,328,404,480,557].map(n=>n/MM);
export const fittingTandemLengths = depth => slideLengths.filter((_,i)=>minimumDepth[i]<=depth+EPS);
// Blum US side-thickness tables. Fit is checked on the actual wall, never the
// purchase label or the bottom thickness.
export const tandemWalls = {
  "563H": { min: 15/32, max: 16/MM, deduction: 42/MM },
  "563F": { min: 15/MM, max: 3/4, deduction: 49/MM },
};
export function fitsTandemWall(slide, stock) {
  const limits = tandemWalls[slide];
  return !!limits && stock >= limits.min-EPS && stock <= limits.max+EPS;
}
export const boxDefaults = (stock=45/64,bottomStock=1/2) => ({slide:"563F", length:0, stock, bottomStock,
  joint:"pocket", bottom:"captured", groove:1/4, bottomFit:1/32, increment:16});
export function openingFor(group,col,caseStock,backStock,fullBack,layout) {
  const spec=group.boxPlan;
  const bay=spec?.bays?.[col] ?? {};
  const width=(layout?.bays?.[col]?.caseWidth ?? group.w/group.qty)-2*caseStock;
  const depth=group.d-(fullBack ? backStock : caseStock);
  const floor=bay.floor ?? caseStock;
  const frontWidth=bay.width ?? width;
  return {width:Math.min(frontWidth,bay.rearWidth ?? frontWidth),height:bay.height ?? group.h-floor-caseStock,depth:bay.depth ?? depth,
    floor, calculated:{width,depth,floor:caseStock,height:group.h-floor-caseStock}};
}

export function hardwareFor(spec) {
  const blum=["563F","563H"].includes(spec.slide);
  const side=spec.slide==="side";
  const recess=spec.bottom==="applied" ? -spec.bottomStock : blum ? 13/MM : spec.recess ?? 1/2;
  const under=blum ? 14/MM : spec.under ?? (side ? 1/4 : 9/16);
  const above=blum ? 7/MM : spec.above ?? 1/4;
  const holeOffset=blum ? 23/MM : spec.holeOffset;
  return {under,above,recess,holeOffset,blum,side};
}

export function installedSeat(input,spec) {
  if(input?.elevation==null) return null;
  const hardware=hardwareFor(spec);
  const offset={side:0,bottom:hardware.recess,hole:hardware.holeOffset,runner:spec.runnerOffset}[input.datum ?? "side"];
  if(offset==null) return null;
  return input.elevation-offset;
}

function rowGeometry(faces, groupHeight, opening, spec, bay, hardware) {
  const {under, above, recess, holeOffset} = hardware;
  const applied = spec.bottom==="applied" ? spec.bottomStock : 0;
  const baseLoss = applied ? 0 : recess+spec.bottomStock;
  const rows = [...faces].reverse().map((face,i)=>{
    const input=bay.rows?.[face.row] ?? {};
    const faceBottom=groupHeight-face.y-face.h-opening.floor;
    const faceTop=faceBottom+face.h;
    const measured=input.elevation;
    const datum=input.datum ?? "side";
    if(measured!=null && datum==="hole" && holeOffset==null) throw Error("Enter the mounting-hole offset before using a measured hole height.");
    if(measured!=null && datum==="runner" && spec.runnerOffset==null) throw Error("Enter the signed runner-reference offset before using its measured height.");
    const fixed=installedSeat(input,spec);
    const surveyed=[measured,input.rightHeight,input.rearLeft,input.rearRight].filter(n=>n!=null);
    if(surveyed.length && Math.max(...surveyed)-Math.min(...surveyed)>(spec.tolerance ?? 0)+EPS)
      throw Error(face.id+" slide heights differ. Level the slides or enter the hardware’s verified installation tolerance.");
    if(input.height!=null && input.height<=baseLoss+EPS) throw Error(face.id+" measured side height leaves no usable inside height.");
    const target=i===0 ? under+applied : faceBottom+under+applied;
    const minimum=baseLoss+Math.max(1/64,spec.increment ? 1/spec.increment : 0);
    const minHeight=input.height ?? (spec.increment ? Math.ceil((minimum-EPS)*spec.increment)/spec.increment : minimum);
    return {face,input,faceBottom,faceTop,fixed,target,minHeight};
  });
  // Propagate feasible intervals from both ends before placing a single runner.
  // Each hard anchor constrains all free rows below and above it.
  const minGap=under+above+applied;
  // The fixed profile also needs a full pitch between consecutive slide bottoms.
  const profilePitch=hardware.blum ? spec.bracketHeight ?? 0 : 0;
  const seatPitch=r=>Math.max(r.minHeight+minGap,profilePitch);
  let low=under+applied;
  for(const r of rows){
    low=Math.max(low,r.faceBottom);
    r.low=r.fixed ?? low;
    if(r.low<low-EPS) throw Error(r.face.id+" is too low by "+formatLength(low-r.low)+". Check the installed elevation or box below.");
    low=r.low+seatPitch(r);
  }
  let ceiling=opening.height-above;
  let nextSeat=Infinity;
  for(const r of [...rows].reverse()){
    const high=Math.min(Math.min(ceiling,r.faceTop)-r.minHeight,nextSeat-profilePitch,opening.height+under-profilePitch);
    r.high=r.fixed ?? high;
    if(r.low>high+EPS) throw Error(r.face.id+" needs "+formatLength(r.low-high)+" more vertical space. Check measured heights and elevations.");
    nextSeat=r.high;
    ceiling=r.high-minGap;
  }
  let bottom=under+applied;
  for(const r of rows){
    r.seat=Math.max(bottom,r.low,Math.min(r.target,r.high));
    bottom=r.seat+seatPitch(r);
  }
  return rows.map((r,i)=>{
    const next=rows[i+1];
    const obstruction=next ? next.seat-under-applied : opening.height;
    const cap=Math.min(r.faceTop,obstruction-above)-r.seat;
    const extraMargin=Math.max(0,1-under-above);
    const suggested=Math.max(r.minHeight,Math.min(cap,obstruction-above-extraMargin-r.seat));
    const grid=spec.increment;
    const height=r.input.height ?? (grid ? Math.floor((suggested+EPS)*grid)/grid : suggested);
    if(height<=baseLoss+EPS || height<r.minHeight-EPS || height>cap+EPS) throw Error(r.face.id+" cannot fit a usable box at this height.");
    if(holeOffset!=null && (r.seat+holeOffset< -EPS || r.seat+holeOffset>opening.height+EPS))
      throw Error(r.face.id+" mounting hole falls outside the clear opening. Check the signed offset.");
    return {...r,height,insideHeight:height-baseLoss,above:obstruction-r.seat-height,
      hole:holeOffset==null ? null : r.seat+holeOffset,lap:r.seat-r.faceBottom};
  });
}

export function planBoxes(group,caseStock,backStock,fullBack,col,layout) {
  const spec=group.boxPlan;
  if(!spec || layout?.bays?.[col]?.kind!=="drawers") return null;
  const bay=spec.bays?.[col] ?? {};
  const opening=openingFor(group,col,caseStock,backStock,fullBack,layout);
  const {stock,bottomStock}=spec;
  const tapeIncrement=boxTapeIncrement(group);
  const saw=spec.snapCuts ? tapeIncrement : 0;
  const down=value=>saw ? Math.floor(value*saw+EPS)/saw : value;
  const onGrid=value=>!saw || Math.abs(value*saw-Math.round(value*saw))<EPS;
  const hardware=hardwareFor(spec);
  const {blum,side}=hardware;
  const fits=blum ? fittingTandemLengths(opening.depth) : slideLengths.filter(n=>n+(spec.rearClearance ?? 0)<=opening.depth+EPS);
  const recommended=fits.at(-1);
  const length=(blum ? null : bay.customLength) ?? ((bay.length ?? spec.length) || recommended);
  try {
    if([opening.width,opening.depth,opening.height,stock,bottomStock].some(n=>!Number.isFinite(n)||n<=0)) throw Error("Check the opening and actual plywood thicknesses.");
    if(blum && !fitsTandemWall(spec.slide,stock))
      throw Error("Drawer wall thickness is outside the selected TANDEM profile. Check the actual stock or choose another slide.");
    if(spec.slide==="installed" && bay.pocket!=null && stock>bay.pocket+EPS) throw Error("Drawer stock exceeds the measured space between runner and slide frame.");
    if(blum && spec.bottom!=="captured") throw Error("TANDEM requires a recessed bottom. Select Captured in grooves.");
    if(!length || (blum ? !fits.includes(length) : length+(spec.rearClearance ?? 0)>opening.depth+EPS))
      throw Error("The selected runner needs more clear cabinet depth. Measure to the first obstruction or choose a shorter runner.");
    const inside=blum ? opening.width-tandemWalls[spec.slide].deduction :
      side ? opening.width-2*(spec.sideSpace ?? 0.5)-2*stock : null;
    if(spec.bottom==="captured" && (!(spec.groove>0 && spec.groove<stock) || spec.bottomFit<0 || spec.bottomFit>=2*spec.groove))
      throw Error("Groove depth must fit the wall stock and leave engagement after the fitting allowance.");
    const separateFaces=bay.separateFaces ?? Boolean(group.fronts);
    const rabbet=spec.joint==="rabbet";
    const lip=rabbet && !separateFaces ? bay.lip ?? spec.lip ?? 0 : 0;
    if(rabbet && !(lip>=0 && lip<stock))
      return {error:"The outside lip must be zero or greater and thinner than the drawer wall.",field:"lip",opening,recommended,length,hardware};
    const sideLength=length-2*lip;
    const innerDepth=length-2*stock;
    if(innerDepth<=0 || sideLength<=0) throw Error("Drawer depth is too short for the selected stock or joint.");
    if (!onGrid(sideLength)) throw Error("The selected runner length and lip need a fine side cut. Use exact plywood cuts or change the joint.");
    const faces=layout.faces.filter(f=>f.col===col);
    const schedule=rowGeometry(faces,group.h,opening,saw ? {...spec,increment:saw} : spec,bay,hardware).map(r=>{
      const span=r.input.span ?? bay.span;
      const rearSpan=r.input.rearSpan ?? bay.rearSpan;
      if(spec.slide==="installed" && span!=null && rearSpan!=null && Math.abs(span-rearSpan)>(spec.tolerance ?? 0)+EPS)
        throw Error(r.face.id+" runner spans differ front to back. Check parallelism or enter the hardware’s verified tolerance.");
      const targetInner=spec.slide==="installed" ? span==null ? null : span+(spec.allowance ?? 3/16) : inside;
      if(targetInner==null) throw Error("Measure the outside-to-outside span of the extended runners.");
      if(r.input.checkWidth!=null && Math.abs(r.input.checkWidth-targetInner)>(spec.tolerance ?? 0)+EPS)
        throw Error(r.face.id+" existing inside width "+formatLength(r.input.checkWidth)+" differs from the calculated "+formatLength(targetInner)+". Verify the hardware or calibrate the installed allowance.");
      // Snap the cut end first, then reconstruct the box from that actual board.
      // Side-mounted runners retain at least the requested side clearance.
      // Even a flush interlock reaches both outer corners. The lip only shortens the sides.
      const targetEnd=targetInner+(rabbet ? 2*stock : 0);
      const ends=!saw ? targetEnd : side ? down(targetEnd) : Math.round(targetEnd*saw)/saw;
      const inner=ends-(rabbet ? 2*stock : 0);
      if (saw && blum && Math.abs(inner-targetInner)>EPS) {
        // Blum lists a metric deduction and its inch equivalent for each profile.
        const inchDeduction=spec.slide==="563H" ? 1+21/32 : 1+15/16;
        if (Math.abs(opening.width-inner-inchDeduction)>EPS)
          throw Error(r.face.id+" needs a fine front and back cut to fit the "+spec.slide+" runners. Uncheck “Cut plywood on these marks” to use the exact size.");
      }
      if (!onGrid(r.height)) throw Error(r.face.id+" has a fixed side height between the selected marks. Use exact plywood cuts or change the measured height.");
      if (r.input.checkWidth!=null && Math.abs(r.input.checkWidth-inner)>(spec.tolerance ?? 0)+EPS)
        throw Error(r.face.id+" needs a fine end cut to keep the measured inside width. Use exact plywood cuts.");
      const outer=inner+2*stock;
      if(inner<=0 || outer>opening.width+EPS) throw Error(r.face.id+" assembled box does not fit the measured width.");
      const railMargin=spec.slide!=="installed" || span==null ? null : (opening.width-span)/2;
      const wallSpace=(opening.width-outer)/2;
      if(spec.slide==="installed" && !(span>0 && span<opening.width)) throw Error("Runner span must fall inside the measured opening.");
      const bottomW=spec.bottom==="applied" ? outer : down(inner+2*spec.groove-spec.bottomFit);
      const bottomD=spec.bottom==="applied" ? length : down(innerDepth+2*spec.groove-spec.bottomFit);
      if (spec.bottom==="applied" && (!onGrid(bottomW) || !onGrid(bottomD)))
        throw Error("A flush applied bottom needs a fine cut with this wall stock. Use exact plywood cuts.");
      if (spec.bottom==="captured" && (bottomW<=inner+EPS || bottomD<=innerDepth+EPS))
        throw Error("A bottom on these marks cannot engage both grooves. Use exact plywood cuts or change the groove depth.");
      const parts=[["L",r.height,sideLength,stock],["R",r.height,sideLength,stock],
        ["F",r.height,ends,stock],["B",r.height,ends,stock],["Base",bottomW,bottomD,bottomStock]];
      return {...r,inner,targetInner,outer,length,parts,wallSpace,railMargin,panelUnderside:r.seat+hardware.recess};
    });
    return {opening,recommended,length,hardware,schedule,tapeIncrement,construction:{...spec,separateFaces,lip},rows:schedule.map(r=>r.parts).reverse(),
      count:schedule.length,heights:schedule.map(r=>r.height).reverse(),width:schedule[0].outer};
  } catch(e){return {error:e.message,opening,recommended,length,hardware};}
}

// The fixed member in the cabinet is the spacer datum. For generic slides the
// lowest bracket is the installation reference; all rows use the same profile.
export function bracketPositions(plan) {
  if (!plan?.schedule?.length) return [];
  const {construction,hardware,schedule}=plan;
  const height=construction.bracketHeight;
  const firstSeat=schedule[0].seat;
  const reference=hardware.blum ? hardware.under : firstSeat-(construction.firstBracketLift ?? 0);
  let previous=null;
  return schedule.map(row=>{
    const bottom=Math.abs(row.seat-reference)<EPS ? 0 : row.seat-reference;
    const gap=previous!=null && height>0 ? bottom-previous.bottom-height : null;
    const assumedFloor=!previous && !hardware.blum && construction.firstBracketLift==null;
    const item={face:row.face,bottom,assumedFloor,below:previous?.face.id,spacer:gap==null ? null : Math.abs(gap)<EPS ? 0 : gap};
    previous=item;
    return item;
  });
}
