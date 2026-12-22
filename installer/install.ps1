# SPDX-License-Identifier: GPL-3.0-or-later
# MSFS-CDU installation (run via Install.cmd / Uninstall.cmd). Sprint 01, IC-06 + Transparency by Design (T1, T4).
#  1. Only reads (the sim's folders, Community, exe.xml) and shows exactly what will change.
#  2. Asks where iCDU should be (Enter = the suggested folder) and if it should start with the sim. Then the user types Y to
#     continue; anything else aborts, and then nothing has changed.
#  3. Install: the whole package is checked before anything changes, the new version is prepared next to the old one, and
#     then swapped in. If any step fails, every step already made is undone: the previous version and its record remain.
#  4. Everything that changed is recorded in install.json in iCDU's folder (in words: INSTALLED-FILES.txt), which the uninstaller follows. The
#     uninstaller removes only what is listed in the preview (iCDU's own files); unknown files are left alone.
# Never changes PATH. Administrator rights are only needed for the firewall rule (its own UAC prompt, can be declined).
# -InstallDir <folder> and -Autostart yes|no: answer those questions beforehand. With -Uninstall, -InstallDir is where to look first.
# -Yes: skip all questions (automated tests only). -SkipFirewall: leave the firewall alone (no UAC prompt).
param([switch]$Uninstall, [switch]$Yes, [switch]$SkipFirewall, [switch]$FirewallOnly, [string]$ExePath, [string]$Community, [string]$InstallDir, [ValidateSet('', 'yes', 'no')][string]$Autostart = '')
$ErrorActionPreference = 'Stop'
$Name = 'MSFS-CDU'
$FirewallRule = 'iCDU'   # versions before 1.0.0-beta.4 named the rule MSFS-CDU ($Name); that one is always removed
$Pkg = 'z-msfsdeck-cdu'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
# Everything that belongs to iCDU is in one folder, chosen by the user. user\ in it holds the user's profiles and choices (Sprint
# 01B): the installer only creates the .template example there; the rest is touched neither on upgrade nor on uninstall.
function Set-Dest([string]$folder) {
  $script:Dest = $folder
  $script:Exe = Join-Path $folder 'MSFS-CDU.exe'
  $script:Manifest = Join-Path $folder 'install.json'
  $script:UserDir = Join-Path $folder 'user'
  $script:Template = Join-Path $script:UserDir 'profiles\.template'
}
# The suggestion for a new installation: easy to find, needs no administrator, and is not synchronised to OneDrive.
$DefaultDest = Join-Path $env:USERPROFILE 'iCDU'
# Program files that are ours; everything else in $Dest (logs, settings) is left alone on upgrade.
$AppItems = @('MSFS-CDU.exe', 'ffmpeg', 'profiles', 'README.txt', 'LICENSE', 'THIRD-PARTY-NOTICES.md', 'DISCLAIMER.md', 'GLOBAL-OVERRIDES.md', 'licenses', 'VERSION.txt', 'Restore-MCDU-window.cmd', 'Uninstall.cmd', 'Start-iCDU.cmd', 'install.ps1')
# What the uninstaller removes from $Dest: the program files, the record and iCDU's logs. Anything else is left alone.
$OwnItems = @($AppItems) + @('install.json', 'INSTALLED-FILES.txt', 'logs')

# BEGIN Set-Firewall (tested by test/installer-address.test.mjs)
function Set-Firewall([string]$program) {
  foreach ($r in $FirewallRule, $Name) { Get-NetFirewallRule -DisplayName $r -ErrorAction SilentlyContinue | Remove-NetFirewallRule }
  if ($program) {
    New-NetFirewallRule -DisplayName $FirewallRule -Direction Inbound -Program $program -Protocol TCP -LocalPort 8095 -Profile Private -Action Allow | Out-Null
  }
}
# END Set-Firewall
if ($FirewallOnly) {
  try { Set-Firewall $ExePath; exit 0 } catch { exit 2 }
}

function Ok($t) { Write-Host "  [done] $t" -ForegroundColor Green }
function Warn($t) { Write-Host "  [not done] $t" -ForegroundColor Yellow }

# ---------- The address for the iPad ----------
# BEGIN Select-ICduAddresses (tested by test/installer-address.test.mjs)
# Private IPv4 addresses (10.x, 172.16-31.x, 192.168.x), sorted: ordinary adapters before VPN/virtual ones, adapters with
# a default gateway first, then lowest metric. $candidates: IPAddress, Alias, Description, Gateway (bool), Metric.
function Select-ICduAddresses($candidates) {
  $virtual = 'Hyper-V|vEthernet|VirtualBox|VMware|WSL|Loopback|TAP-|Wintun|WireGuard|Tailscale|ZeroTier|OpenVPN|AnyConnect|Fortinet|GlobalProtect|Hamachi|NordLynx|VPN'
  $list = foreach ($c in @($candidates)) {
    $ip = [string]$c.IPAddress
    $private = $ip -match '^10\.' -or $ip -match '^192\.168\.' -or ($ip -match '^172\.(\d+)\.' -and [int]$Matches[1] -ge 16 -and [int]$Matches[1] -le 31)
    if (-not $private) { continue }
    [pscustomobject]@{ IPAddress = $ip; Alias = [string]$c.Alias; Vpn = ("$($c.Alias) $($c.Description)" -match $virtual); Gateway = [bool]$c.Gateway; Metric = [int]$c.Metric }
  }
  @($list | Sort-Object @{ e = { $_.Vpn } }, @{ e = { -not $_.Gateway } }, @{ e = { $_.Metric } })
}
# END Select-ICduAddresses
function Get-ICduAddresses {
  $cfg = Get-NetIPConfiguration -ErrorAction SilentlyContinue | Where-Object { $_.NetAdapter.Status -eq 'Up' }
  $c = foreach ($n in @($cfg)) {
    foreach ($a in @($n.IPv4Address)) {
      if ($a) { [pscustomobject]@{ IPAddress = $a.IPAddress; Alias = $n.InterfaceAlias; Description = $n.InterfaceDescription; Gateway = [bool]$n.IPv4DefaultGateway; Metric = $n.NetIPv4Interface.InterfaceMetric } }
    }
  }
  Select-ICduAddresses $c
}

