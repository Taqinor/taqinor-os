# Preuves R64 — Schéma, raccordement et document unifilaire (rejeu en direct, 2026-12-06)

Pile de revue (front :5251, API :8041), compte `anon_admin`, code servi annoncé `main` 702c2e3f5. Captures, scripts,
réponses et PDF : `C:/dev/taqinor-pile-revue/tmp/preuves/R64/`. Navigateur Playwright Chromium sans carte graphique.
Toute requête non-GET dont l'URL contient `simul`, `generer` ou `devis` est abandonnée par le script (`ctx.route`) et
journalisée (champ `net` des JSON, lignes `BLOQUE`). Aucun montant, aucun nom de client, aucune adresse ici.

Montage : les calepinages 1936, 1992 et 2008 nommés par la mission n'existent pas sur cette pile (`GET` : 404 pour les
trois, `p0.json`). Je travaille sur MES copies (voir « Objets créés »).

## Verdicts

| id | verdict | clauses vues, texte lu | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1188 [S2] | NON-JOUEE | (2) vue ; (1)(3) : aucun micro-onduleur au catalogue | j1 | — |
| ACAL874 [S3] | PROUVEE | bulles « ? » : valeurs servies citées | j2_613che_bulle_* | — |
| ACAL879 [S3] | PROUVEE | aucune clé ni chemin ; « Non calculé » | j3_613/612_ver_* | — |
| ACAL962 [S3] | NON-JOUEE | réglage société réservé | — | — |
| ACAL1427 | DEFAUT S2 | clair : 5 libellés à 14 px ; sombre : 500, « Schéma unifilaire indisponible. » | j12_b_croquis_* | copie de 551 sur lead neuf, attendre 40 s |
| ACAL1509 | NON-JOUEE | seuil société non réglé, 0 optimiseur, 2008 absent | j3_613_ver_* | — |
| ACAL1551 | DEFAUT S3 | SOC1 servi, planche et PDF ; nom qui déborde à l'écran | j4_f_guide_schema | copie 612, « Oui », schéma Guidé |
| ACAL1713 | NON-JOUEE | (3) vue ; (1)(2) : société SANS norme requise | j4_planche612_p1 | — |

### ACAL1188 [S2] — NON-JOUEE (cas micro-onduleurs impossible à monter ; clause 2 vue, sixième contrôle vu)
Clauses : (1) sur un champ à micro-onduleurs + plafond 0 kW, l'écran montre « Limitation de l'injection — À surveiller » ;
(2) une erreur du serveur s'affiche sous le champ « Dispositif qui limite l'injection » ; (3) taper un dispositif puis
enregistrer passe le contrôle à « Conforme ».
Montage : copie 613 (de 482 : 15 modules, onduleur de chaîne monophasé 5 kW, tronçons déjà dessinés). Mode Expert,
`/calepinage/613?onglet=raccordement` (panneau « Raccordement réseau »). Script `j1.mjs`, mesures `j1.json`.
- Le catalogue de la pile n'a AUCUN micro-onduleur (`GET calepinages/612/entree-electrique/` : 18 onduleurs candidats,
  tous de chaîne ou hybrides, 0 optimiseur, `p4.json`) ; en créer un est une écriture au catalogue, interdite cette nuit.
  Le serveur ne passe à « À surveiller » que pour un champ « micro-onduleurs seuls » : (1) et (3) ne sont pas jouables.
  Couverture automatique (D-ACAL-183) : `frontend/src/features/calepinage/electrique/Raccordement.test.jsx` ::
  « le sixième verdict est rendu avec son intitulé, « À surveiller » et sa phrase » ; le passage à « ok » est servi par
  `backend/django_core/apps/calepinage/services/raccordement.py::_verdict_limitation_injection` (tests
  `test_api_raccordement.py`, liste des six verdicts).
