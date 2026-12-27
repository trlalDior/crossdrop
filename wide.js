// Run by GitHub every few hours: look past the Roblox charts for smaller games, and measure Fortnite islands.
// Writes wide.json (what the site shows) and state.json (where to carry on next time).
delete process.env.CROSSDROP_ONLINE;
const fs=require('fs'),path=require('path'),crypto=require('crypto'),L=require('./lib');
const DIR=path.join(__dirname,'data'),OUT=path.join(DIR,'wide.json'),STATE=path.join(DIR,'state.json');
const MINUTES=+process.env.WIDE_MINUTES||22,end=Date.now()+MINUTES*6e4,DAY=864e5,today=Math.floor(Date.now()/DAY);
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}};
const old=read(OUT,{games:[],islands:[]}),state=read(STATE,{term:0,cursor:'',seen:{}});
// Raise RULES when the scoring rules change, so everything saved under older rules is measured again.
const RULES=2;if(old.v!==RULES)for(const x of[...old.games,...old.islands])x.t=0;
const TERMS=`bank heist,pirate,ninja,haunted,train,prison escape,fishing,boxing,tank battle,dragon,restaurant,parkour,ragdoll,traitor,airport,zombie survival,tower defense,tycoon,simulator,obby,racing,drift,horror co-op,murder mystery,hide and seek,capture the flag,battle royale,sword fighting,magic,wizard school,superhero,space,submarine,island survival,flood,volcano,tornado,disaster,bomb,laser tag,paintball,dodgeball,football,basketball,soccer,golf,bowling,wrestling,arena,gladiator,castle siege,medieval,kingdom,war,army,sniper,gun game,free for all,team deathmatch,zone wars,squad shooter,extraction,looter,dungeon,boss fight,rpg quest,open world,crafting,mining,factory,automation,farm,garden,cooking,pizza,cafe,hospital,police,criminal,mafia,detective,escape room,puzzle,quiz,trivia,word,chess,cards,party games,minigames,red light green light,musical chairs,king of the hill,climbing,jump,tower,speed run,roller coaster,theme park,build a boat,build to survive,building,sandbox physics,destruction,car crash,trucks,trains,planes,flight,helicopter,motorcycle,bike,skateboard,surfing,snowboard,ice,winter,summer,desert,jungle,dinosaur,shark,monster,alien,robot,mech,vampire,ghost,backrooms,maze,elevator,mall,school,camping,forest,night shift,store,merge,idle,incremental,rng,collect,steal,trading,auction,gold rush,treasure,cave,ocean,fish,bees,ants,animals,wolf,cat,dog,egg,potion,alchemy,throwing,punch,strength,muscle,speed,magnet,portal,time travel,gravity,invisible,morph,prop hunt,infection,juggernaut,tag,assassin,spy,hacker,duel,parry,blade,archery,cannon,naval battle,co-op,2 player,4 player,story,choices`.split(',').map(s=>s.trim());

