import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FloorSlice } from "../scene/collider";
import type { VenueConfig } from "../venue/types";
import { CATEGORIES, type Poi } from "../poi/types";
import { selectPoi } from "../nav/runtime";
import { createSearch } from "../poi/search";
import { PoiSilhouette } from "./PoiSilhouette";
import { useApp } from "../store";
import "./minimap.css";

const homeOutline = "M .37 -6.08 H 4.08 V -3.27 H 1.42 L 1.27 -.07 H 3.64 L 3.58 3.16 L -3.02 3.04 V 1.87 H -1.66 V -1.82 L .29 -1.73 V -3.27 H .37 Z";
const homeLabels: [string, number, number][] = [
  ["Bedroom", 2.18, -4.75], ["Dining", -.67, -.66], ["Living room", .8, 1.52],
];
const homeMarginLabels: [string, number, number][] = [
  ["Bedroom", -1.25, -4.85], ["Dining", -2.85, -.83], ["Living room", 2.94, -.69],
];

function Furniture() {
  return <g strokeWidth=".027" strokeLinejoin="round">
    <g fill="#d1c5b3" stroke="#b4a897">
      <path d="M 1.14 .05 H 3.5 V 2.29 H 2.7 V .85 H 1.14 Z"/>
      <rect x="1.36" y="1.48" width=".78" height=".76" rx=".09"/>
      <rect x="1.07" y="2.86" width="2.15" height=".22" rx=".04"/>
    </g>
    <g fill="#d0dcca" stroke="#adbfaa">
      <rect x="-.97" y="-1.35" width=".68" height="1.06" rx=".09"/>
      {[-1.14,-.27].map(x => [-1.22,-.72].map(y => <rect key={x+":"+y} x={x} y={y} width=".15" height=".32" rx=".05"/>))}
    </g>
    <g stroke="#b3bcca" fill="#d4dde7">
      <rect x="2.48" y="-5.48" width="1.42" height="1.86" rx=".08"/>
      <path d="M 2.49 -5.03 H 3.89"/>
      <rect x="2.62" y="-5.39" width=".48" height=".23" rx=".06"/>
      <rect x="3.23" y="-5.39" width=".48" height=".23" rx=".06"/>
      <rect x="1.15" y="-6" width="2.58" height=".31" rx=".04"/>
    </g>
  </g>;
}

const Plan = memo(function Plan({ slice, home, pois }: {slice: FloorSlice; home: boolean; pois: Poi[]}) {
  const paths = useMemo(() => home ? null : [slice.low, slice.walls].map(lines =>
    lines.map(([x,z,endX,endZ]) => `M${x.toFixed(2)},${z.toFixed(2)}L${endX.toFixed(2)},${endZ.toFixed(2)}`).join(" ")), [home, slice]);
  if (!home) return <g>
    {pois.filter(p => p.zone).map(p => <polygon key={p.id} points={p.zone!.map(pair=>pair.join(",")).join(" ")} fill="#ebeee1"/>)}
    {paths?.map((d,index) => <path key={index} d={d} fill="none" stroke={index ? "#7a8780" : "#c6ccc0"} strokeWidth={index ? 1.55 : .85} vectorEffect="non-scaling-stroke"/>)}
  </g>;
  return <g>
    <path d={homeOutline} fill="#cbd1c5" transform="translate(.06 .09)"/>
    <path d={homeOutline} fill="#f8f2e5" stroke="#778277" strokeWidth=".09" strokeLinejoin="round"/>
    <path d="M .42 -6.03 H 4.03 V -3.32 H .42 Z" fill="#e9eff4"/>
    <path d="M -1.61 -1.77 L .3 -1.68 L 1.22 -.04 H -1.61 Z" fill="#e9efdf"/>
    <path d="M .37 -3.27 H .49 M 1.22 -3.27 H 4.08" stroke="#778277" strokeWidth=".09"/>
    <path d="M .49 -3.27 V -3.99 A .72 .72 0 0 1 1.21 -3.27" fill="none" stroke="#a8b2a9" strokeWidth=".034"/>
    <Furniture/>
  </g>;
});

function Visitor({ size }: {size: number}) {
  const pose = useApp(s => s.pose);
  return <g transform={`translate(${pose.x} ${pose.z}) scale(${size}) rotate(${-pose.yaw*180/Math.PI})`}>
    <path d="M0 0 -10 -15 Q0 -21 10 -15 Z" fill="#287de3" opacity=".23"/>
    <circle r="6" fill="#287de3" opacity=".18"/>
    <circle r="3.6" fill="#2776d4" stroke="white" strokeWidth="1.5"/>
  </g>;
}

