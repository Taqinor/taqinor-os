# Rapport : `l5-pp/taches-lot1` (Tâches, suite du tri)

Jusqu'à `91c26828e2`, tout est dans la PR 1832 (détail dans cette version du rapport). Ci-dessous : la suite. Une migration, celle de TT-74 (D-PP-29). Aucune PR, plan non coché.

| Tâche | SHA | Ce que le test (vu rouge d'abord) prouve |
|---|---|---|
| D-PP-31, TT-74 | `9b0c717efe` `1dfa1e5eb2` | suggestions de la société où l'on travaille ; « Close par l'ERP » (migration `0002`) |
| TT-14 à 17 | `f144768152` `d734686889` `875bec16a9` `f36569d880` | date écrite gagne ; « le 1er de chaque mois » ; jours ouvrés ; export WhatsApp nettoyé |
| TT-18, 19, 20, 40 | `f5d2651136` `a5547a737f` `ac4f7d48ba` `fe7a8ab8c6` `93c108eaae` `5baadf5301` | « du soir », « ce soir », minuit, départ de la série |
| TT-32, 34, 35 | `95e89a6055` `bc85b7751c` `c39584035c` | Projets suit minuit ; un seul jeton à la fois ; rappel passé annulé et dit |
| TT-36 à 39, 41 | `7ac5902872` `e20014ff01` `04008f9a08` `c97b8e5aa4` `cc3313e457` | accents ; 10 projets au plus ; doublons ; tirets sous une étape ; recul au jour travaillé |
| TT-46, 47, 53, 55, 60 | `4310f72b6b` `d97a2396fe` `461d9f6671` `7492d05509` `36962fcc10` | titre lisible au téléphone ; lien en haut ; où est la tâche ; filtre « En retard » ; heure de rappel |
| TT-48 à 51 | `8f55b103b3` `973e6cc137` `60d74d054d` `d2dc96af8d` | Mes activités : plus de faux « à jour », cartes, « Fait » annulable, « Sans date » |
| TT-52 (en partie) | `36cc600f62` | dates en JJ/MM/AAAA ; la fiche du lead est à la session CRM |
| TT-56, 61, 62, 106 | `87a7b6aef4` `f616f74f63` `fe98380785` `e64d5fd5cf` | Agenda : toucher ouvre, grille qui défile, glisser, heures hors 7 h-21 h |
| TT-63, 64, 66 | `d6d4c2d2e6` `a5903f6d64` `65234020d6` | Calendrier Jour et Semaine ; activité ouverte ; collègue prévenu |
| TT-75 | `e109810d8f` `8d52dab0fd` | chantier ↔ tâches, dans les deux sens (touche 3 lignes de la fiche chantier et le cadre plein écran) |
| TT-76 | `36e5629955` | Appeler, WhatsApp, Itinéraire, « Noter l'appel » |
| TT-95, 98, 102, 112 | `b03352bfb4` `3ab7e46f4d` `2706060cc1` `a8411f23f1` | raccourcis coupables ; pastille expliquée ; arabe ; retard dit en mots |
| TT-43, 64, 85, 87 | `495d9204aa` `81ff8b85fc` | deux étoiles de suite ; « Confiée à » ; heure de Casablanca ; « Plus tard » jamais en retard |
| TT-105, 108, 113, étoile | `732f432e65` | étape au téléphone ; une ligne grise ; rendez-vous sans couleur ; **l'étoile de la fiche échouait (400), sur main aussi** |
| « Vu, pas touché » | `780799cb26` `009ad6bd39` `1bc0679f0c` `7497d53090` `fa91d220f9` `45f7649afd` `2d57962fc8` | clés par projet ; nuit dans la société B ; rappel passé ; Ma file ; Réessayer ; erreur dite une fois ; mot de passe |
| R2-110 | `fd2e3fe56f` | mesure au prochain jour travaillé ; 93 essais navigateur verts un samedi |

**Vu à l'écran** (pile locale, 390 et 1440 px) : Aujourd'hui, Agenda, Mes activités, Calendrier, Leads, Recherche, sans débordement ni erreur ; tâche créée depuis un lead et un chantier ; « Fait » puis « Annuler ».
Ce passage a trouvé que TT-75 ne marchait pas sur la vraie fiche chantier malgré ses tests verts (fenêtre modale par-dessus) : corrigé par `8d52dab0fd`.
Lot 6 : 17 lignes tenues, TT-110 non (4 tailles de texte, 6 sur la fiche ; visé 3). `apps.taches` 1 996 OK (pdf et slow exclus), vitest Tâches 1 217 OK, à `732f432e65`. Non joué : CI, pdf, slow, vrai iPhone, Safari.
**Semaines simulées (en cours)** : environ 30 constats. Corrections en cours dans mes fichiers, la pire étant « Reporter » qui efface l'heure.

**Pas construit** : TT-45, 65 et le reste de 52 (fichiers CRM) ; TT-68, 69, 77 (classe H) ; TT-70, 119 (questions) ; ATCH62 (attend ATCH60) ; TT-71, 78, 80, 82, 83, 103, 107, 118 (lot 7, après usage réel). TT-84, 90 peuvent se fermer.

**Questions au fondateur**
1. Devis accepté annulé, ou chantier réceptionné : fermer aussi « Préparer le chantier » ? (a) oui ; (b) non. Conseil : a.
2. TT-68, ouvrir Tâches au commercial et au technicien (aujourd'hui Directeur et Administrateur seulement) : (a) après ces corrections ; (b) tout de suite ; (c) non. Conseil : a.
3. TT-77, imprimer la journée : (a) oui ; (b) non. Conseil : a. TT-69, alerte à l'heure d'une tâche sans « rappelle-moi » : (a) non, rappel choisi seulement ; (b) oui. Conseil : a.
4. TT-70, boutons dans la notification : (a) ne pas faire, l'iPhone ne les affiche pas ; (b) Android seulement. Conseil : a.
5. TT-119, type propre au message de la revue : (a) le donner à la session Notifications (migration) ; (b) laisser. Conseil : a.
6. TT-95 : couper aussi `?`, `/` et `*` avec les lettres ? (a) oui ; (b) non. Conseil : a.

**À la session CRM** : un compte client du portail est proposé dans « Assigné à » (`crm/collegues.py`) ; « Dans 3 j » du journal d'appel ne déplace pas la relance ; une activité confiée au technicien sur un lead lui répond 403 ; ✓+ caché sous la fiche du lead. **Reporting** : flux .ics en UTC, une heure de plus sur un téléphone mal à jour.
**Vu, pas touché** : « suivante » après un à-faire personnel crée une activité NON personnelle (`records/views.py`) ;
`sw.js` remet le nombre malgré « un point » ; « Chantiers » tronqué dans l'en-tête à 390 px ; « c t » inactif quand une fiche est ouverte en fenêtre ;
« à 3h de l'après-midi » laisse « de l' » ; « mardi le 15 décembre » non lu ; Calendrier : glisser seulement en vue Mois ; une panne réseau en plein report n'est pas mise en file.
