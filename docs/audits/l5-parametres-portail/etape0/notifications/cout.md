# Notifications : coût des gestes courants (base de départ)

Instrument 127.0.0.1:5261, données de démo, 01/01/2027. Temps mesurés dans un navigateur sans écran, sur une base presque vide : à prendre comme un plancher. Mesures : `p26.json`, `p1.json`, `p13.json`, `p14.json`, `arrivee.json`. La pastille se rafraîchit environ toutes les 30 s.

## Tâches

| # | Tâche | Clics | Saisies | Écrans | Attente mesurée | Où l'on hésite |
|---|---|---|---|---|---|---|
| 1 | Voir ce qu'il y a de nouveau | 1 | 0 | panneau | 0,05 à 0,14 s | titres sans nom ni date |
| 2 | Ouvrir la fiche depuis une notification de lead | 2 | 0 | panneau, fiche | 1,4 s (ordinateur), 1,1 s (téléphone) | deux lignes identiques ; sur téléphone « Régler » au milieu de la ligne |
| 3 | Marquer une ligne lue | 2 | 0 | panneau | pastille à jour après 12,2 s (non lu : 23,3 s) | on croit que ça n'a pas marché |
| 4 | Tout marquer lu (annulable) | 2 (3 avec Annuler) | 0 | panneau | pastille en retard, comme en 3 | idem |
| 5 | Ouvrir ses préférences | 2 | 0 | 1 page | 0,86 à 0,93 s | aucune |
| 6 | Couper un type précis (ex. lead assigné) | 3 | 0 | 1 page | enregistrement muet | trouver la ligne parmi 124 : jusqu'à 6,3 écrans (ordinateur), 11,4 (téléphone), sans recherche |
| 7 | Couper une famille (ex. les 4 « Tâches : ») | 2 + 4 par canal (14 pour In-app, Email, Push) | 0 | 1 page | non mesuré | aucun groupe ; repérer chaque ligne |
| 8 | Activer le push de l'appareil | 2 + 1, tout en bas de la page | 0 | 1 page | refus immédiat (navigateur sans écran) | la colonne Push semble déjà active |

## Être prévenu d'un geste d'un collègue

| Geste réel | Destinataire | Résultat | Délai |
|---|---|---|---|
| Lead assigné (directeur) | commercial | « Nouveau lead assigné », bon lien | 1,7 s côté serveur, 17,9 s à la pastille |
| Même geste, préférence In-app coupée | commercial | rien (voulu) | |
| Ticket SAV assigné | technicien | rien | après 50 s, puis environ 7 min |
| Activité « À faire » assignée sur un lead | technicien | rien | après 60 s, puis quelques minutes |
| « @rev_technicien » dans une note de lead | technicien | rien | après 40 s, puis environ 3 min |
| Devis DEV-DEMO-0002 accepté (responsable) | directeur, commercial, technicien | rien | 60 s |
| Même acceptation | la responsable elle-même | « Nouveau chantier assigné — CHT-202701-0002 » | moins de 60 s (non chronométré) |

## Par rôle

| Rôle | Pastille à l'arrivée | Lignes vues | Sur son travail | Ouvrir la cloche | Ouvrir les préférences |
|---|---|---|---|---|---|
| Directeur | 3 | 5 + 2 « Financier » | 3 | 0,06 s | 0,88 s |
| Responsable | 2 | 3 | 0 | 0,08 s | 0,86 s |
| Commercial (ordinateur / téléphone) | 1 / 1 | 2 | 1 | 0,14 / 0,08 s | 0,86 / 0,90 s |
| Technicien (ordinateur / téléphone) | 0 / 0 | 2 | 0 | 0,05 / 0,07 s | 0,93 / 0,88 s |

Toutes les préférences : 124 lignes et 497 interrupteurs, identiques pour les quatre rôles.

## Une ligne sur la beauté, par écran
- Cloche ordinateur : sobre et lisible, mais étroite (320 px) et pauvre en information.
- Cloche téléphone : bonne feuille basse, grands onglets.
- Préférences ordinateur : un mur d'interrupteurs.
- Préférences téléphone : cassé visuellement (ovales, colonne coupée).
