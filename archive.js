// Run by hand now and then: collect past visit counts of the biggest Roblox games from the Internet Archive.
// Roblox only publishes today's total, so these old copies of its own pages are the real points between launch and now.
delete process.env.CROSSDROP_ONLINE;
const fs=require('fs'),path=require('path'),L=require('./lib'),OUT=path.join(__dirname,'visits.json');
const end=Date.now()+(+process.env.ARCHIVE_MINUTES||45)*6e4,sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DONE=path.join(__dirname,process.env.PAGES?'.done-pages.tmp':'.done.tmp');let done=[];try{done=JSON.parse(fs.readFileSync(DONE,'utf8'))}catch{}
let slot=0,failed=0,out={};try{out=JSON.parse(fs.readFileSync(OUT,'utf8'))}catch{}
async function get(u){for(let i=0;i<3;i++){const at=slot=Math.max(slot+4000,Date.now());await sleep(at-Date.now());
  const r=await fetch(u,{signal:AbortSignal.timeout(60000)}).catch(()=>null);if(r?.ok)return r.text().catch(()=>null);if(r?.status===404)return'';slot=Date.now()+(r?.status===429?120000:15000)}failed++;return null}
const stamp=s=>Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6,8),+s.slice(8,10),+s.slice(10,12));
async function list(url){const t=await get('https://web.archive.org/cdx/search/cdx?url='+encodeURIComponent(url)+'&fl=timestamp,original&filter=statuscode:200&collapse=timestamp:6&limit=200');return t===null?null:t.split('\n').filter(Boolean).map(l=>l.split(' '))}
const count=t=>{const m=/id="?game-visit-count"?[^>]*title="?([\d,]+)/.exec(t)||/"visits":\s*(\d+)/.exec(t);return m?+m[1].replace(/,/g,''):0};
async function game(g){
  // Roblox's pages carried the total until about 2022. After that it comes from copies of its public data address.
  // PAGES=1 looks only at the older pages, which are much slower to search. Each run adds to what is already there.
  failed=0;const pages=process.env.PAGES,b=pages?[]:await list(`games.roblox.com/v1/games?universeIds=${g.id}`),a=pages?await list(`roblox.com/games/${g.placeId}*`):[];if(!a||!b)return;
  const all=[...b,...a.filter(x=>x[0]<'202301')].filter(x=>/\/games\/\d+(\/[^/?]*)?\/?$|universeIds=\d+$/.test(x[1])).sort((p,q)=>p[0]<q[0]?-1:1),want=[];
  // About ten copies, spread evenly over the game's life.
  const from=Date.parse(g.created),step=(Date.now()-from)/10;for(let k=0;k<10;k++){const at=from+step*(k+.5),x=all.filter(x=>Math.abs(stamp(x[0])-at)<=step/2).sort((p,q)=>Math.abs(stamp(p[0])-at)-Math.abs(stamp(q[0])-at))[0];if(x)want.push(x)}
  const got=[];for(const[t,u]of want){const x=await get(`https://web.archive.org/web/${t}id_/${u}`);got.push([stamp(t),x?count(x):0])}if(failed&&!got.some(p=>p[1]))return;got.push(...(out[g.id]||[]));got.sort((p,q)=>p[0]-q[0]);
  const pts=got.filter(p=>p[1]>0&&p[0]>from&&p[1]<=g.visits);
  // Visits only ever go up. Drop any copy that says otherwise.
  const ok=[];for(const p of pts)if(!ok.length||p[1]>=ok[ok.length-1][1])ok.push(p);
  out[g.id]=ok;done.push(g.id);fs.writeFileSync(DONE,JSON.stringify(done));fs.writeFileSync(OUT+'.tmp',JSON.stringify(out));fs.renameSync(OUT+'.tmp',OUT);
}
(async()=>{const w=L.wide().games,seen=new Set(),all=[...(L.latest()?.games||[]),...w].filter(g=>!seen.has(g.id)&&seen.add(g.id)&&g.visits>5e6&&g.ageDays>120&&!done.includes(g.id)&&(!process.env.PAGES||Date.parse(g.created)<Date.UTC(2022,6))).sort((a,b)=>b.visits-a.visits);let i=0,n=0;
  await Promise.all(Array.from({length:1},async()=>{while(i<all.length&&Date.now()<end){const g=all[i++];await game(g).catch(e=>console.error(g.id,e.message));if(++n%5===0)console.log(n,'games,',Object.values(out).filter(x=>x.length).length,'with past counts')}}));
  console.log('Done.',Object.keys(out).length,'games looked up,',Object.values(out).filter(x=>x.length).length,'with past counts')})();
