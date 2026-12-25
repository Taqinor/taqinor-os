# Rejeu final du lot 4 : P1 à P7, cinq profils, six points, huit points

Date du semis : 25/12/2026. Pile `chl5`, écran 5261, serveur 8051. Commit servi : 5a71bb799a (lu dans `code-courant`).
Horloge du navigateur figée à 09:30, heure du Maroc (UTC+0 depuis le 20/09/2026) ; celle du serveur est réelle.
Règle : PASS seulement si chaque geste réussit sans erreur inattendue ET si l'écran dit vrai.

**Bilan : 4 parcours sur 7 en PASS, 3 en FAIL (P1, P3, P4). Les cinq profils sont en PASS. Les huit points sont OK, avec une question à trancher sur le coût vu du Directeur.**
Les trois FAIL viennent de ce que l'écran affirme, pas de gestes qui échouent.

## Parcours

| Parcours | Verdict | Preuve |
|---|---|---|
| P1 Directeur, liste et fiche | FAIL | Filtres, recherches, trois vues, sept onglets, note et Échap passent sans 4xx (`P1.json`, `P1b.json`). Mais « Ce que voit le client » du chantier 70 omet une visite que le client lit (défaut 1). L'aperçu est juste sur 68, 69, 73, 74, 75, 80. Aperçu du 70 joué avec le Responsable |
| P2 Droits des profils | PASS | Tableau suivant |
| P3 Mêmes chiffres partout | FAIL | Dates, équipes, « jour 2 sur 4 », 96/222 et À encaisser concordaient au moment du parcours (`P3-textes.json`). Mais Matériel dit à la fois « 96 / 222 posés » et « À charger demain : 216 panneaux » (défaut 2). Après la clôture du 82, À encaisser ne concorde plus (défaut 3) |
| P4 Journée du technicien | FAIL | Tous les gestes jouables réussissent et tiennent après rechargement, sans 4xx (`P4.json`, `P4-bureau.json`). Mais Ma journée demande de charger 216 panneaux quand 96 sont déjà posés (défaut 2). Sur le toit s'arrête à Sécurité (signature interdite) |
| P5 Pages publiques | PASS | 69, 70, 73, 74, 75, 80 : aucun prix. Lien faux : « Ce lien n'est plus valide » (`P5.json`, `P5-jeton-faux-2.png`) |
| P6 Réception et réserves | PASS | Réserve ajoutée, modifiée, levée, retirée ; état gardé après rechargement (`P6d.json`, `P6e.json`, `P6f.json`) |
| P7 Passage d'étape | PASS | Responsable : saut refusé en clair, 409 au serveur, statut inchangé. Directeur : passe-outre avec motif, tracé au fil (`P7-responsable.json`, `P7-directeur.json`). La clôture jouée en plus donne le défaut 3 |

## Cinq profils (P2)

| Profil | Verdict | Vu |
|---|---|---|
| Responsable | PASS | Tous les écrans, montants de vente visibles, aucun 4xx inattendu (`P2-responsable.json`) |
| Technicien | PASS | Aucun montant à l'écran ni dans les réponses ; actes à montants fermés (`P2-technicien.json`, `P2-tech-actes.json`) |
| Commercial | PASS | « Aucun chantier issu de vos devis », « Chantier introuvable », refus en clair, aucun montant à l'écran (`P2-commercial.json`, `P2x-commercial.json`) |
| Admin Ventes | PASS | Tous les écrans, aucun bouton refusé ensuite (`P2-adminventes.json`) |
| Directeur | PASS | Aucun 4xx. Lit seul un « Coût prévu » : voir point 7 (`P2-directeur.json`) |

## Les six points

| N° | Verdict | Preuve |
|---|---|---|
| 1 Pack de remise | OK | Admin Ventes : pas de bouton sur 73 et 75, et le serveur refuse. `PT1-adminventes.json` |
| 2 Position après la fin | OK | Ma journée rouverte : aucun envoi, aucun 409, aucune erreur de console. `P4-24`, `P4-25`, `P4.json` |
| 3 Même compte de numéros | OK, un écran non jouable | 96/222 sur la fiche 73 (onglet Matériel), Ma journée, Fin de journée, Aujourd'hui, Matériel. `SOLDT-materiel-73.png`, `P4-bureau-02`. Sur le toit : le compte est derrière la signature des consignes |
| 4 Corbeille | OK | Fenêtre de l'application ; Garder garde, Supprimer dit « Photo supprimée. ». Seules mes photos touchées. `P4-17` à `P4-19`, `FIN-tech.json` |
| 5 Compte rendu client | OK | Intervention 3 : ouvrir « Consommé » sans valider n'ajoute rien à la page ni au PDF ; les quantités validées apparaissent ensuite. `PT5.json`, `PT5v.json` |
| 6 Montants | OK, une question | Technicien : aucun. Commercial : aucun à l'écran ; `prix_vente` du catalogue dans une réponse du serveur. Coût du Directeur : point 7 |

