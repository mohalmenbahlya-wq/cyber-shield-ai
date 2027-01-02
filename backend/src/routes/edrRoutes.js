import express from 'express';
import { requireAdminAuth } from '../services/auth.js';
import {
  getEdrAgentToken,
  verifyEdrAgentToken,
  ingestEdrHeartbeat,
  listEdrHosts,
  listEdrAlerts,
  removeEdrHost
} from '../services/edrEngine.js';

const router = express.Router();

// Public read-only telemetry overview (never exposes the agent token!)
router.get('/overview', async (_req, res) => {
  try {
    const [hosts, alerts] = await Promise.all([listEdrHosts(), listEdrAlerts(30)]);
    return res.json({
      ok: true,
      meta: {
        telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
        tokenConfiguredInEnv: Boolean(process.env.EDR_AGENT_TOKEN)
      },
      hosts,
      alerts
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Admin-only endpoint to retrieve enrollment token & ready-to-run Windows/Linux 1-line scripts
router.get('/enrollment', requireAdminAuth, (req, res) => {
  const token = getEdrAgentToken();
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host');
  const ingestUrl = `${proto}://${host}/api/edr/ingest`;

  const windowsPs1 = `$u='${ingestUrl}';$t='${token}';while($true){try{$c=[math]::Round((Get-CimInstance Win32_Processor).LoadPercentage,1);$o=Get-CimInstance Win32_OperatingSystem;$r=[math]::Round((($o.TotalVisibleMemorySize-$o.FreePhysicalMemory)/$o.TotalVisibleMemorySize)*100,1);$p=@(Get-Process|Sort-Object CPU -Descending|Select-Object -First 15|ForEach-Object{@{name=$_.ProcessName;pid=$_.Id;cpu=[math]::Round($_.CPU,1)}});$n=@(Get-NetTCPConnection -State Established -EA SilentlyContinue|Where-Object{$_.RemoteAddress -notmatch '^(127\\.|::1|0\\.0\\.0\\.0)'}|Select-Object -First 15|ForEach-Object{@{remoteIp=$_.RemoteAddress;remotePort=$_.RemotePort;process=(Get-Process -Id $_.OwningProcess -EA SilentlyContinue).ProcessName}});$f=(Get-WinEvent -FilterHashtable @{LogName='Security';Id=4625;StartTime=(Get-Date).AddMinutes(-15)} -EA SilentlyContinue|Measure-Object).Count;$b=@{hostname=$env:COMPUTERNAME;os=$o.Caption;cpuPct=$c;ramPct=$r;failedLogins=$f;processes=$p;connections=$n}|ConvertTo-Json -Depth 4;Invoke-RestMethod -Uri $u -Method Post -Headers @{Authorization="Bearer $t"} -ContentType 'application/json' -Body $b|Out-Null}catch{};Start-Sleep -Seconds 30}`;

  const linuxBash = `while true; do CPU=$(top -bn1 | awk '/Cpu\\(s\\)/{print 100-$8}'); RAM=$(free | awk '/Mem:/{printf "%.1f", $3/$2*100}'); HOST=$(hostname); OS=$(uname -sr); PROCS=$(ps -eo comm=,pid=,%cpu= --sort=-%cpu | head -n 12 | awk 'BEGIN{printf "["}{printf "%s{\\"name\\":\\"%s\\",\\"pid\\":%s,\\"cpu\\":%s}",(NR>1?",":""),$1,$2,$3}END{printf "]"}'); curl -sS -X POST "${ingestUrl}" -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d "{\\"hostname\\":\\"$HOST\\",\\"os\\":\\"$OS\\",\\"cpuPct\\":\${CPU:-0},\\"ramPct\\":\${RAM:-0},\\"failedLogins\\":0,\\"processes\\":$PROCS,\\"connections\\":[]}" >/dev/null 2>&1; sleep 30; done`;

  return res.json({
    ok: true,
    ingestUrl,
    tokenMasked: `${token.slice(0, 10)}...${token.slice(-4)}`,
    windowsPs1,
    linuxBash
  });
});

// Live Telemetry Ingest from Windows/Linux EDR Agents
router.post('/ingest', async (req, res) => {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!verifyEdrAgentToken(bearer)) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="CyberShield-EDR"');
    return res.status(401).json({ ok: false, error: 'Invalid or missing EDR agent token.' });
  }
  try {
    const out = await ingestEdrHeartbeat(req.body || {});
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.delete('/hosts/:hostId', requireAdminAuth, async (req, res) => {
  try {
    const out = await removeEdrHost(req.params.hostId);
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
