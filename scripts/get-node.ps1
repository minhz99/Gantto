# Tai Node.js ban portable vao .start\node. Khong cai vao Windows, khong can quyen quan tri.
# Giu file nay khong dau (ASCII): Windows PowerShell 5.1 doc sai UTF-8 khong BOM.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$version = 'v24.24.0'
$sha256 = @{
  'x64'   = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
  'arm64' = 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f'
}

$root = Join-Path (Split-Path -Parent $PSScriptRoot) '.start'
$target = Join-Path $root 'node'
$temp = Join-Path $root ('tmp-' + [guid]::NewGuid().ToString('N').Substring(0, 8))

try {
  $cpu = $env:PROCESSOR_ARCHITEW6432
  if (-not $cpu) { $cpu = $env:PROCESSOR_ARCHITECTURE }
  $arch = switch ($cpu) { 'AMD64' { 'x64' } 'ARM64' { 'arm64' } default { throw "Khong ho tro Windows $cpu, can ban 64-bit." } }

  $name = "node-$version-win-$arch"
  New-Item -ItemType Directory -Force -Path $temp | Out-Null
  $zip = Join-Path $temp 'node.zip'

  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/$version/$name.zip" -OutFile $zip

  $stream = [IO.File]::OpenRead($zip)
  try { $hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($stream)).Replace('-', '') }
  finally { $stream.Dispose() }
  if ($hash -ne $sha256[$arch]) { throw 'File tai ve khong dung ma kiem tra SHA-256.' }

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($zip, $temp)

  if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }
  Move-Item -LiteralPath (Join-Path $temp $name) -Destination $target
  Write-Host "Da chuan bi Node.js $version."
}
catch {
  Write-Host "[LOI] $($_.Exception.Message)"
  exit 1
}
finally {
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue }
}
