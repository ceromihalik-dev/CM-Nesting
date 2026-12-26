Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "version.nsh"
!include "transaction.nsh"
Name "CM Nesting ${APP_VERSION}"
OutFile "CM-Nesting-${APP_VERSION}-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\CM Nesting"
RequestExecutionLevel user
SetCompressor /FINAL zlib
SetDatablockOptimize on
BrandingText "CM Nesting  ·  ${APP_VERSION}"
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey /LANG=1031 "ProductName" "CM Nesting"
VIAddVersionKey /LANG=1031 "FileDescription" "CM Nesting Installation"
VIAddVersionKey /LANG=1031 "CompanyName" "C. Mihalik"
VIAddVersionKey /LANG=1031 "LegalCopyright" "© 2026 C. Mihalik"
VIAddVersionKey /LANG=1031 "FileVersion" "${APP_VERSION}.0"
!define MUI_ICON "nest.ico"
!define MUI_UNICON "nest.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "Diese Installation richtet CM Nesting für dein Windows-Konto ein. Die Anwendung läuft lokal und bringt ihre Laufzeitumgebung mit.$\r$\n$\r$\nBitte schließe CM Nesting vor dem Fortfahren. Deine Projektdateien bleiben erhalten."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\CM-Nesting.exe"
!define MUI_FINISHPAGE_RUN_TEXT "CM Nesting starten"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\CMNesting"
Var UpdateMode
Var InstallRoot
Var Stage
Var Backup
Var TempLock
Var SetupMutex
Var RestoreError
Var Published
Var Remaining

; /UPDATE suppresses setup pages, not failure messages. Unattended /S for
; administrators still returns an error code without displaying dialogs.
!macro Fail status reason
  SetErrorLevel ${status}
  ${If} $UpdateMode == 1
    MessageBox MB_ICONSTOP|MB_SETFOREGROUND "${reason}"
  ${Else}
    MessageBox MB_ICONSTOP|MB_SETFOREGROUND "${reason}" /SD IDOK
  ${EndIf}
  Quit
!macroend

!macro ExclusiveSetup
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\CMNesting-Installer") p .r0 ?e'
  Pop $1
  StrCpy $SetupMutex $0
  ${If} $SetupMutex == 0
  ${OrIf} $1 == 183
    !insertmacro Fail 1618 "Eine weitere Installation oder Deinstallation von CM Nesting läuft bereits."
  ${EndIf}
!macroend

; Existing 0.9.0 has no application mutex. Opening the executable for
; exclusive write tests whether its Windows image is still mapped. The
; subsequent transaction also checks all renames for competing access.
!macro WaitForExit
  StrCpy $Remaining 120
  IfFileExists "$INSTDIR\CM-Nesting.exe" poll done
  poll:
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\CM-Nesting.exe", i 0x40000000, i 0, p 0, i 3, i 0x80, p 0) p .r0'
    ${If} $0 <> -1
      System::Call 'kernel32::CloseHandle(p r0)'
      Goto done
    ${EndIf}
    ${If} $UpdateMode == 1
      IntOp $Remaining $Remaining - 1
      ${If} $Remaining > 0
        Sleep 250
        Goto poll
      ${EndIf}
    ${Else}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Bitte speichere deine Projekte und schließe alle Fenster von CM Nesting." /SD IDCANCEL IDRETRY poll
    ${EndIf}
    !insertmacro Fail 32 "CM Nesting ist noch geöffnet oder die Programmdatei ist gesperrt. Bitte schließe alle Fenster und versuche es erneut."
  done:
!macroend
Function WaitForExit
  !insertmacro WaitForExit
FunctionEnd
Function un.WaitForExit
  !insertmacro WaitForExit
FunctionEnd

Function .onInit
  StrCpy $UpdateMode 0
  ${GetParameters} $0
  ClearErrors
  ${GetOptionsS} $0 "/UPDATE" $1
  ${IfNot} ${Errors}
  ${AndIf} $1 == ""
    StrCpy $UpdateMode 1
    SetSilent silent
  ${EndIf}
  ${IfNot} ${RunningX64}
    !insertmacro Fail 1633 "Diese Ausgabe erfordert Windows x64."
  ${EndIf}
  !insertmacro ExclusiveSetup
  StrCpy $InstallRoot "$LOCALAPPDATA\Programs\CM Nesting"
  StrCpy $INSTDIR $InstallRoot
  IfFileExists "$INSTDIR\CM-Nesting.exe" haveApp 0
  ${If} $UpdateMode == 1
    Goto missing
  ${EndIf}
  Goto ready
  haveApp:
    ${If} $UpdateMode == 1
      ReadRegStr $0 HKCU "${UNKEY}" "InstallLocation"
      StrCmp $0 "$InstallRoot" 0 missing
      ReadRegStr $0 HKCU "${UNKEY}" "DisplayVersion"
      StrCmp $0 "" missing
    ${EndIf}
    ClearErrors
    GetDLLVersion "$INSTDIR\CM-Nesting.exe" $0 $1
    IfErrors missing
    IntCmpU $0 ${APP_VERSION_MS} 0 ready newer
    IntCmpU $1 ${APP_VERSION_LS} 0 ready newer
    ; A user can repair the same version via a manual install.
    ${If} $UpdateMode == 0
      Goto ready
    ${EndIf}
  newer:
    !insertmacro Fail 1638 "Eine gleich aktuelle oder neuere Version von CM Nesting ist bereits installiert. Die Installation bleibt unverändert."
  missing:
    !insertmacro Fail 1605 "Die bisherige Installation lässt sich nicht prüfen. Starte die Installationsdatei bitte manuell."
  ready:
FunctionEnd

