(function(){
'use strict';
const $ = s => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const ICON = {
  home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/></svg>',
  quiz:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  err:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/></svg>',
  star:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  shuffle:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
};

// ---------- stockage (sur le téléphone) ----------
const KEY = 'revisions-miage-v1';
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch(e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} };
// État de l'appareil (matière choisie, mode invité, dernier utilisateur, caches)
let device = Object.assign({ subject:'proba', guest:false, user:null, exams:[], packs:[] }, lsGet(KEY + ':device') || {});
const saveDevice = () => lsSet(KEY + ':device', device);
// Progression : une par utilisateur (ou « invité »)
let store = { stats:{}, pending:{} };
function loadStore() {
  const uid = device.user ? device.user.id : 'guest';
  let s = lsGet(KEY + ':' + uid);
  if (!s) { const old = lsGet(KEY); s = old && old.stats ? { stats: old.stats, pending: Object.assign({}, old.stats) } : null; } // reprise de l'ancienne version
  store = Object.assign({ stats:{}, pending:{} }, s || {});
  store.subject = device.subject;
}
const save = () => { lsSet(KEY + ':' + (device.user ? device.user.id : 'guest'), { stats: store.stats, pending: store.pending }); device.subject = store.subject; saveDevice(); };
loadStore();

const subj = () => SUBJECTS.find(s => s.id === store.subject) || SUBJECTS[0];
const qsOf = (sid) => QUESTIONS.filter(q => q.s === sid);
const chapterOf = (q) => SUBJECTS.find(s => s.id === q.s).chapters.find(c => c.id === q.c);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const isMastered = id => { const s = store.stats[id]; return s && s.last === true; };
const isWrong = id => { const s = store.stats[id]; return s && s.last === false; };
const fmtErr = e => { const m = (e && (e.message || e.error_description)) || String(e); return /Invalid login/i.test(m) ? 'E-mail ou mot de passe incorrect.' : /already registered|already exists/i.test(m) ? 'Un compte existe déjà avec cet e-mail : connecte-toi.' : /Password should/i.test(m) ? 'Mot de passe trop court (6 caractères minimum).' : /Email not confirmed/i.test(m) ? 'Confirme ton e-mail (regarde ta boîte de réception), puis connecte-toi.' : /Failed to fetch|NetworkError|network/i.test(m) ? 'Pas de connexion internet.' : /row-level security|violates row/i.test(m) ? 'Supabase refuse : ton compte n\'est pas encore administrateur (exécute la ligne « insert into public.admins… » dans le SQL Editor).' : /permission denied/i.test(m) ? 'Supabase refuse l\'accès aux tables : exécute le fichier supabase/grants.sql dans le SQL Editor.' : m; };

// ---------- navigation ----------
let view = { name:'home' }, history = [];
function go(v, push = true) { if (push) history.push(view); view = v; render(); window.scrollTo(0, 0); }
function back() { view = history.pop() || { name:'home' }; render(); }

function setTop(title, showBack) {
  $('#title').textContent = title;
  $('#back').hidden = !showBack;
}
function paintSubject() {
  const S = subj();
  ['proba','ng','comm'].forEach(k => document.body.classList.toggle('s-' + k, S.id === k));
  if (S.color) { document.body.style.setProperty('--accent', S.color); document.body.style.setProperty('--accent-soft', 'color-mix(in srgb, ' + S.color + ' 16%, var(--surface))'); }
  else { document.body.style.removeProperty('--accent'); document.body.style.removeProperty('--accent-soft'); }
}
function render() {
  if (store.subject !== subj().id) store.subject = subj().id;
  paintSubject();
  const subjViews = ['subject','courses','chapter','quizsetup','quiz','result','errors'];
  const chip = $('#subjchip');
  chip.hidden = !subjViews.includes(view.name);
  chip.querySelector('span').textContent = subj().short;
  const tabFor = { home:'home', subject:'home', courses:'courses', chapter:'courses', library:'courses', quizsetup:'quizsetup', quiz:'quizsetup', result:'quizsetup', errors:'errors', account:'account', admin:'account' };
  $('.tabs').hidden = view.name === 'auth';
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === tabFor[view.name]));
  const m = $('#main'); m.innerHTML = '';
  ({ auth:vAuth, home:vHome, subject:vSubject, courses:vCourses, chapter:vChapter, library:vLibrary, quizsetup:vSetup, quiz:vQuiz, result:vResult, errors:vErrors, account:vAccount, admin:vAdmin })[view.name](m);
}

// ---------- Accueil : choix de la matière + examens à venir ----------
const DAY = 86400000;
function daysUntil(d) { const t = new Date(); t.setHours(0,0,0,0); return Math.round((new Date(d + 'T00:00:00') - t) / DAY); }
function whenLabel(n) { return n === 0 ? 'Aujourd\'hui' : n === 1 ? 'Demain' : 'Dans ' + n + ' jours'; }
function frDate(d) { try { return new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { weekday:'long', day:'numeric', month:'long' }); } catch(e) { return d; } }
function subjectProgress(S) { const qs = qsOf(S.id); const done = qs.filter(q => isMastered(q.id)).length; return { done, total: qs.length, pct: qs.length ? Math.round(100 * done / qs.length) : 0 }; }
// Examens annoncés intégrés à l'app (affichés même sans compte)
const BUILTIN_EXAMS = [
  { id:'b-maths-qcm2', subject:'proba', title:'2ᵉ QCM Outils mathématiques', exam_date:'2026-12-02', details:'8h · 30 min · stats inférentielles : échantillon, estimateurs, intervalles de confiance, tests' },
  { id:'b-java-td', subject:'java', title:'TD noté Programmation avancée', exam_date:'2026-12-10', details:'5ᵉ séance de TD · sur machine, internet autorisé · introspection (TD1) et suite' },
  { id:'b-java-cc', subject:'java', title:'Contrôle continu Programmation avancée', exam_date:'2026-12-17', details:'Sur papier · compréhension + bouts de code' },
  { id:'b-comm', subject:'comm', title:'Évaluation Communication 4 Business', exam_date:'2026-12-11', details:'Épreuve écrite + épreuve orale de prise de parole en public · tout le programme (3 thématiques)' },
  { id:'b-msi', subject:'msi', title:'Évaluation Management du numérique et SI', exam_date:'2026-12-10', details:'Matin · /40 ramené sur /20 · QCM 20 questions (1 seule bonne réponse, points négatifs) + 5 questions ouvertes sur 4 pts' },
];
function allExams() {
  const db = device.exams || [];
  return db.concat(BUILTIN_EXAMS.filter(b => !db.some(e => subjectKey(e.subject) === b.subject && e.exam_date === b.exam_date)));
}
function subjectFor(key) {
  if (!key) return null; const k = norm(key).trim();
  return SUBJECTS.find(S => S.id === key) || SUBJECTS.find(S => [S.name, S.short, S.code].some(x => x && norm(x).trim() === k)) || null;
}
function hasContent(S) { return !!S && qsOf(S.id).length > 0; }
function examSubjectName(e) { const S = subjectFor(e.subject); return S ? S.name : e.subject; }
function chooseSubject(id) { store.subject = id; save(); history = []; go({ name:'subject' }, false); }
function vHome(m) {
  setTop('Révisions', false);
  const hello = el('h2', null, device.user && device.user.name ? 'Bonjour ' + device.user.name : 'Bonjour');
  m.append(hello);
  // Examens à venir
  const ex = allExams().filter(e => daysUntil(e.exam_date) >= 0).sort((a, b) => a.exam_date.localeCompare(b.exam_date));
  const eh = el('h3', 'sect', 'Examens à venir'); m.append(eh);
  if (!ex.length) m.append(el('p', 'sub', Cloud.enabled() ? 'Aucun examen prévu pour l\'instant.' : 'Les examens à venir s\'afficheront ici une fois les comptes activés.'));
  else {
    const missing = ex.filter(e => !hasContent(subjectFor(e.subject)));
    if (missing.length && device.user && device.user.admin) {
      const w = el('div', 'card warnbox stack');
      w.append(el('b', null, 'À préparer avant l\'examen'));
      missing.forEach(e => w.append(el('p', null, examSubjectName(e) + ' (' + whenLabel(daysUntil(e.exam_date)).toLowerCase() + ') : aucun contenu de révision. Envoie les cours et les QCM à Claude pour l\'ajouter à l\'app.')));
      m.append(w);
    }
    const st = el('div', 'stack');
    ex.forEach(e => {
      const S = subjectFor(e.subject), has = hasContent(S), n = daysUntil(e.exam_date);
      const b = el('button', 'row exam' + (n <= 3 ? ' soon' : ''));
      b.innerHTML = '<div class="when"><b></b><span></span></div><div class="t"><b></b><span></span></div><div class="chev">›</div>';
      b.querySelector('.when b').textContent = n === 0 ? 'J' : n === 1 ? 'J-1' : 'J-' + n;
      b.querySelector('.when span').textContent = whenLabel(n);
      b.querySelector('.t b').textContent = examSubjectName(e);
      b.querySelector('.t span').textContent = (norm(e.title) !== norm(examSubjectName(e)) ? e.title + ' · ' : '') + frDate(e.exam_date) + (e.details ? ' — ' + e.details : '');
      if (!has) { b.querySelector('.t').append(el('span', 'pill warn', 'Pas encore de contenu')); b.querySelector('.chev').textContent = ''; }
      b.onclick = () => { if (has) chooseSubject(S.id); else if (device.user && device.user.admin) go({ name:'admin', tab:'content' }); };
      st.append(b);
    });
    m.append(st);
  }
  // Matières
  m.append(el('h3', 'sect', 'Choisis ta matière'));
  const g = el('div', 'subjects');
  SUBJECTS.forEach(S => {
    const p = subjectProgress(S);
    const b = el('button', 'subj s-' + S.id);
    if (S.color) b.style.setProperty('--accent', S.color);
    b.innerHTML = '<span class="code"></span><b></b><span class="meta"></span><div class="bar dk"><i></i></div>';
    b.querySelector('.code').textContent = S.code || S.short;
    b.querySelector('b').textContent = S.name;
    b.querySelector('.meta').textContent = S.chapters.length + ' chapitres · ' + p.total + ' questions · ' + p.pct + ' %';
    b.querySelector('.bar i').style.width = p.pct + '%';
    b.onclick = () => chooseSubject(S.id);
    g.append(b);
  });
  m.append(g);
  const inst = el('div', 'card install'); inst.style.marginTop = '22px';
  inst.innerHTML = '<b>Réviser hors ligne</b><p style="margin:6px 0 0">Installe l\'app <b>avec internet</b> : Safari → Partager → <b>Sur l\'écran d\'accueil</b>. Ouvre-la une fois, puis elle marche en mode avion. Ta progression se synchronise dès que tu retrouves du réseau.</p>';
  m.append(inst);
}
function vSubject(m) {
  const S = subj(), qs = qsOf(S.id);
  setTop(S.name, true);
  const done = qs.filter(q => isMastered(q.id)).length;
  const pct = qs.length ? Math.round(100 * done / qs.length) : 0;
  const hero = el('div', 'card hero');
  hero.innerHTML = '<div class="k"></div><div class="big"></div><div class="lab"></div><div class="bar"><i></i></div>';
  hero.querySelector('.k').textContent = S.code + ' · ' + S.name;
  hero.querySelector('.big').textContent = pct + ' %';
  hero.querySelector('.lab').textContent = done + ' questions réussies sur ' + qs.length;
  hero.querySelector('.bar i').style.width = pct + '%';
  m.append(hero);

  const prof = qs.filter(q => q.prof).length, wrong = qs.filter(q => isWrong(q.id)).length;
  const g = el('div', 'grid2'); g.style.marginTop = '12px';
  const tile = (ic, t, s, fn) => { const b = el('button', 'tile'); b.innerHTML = '<div class="ic">' + ICON[ic] + '</div><b></b><span></span>'; b.querySelector('b').textContent = t; b.querySelector('span').textContent = s; b.onclick = fn; return b; };
  g.append(
    tile('book', 'Comprendre le cours', S.chapters.length + ' chapitres expliqués', () => go({ name:'courses' })),
    prof ? tile('star', 'Questions du prof', prof + ' questions expliquées', () => startQuiz({ prof:'only' }, 'Questions du prof')) : tile('quiz', 'Tout réviser', qs.length + ' questions', () => startQuiz({}, 'Toutes les questions')),
  );
  if (S.blancs) S.blancs.forEach(B => { const n = filterPool(B.opts).length; if (n) g.append(tile(B.icon, B.label, B.sub + ' · ' + n + ' dispo', () => startQuiz(B.opts, B.label))); });
  if (S.blancs) g.append(tile('shuffle', 'Mélange rapide', '10 questions au hasard', () => startQuiz({ n:10 }, 'Mélange rapide')));
  else if (!S.parts) g.append(
    tile('shuffle', 'Mélange rapide', '10 questions au hasard', () => startQuiz({ n:10 }, 'Mélange rapide')),
    tile('clock', 'Examen blanc', '20 questions, correction à la fin', () => startQuiz({ n:20, exam:true }, 'Examen blanc')),
  );
  const openPdf = u => { const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); };
  if (S.fiche) g.append(tile('book', 'Fiche de révision (PDF)', 'À télécharger ou imprimer', () => openPdf(S.fiche)));
  (S.fichesPlus || []).forEach(F => g.append(tile('book', F.label, F.sub || 'PDF à télécharger ou imprimer', () => openPdf(F.href))));
  m.append(g);
  const r = el('button', 'row'); r.style.marginTop = '12px';
  r.innerHTML = '<div class="n">' + wrong + '</div><div class="t"><b>Mes erreurs</b><span></span></div><div class="chev">›</div>';
  r.querySelector('span').textContent = wrong ? 'Retravaille les questions ratées' : 'Aucune erreur pour l\'instant';
  r.onclick = () => go({ name:'errors' });
  m.append(r);
  const LS = lessonsOf(S);
  if (LS.length) {
    m.append(el('h3', 'sect', 'Leçons interactives : apprendre pas à pas'));
    m.append(el('p', 'sub', 'Une explication courte, puis des exercices : compléter du code, remettre des lignes dans l\'ordre, écrire une ligne. Chaque réponse est expliquée.'));
    const ls = el('div', 'stack'); ls.style.marginTop = '8px';
    LS.forEach((c, k) => { const L = LESSONS[c.id], done = device.lessons && device.lessons[c.id];
      const b = el('button', 'row lessonrow' + (done ? ' done' : ''));
      b.innerHTML = '<div class="n"></div><div class="t"><b></b><span></span></div><div class="chev">›</div>';
      b.querySelector('.n').textContent = done ? '✓' : (k + 1); b.querySelector('b').textContent = L.title;
      b.querySelector('span').textContent = L.steps.length + ' étapes' + (done ? ' · terminée, tu peux la refaire' : '');
      b.onclick = () => startLesson(c.id); ls.append(b); });
    m.append(ls);
  }

  partsOf(S).forEach(P => {
  if (P.label) {
    const h = el('h3', 'sect', P.label); m.append(h);
    const pq = qs.filter(q => P.chapters.includes(q.c)), pok = pq.filter(q => isMastered(q.id)).length;
    const card = el('div', 'card stack partcard');
    const info = el('div'); info.append(el('b', null, pok + ' / ' + pq.length + ' questions réussies'));
    const ex = allExams().find(e => subjectKey(e.subject) === S.id && daysUntil(e.exam_date) >= 0 && P === S.focus);
    if (ex) info.append(el('span', 'sub block', ex.title + ' · ' + whenLabel(daysUntil(ex.exam_date)).toLowerCase()));
    const bar = el('div', 'bar dk'); const bi = el('i'); bi.style.width = (pq.length ? 100 * pok / pq.length : 0) + '%'; bar.append(bi);
    const row = el('div', 'btnrow');
    const b1 = el('button', 'btn ghost', 'Mélange (10)'); b1.onclick = () => startQuiz({ n:10, chapter:'part:' + P.id }, P.label);
    const b2 = el('button', 'btn', (P.blanc || 'Examen blanc') + ' (20)'); b2.onclick = () => startQuiz({ n:20, exam:true, chapter:'part:' + P.id }, (P.blanc || 'Examen blanc') + ' · ' + P.label);
    row.append(b1, b2); card.append(info, bar, row); m.append(card);
  } else { const h = el('h2', null, 'Par chapitre'); h.style.marginTop = '22px'; m.append(h); }
  const st = el('div', 'stack'); st.style.marginTop = '10px';
  S.chapters.forEach((c, i) => {
    if (P.nolist || !P.chapters.includes(c.id)) return;
    const cq = qs.filter(q => q.c === c.id), ok = cq.filter(q => isMastered(q.id)).length;
    const b = el('button', 'row');
    b.innerHTML = '<div class="n">' + (i + 1) + '</div><div class="t"><b></b><span></span><div class="bar dk"><i></i></div></div><div class="chev">›</div>';
    b.querySelector('b').textContent = c.title;
    b.querySelector('span').textContent = ok + ' / ' + cq.length + ' réussies';
    b.querySelector('.bar i').style.width = (cq.length ? 100 * ok / cq.length : 0) + '%';
    b.querySelector('.bar').style.marginTop = '6px';
    b.onclick = () => go({ name:'chapter', id:c.id, tab:'simple' });
    st.append(b);
  });
  m.append(st);
  });
}
function partsOf(S) { return S.parts || [{ id:'all', label:null, chapters:S.chapters.map(c => c.id) }]; }

