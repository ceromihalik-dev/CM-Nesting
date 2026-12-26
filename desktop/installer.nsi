Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
Name "CM Nesting 0.9.0"
OutFile "CM-Nesting-0.9.0-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\CM Nesting"
RequestExecutionLevel user
SetCompressor /FINAL zlib
SetDatablockOptimize on
BrandingText "CM Nesting  ·  0.9.0"
VIProductVersion "0.9.0.0"
VIAddVersionKey /LANG=1031 "ProductName" "CM Nesting"
VIAddVersionKey /LANG=1031 "FileDescription" "CM Nesting Installation"
VIAddVersionKey /LANG=1031 "LegalCopyright" "CM Nesting 2026"
VIAddVersionKey /LANG=1031 "FileVersion" "0.9.0.0"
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
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Diese Ausgabe erfordert Windows x64."
    Abort
  ${EndIf}
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\CM Nesting"
FunctionEnd
Section "CM Nesting"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "payload\*.*"
  WriteUninstaller "$INSTDIR\Deinstallieren.exe"
  CreateDirectory "$SMPROGRAMS\CM Nesting"
  CreateShortcut "$SMPROGRAMS\CM Nesting\CM Nesting.lnk" "$INSTDIR\CM-Nesting.exe"
  CreateShortcut "$DESKTOP\CM Nesting.lnk" "$INSTDIR\CM-Nesting.exe"
  CreateShortcut "$SMPROGRAMS\CM Nesting\Schnellstart.lnk" "$INSTDIR\Schnellstart.txt"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "CM Nesting"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "0.9.0"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\CM-Nesting.exe,0"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Deinstallieren.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" ${PAYLOAD_SIZE}
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  ClearErrors
  Delete "$INSTDIR\CM-Nesting.exe"
  IfErrors 0 +3
    MessageBox MB_ICONSTOP "Bitte schließe CM Nesting und starte die Deinstallation erneut."
    Abort
  !include "remove.nsh"
  Delete "$DESKTOP\CM Nesting.lnk"
  Delete "$SMPROGRAMS\CM Nesting\CM Nesting.lnk"
  Delete "$SMPROGRAMS\CM Nesting\Schnellstart.lnk"
  RMDir "$SMPROGRAMS\CM Nesting"
  DeleteRegKey HKCU "${UNKEY}"
  Delete "$INSTDIR\Deinstallieren.exe"
  RMDir "$INSTDIR"
SectionEnd
