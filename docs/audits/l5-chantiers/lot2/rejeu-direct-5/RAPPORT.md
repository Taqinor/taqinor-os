# Rejeu direct n° 5 — lot 2 Chantiers (pile chl5, sha 3c2b360a8)

Instrument : front http://127.0.0.1:5261, API http://127.0.0.1:8051 ; le serveur compte au 22/12. Navigateur figé au 21/12/2026 10:30 (Africa/Casablanca), sauf les passages marqués « horloge réelle » (p4a_reel, p4e). Détail : `constats.txt` ; preuves : `traces/`, `captures/`.

## Parcours

| Parcours | Verdict | Oracles en échec | Trace |
|---|---|---|---|
| P4 technicien 390x844 | FAIL | 10 (compte de check-list de la Fin de journée, R5-1) | traces/p4a*, p4b, p4c, p4d, p4e (+ _r) |

Oracles 1 à 4, 7, 8, 9 : PASS (0 4xx/5xx, 0 console.error, 0 dialogue natif, 0 prix d'achat, 0 écran cassé). 5 et 6 : NA.

## Défauts du rejeu n° 4 repris

| Défaut | Verdict | Vu à l'écran |
|---|---|---|
| NEUF-B compteurs de check-list sur Ma journée | CORRIGÉ | carte « Check-list du chantier · 6 points cochés aujourd'hui  8 / 11 » (réelle : « 2 points cochés aujourd'hui  8 / 11 »), ligne « 3 points restants », feuille 73 % (8/11), responsable « Check-list 8 / 11 ». Cocher « Câblage AC » : 9 / 11 et « 2 points restants » ; décoché : retour à 8 / 11. Reste sur la Fin de journée : R5-1 |
| NEUF-C « Terminer la journée » un jour de milieu | CORRIGÉ | intervention 4, « Jour 2 sur 4 » : POST noter 201 + POST retour 200, aucun PATCH, aucun 409, 0 console.error, aucun encadré rouge ; « Journée terminée, envoyée. » ; statut relu sur_site. La 5 affiche « Journée terminée » (désactivé), « Retour au dépôt enregistré à 04:44. » |
| NEUF-A date de pose au pilotage | CORRIGÉ | « CHT-202612-0001 · Tazi · 21/12/2026 · 1 j » |
| NEUF-D pastille aux mots collés | CORRIGÉ | capture à l'échelle 2 : « 3 pose(s) à venir (≤ 7 j) » (3 : horloge figée au 21) |
| Demandes d'achat en responsable | OK | cadre de l'ERP, titre « Demandes d'achat », tableau vide propre ; double navigation connue |

## Nouveaux défauts

- **S3 — R5-1.** Sur l'écran Fin de journée, on lit « Check-list du jour : 6 sur 11 » ou « 2 sur 11 », avec une coche verte. Or la même check-list est à 8 / 11 sur Ma journée, dans la feuille et chez le responsable. C'est la trace de NEUF-B qui reste sur cet écran.
- **S3 — R5-2.** Une fois la journée terminée, le champ « Un mot pour demain » reste modifiable. Mais rien n'envoie ce qu'on y tape (0 requête), alors que l'écran affiche « Tout est envoyé. » juste en dessous. Après rechargement, le champ est vide et le mot déjà envoyé n'apparaît plus.
- **S3 — R5-3.** Après « Terminer la journée », Ma journée affiche toujours « Prochaine intervention · jour 3 sur 4 » avec « Continuer le chantier ». Ce bouton ouvre Sur le toit, qui indique « 2 sur 5 aujourd'hui » et « Fin de journée — à venir ».
- **S4 — R5-4.** Sur la carte de Ma journée à 390 px, le compte est coupé en deux : « 8 / » sur une ligne, « 11 » sur la suivante.

## Régressions (5 min 32 s scriptées)

- **Technicien, 390 px (30 adresses).** Aucune erreur 4xx/5xx, aucune erreur de console. Aucun montant en DH, aucun prix d'achat, aucun débordement.
- **Responsable, 1440 px (27 adresses).** Aucun prix d'achat ni marge. Les montants de vente sont visibles, et ce profil y a droit.
- **Seule réponse en erreur.** Un 404 sur `?id=70`, adresse que j'ai tapée moi-même. Le chantier 70 n'existe pas dans le semis, donc ce n'est pas compté.

## Non joué

- Signer les consignes et envoyer le compte rendu au client : ces gestes sont interdits.
- Prendre une photo du jour : il n'y avait pas d'appareil photo à simuler, donc j'ai seulement ouvert la feuille.

## Écritures laissées sur la pile

- **Intervention 4.** Un retour au dépôt est enregistré (2026-12-22T04:26Z) et le statut reste sur_site. Une note a été ajoutée au fil du chantier 73 : « Un mot pour demain : Rejeu 5 : onduleur 5 relevé, câblage AC demain. ».
- **Intervention 4.** Le numéro de série REVUE-R5-OND-0005 a été ajouté (Onduleur réseau 10kW). Le compteur passe à 100/222.
- **Chantier 73.** « Câblage AC » a été coché puis décoché : l'état d'origine est rétabli, mais deux entrées restent au fil.
