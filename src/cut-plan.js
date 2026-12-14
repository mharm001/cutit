// Dimensions in each candidate are expressed along and across its strips.
// Turning the cutting diagram turns the stock and every part together.
const EPS = 1e-8;
const tail = (capacity, used, kerf) => Math.max(0, capacity - used - kerf);
export const passes = (count, used, capacity) => count - Number(Math.abs(used - capacity) < EPS);

function finish(sheet, kerf, trim) {
  const { strips, maxW, maxH, usedH, crossFirst } = sheet;
  const run = trim ? Math.max(...strips.map(strip => strip.usedLen)) : maxW;
  const offcuts = [];
  let savedArea = 0;
  function offcut(x, y, w, h, source) {
    if (w <= EPS || h <= EPS) return;
    savedArea += w * h;
    // Like the finished sizes, positions follow the grain from the trimmed corner.
    offcuts.push(crossFirst ? {x:y, y:x, w:h, h:w, source} : {x,y,w,h,source});
  }
  offcut(run+kerf, 0, tail(maxW,run,kerf), maxH, "first trim");
  offcut(0, usedH+kerf, run, tail(maxH,usedH,kerf), "after strips");
  let cuts = (sheet.edgeTrim ? 4 : 0) + Number(trim) + passes(strips.length,usedH,maxH);
  let partArea = 0;
  const panels = [];
  for (const [i,strip] of strips.entries()) {
    cuts += passes(strip.panels.length,strip.usedLen,run);
    offcut(strip.usedLen+kerf,strip.y,tail(run,strip.usedLen,kerf),strip.ripDim,`strip ${i+1} end`);
    for (const p of strip.panels) {
      partArea += p.crossDim * p.ripDim;
      panels.push({ ...p, x:p.stripX, y:strip.y, w:p.crossDim, h:p.ripDim });
    }
  }
  return { ...sheet, panels, cuts, run, offcuts, kerf, partArea, bladeLoss:maxW*maxH-partArea-savedArea };
}

// With a fixed parts list, a given stock area has a fixed fill. Break ties on
// blade loss and the largest single reusable offcut.
function score(sheets) {
  let bought=0, cuts=0, stock=0, loss=0, largest=0;
  for (const s of sheets) {
    bought += Number(!s.isScrap);
    cuts += s.cuts;
    stock += s.rawW*s.rawH;
    loss += s.bladeLoss;
    for (const o of s.offcuts) largest=Math.max(largest,o.w*o.h);
  }
  return [bought,cuts,stock,loss,-largest];
}

function better(a,b) {
  for (let i=0;i<a.length;i++) {
    if (Math.abs(a[i]-b[i])>EPS) return a[i]<b[i];
  }
  return false;
}

function packOrder(parts, stockW, stockH, kerf, scraps, crossFirst, edgeTrim) {
  function stock(w,h,extra) {
    const trim = extra?.squared ? 0 : edgeTrim;
    const usableW = w - 2 * trim;
    const usableH = h - 2 * trim;
    return { rawW:w, rawH:h, edgeTrim:trim, maxW:crossFirst?usableH:usableW, maxH:crossFirst?usableW:usableH,
      crossFirst, usedH:0, strips:[], ...extra };
  }
  const sheets=scraps.map(s=>stock(s.w,s.h,{isScrap:true,scrapId:s.id,squared:s.squared}));
  const byWidth=new Map();
  for (const part of parts) {
    const {ripDim,crossDim}=part;
    const sameWidth=byWidth.get(ripDim) || [];
    let best=null, remaining=Infinity;
    for (const entry of sameWidth) {
      const space=entry.sheet.maxW-entry.strip.usedLen-kerf-crossDim;
      if (space>=-EPS && space<remaining) { best=entry; remaining=space; }
    }
    if (!best) {
      // Prefer the tightest stock that accommodates a new strip, using scraps first.
      let target=null, bestRank=null;
      for (const s of sheets) {
        const y=s.usedH+(s.strips.length?kerf:0);
        if (crossDim>s.maxW+EPS || y+ripDim>s.maxH+EPS) continue;
        const rank=[Number(!s.isScrap),s.maxH-y-ripDim,s.maxW-crossDim];
        if (!bestRank || better(rank,bestRank)) { target=s; bestRank=rank; }
      }
      if (!target) {
        target=stock(stockW,stockH);
        if (crossDim>target.maxW+EPS || ripDim>target.maxH+EPS) return null;
        sheets.push(target);
      }
      const y=target.usedH+(target.strips.length?kerf:0);
      const strip={ripDim,panels:[],usedLen:0,y};
      target.strips.push(strip);
      target.usedH=y+ripDim;
      best={sheet:target,strip};
      sameWidth.push(best);
      byWidth.set(ripDim,sameWidth);
    }
    const {strip}=best;
    const stripX=strip.usedLen+(strip.panels.length?kerf:0);
    strip.panels.push({...part,stripX});
    strip.usedLen=stripX+crossDim;
  }
  return sheets.filter(s=>s.strips.length).map(s=>{
    const plain=finish(s,kerf,false);
    if (s.strips.length<2 || s.strips.some(strip=>strip.usedLen>=s.maxW-EPS)) return plain;
    const trimmed=finish(s,kerf,true);
    return better(score([trimmed]),score([plain])) ? trimmed : plain;
  });
}

export function stripPack(panels, stockW, stockH, kerf, scraps=[], edgeTrim=0) {
  let best=null, bestScore=null;
  if (!Number.isFinite(edgeTrim) || edgeTrim < 0) return null;
  if (panels.some(p=>!(p.ripDim>0 && p.crossDim>0))) return null;
  for (const crossFirst of [false,true]) {
    const parts=crossFirst ? panels.map(p=>({...p,ripDim:p.crossDim,crossDim:p.ripDim})) : [...panels];
    for (const compare of [
      (a,b)=>b.ripDim-a.ripDim || b.crossDim-a.crossDim,
      (a,b)=>b.crossDim-a.crossDim || b.ripDim-a.ripDim,
      (a,b)=>b.ripDim*b.crossDim-a.ripDim*a.crossDim,
    ]) {
      parts.sort(compare);
      // Using a scrap may fragment a job that already fits on one new sheet.
      for (const inventory of scraps.length ? [scraps,[]] : [scraps]) {
        const plan = packOrder(parts,stockW,stockH,kerf,inventory,crossFirst,edgeTrim);
        if (!plan) continue;
        const rank = score(plan);
        if (!bestScore || better(rank,bestScore)) {
          best = plan;
          bestScore = rank;
        }
      }
    }
  }
  return best;
}
