"""Portable checks of the emitted NSIS transaction, plus an optional real compile.

Run with Python 3.12. Set MAKENSIS and SEVENZIP for a compact compile/extract test.
This test does not execute Windows code. See installer_windows.ps1 for that.
"""
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'desktop'))
import bundle


def statements(source, macro):
    body = source.split(f'!macro {macro}\n', 1)[1].split('!macroend', 1)[0]
    return [[x.strip('"') for x in shlex.split(line, posix=False)]
            for line in body.splitlines() if line.strip()]


def execute(commands, data, state):
    """Run the generated rename/undo instructions against a tiny file map."""
    pc = 0
    while pc < len(commands):
        cmd, *args = commands[pc]
        target = '0'
        if cmd == 'IfFileExists':
            target = args[1] if args[0] in data else args[2]
        elif cmd == 'ClearErrors':
            state['err'] = False
        elif cmd == 'IfErrors':
            target = args[0] if state['err'] else (args[1] if len(args) > 1 else '0')
            state['err'] = False
        elif cmd == 'IntCmp':
            a, b = int(state[args[0]]), int(args[1])
            target = args[2 if a == b else 3 if a < b else 4]
        elif cmd == 'StrCpy':
            state[args[0]] = int(args[1])
        elif cmd == 'Delete':
            if args[0] in state.get('locked', set()):
                state['err'] = True
            else:
                data.pop(args[0], None)
        elif cmd == 'Rename':
            a, b = args
            if (a in state.get('locked', set()) or b in data or a not in data):
                state['err'] = True
            else:
                data[b] = data.pop(a)
        else:
            raise AssertionError((cmd, args))
        if target != '0' and not target.startswith('+'):
            return target
        pc += 1 if target == '0' else int(target)
    return None


