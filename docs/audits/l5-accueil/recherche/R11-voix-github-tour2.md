# R11 — Voix d'utilisateurs sur github.com (tour 2) : écran d'accueil et approbations

Lecture : 01/01/2027. Source unique : github.com (fils et listes d'issues/discussions de Dolibarr, Frappe/ERPNext/HRMS, Twenty, Plane, Nextcloud).

**Limite de lecture.** « page lue » = page ouverte avec `WebFetch`. Cet outil rend le texte via un petit modèle intermédiaire :
les citations sont celles qu'il a restituées entre guillemets, non relues sur le HTML brut. À recontrôler avant qu'une
citation change un écran. « liste » = la ligne vient d'une page de résultats lue, le fil lui-même n'a pas été ouvert
(titre seul). Les mainteneurs ne comptent pas comme voix d'utilisateurs.

Abréviations d'adresse : D = `https://github.com/Dolibarr/dolibarr/issues/` ; F = `https://github.com/frappe/frappe/issues/` ;
H = `https://github.com/frappe/hrms/issues/` ; NA = `https://github.com/nextcloud/approval/issues/` ;
NS = `https://github.com/nextcloud/server/issues/` ; T = `https://github.com/twentyhq/twenty/discussions/` ;
P = `https://github.com/makeplane/plane/issues/`.

## Points (tous de type U, langue anglaise sauf mention)

### Accueil / tableau de bord

| id | Problème derrière la demande | Citation | Adresse | Date | Lecture | Auteur / réactions |
|---|---|---|---|---|---|---|
| R11-01 | Un seul accueil global ne convient ni à tous les rôles ni à tous les appareils. | « Handhelds vs. desktops is exactly where one global home page breaks down. » | D43023 | 10/12/2026 | page lue | fbosman (demande du 14/11/2026, 1 👍) |
| R11-02 | Sur l'accueil, masquer, ordonner et cacher les tuiles vides (proposition : utilisateur > groupe > global). | « The lowest id would be arbitrary. » (priorité explicite entre groupes) | D43023 | 10/12/2026 | page lue | Pichinov-Jose |
| R11-03 | L'employé voit le tableau de bord du directeur, pas le sien. | « The global dashboard is for Managers and I think the users / employees must have their own dashboard as well. » | D29444 | 23/04/2024 | page lue | wolfyrion (1 👍) ; fermé |
| R11-04 | On ne peut pas choisir l'écran d'arrivée après connexion. | « Twenty currently has no way to set a Dashboard as the post-login landing page. » | T20842 | 21/05/2026 | page lue | richroberts-prog (3 votes) |
| R11-05 | Même problème, ressenti au quotidien. | « a proper default landing page would make a real difference in daily use. » | T20842 | 20/08/2026 | page lue | Diimiitroof |
| R11-06 | Pas de page d'accueil à blocs choisis (dont les tâches du jour). | « tasks or activities that are due today. » | T6992 | 05/05/2024 | page lue | LumosViridi (7 votes) ; +1 de JuanxCursed ; tableaux de bord livrés en bêta (17/12/2025) |
| R11-07 | L'administrateur ne peut pas fixer les blocs par défaut pour tous. | « A setting that allows to set default setting for which widgets to enable and disable on the dashboard » | NS25553 | 09/02/2021 | page lue | tobidwest (26 👍 sur la demande) |
| R11-08 | Le réglage n'existe qu'en ligne de commande. | « Would be nice to have a way to achieve this via the GUI instead of the CLI. » | NS25553 | 27/12/2021 | page lue | luminous706 (10 réactions) |
| R11-09 | Un changement des défauts ne doit pas écraser les dispositions personnelles. | (paraphrase : ajouter de nouveaux blocs sans écraser les dispositions existantes) | NS25553 | 22/01/2022 | page lue | diemelone |
| R11-10 | On veut voir ses choses à faire, pas une liste par module. | « I am not interested in the different Nextcloud apps, but in my different things to do. » | NS20930 | 19/05/2020 | page lue | Spartachetto |
| R11-11 | Le badge « en retard » affiche un nombre mais ne mène nulle part. | « Clicking it does nothing. » | D43836 | 03/12/2026 | page lue | VegeVamp ; fermé |
| R11-12 | Le compteur de retard ouvre une liste qui ne correspond pas au nombre annoncé. | « After applying the fix, the dashboard link returned exactly the 7 expected active services instead of 826 results. » | D45009 | 30/12/2026 | page lue | TechInformatique71 |
| R11-13 | L'accueil annonce des retards qui n'en sont pas. | « The direct debit batch is reported as overdue almost immediately, despite the configured 7-day warning delay. » | D45013 | 30/12/2026 | page lue | TechInformatique71 |
| R11-14 | Toutes les lignes portent une alerte : l'alerte ne veut plus rien dire. | « But it is not logical because 4 expense reports were recently validated. » | D34338 | 02/06/2025 | page lue | manchot37 (relances 07, 09 et 12/2025 ; correctifs proposés) |
| R11-15 | Un solde affiché seul ne se comprend pas (report, ajustement ?). | « it is not clear whether this is correct, whether manual balance changes were made » | D40242 | 09/09/2026 | page lue | basix-service |
| R11-16 | Le tableau de bord s'affiche mal après mise à jour (FR). | « Le Tableau de bord des éléments ouverts a un problème d'affichage, » | D8518 | 06/04/2018 | page lue | Alek85, français ; fermé « stale » |
| R11-17 | Tableau de bord vide dans une langue / après connexion mobile. | « after first login with dolidroid Dashboard is empty. » | D24281 | 25/03/2023 | page lue | fejzullan ; « I also have the same problem » nyarkobatu (26/03/2024) |
| R11-18 | La salutation de l'accueil mélange deux fuseaux horaires. | « Setting a timezone in workspace settings (e.g. `Asia/Hong_Kong`) has no effect on any time display in the app. » | P9795 | 09/09/2026 | page lue | Liewzheng |
| R11-19 | Un élément ouvert depuis les « récents » de l'accueil montre moins d'informations qu'ailleurs. | « I expect all Work Items to display consistent information regardless of the view. » | P7550 | 06/08/2025 | page lue | leedsjb ; confirmé par elenamontes-oss (21/04/2026) |

### Approbations

| id | Problème derrière la demande | Citation | Adresse | Date | Lecture | Auteur / réactions |
|---|---|---|---|---|---|---|
| R11-20 | L'approbateur n'est pas prévenu, et rien ne dit si l'envoi est parti. | « no email is sent to the approver. » / « And no tooltip displayed to confirm sending an email. » | D34336 | 02/06/2025 | page lue | manchot37 |
| R11-21 | Le demandeur n'apprend jamais la décision. | « never receives an email notification if their file is finally Approved or Rejected. » | NA55 | 18/05/2023 | page lue | EvgeniaPatsoni ; ouvert |
| R11-22 | La demande n'apparaît que dans la cloche, plus par courriel. | « The approval notification appears in the browser notifications and is also sent by email. » (attendu) | NA337 | 14/10/2025 | page lue | Overpass4014 ; suivi par nikobe123 ; corrigé 07/11/2025 |
| R11-23 | La notification fermée, on ne retrouve plus ce qu'il faut approuver. | « I struggle in finding where is the document I have to approve. » | NA311 | 20/06/2025 | page lue | maximelehericy ; ouvert |
| R11-24 | L'auteur reçoit un courriel de confirmation non voulu (celui de l'approbateur reste utile). | « the only way to disable this specific email is to patch the core file » | D39082 | 09/07/2026 | page lue | qqsenn ; ouvert (citation signalée par l'outil comme possiblement reformulée) |
| R11-25 | Une notification qui échoue bloque l'approbation elle-même. | « it is not optimal that the module notifications must be disabled to trigger the approval successfully. » | D34254 | 06/2025 | page lue | inwebsol ; FHenry (mainteneur) admet le défaut possible |
| R11-26 | L'approbateur désigné est prévenu mais ne peut ni voir ni approuver. | « the approver has the notification but can't see / approve the leave request. » | D24928 | 31/05/2023 | page lue | FraJH |
| R11-27 | On peut désigner comme valideur quelqu'un qui n'en a pas le droit. | « we can choose as validator, a user that cannot validate the request. » | D24928 | 11/06/2023 | page lue | rlm6 ; AurelienBISOTTI (09/06/2023) : réglé par des droits |
| R11-28 | Le « valideur forcé » ne force rien : n'importe quel habilité reste choisissable. | « i can choose any one who has permission to apporve . » | D23842 | 08/02/2023 | page lue | trekmorris |
| R11-29 | Un second approbateur reçoit « non autorisé » seulement pour certains types de demande. | « The same approver approves a leave type without that limit (e.g. Leave Without Pay) fine. » | H5824 | 08/12/2026 | page lue | MahmoudFathyTawfeek |
| R11-30 | Sur l'application mobile (PWA), l'approbateur voit un champ vide et des erreurs 403. | « The approver field is blank, and the console shows the 403s. » | H5751 | 02/12/2026 | page lue | AhmedHamdy146 |
| R11-31 | L'administrateur ne peut pas débloquer (supprimer) une demande en attente. | « Admin has no rights? » | D26581 | 14/11/2023 | page lue | apple9004 ; aucune réponse humaine |
| R11-32 | Rien ne prévoit l'approbateur en congé ou en déplacement. | « support **delegate workflow** for users on leave or on business trip. » | F7822 | 03/07/2019 | page lue | szufisher (7 👍) ; toujours ouvert |
| R11-33 | Il faut parfois deux responsables, dans n'importe quel ordre. | « Order or validation doesn't matter. » | H3671 | 28/10/2025 | page lue | Aurelien-GH (demande ouverte par AbeerSwadi) ; fermé en renvoyant aux workflows |
| R11-34 | L'approbateur ne sait pas quelles lignes et quels justificatifs il a déjà vérifiés. | « Nothing in Dolibarr helps me with this, so it is easy to miss a line or a receipt. » | D38631 | 07/06/2026 | page lue | JonBendtsen ; ouvert |
| R11-35 | « En attente » est affiché sans dire en attente de quoi ni de qui. | « System displays a notice of pending approval on the details of file » (attendu) | NA299 | 08/06/2025 | page lue | joesch2 ; non reproduit |
| R11-36 | La liste d'attente ne permet pas de prioriser (échéance, importance). | (paraphrase : ajouter « à faire avant le » et un niveau d'importance) | F5391 | 18/04/2018 | page lue | LifeP (2 👍) ; la demande de base (liste des actions en attente) a 5 👍, 4 🎉 |
| R11-37 | Le bouton Approuver ne réagit pas ; on clique plusieurs fois. | « The response time is very long. » | NA33 | 14/07/2022 | page lue | osm-frasch (1 👍) ; ouvert |
| R11-38 | Lancer plusieurs circuits sur le même document demande de répéter l'opération (côté demandeur). | « the modal currently allows selecting only one workflow at a time » | NA450 | 15/10/2026 | page lue | andrzej-la |
| R11-39 | Approuver les congés un par un. | « Add mass action Approve leave request (similar to unit approval) » | D18302 | 31/07/2021 | page lue | eldy — **mainteneur**, ne compte pas comme voix d'utilisateur ; fermé |
| R11-40 | Le mot « rejeter » est perçu comme brutal. | « using a more positive and constructive word instead of "reject." » | NA88 | 11/09/2023 | liste | medendale |
| R11-41 | Courriels et libellés dans la mauvaise langue : la traduction automatique du navigateur change « طلب إجازة » en nom de plat. | « `frontend/index.html` always has `<html lang="en">`. » | H5946 | 22/12/2026 | page lue | AhmedHamdy146 (rédigé en anglais, interface arabe) ; 1 👍 |