// ---------- Cours ----------
function vCourses(m) {
  const S = subj(); setTop('Cours', false);
  m.append(el('h2', null, S.name));
  m.append(el('p', 'sub', 'Chaque chapitre a une explication simple (pour comprendre) et une fiche détaillée (pour réviser).'));
  const lib = el('button', 'btn ghost', 'Bibliothèque de la classe (fichiers des élèves)'); lib.style.marginBottom = '14px';
  lib.onclick = () => { libRows = null; go({ name:'library', subject:S.id }); };
  m.append(lib);
  partsOf(S).forEach(P => {
    if (P.nolist) return;
    if (P.label) m.append(el('h3', 'sect', P.label));
    const st = el('div', 'stack');
    S.chapters.forEach((c, i) => {
      if (!P.chapters.includes(c.id)) return;
      const b = el('button', 'row');
      b.innerHTML = '<div class="n">' + (i + 1) + '</div><div class="t"><b></b><span></span></div><div class="chev">›</div>';
      b.querySelector('b').textContent = c.title; b.querySelector('span').textContent = c.sub;
      b.onclick = () => go({ name:'chapter', id:c.id, tab:'simple' });
      st.append(b);
    });
    m.append(st);
  });
}
function vChapter(m) {
  const S = subj(); const c = S.chapters.find(x => x.id === view.id) || S.chapters[0];
  const idx = S.chapters.indexOf(c);
  setTop('Chapitre ' + (idx + 1), true);
  m.append(el('h2', null, c.title));
  m.append(el('p', 'sub', c.sub));
  const P = (S.parts || []).find(x => !x.nolist && x.chapters.includes(c.id)); if (P) m.insertBefore(el('span', 'pill', P.label), m.lastChild.previousSibling);
  const tabs = el('div', 'ctabs');
  [['simple', 'Explication simple'], ['fiche', 'Fiche détaillée']].forEach(([k, t]) => {
    const b = el('button', view.tab === k ? 'on' : '', t);
    b.onclick = () => { view.tab = k; render(); window.scrollTo(0, 0); };
    tabs.append(b);
  });
  m.append(tabs);
  const body = el('div', 'course');
  body.innerHTML = view.tab === 'simple' ? (SIMPLE[c.id] || c.html) : c.html;
  m.append(body);
  if (view.find) { // surligner le passage lié à une question
    const needle = view.find.toLowerCase();
    const hit = [...body.querySelectorAll('h3,p,li,.def,.trap,.formula,.dict>div')].find(n => n.textContent.toLowerCase().includes(needle));
    if (hit) setTimeout(() => { hit.scrollIntoView({ block:'center' }); hit.classList.add('hl'); }, 60);
    view.find = null;
  }
  const n = qsOf(S.id).filter(q => q.c === c.id).length;
  if (LESSONS[c.id]) { const lb = el('button', 'btn', 'Faire la leçon interactive (' + LESSONS[c.id].steps.length + ' étapes)'); lb.style.marginTop = '20px'; lb.onclick = () => startLesson(c.id); m.append(lb); }
  const btn = el('button', 'btn' + (LESSONS[c.id] ? ' ghost' : ''), 'S\'entraîner sur ce chapitre (' + n + ' questions)'); btn.style.marginTop = LESSONS[c.id] ? '10px' : '20px';
  btn.onclick = () => startQuiz({ chapter:c.id }, c.title);
  m.append(btn);
  const nav = el('div', 'qnav');
  if (idx > 0) { const p = el('button', 'btn ghost', '‹ Précédent'); p.onclick = () => go({ name:'chapter', id:S.chapters[idx - 1].id, tab:view.tab }, false); nav.append(p); }
  if (idx < S.chapters.length - 1) { const nx = el('button', 'btn ghost', 'Suivant ›'); nx.onclick = () => go({ name:'chapter', id:S.chapters[idx + 1].id, tab:view.tab }, false); nav.append(nx); }
  m.append(nav);
}

