# Suivi commercial — synthèse de la recherche avant la maquette

Écrit le 27/12/2026. Périmètre : la file des relances, le script d'appel, le report, le passage d'étape, le contrôle du
suivi et le cockpit d'équipe. La fiche du lead et la liste des leads sont à une autre session : ce qui les touche est marqué
« demande à la session fiche ».

**Version 4 du 27/12 : ce qui a changé.** Un contre-lecteur neuf a relu la version 3 (`CONTRE-LECTURE-FINALE.md`).
1. Quatre règles manquaient pour dessiner : l'ordre de la file (EX-76), ce qui cède dans la ligne (EX-56), les gestes visibles
   (EX-57), ce qui passe au-dessus de la file (EX-65).
2. Sept exigences s'ajoutent (EX-76 à EX-82). Quatre passent de FERME à PROBABLE : EX-10, 45, 54 et 57.
3. Il reste six questions. Trois sont réécrites, car vous en aviez déjà tranché une partie. Celle du week-end devient un écart
   (section 4.3).
4. Dix-sept « fini quand » sont réécrits pour pouvoir se prouver sur l'ERP d'essai.
5. Deux listes s'ajoutent : les choix pris à votre place (6 bis) et les demandes aux autres sessions (section 9).
6. Cinq points de la contre-lecture ne sont pas repris tels quels, avec la preuve (section 4.2).

**État.** Sept rounds lus. L'arrêt de la recherche est une décision : la règle n'est pas remplie à la lettre (section 8). Z11, Z12 et
Z13 n'ont pas été recontrôlés.

**D'où viennent les chiffres.** Chaque chiffre porte le code de son fichier.

| Code | Fichier | Ce que c'est |
|---|---|---|
| PROD | `comprendre/03-production.md` | la vraie base, lue seulement, du 28/09 au 27/12/2026 (90 jours) |
| ÉCRAN | `comprendre/04-ecrans-reels.md` | nos écrans regardés sur l'ERP d'essai |
| GESTES | `comprendre/05-taches-comptees.md` | trois tâches, gestes comptés |
| CODE | `comprendre/01-moteur-serveur.md` et `comprendre/02-ecrans.md` | notre code lu, pas essayé |
| CODE-06 | `comprendre/06-questions-au-code.md` | douze questions précises posées à notre code, lu et pas essayé |
| Z4 | `recherche/Z4-mesures-de-nos-ecrans.md` | nos écrans mesurés dans le navigateur |
| R1 à R7, Z2, Z3, Z6, Z7, Z8, Z11, Z12, Z13 | `recherche/` | ce que font et disent les autres ; « R1-2 » est le constat 2 du fichier R1 |
| Z1, Z5, Z10 | `recherche/` | les trois recontrôles, faits par des agents neufs. Ils font foi sur les autres |

Les comptes sont nommés « compte A, B, C, D ». Aucun nom de client n'apparaît.

---

## 1. En une page : les dix choses à retenir

1. **La file marche, mais elle est cachée.** 2 313 étapes faites en 90 jours, dont 88 % le jour prévu (PROD). Pourtant la
   première ligne commence à 1 713 pixels du haut du cockpit, soit au deuxième écran (Z4). Vous avez décidé « la file en
   tête » : aujourd'hui elle est en quatrième.
2. **Le geste le plus fréquent est l'un des plus longs.** 998 messages sur 1 169 n'ont pas eu de réponse (PROD). Le noter
   demande 4 clics (GESTES). Les outils lus en demandent 1 ou 2, d'après leur documentation (Z2-6, non recontrôlé).
   Le serveur accepte déjà de tout noter en un seul appel : c'est un travail d'écran (CODE-06).
3. **On n'appelle presque jamais depuis l'ERP.** Le numéro y a été composé au moins 23 fois, pour 1 143 appels notés (PROD). La
   commerciale appelle depuis son téléphone, et le numéro n'est pas sur la ligne (GESTES). Personne ne sait combien de fois le
   script est ouvert : ce n'est pas compté (Z7-1).
4. **Les retards ne sont pas chez la personne qui travaille la file.** 49 étapes sont en retard, aucune chez le compte A, qui
   fait 90 % du travail (PROD). Un contrôle qui la surveille vise à côté.
5. **342 échéances tombent à 18 h, quand presque personne ne travaille.** 39 étapes seulement ont été faites après 18 h
   (PROD). Elles glissent au lendemain. 18 h est le milieu de la fourchette que
   vous aviez fixée le 21/09, pas une erreur (question 1).
6. **Le week-end attend le lundi, et cela se voit au devis.** 69 demandes sont arrivées un week-end. Le premier geste vient
   34,2 heures après en médiane, et 40 des 63 fiches étudiées ont attendu plus de 24 h. 46 % de ces demandes arrivent au
   devis, contre 61 % de celles des heures de travail (PROD). C'est un lien, pas une preuve : ces clients sont peut-être moins
   décidés.
7. **Nos lignes sont deux fois trop hautes, et sept éléments s'y touchent.** 117 pixels sur ordinateur, 211 à 370 sur
   téléphone (Z4). Notre module Tâches tient en 44 pixels sur ordinateur et 52 sur téléphone (code relu). Et après chaque geste,
   la file entière est redemandée au serveur (CODE-06).
8. **La même couleur dit « attention » et « cliquez ici ».** En thème sombre, l'or de l'alerte et l'or des boutons sont
   identiques (R7-36, confirmé par Z5). Deux textes sont trop pâles en thème clair (Z5).
9. **On ne sait pas encore combien de dossiers sortent du suivi.** Un premier comptage en trouve 25 sans étape prévue, un second,
   plus strict, en trouve 2 (PROD). L'écart n'est pas expliqué. On connaît en revanche les chemins : le plus net est « Arrêter la
   cadence », qui retire tout et ne repose rien (CODE-06).
10. **Les chiffres célèbres de la vente ne tiennent pas.** « 5 minutes », « 80 % après 5 relances » : études d'éditeurs ou
    sondage de 1942 (R4-1 et R4-9, confirmés par Z5). Nos exigences partent de nos propres chiffres.

---

## 2. Notre usage aujourd'hui

### 2.1 La production, 90 jours (PROD)

| Sujet | Chiffres |
|---|---|
| Volume | 2 848 étapes dues : 2 313 faites, 484 retirées par le moteur, 43 ouvertes, 8 sautées |
| Qui | compte A : 2 089 étapes sur 2 313 (90 %) ; B : 183 ; C : 40 ; D : 3 |
| Rythme | 31 étapes par jour travaillé en médiane, 153 le jour le plus chargé |
| Ponctualité | 2 035 faites le jour dit (88 %), 97 le lendemain, 64 avec 7 jours de retard ou plus |
| Reports | 112 étapes (4 %) ; 83 avec une date convenue avec le client ; 20 reportées deux fois ou plus |
| Heures | travail de 8 h à 17 h, pointe à 11 h ; 39 étapes après 18 h ; 9 le samedi ; 0 le dimanche |
| Lundi | 795 étapes faites, un tiers de la semaine |
| Appels | 1 143 : 675 non joints (59 %), 179 joints, 117 refus, 64 à rappeler, 8 visites acceptées, 100 sans aucune issue |
| Messages | 1 169 : 998 sans réponse (85 %), 77 réponses, 27 à rappeler, 17 refus, 50 non classés |
| À quel appel on joint | sur 215 fiches appelées : 99 au 1er, 25 au 2e, 17 au 3e, 15 du 4e au 7e, 59 jamais |
| Quand ça décroche | 11 h et 12 h : 36 % ; 16 h : 32 % ; 9 h : 25 %. Jeudi 39 %, vendredi 38 %, lundi 25 % |
| Demandes neuves | 273 : 103 en heures ouvrées, 101 en semaine hors heures, 69 le week-end |
| Premier geste (médiane) | 0,5 h en heures ouvrées ; 10,9 h hors heures ; 34,2 h le week-end |
| Jamais appelées | 58 fiches sur 273 : 31 chez B, 16 chez A, 10 chez D |
| Encore en retard | 49 étapes : 24 chez B, 16 chez D, 4 chez C, 5 sans responsable ; âge médian 13 jours. L'écart avec les 43 « ouvertes » n'est pas expliqué dans le fichier |
| Sorties du suivi | non établi : 25 fiches récentes sans étape au premier comptage, 2 au second, avec un filtre plus strict |
| Appareil | ordinateur : 2 071 « Fait » ; téléphone : 362 |
| Notes | 342 étapes sur 2 315 portent une note (15 %), 27 caractères en médiane |
| Réglages d'équipe | 2 équipes déclarées, 0 objectif, 0 absence |

Ces taux sont des constats, pas des preuves : l'heure d'appel n'est pas tirée au sort.

**Le délai change-t-il le résultat ?** 238 fiches arrivées entre 90 et 14 jours avant la lecture, sans l'import d'essai (PROD).

| Premier geste | Fiches | Jointes au téléphone | Arrivées au devis |
|---|---|---|---|
| Moins d'une heure | 57 | 63 % | 64 % |
| 1 à 4 heures | 21 | 71 % | 52 % |
| 4 à 24 heures | 77 | 64 % | 53 % |
| Plus de 24 heures | 67 | 56 % | 49 % |
| Aucun geste noté | 16 | 0 | 31 % |

| Arrivée de la demande | Fiches | Jointes au téléphone | Arrivées au devis |
|---|---|---|---|
| Semaine, 9 h à 18 h | 93 | 61 % | 61 % |
| Semaine, hors heures | 82 | 56 % | 50 % |
| Week-end | 63 | 57 % | 46 % |

Joindre le client dépend peu du délai. Arriver au devis baisse quand on tarde. **C'est un lien, pas une cause** : les demandes du
soir et du week-end viennent peut-être de gens moins décidés. Avec 3 signatures, on ne peut rien dire de la vente.

### 2.2 Les écrans mesurés (Z4, ÉCRAN)

| Mesure | Suivi, ordinateur | Suivi, téléphone | Cockpit, ordinateur |
|---|---|---|---|
| Début de la première ligne | 952 pixels | 1 545 pixels | 1 713 pixels |
| Hauteur d'une ligne | 117 pixels | 211 à 370 pixels | 117 pixels |
| Lignes dessinées d'un coup | 364 | 364 | 393 |
| Éléments à toucher par ligne | 7 | 7 | 7 |
| Hauteur des boutons | 32 pixels | non mesurée bouton par bouton ; 5 cibles sur 3 037 sous 44 pixels (Z4, corrigé) | 32 pixels |

- L'écran de l'ordinateur fait 900 pixels de haut : la file n'est visible à l'ouverture nulle part (Z4).
- Le cockpit mesure environ 79 000 pixels. Les blocs placés après la file sont à plus de 74 000 pixels : personne ne les voit
  (Z4).
- La liste arrive en 3,7 secondes et pèse 598 kilo-octets pour 393 lignes (ÉCRAN).
- Une seconde après chaque geste, la file entière est redemandée. Le suivi, lui, ne relit que la fiche touchée (CODE-06).
- Sur un écran tactile, une règle générale impose 44 pixels aux boutons (code relu, `01-base.css:273-283`).
- L'ERP d'essai a beaucoup de vieux retards. Le nombre de lignes n'est pas celui de la production ; la hauteur d'une ligne et
  la place de la file, si.

### 2.3 Trois tâches, gestes comptés (GESTES)

| Tâche | Gestes chez nous | Ce qui coûte |
|---|---|---|
| Message resté sans réponse | 4 clics : WhatsApp, Fait, Pas de réponse, Confirmer | 7 réponses au choix ; rien ne mène à la ligne suivante |
| Noter un appel | au moins 4 clics, plus un long défilement | numéro absent de la ligne ; numéro et issues tout en bas du script |
| Reporter | 4 gestes | 9 h par défaut ; aucun choix rapide ; deux chemins différents |

Seuls quelques gestes ont été vus à l'écran : atteindre la file, « Fait », le choix de la réponse et « Confirmer ». Les autres sont
lus dans le code et restent à rejouer (GESTES).

### 2.4 Ce qui n'est pas mesuré

- Le temps passé par étape. 664 enchaînements sur 2 215 durent moins d'une minute (PROD). Cela peut être des envois en
  série ou des cases cochées sans rien faire : on ne sait pas.
