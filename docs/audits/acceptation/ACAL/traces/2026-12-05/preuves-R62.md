# Preuves R62 - Rapport d'étude PDF (1/2) : ACAL376, ACAL694, ACAL832, ACAL751, ACAL1626, ACAL1635, ACAL1744, ACAL1928

Pile de revue (front 5251, API 8041), compte `anon_admin`, code servi `main` = `702c2e3f5` (lot 21 compris, correctifs du lot 22 absents).
Pièces sous `C:/dev/taqinor-pile-revue/tmp/preuves/R62/` (chemins relatifs ci-dessous). Aucun montant, aucun nom de client, aucune adresse. Non committé.

Contraintes de la nuit appliquées : AUCUNE simulation lancée ; toute requête non-GET vers une adresse contenant `simul`, `generer` ou `devis` est bloquée par le script (`lib.mjs::garde` et `lib.mjs::api`). Aucune écriture des réglages société ni du catalogue. Rapports lus par `GET calepinage/calepinages/<id>/rapport-etude.pdf/` (lecture : n'écrit aucune version, `views/documents.py::rapport_etude_pdf`, ACAL222). Chaque PDF : texte extrait (PyMuPDF, `outils/rend.py`) ET chaque page rendue en PNG et regardée.

Les calepinages cités par le plan (1742, 1898, 1983, 1976, 2025, 2039) n'existent pas sur cette pile (inventaire `inv_liste.json` : 547 calepinages, ids 1 à 579) : des équivalents DÉJÀ simulés sont choisis par l'API (`inv_resultats.json`), lus sans écriture.

## Calepinage de référence : 575 (déjà simulé, lu sans écriture)

`GET calepinages/575/resultat/` (`res/575.json`) : `simule` true, `simulation_perimee` false, `motif` vide, calculé le 2026-12-06T05:10Z, version `sim-3`, base `pvgis`, `cascade.limites_connues` 4 entrées, 14 étapes de cascade omises, `consommation` servie (0 charge, origine `layout`), `production.projection` 1 ligne avec `duree_de_vie.motif_omission`. Rapport : `GET calepinages/575/rapport-etude.pdf/` -> 200 `application/pdf`, 23 pages, 120 s (`pdf/rapport_575.pdf`, texte `pdf/r575.txt`, pages `pdf/r575_pNN.png`). Aucun mot hors du cadre de page sur les 23 pages (contrôle `outils/rend.py` : aucun mot au-delà de la largeur / hauteur de page).

## ACAL1635 : PROUVEE (sur 575, équivalent de 1898 absent ; le diagramme et le schéma sont aux pages 11-12 de ce rapport)
- « aucune étiquette n'est coupée » : page 11 (`pdf/r575_p11.png`, regardée) : bornes du diagramme « 38 239 kWh » (irradiance incidente) et « 16 402 kWh » (énergie livrée) entières, chaque barre porte son % ou « omis », étiquettes verticales lisibles en entier. Page 12 (`pdf/r575_p12.png`) : « Soleil reçu — 38 239 kWh », « Poussière — 1 094 kWh », « Chaleur — 2 034 kWh », « Câbles et onduleur — 15 676 kWh », « Autres pertes — 3 034 kWh », « Électricité produite — 16 402 kWh » : entières, au kWh (plus de 3 décimales).
- « aucun texte ne sort de la page » : pages 11 et 12 regardées, rien de rogné ; contrôle par les boîtes de mots de PyMuPDF sur les 23 pages : 0 mot hors page.
- « Ombres proches — non calculé porte le motif de l'ombrage proche » : page 12 : « Ombres proches — non calculé — Le document ne porte aucune matrice d'ombrage 12×24 : l'ombrage proche n'est pas calculé. […] Champ manquant : « matrice d'ombrage 12 mois × 24 heures » » = `motif_omission` de l'étape `ombrage_proche` servie (et non celui de l'horizon, « L'horizon vient du modèle de terrain de PVGIS… »).
- Rapprochement PDF / API (`res/575.json`) : 38 239 = `cascade.etapes[horizon].kwh_avant` 38 239,024 ; 16 402 = `production` 16 401,703 ; Poussière 1 094 = salissure `perte_kwh` 1 093,659 ; Chaleur 2 034 = thermique 2 034,379 ; Câbles et onduleur 15 676 = ohmique_dc 486,181 + mppt 0 + onduleur 1 117,407 + écrêtage 13 903,017 + ohmique_ac 169,055 = 15 675,66 ; Autres pertes 3 034 = iam 1 783,718 + qualité −249,954 + lid 503,658 + mismatch 661,471 + indisponibilité 334,729 = 3 033,62 ; page 11 « Écrêtage 45,127 % » = 13 903,017 / 30 808,504. Tous traçables.

## ACAL1928 : DEFAUT (clause écran) + NON-JOUEE (clause rapport p. 3 et 12)
- Clause rapport « p. 3 et 12 disent « Pertes non renseignées (poussière, première exposition, câbles côté continu…) » » : NON-JOUEE. Aucun des 188 résultats simulés de la pile ne porte le motif `MOTIF_SOCLE_MANQUANT` (« Pertes non renseignées (…) », `chaine_pertes.py` l. 1204) : recherche dans `res/*.json` = 0. Le produire exigerait de vider des réglages de pertes de la société puis de simuler : deux gestes interdits cette nuit. Contrôle complémentaire : sur les 6 rapports rendus (575, 575 en, 325, 488, 532, 208), aucun code de poste (`salissure`, `lid`, `ohmique_dc`…) aux pages 3 et 12 (recherche `[a-z]+_[a-z]+` dans `pdf/r*.txt` : seul `hors_reseau` sort, voir « Autres observations »).
- Clause écran « l'onglet Production nomme « Rapport panneaux / onduleur trop bas » au lieu de `electrique_societe.seuil_bas_dc_ac` » : **DEFAUT (S3)**.
  - Geste : ouvrir `/calepinage/575?onglet=production&mode=expert` et attendre 35 s. Déplier « Réglages utilisés » (sous le graphique mensuel). Refaire la même chose avec `?onglet=pertes`. Script `ui4.mjs` : toute requête non-GET est bloquée, et la liste des requêtes bloquées est vide.
  - Vu : `ui4_575_production_reglages.png` et `ui4_575_pertes_reglages.png` (regardées). La colonne « Réglage » imprime les clés brutes `electrique_societe.seuil_bas_dc_ac`, `electrique_societe.tolerance_polystring_bloquante_pct`, `electrique_societe.tolerance_polystring_acceptable_pct`, `salissure_mensuelle_pct`, `ohmique_dc_conception_pct`, `ohmique_ac_conception_pct`, `indisponibilite_forfait_pct`, `regle_qualite_module`, `b0_iam`, `fenetre_annees`, `lid_par_techno`, `thermique_par_pose`… La colonne « Valeur » imprime du JSON brut (`{"dos_isole":{"source":"texte","uc_w_m2k":15,…}}`, `[2005,2023]`, `quart_pvsyst`). La colonne « Source » imprime `texte` / `societe`. Le même tableau s'affiche dans l'onglet Pertes. Mesure DOM : `ui4_575.json` (texte de la table).
  - Attendu : des libellés en mots (« Rapport panneaux / onduleur trop bas », etc.). Le résolveur existe et sert déjà ailleurs : `frontend/src/features/calepinage/production/LigneValeursPubliees.helpers.js::nomDuReglage`, dont le commentaire dit « Une clé sans libellé ne s'imprime JAMAIS brute ».
  - Cause (code servi `702c2e3f5`) : `frontend/src/features/calepinage/production/BandeauProvenanceProduction.jsx::ReglagesUtilises` imprime `<td>{cle}</td>` sans passer par `nomDuReglage`, et `::texteReglage` fait `JSON.stringify(valeur)` pour toute valeur objet.
  - Même écran, onglet Production (`ui3_575_production_sigma.png`, regardée) : la table « Incertitude (σ) » imprime aussi des codes en colonne « Composante » (`variabilite_interannuelle`, `modele_simulation`, `biais_long_terme`, `incertitude_fiche`) et en colonne « Source » (`pvgis`, `texte`). La colonne σ est si étroite que « 1,0 % » se coupe sur deux lignes. Le bloc « Contexte géographique » affiche « source : lead_gps » (`ui2_575.json`, nœud visible).
- Ce qui est bon sur cet écran (`ui_575_production.png`, `ui2_575.json`) : la liste « Ce qui manque encore » de l'onglet Production est écrite en mots. Le texte de l'onglet Pertes ne porte ni `salissure | lid` ni aucun code de poste.

## ACAL376 : DEFAUT partiel (S3) — la ligne « Base d'irradiance » est juste, mais PVGIS reste nommé pour l'irradiance d'un fichier
- Cas : calepinage 325, le seul résultat simulé sur fichier de la pile. API `res/325.json` : `meteo.service` = `fichier`, `meteo.fournisseur` = `Demo-P27`, `meteo.fichier.nom` = `meteo_demo.csv`, `production.base.source` = `fichier`, `meteo.fenetre_annees` = `2023-2023`, `appels_pvgis` 0. Rapport `pdf/rapport_325.pdf` (23 pages, 181 s). Texte `pdf/r325.txt`.
- « `production.base.source` vaut `fichier` » : PROUVEE (API ci-dessus).
- « la ligne Base d'irradiance imprime fichier météo déposé + fournisseur + nom du fichier » : PROUVEE. Page 4 : « Base d'irradiance — fichier météo déposé — Demo-P27 (meteo_demo.csv) », puis « Fenêtre d'années 2023-2023 » (= API).
- « le mot PVGIS n'apparaît pas pour l'irradiance » : **DEFAUT**. Sur ce rendu sur fichier, le rapport attribue encore l'irradiance à PVGIS à deux endroits :
  - Page 4, même section « Site et source météo », ligne « Modèle d'incidence (IAM) » : « non appliquée — les composantes directe/diffuse de l'irradiance ne sont pas disponibles pour cette réponse PVGIS : aucune part diffuse n'est supposée ». La même phrase revient pages 7 et 21.
  - Page 18 (avertissements) : « La météo est au pas de 60 min (PVGIS sert une ligne par heure) ». Or `appels_pvgis` vaut 0 : aucune ligne n'a été servie par PVGIS.
  - Attendu : sur un fichier, ni « réponse PVGIS » ni « PVGIS sert » pour l'irradiance.
  - Cause (code servi) : les deux phrases sont servies telles quelles par le résultat, quel que soit le service météo. `backend/django_core/apps/calepinage/services/pvgis_serie.py::MOTIF_COMPOSANTES_ABSENTES` est une constante écrite pour PVGIS. `backend/django_core/apps/calepinage/services/chaine_resolution.py::note_de_resolution` écrit « (PVGIS sert une ligne par heure) » en dur.
  - Les mentions « Écart avec PVGIS — Écart non mesuré : la série météo a été déposée, PVGIS n'a pas calculé la même installation » (pages 3 et 19) sont légitimes : elles disent pourquoi la comparaison est absente.
- « un résultat PVGIS produit une section octet-identique » : sur 575 (base `pvgis`), page 4 « Base d'irradiance » ne dit pas « fichier ». L'identité octet à octet avec l'avant-correctif n'est pas mesurable sans l'ancien code : NON-JOUEE.

## ACAL832 : PROUVEE (avec et sans consommation)
- Avec une charge : calepinage 488. Rapport `pdf/rapport_488.pdf` (24 pages), section page 14, également listée au sommaire page 2 (« Consommation et hypothèses … 14 »). Rapprochement avec l'API `res/488.json` `consommation` :
  - « Origine de la courbe : saisie du calepinage » = `courbe_origine` `layout` traduit.
  - Consommation annuelle 8 753,157 = `total_kwh` 8753.157 ; part base 6 123,717 = `total_base_kwh` 6123.717 ; part charges 2 629,44 = `total_charges_kwh` 2629.44.
  - Ligne de charge : « Véhicule électrique | 2 629,44 | Kilométrage et consommation saisis, répartis uniformément sur la fenêtre de recharge saisie (2 h/jour). | saisie | [3 hypothèses] » = `charges[0]` `libelle` / `kwh_an` / `methode` / `source` / `hypotheses` (3 textes identiques).
  - Profil mensuel : Janvier 733,21, Février 716,68, Mars 733,12, Avril 726,03, Mai 733,21, Juin 726,03, Juillet 733,12, Août 733,18, Septembre 726,0, Octobre 733,35, Novembre 726,0, Décembre 733,21 = `profil_mensuel[].kwh`, les 12 valeurs sont égales.
  - Aucun montant dans la section.
  - Le cas à DEUX charges du plan n'existe pas sur la pile : au plus 1 charge (52, 105, 398, 488).
- Sans consommation : calepinage 532 (`consommation` = null, `simule` true, non périmé). Rapport `pdf/rapport_532.pdf` (23 pages). Pas de section « Consommation et hypothèses » : le sommaire page 2 saute de « Production » à « Autoconsommation et batterie ». La table « Non calculé » de l'annexe ne liste pas la consommation : sa seule mention de consommation est la « consommation de nuit » des auxiliaires, une étape de cascade. La consommation ne reste qu'aux endroits servis par d'autres blocs : les avertissements du moteur page 18 et la ligne « Consommation — non calculé » du schéma page 12, qui relève d'ACAL1635.
- Défaut de forme (S4), page 14 de 488 : les hypothèses sont jointes par « ; » après leur point final, ce qui imprime « …n'est inventée.; Aucun rendement… » et « …sans perte ajoutée.; Aucune puissance… ».

## ACAL1744 : PROUVEE (mois en lettres et origine traduite) ; « profil de la facture » NON-JOUEE
- Hors réseau : calepinage 208, rapport `pdf/rapport_208.pdf` page 15 (24 pages). Le tableau mensuel imprime « Janvier … Novembre », puis « Décembre (mois le plus défavorable) ». API `res/208.json` : `hors_reseau.mois_le_plus_defavorable` = 12, `par_mois[11].libelle` = « décembre ». Défaillance 0,0 et heures 0,0 par mois = `par_mois[].defaillance_kwh` / `heures_defaillantes` 0. SOC minimal 2,87 = `soc_minimal_pct` 2.87. Le plan écrit « mois le plus défavorable : décembre » ; le rapport dit « Décembre (mois le plus défavorable) », même information.
- Consommation : « Origine de la courbe : saisie du calepinage » sur 488 (page 14), sur 208 (texte l. 891) et sur 575 (page 14). Les mois de la section Consommation sont en lettres (488 et 575). Aucun « layout » dans les 5 rapports en français (mot entier recherché dans `pdf/r*.txt` : 0). Le rapport anglais de 575 (page 13) dit « Curve origin — layout entry » : c'est la traduction anglaise de « saisie du calepinage » (`rapport/consommation.py::_origine`, `libelle(code, langue)`), acceptable en anglais.
- « profil de la facture » : NON-JOUEE. Les 188 résultats ont tous `courbe_origine` = `layout`.

## ACAL751 : PROUVEE (fr et en) ; « sans limites_connues » NON-JOUEE en direct
- Français, 575, page 22 : titre « Limites connues de la simulation » et les 4 `texte_fr` servis (`res/575.json` `cascade.limites_connues`).
- Anglais, 575, `GET …/rapport-etude.pdf/?langue=en` → `pdf/rapport_575_en.pdf` (22 pages, 137 s), page 21 : titre « Known limitations of the simulation » et 4 lignes identiques aux `texte_en` servis. Ce sont : « The simulation runs hourly: … refused on export. » / « Every mounting is fixed: no solar tracker is modelled. » / « The module follows its datasheet coefficients, not a cell-by-cell current-voltage curve. » / « Wind and snow on the structure: entered by the company, no value is taken from a standard. ». Les autres titres de l'annexe restent en français, ce que le plan met hors périmètre.
- Sans `limites_connues` : NON-JOUEE en direct. Les 188 résultats simulés portent tous les 4 limites. Couvert par le test servi `backend/django_core/apps/calepinage/tests/test_calx330_annexe_hypotheses.py::LimitesConnuesTest::test_sans_limites_le_titre_et_la_mention` (l. 298, assert « aucune limite déclarée par cette version »), lu dans `702c2e3f5`, non exécuté ici (D-ACAL-183).
- Document interne : le titre ne figure que dans le rapport d'étude. Le `/proposal` n'a pas été ouvert (hors de ce tour).

## ACAL1626 : PROUVEE (5 rapports) ; « un résultat complet dit aucune » NON-JOUEE
- Pour chaque rapport, chaque étape omise par l'API (`cascade.etapes[]` dont `motif_omission` est non vide) a été cherchée dans la table « Non calculé » de l'annexe, par son `motif_lisible` (texte normalisé).
  - Résultat : 575 = 14/14, 325 = 15/15, 488 = 12/12, 532 = 14/14, 208 = 14/14. Aucune étape manquante.
  - Chaque motif apparaît une fois, sauf « L'ombre sur chaque panneau n'est pas encore calculée… », qui apparaît deux fois parce que deux étapes (`acces_module` et `mismatch_ombrage`) servent le même motif. Chaque étape a donc bien sa ligne.
  - Sur 575, pages 22-23 (regardées) : 14 lignes lisibles (Masque lointain, Ombrage proche, …, Auxiliaires) avec leur motif en mots.
- « un résultat complet dit « aucune » » : NON-JOUEE. Le minimum d'étapes omises sur les 188 résultats est 12 (263, 3, 368).

## ACAL694 : omission PROUVEE ; tableau pluriannuel NON-JOUEE
- Omission : 575, page 13. Le titre « Production année par année » est suivi du `production.duree_de_vie.motif_omission` servi (« Projection pluriannuelle non publiée. La fiche du module ne porte pas sa dégradation : le tableau pluriannuel est OMIS et seule l'année 1 est publiée. Non renseigné(s) : … »). Aucune table, aucun verdict « garantie tenue ».
- Tableau (année, p50, facteur, garantie à 10 / 25 ans, note « l'année est un rang ») : NON-JOUEE. Aucun des 188 résultats n'a `production.projection` de plus d'une ligne. Il faudrait une fiche module avec dégradation, ce qui est une écriture au catalogue, puis une simulation : les deux sont interdits.

## Autres observations (hors tâches de la mission, vues sur les pages rendues)

- **S2 proposé — 325 : une année partielle est publiée comme une année.** Le fichier météo de 325 ne couvre que janvier à juillet. Le rapport (`pdf/rapport_325.pdf`) l'imprime comme une année entière :
  - « Production annuelle P50 10 041,7 kWh » en synthèse, alors que c'est la somme des 7 mois. Page 12 : août à décembre valent « — ». L'API sert `production.mensuel` d'août à décembre = null, et la somme des 7 mois servis est égale à la valeur du PDF.
  - Le productible spécifique (884) et la consommation annuelle (3 570 kWh = 7 × 510, page 13 : janvier à juillet seulement) sont calculés sur la même base de 7 mois.
  - Aucune page ne dit que l'année est incomplète. Un client lit un productible faux d'environ 40 %.
  - Sur ce même calcul fait sur fichier, l'API sert `par_pan[].source` = 'pvgis', et les pages 4, 7 et 21 attribuent l'IAM à PVGIS. Cela rejoint ACAL376.
  - Captures : `pdf/r325_planche1-4.png`.
- **S3 — « Conforme : oui » contredit le verdict.** Le tableau Onduleurs de la page Système et de la page Électrique imprime « Conforme oui ». Pourtant, la synthèse (page 3) et le tableau Verdicts de la même page listent « Ratio DC/AC face à la borne … : non conforme » et « Courant par entrée MPPT : non conforme ».
  - Vu sur 575 (ratio 3,861, page 6), 208 (ratio 4,004, pages 6 et 18) et 532 (ratio 1,42, pages 6 et 16).
  - Captures : `pdf/r208_planche1.png`, `pdf/r208_planche3.png`, `pdf/r532_planche1.png`, `pdf/r532_planche3.png`.
- **S3 — code brut « hors_reseau » imprimé.** 208, page 16 : « … c'est le bloc « hors_reseau » qui décrit ce mode ». La synthèse (page 3) et « Où va l'énergie » (page 12) disent bien « hors réseau » ; seule la page 16 imprime le code brut (une occurrence dans `pdf/r208.txt`). L'API sert la forme lisible « hors réseau » ; la chaîne brute vient de `backend/.../services/etapes/autoconsommation.py::MOTIF_HORS_RESEAU`. Captures : `pdf/r208_planche1.png`, `pdf/r208_planche2.png`, `pdf/r208_planche3.png`.
- **S3 — référence PV*SOL tronquée.** « PV*SOL — Inverters : une donnée = une donnée · η_nominal · η_relatif » apparaît en source du rendement onduleur (chaîne de pertes et hypothèses). La formule est vide de sens. Vu dans les 6 rapports (une occurrence de « une donnée = une donnée » dans chaque `pdf/r*.txt` ; 208 : pages 10 et 22 ; 575 en anglais : page 20).
- **S4 — mois en chiffres 1..12** dans le tableau mensuel « Autoconsommation » de 575 et 488 (page 15), alors que les autres sections écrivent les mois en lettres. Même chose pour l'« Écart mensuel contre PVcalc » (page 21, tous les rapports).
- **S4 — « Adresse du site » est barré en page de garde** quand l'adresse est « non renseigné » (325, 488, 532, 208). Le libellé est biffé alors que la page 4 dit « Adresse — ». C'est lisible mais étrange pour un client. Captures : `pdf/r208_planche1.png`, `pdf/r532_planche1.png`.
- **S4 — le rapport anglais reste à moitié en français.** Dans `pdf/rapport_575_en.pdf`, pages 19 à 22 : les en-têtes « Hypothèses employées / Grandeur / Valeur / Non calculé / Motif / Coefficients de la norme électrique », toutes les sources et tous les motifs, et « This study: Écart non mesuré : le délai de la simulation… ». ACAL751 met ces titres hors de son périmètre ; je le note pour qu'il ne se perde pas. Capture : `pdf/r575_en_planche4.png`.
- **S4 — diagramme de 575 :** l'écrêtage (13 903 kWh) est regroupé sous « Câbles et onduleur » dans « Où va l'énergie ». Le lecteur ne voit pas que la première perte est l'écrêtage.
- Mise en page : aucun débordement ni texte coupé sur les pages des 6 rapports (planches regardées une à une). Les cellules longues de la chaîne de pertes passent proprement d'une page à l'autre.
- Console de l'interface : seulement les 403 maptiler habituels. Aucune requête non-GET n'a été émise : le journal des requêtes bloquées est vide pour tous les scripts.

## Récapitulatif

| Tâche | Verdict | Clauses | Preuve | Rejeu |
|---|---|---|---|---|
| ACAL1635 | PROUVEE | diagramme et schéma en pages 11-12 | `pdf/r575_planche2.png` | GET rapport-etude.pdf de 575 |
| ACAL1928 | DEFAUT S3 + NON-JOUEE | écran : clés brutes et JSON dans « Réglages utilisés » ; rapport p. 3/12 : aucun socle manquant parmi 188 résultats | `ui4_575_production_reglages.png` | onglet Production de 575, déplier « Réglages utilisés » |
| ACAL376 | DEFAUT partiel S3 | « Base d'irradiance » juste ; PVGIS reste nommé pour un fichier (motif sans diffus, note « PVGIS sert une ligne par heure ») | `pdf/r325_planche1.png` | GET rapport de 325 |
| ACAL832 | PROUVEE (+ S4 « .; ») | avec et sans consommation | `pdf/r488_planche3.png` | GET rapport de 488 et 532 |
| ACAL1744 | PROUVEE ; « facture » NON-JOUEE | mois en lettres, origine traduite | `pdf/r488_planche3.png` | GET rapport de 488 |
| ACAL751 | PROUVEE ; « sans limites » NON-JOUEE (test cité) | fr p. 22, en p. 21 | `pdf/r575_en_planche4.png` | GET ?langue=en de 575 |
| ACAL1626 | PROUVEE ; « aucune » NON-JOUEE | 14/15/12/14/14 étapes omises reprises | `pdf/r*_planche2.png` | GET rapport des 5 |
| ACAL694 | omission PROUVEE ; tableau NON-JOUEE | 575 p. 13 | `pdf/r575_planche3.png` | GET rapport de 575 |

Objets créés : aucun. Seuls des GET ont été faits ; le journal des requêtes non-GET bloquées est vide.
