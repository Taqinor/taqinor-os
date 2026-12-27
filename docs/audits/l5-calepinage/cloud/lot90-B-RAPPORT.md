PRÊT À JUGER a622ef1f0f

Lot gelé à ce commit. B76 à B81 ne sont pas dans ce lot : ils partent au lot 91 (`lot91-B-RAPPORT.md`, branche `lot91/cloud-b-ecran`).

# Lot 90 — cloud B (écran) : rapport

Branche `lot90/cloud-b-ecran`, tirée de `11dee73e6c`. Pour B1 et B2, aucune base n'était disponible. Depuis B3, une pile locale semée
(`seed_demo`) sert aux tests serveur et à des mesures Chromium, dites tâche par tâche. Les gestes « à rejouer » restent à faire.

## B1 — « % de votre consommation » : corrigée

- **Commit** : `74bc71fc15`.
- **Cause** : le taux affiché (`taux_couverture`) est celui de la CONCEPTION du lead (`taux_source: conception`), un autre
  calcul que les énergies de la simulation montrées à côté. Ce n'est donc pas « production ÷ consommation », contrairement
  à l'hypothèse du brief.
- **Correctif** : la vue sert `autoconsommation.part_consommation` (kWh autoconsommés ÷ kWh consommés) et `part_definition`,
  à la lecture seulement (l'empreinte des documents ne bouge pas). `production/chiffresServis.js::partServie` la lit pour
  tous les écrans.
- **Tests** : `PartDeLaConsommationTest` (`test_calx70_resultat_sert_la_simulation.py`, module joué : 69 OK) ;
  `production/lectureUnique.test.jsx` + `client/VueClient.test.jsx` (134 OK).
- **Fichiers** : `services/suppositions.py`, `views/electrique.py`, `contract_samples/calepinage_resultat.json`,
  `production/chiffresServis.js`, `TuileCouverture.jsx`, `TuilesResultat.jsx`, tests.
- **À rejouer** : dossier avec batterie, étape Résultats, 1440 × 900 puis 390 × 844 : le pourcentage doit être égal à
  kWh autoconsommés ÷ kWh consommés affichés (4 718 / 5 856 ⇒ 81 %). Même chiffre à l'étape Panneaux et sur la vue client.
- **Reste hors périmètre** : le devis PDF et le rapport d'étude (`services/rapport/synthese.py`,
  `rapport/autoconsommation.py`) lisent toujours `taux_couverture` et peuvent encore dire 99 %.

## B2 — étape Électrique, « Onduleur à désigner » : corrigée, sans reproduction du cas exact

- **Commit** : `32204b9100`.
- **Cause, trouvée par lecture du code** : le sélecteur affichait « Onduleur à désigner » pendant la lecture de l'onduleur
  ou après son échec, et la phrase « non proposé » servie dans les avertissements n'était pas affichée à cet endroit. Le
  dossier précis du constat n'a pas pu être rejoué ici.
- **Correctif** : le sélecteur nomme le modèle du calcul, sinon dit « Lecture de l'onduleur en cours… » ou « Onduleur non
  lu » ; la raison « non proposé » est écrite dessous.
- **Test** : `electrique/EtapeElectrique.carteOnduleur.test.jsx` (2 tests ajoutés ; une assertion existante changée, car
  l'attente et l'échec ne disent plus « Onduleur à désigner »). Dossier `electrique/` joué : 341 OK.
- **Fichiers** : `electrique/entreeElectrique.js`, `EtapeElectrique.jsx`, `DevisRetenu.jsx`, test.
- **À rejouer** : le dossier du constat, étape Électrique, 1440 × 900 : le sélecteur porte le nom de l'onduleur retenu, ou la
  raison pour laquelle celui du devis n'est pas proposé.

## B3 — « Quel matériel garder ? » sur un pompage : corrigée

- **Commit** : `a4cb049155` (empreinte CODEMAP : `ec8b5a462a`).
- **Correctif** : la carte compare aussi pompe et variateur (`services/arbitrage_pompage.py`, nouveau) et passe avant la
  resynchronisation ; elle prend la colonne entière à l'étape Documents.
- **Test** : `apps.calepinage.tests.test_api_equipements` (31 OK) ; `themeAtelier` pour la largeur, prouvée par la règle CSS,
  **pas mesurée à l'écran**.
- **Hors périmètre strict, à signaler** : `services/variantes.py` (`CLES_POMPAGE_GARDEES` + `'pompage_choix'`), fichier que
  cloud A modifie aussi : conflit possible à l'assemblage.
- **Reste chez cloud A** : un devis qui porte une pompe sans être en mode agricole peut encore recevoir un onduleur à la
  recomposition (`services/devis.py`).
- **À rejouer** : dossier de pompage lié à un devis, étape Documents, 1440 × 900 : la carte nomme pompe et variateur des
  deux côtés et le choix se garde.

## B4 — révision d'un devis sans réponse du serveur : corrigée

- **Commit** : `69b818bd57`.
- **Correctif** : délai dépassé, réseau coupé ou 502/503/504 ⇒ l'écran relit le devis jusqu'à trouver la version créée, la dit
  et l'ouvre ; il n'annonce plus un échec. Les lignes changées se lisent avant l'ouverture.
- **Test** : `features/ventes/reviserDevis.test.jsx` (17 OK).
- **À rejouer** : « Réviser » un devis accepté en coupant la réponse : « on relit la version… », puis la V2 s'ouvre.

**Correction du 27/12 (défaut majeur trouvé après livraison)** : l'écran lisait `changements`, une forme que j'avais supposée ; le serveur sert
`revision.lignes_changees` (`{designation, avant, apres, variante}`), donc aucune ligne retirée n'était dite. L'écran lit la vraie forme :
« Retirée », « Ajoutée » ou « Changée » selon la quantité vide, les quantités, et l'option concernée. Test
nourri de la réponse écrite dans `test_err_qjr570_ligne_composee.py` : `reviserDevis.test.jsx`, 17 OK. Deux limites : quand la réponse du
serveur est perdue et la version relue, le bilan n'est pas relisible, donc les lignes changées ne sont pas montrées ; et
`revision.message_simulation` / `non_appliquees`, servis eux aussi, ne sont affichés nulle part (non demandé).
**À rejouer** : réviser un devis envoyé dont la conception a changé : la fenêtre nomme chaque ligne avec ses deux quantités.

## B5 — étape Résultats, noms des mois sous le pied : corrigée et mesurée

- **Commit** : `b99fbccc88`.
- **Mesure Chromium 1440 × 900** (3 pertes, conception refusée, panneaux non raccordés) : avant, noms des mois à 774 px pour
  un pied à 699 px ; après, 628 px.
- **Correctif** : les alertes du résultat se lisent à droite du graphique. « Simulation en cours » et « valeurs gardées »
  restent en haut.
- **Test** : `e2e/calepinage-mesures-hauteurs.spec.js`, « Lot 69 (a) » (rouge avant, vert après).
- **À rejouer** : même écran, dossier à plusieurs alertes : les douze mois lisibles au-dessus du pied.

## B6 — plan de pose du terrain : corrigée, pas mesurée sur un téléphone

- **Commit** : `23955080cd`.
- **Correctif** : feuille à sa taille naturelle, pincement et boutons Réduire / Agrandir / Feuille entière ; « réseau coupé »
  seulement si le téléphone est hors ligne, sinon « le serveur n'a pas répondu » ou le motif servi.
- **Test** : tests de `PlanPoseTerrain` (10 OK).
- **À rejouer** : « Ma journée », 390 × 844, chantier à plan de pose : agrandir et lire une cote.

## B7 — cotes reprises du toit : corrigée

- **Commit** : `e04d800c3b`. La visibilité hors du « ? » était déjà sur `main` (`075497db9a`) ; seul le texte change :
  « Cotes reprises du toit dessiné, jamais mesurées ».
- **Test** : `releve/ReleveVisite.test.jsx`.
- **À rejouer** : relevé de visite, 390 × 844, toit dessiné sans mesure : la phrase se lit sans rien toucher.

## B8 — règles `@media` de la coque dans une seule feuille (ACAL1312, clause 1) : corrigée

- **Commits** : `ba9abe0338`, `9a05977d80`, `6249f7aee0`.
- **Correctif** : tout vit dans `56-coque-responsive.css`. Les feuilles `58-telephone.css` et `59-coque-telephone.css` n'existent
  plus : la garde SPL282 impose l'ordre des imports par numéro, et la 56 devait passer après la 58. **Une branche qui touche
  la 58 aura un conflit à l'assemblage.**
- **Preuve du rendu inchangé** : styles calculés de tous les éléments de l'atelier, ancienne feuille contre nouvelle, cinq
  étapes, Guidé / Expert / vue client, neuf tailles : 0 différence sur environ
  930 000 relevés. Le spec de comparaison était temporaire, il n'est pas commité.
- **Test** : `langageVisuel.test.mjs`, « lot 90 (ACAL1312) ».
- **À rejouer** : rien de nouveau à voir ; un passage à 390 × 844 et 1180 × 820 suffit.

## B9 — accords au pluriel : corrigée côté écran, reste côté serveur

- **Commit** : `f7d760b704`.
- **Correctif** : une aide unique, `roofPro11/accord.ts` (`compte`, `accord`), lue par l'ERP et par l'outil de toit.
- **Tests** : `langageVisuel.test.mjs` refuse tout « module(s) » dans les écrans et l'outil de toit ;
  `affichageErp.kwcSimulation.test.ts` pour l'aide.
