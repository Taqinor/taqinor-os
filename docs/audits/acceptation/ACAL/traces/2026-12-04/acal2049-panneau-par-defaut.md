# ACAL2049 — panneau par défaut (D-ACAL-169) : rejeu en direct du 03-04/12/2026

Rejeu sur la pile privée de revue (copie anonymisée de la production, jamais la production), reconstruite sur le
commit `27d1db741` de `dev-lot9`, par un relecteur neuf qui pilote le navigateur à 1440 × 900 avec le compte
`anon_admin`. Chaque phrase ci-dessous est celle LUE à l'écran. Quatrième rejeu du lot : les trois premiers
(27/11 sur `dc47434cf`, 27/11 sur `3ece2b7c4`, 03/12 sur `f2e76e3a2`) ont chacun donné lieu à une lane de correction.

## État de la pile

- Panneau par défaut désigné : produit 1165 « Panneau Canadien Solar 715W » (source « désigné »), du début à la fin.
- Fiches du stock lues : 715 W Isc 22,30 A ; 710 W Isc 18,59 A (Imp 17,59 A) ; Huawei 5 kW et Deye 5 kW : Isc maxi par
  entrée MPPT 22,0 A.
- Conséquence sur CETTE pile : le 715 W désigné ne se raccorde pas aux onduleurs résidentiels (22,3 A pour 22,0 A) ;
  le devis automatique garde donc la règle d'aujourd'hui (710 W) et le DIT. À faire vérifier par le fondateur :
  22,30 A ressemble à la ligne « gain bifacial 20 % » de la fiche constructeur (face avant ≈ 18,64 A).

## Étapes jouées (tâche ACAL2049)

| Étape | Verdict | Ce qui a été vu |
|---|---|---|
| P9.1 | PASS | Le stock montre le panneau désigné : l'API du stock rend `{produit_id: 1165, nom: « Panneau Canadien Solar 715W », source: « designe »}` avant et après chaque geste ; fiche et pastille « Par défaut » vues dans la liste des modules. |
| P9.2 | PASS | Devis automatique neuf (lead « Rejeu4-L9 T1 », devis 660, DEV-202612-0003) : « Sans batterie : 4,97 kWc · 39 900 MAD TTC · Avec batterie : 5,68 kWc · 54 500 MAD TTC », lignes sur le produit 1070 (× 7 et × 8, soit 7 et 8 × 710 W). L'alerte dit pourquoi le défaut n'est pas pris, mot pour mot la phrase de P9.3. Même phrase sur un second lead (1288). |
| P9.3 | PASS | Nouveau pan sur un lead QUI A un devis (calepinage 39) : le 710 W du devis est sélectionné, « 16 panneaux · 11,36 kWc », et la liste dit : « Module du devis : Panneau Canadien Solar 710W. Le panneau par défaut (Panneau Canadien Solar 715W) n'est pas retenu : son courant (22,3 A) dépasse ce qu'une entrée de l'onduleur « Onduleur réseau Huawei 5kW Monophasé » accepte (22,0 A). Pour en sortir : choisir un autre panneau par défaut ou un autre onduleur. » (6 lignes, non coupée, rien par-dessus). Les chiffres concordent avec les fiches du stock. |
| P9.4 | PASS | Nouveau pan sur un lead SANS devis (calepinage 40) : le 715 W par défaut est posé, « 16 panneaux · 11,44 kWc » (16 × 715 W). Stable : 4 ouvertures sur 4 au rejeu du 03/12 (`f2e76e3a2`), revu ici. |
| P9.5 | PASS | Rien d'enregistré n'est recalculé : calepinages 36 et 37 enregistrés avant, rouverts — même panneau, mêmes chaînes, pose identique côté serveur avant et après (2 893 et 3 460 octets). Le devis du lead est inchangé après l'enregistrement d'un calepinage (lignes et total relus avant / après, 3 passes). |

Non rejoué sur CE commit, vu au rejeu du 27/11 sur `3ece2b7c4` (chemin du stock non modifié depuis) : un panneau par
défaut inutilisable (archivé) est nommé avec sa raison sur la ligne du stock, le générateur et le devis automatique ;
une désignation refusée dit son motif une seule fois, sous le bouton, sans toast en double.

## Écarts constatés, HORS des clauses d'ACAL2049 — tous sur l'étape Électrique du calepinage

1. **Corrigé après ce rejeu (lane `lot9/rejeu-4-onduleur`), à relire en direct.** Sans onduleur choisi, « Raccorder
   automatiquement » disait « La fiche de l'onduleur est incomplète… » suivi du fragment « onduleur non désigné —
   désignez-le dans l'onglet Matériel électrique » : cause fausse (aucun onduleur n'est choisi), onglet inexistant
   sous ce nom, lien vers des fiches qui ne montrent que le panneau.
2. **Reste ouvert (tâche du lot 10).** Une passe sur quatre : après avoir créé le toit puis ouvert et refermé la liste
   des modules, l'atelier ne se sait pas « modifié » ; le raccordement n'enregistre donc pas d'abord et répond « Aucun
   panneau posé sur ce calepinage… » alors que 16 panneaux sont dessinés ; au rechargement, le toit est perdu sans
   avertissement. Les trois autres passes enregistrent d'abord et forment 2 chaînes.
3. **Reste ouvert (lot 10).** La bulle des chaînes commence par « 2,27 pour 1,35 au plus (règle du devis) » sans dire
   de quelle grandeur il s'agit ; avec le Deye la phrase du courant et ce ratio sont collés sans ponctuation.
4. **Reste ouvert (lot 10).** « Courant des panneaux » affiche 17,6 A pour le 710 W (son Imp) et 22,3 A pour le
   715 W (son Isc), sous le même libellé.
5. **Reste ouvert (lot 10).** La phrase de P9.3 nomme le Huawei (onduleur de l'option sans batterie du devis) alors
   que l'étape Électrique du même calepinage propose le Deye ; sur le calepinage 37, le menu Onduleur affiche
   « — à désigner — » alors que l'en-tête dit « 1 onduleur 5 kW ».
6. **Non joué.** Un calepinage ENREGISTRÉ sans aucun panneau n'a pas pu être obtenu (créer le toit pose 16 panneaux,
   « Retirer un panneau » s'arrête au dernier).

Erreurs de console et requêtes en erreur pendant le rejeu : seulement les deux connues — 403 de la carte (clé factice
de la pile) et 404 sur `ventes/conception/<lead>/` à l'ouverture d'un lead neuf (corrigé au lot 10).

## Objets créés sur la pile

Leads 1286 à 1291 (« Rejeu4-L9 … »), devis 660 à 662 (DEV-202612-0003 à 0005), calepinages 39 à 44.

Résultats bruts et captures : dossier de travail de la session (`lot9-rejeu4/results.json`, 54 captures), non versés
au dépôt (copie anonymisée de la production).
