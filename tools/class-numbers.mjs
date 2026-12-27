// Works out the numbers for the class pages: every rank, extra effect and choice of a skill, the DPS it adds,
// and how each class rates on its own. The result is `ClassNumbers` in web/src/data/load.ts. Used by site-data.mjs.
const cl=t=>(t||'').replace(/[^\x20-\x7E\u2019\u2026\u00C0-\u024F×]/g,' ').replace(/\s+/g,' ').trim(),cap=s=>s?s[0].toUpperCase()+s.slice(1):'';
const RX=/^(.*?)\s+((?:up to )?[×+\-]?\d.*|[IVX]+)$/;
const split=p=>{p=p.replace(/\.$/,'');const f=p.match(/^([×+\-]?\d\S*)\s+(?:to |of )?(.*)$/);if(f)return [cap(f[2]),f[1]];const ap=p.match(/^Added to the pool: (.+)$/),eq=p.match(/^(.+): Equipment (.+)$/);if(ap)return /^Cooldown \d/.test(ap[1])?['Cooldown',ap[1].slice(9)]:[p,'Yes'];if(eq)return [`${eq[1]} gear: ${eq[2]}`,'Yes'];let m=p.match(RX);return m?[m[1].replace(/[:,]$/,'').trim(),m[2].trim()]:[p,'Yes']};
const seg=(s,re)=>{const o={};s.split(re).filter(Boolean).forEach(z=>{const m=z.match(/^r(\d): ([\s\S]*)$/);if(m)o[m[1]]=m[2]});return o};
const unit=v=>v.replace(/[\d.]+/g,'#').replace(/\b[IVX]+$/,'R'),nums=v=>(v.match(/\d+(?:\.\d+)?/)||[])[0],R=['I','II','III','IV','V'];
// Rank 1 read by hand from the description, where the wording is too loose for the rules
const HAND={'Heart of Darkness/Followers: Max followers':'1','Ancestral Ward/Gravity Well max level':'3','Cyclone/Frostwave Spell level':'1','Cyclone/Shockwave Spell level':'1','Mining Fever/Maximum Fever':'25','Inspire/Luck level':'1','Seraphim/Weakness falls to level':'5','Warlord/Stomp level':'1','Rum And Ruin/Doused: Duration':'6s','Powder and Lead/Overchamber capacity':'2 rounds','Salt and Steel/Aqua Blade: Level':'1',"Dead Man's Dance/Flaming Strike level":'1','Shadow Deflection/Deflection: Maximum stacks':'2','Glamdring/Stomp level':'1'};
let c0='';
function table(byRank,text,pre='',lv=[],notes=[],fix=[]){ // byRank {2:'a 1; b 2',...}
  const rows=new Map;for(const r in byRank)for(const p of byRank[r].split('; ')){let [l,v]=split(cl(p));if(!rows.has(l))rows.set(l,[null,null,null,null,null]);rows.get(l)[r-1]=v}
  const adds=new Map;for(const [l,v] of [...rows])if(v.includes('Yes')){rows.delete(l);const i=l.indexOf(': '),k=i>0?l.slice(0,i):'Also',x=i>0?l.slice(i+2):l,r=v.indexOf('Yes');if(i<0){notes.push(`From rank ${r+1}: ${l}`);continue}if(!adds.has(k))adds.set(k,[[],[],[],[],[]]);adds.get(k)[r].push(x)}
  for(const [l,v] of [...rows]){const w=v.filter(x=>x!=null).map(x=>x.split(' '));let n=0;if(new Set(w.map(x=>x.join(' '))).size>1)while(w.every(x=>x.length>n+1&&x[n]===w[0][n]))n++;if(n){const nl=l+' '+w[0].slice(0,n).join(' ');rows.delete(l);rows.set(nl,v.map(x=>x==null?x:x.split(' ').slice(n).join(' ')))}}
  const flat=cl(text),lines=text.split('\n').map(cl);
  const R_=[...rows].map(([l,v])=>{
    const first=v.findIndex(x=>x!=null);for(let i=first+1;i<5;i++)if(v[i]==null)v[i]=v[i-1];
    v=v.map(x=>x!=null&&R.concat(['VI','VII','VIII','IX','X']).includes(x)?String(R.concat(['VI','VII','VIII','IX','X']).indexOf(x)+1):x);const V=v.slice(1).join(),up=lv.some(a=>a.join()==='1,2,3,4,5');
    if(first===1&&up&&V==='2,3,4,5'&&/level$/i.test(l)){v[0]='1'}else if(first===1&&V==='2,3,4,5'&&/level$/i.test(l)&&/\bI\b/.test(flat)){v[0]='1'}else if(first===1&&HAND[c0+'/'+l]){v[0]=HAND[c0+'/'+l]}
    else if(first===1&&V==='1,2,3,4'&&up){v=['1','2','3','4','5'];fix.push(l)}
    else if(first===1){ // rank 1 is only in the description: take it when it can be told for certain
      const last=l.split(': ').at(-1).toLowerCase(),line=lines.find(x=>{const k=x.replace(/^\W+/,'').toLowerCase();return k.startsWith(last+':')||k.startsWith(l.toLowerCase()+':')});
      const u=unit(v[1]);let g=null;
      if(line){const x=line.slice(line.indexOf(':')+1).trim();if(unit(x)===u)g=x;else if(x&&nums(x)&&u.startsWith(unit(x.match(/^[×+\-]?[\d.]+(?:%|s|\b)/)?.[0]||'~')))g=v[1].replace(/[\d.]+/,nums(x))}
      if(!g&&/^[IVX]+$/.test(v[1])&&R.indexOf(v[1])===1&&/\bI\b/.test(flat))g='I';
      const a=+nums(v[1]),b=+nums(v[2]);
      if(!g&&nums(v[1])&&!isNaN(b)){const head=(v[1].match(/^[×+\-]?[\d.]+(%|s)?/)||['',''])[1]||'',c=+(2*a-b).toFixed(3),has=n=>new RegExp('(^|[^\\d.])'+String(n).replace('.','\\.')+(head||'(?![\\d.%])')+(head==='s'?'\\b':'')).test(flat);
        if(c>0&&has(c))g=v[1].replace(/[\d.]+/,String(c));else if(a===b&&has(a))g=v[1];
        else if(head){const all=[...flat.matchAll(new RegExp('(?<![\\d.])(\\d+(?:\\.\\d+)?)'+(head==='s'?'s\\b':'%'),'g'))].map(m=>m[1]);if(new Set(all).size===1)g=v[1].replace(/[\d.]+/,all[0])}}
      if(!g&&/^\d+$/.test(v[1])){const nm=l.split(': ').at(-1).replace(/\s*(max(imum)?\s+)?(spell\s+)?level$/i,'').replace(/[^\w ]/g,'.')||l.split(':')[0].replace(/[^\w ]/g,'.');const m=flat.match(new RegExp('level[ -](\\d+) '+nm,'i'))||flat.match(new RegExp(nm+' (?:level )?(\\d+)(?![\\d.%s])','i'));if(m)g=m[1]}
      v[0]=g;
    }
    if(l==='Wind Jump level'){v=['1','2','3','3','3'];fix.push(l)}
    if(!v[0]&&new Set(v.slice(first)).size===1){notes.push(`From rank ${first+1}: ${(pre?pre+', ':'')+l} ${v[first]}`);return null}
    {const w=v.filter(x=>x!=null).map(x=>x.split(' '));let n=0;while(w.every(x=>x.length>n+1&&x[x.length-1-n]===w[0][w[0].length-1-n]))n++;if(n){l+=/level$/i.test(l)?'':` (${w[0].slice(w[0].length-n).join(' ')})`;v=v.map(x=>x==null?x:x.split(' ').slice(0,-n).join(' '))}}
    return [cap((pre?pre+': ':'')+l),...v.map(x=>x??'')]}).filter(Boolean);
  for(const [k,v] of adds)R_.push([cap((pre?pre+': ':'')+k),...v.map(x=>x.join(', '))]);
  return R_;
}
/** `ask(method, path, body)` asks the engine; `classes` and `combos` are its lists. */
export function classNumbers(ask,classes,combos){
const ev=b=>ask('POST','evaluate',b),dps=b=>ev(b).report.dps,out={};
for(const c of classes){
  const b=ask('GET','combos/'+combos.findIndex(l=>l.kind==='Class build'&&l.classes[0]===c.id));
  const own=structuredClone(b);own.classes=[own.classes[0]];const o=ev(own);let hit=0;
  const sk={};
  for(const s of c.skills){
    c0=s.name;const at=r=>{const x=structuredClone(b);if(r)x.classes[0].skills[s.name]=r;else delete x.classes[0].skills[s.name];return dps(x)},zero=at(0),g=[1,2,3,4,5].map(r=>Math.round((at(r)-zero)*10)/10);
    if(Math.abs(g[4])>=.5)hit++;
    const txt=s.text||'',ls=txt.split('\n'),lead=cl(ls.filter(x=>!x.startsWith('▸')).join(' ')),bul=ls.filter(x=>x.startsWith('▸')).map(cl);
    const rk={};s.ranks.forEach(z=>Object.assign(rk,seg(z,/$^/)));
    const lv=s.effects.map(x=>x.level||[]),notes=[],fx=[];let rows=table(rk,txt,'',lv,notes,fx);const ch=[],said=[];
    for(const z of s.choices){const m=z.match(/^Rank (\d), pick one: (.*)$/);if(m){ch.push([+m[1],m[2].split(' or ').map(cl)]);continue}
      const k=z.match(/^([^:]+): (r\d: [\s\S]*)$/);if(k)rows=rows.concat(table(seg(k[2],/; (?=r\d: )/),(s.choices.find(y=>y.startsWith(k[1]+': ')&&y!==z)||txt),cl(k[1]),lv,notes,fx));else said.push(cl(z))}
    const pk=s.perks.filter(p=>!p.choice).map(p=>{const [t,...m]=p.text.split('\n'),x=m.join('\n'),more=/^r\d: /.test(x)?x:'';return [p.rank,cl(p.name),cl(t+(more?'':' '+x)),more?Object.entries(seg(more,/; (?=r\d: )/)).map(([r,v])=>`Rank ${r}: ${cl(v).replace(/; /g,', ')}`):[]]});
    pk.sort((a,b)=>a[0]-b[0]);
    sk[s.name]={text:lead,bullets:bul,values:rows.map(([label,...ranks])=>({label,ranks})),extras:pk.map(([rank,name,text,more])=>({rank,name,text,more})),
      choices:ch.map(([rank,options])=>({rank,options})),choiceTexts:said,gains:Math.abs(g[4])<.5?null:g,notes};
  }
  const r=o.analysis.ratings.map(z=>({name:z.name,score:Math.round(z.score*2)/2,why:cl(z.why)}));
  out[c.id]={dps:Math.round(o.report.dps),place:0,counted:hit,ratings:r,skills:sk};
}
const ids=Object.keys(out).sort((a,b)=>out[b].dps-out[a].dps);ids.forEach((k,i)=>out[k].place=i+1);
const average=out[ids[0]].ratings.map((_,i)=>Math.round(ids.reduce((n,k)=>n+out[k].ratings[i].score,0)/ids.length*10)/10);
return {average,classes:out};
}