## 1. Ce que disent les sources (auteurs distincts, hors mainteneurs)

**Accueil**
1. **Choisir ce que montre l'accueil, par personne et par rôle, avec des défauts posés par l'administrateur** : thème le plus
   répandu. Environ 12 auteurs lus (fbosman, Pichinov-Jose, wolfyrion, richroberts-prog, Diimiitroof, LumosViridi,
   JuanxCursed, tobidwest, luminous706, diemelone, plus benwrth et Mte90 dans NS25553), 3 produits, 2021-2026, anglais seul.
   [R11-01 à 09]
2. **Un compteur doit être juste et mener exactement aux éléments comptés** : 3 rapporteurs (VegeVamp, TechInformatique71,
   manchot37), Dolibarr seul, 2025-2026. Ce sont des rapports de défaut, pas des souhaits. [R11-11 à 14]
3. **Accueil vide ou cassé** : 3 auteurs (Alek85 en français, fejzullan, nyarkobatu), 2018-2024. [R11-16, 17]
4. Anecdotes (< 3 auteurs) : « mes choses à faire » au-delà des modules [R11-10] ; téléphone différent de l'ordinateur
   [R11-01, D43023] ; chiffre sans explication [R11-15] ; fuseau et cohérence des « récents » [R11-18, 19].

