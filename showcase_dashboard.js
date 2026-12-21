/* Company telemetry overview. The existing device charts remain available from every device. */
const showcaseDashboardState={root:null,timer:null,stamp:'',metric:''};
const FARM_STATES={normal:{name:'正常',color:'#4fc396'},warning:{name:'预警',color:'#f0bd67'},offline:{name:'离线',color:'#a4b7bc'},pending:{name:'待激活',color:'#63aef0'}};
const farmNumber=value=>Number.isFinite(value)?value.toLocaleString('zh-CN',{maximumFractionDigits:1}):'—';
function farmGroup(d){
 const configured=typeof companyScenes!=='undefined'?companyScenes.find(s=>s.id===d.workspaceSceneId&&s.company===d.companyId):null;
 return configured?.name||String(d.location||'未分组').split(/[·•|/]/)[0].trim()||'未分组';
}
function farmConnection(){
 if(!platformBackend)return {state:'demo',label:'演示快照',detail:'静态演示数据'};
 if(registryError)return {state:'error',label:'数据连接中断 · 正在重试',detail:registryError};
 if(!registryLoaded)return {state:'loading',label:'正在连接后端',detail:'等待设备数据'};
 return {state:'connected',label:'后端已连接',detail:'设备数据每 2 秒自动同步'};
}
function farmDashboardData(list=companyDevices()){
 const groups=new Map(),metricMap=new Map(),alerts=[],counts={normal:0,warning:0,offline:0,pending:0};
 const rows=list.map(raw=>{
  const d=effective(raw),scene=deviceScene(d),metrics=scene?.metrics||[],values=d.values||{};
  const warnings=d.online?metrics.filter(m=>{const c=metricConfig(scene,d,m),v=values[m.key];return Number.isFinite(v)&&(v<c.min||v>c.max);}):[];
  const state=d.online?(warnings.length?'warning':'normal'):(d.provisioned&&!d.lastSeen?'pending':'offline'),group=farmGroup(d);
  counts[state]++;
  if(!groups.has(group))groups.set(group,{name:group,total:0,online:0,normal:0,warning:0,offline:0,pending:0});
  const area=groups.get(group);area.total++;area[state]++;if(d.online)area.online++;
  for(const m of metrics){
   const id=JSON.stringify([m.key,m.unit||'']);
   if(!metricMap.has(id))metricMap.set(id,{...m,id,readings:[],ratios:[]});
   const entry=metricMap.get(id),v=values[m.key],cfg=metricConfig(scene,d,m);
   if(d.online&&Number.isFinite(v)){
    entry.readings.push(v);
    if(Number.isFinite(cfg.min)&&Number.isFinite(cfg.max)&&cfg.max>cfg.min)entry.ratios.push((v-cfg.min)/(cfg.max-cfg.min));
   }
  }
  for(const m of warnings){
   const c=metricConfig(scene,d,m),v=values[m.key];
   alerts.push({id:d.id,name:d.name,kind:m.name,value:v,unit:m.unit||'',range:`${Number.isFinite(c.min)?farmNumber(c.min):'不限'} ~ ${Number.isFinite(c.max)?farmNumber(c.max):'不限'}`,state:'warning'});
  }
  if(state==='offline')alerts.push({id:d.id,name:d.name,kind:'设备离线',value:null,unit:'',range:'等待恢复上报',state:'offline'});
  return {device:d,metrics,group,state,warnings};
 });
 const metrics=[...metricMap.values()].map(m=>({...m,value:m.readings.length?m.readings.reduce((a,b)=>a+b,0)/m.readings.length:null,ratio:m.ratios.length?Math.max(0,Math.min(1,m.ratios.reduce((a,b)=>a+b,0)/m.ratios.length)):null}));
 return {rows,groups:[...groups.values()],metrics,alerts,counts,total:rows.length,online:counts.normal+counts.warning,unavailable:platformBackend&&Boolean(registryError)};
}
function farmPanel(title,iconName,meta,body,id,extra=''){
 return `<section class="farm-panel ${extra}"><header class="farm-panel-head"><h2>${icon(iconName)}${title}</h2><span id="${id}-meta">${meta}</span></header><div class="farm-panel-body" id="${id}">${body}</div></section>`;
}
function farmDistribution(data){
 if(data.unavailable)return '<div class="farm-empty">数据连接中断，恢复后更新设备状态</div>';
 if(!data.total)return '<div class="farm-empty">接入设备后显示区域分布</div>';
 const max=Math.max(...data.groups.map(g=>g.total),1);
 return `<div class="farm-legend">${Object.entries(FARM_STATES).map(([key,s])=>`<span><i class="${key}"></i>${s.name}</span>`).join('')}</div><div class="farm-distribution-plot">${data.groups.map(g=>`<div class="farm-bar-column" title="${safe(g.name)}：共 ${g.total} 台，${g.online} 台在线"><div class="farm-bar-track"><div class="farm-bar-stack" style="height:${g.total/max*100}%" role="img" aria-label="${safe(g.name)}：${Object.entries(FARM_STATES).map(([k,s])=>`${s.name}${g[k]}台`).join('，')}">${Object.keys(FARM_STATES).map(k=>g[k]?`<span class="${k}" style="flex:${g[k]}">${g[k]}</span>`:'').join('')}</div></div><span class="farm-bar-label">${safe(g.name)}</span></div>`).join('')}</div>`;
}
function farmAlerts(data){
 if(data.unavailable)return '<div class="farm-empty">数据连接中断，暂不能判断设备告警</div>';
 return data.alerts.length?`<div class="farm-alert-list">${data.alerts.map(a=>`<button type="button" class="farm-alert-row ${a.state}" data-showcase-device="${safe(a.id)}"><span><strong>${safe(a.name)}</strong><small>${safe(a.kind)}<em>${a.state==='warning'?`阈值 ${safe(a.range)}`:safe(a.range)}</em></small></span><b>${Number.isFinite(a.value)?farmNumber(a.value):'离线'}<small>${safe(a.unit)}</small></b></button>`).join('')}</div>`:'<div class="farm-empty">'+icon(data.total?'check':'device')+`<strong>${data.total?'当前无告警':'暂无设备数据'}</strong><span>${data.total?'在线设备的监测指标均在配置范围内':'设备接入后自动展示监测状态'}</span></div>`;
}
function farmAverages(data){
 if(data.unavailable)return '<div class="farm-empty">实时数据暂不可用，正在重新连接</div>';
 if(!data.metrics.length)return '<div class="farm-empty">等待设备上报传感器数据</div>';
 return `<div class="farm-average-list">${data.metrics.map(m=>`<div class="farm-average-row"><div><span title="${safe(m.name)}">${safe(m.name)}</span><strong>${farmNumber(m.value)}<small>${safe(m.unit||'')}</small></strong></div><div class="farm-average-track" title="配置范围内的相对位置"><i style="width:${m.ratio===null?0:m.ratio*100}%"></i></div></div>`).join('')}</div><p class="farm-panel-note">仅统计在线设备有效值 · 进度条参考配置范围</p>`;
}
function farmTrendData(data,metric){
 if(!metric)return [];
 return data.rows.filter(r=>r.device.online&&r.metrics.some(m=>m.key===metric.key&&(m.unit||'')===(metric.unit||''))).map(r=>{
  const history=r.device.history?.[metric.key],current=r.device.values?.[metric.key];
  const values=Array.isArray(history)&&history.length?history.slice(-24).map(v=>Number.isFinite(v)?v:null):Number.isFinite(current)?[current]:[];
  return {id:r.device.id,name:r.device.name,values};
 }).filter(s=>s.values.some(Number.isFinite)).slice(0,3);
}
function farmTrend(data){
 if(data.unavailable)return '<div class="farm-empty">数据连接中断，恢复后更新采样趋势</div>';
 const metric=data.metrics.find(m=>m.id===showcaseDashboardState.metric)||data.metrics.find(m=>m.key==='temperature')||data.metrics[0];
 showcaseDashboardState.metric=metric?.id||'';
 const tabs=`<div class="farm-trend-tabs" role="group" aria-label="选择趋势指标">${data.metrics.map(m=>`<button type="button" data-farm-metric="${safe(m.id)}" class="${metric?.id===m.id?'active':''}" aria-pressed="${metric?.id===m.id}">${safe(m.name)}</button>`).join('')}</div>`;
 const series=farmTrendData(data,metric),values=series.flatMap(s=>s.values).filter(Number.isFinite);
 if(!values.length)return tabs+'<div class="farm-empty">暂无有效采样，收到上报后显示趋势</div>';
 const colors=['#42bb91','#60aaf0','#d9b866'],count=Math.max(2,...series.map(s=>s.values.length));
 const lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.15,.5),min=lo-pad,max=hi+pad;
 const x=i=>36+i/(count-1)*398,y=v=>116-(v-min)/(max-min)*102;
 const lines=Array.from({length:4},(_,i)=>{const value=min+(max-min)*i/3,py=y(value);return `<line x1="36" x2="434" y1="${py}" y2="${py}"/><text x="29" y="${py+3}" text-anchor="end">${farmNumber(value)}</text>`;}).join('');
 const plots=series.map((s,idx)=>{
  const points=s.values.map((v,i)=>Number.isFinite(v)?[x(count-s.values.length+i),y(v),v,i]:null),parts=[];let segment=[];
  for(const p of [...points,null]){if(p)segment.push(p);else if(segment.length){parts.push(segment);segment=[];}}
  return parts.map(part=>`<polyline points="${part.map(p=>p.slice(0,2).join(',')).join(' ')}" stroke="${colors[idx]}"/>`).join('')+points.filter(Boolean).map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${colors[idx]}"><title>${safe(s.name)} · 第 ${p[3]+1} 次采样：${farmNumber(p[2])}${safe(metric.unit||'')}</title></circle>`).join('');
 }).join('');
 return tabs+`<div class="farm-trend-legend">${series.map((s,i)=>`<span title="${safe(s.name)}"><i style="background:${colors[i]}"></i>${safe(s.name)}</span>`).join('')}</div><svg class="farm-trend-svg" viewBox="0 0 460 145" role="img" aria-label="${safe(metric.name)}最近采样趋势，单位${safe(metric.unit||'')}；按各设备采样顺序对齐"><g class="farm-chart-grid">${lines}</g><g class="farm-chart-lines">${plots}</g><g class="farm-chart-labels"><text x="36" y="138">较早采样</text><text x="434" y="138" text-anchor="end">最近采样</text></g></svg><p class="farm-panel-note">${safe(metric.unit||'数值')} · 展示前 3 台在线设备最近 24 次采样</p>`;
}
function farmReadings(data){
 return data.total?`<div class="farm-reading-list">${data.rows.map(r=>{
  const d=r.device,metrics=r.metrics.slice(0,3);
  return `<button type="button" class="farm-reading-row ${r.state}" data-showcase-device="${safe(d.id)}"><span class="farm-reading-name"><i class="farm-status-dot ${data.unavailable?'offline':r.state}"></i><strong>${safe(d.name)}</strong><small>${safe(data.unavailable?'连接中断 · 最后读数':r.state==='pending'?'等待首次上报':r.state==='offline'?'离线 · 最后读数':r.group)}</small>${icon('arrow')}</span><span class="farm-reading-values">${metrics.map(m=>`<span class="${!data.unavailable&&d.online&&r.warnings.some(w=>w.key===m.key)?'is-warning':''}">${safe(m.name)} <b>${farmNumber(d.values?.[m.key])}</b><small>${safe(m.unit||'')}</small></span>`).join('')||'<span>等待设备上报指标</span>'}</span></button>`;
 }).join('')}</div>`:'<div class="farm-empty">暂无可查看的设备</div>';
}
function farmAvailability(data){
 if(data.unavailable)return '<div class="farm-empty">数据连接中断，暂不能统计区域在线率</div>';
 return data.groups.length?`<div class="farm-availability">${data.groups.map((g,i)=>{
  const percent=Math.round(g.online/g.total*100);
  return `<div class="farm-availability-item" style="--gauge-color:${['#4fc396','#63aef0','#d9bc72'][i%3]}"><div class="farm-battery" role="img" aria-label="${safe(g.name)}在线率 ${percent}%"><i style="height:${percent}%"></i><strong>${percent}<small>%</small></strong></div><strong title="${safe(g.name)}">${safe(g.name)}</strong><span>${g.online} / ${g.total} 台在线</span></div>`;
 }).join('')}</div><p class="farm-panel-note">各区域在线设备占比</p>`:'<div class="farm-empty">接入设备后显示区域在线率</div>';
}
// The outline encloses actual device coordinates; it is a display extent, not an administrative boundary.
const farmMapEvents=['complete','mapmove','moveend','zoomchange','zoomend'];
const farmMapAreaState={map:null,signature:null,areas:[],selection:0,overlays:[],fitOverlays:[],observer:null,resizeTimer:null,frame:null};
function farmAreaHull(points){
 const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const lower=[],upper=[];
 for(const point of sorted){while(lower.length>1&&cross(lower.at(-2),lower.at(-1),point)<=0)lower.pop();lower.push(point);}
 for(const point of sorted.slice().reverse()){while(upper.length>1&&cross(upper.at(-2),upper.at(-1),point)<=0)upper.pop();upper.push(point);}
 lower.pop();upper.pop();return lower.concat(upper);
}
function farmMapAreaGeometry(list=companyDevices()){
 const located=list.map(effective).filter(deviceMapHasCoordinates).map(d=>[Number(d.lng),Number(d.lat)]);
 if(!located.length)return {located:0,missing:list.length,areas:[]};
 const origin=located[0],metersLat=111320,metersLng=metersLat*Math.max(.01,Math.cos(origin[1]*Math.PI/180));
 const points=located.map(p=>[(p[0]-origin[0])*metersLng,(p[1]-origin[1])*metersLat]),remaining=new Set(points.map((_,i)=>i)),groups=[];
 while(remaining.size){
  const queue=[remaining.values().next().value],group=[];remaining.delete(queue[0]);
  for(let i=0;i<queue.length;i++){
   const index=queue[i];group.push(points[index]);
   for(const other of remaining)if(Math.hypot(points[index][0]-points[other][0],points[index][1]-points[other][1])<=2500){remaining.delete(other);queue.push(other);}
  }
  groups.push(group);
 }
 const areas=groups.map(group=>{
  const xs=group.map(p=>p[0]),ys=group.map(p=>p[1]);
  const radius=Math.max(110,Math.min(200,Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))*.14));
  const padded=group.flatMap(p=>Array.from({length:24},(_,i)=>{const angle=i*Math.PI/12;return [p[0]+Math.cos(angle)*radius,p[1]+Math.sin(angle)*radius];}));
  const ring=farmAreaHull(padded).map(p=>[Math.max(-180,Math.min(180,origin[0]+p[0]/metersLng)),Math.max(-90,Math.min(90,origin[1]+p[1]/metersLat))]);
  const center=[origin[0]+(Math.min(...xs)+Math.max(...xs))/(2*metersLng),origin[1]+(Math.min(...ys)+Math.max(...ys))/(2*metersLat)];
  return {ring,count:group.length,center};
 });
 // Keep remote devices available without shrinking the largest site to a single pixel.
 areas.sort((a,b)=>b.count-a.count);
 return {located:located.length,missing:list.length-located.length,areas};
}
// Small site outlines vanish at regional zoom levels. Clip only the visible
// close-up, leaving the overview, marker labels and map attribution intact.
function refreshFarmMapClip(){
 const {map,areas}=farmMapAreaState,container=deviceMapContainer;
 if(!map||map!==deviceMapInstance||!container)return;
 const zoom=map.getZoom();
 for(const area of areas){
  if(!area.badge)continue;
  const show=zoom<area.badgeZoom;
  if(show!==area.showBadge){
   area.showBadge=show;
   if(show)area.badge.show();else area.badge.hide();
  }
 }
 const canvas=container.querySelector('.amap-layers > canvas.amap-layer');
 if(!canvas)return;
 const w=container.clientWidth,h=container.clientHeight;
 let clip='';
 if(w&&h&&areas.length&&zoom>=13){
  for(const area of areas){
   const xy=area.ring.map(p=>map.lngLatToContainer(p));
   const xs=xy.map(p=>p.getX()),ys=xy.map(p=>p.getY());
   const width=Math.min(w,Math.max(...xs))-Math.max(0,Math.min(...xs));
   const height=Math.min(h,Math.max(...ys))-Math.max(0,Math.min(...ys));
   if(width<=0||height<=0)continue;
   // At least one fifth of the shorter axis must remain visible.
   if(clip||Math.min(width,height)<Math.min(w,h)*.2){clip='';break;}
   clip='polygon('+xy.map(p=>Math.round(p.getX())+'px '+Math.round(p.getY())+'px').join(',')+')';
  }
 }
 canvas.style.clipPath=clip;
 container.dataset.mapExtent=clip?'site':'overview';
}
function scheduleFarmMapClip(){
 const state=farmMapAreaState;
 if(state.frame)return;
 state.frame=requestAnimationFrame(()=>{state.frame=null;refreshFarmMapClip();});
}
function disposeFarmMapArea(){
 const state=farmMapAreaState;
 state.observer?.disconnect();clearTimeout(state.resizeTimer);
 if(state.frame)cancelAnimationFrame(state.frame);
 if(state.map){
  for(const event of farmMapEvents)state.map.off(event,scheduleFarmMapClip);
  if(state.overlays.length)state.map.remove(state.overlays);
 }
 Object.assign(state,{map:null,signature:null,areas:[],selection:0,overlays:[],fitOverlays:[],observer:null,resizeTimer:null,frame:null});
}
function fitFarmMapArea(immediately=false,index=farmMapAreaState.selection){
 const state=farmMapAreaState;
 if(!state.map||state.map!==deviceMapInstance||!state.fitOverlays.length)return;
 const single=state.fitOverlays[index];
 state.selection=single?index:-1;
 const stage=deviceMapContainer.closest('.farm-map-stage');
 const selector=stage?.querySelector('[data-map-site]');
 if(selector)selector.value=String(state.selection);
 const narrow=deviceMapContainer.clientWidth<450;
 state.map.setFitView(single?[single]:state.fitOverlays,immediately,narrow?[105,32,45,32]:[95,55,48,55],18);
 scheduleFarmMapClip();
}
function syncFarmMapArea(map,list){
 const container=deviceMapContainer;
 if(!container?.classList.contains('farm-device-map'))return;
 const state=farmMapAreaState;
 if(state.map!==map){
  disposeFarmMapArea();state.map=map;
  for(const event of farmMapEvents)map.on(event,scheduleFarmMapClip);
  if(typeof ResizeObserver==='function'){
   state.observer=new ResizeObserver(()=>{clearTimeout(state.resizeTimer);state.resizeTimer=setTimeout(()=>fitFarmMapArea(true),100);});
   state.observer.observe(container);
  }
 }
 const points=list.map(effective).filter(deviceMapHasCoordinates).map(d=>[Number(d.lng),Number(d.lat)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const stage=container.closest('.farm-map-stage'),detail=stage?.querySelector('#farm-map-area-detail'),button=stage?.querySelector('[data-map-fit]');
 if(detail)detail.textContent=points.length?`${points.length} 台设备已定位${list.length>points.length?` · ${list.length-points.length} 台未设位置`:''}`:'设备设置坐标后显示地图';
 if(button){button.disabled=!points.length;button.onclick=()=>fitFarmMapArea(false,-1);}
 const signature=JSON.stringify(points);if(signature===state.signature)return;
 const geometry=farmMapAreaGeometry(list);
 const selector=stage?.querySelector('[data-map-site]');
 if(selector){
  selector.hidden=geometry.areas.length<2;
  selector.innerHTML=geometry.areas.map((area,i)=>`<option value="${i}">${i?'区域 '+(i+1):'主区域'} · ${area.count} 台</option>`).join('')+'<option value="-1">全部位置</option>';
  selector.onchange=()=>fitFarmMapArea(false,Number(selector.value));
 }
 const overlays=[],fitOverlays=[];
 for(const [index,area] of geometry.areas.entries()){
  if(area.count>1){
   const badge=document.createElement('button');
   badge.type='button';badge.className='farm-map-badge';
   badge.textContent=area.count+' 台';
   badge.setAttribute('aria-label','放大查看此处的 '+area.count+' 台设备');
   badge.onclick=()=>fitFarmMapArea(false,index);
   // A badge covers the whole site only when it fits under the button.
   const diameter=Math.max(...area.ring.map(p=>Math.hypot((p[0]-area.center[0])*Math.cos(area.center[1]*Math.PI/180),p[1]-area.center[1])*111320))*2;
   area.badgeZoom=Math.log2(36*156543.03*Math.cos(area.center[1]*Math.PI/180)/Math.max(diameter,1));
   area.badge=new AMap.Marker({position:area.center,content:badge,anchor:'center',zIndex:500,visible:false});
   overlays.push(area.badge);
  }
  const path=area.ring,closed=[...path,path[0]];
  const fill=new AMap.Polygon({path,fillColor:'#40ba90',fillOpacity:.25,strokeWeight:0,zIndex:40,bubble:true});
  fitOverlays.push(fill);overlays.push(fill);
  for(const [strokeWeight,strokeColor,strokeOpacity,zIndex] of [[12,'#baffdb',.16,41],[5,'#f0ffe4',.75,42],[2,'#6de2b3',1,43]]){
   overlays.push(new AMap.Polyline({path:closed,strokeWeight,strokeColor,strokeOpacity,zIndex,lineJoin:'round',lineCap:'round',bubble:true}));
  }
 }
 if(state.overlays.length)map.remove(state.overlays);
 if(overlays.length)map.add(overlays);
 Object.assign(state,{signature,overlays,fitOverlays,areas:geometry.areas,selection:0});
 container.dataset.mapArea=geometry.located?'ready':'empty';
 fitFarmMapArea(true);
}
function farmMapPoints(data){
 const coordinate=d=>d.lng!==null&&d.lng!==''&&d.lat!==null&&d.lat!==''&&Number.isFinite(Number(d.lng))&&Number.isFinite(Number(d.lat))&&Math.abs(Number(d.lng))<=180&&Math.abs(Number(d.lat))<=90;
 const located=data.rows.filter(r=>coordinate(r.device)),lngs=located.map(r=>Number(r.device.lng)),lats=located.map(r=>Number(r.device.lat));
 const minLng=Math.min(...lngs),maxLng=Math.max(...lngs),minLat=Math.min(...lats),maxLat=Math.max(...lats);
 return data.rows.map((r,i)=>{
  const d=r.device,has=coordinate(d),angle=i*Math.PI*2/Math.max(data.total,1);
  const left=has?(maxLng===minLng?50:20+(Number(d.lng)-minLng)/(maxLng-minLng)*60):50+Math.sin(angle)*25;
  const top=has?(maxLat===minLat?50:17+(maxLat-Number(d.lat))/(maxLat-minLat)*64):50+Math.cos(angle)*28;
  return `<button type="button" class="farm-map-point ${r.state}" style="left:${left}%;top:${top}%" data-showcase-device="${safe(d.id)}" aria-label="${safe(d.name)}，${FARM_STATES[r.state].name}" title="${safe(d.name)} · ${safe(r.group)} · ${FARM_STATES[r.state].name}${has?'':' · 未配置坐标'}"><i class="farm-status-dot ${r.state}"></i><span>${safe(d.name)}</span></button>`;
 }).join('');
}
function farmMap(data){
 return `<div class="farm-map-stage"><div class="device-map farm-device-map" data-map-style="amap://styles/normal" id="device-map" data-map-state="loading"><span class="device-map-status">正在加载采集点地图…</span></div><div class="farm-map-fallback"><svg class="farm-site-outline" viewBox="0 0 600 760" aria-hidden="true"><defs><linearGradient id="farm-land" x2="1" y2="1"><stop stop-color="#70d345"/><stop offset="1" stop-color="#32bb8c"/></linearGradient></defs><path class="farm-land-shadow" d="M327 35 415 62 466 150 453 244 512 315 465 407 493 507 417 568 402 658 294 703 217 727 116 687 133 595 89 518 119 429 92 352 151 266 171 178 243 151 266 73Z"/><path fill="url(#farm-land)" d="M319 22 407 49 458 137 445 231 504 302 457 394 485 494 409 555 394 645 286 690 209 714 108 674 125 582 81 505 111 416 84 339 143 253 163 165 235 138 258 60Z"/><g class="farm-land-parcels"><path d="m163 165 86 71 71-35 88 34 37-4M143 253l50 91 111-22 65 76 88-4M84 339l109 5 21 107-103-35M214 451l90-129 71-3 129-17M125 582l82-64 67 45 88-53 123-16M207 518l7-67 107 23 48-76M274 563l12 127M362 510l47 45M235 138l14 98M319 22l1 179"/></g><g class="farm-land-water"><path d="m182 278 15 9 10-2 7 10-14 5-24-12Z"/><path d="m332 580 24 8 8 15-19-1-20-11Z"/></g></svg><div class="farm-map-points" id="farm-map-points">${farmMapPoints(data)}</div><span class="farm-schematic-label">采集点相对位置示意 · 非地理底图</span></div><div class="farm-map-caption"><span>${icon('environment')} 设备周边地图</span><b id="farm-map-count">${data.groups.length} 个区域 / ${data.total} 台设备</b></div><div class="farm-map-tools"><span id="farm-map-area-detail">按设备位置聚焦</span><select aria-label="选择地图显示范围" data-map-site hidden></select><button type="button" data-map-fit title="重新显示全部已定位设备">${icon('eye')} 定位设备</button></div><div class="farm-map-area-empty">${icon('environment')}<strong>暂无设备位置</strong><span>设置设备经纬度后自动显示周边地图</span></div><div class="farm-map-fallback-note"><span data-map-feedback>地图暂不可用，当前显示采集点示意</span><button type="button" data-map-retry>重试地图</button></div></div>`;
}
function showcaseDashboardPage(){
 const data=farmDashboardData(),name=company()?.name||'设备监测',connection=farmConnection(),tabs=boardTabBar();
 return `<div class="showcase-root farm-dashboard" id="showcase-root">${tabs}<header class="farm-dashboard-head"><div class="farm-dashboard-mode ${connection.state}" id="farm-connection" role="status" aria-live="polite" title="${safe(connection.detail)}"><i></i><span>${safe(connection.label)}</span></div><div class="farm-dashboard-title"><span>SMART FARM · ENVIRONMENT MONITOR</span><h1>${safe(name)} · 智慧牧场</h1></div><button type="button" id="showcase-present" class="farm-present">⛶ 全屏演示</button></header><div class="farm-dashboard-layout"><div class="farm-column farm-column-left">${farmPanel('设备分布','device',`共 ${data.total} 台`,farmDistribution(data),'farm-distribution')}${farmPanel('告警动态','bell',`${data.alerts.length} 项`,farmAlerts(data),'farm-alerts')}${farmPanel('传感器概览','temperature','在线设备均值',farmAverages(data),'farm-averages')}</div><div class="farm-center"><div class="farm-kpis">${[['device','设备总数',data.total,'total'],['check','在线设备',data.online,'online'],['bell','预警设备',data.counts.warning,'warning']].map(([i,label,n,key])=>`<div>${icon(i)}<span><strong id="farm-kpi-${key}">${data.unavailable&&key!=='total'?'—':n}</strong><small>${label}</small></span></div>`).join('')}</div>${farmMap(data)}<div class="farm-map-legend">${Object.entries(FARM_STATES).map(([k,s])=>`<span><i class="farm-status-dot ${k}"></i>${s.name}</span>`).join('')}</div><p class="farm-map-note">轮廓按设备点位生成 · 悬停查看名称，点击查看读数</p></div><div class="farm-column farm-column-right">${farmPanel('环境趋势','environment','最近采样',farmTrend(data),'farm-trend')}${farmPanel('传感器数据','task','实时读数',farmReadings(data),'farm-readings')}${farmPanel('区域在线率','power',`${data.groups.length} 个区域`,farmAvailability(data),'farm-availability')}</div></div><footer class="farm-dashboard-footer"><span id="farm-area-summary">${safe(data.groups.map(g=>`${g.name}：${g.total} 台`).join('　 /　 ')||'等待设备接入')}</span><span id="farm-clock"></span></footer></div>`;
}
function disposeShowcaseDashboard(){
 clearInterval(showcaseDashboardState.timer);showcaseDashboardState.timer=null;showcaseDashboardState.root=null;showcaseDashboardState.stamp='';
}
function syncShowcaseDashboard(){
 const root=showcaseDashboardState.root;
 if(!root?.isConnected||view!=='whiteboards'||showcaseDeviceId){disposeShowcaseDashboard();return;}
 const data=farmDashboardData(),connection=farmConnection(),stamp=JSON.stringify([showcaseDashboardState.metric,data.unavailable,data.rows.map(r=>[r.device.id,r.device.name,r.group,r.state,r.device.values,r.device.history,r.device.thresholds,r.device.lng,r.device.lat,r.metrics])]);
 const status=root.querySelector('#farm-connection');status.className='farm-dashboard-mode '+connection.state;status.title=connection.detail;status.querySelector('span').textContent=connection.label;
 const clock=root.querySelector('#farm-clock');
 clock.textContent=platformBackend?(registryUpdatedAt?'数据同步于 '+new Date(registryUpdatedAt).toLocaleTimeString('zh-CN',{hour12:false}):'等待首次数据同步'):'演示画面 · '+new Date().toLocaleTimeString('zh-CN',{hour12:false});
 const reported=data.rows.map(r=>Date.parse(r.device.lastSeen||'')).filter(Number.isFinite);
 clock.title=reported.length?'最近设备上报：'+new Date(Math.max(...reported)).toLocaleString('zh-CN'):'尚无设备上报';
 if(stamp===showcaseDashboardState.stamp)return;
 showcaseDashboardState.stamp=stamp;
 for(const [id,html] of [['farm-distribution',farmDistribution(data)],['farm-alerts',farmAlerts(data)],['farm-averages',farmAverages(data)],['farm-trend',farmTrend(data)],['farm-readings',farmReadings(data)],['farm-availability',farmAvailability(data)]]){
  const el=root.querySelector('#'+id),scroll=el.scrollTop;el.innerHTML=html;el.scrollTop=scroll;
 }
 for(const [id,value] of [['farm-kpi-total',data.total],['farm-kpi-online',data.unavailable?'—':data.online],['farm-kpi-warning',data.unavailable?'—':data.counts.warning],['farm-distribution-meta',`共 ${data.total} 台`],['farm-alerts-meta',data.unavailable?'连接中断':`${data.alerts.length} 项`],['farm-availability-meta',`${data.groups.length} 个区域`],['farm-map-count',`${data.groups.length} 个区域 / ${data.total} 台设备`],['farm-area-summary',data.groups.map(g=>`${g.name}：${g.total} 台`).join('　 /　 ')||'等待设备接入']])root.querySelector('#'+id).textContent=value;
 root.querySelector('#farm-map-points').innerHTML=farmMapPoints(data);
 if(typeof syncDeviceMapMarkers==='function')syncDeviceMapMarkers();
}
function bindShowcaseDashboard(root){
 if(showcaseDashboardState.root===root)return;
 disposeShowcase();showcaseDashboardState.root=root;
 root.onclick=event=>{
  const metric=event.target.closest('[data-farm-metric]');
  if(metric){showcaseDashboardState.metric=metric.dataset.farmMetric;syncShowcaseDashboard();return;}
  const device=event.target.closest('[data-showcase-device]');
  if(device&&companyDevices().some(d=>d.id===device.dataset.showcaseDevice)){
   const presenting=document.body.classList.contains('showcase-presenting');
   showcaseDeviceId=device.dataset.showcaseDevice;showcaseLevel='year';showcaseAnchor=0;showcaseState.summary=null;showcaseState.summaryKey='';
   disposeShowcase();render();if(presenting)setShowcasePresent(true);return;
  }
  if(event.target.closest('#showcase-present'))setShowcasePresent(!document.body.classList.contains('showcase-presenting'));
 };
 syncShowcaseDashboard();showcaseDashboardState.timer=setInterval(syncShowcaseDashboard,1500);
}