- La vraie réponse du client sur WhatsApp : l'ERP ne lit pas WhatsApp.
- La vraie durée et la vraie heure des appels : ils partent d'un téléphone.
- D'où viennent les 100 appels sans issue. Le serveur exige pourtant une issue pour fermer un appel (CODE-06).
- Combien d'étapes tombent la nuit ou le week-end à cause d'un report (CODE-06).
- Quand et où la commerciale utilise son téléphone (Z11).
- Combien de fois le script d'appel est ouvert, et combien de réponses en sortent (Z7-1).
- Ce que la commerciale pense de l'écran : personne ne le lui a demandé.
- La file du cockpit sur téléphone : elle n'était pas chargée après 5 secondes (Z4).

---

## 3. Les trois axes, point par point

« Confirmé » veut dire relu par un agent neuf (Z1, Z5 ou Z10). Sans mention, le constat n'est pas recontrôlé.

### 3.1 Fonctionnalités

| Point | Les meilleurs | TAQINOR | Écart | Proposition |
|---|---|---|---|---|
| Ce qui entre dans la file | Close y met les réponses et les appels manqués, plus ancien d'abord (R1-1, confirmé) | des étapes datées ; une demande de rappel ou un devis rouvert y crée déjà une ligne (CODE) | une réponse sur WhatsApp n'y entre que si on la note | un groupe « Le client nous attend », tout en haut |
| Pourquoi la ligne est là | Salesloft montre le signal sur chaque tuile (R1-5, confirmé) | libellé d'étape et quatre pastilles (ÉCRAN) | il faut interpréter | une phrase : ce qui s'est passé, puis quoi faire |
| Ordre de la file | Close : du plus ancien au plus récent (R1-1, confirmé) | retards d'abord, puis aujourd'hui par heure (code relu) | l'ordre n'est écrit nulle part | garder l'ordre, l'écrire en une phrase |
| Fiche sans suite | Pipedrive en fait un état visible (R1-2, confirmé) ; Kommo : une prochaine action par dossier (R5-8, confirmé) | 25 ou 2 fiches selon le comptage (PROD) ; « Arrêter la cadence » ne repose rien (CODE-06) | une fiche peut rester vide | aucune fin sans suite ni décision ; une liste « Sans suite », à part des retards |
| Heure des étapes | Apollo : le week-end passe au lundi, une heure fixée est gardée (Z3-4 bis, confirmé) | 342 échéances à 18 h (PROD) ; un report peut pousser les suivantes la nuit ou le week-end (CODE-06) | l'heure ne correspond pas au travail réel | étapes calculées dans les heures travaillées ; heure promise au client gardée (question 1) |
| Demandes du week-end | conseil d'un éditeur : les traiter en premier (Z3-1, confirmé ; aucune mesure) | 34,2 h d'attente médiane (PROD) | rien ne les distingue le lundi | groupe « Arrivées depuis vendredi soir » |
| Vieux retards | Outreach conseille le ménage ; un blog donne quatre décisions (R1-16, confirmé) | 49 étapes, 13 jours d'âge médian (PROD) | aucun geste de tri | sur la ligne : faire, reporter, confier, classer |
| Absence | Salesloft décale les échéances entre deux dates (R1-20, confirmé) ; aucun retour automatique trouvé (Z11-23) | dates, motif et remplaçant existent, mais aucune étape ne bouge (Z11) ; 0 absence déclarée (PROD) | l'absence cache le retard sans traiter le travail | dire ce qui tombe pendant l'absence ; reporter au retour, sauf les rappels promis |
| Passer la main | Pipedrive : un compte fermé garde ses dossiers (Z11-19) | « Confier mes dossiers » existe : tout ou rien, sans retour (Z11) ; une étape n'a pas de responsable propre | on ne peut pas confier une partie | choisir les fiches à confier ; signaler les comptes fermés |
| Dossiers froids | ServiceTitan sépare jamais tenté, injoignable, contacté (Z11-11) | la « Liste froide » existe : 10 proposés, 30 au plus ; elle ne montre rien avant la prise (Z11) | on prend à l'aveugle | voir la liste avant de prendre |
| Client qui répond | l'arrêt automatique vaut surtout pour l'e-mail ; WhatsApp nulle part (R1-17, en partie) | la réponse se note depuis une étape ouverte | rien pour une réponse hors plan depuis la file | « Il a répondu », en deux gestes, sur toute ligne |
| Issue d'un appel | HubSpot : liste courte (R1-21, confirmé) ; Outreach dit ce que l'issue déclenche (R1-22, confirmé) | la suite est annoncée ; 100 appels sans issue (PROD) | une porte laisse passer | aucun appel fermé sans issue |
| Message envoyé | aucun des quatre outils étudiés ne fait saisir « sans réponse » (Z2-3) | réponse à choisir parmi 7 (GESTES) | on saisit un non-événement 998 fois | un seul geste (question 4) |
| Montant du devis | Housecall Pro l'écrit sur chaque carte, Jobber dans sa liste (Z12-2) | la ligne donne la référence du devis, pas son montant (code relu) | on rappelle sans savoir ce que vaut le dossier | le montant TTC sous la ligne en cours, après devis |
| Numéro faux | RaiseMore retire le numéro et garde la personne (Z13-1) | deux issues : la cadence continue, ou la fiche passe Perdu (code relu) | on rappelle un numéro mort, ou on perd un client joignable autrement | « numéro à corriger », et « pas sur WhatsApp » à part |
| Demander une décision | en concession, le vendeur passe la main au chef, qui a sa liste (Z12-1) | rien dans la file ; l'accord sur une remise a son propre réglage dans le devis (code relu) | la demande part à côté de l'ERP | la remarque marche dans les deux sens |
| Devis rouvert | Aurora signale chaque ouverture (R2-1, confirmé) | une seule étape posée, jamais doublée (code relu) | rien ne distingue un devis périmé rouvert | le dire sur la ligne |
| Changement d'étape | HubSpot avance d'office sur une preuve de contact (Z8-1, confirmé) ; aucune page lue ne montre de message (Z8-8, confirmé) | la réponse fait avancer la fiche, aucun message ne le dit (CODE-06) | la personne ne le voit pas | le dire après coup, avec « Annuler » |
| Choix fait à la main | HubSpot n'y touche plus après un recul (Z8-2, confirmé) | un recul ou un Froid posé à la main peut être défait (CODE-06) | la machine écrase la personne | le choix de la personne tient |
| Passage au Froid | aucune mise en dormant automatique par défaut dans les pages lues (Z8-1, confirmé) | six familles de passages automatiques (CODE-06), dont un sans raison écrite (CODE) | sortie muette | toujours une raison, et une liste des sorties récentes |
| Retards dans le contrôle | Salesloft oublie ceux qui restent ouverts (R1-24, confirmé) | deux calculs peuvent se contredire pendant un congé (CODE) | chiffre discutable | compter l'encore ouvert, un seul calcul |
| Contrôle par exceptions | Pipedrive : retards et dossiers sans suite, deux cartes d'un même onglet (Z8-16, en partie) | contrôle présent ; il ne mène qu'à la fiche (CODE) | on constate, on n'agit pas | chaque liste permet d'agir |
| Résumé du matin | HubSpot : court, à 8 h, jours ouvrés (R1-26, confirmé) | un avis part à 8 h 30, sans parler des étapes de la file (CODE) | il manque l'essentiel | un message court sur la file ; rien s'il n'y a rien |

### 3.2 Facilité d'usage

| Point | Les meilleurs | TAQINOR | Écart | Proposition |
|---|---|---|---|---|
| Voir son travail en arrivant | Close : une seule boîte à traiter, qui réunit tout (R1-1, confirmé) | 952 à 1 713 pixels plus bas (Z4) | un défilement au suivi, deux au cockpit | la file en tête, le reste après |
| Noter « pas de réponse » | 1 à 2 gestes (Z2-6) | 4 (GESTES) | le double ou plus | un toucher, puis « Annuler » |
| Appeler | Pipedrive envoie l'appel vers le téléphone (Z2-1) | numéro composé au moins 23 fois dans l'ERP pour 1 143 appels (PROD) | l'écran ne colle pas à l'usage | numéro lisible sous la ligne en cours ; « Appeler » compose au téléphone |
| Reporter | Close : jours nommés, week-ends sautés (Z2-10) ; Attio : Demain, Semaine prochaine (R1-11, confirmé) | 4 gestes, 9 h par défaut (GESTES) | pas de choix rapide | boutons datés en clair |
| Après un geste | Zendesk ouvre le suivant (R6-1, confirmé) ; Close et HubSpot offrent « suivant » (R6-3, confirmé) | rien ne se passe (GESTES) | on cherche sa ligne | la suivante est marquée, on reste libre |
| Voir la fiche | liste plus panneau à côté (R6-6, confirmé) | cliquer sur le nom quitte la file, sans retour (ÉCRAN) | on perd sa place | panneau à côté, file intacte |
| Se corriger | 5 à 30 secondes chez Gmail (Z6, question 2, confirmé par Z10) ; les autres durées de R6-10 ne sont pas contrôlées | annulation 24 h, refusée dans plusieurs cas ; dans la file, elle s'arrête à la session (CODE-06) | on ne la trouve plus, ou elle refuse | bandeau, plus liste « Fait aujourd'hui » |
| Clavier | Close se traite sans souris (R1-10, confirmé) | aucun raccourci (GESTES) | — | quelques touches, jamais pour fermer ou archiver |
| Téléphone | cibles de 1 cm (NN/g), 48 dp (Android), 44 pt (Apple) (R6-30, confirmé) | une à deux lignes par écran (Z4) | trop peu de lignes | vraie version téléphone de la ligne |
| Retour d'appel | Pipedrive sur iPhone ne pose la question que si l'appel a décroché (Z11-1) | aucune question au retour ; 675 appels sur 1 143 ne décrochent pas (PROD) | l'essai se note à la main | la question vient toujours, « Pas de réponse » en premier |
| Pendant l'appel | l'issue se note au même endroit que le script chez HubSpot et Close (Z7-7, confirmé) ; réponses à cocher chez noCRM (Z7-6, confirmé) | numéro et issues tout en bas (CODE) ; un message à l'écran par réponse (Z7) | long défilement, bruit | numéro et issues toujours visibles ; cocher sans bruit |
| Forme du script | une trame à parcourir, pas un texte à réciter (Z7-10, confirmé) ; Close se passe de texte (Z7-5, confirmé) | cinq questions au plus, votre décision du 21/09 (Z7) | peu lisible en parlant | forme courte sous la ligne en cours pour l'habituée ; script entier ouvert pour une recrue |
| Rien à faire, chargement, panne | dire l'état, proposer un geste (R6-20, confirmé) ; forme grise pendant l'attente (R6-21, confirmé) | même phrase pour « rien » et « filtré » ; des blocs s'effacent en silence (CODE) ; pas de « Réessayer » au premier chargement (CODE-06) | on croit avoir fini | trois états, trois textes, un « Réessayer » |
| Liste restée ouverte | VinSolutions relit sa liste toutes les 5 minutes (Z12-3 ; une source, 2018) | aucune relecture seule trouvée dans la file (code relu) | une demande neuve ne se voit pas | l'annoncer au retour sur l'onglet, sans rien déplacer |
| Longue liste | — (aucune référence recontrôlée) | 393 lignes dessinées d'un coup (Z4), et toute la liste redemandée après chaque geste (CODE-06) | 3,7 s d'attente (ÉCRAN) | n'afficher que le nécessaire ; après un geste, ne relire que la fiche touchée |

### 3.3 Beauté

