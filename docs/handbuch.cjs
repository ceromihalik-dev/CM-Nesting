'use strict';
// F1 and PDF use guide/*.json and guideArt directly. Keep the GitHub copy in sync.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.dirname(__dirname);
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const json = file => JSON.parse(read(file));
const mode = process.argv[2] || '--check';
assert(['--check', '--write'].includes(mode), 'node docs/handbuch.cjs [--check | --write]');
const {version} = json('desktop/package.json');
const languages = Object.keys(json('languages/names.json'));
const book = json('guide/de.json');
const ids = book.map(c => c.id);
assert(ids.length && ids.every(id => /^[a-z][a-z0-9_-]*$/.test(id)));
assert.equal(new Set([...ids, 'inhalt']).size, ids.length + 1);
const structure = chapters => chapters.map(c => [
  c.id, c.topics.map(t => [t.steps.length, Boolean(t.note)])
]);
for (const lang of languages) {
  const chapters = json('guide/' + lang + '.json');
  assert.deepEqual(structure(chapters), structure(book), lang + ' · Kapitel, Schritte oder Hinweise fehlen');
  for (const c of chapters) {
    const texts = [c.title, c.keywords, c.intro, ...c.topics.flatMap(t => [t.title, ...t.steps])];
    assert(texts.every(s => typeof s === 'string' && s.trim()), lang + ' · Leerer Text in ' + c.id);
  }
}
// Run the project's drawing helper without opening a browser or printing a document.
const art = vm.runInNewContext(read('book-pdf.js') + '\nguideArt', {}, {filename:'book-pdf.js'});
const number = i => String(i + 1).padStart(2, '0');
const files = new Map();
const paragraphs = [
  '# CM Nesting ' + version + ' · Benutzerhandbuch',
  'Zum Nachschlagen am Bildschirm oder in der Werkstatt. Mit **F1** öffnest du die durchsuchbare Fassung in CM Nesting. Über **Als PDF speichern** erhältst du alle Kapitel zum Ausdrucken.',
  '[Zur Projektseite](../README.md) · [Installation und Update](../README.md#installation-und-update)',
  '<a id="inhalt"></a>\n\n## Inhalt',
  book.map((c,i) => number(i) + '. [' + c.title + '](#' + c.id + ')').join('\n')
];
for (const [i,c] of book.entries()) {
  paragraphs.push('<a id="' + c.id + '"></a>', '## ' + number(i) + ' · ' + c.title, c.intro);
  const svg = art(c.id);
  if (svg) {
    const filename = c.id + '.svg';
    const rendered = svg.replace('<svg class="guideArt"', '<svg xmlns="http://www.w3.org/2000/svg" width="620" role="img"')
      .replace('aria-hidden="true">', '><rect width="100%" height="100%" rx="8" fill="#f3f6f9"/>');
    assert(rendered.startsWith('<svg xmlns=') && rendered.includes('fill="#f3f6f9"'));
    files.set(filename, rendered + '\n');
    paragraphs.push('![' + c.title + '](' + filename + ')');
  }
  for (const topic of c.topics) {
    paragraphs.push('### ' + topic.title, topic.steps.map((s,j) => (j + 1) + '. ' + s).join('\n'));
    if (topic.note) paragraphs.push('> **Hinweis**\n> ' + topic.note);
  }
  paragraphs.push('[Zum Inhaltsverzeichnis](#inhalt)');
}
files.set('Handbuch.md', paragraphs.join('\n\n') + '\n');
const changed = [];
for (const [file, text] of files) {
  const target = path.join(__dirname, file);
  if (fs.existsSync(target) && read('docs/' + file) === text) continue;
  changed.push(file);
  if (mode === '--write') fs.writeFileSync(target, text, 'utf8');
}
if (changed.length && mode === '--check') {
  console.error('Bitte mit node docs/handbuch.cjs --write aktualisieren. Betroffen sind ' + changed.join(', '));
  process.exitCode = 1;
} else {
  console.log('Handbuch ' + version + ' · ' + book.length + ' Kapitel · ' + languages.length + ' Sprachen · ' + (files.size - 1) + ' Bilder · ' + changed.length + ' aktualisiert');
}
