# Inventaire des tâches « code livré, preuve en direct due » (état au 05/12/2026, branche dev-lot22)

Base : 416 lignes `[BLOCKED: code livré … preuve en direct due …]` de `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, plus 10 tâches portant la même mention en `[x]` ou `[ ]` (ACAL366, 367, 373, 375, 376, 1805, 1825, 1828, 1831, 2035) = 426 tâches. Extraction par script (jamais le fichier entier). Les colonnes viennent du plan (titre, « Preuve en direct »), de `surf.json` (surface), des traces `2026-12-05/` (verdicts relus par mot-clé près de l'identifiant) et des rapports `verification-preuves-lot*`.

Légende « type de preuve » : écran / PDF / API / test seulement / appareil réel ou WebKit / production. « (simulé) » = WebKit ou viewport téléphone dans Playwright, rejouable sur la pile. « Mission » : numéro dans `missions-R40-suite.md`, ou la raison du hors-mission.

| id | état plan | écran ou parcours | type de preuve | déjà une trace ? | mission |
|---|---|---|---|---|---|
| ACAL366 | [x] | surface non relevée — Météo : fichier déposé, année type, horizon | écran | non | R63 |
| ACAL367 | [x] | surface non relevée — Météo : fichier déposé, année type, horizon | écran | non | R63 |
| ACAL373 | [x] | surface non relevée — Lectures en liste, fiche module, photo de factur | écran | non | R56 |
| ACAL375 | [x] | surface non relevée — Météo : fichier déposé, année type, horizon | écran | non | R63 |
| ACAL376 | [x] | surface non relevée — Rapport d'étude PDF (1/2) | PDF | non | R62 |
| ACAL384 | BLOCKED | atelier-documents — Maquettes — spec permanente, base visuelle, reto | écran | non | R71 |
| ACAL385 | BLOCKED | atelier-resultats — Maquettes — spec permanente, base visuelle, reto | écran | non | R71 |
| ACAL404 | BLOCKED | atelier-autre — REGL | test seulement | non | hors : sans écran (revue de données) |
| ACAL423 | BLOCKED | surface non relevée — Téléphone — tactile, hors ligne, relevé | écran | oui, R6 DEFAUT | R55 |
| ACAL432 | BLOCKED | atelier-panneaux — PAN | écran | oui, R6 PROUVEE, R20 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL434 | BLOCKED | surface non relevée — TOIT | écran | oui, R2 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL437 | BLOCKED | surface non relevée — RES | écran | oui, R6 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL441 | BLOCKED | surface non relevée — TOIT | écran | oui, R2 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL447 | BLOCKED | atelier-resultats — Résultats Expert — onglets Production, Pertes, É | écran | oui, P41 NON-JOUEE | R44 |
| ACAL466 | BLOCKED | atelier-panneaux — Toit — imagerie, adresse, champ au sol | écran | non | R43 |
| ACAL470 | BLOCKED | atelier-resultats — RES | écran | oui, R4 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL495 | BLOCKED | atelier-panneaux — REGL | écran | oui, R17 NON-JOUEE, R18 NON-JOUEE, R23 NON-JOUEE, R24 PROUVEE, R27 PROUVEE, R33 NON-JOUEE | hors : geste connu (lot 20) |
| ACAL496 | BLOCKED | atelier-resultats — ELEC | écran | oui, R1 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL497 | BLOCKED | atelier-resultats — RES | écran | oui, R1 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL498 | BLOCKED | atelier-toit — REGL | écran | oui, R1 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL499 | BLOCKED | atelier-toit — Gabarits de zone et réglages société | écran | non | R61 |
| ACAL500 | BLOCKED | atelier-resultats — Toit — carte, annuler/rétablir, obstacles, photo | écran | oui, R2 DEFAUT | R41 |
| ACAL501 | BLOCKED | atelier-resultats — REGL | écran | oui, R2 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL506 | BLOCKED | atelier-panneaux — PAN | écran | oui, R1 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL508 | BLOCKED | atelier-toit — Toit — imagerie, adresse, champ au sol | écran | non | R43 |
| ACAL515 | BLOCKED | atelier-panneaux — Panneaux — gestes de sélection, collage, annulat | écran | oui, R3 DEFAUT | R67 |
| ACAL521 | BLOCKED | surface non relevée — TEL | appareil réel ou WebKit | non | hors : appareil réel ou WebKit |
| ACAL533 | BLOCKED | atelier-toit — PAN | écran | oui, R1 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL546 | BLOCKED | atelier-panneaux — ELEC | écran | oui, R4 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL547 | BLOCKED | atelier-resultats — Comparatif des variantes, optimiser, couverture  | écran | oui, R4 DEFAUT | R54 |
| ACAL549 | BLOCKED | atelier-panneaux — REGL | écran | oui, R5 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL551 | BLOCKED | surface non relevée — Panneaux — gestes de sélection, collage, annulat | écran | oui, R3 NON-JOUEE | R67 |
| ACAL552 | BLOCKED | surface non relevée — PAN | écran | oui, R4 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL553 | BLOCKED | surface non relevée — Panneaux — gestes de sélection, collage, annulat | écran | non | R67 |
| ACAL554 | BLOCKED | surface non relevée — Panneaux — gestes de sélection, collage, annulat | écran | oui, R3 NON-JOUEE | R67 |
| ACAL562 | BLOCKED | atelier-panneaux — REGL | écran | oui, R17 NON-JOUEE, R23 NON-JOUEE, R24 PARTIELLE, R27 PARTIELLE | hors : geste connu (lot 20) |
| ACAL569 | BLOCKED | atelier-panneaux — FIX | écran | oui, R21 PROUVEE, R28 PARTIELLE | hors : geste connu (lot 20) |
| ACAL574 | BLOCKED | surface non relevée — Panneaux — gestes de sélection, collage, annulat | écran | oui, R3 DEFAUT | R67 |
| ACAL577 | BLOCKED | atelier-toit — Panneaux — pavage, retraits, cible, placement li | écran | oui, R4 NON-JOUEE | R68 |
| ACAL578 | BLOCKED | atelier-resultats — FIX | écran | oui, R21 PROUVEE, R28 PARTIELLE, R35 PROUVEE | hors : geste connu (lot 20) |
| ACAL579 | BLOCKED | atelier-panneaux — Fixation, ombrière, plan de pose | écran | oui, R4 NON-JOUEE | R69 |
| ACAL584 | BLOCKED | surface non relevée — Panneaux — pavage, retraits, cible, placement li | écran | non | R68 |
| ACAL588 | BLOCKED | api — PDF | écran | oui, R15 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL590 | BLOCKED | pdf-calepinage — PDF | écran | oui, R12 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL591 | BLOCKED | pdf-calepinage — PAN | écran | oui, R12 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL595 | BLOCKED | atelier-panneaux — Comparatif des variantes, optimiser, couverture  | API | oui, R14 PROUVEE, R30 NON-JOUEE | R54 |
| ACAL636 | BLOCKED | autre — Chaînes — affectation, optimiseurs, écrêtage, av | écran | oui, R18 NON-JOUEE | R66 |
| ACAL642 | BLOCKED | atelier-electrique — Chaînes — affectation, optimiseurs, écrêtage, av | écran | oui, R7 NON-JOUEE | R66 |
| ACAL664 | BLOCKED | atelier-electrique — ELEC | écran | oui, R18 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL678 | BLOCKED | atelier-electrique — ELEC | écran | oui, R18 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL692 | BLOCKED | atelier-resultats — Pertes, bandes usuelles, rendement, PVGIS | API | oui, R9 PARTIELLE | R50 |
| ACAL693 | BLOCKED | atelier-resultats — Résultats Expert — onglets Production, Pertes, É | API | oui, R9 PARTIELLE, R22 NON-JOUEE, R25 PROUVEE, R26 PROUVEE | R44 |
| ACAL694 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (1/2) | PDF | oui, R12 PROUVEE, R30 PARTIELLE, R32 NON-JOUEE, R36 PROUVEE | R62 |
| ACAL696 | BLOCKED | atelier-resultats — RES | écran | oui, R11 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL698 | BLOCKED | atelier-resultats — REGL | écran | oui, R38 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL699 | BLOCKED | atelier-autre — Pertes, bandes usuelles, rendement, PVGIS | API | non | R50 |
| ACAL700 | BLOCKED | atelier-resultats — REGL | écran | oui, R11 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL701 | BLOCKED | atelier-autre — REGL | test seulement | non | hors : sans écran (revue de données) |
| ACAL703 | BLOCKED | atelier-resultats — Résultats Expert — onglets Production, Pertes, É | écran | non | R44 |
| ACAL704 | BLOCKED | atelier-resultats — Pertes, bandes usuelles, rendement, PVGIS | API | non | R50 |
| ACAL709 | BLOCKED | atelier-panneaux — RES | écran | oui, R11 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL710 | BLOCKED | atelier-resultats — Résultats Expert — onglets Production, Pertes, É | écran | oui, R11 PROUVEE, R30 PARTIELLE, R36 PROUVEE | R44 |
| ACAL711 | BLOCKED | atelier-resultats — Chaînes — affectation, optimiseurs, écrêtage, av | API | oui, R14 NON-JOUEE, R30 NON-JOUEE, R31 PARTIELLE, R36 PROUVEE | R66 |
| ACAL712 | BLOCKED | atelier-resultats — ELEC | écran | oui, R14 NON-JOUEE, R30 NON-JOUEE, R31 PARTIELLE, R36 PROUVEE | hors : geste connu (lot 20) |
| ACAL716 | BLOCKED | atelier-resultats — Gabarits de zone et réglages société | écran | non | R61 |
| ACAL717 | BLOCKED | atelier-resultats — TOIT | écran | oui, R2 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL719 | BLOCKED | atelier-autre — TOIT | écran | oui, P48 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL723 | BLOCKED | atelier-resultats — Chaînes — affectation, optimiseurs, écrêtage, av | écran | oui, R18 NON-JOUEE | R66 |
| ACAL724 | BLOCKED | atelier-electrique — Chaînes — affectation, optimiseurs, écrêtage, av | écran | oui, R18 NON-JOUEE, R25 NON-JOUEE, R26 PROUVEE | R66 |
| ACAL726 | BLOCKED | pdf-calepinage — Documents guidé — carte devis, barre fixe, fin d | écran | oui, R12 NON-JOUEE | R52 |
| ACAL729 | BLOCKED | atelier-resultats — Électrique — carte, chaînes colorées, infobulles | écran | non | R60 |
| ACAL731 | BLOCKED | atelier-resultats — ELEC | API | oui, SANS-ECRAN-1 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL737 | BLOCKED | atelier-expert — Électrique — verdict du ratio, fiche incomplète, | écran | non | R47 |
| ACAL744 | BLOCKED | atelier-toit — RES | API | oui, SANS-ECRAN-1 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL751 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (1/2) | PDF | oui, P27 NON-JOUEE | R62 |
| ACAL754 | BLOCKED | atelier-resultats — Rapport d'étude PDF (2/2), exports, plans | API | oui, P27 NON-JOUEE | R65 |
| ACAL756 | BLOCKED | pdf-calepinage — PDF | PDF | oui, P27 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL760 | BLOCKED | pdf-calepinage — Pertes, bandes usuelles, rendement, PVGIS | écran | oui, P27 NON-JOUEE | R50 |
| ACAL764 | BLOCKED | atelier-resultats — Météo : fichier déposé, année type, horizon | écran | oui, P27 NON-JOUEE | R63 |
| ACAL767 | BLOCKED | atelier-toit — Simulation — refus, échecs, simulation périmée | écran | oui, R11 NON-JOUEE | R46 |
| ACAL774 | BLOCKED | atelier-resultats — Simulation — refus, échecs, simulation périmée | écran | non | R46 |
| ACAL780 | BLOCKED | atelier-electrique — POMP | écran | oui, P46 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL781 | BLOCKED | atelier-resultats — RES | écran | oui, P46 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL788 | BLOCKED | atelier-resultats — BAT | écran | oui, P41 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL790 | BLOCKED | atelier-electrique — BAT | écran | oui, P44 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL792 | BLOCKED | atelier-expert — REGL | écran | oui, P41 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL800 | BLOCKED | atelier-autre — BAT | écran | oui, P44 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL807 | BLOCKED | atelier-toit — Pompage | écran | oui, R38 PARTIELLE | R70 |
| ACAL813 | BLOCKED | atelier-autre — Comparatif des variantes, optimiser, couverture  | écran | non | R54 |
| ACAL815 | BLOCKED | atelier-panneaux — Pompage | écran | oui, P14 NON-JOUEE | R70 |
| ACAL820 | BLOCKED | atelier-panneaux — Pompage | écran | oui, P14 NON-JOUEE | R70 |
| ACAL821 | BLOCKED | atelier-autre — Pompage | écran | non | R70 |
| ACAL828 | BLOCKED | autre — ELEC | écran | oui, P13 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL831 | BLOCKED | pdf-calepinage — Pompage | PDF | oui, R14 PROUVEE, R30 PROUVEE | R70 |
| ACAL832 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (1/2) | PDF | oui, P27 NON-JOUEE | R62 |
| ACAL834 | BLOCKED | pdf-calepinage — POMP | PDF | oui, R14 PROUVEE, R30 PARTIELLE, R37 PARTIELLE | hors : geste connu (lot 20) |
| ACAL835 | BLOCKED | atelier-resultats — Comparatif des variantes, optimiser, couverture  | écran | oui, SANS-ECRAN-1 PARTIELLE | R54 |
| ACAL840 | BLOCKED | atelier-resultats — Lectures en liste, fiche module, photo de factur | écran | non | R56 |
| ACAL847 | BLOCKED | atelier-expert — Comparatif des variantes, optimiser, couverture  | écran | oui, P33 NON-JOUEE | R54 |
| ACAL851 | BLOCKED | atelier-resultats — RES | écran | oui, P46 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL853 | BLOCKED | atelier-resultats — RES | écran | oui, P46 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL858 | BLOCKED | atelier-documents — DOCS | écran | oui, R10 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL863 | BLOCKED | atelier-toit — PAN | écran | oui, P37 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL864 | BLOCKED | atelier-panneaux — PAN | écran | oui, P47 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL866 | BLOCKED | pdf-calepinage — Documents guidé — carte devis, barre fixe, fin d | PDF | oui, R13 NON-JOUEE | R52 |
| ACAL867 | BLOCKED | atelier-documents — Documents guidé — carte devis, barre fixe, fin d | écran | oui, R13 PARTIELLE | R52 |
| ACAL868 | BLOCKED | atelier-documents — Documents guidé — carte devis, barre fixe, fin d | écran | oui, R13 DEFAUT | R52 |
| ACAL869 | BLOCKED | atelier-panneaux — Panneaux — lisibilité, pan existant, cibles | écran | oui, P47 DEFAUT | R51 |
| ACAL873 | BLOCKED | atelier-resultats — REGL | écran | oui, P45 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL874 | BLOCKED | atelier-electrique — Schéma, raccordement et document unifilaire | écran | oui, R19 PROUVEE, R23 PARTIELLE, R24 PARTIELLE, R26 PROUVEE | R64 |
| ACAL875 | BLOCKED | atelier-resultats — BAT | écran | oui, P41 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL876 | BLOCKED | atelier-resultats — RES | écran | oui, P45 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL877 | BLOCKED | autre — POMP | écran | oui, R38 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL878 | BLOCKED | atelier-documents — Vue client « Montrer au client » et chiffres aff | écran | oui, R13 NON-JOUEE | R57 |
| ACAL879 | BLOCKED | atelier-autre — Schéma, raccordement et document unifilaire | écran | oui, P36 DEFAUT | R64 |
| ACAL883 | BLOCKED | atelier-resultats — Comparatif des variantes, optimiser, couverture  | écran | oui, R9 NON-JOUEE | R54 |
| ACAL884 | BLOCKED | atelier-resultats — Comparatif des variantes, optimiser, couverture  | écran | non | R54 |
| ACAL885 | BLOCKED | atelier-electrique — Rapport d'étude PDF (2/2), exports, plans | PDF | oui, P39 DEFAUT | R65 |
| ACAL890 | BLOCKED | atelier-resultats — PAN | test seulement | non | hors : sans écran (mesure à committer) |
| ACAL891 | BLOCKED | atelier-panneaux — PAN | écran | oui, P47 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL893 | BLOCKED | atelier-autre — REGL | écran | oui, P48 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL895 | BLOCKED | atelier-toit — Gabarits de zone et réglages société | écran | non | R61 |
| ACAL906 | BLOCKED | atelier-documents — Prêt à envoyer ? — contrôles, « Régler », rapidi | écran | oui, P34 NON-JOUEE | R59 |
| ACAL913 | BLOCKED | atelier-resultats — Lectures en liste, fiche module, photo de factur | écran | oui, P25 NON-JOUEE, RJc NON-JOUEE | R56 |
| ACAL922 | BLOCKED | atelier-resultats — AUTRE | écran | oui, P42 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL925 | BLOCKED | atelier-resultats — Panneaux — lisibilité, pan existant, cibles | écran | oui, P42 NON-JOUEE | R51 |
| ACAL934 | BLOCKED | api — Prêt à envoyer ? — état à trois valeurs, résumé  | écran | oui, P40 DEFAUT | R42 |
| ACAL935 | BLOCKED | surface non relevée — Prêt à envoyer ? — état à trois valeurs, résumé  | écran | oui, R7 NON-JOUEE | R42 |
| ACAL938 | BLOCKED | atelier-panneaux — FIX | écran | oui, P47 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL942 | BLOCKED | atelier-documents — Prêt à envoyer ? — état à trois valeurs, résumé  | écran | oui, R13 DEFAUT | R42 |
| ACAL962 | BLOCKED | autre — Schéma, raccordement et document unifilaire | écran | non | R64 |
| ACAL967 | BLOCKED | atelier-autre — AUTRE | écran | oui, P35 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL968 | BLOCKED | atelier-panneaux — PAN | écran | oui, P42 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL970 | BLOCKED | atelier-resultats — BAT | écran | oui, P41 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL979 | BLOCKED | atelier-resultats — REGL | écran | oui, R38 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL980 | BLOCKED | atelier-resultats — DOCS | écran | oui, P45 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL981 | BLOCKED | atelier-toit — PAN | écran | oui, P37 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL987 | BLOCKED | atelier-resultats — RES | écran | oui, P29 PROUVEE, RJd PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL993 | BLOCKED | atelier-resultats — REGL | écran | oui, P45 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL994 | BLOCKED | atelier-resultats — Relance du moteur, complétude, écart au devis | écran | non | R45 |
| ACAL995 | BLOCKED | atelier-resultats — RES | écran | oui, P45 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1006 | BLOCKED | atelier-autre — REGL | écran | oui, P42 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1008 | BLOCKED | pdf-calepinage — PDF | PDF | oui, P42 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1028 | BLOCKED | atelier-electrique — ELEC | écran | oui, P39 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1032 | BLOCKED | atelier-panneaux — PAN | écran | oui, P37 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1171 | BLOCKED | atelier-documents — Prêt à envoyer ? — contrôles, « Régler », rapidi | écran | oui, R38 PARTIELLE | R59 |
| ACAL1188 | BLOCKED | atelier-electrique — Schéma, raccordement et document unifilaire | écran | oui, P36 NON-JOUEE | R64 |
| ACAL1194 | BLOCKED | atelier-panneaux — Lectures en liste, fiche module, photo de factur | écran | non | R56 |
| ACAL1247 | BLOCKED | atelier-autre — AUTRE | écran | oui, P35 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1249 | BLOCKED | atelier-toit — Panneaux — lisibilité, pan existant, cibles | écran | oui, P37 NON-JOUEE | R51 |
| ACAL1251 | BLOCKED | atelier-electrique — Chaînes — affectation, optimiseurs, écrêtage, av | écran | oui, P4 NON-JOUEE | R66 |
| ACAL1252 | BLOCKED | atelier-resultats — RES | production | non | hors : production |
| ACAL1253 | BLOCKED | atelier-electrique — ELEC | écran | oui, L9 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1268 | BLOCKED | atelier-resultats — Pompage | écran | oui, P14 NON-JOUEE | R70 |
| ACAL1272 | BLOCKED | atelier-autre — Téléphone — tactile, hors ligne, relevé | appareil réel ou WebKit (simulé) | oui, P11 DEFAUT | R55 |
| ACAL1275 | BLOCKED | autre — Documents guidé — carte devis, barre fixe, fin d | écran | oui, P11 NON-JOUEE | R52 |
| ACAL1280 | BLOCKED | atelier-panneaux — PAN | test seulement | non | hors : sans écran (garde) |
| ACAL1281 | BLOCKED | atelier-panneaux — REGL | écran | oui, P38 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1282 | BLOCKED | atelier-panneaux — PAN | écran | oui, P38 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1283 | BLOCKED | atelier-expert — DOCS | écran | oui, P38 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1284 | BLOCKED | atelier-expert — DOCS | écran | oui, P38 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1285 | BLOCKED | atelier-panneaux — PAN | écran | oui, P38 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1290 | BLOCKED | atelier-toit — REGL | écran | oui, P37 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1291 | BLOCKED | atelier-toit — TOIT | écran | oui, P37 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1292 | BLOCKED | atelier-panneaux — Toit — carte, annuler/rétablir, obstacles, photo | écran | oui, P38 DEFAUT | R41 |
| ACAL1295 | BLOCKED | surface non relevée — PAN | écran | oui, R7 PROUVEE, R20 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1296 | BLOCKED | surface non relevée — Résultats guidé — cadre, bouton de pied, tuiles | écran | non | R53 |
| ACAL1297 | BLOCKED | surface non relevée — RES | écran | oui, R7 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1298 | BLOCKED | surface non relevée — MAQ | écran | oui, R7 NON-JOUEE, R20 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1299 | BLOCKED | surface non relevée — Électrique — carte, chaînes colorées, infobulles | écran | oui, R7 PROUVEE, R23 PARTIELLE | R60 |
| ACAL1300 | BLOCKED | surface non relevée — MAQ | écran | oui, R7 NON-JOUEE, R20 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1301 | BLOCKED | pdf-calepinage — PDF | PDF | oui, P39 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1302 | BLOCKED | atelier-resultats — Résultats guidé — cadre, bouton de pied, tuiles | écran | oui, P45 DEFAUT | R53 |
| ACAL1303 | BLOCKED | atelier-resultats — ELEC | écran | oui, P45 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1304 | BLOCKED | atelier-documents — MAQ | écran | oui, P45 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1305 | BLOCKED | atelier-resultats — Résultats guidé — cadre, bouton de pied, tuiles | écran | oui, P26 NON-JOUEE | R53 |
| ACAL1306 | BLOCKED | atelier-documents — DOCS | écran | oui, P34 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1307 | BLOCKED | pdf-calepinage — MAQ | PDF | oui, P34 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1309 | BLOCKED | api — DOCS | API | oui, P40 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1310 | BLOCKED | atelier-electrique — MAQ | écran | oui, P35 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1311 | BLOCKED | atelier-panneaux — Démarrage rapide, motifs et réglages | écran | non | R58 |
| ACAL1312 | BLOCKED | atelier-electrique — MAQ | écran | oui, P33 PERIMEE | hors : tâche périmée |
| ACAL1313 | BLOCKED | surface non relevée — MAQ | appareil réel ou WebKit | non | hors : appareil réel ou WebKit |
| ACAL1314 | BLOCKED | atelier-autre — Vue client « Montrer au client » et chiffres aff | appareil réel ou WebKit (simulé) | oui, P33 DEFAUT | R57 |
| ACAL1315 | BLOCKED | pdf-calepinage — REGL | test seulement | non | hors : sans écran (garde permanente) |
| ACAL1318 | BLOCKED | atelier-electrique — Électrique — verdict du ratio, fiche incomplète, | écran | oui, P1 NON-JOUEE | R47 |
| ACAL1319 | BLOCKED | atelier-autre — REGL | écran | oui, P10 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1322 | BLOCKED | pdf-calepinage — PDF | PDF | oui, P39 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1323 | BLOCKED | atelier-documents — Prêt à envoyer ? — état à trois valeurs, résumé  | écran | oui, P34 NON-JOUEE | R42 |
| ACAL1328 | BLOCKED | atelier-toit — TOIT | écran | oui, P37 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1331 | BLOCKED | surface non relevée — Panneaux — lisibilité, pan existant, cibles | écran | oui, T3 DEFAUT | R51 |
| ACAL1332 | BLOCKED | atelier-resultats — RES | écran | oui, P5 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1336 | BLOCKED | atelier-toit — PAN | écran | oui, P35 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1337 | BLOCKED | pdf-calepinage — ELEC | PDF | oui, P39 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1340 | BLOCKED | surface non relevée — Lectures en liste, fiche module, photo de factur | écran | non | R56 |
| ACAL1342 | BLOCKED | atelier-documents — Prêt à envoyer ? — contrôles, « Régler », rapidi | écran | oui, P34 NON-JOUEE | R59 |
| ACAL1343 | BLOCKED | atelier-autre — TOIT | écran | oui, P35 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1345 | BLOCKED | atelier-toit — Panneaux — lisibilité, pan existant, cibles | API | oui, P20 PROUVEE, RJd DEFAUT | R51 |
| ACAL1348 | BLOCKED | atelier-autre — TEL | appareil réel ou WebKit (simulé) | oui, P33 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1349 | BLOCKED | atelier-resultats — Gabarits de zone et réglages société | écran | non | R61 |
| ACAL1403 | BLOCKED | atelier-panneaux — Toit — carte, annuler/rétablir, obstacles, photo | écran | oui, P38 NON-JOUEE | R41 |
| ACAL1404 | BLOCKED | atelier-expert — PAN | écran | oui, P43 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1405 | BLOCKED | atelier-expert — REGL | écran | oui, P43 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1406 | BLOCKED | atelier-expert — FIX | écran | oui, P43 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1407 | BLOCKED | atelier-resultats — Maquettes — spec permanente, base visuelle, reto | écran | oui, P18 NON-JOUEE | R71 |
| ACAL1408 | BLOCKED | atelier-resultats — Toit — imagerie, adresse, champ au sol | écran | oui, P18 NON-JOUEE | R43 |
| ACAL1409 | BLOCKED | atelier-panneaux — PAN | écran | oui, P38 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1410 | BLOCKED | atelier-toit — TOIT | écran | oui, P19 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1411 | BLOCKED | atelier-toit — PAN | écran | oui, P20 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1412 | BLOCKED | atelier-panneaux — Toit — imagerie, adresse, champ au sol | écran | oui, P20 NON-JOUEE | R43 |
| ACAL1415 | BLOCKED | atelier-panneaux — REGL | écran | oui, P2 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1417 | BLOCKED | atelier-resultats — ELEC | écran | oui, P25 NON-JOUEE, RJc PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1420 | BLOCKED | atelier-expert — PAN | écran | oui, P19 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1421 | BLOCKED | atelier-expert — Toit — imagerie, adresse, champ au sol | écran | non | R43 |
| ACAL1422 | BLOCKED | atelier-toit — TOIT | écran | oui, P19 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1423 | BLOCKED | atelier-toit — TOIT | écran | oui, P19 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1424 | BLOCKED | atelier-autre — ELEC | écran | oui, P35 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1425 | BLOCKED | atelier-panneaux — REGL | écran | oui, P2 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1427 | BLOCKED | atelier-electrique — Schéma, raccordement et document unifilaire | écran | non | R64 |
| ACAL1429 | BLOCKED | atelier-toit — Toit — carte, annuler/rétablir, obstacles, photo | écran | oui, P19 DEFAUT | R41 |
| ACAL1430 | BLOCKED | atelier-expert — PAN | écran | oui, P43 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1431 | BLOCKED | atelier-toit — Panneaux — lisibilité, pan existant, cibles | écran | oui, P19 DEFAUT | R51 |
| ACAL1432 | BLOCKED | atelier-panneaux — Gabarits de zone et réglages société | écran | non | R61 |
| ACAL1433 | BLOCKED | atelier-expert — Gabarits de zone et réglages société | écran | non | R61 |
| ACAL1434 | BLOCKED | autre — REGL | écran | oui, P15 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1438 | BLOCKED | atelier-expert — ELEC | écran | oui, P18 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1439 | BLOCKED | atelier-panneaux — Électrique — verdict du ratio, fiche incomplète, | écran | oui, P12 NON-JOUEE | R47 |
| ACAL1441 | BLOCKED | atelier-toit — TOIT | écran | oui, P18 PROUVEE, RJd PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1442 | BLOCKED | atelier-expert — PAN | écran | oui, P20 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1443 | BLOCKED | atelier-expert — Toit — carte, annuler/rétablir, obstacles, photo | écran | oui, P18 PROUVEE, RJd PARTIELLE | R41 |
| ACAL1444 | BLOCKED | autre — TOIT | écran | oui, P18 PROUVEE, RJd PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1445 | BLOCKED | atelier-resultats — Toit — carte, annuler/rétablir, obstacles, photo | écran | oui, P20 NON-JOUEE | R41 |
| ACAL1446 | BLOCKED | atelier-toit — PAN | écran | oui, P3 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1447 | BLOCKED | atelier-toit — PAN | écran | oui, P16 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1448 | BLOCKED | surface non relevée — Panneaux — lisibilité, pan existant, cibles | écran | oui, T3 NON-JOUEE | R51 |
| ACAL1501 | BLOCKED | atelier-resultats — RES | écran | oui, P22 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1503 | BLOCKED | atelier-panneaux — Panneaux — pavage, retraits, cible, placement li | écran | non | R68 |
| ACAL1504 | BLOCKED | atelier-panneaux — Panneaux — pavage, retraits, cible, placement li | écran | non | R68 |
| ACAL1505 | BLOCKED | atelier-resultats — PAN | écran | oui, P21 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1506 | BLOCKED | atelier-documents — Prêt à envoyer ? — contrôles, « Régler », rapidi | écran | oui, P34 NON-JOUEE | R59 |
| ACAL1509 | BLOCKED | atelier-expert — Schéma, raccordement et document unifilaire | écran | oui, P4 NON-JOUEE | R64 |
| ACAL1511 | BLOCKED | atelier-expert — Lectures en liste, fiche module, photo de factur | écran | oui, P2 DEFAUT | R56 |
| ACAL1512 | BLOCKED | atelier-expert — ELEC | écran | oui, P23 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1514 | BLOCKED | atelier-resultats — Résultats guidé — cadre, bouton de pied, tuiles | écran | oui, P21 DEFAUT | R53 |
| ACAL1515 | BLOCKED | atelier-panneaux — PAN | écran | oui, P22 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1516 | BLOCKED | atelier-electrique — TEL | appareil réel ou WebKit (simulé) | oui, P36 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1518 | BLOCKED | atelier-expert — Fixation, ombrière, plan de pose | écran | oui, P1 NON-JOUEE | R69 |
| ACAL1519 | BLOCKED | atelier-expert — Résultats guidé — cadre, bouton de pied, tuiles | écran | oui, P22 NON-JOUEE | R53 |
| ACAL1520 | BLOCKED | atelier-panneaux — PAN | écran | oui, P21 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1523 | BLOCKED | atelier-expert — FIX | écran | oui, P2 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1525 | BLOCKED | atelier-expert — RES | écran | oui, P21 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1526 | BLOCKED | atelier-panneaux — PAN | écran | oui, P22 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1527 | BLOCKED | atelier-expert — Panneaux — gestes de sélection, collage, annulat | écran | non | R67 |
| ACAL1528 | BLOCKED | atelier-expert — Panneaux — gestes de sélection, collage, annulat | écran | non | R67 |
| ACAL1529 | BLOCKED | atelier-expert — Panneaux — pavage, retraits, cible, placement li | écran | non | R68 |
| ACAL1530 | BLOCKED | atelier-expert — TOIT | écran | oui, P22 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1531 | BLOCKED | atelier-panneaux — Panneaux — pavage, retraits, cible, placement li | écran | non | R68 |
| ACAL1533 | BLOCKED | atelier-panneaux — PAN | écran | oui, P22 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1534 | BLOCKED | pdf-calepinage — Fixation, ombrière, plan de pose | PDF | oui, P16 NON-JOUEE | R69 |
| ACAL1535 | BLOCKED | atelier-autre — Prêt à envoyer ? — état à trois valeurs, résumé  | écran | oui, P36 DEFAUT | R42 |
| ACAL1536 | BLOCKED | atelier-panneaux — Électrique — carte, chaînes colorées, infobulles | écran | oui, P23 NON-JOUEE | R60 |
| ACAL1538 | BLOCKED | atelier-electrique — Électrique — verdict du ratio, fiche incomplète, | écran | oui, P36 DEFAUT | R47 |
| ACAL1540 | BLOCKED | atelier-electrique — Chaînes — affectation, optimiseurs, écrêtage, av | écran | oui, P36 DEFAUT | R66 |
| ACAL1543 | BLOCKED | atelier-documents — Prêt à envoyer ? — état à trois valeurs, résumé  | écran | oui, P34 NON-JOUEE | R42 |
| ACAL1547 | BLOCKED | atelier-electrique — REGL | écran | oui, P36 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1548 | BLOCKED | atelier-autre — Gabarits de zone et réglages société | écran | non | R61 |
| ACAL1549 | BLOCKED | atelier-autre — Maquettes — spec permanente, base visuelle, reto | écran | oui, P23 NON-JOUEE | R71 |
| ACAL1550 | BLOCKED | atelier-electrique — REGL | écran | oui, P23 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1551 | BLOCKED | atelier-electrique — Schéma, raccordement et document unifilaire | écran | non | R64 |
| ACAL1600 | BLOCKED | api — Électrique — verdict du ratio, fiche incomplète, | API | non | R47 |
| ACAL1602 | BLOCKED | atelier-resultats — Résultats — vrais maximums, couvertures et écart | écran | oui, P26 NON-JOUEE | R49 |
| ACAL1606 | BLOCKED | pdf-calepinage — Pertes, bandes usuelles, rendement, PVGIS | écran | oui, P39 NON-JOUEE | R50 |
| ACAL1607 | BLOCKED | atelier-panneaux — Pertes, bandes usuelles, rendement, PVGIS | écran | oui, P26 NON-JOUEE | R50 |
| ACAL1611 | BLOCKED | atelier-resultats — Résultats — vrais maximums, couvertures et écart | écran | oui, P26 NON-JOUEE | R49 |
| ACAL1612 | BLOCKED | atelier-expert — RES | écran | oui, P3 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1613 | BLOCKED | atelier-resultats — Résultats — vrais maximums, couvertures et écart | écran | oui, P1 NON-JOUEE | R49 |
| ACAL1617 | BLOCKED | atelier-expert — Résultats Expert — onglets Production, Pertes, É | écran | non | R44 |
| ACAL1618 | BLOCKED | atelier-resultats — Résultats — vrais maximums, couvertures et écart | écran | oui, P21 NON-JOUEE | R49 |
| ACAL1619 | BLOCKED | atelier-resultats — Démarrage rapide, motifs et réglages | écran | oui, P26 NON-JOUEE | R58 |
| ACAL1621 | BLOCKED | atelier-resultats — PAN | écran | oui, P16 DEFAUT, R12 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1622 | BLOCKED | api — Simulation — refus, échecs, simulation périmée | API | oui, SANS-ECRAN-1 PARTIELLE | R46 |
| ACAL1623 | BLOCKED | atelier-autre — Pertes, bandes usuelles, rendement, PVGIS | écran | non | R50 |
| ACAL1625 | BLOCKED | api — Résultats Expert — onglets Production, Pertes, É | API | oui, P9 DEFAUT | R44 |
| ACAL1626 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (1/2) | PDF | oui, P6 NON-JOUEE | R62 |
| ACAL1635 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (1/2) | PDF | oui, P6 DEFAUT | R62 |
| ACAL1636 | BLOCKED | pdf-calepinage — RES | écran | oui, P6 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1637 | BLOCKED | atelier-resultats — Démarrage rapide, motifs et réglages | écran | oui, P16 DEFAUT | R58 |
| ACAL1639 | BLOCKED | atelier-electrique — Simulation — refus, échecs, simulation périmée | écran | oui, P4 DEFAUT | R46 |
| ACAL1642 | BLOCKED | atelier-panneaux — REGL | écran | oui, P1 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1647 | BLOCKED | atelier-resultats — Simulation — refus, échecs, simulation périmée | écran | non | R46 |
| ACAL1648 | BLOCKED | atelier-electrique — DOCS | écran | oui, P4 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1649 | BLOCKED | atelier-resultats — Simulation — refus, échecs, simulation périmée | écran | non | R46 |
| ACAL1651 | BLOCKED | atelier-resultats — Simulation — refus, échecs, simulation périmée | écran | non | R46 |
| ACAL1654 | BLOCKED | atelier-resultats — Résultats Expert — onglets Production, Pertes, É | écran | oui, P5 DEFAUT | R44 |
| ACAL1656 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (2/2), exports, plans | PDF | oui, P6 DEFAUT | R65 |
| ACAL1660 | BLOCKED | pdf-calepinage — ELEC | PDF | oui, P16 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1662 | BLOCKED | atelier-electrique — Chaînes — affectation, optimiseurs, écrêtage, av | écran | oui, P4 DEFAUT | R66 |
| ACAL1663 | BLOCKED | atelier-resultats — Résultats — vrais maximums, couvertures et écart | écran | oui, P1 NON-JOUEE | R49 |
| ACAL1671 | BLOCKED | atelier-panneaux — Fixation, ombrière, plan de pose | écran | non | R69 |
| ACAL1672 | BLOCKED | atelier-resultats — Vue client « Montrer au client » et chiffres aff | écran | non | R57 |
| ACAL1702 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (2/2), exports, plans | PDF | oui, P27 NON-JOUEE | R65 |
| ACAL1703 | BLOCKED | atelier-documents — Prêt à envoyer ? — contrôles, « Régler », rapidi | écran | oui, P34 NON-JOUEE | R59 |
| ACAL1704 | BLOCKED | atelier-electrique — Électrique — verdict du ratio, fiche incomplète, | écran | oui, P23 NON-JOUEE | R47 |
| ACAL1705 | BLOCKED | atelier-documents — Documents guidé — carte devis, barre fixe, fin d | écran | oui, P34 NON-JOUEE | R52 |
| ACAL1708 | BLOCKED | atelier-resultats — Résultats guidé — cadre, bouton de pied, tuiles | écran | non | R53 |
| ACAL1713 | BLOCKED | pdf-calepinage — Schéma, raccordement et document unifilaire | PDF | oui, P7 NON-JOUEE | R64 |
| ACAL1715 | BLOCKED | atelier-resultats — Météo : fichier déposé, année type, horizon | écran | non | R63 |
| ACAL1717 | BLOCKED | pdf-calepinage — Fixation, ombrière, plan de pose | écran | oui, P7 NON-JOUEE | R69 |
| ACAL1718 | BLOCKED | pdf-calepinage — Fixation, ombrière, plan de pose | PDF | oui, P7 DEFAUT | R69 |
| ACAL1721 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (2/2), exports, plans | PDF | oui, P7 NON-JOUEE | R65 |
| ACAL1723 | BLOCKED | pdf-calepinage — Documents guidé — carte devis, barre fixe, fin d | PDF | oui, P7 DEFAUT | R52 |
| ACAL1725 | BLOCKED | atelier-documents — Prêt à envoyer ? — contrôles, « Régler », rapidi | écran | oui, P8 DEFAUT | R59 |
| ACAL1726 | BLOCKED | pdf-calepinage — Documents guidé — carte devis, barre fixe, fin d | PDF | oui, P8 DEFAUT | R52 |
| ACAL1727 | BLOCKED | atelier-documents — Résultats guidé — cadre, bouton de pied, tuiles | écran | oui, P5 DEFAUT | R53 |
| ACAL1728 | BLOCKED | atelier-resultats — Panneaux — lisibilité, pan existant, cibles | écran | oui, P1 DEFAUT | R51 |
| ACAL1729 | BLOCKED | atelier-toit — TOIT | écran | oui, P8 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1733 | BLOCKED | atelier-autre — PAN | écran | oui, P15 PERIMEE | hors : tâche périmée |
| ACAL1736 | BLOCKED | atelier-resultats — RES | écran | oui, P15 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1740 | BLOCKED | atelier-autre — Électrique — verdict du ratio, fiche incomplète, | écran | oui, P15 NON-JOUEE | R47 |
| ACAL1741 | BLOCKED | atelier-autre — Démarrage rapide, motifs et réglages | écran | oui, P5 NON-JOUEE | R58 |
| ACAL1742 | BLOCKED | atelier-resultats — Résultats Expert — onglets Production, Pertes, É | écran | oui, P5 NON-JOUEE | R44 |
| ACAL1744 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (1/2) | PDF | oui, P6 NON-JOUEE | R62 |
| ACAL1749 | BLOCKED | atelier-panneaux — Panneaux — pavage, retraits, cible, placement li | écran | oui, P1 DEFAUT | R68 |
| ACAL1751 | BLOCKED | surface non relevée — RES | production | non | hors : production |
| ACAL1754 | BLOCKED | atelier-expert — Toit — imagerie, adresse, champ au sol | écran | non | R43 |
| ACAL1755 | BLOCKED | pdf-calepinage — Vue client « Montrer au client » et chiffres aff | PDF | oui, P12 NON-JOUEE | R57 |
| ACAL1801 | BLOCKED | atelier-resultats — PAN | écran | oui, P17 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1802 | BLOCKED | atelier-expert — DOCS | écran | oui, P17 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1803 | BLOCKED | atelier-resultats — PAN | écran | oui, P17 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1804 | BLOCKED | atelier-electrique — MAQ | écran | oui, P17 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1805 | [x] | surface non relevée — Panneaux — gestes de sélection, collage, annulat | écran | non | R67 |
| ACAL1806 | BLOCKED | atelier-autre — Maquettes — spec permanente, base visuelle, reto | écran | non | R71 |
| ACAL1807 | BLOCKED | atelier-panneaux — Téléphone — tactile, hors ligne, relevé | appareil réel ou WebKit (simulé) | oui, P11 DEFAUT | R55 |
| ACAL1809 | BLOCKED | atelier-autre — Téléphone — tactile, hors ligne, relevé | appareil réel ou WebKit (simulé) | non | R55 |
| ACAL1810 | BLOCKED | atelier-autre — Téléphone — tactile, hors ligne, relevé | appareil réel ou WebKit (simulé) | non | R55 |
| ACAL1812 | BLOCKED | atelier-autre — ELEC | appareil réel ou WebKit (simulé) | oui, P10 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1816 | BLOCKED | atelier-resultats — Météo : fichier déposé, année type, horizon | appareil réel ou WebKit (simulé) | oui, P10 NON-JOUEE | R63 |
| ACAL1820 | BLOCKED | atelier-resultats — Toit — carte, annuler/rétablir, obstacles, photo | écran | oui, P18 NON-JOUEE | R41 |
| ACAL1821 | BLOCKED | atelier-resultats — PAN | écran | oui, P16 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1825 | [ ] | surface non relevée — Planches v1 | v2 | réel (1/2) — écrans de l'atel | écran | oui, T5 DEFAUT | R48 |
| ACAL1826 | BLOCKED | atelier-autre — MAQ | écran | oui, P28 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1827 | BLOCKED | atelier-toit — MAQ | écran | oui, P3 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1828 | [ ] | surface non relevée — Planches v1 | v2 | réel (1/2) — écrans de l'atel | écran | oui, T5 NON-JOUEE | R48 |
| ACAL1829 | BLOCKED | atelier-panneaux — Planches v1 | v2 | réel (1/2) — écrans de l'atel | écran | oui, P28 NON-JOUEE | R48 |
| ACAL1830 | BLOCKED | atelier-electrique — Planches v1 | v2 | réel (1/2) — écrans de l'atel | écran | oui, P28 NON-JOUEE | R48 |
| ACAL1831 | [ ] | surface non relevée — Planches v1 | v2 | réel (1/2) — écrans de l'atel | écran | non | R48 |
| ACAL1832 | BLOCKED | atelier-resultats — Planches v1 | v2 | réel (1/2) — écrans de l'atel | écran | non | R48 |
| ACAL1833 | BLOCKED | atelier-autre — Planches v1 | v2 | réel (1/2) — écrans de l'atel | écran | oui, P28 NON-JOUEE | R48 |
| ACAL1834 | BLOCKED | atelier-documents — MAQ | écran | oui, P8 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1835 | BLOCKED | atelier-panneaux — MAQ | écran | oui, P28 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1836 | BLOCKED | atelier-autre — Planches v1 | v2 | réel (1/2) — écrans de l'atel | appareil réel ou WebKit (simulé) | oui, P10 NON-JOUEE | R48 |
| ACAL1837 | BLOCKED | atelier-autre — MAQ | appareil réel ou WebKit (simulé) | oui, P11 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1838 | BLOCKED | atelier-autre — MAQ | écran | oui, P28 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1839 | BLOCKED | atelier-panneaux — Vue client « Montrer au client » et chiffres aff | appareil réel ou WebKit (simulé) | oui, P11 NON-JOUEE | R57 |
| ACAL1840 | BLOCKED | atelier-resultats — Vue client « Montrer au client » et chiffres aff | écran | oui, P28 NON-JOUEE | R57 |
| ACAL1900 | BLOCKED | atelier-resultats — REGL | écran | oui, P21 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1901 | BLOCKED | atelier-panneaux — Toit — carte, annuler/rétablir, obstacles, photo | écran | oui, P19 DEFAUT | R41 |
| ACAL1902 | BLOCKED | atelier-panneaux — Comparatif des variantes, optimiser, couverture  | écran | non | R54 |
| ACAL1903 | BLOCKED | atelier-resultats — Résultats — vrais maximums, couvertures et écart | écran | oui, P21 NON-JOUEE | R49 |
| ACAL1904 | BLOCKED | atelier-toit — Toit — imagerie, adresse, champ au sol | écran | oui, P3 DEFAUT | R43 |
| ACAL1905 | BLOCKED | atelier-resultats — Simulation — refus, échecs, simulation périmée | écran | oui, P29 DEFAUT | R46 |
| ACAL1906 | BLOCKED | atelier-toit — Téléphone — tactile, hors ligne, relevé | appareil réel ou WebKit (simulé) | oui, P29 DEFAUT | R55 |
| ACAL1908 | BLOCKED | atelier-autre — REGL | écran | oui, P28 PERIMEE | hors : tâche périmée |
| ACAL1910 | BLOCKED | pdf-calepinage — Relance du moteur, complétude, écart au devis | PDF | oui, L9 NON-JOUEE, P27 NON-JOUEE | R45 |
| ACAL1912 | BLOCKED | pdf-calepinage — Électrique — carte, chaînes colorées, infobulles | écran | oui, P6 NON-JOUEE | R60 |
| ACAL1920 | BLOCKED | atelier-panneaux — PAN | écran | oui, P19 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1924 | BLOCKED | atelier-toit — TOIT | écran | oui, P3 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1928 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (1/2) | PDF | oui, P6 NON-JOUEE | R62 |
| ACAL1929 | BLOCKED | api — Pertes, bandes usuelles, rendement, PVGIS | API | oui, P16 NON-JOUEE | R50 |
| ACAL1930 | BLOCKED | atelier-resultats — ELEC | écran | oui, P12 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1931 | BLOCKED | pdf-calepinage — PDF | PDF | oui, P8 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1935 | BLOCKED | pdf-calepinage — Rapport d'étude PDF (2/2), exports, plans | PDF | oui, P7 DEFAUT | R65 |
| ACAL1941 | BLOCKED | atelier-resultats — TEL | écran | oui, P17 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1944 | BLOCKED | atelier-electrique — Électrique — carte, chaînes colorées, infobulles | écran | non | R60 |
| ACAL1947 | BLOCKED | api — Électrique — carte, chaînes colorées, infobulles | API | oui, P1 NON-JOUEE | R60 |
| ACAL1948 | BLOCKED | atelier-autre — RES | écran | oui, P5 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1949 | BLOCKED | atelier-autre — TEL | appareil réel ou WebKit (simulé) | oui, P10 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1951 | BLOCKED | atelier-resultats — Conception comme cible de l'atelier (ERP et lead | écran | oui, P24 NON-JOUEE | R40 |
| ACAL1952 | BLOCKED | atelier-resultats — ELEC | écran | oui, P24 PERIMEE | hors : tâche périmée |
| ACAL1953 | BLOCKED | atelier-electrique — Relance du moteur, complétude, écart au devis | écran | oui, P24 NON-JOUEE | R45 |
| ACAL1954 | BLOCKED | atelier-documents — Électrique — verdict du ratio, fiche incomplète, | écran | non | R47 |
| ACAL1955 | BLOCKED | api — Toit — imagerie, adresse, champ au sol | API | oui, P13 NON-JOUEE | R43 |
| ACAL1956 | BLOCKED | atelier-resultats — DOCS | écran | oui, P24 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1958 | BLOCKED | atelier-documents — Résultats guidé — cadre, bouton de pied, tuiles | écran | oui, P5 DEFAUT | R53 |
| ACAL1960 | BLOCKED | api — Météo : fichier déposé, année type, horizon | API | oui, P13 DEFAUT | R63 |
| ACAL1962 | BLOCKED | api — REGL | API | oui, P9 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1963 | BLOCKED | api — RES | API | oui, SANS-ECRAN-1 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1965 | BLOCKED | atelier-resultats — FIX | écran | oui, P2 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1967 | BLOCKED | api — Conception comme cible de l'atelier (ERP et lead | API | oui, P9 NON-JOUEE | R40 |
| ACAL1968 | BLOCKED | atelier-resultats — Gabarits de zone et réglages société | écran | non | R61 |
| ACAL1970 | BLOCKED | atelier-panneaux — Démarrage rapide, motifs et réglages | écran | oui, P2 NON-JOUEE | R58 |
| ACAL1971 | BLOCKED | atelier-documents — Prêt à envoyer ? — contrôles, « Régler », rapidi | écran | oui, P8 DEFAUT | R59 |
| ACAL1974 | BLOCKED | atelier-autre — Téléphone — tactile, hors ligne, relevé | appareil réel ou WebKit (simulé) | oui, P10 DEFAUT | R55 |
| ACAL1977 | BLOCKED | atelier-resultats — TOIT | écran | oui, P17 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1979 | BLOCKED | atelier-panneaux — PAN | écran | oui, P11 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL1981 | BLOCKED | atelier-panneaux — Électrique — carte, chaînes colorées, infobulles | écran | oui, P22 NON-JOUEE | R60 |
| ACAL1983 | BLOCKED | atelier-documents — Prêt à envoyer ? — contrôles, « Régler », rapidi | écran | oui, P8 NON-JOUEE | R59 |
| ACAL1984 | BLOCKED | atelier-electrique — Électrique — carte, chaînes colorées, infobulles | écran | non | R60 |
| ACAL1985 | BLOCKED | atelier-expert — Maquettes — spec permanente, base visuelle, reto | écran | oui, P8 NON-JOUEE | R71 |
| ACAL1986 | BLOCKED | atelier-panneaux — PAN | écran | oui, P17 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL1987 | BLOCKED | atelier-resultats — REGL | écran | oui, P29 PROUVEE, RJd PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL2011 | BLOCKED | atelier-panneaux — Relance du moteur, complétude, écart au devis | écran | oui, P13 NON-JOUEE | R45 |
| ACAL2012 | BLOCKED | atelier-autre — Conception comme cible de l'atelier (ERP et lead | écran | oui, L9 NON-JOUEE, P24 NON-JOUEE | R40 |
| ACAL2013 | BLOCKED | fiche-lead — Conception comme cible de l'atelier (ERP et lead | écran | oui, P24 NON-JOUEE | R40 |
| ACAL2014 | BLOCKED | atelier-electrique — Conception comme cible de l'atelier (ERP et lead | écran | oui, P24 NON-JOUEE | R40 |
| ACAL2015 | BLOCKED | atelier-resultats — Résultats — vrais maximums, couvertures et écart | écran | oui, P12 DEFAUT | R49 |
| ACAL2016 | BLOCKED | atelier-documents — Prêt à envoyer ? — état à trois valeurs, résumé  | écran | oui, P12 DEFAUT | R42 |
| ACAL2017 | BLOCKED | atelier-electrique — Conception comme cible de l'atelier (ERP et lead | écran | oui, P24 NON-JOUEE | R40 |
| ACAL2018 | BLOCKED | atelier-resultats — RES | test seulement | oui, P13 NON-JOUEE | hors : sans écran (commande serveur, test nommé) |
| ACAL2019 | BLOCKED | fiche-lead — Relance du moteur, complétude, écart au devis | écran | oui, P24 NON-JOUEE | R45 |
| ACAL2020 | BLOCKED | fiche-lead — Conception comme cible de l'atelier (ERP et lead | écran | oui, P24 NON-JOUEE | R40 |
| ACAL2022 | BLOCKED | surface non relevée — Conception comme cible de l'atelier (ERP et lead | écran | non | R40 |
| ACAL2023 | BLOCKED | fiche-lead — TEL | écran | oui, P12 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL2024 | BLOCKED | fiche-lead — Relance du moteur, complétude, écart au devis | écran | oui, P12 NON-JOUEE | R45 |
| ACAL2026 | BLOCKED | atelier-resultats — RES | test seulement | oui, P13 NON-JOUEE | hors : sans écran (commande serveur, test nommé) |
| ACAL2030 | BLOCKED | atelier-expert — FIX | écran | oui, P3 DEFAUT | hors : corriger d'abord (défaut ouvert) |
| ACAL2032 | BLOCKED | atelier-panneaux — Panneaux — pavage, retraits, cible, placement li | écran | oui, P2 NON-JOUEE | R68 |
| ACAL2033 | BLOCKED | atelier-resultats — REGL | écran | oui, P29 PROUVEE, RJd PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL2035 | [ ] | surface non relevée — Rapport d'étude PDF (2/2), exports, plans | PDF | non | R65 |
| ACAL2037 | BLOCKED | pdf-calepinage — Relance du moteur, complétude, écart au devis | PDF | oui, P27 NON-JOUEE | R45 |
| ACAL2042 | BLOCKED | atelier-resultats — MAQ | écran | oui, P17 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL2043 | BLOCKED | atelier-resultats — RES | API | oui, SANS-ECRAN-1 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL2044 | BLOCKED | atelier-resultats — RES | test seulement | oui, SANS-ECRAN-1 PARTIELLE | hors : sans écran (commande serveur, test nommé) |
| ACAL2045 | BLOCKED | atelier-resultats — Relance du moteur, complétude, écart au devis | écran | oui, P13 NON-JOUEE | R45 |
| ACAL2047 | BLOCKED | atelier-autre — TOIT | écran | oui, P15 PROUVEE | aucune : trace PROUVEE, à faire juger |
| ACAL2048 | BLOCKED | atelier-resultats — Fixation, ombrière, plan de pose | écran | oui, P2 NON-JOUEE | R69 |

Totaux par mission/raison : mission : 239; aucune : trace PROUVEE, à faire juger : 132; hors : corriger d'abord : 33; hors : sans écran : 8; hors : geste connu : 6; hors : tâche périmée : 4; hors : appareil réel ou WebKit : 2; hors : production : 2
