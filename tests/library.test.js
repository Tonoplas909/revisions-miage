const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../src/library.js');
const L = global.window.Library;

test('validateUpload accepte un PDF de 1 Mo', () => {
  assert.deepEqual(L.validateUpload({ name: 'cours.pdf', size: 1024 * 1024, type: 'application/pdf' }), { ok: true, mime: 'application/pdf' });
});
test('validateUpload déduit le MIME d\'un .md au type vide', () => {
  assert.deepEqual(L.validateUpload({ name: 'cours.md', size: 100, type: '' }), { ok: true, mime: 'text/markdown' });
});
test('validateUpload refuse > 25 Mo', () => {
  const r = L.validateUpload({ name: 'gros.pdf', size: 26214401, type: 'application/pdf' });
  assert.equal(r.ok, false); assert.match(r.error, /25 Mo/);
});
test('validateUpload refuse .exe', () => {
  assert.equal(L.validateUpload({ name: 'virus.exe', size: 10, type: 'application/x-msdownload' }).ok, false);
});
test('validateUpload refuse un fichier vide', () => {
  assert.equal(L.validateUpload({ name: 'a.pdf', size: 0, type: 'application/pdf' }).ok, false);
});
test('safeFileName nettoie accents, espaces et emoji', () => {
  const n = L.safeFileName("Cours d'Été n°3 😀.PDF");
  assert.match(n, /^[A-Za-z0-9._-]+$/); assert.ok(n.endsWith('.pdf'));
});
test('safeFileName ne renvoie jamais une chaîne vide', () => {
  assert.equal(L.safeFileName(''), 'fichier');
});
test('uniqueName numérote les doublons', () => {
  const taken = new Set();
  assert.equal(L.uniqueName('a.pdf', taken), 'a.pdf');
  assert.equal(L.uniqueName('a.pdf', taken), 'a (2).pdf');
  assert.equal(L.uniqueName('a.pdf', taken), 'a (3).pdf');
});
test('fmtSize formate les tailles', () => {
  assert.equal(L.fmtSize(842), '842 o');
  assert.equal(L.fmtSize(12600), '12,3 Ko');
  assert.equal(L.fmtSize(4718592), '4,5 Mo');
});
test('htmlToMd convertit le HTML courant', () => {
  const md = L.htmlToMd('<h3>Titre</h3><p>Un <b>mot</b> &amp; <i>un autre</i></p><ul><li>a</li><li>b</li></ul>');
  assert.match(md, /### Titre/); assert.match(md, /\*\*mot\*\*/); assert.match(md, /\*un autre\*/);
  assert.match(md, /& /); assert.match(md, /- a/); assert.match(md, /- b/); assert.doesNotMatch(md, /</);
});
test('htmlToMd sépare un terme (span) de sa définition (p)', () => {
  const md = L.htmlToMd('<div class="dict"><div><span>Terme</span><p>Définition</p></div></div>');
  assert.match(md, /Terme\n+Définition/);
});
test('officialMd contient cours, bonnes réponses et explications', () => {
  const S = { name: 'Proba', chapters: [{ id: 'c1', title: 'Chapitre Un', sub: 'Sous-titre', html: '<p>Fiche</p>' }] };
  const ctx = { simple: { c1: '<p>Simple</p>' }, questions: [
    { c: 'c1', q: 'Question QCM ?', o: ['x', 'y'], a: 1, e: 'parce que' },
    { c: 'c1', t: 'list', q: 'Citez', o: ['i1', 'i2', 'i3'], need: 2, e: 'astuce' },
    { c: 'zz', q: 'Autre chapitre', o: ['a'], a: 0 } ] };
  const md = L.officialMd(S, ctx);
  assert.match(md, /Chapitre Un/); assert.match(md, /Simple/); assert.match(md, /Fiche/);
  assert.match(md, /Question QCM/); assert.match(md, /parce que/); assert.match(md, /\bnécessaire|2/);
  assert.doesNotMatch(md, /Autre chapitre/);
  assert.match(md, /✔[^\n]*y|bonne réponse[^\n]*y/i);
});
test('officialMd gère un chapitre sans question ni explication simple', () => {
  const md = L.officialMd({ name: 'M', chapters: [{ id: 'c', title: 'Seul', sub: '', html: '' }] }, { simple: {}, questions: [] });
  assert.match(md, /Seul/);
});
test('officialMd gère les types multi, open et code', () => {
  const S = { name: 'M', chapters: [{ id: 'c', title: 'T', sub: '', html: '' }] };
  const md = L.officialMd(S, { simple: {}, questions: [
    { c: 'c', t: 'multi', q: 'Multi ?', o: ['a', 'b', 'c'], good: [0, 2], e: '' },
    { c: 'c', t: 'open', q: 'Ouverte ?', o: ['Réponse type'], e: '' },
    { c: 'c', t: 'fill', q: 'Code ?', code: 'x', blanks: [] } ] });
  assert.match(md, /Multi \?/); assert.match(md, /Réponse type/); assert.match(md, /Code \?/);
});
test('buildPrompt mentionne la matière et le dossier fichiers/', () => {
  const p = L.buildPrompt('Probabilités', 3);
  assert.ok(p.includes('Probabilités')); assert.ok(p.includes('fichiers/'));
});
test('buildPrompt sans fichier le dit clairement', () => {
  const p = L.buildPrompt('Probabilités', 0);
  assert.ok(p.includes('Probabilités')); assert.ok(!p.includes('fichiers/')); assert.ok(p.includes('aucun fichier'));
});
