# Contre-vérification des 20 maquettes, tour 2 (01/01/2027)

Juge neuf : ni dessinateur, ni premier juge. Méthode : les 20 captures regardées ; `capturer.cjs` rejoué sur une copie (20 OK sur 20, images identiques) ; contrastes et coupes mesurés par script dans Chromium ; dates et montants recalculés ; code lu pour les faits cités. Aucun essai avec une personne.

**Compte : 25 jugées = 17 TENUES, 8 EN PARTIE, 0 NON TENUE** (tour 1 : 6, 12, 7).

## 1. Les 13 corrections : 10 corrigées, 3 en partie, 0 non corrigée, 0 régression
| n° | Verdict | Preuve visible |
|---|---|---|
| 1 | corrigé | Technicien (2) : bouton laiton « En route · Villa Idrissi, 09:30 » ; vue « en cours » : « Reprendre la visite · Villa Idrissi » |
| 2 | corrigé, sous réserve de C9 | confirmation « Ne se défait pas » ; lot : nombre, effet, 16 900 DH, puis résultat par ligne (« 2 approuvées, 1 non approuvée ») |
| 3 | corrigé, sous réserve de C5 | « Mes demandes » de Youssef : état et nom de qui décide |
| 4 | en partie | 7 relances chez Reda = 5 + 2, « 3 visites de l'équipe » : juste ; sous les tuiles, « 5 relances », « 7 relances », « 1 demande » ne disent toujours pas lesquelles (C6) |
| 5 | corrigé | Youssef : 12 tuiles avec CRM et VENTES, sans TÂCHES ni PRISE EN MAIN ; Favoris et Récents séparés partout |
| 6 | corrigé | fiche de l'avance de 2 000 DH avec « Demander un complément » |
| 7 | en partie | boîte : « attend depuis 5 jours ouvrés » et la règle des 3 jours ; les accueils au téléphone de Reda disent encore « La plus ancienne : 5 jours ouvrés » (C7) |
| 8 | corrigé | bord d'Approuver : 4,96 (laiton) et 8,34 (bleu) sur blanc |
| 9 | corrigé | « Visites : non chargé » avec la grille intacte ; boîte vide et boîte non chargée |
| 10 | corrigé | « Achat RQ-0142 · Approuvé · Annuler · encore 8 s » à la place de la ligne ; onglet « Décidées » avec « Retirer » |
| 11 | en partie | « Aucune alerte » sur la fiche d'achat ; remise : 94 000 puis 82 720 DH ; mais la fiche de remise n'a ni motif, ni pièce, ni zone d'alerte |
| 12 | corrigé | suppléant, « Au (obligatoire) », « Par Karim, au nom de Reda » |
| 13 | corrigé | « refusée » sans rouge ; « Voir tout (5) » ; H11 au pied du refus |

## 2. Exigences changées ou non tenues
Passées à TENUE : E4, E5, E9, E11, E12, A2, A4, A8, A11, A12, A17, A18. Restées TENUES : E7, A1, A5, B1, B2.

| id | EN PARTIE parce que |
|---|---|
| E1 | (recul) le complément que Youssef doit donner est dans « Mes demandes », dans aucun de ses trois accueils (C5) |
| E2 | chiffres de tuiles imprécis (C6) |
| E6 | vide et « non chargé » dessinés ; l'attente ne l'est pas |
| A3 | fiche de remise incomplète (point 11) ; pas de fiche de document ni de chantier |
| A6 | la vue du suppléant qui reçoit les lignes n'est pas dessinée, ni l'absence posée par un responsable pour un autre |
| A10 | un texte à 4,31 (§ 4) |
| B3 | rouge aussi employé hors retard et urgence : « non chargé », « non approuvée » |
| B6 | point 7 |

## 3. Cohérence des faits entre les vues
Justes : tous les jours de semaine ; 11 280 et 82 720 DH ; 16 900 DH ; 7 = 5 + 2 relances ; 3 visites = Youssef 09:30 et 14:00, Salma 15:00 ; « il y a 6 jours » = 29/12. « 5 jours ouvrés » depuis le 25/12 est juste si le 1er janvier est férié dans la société (sinon 6 : `notifications/calendar_utils.py::is_jour_ouvre`).

