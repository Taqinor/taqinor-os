# Tâches et agenda : synthèse de la recherche (01/01/2027)

**Lire les preuves.** `T3F-36` = tour 3, fichier `taches-T3-fonctions.md`, point 36. `S` et `B` = `taches-T<n>-facilite-beaute.md`,
`V` = `taches-T<n>-voix.md`. Le fichier `taches-recontrole.md` fait foi : ce qu'il a écarté ou n'a pas pu rouvrir ne fonde rien
ici, et les comptes de voix sont ceux d'**après** la reprise. Un même avis de
magasin peut avoir été lu à deux tours : les comptes valent **par tour** et ne s'additionnent pas. « Éditeur » = ce que le vendeur documente, pas une preuve que cela marche.
« Code lu » = lu dans le dépôt le 01/01/2027, **pas essayé à l'écran** (détail au § 2).

## 1. En bref

1. **Le module est déjà riche ; il est presque vide.** 10 tâches en tout en production, 14 modèles sur 21 vides (`usage-prod.md`).
   Première cause probable, avant toute question d'écran : il n'est donné par défaut qu'au **Directeur et à l'Administrateur**.
   C'est une déduction : personne d'autre n'a pu l'adopter ou le refuser.
2. **Ce qui fait tenir une liste, d'après les voix lues, est un geste plus qu'une fonction** : un petit rituel le soir ou le matin
   (10 auteurs au tour 1, 8 au tour 2, 10 au tour 5) et une liste **sous les yeux sans rien ouvrir** (8 au tour 1, 5 au tour 5, 6 au tour 6).
3. **Le vrai concurrent est le papier** : 16, 22, 14, 8, 13, 8 puis 3 auteurs selon le tour. Il perd sur trois points : le rappel
   daté, l'accès partout, le partage. C'est là que l'outil doit être irréprochable.
4. **Ce qui fait partir** : saisir ou régler coûte trop (8, 4, 7, 6 et 10 auteurs) ; la confiance tombe après une synchro ou un bogue (22 auteurs au
   tour 6) ; le tas grossit (7, 6, 4 et 3 auteurs) ; et l'outil tient tant qu'il est neuf, puis on lâche (5 auteurs au tour 7).
5. **Les trois écarts les plus graves chez nous** (code lu) : une tâche posée à une heure **ne sonne pas** ; une tâche née d'une fiche de
   l'ERP **ne se ferme pas** quand la fiche avance ; on ne peut **rien imprimer** de lisible.
6. **Direction proposée : ne pas ajouter d'écran.** Réparer la confiance et le rappel, amener la journée à la personne, alléger ce qui est visible.

## 2. Notre module aujourd'hui

Usage lu en production (`usage-prod.md`) : 7 tâches à faire, 3 faites, 44 plans de journée, 44 messages du coach, 1 réglage de rythme.
43 tâches d'audit sont encore ouvertes (ATCH, `inventaire-taches.md`) ; plusieurs touchent la confiance (hors ligne, dates, rappels).