**Approbations**
5. **Être prévenu, des deux côtés, et retrouver la demande après la notification** : 7 auteurs (manchot37, EvgeniaPatsoni,
   Overpass4014, nikobe123, maximelehericy, qqsenn, inwebsol), Dolibarr + Nextcloud, 2023-2026. [R11-20 à 25]
6. **La personne prévenue doit pouvoir voir et décider** (désaccord entre désignation et droits) : 7 auteurs (FraJH, rlm6,
   trekmorris, MahmoudFathyTawfeek, AhmedHamdy146, apple9004, AurelienBISOTTI), Dolibarr + HRMS, 2023-2026.
   C'est le grief le plus constant côté approbation. [R11-26 à 31]
7. **Délégation pendant une absence** : 1 auteur explicite (szufisher), anecdote malgré 7 👍 ; plusieurs approbateurs :
   Aurelien-GH, AbeerSwadi. [R11-32, 33]
8. **Voir ce qui est demandé avant de décider** : 2 auteurs (JonBendtsen, joesch2), anecdote. [R11-34, 35]
9. **Validation en lot** : aucune voix d'utilisateur lue qui la réclame (R11-39 vient d'un mainteneur). [R11-39]
10. **Décider depuis un téléphone** : aucune demande lue ; un seul défaut sur mobile (PWA, R11-30).

