// Smaller games, Fortnite islands, comparison, AI connection and build prompts. Loaded after app.js and uses its helpers.
let W={t:0,games:[],islands:[]},islLimit=24,cmp={g:null,i:null};
const ext=(href,t,c)=>{const a=el('a',c||'',t);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a};
const islandUrl=i=>'https://www.fortnite.com/@'+encodeURIComponent(i.creator)+'/'+i.code,pc=v=>v==null?'n/a':v+'%',signed=v=>v==null?'n/a':(v>0?'+':'')+v+'%';
// Epic keeps a small version of each picture beside the full one. Fall back to the full one, then to a plain tile.
const OK=/^https:\/\/[\w.-]+\.qstv\.on\.epicgames\.com\/[\w./-]+$/;
const tile=(i,big)=>{const box=el('span','thumb'+(big?' big':''),'⬡');box.setAttribute('aria-hidden','true');if(!OK.test(i.img||''))return box;const p=el('img');p.alt='';p.loading=big?'eager':'lazy';p.decoding='async';const small=i.img.replace(/landscape_comp\.jpe?g$/,'landscape_comp_s.jpeg');p.src=big?i.img:small;p.onerror=()=>{if(p.src!==i.img&&!big)p.src=i.img;else p.remove()};box.append(p);return box};
const sayStand=i=>i.potential?'Standout '+i.potential+' of 100. How well this smaller island keeps its players compared with other islands.':'';
// Islands are already on Fortnite, so they get no fit score. This says how well a small one does for its size.
const stand=i=>{const s=el('span','pill '+(i.potential?tone(i.potential,68,55):'plain'),i.potential?'Standout '+i.potential:i.players>3000?'Big island':'Not enough data');s.title=sayStand(i);return s};
const potBadge=x=>{const s=el('span','score '+tone(x.potential||0,70,58),x.potential||'–');s.title=x.potential?'Potential score':'No potential score: already big, or too little to go on';return s};
const islRow=i=>btn('row',()=>openIsland(i),tile(i),el('span','text',el('span','name',i.title),el('span','muted',mechs(i))),el('span','stat',n(i.players),el('small','','a day')),el('span','stat extra',i.minutes+' min',el('small','','per player')),el('span','stat extra',pc(i.d1),el('small','','back next day')),stand(i));
const islCard=i=>btn('islCard',()=>openIsland(i),tile(i),el('span','islBody',el('span','name',i.title),el('span','muted',mechs(i)),el('span','islStats',el('span','',el('b','',n(Match.atOnce(i))),' playing on average'),el('span','',el('b','',n(i.players)),' different players a day'),el('span','',el('b','',pc(i.d1)),' return next day'),i.earn?el('span','',el('b','','~'+usd(i.earn.m??i.earn.w)),i.earn.m==null?' last week':' a month'):null),el('span','pills',stand(i),...(i.on||[]).slice(0,2).map(t=>el('span','pill plain',t)))));
const earnedRow=g=>{const r=row(g),e=g.earn,s=el('span','stat money',e?'~'+usd(e.m??e.a):'n/a',el('small','',e?e.m==null?'so far':'a month':''));r.lastChild.replaceWith(s);return r};
const gemCard=g=>btn('card',()=>open(g),icon(g),el('span','text',el('span','name',g.name),el('span','muted',n(g.playing)+' playing')),potBadge(g));
const allGames=()=>[...D.games,...W.games],match=(x,l,k)=>Match.closest(x,l,k);