Function un.onInit
  StrCpy $UpdateMode 0
  !insertmacro ExclusiveSetup
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\CM Nesting"
FunctionEnd

; A file list, never recursive deletion, keeps user-created files intact.
Function CleanupScratch
  ${If} $Stage != ""
    !insertmacro CleanupDir "$Stage"
  ${EndIf}
  ${If} $Backup != ""
    !insertmacro CleanupDir "$Backup"
  ${EndIf}
  ${If} $TempLock != ""
    Delete "$TempLock"
  ${EndIf}
FunctionEnd

Function .onInstFailed
  ; Unexpected NSIS extraction error. The live installation has not yet
  ; been touched. Never clear a potentially needed rollback directory.
  ${If} $Backup == ""
    StrCpy $INSTDIR "$InstallRoot"
    SetOutPath "$INSTDIR"
    Call CleanupScratch
  ${EndIf}
  SetErrorLevel 1603
  ${If} $UpdateMode == 1
    MessageBox MB_ICONSTOP|MB_SETFOREGROUND "Die Installation von CM Nesting ist fehlgeschlagen. Prüfe den freien Speicherplatz und die Zugriffsrechte."
  ${EndIf}
FunctionEnd

Section "CM Nesting"
  SetShellVarContext current
  Call WaitForExit
  ClearErrors
  CreateDirectory "$InstallRoot"
  IfErrors stageError
  GetTempFileName $TempLock "$InstallRoot"
  IfErrors stageError
  ; Keep the unique temporary file until cleanup. CreateDirectoryW must
  ; succeed for a NEW directory before we use or remove anything in it.
  System::Call 'kernel32::CreateDirectoryW(w "$TempLock.new", p 0) i .r0'
  StrCmp $0 0 stageError
  StrCpy $Stage "$TempLock.new"
  StrCpy $INSTDIR "$Stage"
  ClearErrors
  SetOutPath "$INSTDIR"
  IfErrors stageError
  SetOverwrite on
  File /r "payload\*.*"
  IfErrors stageError
  WriteUninstaller "$INSTDIR\Deinstallieren.exe"
  IfErrors stageError
  StrCpy $INSTDIR "$InstallRoot"
  SetOutPath "$INSTDIR"
  IfErrors stageError
  !insertmacro CheckStage
  System::Call 'kernel32::CreateDirectoryW(w "$TempLock.old", p 0) i .r0'
  StrCmp $0 0 stageError
  StrCpy $Backup "$TempLock.old"
  !insertmacro PrepareDirs
  ; The old executable moves first. The new executable only becomes
  ; visible when all of the new application's dependencies are present.
  StrCpy $RestoreError 0
  !insertmacro MoveOld
  !insertmacro MoveNew
  ClearErrors
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "CM Nesting"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\CM-Nesting.exe,0"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Deinstallieren.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  IfErrors undoNew
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${APP_VERSION}"
  IfErrors undoNew
  WriteRegStr HKCU "${UNKEY}" "Publisher" "C. Mihalik"
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" ${PAYLOAD_SIZE}
  ; An update preserves the user's shortcut choices.
  ${If} $UpdateMode == 0
    CreateDirectory "$SMPROGRAMS\CM Nesting"
    CreateShortcut "$SMPROGRAMS\CM Nesting\CM Nesting.lnk" "$INSTDIR\CM-Nesting.exe"
    CreateShortcut "$DESKTOP\CM Nesting.lnk" "$INSTDIR\CM-Nesting.exe"
    CreateShortcut "$SMPROGRAMS\CM Nesting\Schnellstart.lnk" "$INSTDIR\Schnellstart.txt"
  ${EndIf}
  Call CleanupScratch
  ${If} $UpdateMode == 1
    ClearErrors
    Exec '"$INSTDIR\CM-Nesting.exe"'
    ${If} ${Errors}
      !insertmacro Fail 2 "CM Nesting wurde aktualisiert. Der Neustart ist fehlgeschlagen. Bitte öffne CM Nesting über das Startmenü."
    ${EndIf}
  ${EndIf}
  SetErrorLevel 0
  Goto finished

  stageError:
    StrCpy $INSTDIR "$InstallRoot"
    SetOutPath "$INSTDIR"
    Call CleanupScratch
    !insertmacro Fail 1603 "Die Installationsdateien konnten nicht vollständig vorbereitet werden. Prüfe den Speicherplatz und die Zugriffsrechte."
  undoNew:
    !insertmacro UndoNew
  restoreOld:
    !insertmacro RestoreOld
    ${If} $RestoreError != 0
      !insertmacro Fail 1603 "CM Nesting konnte nicht vollständig wiederhergestellt werden. Die Sicherung bleibt in $Backup erhalten."
    ${EndIf}
    Call CleanupScratch
    !insertmacro Fail 1603 "Die Programmdateien konnten nicht ersetzt werden. Die bisherigen Dateien wurden beibehalten. Schließe CM Nesting und versuche es erneut."
  finished:
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Call un.WaitForExit
  ClearErrors
  Delete "$INSTDIR\CM-Nesting.exe"
  ${If} ${Errors}
    !insertmacro Fail 32 "Bitte schließe CM Nesting und starte die Deinstallation erneut."
  ${EndIf}
  !include "remove.nsh"
  Delete "$DESKTOP\CM Nesting.lnk"
  Delete "$SMPROGRAMS\CM Nesting\CM Nesting.lnk"
  Delete "$SMPROGRAMS\CM Nesting\Schnellstart.lnk"
  RMDir "$SMPROGRAMS\CM Nesting"
  DeleteRegKey HKCU "${UNKEY}"
  Delete "$INSTDIR\Deinstallieren.exe"
  RMDir "$INSTDIR"
SectionEnd
