# Suivi commercial — synthèse de la recherche avant la maquette

Écrit le 27/12/2026. Périmètre : la file des relances, le script d'appel, le report, le passage d'étape, le contrôle du
suivi et le cockpit d'équipe. La fiche du lead et la liste des leads sont à une autre session : ce qui les touche est marqué
« demande à la session fiche ».

**État.** Les quatre rounds sont lus en entier. Z7 (script d'appel) et Z8 (passage d'étape et contrôle), rendus en dernier, sont
intégrés, mais aucun agent neuf ne les a recontrôlés.

**D'où viennent les chiffres.** Chaque chiffre porte le code de son fichier.

| Code | Fichier | Ce que c'est |
|---|---|---|
| PROD | `comprendre/03-production.md` | la vraie base, lue seulement, du 28/09 au 27/12/2026 (90 jours) |
| ÉCRAN | `comprendre/04-ecrans-reels.md` | nos écrans regardés sur l'ERP d'essai |
| GESTES | `comprendre/05-taches-comptees.md` | trois tâches, gestes comptés |
| CODE | `comprendre/01-moteur-serveur.md` et `comprendre/02-ecrans.md` | notre code lu, pas essayé |
| Z4 | `recherche/Z4-mesures-de-nos-ecrans.md` | nos écrans mesurés dans le navigateur |
| R1 à R7, Z2, Z3, Z6, Z7, Z8 | `recherche/` | ce que font et disent les autres ; « R1-2 » est le constat 2 du fichier R1 |
| Z1, Z5 | `recherche/` | les deux recontrôles, faits par des agents neufs. Ils font foi sur les autres |

Les comptes sont nommés « compte A, B, C, D ». Aucun nom de client n'apparaît.

---

## 1. En une page : les dix choses à retenir

1. **La file marche, mais elle est cachée.** 2 313 étapes faites en 90 jours, dont 88 % le jour prévu (PROD). Pourtant la
   première ligne commence à 1 713 pixels du haut du cockpit, soit au deuxième écran (Z4). Vous avez décidé « la file en
   tête » : aujourd'hui elle est en quatrième.
2. **Le geste le plus fréquent est l'un des plus longs.** 998 messages sur 1 169 n'ont pas eu de réponse (PROD). Le noter
   demande 4 clics (GESTES). Les outils lus en demandent 1 ou 2, d'après leur documentation (Z2-6, non recontrôlé).
3. **On n'appelle presque jamais depuis l'ERP.** Le numéro y a été composé 23 fois, pour 1 143 appels notés (PROD). La
   commerciale appelle depuis son téléphone, et le numéro n'est pas sur la ligne (GESTES). Personne ne sait combien de fois le
   script est ouvert : ce n'est pas compté (Z7-1).
4. **Les retards ne sont pas chez la personne qui travaille la file.** 49 étapes sont en retard, aucune chez le compte A, qui
   fait 90 % du travail (PROD). Un contrôle qui la surveille vise à côté.
5. **342 échéances tombent à 18 h, quand presque personne ne travaille.** 39 étapes seulement ont été faites après 18 h
   (PROD). Elles glissent au lendemain.
6. **Le week-end attend le lundi, et cela se voit au devis.** 69 demandes sont arrivées un week-end. Le premier geste vient
   34,2 heures après en médiane. 46 % de ces demandes arrivent au devis, contre 61 % de celles des heures de travail (PROD).
   C'est un lien, pas une preuve : ces clients sont peut-être moins décidés.
7. **Nos lignes sont deux fois trop hautes, et sept éléments s'y touchent.** 117 pixels sur ordinateur, 211 à 370 sur
   téléphone (Z4). Notre module Tâches tient en 52 pixels (Z5).
8. **La même couleur dit « attention » et « cliquez ici ».** En thème sombre, l'or de l'alerte et l'or des boutons sont
   identiques (R7-36, confirmé par Z5). Deux textes sont trop pâles en thème clair (Z5).
9. **On ne sait pas encore combien de dossiers sortent du suivi.** Un premier comptage en trouve 25 sans étape prévue, un second,
   plus strict, en trouve 2 (PROD). L'écart n'est pas expliqué. Il faut recompter avant d'en faire une priorité.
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
| Messages | 1 169 : 998 sans réponse (85 %), 77 réponses, 27 à rappeler, 17 refus |
| À quel appel on joint | sur 215 fiches appelées : 99 au 1er, 25 au 2e, 17 au 3e, 15 du 4e au 7e, 59 jamais |
| Quand ça décroche | 11 h et 12 h : 36 % ; 16 h : 32 % ; 9 h : 25 %. Jeudi 39 %, vendredi 38 %, lundi 25 % |
| Demandes neuves | 273 : 103 en heures ouvrées, 101 en semaine hors heures, 69 le week-end |
| Premier geste (médiane) | 0,5 h en heures ouvrées ; 10,9 h hors heures ; 34,2 h le week-end |
| Jamais appelées | 58 fiches sur 273 : 31 chez B, 16 chez A, 10 chez D |
| Encore en retard | 49 étapes : 24 chez B, 16 chez D, 4 chez C, 5 sans responsable ; âge médian 13 jours. L'écart avec les 43 « ouvertes » n'est pas expliqué dans le fichier |
| Sorties du suivi | non établi : 25 fiches récentes sans étape au premier comptage, 2 au second, avec un filtre plus strict |
| Délai et contact | jointes au téléphone : 63 % avec un geste sous une heure, 56 % après 24 h (238 fiches) |
| Délai et devis | arrivées au devis : 64 % sous une heure, 49 % après 24 h ; semaine aux heures de travail 61 %, week-end 46 % |
| Appareil | ordinateur : 2 071 « Fait » ; téléphone : 362 |
| Notes | sur 342 étapes traitées (15 %), 27 caractères en médiane |
| Réglages d'équipe | 2 équipes déclarées, 0 objectif, 0 absence |

Ces taux sont des constats, pas des preuves : ni l'heure d'appel ni le délai ne sont tirés au sort, et les nombres sont petits.

### 2.2 Les écrans mesurés (Z4, ÉCRAN)

| Mesure | Suivi, ordinateur | Suivi, téléphone | Cockpit, ordinateur |
|---|---|---|---|
| Début de la première ligne | 952 pixels | 1 545 pixels | 1 713 pixels |
| Hauteur d'une ligne | 117 pixels | 211 à 370 pixels | 117 pixels |
| Lignes dessinées d'un coup | 364 | 364 | 393 |
| Éléments à toucher par ligne | 7 | 7 | 7 |
| Hauteur des boutons | 32 pixels | 32 pixels | 32 pixels |