function drawMore(){
  const none=()=>[el('p','empty','These are still being gathered. Check back soon.')],gems=W.games.filter(g=>g.potential).sort((a,b)=>b.potential-a.potential),isl=W.islands.filter(i=>i.potential).sort((a,b)=>b.potential-a.potential);
  $('#gems').replaceChildren(...(gems.length?gems.slice(0,8).map(gemCard):none()));$('#islPicks').replaceChildren(...(isl.length?isl.slice(0,6).map(islCard):none()));
  const c=$('#islMech').value;$('#islMech').replaceChildren(new Option('Any',''),...D.mechanics.map(m=>new Option(m.label,m.id)));$('#islMech').value=c;const o=$('#islOn').value,cnt={};for(const i of W.islands)for(const t of i.on||[])cnt[t]=(cnt[t]||0)+1;$('#islOn').replaceChildren(new Option('Any',''),...Object.keys(cnt).sort().map(t=>new Option(`${t} (${cnt[t]})`,t)));$('#islOn').value=o;
  drawIslands();if(!results)drawGames();if(location.hash==='#earnings')drawEarn();if(!$('[data-tab=compare]').hidden)drawCompare();
}
function drawIslands(){
  const q=$('#islQ').value.trim().toLowerCase(),m=$('#islMech').value,on=$('#islOn').value,z=$('#islSize').value,s=$('#islSort').value,key={potential:i=>i.potential,players:i=>i.players,d1:i=>i.d1??-1,minutes:i=>i.minutes,growth:i=>i.growth??-999,earn:i=>i.earn?.m??i.earn?.w??-1}[s];
  const v=W.islands.filter(i=>(!q||i.title.toLowerCase().includes(q)||i.creator.toLowerCase().includes(q)||i.code===q)&&(!m||i.mechanics.includes(m))&&(!on||(i.on||[]).includes(on))&&(!z||(z==='small'?i.players<=3000:i.players>3000))).sort((a,b)=>key(b)-key(a));
  $('#islCount').textContent=W.islands.length?`${v.length.toLocaleString()} of ${W.islands.length.toLocaleString()} measured islands. Updated ${when(W.t)}.`:'Islands are still being measured. Check back soon.';
  $('#islList').replaceChildren(...(v.length?v.slice(0,islLimit).map(islCard):W.islands.length?[el('div','empty','No islands match. Try fewer filters.')]:[]));$('#islMore').hidden=v.length<=islLimit;
}
const matchList=(head,list,row,none)=>el('div','',el('h3','',head),list.length?el('div','rows tightRows',...list.map(row)):el('p','muted',none));
const compareBtn=(g,i)=>btn('soft',()=>{cmp={g,i};$('#detail').close();if(location.hash==='#compare')drawCompare();else location.hash='compare'},'Compare side by side');
// Added to the bottom of a Roblox game's panel.
function gameExtras(g){const m=match(g,W.islands,4);return[matchList('Closest Fortnite islands',m,islRow,W.islands.length?'No measured island is close. That can be a gap worth filling.':'Islands are still being measured.'),el('div','acts',compareBtn(g,m[0]||null))]}
function openIsland(i){
  openId={};const d=$('#detail'),h=el('h2','',i.title),m=M[i.mechanics[0]],near=match(i,allGames(),4),plot=el('div','plot');h.id='dName';
  const save=btn('soft',()=>{if(saved[i.code])delete saved[i.code];else saved[i.code]={i,note:''};store();save.textContent=saved[i.code]?'Remove from saved':'Save island';if(location.hash==='#saved')drawSaved()},saved[i.code]?'Remove from saved':'Save island');
  d.replaceChildren(btn('soft',()=>d.close(),'Close'),tile(i,true),el('div','islHead',h,el('p','muted','By '+i.creator+', '+i.code),el('p','muted',mechs(i)),el('div','pills',stand(i),...(i.on||[]).map(t=>el('span','pill plain',t)))),
    el('div','facts',...[[n(Match.atOnce(i)),'playing at once on average'],[n(i.peak),'most at once, last 3 days'],[n(i.players),'different players a day'],[i.fresh?'New':signed(i.growth),i.fresh?'under 4 days of players':'against 4 to 7 days ago'],[i.minutes+' min','per player a day'],[pc(i.d1),'back next day'],[pc(i.fav),'add to favourites']].map(([v,l])=>el('span','',el('b','',v),l))),
    i.ranks?el('div','why',el('h3','',i.potential?'Why it scores '+i.potential:'How it compares'),el('p','muted','Better than this share of measured islands:'),...[['Next-day return','d1'],['Time played','minutes'],['Favourited','fav'],['Growth','growth'],['Recommended','rec']].map(([l,k])=>el('div','part',el('span','',l),bar(i.ranks[k]??0),el('b','',i.ranks[k]==null?'n/a':i.ranks[k]+'%')))):'',el('h3','','Players a day'),plot,earnBox(i),el('div','acts',btn('main',()=>build({island:i,m}),'Build with AI'),save,ext(islandUrl(i),'Open on Fortnite')),
    m?el('div','idea',el('h3','','Your original direction'),el('p','',m.pitch),el('h3','','Start with these in UEFN'),el('p','',m.devices)):'',
    matchList('Closest Roblox games',near,row,'Nothing close was found.'),el('div','acts',compareBtn(near[0]||null,i)));
  if(!d.open)d.showModal();d.scrollTop=0;const token=openId;
  api('/api/island?code='+i.code).then(r=>{if(token===openId&&d.open)lines(plot,[{name:'Players',color:'var(--c2)',pts:r.points}],n,t=>new Date(t).toLocaleDateString([],{month:'short',day:'numeric',timeZone:'UTC'}))}).catch(()=>plot.replaceChildren(el('p','muted','Daily numbers could not be loaded.')));
}

