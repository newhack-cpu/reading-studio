'use strict';
window.Morning=(()=>{
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ymd=(n=Date.now())=>new Date(n+28800000).toISOString().slice(0,10);
const stages=['exposure','day1','day7'],sn=['初学','隔日','第七天'],labels=['旧词回忆','词块搭配','短句精读','遮住复述'];
const profiles={15:[6,4,3,2],30:[10,10,7,3]};
let env,dlg,bag,s,stamp=0,visible=false,last=null,running=false,warn='',guess='',spoken=false,info=null,clockId,phase=0;
const dayKey=()=> 'morning443.'+ymd();
const button=(k,t,z='')=>'<button type="button" data-mr="'+k+'" class="'+z+'">'+esc(t)+'</button>';
function seen(id,stage,sense){
 if(!env||!id||!['day1','day7'].includes(stage))return false;
 const target=String(id),n=stages.indexOf(stage);
 for(const [key,draft] of Object.entries(env.hub()?.drafts||{})){
  if(!key.startsWith('morning443.')||!draft?.text?.includes(target))continue;
  try{const d=JSON.parse(draft.text);if(d.rot?.[target]===n&&d.senses?.[target]===sense)return true}catch{}
 }
 return false;
}
function prefer(index,model){
 if(!local||index?.planVersion===local.planVersion)return index;
 if(index?.visibility==='private' && index?.planVersion && !/^0315-r2-v1(?:\.[0-6])?$/.test(index.planVersion))return index;
 return model.validateCourseIndex(local);
}
const local=window.WinterPrivateIndex||null;
const lab=window.EnglishLab445;
let library=false, lessonId=null, explained=false, thought='';
function resetLesson(){lessonId=null;explained=false;thought=''}
function selectedLesson(){return lessonId??lab.recommended(env.hub(),ymd())}
function lesson(){return lab.render(env.hub(),ymd(),selectedLesson(),explained,thought)}
let recommended=30;
function banner(activeDay){
 const d=ymd(),today=activeDay||local?.days?.find(x=>x.date===d);
 if(today?.dayType==='rest'||today?.dayType==='finals'&&!today.morningVocabMinutes)return '';
 const min=recommended=today?.morningVocabMinutes||30;
 let record;try{record=JSON.parse(env?.hub()?.drafts?.[dayKey()]?.text||'null')}catch{}
 const caption=record?.done==='timeout'?'时间已到，今天不加量':record?'可从上次停点继续':'先想词义，再看原句';
 return '<aside class="mr-banner"><div><strong>英语晨读　'+min+' 分钟</strong><small>'+caption+'</small><small>'+esc(lab.status(env?.hub?.(),d))+'</small></div><div class="el-go">'+button('open',record?.done==='timeout'?'查看小结':record?'继续晨读':'进入晨读','prime')+button('library','语法选课')+'</div></aside>';
}
function prepare(){
 if(bag)return;
 const pool=new Set(window.studyDeck.collections.kaoyan.map(String));
 bag=new Map(window.studyDeck.words.filter(w=>pool.has(String(w.id))).map(w=>[String(w.id),w]));
}
function pull(){
 const raw=env.hub().drafts?.[dayKey()];
 let old;try{old=JSON.parse(raw?.text||'null')}catch{}
 if(old?.day===ymd()&&[15,30].includes(old.minutes)&&Array.isArray(old.ids)&&old.ids.length&&old.ids.every(id=>bag.has(id))&&Number.isInteger(old.p)&&old.p>=0&&old.p<4&&Array.isArray(old.spent)&&old.spent.length===4&&old.spent.every(n=>Number.isFinite(n)&&n>=0)&&Number.isInteger(old.i)&&old.i>=0&&old.i<old.ids.length&&old.stats?.length===4)return old;
 return null;
}
function store(){
 if(!s||s.day!==ymd())return;
 s.shown=visible;const h=env.hub();h.drafts||={};
 const k=dayKey(),old=h.drafts[k]||{},txt=JSON.stringify(s);
 if((old.updatedAt||0)>(env.rev||0)&&old.text!==txt){running=false;warn='另一端的进度已更新。请关闭后重新打开，从已合并的记录继续。';return}
 if(txt.length>4000){warn='进度较长，请留在本机继续。';return}
 if(txt===old.text)return;
 env.rev=Math.max(Date.now(),Number(old.updatedAt||0)+1);
 h.drafts[k]={...old,draftKey:k,taskId:k,text:txt,device:env.device(),updatedAt:env.rev};
 if(env.save()===false)warn='保存失败，先保留本页，检查本机空间。';
}
function classify(id,data){
 const ev=data.events||[],e=ev[id],c=data.cards[id]||{},g=Number(e?.g||c.history?.recent?.at(-1)?.g||0);
 if(e?.k==='quiz'&&e.g===1||e?.grader==='objective'&&(e.correct===false||g===1))return '客观错误';
 if(g===1)return '未想起';if(g===2)return '费力';if(data.low.has(id))return '曾低评';
 return c.due&&c.due<=Date.now()?'已到期':c.history?'旧词':'原句练习';
}
function choose(data){
 const rank={'客观错误':0,'未想起':1,'费力':2,'曾低评':3,'已到期':4,'旧词':5,'原句练习':6};
 const order=(a,b)=>rank[classify(a,data)]-rank[classify(b,data)]||(data.cards[a]?.due||0)-(data.cards[b]?.due||0);
 const due=data.due.filter(id=>bag.has(id)).sort(order);
 const weak=Object.keys(data.cards).filter(k=>bag.has(k)).sort(order);
 const featured=[...bag.keys()];
 let offset=Math.floor((Date.now()+28800000)/86400000)%featured.length;
 const starter=Object.keys(window.EnglishData445.patterns).map(key=>'w:'+key).filter(k=>bag.has(k));
 const cold=starter.length?starter[Math.floor((Date.now()+28800000)/86400000)%starter.length]:featured[offset];
 const ids=[...new Set([...due,...weak,cold,...featured.slice(offset),...featured.slice(0,offset),...bag.keys()])].slice(0,24);
 return {ids,due:due.length};
}
function data(cards,ev,due=[],queue={},low=[]){
 const events={},weak=new Set(low);
 for(const x of ev||[]){if(!x?.w)continue;if((x.t||0)>=(events[x.w]?.t||0))events[x.w]=x;if(x.g===1||x.g===2)weak.add(x.w)}
 return {cards,events,due:due.map(String),queue,low:weak};
}
function prompt(id){
 const w=bag.get(id),v=window.VocabVerifyEngine;
 const seed=v.getSingleSensePrompt(w,null,'exposure');
 const q=Object.values(info.queue||{}).find(o=>String(o?.wordId)===id&&o.senseId===seed.senseId&&['due','pending'].includes(o.status)&&o.dueDateYmd<=s.day&&stages.includes(o.stage));
 const start=info.cards[id]?.history?.firstSeen||info.cards[id]?.fsrs?.lastReview||0;
 const elapsed=start?Math.floor(Date.parse(s.day)/86400000)-Math.floor(Date.parse(ymd(start))/86400000):0;
 let st=q?stages.indexOf(q.stage):elapsed>=7?2:elapsed>=1?1:0;
 if(s.rot[id]!=null)st=s.rot[id];else s.rot[id]=st;
 let pack=st?v.getSingleSensePrompt(w,seed.senseId,stages[st]):seed;
 if(pack.senseId!==seed.senseId||pack.postReveal.meaningZh!==seed.postReveal.meaningZh){pack=seed;st=0}
 s.senses||={};s.senses[id]=pack.senseId;const en=pack.preReveal.sentenceEn,zh=pack.postReveal.sentenceZh,word=w.word;
 const match=lab.locate(w,pack),r=match?.entry;
 const a=r?[word,r[2],r[3],r[5]]:null;
 return {id,word,st,en,zh,meaning:pack.postReveal.meaningZh,cloze:pack.preReveal.clozePrompt,a,match};
}
function highlight(t,part){return lab.mark(t,part)}
function paint(){
 if(!dlg?.open)return;
 const begin='<div class="mbar"><b>英语晨读</b>'+button('close','关闭')+'</div>';
 dlg.classList.toggle('el-library',library);
 if(library){
  dlg.innerHTML='<div class="mbar"><b>语法进阶 · 选课与回看</b>'+button('close','关闭')+'</div>'+lesson()+'<p class="micro">先独立断句翻译，再核对。回看不计时，不改变词卡评分。'+esc(warn)+'</p>';return;
 }
 const storage='<p class="micro">离线可用 · 进度随原学习草稿保存。两端均更新并完成原同步后再接续，请勿同时操作。'+esc(warn)+'</p>';
 if(!s){
 const r=choose(info),min=recommended;
 dlg.innerHTML=begin+'<h2>从回忆开始</h2><p>'+(r.due?'本轮可选到期词 '+r.due+' 张，优先复习。':'当前配额内没有到期词。可用旧词或原句练习，不改复习间隔。')+'</p><div class="mr-plans">'+[15,30].map(n=>button('go'+n,(n===min?'今日 · ':'')+(n===15?'期末简版　15 分':'常规版　30 分'),n===min?'prime':'')).join('')+'</div><p>旧词 → 搭配 → 短句 → 遮住复述</p><p>15 分按 6 / 4 / 3 / 2 分配，30 分按 10 / 10 / 7 / 3 分配。到点停，积压不加倍。</p>'+storage;return;
 }
 const menu=labels.map((name,i)=>'<div class="'+(i===s.p?'on':'')+'">'+name+'<br>'+profiles[s.minutes][i]+' 分</div>').join('');
 const top=begin+'<div class="phases">'+menu+'</div><div class="mbar"><b id="mr-clock"></b>'+(!s.done?button('pause',running?'暂停':'继续晨读'):'')+'</div>';
 const undo=last?button('undo','撤销刚才的评分'):'';
 if(s.done||!running){
 dlg.innerHTML=top+'<h2>'+(s.done?(s.done==='timeout'?'时间到，今天停在这里':'这次已结束'):'停在'+labels[s.p])+'</h2><p>已用 '+Math.floor(s.spent.reduce((a,b)=>a+b,0)/60000)+' 分钟。实际自评 '+s.stats.reduce((a,b)=>a+b,0)+' 次。未完成部分不扣分。</p><p>未想起 '+s.stats[0]+'　费力 '+s.stats[1]+'　想起 '+s.stats[2]+'　轻松 '+s.stats[3]+'</p>'+undo+(s.done==='early'?button('resume','用剩余时间继续','prime'):'')+(!s.done?button('end','提前结束'):'')+storage;clock();return;
 }
 const p=prompt(s.ids[s.i]),due=s.p===0&&info.due.includes(p.id)&&!s.rated.includes(p.id);
 const target=esc(p.word),answer=esc(p.meaning),chunk=p.a;
 const todo=['先说出重点义。只觉得眼熟就选「仅认得」。','遮住词块，补全原句后朗读，再替换一个成分。','先独立翻译，指出主语和完整谓语。','合上提示，说出本句意思并口头复述。'][s.p];
 const hideChunk=!!(chunk&&!p.match.entry[7]&&chunk[1].length<p.en.length*.82);
 const masked=hideChunk?lab.mask(p.en,[chunk[1]])||p.cloze:p.cloze;
 let question=s.p===0?'<h2 lang="en">'+target+'</h2><p class="sentence">'+esc(p.en)+'</p>':s.p===1?'<p class="sentence">'+esc(masked)+'</p><p>'+esc(hideChunk?chunk[2]:p.zh)+'</p>':s.p===2?'<p class="sentence">'+esc(p.en)+'</p>':'<p>'+esc(p.zh)+'</p>';
 let explanation='<h2>'+target+'　'+answer+'</h2><p class="sentence">'+highlight(p.en,chunk?.[1])+'</p><p>'+esc(p.zh)+'</p>';
 if(p.match)explanation+=lab.breakdown(p.match,'morning');
 else if(s.p===1||s.p===2)explanation+='<div class="box">这句只作原句回忆。核对重点义，再朗读一遍。</div>';
 let options=button('next',s.p===3?'复述后下一句':'下一张','prime');
 if(due&&spoken&&(guess==='miss'||guess==='familiar'))options='<p>看后才认识，不算主动想起。可按未想起自评或跳过。</p>'+button('rate1','未想起 · 记入复习')+button('next','不评分');else if(due&&spoken)options='<p>以下是自评，影响本词复习间隔。</p><div class="grades">'+['未想起','费力','想起','轻松'].map((x,i)=>button('rate'+(i+1),x)).join('')+'</div>'+button('next','跳过，不评分');
 const pre=(s.p===0?button('recall','已独立回忆，核对','prime')+button('familiar','仅认得，先核对'):button('reveal','已尝试，查看原句','prime'));
 const body='<div><small>'+sn[p.st]+'语境　·　'+esc(classify(p.id,info))+'　·　'+(due?'到期自评':'辅助练习，不改间隔')+'</small><p>'+todo+'</p>'+(visible?explanation:question)+'<div class="actions">'+(visible?options+button('hide','遮住再想')+button('speak','朗读原句'):pre)+(!visible&&s.p===0?button('miss','没想起，核对'):'')+'</div></div>';
 dlg.innerHTML=top+'<div class="mr-content">'+body+(s.p===2?lesson():'')+'</div><div class="last">'+undo+button('advance',s.p===3?'本次结束':'进入'+labels[s.p+1])+button('end','提前结束')+'</div>'+storage;
 clock();
}

function left(){return profiles[s.minutes][s.p]*60000-s.spent[s.p]}
function clock(){
 const e=dlg.querySelector('#mr-clock');if(!e)return;
 const n=Math.max(0,Math.ceil(left()/1000));e.textContent=s.done?'已停表':labels[s.p]+'　'+Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
}
function reset(){visible=false;spoken=false;guess='';s.explained=false;s.shown=false}
function nextPhase(){
 if(s.p===3){running=false;s.done='timeout';reset()}else{s.p++;s.i=0;reset()}
}
function tick(){
 if(!dlg?.open)return false;
 if(s&&s.day!==ymd()){resetLesson();running=false;s=null;last=null;warn='已跨日，重新选择今天的时长。';info=env.snapshot();paint();return true}
 if(!s||!running)return false;
 const now=Date.now();let delta=Math.max(0,now-stamp);stamp=now;const before=s.p;
 while(delta>0&&!s.done){const t=Math.min(delta,Math.max(0,left()));s.spent[s.p]+=t;delta-=t;if(left()<=0)nextPhase()}
 if(s.done||s.p!==before){paint();store();return true}
 clock();return false;
}
function pause(){tick();running=false;store()}
function close(){thought='';pause();clearInterval(clockId);dlg.close();dlg.replaceChildren();if('speechSynthesis'in window)speechSynthesis.cancel();env.refresh?.()}
function open(asLibrary=false){
 if(!env||dlg?.open)return;
 library=asLibrary===true;resetLesson();
 prepare();info=env.snapshot();s=library?null:pull();env.rev=env.hub().drafts?.[dayKey()]?.updatedAt||0;
 running=false;warn='';last=null;visible=!!s?.shown;spoken=false;
 if(!dlg){
  dlg=document.createElement('dialog');dlg.className='mr443';document.body.append(dlg);
  dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
  dlg.addEventListener('keydown',e=>e.stopPropagation());
  dlg.addEventListener('click',click);
  dlg.addEventListener('input',e=>{if(e.target.matches('.el-think'))thought=e.target.value.slice(0,240)});
  dlg.addEventListener('change',e=>{
   if(!e.target.matches('[data-el-select]'))return;
   const index=Number(e.target.value);if(tick())return;
   if(!Number.isInteger(index)||index<0||index>=window.EnglishData445.lessons.length)return;
   lessonId=index;explained=false;thought='';paint();dlg.querySelector('.el-grammar')?.scrollIntoView({block:'nearest'});
  });
 }
 dlg.showModal();paint();dlg.scrollTop=0;clockId=setInterval(()=>{if(tick()||!running)return;if(Date.now()-phase>15000){phase=Date.now();store()}},500)
}
function click(e){
 e.stopPropagation();
 const k=e.target.closest('[data-mr]')?.dataset.mr;
 if(!k)return;
 if(k==='close'){close();return}
 if(tick())return;
 if((library||s?.p===2&&running)&&['grammar','finish-lesson','back-lesson'].includes(k)){
  if(k==='grammar')explained=!explained;
  else if(k==='back-lesson')resetLesson();
  else if(explained){warn=lab.finish(env,ymd(),selectedLesson())?'':'当前进度已变化或未保存，重新打开后再核对。'}
  paint();return;
 }
 if(library)return;
 if(!s){
  if(!['go15','go30'].includes(k))return;
  const pick=choose(info);
  s={day:ymd(),minutes:Number(k.slice(2)),ids:pick.ids,p:0,i:0,spent:[0,0,0,0],stats:[0,0,0,0],rated:[],rot:{},shown:false};
  running=true;stamp=Date.now();reset();
 }else if(k==='pause'||k==='resume'){
  if(s.done==='timeout')return;
  s.done='';running=!running;stamp=Date.now();
 }else if(k==='end'){running=false;s.done='early'}
 else if(k==='undo'&&last){
  if(env.undo(last.ev)){s.stats[last.g-1]--;s.rated=s.rated.filter(x=>x!==last.id);if(s.p===0){s.i=last.i;visible=true;spoken=true}info=env.snapshot();warn='已撤销刚才的自评。'}else warn='记录发生变化，无法安全撤销。';
  last=null;
 }else if(running){
  const id=s.ids[s.i];
  if(k==='speak'){
   const msg=prompt(id).en;
   try{const u=new SpeechSynthesisUtterance(msg);u.lang='en-US';u.onerror=()=>{warn='此设备没有可用语音，请自行朗读。';paint()};speechSynthesis.cancel();speechSynthesis.speak(u)}catch{warn='当前没有可用语音，请自行朗读。';paint()}return
  }
  if(k==='advance'){if(s.p===3){running=false;s.done='early'}else nextPhase()}

  else if(k==='hide'){visible=false;spoken=false}
  else if(['recall','familiar','miss','reveal'].includes(k)){visible=true;spoken=(k==='recall'||k==='miss'||k==='familiar')&&!s.peek?.includes(id);guess=k;if(s.p===0){s.peek||=[];if(!s.peek.includes(id))s.peek.push(id)}}
  else if(k==='next'||k.startsWith('rate')){
   if(!visible)return;
   if(k.startsWith('rate')){
    const g=Number(k.slice(-1));
    if(!spoken||s.p||!info.due.includes(id)||s.rated.includes(id)||g<1||g>4||((guess==='miss'||guess==='familiar')&&g!==1))return;
    const ev=env.rate(id,g);
    if(!ev){warn='这张卡的到期状态已变或未保存。请跳过，不会重复评分。';spoken=false;paint();return}
    last={id,g,ev,i:s.i};s.rated.push(id);s.stats[g-1]++;info=env.snapshot();
   }
   s.i++;if(s.i>=s.ids.length){s.i=0;if(s.p<3)nextPhase();else{running=false;s.done='early'}}
   reset()
  }
 }
 if(s)s.shown=visible;paint();if(s)store();
}
document.addEventListener('click',e=>{if(e.target.closest?.('[data-mr="open"],[data-mr="library"]')){e.preventDefault();e.stopImmediatePropagation();open(!!e.target.closest('[data-mr="library"]'))}},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dlg?.open){pause();paint()}});
window.addEventListener('pagehide',()=>{if(dlg?.open)pause()});
return {seen,bind(x){env=x},banner,prefer,data,open};
})();
