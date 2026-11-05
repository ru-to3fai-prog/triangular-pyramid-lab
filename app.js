(function(){
'use strict';
const T=window.Tetra,V=T.V,$=id=>document.getElementById(id),all=sel=>[...document.querySelectorAll(sel)];
const canvas=$('scene'),ctx=canvas.getContext('2d');
let q=[6,3,3*Math.sqrt(3),3,Math.sqrt(3),2*Math.sqrt(6)],data=T.metrics(q),mode='basic',focus='ABC',highlight=null;
let yaw=-.65,pitch=.46,zoom=1,auto=false,raf=0,lastFrame=0,W=700,H=470,DPR=1,projection,hitFaces=[];
let pointers=new Map(),pointerStart=null,dragged=false,pinchStart=null,labelBoxes=[];
const fmt=(n,d=3)=>Number.isFinite(n)?Number(n.toFixed(d)).toLocaleString('en-US',{maximumFractionDigits:d}):'—';
const raw=n=>Number(n.toPrecision(11)).toString();
const shown=n=>$('hideNumbers').checked?'?':fmt(n);
const positive=(id,label)=>{let n=T.parse($(id).value);if(!(n>0))throw Error(label+' は正の値を入力してください。');return n;};
function status(text,type='info'){$('status').textContent=text;$('status').className='status '+type;}
function guard(fn){try{fn();}catch(e){status(e.message,'error');}}
function field(id,label,value){return '<label class="field"><span>'+label+'</span><input id="'+id+'" value="'+value+'" inputmode="decimal" autocomplete="off"></label>';}
function renderBaseInputs(){let m=data.values,baseMode=$('baseMode').value;
 if(baseMode==='sss')$('baseInputs').innerHTML=field('baseA','辺 AB',raw(m['e:AB']))+field('baseB','辺 CA',raw(m['e:CA']))+field('baseC','辺 BC',raw(m['e:BC']));
 else if(baseMode==='area')$('baseInputs').innerHTML=field('baseA','辺 AB',raw(m['e:AB']))+field('baseB','面 ABC の面積',raw(m['s:ABC']))+field('baseC','∠BAC（度）',raw(m['a:ABC:A']));
 else $('baseInputs').innerHTML=field('baseA','辺 AB',raw(m['e:AB']))+field('baseB','辺 CA',raw(m['e:CA']))+field('baseC','∠BAC（度）',raw(m['a:ABC:A']));
}
function syncBasic(){renderBaseInputs();let b=data.detail.ABC.bary;let nearly=(a,b)=>Math.abs(a-b)<1e-7;
 $('footMode').value=nearly(b[0],1/3)&&nearly(b[1],1/3)?'centroid':nearly(b[1],0)&&nearly(b[2],0)?'vertex':'custom';
 $('footR').value=raw(b[1]);$('footS').value=raw(b[2]);$('footCustom').hidden=$('footMode').value!=='custom';
 $('apexInput').value=raw(data.values[$('apexMode').value==='height'?'h:ABC':'volume']);
}
function buildEdgeInputs(){for(const [id,es]of [['baseEdgesInputs',['AB','BC','CA']],['apexEdgesInputs',['PA','PB','PC']]])$(id).innerHTML=es.map(e=>field('edge_'+e,e,'6')).join('');}
function constraintLabel(key){let [type,f,v]=key.split(':');if(type==='h')return T.opposite[f]+' → 面 '+f+' の高さ';if(type==='a'){let other=f.split('').filter(x=>x!==v);return '∠'+other[0]+v+other[1];}if(type==='s')return '面 '+f+' の面積';return key==='volume'?'体積 V':'辺 '+f;}
function createConstraints(){let groups=[['6本の辺',T.edges.map(e=>'e:'+e),true],...T.faces.map(f=>['面 '+f+' の角度',f.split('').map(v=>'a:'+f+':'+v),false]),['頂点から面への高さ',T.faces.map(f=>'h:'+f),false],['面の面積',T.faces.map(f=>'s:'+f),false],['体積',['volume'],false]];
 $('constraintGroups').innerHTML=groups.map(([label,keys,open])=>'<details class="constraint-group" '+(open?'open':'')+'><summary>'+label+'</summary><div>'+keys.map(key=>{let id=key.replace(/:/g,'_');return '<div class="condition-row"><input type="checkbox" id="check_'+id+'" data-key="'+key+'" aria-label="'+T.name(key)+'を指定"><label for="check_'+id+'">'+constraintLabel(key)+'</label><input id="value_'+id+'" data-target="'+key+'" value="'+raw(data.values[key])+'" disabled inputmode="decimal" aria-label="'+T.name(key)+'の指定値"></div>';}).join('')+'</div></details>').join('');
 all('[data-key]').forEach(el=>el.addEventListener('change',()=>{$('value_'+el.dataset.key.replace(/:/g,'_')).disabled=!el.checked;updateConstraintCount();}));
}
function updateConstraintCount(){$('constraintCount').textContent=all('[data-key]:checked').length+' 個の条件を指定';}
function syncInputs(preserveBasic=false){if(!preserveBasic)syncBasic();for(const e of T.edges)$('edge_'+e).value=raw(data.values['e:'+e]);for(const el of all('[data-target]')){let c=$('check_'+el.dataset.target.replace(/:/g,'_'));if(!c.checked)el.value=raw(data.values[el.dataset.target]);}}
function setShape(next,label,preserveBasic=false){if(!T.valid(next))throw Error('大きさが正の三角錐になる条件を入力してください。');q=[...next];data=T.metrics(q);highlight=null;if(label)$('viewBadge').textContent=label;syncInputs(preserveBasic);refreshMeasures();requestDraw();}
function measureBtn(key,label,value){return '<button class="measure-btn '+(highlight===key?'selected':'')+'" data-measure="'+key+'"><span>'+label+'</span><b>'+shown(value)+(key.startsWith('a:')&&!$('hideNumbers').checked?'°':'')+'</b></button>';}
function refreshMeasures(){let m=data.values;
 $('areaLabel').textContent='底面 '+focus+' の面積';$('heightLabel').textContent='高さ '+T.opposite[focus]+'H';$('areaValue').textContent=shown(m['s:'+focus]);$('heightValue').textContent=shown(m['h:'+focus]);$('volumeValue').textContent=shown(m.volume);
 $('formulaText').textContent=$('hideNumbers').checked?'底面積 S × 高さ h ÷ 3。底面を変えても体積は同じ。':fmt(m['s:'+focus])+' × '+fmt(m['h:'+focus])+' ÷ 3 ≈ '+fmt(m.volume)+'　（計算は丸める前の値を使用）';
 $('sceneMessage').textContent=$('showHeight').checked?(data.detail[focus].inside?'H は頂点 '+T.opposite[focus]+' から面 '+focus+' に下ろした垂線の足':'垂線の足 H は、三角形 '+focus+' の外側にあります。'):'';
 $('edgeMeasures').innerHTML=T.edges.map(e=>measureBtn('e:'+e,e,m['e:'+e])).join('');
 $('faceMeasures').innerHTML='<div class="face-row face-head"><span>面</span><span>面積</span><span>対頂点からの高さ</span></div>'+T.faces.map(f=>'<div class="face-row"><span>'+f+'</span>'+measureBtn('s:'+f,'S',m['s:'+f])+measureBtn('h:'+f,T.opposite[f]+'H',m['h:'+f])+'</div>').join('');
 let f=$('angleFace').value;$('angleMeasures').innerHTML=f.split('').map(v=>{let other=f.split('').filter(x=>x!==v);return measureBtn('a:'+f+':'+v,'∠'+other[0]+v+other[1],m['a:'+f+':'+v]);}).join('');
 all('[data-measure]').forEach(b=>b.addEventListener('click',()=>{highlight=highlight===b.dataset.measure?null:b.dataset.measure;if(highlight?.startsWith('h:')||highlight?.startsWith('s:')){focus=highlight.split(':')[1];$('focusFace').value=focus;if(highlight.startsWith('h:'))$('showHeight').checked=true;}refreshMeasures();requestDraw();}));
}
function basicApply(){let base=T.baseShape($('baseMode').value,positive('baseA','辺 AB'),positive('baseB','2つ目の値'),positive('baseC','3つ目の値')),foot=T.footPoint(base,$('footMode').value,T.parse($('footR').value),T.parse($('footS').value)),v=positive('apexInput',$('apexMode').value==='height'?'高さ':'体積'),h=$('apexMode').value==='height'?v:6*v/(base[0]*base[2]);
 setShape([...base,...foot,h],'底面と'+($('apexMode').value==='height'?'高さ':'体積')+'から作った形',true);status('指定した条件で三角錐を作りました。','success');}
function edgesApply(){let edges={};for(const e of T.edges)edges[e]=positive('edge_'+e,'辺 '+e);setShape(T.fromEdges(edges),'6辺から作った形');status('6本の辺を満たす三角錐を作りました。','success');}
function solveApply(){guard(()=>{let constraints=all('[data-key]:checked').map(el=>({key:el.dataset.key,target:T.parse($('value_'+el.dataset.key.replace(/:/g,'_')).value)}));if(!constraints.length)throw Error('指定する条件にチェックを入れてください。');let button=$('solveConditions');button.disabled=true;button.firstChild.textContent='計算しています… ';status('条件を満たす形を計算しています。');
 setTimeout(()=>{try{let result=T.solve(constraints,q);$('solverChecks').innerHTML=result.checks.map(c=>'<div class="solver-check '+(c.error>(c.key.startsWith('a:')?.002:.00002)?'bad':'')+'"><span>'+constraintLabel(c.key)+'</span><span>指定 '+fmt(c.target)+' / 計算 '+fmt(c.actual)+'</span></div>').join('');
 if(result.satisfied){setShape(result.q,'指定条件を満たす形');status(result.rank<6?'条件を満たす一例を作りました。独立な条件は '+result.rank+' 個のため、形は一意に決まりません。':'指定した条件を満たす形を作りました。複数の形があり得る組合せもあります。','success');}
 else status('条件をすべて満たす形が見つかりませんでした。表示中の立体は変更していません。値の矛盾、条件の不足、または数値計算の限界を確認してください。','error');
 }catch(e){status(e.message,'error');}finally{button.disabled=false;button.innerHTML='条件を満たす形を探す <span>→</span>';}
 },30);
 });}
function applyPreset(key){let next;
 if(key==='right')next=[4,0,3,0,0,5];else if(key==='oblique')next=[6,1.5,4.5,1,1.2,5];else if(key==='outside')next=[6,2,4,7,3,4];else next=[6,3,3*Math.sqrt(3),3,Math.sqrt(3),2*Math.sqrt(6)];
 let labels={regular:'正四面体 · すべての辺が 6',right:'A で交わる3辺が互いに垂直',oblique:'斜めの三角錐',outside:'垂線の足が底面の外にある三角錐'};
 setShape(next,labels[key]);$('focusFace').value=focus='ABC';$('angleFace').value='ABC';$('showHeight').checked=true;zoom=1;yaw=-.65;pitch=.46;refreshMeasures();requestDraw();status('形を読み込みました。ドラッグで回してみましょう。');
}
// Orthographic camera. Depth increases toward the observer.
function basis(){return {right:[Math.cos(yaw),-Math.sin(yaw),0],down:[Math.sin(yaw)*Math.sin(pitch),Math.cos(yaw)*Math.sin(pitch),-Math.cos(pitch)],view:[Math.sin(yaw)*Math.cos(pitch),Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch)]};}
function cameraTo(direction){let n=V.norm(direction);if(n<1e-10)return;let d=V.mul(direction,1/n);pitch=Math.asin(T.clamp(d[2],-1,1));yaw=Math.atan2(d[0],d[1]);requestDraw();}
function selectedView(type){auto=false;$('autoRotate').setAttribute('aria-pressed','false');if(type==='default'){yaw=-.65;pitch=.46;zoom=1;}else{let d=data.detail[focus],normal=V.sub(d.top,d.foot);if(type==='top')cameraTo(normal);else{let f=focus,edge=V.sub(data.vertices[f[1]],data.vertices[f[0]]);cameraTo(V.cross(edge,normal));}}requestDraw();}
function requestDraw(){if(!raf)raf=requestAnimationFrame(draw);}
function poly(points){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();}
function line(a,b,color,width=1,dash=[]){ctx.beginPath();ctx.setLineDash(dash);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);}
function dot(p,r,color){ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
function label(text,p,color='#203d4b',size=12,bg=true,avoid=false){ctx.font=(size>12?'600 ':'500 ')+size+'px ui-monospace, Consolas, monospace';let w=ctx.measureText(text).width+12,h=size+8,x=p.x,y=p.y;
 if(avoid){let offsets=[[0,0],[0,-19],[0,19],[24,0],[-24,0],[0,-36]];for(let [dx,dy]of offsets){let rect={x:x+dx-w/2,y:y+dy-h/2,w,h};if(!labelBoxes.some(b=>rect.x<b.x+b.w&&rect.x+rect.w>b.x&&rect.y<b.y+b.h&&rect.y+rect.h>b.y)){x+=dx;y+=dy;break;}}}
 x=T.clamp(x,w/2+8,W-w/2-8);y=T.clamp(y,h/2+6,H-h/2-6);labelBoxes.push({x:x-w/2,y:y-h/2,w,h});
 if(bg){ctx.fillStyle='#fffffff0';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x-w/2,y-h/2,w,h,4);else ctx.rect(x-w/2,y-h/2,w,h);ctx.fill();}ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y+1);
}
function draw(timestamp){raf=0;if(auto){if(lastFrame)yaw+=(Math.min(timestamp-lastFrame,45)/1000)*.24;}lastFrame=timestamp;
 const rect=canvas.getBoundingClientRect();W=Math.max(1,rect.width);H=Math.max(1,rect.height);DPR=Math.min(window.devicePixelRatio||1,2);if(canvas.width!==Math.round(W*DPR)||canvas.height!==Math.round(H*DPR)){canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);}ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);labelBoxes=[];
 const p=data.vertices,foot=data.detail[focus].foot,hasHeight=$('showHeight').checked,points=Object.values(p).concat(hasHeight?[foot]:[]),center=points.reduce((sum,a)=>V.add(sum,V.mul(a,1/points.length)),[0,0,0]);let radius=Math.max(...points.map(a=>V.norm(V.sub(a,center)))),scale=Math.min(W*.37,H*.34)/Math.max(radius,1e-8)*zoom;
 const b=basis();projection=a=>{let d=V.sub(a,center);return {x:W/2+V.dot(d,b.right)*scale,y:H*.47+V.dot(d,b.down)*scale,depth:V.dot(d,b.view)};};
 // A light grid anchors the three-dimensional scene.
 const baseSpan=Math.max(q[0],Math.hypot(q[1],q[2]),q[5]),step=Math.pow(10,Math.floor(Math.log10(baseSpan/4))),gridStep=baseSpan/step>12?step*2:step;let range=4;
 for(let i=-range;i<=range;i++){let o=[center[0],center[1],0];line(projection([o[0]+i*gridStep,o[1]-range*gridStep,0]),projection([o[0]+i*gridStep,o[1]+range*gridStep,0]),'#dbe5e14d',.7);line(projection([o[0]-range*gridStep,o[1]+i*gridStep,0]),projection([o[0]+range*gridStep,o[1]+i*gridStep,0]),'#dbe5e14d',.7);}
 const faceColors={ABC:[52,153,135],PAB:[103,148,187],PBC:[185,159,113],PCA:[121,156,179]};let front={};
 let fs=T.faces.map(f=>{let a=p[f[0]],n=data.detail[f].normal,opp=p[T.opposite[f]];if(V.dot(n,V.sub(opp,a))>0)n=V.mul(n,-1);front[f]=V.dot(n,b.view)>1e-8;let ps=f.split('').map(v=>projection(p[v]));return {f,ps,depth:ps.reduce((s,v)=>s+v.depth,0)/3};}).sort((a,b)=>a.depth-b.depth);hitFaces=fs.filter(a=>front[a.f]);
 for(const {f,ps}of fs){if(!$('showFaces').checked&&highlight!=='s:'+f)continue;let selected=f===focus,c=selected?[32,149,132]:faceColors[f],alpha=highlight==='s:'+f?.47:selected?.26:.14;poly(ps);ctx.fillStyle='rgba('+c.join(',')+','+alpha+')';ctx.fill();}
 // Show extensions of the base plane when the perpendicular lands outside it.
 if(hasHeight&&!data.detail[focus].inside){for(const v of focus)line(projection(foot),projection(p[v]),'#569c8d80',1,[4,5]);}
 for(const e of T.edges){let adjacent=T.faces.filter(f=>f.includes(e[0])&&f.includes(e[1])),hidden=adjacent.every(f=>!front[f]),active=highlight==='e:'+e;line(projection(p[e[0]]),projection(p[e[1]]),active?'#d97f3e':hidden?'#6e909c':'#35576a',active?3.5:hidden?1.4:2,hidden?[5,5]:[]);}
 if(hasHeight){let detail=data.detail[focus],a=projection(detail.top),h=projection(foot),active=highlight==='h:'+focus;line(a,h,'#0f8b79',active?3.5:2,[6,4]);dot(h,3.5,'#0f8b79');
  let n=V.sub(detail.top,foot),nn=V.norm(n),u=V.sub(p[focus[1]],p[focus[0]]);u=V.mul(u,1/V.norm(u));let s=Math.min(radius*.12,nn*.2),r1=V.add(foot,V.mul(u,s)),r2=V.add(r1,V.mul(n,s/nn)),r3=V.add(foot,V.mul(n,s/nn));line(h,projection(r1),'#0f8b79',1.3);line(projection(r1),projection(r2),'#0f8b79',1.3);line(projection(r2),projection(r3),'#0f8b79',1.3);
  // In cases such as H=A, separate the two labels explicitly.
  let same=Object.entries(p).find(([v,pt])=>V.norm(V.sub(pt,foot))<1e-7*radius);if(!same)label('H',{x:h.x+13,y:h.y+13},'#0e7b6b',14,true,true);
  if(!$('hideNumbers').checked)label(T.opposite[focus]+'H = '+fmt(data.values['h:'+focus]),{x:(a.x+h.x)/2+20,y:(a.y+h.y)/2},'#0e7b6b',11,true,true);
 }
 for(const [v,pt]of Object.entries(p)){let s=projection(pt);dot(s,3.5,'#294759');let dx=s.x-W/2,dy=s.y-H*.47,n=Math.hypot(dx,dy)||1;let same=hasHeight&&V.norm(V.sub(pt,foot))<1e-7*radius;label(same?v+' = H':v,{x:s.x+dx/n*18,y:s.y+dy/n*18},'#203d4b',15,true,true);}
 if($('showEdges').checked&&!$('hideNumbers').checked){for(const e of T.edges){let a=projection(p[e[0]]),c=projection(p[e[1]]),x=(a.x+c.x)/2,y=(a.y+c.y)/2,dx=x-W/2,dy=y-H*.47,n=Math.hypot(dx,dy)||1;label(fmt(data.values['e:'+e]),{x:x+dx/n*13,y:y+dy/n*13},highlight==='e:'+e?'#bd6b32':'#536f7e',10,true,true);}}
 if(highlight?.startsWith('a:')){let [,f,v]=highlight.split(':'),other=f.split('').filter(x=>x!==v),origin=p[v],u=V.sub(p[other[0]],origin),vv=V.sub(p[other[1]],origin),lu=V.norm(u),lv=V.norm(vv);u=V.mul(u,1/lu);vv=V.mul(vv,1/lv);let theta=Math.acos(T.clamp(V.dot(u,vv),-1,1)),ortho=V.sub(vv,V.mul(u,Math.cos(theta))),on=V.norm(ortho);if(on>1e-8){ortho=V.mul(ortho,1/on);let r=Math.min(lu,lv)*.2,arc=[];for(let i=0;i<=28;i++){let t=theta*i/28;arc.push(projection(V.add(origin,V.add(V.mul(u,r*Math.cos(t)),V.mul(ortho,r*Math.sin(t))))));}for(let i=1;i<arc.length;i++)line(arc[i-1],arc[i],'#df874a',2.6);line(projection(origin),projection(p[other[0]]),'#df874a',2.4);line(projection(origin),projection(p[other[1]]),'#df874a',2.4);let lp=projection(V.add(origin,V.add(V.mul(u,r*1.55*Math.cos(theta/2)),V.mul(ortho,r*1.55*Math.sin(theta/2)))));label($('hideNumbers').checked?'?°':fmt(theta*180/Math.PI)+'°',lp,'#b96d36',12,true,true);}}
 if(auto)requestDraw();
}
function insidePolygon(p,vertices){let inside=false;for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){let a=vertices[i],b=vertices[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;}
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});pointerStart={x:e.clientX,y:e.clientY};dragged=false;if(pointers.size===2){let p=[...pointers.values()];pinchStart={dist:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),zoom};}auto=false;$('autoRotate').setAttribute('aria-pressed','false');});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;let old=pointers.get(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>4)dragged=true;if(pointers.size===2){let ps=[...pointers.values()];if(pinchStart)zoom=T.clamp(pinchStart.zoom*Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y)/Math.max(pinchStart.dist,1),.25,4);}else if(pointers.size===1){yaw+=(e.clientX-old.x)*.009;pitch=T.clamp(pitch+(e.clientY-old.y)*.008,-Math.PI/2+.005,Math.PI/2-.005);}requestDraw();});
function pointerEnd(e){let wasMulti=pointers.size>1;if(!dragged&&!wasMulti&&e.type==='pointerup'){let rect=canvas.getBoundingClientRect(),hit=hitFaces.slice().reverse().find(f=>insidePolygon({x:e.clientX-rect.left,y:e.clientY-rect.top},f.ps));if(hit){focus=hit.f;$('focusFace').value=focus;highlight='s:'+focus;refreshMeasures();requestDraw();}}pointers.delete(e.pointerId);pinchStart=null;dragged=true;}
canvas.addEventListener('pointerup',pointerEnd);canvas.addEventListener('pointercancel',pointerEnd);
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=T.clamp(zoom*Math.exp(-e.deltaY*.001),.25,4);requestDraw();},{passive:false});
canvas.addEventListener('keydown',e=>{let used=true;if(e.key==='ArrowLeft')yaw-=.12;else if(e.key==='ArrowRight')yaw+=.12;else if(e.key==='ArrowUp')pitch=T.clamp(pitch-.12,-1.56,1.56);else if(e.key==='ArrowDown')pitch=T.clamp(pitch+.12,-1.56,1.56);else if(e.key==='+'||e.key==='=')zoom=T.clamp(zoom*1.15,.25,4);else if(e.key==='-')zoom=T.clamp(zoom/1.15,.25,4);else used=false;if(used){e.preventDefault();requestDraw();}});
all('[data-view]').forEach(el=>el.addEventListener('click',()=>selectedView(el.dataset.view)));
$('autoRotate').addEventListener('click',()=>{auto=!auto;$('autoRotate').setAttribute('aria-pressed',String(auto));lastFrame=0;requestDraw();});$('zoomIn').addEventListener('click',()=>{zoom=T.clamp(zoom*1.2,.25,4);requestDraw();});$('zoomOut').addEventListener('click',()=>{zoom=T.clamp(zoom/1.2,.25,4);requestDraw();});$('viewReset').addEventListener('click',()=>selectedView('default'));
$('focusFace').addEventListener('change',()=>{focus=$('focusFace').value;highlight=null;refreshMeasures();requestDraw();});$('angleFace').addEventListener('change',refreshMeasures);for(const id of ['showHeight','showEdges','showFaces','hideNumbers'])$(id).addEventListener('change',()=>{refreshMeasures();requestDraw();});
all('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;for(const tab of all('[data-mode]'))tab.setAttribute('aria-selected',String(tab===b));for(const m of ['basic','edges','constraints'])$(m+'Panel').hidden=m!==mode;status(mode==='constraints'?'指定する条件だけにチェックを入れてください。':mode==='edges'?'6本の辺の長さを入力してください。':'底面と垂線の足、そして高さまたは体積を指定できます。');}));
$('baseMode').addEventListener('change',renderBaseInputs);$('footMode').addEventListener('change',()=>{$('footCustom').hidden=$('footMode').value!=='custom';});$('apexMode').addEventListener('change',()=>{let height=$('apexMode').value==='height';$('apexInputLabel').textContent=height?'高さ PH':'体積 V';$('apexInput').value=raw(data.values[height?'h:ABC':'volume']);});$('applyBasic').addEventListener('click',()=>guard(basicApply));$('applyEdges').addEventListener('click',()=>guard(edgesApply));$('solveConditions').addEventListener('click',solveApply);
$('clearConstraints').addEventListener('click',()=>{for(const el of all('[data-key]')){el.checked=false;$('value_'+el.dataset.key.replace(/:/g,'_')).disabled=true;}$('solverChecks').innerHTML='';updateConstraintCount();});
$('preset').addEventListener('change',()=>applyPreset($('preset').value));$('resetAll').addEventListener('click',()=>{$('preset').value='regular';applyPreset('regular');});$('helpBtn').addEventListener('click',()=>$('helpDialog').showModal());$('closeHelp').addEventListener('click',()=>$('helpDialog').close());$('helpDialog').addEventListener('click',e=>{if(e.target===$('helpDialog')){let r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
$('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.querySelector('.viewer-card').requestFullscreen)await document.querySelector('.viewer-card').requestFullscreen();else{document.querySelector('.viewer-card').scrollIntoView({behavior:'smooth'});status('このブラウザでは全画面表示を使用できません。','info');}}catch(e){status('この環境では全画面表示を使用できません。','info');}});
$('download').addEventListener('click',async()=>{let button=$('download');button.disabled=true;try{let text=window.TETRA_OFFLINE_SOURCE;if(!text){const responses=await Promise.all(['index.html','style.css','geometry.js','app.js'].map(f=>fetch(new URL(f,location.href))));if(responses.some(r=>!r.ok))throw Error('読み込みに失敗');let [html,css,geom,app]=await Promise.all(responses.map(r=>r.text()));const endScript='</scr'+'ipt>';html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>').replace('<script src="geometry.js">'+endScript+'<script src="app.js">'+endScript,'<script>window.TETRA_IS_OFFLINE=true;'+geom+endScript+'<script>'+app+endScript);text=html;}
 const blob=new Blob([text],{type:'text/html;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='三角錐ラボ_オフライン.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);status('オフライン版を保存しました。HTMLファイルをブラウザで開いて使えます。','success');
 }catch(e){status('保存できませんでした。オンライン版を開き直してお試しください。','error');}finally{button.disabled=false;}});
window.addEventListener('resize',requestDraw);document.addEventListener('visibilitychange',()=>{if(document.hidden){auto=false;$('autoRotate').setAttribute('aria-pressed','false');}});if(typeof ResizeObserver!=='undefined')new ResizeObserver(requestDraw).observe($('canvasWrap'));
if(window.TETRA_IS_OFFLINE){$('download').textContent='オフライン版';$('download').disabled=true;}
buildEdgeInputs();renderBaseInputs();createConstraints();syncInputs();refreshMeasures();$('viewBadge').textContent='正四面体 · すべての辺が 6';requestDraw();
// A small, read-only inspection API also permits non-browser validation.
window.TetraLab={getState:()=>({q:[...q],focus,mode,values:{...data.values}})};
})();
