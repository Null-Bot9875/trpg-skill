param([ValidateSet('start','stop','status','listen','test')][string]$Action='status',[ValidateRange(0,1000000000)][int]$After=0,[string]$HostRoom='',[switch]$Preview)
$ErrorActionPreference='Stop'
$seat=if($HostRoom){'host'}else{'guest'}
$id="Local\TRPG_v1_$seat"
function Signal($name){try{return [Threading.EventWaitHandle]::OpenExisting($id+$name)}catch{return $null}}
if($Action -in 'status','stop','start'){
  $stop=Signal 'stop'
  if($Action -eq 'stop'){
    if($stop){[void]$stop.Set();$stop.Dispose();for($i=0;$i -lt 40;$i++){Start-Sleep -Milliseconds 100;$s=Signal 'stop';if(!$s){break};$s.Dispose()};if($s){'stopping';exit 1}}
    'stopped';exit
  }
  if($Action -eq 'start' -and !$stop){
    $argsList=@('-NoProfile','-NonInteractive','-File',('"'+$PSCommandPath+'"'),'listen','-After',$After)
    if($Preview){$argsList+='-Preview'}
    if($HostRoom){$argsList+=@('-HostRoom',('"'+(Resolve-Path -LiteralPath $HostRoom).Path+'"'))}
    $proc=Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList $argsList -WindowStyle Hidden -PassThru
    for($i=0;$i -lt 80;$i++){Start-Sleep -Milliseconds 150;if($proc.HasExited){break};$r=Signal 'ready';if($r){$online=$r.WaitOne(0);$r.Dispose();if($online){break}}}
  }
  $r=Signal 'ready';if($r -and $r.WaitOne(0)){'online';exit};if(Signal 'stop'){'connecting';exit 2};'offline';exit 1
}
function NoticeKind($e,$seat){
  if($null -ne $e.notify){
    if(!$e.notify -or $e.seat -eq $seat){return}
    if($e.private){return '有一条私人线索'}
    switch($e.type){
      'room_act' {if($e.phase -eq 'respond'){return '队友正在等你回应'};return '队友提交了行动'}
      'room_check' {return '请确认行动风险'}
      'room_respond' {return '队友已回应'}
      'room_settle' {return '请核对结算'}
      'room_result' {return '行动已结算'}
      'room_roll' {return '已掷骰，等待结算'}
      'room_scene' {return '场景有更新'}
      default {return '有新的桌面消息'}
    }
  }
  $other=if($seat -eq 'guest'){'host'}else{'guest'}
  if($e.seat -cne $other -or $e.type -cne 'room_say'){return}
  if($e.text -cmatch '^【(待响应|轮到你|战斗|求助)】'){return $Matches[1]}
  if($seat -eq 'host'){return '队友行动'}
}
Add-Type -AssemblyName System.Windows.Forms,System.Drawing,System.Net.Http
$created=$false
$stop=[Threading.EventWaitHandle]::new($false,'ManualReset',$id+'stop',[ref]$created)
if(!$created){exit}
$ready=[Threading.EventWaitHandle]::new($false,'ManualReset',$id+'ready')
$tray=New-Object Windows.Forms.NotifyIcon
$tray.Icon=[Drawing.SystemIcons]::Information
$tray.Text='TRPG · 连接中'
$menu=New-Object Windows.Forms.ContextMenuStrip
$quit=$menu.Items.Add('退出跑团提醒');$quit.add_Click({[void]$stop.Set()})
$tray.ContextMenuStrip=$menu;$tray.Visible=$true
function Pump([int]$ms){$until=[DateTime]::UtcNow.AddMilliseconds($ms);do{[Windows.Forms.Application]::DoEvents();if($stop.WaitOne(100)){return}}while([DateTime]::UtcNow -lt $until)}
function Notify($kind,$seq,$detail){
  $msg="骰桌事件 #$seq，请回到 Codex 查看。"
  if($Preview -and $detail){$msg=([string]$detail -replace '[\p{C}]',' ');$msg=$msg.Substring(0,[Math]::Min(80,$msg.Length))}
  $tray.ShowBalloonTip(5000,"TRPG · $kind",$msg,[Windows.Forms.ToolTipIcon]::Info)}
