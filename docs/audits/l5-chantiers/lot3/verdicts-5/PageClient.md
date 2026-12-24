# PageClient — page publique du client, tour 5

SHA servi : 5ff2fc0376 (journal de bâtisse et `code-courant` de la pile), 5261/8051, jour du semis jeudi 24/12/2026.
Lue à 390×844, 1440×900 et 360×640. Captures : `preuve-5/PageClient-*.png`.

## Verdict : PROCHE

La forme de la maquette est tenue (écart maximal 1,7 px) et les défauts majeurs du tour 4 sont fermés : la date de la pose
est la bonne partout, le jour en cours et le retour de l'équipe sont dits, « Bonjour M. Bennani » et « Karim, suit votre
dossier » s'affichent. Aucun point majeur. Restent quatre points moyens : deux attendent Reda, deux se ferment par le code.

## Ce qui sépare de FIDÈLE

### Moyens
| Id | Ce que le client lit | Preuve | Fermable |
|---|---|---|---|
| PC4-05 | « Devis signé » et « Reçu de l'acompte » à télécharger n'existent pas : « Aucun document à consulter pour le moment. », même devis signé. | `-cote-a-cote-civilite.png` | **décision de Reda** (un lien sans compte peut-il donner des montants ?), puis code |
| PC5-01 | **Le lien meurt en plein chantier.** Kasbah (72), pose en cours : le lien du premier passage (20 déc., intervention 12) dit déjà « Ce lien n'est plus valide » le 24. Règle lue : un lien s'éteint deux jours après la date de SA visite. Le client qui a confirmé sa pose sur ce lien ne peut plus y suivre les étapes que la page lui annonce (mise en service, réception, garanties), ni ses photos ni ses documents. Déjà vrai au tour 4, non relevé alors. | `-lien-perime.png`, `-13-390.png` (même chantier, lien vivant) | **décision de Reda** (durée de vie du lien ; proposition : jusqu'à la clôture du chantier plus un délai), puis code |
| PC5-02 | **Deux liens du même client annoncent deux retours différents.** Kasbah : lien de la visite 13 « Votre équipe revient dimanche 27 décembre. » ; lien de la visite 14 « Votre équipe revient lundi 28 décembre. » L'équipe revient le 27. La page lit la date de la visite du lien, pas du prochain passage. Né de la correction de PC4-03. | `-kasbah-deux-liens.png` | par le code (prochain passage de pose du chantier) |
| PC5-03 | **Le prénom du chef d'équipe n'a pas la protection donnée au conseiller.** Compte `rev_solo` mis à prénom « Rev », sans nom : le client lit « L'équipe de Rev s'occupe de votre pose. » La même saisie sur le conseiller (compte `demo_resp`, prénom « Demo ») donne bien « TAQINOR Démo, votre installateur ». Dépend d'une saisie machinale ; aucun compte semé n'est dans ce cas. | `-chef-identifiant-390.png`, `-conseiller-identifiant-390.png` | par le code (même règle pour les deux) |

### Petits
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| PC5-04 | L'aperçu « Ce que voit le client » se dit « telle que le client la lit » mais omet la ligne de visite : 72 sans « Votre équipe revient… » (il dit « Fin de la pose prévue lundi 28 décembre »), 75 sans « Passage prévu samedi 26 décembre. », 77 sans « Passage prévu aujourd'hui. » | `-fiche-72-apercu.png` contre `-13-390.png` ; `-fiche-75-apercu.png` contre `-15-390.png` | par le code |
| PC5-05 | Titre de l'onglet : juste une fois la page affichée, mais « TAQINOR — ERP Agentique » sur page blanche tant qu'elle charge (scripts retardés exprès). Le HTML brut porte aussi « L'ERP solaire de Taqinor : devis, CRM, stock et facturation. » | `-avant-js-390.png`, titre lu par script | par le code |
| PC3-04 (reste) | La page du compte rendu n'a ni marque ni contact. | `-compte-rendu-3-390.png` | par le code |
| PC3-15 | « Le client a confirmé la pose du 26 déc.. », « … au lieu du 25 déc.. » dans le fil de la fiche (défaut de la fiche). | `-geste-8-fiche-confirmee.png` | par le code |
| PC4-08 | Ligne « Garanties et notices : remises le jour de la réception » absente. | `-cote-a-cote-civilite.png` | **décision de Reda** (l'écrire ou non), puis code |

## Tâche de fidélité ACHT1406 : TENUE À L'ÉCRAN
À 390×844, Bennani avec civilité « M. » et commercial Karim Tahiri : « Bonjour M. Bennani », « Karim, suit votre dossier » ;
« Mme » : « Bonjour Mme Bennani ». Document publié (compte rendu du 23 déc.) : ligne « Compte rendu d'intervention ·
23 déc. », « Ouvrir » ouvre la page du compte rendu. Réserve : devis signé et reçu, voir PC4-05. « suit votre dossier » au
lieu de « votre conseillère » : neutre, gardé.

## Contre-vérifications demandées
- **Date de pose = celle de la pose** : TENU. Chraibi 16 déc., Agdal 21 déc., Al Manar 29 nov. : page publique, aperçu et
  phrase de la fiche identiques. Atlas 23 déc., Kasbah 19 déc., Fassi 26 déc. aussi.
- **« Bonjour M. X » et conseiller nommé** : TENU.
- **Prénom tiré d'un identifiant** : conseiller TENU (compte « Commercial » sans prénom, et prénom « Demo » : la société) ;
  chef d'équipe NON TENU (PC5-03).
- **Titre de l'onglet** : « Suivi de votre installation · TAQINOR Démo » ; avant chargement, PC5-05.

## Sort des points du tour 4
| Point | Sort | Preuve au tour 5 |
|---|---|---|
| PC4-01 date de pose fausse après la pose | RÉGLÉ | `-planche-apres.png`, `-fiche-74/75/77-apercu.png` |
| PC4-02 jour en cours | RÉGLÉ | Atlas : « Aujourd'hui, jour 2 sur 4. » (« aujourd'hui » dit deux fois de suite) |
| PC4-03 retour de l'équipe, « dix jours » | PARTIEL | Retour dit, « dix jours » parti ; date fausse sur l'un des deux liens (PC5-02) |
| PC4-04 visite du lien non annoncée | RÉGLÉ | « Passage prévu samedi 26 décembre. », « Passage prévu aujourd'hui. » |
| PC4-05 devis signé et reçu | NON FAIT | décision de Reda |
| PC4-06 réseau coupé | RÉGLÉ | « Aucune réponse reçue. Vérifiez votre connexion internet, puis réessayez. », la date saisie est gardée ; page rechargée sans réseau : « La page n'a pas pu se charger », « Réessayer » |
| PC4-07 deux fonds à 1440 | RÉGLÉ | `-10-1440.png` |
| PC4-08 garanties et notices | NON FAIT | décision de Reda |

Compte : 5 RÉGLÉ, 1 PARTIEL, 2 NON FAIT, 0 RÉGRESSION.
Restes du tour 3 repris : PC3-13 RÉGLÉ (« · 23 déc. » d'un bloc à 360, « compte rendu » écrit partout pareil) ; PC3-14 RÉGLÉ
(carte confirmée 217,2 px) ; PC3-04 PARTIEL ; PC3-15 NON FAIT ; PC3-11 sous le seuil ; PC3-09 et PC3-12 non rejoués.

## Mesures à 390×844 (Bennani, intervention 10)
| Bloc | Maquette | Écran | Écart |
|---|---|---|---|
| En-tête | h 44 | h 44 | 0 |
| Carte du haut | 16, 44, 358×217 | 16, 44, 358×217,2 | 0 |
| Bouton Confirmer | h 52, l 230 | h 52, l 229,6 | 0 |
| Les étapes | y 271, h 188 | y 271,2, h 189,5 | +1,5 |
| Nouvelles et documents | y 469 | y 470,7 | +1,7 |
| Pied, boutons | h 68, h 48 | h 68, h 48 | 0 |

Aucun défilement horizontal à 360, 390, 1440. Aucune erreur de console sur les pages valides. Aucun montant, ni à l'écran ni
dans les clés servies.

## À ne pas casser
- Réponse à la date : vide, même jour, hors ligne, double clic (un seul envoi), tenue après rechargement. Date changée au
  bureau pendant que le client répond : refus clair (« La date de pose a changé : elle est maintenant le 26/12/2026.
  Rechargez la page. »), puis la question est reposée.
- Date de pose passée : « Votre pose était prévue mercredi 23 décembre », sans question.
- Photos : invisibles avant relecture, trois vignettes de 44 px à 390 et 360, coupées au retrait.
- Compte rendu coupé : la ligne disparaît de la page.
- Lien inconnu et lien périmé : même texte, même titre.
- Créneau d'Agdal : 8 h 10 « entre 9 h et 10 h » ; 10 h 30 « attendue ce matin » ; 15 h « attendue aujourd'hui ».

## À vérifier, non essayé
- L'aperçu que WhatsApp fabrique du lien (il lit le HTML brut, voir PC5-05).
- « Matériel reçu le … » (aucune réception datée dans le semis) ; photo datée dans le futur ; garanties saisies.
- Atlas : la mort du lien du 23 déc. au troisième jour de pose se déduit de la règle, non vue.
- Le choix des photos et leur relecture ont été faits par l'appel de l'écran, pas au doigt ; boutons de relecture vus. La photo
  ouverte en grand n'a pas été confirmée. WhatsApp et Appeler : liens lus, non ouverts. Pas de vrai téléphone.

## Données changées
- Remis et relu : lead 2400 (civilité, commercial), lead du chantier 69, prénom et nom des comptes `demo_resp` et `rev_solo`,
  date de Fassi (70) : 26 décembre, « à confirmer ». Un autre relecteur déplaçait les dates de 69 et 70 en même temps.
- Reste sur 70 : dans le fil, trois propositions, trois confirmations et les déplacements de date ; les tâches créées par les
  propositions (793, 798, une autre au numéro non relevé), état final non relu.
- Reste sur 73 : photos 148, 149, 150 « retirées » (elles n'avaient aucun état avant). Lien du compte rendu du 23 déc. créé puis
  coupé.
- Liens de suivi demandés pour 13 interventions (créés s'ils n'existaient pas), aucun coupé.
