const fs=require('fs'),path=require('path'),crypto=require('crypto');
const M=require('./mechanics'),H=require('./hooks'),X=require('./match');
const DIR=path.join(__dirname,'data'),LATEST=path.join(DIR,'latest.json'),HIST=path.join(DIR,'history.jsonl');
// Online, a scheduled GitHub job records history (record.js) and this server only reads it.
const ONLINE=!!(process.env.RENDER||process.env.CROSSDROP_ONLINE),GAP=(+process.env.CROSSDROP_GAP||29)*60e3;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(url,tries=5,cap=60000){
  for(let i=0;;i++){
    const r=await fetch(url,{signal:AbortSignal.timeout(20000)});
    if(r.ok)return r.json();
    if(i+1>=tries||(r.status!==429&&r.status<500))throw new Error(`Roblox returned ${r.status}`);
    const wait=Number(r.headers.get('retry-after'));
    await sleep(Math.min(cap,wait>0?wait*1000:8000*(i+1)));
  }
}
const clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,n));
// Epic's creators pick these tags themselves, so they support the title instead of deciding alone.
const TAG={tycoon:'tycoon',simulator:'incremental','1v1':'shooter','2v2':'shooter','3v3':'shooter','4v4':'shooter',zonewars:'shooter',boxfight:'shooter','gun game':'shooter','free for all':'shooter','team deathmatch':'shooter',sniper:'shooter','battle royale':'shooter',arena:'shooter',shooter:'shooter',parkour:'obby',deathrun:'obby',escape:'survival',puzzle:'puzzle',horror:'horror','survival horror':'horror',survival:'survival',pve:'brawl','boss battle':'brawl',race:'racing','driver simulator':'racing','role playing':'roleplay','party game':'party',minigame:'party','prop hunt':'hide','hide and seek':'hide',collection:'collect',sports:'sports','tower defense':'tower',rpg:'rpg',farming:'farm',fishing:'farm',trivia:'puzzle'};
const LOOSE=new Set(['simulator','collection','minigame','party game','escape','arena','race']);
function classifyIsland(x){const t=x.title||'',s={};for(const m of M){const n=(m.fn?.test(t)?4:0)+(CORE[m.id]?.test(t)?4:0)+(m.re.test(t)?3:0);if(n)s[m.id]=n}
  // Tags are capped, so three loose tags never outvote a clear title.
  const g={};(x.tags||[]).forEach((k,i)=>{const id=TAG[k];if(id)g[id]=Math.min(2.5,(g[id]||0)+(LOOSE.has(k)?.9:2)-i*.1)});for(const id in g)s[id]=(s[id]||0)+g[id];return Object.entries(s).sort((a,b)=>b[1]-a[1]).slice(0,3).map(e=>e[0])}
