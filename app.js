// CelestAr Hackatones · lógica. Dos "backends": Supabase (si config.js tiene claves) o demo local (navegador).
const CFG=window.CELESTAR_CONFIG||{};const REMOTE=!!(CFG.SUPABASE_URL&&CFG.SUPABASE_ANON_KEY);
const $=i=>document.getElementById(i);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const f=(x,d=2)=>x==null?"–":(+x).toFixed(d).replace(".",",");
const ESTADO={inscripcion:["Inscripción abierta","pill"],evaluacion:["En evaluación","pill eval"],finalizada:["Finalizada","pill fin"]};
const S={me:null,hacks:[],roles:{},proyectos:[],votos:[],pregs:{},done:{},ganadores:{},ranking:{},miembros:{},resp:{},nresp:{},sel:null,sub:"info",selp:null,nuevo:false,msg:""};
const PREG=[["¿Qué tan satisfecho/a quedaste con la hackatón en general?","escala"],["¿Qué tan clara fue la organización y la comunicación?","escala"],["¿Cómo fue el acompañamiento de mentores y jurado?","escala"],["¿Recomendarías CelestAr a otra persona?","escala"],["¿Qué fue lo mejor?","texto"],["¿Qué mejorarías?","texto"]];
const hk=id=>S.hacks.find(h=>h.id==id),rolEn=id=>S.roles[id],isAdmin=()=>!!S.me?.admin;

