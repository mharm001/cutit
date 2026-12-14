import { useEffect, useState } from "react";

// The annotation belongs to the focused control, never to the saved project.
export function useDrawingGuide() {
  const [control,setControl] = useState(null);
  function select(event) {
    const field = event.target.closest("[data-guide]");
    setControl(field && event.currentTarget.contains(field) ? field : null);
  }
  const events = {
    // A capture-phase render can reset a native checkbox before WebKit fires change.
    onFocusCapture:select, onClick:select, onChangeCapture:select,
    onBlurCapture:event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setControl(null);
    },
    onKeyDownCapture:event => { if (event.key === "Escape") setControl(null); },
  };
  return {control, kind:control?.dataset.guide, events};
}

export function DrawingLocator({control, reference, caption, children}) {
  const [dock,setDock] = useState(null);
  useEffect(() => {
    const target = reference.current;
    if (!control) { setDock(null); return; }
    function place() {
      if (!control.isConnected || !control.getClientRects().length) { setDock(null); return; }
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const height = viewport?.height ?? innerHeight;
      const bounds = target?.getBoundingClientRect();
      const field = control.getBoundingClientRect();
      const visible = bounds ? Math.min(bounds.bottom,top+height) - Math.max(bounds.top,top) : 0;
      if ((bounds && visible >= Math.min(bounds.height*.8,height*.4)) || field.bottom <= top || field.top >= top+height) {
        setDock(null);
      } else {
        setDock(field.top-top > height/2 ? {top:top+8} : {bottom:Math.max(0,innerHeight-top-height)+8});
      }
    }
    place();
    const observer = new ResizeObserver(place);
    if (target) observer.observe(target);
    window.addEventListener("scroll",place,true);
    window.addEventListener("resize",place);
    window.visualViewport?.addEventListener("resize",place);
    window.visualViewport?.addEventListener("scroll",place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll",place,true);
      window.removeEventListener("resize",place);
      window.visualViewport?.removeEventListener("resize",place);
      window.visualViewport?.removeEventListener("scroll",place);
    };
  },[control, reference]);
  if (!control || !dock) return null;
  return <aside aria-hidden="true" className="drawing-locator no-print" style={dock}>{children}<b>{caption}</b></aside>;
}

export function ElevationGuide({group,layout,kind,column,row,mini=false}) {
  const {w,h}=group;
  const fronts=group.fronts ?? {gap:0,perimeter:0};
  const {bays,faces}=layout;
  const pad = mini ? Math.max(w,h)*.025 : 0;
  const line = (key,x1,y1,x2,y2) => <line key={key} {...{x1,y1,x2,y2}} />;
  const rect = (key,x,y,width,height) => <rect key={key} {...{x,y,width,height}} />;
  const bay = bays[column];
  let marks;
  switch (kind) {
    case "gap":
      marks = <>
        {bays.slice(1).map((b,i) => line(i,b.x-fronts.gap/2,fronts.perimeter,b.x-fronts.gap/2,h-fronts.perimeter))}
        {faces.filter(p=>p.row>0).map(p=>line(p.id,p.x,p.y-fronts.gap/2,p.x+p.w,p.y-fronts.gap/2))}
      </>;
      break;
    case "perimeter": {
      const inset=fronts.perimeter/2;
      marks=rect("outer",inset,inset,w-2*inset,h-2*inset);
      break;
    }
    case "band": {
      const inset=layout.band/2;
      marks=faces.map(p=>rect(p.id,p.x+inset,p.y+inset,p.w-2*inset,p.h-2*inset));
      break;
    }
    case "row":
      marks=faces.filter(p=>p.col===column && p.row===row).map(p=>rect(p.id,p.x,p.y,p.w,p.h));
      break;
    case "column": case "rows":
      marks=faces.filter(p=>p.col===column).map(p=>rect(p.id,p.x,p.y,p.w,p.h));
      if (!marks.length && bay) marks=rect("open",bay.x,fronts.perimeter,bay.w,h-2*fronts.perimeter);
      break;
    case "layout":
      marks=bays.map((b,i)=>rect(i,b.x,fronts.perimeter,b.w,h-2*fronts.perimeter));
      break;
    case "width": marks=line("width",0,0,w,0); break;
    case "height": marks=line("height",0,0,0,h); break;
    case "opening": marks=rect("opening",0,0,w,h); break;
    default: return null;
  }
  return <svg className={mini ? "guide-mini" : "elevation-guide"} viewBox={`${-pad} ${-pad} ${w+2*pad} ${h+2*pad}`}
    preserveAspectRatio={mini ? "xMidYMid meet" : "none"} aria-hidden="true">
    {mini && <g className="mini-faces">{rect("opening",0,0,w,h)}{bays.map((b,i)=>rect(i,b.x,fronts.perimeter,b.w,h-2*fronts.perimeter))}{faces.map(p=>rect(p.id,p.x,p.y,p.w,p.h))}</g>}
    <g className="guide-marks" data-highlight={kind}>{marks}</g>
  </svg>;
}