- **Limite** : la garde voit « (s) », pas un « 1 modules » né d'un pluriel écrit en dur ; ceux que j'ai trouvés sont corrigés.
- **Reste chez cloud A** : 111 lignes de `apps/calepinage/**/*.py` (hors tests) contiennent « (s) », commentaires compris.
  « 1 modules, minimum 6 » et « 1 hypothèse(s) à confirmer » n'existent pas dans le front : ils viennent sans doute du
  serveur, origine non trouvée.
- **À rejouer** : outil de toit, retirer un seul panneau : « 1 panneau retiré — Ctrl + Z le rend. »

**Correction du 27/12** : `jeuReglages.test.ts` (`apps/web`) attendait encore « 1 pans seront re-pavés. ». Il attend « 1 pan sera re-pavé. »
et un second cas lit « 2 pans seront re-pavés. ».

## B10 — générateur sans facture (ACAL1216) : corrigée

- **Commit** : `56c19d9bf3`. `main` disait déjà le motif pour la production et les économies non servies (`e7d9256a2e`).
- **Ajout** : la carte ROI dit le même manque (avant : « N/A ») ; un 0 servi sans facture compte comme un manque ; le motif
  est un lien vers `/crm/leads/<id>?champ=facture_hiver`. Aucun champ de saisie n'est touché.
- **Test** : `DevisGeneratorPaybackMoteur.test.jsx`, « ACAL1216 » (fichier : 27 OK).
- **À rejouer** : générateur, 1440 × 900, lead à 5 kWc souhaités sans facture, puis lead sans rien : « à chiffrer : renseignez
  la facture hiver / été du lead » ; le lien ouvre la fiche sur le champ.

## B11 — portée du compte « à régler » : corrigée

- **Commit** : `a21ba9e6e2`.
- **Correctif** : l'affectation des chaînes dit « À compléter : 4 points (électrique) » ; la carte du devis dit son total du rail
  « (toutes les étapes) ». Deux nombres différents ne se contredisent plus.
- **Tests** : `AffectationChaines.test.jsx`, `BoutonDevis.test.jsx` (249 OK sur les fichiers touchés).
- **À rejouer** : 1440 × 900, étape Électrique puis carte du devis : chaque compte porte sa portée.

## B12 — limite de « Remplir automatiquement » lue du fichier de mesure (ACAL890) : corrigée, avec un choix à relire

- **Commit** : `c63b9b7675`.
- **Correctif** : `limiteModules.ts` lit `limite_modules` de `frontend/e2e/calepinage-perf.limite.json`.
- **À relire** : le fichier disait 500, le produit appliquait 2 000. Prendre 500 à la lettre aurait baissé la limite du produit. J'ai
  écrit 2 000 dans le fichier, avec sa source (mesure locale du 20/12 : 400 ms à 2 000 panneaux, plafond de 500 ms).
- **Job** (hors de mon périmètre strict, demandé) : `.github/workflows/calepinage-perf-limite.yml`. Le fichier doit d'abord être sur
  `main`. Commande : `gh workflow run calepinage-perf-limite.yml --ref <branche> -f marge_pct=100` ; l'artefact
  `calepinage-perf-limite` se range sous `frontend/e2e/`. Une nouvelle mesure peut donc changer la limite du produit.
- **Test** : `layoutEditor.test.ts` (109 OK). Le job n'a jamais tourné.

## B13 — étape Documents, pied collé et cinq cartes : corrigée

- **Cause (a)** : le pied restait collé avec tout son contenu. B3 l'avait décollé pour « Quel matériel garder ? » seulement, et
  le bouton partait avec. Seule la rangée « bouton + Devis lié » reste maintenant collée, pour tout encadré du devis.
- **Cause (b)** : à côté des contrôles (700 px) et de l'aperçu (320 px), une carte ne gardait que 262 px, son texte environ 100.
  L'aperçu passe à 196 px, la carte retrouve les 386 px de la maquette. Sous 960 px de haut seulement.
- **Écart voulu avec la maquette** : l'aperçu y fait 320 px. Les 580 px de la colonne des contrôles restent incompatibles avec les
  rejeux 19 et 20, donc c'est l'aperçu qui cède.
- **Une ligne en moins** : quand la pastille dit « Il manque : … », le motif coupé à une ligne n'est plus répété dans la carte. Il se
  lit en entier dans l'aperçu.
- **Mesure** : dossier semé sans simulation (mentions les plus longues), sous un bandeau d'alerte. Avant : cartes de 161 à 454 px, la
  dernière à y = 1671 pour un cadre à 884. Après : les cinq dans le cadre.
- **Test** : `e2e/calepinage-parcours.spec.js`, « Lot 90 » (rouge puis vert) ; rejeux 19, 20 et lot 52 verts ; vitest documents,
  commun et BoutonDevis 366 OK. Joué par la CI de PR. À la main :
  `npx playwright test e2e/calepinage-parcours.spec.js -g "Lot 90" --project=chromium --trace off`.
- **À rejouer** : 1440 × 900, dossier à devis brouillon lié qui diffère par sa batterie : les points à régler se lisent, le bouton
  reste en bas de la carte, la question défile, les cinq cartes sont entières.

## B14 — vue client, étiquette d'atelier et fond beige : établie, corrigée

- **Établi** : « Bande technique — interdite » et le fond beige ont une même cause probable, lue dans le code et mesurée sous
  Chromium. La vue client éteignait les calques de travail à l'entrée, puis seulement quand la carte passait au repos (`idle`).
  Mesuré avant correctif : ces calques restent allumés environ une seconde, jusqu'au premier repos. Sur une carte qui n'y arrive
  pas (tuiles qui tardent), ils restent.
- **Pas vérifié** : WebKit n'est pas installé ici ; je n'ai pas revu le constat d'origine sur ce navigateur.
- **Trouvé en plus** : la pastille verte d'un arbre voisin était visible du client à chaque ouverture ; les murs voisins, la
  parcelle, les lignes d'ombre et la grille n'étaient pas non plus dans la liste à éteindre.
- **Correctif** : `presentationCarte.ts` éteint aussi à chaque changement de style, et la liste est complétée.
- **Tests** : `cadrageToit.test.ts`, « Lot 90 » (rouge avant, vert après) ; `e2e/calepinage-parcours.spec.js`, « Lot 90: vue
  client », joué par la CI de PR. À la main :
  `npx playwright test e2e/calepinage-parcours.spec.js -g "Lot 90: vue" --project=chromium --trace off`.
- **À rejouer** : « Montrer au client », Safari et Chrome, 1440 × 900 et 390 × 844, dossier avec bande interdite : ciel, soleil et
  arbres visibles, aucun texte ni pastille sur la carte.

## B15 — document de 500 modules « on pose ce qui tient (400) » : spec périmée, et une phrase fausse corrigée

