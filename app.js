// CelestAr Hackatones · lógica. Dos "backends": Supabase (si config.js tiene claves) o demo local (navegador).
const CFG=window.CELESTAR_CONFIG||{};const REMOTE=!!(CFG.SUPABASE_URL&&CFG.SUPABASE_ANON_KEY);
const $=i=>document.getElementById(i);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const f=(x,d=2)=>x==null?"–":(+x).toFixed(d).replace(".",",");
const CRIT=[["Problema","¿Está claro y bien definido el problema que se aborda?"],["Solución","¿La solución responde al problema de forma original y viable?"],["Prototipo","¿Hay algo funcionando o demostrable?"],["Pitch","¿Se explicó con claridad y dentro del tiempo?"],["Impacto","¿Cuánto puede mejorar la vida de las personas o la comunidad?"]];
const TXT_IMG="Acepto ser filmado/a y fotografiado/a durante la hackatón, y autorizo a CelestAr a usar mi imagen y mi voz para difusión y divulgación científica, según el consentimiento de participantes y la cesión de derechos de imagen.";
const ESTADO={inscripcion:["Inscripción abierta","pill"],evaluacion:["En evaluación","pill eval"],finalizada:["Finalizada","pill fin"]};
const S={mio:{},vista:null,filtro:"todos",config:{},me:null,hacks:[],roles:{},proyectos:[],votos:[],pregs:{},done:{},ganadores:{},ranking:{},miembros:{},resp:{},nresp:{},sel:null,sub:"info",selp:null,nuevo:false,msg:""};
const PREG=[["¿Qué tan satisfecho/a quedaste con la hackatón en general?","escala"],["¿Qué tan clara fue la organización y la comunicación?","escala"],["¿Cómo fue el acompañamiento de mentores y jurado?","escala"],["¿Recomendarías CelestAr a otra persona?","escala"],["¿Qué fue lo mejor?","texto"],["¿Qué mejorarías?","texto"]];
const desemp=h=>S.config[h.id]||h.desempate||"mediana";const hk=id=>S.hacks.find(h=>h.id==id),rolEn=id=>S.roles[id],isAdmin=()=>!!S.me?.admin;

