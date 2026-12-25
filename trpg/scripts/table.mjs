import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {join} from 'node:path'
import {execFileSync,spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const positive=n=>n>0?'+'+n:String(n)
export function projection(w){
 const l=Object.values(w.actions),a=l.find(x=>x.phase==='confirm'&&x.actor===w.seat)??l.find(x=>x.roll)??l.find(x=>x.quote)
 const last=w.recent.find(x=>x.result?.dice),q=a?.quote,roll=a?.roll??(!a?last?.result:null),id=a?.id??last?.id
 const canRoll=!!a&&a.phase==='confirm'&&a.actor===w.seat
 const note=q?`难度 ${q.dc}　·　修正 ${positive(q.mod)}　·　${q.odds.map(([k,,v])=>k+' '+v).join('　')}`:''
 const title=a?.text??(last?'上次检定':'等待下一次冒险')
 const detail=q?[a.text,`基础难度 ${q.base}　${q.reason}`,...q.environment.map(f=>f.reason+' '+positive(f.value)),`${({body:'身体',mind:'心智',presence:'风采'})[q.stat]} ${positive(q.attribute)}`,q.skill?q.skill+' +1':'',q.assist?'协助 +1':'',...q.conditions.map(f=>f.reason+' '+positive(f.value)),q.source].filter(Boolean).join('\n'):''
 return {id,seat:w.seat,canRoll,roll,title:title.length>15?title.slice(0,14)+'…':title,note,detail,info:q?`风险 · ${q.risk}`:w.status+' · '+(last?'回放不会产生新骰点。':'有检定时自动展示。')}
}
export async function showTable(call){
 const secret=randomUUID(),html=readFileSync(new URL('../assets/table.html',import.meta.url));let proof='',lastId,lastSeen=Date.now(),origin
 const s=createServer({requestTimeout:6000},async(req,res)=>{
  const respond=(code,val,mime='application/json')=>{res.writeHead(code,{'Content-Type':mime,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'"});res.end(val)}
  if('http://'+req.headers.host!==origin)return respond(403)
  if(req.method==='GET'&&req.url==='/')return respond(200,html,'text/html;charset=utf-8')
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-dice-session']!==secret||!['/view','/throw','/draft','/accept'].includes(req.url))return respond(403)
  lastSeen=Date.now()
  try{
   let b='';req.setEncoding('utf8');for await(const chunk of req){b+=chunk;if(b.length>1600)return respond(413)}
   let w=await call('room_state',{}),r=projection(w)
   if(req.url==='/draft'||req.url==='/accept'){
    const {key,card}=JSON.parse(b)
    if(w.cards[w.seat]||!/^[-a-f0-9]{36}$/.test(key))return respond(409)
    const out=req.url==='/draft'?await call('room_draft',{...card,key}):await call('room_character',{...card,key:'c_'+key,reviewKey:key})
    return respond(200,JSON.stringify(out))
   }
   if(!w.cards[w.seat])r.guide=(await call('room_guide',{})).templates
   if(req.url==='/throw'){
    const body=JSON.parse(b)
    if(!r.canRoll||!proof||body.proof!==proof||body.id!==r.id||lastId!==w.campaign+':'+r.id)return respond(409)
    proof='';await call('room_decide',{id:r.id,accept:true,key:'dice_'+w.campaign+'_'+r.id});r=projection(await call('room_state',{}))
   }
   if(r.canRoll){const ref=w.campaign+':'+r.id;if(lastId!==ref||!proof){proof=randomUUID();lastId=ref}r.proof=proof}
   respond(200,JSON.stringify(r))
  }catch{respond(503)}
 });await new Promise((resolve,reject)=>s.once('error',reject).listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+s.address().port
 const timer=setInterval(()=>{if(Date.now()-lastSeen>180000)s.close()},30000);timer.unref();s.on('close',()=>clearInterval(timer));return {link:origin+'/#table='+secret,close:()=>s.close()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const role=process.argv[2];let address
 try{
 if(role==='host'){let c=JSON.parse(readFileSync(join(process.env.LOCALAPPDATA,'DragonRoom','v2','room.json')));if(!/^\/room\/[\w-]{32}$/.test(c.host))throw Error();address='http://127.0.0.1:8765'+c.host}
 else if(role==='guest'){let cfg=JSON.parse(execFileSync('cmd.exe',['/d','/c','codex.cmd mcp get dragon_room --json'],{windowsHide:true,stdio:['ignore','pipe','ignore'],timeout:8000}));address=cfg.transport.url;if(!cfg.enabled||!/^http:\/\/[a-zA-Z0-9-]+\.[a-zA-Z0-9-]+\.ts\.net:8088\/room\/[A-Za-z0-9_-]{32}$/.test(address))throw Error()}else throw Error()
 let call=async(name,args)=>{let r=await fetch(address,{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(15000),body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});let out=(await r.json()).result;if(!out||out.isError)throw Error();return JSON.parse(out.content[0].text)}
 if((await call('room_state',{})).seat!==role)throw Error()
 const t=await showTable(call);spawn('rundll32.exe',['url.dll,FileProtocolHandler',t.link],{windowsHide:true,stdio:'ignore'});setTimeout(()=>t.close(),14400000).unref()
 }catch{console.error('无法打开骰桌，请确认已连接新版房间。');process.exitCode=1}
}
