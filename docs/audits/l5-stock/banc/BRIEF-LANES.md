# Brief commun des lanes d'écran — Stock L5 (front)

Tu construis UN écran (ou deux) à l'identique de sa planche approuvée. **La planche fait foi** : boîtes, tailles, couleurs, textes.

## Lire d'abord (dans cet ordre, une fois)
1. ta planche : `docs/audits/l5-stock/maquettes/captures/<Nom>.png` (regarde-la avec Read) et sa source `maquettes/sources/<Nom>.html`
   (les valeurs exactes : px, graisses, couleurs ; `[[v:genre:taille]]` = `<Vignette genre taille>`, `[[i:nom:taille]]` = `<Icone nom taille>`) ;
2. la partie de TON écran dans `amelioration/A2-ecrans-*.md` (gestes, états, règles) ; `amelioration/A2-HARMONISATION.md` PRIME (table de vérité A, tes corrections en B) ;
3. `ROUTES-SERVEUR.md` et les échantillons JSON que ton écran lit (`backend/django_core/apps/{stock,installations}/contract_samples/`) ;
4. le socle : `frontend/src/features/stock/{vues.js,coque/*,commun/*,dessin/*}`, `frontend/src/styles/stock/{72,73,75}*.css`.

## Le socle, à réutiliser (ne pas le recopier, ne pas le modifier)
- La coque pose bandeau, rail, onglets. Ton écran rend seulement ce qui est à droite du rail (bureau : 1304 × 796 px, `--st-hauteur`) ou au-dessus des onglets (téléphone).
  Bureau : `<SousTitre>`, `<ActionBandeau>`, `<TitreBandeau>` (de `coque/Bandeau`). Téléphone : un `h1` par écran (`TeteTelephone`).
