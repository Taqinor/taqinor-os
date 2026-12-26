# V1 — contre-vérification des ledgers R1 : A, B, C, D, E, G

Vérificateur neuf, 26/12/2026. Ledgers non modifiés.

## Méthode
- Par fichier : 20 preuves tirées au sort (`random.Random(2612).sample`), plus toute ligne « chiffre » ou « résultat » citée dans « Motifs », plus toute ligne portant « WebFetch ». Certains auteurs écrivent « lu via WebFetch » : toutes ces lignes sont incluses.
- Pages retéléchargées (curl ; API HN, JSON Discourse, flux RSS App Store, API OpenAlex, fiche ERIC). Test de sous-chaîne après normalisation des apostrophes, tirets, espaces et balises ; « [...] » = segments testés séparément.
- WebFetch (petit modèle, moins sûr) pour : GitHub, help.zoho.com, QuickBooks et un fil Odoo (403 en curl).
- « abstract seul » (E) : seul l’abstract OpenAlex a été relu, comme le ledger.

## Tirages

- A-forums-erp.md : A001, A009, A016, A017, A023, A029, A031, A038, A044, A045, A048, A051, A055, A063, A066, A080, A088, A092, A096, A104
- B-techniciens-terrain.md : P002, P018, P032, P033, P034, P045, P054, P056, P057, P062, P075, P087, P090, P096, P102, P110, P126, P132, P148, P160
- C-commerciaux-crm.md : C-002, C-018, C-032, C-033, C-034, C-045, C-054, C-056, C-057, C-062, C-075, C-087, C-090, C-096, C-102, C-110, C-126, C-132, C-148, C-160
- D-motifs-mesures.md : D02, D101, D102, D110, D126, D18, D32, D33, D34, D40, D45, D54, D56, D57, D62, D75, D87, D90, D96, D97
- E-science-apprentissage.md : C04, C07, E01, E09, E16, E17, E23, E29, E31, E38, E44, E45, E48, E51, E55, R09, R11, R42, R48, R49
- G-cote-directeur.md : G002, G018, G032, G033, G034, G040, G045, G054, G056, G057, G062, G075, G087, G090, G096, G097, G101, G102, G110, G126

## A-forums-erp.md
28 preuves : EXACT 28, PROCHE 0, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0.

Origine : T = tirage, C = chiffre cité par un motif, W = WebFetch.

| id | origine | verdict | note |
|---|---|---|---|
| A001 | T | EXACT |  |
| A009 | T | EXACT |  |
| A016 | T | EXACT |  |
| A017 | T | EXACT |  |
| A023 | T | EXACT |  |
| A029 | T | EXACT |  |
| A031 | T | EXACT |  |
| A038 | T | EXACT |  |
| A044 | T | EXACT |  |
| A045 | T | EXACT |  |
| A048 | T | EXACT |  |
| A051 | T | EXACT |  |
| A055 | T | EXACT |  |
| A063 | T | EXACT |  |
| A066 | T | EXACT |  |
| A080 | T | EXACT | Confirmé par WebFetch seulement (curl ne rend pas le texte). |
| A087 | C | EXACT | Confirmé par WebFetch seulement (curl ne rend pas le texte). |
| A088 | T | EXACT | Confirmé par WebFetch seulement (curl ne rend pas le texte). |
| A092 | T | EXACT | Confirmé par WebFetch seulement (curl ne rend pas le texte). |
| A096 | T,W | EXACT |  |
| A097 | W | EXACT |  |
| A098 | W | EXACT |  |
| A099 | W | EXACT |  |
| A100 | W | EXACT | Casse seule (« i would »). Lu par curl. |
| A101 | W | EXACT |  |
| A102 | W | EXACT |  |
| A103 | W | EXACT |  |
| A104 | T | EXACT | Confirmé par WebFetch seulement (curl ne rend pas le texte). |

## B-techniciens-terrain.md
22 preuves : EXACT 20, PROCHE 2, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0.

Origine : T = tirage, C = chiffre cité par un motif, W = WebFetch.

