// Estimated earnings: the Earnings tab, and the earnings part of a game's or island's panel. Uses helpers from app.js and more.js.
const usd=x=>{if(!(x>0))return'$0';if(x<1)return'under $1';const p=10**(Math.floor(Math.log10(x))-1),v=Math.round(x/p)*p;return'$'+(v<1000?Math.round(v).toLocaleString():n(v))};
const SPANS=[['d','1 day',1],['w','1 week',7],['m','1 month',30],['q','3 months',91],['y','1 year',365],['a','All time',0]];
// Longer periods lean on older visit counts, so their likely range is wider.
const range=(e,k)=>{const v=k==='a'?e.a??e.since:e[k],far=/[qya]/.test(k)&&e.aLo;return`${usd(v*(far?e.aLo:e.lo))} to ${usd(v*(far?e.aHi:e.hi))}`};
const total=(e,k)=>e?k==='a'?e.a??e.since:e[k]:null;
const dayOf=t=>new Date(t).toLocaleDateString([],{year:'numeric',month:'short',day:'numeric'});
const NONE='No estimate. Epic\'s own modes do not pay a creator.';

function earnBox(x){
  const box=el('div','earnBox',el('h3','','Estimated earnings'));if(!x.earn){box.append(el('p','muted',x.code?NONE:'No estimate for this one yet. It appears once Crossdrop tracks the game.'));return box}
  const tiles=el('div','facts'),pick=el('div','chips spans'),plot=el('div','plot'),note=el('p','muted'),isl=!!x.code,token=openId;
  const draw=e=>{const have=SPANS.filter(([k])=>total(e,k)!=null&&(k!=='a'||e.a!=null||e.days>8));
    tiles.replaceChildren(...have.filter(([k])=>k!=='q').map(([k,l])=>el('span','',el('b','','~'+usd(total(e,k))),k==='a'&&e.a==null?`since ${dayOf(e.from||Date.now()-e.days*864e5)}`:l.toLowerCase(),el('small','',range(e,k)))));
    if(!e.points)return;
    const show=k=>{for(const b of pick.children)b.setAttribute('aria-pressed',b.dataset.k===k);const days=SPANS.find(s=>s[0]===k)[2],end=e.points[e.points.length-1][0],from=days?end-days*864e5:0;let pts=e.points.filter(p=>p[0]>=from);
      const before=e.points.filter(p=>p[0]<from).pop();if(before&&pts.length){const[a,v]=before,[b,w]=pts[0];pts=[[from,v+(w-v)*(from-a)/(b-a||1)],...pts]}
      const base=days?pts[0]?.[1]||0:0;lines(plot,[{name:'Earned so far',color:'var(--c3)',pts:pts.map(([t,v])=>({t,v:v-base}))}],usd,days&&days<=7&&!isl?when:dayOf)};
    // An island can only be drawn for the days saved so far.
    const spans=have.filter(([k,,d])=>!isl||k==='a'||d>1&&e.days>=d-.5);if(isl&&!spans.length)spans.push(['a','Saved so far']);
    pick.replaceChildren(...spans.map(([k,l])=>{const b=btn('soft',()=>show(k),l);b.dataset.k=k;return b}));show(spans[spans.length-1][0]);
    note.textContent=isl?`${e.born?`First published ${dayOf(e.born)}. `:''}Epic only gives out the last 7 days, so this graph starts ${dayOf(e.from)} and grows from here.${e.days<30?' The month figure fills the missing days at the current pace.':''} Items sold inside the island are not counted.`
      :`Starts when the game was made${e.born?`, ${dayOf(e.born)}`:''}. ${e.marks>0?`Before ${dayOf(e.from)} it follows ${e.marks} real visit total${e.marks>1?'s':''} saved along the way.`:`Before ${dayOf(e.from)} only the total number of visits is known, so the climb is drawn evenly.`}${e.rank?` It is number ${e.rank} on Roblox's top-earning chart.`:' It is not on Roblox\'s top-earning chart, which limits how much it can be making.'}`;
    if(e.visits?.length>3){const v=el('div','plot');box.append(el('h3','','Visits since it was made'),v);lines(v,[{name:'Visits',color:'var(--c1)',pts:e.visits.map(([t,v])=>({t,v}))}],n,dayOf)}};
  box.append(tiles,pick,plot,note);draw(x.earn);
  api('/api/earn?'+(isl?'code='+x.code:'id='+x.id)).then(e=>{if(token===openId&&!e.none)draw(e)}).catch(()=>plot.replaceChildren(el('p','muted','The graph could not be loaded.')));
  return box;
}

let span='m',earnMax=15;
function drawEarn(){
  if(!D)return;$('#spans').replaceChildren(...SPANS.filter(([k])=>k!=='q').map(([k,l])=>{const b=btn('soft',()=>{span=k;earnMax=15;drawEarn()},l);b.setAttribute('aria-pressed',k===span);return b}));
  const q=$('#earnQ').value.trim().toLowerCase(),list=(all,name)=>all.map(x=>({x,v:total(x.earn,span)})).filter(o=>o.v!=null).sort((a,b)=>b.v-a.v).map((o,i)=>({...o,place:i+1})).filter(o=>!q||name(o.x).toLowerCase().includes(q));
  const line=(o,pic,name,go,sub)=>btn('row earnRow',()=>go(o.x),el('span','place',o.place),pic(o.x),el('span','text',el('span','name',name(o.x)),el('span','muted',sub(o.x))),el('span','stat money','~'+usd(o.v),el('small','',range(o.x.earn,span))));
  const g=list(allGames(),x=>x.name),i=span==='y'?[]:list(W.islands,x=>x.title),none=t=>[el('p','empty',t)];
  $('#earnG').replaceChildren(...(g.length?g.slice(0,earnMax).map(o=>line(o,icon,x=>x.name,open,x=>n(x.playing)+' playing')):none('No game matches.')));
  $('#earnI').replaceChildren(...(i.length?i.slice(0,earnMax).map(o=>line(o,tile,x=>x.title,openIsland,x=>n(Match.atOnce(x))+' playing on average')):none(span==='y'?'Epic only gives out the last 7 days, so a full year is not known yet. Crossdrop saves every day from now on.':W.islands.length?'No island matches.':'Loading islands.')));
  $('#earnISay').textContent=span==='a'?'Since Crossdrop began saving, not since the island came out. Epic does not give out older numbers.':span==='m'?'Days not saved yet are filled in at the current pace.':span==='d'?'The last full day Epic has published.':'';
  $('#earnMore').hidden=Math.max(g.length,i.length)<=earnMax;
}
$('#earnQ').oninput=()=>{earnMax=15;drawEarn()};$('#earnForm').onsubmit=e=>e.preventDefault();$('#earnMore').onclick=()=>{earnMax+=25;drawEarn()};