// ================= BACKEND SUPABASE =================
let sb=null;
const q=async p=>{const{data,error}=await p;if(error)throw new Error(error.message);return data};
const R={
 async init(){await new Promise((ok,no)=>{const e=document.createElement("script");e.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";e.onload=ok;e.onerror=()=>no(new Error("No se pudo cargar la librería (¿sin internet?)"));document.head.appendChild(e)});
  sb=supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY);await R.refresh()},
 async refresh(){
  const{data:{session}}=await sb.auth.getSession();const u=session?.user;
  S.hacks=(await q(sb.from("hackatones").select("*").order("fecha",{ascending:false,nullsFirst:false}))).map(h=>({id:h.id,nombre:h.nombre,lugar:h.lugar,fecha:h.fecha,descripcion:h.descripcion,estado:h.estado,desempate:h.desempate,publicar:h.resultados_publicados}));
  Object.assign(S,{me:null,roles:{},proyectos:[],votos:[],pregs:{},done:{},ganadores:{},ranking:{},miembros:{},resp:{},nresp:{}});
  if(u){
   const per=await q(sb.from("perfiles").select("*").eq("id",u.id).maybeSingle());S.me={id:u.id,nombre:per?.nombre||u.email,admin:!!per?.es_admin};
   (await q(sb.from("miembros_evento").select("*").eq("user_id",u.id))).forEach(m=>S.roles[m.evento_id]=m.rol);
   const mios=new Set((await q(sb.from("integrantes_proyecto").select("proyecto_id").eq("user_id",u.id))).map(x=>x.proyecto_id));
   S.proyectos=(await q(sb.from("proyectos").select("*,archivos_proyecto(*)").order("creado_en"))).map(p=>({id:p.id,h:p.evento_id,nombre:p.nombre,equipo:p.equipo,desc:p.descripcion,mio:mios.has(p.id),archivos:(p.archivos_proyecto||[]).map(a=>({id:a.id,t:a.tipo,nombre:a.nombre,url:a.tipo=="link"?a.url_o_path:null,path:a.tipo=="archivo"?a.url_o_path:null}))}));
   S.votos=(await q(sb.from("votos").select("*"))).map(v=>({p:v.proyecto_id,j:v.juez_id,n:v.nota,c:v.comentario}));
   (await q(sb.from("encuesta_preguntas").select("*").order("orden"))).forEach(p=>(S.pregs[p.evento_id]=S.pregs[p.evento_id]||[]).push({id:p.id,t:p.texto,tipo:p.tipo}));
   (await q(sb.from("encuesta_completada").select("*"))).forEach(d=>{if(d.user_id==u.id)S.done[d.evento_id]=true;S.nresp[d.evento_id]=(S.nresp[d.evento_id]||0)+1});
   if(S.me.admin){
    for(const h of S.hacks){
     S.ranking[h.id]=(await q(sb.rpc("ranking",{ev:h.id}))).map(r=>({pid:r.proyecto_id,nombre:r.nombre,equipo:r.equipo,promedio:r.promedio,votos:r.votos,mediana:r.mediana,c10:r.cant_10,pos:r.posicion}));
     S.miembros[h.id]=(await q(sb.rpc("miembros_de",{ev:h.id}))).map(m=>({uid:m.user_id,nombre:m.nombre,email:m.email,rol:m.rol,menor:m.es_menor,cons:m.consentimiento}));}
    (await q(sb.from("encuesta_respuestas").select("*"))).forEach(r=>(S.resp[r.evento_id]=S.resp[r.evento_id]||[]).push({q:r.pregunta_id,num:r.valor_num,texto:r.valor_texto}));
    const per=await q(sb.from("perfiles").select("id,nombre"));S.nombres=Object.fromEntries(per.map(p=>[p.id,p.nombre]));}
  }
  for(const h of S.hacks.filter(h=>h.estado=="finalizada"&&h.publicar))S.ganadores[h.id]=await q(sb.rpc("ganadores",{ev:h.id}));
 },
 async login(email,pw){const{error}=await sb.auth.signInWithPassword({email,password:pw});if(error)throw new Error(error.message=="Invalid login credentials"?"Mail o contraseña incorrectos":error.message)},
 async signup(email,pw,nombre){const{data,error}=await sb.auth.signUp({email,password:pw,options:{data:{nombre}}});if(error)throw new Error(error.message);return !!data.session},
 async logout(){await sb.auth.signOut()},
 async reset(email){const{error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw new Error(error.message)},
 async crearHack(o){await q(sb.rpc("crear_hackaton",{p_nombre:o.nombre,p_lugar:o.lugar||null,p_fecha:o.fecha||null,p_desc:o.descripcion||null}))},
 async borrarHack(id){await q(sb.from("hackatones").delete().eq("id",id))},
 async setHack(id,p){const m={...p};if("publicar"in m){m.resultados_publicados=m.publicar;delete m.publicar}await q(sb.from("hackatones").update(m).eq("id",id))},
 async addMiembro(h,email,rol,menor,cons){await q(sb.rpc("agregar_miembro",{ev:h,p_email:email,p_rol:rol,p_menor:menor,p_cons:cons}))},
 async quitarMiembro(h,uid){await q(sb.rpc("quitar_miembro",{ev:h,uid}))},
 async guardarProy(h,o){const mio=S.proyectos.find(p=>p.h==h&&p.mio);if(mio)await q(sb.from("proyectos").update({nombre:o.nombre,equipo:o.equipo,descripcion:o.desc}).eq("id",mio.id));else await q(sb.rpc("crear_proyecto",{ev:h,p_nombre:o.nombre,p_equipo:o.equipo,p_desc:o.desc}))},
 async addLink(pid,url){await q(sb.from("archivos_proyecto").insert({proyecto_id:pid,tipo:"link",nombre:url.slice(0,200),url_o_path:url}))},
 async addFile(h,pid,file){const safe=file.name.replace(/[^\w.\-]+/g,"_").slice(-80),path=`${h}/${pid}/${crypto.randomUUID()}-${safe}`;
  const{error}=await sb.storage.from("proyectos").upload(path,file);if(error)throw new Error(error.message);
  await q(sb.from("archivos_proyecto").insert({proyecto_id:pid,tipo:"archivo",nombre:file.name.slice(0,200),url_o_path:path}))},
 async delArch(a){if(a.path)await sb.storage.from("proyectos").remove([a.path]);await q(sb.from("archivos_proyecto").delete().eq("id",a.id))},
 async fileUrl(a){const{data,error}=await sb.storage.from("proyectos").createSignedUrl(a.path,300);if(error)throw new Error(error.message);return data.signedUrl},
 async votar(pid,n,c){await q(sb.rpc("votar",{pr:pid,p_nota:n,p_com:c||""}))},
 async enviarEnc(h,vals){const pr=S.pregs[h];await q(sb.rpc("responder_encuesta",{ev:h,respuestas:pr.map((p,i)=>({pregunta_id:p.id,num:p.tipo=="escala"?vals[i]:"",texto:p.tipo=="texto"?vals[i]:""}))}))}
};

// ================= BACKEND LOCAL (demo) =================
const KEY="celestar-hackatones-demo-v2";let db,lu=localStorage.getItem(KEY+"u")||"";
function seed(){const pq=()=>PREG.map((p,i)=>({id:"q"+i,t:p[0],tipo:p[1]}));return{
 users:[{id:"a1",n:"Admin CelestAr",admin:true},{id:"j1",n:"Juez Martín"},{id:"j2",n:"Jueza Lucía"},{id:"j3",n:"Juez Pablo"},{id:"p1",n:"Participante Nova"},{id:"p2",n:"Participante Orión"},{id:"p3",n:"Participante Vega"},{id:"p4",n:"Participante Lira"},{id:"p5",n:"Participante Sol"}],
 hacks:[
  {id:"h1",nombre:"Hackatón de ejemplo",lugar:"Ciudad de ejemplo",fecha:"2027-03-20",descripcion:"Un día para crear soluciones con ciencia y tecnología.",estado:"evaluacion",desempate:"mediana",publicar:false,preguntas:pq()},
  {id:"h2",nombre:"Hackatón de ejemplo II",lugar:"Otra ciudad de ejemplo",fecha:"2027-06-12",descripcion:"Próxima edición.",estado:"inscripcion",desempate:"mediana",publicar:false,preguntas:pq()},
  {id:"h0",nombre:"Hackatón de ejemplo 2026",lugar:"Ciudad de ejemplo",fecha:"2026-10-10",descripcion:"Primera edición.",estado:"finalizada",desempate:"mediana",publicar:true,preguntas:pq()}],
 miembros:[..."j1 j2 j3".split(" ").map(u=>({h:"h1",u,rol:"juez"})),..."p1 p2 p3 p4".split(" ").map(u=>({h:"h1",u,rol:"participante"})),{h:"h2",u:"p5",rol:"participante"},{h:"h0",u:"p1",rol:"participante"},{h:"h0",u:"j1",rol:"juez"},{h:"h0",u:"j2",rol:"juez"}],
 proyectos:[
  {id:"x1",h:"h1",nombre:"Riego inteligente",equipo:"Nova",desc:"Sensor de humedad con alertas.",ints:["p1"],archivos:[{id:"a1",t:"link",nombre:"https://example.com/repo",url:"https://example.com/repo"}]},
  {id:"x2",h:"h1",nombre:"Mapa de reciclaje",equipo:"Orión",desc:"App colaborativa de puntos verdes.",ints:["p2"],archivos:[{id:"a2",t:"archivo",nombre:"presentacion.pdf"}]},
  {id:"x3",h:"h1",nombre:"Tutor de matemática",equipo:"Vega",desc:"Asistente con ejercicios adaptativos.",ints:["p3"],archivos:[]},
  {id:"x4",h:"h1",nombre:"Biblioteca sonora",equipo:"Lira",desc:"Audiolibros para personas con baja visión.",ints:["p4","j2"],archivos:[]},
  {id:"y1",h:"h0",nombre:"Energía solar escolar",equipo:"Aurora",desc:"Monitor de paneles para escuelas.",ints:["p1"],archivos:[]},
  {id:"y2",h:"h0",nombre:"Huerta conectada",equipo:"Brote",desc:"Huerta con sensores.",ints:[],archivos:[]}],
 votos:[{p:"x1",j:"j1",n:9,c:"Muy bien resuelto"},{p:"x1",j:"j2",n:8,c:""},{p:"x2",j:"j1",n:8,c:""},{p:"x2",j:"j2",n:9,c:""},{p:"x3",j:"j1",n:7,c:""},{p:"y1",j:"j1",n:10,c:""},{p:"y1",j:"j2",n:9,c:""},{p:"y2",j:"j1",n:7,c:""},{p:"y2",j:"j2",n:8,c:""}],resp:[],done:[]}}
const sv=()=>localStorage.setItem(KEY,JSON.stringify(db));
const med=a=>{if(!a.length)return null;a=[...a].sort((x,y)=>x-y);const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2};
function rankLocal(h){const H=db.hacks.find(x=>x.id==h);const rows=db.proyectos.filter(p=>p.h==h).map(p=>{const v=db.votos.filter(x=>x.p==p.id).map(x=>x.n);return{pid:p.id,nombre:p.nombre,equipo:p.equipo,descripcion:p.desc,promedio:v.length?+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(2):null,votos:v.length,mediana:med(v),c10:v.filter(x=>x==10).length}});
 const key=r=>[r.promedio??-1,H.desempate=="mediana"?(r.mediana??-1):H.desempate=="cantidad_10"?r.c10:0].join();
 rows.sort((a,b)=>{const A=key(a).split(",").map(Number),B=key(b).split(",").map(Number);return B[0]-A[0]||B[1]-A[1]});
 rows.forEach((r,i)=>r.pos=i&&key(rows[i-1])==key(r)?rows[i-1].pos:i+1);return rows}
const L={
 async init(){db=JSON.parse(localStorage.getItem(KEY)||"null")||seed();await L.refresh()},
 async refresh(){const u=db.users.find(x=>x.id==lu);
  S.hacks=db.hacks.map(({preguntas,...h})=>h).sort((a,b)=>(b.fecha||"").localeCompare(a.fecha||""));
  Object.assign(S,{me:u?{id:u.id,nombre:u.n,admin:!!u.admin}:null,roles:{},proyectos:[],votos:[],pregs:{},done:{},ganadores:{},ranking:{},miembros:{},resp:{},nresp:{},nombres:Object.fromEntries(db.users.map(x=>[x.id,x.n]))});
  if(u){db.miembros.filter(m=>m.u==u.id).forEach(m=>S.roles[m.h]=m.rol);
   S.proyectos=db.proyectos.filter(p=>u.admin||p.ints.includes(u.id)||(S.roles[p.h]=="juez"&&db.hacks.find(h=>h.id==p.h).estado!="inscripcion")).map(p=>({id:p.id,h:p.h,nombre:p.nombre,equipo:p.equipo,desc:p.desc,mio:p.ints.includes(u.id),archivos:p.archivos}));
   S.votos=db.votos.filter(v=>u.admin||v.j==u.id);
   db.hacks.forEach(h=>{if(u.admin||S.roles[h.id])S.pregs[h.id]=h.preguntas;if(db.done.some(d=>d.h==h.id&&d.u==u.id))S.done[h.id]=true;S.nresp[h.id]=db.done.filter(d=>d.h==h.id).length});
   if(u.admin)db.hacks.forEach(h=>{S.ranking[h.id]=rankLocal(h.id);S.miembros[h.id]=db.miembros.filter(m=>m.h==h.id).map(m=>({uid:m.u,nombre:db.users.find(x=>x.id==m.u).n,email:m.u+"@demo.local",rol:m.rol,menor:!!m.menor,cons:!!m.cons}));S.resp[h.id]=db.resp.filter(r=>r.h==h.id)})}
  db.hacks.filter(h=>h.estado=="finalizada"&&h.publicar).forEach(h=>S.ganadores[h.id]=rankLocal(h.id).filter(r=>r.pos==1&&r.promedio!=null).map(r=>({nombre:r.nombre,equipo:r.equipo,descripcion:r.descripcion,promedio:r.promedio,posicion:1})))},
 async login(){},async signup(){return true},async logout(){lu="";localStorage.setItem(KEY+"u","")},
 async crearHack(o){db.hacks.push({id:"h"+Date.now(),nombre:o.nombre,lugar:o.lugar,fecha:o.fecha,descripcion:o.descripcion,estado:"inscripcion",desempate:"mediana",publicar:false,preguntas:PREG.map((p,i)=>({id:"q"+i,t:p[0],tipo:p[1]}))});sv()},
 async borrarHack(id){db.hacks=db.hacks.filter(h=>h.id!=id);db.proyectos=db.proyectos.filter(p=>p.h!=id);sv()},
 async setHack(id,p){Object.assign(db.hacks.find(h=>h.id==id),p);sv()},
 async addMiembro(h,email,rol,menor,cons){const u=db.users.find(x=>x.id+"@demo.local"==email.trim().toLowerCase());if(!u)throw new Error("Esa persona todavía no se registró en la web (en la demo: j1, p1, p5…@demo.local)");db.miembros=db.miembros.filter(m=>!(m.h==h&&m.u==u.id));db.miembros.push({h,u:u.id,rol,menor,cons});sv()},
 async quitarMiembro(h,uid){db.miembros=db.miembros.filter(m=>!(m.h==h&&m.u==uid));sv()},
 async guardarProy(h,o){let p=db.proyectos.find(x=>x.h==h&&x.ints.includes(lu));if(p)Object.assign(p,{nombre:o.nombre,equipo:o.equipo,desc:o.desc});else db.proyectos.push({id:"x"+Date.now(),h,nombre:o.nombre,equipo:o.equipo,desc:o.desc,ints:[lu],archivos:[]});sv()},
 async addLink(pid,url){db.proyectos.find(p=>p.id==pid).archivos.push({id:"a"+Date.now(),t:"link",nombre:url,url});sv()},
 async addFile(h,pid,file){db.proyectos.find(p=>p.id==pid).archivos.push({id:"a"+Date.now(),t:"archivo",nombre:file.name});sv()},
 async delArch(a){db.proyectos.forEach(p=>p.archivos=p.archivos.filter(x=>x.id!=a.id));sv()},
 async fileUrl(){throw new Error("En la demo los archivos no se guardan (solo el nombre)")},
 async votar(pid,n,c){const p=db.proyectos.find(x=>x.id==pid),H=db.hacks.find(h=>h.id==p.h);if(H.estado!="evaluacion")throw new Error("La votación no está abierta");if(p.ints.includes(lu))throw new Error("No podés votar un proyecto de tu propio equipo");
  let v=db.votos.find(x=>x.p==pid&&x.j==lu);if(v){v.n=n;v.c=c}else db.votos.push({p:pid,j:lu,n,c});sv()},
 async enviarEnc(h,vals){const H=db.hacks.find(x=>x.id==h);H.preguntas.forEach((p,i)=>db.resp.push({h,q:p.id,num:p.tipo=="escala"?+vals[i]||null:null,texto:p.tipo=="texto"?vals[i]:null}));db.done.push({h,u:lu});sv()}
};
const B=REMOTE?R:L;

// ================= UI =================
function toast(m,err){const t=$("toast");t.innerHTML=`<div class="${err?"err":"okb"}">${err?"":"✔ "}${esc(m)}</div>`;clearTimeout(toast.t);toast.t=setTimeout(()=>t.innerHTML="",err?6000:3500)}
async function act(fn,ok){document.body.classList.add("busy");try{await fn();await B.refresh();if(ok)toast(ok)}catch(e){toast(e.message||String(e),1)}document.body.classList.remove("busy");render()}
const val=id=>($(id)?.value||"").trim();
function render(){renderSesion();renderHero();renderHacks();renderPasadas()}
function renderSesion(){
 if(!REMOTE){const d=$("demo");d.style.display="block";d.innerHTML=`🧪 Demo local (datos solo en este navegador). Ingresar como <select onchange="lu=this.value;localStorage.setItem(KEY+'u',lu);S.sub='info';act(async()=>{})"><option value="">Visitante (sin ingresar)</option>${db.users.map(u=>`<option value="${u.id}" ${u.id==lu?"selected":""}>${esc(u.n)}${u.admin?" (admin)":""}</option>`).join("")}</select> <a href="#" onclick="if(confirm('¿Reiniciar la demo?')){localStorage.removeItem(KEY);location.reload()}return false">Reiniciar</a>`;
  $("sesion").innerHTML=S.me?`<span class="small">${esc(S.me.nombre)}</span>`:"";return}
 $("sesion").innerHTML=S.me?`<span class="lk small" style="color:var(--bright)">${esc(S.me.nombre)}${S.me.admin?" · admin":""}</span> <button class="btn sm ghost" style="margin:0" onclick="salir()">Salir</button>`:`<button class="btn sm sky" style="margin:0" onclick="abrirLogin()">Ingresar</button>`}
function misRoles(){const r=[];if(S.me?.admin)r.push("admin");Object.values(S.roles).forEach(x=>{if(!r.includes(x))r.push(x)});return r}
function renderHero(){const m=S.me;$("hello").innerHTML=m?`<span class="hello">👋 Hola, ${esc(m.nombre)}</span>`:"";
 $("heroCta").innerHTML=m?`<a class="btn sky" href="#hackatones">Ir a mi hackatón</a><a class="btn ghost" href="#quienes">Quiénes somos</a>`:`<button class="btn sky" onclick="abrirLogin('up')">Crear mi cuenta</button><a class="btn ghost" href="#hackatones">Ver hackatones</a>`;
 $("hackLead").textContent=m?(m.admin?"Creá y administrá las hackatones desde acá.":"Elegí tu hackatón: te vamos a mostrar qué te toca hacer ahora."):"Elegí una hackatón para ver de qué se trata. Para participar o ser jurado, ingresá con tu cuenta."}
function renderHacks(){
 const act_=S.hacks.filter(h=>h.estado!="finalizada"),cur=hk(S.sel);if(!cur)S.sel=act_[0]?.id||null;
 const tabsH=[...act_];if(hk(S.sel)&&hk(S.sel).estado=="finalizada")tabsH.push(hk(S.sel));
 let out=`<div class="tabs">${tabsH.map(h=>`<span class="tab ${h.id==S.sel&&!S.nuevo?"on":""}"><button onclick="selHack('${h.id}')">${esc(h.nombre)}</button>${isAdmin()?`<button class="x" title="Eliminar esta hackatón" onclick="borrarHack('${h.id}')">✕</button>`:""}</span>`).join("")}${isAdmin()?`<span class="tab new ${S.nuevo?"on":""}"><button onclick="S.nuevo=true;render()">＋ Nueva hackatón / evento</button></span>`:""}</div>`;
 if(S.nuevo&&isAdmin())out+=`<div class="card"><h3>Nueva hackatón / evento</h3><p class="small">Nace con la plantilla completa: proyectos, jurado, votación 1–10, resultados y encuesta de satisfacción.</p><label>Nombre (ej.: Hackatón de [lugar])</label><input id="nn" maxlength="120"><label>Lugar</label><input id="nl" maxlength="120"><label>Fecha</label><input id="nf" type="date"><label>Descripción</label><textarea id="nd" maxlength="2000"></textarea><button class="btn" onclick="crearHack()">Crear</button><button class="btn sec" onclick="S.nuevo=false;render()">Cancelar</button></div>`;
 else out+=S.sel?detalle(S.sel):`<div class="card empty"><span class="ico">🛰️</span><h3>Pronto anunciamos la próxima hackatón</h3><p>${isAdmin()?"Creá una con el botón \"＋ Nueva\" de arriba.":"Mientras tanto, mirá las hackatones pasadas más abajo o seguinos para enterarte primero."}</p></div>`;
 $("hacks").innerHTML=out}
function subs(h){const r=rolEn(h.id),a=isAdmin();return[["info","Información"],...(a||r?[["proyectos",r=="participante"?"Mi proyecto":"Proyectos"]]:[]),...(r=="juez"&&h.estado=="evaluacion"?[["evaluar","Evaluar"]]:[]),["resultados","Resultados"],...(r=="participante"||a?[["encuesta","Encuesta"]]:[]),...(a?[["admin","Administrar"]]:[])]}
function detalle(id){const h=hk(id);const ss=subs(h);if(!ss.some(s=>s[0]==S.sub))S.sub="info";
 const ord=["inscripcion","evaluacion","finalizada"],ix=ord.indexOf(h.estado);
 return`<div class="card"><h3 style="font-size:22px">${esc(h.nombre)}</h3><span class="small">${esc([h.lugar,fechaAr(h.fecha)].filter(Boolean).join(" · "))}</span>
 <div class="steps">${["Inscripción","Evaluación","Finalizada"].map((t,i)=>`<div class="${i<ix?"done":i==ix?"cur":""}">${t}</div>`).join("")}</div></div>${siguiente(h)}
 <div class="sub">${ss.map(s=>`<button class="${S.sub==s[0]?"on":""}" onclick="S.sub='${s[0]}';render()">${s[1]}</button>`).join("")}</div>${V[S.sub](h)}`}
function fechaAr(d){if(!d)return"";const[y,m,dd]=d.split("-");return`${+dd}/${+m}/${y}`}
function go(sub,btn){return`<button class="btn sky" onclick="S.sub='${sub}';render();$('hacks').scrollIntoView()">${btn}</button>`}
function siguiente(h){const r=rolEn(h.id),e=h.estado;let ico,t,p,c="";
 if(!S.me){ico="👋";t="Sumate a esta hackatón";p="Creá tu cuenta gratis para participar o ser jurado.";c=`<button class="btn sky" onclick="abrirLogin('up')">Crear mi cuenta</button>`}
 else if(isAdmin()&&!r){const n=(S.proyectos.filter(x=>x.h==h.id)).length,nm=(S.miembros[h.id]||[]).length;
  if(!nm){ico="👥";t="Sumá al jurado y a los participantes";p="Primero se registran en la web; después los agregás con su mail.";c=go("admin","Ir a Administrar")}
  else if(e=="inscripcion"){ico="📥";t=`${n} proyecto${n==1?"":"s"} cargado${n==1?"":"s"}`;p="Cuando cierre la inscripción, pasá la hackatón a \"Evaluación\".";c=go("admin","Cambiar estado")}
  else if(e=="evaluacion"){ico="⭐";t="El jurado está votando";p="Mirá cómo viene la votación en Resultados. Al terminar, pasala a \"Finalizada\".";c=go("resultados","Ver resultados")}
  else{ico=h.publicar?"🏆":"📣";t=h.publicar?"Resultados publicados":"Falta publicar los ganadores";p=h.publicar?"Los ganadores ya se ven en la web pública.":"Cuando estés listo/a, tildá \"Publicar ganadores\".";c=go("admin","Administrar")}}
 else if(!r){ico="✉️";t="Todavía no estás en esta hackatón";p="Escribinos con el mail de tu cuenta y te sumamos.";c=`<a class="btn sky" href="mailto:celestarargentina@gmail.com?subject=Quiero%20participar">Escribirnos</a>`}
 else if(r=="participante"){const m=S.proyectos.find(x=>x.h==h.id&&x.mio);
  if(e=="inscripcion"){if(!m){ico="📝";t="Cargá tu proyecto";p="Es lo primero que te toca: nombre, equipo y una descripción corta.";c=go("proyectos","Cargar mi proyecto")}else if(!m.archivos.length){ico="📎";t="Sumá documentación";p="Tu proyecto ya está cargado. Podés agregar links o archivos para que el jurado lo entienda mejor.";c=go("proyectos","Agregar documentación")}else{ico="✅";t="¡Tu proyecto está listo!";p="Podés editarlo hasta que cierre la inscripción.";c=go("proyectos","Ver mi proyecto")}}
  else if(e=="evaluacion"){ico="⏳";t="El jurado está evaluando";p="Tu proyecto ya no se puede editar. Pronto se conocen los resultados."}
  else if(!S.done[h.id]){ico="💬";t="Contanos cómo te fue";p="La encuesta es anónima y tarda 2 minutos.";c=go("encuesta","Completar la encuesta")}
  else{ico="🏆";t="¡Gracias por participar!";p="Mirá los resultados.";c=go("resultados","Ver resultados")}}
 else{const ps=S.proyectos.filter(x=>x.h==h.id&&!x.mio),f_=ps.filter(x=>!S.votos.some(v=>v.p==x.id&&v.j==S.me.id)).length;
  if(e=="inscripcion"){ico="⏳";t="Todavía no empezó la evaluación";p="Los equipos están cargando sus proyectos. Te avisamos cuando puedas votar."}
  else if(e=="evaluacion"){if(f_){ico="⭐";t=`Te faltan ${f_} proyecto${f_==1?"":"s"} por votar`;p="Una nota del 1 al 10 y, si querés, un comentario.";c=go("evaluar","Ir a votar")}else{ico="✅";t="¡Votaste todos los proyectos!";p="Podés cambiar tus notas mientras dure la evaluación.";c=go("evaluar","Revisar mis notas")}}
  else{ico="🏆";t="La hackatón terminó";p="Gracias por ser parte del jurado.";c=go("resultados","Ver resultados")}}
 return`<div class="next"><span class="ico">${ico}</span><div class="tx"><h3>${t}</h3><p>${p}</p></div>${c}</div>`}
const V={
info(h){const r=rolEn(h.id);return`<div class="card">${esc(h.descripcion||"Más información muy pronto.")}</div>`+
 (!S.me?`<div class="card"><b>¿Querés participar o ser jurado?</b><br>Creá tu cuenta o ingresá, y escribinos a <a href="mailto:celestarargentina@gmail.com">celestarargentina@gmail.com</a> para que te sumemos a esta hackatón.<br><button class="btn" onclick="abrirLogin()">Ingresar / crear cuenta</button></div>`
 :r?`<div class="card">Estás en esta hackatón como <b>${r=="juez"?"jurado":"participante"}</b>. ${h.estado=="inscripcion"?(r=="participante"?"Ya podés cargar tu proyecto en \"Mi proyecto\".":"La evaluación empieza cuando termine la inscripción."):h.estado=="evaluacion"?(r=="juez"?"Ya podés votar en \"Evaluar\".":"La carga está cerrada: el jurado está evaluando."):"Mirá los resultados y completá la encuesta."}</div>`
 :isAdmin()?"":`<div class="card">Todavía no estás inscripto/a en esta hackatón. Escribinos a <a href="mailto:celestarargentina@gmail.com">celestarargentina@gmail.com</a> con el mail con el que te registraste. Si sos menor de 18, necesitamos la autorización de tu madre, padre o tutor.</div>`)},
proyectos(h){const r=rolEn(h.id),ps=S.proyectos.filter(p=>p.h==h.id);
 if(r=="participante"){const m=ps.find(p=>p.mio),ab=h.estado=="inscripcion";
  return(ab?`<div class="card"><h3>${m?"Tu proyecto":"Cargá tu proyecto"}</h3><label>Nombre del proyecto</label><input id="pn" maxlength="120" value="${esc(m?.nombre)}"><label>Nombre del equipo (o alias)</label><input id="pe" maxlength="80" value="${esc(m?.equipo)}"><label>Descripción</label><textarea id="pd" maxlength="2000">${esc(m?.desc)}</textarea><p class="small">⚠️ No cargues datos personales (DNI, domicilio, teléfono) ni fotos de menores. El nombre del equipo puede ser un alias: si ganan, se muestra públicamente.</p><button class="btn" onclick="guardarProy('${h.id}')">${m?"Guardar cambios":"Crear proyecto"}</button></div>`:`<div class="warn">La carga está cerrada (${ESTADO[h.estado][0].toLowerCase()}).</div>`)+(m?cardProy(m,ab):"")+(m&&ab?`<div class="card"><h3>Agregar documentación</h3><label>Link (https://…)</label><input id="al" placeholder="https://…"><button class="btn sec" onclick="addLink('${m.id}')">Agregar link</button><label>Archivo (hasta 10 MB; evitá imágenes de menores)</label><input id="af" type="file"><button class="btn sec" onclick="addFile('${h.id}','${m.id}')">Subir archivo</button></div>`:"")}
 if(h.estado=="inscripcion"&&!isAdmin())return`<div class="card empty"><span class="ico">⏳</span><h3>Los proyectos se habilitan cuando empieza la evaluación</h3></div>`;
 return ps.map(p=>cardProy(p,false)).join("")||`<div class="card empty"><span class="ico">🌱</span><h3>Todavía no hay proyectos</h3><p>Cuando los equipos suban los suyos, aparecen acá.</p></div>`},
evaluar(h){const ps=S.proyectos.filter(p=>p.h==h.id);if(!S.selp||!ps.some(p=>p.id==S.selp))S.selp=ps[0]?.id;const p=ps.find(x=>x.id==S.selp),v=S.votos.find(x=>x.p==S.selp&&x.j==S.me.id);
 return`<p class="small">Tus votos son individuales: nadie más los ve. Votaste ${S.votos.filter(x=>x.j==S.me.id&&ps.some(p=>p.id==x.p)).length} de ${ps.filter(x=>!x.mio).length}.</p><div class="row"><div>${ps.map(x=>{const vv=S.votos.find(y=>y.p==x.id&&y.j==S.me.id);return`<div class="card selc ${x.id==S.selp?"on":""}" onclick="S.selp='${x.id}';S.msg='';render()"><b>${esc(x.nombre)}</b> <span class="small">· ${vv?"tu nota: "+vv.n:"sin votar"}</span></div>`}).join("")}${p?cardProy(p,false):""}</div>
 <div class="card vote" style="align-self:start;position:sticky;top:70px"><h3>Tu voto</h3>${!p?"":p.mio?`<div class="err">Sos integrante de este proyecto: no podés votarlo.</div>`:`<div class="notas">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button class="${v?.n==n?"on":""}" onclick="votar(${n})">${n}</button>`).join("")}</div><label>Comentario (opcional)</label><textarea id="vc" maxlength="1000">${esc(v?.c||"")}</textarea><button class="btn" onclick="comentar()">Guardar comentario</button><p class="small">${S.msg||(v?"Podés cambiar tu voto mientras dure la evaluación.":"Elegí una nota de 1 a 10.")}</p>`}</div></div>`},
resultados(h){
 if(!isAdmin()){if(h.estado!="finalizada")return`<div class="warn">Los resultados se muestran cuando la hackatón finaliza.</div>`;if(!h.publicar)return`<div class="warn">Los resultados todavía no fueron publicados.</div>`;return ganadoresHtml(h.id)}
 const R_=S.ranking[h.id]||[],conv=R_.filter(r=>r.promedio!=null),top=conv.filter(r=>r.pos==1),vs=S.votos.filter(v=>(S.proyectos.find(p=>p.id==v.p)||{}).h==h.id),all=vs.map(v=>v.n),jueces=(S.miembros[h.id]||[]).filter(m=>m.rol=="juez");
 const dist=[...Array(10)].map((_,i)=>all.filter(n=>n==i+1).length),mx=Math.max(1,...dist),rs=S.resp[h.id]||[],pg=S.pregs[h.id]||[];
 return`${!h.publicar?`<div class="warn">Vista de admin: todavía no se publicaron resultados (Administrar → Publicar).</div>`:""}
 <div class="stats"><div class="stat"><b>${R_.length}</b>proyectos</div><div class="stat"><b>${vs.length}/${R_.length*jueces.length}</b>votos emitidos</div><div class="stat"><b>${f(all.length?all.reduce((a,b)=>a+b,0)/all.length:null)}</b>promedio general</div><div class="stat"><b>${top.length>1?"Empate":top[0]?esc(top[0].nombre):"–"}</b>${top.length>1?top.length+" en 1.º lugar":"ganador/a"}</div><div class="stat"><b>${S.nresp[h.id]||0}</b>encuestas</div></div>
 ${top.length>1?`<div class="warn">Empate en el 1.º puesto aun con la regla de desempate (${{mediana:"mediana",cantidad_10:"cantidad de 10",ninguno:"sin desempate"}[h.desempate]}): ${top.map(t=>esc(t.nombre)).join(" y ")}. Decide la organización.</div>`:""}
 <div class="card"><h3>Ranking</h3><div class="tw"><table><tr><th>#</th><th>Proyecto</th><th>Equipo</th><th class="n">Promedio</th><th class="n">Votos</th><th class="n">Mediana</th><th class="n">Cant. 10</th><th></th></tr>${R_.map(r=>`<tr class="${r.pos==1&&r.promedio!=null?"win":""}"><td>${r.promedio==null?"–":r.pos+"º"}</td><td>${esc(r.nombre)}</td><td>${esc(r.equipo)}</td><td class="n">${f(r.promedio)}</td><td class="n">${r.votos}</td><td class="n">${f(r.mediana,1)}</td><td class="n">${r.c10}</td><td>${R_.filter(x=>x.pos==r.pos&&x.promedio!=null).length>1&&r.promedio!=null?'<span class="pill eval">empate</span>':""}</td></tr>`).join("")}</table></div></div>
 <div class="card"><h3>Distribución de notas</h3>${dist.map((c,i)=>`<div>${String(i+1).padStart(2," ")} <span class="bar" style="width:${c/mx*70}%"></span> ${c}</div>`).join("")}</div>
 <div class="card"><h3>Participación del jurado</h3>${jueces.map(j=>`<div>${esc(j.nombre)}: ${vs.filter(v=>v.j==j.uid).length} votos</div>`).join("")||"<span class='small'>Sin jurado cargado.</span>"}</div>
 <div class="card"><h3>Encuesta de satisfacción (anónima)</h3>${S.nresp[h.id]?pg.map(p=>{const rr=rs.filter(r=>r.q==p.id);return p.tipo=="escala"?`<div>${esc(p.t)} <b>${f(rr.filter(r=>r.num).reduce((a,r)=>a+r.num,0)/(rr.filter(r=>r.num).length||1),1)}/5</b></div>`:`<div class="small"><b>${esc(p.t)}</b><br>${rr.filter(r=>r.texto).map(r=>esc(r.texto)).join(" · ")||"–"}</div>`}).join(""):"<span class='small'>Todavía sin respuestas.</span>"}</div>
 <button class="btn sec" onclick="csv('${h.id}')">Exportar CSV</button>`},
encuesta(h){if(isAdmin()&&!rolEn(h.id))return`<div class="card">La encuesta la completan los participantes cuando la hackatón finaliza. Hay ${S.nresp[h.id]||0} respuestas; el resultado está en la pestaña Resultados.</div>`;
 if(h.estado!="finalizada")return`<div class="warn">La encuesta se abre cuando la hackatón finaliza.</div>`;if(S.done[h.id])return`<div class="card">¡Gracias! Ya respondiste. 💙</div>`;
 return`<p class="small">Es anónima: no se guarda quién respondió qué.</p><div class="card">${(S.pregs[h.id]||[]).map(p=>`<label>${esc(p.t)}</label>${p.tipo=="escala"?`<select class="q"><option value="">Elegí 1 a 5</option>${[1,2,3,4,5].map(n=>`<option>${n}</option>`).join("")}</select>`:`<textarea class="q" maxlength="1000"></textarea>`}`).join("")}<button class="btn" onclick="enviarEnc('${h.id}')">Enviar</button></div>`},
admin(h){const ms=S.miembros[h.id]||[];return`<div class="card"><h3>Datos</h3><label>Nombre</label><input id="en" value="${esc(h.nombre)}" maxlength="120"><label>Lugar</label><input id="el" value="${esc(h.lugar)}" maxlength="120"><label>Fecha</label><input id="ef" type="date" value="${esc(h.fecha)}"><label>Descripción</label><textarea id="ed" maxlength="2000">${esc(h.descripcion)}</textarea><button class="btn" onclick="editarHack('${h.id}')">Guardar</button></div>
 <div class="card"><h3>Estado</h3><select onchange="setH('${h.id}',{estado:this.value})">${Object.entries(ESTADO).map(([k,v])=>`<option value="${k}" ${h.estado==k?"selected":""}>${v[0]}</option>`).join("")}</select><p class="small">Inscripción: participantes cargan. Evaluación: jueces votan y la carga se congela. Finalizada: pasa a "Hackatones pasadas" y se abre la encuesta.</p></div>
 <div class="card"><h3>Desempate</h3><select onchange="setH('${h.id}',{desempate:this.value})">${[["mediana","Mayor mediana"],["cantidad_10","Más votos con 10"],["ninguno","Sin desempate (ex aequo)"]].map(o=>`<option value="${o[0]}" ${h.desempate==o[0]?"selected":""}>${o[1]}</option>`).join("")}</select>
 <label class="chk"><input type="checkbox" ${h.publicar?"checked":""} onchange="setH('${h.id}',{publicar:this.checked})"> Publicar ganadores (públicos, solo con la hackatón finalizada). Se muestra nombre del proyecto y del equipo, sin datos personales.</label></div>
 <div class="card"><h3>Jurado y participantes</h3><p class="small">La persona primero se registra en la web; después la sumás con su mail.</p><table><tr><th>Nombre</th><th>Mail</th><th>Rol</th><th>Menor</th><th>Autorización</th><th></th></tr>${ms.map(m=>`<tr><td>${esc(m.nombre)}</td><td>${esc(m.email)}</td><td>${m.rol}</td><td>${m.menor?"sí":"–"}</td><td>${m.menor?(m.cons?"✔ recibida":`<button class="btn sm sec" onclick="addM('${h.id}','${esc(m.email)}','${m.rol}',true,true)">Marcar recibida</button>`):"–"}</td><td><button class="btn sm red" onclick="quitarM('${h.id}','${m.uid}')">Quitar</button></td></tr>`).join("")}</table>
 <label>Mail de la persona</label><input id="mm" type="email"><label>Rol</label><select id="mr"><option value="participante">Participante</option><option value="juez">Jurado</option></select><label class="chk"><input id="mmen" type="checkbox"> Es menor de 18 años</label><label class="chk"><input id="mcon" type="checkbox"> Ya recibí la autorización firmada de madre/padre/tutor</label><button class="btn" onclick="addM('${h.id}',val('mm'),$('mr').value,$('mmen').checked,$('mcon').checked)">Agregar</button></div>
 <div class="card"><h3>Comentarios del jurado (solo admin)</h3>${S.votos.filter(v=>v.c&&(S.proyectos.find(p=>p.id==v.p)||{}).h==h.id).map(v=>`<div class="small"><b>${esc(S.proyectos.find(p=>p.id==v.p).nombre)}</b> · ${esc(S.nombres?.[v.j]||"juez")} (${v.n}): ${esc(v.c)}</div>`).join("")||"<span class='small'>Sin comentarios.</span>"}</div>
 <button class="btn red" onclick="borrarHack('${h.id}')">Eliminar esta hackatón</button>`}};
function cardProy(p,edit){return`<div class="card"><h3>${esc(p.nombre)}</h3>${p.equipo?`<div class="small">Equipo: ${esc(p.equipo)}</div>`:""}<p>${esc(p.desc)}</p><div>${p.archivos.map(a=>`${a.t=="link"?`📎 <a href="${/^https?:\/\//.test(a.url)?esc(a.url):"#"}" target="_blank" rel="noopener noreferrer">${esc(a.nombre)}</a>`:`📄 <a href="#" onclick="abrirArch('${p.id}','${a.id}');return false">${esc(a.nombre)}</a>`}${edit?` <button class="btn sm red" onclick="delArch('${p.id}','${a.id}')">✕</button>`:""}<br>`).join("")||"<span class='small'>Sin documentación.</span>"}</div></div>`}
function ganadoresHtml(id){const g=S.ganadores[id]||[];return g.length?`<div class="card win-card"><h3>🏆 ${g.length>1?"Ganadores (empate)":"Ganador/a"}</h3>${g.map(x=>`<div style="margin:8px 0"><b>${esc(x.nombre)}</b>${x.equipo?` · equipo ${esc(x.equipo)}`:""} <span class="pill fin">promedio ${f(x.promedio)}</span><br><span class="small">${esc(x.descripcion)}</span></div>`).join("")}</div>`:`<div class="card empty"><span class="ico">🏆</span><p>Todavía no hay ganadores para mostrar.</p></div>`}
function renderPasadas(){const ps=S.hacks.filter(h=>h.estado=="finalizada");
 $("pasadasBox").innerHTML=ps.length?ps.map(h=>`<div class="card"><h3>${esc(h.nombre)} <span class="pill fin">Finalizada</span></h3><span class="small">${esc([h.lugar,fechaAr(h.fecha)].filter(Boolean).join(" · "))}</span>${h.publicar?ganadoresHtml(h.id):`<p class="small">🕒 Resultados próximamente.</p>`}<button class="btn sm sec" onclick="verPasada('${h.id}')">Ver detalle</button>${isAdmin()?`<button class="btn sm red" onclick="borrarHack('${h.id}')">Eliminar</button>`:""}</div>`).join(""):`<div class="card empty"><span class="ico">🗂️</span><p>Cuando termine una hackatón, queda acá con sus resultados.</p></div>`}
// ===== acciones =====
function selHack(id){S.sel=id;S.nuevo=false;S.sub="info";S.selp=null;render()}
function verPasada(id){selHack(id);S.sub="resultados";render();$("hackatones").scrollIntoView()}
function crearHack(){const o={nombre:val("nn"),lugar:val("nl"),fecha:val("nf"),descripcion:val("nd")};if(!o.nombre)return toast("Poné un nombre",1);S.nuevo=false;act(async()=>{await B.crearHack(o)},"Hackatón creada").then(()=>{const n=S.hacks.find(h=>h.nombre==o.nombre);if(n)selHack(n.id)})}
function borrarHack(id){const h=hk(id);if(!confirm(`¿Eliminar "${h.nombre}" con todos sus proyectos, votos y encuesta? No se puede deshacer.`))return;if(S.sel==id)S.sel=null;act(()=>B.borrarHack(id),"Eliminada")}
function editarHack(id){act(()=>B.setHack(id,{nombre:val("en"),lugar:val("el"),fecha:val("ef")||null,descripcion:val("ed")}),"Guardado")}
function setH(id,p){act(()=>B.setHack(id,p),"Guardado")}
function addM(h,email,rol,menor,cons){if(!email)return toast("Falta el mail",1);act(()=>B.addMiembro(h,email,rol,menor,cons),"Listo")}
function quitarM(h,uid){if(confirm("¿Quitar a esta persona de la hackatón?"))act(()=>B.quitarMiembro(h,uid))}
function guardarProy(h){const o={nombre:val("pn"),equipo:val("pe"),desc:val("pd")};if(!o.nombre)return toast("Poné el nombre del proyecto",1);act(()=>B.guardarProy(h,o),"Guardado")}
function addLink(pid){const u=val("al");if(!/^https?:\/\//i.test(u))return toast("El link tiene que empezar con https://",1);act(()=>B.addLink(pid,u),"Link agregado")}
function addFile(h,pid){const fl=$("af").files[0];if(!fl)return toast("Elegí un archivo",1);if(fl.size>10485760)return toast("Máximo 10 MB",1);act(()=>B.addFile(h,pid,fl),"Archivo subido")}
function delArch(pid,aid){const a=S.proyectos.find(p=>p.id==pid).archivos.find(x=>x.id==aid);if(confirm("¿Quitar este archivo?"))act(()=>B.delArch(a))}
async function abrirArch(pid,aid){try{const a=S.proyectos.find(p=>p.id==pid).archivos.find(x=>x.id==aid);window.open(await B.fileUrl(a),"_blank","noopener")}catch(e){toast(e.message,1)}}
function votar(n){const c=$("vc")?.value||"";act(()=>B.votar(S.selp,n,c)).then(()=>{S.msg="Voto guardado ✔";render()})}
function comentar(){const v=S.votos.find(x=>x.p==S.selp&&x.j==S.me.id);if(!v){S.msg="Primero elegí una nota.";return render()}act(()=>B.votar(S.selp,v.n,$("vc").value)).then(()=>{S.msg="Comentario guardado ✔";render()})}
function enviarEnc(h){const vals=[...document.querySelectorAll(".q")].map(e=>e.value);act(()=>B.enviarEnc(h,vals),"¡Gracias por responder!")}
function csv(h){const t=[["posicion","proyecto","equipo","promedio","votos","mediana","cant_10"],...(S.ranking[h]||[]).map(r=>[r.pos,r.nombre,r.equipo,f(r.promedio),r.votos,f(r.mediana,1),r.c10])].map(r=>r.map(c=>{c=String(c??"");if(/^[=+\-@]/.test(c))c="'"+c;return'"'+c.replace(/"/g,'""')+'"'}).join(",")).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["﻿"+t],{type:"text/csv"}));a.download="resultados-hackaton.csv";a.click()}
// ===== sesión =====
function abrirLogin(modo){modo=modo||"in";$("modalBody").innerHTML=`<h3 style="font-size:24px">${modo=="in"?"¡Hola de nuevo! 👋":"Creá tu cuenta"}</h3><p class="small">${modo=="in"?"Ingresá con tu mail y contraseña.":"Gratis y en un minuto. Con tu cuenta participás o evaluás en las hackatones."}</p><div id="lerr"></div>${modo=="up"?`<label>Nombre (o alias)</label><input id="ln" maxlength="80">`:""}<label>Mail</label><input id="le" type="email" autocomplete="email"><label>Contraseña ${modo=="up"?"(mínimo 8 caracteres)":""}</label><input id="lp" type="password" autocomplete="${modo=="in"?"current-password":"new-password"}"><label class="chk"><input type="checkbox" onchange="$('lp').type=this.checked?'text':'password'"> Mostrar contraseña</label>${modo=="in"?`<p class="small"><a href="#" onclick="olvide();return false">Me olvidé la contraseña</a></p>`:""}
 ${modo=="up"?`<label class="chk"><input id="lc" type="checkbox"> Leí y acepto la <a href="privacidad.html" target="_blank">política de privacidad</a> y los <a href="terminos.html" target="_blank">términos</a>. Si soy menor de 18 años, participo con autorización de mi madre, padre o tutor.</label>`:""}
 <button class="btn" onclick="enviarLogin('${modo}')">${modo=="in"?"Ingresar":"Crear cuenta"}</button><button class="btn sec" onclick="cerrarLogin()">Cancelar</button><p class="small">${modo=="in"?`¿No tenés cuenta? <a href="#" onclick="abrirLogin('up');return false">Creala acá</a>`:`¿Ya tenés cuenta? <a href="#" onclick="abrirLogin('in');return false">Ingresá</a>`}</p>`;$("modal").classList.add("on")}
function cerrarLogin(){$("modal").classList.remove("on")}
async function enviarLogin(modo){const e=val("le"),p=$("lp").value,err=m=>$("lerr").innerHTML=`<div class="err">${esc(m)}</div>`;if(!e||!p)return err("Completá mail y contraseña");
 try{if(modo=="up"){if(p.length<8)return err("La contraseña necesita al menos 8 caracteres");if(!$("lc").checked)return err("Tenés que aceptar la política de privacidad");const ses=await B.signup(e,p,val("ln"));if(!ses){$("modalBody").innerHTML=`<h3>¡Casi listo!</h3><p>Te mandamos un mail para confirmar tu cuenta. Después ingresá desde acá.</p><button class="btn" onclick="cerrarLogin()">Entendido</button>`;return}}else await B.login(e,p);
  cerrarLogin();await B.refresh();render();toast(modo=="up"?"¡Cuenta creada!":"¡Bienvenido/a!")}catch(x){err(x.message)}}
async function olvide(){const e=val("le");if(!e)return $("lerr").innerHTML='<div class="err">Escribí tu mail arriba y volvé a tocar acá.</div>';try{if(B.reset)await B.reset(e);$("lerr").innerHTML='<div class="okb">Si el mail existe, te mandamos un link para crear una contraseña nueva.</div>'}catch(x){$("lerr").innerHTML=`<div class="err">${esc(x.message)}</div>`}}
async function salir(){await B.logout();await B.refresh();S.sub="info";render()}
(async()=>{try{await B.init()}catch(e){toast("No se pudo conectar: "+e.message,1)}render()})();