| Point | Les meilleurs | TAQINOR | Écart | Proposition |
|---|---|---|---|---|
| Hauteur de ligne | Carbon : 24 à 64 pixels, 64 pour deux lignes de texte (R6-15, confirmé) | 117 (Z4) ; notre module Tâches : 44 sur ordinateur, 52 sur téléphone (code relu) | presque le double | 64 au plus |
| Texte trop long | Basis et Apple : choisir ce qu'on coupe, et laisser lire le tout (Z13-6) | nom et étape coupés à la fin, sans texte entier au survol (code relu) | on perd peut-être l'utile | nom et heure promise jamais coupés |
| Gestes sur la ligne | Front a caché ses actions : une quinzaine d'auteurs recomptés s'en plaignent (R7-20, confirmé) | 6 boutons, plus le nom (Z4) | trop, mais rien de caché | quatre gestes au plus, selon le canal ; le reste sous « Plus » |
| Couleur d'alerte | un seul rouge, sur l'urgent (R7-41, confirmé) | l'or de l'alerte est l'or des boutons (R7-36, confirmé) | l'œil ne trie pas | une couleur d'alerte à part |
| Retard | Todoist replie la section (R7-4, confirmé) ; jamais la couleur seule (R7-40, confirmé) | « En retard » écrit deux fois par ligne (ÉCRAN) | mur de pastilles | une section comptée ; l'âge en mots |
| Contraste des textes | 4,5 pour 1 au minimum (R7-35, confirmé) | 1,89 et 3,03 sur deux textes en clair (Z5) | illisible pour certains | corriger, puis une garde automatique |
| Ce qui domine | Linear met la navigation en retrait (R7-30, confirmé) | contrôle, cartes et chaîne passent avant la file (Z4) | la file n'est pas l'héroïne | un seul bloc fort, le reste discret |
| Chiffres | même largeur pour comparer (R7-50, confirmé) ; toujours un repère (R7-51, confirmé) | un nombre isolé sans nom sur chaque ligne (ÉCRAN) | on ne sait pas le lire | aucun nombre sans son nom |
| Texte à dire | à distinguer de ce qu'il faut savoir (Z7-18, Z7-19, déduction) | 12 et 14 pixels mélangés (Z7) | on cherche sa phrase | la phrase en 16 pixels, le reste discret |
| Mouvement | court, et coupé si l'utilisateur le demande (R7-60, R7-62, confirmés) | rien au départ d'une ligne | on doute que ce soit pris | repli bref après un clic, aucun après une touche (Z13-7) |
| Arabe | isoler chaque nom (R7-70, confirmé) | non fait dans la file | ponctuation et numéros déplacés | isoler noms et notes |
| Ton | titre accueillant, un geste (R7-26, confirmé) | « Indisponible pour le moment », sans suite (CODE) | sec, sans issue | une phrase, un geste |

**Ambiance proposée (goût, assumé) :** calme, nette, franche, compacte, encourageante (R7).

---

## 4. Ce qui ne tient pas

### 4.1 Chiffres célèbres démontés

| On entend | Ce que c'est vraiment | Ce qu'on en fait |
|---|---|---|
| « Rappeler dans les 5 minutes multiplie par 100 » | étude d'éditeur de 2007, 6 entreprises. Elle mesure le contact, pas la vente (R4-1, confirmé) | chez nous, joindre dépend peu du délai : 63 % sous une heure, 56 % après 24 h (PROD). Aucune exigence ne cite ce chiffre |
| « 80 % des ventes après 5 relances » | sondage de 1942, moins de 40 personnes (R4-9, confirmé) | rien |
| « 391 % de mieux en une minute » | éditeur, 2012 (R4-4, non recontrôlé) | rien |
| « 44 % des vendeurs abandonnent après un appel » | aucune source d'origine trouvée (R4-9) | rien |
| « 93 % des ventes joints avant le 6e appel » | ne porte que sur les clients gagnés (R4-6, non recontrôlé) | nos chiffres : 141 des 156 fiches jointes l'ont été en trois appels (calcul sur PROD) |
| « Il faut contrôler pour que ce soit fait » | sur des demandes venues du marketing, comme les nôtres, le contrôle par le chef va avec moins de suivi (R4-15, confirmé ; un lien, pas une cause) | contrôle par exceptions, sans note ni classement |

### 4.2 Constats retirés ou corrigés par les contrôles

- **Retiré** : « presque rien n'est montré quand la file est vide ». Close montre un écran « tout est fait » (Z1, sur R1-30).
- **Retiré** : la phrase sur les modèles de message de Kommo dans R5-12 (Z1).
- **Illisibles, donc non utilisés** : R2-3, R2-8, R5-30 (Z1) et R4-13 (Z5).
- **Corrigé** : les suggestions de HubSpot expirent seules, même si rien n'a été fait (R1-4). À ne pas copier.
- **Corrigé** : après l'appel, la fenêtre de Pipedrive s'ouvre sur l'ordinateur, pas sur le téléphone (R1-29).
- **Corrigé** : « tous nos textes ont un contraste suffisant » est faux. Deux textes échouent (R7-36).
- **Corrigé** : « retirer la ligne avant la réponse du serveur n'est appuyé par personne » est faux, un éditeur le recommande
  (R6-25). Nous gardons quand même l'attente du serveur : voir 4.4.
- **Corrigé dans nos propres chiffres** : « 191 fiches sans suite » est devenu 25, puis **2** avec un filtre plus strict (sans
  les clients qui ne veulent plus être contactés, sans l'import d'essai). L'écart entre 25 et 2 n'est pas expliqué (PROD).
  Aucune exigence ne s'appuie donc sur 191, 25 ou « 18 plans finis sans suite ».
- **Retiré** : « 88 % d'enquêteurs ne notent pas un essai raté » (Z6-14). La question portait sur un logement où l'on ne frappe
  pas, pas sur un appel composé (Z10). « Pas de réponse » en un geste tient par nos propres chiffres.
- **Retiré** : « GoHighLevel repose une étape au créneau suivant » (Z3-4). Il ne retarde que des envois automatiques. Le précédent
  est Apollo, pour le week-end seulement (Z10). **Déplacer une étape du soir est notre décision**, pas une pratique relevée.
- **Retiré** : une voix sur les attentes sans date (Z3-12) et une sur les feuilles qui gênent (Z7-15) : un seul auteur chacune.
- **Corrigé** : « le texte lu s'entend » a 3 auteurs clairs, pas 6 ; « utile au débutant » en a 4, pas 2 (Z7-15).
- **Corrigé** : « chez HubSpot, un retard efface la prochaine activité » date de plaintes de 2018 à 2024. Pour les prospects, l'aide
  actuelle dit l'inverse (Z8-15).
- **Corrigé** : garder la ligne après un échec n'est pas une pratique établie. Un outil lu la fait disparaître (Z6-12). C'est notre
  choix.

**Points de la contre-lecture finale non repris tels quels, preuve à l'appui**
- *« Sept poses d'étape ne vérifient pas ne plus contacter »* (CL-22) : faux pour trois. Elles vérifient (`cadence_plan.py:754`,
  `cadence_filet.py:186-189`, `cadence_signaux.py:279` et `:369`). La passation est gardée par son seul appelant
  (`cadence_reponses.py:225-231`). Le rappel demandé par le client passe exprès (`cadence_signaux.py:592-617`, D-APUB-1). La liste
  du script est donc en partie périmée : EX-79 ne vise que les deux qui restent.
- *« 0 retard pendant l'absence crée une exception »* (CL-13) : non, c'est déjà votre règle (`cockpit-controle-suivi.md:19-21`) et déjà
  le calcul (`controle_suivi.py:216-225`). EX-10 et EX-23 ne se contredisent pas.
- *« Sans ouverture, le bouton est absent »* (CL-12) : le code prévoit exprès une case, « jamais un blocage », car le message a pu
  partir du téléphone (`RelanceEtapeRow.jsx:1357-1384`). Le geste unique demande l'ouverture ; la case reste.
- *« 16 h n'a aucun appui »* (CL-09) : 16 h est dans votre fenêtre du 01/11 et dans nos chiffres, 32 % d'appels joints
  (`03-production.md:33`). Le reste de CL-09 est appliqué.
- *« Un à deux défilements » serait faux* (CL-28) : c'est deux au cockpit et un au suivi (`05-taches-comptees.md:12`). La phrase le dit
  maintenant.

### 4.3 Contradictions entre rapports, et comment on tranche

| Sujet | Les deux versions | Décision |
|---|---|---|
| Hauteur d'une ligne | 150 pixels (ÉCRAN) ; 117 (Z4) | 117 pour la ligne. Une étape occupe environ 185 pixels au cockpit, avec « Arrêter la cadence » et les marges (calcul : 72 700 / 393) |
| Hauteur visée | 56 à 64 (R6, R7) ; 52 chez nous (Z5) ; 44 sur ordinateur (code relu) | 64 au plus, car deux lignes de texte ; le gabarit Tâches si une seule suffit |
| Nombre de gestes visibles | deux (R6) ; quatre (R7) | quatre au plus, selon le canal (EX-57). Rien ne le prouve : la maquette montre les deux versions |
| Place de la file | « en tête » (votre décision, `BRIEF-COMMUN.md`) ; quatrième (code du 30/09) | en tête. C'est un écart à corriger, pas une question |
| Bouton « Appeler » grisé | motif caché dans une bulle (ÉCRAN) ; motif écrit dessous (CODE) | le code relu l'écrit bien sous les boutons. À revoir à l'écran, sans exigence |
| Annulation chez nous | non trouvée (Z2) ; 24 heures (CODE) ; refusée dans plusieurs cas (CODE-06) | elle existe, on ne la retrouve pas, et elle refuse quand la réponse a arrêté le plan ou mis au Froid |
| « Passer » et « Sauter » | employés l'un pour l'autre | « Passer » ne fait rien, « Sauter » ferme l'étape. Deux mots, deux places |
| Passages automatiques vers le Froid | sept portes, puis cinq (Z8) ; la liste de CODE-06 en montre six familles, dont un devis expiré | partir de la liste de CODE-06, un essai par ligne |
| Place du clavier et bandeau « Annuler » | Carbon le donne au bandeau ; Angular le refuse (Z10) | le refuser : le clavier doit rester sur la ligne suivante |
| Boutons au téléphone | 32 pixels (première version de Z4) ; 5 cibles sur 3 037 sous 44 pixels (Z4, corrigé) | le défaut est probablement absent : mesurer en mode tactile (EX-45) |
| Passage du week-end | décidé le 01/11 : samedi 10 h et dimanche 17 h, un week-end sur deux ; en 90 jours, 9 étapes le samedi et 0 le dimanche (PROD) | un écart à corriger, pas une question. Seul le nom de la personne de permanence reste à confirmer (question 2). En attendant, le groupe du lundi (EX-08) rattrape, et l'écart reste affiché |
| Premier contact | deux calculs dans le code (CODE) ; votre règle : heures d'horloge, jours non ouvrés retirés | la règle existe : corriger le code, ne pas redemander |
| Dossier immobile | au contrôle seulement (Z8-22) ; aussi dans la file (Close, Z8-5) | au contrôle : la file ne porte que des étapes datées |
| « Absent, remplacé par » | absent de la première version de ce document ; existe dans le code (Z11) | compléter l'existant, ne rien redessiner à côté |
| Le bouton « Appeler » « n'a servi que 23 fois » | première version de PROD ; correction du 27/12 | les 23 comptent le numéro composé dans l'ERP, pas l'ouverture du script |
| Ligne basse et repères d'appel | 64 pixels au plus (R6, Z5) ; trois questions sous le numéro (Z7) | les repères ne se déplient que sous la ligne en cours ; les autres restent basses |
| Aller à la suivante | ouverture automatique (Zendesk) ; au choix (Front, Close) | la suivante est marquée, jamais ouverte de force |

### 4.4 Les arguments contre nos propres propositions

**Fonctionnalités**
- *Un groupe « Le client nous attend » peut mentir.* L'ERP ne lit pas WhatsApp. Si personne ne note la réponse, le groupe est
  vide alors que des clients attendent. Il faut donc dire à l'écran que ce groupe dépend de ce qu'on note.
- *Le contrôle est peut-être le mauvais remède.* Avec une personne qui fait 90 % du travail (PROD), réattribuer une fois les
  fiches des autres comptes réglerait l'essentiel (Z8).
- *Un relais complet est du travail pour un cas rare.* 0 absence en 90 jours (PROD). Reporter au retour, sauf les rappels promis,
  coûte moins et le client garde le même numéro (Z11).
- *Une liste froide prend du temps aux demandes neuves.* Il en reste 58 jamais appelées (PROD). Aucune source ne compare les deux
  (Z11).
- *Montrer le montant peut faire délaisser les petits devis* (Z12). D'où : aucun tri par montant, et pas de total par groupe.
- *Le vrai faux numéro est peut-être très rare* (Z13). Personne ne l'a compté chez nous. On compte avant de construire.
- *Demander une décision dans l'ERP remplace un message WhatsApp* (Z12). À deux, le message suffit peut-être. D'où : pas de file
  de plus, seulement une réponse sur la même ligne (EX-77).
