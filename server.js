'use strict';
const http=require('node:http'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const root=__dirname, production=process.env.NODE_ENV==='production', bind=process.env.HOST||(production?'0.0.0.0':'127.0.0.1');
const password=process.env.INSTRUCTOR_PASSWORD;
if(!password||password.length<12) {console.error('Set INSTRUCTOR_PASSWORD (12+ characters). Use START-WINDOWS.cmd for local rehearsal.');process.exit(1)}
const token=()=>crypto.randomBytes(24).toString('hex'), now=()=>Date.now(), HOUR=3600000;
const dataDir=process.env.DATA_DIR||root;fs.mkdirSync(dataDir,{recursive:true});const file=path.join(dataDir,'data.json');
const seed=JSON.parse(fs.readFileSync(path.join(root,'seed.json'),'utf8'));
let db=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{bank:seed,reports:[]};
const save=()=>{fs.writeFileSync(file+'.tmp',JSON.stringify(db),{mode:0o600});fs.renameSync(file+'.tmp',file)};
const auth=new Map(),rooms=new Map(),limits=new Map();
const demos=['6','7','14'].map(id=>seed.find(q=>q.id===id));
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})},check=(v,m,s)=>{if(!v)fail(m,s)};
const secureEqual=(a,b)=>{if(typeof a!=='string'||a.length>256)return false;return crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(),crypto.createHash('sha256').update(b).digest())};
const throttle=(key,max,ms)=>{let x=limits.get(key);if(!x||x.until<now())x={n:0,until:now()+ms};limits.set(key,x);check(++x.n<=max,'Too many requests. Please wait and try again.',429)};
function cleanup(){for(const [k,v] of auth)if(v<now())auth.delete(k);for(const [k,v] of rooms)if(v.created+6*HOUR<now())rooms.delete(k);for(const [k,v] of limits)if(v.until<now())limits.delete(k)}
setInterval(cleanup,60000).unref();
function rank(r){return r.players.map(x=>({name:x.name,simulated:x.simulated||false,score:r.phase==='question'?x.answers.filter(a=>a.index<r.index&&a.correct).length*100:x.score,answered:x.answers.some(a=>a.index===r.index)})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name))}
function state(r,p,owner){let q=r.qs[r.index];return {pin:r.pin,mode:r.mode,phase:r.phase,index:r.index,total:r.qs.length,question:r.phase==='lobby'?null:{question:q.question,options:q.options,...(r.phase!=='question'?{correct:q.correct}:{})},players:rank(r),me:p?{name:p.name,score:r.phase==='question'?p.answers.filter(a=>a.index<r.index&&a.correct).length*100:p.score,answered:p.answers.some(a=>a.index===r.index)}:null,owner:!!owner}}
function record(r,p,choice){check(!p.answers.some(a=>a.index===r.index),'Already answered');let q=r.qs[r.index];check(Number.isInteger(choice)&&choice>=0&&choice<q.options.length,'Invalid choice');let correct=choice===q.correct;p.answers.push({index:r.index,choice,correct});if(correct)p.score+=100}
function complete(r){r.phase='finished';let report={pin:r.pin,mode:r.mode,date:new Date().toISOString(),questions:r.qs.map(q=>q.question),players:r.players.map(({name,score,answers,simulated})=>({name,score,answers,simulated:!!simulated}))};if(r.mode==='live'){db.reports.push(report);db.reports=db.reports.slice(-100);save()}else r.report=report}
const server=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost'),p=u.pathname,method=req.method;
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
  if(p==='/health'){res.setHeader('Content-Type','application/json');return res.end('{"status":"ok"}')}
  if(!p.startsWith('/api/')){check(method==='GET'||method==='HEAD','Method not allowed',405);let f={'/':'index.html','/index.html':'index.html','/live.js':'live.js','/enhanced.js':'enhanced.js','/cyber-story.mp4':'cyber-story.mp4'}[p];check(f,'Not found',404);res.setHeader('Content-Type',f.endsWith('.mp4')?'video/mp4':f.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8');return res.end(method==='HEAD'?undefined:fs.readFileSync(path.join(root,f)))}
  res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
  check(method==='GET'||method==='POST','Method not allowed',405);
  check(!req.headers.origin||new URL(req.headers.origin).host===req.headers.host,'Cross-site request blocked',403);
  const readOnly=['/api/state','/api/reports'];if(readOnly.includes(p))check(method==='GET','Method not allowed',405);else if(p!=='/api/bank')check(method==='POST','Method not allowed',405);
  let b={};if(method==='POST'){check((req.headers['content-type']||'').startsWith('application/json'),'JSON required',415);let raw='';for await(const c of req){raw+=c;check(raw.length<=32000,'Request too large',413)}b=JSON.parse(raw||'{}');check(b&&typeof b==='object'&&!Array.isArray(b),'Invalid request')}
  const t=req.headers.authorization||'',host=(auth.get(t)||0)>now(),admin=()=>check(host,'Instructor login required',401),ip=req.socket.remoteAddress||'unknown';let out;
  if(p==='/api/login'){throttle('login:'+ip,20,10*60000);check(secureEqual(b.password,password),'Incorrect password',401);check(auth.size<100,'Too many instructor sessions',429);const k=token();auth.set(k,now()+6*HOUR);out={token:k}}
  else if(p==='/api/logout'){admin();auth.delete(t);for(const [k,r] of rooms)if(r.owner===t&&r.phase!=='finished')rooms.delete(k);out={ok:true}}
  else if(p==='/api/bank'){admin();if(method==='POST'){if(b.action==='delete'){db.bank=db.bank.filter(q=>q.id!==b.id)}else{
    check(typeof b.question==='string'&&b.question.trim()&&b.question.length<=500,'Enter a question');check(Array.isArray(b.options)&&b.options.length>=2&&b.options.length<=4&&b.options.every(x=>typeof x==='string'&&x.trim()&&x.length<=250),'Enter 2–4 answers');check(Number.isInteger(b.correct)&&b.correct>=0&&b.correct<b.options.length,'Choose correct answer');
    let old=db.bank.find(q=>q.id===b.id);check(old||db.bank.length<200,'Question bank is full');const q={id:old?.id||token(),question:b.question.trim(),options:b.options.map(x=>x.trim()),correct:b.correct};if(old)db.bank=db.bank.map(x=>x.id===q.id?q:x);else db.bank.push(q)
  }save()}out=db.bank}
  else if(p==='/api/host'){admin();cleanup();check(rooms.size<50,'Too many active rooms',429);const mode=b.mode==='demo'?'demo':'live';const ids=Array.isArray(b.ids)?b.ids:[];let qs=mode==='demo'?demos:db.bank.filter(q=>ids.includes(q.id));check(qs.length&&qs.length<=24,'Select 1–24 questions');let pin;do{pin=String(crypto.randomInt(100000,1000000))}while(rooms.has(pin));
    const players=mode==='demo'?['Demo Panda','Demo Fox','Demo Owl'].map(name=>({name,token:token(),score:0,answers:[],simulated:true})):[];rooms.set(pin,{pin,owner:t,mode,qs:structuredClone(qs),players,phase:'lobby',index:0,created:now()});out={pin}}
  else if(p==='/api/reports'){admin();out=db.reports}
  else{
   check(['/api/join','/api/state','/api/control','/api/answer'].includes(p),'Not found',404);const pin=String(b.pin||u.searchParams.get('pin')||'');check(/^\d{6}$/.test(pin),'Enter a six-digit PIN');let r=rooms.get(pin);check(r,'Game not found',404);const owner=host&&r.owner===t,player=r.players.find(x=>!x.simulated&&x.token===t);
   if(p==='/api/join'){throttle('join:'+ip,120,10*60000);check(r.mode==='live','Rehearsal room: ask the instructor for a live PIN');check(r.phase==='lobby','Game already started');check(r.players.length<60,'Room full');let name=String(b.name||'').trim();check(/^[\p{L}\p{N} _-]{1,24}$/u.test(name),'Use a short nickname, letters or numbers only');check(!r.players.some(x=>x.name.toLowerCase()===name.toLowerCase()),'Nickname taken');let k=token();r.players.push({name,token:k,score:0,answers:[]});out={token:k}}
   else {check(owner||player,'Join game first',403);
    if(p==='/api/control'){check(owner,'Host only',403);
     if(b.action==='reset'){check(r.mode==='demo','Only rehearsal rooms can be reset');rooms.delete(pin);out={ok:true}}
     else if(b.action==='start'){check(r.phase==='lobby'&&r.players.length,'Wait for players');r.phase='question'}
     else if(b.action==='simulate'){check(r.mode==='demo'&&r.phase==='question','Simulation is for rehearsal questions only');r.players.forEach((x,i)=>{if(!x.answers.some(a=>a.index===r.index))record(r,x,(r.index+i)%3===2?(r.qs[r.index].correct+1)%r.qs[r.index].options.length:r.qs[r.index].correct)})}
     else if(b.action==='reveal'){check(r.phase==='question','Not answering');r.phase='reveal'}
     else if(b.action==='next'){check(r.phase==='reveal','Reveal first');if(r.index+1===r.qs.length)complete(r);else{r.index++;r.phase='question'}}
     else fail('Invalid action');
    }
    if(p==='/api/answer'){check(player&&r.phase==='question'&&b.index===r.index,'Question closed');record(r,player,b.choice)}
    if(!out)out=state(r,player,owner);
   }
  }
  res.end(JSON.stringify(out))
 }catch(e){if(!res.headersSent){res.statusCode=e.status||400;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store')}res.end(JSON.stringify({error:e.status?e.message:e instanceof SyntaxError?'Invalid JSON':'Request could not be completed'}));if(!e.status&&!(e instanceof SyntaxError))console.error(e.message)}
});
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(Number(process.env.PORT||3000),bind,()=>console.log('Cyber Safety Club 2.2 listening on '+bind+':'+(process.env.PORT||3000)));
