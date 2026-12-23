# Rejeu direct du lot 2 Chantiers (pile chl5, sha 09294b97f)

Joué le 22/12/2026 sur http://127.0.0.1:5261 (API 8051), navigateur figé au 21/12/2026 10:30 Africa/Casablanca,
Chromium sans tête, un navigateur à la fois. Détail des défauts : `constats.txt`. Traces : `p1.json` à `p7.json`.
Captures clés : `captures/`. Verdicts machine : `resultats.json`.

Artefact de l'instrument : le serveur calcule avec sa vraie date (22/12) et le navigateur est figé au 21/12. Les retards
« 1 jour » (Idrissi) et « 3 jours » (Kasbah), Aujourd'hui sur l'intervention du 22 et « à l'instant » sur le fil viennent
de ce décalage. Ils ne sont pas comptés comme défauts.

## Parcours

| Parcours | Profil | Verdict | Raison |
|---|---|---|---|
| P1 | rev_directeur 1440 | FAIL | Filtres, « Tous », recherche, vues, note persistée, aperçu client et Échap tiennent, sans erreur. Mais « Date et équipe : demo_admin » (R1), et Villa Idrissi est « prête à poser 4/4 » sans équipe (R2). |
| P2 | responsable, technicien, commercial, admin ventes | FAIL | Aucun montant chez le technicien ; contrat et quitus fermés ; pas d'appels SAV chez l'Admin Ventes. Mais un 403 se cache sous une liste vide qui invite à créer (R4), et le technicien voit deux cartes Livraison (R7). |
| P3 | rev_responsable | FAIL | Le conflit Riad Fassi est bien sous « À régler maintenant ». Mais la case du Planning déborde (R3), Omar Tazi n'est pas cohérent d'un écran à l'autre (R5), et la fiche 72 a trois dates de pose sans « Replanifier » (R6). |
| P4 | rev_technicien 390 | FAIL | Feuilles ouvertes en place, « Il me manque » au-dessus du bouton or, « À charger demain » sur une ligne, chiffres cohérents. Mais Fin de journée fait 354 px de large sur 390 (R8). |
| P5 | sans connexion 390 | PASS | « Arrivée prévue lundi 21 décembre, entre 9 h et 10 h » ; pied « votre installateur » ; aucun montant ; un lien faux donne une page propre. |
| P6 | rev_responsable tablette 1180x820 | PASS | Réserve ajoutée, persistée, levée après confirmation, « Levée » persistée. « Remis au client 1 sur 6 prêt ». |
| P7 | rev_responsable puis rev_directeur | NON JOUABLE | Aucune étape n'est configurée (POST avancer-etape renvoie 409 « Aucune étape configurée »). La fiche n'offre aucune commande d'étape, ni au Responsable ni au Directeur. |

## Tâches du lot 2