- L'écran de l'ordinateur fait 900 pixels de haut : la file n'est visible à l'ouverture nulle part (Z4).
- Le cockpit mesure environ 79 000 pixels. Les blocs placés après la file sont à plus de 74 000 pixels : personne ne les voit
  (Z4).
- La liste arrive en 3,7 secondes et pèse 598 kilo-octets pour 393 lignes (ÉCRAN).
- L'ERP d'essai a beaucoup de vieux retards. Le nombre de lignes n'est pas celui de la production ; la hauteur d'une ligne et
  la place de la file, si.

### 2.3 Trois tâches, gestes comptés (GESTES)

| Tâche | Gestes chez nous | Ce qui coûte |
|---|---|---|
| Message resté sans réponse | 4 clics : WhatsApp, Fait, Pas de réponse, Confirmer | 7 réponses au choix ; rien ne mène à la ligne suivante |
| Noter un appel | au moins 4 clics, plus un long défilement | numéro absent de la ligne ; numéro et issues tout en bas du script |
| Reporter | 4 gestes | 9 h par défaut ; aucun choix rapide ; deux chemins différents |

### 2.4 Ce qui n'est pas mesuré

- Le temps passé par étape. 664 enchaînements sur 2 215 durent moins d'une minute (PROD). Cela peut être des envois en
  série ou des cases cochées sans rien faire : on ne sait pas.
- La vraie réponse du client sur WhatsApp : l'ERP ne lit pas WhatsApp.
- La vraie durée et la vraie heure des appels : ils partent d'un téléphone.
- D'où viennent les 100 appels sans issue (ancien écran, téléphone, autre chemin).
- Combien de fois le script d'appel est ouvert, et combien de réponses en sortent (Z7-1).
- Ce que la commerciale pense de l'écran : personne ne le lui a demandé.
- La file du cockpit sur téléphone : elle n'était pas chargée après 5 secondes (Z4).

---

## 3. Les trois axes, point par point

« Confirmé » veut dire relu par un agent neuf (Z1 ou Z5). Sans mention, le constat n'est pas recontrôlé.

### 3.1 Fonctionnalités

| Point | Les meilleurs | TAQINOR | Écart | Proposition |
|---|---|---|---|---|
| Ce qui entre dans la file | Close y met les réponses et les appels manqués, plus ancien d'abord (R1-1, confirmé) | des étapes datées ; une demande de rappel ou un devis rouvert y crée déjà une ligne (CODE) | une réponse sur WhatsApp n'y entre que si on la note | un groupe « Le client nous attend », tout en haut |
| Pourquoi la ligne est là | Salesloft montre le signal sur chaque tuile (R1-5, confirmé) | libellé d'étape et quatre pastilles (ÉCRAN) | il faut interpréter | une phrase : ce qui s'est passé, puis quoi faire |
| Ordre de la file | Close : du plus ancien au plus récent (R1-1, confirmé) | retards d'abord, puis aujourd'hui par heure (code relu) | l'ordre n'est écrit nulle part | garder l'ordre, l'écrire en une phrase |
| Fiche sans suite | Pipedrive en fait un état visible (R1-2, confirmé) ; Kommo : une prochaine action par dossier (R5-8, confirmé) | 25 ou 2 fiches récentes sans suite, selon le comptage (PROD) | on ne sait pas les compter | recompter ; une liste « Sans suite » dans le contrôle, sur une ligne si elle est vide |
| Heure des étapes | GoHighLevel repose au créneau suivant (Z3-4) | 342 échéances à 18 h (PROD) | l'heure ne correspond pas au travail réel | la poser dans les heures travaillées (question 1) |
| Demandes du week-end | conseil d'éditeurs : les traiter en premier (Z3-1) | 34,2 h d'attente médiane (PROD) | rien ne les distingue le lundi | groupe « Arrivées depuis vendredi soir » |
| Vieux retards | Outreach conseille le ménage ; un blog donne quatre décisions (R1-16, confirmé) | 49 étapes, 13 jours d'âge médian (PROD) | aucun geste de tri | sur la ligne : faire, reporter, confier, classer |
| Absence | Salesloft décale les échéances entre deux dates (R1-20, confirmé) | le réglage existe ; 0 absence déclarée (PROD) | réglage inconnu ou introuvable | un geste daté, avec un relais |
| Client qui répond | l'arrêt automatique vaut surtout pour l'e-mail ; WhatsApp nulle part (R1-17, en partie) | la réponse se note depuis une étape ouverte | rien pour une réponse hors plan depuis la file | « Il a répondu », en deux gestes, sur toute ligne |
| Issue d'un appel | HubSpot : liste courte (R1-21, confirmé) ; Outreach dit ce que l'issue déclenche (R1-22, confirmé) | la suite est annoncée ; 100 appels sans issue (PROD) | une porte laisse passer | aucun appel fermé sans issue |
| Message envoyé | aucun des quatre outils étudiés ne fait saisir « sans réponse » (Z2-3) | réponse à choisir parmi 7 (GESTES) | on saisit un non-événement 998 fois | un seul geste (question 4) |
| Devis rouvert | Aurora signale chaque ouverture (R2-1, confirmé) | une seule étape posée, jamais doublée (code relu) | rien ne distingue un devis périmé rouvert | le dire sur la ligne |
| Changement d'étape | HubSpot avance sur une preuve de contact (Z8-1) ; aucune page lue ne montre de message (Z8-8) | la réponse fait avancer la fiche (CODE) | la personne ne le voit pas toujours | le dire après coup, avec « Annuler » |
| Passage au Froid | aucune mise en dormant automatique par défaut dans les pages lues (Z8-1) | cinq chemins automatiques, dont un sans raison écrite (CODE) | sortie muette | toujours une raison, et une liste des sorties récentes |
| Retards dans le contrôle | Salesloft oublie ceux qui restent ouverts (R1-24, confirmé) | deux calculs peuvent se contredire pendant un congé (CODE) | chiffre discutable | compter l'encore ouvert, un seul calcul |
| Contrôle par exceptions | Pipedrive et HubSpot : vues « sans activité » toutes faites (Z8-16) | contrôle présent ; il ne mène qu'à la fiche (CODE) | on constate, on n'agit pas | chaque liste permet d'agir |
| Résumé du matin | HubSpot : court, à 8 h, jours ouvrés (R1-26, confirmé) | un avis part à 8 h 30, sans parler des étapes de la file (CODE) | il manque l'essentiel | un message court sur la file ; rien s'il n'y a rien |