type MapProps = {slice: FloorSlice; venue: VenueConfig; pois: Poi[]; expanded?: boolean; chosen?: string | null; onPick?: (id:string)=>void};
function MapDrawing({slice,venue,pois,expanded=false,chosen,onPick}: MapProps) {
  const home = venue.id === "friend-living-room";
  const box = slice.bounds;
  const [minX,maxX,minZ,maxZ] = useMemo(() => pois.reduce(([left,right,top,bottom], {position:[x,,z]}) =>
    [Math.min(left,x), Math.max(right,x), Math.min(top,z), Math.max(bottom,z)],
    home ? [-3.02,4.08,-6.08,3.16] : [box.min.x,box.max.x,box.min.z,box.max.z]), [box,home,pois]);
  const span=Math.max(maxX-minX,maxZ-minZ,.1), pad=span*(expanded ? .09 : .105);
  const scale=span/(expanded ? 320 : 154);
  const nav=useApp(s=>s.nav);
  const selectedPoiId=useApp(s=>s.selectedPoiId);
  const active=chosen ?? nav?.poiId ?? selectedPoiId;
  const activePlace=pois.find(p=>p.id===active);
  const labels: [string,number,number][] = home ? (expanded ? homeLabels : homeMarginLabels) : pois.filter(p=>p.category==="room").slice(0,expanded?8:3).map(p=>[p.name,p.position[0],p.position[2]]);
  const marks = useMemo(() => {
    const placed: {poi: Poi; x: number; z: number}[] = [];
    const spacing = scale * (expanded ? 14 : 10.5);
    for (const poi of pois) {
      const [originX,,originZ] = poi.position;
      let x = originX, z = originZ;
      for (let ring = 1; placed.some(mark => Math.hypot(mark.x-x, mark.z-z)<spacing); ring++) {
        const angles = Array.from({length:8}, (_,i)=>i*Math.PI/4);
        const free = angles.map(angle=>[originX+spacing*ring*Math.cos(angle),originZ+spacing*ring*Math.sin(angle)])
          .find(([cx,cz])=>placed.every(mark=>Math.hypot(mark.x-cx,mark.z-cz)>=spacing*.99));
        if (free) { [x,z]=free; break; }
      }
      placed.push({poi,x,z});
    }
    return placed;
  }, [pois,scale,expanded]);
  const grid=useId().replace(/:/g,"");
  return <svg viewBox={`${minX-pad} ${minZ-pad} ${maxX-minX+2*pad} ${maxZ-minZ+2*pad}`} className="floor-drawing" aria-label={venue.name+" floor plan"} role="img">
    <defs><pattern id={grid} width={span/19} height={span/19} patternUnits="userSpaceOnUse"><circle r={span/500} fill="#b8c3b6"/></pattern></defs>
    <rect x={minX-span*3} y={minZ-span*3} width={span*7} height={span*7} fill={`url(#${grid})`}/>
    <Plan slice={slice} home={home} pois={pois}/>
    {nav && nav.route.length>1 && <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {["white","#2776d4"].map((color,index)=><polyline key={color} points={nav.route.map(p=>p.x+","+p.z).join(" ")} stroke={color} strokeWidth={(index?3:5)*scale}/>)}
    </g>}
    <g textAnchor="middle" dominantBaseline="middle" fill="#404f47" stroke="#fffdf5" strokeWidth={2.6*scale} paintOrder="stroke" strokeLinejoin="round" fontSize={10.5*scale} fontWeight="650" pointerEvents="none">
      {labels.map(([name,x,z])=><text key={name} x={x} y={z+(home ? (expanded ? .25 : 0) : -8*scale)}>{name}</text>)}
      {expanded && home && <text transform="translate(.81 -2.27) rotate(-87)" fontSize={8.5*scale}>Passage</text>}
    </g>
    {marks.map(({poi,x,z})=><g key={poi.id} data-map-poi={poi.id} onClick={onPick ? ()=>onPick(poi.id) : undefined} style={{cursor:onPick?"pointer":undefined}}>
      <title>{poi.name}</title>
      {(x!==poi.position[0] || z!==poi.position[2]) && <line x1={poi.position[0]} y1={poi.position[2]} x2={x} y2={z} stroke="#8b968b" strokeWidth={scale}/>}
      <g transform={`translate(${x} ${z}) scale(${scale*(expanded ? .86 : .64)})`}>
        {poi.id===active && <circle r="11" fill="#e5f1ff" stroke="#256bb6" strokeWidth="1.5"/>}
        <PoiSilhouette poi={poi}/>
        {expanded && <circle r="9" fill="transparent"/>}
      </g>
    </g>)}
    <Visitor size={scale}/>
    {expanded && activePlace && <g pointerEvents="none" transform={`translate(${activePlace.position[0]} ${activePlace.position[2]}) scale(${scale})`}>
      <text y="-10" textAnchor="middle" fill="#164d86" stroke="white" strokeWidth="3" paintOrder="stroke" fontSize="10" fontWeight="700">{activePlace.name}</text>
    </g>}
  </svg>;
}

