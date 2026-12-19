# L5 Chantiers, lot 1 : découpe en tâches v3

Groupe ACHT. Les tâches sont dans `docs/plans/PLAN_AUDIT_CHANTIERS.md`, sauf la garde ACHT1990, qui est dans `docs/plans/PLAN_AUDIT_TRANSVERSE.md` parce qu'elle a deux propriétaires : chantiers et deploy.

## 1. Blocs d'ids

| Bloc | Ids | État |
|---|---|---|
| M0 : gel K10 et sept contrats | ACHT990, ACHT991 | cochées ; DONE LOG renseigné (commits 50fb0173 et 4350647b) |
| M1 serveur de la fiche : retard, prochaine action, argent, fil | ACHT1000 à ACHT1003 | à construire dans ce lot |
| M1 coque : jetons v2, rail, bandeau, frise, Prochaine action | ACHT1100 à ACHT1104 | à construire dans ce lot |
| M2 fiche | ACHT1190 (spec maquettes), ACHT1200 à ACHT1205 | à construire dans ce lot |
| M3 serveur des écrans | ACHT1300, 1310, 1320, 1330, 1340, 1360, 1370 | écrites, non construites |
| M3 écrans | ACHT1301, 1311, 1321, 1331, 1341, 1350, 1361, 1371, 1380 | écrites, non construites |
| Décisions GATED (D-CHL5-1 à 5) | ACHT1900 à ACHT1904 | en attente de Reda |
| Garde : a11y et e2e, plus les listes de la CI | ACHT1990 (TRANSVERSE) | écrite |
| Acceptation | ACHT1999 | après ACHT1205 |

## 2. Ce que la fiche actuelle offre et où cela va (I2 §3)

Aucune ligne n'est supprimée. Les 7 onglets restent montés tels quels sous « Tout le détail » (ACHT1205). Les blocs neufs s'ajoutent au-dessus.

| Élément actuel (`InstallationDetail.jsx`) | Destination |
|---|---|
| Titre « Chantier — référence » et pastille « Annulé » | BandeauChantier (ACHT1102), en tête de FicheChantier (ACHT1200) |
| Bandeau d'alertes `ChantierAlerts` (annulé et « Réactiver », action impossible, devis modifié, nomenclature absente) | conservé dans FicheChantier sous le bandeau (ACHT1200) ; le retard serveur s'y ajoute (ACHT1000) |
| « Prochaine action », calculée côté client par `actionSuivante` | bloc ProchaineAction (ACHT1104), servi par le serveur (ACHT1001) ; l'ancien calcul reste dans Tout le détail |
| Barre de 7 onglets | « Tout le détail » (ACHT1205), avec des puces d'accès direct à chaque onglet |
| Aperçu, « Prêt à poser ? » (`ResumeApprovisionnement`) | bloc PretAPoser (ACHT1202) ; l'original reste dans Aperçu |
| Aperçu, « Liens » `OwnerChain` et ses 3 boutons | bloc ClientChantier (ACHT1204) ; l'original reste dans Aperçu |
| Aperçu, `CalepinageRetenuCard`, `VisiteChantierBloc`, « Autour de ce chantier » | Tout le détail, onglet Aperçu (inchangé) |
| Aperçu, « Chantier » : 22 champs, liste Statut, motifs | Tout le détail, onglet Aperçu (inchangé) ; contact, téléphone et adresse sont aussi lus par ClientChantier (ACHT1204) |
| Aperçu, « Dossier réglementaire (loi 82-21) » | Tout le détail, onglet Aperçu (inchangé) |
| Jalons, `ChantierGateTimeline` (avancer, recette, réserves, pack de remise) | FriseEtapes (ACHT1103) en lecture, d'après statuses.js ; l'avance par gate reste dans Tout le détail, onglet Jalons |
| Jalons, Checklist d'exécution, Mise en service, réception définitive | Tout le détail, onglet Jalons (inchangé) |
| Matériel & BC, `ChantierApprovisionnement` et Équipements | Tout le détail, onglet Matériel (inchangé) ; le résumé va dans PretAPoser (ACHT1202) |
| Photos, `ChantierPhotos` | Tout le détail, onglet Photos (inchangé) ; les dernières photos apparaissent dans FilChantier (ACHT1201) |
| Interventions, formulaire, récurrences, tickets SAV | Tout le détail, onglet Interventions (inchangé) ; les événements apparaissent dans FilChantier (ACHT1201) |
| Documents après-vente (8 PDF) et Historique avec note | Tout le détail, onglet Documents (inchangé) ; le journal alimente FilChantier (ACHT1003, ACHT1201) |
| Contrats, `ContratsChantier` (4 actes, signature WhatsApp) | Tout le détail, onglet Contrats (inchangé) |
| Argent du chantier : absent aujourd'hui | bloc ArgentChantier (ACHT1203) ; route `argent` (ACHT1002) : rien pour le technicien, le coût seulement pour le Directeur (`passe_outre_directeur` et `prix_achat_voir`) |

