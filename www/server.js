'use strict';
// AZKASIKECILXZZ CPANEL — backend mandiri (tanpa PostgreSQL, tanpa npm install). Data tersimpan di data/db.json.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
// ---------- env (ENV.txt / .env / environment) ----------
function loadEnv(f){try{for(const line of fs.readFileSync(f,'utf8').split(/\r?\n/)){const m=line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);if(!m||line.trim().startsWith('#'))continue;if(process.env[m[1]]===undefined)process.env[m[1]]=m[2].replace(/^['"]|['"]$/g,'');}}catch{}}
loadEnv(path.join(__dirname,'ENV.txt'));loadEnv(path.join(__dirname,'.env'));
const E=process.env;
const DATA_DIR=E.DATA_DIR||path.join(__dirname,'data'),DB_FILE=path.join(DATA_DIR,'db.json');
fs.mkdirSync(DATA_DIR,{recursive:true});
// ---------- penyimpanan ----------
let db;
try{db=JSON.parse(fs.readFileSync(DB_FILE,'utf8'));}catch{db=null;}
if(!db||!Array.isArray(db.users))db={next:1,users:[],servers:[],cfg:{},secrets:{}};
if(!db.secrets)db.secrets={};
if(!db.secrets.jwt)db.secrets.jwt=crypto.randomBytes(32).toString('hex');
if(!db.secrets.enc)db.secrets.enc=crypto.randomBytes(32).toString('hex');
let saving=false,dirty=false;
function save(){dirty=true;if(saving)return;saving=true;setImmediate(function w(){dirty=false;const tmp=DB_FILE+'.tmp';try{fs.writeFileSync(tmp,JSON.stringify(db));fs.renameSync(tmp,DB_FILE);}catch(e){console.error('Gagal menyimpan data:',e.message);}if(dirty)return setImmediate(w);saving=false;});}
function saveNow(){try{const tmp=DB_FILE+'.tmp';fs.writeFileSync(tmp,JSON.stringify(db));fs.renameSync(tmp,DB_FILE);}catch(e){console.error(e.message);}}
const JWT_SECRET=E.JWT_SECRET||db.secrets.jwt,ENC_SECRET=E.APP_ENCRYPTION_SECRET||db.secrets.enc;
// ---------- kripto ----------
const b64u=b=>Buffer.from(b).toString('base64url');
function sign(p,ttl){const body=b64u(JSON.stringify({...p,exp:Math.floor(Date.now()/1000)+ttl}));return body+'.'+crypto.createHmac('sha256',JWT_SECRET).update(body).digest('base64url');}
function verify(t){const [body,sig]=String(t||'').split('.');if(!body||!sig)return null;const ok=crypto.createHmac('sha256',JWT_SECRET).update(body).digest('base64url');if(sig.length!==ok.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(ok)))return null;try{const p=JSON.parse(Buffer.from(body,'base64url').toString());return p.exp>Date.now()/1000?p:null;}catch{return null;}}
function hashPw(pw){const salt=crypto.randomBytes(16).toString('hex');return salt+':'+crypto.scryptSync(pw,salt,64).toString('hex');}
function checkPw(pw,stored){const [salt,h]=String(stored||'').split(':');if(!salt||!h)return false;const x=crypto.scryptSync(String(pw),salt,64);const y=Buffer.from(h,'hex');return x.length===y.length&&crypto.timingSafeEqual(x,y);}
const ekey=()=>crypto.createHash('sha256').update(ENC_SECRET).digest();
function enc(v){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',ekey(),iv);const d=Buffer.concat([c.update(v,'utf8'),c.final()]);return [iv,c.getAuthTag(),d].map(x=>x.toString('base64')).join('.');}
function dec(v){try{const [iv,tag,d]=String(v||'').split('.').map(x=>Buffer.from(x,'base64'));const c=crypto.createDecipheriv('aes-256-gcm',ekey(),iv);c.setAuthTag(tag);return Buffer.concat([c.update(d),c.final()]).toString('utf8');}catch{return '';}}
// ---------- util ----------
const usernameOk=s=>typeof s==='string'&&/^[a-zA-Z0-9_]{3,24}$/.test(s);
const limits={Customer:2,Premium:1,Reseller:5,Owner:Infinity};
const pub=u=>({id:Number(u.id),username:u.username,role:u.role,createdCount:Number(u.createdCount||0),developer:u.developer===true});
const HttpErr=(status,msg)=>Object.assign(new Error(msg),{status});
function expire(u){if(u&&!u.system&&u.expiresAt&&new Date(u.expiresAt)<=new Date()){u.expired=true;if(u.active!==false){u.active=false;save();}}return u;}
const findName=n=>db.users.find(u=>!u.system&&u.username.toLowerCase()===String(n).toLowerCase());
const devRow=()=>{let d=db.users.find(u=>u.system);if(!d){d={id:db.next++,username:'dev-system',system:true,role:'Owner',createdCount:0,active:true,createdAt:new Date().toISOString()};db.users.push(d);save();}return d;};
// rate limit sederhana
const hits=new Map();function limit(key,max,win){const now=Date.now(),a=(hits.get(key)||[]).filter(t=>now-t<win);a.push(now);hits.set(key,a);if(a.length>max)throw HttpErr(429,'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');}
setInterval(()=>{const now=Date.now();for(const [k,a] of hits){if(!a.some(t=>now-t<900000))hits.delete(k);}},300000).unref();
// ---------- konfigurasi Pterodactyl ----------
const envv=k=>{const v=String(E[k]||'').trim();return /(_mu$|domain-mu\.com|ptl[ac]_xxx)/i.test(v)?'':v;}; // nilai contoh di ENV.txt dianggap kosong
function cfg(){const c=db.cfg||{};return {url:String(c.domain||envv('PTERO_URL')||envv('DOMAIN')||'').trim().replace(/\/+$/,''),ptla:c.ptla_enc?dec(c.ptla_enc):(envv('PTERO_APPLICATION_KEY')||envv('PTLA')),ptlc:c.ptlc_enc?dec(c.ptlc_enc):envv('PTLC'),nest:c.nest||E.PTERO_NEST_ID||'',egg:c.egg||E.PTERO_EGG_ID||'',location:c.location||E.PTERO_LOCATION_ID||'',allocation:c.allocation||E.PTERO_ALLOCATION_ID||'',emailDomain:c.emailDomain||envv('PTERO_EMAIL_DOMAIN'),dockerImage:c.dockerImage||E.PTERO_DOCKER_IMAGE||'',startup:c.startup||E.PTERO_STARTUP||''};}
const missing=()=>{const c=cfg(),m=[];if(!c.url)m.push('DOMAIN');if(!c.ptla)m.push('PTLA');if(!c.nest)m.push('PTERO_NEST_ID');if(!c.egg)m.push('PTERO_EGG_ID');if(!c.location)m.push('PTERO_LOCATION_ID');if(!c.emailDomain)m.push('PTERO_EMAIL_DOMAIN');return m;};
async function pfetch(kind,p,opts={}){const c=cfg();const key=kind==='app'?c.ptla:c.ptlc;if(!c.url)throw HttpErr(409,'Domain panel belum dikonfigurasi.');if(!key)throw HttpErr(409,kind==='app'?'PTLA belum dikonfigurasi.':'PTLC belum dikonfigurasi oleh Developer.');let r;try{r=await fetch(c.url+p,{...opts,headers:{Authorization:'Bearer '+key,Accept:'Application/vnd.pterodactyl.v1+json','Content-Type':'application/json',...(opts.headers||{})},signal:AbortSignal.timeout(30000)});}catch{throw HttpErr(502,'Tidak bisa menghubungi panel Pterodactyl. Periksa domain.');}
 const t=await r.text();let d={};try{d=t?JSON.parse(t):{};}catch{}if(!r.ok)throw HttpErr(r.status,(d.errors&&d.errors.map(x=>x.detail||x.code).join('; '))||d.message||('Pterodactyl HTTP '+r.status));return d;}
const app_=(p,o)=>pfetch('app',p,o),cli_=(p,o)=>pfetch('client',p,o);
// ---------- init ----------
function init(){devRow();if(E.OWNER_USERNAME&&E.OWNER_PASSWORD&&usernameOk(E.OWNER_USERNAME)&&!findName(E.OWNER_USERNAME)){db.users.push({id:db.next++,username:E.OWNER_USERNAME,pass:hashPw(E.OWNER_PASSWORD),role:'Owner',createdCount:0,active:true,createdAt:new Date().toISOString(),expiresAt:null});console.log('Owner awal dibuat:',E.OWNER_USERNAME);}saveNow();}
// ---------- auth ----------
function authUser(req){const h=req.headers.authorization||'';if(!h.startsWith('Bearer '))throw HttpErr(401,'Silakan login.');const p=verify(h.slice(7));if(!p)throw HttpErr(401,'Sesi tidak valid. Login kembali.');
 if(p.trial)return {id:0,username:'uji-coba',role:'Uji Coba',createdCount:0,active:true,trial:true};
 if(p.developer){const d=devRow();return {...d,username:'developer',role:'Owner',developer:true,active:true};}
 const u=db.users.find(x=>x.id===Number(p.sub)&&!x.system);if(!u)throw HttpErr(401,'Akun tidak aktif.');expire(u);if(u.active===false)throw HttpErr(401,u.expired?'Masa aktif akun sudah habis. Hubungi admin untuk perpanjang.':'Akun tidak aktif.');return u;}
const needDev=u=>{if(!u.developer)throw HttpErr(403,'Akses ditolak. Khusus Developer.');};
const needMgr=u=>{if(!['Owner','Reseller'].includes(u.role))throw HttpErr(403,'Akses ditolak.');};
// ---------- routes ----------
const routes=[];const R=(m,re,fn)=>routes.push([m,new RegExp('^'+re+'$'),fn]);
R('GET','/api/health',async()=>{const m=missing();let pt=false;if(!m.length){try{await app_('/api/application/users?per_page=1');pt=true;}catch(e){console.error('Health Pterodactyl:',e.message);}}const ready=!m.length&&pt;return {s:200,b:{ok:true,ready,database:true,storage:'file',pterodactyl:pt,missing:m,message:ready?'Backend dan Pterodactyl terhubung.':'Periksa DOMAIN, PTLA, dan pengaturan Nest/Egg/Location.'}};});
R('POST','/api/auth/register',async({req,body})=>{limit('auth'+req.ip,20,900000);const {username,password}=body;if(!usernameOk(username)||typeof password!=='string'||password.length<8||password.length>100)throw HttpErr(400,'Username 3–24 karakter dan password minimal 8 karakter.');if(findName(username))throw HttpErr(409,'Username sudah digunakan.');const u={id:db.next++,username,pass:hashPw(password),role:'Customer',createdCount:0,active:true,createdBy:null,expiresAt:null,createdAt:new Date().toISOString()};db.users.push(u);save();return {s:201,b:{token:sign({sub:u.id},12*3600),user:pub(u)}};});
R('POST','/api/auth/login',async({req,body})=>{limit('auth'+req.ip,30,900000);const u=findName(body.username||'');if(!u||!checkPw(body.password||'',u.pass))throw HttpErr(401,'Username atau password salah.');expire(u);if(u.expired)throw HttpErr(403,'Masa aktif akun sudah habis. Hubungi admin untuk perpanjang.');if(u.active===false)throw HttpErr(401,'Username atau password salah.');u.lastLoginAt=new Date().toISOString();save();return {b:{token:sign({sub:u.id},12*3600),user:pub(u)}};});
R('GET','/api/auth/me',async({user})=>({b:{user:pub(user)}}));
R('POST','/api/trial/verify',async({req,body})=>{limit('trial'+req.ip,10,900000);if(String(body.token||'')!=='ujicoba')throw HttpErr(401,'Token uji coba tidak valid.');return {b:{valid:true,token:sign({trial:true},7200),user:{id:0,username:'uji-coba',role:'Uji Coba',createdCount:0}}};});
R('POST','/api/dev/verify',async({req,body})=>{limit('dev'+req.ip,5,900000);if(String(body.pin||'')!==String(E.DEV_PIN||'123890'))throw HttpErr(401,'PIN Developer tidak valid.');return {b:{valid:true,token:sign({developer:true},12*3600),user:{id:-1,username:'developer',role:'Owner',createdCount:0,developer:true}}};});
R('GET','/api/dev/config',async({user})=>{needDev(user);const c=cfg();return {b:{domain:c.url,ptlaSet:!!c.ptla,ptlcSet:!!c.ptlc,nest:c.nest,egg:c.egg,location:c.location,allocation:c.allocation,emailDomain:c.emailDomain,dockerImage:c.dockerImage,startup:c.startup},nostore:true};});
R('POST','/api/dev/config',async({user,body})=>{needDev(user);const cur=cfg();let domain=String(body.domain||'').trim();
 if(domain){if(!/^https?:\/\//i.test(domain))domain='https://'+domain;try{const u=new URL(domain);if(u.username||u.password)throw 0;domain=(u.origin+u.pathname).replace(/\/+$/,'');}catch{throw HttpErr(400,'Domain tidak valid.');}}else domain=cur.url;
 if(!domain)throw HttpErr(400,'Domain wajib diisi.');
 const ptla=String(body.ptla||'').trim(),ptlc=String(body.ptlc||'').trim();
 if(ptla&&!/^ptla_[A-Za-z0-9]{20,}$/.test(ptla))throw HttpErr(400,'Format PTLA tidak valid.');
 if(ptlc&&!/^ptlc_[A-Za-z0-9]{20,}$/.test(ptlc))throw HttpErr(400,'Format PTLC tidak valid.');
 const useLa=ptla||cur.ptla,useLc=ptlc||cur.ptlc;if(!useLa)throw HttpErr(400,'PTLA wajib diisi.');
 const pick=(k,o)=>String(body[k]??'').trim()||String(o||'').trim();
 const nest=pick('nest',cur.nest),egg=pick('egg',cur.egg),location=pick('location',cur.location),allocation=pick('allocation',cur.allocation);
 for(const [l,v,opt] of [['Nest',nest],['Egg',egg],['Location',location],['Allocation',allocation,true]])if(v?!/^\d+$/.test(v)||Number(v)<1:!opt)throw HttpErr(400,l+' ID wajib berupa angka positif.');
 const emailDomain=pick('emailDomain',cur.emailDomain);if(!/^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/.test(emailDomain))throw HttpErr(400,'Domain email customer tidak valid.');
 const chk=async(p,k)=>{let r;try{r=await fetch(domain+p,{headers:{Authorization:'Bearer '+k,Accept:'Application/vnd.pterodactyl.v1+json'},signal:AbortSignal.timeout(15000)});}catch{throw HttpErr(400,'Tidak bisa menghubungi '+domain+'. Periksa domain.');}if(!r.ok){const d=await r.json().catch(()=>({}));throw HttpErr(400,d.errors?.[0]?.detail||('Pterodactyl menolak '+p+' (HTTP '+r.status+').'));}return r.json();};
 await chk('/api/application/users?per_page=1',useLa);await chk('/api/application/nests/'+nest+'/eggs/'+egg,useLa);await chk('/api/application/locations/'+location,useLa);if(useLc)await chk('/api/client/account',useLc);
 db.cfg={...(db.cfg||{}),domain,nest,egg,location,allocation,emailDomain,dockerImage:pick('dockerImage',cur.dockerImage),startup:pick('startup',cur.startup)};if(ptla)db.cfg.ptla_enc=enc(ptla);if(ptlc)db.cfg.ptlc_enc=enc(ptlc);save();
 return {b:{ok:true,message:'Domain, PTLA, PTLC, Nest, Egg, Location, dan email domain berhasil diverifikasi/disimpan.'}};});
R('GET','/api/dev/overview',async({user})=>{needDev(user);const accounts=db.users.filter(u=>!u.system).map(u=>{expire(u);return {id:u.id,username:u.username,role:u.role,createdCount:Number(u.createdCount||0),active:u.active!==false,createdAt:u.createdAt,lastOnline:u.lastLoginAt||null,pteroUserId:u.pteroUserId||null,expiresAt:u.expiresAt||null};}).reverse();
 const local=new Map(db.servers.map(s=>[Number(s.pteroId),s]));const servers=[];let page=1,pages=1;
 try{do{const pd=await app_('/api/application/servers?per_page=100&page='+page+'&include=user');for(const it of pd.data||[]){const z=it.attributes||{},k=local.get(Number(z.id)),rel=z.relationships?.user?.attributes||{};servers.push({id:Number(z.id),identifier:z.identifier||'',name:z.name||k?.name||'Server',packageName:k?.packageName||'-',expiresAt:k?.expiresAt||null,suspended:!!k?.suspended,createdAt:k?.createdAt||z.created_at||null,username:(k&&db.users.find(u=>u.id===k.userId)?.username)||rel.username||('Ptero User '+(z.user||''))});}pages=Number(pd.meta?.pagination?.total_pages||1);page++;}while(page<=pages&&page<=50);}
 catch(e){for(const s of db.servers)servers.push({id:s.pteroId,identifier:s.identifier,name:s.name,packageName:s.packageName,expiresAt:s.expiresAt||null,suspended:!!s.suspended,createdAt:s.createdAt,username:db.users.find(u=>u.id===s.userId)?.username||'unknown'});}
 return {b:{accounts,servers,totalAccounts:accounts.length,totalServers:servers.length},nostore:true};});
R('POST','/api/dev/servers/(\\d+)/extend',async({user,m,body})=>{needDev(user);const id=Number(m[1]),s=db.servers.find(x=>Number(x.pteroId)===id);if(!s)throw HttpErr(404,'Server tidak ditemukan.');const dur=body.duration;let expiresAt=null;
 if(dur!=='permanent'){const dd=Number(dur);if(!Number.isInteger(dd)||dd<1||dd>3650)throw HttpErr(400,'Durasi tidak valid.');const base=(s.expiresAt&&new Date(s.expiresAt)>new Date())?new Date(s.expiresAt).getTime():Date.now();expiresAt=new Date(base+dd*86400000).toISOString();}
 if(s.suspended){try{await app_('/api/application/servers/'+id+'/unsuspend',{method:'POST'});}catch(e){if(e.status!==404)throw HttpErr(e.status||502,'Gagal mengaktifkan kembali server: '+e.message);}s.suspended=false;}
 s.expiresAt=expiresAt;save();return {b:{ok:true,expiresAt,message:expiresAt?'Masa aktif server diperpanjang.':'Server dijadikan permanen.'}};});
R('DELETE','/api/dev/servers/(\\d+)',async({user,m})=>{needDev(user);const id=Number(m[1]);try{await app_('/api/application/servers/'+id,{method:'DELETE'});}catch(e){if(e.status!==404)throw HttpErr(e.status||502,'Gagal menghapus server Pterodactyl: '+e.message);}const s=db.servers.find(x=>Number(x.pteroId)===id);if(s){const o=db.users.find(u=>u.id===s.userId);if(o)o.createdCount=Math.max(0,(o.createdCount||0)-1);}db.servers=db.servers.filter(x=>Number(x.pteroId)!==id);save();return {b:{ok:true,message:'Server dihapus.'}};});
R('DELETE','/api/dev/accounts/(\\d+)',async({user,m})=>{needDev(user);const id=Number(m[1]),t=db.users.find(u=>u.id===id&&!u.system);if(!t)throw HttpErr(404,'Akun tidak ditemukan.');for(const s of db.servers.filter(x=>x.userId===id)){try{await app_('/api/application/servers/'+s.pteroId,{method:'DELETE'});}catch(e){if(e.status!==404)throw HttpErr(e.status||502,'Gagal menghapus server '+s.pteroId+': '+e.message);}}if(t.pteroUserId){try{await app_('/api/application/users/'+t.pteroUserId,{method:'DELETE'});}catch(e){if(e.status!==404)throw HttpErr(e.status||502,'Gagal menghapus user Pterodactyl: '+e.message);}}db.servers=db.servers.filter(s=>s.userId!==id);db.users.forEach(u=>{if(u.createdBy===id)u.createdBy=null;});db.users=db.users.filter(u=>u.id!==id);save();return {b:{ok:true,message:'Akun dan resource terkait dihapus.'}};});
R('POST','/api/dev/accounts/(\\d+)/reset-password',async({user,m})=>{needDev(user);const t=db.users.find(u=>u.id===Number(m[1])&&!u.system);if(!t)throw HttpErr(404,'Akun tidak ditemukan.');const pw=crypto.randomBytes(12).toString('base64url');t.pass=hashPw(pw);save();return {b:{ok:true,username:t.username,newPassword:pw,message:'Password baru hanya ditampilkan sekali.'},nostore:true};});
R('POST','/api/dev/accounts/(\\d+)/login-as',async({user,m})=>{needDev(user);const t=db.users.find(u=>u.id===Number(m[1])&&!u.system);if(!t)throw HttpErr(404,'Akun tidak ditemukan.');expire(t);if(t.active===false)throw HttpErr(409,t.expired?'Akun ini sudah kadaluarsa. Perpanjang dulu lewat Create Akun.':'Akun ini nonaktif.');return {b:{token:sign({sub:t.id,imp:true},2*3600),user:pub(t)},nostore:true};});
const accRow=u=>{expire(u);return {...pub(u),active:u.active!==false,createdAt:u.createdAt,expiresAt:u.expiresAt||null};};
R('GET','/api/accounts',async({user})=>{needMgr(user);const rows=user.role==='Owner'?db.users.filter(u=>!u.system):db.users.filter(u=>u.createdBy===user.id);return {b:{accounts:rows.slice().reverse().map(accRow)}};});
R('POST','/api/accounts',async({user,body})=>{needMgr(user);const {username,password,role,duration}=body;if(!usernameOk(username)||typeof password!=='string'||password.length<8||password.length>100)throw HttpErr(400,'Username/password tidak valid.');if(!['Premium','Reseller','Owner'].includes(role)||(user.role==='Reseller'&&role!=='Premium'))throw HttpErr(403,'Role tidak diizinkan.');
 let expiresAt=null;if(duration!=='permanent'){const d=Number(duration);if(!Number.isInteger(d)||d<1||d>3650)throw HttpErr(400,'Durasi role tidak valid.');expiresAt=new Date(Date.now()+d*86400000).toISOString();}
 const creator=user.developer?devRow().id:user.id;const old=findName(username);
 if(old){expire(old);const mine=user.role==='Owner'||old.createdBy===creator;if(old.active!==false||!mine)throw HttpErr(409,'Username sudah digunakan.');Object.assign(old,{pass:hashPw(password),role,createdCount:0,active:true,expired:false,createdBy:creator,expiresAt});save();return {s:201,b:{user:{...pub(old),expiresAt},renewed:true}};}
 const u={id:db.next++,username,pass:hashPw(password),role,createdCount:0,active:true,createdBy:creator,expiresAt,createdAt:new Date().toISOString()};db.users.push(u);save();return {s:201,b:{user:{...pub(u),expiresAt}}};});
R('DELETE','/api/accounts/(\\d+)',async({user,m})=>{needMgr(user);const id=Number(m[1]);if(!user.developer&&user.id===id)throw HttpErr(400,'Tidak dapat menghapus akun sendiri.');const t=db.users.find(u=>u.id===id&&!u.system&&(user.role==='Owner'||u.createdBy===user.id));if(!t)throw HttpErr(404,'Akun tidak ditemukan atau bukan milik reseller ini.');t.active=false;t.expired=false;save();return {b:{ok:true}};});
R('GET','/api/servers',async({user})=>{if(user.trial)return {b:{servers:[]}};const rows=db.servers.filter(s=>s.userId===user.id).reverse();return {b:{servers:rows.map(s=>({id:Number(s.pteroId),identifier:s.identifier,name:s.name,paket:s.packageName,spec:`RAM ${s.memory} MB · Disk ${s.disk} MB · CPU ${s.cpu}%`,owner:user.username,createdAt:s.createdAt,status:'created',expiresAt:s.expiresAt||null,expired:!!s.suspended}))}};});
R('POST','/api/servers',async({user,body})=>{if(user.trial)throw HttpErr(403,'Mode Uji Coba tidak diizinkan membuat panel.');const m=missing();if(m.length)throw HttpErr(503,'Backend belum dikonfigurasi lengkap.'+(user.developer?' Kurang: '+m.join(', ')+'.':' Hubungi admin.'));
 const {name,memory,disk,cpu,packageName}=body;if(typeof name!=='string'||!/^[a-z0-9]{3,16}$/.test(name))throw HttpErr(400,'Nama server harus 3–16 huruf kecil/angka.');for(const [k,v] of Object.entries({memory,disk,cpu}))if(!Number.isInteger(v)||v<1||v>65536)throw HttpErr(400,`Resource ${k} tidak valid.`);
 let expiresAt=null;{const dur=body.duration===undefined?'permanent':body.duration;if(dur!=='permanent'){const dd=Number(dur);if(!Number.isInteger(dd)||dd<1||dd>3650)throw HttpErr(400,'Masa aktif server tidak valid.');expiresAt=new Date(Date.now()+dd*86400000).toISOString();}}
 const row=user.developer?devRow():user;if((row.createdCount||0)>=(limits[user.role]??1)&&!user.developer)throw HttpErr(403,'Kuota create server habis.');
 const c=cfg();let creds=null;
 if(!row.pteroUserId){const email=`${(user.developer?'developer':row.username).toLowerCase()}@${c.emailDomain}`,pw=crypto.randomBytes(18).toString('base64url');let found=null;try{const l=await app_('/api/application/users?filter[email]='+encodeURIComponent(email));found=(l.data||[]).find(x=>String(x.attributes.email).toLowerCase()===email);}catch{}
  if(found){row.pteroUserId=found.attributes.id;}else{const u=await app_('/api/application/users',{method:'POST',body:JSON.stringify({email,username:(user.developer?'developer':row.username),first_name:(user.developer?'developer':row.username),last_name:'Customer',password:pw})});row.pteroUserId=u.attributes.id;row.pteroPasswordEnc=enc(pw);row.pteroEmail=email;creds={url:user.developer?c.url:undefined,email,password:pw};}save();}
 let env={};try{env=JSON.parse(E.PTERO_ENV_JSON||'{}');}catch{throw HttpErr(500,'PTERO_ENV_JSON bukan JSON valid.');}
 const eg=await app_(`/api/application/nests/${encodeURIComponent(c.nest)}/eggs/${encodeURIComponent(c.egg)}?include=variables`);const ea=eg.attributes||{},defs={};for(const v of (ea.relationships?.variables?.data||[])){const a=v.attributes||{};if(a.env_variable)defs[a.env_variable]=a.default_value??'';}env={...defs,...env};
 const img=ea.docker_image||Object.values(ea.docker_images||{})[0]||'';
 const d=await app_('/api/application/servers',{method:'POST',body:JSON.stringify({name,user:Number(row.pteroUserId),egg:Number(c.egg),docker_image:c.dockerImage||img,startup:c.startup||ea.startup||'',environment:env,limits:{memory,swap:0,disk,io:500,cpu},feature_limits:{databases:0,allocations:1,backups:0},deploy:{locations:[Number(c.location)],dedicated_ip:false,port_range:[]},start_on_completion:true})});
 const s=d.attributes;db.servers.push({userId:row.id,pteroId:s.id,identifier:s.identifier,name:s.name,packageName:String(packageName||`${memory/1024} GB`),memory,disk,cpu,createdAt:new Date().toISOString(),expiresAt,suspended:false});row.createdCount=(row.createdCount||0)+1;save();
 return {s:201,b:{server:{id:s.id,identifier:s.identifier,name:s.name,status:'created'},pterodactylCredentials:creds}};});
R('POST','/api/integrations/client-token',async({user,body})=>{needDev(user);const key=String(body.token||'').trim();if(!/^ptlc_[A-Za-z0-9]{20,}$/.test(key))throw HttpErr(400,'Format PTLC tidak valid.');const c=cfg();let r;try{r=await fetch(c.url+'/api/client/account',{headers:{Authorization:'Bearer '+key,Accept:'Application/vnd.pterodactyl.v1+json'},signal:AbortSignal.timeout(15000)});}catch{throw HttpErr(502,'Tidak bisa menghubungi panel.');}if(!r.ok)throw HttpErr(401,'PTLC ditolak Pterodactyl. Periksa token dan akun.');db.cfg=db.cfg||{};db.cfg.ptlc_enc=enc(key);save();return {b:{ok:true,message:'PTLC berhasil diverifikasi dan disimpan terenkripsi.'}};});
R('GET','/api/integrations/client-token/status',async()=>({b:{connected:!!cfg().ptlc}}));
R('GET','/api/integrations/pterodactyl-credentials',async({user})=>{const row=user.developer?devRow():user;if(!row.pteroUserId||!row.pteroPasswordEnc)throw HttpErr(404,'Akun Pterodactyl belum dibuat.');const c=cfg();return {b:{url:user.developer?c.url:undefined,email:row.pteroEmail||`${(user.developer?'developer':row.username).toLowerCase()}@${c.emailDomain}`,password:dec(row.pteroPasswordEnc)},nostore:true};});
const owned=(user,id)=>{const row=user.developer?devRow():user;const s=db.servers.find(x=>x.identifier===id&&x.userId===row.id);if(!s)throw HttpErr(404,'Server tidak ditemukan pada akun ini.');if(s.suspended)throw HttpErr(403,'Masa aktif server sudah habis. Hubungi admin untuk perpanjang.');return s;};
R('GET','/api/servers/([A-Za-z0-9-]+)/resources',async({user,m})=>{owned(user,m[1]);const d=await cli_(`/api/client/servers/${m[1]}/resources`);return {b:{resources:d.attributes}};});
R('POST','/api/servers/([A-Za-z0-9-]+)/power',async({user,m,body})=>{owned(user,m[1]);const signal=String(body.signal||'');if(!['start','stop','restart','kill'].includes(signal))throw HttpErr(400,'Aksi power tidak valid.');await cli_(`/api/client/servers/${m[1]}/power`,{method:'POST',body:JSON.stringify({signal})});return {b:{ok:true,message:`Perintah ${signal} dikirim.`}};});
R('POST','/api/servers/([A-Za-z0-9-]+)/command',async({user,m,body})=>{owned(user,m[1]);const command=String(body.command||'').trim();if(!command||command.length>500)throw HttpErr(400,'Perintah wajib diisi (maksimal 500 karakter).');await cli_(`/api/client/servers/${m[1]}/command`,{method:'POST',body:JSON.stringify({command})});return {b:{ok:true,message:'Perintah console dikirim.'}};});

// ---------- Musik: pencarian lagu penuh via YouTube Data API (kunci disimpan di server) ----------
const YT_BASE=E.YT_API_BASE||'https://www.googleapis.com';
const ytKey=()=>(db.cfg&&db.cfg.ytkey_enc?dec(db.cfg.ytkey_enc):envv('YT_API_KEY'));
const mcache=new Map();
const decHtml=t=>String(t||'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n)));
async function ytSearch(q,key,cat,max){const u=new URL(YT_BASE+'/youtube/v3/search');u.search=new URLSearchParams({part:'snippet',type:'video',maxResults:String(max||20),videoEmbeddable:'true',videoSyndicated:'true',safeSearch:'moderate',q,key,...(cat?{videoCategoryId:'10'}:{})}).toString();let r;try{r=await fetch(u,{signal:AbortSignal.timeout(12000)});}catch{throw HttpErr(502,'Tidak bisa menghubungi YouTube.');}
 const d=await r.json().catch(()=>({}));if(!r.ok){const reason=d.error&&d.error.errors&&d.error.errors[0]&&d.error.errors[0].reason;throw HttpErr(r.status===403?503:502,reason==='quotaExceeded'?'Kuota pencarian harian habis. Coba lagi besok atau pakai tab Link.':'YouTube menolak permintaan. Periksa YouTube API Key.');}
 return (d.items||[]).filter(x=>x.id&&x.id.videoId).map(x=>({yt:x.id.videoId,title:decHtml(x.snippet&&x.snippet.title),artist:decHtml(x.snippet&&x.snippet.channelTitle),art:((x.snippet&&x.snippet.thumbnails&&(x.snippet.thumbnails.medium||x.snippet.thumbnails.default))||{}).url||''}));}
R('GET','/api/music/status',async()=>({b:{search:!!ytKey()}}));
R('GET','/api/music/search',async({req})=>{limit('ms'+req.ip,40,60000);const q=String(new URL(req.url,'http://x').searchParams.get('q')||'').trim().slice(0,100);if(q.length<2)throw HttpErr(400,'Ketik minimal 2 huruf.');const key=ytKey();if(!key)throw HttpErr(503,'Pencarian lagu penuh belum aktif. Hubungi Developer (butuh YouTube API Key).');
 const ck=q.toLowerCase(),hit=mcache.get(ck);if(hit&&Date.now()-hit.t<600000)return {b:{results:hit.r}};
 let res=await ytSearch(q,key,true);if(!res.length)res=await ytSearch(q,key,false);mcache.set(ck,{t:Date.now(),r:res});if(mcache.size>200)mcache.delete(mcache.keys().next().value);return {b:{results:res}};});
R('POST','/api/dev/music-key',async({user,body})=>{needDev(user);const key=String(body.key||'').trim();db.cfg=db.cfg||{};
 if(!key){delete db.cfg.ytkey_enc;save();mcache.clear();return {b:{ok:true,message:'Kunci pencarian dihapus.'}};}
 if(!/^[A-Za-z0-9_-]{20,80}$/.test(key))throw HttpErr(400,'Format YouTube API Key tidak valid.');
 await ytSearch('test',key,false,1);db.cfg.ytkey_enc=enc(key);save();mcache.clear();return {b:{ok:true,message:'Kunci diverifikasi dan disimpan. Pencarian lagu penuh aktif untuk semua akun.'}};});
// ---------- server HTTP ----------
const PUBLIC=new Set(['/api/health','/api/auth/register','/api/auth/login','/api/trial/verify','/api/dev/verify']);
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp'};
const allowed=(E.CORS_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
function send(res,s,b,extra={}){const t=JSON.stringify(b);res.writeHead(s,{'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra});res.end(t);}
const server=http.createServer(async(req,res)=>{
 req.ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
 const url=new URL(req.url,'http://x'),p=url.pathname;
 if(p.startsWith('/api/')){
  const origin=req.headers.origin;const cors={};if(origin){cors['Access-Control-Allow-Origin']=origin;cors['Vary']='Origin';cors['Access-Control-Allow-Headers']='Content-Type, Authorization';cors['Access-Control-Allow-Methods']='GET,POST,DELETE,OPTIONS';cors['Access-Control-Allow-Private-Network']='true';cors['Access-Control-Max-Age']='86400';}
  if(origin&&allowed.length&&!allowed.includes(origin)&&origin!==('http://'+req.headers.host)&&origin!==('https://'+req.headers.host)){return send(res,403,{error:'Origin tidak diizinkan oleh CORS.'});}
  if(req.method==='OPTIONS'){res.writeHead(204,cors);return res.end();}
  try{
   let raw='';for await(const ch of req){raw+=ch;if(raw.length>20000)throw HttpErr(413,'Data terlalu besar.');}
   let body={};if(raw){try{body=JSON.parse(raw);}catch{throw HttpErr(400,'JSON tidak valid.');}}
   limit('api'+req.ip,300,60000);
   for(const [m,re,fn] of routes){if(m!==req.method)continue;const mm=p.match(re);if(!mm)continue;const user=PUBLIC.has(p)?null:authUser(req);const out=await fn({req,body,user,m:mm});return send(res,out.s||200,out.b,{...cors,...(out.nostore?{'Cache-Control':'no-store'}:{})});}
   return send(res,404,{error:'Endpoint tidak ditemukan.'},cors);
  }catch(e){if(!e.status)console.error('Error:',e);return send(res,e.status||500,{error:e.status?e.message:'Terjadi kesalahan server.'},cors);}
 }
 // file statis (hanya index.html & aset publik)
 let f=p==='/'?'/index.html':p;f=path.normalize(f).replace(/^(\.\.[\/\\])+/,'');const ext=path.extname(f).toLowerCase();
 if(!MIME[ext]||f.split(/[\/\\]/).some(s=>s.startsWith('.'))||['/server.js','/package.json'].includes(f.replace(/\\/g,'/')))f='/index.html';
 fs.readFile(path.join(__dirname,f),(err,data)=>{if(err){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'text/html','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});res.end(data);});
});
// ---------- masa aktif server: server kadaluarsa otomatis disuspend (tidak dihapus) ----------
let sweeping=false;
async function sweepServers(){if(sweeping)return;sweeping=true;try{const now=Date.now();for(const s of db.servers){if(!s.expiresAt||s.suspended||new Date(s.expiresAt).getTime()>now)continue;
 try{await app_('/api/application/servers/'+s.pteroId+'/suspend',{method:'POST'});s.suspended=true;save();console.log('Server kadaluarsa disuspend:',s.name);}catch(e){if(e.status===404){s.suspended=true;save();}else console.error('Gagal suspend '+s.name+':',e.message);}}}catch(e){console.error('sweep:',e.message);}finally{sweeping=false;}}
setTimeout(sweepServers,Number(E.SWEEP_FIRST_MS||8000)).unref();setInterval(sweepServers,10*60*1000).unref();
init();
const port=Number(E.SERVER_PORT||E.PORT||3000); // Pterodactyl mengisi SERVER_PORT otomatis
server.listen(port,'0.0.0.0',()=>{console.log(`\nAzkasikecilxzz backend aktif · data: ${DB_FILE}\n`);console.log('Buka dari HP/PC ini      : http://localhost:'+port);const ifs=require('os').networkInterfaces();for(const n of Object.keys(ifs))for(const a of ifs[n]||[])if(a.family==='IPv4'&&!a.internal)console.log('Buka dari perangkat lain : http://'+a.address+':'+port+'  (harus satu WiFi)');if(E.SERVER_IP&&E.SERVER_IP!=='0.0.0.0')console.log('Alamat dari internet     : http://'+E.SERVER_IP+':'+port+'  (jika IP publik & port terbuka)');console.log('Cek status               : /api/health\n');});
server.on('error',e=>{if(e.code==='EADDRINUSE')console.error('Port '+port+' sudah dipakai. Ubah PORT di ENV.txt.');else console.error(e.message);process.exit(1);});
process.on('SIGTERM',()=>{saveNow();process.exit(0);});process.on('SIGINT',()=>{saveNow();process.exit(0);});
