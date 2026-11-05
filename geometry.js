/* 三角錐の幾何計算。座標は A=(0,0,0), B=(c,0,0), C=(x,y,0), P=(u,v,h)。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.Tetra=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const V={add:(a,b)=>a.map((v,i)=>v+b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),mul:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>Math.hypot(...a)};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const faces=['ABC','PAB','PBC','PCA'];
const edges=['AB','BC','CA','PA','PB','PC'];
const opposite={ABC:'P',PAB:'C',PBC:'A',PCA:'B'};
function parse(s){
 s=String(s).trim().normalize('NFKC').replace(/−|–/g,'-').replace(/×/g,'*').replace(/÷/g,'/').replace(/π/gi,'pi').replace(/√/g,'sqrt');
 const tokens=s.match(/sqrt|pi|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[()+\-*/^]/gi)||[];
 if(tokens.join('').toLowerCase()!==s.replace(/\s+/g,'').toLowerCase())throw Error('数値、分数、√を使って入力してください。');
 let i=0;
 function atom(){let t=tokens[i++];if(t==='+')return atom();if(t==='-')return -atom();if(t?.toLowerCase()==='sqrt')return Math.sqrt(atom());if(t?.toLowerCase()==='pi')return Math.PI;if(t==='('){let n=sum();if(tokens[i++]!==')')throw Error('括弧を確認してください。');return n;}if(t&&/^\d|^\./.test(t))return Number(t);throw Error('数値を入力してください。');}
 function power(){let n=atom();if(tokens[i]==='^'){i++;n=Math.pow(n,power());}return n;}
 function prod(){let n=power();while(i<tokens.length){let t=tokens[i];if(t==='*'||t==='/'){i++;let v=power();n=t==='*'?n*v:n/v;}else if(t==='('||t?.toLowerCase()==='sqrt'||t?.toLowerCase()==='pi'||/^\d|^\./.test(t)){n*=power();}else break;}return n;}
 function sum(){let n=prod();while(tokens[i]==='+'||tokens[i]==='-'){let t=tokens[i++],v=prod();n=t==='+'?n+v:n-v;}return n;}
 const n=sum();if(i!==tokens.length||!Number.isFinite(n))throw Error('入力した式を確認してください。');return n;
}
function vertices(q){return {A:[0,0,0],B:[q[0],0,0],C:[q[1],q[2],0],P:[q[3],q[4],q[5]]};}
function valid(q){return q.length===6&&q.every(Number.isFinite)&&q[0]>1e-8&&q[2]>1e-8&&q[5]>1e-8;}
function metrics(q){
 const p=vertices(q),m={},detail={};
 for(const e of edges)m['e:'+e]=V.norm(V.sub(p[e[0]],p[e[1]]));
 m.volume=Math.abs(V.dot(V.sub(p.B,p.A),V.cross(V.sub(p.C,p.A),V.sub(p.P,p.A))))/6;
 for(const f of faces){
  let a=p[f[0]],b=p[f[1]],c=p[f[2]],n=V.cross(V.sub(b,a),V.sub(c,a)),norm=V.norm(n);n=V.mul(n,1/norm);
  m['s:'+f]=norm/2;const top=p[opposite[f]],signed=V.dot(V.sub(top,a),n),foot=V.sub(top,V.mul(n,signed));m['h:'+f]=Math.abs(signed);
  const ac=V.sub(c,a),ab=V.sub(b,a),ah=V.sub(foot,a),d00=V.dot(ab,ab),d01=V.dot(ab,ac),d11=V.dot(ac,ac),d20=V.dot(ah,ab),d21=V.dot(ah,ac),den=d00*d11-d01*d01;
  const beta=(d11*d20-d01*d21)/den,gamma=(d00*d21-d01*d20)/den;
  detail[f]={normal:n,foot,top,inside:beta>=-1e-8&&gamma>=-1e-8&&beta+gamma<=1+1e-8,bary:[1-beta-gamma,beta,gamma]};
  for(let j=0;j<3;j++){let a=p[f[j]],b=p[f[(j+1)%3]],c=p[f[(j+2)%3]],u=V.sub(b,a),v=V.sub(c,a);m['a:'+f+':'+f[j]]=Math.acos(clamp(V.dot(u,v)/V.norm(u)/V.norm(v),-1,1))*180/Math.PI;}
 }
 return {values:m,detail,vertices:p};
}
function fromEdges(e){
 for(let f of faces){let lens=[];for(let j=0;j<3;j++){let pair=f[j]+f[(j+1)%3],key=edges.find(k=>k===pair||k===pair.split('').reverse().join(''));lens.push(e[key]);}if(lens.some(n=>!(n>0&&Number.isFinite(n)))||lens[0]+lens[1]<=lens[2]||lens[1]+lens[2]<=lens[0]||lens[2]+lens[0]<=lens[1])throw Error('面 '+f+' の3辺が三角形を作れません。三角不等式を確認してください。');}
 const c=e.AB,x=(e.CA**2+c*c-e.BC**2)/(2*c),y=Math.sqrt(e.CA**2-x*x),u=(e.PA**2+c*c-e.PB**2)/(2*c),v=(e.PA**2+e.CA**2-e.PC**2-2*x*u)/(2*y),hh=e.PA**2-u*u-v*v;
 if(!(hh>1e-10))throw Error('この6辺では、体積が正の三角錐を作れません。');return [c,x,y,u,v,Math.sqrt(hh)];
}
function baseShape(mode,a,b,c){
 if(!(a>0&&b>0&&Number.isFinite(c)))throw Error('長さ・面積には正の値を入力してください。');
 if(mode==='sss'){if(!(c>0&&a+b>c&&a+c>b&&b+c>a))throw Error('底面の3辺が三角形を作れません。');return [a,(a*a+b*b-c*c)/(2*a),Math.sqrt(b*b-((a*a+b*b-c*c)/(2*a))**2)];}
 if(!(c>0&&c<180))throw Error('角度は0°より大きく180°より小さくしてください。');
 let theta=c*Math.PI/180,side=mode==='area'?2*b/(a*Math.sin(theta)):b;
 return [a,side*Math.cos(theta),side*Math.sin(theta)];
}
function footPoint(base,mode,r=.33,t=.33){let [a,x,y]=base;
 if(mode==='vertex')return [0,0];
 if(mode==='centroid')return [(a+x)/3,y/3];
 if(mode==='circumcenter')return [a/2,(x*x+y*y-a*x)/(2*y)];
 if(mode==='incenter'){let bc=Math.hypot(x-a,y),ca=Math.hypot(x,y),sum=bc+ca+a;return [(ca*a+a*x)/sum,a*y/sum];}
 return [r*a+t*x,t*y];
}
function solveLinear(a,b){a=a.map((row,i)=>[...row,b[i]]);let n=b.length;for(let k=0;k<n;k++){let piv=k;for(let j=k+1;j<n;j++)if(Math.abs(a[j][k])>Math.abs(a[piv][k]))piv=j;[a[k],a[piv]]=[a[piv],a[k]];if(Math.abs(a[k][k])<1e-18)return null;let d=a[k][k];for(let j=k;j<=n;j++)a[k][j]/=d;for(let i=0;i<n;i++)if(i!==k){let z=a[i][k];for(let j=k;j<=n;j++)a[i][j]-=z*a[k][j];}}return a.map(row=>row[n]);}
function solve(constraints,initial){
 if(!constraints.length)throw Error('指定する条件にチェックを入れてください。');
 for(const c of constraints){if(!(c.target>0&&Number.isFinite(c.target)))throw Error('条件には正の値を入力してください。');if(c.key.startsWith('a:')&&c.target>=180)throw Error('面の角度は0°より大きく180°より小さくしてください。');}
 let scale=(initial[0]+Math.hypot(initial[1],initial[2])+initial[5])/3;
 const lengths=constraints.filter(c=>c.key.startsWith('e:')).map(c=>c.target);if(lengths.length)scale=lengths.reduce((a,b)=>a+b,0)/lengths.length;
 const encode=q=>[Math.log(q[0]/scale),q[1]/scale,Math.log(q[2]/scale),q[3]/scale,q[4]/scale,Math.log(q[5]/scale)];
 const decode=p=>[Math.exp(p[0])*scale,p[1]*scale,Math.exp(p[2])*scale,p[3]*scale,p[4]*scale,Math.exp(p[5])*scale];
 function residual(p){let q=decode(p);if(!valid(q)||q.some(x=>Math.abs(x)>1e8*scale))return null;let m=metrics(q).values;let r=constraints.map(c=>c.key.startsWith('a:')?(m[c.key]-c.target)/60:Math.log(m[c.key]/c.target));return r.every(Number.isFinite)?r:null;}
 function jac(p,r){return r.map(()=>Array(6).fill(0)).map((row,i)=>row);}
 function jacobian(p,r){let j=jac(p,r);for(let k=0;k<6;k++){let z=[...p],eps=1e-5*(1+Math.abs(p[k]));z[k]+=eps;let rr=residual(z);if(!rr)return null;for(let i=0;i<r.length;i++)j[i][k]=(rr[i]-r[i])/eps;}return j;}
 const energy=r=>r.reduce((s,v)=>s+v*v,0);
 let seeds=[encode(initial),encode([scale,scale/2,scale*Math.sqrt(3)/2,scale/2,scale*Math.sqrt(3)/6,scale*Math.sqrt(2/3)]),encode([scale,0,scale,0,0,scale]),encode([scale,.2*scale,.7*scale,1.5*scale,-.4*scale,.8*scale])];
 let best=null;
 for(let seed of seeds){let p=[...seed],r=residual(p),lambda=.001;if(!r)continue;
  for(let step=0;step<260;step++){
   let e=energy(r);if(!best||e<best.error)best={p:[...p],error:e};if(Math.max(...r.map(Math.abs))<2e-9)break;
   let j=jacobian(p,r);if(!j)break;let a=Array.from({length:6},()=>Array(6).fill(0)),b=Array(6).fill(0);
   for(let row=0;row<r.length;row++)for(let k=0;k<6;k++){b[k]-=j[row][k]*r[row];for(let l=0;l<6;l++)a[k][l]+=j[row][k]*j[row][l];}
   for(let k=0;k<6;k++)a[k][k]+=lambda*(a[k][k]+1e-4);
   let d=solveLinear(a,b);if(!d)break;let max=Math.max(...d.map(Math.abs));if(max>2)d=d.map(x=>2*x/max);
   let np=p.map((x,k)=>x+d[k]);np[0]=clamp(np[0],-16,16);np[2]=clamp(np[2],-16,16);np[5]=clamp(np[5],-16,16);
   let nr=residual(np);if(nr&&energy(nr)<e){p=np;r=nr;lambda=Math.max(1e-10,lambda/3);}else lambda=Math.min(1e12,lambda*5);if(lambda>=1e12)break;
  }
  if(best&&best.error<1e-16)break;
 }
 if(!best)throw Error('条件を満たす形を計算できませんでした。');
 let q=decode(best.p),r=residual(best.p),j=jacobian(best.p,r),basis=[];
 for(const row of j||[]){let v=[...row];for(let b of basis){let s=V.dot(v,b);v=v.map((x,k)=>x-s*b[k]);}let n=V.norm(v);if(n>1e-5)basis.push(v.map(x=>x/n));}
 let m=metrics(q).values,checks=constraints.map(c=>({...c,actual:m[c.key],error:c.key.startsWith('a:')?Math.abs(m[c.key]-c.target):Math.abs(m[c.key]-c.target)/c.target}));
 let satisfied=checks.every(c=>c.error<(c.key.startsWith('a:')?.002:.00002));
 return {q,satisfied,rank:basis.length,checks,error:best.error};
}
function name(key){if(key==='volume')return '体積';const [type,f,v]=key.split(':');return type==='e'?f:type==='s'?'面 '+f+' の面積':type==='h'?opposite[f]+' から面 '+f+' への高さ':'∠'+f.split('').filter(x=>x!==v)[0]+v+f.split('').filter(x=>x!==v)[1]+'（面 '+f+'）';}
return {V,clamp,faces,edges,opposite,parse,vertices,valid,metrics,fromEdges,baseShape,footPoint,solve,name};
});
