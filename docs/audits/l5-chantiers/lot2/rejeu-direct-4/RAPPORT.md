# Rejeu direct n° 4 — lot 2 Chantiers (pile chl5, sha 2fa710fde)

Instrument : front http://127.0.0.1:5261, API http://127.0.0.1:8051. Le serveur compte au 22/12 (date réelle). P3 et la première partie de P4 ont tourné avec l'horloge du navigateur figée au 21/12 à 10:30 (date de la donnée). ACHT1413, ACHT1444, les constats NEUF-B et NEUF-C, et la promenade de régression ont tourné à l'horloge réelle, pour que le navigateur et le serveur parlent du même jour. Le détail est dans `constats.txt` ; les preuves dans `traces/` et `captures/`.

## Parcours

| Parcours | Verdict | Oracles en échec | Trace |
|---|---|---|---|
| P3 responsable 1440 (Aujourd'hui / Matériel / Planning) | PASS | aucun | traces/p3*.json |
| P4 technicien 390x844 | FAIL | 2 et 3 (409 sur « Terminer la journée », NEUF-C) ; 10 (compteurs de check-list, NEUF-B) | traces/p4*.json, a1444b.json |

## Défauts du rejeu n° 3 repris

| Défaut | Verdict | Vu à l'écran |
|---|---|---|
| Kasbah en retard (N3-RESTE) | CORRIGÉ | « À l'heure » ; pose le 24 déc. ; absente de « à régler » |
| Matériel sans date pour Kasbah (NEUF-5) | CORRIGÉ | « Déjà sur le chantier — pose 24 déc. » |
| Fin de pose : frise ≠ Planning (NEUF-6) | CORRIGÉ | « Installé prévu 25 déc. » = « Jour 4 sur 4 », ven. 25 |
| « Il me manque » propose la prestation (V2) | CORRIGÉ | 6 articles de matériel, plus de « Installation et mise en service » |
| ACHT1443, outils hors de la carte à 390 | CORRIGÉ | outils y 104,9–148,9 dans la carte y 67,4–158,9 |
| Demandes d'achat, deux navigations (NEUF-3) | CORRIGÉ | 390 : barre du haut + barre du bas ; 1440 : un seul rail |
| Le bandeau Matériel ne dit pas ce qu'il compte (NEUF-4) | CORRIGÉ | « 2 jours où une pose commence : 0 au matériel complet et 2 avec un manque » |
| Glisser de Signé sur Installé | CORRIGÉ | Installé `data-depot="refuse"` et pas allumée ; la voisine prend le style ; refus clair ; aucune écriture ; statut `signe` |
| Identifiant de connexion dans le choix du technicien | CORRIGÉ | « Youssef · homonyme 1 sur 2 » ; 0 `demo_tech` ou `rev_` |

## Tâches

| Tâche | Verdict | Trace |
|---|---|---|
| ACHT1413 : photo ajoutée depuis la fiche, vignette dans le fil | PASS | traces/r5.json, r5_r.json ; captures/a1413_fil_apres.png |
| ACHT1443 : outils dans la carte d'en-tête à 390 | PASS | traces/p4a_r.json ; captures/p4_aujourdhui_entete.png |
| ACHT1444 : arrivée, puis « Terminer la journée », puis « Rentré au dépôt » | PASS, avec le défaut NEUF-C | traces/a1444b*.json, r1_r.json ; captures/a1444_resp_aujourdhui.png |
| ACHT1992 : mêmes chantiers en retard sur la liste, Aujourd'hui et le rapport | PASS (68 et 71 des trois côtés) | traces/p3c_r.json |

## Nouveaux défauts

- **S2 — NEUF-C.** Au jour 3 sur 4, « Terminer la journée » note bien le retour. Mais la requête PATCH sur l'intervention reçoit un 409 et la console affiche une erreur. L'écran montre un encadré rouge : « L'intervention n'est pas passée à « Terminée » : Photos obligatoires manquantes… ». Le bouton devient « Terminer l'intervention ».
- **S3 — NEUF-A.** Le pilotage chantiers affiche, pour Tazi (68), « Pose prévue 2026-12-28 · Retard 1 j ». Les autres écrans disent 21/12.
- **S3 — NEUF-B.** Sur Ma journée, la carte dit « Check-list du jour 2 / 11 » et la ligne « 3 points restants ». La feuille montre 8 sur 11, et le responsable voit 8 / 11.
- **S4 — NEUF-D.** Dans la vue Liste, la pastille se lit « 2pose(s)àvenir(≤7j) » : les mots sont collés à l'écran, alors que le DOM contient bien les espaces.

## À vérifier

- Avec l'horloge figée au 21, Ma journée dit « Photos du jour 6 prises ». Pourtant la feuille n'a aucune photo et le fil de 73 en compte 0. À l'horloge réelle, la carte dit « 0 prise ».
- Le fil de Bennani (69) dit « Date de pose prévue : — → 21 déc. » alors que la fiche dit « pose le 25 déc. ». Cela peut venir de la donnée de démonstration.

## Non joué

- Signer les consignes de sécurité : c'est interdit.
- « Envoyer le compte rendu au client » : c'est un message vers l'extérieur.
- Saisir un numéro de série et cocher un point de check-list : non fait, faute de temps utile. La promenade de régression a duré environ 6 minutes scriptées, au lieu des 8 demandées.

## Écritures laissées sur la pile

- Intervention 5 (Usine Atlas Plast, 22/12) : arrivée à 04:44 et retour au dépôt à 04:44. L'Équipe Hamza est donc « Rentré au dépôt » pour aujourd'hui.
- Pièce jointe 153 `photo_test.png` (carré orange de 48 px) sur le chantier 69, emplacement « Avant ». Elle apparaît dans le fil : « 1 photo ajoutée ».
- Rien d'autre : le dialogue « Il me manque » a été fermé par Annuler et le glisser a été refusé.
