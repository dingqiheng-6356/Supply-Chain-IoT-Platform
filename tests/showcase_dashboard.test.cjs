const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..'),storage=new Map();
const context=vm.createContext({
 document:{querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},documentElement:{style:{setProperty(){}}}},
 localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
 sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},
 window:{addEventListener(){},matchMedia:()=>({matches:false}),scrollTo(){}},
 setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},MutationObserver:class{observe(){}disconnect(){}},console,URL,Blob,AbortController,TextDecoder
});
for(const file of ['app.js','visual.js','news.js','telemetry.js','provisioning.js','platform_features.js','organization.js','device3d.js','whiteboard.js','showcase_dashboard.js','portal.js']){
 vm.runInContext(fs.readFileSync(path.join(root,file),'utf8').replace(/init\(\);\s*$/,''),context,{filename:file});
}
const run=source=>vm.runInContext(source,context);
run(`
 currentUser={id:'tester',role:'developer',companyId:'test-company'};companyId='test-company';
 platform={companies:[{id:'test-company',name:'测试牧场'}],chains:[],categories:[]};
 scenes=[{id:'env',metrics:[{key:'temperature',name:'温度',unit:'℃',min:18,max:30}]}];
 devices=[
  {id:'normal',name:'正常设备',companyId:'test-company',sceneId:'env',location:'一号区 · 东侧',online:true,values:{temperature:24},history:{temperature:[22,null,24]}},
  {id:'warning',name:'预警设备',companyId:'test-company',sceneId:'env',location:'一号区 · 西侧',online:true,values:{temperature:35},thresholds:{temperature:{min:18,max:32}},history:{temperature:[30,35]}},
  {id:'offline',name:'离线设备',companyId:'test-company',sceneId:'env',location:'二号区',online:false,values:{temperature:-40}},
  {id:'pending',name:'待激活设备',companyId:'test-company',sceneId:'env',location:'二号区',online:false,provisioned:true,values:{}},
  {id:'foreign',name:'其他公司私有设备',companyId:'other-company',sceneId:'env',location:'其他区',online:true,values:{temperature:999}}
 ];
`);
// The map, existing monitoring templates and device charts remain separate working routes.
run("showcaseTab='map';showcaseDeviceId=null");
let page=run('showcasePage()');
assert.equal((page.match(/id="showcase-root"/g)||[]).length,1,'one root owns the map lifecycle');
assert.ok(page.includes('farm-dashboard'));
for(const tab of ['map','screen','charts'])assert.ok(page.includes(`data-board-tab="${tab}"`));
run("showcaseTab='screen';boardTemplate=null");
assert.ok(run('showcasePage()').includes('board-templates-page'),'retain the existing template selector');
run("boardTemplate='green'");
assert.ok(run('showcasePage()').includes('board-screen'),'retain the existing monitoring screen');
run("showcaseTab='charts';showcaseDeviceId=null");
page=run('showcasePage()');
assert.ok(page.includes('data-showcase-device="normal"'),'retain the device picker');
assert.equal(page.includes('farm-dashboard'),false);
run("showcaseTab='map';showcaseDeviceId='normal'");
page=run('showcasePage()');
assert.equal((page.match(/id="showcase-root"/g)||[]).length,1,'details use the existing shared root');
assert.ok(page.includes('返回地图大屏'));
assert.ok(page.includes('showcase-chart-'),'device charts remain reachable from the map');
run("showcaseTab='charts'");
assert.ok(run('showcasePage()').includes('返回设备列表'));
run("showcaseTab='map';showcaseDeviceId=null;boardTemplate=null");
assert.equal(run('farmDashboardData().total'),4);
assert.equal(run('farmDashboardData().online'),2);
assert.equal(run('JSON.stringify(farmDashboardData().counts)'),JSON.stringify({normal:1,warning:1,offline:1,pending:1}));
assert.equal(run('farmDashboardData().metrics[0].value'),29.5,'exclude offline and unreported readings from averages');
assert.equal(run('farmDashboardData().alerts.length'),2,'one threshold alert and one offline alert');
assert.equal(run('farmDashboardData().alerts[0].range'),'18 ~ 32','honor device threshold overrides');
assert.equal(run('farmDashboardData().groups[0].online'),2);
assert.equal(run('farmDashboardData().groups[1].online'),0);
assert.equal(run("showcaseDashboardPage().includes('其他公司私有设备')"),false);
assert.equal(run("showcaseDashboardPage().includes('foreign')"),false);
assert.equal(run("farmAvailability(farmDashboardData()).includes('在线率 100%')"),true);
assert.equal(run("farmAvailability(farmDashboardData()).includes('在线率 0%')"),true);
assert.equal(run('farmTrendData(farmDashboardData(),farmDashboardData().metrics[0])[0].values[1]'),null,'missing samples remain gaps');
assert.equal(run('farmTrendData(farmDashboardData(),farmDashboardData().metrics[0]).length'),2,'exclude offline history');
run("devices[0].name='<img src=x onerror=alert(1)>'");
assert.equal(run("showcaseDashboardPage().includes('<img src=x')"),false);
assert.equal(run("showcaseDashboardPage().includes('&lt;img src=x')"),true);
run(`
 scenes.push({id:'pressure-a',metrics:[{key:'pressure',name:'压力',unit:'kPa'}]},{id:'pressure-b',metrics:[{key:'pressure',name:'压力',unit:'Pa'}]});
 devices.push({id:'kpa',companyId:'test-company',name:'压力站A',sceneId:'pressure-a',online:true,values:{pressure:100}},{id:'pa',companyId:'test-company',name:'压力站B',sceneId:'pressure-b',online:true,values:{pressure:100000}});
`);
assert.equal(run("farmDashboardData().metrics.filter(m=>m.key==='pressure').length"),2,'do not combine different units');
assert.equal(run("farmDashboardData().metrics.find(m=>m.unit==='kPa').value"),100);
run("devices[0].values.temperature=null;devices[1].values.temperature=NaN");
assert.equal(run('farmDashboardData().metrics[0].value'),null,'missing and invalid readings are never zero filled');
assert.equal(run("farmAverages(farmDashboardData()).includes('NaN')"),false);
assert.equal(run("farmMapPoints(farmDashboardData()).includes('NaN')"),false);
run("companyScenes=[{id:'area-a',company:'test-company',name:'后端配置区域'}];devices[0].workspaceSceneId='area-a'");
assert.equal(run('farmGroup(devices[0])'),'后端配置区域','use the backend workspace scene field');
run("companyScenes[0].company='other-company'");
assert.equal(run('farmGroup(devices[0])'),'一号区','do not read another company scene');
for(const coord of [{lng:null,lat:null},{lng:'',lat:30},{lng:' ',lat:30},{lng:181,lat:30},{lng:120,lat:91}]){
 assert.equal(run(`deviceMapHasCoordinates(${JSON.stringify(coord)})`),false);
}
assert.equal(run('deviceMapHasCoordinates({lng:0,lat:0})'),true);
assert.equal(run('deviceMapPoint({lng:null,lat:null},0,[120,30])[0]'),120,'missing coordinates never become a point at zero longitude');
const inRing=(point,ring)=>{
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
};
const nearby=[{lng:119.2085,lat:36.7682},{lng:119.2153,lat:36.7751},{lng:119.2117,lat:36.7726},{lng:null,lat:null}];
const area=JSON.parse(run(`JSON.stringify(farmMapAreaGeometry(${JSON.stringify(nearby)}))`));
assert.equal(area.located,3);assert.equal(area.missing,1);assert.equal(area.areas.length,1);
for(const d of nearby.slice(0,3))assert.ok(inRing([d.lng,d.lat],area.areas[0].ring),'cropping keeps every positioned device inside the visible map');
assert.ok(!inRing([120,37],area.areas[0].ring),'unrelated surrounding map is outside the device extent');
const single=JSON.parse(run('JSON.stringify(farmMapAreaGeometry([{lng:119.21,lat:36.77}]))'));
assert.ok(single.areas[0].ring.length>=12,'one device still has a rounded map extent');
assert.ok(inRing([119.21,36.77],single.areas[0].ring));
const distant=JSON.parse(run('JSON.stringify(farmMapAreaGeometry([{lng:119.21,lat:36.77},{lng:116.4,lat:39.9}]))'));
assert.equal(distant.areas.length,2,'distant sites do not fill a large unrelated corridor');
const split=JSON.parse(run(`JSON.stringify(farmMapAreaGeometry([{lng:113.64,lat:34.74},...${JSON.stringify(nearby)}]))`));
assert.deepEqual(split.areas.map(site=>site.count),[3,1],'a distant first device does not control the initial zoom');
assert.equal(split.missing,1);
assert.ok(run("farmMap(farmDashboardData()).includes('data-map-site')"));
run(`
 globalThis.views=[];
 globalThis.testCanvas={style:{}};
 globalThis.requestAnimationFrame=()=>1;
 deviceMapContainer={clientWidth:850,clientHeight:500,closest:()=>null,dataset:{},querySelector:()=>testCanvas};
 deviceMapInstance={setFitView(sites){views.push(sites)},getZoom:()=>16,lngLatToContainer:([x,y])=>({getX:()=>x,getY:()=>y})};
 Object.assign(farmMapAreaState,{map:deviceMapInstance,selection:0,fitOverlays:['main','remote'],areas:[{ring:[[200,100],[600,100],[500,370]]}]});
 fitFarmMapArea(true);fitFarmMapArea(false,-1);fitFarmMapArea(false,1);fitFarmMapArea(true);
 refreshFarmMapClip();
`);
assert.equal(run('JSON.stringify(views)'),JSON.stringify([['main'],['main','remote'],['remote'],['remote']]));
assert.match(run('testCanvas.style.clipPath'),/^polygon/);
run('deviceMapInstance.getZoom=()=>7;refreshFarmMapClip()');
assert.equal(run('testCanvas.style.clipPath'),'','regional views show the basemap');
run('deviceMapInstance.getZoom=()=>16;farmMapAreaState.areas[0].ring=[[1,1],[3,1],[2,3]];refreshFarmMapClip()');
assert.equal(run('testCanvas.style.clipPath'),'','a tiny projected outline must not hide the map');
run('deviceMapInstance=null;deviceMapContainer=null;farmMapAreaState.map=null;farmMapAreaState.frame=null;');
assert.equal(run('farmMapAreaGeometry([{lng:null,lat:null},{lng:181,lat:91}]).areas.length'),0);
run("devices[0].lng=119.21;devices[0].lat=36.77;devices.find(d=>d.id==='foreign').lng=116.4;devices.find(d=>d.id==='foreign').lat=39.9");
assert.equal(run('farmMapAreaGeometry().located'),1,'the crop uses only devices authorized for the current company');
run("platformBackend=true;registryLoaded=true;registryUpdatedAt=Date.now();registryError=''");
assert.equal(run('farmConnection().state'),'connected');
assert.equal(run("liveShouldSimulate({demo:true,demoOnline:true,online:true})"),true,'demo seed devices keep simulating so the showcase stays alive');
assert.equal(run("liveShouldSimulate({id:'dev-real',provisioned:true,online:true})"),false,'registered real sensors are never simulated by the browser');
run("registryError='服务暂时不可用'");
assert.equal(run('farmConnection().state'),'error');
assert.equal(run("farmAlerts(farmDashboardData()).includes('暂不能判断设备告警')"),true,'backend failures do not invent device alarms');
assert.equal(run("farmReadings(farmDashboardData()).includes('连接中断 · 最后读数')"),true);
run("registryError='';platformBackend=false");
run("devices=[];showcaseDashboardState.metric=''");
assert.equal(run('farmDashboardData().metrics.length'),0);
assert.equal(run("showcaseDashboardPage().includes('接入设备后显示区域分布')"),true);
assert.equal(run("showcaseDashboardPage().includes('Infinity')"),false);
assert.equal(run("farmTrend(farmDashboardData()).includes('<polyline')"),false,'empty data never produces a fabricated trend');
run(`
 platformBackend=true;showcaseDeviceId='backend-samples';showcaseLevel='year';showcaseState.summary=null;
 devices=[{id:'backend-samples',companyId:'test-company',name:'后端采样设备',sceneId:'env',online:true,values:{temperature:25}}];
 globalThis.CSS={escape:String};globalThis.capturedOptions=[];
 const fakeChartElement={dataset:{chartType:'line'},closest:()=>null};
 document.querySelector=selector=>selector.startsWith('#showcase-chart-')?fakeChartElement:null;
 window.echarts=globalThis.echarts={getInstanceByDom:()=>({setOption:options=>capturedOptions.push(options)})};
 showcaseSync();
`);
assert.equal(run('capturedOptions[0].series[0].data.every(value=>value===null)'),true,'backend detail chart gaps are not filled with simulated samples');
console.log('Showcase dashboard checks passed: backend state, company scope, workspace groups, coordinates, thresholds, real history gaps, no backend simulation and empty states.');
