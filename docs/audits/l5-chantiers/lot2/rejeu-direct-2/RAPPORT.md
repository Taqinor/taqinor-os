# Chantiers L5, lot 2, rejeu direct n°2 (pile chl5, sha annoncé a7d14b3c3, 22/12/2026)

Relecteur neuf ; rien n'a été cru sur parole, tout a été rejoué dans le navigateur (scripts Playwright, captures regardées).
Détail et preuves : `constats.txt` ; traces JSON : `traces/` ; captures : `captures/` ; synthèse machine : `resultats.json`.
Décalage d'un jour (serveur 22/12, données 21/12) : artefact de l'instrument, non compté.

## Parcours

| Parcours | Verdict | Raison |
|---|---|---|
| P1 Directeur, liste, filtres, fiche, note, aperçu client | FAIL | Tout fonctionne ; R1 persiste (demo_admin / « par un membre de l'équipe ») |
| P2 Rôles et droits | FAIL | R4, R7, V6 corrigés ; R1 côté technicien ; N2 |
| P3 Responsable, planning, planifier / replanifier | FAIL | R3, V1, R6 corrigés ; R5 persiste ; N3, N4 |
| P4 Technicien 390 px, sécurité, check-list, série | FAIL | R8 corrigé ; R1 et V2 persistent |
| P5 Suivi public client | PASS | Ni identifiant ni montant interne ; jeton inconnu propre |
| P6 Réception, réserve ajoutée puis levée | PASS | Persisté et relu ; rien signé |
| P7 Gel des étapes | FAIL | Refus clair, aucune requête, PATCH -> 409, statut inchangé ; mais pas de « passer outre » pour le Directeur (N1) |

## Reprises et vérifications

| Id | Verdict | Trace |
|---|---|---|
| R1 | PERSISTE | fil fiche 69/79 « par demo_admin · par un membre de l'équipe », check-list « par rev_technicien » (captures p1_*, p4b_*, p9b_directeur_menu79) |
| R2 | CORRIGÉ | p1_fiche71 |
| R3 | CORRIGÉ | Planning sem. 21 déc., aucun débordement (p3_*) |
| R4 | CORRIGÉ | commercial : pas de menu, accès refusé (reste un GET 403 et un toast en double) |
| R5 | PERSISTE | liste : Omar Tazi 28/12 « un membre de l'équipe » ; fiche / Matériel / Planning : Lun 21 Hamza Chef |
| R6 | CORRIGÉ | Replanifier : bouton, dialogue, Annuler sans écriture (p8_responsable_replanifier_annule) |
| R7 | CORRIGÉ | p2_technicien_contrats69 |
| R8 | CORRIGÉ | fin de journée 390 = 390 px |
| R9 | NOTÉ | API argent chantier 68 : Acompte 96.00 (pas vu à l'écran) |
| V1 | CORRIGÉ | Planifier Villa Idrissi : ouvert puis fermé, 0 écriture |
| V2 | PERSISTE | « Installation et mise en service » proposé dans « Il me manque » |
| V3 | NON JOUABLE | fiche 73 : 0 photo (à vérifier : Ma journée dit 6 photos prises) |
| V4 | non compté | — |
| V5 | CORRIGÉ (Interventions) | Historique : voir R1 |
| V6 | CORRIGÉ | un seul message sur la réception |

## Nouveaux défauts

- N1 [S2] Directeur : refus du glisser sans « passer outre » ni dialogue commun ; le menu « Autres actions » de la fiche n'en offre pas non plus.
- N3 [S2] Hôtel Al Kasbah : trois dates de pose selon l'écran ; le dialogue Replanifier part de la mauvaise (16/12).
- N4 [S2] Liste, colonne Technicien : « un membre de l'équipe » pour 9 chantiers sur 13, y compris ceux qui n'ont pas d'équipe.
- N2 [S3] Page « introuvable ou pas d'accès » sans aucune sortie.
- N5 [S3] Aujourd'hui, technicien à 390 px : la recherche recouvre la carte de date, « Tout est à jour » déborde.

## Pas joué

Vues Kanban et Calendrier (boutons seulement en vue Liste, non atteints) ; vignettes photos (aucune photo sur la pile) ; « Demandes d'achat » côté technicien (colonne MONTANT ESTIMÉ, sans donnée : à vérifier).

## Écritures laissées sur chl5

Note sur le chantier 69 « Rejeu L2 direct n°2 : note de test du relecteur (à ignorer) » ; case « Coffret DC » cochée (chantier 73, intervention 4) ;
n° de série REVUE-L2B-OND-0003 (Onduleur réseau 10kW, id 98) ; réserve « Rejeu L2 direct n°2 : réserve de test (à lever) » sur la réception 75, levée ;
case EPI cochée puis décochée (remise en l'état) ; appareils enregistrés lors des connexions. Rien signé, rien envoyé, rien supprimé.