- *Rendre l'issue obligatoire peut faire écrire n'importe quoi.* Aucune étude ne le mesure dans la vente (Z6).

**Facilité d'usage**
- *Moins de clics peut donner des réponses moins justes* (Z2). 664 enchaînements durent déjà moins d'une minute (PROD). C'est
  pourquoi chaque geste rapide a son « Annuler » et une trace.
- *Le report rapide peut effacer une promesse.* 83 reports sur 112 suivent une date dite par le client (PROD). Le choix de la
  date précise reste donc au même niveau que les boutons rapides.
- *Passer seul à la suivante enlève la liberté.* Un éditeur connu en ergonomie déconseille un ordre imposé (Z5).
- *Le script gêne peut-être plus qu'il n'aide.* La commerciale connaît sans doute ses cinq questions (Z7). Il sert surtout à une
  nouvelle recrue et aux dossiers professionnels ou agricoles. D'où deux formes, et la mesure avant de trancher (EX-30, EX-50).
- *Refaire l'écran du téléphone peut coûter plus qu'il ne rend.* Il porte 362 « Fait » contre 2 071 sur ordinateur (PROD). Il
  faut d'abord demander quand il sert (Z11).
- *« Passer » sans trace peut cacher une ligne évitée chaque jour.* Zendesk garde cette trace (Z13-3). Chez nous la ligne passée
  devient un retard, déjà visible dans le contrôle. Compter les « Passer » d'une seule personne serait de la surveillance.
- *Retirer la ligne tout de suite paraît plus rapide.* Mais si l'enregistrement échoue, l'étape semble faite. Nous attendons
  la réponse du serveur.

**Beauté**
- *La beauté change peu la performance.* L'effet mesuré est petit : 0,12 (R4-26, confirmé). Les gestes et la vitesse passent
  donc avant.
- *Trop de calme rend gris.* Des utilisateurs de Front regrettent la couleur perdue (R7-20). Nous gardons une couleur forte
  pour l'action et une pour le retard.
- *Une ligne plus basse porte moins d'informations.* La commerciale a peut-être besoin d'un détail que nous cacherons. Seul un
  essai avec elle le dira.

---

## 5. Tableau des exigences