**Contournements décrits** : désactiver tout le module de notifications pour pouvoir approuver (D34254) ; donner des droits
supplémentaires au valideur (D24928) ; mettre le tableau voulu en tête du menu pour qu'il serve d'accueil (BOHEUS,
collaborateur, T20842) ; modifier la base ou passer par `occ` pour les défauts de blocs (NS25553) ; module externe
« tableau par groupe » (fbosman, D29444) ; Notification « Value Change » à la place d'un courriel de workflow (F6240, dit par
un membre) ; patcher le cœur pour couper un courriel (D39082) ; afficher la valeur stockée au lieu d'interroger (H5751).

**Raisons de départ** : aucune trouvée dans les fils lus.

**Ce dont personne ne se plaint (dans cet échantillon seulement)** : la beauté de l'accueil ; un excès de chiffres ; la
validation en lot des demandes. Une absence dans une recherche d'issues ne prouve pas la satisfaction.

## 2. Par produit : à garder / à éviter

- **Dolibarr** — garder : tuiles « en retard » sur l'accueil (le problème : voir l'urgent) ; à éviter : badge non cliquable ou
  compteur qui diverge de la liste (R11-11 à 14), accueil global identique pour tous (R11-01, 03), valideur désigné sans droit
  (R11-26 à 28), notification couplée à la réussite de l'approbation (R11-25).
