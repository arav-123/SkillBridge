require('dotenv').config();
const express=require('express'),cors=require('cors'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),rl=require('express-rate-limit'),fs=require('fs'),path=require('path');
const SECRET=process.env.JWT_SECRET||'dev-secret-change-me',FILE=path.join(__dirname,'data.json');
// ---- tiny JSON "database" (swap for PostgreSQL/MongoDB; every access goes through db/save) ----
let db=fs.existsSync(FILE)?JSON.parse(fs.readFileSync(FILE)):null;
const save=()=>fs.writeFileSync(FILE,JSON.stringify(db,null,1));
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
if(!db){
  const h=bcrypt.hashSync('Demo@123',10);
  const U=(name,email,college,known,want,role='learner')=>({id:id(),name,email,passwordHash:h,college,known,want,role,xp:0,created:Date.now()});
  db={users:[{...U('Admin','admin@skillbridge.test','SkillBridge',[],[],'admin'),passwordHash:bcrypt.hashSync('Admin@123',10)},
    U('Aarav Patel','aarav@demo.test','Marwadi University',['Python','DSA'],['UI/UX']),
    U('Diya Shah','diya@demo.test','LD College',['UI/UX','Graphic Design'],['Python']),
    U('Rohan Mehta','rohan@demo.test','GEC Rajkot',['Machine Learning','Python'],['Web Development'])],
    tutors:[],bookings:[],posts:[],messages:[],exchanges:[],reports:[]};
  const [,a,d,r]=db.users;
  const T=(u,skill,desc,price,days,lang)=>db.tutors.push({id:id(),userId:u.id,skill,desc,price,days,lang,level:'Intermediate',online:true,rating:4.5+Math.random()/2,students:Math.floor(Math.random()*40),status:'approved',slots:['10:00','12:00','16:00','18:00']});
  T(a,'Python','Python from zero to projects',0,['Mon','Wed','Sat'],'English');T(d,'UI/UX Design','Figma, wireframes, portfolios',199,['Tue','Thu','Sun'],'Hindi');T(r,'Machine Learning','ML with scikit-learn',299,['Mon','Fri'],'English');
  db.posts.push({id:id(),userId:a.id,title:'Best way to learn DSA?',body:'Share your roadmap & resources!',likes:[],comments:[],created:Date.now()});save();
}
const app=express();app.use(cors(),express.json({limit:'100kb'}),express.static(path.join(__dirname,'public')));
const strict=rl({windowMs:15*60*1000,max:30,message:{error:'Too many attempts, try later'}}),aiLimit=rl({windowMs:60*1000,max:10,message:{error:'Slow down'}});
const pub=u=>u&&({id:u.id,name:u.name,college:u.college,known:u.known,want:u.want,role:u.role,xp:u.xp});
const auth=(roles)=>(req,res,next)=>{try{const p=jwt.verify((req.headers.authorization||'').replace('Bearer ',''),SECRET);req.user=db.users.find(u=>u.id===p.id);if(!req.user)throw 0;
  if(roles&&!roles.includes(req.user.role))return res.status(403).json({error:'Forbidden'});next()}catch{res.status(401).json({error:'Please log in'})}};
const list=s=>String(s||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,20);
const tok=u=>jwt.sign({id:u.id},SECRET,{expiresIn:'7d'});
// ---- auth ----
app.post('/api/auth/register',strict,(req,res)=>{const {name,email,password,college,known,want}=req.body;
  if(!name||!/^\S+@\S+\.\S+$/.test(email||''))return res.status(400).json({error:'Valid name and email required'});
  if(!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password||''))return res.status(400).json({error:'Password: 8+ chars with letters and numbers'});
  if(db.users.some(u=>u.email===email.toLowerCase()))return res.status(409).json({error:'Email already registered'});
  const u={id:id(),name:String(name).slice(0,60),email:email.toLowerCase(),passwordHash:bcrypt.hashSync(password,10),college:String(college||'').slice(0,80),known:list(known),want:list(want),role:'learner',xp:10,created:Date.now()};
  db.users.push(u);save();res.json({token:tok(u),user:pub(u)})});
app.post('/api/auth/login',strict,(req,res)=>{const u=db.users.find(u=>u.email===String(req.body.email||'').toLowerCase());
  if(!u||!bcrypt.compareSync(req.body.password||'',u.passwordHash))return res.status(401).json({error:'Invalid credentials'});res.json({token:tok(u),user:pub(u)})});
app.get('/api/me',auth(),(req,res)=>res.json(pub(req.user)));
app.patch('/api/me',auth(),(req,res)=>{const u=req.user;if(req.body.college!==undefined)u.college=String(req.body.college).slice(0,80);
  if(req.body.known)u.known=list(req.body.known);if(req.body.want)u.want=list(req.body.want);
  if(['learner','tutor'].includes(req.body.role)&&u.role!=='admin')u.role=req.body.role;save();res.json(pub(u))});