### 3.2 Facilité d'usage

| Point | Les meilleurs | TAQINOR | Écart | Proposition |
|---|---|---|---|---|
| Voir son travail en arrivant | Close : une seule boîte à traiter, qui réunit tout (R1-1, confirmé) | 952 à 1 713 pixels plus bas (Z4) | un à deux défilements | la file en tête, le reste après |
| Noter « pas de réponse » | 1 à 2 gestes (Z2-6) | 4 (GESTES) | le double ou plus | un toucher, puis « Annuler » |
| Appeler | Pipedrive envoie l'appel vers le téléphone (Z2-1) | numéro composé 23 fois dans l'ERP pour 1 143 appels (PROD) | l'écran ne colle pas à l'usage | numéro lisible et cliquable sur la ligne |
| Reporter | Close : jours nommés, week-ends sautés (Z2-10) ; Attio : Demain, Semaine prochaine (R1-11, confirmé) | 4 gestes, 9 h par défaut (GESTES) | pas de choix rapide | boutons datés en clair |
| Après un geste | Zendesk ouvre le suivant (R6-1, confirmé) ; Close et HubSpot offrent « suivant » (R6-3, confirmé) | rien ne se passe (GESTES) | on cherche sa ligne | la suivante est marquée, on reste libre |
| Voir la fiche | liste plus panneau à côté (R6-6, confirmé) | cliquer sur le nom quitte la file, sans retour (ÉCRAN) | on perd sa place | panneau à côté, file intacte |
| Se corriger | fenêtres d'annulation observées de 5 à 30 secondes (R6-10, confirmé) | annulation 24 h, sauf dans la file où elle s'arrête à la session (CODE) | on ne la trouve plus | bandeau, plus liste « Fait aujourd'hui » |
| Clavier | Close se traite sans souris (R1-10, confirmé) | aucun raccourci (GESTES) | — | quelques touches, jamais pour fermer ou archiver |
| Téléphone | cibles de 1 cm (NN/g), 48 dp (Android), 44 pt (Apple) (R6-30, confirmé) | 32 pixels ; une à deux lignes par écran (Z4) | sous les trois repères | vraie version téléphone de la ligne |
| Pendant l'appel | l'issue se note au même endroit que le script chez HubSpot et Close (Z7-7) ; réponses à cocher chez noCRM (Z7-20) | numéro et issues tout en bas (CODE) ; un message à l'écran par réponse (Z7) | long défilement, bruit | numéro et issues toujours visibles ; cocher sans bruit |
| Forme du script | une trame à parcourir, pas un texte à réciter (Z7-10) ; Close se passe de texte (Z7-5) | cinq questions au plus, votre décision du 21/09 (Z7) | peu lisible en parlant | raison de l'appel et trois repères sous la ligne en cours ; le script entier à un clic |
| Rien à faire, chargement, panne | dire l'état, proposer un geste (R6-20, confirmé) ; forme grise pendant l'attente (R6-21, confirmé) | même phrase pour « rien » et « filtré » ; des blocs s'effacent en silence (CODE) | on croit avoir fini | trois états, trois textes, un « Réessayer » |
| Longue liste | — (aucune référence recontrôlée) | 393 lignes dessinées d'un coup (Z4) | 3,7 s d'attente (ÉCRAN) | n'afficher que le nécessaire |

### 3.3 Beauté

| Point | Les meilleurs | TAQINOR | Écart | Proposition |
|---|---|---|---|---|
| Hauteur de ligne | Carbon : 24 à 64 pixels, 64 pour deux lignes de texte (R6-15, confirmé) | 117 ; notre module Tâches : 52 (Z4, Z5) | presque le double | 64 au plus, 52 visés |
| Gestes sur la ligne | Front a caché ses actions : une quinzaine d'auteurs recomptés s'en plaignent (R7-20, confirmé) | 6 boutons, plus le nom (Z4) | trop, mais rien de caché | quatre gestes écrits, le reste dans un menu |
| Couleur d'alerte | un seul rouge, sur l'urgent (R7-41, confirmé) | l'or de l'alerte est l'or des boutons (R7-36, confirmé) | l'œil ne trie pas | une couleur d'alerte à part |
| Retard | Todoist replie la section (R7-4, confirmé) ; jamais la couleur seule (R7-40, confirmé) | « En retard » écrit deux fois par ligne (ÉCRAN) | mur de pastilles | une section comptée ; l'âge en mots |
| Contraste des textes | 4,5 pour 1 au minimum (R7-35, confirmé) | 1,89 et 3,03 sur deux textes en clair (Z5) | illisible pour certains | corriger, puis une garde automatique |
| Ce qui domine | Linear met la navigation en retrait (R7-30, confirmé) | contrôle, cartes et chaîne passent avant la file (Z4) | la file n'est pas l'héroïne | un seul bloc fort, le reste discret |
| Chiffres | même largeur pour comparer (R7-50, confirmé) ; toujours un repère (R7-51, confirmé) | un nombre isolé sans nom sur chaque ligne (ÉCRAN) | on ne sait pas le lire | aucun nombre sans son nom |
| Texte à dire | à distinguer de ce qu'il faut savoir (Z7-18, Z7-19, déduction) | 12 et 14 pixels mélangés (Z7) | on cherche sa phrase | la phrase en 16 pixels, le reste discret |
| Mouvement | court, et coupé si l'utilisateur le demande (R7-60, R7-62, confirmés) | rien au départ d'une ligne | on doute que ce soit pris | repli bref, puis la suivante |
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

### 4.3 Contradictions entre rapports, et comment on tranche

