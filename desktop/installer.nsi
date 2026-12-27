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
!define MUI_WELCOMEPAGE_TEXT "$(Welcome)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\CM-Nesting.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(RunApp)"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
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

!include "setup-languages.nsh"
!define MUI_LANGDLL_ALLLANGUAGES
!define MUI_LANGDLL_WINDOWTITLE "CM Nesting"
!define MUI_LANGDLL_INFO "Sprache · Language · Langue"
!insertmacro MUI_RESERVEFILE_LANGDLL

; The application uses the same short, ASCII-only preference. Locale is
; independent of the OS language. Silent updates read it and never replace it.
!define LANGDIR "$APPDATA\CM Nesting"
!define LANGFILE "${LANGDIR}\language.txt"
!macro ReadLanguage
  SetShellVarContext current
  StrCpy $LANGUAGE ${LANG_GERMAN}
  ClearErrors
  FileOpen $1 "${LANGFILE}" r
  ${IfNot} ${Errors}
    FileRead $1 $2
    FileClose $1
    !insertmacro SetLocale $2
  ${EndIf}
  ClearErrors
!macroend

Function SaveLanguage
  !insertmacro GetLocale $2
  ClearErrors
  CreateDirectory "${LANGDIR}"
  IfErrors failed
  GetTempFileName $3 "${LANGDIR}"
  IfErrors failed
  FileOpen $1 "$3" w
  IfErrors cleanup
  FileWrite $1 "$2"
  FileClose $1
  IfErrors cleanup
  System::Call 'kernel32::MoveFileExW(w r3, w "${LANGFILE}", i 1) i .r4'
  StrCmp $4 0 cleanup
  Return
  cleanup:
    Delete "$3"
  failed:
    MessageBox MB_ICONEXCLAMATION "$(LanguageFailed)" /SD IDOK
FunctionEnd

; Register our own ProgID and advertise it in Open With. Do not edit
; Explorer's protected UserChoice or replace another application's default.
!define PROJECT_ID "CMNesting.Project"
!define PROJECT_KEY "Software\Classes\${PROJECT_ID}"
!define PROJECT_EXT "Software\Classes\.cmnest"
!define PROJECT_LABEL "CM Nesting (*.cmnest)"
!define PROJECT_ICON '"$INSTDIR\project.ico",0'
!define PROJECT_COMMAND '"$INSTDIR\CM-Nesting.exe" "%1"'
Function AssociateProject
  ReadRegStr $0 HKCR ".cmnest" ""
  ReadRegStr $1 HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.cmnest\UserChoice" "ProgId"
  ReadRegStr $2 HKCR "${PROJECT_ID}\shell\open\command" ""
  ${If} $2 != ""
  ${AndIf} $2 != '${PROJECT_COMMAND}'
    Return
  ${EndIf}
  ClearErrors
  WriteRegStr HKCU "${PROJECT_KEY}" "" "${PROJECT_LABEL}"
  WriteRegStr HKCU "${PROJECT_KEY}\DefaultIcon" "" '${PROJECT_ICON}'
  WriteRegStr HKCU "${PROJECT_KEY}\shell\open\command" "" '${PROJECT_COMMAND}'
  IfErrors done
  WriteRegStr HKCU "${PROJECT_EXT}\OpenWithProgids" "${PROJECT_ID}" ""
  ${If} $0 == ""
  ${AndIf} $1 == ""
    WriteRegStr HKCU "${PROJECT_EXT}" "" "${PROJECT_ID}"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  done:
  ClearErrors
FunctionEnd

