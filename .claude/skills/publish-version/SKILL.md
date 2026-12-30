---
name: publish-version
description: Publie une nouvelle version de l'application (X.Y.Z) — commit de version, tag annoté local vX.Y.Z, push de main, note de version à copier, puis passage à la version -SNAPSHOT suivante. À utiliser quand le dev demande de publier ou mettre en ligne une version, ou de poser un tag de version (ex. `/publish-version 0.5.3`). Pas pour « release » seul, qui désigne les notes de version (release.md).
---

# publish-version — publier une version

Arguments : `/publish-version <X.Y.Z> [<version SNAPSHOT suivante>]`, ex. `/publish-version 0.5.3` ou `/publish-version 0.6.0 0.7.0-SNAPSHOT`. Sans deuxième argument, la version suivante est **X.Y.(Z+1)-SNAPSHOT** (Q172 b1).

Suivre `CLAUDE.md` en tout (discussion en français ; commits en anglais ; section « Mise en ligne »).

## Autorisation (Q172 a1)

- **`/publish-version …` tapé par le dev vaut go** pour toute la procédure ci-dessous : commits de version, tag annoté **local**, push de `main`.
- Si le skill est chargé depuis une demande en mots (sans la commande), présenter le plan (version, SNAPSHOT suivante, note de version) et attendre « go ».
- Le go ne couvre jamais : **pousser un tag de version**, lancer ou relancer le workflow (Run workflow, Re-run), changer un réglage GitHub, pousser en force, commiter un fichier étranger à la procédure. Le push du tag lance le déploiement : **c'est le dev qui le fait**.
- Ne pas utiliser `npm version` (il crée un tag) : modifier les fichiers à la main.

## 1. Vérifier (s'arrêter et expliquer au premier échec)

- Branche `main` ; `git fetch origin` ; `git status -sb` : ni en retard ni divergente de `origin/main`.
- Aucune modification en attente dans les fichiers suivis (`git diff --quiet && git diff --cached --quiet`). Les fichiers non suivis restent de côté : les citer au dev, ne pas les ajouter.
- Le tag `vX.Y.Z` n'existe ni en local (`git tag -l vX.Y.Z`) ni sur `origin` (`git ls-remote --tags origin vX.Y.Z`), et X.Y.Z est plus grand que le dernier tag (`git tag --sort=-v:refname | head -1`).
- `release.md` : la première section est la version `-SNAPSHOT` en cours et elle n'est pas vide (sinon rien à publier : le dire au dev). Relire ses entrées selon les règles de `CLAUDE.md` (anglais, seulement corrections et améliorations, aucune référence interne).
- Préfixer les commandes Node par `source ~/.nvm/nvm.sh && …` :
  - `npx tsc --noEmit -p .`
  - `npx vitest run --dir tests` (pas `npm test` en local : il ramasse les copies de `.claude/worktrees/`) ;
  - build dans le dossier temporaire du chat : `npx vite build --outDir <scratchpad>/dist-check --emptyOutDir` (le `dist/` local peut appartenir à un autre utilisateur : EPERM). Le `index.html` produit doit pointer vers `/Enemy-Action-Kharkov-Bot/assets/…`.

## 2. Commit de version

- `package.json` : `"version": "X.Y.Z"` ; `package-lock.json` : les **deux** champs `"version"` du projet (racine et `packages[""]`) ; `release.md` : titre `## <version>-SNAPSHOT` → `## X.Y.Z`.
- Commit sur `main` : message `Version X.Y.Z`, suivi de la ligne d'attribution en vigueur.

## 3. Tag annoté, en local seulement

`git tag -a vX.Y.Z -m "Version X.Y.Z"` sur ce commit.

## 4. Push de `main`, sans le tag

- `git push origin main` — jamais `--tags`, `--follow-tags` ni `git push origin vX.Y.Z`.
- Contrôle : `git ls-remote --tags origin vX.Y.Z` ne renvoie rien. GitHub peut afficher « Changes must be made through a pull request » : le push est accepté si la ligne `… main -> main` apparaît.

## 5. Version SNAPSHOT suivante

- Version : le deuxième argument, sinon X.Y.(Z+1)-SNAPSHOT.
- Mêmes trois fichiers : les deux `package*.json`, et dans `release.md` une section vide `## <SNAPSHOT>` au-dessus de `## X.Y.Z`.
- Commit `Version <SNAPSHOT>` (ligne d'attribution), puis `git push origin main`.

## 6. Compte rendu au dev

1. **La note de version à copier** : la section `## X.Y.Z` de `release.md`, de son titre à la section suivante exclue, dans un bloc ```markdown.
2. **La commande du déploiement**, que le dev lance lui-même, dans son propre bloc `bash` :
   `git push origin vX.Y.Z`
3. **Toujours rappeler les deux réglages GitHub** (sinon la page s'affiche sans CSS ni script, ou le déploiement est refusé) :
   - Settings → Pages → Build and deployment → Source = **« GitHub Actions »** (et non « Deploy from a branch ») ;
   - Settings → Environments → github-pages → Deployment branches and tags = règle de type **Tag**, motif **`v*`** (sinon : « Tag … is not allowed to deploy to github-pages due to environment protection rules »).
4. **Si le déploiement échoue**, gestes du dev (l'IA ne les fait jamais) :
   - relancer : Actions → Deploy to GitHub Pages (https://github.com/4-the-mankind/Enemy-Action-Kharkov-Bot/actions/workflows/deploy.yml) → Run workflow sur le tag ;
   - build et déploiement verts mais la page en ligne reste le `index.html` source (`…/src/game/main.ts` répond 200) : Settings → Pages (https://github.com/4-the-mankind/Enemy-Action-Kharkov-Bot/settings/pages) → **Unpublish site**, puis sur le dernier run du tag **Re-run all jobs**.
5. **Après le déploiement**, quand le dev dit que c'est en ligne : `curl` de https://4-the-mankind.github.io/Enemy-Action-Kharkov-Bot/ avec un paramètre anti-cache (ex. `?v=<horodatage>`) ; la page doit charger des fichiers `/Enemy-Action-Kharkov-Bot/assets/…`, et `…/src/game/main.ts` doit répondre 404.
6. Résumer : commits et tag créés, ce qui est poussé (`main`) et ce qui ne l'est pas (le tag), fichiers non suivis laissés de côté.
