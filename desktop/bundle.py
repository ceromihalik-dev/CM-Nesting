"""Build the per-user Windows x64 installer. Run after build.py."""
import runpy
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import zipfile

src = Path(__file__).resolve().parent
VERSION = json.loads((src / 'package.json').read_text(encoding='utf-8'))['version']
ELECTRON = '45.8.2'
ELECTRON_SHA = '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3'
APP_FILES = ('main.cjs', 'preload.cjs', 'updates.cjs', 'updates-ui.cjs',
             'channel.json', 'system.cjs', 'revision.cjs', 'language.cjs', 'native.json', 'nest.ico', 'package.json')


CATALOG = json.loads((src / 'native.json').read_text(encoding='utf-8'))
PACKS = {item['pak'] for item in CATALOG.values()}


def emit_languages(cache):
    """Use one set of codes for the setup dialog and the desktop settings."""
    includes, labels = [], []
    encode = ['!macro SetLocale code']
    decode = ['!macro GetLocale dest', '  StrCpy "${dest}" "de"']
    for code, item in CATALOG.items():
        name = item['name']
        if not re.fullmatch('[a-z]{2}', code) or not re.fullmatch('[A-Za-z]+', name):
            raise ValueError(f'Unsupported language code or name: {code}')
        includes.append(f'!insertmacro MUI_LANGUAGE "{name}"')
        lang = '${LANG_' + name.upper() + '}'
        encode.extend(['  ${If} "${code}" == "' + code + '"', '    StrCpy $LANGUAGE ' + lang, '  ${EndIf}'])
        decode.extend(['  ${If} $LANGUAGE == ' + lang, '    StrCpy ${dest} "' + code + '"', '  ${EndIf}'])
        for group in ('labels', 'setup'):
            if item[group].keys() != CATALOG['de'][group].keys():
                raise ValueError(f'Incomplete {group} translations for {code}')
            for key, text in item[group].items():
                ref = CATALOG['de'][group][key]
                if not text.strip() or any(text.count(p) != ref.count(p) for p in ('%', '{backup}')):
                    raise ValueError(f'Invalid translation for {code}/{key}')
                if group == 'setup':
                    if not re.fullmatch('[A-Za-z0-9]+', key):
                        raise ValueError(f'Invalid setup key: {key}')
                    escaped = text.replace('$', '$$').replace('"', r'$\\"').replace('\n', r'$\r$\n')
                    escaped = escaped.replace('{backup}', '$Backup')
                    labels.append(f'LangString {key} {lang} "{escaped}"')
    macros = includes + labels + encode + ['!macroend'] + decode + ['!macroend']
    (cache / 'setup-languages.nsh').write_text('\n'.join(macros) + '\n', encoding='utf-8-sig')


