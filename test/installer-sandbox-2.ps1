# SPDX-License-Identifier: GPL-3.0-or-later
# More installer cases from the second review (A-D), each in its own fake profile. Touches neither the real profile,
# the sim nor the firewall. Nothing in an install record is edited by hand.
#   powershell -NoProfile -ExecutionPolicy Bypass -File test\installer-sandbox-2.ps1 <unpacked package> <empty work folder>
param([Parameter(Mandatory)][string]$Package, [Parameter(Mandatory)][string]$Work)
$ErrorActionPreference = 'Stop'
$fails = 0
function Check($ok, $what) { if ($ok) { Write-Host "PASS $what" } else { Write-Host "FAIL $what" -ForegroundColor Red; $script:fails++ } }
New-Item -ItemType Directory -Force $Work | Out-Null
$Work = (Resolve-Path $Work).Path
$Package = (Resolve-Path $Package).Path
$env:MSFS_CDU_INSTALL_TEST = '1'
$Other = '<?xml version="1.0" encoding="Windows-1252"?><SimBase.Document Type="Launch" version="1,0"><Descr>Launch</Descr><Filename>EXE.xml</Filename><Launch.Addon><Name>Other</Name><Path>C:\x.exe</Path></Launch.Addon></SimBase.Document>'

# A fresh fake profile: Steam sim (and optionally MS Store) with their own UserCfg.opt and exe.xml.
function New-Profile($name, [switch]$Store) {
  $root = Join-Path $Work $name
  $p = [ordered]@{ Root = $root; App = Join-Path $root 'Roaming'; Local = Join-Path $root 'Local' }
  $p.Steam = Join-Path $p.App 'Microsoft Flight Simulator 2024'
  $p.Store = Join-Path $p.Local 'Packages\Microsoft.Limitless_8wekyb3d8bbwe\LocalCache'
  $p.Dest = Join-Path $p.Local 'MSFS-CDU'
  New-Item -ItemType Directory -Force $p.Steam, $p.Local | Out-Null
  Set-Content (Join-Path $p.Steam 'exe.xml') $Other
  if ($Store) { New-Item -ItemType Directory -Force $p.Store | Out-Null; Set-Content (Join-Path $p.Store 'exe.xml') $Other }
  return $p
}
function Set-Packages($dir, $installed) {
  New-Item -ItemType Directory -Force (Join-Path $installed 'Community') | Out-Null
  Set-Content (Join-Path $dir 'UserCfg.opt') "InstalledPackagesPath `"$installed`""
}
function Run($p, [string[]]$a = @(), [string]$pkg = $Package) {
  $ErrorActionPreference = 'Continue'   # an uncaught installer error arrives as stderr: record it, do not stop here
  $env:APPDATA = $p.App; $env:LOCALAPPDATA = $p.Local; $env:USERPROFILE = $p.Root
  $out = 'Y' | & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $pkg 'install.ps1') -SkipFirewall -InstallDir $p.Dest -Autostart yes @a 2>&1 | Out-String
  return @{ code = $LASTEXITCODE; out = $out }
}
function Entries($xml) { if (-not (Test-Path $xml)) { return 0 }; @(([xml](Get-Content $xml -Raw)).SelectNodes("//Launch.Addon[Name='MSFS-CDU']")).Count }
# Byte-for-byte fingerprint of a file or folder (path + SHA-256 of every file).
function Print($path) {
  if (-not (Test-Path $path)) { return '<missing>' }
  (Get-ChildItem -Recurse -Force -File $path | Sort-Object FullName | ForEach-Object { "$($_.FullName.Substring($path.Length))=$((Get-FileHash $_.FullName).Hash)" }) -join ';'
}

# ---------- A1: upgrade where the old record can be read but not replaced ----------
$p = New-Profile 'A1'; Set-Packages $p.Steam (Join-Path $p.Root 'Packages')
$pkgDir = Join-Path $p.Root 'Packages\Community\z-msfsdeck-cdu'
$r = Run $p; Check ($r.code -eq 0) "A1 setup install`n$($r.out)"
Set-Content (Join-Path $p.Dest 'VERSION.txt') 'MSFS-CDU previous-version-marker'
$snap = @{ exe = Print (Join-Path $p.Dest 'MSFS-CDU.exe'); ver = Print (Join-Path $p.Dest 'VERSION.txt'); prof = Print (Join-Path $p.Dest 'profiles'); pkg = Print $pkgDir; xml = Print (Join-Path $p.Steam 'exe.xml'); rec = Print (Join-Path $p.Dest 'install.json') }
$lock = [IO.File]::Open((Join-Path $p.Dest 'install.json'), 'Open', 'Read', 'Read')
try { $r = Run $p } finally { $lock.Close() }
Check ($r.code -eq 2 -and $r.out -match 'install record') "A1 a record that cannot be replaced fails the install`n$($r.out)"
$after = @{ exe = Print (Join-Path $p.Dest 'MSFS-CDU.exe'); ver = Print (Join-Path $p.Dest 'VERSION.txt'); prof = Print (Join-Path $p.Dest 'profiles'); pkg = Print $pkgDir; xml = Print (Join-Path $p.Steam 'exe.xml'); rec = Print (Join-Path $p.Dest 'install.json') }
foreach ($k in 'exe', 'ver', 'prof', 'pkg', 'xml', 'rec') { Check ($snap[$k] -eq $after[$k]) "A1 unchanged byte for byte: $k" }
Check (-not (Get-ChildItem -Recurse -Force $p.Root -Filter '*-install')) 'A1 no prepared or previous copies left'

# ---------- A2: first install where the record cannot be written ----------
$p = New-Profile 'A2'; Set-Packages $p.Steam (Join-Path $p.Root 'Packages')
# A folder named install.json holding a locked file: the record cannot be put in place.
New-Item -ItemType Directory -Force (Join-Path $p.Dest 'install.json') | Out-Null; Set-Content (Join-Path $p.Dest 'install.json\x') 'x'
$xmlBefore = Print (Join-Path $p.Steam 'exe.xml')
$lock = [IO.File]::Open((Join-Path $p.Dest 'install.json\x'), 'Open', 'Read', 'None')
try { $r = Run $p } finally { $lock.Close() }
Check ($r.code -ne 0) "A2 the failure is reported`n$($r.out)"
Check (-not (Test-Path (Join-Path $p.Dest 'MSFS-CDU.exe')) -and -not (Test-Path (Join-Path $p.Root 'Packages\Community\z-msfsdeck-cdu')) -and (Print (Join-Path $p.Steam 'exe.xml')) -eq $xmlBefore) 'A2 nothing installed: no exe, no package, exe.xml unchanged'

# ---------- B1: the Community folder moves between two installations ----------
$p = New-Profile 'B1'; Set-Packages $p.Steam (Join-Path $p.Root 'PackagesA')
$pkgA = Join-Path $p.Root 'PackagesA\Community\z-msfsdeck-cdu'; $pkgB = Join-Path $p.Root 'PackagesB\Community\z-msfsdeck-cdu'
$r = Run $p; Check ($r.code -eq 0 -and (Test-Path $pkgA)) 'B1 installed to A'
Set-Packages $p.Steam (Join-Path $p.Root 'PackagesB')
$r = Run $p
Check ($r.code -eq 0 -and (Test-Path $pkgB)) "B1 upgrade installs to B`n$($r.out)"
Check ($r.out -match [regex]::Escape($pkgA)) 'B1 the upgrade preview names the old package in A'
Check (-not (Test-Path $pkgA)) 'B1 the old package in A is not left behind'
$r = Run $p @('-Uninstall')
Check ($r.code -eq 0 -and -not (Test-Path $pkgA) -and -not (Test-Path $pkgB) -and (Entries (Join-Path $p.Steam 'exe.xml')) -eq 0) "B1 uninstall leaves no package in A or B and no entry`n$($r.out)"

# ---------- B2: an earlier exe.xml whose sim is no longer detected ----------
$p = New-Profile 'B2' -Store; Set-Packages $p.Steam (Join-Path $p.Root 'Packages'); Set-Packages $p.Store (Join-Path $p.Root 'StorePackages')
$storePkg = Join-Path $p.Root 'StorePackages\Community\z-msfsdeck-cdu'
$r = Run $p; Check ($r.code -eq 0 -and (Entries (Join-Path $p.Store 'exe.xml')) -eq 1 -and (Test-Path $storePkg)) 'B2 installed for Steam and MS Store'
Remove-Item (Join-Path $p.Store 'UserCfg.opt')   # MS Store version uninstalled or moved: no longer detected
$r = Run $p
Check ($r.code -eq 0 -and $r.out -match [regex]::Escape((Join-Path $p.Store 'exe.xml'))) "B2 the upgrade preview names the earlier exe.xml`n$($r.out)"
$r = Run $p @('-Uninstall')
Check ($r.code -eq 0 -and (Entries (Join-Path $p.Store 'exe.xml')) -eq 0 -and (Entries (Join-Path $p.Steam 'exe.xml')) -eq 0 -and -not (Test-Path $storePkg)) "B2 after uninstall no entry and no package remains for the undetected sim`n$($r.out)"

# ---------- C: two sims sharing one Community folder ----------
$p = New-Profile 'C' -Store; $shared = Join-Path $p.Root 'Packages'; Set-Packages $p.Steam $shared; Set-Packages $p.Store $shared
$r = Run $p
Check ($r.code -eq 0) "C install exit 0`n$($r.out)"
Check ((Test-Path (Join-Path $shared 'Community\z-msfsdeck-cdu\manifest.json')) -and @(Get-ChildItem (Join-Path $shared 'Community')).Count -eq 1) 'C one package in the shared folder'
Check ((Entries (Join-Path $p.Steam 'exe.xml')) -eq 1 -and (Entries (Join-Path $p.Store 'exe.xml')) -eq 1) 'C one entry in each exe.xml'
$r = Run $p @('-Uninstall')
Check ($r.code -eq 0 -and -not (Test-Path (Join-Path $shared 'Community\z-msfsdeck-cdu')) -and (Entries (Join-Path $p.Steam 'exe.xml')) -eq 0 -and (Entries (Join-Path $p.Store 'exe.xml')) -eq 0) "C uninstall works`n$($r.out)"

# ---------- D: missing or changed files inside the package's folders ----------
foreach ($case in @(@{ n = 'D1'; what = 'ffmpeg\ffmpeg.exe missing'; act = { param($d) Remove-Item (Join-Path $d 'ffmpeg\ffmpeg.exe') } },
                    @{ n = 'D2'; what = 'a sim script missing'; act = { param($d) Remove-Item (Get-ChildItem -Recurse (Join-Path $d 'z-msfsdeck-cdu') -Filter '*.js' | Select-Object -First 1).FullName } },
                    @{ n = 'D3'; what = 'a profile changed'; act = { param($d) Add-Content (Get-ChildItem -Recurse (Join-Path $d 'profiles') -Filter 'profile.json' | Select-Object -First 1).FullName ' ' } })) {
  $p = New-Profile $case.n; Set-Packages $p.Steam (Join-Path $p.Root 'Packages')
  $r = Run $p; Check ($r.code -eq 0) "$($case.n) setup install"
  Set-Content (Join-Path $p.Dest 'VERSION.txt') 'MSFS-CDU previous-version-marker'
  $before = Print $p.Root
  $bad = Join-Path $p.Root 'bad-package'; Copy-Item -Recurse $Package $bad; & $case.act $bad
  $r = Run $p @() $bad
  Check ($r.code -eq 1 -and $r.out -match 'Nothing was changed') "$($case.n) $($case.what): stops before any change`n$($r.out)"
  Remove-Item -Recurse -Force $bad
  Check ((Print $p.Root) -eq $before) "$($case.n) the working installation is untouched"
}

# ---------- E: an incomplete or damaged file list (third review) ----------
$sums = 'SHA256SUMS.txt'
foreach ($case in @(@{ n = 'E1'; what = 'an empty SHA256SUMS.txt'; act = { param($d) Set-Content (Join-Path $d $sums) '' } },
                    @{ n = 'E2'; what = 'a damaged line in SHA256SUMS.txt'; act = { param($d) $l = Get-Content (Join-Path $d $sums); $l[3] = 'not a checksum line'; Set-Content (Join-Path $d $sums) $l } },
                    @{ n = 'E3'; what = 'the ffmpeg.exe line and ffmpeg.exe both missing'; act = { param($d) Set-Content (Join-Path $d $sums) (Get-Content (Join-Path $d $sums) | Where-Object { $_ -notmatch 'ffmpeg/ffmpeg\.exe$' }); Remove-Item (Join-Path $d 'ffmpeg\ffmpeg.exe') } },
                    @{ n = 'E4'; what = 'an old unlisted file in profiles'; act = { param($d) Set-Content (Join-Path $d 'profiles\stale-old.json') '{}' } },
                    @{ n = 'E5'; what = 'a duplicated line in SHA256SUMS.txt'; act = { param($d) $l = @(Get-Content (Join-Path $d $sums)); Set-Content (Join-Path $d $sums) ($l + $l[0]) } })) {
  $p = New-Profile $case.n; Set-Packages $p.Steam (Join-Path $p.Root 'Packages')
  $r = Run $p; Check ($r.code -eq 0) "$($case.n) setup install with the complete package"
  Set-Content (Join-Path $p.Dest 'VERSION.txt') 'MSFS-CDU previous-version-marker'
  $before = Print $p.Root
  $bad = Join-Path $p.Root 'bad-package'; Copy-Item -Recurse $Package $bad; & $case.act $bad
  $r = Run $p @() $bad
  Check ($r.code -eq 1 -and $r.out -match 'Nothing was changed' -and $r.out -notmatch 'Type Y') "$($case.n) $($case.what): stops before the question`n$($r.out)"
  Remove-Item -Recurse -Force $bad
  Check ((Print $p.Root) -eq $before) "$($case.n) the working installation is untouched"
}

Write-Host "$fails failure(s)"; exit $fails
