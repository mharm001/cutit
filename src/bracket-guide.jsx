import {LengthField,useShopUnits} from "./shop-input.jsx";
import {bracketPositions} from "./box-planner.js";

export function bracketInstruction(item,mark) {
  if (!item) return "";
  if (!item.below) return item.assumedFloor ? "This layout assumes the lowest fixed bracket rests on the cabinet floor. Enter its measured lift if it sits higher."
    : item.bottom===0 ? "Rest the bottom edge of the fixed bracket directly on the inside cabinet floor."
    : `Set the bottom edge of the lowest bracket ${mark(item.bottom)} above the inside cabinet floor.`;
  if (item.spacer==null) return `Set the bracket bottom ${mark(item.bottom)} above the cabinet floor. Enter the fixed bracket height below to get the spacer from ${item.below}.`;
  if (item.spacer<0) return `These two brackets overlap by ${mark(-item.spacer)}. Check the bracket height and drawer positions.`;
  if (item.spacer===0) return `Rest the bottom of this bracket directly on the top of the ${item.below} bracket.`;
  return `Stand a ${mark(item.spacer)} spacer on top of the ${item.below} bracket. Rest the bottom of this bracket on the spacer.`;
}

export function BracketGuide({plan,onChange,selected,onPick}) {
  const {formatCut}=useShopUnits();
  const mark=n=>formatCut(n,plan.tapeIncrement);
  const rows=bracketPositions(plan);
  const spec=plan.construction;
  if (!rows.length) return null;
  const current=rows.find(r=>r.face.row===selected) ?? rows[1] ?? rows[0];
  const floor=current.below==null;
  const gap=floor ? current.bottom : current.spacer;
  const gapLabel=gap==null ? "Enter bracket height" : gap<0 ? "Brackets overlap" : mark(gap);
  const flush=gap!=null && gap<=0;
  return <div className="bracket-guide">
    <p><b>{rows[0].face.id} · Bottom drawer.</b> {bracketInstruction(rows[0],mark)}</p>
    <div className="spacer-method">
        <svg viewBox="0 0 315 140" role="img" aria-label={`${current.face.id} bracket. ${floor ? "Gap above cabinet floor" : "Spacer above "+current.below+" bracket"}: ${gapLabel}.`}>
          <rect x="12" y={flush ? 77 : 20} width="118" height="14" fill="#626d70" stroke="#303e43"/>
          <rect x="12" y="91" width="118" height="14" fill={floor ? "#c5af8d" : "#626d70"} stroke="#303e43"/>
          {!flush && <><rect x="47" y="34" width="29" height="57" fill="#d9b27f" stroke="#77542b"/>
            <path d="M86 34h10m-5 0v57m-5 0h10m0-29h44" fill="none" stroke="#82461d" strokeWidth="2"/></>}
          <g fontSize="12" fill="#293632">
            <text x="146" y={flush ? 85 : 30}>{current.face.id} · bracket bottom</text>
            <text x="146" y={flush ? 30 : 56}>{floor ? "Above cabinet floor" : "Spacer to cut"}</text>
            <text x="146" y={flush ? 51 : 76} fontSize="16" fontWeight="650">{gapLabel}</text>
            <text x="13" y="129" fontSize="11">{current.face.id} bracket bottom · {mark(current.bottom)} above floor</text>
            <text x="146" y="103">{floor ? "Cabinet floor" : current.below+" · bracket top"}</text>
          </g>
        </svg>
        <div>{rows.length>1 && <><p>Stand the spacer on the <b>top edge</b> of the fixed bracket below. Set the <b>bottom edge</b> of the next bracket on it. Repeat on the other side.</p>
          {onChange ? <LengthField label="Fixed bracket height" value={spec.bracketHeight} automatic={null} min={1/256} showDefaultHint={false}
            onChange={v=>onChange("bracketHeight",v)}/> : spec.bracketHeight!=null && <p>Fixed bracket height {formatCut(spec.bracketHeight,0)}.</p>}
          <small>{spec.bracketHeight==null && !onChange ? "Enter the fixed bracket height in Drawer boxes to calculate spacer cuts." : "Measure the stationary metal bracket from its bottom edge to its top edge."}</small></>}
        </div></div>
    {!plan.hardware.blum && onChange && <LengthField label="Lowest bracket above cabinet floor" value={spec.firstBracketLift} automatic={0} onChange={v=>onChange("firstBracketLift",v)}/>}
    <table aria-label="Bracket spacers, bottom drawer first"><thead><tr><th>Install from bottom</th><th>Spacer to cut</th><th>Bracket bottom above floor</th></tr></thead>
      <tbody>{rows.map((r,i)=><tr key={r.face.id} data-selected={selected===r.face.row || undefined}>
        <th scope="row">{onPick ? <button type="button" onClick={()=>onPick(r.face.row)} aria-pressed={selected===r.face.row}>{r.face.id}</button> : r.face.id}
          <small>{i===0 ? "First bracket" : `Above ${r.below}`}</small></th>
        <td>{!r.below ? r.bottom===0 ? "On the floor" : mark(r.bottom) : r.spacer==null ? "Needs bracket height" : r.spacer<0 ? "Brackets overlap" : <>{mark(r.spacer)}
          {!!plan.tapeIncrement && mark(r.spacer).startsWith("≈") && <small className="exact-spacer">Calculated {formatCut(r.spacer,0)}</small>}</>}</td>
        <td>{mark(r.bottom)}{!!plan.tapeIncrement && mark(r.bottom).startsWith("≈") && <small className="exact-spacer">Calculated {formatCut(r.bottom,0)}</small>}</td></tr>)}</tbody></table>
    {rows.some(r=>r.spacer<0) && <p role="alert">The fixed brackets overlap. Check the measured bracket height or change the drawer spacing before cutting spacers.</p>}
  </div>;
}