| Tâche | Verdict | Preuve |
|---|---|---|
| ACHT1414 | PASS | Fin de journée : « relevés aujourd'hui 97, au total 97 sur 222 », égal à Ma journée. |
| ACHT1416 | PASS | « Check-list du jour : 6 sur 11 », comme Ma journée et la carte Aujourd'hui. |
| ACHT1424 | PASS | La pastille Matériel de Riad Fassi égale l'écran Matériel. |
| ACHT1425 | PASS | « Prêts à poser 2 » dans la liste comme dans Aujourd'hui (le contenu de la règle est contesté par R2). |
| ACHT1431 | PASS | « Pose prévue le » renvoie à l'intervention, qui fait foi (fiche 73). |
| ACHT1440 | PASS | À 390 px : Par étape défile en travers (1660 px dans 345), la page reste à 390. |
| ACHT1441 | PASS | Légende « Glisser » absente pour le technicien, présente pour le responsable. |
| ACHT1442 | PASS | Réception à 390 px : « Ajouter » reste dans la carte. |
| ACHT1443 | PASS | Recherche d'Aujourd'hui tient dans 390 px. |
| ACHT1445 | PASS (écrans) | Fiche, réception et contrats écrivent « Omar Tazi », « Youssef Bennani », « Omar Chraibi ». PDF non ouverts. |
| ACHT1447 | PASS | Admin Ventes sur les fiches 69 et 81 : ni 403 ni erreur console. |
| ACHT1430 | FAIL | La ligne seule « Hamza Chef » est bien au Planning, mais « demo_admin » apparaît dans « Date et équipe » (R1). |
| ACHT1446 | FAIL | Le technicien voit deux cartes LIV-202612-0002 (R7). |
| ACHT1434 | FAIL | L'API argent du chantier 68 sert encore « Acompte 96.00 » (R9). L'écran ne montre pas le montant. |
| ACHT1410 | NON JOUABLE | `suivi_par` absent du détail ; la page publique dit « Bonjour » sans prénom. |
| ACHT1413 | NON JOUABLE | Aucune vignette visible dans le fil de la fiche 73 (V3). |
| ACHT1421 | NON JOUABLE | Aucune demande d'achat sur la pile. |
| ACHT1423 | NON JOUABLE | Il manque un chantier posé par une équipe puis visité par une autre. |
| ACHT1433 | NON JOUABLE | GED du technicien vide (« Aucun dossier »). |
| ACHT1444 | NON JOUABLE | « Terminer la journée » non cliqué (horloge décalée, intervention réelle). |
| ACHT1448 | NON JOUABLE | Aucun BL signé à distance (signer un acte est interdit). |
| ACHT1991 | NON JOUABLE | L'API argent ne sert pas `type` ; le nombre de requêtes n'est pas mesurable à l'écran. |
| ACHT1992 | NON JOUABLE | Les routes de rapport chantier renvoient 404 ; le cockpit n'a pas été identifié. |

## Défauts (du plus grave au moins grave)

- **R2 (S2)** : Villa Idrissi est « Prêt à poser 4/4 » et la ligne « Date et équipe » est cochée, sans aucune équipe. Le chantier est compté dans « Prêts à poser ».
- **R5 (S2)** : Omar Tazi (signé, acompte non reçu) est posé au Planning, mais Matériel dit « équipe à choisir, attend l'acompte » et la liste dit « tout va bien ». Il manque le jour 2 sur 2.
- **R4 (S2)** : Demandes d'achat, pour le commercial et l'Admin Ventes : l'entrée est au menu, mais l'écran est une liste vide « Créez une réquisition » posée sur un 403.
- **R1 (S2)** : « Date et équipe : … · demo_admin », un identifiant de connexion à la place de l'équipe (fiches 69 et 68).
- **R7 (S2)** : deux cartes « Livraison du matériel » identiques chez le technicien (ACHT1446).
- **R9 (S3)** : l'API sert un acompte à 96 DH qui ne vient pas de l'échéancier (chantier démo 68, ACHT1434). L'écran ne le montre pas.
- **R6 (S3)** : la fiche Kasbah porte trois dates de pose (24 déc., « Installé prévu 19 déc. », fil 21 déc.), et « Replanifier la pose » n'existe nulle part.
- **R3 (S3)** : Planning : la case du conflit du mercredi 23 déborde ; « Aucun chantier » est imprimé par-dessus la carte Riad Fassi.
- **R8 (S3)** : Fin de journée à 390 px laisse une bande vide de 36 px à droite.
- **À vérifier** (V1 à V6 dans `constats.txt`) :
  - le bouton « Planifier Villa Idrissi » est peut-être recouvert ;
  - une prestation apparaît dans « Il me manque » ;
  - vignettes ;
  - « Émettre » chez le technicien ;
  - identifiants de connexion dans Interventions et Historique ;
  - toasts empilés.

## Non joué

- P7 : gel et passer outre (pas d'étape configurée).
- Glisser une pose au Planning (aucune carte n'est déplaçable), et planifier Villa Idrissi.
- Cocher une case de check-list, saisir un numéro de série (champ non trouvé par le script), « Terminer la journée ».
- PDF ouverts.
- Signatures (interdites).

## Écritures laissées sur la pile chl5

- Note au fil du chantier 69 : « Rejeu L2 direct : note de test du relecteur (à ignorer) ».
- Réserve sur le chantier 75 : « Rejeu L2 direct : réserve de test (à lever) », à l'état « Levée ».
- Aucune étape changée : le POST de saut a été refusé (409) et le chantier 79 est resté « signe ».
