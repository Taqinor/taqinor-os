# CV-B — contre-vérification de R3, R4, R5 (agent neuf, 01/01/2027)

Méthode : adresses rouvertes avec WebFetch. Quand WebFetch rendait un PDF brut, le fichier qu'il venait
d'enregistrer a été lu localement (pdftotext, plus 3 lectures de pages). Aucun WebSearch, aucune commande git.
Budget de 110 appels atteint : 11 points de R3 ne sont pas vérifiés (liste en fin de fichier).
« non retrouvé » = je n'ai pas obtenu la phrase ; ce n'est PAS la preuve que la page ne la contient pas.
Catégories : C = chiffre, M = constat principal (ou cité par la section 3), E = échantillon ou autre.

## R3 — boîtes d'approbation

| id | cat. | verdict | ce que la page dit (court) | écart éventuel |
|---|---|---|---|---|
| R3-02 | M | CONFIRME | « completed tasks and suspended tasks from Outbox tile » | aucune date de reprise |
| R3-52 | E | CONFIRME | « claim, release, or forward » ; « View and add comments » | la page dit aussi « available by default; no customizing » |
| R3-05 | M | CONFIRME | « process several tasks of the same type at the same time » | |
| R3-54 | M | CONFIRME | « will see all tasks » ; restrictions par le profil d'autorisation | |
| R3-08 | E | CONFIRME | activité créée pour tous les approbateurs | |
| R3-09 | M | CONFIRME | délégation « for all records », « forever if left empty » | « personnes à prévenir » non redemandé |
| R3-10 | M | CONFIRME | révocation par l'avatar, trace au chatter, aucun motif de refus | |
| R3-59 | E | CONFIRME | « cannot approve another step for the same record » | |
| R3-11 | M | CONFIRME | bouton Withdraw | |
| R3-58 | M | CONFIRME | une activité par approbateur ; un refus suffit | |
| R3-12 | M | CONFIRME | motif exigé pour refuser | |
| R3-56 | M | CONFIRME | refus un par un, pas depuis « Expenses to Process » | |
| R3-13 | M | CONFIRME | « Items to Approve » ; Approve, Reject, Reassign | |
| R3-16 | M | CONFIRME | le délégué ne voit pas la liste ; e-mails ou vue de liste | |
| R3-60 | M | CONFIRME | pas de notification aux files ni délégués ; pas de réponse depuis Chatter | |
| R3-17 | M | CONFIRME | Approve/Reject, commentaire facultatif, rafraîchir | |
| R3-19 | M | CONFIRME | carte, commentaires, état mis à jour ; 29/10/2026 | |
| R3-20 | E | CONFIRME | demandeur : pas de réaffectation, annulation ; auteur du flux : annulation | |
| R3-64 | C, M | CONFIRME | 28 jours, flux en échec, demande à supprimer à la main | |
| R3-62 | M | CONFIRME | la carte Teams ne se met pas à jour | |
| R3-65 | C | CONFIRME | « After 30 days, any pending steps will time out » ; 27/10/2026 | vaut pour le flux entier |
| R3-22 | C, M | CONFIRME | délégation après 1, 2 ou 5 jours ; échéance en jours ; 26/10/2026 | |
| R3-23 | C, M | CONFIRME | rappels à 2 jours et 3 jours en message privé Slack | la page liste aussi un rappel par E-MAIL à 2 jours, omis |
| R3-24 | M | CONFIRME | offre Plus ; pas de limite par type ; le titulaire garde ses droits | |
| R3-25 | M | CONFIRME | lot par cases ou groupe ; « Request changes » ouvre un échange e-mail | |
| R3-67 | C, M | CONFIRME | une relance par jour et par approbateur | |
| R3-68 | M | CONFIRME | lot ; note de refus facultative | « qui lance le paiement » non redemandé |
| R3-26 | M | CONFIRME | groupées par demandeur, « Approve all », glisser, motif ; 06/11/2026 | |
| R3-27 | M | PARTIEL | motif obligatoire ; 29/10/2026 | « l'approbateur peut corriger le montant » non retrouvé (rendu : « Double-check the amount ») |
| R3-69 | M | CONFIRME | pas de retour à une étape précédente | la mention « dans un lot » non retrouvée |
| R3-70 | C, M | CONFIRME | e-mail hebdomadaire | |
| R3-29 | M | CONFIRME | rapport entier renvoyé, motif requis ; aucun refus en lot décrit | |
| R3-74 | M | CONFIRME | « if the report hasn't been re-approved or paid » | |
| R3-31 | M | PARTIEL | redirection vers le délégué, actions tracées, sort des rapports en attente non dit | date « Clear after » : « facultative » non confirmée |
| R3-34 | M | CONFIRME | demandes en attente renvoyées aux délégués ; 30/12/2026 | |
| R3-35 | M | CONFIRME | retour au responsable habituel ; 12/05/2023, modifié 10/12/2026 | page commerciale |
| R3-36 | M | CONFIRME | « Requests to me > Pending », motif journalisé | |
| R3-71 | M | CONFIRME | retour : push et e-mail ; rejet : e-mail | |
| R3-72 | M | PARTIEL | alerte de dépassement de budget | volet « écart bon de commande / facture » non contrôlé (non redemandé) |
| R3-73 | M | CONFIRME | « The same reason is used for all selected expenses » | |
| R3-37 | M | CONFIRME | retrait, retour au déposant, repli vers les administrateurs | |
| R3-39 | M | PARTIEL | validation par titulaire ou admin ; annulation par l'initiateur ; 03/02/2026 | « motif si besoin » au refus non retrouvé : le motif rendu est celui de la DEMANDE de virement |
| R3-48 | C, M | CONFIRME | apochuski, 05/01/2022, demande qui dort | |
| R3-75 | C, M | PARTIEL | M. S. Bin Saadon, 23/07/2026, demande un rappel à l'approbateur | la citation « notification at Activity too many » non retrouvée (peut-être dans un commentaire non rendu) |
| R3-76 | C, M | CONFIRME | swignall, 05/05/2021, rappels si pas d'action | |
| R3-46 | C, M | CONFIRME | Timo Sivula, prévenir de ce qui attend sa validation | |
| R3-45 | C, M | CONFIRME | Punit Shetty : le responsable reçoit-il un e-mail ? module tiers proposé | question de réglage |
| R3-44 | C, M | CONFIRME | « Test » : deuxième étape non assignée, pas d'e-mail | question de réglage |
| R3-50 | C | CONFIRME | 112 soignants, 30 % par rappel supplémentaire, 10/04/2017 | la page signale un CORRECTIF (2019;19:227) que la lane ne mentionne pas ; contenu non lu |
| R3-78 | E | CONFIRME | conseiller indépendant, 24/07/2026, pas de rappel récurrent natif | |

