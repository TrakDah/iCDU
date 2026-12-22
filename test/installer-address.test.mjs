// SPDX-License-Identifier: GPL-3.0-or-later
// The installer's address choice for the iPad (installer/install.ps1, Select-ICduAddresses): all private networks, VPN and
// virtual adapters last, the adapter with a default gateway first.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const src = fs.readFileSync(new URL('../installer/install.ps1', import.meta.url), 'utf8');
const fn = /# BEGIN Select-ICduAddresses[\s\S]*?# END Select-ICduAddresses/.exec(src)?.[0];

function select(candidates) {
  const ps = `${fn}\n$c = '${JSON.stringify(candidates).replace(/'/g, "''")}' | ConvertFrom-Json\n@(Select-ICduAddresses $c) | ForEach-Object { "$($_.IPAddress)|$($_.Vpn)" }`;
  const out = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
  return out.split(/\r?\n/).filter(Boolean).map((l) => { const [ip, vpn] = l.split('|'); return { ip, vpn: vpn === 'True' }; });
}

test('Installer address: all private ranges, VPN and virtual adapters last, gateway first', { skip: process.platform !== 'win32' }, () => {
  assert.ok(fn, 'function found between the BEGIN/END markers');
  const r = select([
    { IPAddress: '172.20.48.1', Alias: 'vEthernet (WSL)', Description: 'Hyper-V Virtual Ethernet Adapter', Gateway: false, Metric: 5000 },
    { IPAddress: '10.8.0.2', Alias: 'NordLynx', Description: 'NordLynx Tunnel', Gateway: true, Metric: 1 },
    { IPAddress: '10.0.0.23', Alias: 'Wi-Fi', Description: 'Intel Wi-Fi 6E AX211', Gateway: true, Metric: 35 },
    { IPAddress: '172.16.5.9', Alias: 'Ethernet 2', Description: 'Realtek USB GbE', Gateway: false, Metric: 25 },
    { IPAddress: '169.254.3.4', Alias: 'Ethernet 3', Description: 'Realtek', Gateway: false, Metric: 5 },
    { IPAddress: '172.32.0.1', Alias: 'Ethernet 4', Description: 'Realtek', Gateway: true, Metric: 5 },
    { IPAddress: '8.8.4.4', Alias: 'Ethernet 5', Description: 'Realtek', Gateway: true, Metric: 5 },
  ]);
  assert.deepEqual(r.map((x) => x.ip), ['10.0.0.23', '172.16.5.9', '10.8.0.2', '172.20.48.1']);
  assert.deepEqual(r.map((x) => x.vpn), [false, false, true, true]);
});

test('Installer address: a plain home network on 192.168 is still chosen', { skip: process.platform !== 'win32' }, () => {
  const r = select([
    { IPAddress: '192.168.56.1', Alias: 'Ethernet 2', Description: 'VirtualBox Host-Only Ethernet Adapter', Gateway: false, Metric: 25 },
    { IPAddress: '192.168.1.100', Alias: 'Ethernet', Description: 'Intel I225-V', Gateway: true, Metric: 25 },
  ]);
  assert.deepEqual(r, [{ ip: '192.168.1.100', vpn: false }, { ip: '192.168.56.1', vpn: true }]);
  assert.deepEqual(select([]), []);
});

test('Installer firewall rule: named iCDU, and the old MSFS-CDU rule is removed on install and uninstall', { skip: process.platform !== 'win32' }, () => {
  const fw = /# BEGIN Set-Firewall[\s\S]*?# END Set-Firewall/.exec(src)?.[0];
  const names = /^\$Name = .*$|^\$FirewallRule = .*$/gm;
  assert.ok(fw && src.match(names).length === 2);
  // The Windows cmdlets are replaced by functions of the same name: nothing in the real firewall is read or changed.
  const run = (program) => execFileSync('powershell', ['-NoProfile', '-Command', `
function Get-NetFirewallRule($DisplayName, $ErrorAction) { [pscustomobject]@{ N = $DisplayName } }
function Remove-NetFirewallRule { process { Write-Host "remove $($_.N)" } }
function New-NetFirewallRule($DisplayName, $Direction, $Program, $Protocol, $LocalPort, $Profile, $Action) { Write-Host "add $DisplayName $Direction $Protocol $LocalPort $Profile $Action $Program" }
${src.match(names).join('\n')}
${fw}
Set-Firewall '${program}'`], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  assert.deepEqual(run('C:\\x\\MSFS-CDU.exe'), ['remove iCDU', 'remove MSFS-CDU', 'add iCDU Inbound TCP 8095 Private Allow C:\\x\\MSFS-CDU.exe']);
  assert.deepEqual(run(''), ['remove iCDU', 'remove MSFS-CDU']);
});