## Les huit points

| N° | Verdict | Preuve |
|---|---|---|
| 1 Durée dite au client, 80 | OK | « Une personne, pendant une journée » dans l'aperçu et chez le client, pose d'un jour au planning. `AP-client-80.png` |
| 2 Documents dans l'aperçu, 68 | OK | Avant tout lien : « Devis signé, Sur la page du client » ; la page montre ce seul document. `AP-avant-68.png`, `AP-client-68.png` |
| 3 Date passée | OK | « Le mardi 22 décembre est passé : choisissez aujourd'hui ou un jour à venir. » Aucun nom de champ. `PT7p-refus-date-passee.png` |
| 4 Historique | OK | Interventions 3, 4, 7, 12, 16 : libellés en clair, aucun code. `HIST-responsable.json`, `HIST-technicien.json` |
| 5 Service hors du stock | OK | « Sortiront du stock : aucun article » ; le service n'est cité nulle part. `PT5v-05-Bureau-valide-3.png`. Mot du message final : défaut 6 |
| 6 Journée terminée | OK | Rentrée partout, 09:51 partout, arrivée 08:12 partout. `HEURES-*.json`, `DERN-*.json` |
| 7 Aucun prix d'achat | OK pour tous sauf le Directeur, à trancher | Recherche de « prix_achat », « achat », « marge » dans les réponses : rien pour les quatre autres profils ni le client (seuls des réglages sans prix portent ces mots). Le Directeur lit « Coût prévu 544 560 DH · dépensé à ce jour 544 560 DH (vous seul le voyez) » sur le 73, et reçoit `prix_achat` et `marge_pct`. La règle écrite dit « pour personne ». `montants.json`, `P2-directeur-03-Fiche-73.png` |
| 8 Directeur jamais bloqué | OK | Passe-outre offert et tracé ; Responsable refusé en clair. `P7x-directeur.json`, `P7x-responsable.json` |

## Défauts, du plus grave au moins grave

1. **Moyen. « Ce que voit le client » omet une visite.** Fiche 70 (Riad Fassi), Responsable. Attendu : le même texte que la page du client, puisque l'aperçu se dit « telle que le client la lit ». Vu : la page du client dit « Passage prévu lundi 28 décembre. », l'aperçu ne le dit pas, avant comme après la création du lien. Rejoué. Même famille que PC5-04 du lot 3, dite réglée pour 75 et 77. `AP-client-70.png`, `AP-apres-70.png`, `AP-textes.json`
2. **Moyen. La liste de chargement redemande tout le matériel.** Matériel (Responsable, Technicien) et Ma journée (Technicien), chantier 73. Attendu : ce qui reste à emporter pour le jour 3. Vu : « À charger demain matin : 216 panneaux, 6 onduleurs… », soit tout le devis, alors que le même écran dit « 96 / 222 posés ». La liste s'imprime. `P4-bureau-02-Bureau-Matériel.png`, `SOLDT-charger.png`, `FIN-tech-02-*.png`
3. **Moyen. Clôturer un chantier impayé se fait sans avertir, et l'acompte sort de « À encaisser ».** Chantier 82, Directeur, Réceptionné puis Clôturé. Attendu : un avertissement « rien n'est encaissé », et un total qui garde tout le dû. Vu : la fenêtre dit seulement que le chantier sera verrouillé ; la fiche garde Encaissé 0 DH, Reste 45 000 DH, « 30 % d'acompte, à facturer ». Dans Aujourd'hui, le détail ne liste plus que livraison 27 000 et solde 4 500 : l'acompte de 13 500 a disparu. Le total (1 375 420) dépasse aussi de 31 500 la somme des colonnes de Chantiers (1 343 920), car Clôturé n'affiche aucun montant. `P7x-directeur-05`, `SOLD.json`, `SOLD-82.png`, `ENC-03-Colonnes.png`
4. **Moyen. « Consommé » est prérempli avec le total du chantier, pour un jour sur quatre.** Intervention 3 (24/12), Responsable. Attendu : les quantités du jour, ou un champ vide. Vu : 216 panneaux préremplis ; validés tels quels, définitivement, le client lit « Panneau mono 550W 216 » posés le 24/12, quand 96 sont posés. L'écran invite bien à corriger, et je n'ai pas corrigé : c'est ce que donnerait un clic trop rapide. `PT5v-05-Bureau-valide-3.png`, `PT5v-client-3-valide.png`
5. **Mineur. « Documents 0 » sur la fiche 73** quand la page du client du même chantier propose devis signé, reçu et compte rendu. Responsable. `SOLD.json`, `P5-public-73.png`
6. **Mineur. « Consommation validée — stock mis à jour »** alors que la fenêtre vient de dire qu'aucun article ne sort. Responsable, intervention 3. `PT5v-05-Bureau-valide-3.png`
7. **Mineur. Chantier clôturé : « Prochaine action : À renseigner ».** Fiche 82, Responsable. Attendu : rien à faire, ou l'encaissement. `SOLD-82.png`