// ================= BACKEND SUPABASE =================
let sb=null;
const q=async p=>{const{data,error}=await p;if(error)throw new Error(error.message);return data};
const R={
 async init(){await new Promise((ok,no)=>{const e=document.createElement("script");e.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";e.onload=ok;e.onerror=()=>no(new Error("No se pudo cargar la librería (¿sin internet?)"));document.head.appendChild(e)});
  sb=supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{storageKey:"celestar-auth",persistSession:true,autoRefreshToken:true}});await R.refresh()},
 async refresh(){
  const{data:{session}}=await sb.auth.getSession();const u=session?.user;
  S.hacks=(await q(sb.from("hackatones").select("*").order("fecha",{ascending:false,nullsFirst:false}))).map(h=>({id:h.id,nombre:h.nombre,lugar:h.lugar,fecha:h.fecha,descripcion:h.descripcion,estado:h.estado,soloMayores:!!h.solo_mayores,desempate:h.desempate,publicar:h.resultados_publicados,reglas:h.reglas,premios:h.premios,bannerPath:h.banner_path,banner:h.banner_path?`${CFG.SUPABASE_URL}/storage/v1/object/public/banners/${h.banner_path}`:null}));
  Object.assign(S,{mio:{},config:{},me:null,roles:{},proyectos:[],votos:[],pregs:{},done:{},ganadores:{},ranking:{},miembros:{},resp:{},nresp:{}});
  if(u){
   const per=await q(sb.from("perfiles").select("*").eq("id",u.id).maybeSingle());S.me={id:u.id,nombre:per?.nombre||u.email,admin:!!per?.es_admin};
   (await q(sb.from("miembros_evento").select("*").eq("user_id",u.id))).forEach(m=>{S.roles[m.evento_id]=m.rol;S.mio[m.evento_id]={menor:m.es_menor,cons:m.consentimiento}});
   const mios=new Set((await q(sb.from("integrantes_proyecto").select("proyecto_id").eq("user_id",u.id))).map(x=>x.proyecto_id));
   S.proyectos=(await q(sb.from("proyectos").select("*,archivos_proyecto(*)").order("creado_en"))).map(p=>({id:p.id,h:p.evento_id,nombre:p.nombre,equipo:p.equipo,desc:p.descripcion,mio:mios.has(p.id),imgPath:p.imagen_path,img:null,archivos:(p.archivos_proyecto||[]).map(a=>({id:a.id,t:a.tipo,nombre:a.nombre,url:a.tipo=="link"?a.url_o_path:null,path:a.tipo=="archivo"?a.url_o_path:null}))}));
   const paths=S.proyectos.filter(p=>p.imgPath).map(p=>p.imgPath);
   if(paths.length){try{const{data}=await sb.storage.from("proyectos").createSignedUrls(paths,3600);(data||[]).forEach(x=>{const p=S.proyectos.find(y=>y.imgPath==x.path);if(p&&x.signedUrl)p.img=x.signedUrl})}catch(e){}}
   S.votos=(await q(sb.from("votos").select("*"))).map(v=>({p:v.proyecto_id,j:v.juez_id,n:v.nota,cr:[v.c_problema,v.c_solucion,v.c_prototipo,v.c_pitch,v.c_impacto],c:v.comentario}));
   (await q(sb.from("encuesta_preguntas").select("*").order("orden"))).forEach(p=>(S.pregs[p.evento_id]=S.pregs[p.evento_id]||[]).push({id:p.id,t:p.texto,tipo:p.tipo}));
   (await q(sb.from("encuesta_completada").select("*"))).forEach(d=>{if(d.user_id==u.id)S.done[d.evento_id]=true;S.nresp[d.evento_id]=(S.nresp[d.evento_id]||0)+1});
   if(S.me.admin){
    for(const h of S.hacks){
     S.ranking[h.id]=(await q(sb.rpc("ranking",{ev:h.id}))).map(r=>({pid:r.proyecto_id,nombre:r.nombre,equipo:r.equipo,promedio:r.promedio,votos:r.votos,proto:r.prom_prototipo,pitch:r.prom_pitch,pos:r.posicion}));
     S.miembros[h.id]=(await q(sb.rpc("miembros_de",{ev:h.id}))).map(m=>({uid:m.user_id,nombre:m.nombre,email:m.email,rol:m.rol,menor:m.es_menor,cons:m.consentimiento}));}
    (await q(sb.from("encuesta_respuestas").select("*"))).forEach(r=>(S.resp[r.evento_id]=S.resp[r.evento_id]||[]).push({q:r.pregunta_id,num:r.valor_num,texto:r.valor_texto}));
    try{(await q(sb.from("config_hackaton").select("*"))).forEach(c=>S.config[c.evento_id]=c.desempate)}catch(e){}
    const per=await q(sb.from("perfiles").select("id,nombre"));S.nombres=Object.fromEntries(per.map(p=>[p.id,p.nombre]));}
  }
  for(const h of S.hacks.filter(h=>h.estado=="finalizada"&&h.publicar))S.ganadores[h.id]=await q(sb.rpc("ganadores",{ev:h.id}));
 },
 async login(email,pw){const{error}=await sb.auth.signInWithPassword({email,password:pw});if(error)throw new Error(error.message=="Invalid login credentials"?"Mail o contraseña incorrectos":error.message)},
 async signup(email,pw,nombre){const{data,error}=await sb.auth.signUp({email,password:pw,options:{data:{nombre,origen:"hackatones",acepto_terminos:"true"}}});if(error)throw new Error(error.message);return !!data.session},
 async logout(){await sb.auth.signOut()},
 async reset(email){const{error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw new Error(error.message)},
 async crearHack(o){await q(sb.rpc("crear_hackaton",{p_nombre:o.nombre,p_lugar:o.lugar||null,p_fecha:o.fecha||null,p_desc:o.descripcion||null,p_solo_mayores:!!o.soloMayores}))},
 async borrarHack(id){await q(sb.from("hackatones").delete().eq("id",id))},
 async setHack(id,p){const m={...p};if("desempate"in m){const d=m.desempate;delete m.desempate;const{error}=await sb.from("config_hackaton").upsert({evento_id:id,desempate:d});if(error){const r=await sb.from("hackatones").update({desempate:d}).eq("id",id);if(r.error)throw new Error(r.error.message)}}
  if("publicar"in m){m.resultados_publicados=m.publicar;delete m.publicar}if(Object.keys(m).length)await q(sb.from("hackatones").update(m).eq("id",id))},
 async setBanner(id,blob){const h=hk(id),path=`${id}/${crypto.randomUUID()}.jpg`;const{error}=await sb.storage.from("banners").upload(path,blob,{contentType:"image/jpeg"});if(error)throw new Error(error.message);
  await q(sb.from("hackatones").update({banner_path:path}).eq("id",id));if(h.bannerPath)await sb.storage.from("banners").remove([h.bannerPath])},
 async quitarBanner(id){const h=hk(id);await q(sb.from("hackatones").update({banner_path:null}).eq("id",id));if(h.bannerPath)await sb.storage.from("banners").remove([h.bannerPath])},
 async setImgProy(h,pid,blob){const p=S.proyectos.find(x=>x.id==pid),path=`${h}/${pid}/img-${crypto.randomUUID()}.jpg`;const{error}=await sb.storage.from("proyectos").upload(path,blob,{contentType:"image/jpeg"});if(error)throw new Error(error.message);
  await q(sb.from("proyectos").update({imagen_path:path}).eq("id",pid));if(p.imgPath)await sb.storage.from("proyectos").remove([p.imgPath])},
 async quitarImgProy(pid){const p=S.proyectos.find(x=>x.id==pid);await q(sb.from("proyectos").update({imagen_path:null}).eq("id",pid));if(p.imgPath)await sb.storage.from("proyectos").remove([p.imgPath])},
 async inscribirme(h,menor){await q(sb.rpc("inscribirme",{ev:h,p_menor:!!menor,p_imagen:true,p_texto:TXT_IMG}))},
 async agregarJurado(h,email){const{error}=await sb.rpc("agregar_jurado",{ev:h,p_email:email});if(error){if(/agregar_jurado/.test(error.message)&&/schema cache|not find/i.test(error.message)){await q(sb.rpc("agregar_miembro",{ev:h,p_email:email,p_rol:"juez",p_menor:false,p_cons:false}))}else throw new Error(error.message)}},
 async marcarAuth(h,uid,ok){await q(sb.rpc("marcar_autorizacion",{ev:h,uid,p_ok:ok}))},
 async quitarMiembro(h,uid){await q(sb.rpc("quitar_miembro",{ev:h,uid}))},
 async guardarProy(h,o){const mio=S.proyectos.find(p=>p.h==h&&p.mio);if(mio)await q(sb.from("proyectos").update({nombre:o.nombre,equipo:o.equipo,descripcion:o.desc}).eq("id",mio.id));else await q(sb.rpc("crear_proyecto",{ev:h,p_nombre:o.nombre,p_equipo:o.equipo,p_desc:o.desc}))},
 async addLink(pid,url){await q(sb.from("archivos_proyecto").insert({proyecto_id:pid,tipo:"link",nombre:url.slice(0,200),url_o_path:url}))},
 async addFile(h,pid,file){const safe=file.name.replace(/[^\w.\-]+/g,"_").slice(-80),path=`${h}/${pid}/${crypto.randomUUID()}-${safe}`;
  const{error}=await sb.storage.from("proyectos").upload(path,file);if(error)throw new Error(error.message);
  await q(sb.from("archivos_proyecto").insert({proyecto_id:pid,tipo:"archivo",nombre:file.name.slice(0,200),url_o_path:path}))},
 async delArch(a){if(a.path)await sb.storage.from("proyectos").remove([a.path]);await q(sb.from("archivos_proyecto").delete().eq("id",a.id))},
 async fileUrl(a){const{data,error}=await sb.storage.from("proyectos").createSignedUrl(a.path,300);if(error)throw new Error(error.message);return data.signedUrl},
 async votar(pid,cr,c){await q(sb.rpc("votar",{pr:pid,p_problema:cr[0],p_solucion:cr[1],p_prototipo:cr[2],p_pitch:cr[3],p_impacto:cr[4],p_com:c||""}))},
 async enviarEnc(h,vals){const pr=S.pregs[h];await q(sb.rpc("responder_encuesta",{ev:h,respuestas:pr.map((p,i)=>({pregunta_id:p.id,num:p.tipo=="escala"?vals[i]:"",texto:p.tipo=="texto"?vals[i]:""}))}))}
};

// ================= BACKEND LOCAL (demo) =================
const KEY="celestar-hackatones-demo-v2";let db,lu=localStorage.getItem(KEY+"u")||"";
function seed(){const pq=()=>PREG.map((p,i)=>({id:"q"+i,t:p[0],tipo:p[1]}));return{
 users:[{id:"a1",n:"Admin CelestAr",admin:true},{id:"j1",n:"Juez Martín"},{id:"j2",n:"Jueza Lucía"},{id:"j3",n:"Juez Pablo"},{id:"p1",n:"Participante Nova"},{id:"p2",n:"Participante Orión"},{id:"p3",n:"Participante Vega"},{id:"p4",n:"Participante Lira"},{id:"p5",n:"Participante Sol"}],
 hacks:[
  {id:"h1",nombre:"Hackatón de ejemplo",lugar:"Ciudad de ejemplo",fecha:"2027-03-20",descripcion:"Un día para crear soluciones con ciencia y tecnología.",reglas:"Equipos de hasta 4 personas. Un proyecto por equipo. Proyectos originales.",premios:"1.º puesto: kit de electrónica. Menciones especiales para todos los equipos.",estado:"evaluacion",desempate:"mediana",publicar:false,preguntas:pq()},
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
 votos:[{p:"x1",j:"j1",n:90,cr:[18,18,18,18,18],c:"Muy bien resuelto"},{p:"x1",j:"j2",n:80,cr:[16,16,16,16,16],c:""},{p:"x2",j:"j1",n:80,cr:[16,16,16,16,16],c:""},{p:"x2",j:"j2",n:90,cr:[18,18,18,18,18],c:""},{p:"x3",j:"j1",n:70,cr:[14,14,14,14,14],c:""},{p:"y1",j:"j1",n:100,cr:[20,20,20,20,20],c:""},{p:"y1",j:"j2",n:90,cr:[18,18,18,18,18],c:""},{p:"y2",j:"j1",n:70,cr:[14,14,14,14,14],c:""},{p:"y2",j:"j2",n:80,cr:[16,16,16,16,16],c:""}],resp:[],done:[]}}
const sv=()=>localStorage.setItem(KEY,JSON.stringify(db));
const med=a=>{if(!a.length)return null;a=[...a].sort((x,y)=>x-y);const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2};
function rankLocal(h){const H=db.hacks.find(x=>x.id==h);const rows=db.proyectos.filter(p=>p.h==h).map(p=>{const vs=db.votos.filter(x=>x.p==p.id),av=a=>a.length?+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2):null;return{pid:p.id,nombre:p.nombre,equipo:p.equipo,descripcion:p.desc,promedio:av(vs.map(x=>x.n)),votos:vs.length,proto:av(vs.map(x=>x.cr?.[2]??0)),pitch:av(vs.map(x=>x.cr?.[3]??0))}});
 const key=r=>[r.promedio??-1,r.proto??-1,r.pitch??-1].join();
 rows.sort((a,b)=>{const A=key(a).split(",").map(Number),B=key(b).split(",").map(Number);return B[0]-A[0]||B[1]-A[1]||B[2]-A[2]});
 rows.forEach((r,i)=>r.pos=i&&key(rows[i-1])==key(r)?rows[i-1].pos:i+1);return rows}
const L={
 async init(){db=JSON.parse(localStorage.getItem(KEY)||"null")||seed();await L.refresh()},
 async refresh(){const u=db.users.find(x=>x.id==lu);
  S.hacks=db.hacks.map(({preguntas,...h})=>h).sort((a,b)=>(b.fecha||"").localeCompare(a.fecha||""));
  Object.assign(S,{mio:{},me:u?{id:u.id,nombre:u.n,admin:!!u.admin}:null,roles:{},proyectos:[],votos:[],pregs:{},done:{},ganadores:{},ranking:{},miembros:{},resp:{},nresp:{},nombres:Object.fromEntries(db.users.map(x=>[x.id,x.n]))});
  if(u){db.miembros.filter(m=>m.u==u.id).forEach(m=>{S.roles[m.h]=m.rol;S.mio[m.h]={menor:!!m.menor,cons:!!m.cons}});
   S.proyectos=db.proyectos.filter(p=>u.admin||p.ints.includes(u.id)||(S.roles[p.h]=="juez"&&db.hacks.find(h=>h.id==p.h).estado!="inscripcion")).map(p=>({id:p.id,h:p.h,nombre:p.nombre,equipo:p.equipo,desc:p.desc,mio:p.ints.includes(u.id),archivos:p.archivos,img:p.img||null}));
   S.votos=db.votos.filter(v=>u.admin||v.j==u.id);
   db.hacks.forEach(h=>{if(u.admin||S.roles[h.id])S.pregs[h.id]=h.preguntas;if(db.done.some(d=>d.h==h.id&&d.u==u.id))S.done[h.id]=true;S.nresp[h.id]=db.done.filter(d=>d.h==h.id).length});
   if(u.admin)db.hacks.forEach(h=>{S.ranking[h.id]=rankLocal(h.id);S.miembros[h.id]=db.miembros.filter(m=>m.h==h.id).map(m=>({uid:m.u,nombre:db.users.find(x=>x.id==m.u).n,email:m.u+"@demo.local",rol:m.rol,menor:!!m.menor,cons:!!m.cons}));S.resp[h.id]=db.resp.filter(r=>r.h==h.id)})}
  db.hacks.filter(h=>h.estado=="finalizada"&&h.publicar).forEach(h=>S.ganadores[h.id]=rankLocal(h.id).filter(r=>r.pos==1&&r.promedio!=null).map(r=>({nombre:r.nombre,equipo:r.equipo,descripcion:r.descripcion,promedio:r.promedio,posicion:1})))},
 async login(){},async signup(){return true},async logout(){lu="";localStorage.setItem(KEY+"u","")},
 async crearHack(o){db.hacks.push({id:"h"+Date.now(),nombre:o.nombre,lugar:o.lugar,fecha:o.fecha,descripcion:o.descripcion,estado:"inscripcion",soloMayores:!!o.soloMayores,desempate:"mediana",publicar:false,preguntas:PREG.map((p,i)=>({id:"q"+i,t:p[0],tipo:p[1]}))});sv()},
 async borrarHack(id){db.hacks=db.hacks.filter(h=>h.id!=id);db.proyectos=db.proyectos.filter(p=>p.h!=id);sv()},
 async setHack(id,p){Object.assign(db.hacks.find(h=>h.id==id),p);sv()},
 async setBanner(id,blob){db.hacks.find(h=>h.id==id).banner=await toDataUrl(blob);sv()},
 async quitarBanner(id){db.hacks.find(h=>h.id==id).banner=null;sv()},
 async setImgProy(h,pid,blob){db.proyectos.find(p=>p.id==pid).img=await toDataUrl(blob);sv()},
 async quitarImgProy(pid){db.proyectos.find(p=>p.id==pid).img=null;sv()},
 async inscribirme(h,menor){if(db.hacks.find(x=>x.id==h).estado!="inscripcion")throw new Error("Las inscripciones están cerradas");if(db.miembros.some(m=>m.h==h&&m.u==lu))throw new Error("Ya estás en esta hackatón");db.miembros.push({h,u:lu,rol:"participante",menor:!!menor,cons:false});sv()},
 async agregarJurado(h,email){const u=db.users.find(x=>x.id+"@demo.local"==email.trim().toLowerCase());if(!u)throw new Error("Esa persona todavía no se registró en la web (en la demo: j1@demo.local, j2@demo.local…)");if(db.proyectos.some(p=>p.h==h&&p.ints.includes(u.id)))throw new Error("Esa persona tiene un proyecto en esta hackatón: no puede ser jurado");db.miembros=db.miembros.filter(m=>!(m.h==h&&m.u==u.id));db.miembros.push({h,u:u.id,rol:"juez",menor:false,cons:false});sv()},
 async marcarAuth(h,uid,ok){const m=db.miembros.find(x=>x.h==h&&x.u==uid);if(m)m.cons=ok;sv()},
 async quitarMiembro(h,uid){db.miembros=db.miembros.filter(m=>!(m.h==h&&m.u==uid));sv()},
 async guardarProy(h,o){let p=db.proyectos.find(x=>x.h==h&&x.ints.includes(lu));if(p)Object.assign(p,{nombre:o.nombre,equipo:o.equipo,desc:o.desc});else db.proyectos.push({id:"x"+Date.now(),h,nombre:o.nombre,equipo:o.equipo,desc:o.desc,ints:[lu],archivos:[]});sv()},
 async addLink(pid,url){db.proyectos.find(p=>p.id==pid).archivos.push({id:"a"+Date.now(),t:"link",nombre:url,url});sv()},
 async addFile(h,pid,file){db.proyectos.find(p=>p.id==pid).archivos.push({id:"a"+Date.now(),t:"archivo",nombre:file.name});sv()},
 async delArch(a){db.proyectos.forEach(p=>p.archivos=p.archivos.filter(x=>x.id!=a.id));sv()},
 async fileUrl(){throw new Error("En la demo los archivos no se guardan (solo el nombre)")},
 async votar(pid,cr,c){const n=cr.reduce((a,b)=>a+b,0);const p=db.proyectos.find(x=>x.id==pid),H=db.hacks.find(h=>h.id==p.h);if(H.estado!="evaluacion")throw new Error("La votación no está abierta");if(p.ints.includes(lu))throw new Error("No podés votar un proyecto de tu propio equipo");
  let v=db.votos.find(x=>x.p==pid&&x.j==lu);if(v){v.n=n;v.cr=cr;v.c=c}else db.votos.push({p:pid,j:lu,n,cr,c});sv()},
 async enviarEnc(h,vals){const H=db.hacks.find(x=>x.id==h);H.preguntas.forEach((p,i)=>db.resp.push({h,q:p.id,num:p.tipo=="escala"?+vals[i]||null:null,texto:p.tipo=="texto"?vals[i]:null}));db.done.push({h,u:lu});sv()}
};
const B=REMOTE?R:L;

// ================= UI =================
const MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const fechaAr=d=>{if(!d)return"";const[y,m,dd]=d.split("-");return`${+dd} ${MES[+m-1]} ${y}`};
const hoy=()=>new Date().toISOString().slice(0,10);
const fase=h=>h.estado=="finalizada"?"pasado":(h.estado=="inscripcion"&&h.fecha&&h.fecha>hoy()?"prox":"vivo");
const FASE={vivo:"En vivo",prox:"Próximamente",pasado:"Finalizado"};
function toast(m,err){const t=$("toast");t.innerHTML=`<div class="${err?"err":"okb"}">${err?"":"✔ "}${esc(m)}</div>`;clearTimeout(toast.t);toast.t=setTimeout(()=>t.innerHTML="",err?6000:3500)}
async function act(fn,ok){document.body.classList.add("busy");try{await fn();await B.refresh();if(ok)toast(ok)}catch(e){toast(e.message||String(e),1)}document.body.classList.remove("busy");render()}
const val=id=>($(id)?.value||"").trim();
function toDataUrl(b){return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)})}
function resizeImg(file,max=1400){return new Promise((ok,no)=>{if(!/^image\/(png|jpe?g|webp)$/.test(file.type))return no(new Error("Elegí una imagen PNG, JPG o WEBP"));const u=URL.createObjectURL(file),im=new Image();
 im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?ok(b):no(new Error("No se pudo procesar la imagen")),"image/jpeg",.85)};im.onerror=()=>no(new Error("No se pudo leer la imagen"));im.src=u})}
