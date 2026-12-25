# Chantiers L5, lot 3 — décisions de Reda du 23/12/2026 (questionnaire interactif)

Ce sont des décisions DE REDA (plus des défauts de l'orchestrateur). Elles se construisent dans ce lot.

| Décision | Réponse de Reda | Conséquence |
|---|---|---|
| D-CHL5-6 | Retard = fin de pose prévue, sinon date de pose prévue, passée ; avant Installé ; non annulé | confirmé, rien à changer |
| D-CHL5-7 | La fiche reste le dialogue `/chantiers?id=` plein cadre | confirmé |
| D-CHL5-8 | Module plein cadre au bureau | confirmé |
| D-CHL5-9 | « Par étape » par défaut | confirmé |
| D-CHL5-10 | Technicien et commercial sans droit d'achat : « à charger » seulement | confirmé |
| D-CHL5-11 | « à encaisser » = acompte et solde | confirmé |
| D-CHL5-12 (ACHT1905) | « Nouveau chantier » n'est PAS affiché | l'écart avec la maquette est « gardé », ne compte plus contre FIDÈLE |
| D-CHL5-13 | découle de D-CHL5-3 et 4 : les deux se construisent | ACHT1902, ACHT1903 |
| D-CHL5-14 | Pastille à une lettre comme la maquette (première lettre sans « Équipe »), nom complet ailleurs | confirmé |
| D-CHL5-21 | OUI : le Directeur peut sauter des étapes par « Passer outre », ligne au journal, effets de chaque étape sautée rejoués | ACHT1500 ; tout autre profil garde « un pas à la fois » (409, texte figé) |
| D-CHL5-22 | Le Technicien émet un acte, version sans montant | confirmé |
| D-CHL5-23 | Atteindre l'étape marque le jalon : « Matériel commandé » rend la tranche matériel exigible, « Installé » la tranche pose | ACHT1514 |
| D-CHL5-24 | Pas de promesse « Nous vous écrivons à chaque étape » | la phrase reste omise, écart « gardé » |
| D-CHL5-25 | Nom d'un compte : prénom et nom, sinon courriel, sinon « un membre de l'équipe » ; journal enregistré : identifiant en repli | confirmé |
| Bordereau de remise | reste caché au Technicien | confirmé |
| ACHT1428 | OUI : le serveur refuse d'émettre le PV de réception avant « Installé », en mots clairs ; le Directeur passe outre | à construire |
| D-CHL5-17 (ACHT1908) | « Matériel commandé » exige un bon de commande fournisseur ENVOYÉ (un brouillon ne suffit plus) | à construire |
| D-CHL5-1 (ACHT1900) | Indisponibilités d'équipe saisies par le responsable (équipe, du, au, motif), sur Planning et Aujourd'hui | à construire |
| D-CHL5-2 (ACHT1901) | Météo à risque : pose ou travail électrique un jour de pluie annoncée ou de vent > 40 km/h ; bureau seulement, rien au client | à construire |
| D-CHL5-3 (ACHT1902) | Confirmation de la date de pose : le client confirme sur son lien (une autre date proposée devient une tâche du responsable) ET le responsable peut cocher une confirmation reçue par téléphone | à construire |
| D-CHL5-4 (ACHT1903) | Trois photos : le technicien choisit, le bureau relit, puis elles paraissent sur la page de suivi ; AUCUN envoi automatique (le bureau prévient par WhatsApp en un toucher) | à construire |
| D-CHL5-5 (ACHT1904) | « Client sans nouvelle » : N = 7 jours ; comptent : message au client, appel noté, visite, passage d'étape | à construire |
| D-CHL5-15 (ACHT1906) | Le technicien de l'intervention peut NOTER ; le lien du rapport reste au bureau | à construire / vérifier |
| D-CHL5-16 (ACHT1907) | Lien de suivi expiré : page neutre, sans marque | confirmé, rien à construire |
| Pages « Plus » | passent en plein cadre avec le rail des Chantiers (une seule navigation) | ACHT1523 |

## Réponses complémentaires de Reda (nuit du 23 au 24/12/2026, questionnaire interactif)

| Sujet | Réponse de Reda | Conséquence |
|---|---|---|
| Retirer une réserve saisie par erreur | OUI, avec trace : le bureau peut retirer une réserve avant la signature du PV, avec une ligne au journal ; après signature, seul le Directeur. Rien n'est effacé en base (retrait marqué). | ACHT1528 (serveur : `srv-fiche` ; écran : `reception`) |
| Gel K10 et les deux règles changées (D-CHL5-21, D-CHL5-17) | Si le gel ne peut pas rester vert tel quel, l'ORCHESTRATEUR recale les SEULES attentes que ces deux décisions changent, chacune nommée au contrat de sortie. Une session de construction ne modifie toujours pas le gel : elle dit quel test tombe et pourquoi. | orchestrateur |
| Sessions cloud coupées par la limite d'usage | L'orchestrateur reprend les lots bloqués en local (agents légers, mêmes briefs, mêmes branches). | orchestrateur |
| Écrans encore PROCHE quand tout est prouvé | Continuer les tours jusqu'à FIDÈLE ou jusqu'à un écart qui ne se ferme pas sans Reda, puis UNE fusion à la fin. | orchestrateur |

## Réponses de Reda du 24/12/2026 (questionnaire interactif, après les critiques adverses)

| Sujet | Réponse de Reda | Conséquence |
|---|---|---|
| Le technicien et ses interventions (le serveur acceptait qu'il valide et annule) | Bureau seul : valider, annuler et redater une intervention sont réservés au responsable et au Directeur ; le technicien coche, relève, photographie et note. Refus en clair, boutons retirés pour lui. | ACHT1529 (serveur : `srv-terrain` ; écran : `transverse`) |
| Colonne « À encaisser » | Toute tranche exigible et non payée y figure (acompte, matériel, mise en service, solde). Remplace sur ce point « acompte et solde seulement » (D-CHL5-11). | ACHT1530 (`srv-syntheses`, écrans tels que servis) |
| Passage MANUEL à « Matériel commandé » | Exige aussi un bon de commande envoyé ; refus en clair pour tous, le Directeur passe outre. Les attentes du gel K10 que cela change sont recalées par l'orchestrateur et nommées au contrat de sortie. | ACHT1531 (`srv-regles`) |
| Signature du bon de livraison | Elle ne fige plus que le bon de livraison ; le PV de réception n'existe qu'à partir de « Installé », par le parcours de Réception ; rien n'est partagé au portail du client avant. | ACHT1532 (`srv-regles`) |
| Tranche due à « Installé » | La tranche « mise en service » quand l'échéancier en a une ; sinon rien, le solde reste dû à la réception. | ACHT1533 (`srv-regles` ; clé de l'échéance sur le jalon : migration par `srv-terrain`) |

Choix de l'orchestrateur, à confirmer par Reda au rapport : le suivi GPS s'arrête quand la journée du technicien est terminée.

## Réponses de Reda des 24 et 25/12/2026 (questionnaire interactif et messages)

| Sujet | Réponse de Reda | Conséquence |
|---|---|---|
| Ce que le Technicien ne lit pas | « il faut just cacher les prix rien dautre » : le Technicien lit TOUS les textes (consignes, horaires, notes, réserves) ; seule l'expression d'un montant est remplacée par « [montant réservé au bureau] ». Dates, références, quantités et téléphones restent lisibles. | ACHT1909 (construit, vu en direct) |
| Aperçu d'une photo au bureau | Servie par la session du bureau, jamais par un lien signé public. | construit au lot 3 |
| Mémo du bureau sans montant | Le Technicien peut le supprimer, « but with history of change » : la suppression laisse une trace. | lot 4 |
| Documents sur la page du client | Les deux (ceux partagés par le bureau et ceux du dossier) y figurent. | lot 4 |
| Motif d'un passe-outre du Directeur | Facultatif, toujours tracé. Le saut d'étapes garde, lui, son motif exigé par le serveur (vu en direct le 25/12) : à aligner au lot 4. | lot 4 |
| Client opposé dont le téléphone figure ailleurs | Rien à faire de plus. | aucune |
| Dossier 82-21 manquant | Prévenir, sans bloquer. | lot 4 |
| Météo sans position GPS | La météo de la ville du chantier. | lot 4 |
| Heure du pied de page des PDF | Dans le lot 4. | lot 4 |
| Mémo vocal quand un montant y est dit | « Son réservé au bureau » pour le Technicien. | construit au lot 3 |

Non prouvé en direct au lot 3, laissé ouvert au plan : ACHT1508 (signature remontrée à la Réception), ACHT1533 (tranche
« mise en service »), ACHT1908 (bon en brouillon puis envoyé). Raisons : `docs/audits/acceptation/ACHT/2026-12-25-5ed2daa95.md`.