// ---------- Réglages du quiz ----------
let setup = { chapter:'all', src:'all', n:20 };
function vSetup(m) {
  const S = subj(); setTop('S\'entraîner', false);
  m.append(el('h2', null, 'Composer un quiz'));
  m.append(el('p', 'sub', 'Chaque réponse est expliquée tout de suite, avec un lien vers le cours.'));
  const card = el('div', 'card stack');
  const group = (label, items, key) => {
    const w = el('div'); w.append(el('label', 'lbl', label));
    const ch = el('div', 'chips');
    items.forEach(([v, t]) => { const b = el('button', 'chip' + (setup[key] === v ? ' on' : ''), t); b.onclick = () => { setup[key] = v; render(); }; ch.append(b); });
    w.append(ch); return w;
  };
  if (!S.chapters.some(c => c.id === setup.chapter) && !(S.parts || []).some(P => 'part:' + P.id === setup.chapter)) setup.chapter = defChap();
  card.append(group('Chapitre', [['all', 'Tous']].concat((S.parts || []).map(P => ['part:' + P.id, P.label])).concat(S.chapters.map((c, i) => [c.id, (i + 1) + '. ' + c.title])), 'chapter'));
  card.append(group('Questions', [['all', 'Toutes'], ['only', 'QCM du prof'], ['new', 'Nouvelles']], 'src'));
  card.append(group('Nombre', [[10, '10'], [20, '20'], [40, '40'], [9999, 'Toutes']], 'n'));
  const pool = filterPool({ chapter:setup.chapter, prof:setup.src });
  const b = el('button', 'btn', 'Commencer (' + Math.min(pool.length, setup.n) + ' questions)');
  b.disabled = !pool.length;
  b.onclick = () => startQuiz({ chapter:setup.chapter, prof:setup.src, n:setup.n }, 'Entraînement');
  card.append(b);
  m.append(card);
}
function defChap() { return subj().focus ? 'part:' + subj().focus.id : 'all'; }
function negOn() { const sid = (typeof quiz !== 'undefined' && quiz && quiz.items && quiz.items.length) ? quiz.items[0].q.s : store.subject; const S = SUBJECTS.find(x => x.id === sid); return !!(S && S.negative); }
function penalty() { if (!negOn()) return 0; return device.penalty === undefined ? 0.5 : device.penalty; }
function fmtPts(x) { return String(Math.round(x * 100) / 100).replace('.', ','); }
function ptsOf(it) { if (it.q.t) return it.ok === true ? 1 : 0; if (it.pick === it.q.a) return 1; if (it.pick === -1 || it.pick === null) return 0; return -penalty(); }
const isGood = it => it.q.t ? it.ok === true : it.pick === it.q.a;
const isDone = it => it.q.t ? it.ok !== undefined : it.pick !== null;
const norm = t => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9%]+/g, ' ');
const STOP = new Set('les des une pour avec dans votre vous son sur par que qui est aux ses leur leurs plus etre faire tout tous entre comme sans'.split(' '));
function keysOf(item) {
  const head = norm(item.split(/[(:→]/)[0]);
  let w = head.split(' ').filter(x => x.length >= 4 && !STOP.has(x));
  if (!w.length) w = head.split(' ').filter(x => x.length >= 2 && !STOP.has(x));
  return w.map(x => x.slice(0, 5));
}
function autoMatch(items, typed) {
  const t = ' ' + norm(typed) + ' ';
  return items.map(it => { const k = keysOf(it); return k.length > 0 && k.some(x => t.includes(x)); });
}
function filterPool(o) {
  let p = qsOf(store.subject);
  if (o.chapter && o.chapter.startsWith('part:')) { const P = ((SUBJECTS.find(x => x.id === store.subject) || {}).parts || []).find(x => 'part:' + x.id === o.chapter); if (P) p = p.filter(q => P.chapters.includes(q.c)); }
  else if (o.chapter && o.chapter !== 'all') p = p.filter(q => q.c === o.chapter);
  if (o.prof === 'only') p = p.filter(q => q.prof);
  if (o.prof === 'new') p = p.filter(q => !q.prof);
  if (o.ids) p = p.filter(q => o.ids.includes(q.id));
  if (o.type === 'qcm') p = p.filter(q => !q.t);
  if (o.type === 'essay') p = p.filter(q => q.essay);
  if (o.fig) p = p.filter(q => q.fig);
  if (o.types) p = p.filter(q => o.types.includes(q.t));
  return p;
}

// ---------- Quiz ----------
let quiz = null;
function startQuiz(o, title) {
  let pool = filterPool(o);
  if (!pool.length) return;
  // Questions jamais réussies d'abord, puis le reste
  pool = shuffle(pool).sort((a, b) => (isMastered(a.id) ? 1 : 0) - (isMastered(b.id) ? 1 : 0));
  if (o.prof === 'only' && !o.n) pool = pool.slice().sort((a, b) => a.order - b.order);
  pool = pool.slice(0, o.n || pool.length);
  quiz = { title, exam:!!o.exam, items:pool.map(q => ({ q, order: (q.prof || (q.t && q.t !== 'multi')) ? q.o.map((_, i) => i) : shuffle(q.o.map((_, i) => i)), pick:null })), i:0 };
  go({ name:'quiz' });
}
function record(q, ok) { if (typeof ok !== 'boolean') return;
  const s = store.stats[q.id] || { ok:0, ko:0 };
  ok ? s.ok++ : s.ko++; s.last = ok; s.t = Date.now(); store.stats[q.id] = s; store.pending[q.id] = 1; save(); syncSoon();
}
function figOf(m, q) { if (q.fig && FIGS[q.fig]) { const f = el('div', 'fig'); f.innerHTML = FIGS[q.fig]; m.append(f); } if (q.code && !q.t) m.append(codeBlock(q.code)); }
function vQuiz(m) {
  const tt = quiz.items[quiz.i].q.t;
  if (tt === 'fill') return vFill(m); if (tt === 'diag') return vDiag(m); if (tt === 'sort') return vSort(m); if (tt === 'order') return vOrder(m); if (tt === 'type') return vType(m); if (tt === 'info') return vInfo(m);
  if (quiz.items[quiz.i].q.t === 'multi') return vMulti(m);
  if (quiz.items[quiz.i].q.t) return vCard(m);
  const it = quiz.items[quiz.i], q = it.q, answered = it.pick !== null, reveal = answered && !quiz.exam;
  setTop(quiz.title, true);
  const pr = el('div', 'prog'); const pi = el('i'); pi.style.width = (100 * quiz.i / quiz.items.length) + '%'; pr.append(pi); m.append(pr);
  const head = el('div', 'qhead');
  if (q.prof) head.append(el('span', 'pill prof', q.src)); else head.append(el('span', 'pill', chapterOf(q).title));
  head.append(el('span', 'count', (quiz.i + 1) + ' / ' + quiz.items.length));
  m.append(head);
  m.append(el('div', 'qtext', q.q)); figOf(m, q);
  const opts = el('div', 'opts');
  it.order.forEach((oi, k) => {
    const b = el('button', 'opt');
    const L = el('span', 'L', 'abcde'[k]); const T = el('span', 'T', q.o[oi]);
    b.append(L, T);
    if (reveal) {
      b.disabled = true;
      if (oi === q.a) b.classList.add('ok'); else if (oi === it.pick) b.classList.add('ko'); else b.classList.add('dim');
      if (q.notes && q.notes[oi]) T.append(el('span', 'note', q.notes[oi]));
    } else if (answered) { b.disabled = true; if (oi === it.pick) b.style.borderColor = 'var(--accent)'; }
    else b.onclick = () => { it.pick = oi; record(q, oi === q.a); render(); };
    opts.append(b);
  });
  m.append(opts);
  if (!answered && negOn()) { const sk = el('button', 'btn ghost skip', 'Je ne sais pas (0 point, pas de points négatifs)'); sk.onclick = () => { it.pick = -1; record(q, false); render(); }; m.append(sk); }
  else if (it.pick === -1) m.append(el('p', 'sub', quiz.exam ? 'Question passée : 0 point.' : ''));
  if (reveal) {
    const good = it.pick === q.a, skipped = it.pick === -1;
    const v = el('div', 'verdict ' + (good ? 'good' : 'bad'));
    v.append(el('h4', null, good ? 'Bonne réponse' + (negOn() ? ' · +1' : '') : skipped ? 'Question passée · 0 point' : 'Pas tout à fait' + (negOn() ? ' · −' + fmtPts(penalty()) : '')));
    if (!good) v.append(el('p', null, 'La bonne réponse est : « ' + q.o[q.a] + ' »'));
    v.append(el('p', null, q.e));
    const l = el('button', 'link', 'Revoir ce point dans le cours ›');
    l.onclick = () => go({ name:'chapter', id:q.c, tab:'simple', find:q.k || null });
    v.append(l);
    m.append(v);
  }
  const nav = el('div', 'qnav');
  if (quiz.i > 0) { const p = el('button', 'btn ghost', '‹'); p.style.flex = '0 0 64px'; p.onclick = () => { quiz.i--; render(); }; nav.append(p); }
  quizNav(m, nav, answered);
}
function quizNav(m, nav, answered) {
  const last = quiz.i === quiz.items.length - 1;
  const nx = el('button', 'btn', last ? 'Voir mon score' : (quiz.items[quiz.i].q.t === 'info' ? 'Continuer' : 'Question suivante'));
  nx.disabled = !answered;
  nx.onclick = () => { if (last) { if (quiz.lesson) { device.lessons = Object.assign({}, device.lessons, { [quiz.lesson]: true }); saveDevice(); } quiz.items = quiz.items.filter(x => x.q.t !== 'info'); history = history.filter(h => h.name !== 'quiz'); go({ name:'result' }, false); } else { quiz.i++; render(); window.scrollTo(0, 0); } };
  nav.append(nx); m.append(nav);
}
// Cartes « Citez… » et questions ouvertes
function vCard(m) {
  const it = quiz.items[quiz.i], q = it.q;
  setTop(quiz.title, true);
  const pr = el('div', 'prog'); const pi = el('i'); pi.style.width = (100 * quiz.i / quiz.items.length) + '%'; pr.append(pi); m.append(pr);
  const head = el('div', 'qhead');
  head.append(el('span', q.prof ? 'pill prof' : 'pill', q.prof ? q.src : chapterOf(q).title));
  head.append(el('span', 'count', (quiz.i + 1) + ' / ' + quiz.items.length));
  m.append(head);
  m.append(el('div', 'qtext', q.q)); figOf(m, q);
  if (q.essay) m.append(el('p', 'sub', 'Question ouverte sur 4 points : rédige une réponse structurée (définir, expliquer, illustrer, conclure), puis compare avec les éléments attendus.'));
  else if (q.t === 'list') m.append(el('p', 'sub', q.need >= q.o.length ? 'Il faut tout citer (' + q.need + ').' : 'Il faut en citer ' + q.need + ' (sur ' + q.o.length + ' possibles).'));
  const ta = el('textarea', 'answer'); ta.id = 'answer-' + quiz.i; ta.rows = 4;
  ta.placeholder = q.essay ? 'Rédige ta réponse ici (ou sur papier), en utilisant le vocabulaire du cours.' : 'Écris ta réponse ici (facultatif), ou réponds dans ta tête / sur papier.';
  if (q.essay) ta.rows = 8;
  ta.value = it.typed || ''; ta.oninput = () => { it.typed = ta.value; };
  if (it.revealed) ta.disabled = true;
  m.append(ta);
  const nav = el('div', 'qnav');
  if (!it.revealed) {
    const b = el('button', 'btn', 'Voir la réponse');
    b.onclick = () => { it.revealed = true; if (q.t === 'list') it.checks = autoMatch(q.o, it.typed); render(); };
    m.append(b);
    if (quiz.i > 0) { const p = el('button', 'btn ghost', '‹ Précédente'); p.onclick = () => { quiz.i--; render(); }; nav.append(p); m.append(nav); }
    return;
  }
  const box = el('div', 'card stack'); box.style.marginTop = '14px';
  if (q.t === 'list') {
    box.append(el('b', null, q.essay ? 'Coche les éléments attendus que tu as mis dans ta réponse :' : 'Coche ce que tu avais trouvé :'));
    q.o.forEach((txt, k) => {
      const lab = el('label', 'check' + (it.checks[k] ? ' on' : ''));
      const cb = el('input'); cb.type = 'checkbox'; cb.id = 'chk-' + quiz.i + '-' + k; cb.checked = !!it.checks[k];
      cb.onchange = () => { it.checks[k] = cb.checked; if (it.ok !== undefined) { it.ok = undefined; } render(); };
      lab.append(cb, el('span', null, txt)); box.append(lab);
    });
    const got = it.checks.filter(Boolean).length;
    const score = el('div', 'tally ' + (got >= q.need ? 'good' : 'bad'), got + ' / ' + q.need + (got >= q.need ? ' : réussi' : ' : il en manque ' + (q.need - got)));
    box.append(score);
    if (it.typed && it.typed.trim()) box.append(el('p', 'sub', 'J\'ai pré-coché ce qui ressemble à ta réponse. Corrige si besoin.'));
    if (it.ok === undefined) { it.ok = got >= q.need; record(q, it.ok); }
    if (q.essay && q.model) { const md = el('div', 'model'); md.append(el('h4', null, 'Exemple de réponse rédigée (4/4)')); md.append(el('p', null, q.model)); box.append(md); }
  } else {
    box.append(el('b', null, 'Réponse attendue :'));
    box.append(el('p', null, q.o[0]));
    const row = el('div', 'qnav'); row.style.marginTop = '4px';
    const y = el('button', 'btn' + (it.ok === true ? '' : ' ghost'), 'Je savais'), n = el('button', 'btn' + (it.ok === false ? '' : ' ghost'), 'Je ne savais pas');
    y.onclick = () => { it.ok = true; record(q, true); render(); }; n.onclick = () => { it.ok = false; record(q, false); render(); };
    row.append(y, n); box.append(row);
  }
  m.append(box);
  if (q.e) { const t = el('div', 'verdict good tipbox'); t.append(el('h4', null, 'Pour retenir')); t.append(el('p', null, q.e)); const l = el('button', 'link', 'Revoir dans le cours ›'); l.onclick = () => go({ name:'chapter', id:q.c, tab:'fiche' }); t.append(l); m.append(t); }
  if (quiz.i > 0) { const p = el('button', 'btn ghost', '‹'); p.style.flex = '0 0 64px'; p.onclick = () => { quiz.i--; render(); }; nav.append(p); }
  quizNav(m, nav, it.ok !== undefined);
}
function vResult(m) {
  setTop('Résultat', true);
  const tot = quiz.items.length, ok = quiz.items.filter(isGood).length;
  const c = el('div', 'card'); c.style.textAlign = 'center';
  c.append(el('div', 'score', ok + ' / ' + tot));
  const pct = Math.round(100 * ok / tot);
  c.append(el('p', 'sub', pct >= 80 ? 'Très bien, tu maîtrises.' : pct >= 50 ? 'Pas mal. Revois les explications ci-dessous.' : 'Relis l\'explication simple des chapitres concernés, puis réessaie.'));
  const hasSingle = negOn() && quiz.items.some(x => !x.q.t);
  if (hasSingle) {
    const pts = quiz.items.reduce((a, x) => a + ptsOf(x), 0);
    const nb = el('div', 'bareme');
    nb.append(el('b', null, 'Note avec points négatifs : ' + fmtPts(pts) + ' / ' + tot + '  (' + fmtPts(Math.max(0, pts) * 20 / tot) + ' / 20)'));
    nb.append(el('p', 'sub', '1 seule bonne réponse : +1 si juste, −' + fmtPts(penalty()) + ' si faux, 0 si « Je ne sais pas ». Réponses multiples : +1 si tout est juste, 0 sinon (jamais de points négatifs).'));
    const row = el('div', 'chips'); row.append(el('span', 'sub', 'Points perdus par erreur : '));
    [[0.25, '−0,25'], [1/3, '−0,33'], [0.5, '−0,5'], [1, '−1'], [0, 'aucun']].forEach(([v, t]) => { const b = el('button', 'chip' + (Math.abs(penalty() - v) < 1e-9 ? ' on' : ''), t); b.onclick = () => { device.penalty = v; saveDevice(); render(); }; row.append(b); });
    nb.append(row); c.append(nb);
  }
  const again = el('button', 'btn', 'Refaire seulement mes erreurs');
  const wrongIds = quiz.items.filter(x => !isGood(x)).map(x => x.q.id);
  again.disabled = !wrongIds.length;
  again.onclick = () => startQuiz({ ids:wrongIds }, 'Mes erreurs');
  c.append(again); m.append(c);
  const h = el('h2', null, 'Correction'); h.style.marginTop = '20px'; m.append(h);
  const st = el('div', 'stack');
  quiz.items.forEach((x, i) => {
    const good = isGood(x);
    const d = el('div', 'card');
    d.append(el('span', 'pill', (good ? '✓ ' : '✗ ') + 'Question ' + (i + 1)));
    d.append(el('p', null, x.q.q)); d.lastChild.style.fontWeight = '600'; if (x.q.code && !x.q.t) d.append(codeBlock(x.q.code));
    if (x.q.t) { d.append(answerBlock(x.q)); }
    else {
    if (x.pick === -1 || x.pick === null) { const p = el('p', null, 'Pas de réponse (0 point)'); p.style.color = 'var(--muted)'; d.append(p); }
    else if (!good) { const p = el('p', null, 'Ta réponse : ' + x.q.o[x.pick] + (negOn() ? ' (−' + fmtPts(penalty()) + ')' : '')); p.style.color = 'var(--ko)'; d.append(p); }
    const r = el('p', null, 'Bonne réponse : ' + x.q.o[x.q.a]); r.style.color = 'var(--ok)'; r.style.fontWeight = '600'; d.append(r);
    }
    d.append(el('p', null, x.q.e));
    if (!x.q.t && x.q.notes && !good && x.q.notes[x.pick]) d.append(el('p', 'sub', 'Pourquoi ton choix est faux : ' + x.q.notes[x.pick]));
    const l = el('button', 'link', 'Revoir dans le cours ›'); l.onclick = () => go({ name:'chapter', id:x.q.c, tab:'simple' }); d.append(l);
    st.append(d);
  });
  m.append(st);
}

// Questions à réponses multiples (une ou plusieurs bonnes réponses)
function vMulti(m) {
  const it = quiz.items[quiz.i], q = it.q, done = it.ok !== undefined, reveal = done && !quiz.exam;
  if (!it.sel) it.sel = q.o.map(() => false);
  setTop(quiz.title, true);
  const pr = el('div', 'prog'); const pi = el('i'); pi.style.width = (100 * quiz.i / quiz.items.length) + '%'; pr.append(pi); m.append(pr);
  const head = el('div', 'qhead');
  head.append(el('span', 'pill multi', 'Une ou plusieurs réponses'));
  head.append(el('span', 'count', (quiz.i + 1) + ' / ' + quiz.items.length));
  m.append(head);
  m.append(el('p', 'sub', chapterOf(q).title));
  m.append(el('div', 'qtext', q.q)); figOf(m, q);
  const opts = el('div', 'opts');
  it.order.forEach((oi, k) => {
    const b = el('button', 'opt mopt' + (it.sel[oi] ? ' picked' : ''));
    const L = el('span', 'L box', it.sel[oi] ? '✓' : ''); const T = el('span', 'T', q.o[oi]);
    b.append(L, T);
    const right = q.good.includes(oi);
    if (reveal) {
      b.disabled = true;
      if (right) b.classList.add('ok'); else if (it.sel[oi]) b.classList.add('ko'); else b.classList.add('dim');
      const tag = right ? (it.sel[oi] ? 'Vrai, bien coché' : 'Vrai : il fallait la cocher') : (it.sel[oi] ? 'Faux : il ne fallait pas la cocher' : 'Faux, bien laissée');
      const note = el('span', 'note'); note.append(el('b', null, tag)); if (q.notes && q.notes[oi]) note.append(document.createTextNode(' · ' + q.notes[oi])); T.append(note);
    } else if (done) b.disabled = true;
    else b.onclick = () => { it.sel[oi] = !it.sel[oi]; render(); };
    opts.append(b);
  });
  m.append(opts);
  const nav = el('div', 'qnav');
  if (!done) {
    const v = el('button', 'btn', 'Valider');
    v.disabled = !it.sel.some(Boolean);
    v.onclick = () => { it.ok = q.o.every((_, i) => it.sel[i] === q.good.includes(i)); record(q, it.ok); render(); };
    m.append(v);
    if (quiz.i > 0) { const p = el('button', 'btn ghost', '‹ Précédente'); p.onclick = () => { quiz.i--; render(); }; nav.append(p); m.append(nav); }
    return;
  }
  if (reveal) {
    const nGood = q.o.filter((_, i) => it.sel[i] === q.good.includes(i)).length;
    const vd = el('div', 'verdict ' + (it.ok ? 'good' : 'bad'));
    vd.append(el('h4', null, it.ok ? 'Tout juste' + (negOn() ? ' · +1' : '') : nGood + ' / ' + q.o.length + ' propositions bien traitées' + (negOn() ? ' · 0 point (pas de points négatifs)' : '')));
    vd.append(el('p', null, q.good.length === 1 ? 'Il n\'y avait qu\'une seule bonne réponse.' : 'Il y avait ' + q.good.length + ' bonnes réponses.'));
    vd.append(el('p', null, q.e));
    const l = el('button', 'link', 'Revoir ce point dans le cours ›'); l.onclick = () => go({ name:'chapter', id:q.c, tab:'simple' }); vd.append(l);
    m.append(vd);
  }
  if (quiz.i > 0) { const p = el('button', 'btn ghost', '‹'); p.style.flex = '0 0 64px'; p.onclick = () => { quiz.i--; render(); }; nav.append(p); }
  quizNav(m, nav, true);
}
function answerBlock(q) {
  if (q.t === 'fill') { let k = 0; return codeBlock(q.code.replace(/⟨(\d+)⟩/g, (_, i) => q.blanks[+i - 1].a), q); }
  if (q.t === 'order') return codeBlock(q.lines.join('\n'), q);
  if (q.t === 'diag') { const f = el('div', 'fig'); f.innerHTML = FIGS[q.fig]; return f; }
  if (q.t === 'sort') { const ul = el('ul', 'anslist'); q.items.forEach(x => ul.append(el('li', null, x.t + ' → ' + q.buckets[x.b]))); return ul; }
  if (q.t === 'type') { const w = el('div'); if (q.code) w.append(codeBlock(q.code.replace(/⟨1⟩/g, q.ans[0]))); else w.append(codeBlock(q.ans[0])); return w; }
  if (q.t === 'multi') { const ul = el('ul', 'anslist'); q.good.forEach(i => ul.append(el('li', null, q.o[i]))); const w = el('div'); w.append(el('span', 'sub', q.good.length === 1 ? 'Seule bonne réponse :' : 'Bonnes réponses :')); w.append(ul); return w; }
  if (q.t === 'open') { const p = el('p', null, '→ ' + q.o[0]); p.style.color = 'var(--ok)'; return p; }
  const ul = el('ul', 'anslist'); q.o.forEach(t => ul.append(el('li', null, t)));
  const w = el('div'); w.append(el('span', 'sub', 'À citer : ' + q.need + (q.need < q.o.length ? ' parmi ' + q.o.length : ''))); w.append(ul); return w;
}
// ---------- Erreurs ----------
function vErrors(m) {
  setTop('Mes erreurs', false);
  const wrong = qsOf(store.subject).filter(q => isWrong(q.id));
  m.append(el('h2', null, 'Questions à retravailler'));
  if (!wrong.length) { m.append(el('div', 'empty', 'Aucune erreur enregistrée. Lance un quiz : les questions ratées apparaîtront ici jusqu\'à ce que tu les réussisses.')); return; }
  const b = el('button', 'btn', 'Refaire ces ' + wrong.length + ' questions'); b.onclick = () => startQuiz({ ids:wrong.map(q => q.id) }, 'Mes erreurs');
  m.append(b);
  const st = el('div', 'stack'); st.style.marginTop = '14px';
  wrong.forEach(q => {
    const d = el('div', 'card');
    d.append(el('span', q.prof ? 'pill prof' : 'pill', q.prof ? q.src : chapterOf(q).title));
    const p = el('p', null, q.q); p.style.fontWeight = '600'; d.append(p);
    if (q.t) d.append(answerBlock(q)); else { const r = el('p', null, '→ ' + q.o[q.a]); r.style.color = 'var(--ok)'; d.append(r); }
    d.append(el('p', 'sub', q.e));
    st.append(d);
  });
  m.append(st);
  const reset = el('button', 'btn ghost', 'Remettre ma progression à zéro (' + subj().short + ')'); reset.style.marginTop = '20px';
  let armed = false;
  reset.onclick = () => {
    if (!armed) { armed = true; reset.textContent = 'Appuie encore pour confirmer'; return; }
    qsOf(store.subject).forEach(q => { if (store.stats[q.id]) { store.stats[q.id] = { ok:0, ko:0, last:null, t:Date.now() }; store.pending[q.id] = 1; } }); save(); syncSoon(); render();
  };
  m.append(reset);
}

// ---------- Synchronisation ----------
let syncTimer = null, syncing = false;
function syncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 1500); }
async function sync() {
  if (syncing || !device.user || !Cloud.enabled() || !Cloud.online()) return;
  const ids = Object.keys(store.pending); if (!ids.length) return;
  syncing = true;
  const rows = ids.filter(id => store.stats[id]).map(id => { const s = store.stats[id]; return { qid:id, ok:s.ok || 0, ko:s.ko || 0, last:s.last == null ? null : s.last, updated_at:new Date(s.t || Date.now()).toISOString() }; });
  const done = await Cloud.pushProgress(device.user.id, rows);
  if (done) { ids.forEach(id => delete store.pending[id]); save(); }
  syncing = false;
}
async function pull() {
  if (!device.user || !Cloud.enabled() || !Cloud.online()) return;
  const rows = await Cloud.pullProgress(device.user.id); if (!rows) return;
  rows.forEach(r => { const t = Date.parse(r.updated_at) || 0, l = store.stats[r.qid]; if (!l || (l.t || 0) < t) { store.stats[r.qid] = { ok:r.ok, ko:r.ko, last:r.last, t }; delete store.pending[r.qid]; } });
  save(); sync();
}
async function refreshShared() {
  if (!Cloud.enabled() || !Cloud.online()) return;
  const [ex, pk] = await Promise.all([Cloud.exams(), Cloud.packs(false)]);
  let changed = false;
  if (ex) { device.exams = ex; changed = true; }
  if (pk && JSON.stringify(pk.map(p => [p.id, p.created_at])) !== JSON.stringify((device.packs || []).map(p => [p.id, p.created_at]))) { device.packs = pk; saveDevice(); location.reload(); return; }
  if (changed) { saveDevice(); if (['home','admin'].includes(view.name)) render(); }
}
async function setUserFromSession(s) {
  if (!s) return;
  const p = await Cloud.profile(s.user.id);
  const name = p.name || (s.user.user_metadata && s.user.user_metadata.display_name) || s.user.email.split('@')[0];
  const changedUser = !device.user || device.user.id !== s.user.id;
  device.user = { id:s.user.id, email:s.user.email, name, admin:p.admin }; device.guest = false; saveDevice();
  if (changedUser) loadStore();
  await pull();
}

