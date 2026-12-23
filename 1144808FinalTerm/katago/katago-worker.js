// KataGo（WebAssembly）背景工作程式。引擎與啟動方式取自開源專案 Web KaTrain（MIT）。
let eng=null;
const post=m=>self.postMessage(m);
async function start(d){
  const url=n=>new URL(n,self.location.href).href;
  const compile=async u=>{const r=await fetch(u);if(!r.ok)throw new Error('wasm '+r.status);return WebAssembly.compile(await r.arrayBuffer())};
  const [factory,wasm,mres]=await Promise.all([import(url('katago.mjs')),compile(url('katago.wasm')),fetch(url('katago-small.bin.gz'))]);
  if(!mres.ok)throw new Error('model '+mres.status);
  const data=new Uint8Array(await mres.arrayBuffer());
  const path=(data[0]===0x1f&&data[1]===0x8b)?'/model.bin.gz':'/model.bin';
  eng=await factory.default({
    arguments:['gtp','-config','/engine.cfg','-model',path],
    instantiateWasm:(imports,ready)=>{WebAssembly.instantiate(wasm,imports).then(i=>ready(i,wasm)).catch(e=>post({error:'wasm '+(e&&e.message||e)}))},
    preRun:[m=>{m.FS.writeFile('/engine.cfg',d.cfg);m.FS.writeFile(path,data)}],
    print:line=>post({line}),printErr:l=>post({log:String(l)}),
    onAbort:w=>post({error:'abort '+w}),onExit:c=>post({error:'exit '+c})
  });
  post({loaded:true});
}
self.onmessage=async e=>{const d=e.data;
  if(d&&d.cmd==='start'){try{await start(d)}catch(err){post({error:String(err&&err.message||err)})}}
  else if(typeof d==='string'&&eng){eng.ccall('katago_input',null,['string'],[d])}};
