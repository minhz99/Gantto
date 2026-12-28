# Chạy trên máy Windows của GitHub: cài bản 0.16.0 (tên đầu tiên), 0.17.0 (tên Projanto, nhà phát hành cũ) 0.19.0 (tên Projanto) 0.20.0 và 0.22.0 (tên Gantto), cập nhật lên bộ cài vừa dựng, rồi gỡ. Máy đang dùng không được mất gì.
# scripts/try-installer.ps1 <bộ cài Gantto vừa dựng> <bộ cài Gantto Admin vừa dựng>
param([Parameter(Mandatory)][string]$New, [Parameter(Mandatory)][string]$Admin)
$ErrorActionPreference = 'Stop'
$old = Join-Path $env:RUNNER_TEMP 'cu.exe'
Invoke-WebRequest 'https://raw.githubusercontent.com/minhz99/setup-qlda/16871835153260ff786ccaa061526595f1e80b91/quan-ly-du-an_0.16.0_x64-setup.exe' -OutFile $old -MaximumRetryCount 5 -RetryIntervalSec 10
$old17 = Join-Path $env:RUNNER_TEMP 'cu17.exe'
Invoke-WebRequest 'https://raw.githubusercontent.com/minhz99/setup-qlda/39e38a73a5c1f0318e31391c36a51166c90ae589/projanto_0.17.0_x64-setup.exe' -OutFile $old17 -MaximumRetryCount 5 -RetryIntervalSec 10
$old19 = Join-Path $env:RUNNER_TEMP 'cu19.exe'
Invoke-WebRequest 'https://raw.githubusercontent.com/minhz99/setup-qlda/c37b4e1ef44c51551c404e20c27e808677bc0275/projanto_0.19.0_x64-setup.exe' -OutFile $old19 -MaximumRetryCount 5 -RetryIntervalSec 10
$old20 = Join-Path $env:RUNNER_TEMP 'cu20.exe'
Invoke-WebRequest 'https://raw.githubusercontent.com/minhz99/setup-qlda/d12f408a3c0a966d59cb136f5e12c3a253237701/gantto_0.20.0_x64-setup.exe' -OutFile $old20 -MaximumRetryCount 5 -RetryIntervalSec 10
$old22 = Join-Path $env:RUNNER_TEMP 'cu22.exe'
Invoke-WebRequest 'https://raw.githubusercontent.com/minhz99/setup-qlda/07c4a2cfd07d07a128b749280494a6cf957bbe1c/gantto_0.22.0_x64-setup.exe' -OutFile $old22 -MaximumRetryCount 5 -RetryIntervalSec 10
$maker = 'HKCU:\Software\quanlyduan'
$uninstall = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
$desk = [Environment]::GetFolderPath('Desktop')
$data = Join-Path $env:LOCALAPPDATA 'vn.quanlyduan.app'
$home1 = Join-Path $env:LOCALAPPDATA 'Quan ly du an'
$home2 = Join-Path $env:LOCALAPPDATA 'Gantto'
$homeP = Join-Path $env:LOCALAPPDATA 'Projanto'
function Ok($what, $yes) { if ($yes) { "OK   $what" } else { throw "HỎNG $what" } }
function Install($file, $flags) { $p = Start-Process $file $flags -Wait -PassThru; Ok "$(Split-Path $file -Leaf) $flags trả về 0" ($p.ExitCode -eq 0) }
# Trình gỡ tự chép mình ra thư mục tạm rồi thoát ngay, việc xoá chạy tiếp ở tiến trình khác. Chờ tới khi thư mục hết file .exe, tối đa một phút, rồi các dòng Ok mới kiểm.
function Uninstall($dir) {
  Start-Process (Join-Path $dir 'uninstall.exe') '/S' -Wait
  for ($i = 0; $i -lt 60 -and (Test-Path (Join-Path $dir '*.exe')); $i++) { Start-Sleep 1 }
  Start-Sleep 6 # lối tắt và khoá registry xoá sau file
}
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
Ok 'chỉ còn một mục gỡ cài đặt, tên Gantto' ((Test-Path "$uninstall\Gantto") -and -not (Test-Path "$uninstall\Quan ly du an"))
Ok 'mục gỡ cài đặt trỏ đúng thư mục' ((Get-ItemProperty "$uninstall\Gantto").InstallLocation -eq "`"$home1`"")
Ok 'nhà phát hành là minhz99, không còn khoá cũ' ((Get-ItemProperty "$uninstall\Gantto").Publisher -eq 'minhz99' -and -not (Test-Path $maker))
Ok 'file .exe ghi công ty minhz99' ((Get-Item $exe).VersionInfo.CompanyName -eq 'minhz99')
foreach ($d in $menu, $desk) {
  Ok "lối tắt đổi tên ở $d" ((Test-Path "$d\Gantto.lnk") -and -not (Test-Path "$d\Quan ly du an.lnk"))
  Ok 'lối tắt mở đúng ứng dụng' ((Target "$d\Gantto.lnk") -eq $exe)
}
Ok 'vẫn mở cùng máy' ((Get-ItemProperty $run).'Quan ly du an' -eq $start)
Ok 'dữ liệu trên máy còn nguyên' ((Get-Content (Join-Path $data 'dau.txt')) -eq 'giữ')
Ok 'tên cửa sổ là Gantto' ((Open $exe)[-1] -eq 'Gantto')

'--- Cập nhật lần nữa'
Install $New '/P /UPDATE'
Ok 'vẫn một chỗ' ((Test-Path $exe) -and -not (Test-Path $home2) -and (Test-Path "$desk\Gantto.lnk"))

'--- Gỡ'
Uninstall $home1
Ok 'gỡ sạch' (-not (Test-Path $exe) -and -not (Test-Path "$uninstall\Gantto") -and -not (Test-Path "$desk\Gantto.lnk") -and -not (Test-Path "$menu\Gantto.lnk"))
Ok 'không còn mở cùng máy' (-not (Get-ItemProperty $run).'Quan ly du an')

foreach ($v in @('0.17.0', $old17, "$maker\Projanto"), @('0.19.0', $old19, 'HKCU:\Software\minhz99\Projanto')) {
  "--- Từ $($v[0]) tên Projanto"
  Install $v[1] '/S'
  $exeP = Join-Path $homeP 'quan-ly-du-an.exe'
  $wasP = (Get-FileHash $exeP).Hash
  Ok "$($v[0]) có khoá nhà phát hành" (Test-Path $v[2])
  Set-ItemProperty $run 'Quan ly du an' "`"$exeP`" --an"
  Install $New '/P /UPDATE'
  Ok 'thay đúng chỗ, không cài ra chỗ thứ hai' ((Get-FileHash $exeP).Hash -ne $wasP -and -not (Test-Path $home1) -and -not (Test-Path $home2))
  Ok 'một mục gỡ cài đặt tên Gantto, nhà phát hành minhz99' ((Get-ItemProperty "$uninstall\Gantto").Publisher -eq 'minhz99' -and -not (Test-Path "$uninstall\Projanto") -and -not (Test-Path $v[2]))
  foreach ($d in $menu, $desk) { Ok "lối tắt đổi tên ở $d" ((Target "$d\Gantto.lnk") -eq $exeP -and -not (Test-Path "$d\Projanto.lnk")) }
  Ok 'vẫn mở cùng máy' ((Get-ItemProperty $run).'Quan ly du an' -eq "`"$exeP`" --an")
  Ok 'tên cửa sổ là Gantto' ((Open $exeP)[-1] -eq 'Gantto')
  Ok 'dữ liệu trên máy còn nguyên' ((Get-Content (Join-Path $data 'dau.txt')) -eq 'giữ')
  Install $New '/P /UPDATE'
  Ok 'cập nhật lần nữa vẫn một chỗ' ((Test-Path $exeP) -and -not (Test-Path $home2))
  Uninstall $homeP
  Ok 'gỡ sạch' (-not (Test-Path $exeP) -and -not (Test-Path "$uninstall\Gantto") -and -not (Test-Path "$desk\Gantto.lnk"))
}

foreach ($v in @('0.20.0', $old20), @('0.22.0', $old22)) {
"--- Từ $($v[0]) tên Gantto"
Install $v[1] '/S'
$exeG = Join-Path $home2 'quan-ly-du-an.exe'
$wasG = (Get-FileHash $exeG).Hash
Install $New '/P /UPDATE'
Ok 'thay đúng chỗ' ((Get-FileHash $exeG).Hash -ne $wasG -and -not (Test-Path $home1) -and -not (Test-Path $homeP) -and (Test-Path "$uninstall\Gantto"))
foreach ($d in $menu, $desk) { Ok "lối tắt còn ở $d" ((Target "$d\Gantto.lnk") -eq $exeG) }
Ok 'mở được' ((Open $exeG)[-1] -eq 'Gantto')
Ok 'dữ liệu trên máy còn nguyên' ((Get-Content (Join-Path $data 'dau.txt')) -eq 'giữ')
Uninstall $home2
Ok 'gỡ sạch' (-not (Test-Path $exeG) -and -not (Test-Path "$uninstall\Gantto"))
}

'--- Cài đè bằng tay lên bản cũ'
Install $old '/S'
Install $New '/S'
Ok 'cài đè cũng về một chỗ' ((Test-Path $exe) -and -not (Test-Path $home2) -and -not (Test-Path "$desk\Quan ly du an.lnk") -and -not (Test-Path "$uninstall\Quan ly du an"))
Uninstall $home1

'--- Máy mới'
Install $New '/S'
Ok 'máy mới cài vào thư mục Gantto' ((Test-Path (Join-Path $home2 'quan-ly-du-an.exe')) -and (Test-Path "$desk\Gantto.lnk"))

'--- Gantto Admin cài cạnh Gantto'
$exeG = Join-Path $home2 'quan-ly-du-an.exe'
$was = (Get-FileHash $exeG).Hash
Install $Admin '/S'
$homeA = Join-Path $env:LOCALAPPDATA 'Gantto Admin'
$exeA = Join-Path $homeA 'gantto-admin.exe'
Ok 'hai ứng dụng ở hai chỗ' ((Test-Path $exeA) -and (Get-FileHash $exeG).Hash -eq $was -and (Test-Path "$uninstall\Gantto") -and (Test-Path "$uninstall\Gantto Admin"))
foreach ($d in $menu, $desk) { Ok "đủ hai lối tắt ở $d" ((Target "$d\Gantto.lnk") -eq $exeG -and (Target "$d\Gantto Admin.lnk") -eq $exeA) }
Ok 'tên cửa sổ là Gantto Admin' ((Open $exeA)[-1] -eq 'Gantto Admin')
Install $New '/P /UPDATE'
Ok 'cập nhật Gantto không đụng Gantto Admin' (Test-Path $exeA)
Remove-Item "$desk\Gantto Admin.lnk"
Install $Admin '/P /UPDATE'
Ok 'cập nhật không tạo lại lối tắt đã xoá' (-not (Test-Path "$desk\Gantto Admin.lnk"))
Uninstall $homeA
Ok 'gỡ Gantto Admin thì Gantto còn nguyên' (-not (Test-Path $exeA) -and (Test-Path $exeG) -and (Test-Path "$desk\Gantto.lnk"))