**Comment le lire.**
- **Axe** : F = fonctionnalités, U = facilité d'usage, B = beauté.
- **Contrôle** : confirmé, en partie, non contrôlé, donnée de production, mesure (compté ou vu à l'écran), code lu.
- **Force** : FERME = production, mesure, ou constat confirmé. PROBABLE = constat non contrôlé, ou code lu sans essai.
  PARI = notre idée, sans référence : il n'en reste aucune, l'unique (EX-21) est fondue dans EX-20.
- **Numéros** : ils ne changent plus. EX-21 est fondue dans EX-20, EX-49 dans EX-51, EX-69 dans EX-42.
- **Quand le problème chez nous est seulement lu dans le code**, la preuve l'écrit, et le premier travail de la tâche est de le
  reproduire à l'écran.
- **Cette campagne n'ajoute aucun envoi automatique au client.** Un message est toujours envoyé par une personne. Le seul accusé
  automatique est celui que vous avez déjà décidé le 01/11.
- FERME prouve le problème ou la référence. **Les seuils de « fini quand » sont nos cibles**, pas des chiffres tirés d'études.
- Les mesures se refont sur l'ERP d'essai, ordinateur 1440 × 900 et téléphone 390 × 844, en thème clair et en thème sombre.

### 5.1 Fonctionnalités

| N° | Axe | Sujet | Preuve et contrôle | Référence | Ce qu'on doit voir | Fini quand | Force | Décision |
|---|---|---|---|---|---|---|---|---|
| EX-01 | F | file | R1-1, R5-1, Z6-1 confirmés | Close, respond.io | un premier groupe « Le client nous attend » : réponse notée, rappel demandé, devis rouvert ; place et ordre : EX-76 | ces lignes sont avant toutes les autres ; aucune ne sort du groupe sans un geste humain, sauf si la fiche est signée, perdue ou « ne plus contacter » ; le groupe dit qu'il dépend de ce qu'on note | FERME | à garder |
| EX-02 | F | file | R1-17 en partie ; Z3-10 confirmé : l'arrêt automatique ne vaut que pour les canaux reliés, et le nôtre ne l'est pas (GESTES) | HubSpot, GoHighLevel (limites) | « Il a répondu » sur toute ligne, même hors plan | 2 gestes au plus ; la cadence s'arrête et l'écran le dit | FERME | à garder |
| EX-03 | F | ligne | R1-5 confirmé ; code relu : la note d'une étape ne paraît que dans la vue du suivi, pas sur la ligne à faire ; Z13-4 non contrôlé | Salesloft Rhythm | une phrase dit pourquoi la ligne est là et quoi faire ; au retour d'un report, la note écrite ce jour-là ; quand plusieurs raisons existent, EX-56 dit laquelle paraît | 100 % des lignes ont cette phrase, 90 signes au plus ; reporter avec une note, puis la relire sur la ligne à la date dite, sans rien ouvrir, sauf si une raison plus forte a pris la place | FERME | à garder |
| EX-04 | F | file | R3-3 non contrôlé | Close (ordre fixe) | l'ordre de la file est écrit en une phrase ; la phrase est celle d'EX-76 | deux ouvertures de suite donnent le même ordre ; un geste ne déplace aucune autre ligne, sauf une ligne annulée qui reprend sa place (EX-39) | PROBABLE | à garder |
| EX-05 | F | contrôle | R1-2, R5-8 confirmés ; Z8-15, Z8-16 en partie ; notre nombre n'est pas établi (25 ou 2, PROD) | Pipedrive, Kommo | une section « Sans suite », avec « Poser une suite », « Classer », « Attribuer » | une fiche en retard n'y figure pas : le retard reste sa prochaine action ; ni « ne plus contacter », ni restes d'import ; sur un jeu de fiches fixé, le nombre égale celui d'une requête écrite dans l'essai ; tout se traite sans quitter la liste | FERME | à garder ; choix pris à votre place (6 bis) |
| EX-06 | F | passage d'étape | R1-18 confirmé ; code lu : « Arrêter la cadence » retire tout sans rien reposer ; deux autres chemins possibles (CODE-06) ; cet arrêt exige déjà un motif et reste réservé au responsable et à l'administrateur (`cadence_views.py:1785-1804`) | noCRM, Pipedrive | une cadence qui finit ou qu'on arrête laisse une suite ou une décision à prendre | trois essais : arrêt à la main, devis envoyé avec une panne, fiche archivée puis restaurée ; 0 fiche ouverte sans étape ni décision ; comptent comme décision : Signé, Perdu avec motif, Froid avec raison, arrêt avec motif | FERME | à garder |
| EX-07 | F | file | production : 342 échéances à 18 h, tous plans confondus, 39 étapes faites après 18 h ; Z3-4 bis confirmé pour le week-end ; le soir est notre décision | Apollo (week-end au lundi, heure fixée gardée) | une étape calculée tombe dans les heures décidées ; une heure promise au client est gardée, même à 18 h 30 | un essai automatique pose un plan complet pour chaque jour d'une semaine fixée : 0 étape calculée hors des heures décidées ; une heure promise reste inchangée | FERME | à demander (question 1) ; réglage : demande (section 9) |
| EX-08 | F | file | production : 34,2 h de médiane, 40 fiches sur 63 après 24 h, 46 % au devis contre 61 % en heures de travail (lien, pas cause) ; Z3-1 confirmé | everycatch (conseil, sans mesure) | le lundi, un groupe « Arrivées depuis vendredi soir », compté, à sa place dans l'ordre (EX-76) | essai avec la date fixée un lundi puis un mardi : le groupe paraît, puis disparaît ; toute demande neuve du week-end y est, la plus ancienne en premier ; si un message a annoncé une heure de rappel, la ligne la montre | FERME | à garder |
| EX-09 | F | ligne | production : 49 retards, âge médian 13 jours ; R1-16 confirmé | Outreach (ménage) | sur un retard ancien : Confier, Classer et Reporter sur la ligne, Appeler ou écrire sous « Plus » (EX-57) | ces gestes paraissent à partir de 5 jours ouvrés de retard ; aucun retard n'est fermé par l'écran ou par le temps qui passe ; les arrêts déjà décidés (devis accepté, perdu, « ne plus contacter », fin de plan vers le Froid) restent, et chacun écrit sa raison (EX-20) | FERME | à garder ; choix pris à votre place (6 bis) |
| EX-10 | F | cockpit d'équipe | production : 0 absence déclarée ; R1-20 confirmé ; code lu : dates, motif et remplaçant existent, aucune étape ne bouge (Z11) | Salesloft (pause) | en déclarant l'absence : « 3 rappels promis et 12 étapes tombent pendant ces dates », avec « Reporter au retour » | 4 gestes au plus ; un rappel promis n'est jamais reporté en lot : il est montré à part, avec le nom du remplaçant s'il y en a un ; les jours d'absence ne comptent pas en retard (votre règle, déjà dans le code) ; la fiche garde son responsable ; essai avec la date fixée avant, pendant et après l'absence | PROBABLE | à garder ; choix pris à votre place (6 bis) |
| EX-11 | F | cockpit d'équipe | production : 0 retard chez A, 24 chez B, 16 chez D ; R1-23 en partie ; code lu : la boîte « Confier mes dossiers » est tout ou rien (Z11) | Outreach, Kommo | chaque retard ouvert, par personne, avec « Confier ces fiches à », dans la boîte qui existe déjà | la liste s'ouvre en 1 geste ; des fiches choisies changent de main en 2, avec toutes leurs étapes | FERME | à demander (question 2) ; la part hors de nos fichiers : demande (section 9) |
| EX-12 | F | script d'appel | production : 100 appels sans issue sur 1 143, alors que le serveur l'exige (CODE-06) ; R1-21 confirmé | HubSpot (issues courtes) | tout appel fermé porte une issue | une note d'enquête dit d'où viennent les 100 (lecture de production, à part) ; un essai par chemin de fermeture : aucun ne ferme un appel sans issue ; un appel composé puis « passé » laisse l'étape due, il n'est pas fermé | FERME | à garder |
| EX-13 | F | script d'appel | R1-22 confirmé | Outreach | chaque réponse dit, avant le clic, ce qu'elle va poser | 100 % des réponses ont leur suite écrite, tirée de la table unique du parcours | FERME | à garder |
| EX-14 | F | script d'appel | R3-2 non contrôlé | HubSpot (contre-exemple) | la réponse ne ferme que l'étape de la fiche ouverte, et la nomme | un essai sur une fiche à deux étapes n'en ferme qu'une | PROBABLE | à garder |
| EX-15 | F | file | R2-1, R2-23 confirmés ; R2-4 en partie ; un « Appel de validité (J+28) » existe déjà (code relu) | Aurora, OpenSolar, Solargraf | « A rouvert son devis, 3 fois depuis hier », ou « devis jamais ouvert », dans la phrase de la ligne ; « le devis expire dans 2 jours » | 3 ouvertures donnent 1 ligne ; un devis périmé rouvert est dit « périmé » ; « jamais ouvert » ne crée pas d'étape ; la fin de validité est dite à partir de 3 jours avant, sans créer d'étape ; essai avec la date fixée à J-4, J-3 et le jour même | FERME | à garder |
| EX-16 | F | report | production : 83 reports sur 112 convenus avec le client | Kommo (R5-11) | un rappel promis porte « promis au client, 15 h » | à l'heure dite, il prend sa place dans « Le client nous attend » sans sauter sous les yeux (EX-76) ; un report en lot ne peut pas le déplacer ; essai avec l'heure fixée juste avant et juste après | FERME | à garder |
| EX-17 | F | report | production : 20 étapes reportées deux fois ou plus ; déjà présent : pastille « Reportée N× », date d'origine au survol seulement (`RelanceEtapeRow.jsx:1048-1055`) | aucune : personne ne compte les reports (R1-15 en partie) | « Reporté 2 fois, prévu au départ le 12 » se lit sans survol, sous la ligne en cours | lisible au téléphone, où le survol n'existe pas ; la date d'origine paraît aussi dans le contrôle | FERME | à garder |
| EX-18 | F | report | Z6-5 confirmé ; là-bas la réponse est lue, chez nous il faut la noter | Help Scout, Missive | une étape reportée revient si une réponse du client est notée | une réponse notée avant la date ramène la ligne dans « Le client nous attend » ; place dans le groupe : EX-76 | FERME | à garder |
| EX-19 | F | passage d'étape | Z8-1, Z8-8 confirmés ; code lu : aucun message, et la réponse du serveur ne porte pas l'étape (CODE-06) | HubSpot (avance d'office, sans le dire) | « Passée de Nouveau à Contacté, car le client a été joint », avec « Annuler » | le message paraît à chaque passage causé par un geste ; « Annuler » suit la règle unique d'EX-39 | FERME | à garder ; la part hors de nos fichiers : demande (section 9) |
| EX-20 | F | passage d'étape | Z8-4 confirmé pour Pipedrive, Z8-7 confirmé ; code lu : un chemin vers le Froid sans raison (CODE) ; la liste est notre idée | Pipedrive (motif de perte) | toute sortie vers le Froid écrit sa raison, et le contrôle liste celles des 7 derniers jours avec « Reprendre » | un essai par chemin automatique de CODE-06, la tâche planifiée appelée à la main avec une date fixée ; 0 raison vide, y compris pour un ancien dossier placé en dormant ; une fiche mise au Froid par le dernier réveil est dans la liste | FERME | à garder ; choix pris à votre place (6 bis) ; la part hors de nos fichiers : demande (section 9) |
| EX-22 | F | passage d'étape | Z8-2, Z8-3 confirmés ; code lu : un Froid ou un recul posé à la main peut être défait (CODE-06) | HubSpot, GoHighLevel | l'étape choisie à la main tient | après un recul ou un Froid fait à la main, un devis expiré ou une fin de plan ne change rien ; seul un signe neuf du client la rouvre, et l'écran le dit ; la tâche planifiée est appelée à la main, avec une date fixée | FERME | à garder ; choix pris à votre place (6 bis) ; la part hors de nos fichiers : demande (section 9) |
| EX-23 | F | contrôle | R1-24 confirmé ; code lu : pastille et filtre se contredisent en congé | Salesloft (contre-exemple) | un seul nombre de retards, qui compte ce qui est encore ouvert | bandeau, filtre et pastilles donnent le même nombre, congé compris | FERME | à garder |
| EX-24 | F | contrôle | production : 2 313 faites, 484 retirées, 8 sautées ; R3-7 non contrôlé | HubSpot (plaintes) | faites, tentées sans joindre, reportées, sautées, retirées : à part | la somme égale le total dû ; chaque nombre ouvre sa liste | FERME | à garder |
| EX-25 | F | contrôle | code lu : « joint » a deux sens ; deux calculs du premier contact ; le premier contact est déjà défini : heures d'horloge, jours non ouvrés retirés, médiane en minutes ouvrées (`cockpit-controle-suivi.md:28-29`) | aucune | « joint » a un seul sens et un seul calcul, avec sa définition au même endroit ; le premier contact suit la règle déjà décidée | le même nombre sur le cockpit, le contrôle et la vue d'équipe | PROBABLE | à demander (question 3) |
| EX-26 | F | contrôle | R5-6 confirmé | respond.io | le responsable laisse une remarque sur une ligne | la personne concernée la voit sur sa ligne ; rien ne part au client | FERME | à garder ; la part hors de nos fichiers : demande (section 9) |
| EX-27 | F | file | R1-26 confirmé ; code lu : l'avis de 8 h 30 ne parle pas des étapes | HubSpot | un message du matin : à faire, en retard, rappels promis | la fonction du message, appelée à la main avec une date fixée, rend un message, ou aucun s'il n'y a rien ; deux appels le même jour n'en rendent qu'un ; il ouvre la file ; aucun un jour non ouvré | FERME | à garder ; la part hors de nos fichiers : demande (section 9) |
| EX-28 | F | téléphone | code lu : l'accueil mobile lit une autre liste ; « Ma file » (/activites) lit la date de relance de la fiche, pas les étapes (code relu) | Close, Pipedrive (même liste partout) | la même file sur téléphone et ordinateur ; « Ma file » annonce les mêmes retards | même compte et même première ligne, les deux écrans lus dans le même essai, sur les mêmes données ; pour une même personne, les relances en retard de « Ma file » et de la file concordent ; cette campagne n'écrit rien dans « Ma file » | PROBABLE | à garder ; « Ma file » lit déjà une autre donnée : demande (section 9) |
| EX-29 | F | script d'appel | code lu : les messages se règlent, pas les questions (CODE, Z7) | GoHighLevel, JustCall (textes préparés par un administrateur) | les questions du script viennent des paramètres, cinq au plus | changer une question dans les paramètres la change à l'écran ; une sixième est refusée avec son motif | PROBABLE | à garder ; la part hors de nos fichiers : demande (section 9) |
| EX-30 | F | script d'appel | Z7-1 confirmé : l'ouverture du script n'est comptée nulle part ; HubSpot la compte par personne (Z10) | HubSpot | on sait combien d'appels sont notés avec le script ouvert, et combien de réponses en sortent | le compteur monte de 1 à chaque ouverture et se lit par période, sans classement de personnes ; la proposition de retrait après quatre semaines est essayée avec des dates fixées | FERME | à garder ; la part hors de nos fichiers : demande (section 9) |
| EX-71 | F | report | code lu : « Reporter » décale les étapes suivantes du même écart, sans vérifier l'heure (CODE-06) ; pas compté en production | Apollo (week-end au lundi, Z3-4 bis confirmé) | après un report, les étapes suivantes restent dans les heures de travail | un appel de 18 h reporté au lendemain 9 h : 0 étape suivante la nuit, le samedi ou le dimanche, sauf celles prévues ces jours-là | PROBABLE | à garder |
| EX-72 | F | liste froide | code lu : la carte ne montre aucun dossier avant la prise (Z11) ; Z11-11 non contrôlé | ServiceTitan | « Voir la liste » avant de prendre : nom, déjà appelé ou non, date du dernier signe du client | on lit la liste sans rien prendre ; ses comptes égalent ceux de la carte ; 1 à 30, 10 proposés, inchangé | PROBABLE | à garder |
| EX-73 | F | cockpit d'équipe | production : 44 retards sur 49 chez B, C et D ; Z11-19 non contrôlé | Pipedrive (contre-exemple) | un compte fermé, ou sans activité, qui porte des dossiers est signalé, avec « Confier » | fermer un compte d'essai qui a des dossiers montre leur nombre et mène à la boîte qui existe déjà | PROBABLE | à garder ; la part hors de nos fichiers : demande (section 9) |
| EX-74 | F | ligne | code relu : la ligne porte la référence du devis, aucun montant ; Z12-2 non contrôlé | Housecall Pro, Jobber | après l'envoi d'un devis, son montant TTC se lit sous la ligne en cours, dépliée ; « 2 options » quand il y en a deux | le montant égale celui du devis envoyé ; jamais un prix d'achat ni une marge ; rien pour un rôle qui ne voit pas les prix ; aucun tri par montant | PROBABLE | à garder |
| EX-75 | F | script d'appel | code relu : « Numéro invalide » continue la cadence, ou passe la fiche en Perdu si la case est cochée ; les messages le confondent avec « pas sur WhatsApp » ; son nombre n'est pas connu : l'issue n'est pas enregistrée à part, les 675 « non joint » mêlent numéro mort et client qui ne décroche pas (PROD) ; Z13-1 non contrôlé | RaiseMore | sous « Pas joint » : « Numéro à corriger », et sur un message « Pas sur WhatsApp » | « à corriger » : la fiche reste ouverte, 0 nouvel appel sur ce numéro, la ligne propose un autre numéro, WhatsApp ou e-mail ; « Pas sur WhatsApp » ne propose jamais Perdu ; corriger le numéro relance la suite | PROBABLE | à garder ; la marque sur le numéro : demande (section 9) |
| EX-76 | F | file | code relu : aujourd'hui, le jour d'abord (retards les plus anciens), puis l'heure, puis les tâches à venir (`cadence_selectors.py:1546-1590`) ; quatre groupes demandaient la première place ; ordre choisi par nous | Close, pour le premier groupe (R1-1 confirmé) | l'ordre est fixe et écrit en une phrase : 1. Le client nous attend (rappel promis dont l'heure est passée, puis réponse notée, puis devis rouvert) ; 2. Arrivées depuis vendredi soir (le lundi seulement) ; 3. En retard, la plus ancienne d'abord ; 4. Aujourd'hui, par heure, puis les tâches faisables dès maintenant | une ligne ne change de groupe que par un geste de la personne ou par l'heure promise qui arrive ; dans ce second cas elle ne saute pas : un bandeau dit « 1 rappel promis est dû », et elle prend sa place au clic ou au prochain chargement ; un essai par groupe, avec l'heure fixée | PROBABLE | à garder ; choix pris à votre place (6 bis) |
| EX-77 | F | contrôle | Z12-1 non contrôlé ; besoin à demander à la commerciale (section 7) | DealerPeak (concessions) | la commerciale répond à une remarque ou demande une décision, sur la même ligne | une demande sans réponse après 2 jours ouvrés paraît dans le contrôle ; elle dit si la relance du client attend ou continue ; pas de file de plus | PROBABLE | à garder ; choix pris à votre place (6 bis) ; la part hors de nos fichiers : demande (section 9) |
| EX-78 | F | droits | vu : le Technicien reçoit une réponse sur `controle/` et `cockpit-equipe/`, 403 sur le reste (`04-ecrans-reels.md:20`) ; code relu : `controle` est ouvert exprès (`cadence_views.py:295-297`), la vue d'équipe rend une réponse vide à qui ne pilote rien (`cockpit_equipe.py:356-365`) | aucune | chaque route du suivi dit qui la lit ; pour un Technicien, ces deux routes répondent vide, et c'est dit voulu | un essai par rôle et par route, y compris une seconde société : 0 donnée d'une autre personne pour un Technicien | FERME | à garder ; choix pris à votre place (6 bis) ; la part hors de nos fichiers : demande (section 9) |
| EX-79 | F | file | code relu : `_poser_etape_de_filet` et `_poser_etape_visite` (`cadence_filet.py:1247`, `:509`) ne vérifient pas elles-mêmes, et une partie de leurs appelants non plus ; liste d'attente dans `scripts/check_garde_contact.py:54-76`, en partie périmée | aucune | aucune étape n'est posée sur une fiche « ne plus contacter », sauf le rappel que le client vient lui-même de demander (déjà décidé, D-APUB-1) | un essai par pose, sur une fiche « ne plus contacter » ; les lignes du suivi sortent de la liste d'attente du script, sauf cette exception, motivée | PROBABLE | à garder |
| EX-80 | F | script d'appel | code relu : un texte darija vide est remplacé par le français (`models_messages.py:707`) ; trois textes attendent un locuteur natif (`cadence-clarte-1711.md:15`) | aucune | ce qui manque en darija est affiché comme manquant, jamais inventé | sur un client en darija, un texte sans version darija dit « version darija à écrire » à côté du français | PROBABLE | à garder |
| EX-81 | F | droits | règle du dépôt (`BRIEF-COMMUN.md:32-33`) ; aucune fuite trouvée, recherche non exhaustive (`01-moteur-serveur.md:374-378`) | aucune | tout se compte et se liste par société | toute liste ou tout compte neuf est essayé avec deux sociétés : 0 ligne de l'autre | PROBABLE | à garder |

### 5.2 Facilité d'usage

| N° | Axe | Sujet | Preuve et contrôle | Référence | Ce qu'on doit voir | Fini quand | Force | Décision |
|---|---|---|---|---|---|---|---|---|
| EX-31 | U | file | mesure : 952, 1 713 et 1 545 pixels (Z4) ; décision du fondateur | Close | la file ouvre l'écran, pour tous les rôles | la première ligne est entière à l'ouverture, à moins de 320 pixels du haut sur ordinateur et 420 sur téléphone ; vrai aussi quand le contrôle est en alerte (EX-65) | FERME | à garder |
| EX-32 | U | ligne | production : 998 messages sans réponse ; 4 clics (GESTES) ; code lu : un seul appel au serveur suffit, aucun champ exigé (CODE-06) | Close, Salesloft (Z2-6, non contrôlé) | un message sans réponse se note en un toucher | 1 geste après que le message a été ouvert depuis l'ERP, sans « Confirmer » ; sans ouverture, la case actuelle reste (« pas ouvert depuis l'ERP ») ; « Annuler » suit EX-39 ; rien à changer côté serveur | FERME | à demander (question 4) |
| EX-33 | U | ligne | production : numéro composé au moins 23 fois (compteur envoyé juste avant de quitter la page) dans l'ERP pour 1 143 appels | Pipedrive | le numéro se lit sous la ligne en cours, dépliée, et sur la ligne seulement si la place reste | au téléphone, « Appeler » compose en 1 toucher : le numéro est un lien `tel:` valide, activé en mode tactile (sur un vieux retard, « Appeler » est sous « Plus ») ; sur ordinateur, 1 clic copie le numéro | FERME | à garder |
| EX-34 | U | script d'appel | production : 675 non joints ; Z7-8 confirmé ; chez nous, code lu, non rejoué à l'écran : au moins 4 clics (GESTES) | Close, Outreach | « Pas joint » se note depuis la ligne, sans ouvrir le script, et propose le WhatsApp prêt | 2 gestes au plus jusqu'au message ouvert ; rien ne part tout seul | FERME | à garder |
| EX-35 | U | report | R1-11 confirmé ; chez nous, code lu, non rejoué à l'écran : 4 gestes, 9 h par défaut (GESTES) | Close, Attio | des boutons datés : « demain », « lundi 4 », « dans une semaine », « date précise » | 2 gestes ; jours non travaillés absents ; heure prise dans les heures d'appel ; même choix par les deux chemins | FERME | à garder |
| EX-36 | U | file | R6-1, R6-13 confirmés ; chez nous, code lu : rien ne mène à la suivante (GESTES) | Zendesk | après un geste, la ligne suivante est marquée | le clavier est sur elle ; elle reste au même endroit ; on peut aller ailleurs | FERME | à garder |
| EX-37 | U | file | R1-3 confirmé ; Z13-3 non contrôlé (Zendesk garde une trace) | HubSpot | « Passer » va à la suivante sans rien écrire | aucun changement dans l'historique ; distinct de « Sauter » ; la ligne passée reste due, puis compte en retard dans le contrôle ; aucun compte de « Passer » par personne ; un appel composé puis « passé » laisse l'étape due | FERME | à garder |
| EX-38 | U | file | mesure : cliquer sur le nom quitte la file (ÉCRAN) ; R6-6 confirmé | guides NN/g et Apple | la fiche s'ouvre à côté, la file reste | fermer rend la même ligne, au même défilement, avec les mêmes filtres | FERME | demande à la session fiche (contenu du panneau) |
| EX-39 | U | états | R6-10, Z6-10, Z6-11 confirmés ; code lu : 24 h, refus dans plusieurs cas, l'étape suivante non traitée est supprimée (CODE-06) | Angular, NN/g, Todoist | une seule annulation : « Annuler » défait le geste et ses effets (étape de la fiche, cadence arrêtée, mise au Froid), depuis le bandeau puis depuis « Fait aujourd'hui » | pendant 24 h, 5 gestes de suite se défont un par un, même après avoir fermé l'écran ; le bandeau ne prend jamais le clavier et ne part pas seul ; les cas où le serveur refuse aujourd'hui sont listés, et chacun devient annulable ou prévient avant le geste ; la ligne annulée reprend sa place | FERME | à garder ; si cela touche `fiche_funnel.py` : demande (section 9) |
| EX-40 | U | états | Z6-12 en partie : la saisie gardée est un principe, garder la ligne est notre choix ; code lu : ligne et saisie restent, pas de « Réessayer », avis coupé après 20 s (CODE-06) | NN/g (message près de la cause) | un enregistrement raté se voit sur la ligne | réseau coupé sur 3 lignes : chacune dit « non enregistré » et propose « Réessayer » ; après 20 s sans réponse, l'écran dit « peut-être enregistré » et vérifie avant de renvoyer | PROBABLE | à garder |
| EX-41 | U | états | règle du fondateur du 02/11 ; code lu : la liste reste après un échec, mais le premier chargement raté n'offre aucun geste (CODE-06) ; aucune relecture seule trouvée (code relu) ; Z12-3 non contrôlé | guide web.dev | une mise à jour ratée ne vide jamais la liste, un premier chargement raté se relance ; au retour sur l'onglet, « 2 nouvelles demandes » | l'ancienne liste reste, avec « à jour à 10 h 42 » ; « Réessayer » dans les deux cas, sur la file, le suivi, la vue d'équipe et les chiffres ; l'annonce ne déplace aucune ligne : on clique pour les faire entrer ; l'événement de retour est déclenché dans l'essai | PROBABLE | à garder |
| EX-42 | U | états | R6-20, R7-26, Z6-13, Z6-16 confirmés ; même phrase pour deux cas (CODE) | NN/g, Primer, Close | « c'est fait pour aujourd'hui », « aucun résultat pour ce filtre » et « pas chargé » sont trois écrans | trois textes, trois gestes ; jamais « tout est fait » pendant un chargement ou après une panne ; ton calme, ni confettis ni reproche ; la suite de demain est annoncée | FERME | à garder |
| EX-43 | U | états | mesure : 3,7 s pour 393 lignes (ÉCRAN), toutes dessinées (Z4) ; code lu : toute la liste redemandée 1 s après chaque geste, aucune page (CODE-06) ; R6-21 confirmé ; règle du fondateur du 02/11 | NN/g (formes grises) | la première ligne vient vite ; un geste ne relit que la fiche touchée | sur l'ERP d'essai, avec 393 lignes, première ligne en moins de 1,5 s (médiane de trois mesures, même navigateur que Z4) ; 50 lignes dessinées au plus à l'ouverture ; 0 relecture de la liste entière après un geste | FERME | à garder |
| EX-44 | U | file | R1-10, R6-12 confirmés ; aucun raccourci (GESTES) | Close | monter, descendre, ouvrir, passer, aide par « ? » | la file se parcourt sans souris ; lettres écrites sur les boutons ; désactivable ; aucune touche ne ferme, n'archive ni n'arrête | FERME | à garder |
| EX-45 | U | téléphone | R6-30 confirmé ; 5 cibles sur 3 037 sous 44 pixels à 390 (Z4) ; 44 pixels imposés par le code sur écran tactile ; les boutons de la ligne n'ont pas été mesurés | Android, Apple | des boutons assez grands pour le pouce | navigateur en mode tactile, 390 × 844 : 0 cible sous 44 pixels et 8 pixels d'écart sur tout le parcours ; un contrôle sur un vrai téléphone est fait une fois, à part | PROBABLE | à garder |
| EX-46 | U | téléphone | mesure : 211 à 370 pixels par ligne (Z4) ; 362 « Fait » au téléphone (PROD) | Pipedrive (R1-28 confirmé) | une ligne pensée pour le téléphone | 140 pixels au plus par ligne ; 4 lignes visibles une fois la file en haut ; ce qui cède dans la ligne : EX-56 | FERME | à garder |
| EX-47 | U | téléphone | production : 675 appels sur 1 143 sans réponse ; R1-29 en partie ; Z7-3 confirmé ; Z11-1, Z11-3, Z11-6, Z11-8 non contrôlés ; le retour sur la page n'est pas essayé | HubSpot mobile, SPOTIO | au retour, « Alors, cet appel ? » est ouvert, que l'appel ait décroché ou non ; « Pas de réponse » en premier | navigateur en mode tactile, 390 × 844 : 2 touchers, dans une feuille d'un seul écran ; après rechargement de la page, la question est là tant que l'étape n'a pas d'issue ; la note accepte la dictée du clavier ; fermer ne note rien ; un contrôle sur un vrai téléphone est fait une fois, à part | PROBABLE | à garder |
| EX-48 | U | script d'appel | Z7-7 confirmé ; chez nous, code lu, non rejoué à l'écran : long défilement (GESTES) | HubSpot, Close | numéro et issues restent visibles pendant tout le script | 0 défilement pour composer ou noter l'issue, sur les deux tailles d'écran | FERME | à garder |
| EX-50 | U | script d'appel | Z7-10, Z7-13 confirmés ; voix partagées (Z7-15 en partie : 3 auteurs contre le texte lu, 4 pour le débutant) | OpenClassrooms, service public britannique | deux formes : sous la ligne en cours, la raison de l'appel et trois questions ; ou le script entier, ouvert | la recrue le voit ouvert, l'habituée non ; passer de l'une à l'autre en 1 clic, et le choix est gardé ; une réponse se donne en 1 toucher | FERME | à demander (question 6) |
| EX-51 | U | script d'appel | Z7-6 confirmé ; code lu : une réponse est écrite tout de suite avec un message, un texte libre non validé est perdu (CODE-06) | noCRM (cases à cocher), HubSpot (brouillon) | une réponse se coche sans bruit, et rien ne se perd | cinq réponses donnent cinq coches et 0 message empilé ; chacune se corrige ; fermer puis rouvrir rend texte libre, réponse, note et date | FERME | à garder |
| EX-52 | U | contrôle | code lu : le contrôle ne mène qu'à la fiche (CODE) ; Z8-16 en partie ; Z8-19 non contrôlé | Pipedrive (deux cartes, un seul onglet) | on agit depuis chaque liste du contrôle | chaque ligne porte au moins un geste ; aucun nombre qui ne s'ouvre pas ; retards et « Sans suite » comptés à part, sur la même page | PROBABLE | à garder |
| EX-53 | U | contrôle | code lu : la phrase repliée oublie les attentes échues ; un bloc en panne disparaît | aucune | replié, le contrôle dit tout ce qui cloche | la somme de la phrase égale celle des sections ; une panne est écrite | PROBABLE | à garder |
| EX-54 | U | cockpit d'équipe | mesure : page vide sans geste (ÉCRAN) ; 0 objectif (PROD) ; deux vues d'équipe (CODE) ; R6-20 confirmé | Primer | une seule vue d'équipe, qui dit quoi faire quand elle est vide | l'autre adresse y conduit ; un bouton mène au réglage ; le menu n'est pas montré à qui n'y a pas droit | PROBABLE | à demander (question 5) |
| EX-55 | U | états | code lu : champs sans nom, les gestes de la file ne sont pas annoncés ; R7-27 confirmé | norme WCAG | une personne qui n'y voit pas sait ce qui vient d'être fait | chaque champ a un nom ; chaque geste est annoncé ; 0 erreur au contrôle automatique d'accessibilité | FERME | à garder |
| EX-82 | U | états | règle du dépôt (`BRIEF-COMMUN.md:33`) ; code relu : le serveur nomme déjà des champs dans ses refus (`cadence_views.py:674-682`) ; le reste n'est pas vérifié | aucune | une erreur s'écrit sous le champ fautif et le nomme | un essai par refus de « Fait », « Reporter » et « Confier » : le champ est nommé, la saisie reste, 0 message général seul | PROBABLE | à garder |

### 5.3 Beauté

| N° | Axe | Sujet | Preuve et contrôle | Référence | Ce qu'on doit voir | Fini quand | Force | Décision |
|---|---|---|---|---|---|---|---|---|
| EX-56 | B | ligne | mesure : 117 pixels (Z4) ; R6-15 confirmé ; module Tâches : 44 sur ordinateur, 52 sur téléphone (code relu) ; Z13-6 non contrôlé | Carbon, notre module Tâches | une ligne basse, deux lignes de texte au plus ; ligne 1 : nom, heure promise, gestes ; ligne 2 : UNE phrase, la première qui existe parmi : rappel promis, réponse du client notée, remarque du responsable, devis rouvert ou fin de validité, note laissée au report, raison ordinaire | 64 pixels au plus sur ordinateur ; 8 lignes visibles à l'ouverture ; hauteur et cible prises dans les variables communes de la maison ; nom et heure promise jamais coupés ; la phrase se coupe à la fin et se lit en entier sous la ligne en cours ; essai avec un nom long, en français et en arabe ; le numéro, le montant, « Reporté 2 fois » et les autres raisons se lisent sous la ligne en cours, jamais en troisième ligne ; avec toutes les informations à la fois, la ligne reste à 64 pixels sur ordinateur et 140 au téléphone, et chaque information masquée se lit en un geste | FERME | à garder ; choix pris à votre place (6 bis) |
| EX-57 | B | ligne | mesure : 6 boutons (Z4) ; R7-20, R7-21 confirmés ; « quatre » n'est ni recommandé ni condamné (Z5, R6-17) : à essayer | Front (plaintes), NN/g | quatre gestes au plus, selon le canal. Appel : Appeler, Pas joint, Il a répondu, Reporter. Message : WhatsApp, Envoyé sans réponse, Il a répondu, Reporter | Passer, Noter (une note libre), Confier, Classer et Arrêter sont sous « Plus », sauf sur un retard de 5 jours ouvrés ou plus, où Confier et Classer remplacent les deux premiers ; la maquette montre deux variantes (deux gestes, quatre gestes) ; 0 geste fréquent caché au survol | PROBABLE | à garder ; choix pris à votre place (6 bis) |
| EX-58 | B | couleurs | R7-36 confirmé ; calculé d'après les couleurs du code, pas vu à l'écran : même or pour l'alerte et l'action (Z5) | Few | l'alerte et le bouton n'ont pas la même couleur | deux couleurs distinctes dans les deux thèmes ; le cadre du clavier se voit sur un bouton doré | FERME | à garder |
| EX-59 | B | couleurs | R7-35 confirmé ; calculé d'après les couleurs du code, pas vu à l'écran : 1,89 et 3,03 (Z5) | norme WCAG | tous les textes se lisent, en clair comme en sombre | 4,5 pour 1 partout ; une garde automatique refuse une couleur de fond prise pour un texte | FERME | à garder |
| EX-60 | B | file | R7-4, R7-40, R7-41 confirmés ; « En retard » écrit deux fois (ÉCRAN) | Todoist, Few | une section « En retard », comptée et repliable, « 3 jours ouvrés » en mots | un seul signal rouge par ligne ; lisible en noir et blanc ; place de la section : EX-76 | FERME | à garder |
| EX-61 | B | ligne | mesure : 5 couleurs de texte, 5 fonds (Z4) ; cible à nous | Linear | une ligne presque sans pastilles | 3 couleurs de texte et 2 fonds au plus par ligne | FERME | à garder |
| EX-62 | B | ligne | mesure : un nombre sans nom sur chaque ligne (ÉCRAN) ; R7-50 confirmé | Vercel | aucun nombre sans son nom ; chiffres alignés | 0 nombre isolé ; les colonnes de chiffres tombent droit ; nom, raison, heure et gestes à la même place d'une ligne à l'autre | FERME | à garder |
| EX-63 | B | script d'appel | code lu : 12 et 14 pixels mélangés ; Z7-14, Z7-19 non contrôlés | aucune (déduction) | la phrase à dire ressort ; dessous, en discret, ce qu'on cherche à savoir | phrase en 16 pixels au moins ; aucune consigne dans le bloc à dire | PROBABLE | à garder |
| EX-64 | B | contrôle | R7-51 confirmé | Few | chaque chiffre du contrôle a son repère | période d'avant ou cible à côté ; sous 20 cas, le compte à la place du pourcentage | FERME | à garder |
| EX-65 | B | file | R7-30 confirmé ; mesure : trois blocs passent avant la file (Z4) ; « traitées · restantes » existe déjà au cockpit (code relu) | Linear | un seul bloc fort à l'écran : la file ; au-dessus de la première ligne, au plus : le titre, le compte du jour, le contrôle et la vue d'équipe, une ligne chacun | le contrôle tient en une ligne même quand quelque chose cloche (« 3 points à voir ») ; son détail s'ouvre par-dessus ou sous la file, jamais avant la première ligne ; avec un contrôle en alerte, la première ligne reste à moins de 320 pixels sur ordinateur et 420 au téléphone ; le compte du jour dit « 7 faites, 5 restantes » | FERME | à garder |
| EX-66 | B | couleurs | R7-35 confirmé ; calculé d'après les couleurs du code, pas vu à l'écran : carte et fond à 1,06, trait à 1,29 en clair (Z5) | norme APCA | on distingue une ligne de la suivante | séparation visible dans les deux thèmes, au seuil publié pour un trait (Lc 15) | FERME | à garder |
| EX-67 | B | ligne | R7-70 confirmé ; absent de la file (code lu) | norme W3C | un nom en arabe ne dérange ni le numéro ni la ponctuation | nom arabe, numéro et date restent dans l'ordre sur un exemple | FERME | à garder |
| EX-68 | B | ligne | R7-60, R7-62 confirmés ; Z13-7 non contrôlé | NN/g | la ligne faite se replie doucement après un clic ou un toucher | 0,2 seconde au plus ; rien ne bouge si l'appareil demande moins d'animations ; la ligne part après l'accord du serveur ; aucun repli après un geste au clavier ; la frappe suivante n'attend jamais | FERME | à garder |
| EX-70 | B | file | mesure : le titre dit « Clients » sur l'écran du suivi (ÉCRAN) ; code lu : le filtre montre des identifiants de connexion ; R5-38 confirmé | respond.io (mots courts et fixes) | le même mot pour la même chose partout | bon titre sur chaque écran ; noms des personnes, jamais leur identifiant ; un seul mot pour « en retard » ; un petit lexique le fixe | FERME | à garder |

---
### 5.4 Le compte

| Axe | FERME | PROBABLE | PARI | Total |
|---|---|---|---|---|
| Fonctionnalités | 24 | 16 | 0 | 40 |
| Facilité d'usage | 17 | 8 | 0 | 25 |
| Beauté | 12 | 2 | 0 | 14 |
| **Total** | **53** | **26** | **0** | **79** |

Décision : 72 « à garder » ; 6 « à demander » ; 1 « demande à la session fiche ».
16 exigences dépendent en partie d'une autre session (section 9) : EX-07, 11, 19, 20, 22, 26, 27, 28, 29, 30, 38, 39, 73, 75, 77, 78.

### 5.5 Hors du tableau : à couvrir par une tâche ou à écarter par écrit

- La réponse choisie et la date de rappel se perdent si le panneau « Fait » se ferme (`02-ecrans.md`, section 10, point 6). À joindre à
  EX-51, qui ne vise que le script.
- Le jour du suivi est figé à l'ouverture : une page restée ouverte la nuit montre la veille (point 9).
- Les dates du suivi n'ont pas d'année, alors que la liste remonte à 62 jours (point 10).
- Changer la langue d'un message ne recharge pas la ligne, sauf dans la file (point 14).
- Deux écrans montrent la même file avec des filtres différents (point 3).
- Le nom du rôle « Commercial » est écrit en dur dans une fonction que seuls les essais appellent (`01-moteur-serveur.md:381-382`).

---

## 6. Questions pour le fondateur

Six questions. Notre choix est en premier. Sans réponse, nous faisons ce choix et le notons dans la liste des choix pris à
votre place.

**1. Votre décision du 01/11 (10 h à 14 h, 16 h à 18 h) vaut-elle aussi pour les appels d'après devis ?** (EX-07)
Le 21/09, vous aviez fixé 17 h 30 à 18 h 30, et le programme pose encore 18 h. La décision du 01/11 parle du premier contact.
342 échéances sont tombées à 18 h, tous plans confondus ; 39 étapes ont été faites après 18 h (PROD).
- a) **Recommandé** : oui. Les nouvelles étapes d'après devis tombent dans les heures du 01/11. C'est votre règle la plus récente, et
  on joint plus souvent à 11 h (36 %) et à 16 h (32 %) qu'à 9 h (25 %) (PROD).
- b) Non : 18 h reste, et quelqu'un travaille jusqu'à 19 h.
- *Sans réponse* : rien ne change, l'écart reste écrit dans les choix en attente. Une heure promise au client est gardée dans tous
  les cas.