app.get('/api/users',auth(),(req,res)=>res.json(db.users.filter(u=>u.id!==req.user.id&&u.role!=='admin').map(pub)));
// ---- tutors ----
app.get('/api/tutors',(req,res)=>{const {q,free,maxPrice,day,minRating}=req.query;
  res.json(db.tutors.filter(t=>t.status==='approved').filter(t=>!q||(t.skill+t.desc).toLowerCase().includes(String(q).toLowerCase()))
   .filter(t=>free!=='1'||t.price===0).filter(t=>!maxPrice||t.price<=+maxPrice).filter(t=>!day||t.days.includes(day)).filter(t=>!minRating||t.rating>=+minRating)
   .map(t=>({...t,tutor:pub(db.users.find(u=>u.id===t.userId))})))});
app.post('/api/tutors',auth(),(req,res)=>{const {skill,desc,price,days,lang,level}=req.body;if(!skill||!desc)return res.status(400).json({error:'Skill and description required'});
  const p=Math.max(0,Math.min(+price||0,5000));
  const t={id:id(),userId:req.user.id,skill:String(skill).slice(0,60),desc:String(desc).slice(0,500),price:p,days:list(days),lang:String(lang||'English'),level:level||'Beginner',online:true,rating:0,students:0,status:'pending',slots:['10:00','12:00','16:00','18:00']};
  db.tutors.push(t);if(req.user.role==='learner')req.user.role='tutor';save();res.json(t)});
app.get('/api/tutors/mine',auth(),(req,res)=>res.json(db.tutors.filter(t=>t.userId===req.user.id)));
// ---- bookings (double-booking prevented) ----
app.post('/api/bookings',auth(),(req,res)=>{const {tutorId,date,slot}=req.body;const t=db.tutors.find(t=>t.id===tutorId&&t.status==='approved');
  if(!t)return res.status(404).json({error:'Tutor listing not found'});if(t.userId===req.user.id)return res.status(400).json({error:'You cannot book yourself'});
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||new Date(date)<new Date(new Date().toDateString()))return res.status(400).json({error:'Choose a valid future date'});
  if(!t.slots.includes(slot))return res.status(400).json({error:'Invalid slot'});
  if(db.bookings.some(b=>b.tutorId===tutorId&&b.date===date&&b.slot===slot&&b.status!=='cancelled'))return res.status(409).json({error:'That slot is already booked'});
  const b={id:id(),tutorId,tutorUserId:t.userId,learnerId:req.user.id,skill:t.skill,date,slot,status:'confirmed',link:'https://meet.jit.si/SkillBridge-'+id(),created:Date.now()};
  db.bookings.push(b);req.user.xp+=5;save();res.json(b)});
app.get('/api/bookings',auth(),(req,res)=>res.json(db.bookings.filter(b=>b.learnerId===req.user.id||b.tutorUserId===req.user.id).sort((a,b)=>a.date.localeCompare(b.date))));
app.patch('/api/bookings/:id/cancel',auth(),(req,res)=>{const b=db.bookings.find(b=>b.id===req.params.id);
  if(!b||(b.learnerId!==req.user.id&&b.tutorUserId!==req.user.id))return res.status(403).json({error:'Not allowed'});b.status='cancelled';save();res.json(b)});
// ---- skill exchange ----
app.get('/api/exchanges/matches',auth(),(req,res)=>{const me=req.user,ci=(a,b)=>a.some(x=>b.map(y=>y.toLowerCase()).includes(x.toLowerCase()));
  res.json(db.users.filter(u=>u.id!==me.id&&u.role!=='admin'&&ci(u.known,me.want)&&ci(u.want,me.known)).map(pub))});
app.post('/api/exchanges',auth(),(req,res)=>{const to=db.users.find(u=>u.id===req.body.to);if(!to)return res.status(404).json({error:'User not found'});
  const e={id:id(),from:req.user.id,to:to.id,status:'pending',created:Date.now()};db.exchanges.push(e);save();res.json(e)});
app.get('/api/exchanges',auth(),(req,res)=>res.json(db.exchanges.filter(e=>e.from===req.user.id||e.to===req.user.id).map(e=>({...e,fromUser:pub(db.users.find(u=>u.id===e.from)),toUser:pub(db.users.find(u=>u.id===e.to))}))));
app.patch('/api/exchanges/:id',auth(),(req,res)=>{const e=db.exchanges.find(e=>e.id===req.params.id&&e.to===req.user.id);if(!e)return res.status(403).json({error:'Not allowed'});
  e.status=req.body.status==='accepted'?'accepted':'rejected';save();res.json(e)});