const IP=/anime|naruto|one piece|dragon ball|pok[eé]mon|marvel|\bdc\b|star wars|jujutsu|demon slayer|sonic|mario|minecraft|spongebob|squid game|bleach|disney|harry potter|lego\b/i;
// Titles that name the core loop outright beat the subgenre; other title words only support it.
const CORE={steal:/^\W*steal\b|\bsneaky thief\b/i,tower:/\bdefen[sc]e\b/i,hide:/murder|hide (and|&|n) seek/i,farm:/\bfish(ing)?\b|\bfisch\b|\bgarden\b|\bfarm/i,incremental:/incremental|\+1 /i,horror:/\bhorror\b|\bdoors\b/i,party:/squid game|natural disaster|\bpillars\b|\bink game\b|musical chairs|mini ?games?/i,sandbox:/^\W*(hyper realistic |half )?ragdoll\W*$|fling things/i,tycoon:/\btycoon\b/i};
// Makers often put the kind of game in brackets, like [HORROR]. Update notes in brackets are ignored.
const MARK={horror:[/horror/i,7],obby:[/\bobby\b|parkour/i,5],roleplay:[/\brp\b|role ?play/i,5],tower:[/tower defen[sc]e|\btd\b/i,5],shooter:[/\bfps\b|\bpvp\b/i,3],survival:[/zombie|survival/i,2.5]};
function classify(g){
  const marks=(g.name.match(/\[[^\]]*\]|\([^)]*\)/g)||[]).join(' ');
  const name=g.name.replace(/\[[^\]]*\]|\([^)]*\)/g,' ').trim(),sub=M.SUB[g.subgenre],gen=M.GENRE[g.genre];
  const r=M.map(m=>({m,s:(CORE[m.id]?.test(name)?7:0)+(MARK[m.id]?.[0].test(marks)?MARK[m.id][1]:0)+(sub===m.id?5:0)+(!sub&&gen===m.id?3.5:0)+(m.re.test(name)?2.5:0)+(m.re.test(g.description||'')?.6:0)})).filter(x=>x.s).sort((a,b)=>b.s-a.s||b.m.fit-a.m.fit);
  // Fighting computer enemies with friends is a different game from fighting each other.
  const d=g.description||'';if(r[0]?.m.id==='shooter'&&/\bboss(es)?\b|\benem(y|ies)\b|\bzombies?\b|\bwaves?\b/i.test(d)&&/friends|co-?op|\bteam|\bsquad|up to \d+ players/i.test(d)&&!/\bpvp\b|\b\d+v\d+\b|\bduels?\b|other players|\branked\b|deathmatch|versus|\bvs\b|battle royale|bed ?wars|bed brawl|guild wars|last (one|man|team|player)s? standing|enemy (team|player|base|bed)|opponents?/i.test(name+' '+d)&&g.subgenre!=='Deathmatch Shooter')r.unshift({m:M.find(m=>m.id==='brawl'),s:5});
  // Description-only matches count only when nothing better exists.
  return r.filter((x,i)=>i===0||x.s>=2.5).slice(0,3).map(x=>({...x.m,sure:x.s>=3}));
}
// Fortnite skews older than Roblox: reward skill, conflict, tension and real progression; mark down passive or little-kid loops.
function hooks(g,main){
  const name=g.name.replace(/\[[^\]]*\]/g,' '),d=g.description||'';
  const r=H.map(h=>({id:h.id,s:((name.match(h.re)||[]).length?3:0)+Math.min(3,(d.match(h.re)||[]).length)+(H.byMechanic[main]===h.id?1.5:0)})).filter(x=>x.s>=1).sort((a,b)=>b.s-a.s);
  return (r.length?r:[{id:H.byMechanic[main]||'nights'}]).slice(0,3).map(x=>x.id);
}
const OLDER=[[/\bpvp\b|\bduels?\b|ranked|competitive|battlegrounds?|\bfps\b|shooter/i,20],[/co-?op|\bsquad|\bteam(s|mates?)?\b|with friends/i,10],[/surviv|horror|scary|\bheist\b|\braid|murder|traitor/i,16],[/\bskill|parry|combo|tactic|strateg|\bboss(es)?\b/i,12],[/\bquests?\b|\bcraft|\bclass(es)?\b|unlock/i,6]];
const YOUNGER=[[/\bclicker\b|\bidle\b|\bafk\b|\+1 /i,22],[/simulator|incremental|\brebirth/i,12],[/\bpets?\b|\bhatch|\badopt|\bbaby\b|\bcute\b/i,16],[/brainrot|\bpoop|\bfart|\btoilet|\bnoob\b/i,16],[/dress|princess|\bfamily\b/i,12]];
function audience(g){
  const head=g.name+' '+g.genre+' '+g.subgenre;
  const sum=l=>l.reduce((n,[re,w])=>n+(re.test(head)?w:re.test(g.description)?w*.5:0),0);
  return Math.round(clamp(50+sum(OLDER)-sum(YOUNGER)));
}
// The half of the score that changes with live numbers. Fit comes from what the game is, so it stays put.
function tally(g,fit,aud,past){
  const demand=clamp((Math.log10(Math.max(g.playing,1))-2)/4*100);
  const votes=g.up+g.down, approval=votes?g.up/votes*100:null;
  const ageDays=g.created?Math.max(1,(Date.now()-Date.parse(g.created))/864e5):null;
  const growth=past&&past>=50?(g.playing-past)/past*100:null;
  let momentum=30+(g.charts.includes('up-and-coming')?30:0)+(g.charts.includes('top-trending')?25:0)+(ageDays&&ageDays<60?15:0);
  if(growth!==null)momentum=clamp(momentum*.5+clamp(50+growth)*.5);
  const ip=g.ip;
  // Popularity can lift a game only a little above its Fortnite fit.
  const total=clamp(Math.min(fit+10,fit*.65+demand*.13+clamp(momentum)*.12+clamp(((approval??70)-50)*2)*.1)-(ip?10:0));
  return{approval:approval===null?null:Math.round(approval),ageDays:ageDays&&Math.round(ageDays),growth:growth===null?null:Math.round(growth),score:Math.round(total),parts:{fit,audience:aud,demand:Math.round(demand),momentum:Math.round(clamp(momentum)),approval:approval===null?null:Math.round(approval)}};
}
function score(g,past){
  const ms=classify(g);
  const mech=ms.length?ms[0].fit*.8+(ms[1]||ms[0]).fit*.2:50,aud=audience(g);
  const paidRandom=/gacha|\bcrates?\b|loot ?box|\brng\b|\bspins?\b/i.test(g.name+' '+g.description);
  // A mechanic guessed only from the description is pulled halfway to neutral.
  const sure=!!ms[0]?.sure,fit=Math.round(clamp((sure?mech:(mech+50)/2)*.65+aud*.35-(paidRandom?6:0)));
  const ip=IP.test(g.name+' '+g.description);
  return {id:g.id,placeId:g.placeId,name:g.name,creator:g.creator,earnRank:g.earnRank,genre:g.genre,subgenre:g.subgenre,playing:g.playing,visits:g.visits,created:g.created,updated:g.updated,charts:g.charts,ip,
    mechanics:ms.map(m=>m.id),unclassified:!ms.length,hooks:hooks(g,ms[0]?.id),needsTwist:fit<50,paidRandom,sure,up:g.up,down:g.down,...tally({...g,ip},fit,aud,past),
    url:`https://www.roblox.com/games/${g.placeId}`};
}
async function details(seeds,tries,cap){
  const out=[],ids=[...seeds.keys()];
  for(let i=0;i<ids.length;i+=50){
    const j=await get(`https://games.roblox.com/v1/games?universeIds=${ids.slice(i,i+50).join(',')}`,tries,cap);
    for(const d of j.data||[]){const s=seeds.get(d.id);if(!s)continue;
      out.push({id:d.id,placeId:d.rootPlaceId,name:d.name,description:d.description||'',creator:d.creator?.name||'',genre:d.genre_l1||'',subgenre:d.genre_l2||'',playing:d.playing||0,visits:d.visits||0,created:d.created,updated:d.updated,up:s.up,down:s.down,charts:s.charts,earnRank:s.earnRank});}
    if(i+50<ids.length)await sleep(2500);
  }
  return out;
}
async function icons(all){
  const known=new Map((latest()?.games||[]).filter(g=>g.icon).map(g=>[g.id,g.icon]));for(const g of all)g.icon=known.get(g.id)||null;
  const games=all.filter(g=>!g.icon);
  for(let i=0;i<games.length;i+=100){
    try{const j=await get('https://thumbnails.roblox.com/v1/games/icons?universeIds='+games.slice(i,i+100).map(g=>g.id).join(',')+'&size=150x150&format=Png',3);
      const m=new Map((j.data||[]).map(x=>[x.targetId,x.imageUrl]));for(const g of games.slice(i,i+100))g.icon=m.get(g.id)||null;
    }catch(e){console.error('Icons skipped:',e.message)}
    if(i+100<games.length)await sleep(400);
  }
  return all;
}
const add=(map,g,chart,place)=>{const s=map.get(g.universeId)||{up:g.totalUpVotes||0,down:g.totalDownVotes||0,playing:g.playerCount,charts:[]};if(chart&&!s.charts.includes(chart))s.charts.push(chart);if(place)s.earnRank=place;map.set(g.universeId,s)};
// Snapshot nearest to 7 days old, but at least 20h old so daily cycles don't masquerade as growth.
let hist={m:0,r:[]};
function history(){
  if(!fs.existsSync(HIST))return[];const st=fs.statSync(HIST).mtimeMs;if(st===hist.m)return hist.r;
  const r=[];for(const l of fs.readFileSync(HIST,'utf8').split('\n')){if(l)try{r.push(JSON.parse(l))}catch{}}hist={m:st,r};return r;
}
const thin=a=>{const k=Math.ceil(a.length/200);return a.filter((_,i)=>i%k===0||i===a.length-1)};
// Regroup every saved reading with today's labels, so changing the classifier never looks like a trend.
const regroup=(r,games)=>shares(games.filter(g=>r.p[g.id]!=null).map(g=>({mechanics:g.mechanics,playing:r.p[g.id]})));
// Keep every reading for a week, four a day for three months, then one a day for good.
function compact(rows){const now=Date.now(),seen=new Set();return rows.filter(r=>{const age=now-r.t;if(age<7*864e5)return true;const k=age<90*864e5?'q'+Math.floor(r.t/216e5):'d'+Math.floor(r.t/864e5);if(seen.has(k))return false;seen.add(k);return true})}
// Older readings are an optional extra for personal use. The online copy ships without that file.
let olderReadings=async()=>({points:[],url:null});if(fs.existsSync(path.join(__dirname,'surge.js')))olderReadings=require('./surge');
async function fullHistory(id){
  let own=history().filter(r=>r.p[id]!=null).map(r=>({t:r.t,v:r.p[id]}));if(!own.length)own=(wide().games.find(g=>g.id==id)?.h||[]).map(([t,v])=>({t,v}));const old=await olderReadings(id),first=own[0]?.t??Infinity;
  const before=old.points.filter(p=>p.t<first);
  return{points:thin([...before,...own]),credit:before.length?old.url:null};
}
const shareHistory=()=>{const games=latest()?.games||[];return thin(history()).map(r=>({t:r.t,m:regroup(r,games)}))};
const gameHistory=id=>thin(history().filter(r=>r.p[id]!=null)).map(r=>({t:r.t,v:r.p[id]}));
const liveCache=new Map();
async function live(id){
  const c=liveCache.get(id);if(c&&Date.now()-c.t<30000)return c;
  const [a,b]=await Promise.all([get(`https://games.roblox.com/v1/games?universeIds=${id}`,1),get(`https://games.roblox.com/v1/games/votes?universeIds=${id}`,1)]);
  const d=a.data?.[0],v=b.data?.[0];if(!d)throw new Error('Game not found');
  const o={t:Date.now(),playing:d.playing,visits:d.visits,favorites:d.favoritedCount,up:v?.upVotes??null,down:v?.downVotes??null};
  if(liveCache.size>500)liveCache.clear();liveCache.set(id,o);return o;
}
// Players rise and fall every day, so only compare with a reading from about the same time of day, ideally a week ago.
const DAYMS=864e5,offHour=age=>{const h=(age%DAYMS)/36e5;return Math.min(h,24-h)};
function nearest(rows,time,now=Date.now()){let best=null,cost=1e9;for(const r of rows){const age=now-time(r);if(age<20*36e5||offHour(age)>2)continue;const c=Math.abs(age/DAYMS-7)+offHour(age)*.3;if(c<cost){cost=c;best=r}}return best}
const baseline=()=>nearest(history(),r=>r.t);
// How much the typical game moved, so a busy evening or a school holiday doesn't look like growth.
function drift(pairs){const r=pairs.filter(([n,p])=>p>=100&&n>0).map(([n,p])=>n/p).sort((x,y)=>x-y);return r.length>=20?clamp(r[r.length>>1],.4,2.5):1}
// Copy the newest recorded files from the project's "data" branch. A bad download never replaces good data.
// GitHub's readings are fuller, so they win. The site's own fill the times GitHub missed.
const merge=(theirs,mine)=>{const at=new Set(theirs.map(r=>r.t));return[...theirs,...mine.filter(r=>!at.has(r.t)&&!theirs.some(x=>Math.abs(x.t-r.t)<10*60e3))].sort((a,b)=>a.t-b.t)};
async function sync(slug){
  if(!/^[\w.-]+\/[\w.-]+$/.test(slug||''))return false;
  const pull=async(f,left=2)=>{const r=await fetch(`https://raw.githubusercontent.com/${slug}/data/${f}`,{signal:AbortSignal.timeout(30000)});if(r.status===404)return null;if(r.status>=500&&left){await sleep(3000);return pull(f,left-1)}if(!r.ok)throw new Error('GitHub returned '+r.status);return r.text()};
  const [h,n]=await Promise.all([pull('history.jsonl'),pull('latest.json')]);fs.mkdirSync(DIR,{recursive:true});
  const put=(f,s)=>{fs.writeFileSync(f+'.tmp',s);fs.renameSync(f+'.tmp',f)};
  if(h){const rows=h.trim().split('\n').map(x=>JSON.parse(x)),mine=history(),all=merge(rows,mine);if(rows.length&&(all.length!==mine.length||all.some((r,i)=>r.t!==mine[i].t)))put(HIST,all.map(r=>JSON.stringify(r)+'\n').join(''))}
  if(n){const d=JSON.parse(n);const at=x=>x?.full||x?.t||0;if(d.games?.length&&at(d)>at(latest()))put(LATEST,n)}
  return !!(h||n);
}
// Smaller Roblox games and Fortnite islands, gathered by a second GitHub job (wide.js) on the "wide" branch.
const WIDE=path.join(DIR,'wide.json'),HOME='trlalDior/crossdrop';let wideC={m:0,d:null},tag=null;
function wide(){try{const m=fs.statSync(WIDE).mtimeMs;if(m!==wideC.m)wideC={m,d:JSON.parse(fs.readFileSync(WIDE,'utf8'))}}catch{}return wideC.d||{t:0,games:[],islands:[]}}
async function syncWide(slug){
  if(!/^[\w.-]+\/[\w.-]+$/.test(slug||''))slug=HOME;
  const r=await fetch(`https://raw.githubusercontent.com/${slug}/wide/wide.json`,{headers:tag?{'if-none-match':tag}:{},signal:AbortSignal.timeout(60000)});if(!r.ok)return false;
  const s=await r.text(),d=JSON.parse(s);tag=r.headers.get('etag');if(!Array.isArray(d.games)||!Array.isArray(d.islands)||d.t<=wide().t)return false;
  fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(WIDE+'.tmp',s);fs.renameSync(WIDE+'.tmp',WIDE);return true;
}
// Chart games win over their older copies from the wide search.
function more(){const key=stamp()+wide().t;if(moreC.k===key)return moreC.v;const w=wide(),on=new Set((latest()?.games||[]).map(g=>g.id)),money=pricer(),trim=x=>{const{h,d1n,quality,imgT,was,vm,...y}=x,e=x.code?Earn.fortnite(x,h):money(x);return{...y,earn:brief(e)}};moreC={k:key,v:{t:w.t,games:w.games.filter(g=>!on.has(g.id)).map(trim),islands:w.islands.map(trim)}};return moreC.v}
let moreC={k:'',v:null};
// ---------- Earnings ----------
const Earn=require('./earn');let OLD={};try{OLD=JSON.parse(fs.readFileSync(path.join(__dirname,'visits.json'),'utf8'))}catch{}
// Exact visit totals, one a week, so earlier earnings rest on real numbers.
function visitMarks(vm=[],visits,t=Date.now()){return visits&&(!vm.length||t-vm[vm.length-1][0]>=7*864e5)?[...vm,[t,visits]]:vm}
// Read the files once, then price every game from them.
function pricer(){const l=latest()||{games:[]},H=history(),last=Math.max(60,...l.games.map(g=>g.earnRank||0));
  return g=>{let rows=[];for(const r of H){const v=r.p[g.id];if(v!=null)rows.push([r.t,v])}if(!rows.length)rows=(g.h||[]).map(([t,v])=>[t,v]);
    return Earn.roblox(g,rows,[...(OLD[g.id]||[]),...(g.vm||[])],last,g.h?g.t:l.full||l.t)}}