À vérifier :
- Fiche 80 : la frise dit « Installé, prévu 30 déc. » pour une pose d'un jour le 29.
- Page client du 75 : un seul reçu (« Reçu de l'acompte ») alors que 56 700 DH, soit plus que l'acompte, sont encaissés.
- Une adresse de suivi mal formée (que j'ai inventée) montre la page 404 de l'ERP avec son menu à un visiteur sans compte (`P5-jeton-faux-1.png`). Un vrai lien au jeton faux est bien traité.
- Le défaut 3 n'a été joué que sur le 82 ; je ne sais pas à quelle étape (Réceptionné ou Clôturé) l'acompte sort du total.

## Bon, à ne pas casser

- Déplacement de pose en tout ou rien ; congé et date passée refusés en clair ; message au client proposé, jamais envoyé seul.
- Passe-outre du Directeur avec motif, tracé étape par étape.
- Fin de journée et heures identiques sur tous les écrans.
- Aucun montant pour le Technicien, le Commercial et le client.

## Non joué, et pourquoi

- Signatures (consignes, client, PV) : interdites. D'où Sur le toit au-delà de Sécurité, et une réserve après PV signé.
- Envoi vers l'extérieur (WhatsApp, courriel) : interdit.
- Commercial avec un chantier à lui : absent du semis.
- « Consommé » de l'intervention 12 : non joué par moi, un autre compte de la pile l'a validé pendant mon passage.

## Écritures laissées en base

- 73 : note du Directeur « Rejeu lot 4 final : note du Directeur, sans suite. » ; mot pour demain ; journée de l'intervention 4 terminée (retour 09:51) et ses positions ; « Repérage du toit » décochée puis recochée ; photo `rejeu4b-nettoye.jpg` ; demande de matériel 30 (serre-câbles × 10) ; consommation de l'intervention 3 validée, définitive. Ajoutés puis supprimés : numéro REJEU-LOT4B-0001, photos `rejeu4b-essai.jpg` et `rejeu4b-garder.jpg`.
- 82 : passé outre jusqu'à **Clôturé, où il reste** (parc installé, pack de remise, dates du 25/12). La fenêtre de Réceptionné annonçait le départ de l'enquête de satisfaction et de la proposition de contrat SAV, et je l'ai confirmée. Le fil n'en montre aucun envoi ; je ne peux pas prouver depuis l'écran qu'aucun n'a été préparé.
- 79 : passé à Planifié puis ramené à Signé ; date de commande du matériel 25/12 laissée.
- 75 : quatre réserves d'essai (4 à 7) retirées avec motif ; lignes d'historique.
- 69 : pose déplacée au 30 et 31, puis remise au 29 et 30 (vérifié) ; lignes d'historique.
- Liens client ouverts pour 68, 69, 70, 73, 74, 75, 80 et le compte rendu de l'intervention 3 ; aucun envoyé.
- Pas de moi : photo `p0.jpg` sur l'intervention 4 (09:16), photos et consommation de l'intervention 12 (09:41). Quelqu'un d'autre utilisait la pile.
