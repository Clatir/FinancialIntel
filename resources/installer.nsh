; adapted from RD resources/installer.nsh @ 263af64
; The uninstaller's own step (SY.24, T902), included by electron-builder (nsis.include in electron-builder.cjs): the start
; with Windows the app wrote itself (app.setLoginItemSettings in src/main/tray.ts, named by loginItemName(false) in
; src/main/loginItem.ts) goes with the app – a dead entry pointing at a removed exe stayed in Task Manager → Startup. Only:
; - a removal by hand: an update runs the old version's uninstaller too (isUpdated), and the start with Windows must
;   outlive the update;
; - an entry of this installation: its value starts with this exe in quotes, as Electron writes it
;   ("…\Financial Intel.exe" --hidden). An entry of another copy is never touched (src/main/loginItem.ts); the portable
;   copy's „Financial Intel (portable)” is not the installation's.
; The data stay: deleteAppDataOnUninstall is false, the data folder and its backups lie outside the installation.

!include "LogicLib.nsh"

!define FI_RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define FI_APPROVED_KEY "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"
; loginItemName(false) in src/main/loginItem.ts (tests/unit/sy24-uninstall.test.ts compares them).
!define FI_RUN_NAME "Financial Intel"

!macro customUnInstall
  ${ifNot} ${isUpdated}
    Push $R0
    Push $R1
    Push $R2
    ReadRegStr $R0 HKCU "${FI_RUN_KEY}" "${FI_RUN_NAME}"
    StrCpy $R1 '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
    StrLen $R2 $R1
    StrCpy $R0 $R0 $R2
    ; LogicLib's == is StrCmp: the letters' case does not count, as in Windows paths. A missing value reads "".
    ${if} $R0 == $R1
      DeleteRegValue HKCU "${FI_RUN_KEY}" "${FI_RUN_NAME}"
      ; Task Manager's „off” (or „on”) of the same entry – nothing to start any more.
      DeleteRegValue HKCU "${FI_APPROVED_KEY}" "${FI_RUN_NAME}"
    ${endIf}
    ; A value not there sets the error flag – not this step's failure.
    ClearErrors
    Pop $R2
    Pop $R1
    Pop $R0
  ${endIf}
!macroend