// ---------- Roblox: games that never reach the charts ----------
async function roblox(){
  const chart=new Set((L.latest()?.games||[]).map(g=>g.id)),map=new Map(),found=new Map(),n=Math.min(TERMS.length,+process.env.WIDE_TERMS||70);let bad=0;
  for(let i=0;i<n;i++){
    const q=TERMS[(state.term+i)%TERMS.length];
    try{const r=await fetch(`https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(q)}&pageType=all&sessionId=${crypto.randomUUID()}`,{signal:AbortSignal.timeout(20000)});
      if(!r.ok){if(++bad>8)break;await sleep(6000);continue}
      for(const s of(await r.json()).searchResults||[])if(s.contentGroupType==='Game')for(const g of s.contents||[])if(!g.isSponsored&&!chart.has(g.universeId)&&g.playerCount>=20){L.add(map,g);found.set(g.universeId,1)}
    }catch{if(++bad>8)break}
    await sleep(900);
  }
  state.term=(state.term+n)%TERMS.length;
  // Look again at the ones already listed, so their numbers and growth stay current.
  const before=new Map(old.games.map(g=>[g.id,g]));for(const g of old.games)if(!map.has(g.id)&&!chart.has(g.id)&&Date.now()-g.t>21*36e5)map.set(g.id,{up:g.up,down:g.down,charts:[]});
  const raw=map.size?await L.details(map):[],now=Date.now();
  const live=raw.filter(g=>g.playing>=15),past=new Map(live.map(g=>[g.id,L.nearest(before.get(g.id)?.h||[],x=>x[0],now)?.[1]])),move=L.drift(live.map(g=>[g.playing,past.get(g.id)]));
  const fresh=live.map(g=>{const was=before.get(g.id),h=(was?.h||[]).filter(x=>now-x[0]<9*DAY);if(!h.length||now-h[h.length-1][0]>21*36e5)h.push([now,g.playing]);
    return{...L.score(g,past.get(g.id)*move),icon:was?.icon||null,h,vm:L.visitMarks(was?.vm,g.visits,now),t:now}});
  const got=new Set(raw.map(g=>g.id)),keep=old.games.filter(g=>!got.has(g.id)&&!chart.has(g.id)&&now-g.t<4*DAY);
  const all=[...fresh,...keep].map(g=>({...g,potential:gem(g)})).sort((a,b)=>b.potential-a.potential||b.score-a.score).slice(0,3000);
  await L.icons(all.filter(g=>!g.icon));
  console.log('Roblox: searched',n,'terms, found',found.size,'games off the charts, keeping',all.length);
  return all;
}
// The low end of the likely like-rate, so 9 likes out of 10 votes doesn't beat 9,000 out of 10,000.
function liked(up,down){const n=up+down;if(!n)return 0;const z=1.96,p=up/n;return(p+z*z/2/n-z*Math.sqrt((p*(1-p)+z*z/4/n)/n))/(1+z*z/n)}
function gem(g){
  if(g.playing>3000||g.playing<30||g.ip||g.unclassified||!g.sure||g.up+g.down<50)return 0;
  const like=Math.max(0,Math.min(100,(liked(g.up,g.down)-.6)/.35*100)),grow=g.growth==null?50:Math.max(0,Math.min(100,50+g.growth)),young=g.ageDays==null?40:g.ageDays<120?100:g.ageDays<400?65:30;
  return Math.round(g.parts.fit*.5+like*.25+grow*.15+young*.1);
}

// ---------- Fortnite: islands measured from Epic's public numbers ----------
const API='https://api.fortnite.com/ecosystem/v1/islands',T=new Date();T.setUTCHours(0,0,0,0);
const RANGE=`from=${new Date(T-7*DAY).toISOString()}&to=${T.toISOString()}`;
let slot=0,limited=0;
// Epic allows about 8 lookups a second. Stay under that, and back off for everyone when told to.
async function epic(u){for(let i=0;i<4;i++){const at=slot=Math.max(slot+155,Date.now());await sleep(at-Date.now());
  const r=await fetch(API+u,{signal:AbortSignal.timeout(20000)}).catch(()=>null);
  if(r?.status===404)return null;if(r?.status===429){limited++;slot=Date.now()+2500;continue}if(!r?.ok){await sleep(1500);continue}return r.json().catch(()=>null)}
  throw Error('Epic did not answer')}
const byDay=a=>new Map((a||[]).filter(x=>x.value!=null).map(x=>[Date.parse(x.timestamp),x.value]));
const MIN=30,done=new Set(),islands=new Map(old.islands.map(x=>[x.code,x]));let looked=0,last=T-DAY;
// Epic leaves a day empty when too few people played, so an empty day counts as nobody. The newest day can also be late, so find it first.
async function newest(){const big=[...islands.values()].sort((a,b)=>b.players-a.players).slice(0,6),seen=[];for(const x of big){const m=await epic(`/${x.code}/metrics/day/unique-players?${RANGE}`).catch(()=>null);for(const v of m?.intervals||[])if(v.value!=null)seen.push(Date.parse(v.timestamp))}if(seen.length)last=Math.max(...seen)}
// Epic only gives out the last 7 days, so each day is kept here: daily for five weeks, then one average for each week.
function joined(old=[],now){const cut=today*DAY-35*DAY,out=[],wk=new Map();for(const r of old.filter(r=>r[0]<now[0][0])){if(r[0]>=cut){out.push(r);continue}const k=Math.floor(r[0]/7/DAY),a=wk.get(k)||[];a.push(r);wk.set(k,a)}
  const avg=(a,i)=>Math.round(a.reduce((n,r)=>n+(r[i]||0),0)/a.length);return[...[...wk.values()].map(a=>a.length===1?a[0]:a.every(r=>r[2]!=null)?[a[0][0],avg(a,1),avg(a,2)]:[a[0][0],avg(a,1)]),...out,...now]}