| Sujet | Les deux versions | Décision |
|---|---|---|
| Hauteur d'une ligne | 150 pixels (ÉCRAN) ; 117 (Z4) | 117 pour la ligne. Une étape occupe environ 185 pixels au cockpit, avec « Arrêter la cadence » et les marges (calcul : 72 700 / 393) |
| Hauteur visée | 56 à 64 (R6, R7) ; 52 chez nous (Z5) | 64 au plus, car deux lignes de texte ; 52 si une seule suffit |
| Nombre de gestes visibles | deux (R6) ; quatre (R7) | quatre, car les plaintes chez Front visent les gestes cachés. À essayer en maquette |
| Place de la file | « en tête » (votre décision, `BRIEF-COMMUN.md`) ; quatrième (code du 30/09) | en tête. C'est un écart à corriger, pas une question |
| Bouton « Appeler » grisé | motif caché dans une bulle (ÉCRAN) ; motif écrit dessous (CODE) | le code relu l'écrit bien sous les boutons. À revoir à l'écran, sans exigence |
| Annulation chez nous | non trouvée (Z2) ; 24 heures (CODE) | elle existe. Le problème est qu'on ne la retrouve pas |
| « Passer » et « Sauter » | employés l'un pour l'autre | « Passer » ne fait rien, « Sauter » ferme l'étape. Deux mots, deux places |
| Passages automatiques vers le Froid | sept portes, puis cinq (Z8) | cinq sont automatiques (CODE). À recompter avant de construire |
| Le bouton « Appeler » « n'a servi que 23 fois » | première version de PROD ; correction du 27/12 | les 23 comptent le numéro composé dans l'ERP, pas l'ouverture du script |
| Ligne basse et repères d'appel | 64 pixels au plus (R6, Z5) ; trois questions sous le numéro (Z7) | les repères ne se déplient que sous la ligne en cours ; les autres restent basses |
| Aller à la suivante | ouverture automatique (Zendesk) ; au choix (Front, Close) | la suivante est marquée, jamais ouverte de force |

### 4.4 Les arguments contre nos propres propositions

**Fonctionnalités**
- *Un groupe « Le client nous attend » peut mentir.* L'ERP ne lit pas WhatsApp. Si personne ne note la réponse, le groupe est
  vide alors que des clients attendent. Il faut donc dire à l'écran que ce groupe dépend de ce qu'on note.
- *Le contrôle est peut-être le mauvais remède.* Avec une personne qui fait 90 % du travail (PROD), réattribuer une fois les
  fiches des autres comptes réglerait l'essentiel (Z8).
- *Rendre l'issue obligatoire peut faire écrire n'importe quoi.* Aucune étude ne le mesure dans la vente (Z6).

**Facilité d'usage**
- *Moins de clics peut donner des réponses moins justes* (Z2). 664 enchaînements durent déjà moins d'une minute (PROD). C'est
  pourquoi chaque geste rapide a son « Annuler » et une trace.
- *Le report rapide peut effacer une promesse.* 83 reports sur 112 suivent une date dite par le client (PROD). Le choix de la
  date précise reste donc au même niveau que les boutons rapides.
- *Passer seul à la suivante enlève la liberté.* Un éditeur connu en ergonomie déconseille un ordre imposé (Z5).
- *Le script gêne peut-être plus qu'il n'aide.* La commerciale connaît sans doute ses cinq questions (Z7). Il sert surtout à une
  nouvelle recrue et aux dossiers professionnels ou agricoles. D'où la mesure avant de trancher (EX-30).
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
  PARI = notre idée, sans référence.
- FERME prouve le problème ou la référence. **Les seuils de « fini quand » sont nos cibles**, pas des chiffres tirés d'études.
- Les mesures se refont sur l'ERP d'essai, ordinateur 1440 × 900 et téléphone 390 × 844, en thème clair et en thème sombre.

### 5.1 Fonctionnalités

