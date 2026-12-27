const http=require('http'),fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto'),L=require('./lib'),MCP=require('./tools');
const ON=L.ONLINE,PORT=+process.env.PORT||4317,EVERY=5*60e3,REPO=process.env.CROSSDROP_REPO||process.env.RENDER_GIT_REPO_SLUG;let error=null,tried=0;
const pull=()=>{tried=Date.now();return L.refresh().then(d=>{error=null;return d}).catch(e=>{error=e.message;console.error('Refresh failed:',e.message);throw e})};
const page=fs.readFileSync(path.join(__dirname,'index.html'));
const inline=[...page.toString().matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>`'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
const SAFE={'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex','content-security-policy':`default-src 'self'; script-src 'self' ${inline}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://*.rbxcdn.com https://*.qstv.on.epicgames.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`};
// Visit limits, used online only. "all" caps everyone together, so faking an address doesn't help.
let hits=new Map();setInterval(()=>hits=new Map(),60e3).unref();
const over=(k,max)=>{const n=(hits.get(k)||0)+1;hits.set(k,n);return n>max};
const LIMIT={'/api/search':[12,40],'/api/idea':[12,40],'/api/live':[40,150],'/api/refresh':[4,20],mcpSearch:[12,40]};
const body=q=>new Promise((ok,no)=>{let b='',n=0;q.setEncoding('utf8');q.on('data',d=>{n+=d.length;if(n>65536){no(Error('Too large'));q.destroy()}else b+=d}).on('end',()=>ok(b)).on('error',no)});
const seen=new Map();
async function remember(k,f){const c=seen.get(k);if(c&&Date.now()-c.t<(c.v.note?60e3:10*60e3))return c.v;const v=await f();if(seen.size>=150)seen.delete(seen.keys().next().value);seen.set(k,{t:Date.now(),v});return v}
let pack={k:''},pack2={k:-1};
http.createServer(async(q,r)=>{
  const out=(c,type,b,h={})=>{const gz=b.length>1000&&/\bgzip\b/.test(q.headers['accept-encoding']||'');if(gz&&!h['content-encoding'])b=zlib.gzipSync(b);r.writeHead(c,{...SAFE,'content-type':type,'cache-control':'no-cache',vary:'accept-encoding',...(gz?{'content-encoding':'gzip'}:{}),...h});r.end(q.method==='HEAD'?undefined:b)};
  const send=(c,b)=>out(c,'application/json',Buffer.from(JSON.stringify(b)));
  try{
    const u=new URL(q.url,'http://localhost'),p=u.pathname;
    if(!ON&&![`localhost:${PORT}`,`127.0.0.1:${PORT}`].includes(q.headers.host))return send(403,{error:'Local use only'});
    const mcp=p==='/mcp'||p==='/api/mcp',ip=q.headers['cf-connecting-ip']||(q.headers['x-forwarded-for']||'').split(',')[0].trim()||q.socket.remoteAddress;
    // The address other people's AI connects to. No sign-in, nothing stored, and every tool only reads.
    if(mcp){const cors=ON?{'access-control-allow-origin':'*','access-control-allow-headers':'content-type, accept, mcp-protocol-version, mcp-session-id','access-control-allow-methods':'POST, OPTIONS'}:{},say=(c,b)=>out(c,'application/json',Buffer.from(b?JSON.stringify(b):''),cors);
      if(q.method==='OPTIONS')return say(204);if(q.method!=='POST')return out(405,'application/json',Buffer.from('{"error":"This address is for AI apps. Add it as a connector."}'),{...cors,allow:'POST, OPTIONS'});
      if(ON&&(over(ip+'/mcp',60)||over('all/mcp',300)))return say(429,{jsonrpc:'2.0',id:null,error:{code:-32000,message:'Too many requests. Wait a minute, then try again.'}});
      let m;try{m=JSON.parse(await body(q))}catch{return r.destroyed?0:say(400,{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Could not read that message'}})}
      const allow=t=>!ON||!['check_idea','search_roblox'].includes(t)||!(over(ip+'mcpSearch',LIMIT.mcpSearch[0])||over('allmcpSearch',LIMIT.mcpSearch[1]));
      const a=await MCP.handle(m,allow);return a?say(200,a):say(202)}
    if(!['GET','HEAD'].includes(q.method)&&!(q.method==='POST'&&p==='/api/refresh'))return send(405,{error:'Not allowed'});
    if(ON&&p!=='/api/status'){const m=LIMIT[p];
      if(over(ip,200)||m&&(over(ip+p,m[0])||over('all'+p,m[1])))return send(429,{error:'Too many requests. Wait a minute, then try again. (429)'})}
    if(p==='/')return out(200,'text/html; charset=utf-8',page);
    const file={'/style.css':['style.css','text/css; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/more.js':['more.js','text/javascript; charset=utf-8'],'/match.js':['match.js','text/javascript; charset=utf-8'],'/money.js':['money.js','text/javascript; charset=utf-8'],'/favicon.svg':['favicon.svg','image/svg+xml'],'/favicon.ico':['favicon.svg','image/svg+xml']}[p];
    if(file)return out(200,file[1],fs.readFileSync(path.join(__dirname,file[0])));
    if(p==='/api/status')return send(200,{t:L.latest()?.t||0,error});
    if(p==='/api/live'||p==='/api/history'){const id=u.searchParams.get('id');if(!/^\d{1,16}$/.test(id||''))return send(400,{error:'Bad game id'});return send(200,p==='/api/live'?await L.live(+id):await L.fullHistory(id))}
    if(p==='/api/buzz')return send(200,await L.buzz());
    // Smaller games and Fortnite islands. Big, so it's packed once and reused.
    if(p==='/api/more'){const k=L.wide().t+'-'+(L.latest()?.t||0);if(pack2.k!==k)pack2={k,b:zlib.gzipSync(JSON.stringify(L.more()))};
      return /\bgzip\b/.test(q.headers['accept-encoding']||'')?out(200,'application/json',pack2.b,{'content-encoding':'gzip'}):out(200,'application/json',zlib.gunzipSync(pack2.b))}
    if(p==='/api/island'){const c=u.searchParams.get('code')||'',i=/^\d{4}-\d{4}-\d{4}$/.test(c)&&L.island(c);return i?send(200,{points:i.h.map(([t,v])=>({t,v}))}):send(404,{error:'Island not measured'})}
    if(p==='/api/earn'){const c=u.searchParams.get('code'),i=u.searchParams.get('id'),k=c?(/^\d{4}-\d{4}-\d{4}$/.test(c)?c:''):(/^\d{1,16}$/.test(i||'')?+i:''),e=k&&L.earnings(k);return e?send(200,e):send(404,{error:'No earnings estimate for this one'})}
    if(p==='/api/games'){const d=L.latest()||await pull(),k=L.stamp()+error+L.wide().t;
      if(pack.k!==k)pack={k,b:Buffer.from(JSON.stringify({...d,games:L.chartGames(),error,every:EVERY,wide:L.wide().t,history:L.shareHistory(),calibration:L.measured(),hooks:L.hookInfo(),mechanics:L.mechanics(d.games)}))};
      return out(200,'application/json',pack.b)}
    if(p==='/api/refresh'){if(q.method!=='POST')return send(405,{error:'Not allowed'});if(!ON||Date.now()-(L.latest()?.t||0)>2*60e3)await pull();return send(200,{ok:true})}
    if(p==='/api/idea'||p==='/api/search'){const s=(u.searchParams.get('q')||'').trim().slice(0,80),k=p+s.toLowerCase();
      if(p==='/api/idea')return s?send(200,await remember(k,()=>L.idea(s))):send(400,{error:'Describe an idea first'});
      return send(200,s?await remember(k,()=>L.find(s)):{games:[]})}
    send(404,{error:'Not found'});
  }catch(e){if(ON)console.error(e.message);if(!r.headersSent)send(502,{error:!ON||/^(Roblox returned|Game not found)/.test(e.message)?e.message:'Something went wrong'})}
}).on('error',e=>{console.error(e.code==='EADDRINUSE'?`Crossdrop is already running. Open http://localhost:${PORT}`:e.message);process.exit(1)}).listen(PORT,ON?'0.0.0.0':'127.0.0.1',async()=>{
  console.log(ON?'Crossdrop is online, port '+PORT:`Crossdrop: http://localhost:${PORT}`);
  const sync=()=>L.sync(REPO).then(ok=>console.log(ok?'Saved history loaded from GitHub':'No saved history on GitHub yet')).catch(e=>console.error('History not loaded:',e.message));
  const wide=()=>L.syncWide(REPO).then(ok=>ok&&console.log('Smaller games and islands updated')).catch(e=>console.error('Smaller games not loaded:',e.message));wide();setInterval(wide,30*60e3);
  if(ON){await sync();setInterval(sync,10*60e3)}
  const tick=()=>{const d=L.latest();if((!d||Date.now()-d.t>=EVERY)&&Date.now()-tried>=60e3)pull().catch(()=>{}).finally(()=>tried=Date.now())};tick();setInterval(tick,15e3)});