| id | origine | verdict | note |
|---|---|---|---|
| P002 | T | EXACT | Date lisible : 17/05/2017, David Y., Director (ledger : « date non relevée »). |
| P018 | T | EXACT | Texte exact, mais RÔLE FAUX : la carte Capterra dit « HR Liasion » (Ruby C., 13/12/2018), pas « dirigeant ». |
| P032 | T | EXACT |  |
| P033 | T | EXACT |  |
| P034 | T | EXACT |  |
| P045 | T | EXACT |  |
| P054 | T | EXACT |  |
| P056 | T | EXACT |  |
| P057 | T | EXACT |  |
| P062 | T | EXACT |  |
| P075 | T | EXACT |  |
| P087 | T | EXACT |  |
| P090 | T | EXACT |  |
| P096 | T | EXACT |  |
| P102 | T | EXACT |  |
| P110 | T | EXACT |  |
| P126 | T | EXACT |  |
| P132 | T | EXACT |  |
| P148 | T | EXACT |  |
| P154 | C | PROCHE | Recompte du jour : 218 avis 2026, moyenne 1,44, 170 à 1★ (ledger : 214 / 1,43 / 168). Les flux gb, au, fr ont rendu 0 avis : en pratique US + CA. « sans accueil » (colonne implique) n’est pas mesuré. |
| P157 | C | PROCHE | Recompte us/gb/au/ca/fr : 507 avis Connecteam (une page US en 403), 12 citent dark mode (ledger : 10 sur 445). Le total « 15 sur 2 238 » n’a pas été recalculé. |
| P160 | T | EXACT |  |

## C-commerciaux-crm.md
22 preuves : EXACT 21, PROCHE 1, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0.

Origine : T = tirage, C = chiffre cité par un motif, W = WebFetch.

| id | origine | verdict | note |
|---|---|---|---|
| C-002 | T | EXACT |  |
| C-018 | T | EXACT |  |
| C-032 | T | EXACT |  |
| C-033 | T | EXACT |  |
| C-034 | T | EXACT |  |
| C-045 | T | EXACT |  |
| C-054 | T | EXACT |  |
| C-056 | T | EXACT |  |
| C-057 | T | EXACT |  |
| C-062 | T | EXACT |  |
| C-075 | T | EXACT |  |
| C-087 | T | EXACT |  |
| C-090 | T | EXACT | Sous « like best » d’un avis noté 1/5 titré « Très déçu » : l’éloge est suivi d’un rejet ; le dire. |
| C-096 | T | EXACT |  |
| C-102 | T | EXACT |  |
| C-110 | T | EXACT |  |
| C-126 | T | EXACT |  |
| C-132 | T,C | EXACT | Le 60 % vient d’une enquête Gartner citée par Capterra ; N et année de l’enquête non donnés dans le passage. |
| C-133 | C | EXACT | Gartner cité par Capterra (note [1]) ; méthode non ouverte. |
| C-137 | C | EXACT | PORTÉE : le passage est le résumé de la seule fiche Pipedrive (« Pipedrive … 123 evaluations »), pas des CRM en général. |
| C-148 | T | EXACT |  |
| C-160 | T | PROCHE | Recompte (9 CRM, pages 1-7, Sellsy 1-3, 1 181 avis) : 89 « détesté » / 19 « aimé » (ledger : 97 / 19 sur 1 386). Même ordre de grandeur ; jeu de pages différent. |

## D-motifs-mesures.md
43 preuves : EXACT 36, PROCHE 7, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0.

Origine : T = tirage, C = chiffre cité par un motif, W = WebFetch.

