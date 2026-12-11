# Bibliothèque de cours + Pack IA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Les élèves connectés uploadent des fichiers de cours annotés (matière obligatoire, chapitres facultatifs), les parcourent par matière, et téléchargent un « Pack IA » ZIP (prompt + cours officiels/QCM en .md + fichiers) avec une popup de prompt copiable.

**Architecture:** Supabase Storage (bucket privé `library`) + table `library_files` protégées par RLS. Logique pure (HTML→Markdown, export des cours officiels, prompt, validation) dans un nouveau `src/library.js` testé sous Node ; accès réseau dans `src/cloud.js` ; vues dans `src/app.js` ; ZIP côté navigateur avec JSZip vendorisé.

**Tech Stack:** JS vanilla assemblé par `build.py`, supabase-js (déjà vendorisé), JSZip 3.10.1, Node `node:test` pour les tests purs, Supabase CLI (`npx supabase db query --remote`).

**Spec:** `docs/superpowers/specs/2026-12-11-bibliotheque-cours-design.md`

## Global Constraints

- Build : `PYTHONUTF8=1 python build.py`, puis `cp dist/pwa/index.html index.html` ; le `index.html` racine doit être identique à `dist/pwa/index.html`.
- Chaque livraison incrémente le cache `sw.js` (`revisions-v28` → `v29`) ; tout nouveau fichier vendor est ajouté à `FILES` de `sw.js`.
- Tout nouveau fichier `src/*.js` est ajouté dans `order` de `build.py`, avant `app.js`.
- Accès bibliothèque : réservé aux comptes connectés (`authenticated`) ; aucun accès `anon`.
- Fichiers : PDF, png/jpg/webp, doc/docx, ppt/pptx, txt, md ; 25 Mo (26 214 400 octets) maximum.
- Chemin de stockage : `<subjectId>/<uuid>-<nom nettoyé ASCII>` dans le bucket privé `library`.
- Suppression : admin (`is_admin()`) ou auteur (`uploader_id = auth.uid()`).
- Pas de bouton « Signaler », pas de validation préalable, pas de 6e onglet (entrée depuis l'onglet Cours).
- Textes d'interface en français ; Pack IA désactivé quand le filtre est « Toutes ».
- Projet Supabase : `povzsyqvynmmdubijmkh` (CLI déjà liée) ; les commandes d'écriture distantes exigent `--yes` après accord de l'utilisateur.

## Review Focus

- Nom de fichier avec accents/espaces/emoji, ou deux fichiers de même nom : chemin de stockage et noms dans le ZIP restent valides et uniques (Task 2, test).
- Fichier `.md` dont le navigateur renvoie un type MIME vide : l'upload doit quand même passer, avec le type déduit de l'extension (Task 2, test).
- Fichier trop gros ou de type non autorisé : refusé avant tout envoi réseau, message clair (Task 2, test).
- Matière sans aucun fichier uploadé : le Pack IA contient quand même `PROMPT.md` et le .md officiel, et le prompt le dit (Task 2, test).
- Utilisateur non connecté ou hors ligne sur la bibliothèque : message explicatif, pas de plantage (Task 4).

---

## File Structure

- Create `supabase/library.sql` — bucket, table, RLS, grants (idempotent).
- Create `src/library.js` — fonctions pures `window.Library` : `htmlToMd`, `safeFileName`, `uniqueName`, `validateUpload`, `fmtSize`, `officialMd`, `buildPrompt`.
- Create `tests/library.test.js` — tests Node de `src/library.js`.
- Modify `src/cloud.js` — API bibliothèque (liste, upload, download, delete).
- Create `src/vendor/jszip.min.js` (+ copie dans `vendor/`) ; modifier `build.py`, `sw.js`.
- Modify `src/app.js` — vues `library` et modale Pack IA ; entrée dans `vCourses` ; routage dans `render()`.
- Modify `src/app.css` — styles liste, formulaire, modale.
- Modify `README.md` — mention de la bibliothèque et de `supabase/library.sql`.

---

### Task 1: Base de données et stockage

**Files:**
- Create: `supabase/library.sql`

**Interfaces:**
- Produces: bucket `library` (privé), table `public.library_files(id bigint identity pk, subject text not null, chapters text[] not null default '{}', title text not null, file_path text not null, file_name text not null, size bigint not null, mime text not null, uploader_id uuid not null default auth.uid(), uploader_name text, created_at timestamptz not null default now())`.

- [ ] **Step 1: Écrire `supabase/library.sql`** (idempotent), contenant exactement :
  - `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)` pour `library`, `public=false`, `file_size_limit=26214400`, MIME autorisés : `application/pdf`, `image/png`, `image/jpeg`, `image/webp`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/vnd.ms-powerpoint`, `application/vnd.openxmlformats-officedocument.presentationml.presentation`, `text/plain`, `text/markdown` ; `on conflict (id) do update` des trois réglages.
  - `create table if not exists public.library_files (...)` selon l'Interface ci-dessus ; RLS activée.
  - Policies table (`drop policy if exists` puis `create`) : `lib_select` (select, authenticated, `true`), `lib_insert` (insert, authenticated, `with check (uploader_id = auth.uid())`), `lib_delete` (delete, authenticated, `using (uploader_id = auth.uid() or public.is_admin())`).
  - Policies `storage.objects` pour `bucket_id = 'library'` : `lib_obj_select` et `lib_obj_insert` (authenticated), `lib_obj_delete` (`owner = auth.uid() or public.is_admin()`).
  - `grant select, insert, delete on public.library_files to authenticated; grant usage, select on all sequences in schema public to authenticated; notify pgrst, 'reload schema';`

- [ ] **Step 2: Demander l'accord à l'utilisateur, puis appliquer**

Run: `npx supabase db query --remote --yes -f supabase/library.sql`
Expected: sortie sans erreur (`"rows": []`).

- [ ] **Step 3: Vérifier les droits avec un compte de test**

Créer un utilisateur : `curl -s -X POST "$URL/auth/v1/signup" -H "apikey: $KEY" -H "Content-Type: application/json" -d '{"email":"plan-test-1@example.com","password":"Test-1234567"}'` (`URL` et `KEY` = valeurs de `src/config.js`) ; récupérer `access_token`. Vérifier :
  - `GET $URL/rest/v1/library_files` avec la clé seule (sans token) → erreur 401/403 ou liste vide refusée ; avec le token → `[]` HTTP 200.
  - `POST $URL/rest/v1/library_files` avec le token et un `uploader_id` d'un autre utilisateur → refusé (violation RLS) ; avec les champs valides → HTTP 201.
  - `POST $URL/storage/v1/object/library/test/hello.txt` (Content-Type `text/plain`, token) → 200 ; la même requête avec `application/x-msdownload` → refusée.

- [ ] **Step 4: Nettoyer les données de test**

Run: `npx supabase db query --remote --yes "delete from public.library_files; delete from storage.objects where bucket_id='library'; delete from auth.users where email like 'plan-test-%';"`
Expected: sans erreur.

- [ ] **Step 5: Commit** — `git add supabase/library.sql && git commit -m "Ajoute le stockage et la table de la bibliothèque de cours"`

---

### Task 2: Logique pure `Library` (testée sous Node)

**Files:**
- Create: `src/library.js`, `tests/library.test.js`
- Modify: `build.py` (ajouter `'library.js'` dans `order` juste avant `'app.js'`)

**Interfaces:**
- Produces, tous sur `window.Library` (chargé dans Node via `global.window = {}` puis `require`) :
  - `Library.MAX_BYTES: number` = 26214400 ; `Library.EXT_MIME: Record<string,string>` (extension minuscule sans point → MIME du bucket).
  - `Library.validateUpload(file: {name:string, size:number, type:string}) -> { ok:true, mime:string } | { ok:false, error:string }`
  - `Library.safeFileName(name: string) -> string` : ASCII, accents retirés, caractères hors `[A-Za-z0-9._-]` → `_`, extension conservée en minuscule, 80 caractères max, jamais vide (`fichier`).
  - `Library.uniqueName(name: string, taken: Set<string>) -> string` : ajoute ` (2)`, ` (3)`… avant l'extension et enregistre dans `taken`.
  - `Library.fmtSize(bytes: number) -> string` : `"842 o"`, `"12,3 Ko"`, `"4,5 Mo"` (virgule décimale).
  - `Library.htmlToMd(html: string) -> string` : titres `h3`→`###`, `li`→`- `, `b/strong`→`**`, `i/em`→`*`, `code`→`` ` ``, `pre`→bloc ```` ``` ````, `p/div/br`→sauts de ligne, `table`→lignes `a | b`, autres balises supprimées, entités `&amp; &lt; &gt; &nbsp; &quot; &#39;` décodées, sans DOM (regex).
  - `Library.officialMd(S, ctx) -> string` avec `ctx = { simple: Record<string,string>, questions: Array<Question> }` ; `S` = objet matière (`name`, `chapters:[{id,title,sub,html}]`). Pour chaque chapitre : `## <titre>`, sous-titre, partie « Explication simple » (`ctx.simple[id]` converti) et « Fiche détaillée » (`html` converti), puis ses questions (`q.c === chapter.id`) : énoncé, options ou éléments, bonne(s) réponse(s), explication. Gère les types : qcm (`o`,`a`), `t:'multi'` (`good[]`), `t:'list'` (`o`, `need`), `t:'open'` (`o[0]`), autres types (`fill`, `order`, `diag`, `sort`, `type`) → ligne « Question de code/schéma : à faire dans l'app » plus l'énoncé.
  - `Library.buildPrompt(subjectName: string, nFiles: number) -> string` : le brouillon du prompt de la spec, `{matière}` remplacé ; si `nFiles === 0`, remplace la mention du dossier `fichiers/` par « aucun fichier d'élève n'a encore été ajouté pour cette matière ».

- [ ] **Step 1: Écrire les tests (`tests/library.test.js`, `node:test`)** — noms et assertions :
  - `validateUpload accepte un PDF de 1 Mo` → `{ok:true, mime:'application/pdf'}`.
  - `validateUpload déduit le MIME d'un .md au type vide` → `{name:'cours.md', size:100, type:''}` → `{ok:true, mime:'text/markdown'}`.
  - `validateUpload refuse > 25 Mo` → `ok:false`, `error` contient `25 Mo`.
  - `validateUpload refuse .exe` → `ok:false`.
  - `safeFileName("Cours d'Été n°3 😀.PDF")` → ne contient que `[A-Za-z0-9._-]`, finit par `.pdf`.
  - `safeFileName("")` → `"fichier"`.
  - `uniqueName` deux fois `"a.pdf"` dans le même `Set` → `"a.pdf"` puis `"a (2).pdf"`.
  - `fmtSize(842)` → `"842 o"` ; `fmtSize(12600)` → `"12,3 Ko"` ; `fmtSize(4718592)` → `"4,5 Mo"`.
  - `htmlToMd` : `'<h3>Titre</h3><p>Un <b>mot</b> &amp; <i>un autre</i></p><ul><li>a</li><li>b</li></ul>'` → contient `### Titre`, `**mot**`, `*un autre*`, `& `, `- a`, `- b`, et aucun `<`.
  - `officialMd` avec une matière de 1 chapitre, 1 qcm (`o:['x','y'], a:1, e:'parce que'`) et 1 `t:'list'` → contient le titre du chapitre, `y` marqué bonne réponse, `parce que`, et la mention `need`.
  - `officialMd` avec un chapitre sans question ni `simple` → ne plante pas, contient le titre.
  - `buildPrompt('Probabilités', 3)` contient `Probabilités` et `fichiers/` ; `buildPrompt('Probabilités', 0)` ne contient pas `fichiers/` mais contient `aucun fichier`.

- [ ] **Step 2: Lancer les tests, constater l'échec**

Run: `node --test tests/`
Expected: FAIL (`Cannot find module '../src/library.js'` ou équivalent).

- [ ] **Step 3: Implémenter `src/library.js`** selon les signatures ci-dessus, en IIFE qui s'attache à `(typeof window !== 'undefined' ? window : globalThis).Library` et reste compatible navigateur et Node (aucun accès DOM/Cloud/SUBJECTS global). Le texte du prompt reprend celui de la spec.

- [ ] **Step 4: Relancer les tests, constater le succès**

Run: `node --test tests/`
Expected: tous PASS.

- [ ] **Step 5: Ajouter `'library.js'` dans `order` de `build.py`**, puis `PYTHONUTF8=1 python build.py` doit réussir.

- [ ] **Step 6: Commit** — `git add src/library.js tests/library.test.js build.py && git commit -m "Ajoute la logique pure de la bibliothèque (validation, export Markdown, prompt)"`

---

### Task 3: API réseau dans `Cloud`

**Files:**
- Modify: `src/cloud.js` (avant le `return { … }` final, et ajouter les noms à l'objet retourné)

**Interfaces:**
- Consumes: `sb` (client supabase) et `wrap` dans `cloud.js`.
- Produces :
  - `Cloud.libraryList() -> Promise<Array<LibraryRow> | null>` (`null` si erreur ; tri `created_at` décroissant ; met à jour `lastError`).
  - `Cloud.libraryUpload(file: File, meta: { subject:string, chapters:string[], title:string, mime:string, uploaderName:string }) -> Promise<LibraryRow>` : envoie dans `library/<subject>/<crypto.randomUUID()>-<Library.safeFileName(file.name)>` avec `contentType: meta.mime`, puis insère la ligne ; si l'insertion échoue, supprime l'objet envoyé ; lève l'erreur sinon.
  - `Cloud.libraryDownload(path: string) -> Promise<Blob>` (lève en cas d'erreur).
  - `Cloud.libraryDelete(row: LibraryRow) -> Promise<void>` : supprime l'objet puis la ligne ; lève en cas d'erreur.
  - `LibraryRow` = ligne de `library_files` (voir Task 1).

- [ ] **Step 1: Implémenter les quatre fonctions** avec `sb.storage.from('library')` et `sb.from('library_files')`, sur le modèle de `addPack`/`delPack` (lever `r.error`).

- [ ] **Step 2: Vérifier à la main dans la console du navigateur** (page servie par `python -m http.server` sur la racine, connecté avec un compte) : `await Cloud.libraryList()` → `[]` ; upload d'un petit `File` créé via `new File(['salut'], 'a.txt', {type:'text/plain'})` avec `meta.subject='proba'` → ligne renvoyée ; `await Cloud.libraryDownload(row.file_path)` → Blob de 5 octets ; `await Cloud.libraryDelete(row)` → `libraryList()` repasse à `[]`.

- [ ] **Step 3: Commit** — `git add src/cloud.js && git commit -m "Ajoute l'API réseau de la bibliothèque"`

---

### Task 4: Vue Bibliothèque (liste, filtre, upload, suppression)

**Files:**
- Modify: `src/app.js` (`render()` : ajouter `library:vLibrary` au dispatch et `library:'courses'` à `tabFor`, ajouter `'library'` à `subjViews` ; `vCourses` : bouton d'entrée ; nouvelles fonctions), `src/app.css`

**Interfaces:**
- Consumes: `Cloud.libraryList/libraryUpload/libraryDownload/libraryDelete`, `Library.validateUpload/fmtSize`, `device.user` (`{id,name,admin}`), `SUBJECTS`, `subj()`, helpers existants `el`, `go`, `setTop`, `msgBox`, `$`.
- Produces: `vLibrary(m: HTMLElement): void` (vue `{ name:'library', subject?:string }`) ; `libraryUploadForm(subjectId: string, onDone: () => void): HTMLElement`. La vue garde le filtre dans `view.subject` (défaut : `subj().id`, valeur `'all'` pour « Toutes »).

- [ ] **Step 1: Ajouter dans `vCourses`** (après le `sub`) un bouton `btn ghost` « Bibliothèque de la classe » qui fait `go({ name:'library', subject: S.id })`.

- [ ] **Step 2: Implémenter `vLibrary`** :
  - `setTop('Bibliothèque', true)`.
  - Non connecté (`!device.user`) → `el('div','empty', …)` « Connecte-toi pour accéder à la bibliothèque » + bouton vers `go({ name:'auth', mode:'login' }, false)` ; retour.
  - `!Cloud.online()` → `formmsg bad` « Hors ligne : la bibliothèque a besoin d'internet. » ; retour.
  - Puces de filtre : « Toutes » + une par `SUBJECTS` (`S.short`) ; clic met à jour `view.subject` et `render()`.
  - Bouton « Ajouter un fichier » qui déplie `libraryUploadForm` (matière présélectionnée = filtre, sinon matière courante).
  - Liste (chargée avec `Cloud.libraryList()`, message « Chargement… » puis rendu ; erreur → `formmsg bad` avec `Cloud.lastError()`), filtrée par matière : titre, nom de matière (si « Toutes »), chapitres (titres résolus via `SUBJECTS`, ids inconnus ignorés), auteur, date `fr-FR`, `Library.fmtSize`, bouton « Télécharger » (Blob → lien temporaire, nom `file_name`), bouton « Supprimer » à confirmation en deux temps (comme `adminContent`) visible si `device.user.admin || row.uploader_id === device.user.id`.
  - Liste vide → `empty` « Aucun fichier pour cette matière. Sois le premier à en ajouter ! ».

- [ ] **Step 3: Implémenter `libraryUploadForm`** : champs fichier (`accept` = extensions autorisées), titre (pré-rempli avec le nom sans extension), matière (`select`, obligatoire), chapitres (cases à cocher regénérées au changement de matière, sans case cochée par défaut). À l'envoi : `Library.validateUpload` (erreur affichée via `msgBox`, aucun appel réseau si invalide), bouton désactivé pendant l'envoi (« Envoi… »), puis `Cloud.libraryUpload`, message de succès, `onDone()`.

- [ ] **Step 4: Styles** dans `app.css` pour les puces de filtre, la ligne de fichier et le formulaire, en réutilisant `.card`, `.btn`, `.inp`, `.formmsg`, `.empty`, `.row`, variables CSS existantes (mode sombre inclus).

- [ ] **Step 5: Vérifier dans le navigateur** (build + `python -m http.server`) : non connecté → message ; connecté → upload d'un PDF avec matière seule puis d'un second avec chapitres ; filtre par matière ; téléchargement du fichier ; refus d'un `.exe` et d'un fichier > 25 Mo sans requête réseau (onglet Réseau vide) ; suppression avec confirmation ; hors ligne (DevTools) → message hors ligne.

- [ ] **Step 6: Commit** — `git add src/app.js src/app.css && git commit -m "Ajoute la vue Bibliothèque : liste, filtre par matière, upload, suppression"`

---

### Task 5: Pack IA (ZIP + popup du prompt)

**Files:**
- Create: `src/vendor/jszip.min.js` (JSZip 3.10.1 téléchargé depuis `https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js`), copie identique dans `vendor/jszip.min.js`
- Modify: `build.py` (injecter `<script src="vendor/jszip.min.js"></script>` juste après celui de `supabase.js` dans `pbody`), `sw.js` (`FILES` + `'vendor/jszip.min.js'`), `src/app.js`, `src/app.css`

**Interfaces:**
- Consumes: `window.JSZip`, `Library.officialMd/buildPrompt/uniqueName/safeFileName`, `Cloud.libraryDownload`, `SIMPLE`, `QUESTIONS`, `SUBJECTS`, rows de `Cloud.libraryList()` filtrées par matière.
- Produces: `buildPack(subjectId: string, rows: LibraryRow[], onProgress: (done:number,total:number)=>void) -> Promise<{ blob: Blob, filename: string, prompt: string }>` ; `showPromptModal(title: string, prompt: string): void`.
  - ZIP : `PROMPT.md`, `cours_officiels_<nom de matière nettoyé>.md`, et `fichiers/<nom unique>` pour chaque ligne (noms issus de `row.file_name` via `Library.safeFileName` + `Library.uniqueName`). Nom du ZIP : `pack-ia-<nom de matière nettoyé>.zip`.

- [ ] **Step 1: Récupérer JSZip** : `curl -L -o src/vendor/jszip.min.js <url ci-dessus>`, copier vers `vendor/jszip.min.js`, vérifier que `head -c 200` montre bien le préambule JSZip v3.10.1.

- [ ] **Step 2: Brancher le script** dans `build.py` et `sw.js`.

- [ ] **Step 3: Implémenter `buildPack`** (JSZip, téléchargements séquentiels avec `onProgress`) ; une erreur de téléchargement d'un fichier interrompt la génération avec un message nommant le fichier.

- [ ] **Step 4: Implémenter `showPromptModal`** : fenêtre modale (fond sombre cliquable pour fermer, bouton « Fermer », touche Échap) contenant le prompt dans une zone `textarea` en lecture seule, et un bouton « Copier le prompt » (`navigator.clipboard.writeText`, repli : sélectionner le texte puis `document.execCommand('copy')`), avec confirmation visible « Copié ! ».

- [ ] **Step 5: Ajouter le bouton « Pack IA » dans `vLibrary`** : désactivé avec la mention « Choisis une matière » quand le filtre est « Toutes » ; sinon au clic : progression « Préparation… (n/N) », génération, déclenchement du téléchargement du ZIP (lien temporaire), puis `showPromptModal`.

- [ ] **Step 6: Styles de la modale** dans `app.css` (mode sombre inclus, utilisable sur mobile : largeur max 92 %, défilement interne).

- [ ] **Step 7: Vérifier dans le navigateur** : sur une matière avec 2 fichiers, le ZIP téléchargé contient `PROMPT.md`, le `.md` officiel (cours + QCM lisibles) et `fichiers/` avec les 2 fichiers ; deux fichiers de même nom donnent deux noms distincts ; sur une matière sans fichier, le ZIP contient seulement `PROMPT.md` et le `.md` et le prompt mentionne l'absence de fichiers ; le bouton Copier place bien le prompt dans le presse-papiers ; bouton désactivé sur « Toutes ».

- [ ] **Step 8: Commit** — `git add src/vendor/jszip.min.js vendor/jszip.min.js build.py sw.js src/app.js src/app.css && git commit -m "Ajoute le Pack IA : ZIP (prompt, cours officiels, fichiers) et popup du prompt"`

---

### Task 6: Livraison

**Files:**
- Modify: `index.html` (régénéré), `sw.js`, `README.md`, `supabase/README.md` si pertinent

- [ ] **Step 1: Build final** : `PYTHONUTF8=1 python build.py && cp dist/pwa/index.html index.html` ; `node --test tests/` doit passer.

- [ ] **Step 2: Incrémenter** `const C='revisions-v28'` → `'revisions-v29'` dans `sw.js`.

- [ ] **Step 3: Documenter dans `README.md`** : une ligne dans les fonctionnalités (bibliothèque de cours partagée + Pack IA) et une ligne dans « Structure » (`supabase/library.sql` à exécuter une fois après `setup.sql`).

- [ ] **Step 4: Contrôle de bout en bout sur la version servie** (`python -m http.server`, page de la racine) : connexion, upload, filtre, Pack IA, suppression ; console du navigateur sans erreur.

- [ ] **Step 5: Commit et push** — `git add -A index.html sw.js README.md && git commit -m "Livre la bibliothèque de cours et le Pack IA"` puis, après accord de l'utilisateur, `git push fork main`.
