(()=>{
let lastReports=[];
let host='',player='',pin='',role='',timer,bank=[],editing='',busy=false,last='',generation=0,polling=false;
try{host=sessionStorage.getItem('cyberHost21')||''}catch{}
const e=esc, online=location.protocol==='http:'||location.protocol==='https:';
const queryPin=new URLSearchParams(location.search).get('join')||'';
const btn=(label,fn,cls='secondary')=>`<button type="button" class="${cls}" onclick="Live.${fn}">${label}</button>`;
const input=(id,placeholder,type='text',value='')=>`<input id="${id}" type="${type}" placeholder="${e(placeholder)}" value="${e(value)}" autocomplete="off" ${id==='pin'?'inputmode="numeric" maxlength="6"':''}>`;
const val=id=>document.getElementById(id).value;
const box=(title,body)=>`<section class="panel livepanel"><h1 class="lesson-title">${title}</h1>${body}<p id="liveError" role="alert"></p></section>`;
const style=document.createElement('style');style.textContent=`
.livepanel input,.livepanel select{width:100%;padding:13px;border:2px solid #e7d9f4;border-radius:14px;font:inherit;margin:6px 0;color:#28345a;background:white}
.livepanel input[type=checkbox]{width:auto;margin-right:12px}.livepanel button{margin:5px 4px 5px 0}.livepanel label{display:block;font-weight:800}
.livepanel .pin{font:800 clamp(36px,8vw,75px) 'Baloo 2',sans-serif;letter-spacing:.07em;color:#753bd3}
.livepanel .rank{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px;border-radius:14px;background:#f1e5ff;margin:6px 0}
.livepanel .choice:nth-child(3){background:#d6b3ff}.livepanel .choice:nth-child(4){background:#a5ef8b}
#liveError{color:#a6425b;font-weight:800;min-height:1em}.livepanel .bankrow{border-bottom:1px solid #e8def5;padding:12px 0}.livepanel .choice{width:100%}
.livepanel .mode{background:#fff0c8;padding:12px;border-radius:14px;font-weight:900;color:#664219;margin-bottom:12px}.livepanel .mode.real{background:#d5f8df;color:#246647}
.livepanel .status{font-size:13px;font-weight:800;color:#6e4c9b}.livepanel .answer-key{outline:3px solid #2cba7e}.livepanel .tools{display:flex;gap:6px;flex-wrap:wrap}
.livepanel .joinurl{overflow-wrap:anywhere;font-size:13px}.livepanel .intro{max-width:750px}.livepanel .score{font-weight:900}
@media(max-width:550px){.livepanel .choice{min-height:74px}.livepanel .tools button{flex:1}.livepanel{padding:17px}.livepanel .pin{font-size:44px}}
`;document.head.append(style);
async function api(p,b,t=host){if(!online)throw Error('Open the local server or hosted website to use live games.');let r=await fetch('/api/'+p,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Authorization:t},cache:'no-store',...(b===undefined?{}:{body:JSON.stringify(b)})});let x;try{x=await r.json()}catch{throw Error('Server unavailable. Check your connection.')};if(!r.ok||x.error)throw Error(x.error||'Request failed');return x}
function error(err){let x=document.getElementById('liveError');if(x)x.textContent=err.message;else alert(err.message)}
function clearError(){let x=document.getElementById('liveError');if(x)x.textContent=''}
function run(f){return async(...a)=>{if(busy)return;busy=true;clearError();try{await f(...a)}catch(err){error(err)}finally{busy=false}}}
function stop(){clearInterval(timer);generation++;last='';polling=false}
const oldPage=page,oldShell=shell,oldGo=goTo,oldHome=home;
home=function(){return oldHome().replace('<div class="stats">',`<div class="section-head"><h2>Play with friends</h2></div><div class="panel" style="background:#fff0c8"><span class="tag">Enhanced Edition 2.2</span><h2>Live Cyber Challenge</h2><p>Join with a game PIN or run an instructor rehearsal.</p>${btn('Join Game',"open('live')",'primary')} ${btn('Instructor & Demo',"open('instructor')")}</div><div class="stats">`)};
shell=function(){return oldShell().replace('<div class="side-bottom">',nav('live','game','Live Challenge')+nav('instructor','teacher','Instructor & Demo')+'<div class="side-bottom">')};
goTo=function(v){stop();oldGo(v)};
page=function(){
 if(S.view==='live')return box('Join a Live Challenge',mascot(true)+`<label>Game PIN${input('pin','6-digit PIN','text',/^\d{6}$/.test(queryPin)?queryPin:'')}</label><label>Nickname (no real names or personal details)${input('nick','Cyber Panda')}</label>${btn('Join Game','join()','primary')}<p class="tiny">Wait for your instructor to start the challenge.</p>`);
 if(S.view==='instructor')return host?box('Instructor Zone',`<div class="mode real">Live classroom · use nicknames only</div><div class="tools">${btn('Question Bank','loadBank()','primary')}${btn('Host Live Game','setup()')}${btn('Performance Reports','reports()')}${btn('Log out','logout()')}</div><hr><div class="mode">Presentation rehearsal · three simulated students</div><p class="intro">Try a complete three-question game without inviting anyone. Sample results stay separate from live reports.</p>${btn('Start Demo Mode','demo()','primary')}<div id="work"></div>`):box('Instructor Login',`<label>Password${input('pass','Instructor password','password')}</label>${btn('Sign in','login()','primary')}<p class="tiny">Instructor access only. Keep the password off the shared screen.</p>`);
 if(S.view==='room')return box('Live Cyber Challenge','<div id="room">Connecting…</div>');
 return oldPage()
};
function work(html){document.getElementById('work').innerHTML=html}
function ranks(r){return r.players.map((p,i)=>`<div class="rank"><strong>${i+1}. ${e(p.name)}${p.simulated?' · Simulated':''}</strong><span>${p.score} pts ${p.answered&&r.phase==='question'?' · Ready':''}</span></div>`).join('')||'<p>Waiting for players…</p>'}
function joinUrl(){let u=new URL(location.href);u.pathname='/';u.search='?join='+pin;u.hash='';return u.href}
function showRoom(r){let el=document.getElementById('room');if(!el)return;
 let h=`<div class="mode ${r.mode==='live'?'real':''}">${r.mode==='demo'?'REHEARSAL · simulated students, not real learner results':'LIVE GAME · actual participant responses'}</div><div class="center"><div class="eyebrow">Game PIN</div><div class="pin">${e(r.pin)}</div></div>`;
 if(r.phase==='lobby'){
  if(role==='host'&&r.mode==='live')h+=`<p>Share this link and PIN in Google Meet chat.</p><p class="joinurl"><a href="${e(joinUrl())}" target="_blank" rel="noopener">${e(joinUrl())}</a></p>${btn('Copy join link','copyLink()')}`;
  h+=`<h2>Waiting lobby · ${r.players.length} players</h2>${ranks(r)}${role==='host'?btn('Start Challenge',"control('start')",'primary'):'<p>Your instructor will start the game.</p>'}`
 }else if(r.phase==='finished'){h+=`<h2>Cyber Champions</h2>${ranks(r)}<p>${r.mode==='demo'?'Sample results only. No learner effectiveness claim.':'Completed live game. Scores show responses during this game only.'}</p>${role==='host'?btn(r.mode==='demo'?'Reset rehearsal':'View performance reports',r.mode==='demo'?"control('reset')":"finishReports()",'primary'):''}${btn('Back to Home',"open('home')")}`}
 else{
  h+=`<div class="eyebrow">Question ${r.index+1} of ${r.total} · ${r.phase==='reveal'?'Answer revealed':'Answering'}</div><h2>${e(r.question.question)}</h2>`;
  if(role==='host'||r.phase==='reveal'){
   h+=r.question.options.map((o,i)=>`<div class="rank ${r.phase==='reveal'&&i===r.question.correct?'answer-key':''}">${e(o)}${r.phase==='reveal'&&i===r.question.correct?' ✓ Correct answer':''}</div>`).join('');
   if(role==='host'){
    h+=`<p class="status">${r.players.filter(p=>p.answered).length} / ${r.players.length} responses received</p>`;
    if(r.mode==='demo'&&r.phase==='question')h+=btn('Simulate student answers',"control('simulate')");
    h+=btn(r.phase==='question'?'Reveal Answer':r.index+1===r.total?'Finish Game':'Next Question',`control('${r.phase==='question'?'reveal':'next'}')`,'primary')
   }
  }else if(r.me?.answered)h+='<p>Answer submitted! Wait for your instructor.</p>';
  else h+='<div class="choices">'+r.question.options.map((o,i)=>btn(e(o),`answer(${r.index},${i})`,'choice')).join('')+'</div>';
  h+=`<h2>${r.phase==='question'?'Scores from previous rounds':'Leaderboard'}</h2>${ranks(r)}`;
 }
 if(role==='host'&&r.mode==='demo'&&r.phase!=='finished')h+=btn('Reset rehearsal',"control('reset')");
 if(h!==last){el.innerHTML=h;last=h}
}
async function poll(){if(S.view!=='room'||polling)return;const g=generation;polling=true;try{const data=await api('state?pin='+pin,undefined,role==='host'?host:player);if(g===generation&&S.view==='room'){showRoom(data);clearError()}}catch(err){if(g===generation)error(err)}finally{if(g===generation)polling=false}}
function enter(){goTo('room');poll();timer=setInterval(poll,1000)}
function reportHTML(rs){lastReports=rs;return '<h2>Completed live games</h2><p class="tiny">Game responses are formative practice records, not proof of learning gains. Rehearsals are excluded.</p>'+ (rs.length?btn('Download CSV','downloadReports()')+rs.slice().reverse().map(r=>`<div class="bankrow"><b>Game ${e(r.pin)} · ${e(r.date.slice(0,10))} · ${r.questions.length} questions</b>${r.players.slice().sort((a,b)=>b.score-a.score).map(p=>`<div class="rank">${e(p.name)} · ${p.score} pts · ${p.answers.filter(a=>a.correct).length}/${r.questions.length} correct</div>`).join('')}</div>`).join(''):'<p>No completed live games yet.</p>')}
window.Live={
 open:goTo,login:run(async()=>{host=(await api('login',{password:val('pass')},'')).token;try{sessionStorage.setItem('cyberHost21',host)}catch{}render()}),
 logout:run(async()=>{try{await api('logout',{})}finally{host='';try{sessionStorage.removeItem('cyberHost21')}catch{}render()}}),
 loadBank:run(async()=>{bank=await api('bank');editing='';work(`<h2>Question Bank · ${bank.length} questions</h2><div id="editor"></div>${btn('Add Question',"edit('')",'primary')}`+bank.map(q=>`<div class="bankrow"><b>${e(q.question)}</b><br>${q.options.map((o,i)=>e(o)+(i===q.correct?' (correct)':'')).join(' / ')}<br>${btn('Edit',`edit('${q.id}')`)}${btn('Delete',`remove('${q.id}')`)}</div>`).join(''))}),
 edit:id=>{editing=id;let q=bank.find(x=>x.id===id)||{question:'',options:['',''],correct:0};document.getElementById('editor').innerHTML=`<label>Question<input id="question" value="${e(q.question)}"></label>`+Array.from({length:4},(_,i)=>`<label>Answer ${i+1}${i>1?' (optional)':''}<input id="opt${i}" value="${e(q.options[i]||'')}"></label>`).join('')+`<label>Correct answer<select id="correct">${[0,1,2,3].map(i=>`<option value="${i}" ${q.correct===i?'selected':''}>${i+1}</option>`).join('')}</select></label>${btn('Save Question','save()','primary')}`;document.getElementById('question').focus()},
 save:run(async()=>{let opts=[0,1,2,3].map(i=>val('opt'+i).trim());while(opts.length&&!opts.at(-1))opts.pop();await api('bank',{id:editing||undefined,question:val('question'),options:opts,correct:Number(val('correct'))});busy=false;await Live.loadBank()}),
 remove:run(async id=>{if(confirm('Delete this question?')){await api('bank',{action:'delete',id});busy=false;await Live.loadBank()}}),
 setup:run(async()=>{bank=await api('bank');work('<h2>Select 1–24 questions for your live game</h2>'+btn('Select first 3','quickSelect()')+bank.map(q=>`<label><input type="checkbox" name="q" value="${e(q.id)}">${e(q.question)}</label>`).join('')+btn('Generate Game PIN','create()','primary'))}),
 quickSelect:()=>document.querySelectorAll('input[name=q]').forEach((q,i)=>q.checked=i<3),
 create:run(async()=>{pin=(await api('host',{mode:'live',ids:[...document.querySelectorAll('input[name=q]:checked')].map(x=>x.value)})).pin;role='host';enter()}),
 demo:run(async()=>{pin=(await api('host',{mode:'demo'})).pin;role='host';enter()}),
 join:run(async()=>{pin=val('pin').trim();player=(await api('join',{pin,name:val('nick')},'')).token;role='player';enter()}),
 control:run(async action=>{const g=generation;let r=await api('control',{pin,action});if(g!==generation)return;if(action==='reset'){pin='';goTo('instructor')}else showRoom(r)}),
 answer:run(async(index,choice)=>{const g=generation;let r=await api('answer',{pin,index,choice},player);if(g===generation)showRoom(r)}),
 copyLink:run(async()=>{try{await navigator.clipboard.writeText(joinUrl());let x=document.getElementById('liveError');if(x)x.textContent='Join link copied.'}catch{prompt('Copy this join link:',joinUrl())}}),
 downloadReports:()=>{const cell=v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};let rows=[['PIN','Date','Nickname','Questions','Answered','Correct','Score']];for(const r of lastReports)for(const p of r.players)rows.push([r.pin,r.date,p.name,r.questions.length,p.answers.length,p.answers.filter(a=>a.correct).length,p.score]);let url=URL.createObjectURL(new Blob([rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));let a=document.createElement('a');a.href=url;a.download='Cyber_Safety_Live_Reports.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)},
 reports:run(async()=>work(reportHTML(await api('reports')))),
 finishReports:run(async()=>{goTo('instructor');work(reportHTML(await api('reports')))})
};
if(/^\d{6}$/.test(queryPin))goTo('live');else render();
})();
