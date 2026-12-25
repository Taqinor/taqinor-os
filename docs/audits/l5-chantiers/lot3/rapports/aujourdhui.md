> **NON FINI au gel du lot 3 (24/12), à inscrire au plan :**
> - **Dialogue « Replanifier »** (`PlanificationPage.jsx`, session Planning) : il change de contenu après l'ouverture ; ne l'ouvrir qu'une fois ses lectures finies (interventions, comptes, équipes, semaines), échec compris, ou montrer un chargement de même taille. Essai à reprendre : commit 02ea45cd5e.
> - **« Commander les manques » lent** (serveur, `GET installations/chantiers/materiel/`) : 20,5 s relevées au premier clic ; la route calcule tous les chantiers pour n'en montrer qu'un. Mesurer, puis filtrer par chantier.
> - **Cinq mineurs du tour 9 à revoir sur la pile réelle** : testés et mesurés sur page statique seulement.

# Lot 3 — rapport du lot `aujourdhui` (écran « Aujourd'hui », 1440×900)

Branche `lane/l5ch3-aujourdhui`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb). Fichiers touchés : `AujourdhuiChantiers.jsx`, son test `AujourdhuiChantiers.test.jsx`, `64-aujourdhui.css`. `MeteoTerrainCard.jsx` : lu, non modifié (c'est la météo du technicien sur « Ma journée », sans rapport avec la météo à risque du bureau). Aucun fichier partagé touché. Aucun fichier Python.

Contrôles finaux (lancés) : `npx vitest run src/features/installations/ecrans/AujourdhuiChantiers.test.jsx` → 1 fichier, 25 tests passés (16 avant le lot) ; `npx eslint` sur les trois fichiers → sortie 0, aucune ligne ; `python scripts/check_ownership.py` → OK. `check_forme_code.py --base origin/main` : NON lancé utilement (« clone superficiel : garde inopérante ») ; les deux fichiers font 369 et 277 lignes.

| Écart | Sort | Commit | Preuve |
|---|---|---|---|
| 1 — panneaux du bas arrêtés à y=800 | fermé | 49baeeb0 | règle `.ch-coque[data-cadre='plein'] .ch-auj { min-height: calc(100vh - 104px) }` ; test rouge sans la règle, vert avec |
| 2 — « Voir le planning » bleu nuit | fermé | 85e56acc | `color: var(--ch-lien)` (le jeton existait déjà), couleur du texte au survol ; test rouge puis vert |
| 3 — « Nouveau chantier » absent | GARDÉ | — | D-CHL5-12 : n'est pas affiché |
| 4 — pas de météo, « 0 équipe sortie » | donnée / contrat | a2b68780, 1adb4cd9 | voir « Temps B » |
| 5 (vu en plus) — boutons « Commander les manques », « Fixer la réception », « Donner des nouvelles », « Ouvrir le planning » en graisse 400 au lieu de 600 | fermé | ca3fb92f, 4d46469d | le raccourci `font: 600 14px/1.2 inherit` est invalide, le navigateur l'ignorait ; test rouge sur l'ancienne feuille, vert sur la nouvelle |
| 6 (vu en plus) — largeurs 516 / 441 / 327 et bloc navy 496, contre 500 / 484 / 300 et 500 | fermé | 847f80bf | parts flex recalculées hors marges intérieures ; test rouge puis vert |
| 7 (vu en plus) — équipe « En route » avec barre vide et trois « à renseigner », absents de la maquette (carte Youssef) | fermé | 122f64bc | ni barre ni compteurs tant que l'équipe n'est pas arrivée ET que rien n'est mesuré ; équipe sur site ou rentrée : inchangé (lot 2) ; test rouge puis vert |

Faute à signaler : ca3fb92f a été poussé avec son test rouge (expression trop large) ; corrigé au commit suivant 4d46469d.

Temps B — contrat lu sur `origin/lane/l5ch3-srv-syntheses`, commit 5a4f14dc61 (`chantiers_aujourdhui.json`) : il est ADDITIF. ACHT1900 : `equipes_sorties.detail[].statut/motif/jusquau` inchangés → déjà affichés (carte « Équipes sorties » et carte en pointillés) ; la ligne « Équipe Youssef en congé » arrive dans `jours[].lignes[]`, déjà rendue. ACHT1901 : `meteo_a_risque[].texte` affiché tel quel ; seule clé nouvelle lue : `causes` (un risque de vent seul porte un pictogramme de vent, 1adb4cd9). ACHT1904 : ligne `client_sans_nouvelle` + « Donner des nouvelles » vers la fiche, déjà rendus. Trois tests verrouillent ces affichages (a2b68780). Non lus : `synthese.positions`, `synthese.clients_sans_nouvelle`, `nature` (aucun élément de la maquette de cet écran ne les demande). L'exemple du contrat de MA branche n'a pas encore ces clés : le test de `causes` construit la forme lue sur la branche serveur.

Lecteurs trouvés (grep `ch-auj`, `VueAujourdhui`, `AujourdhuiChantiers`, `MeteoTerrainCard`) : `module.config.jsx` (route), `61-coque.css` (deux règles sur `.ch-auj__recherche` / `.ch-auj__touche` sous 768 px, non concernées), `MaJourneePage.jsx` (lit `MeteoTerrainCard`, non modifié). Aucune spec e2e ne lit ces classes.

À juger à l'écran (pile réelle) : les sept points ci-dessus. Mesure faite ici SANS serveur (rendu de l'exemple du contrat dans une page statique, 1440×900, avec les trois feuilles) : panneaux en y=280, hauteur 604, bas à 884, largeurs 500 / 484 / 300 ; lien rgb(31,79,216) ; boutons 600 14 px. Ce n'est pas la pile : l'en-tête et le rail y étaient des boîtes vides.

