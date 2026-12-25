; Tới bản 0.17.0 phần mềm cài dưới tên "Quan ly du an". Bộ cài mới tiếp quản đúng chỗ đó thay vì cài thêm một phần mềm thứ hai:
; giữ nguyên thư mục (biểu tượng đã ghim và mục mở cùng máy vẫn chạy), đổi tên lối tắt, bỏ mục gỡ cài đặt cũ.
!define OLDNAME "Quan ly du an"
; Tới bản 0.18.0 nhà phát hành để trống nên Tauri lấy từ identifier. Nay là minhz99.
!define OLDMANUKEY "Software\quanlyduan"
!define OLDUNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${OLDNAME}"

!macro RenameShortcut folder
  ${If} ${FileExists} "${folder}\${OLDNAME}.lnk"
    ${If} ${FileExists} "${folder}\${PRODUCTNAME}.lnk"
      Delete "${folder}\${OLDNAME}.lnk"
    ${Else}
      Rename "${folder}\${OLDNAME}.lnk" "${folder}\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
  ReadRegStr $R8 HKCU "${OLDUNINSTKEY}" "UninstallString"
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
    !insertmacro RenameShortcut "$SMPROGRAMS"
    !insertmacro RenameShortcut "$DESKTOP"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  DeleteRegKey HKCU "${OLDUNINSTKEY}"
  DeleteRegKey HKCU "${OLDMANUKEY}"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Mục mở cùng máy vẫn mang tên cũ, xem src-tauri/src/main.rs.
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${OLDNAME}"
  ${EndIf}
!macroend
