// Run by GitHub every few hours: look past the Roblox charts for smaller games, and measure Fortnite islands.
// Writes wide.json (what the site shows) and state.json (where to carry on next time).
delete process.env.CROSSDROP_ONLINE;
const fs=require('fs'),path=require('path'),crypto=require('crypto'),L=require('./lib');
const DIR=path.join(__dirname,'data'),OUT=path.join(DIR,'wide.json'),STATE=path.join(DIR,'state.json');
const MINUTES=+process.env.WIDE_MINUTES||22,end=Date.now()+MINUTES*6e4,DAY=864e5,today=Math.floor(Date.now()/DAY);
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}};
const old=read(OUT,{games:[],islands:[]}),state=read(STATE,{term:0,cursor:'',seen:{}});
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
  const before=new Map(old.games.map(g=>[g.id,g]));for(const g of old.games)if(!map.has(g.id)&&!chart.has(g.id)&&Date.now()-g.t>18*36e5)map.set(g.id,{up:g.up,down:g.down,charts:[]});
  const raw=map.size?await L.details(map):[],now=Date.now();
  const fresh=raw.filter(g=>g.playing>=15).map(g=>{const was=before.get(g.id),h=(was?.h||[]).filter(x=>now-x[0]<9*DAY),past=h.find(x=>now-x[0]>20*36e5);
    if(!h.length||now-h[h.length-1][0]>20*36e5)h.push([now,g.playing]);
    return{...L.score(g,past?.[1]),icon:was?.icon||null,h,t:now}});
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
const vals=a=>(a||[]).map(x=>x.value).filter(v=>v!=null),avg=a=>a.length?a.reduce((n,v)=>n+v,0)/a.length:null;
const MIN=30,done=new Set(),islands=new Map(old.islands.map(x=>[x.code,x]));let looked=0;
async function measure(x){
  if(done.has(x.code)||Date.now()>end)return;done.add(x.code);
  let m;try{m=await epic(`/${x.code}/metrics/day?${RANGE}`)}catch{return}
  looked++;const p=vals(m?.uniquePlayers),players=Math.round(avg(p.slice(-3))||0);
  if(players<MIN){islands.delete(x.code);state.seen[x.code]=today;return}
  delete state.seen[x.code];
  const before=p.slice(0,-3),was=avg(before),d1=avg((m.retention||[]).map(r=>r.d1).filter(v=>v!=null)),sum=a=>vals(a).reduce((n,v)=>n+v,0),people=sum(m.uniquePlayers)||1;
  islands.set(x.code,{code:x.code,title:(x.title||'Untitled').slice(0,120),creator:x.creatorCode||x.creator||'',tags:(x.tags||[]).slice(0,6),players,peak:Math.max(0,...vals(m.peakCCU).slice(-3)),minutes:+(avg(vals(m.averageMinutesPerPlayer))||0).toFixed(1),
    d1:d1==null?null:+(d1*100).toFixed(1),fav:+(sum(m.favorites)/people*100).toFixed(1),rec:+(sum(m.recommendations)/people*100).toFixed(1),growth:before.length>=3&&was>=MIN?Math.round((players-was)/was*100):null,
    h:(m.uniquePlayers||[]).filter(v=>v.value!=null).map(v=>[Date.parse(v.timestamp),v.value]),mechanics:L.classifyIsland(x),t:Date.now()});
}
async function all(list){let i=0;await Promise.all(Array.from({length:6},async()=>{while(i<list.length&&Date.now()<end)await measure(list[i++])}))}
const page=async after=>{const j=await epic(`?size=1000${after?'&after='+encodeURIComponent(after):''}`);return{list:j?.data||[],next:j?.links?.next?j.meta?.page?.nextCursor||'':''}};
const due=x=>!done.has(x.code)&&!(today-state.seen[x.code]<3)&&!(islands.get(x.code)?.t>Date.now()-20*36e5);
async function fortnite(){
  for(const k in state.seen)if(today-state.seen[k]>=3)delete state.seen[k];
  // 1. Islands already listed. 2. The most recently updated ones, where most activity is. 3. A slow walk through everything else.
  await all([...islands.values()].filter(x=>Date.now()-x.t>20*36e5).sort((a,b)=>a.t-b.t));
  let c='';for(let p=0;p<(+process.env.WIDE_PAGES||12)&&Date.now()<end;p++){const r=await page(c);await all(r.list.filter(due));c=r.next;if(!c)break}
  if(!state.cursor)state.cursor=c;
  while(Date.now()<end){const r=await page(state.cursor);await all(r.list.filter(due));if(Date.now()<end)state.cursor=r.next;if(!r.next)break}
  const v=[...islands.values()].filter(x=>Date.now()-x.t<6*DAY),rank=(k,f=x=>x[k])=>{const s=v.map(f).filter(n=>n!=null).sort((a,b)=>a-b);return x=>{const n=f(x);if(n==null)return 50;let a=0,b=s.length;while(a<b){const m=a+b>>1;s[m]<n?a=m+1:b=m}return a/Math.max(1,s.length-1)*100}};
  const R={d1:rank('d1'),minutes:rank('minutes'),fav:rank('fav'),growth:rank('growth'),rec:rank('rec')};
  for(const x of v){const q=R.d1(x)*.35+R.minutes(x)*.25+R.fav(x)*.15+R.growth(x)*.15+R.rec(x)*.1,w=x.players/(x.players+120);x.quality=Math.round(50+(q-50)*w);x.potential=x.players<=3000&&!L.licensed(x.title)?x.quality:0}
  const top=v.sort((a,b)=>b.players-a.players).slice(0,2500),more=v.slice(2500).sort((a,b)=>b.potential-a.potential).slice(0,1000);
  console.log('Fortnite: measured',looked,'islands, keeping',top.length+more.length,'with',MIN+'+ daily players. Asked to slow down',limited,'times');
  return[...top,...more];
}
(async()=>{
  // One side failing must not lose the other side's results.
  const [g,f]=await Promise.allSettled([roblox(),fortnite()]);
  for(const x of[g,f])if(x.status==='rejected')console.error(x.reason.message);
  if(g.status==='rejected'&&f.status==='rejected')process.exit(1);
  const put=(p,d)=>{fs.writeFileSync(p+'.tmp',JSON.stringify(d));fs.renameSync(p+'.tmp',p)};fs.mkdirSync(DIR,{recursive:true});
  put(OUT,{t:Date.now(),games:g.value||old.games,islands:f.value||old.islands});put(STATE,state);
})();
