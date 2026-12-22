# SPDX-License-Identifier: GPL-3.0-or-later
# Test of installer/install.ps1 in a fake profile (IC-06). Touches neither the real profile, the sim nor the firewall.
#   powershell -NoProfile -ExecutionPolicy Bypass -File test\installer-sandbox.ps1 <unpacked package> <empty work folder>
param([Parameter(Mandatory)][string]$Package, [Parameter(Mandatory)][string]$Work)
$ErrorActionPreference = 'Stop'
$fails = 0
function Check($ok, $what) { if ($ok) { Write-Host "PASS $what" } else { Write-Host "FAIL $what" -ForegroundColor Red; $script:fails++ } }
New-Item -ItemType Directory -Force $Work | Out-Null
$Work = (Resolve-Path $Work).Path
$app = Join-Path $Work 'Roaming'; $local = Join-Path $Work 'Local'; $pk = Join-Path $Work 'Packages'
$sim = Join-Path $app 'Microsoft Flight Simulator 2024'
New-Item -ItemType Directory -Force $sim, (Join-Path $pk 'Community\other-addon'), $local | Out-Null
Set-Content (Join-Path $sim 'UserCfg.opt') "InstalledPackagesPath `"$pk`""
$exeXml = Join-Path $sim 'exe.xml'
Set-Content $exeXml '<?xml version="1.0" encoding="Windows-1252"?><SimBase.Document Type="Launch" version="1,0"><Descr>Launch</Descr><Filename>EXE.xml</Filename><Launch.Addon><Name>Other</Name><Path>C:\x.exe</Path></Launch.Addon></SimBase.Document>'
$pathBefore = [Environment]::GetEnvironmentVariable('Path', 'User')
$realProfile = $env:USERPROFILE
$env:APPDATA = $app; $env:LOCALAPPDATA = $local; $env:USERPROFILE = $Work; $env:MSFS_CDU_INSTALL_TEST = '1'
$ps = Join-Path $Package 'install.ps1'
function Run([string[]]$a, [string]$stdin = '') {
  $out = $stdin | & powershell -NoProfile -ExecutionPolicy Bypass -File $ps -SkipFirewall -InstallDir $dest -Autostart yes @a 2>&1 | Out-String
  return @{ code = $LASTEXITCODE; out = $out }
}
function Entries() { @(([xml](Get-Content $exeXml -Raw)).SelectNodes("//Launch.Addon[Name='MSFS-CDU']")).Count }
$dest = Join-Path $local 'MSFS-CDU'; $pkg = Join-Path $pk 'Community\z-msfsdeck-cdu'
$before = Get-Content $exeXml -Raw

# An incomplete package (a file missing): stops before the question, nothing changed (GH3 review).
$partial = Join-Path $Work 'partial-package'
Copy-Item -Recurse $Package $partial; Remove-Item (Join-Path $partial 'README.txt')
$r = @{ out = ('Y' | & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $partial 'install.ps1') -SkipFirewall -InstallDir $dest -Autostart yes 2>&1 | Out-String) }; $r.code = $LASTEXITCODE
Check ($r.code -eq 1 -and $r.out -match 'missing: README.txt' -and -not (Test-Path $dest) -and -not (Test-Path $pkg) -and (Get-Content $exeXml -Raw) -eq $before) 'incomplete package: nothing changed'
Remove-Item -Recurse -Force $partial

# Abort: nothing changed.
$r = Run @() 'n'
Check ($r.code -eq 1 -and -not (Test-Path $dest) -and -not (Test-Path $pkg) -and (Get-Content $exeXml -Raw) -eq $before -and -not (Get-ChildItem $sim -Filter 'exe.xml.bak-*')) 'cancel leaves everything unchanged'
Check ($r.out -match 'GLOBAL-OVERRIDES.md' -and $r.out -match 'exe.xml' -and $r.out -match 'Uninstall.cmd') 'info text names overrides, exe.xml and how to undo'

# Fresh install.
$r = Run @() 'Y'
Check ($r.code -eq 0) "install exit 0`n$($r.out)"
Check ((Entries) -eq 1) 'exactly one autostart entry'
Check (([xml](Get-Content $exeXml -Raw)).SelectSingleNode("//Launch.Addon[Name='MSFS-CDU']/Path").InnerText -eq (Join-Path $dest 'MSFS-CDU.exe')) 'autostart points at the installed exe'
Check (@(([xml](Get-Content $exeXml -Raw)).SelectNodes("//Launch.Addon[Name='Other']")).Count -eq 1) 'other exe.xml entry kept'
Check ((Test-Path (Join-Path $dest 'ffmpeg\ffmpeg.exe')) -and (Test-Path (Join-Path $pkg 'manifest.json'))) 'exe, ffmpeg and Community package in place'
Check (Test-Path (Join-Path $dest 'install.json')) 'install record written'

# Reinstall + upgrade keep user files.
New-Item -ItemType Directory -Force (Join-Path $dest 'logs') | Out-Null; Set-Content (Join-Path $dest 'logs\keep.log') 'x'; Set-Content (Join-Path $dest 'settings.json') '{}'
$r = Run @() 'y'
Check ($r.code -eq 0 -and (Entries) -eq 1) 'reinstall: still exactly one entry'
Check ((Test-Path (Join-Path $dest 'logs\keep.log')) -and (Test-Path (Join-Path $dest 'settings.json'))) 'reinstall keeps logs and settings'
Check (-not (Get-ChildItem $dest -Filter '*-install')) 'no leftover .new/.previous folders'
Check (Test-Path (Join-Path $dest 'user\profiles\.template\profile.json')) 'example profile in user\profiles\.template'
# An own profile in user\ survives upgrade and uninstall.
New-Item -ItemType Directory -Force (Join-Path $dest 'user\profiles\mine') | Out-Null; Set-Content (Join-Path $dest 'user\profiles\mine\profile.json') '{}'
$r = Run @() 'Y'
Check ((Test-Path (Join-Path $dest 'user\profiles\mine\profile.json')) -and (Test-Path (Join-Path $dest 'user\profiles\.template\profile.json'))) 'upgrade keeps own profiles and refreshes the example'

