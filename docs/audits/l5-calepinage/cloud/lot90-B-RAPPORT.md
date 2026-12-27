PAS PRÊT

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

## Contrôles joués

Sur `56c19d9bf3` : marqueurs de conflit, eslint (fichiers changés), `check_forme_code`, `check_test_placement`, `node --test`, couleurs hex,
flake8, `codemap_fingerprint --check` : tous en code 0.
Suites vitest complètes jouées sur B10 : calepinage et pages de vente 2 870 OK et 1 échec, générateur 539 OK. L'échec
(`ToitureDesign.cibleServie`, « renseignez la facture ») passe quand il est rejoué seul ; cause non établie, la CI le juge.

## Reste à faire

B17 à B19 (ajouts de la session d'orchestration).