| N° | Axe | Sujet | Preuve et contrôle | Référence | Ce qu'on doit voir | Fini quand | Force | Décision |
|---|---|---|---|---|---|---|---|---|
| EX-01 | F | file | R1-1, R5-1 confirmés | Close, respond.io | un premier groupe « Le client nous attend » : réponse notée, rappel demandé, devis rouvert | ces lignes sont avant toutes les autres ; aucune ne sort sans un geste humain ; le groupe dit qu'il dépend de ce qu'on note | FERME | à garder |
| EX-02 | F | file | R1-17 en partie ; l'ERP ne lit pas WhatsApp (GESTES) | HubSpot (arrêt à la réponse) | « Il a répondu » sur toute ligne, même hors plan | 2 gestes au plus ; la cadence s'arrête et l'écran le dit | PROBABLE | à garder |
| EX-03 | F | ligne | R1-5 confirmé | Salesloft Rhythm | une phrase dit pourquoi la ligne est là et quoi faire | 100 % des lignes ont cette phrase, 90 signes au plus | FERME | à garder |
| EX-04 | F | file | R3-3 non contrôlé | Close (ordre fixe) | l'ordre de la file est écrit en une phrase | deux ouvertures de suite donnent le même ordre ; un geste ne déplace aucune autre ligne | PROBABLE | à garder |
| EX-05 | F | contrôle | R1-2, R5-8 confirmés ; notre nombre n'est pas établi (25 ou 2, PROD) | Pipedrive, Kommo | une section « Sans suite », avec « Poser une suite », « Classer », « Attribuer » | elle ne compte ni les « ne plus contacter » ni les restes d'import ; son nombre égale un recomptage fait à part ; chaque fiche se traite sans quitter la liste | FERME | à garder |
| EX-06 | F | passage d'étape | R1-18 confirmé ; chez nous, le trou reste à recompter (PROD) | noCRM, Pipedrive | un plan qui se termine laisse une suite ou une décision à prendre | un essai par plan : 0 fiche sans étape ni décision après la dernière étape | FERME | à garder, après recomptage |
| EX-07 | F | file | production : 342 échéances à 18 h, 39 étapes faites après 18 h | GoHighLevel (fenêtre d'envoi, Z3-4) | aucun appel posé hors des heures décidées | 0 nouvelle étape d'appel hors de ces heures sur une semaine d'essai | FERME | à demander (question 1) |
| EX-08 | F | file | production : 69 demandes le week-end, 34,2 h de médiane, 46 % au devis contre 61 % en heures de travail | conseil d'éditeurs (Z3-1) | le lundi, un groupe « Arrivées depuis vendredi soir », compté, avant les relances | toute demande neuve du week-end y est ; la plus ancienne en premier | FERME | à garder |
| EX-09 | F | ligne | production : 49 retards, âge médian 13 jours ; R1-16 confirmé | Outreach (ménage) | sur un retard ancien : faire, reporter, confier, classer | les 4 choix paraissent à partir de 5 jours ouvrés de retard ; rien ne se ferme seul | FERME | à garder |
| EX-10 | F | cockpit d'équipe | production : 0 absence déclarée ; R1-20 confirmé | Salesloft (pause) | « Absent du… au…, remplacé par… » | en 4 gestes au plus ; l'écran annonce le nombre d'étapes touchées ; 0 retard compté pendant l'absence | FERME | à garder |
| EX-11 | F | cockpit d'équipe | production : 0 retard chez A, 24 chez B, 16 chez D | Outreach, Kommo (R1-23 en partie) | chaque retard ouvert, par personne, avec « Confier à » | la liste s'ouvre en 1 geste et une étape change de main en 2 | FERME | à demander (question 2) |
| EX-12 | F | script d'appel | production : 100 appels sans issue sur 1 143 | HubSpot (issues courtes, R1-21 confirmé) | tout appel fermé porte une issue | 0 appel sans issue sur les étapes neuves, quel que soit le chemin | FERME | à garder |
| EX-13 | F | script d'appel | R1-22 confirmé | Outreach | chaque réponse dit, avant le clic, ce qu'elle va poser | 100 % des réponses ont leur suite écrite, tirée de la table unique du parcours | FERME | à garder |
| EX-14 | F | script d'appel | R3-2 non contrôlé | HubSpot (contre-exemple) | la réponse ne ferme que l'étape de la fiche ouverte, et la nomme | un essai sur une fiche à deux étapes n'en ferme qu'une | PROBABLE | à garder |
| EX-15 | F | file | R2-1, R2-23 confirmés ; R2-4 en partie | Aurora, OpenSolar, Solargraf | « A rouvert son devis, 3 fois depuis hier », ou « devis jamais ouvert », dans la phrase de la ligne | 3 ouvertures donnent 1 ligne ; un devis périmé rouvert est dit « périmé » ; « jamais ouvert » ne crée pas d'étape | FERME | à garder |
| EX-16 | F | report | production : 83 reports sur 112 convenus avec le client | Kommo (R5-11) | un rappel promis porte « promis au client, 15 h » | il monte en tête à l'heure dite ; un report en lot ne peut pas le déplacer | FERME | à garder |
| EX-17 | F | report | production : 20 étapes reportées deux fois ou plus | aucune : personne ne compte les reports (R1-15 en partie) | « Reporté 2 fois, prévu au départ le 12 » | la première date reste visible sur la ligne et dans le contrôle | FERME | à garder |
| EX-18 | F | report | Z6-5 non contrôlé | Help Scout, Missive | une étape reportée revient si une réponse du client est notée | une réponse notée avant la date ramène la ligne dans « Le client nous attend » | PROBABLE | à garder |
| EX-19 | F | passage d'étape | Z8-1, Z8-8 non contrôlés | HubSpot (avance seul, sans le dire) | « Passée de Nouveau à Contacté, car le client a été joint », avec « Annuler » | le message paraît à chaque passage causé par un geste ; « Annuler » rend l'étape d'avant | PROBABLE | à garder |
| EX-20 | F | passage d'étape | code lu : un chemin vers le Froid sans raison ; Z8-4 non contrôlé | Pipedrive (motif de perte) | toute sortie vers le Froid écrit sa raison | un essai par chemin automatique ; 0 raison vide | PROBABLE | à garder |
| EX-21 | F | contrôle | Z8-1 non contrôlé ; l'écran est notre idée | aucune | « Passées au Froid ces 7 derniers jours », avec « Reprendre » | une fiche mise au Froid par le dernier réveil y figure avec sa raison | PARI | à garder |
| EX-22 | F | passage d'étape | Z8-2, Z8-3 non contrôlés ; chez nous, à vérifier | HubSpot, GoHighLevel | l'étape choisie à la main n'est pas refaite par la machine | un événement ancien rejoué après un changement à la main ne bouge rien | PROBABLE | à garder, après lecture de notre code |
| EX-23 | F | contrôle | R1-24 confirmé ; code lu : pastille et filtre se contredisent en congé | Salesloft (contre-exemple) | un seul nombre de retards, qui compte ce qui est encore ouvert | bandeau, filtre et pastilles donnent le même nombre, congé compris | FERME | à garder |
| EX-24 | F | contrôle | production : 2 313 faites, 484 retirées, 8 sautées ; R3-7 non contrôlé | HubSpot (plaintes) | faites, tentées sans joindre, reportées, sautées, retirées : à part | la somme égale le total dû ; chaque nombre ouvre sa liste | FERME | à garder |
| EX-25 | F | contrôle | code lu : « joint » a deux sens ; deux calculs du premier contact | aucune | un mot, un calcul, sa définition au même endroit | le même nombre sur le cockpit, le contrôle et la vue d'équipe | PROBABLE | à demander (question 3) |
| EX-26 | F | contrôle | R5-6 confirmé | respond.io | le responsable laisse une remarque sur une ligne | la personne concernée la voit sur sa ligne ; rien ne part au client | FERME | à garder |
| EX-27 | F | file | R1-26 confirmé ; code lu : l'avis de 8 h 30 ne parle pas des étapes | HubSpot | un message du matin : à faire, en retard, rappels promis | 1 message par jour ouvré au plus ; aucun s'il n'y a rien ; il ouvre la file | FERME | à garder |
| EX-28 | F | téléphone | code lu : l'accueil mobile lit une autre liste | Close, Pipedrive (même liste partout) | la même file sur téléphone et ordinateur | même compte et même première ligne au même moment | PROBABLE | à garder |
| EX-29 | F | script d'appel | code lu : les messages se règlent, pas les questions (CODE, Z7) | GoHighLevel, JustCall (textes préparés par un administrateur) | les questions du script viennent des paramètres, cinq au plus | changer une question dans les paramètres la change à l'écran ; une sixième est refusée avec son motif | PROBABLE | à garder |
| EX-30 | F | script d'appel | code lu : l'ouverture du script n'est comptée nulle part (Z7-1) | aucune | on sait combien d'appels sont notés avec le script ouvert, et combien de réponses en sortent | le chiffre se lit après une semaine ; ce qui n'a pas servi en quatre semaines est proposé au retrait | PROBABLE | à garder |

### 5.2 Facilité d'usage

| N° | Axe | Sujet | Preuve et contrôle | Référence | Ce qu'on doit voir | Fini quand | Force | Décision |
|---|---|---|---|---|---|---|---|---|
| EX-31 | U | file | mesure : 952, 1 713 et 1 545 pixels (Z4) ; décision du fondateur | Close | la file ouvre l'écran, pour tous les rôles | la première ligne est entière à l'ouverture, à moins de 320 pixels du haut sur ordinateur et 420 sur téléphone | FERME | à garder |
| EX-32 | U | ligne | production : 998 messages sans réponse ; 4 clics (GESTES) | Close, Salesloft (Z2-6) | un message sans réponse se note en un toucher | 1 geste après l'envoi, sans « Confirmer », avec « Annuler » | FERME | à demander (question 4) |
| EX-33 | U | ligne | production : numéro composé 23 fois dans l'ERP pour 1 143 appels | Pipedrive | le numéro est écrit sur la ligne | lisible sans clic ; 1 toucher compose sur téléphone ; 1 clic copie sur ordinateur | FERME | à garder |
| EX-34 | U | script d'appel | production : 675 non joints ; au moins 4 clics (GESTES) ; Z7-8 non contrôlé | Close, Outreach | « Pas joint » se note depuis la ligne, sans ouvrir le script, et propose le WhatsApp prêt | 2 gestes au plus jusqu'au message ouvert ; rien ne part tout seul | FERME | à garder |
| EX-35 | U | report | mesure : 4 gestes, 9 h par défaut (GESTES) ; R1-11 confirmé | Close, Attio | des boutons datés : « demain », « lundi 4 », « dans une semaine », « date précise » | 2 gestes ; jours non travaillés absents ; heure prise dans les heures d'appel ; même choix par les deux chemins | FERME | à garder |
| EX-36 | U | file | R6-1, R6-13 confirmés ; rien chez nous (GESTES) | Zendesk | après un geste, la ligne suivante est marquée | le clavier est sur elle ; elle reste au même endroit ; on peut aller ailleurs | FERME | à garder |
| EX-37 | U | file | R1-3 confirmé | HubSpot | « Passer » va à la suivante sans rien écrire | aucun changement dans l'historique ; distinct de « Sauter » | FERME | à garder |
| EX-38 | U | file | mesure : cliquer sur le nom quitte la file (ÉCRAN) ; R6-6 confirmé | guides NN/g et Apple | la fiche s'ouvre à côté, la file reste | fermer rend la même ligne, au même défilement, avec les mêmes filtres | FERME | demande à la session fiche (contenu du panneau) |
| EX-39 | U | états | R6-10 confirmé ; Z6-11 non contrôlé ; annulation perdue à la fermeture (CODE) | Todoist, Gmail | un bandeau « Annuler », puis une liste « Fait aujourd'hui » avec « Rouvrir » | 5 gestes de suite se défont un par un, même après avoir fermé l'écran, pendant 24 h | FERME | à garder |
| EX-40 | U | états | Z6-12 non contrôlé | Carbon | un enregistrement raté se voit sur la ligne | réseau coupé : la ligne reste, dit « non enregistré », garde réponse, note et date, propose « Réessayer » | PROBABLE | à garder |
| EX-41 | U | états | règle du fondateur du 02/11 ; code lu : « Indisponible » sans geste | guide web.dev | une mise à jour ratée ne vide jamais la liste | l'ancienne liste reste, avec « à jour à 10 h 42 » et « Réessayer », sur la file, le suivi, la vue d'équipe et les chiffres | PROBABLE | à garder |
| EX-42 | U | états | R6-20 confirmé ; même phrase pour deux cas (CODE) | NN/g, Primer | « tout est fait », « aucun résultat pour ce filtre » et « pas chargé » sont trois écrans | trois textes, trois gestes ; jamais « tout est fait » pendant un chargement ou après une panne | FERME | à garder |
| EX-43 | U | états | mesure : 3,7 s pour 393 lignes (ÉCRAN), toutes dessinées (Z4) ; R6-21 confirmé | NN/g (formes grises) | la première ligne vient vite, une forme grise l'annonce | première ligne en moins de 1,5 s avec 393 lignes ; 50 lignes dessinées au plus à l'ouverture | FERME | à garder |
| EX-44 | U | file | R1-10, R6-12 confirmés ; aucun raccourci (GESTES) | Close | monter, descendre, ouvrir, passer, aide par « ? » | la file se parcourt sans souris ; lettres écrites sur les boutons ; désactivable ; aucune touche ne ferme, n'archive ni n'arrête | FERME | à garder |
| EX-45 | U | téléphone | mesure : boutons de 32 pixels (Z4) ; R6-30 confirmé | Android, Apple | des boutons assez grands pour le pouce | 44 pixels au moins, 8 d'écart, sur tout le parcours | FERME | à garder |
| EX-46 | U | téléphone | mesure : 211 à 370 pixels par ligne (Z4) ; 362 « Fait » au téléphone (PROD) | Pipedrive (R1-28 confirmé) | une ligne pensée pour le téléphone | 140 pixels au plus par ligne ; 4 lignes visibles une fois la file en haut | FERME | à garder |
| EX-47 | U | téléphone | R1-29 en partie ; R6-8, Z2-1, Z7-3 non contrôlés | HubSpot mobile | au retour de l'appel, la même ligne et la même question sont là, avec « Alors, cet appel ? » | essai sur un vrai téléphone, avec un vrai appel ; fermer ne note rien | PROBABLE | à garder |
| EX-48 | U | script d'appel | mesure : long défilement (GESTES) | HubSpot, Close (Z7-7) | numéro et issues restent visibles pendant tout le script | 0 défilement pour composer ou noter l'issue, sur les deux tailles d'écran | FERME | à garder |
| EX-49 | U | script d'appel | code lu : seule la note de « Fait » est gardée ; R3-8 non contrôlé | HubSpot (brouillon, Z7-6) | fermer le script par erreur ne perd rien | réponses, note et date reviennent à la réouverture | PROBABLE | à garder |
| EX-50 | U | script d'appel | Z7-10, Z7-13 non contrôlés | Aircall, noCRM | sous la ligne en cours : la raison de l'appel et trois questions encore sans réponse | visibles sans clic aux deux tailles ; une réponse se donne en 1 toucher ; le script entier est à 1 clic | PROBABLE | à demander (question 6) |
| EX-51 | U | script d'appel | code lu : un message à l'écran par réponse (CODE, Z7) | noCRM (cases à cocher) | une réponse se coche sur place, sans bruit | cinq réponses donnent cinq coches et 0 message empilé ; chacune se corrige | PROBABLE | à garder |
| EX-52 | U | contrôle | code lu : le contrôle ne mène qu'à la fiche ; Z8-19 non contrôlé | Pipedrive | on agit depuis chaque liste du contrôle | chaque ligne porte au moins un geste ; aucun nombre qui ne s'ouvre pas | PROBABLE | à garder |
| EX-53 | U | contrôle | code lu : la phrase repliée oublie les attentes échues ; un bloc en panne disparaît | aucune | replié, le contrôle dit tout ce qui cloche | la somme de la phrase égale celle des sections ; une panne est écrite | PROBABLE | à garder |
| EX-54 | U | cockpit d'équipe | mesure : page vide sans geste (ÉCRAN) ; 0 objectif (PROD) ; deux vues d'équipe (CODE) ; R6-20 confirmé | Primer | une seule vue d'équipe, qui dit quoi faire quand elle est vide | l'autre adresse y conduit ; un bouton mène au réglage ; le menu n'est pas montré à qui n'y a pas droit | FERME | à demander (question 5) |
| EX-55 | U | états | code lu : champs sans nom, rien d'annoncé ; R7-27 confirmé | norme WCAG | une personne qui n'y voit pas sait ce qui vient d'être fait | chaque champ a un nom ; chaque geste est annoncé ; 0 erreur au contrôle automatique d'accessibilité | FERME | à garder |

### 5.3 Beauté

| N° | Axe | Sujet | Preuve et contrôle | Référence | Ce qu'on doit voir | Fini quand | Force | Décision |
|---|---|---|---|---|---|---|---|---|
| EX-56 | B | ligne | mesure : 117 pixels (Z4) ; R6-15 confirmé ; 52 dans Tâches (Z5) | Carbon, notre module Tâches | une ligne basse, deux lignes de texte au plus | 64 pixels au plus sur ordinateur ; 8 lignes visibles à l'ouverture | FERME | à garder |
| EX-57 | B | ligne | mesure : 6 boutons (Z4) ; R7-20, R7-21 confirmés | Front (plaintes), NN/g | quatre gestes écrits, le reste sous « Plus » | Appeler, WhatsApp, Noter, Reporter toujours visibles ; 0 geste fréquent caché au survol | FERME | à garder |
| EX-58 | B | couleurs | mesure : même or pour l'alerte et l'action (Z5) ; R7-36 confirmé | Few | l'alerte et le bouton n'ont pas la même couleur | deux couleurs distinctes dans les deux thèmes ; le cadre du clavier se voit sur un bouton doré | FERME | à garder |
| EX-59 | B | couleurs | mesure : 1,89 et 3,03 (Z5) ; R7-35 confirmé | norme WCAG | tous les textes se lisent, en clair comme en sombre | 4,5 pour 1 partout ; une garde automatique refuse une couleur de fond prise pour un texte | FERME | à garder |
| EX-60 | B | file | R7-4, R7-40, R7-41 confirmés ; « En retard » écrit deux fois (ÉCRAN) | Todoist, Few | une section « En retard », comptée et repliable, « 3 jours ouvrés » en mots | un seul signal rouge par ligne ; lisible en noir et blanc | FERME | à garder |
| EX-61 | B | ligne | mesure : 5 couleurs de texte, 5 fonds (Z4) ; cible à nous | Linear | une ligne presque sans pastilles | 3 couleurs de texte et 2 fonds au plus par ligne | FERME | à garder |
| EX-62 | B | ligne | mesure : un nombre sans nom sur chaque ligne (ÉCRAN) ; R7-50 confirmé | Vercel | aucun nombre sans son nom ; chiffres alignés | 0 nombre isolé ; les colonnes de chiffres tombent droit | FERME | à garder |
| EX-63 | B | script d'appel | code lu : 12 et 14 pixels mélangés ; Z7-14, Z7-19 non contrôlés | aucune (déduction) | la phrase à dire ressort ; dessous, en discret, ce qu'on cherche à savoir | phrase en 16 pixels au moins ; aucune consigne dans le bloc à dire | PROBABLE | à garder |
| EX-64 | B | contrôle | R7-51 confirmé | Few | chaque chiffre du contrôle a son repère | période d'avant ou cible à côté ; sous 20 cas, le compte à la place du pourcentage | FERME | à garder |
| EX-65 | B | file | R7-30 confirmé ; mesure : trois blocs passent avant la file (Z4) | Linear | un seul bloc fort à l'écran : la file | contrôle et vue d'équipe tiennent en une ligne chacun quand rien ne cloche | FERME | à garder |
| EX-66 | B | couleurs | mesure : carte et fond à 1,06, trait à 1,29 en clair (Z5) ; R7-35 confirmé | norme APCA | on distingue une ligne de la suivante | séparation visible dans les deux thèmes, au seuil publié pour un trait (Lc 15) | FERME | à garder |
| EX-67 | B | ligne | R7-70 confirmé ; absent de la file (code lu) | norme W3C | un nom en arabe ne dérange ni le numéro ni la ponctuation | nom arabe, numéro et date restent dans l'ordre sur un exemple | FERME | à garder |
| EX-68 | B | ligne | R7-60, R7-62 confirmés | NN/g | la ligne faite se replie doucement | 0,2 seconde au plus ; rien ne bouge si l'appareil demande moins d'animations ; la ligne part après l'accord du serveur | FERME | à garder |
| EX-69 | B | états | R7-26 confirmé | Primer, Close | « C'est fait pour aujourd'hui », et ce qui vient demain | une phrase, un geste ; pas de confettis ; aucun reproche dans les textes de retard | FERME | à garder |
| EX-70 | B | file | mesure : le titre dit « Clients » sur l'écran du suivi (ÉCRAN) ; code lu : le filtre montre des identifiants de connexion ; R5-38 confirmé | respond.io (mots courts et fixes) | le même mot pour la même chose partout | bon titre sur chaque écran ; noms des personnes, jamais leur identifiant ; un seul mot pour « en retard » ; un petit lexique le fixe | FERME | à garder |

---
### 5.4 Le compte

| Axe | FERME | PROBABLE | PARI | Total |
|---|---|---|---|---|
| Fonctionnalités | 18 | 11 | 1 | 30 |
| Facilité d'usage | 17 | 8 | 0 | 25 |
| Beauté | 14 | 1 | 0 | 15 |
| **Total** | **49** | **20** | **1** | **70** |

Décision : 63 « à garder » ; 6 « à demander » ; 1 « demande à la session fiche ».

---

## 6. Questions pour le fondateur

Sept questions. Notre choix est en premier. Sans réponse, nous faisons ce choix et le notons dans la liste des choix pris à
votre place.

**1. À quelle heure poser les appels d'après devis, aujourd'hui à 18 h ?** (EX-07)
342 échéances sont tombées à 18 h ; 39 étapes ont été faites après 18 h (PROD). Votre décision du 01/11 parle de 10 h à 14 h
et de 16 h à 18 h, mais le réglage de départ pose encore 18 h (code relu).
- a) **Recommandé** : dans les heures du 01/11, de préférence vers 11 h ou 16 h.
- b) Garder 18 h, et quelqu'un travaille jusqu'à 19 h.
- c) Le matin seulement.
- *Sans réponse* : a, pour les nouvelles étapes seulement.