# Injected error in the file swap: ffmpeg.exe locked -> the old version stays and works, and so does its record.
# VERSION.txt and install.json are marked so that a partly swapped installation would show.
$marker = 'MSFS-CDU previous-version-marker'
Set-Content (Join-Path $dest 'VERSION.txt') $marker
$recordBefore = Get-Content (Join-Path $dest 'install.json') -Raw
$exeXmlBefore = Get-Content $exeXml -Raw
$hashBefore = (Get-FileHash (Join-Path $dest 'ffmpeg\ffmpeg.exe')).Hash
$lock = [IO.File]::Open((Join-Path $dest 'ffmpeg\ffmpeg.exe'), 'Open', 'Read', 'None')
try { $r = Run @() 'Y' } finally { $lock.Close() }
Check ($r.code -eq 2 -and $r.out -match '\[not done\]' -and $r.out -match 'all changes were undone') 'injected failure is reported, not shown as done'
Check ((Test-Path (Join-Path $dest 'ffmpeg\ffmpeg.exe')) -and (Get-FileHash (Join-Path $dest 'ffmpeg\ffmpeg.exe')).Hash -eq $hashBefore -and (Test-Path (Join-Path $dest 'MSFS-CDU.exe'))) 'previous version still in place after failure'
Check ((Get-Content (Join-Path $dest 'VERSION.txt') -TotalCount 1) -eq $marker) 'no mixed installation: files swapped before the failure were put back'
Check ((Get-Content (Join-Path $dest 'install.json') -Raw) -eq $recordBefore -and (Get-Content $exeXml -Raw) -eq $exeXmlBefore) 'install record and exe.xml unchanged after the failure'
Check (-not (Get-ChildItem -Force $dest, (Split-Path $pkg) -Filter '*-install')) 'no prepared copies left behind'

# A failure in the last step (Community package locked) undoes the program files and exe.xml as well.
$lockFile = Join-Path $pkg 'manifest.json'
$lock = [IO.File]::Open($lockFile, 'Open', 'Read', 'None')
try { $r = Run @() 'Y' } finally { $lock.Close() }
Check ($r.code -eq 2 -and $r.out -match 'Community package' -and $r.out -match 'all changes were undone') 'late failure is reported and undone'
Check ((Get-Content (Join-Path $dest 'VERSION.txt') -TotalCount 1) -eq $marker -and (Get-Content (Join-Path $dest 'install.json') -Raw) -eq $recordBefore -and (Get-Content $exeXml -Raw) -eq $exeXmlBefore) 'late failure: previous version, record and exe.xml back'
Check (-not (Get-ChildItem -Force $dest, (Split-Path $pkg) -Filter '*-install')) 'late failure: no prepared copies left behind'
$r = Run @() 'Y'
Check ($r.code -eq 0 -and (Get-Content (Join-Path $dest 'VERSION.txt') -TotalCount 1) -ne $marker) 'repair by running install again'

# A package from an earlier installation at another Community path, and a sim that is no longer detected (moved or
# reinstalled elsewhere): uninstall follows the record, shows both and removes them.
$oldPkg = Join-Path $Work 'OldPackages\Community\z-msfsdeck-cdu'
New-Item -ItemType Directory -Force $oldPkg | Out-Null; Set-Content (Join-Path $oldPkg 'manifest.json') '{}'
$rec = Get-Content (Join-Path $dest 'install.json') -Raw | ConvertFrom-Json
$rec.community = @($rec.community) + @($oldPkg)
$rec | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 (Join-Path $dest 'install.json')
Rename-Item (Join-Path $sim 'UserCfg.opt') 'UserCfg.opt.moved'

# Uninstall.
$r = Run @('-Uninstall') 'Y'
Check ($r.code -eq 0) "uninstall exit 0`n$($r.out)"
Check ($r.out -match [regex]::Escape($oldPkg) -and $r.out -match [regex]::Escape($exeXml)) 'preview lists the earlier package path and the exe.xml from the record'
Check (-not (Test-Path (Join-Path $dest 'MSFS-CDU.exe')) -and -not (Test-Path $pkg) -and -not (Test-Path $oldPkg) -and (Entries) -eq 0) 'own files, both packages and entry removed (sim not detected)'
Check (-not (Test-Path (Join-Path $dest 'install.json')) -and -not (Test-Path (Join-Path $dest 'logs'))) 'record and logs removed'
Check ((Test-Path (Join-Path $dest 'user\profiles\mine\profile.json')) -and -not (Test-Path (Join-Path $dest 'user\profiles\.template'))) 'uninstall keeps own profiles in user'
Check ((Test-Path (Join-Path $dest 'settings.json')) -and @(Get-ChildItem -Force $dest).Count -eq 2) 'an unknown file survives uninstall'
Rename-Item (Join-Path $sim 'UserCfg.opt.moved') 'UserCfg.opt'
Check ((Test-Path (Join-Path $pk 'Community\other-addon')) -and @(([xml](Get-Content $exeXml -Raw)).SelectNodes("//Launch.Addon[Name='Other']")).Count -eq 1) 'other add-ons untouched'
$env:USERPROFILE = $realProfile   # PATH may refer to it
Check ([Environment]::GetEnvironmentVariable('Path', 'User') -eq $pathBefore) 'PATH untouched'
Write-Host "$fails failure(s)"; exit $fails
