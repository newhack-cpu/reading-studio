'use strict';
window.EnglishLab445=(()=>{
 const {entries,patterns,lessons,deep,classic}=window.EnglishData445;
 Object.assign(patterns,{"subject": ["be subject to + 约束", "All refunds are subject to approval.", "所有退款都须经批准。", "已经获批了吗？", "subject 是形容词，表示受条件限制。were subjected to questioning 才强调经历了盘问。"], "susceptible": ["be susceptible to + 名词或动名词", "Young readers are susceptible to being misled.", "年轻读者容易受到误导。", "为何用 being misled？", "to 是介词，读者是误导的承受者，所以用被动动名词。"], "liable": ["liable for / liable to do", "The carrier is liable for the loss.", "承运方须为这次损失负责。", "把 for 换成 to 能接同样的名词吗？", "此处 for 引出责任对象。is liable to break 表示容易坏，to 后接动词原形。"], "prone": ["be prone to doing", "This printer is prone to jamming.", "这台打印机容易卡纸。", "to 后能直接接 jam 作动词吗？", "这里 to 是介词。jamming 指反复出现的倾向，换成名词可说 prone to paper jams。"], "find": ["find + 宾语 + 形容词", "Buyers found the revised price attractive.", "买家认为调整后的价格有吸引力。", "attractive 修饰什么？", "它是宾补，描述 price。find 在这里表示认为，revised 才是名词前的修饰语。"], "mark": ["mark down by / to", "They marked the asset down from 90 to 70.", "他们把这项资产的估值从90下调到70。", "下调了多少，调到了多少？", "by 20 说差额，to 70 说结果。down 是动词短语的一部分。"], "exploit": ["exploit an opportunity", "Small firms can exploit this opportunity.", "小公司可以利用这个机会。", "一定含有剥削的意思吗？", "宾语是机会，此处表示利用。若宾语是受雇者且强调不公待遇，才可能译作剥削。"], "while": ["while + 让步从句", "While the plan is cheap, it takes time.", "这项方案虽然省钱，却很费时间。", "表示两个动作同时发生吗？", "省钱和费时是两个反向评价，while 引出让步，it 回指 plan。"], "unless": ["unless + 条件", "The offer will expire unless you reply.", "如果你不回复，这份报价就会失效。", "回复能保证报价有效吗？", "这里只说未回复会失效，不能反推回复必然有效。"], "asset": ["assets and liabilities", "The report lists both assets and liabilities.", "报告列出了资产和负债。", "lists 为什么有 s？", "主语 report 是单数，both 连接并列宾语。a valuable asset 也可指有价值的人或事物。"], "attractive": ["make something attractive to somebody", "The discount made the offer attractive to buyers.", "折扣让这份报价对买家更有吸引力。", "谁觉得有吸引力？", "to buyers 指向评价者；attractive 描述宾语 offer。"], "evidence": ["evidence that + 句子", "There is little evidence that the policy works.", "几乎没有证据表明这项政策有效。", "这句话证明政策无效吗？", "little 限定的是证据的量。that 从句说明证据的内容，证据不足不等于已证伪。"]});
 const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const chapters=['句子骨架与词性','时态、语态与谓语','非谓语与修饰','从句与指代','并列、逻辑与比较','倒装、强调与长句'];
 function locate(word,prompt){
  const id=String(word?.id??word??'');
  if(!own(entries,id))return null;
  const card=entries[id];
  if(word?.word && String(word.word).toLowerCase()!==card[0].toLowerCase())return null;
  if(!prompt)return card[3]?{id,card,entry:card[3],stage:0}:null;
  if(!prompt.preReveal||!prompt.postReveal||prompt.senseId!==card[2]||prompt.postReveal.meaningZh!==card[1])return null;
  for(let i=3;i<=5;i++){
   const r=card[i];
   if(r && r[0]===prompt.preReveal.sentenceEn && r[1]===prompt.postReveal.sentenceZh)return {id,card,entry:r,stage:i-3};
  }
  return null;
 }
 function locateSpan(en,part,from=0){
  if(!part)return -1;
  let start=from;
  while(start<en.length){
   let i=en.indexOf(part,start);
   if(i<0)return -1;
   const badStart=/[A-Za-z0-9-]/.test(en[i-1]||'')&&/^[A-Za-z0-9]/.test(part)&&!/^n['’]t\b/.test(part);
   const badEnd=/[A-Za-z0-9-]/.test(en[i+part.length]||'')&&/[A-Za-z0-9]$/.test(part);
   if(!badStart&&!badEnd)return i;
   start=i+1;
  }
  return -1;
 }
 function mask(en,parts){
  let left=0,res='';
  for(const part of parts){
   const i=locateSpan(en,part,left);if(i<0)return '';
   res+=en.slice(left,i)+'______';left=i+part.length;
  }
  return res+en.slice(left);
 }
 function mark(en,phrase){
  const i=locateSpan(en,phrase);
  return i<0?esc(en):esc(en.slice(0,i))+'<mark>'+esc(phrase)+'</mark>'+esc(en.slice(i+phrase.length));
 }
 function quiz(r){
  const [en,translation,q,zh,v,,,minimal]=r;
  const verb=(!!minimal||q.length>en.length*.78)&&v!=='省略';
  const solution=verb?v:q;
  const hidden=mask(en,verb?v.split('…'):[q]);
  if(!hidden||!solution)return null;
  return {hidden,en,translation,solution,tip:verb?translation:zh,verb};
 }
 function practice(r,id,stage){
  const trial=quiz(r);
  if(!trial)return '';
  return '<button type="button" class="el-drill" data-el-id="'+esc(id)+'" data-el-index="'+stage+'">'+(trial.verb?'遮住原句，补出谓语':'遮住原句，复述语块')+'</button>';
 }
 if(typeof document!=='undefined')document.addEventListener('click',e=>{
  const launch=e.target.closest?.('[data-el-id]');if(!launch)return;
  e.preventDefault();e.stopImmediatePropagation();
  const id=launch.dataset.elId,i=Number(launch.dataset.elIndex);
  if(!own(entries,id)||![0,1,2].includes(i)||!launch.closest('.el445'))return;
  const r=entries[id][i+3],item=r&&quiz(r);if(!item)return;
  const dlg=document.createElement('dialog');dlg.className='el-cover445';
  function draw(show){
   dlg.innerHTML='<div class="el-drill-panel"><div class="el-head"><b>'+(item.verb?'补出谓语动词':'补出原句语块')+'</b><button type="button" data-exit>关闭</button></div><p lang="en">'+(show?mark(item.en,item.verb?'':item.solution):esc(item.hidden))+'</p><p>'+esc(show?item.translation:item.tip)+'</p>'+(show?'<hr><b>'+esc(item.solution)+'</b><p>'+esc(r[5])+'</p>':'')+'<button type="button" data-flip>'+(show?'再试一次':'已经想过，核对原句')+'</button><small>口头复述，不写入复习评分</small></div>';
   dlg.querySelector('[data-flip]').onclick=()=>draw(!show);
   dlg.querySelector('[data-exit]').onclick=()=>dlg.close();
  }
  dlg.addEventListener('close',()=>dlg.remove(),{once:true});
  dlg.addEventListener('keydown',ev=>ev.stopPropagation());
  dlg.addEventListener('click',ev=>ev.stopPropagation());
  document.body.append(dlg);draw(false);dlg.showModal();
 },true);

 function pattern(word){
  const x=patterns[word.toLowerCase()];if(!Array.isArray(x))return '';
  return '<details class="el-contrast"><summary>换个语境试一试</summary><p class="el-en" lang="en">'+esc(x[1])+'</p><p>'+esc(x[3])+'</p><details><summary>先想，再看对照</summary><p><b>'+esc(x[0])+'</b></p><p>'+esc(x[2])+'</p><p>'+esc(x[4])+'</p></details></details>';
 }
 function detailed(match){
  const {id,card,stage,entry:r}=match;
  const old=classic[id]?.[stage],fresh=deep[id];
  if(!old&&!fresh)return '';
  const reuse=stage>0&&fresh;
  let html='<details class="el-detail"><summary>'+(old?'展开本句细讲':reuse?'回看初学句细讲与用法':'展开细讲与用法')+'</summary>';
  if(old){
   if(old[1]!==r[2]&&old[1].length<r[0].length-1)html+='<p><b lang="en">'+esc(old[1])+'</b> · '+esc(old[2])+'</p>';
   html+='<p class="el-classic">'+esc(old[0])+'</p>';
  }
  if(fresh){
   if(reuse)html+='<small class="el-recap">回看初学句</small><p class="el-en" lang="en">'+mark(card[3][0],card[3][2])+'</p><p>'+esc(card[3][1])+'</p>';
   html+='<p class="el-coach">'+esc(fresh[0])+'</p><div class="el-transfer"><small>换个例子</small><b lang="en">'+esc(fresh[1])+'</b><span>'+esc(fresh[2])+'</span></div>';
  }
  return html+'</details>';
 }
 function breakdown(match,mode='card'){
  if(!match)return '';
  const {card,entry:r}=match,[en,translation,q,zh,v,note,subj,minimal]=r;
  const key=card[0].toLowerCase(),contrast=pattern(key);
  const example=mode==='lookup'?'<p class="el-en" lang="en">'+mark(en,q)+'</p><p>'+esc(translation)+'</p>':'';
  const guide='<div class="el-tags"><small>'+(minimal?'句中成分':'原句语块')+'</small><b lang="en">'+esc(q)+'</b><span>'+esc(zh)+'</span></div>';
  const line='<div class="el-line">'+(subj?'<span>主语 <b lang="en">'+esc(subj)+'</b></span>':'')+'<span>谓语动词 <b lang="en">'+esc(v||'省略')+'</b></span></div>';
  const explain='<p class="el-note">'+esc(note)+(/[。？！.!?]$/.test(note)?'':'。')+'</p>';
  return '<section class="el445" data-el-stage="'+match.stage+'">'+example+guide+line+explain+detailed(match)+contrast+(mode==='morning'?'':practice(r,match.id,match.stage))+'</section>';
 }
 function card(word,prompt){
  if(!prompt)return '';
  return breakdown(locate(word,prompt));
 }
 function lookup(word){
  const r=locate(word);if(!r)return '';
  return '<div class="el-title">考研重点义 · '+esc(r.card[1])+'</div>'+breakdown(r,'lookup');
 }
 const progressKey='grammar445.cursor';
 function read(hub){
  let c={next:0};
  try{const obj=JSON.parse(hub?.drafts?.[progressKey]?.text||'null');
   if(obj&&Number.isInteger(obj.next)&&obj.next>=0&&obj.next<=lessons.length&&Number.isInteger(obj.last)&&obj.last>=0&&obj.last<lessons.length)c=obj;
  }catch{}
  return c;
 }
 function recommended(hub,day){
  const c=read(hub);return c.day===day?c.last:Math.min(c.next,lessons.length-1);
 }
 function status(hub,day){
  const c=read(hub);if(c.next===lessons.length)return '已读完 · 可回看';
  return (c.day===day?'已核对 · ':'续学 · ')+'第 '+(recommended(hub,day)+1)+' 课';
 }
 function finish(env,day,index){
  const hub=env.hub(),c=read(hub);
  if(index!==c.next||index>=lessons.length||day===c.day)return false;
  hub.drafts||={};const old=hub.drafts[progressKey];
  const rec={next:index+1,last:index,day};
  hub.drafts[progressKey]={draftKey:progressKey,taskId:progressKey,text:JSON.stringify(rec),updatedAt:Math.max(Date.now(),(Number(old?.updatedAt)||0)+1),device:env.device()};
  if(env.save()===false){if(old)hub.drafts[progressKey]=old;else delete hub.drafts[progressKey];return false}
  return true;
 }
 function render(hub,day,index,shown,thought=''){
  const c=read(hub),current=recommended(hub,day);
  const i=Number.isInteger(index)&&lessons[index]?index:current;
  const lesson=lessons[i];if(!lesson)return '';
  const options=chapters.map((name,u)=>'<optgroup label="'+(u+1)+' · '+name+'">'+lessons.slice(u*16,u*16+16).map((r,k)=>{
   const n=u*16+k;
   return '<option value="'+n+'"'+(i===n?' selected':'')+'>'+(n<c.next?'✓ ':'')+(n+1)+'　'+esc(r[0])+'</option>';
  }).join('')+'</optgroup>').join('');
  const [title,en,ask,answer,zh,why,tryIt]=lesson;
  const nav='<div class="el-head"><small>'+chapters[Math.floor(i/16)]+'　'+(i+1)+' / '+lessons.length+'</small>'+(i===current?'':'<button data-mr="back-lesson" type="button">回到进度</button>')+'</div><select aria-label="语法选课与回看" data-el-select>'+options+'</select>';
  const my=thought.trim();
  const field=shown?(my?'<div class="el-first"><small>我的想法</small><p>'+esc(my)+'</p></div>':''):'<textarea rows="2" maxlength="240" class="el-think" placeholder="先口答，或在这里试写（仅本次显示）" aria-label="本次试答，不自动评分">'+esc(thought)+'</textarea>';
  const get=shown?'<div class="el-why"><b>'+esc(answer)+'</b><p>'+esc(zh)+'</p><p>'+esc(why)+'</p><p class="el-turn">'+esc(tryIt)+'</p></div>':'';
  const ok=shown && c.next===i && c.day!==day?'<button type="button" data-mr="finish-lesson" class="prime">已核对，记住进度</button>':'';
  const state=i<c.next?'已核对，可遮住重想':i!==current?'预览，不跳过前课':'每天一节，核对后自行确认';
  return '<aside class="box el-grammar" data-lesson="'+(i+1)+'">'+nav+'<p class="el-en" lang="en">'+esc(en)+'</p><p>'+esc(ask)+'</p>'+field+get+'<div class="actions"><button type="button" data-mr="grammar">'+(shown?'遮住讲解':'我想好了，看解析')+'</button>'+ok+'</div><small>'+state+(c.day===day&&i===c.last&&c.next<lessons.length?' · 下次接第 '+(c.next+1)+' 课':'')+'</small></aside>';
 }
 return Object.freeze({locateSpan,mark,mask,quiz,locate,breakdown,lookup,card,recommended,render,finish,status});
})();
