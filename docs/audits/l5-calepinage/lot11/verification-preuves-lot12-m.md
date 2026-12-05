# Vérification m — preuves P2 et P6 du 2026-12-05 (relecteur adverse)

Base : branche `dev-lot13` (tête `9a5736961`) ; la pile servait `2a28c75b2` (125 commits plus tôt, `git rev-list --count`).
« Aucun commit depuis `2a28c75b2` » ci-dessous = `git log 2a28c75b2..HEAD -- <fichiers cités>` vide à cette tête.
Lu : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P2.md`, `preuves-P6.md`, les lignes entières du plan
(`docs/plans/PLAN_AUDIT_CALEPINAGE.md` l. 1633, 1649, 1683, 1561, 1725, 1577, 1745, 1724, 1975, 1960, 1876, 1715, 1846,
1792, 1629, 1764), les captures et JSON sous `C:/dev/taqinor-pile-revue/tmp/preuves/P2/` et `.../P6/`, le code de la tête.
Aucun fichier produit modifié. Aucun montant, aucun nom de client ci-dessous.

## A. Tâches dites PROUVEE

### ACAL1965 — COCHABLE AVEC RÉSERVE
| clause | preuve | vu |
|---|---|---|
| pan unique + ombrière tracée, enregistrée : le pan part, une seule surface | `j1f_a_documents_ombriere.png` : en-tête « 24 panneaux », Documents « SURFACES CHIFFRABLES Ombrière 1 — 24 modules » (une ligne) ; `j1f.json` `layoutZones: 0` (aucun pan au document) | oui |
| « Annuler » la rend | `j1g_a_annule_carte.png` (cal. 175) : « Action annulée. », pan 12 × 8 revenu, 8 panneaux ; `j1g_b_documents.png` « Zone 1 — 8 modules » | oui, par ↶ |
| relire / rouvrir ⇒ une surface, aucun pan fantôme | `j1f_b_documents_recharge.png` + `j1f.json.docs_recharge` identiques ; `layoutZones: 0` | oui |
| Documents « 1 surface » | une seule ligne de surface | oui |

Réserve : l'annulation est jouée par ↶ sur un autre calepinage (175) ; le bouton dédié « Annuler : rétablir le pan de tracé »
est caché (voir D-1). Après rechargement ↶ dit « Rien à annuler. » (`j1f.json.statusUndo`) : historique de séance, attendu.

### ACAL1425 — COCHABLE AVEC RÉSERVE
| clause | preuve | vu |
|---|---|---|
| ouvert à neuf (chargement de page) | `j3.mjs` : `page.goto(.../calepinage/191)` puis Expert → Toit → Terrain | oui |
| « Champ enregistré — contour tracé, 33 m² » | `j3_b_contour.png`, `j3.json` `cal-terrain-contour-trace` | oui |
| « Lire la pente du relief » actif | `j3.json` `cal-terrain-relief-lire … dis=false` | oui |
| largeur × profondeur disent ne pas s'appliquer | phrase « Largeur et profondeur ne s'appliquent pas à un contour tracé. » | oui (phrase unique sous le bloc ; les deux champs restent saisissables, `dis=false`) |
| surface et modules affichés | `j3.json` « 4 MODULES POSÉS (MOTEUR) », « 4 TABLES », « 2,86 kWc » | oui |
| l'onglet ne réécrit pas le contour | en-tête « Enregistré à 01:05 » sans « Modifications non enregistrées » après ouverture de l'onglet | inféré, pas de relu du layout avant/après |

Réserve : la non-réécriture est déduite de l'en-tête, non d'un `roof_layout` relu avant/après. Le nom affiche « (sol-1) » (D-4).

### ACAL1523 — PAS COCHABLE
| clause | preuve | vu |
|---|---|---|
| 2 / 10 / 0,03 + source saisis, note « N châssis de 2 × 10 posés » | `j5_b_carte.png`, `j5.json.note` = « 4 châssis de 2 × 10 posés » | oui |
| compte multiple de 20 | 88 → 80 (`j5.json.avant/apres`) | oui |
| **le layout ENREGISTRÉ porte des paires de rangs à 0,03 m** (« on lit le layout enregistré ») | aucun `roof_layout` de 199 relu (`j5_api.json` = fiche du calepinage, pas le layout) ; le jeu est dit « non mesurable à l'écran » | **non** |
| relire / rouvrir ⇒ châssis reposés tels quels | `j5_c_recharge.png` : 80 panneaux, note conservée | oui pour le pavage |
| (même clause) les champs du châssis | `j5_c_recharge.png`, `j5.json.recharge = ["","",""]` : rangs / modules / jeu / source VIDES | **défaut** |

« 60 panneaux » contre 88 : écart de jeu de données (le calepinage 1968 n'existe pas sur la pile), pas une clause.
Le jeu de 0,03 m EST mesurable sans écran : `roof_layout.zones[i].geometry.panels[]` porte `cx`/`cy` en mètres (vu dans
`j9_layout.json`) : écart entre rangées appariées = Δcy − côté du module dans la pente.

**Champs vides après rechargement = défaut d'affichage, pas de perte de donnée** : le châssis est bien au document (après
rechargement l'optimiseur repave en 80 avec la note, or `optimizer.ts` l. 842/1026 lit `optionChassis(ctx.activeArea()?.chassis)`,
hydraté par `prefill.ts` l. 1434 `emettreChassis(z.chassis)`). Cause : `chassisPavage.ts::monterChampsChassis` ne remplit les
champs que sur l'événement `toggle` du `<details>` (l. 110-114) ; `structurePose.ts::grouperStructurePose` (ACAL1522,
`4f3604060`) pose `rubrique.open = true` au montage (`roof-tool-pro11.ts` l. 1370), avant l'hydratation : le seul `toggle`
lit un pan sans châssis, et ré-ouvrir un `<details>` déjà ouvert ne refait aucun `toggle`. Régression d'ACAL1522 par rapport
au constat d'ACAL585 (« les quatre champs … reviennent à la réouverture »). Jumeaux touchés par le même schéma :
`coupuresPavage.ts` l. 122 et `piedsChassis.ts` l. 53. Risque : un champ retouché déclenche `validerChassis` sur trois champs
vides (refus « Rangs par châssis ») ; tout vider puis valider efface `pan.chassis` (l. 120) sans que l'écran l'ait montré.
Correctif attendu : remplir les champs à l'hydratation et au changement de pan actif (pas seulement sur `toggle`), pour les
trois rubriques ; test : document avec `zones[0].chassis` relu ⇒ champs remplis sans clic.
Geste à rejouer : cal. 199, `GET calepinages/199/` champ `roof_layout` : lire `zones[0].chassis` (= {2, 10, 0.03, source}) et
calculer l'écart entre rangées appariées sur `geometry.panels[].cy`.

### ACAL1415 — PAS COCHABLE
| clause | preuve | vu |
|---|---|---|
| **pan jamais touché, Enregistrer, recharger ⇒ « … module de départ, à confirmer »** | `j6.mjs` : `a_neuf` est lu AVANT tout enregistrement (`j6.json.a_neuf.head` « Modifications non enregistrées ») ; aucun autre JSON de P2 n'a « à confirmer » après rechargement (`j7.json` aussi avant enregistrement) | **non** — c'est exactement le défaut d'origine (ACAL913 : la mention perdait « à confirmer » après Enregistrer + recharger) |
| choix explicite ⇒ « Module posé : … » | `j6.json.b_choisi` | oui (réserve : même valeur que l'option déjà sélectionnée) |
| choisi, enregistré, rechargé ⇒ « Module posé » | `j6_c_recharge.png`, `j6.json.c_recharge` | oui |
| `geometry.moduleChoisi: true` si choisi, absent sinon | aucun `roof_layout` relu | non |

Geste à rejouer : calepinage neuf, tracer un pan, NE PAS toucher la liste « Module du pan », Enregistrer, recharger, Expert :
lire `#rp9-pan-module-mention` ; `GET` le calepinage, `roof_layout.zones[0].geometry.moduleChoisi` absent ; puis choisir un
AUTRE module que celui affiché, Enregistrer, recharger : « Module posé » et `moduleChoisi: true`.

