# Bibliothèque de cours partagée + « Pack IA »

Date : 2026-12-11 · Statut : à approuver

## Intention
Les élèves de la promo uploadent leurs fichiers de cours (PDF, photos, Word…) dans l'app, en indiquant la matière
(obligatoire) et les chapitres (facultatif). On obtient vite une base commune consultable par matière. Un bouton
« Pack IA » télécharge, pour une matière, tout ce qu'il faut pour demander à une IA de réviser : le prompt, les cours
officiels + QCM de l'app, et les fichiers uploadés.

## Objectifs / non-objectifs
- Objectifs : upload simple, liste filtrable par matière, téléchargement fichier par fichier, Pack IA en un clic.
- Non-objectifs : bouton « signaler », file de validation, aperçu des fichiers dans l'app, mode hors ligne pour la
  bibliothèque, recherche plein texte, commentaires/notes.
- Anti-objectif : une bibliothèque ouverte à n'importe qui sur Internet. L'accès est réservé aux comptes connectés.

## Contraintes
- App existante : PWA statique (GitHub Pages), JS vanilla assemblé par `build.py` (`PYTHONUTF8=1 python build.py`),
  copie à la racine (`index.html`), cache du service worker `sw.js` à incrémenter à chaque changement.
- Backend : Supabase (projet `povzsyqvynmmdubijmkh`), CLI déjà liée. Plan gratuit : 1 Go de stockage.
- Chaque nouveau script/vendor doit figurer dans `build.py` (`order`) et `sw.js` (`FILES`) si utile hors ligne.

## Approches considérées (récupération pour l'IA)
1. **Pack IA ZIP + popup prompt** (choisie) : un bouton télécharge un ZIP ; une popup affiche le prompt, copiable.
2. Sélection manuelle de fichiers à télécharger un par un (gardé en complément : bouton télécharger sur chaque fichier).
3. Prompt seul avec tout le texte officiel embarqué (écarté : prompt énorme, fichiers à joindre à la main).
Stockage : un seul choix sensé, Supabase Storage + une table de métadonnées (les liens Drive ne répondent pas à « uploader »).

## Décisions
**Qui :** tout compte connecté peut uploader, lister, télécharger. Publication immédiate, pas de validation.
Suppression : l'admin supprime n'importe quel fichier ; l'auteur supprime les siens *(mon choix)*.

**Fichiers :** PDF, images (png/jpg/webp), Word, PowerPoint, txt, md ; 25 Mo max *(mon choix)*, vérifié côté client
et imposé par le bucket.

**Annotation :** titre (pré-rempli avec le nom du fichier), matière obligatoire (liste des matières de l'app, y compris
packs), chapitres facultatifs (cases à cocher parmi les chapitres de la matière choisie).

**Données :**
- Bucket privé `library` (limite 25 Mo, types autorisés). Chemin : `<matière>/<uuid>-<nom nettoyé>`.
- Table `public.library_files` : `id`, `subject text not null`, `chapters text[] default '{}'`, `title`, `file_path`,
  `file_name`, `size`, `mime`, `uploader_id default auth.uid()`, `uploader_name`, `created_at`.
- RLS : select/insert pour `authenticated` (insert avec `uploader_id = auth.uid()`) ; delete si propriétaire ou
  `is_admin()`. Mêmes règles sur `storage.objects` pour le bucket. Tout est ajouté dans une nouvelle migration
  appliquée via `supabase db query --remote` et reportée dans `supabase/`.

**Interface :**
- Nouvelle vue « Bibliothèque » accessible depuis l'onglet **Cours** (bouton/entrée en haut). Pas de 6e onglet.
- Filtre par matière (puces ; par défaut la matière courante), liste des fichiers (titre, chapitres, auteur, date,
  taille), bouton télécharger, bouton supprimer (si autorisé), bouton « Ajouter un fichier » (formulaire ci-dessus).
- Non connecté : message « Connecte-toi pour accéder à la bibliothèque » avec lien vers la page Compte.
- Bouton **Pack IA** (pour la matière filtrée ; désactivé sur « Toutes ») : génère le ZIP dans le navigateur
  (JSZip vendorisé) puis ouvre une popup avec le prompt et un bouton « Copier ».

**Contenu du ZIP** *(mon interprétation)* :
- `PROMPT.md` : le prompt (le même texte que la popup).
- `cours_officiels_<matière>.md` : chapitres/cours de l'app pour la matière (HTML converti en Markdown simple)
  + toutes ses questions avec bonnes réponses et explications.
- `fichiers/` : tous les fichiers uploadés de la matière.

**Prompt (brouillon, modifiable)** :
> Tu es mon tuteur de révision pour la matière « {matière} » (MIAGE). Je te joins : `cours_officiels_{matière}.md`
> (cours et QCM de référence de mon app de révision) et les fichiers de cours de mes camarades dans `fichiers/`.
> 1. Lis tout, en considérant le fichier « officiel » comme référence en cas de contradiction.
> 2. Fais-moi une synthèse structurée par chapitre (définitions, formules, pièges).
> 3. Puis interroge-moi : pose-moi les questions une par une, style QCM de l'app, corrige-moi, explique mes erreurs,
>    et reviens plus tard sur celles que j'ai ratées.
> Signale-moi ce qui manque dans les cours par rapport aux QCM.

## Laissé au réalisateur
Conversion HTML → Markdown, nettoyage des noms de fichiers, gestion d'erreurs réseau/quota, styles de la vue,
nommage exact des fonctions, ordre des scripts dans `build.py`, incrément du cache `sw.js`.
