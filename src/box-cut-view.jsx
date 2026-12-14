import {boardFaces,drawerWalls,rectangle} from "./drawer-corner.js";
import {useState} from "react";
import {useShopUnits} from "./shop-input.jsx";

// Oblique projection of the five pieces, using the assembled envelope. End shoulders follow the lip on the cut blanks.
function DrawerDrawing({drawer,spec,selected,format}) {
  const {outer:w,length:d,height:h}=drawer;
  const t=spec.stock;
  const walls=drawerWalls(w,d,spec);
  const floor=drawer.panelUnderside-drawer.seat+spec.bottomStock;
  const lower=Math.min(0,floor-spec.bottomStock);
  // Look farther down into tall boxes so the bottom label can point to visible wood.
  const insideW=w-2*t, insideD=d-2*t;
  const shear=Math.min(.5,insideW/insideD);
  const rise=Math.max(.59,1.8*(h-floor)/insideD);
  const scale=Math.min(280/(w+shear*d),155/(h-lower+rise*d+.12*w));
  const ox=216-(w+shear*d)*scale/2, oy=142+(h+rise*d+lower-.12*w)*scale/2;
  const point=(x,y,z)=>[ox+(x+shear*y)*scale,oy+(.12*x-rise*y-z)*scale];
  function board(name,shape,z=0,height=h) {
    const classes=["board-front","board-side","board-top"];
    return <g data-board={name} data-highlight={selected===name || undefined}>
      {boardFaces(shape,z,height).map((face,i)=>face ?
        <polygon key={i} className={classes[i]} points={face.map(v=>point(...v).join(",")).join(" ")}/> : null)}
    </g>;
  }
  function leader(name,label,size,x,y,z,right,top) {
    const [px,py]=point(x,y,z);
    const tx=right ? 418 : 14, elbow=right ? 334 : 91;
    const lineY=top ? 44 : 236, nameY=top ? 17 : 254;
    return <g className="board-callout" data-highlight={selected===name || undefined}>
      <path d={`M${px} ${py} L${elbow} ${lineY} H${tx}`}/>
      <circle cx={px} cy={py} r="2"/>
      <text x={tx} y={nameY} textAnchor={right ? "end" : "start"}>{label}</text>
      <text className="callout-size" textLength={size.length>23 ? 183 : undefined} lengthAdjust="spacingAndGlyphs" x={tx} y={nameY+18} textAnchor={right ? "end" : "start"}>{size}</text>
    </g>;
  }
  const endSize=format(drawer.parts[2][2])+" × "+format(h);
  const sideSize=format(drawer.parts[0][2])+" × "+format(h);
  const bottomSize=format(drawer.parts[4][1])+" × "+format(drawer.parts[4][2]);
  const front=board("ends",walls.front), right=board("sides",walls.right);
  const baseStart=spec.bottom==="applied" ? 0 : t;
  return <svg className="drawer-assembly" viewBox="0 0 432 286" role="img" aria-label={`Assembled drawer ${drawer.face.id}. Front and back cut ${endSize}. Each side cut ${sideSize}. Bottom cut ${bottomSize}.`}>
    {board("ends",walls.back)}
    {board("sides",walls.left)}
    {board("bottom",rectangle(baseStart,baseStart,w-2*baseStart,d-2*baseStart),floor-spec.bottomStock,spec.bottomStock)}
    {spec.joint==="rabbet" ? right : front}
    {spec.joint==="rabbet" ? front : right}
    {leader("ends","Back",endSize,w*.42,d-t*.5,h,false,true)}
    {leader("ends","Front",endSize,w*.4,0,h*.43,false,false)}
    {leader("sides","Left & right sides",sideSize,w,d*.65,h*.5,true,true)}
    {leader("bottom","Bottom panel",bottomSize,t+.35*insideW,t+.75*insideD,floor,true,false)}
  </svg>;
}

export function BoxCutView({drawer,spec,increment}) {
  const {formatCut}=useShopUnits();
  const format=n=>formatCut(n,increment);
  const size=(part,step)=>formatCut(part.w,step)+" × "+formatCut(part.h,step);
  const [selected,select]=useState("ends");
  const pieces=[
    {key:"ends",label:"Front and back",qty:2,w:drawer.parts[2][2],h:drawer.height,axes:"width × height"},
    {key:"sides",label:"Left and right sides",qty:2,w:drawer.parts[0][2],h:drawer.height,axes:"length × height"},
    {key:"bottom",label:"Bottom panel",qty:1,w:drawer.parts[4][1],h:drawer.parts[4][2],axes:"width × depth"}
  ];
  return <div className="box-build-sheet">
    <figure><DrawerDrawing drawer={drawer} spec={spec} selected={selected} format={format}/>
      <figcaption>Assembled box · {format(drawer.outer)} wide × {format(drawer.length)} deep × {format(drawer.height+(spec.bottom==="applied" ? spec.bottomStock : 0))} high</figcaption>
    </figure>
    <table className="box-ticket"><caption>Cut list for {drawer.face.id}</caption><thead><tr><th>Piece</th><th>Qty</th><th>Cut size</th></tr></thead>
      <tbody>{pieces.map(part=>{
        const cut=size(part,0), tape=size(part,increment || 64);
        return <tr key={part.key} data-selected={part.key===selected || undefined}>
        <th scope="row"><button type="button" aria-pressed={part.key===selected} onClick={()=>select(part.key)}>{part.label}</button></th>
        <td>{part.qty}</td><td><strong>{increment ? tape : cut}</strong>
          {tape!==cut && <small>{increment ? "Calculated cut "+cut : "Tape reference "+tape}</small>}
          <small>{part.axes} · {formatCut(part.key==="bottom" ? spec.bottomStock : spec.stock,0)} stock</small></td>
      </tr>})}</tbody></table>
  </div>;
}
