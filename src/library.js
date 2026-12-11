// Bibliothèque de cours : logique pure (validation, noms de fichiers, export Markdown des cours officiels, prompt IA).
// Aucun accès réseau ni DOM : testable sous Node (tests/library.test.js).
(function(root){
  const MAX_BYTES = 26214400; // 25 Mo
  const EXT_MIME = {
    pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
    doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain', md: 'text/markdown'
  };
  const extOf = name => { const m = /\.([A-Za-z0-9]+)$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };

  function fmtSize(b) {
    const f = (x, u) => (Math.round(x * 10) / 10).toString().replace('.', ',') + ' ' + u;
    if (b < 1024) return b + ' o';
    if (b < 1048576) return f(b / 1024, 'Ko');
    return f(b / 1048576, 'Mo');
  }

  function validateUpload(file) {
    if (!file || !file.name) return { ok: false, error: 'Aucun fichier choisi.' };
    const mime = EXT_MIME[extOf(file.name)];
    if (!mime) return { ok: false, error: 'Type de fichier non accepté (PDF, images, Word, PowerPoint, texte ou Markdown).' };
    if (!(file.size > 0)) return { ok: false, error: 'Ce fichier est vide.' };
    if (file.size > MAX_BYTES) return { ok: false, error: 'Fichier trop gros (' + fmtSize(file.size) + ') : 25 Mo maximum.' };
    return { ok: true, mime };
  }

  function safeFileName(name) {
    const ext = extOf(name);
    let base = String(name || '').replace(/\.[A-Za-z0-9]+$/, '');
    base = base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[_.]+|[_.]+$/g, '');
    if (!base) base = 'fichier';
    return base.slice(0, 80) + (ext ? '.' + ext : '');
  }

  function uniqueName(name, taken) {
    const m = /^(.*?)(\.[^.]*)?$/.exec(name); const base = m[1], ext = m[2] || '';
    let out = name, n = 1;
    while (taken.has(out)) { n++; out = base + ' (' + n + ')' + ext; }
    taken.add(out);
    return out;
  }

  const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&quot;': '"', '&#39;': "'" };
  function htmlToMd(html) {
    let s = String(html || '');
    s = s.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, c) => '\n```\n' + c.replace(/<[^>]+>/g, '') + '\n```\n');
    s = s.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, '\n\n### $1\n\n');
    s = s.replace(/<(b|strong)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
    s = s.replace(/<(i|em)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
    s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');
    s = s.replace(/<li[^>]*>/gi, '\n- ').replace(/<\/li>/gi, '');
    s = s.replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, ' | ').replace(/<\/tr>/gi, '\n');
    s = s.replace(/<\/span>\s*(?=<(p|div|ul|ol|table)\b)/gi, '\n\n');
    s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|ul|ol|table|tr)>/gi, '\n\n');
    s = s.replace(/<[^>]+>/g, '');
    s = s.replace(/&(amp|lt|gt|nbsp|quot|#39);/g, m => ENT[m]);
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // Une question → bloc Markdown (réponse(s) marquées ✔)
  function questionMd(q, n) {
    const o = Array.isArray(q.o) ? q.o : [];
    const out = [n + '. ' + String(q.q || '').trim()];
    if (q.t === 'multi') {
      o.forEach((x, i) => out.push('   - ' + ((q.good || []).includes(i) ? '✔ ' : '') + x));
    } else if (q.t === 'list') {
      out.push('   À citer : ' + q.need + (q.need < o.length ? ' parmi ' + o.length : ''));
      o.forEach(x => out.push('   - ' + x));
    } else if (q.t === 'open') {
      out.push('   Réponse : ' + (o[0] || ''));
    } else if (q.t) {
      out.push('   (Question de code ou de schéma : à refaire dans l\'app.)');
      if (q.code) out.push('   ```', ...String(q.code).split('\n').map(l => '   ' + l), '   ```');
    } else {
      o.forEach((x, i) => out.push('   - ' + (i === q.a ? '✔ ' : '') + x));
    }
    if (q.e) out.push('   Explication : ' + q.e);
    return out.join('\n');
  }

  function officialMd(S, ctx) {
    const simple = (ctx && ctx.simple) || {}, questions = (ctx && ctx.questions) || [];
    const out = ['# ' + S.name + ' : cours officiels et QCM', ''];
    (S.chapters || []).forEach((c, i) => {
      out.push('## ' + (i + 1) + '. ' + c.title);
      if (c.sub) out.push('_' + c.sub + '_');
      const sm = htmlToMd(simple[c.id] || ''), fm = htmlToMd(c.html || '');
      if (sm) out.push('', '### Explication simple', '', sm);
      if (fm && fm !== sm) out.push('', '### Fiche détaillée', '', fm);
      const qs = questions.filter(q => q.c === c.id);
      if (qs.length) { out.push('', '### Questions (' + qs.length + ')', ''); qs.forEach((q, k) => out.push(questionMd(q, k + 1), '')); }
      out.push('');
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function buildPrompt(subjectName, nFiles) {
    const where = nFiles > 0
      ? 'les fichiers de cours de mes camarades dans le dossier `fichiers/`'
      : 'aucun fichier d\'élève n\'a encore été ajouté pour cette matière (tu n\'as donc que le fichier officiel)';
    return [
      'Tu es mon tuteur de révision pour la matière « ' + subjectName + ' » (MIAGE).',
      '',
      'Je te joins : le fichier `cours_officiels_*.md` (cours et QCM de référence de mon app de révision) et ' + where + '.',
      '',
      '1. Lis tout, en considérant le fichier « officiel » comme la référence en cas de contradiction.',
      '2. Fais-moi une synthèse structurée par chapitre (définitions, formules, pièges).',
      '3. Puis interroge-moi : pose-moi les questions une par une, dans le style des QCM de l\'app, corrige-moi, explique mes erreurs, et reviens plus tard sur celles que j\'ai ratées.',
      '',
      'Signale-moi ce qui manque dans les cours par rapport aux QCM.'
    ].join('\n');
  }

  root.Library = { MAX_BYTES, EXT_MIME, validateUpload, safeFileName, uniqueName, fmtSize, htmlToMd, officialMd, buildPrompt };
})(typeof window !== 'undefined' ? window : globalThis);
