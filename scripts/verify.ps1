# verify.ps1 — regression suite for brand rename + Eng/বাং toggle (static site)
# Run: powershell -ExecutionPolicy Bypass -File scripts/verify.ps1
# Exit 0 = all checks pass; exit 1 = failures (prints each).
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$fail = @()
function Check($name, $ok, $detail) {
  if ($ok) { Write-Host "PASS  $name" }
  else { Write-Host "FAIL  $name -- $detail"; $script:fail += $name }
}

$htmlFiles = Get-ChildItem "$root\*.html"
$allWeb = @($htmlFiles) + @(Get-ChildItem "$root\assets\css\*.css") + @(Get-ChildItem "$root\assets\js\*.js")

# 1. Old brand gone everywhere (hyphenated + unhyphenated, case-insensitive)
$oldHits = @()
foreach ($f in $allWeb) {
  $m = Select-String -Path $f.FullName -Pattern 'al-?noor' -AllMatches
  foreach ($hit in $m) { $oldHits += "$($f.Name):$($hit.LineNumber)" }
}
Check "no old brand (al-noor/alnoor) in html/css/js" ($oldHits.Count -eq 0) ("found " + $oldHits.Count + " hits: " + (($oldHits | Select-Object -First 8) -join ", "))

# 2. New brand present in every page
$missingBrand = @()
foreach ($f in $htmlFiles) { if (-not (Select-String -Path $f.FullName -Pattern 'Khagatua Kendriyo Jame Masjid' -Quiet)) { $missingBrand += $f.Name } }
Check "Khagatua Kendriyo Jame Masjid in all 8 pages" ($missingBrand.Count -eq 0) ("missing: " + ($missingBrand -join ", "))

# 3. Bangla font wired: link on every page + font stacks in css
$noFontLink = @()
foreach ($f in $htmlFiles) { if (-not (Select-String -Path $f.FullName -Pattern 'Noto\+Sans\+Bengali' -Quiet)) { $noFontLink += $f.Name } }
Check "Noto Sans Bengali in every page's font link" ($noFontLink.Count -eq 0) ("missing: " + ($noFontLink -join ", "))
$css = Get-Content "$root\assets\css\style.css" -Raw
Check "font stacks include 'Noto Sans Bengali'" ($css -match "'Noto Sans Bengali'") "not in --title-font/--body-font stacks"

# 4. data-bn coverage: every page tagged, decent total
$untagged = @(); $total = 0
foreach ($f in $htmlFiles) {
  $c = (Select-String -Path $f.FullName -Pattern 'data-bn=' -AllMatches).Matches.Count
  $total += $c
  if ($c -lt 10) { $untagged += "$($f.Name)=$c" }
}
Check "each page has >=10 data-bn strings" ($untagged.Count -eq 0) ("low: " + ($untagged -join ", "))
Check "total data-bn >= 150" ($total -ge 150) "got $total"

# 5. Placeholders + titles tagged
Check "some data-bn-ph placeholders exist" ((Select-String -Path "$root\*.html" -Pattern 'data-bn-ph=' -AllMatches | Measure-Object).Count -ge 2) "expected on contact + donate forms"
Check "every <title> has data-bn" (@($htmlFiles | Where-Object { -not (Select-String -Path $_.FullName -Pattern '<title data-bn=' -Quiet) }).Count -eq 0) "titles must toggle"

# 6. Cache-bust bumped to v3 everywhere
$v3miss = @()
foreach ($f in $htmlFiles) {
  $c = Get-Content $f.FullName -Raw
  if ($c -notmatch 'style\.css\?v=3' -or $c -notmatch 'main\.js\?v=3') { $v3miss += $f.Name }
}
Check "style.css?v=3 and main.js?v=3 in all pages" ($v3miss.Count -eq 0) ("missing: " + ($v3miss -join ", "))

# 7. Engine present in main.js
$js = Get-Content "$root\assets\js\main.js" -Raw
Check "main.js has data-bn swap engine" ($js -match 'data-bn' -and $js -match 'data-bn-ph') "engine markers absent"
Check "main.js persists choice in localStorage" ($js -match "localStorage.setItem\('site-lang'") "persistence absent"
Check "main.js stub comment removed" ($js -notmatch 'visual stub') "still labeled visual stub"

# 8. Research note saved
Check "research note exists" (Test-Path "$root\docs\research\2026-12-02-brand-and-toggle-status.md") "docs/research/2026-12-02-brand-and-toggle-status.md missing"

# 9. Hero swap state (two new photos installed, root clean, hero shrunk to 2 slides)
$rootImgs = @(Get-ChildItem -Path $root -File | Where-Object { $_.Extension -match '^\.(jpg|jpeg|png|webp|gif)$' })
Check "no image files in repo root" ($rootImgs.Count -eq 0) ("found: " + (($rootImgs | ForEach-Object { $_.Name }) -join ", "))
$heroNames = ((Get-ChildItem "$root\assets\img\hero" -File | ForEach-Object { $_.Name }) | Sort-Object) -join ","
Check "hero dir is exactly hero-1.jpg + hero-2.jpg" ($heroNames -eq "hero-1.jpg,hero-2.jpg") ("got: " + $heroNames)
$idx = Get-Content "$root\index.html" -Raw
$slideCount = ([regex]::Matches($idx, 'class="hero-slide[" ]')).Count
$tabCount = ([regex]::Matches($idx, 'class="tab-btn')).Count
Check "index has exactly 2 hero slides" ($slideCount -eq 2) ("got $slideCount")
Check "index has exactly 2 tab buttons" ($tabCount -eq 2) ("got $tabCount")
Check "index has no hero-3 reference" ($idx -notmatch 'hero-3') "still referenced"

Write-Host ""
if ($fail.Count -eq 0) { Write-Host "ALL CHECKS PASSED"; exit 0 }
else { Write-Host "$($fail.Count) CHECK(S) FAILED"; exit 1 }
