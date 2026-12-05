import {chromium} from 'playwright-core';
import C from '@sparticuz/chromium';
import assert from 'node:assert/strict';
const mode=process.argv[2]||'eve';
const browser=await chromium.launch({args:[...C.args,'--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows'],executablePath:await C.executablePath()});
const phone=mode==='mobile';
const p=await browser.newPage({viewport:phone?{width:820,height:407}:{width:1030,height:715},reducedMotion:'reduce',isMobile:phone,hasTouch:phone});
let unhandled=0,orders=[],failed=mode==='retry',network=[],errors=0;
p.on('pageerror',e=>{unhandled++; if(unhandled<=4) console.log("error",e.stack?.slice(0,900))});
p.on('console',msg=>{if(msg.type()==='error'&&!/Failed to load resource|deprecated|status of 403|status of 404/.test(msg.text())&&errors++<8) console.log('log',msg.text().slice(0,420))});
p.on('response',r=>{if(/(_low|Fused_v2)\.glb/.test(r.url())){let info=[r.status(),r.url().split('/').pop()];network.push(info);console.log(...info)}});
p.on('requestfailed',r=>{if(r.url().includes('_low.glb'))console.log("failed",r.failure()?.errorText)});
await p.route('**/*',r=>{
 const url=new URL(r.request().url());
 if(url.protocol==='blob:'||url.protocol==='data:')return r.continue();
 if(r.request().method()!=='GET' || url.pathname.startsWith('/api/'))return r.fulfill({status:503,body:'{}',contentType:'application/json'});
 if(url.pathname.endsWith('_low.glb')&&(failed||url.hostname==='127.0.0.1')) return r.fulfill({status:404,body:'model not synced',headers:{'Access-Control-Allow-Origin':'*'}});
 if(url.hostname==='127.0.0.1'||url.href.startsWith('https://media.base44.com/files/public/6af625cd654fa5b8954442ce/'))return r.continue();
 return r.fulfill({status:404,body:'QA offline'});
});
await p.addInitScript((mode)=>{
 const roster=['female','male'].map((gender,i)=>({name:!i?'TestEve':'TestAdam',id:'char_qa'+i,gender,creator_body:'fused-'+gender+'-v1',appearance_version:4,model_url:'/models/characters/fused/'+(!i?'Female':'Male')+'_Fused_v2.glb'}));
 localStorage.setItem('wwm_character_roster_v1::__anon__',JSON.stringify(roster));
 localStorage.setItem('wwm_character_active_v1::__anon__',roster[mode==='mobile'?1:0].id);
 localStorage.setItem('game3d_menu_motion','false');
 if(mode==='knight')for (let i=0;i<2;i++)localStorage.setItem('axe_costume_wardrobe_v1::__anon__::char_qa'+i,JSON.stringify({owned:['axe_costume_knight'],equippedCostumeId:'axe_costume_knight',knightAutoEquipped:true,hidden:false}));
 window.steps=[];
 ['game3dWorldAvatarReady','game3dWorldAvatarLoadError','gw3dSceneTeardown','axeCharacterActivated','game3dCheckpointFlush'].forEach(key=>addEventListener(key,e=>window.steps.push([key,e.detail?.modelUrl,e.detail?.characterId])));
},mode);
const enter=p.locator('button.axe-login-play');
const status=async()=>await p.evaluate(()=>({events:window.steps,xyz:window.__localPlayerPos,ui:document.body.innerText.slice(0,300),model:window.steps.filter(a=>a[0]==='game3dWorldAvatarReady').at(-1)?.[1]}));
const select=async()=>{
 await enter.waitFor({timeout:75000});
 if((await enter.innerText()).includes('SERVER'))await enter.click({force:true});
 await p.locator('.axe-login[data-entry-step="select"]').waitFor();
 console.log('select', (await enter.innerText()).slice(-16));
};
const waitWorld=async()=>{
 await enter.waitFor({state:'detached',timeout:50000});
 await p.waitForFunction(()=>!document.querySelector('.axe-world-entry-curtain')&&window.__localPlayerPos);
 console.log('entered',JSON.stringify((await status()).events.slice(-5)));
};
const logout=async()=>{
 await p.keyboard.press('Escape');
 const quit=p.getByRole('button',{name:'Character logout'});
 await quit.waitFor({timeout:12000});await quit.click({force:true});
 await p.getByRole('button',{name:/confirm leave world/i}).click({force:true});
 await select();console.log("logged out");
};
const change=async(q,target)=>{
 await p.evaluate(q=>{const g=JSON.parse(localStorage.getItem('game_graphics_settings'));g.quality=q;localStorage.setItem('game_graphics_settings',JSON.stringify(g));dispatchEvent(new CustomEvent('graphicsSettingsChanged',{detail:g}));},q);
 await p.waitForFunction(t=>window.steps.filter(a=>a[0]==='game3dWorldAvatarReady').at(-1)?.[1]?.endsWith(t),target,{timeout:30000});
 console.log('preset',q,(await status()).model);
};
try{
 await p.goto('http://127.0.0.1:4421/gameview',{waitUntil:'domcontentloaded',timeout:60000});
 await select();
 if(mode==='retry'){
   await p.getByRole('button',{name:'Retry world'}).waitFor({timeout:45000});
   console.log('both locations offline',JSON.stringify((await status()).events.slice(-3)));
   failed=false;await p.getByRole('button',{name:'Retry world'}).click({force:true});
 }else await enter.click({force:true});
 await waitWorld();
 const expected=mode==='knight'?'Knight_Female_low.glb':phone?'Male_Fused_v2_low.glb':'Female_Fused_v2_low.glb';
 assert.ok((await status()).model.endsWith(expected));
 const before=(await status()).xyz;
 await p.keyboard.down('w');await p.waitForTimeout(1100);await p.keyboard.up('w');
 const after=(await status()).xyz;
 console.log('moved',Math.hypot(before.x-after.x,before.z-after.z));
 await p.screenshot({path:'/tmp/fs-world-'+mode+'.jpg',type:'jpeg',quality:78,timeout:12000}).catch(()=>{});
 if(mode==='eve'){
   await change('medium','Female_Fused_v2.glb');await change('high','Female_Fused_v2.glb');
   await change('ultra','Female_Fused_v2.glb');await change('low','Female_Fused_v2_low.glb');
 }
 await logout();
 if(mode==='knight')await p.getByRole('button',{name:/TestAdam, level/i}).click({force:true});
 await enter.click({force:true});await waitWorld();
 assert.ok((await status()).model.endsWith(mode==='knight'?'Knight_Male_low.glb':expected));
 console.log('PASS '+mode,JSON.stringify(await status()),'unhandled',unhandled);
}catch(err){
 console.log('FAIL',mode,String(err),JSON.stringify(await status().catch(()=>'')));
 await p.screenshot({path:'/tmp/fs-failed-'+mode+'.jpg',type:'jpeg',quality:70,timeout:6000}).catch(()=>{});
 process.exitCode=1;
}
finally{ await browser.close(); }