// ---------- Compare ----------
function picker(kind){
  const box=el('div','picker'),inp=el('input'),out=el('div','suggest'),list=()=>kind==='g'?allGames():W.islands,name=x=>x.name||x.title;inp.type='search';inp.placeholder=kind==='g'?'Pick a Roblox game':'Pick a Fortnite island';inp.setAttribute('aria-label',inp.placeholder);
  inp.oninput=()=>{const q=inp.value.trim().toLowerCase();out.replaceChildren(...(q.length<2?[]:(v=>v.length?v.map(x=>btn('soft',()=>{cmp[kind]=x;drawPair()},name(x))):[el('p','muted','Nothing found with that name.')])(list().filter(x=>name(x).toLowerCase().includes(q)).sort((a,b)=>(b.playing??b.players)-(a.playing??a.players)).slice(0,6))))};
  box.append(inp,out);return box;
}
const mid=a=>{const s=a.filter(v=>v!=null).sort((x,y)=>x-y);return s.length?s[s.length>>1]:null};
function drawPair(){
  const {g,i}=cmp,o=$('#pair'),side=(x,k)=>el('div','panel',el('span','pill '+(k==='g'?'rbx':'fnt'),k==='g'?'Roblox':'Fortnite'),x&&k==='i'?tile(x,true):'',x?el('div','dhead',k==='g'?icon(x):'',el('div','',el('h2','',x.name||x.title),el('p','muted',mechs(x)))):el('p','muted','Nothing picked yet.'),x?btn('soft',()=>k==='g'?open(x):openIsland(x),'See details'):'',picker(k));
  const rows=[['Playing at once, now or on average',g&&g.playing.toLocaleString(),i&&Math.round(Match.atOnce(i)).toLocaleString()],['Peak in the last 3 days','Not published',i&&i.peak.toLocaleString()],['Players a day','Not published',i&&i.players.toLocaleString()],['Growth',g&&signed(g.growth),i&&(i.fresh?'New':signed(i.growth))],['Estimated earnings, last month',g&&(g.earn?.m!=null?'~'+usd(g.earn.m):'n/a'),i&&(i.earn?.m!=null?'~'+usd(i.earn.m):'n/a')],['Liked',g&&pc(g.approval),'Not published'],['Back next day','Not published',i&&pc(i.d1)],['Minutes per player a day','Not published',i&&String(i.minutes)],['Age',g&&age(g.ageDays),'Not published'],['Fortnite fit',g&&String(g.parts.fit),'Already on Fortnite'],['Hidden gem or standout score',g&&(g.potential||'n/a'),i&&(i.potential||'n/a')]];
  const t=el('table','versus',el('thead','',el('tr','',el('td',''),el('th','','Roblox'),el('th','','Fortnite'))),el('tbody','',...rows.map(r=>{const h=el('th','',r[0]);h.scope='row';return el('tr','',h,el('td','',r[1]||'–'),el('td','',r[2]||'–'))})));
  const say=[];if(g&&i){const same=g.mechanics[0]&&g.mechanics[0]===i.mechanics[0],md=mid(W.islands.map(x=>x.d1));
    say.push(same?`Both are the same kind of game: ${M[g.mechanics[0]].label}.`:'They play differently, so this could be a mix of two ideas.');
    say.push(Match.atOnce(i)>=400?'Fortnite already has a strong version, so you need a clear twist.':g.playing>=Match.atOnce(i)*10?'It is far bigger on Roblox. That can mean room to do it better on Fortnite.':'Neither side runs away with it, so a sharper version could stand out.');
    if(i.d1!=null&&md!=null)say.push(i.d1>=md*1.25?`People return to this island more than most (${i.d1}% against ${md}%), so study what brings them back.`:i.d1<=md*.75?`Few people return to this island (${i.d1}% against ${md}% for most), so give yours a stronger reason to come back.`:`About as many people return as on a typical island (${md}%).`)}
  o.replaceChildren(el('div','two',side(g,'g'),side(i,'i')),el('div','panel gapS',t,...say.map(x=>el('p','tightP',x)),g||i?btn('main',()=>build({g,island:i,m:M[(g||i).mechanics[0]]}),'Build with AI'):''));
}
function drawCompare(){
  if(!D)return;const v=W.islands.length?Match.gaps(D.mechanics,allGames(),W.islands):[],max=Math.max(1,...v.flatMap(x=>[x.roblox,x.fortnite]));
  $('#gapList').replaceChildren(...(v.length?v.map(x=>{const b=(k,val,l)=>{const i=el('i',k);i.style.width=Math.max(.6,val/max*100)+'%';return el('span','pair',i,el('span','',val+'%'))};const r=btn('gapRow',()=>{$('#islMech').value=x.id;$('#islQ').value='';$('#islSize').value=$('#islOn').value='';islLimit=24;drawIslands();location.hash='fortnite'},el('span','gapName',el('b','',x.label),el('small','',`Fit ${x.fit}`)),el('span','bars',b('rbx',x.roblox),b('fnt',x.fortnite)),el('span','gapSay',{room:'Room on Fortnite',weak:'Room, but a weak fit',giants:`Mostly 2 Roblox giants (${x.robloxTop2}%)`,busy:'Busy on Fortnite',similar:'Similar'}[x.verdict]));r.setAttribute('aria-label',`${x.label}: ${x.roblox}% of Roblox players, ${x.fortnite}% of Fortnite players. See the islands.`);return r}):[el('p','empty','This appears once Fortnite islands have been measured.')]));
  if(!cmp.g&&!cmp.i){for(const g of allGames().filter(g=>g.potential||g.score>=70).sort((a,b)=>(b.potential||0)-(a.potential||0)).slice(0,40)){const i=match(g,W.islands.filter(i=>i.players>=300),1)[0];if(i){cmp={g,i};break}}}
  drawPair();
}

