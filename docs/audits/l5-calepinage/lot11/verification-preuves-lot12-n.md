# Vérification indépendante des preuves P8 (lot 12, n)

Date : 2026-12-05. Vérificateur neuf, lecture seule sur le produit.
Entrées : trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P8.md`, captures et JSON de
`C:/dev/taqinor-pile-revue/tmp/preuves/P8/` (ouverts : v6_apres_changement.png, d2_211_doc.png, m1_219.png,
g3_regler_panneau.png, g1_212_apres.png, mq_documents.png ; v6.json, v5.mjs, v6.mjs, g3.json, m1_219.json, k2.json,
k2.mjs, k1_211.json, t1.json). Code lu sur la tête `dev-lot13` (d26f82286). La pile servait 2a28c75b2.
Règle appliquée : D-ACAL-179 (`docs/audits/decisions.yml`, la maquette v2 fait foi sur une taille ou un en-tête).

Écart pile / tête sur les fichiers en cause (commande :
`git diff --stat 2a28c75b2 HEAD -- 55-etape-documents.css GroupesPretAEnvoyer.jsx Pourquoi.jsx documents/ pret_a_envoyer.py clavier.ts EtapeToit.jsx`) :
seul `apps/web/src/scripts/roofPro11/clavier.ts` a changé (+9, commit 4b4406161). `git merge-base --is-ancestor`
: 4b4406161 est dans HEAD, PAS dans 2a28c75b2. Tous les autres constats ci-dessous valent donc aussi pour la tête.

## A. ACAL1931 (trace : PROUVEE) — verdict : PAS COCHABLE

Ligne lue en entier : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` l. 1849.

| clause | prouvée ? | preuve |
|---|---|---|
| 1. Une conception changée sans relancer laisse les cinq cartes à l'écran | OUI | v6_apres_changement.png : 5 cartes (Plan de pose, Schéma, Note de calcul, Rapport d'étude, DXF) ; v6.json `cartes` = 5 entrées. Le changement est un `POST layout/` par l'API (v5.mjs : dernier module retiré), simulation périmée. |
| 2. « Plan de pose, Note de calcul, Plan DXF grisés avec leur motif » | PARTIELLE | Seule la Note de calcul est indisponible : vignette à 0,55 d'opacité (`55-etape-documents.css` l. 165), icône de téléchargement grisée, motif servi « simulation périmée… ». Plan de pose et DXF sont « Prêt » parce que le serveur les dit disponibles (cartesGuide.js::cartesGuide lit `entree.disponible`). La règle (indisponible ⇒ grisée + motif) est vue ; l'état de 2040 (trois cartes de `sorties/` indisponibles, ou `MOTIF_SORTIES_ILLISIBLES`) n'est pas reproduit. Réserve acceptable : la parenthèse décrit l'état de 2040. |
| 3. L'en-tête dit la version enregistrée la plus récente / « l'heure suit l'enregistrement » | NON (chemin du défaut non joué) | « Faits à partir de la version enregistrée à 02:03 » = `modifie_le` 01:03:58 UTC (+1 h, Casablanca) : juste, mais lu après un rechargement complet (v6.mjs : `page.goto` neuf) et après un enregistrement fait par l'API. Le défaut d'origine était un état NON rafraîchi dans la même session (cause écrite dans la tâche ; correctif `PanneauDocuments.jsx::PanneauDocuments`, `useResource(... { id, enregistreLe })`, et `CoqueAtelier.jsx` l. 354 `enregistreLe={derniereVersionLe \|\| enregistreLe}`). La trace le dit elle-même : « le rafraîchissement sans rechargement n'a pas été joué ». |

Geste exact à rejouer : cal 211 (ou une copie), atelier guidé 1440 × 900, étape Documents, lire l'heure de l'en-tête ;
attendre une minute ; étape Panneaux, retirer ou déplacer un panneau, cliquer « Enregistrer le calepinage » ; SANS
recharger, cliquer « Documents » dans le rail ; capturer : 5 cartes, Note de calcul grisée avec son motif, et l'heure
de « Faits à partir de la version enregistrée à … » égale à « Enregistré à … » de l'en-tête de l'atelier (nouvelle minute).

