# Chạy trên máy Windows của GitHub: cài bản 0.16.0 (còn tên cũ) và 0.17.0 (nhà phát hành cũ), cập nhật lên bộ cài vừa dựng, rồi gỡ. Máy đang dùng không được mất gì.
# scripts/try-installer.ps1 <bộ cài vừa dựng>
param([Parameter(Mandatory)][string]$New)
$ErrorActionPreference = 'Stop'
$old = Join-Path $env:RUNNER_TEMP 'cu.exe'
Invoke-WebRequest 'https://raw.githubusercontent.com/minhz99/setup-qlda/16871835153260ff786ccaa061526595f1e80b91/quan-ly-du-an_0.16.0_x64-setup.exe' -OutFile $old
$old17 = Join-Path $env:RUNNER_TEMP 'cu17.exe'
Invoke-WebRequest 'https://raw.githubusercontent.com/minhz99/setup-qlda/39e38a73a5c1f0318e31391c36a51166c90ae589/projanto_0.17.0_x64-setup.exe' -OutFile $old17
$maker = 'HKCU:\Software\quanlyduan'
$uninstall = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
$desk = [Environment]::GetFolderPath('Desktop')
$data = Join-Path $env:LOCALAPPDATA 'vn.quanlyduan.app'
$home1 = Join-Path $env:LOCALAPPDATA 'Quan ly du an'
$home2 = Join-Path $env:LOCALAPPDATA 'Projanto'
function Ok($what, $yes) { if ($yes) { "OK   $what" } else { throw "HỎNG $what" } }
function Install($file, $flags) { $p = Start-Process $file $flags -Wait -PassThru; Ok "$(Split-Path $file -Leaf) $flags trả về 0" ($p.ExitCode -eq 0) }
function Target($lnk) { (New-Object -ComObject WScript.Shell).CreateShortcut($lnk).TargetPath }
function Open($exe) {
  $p = Start-Process $exe -PassThru; Start-Sleep 12; $p.Refresh()
  Ok "ứng dụng chạy, cửa sổ '$($p.MainWindowTitle)'" (-not $p.HasExited)
  $title = $p.MainWindowTitle; $p.Kill(); $p.WaitForExit(); Start-Sleep 2
  return $title
}

'--- Bản cũ'
Install $old '/S'
$exe = Join-Path $home1 'quan-ly-du-an.exe'
Ok 'bản cũ nằm ở thư mục cũ' (Test-Path $exe)
Open $exe | Out-Null
Ok 'có thư mục dữ liệu' (Test-Path $data)
Set-Content (Join-Path $data 'dau.txt') 'giữ'
$start = "`"$exe`" --an"
Set-ItemProperty $run 'Quan ly du an' $start
$was = (Get-Item $exe).LastWriteTimeUtc, (Get-FileHash $exe).Hash

'--- Cập nhật bằng nút trong ứng dụng'
Install $New '/P /UPDATE'
Ok 'ứng dụng vẫn ở chỗ cũ và đã thay mới' ((Get-FileHash $exe).Hash -ne $was[1])
Ok 'không cài ra chỗ thứ hai' (-not (Test-Path $home2))
Ok 'chỉ còn một mục gỡ cài đặt, tên Projanto' ((Test-Path "$uninstall\Projanto") -and -not (Test-Path "$uninstall\Quan ly du an"))
Ok 'mục gỡ cài đặt trỏ đúng thư mục' ((Get-ItemProperty "$uninstall\Projanto").InstallLocation -eq "`"$home1`"")
Ok 'nhà phát hành là minhz99, không còn khoá cũ' ((Get-ItemProperty "$uninstall\Projanto").Publisher -eq 'minhz99' -and -not (Test-Path $maker))
Ok 'file .exe ghi công ty minhz99' ((Get-Item $exe).VersionInfo.CompanyName -eq 'minhz99')
foreach ($d in $menu, $desk) {
  Ok "lối tắt đổi tên ở $d" ((Test-Path "$d\Projanto.lnk") -and -not (Test-Path "$d\Quan ly du an.lnk"))
  Ok 'lối tắt mở đúng ứng dụng' ((Target "$d\Projanto.lnk") -eq $exe)
}
Ok 'vẫn mở cùng máy' ((Get-ItemProperty $run).'Quan ly du an' -eq $start)
Ok 'dữ liệu trên máy còn nguyên' ((Get-Content (Join-Path $data 'dau.txt')) -eq 'giữ')
Ok 'tên cửa sổ là Projanto' ((Open $exe)[-1] -eq 'Projanto')

'--- Cập nhật lần nữa'
Install $New '/P /UPDATE'
Ok 'vẫn một chỗ' ((Test-Path $exe) -and -not (Test-Path $home2) -and (Test-Path "$desk\Projanto.lnk"))

'--- Gỡ'
Start-Process (Join-Path $home1 'uninstall.exe') '/S' -Wait; Start-Sleep 6
Ok 'gỡ sạch' (-not (Test-Path $exe) -and -not (Test-Path "$uninstall\Projanto") -and -not (Test-Path "$desk\Projanto.lnk") -and -not (Test-Path "$menu\Projanto.lnk"))
Ok 'không còn mở cùng máy' (-not (Get-ItemProperty $run).'Quan ly du an')

'--- Từ 0.17.0 cài mới'
Install $old17 '/S'
$exe17 = Join-Path $home2 'quan-ly-du-an.exe'
$was17 = (Get-FileHash $exe17).Hash
Ok '0.17.0 ghi khoá nhà phát hành cũ' (Test-Path "$maker\Projanto")
Install $New '/P /UPDATE'
Ok 'thay đúng chỗ, không cài ra chỗ thứ hai' ((Get-FileHash $exe17).Hash -ne $was17 -and -not (Test-Path $home1))
Ok 'một mục gỡ cài đặt, nhà phát hành minhz99' ((Get-ItemProperty "$uninstall\Projanto").Publisher -eq 'minhz99' -and -not (Test-Path $maker))
Ok 'lối tắt mở đúng ứng dụng' ((Target "$desk\Projanto.lnk") -eq $exe17)
Ok 'dữ liệu trên máy còn nguyên' ((Get-Content (Join-Path $data 'dau.txt')) -eq 'giữ')
Start-Process (Join-Path $home2 'uninstall.exe') '/S' -Wait; Start-Sleep 6
Ok 'gỡ sạch' (-not (Test-Path $exe17) -and -not (Test-Path "$uninstall\Projanto"))

'--- Cài đè bằng tay lên bản cũ'
Install $old '/S'
Install $New '/S'
Ok 'cài đè cũng về một chỗ' ((Test-Path $exe) -and -not (Test-Path $home2) -and -not (Test-Path "$desk\Quan ly du an.lnk") -and -not (Test-Path "$uninstall\Quan ly du an"))
Start-Process (Join-Path $home1 'uninstall.exe') '/S' -Wait; Start-Sleep 6

'--- Máy mới'
Install $New '/S'
Ok 'máy mới cài vào thư mục Projanto' ((Test-Path (Join-Path $home2 'quan-ly-du-an.exe')) -and (Test-Path "$desk\Projanto.lnk"))
