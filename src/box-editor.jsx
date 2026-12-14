import {useId, useRef, useState} from "react";
import {LengthField, useShopUnits} from "./shop-input.jsx";
import {BoxCutView} from "./box-cut-view.jsx";
import {rabbetCutNote} from "./drawer-corner.js";
import {boxTapeIncrement,cutTicketLength,inchSteps} from "./shop-measure.js";
import {BracketGuide,bracketInstruction} from "./bracket-guide.jsx";
import {bracketPositions,slideLengths} from "./box-planner.js";

const models = {
  "563F":"Blum TANDEM 563F", "563H":"Blum TANDEM 563H",
  installed:"Undermount · measure installed runners", side:"Side mount"
};
const heightSteps = {0:"Exact fit", ...Object.fromEntries(inchSteps.map(n=>[n,"Round down to 1/"+n+"″"]))};
function Choice({label,shortLabel,value,onChange,items}) {
  return <label className="count">{shortLabel ?? label}<select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
    {Object.entries(items).map(([key,name])=><option key={key} value={key}>{name}</option>)}
  </select></label>;
}

export function MeasuredFaces({onPick,bays,col,row,layout,group,onChange}) {
  const f=group.fronts, bay=bays[col];
  const face=layout?.faces?.find(p=>p.col===col && p.row===row);
  const linked=f.linkMeasuredFaces!==false;
  const matching=bays.filter(b=>b.kind==="drawers" && b.heights.length===bay.heights.length).length;
  const update=(key,value)=>onChange({...f,bays:bays.map((b,i)=>
    i===col || (linked && b.kind==="drawers" && b.heights.length===bay.heights.length)
      ? {...b,[key]:{...b[key],[row]:value}} : b)});
  return <details className="shop-disclosure"><summary>Measured fronts <small>Row {row+1}</small></summary>
    <p>Enter a finished measurement to hold it fixed. The other rows share the remaining space.</p>
    {bay.heights.length>1 && <label className="count">Measured row<select value={row} onChange={e=>onPick(+e.target.value)}>
      {bay.heights.map((_,i)=><option key={i} value={i}>Row {i+1} from top</option>)}</select></label>}
    {matching>1 && <label className="check"><input type="checkbox" checked={linked} onChange={e=>onChange({...f,linkMeasuredFaces:e.target.checked})}/>Apply edits to all {matching} matching stacks</label>}
    <div className="shop-fields">
      <LengthField label="Measured finished height" value={bay.fixedHeights?.[row]} automatic={face?.h ?? null} min={1/256} onChange={v=>update("fixedHeights",v)}/>
      {row<bay.heights.length-1 && <LengthField label="Seam below this face, from case base" value={bay.seams?.[row]} automatic={face ? group.h-face.y-face.h-f.gap/2 : null} onChange={v=>update("seams",v)}/>}
    </div></details>;
}

function StackSection({plan,selected}) {
  const {formatCut}=useShopUnits();
  const format=n=>formatCut(n,plan.tapeIncrement);
  const {schedule,opening}=plan;
  const height=210, y=v=>height-height*v/opening.height;
  return <figure className="stack-section"><svg role="img" aria-label="Cabinet side section showing drawer boxes and mounting-hole heights above the deck" viewBox="0 0 280 242">
    <path d="M24 4V211H204V4" fill="none" stroke="#58645f" strokeWidth="3"/>
    {schedule.map(r=><g key={r.face.id}>
      <rect x="29" width="170" y={y(r.seat+r.height)} height={r.height*height/opening.height} fill={r.face.row===selected ? "#d9b783" : "#ded8c7"} stroke="#56615d"/>
      <path d={`M29 ${y(r.panelUnderside)}H199`} stroke="#736d5e"/>
      <text x="113" y={y(r.seat+r.height/2)+4} textAnchor="middle">{r.face.id}</text>
      {r.hole!=null && <g><path d={`M190 ${y(r.hole)}H212`} stroke="#884c24"/><circle cx="190" cy={y(r.hole)} r="2.5" fill="#884c24"/>
        <text x="216" y={y(r.hole)+3}>{format(r.hole)}</text></g>}
    </g>)}
    <text x="24" y="231">Cabinet deck · {format(0)}</text></svg><figcaption>Side section · mounting-hole centers</figcaption></figure>;
}