Function un.DissociateProject
  ; Only remove values still owned by this installation. A changed default,
  ; additional verbs and third-party Open With entries must survive.
  ReadRegStr $0 HKCU "${PROJECT_KEY}\shell\open\command" ""
  ${If} $0 != '${PROJECT_COMMAND}'
    Return
  ${EndIf}
  ReadRegStr $0 HKCU "${PROJECT_EXT}" ""
  ${If} $0 == "${PROJECT_ID}"
    DeleteRegValue HKCU "${PROJECT_EXT}" ""
  ${EndIf}
  DeleteRegValue HKCU "${PROJECT_EXT}\OpenWithProgids" "${PROJECT_ID}"
  DeleteRegKey /ifempty HKCU "${PROJECT_EXT}\OpenWithProgids"
  DeleteRegKey /ifempty HKCU "${PROJECT_EXT}"
  DeleteRegValue HKCU "${PROJECT_KEY}\shell\open\command" ""
  DeleteRegKey /ifempty HKCU "${PROJECT_KEY}\shell\open\command"
  DeleteRegKey /ifempty HKCU "${PROJECT_KEY}\shell\open"
  DeleteRegKey /ifempty HKCU "${PROJECT_KEY}\shell"
  ReadRegStr $0 HKCU "${PROJECT_KEY}\DefaultIcon" ""
  ${If} $0 == '${PROJECT_ICON}'
    DeleteRegValue HKCU "${PROJECT_KEY}\DefaultIcon" ""
  ${EndIf}
  DeleteRegKey /ifempty HKCU "${PROJECT_KEY}\DefaultIcon"
  ReadRegStr $0 HKCU "${PROJECT_KEY}" ""
  ${If} $0 == "${PROJECT_LABEL}"
    DeleteRegValue HKCU "${PROJECT_KEY}" ""
  ${EndIf}
  DeleteRegKey /ifempty HKCU "${PROJECT_KEY}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ClearErrors
FunctionEnd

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
    !insertmacro Fail 1618 "$(BusySetup)"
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
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(QuitApp)" /SD IDCANCEL IDRETRY poll
    ${EndIf}
    !insertmacro Fail 32 "$(Locked)"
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
  !insertmacro ReadLanguage
  ${If} $UpdateMode == 0
    ; Administrators may pass /S /LANG=en for an unattended installation.
    ${If} ${Silent}
      ${GetParameters} $0
      ClearErrors
      ${GetOptionsS} $0 "/LANG=" $1
      ${IfNot} ${Errors}
        !insertmacro SetLocale $1
      ${EndIf}
    ${Else}
      !insertmacro MUI_LANGDLL_DISPLAY
    ${EndIf}
  ${EndIf}
  ${IfNot} ${RunningX64}
    !insertmacro Fail 1633 "$(Win64)"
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
    !insertmacro Fail 1638 "$(Newer)"
  missing:
    !insertmacro Fail 1605 "$(Missing)"
  ready:
FunctionEnd

Function un.onInit
  !insertmacro ReadLanguage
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
    MessageBox MB_ICONSTOP|MB_SETFOREGROUND "$(Failed)"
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
  Call AssociateProject
  ; An update preserves the user's shortcut choices.
  ${If} $UpdateMode == 0
    Call SaveLanguage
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
      !insertmacro Fail 2 "$(RestartFailed)"
    ${EndIf}
  ${EndIf}
  SetErrorLevel 0
  Goto finished

  stageError:
    StrCpy $INSTDIR "$InstallRoot"
    SetOutPath "$INSTDIR"
    Call CleanupScratch
    !insertmacro Fail 1603 "$(StageError)"
  undoNew:
    !insertmacro UndoNew
  restoreOld:
    !insertmacro RestoreOld
    ${If} $RestoreError != 0
      !insertmacro Fail 1603 "$(RecoverFailed)"
    ${EndIf}
    Call CleanupScratch
    !insertmacro Fail 1603 "$(Rollback)"
  finished:
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Call un.WaitForExit
  ClearErrors
  Delete "$INSTDIR\CM-Nesting.exe"
  ${If} ${Errors}
    !insertmacro Fail 32 "$(UninstallFailed)"
  ${EndIf}
  Call un.DissociateProject
  !include "remove.nsh"
  Delete "$DESKTOP\CM Nesting.lnk"
  Delete "$SMPROGRAMS\CM Nesting\CM Nesting.lnk"
  Delete "$SMPROGRAMS\CM Nesting\Schnellstart.lnk"
  RMDir "$SMPROGRAMS\CM Nesting"
  DeleteRegKey HKCU "${UNKEY}"
  Delete "$INSTDIR\Deinstallieren.exe"
  RMDir "$INSTDIR"
SectionEnd
