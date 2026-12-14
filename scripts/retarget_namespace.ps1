<#
.SYNOPSIS
  Retargets HearthEscrow package paths from "webinstudio" to a custom namespace
  (such as your zero-registration Onyx g1... address) prior to `gnokey maketx addpkg`.
.EXAMPLE
  .\scripts\retarget_namespace.ps1 -Namespace "g1youraddresshere..."
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$Namespace
)

$ErrorActionPreference = "Stop"
$ns = $Namespace.Trim()
if ($ns -eq "" -or $ns -match "\s|/") {
  throw "Invalid namespace: must be a single path segment (e.g., g1... or registered username)."
}

$root = Split-Path -Parent $PSScriptRoot
$targets = @(
  "gno\gno.land\p\webinstudio\escrowkit\gnomod.toml",
  "gno\gno.land\r\webinstudio\hearthescrow\gnomod.toml",
  "gno\gno.land\r\webinstudio\hearthescrow\types.gno",
  "gno\gno.land\r\webinstudio\hearthescrow\vault.gno",
  "gno\gno.land\r\webinstudio\hearthescrow\quests.gno",
  "gno\gno.land\r\webinstudio\hearthescrow\milestones.gno",
  "gno\gno.land\r\webinstudio\hearthescrow\render.gno",
  "gno\gno.land\r\webinstudio\hearthescrow\hearthescrow_test.gno",
  "web\engine.js",
  "web\index.html"
)

foreach ($rel in $targets) {
  $full = Join-Path $root $rel
  if (Test-Path $full) {
    $raw = Get-Content -Path $full -Raw -Encoding UTF8
    $updated = $raw `
      -replace 'gno\.land/p/webinstudio/escrowkit', "gno.land/p/$ns/escrowkit" `
      -replace 'gno\.land/r/webinstudio/hearthescrow', "gno.land/r/$ns/hearthescrow" `
      -replace '/r/webinstudio/hearthescrow', "/r/$ns/hearthescrow" `
      -replace 'p/webinstudio/escrowkit', "p/$ns/escrowkit" `
      -replace 'r/webinstudio/hearthescrow', "r/$ns/hearthescrow"
    Set-Content -Path $full -Value $updated -Encoding UTF8 -NoNewline
    Write-Output "Updated $rel -> $ns"
  }
}

Write-Output "`nDone! Now deploy:"
Write-Output "  1) -pkgpath `"gno.land/p/$ns/escrowkit`" -pkgdir `"./gno/gno.land/p/webinstudio/escrowkit`""
Write-Output "  2) -pkgpath `"gno.land/r/$ns/hearthescrow`" -pkgdir `"./gno/gno.land/r/webinstudio/hearthescrow`""