// ---------- Compte ----------
function vAuth(m) {
  setTop('Révisions', false);
  const mode = view.mode || 'login';
  if (mode === 'forgot' || mode === 'newpass') return vPassword(m, mode);
  const c = el('div', 'card stack authcard');
  c.append(el('h2', null, mode === 'login' ? 'Connexion' : 'Créer un compte'));
  c.append(el('p', 'sub', 'Ton compte garde ta progression et la synchronise entre ton téléphone et ton ordinateur.'));
  const f = el('form', 'stack');
  const field = (id, label, type, ac) => { const w = el('div'); const l = el('label', 'lbl', label); l.htmlFor = id; const i = el('input', 'inp'); i.id = id; i.type = type; i.autocomplete = ac; i.required = true; w.append(l, i); f.append(w); return i; };
  const name = mode === 'signup' ? field('su-name', 'Prénom', 'text', 'given-name') : null;
  const email = field(mode + '-email', 'E-mail', 'email', 'email');
  const pass = field(mode + '-pass', 'Mot de passe (6 caractères minimum)', 'password', mode === 'login' ? 'current-password' : 'new-password');
  const msg = el('p', 'formmsg'); msg.hidden = true;
  const sub = el('button', 'btn', mode === 'login' ? 'Se connecter' : 'Créer mon compte'); sub.type = 'submit';
  f.append(msg, sub);
  f.onsubmit = async (ev) => {
    ev.preventDefault(); msg.hidden = true; sub.disabled = true; sub.textContent = 'Un instant…';
    try {
      if (mode === 'signup') {
        const d = await Cloud.signUp(email.value.trim(), pass.value, name.value.trim());
        if (!d.session) { msg.className = 'formmsg good'; msg.textContent = 'Compte créé. Ouvre l\'e-mail de confirmation reçu, puis reviens te connecter.'; msg.hidden = false; sub.disabled = false; sub.textContent = 'Créer mon compte'; view.mode = 'login'; return; }
        await setUserFromSession(d.session);
      } else { const d = await Cloud.signIn(email.value.trim(), pass.value); await setUserFromSession(d.session); }
      history = []; go({ name:'home' }, false); refreshShared();
    } catch (e) { msg.className = 'formmsg bad'; msg.textContent = fmtErr(e); msg.hidden = false; sub.disabled = false; sub.textContent = mode === 'login' ? 'Se connecter' : 'Créer mon compte'; }
  };
  c.append(f);
  if (mode === 'login') { const fg = el('button', 'link', 'Mot de passe oublié ?'); fg.onclick = () => { view.mode = 'forgot'; render(); }; c.append(fg); }
  const sw = el('button', 'link', mode === 'login' ? 'Pas encore de compte ? Créer un compte' : 'Déjà un compte ? Se connecter');
  sw.onclick = () => { view.mode = mode === 'login' ? 'signup' : 'login'; render(); };
  c.append(sw);
  m.append(c);
  const g = el('button', 'btn ghost', 'Continuer sans compte'); g.style.marginTop = '12px';
  g.onclick = () => { device.guest = true; saveDevice(); history = []; go({ name:'home' }, false); };
  m.append(g);
  m.append(el('p', 'sub center', 'Sans compte, ta progression reste seulement sur cet appareil.'));
}
function vPassword(m, mode) {
  const c = el('div', 'card stack authcard');
  c.append(el('h2', null, mode === 'forgot' ? 'Mot de passe oublié' : 'Nouveau mot de passe'));
  c.append(el('p', 'sub', mode === 'forgot' ? 'Entre ton e-mail : tu vas recevoir un lien pour choisir un nouveau mot de passe.' : 'Choisis ton nouveau mot de passe (6 caractères minimum).'));
  const f = el('form', 'stack');
  const i = el('input', 'inp'); i.id = mode === 'forgot' ? 'fg-email' : 'np-pass'; i.type = mode === 'forgot' ? 'email' : 'password'; i.autocomplete = mode === 'forgot' ? 'email' : 'new-password'; i.required = true;
  const l = el('label', 'lbl', mode === 'forgot' ? 'E-mail' : 'Nouveau mot de passe'); l.htmlFor = i.id;
  const msg = el('p', 'formmsg'); msg.hidden = true;
  const btn = el('button', 'btn', mode === 'forgot' ? 'Envoyer le lien' : 'Enregistrer'); btn.type = 'submit';
  f.append(l, i, msg, btn);
  f.onsubmit = async ev => {
    ev.preventDefault(); msg.hidden = true; btn.disabled = true;
    try {
      if (mode === 'forgot') { await Cloud.resetPassword(i.value.trim()); msg.className = 'formmsg good'; msg.textContent = 'E-mail envoyé. Ouvre le lien qu\'il contient (regarde aussi les spams).'; msg.hidden = false; }
      else { await Cloud.updatePassword(i.value); const s = await Cloud.session(); if (s) await setUserFromSession(s); history = []; go({ name:'home' }, false); return; }
    } catch (e) { msg.className = 'formmsg bad'; msg.textContent = fmtErr(e); msg.hidden = false; }
    btn.disabled = false;
  };
  c.append(f);
  const back = el('button', 'link', 'Retour à la connexion'); back.onclick = () => { view.mode = 'login'; render(); }; c.append(back);
  m.append(c);
}
function vAccount(m) {
  setTop('Mon compte', false);
  const c = el('div', 'card stack');
  if (device.user) {
    c.append(el('h2', null, device.user.name));
    c.append(el('p', 'sub', device.user.email + (device.user.admin ? ' · administratrice' : '')));
    const pend = Object.keys(store.pending).length;
    c.append(el('p', 'sub', !Cloud.online() ? 'Hors ligne : ta progression sera envoyée au retour du réseau.' : pend ? pend + ' réponse(s) en attente d\'envoi…' : 'Progression synchronisée.'));
    if (device.user.admin) { const a = el('button', 'btn', 'Espace admin'); a.onclick = () => go({ name:'admin', tab:'exams' }); c.append(a); }
    const o = el('button', 'btn ghost', 'Se déconnecter');
    o.onclick = async () => { await sync(); await Cloud.signOut(); device.user = null; device.guest = false; saveDevice(); loadStore(); history = []; go({ name: Cloud.enabled() ? 'auth' : 'home' }, false); };
    c.append(o);
  } else {
    c.append(el('h2', null, 'Mode invité'));
    c.append(el('p', 'sub', 'Ta progression est enregistrée sur cet appareil uniquement.'));
    if (Cloud.enabled()) { const b = el('button', 'btn', 'Se connecter ou créer un compte'); b.onclick = () => go({ name:'auth', mode:'login' }, false); c.append(b); }
    else c.append(el('p', 'sub', 'Les comptes ne sont pas encore activés dans cette version.'));
  }
  m.append(c);
  m.append(el('h3', 'sect', 'Ma progression'));
  const st = el('div', 'stack');
  SUBJECTS.forEach(S => { const p = subjectProgress(S); const r = el('button', 'row'); r.innerHTML = '<div class="n"></div><div class="t"><b></b><span></span><div class="bar dk"><i></i></div></div><div class="chev">›</div>'; if (S.color) r.style.setProperty('--accent', S.color); r.classList.add('s-' + S.id); r.querySelector('.n').textContent = p.pct + '%'; r.querySelector('b').textContent = S.name; r.querySelector('span').textContent = p.done + ' / ' + p.total + ' questions réussies'; r.querySelector('.bar i').style.width = p.pct + '%'; r.onclick = () => chooseSubject(S.id); st.append(r); });
  m.append(st);
}