**2. Qui suit les dossiers des comptes B, C et D ?** (EX-11)
Ils portent 44 des 49 retards ; les 5 autres n'ont pas de responsable. 58 demandes n'ont jamais été appelées, dont 31 chez B
(PROD).
- a) **Recommandé** : les confier une fois au compte A ou à une personne que vous nommez, puis suivre la section « Sans suite ».
- b) Chacun garde les siens et reçoit un message quand un retard dépasse 5 jours.
- c) Les classer après une relecture fiche par fiche.
- *Sans réponse* : rien n'est déplacé. L'écran montre ces retards en tête, avec « Confier à ».

**3. Que veut dire « joint », et quel « premier contact » compte ?** (EX-25)
Le programme utilise deux définitions de « joint » et deux calculs du premier contact (CODE).
- a) **Recommandé** : « joint » = on a parlé au client, visite acceptée comprise ; « premier contact » = premier message ou
  appel, compté en heures ouvrées.
- b) « Joint » sans les visites acceptées, comptées à part.
- c) Le premier contact compté en heures réelles, nuits et week-ends compris.
- *Sans réponse* : a.

**4. Un message envoyé et sans réponse peut-il se noter en un seul geste ?** (EX-32)
998 cas en 90 jours, 4 clics chacun (PROD, GESTES).
- a) **Recommandé** : un bouton « Envoyé, pas de réponse », avec « Annuler » pendant 24 h.
- b) Rien à noter : l'envoi suffit, et on note seulement les réponses.
- c) Garder la confirmation actuelle.
- *Sans réponse* : a. La suite du parcours ne change pas.