- Vu sur l'onduleur de chaîne : saisie puissance souscrite 6, phases 1, tension 230, limite 3 % + source, cos φ 0,95 +
  source, plafond d'injection 0 kW + justification, « Enregistrer le raccordement » (200) : le sixième contrôle s'affiche
  « Limitation de l'injection — Non calculé — le champ ne compte pas que des micro-onduleurs : le contrôle porte sur un
  champ à micro-onduleurs seuls. » (`j1_b_apres_enr_plafond0.png`). Le plafond 0 kW est relu par l'API après
  enregistrement (`plafond_injection_kw: 0`, `j1.json` › relu) : le défaut de conservation vu en P36 ne se reproduit pas.
- (2) VUE : le champ « Dispositif qui limite l'injection » est dans le pli « Limites imposées par le distributeur » (fermé
  par défaut : c'est pourquoi P36 ne le voyait pas). Ouvert, j'y tape « pince » suivi d'un caractère nul, puis
  « Enregistrer le raccordement » : réponse 400, et SOUS le champ, en rouge : « La provenance contient un caractère
  interdit (caractère nul) : corrigez la saisie. » ; bandeau « Raccordement non enregistré — à corriger : Dispositif qui
  limite l'injection » (`j1_d_erreur_dispositif.png`). Puis « Pince de mesure (essai R64) » + enregistrer : 200, l'erreur
  disparaît, le contrôle reste « Non calculé » (onduleur de chaîne, attendu) (`j1_e_dispositif_saisi.png`).