// ---------- Build with AI, and connecting an AI ----------
const sheet=$('#sheet');sheet.onclick=e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close()}};
async function copy(b,t){const was=b.dataset.t||=b.textContent;try{await navigator.clipboard.writeText(t);b.textContent='Copied'}catch{b.textContent='Select and copy it'}setTimeout(()=>b.textContent=was,1800)}
function showSheet(title,sub,...kids){const h=el('h2','',title);h.id='sName';sheet.replaceChildren(el('div','line',h,btn('soft',()=>sheet.close(),'Close')),el('p','muted',sub),...kids.filter(Boolean));if(!sheet.open)sheet.showModal();sheet.scrollTop=0}
function build({g,island,idea,hooks,m}){
  const hs=(hooks||g?.hooks||[]).map(h=>D.hooks[h]).filter(Boolean),opts=hs.length?kinds.map((k,x)=>{const[t,d]=(hs[x]||hs[0]).ideas[x];return[k,t,`${t}. ${d}`]}):[];if(m)opts.push(['Classic pitch',m.label,m.pitch]);
  const box=el('textarea','prompt');box.rows=9;box.setAttribute('aria-label','Prompt for your AI');const make=c=>{box.value=Match.brief({idea,game:g?.name,island:island?.title,mechanic:m?.label,fun:hs[0]?.fun,change:hs[0]?.change,concept:c,devices:m?.devices})};
  const picks=opts.map((o,x)=>{const r=el('input');r.type='radio';r.name='concept';r.checked=!x;r.onchange=()=>make(o[2]);return el('label','opt',r,el('span','',el('b','',o[1]),el('small','',o[0])))});make(opts[0]?.[2]);
  const go=(l,u)=>btn('soft',()=>window.open(u+encodeURIComponent(box.value),'_blank','noopener'),l),c=btn('main',()=>copy(c,box.value),'Copy prompt');
  showSheet('Build with AI','Pick a direction, then hand it to your AI. Press send there and it starts.',picks.length?el('div','opts',...picks):null,box,el('div','acts',c,go('Open in Claude','https://claude.ai/new?q='),go('Open in ChatGPT','https://chatgpt.com/?q=')),
    el('p','muted','To have the AI build inside UEFN, paste this into an AI app that is connected to your UEFN editor, such as Claude Code. Any other chat gives you the design, steps and Verse code to use yourself.'),btn('soft',connect,'Connect Crossdrop to your AI'));
}
function connect(){
  const local=/^(localhost|127\.)/.test(location.hostname),url=location.origin+'/mcp',c=btn('soft',()=>copy(c,url),'Copy'),line=(t,s,...b)=>el('div','link',el('span','text',el('b','',t),el('small','',s)),...b);
  const cc=btn('soft',()=>copy(cc,`claude mcp add --transport http crossdrop ${url}`),'Copy command'),gm=btn('soft',()=>copy(gm,`gemini mcp add --transport http crossdrop ${url}`),'Copy command'),ho=btn('soft',()=>copy(ho,`Connect to the Crossdrop MCP server for me, then tell me how to use it.\nName: crossdrop\nType: remote MCP over HTTP (Streamable HTTP)\nAddress: ${url}\nSign-in: none\nIt only reads data: Roblox game ideas for Fortnite, hidden gems, Fortnite island numbers and comparisons. If you cannot add it yourself, give me the exact steps for this app.`),'Copy handoff');
  const steps=el('details','',el('summary','','Setup steps'),el('ol','',...['Copy the address above.','In Claude, open Customize, then Connectors, and choose Add custom connector. In ChatGPT, open Plugins and choose Add.','Name it Crossdrop, paste the address, and choose no sign-in.','Start a new chat and ask: use Crossdrop to find a hidden gem I could remake for Fortnite.'].map(t=>el('li','',t))));
  showSheet('Connect Crossdrop to your AI','Check game ideas, hidden gems and Fortnite islands inside your chat. No account needed.',local?el('p','warn','This copy only runs on your computer, so web chats cannot reach it. Use the online site for Claude and ChatGPT on the web.'):null,el('div','addr',el('code','',url),c),
    line('Claude','Web and desktop. Free accounts can add one.',ext('https://claude.ai/customize/connectors','Connect','soft chip')),line('ChatGPT','Web. Depends on your plan.',ext('https://chatgpt.com/plugins','Connect','soft chip')),line('Claude Code','Paste into your terminal.',cc),line('Gemini CLI','Paste into your terminal.',gm),line('Any other AI','Paste this and it sets itself up.',ho),steps);
}
$('#connect').onclick=connect;$('#allGems').onclick=()=>{results=null;label='';$('#q').value='';$('#clear').hidden=true;$('#mech').value='';$('#from').value='gems';$('#sort').value='potential';limit=24;drawGames()};
for(const i of['islMech','islOn','islSize','islSort'])$('#'+i).onchange=()=>{islLimit=24;drawIslands()};$('#islQ').oninput=()=>{islLimit=24;drawIslands()};$('#islForm').onsubmit=e=>e.preventDefault();$('#islMore').onclick=()=>{islLimit+=24;drawIslands()};
async function loadMore(){try{W=await api('/api/more')}catch{$('#islCount').textContent='Fortnite islands could not be loaded. Reload to try again.';return}
  for(const g of W.games)if(saved[g.id])saved[g.id].g=g;if(W.islands.length)for(const i of W.islands)if(saved[i.code])saved[i.code].i=i;store();drawMore();drawHome();if(location.hash==='#saved')drawSaved()}
