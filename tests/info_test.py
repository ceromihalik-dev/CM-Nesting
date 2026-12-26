"""Offline checks for the about window, external link dispatch and embedded history."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
pkg = json.loads((root / 'desktop/package.json').read_text())
version = pkg['version']

def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        page = browser.new_page(offline=True, locale='de-DE', viewport={'width': 980, 'height': 620})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(10000)
        page.add_init_script("""window.links = [];
            window.desktopAPI = {
              openInfoLink: async key => {
                if (window.fail) throw new Error('test');
                links.push(key);
              },
              onAction: fn => window.invoke = fn,
              checkUpdates: async () => {}, onUpdate: () => {}
            };""")
        page.goto((root/'win/cm-nesting.html').as_uri())
        assert page.inner_text('#about') == version
        assert page.evaluate('cmReadyForUpdate(false)')
        page.click('#about')
        assert page.inner_text('#modalTitle') == 'Über CM Nesting'
        assert not page.evaluate('cmReadyForUpdate(false)')
        assert pkg['author']['name'] in page.inner_text('#modalBody')
        assert page.evaluate('links.length') == 0
        for key, url in [('profile', pkg['author']['url']), ('project', pkg['homepage']),
                         ('donate', pkg['funding']['url'])]:
            link = page.locator(f'[data-info-link="{key}"]')
            assert link.get_attribute('href') == url
            link.click()
        assert page.evaluate('links') == ['profile', 'project', 'donate']
        assert len(page.context.pages) == 1
        page.evaluate('window.fail = true')
        page.click('[data-info-link="donate"]')
        assert pkg['funding']['url'] in page.inner_text('#infoLinkError')
        page.locator('#modalButtons').get_by_text('Changelog').click()
        assert page.inner_text('#modalTitle') == 'Changelog'
        assert version in page.locator('.releaseEntry').first.inner_text()
        assert page.locator('.releaseEntry h3 span').all_inner_texts() == ['Installiert']
        notes = (root/'CHANGELOG.md').read_text(encoding='utf-8').splitlines()
        assert page.locator('.releaseEntry li').all_inner_texts() == [s[2:] for s in notes if s.startswith('- ')]
        page.keyboard.press('Escape')
        page.click('#theme')
        for action, title in [('about', 'Über CM Nesting'), ('changelog', 'Changelog')]:
            page.evaluate('key => invoke(key)', action)
            assert page.inner_text('#modalTitle') == title
            page.click('#close')
        page.set_viewport_size({'width': 375, 'height': 600})
        for item, title in [('helpAbout', 'Über CM Nesting'), ('helpChangelog', 'Changelog')]:
            page.click('#help')
            page.click('#' + item)
            assert page.inner_text('#modalTitle') == title
            assert page.locator('#modalBody').evaluate('el => el.scrollWidth <= el.clientWidth')
            page.click('#modalButtons .primary')
        assert page.evaluate('cmReadyForUpdate(false)')
        assert not errors, errors
        browser.close()
        print('PASS offline history, native link dispatch, fallback, menu, update guard, desktop and narrow layouts')

if __name__ == '__main__':
    main()