**2. Qui suit les dossiers des comptes B, C et D, et qui est de permanence le week-end ?** (EX-11, EX-08)
Ils portent 44 des 49 retards ; les 5 autres n'ont pas de responsable. 58 demandes n'ont jamais été appelées, dont 31 chez B
(PROD). La boîte « Confier mes dossiers » existe : elle passe tout d'un coup, sans retour (Z11). Choisir des fiches demande
d'abord EX-11. Le passage du week-end est déjà décidé : il manque seulement un nom.
- a) **Recommandé** : les confier une fois au compte A ou à une personne que vous nommez, avec cette boîte.
- b) Chacun garde les siens et reçoit un message quand un retard dépasse 5 jours.
- c) Les classer après une relecture fiche par fiche.
- *Sans réponse* : rien n'est déplacé. Le contrôle montre ces retards, avec « Confier à ». Le groupe du lundi rattrape le week-end.

**3. Que veut dire « joint » : avec ou sans les visites acceptées ?** (EX-25)
Le programme utilise deux définitions (CODE).
- a) **Recommandé** : avec. « Joint » = on a parlé au client, visite acceptée comprise.
- b) Sans : les visites acceptées sont comptées à part.
- *Sans réponse* : a.

**4. Un message envoyé et sans réponse peut-il se noter en un seul geste ?** (EX-32)
998 cas en 90 jours, 4 clics chacun (PROD, GESTES).
- a) **Recommandé** : un bouton « Envoyé, pas de réponse », une fois le message ouvert depuis l'ERP, avec « Annuler » pendant 24 h.
- b) Revenir sur votre règle « on ne coche pas un geste non fait » : l'ouverture du message vaut envoi.
- c) Garder la confirmation actuelle.
- *Sans réponse* : a. La suite du parcours ne change pas.

