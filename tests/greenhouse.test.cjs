const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const environment=vm.createContext({
 document:{querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},documentElement:{style:{setProperty(){}}}},
 localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},
 window:{location:{hostname:'47.83.133.210'},addEventListener(){},matchMedia:()=>({matches:false}),scrollTo(){}},
 setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},MutationObserver:class{observe(){}disconnect(){}},console,URL,Blob,AbortController,TextDecoder
});
for (const name of ['app.js','visual.js','news.js','telemetry.js','provisioning.js','platform_features.js','organization.js','device3d.js','whiteboard.js','showcase_dashboard.js','portal.js']){
 vm.runInContext(fs.readFileSync(path.join(root,name),'utf8').replace(/init\(\);\s*$/,''),environment,{filename:name});
}
const run=s=>vm.runInContext(s,environment);
const json=s=>JSON.parse(run('JSON.stringify('+s+')'));
const data=JSON.parse(fs.readFileSync(path.join(root,'devices.json'),'utf8'));
environment.fixture=data.devices.filter(d=>d.id!=='ENV-003').map((d,i)=>({...d,provisioned:true,readings:[],cameraUrl:'mock',location:i<2?d.location.replace('猪舍','大棚'):d.location}));
environment.scenesFixture=data.scenes;
const before=JSON.stringify(environment.fixture);
run("companyId='company-c';currentUser={id:'test',role:'company_admin',companyId};platformBackend=true;platform={companies:[{id:companyId,name:'牧源养殖'}]};scenes=scenesFixture;mergeServerDevices(fixture)");
const groups=()=>json('cameraSceneGroups().map(g=>[g.name,g.devices.length])');
assert.deepEqual(groups(),[['1 号大棚',8],['2 号大棚',8]]);
assert.equal(run('renderCamera().includes("共 2 个位置 · 16 路摄像头")'),true);
assert.equal(run('new Set(cameraSceneGroups().flatMap(g=>g.devices.map(d=>d.id))).size'),16);
for(const [i,d] of json('devices').entries()){
 const orig=environment.fixture[i];
 assert.equal(d.location,orig.location.replace('猪舍','大棚'));
 for(const key of ['id','cameraUrl','name','lat','lng','companyId'])assert.equal(d[key],orig[key]);
}
run('mergeServerDevices(fixture)');
assert.deepEqual(groups(),[['1 号大棚',8],['2 号大棚',8]]);
assert.equal(JSON.stringify(environment.fixture),before);
assert.equal(run('JSON.stringify(serverDevices)'),before);
const row=environment.fixture[2];
environment.settingsPath='devices/'+encodeURIComponent(row.id)+'/settings';
environment.edit={method:'POST',body:JSON.stringify({location:row.location.replace('猪舍','大棚'),sampleInterval:17})};
assert.deepEqual(JSON.parse(run('preserveStoredLocation(settingsPath,edit).body')),{sampleInterval:17});
assert.ok(JSON.parse(environment.edit.body).location);
environment.edit.body=JSON.stringify({location:'实验田'});
assert.equal(JSON.parse(run('preserveStoredLocation(settingsPath,edit).body')).location,'实验田');
for(const [name,want] of [['一号猪舍·东侧','1 号大棚·东侧'],['2号猪舍 / 北侧','2 号大棚 / 北侧'],['3 号猪舍','3 号猪舍'],['1 号温室','1 号温室'],['12 号猪舍','12 号猪舍'],['1 号猪舍外','1 号猪舍外'],['二号猪舍','2 号大棚']]){
 environment.loc=name;
 assert.equal(run('siteDeviceLocation({companyId,location:loc})'),want);
 assert.equal(run("siteDeviceLocation({companyId:'other',location:loc})"),name);
}
run("window.location.hostname='8407laboratory.xyz';mergeServerDevices(fixture)");
assert.deepEqual(groups(),[['1 号大棚',2],['1 号猪舍',6],['2 号猪舍',8]]);
assert.equal(JSON.stringify(environment.fixture),before);
console.log('PASS: camera groups 2+6+8 -> 8+8, 16 unique IDs, unchanged records, settings, other sites and companies');