**5. Le cockpit d'équipe reste-t-il un écran à part ?** (EX-54)
Il y a deux vues d'équipe, 0 objectif et 0 absence réglés (PROD, CODE).
- a) **Recommandé** : une seule vue d'équipe, sur cet écran ; le suivi y conduit par un lien.
- b) La fondre dans le suivi et retirer l'écran.
- c) Garder les deux.
- *Sans réponse* : a.

**6. Que devient le script d'appel ?** (EX-50)
On ne sait pas s'il sert : son ouverture n'est pas comptée (Z7-1). Aucune source ne tranche.
- a) **Recommandé** : la raison de l'appel et trois questions sous la ligne en cours, le script entier à un clic, et on mesure
  quatre semaines.
- b) Garder le script à part, en mettant le numéro et les issues en haut.
- c) Le retirer et ne garder que les issues et les champs à remplir, comme Close.
- *Sans réponse* : a. Votre limite de cinq questions reste.

**7. Qui fait le passage du week-end que vous avez décidé ?** (EX-08)
Vous avez prévu un passage le samedi à 10 h et le dimanche à 17 h, un week-end sur deux. En 90 jours : 9 étapes le samedi,
0 le dimanche (PROD).
- a) **Recommandé** : vous nommez une personne, et l'écran lui montre ces demandes le samedi.
- b) Personne pour l'instant : tout passe en tête le lundi matin.
- *Sans réponse* : b. Le groupe du lundi est construit de toute façon.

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
- **Non recontrôlés** : R3, Z2, Z3, Z6, Z7 et Z8 en entier, plus une partie de R4, R6 et R7 (Z5). Une exigence qui ne repose que
  sur eux est PROBABLE ou PARI.