**5. Le cockpit d'équipe reste-t-il un écran à part ?** (EX-54)
Il y a deux vues d'équipe, 0 objectif et 0 absence réglés (PROD, CODE).
- a) **Recommandé** : une seule vue d'équipe, sur cet écran ; le suivi y conduit par un lien.
- b) La fondre dans le suivi et retirer l'écran.
- c) Garder les deux.
- *Sans réponse* : a.

**6. Que devient le script d'appel ?** (EX-50)
On ne sait pas s'il sert : son ouverture n'est pas comptée (Z7-1). Les avis se partagent : 3 auteurs
trouvent qu'un texte lu s'entend, 4 le jugent utile au débutant (Z10).
- a) **Recommandé** : deux formes. Pour l'habituée, la raison de l'appel et trois questions sous la ligne. Pour une recrue, le script
  entier, ouvert. On mesure quatre semaines.
- b) Garder le script à part, en mettant le numéro et les issues en haut.
- c) Le retirer et ne garder que les issues et les champs à remplir, comme Close.
- *Sans réponse* : a. Votre limite de cinq questions reste.

### 6 bis. Choix pris à votre place

Vous pouvez changer chacun d'eux. Ils sont montrés dans la maquette quand ils se voient.
- **Ordre de la file** (EX-76) : client qui attend, arrivées du week-end, retards, aujourd'hui.
- **Une seule phrase par ligne** (EX-56) : le rappel promis d'abord, la raison ordinaire en dernier.
- **Gestes visibles** (EX-57) : quatre au plus, selon le canal. La maquette montre aussi la version à deux.
- **Vieux retard** (EX-09) : à partir de 5 jours ouvrés, « Confier » et « Classer » passent sur la ligne.
- **Absence** (EX-10) : les étapes se reportent au retour, sauf les rappels promis, montrés à part.
- **Étape choisie à la main** (EX-22) : seul un signe neuf du client peut la rouvrir.
- **Sorties vers le Froid** (EX-20) : le contrôle liste celles des 7 derniers jours.
- **« Sans suite »** (EX-05) : une section de plus dans le contrôle.
- **Demande de décision** (EX-77) : elle paraît dans le contrôle après 2 jours ouvrés sans réponse.
- **Technicien** (EX-78) : les deux routes ouvertes lui répondent vide, et c'est voulu.
- **Les six questions** : sans réponse, nous suivons la ligne « Sans réponse » de chacune.

---

## 7. Ce que la recherche n'a pas couvert

- **Aucun outil n'a été essayé.** Tout vient d'aides en ligne, de forums et de documents. Les gestes comptés chez les autres
  sont déduits : un ou deux clics d'écart ne veulent rien dire (Z2).
- **Aucune comparaison à l'œil.** Aucune capture d'un bel écran n'a été posée à côté des nôtres (Z4). À faire avec la
  maquette, par un relecteur neuf.
- **Voix absentes** : aucun commercial de langue arabe (R3, R5), aucun installateur solaire (Z3), aucun responsable d'une
  équipe d'une à trois personnes hors automobile (R3, Z8), aucun avis en français sur la beauté d'un outil (R7).
