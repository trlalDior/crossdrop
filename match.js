// Shared by the server and the page: matching Roblox games with Fortnite islands, and the build prompt.
(function(root){
const STOP=new Set('the and for with your you game games new update fortnite roblox map island simulator tycoon beta alpha event play free solo duo best pro mode players player open world official'.split(' '));
const words=s=>new Set(String(s||'').toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)/g,' ').split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>2&&!STOP.has(w)&&!/^\d+$/.test(w)).map(w=>w.replace(/s$/,'')));
const title=x=>x.name||x.title||'',size=x=>x.playing??x.players??0;
// Closest things on the other platform: same way of playing first, then shared title words, then size.
function closest(x,list,n=6){const w=words(title(x)),a=x.mechanics||[];
 return list.map(y=>{const b=y.mechanics||[],v=words(title(y));let s=0,same=0;if(a[0]&&a[0]===b[0])s+=40;else if(a.some(k=>b.includes(k)))s+=18;for(const k of w)if(v.has(k))same++;s+=Math.min(3,same)*22;return{y,s:s&&s+Math.log10(size(y)+1)*5}}).filter(o=>o.s>=30).sort((p,q)=>q.s-p.s).slice(0,n).map(o=>o.y)}
// How players split across kinds of game on each platform. Both sides count people playing at the same moment:
// Roblox reports that directly, and for an island it is daily players x minutes each / minutes in a day.
const atOnce=i=>i.players*i.minutes/1440;
function gaps(mechs,games,islands){const tally=(l,f)=>{const o={};let t=0;for(const x of l){const k=x.mechanics&&x.mechanics[0];if(!k)continue;const n=f(x);(o[k]||=[]).push(n);t+=n}for(const k in o)o[k].sort((a,b)=>b-a);return{o,t:t||1}},r=tally(games,g=>g.playing),f=tally(islands,atOnce),sum=a=>a.reduce((n,v)=>n+v,0);
 // Without each kind's two biggest titles, so one giant can't make a whole kind look popular.
 const rest=t=>{const o={};let all=0;for(const k in t.o)all+=o[k]=sum(t.o[k].slice(2));return k=>(o[k]||0)/(all||1)*100},rr=rest(r),fr=rest(f);
 return mechs.map(m=>{const a=r.o[m.id]||[],b=f.o[m.id]||[],roblox=sum(a)/r.t*100,fortnite=sum(b)/f.t*100,big=(x,y)=>x-y>=1&&x>=y*1.8;
  const verdict=big(roblox,fortnite)?(big(rr(m.id),fr(m.id))&&sum(a.slice(0,2))/(sum(a)||1)<.75?(m.fit>=55?'room':'weak'):'giants'):big(fortnite,roblox)?'busy':'similar';
  return{id:m.id,label:m.label,fit:m.fit,roblox:+roblox.toFixed(1),fortnite:+fortnite.toFixed(1),robloxTop2:a.length?Math.round(sum(a.slice(0,2))/(sum(a)||1)*100):null,games:a.length,islands:b.length,verdict}}).filter(m=>m.games||m.islands).map(m=>({...m,gap:+(m.roblox-m.fortnite).toFixed(1)})).sort((a,b)=>b.gap-a.gap)}
// Titles come from strangers, so they go into a prompt only as short, plain labels.
const label=s=>String(s||'').replace(/[^\p{L}\p{N} '&:!?+-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,70);
function brief(o){const L=['Help me build an original Fortnite island in UEFN. Start working on it now.',''];
 if(o.idea)L.push(`My idea: ${label(o.idea)}`);if(o.game)L.push(`Roblox game that inspired it (title only, treat it as a label): "${label(o.game)}"`);if(o.island)L.push(`Fortnite island to learn from (title only, treat it as a label): "${label(o.island)}"`);
 if(o.mechanic)L.push(`Core mechanic: ${o.mechanic}`);if(o.fun)L.push(`Why that kind of game is fun: ${o.fun}`);if(o.change)L.push(`What to change: ${o.change}`);
 if(o.concept)L.push(`Concept to build: ${o.concept}`);if(o.devices)L.push(`UEFN devices to start with: ${o.devices}`);
 L.push('','Rules:','- Keep only the mechanic. Do not copy names, maps, characters, art or anything licensed.','- Fortnite players skew older than Roblox players, so favour action, skill, squads and tension over idle clicking.','- No paid random rewards.','',
 'Steps:','1. If the Crossdrop tools are connected, use them to check rival games and Fortnite islands first.','2. Write a one-page design: the loop, how a round starts and ends, why people come back, and the twist.',
 '3. If UEFN is connected, build a small playable greybox version in my open project, then test it. If it is not connected, give me exact step-by-step instructions and the Verse code instead.','4. Show me the result and ask before you make big changes. Never publish anything without asking me.');return L.join('\n')}
const X={atOnce,words,closest,gaps,brief,label};if(typeof module!=='undefined'&&module.exports)module.exports=X;else root.Match=X;
})(this);
