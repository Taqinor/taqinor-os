# Vérification indépendante — preuves P7 (documents PDF / DXF du calepinage), relecture l

Date : 2026-12-05. Branche lue : `dev-lot13` (tête 44a2974f2). Pile rejouée par le relecteur : 2a28c75b2.
Trace vérifiée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P7.md`.
Pièces ouvertes : `C:/dev/taqinor-pile-revue/tmp/preuves/P7/c/*.png` (202_p1, 202_NO, 202_E, 201_NO_SO, 206_p0, 206_P3,
206_P12, 204_sld, ui204_doc, ui204_schema_apercu, ui204_expert_docs, ui204_tab_sld, ui204_elec, ui_nochain_doc),
`c/ui204_schema.json`, et les PDF / DXF de `f/` relus par mes propres scripts (PyMuPDF, ezdxf) dans le scratchpad
(`m1.py` à `m6.py`). Aucun fichier produit modifié. Aucun montant ni nom de client dans ce rapport.

Correctifs postérieurs à la pile : `git diff --stat 2a28c75b2..HEAD` sur `apps/calepinage/services/`,
`core/electrique/` et `frontend/src/features/calepinage/documents/` ne touche NI `planche.py`, NI `planche_pan.py`,
NI `export_dxf.py`, NI `sld_export.py`, NI `cartesGuide.js` / `PanneauDocuments.jsx` / `ColonneDocuments.jsx`
(seuls batterie, coffrets, consommation, electrique, note_calcul, pose_pour_moteur, annexe_hypotheses,
simulation_auto changent). Aucun des défauts ci-dessous n'est corrigé à la tête.

## A. Tâches dites PROUVÉES

### ACAL1712 (PLAN_AUDIT_CALEPINAGE.md l. 1610) — COCHABLE AVEC RÉSERVE

| clause | preuve | verdict |
|---|---|---|
| plan de 1948 (9 modules, 2 pans 22°) imprime S ≈ 2,27 m et E ≈ 0,11 m | 1948 absent de la pile ; équivalent 202 (2 pans 22° « Zone 1 / Zone 2 », 9 modules au contact N et O). Mesure refaite (`m3.py`) : contour [28,3 ; 185,2 ; 583,9 ; 370,4] pt, champ [28,3 ; 185,2 ; 578,7 ; 287,5], écarts N 0,0 / S 82,9 / O 0,0 / E 5,2 pt ; barre d'échelle 46,3 pt par mètre ⇒ 1,79 m et 0,11 m ; imprimé (`m1.py`) : N 0,00 / S 1,79 / E 0,11 / O 0,00 | vu sur équivalent (réserve : objet nommé absent) |
| plus N/S/E/O = 0,00 m partout | 202 : deux cotes non nulles, justes au mesuré | vu |
| cas 1946 (78 modules, « −0,00 ») | équivalent 201 (90 modules) : imprimé N 0,11 / S 0,00 / E 3,72 / O 0,00 ; mesuré 2,2 / 0,0 / 73,9 / 0,0 pt à 19,84 pt/m ⇒ 0,11 / 0 / 3,72 / 0 : juste | vu sur équivalent |
| jamais « −0,00 » | regex `[−-]\s?0,00` sur les 14 PDF lisibles de `f/` : aucune occurrence | vu |
| les quatre étiquettes ne s'empilent plus au même point | lettres N (17;156), S (17;372), E (557;195), O (48;195) : quatre points distincts. MAIS les VALEURS N et O (« 0,00 m » tourné [2,2–14,6]×[170,8–199,6] et « 0,00 m » horizontal [13,9–42,8]×[190,2–202,6]) se recoupent au coin NO (capture `202_NO.png`) | vu avec réserve (le recoupement des valeurs est l'objet d'ACAL1935) |
| chaque étiquette sur son bord, dans la feuille | x min 2,2 pt (> 0) ; N/S au bout de leur rive, E/O à la hauteur de la rive | vu |
| persistance : rouvrir ⇒ identique | deux téléchargements à des moments différents (`202_plan-pose.pdf`, `202L_plan-pose.pdf`), page 2 : mêmes quatre cotes | vu |
| capture de la feuille | `202_p1.png` | vu |

Réserve à écrire en cochant : preuve sur 202/201 (copies de 84/196) et non sur 1948/1946 ; les valeurs N et O nulles
se touchent au coin NO (suivi par ACAL1935, qui reste ouverte).

### ACAL1507 (l. 1573) — COCHABLE AVEC RÉSERVE

| clause | preuve | verdict |
|---|---|---|
| `GET schema-unifilaire.pdf/` rend un PDF | `204_schema-unifilaire.pdf` s'ouvre, 1 page | vu |
| A3 paysage | 1190,55 × 841,89 pt (`m1.py`) | vu |
| porte l'onduleur, les coffrets, les protections, le compteur, la terre | texte extrait : « Coffret côté panneaux », « Sectionneur DC », « Onduleur », « Coffret côté réseau », « Disjoncteur AC », « Parafoudre AC Type 2 », « Compteur de production », « TGBT », « Compteur ONEE », « Terre : coffrets, onduleur et structure » + trait pointillé (`204_sld.png`) | vu |
| chaînes colorées comme la carte | PDF : Chaîne 1 bleu, Chaîne 2 orange ; carte de l'étape Électrique (`ui204_elec.png`) : Chaîne 1 bleu, Chaîne 2 orange | vu |
| reprend les blocs du schéma SERVI | non comparé au JSON `schema-unifilaire/` dans la trace ; le code le garantit : `services/sld_export.py::_html_du_schema_pdf` dessine `rendre_schema_electrique_svg(document)` avec `document = sld.document_electrique_du_calepinage(...)`. NB : l'onglet Schéma unifilaire du mode Expert (`ui204_tab_sld.png`) montre un AUTRE dessin (« Coffret DC », « Barrette de terre unique ») ; le dessin de l'étape Électrique (« Schéma électrique — Voir ») n'a pas été ouvert | réserve (lecture de code, pas de mesure) |
| légende et cartouche | ligne de légende en pied (Chaîne 1 · entrée 1, Chaîne 2 · entrée 2, Côté réseau, Liaison à la terre) ; en-tête « Schéma unifilaire / Client / Référence / Date » | vu |
| aucun montant | regex `MAD|DH|€|prix|TTC|HT` sur le texte : aucune | vu |
| et non le plan de câblage | titre « Schéma unifilaire », blocs d'appareils, pas de modules teintés | vu |
| Given 1969 (2 chaînes, 20 kW) | équivalent 204 (2 chaînes, 5 kW) | réserve |

Réserve à écrire : objet équivalent ; blocs « du schéma servi » établis par le code, pas par comparaison au JSON servi.

## B. DÉFAUTS

### ACAL1935 — CONFIRMÉ (non corrigé à la tête)
Mesure (`m1.py`, 202 page 2) : « 0,00 m » N tourné [2,2 ; 170,8 ; 14,6 ; 199,6] et « 0,00 m » O horizontal
[13,9 ; 190,2 ; 42,8 ; 202,6] se recoupent (0,7 × 9,4 pt) ; même chose sur 201 au coin SO (S [2,2 ; 382,4 ; 14,6 ; 411,3]
contre O [13,9 ; 401,9 ; 42,8 ; 414,2]). « 0,11 m » E [566,9–595,7] est traversé par la rive est x = 583,9 (`202_E.png`).
En plus, non relevé par la trace : le « 0,00 m » O, centré sur une cote de longueur nulle à x = 28,3, chevauche la rive
ouest ET le premier module (`202_NO.png`).
Portée : les trois clauses du « fini quand » (valeur ≠ lettres N/O, E ≠ valeur est, x ≥ 0) sont TENUES (lettres
disjointes, E à 5,1 pt) ; c'est le titre (« ni chevaucher ni couper les cotes ») et le test rouge annoncé (« les boîtes
de texte des cotes et des lettres ne se recoupent pas ») qui sont faux. Ne pas cocher.
Cause : `planche_pan.py::_cotes_dessinees` n'écarte la valeur/lettre que des numéros de module
(`_cote_hors_des_numeros`, `_cote_verticale_hors_des_numeros`), jamais des valeurs des AUTRES cotes ;
`planche.py::_cote_horizontale` centre le texte sur le milieu du segment quelle que soit sa longueur.
Correctif attendu : dans `_cotes_dessinees`, ajouter les boîtes des valeurs déjà posées aux obstacles avant de poser la
suivante ; une cote E/O plus courte que son texte pose sa valeur hors du contour, ancrée au bout extérieur de la rive.

### ACAL1718 — CONFIRMÉ (non corrigé à la tête)
Mesure (`m5.py`, 206 page 1) : P3 [490,4 ; 650,3 ; 501,1 ; 662,7] recoupe « 10,00 m » [473,4 ; 651,6 ; 507,4 ; 664,0]
(`206_P3.png` : illisible) ; P12 [39,7–55,6] et P13 [39,6–55,4] sont traversés par le trait de cote vertical x = 45,4
(épaisseur 0,71) (`206_P12.png`). Les 13 repères sont à 9,07 pt et le trait du CONTOUR ne les traverse pas : les clauses
littérales du « fini quand » sont tenues, le mot « Lisibles » du titre ne l'est pas. Ne pas cocher.
Cause : `planche.py::_reperes_de_poteaux` pose le texte à 2,5 mm du disque vers l'extérieur (baseline ≈ +4,7 mm sous la
rive sud, texte de ≈ −2,5 à −8,3 mm à l'ouest), exactement dans la bande où `planche.py::_corps_feuille_surface` trace les
cotes d'ensemble (`_cote_horizontale` : trait +6 mm, texte +5,2 mm ; `_cote_verticale` : trait −6 mm, texte −7,2 mm).
Correctif attendu : quand la surface a des poteaux, éloigner les cotes d'ensemble au-delà de la bande des repères
(décalage ≥ disque + 1,5 mm + largeur du repère + 1 mm) ; ou tester la boîte du repère contre trait et texte de cote et le glisser le long du bord.

### ACAL1723 — CONFIRMÉ comme contraire à la tâche (partiel), non corrigé
Vu : `ui204_schema.json` journalise « click Aperçu » → `GET .../204/schema-unifilaire.pdf/`, « click Télécharger » → même
GET, fichier `...schema-unifilaire.pdf` ; `ui204_doc.png` : cinq cartes en Guidé, aucune « Plan de câblage » ;
`ui204_expert_docs.png` : la pièce n'existe que dans le panneau Expert.
Contraire à la tâche telle qu'écrite : OUI. Le Then dit « une pièce « Plan de câblage » reste disponible À CÔTÉ » de la
carte, à l'étape Documents ; le constat précise « carte « Plan de pose » ou lien du plan de câblage ». Le commentaire de
`cartesGuide.js::CARTES` annonce « plus le plan de câblage (modules teintés) », mais `PanneauDocuments.jsx`
(`onTelecharger` / `onApercu`, `livre === 'schema_unifilaire'` → `schemaPdf`) ne livre que le schéma : le code ne fait
pas ce que son commentaire dit.
Vignette générique : la colonne d'aperçu affiche « Modèle de page de ce document » pour TOUTES les cartes (vue aussi
pour Plan de pose) ; la tâche demande que le BOUTON « Aperçu » donne le schéma : le code ouvre un onglet
(`schemaPdf(c, true)` → `window.open`), mais personne n'a vu l'onglet afficher le PDF : clause « Aperçu » NON PROUVÉE
(pas un défaut constaté). Clause « (appareils, câbles, sections) » NON PROUVÉE : le PDF 204 ne contient aucune
section « mm² » (les câbles ne sont pas calculés : contrôle « Chutes de tension des câbles » à régler) ; à rejouer sur
un calepinage dont les câbles sont calculés.
Cause : `frontend/src/features/calepinage/documents/cartesGuide.js::CARTES` (aucune entrée `plan_cablage` séparée) et
`PanneauDocuments.jsx` (branche `livre === 'schema_unifilaire'`).
Correctif attendu : dans la carte « Schéma électrique » de `ColonneDocuments.jsx`, un lien secondaire « Plan de câblage
(PDF) » qui appelle `telecharger('plan_cablage')` ; mettre à jour `PanneauDocuments.test.jsx` (lien présent, endpoint du plan de câblage).

## C. NON-JOUÉES

- ACAL1717 (l. 1765) — clause « consigne de la société » : IMPOSSIBLE SANS ÉCRITURE. La consigne vient de
  `electrique_societe.consigne_dc_plan_cablage` (`plan_cablage.py::_consigne_dc_de_societe`, lu par
  `planche.py::_lignes_de_tensions`) : réglage société uniquement. Deux autres clauses du Then sont jouables sans
  écriture société et n'ont pas été citées par la trace : (a) « la ligne des onduleurs » : DÉJÀ VUE dans
  `202L_plan-pose.pdf` (« Onduleur hybride … Monophasé | ×1 2 MPPT », « Emplacement des onduleurs non relevé | — à définir
  sur site. » repliés ; x1 max 1110,9 < 1190,6) ; (b) « la source des pieds » : NON JOUÉE — geste : sur un calepinage
  de ses leads, toit terrasse à châssis, `POST layout/` avec `zones[].porteeEntrePieds = {valeurM: 2.4, source: "<texte
  de 120 caractères>"}` (`planche.py::_ligne_des_pieds`), puis `GET plan-pose.pdf/` et mesurer x1 de « Pieds de châssis ».
- ACAL1713 (l. 1611) — clauses 1 (bandeau neutre sur trois lignes) et 2 (nomenclature sans norme) : IMPOSSIBLE SANS
  ÉCRITURE dans la société du compte : le gabarit neutre dépend de `sld.py::_norme_du_calepinage` →
  `norme_applicable(parametres_societe(...))`. Seule issue sans écriture : un compte d'une AUTRE société de la pile sans
  norme choisie (non vérifié qu'il en existe un), puis lead + calepinage chez elle, onglet et PDF.
- ACAL1721 (l. 1769) — clause « sans chaîne » : POSSIBLE SANS ÉCRITURE SOCIÉTÉ. `documents/__init__.py` (code
  `plan_cablage`) rend la pièce indisponible quand `electrique.chainage` est vide ou pour un pompage ; `export_dxf.py::
  _modules_numerotes` met alors `CHAINE` vide. Geste : sur un calepinage de ses leads, retirer la désignation onduleur
  (onglet Équipements électriques, Expert) ou poser un calepinage de pompage, enregistrer ; étape Documents : la carte
  DXF doit dire « … numéroté, avec son pan. » ; `GET export.dxf/` : `CHAINE` = '' sur chaque `MODULE_POSE`. Le
  `nochain_export.dxf` du relecteur porte encore CHAINE = 1 sur ses 8 blocs (`m6.py`) : essai non concluant.
  Clause 1 vérifiée par moi (`m6.py`) : 202/204/201 : un `MODULE_POSE` par module, N distincts 9/9, 20/20, 90/90, CHAINE
  1 ; 1–2 ; 1–10, calque MODULES 9/20/90 polylignes. Réserve : PAN vaut « Zone 1 » partout, aucun module d'un 2e pan vu.
  Nom du bloc : le Then exige littéralement « chaque module est un bloc `MODULE` » ; le titre « fini quand » ne nomme pas
  le bloc. Le code choisit `BLOC_MODULE_POSE = 'MODULE_POSE'` (`export_dxf.py`) parce que `MODULE` est déjà le bloc du
  plan de câblage aux attributs CHAINE/MPPT/ONDULEUR/N. C'est un écart à la lettre du Then : soit renommer, soit écrire
  la décision dans la tâche avant de cocher ; ne pas le laisser implicite.

## Optionnel (hors verdicts)
- 204, étape Documents : « Le devis portera : … onduleur … 15kW Triphasé » alors que l'en-tête, l'étape Électrique et le
  schéma disent 5 kW Monophasé (`ui204_doc.png`, `ui204_elec.png`). Non investigué ; à vérifier (chiffre visible).
- Schéma unifilaire PDF : environ un tiers haut de page vide (`204_sld.png`), confirmé à l'image.
- 403 console sur l'écran Documents : non attribués, non vérifiés ici.