Recompte du thème « passe inaperçue / pas relancée » : 6 pseudonymes distincts, 6 fils, 3 familles de sites.
Le compte tient ; la formule « six auteurs DISENT que la demande passe inaperçue ou n'est pas relancée » est
gonflée : R3-45 demande si un e-mail part, R3-44 est un problème de paramétrage d'affectation. Quatre auteurs
(48, 75, 76, 46) expriment le problème ; 2 posent des questions de réglage.

## R4 — preuves d'utilisabilité

| id | cat. | verdict | ce que la page dit (court) | écart éventuel |
|---|---|---|---|---|
| R4-01 | C, M | CONFIRME | 9,2 mm et 9,6 mm, 2006 | |
| R4-25 | C, M | CONFIRME | 20 participants droitiers ; 9,6 et 7,7 mm ; plus grand = plus rapide | le rapport se contredit : sa discussion ne conseille rien sous 9,6 mm en série |
| R4-03 | C, M | CONFIRME | 24 × 24 px, AA, cinq exceptions, 16/11/2026 | |
| R4-04 | C, M | CONFIRME | 44 × 44 px, AAA, 09/11/2026 | |
| R4-05 | C, M | CONFIRME | 48 dp, environ 9 mm, 8 dp | |
| R4-26 | C | CONFIRME | 48 dp, 8 dp, 7-10 mm ; « no longer maintained » | |
| R4-27 | C, M | CONFIRME | 1 cm × 1 cm ; A. Harley, 05/05/2019 | |
| R4-07 | C, M | CONFIRME | 1 333 / 780 ; 49, 36, 15 % ; ignorer les dessins (commentaire 2017) | |
| R4-08 | C, M | CONFIRME | 1 095 / 1 009 ; 79,7/38,2 ; 21,5/6,8 ; 17,7/0,8 ; p < .001 ; nombre non testé | |
| R4-28 | C, M | CONFIRME | 88, 206, 68 ; 0,86 contre 0,84 « very small » ; conclusion : pas de gêne | nuance omise : interaction chez les participants à forte « vigilance » réseaux sociaux ; en exp. 3 l'effet de « présence » vient du distracteur non social |
| R4-09 | C, M | CONFIRME | 237 ; groupées 3 fois par jour ; anxiété sans aucune notification ; 2019 | |
| R4-29 | C, M | CONFIRME | 30 (12 bureau) ; 1,9/2,6 ; 3,9/3,4 ; 2,9/1,8 ; 2,0/2,0 ; 73,3 % ; 2015 | |
| R4-30 | C | CONFIRME | 15 ; 63,5 (résumé) contre 65,3 (corps) ; rho 0,356 | |
| R4-10 | M | CONFIRME | une semaine puis 3 semaines, apparence changeante | |
| R4-31 | E | CONFIRME | pastille passive, facile à manquer ; 17/01/2024 | |
| R4-17 | C | PARTIEL | 86 % ; 03/09/2007 ; effectif non donné | « environ 1/3 ne l'a jamais vue » non retrouvé |
| R4-11 | M | CONFIRME | 3.3.4 AA ; pas de confirmation à chaque enregistrement ; 16/09/2025 | |
| R4-12 | M | CONFIRME | pas de confirmation pour le courant ; 2018, revu 07/08/2026 | |
| R4-32 | M | CONFIRME | l'annulation rassure ; les confirmations ralentissent | |
| R4-33 | M | CONFIRME | pas pour les conséquences sérieuses ; aucune étude ; 27/09/2024 | |
| R4-13 | M | CONFIRME | trois réponses, réversibilité idéale, aucun taux ; 28/03/2017 | |
| R4-15 | M | CONFIRME | deux expériences : l'affichage réduit, pas l'appareil | |
| R4-16 | M | CONFIRME | pilote + 9 expériences ; « performed just as well » ; 20/11/2026 | |
| R4-34 | C, M | CONFIRME | 276 ; pas d'écart pratique ; 11/12/2016 | |
| R4-22 | C, M | CONFIRME | 0,1 / 1 / 10 s ; 1993, note 2014 | |
| R4-35 | C | PARTIEL | 196 ; 0-12 s ; 4 s et 8 s ; 2, 5, 7 % | la variance monte à environ 16 % sur le site familier (attitudes, intentions), omis |
| R4-36 | C, M | CONFIRME | < 1 s rien ; 2-10 s roue ; squelette < 10 s ; 2023, revu 02/09/2026 | |
| R4-24 | C, M | CONFIRME | 134 ; 7 combinaisons ; boucle + squelette ; 06/2024 | |
| R4-37 | M | CONFIRME | jamais de vide total, liens d'action ; 19/09/2021 | |
| R4-38 | M | CONFIRME | 4.1.3 AA ; 04/10/2026 | |
| R4-19 | M | CONFIRME | difficulté à personnaliser ; bons défauts ; aucun taux | |
| R4-20 | C | CONFIRME | 80 %, 12 %, 615 abonnements | clients depuis plus d'un an |
| R4-21 | C, M | CONFIRME | > 750 ; 17 % ; 36 % ; 11 % ; 16/11/2026 | |
| R4-39 | C, M | CONFIRME | > 1 000 ; 25 %, 44 %, 16 % ; 05/11/2025 | |

