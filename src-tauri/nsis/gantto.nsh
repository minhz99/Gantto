; Phần mềm từng cài dưới tên "Quan ly du an" (tới 0.16.0) rồi "Projanto" (0.17.0 tới 0.19.0). Bộ cài mới tiếp quản đúng chỗ đó thay vì cài thêm
; một phần mềm thứ hai: giữ nguyên thư mục (biểu tượng đã ghim và mục mở cùng máy vẫn chạy), đổi tên lối tắt, bỏ mục gỡ cài đặt cũ.
!define UNINSTALLS "Software\Microsoft\Windows\CurrentVersion\Uninstall"
; Tới bản 0.18.0 nhà phát hành để trống nên Tauri lấy từ identifier. Nay là minhz99.
!define OLDMANUKEY "Software\quanlyduan"
; Tên của mục mở cùng máy, không đổi theo tên phần mềm, xem src-tauri/src/main.rs.
!define RUNNAME "Quan ly du an"

!macro RenameShortcut folder old
  ${If} ${FileExists} "${folder}\${old}.lnk"
    ${If} ${FileExists} "${folder}\${PRODUCTNAME}.lnk"
      Delete "${folder}\${old}.lnk"
    ${Else}
      Rename "${folder}\${old}.lnk" "${folder}\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}
!macroend

!macro TakeOver old
  ReadRegStr $R8 HKCU "${UNINSTALLS}\${old}" "UninstallString"
  ${If} $R8 != ""
    StrCpy $R8 $R8 -1 1 ; bỏ hai dấu nháy
    ${GetParent} $R8 $R8
    ${If} ${FileExists} "$R8\${MAINBINARYNAME}.exe"
    ${AndIf} $R8 != $INSTDIR
      StrCpy $R9 $INSTDIR
      StrCpy $INSTDIR $R8
      SetOutPath $INSTDIR
      RMDir $R9 ; thư mục trống vừa tạo
    ${EndIf}
    !insertmacro RenameShortcut "$SMPROGRAMS" "${old}"
    !insertmacro RenameShortcut "$DESKTOP" "${old}"
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro TakeOver "Quan ly du an"
  !insertmacro TakeOver "Projanto"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  DeleteRegKey HKCU "${UNINSTALLS}\Quan ly du an"
  DeleteRegKey HKCU "${UNINSTALLS}\Projanto"
  DeleteRegKey HKCU "Software\minhz99\Projanto"
  DeleteRegKey HKCU "${OLDMANUKEY}"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${RUNNAME}"
  ${EndIf}
!macroend