try{
  if($Action -eq 'test'){Notify '本机测试' 0;Pump 3500;'test requested';return}
  if($HostRoom){
    $path=(Get-Content -Raw -LiteralPath $HostRoom | ConvertFrom-Json).host
    if($path -cnotmatch '\A/room/[A-Za-z0-9_-]{32}\z'){throw 'config'}
    $url='http://127.0.0.1:8765'+$path
  }else{
    $conf=(& codex.cmd mcp get dragon_room --json 2>$null | Out-String | ConvertFrom-Json)
    $url=$conf.transport.url
    if($conf.enabled -eq $false -or $url -cnotmatch '\Ahttp://[a-zA-Z0-9-]+\.[a-zA-Z0-9-]+\.ts\.net:8088/room/[A-Za-z0-9_-]{32}\z'){throw 'config'}
  }
  $handler=New-Object Net.Http.HttpClientHandler;$handler.AllowAutoRedirect=$false;$handler.UseProxy=$false
  $http=[Net.Http.HttpClient]::new($handler);$http.Timeout=[TimeSpan]::FromSeconds(23)
  $end=[DateTime]::UtcNow.AddHours(4);$first=$true;$fail=0;$last=[DateTime]::MinValue;$pending=$null
  while(!$stop.WaitOne(0) -and [DateTime]::UtcNow -lt $end){
    $wait=if($first -or $pending){0}else{15}
    $json=@{jsonrpc='2.0';id=1;method='tools/call';params=@{name='room_sync';arguments=@{after=$After;wait=$wait}}}|ConvertTo-Json -Depth 6 -Compress
    $body=[Net.Http.StringContent]::new($json,[Text.Encoding]::UTF8,'application/json');$res=$null
    try{
      $task=$http.PostAsync($url,$body)
      while(!$task.IsCompleted -and !$stop.WaitOne(0)){Pump 200}
      if($stop.WaitOne(0)){break}
      $res=$task.GetAwaiter().GetResult()
      if([int]$res.StatusCode -in 401,403,404,410){break}
      if(!$res.IsSuccessStatusCode){throw 'offline'}
      $rpc=$res.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
      if($rpc.error){break}
      $page=$rpc.result.content[0].text | ConvertFrom-Json
      if($page.seat -cne $seat -or $page.next -ne ($After+$page.events.Count)){break}
      $fail=0;$first=$false;$tray.Text='TRPG · 正在监听';[void]$ready.Set()
      foreach($e in $page.events){if($e.seq -ne ($After+1)){throw 'sequence'};$After=$e.seq;$kind=NoticeKind $e $seat;if($kind){$detail=if(!$e.private){$e.text}else{''};$pending=@($kind,$After,$detail)}}
      if($pending -and $page.next -eq $page.latest){
        if(([DateTime]::UtcNow-$last).TotalSeconds -ge 5){Notify $pending[0] $pending[1] $pending[2];$last=[DateTime]::UtcNow;$pending=$null}else{Pump 1000}
      }
    }catch{[void]$ready.Reset();$tray.Text='TRPG · 重连中';$fail++;if($fail -ge 10){break};Pump ([Math]::Min(30000,1000*[Math]::Pow(2,$fail)))}finally{$body.Dispose();if($res){$res.Dispose()}}
  }
  if(!$stop.WaitOne(0)){$tray.ShowBalloonTip(4000,'TRPG · 监听结束','房间已关闭或连接中断，请重新入桌。',[Windows.Forms.ToolTipIcon]::Warning);Pump 3000}
}finally{if($http){$http.Dispose()};$tray.Visible=$false;$tray.Dispose();$menu.Dispose();$ready.Dispose();$stop.Dispose()}