## R5 — première minute

| id | cat. | verdict | ce que la page dit (court) | écart éventuel |
|---|---|---|---|---|
| R5-01 | C, M | CONFIRME | médiane 5, moy. 4,8 ; 406 sur env. 1 500 | |
| R5-02 | C | CONFIRME | médiane 5, moy. 4,7 | |
| R5-03 | C, M | CONFIRME | 332,85/251,38 p .03 ; 870,72/608,78 p .0001 ; 32 ; 5 jours | |
| R5-04 | C, M | CONFIRME | 252,72/411,36 p .02 | |
| R5-05 | C, M | **FAUX** | « The majority of participants report being most Bored at the beginning of the day (9 a.m.), AND BORED REPORTS PEAK AT 1 p.m. » | les signalements d'ennui sont les plus nombreux à 13 h, pas à 9 h ; début contre fin de journée : tendance seulement (p = .10) |
| R5-06 | C, M | CONFIRME | 40 % des connectés à 6 h ; 15/02/2025 ; hors UE et éducation ; 17/06/2025 | |
| R5-07 | C | CONFIRME | toutes les 2 minutes | |
| R5-08 | C, M | PARTIEL | citation exacte ; 91 réponses | « 15 entretiens » non retrouvé |
| R5-09 | C, M | CONFIRME | 48 % contre 41 % ; 91 ; 9,1 % | |
| R5-10 | C, M | CONFIRME | médiane 5, moy. 4,2 ; 7 sur 10 | |
| R5-11 | C, M | CONFIRME | 46 % faciles d'abord ; 46 % un seul passage | |
| R5-12 | C, M | CONFIRME | 87,7 ; 86 ; 52,6 ; 51 % | |
| R5-13 | C, M | PARTIEL | 16 %, 3 %, 12 % ; 6-19 mai 2018 | « 40 000 utilisateurs » non retrouvé |
| R5-14 | C, M | CONFIRME | temps ou effort = facteur principal ; 15 participants | |
| R5-15 | C, M | PARTIEL | le report monte avec la charge | valeurs « 1,5 % à 11 % au-delà de 20 » (figure 1) non contrôlées |
| R5-16 | C, M | CONFIRME | env. 14 % d'exemples positifs sur 10 551 ; actions Reply, ReplyAll, Forward | |
| R5-17 | C, M | CONFIRME | boîte de réception « by far » ; liste Outlook médiane 2 | |
| R5-18 | C, M | CONFIRME | 9 min 33 s (é.-t. 13 min 15) ; 27 ; 2 semaines ; 2 267 h | |
| R5-19 | C, M | CONFIRME | 27 % au-delà de 2 h | |
| R5-20 | C, M | CONFIRME | fenêtre visible > 75 % reprise plus vite que < 25 % | |
| R5-21 | C, M | CONFIRME | entretiens avec 14 ; échéances et importance | |
| R5-22 | C | CONFIRME | 34 ; 14 jours ; été 2017 ; semaine 1 de référence, sans témoin | |
| R5-23 | M | CONFIRME | aucune différence agrégée entre semaines | le groupe « émotion » DÉCLARE aussi plus de productivité la 1re heure ; « tâche seulement » vaut pour les journaux |
| R5-24 | M | PARTIEL | le souhait de P6 est sur la page | « les rituels existants consistaient en général à faire une liste » non retrouvé |
| R5-26 | C, M | CONFIRME | médiane 55 h ; M. Kerr ; 29/04/2026 ; nombre d'entreprises non donné | |
| R5-26b | M | CONFIRME | « the missing information is » | |
| R5-27 | M | CONFIRME | causes citées, aucune étude | |
| R5-28 | C, M | PARTIEL | environ un tiers ; 39 % ; 38 % ; McCann, 05/02/2026 | effectifs « 1 000 » et « 214 » non retrouvés |
| R5-29 | C | CONFIRME | 26 501 ; 30 ; un mois ; 05/05/2021 | |
| R5-30 | C | CONFIRME | 4 050 ; 22 pays ; août-sept. 2025 ; 40 % | |
| R5-31 | C, M | CONFIRME | 280 ; e-mail n° 1 ; année non donnée | |
| R5-32 | C | CONFIRME | 23 min 15 s ; 08/06/2006 | la page décrit la méthode (36 personnes, 3 jours) sans nommer l'article |
| R5-33 | E | CONFIRME | liste des interventions du jour ; 14/08/2025 | |
| R5-34 | C, M | CONFIRME | 20 ; 12 personnes, 51 contre 68 min | |
| R5-35 | M | PARTIEL | quatre stratégies ; citation P2 | « planifient peu et s'en disent satisfaits » non retrouvé |
| R5-36 | C, M | CONFIRME | code cité 4 fois ; reporter faute de preuves | |
| R5-37 | C | CONFIRME | 8 entretiens ; bords de journée ; 15/09/2023 | |
| R5-38 | C, M | PARTIEL | 7,9 j (figure 5), 33,6 h, 59,8 h ; 7 023 sur 43 101 | « lignes datées de 2004 » : le journal couvre 14/05/2004 au 16/09/2013 |
| R5-39 | C, M | CONFIRME | 350 043 ; 4 h et 5 h | date 09/03/2022 non rendue par la page |
| R5-40 | C, M | CONFIRME | 2 % ; occupés à autre chose | « occupé » est une paraphrase |
| R5-41 | C | CONFIRME | env. 7 300 ; 65 % ; pré-enregistrement sans données ; 24/04/2025 | |
| R5-42 | C, M | CONFIRME | > 300 ; 28 % ; 24/09/2014 | |
| R5-43 | C, M | CONFIRME | un peu plus de la moitié ; 28/08/2018 | |
| R5-44 | M | CONFIRME | « performed just as well » | |