| Sujet | Ce que fait le code |
|---|---|
| Qui le voit | droit `taches_voir`, par défaut Directeur et Administrateur (`roles/permissions_registre.py`) |
| Messages | 8 h 30, 15 h, 18 h ; 3 par jour au plus ; notification et cloche, pas d'e-mail (`moteur/sollicitations.py`) |
| Rappel à l'heure | **seulement si on écrit « rappelle-moi »** ; pas de « Fait » ni « Reporter » dans la notification ; pas de répétition. Le réglage « rappel avant un bloc » s'enregistre, mais rien ne le lit (`services/creation.py`, `balayage.py`) |
| Lien avec les fiches | bouton dans l'en-tête sur lead, client, devis ; **rien sur un chantier** ; depuis la tâche : un lien, sans appeler ni WhatsApp |
| Tâche née de l'ERP | **ne se ferme pas et ne se recale pas** quand l'objet change ; seul le libellé est revu la nuit (`services/erp.py`) |
| Non faites | ni report d'office ni section « En retard » : « Prévue hier », puis « À revoir » ; échéance passée en rouge gras |
| « En attente de… » | un texte libre ; pas de date de relance à soi |
| Récurrence | au calendrier ou après achèvement ; **pas d'empilement** des manquées |
| Créer depuis ailleurs | Siri et collage ; ni e-mail, ni partage du téléphone, ni WhatsApp |
| Hors ligne | voir, ajouter, cocher, reporter ; conflit dit en clair (« Garder la mienne / Prendre l'autre ») |
| Rendez-vous | l'agenda **montre** les visites et les agendas externes ; il ne crée aucun rendez-vous |
| Imprimer | aucun bouton ; Ctrl+P masquerait les titres, qui sont dans des boutons (déduit, non essayé) |
| Annuler | message de 8 s ; ensuite décocher ou « Supprimées » (30 jours) |
| Téléphone | rond de 22 px dans une cible de 44 px ; « Reporter » passe par un balayage, un appui long ou la fiche : rien ne le montre sur la ligne |
| Clavier | touche « ? » qui liste les raccourcis ; impossible de les couper |
| Texte | environ 10 à 12 tailles de texte ; aucun filet entre les lignes ; titre en graisse normale + une ligne grise ; « tu » |
| Agenda | grille fixe de 7 h à 21 h ; au téléphone un jour, ou la semaine en liste ; « toute la journée » à part |
| Heure affichée | le serveur est à Casablanca ; l'écran prend l'heure **du téléphone** (`features/taches/lib/textes.js`, ATCH12) |
| Arabe | aucun `dir="auto"` : un titre tapé en arabe n'est pas aligné à droite |

## 3. Axe FONCTIONS

**Ce que font les meilleurs.**
- **La journée vient à la personne** : récapitulatif du matin (HubSpot T2F-43, à activer ; Streak T2F-38 et Housecall Pro T1F-47, d'office).
- **Un rappel qui se remarque** : alarme (Todoist T1F-10, TickTick T1F-55), répété jusqu'à « fait » (Tasks.org T5F-12), « Fait » et « Reporter » dans la notification (Vikunja T5F-09).
- **Tout ce qui est à moi dans une seule liste**, y compris ce que les fiches et automatismes créent (Salesforce T2F-39, Frappe T2F-45, ServiceM8 T2F-02, folk T2F-33, Linear T3F-06).
- **La tâche automatique suit la vie de la fiche** : elle se ferme, se recale ou disparaît (Bitrix24 T7F-10 et 11, Frappe T7F-14, Close T7F-20, OnePageCRM T7F-35).
- **Agir depuis la fiche** : appeler, WhatsApp, itinéraire (T7F-33 à 37). WhatsApp et SMS ne laissent pas de trace d'office.
- **Attendre quelqu'un** : la relance s'annule si la réponse arrive (Help Scout T4F-40, Front T4F-41, conseil Tensoria T4F-42).
- **Une politique écrite pour les non faites** : report, archive ou remise à zéro (T2F-24, 26, 29, 30).

**Ce que nous faisons.** À garder, déjà au niveau ou au-dessus des pages lues : deux dates distinctes (Todoist et Things : T1F-04, 20),
deux logiques de récurrence sans empilement, « En attente de… », charge contre temps disponible, ajouts hors ligne et **conflit
expliqué** (aucune des pages rouvertes n'explique les conflits : T2F-44, 05, 09).

**Écart probable.** Le rappel daté, la fermeture automatique, l'impression, la fiche chantier, l'entrée depuis l'e-mail ou le partage.

**Proposition.** Ces manques passent avant toute fonction neuve. Les fonctions avancées existantes (tableau, chronologie, modèles,
rythme) restent repliées ; rien de la recherche ne justifie d'en ajouter.

## 4. Axe FACILITÉ

**Ce que font les meilleurs.**
- **Écrire une ligne**, l'outil montre ce qu'il a compris (Todoist T1S-24, T7S-07 ; Fantastical T1S-32). Les dates en français restent piégeuses : « jeudi prochain », « en huit » (T2S-31, 32), et Todoist a eu des bogues (T2S-27, 28).
- **Annuler plutôt que confirmer** (T1S-20, 21), mais un message qui s'efface ne doit pas être **le seul** moyen d'annuler (T6S-12, 13 ; T7S-25, 26, 30).
- **Réagir tout de suite** : 0,1 s paraît instantané, 1 s garde le fil (T3S-01 à 04).
- **Cibles d'environ 1 cm**, et un bouton visible pour chaque geste caché (T1S-10, 11, 18). 64 % (28 personnes) à 80 % (144 réponses) des utilisateurs d'iPhone connaissent les balayages : pas tous (T6S-01, 04).
- **Moins de messages, groupés** : trois fois par jour fait mieux qu'au fil de l'eau ; tout couper n'aide pas (T2S-11 ; 237 personnes, notifications du téléphone en général).
- **Aide au moment utile**, pas de visite guidée au lancement (T4S-08, 12 ; T2S-40).

**Ce que nous faisons.** À garder : phrase comprise avec puces retirables, brouillon gardé, trois messages par jour, alternatives au
glisser, « ? » pour les raccourcis.

**Écart probable.** Après 8 s, plus d'annulation simple ; « Reporter » introuvable sans connaître le geste ; raccourcis à une lettre impossibles à couper
(règle WCAG 2.1.4, T2S-35) ; l'écran à l'heure du téléphone alors que le Maroc est passé à **UTC+0 permanent le 20/09/2026** (T4F-01 à 03) : un
appareil non mis à jour décale d'une heure.

**Proposition.** Aucune étape de plus pour noter ; une seule voie visible par geste ; une heure toujours juste.

## 5. Axe BEAUTÉ

**Ce qui est prouvé, et c'est peu.** 24 images de vente examinées à l'œil (donc avantageuses), des guides de design, une étude sur des
**sites web** vus une demi-seconde : la complexité visuelle y compte plus que la couleur (T5B-13). Aucune mesure sur une liste de tâches.

**Ce que font les meilleurs** (images comptées, puis recontrôlées) :
- un **grand titre d'écran** qui domine : 6 produits (Things, Rappels, TickTick, To Do, Sunsama, Fantastical) ;
- un **titre de tâche foncé, non gras, et une seule petite ligne grise** : 4 (Things, Rappels, To Do, Sunsama) ;
- **peu ou pas de filets** : 6 à 8 ; listes découpées par jour ou moment : 5 ;
- un **signe différent** pour tâche et rendez-vous : 5 ; « + » rond en bas à droite au téléphone : 4 ;
- trois tailles de texte au plus (T1B-26), jamais la couleur seule (T4B-01, 03), un décor qui recule (T1B-13).

**Ce que nous faisons.** Le module suit déjà cette anatomie : titre normal + ligne grise, pas de filet, « + » rond.
**Écart probable** : 10 à 12 tailles de texte contre 3 conseillées par écran (le module entier n'est pas un écran : à compter écran par écran) ;
le rouge gras des échéances ; la densité, non jugée faute de captures.

**Proposition.** Mots d'ambiance : **calme, net, léger, rassurant**. Écrans de référence pour comparer côte à côte : Things « Today » (T7S-02),
Rappels « Aujourd'hui » (T7S-11), Sunsama « revue du jour » (T7B-21), Fantastical « liste du jour » (T7B-20).

## 6. Pourquoi une petite équipe garde, ou non, ses tâches dans l'outil chaque jour

C'est la question centrale du brief. Les constats sont comptés ; les liens entre eux sont notre lecture, **non mesurée**.

| Ce qui fait tenir | Preuve | Chez nous |
|---|---|---|
| Un rituel court, toujours le même | T1V-22, 30, 31, 35 à 41 ; T2V-02, 05, 06, 10, 20, 24, 34, 72 ; T5V-02, 10 à 13 | existe (matin, soir) |
| La liste visible sans ouvrir | T1V-39, 42 à 46, 49, 50 ; T5V-04, 06, 07, 14, 79 ; T6V-20, 30, 34, 60, 75 | tuile Scriptable, carte du tableau de bord ; à amener partout |
| Quelqu'un regarde | 4 voix nettes : T3V-04, 15, 16, 18 | non (espace privé, D-TCH-1) |
| Voir ce qui est fait | T7V-02, 03, 05, 12 ; T2V-56, 62 | « Faites » repliée, « Faites cette semaine » |

| Ce qui fait partir | Preuve | Chez nous |
|---|---|---|
| Noter ou régler coûte trop | T1V-20 à 22, 24 à 26, 30, 70 ; T2V-01, 07, 12, 35 ; T6V-13, 14, 43 et 7 autres | saisie courte ; beaucoup de réglages |
| On ne peut plus s'y fier | T6V, 22 auteurs ; T2V-49, 50, 51, 61, 79 | 43 tâches ATCH ouvertes |
| L'outil change une tâche sans le dire | 3 nettes (T2V-37, 60, 62), 3 proches | report jamais d'office : bien |
| Le tas grossit | T1V-20, 28 à 33 ; T3V-20, 22, 46, 47, 49, 50 | « À revoir » après 7 jours : bien |
| Le téléphone fait moins que le bureau | T6V-47, 48, 58, 63, 88, 91, 109 | à vérifier à l'écran |
| La nouveauté passe | T7V-50, 55, 57, 61, 66 | inconnu |
| Ouvrir le téléphone distrait ; noter devant un client paraît impoli | T5V-15, 24, 50, 58 ; T5V-17, 18, 21 | papier imprimé : non |

**Trois idées reçues que la recherche n'a PAS confirmées** :
- « les tâches vivent dans WhatsApp » : aucune voix vécue ne le dit ; 4 le disent du **courriel** (T1V-42, 54, 55, 74) ;
- « l'outil d'entreprise est vécu comme une saisie pour le chef » : **une seule** voix vécue (T1V-01) ;
- « le rouge fait fuir » : aucune voix du tour 7 ne vise la couleur ; elles visent le **tas** (T7V-12, 23, 24), et 4 veulent voir leurs retards (T7V-07, 17, 21, 22).

**Chiffres à garder en tête.** Étude de 2016, 164 personnes autour d'une université, 75 % de femmes : 54 % n'ont **aucun outil dédié**, et les cinq
combinaisons les plus fréquentes contiennent du papier. Étude Structured (957 utilisateurs, 24 265 tâches, cosignée par des employés, non encore
relue par des pairs) : 49,5 % faites ; tâches « toute la journée » abandonnées à 61,8 % contre 31,5 % avec une heure (corrélation ; 416 tâches seulement).

## 7. Exigences

**R** = retenue · **D** = différenciante (rare ou absente chez les produits lus) · **X** = rejetée. « (fait) » = le code le fait déjà, à ne pas perdre.

### Fonctions

| id | axe | preuve | référence nommée | exigence observable | « fait quand » | décision |
|---|---|---|---|---|---|---|
| TA-F01 | F | T1F-10, 55 ; T5F-09, 12 ; T7V-26 à 31 (6 voix) ; T2V-23, 27, 68, 75 | Todoist, TickTick, Vikunja | une tâche posée à une heure prévient à cette heure, sans rien demander de plus ; on peut l'éteindre, tâche par tâche ou pour tout | « Appeler X demain 10h » sans « rappelle-moi » envoie une notification à 10 h | **R**, en premier (question 2) |
| TA-F02 | F | T5F-09, 12 ; T1F-55 ; T6V-31 | Vikunja, Tasks.org | la notification nomme la tâche (si la personne l'a permis) et offre « Fait » et « Reporter » ; là où le téléphone ne montre pas de bouton, la toucher ouvre ces deux choix | les deux gestes se font en 2 touchers depuis l'écran verrouillé | **R** |
| TA-F03 | F | T1F-55, T5F-12 ; T7V-26 à 31 contre 34 à 36 | TickTick | insister (répéter jusqu'à « fait ») se choisit pour **une** tâche ; jamais le réglage de départ | une tâche « insistante » relance toutes les 10 min, 3 fois au plus | **R**, avancé |
| TA-F04 | F | T2F-43, T2F-38, T1F-47 | HubSpot, Streak | le message du matin dit le nombre de tâches, la première heure et ouvre Aujourd'hui | un toucher mène à la bonne journée | **R** (fait, à vérifier à l'écran) |
| TA-F05 | F | T2F-39, 45, 02, 33, 38 ; T3F-06 | Salesforce, Linear | tout ce qui est à moi aujourd'hui tient dans une liste, et **chaque chose une seule fois** | un lead avec relance due n'apparaît qu'une fois | **R** (doublon connu, avant ouverture) |
| TA-F06 | F | T7F-10, 11, 14, 20, 35 | Bitrix24, Close | une tâche **née de l'ERP** se ferme ou se recale quand sa fiche avance, et le dit ; une tâche écrite à la main n'est jamais touchée | devis refusé : la tâche « Préparer le chantier » passe en « Close par l'ERP », avec Annuler | **R** |
| TA-F07 | F | T1F-29, 40, 49, 46 | Odoo, HubSpot, Pipedrive, Housecall Pro | les tâches liées se voient et se créent depuis la fiche, **chantier compris** | le bouton ✓+ marche sur un chantier | **R** (fait pour lead, client, devis) |
| TA-F08 | F | T7F-33, 34, 36, 37 | OnePageCRM, ServiceTitan | la fiche d'une tâche liée offre Appeler, WhatsApp et Itinéraire, selon ce que la fiche contient et les droits | 1 toucher depuis la tâche ; après l'appel, une note est proposée | **D** (les produits lus le font depuis le contact ou le chantier) |
| TA-F09 | F | T3F-36 à 38 (plus de 8 utilisateurs) ; T2V-12, 18, 32, 33 ; T5V-17, 18, 21 | Basecamp (T3F-16) | imprimer **ma journée sur une page** : heures, cases, téléphone et adresse des rendez-vous | une page A4 lisible en noir et blanc, sans menu, titres visibles | **D** (question 4) |
| TA-F10 | F | T4F-35, 36, 40, 41, 42 | Nirvana, Help Scout, Front | « En attente de… » demande qui et **quand me le rappeler** ; si la fiche liée reçoit la réponse, le rappel s'annule | une attente sans date est impossible ; on peut lister par personne | **R** |
| TA-F11 | F | T2F-24, 26, 29, 30 ; T2V-37, 47 ; T7V-12, 23, 24 | Sunsama, Reclaim | une tâche non faite ne disparaît jamais et n'est jamais déplacée sans le dire | le lendemain elle est sous « Prévue hier » avec Aujourd'hui / Plus tard / Abandonner | **R** (fait) |
| TA-F12 | F | T7V-12, 23, 24 ; T1V-28 à 33 | Things, Akiflow (rituel) | vider le tas en une fois : « À revoir » se trie en lot, avec « tout mettre à plus tard », annulable | 30 vieilles tâches rangées en moins d'une minute | **R** |
| TA-F13 | F | T1F-06, 07, 24 ; T6F-25 ; T6V-21, 34, 36, 68, 79 | Things, Marvin | la tâche qui revient se recrée seule et montre **la prochaine date** quand on la coche | « Faite. Prochaine : lundi 11 » | **R** (moteur fait, message à ajouter) |
| TA-F14 | F | T3F-17, 22, 25, 32 ; T1V-42, 54, 55, 74 | Linear, Trello, Microsoft | créer une tâche par le **partage** du téléphone ou en transférant un e-mail ; elle arrive dans « À trier » avec son lien | un e-mail transféré est dans « À trier » en moins d'une minute | **R**, avancé ; faisabilité sur iPhone à vérifier |
| TA-F15 | F | T7V-02, 03, 05, 12 ; T2V-56, 62 | Microsoft To Do | le fait du jour reste à un toucher ; les jours passés se relisent | « Faites » montre le compte ; on remonte 4 semaines | **R** (fait en partie) |
| TA-F16 | F | T2F-44, 05, 09 ; T6V, 22 auteurs ; T5S-20 | Odoo | hors ligne, l'écran dit ce qui n'est pas encore envoyé ; un refus garde le texte et dit pourquoi | couper le réseau, ajouter 3 tâches, revenir : rien perdu, rien en double | **D** (conflits déjà expliqués ; ATCH1 à 11 à finir) |
| TA-F17 | F | T4F-01, 02, 03, 04 ; T3S-21 | IANA 2026c, Google Agenda | l'heure affichée est celle de Casablanca, quel que soit le téléphone ; le calendrier abonné aussi | un téléphone réglé sur UTC+1 montre 10:00 pour 10:00 | **R**, en premier (ATCH12) |
| TA-F18 | F | T5F-20, 29, 32, 43 | Google, Nextcloud, Bitrix24, Holded | les jours fériés marocains se voient dans l'agenda et le plan n'y met rien | un jour férié est nommé dans Jour, Semaine et Mois | **R** (fait si la table est remplie : à vérifier en production) |
| TA-F19 | F | T2V-18, 28, 38 (3 voix) | — | une suite sans date a sa place (« quand on aura le temps ») sans fausse date | « Plus tard » ne compte jamais comme retard | **R** (fait) |
| TA-F20 | F | T6F-01, 07, 08 | Morgen, Structured, Planner | l'IA **propose** un plan en aperçu, la personne valide | rien n'est déplacé avant « Garder » | **R** (fait pour le plan ; certaines écritures directes restent annulables) |

### Facilité

| id | axe | preuve | référence nommée | exigence observable | « fait quand » | décision |
|---|---|---|---|---|---|---|
| TA-S01 | S | T1S-24, 32 ; T7S-07 ; T1V, T2V, T6V « coûte trop » | Todoist, Fantastical | noter = une ligne, une validation ; rien d'obligatoire à part le texte | 2 gestes et la frappe depuis Aujourd'hui | **R** (fait) |
| TA-S02 | S | T2S-27, 28, 31, 32 | Todoist (contre-exemple) | une date française ambiguë se montre en entier avant d'ajouter | « jeudi prochain » affiche « jeu. 14 janv. » et se change en un toucher | **D** (puces faites ; ATCH30 à 36, 41 à finir) |
| TA-S03 | S | T1S-20, 21 ; T6S-12, 13 ; T7S-25, 26, 30 | GitHub, GitLab, Carbon | annuler reste possible **après** la disparition du message, à un endroit visible | le dernier geste s'annule depuis le menu ⋯ pendant 7 jours | **R** (le serveur le garde déjà 7 jours) |
| TA-S04 | S | T6S-09, 10, 11 | Apple, GitLab | fermer ne perd jamais un texte commencé | rouvrir la saisie retrouve la phrase | **R** (fait) |
| TA-S05 | S | T1S-10, 11, 18 ; T6S-01, 04 | NN/g, WCAG 2.5.7 et 2.5.8 | « Reporter » a un bouton visible au téléphone, sans connaître un geste | quelqu'un qui découvre l'écran reporte une tâche en moins de 10 s | **R** |
| TA-S06 | S | T3S-01 à 04 | NN/g, web.dev | cocher répond en moins de 0,1 s à l'écran ; ni roue ni squelette sous 1 s | mesuré au téléphone, réseau lent compris | **R** (à mesurer) |
| TA-S07 | S | T2S-35, 38 ; T1S-28 | WCAG 2.1.4, Todoist | les raccourcis à une lettre se coupent | un réglage « Raccourcis clavier » ; tout marche sur un clavier AZERTY | **R**, petit |
| TA-S08 | S | T1V-39, 42 à 46, 49, 50 ; T5V-06, 07 ; T6V-20, 34, 75 | Things (montre) | la journée se voit là où l'on est déjà : tableau de bord, tuile, pastille exacte | les trois montrent le même nombre qu'Aujourd'hui | **R** (fait, à vérifier) |
| TA-S09 | S | T2S-11, 15 | Fitz et al., Apple | trois messages groupés par jour au plus ; seul un rappel à l'heure sort du lot | compter 10 jours de messages | **R** (fait) |
| TA-S10 | S | T4S-22, 23, 24 | Carbon | la pastille compte une seule chose, dite dans les réglages, et peut se réduire à un point | « La pastille compte : ce qui reste aujourd'hui » | **R**, petit |
| TA-S11 | S | T4S-08, 12 ; T2S-40 ; T2B-10 | NN/g, Cloudscape, Carbon | première ouverture : un écran vide utile, avec coller une liste ou noter ; pas de visite guidée | la première tâche existe en moins de 30 s | **R** (fait, à vérifier) |
| TA-S12 | S | T4S-14, 17 | guide Microsoft français, OQLF | un seul tutoiement ou vouvoiement dans l'ERP, une seule forme de verbe | aucun écran ne mélange | **R** (question 3) |
| TA-S13 | S | T4S-18 à 20 ; T3S-19, 22, 23 | Primer, OQLF, CLDR | « demain » quand c'est proche, la date quand le jour compte ; semaine au lundi, 24 h | une seule écriture des heures par endroit | **R** (fait en partie) |
| TA-S14 | S | T3S-17 ; T3B-08 | W3C, Apple | un titre tapé en arabe se lit de droite à gauche, sans réglage ; l'écran reste en français | un titre arabe avec un numéro s'affiche correctement | **D**, petit |
| TA-S15 | S | T5S-05 à 07, T5S-04 | Microsoft, eBay | choisir plusieurs tâches et agir d'un coup, aussi dans À trier et Projets | 10 tâches déplacées en 4 touchers | **R** |
| TA-S16 | S | T6S-05, 07, 08 | Bergman et coll. | les tâches restent au même endroit ; la recherche vient en secours | les onglets ne changent pas d'ordre ni de nom | **R** (fait ; études sur fichiers et courriels) |
| TA-S17 | S | T6V-47, 48, 58, 63, 88, 91, 109 | — | tout ce qui se fait au bureau se fait au téléphone, sauf exception écrite | liste des gestes, cochée sur les deux | **R** |
| TA-S18 | S | T2S-22 ; T5B-03 | Todoist, BusyCal | l'agenda au téléphone : « toute la journée » à part ; une tâche avant 7 h ou après 21 h se voit à sa vraie heure | une visite à 6 h 30 n'est pas tassée à 7 h | **R** |
| TA-S19 | S | T7V-62, 63, 64, 24 (4 voix) | — | au démarrage, ne reprendre que le vivant : l'aperçu du collage propose de laisser les vieilles lignes | 30 lignes collées, 10 gardées sans effort | **R** |

### Beauté

| id | axe | preuve | référence nommée | exigence observable | « fait quand » | décision |
|---|---|---|---|---|---|---|
| TA-B01 | B | T7S-02, T7B-03, T7S-11, T7B-15, 21 | Things, Rappels, To Do, Sunsama | une ligne = un titre foncé, graisse normale, puis **une** petite ligne grise au plus | aucune ligne de trois niveaux au téléphone | **R** (fait) |
| TA-B02 | B | T7S-02, T7S-11, T7B-14, 15, 20, 21 | Things, Rappels, TickTick, To Do, Fantastical, Sunsama | un grand titre d'écran domine ; rien d'autre n'est aussi gros | test du coup d'œil : on dit où l'on est | **R** |
| TA-B03 | B | T1B-26 | NN/g | trois tailles de texte au plus par écran | compté écran par écran | **R** |
| TA-B04 | B | T7B-01, 03, 14, 16, 21 ; T7S-02, 11, 17 | Things, Rappels, Google Agenda | pas de filet entre les lignes ; du blanc et des en-têtes par moment | 0 filet dans Aujourd'hui | **R** (fait) |
| TA-B05 | B | T4B-01, 03 ; T7V-12, 23, 24 contre 07, 17, 21, 22 | Carbon, Atlassian | le retard est **dit en mots** et visible, sans mur rouge | 10 retards : une section, un compte, pas 10 lignes rouges | **R** (jugement : pas de preuve contre le rouge) |
| TA-B06 | B | T7S-02, T7B-20, 16, 08, 24 | Things, Fantastical | tâche et rendez-vous se distinguent par leur forme, pas par la seule couleur | lisible en noir et blanc | **R** (à vérifier) |
| TA-B07 | B | T7B-15, 21 ; T7S-04 | To Do, Sunsama | une tâche cochée s'atténue et reste un instant avant de rejoindre « Faites » | on voit ce qu'on vient de faire | **R** |
| TA-B08 | B | T3B-01 ; T1B-27 | Apple, NN/g | cocher donne un retour bref (environ 0,1 s), sans fête, coupé si « réduire les animations » | mesuré et vérifié avec le réglage iOS | **R** |
| TA-B09 | B | T1B-04 | Things, Sunsama | tâches et rendez-vous du jour se lisent ensemble | un seul écran répond à « qu'est-ce que j'ai aujourd'hui ? » | **R** (fait) |
| TA-B10 | B | T5S-01 à 03, T5B-01 | Asana (contre-exemple), Salesforce | au moins 7 tâches visibles sans défiler sur un téléphone courant | compté sur capture à 390 × 844 ; le seuil de 7 est notre choix | **R** |

### Rejetées, et pourquoi

| id | idée | pourquoi non |
|---|---|---|
| TA-X01 | Série de jours (« 12 jours d'affilée ») | résultats dans les deux sens (T2S-47 à 49) ; notre objectif quotidien suffit |
| TA-X02 | Replanifier tout seul sans demander | les 3 produits recontrôlés montrent un aperçu ; 3 personnes n'ont pas supporté que l'outil change l'état d'une tâche (T2V-37, 60, 62) |
| TA-X03 | Tenu / absent / reporté, lien de réservation, séries de rendez-vous dans Tâches | la visite est la seule source du rendez-vous (D-VIS-2) ; à porter au module Visites, pas ici |
| TA-X04 | Carte et itinéraire du jour | 5 produits ont une carte, 2 un itinéraire (Odoo, Zuper) ; relève des Visites ; « Itinéraire » par rendez-vous suffit (TA-F08) |
| TA-X05 | Déléguer, projet partagé, validation par un chef | existe ailleurs (T1F, T5F-26), mais D-TCH-1 ; voir § 8 |
| TA-X06 | Chronomètre, dépendances, champs libres, plus de vues | présents chez 4 à 5 éditeurs (T5F), sans appui net dans nos voix de petites équipes ; alourdit la saisie |
| TA-X07 | Photo ou signature pour fermer une tâche | utile au chantier (T5F-37 à 39), pas à une liste personnelle |
| TA-X08 | Créer une tâche en écrivant à un robot WhatsApp | un éditeur le fait (T3F-34), aucune voix vécue ne le demande ; le partage du téléphone couvre le besoin |
| TA-X09 | Afficher tout l'écran en arabe | l'équipe travaille en français ; seul le titre arabe compte (TA-S14) |
| TA-X10 | Compter sur « 59 à 66 jours pour une habitude » | page non rouvrable (T4S-01) : ne fonde rien |
| TA-X11 | Compact / aéré au choix | un bon réglage unique d'abord (TA-B10) ; à revoir si l'équipe se plaint |

## 8. Là où la recherche va contre, ou avec, vos décisions

Aucune n'est rouverte.

| Décision | Ce que dit la recherche |
|---|---|
| **D-TCH-1** espace privé | **Partagée.** Pour : 6 éditeurs gardent une part à soi, et 3 personnes débattent d'un regard du chef sur les tâches privées (T4V-41 à 43). Contre : 4 voix nettes disent qu'une liste tient **parce que quelqu'un regarde** (T3V-04, 15, 16, 18). Aucun salarié ne dit, à la première personne, mal vivre ce regard : nous n'avons rien trouvé, ce n'est pas la preuve que cela n'existe pas. Le suivi commercial est déjà contrôlé ailleurs (cockpit). |
| **D-TCH-2** iPhone complet | **Va dans le même sens** : être vu sans ouvrir fait revenir. L'effet chiffré d'un widget vient d'un journal de sommeil (92 % contre 73 %, 22 personnes, Android, 2015), pas de tâches. |
| **D-TCH-3** matin, soir, une relance | **Va dans le même sens** (trois messages groupés). **Un trou** : un rappel à l'heure choisie par la personne n'est pas une sollicitation ; 6 voix le veulent plus fort (question 2). |
| **D-TCH-4** coller ses listes, pas d'import Odoo | **Va dans le même sens** : 4 voix n'emportent pas la vieille liste. |
| **D-TCH-5** toutes les fonctions utiles, repliées | **Tension.** Ce qui revient le plus dans les voix est le coût de saisie et de réglage et la confiance perdue, bien plus que le manque d'une fonction. Replier aide ; ajouter encore, non. |

## 9. Décisions à demander au fondateur (une fois, avec les maquettes)

1. **À qui ouvrir Tâches, et quand ?** *Recommandé* : réparer d'abord TA-F01, F05, F06, F16 et F17, puis l'ouvrir à **un** commercial pendant deux semaines, et mesurer
   s'il y revient chaque matin. Sans ouverture, rien de ce document ne changera l'usage.
2. **Une tâche à 10 h doit-elle sonner à 10 h d'office ?** *Recommandé* : oui, en plus des trois messages de la journée, avec un réglage pour couper.
3. **« tu » ou « vous » ?** Tâches dit « tu » ; 571 fichiers d'écran du reste de l'ERP contiennent « vous ». *Recommandé* : « vous » partout avant d'ouvrir à l'équipe (le seul guide
   français lu met « vous » par défaut ; une source, pas une preuve d'efficacité).
4. **Imprimer sa journée sur une page ?** *Recommandé* : oui. C'est le seul pont vers le papier, que les gens gardent de toute façon.
5. **Les rendez-vous restent-ils créés dans Visites seulement, l'Agenda ne faisant que les montrer ?** *Recommandé* : oui.
6. **Espace privé : on garde ?** *Recommandé* : oui, sans regard du chef ; si, après l'essai, la liste n'est pas tenue, reposer la question avec des chiffres.

## 10. Journal des tours

Pages lues / recherches web par lane (40 au plus) / points / thèmes neufs **non anecdotiques**. Les pages peuvent se répéter d'un tour à l'autre.

| Tour | Ce qui a été cherché | fonctions | facilité-beauté | voix |
|---|---|---|---|---|
| T1 | large : grands outils, études, forums FR/EN/AR | 41 / 10 / 66 / 9 thèmes | 53 / 11 / 71 / 9 thèmes | 36 / 24 / 75 / 17 thèmes, 15 après reprise |
| T2 | métiers de terrain, études chiffrées, artisans | 44 / 33 / 49 / **4** | 55 / 32 / 64 / **10** | ~55 / 33 / 76 voix / **8** |
| T3 | « mon travail », vitesse, accessibilité, droite à gauche, responsables | 36 / 22 / 43 / **4** | 48 / 19 / 52 / **9** | ~35 / 34 / 57 voix / **3** (6 annoncés) |
| T4 | agenda, habitude, mots de l'écran, bâtiment, relances | ~44 / 19 / 52 / **7** | 40 / 31 / 45 / **5** | ~31 / 39 / 68 / **3** |
| T5 | balayage 1 : logiciels libres, récits de refonte, forums allemands | 37 / 19 / 46 / **10** (5 au sens strict) | 31 / 26 / 41 / **3** | 29 / 37 / 78 voix / **2** |
| T6 | balayage 2 : avis FR, ES, AR ; applis personnelles ; études de retrouvage | 37 / 33 / 40 / **5** (3) | 31 / 24 / 43 / **2** | 39 / 25 / 109 / **2** (1 utile) |
| T7 | zoom sur les trous : images, contradictions, suites de gestion | 33 / 24 / 42 / **2** (0) | 25 + 24 images / 6 / 32 / **1** | 55 / 28 / 80 / **3** |

**Arrêt au plafond de 7 tours, pas à saturation.** La règle (deux tours de suite à 5 % de thèmes neufs au plus sur les trois axes) n'est
pas atteinte. Le neuf des tours 6 et 7 a surtout apporté des précisions ; il n'a changé aucune direction.

**Recontrôle** (`taches-recontrole.md`) : 66 affirmations rouvertes → 33 confirmées, 31 nuancées, 1 non trouvée, 1 invérifiable. Échantillon de 241 points →
209 confirmés, 30 nuancés, 1 non trouvé, 1 invérifiable. Lanes « voix » renvoyées et recomptées.

**Écarts au brief** : quelques pages ouvertes en lot et quelques secondes adresses sur des sites qui avaient refusé, déclarées par les lanes et non
contournées. Après leur reprise, les fichiers « voix » n'ont pas eu un second échantillon neuf.

## 11. Sources refusées (principales)

Reddit, Hsoub I/O, forum HubSpot, Jobber, Tradify, Workiz, Buildertrend, Praxedo, monday.com, aide ClickUp et MeisterTask, Baymard, Trustpilot, aide Apple,
Ask a Manager, Ask MetaFilter, BiggerPockets, AccountingWEB, Mike Holt, Technibble, Whirlpool, Neowin, Medium, Mediavida, woodworker.de, TelQuel, Hespress, SNRT, core.ac.uk,
37signals (après la première lecture). Aucune n'a été contournée ; la liste complète est dans chaque fichier de lane.

## 12. Non couvert

Chaque trou est suivi de ce qui le fermerait.

| Ce qui manque | Ce qui le fermerait |
|---|---|
| Aucune voix d'un installateur solaire, d'un utilisateur marocain ou maghrébin, d'un technicien ou commercial francophone d'aujourd'hui ; l'arabe ne vient presque que d'avis de magasins | deux conversations de 15 minutes avec l'équipe (un commercial, un technicien) : où notent-ils aujourd'hui, et pourquoi |
| Notre écran n'a pas été regardé, rôle par rôle ; nos « écarts » viennent du code | étape 0 du lot, sur l'ERP d'essai |
| Pourquoi 10 tâches pour 44 plans de journée | lecture seule en production : qui, quels jours (étape 0) |
| Vrai iPhone : notification avec boutons, partage vers l'ERP, tuile, calendrier abonné à la nouvelle heure | un essai sur le téléphone de Reda |
| Beauté : images de vente seulement ; Superlist et Amie non examinés ; aucune paire jugée | juges par paires sur captures, après la maquette |
| Aucune étude contrôlée sur : le rouge du retard, la densité, annuler contre confirmer, la saisie de dates en français, le bilan du soir au travail | mesurer chez nous après ouverture |
| Salarié qui vit mal, ou bien, le regard de son chef sur sa liste : zéro voix | la même conversation avec l'équipe |
| Éviter le doublon entre tâche automatique et relance existante : aucun produit ne le documente | règle à écrire nous-mêmes (TA-F05) |
| Zoho, Sage, EBP, Axonaut, Karlia, Kizeo : peu ou pas lus | un essai gratuit à la main, si l'un d'eux compte |
| Usage avec des gants ou en plein soleil ; conflits hors ligne chez les éditeurs | essai sur chantier ; les éditeurs n'en disent rien |