// ---------- Bibliothèque de cours ----------
let libRows = null; // cache de la liste (remis à null après un ajout / une suppression)
function saveBlob(blob, name) { const a = document.createElement('a'); const u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
function chapterTitles(sid, ids) { const S = SUBJECTS.find(s => s.id === sid); if (!S) return []; return (ids || []).map(id => { const c = S.chapters.find(x => x.id === id); return c && c.title; }).filter(Boolean); }
function libraryNeedsLogin(m) {
  if (!Cloud.enabled()) { m.append(el('div', 'empty', 'Les comptes ne sont pas activés dans cette version.')); return true; }
  if (!device.user) {
    m.append(el('div', 'empty', 'Connecte-toi pour accéder à la bibliothèque de la classe.'));
    const b = el('button', 'btn', 'Se connecter ou créer un compte'); b.onclick = () => go({ name:'auth', mode:'login' }, false); m.append(b); return true;
  }
  if (!Cloud.online()) { m.append(el('p', 'formmsg bad', 'Hors ligne : la bibliothèque a besoin d\'internet.')); return true; }
  return false;
}
function vLibrary(m) {
  setTop('Bibliothèque', true);
  if (libraryNeedsLogin(m)) return;
  const filter = view.subject || subj().id;
  m.append(el('h2', null, 'Bibliothèque de la classe'));
  m.append(el('p', 'sub', 'Les fichiers de cours ajoutés par les élèves de la promo. Ajoute les tiens pour que tout le monde en profite.'));
  const chips = el('div', 'chips'); chips.style.marginBottom = '14px';
  [{ id:'all', short:'Toutes' }].concat(SUBJECTS).forEach(S => { const b = el('button', 'chip' + (filter === S.id ? ' on' : ''), S.short); b.onclick = () => { view.subject = S.id; render(); }; chips.append(b); });
  m.append(chips);
  const actions = el('div', 'stack');
  const addWrap = el('div');
  const add = el('button', 'btn ghost', 'Ajouter un fichier');
  add.onclick = () => { if (addWrap.firstChild) { addWrap.innerHTML = ''; return; } addWrap.append(libraryUploadForm(filter === 'all' ? subj().id : filter, () => { libRows = null; render(); })); };
  const pack = el('button', 'btn', filter === 'all' ? 'Pack IA : choisis une matière' : 'Pack IA (ZIP + prompt)');
  pack.disabled = filter === 'all';
  pack.onclick = async () => {
    msg.hidden = true; pack.disabled = true; const old = pack.textContent; pack.textContent = 'Préparation…';
    try {
      const rows = (libRows || await Cloud.libraryList() || []).filter(r => r.subject === filter);
      const res = await buildPack(filter, rows, (i, n) => { pack.textContent = n ? 'Préparation… (' + i + '/' + n + ')' : 'Préparation…'; });
      saveBlob(res.blob, res.filename);
      showPromptModal('Pack IA : ' + (SUBJECTS.find(s => s.id === filter) || {}).name, res.prompt);
    } catch (e) { msg.show(e.message || fmtErr(e)); }
    pack.disabled = false; pack.textContent = old;
  };
  actions.append(add, addWrap, pack);
  m.append(actions);
  const msg = msgBox(); msg.style.marginTop = '12px'; m.append(msg);
  const list = el('div', 'stack'); list.style.marginTop = '14px'; list.append(el('p', 'sub', 'Chargement…')); m.append(list);
  const show = rows => {
    list.innerHTML = '';
    const mine = rows.filter(r => filter === 'all' || r.subject === filter);
    if (!mine.length) { list.append(el('div', 'empty', 'Aucun fichier pour cette matière. Sois le premier à en ajouter !')); return; }
    mine.forEach(r => list.append(libraryRow(r, filter === 'all', msg)));
  };
  if (libRows) show(libRows);
  else Cloud.libraryList().then(rows => {
    if (!rows) { list.innerHTML = ''; list.append(el('p', 'formmsg bad', 'Impossible de charger la bibliothèque : ' + (Cloud.lastError() || 'pas de connexion') + '. Si le message parle de « permission denied », exécute supabase/library.sql dans Supabase.')); return; }
    libRows = rows; show(rows);
  });
}
// ---- Pack IA : ZIP (prompt + cours officiels + fichiers de la matière) et popup du prompt ----
async function buildPack(subjectId, rows, onProgress) {
  const S = SUBJECTS.find(s => s.id === subjectId);
  if (!S) throw new Error('Matière inconnue.');
  if (!window.JSZip) throw new Error('Le module ZIP n\'est pas chargé : recharge l\'app.');
  const slug = Library.safeFileName(S.name).replace(/\.[A-Za-z0-9]+$/, '') || 'matiere';
  const prompt = Library.buildPrompt(S.name, rows.length);
  const zip = new JSZip();
  zip.file('PROMPT.md', prompt + '\n');
  zip.file('cours_officiels_' + slug + '.md', Library.officialMd(S, { simple: SIMPLE, questions: qsOf(S.id) }));
  const taken = new Set();
  for (let i = 0; i < rows.length; i++) {
    onProgress && onProgress(i, rows.length);
    let blob;
    try { blob = await Cloud.libraryDownload(rows[i].file_path); } catch (e) { throw new Error('Impossible de récupérer « ' + rows[i].file_name + ' » : ' + fmtErr(e)); }
    zip.file('fichiers/' + Library.uniqueName(Library.safeFileName(rows[i].file_name), taken), blob);
  }
  onProgress && onProgress(rows.length, rows.length);
  return { blob: await zip.generateAsync({ type: 'blob' }), filename: 'pack-ia-' + slug + '.zip', prompt };
}
function showPromptModal(title, prompt) {
  const close = () => { document.removeEventListener('keydown', onKey); ov.remove(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  const ov = el('div', 'modal-ov'); ov.onclick = e => { if (e.target === ov) close(); };
  const box = el('div', 'modal card stack'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  box.append(el('h2', null, title));
  box.append(el('p', 'sub', 'Le ZIP est téléchargé. Décompresse-le, envoie son contenu à ton IA, puis colle ce prompt.'));
  const ta = el('textarea', 'inp'); ta.readOnly = true; ta.value = prompt; ta.rows = 12; box.append(ta);
  const cp = el('button', 'btn', 'Copier le prompt');
  cp.onclick = async () => {
    try { await navigator.clipboard.writeText(prompt); } catch (e) { ta.focus(); ta.select(); try { document.execCommand('copy'); } catch (e2) {} }
    cp.textContent = 'Copié !'; setTimeout(() => { cp.textContent = 'Copier le prompt'; }, 2000);
  };
  const cl = el('button', 'btn ghost', 'Fermer'); cl.onclick = close;
  box.append(cp, cl); ov.append(box); document.body.append(ov); document.addEventListener('keydown', onKey);
}
function libraryRow(r, showSubject, msg) {
  const d = el('div', 'card arow'); const t = el('div', 't');
  t.append(el('b', null, r.title));
  const S = SUBJECTS.find(s => s.id === r.subject);
  const chs = chapterTitles(r.subject, r.chapters);
  const where = [showSubject ? (S ? S.name : r.subject) : null, chs.length ? chs.join(', ') : null].filter(Boolean).join(' · ');
  if (where) t.append(el('span', 'sub block', where));
  t.append(el('span', 'sub block', [r.uploader_name || 'Anonyme', new Date(r.created_at).toLocaleDateString('fr-FR'), Library.fmtSize(r.size)].join(' · ')));
  const btns = el('div', 'btnrow');
  const dl = el('button', 'btn small', 'Télécharger');
  dl.onclick = async () => {
    dl.disabled = true; msg.hidden = true;
    try { saveBlob(await Cloud.libraryDownload(r.file_path), r.file_name); } catch (e) { msg.show('Téléchargement impossible : ' + fmtErr(e)); }
    dl.disabled = false;
  };
  btns.append(dl);
  if (device.user && (device.user.admin || r.uploader_id === device.user.id)) {
    const x = el('button', 'btn ghost small', 'Supprimer'); let armed = false;
    x.onclick = async () => {
      if (!armed) { armed = true; x.textContent = 'Confirmer'; return; }
      x.disabled = true;
      try { await Cloud.libraryDelete(r); libRows = null; render(); } catch (e) { x.disabled = false; msg.show('Suppression impossible : ' + fmtErr(e)); }
    };
    btns.append(x);
  }
  d.append(t, btns);
  return d;
}
function libraryUploadForm(subjectId, onDone) {
  const f = el('div', 'card stack'); f.style.marginTop = '12px';
  const fl = el('label', 'lbl', 'Fichier'); const file = el('input', 'inp'); file.type = 'file'; file.id = 'lib-file'; fl.htmlFor = 'lib-file';
  file.accept = Object.keys(Library.EXT_MIME).map(e => '.' + e).join(',');
  const tl = el('label', 'lbl', 'Titre'); const title = el('input', 'inp'); title.id = 'lib-title'; tl.htmlFor = 'lib-title'; title.placeholder = 'Ex. Cours 3 : lois usuelles';
  const sl = el('label', 'lbl', 'Matière (obligatoire)'); const sel = el('select', 'inp'); sel.id = 'lib-subject'; sl.htmlFor = 'lib-subject';
  SUBJECTS.forEach(S => { const o = el('option', null, S.name); o.value = S.id; if (S.id === subjectId) o.selected = true; sel.append(o); });
  const cl = el('label', 'lbl', 'Chapitres concernés (facultatif)'); const chaps = el('div', 'chips');
  const picked = new Set();
  const paint = () => {
    chaps.innerHTML = ''; picked.clear();
    const S = SUBJECTS.find(s => s.id === sel.value);
    (S ? S.chapters : []).forEach(c => { const b = el('button', 'chip', c.title); b.type = 'button'; b.onclick = () => { if (picked.has(c.id)) picked.delete(c.id); else picked.add(c.id); b.classList.toggle('on', picked.has(c.id)); }; chaps.append(b); });
  };
  sel.onchange = paint; paint();
  let touched = false; title.oninput = () => { touched = true; };
  file.onchange = () => { if (!touched && file.files[0]) title.value = file.files[0].name.replace(/\.[^.]+$/, ''); };
  const msg = msgBox(); const go_ = el('button', 'btn', 'Envoyer');
  go_.onclick = async () => {
    msg.hidden = true;
    const fi = file.files[0]; const v = Library.validateUpload(fi);
    if (!v.ok) { msg.show(v.error); return; }
    if (!sel.value) { msg.show('Choisis la matière.'); return; }
    go_.disabled = true; go_.textContent = 'Envoi…';
    try {
      await Cloud.libraryUpload(fi, { subject: sel.value, chapters: [...picked], title: title.value.trim() || fi.name, mime: v.mime, uploaderName: device.user.name });
      msg.show('Fichier ajouté, merci !', true); setTimeout(onDone, 600);
    } catch (e) { go_.disabled = false; go_.textContent = 'Envoyer'; msg.show('Envoi impossible : ' + fmtErr(e)); }
  };
  f.append(fl, file, tl, title, sl, sel, cl, chaps, msg, go_);
  return f;
}

// ---------- Admin ----------
function vAdmin(m) {
  setTop('Espace admin', true);
  if (!device.user || !device.user.admin) { m.append(el('div', 'empty', 'Réservé à l\'administratrice.')); return; }
  if (!Cloud.online()) m.append(el('p', 'formmsg bad', 'Hors ligne : l\'espace admin a besoin d\'internet.'));
  const tabs = el('div', 'ctabs');
  [['exams', 'Examens'], ['content', 'Contenu'], ['members', 'Membres']].forEach(([k, t]) => { const b = el('button', view.tab === k ? 'on' : '', t); b.onclick = () => { view.tab = k; render(); }; tabs.append(b); });
  m.append(tabs);
  ({ exams:adminExams, content:adminContent, members:adminMembers })[view.tab || 'exams'](m);
}
function msgBox() { const p = el('p', 'formmsg'); p.hidden = true; p.show = (t, good) => { p.textContent = t; p.className = 'formmsg ' + (good ? 'good' : 'bad'); p.hidden = false; }; return p; }
function subjDatalist() { let d = document.getElementById('subj-names'); if (d) d.remove(); d = el('datalist'); d.id = 'subj-names'; SUBJECTS.forEach(S => { const o = el('option'); o.value = S.name; d.append(o); }); return d; }
function subjectKey(name) { const S = subjectFor(name); return S ? S.id : name.trim(); }
const EXAM_G = new RegExp('(examen|exam\\b|contr[oô]le|partiel|\\bds\\b|\\bcc\\b|[ée]valuation|\\bqcm\\b|\\btest\\b|soutenance|\\boral\\b|rattrapage|interro|terminal|final|finale|blanc)', 'gi');
function cleanSubject(title) {
  let t = (title || '').replace(EXAM_G, ' ').replace(/(^|\s)(\d+\s*(er|re|e|ème|eme|ᵉ|ère)?|n°\s*\d+)(?=\s|$|[-–—:·|,])/gi, ' ');
  t = t.replace(/\s+/g, ' ').replace(/^[\s\-–—:·|,\/()]+|[\s\-–—:·|,\/()]+$/g, '').replace(/^(de|du|des|d'|en|sur)\s+/i, '').trim();
  return t || (title || '').trim();
}
function adminExams(m) {
  const f = el('form', 'card stack');
  f.append(el('b', null, 'Ajouter un examen'));
  const sel = el('input', 'inp'); sel.id = 'ex-subject'; sel.required = true; sel.setAttribute('list', 'subj-names'); sel.placeholder = 'Nom de la matière'; sel.value = subj().name;
  f.append(subjDatalist());
  const title = el('input', 'inp'); title.id = 'ex-title'; title.placeholder = 'Ex. : 2ᵉ contrôle, partiel…'; title.required = true;
  const date = el('input', 'inp'); date.id = 'ex-date'; date.type = 'date'; date.required = true;
  const det = el('input', 'inp'); det.id = 'ex-details'; det.placeholder = 'Détails (chapitres, salle, durée…) — facultatif';
  [['Matière', sel], ['Intitulé', title], ['Date', date], ['Détails', det]].forEach(([l, i]) => { const w = el('div'); const lab = el('label', 'lbl', l); lab.htmlFor = i.id; w.append(lab, i); f.append(w); });
  const msg = msgBox(); const b = el('button', 'btn', 'Ajouter'); b.type = 'submit'; f.append(msg, b);
  f.onsubmit = async ev => { ev.preventDefault(); b.disabled = true; try { await Cloud.addExam({ subject:subjectKey(sel.value), title:title.value.trim(), exam_date:date.value, details:det.value.trim() || null }); await refreshShared(); render(); } catch (e) { msg.show(fmtErr(e)); b.disabled = false; } };
  m.append(f);
  m.append(calendarImport());
  m.append(el('h3', 'sect', 'Examens enregistrés'));
  const list = (device.exams || []).slice().sort((a, b) => a.exam_date.localeCompare(b.exam_date));
  if (!list.length) m.append(el('p', 'sub', 'Aucun examen.'));
  const st = el('div', 'stack');
  list.forEach(e => { const d = el('div', 'card arow'); const S = subjectFor(e.subject); const t = el('div', 't'); t.append(el('b', null, examSubjectName(e))); t.append(el('span', 'sub', e.title + ' · ' + frDate(e.exam_date) + (daysUntil(e.exam_date) < 0 ? ' (passé)' : ''))); if (!hasContent(S) && daysUntil(e.exam_date) >= 0) t.append(el('span', 'pill warn', 'Pas de contenu : envoie les cours à Claude')); const x = el('button', 'btn ghost small', 'Supprimer'); let armed = false; x.onclick = async () => { if (!armed) { armed = true; x.textContent = 'Confirmer'; return; } try { await Cloud.delExam(e.id); await refreshShared(); render(); } catch (er) { x.textContent = 'Erreur'; } }; d.append(t, x); st.append(d); });
  m.append(st);
}
const GRANT_HINT = 'Si le message parle de « permission denied », exécute le fichier supabase/grants.sql dans Supabase.';
// ----- Import de calendrier (.ics) -----
const EXAM_RE = /(examen|exam\b|contr[oô]le|partiel|\bds\b|\bcc\b|[ée]valuation|\bqcm\b|\btest\b|soutenance|\boral\b|rattrapage|interro)/i;
const SUBJ_HINTS = { proba:['proba','probabil','smuage02','statist','outils math','maths'], ng:['angular','mean','smuage07','web'], comm:['communication','comm ','business','comm4','prise de parole'], java:['programmation avanc','prog avanc','prog. avanc','java','introspection','réflexivité'], msi:['management du num','management des si','management si','numérique et si','systèmes d\'information','infogérance','msi'] };
function parseICS(text) {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const evs = []; let cur = null;
  const unesc = v => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  lines.forEach(l => {
    if (l === 'BEGIN:VEVENT') cur = {};
    else if (l === 'END:VEVENT') { if (cur && cur.start) evs.push(cur); cur = null; }
    else if (cur) {
      const i = l.indexOf(':'); if (i < 0) return;
      const key = l.slice(0, i).split(';')[0].toUpperCase(), val = l.slice(i + 1);
      if (key === 'SUMMARY') cur.title = unesc(val);
      else if (key === 'DESCRIPTION') cur.desc = unesc(val);
      else if (key === 'LOCATION') cur.loc = unesc(val);
      else if (key === 'DTSTART') {
        const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?(Z)?/);
        if (m) { let d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0))); if (!m[6]) d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
          cur.start = d; cur.allDay = !m[4]; }
      }
    }
  });
  return evs;
}
function guessSubject(txt) {
  const t = ' ' + norm(txt) + ' '; let best = null, score = 0;
  SUBJECTS.forEach(S => { const keys = (SUBJ_HINTS[S.id] || []).concat([S.name, S.short, S.code].filter(Boolean).map(x => norm(x).trim())); const sc = keys.filter(k => k && t.includes(norm(k))).length; if (sc > score) { score = sc; best = S.id; } });
  return best;
}
function calendarImport() {
  const box = el('div', 'card stack'); box.style.marginTop = '12px';
  box.append(el('b', null, 'Importer un calendrier'));
  box.append(el('p', 'sub', 'Choisis le fichier .ics de ton emploi du temps (export Google Agenda, Apple Calendrier, ENT…). Les événements qui ressemblent à un examen (examen, contrôle, partiel, DS, QCM, oral…) sont proposés : coche ceux à ajouter.'));
  const inp = el('input', 'inp'); inp.type = 'file'; inp.accept = '.ics,text/calendar'; inp.id = 'ics-file';
  const allChk = el('label', 'check'); const allCb = el('input'); allCb.type = 'checkbox'; allCb.id = 'ics-all'; allChk.append(allCb, el('span', null, 'Afficher aussi les événements qui ne ressemblent pas à un examen'));
  const list = el('div', 'stack'); const msg = msgBox(); const add = el('button', 'btn', 'Ajouter les examens cochés'); add.hidden = true;
  let evs = [];
  const draw = () => {
    list.innerHTML = ''; const now = new Date(); now.setHours(0,0,0,0);
    const shown = evs.filter(e => e.start >= now && (allCb.checked || e.isExam));
    if (!shown.length) { list.append(el('p', 'sub', evs.length ? 'Aucun examen à venir trouvé dans ce calendrier.' : '')); add.hidden = true; return; }
    shown.forEach((e, k) => {
      const row = el('div', 'icsrow' + (e.sel ? ' on' : ''));
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!e.sel; cb.id = 'ics-' + k; cb.onchange = () => { e.sel = cb.checked; row.classList.toggle('on', cb.checked); };
      const t = el('div', 't'); t.append(el('b', null, e.title || 'Sans titre'));
      t.append(el('span', 'sub', e.start.toLocaleDateString('fr-FR', { weekday:'short', day:'numeric', month:'short' }) + (e.allDay ? '' : ' · ' + e.start.toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' })) + (e.loc ? ' · ' + e.loc : '')));
      const sel = el('input', 'inp small'); sel.id = 'ics-s-' + k; sel.setAttribute('list', 'subj-names'); sel.placeholder = 'Matière'; sel.value = e.subjName;
      sel.oninput = () => { e.subjName = sel.value; hint.textContent = hasContent(subjectFor(sel.value)) ? '' : 'Pas encore de contenu pour cette matière'; };
      const hint = el('span', 'pill warn', hasContent(subjectFor(e.subjName)) ? '' : 'Pas encore de contenu pour cette matière'); t.append(hint);
      row.append(cb, t, sel); list.append(row);
    });
    add.hidden = false;
  };
  inp.onchange = async () => {
    msg.hidden = true; const f = inp.files[0]; if (!f) return;
    try { evs = parseICS(await f.text()); } catch (er) { msg.show('Fichier illisible.'); return; }
    if (!evs.length) { msg.show('Aucun événement trouvé : est-ce bien un fichier .ics ?'); return; }
    const known = new Set((device.exams || []).map(x => x.subject + '|' + x.exam_date + '|' + x.title));
    evs.forEach(e => { const txt = [e.title, e.desc, e.loc].join(' '); e.isExam = EXAM_RE.test(txt); const g = guessSubject(txt); const S = g && SUBJECTS.find(x => x.id === g); e.subjName = S ? S.name : cleanSubject(e.title); e.sel = e.isExam; e.dup = known.has(subjectKey(e.subjName) + '|' + ymd(e.start) + '|' + e.title); if (e.dup) e.sel = false; });
    msg.show(evs.length + ' événements lus, ' + evs.filter(e => e.isExam).length + ' ressemblent à des examens.', true);
    draw();
  };
  allCb.onchange = draw;
  add.onclick = async () => {
    const pick = evs.filter(e => e.sel);
    if (!pick.length) { msg2.show('Coche au moins un examen.'); return; }
    if (pick.some(e => !(e.subjName || '').trim())) { msg2.show('Indique la matière de chaque examen coché.'); return; }
    add.disabled = true; let n = 0;
    try {
      for (const e of pick) { await Cloud.addExam({ subject:subjectKey(e.subjName), title:e.title || 'Examen', exam_date:ymd(e.start), details:[e.allDay ? '' : e.start.toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' }), e.loc].filter(Boolean).join(' · ') || null }); n++; }
      await refreshShared(); msg2.show(n + ' examen(s) ajouté(s) : ils sont sur l\'accueil.', true); evs.forEach(e => { if (e.sel) { e.sel = false; e.dup = true; } }); draw();
    } catch (er) { msg2.show('Échec : ' + fmtErr(er)); }
    add.disabled = false;
  };
  const msg2 = msgBox();
  add.addEventListener('click', () => { msg2.hidden = true; });
  box.append(subjDatalist(), inp, allChk, msg, list, add, msg2);
  return box;
}
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

async function adminContent(m) {
  const how = el('div', 'card stack');
  how.innerHTML = '<b>Ajouter un cours</b><ol class="steps"><li>Envoie tes fichiers de cours (Word, PDF, photos) et les QCM du prof à Claude, dans ta conversation de révision.</li><li>Claude rédige les explications, les fiches et les questions, et les ajoute directement à l\'app (ou te renvoie un fichier <b>pack .json</b>).</li><li>Si tu reçois un pack, importe-le ci-dessous : il apparaît chez toute la classe.</li></ol>';
  m.append(how);
  const f = el('div', 'card stack'); f.style.marginTop = '12px';
  const lab = el('label', 'lbl', 'Fichier pack (.json)'); const inp = el('input', 'inp'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.id = 'pack-file'; lab.htmlFor = 'pack-file';
  const prev = el('div'); const msg = msgBox(); const pub = el('button', 'btn', 'Publier pour la classe'); pub.disabled = true;
  let pack = null;
  inp.onchange = async () => {
    msg.hidden = true; prev.innerHTML = ''; pub.disabled = true; pack = null;
    const file = inp.files[0]; if (!file) return;
    try { pack = JSON.parse(await file.text()); } catch (e) { msg.show('Ce fichier n\'est pas un JSON valide.'); return; }
    const v = Packs.validate(pack);
    if (!v.ok) { msg.show('Pack refusé : ' + v.errors.join(' · ')); pack = null; return; }
    const s = v.summary; prev.append(el('p', 'formmsg good', s.subject + ' : ' + s.chapters + ' chapitres, ' + s.questions + ' questions (' + s.counts.qcm + ' QCM, ' + s.counts.list + ' « Citez », ' + s.counts.open + ' ouvertes).'));
    pub.disabled = false;
  };
  pub.onclick = () => publishPack(pack, pub, msg);
  f.append(lab, inp, prev, msg, pub);
  m.append(f);
  m.append(el('h3', 'sect', 'Contenu publié'));
  const holder = el('div', 'stack'); holder.append(el('p', 'sub', 'Chargement…')); m.append(holder);
  const all = await Cloud.packs(true);
  holder.innerHTML = '';
  if (!all) { holder.append(el('p', 'formmsg bad', 'Impossible de charger la liste : ' + (Cloud.lastError() || 'pas de connexion') + '. ' + GRANT_HINT)); return; }
  if (!all.length) holder.append(el('p', 'sub', 'Rien de publié pour l\'instant. Proba, Angular et Comm sont intégrés à l\'app.'));
  all.forEach(p => {
    const d = el('div', 'card arow'); const t = el('div', 't'); t.append(el('b', null, p.title || p.subject)); const c = p.content || {}; t.append(el('span', 'sub', (c.chapters || []).length + ' chapitres · ' + (c.questions || []).length + ' questions · ' + (p.active ? 'visible' : 'masqué')));
    const tg = el('button', 'btn ghost small', p.active ? 'Masquer' : 'Afficher'); tg.onclick = async () => { await Cloud.setPackActive(p.id, !p.active); refreshShared(); render(); };
    const x = el('button', 'btn ghost small', 'Supprimer'); let armed = false; x.onclick = async () => { if (!armed) { armed = true; x.textContent = 'Confirmer'; return; } await Cloud.delPack(p.id); refreshShared(); render(); };
    const btns = el('div', 'btnrow'); btns.append(tg, x); d.append(t, btns); holder.append(d);
  });
}
async function publishPack(pack, btn, msg) {
  if (!pack) return; btn.disabled = true; const old = btn.textContent; btn.textContent = 'Publication…';
  try { await Cloud.addPack({ subject:pack.subject.id, title:pack.title || pack.subject.name, content:pack, active:true }); msg.show('Publié pour toute la classe. L\'app va se recharger.', true); setTimeout(refreshShared, 800); }
  catch (e) { msg.show(fmtErr(e) + ' ' + GRANT_HINT); btn.disabled = false; btn.textContent = old; }
}
async function adminMembers(m) {
  const holder = el('div', 'stack'); holder.append(el('p', 'sub', 'Chargement…')); m.append(holder);
  const data = await Cloud.members(); holder.innerHTML = '';
  if (!data) { holder.append(el('p', 'formmsg bad', 'Impossible de charger les membres : ' + (Cloud.lastError() || 'pas de connexion') + '. ' + GRANT_HINT)); return; }
  holder.append(el('p', 'sub', data.profiles.length + ' membre(s) inscrit(s).'));
  data.profiles.forEach(pf => {
    const mine = data.progress.filter(r => r.user_id === pf.id); const okN = mine.filter(r => r.last === true).length;
    const last = mine.reduce((a, r) => r.updated_at > a ? r.updated_at : a, '');
    const d = el('div', 'card arow'); const t = el('div', 't'); t.append(el('b', null, pf.display_name || 'Sans nom')); t.append(el('span', 'sub', okN + ' questions réussies · ' + mine.length + ' tentées' + (last ? ' · actif le ' + new Date(last).toLocaleDateString('fr-FR') : '')));
    d.append(t); holder.append(d);
  });
}

// ---------- Thème clair / sombre ----------
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const sysDark = () => window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
function isDark() { return device.theme ? device.theme === 'dark' : sysDark(); }
function applyTheme() {
  if (device.theme) document.documentElement.dataset.theme = device.theme; else delete document.documentElement.dataset.theme;
  const d = isDark(), b = $('#themebtn');
  b.innerHTML = d ? SUN : MOON; b.setAttribute('aria-label', d ? 'Passer en mode clair' : 'Passer en mode sombre'); b.title = b.getAttribute('aria-label');
  const mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = getComputedStyle(document.body).getPropertyValue('--surface').trim() || (d ? '#181b27' : '#ffffff');
}
$('#themebtn').onclick = () => { device.theme = isDark() ? 'light' : 'dark'; saveDevice(); applyTheme(); };
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) {}
applyTheme();

// ---------- démarrage ----------
$('#back').onclick = back;
$('#subjchip').onclick = () => { history = []; go({ name:'home' }, false); };
document.querySelectorAll('.tabs button').forEach(b => { b.querySelector('i').outerHTML = ICON[b.dataset.icon]; b.onclick = () => { history = []; go({ name:b.dataset.v }, false); }; });
(device.packs || []).forEach(p => { try { Packs.apply(p); } catch(e) {} });
const recovering = /type=recovery/.test(location.hash);
view = recovering ? { name:'auth', mode:'newpass' } : { name: (Cloud.enabled() && !device.user && !device.guest) ? 'auth' : 'home' };
Cloud.onAuth(ev => { if (ev === 'PASSWORD_RECOVERY') { history = []; view = { name:'auth', mode:'newpass' }; render(); } });
render();
(async () => {
  if (!Cloud.enabled()) return;
  const s = await Cloud.session();
  if (s) { await setUserFromSession(s); if (view.name === 'auth' && view.mode !== 'newpass') { history = []; view = { name:'home' }; } render(); }
  refreshShared();
})();
window.addEventListener('online', () => { sync(); refreshShared(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync(); });
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname)) {
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch(e) {}
}
// ---------- Exercices de code interactifs (style Duolingo) ----------
const JKW = /\b(public|private|protected|static|final|void|class|interface|extends|implements|return|new|try|catch|throws|throw|for|while|if|else|import|package|int|boolean|char|double|float|long|short|byte|null|true|false|this|super|instanceof|abstract|native|transient)\b/g;
function hlCode(src) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return src.split('\n').map(line => {
    let code = line, com = '';
    const ci = line.indexOf('//'); if (ci >= 0 && !/"[^"]*\/\/[^"]*"/.test(line)) { code = line.slice(0, ci); com = line.slice(ci); }
    const parts = code.split(/("(?:[^"\\]|\\.)*")/);
    const out = parts.map((p, k) => k % 2 ? '<span class="str">' + esc(p) + '</span>' : esc(p).replace(JKW, '<span class="kw">$1</span>').replace(/(@\w+)/g, '<span class="an">$1</span>')).join('');
    return out + (com ? '<span class="cm">' + esc(com) + '</span>' : '');
  }).join('\n');
}
function isTxt(q) { return q && q.s !== 'java'; }
function hlQ(q, src) { return isTxt(q) ? src.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : hlCode(src); }
function codeBlock(src, q) { const t = q && isTxt(q); const pre = el('pre', 'code' + (t ? ' txt' : '')); pre.innerHTML = t ? hlQ(q, src) : hlCode(src); return pre; }
function qHeader(m, q, label) {
  setTop(quiz.title, true);
  const pr = el('div', 'prog'); const pi = el('i'); pi.style.width = (100 * quiz.i / quiz.items.length) + '%'; pr.append(pi); m.append(pr);
  const head = el('div', 'qhead');
  head.append(el('span', 'pill' + (label ? ' multi' : ''), label || chapterOf(q).title));
  head.append(el('span', 'count', (quiz.i + 1) + ' / ' + quiz.items.length));
  m.append(head);
}
function shuffledOnce(it, key, arr) { if (!it[key]) it[key] = shuffle(arr.slice()); return it[key]; }
function verdictBox(m, ok, title, q, extra) {
  const v = el('div', 'verdict ' + (ok ? 'good' : 'bad'));
  v.append(el('h4', null, title));
  if (extra) v.append(extra);
  if (q.e) v.append(el('p', null, q.e));
  const l = el('button', 'link', 'Revoir dans le cours ›'); l.onclick = () => go({ name:'chapter', id:q.c, tab:'simple' }); v.append(l);
  m.append(v);
}
function backBtn(nav) { if (quiz.i > 0) { const p = el('button', 'btn ghost', '‹'); p.style.flex = '0 0 64px'; p.onclick = () => { quiz.i--; render(); }; nav.append(p); } }

// 1. Code à trous : on tape un mot de la banque pour remplir chaque trou
function vFill(m) {
  const it = quiz.items[quiz.i], q = it.q, done = it.ok !== undefined, reveal = done && !quiz.exam;
  if (!it.fill) { it.fill = q.blanks.map(() => null); it.act = 0; }
  qHeader(m, q, isTxt(q) ? 'Complète' : 'Complète le code');
  m.append(el('div', 'qtext', q.q)); figOf(m, q);
  const pre = el('pre', 'code' + (isTxt(q) ? ' txt' : ''));
  q.code.split(/⟨(\d+)⟩/).forEach((part, k) => {
    if (k % 2 === 0) { const sp = el('span'); sp.innerHTML = hlQ(q, part); pre.append(sp); return; }
    const i = +part - 1, v = it.fill[i];
    const b = el('button', 'slot' + (!done && it.act === i ? ' act' : '') + (v ? ' full' : ''));
    if (reveal) { const good = v === q.blanks[i].a; b.classList.add(good ? 'ok' : 'ko'); b.textContent = good ? v : (v || '?') + ' → ' + q.blanks[i].a; }
    else b.textContent = v || ' '.repeat(6);
    if (!done) b.onclick = () => { it.act = i; render(); };
    pre.append(b);
  });
  m.append(pre);
  if (!done) {
    m.append(el('p', 'sub', 'Trou n° ' + (it.act + 1) + ' : touche le bon mot.'));
    const bank = el('div', 'bank');
    shuffledOnce(it, 'bank' + it.act, q.blanks[it.act].o).forEach(w => {
      const c = el('button', 'tok' + (isTxt(q) ? '' : ' code') + (it.fill[it.act] === w ? ' on' : ''), w);
      c.onclick = () => { it.fill[it.act] = w; const nx = it.fill.findIndex(x => !x); if (nx >= 0) it.act = nx; render(); };
      bank.append(c);
    });
    m.append(bank);
    const chk = el('button', 'btn', 'Vérifier'); chk.style.marginTop = '12px'; chk.disabled = it.fill.some(x => !x);
    chk.onclick = () => { it.ok = it.fill.every((v, i) => v === q.blanks[i].a); record(q, it.ok); render(); };
    m.append(chk);
  } else if (quiz.exam) m.append(el('p', 'sub', 'Réponse enregistrée.'));
  if (reveal) {
    let extra = null;
    if (q.why) { extra = el('ul', 'whys'); q.why.forEach((w, i) => { if (w) extra.append(el('li', null, 'Trou ' + (i + 1) + ' : ' + w)); }); }
    verdictBox(m, it.ok, it.ok ? 'Parfait, le code compile !' : 'Pas tout à fait : regarde les corrections en rouge', q, extra);
  }
  const nav = el('div', 'qnav'); backBtn(nav); quizNav(m, nav, done);
}

// 2. Remettre les lignes dans l'ordre
function vOrder(m) {
  const it = quiz.items[quiz.i], q = it.q, done = it.ok !== undefined, reveal = done && !quiz.exam;
  const pool = shuffledOnce(it, 'pool', q.lines.map((t, i) => ({ t, i })).concat(q.extra.map(t => ({ t, i:-1 }))));
  if (!it.seq) it.seq = [];
  qHeader(m, q, isTxt(q) ? 'Remets dans l\'ordre' : 'Remets les lignes dans l\'ordre');
  m.append(el('div', 'qtext', q.q)); figOf(m, q);
  const ans = el('div', 'orderans');
  if (!it.seq.length) ans.append(el('p', 'sub', 'Touche les lignes ci-dessous dans le bon ordre.'));
  it.seq.forEach((pi, k) => {
    const row = el('button', 'oline' + (isTxt(q) ? ' txt' : '')); row.innerHTML = '<span class="ln">' + (k + 1) + '</span>' + hlQ(q, pool[pi].t);
    if (reveal) row.classList.add(pool[pi].t === q.lines[k] ? 'ok' : 'ko');
    if (!done) row.onclick = () => { it.seq.splice(k, 1); render(); };
    ans.append(row);
  });
  m.append(ans);
  if (!done) {
    const bank = el('div', 'bank col');
    pool.forEach((p, pi) => { if (it.seq.includes(pi)) return; const c = el('button', 'tok' + (isTxt(q) ? '' : ' code')); c.innerHTML = hlQ(q, p.t); c.onclick = () => { it.seq.push(pi); render(); }; bank.append(c); });
    m.append(bank);
    const chk = el('button', 'btn', 'Vérifier'); chk.style.marginTop = '12px'; chk.disabled = it.seq.length !== q.lines.length;
    chk.onclick = () => { it.ok = it.seq.every((pi, k) => pool[pi].t === q.lines[k]); record(q, it.ok); render(); };
    m.append(chk);
  } else if (quiz.exam) m.append(el('p', 'sub', 'Réponse enregistrée.'));
  if (reveal) { const w = el('div'); if (!it.ok) { w.append(el('p', 'sub', 'Le bon ordre :')); w.append(codeBlock(q.lines.join('\n'), q)); } verdictBox(m, it.ok, it.ok ? 'Bien joué, tout est dans l\'ordre !' : 'L\'ordre n\'est pas bon', q, w); }
  const nav = el('div', 'qnav'); backBtn(nav); quizNav(m, nav, done);
}

// 3. Écrire soi-même la ligne de code
const normCode = s => String(s || '').replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, '').replace(/;+$/, '');
function vType(m) {
  const it = quiz.items[quiz.i], q = it.q, done = it.ok !== undefined, reveal = done && !quiz.exam;
  qHeader(m, q, 'Écris le code');
  m.append(el('div', 'qtext', q.q)); figOf(m, q);
  if (q.code) m.append(codeBlock(q.code.replace(/⟨1⟩/g, '▢▢▢')));
  const inp = el('textarea', 'answer mono'); inp.rows = 2; inp.id = 'type-' + quiz.i;
  inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off'); inp.spellcheck = false;
  inp.placeholder = 'Écris ici ce qui remplace ▢▢▢'; inp.value = it.typed || ''; inp.oninput = () => { it.typed = inp.value; chk && (chk.disabled = !inp.value.trim()); };
  if (done) inp.disabled = true;
  m.append(inp);
  let chk = null;
  if (!done) {
    if (q.hint) { const hb = el('button', 'link', it.showHint ? 'Indice : ' + q.hint : 'Voir un indice'); hb.onclick = () => { it.showHint = true; render(); }; m.append(hb); }
    chk = el('button', 'btn', 'Vérifier'); chk.style.marginTop = '12px'; chk.disabled = !(it.typed || '').trim();
    chk.onclick = () => { it.ok = q.ans.some(a => normCode(a) === normCode(it.typed)); record(q, it.ok); render(); };
    m.append(chk);
  } else if (quiz.exam) m.append(el('p', 'sub', 'Réponse enregistrée.'));
  if (reveal) {
    const w = el('div'); w.append(el('p', 'sub', it.ok ? 'Réponse attendue :' : 'Une réponse correcte :')); w.append(codeBlock(q.ans[0]));
    if (!it.ok) { const eq = el('button', 'btn ghost small', 'Ma réponse était équivalente : la compter juste'); eq.onclick = () => { it.ok = true; record(q, true); render(); }; w.append(eq); }
    verdictBox(m, it.ok, it.ok ? 'Exact !' : 'Pas exactement', q, w);
  }
  const nav = el('div', 'qnav'); backBtn(nav); quizNav(m, nav, done);
}

// 4. Carte de leçon (explication avant les exercices)
function vInfo(m) {
  const it = quiz.items[quiz.i], q = it.q;
  setTop(quiz.title, true);
  const pr = el('div', 'prog'); const pi = el('i'); pi.style.width = (100 * quiz.i / quiz.items.length) + '%'; pr.append(pi); m.append(pr);
  const head = el('div', 'qhead'); head.append(el('span', 'pill prof', '💡 À savoir')); head.append(el('span', 'count', (quiz.i + 1) + ' / ' + quiz.items.length)); m.append(head);
  m.append(el('h2', null, q.title));
  const body = el('div', 'course lessoncard'); body.innerHTML = q.html.replace(/<code-block>([\s\S]*?)<\/code-block>/g, (_, c) => '<pre class="code">' + hlCode(c.replace(/^\n/, '')) + '</pre>'); m.append(body);
  it.ok = it.ok || 'seen';
  const nav = el('div', 'qnav'); backBtn(nav); quizNav(m, nav, true);
}

function startLesson(cid) {
  const L = LESSONS[cid]; if (!L) return;
  quiz = { title:'Leçon · ' + L.title, exam:false, lesson:cid, items:L.steps.map(q => ({ q, order:(q.o || []).map((_, i) => i), pick:null })), i:0 };
  quiz.items.forEach(x => { if (!x.q.t && !x.q.prof) x.order = shuffle(x.order); if (x.q.t === 'multi') x.order = shuffle(x.order); });
  go({ name:'quiz' });
}
function lessonsOf(S) { return S.chapters.filter(c => LESSONS[c.id]); }


// 5. Compléter un diagramme : on place les étiquettes manquantes sur le schéma
const circ = k => String.fromCharCode(0x2460 + k);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escXml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const flat = s => s.replace(/\n/g, ' ');
function blankFig(q) {
  if (q._svg) return q._svg;
  let s = FIGS[q.fig];
  q.ans.forEach((a, k) => {
    const lines = a.split('\n');
    const re = new RegExp(lines.map(l => '(<tspan [^>]*?)>' + escRe(escXml(l)) + '</tspan>').join(''));
    s = s.replace(re, (...mm) => lines.map((_, i) => i === 0 ? mm[1] + ' data-slot="' + k + '" class="slotx">' + circ(k) + '</tspan>' : mm[i + 1] + '></tspan>').join(''));
  });
  return (q._svg = s);
}
function vDiag(m) {
  const it = quiz.items[quiz.i], q = it.q, done = it.ok !== undefined, reveal = done && !quiz.exam;
  if (!it.fill) { it.fill = q.ans.map(() => null); it.act = 0; }
  qHeader(m, q, 'Complète le diagramme');
  m.append(el('div', 'qtext', q.q));
  const fd = el('div', 'fig diag'); fd.innerHTML = blankFig(q); m.append(fd);
  fd.querySelectorAll('[data-slot]').forEach(t => {
    const k = +t.getAttribute('data-slot'), v = it.fill[k];
    if (reveal) { t.textContent = flat(q.ans[k]); t.classList.add(v === q.ans[k] ? 'ok' : 'ko'); }
    else { t.textContent = v ? flat(v) : circ(k); if (!done && it.act === k) t.classList.add('act'); if (v) t.classList.add('full'); }
    if (!done) { t.style.cursor = 'pointer'; t.addEventListener('click', () => { it.act = k; render(); }); }
  });
  const list = el('div', 'slots');
  q.ans.forEach((a, k) => {
    const v = it.fill[k], r = el('button', 'slotrow' + (!done && it.act === k ? ' act' : ''));
    if (reveal) { const good = v === a; r.classList.add(good ? 'ok' : 'ko'); r.textContent = circ(k) + '  ' + (good ? '✓ ' + flat(a) : '✗ ' + (v ? flat(v) : '(vide)') + '  →  ' + flat(a)); }
    else r.textContent = circ(k) + '  ' + (v ? flat(v) : '…');
    if (!done) r.onclick = () => { it.act = k; render(); };
    list.append(r);
  });
  m.append(list);
  if (!done) {
    m.append(el('p', 'sub', 'Case ' + circ(it.act) + ' : touche la bonne étiquette.'));
    const bank = el('div', 'bank');
    shuffledOnce(it, 'bankd', q.ans.concat(q.extra)).forEach(w => {
      const usedElsewhere = it.fill.some((x, k) => x === w && k !== it.act);
      const c = el('button', 'tok' + (it.fill[it.act] === w ? ' on' : ''), flat(w)); c.disabled = usedElsewhere;
      c.onclick = () => { it.fill[it.act] = w; const nx = it.fill.findIndex(x => !x); if (nx >= 0) it.act = nx; render(); };
      bank.append(c);
    });
    m.append(bank);
    const chk = el('button', 'btn', 'Vérifier'); chk.style.marginTop = '12px'; chk.disabled = it.fill.some(x => !x);
    chk.onclick = () => { it.ok = it.fill.every((v, k) => v === q.ans[k]); record(q, it.ok); render(); };
    m.append(chk);
  } else if (quiz.exam) m.append(el('p', 'sub', 'Réponse enregistrée.'));
  if (reveal) { let extra = null; if (q.why) { extra = el('ul', 'whys'); q.why.forEach((w, k) => { if (w) extra.append(el('li', null, circ(k) + ' ' + w)); }); }
    verdictBox(m, it.ok, it.ok ? 'Diagramme complet !' : 'Presque : regarde les cases en rouge', q, extra); }
  const nav = el('div', 'qnav'); backBtn(nav); quizNav(m, nav, done);
}
// 6. Classer : chaque élément va dans la bonne catégorie
function vSort(m) {
  const it = quiz.items[quiz.i], q = it.q, done = it.ok !== undefined, reveal = done && !quiz.exam;
  if (!it.pickb) it.pickb = {};
  const items = shuffledOnce(it, 'itemsOrd', q.items.map((x, i) => i));
  qHeader(m, q, 'Classe chaque élément');
  m.append(el('div', 'qtext', q.q)); figOf(m, q);
  const box = el('div', 'sortlist');
  items.forEach(i => {
    const x = q.items[i], card = el('div', 'sortcard');
    if (reveal) card.classList.add(it.pickb[i] === x.b ? 'ok' : 'ko');
    card.append(el('div', 'st', x.t));
    const row = el('div', 'chips');
    q.buckets.forEach((b, bi) => {
      const c = el('button', 'chip' + (it.pickb[i] === bi ? ' on' : '') + (reveal && bi === x.b ? ' right' : ''), b);
      if (!done) c.onclick = () => { it.pickb[i] = bi; render(); }; else c.disabled = true;
      row.append(c);
    });
    card.append(row); box.append(card);
  });
  m.append(box);
  if (!done) {
    const chk = el('button', 'btn', 'Vérifier'); chk.style.marginTop = '12px'; chk.disabled = Object.keys(it.pickb).length < q.items.length;
    chk.onclick = () => { it.ok = q.items.every((x, i) => it.pickb[i] === x.b); record(q, it.ok); render(); };
    m.append(chk);
  } else if (quiz.exam) m.append(el('p', 'sub', 'Réponse enregistrée.'));
  if (reveal) { const n = q.items.filter((x, i) => it.pickb[i] === x.b).length; verdictBox(m, it.ok, it.ok ? 'Tout est bien classé !' : n + ' / ' + q.items.length + ' bien classés (la bonne catégorie est entourée en vert)', q, null); }
  const nav = el('div', 'qnav'); backBtn(nav); quizNav(m, nav, done);
}
})();