| # | Fichier (`Approbations-…` sauf mention) | Texte actuel | Texte attendu |
|---|---|---|---|
| C1 | decidees | « la plus récente d'abord », mais RQ-0139 (31 décembre) est après les 29 et 28 | RQ-0139 en 2e ligne |
| C2 | mes-demandes-telephone | RQ-0139 « demandé mercredi 30 décembre », alors que RQ-0143 est du 25 | « demandé jeudi 24 décembre » |
| C3 | Approbations, telephone, confirmer, lot, les deux fiches, refus | DV-2701-018 (janvier) attend depuis 4 jours ouvrés, donc depuis décembre | un numéro DV-2612-… , le même partout |
| C4 | mêmes vues, et accueils de Reda et Salma | la remise du devis Bennani attend l'accord avant l'envoi, mais les accueils disent « Mme Bennani, devis envoyé il y a 6 jours » | un autre nom de client dans la relance |
| C5 | Accueil-Technicien (3 vues) | aucune ligne pour le complément demandé à Youssef | une ligne « 1 complément à donner : remboursement de carburant, 340 DH » |
| C6 | Accueil-Commerciale (2) ; Directeur (2) et non-charge ; Technicien (3) | « 5 relances » (or 5 en retard + 3 aujourd'hui = 8) ; « 7 relances » ; « 1 demande » | « 5 en retard » ; « 7 en retard » ; « 1 refusée » |
| C7 | Accueil-Directeur-telephone, Accueil-non-charge-telephone | « La plus ancienne : 5 jours ouvrés » | « La plus ancienne attend depuis 5 jours ouvrés » |
| C8 | delegations, mes-demandes-telephone | étape « Pose » de Riad Fassi close le 24/12, mais le 25/12 on achète des coffrets « pour la pose chez Riad Fassi » | une autre étape, par exemple « Préparation » |
| C9 | confirmer-telephone | « Le devis part chez Villa Bennani dès que vous approuvez », « Approuver et envoyer » | le dire au pied : « aujourd'hui, approuver débloque l'envoi et n'envoie pas ; la remise n'est pas encore dans la boîte » ; ou un autre exemple |

Preuve de C9 : `ventes/domain/tarification.py::_poser_approbation` n'écrit que l'accord ; I2 § 2a liste 4 sources, sans la remise. Douteux, non bloquant : PV de réception de la Villa Idrissi approuvé le 28/12, « Contrôle final » encore à décider.

## 4. Contrastes et coupes (mesurés)
- **Un seul texte sous 4,5** : « En retard · attend depuis 5 jours ouvrés », `#c0392b` sur la ligne choisie `#dde5f8` = **4,31** (Approbations, Approbations-lot). `#b03226` donne 5,00 (6,31 sur blanc).
- Autres textes : 4,94 au moins. Le point « · » (2,94 et 2,33) est décoratif. Bords des boutons actifs, champs et cases : 3,20 au moins.
- Aucune coupe horizontale. En bas des téléphones, la grille passe sous le pied (voulu) : « 1 demande » sous STOCK y est invisible chez Youssef.

## 5. Quelle maquette permet de décider
| H | Maquette |
|---|---|
| H1 | accueils Directeur, Commerciale, Technicien, vide (« choisir son écran d'arrivée » n'est pas dessiné) |
| H2, H3 | accueils Directeur et Commerciale, après C6 |
| H4 | Approbations, mes-demandes |
| H5 | delegations, en partie : rien du côté du suppléant |
| H6 | Approbations, fiche-libre |
| H7 | **aucune** (règle sans écran : à poser par écrit) |
| H8 | Approbations, confirmer (après C9), lot, decidees |
| H9 | en partie : aucune tuile « Approbations » n'est dessinée, alors que le pied du Technicien cite H9 |
| H10 | Approbations, fiche-telephone |
| H11 | refus-telephone, en partie : l'exemple est un achat, pas une automatisation |

## 6. Conclusion
**Non en l'état ; oui après C1 à C9 et le rouge de la ligne choisie (`#c0392b` vers `#b03226`) : des corrections de texte et une ligne à ajouter, aucune vue à redessiner.** Poser H7 par écrit, et dire que H5, H9 et H11 ne sont montrées qu'en partie.

## FACULTATIF
- La section s'appelle « Applications » ; aujourd'hui « Toutes les applications ». Le bouton « Arrivé » n'est pas dessiné.
- Dans le lot, deux boutons « Approuver les 3 » sont visibles en même temps.
- La délégation proposée commence le 11 janvier, férié (`core/calendar.py`).
