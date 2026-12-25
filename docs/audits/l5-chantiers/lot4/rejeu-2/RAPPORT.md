# Rejeu 2 du lot 4 : P1 à P7, cinq profils, six points, huit points

Date du semis : 25/12/2026. Pile `chl5`, écran 5261, serveur 8051. Commit servi : b13448bbf3 (lu dans `code-courant`).
Horloge du navigateur figée à 10:30 ; celle du serveur est réelle. Une arrivée « 08:12 » suivie d'un retour « 07:28 » vient de l'instrument, pas du produit.

## Parcours

| Parcours | Verdict | Preuve |
|---|---|---|
| P1 Directeur, liste et fiche | PASS | Compteurs, recherches, trois vues, sept onglets, note gardée, aperçu client sans prix ; aucun 4xx. `P1.json`, `P1b.json`, `P1c.json` |
| P2 Droits des cinq profils | PASS | Tableau suivant |
| P3 Mêmes chiffres partout | PASS, une réserve | Dates, équipes et matériel de 69, 70, 73, 80 concordent entre écrans du bureau ; Atlas « jour 2 sur 4 », 96/222 partout. La page client du 80 dit autre chose que le bureau (défaut 1). `P3-textes.json` |
| P4 Journée du technicien | PASS pour ce qui est jouable | Check-list, numéro de série, demande de matériel, photos, fin de journée : gardés après rechargement, aucun 4xx. Sur le toit au-delà de Sécurité non joué (signature des consignes). `P4.json`, `P4-journee.json`, `P4-bureau.json` |
| P5 Pages publiques | PASS | 69, 70, 73, 74, 75, 80 : aucun prix, aucun identifiant ; lien faux : « Ce lien n'est plus valide ». `P5.json` |
| P6 Réception et réserves | PASS | Réserve ajoutée, levée, retrouvée, retirée avec motif. Rien signé. `P6b.json`, `P6c.json` |
| P7 Passage d'étape | PASS | Responsable : saut refusé en clair, statut inchangé. Directeur : passe-outre avec motif, tracé, puis retour à Signé. `P7-responsable.json`, `P7-directeur.json` |

## Cinq profils (P2)

| Profil | Verdict | Vu |
|---|---|---|
| Responsable | PASS | Toutes les actions, montants visibles, aucun 4xx |
| Technicien | PASS | Quatre chantiers (68, 69, 70, 73), aucun montant sur 25 écrans ; contrat et quitus fermés avec la raison ; BL et PV de 70 et 73 téléchargés sans montant |
| Commercial | PASS | « 0 chantier », aucun montant ; fiches 69 et 73 introuvables, autres écrans « Accès refusé » en clair. Pas de chantier à lui dans le semis |
| Admin Ventes | PASS | 15 chantiers, aucun 4xx, aucun bouton de pack |
| Directeur | PASS | Aucun 4xx. Seul à lire « Coût prévu 544 560 DH · dépensé à ce jour 544 560 DH (vous seul le voyez) » sur le 73 : un coût total, ni prix d'achat par article ni marge. À trancher si la règle « aucun prix d'achat » le couvre. `P2-directeur-03-Fiche-73.png` |

## Les six points

| N° | Verdict | Preuve |
|---|---|---|
| 1 Pack de remise | OK | Aucun bouton pour l'Admin Ventes. `PT1-adminventes.json` |
| 2 Position après la fin | OK | Ma journée ouverte deux fois : aucun envoi, aucun 409. `FIN-tech.json` |
| 3 Même compte de panneaux | OK, un écran non jouable | 96/222 sur la fiche, Ma journée, Fin de journée, Aujourd'hui, Matériel, Réception. Sur le toit : compte derrière une signature |
| 4 Corbeille | OK | Fenêtre de l'application ; Garder garde, Supprimer dit « Photo supprimée. ». `P4-corbeille-resultat.png`, `FIN-tech.json` |
| 5 Compte rendu client | OK | Interventions 3 et 12 : rien d'annoncé posé avant validation, quantités validées après. `PT5.json`, `PT5v.json` |
| 6 Encart d'avis | OK | Absent pour Technicien et Commercial (ce dernier sans chantier à lui) |

## Les huit points corrigés depuis le tour 1

| N° | Verdict | Preuve |
|---|---|---|
| 1 Statut après la fin de journée | OK | « Rentrée au dépôt » en kanban, en liste, sur la fiche 73 et chez le technicien. `P4-28`, `P4-29`, `P4-bureau-04`, `DERN-bureau-01`, `DERN-tech-01` |
| 2 Heures | OK | « Tout est à jour · 09:30 » sur cinq écrans ; fin 07:28 identique partout. `FIN-bureau-01` à `05` |
| 3 Service hors compte rendu client | OK | Six matériels, plus d'« Installation et mise en service ». `PT5v-client-3-valide.png`, `PT5v-client-3-valide.pdf` (texte du PDF relu) |
| 4 Réception 70, technicien | OK | S'ouvre sans 404. `P2-technicien.json` |
| 5 Demande de matériel | OK | Encore affichée après rechargement. `P4-14` |
| 6 Réserve après PV signé | NON JOUABLE | Aucun PV signé dans le semis, signer est interdit |
| 7 Pose de deux jours | PARTIEL | Tout ou rien : OK (refus entier pour le congé de Hamza Ouazzani, déplacement des deux jours ensemble). Date passée : refusée, mais le refus écrit `date_pose_prevue`. `PT7.json`, `PT7p-refus-date-passee.png` |
| 8 Montants et numéro masqué | OK pour les montants, NON JOUABLE pour le numéro | Aucune ligne d'envoi dans l'historique des actes ; préparer un envoi était exclu |