def simulate(tmp, payload):
    payload.mkdir()
    example = {'CM-Nesting.exe', 'project.ico', 'Schnellstart.txt', 'Hinweise.txt',
               'locales/de.pak', 'locales/en-US.pak', 'version', 'icudtl.dat',
               'chrome_100_percent.pak', 'chrome_200_percent.pak', 'resources.pak',
               'electron_wer.dll', 'ffmpeg.dll', 'v8_context_snapshot.bin',
               'resources/app/cm-nesting.html'}
    example.update('locales/' + name for name in bundle.PACKS)
    for f in bundle.APP_FILES:
        example.add('resources/app/' + f)
    for name in sorted(example):
        path = payload / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('fixture:' + name)
    bundle.installer_files(tmp, payload, '0.9.1')
    metadata = (tmp / 'version.nsh').read_text()
    assert 'APP_VERSION_MS 9\n' in metadata and 'APP_VERSION_LS 65536\n' in metadata
    for bad in ['0.09.1', '0.9.1-rc.3', '0.9.65536', '0.9.1.1', 'invalid']:
        try:
            bundle.installer_files(tmp, payload, bad)
        except ValueError:
            continue
        raise AssertionError('Accepted malformed version ' + bad)
    script = (ROOT / 'desktop/installer.nsi').read_text()
    manifest = (tmp / 'transaction.nsh').read_text()
    remove = (tmp / 'remove.nsh').read_text()
    locales = (tmp / 'setup-languages.nsh').read_text(encoding='utf-8-sig')
    assert set(bundle.CATALOG) == set('de en fr es it pt nl pl cs hu ro da sv fi tr uk ru id ja zh'.split())
    assert len(bundle.PACKS) == len(bundle.CATALOG)
    for code, item in bundle.CATALOG.items():
        assert f'!insertmacro MUI_LANGUAGE "{item["name"]}"' in locales
        assert 'StrCpy ${dest} "' + code + '"' in locales
        assert '${If} "${code}" == "' + code + '"' in locales
    assert 'StrCpy $LANGUAGE ${LANG_GERMAN}' in script
    assert '!insertmacro MUI_LANGDLL_DISPLAY' in script
    assert script.count('Call SaveLanguage') == 1
    assert '${If} $UpdateMode == 0\n    Call SaveLanguage' in script
    assert 'ReadRegStr $0 HKCR ".cmnest"' in script
    assert r'"$INSTDIR\project.ico",0' in script
    assert r'"$INSTDIR\CM-Nesting.exe" "%1"' in script
    assert 'OpenWithProgids' in script and 'SHChangeNotify' in script
    assert not re.search(r'(?im)^\s*(?:Write|Delete)Reg\w+ .*UserChoice', script)
    assert 'DeleteRegKey /ifempty HKCU "${PROJECT_EXT}"' in script
    assert 'project.ico' in remove and 'native.json' in remove
    print('PASS German default, 20 installer locales, silent update retention, extension registration and icon manifest.')
    assert '/UPDATE' in script and 'SetSilent silent' in script
    assert 'CreateMutexW' in script and 'CreateFileW' in script
    assert 'GetDLLVersion' in script and 'IntCmpU $1 ${APP_VERSION_LS}' in script
    assert script.index('!insertmacro CheckStage') < script.index('!insertmacro MoveOld')
    assert script.index('!insertmacro MoveNew') < script.index('WriteRegStr HKCU "${UNKEY}" "DisplayVersion"')
    assert script.index('WriteRegStr HKCU "${UNKEY}" "DisplayVersion"') < script.index('Exec \'"')
    assert not re.search(r'(?im)^\s*RMDir\s+/r', script + manifest + remove)
    assert 'updates.cjs' in remove and 'updates-ui.cjs' in remove and 'channel.json' in remove
    ops = {k: statements(manifest, k) for k in ('CheckStage', 'MoveOld', 'MoveNew', 'UndoNew', 'RestoreOld')}
    old_renames = [c[1] for c in ops['MoveOld'] if c[0] == 'Rename']
    new_renames = [c[2] for c in ops['MoveNew'] if c[0] == 'Rename']
    assert old_renames[0] == r'$INSTDIR\CM-Nesting.exe'
    assert old_renames == new_renames[::-1]
    managed = {r'$INSTDIR' + '\\' + f.replace('/', '\\') for f in example | {'Deinstallieren.exe'}}
    assert set(new_renames) == managed
    # Some 0.9.1 files did not exist in 0.9.0. Include one project in a
    # nested directory to catch any destructive directory replacement.
    previous = {f: 'previous:' + f for f in managed if not f.endswith(('channel.json', 'updates.cjs', 'updates-ui.cjs', 'project.ico', 'native.json', 'language.cjs', 'system.cjs'))}
    user = {r'$INSTDIR\Projekt.cmnest': 'user', r'$INSTDIR\resources\app\MeinPlan.dxf': 'user'}
    expected = {f: 'new:' + f for f in managed}
    stage = {f.replace('$INSTDIR', '$Stage'): v for f, v in expected.items()}

    def live(data):
        return {k: v for k, v in data.items() if k.startswith('$INSTDIR')}

    def check(existing, locked=None, erase=None, reg_failure=False):
        data = existing | user | stage
        state = {'locked': set() if not locked else {locked}, '$RestoreError': 0}
        if erase:
            data.pop(erase)
        label = execute(ops['CheckStage'], data, state)
        if erase:
            assert label == 'stageError' and live(data) == existing | user
            return
        assert label is None
        label = execute(ops['MoveOld'], data, state)
        if label is None:
            label = execute(ops['MoveNew'], data, state)
            if reg_failure:
                assert label is None
                label = 'undoNew'
        if label is None:
            assert not locked and not reg_failure
            assert live(data) == expected | user
            return
        assert locked or reg_failure
        if label == 'undoNew':
            assert execute(ops['UndoNew'], data, state) is None
        else:
            assert label == 'restoreOld'
        assert execute(ops['RestoreOld'], data, state) is None
        assert state['$RestoreError'] == 0
        assert live(data) == existing | user
        assert not any(p.startswith('$Backup') for p in data)

    for existing in ({}, previous, {f: 'same-version' for f in managed}):
        check(existing)
        check(existing, reg_failure=True)
        for f in existing:
            check(existing, locked=f)
        for f in stage:
            check(existing, locked=f)
            check(existing, erase=f)
    # Lock an old file while *restoring* it. The installer must keep its
    # backup for recovery and must not report a successful rollback.
    data = previous | user | stage
    state = {'$RestoreError': 0}
    assert execute(ops['MoveOld'], data, state) is None
    blocked = r'$Backup\CM-Nesting.exe'
    state['locked'] = {blocked}
    execute(ops['RestoreOld'], data, state)
    assert state['$RestoreError'] == 1 and blocked in data
    assert script.index('!insertmacro RestoreOld') < script.index('${If} $RestoreError != 0') < script.index('Call CleanupScratch', script.index('!insertmacro RestoreOld'))
    print('PASS generated installer transaction: fresh install, 0.9.0 upgrade, repair, '
          'missing payload files, per-file failures, registration failure, rollback and retained user documents.')


def compile_check(tmp, payload):
    nsis = os.getenv('MAKENSIS') or shutil.which('makensis')
    seven = os.getenv('SEVENZIP') or shutil.which('7zz')
    if not nsis or not seven:
        print('SKIP optional miniature NSIS build (requires makensis and 7zz).')
        return
    for f in ('installer.nsi', 'nest.ico'):
        shutil.copy(ROOT / 'desktop' / f, tmp)
    subprocess.run([nsis, '-V2', '-DPAYLOAD_SIZE=1024', 'installer.nsi'], cwd=tmp, check=True)
    subprocess.run([seven, 'x', 'CM-Nesting-0.9.1-Setup-x64.exe', '-oinspect', '-y', '-bso0'],
                   cwd=tmp, check=True)
    for f in payload.rglob('*'):
        if f.is_file():
            assert f.read_bytes() == (tmp / 'inspect' / f.relative_to(payload)).read_bytes()
    print('PASS miniature NSIS compiler and 7-Zip payload verification.')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        simulate(folder, folder / 'payload')
        compile_check(folder, folder / 'payload')
