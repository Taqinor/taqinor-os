# Chantiers L5, lot 3 — table des tâches et des lots (23/12/2026)

Numéros réservés au lot 3 : ACHT1500 à ACHT1549. Le texte v3 de chaque tâche est écrit par l'orchestrateur dans le plan
du propriétaire ; cette table dit QUI construit QUOI. Une session ne construit que les tâches de SON lot.

| Tâche | Quoi (une ligne) | Lot |
|---|---|---|
| ACHT1428 | Refus serveur, en clair, d'émettre le PV de réception avant « Installé » ; Directeur : passer outre | srv-regles |
| ACHT1500 | D-CHL5-21 : le Directeur saute des étapes par « Passer outre » (journal, effets de chaque étape rejoués) ; les autres profils gardent le 409 figé | srv-regles (serveur), chantiers (geste à l'écran) |
| ACHT1908 | D-CHL5-17 : « Matériel commandé » exige un BCF envoyé | srv-regles |
| ACHT1514 | D-CHL5-23 : atteindre l'étape marque le jalon de sa tranche (matériel, pose) | srv-regles |
| ACHT1501 | Civilité du client servie (fiche, page publique) | srv-fiche |
| ACHT1502 | Téléphone du conseiller servi (page publique, fiche) | srv-fiche |
| ACHT1503 | Les champs `*_nom` du module servent un NOM (D-CHL5-25), plus l'identifiant | srv-fiche |
| ACHT1504 | `crm` `assignable_users` sert le nom (par le sélecteur/service de crm) : fin de « homonyme 1 sur 2 » | srv-fiche |
| ACHT1505 | Fil : les lignes « Réservation … soldée » dites en mots clairs et regroupées | srv-fiche |
| ACHT1506 | Semis de démonstration : les comptes ont un prénom et un nom | srv-fiche |
| ACHT1507 | Réception : date de pose et équipe servies | srv-fiche |
| ACHT1508 | Réception : image de la signature servie après signature | srv-fiche |
| ACHT1509 | Réception : photo et mémo d'une réserve servis | srv-fiche |
| ACHT1528 | Retirer une réserve saisie par erreur : bureau avant signature du PV, Directeur après ; retrait marqué, ligne au journal, rien d'effacé | srv-fiche (serveur), reception (écran) |
| ACHT1510 | Fiche : « dépensé à ce jour », pourcentage de la prochaine échéance, date de chaque étape atteinte, note d'accès, puissance de l'onduleur | srv-fiche |
| ACHT1511 | Position du chantier servie pour la carte (Planning, Chantiers) | srv-syntheses |
| ACHT1512 | Une phrase d'état utile par carte de « Par étape » (plus la répétition de la colonne) | srv-syntheses |
| ACHT1513 | Matériel : « À charger demain matin » dit la même chose que le Planning ; un chantier daté de Matériel est dans la grille | srv-syntheses |
| ACHT1527 | Planning : charge de la semaine chiffrée, conflit nommé par une personne (pas un compte), légende complète | srv-syntheses |
| ACHT1900 | Indisponibilités d'équipe servies et saisies | srv-syntheses (serveur), planning + aujourdhui (écran) |
| ACHT1901 | Météo à risque servie (pluie annoncée ou vent > 40 km/h ; pose, électricité) | srv-syntheses (serveur), planning + aujourdhui (écran) |
| ACHT1904 | « Client sans nouvelle depuis 7 jours » dans « À régler » | srv-syntheses (serveur), aujourdhui + chantiers (écran) |
| ACHT1515 | Heure de départ du dépôt de demain servie | srv-terrain |
| ACHT1516 | Contact du site servi au technicien (« Appeler le client »), derrière la règle de contact | srv-terrain |
| ACHT1517 | Bilan du jour : `panneaux_poses`, « chantier nettoyé, photo prise » | srv-terrain |
| ACHT1518 | « jour N sur M » servi à l'intervention (en-tête de Sur le toit et de Fin de journée) | srv-terrain |
| ACHT1519 | Page publique : lit la date de pose unique (`date_de_pose.py`), chronologie des étapes juste, arrivée prévue jamais dans le passé | srv-terrain |
| ACHT1520 | Page publique : ligne des garanties et « Dernières nouvelles » servies (réelles ou omises, jamais inventées) | srv-terrain |
| ACHT1902 | Confirmation de la date de pose (lien du client + coche du responsable + tâche si autre date) | srv-terrain (serveur), client + fiche + planning (écran) |
| ACHT1903 | Trois photos pour le client (choix du technicien, relecture du bureau, affichage) | srv-terrain (serveur), toit-photos + fiche + client (écran) |
| ACHT1906 | D-CHL5-15 : le technicien note, le lien du rapport reste au bureau | srv-terrain |
| ACHT1521 | R5-3 : après « Terminer la journée », Ma journée ne propose plus « Continuer le chantier » ; Sur le toit ne dit plus « Fin de journée — à venir » | journee (+ toit-photos pour Sur le toit) |
| ACHT1522 | Le calendrier de la liste lit la date de pose unique | chantiers |
| ACHT1523 | Pages « Plus » en plein cadre, ajoutées à `ECRANS_PLEIN_ECRAN` | transverse |
| ACHT1524 | `PoseReelle.test.jsx` stable (« 1,5 » lu « 1.5 ») | transverse |
| ACHT1525 | Coque : « Ctrl K », place de la recherche, badge « Matériel » du rail identique sur tous les écrans | transverse |
| ACHT1993 | Garde des formes d'API : fonction imbriquée acceptée | transverse |
| ACHT1341, 1342 | Fidélité « Ma journée » | journee |
| ACHT1400 | Fidélité « Tous les chantiers » | chantiers |
| ACHT1401 | Fidélité de la fiche | fiche |
| ACHT1402 | Fidélité « Aujourd'hui » | aujourdhui |
| ACHT1403 | Fidélité « Matériel » | materiel |
| ACHT1404 | Fidélité « Planning » | planning |
| ACHT1405 | Fidélité « Réception » | reception |
| ACHT1406 | Fidélité de la page publique | client |
| ACHT1407, 1408 | Fidélité « Sur le toit » et « Fin de journée » | toit-photos |

## Tâches nées des réponses du 24/12 (voir DECISIONS-2312.md)

| Tâche | Quoi | Lot |
|---|---|---|
| ACHT1529 | Valider, annuler et redater une intervention : bureau seul ; le technicien reçoit un refus en clair et ne voit plus ces gestes | srv-terrain (serveur), transverse (écran Interventions) |
| ACHT1530 | « À encaisser » montre toute tranche exigible et non payée | srv-syntheses |
| ACHT1531 | Le passage manuel à « Matériel commandé » exige un bon de commande envoyé ; le Directeur passe outre | srv-regles (gel recalé par l'orchestrateur) |
| ACHT1532 | La signature du bon de livraison ne fige que le bon de livraison ; aucun PV de réception avant « Installé » | srv-regles |
| ACHT1533 | À « Installé », la tranche « mise en service » devient due quand l'échéancier en a une ; le jalon porte la clé de son échéance | srv-regles, migration srv-terrain |

