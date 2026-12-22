# SPDX-License-Identifier: GPL-3.0-or-later
# The installer's questions: which folder, and automatic start or not (1.0.0-beta.3). Each case in its own fake profile, with the
# answers typed as a user would. Touches neither the real profile, the sim nor the firewall.
#   powershell -NoProfile -ExecutionPolicy Bypass -File test\installer-sandbox-3.ps1 <unpacked package> <empty work folder>
param([Parameter(Mandatory)][string]$Package, [Parameter(Mandatory)][string]$Work)
$ErrorActionPreference = 'Stop'
$fails = 0
function Check($ok, $what) { if ($ok) { Write-Host "PASS $what" } else { Write-Host "FAIL $what" -ForegroundColor Red; $script:fails++ } }
New-Item -ItemType Directory -Force $Work | Out-Null
$Work = (Resolve-Path $Work).Path; $Package = (Resolve-Path $Package).Path
$env:MSFS_CDU_INSTALL_TEST = '1'
$OutputEncoding = [Console]::InputEncoding   # typed answers keep their letters (not only ASCII)
function New-Profile($name) {
  $root = Join-Path $Work $name
  $p = [ordered]@{ Root = $root; App = Join-Path $root 'Roaming'; Local = Join-Path $root 'Local'; Home = Join-Path $root 'Home' }
  $p.Steam = Join-Path $p.App 'Microsoft Flight Simulator 2024'; $p.ExeXml = Join-Path $p.Steam 'exe.xml'
  $p.Com = Join-Path $root 'Packages\Community'; $p.Pkg = Join-Path $p.Com 'z-msfsdeck-cdu'; $p.Default = Join-Path $p.Home 'iCDU'
  New-Item -ItemType Directory -Force $p.Steam, $p.Local, $p.Home, $p.Com | Out-Null
  Set-Content (Join-Path $p.Steam 'UserCfg.opt') "InstalledPackagesPath `"$(Join-Path $root 'Packages')`""
  Set-Content $p.ExeXml '<?xml version="1.0" encoding="Windows-1252"?><SimBase.Document Type="Launch" version="1,0"><Descr>Launch</Descr><Filename>EXE.xml</Filename><Launch.Addon><Name>Other</Name><Path>C:\x.exe</Path></Launch.Addon></SimBase.Document>'
  return $p
}
function Use($p) { $env:APPDATA = $p.App; $env:LOCALAPPDATA = $p.Local; $env:USERPROFILE = $p.Home }
# $answers: what the user types, one line per question.
function Run($p, [string[]]$answers, [string[]]$a = @()) {
  $ErrorActionPreference = 'Continue'; Use $p
  $out = $answers | & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Package 'install.ps1') -SkipFirewall @a 2>&1 | Out-String
  return @{ code = $LASTEXITCODE; out = $out }
}
function Auto($p) { $n = ([xml](Get-Content $p.ExeXml -Raw)).SelectNodes("//Launch.Addon[Name='MSFS-CDU']/Path"); @($n | ForEach-Object InnerText) -join '|' }
function Has($dir) { (Test-Path (Join-Path $dir 'MSFS-CDU.exe')) -and (Test-Path (Join-Path $dir 'install.json')) }

# ---------- F1: Enter, Enter, Y: the suggested folder and automatic start; nothing of iCDU's in AppData\Local ----------
$p = New-Profile 'F1'
$r = Run $p @('', '', 'Y')
Check ($r.code -eq 0 -and (Has $p.Default) -and (Auto $p) -eq (Join-Path $p.Default 'MSFS-CDU.exe')) "F1 Enter accepts the suggested folder and automatic start`n$($r.out)"
Check (-not (Test-Path (Join-Path $p.Local 'MSFS-CDU'))) 'F1 nothing in AppData\Local'
$txt = Get-Content (Join-Path $p.Default 'INSTALLED-FILES.txt') -Raw
Check ($txt.Contains($p.Pkg) -and $txt.Contains($p.ExeXml) -and $txt.Contains($p.Default)) 'F1 INSTALLED-FILES.txt names the folder, the Community package and exe.xml'
New-Item -ItemType Directory -Force (Join-Path $p.Default 'user\profiles\mine') | Out-Null; Set-Content (Join-Path $p.Default 'user\profiles\mine\profile.json') '{"mine":1}'
$r = Run $p @('', '', 'Y')
Check ($r.code -eq 0 -and $r.out -match 'already installed in' -and (Has $p.Default) -and (Test-Path (Join-Path $p.Default 'user\profiles\mine\profile.json'))) "F1 upgrade: Enter keeps the folder and the profiles`n$($r.out)"

# ---------- F2: moving to a pasted folder (with quotes, spaces and Swedish letters) ----------
$new = Join-Path $p.Root ('Mina till' + [char]0xE4 + 'gg\iCDU & co')
$r = Run $p @("  `"$new`" ", '', 'Y')
Check ($r.code -eq 0 -and (Has $new) -and (Auto $p) -eq (Join-Path $new 'MSFS-CDU.exe')) "F2 moved to the pasted folder`n$($r.out)"
Check ((Get-Content (Join-Path $new 'user\profiles\mine\profile.json') -Raw).Trim() -eq '{"mine":1}') 'F2 own profile came along'
Check ((Test-Path (Join-Path $p.Default 'user\profiles\mine\profile.json')) -and @(Get-ChildItem -Force $p.Default).Count -eq 1) 'F2 only the user''s own profiles are left in the old folder'

# ---------- F3: the installed Uninstall.cmd removes the folder it is in, started from that folder ----------
Use $p
Push-Location $new
try { $ErrorActionPreference = 'Continue'; 'Y', '' | & cmd /c "`"$(Join-Path $new 'Uninstall.cmd')`" -SkipFirewall" 2>&1 | Out-String | Set-Variable u } finally { Pop-Location; $ErrorActionPreference = 'Stop' }
Check ($u -match 'iCDU is uninstalled' -and -not (Test-Path (Join-Path $new 'MSFS-CDU.exe')) -and -not (Test-Path (Join-Path $new 'INSTALLED-FILES.txt')) -and (Auto $p) -eq '' -and -not (Test-Path $p.Pkg)) "F3 Uninstall.cmd removes everything`n$u"
Check (@(Get-ChildItem -Force $new).Count -eq 1 -and (Test-Path (Join-Path $new 'user\profiles\mine\profile.json'))) 'F3 own profiles are kept'

# ---------- F4: no automatic start ----------
$p = New-Profile 'F4'; $xml = Get-Content $p.ExeXml -Raw
$r = Run $p @('', 'n', 'Y')
Check ($r.code -eq 0 -and (Has $p.Default) -and (Get-Content $p.ExeXml -Raw) -eq $xml -and -not (Get-ChildItem $p.Steam -Filter 'exe.xml.bak-*')) "F4 exe.xml is not touched`n$($r.out)"
Check ((Test-Path (Join-Path $p.Default 'Start-iCDU.cmd')) -and $r.out -match 'Start-iCDU.cmd' -and (Test-Path $p.Pkg)) 'F4 says how to start it'
$r = Run $p @('', '', 'Y')
Check ($r.code -eq 0 -and $r.out -match 'already installed in' -and (Auto $p) -eq '') 'F4 upgrade finds it without autostart, and Enter keeps the choice'
$r = Run $p @('', 'y', 'Y'); Check ((Auto $p) -eq (Join-Path $p.Default 'MSFS-CDU.exe')) 'F4 automatic start can be turned on'
$r = Run $p @('', 'n', 'Y'); Check ($r.code -eq 0 -and (Auto $p) -eq '' -and (Get-Content $p.ExeXml -Raw) -match '<Name>Other</Name>') 'F4 and off again; other entries kept'

# ---------- F5: unsuitable folders are explained and asked again; nothing changes before Y ----------
$p = New-Profile 'F5'; $xml = Get-Content $p.ExeXml -Raw
$busy = Join-Path $p.Root 'Busy'; New-Item -ItemType Directory $busy | Out-Null; Set-Content (Join-Path $busy 'other.txt') 'x'
$r = Run $p @('addons\iCDU', (Join-Path $env:ProgramFiles 'iCDU'), (Join-Path $p.Com 'iCDU'), (Join-Path $Package 'iCDU'), (Join-Path $p.Root 'a[1]'), $busy, '', '', 'n')
foreach ($m in 'drive letter', 'administrator', 'belongs to the simulator', 'started the installation from', 'must not contain', 'other files') { Check ($r.out -match $m) "F5 explained: $m" }
Check ($r.out -match [regex]::Escape((Join-Path $busy 'iCDU'))) "F5 a folder of its own is suggested`n$($r.out)"
Check ($r.code -eq 1 -and $r.out -match 'Nothing was changed' -and @(Get-ChildItem $busy).Count -eq 1 -and -not (Test-Path $p.Default) -and (Get-Content $p.ExeXml -Raw) -eq $xml) 'F5 nothing changed'
$r = Run $p @() @('-InstallDir', $p.Com, '-Autostart', 'yes')
Check ($r.code -eq 1 -and $r.out -match 'cannot be used' -and $r.out -notmatch 'Type Y') 'F5 -InstallDir is checked too'

# ---------- F6: a move that fails half-way leaves the earlier installation working ----------
$p = New-Profile 'F6'; $r = Run $p @('', '', 'Y'); Check ($r.code -eq 0) 'F6 setup install'
Set-Content (Join-Path $p.Default 'user\selection.json') '{"keep":1}'
$xml = Get-Content $p.ExeXml -Raw; $new = Join-Path $p.Root 'Moved'
$lock = [IO.File]::Open((Join-Path $p.Pkg 'manifest.json'), 'Open', 'Read', 'None')
try { $r = Run $p @($new, '', 'Y') } finally { $lock.Close() }
Check ($r.code -eq 2 -and $r.out -match 'all changes were undone' -and (Has $p.Default) -and (Get-Content $p.ExeXml -Raw) -eq $xml -and (Test-Path (Join-Path $p.Default 'user\selection.json'))) "F6 the earlier installation is unchanged`n$($r.out)"
Check (-not (Test-Path $new)) 'F6 nothing left in the new folder'

# ---------- F7: an installation from before beta.3 in AppData\Local is found, and its folder is suggested ----------
$p = New-Profile 'F7'; $legacy = Join-Path $p.Local 'MSFS-CDU'
$r = Run $p @('Y') @('-InstallDir', $legacy, '-Autostart', 'no'); Check ($r.code -eq 0 -and (Has $legacy)) 'F7 setup install'
$r = Run $p @($p.Default, '', 'Y')
Check ($r.code -eq 0 -and $r.out -match [regex]::Escape($legacy) -and (Has $p.Default) -and -not (Test-Path $legacy)) "F7 moved out of AppData, nothing left there`n$($r.out)"

Write-Host "$fails failure(s)"; exit $fails