async function measure(x){
  if(done.has(x.code)||Date.now()>end)return;done.add(x.code);
  let m;try{m=await epic(`/${x.code}/metrics/day?${RANGE}`)}catch{return}
  looked++;const people=byDay(m?.uniquePlayers),days=Array.from({length:7},(_,i)=>last-(6-i)*DAY),v=days.map(d=>people.get(d)||0),first=v.findIndex(Boolean),span=first<0?3:Math.min(3,7-first),players=Math.round(v.slice(-span).reduce((n,k)=>n+k,0)/span);
  if(first<0||players<MIN){islands.delete(x.code);state.seen[x.code]=today;return}
  delete state.seen[x.code];
  // Averages count each day by how many people it had, so a quiet day can't swing them.
  const total=v.reduce((n,k)=>n+k,0),mean=a=>{let s=0,n=0;for(const [d,k] of a){const p=people.get(d)||0;s+=k*p;n+=p}return n?{v:s/n,n}:null},sum=a=>[...byDay(a).values()].reduce((n,k)=>n+k,0);
  const back=mean((m.retention||[]).filter(r=>r.d1!=null&&people.get(Date.parse(r.timestamp))).map(r=>[Date.parse(r.timestamp),r.d1])),mins=mean(byDay(m.averageMinutesPerPlayer)),peaks=byDay(m.peakCCU),played=byDay(m.minutesPlayed);
  const prior=v.slice(0,4),was=prior.reduce((n,k)=>n+k,0)/4,ready=prior.filter(Boolean).length>=3&&was>=MIN,was2=islands.get(x.code);
  islands.set(x.code,{code:x.code,title:(x.title||'Untitled').slice(0,120),creator:x.creatorCode||x.creator||'',tags:(x.tags||[]).slice(0,6),players,peak:Math.max(0,...days.slice(-3).map(d=>peaks.get(d)||0)),minutes:+(mins?.v||0).toFixed(1),
    d1:back&&back.n>=50?+(back.v*100).toFixed(1):null,d1n:back?.n||0,fav:+(sum(m.favorites)/total*100).toFixed(1),rec:+(sum(m.recommendations)/total*100).toFixed(1),was:ready?was:null,fresh:first>=4,steady:v.slice(-3).filter(Boolean).length,
    h:joined(was2?.h,days.map((d,i)=>[d,v[i],Math.round(played.get(d)??v[i]*(mins?.v||0))]).slice(first)),mechanics:L.classifyIsland(x),img:was2?.img||null,pub:was2?.pub||null,imgT:was2?.imgT||0,t:Date.now()});
}
async function all(list){let i=0;await Promise.all(Array.from({length:6},async()=>{while(i<list.length&&Date.now()<end)await measure(list[i++])}))}
const page=async after=>{const j=await epic(`?size=1000${after?'&after='+encodeURIComponent(after):''}`);return{list:j?.data||[],next:j?.links?.next?j.meta?.page?.nextCursor||'':''}};
const due=x=>!done.has(x.code)&&!(today-state.seen[x.code]<3)&&!(islands.get(x.code)?.t>Date.now()-20*36e5);
// What Fortnite's own Discover rows show right now, so popular islands are measured first. Osirion's API is free and needs no key.
const OSI='https://fnapi.osirion.gg/v1';let osiAt=0,rows=null;
async function osi(u){for(let i=0;i<3;i++){const at=osiAt=Math.max(osiAt+800,Date.now());await sleep(at-Date.now());const r=await fetch(OSI+u,{signal:AbortSignal.timeout(30000)}).catch(()=>null);if(r?.ok)return r.json().catch(()=>null);if(r&&r.status<500&&r.status!==429)return null;await sleep(4000)}return null}
const CODE=/^\d{4}-\d{4}-\d{4}$/;
async function discover(){
  const codes=new Map(),skip=/for you|new|updated|collections|homebar|recently|region|live|happening/i;
  for(const p of(await osi('/discovery/surface'))?.discovery?.panels||[])for(const e of p.firstPage?.entries||[])if(CODE.test(e.linkCode)){const r=codes.get(e.linkCode)||[];if(!skip.test(p.displayName)&&!r.includes(p.displayName))r.push(p.displayName);codes.set(e.linkCode,r)}
  if(codes.size)rows=codes;
  const known=[...codes.keys()].filter(c=>!islands.has(c)||islands.get(c).t<Date.now()-20*36e5),out=[];
  for(const c of known){const have=islands.get(c)||await epic('/'+c).catch(()=>null);if(have?.code)out.push(have)}
  console.log('Discover shows',codes.size,'islands');return out;
}
// Picture addresses only. The pictures themselves stay on Epic's own image server.
async function pictures(list){
  const need=list.filter(x=>!x.img||!x.pub||Date.now()-x.imgT>5*DAY);let n=0;
  for(let i=0;i<need.length;i+=25){const part=need.slice(i,i+25),j=await osi('/links/lookup-bulk?linkCodes='+part.map(x=>x.code).join(',')),by=new Map((j?.links||j?.data||[]).map(k=>[k.linkCode,k]));
    for(const x of part){const k=by.get(x.code),u=k?.imageUrl;if(Date.parse(k?.publishedAt))x.pub=Date.parse(k.publishedAt);if(/^https:\/\/[\w.-]+\.epicgames\.com\//.test(u||'')){x.img=u;x.imgT=Date.now();n++}}}
  console.log('Pictures found for',n,'of',need.length);
}
async function fortnite(){
  await newest();await all(await discover());
    for(const k in state.seen)if(today-state.seen[k]>=3)delete state.seen[k];
  // 1. Islands already listed. 2. The most recently updated ones, where most activity is. 3. A slow walk through everything else.
  await all([...islands.values()].filter(x=>Date.now()-x.t>20*36e5).sort((a,b)=>a.t-b.t));
  let c='';for(let p=0;p<(+process.env.WIDE_PAGES||12)&&Date.now()<end;p++){const r=await page(c);await all(r.list.filter(due));c=r.next;if(!c)break}
  if(!state.cursor)state.cursor=c;
  while(Date.now()<end){const r=await page(state.cursor);await all(r.list.filter(due));if(Date.now()<end)state.cursor=r.next;if(!r.next)break}
  const v=[...islands.values()].filter(x=>Date.now()-x.t<3*DAY&&x.d1n!=null);
  // Islands as a whole also have busy and quiet days, so growth is measured against the typical island.
  const move=L.drift(v.filter(x=>x.was).map(x=>[x.players,x.was]));for(const x of v)x.growth=x.was?Math.round((x.players/(x.was*move)-1)*100):null;
  const mids=k=>{const s=v.map(x=>x[k]).filter(n=>n!=null).sort((a,b)=>a-b);return s[s.length>>1]??0},typical=mids('d1');
  const rank=(f)=>{const s=v.map(f).filter(n=>n!=null).sort((a,b)=>a-b);return x=>{const n=f(x);if(n==null)return null;let a=0,b=s.length;while(a<b){const m=a+b>>1;s[m]<n?a=m+1:b=m}let c=a;while(c<s.length&&s[c]===n)c++;return Math.round((a+c)/2/Math.max(1,s.length)*100)}};
  // Few visitors make a next-day rate jumpy, so it is pulled towards the typical island until there are enough.
  const R={d1:rank(x=>x.d1==null?null:(x.d1*x.d1n+typical*300)/(x.d1n+300)),minutes:rank(x=>x.minutes),fav:rank(x=>x.fav),growth:rank(x=>x.growth),rec:rank(x=>x.rec)},WT={d1:.35,minutes:.25,fav:.15,growth:.15,rec:.1};
  for(const x of v){x.ranks=Object.fromEntries(Object.keys(R).map(k=>[k,R[k](x)]));const q=Object.keys(WT).reduce((n,k)=>n+(x.ranks[k]??50)*WT[k],0),w=x.players/(x.players+120);x.quality=Math.round(50+(q-50)*w);x.potential=x.players<=3000&&x.steady>=2&&!L.licensed(x.title)?x.quality:0}
  const top=v.sort((a,b)=>b.players-a.players).slice(0,2500),more=v.slice(2500).sort((a,b)=>b.potential-a.potential).slice(0,1000);
  console.log('Fortnite: measured',looked,'islands, keeping',top.length+more.length,'with',MIN+'+ daily players. Asked to slow down',limited,'times');
  for(const x of v)if(rows){x.on=(rows.get(x.code)||[]).slice(0,4);if(!x.on.length)delete x.on}else x.on=islands.get(x.code)?.on;
  await pictures([...top,...more]);
  return[...top,...more];
}
(async()=>{
  // One side failing must not lose the other side's results.
  const [g,f]=await Promise.allSettled([roblox(),fortnite()]);
  for(const x of[g,f])if(x.status==='rejected')console.error(x.reason.message);
  if(g.status==='rejected'&&f.status==='rejected')process.exit(1);
  const put=(p,d)=>{fs.writeFileSync(p+'.tmp',JSON.stringify(d));fs.renameSync(p+'.tmp',p)};fs.mkdirSync(DIR,{recursive:true});
  put(OUT,{v:RULES,t:Date.now(),games:g.value||old.games,islands:f.value||old.islands});put(STATE,state);
})();
