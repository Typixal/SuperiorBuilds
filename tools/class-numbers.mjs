// Works out the numbers for the class pages: every rank, extra effect and choice of a skill, the DPS it adds,
// and how each class rates on its own. The result is `ClassNumbers` in web/src/data/load.ts. Used by site-data.mjs.
const cl=t=>(t||'').replace(/[^\x20-\x7E\u2019\u2026\u00C0-\u024F×]/g,' ').replace(/\s+/g,' ').trim(),cap=s=>s?s[0].toUpperCase()+s.slice(1):'';
const RX=/^(.*?)\s+((?:up to )?[×+\-]?\d.*|[IVX]+)$/;
const split=p=>{p=p.replace(/\.$/,'');const f=p.match(/^([×+\-]?\d\S*)\s+(?:to |of )?(.*)$/);if(f)return [cap(f[2]),f[1]];const ap=p.match(/^Added to the pool: (.+)$/),eq=p.match(/^(.+): Equipment (.+)$/);if(ap)return /^Cooldown \d/.test(ap[1])?['Cooldown',ap[1].slice(9)]:[p,'Yes'];if(eq)return [`${eq[1]} gear: ${eq[2]}`,'Yes'];let m=p.match(RX);return m?[m[1].replace(/[:,]$/,'').trim(),m[2].trim()]:[p,'Yes']};
const seg=(s,re)=>{const o={};s.split(re).filter(Boolean).forEach(z=>{const m=z.match(/^r(\d): ([\s\S]*)$/);if(m)o[m[1]]=m[2]});return o};
const ROMAN=['I','II','III','IV','V','VI','VII','VIII','IX','X'];
function table(byRank,notes,pre=''){ // byRank {1:'a 1; b 2',...}
  const rows=new Map;for(const r in byRank)for(const p of byRank[r].split('; ')){let [l,v]=split(cl(p));if(!rows.has(l))rows.set(l,[null,null,null,null,null]);rows.get(l)[r-1]=v}
  const adds=new Map;for(const [l,v] of [...rows])if(v.includes('Yes')){rows.delete(l);const i=l.indexOf(': '),k=i>0?l.slice(0,i):'Also',x=i>0?l.slice(i+2):l,r=v.indexOf('Yes');if(i<0){notes.push(`From rank ${r+1}: ${l}`);continue}if(!adds.has(k))adds.set(k,[[],[],[],[],[]]);adds.get(k)[r].push(x)}
  for(const [l,v] of [...rows]){const w=v.filter(x=>x!=null).map(x=>x.split(' '));let n=0;if(new Set(w.map(x=>x.join(' '))).size>1)while(w.every(x=>x.length>n+1&&x[n]===w[0][n]))n++;if(n){const nl=l+' '+w[0].slice(0,n).join(' ');rows.delete(l);rows.set(nl,v.map(x=>x==null?x:x.split(' ').slice(n).join(' ')))}}
  const R_=[...rows].map(([l,v])=>{
    const first=v.findIndex(x=>x!=null);for(let i=first+1;i<5;i++)if(v[i]==null)v[i]=v[i-1];
    v=v.map(x=>ROMAN.includes(x)?String(ROMAN.indexOf(x)+1):x);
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
  const own=structuredClone(b);own.classes=[own.classes[0]];const o=ev(own);
  // A gem with life steal heals any class, so it says nothing about this one.
  const plain=structuredClone(own);plain.weapon.gems=plain.weapon.gems.filter(g=>g.id!=='apotheosis:the_nether/blood_lord');const heals=ev(plain).analysis.ratings.find(z=>z.name==='Healing');
  let hit=0;
  const sk={};
  for(const s of c.skills){
    const at=r=>{const x=structuredClone(b);if(r)x.classes[0].skills[s.name]=r;else delete x.classes[0].skills[s.name];return dps(x)},zero=at(0),g=[1,2,3,4,5].map(r=>Math.round((at(r)-zero)*10)/10);
    if(Math.abs(g[4])>=.5)hit++;
    const txt=s.text||'',ls=txt.split('\n'),lead=cl(ls.filter(x=>!x.startsWith('▸')).join(' ')),bul=ls.filter(x=>x.startsWith('▸')).map(cl);
    const rk={};s.ranks.forEach(z=>Object.assign(rk,seg(z,/$^/)));
    const notes=[];let rows=table(rk,notes);const ch=[],said=[];
    for(const z of s.choices){const m=z.match(/^Rank (\d), pick one: (.*)$/);if(m){ch.push([+m[1],m[2].split(' or ').map(cl)]);continue}
      const k=z.match(/^([^:]+): (r\d: [\s\S]*)$/);if(k)rows=rows.concat(table(seg(k[2],/; (?=r\d: )/),notes,cl(k[1])));else said.push(cl(z))}
    const pk=s.perks.filter(p=>!p.choice).map(p=>{const [t,...m]=p.text.split('\n'),x=m.join('\n'),more=/^r\d: /.test(x)?x:'';return [p.rank,cl(p.name),cl(t+(more?'':' '+x)),more?Object.entries(seg(more,/; (?=r\d: )/)).map(([r,v])=>`Rank ${r}: ${cl(v).replace(/; /g,', ')}`):[]]});
    pk.sort((a,b)=>a[0]-b[0]);
    sk[s.name]={text:lead,bullets:bul,values:rows.map(([label,...ranks])=>({label,ranks})),extras:pk.map(([rank,name,text,more])=>({rank,name,text,more})),
      choices:ch.map(([rank,options])=>({rank,options})),choiceTexts:said,gains:g.some(x=>Math.abs(x)>=.5)?g:null,notes};
  }
  const r=o.analysis.ratings.map(z=>z.name==='Healing'?heals:z).map(z=>({name:z.name,score:z.score,why:cl(z.why)}));
  out[c.id]={dps:Math.round(o.report.dps),place:0,counted:hit,ratings:r,skills:sk};
}
const ids=Object.keys(out).sort((a,b)=>out[b].dps-out[a].dps);ids.forEach((k,i)=>out[k].place=i+1);
const average=out[ids[0]].ratings.map((_,i)=>Math.round(ids.reduce((n,k)=>n+out[k].ratings[i].score,0)/ids.length*10)/10);
return {average,classes:out};
}