const brief=e=>{if(!e)return null;const o={};for(const k of['d','w','m','q','y','a','since'])if(e[k]!=null)o[k]=Math.round(e[k]);for(const k of['lo','hi','aLo','aHi'])if(e[k]!=null)o[k]=+e[k].toFixed(2);if(e.rank)o.rank=e.rank;if(e.days)o.days=e.days;return o};
let chartC={k:'',v:null};const chartGames=()=>{const k=stamp();if(chartC.k!==k)chartC={k,v:chartNow()};return chartC.v};
const chartNow=()=>{const money=pricer();return(latest()?.games||[]).map(g=>{const{vm,...x}=g;return{...x,earn:brief(money(g))}})};
function earnings(id){
  const isl=typeof id==='string'&&id.includes('-'),x=isl?wide().islands.find(i=>i.code===id):(latest()?.games||[]).find(g=>g.id==id)||wide().games.find(g=>g.id==id);if(!x)return null;
  const e=isl?Earn.fortnite(x,x.h):pricer()(x);if(!e)return{none:true};
  // Keep every point of the last day or so, and thin out the rest.
  const s=e.s,now=Date.now(),day=s.filter(p=>now-p[0]<=26*36e5),old=s.filter(p=>now-p[0]>26*36e5),step=Math.ceil(old.length/300),pts=[...old.filter((_,i)=>i%step===0||i===old.length-1),...day];
  return{...brief(e),from:e.from,born:isl?x.pub||null:Date.parse(x.created)||null,marks:e.marks,visits:e.visits,points:pts.map(([t,v])=>[t,Math.round(v)])};
}
const island=code=>wide().islands.find(i=>i.code===code)||null;
let running=null;
// Online, Roblox slows shared servers down. The chart pages already carry live players and likes, so four requests
// refresh every game we know. Only brand new games are looked up, and GitHub's full reading fills in the rest.
async function quick(map,known){
  const have=new Map([...wide().games,...known.games].map(g=>[g.id,g])),fresh=new Map([...map].filter(([id])=>!have.has(id)));
  let extra=[];if(fresh.size)try{extra=await icons((await details(new Map([...fresh].slice(0,50)),1)).map(g=>score(g)))}catch(e){console.error('New games wait for the next full reading:',e.message)}
  for(const g of extra)have.set(g.id,g);
  const now=[];for(const [id,s] of map){const g=have.get(id);if(!g)continue;const{h,t,potential,...o}=g;now.push({...o,playing:s.playing??g.playing,up:s.up,down:s.down,charts:s.charts,earnRank:s.earnRank})}
  const base=baseline(),move=base?drift(now.map(g=>[g.playing,base.p[g.id]])):1;
  const games=now.map(g=>({...g,...tally(g,g.parts.fit,g.parts.audience,base?.p[g.id]*move)})).sort((a,b)=>b.score-a.score);
  const data={t:Date.now(),full:known.full||known.t,baseline:base?.t||null,drift:+move.toFixed(3),games};
  // A backup reading every half hour, in case GitHub's timer is late. A restart clears it.
  const past=history(),last=past[past.length-1];
  if(!last||data.t-last.t>=GAP){const rows=compact([...past,{t:data.t,p:Object.fromEntries(games.map(g=>[g.id,g.playing]))}]);fs.writeFileSync(HIST+'.tmp',rows.map(r=>JSON.stringify(r)+'\n').join(''));fs.renameSync(HIST+'.tmp',HIST)}
  fs.writeFileSync(LATEST+'.tmp',JSON.stringify(data));fs.renameSync(LATEST+'.tmp',LATEST);return data;
}
function refresh(){return running||=(async()=>{
  const map=new Map(),sid=crypto.randomUUID();let token='';
  for(let p=0;p<4;p++){
    const j=await get(`https://apis.roblox.com/explore-api/v1/get-sorts?sessionId=${sid}&device=computer&country=all${token?`&sortsPageToken=${encodeURIComponent(token)}`:''}`);
    for(const s of j.sorts||[]){let n=0;for(const g of s.games||[])if(!g.isSponsored){n++;add(map,g,s.sortId,s.sortId==='top-earning'?n:0)}}
    token=j.nextSortsPageToken;if(!token)break;await sleep(300);
  }
  if(!map.size)throw new Error('Roblox returned no games');
  const known=ONLINE&&latest();if(known?.games?.length)return quick(map,known);
  const base=baseline(),raw=await details(map);
  if(!raw.length)throw new Error('Roblox returned no games');
  const move=base?drift(raw.map(g=>[g.playing,base.p[g.id]])):1,games=raw.map(g=>score(g,base?.p[g.id]*move)).sort((a,b)=>b.score-a.score);
  await icons(games);
  const were=new Map((latest()?.games||[]).map(g=>[g.id,g]));for(const g of games)g.vm=visitMarks(were.get(g.id)?.vm,g.visits);
  const data={t:Date.now(),full:Date.now(),baseline:base?.t||null,drift:+move.toFixed(3),games};
  fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(LATEST+'.tmp',JSON.stringify(data));fs.renameSync(LATEST+'.tmp',LATEST);
  const h=history(),last=h[h.length-1];
  if(!ONLINE&&(!last||Date.now()-last.t>=GAP)){
    const small=compact(h);if(small.length<h.length-40){fs.writeFileSync(HIST+'.tmp',small.map(r=>JSON.stringify(r)+'\n').join(''));fs.renameSync(HIST+'.tmp',HIST)}
    const counts=Object.fromEntries(games.map(g=>[g.id,g.playing]));
    // Games that drop off the charts keep being recorded, so their graphs don't stop.
    const gone=Object.entries(last?.p||{}).filter(([id])=>!(id in counts)).sort((a,b)=>b[1]-a[1]).slice(0,400);
    if(gone.length)try{for(const g of await details(new Map(gone.map(([id])=>[+id,{up:0,down:0,charts:[]}]))))counts[g.id]=g.playing}catch(e){console.error('Off-chart games skipped:',e.message)}
    fs.appendFileSync(HIST,JSON.stringify({t:data.t,p:counts})+'\n');
  }
  return data;
})().finally(()=>running=null)}
const latest=()=>{try{return JSON.parse(fs.readFileSync(LATEST,'utf8'))}catch{return null}};
// Roblox limits shared servers often, so a busy moment gives simpler results with a note, never invented numbers.
function tracked(){const c=latest()?.games||[],on=new Set(c.map(g=>g.id));return[...c,...wide().games.filter(g=>!on.has(g.id)).map(({h,vm,...g})=>g)]}
// Closest games among those Crossdrop already tracks: title words first, then the same kind of game.
function own(q){
  const w=X.words(q),kind=classify({name:q,description:'',genre:'',subgenre:''})[0]?.id,all=tracked(),rows=all.map(g=>({g,v:X.words(g.name)})),rare={};
  // Rare words say more about an idea than common ones: "heist" counts for more than "car".
  for(const k of w)rare[k]=Math.log(all.length/(1+rows.filter(r=>r.v.has(k)).length));
  const hits=rows.map(({g,v})=>{let n=0;for(const k of w)if(v.has(k))n+=rare[k];return{g,n:n&&n+(kind&&g.mechanics[0]===kind?2:kind&&g.mechanics.includes(kind)?1:0)}}).filter(x=>x.n).sort((a,b)=>b.n-a.n||b.g.playing-a.g.playing).slice(0,40).map(x=>x.g);
  if(hits.length<8&&kind)for(const g of all.filter(g=>g.mechanics[0]===kind&&!hits.includes(g)).sort((a,b)=>b.playing-a.playing).slice(0,8-hits.length))hits.push(g);
  return{games:hits,total:all.length};
}
async function find(q){
  const [tries,cap]=ONLINE?[2,2500]:[5,60000],base=baseline(),chart=new Map((latest()?.games||[]).map(g=>[g.id,g])),fresh=Date.now()-(latest()?.t||0)<20*60e3;
  let j;try{j=await get(`https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(q)}&pageType=all&sessionId=${crypto.randomUUID()}`,tries,cap)}catch(e){
    const o=own(q);if(!ONLINE||!o.games.length)throw e;
    return{games:o.games,note:`Roblox search is busy, so this uses the ${o.total.toLocaleString('en')} games Crossdrop tracks. Try again in a minute for all of Roblox.`}}
  const map=new Map(),found=new Map(),done=[];for(const r of j.searchResults||[])if(r.contentGroupType==='Game')for(const g of r.contents||[])if(!g.isSponsored){add(map,g);found.set(g.universeId,g)}
  // Chart games were just looked up in full, so only their player count needs updating.
  if(fresh)for(const id of [...map.keys()]){const g=chart.get(id),n=found.get(id).playerCount;if(g&&Number.isFinite(n)){done.push({...g,playing:n});map.delete(id)}}
  let raw=[],note=null;
  try{if(map.size)raw=await details(map,tries,cap)}catch(e){
    if(!ONLINE)throw e;note='Roblox is busy, so some games show fewer details and their fit is a rougher guess. Try again in a minute.';
    raw=[...map].map(([id,s])=>{const g=found.get(id);return{id,placeId:g.rootPlaceId,name:g.name||'Unnamed game',description:g.description||'',creator:g.creatorName||'',genre:'',subgenre:'',playing:g.playerCount||0,visits:null,created:null,updated:null,up:s.up,down:s.down,charts:[]}})}
  const games=[...done,...await icons(raw.map(g=>score(g,base?.p[g.id]*(latest()?.drift||1))))].sort((a,b)=>b.score-a.score);
  return{games,note};
}
const search=async q=>(await find(q)).games;
function shares(games){const all=games.reduce((n,g)=>n+g.playing,0)||1,o={};for(const g of games){const k=g.mechanics[0];if(k)o[k]=(o[k]||0)+g.playing/all*100}return o}
function mechanics(games){const now=shares(games),base=baseline(),then=base&&regroup(base,games),same=base&&shares(games.filter(g=>base.p[g.id]!=null));return M.map(({re,fn,...m})=>{const gs=games.filter(g=>g.mechanics[0]===m.id),was=then?.[m.id],share=now[m.id]||0;
  return{...m,games:gs.length,players:gs.reduce((n,g)=>n+g.playing,0),share:+share.toFixed(1),topShare:gs.length?Math.round(Math.max(...gs.map(g=>g.playing))/(gs.reduce((n,g)=>n+g.playing,0)||1)*100):null,shareGrowth:was>0?Math.round(((same[m.id]||0)-was)/was*100):null,since:base?.t||null,newGames:gs.filter(g=>g.ageDays&&g.ageDays<=21).length,audience:gs.length?Math.round(gs.reduce((n,g)=>n+g.parts.audience,0)/gs.length):null,top:gs.slice().sort((a,b)=>b.playing-a.playing).slice(0,3).map(g=>g.name)}}).sort((a,b)=>b.players-a.players)}