- Défaut croisé (S4, voir « Autres observations ») : le message sous le champ parle de « provenance » pour un champ qui
  n'en est pas une, et la notification flottante l'intitule « Dispositif limitation injection » (la clé reformée, pas le
  libellé de l'écran).

### ACAL874 [S3] — PROUVEE
Clause unique : chaque grandeur électrique affichée (élévation de tension, marge à la limite, puissance injectée, …)
porte un « ? » dont la phrase cite la valeur servie. Montage : copie 613, Expert, `?onglet=raccordement` après la
saisie décrite en ACAL1188 (`j1.mjs`, `j1.json` › bulles), puis `?onglet=cheminement-cables` (`j2.mjs`, `j2.json`).
- Élévation de tension « 0,66 % » : « ? » → « Hausse de tension entre l'onduleur et le point de livraison : 0,656 %, à
  comparer à la limite du gestionnaire de réseau… » ; valeur servie `elevation` 0,6561 (`j1_c_bulle_0.png`, relue).
- Marge à la limite « 2,34 % » : « ? » cite 2,344 % (servi 2,3439). Puissance injectée « 5,3 kVA » : « ? » cite
  5,263 kVA (servi 5,263). Déséquilibre « — » : « ? » → « Branchement monophasé : pas de déséquilibre entre phases à
  vérifier » (texte DOM des quatre bulles dans `j1.json`).
- Même règle sur Cheminement & câbles : « Chute DC cumulée : 0,96 % » → « ? » « … : 0,959 %. » ; « Chute AC cumulée :
  0,66 % » → « … : 0,656 % » ; longueur « 25,0 m » → « Longueur de ce tronçon : 25 m (origine de la mesure : saisie) » ;
  section « 6,0 mm² » → « Ce qui la fixe : plancher DC 6 mm² (décision fondateur 19/08/2026) » (`j2_613che_bulle_0.png`
  relue). Sur 612 (aucun tracé), les deux chutes « — » ont un « ? » qui dit « valeur non publiée » (pas de 0 inventé).

### ACAL879 [S3] — PROUVEE
Clauses : (1) aucun chemin de code (`::`, `[]`, `.py`) dans les textes affichés du Verdict électrique et du
Raccordement ; (2) le même mot pour le statut « omis » sur les deux écrans.
Montage : copies 613 (raccordement saisi) et 612 (raccordement vide, aucun tracé), Expert,
`?onglet=verdict-electrique` et `?onglet=raccordement` ; texte entier du panneau balayé par expression régulière
(`j2.json`, `j3.json` › scan).
- (1) VUE : 0 occurrence de `::`, `[]`, `.py` et 0 clé à tiret bas ou pointée dans les deux panneaux, sur 613 et 612.
  Le motif que P36 lisait avec une clé (`terre.justification_continuite`) se lit maintenant « prise de terre non
  fournie au marché : la justification de continuité de la terre existante reste à cocher — NF C 15-100 §542 »
  (`j3_613_ver_a.png`, relue).
- (2) VUE : le Verdict électrique écrit « Non calculé » (pastille) pour chaque contrôle omis — 612 : puissance
  souscrite, régime du branchement, tension nominale, équilibrage, tronçon de câble, régime de neutre, forte chaleur,
  choix du type d'onduleur (`j3_612_ver_b.png`, relue) ; le Raccordement écrit « Non calculé » pour « Déséquilibre
  entre les phases » et « Limitation de l'injection » (`j1_b_apres_enr_plafond0.png`). Aucun « Non vérifiable » ni
  « Non vérifié » sur ces deux écrans. Le même motif (« Branchement monophasé : pas de déséquilibre entre phases à
  vérifier ») est écrit à l'identique sur les deux.
- Hors clause (voir « Autres observations ») : le même contrôle s'intitule « Équilibrage entre les phases » dans le
  Verdict et « Déséquilibre entre les phases » dans le Raccordement.

### ACAL962 [S3] — NON-JOUEE (réglage société réservé)
Le geste exige de changer le pays réglé de la société (« ma », puis aucun) : réglage société interdit cette nuit ; la
mission le dit « rejoué par l'orchestrateur ». Rien touché.

### ACAL1551 — DEFAUT S3 (le bloc est servi et dans la planche, mais son nom déborde du coffret à l'écran)
Clause : une réponse « oui » ajoute SOC1 au schéma servi et à sa planche ; capture 1440 × 900 du schéma avec le bloc,
à côté de la maquette `Schema.dc.html`. Montage : copie 612 (de 177 ; 1992 absent), `j4.mjs`, `j4.json`.
- Geste : Expert, `?onglet=decisions-electriques`, question lue « Coupure d'urgence DC / arrêt rapide exigé ? »
  (avant : « Non renseigné ») → « Oui » → « Enregistrer les décisions » : `POST entree-electrique/` 200, aucune erreur,
  la liste relue vaut « Oui » (`j4_d_decisions_apres.png`, relue) ; `entree-electrique` relu :
  `exigences.arret_rapide = "oui"`.
- Schéma servi : VU. `GET schema-unifilaire/` rend un bloc `SOC1 | Coupure d'urgence DC (arrêt rapide) | décision
  société` entre QDC1 et l'onduleur (absent avant, `j3.json` › sch612) ; le SVG porte `data-repere="SOC1"` et une ligne
  de nomenclature « SOC1 Coupure d'urgence DC (arrêt rapid… 1 u » (`j4_schema612.svg`, rendu `r1_planche_svg612.png`,
  relu). PDF `schema-unifilaire.pdf/` (200) : la case « Coffret côté panneaux » porte « Coupure d'urgence DC (arrêt
  rapide) » (`j4_planche612_p1.png`, relue) — le repère SOC1 n'y est pas écrit (aucun repère ne l'est dans ce PDF).