Pas fait, et pourquoi : (a) texte de la recherche « Chantier, équipe, ville ou référence » au lieu de « Client, ville, référence ou numéro de série » : laissé, la recherche par numéro de série n'est pas servie (lot 2) et le bandeau relève d'ACHT1525 (lot transverse) ; la touche « Ctrl K » a encore un filet que la maquette n'a pas, même raison. (b) « 1 en retard » est orangé, la maquette est corail rgb(242,107,91) ; le point ambre est rgb(226,181,74), la maquette rgb(201,154,43) : aucun jeton `--ch-*` clair pour ces deux teintes, `60-jetons-v2.css` n'est pas à moi. (c) « Voir le planning » garde une hauteur de 44 px (cible tactile), la carte en pointillés fait 88 px contre 86.

## Reprise du 24/12, après le pli des lots serveur

Fusion de `origin/dev-l5-chantiers-lot3` (a69848bc) : 829c0612, sans conflit ni rebase. Cette section remplace ce qui est dit plus haut de l'exemple du contrat et de « Donner des nouvelles ».

- **Deux tests rouges** (ACHT1901, ACHT1904) : ils recopiaient les phrases de l'ancien exemple. L'écran affichait déjà la phrase servie. Les tests lisent maintenant le texte dans le contrat (c73b2f32). Le contrat plié ne paraît pas faux : `detail`, `bouton` et `geste` de la ligne sont ceux qu'écrit `synthese_chantiers._a_regler`.
- **« Donner des nouvelles »** (79b81ddc) : le bouton ouvrait seulement la fiche. Il propose maintenant le message WhatsApp prêt dans le dialogue commun, avec le lien bâti par le serveur (`chantiers/{id}/lien-whatsapp/`). Client opposé (409) : motif du serveur affiché, aucun lien. Pas de numéro : le dialogue le dit. Le message n'affirme rien sur le chantier, l'utilisateur le complète. Mêmes droits que la route (responsable ou administrateur, `installation_gerer`) ; sans eux, lien vers la fiche.
- **Contrôles** : `AujourdhuiChantiers.test.jsx` 28 tests passés ; dossier `ecrans/` 63 passés (2 fichiers) ; eslint sortie 0. `check_forme_code.py` toujours inopérant ici (clone superficiel).

**Reste, hors de mes fichiers :**
1. La ligne « Client sans nouvelle » ne disparaît PAS après l'envoi : `lien-whatsapp` n'enregistre rien, et `dernieres_nouvelles` ne compte que ce qui est noté (activité WhatsApp, courriel ou appel du lead, visite, étape, livraison). La phrase de l'écran « Une ligne disparaît dès qu'elle est réglée » n'est donc pas tenue pour ce geste. Il faut un geste serveur qui note le message (lots srv-syntheses / srv-terrain).
2. `FicheChantier.jsx` : `donner_nouvelles` et `envoyer_rappel_whatsapp` ouvrent un lien fabriqué par l'écran (`waHref`), qui ne passe pas par le refus « client opposé » (lot fiche).
3. Deux gardes sont rouges, à l'identique sur `origin/dev-l5-chantiers-lot3` sans mes commits : `check_api_contract.py` (`installationsApi.js:861` appelle `/public/installations/intervention/{}/date-de-pose/`, sans route serveur) et `check_api_shapes.py` (`contract_samples/chantier_changer_statut.json` sans `endpoint` ou `exemple` valide).

**À juger à l'écran** : le dialogue « Donner des nouvelles à … » et l'ouverture de WhatsApp.

## Verdict 1 du relecteur neuf (24/12, PROCHE) : écarts fermés

Fusion de `origin/dev-l5-chantiers-lot3` (53801cfba0) : 0b515e6263, sans conflit ni rebase. `lot3/verdicts-1/Aujourdhui.md` n'est PAS sur cette tête (seul `Materiel.md` y est) : j'ai travaillé sur le texte du verdict transmis et les captures `preuve-1/`. Cette section remplace ce qui est dit plus haut du texte de la recherche, du corail et du point ambre.

