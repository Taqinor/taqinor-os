# Vérification des preuves R1 (lot 17-c), 2026-12-05

Vérificateur indépendant, lecture seule. Ce rapport est confronté à trois sources :
- la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R1.md` ;
- les fichiers `C:/dev/taqinor-pile-revue/tmp/preuves/R1/` (scripts jN.mjs, sorties jN.json et jN.out, captures relues une à une) ;
- le texte des tâches dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l.921, 922, 925, 926, 927, 930, 1073, 1074, 1075, 1077, 1101), et le code de la branche dev-lot15.

Règle appliquée : une tâche est COCHABLE quand sa clause « fini quand » et sa « Preuve en direct » sont montrées par une capture nommée ou par une lecture du DOM rendu (.json ou .out). Une lecture d'API ne compte pas, un état injecté non plus. Les clauses Given/Then qui n'ont pas été rejouées sont listées.

## Défauts confirmés (bloquants)

### D1 : une date de photo vidée reste en vigueur (ACAL509, visible dans ACAL496)
- **Où** : `apps/web/src/scripts/roofPro11/mapDraw.ts::ensureImageCaptureFields`, fonction locale `valider` (l.544-551).
- **Mécanisme** : on vide « Date de la photo » mais on laisse la source. `lireImageCapture('', source)` refuse alors (« Date de la photo illisible… »). Le refus s'affiche sous le champ, mais `poserImageCapture` n'est pas appelé. La mémoire garde donc l'ancienne date.
- **Conséquences** :
  - `shadingUi.ts::imagerySun` (l.942) lit `dateImageCapturee()` et accepte l'ombre.
  - `imageCapturePourDocument` réécrirait cette date périmée à l'enregistrement.
- **Preuve en direct** : `j13.json`. Champ vidé, avec `derr` = « Date de la photo illisible… ». Ensuite heure 10,5 puis tracé : `c_heure_sans_date.status` = « Obstacle ajouté : hauteur estimée ~11,0 m (… soleil à 47,8° le 15/03 à 10,5 h solaire) ». L'écran montre donc une hauteur calculée avec une date qu'il affiche comme absente.
- **Correction minimale** : dans `valider`, remplacer la dernière ligne par `poserImageCapture(null); (lu.champ === 'date' ? d.e : s.e).textContent = lu.motif;`. Test à ajouter dans `mapDraw.test.ts` : « date vidée, source gardée ⇒ `dateImageCapturee()` vaut null et l'ombre est refusée ».

## Défauts annoncés par R1

| id | verdict | constat |
|---|---|---|
| ACAL496 | **faux (tel que décrit)**, mais D1 existe à côté | R1 dit que le champ date était vide (« HEURE SEULE, champ date vide »). Or les captures `j14_496_heure_sans_date.png` et `j14_496_sans_date_ni_heure.png` montrent toutes deux « Date de la photo » = 2026-03-15, avec sa source. Cette date a été tapée et enregistrée par j3 (`j3_509_date_saisie.png`, puis `j4.out` : `imageCapture` au layout), et elle est relue à l'ouverture. Dans j14, le cas « sans date ni heure » est donc en réalité « date sans heure », et le 15/03 n'est pas inventé. Le seul défaut réel est D1 (j13). |
| ACAL506 cl. 2 | **faux** | Les 2 appels sont `GET …/geocoding/-7.5898,33.5731.json` et `…/33.5731,-7.5898.json` (`j8.out`, `j9.out`). Ce sont des géocodages INVERSES : le couple tel quel puis le couple échangé. Ils viennent de `mapDraw.ts::proposerCoordonnees` (l.1661-1662 → `lieuDansLePays`), introduit par ACAL507, qui est cochée. Le texte d'ACAL507 le dit : « après ACAL507 le geste « coller des coordonnées » émet des requêtes réseau : la preuve « onglet Réseau vide » d'ACAL506 ne vaut que pour ACAL506 seule ». Aucune recherche par adresse n'est émise : le couple court-circuite le géocodeur (l.1675-1678). Aucune entrée de `decisions.yml` ne porte sur ces ids (grep vide). |

## Tâches annoncées PROUVEE

### ACAL492 : COCHABLE
- La ligne d'aide se lit « Ctrl + D · Dupliquer l'obstacle sélectionné » : vu dans `j1_492_aide_raccourcis.png`.
- Ctrl + D sans sélection affiche « Sélectionnez d'abord un obstacle à dupliquer. » dans `#rp9-status` : vu dans `j1_492_ctrlD_sans_selection.png` (toast) et `j1.json` (`ctrlD_sans`).
- Avec un obstacle, la copie se fait : `j2.json` donne `apres_ctrlD` = « Obstacle dupliqué… » et « Objets du site » passe de 1 à 2. Dans `j2_dup_citerne.png`, le bandeau liste 2 obstacles.
- Libellé de la palette ⌘K : non rejoué en direct. `git grep "Dupliquer la sélection"` ne rend plus rien.