## 3. Lanes proposées pour ce lot

Ces trois lanes ne partagent aucun fichier. L'ordre vient des `@after`.

| Lane | Tâches, dans l'ordre | Modèle | `@after` hors de la lane |
|---|---|---|---|
| chantiers/serveur-fiche | ACHT1000 → 1001 → 1002 → 1003 | sonnet ; opus pour ACHT1002 (AUTH) | aucun : part en premier |
| chantiers/coque-v2 | ACHT1100, ACHT1190, puis 1101 → 1102 → 1103 → 1104 | opus | 1101, 1102 et 1103 après ACHT1000 ; 1104 après ACHT1001 |
| chantiers/fiche-v2 | ACHT1200 → 1201 → 1202 → 1203 → 1204 → 1205 | opus | 1200 après 1000 à 1003, 1104 et 1190 |

- ACHT1100 et ACHT1190 démarrent en parallèle de ACHT1000.
- La fiche démarre quand les deux autres lanes sont closes.

`plan_lanes.py` fusionne quand même tout en une seule lane, ce qui déclenche l'alerte « Oversized ». Deux causes :

1. **Les fichiers mur partagés avec des tâches anciennes encore ouvertes.**
   - `views/installation.py` est partagé avec APOD16.
   - `InstallationDetail.jsx` est partagé avec APOD11 et APOD12, et APOD12 est liée aux tâches ACTR des contrats.
   - Ne lancez donc pas APOD11, APOD12 ou APOD16 en même temps que ACHT1002 ou la lane fiche.
2. **Les tâches M3, non construites ici**, qui touchent `module.config.jsx`, `installationsApi.js` et `BandeauChantier.jsx`.

Aucune tâche ACHT n'est refusée. Les 6 refus restants (APOD10, APOD17, ACTR45, ACTR46, ACTR47, ACTR71) existaient déjà avant ce lot.

## 4. Choix pris seul

1. **Fiche : le tiroir est gardé, en plein écran.**
   - FicheChantier est en haut, et les 7 onglets restent dessous dans « Tout le détail ».
   - Raisons : 47 fichiers citent `chantiers?id=`, 14 specs e2e vérifient le dialogue, et 3 utilisent `#ch-…`. Aucun lien n'est cassé.
2. **ACHT1000 ne touche pas `selectors.py`.**
   - Avec ce fichier, la tâche deviendrait productrice PACT11 et ferait refuser les écrans APOD et ACTR encore ouverts.
   - Le repointage de `reports_chantier.py::chantiers_en_retard` vers la règle serveur, avec le ré-export par `apps/installations/selectors.py`, est donc à ajouter plus tard, comme tâche d'analyse séparée.
   - Tant que cette tâche n'est pas faite, la liste et Pilotage ne lisent pas encore la même fonction.
3. **Règle de retard** : la fin prévue (`date_pose_fin_prevue`, sinon `date_pose_prevue`) est passée, le statut est avant Installé, et le chantier n'est pas annulé. Le serveur compte les jours. C'est le choix de l'orchestrateur, que Reda doit confirmer, et il est réversible.
4. **Numérotation CSS** : `styles/chantiers/60-jetons-v2.css` à `71-reception.css`. Le maximum actuel est 58.
5. **Le rail** est posé par un enrobage de `module.config.jsx`. « Plus » garde toutes les entrées actuelles du menu, et les routes restent servies.
6. **La garde ACHT1990** est placée dans TRANSVERSE : `ci.yml` appartient à deploy.
7. **Attribution** : le BRIEF demande « Claude Fable 5.2 », mais l'attribution reçue de l'orchestrateur, qui est celle utilisée pour les commits, dit « Claude Opus 5.5 ».
