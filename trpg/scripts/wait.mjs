import { execFileSync } from 'node:child_process'
async function waitForHost(url, after, mode, deadline) {
  if (!Number.isInteger(after) || after < 0 || after > 1000000000 || !['all','prompt'].includes(mode)) throw Error()
  while (deadline - Date.now() > 1500) {
    const wait = Math.min(15, Math.floor((deadline - Date.now() - 500)/1000))
    const response = await fetch(url, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(Math.min(20000,deadline-Date.now())),
      headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',
        params:{name:'room_sync',arguments:{after,wait}}})
    })
    if (!response.ok) throw Error()
    const page = JSON.parse((await response.json()).result.content[0].text)
    if (page.seat !== 'guest' || page.next !== after + page.events.length ||
        page.events.some((e,i)=>e.seq!==after+i+1)) throw Error()
    for (const e of page.events) {
      if (e.seat !== 'host') continue
      if (mode==='all' || e.notify===true || (e.type==='room_say' && /^【(待响应|轮到你|战斗|求助)】/.test(e.text))) return 'ready '+e.seq
    }
    after = page.next
  }
  return 'timeout'
}
try {
  const win = process.platform==='win32'
  const data = execFileSync(win?'cmd.exe':'codex',win?['/d','/c','codex.cmd mcp get dragon_room --json']:['mcp','get','dragon_room','--json'],{timeout:8000,stdio:['ignore','pipe','ignore']})
  const config = JSON.parse(data)
  const url = config.transport.url
  if (config.enabled===false || !/^http:\/\/[a-zA-Z0-9-]+\.[a-zA-Z0-9-]+\.ts\.net:8088\/room\/[A-Za-z0-9_-]{32}$/.test(url)) throw Error()
  console.log(await waitForHost(url,Number(process.argv[2]),process.argv[3],Date.now()+90000))
} catch { console.log('offline') }