### ACAL1636 — PAS COCHABLE (clause 2 manquante)
| clause | preuve | vu |
|---|---|---|
| PVGIS ⇒ « Calculée par PVGIS », jamais « Non nommée » | `r186_p4.png` (ouvert) : ligne « Transposition vers le plan des modules — Calculée par PVGIS … » ; `res_186.json` `"service": "seriescalc"` ; code `rapport/site.py::_transposition` | oui |
| **fichier horizontal ⇒ le modèle employé reste nommé** | non jouée | **non** |

La clause 2 est jouable sans réglage société : `POST calepinages/<copie>/meteo-fichier/` (champ fichier + fournisseur,
`views/meteo_fichier.py::meteo_fichier`) avec un EPW horizontal, simuler, `GET rapport-etude.pdf` p. 4 : la ligne doit nommer
le modèle (`services/transposition.py` l. 256 publie `meteo.transposition.modele`). Le relecteur a lui-même classé NON-JOUEE
ACAL2048 pour une clause « comme avant » analogue : même traitement ici.

## B. Défauts

### ACAL1511 — CONFIRMÉ, non corrigé à la tête
`j4_a_calcule.png` (ouvert) : « 93,72 kWc » et « 56,3 % » sur des lignes distinctes (clause chiffres OK), mais libellés
sur 2-3 lignes (« ALLÉE IMPOSÉE ENTRE RANGÉES (M) — VIDE = CALCULÉE CONTRE L'OMBRE D'HIVER » sur 3 lignes, visible).
Cause : `frontend/src/features/calepinage/ModeTerrain.jsx::CHAMPS` (l. 65-76) met l'aide dans le libellé
(« Allée imposée … — vide = calculée contre l'ombre d'hiver », « Orientation des rangées (°, 180 = sud) »), rendu en
`text-xs uppercase tracking-wide` (l. 256) dans une colonne d'environ 240 px ; la requête de conteneur (l. 247
`@lg:grid-cols-3`) ne change que le nombre de colonnes. Aucun commit sur ce fichier depuis `2a28c75b2` (`git log` vide).
Correctif attendu : libellés courts (« Allée entre rangées (m) », « Orientation des rangées (°) ») et l'aide dans une ligne
sous le champ, comme `MENTION_PENTE_NON_PRISE_EN_COMPTE` ; test : aucun libellé de `CHAMPS` au-delà d'une longueur bornée.