- **Cause** : aucun panneau perdu. Relevé à l'ouverture : la note de la disposition dit « 500 panneaux reposés à l'identique », le
  total « 646 panneaux » (500 du pan, le reste aux autres surfaces de l'exemple), aucun enregistrement ne part. 400 est ce que
  tient la grille automatique ; la spec cherchait « 500 posés » dans la note du besoin, qui ne le dit plus sans cible.
- **Défaut du produit** : cette note affirmait « on pose ce qui tient (400) » devant 500 panneaux dessinés. Elle dit maintenant « la
  pose dessinée garde 500 panneaux (la grille automatique : 400) ».
- **Spec** : `e2e/calepinage-perf.spec.js` lit la note de la disposition ; aucun seuil touché.
- **ACAL1347 mesurée ici** : 184 / 184 / 168 ms, médiane 184 ms pour un plafond de 200 (charge 1,4 sur 4 cœurs, Chromium sans carte
  graphique). Mode bas de gamme : 176 ms.
- **Tests** : `motifPanVide.test.ts`, « Lot 90 » ; `optimizer.test.ts` (188 OK les deux).
- **Joué par** : `e2e-full` de `release-verify.yml`, jamais par la CI de PR. À la main :
  `npx playwright test e2e/calepinage-perf.spec.js -g ACAL440 --project=chromium --trace off`.
- **À rejouer** : 1440 × 900, Expert, dossier sans cible dont la pose a été dessinée à la main : la note du besoin et le compte
  de panneaux disent le même nombre.

## B16 — téléphone : un bouton posé sur un autre, une carte de liste trop haute, une mesure de spec fausse

- **« Reprendre » couvert : défaut du produit, corrigé.** « +1 alerte » était posé exactement sur « Reprendre », et « Détail » sur
  « Effacer ». Cause : deux blocs de règles de même poids dans `56-coque-responsive.css`, le plus récent annulait les colonnes
  réservées à cette rangée. Mesuré à 390 × 664, 390 × 844, 360 × 640, 430 × 932 et 390 × 500 : deux recouvrements par taille avant,
  aucun après.
- **Carte de la liste, 355 px pour 338 au plus : défaut du produit, corrigé** (bureau, 1440 × 900 : c'est la hauteur, pas la largeur).
  Le pied demandait environ 325 px pour 308 et passait sur deux lignes. Dans une carte étroite avec un signal, le mot « Modifié »
  n'est plus affiché (il reste lu par les lecteurs d'écran), la date et l'heure restent entières.
- **« Caler le fond » sur la barre du bas : spec fausse, produit juste.** La pastille vit dans une colonne qui défile et qui la coupe
  au-dessus de la barre ; elle n'y est ni visible ni touchable (capture et `elementFromPoint`). La spec compare maintenant ce qui est
  réellement au-dessus de la barre, tous les 8 px. Contre-épreuve : la pastille forcée sur la barre fait échouer les deux tests.
- **Tests** (Chromium, tous verts) : `calepinage-horizon-telephone` (3, avec `E2E_MOTEUR_TELEPHONE=chromium`),
  `calepinage-mesures-ecran` « 390 × 664 avec bandeau », « ACAL1819 », « Rejeu 19: liste », sans seuil changé ;
  `CalepinageList.test.jsx` 73 OK. Non joué ici : WebKit, absent de cette machine.
- **Joué par** : `e2e-full` de `release-verify.yml`, jamais par la CI de PR. À la main :
  `E2E_MOTEUR_TELEPHONE=chromium npx playwright test e2e/calepinage-horizon-telephone.spec.js --project=chromium --trace off` et
  `npx playwright test e2e/calepinage-mesures-ecran.spec.js -g "avec bandeau|Rejeu 19: liste" --project=chromium --trace off`.
- **À rejouer** : téléphone 390 × 664, dossier avec un brouillon d'un autre poste et une autre alerte : une rangée « +1 alerte ·
  Détail · Reprendre · Effacer », rien l'un sur l'autre. Bureau 1440 × 900, liste : pied de carte sur une ligne, cartes ≤ 338 px.

## B17 — specs périmées, rouges tactiles et onglet « photos » : corrigée, sauf un rouge WebKit non reproductible ici

- **« Site non localisé » (`calepinage-mesures-ecran`)** : spec périmée. Toit déjà tracé, la phrase dit « le calcul se fait au centre de
  Casablanca, pas sur le toit tracé ». La spec attend la phrase de chaque cas. Vert.
- **Lot 64, trois tailles (`calepinage_tactile`)** : le bandeau « tri quotidien » ne paraît que pour un super-utilisateur, et `seed_demo` n'en
  crée aucun (`is_superuser=False`). **Écart avec la consigne** : elle demandait le rôle par le semis, or ce semis est dans `backend/`, chez
  cloud A, et ce serait donner tous les droits au compte de toutes les specs. La spec réécrit seulement la réponse `auth/me` lue par l'écran,
  comme elle le fait déjà pour la date du tri ; le compte garde ses droits. Trois verts.
- **Onglet « photos » (`calepinage-parcours`, ACAL987)** : le produit est juste. Le 401 est l'expiration normale du jeton d'accès (30 min) en
  plein test ; même cause et même correctif que B18. Vert.
- **WebKit, geste « − » (`calepinage_tactile`, ACAL988) : NON CORRIGÉ, cause non établie.** « ResizeObserver loop completed… » : WebKit est
  absent de cette machine, et 192 changements de taille provoqués sous Chromium (iPhone 13 émulé) n'ont donné aucune boucle. L'erreur
  n'est pas filtrée. À la place, l'échec citera l'observateur en cause (ligne de création, cibles, six derniers rappels) : le prochain
  run dira quoi corriger.
- **Joué par** : `e2e-full` de `release-verify.yml` ; `calepinage-parcours` est aussi jouée par la CI de PR. À la main :
  `npx playwright test e2e/calepinage_tactile.spec.js --project=chromium --trace off` (lance WebKit s'il est installé).
- **À rejouer** : rien à l'écran, le produit ne change pas.

## B18 — « + Nouveau lead » introuvable (douze tests) : cause établie, corrigée

- **Cause** : ni libellé, ni droit, ni écran déplacé. Le jeton d'accès vit 30 minutes et le jeton de renouvellement ne sert qu'une fois. ACAL987
  l'a renouvelé dans son propre contexte (d'où son 401) ; la session enregistrée pour toutes les specs était alors morte, et les tests
  suivants arrivaient sur la page de connexion. Seuls passaient ceux qui se reconnectent eux-mêmes.
- **Preuve** : session usée à la main de cette façon, même échec que la nuit, même message ; avec le correctif et la même session, vert.
- **Correctif** : onze specs du calepinage prennent `testSessionFraiche` (`e2e/helpers.js`, déjà utilisée par `mobile`, `tablet` et `monkey`),
  qui vérifie la session avant chaque test. `calepinage-maquettes` le faisait déjà. Le repère du bouton n'a pas changé.
- **Tests** : les douze, plus ACAL987 : 13 verts.
- **Hors périmètre, à savoir** : les autres specs du projet `chromium` gardent le `test` ordinaire et le même risque après 30 minutes.
- **Joué par** : `e2e-full` ; `calepinage-parcours`, `calepinage-onglets` et `calepinage-mesures-hauteurs` aussi par la CI de PR. À la main :
  `npx playwright test e2e/calepinage-parite-crm.spec.js e2e/calepinage-studio.spec.js --project=chromium --trace off`.
- **À rejouer** : rien à l'écran.

## B19 — images de référence du calepinage (ACAL1426, ACAL384) : prête, images à produire par l'orchestrateur

- **Couverture** : liste, atelier (rail + toit), Production, Documents, en clair et en sombre, soit 8 images.
- **Spec** : elle ne force plus de clé dans la réponse du serveur. Carte non servie : les six écrans qui en ont besoin sautent avec « carte non
  servie : PUBLIC_MAPTILER_KEY (ou PUBLIC_MAPBOX_TOKEN) absent du serveur ». Un calepinage non créé fait échouer la spec au lieu de la sauter.
- **Job** : `calepinage-visuel-images.yml` (déjà sur `main`) donne à son serveur une clé de banc, sans quoi il ne produirait que 2 images sur 8.
  Fichier hors de mon périmètre, une seule variable ajoutée. Les tuiles sont coupées et leur rendu caché, l'image ne dépend pas de la clé.
- **Commande** : `gh workflow run calepinage-visuel-images.yml --ref <branche>`, puis relire et committer les 8 PNG de l'artefact
  `calepinage-visuel-images` sous `frontend/e2e/calepinage-visuel.spec.js-snapshots/`.
- **À décider** : la passe visuelle de nuit (`release-verify.yml`) tourne sans clé. Images commitées, elle ne comparera que la liste ; les six autres
  sauteront. Pour les comparer chaque nuit, il faut donner la même variable au serveur de cette passe. Je n'y ai pas touché : ce serveur sert
  aussi toutes les autres specs.
- **Joué ici** : sans clé, les écrans à carte sautent ; avec la clé de banc, 8 images écrites puis 8 comparaisons vertes à la seconde passe. Ces
  images locales ont été effacées. Le job lui-même n'a pas été lancé.
- **À rejouer** : relire les 8 images du runner avant de les committer.

## B20 — consigne du tracé au téléphone (ACAL2166 clause 4) : corrigée et mesurée

- **Commit** : `a437eb0154`.
- **Mesuré avant, Expert 390 × 844** : 29 px de la consigne sous le tiroir à l'ouverture, −33 px quand la raison « Aucun panneau posé… » quitte
  l'en-tête, +52 px quand « Terminer le tracé » arrive au 3e coin. À 1440 × 900 : 396,7 px partout.
- **Correctif** : la place des deux boutons (deux rangées sous 474 px) et celle de la raison sont tenues tant que la consigne est là ; à
  l'ouverture, le centre défile de ce qui manque sans faire sortir le champ d'adresse, et ne défile plus dès qu'on touche ou fait
  défiler. La consigne s'élargit entre le plein écran et la pile de zoom (3 lignes au lieu de 4).
- **Mesuré après** : 591,7 px du premier au dernier coin, entière. À 390 × 664 : 303,7 px partout, entière.
- **Prix à payer** : la rangée vide de 33 px reste dans l'en-tête pendant le tracé (la place réservée demandée).
- **Test** : `calepinage_tactile.spec.js`, « ACAL2166 — consigne du tracé » à 390 × 844 et 1440 × 900, verts ; sur l'ancien code, 390 × 844 rouge
  (29 px cachés). Cette spec n'est pas dans la CI de PR : elle tourne dans la matrice de `release-verify`.
- **Fichiers** : `BandeauxCoque.jsx`, `56-coque-responsive.css`, la spec.
- **À rejouer** : Expert, 390 × 844, dossier sans toit : lire la consigne à l'ouverture, poser trois coins ; elle ne bouge pas.

## B21 — Copilote sans assistant : corrigée

- **Commit** : `61bd553694`.
- **Cause** : le corps de la réponse, page HTML comprise, était rangé puis affiché tel quel après « Erreur : ».
- **Correctif** : 404, corps non JSON, ou page HTML reçue en 200 ⇒ « L’assistant n’est pas disponible pour l’instant ». Un motif servi en JSON
  (422, 503…) reste dit. Trouvé en passant : une page HTML en 200 sur « Confirmer » passait pour une action faite ; elle est maintenant dite incertaine
  (corrigé, sans test dédié).
- **Test** : `CopilotPanel.test.jsx`, groupe B21 : 4 cas rouges avant, 5 verts après. La page `/ia` partage le même code.
- **À rejouer** : assistant éteint, ouvrir le Copilote, envoyer une question.

## B22 — ACAL1835, étape Panneaux à la tablette : corrigée et mesurée

- **Commit** : `bc05735ec3`.
- **Cause** : 22 commandes sans aucun avis ; les deux boutons de l'avis d'ombre (« Retirer », « Garder »), que la maquette montre, faisaient 24.
- **Correctif** : à la tablette, « Guidé | Expert » et le bouton « Ensoleillement de chaque panneau » passent dans « Plus » du bandeau ; il en reste
  19 (20 avec un lien d'alerte du bandeau, 21 après une pose non enregistrée). Aucune fonction retirée.
- **Choix à relire** : la maquette Tablette dessine « Guidé | Expert » dans le bandeau. Le ranger est un écart, pris parce que les autres
  commandes hors maquette (curseur d'heure) servent davantage au doigt. Pour revenir en arrière : `BarreProjet.jsx`, `replie.add('mode')`.
- **Cartes coupées** : la seule carte coupée que j'ai vue est la légende du soleil (titre de 44 px au doigt, dernière ligne au ras du bord). Elle est
  entière. Les deux cartes de taille et la carte de résumé étaient entières dans mes états ; la mesure les garde.
- **Tests** : `calepinage-mesures-hauteurs.spec.js` (d), « ACAL1835: 1180 × 820… » (vert) ; `BarreProjet.test.jsx` (P89-9).
- **À rejouer** : 1180 × 820 au doigt, étape Panneaux, dossier avec avis d'ombre : compter les commandes (≤ 22), ouvrir « Plus », choisir
  « Le plus de panneaux », regarder les cartes.

## B23 — vue client au téléphone, maison trop petite : corrigée, non jugeable à l'écran ici (sans clé de carte, la maison ne se dessine pas)

> **Après rejeu** — partielle (fiches L90E-B23 et L90E-ACAL1314) : la maison débordait. Reprise en **B59**, mesurée cette fois à l'écran.

- **Commit** : `cf05630603`.
- **Correctif** : au téléphone le cadrage vise 84 % de la largeur (`cadrageToit.ts::largeurMin`, `HabillageClient.jsx`).
- **Compromis** : une maison haute descend derrière la feuille du bas, son toit reste entier ; un toit très allongé vu par le bout peut rester sous 80 %.
- **Tests** : `cadrageToit.test.ts` (50 OK), `client/VueClient.test.jsx` (88 OK).
- **À rejouer** : `/calepinage/<id>/client` à 390 × 844 : la maison occupe au moins 80 % de la largeur.

## B24 — « Pertes » sans total : contestée, aucun code

- **Preuves** : la tuile et la réglette suivent ce qui est servi (`BandeauProvenanceProduction.acal.test.jsx`, `data-tuiles` 4 ou 3 ;
  `EtapeResultats.test.jsx`, ACAL1302, D-ACAL-202). Le serveur sert `total: null`, « aucune bande sourcée ». Rien à dessiner sans l'inventer.

## B25 — spec du tracé par rectangle : corrigée

- **Commit** : `18f164c13e`. Rectangle de 32 × 19 m = 182 modules, puis deux pans (`estimatorRuntimePro11.harnais.ts`, cas ACAL853) ; mutant rouge.

## B26 — résultat incomplet, pertes comptées et facultatives : corrigée

- **Commit** : `1595bf1750`. Les pastilles ne nomment que les pertes comptées, les facultatives sont à part (`ResultatIncomplet.jsx`).
- **Test** : « B26 — … » dans `production/DiagrammePertes.test.jsx`.
- **À rejouer** : étape Résultats d'un dossier incomplet : les pastilles et la cascade disent les mêmes pertes.

## B27 — optimiseur, « 110 → 88 » : corrigée

- **Commit** : `82f9def759`. Le message affiché après l'application dit le nombre de panneaux et les kWc avant et après (`PanneauOptimiser.jsx`). Test « B27 » (58 OK).
- **À rejouer** : appliquer un optimum plus petit : le message dit « 110 → 88 » (nombre et kWc).

## B28 — phrases à trous : corrigée côté écran

- **Commits** : `ec25a46f0c`, `475639660a`. Tests « B28 » (`PompagePanel`, `PretAEnvoyer`).
- **Reste chez cloud A** : la règle du froid (`core/electrique/types.py`, `REGLE_FROID_DIMENSIONNEMENT`) et la note « — → 30 »
  (`ventes/conception/service.py::_morceau`).

## B29 — vue client et Documents, débordements : corrigée et mesurée

- **Commit** : `67203dfcd8`.
- **Titre long** : il s'arrête avant l'aide du geste et les boutons, et passe à la ligne (28 → 588 px à 1440 ; 28 → 380 à 1024).
- **Demi-disque blanc** : c'était la boussole, rallumée par les règles des étapes Toit et Panneaux ; éteinte en présentation.
- **Interligne** : le bouton dans la phrase garde 44 px de cible, la phrase fait 42 px pour deux lignes.
- **Bandeau du brouillon à 390** : le recouvrement trouvé est « +1 alerte » sur « Détail », 6 px, aux étapes Documents et Résultats ; corrigé. Je n'ai
  pas retrouvé « Reprendre » sur « Détail » (mesuré à 390, 430, 598 et 620 : replié, détail ouvert, déplié, sans autre alerte).
- **Tuile « Production »** : une phrase qui contient un chiffre (« … inclinaison 20° ») était peinte comme un nombre ; elle reste en texte courant.
- **Tests** : `calepinage-mesures-hauteurs.spec.js` (e), deux cas rouges sans les feuilles de style, verts avec ; `EtapePanneaux.test.jsx`
  « ACAL2022 — pendant le dessin » (rouge sans le correctif, vert avec).
- **À rejouer** : `/calepinage/<id>/client` à 1440 × 900 avec un titre long ; un brouillon non enregistré à 390 × 664, étape Documents.

## B30 — agrégat après la liaison d'un devis : corrigée

- **Commit** : `1a83cb6a9f`. L'atelier relit l'agrégat quand le devis lié change. Test « B30 » (`AtelierPanneaux.test.jsx`, 74 OK).
- **À rejouer** : générer un devis depuis l'atelier : le devis lié et ses points se lisent sans recharger.

## B31 — aperçu du plan de pose sans panneau : contestée, cause écrite

- **Cause** : le document d'essai, pas le produit. `helpers.js::poserToitParApi` déplace les pans à 33,5732 / -7,5899 et laisse le contour,
  l'épingle et l'origine de pose de l'exemple du contrat à 33,5 / -7,6 (8 km plus loin), l'obstacle et la zone interdite près de 0 / 0.
  Le plan montre tout ce qui est dessiné : échelle 1/14 889 903, panneaux invisibles.
- **Preuve** : le même document avec des coordonnées cohérentes sort à 1/56, pans, cheminée et panneaux visibles (PDF rendu ici par
  `rendre_plan_pose_pdf`). « 12 panneaux » est aussi le compte que cet exemple déclare.
- **Pas corrigé** : l'aide d'essai (beaucoup de specs s'appuient dessus). Si le constat vient d'un vrai dossier, il faut son document.
- **Vu en passant, chez cloud A** : la ligne « Pan Est-Ouest libre — versant Est : … » sort de la page à droite (bandeau de `planche.py`).

## B32 et rouge CI 2 — étape Documents, cinquième carte : corrigée, cause exacte de la CI non établie

- **Commit** : `96f3bf2965`. Le texte des cartes coule sous l'icône ; la cinquième carte finit à 829 px pour un cadre à 884 (947 avant).
- **Non établi** : les 21 px de trop lus en CI (905 pour 884). L'artefact Playwright n'est pas accessible d'ici.
- **Inchangé** : la note bleue, écart voulu avec la maquette (`fd181aa910`).
- **Test** : `calepinage-parcours.spec.js`, « Lot 90: Documents… », avis CO₂ forcé.

## B33 et B36 — « Prêt à envoyer ? » : corrigées

> **Après rejeu** — partielle (L90E-B33). Reprise en **B58**.

- **Commit** : `73414d0631`. Le chemin d'un réglage dans une phrase de refus (« étape Toit, onglet Terrain… ») se lit en entier ; « Régler » du dossier électrique
  ouvre la case du raccordement qui manque. Tests dans `PretAEnvoyer.test.jsx` (86 OK).
- **À rejouer** : étape Documents, un refus qui cite un onglet n'est plus coupé ; « Dossier électrique », « Régler » ouvre la bonne case.

## B34 — fenêtre de confirmation, boutons hors du cadre : corrigée, vue à l'écran

- **Commit** : `953a2d2f83` (`ui/AlertDialog.jsx`). Vu sur la fenêtre « Remplir tout le toit ? » à 1440 × 900 : les deux boutons sont dans le cadre,
  21 px de marge.

## B35 — pan vide rempli, total et enregistrement : corrigée et rejouée à l'écran

- **Commit** : `da48a5208c`.
- **Cause** : un pan enregistré sans pose s'ouvre dessiné plein, alors que le document ne porte aucun panneau. « Le plus de panneaux » était déjà
  « choisi », donc le clic ne faisait rien ; le geste suivant faisait entrer la pose.
- **Correctif** : dans ce cas le clic pose vraiment (`constructeur.js::poseHorsDuDocument`).
- **Rejoué** (Chromium, pile locale, spec jetable) : avant, 146 panneaux et « Enregistré » même 2 s après le clic ; après, 162 panneaux et
  « Enregistrer le calepinage » au plus tard 0,5 s après.
- **Test** : `panneaux/constructeur.test.js`, groupe B35 (la décision ; le clic entier n'est couvert que par le rejeu).
- **À rejouer** : deux pans, le second enregistré sans pose ; l'ouvrir, « Le plus de panneaux » : le total et le bouton suivent.

## B37 — révision, avis servis : corrigée

- **Commit** : `fe86f9fcbb`. La fenêtre de révision dit aussi les lignes gardées et la simulation à relancer (`reviserDevis.js`, `ChangementsVersion.jsx`).
- **C7 de cloud A** (« gardée, à vérifier : peut faire double avec … », `462fc0a26a`) passe par la même clé, `non_appliquees[].raison` : il s'affiche.
  Vérifié par lecture du code, pas par une réponse exécutée (le test serveur ne tourne pas sur ma base).
- **Test** : `reviserDevis.test.jsx` (18 OK).
- **À rejouer** : réviser un devis avec un coffret ajouté à la main : la fenêtre le nomme sous « À vérifier ».

## B38 — fenêtre « ce qui change », avant et après : corrigée

- **Commit** : `6b6b361f28`. La fenêtre dit « Quantité : 2 → 1 », « Prix unitaire HT : … → … » et « Total TTC : … → … » (ou « inchangé »), avec les
  valeurs servies par C11 (`prix_avant`, `prix_apres`, `total_ttc_avant`, `total_ttc_apres`). Fichiers : `ChangementsVersion.jsx`, `reviserDevis.js`.
- **Test** : « lot 90 — les lignes changées sont montrées… » de `reviserDevis.test.jsx` (18 OK).
- **À rejouer** : réviser un devis envoyé dont le prix du catalogue a changé ; lire le prix et le total avant et après.

## B39 et B54 — règle « … panneaux », en-tête 12 pour 7 : corrigée, dossier d'origine non rejoué

> **Après rejeu** — non prouvée (L90F-8). La cause que je donnais (une prestation comptée comme panneau) n'était pas celle du bandeau : l'éditeur ne
> relisait pas le devis quand `?edit=` changeait. Corrigé en **B66**.

- **Commits** : `2b8d922cfa`, puis `852922427e` (la règle du serveur a changé entre-temps : « Panneau solaire (pose comprise) » reste un panneau).
  `calc/classification.js::isPrestation` est le miroir de `core/product_roles.py::est_prestation`.
- **Test** : « lot 90 — une prestation nommée « … panneaux »… » de `calc/classification.test.mjs`, rouge avant chaque correctif.
- **Pas établi** : que la ligne en trop du dossier « 12 pour 7 » soit une prestation. C'est la cause probable.
- **Écart restant** : pour un devis envoyé avant la règle, le serveur garde l'ancien compte (coupure de cloud A) ; l'écran applique la nouvelle règle.
- **Pour cloud A** : les cas de prestation peuvent maintenant entrer dans `classification_lignes.json`, l'écran les juge comme le serveur.
- **À rejouer** : un devis de 7 panneaux avec une ligne « Nettoyage des panneaux » ; l'en-tête doit dire 7.

## B40 — carte d'onduleur pendant la relecture : corrigée, écart durable non reproduit

- **Commit** : `0a0a6b2362`. Pendant la relecture, la carte dit que le modèle jugé est un autre (`entreeElectrique.js::modeleJugeAutre`, `EtapeElectrique.jsx`).
- Le constat (écart qui reste) n'a pas été reproduit : l'entrée et les configurations viennent du même calcul serveur. La fiche n'a pas été lue.
- **Test** : « lot 90 (B40) … » dans `EtapeElectrique.carteOnduleur.test.jsx`.
- **À rejouer** : étape Électrique, choisir un autre onduleur, lire la carte pendant puis après la relecture.

## B41 — Documents, bouton du devis hors du cadre : corrigée et mesurée

> **Après rejeu** — partielle (L90E-B41). La mise en page des trois colonnes est reprise en **B55**.

- **Commit** : `fd4b02400c` (`56-coque-responsive.css`). Un `<span class="contents">` coupait la règle qui garde le bouton au pied.
- **Mesures, 1440 × 900, cadre 156 à 884** : avant, 8 points et la question du matériel, bouton à 935-987 (hors écran). Après, bouton entier à 4 et 8 points.
- Les cinq cartes étaient déjà entières (dernière à 788) : déjà corrigé par `96f3bf2965`, absent de la base du rejeu.
- **Test** : « Lot 90: Documents… » de `calepinage-parcours.spec.js`.
- **À rejouer** : dossier à 8 points avec un écart de matériel, étape Documents, 1440 × 900.

## B42 — Résultats, noms des mois sous le pied avec des bandeaux : corrigée et mesurée

> **Après rejeu** — non prouvée (L90E-B42) : la carte rognait encore ses noms. Reprise en **B56**.

- **Commit** : `04e29e474d` (`54-etape-resultats.css`).
- **Mesures** : avant, 2 bandeaux, noms jusqu'à 696 pour une zone finissant à 686 ; 3 bandeaux, 764. Après, de 612 à 665 selon le cas ; tracé d'au moins 150 px.
- **Test** : « Lot 69 (a) » de `calepinage-mesures-hauteurs.spec.js`.
- **À rejouer** : étape Résultats, 1440 × 900, avec deux bandeaux : les douze mois se lisent.

## B43 — consigne du tracé sur un dessin neuf : corrigée et mesurée

> **Après rejeu** — partielle (L90E-B43), Expert non tenu. Reprise en **B57**.

- **Commit** : `355e55be43` (`BandeauxCoque.jsx`, `56-coque-responsive.css`).
- **Mesures, 390 × 844, dessin neuf** (consigne, puis haut du panneau). Replié, elle était déjà entière (296-352 pour 684 en Guidé). Déplié, elle était
  couverte dans les quatre cas ; après : Guidé 252-308 pour 360 et 300-356 pour 408 ; Expert 200-256 pour 264 et 248-304 pour 312.
- **Effet voulu** : panneau déplié plus court (372 à 516 px) tant que la consigne est là ; il reprend sa hauteur une fois le toit dessiné.
- **Test** : « dessin neuf (guide / expert)… » dans `calepinage_tactile.spec.js`, 2 verts. Le rouge d'avant vient de la mesure, pas de ce test.
- **À rejouer** : téléphone 390 × 844, calepinage neuf, ouvrir puis fermer le panneau du bas, en Guidé et en Expert.

## B44 — pastilles « N points à régler » : corrigée et mesurée

- **Commit** : `ac54993f3a`. Électrique dit « (électrique) », Documents « (toutes les étapes) ». La pastille reste sur une ligne ; à 1180 px elle passe
  sous le titre. Mesuré à 1440, 1180 et 390 px : 24 px (Électrique), 28 px (Documents), dans la carte.
- **Fichiers** : `GroupesPretAEnvoyer.jsx`, `PretAEnvoyer.jsx`, `53-etape-electrique.css`.
- **Tests** : `PretAEnvoyer.test.jsx`, `PanneauDocuments.test.jsx`, assertions précisées.
- **À rejouer** : les deux étapes, un dossier avec des points ailleurs qu'en Électrique.

## B45 — question du matériel, bouton éteint sans raison : corrigée

- **Commit** : `dcd5ca0682` (`commun/EcartsDevis.jsx`) : la phrase dit quel choix manque, reliée au bouton. Ce commit contient aussi le test écran de B46.
- **Test** : « un choix par article… » dans `AtelierPanneaux.test.jsx`, rouge avant.
- **À rejouer** : ouvrir « Quel matériel garder ? » avec deux écarts, n'en choisir qu'un.

## B46 — « garder le calepinage » laissait la batterie au devis : corrigée

- **Commit** : `5f43f77a24` (`services/arbitrage_devis.py`, `succesDevis.js`, `BoutonDevis.jsx`).
- **Cause, rejouée sur la pile locale** : un onduleur hybride désigné garde la batterie au devis (D-ACAL-159). La mise à jour répondait « réussi » avec 0 ligne modifiée.
- **Correctif** : la question le dit avant, le serveur refuse (409) en indiquant l'onduleur réseau à désigner, et l'écran dit « aucune ligne n'a changé » quand c'est le cas.
- **Tests** : `test_hybride_designe_le_devis_garde_sa_batterie_et_la_question_le_dit` et le test écran « lot 90 (B46)… », rouges avant.
- **À rejouer** : devis généré d'un calepinage à onduleur hybride désigné, batterie au devis seul, garder le calepinage.
- **Vu, non traité** : sur un devis créé avant le suivi des désignations, la mise à jour pose un onduleur réseau 5 kW et l'écart « onduleur » revient.

## B47 — onduleur différent après la liaison : contestée, aucun code

- **Rejoué sur la pile locale, transactions annulées** : calepinage désignant un 10 kW triphasé, devis portant un 5 kW monophasé.
- `POST devis/<id>/layout/` et le geste « Concevoir la toiture » (service `obtenir_ou_creer_pour_devis`, appelé directement, sans clic) finissent
  dans le même état : chacun garde son onduleur. Aucun écran n'appelle `layout/` en écriture.
- L'écart n'est pas muet : `ecarts-devis/` le sert dans les deux cas, donc « Quel matériel garder ? » s'affiche. C'est la règle : la commerciale choisit.
- Une mise à jour du devis sans choix répond 200 sans changer l'onduleur (0 ligne modifiée), et l'écart reste.
- Sans onduleur désigné, le calepinage prend celui du devis, sans écart.
- **Non établi** : la phrase « celui du devis lié » de Documents. Je ne l'ai pas trouvée dans le code ; il faut le dossier ou une capture.

## B48 — question de la batterie qui revient (C13) : corrigée en partie, reste chez cloud A

- **Commit** : `037a9de1d0`. **Cause rejouée** (transactions annulées) : une batterie au prix ou à la quantité saisis à la main est conservée par la mise à
  jour du devis, après un choix accepté en 200. La question revenait sans fin. Au prix du catalogue, la batterie part et la question aussi.
- Le geste et le refus 409 nomment maintenant la ligne et disent de la supprimer du devis d'abord (`services/arbitrage_devis.py`).
- **Test** : `test_batterie_saisie_a_la_main_la_question_dit_qu_elle_reste` (`test_api_equipements.py`). La fixture de
  `test_garder_le_calepinage_sans_batterie…` est passée au prix du catalogue : à 100 MAD, elle décrivait le cas où la batterie reste.
- **Reste chez cloud A** : dans `apps/ventes/domain/resynchro_batterie.py::retirer_les_batteries`, quand le choix explicite est posé
  (`_designations.batterie_choisi`), retirer aussi les lignes saisies à la main et leurs accessoires, et les nommer. Ensuite
  `_batterie_saisie_a_la_main` peut disparaître d'`arbitrage_devis.py`.
- **À rejouer** : devis avec une batterie au prix modifié, calepinage sans batterie, « Garder le calepinage ».

## B49 — ACAL351, séance P1.1 à P9.3 : impossible à jouer entière ici

- `acal.spec.js` joué en entier : 9 parcours verts, 6 rouges. Cinq se déclarent « NON JOUABLE » (aucune clé de carte servie) ; ACAL289 attend un
  document produit en tâche de fond, resté en 202 pendant 4 minutes sur cette pile.
- Il faut une pile avec clé de carte, stockage d'images, tâches de fond et météo. La séance reste à l'orchestrateur.

## B50 — ACAL1839, export 3D : clause 9 déjà tenue, clause 11 pas jugeable ici

- `exportGltf.test.js` : 4 OK. Aucun code changé. La clause 11 demande une vraie personne.

## B51 — ACAL2170 et ACAL2035 clause 10 : test ajouté

- ACAL2170 : tenue par « Lot 69 (a) » de `calepinage-mesures-hauteurs.spec.js`.
- ACAL2035 : **commit** `1931a82d8f`, spec « Lot 90: Résultats, deux productions nommées… » (`calepinage-parcours.spec.js`). Un vrai devis envoyé ;
  à productions égales, un seul chiffre et pas de bouton ; sinon deux chiffres, « Réviser le devis » crée la V2 et le devis envoyé se relit identique.
  Le résultat simulé est l'exemple du contrat, servi par la spec : aucune simulation n'a tourné.
- Le rapport d'étude est tenu par `test_acal_ecart_devis.py` (sans devis, deux chiffres, un seul si égaux). **Aucun PDF n'a été produit ni lu ici.**

## B52 — section « Pour cloud B » (A40) : corrigée

- **A17 et A21, commit** `075b5222dd` : une carte téléchargeable dit « À régler avant l’envoi : … » au lieu de « Bloqué : … » ; l'en-tête dit
  « 8,64 kWc (supposé) » quand le serveur a supposé la puissance du module. Tests : `PretAEnvoyer.test.jsx`, `BarreProjet.test.jsx`.
- **A31, commit** `54596fad9c` : `acal10.spec.js` attendait un bouton qui disparaît une fois enregistré (« Enregistré à … »), un choix de pose qui vit
  en Expert, et 20 h en hiver alors qu'ACAL1838 borne l'heure au coucher. Verts ici : ACAL411, ACAL431, ACAL433.
- ACAL418 et ACAL472 vont au bout de leurs gestes et ne tombent plus que sur le contrôle final : `roof-image/` répond 500, sans stockage d'images ici.
  ACAL459 et ACAL460 allaient au même contrôle final ; ils n'ont pas été rejoués après la dernière retouche du helper.
- **Encore rouges dans `acal10`, non corrigés** :
  - ACAL401 : « − » éteint pour une pose sans facture ;
  - ACAL402 : le dernier champ est déjà en vue, l'inspecteur ne défile pas ;
  - ACAL421 : « Conception automatique » présent mais masqué à l'ouverture, cause non cherchée ;
  - ACAL424 : dépôt de photo en 500, probablement le même stockage absent ;
  - ACAL425 : aucun repère ni collage avec l'écart par défaut de 2 cm, vert à 0 cm. Possible défaut de l'écran, à juger.
- **À rejouer** : Documents avec un contrôle bloquant ; un champ au sol sans puissance de module.

## B53 — `acal.spec.js` : corrigée

- **Commit** : `bfc8979349`. ACAL280 attend la fenêtre « Passer outre en tant que directeur ? » et son motif, annule, puis vérifie le document inchangé.
- ACAL284 n'était pas un défaut d'écran : le détail du verdict est sous « Réglages avancés », la spec l'ouvre. Les deux sont vertes.
- `acal7.spec.js` : le libellé « N points à régler (électrique) » est aligné sur B44, **sans avoir pu être joué** (voir plus bas).

## B55 — étape Documents, trois colonnes de la maquette : corrigée et mesurée

- **Commits** : `7cd815f760`, puis `23a9e3ac98` (garde alignée).
- **Test** : assertions ajoutées à `calepinage-parcours.spec.js` (580 / 320 / 386 px, aucune carte coupée).
- **Changement voulu d'une garde** : `themeAtelier.test.mjs` (ACAL1725) porte les nouvelles valeurs de colonnes.
- **À rejouer** : étape Documents, 1440 × 900 : trois colonnes de 580, 320 et 386 px, sans défilement ni carte coupée.

## B56 — Résultats, noms des mois rognés dans leur carte : corrigée et mesurée

- **Commits** : `b511f60233`, puis `aaa1c5da2e`. Le premier avait rougi deux tests de la CI (`usePlanALEntreeDEtape` et `EtapeResultats`, clause ACAL1832) ;
  le second les remet au vert **sans les modifier**.
- **Correctif** : la rangée part de la hauteur utile (260 à 448 px) et grandit jusqu'au contenu de « Mois par mois » ; la colonne de droite défile.
- **Test** : « Lot 69 (a) » de `calepinage-mesures-hauteurs.spec.js` : chaque nom dans sa carte avec 34 px d'en-tête en plus, et la plage 260-448 mesurée
  (le plancher est relâché quand deux bandeaux prennent la hauteur, comme avant).
- **À rejouer** : étape Résultats, 1440 × 900, dossier avec « Consommation non tracée » : les douze mois se lisent.

## B57 — consigne du tracé, Expert au téléphone : corrigée et mesurée

- **Commit** : `6c2af78809` (`BandeauxCoque.jsx`).
- **Causes** : la phrase du premier coin a une ligne de plus que celle de l'ouverture ; tout défilement posé par l'écran lui-même, et tout toucher hors de la
  carte, étaient pris pour un geste et arrêtaient le suivi.
- **Mesures, 390 × 844, dossier neuf** (points visibles sur 55) : premier coin 44 avant, 55 après ; 55 à l'ouverture et panneau déplié. L'état « 0 sur 55 » de la
  fiche n'a pas été reproduit tel quel ; je l'ai approché par un bandeau qui arrive puis part.
- **Effet à savoir** : si la place manque, la consigne passe avant le champ d'adresse, qui peut sortir par le haut.
- **Test** : « dessin neuf (expert)… » de `calepinage_tactile.spec.js`, étendu (bandeau, premier coin). Vert ; non rejoué sur l'ancien code.
- **À rejouer** : 390 × 844, calepinage neuf, Expert : lire la consigne repliée, dépliée, puis après un premier coin.

## B58 — refus qui nomme son réglage : corrigée, non mesurée sur un vrai champ au sol

- **Commit** : `2ac6649701` (`GroupesPretAEnvoyer.jsx`, feuille 55). Une phrase qui dit « étape …, onglet … » se lit entière, sans bouton.
- **Test** : « B58 — … » de `commun/PretAEnvoyer.test.jsx`. Il **remplace** le test « B33 — le chemin complet… » (comportement voulu différent).
- **À rejouer** : étape Documents, champ au sol sans puissance de module : le refus se lit jusqu'au bout.

## B59 — vue client au téléphone, cadrage de la maison : corrigée et mesurée

- **Commit** : `38371e9610` (`cadrageToit.ts`, `HabillageClient.jsx`).
- **Causes** : le calcul ignorait la perspective (de près, le toit est plus grand que la base) ; l'aide « Glissez un doigt » n'était pas encore posée au moment du
  cadrage. La carte fait 390 × 450, pas 390 × 844 : la perspective y est bien plus forte.
- **Correctif** : boîte englobante de tous les pans en vraie perspective, zoom trouvé par dichotomie, recadrage une fois l'aide affichée.
- **Vu dans Chromium, 390 × 844, cinq formes** (maison, carré à 45°, deux corps, long bâtiment, toit loin du repère) : entre 84 et 92 % de la largeur (lu sur
  les captures), rien ne déborde sur les côtés. Une maison haute descend derrière la feuille du bas.
- **Tests** : `cadrageToit.test.ts`, « B23 / B59 — vue client au téléphone… », cinq cas à 844 et 450 px de haut. La carte simulée du test est refaite en vraie
  perspective ; le test « rejeu 52 » passe maintenant un sommet non fini, le calcul n'appelant plus `unproject`. `VueClient.test.jsx` (H6/J1) complété.
- **À rejouer** : `/calepinage/<id>/client` à 390 × 844 sur les dossiers de la fiche.

## B60 — ACAL1835, tablette contre sa maquette : corrigée pour l'essentiel, un écart attend cloud A

- **Commits** : `2a815523a3`, `ab36cb1832`.
- **À savoir pour le rejeu** : la fiche montre « Montrer au client » seul dans le bandeau. Le code ne fait cela qu'à la souris ; au doigt il est dans « Plus »
  avec le plein écran et la boussole. **Rejouer avec un écran tactile** (`hasTouch`, `isMobile`).

| Écart de la fiche | État |
|---|---|
| Bandeau de chiffres sur deux rangées | corrigé : une rangée, 62 px ; 484 px de large au doigt, 591 à la souris (chiffres écrits dans la page pour la mesure, sans simulation réelle) |
| « De la consommation » au lieu de « De la facture » | justifié : D-ACAL-204 |
| Carte recommandée non cochée | état du dossier (5 proposés, 12 posés), pas un défaut de l'écran |
| Couleurs d'ensoleillement | **reste, voir « Pour cloud A »** |
| Bornes chiffrées « 95 % / 100 % » | voulu par ACAL2088 (la teinte s'étale sur la plage réelle) ; je n'ai pas trouvé de décision D-ACAL qui le dise |
| Trois boutons et boussole | au doigt : deux boutons (D-ACAL-283, D-ACAL-328) ; bas de la pile arrondi |
| Pastille de message, texte dans l'arrondi | corrigé : rayon de 18 px |
| « Montrer au client » en plus | au doigt : dans « Plus » (D-ACAL-328) |
| Légende qui change seule entre deux ouvertures | corrigé : le geste qui l'allume partait avant que le constructeur n'écoute, et se perdait ; il est rejoué |

- **Tests** : « lot 90 (B60) — le constructeur n'écoute pas encore… » de `carteSoleilALEntree.test.jsx`. La fausse bascule d'un test d'`EtapePanneaux.test.jsx`
  répond maintenant comme la vraie ; ce que le test exige (un seul clic) n'a pas changé. La rangée unique n'a pas de test dédié.
- **À rejouer** : 1180 × 820 **au doigt**, étape Panneaux, dossier simulé, trois ouvertures de suite : même légende, chiffres sur une rangée.

## B61 — « Aucune » batterie, mots du blocage, attente du devis : corrigée

- **Commit** : `c1df9a26f0`. « Aucune » est grisé quand le serveur le refuserait ; « bloque l'envoi » remplace « bloque le devis » là où seul l'envoi est fermé ;
  l'écran dit que le devis est écrit pendant l'attente.
- **Tests** : « lot 90 (B61) … » d'`AtelierPanneaux.test.jsx` et de `commun/PretAEnvoyer.test.jsx` ; serveur `test_api_equipements` 33 OK, `test_cal223_contrats` 37 OK.
- **À rejouer** : onduleur hybride au calepinage, batterie au devis, ouvrir « Quel matériel garder ? ».

## B62 — vue client, « en cours de calcul » : corrigée

- **Commit** : `e4285f5fa2` (`client/vueClient.helpers.js`). Sans calcul en cours, l'écran dit « Production pas encore calculée pour votre toiture ».
- **Test** : P08-1 de `VueClient.test.jsx`, complété.
- **À rejouer** : `/calepinage/<id>/client` d'un dossier jamais simulé.

## B63 — 8,64 kWc contre 8,52 : établi, correctif chez cloud A

- **8,52** = 12 × 710 W, lu des lignes du devis (`puissance_kwc_du_devis`), c'est ce que montrent l'écran et le devis.
- **8,64** : la réponse de `sync-devis` rend `kwc = kwc_vendu_du_layout(layout)`, c'est-à-dire `result.kwc` enregistré à la racine du dessin. 8,64 = 12 × 720 W, et
  720 W est le module par défaut de l'atelier. Exécuté ici : un dessin dont `result.kwc` vaut 8,64 rend 8,64.
- **Pas vérifié** : le dessin de 1073 et 1093 n'est pas lisible d'ici ; que leur `result.kwc` date d'avant le choix du module 710 W est une déduction.
- L'écran n'affiche pas ce nombre. Voir « Pour cloud A » pour ses autres effets.

## B64 à B67 — éditeur et révision du devis : corrigées

- **B64 et B67**, commit `14201c5a50` : le total compte toutes les lignes d'un devis à une option, batterie d'un pompage comprise ; « Nettoyage des panneaux » × 2 ne
  gonfle pas l'éditeur. Tests « lot 90 — pompage avec une ligne de batterie… » et « lot 90 — « Nettoyage des panneaux »… ».
- **B65 et B66**, commit `d88a04b3b0` : l'éditeur relit le devis quand « Réviser » ouvre une autre version ; une ligne sans changement visible n'est plus annoncée.
  Tests « lot 90 — la version ouverte depuis l'éditeur est relue… » et `reviserDevis.test.jsx`.
- Trois de ces tests sont dans `DevisGenerator.agnrLignesNonEnregistrables.test.jsx`.
- **À rejouer** : ouvrir un devis dans l'éditeur, « Réviser », lire le bandeau et les lignes de la V2 ; ouvrir un pompage avec batterie et lire le total.

## B68 — un seul nom d'onduleur : corrigée

- **Commit** : `ea947d605f` (`coque/projet.js`, `EtapeResultats.jsx`, `EtapeElectrique.jsx`). La conception gardait la phrase de l'ancien onduleur jusqu'à son recalcul.
- **Tests** : `BandeauProvenanceProduction.acal.test.jsx`, `EtapeElectrique.carteOnduleur.test.jsx`. Doubles d'`EtapeSchema.test.jsx` et d'`EtapeResultats.test.jsx` alignés : ils
  portaient deux noms d'onduleur incompatibles.
- **À rejouer** : changer d'onduleur à l'étape Électrique, aller aussitôt aux Résultats : l'ancien nom n'y est plus.

## B69 — en-tête de l'atelier, pose et devis différents : corrigée et vue à l'écran

- **Commits** : `73404d8255`, `109f82178a`, `fc012b8db4`. Dès que les nombres diffèrent, l'en-tête dit « pose : 12 panneaux · devis : 9 · 8,58 kWc ». C'est un bouton :
  brouillon, il ouvre l'étape Documents et amène la question du matériel ; devis envoyé, il lance « Réviser ». Le nombre du devis est servi (`ecarts-devis/` pour un
  brouillon, `conception.devis_envoye.ecart_devis` pour un envoyé), jamais compté par l'écran. Autre statut ou nombre non servi : la ligne d'avant.
- **Test** : `BandeauxCoque.test.jsx`, « Lot 90 (B69) » (3 cas ; les deux premiers rouges sans le correctif).
- **Vu ici** : 1440 × 900, écart servi par une réponse modifiée (« pose : 148 panneaux · devis : 3 »). **Limite** : si une ancienne ligne Nettoyage porte la marque « panneau »,
  le nombre du devis est celui que sert le serveur (11 pour 9), déjà signalé à cloud A.
- **À rejouer** : devis brouillon de 9 panneaux, pose de 12 : lire l'en-tête, cliquer dessus ; puis le même avec un devis envoyé.

## B70 — vue client, « en cours de calcul » après la fin : corrigée, non jouée sur un vrai calcul

- **Commit** : `4533066e1e` (`vueClient.helpers.js`, `lectures.js`). Tant que le calcul est vivant, l'écran relit le résultat et le contexte ; il s'arrête à la fin.
- **Test** : `VueClient.test.jsx`, « lot 90 (B70) » : l'état passe sans rechargement, puis plus aucune lecture (rouge sans le correctif).
- **À rejouer** : changer d'onduleur, ouvrir aussitôt `/calepinage/<id>/client`, ne rien toucher : « en cours » disparaît quelques secondes après la fin.

## B71 — « Contrôles », valeurs de l'ancien onduleur : corrigée, non jouée à l'écran

- **Commit** : `ab5844b115` (`GroupesPretAEnvoyer.jsx`). Pendant la relecture, chaque ligne garde son nom et dit « en cours de vérification », sans valeur ni coche.
- **Test** : `PretAEnvoyer.test.jsx`, « B71 » (rouge sans le correctif).
- **Reste** : si la lecture dépasse son délai, la dernière lecture revient avec son heure (« Dernier verdict affiché : lecture de HH:MM ») et « Réessayer ». Comportement H3, inchangé.
- **À rejouer** : étape Électrique, changer d'onduleur, regarder la liste pendant les 12 s : aucune valeur de l'ancien.

## B72 — « Quel matériel garder ? » : corrigée, (a) vue à l'écran

- **Commits** : `d25d4b814d`, `ab5844b115`. (a) « Avant la mise à jour : quel matériel garder ? » se lit à gauche du bouton, dans la rangée collée ; un clic amène la question
  (entière, de 336 à 884 px sur 900). (b) Pendant l'écriture, la question et « Resynchroniser » sont inactives, même si l'étape est quittée puis rouverte. (c) La croix rouge
  dit « Bloque l'envoi » quand les seuls points bloquants laissent passer le devis, sinon « Bloque le devis ».
- **Tests** : `AtelierPanneaux.test.jsx`, « lot 90 (B72) » ; `PretAEnvoyer.test.jsx`, « B72 » (« Bloque l'envoi » rouge sans le correctif). Repère ajouté : `cal-devis-question-attend`.
- **À rejouer** : devis brouillon avec batterie, calepinage sans ; puis répondre et regarder les boutons pendant l'écriture ; (b) et (c) n'ont pas été vus à l'écran ici.

## B73 — refus d'un champ au sol : corrigée, vue avec un autre refus

- **Commits** : `d25d4b814d`, `ab5844b115`. Le refus s'affiche dans la rangée collée, au-dessus du bouton : la liste ne bouge plus (défilement 0, liste à 156 px, refus de 734 à
  820 px). Avant le clic, une surface sans puissance de module donne « Le devis refusera une surface dont la puissance de module manque. À renseigner : … », avec « Régler ».
- **Test** : `PretAEnvoyer.test.jsx`, « B73 » (rouge sans le correctif). La place du refus est mesurée à l'écran, sans test unitaire.
- **Limite** : ici, sans clé de carte, l'atelier refuse avant l'appel (« La conception à l'écran n'a pas pu être enregistrée »). C'est ce cadre qui a été mesuré, à 1440 × 900 et
  vu à 390 et 820 px, pas la phrase du champ au sol.
- **À rejouer** : champ au sol sans « Module — puissance (Wc) », étape Documents : lire le pied, puis « Générer le devis ».

## B74 — étape Documents contre ACAL1834 : trois écarts corrigés, deux justifiés, à rejuger

Écarts lus dans `L90G-11.md`. Commits `d67d942afb`, `109f82178a`. Mesures à 1440 × 900, un bandeau d'alerte affiché.

1. **Aperçu couché** : corrigé. La carte prend la hauteur de la page (357 px au lieu de 578), sans bande. Une page debout garde le cadre de la maquette. La colonne s'arrête donc
   plus haut quand la page est couchée : aucun contenu servi ne remplirait ce vide.
2. **Contrôles bons repliés** : gardé. ACAL1725 (cochée) demande « visibles ou repliés avec leur compte » ; l'écran en a quinze, la maquette dix.
3. **Hauteur des cartes** : améliorée, pas égale. Le lien vers les autres documents passe en tête (« Voir les autres (Expert) », D107-9 tenu) et rend ses 44 px. Les trois
   premières font 108 px (69, 102 et 100 avant), les deux autres 163 et 168, car leurs avis sont longs dans ce dossier. Le bandeau prend 68 px que la maquette n'a pas.
4. **« Le devis chiffre : … »** : inchangé, hors des trois écarts demandés.
5. **Colonne de gauche** : corrigée, elle descend au bas du cadre (884 px).

- **Test** : `PanneauDocuments.test.jsx`, ACAL1726 complété (page couchée). Les hauteurs sont mesurées, sans garde.
- **À rejouer** : la comparaison de `L90G-11.md`, sur le même dossier.
- **Vu, non corrigé** : à 390 px, le message « Outil non prêt » de l'en-tête passe sous « Générer le devis ». Non établi s'il apparaît avec une clé de carte.

## Pour cloud A

- **B63** — `ventes/domain/resynchronisation.py` : `kwc` vient de `result.kwc` du dessin, qui peut être périmé. Il sert aussi au nombre de paliers de structure, au kit et
  aux câbles : l'effet peut dépasser la réponse. À comparer avec panneaux × Wc du module vendu.
- **B60, couleurs d'ensoleillement** — la maquette v2 (`LANGAGE.md`) demande `#00224e #2a3f6d #575d6d #7d7c78 #a59c74 #d2c060 #fee838` ; le code a encore la rampe de la première
  maquette. C'est un contrat partagé (`legende_acces_solaire.json`, `stops_atelier`, `services/rapport_ombrage.py`) avec le PDF et la page client. Les deux côtés doivent changer
  ensemble : `shadingEngine.ts::RAMPE_ATELIER`, le contrat, le PDF. Essayé puis retiré : six tests lisent l'ancienne rampe. Le PDF et la page client changeraient de couleurs,
  et D-ACAL-78 est marquée « à confirmer » : à trancher avant.
- **B48** — `resynchro_batterie.py::retirer_les_batteries` ne retire pas les batteries saisies à la main.

## Écart à la consigne

`23a9e3ac98` a été poussé avec le contrôle de forme en échec (`DevisGenerator.jsx`, +4 lignes logiques). Corrigé par le commit suivant, `8c7f0172b2`.

## Rouge CI de la PR 1770 — `ToitureDesign.golden`, mode devis : régression corrigée, témoin non recapturé

- **Différence exacte** : une seule, dans `toitureDesign.devis.boot.json` (journal du builder, vers la ligne 138) ; le DOM est identique. Deux appels voisins échangent leur place.
  - témoin : `serializeLayout []`, puis `setReferenceContourVisible [true]` ;
  - rendu : `setReferenceContourVisible [true]`, puis `serializeLayout []`.
- **Cause** : commit `73404d8255` (B69), trouvé en rejouant le témoin commit par commit (vert sur `17ddc966ea`, rouge dès `73404d8255`). La lecture des écarts posait un
  nouvel état même sans écart de panneaux : un rendu de plus de la coque, qui décalait l'ordre. Non voulu.
- **Correctif** : `fc012b8db4` (`commun/ecartsDevis.js`) ; sans écart, l'état reste le même objet. Le témoin d'origine repasse, 3 sur 3.
- **Mon oubli** : j'ai poussé `109f82178a` avant de jouer `pages/ventes` ; le contrôle d'avant poussée ne le joue pas.

## Rouge CI 1 — `EcartsDevis` : corrigé

- **Commit** : `2957a306a7`. Vraie course : le bouton apprenait après l'affichage qu'un choix était attendu (`useLayoutEffect`). Test rendu
  déterministe, rouge avant, 74 OK après.

## Contrôles joués

Sur `fc012b8db4` (B1 à B75) :

- Toute la suite vitest de `frontend` : 17 973 verts, 1 193 fichiers, 0 rouge.
- `/tmp/pre.sh` (conflits, eslint, forme, placement des tests, `node --test`, hex, flake8, codemap) : tout à 0, 4 779 verts pour `node --test`.
- Playwright, « Documents » et CALX386 de `calepinage-parcours` : verts.

Sur `109f82178a`, Playwright Chromium, cinq specs (parcours, studio, mesures-hauteurs, mesures-ecran, tactile) : 87 verts, 2 sautés, 1 rouge. Le rouge (« Rejeu 19: liste des
calepinages ») est un délai de 30 s au chargement du fichier de maquette ; rejoué seul, il est vert. Les deux cas tactiles rouges la fois d'avant (délais de `/auth/me/`) sont verts.

Sur `ab36cb1832` (B1 à B68) : `apps/web`, après construction, 11 742 verts (366 fichiers) ; vitest `calepinage`, `ventes`, `pages/ventes`, `ui`, 6 872 verts. `apps/web` n'a pas
changé depuis.

Sur `852922427e` (B1 à B54), avant la fusion suivante de `dev-lot90` :

- Vitest `calepinage`, `ventes`, `pages/ventes`, `ui` : 6 861 verts, 357 fichiers. `apps/web`, après construction : 11 741 verts, 366 fichiers.
- Serveur : `test_api_equipements`, `test_api_sync_devis`, `test_acal_ecart_devis`, 125 OK.
- Playwright Chromium, quatre specs (parcours, studio, mesures-hauteurs, mesures-ecran) : 66 verts, 1 sauté, 0 rouge.
- Neuf cas « calepinage-atelier-telephone » exigent WebKit, absent ici : non joués.
- `acal7.spec.js` ne se charge pas ici : Node refuse l'import de `libellesCodesVerdict.json` sans attribut de type. Rien n'en a été joué.

## Constat hors périmètre — lenteur du menu d'accueil

`apps/reporting/calepinage_kpis.py::kpi_calepinage`, appelé par `reports/kpi-federes/?vue=badges`, recalcule chaque calepinage de la société :
57,3 s mesurées ici pour 432 calepinages. Non corrigé (fichier hors de mon périmètre).

## Reste à faire

- Chez cloud A : le retrait des batteries saisies à la main (B48).
- Les cinq rouges d'`acal10` nommés en B52, et la séance ACAL351 (B49).
- Rouge WebKit de B17 : non reproduit ici (WebKit absent), non corrigé.
- B19 : images de référence à produire avec la clé de carte, par l'orchestrateur.
- `VerdictElectrique` (R5C-N2) est tombé une fois sous charge, vert ensuite ; cause non établie.
- Chez cloud A : les deux phrases de B28 et la ligne qui sort de la page (B31).
- L'empreinte de `docs/CODEMAP.md` peut entrer en conflit avec cloud A : la régénérer à l'assemblage.
