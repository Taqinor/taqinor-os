# Rapport : `l5-pp/taches-lot1` (Tâches, suite du tri)

Jusqu'à `91c26828e2`, tout est dans la PR 1832 (détail dans cette version du rapport). Ci-dessous : la suite. Une migration, celle de TT-74 (D-PP-29). Aucune PR, plan non coché.

| Tâche | SHA | Ce que le test (vu rouge d'abord) prouve |
|---|---|---|
| D-PP-31, TT-74 | `9b0c717efe` `1dfa1e5eb2` | suggestions de la société où l'on travaille ; « Close par l'ERP » (migration `0002`) |
| TT-14 à 17 ; TT-18, 19, 20, 40 | `f144768152` `d734686889` `875bec16a9` `f36569d880` `f5d2651136` `a5547a737f` `ac4f7d48ba` `fe7a8ab8c6` `93c108eaae` `5baadf5301` | date écrite gagne ; « le 1er de chaque mois » ; jours ouvrés ; export WhatsApp nettoyé ; « du soir », « ce soir », minuit, départ de la série |
| TT-32, 34, 35 ; TT-36 à 39, 41 | `95e89a6055` `bc85b7751c` `c39584035c` `7ac5902872` `e20014ff01` `04008f9a08` `c97b8e5aa4` `cc3313e457` | Projets suit minuit ; un seul jeton à la fois ; rappel passé annulé et dit ; accents ; 10 projets au plus ; doublons ; tirets sous une étape ; recul au jour travaillé |
| TT-46, 47, 53, 55, 60 | `4310f72b6b` `d97a2396fe` `461d9f6671` `7492d05509` `36962fcc10` | titre lisible au téléphone ; lien en haut ; où est la tâche ; filtre « En retard » ; heure de rappel |
| TT-48 à 51 | `8f55b103b3` `973e6cc137` `60d74d054d` `d2dc96af8d` | Mes activités : plus de faux « à jour », cartes, « Fait » annulable, « Sans date » |
| TT-52 (en partie) ; R2-110 | `36cc600f62` `fd2e3fe56f` | dates en JJ/MM/AAAA ; la fiche du lead est à la session CRM ; mesure au prochain jour travaillé ; 93 essais navigateur verts un samedi |
| TT-56, 61, 62, 106 | `87a7b6aef4` `f616f74f63` `fe98380785` `e64d5fd5cf` | Agenda : toucher ouvre, grille qui défile, glisser, heures hors 7 h-21 h |
| TT-63, 64, 66 | `d6d4c2d2e6` `a5903f6d64` `65234020d6` | Calendrier Jour et Semaine ; activité ouverte ; collègue prévenu |
| TT-75 ; TT-76 | `e109810d8f` `8d52dab0fd` `36e5629955` | chantier ↔ tâches, dans les deux sens (touche 3 lignes de la fiche chantier et le cadre plein écran) ; Appeler, WhatsApp, Itinéraire, « Noter l'appel » |
| TT-95, 98, 102, 112 | `b03352bfb4` `3ab7e46f4d` `2706060cc1` `a8411f23f1` | raccourcis coupables ; pastille expliquée ; arabe ; retard dit en mots |
| TT-43, 64, 85, 87 | `495d9204aa` `81ff8b85fc` | deux étoiles de suite ; « Confiée à » ; heure de Casablanca ; « Plus tard » jamais en retard |
| TT-105, 108, 113, étoile | `732f432e65` | étape au téléphone ; une ligne grise ; rendez-vous sans couleur ; **l'étoile de la fiche échouait (400), sur main aussi** |
| « Vu, pas touché » | `780799cb26` `009ad6bd39` `1bc0679f0c` `7497d53090` `fa91d220f9` `45f7649afd` `2d57962fc8` | clés par projet ; nuit dans la société B ; rappel passé ; Ma file ; Réessayer ; erreur dite une fois ; mot de passe |
| Semaines : saisie | `c54ed1ea43` `46ab9b4722` `d0f017998c` `124de39b23` `f3eeb3f323` | « 30 min avant » pose un rappel ; « échéance lundi 11 » ; « lundi 18 » lu le 11 ; liste collée jetable ; dates des étapes |
| Semaines : jour | `174053ad5f` `281d867f4e` `1746059d7d` `5c62df8652` `d16e2e6353` `688414bcd0` `0451df4661` | reporter garde l'heure ; tâche faite sans « Reporter » ; retard avec client et date ; échéance dépassée dite ; date gardée un jour chômé |
| Semaines : bilan, semaine | `cb73714078` `40c07d8a28` `2f260cb10b` `cfae9a02e7` `1882b222f3` | « 3 faites · objectif 5 » ; « Tout reporter » dit ce qu'il fera ; « À placer » compte les jours passés |
| Semaines : reste | `bda6b91317` `71a55f3178` `90415f1655` `555cddb3ba` `e162c9b464` `7b50bfd727` `4be819222c` | projet replanifié sans rien perdre ; technicien lie son chantier ; abandonnée ; rappel sur la fiche ; réseau revenu ; accents ; activité écrite une fois |

**Semaines simulées** (commercial et technicien, puis Directeur, téléphone, base d'essai, du 4 au 11/01) : 53 constats numérotés avec capture (C1-C27, T1-T6, F1-F20). Ceux de mes fichiers sont corrigés ci-dessus.
**Contrôles** (tête fusionnée avec main, `2a14f02935`) : `apps.taches` 2 035 OK (pdf et slow exclus) ; vitest Tâches, Mes activités, Calendrier, routeur, api 1 569 OK ; 93 essais navigateur Tâches verts, celui des trois étoiles 20 fois de suite (TT-43) ; gardes, 23 contrats d'import et migrations OK. `notifications` + `records` : 857, un rouge dû à mes réglages d'essai sans migrations (`makemigrations --check` avec les vrais réglages : rien).
**Vu à l'écran** (390, 320 et 1440 px) : rappel, report, recherche, abandon, Aujourd'hui, Agenda, Mes activités, bilan, sans débordement. Rejoués ensuite à 390 px : liste collée abandonnée puis phrase seule (1 tâche), échéance gardée par « Planifier le projet », tâche du technicien liée à son chantier. Non joué : CI, pdf, slow, vrai iPhone, Safari.
**Pas construit** : TT-45, 65, reste de 52 (CRM) ; TT-68, 69, 77 (classe H) ; TT-70, 119 ; TT-110 (4 tailles de texte, visé 3) ; ATCH62 (attend ATCH60) ; TT-71, 78, 80, 82, 83, 103, 107, 118 (lot 7). TT-84, 90 peuvent se fermer.

**Questions au fondateur** (conseil : a partout)
1. TT-68, ouvrir Tâches au commercial et au technicien : (a) oui, une fois C21 corrigé par la session CRM ; (b) tout de suite ; (c) non.
2. Une échéance dépassée en tête de « Proposé » quelle que soit la priorité (la règle écrite, regles.md §3.2, ne le fait que pour la priorité haute) : (a) oui ; (b) non.
3. Devis accepté annulé, ou chantier réceptionné, ferme aussi « Préparer le chantier » : (a) oui ; (b) non.
4. Calendrier de l'ERP : y montrer tes tâches datées et les jours fériés : (a) oui ; (b) non. Recherche : une tâche close par l'ERP est rangée sous « Abandonnées » : (a) la ranger à part ; (b) laisser.
5. TT-77, imprimer la journée : (a) oui ; (b) non. TT-69, alerte sans « rappelle-moi » : (a) non ; (b) oui. TT-70, boutons dans la notification : (a) ne pas faire ; (b) Android seul. TT-110 : (a) garder 4 tailles ; (b) 3.
6. TT-119, type propre au message de la revue : (a) session Notifications, avec migration ; (b) laisser. TT-95, couper aussi `?`, `/`, `*` : (a) oui ; (b) non.

**À la session CRM** : **C21, grave : « Fait » et « Reporter » d'une relance dans Mes activités ne soldent pas la relance du lead (cadence active)** ; C5 « Dans 3 j » du journal d'appel non plus ; C22 personne n'est prévenu qu'une activité confiée est faite ; C11 « Suivi des relances » en oublie une ; T1 activité sur un lead confiée au technicien : 403 ; C1, F7 ✓+ caché sous la fiche ; C6, C7, C8 ; compte client du portail proposé dans « Assigné à » (`crm/collegues.py`).
**Notifications** : la cloche n'affiche que le titre, jamais le texte servi (C9, F8, C24). **Reporting** : .ics en UTC ; nom du client absent du Calendrier (C20). **Stock** : T6. **À vérifier en prod** : jours fériés saisis ? Sinon les 11 et 14/01 comptent comme travaillés (F15).
**Vu, pas touché** : « remind me 15 min before » (anglais) lu comme une durée ; « suivante » d'un à-faire personnel crée une activité NON personnelle ; C4 pas de lien vers un lead depuis une tâche ; C15 ; F12 ; `sw.js` remet le nombre ; « mardi le 15 décembre » non lu ; glisser seulement en vue Mois ; réseau coupé en plein report.
