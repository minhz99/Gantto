; Gantto Admin cài cạnh Gantto, không đụng tới Gantto. Gantto gọi bộ cài này như một lần cập nhật,
; mà lúc cập nhật thì Tauri không tạo lối tắt. Nên lần cài đầu tiên phải tự gọi phần tạo lối tắt.
Var FirstInstall

!macro NSIS_HOOK_PREINSTALL
  StrCpy $FirstInstall 0
  ReadRegStr $R8 HKCU "${UNINSTKEY}" "UninstallString"
  ${If} $R8 == ""
    StrCpy $FirstInstall 1
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $FirstInstall = 1
  ${AndIf} $UpdateMode = 1
    StrCpy $UpdateMode 0
    Call CreateOrUpdateStartMenuShortcut
    Call CreateOrUpdateDesktopShortcut
    StrCpy $UpdateMode 1
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Gantto Admin"
  ${EndIf}
!macroend