def sha(f):
    with f.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def installer_files(cache, payload, version):
    """Emit the same exact file allowlist for publishing, rollback and removal."""
    if not re.fullmatch(r'(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}', version):
        raise ValueError('Expected a stable three-component version')
    emit_languages(cache)
    major, minor, patch = map(int, version.split('.'))
    if max(major, minor, patch) > 65535:
        raise ValueError('Version component exceeds the 16-bit PE field')
    (cache / 'version.nsh').write_text(
        f'!define APP_VERSION "{version}"\n'
        f'!define APP_VERSION_MS {major << 16 | minor}\n'
        f'!define APP_VERSION_LS {patch << 16}\n', encoding='utf-8')
    paths = sorted(payload.rglob('*'), key=lambda f: (len(f.parts), str(f)))
    dirs = []
    files = []
    for path in paths:
        rel = path.relative_to(payload)
        if path.is_symlink() or any(not re.fullmatch(r'[A-Za-z0-9._ -]+', s)
                                   for s in rel.parts):
            raise ValueError(f'Unsupported installer path: {path}')
        (dirs if path.is_dir() else files).append('\\'.join(rel.parts))
    exe = 'CM-Nesting.exe'
    uninstaller = 'Deinstallieren.exe'
    if exe not in files or uninstaller in files:
        raise ValueError('Missing app executable or conflicting uninstaller')
    files = [exe] + [f for f in files if f != exe] + [uninstaller]
    # The executable vanishes before any of the DLLs, then reappears last.
    publish = list(reversed(files))
    macros = []

    def macro(name, rows):
        macros.append('!macro ' + name)
        macros.extend('  ' + r for r in rows)
        macros.append('!macroend')

    macro('CheckStage', [f'IfFileExists "$Stage\\{f}" 0 stageError' for f in files])
    macro('PrepareDirs', ['ClearErrors'] + [
        cmd for d in dirs for cmd in (
            f'CreateDirectory "$Backup\\{d}"', f'CreateDirectory "$INSTDIR\\{d}"',
            'IfErrors stageError')])
    macro('MoveOld', [
        cmd for f in files for cmd in (
            f'IfFileExists "$INSTDIR\\{f}" 0 +4',
            'ClearErrors', f'Rename "$INSTDIR\\{f}" "$Backup\\{f}"',
            'IfErrors restoreOld')])
    macro('MoveNew', ['StrCpy $Published 0'] + [
        cmd for i, f in enumerate(publish, 1) for cmd in (
            'ClearErrors', f'Rename "$Stage\\{f}" "$INSTDIR\\{f}"',
            'IfErrors undoNew', f'StrCpy $Published {i}')])
    # Never infer a successful move from a missing staged file, e.g. after
    # interference by a virus scanner. Only undo this transaction's writes.
    macro('UndoNew', [
        cmd for i, f in reversed(list(enumerate(publish, 1))) for cmd in (
            f'IntCmp $Published {i} 0 +5 0',
            'ClearErrors', f'Delete "$INSTDIR\\{f}"',
            'IfErrors 0 +2', 'StrCpy $RestoreError 1')])
    macro('RestoreOld', [
        cmd for f in publish for cmd in (
            f'IfFileExists "$Backup\\{f}" 0 +5',
            'ClearErrors', f'Rename "$Backup\\{f}" "$INSTDIR\\{f}"',
            'IfErrors 0 +2', 'StrCpy $RestoreError 1')])
    macro('CleanupDir root',
          [f'Delete "${{root}}\\{f}"' for f in files] +
          [f'RMDir "${{root}}\\{d}"' for d in reversed(dirs)] +
          ['RMDir "${root}"'])
    (cache / 'transaction.nsh').write_text('\n'.join(macros) + '\n', encoding='utf-8')
    remove = [f'Delete "$INSTDIR\\{f}"' for f in files if f not in (exe, uninstaller)]
    remove += [f'RMDir "$INSTDIR\\{d}"' for d in reversed(dirs)]
    (cache / 'remove.nsh').write_text('\n'.join(remove) + '\n', encoding='utf-8')
    return paths


def build(cache):
    zip_path = cache / f'electron-v{ELECTRON}-win32-x64.zip'
    if sha(zip_path) != ELECTRON_SHA:
        raise ValueError('Electron checksum mismatch')
    payload = cache / 'payload'
    if payload.exists():
        shutil.rmtree(payload)
    payload.mkdir()
    with zipfile.ZipFile(zip_path) as z:
        for name in z.namelist():
            if name.startswith('locales/') and name.split('/')[-1] not in PACKS:
                continue
            if name == 'resources/default_app.asar':
                continue
            z.extract(name, payload)
    if set(p.name for p in (payload / 'locales').iterdir()) != PACKS:
        raise ValueError('Missing language pack')
    shutil.copy(src / 'nest.ico', cache)
    subprocess.run(['node', src / 'brand.mjs', payload / 'electron.exe',
                    cache / 'nest.ico', payload / 'CM-Nesting.exe'], cwd=cache, check=True)
    (payload / 'electron.exe').unlink()
    app = payload / 'resources/app'
    app.mkdir(parents=True, exist_ok=True)
    for f in APP_FILES:
        shutil.copy(src / f, app)
    shutil.copy(src.parent / 'win/cm-nesting.html', app)
    for f in ('Schnellstart.txt', 'Hinweise.txt'):
        shutil.copy(src.parent / f, payload)
    icons = runpy.run_path(str(src / 'icon.py'))
    icons['generate'](payload / 'project.ico', icons['project_color'])
    paths = installer_files(cache, payload, VERSION)
    size = sum(p.stat().st_size for p in paths if p.is_file())
    shutil.copy(src / 'installer.nsi', cache)
    subprocess.run([os.environ.get('MAKENSIS', 'makensis'), '-V2',
                    '-DPAYLOAD_SIZE=' + str(size // 1024), 'installer.nsi'],
                   cwd=cache, check=True)
    installer = cache / f'CM-Nesting-{VERSION}-Setup-x64.exe'
    print(installer, sha(installer), installer.stat().st_size, flush=True)
    out = cache / 'inspect'
    if out.exists():
        shutil.rmtree(out)
    subprocess.run([os.environ.get('SEVENZIP', '7zz'), 'x', installer, '-o' + str(out),
                    '-y', '-bso0'], check=True)
    n = 0
    for f in paths:
        if f.is_file():
            extracted = out / f.relative_to(payload)
            if not extracted.exists() or sha(extracted) != sha(f):
                raise RuntimeError('Installer verification failed ' + str(f))
            n += 1
    print('Installer extraction and binary comparison passed:', n, 'files')


if __name__ == '__main__':
    build(Path(sys.argv[1]).resolve())