export function BoxSchedule({plan,title,onPick,selected,onBracketChange}) {
  const {format,formatCut,units}=useShopUnits();
  if(!plan?.schedule) return null;
  return <section className="box-schedule"><h5>{title}</h5>
    <BracketGuide plan={plan} onChange={onBracketChange} onPick={onPick} selected={selected}/>
    {units==="in" && !!plan.tapeIncrement && <p>≈ marks the nearest 1/{plan.tapeIncrement}″. Check each bracket bottom from the same cabinet floor.</p>}
    {!onPick && plan.construction.snapCuts && plan.schedule.some(r=>Math.abs(r.inner-r.targetInner)>1e-8) &&
      <p>The saw marks change the inside width from the slide target. Test-fit one box before cutting the rest.</p>}
    {!onPick && <p>{models[plan.construction.slide]} · {format(plan.length)} drawer · {plan.construction.joint==="rabbet" ? "Locking rabbet, lip "+format(plan.construction.lip) : "Pocket screws"} · walls {formatCut(plan.construction.stock,0)} · bottom {formatCut(plan.construction.bottomStock,0)}.
      {plan.construction.bottom==="captured" ? " Groove in both sides, front and back · "+formatCut(plan.construction.groove,0)+" deep × "+formatCut(plan.construction.bottomStock,0)+" wide, underside recessed "+format(plan.hardware.recess)+"." : " Applied bottom."}</p>}
    {!onPick && plan.construction.slide==="installed" && <p>Measured runner span with {format(plan.construction.allowance ?? 3/16)} total shop allowance.  Below / above clearances {format(plan.hardware.under)} / {format(plan.hardware.above)}. Verify these settings against the installed hardware.</p>}
    {!onPick && plan.construction.slide==="side" && <p>Side clearance {format(plan.construction.sideSpace ?? 1/2)} per side · below {format(plan.hardware.under)} · above {format(plan.hardware.above)}. Verify against your slide instructions.</p>}
    <details className="shop-disclosure hole-reference" open={!onPick || undefined}><summary>Screw-hole centers &amp; box heights</summary>
    {onPick && <StackSection plan={plan} selected={selected}/>}
    <div className="schedule-scroll"><table><thead><tr><th>Drawer</th><th>Side bottom</th><th>Panel underside</th><th>Mounting hole</th><th>Side height</th></tr></thead>
      <tbody>{plan.schedule.map(r=><tr key={r.face.id} data-selected={selected===r.face.row || undefined}>
        <th>{onPick ? <button type="button" aria-pressed={selected===r.face.row} onClick={()=>onPick(r.face.row)}>{r.face.id}</button> : r.face.id}</th>
        {[r.seat,r.panelUnderside,r.hole,r.height].map((v,i)=><td key={i}>{v==null ? "Unverified" : i===2 ? cutTicketLength(v,units,plan.tapeIncrement) : formatCut(v,plan.tapeIncrement)}</td>)}
      </tr>)}</tbody></table></div>
    <p>{plan.hardware.holeOffset==null ? "Enter the signed mounting-hole offset from the slide instructions to obtain drilling heights." :
      "Mounting hole refers to the selected runner’s cabinet mounting line. Use the hardware template for front setback, rear hooks and locking clips."}</p>
    </details>
  </section>;
}

const openingAxes=[
  {key:"width",label:"Inside width",instruction:"Between the two side walls."},
  {key:"height",label:"Inside height",instruction:"From the cabinet floor to the underside of the top."},
  {key:"depth",label:"Usable depth",instruction:"From the front edge to the first obstruction at the back."}
];
const boxViews=["Box & cuts","Opening","Slides & wood"];

