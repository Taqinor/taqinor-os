# Vérification des preuves P1 (lot 12, relecteur h) — 2026-12-04

Source : trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P1.md`, captures et scripts
`C:/dev/taqinor-pile-revue/tmp/preuves/P1/` (images ouvertes : p1i_cibles, p1h_cmp, p1k_phrase, r4_a_sel,
r4_b_apres_affecter, r5_a_bouton_actif, r5_b_reload, q3_panneaux, q5_toit, p1e_max ; JSON lus : p1i, p1j, p1c, p1d,
p1e, q2, q3, q4, q5, r4, r5 ; scripts lus : p1c, p1d, p1i, q2, q4, r4, r5). Lignes du plan : `docs/plans/PLAN_AUDIT_CALEPINAGE.md`
l. 1482, 1589, 1678, 1729, 1731, 1752, 1776, 1794, 1797, 1865. Code lu dans ce worktree (dev-lot12, tête a3824d25b).
Substitution commune : les calepinages nommés par les tâches (1974, 1936, 1899, 1988…) répondent 404 sur la pile ;
le relecteur a rejoué sur ses calepinages 157 / 167 / 170. Je l'accepte comme montage équivalent quand l'état visé est reproduit.

## A. PROUVÉE — clause par clause

### ACAL1746 (l. 1794) — verdict : COCHABLE
| clause | vue ? | preuve |
|---|---|---|
| Expert, étape Panneaux, cartes chiffrées du bas du panneau droit | oui | p1i_cibles.png : « Expert » actif, rail Panneaux, quatre chiffres sous les liens |
| quatre cartes sur deux lignes de deux | oui | p1i_cibles.png : (8 panneaux de 715 W · 5,72 kWc) / (Factures du lead · Brouillon) |
| libellés entiers | oui | « 8 panneaux de 715 W », « Factures du lead » (renvoyé à la ligne, entier), « CIBLE — PANNEAUX », « SOURCE DE LA CIBLE », « STATUT » lus en entier |
| « Factures du lead » et « Brouillon » ne se chevauchent plus | oui | p1i_cibles.png, colonnes x≈1087 et x≈1244 distinctes |
| ne débordent plus à droite | oui (image seule) | bord du panneau r = 1377 (p1j.json `panel`), « Brouillon » finit vers x≈1325 sur l'image |
| capture 1440 × 900 | oui | scripts `viewport:{width:1440,height:900}` |
Réserves non bloquantes : la mesure DOM (p1i.json) ne trouve qu'UNE carte (`cal-cible-panneaux`, seul `data-testid` posé :
`frontend/src/features/calepinage/AtelierPanneaux.jsx` l. 271-273) : le « rien ne déborde » des trois autres repose sur l'image.
Persistance (« rouvrir ⇒ identique : mise en page ») non rejouée ; c'est de la mise en page sans état, je ne la compte pas manquante.

### ACAL1640 (l. 1729) — verdict : COCHABLE
| clause | vue ? | preuve |
|---|---|---|
| atelier Expert, étape Panneaux | oui | p1k_phrase.png |
| champ DATE | oui | p1k_phrase.png « 20/12/2028 » ; p1j.json `sun.v = "2028-12-20"` |
| phrase dessous, même date | oui | p1k_phrase.png « … calculé pour le 20 décembre 2028. » |
| capture 1440 × 900 | oui | p1k.mjs |
Remarque : l'année 2028 vient de la date de scène par défaut (`frontend/src/features/calepinage/atelier/coque/etapes/panneaux/formats.js` l. 31,
`Date.UTC(2028, …)`) ; la phrase la suit (`HeureLegale.jsx::dateDuJourDeScene`). Non demandé par la clause : changer la date et relire la phrase
(le « une seule source » serait alors vu en mouvement, pas sur une seule valeur).

### ACAL1642 (l. 1731) — verdict : NON COCHABLE (une clause non vue)
| clause | vue ? | preuve |
|---|---|---|
| Panneaux › Affectation des chaînes (Expert) | oui | r4_a_sel.png, r5_b_reload.png |
| modules sélectionnés par glissé | oui | r5.json `sel: "3 module(s) sélectionné(s)"` (glissé 1→2 + Maj-clic 5) ; r4 : glissé 4→6 = 4 sélectionnés (3, 4, 6, 7) |
| Optimiseur = Oui, « Affecter la sélection » | oui | r4_b_apres_affecter.png (champ « Oui ») ; r4.mjs / r5.mjs `selectOption('oui')` puis clic `cal234-affecter` |
| les modules prennent le liseré | oui (run r4) | r4.json `apres_clics` → `apres_aff` : 4, 6, 7 passent de `data-optimiseur=non` à `oui` (3 l'était déjà) ; r4_a → r4_b : le cadre jaune apparaît sur 4, 6, 7. Le liseré est `border-2 border-primary` (jaune), la sélection `ring-2 ring-foreground` (marine) : `frontend/src/features/calepinage/plan/AffectationChaines.jsx::AffectationChaines` l. 687-688. La réserve « confondus » du relecteur est donc trop forte : r5_b_reload.png (sans sélection) montre le cadre jaune seul sur 1-7, pas sur 8. |
| « Enregistrer l'affectation manuelle » **s'active** | **NON VUE (état avant absent)** | seul l'état après est mesuré : r4.json `enreg_dis:false`, r5.json `btn_dis:false`, r5_a_bouton_actif.png. Aucun `isDisabled()` lu AVANT « Affecter ». Le code dit qu'il est désactivé à l'ouverture (`disabled={lectureSeule || !aProposition || …}`, `aProposition = editions.size > 0 || retirees.size > 0`, l. 564 et 844) mais ce n'est pas vu. |
| le rechargement relit le drapeau | oui | r5.json `entree` (GET entree-electrique, 1-7 `opt`) et `reload` (data-optimiseur 1-7 `oui`, 8 `non`) ; r5_b_reload.png |
Geste manquant (un seul) : sur la page rechargée, AVANT « Affecter la sélection », lire `isDisabled()` de « Enregistrer l'affectation
manuelle » (attendu `true`) et capturer, puis la même lecture après (attendu `false`). Pour lever aussi la réserve de compte : remettre
d'abord les 8 modules à Optimiseur = Non et enregistrer, puis marquer exactement 3 modules (attendu 3 cadres jaunes, 5 sans).

## B. DÉFAUTS

### B1. ACAL1728 — « ? » qui ne s'ouvre pas à Entrée : CONFIRMÉ (cause trouvée)
- Mesure : p1c.json (4 « ? » de la barre : `enter:false, enter2:false, space:true`) ; p1d.json `Enter -> false` ×3 puis `Space -> true`.
- Cause : `apps/web/src/scripts/roofPro11/mapDraw.ts` l. 1574 pose un `document.addEventListener('keydown', … clavier.frappe(e))` ;
  `apps/web/src/scripts/roofPro11/clavier.ts::createClavier.frappe` appelle `e.preventDefault()` dès que la touche résout un raccourci,
  et `raccourcisAtelier.ts::TABLE_RACCOURCIS` l. 36 mappe `Enter` (sans modificateur) à `poser`, sans restriction de mode
  (`PLAN_CLAVIER`, clavier.ts l. 84, ne porte pas de `modes`). La seule exemption est `clavier.ts::estChampDeSaisie`
  (INPUT, TEXTAREA, SELECT, contentEditable) : un `<button>` n'est pas exempté. Le clic natif d'un bouton à Entrée est l'action par défaut
  du `keydown` → annulé ; Espace clique au `keyup` et n'est pas dans la table → passe. Le « ? » (`commun/Pourquoi.jsx`, bouton Radix
  `PopoverTrigger`) n'y est pour rien.
- Portée (jumeaux) : TOUT bouton de la page de l'atelier, quand le constructeur est monté, ignore Entrée (même cause), pas seulement les « ? ».
- Plus petite correction : dans `clavier.ts::frappe` (ou `estChampDeSaisie`), laisser passer la frappe quand la cible est un contrôle
  activable : `if (cible?.closest?.('button, a[href], [role="button"], summary')) return null` ; test : Entrée sur un bouton focalisé
  ⇒ `defaultPrevented === false`.
- Le clic souris « ne s'ouvre pas non plus » de la trace est FAUX : dans p1d.mjs le clic suit une séquence qui laisse la bulle ouverte
  (`Enter -> true` en dernier), le clic la referme (`click:"false"`). Non concluant, pas un défaut.
- Effet sur un chiffre vu par un client : aucun (accès clavier ; aucun nombre ne change).

### B2. ACAL1749 — CONFIRMÉ (deux parties)
**(a) « Puissance 0,00 kWc »** — q3_panneaux.png et q3.json : barre « Puissance 0,00 kWc » (sans chiffre « Panneaux »), carte
« Couvrir la facture 0 panneaux 0,00 kWc », phrase « … votre pose en compte 0,00 kWc », en-tête « 164 panneaux · 117,98 kWc », liste « 148 panneaux ».
- Cause : la garde livrée (`EtapePanneaux.jsx::sansPuissanceNulle`, commit 6b9268cc0, l. 77-81) ne joue que si `figures.panneaux > 0`.
  Sur le vrai document (exemple de la spec, q1_137.json) le constructeur lit **0** panneau sur le pan : les 148 sont 96 (`poseSurfaces` sol-1)
  + 48 (ombrière omb-1) + 4 positions dans z1/z2 (q4.json `surf`). La garde ne se déclenche pas ; la phrase `figures.production` et la carte
  (`CombienDePanneaux`) ne passent par aucune garde. Le test `EtapePanneaux.test.jsx` « ACAL1749 » monte un constructeur qui écrit
  « 148 panneaux » + « 0,00 kWc » : hypothèse que la pile dément (le test teste un chemin qui n'arrive pas).
- Plus petite correction : retirer la condition `panneaux > 0` de `sansPuissanceNulle` (0 panneau ⇒ puissance omise comme l'est déjà
  « Panneaux » ; > 0 ⇒ « module à choisir »), étendre la même garde à la phrase de production et à la ligne de la carte ; et, pour la clause
  « 148 panneaux », afficher le total du site (`usePoseVivante`, déjà lu : la ligne « Total du site » d'ACAL2022 exige aujourd'hui
  `figures.panneaux > 0`, l. 519). Test rouge : constructeur à « 0 panneaux / 0,00 kWc » et site à 148.
- Effet sur un chiffre vu par un client : l'étape Panneaux (montrable au client par « Montrer au client ») affiche une puissance fausse (0,00)
  contre 106-118 kWc ailleurs. Effet sur le devis ou le PDF : non vérifié.
- Hors tâche, vu en passant : en-tête 164 (somme des `count` de zone) contre liste 148 (positions) sur le MÊME calepinage 167 :
  deux comptes de panneaux pour un document.

**(b) coordonnées absurdes** — q4.json : `import-layout` HTTP 200, `surfaces_chiffrables[].chiffree: null` partout ; q5_toit.png / q5.json :
écran du toit, 4 × « Une erreur inattendue est survenue. », aucune surface, aucun motif.
- La clause « la surface … est refusée avec un motif, pas affichée » n'est PAS faite : la surface n'est pas affichée, mais aucun motif ;
  le commit 6b9268cc0 ne touche que `EtapePanneaux.jsx` et son test (`git show --stat 6b9268cc0` : 2 fichiers) — la partie surface
  n'a pas été codée.
- Cause des 4 toasts : NON ÉTABLIE (q5 ne garde ni console ni réseau). Le calepinage 170 a AUSSI `modules: []` ; l'écran du toit du 167
  (mêmes `modules: []`, sommets normaux) n'a pas été ouvert : on ne sait pas si les toasts viennent des sommets ou du module absent.
- Montage de la trace différent du constat : le constat lisait la surface de l'exemple NON modifié (1 471 691 255 051 m²) ; le relecteur a
  remplacé `zones[0].vertices` par 1e9. Les deux sont à rejouer.
- Plus petite correction : non proposable sans la cause des toasts ; côté surface, refuser à la lecture (`mesures`/`surfaces_chiffrables`)
  une aire hors borne avec un motif servi, que l'écran du toit dit au lieu d'un toast générique.
- Effet client : aucun chiffre faux affiché (rien n'est affiché) ; écran cassé sans motif.

### B3. « Le plus de panneaux » sans « ≈ N % » — EXIGÉ
- ACAL1613 (l. 1589), Then : « chaque carte porte « ≈ N % de la consommation » calculé par la même fonction » ; ACAL1917 (l. 1835, `[ ]`,
  ouverte) : « les deux cartes … disent panneaux, kWc et % de la consommation à l'ouverture et après un rechargement ».
- Vu : p1e_max.png / p1e.json « Le plus de panneaux 30 panneaux 21,45 kWc » sans %. La clause 1 d'ACAL1613 est donc VUE FAUSSE (pas
  seulement non jouée).
- Cause : `EtapePanneaux.jsx::CombienDePanneaux`, `part(fig)` (l. 254) exige `fig.couverture` lu au constructeur ; depuis ACAL2022 le
  constructeur ne sert la part que pour la conception servie (la barre de p1e_max n'a pas « De la consommation » non plus), et
  `couvertureServie` (l. 281) ne rend rien si le kWc diffère de la conception. Tension de spécification ACAL1613/1917 contre ACAL2022 :
  la part de la carte max demande une part SERVIE à cette taille (serveur), pas un calcul front.
- Effet client : un chiffre absent, aucun chiffre faux.

## C. NON-JOUÉE — montage manquant
| id | montage exact qui manque | sans écrire au catalogue ? |
|---|---|---|
| ACAL1663 | Sur 157 (715 W, 8 posés) : choisir « Panneau Jinko 710W » au menu Panneau, ajouter un second pan laissé vide, lire barre et carte (8 × 710 W = 5,68 kWc attendu partout) et l'absence de « Plusieurs modèles posés » (`moduleSelect.ts` l. 426). La valeur 700 W n'est pas nécessaire, l'invariant est le même. | oui (modules 710/715/720 déjà au catalogue, p1h_cmp.png) |
| ACAL1518 | Un système de fixation avec composants dont une quantité décimale en mètres (« 13,24 m »), appliqué au calepinage, puis rechargement ; mesurer aussi la liste « Choix du système » (seul le bouton du classeur est mesuré : x 1104-1360 < bord 1377, p1j.json). | NON (créer un système de fixation = écriture catalogue société) ; la moitié « contenu dans la colonne » est faisable et à moitié vue |
| ACAL1318 | Lire `GET calepinages/<id>/modules-disponibles/` (champ `en_stock`, `services/disponibilite_stock.py::marquer_en_stock`) et comparer ligne à ligne au menu Panneau (p1f/p1h) ; ouvrir le menu onduleur et faire de même. | oui (lectures seules) |
| ACAL1947 | La preuve en direct exigée par la tâche est « API seulement — 0 écran : test de rendu » : lancer le cas `apps/web/src/scripts/roofPro11/shadingUi.test.ts` « ACAL1947 » (l. 741). À l'écran : 157 a déjà un pan au libellé ≠ identifiant (« Zone 1 » / `area-2`) et Chaîne 1 ; il manque une obstruction (la Cheminée) pour que l'info-bulle d'ombrage existe, puis survol d'un module. | oui (écriture du calepinage seulement) |
| ACAL1613 | Clause 1 : vue FAUSSE pour la carte max (voir B3). Clause 2 : générer un devis brouillon depuis un calepinage dont la couverture du devis diffère de plus d'un point de celle de la carte, sans l'envoyer, et lire la carte (« le devis annonce N % »). | oui (devis brouillon, rien au catalogue) |

## Ce que je n'ai pas couvert
Aucune exécution de test ni de pile. La cause des 4 toasts d'ACAL1749 (b) n'est pas établie. L'effet d'ACAL1749 (a) sur le devis ou le PDF
n'est pas vérifié. ACAL1728 clauses (1) et (3) (vues par le relecteur) non re-vérifiées image par image au-delà de p1c.json / p1e.json.
