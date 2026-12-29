# Chạy trên máy Windows của GitHub: cài bản 1.8.7 đã phát hành, cập nhật lên bộ cài vừa dựng, rồi gỡ. Máy đang dùng không được mất gì.
# scripts/try-installer.ps1 <bộ cài Gantto vừa dựng> <bộ cài Gantto Admin vừa dựng>
param([Parameter(Mandatory)][string]$New, [Parameter(Mandatory)][string]$Admin)
$ErrorActionPreference = 'Stop'
$old = Join-Path $env:RUNNER_TEMP 'cu.exe'
Invoke-WebRequest 'https://github.com/minhz99/Gantto/releases/download/v1.8.7/gantto_1.8.7_x64-setup.exe' -OutFile $old -MaximumRetryCount 5 -RetryIntervalSec 10
$uninstall = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
$desk = [Environment]::GetFolderPath('Desktop')
$data = Join-Path $env:LOCALAPPDATA 'vn.quanlyduan.app'
$home1 = Join-Path $env:LOCALAPPDATA 'Quan ly du an' # máy cài từ những bản đầu vẫn nằm ở thư mục này
$home2 = Join-Path $env:LOCALAPPDATA 'Gantto'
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

foreach ($v in @($home2, '/S', $home1), @($home1, "/S /D=$home1", $home2)) {
  $dir, $flags, $other = $v
  "--- Từ 1.8.7 ở $dir"
  Install $old $flags
  $exe = Join-Path $dir 'quan-ly-du-an.exe'
  Ok 'bản cũ nằm đúng thư mục' (Test-Path $exe)
  Open $exe | Out-Null
  Ok 'có thư mục dữ liệu' (Test-Path $data)
  Set-Content (Join-Path $data 'dau.txt') 'giữ'
  $start = "`"$exe`" --an"
  Set-ItemProperty $run 'Quan ly du an' $start
  $was = (Get-FileHash $exe).Hash
  foreach ($how in '/P /UPDATE', '/P /UPDATE', '/S') { # nút trong ứng dụng, thêm lần nữa, rồi cài đè bằng tay
    Install $New $how
    Ok 'thay đúng chỗ, không cài ra chỗ thứ hai' ((Get-FileHash $exe).Hash -ne $was -and -not (Test-Path (Join-Path $other 'quan-ly-du-an.exe')))
    Ok 'mục gỡ cài đặt trỏ đúng thư mục' ((Get-ItemProperty "$uninstall\Gantto").InstallLocation -eq "`"$dir`"")
    foreach ($d in $menu, $desk) { Ok "lối tắt mở đúng ứng dụng ở $d" ((Target "$d\Gantto.lnk") -eq $exe) }
  }
  Ok 'file .exe ghi công ty minhz99' ((Get-Item $exe).VersionInfo.CompanyName -eq 'minhz99')
  Ok 'vẫn mở cùng máy' ((Get-ItemProperty $run).'Quan ly du an' -eq $start)
  Ok 'tên cửa sổ là Gantto' ((Open $exe)[-1] -eq 'Gantto')
  Ok 'dữ liệu trên máy còn nguyên' ((Get-Content (Join-Path $data 'dau.txt')) -eq 'giữ')
  Uninstall $dir
  Ok 'gỡ sạch' (-not (Test-Path $exe) -and -not (Test-Path "$uninstall\Gantto") -and -not (Test-Path "$desk\Gantto.lnk") -and -not (Test-Path "$menu\Gantto.lnk"))
  Ok 'không còn mở cùng máy' (-not (Get-ItemProperty $run).'Quan ly du an')
}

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
