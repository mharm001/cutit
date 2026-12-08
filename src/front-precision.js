// All allocation is in whole 1/64-inch ticks. An offset gives one piece
// permission to carry the residual while its neighbours stay on the saw grid.
function allocate(targets, step, total, carrier, alongWidth, leftClearance, limit) {
  const offsets = targets.map((_,i) => i === carrier ? total % step : 0);
  const low = offsets.map(offset => offset || step);
  const high = targets.map((v,i) => {
    const cap = Math.max(v,limit);
    return Math.floor((cap-offsets[i])/step)*step+offsets[i];
  });
  const sum = nums => nums.reduce((a,b) => a+b,0);
  let minTail = sum(low), maxTail = sum(high);
  if (total < minTail || total > maxTail || low.some((v,i)=>v>high[i])) return null;

  if (alongWidth) {
    let used = 0, idealEnd = -leftClearance;
    return targets.map((v,i) => {
      minTail -= low[i]; maxTail -= high[i];
      idealEnd += v;
      const closest = offsets[i]+step*Math.round((idealEnd-used-offsets[i])/step);
      const min = Math.max(low[i],total-used-maxTail);
      const max = Math.min(high[i],total-used-minTail);
      const size = Math.min(max,Math.max(min,closest));
      used += size;
      return size;
    });
  }

  // Each one-step adjustment has a convex cost. Take the cheapest marginal
  // change until the stack closes, with bottom rows winning equal costs.
  const sizes = targets.map((v,i) => Math.max(low[i],Math.min(high[i],
    offsets[i]+step*Math.floor((v-offsets[i])/step))));
  let balance = total-sum(sizes);
  while (balance) {
    const delta = Math.sign(balance)*step;
    let pick = -1, cost = Infinity;
    for (let i=sizes.length-1;i>=0;i--) {
      const next = sizes[i]+delta;
      if (next<low[i] || next>high[i]) continue;
      const increase = (next-targets[i])**2 - (sizes[i]-targets[i])**2;
      if (increase<cost) { pick=i; cost=increase; }
    }
    if (pick<0) return null;
    sizes[pick]+=delta;
    balance-=delta;
  }
  return sizes;
}

function fitRun(targets,step,policy,{width=false,left=false,right=false,open=[]}={}) {
  const limit = (width ? 96 : 48)*64;
  let best = null, bestDrift = Infinity, bestLoss = Infinity;
  // An automatic open span can take a residual without requiring a fine cut.
  const candidates = open.length ? open : [-1];
  for (const space of candidates) {
    const indices = targets.map((_,i)=>i).filter(i=>!open.includes(i) || i===space);
    const wanted = indices.map(i=>targets[i]);
    const budget = wanted.reduce((a,b)=>a+b,0);
    const remainder = budget % step;
    const spare = policy==="clearance" && space<0 ? remainder : 0;
    if (spare && width && !left && !right) continue;
    const leftSpare = width && left && !right ? spare : 0;
    const carriers = space>=0 ? [indices.indexOf(space)] :
      remainder && !spare ? wanted.map((_,i)=>i).reverse() : [-1];
    for (const carrier of carriers) {
      const fitted = allocate(wanted,step,budget-spare,carrier,width,leftSpare,limit);
      if (!fitted) continue;
      const sizes = [...targets];
      indices.forEach((i,j)=>{sizes[i]=fitted[j];});
      let drift=leftSpare, maxDrift=0, loss=0;
      sizes.forEach((size,i)=>{
        drift+=size-targets[i];
        if (width && i<sizes.length-1) maxDrift=Math.max(maxDrift,Math.abs(drift));
        loss+=(size-targets[i])**2;
      });
      if (maxDrift<bestDrift || (maxDrift===bestDrift && loss<bestLoss)) {
        bestDrift=maxDrift; bestLoss=loss;
        best={sizes,leftSpare,spare};
      }
    }
  }
  return best;
}

export function resolveFrontPrecision(group,exact,step,policy,measured) {
  const {fronts:f}=group;
  const band=exact.band*128; // two banded edges in ticks
  const bays=exact.bays.map(b=>({...b,rows:[...b.rows]}));
  const extras=[], openChanges=[], conflicts=[];
  let leftSpare=0;
  function issue(start,end,axis,message,residual=0) { conflicts.push({start,end,axis,message,residual}); }
  const locked=i=>Boolean(measured || (!group.widthMode && bays[i].width!=null));
  for (let start=0;start<bays.length;) {
    let end=start+1;
    if (!locked(start)) while (end<bays.length && !locked(end)) end++;
    const run=bays.slice(start,end);
    const open=run.flatMap((b,i)=>b.kind==="open" ? [i] : []);
    if (open.length<run.length) {
      const cuts=run.map(b=>b.w*64-(b.kind==="open"?0:band));
      const fit=fitRun(cuts,step,policy,{width:true,left:start===0,right:end===bays.length,open});
      if (!fit) {
        const residual=cuts.reduce((a,b)=>a+b,0)%step;
        issue(start,end-1,"width",residual && start>0 && end<bays.length ?
          "The width between fixed joints cannot take an outer clearance." :
          "This span cannot fit positive blanks at this increment.", residual/64);
      } else {
        run.forEach((b,i)=>{
          b.w=(fit.sizes[i]+(b.kind==="open"?0:band))/64;
          if (b.kind==="open" && fit.sizes[i]!==cuts[i]) openChanges.push({col:start+i,width:b.w,delta:(fit.sizes[i]-cuts[i])/64});
        });
        if (fit.leftSpare) leftSpare=fit.leftSpare;
        if (fit.spare) extras.push({edge:fit.leftSpare?"left":"right",amount:fit.spare/64});
      }
    }
    start=end;
  }
  let x=f.perimeter+leftSpare/64;
  bays.forEach((b,col)=>{
    b.x=x;
    x+=b.w+f.gap;
    if (b.kind==="open") return;
    const cuts=b.rows.map(h=>h*64-band);
    let fitted;
    if (b.kind==="drawers" && b.distribution==="same") {
      const size=policy==="gaps" ? cuts[0] : Math.floor(cuts[0]/step)*step;
      if (size>0) fitted=cuts.map(()=>size);
    } else {
      fitted=fitRun(cuts,step,policy)?.sizes;
    }
    if (!fitted) { issue(col,col,"height","This stack cannot fit positive blanks at this increment."); return; }
    b.rows=fitted.map(cut=>(cut+band)/64);
    b.extraBottom=(group.h*64-2*f.perimeter*64-(b.rows.length-1)*f.gap*64-
      b.rows.reduce((n,h)=>n+h*64,0))/64;
    if (b.extraBottom) extras.push({edge:"bottom",col,amount:b.extraBottom});
  });
  const ys=bays.map(()=>f.perimeter);
  const faces=exact.faces.map(p=>{
    const b=bays[p.col], h=b.rows[p.row], y=ys[p.col];
    ys[p.col]+=h+f.gap;
    return {...p,x:b.x,y,w:b.w,h,cutW:b.w-exact.band*2,cutH:h-exact.band*2};
  });
  const fine=faces.flatMap(p=>["cutW","cutH"].filter(k=>p[k]*64%step!==0 &&
    !conflicts.some(c=>p.col>=c.start && p.col<=c.end && c.axis===(k==="cutW"?"width":"height")))
    .map(k=>({id:p.id,axis:k==="cutW"?"width":"height",size:p[k]})));
  const result={...exact,bays,faces,precision:{step,policy,extras,fine,openChanges,conflicts}};
  if (conflicts.length) return {error:"This fit cannot be cut at the selected increment. Choose an available fit or use Exact.",preview:result};
  return result;
}
