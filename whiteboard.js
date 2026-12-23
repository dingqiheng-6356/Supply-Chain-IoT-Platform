/* Free-form livestock showcase boards: editor, persistence, sharing and public display. */
const whiteboardStorageKey='livestock-whiteboards-v1';
const wbState={boards:null,current:null,selected:null,zoom:1,fit:1,dirty:false,history:[],future:[],public:false,token:'',runtimeDevices:[],observer:null,timer:null,dropPosition:null};
const wbClone=value=>JSON.parse(JSON.stringify(value));
const wbId=()=>`el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;
const wbCanEdit=()=>['company_admin','developer'].includes(currentUser?.role);
function wbLocalBoards(){const rows=readStorage(whiteboardStorageKey,[]);return Array.isArray(rows)?rows:[];}
function wbSaveLocalBoards(rows){localStorage.setItem(whiteboardStorageKey,JSON.stringify(rows));}
function wbDefaultDocument(title='农业链 · 智慧养殖展示'){
 const shape=(id,x,y,width,height,color,z=1,radius=24,opacity=1)=>({id,type:'shape',x,y,width,height,rotation:0,z,props:{color,radius,opacity}});
 const text=(id,content,x,y,width,height,fontSize,color,z=5,extra={})=>({id,type:'text',x,y,width,height,rotation:0,z,props:{content,fontSize,color,fontWeight:600,align:'left',opacity:1,...extra}});
 return {version:1,title,canvas:{width:1600,height:900,background:'#071b18',backgroundEnd:'#103d32',grid:true},elements:[
  shape('bg-orb',1120,-180,620,620,'#1d6b4f',0,310,.28),shape('left-glow',-170,610,540,390,'#2a7a59',0,195,.18),
  text('eyebrow','M U Y U A N  /  S M A R T  L I V E S T O C K',82,62,850,50,20,'#79dbb1',6,{fontWeight:500}),
  text('main-title','让养殖环境，清晰可见',78,126,930,100,58,'#f2f8ed',6,{fontWeight:700}),
  text('subtitle','牧源养殖 · 环境感知 · 实时预警 · 数字展示',82,234,850,55,24,'#a9c8bc',6,{fontWeight:400}),
  shape('model-card',920,112,590,550,'#0d2b25',2,38,.88),
  {id:'device-model',type:'model',x:986,y:178,width:458,height:390,rotation:0,z:4,props:{src:'./assets/models/device.glb',autoRotate:true,opacity:1}},
  text('model-caption','ENVIRONMENTAL SENSOR  /  3D DIGITAL TWIN',990,592,470,36,15,'#80a99a',6,{align:'center',fontWeight:500}),
  shape('metric-card-1',80,366,390,210,'#10372e',3,28,.96),shape('metric-card-2',80,602,390,210,'#10372e',3,28,.96),
  text('metric-label-1','01 号猪舍 · 温度',112,396,310,40,20,'#b5cec3',6,{fontWeight:500}),
  text('metric-value-1','25.6 ℃',108,448,330,88,58,'#eff9df',6,{deviceId:'ENV-001',metric:'temperature',fontWeight:700}),
  text('metric-label-2','01 号猪舍 · 湿度',112,632,310,40,20,'#b5cec3',6,{fontWeight:500}),
  text('metric-value-2','62.4 %',108,684,330,88,58,'#eff9df',6,{deviceId:'ENV-001',metric:'humidity',fontWeight:700}),
  shape('ammonia-card',510,366,350,446,'#d5f16d',3,28,.96),
  text('ammonia-label','氨气浓度监测',544,402,280,44,21,'#233a27',6,{fontWeight:600}),
  text('ammonia-value','8.2 ppm',538,474,290,90,54,'#102a20',6,{deviceId:'ENV-001',metric:'ammonia',fontWeight:700}),
  text('ammonia-note','实时感知\n安心养殖',544,630,250,100,27,'#294c34',6,{fontWeight:600}),
  text('footer-brand','牧业供应链物联网平台',82,842,600,32,16,'#8daf9f',6,{fontWeight:500}),
  text('footer-status','●  DATA CONNECTED  /  数据持续感知',1030,842,480,32,15,'#8edbb5',6,{align:'right',fontWeight:500})
 ]};
}
function wbBlankDocument(title='空白展示白板'){return {version:1,title,canvas:{width:1600,height:900,background:'#ffffff',backgroundEnd:'#ffffff',grid:true},elements:[]};}
function wbNewElement(type,position={}){
 const base={id:wbId(),type,x:position.x??610,y:position.y??330,width:320,height:180,rotation:0,z:Math.min(1000,wbState.current.document.elements.length+10),props:{opacity:1}};
 if(type==='text')return {...base,width:420,height:110,props:{...base.props,content:'双击属性面板编辑文字',fontSize:38,color:'#17382c',fontWeight:600,align:'left'}};
 if(type==='metric'){const dev=companyDevices()[0];return {...base,width:460,height:220,props:{...base.props,deviceId:dev?.id||'',metric:'temperature',theme:'cyan',showValue:true,showChart:true}};}
 if(type==='shape')return {...base,props:{...base.props,color:'#2d8c67',radius:24}};
 if(type==='background')return {...base,width:1600,height:900,props:{...base.props,color:'#0a1f1a',gradient:true,pattern:'grid',opacity:.3}};
 if(type==='image')return {...base,width:480,height:300,props:{...base.props,src:position.src,fit:'cover',alt:'展示图片'}};
 if(type==='video')return {...base,width:520,height:300,props:{...base.props,src:position.src,autoplay:true,loop:true}};
 return {...base,width:460,height:400,props:{...base.props,src:position.src||'./assets/models/device.glb',autoRotate:true}};
}
function wbAssetUrl(src){if(typeof src!=='string')return '';if(!/^(https?:\/\/|\.\/assets\/|\/api\/whiteboards\/assets\/|data:(?:image|video)\/|data:(?:model\/gltf-binary|application\/octet-stream);)/.test(src))return '';if(wbState.public&&src.startsWith('/api/whiteboards/assets/'))return `${src}?token=${encodeURIComponent(wbState.token)}`;return src;}
function wbMetric(el){const p=el.props||{},list=wbState.public?wbState.runtimeDevices:devices,d=list.find(d=>d.id===p.deviceId);if(!d||!p.metric)return null;const value=d.values?.[p.metric];if(!Number.isFinite(value))return '—';const scene=typeof deviceScene==='function'?deviceScene(d):scenes.find(s=>s.id===d.sceneId),metric=scene?.metrics?.find(m=>m.key===p.metric);return `${value}${metric?.unit?' '+metric.unit:''}`;}
function wbMetricData(el){const p=el.props||{},list=wbState.public?wbState.runtimeDevices:devices,d=list.find(d=>d.id===p.deviceId);if(!d||!p.metric)return null;const scene=typeof deviceScene==='function'?deviceScene(d):scenes.find(s=>s.id===d.sceneId),metric=scene?.metrics?.find(m=>m.key===p.metric);const history=(d.history?.[p.metric]||[]).slice(-20),values=[...history];const cur=d.values?.[p.metric];if(Number.isFinite(cur))values.push(cur);return {value:cur,unit:metric?.unit||'',name:metric?.name||p.metric,deviceName:d.name||'',values,min:metric?.min,max:metric?.max};}
function wbMetricChart(el,width,height){const data=wbMetricData(el);if(!data)return '<div class="wb-metric-empty">请在右侧选择设备与指标</div>';const p=el.props||{},themes={cyan:{line:'#22d3ee',glow:'rgba(34,211,238,.5)',text:'#67e8f9'},green:{line:'#4ade80',glow:'rgba(74,222,128,.5)',text:'#86efac'},amber:{line:'#fbbf24',glow:'rgba(251,191,36,.5)',text:'#fde68a'},red:{line:'#f87171',glow:'rgba(248,113,113,.5)',text:'#fecaca'}};const t=themes[p.theme]||themes.cyan;const vals=data.values.filter(v=>Number.isFinite(v));if(!vals.length)return `<div class="wb-metric-empty">${data.deviceName} · ${data.name}<br>等待数据接入…</div>`;const pad=8,min=Math.min(...vals),max=Math.max(...vals),range=max-min||1,chartW=width-pad*2,chartH=height-pad*2-40;const points=vals.map((v,i)=>`${pad+(i/Math.max(1,vals.length-1))*chartW},${pad+chartH-(v-min)/range*chartH}`).join(' ');const areaPath=`M${pad},${pad+chartH} L${points.split(' ').join(' L')} L${pad+chartW},${pad+chartH} Z`;const valStr=Number.isFinite(data.value)?data.value.toFixed(1):'—',showValue=p.showValue!==false,showChart=p.showChart!==false;const chartHtml=showChart?`<svg class="wb-metric-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><defs><linearGradient id="g-${el.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${t.line}" stop-opacity=".35"/><stop offset="100%" stop-color="${t.line}" stop-opacity="0"/></linearGradient><filter id="f-${el.id}"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${[0,.25,.5,.75,1].map(g=>`<line x1="${pad}" y1="${pad+chartH*g}" x2="${pad+chartW}" y2="${pad+chartH*g}" stroke="rgba(255,255,255,.06)" stroke-width="1"/>`).join('')}<path d="${areaPath}" fill="url(#g-${el.id})"/><polyline points="${points}" fill="none" stroke="${t.line}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#f-${el.id})"/></svg>`:'';return `${chartHtml}<div class="wb-metric-head"><span class="wb-metric-name">${safe(data.deviceName)} · ${safe(data.name)}</span><span class="wb-metric-dot" style="background:${t.line}"></span></div>${showValue?`<div class="wb-metric-value" style="color:${t.text};text-shadow:0 0 18px ${t.glow}">${valStr}<small>${safe(data.unit)}</small></div>`:''}`;}
function wbTextContent(el){if(el.type==='metric')return wbMetric(el)??'—';return wbMetric(el)??el.props.content??'';}
function wbElementHtml(el,editing=false){
 const p=el.props||{},opacity=Number.isFinite(p.opacity)?p.opacity:1,style=`left:${el.x}px;top:${el.y}px;width:${el.width}px;height:${el.height}px;transform:rotate(${el.rotation||0}deg);z-index:${el.z||1};opacity:${opacity}`;
 let body='';
 if(el.type==='text'){const align=['left','center','right'].includes(p.align)?p.align:'left',weight=Number(p.fontWeight)||600,size=Math.max(8,Math.min(180,Number(p.fontSize)||32)),color=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#f2f8ed';body=`<div class="wb-text" data-live-value="${safe(el.id)}" style="font-size:${size}px;color:${color};font-weight:${weight};text-align:${align}">${safe(wbTextContent(el))}</div>`;}
 if(el.type==='shape'){const color=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#2d8c67',radius=Math.max(0,Math.min(400,Number(p.radius)||0));body=`<div class="wb-shape" style="background:${color};border-radius:${radius}px"></div>`;}
 if(el.type==='background'){const color=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#0a1f1a',pat=p.pattern||'none';const bg=p.gradient!==false?`linear-gradient(135deg,${color},${p.colorEnd||'#14352a'})`:color;const overlay=pat==='grid'?'<div class="wb-bg-grid"></div>':pat==='dots'?'<div class="wb-bg-dots"></div>':pat==='circuit'?'<div class="wb-bg-circuit"></div>':'';body=`<div class="wb-background" style="background:${bg}">${overlay}</div>`;}
 if(el.type==='metric'){body=`<div class="wb-metric-card" data-live-value="${safe(el.id)}">${wbMetricChart(el,el.width,el.height)}</div>`;}
 if(el.type==='image'){const src=wbAssetUrl(p.src);body=src?`<img src="${safe(src)}" alt="${safe(p.alt||'展示图片')}" draggable="false" style="object-fit:${p.fit==='contain'?'contain':'cover'}">`:'<div class="wb-media-empty">图片资源不可用</div>';}
 if(el.type==='video'){const src=wbAssetUrl(p.src);body=src?`<video src="${safe(src)}" ${editing?'':'controls'} ${p.autoplay!==false?'autoplay':''} ${p.loop!==false?'loop':''} muted playsinline></video>`:'<div class="wb-media-empty">视频资源不可用</div>';}
 if(el.type==='model'){const src=wbAssetUrl(p.src);body=src?`<canvas data-3d-src="${safe(src)}" data-src="${safe(src)}" data-auto-rotate="${p.autoRotate!==false}" aria-label="可旋转缩放的三维设备模型"></canvas><span class="wb-model-hint">3D · 拖动旋转 / 滚轮缩放</span>`:'<div class="wb-media-empty">三维模型不可用</div>';}
 const handles=editing&&wbState.selected===el.id?`<span class="wb-move-handle" data-wb-move title="拖动此条移动组件">⋮⋮ 拖动移动</span><span class="wb-rotate" data-wb-rotate title="旋转"></span><span class="wb-delete-btn" data-wb-delete-inline title="删除组件">×</span>${['nw','n','ne','e','se','s','sw','w'].map(h=>`<i class="wb-handle wb-${h}" data-wb-handle="${h}"></i>`).join('')}${p.locked?'<span class="wb-lock">已锁定</span>':''}`:'';
 return `<div class="wb-element wb-type-${el.type}${editing&&wbState.selected===el.id?' selected':''}${p.locked?' locked':''}" data-element-id="${safe(el.id)}" style="${style}">${body}${handles}</div>`;
}
function wbCanvasHtml(editing=false){const doc=wbState.current.document,c=doc.canvas;return `<div id="${editing?'wb-canvas':'wb-public-canvas'}" class="wb-canvas${c.grid&&editing?' show-grid':''}" style="background:linear-gradient(135deg,${safe(c.background)},${safe(c.backgroundEnd)})">${doc.elements.slice().sort((a,b)=>a.z-b.z).map(el=>wbElementHtml(el,editing)).join('')}</div>`;}
/* ===== 数据展示：公司大屏及设备指标图表 ===== */
const showcaseState={charts:[],observer:null,timer:null,baseByKey:new Map(),loadingKey:'',summaryKey:'',summary:null};
let showcaseDeviceId=null,showcaseMetricKeys=[],showcaseMetricOwner='',showcaseNewKey='';
let showcaseTab='map'; // 地图大屏、原监测模板与设备图表共用数据展示入口
let boardTemplate=null; // 监测大屏内的模板：null=模板选择页，'green'=模板一（清新绿）
// 逐级下钻：年（按月均值）→ 月（按日均值）→ 日（按小时均值）
let showcaseLevel='year',showcaseAnchor=0;
const SHOWCASE_COLORS=['#386f52','#547ee8','#2aa198','#d98e32','#7c6bd6','#c96a8a','#4e7a4c','#e03131'];
const SHOWCASE_PIE_COLORS=['#386f52','#547ee8','#2aa198','#d98e32','#7c6bd6','#c96a8a','#4e7a4c','#e03131','#3f8fa8','#b5651d','#6b7280','#a3559a'];
const SHOWCASE_TYPES={line:'折线',bar:'柱状',pie:'饼图'};
const SHOWCASE_TYPE_ORDER=['line','bar','pie'];
const showcaseChartTypes=new Map();
function showcaseChartType(deviceId,metricKey){return showcaseChartTypes.get(`${deviceId}|${metricKey}`)||'line';}
// 时间下钻层级：年（按月，最多 3 年 36 个点）→ 月（按日）→ 日（按小时，24 个点）
const SHOWCASE_LEVELS={year:{bucket:'month',hint:'近 3 年 · 每月均值'},month:{bucket:'day',hint:'当月 · 每日均值'},day:{bucket:'hour',hint:'当天 · 每小时均值'},minute:{bucket:'minute',hint:'该小时 · 每分钟真实值'}};
const SHOWCASE_LEVEL_ORDER=['year','month','day','minute'];
const SHOWCASE_YEARS=3;
function showcaseMonthStart(ts){const d=new Date(ts);return new Date(d.getFullYear(),d.getMonth(),1).getTime();}
function showcaseYearWindow(){const now=new Date();return {start:new Date(now.getFullYear(),now.getMonth()-(SHOWCASE_YEARS*12-1),1).getTime(),end:new Date(now.getFullYear(),now.getMonth()+1,1).getTime(),count:SHOWCASE_YEARS*12};}
function showcaseMonthWindow(anchor){const d=new Date(anchor);const start=new Date(d.getFullYear(),d.getMonth(),1).getTime();const end=new Date(d.getFullYear(),d.getMonth()+1,1).getTime();return {start,end,count:Math.round((end-start)/86400000)};}
function showcaseDayWindow(anchor){const d=new Date(anchor);const start=new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime();return {start,end:start+86400000,count:24};}
// 小时视图：所选整点内按 1 分钟一档，共 60 个采样点
function showcaseMinuteWindow(anchor){const start=Math.floor(anchor/3600000)*3600000;return {start,end:start+3600000,count:60};}
function showcaseWindow(){return showcaseLevel==='year'?showcaseYearWindow():showcaseLevel==='month'?showcaseMonthWindow(showcaseAnchor):showcaseLevel==='minute'?showcaseMinuteWindow(showcaseAnchor):showcaseDayWindow(showcaseAnchor);}
function showcaseSlotStarts(){
 const w=showcaseWindow(),out=[];
 if(showcaseLevel==='year'){const d=new Date(w.start);for(let i=0;i<w.count;i++)out.push(new Date(d.getFullYear(),d.getMonth()+i,1).getTime());}
 else if(showcaseLevel==='month'){const d0=new Date(w.start);for(let i=0;i<w.count;i++)out.push(new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()+i).getTime());}
 else if(showcaseLevel==='minute'){for(let i=0;i<w.count;i++)out.push(w.start+i*60000);}
 else{for(let i=0;i<w.count;i++)out.push(w.start+i*3600000);}
 return out;
}
// 横坐标：年视图 2024-03；月视图 03-05；日视图 05-14；小时视图 14:26
function showcaseAxisLabel(value){const d=new Date(value),pad=n=>String(n).padStart(2,'0');return showcaseLevel==='year'?`${d.getFullYear()}-${pad(d.getMonth()+1)}`:showcaseLevel==='month'?`${pad(d.getMonth()+1)}-${pad(d.getDate())}`:showcaseLevel==='minute'?`${pad(d.getHours())}:${pad(d.getMinutes())}`:`${pad(d.getDate())}-${pad(d.getHours())}`;}
function showcaseAxisLabels(){return showcaseSlotStarts().map(showcaseAxisLabel);}
// 逐级下钻的面包屑：近 3 年 › 2024 年 5 月 › 2024-05-12
function showcaseCrumbBar(){
 const pad=n=>String(n).padStart(2,'0'),items=[{label:`近 ${SHOWCASE_YEARS} 年（按月）`,level:'year',anchor:0}];
 if(showcaseLevel!=='year'){const d=new Date(showcaseAnchor);items.push({label:`${d.getFullYear()} 年 ${d.getMonth()+1} 月（按日）`,level:'month',anchor:showcaseMonthStart(showcaseAnchor)});}
 if(showcaseLevel==='day'||showcaseLevel==='minute'){const d=new Date(showcaseAnchor);items.push({label:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}（按小时）`,level:'day',anchor:showcaseDayWindow(showcaseAnchor).start});}
 if(showcaseLevel==='minute'){const d=new Date(showcaseAnchor);items.push({label:`${pad(d.getHours())}:00（每分钟）`,level:'minute',anchor:showcaseMinuteWindow(showcaseAnchor).start});}
 return `<div class="showcase-crumbs">${items.map((it,i)=>`<button type="button" class="showcase-crumb${i===items.length-1?' active':''}" data-showcase-level="${it.level}" data-showcase-anchor="${it.anchor}">${it.label}</button>`).join('<span class="showcase-crumb-sep">›</span>')}</div>`;
}
// 拉取当前层级的时间窗聚合结果（服务端按小时聚合表统计，历史最长 3 年）
async function showcaseFetchSummary(deviceId){
 const w=showcaseWindow(),bucket=SHOWCASE_LEVELS[showcaseLevel].bucket;
 const q=`./api/devices/${encodeURIComponent(deviceId)}/summary?start=${Math.floor(w.start/1000)}&end=${Math.floor(w.end/1000)}&bucket=${bucket}`;
 try{const res=await fetch(q,{credentials:'same-origin',cache:'no-store'});if(!res.ok)return null;return await res.json();}catch{return null;}
}
// 把聚合结果对齐到当前层级的槽位；同一指标兼容常见报文别名
const SHOWCASE_METRIC_ALIASES={temperature:['temp','t','T'],humidity:['hum','h','rh','RH'],ammonia:['nh3','NH3']};
function showcaseSummarySeries(json,metrics,starts){
 const byStart=new Map((json?.slots||[]).map(s=>[s.start,s.metrics||{}])),out=Object.create(null);
 for(const m of metrics){
  const keys=[m.key].concat(SHOWCASE_METRIC_ALIASES[m.key]||[]),arr=new Array(starts.length).fill(null);
  starts.forEach((ts,i)=>{const bag=byStart.get(ts);if(!bag)return;for(const key of keys){const hit=bag[key];if(hit&&Number.isFinite(hit.avg)){arr[i]=hit.avg;break;}}});
  out[m.key]=arr;
 }
 return out;
}
// 整点聚合：同一小时内的采样取平均，收敛为「该小时」一个点
function showcaseHourly(points){
 const buckets=new Map();
 for(const [t,v] of points){const h=Math.floor(t/3600000)*3600000;const arr=buckets.get(h);if(arr)arr.push(v);else buckets.set(h,[v]);}
 return [...buckets.entries()].map(([h,arr])=>[h,Math.round(arr.reduce((a,b)=>a+b,0)/arr.length*10)/10]).sort((a,b)=>a[0]-b[0]);
}
// 虚拟数据：缺失整点暂用平滑模拟值填充（按 设备+指标+绝对小时 确定性生成，刷新不跳变，真实数据到达后自动替换）
function showcaseHash(str){let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0)/4294967295;}
function showcaseMockValue(metric,deviceId,ts){
 const hasRange=Number.isFinite(metric.min)&&Number.isFinite(metric.max)&&metric.max>metric.min;
 const lo=hasRange?metric.min:0,hi=hasRange?metric.max:100;
 const mid=(lo+hi)/2,amp=(hi-lo)*0.3;
 const d=new Date(ts);
 const wave=showcaseLevel==='year'?Math.sin((d.getMonth()+1)/12*Math.PI*2)*0.5+Math.sin((d.getMonth()+1)/3.1)*0.25
  :showcaseLevel==='month'?Math.sin(d.getDate()/31*Math.PI*2)*0.35+Math.sin(d.getDate()/2.6)*0.3
  :showcaseLevel==='minute'?Math.sin((d.getMinutes()+1)/60*Math.PI*2)*0.4+Math.sin((d.getMinutes()+1)/7)*0.25
  :Math.sin((d.getHours()+1)/4.2)*0.65+Math.sin((d.getHours()+1)/1.7)*0.2;
 const noise=(showcaseHash(`${deviceId}:${metric.key}:${ts}`)*2-1)*0.35;
 const v=Math.max(lo,Math.min(hi,mid+amp*(wave+noise*0.5)));
 return Math.round(v*10)/10;
}
function showcaseLivePoints(d,metric){
 const vals=d.history?.[metric.key]||[],times=d.historyTimes?.[metric.key]||[],out=[];
 vals.forEach((v,i)=>{if(!Number.isFinite(v))return;const t=times[i]?new Date(times[i]).getTime():Date.now()-(vals.length-1-i)*30000;out.push([t,v]);});
 return out;
}
/* ===== 监测大屏：图一模块布局（设备总数 / 警告 / 地图 / 传感器数据×2）× 清新绿大屏风格 ===== */
function boardTabBar(){
 const tabs=[['map','environment','地图大屏'],['screen','grid','监测大屏'],['charts','eye','数据展示']];
 return `<div class="board-tabs" role="tablist" aria-label="数据展示视图">${tabs.map(([id,ic,label])=>`<button type="button" role="tab" aria-selected="${showcaseTab===id}" class="board-tab${showcaseTab===id?' active':''}" data-board-tab="${id}">${icon(ic)}<span>${label}</span></button>`).join('')}</div>`;
}
function boardStatusList(){
 // 与设备管理页 status() 同口径：正常 / 预警 / 离线 / 待激活
 const list=companyDevices().map(d=>effective(d));
 const online=list.filter(d=>d.online);
 const warning=online.filter(d=>alarms(deviceScene(d),d).length);
 const pending=list.filter(d=>!d.online&&d.provisioned&&!d.lastSeen);
 const offline=list.filter(d=>!d.online&&!(d.provisioned&&!d.lastSeen));
 return {list,online,warning,pending,offline};
}
function boardHouseGroups(list){
 // 按安装位置的猪舍前缀分组：「1 号猪舍 · 东侧」→「1 号猪舍」
 const map=new Map();
 for(const d of list){const house=(d.location||'未分区').split('·')[0].trim()||'未分区';if(!map.has(house))map.set(house,[]);map.get(house).push(d);}
 return [...map.entries()].map(([name,devices])=>({name,devices}));
}
function boardMetrics(){
 // 汇总本公司全部场景的监测指标（按 key 去重）
 const out=new Map();
 for(const raw of companyDevices()){const s=deviceScene(effective(raw));(s?.metrics||[]).forEach(m=>{if(!out.has(m.key))out.set(m.key,{...m});});}
 return [...out.values()];
}
function boardAlarmRows(){
 return boardStatusList().warning.flatMap(d=>{const s=deviceScene(d);return alarms(s,d).map(m=>({device:d,metric:m,cfg:metricConfig(s,d,m)}));});
}
function boardMetricRows(){
 const list=boardStatusList().list;
 return boardMetrics().map(m=>{
  const vals=list.filter(d=>d.online&&Number.isFinite(d.values?.[m.key])).map(d=>d.values[m.key]);
  const value=vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null;
  const cfgs=list.map(d=>metricConfig(deviceScene(d),d,m)).filter(c=>Number.isFinite(c.min)&&Number.isFinite(c.max));
  const min=cfgs.length?Math.min(...cfgs.map(c=>c.min)):null,max=cfgs.length?Math.max(...cfgs.map(c=>c.max)):null;
  return {name:m.name,unit:m.unit||'',value,min,max,bad:Number.isFinite(value)&&Number.isFinite(min)&&Number.isFinite(max)&&(value<min||value>max)};
 });
}
function boardHouseData(groups){
 return [groups.map(g=>g.devices.filter(d=>d.online&&!alarms(deviceScene(d),d).length).length),
  groups.map(g=>g.devices.filter(d=>d.online&&alarms(deviceScene(d),d).length).length),
  groups.map(g=>g.devices.filter(d=>!d.online&&!(d.provisioned&&!d.lastSeen)).length),
  groups.map(g=>g.devices.filter(d=>!d.online&&d.provisioned&&!d.lastSeen).length)];
}
function boardAlarmHtml(rows){
 if(!rows.length)return `<div class="board-empty">${icon('check')}<p>当前没有告警，各项指标均在范围内。</p></div>`;
 return rows.slice(0,8).map(({device:d,metric:m,cfg})=>`<div class="board-alarm-row"><span class="board-alarm-name">${safe(d.name)}</span><span class="board-alarm-metric">${safe(m.name)} <b>${Number.isFinite(d.values?.[m.key])?safe(d.values[m.key]):'—'}<small>${safe(m.unit||'')}</small></b></span><span class="board-alarm-range">阈值 ${safe(cfg.min)} ~ ${safe(cfg.max)}</span></div>`).join('')+(rows.length>8?`<p class="board-more">还有 ${rows.length-8} 项，请前往告警中心查看</p>`:'');
}
function boardSensorHtml(){
 const rows=[...boardStatusList().warning,...boardStatusList().offline,...boardStatusList().pending,...boardStatusList().online.filter(d=>!alarms(deviceScene(d),d).length)].slice(0,20);
 return rows.map(d=>{
  const s=deviceScene(d),[label,color]=status(s,d);
  return `<div class="board-sensor-row"><span class="board-dot ${color}" title="${safe(label)}"></span><strong>${safe(d.name)}</strong><span class="board-sensor-vals">${(s?.metrics||[]).map(m=>{const v=d.values?.[m.key],c=metricConfig(s,d,m),bad=Number.isFinite(v)&&Number.isFinite(c.min)&&Number.isFinite(c.max)&&(v<c.min||v>c.max);return `<i>${safe(m.name)} <b class="${bad?'bad':''}">${Number.isFinite(v)?safe(v):'—'}${safe(m.unit||'')}</b></i>`;}).join('')||'<i>暂无数据</i>'}</span></div>`;
 }).join('')||'<p class="board-more">暂无设备。</p>';
}
const BOARD_TEMPLATES=[
 {id:'green',name:'模板一',desc:'清新绿 · 环境监测',available:true},
 {id:'t2',name:'模板二',desc:'科技蓝 · 敬请期待',available:false},
 {id:'t3',name:'模板三',desc:'暗夜黑金 · 敬请期待',available:false},
 {id:'t4',name:'模板四',desc:'暖橙牧场 · 敬请期待',available:false},
 {id:'t5',name:'模板五',desc:'靛蓝海洋 · 敬请期待',available:false},
 {id:'t6',name:'模板六',desc:'青竹翠影 · 敬请期待',available:false},
 {id:'t7',name:'模板七',desc:'樱粉田园 · 敬请期待',available:false},
 {id:'t8',name:'模板八',desc:'灰白简约 · 敬请期待',available:false},
];
function boardTemplatePage(){
 return `<div class="board-templates-page"><header class="board-templates-head"><div><span class="board-kicker">TEMPLATE GALLERY</span><h1>选择大屏模板</h1><p>目前提供 1 套模板，更多风格持续开发中</p></div></header><div class="board-templates">${BOARD_TEMPLATES.map(t=>`<button type="button" class="board-template-card${t.available?' available':''}" data-board-template="${t.available?t.id:''}" ${t.available?'':'disabled aria-disabled="true"'}><span class="board-template-preview${t.available?'':' pending'}"><i class="p-side"></i><i class="p-side"></i><i class="p-map"></i><i class="p-side"></i><i class="p-side"></i></span><span class="board-template-meta"><strong>${t.name}</strong><small>${t.desc}</small></span>${t.available?'<span class="board-template-badge ok">点击进入</span>':'<span class="board-template-badge soon">待开发</span>'}</button>`).join('')}</div></div>`;
}
function boardScreenPage(){
 const {list,online}=boardStatusList(),groups=boardHouseGroups(list),rows=boardAlarmRows(),metrics=boardMetricRows();
 const updated=new Date().toLocaleTimeString('zh-CN',{hour12:false});
 return `<div class="board-screen"><header class="board-top"><div class="board-heading"><button type="button" class="board-back" data-board-back title="返回模板选择">${icon('arrow')}<span>模板</span></button><div class="board-title"><i></i><div><span class="board-kicker">LIVE MONITORING</span><h1>智慧牧场 · 环境监测大屏</h1></div></div><button type="button" class="board-present-btn" id="board-present">⛶ 全屏演示</button></div><div class="board-kpis">${[['device','设备总数',list.length],['eye','在线设备',online.length],['bell','数据告警',rows.length]].map(([ic,label,value])=>`<div class="board-kpi"><span class="board-kpi-icon">${icon(ic)}</span><b>${value}</b><small>${label}</small></div>`).join('')}</div></header><div class="board-grid"><div class="board-col"><section class="board-card"><div class="board-card-head"><h2>${icon('device')} 设备总数</h2><span>共 ${list.length} 台</span></div><div class="board-chart" id="board-house-chart" role="img" aria-label="各猪舍设备状态统计"></div></section><section class="board-card"><div class="board-card-head"><h2>${icon('temperature')} 传感器数据</h2><span>全公司均值</span></div><div class="board-chart" id="board-metric-chart" role="img" aria-label="传感器均值统计"></div></section></div><section class="board-card board-map-card"><div class="board-card-head"><h2>${icon('grid')} 地图 · 采集点分布</h2><span>${groups.length} 个区域</span></div><div class="device-map board-map" id="device-map" data-map-style="amap://styles/fresh" data-map-state="loading"><span class="device-map-status">正在加载高德地图…</span></div><div class="board-legend"><span><i class="normal"></i>正常</span><span><i class="warn"></i>告警</span><span><i class="off"></i>离线</span></div></section><div class="board-col"><section class="board-card"><div class="board-card-head"><h2>${icon('bell')} 警告</h2><span>${rows.length} 项</span></div><div class="board-alarm-list" id="board-alarm-list">${boardAlarmHtml(rows)}</div></section><section class="board-card"><div class="board-card-head"><h2>${icon('task')} 传感器数据</h2><span>实时读数</span></div><div class="board-sensor-list" id="board-sensor-list">${boardSensorHtml()}</div></section></div></div><footer class="board-footer"><span>${safe(company()?.name||'')} · ${metrics.map(m=>safe(m.name)).join(' / ')||'环境监测'}</span><span>数据更新于 ${updated}</span></footer></div>`;
}
const boardState={charts:[],observer:null,timer:null};
function disposeBoardScreen(){
 clearInterval(boardState.timer);boardState.timer=null;
 boardState.observer?.disconnect();boardState.observer=null;
 for(const c of boardState.charts)try{c.dispose();}catch{}
 boardState.charts=[];
 // 离开大屏时退出全屏演示，避免残留铺满状态
 if(document.body.classList.contains('board-presenting'))setBoardPresent(false);
}
// 大屏 PPT 式全屏演示：隐藏导航铺满整屏，图表随窗口自适应拉伸
function setBoardPresent(on){
 document.body.classList.toggle('board-presenting',on);
 const btn=document.querySelector('#board-present');
 if(btn)btn.textContent=on?'✕ 退出演示':'⛶ 全屏演示';
 if(on){const el=document.documentElement;if(el.requestFullscreen)el.requestFullscreen().catch(()=>{});}
 else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 setTimeout(()=>{for(const c of boardState.charts)try{c.resize();}catch{}},80);
}
function bindBoardScreen(){
 disposeShowcase();
 const root=document.querySelector('#showcase-root');if(!root)return;
 root.querySelectorAll('[data-board-tab]').forEach(b=>b.onclick=()=>{showcaseTab=b.dataset.boardTab;showcaseDeviceId=null;disposeShowcase();disposeBoardScreen();render();});
 // 模板选择：仅可用模板可点击；返回按钮回到模板选择页
 root.querySelectorAll('[data-board-template]').forEach(b=>b.onclick=()=>{if(!b.dataset.boardTemplate)return;boardTemplate=b.dataset.boardTemplate;disposeBoardScreen();render();});
 const back=root.querySelector('[data-board-back]');if(back)back.onclick=()=>{boardTemplate=null;disposeBoardScreen();render();};
 const present=root.querySelector('#board-present');
 if(present){present.textContent=document.body.classList.contains('board-presenting')?'✕ 退出演示':'⛶ 全屏演示';present.onclick=()=>setBoardPresent(!document.body.classList.contains('board-presenting'));}
 if(!window.echarts)return;
 const {list}=boardStatusList(),groups=boardHouseGroups(list),rows=boardMetricRows();
 const houseEl=document.querySelector('#board-house-chart');
 if(houseEl){
  const data=boardHouseData(groups);
  const chart=echarts.init(houseEl);
  chart.setOption({animation:false,grid:{left:38,right:14,top:36,bottom:26},
   tooltip:{trigger:'axis',backgroundColor:'#ffffff',borderColor:'#dfe5df',textStyle:{color:'#23332a',fontSize:12}},
   legend:{top:0,left:'center',itemWidth:10,itemHeight:10,textStyle:{color:'#5c6b60',fontSize:11}},
   xAxis:{type:'category',data:groups.map(g=>g.name),axisLine:{lineStyle:{color:'#cdd6cd'}},axisLabel:{color:'#7a8a7d',fontSize:11,interval:0}},
   yAxis:{type:'value',minInterval:1,axisLabel:{color:'#7a8a7d',fontSize:11},splitLine:{lineStyle:{color:'#eef2ee'}}},
   series:[['正常运行','#386f52'],['预警','#e8590c'],['离线','#adb5bd'],['待激活','#4dabf7']].map(([name,color],i)=>({name,type:'bar',stack:'total',barMaxWidth:26,itemStyle:{color},data:data[i]}))});
  boardState.charts.push(chart);
 }
 const metricEl=document.querySelector('#board-metric-chart');
 if(metricEl){
  const chart=echarts.init(metricEl);
  chart.setOption({animation:false,grid:{left:64,right:52,top:14,bottom:26},
   tooltip:{trigger:'item',backgroundColor:'#ffffff',borderColor:'#dfe5df',textStyle:{color:'#23332a',fontSize:12},formatter:p=>{const r=rows[p.dataIndex];return `${r.name}：${Number.isFinite(r.value)?Math.round(r.value*10)/10:'—'} ${r.unit}${Number.isFinite(r.min)?`<br/>阈值 ${r.min} ~ ${r.max} ${r.unit}`:''}`;}},
   xAxis:{type:'value',axisLabel:{color:'#7a8a7d',fontSize:10},splitLine:{lineStyle:{color:'#eef2ee'}}},
   yAxis:{type:'category',data:rows.map(r=>r.name),axisLine:{lineStyle:{color:'#cdd6cd'}},axisLabel:{color:'#5c6b60',fontSize:12}},
   series:[{type:'bar',barMaxWidth:18,label:{show:true,position:'right',color:'#2c4234',fontSize:11,fontWeight:700,formatter:p=>{const r=rows[p.dataIndex];return Number.isFinite(r.value)?`${Math.round(r.value*10)/10} ${r.unit}`:'—';}},data:rows.map(r=>({value:Number.isFinite(r.value)?Math.round(r.value*10)/10:null,itemStyle:{color:r.bad?'#e03131':'#386f52',borderRadius:[0,6,6,0]}}))}]});
  boardState.charts.push(chart);
 }
 boardState.observer=new ResizeObserver(()=>{for(const c of boardState.charts)try{c.resize();}catch{}});
 boardState.observer.observe(root);
 // 定时同步真实读数：KPI、警告列表、实时读数与两张图表（大屏在 showcase-root 内，live patch 不触碰）
 clearInterval(boardState.timer);
 boardState.timer=setInterval(()=>{
  if(view!=='whiteboards'||showcaseTab!=='screen'){disposeBoardScreen();return;}
  boardSync();
 },8000);
}
function boardSync(){
 const {list,online}=boardStatusList(),groups=boardHouseGroups(list),rows=boardMetricRows(),alarmsRows=boardAlarmRows();
 document.querySelectorAll('.board-kpi b').forEach((el,i)=>{const value=[list.length,online.length,alarmsRows.length][i];if(value!==undefined)el.textContent=value;});
 const alarmList=document.querySelector('#board-alarm-list');if(alarmList)alarmList.innerHTML=boardAlarmHtml(alarmsRows);
 const sensorList=document.querySelector('#board-sensor-list');if(sensorList)sensorList.innerHTML=boardSensorHtml();
 const houseChart=document.querySelector('#board-house-chart')&&echarts.getInstanceByDom(document.querySelector('#board-house-chart'));
 if(houseChart){const data=boardHouseData(groups);houseChart.setOption({series:data.map(values=>({data:values}))});}
 const metricChart=document.querySelector('#board-metric-chart')&&echarts.getInstanceByDom(document.querySelector('#board-metric-chart'));
 if(metricChart)metricChart.setOption({yAxis:{data:rows.map(r=>r.name)},series:[{label:{formatter:p=>{const r=rows[p.dataIndex];return Number.isFinite(r.value)?`${Math.round(r.value*10)/10} ${r.unit}`:'—';}},data:rows.map(r=>({value:Number.isFinite(r.value)?Math.round(r.value*10)/10:null,itemStyle:{color:r.bad?'#e03131':'#386f52',borderRadius:[0,6,6,0]}}))}]});
}
function showcaseDevicePicker(){
 const list=companyDevices();
 return `<div class="showcase-page"><header class="showcase-head"><div><span class="showcase-kicker">REALTIME / TELEMETRY</span><h1>数据展示</h1><p>选择一台设备，查看它近 2 天的监测数据走势与实时更新</p></div><div class="showcase-meta"><span>${list.length} 台设备</span></div></header><div class="showcase-device-grid">${list.map(raw=>{const d=effective(raw),s=deviceScene(d),n=s?alarms(s,d).length:0;return `<button class="showcase-device-card" data-showcase-device="${safe(d.id)}"><div class="showcase-device-top"><strong>${safe(d.name)}</strong><span class="showcase-device-status ${d.online?'on':'off'}">${d.online?'● 在线':'● 离线'}</span></div><p>${safe(d.location||d.id)} · ${s?s.metrics.length:0} 项监测指标</p>${n?`<span class="showcase-device-alarm">${n} 项数据异常</span>`:'<span class="showcase-device-ok">数据正常</span>'}<span class="showcase-device-enter">查看数据 ${icon('arrow')}</span></button>`;}).join('')||'<p class="dashboard-empty">本公司暂无设备，请先接入设备。</p>'}</div></div>`;
}
function showcaseDevicePage(d){
 const s=deviceScene(d),metrics=s?s.metrics:[];
 const selected=showcaseMetricKeys.map(key=>metrics.find(m=>m.key===key)).filter(Boolean);
 return `<div class="showcase-page"><header class="showcase-head"><div><button class="showcase-back" id="showcase-back">${icon('arrow')} ${showcaseTab==='map'?'返回地图大屏':'返回设备列表'}</button><h1>${safe(d.name)}</h1><p>${safe(d.location||d.id)} · <span class="showcase-device-status ${d.online?'on':'off'}">${d.online?'● 在线':'● 离线'}</span> · ${metrics.length} 项监测指标 · ${SHOWCASE_LEVELS[showcaseLevel].hint}${showcaseLevel==='minute'?'':' · 点击数据点可继续下钻'}</p></div><div class="showcase-meta"><button class="secondary" id="showcase-present">⛶ 全屏演示</button><button class="secondary" id="showcase-refresh">↻ 刷新数据</button><span class="showcase-updated">更新于 ${new Date().toLocaleTimeString('zh-CN',{hour12:false})}</span></div></header>${showcaseCrumbBar()}${metrics.length?`<div class="showcase-metric-tabs" role="group" aria-label="选择要展示的数据">${metrics.map(m=>{const cur=d.values[m.key],on=showcaseMetricKeys.includes(m.key);return `<button type="button" class="showcase-metric-tab${on?' active':''}" data-showcase-metric="${safe(m.key)}" aria-pressed="${on}">${icon(m.icon)}<span>${safe(m.name)}</span><b>${Number.isFinite(cur)?safe(cur):'—'}<small>${safe(m.unit||'')}</small></b>${on?'<i class="showcase-metric-check">✓</i>':''}</button>`;}).join('')}</div>${selected.length?`<div class="showcase-grid">${selected.map(m=>{const v=d.values[m.key],type=showcaseChartType(d.id,m.key),fresh=m.key===showcaseNewKey;return `<section class="showcase-card"><div class="showcase-card-head"><div class="showcase-card-label"><span class="showcase-card-title">${icon(m.icon)} ${safe(m.name)}</span><button type="button" class="showcase-card-switch" data-showcase-switch="${safe(m.key)}" title="切换图表类型">${SHOWCASE_TYPES[type]}</button></div><span class="showcase-card-now">${Number.isFinite(v)?safe(v):'—'} <small>${safe(m.unit||'')}</small></span></div><div class="showcase-chart${fresh?' is-new':''}" id="showcase-chart-${safe(m.key)}" tabindex="0" role="img" aria-label="${safe(m.name)}趋势图，点击可下钻查看" data-metric="${safe(m.key)}" data-chart-type="${type}"></div></section>`;}).join('')}</div>`:'<p class="dashboard-empty">请点击上方指标，选择要展示的数据。</p>'}`:'<p class="dashboard-empty">等待设备首次上报后显示指标。</p>'}</div>`;
}
function showcasePage(){
 const tab=boardTabBar();
 if(showcaseTab==='map'&&!showcaseDeviceId)return showcaseDashboardPage();
 if(showcaseTab==='screen')return `<div class="showcase-root" id="showcase-root">${tab}${boardTemplate?boardScreenPage():boardTemplatePage()}</div>`;
 const raw=companyDevices().find(d=>d.id===showcaseDeviceId);
 if(!raw){showcaseDeviceId=null;return `<div class="showcase-root" id="showcase-root">${tab}${showcaseDevicePicker()}</div>`;}
 if(showcaseMetricOwner!==raw.id){showcaseMetricOwner=raw.id;showcaseMetricKeys=[];showcaseNewKey='';showcaseLevel='year';showcaseAnchor=0;showcaseState.summary=null;showcaseState.summaryKey='';}
 const scene=deviceScene(raw);
 if(!showcaseMetricKeys.length&&scene?.metrics?.length){showcaseMetricKeys=[scene.metrics[0].key];showcaseNewKey=scene.metrics[0].key;}
 return `<div class="showcase-root" id="showcase-root">${tab}${showcaseDevicePage(effective(raw))}</div>`;
}
function showcaseOption(metric,color,type,min,max){
 type=type||'line';
 const hasRange=Number.isFinite(min)&&Number.isFinite(max);
 if(type==='pie'){
  return {animation:false,
   tooltip:{trigger:'item',backgroundColor:'#ffffff',borderColor:'#dfe5df',textStyle:{color:'#23332a',fontSize:12},
    formatter:p=>`${p.name}<br/>均值 ${p.value} ${metric.unit||''}（${p.percent}%）`},
   series:[{name:metric.name,type:'pie',roseType:'radius',radius:['14%','72%'],center:['50%','52%'],
    itemStyle:{borderColor:'#ffffff',borderWidth:2},avoidLabelOverlap:true,
    label:{show:true,color:'#5c6b60',fontSize:10,formatter:p=>p.value!=null?`${p.name} ${p.value}`:''},
    labelLine:{length:6,length2:8,lineStyle:{color:'#cdd6cd'}},
    data:[]}]};
 }
 return {animation:false,
  grid:{left:52,right:48,top:20,bottom:56},
  tooltip:{trigger:'axis',axisPointer:{type:type==='bar'?'shadow':'line',lineStyle:{color:'#386f52',opacity:.4}},
   backgroundColor:'#ffffff',borderColor:'#dfe5df',textStyle:{color:'#23332a',fontSize:12},
   formatter:params=>{const list=(Array.isArray(params)?params:[params]).filter(p=>Number.isFinite(p.value));if(!list.length)return '';const hit=list[0],bad=hasRange&&(hit.value<min||hit.value>max),tone=bad?'#e03131':'#23332a';const dot=`<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${bad?'#e03131':color};margin-right:6px"></span>`;return `<div style="color:${tone}">${hit.axisValue}<br/>${dot}${metric.name}：${hit.value} ${metric.unit||''}${bad?' <b>（超出范围）</b>':''}</div>`;}},
  xAxis:{type:'category',boundaryGap:type==='bar',data:showcaseAxisLabels(),axisLine:{lineStyle:{color:'#cdd6cd'}},axisLabel:{color:'#7a8a7d',fontSize:10,rotate:45,interval:showcaseLevel==='minute'?1:0,hideOverlap:false,showMinLabel:true,showMaxLabel:true},splitLine:{show:false}},
  yAxis:{type:'value',scale:true,axisLabel:{color:'#7a8a7d',fontSize:11},splitLine:{lineStyle:{color:'#eef2ee'}}},
  series:[type==='bar'
   ?{name:metric.name,type:'bar',barMaxWidth:14,itemStyle:{color,borderRadius:[4,4,0,0]},data:[]}
   :{name:metric.name,type:'line',smooth:true,smoothMonotone:'x',showSymbol:false,symbol:'circle',symbolSize:7,triggerLineEvent:true,data:[],lineStyle:{width:2.5,color},itemStyle:{color},areaStyle:{opacity:.08,color}},
   type==='bar'?null:{name:`${metric.name}异常`,type:'line',showSymbol:true,symbol:'circle',symbolSize:9,data:[],lineStyle:{width:0,opacity:0},itemStyle:{color:'#e03131',borderColor:'#ffffff',borderWidth:1.5},z:5}].filter(Boolean)};
}
function disposeShowcase(){
 disposeShowcaseDashboard();
 clearInterval(showcaseState.timer);showcaseState.timer=null;
 showcaseState.observer?.disconnect();showcaseState.observer=null;
 for(const c of showcaseState.charts)try{c.dispose();}catch{}
 showcaseState.charts=[];showcaseState.loadingKey='';
 if(document.body.classList.contains('showcase-presenting'))setShowcasePresent(false);
}
// 全屏演示：铺满整个屏幕，类似 PPT 放映
function setShowcasePresent(on){
 document.body.classList.toggle('showcase-presenting',on);
 const btn=document.querySelector('#showcase-present');
 if(btn)btn.textContent=on?'✕ 退出演示':'⛶ 全屏演示';
 if(on){
  const el=document.documentElement;
  if(el.requestFullscreen)el.requestFullscreen().catch(()=>{});
 }else if(document.fullscreenElement){
  document.exitFullscreen().catch(()=>{});
 }
 setTimeout(()=>{for(const c of showcaseState.charts)try{c.resize();}catch{}},80);
}
document.addEventListener('fullscreenchange',()=>{
 if(!document.fullscreenElement&&document.body.classList.contains('showcase-presenting'))setShowcasePresent(false);
 if(!document.fullscreenElement&&document.body.classList.contains('board-presenting'))setBoardPresent(false);
});
// 后端与 MQTT 数据保留缺失槽位；只有静态演示设备可以生成模拟数据。
function showcaseSync(){
 const raw=companyDevices().find(x=>x.id===showcaseDeviceId);
 if(!raw||!window.echarts)return;
 const d=effective(raw),s=deviceScene(d),metrics=s?s.metrics:[];
 const starts=showcaseSlotStarts(),labels=starts.map(showcaseAxisLabel),count=starts.length;
 const real=showcaseSummarySeries(showcaseState.summary,metrics,starts);
 metrics.forEach(m=>{
  const el=document.querySelector(`#showcase-chart-${CSS.escape(m.key)}`);if(!el)return;
  const chart=echarts.getInstanceByDom(el);if(!chart)return;
  const values=(real[m.key]||new Array(count).fill(null)).slice();
  // 日视图下用内存中的实时点覆盖对应小时，保证最新一小时实时更新
  if(showcaseLevel==='day'){
   for(const [h,val] of showcaseHourly(showcaseLivePoints(d,m))){const i=starts.indexOf(h);if(i>=0)values[i]=val;}
  }
  const cfg=typeof metricConfig==='function'?metricConfig(s,d,m):m;
  // 演示设备（配置里 demo:true 的示例设备）在任一层级缺失的数据用平滑模拟值补齐；现场登记的真实传感器不补。
  const demoBase=typeof liveDemoBase==='function'?liveDemoBase(d):null,demo=d.demo===true||(demoBase?demoBase.online!==false:false);
  if(demo||(!platformBackend&&!d.provisioned&&!d.mqtt))for(let i=0;i<count;i++)if(values[i]===null)values[i]=showcaseMockValue(cfg,raw.id,starts[i]);
  const v=d.values[m.key],card=el.closest('.showcase-card'),now=card?.querySelector('.showcase-card-now');
  if(now&&Number.isFinite(v)&&now.childNodes[0])now.childNodes[0].nodeValue=`${safe(v)} `; // 当前值只改文本
  const tabVal=document.querySelector(`[data-showcase-metric="${CSS.escape(m.key)}"] b`);
  if(tabVal&&Number.isFinite(v)&&tabVal.childNodes[0])tabVal.childNodes[0].nodeValue=`${safe(v)} `; // 指标标签数值同步
  const type=el.dataset.chartType||'line';
  const stamp=`${type}|${showcaseLevel}|${starts[0]}|${values.join(',')}`;
  if(el.dataset.stamp===stamp)return; // 无新数据或未切换类型，图表保持不动
  el.dataset.stamp=stamp;
  if(type==='pie'){
   // 饼图：当前层级的槽位按约 12 段聚合，显示各时段均值占比；超出阈值的时段标红
   const groupSize=Math.max(1,Math.ceil(count/12)),slices=[];
   for(let b=0;b*groupSize<count;b++){
    const seg=values.slice(b*groupSize,b*groupSize+groupSize).filter(Number.isFinite);
    if(!seg.length)continue;
    const avg=Math.round(seg.reduce((a,c)=>a+c,0)/seg.length*10)/10;
    const bad=Number.isFinite(cfg.min)&&Number.isFinite(cfg.max)&&(avg<cfg.min||avg>cfg.max);
    const first=labels[b*groupSize],last=labels[Math.min(count-1,b*groupSize+groupSize-1)];
    slices.push({name:first===last?first:`${first}~${last}`,value:avg,bad});
   }
   chart.setOption({series:[{data:slices.map((s,i)=>({name:s.name,value:s.value,itemStyle:{color:s.bad?'#e03131':SHOWCASE_PIE_COLORS[i%SHOWCASE_PIE_COLORS.length]}}))}]});
   return;
  }
  const hasRange=Number.isFinite(cfg.min)&&Number.isFinite(cfg.max);
  const isOut=val=>hasRange&&Number.isFinite(val)&&(val<cfg.min||val>cfg.max);
  if(type==='bar'){
   const base=chart.getOption()?.series?.[0]?.itemStyle?.color||'#386f52';
   chart.setOption({xAxis:{boundaryGap:true,data:labels},series:[{data:values.map(val=>({value:val,itemStyle:{color:isOut(val)?'#e03131':base}}))}]});
   return;
  }
  // 折线：底层保持完整连续折线，异常数据点单独用红色圆点标出
  const normal=values.map(val=>Number.isFinite(val)?val:null),alert=new Array(count).fill(null);
  for(let i=0;i<count;i++){
   const val=values[i];
   if(Number.isFinite(val)&&isOut(val))alert[i]=val;
  }
  chart.setOption({xAxis:{boundaryGap:false,data:labels},series:[{data:normal},{data:alert}]});
 });
}
function bindShowcase(){
 const root=document.querySelector('#showcase-root');if(!root){disposeShowcase();return;}
 // 页内 Tab 在两个分支都要绑定，否则从图表页切不回监测大屏
 root.querySelectorAll('[data-board-tab]').forEach(b=>b.onclick=()=>{showcaseTab=b.dataset.boardTab;showcaseDeviceId=null;disposeShowcase();disposeBoardScreen();render();});
 const raw=companyDevices().find(x=>x.id===showcaseDeviceId);
 if(!raw){
  if(showcaseTab==='map'){bindShowcaseDashboard(root);return;}
  disposeShowcase();
  root.querySelectorAll('[data-showcase-device]').forEach(b=>b.onclick=()=>{showcaseDeviceId=b.dataset.showcaseDevice;showcaseLevel='year';showcaseAnchor=0;showcaseState.summary=null;showcaseState.summaryKey='';render();});
  return;
 }
 const back=document.querySelector('#showcase-back');if(back)back.onclick=()=>{const presenting=document.body.classList.contains('showcase-presenting');showcaseDeviceId=null;showcaseLevel='year';showcaseAnchor=0;disposeShowcase();render();if(presenting)setShowcasePresent(true);};
 const present=document.querySelector('#showcase-present');
 if(present){present.textContent=document.body.classList.contains('showcase-presenting')?'✕ 退出演示':'⛶ 全屏演示';present.onclick=()=>setShowcasePresent(!document.body.classList.contains('showcase-presenting'));}
 const refresh=document.querySelector('#showcase-refresh');if(refresh)refresh.onclick=()=>{showcaseState.summary=null;showcaseState.summaryKey='';disposeShowcase();render();};
 // 面包屑：返回上一层级（年 / 月 / 日之间来回切换）
 root.querySelectorAll('[data-showcase-level]').forEach(button=>button.onclick=()=>{
  showcaseLevel=button.dataset.showcaseLevel;showcaseAnchor=Number(button.dataset.showcaseAnchor)||0;
  showcaseState.summary=null;showcaseState.summaryKey='';
  const presenting=document.body.classList.contains('showcase-presenting');
  disposeShowcase();render();if(presenting)setShowcasePresent(true);
 });
 // 点击指标：已选则移除，未选则追加到下方并播放 1 秒正向展开动画
 root.querySelectorAll('[data-showcase-metric]').forEach(tab=>tab.onclick=()=>{
  const key=tab.dataset.showcaseMetric,index=showcaseMetricKeys.indexOf(key);
  if(index>=0){showcaseMetricKeys.splice(index,1);showcaseNewKey='';}
  else{showcaseMetricKeys.push(key);showcaseNewKey=key;}
  const presenting=document.body.classList.contains('showcase-presenting');
  disposeShowcase();render();if(presenting)setShowcasePresent(true);
 });
 const first=root.querySelector('.showcase-chart');
 // 已初始化（render(true) patch 保留容器）则跳过，绝不自动重绘
 if(first&&window.echarts&&echarts.getInstanceByDom(first)&&showcaseState.charts.length)return;
 disposeShowcase();
 if(!window.echarts){root.querySelectorAll('.showcase-chart').forEach(el=>{el.innerHTML='<p class="showcase-fallback">图表库加载失败，请检查网络后刷新页面。</p>';});return;}
 const d=effective(raw),s=deviceScene(d),metrics=s?s.metrics:[];
 metrics.forEach((m,idx)=>{
  const el=document.querySelector(`#showcase-chart-${CSS.escape(m.key)}`);if(!el)return;
  const color=SHOWCASE_COLORS[idx%SHOWCASE_COLORS.length];
  const cfg=typeof metricConfig==='function'?metricConfig(s,d,m):m;
  const chart=echarts.init(el);chart.setOption(showcaseOption(m,color,showcaseChartType(raw.id,m.key),cfg.min,cfg.max));showcaseState.charts.push(chart);
  // 点击图表任意位置下钻：年 → 该月（按日）；月 → 该日（按小时）；日 → 该小时（每 2 分钟）
  el.onclick=ev=>{
   if(showcaseLevel==='minute')return;
   const type=el.dataset.chartType||'line';
   if(type==='pie')return;
   const chart=echarts.getInstanceByDom(el);if(!chart)return;
   const rect=el.getBoundingClientRect(),point=[ev.clientX-rect.left,ev.clientY-rect.top];
   if(!chart.containPixel({gridIndex:0},point))return;
   const index=Math.round(chart.convertFromPixel({xAxisIndex:0},point[0]));
   const starts=showcaseSlotStarts();
   if(!Number.isFinite(index)||index<0||index>=starts.length)return;
   showcaseAnchor=starts[index];showcaseLevel={year:'month',month:'day',day:'minute'}[showcaseLevel];
   showcaseState.summary=null;showcaseState.summaryKey='';
   const presenting=document.body.classList.contains('showcase-presenting');
   disposeShowcase();render();if(presenting)setShowcasePresent(true);
  };
  const sw=root.querySelector(`[data-showcase-switch="${CSS.escape(m.key)}"]`);
  if(sw)sw.onclick=()=>{
   const key=`${raw.id}|${m.key}`,cur=showcaseChartType(raw.id,m.key),next=SHOWCASE_TYPE_ORDER[(SHOWCASE_TYPE_ORDER.indexOf(cur)+1)%SHOWCASE_TYPE_ORDER.length];
   showcaseChartTypes.set(key,next);
   el.dataset.chartType=next;el.dataset.stamp='';
   sw.textContent=SHOWCASE_TYPES[next];
   chart.setOption(showcaseOption(m,color,next,cfg.min,cfg.max),true);
   showcaseSync();
  };
 });
 // 展开动画只播放一次，避免后续重绘重播
 const freshChart=root.querySelector('.showcase-chart.is-new');
 if(freshChart)setTimeout(()=>freshChart.classList.remove('is-new'),1100);
 showcaseState.observer=new ResizeObserver(()=>{for(const c of showcaseState.charts)try{c.resize();}catch{}});
 showcaseState.observer.observe(root);
 clearInterval(showcaseState.timer);
 showcaseState.timer=setInterval(()=>{if(view!=='whiteboards'){disposeShowcase();return;}showcaseSync();},1500);
 showcaseSync(); // 先显示已有采样，等待后端聚合结果；缺失数据保持为空。
 // 异步加载当前层级的聚合结果（按月 / 按日 / 按小时均值），加载完成后替换为真实数据
 const summaryKey=`${raw.id}|${showcaseLevel}|${showcaseAnchor}`;
 if(showcaseState.summaryKey!==summaryKey){
  showcaseState.summaryKey=summaryKey;showcaseState.summary=null;
  (async()=>{
   const json=await showcaseFetchSummary(raw.id);
   if(view!=='whiteboards'||showcaseDeviceId!==raw.id||showcaseState.summaryKey!==summaryKey||showcaseLevel!==summaryKey.split('|')[1])return;
   showcaseState.summary=json;showcaseSync();
  })();
 }
}
function whiteboardListPage(){
 const boards=wbState.boards;
 return heading('SHOWCASE / FREEFORM WHITEBOARD','展示白板','把设备、数据与品牌内容自由编排成专属展示页，一键分享到大屏。',wbCanEdit()?'<div class="wb-create-menu"><button class="primary" id="wb-create">＋ 新建白板 ▾</button><div class="wb-create-dropdown" id="wb-create-dropdown"><button data-wb-create-template>使用牧业示例模板</button><button data-wb-create-blank>从空白画布开始</button></div></div>':'')+
 `<section class="wb-intro"><div><span class="wb-intro-icon">✦</span><div><strong>不只是看板，更是你的数字展厅</strong><p>自由画布 · 图片 / 视频 / 3D 模型 · 实时指标 · 自适应公开分享</p></div></div><span>1600 × 900 逻辑画布</span></section>
 <div class="wb-board-grid">${boards===null?'<div class="wb-loading">正在读取白板…</div>':boards.length?boards.map(b=>`<article class="wb-board-card"><button class="wb-board-preview" data-wb-open="${safe(b.id)}"><span class="wb-mini-canvas"><i></i><i></i><i></i><b>3D</b></span><span class="wb-board-open">打开白板 ${icon('arrow')}</span></button><div class="wb-board-info"><div><h2>${safe(b.title)}</h2><p>${b.updated?new Date(b.updated*1000).toLocaleString('zh-CN',{hour12:false}):'本地演示白板'} · ${b.shareToken?'已开启分享':'未公开'}</p></div><span class="badge ${b.shareToken?'green':'gray'}">${b.shareToken?'公开':'私有'}</span></div><div class="wb-board-actions"><button class="secondary" data-wb-open="${safe(b.id)}">${wbCanEdit()?'编辑':'查看'}</button>${wbCanEdit()?`<button class="secondary" data-wb-duplicate="${safe(b.id)}">复制</button><button class="secondary" data-wb-blank="${safe(b.id)}">清空内容</button><button class="text-button danger-text" data-wb-delete="${safe(b.id)}">删除</button>`:''}</div></article>`).join(''):`<section class="wb-empty"><span>✦</span><h2>创建第一块牧业展示白板</h2><p>已准备好温湿氨气、设备三维模型与品牌排版示例。</p>${wbCanEdit()?'<div class="wb-create-options"><button class="primary" id="wb-create-empty">使用牧业示例模板</button><button class="secondary" id="wb-create-blank">从空白画布开始</button></div>':'<p>本公司还没有已创建的白板。</p>'}</section>`}</div>`;
}
function wbEditorPage(){
 if(!wbState.current)return whiteboardListPage();
 const readonly=!wbCanEdit(),doc=wbState.current.document;
 return `<div class="wb-editor${readonly?' is-readonly':''}"><header class="wb-editor-top"><button class="icon-button" data-route="whiteboards" aria-label="返回白板列表">${icon('arrow')}</button><div class="wb-title-wrap"><span class="wb-live-dot"></span><input id="wb-title" value="${safe(wbState.current.title)}" maxlength="80" ${readonly?'disabled':''} aria-label="白板名称"><small id="wb-save-state">${readonly?'只读预览':wbState.dirty?'有未保存修改':'所有更改已保存'}</small></div><div class="wb-editor-actions">${!readonly?'<button class="secondary" id="wb-undo" title="撤销">↶</button><button class="secondary" id="wb-redo" title="重做">↷</button>':''}<button class="secondary" id="wb-preview">${icon('eye')} 全屏预览</button>${!readonly?`<button class="secondary" id="wb-share">${icon('arrow')} 分享</button><button class="primary" id="wb-save">保存白板</button>`:''}</div></header>
 <div class="wb-editor-body">${!readonly?`<aside class="wb-toolbox"><div class="wb-panel-title"><span>组件库</span><small>点击或拖入画布</small></div>${[['text','T','文字'],['metric','📈','实时指标'],['shape','■','色块'],['background','🖼','背景'],['image','▧','图片'],['video','▶','视频'],['model','◇','3D 设备模型']].map(([type,symbol,label])=>`<button class="wb-component" draggable="true" data-wb-add="${type}"><span>${symbol}</span>${label}<i>＋</i></button>`).join('')}<div class="wb-toolbox-tip">拖动画布组件调整位置<br>使用手柄缩放、旋转与微调</div><input id="wb-file" class="wb-file-input" type="file" tabindex="-1" aria-label="上传白板资源"></aside>`:''}
 <section class="wb-stage"><div class="wb-stage-tools"><span>${readonly?'展示预览':'自由画布'} <i></i> ${doc.elements.length} 个组件</span><div>${!readonly?'<button id="wb-clear" title="清空全部组件" class="danger-text">🗑 清空</button>':''}${!readonly?'<button id="wb-grid" class="active" title="网格吸附"># 网格</button>':''}<button id="wb-zoom-out">−</button><strong id="wb-zoom-label">${Math.round(wbState.zoom*100)}%</strong><button id="wb-zoom-in">＋</button><button id="wb-zoom-fit">适应</button></div></div><div class="wb-viewport" id="wb-viewport"><div class="wb-scaler" id="wb-scaler">${wbCanvasHtml(true)}</div></div></section>
 ${!readonly?'<aside class="wb-inspector" id="wb-inspector"></aside>':''}</div><div id="wb-toast" class="wb-toast" role="status"></div><div id="wb-modal"></div></div>`;
}
function wbToast(message){const el=document.querySelector('#wb-toast');if(!el)return;el.textContent=message;el.classList.add('show');clearTimeout(el._timer);el._timer=setTimeout(()=>el.classList.remove('show'),2600);}
function wbMarkDirty(){wbState.dirty=true;const label=document.querySelector('#wb-save-state');if(label)label.textContent='有未保存修改';}
function wbPushHistory(document=wbState.current.document){wbState.history.push(wbClone(document));if(wbState.history.length>50)wbState.history.shift();wbState.future=[];}
function wbMutate(fn){wbPushHistory();fn();wbMarkDirty();wbRenderCanvas();wbRenderInspector();}
function wbRenderCanvas(){const canvas=document.querySelector('#wb-canvas');if(!canvas)return;const doc=wbState.current.document;canvas.style.background=`linear-gradient(135deg,${doc.canvas.background},${doc.canvas.backgroundEnd})`;canvas.classList.toggle('show-grid',doc.canvas.grid!==false);canvas.innerHTML=doc.elements.slice().sort((a,b)=>a.z-b.z).map(el=>wbElementHtml(el,true)).join('');mountDevice3D(canvas);wbBindElements();}
function wbSelected(){return wbState.current?.document.elements.find(e=>e.id===wbState.selected);}
function wbNumberField(label,key,value,min,max,step=1){return `<label>${label}<input data-wb-prop="${key}" type="number" value="${Number(value)||0}" min="${min}" max="${max}" step="${step}"></label>`;}
function wbRenderInspector(){
 const panel=document.querySelector('#wb-inspector');if(!panel)return;const el=wbSelected(),doc=wbState.current.document;
 if(!el){panel.innerHTML=`<div class="wb-panel-title"><span>画布设置</span><small>1600 × 900</small></div><div class="wb-property-group"><label>背景主色<div class="wb-color"><input id="wb-bg" type="color" value="${safe(doc.canvas.background)}"><code>${safe(doc.canvas.background)}</code></div></label><label>背景渐变色<div class="wb-color"><input id="wb-bg-end" type="color" value="${safe(doc.canvas.backgroundEnd)}"><code>${safe(doc.canvas.backgroundEnd)}</code></div></label><label class="wb-check"><input id="wb-grid-toggle" type="checkbox" ${doc.canvas.grid!==false?'checked':''}> 显示网格并吸附</label></div><div class="wb-help">选择组件后可编辑内容、位置、尺寸、层级与配色。方向键微调，Shift + 方向键移动 10 px。</div>`;wbBindCanvasProps();return;}
 const p=el.props||{},common=`<div class="wb-position-grid">${wbNumberField('X','x',el.x,-4000,8000)}${wbNumberField('Y','y',el.y,-4000,8000)}${wbNumberField('宽','width',el.width,8,4000)}${wbNumberField('高','height',el.height,8,4000)}${wbNumberField('旋转','rotation',el.rotation||0,-360,360)}${wbNumberField('层级','z',el.z||1,0,10000)}</div><label>不透明度 <span>${Math.round((p.opacity??1)*100)}%</span><input data-wb-style-prop="opacity" type="range" min="0.05" max="1" step="0.05" value="${p.opacity??1}"></label>`;
 let specific='';
 if(el.type==='text')specific=`<label>文字内容<textarea data-wb-content rows="4" maxlength="1000">${safe(p.content||'')}</textarea></label><div class="wb-position-grid"><label>字号<input data-wb-style-prop="fontSize" type="number" min="8" max="180" value="${p.fontSize||32}"></label><label>字重<select data-wb-style-prop="fontWeight"><option value="400" ${p.fontWeight==400?'selected':''}>常规</option><option value="600" ${p.fontWeight==600?'selected':''}> semibold</option><option value="700" ${p.fontWeight==700?'selected':''}>粗体</option></select></label></div><label>文字颜色<div class="wb-color"><input data-wb-style-prop="color" type="color" value="${safe(p.color||'#f2f8ed')}"><code>${safe(p.color||'#f2f8ed')}</code></div></label><label>对齐<select data-wb-style-prop="align"><option value="left" ${p.align==='left'?'selected':''}>左对齐</option><option value="center" ${p.align==='center'?'selected':''}>居中</option><option value="right" ${p.align==='right'?'selected':''}>右对齐</option></select></label>`;
 if(el.type==='metric'){const dev=companyDevices().find(d=>d.id===p.deviceId),scene=dev?deviceScene(dev):null,metrics=scene?.metrics||[];specific=`<div class="wb-binding"><strong>实时数据源</strong><label>设备<select data-wb-bind="deviceId"><option value="">请选择设备</option>${companyDevices().map(d=>`<option value="${safe(d.id)}" ${p.deviceId===d.id?'selected':''}>${safe(effective(d).name)} · ${safe(d.id)}</option>`).join('')}</select></label><label>指标<select data-wb-bind="metric"><option value="">请选择指标</option>${metrics.map(m=>`<option value="${safe(m.key)}" ${p.metric===m.key?'selected':''}>${safe(m.name)} (${safe(m.unit||'')})</option>`).join('')}</select></label></div><label>主题配色<select data-wb-style-prop="theme"><option value="cyan" ${p.theme==='cyan'?'selected':''}>科技青</option><option value="green" ${p.theme==='green'?'selected':''}>生态绿</option><option value="amber" ${p.theme==='amber'?'selected':''}>警示橙</option><option value="red" ${p.theme==='red'?'selected':''}>危险红</option></select></label><label class="wb-check"><input data-wb-style-prop="showValue" type="checkbox" ${p.showValue!==false?'checked':''}> 显示数值</label><label class="wb-check"><input data-wb-style-prop="showChart" type="checkbox" ${p.showChart!==false?'checked':''}> 显示折线图</label><p class="wb-help">数据来自设备实时上报，折线图展示最近 20 个采样点。</p>`;}
 if(el.type==='shape')specific=`<label>色块颜色<div class="wb-color"><input data-wb-style-prop="color" type="color" value="${safe(p.color||'#2d8c67')}"><code>${safe(p.color||'#2d8c67')}</code></div></label><label>圆角 <span>${p.radius||0}px</span><input data-wb-style-prop="radius" type="range" min="0" max="400" value="${p.radius||0}"></label>`;
 if(el.type==='background')specific=`<label>背景主色<div class="wb-color"><input data-wb-style-prop="color" type="color" value="${safe(p.color||'#0a1f1a')}"><code>${safe(p.color||'#0a1f1a')}</code></div></label><label class="wb-check"><input data-wb-style-prop="gradient" type="checkbox" ${p.gradient!==false?'checked':''}> 启用渐变</label><label>渐变结束色<div class="wb-color"><input data-wb-style-prop="colorEnd" type="color" value="${safe(p.colorEnd||'#14352a')}"><code>${safe(p.colorEnd||'#14352a')}</code></div></label><label>装饰图案<select data-wb-style-prop="pattern"><option value="none" ${p.pattern==='none'?'selected':''}>无</option><option value="grid" ${p.pattern==='grid'?'selected':''}>科技网格</option><option value="dots" ${p.pattern==='dots'?'selected':''}>点阵</option><option value="circuit" ${p.pattern==='circuit'?'selected':''}>电路板</option></select></label>`;
 if(el.type==='model')specific=`<label class="wb-check"><input data-wb-style-prop="autoRotate" type="checkbox" ${p.autoRotate!==false?'checked':''}> 自动旋转展示</label><button class="secondary wb-upload-replace" data-wb-upload="model">替换 GLB 模型</button><p class="wb-help">GLB 可完整保存材质与网格；展示时拖动旋转、滚轮缩放。</p>`;
 if(el.type==='image')specific=`<label>替代文字<input data-wb-alt value="${safe(p.alt||'')}" maxlength="100"></label><label>填充方式<select data-wb-style-prop="fit"><option value="cover" ${p.fit!=='contain'?'selected':''}>裁切填满</option><option value="contain" ${p.fit==='contain'?'selected':''}>完整包含</option></select></label><button class="secondary wb-upload-replace" data-wb-upload="image">替换图片</button>`;
 if(el.type==='video')specific=`<label class="wb-check"><input data-wb-style-prop="autoplay" type="checkbox" ${p.autoplay!==false?'checked':''}> 自动播放（静音）</label><label class="wb-check"><input data-wb-style-prop="loop" type="checkbox" ${p.loop!==false?'checked':''}> 循环播放</label><button class="secondary wb-upload-replace" data-wb-upload="video">替换视频</button>`;
 const typeLabels={text:'文字',metric:'实时指标',shape:'色块',background:'背景',image:'图片',video:'视频',model:'三维模型'},typeIcons={text:'T',metric:'📈',shape:'■',background:'🖼',image:'▧',video:'▶',model:'◇'};
 const layers=doc.elements.slice().sort((a,b)=>b.z-a.z).map(item=>`<button data-wb-layer="${safe(item.id)}" class="${item.id===el.id?'active':''}"><span>${typeIcons[item.type]||'?'}</span><em>${safe(item.type==='metric'?(wbMetricData(item)?.name||'指标'):item.props?.content?.split('\n')[0]||typeLabels[item.type]||item.type)}</em>${item.id===el.id?'●':''}</button>`).join('');
 panel.innerHTML=`<div class="wb-panel-title"><span>${typeLabels[el.type]||el.type}属性</span><button id="wb-close-props">×</button></div><div class="wb-property-group">${specific}${common}</div><div class="wb-layer-actions"><button id="wb-front" title="置顶">⇧ 置顶</button><button id="wb-up" title="上移一层">↑</button><button id="wb-down" title="下移一层">↓</button><button id="wb-back" title="置底">⇩ 置底</button></div><div class="wb-layer-actions"><button id="wb-lock">${p.locked?'解锁组件':'锁定组件'}</button><button id="wb-duplicate-el">复制组件</button><button id="wb-delete-el" class="danger-text">删除</button></div><div class="wb-layers"><div class="wb-panel-title"><span>图层</span><small>${doc.elements.length}</small></div>${layers}</div>`;
 wbBindInspector();
}
function wbBindCanvasProps(){
 const on=(id,fn)=>{const el=document.querySelector(id);if(el)el.onchange=()=>wbMutate(fn);};on('#wb-bg',()=>wbState.current.document.canvas.background=document.querySelector('#wb-bg').value);on('#wb-bg-end',()=>wbState.current.document.canvas.backgroundEnd=document.querySelector('#wb-bg-end').value);on('#wb-grid-toggle',()=>wbState.current.document.canvas.grid=document.querySelector('#wb-grid-toggle').checked);
}
function wbBindInspector(){
 const el=wbSelected();if(!el)return;const p=el.props;
 document.querySelectorAll('[data-wb-prop]').forEach(input=>input.onchange=()=>wbMutate(()=>{el[input.dataset.wbProp]=Number(input.value);}));
 document.querySelectorAll('[data-wb-style-prop]').forEach(input=>input.onchange=()=>wbMutate(()=>{p[input.dataset.wbStyleProp]=input.type==='checkbox'?input.checked:input.type==='number'||input.type==='range'?Number(input.value):input.value;}));
 const content=document.querySelector('[data-wb-content]');if(content)content.onchange=()=>wbMutate(()=>{p.content=content.value;});
 const alt=document.querySelector('[data-wb-alt]');if(alt)alt.onchange=()=>wbMutate(()=>{p.alt=alt.value;});
 document.querySelectorAll('[data-wb-bind]').forEach(select=>select.onchange=()=>wbMutate(()=>{p[select.dataset.wbBind]=select.value;if(select.dataset.wbBind==='deviceId'){delete p.metric;}}));
 document.querySelectorAll('[data-wb-upload]').forEach(button=>button.onclick=()=>wbChooseFile(button.dataset.wbUpload,true));
 const on=(id,fn)=>{const node=document.querySelector(id);if(node)node.onclick=fn;};on('#wb-close-props',()=>{wbState.selected=null;wbRenderCanvas();wbRenderInspector();});
 on('#wb-front',()=>wbMutate(()=>{el.z=Math.max(...wbState.current.document.elements.map(e=>e.z))+1;}));on('#wb-back',()=>wbMutate(()=>{el.z=Math.min(...wbState.current.document.elements.map(e=>e.z))-1<0?0:Math.min(...wbState.current.document.elements.map(e=>e.z))-1;}));
 on('#wb-up',()=>wbMutate(()=>{el.z=Math.min(10000,el.z+1);}));on('#wb-down',()=>wbMutate(()=>{el.z=Math.max(0,el.z-1);}));
 on('#wb-lock',()=>wbMutate(()=>{p.locked=!p.locked;}));on('#wb-delete-el',()=>wbMutate(()=>{wbState.current.document.elements=wbState.current.document.elements.filter(e=>e.id!==el.id);wbState.selected=null;}));
 on('#wb-duplicate-el',()=>{const copy=wbClone(el);copy.id=wbId();copy.x+=30;copy.y+=30;copy.z=Math.max(...wbState.current.document.elements.map(e=>e.z))+1;wbMutate(()=>{wbState.current.document.elements.push(copy);wbState.selected=copy.id;});});
 document.querySelectorAll('[data-wb-layer]').forEach(button=>button.onclick=()=>{wbState.selected=button.dataset.wbLayer;wbRenderCanvas();wbRenderInspector();});
}
function wbFitCanvas(){const viewport=document.querySelector('#wb-viewport'),canvas=document.querySelector('#wb-canvas'),scaler=document.querySelector('#wb-scaler');if(!viewport||!canvas||!scaler)return;wbState.fit=Math.max(.05,Math.min((viewport.clientWidth-28)/1600,(viewport.clientHeight-28)/900));const scale=wbState.fit*wbState.zoom;scaler.style.width=`${1600*scale}px`;scaler.style.height=`${900*scale}px`;canvas.style.transform=`scale(${scale})`;const label=document.querySelector('#wb-zoom-label');if(label)label.textContent=`${Math.round(wbState.zoom*100)}%`;}
function wbPoint(event){const canvas=document.querySelector('#wb-canvas'),rect=canvas.getBoundingClientRect();return {x:(event.clientX-rect.left)/(rect.width/1600),y:(event.clientY-rect.top)/(rect.height/900)};}
function wbBindElements(){
 if(!wbCanEdit())return;
 const isControl=target=>target.closest('[data-wb-handle],[data-wb-rotate],[data-wb-delete-inline]');
 const is3DCanvas=target=>target.closest('canvas[data-3d-src]');
 document.querySelectorAll('#wb-canvas .wb-element').forEach(node=>{
  node.onpointerdown=event=>{
   if(isControl(event.target))return;
   const el=wbState.current.document.elements.find(e=>e.id===node.dataset.elementId);if(!el)return;
   const fromMoveHandle=!!event.target.closest('[data-wb-move]');
   // For 3D models, only the move handle can drag; canvas is for rotation.
   if(!fromMoveHandle&&is3DCanvas(event.target))return;
   if(el.props.locked)return;
   // Select on first click; if already selected, set up for potential cycle-on-click.
   const wasSelected=wbState.selected===el.id;
   if(!wasSelected){wbState.selected=el.id;wbRenderCanvas();wbRenderInspector();}
   const dragNode=wasSelected?node:document.querySelector(`#wb-canvas [data-element-id="${CSS.escape(el.id)}"]`);
   if(!dragNode)return;
   event.preventDefault();dragNode.setPointerCapture(event.pointerId);
   const start=wbPoint(event),origin={x:el.x,y:el.y},before=wbClone(wbState.current.document);
   let moved=false,threshold=4;
   dragNode.classList.add('dragging');
   dragNode.onpointermove=move=>{
    if(!dragNode.hasPointerCapture(move.pointerId))return;
    const point=wbPoint(move);
    if(Math.abs(point.x-start.x)>threshold||Math.abs(point.y-start.y)>threshold)moved=true;
    const snap=wbState.current.document.canvas.grid!==false?10:1;
    el.x=Math.round((origin.x+point.x-start.x)/snap)*snap;
    el.y=Math.round((origin.y+point.y-start.y)/snap)*snap;
    dragNode.style.left=`${el.x}px`;dragNode.style.top=`${el.y}px`;
    wbMarkDirty();
   };
   dragNode.onpointerup=dragNode.onpointercancel=()=>{
    dragNode.classList.remove('dragging');
    dragNode.onpointermove=dragNode.onpointerup=dragNode.onpointercancel=null;
    if(moved){if(el.x!==origin.x||el.y!==origin.y){wbPushHistory(before);wbRenderInspector();}}
    else if(wasSelected){
     // Pure click on already-selected element: cycle to element below (if any).
     const point=wbPoint(event);
     const under=wbState.current.document.elements.filter(e=>e.id!==el.id&&point.x>=e.x&&point.x<=e.x+e.width&&point.y>=e.y&&point.y<=e.y+e.height).sort((a,b)=>b.z-a.z);
     if(under.length){wbState.selected=under[0].id;wbRenderCanvas();wbRenderInspector();}
    }
   };
  };
 });
 document.querySelectorAll('#wb-canvas [data-wb-delete-inline]').forEach(btn=>btn.onclick=event=>{event.stopPropagation();event.preventDefault();const node=btn.closest('.wb-element');const el=wbState.current?.document.elements.find(e=>e.id===node?.dataset.elementId);if(!el)return;wbMutate(()=>{wbState.current.document.elements=wbState.current.document.elements.filter(e=>e.id!==el.id);wbState.selected=null;});});
 document.querySelectorAll('#wb-canvas [data-wb-handle]').forEach(handle=>handle.onpointerdown=event=>{
  event.preventDefault();event.stopPropagation();const el=wbSelected();if(!el||el.props.locked)return;handle.setPointerCapture(event.pointerId);const direction=handle.dataset.wbHandle,start=wbPoint(event),origin={x:el.x,y:el.y,width:el.width,height:el.height},before=wbClone(wbState.current.document),node=handle.closest('.wb-element');
  handle.onpointermove=move=>{const p=wbPoint(move),dx=p.x-start.x,dy=p.y-start.y;if(direction.includes('e'))el.width=Math.max(20,origin.width+dx);if(direction.includes('s'))el.height=Math.max(20,origin.height+dy);if(direction.includes('w')){el.width=Math.max(20,origin.width-dx);el.x=origin.x+origin.width-el.width;}if(direction.includes('n')){el.height=Math.max(20,origin.height-dy);el.y=origin.y+origin.height-el.height;}node.style.left=`${el.x}px`;node.style.top=`${el.y}px`;node.style.width=`${el.width}px`;node.style.height=`${el.height}px`;wbMarkDirty();};
  handle.onpointerup=handle.onpointercancel=()=>{handle.onpointermove=handle.onpointerup=handle.onpointercancel=null;wbPushHistory(before);wbRenderInspector();};
 });
 const rotate=document.querySelector('#wb-canvas [data-wb-rotate]');if(rotate)rotate.onpointerdown=event=>{event.preventDefault();event.stopPropagation();const el=wbSelected(),node=rotate.closest('.wb-element'),rect=node.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2,before=wbClone(wbState.current.document);rotate.setPointerCapture(event.pointerId);rotate.onpointermove=move=>{el.rotation=Math.round(Math.atan2(move.clientY-cy,move.clientX-cx)*180/Math.PI+90);node.style.transform=`rotate(${el.rotation}deg)`;wbMarkDirty();};rotate.onpointerup=()=>{rotate.onpointermove=rotate.onpointerup=null;wbPushHistory(before);wbRenderInspector();};};
 const canvas=document.querySelector('#wb-canvas');canvas.onpointerdown=event=>{if(event.target===canvas){wbState.selected=null;wbRenderCanvas();wbRenderInspector();}};canvas.ondragover=event=>event.preventDefault();canvas.ondrop=event=>{event.preventDefault();const type=event.dataTransfer.getData('application/x-livestock-board');if(!type)return;wbState.dropPosition=wbPoint(event);if(['image','video'].includes(type))wbChooseFile(type,false);else wbAddElement(type);};
}
function wbAddElement(type,src){if(!wbCanEdit())return;const pos=wbState.dropPosition||{};wbMutate(()=>{const el=wbNewElement(type,{...pos,src});wbState.current.document.elements.push(el);wbState.selected=el.id;});wbState.dropPosition=null;}
function wbChooseFile(type,replace=false){const input=document.querySelector('#wb-file');if(!input)return;input.accept=type==='image'?'image/png,image/jpeg,image/webp,image/gif':type==='video'?'video/mp4,video/webm':'.glb';input.onchange=async()=>{const file=input.files[0];input.value='';if(!file)return;try{wbToast('正在上传资源…');const src=await wbUploadAsset(file);if(replace&&wbSelected())wbMutate(()=>{wbSelected().props.src=src;});else wbAddElement(type,src);wbToast('资源已添加');}catch(error){wbToast(error.message);}};input.click();}
async function wbUploadAsset(file){
 if(!platformBackend){if(file.size>8*1024*1024)throw new Error('静态演示模式单个资源最大 8 MB。');return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('资源读取失败。'));reader.readAsDataURL(file);});}
 const response=await fetch(`./api/whiteboards/assets?name=${encodeURIComponent(file.name)}`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':file.type||'application/octet-stream'},body:file});const data=await response.json();if(!response.ok)throw new Error(data.error||'资源上传失败。');return data.asset.url;
}
async function wbLoadList(force=false){if(wbState.boards!==null&&!force)return;try{if(platformBackend){wbState.boards=(await platformRequest('whiteboards')).boards;}else wbState.boards=wbLocalBoards();if(view==='whiteboards')render();}catch(error){wbState.boards=[];if(view==='whiteboards'){notice=error.message;render();}}}
async function wbGetBoard(id){if(platformBackend)return (await platformRequest(`whiteboards/${encodeURIComponent(id)}`)).board;const board=wbLocalBoards().find(b=>b.id===id);if(!board)throw new Error('白板不存在。');return wbClone(board);}
async function wbOpen(id){try{const board=await wbGetBoard(id);wbState.current=board;wbState.selected=null;wbState.dirty=false;wbState.history=[];wbState.future=[];wbState.zoom=1;view='whiteboard-editor';render();window.scrollTo(0,0);}catch(error){notice=error.message;render();}}
function wbCreate(blank=false){wbState.current={id:null,title:blank?'空白展示白板':'农业链 · 智慧养殖展示',document:blank?wbBlankDocument():wbDefaultDocument(),shareToken:null};wbState.selected=null;wbState.dirty=true;wbState.history=[];wbState.zoom=1;view='whiteboard-editor';render();}
function wbClearCanvas(){if(!wbState.current||!wbState.current.document.elements.length)return;if(!window.confirm('确定清空画布上的所有组件？此操作可撤销。'))return;wbMutate(()=>{wbState.current.document.elements=[];wbState.selected=null;});wbToast('画布已清空，可从左侧组件库添加内容');}
async function wbSave(showToast=true){if(!wbCanEdit()||!wbState.current)return null;const title=document.querySelector('#wb-title')?.value.trim()||wbState.current.title;if(!title)throw new Error('请输入白板名称。');wbState.current.title=title;wbState.current.document.title=title;let saved;if(platformBackend){saved=(await platformRequest('whiteboards',{method:'POST',body:JSON.stringify({id:wbState.current.id,title,document:wbState.current.document})})).board;}else{saved={...wbClone(wbState.current),id:wbState.current.id||`board-local-${Date.now().toString(36)}`,updated:Date.now()/1000};const rows=wbLocalBoards(),index=rows.findIndex(b=>b.id===saved.id);if(index>=0)rows[index]=saved;else rows.unshift(saved);wbSaveLocalBoards(rows);}wbState.current=saved;wbState.dirty=false;wbState.boards=null;const label=document.querySelector('#wb-save-state');if(label)label.textContent='所有更改已保存';if(showToast)wbToast('白板已保存，可随时分享展示');return saved;}
async function wbDelete(id){if(!window.confirm('确定删除这块白板？公开分享链接也会失效。'))return;try{if(platformBackend)await platformRequest(`whiteboards/${encodeURIComponent(id)}/delete`,{method:'POST',body:'{}'});else wbSaveLocalBoards(wbLocalBoards().filter(b=>b.id!==id));wbState.boards=null;notice='白板已删除。';await wbLoadList(true);}catch(error){notice=error.message;render();}}
async function wbDuplicate(id){try{const board=await wbGetBoard(id);board.id=null;board.title=`${board.title} · 副本`;board.document.title=board.title;board.shareToken=null;wbState.current=board;wbState.dirty=true;wbState.history=[];view='whiteboard-editor';render();}catch(error){wbToast(error.message);}}
async function wbBlankBoard(id){if(!window.confirm('确定清空该白板的所有内容？将保留白板本身，可重新编辑。'))return;try{const board=await wbGetBoard(id);board.document=wbBlankDocument(board.title);board.document.title=board.title;wbState.current=board;wbState.dirty=true;wbState.history=[];view='whiteboard-editor';render();wbToast('已清空内容，从空白画布开始');}catch(error){wbToast(error.message);}}
async function wbShare(){
 try{
  let saved=await wbSave(false),token=saved.shareToken;
  if(!token){
   if(platformBackend)saved=(await platformRequest(`whiteboards/${encodeURIComponent(saved.id)}/share`,{method:'POST',body:JSON.stringify({enabled:true})})).board;
   else{const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);saved.shareToken=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');const rows=wbLocalBoards(),index=rows.findIndex(b=>b.id===saved.id);rows[index]=saved;wbSaveLocalBoards(rows);}
   token=saved.shareToken;
  }
  wbState.current=saved;wbState.boards=null;
  const url=`${location.origin}${location.pathname}?showcase=${encodeURIComponent(token)}`,modal=document.querySelector('#wb-modal');
  modal.innerHTML=`<div class="wb-modal-backdrop"><section class="wb-share-dialog"><button class="wb-modal-close" aria-label="关闭">×</button><span class="wb-share-symbol">↗</span><h2>展示页面已公开</h2><p>任何获得链接的人都能查看，无需登录。链接只包含展示内容与绑定的实时指标。</p><div class="wb-share-url"><input readonly value="${safe(url)}" id="wb-share-link"><button class="primary" id="wb-copy-link">复制链接</button></div><div class="wb-share-actions"><button class="secondary" id="wb-open-share">打开公开页</button><button class="text-button danger-text" id="wb-revoke-share">取消公开分享</button><button class="text-button" id="wb-close-share">完成</button></div></section></div>`;
  const close=()=>{modal.innerHTML='';};modal.querySelector('.wb-modal-close').onclick=close;modal.querySelector('#wb-close-share').onclick=close;modal.querySelector('#wb-open-share').onclick=()=>window.open(url,'_blank','noopener');modal.querySelector('#wb-revoke-share').onclick=wbRevokeShare;
  modal.querySelector('#wb-copy-link').onclick=async()=>{try{await navigator.clipboard.writeText(url);wbToast('链接已复制');}catch{modal.querySelector('#wb-share-link').select();document.execCommand('copy');}};
 }catch(error){wbToast(error.message);}
}
async function wbRevokeShare(){
 if(!wbState.current?.shareToken||!window.confirm('确定取消公开分享？原链接将立即失效。'))return;
 try{
  let saved;if(platformBackend)saved=(await platformRequest(`whiteboards/${encodeURIComponent(wbState.current.id)}/share`,{method:'POST',body:JSON.stringify({enabled:false})})).board;
  else{saved={...wbClone(wbState.current),shareToken:null};const rows=wbLocalBoards(),index=rows.findIndex(b=>b.id===saved.id);if(index>=0)rows[index]=saved;wbSaveLocalBoards(rows);}
  wbState.current=saved;wbState.boards=null;document.querySelector('#wb-modal').innerHTML='';wbToast('公开分享已取消，原链接已失效');
 }catch(error){wbToast(error.message);}
}
function wbPreview(){const modal=document.querySelector('#wb-modal');modal.innerHTML=`<div class="wb-full-preview"><header><strong>${safe(wbState.current.title)}</strong><button class="secondary" id="wb-close-preview">退出全屏预览 ×</button></header><div class="wb-preview-viewport" id="wb-preview-viewport"><div class="wb-preview-scaler" id="wb-preview-scaler">${wbCanvasHtml(false).replace('wb-public-canvas','wb-preview-canvas')}</div></div></div>`;const fit=()=>{const viewport=document.querySelector('#wb-preview-viewport'),canvas=document.querySelector('#wb-preview-canvas'),scaler=document.querySelector('#wb-preview-scaler');if(!viewport||!canvas)return;const scale=Math.min(viewport.clientWidth/1600,viewport.clientHeight/900);scaler.style.width=`${1600*scale}px`;scaler.style.height=`${900*scale}px`;canvas.style.transform=`scale(${scale})`;};fit();wbState.previewObserver?.disconnect();wbState.previewObserver=new ResizeObserver(fit);wbState.previewObserver.observe(document.querySelector('#wb-preview-viewport'));mountDevice3D(modal);document.querySelector('#wb-close-preview').onclick=()=>{wbState.previewObserver?.disconnect();modal.innerHTML='';};}
function wbUndo(){if(!wbState.history.length)return;wbState.future.push(wbClone(wbState.current.document));wbState.current.document=wbState.history.pop();wbState.selected=null;wbMarkDirty();wbRenderCanvas();wbRenderInspector();}
function wbRedo(){if(!wbState.future.length)return;wbState.history.push(wbClone(wbState.current.document));wbState.current.document=wbState.future.pop();wbState.selected=null;wbMarkDirty();wbRenderCanvas();wbRenderInspector();}
function bindWhiteboard(){
 wbState.observer?.disconnect();if(view!=='whiteboards'){disposeShowcase();disposeBoardScreen();}
 if(view==='whiteboards'){if(showcaseTab==='screen'){disposeShowcase();bindBoardScreen();}else{disposeBoardScreen();bindShowcase();}return;}
 if(view!=='whiteboard-editor'||!wbState.current)return;wbRenderInspector();wbFitCanvas();mountDevice3D(document.querySelector('#wb-canvas'));wbBindElements();wbState.observer=new ResizeObserver(wbFitCanvas);wbState.observer.observe(document.querySelector('#wb-viewport'));
 document.querySelectorAll('[data-wb-add]').forEach(button=>{button.onclick=()=>{if(['image','video'].includes(button.dataset.wbAdd))wbChooseFile(button.dataset.wbAdd,false);else wbAddElement(button.dataset.wbAdd);};button.ondragstart=event=>event.dataTransfer.setData('application/x-livestock-board',button.dataset.wbAdd);});
 const on=(id,fn)=>{const el=document.querySelector(id);if(el)el.onclick=fn;};on('#wb-save',()=>wbSave().catch(error=>wbToast(error.message)));on('#wb-share',wbShare);on('#wb-preview',wbPreview);on('#wb-undo',wbUndo);on('#wb-redo',wbRedo);on('#wb-clear',wbClearCanvas);on('#wb-zoom-in',()=>{wbState.zoom=Math.min(2.5,wbState.zoom+.1);wbFitCanvas();});on('#wb-zoom-out',()=>{wbState.zoom=Math.max(.25,wbState.zoom-.1);wbFitCanvas();});on('#wb-zoom-fit',()=>{wbState.zoom=1;wbFitCanvas();});on('#wb-grid',()=>wbMutate(()=>wbState.current.document.canvas.grid=!wbState.current.document.canvas.grid));
 const title=document.querySelector('#wb-title');if(title)title.oninput=()=>{wbState.current.title=title.value;wbMarkDirty();};
 document.onkeydown=event=>{if(view!=='whiteboard-editor'||!wbCanEdit()||event.target.closest('input,textarea,select'))return;const el=wbSelected();if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();wbSave().catch(e=>wbToast(e.message));return;}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();event.shiftKey?wbRedo():wbUndo();return;}if(!el||el.props.locked)return;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();wbMutate(()=>{const n=event.shiftKey?10:1;if(event.key==='ArrowLeft')el.x-=n;if(event.key==='ArrowRight')el.x+=n;if(event.key==='ArrowUp')el.y-=n;if(event.key==='ArrowDown')el.y+=n;});}if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();wbMutate(()=>{wbState.current.document.elements=wbState.current.document.elements.filter(e=>e.id!==el.id);wbState.selected=null;});}};
}
function wbPublicDevices(rows){return rows.map(raw=>{const d={...raw,mqtt:true,values:{},history:{},online:false};let last=0;for(const reading of raw.readings||[]){const parsed=parseTelemetry(reading.payload);if(!parsed.metrics.length)continue;applyTelemetry(d,{...parsed,time:new Date(reading.received*1000).toISOString(),sequence:reading.sequence,retained:false});last=reading.received;}d.online=!!last&&Date.now()-last*1000<Math.max(15000,(raw.sampleInterval||60)*3000);return d;});}
function wbPublicFit(){const viewport=document.querySelector('#wb-public-viewport'),canvas=document.querySelector('#wb-public-canvas'),scaler=document.querySelector('#wb-public-scaler');if(!viewport||!canvas||!scaler)return;const scale=Math.min(viewport.clientWidth/1600,viewport.clientHeight/900);scaler.style.width=`${1600*scale}px`;scaler.style.height=`${900*scale}px`;canvas.style.transform=`scale(${scale})`;}
function wbRenderPublic(){app.innerHTML=`<main class="wb-public"><header><a class="wb-public-brand" href="./"><span>${icon('environment')}</span><div><strong>牧源养殖</strong><small>LIVESTOCK · DIGITAL SHOWCASE</small></div></a><div class="wb-public-title"><i></i>${safe(wbState.current.title)}</div><span class="wb-public-live">● LIVE DISPLAY</span></header><div class="wb-public-viewport" id="wb-public-viewport"><div class="wb-public-scaler" id="wb-public-scaler">${wbCanvasHtml(false)}</div></div><footer><span>牧业供应链物联网平台 · 数据驱动每一次生长</span><span>自适应展示 · ${new Date().toLocaleDateString('zh-CN')}</span></footer></main>`;wbState.public=true;wbPublicFit();mountDevice3D(app);wbState.observer=new ResizeObserver(wbPublicFit);wbState.observer.observe(document.querySelector('#wb-public-viewport'));}
function wbRefreshLiveNodes(){
 const doc=wbState.current?.document;if(!doc)return;
 for(const el of doc.elements){
  if(el.type!=='text'&&el.type!=='metric')continue;
  const node=document.querySelector(`[data-live-value="${CSS.escape(el.id)}"]`);if(!node)continue;
  if(el.type==='metric')node.innerHTML=wbMetricChart(el,el.width,el.height);
  else node.textContent=wbTextContent(el);
 }
}
async function wbRefreshPublic(){if(!wbState.public||!platformBackend)return;try{const board=(await platformRequest(`whiteboards/public/${encodeURIComponent(wbState.token)}`)).board;wbState.runtimeDevices=wbPublicDevices(board.devices);if(typeof liveReapply==='function')liveReapply();wbRefreshLiveNodes();}catch{}}
async function initPublicWhiteboard(token){
 wbState.public=true;wbState.token=token;app.innerHTML='<main class="wb-public-loading"><span></span><h1>正在连接数字展厅</h1><p>加载展示页面与实时设备数据…</p></main>';
 try{let board;if(platformBackend){board=(await platformRequest(`whiteboards/public/${encodeURIComponent(token)}`)).board;wbState.runtimeDevices=wbPublicDevices(board.devices);}else{board=wbLocalBoards().find(b=>b.shareToken===token);if(!board)throw new Error('展示链接无效或已取消分享。');const data=await readJson('./devices.json');devices=data.devices;scenes=data.scenes;wbState.runtimeDevices=devices;}wbState.current=board;wbRenderPublic();clearInterval(wbState.timer);wbState.timer=setInterval(platformBackend?wbRefreshPublic:()=>{if(!document.hidden)wbRefreshLiveNodes();},platformBackend?5000:1500);}catch(error){app.innerHTML=`<main class="wb-public-loading"><span>!</span><h1>展示页面不可用</h1><p>${safe(error.message)}</p><a class="primary" href="./">返回平台首页</a></main>`;}
}