## Comptes

| lane | points | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | non vérifiés |
|---|---|---|---|---|---|---|---|
| R3 | 61 | 45 | 5 | 0 | 0 | 0 | 11 |
| R4 | 34 | 32 | 2 | 0 | 0 | 0 | 0 |
| R5 | 44 | 36 | 7 | 1 | 0 | 0 | 0 |
| total | 139 | 113 | 14 | 1 | 0 | 0 | 11 |

## Constats principaux touchés

- R5, contre-argument « ennui le plus signalé à 9 h » (R5-05) : FAUX. Reste : la majorité des participants dit
  s'ennuyer le plus au début de la journée, mais le pic des signalements est à 13 h. À retirer ou réécrire.
- R3, constat 5 (motif de refus) : « si besoin chez Qonto » (R3-39) non confirmé. Le reste tient.
- R3, constat 10 : « six auteurs disent » est gonflé ; quatre disent le problème, deux posent un réglage.
- R3, constat 2 : le volet « écart de facture » (R3-72) non contrôlé ; la partie SAP (R3-53) non vérifiée.
- R3, constat 6 : « Hold » (R3-30) non vérifié.
- R3, constat 11 : seul R3-62 est vérifié ; R3-61 et R3-63 ne le sont pas.
- R3, constat 10 : la relance manuelle Teams (R3-66) non vérifiée à la source (le conseiller de R3-78 la cite).
- R3, « à garder/à éviter » Spendesk : « dans un lot » (R3-69) non retrouvé ; le risque reste une déduction.
- R5, constat 4 : valeurs chiffrées de R5-15 non contrôlées, tendance confirmée.
- R5, constat 8 : R5-24 et R5-35 partiels (phrases non retrouvées).
- R5, constats 9 et 10 : R5-38 (dates du journal : 2004-2013) et R5-28 (effectifs) partiels ; le sens tient.
- R4 : aucun constat principal touché.

## Sources refusées
Aucune lors de cette vérification (aucun 403 ni 429 sur les adresses rouvertes).

## Textes adressés aux agents
Aucun relevé dans ce que l'outil a rendu.

## Non vérifiés faute de budget (ils gardent le statut de la lane, sans contre-vérification)
R3-04, R3-53 (PDF SAP) ; R3-55 (KBA 3130484) ; R3-57 (Odoo Approvals 19) ; R3-14, R3-61 (PDF Salesforce) ;
R3-63 (module Microsoft « 3-respond ») ; R3-66 (support Microsoft) ; R3-28 (Spendesk Slack) ;
R3-30 (Expensify Hold) ; R3-77 (fil Microsoft 5645049). R3-77 est le seul point du thème « manque de lot ».
Dans des points vérifiés, restent aussi non contrôlés : valeurs de la figure de R5-15, volet facture de R3-72.