| id | origine | verdict | note |
|---|---|---|---|
| D02 | T,C | EXACT |  |
| D06 | C | EXACT |  |
| D08 | C | EXACT |  |
| D101 | T | EXACT |  |
| D102 | T | EXACT |  |
| D104 | C | EXACT |  |
| D107 | C | EXACT |  |
| D108 | C | EXACT |  |
| D109 | C | EXACT |  |
| D110 | T | EXACT |  |
| D111 | C | EXACT |  |
| D117 | C | EXACT | Données 2023. Le même graphique donne 33 à 40 % pour les tours courts, contre 72-74 % en 2025 : définitions non comparables. |
| D119 | C | EXACT | « 5 éléments complétés en moyenne » n’est pas une longueur de liste recommandée (la colonne implique le suggère). |
| D12 | C,W | PROCHE | WebFetch. Réel : « Only **249 of 1,332 players (~19%)** who start the tutorial reach the final `captain` step. » (~19 %, pas « about 19% »). |
| D123 | C | EXACT | Page datée du 30/07/2019 dans ses métadonnées (ledger : « année non affichée ») : donnée ancienne. |
| D124 | C | EXACT | Le 19,2 % est le taux moyen de complétion de CHECKLIST du rapport Userpilot sur 547 entreprises (vu sur la page D126) ; « benchmark 2025 » et « onboarding » sont douteux. |
| D126 | T | EXACT | N = 547 confirmé. |
| D13 | C,W | PROCHE | WebFetch. Résumé français du tableau ; chiffres confirmés (1 332 → 778, 58 %). |
| D14 | C,W | PROCHE | WebFetch. Résumé français ; chiffres confirmés (592 → 345). Cette perte au MILIEU égale celle de la 1re étape : contredit le motif D-4 « la première décide ». |
| D15 | W | PROCHE | WebFetch. Phrase incompréhensible (« un chiffre à un bas pourcentage à deux chiffres ») ; le tableau montre 26 → 19 % avec 0 à 2 points perdus par étape. |
| D16 | W | PROCHE | WebFetch. 1re citation confirmée ; la 2de (65 % → 71,4 %) rendue en paraphrase. L’issue dit « Each step has only 3 to 5 players, so this may be noise ». |
| D18 | T,W | EXACT | WebFetch ; aucun effectif donné. |
| D21 | W | PROCHE | WebFetch. Réel : « Launch with a short checklist of three to five items maximum — long checklists are abandoned before they start. » (déjà signalé « pas mot pour mot »). |
| D22 | W | PROCHE | WebFetch. Réel : « Jimo customers using behavioral triggers and step-level analytics have seen activation rates improve by over 50% … » ; le ledger ôte « Jimo customers » : auto-promotion d’éditeur généralisée. |
| D23 | W | EXACT | WebFetch ; note de recherche IA sur GitHub reprenant un blog : source très faible. |
| D32 | T | EXACT |  |
| D33 | T | EXACT |  |
| D34 | T | EXACT |  |
| D40 | T | EXACT |  |
| D45 | T | EXACT |  |
| D54 | T | EXACT |  |
| D56 | T | EXACT |  |
| D57 | T | EXACT |  |
| D62 | T | EXACT |  |
| D70 | W | EXACT |  |
| D71 | W | EXACT |  |
| D75 | T | EXACT |  |
| D86 | C | EXACT |  |
| D87 | T,C | EXACT |  |
| D88 | C | EXACT |  |
| D90 | T | EXACT |  |
| D96 | T | EXACT |  |
| D97 | T | EXACT |  |

## E-science-apprentissage.md
42 preuves : EXACT 42, PROCHE 0, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0.

Origine : T = tirage, C = chiffre cité par un motif, W = WebFetch.

| id | origine | verdict | note |
|---|---|---|---|
| C04 | T | EXACT |  |
| C07 | T | EXACT |  |
| E01 | T | EXACT |  |
| E09 | T | EXACT |  |
| E16 | T | EXACT |  |
| E17 | T | EXACT |  |
| E23 | T | EXACT |  |
| E29 | T | EXACT |  |
| E31 | T | EXACT |  |
| E38 | T | EXACT |  |
| E44 | T | EXACT |  |
| E45 | T | EXACT |  |
| E48 | T | EXACT |  |
| E51 | T | EXACT |  |
| E55 | T | EXACT |  |
| R01 | C | EXACT |  |
| R02 | C | EXACT |  |
| R03 | C | EXACT |  |
| R06 | C | EXACT |  |
| R09 | T | EXACT | Fiche ERIC : 43 articles, 55 études, 181 effets confirmés. |
| R11 | T,C | EXACT |  |
| R12 | C | EXACT |  |
| R17 | C | EXACT |  |
| R19 | C | EXACT |  |
| R27 | C | EXACT |  |
| R28 | C | EXACT |  |
| R31 | C | EXACT |  |
| R32 | C | EXACT |  |
| R33 | C | EXACT |  |
| R34 | C | EXACT |  |
| R35 | C | EXACT |  |
| R36 | C | EXACT |  |
| R38 | C | EXACT | Population surtout de jeunes infirmières (18-30 ans), 5 études, certitude faible. |
| R41 | C | EXACT |  |
| R42 | T,C | EXACT |  |
| R43 | C | EXACT |  |
| R44 | C | EXACT |  |
| R47 | C | EXACT |  |
| R48 | T,C | EXACT |  |
| R49 | T,C | EXACT |  |
| R50 | C | EXACT |  |
| R51 | C | EXACT |  |

