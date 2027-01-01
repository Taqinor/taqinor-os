# Rejeu I — 01/01/2027 — ACHT1940 et ACHT2025

Pile http://127.0.0.1:5261, horloge du navigateur figée au 01/01/2027 10:30. Aucune écriture (toute requête autre que GET était bloquée, hors connexion ; aucune n'a été tentée). Aucun 4xx/5xx, aucune erreur de console sur les écrans joués.

## Point 1 — ACHT1940 : PASS pour la ville connue, lu le 02/01 ; le 03/01 demandé n'est pas observable ; ville inconnue vue seulement sur des jours passés
Le 03/01/2027 est un dimanche : la semaine affiche « lun. 28 au sam. 2 », et l'API sert les mêmes six jours. De plus, le Planning place les interventions, pas la date de pose prévue du chantier (03/01) : CHT-202612-0002 (Youssef Bennani, Marrakech) est aux 01/01 et 02/01, CHT-202612-0003 (Riad Fassi, Zzville) aux 30/12 et 31/12.

| Compte | Écran | Largeur | Attendu | Lu mot pour mot | Verdict |
|---|---|---|---|---|---|
| rev_responsable | Planning semaine, 03/01 | 1440, 390 | ciel et température | jour absent de la grille | non observable |
| rev_responsable | sam. 02/01 (Marrakech seul) | 1440, 390 | ciel, température, lu à la ville | « Soleil · 20° * », légende « * météo de la ville » ; bulle « Marrakech : Soleil · 20°. Température la plus haute du jour. Aucun risque annoncé (météo de la ville) » | PASS |
| rev_responsable | ven. 01/01 (Berrechid et Marrakech) | 1440 | idem | visible : « Soleil · 17° · B… * » ; bulle seulement : « Marrakech : Brouillard · 18° » | PASS, avec le constat I-1 |
| rev_responsable | ven. 01/01 | 390 | idem | « Soleil · 17° · Berrechid, +1 * » ; toucher n'ouvre rien | PASS, avec le constat I-1 |
| rev_responsable | 30/12 et 31/12 (Zzville) | 1440, 390 | rien d'inventé | case météo vide ; jours passés, vides pour toutes les villes : preuve faible | rien d'inventé |
| rev_responsable | comparaison API `?debut=2026-12-28` | - | identique | `ciels` : 01/01 Berrechid soleil 17, 01/01 Marrakech brouillard 18, 02/01 Marrakech soleil 20, tous `source: ville` ; `par_ville` : 69, 72, 80 le 01/01 et 69 le 02/01 ; rien pour le chantier 70 | PASS |
| rev_technicien | Planning semaine | 1440, 390 | météo non servie | aucune ligne météo ; `meteo: null` | constaté |

Captures : p1-resp-1440-plein.png, p1-resp-390-02-jour-03-01.png, p1-tech-1440-plein.png, p1-tech-390-plein.png, p1b-01-semaine-suivante.png, p1b-02-mois.png.

### Constat I-1 (faible) — deux villes le même jour : le ciel de la seconde est caché
Ven. 01/01, Youssef Bennani est à Marrakech (Brouillard · 18°) mais le jour montre « Soleil · 17° ». À 1440 le nom de ville est coupé (« B… ») et Marrakech n'est que dans la bulle de survol ; à 390, toucher la case ne change rien (p1c-390-01-toucher-ciel-1er.png).

### À vérifier (simulé, pas le produit tel quel)
- Horloge du navigateur reculée au 29/12, données du serveur inchangées : les jours de Zzville (30 et 31/12) disent « Position à renseigner » à 1440, « Météo inconnue pour 1 chantier » à 390. Aucun ciel inventé (p1c-1440-02, p1c-390-horloge-29-12-b).
- Réponse modifiée dans le navigateur pour mettre Zzville le même jour que Marrakech (02/01) : le « Soleil · 20° » de Marrakech disparaît, le jour dit seulement « Position à saisir » (1440) ou « Inconnue (1) » (390). C'est le cas que le semis voulait créer le 03/01. À trancher : une ville inconnue efface-t-elle le ciel connu du jour ? (p1c-1440-03, p1c-390-03)

## Point 2 — ACHT2025 : PASS
rev_directeur et rev_responsable, /portail/administration, six onglets, 1440 et 390. Mêmes valeurs pour les deux comptes et les deux largeurs.

| Tableau | Attendu | Lu mot pour mot | Verdict |
|---|---|---|---|
| Comptes d'accès | nom du client | « Omar Tazi », « Karim Alaoui » | PASS |
| Acceptations de devis | référence | « DEV-DEMO-0001 », signataire « ZP Signataire — test » | PASS |
| Paiements de facture | référence | « FAC-DEMO-0001 », référence « ZP-TEST-0101 » | PASS |
| Documents client | nom ; absent = tiret | « Omar Tazi », Lead « — », Fichier « — », GED « — » | PASS |
| Jalons de chantier | nom et référence | « Omar Tazi (CHT-202612-0001) », « Youssef Bennani (CHT-202612-0002) »… (18 lignes) | PASS |
| Demandes de ticket | nom et référence | « Omar Tazi », « Omar Tazi (CHT-202612-0001) » | PASS |

- « # » suivi de chiffres : aucune occurrence dans le texte des six tableaux, les libellés d'accessibilité et les éditions ouvertes (« Corriger » sur les 6 premiers jalons, « Prendre en charge », « Refuser »), pour les deux comptes et les deux largeurs. Listes « Client » et « Statut » : des noms, aucun numéro. Les six fichiers « Exporter » (directeur, 1440 ; 500 premiers caractères lus) : noms et références.
- « null », « undefined » : aucun. Absent = « — » (une date de jalon atteint absente = « à renseigner »).
- Captures : p2-<compte>-<largeur>-0N-onglet-*.png, p2-*-edition-*.png, p2-*-liste-*.png.

### À vérifier
- Fiche disparue : aucune dans les données. Simulée dans le navigateur (noms nuls) : « — » dans les six tableaux (p2b-*.png).
- Demande déjà liée à un ticket : aucune dans les données. Simulée sans référence : « Voir le ticket SAV », sans numéro. L'édition « Modifier le ticket lié » n'a pas été ouverte.
- « Prendre en charge » demande de taper « N° ticket » dans un champ numérique : non joué (écriture), je ne sais pas si c'est un numéro que l'équipe peut lire sur la fiche du ticket.

## Fuites
Aucun « prix d'achat » ni « marge » dans les textes lus des deux écrans, ni dans la réponse du Planning.

Dans les réponses du serveur pendant le parcours « Portail client » : pour rev_directeur seulement, `/stock/produits/` sert les champs `prix_achat` et `marge` (rien n'en paraît à l'écran). Pour rev_responsable, aucun de ces champs n'est servi. À vérifier : je n'ai pas contrôlé si le directeur a le droit de voir les prix d'achat.
