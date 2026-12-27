// What games have probably paid their makers, in US dollars. Neither Roblox nor Epic publishes this per game,
// so these are estimates, tied to the totals both companies do publish.
const DAY=864e5,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

// ---------- Roblox ----------
// Roblox paid creators $403M in Q3 2026 (shareholder letter), over about 34 billion hours of play.
// Over the year to June 2026 its top 10 creators averaged $65.7M, the top 100 $10.8M and the top 1,000 $1.4M, out of about $1.7B.
// share(rank) is the curve that fits those three averages. It turns a place on Roblox's own top-earning chart into money.
const PAID=403e6/92,HOUR=403e6/34e9,share=r=>.1687*(r+.25)**-1.12;
// Games missing from that chart earn less than its last place. What is left of the total, spread over the remaining play time.
const REST=.0075,VISIT=12.7; // dollars an hour; typical minutes in one visit, measured on 489 games
// Creator pay per hour played was lower before 2021 (annual reports), so early visits count for less.
const era=t=>{const y=new Date(t).getUTCFullYear();return y<2019?.55:y===2019?.65:y===2020?.88:1};
function robloxDay(g,avg,places){
  const hours=avg*24;if(!(hours>0))return null;
  if(g.earnRank){const a=share(g.earnRank)*PAID,b=hours*HOUR;
    // The chart's order counts most. Play time steadies it, because the chart isn't perfectly in order.
    return{day:a**.67*b**.33,lo:Math.min(a,b)*.7,hi:Math.max(a,b)*1.4}}
  const cap=share(places+1)*PAID,day=Math.min(hours*REST,cap);return{day,lo:day*.3,hi:Math.min(day*2.5,cap*1.6)};
}
// ---------- Fortnite ----------
// Epic paid $352M for 5.23 billion hours in 2024 (6.7 cents an hour) and $722M for 11.2 billion hours by September 2025 (6.4 cents).
// Items sold inside an island are extra. Epic publishes nothing about those per island, so they are left out.
const EPIC=.066/60;
const own=i=>i.creator==='epic'||!/^\d{4}-/.test(i.code);

// A running total in dollars: [[time, total so far, real?]]. Any period is the difference between two points on it.
const at=(s,t)=>{if(t<=s[0][0])return s[0][1];for(let k=1;k<s.length;k++)if(s[k][0]>=t){const[a,x]=s[k-1],[b,y]=s[k];return x+(y-x)*(b===a?1:(t-a)/(b-a))}return s[s.length-1][1]};
const WINDOWS={d:1,w:7,m:30,q:91,y:365};
function sums(s,born,now=Date.now()){const end=s[s.length-1][1],o={};for(const k in WINDOWS)if(!born||now-born>=WINDOWS[k]*DAY*.98)o[k]=end-at(s,now-WINDOWS[k]*DAY);return o}

// rows: saved player counts [[time, playing]], oldest first. marks: real visit totals [[time, visits]] from old copies of Roblox's pages.
function roblox(g,rows,marks,places,full,now=Date.now()){
  const born=Date.parse(g.created)||0;rows=rows.filter(r=>r[0]<=now);if(!rows.length||rows[rows.length-1][0]<now-6e4)rows=[...rows,[now,g.playing]];
  // Average over time, not over readings, using the last day so the time of day doesn't matter.
  const mean=from=>{let area=0,time=0;for(let k=1;k<rows.length;k++){const a=Math.max(rows[k-1][0],from),b=rows[k][0];if(b<=a||b-a>DAY)continue;area+=(rows[k-1][1]+rows[k][1])/2*(b-a);time+=b-a}return time>3*36e5?area/time:rows.reduce((n,r)=>n+r[1],0)/rows.length};
  const avg=mean(now-DAY),r=robloxDay(g,avg,places);if(!r)return null;
  const perPlayer=r.day/avg/DAY,first=Math.max(born,rows[0][0]);
  // Visits a day come from two exact totals when there are two far enough apart.
  marks=[...(marks||[])].sort((x,y)=>x[0]-y[0]);full=Math.min(full||now,now);
  const base=marks.filter(m=>full-m[0]>=12*36e5&&full-m[0]<=14*DAY).pop(),visitsDay=base&&g.visits>base[1]?(g.visits-base[1])/(full-base[0])*DAY:avg*1440/VISIT;
  // Before the saved readings: visits times money per visit, pulled halfway to Roblox's average because games change over the years.
  const rate=Math.sqrt(r.day/visitsDay*HOUR*VISIT/60),visits=(g.visits||0)+visitsDay*(now-full)/DAY,v0=Math.max(0,visits-visitsDay*(now-first)/DAY);
  const pts=[[born||first-DAY,0]];for(const[t,v]of marks)if(t>pts[pts.length-1][0]&&t<first&&v<=v0&&v>=pts[pts.length-1][1])pts.push([t,v]);
  // With no recent visit total, the last month before the readings is taken to run at today's pace.
  const last=pts[pts.length-1],month=first-30*DAY;if(month>last[0]){const v=Math.max(last[1],v0-30*Math.min(visitsDay,(v0-last[1])/30));pts.push([month,v,1])}
  if(first>pts[pts.length-1][0])pts.push([first,v0]);
  const s=[[pts[0][0],0]];for(let k=1;k<pts.length;k++){const[a,x]=pts[k-1],[b,y]=pts[k];const recent=pts[k-1][2];
    s.push([b,s[s.length-1][1]+(recent?(b-a)/DAY*r.day:(y-x)*rate*era((a+b)/2))])}
  for(let k=1;k<rows.length;k++){const a=Math.max(rows[k-1][0],first),b=rows[k][0];if(b<=a)continue;s.push([b,s[s.length-1][1]+(rows[k-1][1]+rows[k][1])/2*(b-a)*perPlayer])}
  const lifeLo=.35,lifeHi=2.6,w=sums(s,born,now);
  return{...w,a:s[s.length-1][1],lo:r.lo/r.day,hi:r.hi/r.day,aLo:lifeLo,aHi:lifeHi,rank:g.earnRank||undefined,s,from:first,marks:pts.filter(p=>!p[2]).length-2,visits:[...pts.filter(p=>!p[2]).map(p=>[p[0],Math.round(p[1])]),[now,Math.round(visits)]]};
}
// h: Epic's daily numbers [[day, players, minutes played]], oldest first. Older weeks may be one entry each.
function fortnite(i,h,now=Date.now()){
  if(own(i)||!h?.length)return null;
  const s=[[h[0][0],0]];let money=0;for(let k=0;k<h.length;k++){const[t,p,m]=h[k],next=h[k+1]?.[0]??t+DAY,span=Math.max(DAY,next-t);money+=(m??p*i.minutes)*EPIC*span/DAY;s.push([t+span,money])}
  const end=s[s.length-1][0],from=s[0][0],pace=(money-at(s,end-7*DAY))/Math.min(7,(end-from)/DAY),o={},born=i.pub||0;
  // Epic only gives out the last 7 days. Days before the first saved one are filled at this week's pace and marked.
  for(const k in WINDOWS){const n=WINDOWS[k],have=(end-from)/DAY;if(born&&now-born<n*DAY*.98)continue;if(have>=n-.5)o[k]=money-at(s,end-n*DAY);else if(n<=30&&(have>=6||k==='d'))o[k]=money+(n-have)*pace}
  return{...o,since:money,lo:.5,hi:1.6,s,from,days:Math.round((end-from)/DAY)};
}
module.exports={roblox,fortnite,sums,at,share,PAID,HOUR,EPIC,WINDOWS};