## G-cote-directeur.md
22 preuves : EXACT 21, PROCHE 1, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0.

Origine : T = tirage, C = chiffre cité par un motif, W = WebFetch.

| id | origine | verdict | note |
|---|---|---|---|
| G002 | T | EXACT |  |
| G018 | T | EXACT |  |
| G032 | T | EXACT |  |
| G033 | T | EXACT |  |
| G034 | T | EXACT |  |
| G040 | T | EXACT |  |
| G045 | T | EXACT |  |
| G054 | T | EXACT |  |
| G056 | T | EXACT |  |
| G057 | T | EXACT |  |
| G062 | T | EXACT |  |
| G075 | T | EXACT |  |
| G087 | T | EXACT |  |
| G090 | T | EXACT |  |
| G096 | T | EXACT |  |
| G097 | T | EXACT |  |
| G101 | T | EXACT |  |
| G102 | T | EXACT |  |
| G110 | T | EXACT |  |
| G126 | T | EXACT |  |
| G127 | C | PROCHE | Recompte sur les 511 avis (21 pages) : 71 avec mon motif (ledger : 62). Sur 20 correspondances tirées au hasard, environ 6 parlent d’apparence : le reste est « looking », « looks good », format d’export, recherche, etc. NE PAS s’en servir comme mesure de beauté. |
| G128 | C | EXACT | Recompte : 31 / 511. Mot-clé seul : ne dit pas que ce sont des reproches sur le suivi. |

## Phrases de « Résumé » / « Motifs » qui disent PLUS que leurs preuves
Jugement sur le texte des lignes citées (colonnes « texte » et « qui ») ; les lignes hors tirage n'ont pas été rouvertes, sauf C-051.

### A-forums-erp.md
1. « détestés par-dessus tout : pop-ups et tutoriels qui reviennent » — aucun classement mesuré. Corriger : « plainte fréquente et vive sur les forums lus ».
2. Motif 1 « vaut pour : Commercial, Technicien » — les preuves viennent de marchands Shopify et de praticiens ERP ; aucun technicien. Corriger : « utilisateurs de bureau ; extrapolation au Technicien ».
3. Motif 5 « Apprendre en faisant, sur des données d'essai » — A060 et A043 parlent d'explorer/jouer, pas de données d'essai ; seul A101 parle d'une base de test.
4. Motif 14 « écrans par tâche, rapides, hors ligne » — « hors ligne » ne repose que sur A108, affirmation d'un vendeur de module mobile ; A089 parle de sections longues à trouver.

### B-techniciens-terrain.md
5. Motif 1 « attente d'un accueil de quelques minutes à deux jours au plus » — ce sont des éloges de facilité (souvent de patrons), pas des attentes exprimées. Corriger : « des clients disent que leurs équipes s'en sortent en une démonstration à deux jours ».
6. Motif 4 « N'afficher que le rôle ; révéler le reste plus tard » — aucune des cinq lignes (P017, P062, P083, P084, P140) ne parle de filtrage par rôle. Corriger : « trop de fonctions affichées submerge ».
7. Motif 8 et Résumé « mini-tutoriel à chaque nouveauté » — les preuves portent sur une REFONTE (ServiceTitan, Jobber), pas sur chaque nouvelle fonction, et P154 ne mesure pas l'absence d'accueil. Corriger : « une refonte sans guidage est rejetée ».
8. Motif 14 « plutôt qu'en cours » — P022, P037, P043 disent « facile à prendre en main » ; aucune ne compare à un cours.
9. Motif 16 « accueil rejouable » — P124 demande de refaire une séance de formation en fin d'année, pas un accueil rejouable dans l'application.

