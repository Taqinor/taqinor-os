# Rejeu de sortie L5 Chantiers — relecteur neuf (sortie7)

Pile `chl5`, commit 51fbb9b14c, semis du 26/12/2026. Navigateur daté 26/12 10:30 ; heures du serveur réelles.
Captures : `sortie7/cap/`. Scripts et relevés : `sortie7/scripts/`.

## Verdict
P1 à P7 et les cinq profils passent dans le module Chantiers. Aucun défaut bloquant ni majeur vu.
Une clause n'est pas tenue à la lettre : le technicien lit un montant sur le tableau de bord général (hors module, point 6).
Trois défauts mineurs, deux dans le module, un en dehors.

## Parcours
| Parcours | Verdict | Preuve |
|---|---|---|
| P1 | PASS | liste, filtres, recherche, Liste/Carte, fiche 73 et ses 7 onglets, « Ce que voit le client » + Échap, note gardée après rechargement (P1-*, P1b-*, P7d-01) |
| P2 | PASS | cinq profils (P2-<profil>-*, TEC-*, REG-*) |
| P3 | PASS | Aujourd'hui, Matériel, Planning, fiche disent la même chose sur 7 chantiers (P3-*). Aujourd'hui « 64, dont 1 en retard » = liste « Tous 64, En retard 1 » au même moment |
| P4 | PASS hors signature | intervention 4, 390 px, sans géolocalisation (Q4-*, R4-*, R73-*). Voir « Non jouable » : photo |
| P5 | PASS | page publique iv 4, 7, 31 ; faux jeton « Ce lien n'est plus valide » (P5-*) |
| P6 | PASS hors signature | réserve ajoutée, levée, conservée ; « Remis au client » avec raisons (P6-*) |
| P7 | PASS | saut refusé au responsable (phrase à l'écran, 409), passe-outre du Directeur avec motif, tracé au fil (P7r, P7d, P7e) |

## Profils
- Directeur PASS ; seul à lire « Coût prévu · dépensé (vous seul le voyez) ».
- Responsable PASS.
- Technicien PASS dans Chantiers ; réserve D3 (hors module).
- Commercial PASS : ses 2 chantiers seulement, aucun montant, Réglages refusés (403). Le commercial n'a pas été vu sur `/dashboard`.
- Admin des ventes PASS.

## Six points
1. OK. Réponse retardée de 6 s puis 14 s : « Données gardées de 09:30 » pendant l'attente, disparaît dès la réponse.
2. OK. « 2 équipes sur 3 » comme au Planning ; après la fin de journée « 1 sur 3 · Karim : sans chantier · Hamza : rentrée ».
3. OK. iv 31 : « Arrivée déclarée à 16:44. L'intervention reste « À préparer » : le chargement n'est pas confirmé. » + « Confirmer le chargement », gardé après rechargement. Le bouton ouvre la préparation ; je n'ai pas confirmé le chargement (Q3-*).
4. OK. Phrase « réservées à l'équipe du chantier… », aucune demande de photo ; « Émettre tout de suite » éteint avec sa raison ; pas de « Paramétrage des kits » (ADM-*, ADF-02).
5. OK. « … un autre chantier occupe la même équipe ce jour-là » (R5-01) ; fiche 69 « Anas Poseur aussi sur un autre chantier » (Q5B-01).
6. PARTIEL, DÉFAUT hors module (D3). Tenu dans tout Chantiers et dans les deux PDF ouverts par le technicien (BL et PV de Atlas : seul chiffre en DH, le capital social de l'en-tête légal). Non tenu sur `/dashboard`.

## Défauts
- **D1 — Mineur — Réception de « ZV Gel — test » (122).** Geste : passe-outre vers Installé, puis ouvrir la réception. Lu : « pose : à renseigner » en tête (P6-06), alors que le fil dit « Date de pose réelle : samedi 26 décembre ». Attendu : la même date.
- **D2 — Mineur — Technicien, fiche 69 puis Planning.** Geste : fiche Bennani, « Prochaine action : Régler le conflit au planning » (« Conflit mercredi »), puis Planning semaine du 28. Lu : un seul conflit, lundi 28 ; Bennani, mercredi 30, sans marque (Q5B-01, Q5B-02). Attendu : le conflit de mercredi dit aussi au Planning, même sans nommer l'autre chantier. Atténuation : la fiche précise « À faire par le responsable du chantier ».
- **D3 — Mineur, hors module Chantiers — Technicien, `/dashboard`.** Geste : ouvrir le tableau de bord général (seule entrée de son menu). Lu : « 1 560 103 MAD facturés ce mois — données de démonstration », et « Chiffre d'affaires mensuel … 0 MAD » (PT5-01). Attendu : aucun montant pour un technicien. D'après un commentaire du code, la phrase n'existe que pour la société de démonstration : lu, pas vérifié sur une autre société. Si la clause « aucun montant » vaut pour tout le produit, à reclasser par le coordinateur.

## Non jouable (interdictions), et non vérifié
- Photos du technicien (ajout, suppression, photo « chantier nettoyé ») : exigent la signature des consignes de sécurité, interdite. Les boutons sont éteints avec la raison « Photo possible une fois la sécurité signée. »
- Signatures (client, réception, sécurité), clôture, envois externes, arrivée géolocalisée.
- Brouillon de facture de l'Admin des ventes : dialogue ouvert, non validé.
- Non vérifiés : rapport client « Consommé », chantier 82, points 11 et 13 de REJEU4g.
- Écarté : « Générer le pack de remise » offert au technicien sur 73. Le serveur sert ce droit à vrai pour 73 et à faux pour 122, et le bouton suit ce droit. Non cliqué.

## À ne pas casser
Passe-outre avec motif, raisons des boutons éteints, « Ma journée » / « Sur le toit » / « Fin de journée », page publique, accord des écrans.

## Laissé sur la pile
- Clients 2690 à 2692 ; devis DEV-202612-0002 à 0004 (acceptés).
- Chantiers 122 « ZV Gel » (Installé, stock sorti, iv 48), 123 « ZV Terrain » (iv 31, arrivée 16:44, chargement non confirmé), 124 « ZV Conflit » (iv 32, 30/12).
- Chantier 73 / intervention 4 (permis par P4) : « Coffret DC » coché, série ZV-OND-0001, demande DA-202612-0001 soumise, mot pour demain, journée terminée 16:50.
- Liens client des interventions 4, 7, 9, 31 lus (peut-être créés par cette lecture).