function OpeningSketch({axis,opening,measured}) {
  const {formatCut}=useShopUnits();
  const dims=Object.fromEntries(openingAxes.map(({key})=>[key,measured[key] ?? opening?.calculated?.[key]]));
  const value=key=>dims[key]==null ? "—" : formatCut(dims[key],0);
  return <svg className="opening-sketch" viewBox="-15 -4 292 207" role="img" aria-label={`Inside cabinet: width ${value("width")}, height ${value("height")}, depth ${value("depth")}.`}>
    <path fill="#d5c9b2" d="M29 46L80 14H246L196 46Z"/>
    <path fill="#bcad91" d="M196 46L246 14V119L196 152Z"/>
    <path fill="#e3dac8" fillRule="evenodd" d="M29 46H196V152H29Z M39 55V142H186V55Z"/>
    <path fill="#faf5e8" d="M39 55H186V142H39Z"/>
    <path fill="#e9dfcc" d="M39 142L85 112H186V142Z"/>
    <path fill="none" stroke="#897d67" d="M85 55V112L39 142M85 112H186"/>
    <g strokeLinecap="round" fill="none" strokeWidth="2">
      <path className={axis==="width" ? "selected" : ""} d="M40 92H185 M40 87V97 M185 87V97"/>
      <path className={axis==="height" ? "selected" : ""} d="M60 56V141 M56 56H64 M56 141H64"/>
      <path className={axis==="depth" ? "selected" : ""} d="M122 141L167 112 M119 137L125 145 M164 108L170 116"/>
    </g>
    <g textAnchor="middle">
      <text x="116" y="86" className={axis==="width" ? "selected" : ""}>Width {value("width")}</text>
      <text transform="translate(17 104) rotate(-90)" className={axis==="height" ? "selected" : ""}>Height {value("height")}</text>
      <path d="M152 126l30 36h32" fill="none" stroke="#655c4d"/>
      <text x="177" y="180" className={axis==="depth" ? "selected" : ""}>Depth {value("depth")}</text>
    </g>
  </svg>;
}