### ACAL493 : COCHABLE (sous réserve de corriger la citation)
- Une hauteur tapée de 1,2 m est retenue : vu dans `j2_cheminee_h1.2.png`.
- L'obstacle porte une ombre dans l'accès solaire. Aucune capture nommée ne le montre : `j2_cheminee_h1.2.png` n'affiche pas la carte. La preuve est `j3.json`, à citer à la place de j2, et c'est une lecture du DOM rendu dans la même session :
  - avant : `acces_avant` = « Accès solaire : non renseigné — aucune obstruction… » ;
  - après : `acces_cheminee` = « moyenne du pan 96,1 %… du plus ombragé 86,5 % ».
- Le bandeau « Compte NON engageable » apparaît dès qu'un obstacle passe en « Deviné » : vu dans `j2_devine.png`.
- Persistance : après réouverture, la liste donne « Cheminée · … · hauteur 1,2 m » (`j5.out`, `j5_objets_reouverture.png`).
- Non rejoués :
  - champ vidé ⇒ hauteur retirée (jamais 0) ;
  - disparition du bandeau avec « Relevé sur place » ;
  - bandeau visible sans sélection.

### ACAL497 : COCHABLE AVEC ÉCART
- Avec date et heure déclarées, une ombre de 10,0 m donne la ligne « Ombre 1 : ombre 10,0 m → hauteur estimée ~11,1 m — à confirmer (déduite de l'ombre et du soleil déclaré) » (`j14.json`, `d_les_deux`).
- La note passe de −7 % à −17 % de production annuelle.
- « Effacer les ombres » vide la liste et la note revient à −7 % (`e_effacer`).
- `j14_497_ombre_tracee.png` montre le toast et le début de la ligne. La perte annuelle n'apparaît que dans `j14.json`.
- **Écart** : la Preuve en direct demande « une image avec un arbre et son ombre ». Le tracé a été fait sur fond neutre, car l'imagerie est indisponible (même cause qu'ACAL508). Aucune décision de `decisions.yml` ne couvre cet écart. L'orchestrateur doit l'acter, ou rejouer avec une imagerie.
- Persistance (enregistrer, rouvrir, la liste revient) : non rejouée.

### ACAL504 : COCHABLE
- 6 m sans provenance : `j13_504_6m_sans_provenance.png` montre quatre choses à la fois :
  - le champ vidé ;
  - l'erreur rouge « Provenance obligatoire… » ;
  - le toast « Hauteur non enregistrée — champ « Provenance de la hauteur » à renseigner. » ;
  - le focus sur « Provenance de la hauteur ».