- **Notre utilisatrice principale n'a pas été interrogée.** C'est le manque le plus grave, et le moins cher à combler : une
  heure à côté d'elle.
- **Aucune étude** ne dit à quelle heure appeler au Maroc (R5), ni si un accusé hors heures aide à vendre (Z3), ni si rendre
  l'issue obligatoire améliore les données dans la vente (Z6).
- **Sites qui ont refusé la lecture**, jamais contournés : les centres d'aide d'Apollo (R1), d'Aurora et d'OpenSolar (R2) ;
  G2 et Capterra (R3) ; une partie du forum HubSpot (R3, Z2, Z3) ; l'aide de Superhuman (R6, Z6) ; plusieurs forums
  d'artisans américains (Z3) ; hsoub et mostaql, en arabe (R5) ; la base médicale PMC (R7, Z3, Z6).
- **Non recontrôlés** : R3, Z2 et Z11 en entier, plus une partie de R4, R6, R7 (Z5), Z3, Z6, Z7 et Z8 (Z10). Une exigence qui ne
  repose que sur eux est PROBABLE.
- **Le script d'appel** : aucun écran de produit vu ; aucune étude « script suivi contre non suivi » ; aucune voix en français
  ni en arabe (Z7).
- **Durée de garde d'un prospect** : une règle française donne trois ans depuis le dernier signe du client. La règle marocaine
  n'a pas été lue (Z11). Aucune exigence n'en sort ; à voir avec un juriste avant de rappeler de vieux dossiers.
- **Relais vu du client** : un remplaçant appelle d'un autre numéro, et les messages du client arrivent encore chez l'absente
  (Z11, déduction). Aucune solution lue.
- **Changer d'heure après un appel sans réponse** (Z13-2) : non retenu. Les sources portent sur des enquêtes à froid, pas sur des
  gens qui ont demandé un devis. À mesurer d'abord : nos essais ratés tombent-ils à la même heure ?
- **Total des devis par groupe** (Z12-2) : non retenu. Avec deux options par devis, la somme serait ambiguë.
- **Rounds 6 et 7** : Z12 et Z13 n'ont pas été recontrôlés. Ce qui ne repose que sur eux n'est pas FERME.
- **À demander à la commerciale** : combien de fois par mois attend-elle une décision (EX-77) ? Veut-elle voir le montant
  (EX-74) ? Relit-elle sa note avant de rappeler (EX-03) ? Combien de temps laisse-t-elle la file ouverte (EX-41) ?
- **À vérifier chez nous avant de construire** : combien de fiches sont vraiment sans suite (EX-05), d'où viennent les 100 appels
  sans issue (EX-12), combien d'étapes un report a poussées la nuit ou le week-end (EX-71), les heures vraiment réglées en
  production (EX-07), la taille des boutons en mode tactile (EX-45), combien de « Numéro invalide » en 90 jours et ce qui a
  suivi (EX-75 ; l'issue enregistrée ne les distingue pas), si « Ma file » et la file montrent les mêmes retards le même jour (EX-28).
- **CODE-06 est une lecture** : rien n'a été essayé à l'écran.
- **Garde « ne plus contacter »** : nous n'avons pas remonté toute la chaîne des appels (EX-79).

---

## 8. Thèmes par round

**Comment j'ai compté.** Un thème est un sujet qui peut changer l'écran ou la règle. Deux constats sur le même sujet comptent
pour un. J'ai regroupé moi-même les constats du round 1. Pour les rounds 2 à 7, je suis parti des listes « thèmes nouveaux »
écrites par les lanes. Un autre lecteur trouverait un compte un peu différent : ce sont des ordres de grandeur.

| Round | Fonctionnalités | Facilité d'usage | Beauté | Total |
|---|---|---|---|---|
| 1 (R1 à R7) | 23 | 16 | 12 | 51 |
| 2 (Z1, Z2, Z3, Z5) | 11 nouveaux | 5 nouveaux | 3 nouveaux | 19 nouveaux |
| 3 (Z4, Z6) | 4 nouveaux | 4 nouveaux | 1 nouveau | 9 nouveaux |
| **Neuf du round 3, rapporté aux rounds 1 et 2** | 4 sur 34 : **12 %** | 4 sur 21 : **19 %** | 1 sur 15 : **7 %** | 9 sur 70 : **13 %** |
| 4 (Z7, Z8) | 11 nouveaux | 5 nouveaux | 1 nouveau | 17 nouveaux |
| **Neuf du round 4, rapporté aux rounds 1 à 3** | 11 sur 38 : **29 %** | 5 sur 25 : **20 %** | 1 sur 16 : **6 %** | 17 sur 79 : **22 %** |
| 5 (Z10, Z11) | 7 nouveaux | 2 nouveaux | 0 | 9 nouveaux |
| **Neuf du round 5, rapporté aux rounds 1 à 4** | 7 sur 49 : **14 %** | 2 sur 30 : **7 %** | 0 sur 17 : **0 %** | 9 sur 96 : **9 %** |
| 6 (Z12, balayage de contrôle) | 2 nouveaux | 1 nouveau, faible | 0 | 3 nouveaux |
| **Neuf du round 6, rapporté aux rounds 1 à 5** | 2 sur 56 : **4 %** | 1 sur 32 : **3 %** | 0 sur 17 : **0 %** | 3 sur 105 : **3 %** |
| 7 (Z13, second balayage) | 2 nouveaux, dont 1 faible | 0 | 1 nouveau, faible | 3 nouveaux |
| **Neuf du round 7, rapporté aux rounds 1 à 6** | 2 sur 58 : **3 %** | 0 sur 33 : **0 %** | 1 sur 17 : **6 %** | 3 sur 108 : **3 %** |

Le round 6 compte aussi 11 confirmations, le round 7 en compte 12.

**Ce que cela dit : arrêt décidé, règle non remplie à la lettre.** La règle (`recherche/ROUNDS.md`) demande deux rounds de suite à
5 % de neuf ou moins, sur les trois axes.
- **Facilité d'usage** : 3 % puis 0 %. Sous le seuil.
- **Fonctionnalités** : 4 % puis 3 %. Sous le seuil, mais le dernier round a encore trouvé un vrai manque (EX-75).
- **Beauté** : 0 % puis 6 %. **Au-dessus du seuil.** Sur 17 thèmes, un seul suffit à le passer.
- **Notre compte est plutôt bas.** Des précisions non comptées ont changé des exigences. Compté sévèrement, le round 7 vaut 5 à
  7 thèmes sur 108, soit 5 à 6 % au total (`CONTRE-LECTURE-FINALE.md`, CL-24).

`ROUNDS.md` écrit 14 % et 21 % pour les rounds 3 et 4 : c'est le premier compte. Un thème du round 3 a été retiré ensuite (Z10), d'où
13 % et 22 % ici.

**Pourquoi on s'arrête quand même.** Ce qui reste ne se lit pas ailleurs. Le numéro faux, les heures et « Ma file » se mesurent chez
nous. Le montant et la note se demandent à la commerciale. La beauté se juge en posant la maquette à côté des meilleurs écrans,
par un relecteur neuf. Un round de lecture de plus ne ferait rien de cela.

**Les thèmes, pour vérifier le compte.**
- *Round 1, fonctionnalités (23)* : file unique ; « rien de prévu » ; ordre ; report et compteur ; ménage des retards ; arrêt
  à la réponse ; issue et suite annoncée ; absence et relais ; exceptions du chef ; résumé et alertes ; devis ouvert ; devis
  périmé ; issue de visite ; attente avec motif ; réveil long ; nombre et heures d'appels ; vitesse ; effet du contrôle ;
  étapes cochées pour la forme ; règles de WhatsApp ; droit et opposition ; soirs et week-ends ; traitement en lot.
- *Round 1, facilité (16)* : enchaîner ; annuler ou confirmer ; clavier ; place du clavier après un geste ; taille des cibles ;
  gestes visibles ; liste et panneau ; détail replié ; dates rapides ; vide, chargement, panne ; modifié par un autre ; saisie au
  retour d'appel ; gestes appris ; outil trop gros ; téléphone personnel ; retrait immédiat de la ligne.
- *Round 1, beauté (12)* : densité ; couleur du retard ; contraste clair et sombre ; retrait de la navigation ; chiffres ;
  mouvement ; ton ; arabe ; calme ; beauté et efficacité ; tailles de texte ; palette.
- *Round 2 (19)* : F — « sans réponse » jamais saisi ailleurs, essai noté sans avancer, issue verrouillée, accusé seulement si le
  client écrit, effet de l'accusé non prouvé, étape hors créneau, attente sans date, canaux reliés seulement, métiers sans outil de
  relance, choisir le facile donne moins bien, retards ouverts oubliés ; U — appel envoyé vers le téléphone, jours impossibles
  retirés, appels captés par application, mot « hors ligne », touche Z ; B — gabarit maison, couleur de fond prise pour un texte,
  cadre du clavier du même or.
- *Round 3 (9 ; un dixième, « essai vain le moins noté », est retiré par Z10)* : F — coût d'une réponse imposée, plafond qui pousse à ne pas noter, recoupement du journal, message programmé
  qui s'annule ; U — échec porté par la ligne, « Annuler » qui n'efface que le dernier, liste dessinée
  d'un coup, file jamais visible ; B — ligne qui double au téléphone.
- *Round 4, Z8 (7)* : F — correction à la main respectée, règles contournées par la machine, mise en dormant automatique, étape
  sans retour, retard qui efface la suite, mesure qui remplace le but ; U — étape changée : le dire et l'annuler.
- *Round 4, Z7 (10)* : F — où s'affiche le script, sa forme, quand les réponses remplissent la fiche, usage non mesuré, le fondre ou
  l'abandonner ; U — mot à mot ou trame, voix sur les scripts, nombre de questions, dire la raison de l'appel ; B — séparer ce
  qu'on dit de ce qu'on doit savoir.
- *Round 5, Z10 (4)* : F — rattacher le script à un appel déjà noté, compter les ouvertures du script par personne, montrer ce qui a
  été annoncé au client ; U — le bandeau « Annuler » ne prend pas le clavier.
- *Round 5, Z11 (5)* : F — voir la liste froide avant de prendre, limite d'âge d'un dossier réveillé, ce que voit le client quand une
  autre personne le suit, fermeture d'un compte ; U — noter à la voix.
- *Round 6, Z12 (3)* : F — demander une décision au responsable, montant du devis sur la ligne ; U — liste qui se met à jour seule.
- *Round 7, Z13 (3)* : F — numéro à corriger, essayer à une autre heure après un échec ; B — ce qu'on coupe quand la ligne déborde.

---

## 9. Demandes aux autres sessions

La maquette peut montrer ces points. Les tâches ne peuvent pas les promettre avant accord. Les lignes « si besoin » dépendent de la
façon de construire, pas encore choisie.

| Quoi | Pourquoi | À qui |
|---|---|---|
| `fiche_funnel.py` : ne plus défaire une étape choisie à la main ; rendre l'étape avant et après dans la réponse ; écrire une raison à chaque passage au Froid ; rendre annulables les cas refusés | EX-19, 20, 22, 39 | session fiche |
| `models.py`, `models_cadence.py` et migrations : marque « numéro à corriger » ; si besoin, remarque et demande de décision, compteur d'ouverture du script, trace d'une étape choisie à la main | EX-22, 26, 30, 75, 77 | session fiche |
| `tasks.py` : lancer le message du matin les jours ouvrés | EX-27 | session fiche |
| Changer le responsable de fiches choisies ; donner une étape seule demanderait un champ neuf | EX-11 | session fiche |
| Contenu du panneau de la fiche ouvert à côté de la file | EX-38 | session fiche |
| `dispatch_views.py` : écrire qui lit la vue d'équipe, réponse vide pour un Technicien | EX-78 | session qui possède l'entrée des leads |
| `apps/ventes/domain/recouvrement.py` : raison écrite quand un devis expiré envoie au Froid | EX-20, 22 | session qui possède les ventes |
| `apps/parametres/` : heure des appels d'après devis ; questions du script réglables, cinq au plus | EX-07, 29 | propriétaire des paramètres |
| « Ma file » (`frontend/src/features/queue/`) : lire les étapes, pas la date de relance de la fiche | EX-28 | propriétaire de « Ma file » |
| Fermeture d'un compte : dire combien de dossiers il porte | EX-73 | propriétaire des comptes |