- DEFAUT, à l'écran (`j4_f_guide_schema.png`, Guidé › Électrique › « Schéma électrique — Voir », 1440 × 900, relue) :
  dans le coffret côté panneaux, « Coupure d'urgence DC (arrêt rapide) » sort de la case de l'organe et du coffret,
  et l'étiquette « entrée 1 » est écrite PAR-DESSUS « (arrêt rapide) » : illisible. Reproduire : copie 612, réponse
  « Oui », ouvrir le schéma de l'étape Électrique. Cause : `frontend/src/features/calepinage/SchemaUnifilairePanel.jsx::
  Coffret` (nom de l'organe sur une ligne). Un correctif existe sur la branche (be2a3a235, « lot22 (R76 D1) ») mais
  n'est PAS dans le code servi 702c2e3f5 (`git show 702c2e3f5:…` ne contient pas « R76 »).
- Maquette (`r1_maquette_schema.png` à côté de `j4_f_guide_schema.png`, 1440 × 900) : PROCHE. Même ossature
  (deux bandes continu/alternatif, coffrets avec organes à pictogramme, onduleur à cheval sur les deux bandes,
  panneau droit Légende + Cartouche + « Télécharger (PDF) » doré + DXF). Écarts : sections et longueurs de câble
  (« 6 mm² · 14 m ») absentes des liaisons et de la légende ; organes sans phrase de rôle (« protège de la foudre ») ;
  « Compteur de production » et « TGBT » en plus ; liens « Schéma détaillé » / « Raccordement » en plus dans l'en-tête ;
  le débordement ci-dessus.

### ACAL1713 — NON-JOUEE (clauses 1 et 2 : il faut une société SANS norme, réglage société réservé ; clause 3 vue)
Clauses : (1) la phrase « Côté alternatif non dessiné… » se lit entière sur trois lignes ; (2) la nomenclature liste
les équipements même sans norme ; (3) « Client » porte le nom du lead. Montage : copie 612 (1936 absent), onglet
Schéma (Expert, `?onglet=schema`) et `GET schema-unifilaire.pdf/`, `j3.mjs`/`j4.mjs`.
- (1) et (2) : la société de la pile a une norme (`norme_electrique` réglée) ; le côté alternatif est donc dessiné et
  le bandeau n'apparaît pas. Retirer la norme = réglage société, interdit. Couverture automatique :
  `backend/django_core/core/tests/test_electrique_schema.py::LeBandeauTientDansLaPlanche` et
  `::BandeauEtLegendeNeSeChevauchentPas`. Avec norme, la nomenclature de la planche liste QDC1, QAC1, PAC1, ARM1, T2,
  SOC1, W1, chacun avec désignation, calibre et quantité, sans sortir du cadre (`r1_planche_svg612.png`, relue).
- (3) VUE : cartouche de la planche SVG, ligne « Client » : le nom du lead y figure : oui ; en-tête du PDF
  « Client : … » : le nom du lead y figure : oui (`j4_planche612_p1.png`, relue). Couverture :
  `apps/calepinage/tests/test_calx233_sld_libelles.py::CartoucheClientDuLeadTest`.
- Capture 1440 × 900 de l'onglet Schéma : `j3_612_schema_avant.png`, `j4_e_schema_apres.png` (relues) — voir le
  défaut croisé D2 : à cette largeur la planche est une vignette de 256 px (échelle 0,228, texte de 2 à 3 px), ni le
  bandeau ni la nomenclature ni le cartouche ne s'y lisent.
- Maquette : le PDF (`j4_planche612_p1.png`) suit la maquette (deux bandes, coffrets, légende) mais sans nomenclature
  ni cartouche complet (une ligne d'en-tête Client / Référence / Date) ; une bande vide d'environ 170 px sous
  l'en-tête. « Référence » y porte le TITRE du calepinage (« Calepinage (copie) (copie) »), pas sa référence
  (CAL-2612-0612). Verdict maquette : PROCHE.

### ACAL1427 — DEFAUT S2 (croquis lisible en clair, 14 px ; puis le serveur casse le schéma : sombre jamais vu)
Clause : les cinq libellés du croquis sont rendus à 12 px au moins, à la largeur du panneau latéral d'Avancé, en clair
et en sombre, sur un calepinage à fiche incomplète. Montage : l'onduleur 1167 (fiche incomplète) ne se choisit pas à
l'écran (option grisée de `#cel-onduleur-choix`, `j5.out`) ; je duplique donc 551 (fiche module incomplète : Vmp, Voc,
Isc, Imp, Pmax ; aucun onduleur), copies 618, 619, 620 sur des leads neufs. Scripts `j7`, `j9`, `j10`, `j11`, `j12`.
- Clair VU (`j12_b_croquis_clair.png`, `j12_c_panneau_clair.png`, relues ; `j12.json`) : Expert, `?onglet=schema`,
  carte « Schéma unifilaire » du panneau latéral d'Avancé (290 px) : « Modules », « Coffret DC », « Onduleur »,
  « Protections AC », « Réseau » à 14 px, aucun coupé, aucun chiffre ; légende « Croquis de principe, sans valeur :
  votre schéma s'affichera quand les champs ci-dessous seront remplis. » à 14 px ; puis la liste des six manquants.