- Le panneau « Bâtiment » (étages, hauteur d'étage, provenance, acrotère) est visible.
- 6 m avec « mesurée au télémètre » : la note dit « Hauteur saisie : 6,0 m (mesurée au télémètre). » (`j14_504_6m_telemetre.png`). Cette note est écrite par `batiment.ts` (l.147) à partir de `hauteurExtrusion`, origine `saisie`. C'est la même lecture que `shadingUi.ts::hauteurToitPourOmbrageM` (l.570-576).
- Non rejoués :
  - champ vidé ⇒ retour à la hauteur de dessin ;
  - persistance ;
  - extrusion 3D.

### ACAL509 : COCHABLE (le défaut D1 vit dans son code, une tâche de correction est à ouvrir)
- Saisie : `j3_509_date_saisie.png`.
- Enregistrement : `j4.out` relit `imageCapture` = {date, source} dans le layout. C'est l'API, donc un appoint seulement.
- Réouverture : `j5_509_reouverture_date.png` montre la date et la source relues. La page vient d'un contexte neuf, sans le bandeau « brouillon ».
- Non rejoués : refus d'une date future ou sans source.

### ACAL533 : NON COCHABLE
- 34 lignes listées : vu dans `j12b_533_tableau_30.png` et `j12b.out` (`nlignes` 34).
- Le clic sur une ligne sélectionne l'obstacle :
  - `j12b_533_clic_ligne.png` montre la 1re ligne en surbrillance ;
  - `j12b.out` donne `type` = cheminee, `h` = 1,3, alors que l'obstacle sélectionné juste avant était une citerne de 0,5 m.
- Filtres : vus uniquement dans `j12b.out` (Citerne 17, Citerne + Relevé 1, Lanterneau 15). **La capture nommée `j12b_533_filtre_citerne_releve.png` ne montre pas la liste filtrée** : elle montre la carte « Obstacle sélectionné ».
- La règle « provenances non mesurées d'abord » (`NON_ENGAGEABLE_PROVENANCES` = PLAN, DEVINE dans `apps/web/src/lib/obstacles.ts` l.62) n'a jamais été exercée : les 34 obstacles sont tous « Relevé » ou « Déclaré ».
- **Geste de rejeu manquant** :
  1. Passer un obstacle en fin de liste à « Deviné ».
  2. Ouvrir « Objets du site » en cliquant son titre, et capturer : la ligne « Deviné » doit venir en tête.
  3. Choisir Type = Citerne et Provenance = Déclaré par le client, faire défiler jusqu'à la liste et la capturer.
- Non rejoués :
  - clic sur une ligne d'un autre pan ;
  - bloc absent sans obstacle ;
  - « — » pour une hauteur absente.

## NON JOUABLE

### ACAL508 : non jouable confirmé
- `mapDraw.ts::ensureImageSourceNote` (l.507-508) sort sans rien écrire quand `opts.imagery` est vide.
- `frontend/src/features/calepinage/atelier/useAtelierBoot.js::imageryDesReglages` (l.91-95) rend `undefined` quand la société n'a ni `imagerie` ni `pays`. Sur la pile, `j1.json` le confirme : « le pays du site n'est pas réglé ». `j8.out` ne liste aucun `rp9-image-source`.
- Pour jouer la tâche, il faut écrire dans les réglages de la société (pays ou imagerie), ce qui est interdit au relecteur. Un vrai jeton n'est probablement pas nécessaire pour faire paraître la ligne, mais je ne l'ai pas vérifié.

### ACAL498 clause 1 : non jouable en direct, couverte par des tests
- Tests existants :
  - `backend/django_core/apps/calepinage/tests/test_traduction_layout.py::LesTypesDObstacleDeLAtelierSeTraduisent::test_climatiseur_garde_corps_et_citerne` : climatiseur → CLIMATISEUR, garde_corps → GARDE_CORPS, citerne → NATURE_INCONNUE ;
  - le test voisin `test_chaque_valeur_de_l_enum_du_contrat_est_traduisible` ;
  - `apps/web/src/scripts/roofPro11/entreeMoteur.test.ts` › « ACAL498 — typeObstacleMoteur = TYPES_MOTEUR du serveur » (parité navigateur/serveur).
- **Non exécutés ici** : le worktree n'a pas de `node_modules` (`npx vitest` → `ERR_MODULE_NOT_FOUND`).
- La « Preuve en direct » d'ACAL498 ne demande que la clause 2 (« climatiseur et citerne posés, document enregistré et rouvert, type conservé »). Elle est vue dans `j5_objets_reouverture.png` et `j5.out`.
- Le menu montre les 6 anciens types, puis les 6 nouveaux, puis « Autre » en dernier (`j1.json`, `card`).
- Je laisse la décision de cocher à l'orchestrateur.

## Remarques facultatives (hors verdict)
- `shadingUi.ts::renderList` (l.1423) écrit encore « Hypothèse de prise de vue affichée ci-dessus — pas une mesure. ». Depuis ACAL496, aucune hypothèse n'est affichée : le libellé est périmé.
- Après « Effacer les ombres », la barre d'état garde « Obstacle ajouté… » (`j14.json`, `e_effacer.status`).
- L'accès solaire reste à 78,6 % alors que la note passe de −7 % à −17 %. Ce sont deux calculs distincts (`ctx.shadeAnnualFactor` d'un côté, l'accès par module de l'autre). Non instruit.
- ACAL504 : 6 m est égal à l'hypothèse de dessin de 6 m, donc le chiffre d'ombrage ne peut pas bouger. Une valeur différente de 6 montrerait l'effet sur l'ombrage.
- ACAL533 : le bloc a été ouvert par `page.evaluate(open=true)`, pas par un clic sur son titre.