// ---- community ----
app.get('/api/posts',(req,res)=>res.json(db.posts.map(p=>({...p,author:pub(db.users.find(u=>u.id===p.userId)),likes:p.likes.length})).sort((a,b)=>b.created-a.created)));
app.post('/api/posts',auth(),(req,res)=>{if(!req.body.title)return res.status(400).json({error:'Title required'});
  const p={id:id(),userId:req.user.id,title:String(req.body.title).slice(0,120),body:String(req.body.body||'').slice(0,2000),likes:[],comments:[],created:Date.now()};db.posts.unshift(p);req.user.xp+=3;save();res.json(p)});
app.post('/api/posts/:id/like',auth(),(req,res)=>{const p=db.posts.find(p=>p.id===req.params.id);if(!p)return res.sendStatus(404);
  p.likes=p.likes.includes(req.user.id)?p.likes.filter(x=>x!==req.user.id):[...p.likes,req.user.id];save();res.json({likes:p.likes.length})});
app.post('/api/posts/:id/report',auth(),(req,res)=>{db.reports.push({id:id(),postId:req.params.id,by:req.user.id,created:Date.now()});save();res.json({ok:true})});
// ---- messaging (polling; add Socket.IO for push) ----
app.get('/api/messages/:uid',auth(),(req,res)=>res.json(db.messages.filter(m=>(m.from===req.user.id&&m.to===req.params.uid)||(m.to===req.user.id&&m.from===req.params.uid))));
app.post('/api/messages',auth(),(req,res)=>{const {to,text}=req.body;if(!db.users.some(u=>u.id===to)||!String(text||'').trim())return res.status(400).json({error:'Invalid message'});
  const m={id:id(),from:req.user.id,to,text:String(text).slice(0,1000),created:Date.now()};db.messages.push(m);save();res.json(m)});
// ---- AI (OpenAI if key set, else demo mode) ----
async function ai(system,user){
  if(!process.env.OPENAI_API_KEY)return null;
  const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.OPENAI_API_KEY},
    body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4o-mini',messages:[{role:'system',content:system},{role:'user',content:user}]})});
  const d=await r.json();if(!r.ok)throw new Error(d.error?.message||'AI error');return d.choices[0].message.content}
app.post('/api/ai/roadmap',auth(),aiLimit,async(req,res)=>{const goal=String(req.body.goal||'').slice(0,500);if(!goal)return res.status(400).json({error:'Enter a goal'});
  try{const t=await ai('You are a learning coach. Produce a beginner-to-advanced roadmap with a weekly plan, topics, 3 projects and a checklist. Use plain text with short headings.',goal);
    res.json({demo:!t,text:t||`DEMO MODE (set OPENAI_API_KEY for real AI)\n\nGoal: ${goal}\n\nWeeks 1-2: Fundamentals (syntax, data types, control flow)\nWeeks 3-4: Functions, data structures, problem solving\nWeeks 5-6: Libraries & tools (NumPy/Pandas or framework basics)\nWeeks 7-8: Core topic deep-dive\nWeeks 9-10: Build 2 projects\nWeeks 11-12: Portfolio, GitHub, mock interviews\n\nProjects: 1) CLI tool 2) Data/web mini-app 3) Capstone\nChecklist: [ ] Basics [ ] DSA practice [ ] 2 projects [ ] Resume updated`})}
  catch(e){res.status(502).json({error:e.message})}});
app.post('/api/ai/chat',auth(),aiLimit,async(req,res)=>{const q=String(req.body.message||'').slice(0,1000);if(!q)return res.status(400).json({error:'Ask something'});
  try{const t=await ai('You are a friendly tutor for B.Tech beginners. Explain simply with a short example.',q);
    res.json({demo:!t,text:t||'Demo mode: add OPENAI_API_KEY to .env to get real answers. Tip: break your question into the concept, a small example, and the error message you see.'})}catch(e){res.status(502).json({error:e.message})}});
app.get('/api/ai/recommend',auth(),(req,res)=>{const all=['Python','DSA','Web Development','Machine Learning','SQL','UI/UX','Cloud Computing','Communication Skills','Interview Preparation'];
  res.json(all.filter(s=>!req.user.known.includes(s)).sort((a,b)=>(req.user.want.includes(b)?1:0)-(req.user.want.includes(a)?1:0)).slice(0,5))});
// ---- admin ----
app.get('/api/admin/stats',auth(['admin']),(req,res)=>res.json({users:db.users.length,tutors:db.tutors.filter(t=>t.status==='approved').length,bookings:db.bookings.length,posts:db.posts.length,reports:db.reports.length,pending:db.tutors.filter(t=>t.status==='pending')}));
app.patch('/api/admin/tutors/:id',auth(['admin']),(req,res)=>{const t=db.tutors.find(t=>t.id===req.params.id);if(!t)return res.sendStatus(404);t.status=req.body.status==='approved'?'approved':'rejected';save();res.json(t)});
app.use('/api',(req,res)=>res.status(404).json({error:'Not found'}));
app.listen(process.env.PORT||3000,()=>console.log('SkillBridge running on http://localhost:'+(process.env.PORT||3000)));