- Sombre NON VU, DEFAUT : `GET schema-unifilaire/` de la copie répond 200 pendant ~20 s après sa création, puis 500
  (« Une erreur inattendue s'est produite. ») pour de bon. Sondage toutes les 10 s sur 620 : 200, 200, 200, puis 500
  de la 32e à la 189e seconde (`j12.json` › sonde), sans aucune écriture de ma part entre-temps (aucun non-GET dans le
  journal du navigateur clair). Même chose sur 618 et 619 (`j8.json`, `j9.json` puis `j10.json`, `j11.json`). La
  source 551 et les copies dessinées 612 et 615 restent à 200 (`j11.json`). À l'écran, à la place du croquis : la
  phrase rouge « Schéma unifilaire indisponible. » (`j12_b_croquis_sombre.png`, `j10_b_croquis_clair.png`,
  `j7_b_croquis_sombre.png` en Guidé, relues). request_id à chercher dans les journaux du serveur :
  `2098f8f235574e12a67c87e5abec07c3`, `bbdea09e10514777b076242957af9f2b` (620), `99a48bee2cca4d4488f0189b596df179`
  (618), `bc8108be7165419a88a958fcde0cd3d8` (619). Piste (non prouvée) : la bannière « Conception du lead en cours de
  calcul : elle s'affichera dans quelques secondes » est visible pendant la fenêtre à 200 (`j12_b_croquis_clair.png`) ;
  la bascule suit la fin de ce calcul sur un lead neuf, pour une copie SANS plan de pose. Cause dans le code non
  trouvée sans les journaux (la vue `views/schema.py::schema_unifilaire` ne rattrape que les refus nommés).
  Reproduire : créer un lead, `POST calepinages/551/dupliquer/ {lead}`, attendre 40 s, ouvrir l'onglet Schéma.
- Maquette (`r1_maquette_schema.png` à côté de `j12_b_croquis_clair.png`) : ÉLOIGNÉ. La maquette n'a pas d'état
  « fiche incomplète » ; le croquis est une colonne de cinq cases pointillées dans un panneau de 290 px, quand la
  maquette dessine deux bandes (continu / alternatif) sur toute la largeur, avec légende et cartouche à droite.

### ACAL1509 — NON-JOUEE (carte « Les équiper » inatteignable sans réglage société ; calepinage 2008 absent)
Clauses : (1) le clic « Les équiper » laisse `bloquants = []` ; (2) l'affectation écrite garde les 20 modules et leurs
chaînes (6 marqués `optimiseur: true`).
- Le calepinage 2008 n'existe pas sur la pile (404, `p0.json`).
- La carte n'apparaît que si le serveur rend `modules_sous_seuil` non vide, liste calculée « d'après le seuil
  société » (`frontend/src/features/calepinage/plan/AffectationChaines.jsx`, lecture d'`evaluer-electrique`). Sur ma
  copie 612, `evaluer-electrique` rend `"modules_sous_seuil": []` (`p3_612.json`), et le Verdict électrique de 613 et
  612 dit « Choix du type d'onduleur — Non calculé — réglages non saisis : … Écart d'accès solaire dans une chaîne à
  partir duquel étudier des optimiseurs » (`j3.json`, `j3_613_ver_*.png`) : le seuil n'est pas réglé. Le saisir est un
  réglage société, interdit cette nuit. Le catalogue n'a, en plus, aucun optimiseur (`p4.json`).
- À rejouer avec : une société au seuil d'accès solaire réglé (0,7), un calepinage à plusieurs orientations avec accès
  solaire au document, dessiné à la main.

## Autres observations (sans verdict)

- **D3 (S2) — voir ACAL1427 :** le schéma servi d'une copie sans plan de pose passe de 200 à 500 une trentaine de
  secondes après sa création ; l'onglet Schéma n'affiche plus que « Schéma unifilaire indisponible. ».

- **D1 (S3) — clés techniques lisibles à l'écran.** Expert › panneau Schéma (`?onglet=schema`, copie 612), formulaire
  des organes : les étiquettes des champs se lisent « Libellé — coffret_dc », « — sectionneur_dc », « — organe_dc »,
  « — disjoncteur_ac », « — parafoudre_ac », « — compteur_production » (`j4.json`, `j4_a_schema_avant.png`, relue).
  Cause : `frontend/src/features/calepinage/SchemaUnifilairePanel.jsx` (formulaire d'édition, `${libelle} — ${bloc.clef}`).
- **D2 (S3) — planche illisible dans le panneau latéral.** Même écran, 1440 × 900 : la planche A4 est rendue dans
  ~256 px (échelle 0,228, texte de 2 à 3 px de haut), sans zoom (`j3_612_schema_avant.png`, `j4_e_schema_apres.png`).
- **S4 — titres des blocs de la planche SVG** qui sortent de leur case (« Onduleur réseau Huawei… », « Compteur de
  production », « Coupure d'urgence DC ») (`r1_planche_svg612.png`, relue).
- **S4 — ACAL1188, libellés serveur.** Sous le champ du dispositif, l'erreur dit « La provenance contient un caractère
  interdit » (le champ s'appelle « Dispositif qui limite l'injection ») et le message reprend « Dispositif limitation
  injection » (`j1.json`).
- **S4 — un même contrôle, deux noms.** « Équilibrage entre les phases » dans le Verdict électrique, « Déséquilibre
  entre les phases » dans le Raccordement (613, `j3.json`).
- À vérifier : le cartouche du schéma Guidé écrit l'auteur « anon_commercial », un identifiant de connexion et non un
  nom (pile anonymisée : à confirmer sur des données réelles).
- À vérifier : sur 613, « Rapport de puissance … (jugé pour la pose : 15 panneaux — la conception du lead en compte 4
  de 710 W) » : deux comptes de panneaux pour le même dossier (copie dupliquée sur un autre lead, cause probable).

## Objets créés (tous sur la pile de revue, aucun devis)

- Leads d'essai « Preuve-R64 … » : 1884, 1885, 1887, 1890, 1891, 1892.
- Calepinages (copies par `POST dupliquer/`) :
  - 612 (de 177) : décision « arrêt rapide = oui » écrite (ACAL1551) ;
  - 613 (de 482) : raccordement saisi (puissance 6, phases 1, tension 230, limite 3 % + source, cos φ 0,95 + source,
    plafond d'injection 0 kW + justification, dispositif « Pince de mesure (essai R64) ») (ACAL1188, ACAL874, ACAL879) ;
  - 615 (de 177) : non modifiée ;
  - 618, 619 et 620 (de 551, fiche module incomplète, aucun onduleur) : ACAL1427, non modifiées à la main
    (l'écran a lancé `evaluer-electrique` sur 618 et 619 à l'ouverture).
- Aucun objet existant écrit (les calepinages sources 177, 482, 551 n'ont été que lus et dupliqués) ; aucun réglage
  société, aucune fiche du catalogue touchés. Un essai de duplication de 551 vers le lead 1887 a été refusé (409 : le
  lead a déjà un calepinage ouvert), rien n'a été créé.

## Journal des requêtes bloquées

Aucune ligne `BLOQUE` dans les journaux `net` de `j1` à `j12` : aucune requête vers `simul`, `generer` ou `devis`
n'est partie. Je n'ai cliqué ni « Simuler », ni « Générer le devis », ni « Passer outre et générer ». Les requêtes
non-GET vues dans le navigateur sont `evaluer-electrique` (612, 613, 618, 619, lancé par l'écran), `raccordement`
(613, enregistrement), `entree-electrique` (612, enregistrement), `reporting/vitals` et `reporting/problemes-client`
(618, 619, 620 : l'écran signale lui-même le 500). Celles du script, par `ctx.request` : `crm/leads/` (création) et `dupliquer/`. Après les enregistrements du
raccordement et des décisions : aucune simulation demandée.