export function BoxEditor({group,col,row,plan,onPlan,onPick,count}) {
  const spec=group.boxPlan, bay=spec.bays?.[col] ?? {}, input=bay.rows?.[row] ?? {};
  const {units,format,formatCut}=useShopUnits();
  const increment=boxTapeIncrement(group);
  const setupIncrement=group.fronts?.increment ?? spec.increment ?? 0;
  const set=(key,value)=>onPlan({...spec,[key]:value});
  const setBay=(key,value)=>onPlan({...spec,bays:{...spec.bays,[col]:{...bay,[key]:value}}});
  const setRow=(key,value)=>setBay("rows",{...bay.rows,[row]:{...input,[key]:value}});
  const separateFaces=bay.separateFaces ?? Boolean(group.fronts);
  const span=input.span ?? bay.span;
  const active=plan?.schedule?.find(r=>r.face.row===row);
  const hardware=plan?.hardware;
  const blum=["563F","563H"].includes(spec.slide);
  const installed=spec.slide==="installed";
  const lipHint=useId();
  const jointError=plan?.field==="lip" ? plan.error : null;
  const [view,setView]=useState("Box & cuts");
  const [axis,setAxis]=useState("width");
  const heading=useRef(null);
  function go(next) {
    setView(next);
    requestAnimationFrame(()=>{
      heading.current?.focus();
      if (next==="Opening" && window.matchMedia("(max-width:800px)").matches)
        heading.current?.scrollIntoView({block:"start"});
    });
  }
  function field(key,label,defaultValue,min=0) {
    return <LengthField label={label} stock={["stock","bottomStock","groove"].includes(key)} value={spec[key] ?? defaultValue} min={min} onChange={v=>set(key,v)}/>;
  }
  return <section className="box-editor" id={'boxes-'+group.id} aria-label={'Drawer boxes for cabinet '+(col+1)}>
    <header className="box-title"><div><p>Cabinet {col+1} · {count} {count===1 ? "drawer" : "drawers"}</p><h4 tabIndex={-1} ref={view==="Box & cuts" ? heading : undefined}>Drawer boxes</h4></div>
      {view==="Box & cuts" && <label className="box-result-picker">Drawer
      <select aria-label="Select drawer box" value={row} onChange={e=>onPick(+e.target.value)}>{Array.from({length:count},(_,i)=>{
        const face=plan?.schedule?.find(r=>r.face.row===i)?.face.id;
        const position=i===0 ? "top" : i===count-1 ? "bottom" : "from top";
        return <option key={i} value={i}>Drawer {i+1} {position==="from top" ? "from top" : "("+position+")"}{face ? " · "+face : ""}</option>;
      })}</select></label>}</header>
    <nav className="box-steps" aria-label="Drawer box views">{boxViews.map(name=>
      <button type="button" key={name} aria-current={view===name ? "page" : undefined} onClick={()=>go(name)}>
        {name}</button>)}</nav>
    {view!=="Box & cuts" && <h5 className="box-step-title" tabIndex={-1} ref={heading}>{view==="Opening" ? "Measure inside the cabinet" : "Choose your slides and plywood"}</h5>}
    {view==="Opening" && <>
      <p className="step-intro">These sizes come from your cabinet dimensions. Change any that differ on your tape. Clear a correction to use the calculated size again.</p>
      <div className="opening-station"><OpeningSketch axis={axis} opening={plan?.opening} measured={bay}/>
        <div className="opening-inputs">{openingAxes.map(({key,label,instruction})=>
          <div key={key} className="opening-line" onFocus={()=>setAxis(key)}>
            <LengthField label={label} value={bay[key]} automatic={plan?.opening?.calculated[key] ?? null}
              describedBy={lipHint+"-"+key} min={1/256} showDefaultHint={false} onChange={v=>setBay(key,v)}/>
            <small id={lipHint+"-"+key}>{instruction}</small>
          </div>)}</div></div>
      {bay.rearWidth!=null && bay.rearWidth<(bay.width ?? plan?.opening?.calculated.width) &&
        <p className="rear-fit">Box width uses the narrower rear opening of {format(bay.rearWidth)}.</p>}
      <details className="opening-survey"><summary>Deck height &amp; rear width
        {(bay.floor!=null || bay.rearWidth!=null) && <small>{[
          bay.floor!=null && "Deck "+format(bay.floor),bay.rearWidth!=null && "Rear "+format(bay.rearWidth)
        ].filter(Boolean).join(" · ")}</small>}</summary><div className="shop-fields">
        <LengthField label="Deck above exterior base" value={bay.floor} automatic={plan?.opening?.calculated.floor ?? null} onChange={v=>setBay("floor",v)}/>
        <LengthField label="Rear opening width" value={bay.rearWidth} automatic={null} min={1/256} onChange={v=>setBay("rearWidth",v)}/>
      </div></details>
      {plan?.error && <p role="status">{plan.error}</p>}
      <button className="box-next" type="button" onClick={()=>go("Slides & wood")}>Choose slides &amp; wood →</button>
    </>}
    {view==="Slides & wood" && <>
    <div className="box-construction"><Choice label="Slide system" value={spec.slide} items={models} onChange={v=>set("slide",v)}/>
      <Choice label="Runner length in this cabinet" shortLabel="Runner length" value={bay.length ?? spec.length ?? 0} items={{0:plan?.recommended ? "Auto · "+format(plan.recommended) : "Auto",...Object.fromEntries(slideLengths.map(n=>[n,format(n)]))}}
        onChange={v=>setBay("length",+v)}/>
      <Choice label="Drawer fronts" value={separateFaces ? "separate" : "exposed"} items={{separate:"Separate faces",exposed:"Exposed box fronts"}} onChange={v=>setBay("separateFaces",v==="separate")}/>
      <Choice label="Box joint" value={spec.joint} items={{pocket:"Pocket screws · butt joint",rabbet:"Locking rabbet · lipped ends"}} onChange={v=>set("joint",v)}/>
    </div>
    {installed && <div className="runner-span">
      <LengthField label="Outside span of extended runners" value={bay.span} automatic={null} onChange={v=>setBay("span",v)}/>
      <p>Pull both runners forward. Measure from the outside edge of the left runner to the outside edge of the right. The planner adds {format(spec.allowance ?? 3/16)} to get the inside drawer width.</p>
    </div>}
    <p className="box-scope">Slide system and joint apply to this group. Runner length applies to this cabinet.{!blum && " Verify clearances for your slide."}</p>
    {spec.joint==="rabbet" && <div className="joint-measure">
      <LengthField key={String(separateFaces)} disabled={separateFaces} label="Outside lip on each end" value={separateFaces ? 0 : (bay.lip ?? spec.lip)} automatic={0} showDefaultHint={false} describedBy={lipHint} fieldError={!!jointError} onChange={v=>setBay("lip",v ?? 0)}/>
      <p key={jointError ? "error" : "hint"} id={lipHint} role={jointError ? "alert" : undefined}>{separateFaces ? "With separate drawer faces the ends meet flush at a 0″ lip." : jointError ?? "The lip is the wood left on the outside of the front or back that covers the end of a side. At zero the sides run full length. Measure from the outside face to where the side stops."}</p>
    </div>}
    <div className="box-wood">{field("stock","Drawer wall thickness",spec.stock,1/256)}{field("bottomStock","Bottom plywood thickness",spec.bottomStock,1/256)}</div>
    <details className="shop-disclosure box-stock"><summary>Bottom construction &amp; slide clearances</summary>
      <div className="shop-fields">
        <Choice label="Calculated side heights" value={spec.increment} items={heightSteps} onChange={v=>set("increment",+v)}/>
        <Choice label="Bottom construction" value={spec.bottom} onChange={v=>set("bottom",v)} items={{captured:"Captured in grooves",applied:"Applied underneath"}}/>
        {spec.bottom==="captured" && <>{field("groove","Groove depth into each wall",1/4)}{field("bottomFit","Total bottom fitting allowance",1/32)}</>}
      </div>
      <details className="hardware-calibration"><summary>Slide clearances &amp; calibration</summary>
        <p>{blum ? "Confirm the model stamped on the runner. Auto uses the longest runner that clears the back." : "Check the default clearances against your slide instructions."} Stock settings apply to this group.</p>
        <div className="shop-fields">
          {spec.slide==="side" && field("sideSpace","Slide clearance per side",1/2)}
          {!blum && <>{field("rearClearance","Required rear clearance",0)}{field("under","Clearance below box",installed ? 9/16 : 1/4)}{field("above","Clearance above box",1/4)}
            {spec.bottom==="captured" && field("recess","Bottom panel recess",1/2)}
            <LengthField label="Mounting-hole offset above side bottom" value={spec.holeOffset} automatic={null} min={-48} onChange={v=>set("holeOffset",v)}/></>}
          {field("tolerance","Verified hardware alignment tolerance",0)}
          <LengthField label="Runner reference above side bottom" min={-48} automatic={null} value={spec.runnerOffset} onChange={v=>set("runnerOffset",v)}/>
          {installed && field("allowance","Total allowance added to runner span",3/16,-2)}
        </div>
        {blum && <p>Bottom panel recess {format(hardware?.recess)}. Allow {format(hardware?.under)} below the side and {format(hardware?.above)} above the box. <a href="https://www.blum.com/us/en/products/runnersystems/tandem/downloads-videos/" target="_blank" rel="noreferrer">Blum installation drawings</a></p>}
        {spec.slide==="side" && <p>Side mount uses the clear opening minus two slide clearances for the outside box width.</p>}
      </details>
    </details>
    {!blum && <div className="shop-fields">
      <LengthField label="Hardware-specific drawer length" value={bay.customLength} automatic={plan?.length ?? null} onChange={v=>setBay("customLength",v)}/>
      {installed && <LengthField label="Available side-stock pocket" value={bay.pocket} automatic={null} onChange={v=>setBay("pocket",v)}/>}
    </div>}

    {plan?.error && !jointError && <p role="alert">{plan.error}</p>}
    <button className="box-next" type="button" onClick={()=>go("Box & cuts")}>See cuts &amp; mounting heights →</button>
    </>}
    {view==="Box & cuts" && <>
    {active && <BoxCutView drawer={active} spec={plan.construction} increment={increment}/>}
    {(units==="in" || spec.snapCuts) && <div className="box-tape"><label>{units==="in" ? "Tape marks" : "Saw marks (inches)"} <select value={spec.tapeIncrement ?? "setup"} onChange={e=>{
      const tapeIncrement=e.target.value==="setup" ? null : +e.target.value;
      onPlan({...spec,tapeIncrement,snapCuts:!!(tapeIncrement ?? setupIncrement) && spec.snapCuts});
    }}>
      <option value="setup">Use setup · {setupIncrement ? "1/"+setupIncrement+"″" : "Exact"}</option>
      {inchSteps.map(n=><option key={n} value={n}>Nearest 1/{n}″</option>)}<option value="0">Exact</option></select></label>
      {!!increment && <label className="check"><input type="checkbox" checked={!!spec.snapCuts} onChange={e=>onPlan({...spec,snapCuts:e.target.checked,tapeIncrement:e.target.checked ? increment : spec.tapeIncrement})}/>Cut plywood on these marks</label>}
      {!!increment && <small>{spec.snapCuts ? "Bottom panels round down to keep the groove clearance." : "≈ is a tape reference. Use the exact cut size for the specified fit."}</small>}</div>}
    {!active && <div className="cuts-blocked"><p role="alert">{plan?.error ?? "Check the drawer face layout to calculate these cuts."}</p>
      <button type="button" onClick={()=>go("Opening")}>Check opening</button>
      <button type="button" onClick={()=>go("Slides & wood")}>Review slides &amp; wood</button></div>}
    {active && <>
      {spec.snapCuts && Math.abs(active.targetInner-active.inner)>1e-8 && <p className="shop-note">
        The rounded box is {formatCut(Math.abs(active.inner-active.targetInner),0)} {active.inner<active.targetInner ? "narrower" : "wider"} inside than the slide target. Test the fit before cutting the other boxes.</p>}
      <p className="box-build-note">{spec.joint==="rabbet" ? rabbetCutNote(plan.construction) :
        "Fit the box front and back between the two sides."} {spec.bottom==="applied" ? "Fasten the bottom underneath." : "Slide the bottom panel into the grooves."} {separateFaces ? "Attach the separate face to the outside of the box front." : "The box front is the visible drawer front."}</p>
      <div className="mount-line"><h5>Where to mount this slide</h5>
        <p>{bracketInstruction(bracketPositions(plan).find(r=>r.face.row===row),v=>formatCut(v,increment))}</p></div>
      {plan?.schedule && <details className="shop-disclosure bracket-install" id={`brackets-${group.id}`} open={location.hash===`#brackets-${group.id}` || undefined}><summary>Bracket spacers &amp; mounting heights</summary>
      <BoxSchedule plan={plan} title="Install the brackets from the bottom up" selected={row} onPick={onPick} onBracketChange={set}/></details>}
      <details className="shop-disclosure"><summary>Assembled drawer measurements</summary>
        <p>Inside width {format(active.inner)} · Outside width {format(active.outer)} · Usable height {format(active.insideHeight)} · Clearance to each wall {format(active.wallSpace)}.
        {active.railMargin!=null && ' Outer runner edge to wall '+format(active.railMargin)+' per side.'}</p>
      </details>

    </>}
    {active?.input.checkWidth!=null && <p role="status">Existing box inside width {format(active.input.checkWidth)} · calculated {format(active.inner)} · difference {format(Math.abs(active.inner-active.input.checkWidth))}. Confirm the slide profile or installed allowance before cutting.</p>}
    <details className="shop-disclosure"><summary>Measurements for this drawer</summary>
      <div className="shop-fields">
        <LengthField label="Measured box side height" value={input.height} automatic={active?.height ?? null} onChange={v=>setRow("height",v)}/>
        <Choice label="Installed slide reference" value={input.datum ?? "side"} items={{side:"Bottom edge of wooden side",bottom:"Underside of bottom panel",hole:"Cabinet mounting hole",runner:"Measured edge of moving runner"}}
          onChange={v=>setBay("rows",{...bay.rows,[row]:{...input,datum:v,elevation:null,rightHeight:null,rearLeft:null,rearRight:null}})}/>
        <LengthField label="Installed height above deck" value={input.elevation} automatic={active ? (input.datum==="runner" ? (spec.runnerOffset==null ? null : active.seat+spec.runnerOffset) : input.datum==="hole" ? active.hole : input.datum==="bottom" ? active.panelUnderside : active.seat) : null}
          onChange={v=>setRow("elevation",v)}/>
        {installed && <LengthField label="Runner span for this drawer" value={input.span} automatic={bay.span ?? null} onChange={v=>setRow("span",v)}/>}
      </div>
      <details className="shop-disclosure"><summary>Check level & parallelism</summary>
        <p>Use the same reference at all four corners. The installed height above deck is the front-left measurement.</p>
        <div className="shop-fields">{[["rightHeight","Front right"],["rearLeft","Rear left"],["rearRight","Rear right"]].map(([key,label])=>
          <LengthField key={key} label={label+" height above deck"} value={input[key]} automatic={null} onChange={v=>setRow(key,v)}/>)}
          {installed && <LengthField label="Rear outside runner span" value={input.rearSpan} automatic={null} onChange={v=>setRow("rearSpan",v)}/>}
          <LengthField label="Known inside width of existing box" value={input.checkWidth} automatic={null} onChange={v=>setRow("checkWidth",v)}/>
        </div>
        {installed && input.checkWidth!=null && span!=null && <button type="button" onClick={()=>set("allowance",input.checkWidth-span)}>Use measured allowance for group · {format(input.checkWidth-span)}</button>}
      </details></details>

    </>}
  </section>;
}