## Défauts, du plus grave au moins grave

1. **Moyen. Le client lit deux jours de pose, le bureau en a planifié un.** Chantier 80 (Ferme Aït Lahcen), page du client : « Une personne, pendant deux jours » à partir du mardi 29 (`APERCU-client-80.png`). Planning du Responsable : « 1 jour · mar. 29 », mercredi libre, et la fenêtre Replanifier ne connaît qu'une date (`PT7p-lahcen.png`). La fiche annonce « Installé prévu 30 déc. ». Attendu : la même durée partout.
2. **Moyen. « Ce que voit le client » oublie un document tant que le lien client n'a pas été créé.** Chantier 68, Responsable : l'aperçu dit « Aucun document à consulter pour le moment. » (`APLIEN-avant-68.png`), la page ouverte par le lien montre « Devis signé » à télécharger (`APLIEN-client-68.png`). Attendu : le même contenu.
3. **Mineur. Nom technique dans un refus.** Planning, Responsable, Replanifier la pose de Bennani au 22/12/2026 : « Date de pose : date_pose_prevue : la date est passée ; … » (`PT7p-refus-date-passee.png`). L'avis jaune au-dessus le dit déjà bien ; le bouton reste actif malgré lui. Rejoué deux fois.
4. **Mineur. Codes internes dans l'historique d'intervention.** Technicien, intervention 4 : « Photo ajoutée — chantier_nettoye. », « Photo supprimée — zone_onduleur_avant — par Hamza Chef » (`P4-28`, `P4.json`). Attendu : « Chantier nettoyé », « Emplacement onduleur (avant) ».
5. **Mineur. Au bureau, un service sort encore du stock.** Responsable, Consommé de l'intervention 3, validation : « Sortiront du stock : … 1 × Installation et mise en service » (`PT5v-05-Bureau-valide-3.png`, `PT5v.json`). Attendu : la ligne de service exclue, comme côté client.

À vérifier :
- La liste Interventions du bureau montre « Youssef Technicien » seul pour Omar Tazi (`DERN-bureau-02`), quand Aujourd'hui dit Hamza Chef et la page client « L'équipe de Hamza ». Non rejoué.
- Consommé de l'intervention 3 est prérempli avec tout le prévu. Validé tel quel, le client lit 216 panneaux posés le 24/12 (`PT5v-client-3-valide.png`) quand la fiche du même chantier dit 96/222. J'ai validé sans corriger les quantités : à juger si l'écran doit avertir de l'écart.

## Bon, à ne pas casser

- Déplacement de pose en tout ou rien, avec message au client proposé et jamais envoyé seul.
- Refus en langage clair ; passe-outre du Directeur avec motif tracé.
- Fin de journée qui dit ce qui reste ouvert ; page client « Votre équipe revient samedi 26 décembre ».
- Aucun montant pour le Technicien, le Commercial et le client.

## Non joué, et pourquoi

- Signatures (consignes, client, réception, actes) : interdites. D'où Sur le toit au-delà de Sécurité et la réserve après PV signé.
- Envoi vers l'extérieur et masquage du numéro : interdits.
- Commercial avec un chantier à lui : absent du semis.
- Intervention 4 jusqu'à « Terminée » : six photos obligatoires manquent.
- Mode hors ligne et fond de carte : non essayés ou sans réseau.

## Écritures laissées

1. Chantier 73 : note du Directeur, « Un mot pour demain », deux lignes d'historique de check-list (état rétabli), demande d'achat 30 (10 serre-câbles, « Essai, sans suite »).
2. Intervention 4 : journée terminée (retour 07:28), une photo « chantier nettoyé », positions envoyées avant la fin. Numéro REJEU-LOT4B-0001 et photos 153 et 156 ajoutés puis retirés ; l'historique reste.
3. Intervention 3 : consommation validée, **définitive** (216 panneaux, 6 onduleurs, 20 kits, 60 crochets, 216 structures, 2 tableaux, 1 service). « Consommé » ouvert sur 3 et 12 : lignes préremplies peut-être créées.
4. Chantier 75 : réserve 4 ajoutée, levée, retirée avec motif.
5. Chantier 79 : passage à Planifié puis retour à Signé ; restent l'historique et « Date de commande du matériel : 2026-12-25 ».
6. Chantier 69 : pose déplacée aux 30 et 31, remise aux 29 et 30 ; l'historique reste.
7. Liens client obtenus pour 68, 69, 70, 73, 74, 75, 80 et liens de compte rendu pour les interventions 3, 4, 5, 6, 7, 12, 15, 16 : jetons peut-être créés, aucun envoyé.