- **Le script d'appel** : aucun écran de produit vu ; aucune étude « script suivi contre non suivi » ; aucune voix en français
  ni en arabe (Z7).
- **À vérifier chez nous avant de construire** : combien de fiches sont vraiment sans suite (EX-05, EX-06), ce que la machine fait après un changement d'étape à la main (EX-22), et d'où
  viennent les 100 appels sans issue (EX-12).

---

## 8. Thèmes par round

**Comment j'ai compté.** Un thème est un sujet qui peut changer l'écran ou la règle. Deux constats sur le même sujet comptent
pour un. J'ai regroupé moi-même les constats du round 1. Pour les rounds 2 à 4, je suis parti des listes « thèmes nouveaux »
écrites par les lanes. Un autre lecteur trouverait un compte un peu différent : ce sont des ordres de grandeur.

| Round | Fonctionnalités | Facilité d'usage | Beauté | Total |
|---|---|---|---|---|
| 1 (R1 à R7) | 23 | 16 | 12 | 51 |
| 2 (Z1, Z2, Z3, Z5) | 11 nouveaux | 5 nouveaux | 3 nouveaux | 19 nouveaux |
| 3 (Z4, Z6) | 4 nouveaux | 5 nouveaux | 1 nouveau | 10 nouveaux |
| **Neuf du round 3, rapporté aux rounds 1 et 2** | 4 sur 34 : **12 %** | 5 sur 21 : **24 %** | 1 sur 15 : **7 %** | 10 sur 70 : **14 %** |
| 4 (Z7, Z8) | 11 nouveaux | 5 nouveaux | 1 nouveau | 17 nouveaux |
| **Neuf du round 4, rapporté aux rounds 1 à 3** | 11 sur 38 : **29 %** | 5 sur 26 : **19 %** | 1 sur 16 : **6 %** | 17 sur 80 : **21 %** |

**Ce que cela dit.** La règle d'arrêt (`recherche/ROUNDS.md`) demande deux rounds de suite à 5 % de neuf ou moins, sur les trois axes. **Elle n'est pas
remplie.** Le round 3 apporte encore 14 %, le round 4, 21 %. Ce round 4 porte sur deux sujets que les premiers avaient presque
oubliés : il est normal qu'il soit neuf. La beauté est la plus proche de l'arrêt, mais elle n'a jamais été jugée sur des captures.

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
- *Round 3 (10)* : F — coût d'une réponse imposée, plafond qui pousse à ne pas noter, recoupement du journal, message programmé
  qui s'annule ; U — essai vain le moins noté, échec porté par la ligne, « Annuler » qui n'efface que le dernier, liste dessinée
  d'un coup, file jamais visible ; B — ligne qui double au téléphone.
- *Round 4, Z8 (7)* : F — correction à la main respectée, règles contournées par la machine, mise en dormant automatique, étape
  sans retour, retard qui efface la suite, mesure qui remplace le but ; U — étape changée : le dire et l'annuler.
- *Round 4, Z7 (10)* : F — où s'affiche le script, sa forme, quand les réponses remplissent la fiche, usage non mesuré, le fondre ou
  l'abandonner ; U — mot à mot ou trame, voix sur les scripts, nombre de questions, dire la raison de l'appel ; B — séparer ce
  qu'on dit de ce qu'on doit savoir.