function North(){return <span className="floor-north" aria-label="North"><span aria-hidden="true">▴</span>N</span>}

export function Minimap({slice,venue}:{slice:FloorSlice|null;venue:VenueConfig}) {
  const pois=useApp(s=>s.pois);
  const dialog=useRef<HTMLDialogElement>(null);
  const scroll=useRef<HTMLDivElement>(null);
  const [open,setOpen]=useState(false);
  const [zoom,setZoom]=useState(1);
  const [filter,setFilter]=useState("");
  const [chosen,setChosen]=useState<string|null>(null);
  const selected=pois.find(p=>p.id===chosen);
  const search = useMemo(()=>createSearch(pois),[pois]);
  const list = useMemo(()=>search(filter,pois.length).map(hit=>hit.poi),[search,filter,pois.length]);
  const focusPoint=useRef([.5,.5]);
  useLayoutEffect(()=>{
    const el=scroll.current;
    if(el && open){
      el.scrollLeft=focusPoint.current[0]*el.scrollWidth-el.clientWidth/2;
      el.scrollTop=focusPoint.current[1]*el.scrollHeight-el.clientHeight/2;
    }
  },[zoom,open]);
  if(!slice)return null;
  const changeZoom=(next:number)=>{
    const el=scroll.current;
    if(el)focusPoint.current=[(el.scrollLeft+el.clientWidth/2)/el.scrollWidth,(el.scrollTop+el.clientHeight/2)/el.scrollHeight];
    setZoom(next);
  };
  const show=()=>{
    if(document.pointerLockElement)document.exitPointerLock();
    setFilter(""); setChosen(useApp.getState().nav?.poiId ?? null); setZoom(1); focusPoint.current=[.5,.5];setOpen(true);dialog.current?.showModal();
  };
  return <>
    <button type="button" className="floor-mini" aria-label="Open floor map" aria-haspopup="dialog" onClick={show}>
      <span className="floor-thumb"><MapDrawing slice={slice} venue={venue} pois={pois}/><North/></span>
      <span className="floor-caption">Floor map <span aria-hidden="true">⤢</span></span>
    </button>
    <dialog ref={dialog} className="floor-dialog" aria-label={venue.name+" floor map"} onClose={()=>setOpen(false)} onKeyDown={event=>event.stopPropagation()}>
      {open && <>
        <header className="floor-header"><div><small>Floor map</small><h2>{venue.name}</h2></div><button autoFocus onClick={()=>dialog.current?.close()} aria-label="Close floor map">×</button></header>
        <div className="floor-body">
          <section className="floor-map-pane" aria-label="Map"><div className="floor-scroll" ref={scroll}><div style={{width:zoom*100+"%",height:zoom*100+"%"}}><MapDrawing expanded slice={slice} venue={venue} pois={pois} chosen={chosen} onPick={setChosen}/></div></div>
            <North/><div className="floor-zoom"><button aria-label="Zoom out" disabled={zoom<=1} onClick={()=>changeZoom(zoom-.5)}>−</button><button aria-label="Zoom in" disabled={zoom>=3} onClick={()=>changeZoom(zoom+.5)}>+</button></div>
          </section>
          <aside className="floor-places"><input aria-label="Find a place on the map" placeholder="Find a place" type="search" value={filter} onChange={e=>setFilter(e.target.value)}/>
            <div className="floor-list">{list.map(p=><button key={p.id} aria-pressed={p.id===chosen} onClick={()=>setChosen(p.id)}><i style={{background:CATEGORIES[p.category].color}}/>{p.name}</button>)}{!list.length&&<p>No matching places</p>}</div>
            {selected && <button className="floor-action" onClick={()=>{dialog.current?.close();selectPoi(selected.id)}}>View {selected.name} <span>→</span></button>}
          </aside>
        </div>
      </>}
    </dialog>
  </>;
}
