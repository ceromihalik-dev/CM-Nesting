"""Verify the 100-document boundary through the offline UI and native project format."""
import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright


APP = Path(__file__).resolve().parents[1] / 'win' / 'cm-nesting.html'


def drawing(index):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="130mm" height="20mm" '
           f'viewBox="0 0 130 20"><rect x="1" y="1" width="{index+10}" height="12"/></svg>')
    return dict(name=f'Platte-{index:03d}.svg', mimeType='image/svg+xml', buffer=svg.encode())


def project_file(payload):
    return dict(name='Platten.cmnest', mimeType='application/json', buffer=payload)


def run():
    inputs = [drawing(i) for i in range(1, 102)]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN') or shutil.which('chromium'))
        page = browser.new_page(offline=True, locale='de-DE', accept_downloads=True,
                                viewport={'width': 1440, 'height': 900})
        page.set_default_timeout(30000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(APP.as_uri())

        def ready(count):
            page.locator('#busy').wait_for(state='hidden')
            assert not page.locator('#modal').is_visible(), page.inner_text('#modalBody')
            assert page.locator('#files .fileGroup').count() == count
            assert page.locator('#files .partRow').count() == count
            assert not errors, errors

        def save():
            with page.expect_download() as downloaded:
                page.click('#save')
            assert downloaded.value.suggested_filename.endswith('.cmnest')
            return downloaded.value.path().read_bytes()

        def reject(count, title):
            page.locator('#modal').wait_for(state='visible')
            assert title in page.inner_text('#modalTitle'), page.inner_text('#modalTitle')
            assert '100 CAD-Dateien' in page.inner_text('#modalBody'), page.inner_text('#modalBody')
            page.click('#close')
            ready(count)

        page.click('#new')
        page.set_input_files('#cad', inputs)
        reject(0, 'Importhinweise')
        assert page.is_disabled('#save')
        page.set_input_files('#cad', inputs[:100])
        ready(100)
        saved = save()
        document = json.loads(saved)
        assert len(document['files']) == 100
        for i, entry in enumerate(document['files']):
            assert entry['name'] == inputs[i]['name']
            assert entry['text'].encode() == inputs[i]['buffer']
            assert len(entry['items']) == 1 and entry['items'][0]['qty'] == 1
        print('PASS 101 SVG files rejected as a batch, 100 SVG files loaded and saved in order.')

        page.set_input_files('#cad', inputs[100])
        reject(100, 'Importhinweise')
        assert save() == saved
        page.click('#new')
        ready(0)
        page.set_input_files('#project', project_file(saved))
        ready(100)
        assert save() == saved
        print('PASS additional 101st file rejected, 100-file project reopened byte-for-byte.')

        document['title'] = 'Ungültiges Projekt'
        document['files'].append(dict(document['files'][0], name=inputs[100]['name'],
                                      text=inputs[100]['buffer'].decode()))
        page.set_input_files('#project', project_file(json.dumps(document).encode()))
        reject(100, 'Projekt konnte nicht geöffnet werden')
        assert save() == saved
        assert not errors, errors
        print('PASS modified 101-file .cmnest rejected without replacing the open project.')
        browser.close()


if __name__ == '__main__':
    run()