### ACAL1656 — CONFIRMÉ ; un seul des codes cités est corrigé depuis la pile
`r186_p4.png` (ouvert) : « Profil d'horizon : dem_pvgis » et « Angle d'incidence du direct : core.calepinage.soleil (CALX146). » ;
`r186_p8.png` : colonne de codes `niveau_irradiance`, `qualite_module`, `mismatch_fabricant`, `ohmique_dc`… coupés en lettres ;
`rap_186.txt` l. 842-843 « FicheTechnique.degradation_annuelle_pct », l. 1045-1064 « (core.electrique) ».
- IAM : `services/etapes/iam.py::REFERENCE` contient le texte, imprimé brut par `rapport/site.py::_modele_d_etape` →
  `_modele_nomme(…, etape['reference'])` (et p. 20 par la colonne source de la cascade).
- horizon : `rapport/site.py::_ligne_horizon` imprime `horizon['origine']` brut.
- FicheTechnique.* : `rapport/preuve.py::html_de_section` imprime `resultat['avertissements']` par `escape(a)` sans
  `motif_lisible` (le résultat lisible `champs_lisibles.avec_motifs_lisibles` n'est appliqué qu'à l'écran).
- codes p. 8 : `rapport/pertes.py::_ligne_etape` imprime `etape['etape']` en première colonne.
- `(core.electrique)` : **déjà corrigé** après la pile par `84528eafc` (ACAL1716, `annexe_hypotheses.py` « calcul électrique »).
- Le garde-fou de `84528eafc` (`test_calx297_rapport_etude.py::AucunJargonDansLeRapportTest`) ne protège pas : regex
  `\w+\.\w+(\.\w+|\[\])` ignore les clés à deux segments (`FicheTechnique.x`) et les codes `snake_case` ; sa fixture n'a ni
  référence IAM réelle ni horizon. Fichiers `site.py`, `preuve.py`, `pertes.py`, `iam.py` : aucun commit depuis `2a28c75b2`.
Correctif attendu : passer référence IAM, origine d'horizon, avertissements et colonne de code par la traduction de métier
(ou retirer la colonne de code) ; élargir le garde-fou au résultat réel du cal. 186 (codes `_` et chemins à deux segments).
Clause (1) « saisie du calepinage » non jouée : saisir un poste de pertes sur une copie de calepinage (écriture calepinage seule), simuler, p. 7-9.

### ACAL1635 — CONFIRMÉ, non corrigé à la tête
`r186_p10.png` (ouvert) : borne de droite « 18 499,605 kW » (le « h » sort du cadre, et « 18 » touche « 499 ») ; la borne de
GAUCHE est coupée aussi (« 350,429 kWh » au lieu de « 88 350,429 kWh », que le relecteur n'a pas noté) ; « −0,75 % » et
« 0,0 % » se chevauchent ; « 73,377 % » à 3 décimales. `r186_p11.png` : « 88 350,429 kWh », « 56 472,57 kWh ».
Cause : `services/diagramme_pertes.py::svg_de_cascade` l. 183-193 centre (`ancre` 'middle') les deux bornes sur la première /
dernière colonne avec la valeur servie à 3 décimales (`nombre_tel_que_servi`) ; les pourcentages sont centrés sur des colonnes
plus étroites que leur texte ; p. 11 `services/diagramme_energie.py` l. 105 même formateur. Aucun commit depuis `2a28c75b2`.
Correctif attendu : kWh arrondis à l'entier pour l'affichage (le servi ne change pas), première borne ancrée 'start' et
dernière 'end' ; pourcentages à une décimale et décalés/tournés quand l'écart de colonne est inférieur à leur largeur.

## C. NON-JOUEE : geste exact

- **ACAL2048** (« sans surface comptée, le résumé dit le `result` ») : le `result` visé est `roof_layout.result`
  (`ResumeAtelier.jsx::lireResultat` l. 22-25), pas une simulation. Jouable sans réglages : lire (GET) les `roof_layout`
  des calepinages existants et en ouvrir un dont aucune zone n'a `geometry.count > 0` ni `poseSurfaces[].engine.modules`
  mais qui porte `result.panels` ; à défaut, écrire un tel layout sur un calepinage de preuve (écriture calepinage seule).
  Feuille « Avancé » : `cal-resume-atelier` = `result.panels · result.kwc`.
- **ACAL2032** : « Ajouter un panneau » ARME la pose, le clic suivant SUR LE TOIT la commet (`layoutEditor.ts` l. 1500,
  1909, 2154) ; six clics sur le bouton ne font qu'armer / désarmer. Geste : 12 × 8, « Panneaux à poser » vide → Déplacer
  les panneaux → Placement libre → sélectionner tout et supprimer, puis 6 × (bouton puis clic sur un point libre du pan) ;
  capture ; changer le module ; déplacer un obstacle sur un panneau ; changer une cote du toit (Appliquer les cotes) ;
  capture après chacun ; Enregistrer, recharger, relire `freeState`. Aucune écriture réglages.
- **ACAL1970** : le motif n'est noté que pour le pan ACTIF et seulement si un besoin existe
  (`motifPanVide.ts::motifPenteNord` : `nordique && poses === 0 && besoin > 0` ; `optimizer.ts` l. 1388/1485 avec
  `ctx.activeAreaId`, `ctx.neededPanels`). Le cas « 2 pans, Zone 2 inactive sans besoin » ne peut donc rien écrire : ce
  n'est pas une preuve contre. Geste : « 1 pan » 12 × 8, Orientation 0, Toit en pente 22°, « Panneaux à poser » = 8,
  Enregistrer ; GET `roof_layout.motifsPansVides` ; puis planche PDF du calepinage. Si le solveur pose malgré tout des
  panneaux au nord, la clause n'est pas atteignable ainsi : à dire.
- **ACAL1626** (« résultat complet ⇒ aucune ») : un résultat sans étape omise exige fiches et réglages complets.
  Lecture seule d'abord : les `res_*.json` de P6 simulés ont tous 42 `motif_omission` non vides (comptés) ; si aucun
  calepinage de la pile n'en a 0, **impossible sans écriture** (réglages société / catalogue) ; le test unitaire reste la preuve.
- **ACAL1928** (socle manquant) : il faut un réglage société sans poste de pertes ni `seuil_bas_dc_ac`.
  Aucun `res_*.json` de P6 ne contient « Pertes non renseign » (compté : 0 partout). **Impossible sans écriture** de réglages,
  sauf calepinage ancien de la pile dont le résultat le porte encore (scanner `GET resultat/` en lecture).
- **ACAL1744** : 208 est hors réseau et `a_jour` (`poll208.out`). Geste : `GET calepinages/208/rapport-etude.pdf` avec un délai
  client de 600 s (ou `rendre_rapport` en shell Django, sans écriture), pages Consommation et Hors réseau. « profil de la
  facture » (`rapport/consommation.py` l. 35, origine `facture_lead`) : une copie de calepinage SANS courbe saisie à
  l'atelier, sur un lead qui a une facture, simulée. Pas de réglages.
  **> 180 s** : non établi comme défaut propre au hors réseau. `rapport/hors_reseau.py` n'importe que `escape`,
  `nombre_tel_que_servi`, `_mois_libelle` (aucun calcul) ; le rendu est synchrone dans `views/documents.py::rapport_etude_pdf` ;
  la même pile mettait environ 100 s pour 186 et dépassait 2 min pour une simulation de 34 modules (209). Lecture : état de la
  pile pour l'écart 100 s → 180 s, mais un rendu PDF synchrone de 100 s est un risque réel de délai dépassé en production
  (à mesurer sur une pile au repos : `time` de `rendre_rapport` sur 186 et 208).
- **ACAL1912 clause 2** : cal. 208 (2 panneaux hors chaîne, `a_jour`) : Guidé → étape **Résultats** (pas Raccordement) →
  capture 1440 × 900 de la carte « Ce qui est déjà sûr » ; `rapport-etude.pdf` de 208 (délai 600 s) p. 3 : kWc compté à côté
  du kWc posé. Aucune écriture.

## D. Autres observations de P2

- **D-1 Annulation du pan inatteignable — défaut réel.** `poseSurfaces.ts::monterAtelierPose` monte le panneau des surfaces
  (avec « Annuler : rétablir le pan de tracé ») DANS `ctx.dom.areasWindowEl` ; `zones.ts` l. 564 le cache quand
  `!anyResult && areas.length < 2` : après le remplacement du seul pan il ne reste qu'un pan vierge sans résultat. Seul ↶ défait.
- **D-2 403 à chaque chargement — état de la pile, très probablement.** Chaque capture porte « Imagerie satellite indisponible
  — fond neutre » ; `apps/web/src/lib/roofConfig.ts::STATUT_IMAGERIE_INDISPONIBLE` est « affiché quand le STYLE d'imagerie est
  refusé (403, panne) » (ACAL377) : jeton Mapbox refusé pour la pile. Non vérifié par URL : rejouer avec
  `page.on('response', r => r.status() === 403 && console.log(r.url()))`.
- **D-3 Compteur partagé sol / ombrière — défaut réel (mineur à l'écran, risque d'identifiant).** `poseSurfaces.ts::enregistrerContour`
  passe `list.length + 1` comme rang à `saisirSurface`, qui forme `id: \`${genre}-${rang}\`` et `label: … ${rang}` (l. 700-701) :
  « Ombrière 2 » après « Champ au sol 1 ». Le même calcul peut redonner un identifiant déjà pris après une suppression
  (sol-1, sol-2, supprimer sol-1 ⇒ le suivant est sol-2) : non joué, à couvrir par un test.
- **D-4 « (sol-1) » affiché — défaut réel (jargon).** `frontend/src/features/calepinage/ActionsSurfacePose.jsx` l. 58 :
  `` `${surface.label || libelles.defaut} (${surface.id})` ``.

## OPTIONNEL (hors verdict)
- « Écrêtage 73,377 % » p. 10 du cal. 186 : cohérent avec l'avertissement servi « ratio DC/AC de 7,87 » (jeu de test), mais
  un client lirait un chiffre à 3 décimales.
- Sur `j1f_a` / `j1f_b` la carte ne montre pas l'ombrière à l'endroit du pan retiré (sur 191 les surfaces sont dessinées) :
  cadrage ou absence de rendu, non établi.
- ACAL1511 : les champs `type="number"` de `ModeTerrain.jsx` refusent « 2,384 » saisi par Playwright (le Given l'écrit à
  la française) ; dépend de la langue du navigateur, non établi comme défaut.