const bannerHtml=(h,cls="")=>`<div class="ban ${h.banner?"":"fb"}">${h.banner?`<img class="im" src="${esc(h.banner)}" alt="">`:`<img class="lg" src="img/logo-blanco.png" alt="">`}<span class="chip ${fase(h)}">${FASE[fase(h)]}</span></div>`;
// ---- ruteo ----
function ir(id){history.pushState(null,"",id?"#h/"+id:location.pathname+location.search);route()}
function route(){const m=location.hash.match(/^#h\/([\w-]+)$/);const n=m?m[1]:null;if(n!==S.sel){S.sel=n;S.sub="info";S.selp=null;S.nuevo=false;window.scrollTo(0,0)}render();
 if(!m&&location.hash.length>1){const e=document.getElementById(location.hash.slice(1));if(e)e.scrollIntoView()}}
window.addEventListener("popstate",route);window.addEventListener("hashchange",route);
function misRol(id){return rolEn(id)}
// ---- render ----
function render(){renderSesion();renderHero();const h=S.sel&&hk(S.sel);$("lista").style.display=h?"none":"block";$("detalle").style.display=h?"block":"none";h?renderDetalle(h):renderLista()}
function renderSesion(){
 if(!REMOTE){const d=$("demo");d.style.display="block";d.innerHTML=`🧪 Demo local (datos solo en este navegador). Ingresar como <select onchange="lu=this.value;localStorage.setItem(KEY+'u',lu);act(async()=>{})"><option value="">Visitante (sin ingresar)</option>${db.users.map(u=>`<option value="${u.id}" ${u.id==lu?"selected":""}>${esc(u.n)}${u.admin?" (admin)":""}</option>`).join("")}</select> <a href="#" onclick="if(confirm('¿Reiniciar la demo?')){localStorage.removeItem(KEY);location.reload()}return false">Reiniciar</a>`}
 $("nombre").textContent=S.me?S.me.nombre+(S.me.admin?" · admin":""):"";
 $("sesion").innerHTML=S.me?`<button class="btn sm sec" style="margin:0" onclick="salir()">Salir</button>`:`<button class="btn sm" style="margin:0" onclick="abrirLogin()">Iniciar sesión</button>`}
function renderHero(){const m=S.me;$("hello").innerHTML=m?`<span class="hello">👋 Hola, ${esc(m.nombre)}${m.admin?" · admin":""}</span>`:"";
 $("heroCta").innerHTML=m?`<a class="btn sky" href="#hackatones" style="margin-top:0">Ver mis hackatones</a>`:`<button class="btn sky" style="margin-top:0" onclick="abrirLogin('up')">Crear mi cuenta</button><a class="btn ghost" href="#hackatones" style="margin-top:0">Ver hackatones</a>`;
 $("hackLead").innerHTML=m?(m.admin?`Creá y administrá las hackatones desde acá.<br><button class="btn" onclick="S.nuevo=true;renderLista();$('grid').scrollIntoView()">＋ Nueva hackatón / evento</button>`:"Entrá a tu hackatón y te mostramos qué te toca hacer."):"Todas las ediciones, abiertas y pasadas."}
function renderLista(){
 const F=[["todos","Todos"],["vivo","En vivo"],["prox","Próximamente"],["pasado","Pasados"]];
 $("filtros").innerHTML=F.map(f=>`<button class="${S.filtro==f[0]?"on":""}" onclick="S.filtro='${f[0]}';renderLista()">${f[1]}</button>`).join("");
 const ord={vivo:0,prox:1,pasado:2},hs=S.hacks.filter(h=>S.filtro=="todos"||fase(h)==S.filtro).sort((a,b)=>ord[fase(a)]-ord[fase(b)]||(b.fecha||"").localeCompare(a.fecha||""));
 let out=(isAdmin()&&S.nuevo)?`<div class="card" style="grid-column:1/-1"><h3>Nueva hackatón / evento</h3><p class="small">Nace con la plantilla completa: proyectos, jurado, votación por 5 criterios, resultados y encuesta. Después le sumás banner, reglas y premios en "Administrar".</p><label>Nombre (ej.: Hackatón de [lugar])</label><input id="nn" maxlength="120"><label>Lugar</label><input id="nl" maxlength="120"><label>Fecha</label><input id="nf" type="date"><label>Descripción corta</label><textarea id="nd" maxlength="2000"></textarea><label class="chk"><input id="nm" type="checkbox"> Solo para mayores de 18 años (sin edad máxima)</label><button class="btn" onclick="crearHack()">Crear</button><button class="btn sec" onclick="S.nuevo=false;renderLista()">Cancelar</button></div>`:"";
 out+=hs.map(h=>{const g=S.ganadores[h.id];return`<button class="hc" onclick="ir('${h.id}')">${bannerHtml(h)}<div class="b"><h3>${esc(h.nombre)}</h3><div class="d">${esc(h.descripcion||"")}</div>${g&&g.length?`<div class="win">🏆 ${g.map(x=>esc(x.nombre)).join(" · ")}</div>`:""}</div><div class="f"><span>${esc([fechaAr(h.fecha),h.lugar].filter(Boolean).join(" · "))}</span><span class="arrow">→</span></div></button>`}).join("");
 if(isAdmin())out+=`<button class="hc new" onclick="S.nuevo=true;renderLista()"><span style="font-size:34px">＋</span>Nueva hackatón / evento</button>`;
 $("grid").innerHTML=out||`<div class="card empty" style="grid-column:1/-1"><span class="ico">🛰️</span><h3>${S.filtro=="todos"?"Pronto anunciamos la próxima hackatón":"No hay hackatones en esta categoría"}</h3><p>Mientras tanto, probá con otro filtro o seguinos para enterarte primero.</p></div>`}
// ---- detalle ----
function subs(h){const r=rolEn(h.id),a=isAdmin(),pub=h.estado=="finalizada"&&h.publicar;
 return[["info","Información"],...(a||r=="participante"||(r=="juez"&&h.estado!="inscripcion")?[["proyectos",r=="participante"?"Mi proyecto":"Proyectos"]]:[]),...(r=="juez"&&h.estado=="evaluacion"?[["evaluar","Evaluar"]]:[]),...(a||pub?[["resultados","Resultados"]]:[]),...((r=="participante"&&h.estado=="finalizada")||a?[["encuesta","Encuesta"]]:[]),...(a?[["admin","Administrar"]]:[])]}
function renderDetalle(h){const ss=subs(h);if(!ss.some(s=>s[0]==S.sub))S.sub="info";const ord=["inscripcion","evaluacion","finalizada"],ix=ord.indexOf(h.estado);
 $("detalleBox").innerHTML=`<button class="back" onclick="ir(null)">← Todas las hackatones</button><div class="dh">${bannerHtml(h)}<h2>${esc(h.nombre)}</h2><div class="meta">${h.lugar?`<span>📍 ${esc(h.lugar)}</span>`:""}${h.fecha?`<span>📅 ${fechaAr(h.fecha)}</span>`:""}${h.soloMayores?`<span>🔞 Solo mayores de 18</span>`:""}</div>
 <div class="card" style="margin:14px 0 0"><div class="steps" style="margin:0">${["Inscripción","Evaluación","Finalizada"].map((t,i)=>`<div class="${i<ix?"done":i==ix?"cur":""}">${t}</div>`).join("")}</div></div></div>${siguiente(h)}
 <div class="sub">${ss.map(s=>`<button class="${S.sub==s[0]?"on":""}" onclick="S.sub='${s[0]}';renderDetalle(hk('${h.id}'))">${s[1]}</button>`).join("")}</div>${V[S.sub](h)}`}
function go(sub,btn){return`<button class="btn sky" onclick="S.sub='${sub}';render();window.scrollTo(0,0)">${btn}</button>`}
function siguiente(h){const r=rolEn(h.id),e=h.estado;let ico,t,p,c="";
 if(!S.me){ico="👋";t="Sumate a esta hackatón";p="Creá tu cuenta gratis para participar.";c=`<button class="btn sky" onclick="abrirLogin('up')">Crear mi cuenta</button>`}
 else if(isAdmin()&&!r){const n=S.proyectos.filter(x=>x.h==h.id).length,nm=(S.miembros[h.id]||[]).length;
  if(!nm){ico="👥";t="Sumá al jurado y a los participantes";p="Primero se registran en la web; después los agregás con su mail.";c=go("admin","Ir a Administrar")}
  else if(e=="inscripcion"){ico="📥";t=`${n} proyecto${n==1?"":"s"} cargado${n==1?"":"s"}`;p="Cuando cierre la inscripción, pasá la hackatón a \"Evaluación\".";c=go("admin","Cambiar estado")}
  else if(e=="evaluacion"){ico="⭐";t="El jurado está votando";p="Mirá cómo viene la votación en Resultados. Al terminar, pasala a \"Finalizada\".";c=go("resultados","Ver resultados")}
  else{ico=h.publicar?"🏆":"📣";t=h.publicar?"Resultados publicados":"Falta publicar los ganadores";p=h.publicar?"Los ganadores ya se ven en la web pública.":"Cuando estés listo/a, tildá \"Publicar ganadores\".";c=go("admin","Administrar")}}
 else if(!r){if(e=="inscripcion"){ico="🙌";t="Inscribite a esta hackatón";p="Un clic y ya podés cargar tu proyecto.";c=`<button class="btn sky" onclick="abrirInscripcion('${h.id}')">Inscribirme</button>`}else{ico="🔒";t="Las inscripciones están cerradas";p="Mirá las próximas hackatones o los ganadores de las pasadas."}}
 else if(r=="participante"){const m=S.proyectos.find(x=>x.h==h.id&&x.mio);
  if(e=="inscripcion"){if(!m){ico="📝";t="Cargá tu proyecto";p="Es lo primero que te toca: nombre, equipo y una descripción corta. La imagen es opcional.";c=go("proyectos","Cargar mi proyecto")}else if(!m.archivos.length){ico="📎";t="Sumá documentación";p="Tu proyecto ya está cargado. Podés agregar links o archivos para mostrarlo mejor.";c=go("proyectos","Agregar documentación")}else{ico="✅";t="¡Tu proyecto está listo!";p="Podés editarlo hasta que cierre la inscripción.";c=go("proyectos","Ver mi proyecto")}}
  else if(e=="evaluacion"){ico="⏳";t="Tu proyecto está en evaluación";p="Ya no se puede editar. Pronto se conocen los resultados."}
  else if(!S.done[h.id]){ico="💬";t="Contanos cómo te fue";p="La encuesta es anónima y tarda 2 minutos.";c=go("encuesta","Completar la encuesta")}
  else if(h.publicar){ico="🏆";t="¡Gracias por participar!";p="Ya están los resultados.";c=go("resultados","Ver resultados")}
  else{ico="🏁";t="¡Gracias por participar!";p="Los resultados se publican pronto."}}
 else{const ps=S.proyectos.filter(x=>x.h==h.id&&!x.mio),f_=ps.filter(x=>!S.votos.some(v=>v.p==x.id&&v.j==S.me.id)).length;
  if(e=="inscripcion"){ico="⏳";t="Todavía no empezó la evaluación";p="Los equipos están cargando sus proyectos. Vas a poder votar cuando se abra la evaluación."}
  else if(e=="evaluacion"){if(f_){ico="⭐";t=`Te faltan ${f_} proyecto${f_==1?"":"s"} por votar`;p="Cinco criterios de 0 a 20 (total sobre 100) y, si querés, un comentario.";c=go("evaluar","Ir a votar")}else{ico="✅";t="¡Votaste todos los proyectos!";p="Podés cambiar tus notas mientras dure la evaluación.";c=go("evaluar","Revisar mis notas")}}
  else{ico="🏆";t="La hackatón terminó";p="Gracias por ser parte del jurado."}}
 return`<div class="next"><span class="ico">${ico}</span><div class="tx"><h3>${t}</h3><p>${p}</p></div>${c}</div>`}
const V={
info(h){return`<div class="card"><h3>Sobre la hackatón</h3>${esc(h.descripcion||"Más información muy pronto.").replace(/\n/g,"<br>")}</div>`+(h.reglas?`<div class="card"><h3>📜 Reglas</h3>${esc(h.reglas).replace(/\n/g,"<br>")}</div>`:"")+(h.premios?`<div class="card"><h3>🎁 Premios</h3>${esc(h.premios).replace(/\n/g,"<br>")}</div>`:"")},
proyectos(h){const r=rolEn(h.id),ps=S.proyectos.filter(p=>p.h==h.id);
 if(r=="participante"){const m=ps.find(p=>p.mio),ab=h.estado=="inscripcion";
  const mi=S.mio[h.id]||{};if(!m&&ab&&mi.menor&&!mi.cons)return`<div class="card empty"><span class="ico">📄</span><h3>Falta la autorización</h3><p>Como sos menor de 18 años, necesitamos la autorización de tu madre, padre o tutor antes de que cargues tu proyecto. Escribinos a <a href="mailto:celestarargentina@gmail.com">celestarargentina@gmail.com</a> y te la enviamos.</p></div>`;
  return(ab?`<div class="card"><h3>${m?"Tu proyecto":"Cargá tu proyecto"}</h3><label>Nombre del proyecto</label><input id="pn" maxlength="120" value="${esc(m?.nombre)}"><label>Nombre del equipo (o alias)</label><input id="pe" maxlength="80" value="${esc(m?.equipo)}"><label>Descripción</label><textarea id="pd" maxlength="2000">${esc(m?.desc)}</textarea><p class="small">⚠️ No cargues datos personales (DNI, domicilio, teléfono). El nombre del equipo puede ser un alias: si ganan, se muestra públicamente.</p><button class="btn" onclick="guardarProy('${h.id}')">${m?"Guardar cambios":"Crear proyecto"}</button></div>`:`<div class="warn">La carga está cerrada.</div>`)+(m?cardProy(m,ab):"")+(m&&ab?`<div class="card"><h3>🖼️ Imagen del proyecto (opcional)</h3>${m.img?`<img class="thumb" src="${esc(m.img)}" alt="">`:""}<input id="ai" type="file" accept="image/png,image/jpeg,image/webp"><p class="small">Una captura o logo de tu proyecto. Evitá fotos de personas, sobre todo de menores.</p><button class="btn sec" onclick="subirImgProy('${h.id}','${m.id}')">${m.img?"Cambiar imagen":"Subir imagen"}</button>${m.img?`<button class="btn red" onclick="act(()=>B.quitarImgProy('${m.id}'),'Imagen quitada')">Quitar</button>`:""}</div>
  <div class="card"><h3>📎 Documentación</h3><label>Link (https://…)</label><input id="al" placeholder="https://…"><button class="btn sec" onclick="addLink('${m.id}')">Agregar link</button><label>Archivo (hasta 10 MB)</label><input id="af" type="file"><button class="btn sec" onclick="addFile('${h.id}','${m.id}')">Subir archivo</button></div>`:"")}
 return ps.map(p=>cardProy(p,false)).join("")||`<div class="card empty"><span class="ico">🌱</span><h3>Todavía no hay proyectos</h3><p>Cuando los equipos suban los suyos, aparecen acá.</p></div>`},
evaluar(h){const ps=S.proyectos.filter(p=>p.h==h.id);if(!S.selp||!ps.some(p=>p.id==S.selp))S.selp=ps[0]?.id;const p=ps.find(x=>x.id==S.selp),v=S.votos.find(x=>x.p==S.selp&&x.j==S.me.id);
 return`<p class="small">Tus votos son individuales: nadie más los ve. Votaste ${S.votos.filter(x=>x.j==S.me.id&&ps.some(p=>p.id==x.p)).length} de ${ps.filter(x=>!x.mio).length}.</p><div class="row"><div>${ps.map(x=>{const vv=S.votos.find(y=>y.p==x.id&&y.j==S.me.id);return`<div class="card selc ${x.id==S.selp?"on":""}" onclick="S.selp='${x.id}';S.msg='';renderDetalle(hk('${h.id}'))"><b>${esc(x.nombre)}</b> <span class="small">· ${vv?"tu total: "+vv.n+"/100":"sin votar"}</span></div>`}).join("")}${p?cardProy(p,false):""}</div>
 <div class="card vote" style="align-self:start;position:sticky;top:90px"><h3>Tu voto</h3>${!p?"":p.mio?`<div class="err">Sos integrante de este proyecto: no podés votarlo.</div>`:`${CRIT.map((c,i)=>`<label>${c[0]} <span class="small">(0–20)</span></label><p class="small" style="margin:0 0 4px">${c[1]}</p><input class="cr" id="cr${i}" type="number" min="0" max="20" step="1" inputmode="numeric" value="${v?.cr?.[i]??""}" oninput="totalVoto()">`).join("")}<p><b>Total: <span id="tv">${v?v.n:0}</span>/100</b></p><label>Comentario (opcional)</label><textarea id="vc" maxlength="1000">${esc(v?.c||"")}</textarea><button class="btn" onclick="votar()">Guardar voto</button><p class="small">${S.msg||(v?"Podés cambiar tu voto mientras dure la evaluación.":"Puntuá cada criterio de 0 a 20.")}</p>`}</div></div>`},
resultados(h){
 if(!isAdmin()){if(!(h.estado=="finalizada"&&h.publicar))return`<div class="card empty"><span class="ico">🕒</span><h3>Los resultados todavía no están publicados</h3></div>`;return ganadoresHtml(h.id)}
 const R_=S.ranking[h.id]||[],conv=R_.filter(r=>r.promedio!=null),top=conv.filter(r=>r.pos==1),vs=S.votos.filter(v=>(S.proyectos.find(p=>p.id==v.p)||{}).h==h.id),all=vs.map(v=>v.n),jueces=(S.miembros[h.id]||[]).filter(m=>m.rol=="juez");
 const dist=[...Array(10)].map((_,i)=>all.filter(n=>Math.min(9,Math.floor(n/10))==i).length),mx=Math.max(1,...dist),rs=S.resp[h.id]||[],pg=S.pregs[h.id]||[];
 return`${!h.publicar?`<div class="warn" style="margin-bottom:14px">Vista de admin: todavía no se publicaron resultados (Administrar → Publicar).</div>`:""}
 <div class="stats"><div class="stat"><b>${R_.length}</b>proyectos</div><div class="stat"><b>${vs.length}/${R_.length*jueces.length}</b>votos emitidos</div><div class="stat"><b>${f(all.length?all.reduce((a,b)=>a+b,0)/all.length:null)}</b>promedio general</div><div class="stat"><b>${top.length>1?"Empate":top[0]?esc(top[0].nombre):"–"}</b>${top.length>1?top.length+" en 1.º lugar":"ganador/a"}</div><div class="stat"><b>${S.nresp[h.id]||0}</b>encuestas</div></div>
 ${top.length>1?`<div class="warn" style="margin-bottom:14px">Empate en el 1.º puesto aun con el desempate (Prototipo y luego Pitch): ${top.map(t=>esc(t.nombre)).join(" y ")}. Decide la organización.</div>`:""}
 <div class="card"><h3>Ranking</h3><div class="tw"><table><tr><th>#</th><th>Proyecto</th><th>Equipo</th><th class="n">Promedio</th><th class="n">Votos</th><th class="n">Prototipo</th><th class="n">Pitch</th><th></th></tr>${R_.map(r=>`<tr class="${r.pos==1&&r.promedio!=null?"winr":""}"><td>${r.promedio==null?"–":r.pos+"º"}</td><td>${esc(r.nombre)}</td><td>${esc(r.equipo)}</td><td class="n">${f(r.promedio)}</td><td class="n">${r.votos}</td><td class="n">${f(r.proto)}</td><td class="n">${f(r.pitch)}</td><td>${R_.filter(x=>x.pos==r.pos&&x.promedio!=null).length>1&&r.promedio!=null?'<span class="pill eval">empate</span>':""}</td></tr>`).join("")}</table></div></div>
 <div class="card"><h3>Distribución de totales (sobre 100)</h3>${dist.map((c,i)=>`<div>${i*10}–${i==9?100:i*10+9} <span class="bar" style="width:${c/mx*70}%"></span> ${c}</div>`).join("")}</div>
 <div class="card"><h3>Participación del jurado</h3>${jueces.map(j=>`<div>${esc(j.nombre)}: ${vs.filter(v=>v.j==j.uid).length} votos</div>`).join("")||"<span class='small'>Sin jurado cargado.</span>"}</div>
 <div class="card"><h3>Encuesta de satisfacción (anónima)</h3>${S.nresp[h.id]?pg.map(p=>{const rr=rs.filter(r=>r.q==p.id);return p.tipo=="escala"?`<div>${esc(p.t)} <b>${f(rr.filter(r=>r.num).reduce((a,r)=>a+r.num,0)/(rr.filter(r=>r.num).length||1),1)}/5</b></div>`:`<div class="small"><b>${esc(p.t)}</b><br>${rr.filter(r=>r.texto).map(r=>esc(r.texto)).join(" · ")||"–"}</div>`}).join(""):"<span class='small'>Todavía sin respuestas.</span>"}</div>
 <button class="btn sec" onclick="csv('${h.id}')">Exportar CSV</button>`},
encuesta(h){if(isAdmin()&&!rolEn(h.id))return`<div class="card">La encuesta la completan los participantes cuando la hackatón finaliza. Hay ${S.nresp[h.id]||0} respuestas; el resultado está en la pestaña Resultados.</div>`;
 if(S.done[h.id])return`<div class="card empty"><span class="ico">💙</span><h3>¡Gracias! Ya respondiste.</h3></div>`;
 return`<p class="small">Es anónima: no se guarda quién respondió qué.</p><div class="card">${(S.pregs[h.id]||[]).map(p=>`<label>${esc(p.t)}</label>${p.tipo=="escala"?`<select class="q"><option value="">Elegí 1 a 5</option>${[1,2,3,4,5].map(n=>`<option>${n}</option>`).join("")}</select>`:`<textarea class="q" maxlength="1000"></textarea>`}`).join("")}<button class="btn" onclick="enviarEnc('${h.id}')">Enviar</button></div>`},
admin(h){const ms=S.miembros[h.id]||[];return`<div class="card"><h3>Datos</h3><label>Nombre</label><input id="en" value="${esc(h.nombre)}" maxlength="120"><label>Lugar</label><input id="el" value="${esc(h.lugar)}" maxlength="120"><label>Fecha</label><input id="ef" type="date" value="${esc(h.fecha)}"><label>Descripción</label><textarea id="ed" maxlength="2000">${esc(h.descripcion)}</textarea><label>Reglas</label><textarea id="er" maxlength="4000">${esc(h.reglas)}</textarea><label>Premios</label><textarea id="ep" maxlength="2000">${esc(h.premios)}</textarea><button class="btn" onclick="editarHack('${h.id}')">Guardar</button></div>
 <div class="card"><h3>🖼️ Banner</h3><p class="small">Imagen horizontal (se ve en la tarjeta y arriba del detalle). Sin banner se usa el diseño de CelestAr.</p><input id="eb" type="file" accept="image/png,image/jpeg,image/webp"><button class="btn sec" onclick="subirBanner('${h.id}')">Subir banner</button>${h.banner?`<button class="btn red" onclick="act(()=>B.quitarBanner('${h.id}'),'Banner quitado')">Quitar</button>`:""}</div>
 <div class="card"><h3>Estado</h3><select onchange="setH('${h.id}',{estado:this.value})">${Object.entries({inscripcion:"Inscripción abierta",evaluacion:"En evaluación",finalizada:"Finalizada"}).map(([k,v])=>`<option value="${k}" ${h.estado==k?"selected":""}>${v}</option>`).join("")}</select><p class="small">Inscripción: participantes cargan. Evaluación: jueces votan y la carga se congela. La carga no se cierra sola: pasala a Evaluación a mano cuando termine el tiempo de carga. Finalizada: se abre la encuesta.</p></div>
 <div class="card"><h3>Desempate y resultados</h3><p class="small">Ranking: promedio de los jueces sobre 100. Desempate: mayor promedio en Prototipo y, si sigue el empate, en Pitch.</p>
 <label class="chk"><input type="checkbox" ${h.publicar?"checked":""} onchange="setH('${h.id}',{publicar:this.checked})"> Publicar ganadores (públicos, solo con la hackatón finalizada). Se muestra nombre del proyecto y del equipo, sin datos personales.</label></div>
 <div class="card"><h3>Jurado de esta hackatón</h3><p class="small">Quien se registra en la web y se inscribe es participante. Acá solo sumás a los jurados por mail: son jurado únicamente en esta hackatón.</p>
 ${ms.filter(m=>m.rol=="juez").map(m=>`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid var(--line);padding:6px 0"><span>${esc(m.nombre)} <span class="small">· ${esc(m.email)}</span></span><button class="btn sm red" onclick="quitarM('${h.id}','${m.uid}')">Quitar</button></div>`).join("")||"<p class='small'>Todavía no hay jurados.</p>"}
 <label>Mail del jurado (tiene que tener cuenta en la web)</label><input id="mm" type="email"><button class="btn" onclick="addJ('${h.id}')">Agregar jurado</button></div>
 <div class="card"><h3>Participantes inscriptos (${ms.filter(m=>m.rol=="participante").length})</h3>${(()=>{const ps=ms.filter(m=>m.rol=="participante"),pend=ps.filter(m=>m.menor&&!m.cons).length;return(pend?`<div class="warn" style="margin-bottom:10px">⚠️ ${pend} menor${pend==1?"":"es"} con autorización pendiente: no puede${pend==1?"":"n"} cargar proyecto hasta que la marques.</div>`:"")+(ps.length?`<div class="tw"><table><tr><th>Nombre</th><th>Mail</th><th>Menor</th><th>Autorización</th><th></th></tr>${ps.map(m=>`<tr><td>${esc(m.nombre)}</td><td>${esc(m.email)}</td><td>${m.menor?"sí":"–"}</td><td>${m.menor?(m.cons?"✔ recibida":"⏳ pendiente"):"–"}</td><td>${m.menor?(m.cons?`<button class="btn sm sec" onclick="marcarAuth('${h.id}','${m.uid}',false)">Desmarcar</button>`:`<button class="btn sm" onclick="marcarAuth('${h.id}','${m.uid}',true)">Marcar recibida</button>`):""}</td></tr>`).join("")}</table></div>`:"<p class='small'>Todavía no se inscribió nadie.</p>")})()}</div>
 <div class="card"><h3>Comentarios del jurado (solo admin)</h3>${S.votos.filter(v=>v.c&&(S.proyectos.find(p=>p.id==v.p)||{}).h==h.id).map(v=>`<div class="small"><b>${esc(S.proyectos.find(p=>p.id==v.p).nombre)}</b> · ${esc(S.nombres?.[v.j]||"jurado")} (${v.n}/100): ${esc(v.c)}</div>`).join("")||"<span class='small'>Sin comentarios.</span>"}</div>
 <button class="btn red" onclick="borrarHack('${h.id}')">Eliminar esta hackatón</button>`}};
function cardProy(p,edit){return`<div class="card">${p.img?`<img class="pimg" src="${esc(p.img)}" alt="">`:""}<h3>${esc(p.nombre)}</h3>${p.equipo?`<div class="small">Equipo: ${esc(p.equipo)}</div>`:""}<p>${esc(p.desc)}</p><div>${p.archivos.map(a=>`${a.t=="link"?`📎 <a href="${/^https?:\/\//.test(a.url)?esc(a.url):"#"}" target="_blank" rel="noopener noreferrer">${esc(a.nombre)}</a>`:`📄 <a href="#" onclick="abrirArch('${p.id}','${a.id}');return false">${esc(a.nombre)}</a>`}${edit?` <button class="btn sm red" onclick="delArch('${p.id}','${a.id}')">✕</button>`:""}<br>`).join("")||"<span class='small'>Sin documentación.</span>"}</div></div>`}
function ganadoresHtml(id){const g=S.ganadores[id]||[];return g.length?`<div class="card win-card"><h3>🏆 ${g.length>1?"Ganadores (empate)":"Ganador/a"}</h3>${g.map(x=>`<div style="margin:8px 0"><b>${esc(x.nombre)}</b>${x.equipo?` · equipo ${esc(x.equipo)}`:""} <span class="pill fin">promedio ${f(x.promedio)}</span><br><span class="small">${esc(x.descripcion)}</span></div>`).join("")}</div>`:`<div class="card empty"><span class="ico">🏆</span><p>Todavía no hay ganadores para mostrar.</p></div>`}
// ===== acciones =====
function crearHack(){const o={nombre:val("nn"),lugar:val("nl"),fecha:val("nf"),descripcion:val("nd"),soloMayores:$("nm").checked};if(!o.nombre)return toast("Poné un nombre",1);S.nuevo=false;act(async()=>{await B.crearHack(o)},"Hackatón creada").then(()=>{const n=S.hacks.find(h=>h.nombre==o.nombre);if(n)ir(n.id)})}
function borrarHack(id){const h=hk(id);if(!confirm(`¿Eliminar "${h.nombre}" con todos sus proyectos, votos y encuesta? No se puede deshacer.`))return;act(()=>B.borrarHack(id),"Eliminada").then(()=>ir(null))}
function editarHack(id){const h=hk(id),o={nombre:val("en"),lugar:val("el"),fecha:val("ef")||null,descripcion:val("ed")};if(!REMOTE||h.reglas!==undefined){o.reglas=val("er");o.premios=val("ep")}act(()=>B.setHack(id,o),"Guardado")}
function setH(id,p){act(()=>B.setHack(id,p),"Guardado")}
async function subirBanner(id){const fl=$("eb").files[0];if(!fl)return toast("Elegí una imagen",1);try{const b=await resizeImg(fl,1600);act(()=>B.setBanner(id,b),"Banner actualizado")}catch(e){toast(e.message,1)}}
async function subirImgProy(h,pid){const fl=$("ai").files[0];if(!fl)return toast("Elegí una imagen",1);try{const b=await resizeImg(fl,1200);act(()=>B.setImgProy(h,pid,b),"Imagen guardada")}catch(e){toast(e.message,1)}}
function addJ(h){const e=val("mm");if(!e)return toast("Falta el mail",1);act(()=>B.agregarJurado(h,e),"Jurado agregado")}
function marcarAuth(h,uid,ok){act(()=>B.marcarAuth(h,uid,ok),ok?"Autorización registrada":"Autorización desmarcada")}
function abrirInscripcion(h){const H=hk(h);$("modalBody").innerHTML=`<h3 style="font-size:22px">Inscribirme a ${esc(H.nombre)}</h3><p class="small">Vas a participar con tu equipo y cargar tu proyecto.</p>${H.soloMayores?`<div class="warn" style="margin:10px 0">Esta hackatón es solo para mayores de 18 años.</div><label class="chk"><input id="imay" type="checkbox"> Confirmo que tengo 18 años o más.</label>`:`<label class="chk"><input id="imen" type="checkbox"> Soy menor de 18 años (la organización te va a pedir la autorización de tu madre, padre o tutor antes de que puedas cargar tu proyecto).</label>`}<label class="chk"><input id="iimg" type="checkbox"> ${esc(TXT_IMG)} <span class="small">Ver <a href="docs/consentimiento-participantes.pdf" target="_blank">consentimiento</a> y <a href="docs/cesion-derechos-imagen.pdf" target="_blank">cesión de imagen</a>.</span></label><button class="btn" onclick="confirmarInscripcion('${h}')">Confirmar inscripción</button><button class="btn sec" onclick="cerrarLogin()">Cancelar</button>`;$("modal").classList.add("on")}
function confirmarInscripcion(h){const H=hk(h);if(H.soloMayores&&!$("imay").checked)return toast("Confirmá que tenés 18 años o más",1);if(!$("iimg").checked)return toast("Tenés que aceptar ser filmado/a y fotografiado/a para inscribirte",1);const m=H.soloMayores?false:$("imen").checked;cerrarLogin();act(()=>B.inscribirme(h,m),"¡Listo, ya estás inscripto/a!")}
function quitarM(h,uid){if(confirm("¿Quitar a esta persona de la hackatón?"))act(()=>B.quitarMiembro(h,uid))}
function guardarProy(h){const o={nombre:val("pn"),equipo:val("pe"),desc:val("pd")};if(!o.nombre)return toast("Poné el nombre del proyecto",1);act(()=>B.guardarProy(h,o),"Guardado")}
function addLink(pid){const u=val("al");if(!/^https?:\/\//i.test(u))return toast("El link tiene que empezar con https://",1);act(()=>B.addLink(pid,u),"Link agregado")}
function addFile(h,pid){const fl=$("af").files[0];if(!fl)return toast("Elegí un archivo",1);if(fl.size>10485760)return toast("Máximo 10 MB",1);act(()=>B.addFile(h,pid,fl),"Archivo subido")}
function delArch(pid,aid){const a=S.proyectos.find(p=>p.id==pid).archivos.find(x=>x.id==aid);if(confirm("¿Quitar este archivo?"))act(()=>B.delArch(a))}
async function abrirArch(pid,aid){try{const a=S.proyectos.find(p=>p.id==pid).archivos.find(x=>x.id==aid);window.open(await B.fileUrl(a),"_blank","noopener")}catch(e){toast(e.message,1)}}
function totalVoto(){$("tv").textContent=CRIT.reduce((t,_,i)=>t+(+$("cr"+i).value||0),0)}
function votar(){const cr=CRIT.map((_,i)=>$("cr"+i).value.trim()==""?NaN:+$("cr"+i).value);if(cr.some(x=>!Number.isInteger(x)||x<0||x>20)){S.msg="Completá los 5 criterios con números enteros de 0 a 20.";return render()}act(()=>B.votar(S.selp,cr,$("vc").value)).then(()=>{S.msg="Voto guardado ✔";render()})}
function comentar(){const v=S.votos.find(x=>x.p==S.selp&&x.j==S.me.id);if(!v){S.msg="Primero elegí una nota.";return render()}act(()=>B.votar(S.selp,v.n,$("vc").value)).then(()=>{S.msg="Comentario guardado ✔";render()})}
function enviarEnc(h){const vals=[...document.querySelectorAll(".q")].map(e=>e.value);act(()=>B.enviarEnc(h,vals),"¡Gracias por responder!")}
function csv(h){const t=[["posicion","proyecto","equipo","promedio_sobre_100","votos","prom_prototipo","prom_pitch"],...(S.ranking[h]||[]).map(r=>[r.pos,r.nombre,r.equipo,f(r.promedio),r.votos,f(r.proto),f(r.pitch)])].map(r=>r.map(c=>{c=String(c??"");if(/^[=+\-@]/.test(c))c="'"+c;return'"'+c.replace(/"/g,'""')+'"'}).join(",")).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["﻿"+t],{type:"text/csv"}));a.download="resultados-hackaton.csv";a.click()}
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
(async()=>{try{await B.init()}catch(e){toast("No se pudo conectar: "+e.message,1)}route()})();