async function idea(q){
  const text={name:q,description:'',genre:'',subgenre:''},{games,note}=await find(q);
  const total=games.reduce((n,g)=>n+g.playing,0),big=games.filter(g=>g.playing>=5000).length,topShare=total?Math.round(Math.max(...games.map(g=>g.playing))/total*100):0;
  const verdict=total<2000?'Unproven':big>=8?'Crowded':topShare>=65&&big?'One game leads':'Room to stand out';
  return{query:q,note,verdict,total,big,topShare,audience:audience(text),mechanics:classify(text).map(m=>m.id),hooks:hooks(text,classify(text)[0]?.id),games:games.sort((a,b)=>b.playing-a.playing)};
}
// Google's public trending-search feed. Shown beside the scores, never mixed into them.
let buzzCache=null;
const un=s=>s.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&apos;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').trim();
async function buzz(){
  if(buzzCache&&Date.now()-buzzCache.t<36e5)return buzzCache;
  const all=new Map();let ok=0;
  for(const geo of ['US','GB','CA','AU']){
    try{const r=await fetch('https://trends.google.com/trending/rss?geo='+geo,{signal:AbortSignal.timeout(12000)});if(!r.ok)continue;ok++;
      for(const it of (await r.text()).split('<item>').slice(1)){const f=t=>un(it.match(new RegExp('<'+t+'>([\\s\\S]*?)</'+t+'>'))?.[1]||''),q=f('title'),n=parseInt(f('ht:approx_traffic').replace(/,/g,''))||0,k=q.toLowerCase(),c=all.get(k)||{q,n:0,geo:[],news:f('ht:news_item_title')};c.n=Math.max(c.n,n);c.geo.push(geo);all.set(k,c)}
    }catch(e){console.error('Search trends skipped:',e.message)}
    await sleep(400);
  }
  if(!ok)return buzzCache||{t:0,items:[]};
  const games=(latest()?.games||[]).map(g=>({id:g.id,name:g.name,k:g.name.replace(/\[[^\]]*\]|\([^)]*\)/g,' ').replace(/[^\p{L}\p{N}' ]/gu,' ').replace(/\s+/g,' ').trim().toLowerCase()})).filter(g=>g.k.length>=5);
  const items=[...all.values()].map(x=>{const text=' '+(x.q+' '+x.news).toLowerCase()+' ',hit=games.find(g=>text.includes(' '+g.k+' ')&&(g.k.includes(' ')||/roblox|game/.test(text)));return{...x,game:hit?{id:hit.id,name:hit.name}:null,gaming:!!hit||/roblox|fortnite|video ?game|gaming|xbox|playstation|nintendo|steam deck|minecraft|gta\b/.test(text)}}).sort((a,b)=>b.gaming-a.gaming||b.geo.length-a.geo.length||b.n-a.n);
  return buzzCache={t:Date.now(),items:items.slice(0,40)};
}
const measured=()=>M.measured&&{measured:M.measured.measured,islands:M.measured.islands,listed:M.measured.listed,reliability:M.measured.reliability};
const hookInfo=()=>Object.fromEntries(H.map(({id,fun,change,ideas})=>[id,{fun,change,ideas}]));
const stamp=()=>(latest()?.t||0)+'-'+(history().slice(-1)[0]?.t||0);
module.exports={earnings,chartGames,visitMarks,merge,nearest,drift,add,details,icons,classifyIsland,licensed:s=>IP.test(s),wide,syncWide,more,island,ONLINE,sync,stamp,hookInfo,hooks,measured,buzz,fullHistory,live,shareHistory,gameHistory,idea,refresh,latest,search,find,mechanics,classify,score};