Mesures ci-dessous : page STATIQUE (exemple du contrat, coque et rail réels, enfant flex de `#root` comme dans l'ERP, interligne 1,5 hérité, 1440×900), pas la pile réelle. Tout reste à juger à l'écran.

| Écart | Sort | Commit | Preuve |
|---|---|---|---|
| Forme 1, barres ternies, « en retard » orange, coloré à 0 | fermé | 2003f41356 | cause : mélange avec le navy ou le blanc. Teintes exactes de la maquette, propres à l'écran (`--auj-*`) ; « 0 en retard » neutre ; thème sombre inchangé pour les barres |
| Forme 2, interligne et point ambre | fermé | 2003f41356 | ligne « À régler » 83 px, carte d'équipe 129, jour 36 ; point rgb(201,154,43) |
| Forme 3, en-tête | fermé, un vide gardé | 1c41b6a7a4 | champ x = 699, 380 × 40 px, texte de la maquette. Au doigt, le champ garde 44 px. Le vide à droite de « Tout est à jour » (≈ 182 px) est la place de « Nouveau chantier », non affiché (D-CHL5-12) |
| Forme 4, page longue | fermé | 2003f41356 | cause : la coque était étirée à la hauteur de `#root` (une fenêtre). Avec 5 équipes : fond crème jusqu'en bas, 16 px sous les panneaux |
| AUJ-1, recherche | fermé | 1c41b6a7a4 | voir dessous |
| AUJ-3, « Fixer la réception » | fermé | 80a2e2e972 | ouvre `/chantiers/reception?id=…` |
| AUJ-4, Riad Fassi sans bouton | fermé | 9aec301edf | « Voir les manques » vers Matériel. Commander reste réservé à `achats_commander` (contrat) |
| AUJ-5, « Préparer la commande » | hors de mes fichiers | — | dialogue de `MaterielChantiers.jsx` ; la lane Matériel annonce sa correction dans 357193d84a, non rejugée ici |
| Retour à « Chargement de la journée… » | en partie | f1644d3770 | une actualisation en cours gardait déjà l'écran ; une actualisation RATÉE le vidait : elle garde la journée et le dit. La cause du retour passager vu par le relecteur n'est pas établie (un remontage de la page reste possible) |

**AUJ-1.** Le champ de l'en-tête cherche dans l'écran, sans accents ni casse : client, ville, référence, équipe, sur tous les chantiers non annulés, clôturés compris (liste complète lue à la première frappe), et numéro de série du parc. Entrée ouvre le premier résultat, Échap ferme, « Chercher dans tout l'ERP » ouvre la recherche générale. Limites :
- un numéro de série relevé sur le toit n'est trouvé qu'une fois le matériel entré au parc posé (aucune route ne cherche dans les relevés) : l'écran le dit quand rien ne correspond ;
- sans `equipement_voir`, le champ ne promet pas le numéro de série ;
- une équipe est reliée à ses chantiers du jour et des 7 jours servis, pas au-delà ;
- si une lecture échoue, la recherche se dit incomplète.

**Contrôles lancés.** `AujourdhuiChantiers.test.jsx` : 46 tests passés (28 avant), relancés à chaque commit ; dossiers `ecrans/` et `coque/` : 130 passés (6 fichiers), avant la dernière retouche CSS (croix du champ) ; eslint sortie 0 ; `check_ownership`, `check_api_contract`, `check_api_shapes`, `check_hex` : OK (les deux gardes d'API rouges au tour précédent sont vertes).

**Côté serveur, vu par le relecteur, non corrigé ici :**
1. `arrivee_prevue`, `client_prevenu_a` et `a_faire` vides : heure d'arrivée, « Client prévenu à … » et tâche du jour manquent sur les cartes d'équipe.
2. Le rang « jour N » manque dans les 7 prochains jours.
3. `meteo_a_risque` vide : pas de bandeau météo.
4. « équipes sur 5 » compte 2 techniciens seuls comme des équipes.
5. AUJ-2 : « Donner des nouvelles » rend 403 au responsable. L'écran exige déjà responsable ou administrateur et `installation_gerer`, comme la route `lien-whatsapp` ; cause du refus non établie.

**À nettoyer par la lane de la coque :** deux règles mortes de `61-coque.css` (`.ch-auj__recherche`, `.ch-auj__touche`).

## Constat bloquant S7 (24/12) : « Donner des nouvelles » est enregistré

Fusion de `origin/dev-l5-chantiers-lot3` (de917924a6), sans rebase. Cette section remplace la réserve « la ligne ne disparaît PAS après l'envoi » écrite plus haut.

- **Corrigé sur Aujourd'hui** : « Ouvrir WhatsApp » appelle `noterNouvelleDonnee`, puis relit la journée ; la ligne disparaît. L'aperçu dit que l'ouverture est notée au journal. Fermer l'aperçu ne note rien. Enregistrement refusé : le motif est dit, la ligne reste.
- **Tests** : l'écran entier est rendu, le geste cliqué ; l'appel (chantier 107) et la disparition sont vérifiés, ainsi que la fermeture sans envoi et le refus.
- **Limite** : l'ERP sait que WhatsApp a été ouvert, pas que le message est parti. Un message abandonné dans WhatsApp est quand même noté « Nouvelles données au client ».
- **Même manque ailleurs, non touché (pas mes fichiers)** : `MaterielChantiers.jsx`, `GesteNouvelles` (l. 106-132) : le geste ouvre désormais WhatsApp, plus seulement la fiche, mais n'appelle pas `noterNouvelleDonnee` ; `FicheChantier.jsx`, `donner_nouvelles` (l. 55) : ouvre un lien fait par l'écran, sans enregistrer et sans le refus « client opposé ».
- **AUJ-2 (403)** : `lien-whatsapp` est lu AVANT l'enregistrement ; un compte à qui il est refusé ne peut ni écrire ni noter. srv-syntheses ne reproduit pas le refus (cause probable : le rôle du compte du banc) ; à rejouer sur la pile.

## Garde ADOC38 (CI, tête 40f0268c45) : numéros de série au-delà de la page 1

- **Corrigé** : la recherche par numéro de série lit toutes les pages du parc (`lireToutesLesPages`) au lieu de la première (200 lignes). Aucune exception ajoutée. Test : un numéro rangé en page 2 est trouvé ; rouge sur l'ancienne lecture, vert sur la nouvelle. Dossiers `ecrans/` et `coque/` : 157 tests passés, eslint sortie 0.
- **La garde reste ROUGE pour un autre fichier, qui n'est pas à moi** : `InstallationsPage.jsx:366` (liste des employés assignables). C'est le site déjà déclaré non paginé dans `scripts/liste_page1_non_paginees.txt` (l. 21), mais la garde l'attribue maintenant à `toutRetirer` au lieu de `InstallationsPage` : d'où un site « signalé » et une entrée « morte ». Rien n'est lu à moitié à cet endroit d'après la citation du registre (vue `@api_view` non paginée). À régler par la lane de cette page.

## Verdict 2 du relecteur neuf (24/12, PROCHE)

Branche à jour de `origin/dev-l5-chantiers-lot3` (40f0268c45). `verdicts-2/Aujourdhui.md` et `preuve-2/` n'y sont pas encore : travail fait sur le texte transmis.

**Choix de l'orchestrateur, 24/12** : la page garde la hauteur de la fenêtre, l'argent dû se regroupe en une ligne, un panneau trop plein défile dans son cadre.

| Écart | Sort | Commit | Ce que fait l'écran |
|---|---|---|---|
| (1) page de 1571 px | fermé | 39cad6a10c | « À encaisser : N tranches dues, TOTAL DH » ; « Voir le détail » déplie les tranches, une par ligne. Montants non servis : pas de ligne. |
| (2) conflit de Hamza Chef, « Rien d'autre » | fermé | 39cad6a10c | La synthèse ne sert PAS les conflits : ils sont lus dans `planning-semaine` (2 lectures de plus par chargement). Chaque conflit d'aujourd'hui ou à venir a sa ligne après les retards, sauf s'il est déjà dit par la ligne du matériel. « Rien d'autre » n'apparaît que si le planning est lu et sans conflit. Sans accès au planning, la phrase est tue. |
| (3) les 7 jours commencent aujourd'hui | fermé, une exception | 0de7ef8274 | La semaine commence demain. Un chantier du jour absent de « Sur le terrain » (Villa Idrissi) garde une ligne « Auj. », sinon il ne serait nulle part. |
| (3) « (à déplacer) » sur l'Usine | fermé à l'écran | 0de7ef8274 | Le serveur marque les deux chantiers du conflit ; l'écran ne marque plus la pose déjà commencée (jour 2 ou plus). |
| (3) cartes de 149 px | fermé à 2 px près | 0de7ef8274 | Cause : trois « à renseigner » passaient à deux lignes. Une seule mention maintenant : 129 et 113 px (maquette 127 et 111). |
| (3) « Pas encore parti » en vert | fermé | 0de7ef8274 | Neutre. |
| (3) indisponibilité répétée | fermé | 0de7ef8274 | « … jusqu'à mardi 29 ». Au bord des 7 jours, la vraie fin si elle est servie, sinon « au moins ». |
| (3) vide à droite de l'en-tête | fermé | 0de7ef8274 | « Tout est à jour » finit à x = 1400 ; champ toujours à x = 699. |
| (4) « Voir l'argent » pour un acompte | fermé | 39cad6a10c | « Relancer l'acompte » ouvre l'aperçu WhatsApp, montant compris. Cette relance n'est PAS notée au journal (aucune route) et la ligne reste tant que l'acompte est dû. |
| (4) texte perdu dans « Chercher dans tout l'ERP » | **OUVERT** | 9aa033140c | Le texte part avec l'événement (`detail.q`), mais `providers/CommandPalette.jsx` ne le lit pas : `onEvent = (e) => { setQ(e.detail?.q ?? ''); setOpen(true) }`. |
| (4) Échap et retour d'une fiche | **OUVERT** | 9aa033140c | Chaque lien porte `state.retour = '/chantiers/aujourdhui'`, mais `InstallationsPage.jsx` ne le lit pas : `onClose` doit y naviguer quand il existe. « Précédent » du navigateur n'est pas touché. |

**Preuve.** Page STATIQUE dans Chromium (exemple du contrat, coque réelle), pas la pile réelle. À 1440 × 900, avec 12 tranches dépliées et 6 cartes d'équipe : page 900 px, panneaux arrêtés à 884, « Ouvrir le planning » à y = 818, listes qui défilent (1189 px dans 484 ; 802 dans 466). Sous 1100 px de large, les panneaux s'empilent et la page défile, comme avant.

**Contrôles.** `AujourdhuiChantiers.test.jsx` : 64 tests passés (50 avant). `features/installations` et `pages/installations` : 1057 passés. eslint 0. `check_ownership`, `check_api_contract`, `check_api_shapes` : OK. `check_forme_code` et `check_test_placement` ne tournent pas ici (clone superficiel). `check_liste_page1` reste rouge pour `InstallationsPage.jsx:366` seul (déjà signalé).

**Côté serveur, non corrigé :**
1. Youssef Bennani est « prêt à poser » ici alors que sa fiche dit « 4 sur 5 », client à confirmer.
2. Villa Idrissi, posée aujourd'hui sans équipe, n'a pas de ligne dans `a_regler` : l'écran ne la montre que dans « Auj. ».
3. `lien-whatsapp` rend 403 au responsable : « Donner des nouvelles » et « Relancer l'acompte » lui afficheront ce refus.
4. La synthèse ne sert pas les conflits ; les servir éviterait les 2 lectures du planning.
5. `a_deplacer` marque aussi la pose déjà commencée.

**À juger à l'écran** : le détail déplié, la ligne de conflit et le défilement avec les données de la pile.

## Verdict 3 du relecteur neuf (24/12, PROCHE)

Fusion de `origin/dev-l5-chantiers-lot3` (92d11988ca), sans rebase. Tout le code est dans le commit 2a8cb548f9. CI rouge des dates : déjà corrigée (481851f0b0), `check_date_jour_utc` OK après la fusion.

| Écart | Sort | Ce que fait l'écran |
|---|---|---|
| (1) Échap et retour d'une fiche | **OUVERT, fichier de la lane « chantiers »** | Partie émettrice faite : chaque lien vers une fiche porte `state.retour = '/chantiers/aujourdhui'`. Personne ne le lit : voir « À faire ailleurs », 1. |
| (2) Villa Idrissi en dernier | fermé | L'ordre est celui du serveur ; pose du jour sans équipe en tête, point rouge, bouton doré. L'argent prend la place de sa première ligne servie ; les conflits lus seulement au planning viennent après les retards. |
| (3) un conflit, deux lignes | fermé | Une ligne par identité (jour + interventions en cause), même si la journée et le planning le donnent tous les deux. |
| (4) « Relancer » un acompte non facturé | fermé | « Demander l'acompte » par défaut, « Relancer l'acompte » s'il est facturé. La synthèse ne sert pas cet état : il est lu dans `argent/` au dépliage (1 lecture par acompte). Lecture refusée : « Demander ». |
| (5) recherche ERP vide | fermé sans la palette | Les résultats de tout l'ERP s'affichent sous le champ, avec le texte déjà tapé (même recherche et mêmes droits que la barre du haut). |
| (6) « Choisir l'équipe de pose » | renommé | « Choisir le technicien » : le dialogue s'ouvre à la date du jour, mais n'offre aucun choix d'équipe. |
| (7) « Fixer la réception » | renommé | « Faire la réception ». |
| (8) « Voir l'argent » | renommé | « Ouvrir la fiche » : la fiche n'a pas de lien direct vers son bloc argent. |
| (11) hauteur des cartes | fermé (page statique) | 127 et 111 px. « 5 points à faire » n'est plus répété sous la check-list. |
| (12) carte « en route » | fermé | Ni barre ni compteurs avant l'arrivée ; seulement « Client prévenu » et ce qui reste à faire. |
| (13) majuscule | fermé | « pose, jour 2 sur 4 » ; un sigle comme SAV reste. |
| (14) « Auj. » | fermé | Les 7 jours commencent demain. |
| (15) tuiles vides | fermé | Équipes : qui ne sort pas et pourquoi. Prêts : ce qui peut manquer, ou « Aucun chantier à poser ». |
| (16) pied « Rien d'autre » | fermé | Il revient même avec un conflit listé. Il reste tu si le planning n'est pas lu, si une pose « à déplacer » n'a pas de ligne, si un client doit confirmer sa pose, ou si l'argent dû n'a pas pu être totalisé. |
| (17) titre de dialogue | fermé en CSS | Cause : `.safe-top` ramenait la marge haute à 0. Marge de 20 px rendue. |

**À faire ailleurs :**
1. `InstallationsPage.jsx` (lane « chantiers ») : lire `useLocation().state?.retour` à l'ouverture ; `onClose` y navigue s'il existe, sinon garde `clearDeepLink()`. La flèche de la fiche passe déjà par `fermer`, donc elle suivra.
2. Dialogue « Planifier la pose » (`PlanificationPage.jsx`) : aucun choix d'équipe, alors que le serveur et la fiche disent « Choisir l'équipe de pose ».
3. Écarts 9 et 10 du verdict, sans ligne ici : pose « (à déplacer) » hors conflit, pose qui attend la réponse du client. Une ligne servie dans `a_regler` les réglerait.
4. Serveur : dire si une tranche est facturée (éviterait les lectures de `argent/`) ; `client_prevenu_a` toujours vide.

**Contrôles.** `features/installations`, `pages/installations` et `providers` : 1274 tests passés ; eslint 0 ; gardes de dates, propriété, API, doublons, routes, page 1 : OK.

**À juger à l'écran** : tout, car seule une page STATIQUE a été mesurée (exemple du contrat, coque réelle, 1440 × 900 : page de 900 px, listes qui défilent). En particulier le titre des dialogues, la recherche ERP et le bouton de l'acompte facturé, jamais vus sur la pile réelle.

### Après le pli avec srv-syntheses (24/12) : un test rouge, pas une répétition

- **Cause** : le serveur ne redit plus le conflit dans la ligne du matériel (« 2 articles manquent. »). La 6e ligne vue par le test était la seule à dire le conflit ; la retirer l'aurait caché. Le code de l'écran n'a pas changé.
- **Test** : attente inchangée, l'ancien texte est posé dans le test. Nouveau test : le conflit a exactement une ligne, qu'il vienne du planning seul ou aussi de la journée.
- **Non traité, nouveaux genres servis** (`pose_a_deplacer`, `pose_a_confirmer`) : ils s'affichent dans l'ordre servi, mais « Rien d'autre » reste tu même quand ils ont leur ligne, leur point est jaune, et « Confirmer la pose avec … » ouvre la fiche au lieu du message WhatsApp.

## Verdict 4 du relecteur neuf (24/12, PROCHE)

Fusion de `origin/dev-l5-chantiers-lot3` (ae2cef46ef), sans rebase. Code : commit 7ff5c21304. Pile relue : 5f8ff3793f, donc avant plusieurs correctifs déjà pliés.

| Écart | Sort | Ce que fait l'écran |
|---|---|---|
| AU4-1 Admin Ventes refusé | déjà corrigé par la session transverse (99e7e9a1c4), après la tête relue | La garde n'est pas dans mes fichiers. `moduleGating.test.js` : Admin Ventes admis sur `/chantiers/aujourdhui` et `/planification`. |
| AU4-2 numéro du client | **OUVERT, serveur** | Première version retirée : l'écran fabriquait le lien avec le numéro de la fiche, ce que `check_garde_contact.py` interdit. L'écran n'ouvre que le lien servi, dit « Ce chantier n'a pas de numéro de contact de site » et affiche le motif du serveur pour un client opposé. Voir « À faire ailleurs », 1. |
| AU4-3 « pas encore facturées » | fermé | Recharger n'y changerait rien : le serveur compte les étapes dues et non payées, facturées ou non. Le texte dit « pas encore payées » (la maquette dit « facturées »). |
| AU4-4 Coopérative Agdal | corrigé au serveur (6927f6606c), après la tête relue | La ligne dit « Mise en service aujourd'hui » et ouvre le planning. |
| AU4-5 pose sans acompte | fermé pour qui voit les ventes, **reste au serveur** | L'écran absorbait ce fait dans la ligne de l'argent. Il a sa ligne rouge, avec les mots de la carte ; pose d'aujourd'hui : juste après les conflits. Voir « À faire ailleurs », 2. |
| AU4-6 « Voir le détail » | fermé | La ligne dépliée remonte en haut de la liste. |
| AU4-7 pas d'indice de défilement | fermé | Ombre au bord de la liste tant qu'il reste une suite, barre fine. |
| AU4-9 ordre d'urgence | fermé | Lignes rouges avant les ambre, ordre du serveur à l'intérieur. |
| AU4-11 double point | corrigé au serveur (`phrase_finie`), après la tête relue | |
| AU4-12 réception | fermé | « Fixer la réception », comme le serveur et la maquette. Le tour 3 avait demandé l'inverse, car l'écran ouvert fait signer. |
| AU4-13 bouton trop large | fermé | « Confirmer la pose » ; ligne de 83 px. |
| AU4-14 « Tout est à jour » | fermé | x = 1093, comme sur Chantiers. Annule le calage à droite du tour 2. |
| AU4-15 et tour 3 n° 16 | fermé | « Rien d'autre… » revient quand chaque point connu a sa ligne. Tu si le planning n'est pas lu, si l'argent est masqué, ou si `nb_a_regler` dépasse les lignes. |
| AU4-16, AU4-17 | **OUVERTS, autres lanes** | Voir « À faire ailleurs », 3 et 4. |
| Tour 3 n° 8 | fermé | « Facturer sur la fiche » quand c'est cette tranche qui reste à facturer, sinon « Ouvrir la fiche ». |
| Tour 3 n° 12 | **OUVERT, serveur** | `client_prevenu_a` est toujours nul : aucun envoi n'est horodaté. |
| AU4-8, AU4-10 | laissés tels quels | Décision de Reda. |

**AU4-10, la règle de chaque écran.**
- Accueil, « Prêts à poser » (`synthese_chantiers._prets_a_poser`) : chantier pas commencé, avec acompte reçu, matériel complet, dossier réseau en règle, date ET équipe fixées, puis date confirmée par le client.
- Planning, « Prête » (`planning_semaine._a_placer`) : seulement les chantiers SANS date ; `manques_avant_pose` vide, soit matériel, acompte et dossier.
- Un chantier « Prête » au Planning n'a pas de date : il ne peut donc jamais compter dans « Prêts à poser » de l'accueil.

**À faire ailleurs :**
1. Serveur, `whatsapp_client.lien_whatsapp_client` : il ne lit que `contact_site_telephone` ; la fiche (`entete_chantier.client_site`) prend ensuite `client.telephone`. Même repli à poser là : cela règle aussi « Prévenir » du Planning, « Donner des nouvelles » de Matériel et le rappel de la fiche.
2. Serveur synthèses, `_a_regler` : « acompte non reçu » n'est servi que dans `etat` de la ligne `a_encaisser`, donc jamais sans `ventes_voir`, ni pour un chantier sans tranche d'acompte due (sans devis accepté). « Pose datée, dossier réseau non approuvé », rouge sur la carte, n'a de ligne pour personne. Il faut une ligne par chantier que `etape_utile` classe `a_regler` pour ces deux motifs.
3. Lane Matériel, `GesteCommander` (`MaterielChantiers.jsx`) : `ouvrir` lit `getChantiersMateriel` sans rien montrer ; désactiver le bouton et écrire « Préparation… » pendant la lecture.
4. Lane Réception, `ReceptionChantier.jsx` : la flèche mène toujours à la fiche et Échap n'est pas écouté. Mes liens transmettent déjà `state.retour = '/chantiers/aujourdhui'`.

**Contrôles.** `features/installations` et `pages/installations` : 1329 tests passés avant le dernier test ajouté, puis ceux de l'écran rejoués ; eslint 0 ; gardes de dates, propriété, API, doublons, routes, page 1 : OK.

**À juger à l'écran** : page STATIQUE seulement (1440 × 900 : page de 900 px, 9 lignes, liste qui défile). Jamais vus sur la pile réelle : le détail déplié et la ligne d'Omar Tazi.

## Verdict 5 du relecteur neuf (24/12, PROCHE)

Pile relue : 5ff2fc0376. Le fichier `verdicts-5/Aujourdhui.md` n'était pas encore poussé : travail fait sur le résumé de l'orchestrateur. Un commit par point.

| Écart | Sort | Ce que fait l'écran |
|---|---|---|
| AU4-2 | écran fermé, **numéro : serveur** | Plus aucun lien sans destinataire. Lien nul, lien sans numéro ou refus 409 : le motif prend la place du bouton, après l'appui. Motif servi (`motif`) d'abord, sinon « WhatsApp indisponible : pas de contact de site sur ce chantier. » Une panne garde le bouton et dit l'erreur. Bouton sur une ligne de texte, 44 px. |
| AU4-8 | fermé | « dont 9 à l'heure, 3 à régler et 1 en retard » : les trois parts servies (`a_l_heure`, `nb_a_regler`, `en_retard`). |
| AU4-10 | **serveur** | Voir ci-dessous. |
| AU4-16 | fermé (`MaterielChantiers.jsx`) | Dès l'appui : bouton inactif, « Préparation… ». |
| AU4-17 | fermé (`ReceptionChantier.jsx`) | Flèche et Échap suivent `state.retour` (écran du module seulement), à défaut la fiche. Échap ne quitte ni un dialogue ni un champ. |
| AU5-1 | cause trouvée par lecture du code, fermé (`PlanificationPage.jsx`, `installationsApi.js`) | Le Planning s'ouvre puis lit `equipes/`, que le serveur refuse vraiment à l'Admin Ventes (`EquipeViewSet` : `LectureDuModule`, sans octroi). Le bandeau global montrait ce refus ; l'écran sait s'en passer, il ne le montre plus. |
| AU5-2 | fermé | Sans bouton servi : « Ouvrir la fiche » (client à confirmer), « Ouvrir le planning » (sans équipe, à déplacer). |
| AU5-3 | fermé | Acompte et matériel du même chantier : une ligne, deux boutons, les articles manquants dits une fois. Un conflit garde sa ligne. |
| AU5-4 | fermé | À partir de quatre cartes, elles se resserrent : cinq tiennent dans 463 px. |

**AU4-10 : le serveur sert deux valeurs, le Planning a raison.**
- Accueil : `synthese.prets_a_poser.nombre` (`synthese_chantiers._prets_a_poser`) exige aussi la date, l'équipe et la confirmation du client.
- Planning : `a_placer[].prete` (`planning_semaine._a_placer`) = `manques_avant_pose` vide : acompte, matériel, dossier.
- La maquette de l'accueil écrit « Villa Idrissi : matériel complet, acompte reçu, date à fixer » : un chantier SANS date y est prêt. L'exemple du contrat aussi.
- À faire : `_prets_a_poser` retient les chantiers pas commencés dont `manques_avant_pose` est vide, et `resume` dit ce qui reste. `filtres.prets_a_poser` (écran Chantiers) suit, car il vient de la même liste. L'écran n'a rien à changer pour le nombre.
- Pas contourné ici : lire le Planning depuis l'accueil laisserait le filtre de Chantiers sur l'autre nombre.

**Fichiers d'autres lanes touchés**, à la demande de l'orchestrateur, un commit chacun : `MaterielChantiers.jsx` (AU4-16), `ReceptionChantier.jsx` (AU4-17), `PlanificationPage.jsx` et `installationsApi.js` (AU5-1).

**À juger à l'écran** : mesures sur page STATIQUE (1440 × 900). Rien n'a été rejoué sur la pile réelle.

## Verdict 6 du relecteur neuf (24/12, PROCHE, aucun majeur)

Pile relue : 3d3e6c5a89. `verdicts-6/Aujourdhui.md` pas encore poussé : travail fait sur le résumé de l'orchestrateur. Un commit par point.

| Écart | Cause | Écran |
|---|---|---|
| AU6-1 | **serveur** | Prêt : toute ligne servie avec `etat.niveau` = `a_regler` est rouge et passe avant les ambre ; le genre `dossier` sans bouton mène à la fiche. La ligne n'apparaîtra qu'une fois servie. |
| AU6-2 | **serveur** (jours manquants), écran (consigne) | Le technicien ne lit plus ni ligne « à déplacer », ni « (à déplacer) » dans sa semaine. Conflits et absences restent dits. |
| AU4-10 | **serveur** | Test du cas ajouté sur la forme attendue. Rien n'est additionné ici : le filtre de Chantiers lit la même liste et resterait sur l'autre nombre. |
| AU6-3 | écran, fermé | L'écran lit `lien-whatsapp/` à l'affichage : en cas de 409, bouton inactif d'entrée et motif servi dessous (« Contact refusé : … »). Même chose sans numéro. |
| AU6-4 | écran, fermé | « 6 à poser, aucun n'a tout : acompte, matériel, dossier réseau, date et équipe, accord du client ». Le nombre de points par chantier n'est pas servi : la phrase ne compte pas. |
| Arrivée passée | écran, fermé | Heure dépassée à la lecture de la page : « arrivée prévue à 09:00 ». |
| Date vide de « Replanifier » | écran, fermé | Le dialogue s'ouvre sur la journée de pose à venir affichée dans la semaine. Un retard sans journée à venir garde le champ vide : la date est à choisir, aucune n'est inventée. |

**À router au serveur, `apps/installations/synthese_chantiers.py`**

1. **AU6-1, `_a_regler`** : il ne connaît que retard, manque, réception, argent et client sans nouvelle. Un chantier que la carte dit `a_regler` pour son dossier réseau est compté dans `nb_a_regler`, mais n'a pas de ligne. Règle à tenir : tout chantier dont le niveau (`niveaux_des_chantiers`) est `a_regler` a au moins une ligne. Ligne attendue : `genre` `dossier`, `detail` et `etat` {niveau, libelle} avec les mots de `etape_utile`, `bouton` « Ouvrir la fiche », `geste` `voir_fiche` (l'écran connaît ces deux clés). Exemple à ajouter au contrat.
2. **AU6-2, `aujourdhui()`** : `interventions` vient de `scoper_interventions` sur les chantiers de la portée ; `planifiees` vient de `qui_sort` avec `_miennes`, la lecture du Planning. Seule la première alimente `sur_le_terrain` et `jours` : le membre d'une équipe qui n'est pas le technicien désigné n'y voit pas ses poses. Les deux sections doivent partir de `planifiees`. Les tests à écrire : Omar Tazi aujourd'hui, Riad Fassi samedi et dimanche pour Hamza.
3. **AU4-10, `_prets_a_poser` et `synthese()`** : le verdict `a_dater` (complet, sans date) sort dans `prets_a_dater`, à part. Il doit entrer dans `prets_a_poser` (`nombre`, `chantiers`), et `filtres.prets_a_poser` suivre. Le Planning dit déjà « Prête » par le même verdict.

**Coût de AU6-3** : une lecture de plus par bouton WhatsApp affiché. Un motif servi sur la ligne d'`a_regler` l'éviterait.

**À juger à l'écran** : mesures sur page STATIQUE (1440 × 900). Rien n'a été rejoué sur la pile réelle.

## Verdict 7 du relecteur neuf (24/12, PROCHE, aucun majeur)

Pile relue : ff56ad77f1. `verdicts-7/Aujourdhui.md` pas encore poussé : travail fait sur le résumé de l'orchestrateur. Un commit par point.

| Écart | Cause | Écran |
|---|---|---|
| AU6-1 | **serveur** | La liste n'est pas coupée à l'écran : les deux lignes ne sont pas servies. En attendant, « + 2 autres chantiers à régler » et « Voir les chantiers », depuis `synthese.nb_a_regler`. Disparaît dès que les lignes sont servies. |
| AU6-2 | **serveur** | Rien à faire ici : les lignes manquent dans `jours` et `sur_le_terrain`. |
| AU5-1 | écran, fermé | Le Planning lisait `interventions/?installation=` pour proposer un remède aux conflits, geste réservé à qui planifie. Sans ce droit, il ne lit plus. Le 403 du serveur est normal, aucun octroi à ajouter. |
| AU7-1 | écran, fermé | « Karim : rentrée ». Noms sans « Équipe » : deux lignes. |
| AU6-3, AU7-2 | écran, fermé | « Vérification… », bouton inactif, tant que le contact et la facturation ne sont pas connus ; puis le bon libellé d'emblée. |
| AU7-3 | écran, fermé | « En route · attendue depuis 09:00 », ou « Prévue à 09:00, pas encore partie ». |
| AU4-10 | écran, fermé sur l'accueil | Réunion des deux listes servies `prets_a_poser` et `prets_a_dater` (même verdict que « Prête » au Planning), chaque chantier une fois. |
| Pieds de tuile | écran, fermé | Deux lignes (page statique). |

**À router au serveur**, route `GET /api/django/installations/chantiers/aujourdhui/`, `synthese_chantiers.py` :
1. AU6-1 : clé `a_regler[]`, fonction `_a_regler`. Tout chantier compté dans `synthese.nb_a_regler` doit y avoir une ligne (genre `dossier` pour Bennani et Idrissi).
2. AU6-2 : clés `sur_le_terrain[]` et `jours[].lignes[]`. Partir de `planifiees` (`qui_sort` avec `_miennes`), pas de `scoper_interventions` seul.
3. AU4-10, filtre de l'écran Chantiers : `synthese.prets_a_poser` et `synthese.filtres.prets_a_poser` ne comptent pas les complets sans date. L'accueil les compte déjà ; le filtre dira un nombre plus bas tant que le serveur ne les réunit pas.
4. AU6-3 : le motif du contact servi sur la ligne (`a_regler[]`) supprimerait la lecture par bouton, donc l'attente « Vérification… ».

**Fichiers d'une autre lane touchés** (AU5-1) : `PlanificationPage.jsx` et `installationsApi.js`.

**À juger à l'écran** : mesures sur page STATIQUE (1440 × 900). Rien n'a été rejoué sur la pile réelle.

### Suite du verdict 7 (24/12 après-midi) : verdict complet lu, contrat serveur eb591079cd suivi

Les corrections ci-dessus étaient poussées à 1d91bb2713 et déjà fusionnées dans `dev-l5-chantiers-lot3`. Le serveur a ensuite servi de nouvelles clés ; l'écran les suit, un commit par point :
- **AU6-1** : ligne `acompte_attendu` avec sa phrase et « Demander l'acompte », sinon « Ouvrir la fiche ». La ligne `dossier` demandée plus haut n'existe pas : le dossier réseau ne met plus un chantier « à régler ». « + N autres » ne sort plus que si le serveur compte plus qu'il ne liste.
- **AU7-1, AU7-3** : états `rentre` et `terminee` et mots `etat_libelle` du serveur (« attendue à 09:00, pas d'arrivée notée »).
- **AU4-10** : « Villa Idrissi : prêt, dossier réseau non approuvé » ; ce dossier n'est plus cité parmi ce qui manque pour être prêt.

**Reste au serveur, AU6-2** : `sur_le_terrain[]` et `jours[]` partent encore de `scoper_interventions`, pas de `planifiees`.

CHOIX : acompte attendu sans tranche servie : le message dit « Demander », sans montant, jamais « Relancer ».
CHOIX : pas de sous-agents, tous les points étant dans le même fichier.

## Verdict 9 du relecteur neuf (24/12, PROCHE, aucun majeur) : six mineurs

Pile relue : a564847dcd. `verdicts-9/Aujourdhui.md` n'est pas encore poussé : travail fait sur le résumé de l'orchestrateur.

| Point | Fait |
|---|---|
| 1. « Donner des nouvelles » de l'Admin Ventes | Sans le droit d'écrire au client, le bouton dit « Ouvrir la fiche ». |
| 2. « Villa Opposée » | Dans « Voir le détail », 65 px comme les autres lignes. Motif sur une ligne tronquée, entier en `title` ; entier à l'écran sur téléphone. |
| 3. Une personne seule | `nb_poseurs` nul : « Pas encore en route », « De retour au dépôt ». Une équipe garde « Pas encore partie ». |
| 4. « jour 1 sur 1 » | Insécable. |
| 5. État d'« Équipe Youssef » | Une ligne, sous le chantier, dès que le texte dépasse 30 caractères. |
| 6. Dialogue de Kasbah | **NON FERMÉ** : le code est dans `PlanificationPage.jsx`, fichier de la session Planning. Mon changement est retiré, voir en tête de ce rapport. |

CHOIX (1) : aucun écran n'offre ce geste à l'Admin Ventes, le serveur le lui refuse aussi. La ligne garde donc un accès, sous un nom vrai.
CHOIX (3) : le genre d'une personne n'est pas servi, d'où des mots neutres plutôt que « parti ». Les mots `etat_libelle` du serveur (« attendu », « rentré ») restent tels quels.

**« Commander les manques », 20,5 s puis 2,4 s** : pas de cascade au clic, UN seul appel, `GET installations/chantiers/materiel/`, qui calcule le matériel de TOUS les chantiers pour n'en garder qu'un. Mais Aujourd'hui lance déjà ses lectures par bouton (`argent` et `lien-whatsapp`), une par étape une fois « Voir le détail » ouvert : le clic peut attendre derrière elles. La part de chaque cause n'est PAS mesurée ici (pas de pile). Remèdes possibles, au serveur : un filtre par chantier sur cette route ; servir le motif du contact et l'état de facturation avec la liste.


**À juger à l'écran** : mesures sur page STATIQUE (1440 × 900), rien rejoué sur la pile réelle.
