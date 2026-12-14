// Group equal clearances for the legend. Coordinates mark only seams bounded by a front.
export function frontGaps({w,h}, {bays,faces}) {
  const groups=new Map();
  function add(kind,size,edge,line) {
    const key=kind+"-"+size;
    if (!groups.has(key)) groups.set(key,{key,kind,size,edges:new Set(),lines:[]});
    const group=groups.get(key);
    group.edges.add(edge);
    group.lines.push(line);
  }
  const stacks=bays.map(()=>[]);
  faces.filter(face=>!face.exposed).forEach(face=>stacks[face.col].push(face));
  const bottomSizes=new Set(stacks.filter(stack=>stack.length).map(stack=>{
    const last=stack.at(-1);
    return h-last.y-last.h;
  }));
  stacks.forEach((stack,col)=>{
    if (!stack.length) return;
    const first=stack[0], last=stack.at(-1), right=first.x+first.w, bottom=last.y+last.h;
    add("outer",first.y,"top",[first.x,first.y/2,right,first.y/2]);
    const bottomLabel=bottomSizes.size===1 ? "bottom" : `bottom of cabinet ${col+1}`;
    add("outer",h-bottom,bottomLabel,[first.x,(h+bottom)/2,right,(h+bottom)/2]);
    if (col===0) add("outer",first.x,"left",[first.x/2,first.y,first.x/2,bottom]);
    if (col===bays.length-1) add("outer",w-right,"right",[(right+w)/2,first.y,(right+w)/2,bottom]);
    for (let i=1;i<stack.length;i++) {
      const end=stack[i-1].y+stack[i-1].h, y=(end+stack[i].y)/2;
      add("inner",stack[i].y-end,"between fronts",[first.x,y,right,y]);
    }
    const next=stacks[col+1];
    if (next?.length) {
      const x=(right+next[0].x)/2;
      add("inner",next[0].x-right,"between fronts",[x,first.y,x,Math.min(bottom,next.at(-1).y+next.at(-1).h)]);
    }
  });
  return Array.from(groups.values(),g=>{
    const allEdges=g.edges.size===4 && ["left","right","top","bottom"].every(edge=>g.edges.has(edge));
    const label=allEdges ? "All outer edges" : [...g.edges].join(", ");
    return {...g,label:label[0].toUpperCase()+label.slice(1)};
  }).sort((a,b)=>a.kind.localeCompare(b.kind)||a.size-b.size);
}
