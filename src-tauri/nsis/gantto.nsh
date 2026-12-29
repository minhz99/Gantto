; Tên của mục mở cùng máy, không đổi theo tên phần mềm, xem src-tauri/src/main.rs.
!define RUNNAME "Quan ly du an"

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${RUNNAME}"
  ${EndIf}
!macroend