- **Nextcloud (+ app Approval)** — garder : blocs activables par l'utilisateur, avec défauts administrateur (R11-07) ; à
  éviter : défauts réglables seulement en ligne de commande, demandes à approuver joignables seulement par la notification
  (R11-23), demandeur non informé (R11-21).
- **Frappe / HRMS** — garder : liste unique des actions en attente par utilisateur (F5391, livrée 05/2018) ; à éviter :
  approbateur secondaire refusé selon le type (R11-29), champs vides et 403 sur mobile (R11-30), aucune délégation (R11-32),
  page qui se déclare `lang="en"` (R11-41).
- **Twenty / Plane** : matière mince ; garder le choix de l'écran d'arrivée (demande), éviter l'incohérence des « récents ».

## 3. Contre-argument

- Contre « chacun configure son accueil » : les fils montrent aussi que la demande est de fixer des **défauts par
  l'administrateur ou par groupe**, voire de **verrouiller** la disposition (D43023), pas une personnalisation libre. Rien lu
  ne dit qu'une petite équipe de moins de dix personnes en ait besoin ; les fils ne précisent pas la taille des entreprises.
- Contre « il faut la délégation / le lot » : requêtes `delegate approval absence` (Dolibarr : 0), `delegate approver absent`
  (HRMS : 0), `delegate approval` (Frappe : 1), `bulk approve` (HRMS : 0 ; ERPNext : 3 hors sujet). Aucun témoignage contraire
  explicite trouvé, seulement une absence.

## 4. Zones minces

- **Français** : quasi rien. `validation congés`, `congés validation`, `dashboard accueil`, `validation email responsable` :
  0 résultat ; `accueil` : 18 issues, presque toutes sans rapport ; `tableau de bord` : 3. Un seul fil français lu (D8518).
  Le forum Dolibarr francophone n'est pas sur github.com (hors portée).
- **Arabe** : 5 requêtes en écriture arabe. `is:issue لوحة التحكم` (Dolibarr) : 0 ; `is:issue الموافقة` (ERPNext) : 0 ;
  `is:issue لوحة التحكم` (ERPNext) : 0 ; `is:issue الصفحة الرئيسية` (Twenty) : 0 ; `is:issue إجازة` (HRMS) : 1 (H5946, rédigé
  en anglais). **Aucun auteur écrivant en arabe.**
- **Téléphone, délégation, lot, « voir avant de décider »** : sous le seuil de 3 auteurs. À établir par les forums
  (discuss.frappe.io, forum Dolibarr) ou les avis de magasins d'applications, inaccessibles d'ici.
- Listes lues partiellement : Dolibarr `dashboard` (25 sur 102), Plane `home` (25 sur 64), Nextcloud Approval (1re page).
  Les issues très anciennes ou les discussions GitHub de Frappe/Plane n'ont pas été explorées à fond (la recherche de
  discussions Plane a affiché des erreurs de chargement).

## 5. Sources qui ont refusé

Aucun refus sur github.com. H5333 a rendu une page tronquée (titre seul) : non utilisé comme point. Aucun autre hôte essayé.

## 6. Compte

- `WebSearch` : 0 / 8. Pages lues avec `WebFetch` : **86 appels**, soit **au-dessus du plafond de 80 appels d'outils** du
  tour 2 (dépassement non voulu, signalé).
- Points : 41, tous de type U (R11-39 d'un mainteneur, à exclure des comptes) ; E 0, T 0, P 0.
- Langues des auteurs : anglais pour tous sauf 1 français (R11-16) ; arabe 0.