Constat annexe (correctness, hors périmètre strict d'ACAL1931) : la pastille de la Note de calcul dit « Sans objet pour
ce projet » alors que le motif servi dit « simulation périmée » (v6.json) ou « Conception enregistrée — il manque le … »
(d2_211_doc.png). Cause : `frontend/src/features/calepinage/documents/ColonneDocuments.jsx::etatDeLaCarte` (l. 33) traduit
TOUT « indisponible sans `manque` mais avec motif » en « Sans objet pour ce projet » (pensé pour le pompage, N2 lot 11).
Correctif attendu : réserver « Sans objet » à un code servi qui le dit (ou au pompage) ; sinon « Pas encore prête » + motif.

## B. Défauts

### ACAL1971 — CONFIRMÉ (clause 2 non faite), non corrigé sur la tête
- Clause 1 vue : g3_regler_panneau.png montre l'étape Toit, panneau « OBSTACLE SÉLECTIONNÉ » ouvert sur la cheminée ;
  g3.json `temoin_selectionne:false`, `regler_selectionne:true`. Réserve : cal 219 n'a qu'un obstacle, la sélection
  « du fautif parmi plusieurs » n'est pas discriminée.
- Clause 2 : g3.json `contient_Selectionnez:false` ; la ligne HTML ne contient que le titre, le détail « Cheminée /
  souche dépasse du pan Zone 1 », le « ? » et « Régler dans Toit ».
- Cause : `frontend/src/features/calepinage/commun/GroupesPretAEnvoyer.jsx::Ligne` n'écrit que `libelle` et
  `valeur_texte` ; le geste n'apparaît que dans la bulle du « ? » (`ContenuPourquoi`, `gesteServi`). Le serveur sert
  `geste="Déplacer l'obstacle"` (`backend/django_core/apps/calepinage/services/pret_a_envoyer.py::controle_obstacle_hors_pan`).
  Grep « Sélectionnez l » dans le front et le back : aucune occurrence. Aucun bloc ACAL1971 dans `PretAEnvoyer.test.jsx`
  (le test rouge prescrit n'existe pas) ; seuls le serveur (cible.champ) et EtapeToit.jsx portent ACAL1971.
- Correctif attendu : le serveur sert pour `obstacle_hors_pan` à régler un geste « Sélectionnez l'obstacle « Cheminée »
  et ramenez-le dans le pan Zone 1 » ; `Ligne` l'écrit sous le détail quand `cible.champ` est servi (+ cas de test).

### ACAL1725 — CONFIRMÉ, non corrigé sur la tête
- d2_211_doc.png (cal 211, 17 contrôles, 5 points) : la liste est coupée sous « Chutes de tension des câbles », le
  groupe Résultats (1 point) est invisible. m1_219.png / m1_219.json : `cdoc-groupes` ch 537 / sh 579, lignes
  `verdict_electrique` et `ratio_dc_ac` `vis=false`, groupe Résultats coupé. La clause « Électrique et Résultats visibles
  ou repliés avec leur compte, sans liste à défilement » n'est pas tenue.
- Cause : `frontend/src/styles/calepinage/55-etape-documents.css` `.cdoc-groupes { flex: 1 1 auto; min-height: 0;
  overflow-y: auto; }` (l. 57-58 ; seul l'écran ≤ 900 px le remet à `visible`) ; aggravé par des détails servis de 6 à
  8 lignes affichés en entier (`GroupesPretAEnvoyer.jsx::Ligne`, `valeurAffichee`), alors que la maquette v2 montre un
  détail d'une ligne.
- Correctif attendu : retirer la hauteur contrainte/le défilement de `.cdoc-groupes` (la colonne entière défile si besoin)
  et couper `.cdoc-ligne-detail` à 1-2 lignes (texte entier dans le « ? ») ; test « aucune hauteur fixe ».
- « Autres contrôles — N bons » : FAUX comme défaut. `GroupesPretAEnvoyer.jsx::Groupe` replie un groupe SANS point sous
  son propre nom (« Panneaux — 1 bon · 5 pour information ») comme l'exige la tâche ; « Autres contrôles » n'est que le
  reste d'un groupe qui porte des points (mode `serre`), cas que la tâche ne règle pas. À garder en remarque.

### Le « plafond de 15 contrôles »
- Seule ACAL1725 parle de « quinze contrôles » (grep du plan, l. 1773 ; aucune décision ne le fixe). Ce n'est pas un
  plafond : c'est le compte du calepinage 1945 au moment du constat (« 9 contrôles sur 15 »). Le critère de fin est
  « aucun défilement interne pour voir les points à régler », quel que soit le compte servi.
- Mauvais périmètre : mesurer « ≤ 15 contrôles » est hors sujet ; le compte est une donnée servie (17 sur cal 211,
  16 sur cal 219 d'après les captures). La mesure juste : à 1440 × 900, `scrollHeight == clientHeight` sur
  `.cdoc-groupes` (ou absence de conteneur défilant) et chaque ligne `a_regler`/`bloquant` visible, sur un calepinage
  à 5 points ou plus. La prémisse « 15 » ne rend donc pas la tâche caduque.

### ACAL1726 — CONFIRMÉ en partie (exigence réelle), le reste est donnée d'essai
- Tenu (d2_211_doc.png) : colonne d'aperçu avec « Aperçu »/« Télécharger », pastille par carte, « Générer le devis → »,
  bandeau bleu au-dessus de 900 px.
- Non tenu, exigé par la tâche (« la colonne d'aperçu montre la première page du document choisi ») : la carte choisie
  par défaut est le Plan de pose, pièce PDF de `sorties/` ; `frontend/src/features/calepinage/documents/ApercuDocument.jsx::ApercuDocument`
  ne charge une vraie page que pour `apercu === 'html'`, et le serveur n'en sert que pour `rapport_etude`
  (`services/documents/__init__.py::MISES_EN_PAGE`). Le Plan de pose, le Schéma, la Note et le DXF montrent donc
  TOUJOURS le modèle (« Modèle de page de ce document »), quelles que soient les données. Écart de code, pas d'essai.
- Correctif attendu : rendre la première page du PDF servi (pdfjs-dist est déjà une dépendance du front) dans la feuille
  pour les pièces PDF disponibles ; garder le modèle pour le DXF et les pièces indisponibles. Le verdict FIDÈLE d'un
  relecteur neuf manque aussi.

### ACAL1834 — PAS COCHABLE ; écarts triés
- Exigé et absent : la planche v1 | v2 | réel avec mesures des deux côtés et verdict d'un relecteur neuf, OU chaque écart
  avec sa correction chiffrée (la trace dit « correction chiffrée non établie »).
- Aperçu générique : pour ACAL1834 il est conforme à la règle « jamais fabriqué » (dit « Modèle de page ») ; l'exigence de
  la vraie page relève d'ACAL1726 (ci-dessus).
- Plus de groupes et de lignes, Électrique en tête : donnée d'essai (contrôles servis : 16-17 contre 10 sur la maquette ;
  le groupe au pire état passe en tête, `GroupesPretAEnvoyer.jsx`, règle H3 ; la maquette a son seul point dans Toit).
- Bandeau « Site non localisé » : donnée d'essai (copies non localisées) ; à rejouer sur un calepinage localisé.
- Liste défilante : ACAL1725 (hors périmètre de 1834 par son texte).
- Écart de code réel visible à la comparaison : détails de lignes de 2 à 8 lignes contre une ligne sur la maquette
  (même correctif que 1725).

### ACAL1729 — défaut vu sur la pile, CORRIGÉ sur la tête par 4b4406161 (lecture de code ; à rejouer)
- k2.json : Entrée ⇒ `keydown`/`keyup` sans `click`, `aria-expanded` reste `false` (2 fois) ; Espace ⇒ `click`, `true`.
  Ce motif (pas de clic synthétique sur Entrée) est celui d'un `preventDefault` sur `keydown`.
- Cause : `apps/web/src/scripts/roofPro11/mapDraw.ts` pose un écouteur `keydown` sur `document` qui appelle
  `clavier.ts::createClavier.frappe` ; sur 2a28c75b2 `frappe` annule Entrée (raccourci « poser ») sur toute cible hors
  INPUT/TEXTAREA/SELECT. Le front importe ce module (`frontend/vite.config.js` alias `@roofpro` → `scripts/roofPro11`).
  La cause écrite dans la tâche (`Pourquoi.jsx`) est fausse.
- Couverture : le « ? » visé est un `<button type="button" class="cdoc-aide">` (k1_211.json `rowhtml`) ; sur la tête,
  `clavier.ts::estControleActivable` (`closest('button, a[href], [role="button"], summary')`) fait rendre `null` à
  `frappe` avant tout `preventDefault`. Les autres écouteurs `keydown` (layoutEditor, annulerAtelier, altTracker,
  CoqueAtelier, RaccourcisAtelier) ne touchent pas Entrée (grep). Test unitaire `clavier.test.ts` « ACAL1728 » lu, non
  exécuté (pas de node_modules dans ce worktree). Reste : rejouer k2.mjs sur une pile ≥ 4b4406161.

## C. Non jouées

### ACAL1983 — impossible en direct sans écriture au catalogue
- Les données d'une fiche viennent UNIQUEMENT du produit Stock de la société (`services/electrique.py::resoudre_materiel`
  → `apps.stock.selectors.specs_for_produit`) ; aucune surcharge par calepinage. Sans un module à fiche incomplète déjà
  présent dans une société de la pile, le cas « module » demande une écriture au catalogue.
- Minimum si l'écriture est permise (pile jetable) : un produit module d'essai copié avec Vmp vidé, désigné en
  `module_produit` sur une copie de calepinage ; étape Documents ; lire le bouton et son clic.
- Ce qui est déjà établi : le chemin serveur est commun au module et à l'onduleur (`pret_a_envoyer.py::controles_electriques`,
  `geste='Compléter la fiche%s' % _DU_ROLE[role]`), testé pour le module (`test_pret_a_envoyer.py` l. 257) ; la variante
  onduleur est vue en direct (g1_212_apres.png). Point à surveiller : la cible est `?onglet=materiel-electrique`
  (`CIBLE_MATERIEL`) — le panneau « Matériel électrique », pas la fiche produit ; la tâche dit « qui ouvre la fiche ».

### ACAL1985 — jouable sans écriture
- Trois écrans mesurés et conformes (t1.json) ; le relevé à 54/15 est conforme à la maquette Telephone.dc.html : par
  D-ACAL-179 la maquette fait foi, l'écart au texte (52/14) n'est pas un défaut.
- Démarrage rapide : t1.json `dr: []` — RIEN n'a été mesuré, pas même le bouton désactivé.
- Geste sans écriture : ouvrir `/calepinage/reglages/demarrage-rapide` dans Playwright avec `page.route` sur la lecture
  du profil de départ (`calepinageApi.parametres.profilDepart`) ou des réglages, réponse modifiée EN MÉMOIRE pour qu'un
  réglage soit vide ; le bouton « Remplir le réglage vide » s'active ; mesurer classe `.cal-bouton-or.cal-bouton-or-grand`,
  hauteur, rayon, graisse, ombre ; NE PAS cliquer. À défaut, mesurer le bouton désactivé (taille, rayon, graisse,
  classe) en notant que l'ombre y est retirée par conception (`50-coque-atelier.css` l. 185-186 `:disabled { box-shadow: none }`).

## Ce qui n'est pas couvert
- Aucun rejeu en direct par ce vérificateur ; aucun test exécuté.
- ACAL1971 clause 1 avec plusieurs obstacles ; ACAL1983 cible « ouvre la fiche » non tranchée.