### C-commerciaux-crm.md
10. Motif 19 et « checklist déclarée à un seul endroit » — FAUSSE ATTRIBUTION : C-051 parle de la checklist d'intégration des CLIENTS de l'auteur, dans les workflows Freshsales (page rouverte : « reaching our clients », « group of five small-office clients »). Retirer C-051 du motif.
11. Motif 10 « On apprend en pratiquant, pas en regardant » — C-054 dit qu'il aurait « probably » dû regarder les webinaires ; C-055 cite la pratique ET les vidéos. Corriger : « il faut de la pratique, vidéos en appui ».
12. Motif 11 « LE geste à enseigner en premier » — les preuves disent que rappels et prochaine action sont appréciés, rien sur l'ordre d'apprentissage. Marquer comme inférence.
13. Motif 3 « montrer seulement le rôle, révéler ensuite » (et « divulgation progressive » au Résumé) — les preuves disent « trop d'options » ; la solution est une inférence de la lane.
14. Motif 1 « sans cours » — C-004 (« within a day of training ») et C-137 (« a few hours of basic training ») impliquent une formation courte ; C-137 ne vaut que pour Pipedrive.

### D-motifs-mesures.md
15. Motif 16 « Un tutoriel en cartes n'aide pas et complique la perception (…) Tous » — une étude, 70 participants, 4 applications iPhone simples ; réussite et temps sans différence significative, difficulté perçue p=0,047. Corriger : « sur des applis mobiles simples ».
16. Motif 4 « la première décide » — D14 montre qu'une étape du milieu perd autant (~42 %) que la première ; données d'un seul jeu. Corriger : « une étape obscure, où qu'elle soit, casse le parcours ».
17. Motif 13 « Technicien : sur téléphone, seul, hors réseau (D75-D77) » — D77 (« no issues learning the app ») ne dit rien du téléphone isolé ni du réseau.
18. Motif 3 « Liste de démarrage courte et libre » — « courte » repose sur D21 (blog d'éditeur paraphrasé par une note IA).

### E-science-apprentissage.md
19. Résumé « Détesté : (…) M02 » — M02 (50 % sautent l'accueil) mesure le saut, pas la détestation.
20. Motif 8 « Deux chemins selon l'aisance » — les preuves disent que les besoins diffèrent ; la solution « deux chemins » est une inférence.

### G-cote-directeur.md
21. Résumé « confirmation … validation par le responsable » — la validation par le responsable repose sur un seul avis (G051), comme le motif 12 le reconnaît.
22. Résumé « la beauté est demandée, mais passe après le gain de temps (G107) » — citation d'UN fondateur. Corriger : « un utilisateur au moins la fait passer après ».
23. Motif 22 appuyé sur G127 — le comptage est surtout du bruit de mots-clés (voir table) ; retirer G127.
24. Motif 1 et Résumé « le patron ne veut ni rédiger ni configurer » — les lignes viennent d'utilisateurs/RH d'entreprises plus grandes, pas de patrons de ~10 personnes ; inférence.


## Taux d’erreur (sur les preuves vérifiées)
- Vérifiées : 179. EXACT 168, PROCHE 11, INTROUVABLE 0, PAGE ILLISIBLE 0, FAUX 0.
- Citations inventées ou introuvables : 0 / 179.
- Écart de formulation ou de recompte (PROCHE) : 11 / 179 = 6.1 %.
- Problème de fond (rôle faux, portée élargie, chiffre bruité, phrase illisible) : 6 / 179 = 3.4 % (P018, C-137, D15, D22, D124, G127).
- Hors ce décompte : C-051 (texte exact, sujet détourné), trouvé en relisant les motifs ; 24 phrases de synthèse à corriger.

## Non vérifié
- Les preuves hors tirage (ni chiffre cité, ni WebFetch) : non rouvertes.
- Colonne « qui » : contrôlée par script sur les lignes du tirage seulement (dates App Store, HN, Discourse ; cartes Capterra) ; pas sur les forums Odoo, Shopify, Zoho.
- Totaux « 2 238 avis / 16 applications » (B) et C-161 à C-163 : non recalculés.
- Recherche E : articles complets non lus.
- WebSearch utilisé : 0 / 3.