# ---------- 1. Read (changes nothing) ----------
$sims = @(
  @{ Kind = 'Steam'; Dir = Join-Path $env:APPDATA 'Microsoft Flight Simulator 2024' },
  @{ Kind = 'MS Store'; Dir = Join-Path $env:LOCALAPPDATA 'Packages\Microsoft.Limitless_8wekyb3d8bbwe\LocalCache' }
) | Where-Object { Test-Path (Join-Path $_.Dir 'UserCfg.opt') }

# MSFS_CDU_INSTALL_TEST=1: automated test in a fake profile; then touches neither the sim nor a running MSFS-CDU.
$TestRun = $env:MSFS_CDU_INSTALL_TEST -eq '1'
$simRunning = if ($TestRun) { $null } else { Get-Process -Name 'FlightSimulator2024', 'FlightSimulator' -ErrorAction SilentlyContinue }
if ($simRunning) { Write-Host 'Please close Microsoft Flight Simulator first, then run this again. Nothing was changed.' -ForegroundColor Red; exit 1 }

function Norm($p) { try { [IO.Path]::GetFullPath([string]$p).TrimEnd('\') } catch { [string]$p } }
function Same($a, $b) { (Norm $a) -ieq (Norm $b) }
function Inside($p, $root) { $root -and ((Norm $p) + '\').StartsWith((Norm $root) + '\', [StringComparison]::OrdinalIgnoreCase) }

# Where iCDU is now, if it is installed: the folder with its record. Looked for where Uninstall.cmd was started, where the
# sim's autostart and the firewall rule point, in the suggested folder, and where versions before beta.3 were installed.
function Get-AutostartExe($s) {
  try { $x = New-Object System.Xml.XmlDocument; $x.Load((Join-Path $s.Dir 'exe.xml')); $n = $x.SelectSingleNode("//Launch.Addon[Name='$Name']/Path"); if ($n) { $n.InnerText.Trim() } } catch { }
}
function Find-Install {
  $exes = @($sims | ForEach-Object { Get-AutostartExe $_ })
  if (-not $TestRun -and -not $SkipFirewall) { $exes += @(try { Get-NetFirewallRule -DisplayName $FirewallRule, $Name -ErrorAction SilentlyContinue | Get-NetFirewallApplicationFilter | ForEach-Object Program } catch { }) }
  $places = @($InstallDir) + @($exes | Where-Object { $_ } | ForEach-Object { try { Split-Path -Parent $_ } catch { } }) + @($DefaultDest, (Join-Path $env:LOCALAPPDATA $Name))
  foreach ($d in $places) { if ($d -and (Test-Path (Join-Path $d 'install.json'))) { return (Norm $d) } }
}
$Installed = Find-Install
$LegacyDest = Join-Path $env:LOCALAPPDATA $Name
Set-Dest $(if ($Installed) { $Installed } elseif ($InstallDir) { Norm $InstallDir } else { $LegacyDest })

$old = $null
if (Test-Path $Manifest) { try { $old = Get-Content $Manifest -Raw | ConvertFrom-Json } catch { $old = $null } }

if (-not $sims -and -not ($Uninstall -and $old)) {
  Write-Host 'Microsoft Flight Simulator 2024 was not found (no UserCfg.opt). Nothing was changed.' -ForegroundColor Red; exit 1
}

function Get-Community($dir) {
  $line = Select-String -Path (Join-Path $dir 'UserCfg.opt') -Pattern '^\s*InstalledPackagesPath\s+"(.+)"' | Select-Object -First 1
  if (-not $line) { return $null }
  return Join-Path $line.Matches[0].Groups[1].Value 'Community'
}

foreach ($s in $sims) {
  $s.Community = if ($Community) { $Community } else { Get-Community $s.Dir }
  if (-not $Uninstall -and -not ($s.Community -and (Test-Path $s.Community))) {
    # Moved or unknown Community folder: let the user point it out (still no change).
    Write-Host "($($s.Kind)) The Community folder was not found$(if ($s.Community) { " at $($s.Community)" })."
    $p = Read-Host '  Paste the full path to your Community folder, or press Enter to skip this sim'
    $s.Community = if ($p -and (Test-Path $p.Trim('"'))) { $p.Trim('"') } else { $null }
  }
  $s.ExeXml = Join-Path $s.Dir 'exe.xml'
}

# One list for the preview and for the changes: the exe.xml files and Community packages to touch. Paths are compared in
# full and without regard to case, so two sims sharing one Community folder get one package (second review, C).
$exeTargets = @($sims | ForEach-Object { [pscustomobject]@{ Kind = $_.Kind; ExeXml = $_.ExeXml } })
$pkgTargets = @()
foreach ($s in $sims) { if ($s.Community) { $p = Norm (Join-Path $s.Community $Pkg); if (-not ($pkgTargets | Where-Object { Same $_ $p })) { $pkgTargets += $p } } }
if (-not $Uninstall) {
  # Every part of the package must be there, byte for byte as built, before anything is changed (reviews 2 and 3):
  # SHA256SUMS.txt must be readable with only valid, unique lines; every listed file must exist and match; the essential
  # files must be listed even if their line was lost; and every file that would be copied must be listed, so that an
  # old file in a reused folder cannot come along.
  $needed = @($AppItems) + @('user-template', 'SHA256SUMS.txt') + @(if ($pkgTargets.Count) { $Pkg })
  $problems = @($needed | Where-Object { -not (Test-Path (Join-Path $Here $_)) } | ForEach-Object { "missing: $_" })
  if (-not $problems.Count) {
    $listed = @{}
    $sumLines = @()
    try { $sumLines = @(Get-Content -LiteralPath (Join-Path $Here 'SHA256SUMS.txt') -ErrorAction Stop) } catch { $problems += 'SHA256SUMS.txt cannot be read' }
    foreach ($l in $sumLines) {
      if ($l -match '^\s*$') { continue }
      if ($l -notmatch '^([0-9a-fA-F]{64})\s+(\S.*)$') { $problems += "damaged line in SHA256SUMS.txt: $l"; continue }
      $hash = $Matches[1]; $rel = $Matches[2].Trim() -replace '\\', '/'
      if ($listed.ContainsKey($rel.ToLower())) { $problems += "listed twice: $rel"; continue }
      $listed[$rel.ToLower()] = $true
      $f = Join-Path $Here ($rel -replace '/', '\')
      if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { $problems += "missing: $rel" }
      elseif ((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash -ne $hash.ToUpper()) { $problems += "changed: $rel" }
    }
    foreach ($req in @('MSFS-CDU.exe', 'ffmpeg/ffmpeg.exe', 'VERSION.txt', 'install.ps1', "$Pkg/manifest.json")) {
      if (-not $listed.ContainsKey($req.ToLower())) { $problems += "not in SHA256SUMS.txt: $req" }
    }
    foreach ($item in @($AppItems) + @('user-template') + @(if ($pkgTargets.Count) { $Pkg })) {
      foreach ($f in @(Get-ChildItem -LiteralPath (Join-Path $Here $item) -Recurse -Force -File)) {
        $rel = $f.FullName.Substring($Here.TrimEnd('\').Length + 1) -replace '\\', '/'
        if (-not $listed.ContainsKey($rel.ToLower())) { $problems += "not in SHA256SUMS.txt: $rel" }
      }
    }
  }
  if ($problems.Count) { Write-Host "The installation folder is incomplete or damaged ($(($problems | Select-Object -First 5) -join ', ')$(if ($problems.Count -gt 5) { ', ...' })). Extract the whole ZIP again. Nothing was changed." -ForegroundColor Red; exit 1 }
}

# ---------- 2. Ask, inform and let the user choose ----------
# BEGIN Get-ICduFolderProblem
# Why a folder cannot be used for iCDU ('' = it can). other = $true: it has other files, so a folder of its own in it is suggested.
function Get-ICduFolderProblem([string]$p) {
  if ($p -notmatch '^[A-Za-z]:\\') { return @{ why = 'Write the whole path, starting with a drive letter, for example D:\Addons\iCDU.' } }
  if ($p.Substring(2) -match '[\[\]%<>"|?*:]') { return @{ why = 'The path must not contain any of these characters: [ ] % < > " | ? * :' } }
  try { $full = [IO.Path]::GetFullPath($p).TrimEnd('\') } catch { return @{ why = 'That is not a valid path.' } }
  if ($full -match '^[A-Za-z]:$') { return @{ why = 'iCDU needs a folder of its own, not a whole drive.'; other = $true } }
  if (-not (Test-Path ($full.Substring(0, 2) + '\'))) { return @{ why = "There is no drive $($full.Substring(0, 2))." } }
  if ($full.Length -gt 120) { return @{ why = 'The path is too long (at most 120 characters).' } }
  if (Test-Path -PathType Leaf $full) { return @{ why = 'That is a file, not a folder.' } }
  foreach ($r in @($env:SystemRoot, $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:ProgramW6432)) { if (Inside $full $r) { return @{ why = "iCDU cannot be in $r, because changes there need an administrator." } } }
  foreach ($s in $sims) {
    if ((Inside $full $s.Dir) -or (Inside $full $s.Community) -or ($s.Community -and (Inside $full (Split-Path -Parent $s.Community)))) { return @{ why = "That folder belongs to the simulator. iCDU's small Community package is put there by itself; choose another folder for iCDU." } }
  }
  if (Inside $full $Here) { return @{ why = 'That is the folder you started the installation from. Choose another, so that it can be deleted afterwards.' } }
  if ((Test-Path $full) -and -not (Test-Path (Join-Path $full 'install.json')) -and (Get-ChildItem -Force $full | Where-Object { $_.Name -ne 'user' })) { return @{ why = 'That folder has other files in it.'; other = $true } }
  return @{ why = '' }
}
# END Get-ICduFolderProblem

$Moving = $false; $UseAutostart = $true
if (-not $Uninstall) {
  $suggest = if ($Installed) { $Installed } else { $DefaultDest }
  if ($InstallDir -or $Yes) {
    $folder = if ($InstallDir) { $InstallDir } else { $suggest }
    $problem = Get-ICduFolderProblem $folder
    if ($problem.why) { Write-Host "$folder cannot be used. $($problem.why) Nothing was changed." -ForegroundColor Red; exit 1 }
  } else {
    Write-Host 'Where should iCDU be installed?'
    if ($Installed) { Write-Host "  iCDU is already installed in $Installed" }
    $folder = $null
    for ($i = 0; $i -lt 10 -and -not $folder; $i++) {
      Write-Host "  $(if ($Installed -and (Same $suggest $Installed)) { 'Same folder' } else { 'Default' }): $suggest"
      $answer = [Environment]::ExpandEnvironmentVariables((Read-Host 'Press Enter to accept, or paste another folder').Trim().Trim('"', "'").Trim())
      $try = if ($answer) { $answer } else { $suggest }
      $problem = Get-ICduFolderProblem $try
      if (-not $problem.why) { $folder = $try; continue }
      Write-Host "  $($problem.why)" -ForegroundColor Yellow
      if ($problem.other) { $suggest = Join-Path $try 'iCDU' }
    }
    if (-not $folder) { Write-Host 'No folder was chosen. Nothing was changed.' -ForegroundColor Yellow; exit 1 }
    Write-Host ''
  }
  Set-Dest (Norm $folder)
  $Moving = [bool]$Installed -and -not (Same $Installed $Dest)
  $hadAutostart = [bool]@($sims | Where-Object { Get-AutostartExe $_ }).Count
  $autoDefault = -not $Installed -or $hadAutostart
  if ($Autostart) { $UseAutostart = $Autostart -eq 'yes' }
  elseif ($Yes) { $UseAutostart = $autoDefault }
  else {
    $answer = Read-Host "Start iCDU automatically with the simulator? $(if ($autoDefault) { '[Y/n]' } else { '[y/N]' })"
    $UseAutostart = if ($answer -match '^\s*$') { $autoDefault } else { $answer -match '^\s*[Yy]' }
    Write-Host ''
  }
}

# What an earlier installation left at places that are no longer current (a moved Community folder, a sim that is no
# longer detected), from its record. Uninstall removes them with the rest; an upgrade removes them too, so that no old
# copy of the package or autostart entry is left behind (second review, B). Both are shown in the preview.
$staleXml = @(); $stalePkgs = @()
if ($old) {
  foreach ($e in @($old.exeXml)) { if ($e.file -and (Test-Path $e.file) -and -not ($exeTargets | Where-Object { Same $_.ExeXml $e.file }) -and -not ($staleXml | Where-Object { Same $_.ExeXml $e.file })) { $staleXml += [pscustomobject]@{ Kind = 'earlier installation'; ExeXml = [string]$e.file } } }
  foreach ($c in @($old.community)) { if ($c -and (Split-Path -Leaf $c) -eq $Pkg -and (Test-Path $c) -and -not ($pkgTargets | Where-Object { Same $_ $c }) -and -not ($stalePkgs | Where-Object { Same $_ $c })) { $stalePkgs += Norm $c } }
}
if ($Uninstall) {
  $exeTargets = @(@($exeTargets | Where-Object { Test-Path $_.ExeXml }) + $staleXml)
  $pkgTargets = @(@($pkgTargets | Where-Object { Test-Path $_ }) + $stalePkgs)
}

$lines = @()
if ($Uninstall) {
  $lines += 'iCDU (MSFS-CDU) will be UNINSTALLED. This will:'
  $lines += "  - stop iCDU if it is running and delete its program files, install record and logs in $Dest (other files there are kept)"
  foreach ($t in $exeTargets) { $lines += "  - ($($t.Kind)) remove iCDU's entry from $($t.ExeXml) (a backup copy is made first; other entries are kept)" }
  foreach ($p in $pkgTargets) { $lines += "  - delete $p" }
  if (-not $SkipFirewall) { $lines += "  - remove the Windows Firewall rule named '$FirewallRule' (asks for administrator approval)" }
  $lines += "  - delete the example profile $Template"
  $lines += "Your own aircraft profiles and choices in $UserDir are kept. Delete that folder yourself if you do not want them."
  $lines += 'Your other add-ons, simulator settings and PATH are not touched.'
} else {
  $lines += 'iCDU (MSFS-CDU) shows your aircraft''s CDU on an iPad on your home network. Installing will:'
  $lines += "  - copy MSFS-CDU.exe and its own ffmpeg.exe (video for iniBuilds aircraft) to $Dest"
  if ($Moving) {
    $lines += "  - move iCDU from $Installed`: the program files and logs there are deleted"
    if (Test-Path (Join-Path $Installed 'user')) {
      $lines += if (Test-Path $UserDir) { "    (your profiles and choices already in $UserDir are used; those in $Installed\user are kept there)" } else { "    (your profiles and choices are copied to $UserDir; the originals are kept in $Installed\user)" }
    }
  }
  if (-not $UseAutostart) { $lines += "  - not start by itself: start it with Start-iCDU.cmd in that folder" }
  foreach ($s in $sims) {
    if ($UseAutostart) { $lines += "  - ($($s.Kind)) add one entry to $($s.ExeXml) so iCDU starts and stops with the sim (a backup copy is made first)" }
    elseif (Get-AutostartExe $s) { $lines += "  - ($($s.Kind)) remove iCDU's entry from $($s.ExeXml): no automatic start (a backup copy is made first)" }
    if (-not $s.Community) { $lines += "  - ($($s.Kind)) skip the Community package (no folder chosen): CDU screens will then stay empty" }
  }
  foreach ($p in $pkgTargets) { $lines += "  - copy the package $Pkg to $(Split-Path -Parent $p)" }
  foreach ($t in $staleXml) { $lines += "  - remove iCDU's entry from $($t.ExeXml) (from the earlier installation; that sim was not found now)" }
  foreach ($p in $stalePkgs) { $lines += "  - delete the earlier copy of the package at $p (the Community folder has moved)" }
  if (-not $SkipFirewall) { $lines += "  - add a Windows Firewall rule '$FirewallRule': incoming TCP port 8095, private (home) networks only (asks for administrator approval; you may say no)" }
  $lines += "  - put an example aircraft profile and a short guide in $Template (your own profiles there are never changed)"
  $lines += ''
  $lines += 'Please note:'
  $lines += '  - The Community package replaces two shared simulator files (dataStorage.js and Highlight.js) with iCDU''s own'
  $lines += '    implementations of the same interface. They load for every aircraft, so they can affect other aircraft and'
  $lines += '    add-ons. See GLOBAL-OVERRIDES.md.'
  $lines += '  - iCDU has no telemetry and contacts no internet service. It serves pages only on your local network.'
  $lines += '  - Nothing is added to PATH, and no other files or settings are changed.'
  $lines += '  - To undo everything: run Uninstall.cmd in iCDU''s folder. INSTALLED-FILES.txt there lists everything iCDU has put on this PC.'
  if ($old) { $lines += ''; $lines += "An earlier installation ($($old.version)) was found. It is upgraded; your profiles and choices are kept." }
}
$lines | ForEach-Object { Write-Host $_ }
Write-Host ''
if (-not $Yes) {
  $answer = Read-Host "Type Y and press Enter to $(if ($Uninstall) { 'uninstall' } else { 'install' }). Anything else cancels"
  if ($answer -notmatch '^\s*[Yy]\s*$') { Write-Host 'Cancelled. Nothing was changed.' -ForegroundColor Yellow; exit 1 }
}

# ---------- 3. Change ----------
$record = [ordered]@{ version = ''; installedAt = (Get-Date).ToString('s'); dest = $Dest; autostart = $UseAutostart; exeXml = @(); community = @(); firewall = $false; userTemplate = '' }
$failed = $false

$running = if ($TestRun) { $null } else { Get-Process -Name $Name -ErrorAction SilentlyContinue }
if ($running) { $running | Stop-Process -Force; Start-Sleep -Seconds 2; Ok 'stopped the running iCDU' }

# exe.xml is changed in a temporary copy, which is checked before it replaces the file (GH3 review).
function Update-ExeXml($s, [bool]$add) {
  $file = $s.ExeXml
  $createdNow = -not (Test-Path $file)
  if ($createdNow -and -not $add) { return $null }
  $backup = $null
  if (-not $createdNow) { $backup = "$file.bak-$(Get-Date -Format yyyyMMdd-HHmmss)"; Copy-Item $file $backup }
  $xml = New-Object System.Xml.XmlDocument
  $xml.PreserveWhitespace = $true
  if ($createdNow) { $xml.LoadXml('<?xml version="1.0" encoding="Windows-1252"?><SimBase.Document Type="Launch" version="1,0"><Descr>Launch</Descr><Filename>EXE.xml</Filename><Disabled>False</Disabled><Launch.ManualLoad>False</Launch.ManualLoad></SimBase.Document>') }
  else { $xml.Load($file) }
  foreach ($n in @($xml.SelectNodes("//Launch.Addon[Name='$Name']"))) { [void]$n.ParentNode.RemoveChild($n) }
  if ($add) {
    $a = $xml.CreateElement('Launch.Addon')
    foreach ($kv in @(@('Disabled', 'False'), @('ManualLoad', 'False'), @('Name', $Name), @('Path', $Exe), @('CommandLine', '--exit-with-sim'), @('NewConsole', 'False'))) {
      $e = $xml.CreateElement($kv[0]); $e.InnerText = $kv[1]; [void]$a.AppendChild($e)
    }
    [void]$xml.DocumentElement.AppendChild($a)
  }
  $tmp = "$file.new-install"
  $xml.Save($tmp)
  # Check the copy: it loads, has exactly one entry of ours (install) or none (uninstall), and keeps every other entry.
  try {
    $check = New-Object System.Xml.XmlDocument; $check.Load($tmp)
    $count = @($check.SelectNodes("//Launch.Addon[Name='$Name']")).Count
    $others = @($check.SelectNodes("//Launch.Addon[not(Name='$Name')]")).Count
    $othersBefore = @($xml.SelectNodes("//Launch.Addon[not(Name='$Name')]")).Count
    if ($count -ne [int]$add -or $others -ne $othersBefore) { throw "exe.xml check failed ($count MSFS-CDU entries, $others others)" }
  } catch { Remove-Item -Force $tmp -ErrorAction SilentlyContinue; throw }
  Move-Item -Force $tmp $file
  # Whether iCDU created the file is kept from the first installation, so that uninstall can remove it if it is then empty.
  $createdByUs = $createdNow -or [bool]@($old.exeXml | Where-Object { $_.file -eq $file -and $_.created }).Count
  if (-not $add -and $createdByUs -and -not $check.SelectNodes('//Launch.Addon').Count) { Remove-Item $file }
  return [ordered]@{ file = $file; created = $createdByUs; createdNow = $createdNow; backup = $backup }
}

# Install as one transaction: every part is first copied next to its place (<name>.new-install), then swapped in, keeping
# the old one as <name>.previous-install. Each swap registers how to undo it; the old copies are removed only when every
# step has succeeded.
$script:undo = New-Object System.Collections.ArrayList
$script:cleanup = New-Object System.Collections.ArrayList
$script:staged = New-Object System.Collections.ArrayList
function Stage-Item($src, $dst) {
  $new = "$dst.new-install"
  Remove-Item -Recurse -Force $new, "$dst.previous-install" -ErrorAction SilentlyContinue
  [void]$script:staged.Add($new)
  Copy-Item -Recurse $src $new
}
function Swap-Item($dst) {
  $new = "$dst.new-install"; $prev = "$dst.previous-install"; $leaf = Split-Path -Leaf $dst
  $had = Test-Path $dst
  if ($had) { Rename-Item $dst (Split-Path -Leaf $prev) }
  try { Rename-Item $new $leaf } catch { if ($had) { Rename-Item $prev $leaf }; throw }
  [void]$script:undo.Add({ if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }; if ($had) { Rename-Item $prev $leaf } }.GetNewClosure())
  if ($had) { [void]$script:cleanup.Add({ Remove-Item -Recurse -Force $prev }.GetNewClosure()) }
}

if ($Uninstall) {
  foreach ($t in $exeTargets) {
    try { $r = Update-ExeXml $t $false; Ok "($($t.Kind)) removed iCDU's entry from $($t.ExeXml)$(if ($r.backup) { " (backup: $(Split-Path -Leaf $r.backup))" })" }
    catch { Warn "($($t.Kind)) exe.xml: $($_.Exception.Message)"; $failed = $true }
  }
  foreach ($p in $pkgTargets) {
    try { Remove-Item -Recurse -Force $p; Ok "deleted $p" } catch { Warn "could not delete $p ($($_.Exception.Message))"; $failed = $true }
  }
  if (Test-Path $Template) {
    try { Remove-Item -Recurse -Force $Template; Ok "deleted $Template (your own profiles in $UserDir are kept)" } catch { Warn "could not delete $Template ($($_.Exception.Message))"; $failed = $true }
  }
  if (Test-Path $Dest) {
    try {
      # Only empty folders left in user\ (no own profiles): remove it too.
      if ((Test-Path $UserDir) -and -not (Get-ChildItem -Recurse -Force -File $UserDir)) { Remove-Item -Recurse -Force $UserDir }
      # Only iCDU's own items (and leftovers of an interrupted install); the record last, and only if everything else went.
      $items = @($OwnItems | Where-Object { $_ -ne 'install.json' }) + @(Get-ChildItem -Force $Dest | Where-Object { $_.Name -match '\.(new|previous)-install$' } | ForEach-Object Name)
      foreach ($item in $items) { $p = Join-Path $Dest $item; if (Test-Path $p) { Remove-Item -Recurse -Force $p } }
      if (-not $failed -and (Test-Path $Manifest)) { Remove-Item -Force $Manifest }
      $left = @(Get-ChildItem -Force $Dest | Where-Object { $_.Name -ne 'user' } | ForEach-Object Name)
      if (-not (Get-ChildItem -Force $Dest)) { Remove-Item -Force $Dest }
      Ok "deleted iCDU's files in $Dest$(if (Test-Path $UserDir) { " (kept your profiles in $UserDir)" })$(if ($left.Count) { " (left other files: $($left -join ', '))" })"
    } catch { Warn "could not delete everything in $Dest ($($_.Exception.Message)); the install record was kept"; $failed = $true }
  }
} else {
  $step = 'preparing the new version'
  $destExisted = Test-Path $Dest
  try {
    if ($Moving -and (Test-Path (Join-Path $Installed 'user')) -and -not (Test-Path $UserDir)) {
      $step = 'your profiles and choices'
      New-Item -ItemType Directory -Force $Dest | Out-Null
      [void]$script:undo.Add({ if (Test-Path $UserDir) { Remove-Item -Recurse -Force $UserDir } }.GetNewClosure())
      Copy-Item -Recurse (Join-Path $Installed 'user') $UserDir
      Ok "your profiles and choices copied to $UserDir"
      $step = 'preparing the new version'
    }
    New-Item -ItemType Directory -Force $Dest, (Split-Path -Parent $Template) | Out-Null
    # 1. Prepare: copy every part next to its place. Nothing in use has changed yet.
    foreach ($item in $AppItems) { Stage-Item (Join-Path $Here $item) (Join-Path $Dest $item) }
    Stage-Item (Join-Path $Here 'user-template') $Template
    foreach ($p in $pkgTargets) { Stage-Item (Join-Path $Here $Pkg) $p }
    # 2. Swap in, step by step.
    $step = 'program files'
    foreach ($item in $AppItems) { Swap-Item (Join-Path $Dest $item) }
    $record.version = (Get-Content (Join-Path $Dest 'VERSION.txt') -TotalCount 1).Trim()
    Ok "program files in $Dest ($($record.version))"
    $step = 'example profile'
    Swap-Item $Template; $record.userTemplate = $Template; Ok "example profile in $Template"
    foreach ($s in $sims) {
      $step = "($($s.Kind)) exe.xml"
      if (-not $UseAutostart -and -not (Get-AutostartExe $s)) { continue }
      $x = Update-ExeXml $s $UseAutostart
      [void]$script:undo.Add({ if ($x.createdNow) { Remove-Item -Force $x.file } else { Copy-Item -Force $x.backup $x.file } }.GetNewClosure())
      if (-not $UseAutostart) { Ok "($($s.Kind)) removed the autostart entry from exe.xml"; continue }
      $record.exeXml += [ordered]@{ file = $x.file; created = $x.created; backup = $x.backup }
      Ok "($($s.Kind)) autostart entry in exe.xml"
    }
    foreach ($p in $pkgTargets) {
      $step = "Community package in $(Split-Path -Parent $p)"
      Swap-Item $p; $record.community += $p; Ok "Community package in $(Split-Path -Parent $p)"
    }
    # What the earlier installation left at places that are no longer current.
    foreach ($t in $staleXml) {
      $step = "earlier exe.xml $($t.ExeXml)"
      $x = Update-ExeXml $t $false
      if ($x) { [void]$script:undo.Add({ Copy-Item -Force $x.backup $x.file }.GetNewClosure()) }
      Ok "removed the earlier autostart entry from $($t.ExeXml)"
    }
    foreach ($p in $stalePkgs) {
      $step = "earlier package $p"
      $prev = "$p.previous-install"; $leaf = Split-Path -Leaf $p
      Remove-Item -Recurse -Force $prev -ErrorAction SilentlyContinue
      Rename-Item $p (Split-Path -Leaf $prev)
      [void]$script:undo.Add({ Rename-Item $prev $leaf }.GetNewClosure())
      [void]$script:cleanup.Add({ Remove-Item -Recurse -Force $prev }.GetNewClosure())
      Ok "deleted the earlier copy of the package at $p"
    }
    # The record is part of the same transaction (second review, A): written next to the old one, checked, swapped in.
    # The old record and every old copy are removed only after this has succeeded.
    $step = 'install record'
    $newRec = "$Manifest.new-install"; [void]$script:staged.Add($newRec)
    $record | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $newRec
    $null = Get-Content $newRec -Raw | ConvertFrom-Json
    Swap-Item $Manifest
    Ok "install record $Manifest"
    if ($Moving) {
      # The old folder: only iCDU's own items; the user's profiles there, and anything unknown, are left alone.
      [void]$script:cleanup.Add({
        foreach ($item in $OwnItems) { $p = Join-Path $Installed $item; if (Test-Path $p) { Remove-Item -Recurse -Force $p } }
        $u = Join-Path $Installed 'user'; $e = Join-Path $u 'profiles\.template'
        if (Test-Path $e) { Remove-Item -Recurse -Force $e }
        if ((Test-Path $u) -and -not (Get-ChildItem -Recurse -Force -File $u)) { Remove-Item -Recurse -Force $u }
        if (-not (Get-ChildItem -Force $Installed)) { Remove-Item -Force $Installed }
        Ok "removed the program files in $Installed"
      })
    }
  } catch {
    Warn "$($step): $($_.Exception.Message)"
    $failed = $true
    # Undo every step already made, newest first, and remove the prepared copies.
    $undoFailed = @()
    for ($i = $script:undo.Count - 1; $i -ge 0; $i--) { try { & $script:undo[$i] } catch { $undoFailed += $_.Exception.Message } }
    foreach ($n in $script:staged) { Remove-Item -Recurse -Force $n -ErrorAction SilentlyContinue }
    if (-not $destExisted -and (Test-Path $Dest) -and -not (Get-ChildItem -Recurse -Force -File $Dest)) { Remove-Item -Recurse -Force $Dest -ErrorAction SilentlyContinue }
    if ($undoFailed.Count) { Warn "could not undo everything ($($undoFailed -join '; ')). Run Install.cmd again to repair." }
    else { Warn 'all changes were undone: the previous installation (if any) and its install record are unchanged' }
  }
  if (-not $failed) { foreach ($c in $script:cleanup) { try { & $c } catch { Warn "could not remove an old copy ($($_.Exception.Message))" } } }
}

# The firewall needs administrator rights: its own UAC prompt. A declined UAC gives a clear status and a way to fix it.
if (-not $SkipFirewall -and -not ($failed -and -not $Uninstall)) {
  $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  $target = if ($Uninstall) { '' } else { $Exe }
  try {
    if ($isAdmin) { Set-Firewall $target; $code = 0 }
    else {
      $fwArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$($MyInvocation.MyCommand.Path)`"", '-FirewallOnly')
      if ($target) { $fwArgs += @('-ExePath', "`"$target`"") }
      $code = (Start-Process powershell -Verb RunAs -Wait -PassThru -ArgumentList $fwArgs).ExitCode
    }
    if ($code -ne 0) { throw "exit code $code" }
    $record.firewall = -not $Uninstall
    Ok $(if ($Uninstall) { 'removed the firewall rule' } else { 'firewall rule (TCP 8095, private networks)' })
    # The firewall is optional and comes after the transaction; its flag is added to the record afterwards. If that fails,
    # the record is still valid (uninstall removes a rule named iCDU in any case).
    if (-not $Uninstall) {
      try { $t = "$Manifest.new-install"; $record | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $t; Move-Item -Force $t $Manifest }
      catch { Warn "could not note the firewall rule in $Manifest ($($_.Exception.Message)); uninstall removes it anyway" }
    }
  } catch {
    if ($Uninstall) { Warn "the firewall rule '$FirewallRule' was not removed (no administrator approval). Remove it in Windows Defender Firewall, or run Uninstall.cmd again." }
    else { Warn "the firewall rule was not added (no administrator approval). Windows asks the first time iCDU starts instead, or run Install.cmd again." }
  }
}

# What iCDU has put on this PC, in words, for the user. Not used by the uninstaller (it reads install.json).
if (-not $Uninstall -and -not $failed) {
  $info = @("$($record.version), installed $(Get-Date -Format 'yyyy-MM-dd HH:mm')", '', 'IN THIS FOLDER', "  $Dest", '  The program, its logs (logs\) and your own profiles and choices (user\).', '', 'OUTSIDE THIS FOLDER (the simulator and Windows decide where these must be)')
  $info += '  Community package, which sends the CDU screen from the sim:'
  $info += @(if ($record.community.Count) { $record.community | ForEach-Object { "    $_" } } else { '    none' })
  $info += '  Automatic start, one entry named MSFS-CDU in:'
  $info += @(if ($record.exeXml.Count) { $record.exeXml | ForEach-Object { "    $($_.file)$(if ($_.backup) { "`r`n    (copy from before the change: $($_.backup))" })" } } else { '    none (start iCDU with Start-iCDU.cmd)' })
  $info += '  Windows Firewall rule:'
  $info += $(if ($record.firewall) { "    $FirewallRule, incoming TCP port 8095, private networks only" } else { '    none added by this installation' })
  $info += @('', 'TO REMOVE ALL OF IT', '  Run Uninstall.cmd in this folder. Your own profiles and choices (user\) are kept.')
  try { $info | Set-Content -Encoding UTF8 (Join-Path $Dest 'INSTALLED-FILES.txt') } catch { Warn "could not write INSTALLED-FILES.txt ($($_.Exception.Message))" }
}

Write-Host ''
if ($failed) {
  Write-Host "Finished with problems: see the [not done] lines above. Run $(if ($Uninstall) { 'Uninstall.cmd' } else { 'Install.cmd' }) again to repair." -ForegroundColor Yellow
  exit 2
}
if ($Uninstall) { Write-Host 'iCDU is uninstalled.' -ForegroundColor Green }
else {
  Write-Host "Done! iCDU is in $Dest" -ForegroundColor Green
  if ($UseAutostart) { Write-Host 'It starts automatically with the sim.' } else { Write-Host 'Start it with Start-iCDU.cmd in that folder. It stops when the sim closes, or after 10 minutes without the sim.' }
  $addrs = @(try { Get-ICduAddresses } catch { @() })
  $main = $addrs | Where-Object { -not $_.Vpn } | Select-Object -First 1
  if ($main) { Write-Host "Start the sim, then open this on your iPad: http://$($main.IPAddress):8095/  ($($main.Alias))" }
  else { Write-Host "Start the sim, then open http://<this PC's IP address>:8095/ on your iPad (see ipconfig: the IPv4 address of the network the iPad is on)." }
  $others = @($addrs | Where-Object { $_ -ne $main })
  if ($others) {
    Write-Host 'This PC has more than one network. Use the address of the network your iPad is on (the same router). Others:'
    foreach ($a in $others) { Write-Host "  http://$($a.IPAddress):8095/  ($($a.Alias)$(if ($a.Vpn) { ': VPN or virtual adapter, usually not reachable from the iPad' }))" }
  }
}
exit 0