- `lectures`, `adresses` (`commun/api`), `useLecture`, `useEnvois` (TOUTE écriture passe par `envoyer`), `mots.js` (`quantite`, `jour`, `heure`, `compte`…), `Pieces.jsx`.
- CSS : uniquement ton fichier `styles/stock/NN-…-l5.css`, tout sous `.stock-l5`, préfixe de classe propre à ton écran, couleurs par les jetons `--st-*`
  (une couleur qui manque : `rgb()`, jamais d'hexadécimal). Fichier de style en ligne interdit, sauf une largeur calculée.
- Un morceau à toi qui dépasse 300 lignes se découpe dans `ecrans/<ton écran en minuscules>/`. Aucun bloc de 6 lignes identique à un autre fichier (garde CI).

## Règles qui ne se discutent pas
- **Aucun chiffre inventé.** Tout vient du serveur. Une donnée que le serveur ne sert pas encore : la zone est absente, ou dit « à renseigner » ; note-la dans ton rapport.
  Une section `null` n'est ni un zéro ni une carte vide. Les chiffres de la planche vivent seulement dans le banc.
- Les quatre mots « En stock », « Promis », « Disponible », « En route » viennent des clés servies ; l'écran n'en recalcule aucun. Zéro sigle à l'écran.
- Prix d'achat et montants : seulement si servis ET avec le droit `prix_achat_voir` (`features/stock/useVoitPrixAchat`), avec la mention « visible par vous seulement ». Jamais au téléphone.
- Droits : lire `droits` servi par `aujourdhui/` ou les permissions du compte (`hooks/useHasPermission`), jamais un nom de rôle.
- Un geste refusé (409 `depassement`) montre `lignes[].message`, puis propose de passer quand même (`accepter_depassement: true`, même clé).
- Après une validation : « Enregistré · Annuler » (annulation par le serveur, jamais effacer à l'écran seulement).
- Un seul bouton doré par écran ; cibles ≥ 44 px (bureau) / 48 px (téléphone), 56 px l'action principale ; texte ≥ 12 / 13 px ; état = couleur + forme + mot.
- Tout bouton visible FAIT ce qu'il dit : il mène à une adresse routée (`module.config.jsx`) ou appelle une route existante ou écrite dans ROUTES-SERVEUR.md. Sinon il n'est pas affiché
  et tu le dis. Rien de l'écran d'avant ne se perd : une fonction que la planche ne montre pas reste ouverte par « Plus d'actions » ou par `/stock/catalogue`.
- États à écrire même s'ils ne sont pas dessinés : chargement, panne (Réessayer), vide, droit absent. Fenêtre plus étroite (1180 × 820) et contenu plus long : ça défile dans la carte, rien n'est coupé.
- Français simple, phrases courtes, jamais de tiret long, pas de « tu », pas de jargon.

## Clés décidées en cours de route (lot 1 serveur)
`nom_court` (jamais vide) et `rangement` (« allée B, B1 » ou null) sur les articles de `produits/`, `produits/<id>/` et les lignes de `gestes/a-charger/` : au téléphone et dans les phrases, `nom_court ?? nom` ; `rangement` omis s'il est null.
`droits.demander_au_bureau` de `aujourdhui/` : le bouton « Demander au bureau » (`POST /installations/demandes-achat/`, sans prix) n'est montré que s'il est vrai. Ligne de chantier : `lectures.aCharger(installation)` (a_charger.json).

Disponible négatif : jamais « −2 » ; `libre(disponible)` (`commun/mots.js`) donne 0 et le manque (« 0 », « il en manque 2 » en brique).

Lot 1 serveur, ajouts : `adresses.sortir` {source, installation, note, accepter_depassement, lignes:[{produit, quantite}]} -> {mouvements, a_verifier}, 409 `depassement` comme charger ; `journal/?genre=a,b` ; `exporterJournal(filtres)` ; `produits/?emplacement=<id>` (« Tous les lieux ») ;
`demandes[].statut`, `statut_libelle` ; « Libérer » = `adresses.liberer(chantier)` {produit, motif} (promesses_chantier.json) ; dire avant de confirmer qu'une promesse libérée peut être reposée au prochain recalcul du chantier. « Demander au bureau » est ouvert au technicien.

**Unité et noms (défaut trouvé à la première relecture).** Sur `produits/`, `unite` est un IDENTIFIANT ; toujours `uniteDe(article)`, jamais `p.unite`. Noms : `nomCourt(article)`, « 72 panneaux Jinko » : `nombreDe(n, article)` (`commun/mots.js`).
Les routes à listes sont PAGINÉES (`{count, next, results}`) : compter avec `count`, jamais la longueur d'une page. `resolveCode` rend `{ type: 'produit' }` en minuscules.

**Clé d'un geste.** `envoyer` reçoit une `cle` STABLE tenue par l'écran (`useState(makeOpId)`), la même pour un second appui, une panne ou « quand même » (409) ; une neuve seulement après une réussite. Sans elle, deux appuis = deux gestes.
`envoyer` peut rendre `{ etat: 'garde' }` (réseau ou panne 5xx) : TOUJOURS le lire, ne jamais dire « envoyé » dans ce cas. Un geste qui engage un tiers (courriel, « envoyée ») ou dont la suite a besoin de la réponse (créer un bon) passe `gardable: false` : la panne est levée, rien n'est gardé.
`useEnvois().gardes` = les gestes qui attendent (`{ cle, titre, url, corps }`) : à l'ouverture, un écran qui vise la même chose (même commande, même chantier, même ligne) le DIT et ne propose pas de le refaire.
Un état d'écran (succès, clé, saisies) appartient à SON sujet : `key={id}` quand la commande, le chantier ou le comptage change.
Texte second sur la carte nuit : `--st-nuit-detail`.
Recevoir en deux appels (créer, puis confirmer par id) ne se garde pas hors ligne : une seule route avec la clé (`bons-commande-fournisseur/<id>/recevoir/`, vérifie ce qu'elle rend).

## Le banc
Ajoute `banc/ecrans/<Nom>.mjs` : `export default { url, qui: 'reda'|'omar'|'youssef', maintenant?, reponse(chemin, query, methode), prep?(page) }`. `reponse` sert les données de la TABLE DE VÉRITÉ
dans la forme EXACTE de l'échantillon du serveur (chemins sans `/api/django` : `/stock/journal/`) ; `base.mjs` a déjà articles, lieux, fournisseurs.
    cd frontend && (npx vite --port <TON PORT> --strictPort --host 127.0.0.1 > /tmp/vite-<port>.log 2>&1 &)
    PORT=<port> node docs/audits/l5-stock/banc/capturer.mjs <Nom>
Puis REGARDE `banc/captures/<Nom>-paire.png` (planche à gauche, réel à droite) avec Read et corrige. Recommence jusqu'à ce que la paire soit la même au pixel près ou presque :
mêmes blocs, mêmes positions (± 2 px), mêmes textes. Mesure les écarts (rends aussi `maquettes/<Nom>.dc.html` si besoin). `deborde`, `petits`, `basses`, `erreurs` vides, `dores` = 1 (0 pour Plus).
La planche est l'état ; si le serveur ne permet pas un texte de la planche, dis-le, ne le code pas en dur.

## Tests et fin
- Un fichier de test vitest à côté de l'écran : importe les ÉCHANTILLONS du serveur (`?raw` ou import JSON, voir les tests existants qui importent `contract_samples`), monte l'écran dans
  `ContexteStock.Provider`, et couvre : le contenu, le geste principal (corps envoyé), une panne, un droit absent, une section `null`. Test de prix si l'écran en porte.
- `npx eslint <tes fichiers>` et `npx vitest run <ton test>` verts. Ne lance ni build, ni suite entière, ni e2e.
- Tu ne modifies que TES fichiers (écran, son dossier, son CSS, son test, ses fichiers du banc). Autre besoin : dans le rapport.
- Commits sur ta branche, puis `git push -u origin HEAD`. Arrête ton vite (`kill` de TON pid seulement). Pas de PR.
- Rapport de 15 lignes au plus : SHA, verdict honnête de ta paire (écarts restants chiffrés), données ou routes qui manquent au serveur, ce qui n'est pas vérifié.
Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

Dossier temporaire PARTAGÉ entre agents : tes scripts vont dans TON sous-dossier (`<temporaire>/<écran>-<port>/`), jamais à la racine ; n'écrase ni n'exécute un fichier que tu n'as pas écrit.
