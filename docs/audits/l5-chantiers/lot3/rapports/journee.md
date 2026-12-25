# Chantiers L5, lot 3 — rapport du lot `journee` (Ma journée, téléphone 390×844)

## Points ouverts (à inscrire au plan)

- Serveur : `GET /api/django/parametres/` sert à tout rôle interne, Technicien compris, `prix_cible_kwc_defaut`, `remise_max_pct`, `discount_approval_threshold`, `bande_prix_kwc_ci`, `commission_mode`, `commission_valeur` (lu dans le code, pas rejoué) ; `parametres/tarification/` a la même ouverture.
- Serveur : `demain.a_charger[]` de `ma-tournee` ne sert ni `unite` ni `etat` ; si la liste Matériel ne se lit pas, un article au mètre dont le nom ne dit pas « (au mètre) » reste sans unité.
- Serveur : `demain` de `ma-tournee` ne lit que `technicien=` ; une sortie confiée à l'équipe seule n'apparaît pas dans « Ensuite ».
- Serveur : aucune donnée ne porte l'heure de départ prévue du dépôt ; la ligne reste omise tant qu'elle n'existe pas (ACHT1515).
- Texte de tâche : ACHT1517 dit « sans donnée, la ligne est omise » ; l'écran garde « prendre la photo » et « à renseigner ».
- Réseau : si le téléphone se croit en ligne et qu'aucune lecture de la page n'a encore échoué, un appel du cadre de l'ERP peut lever « Connexion perdue ».
- Interventions hors ligne, jamais ouverte : en-tête de l'ERP et bandeau orange, au lieu de l'habillage de « Ma journée ».
- Deux arrêts et deux chantiers demain : le bas de la carte « Ensuite » demande de défiler ; « Voir la liste » est visible sans défiler.
- Question à Reda : les positions GPS en attente du technicien précédent partent sous la session du suivant sur un téléphone partagé.
- Question à Reda : garder ou retirer la mention « Suivi actif ».
- Non vérifié ici : vraie pile, vrai téléphone, essais de bout en bout, tests serveur.

Branche `lane/l5ch3-journee`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb). Tâches ACHT1341, ACHT1342, ACHT1521.
Contrôles finaux (24/12, après le dernier commit) : `npx vitest run src/pages/interventions/ src/features/installations/terrain src/features/installations/TourneeStops.test.jsx src/features/installations/TourneeStopsDedup.test.mjs` → `Test Files 7 passed (7)`, `Tests 107 passed (107)` ; `npx eslint` sur mes six fichiers et le test → code de sortie 0, aucune ligne ; `python scripts/check_ownership.py` → `OK — 20591 fichiers`. `check_forme_code.py --base origin/main` : NON LANCÉ utilement (« clone superficiel : garde inopérante ») ; `MaJourneePage.jsx` fait 1 277 lignes (< 2 000).

| Écart | Sort | Commit | Preuve (test de `MaJourneePage.test.jsx`, rouge avant / vert après) |
|---|---|---|---|
| 1 débordement | fermé, **à juger à l'écran** | a8b3c3fc05 | « ACHT1342 — sur téléphone… » et « lot 3, écart 1 — feuille… » : 2 rouges sans le correctif, 34 verts avec |
| 2 libellé de la carte | fermé | aaaf4f5ad1 | « compteurs du contrat… » : rouge puis 34 verts |
| 3 ligne « Check-list » | fermé | 6dd1ef8dba + 95dff71532 | rouge puis 34 verts |
| 4 ligne « Demain … » | fermé, **à juger à l'écran** | 1cfdc135ee | rouge puis 34 verts |
| 5 R5-3 (ACHT1521) | fermé | 83be6c7fb9 | bloc « ACHT1521 (R5-3) » : 5 rouges puis 39 verts |
| 6 « Voir la liste », départ du dépôt | lien fermé ; départ **gardé omis** | 8db24f441b | « lot 3, écart 6… » : rouge puis 44 verts |
| 7 « Appeler le client » | fermé côté écran (ACHT1516) ; reste = données semées (b) | e34cfab10d | bloc « ACHT1516 — contact du site » : 4 tests, 43 verts |
| vus en plus (filets, lien bleu) | fermés, **à juger à l'écran** | 21d8b957e6 | « lot 3 — feuille : filet des listes… » |

- Écart 1 : au téléphone le pli « Carte et liste du jour » n'est plus dans le premier écran ; il s'ouvre par « Plus » → « Carte et liste du jour », sous le chantier (rien retiré ; au bureau il reste en place). La puce de suivi GPS passe dans le rang du titre « Ensuite » (toujours visible, figé 14). Hauteurs de ligne de la carte reprises de la maquette. Calcul (non mesuré) : 836 px pour 844, carte 212 px avec ses deux boutons.
- Écart 2 : « Check-list · 2 cochés aujourd'hui » (une ligne, coupe par « … » en dernier recours). Pas « Check-list du jour » comme la maquette : le chiffre est celui du chantier (NEUF-B, un seul chiffre par valeur).
- Écart 4 : « Demain mercredi 23 · Usine Atlas Plast, jour 4 » ; seul le nom se coupe, le texte entier (« jour 4 sur 4 ») reste dans l'info-bulle. Forme courte « jour N » = celle de la maquette.
- Écart 5 : `etatJournee(stop)` lit comme `FinDeJournee.jsx` : terminée, ou retour au dépôt noté un jour intermédiaire → pastille « Journée terminée » + heure du retour, plus de bouton or (au téléphone, accès neutre « Voir le bilan du jour ») ; retour noté mais intervention pas terminée (dernier jour, refus serveur) → « Retour au dépôt noté », jamais « Journée terminée ». Un arrêt fini cède la place à l'arrêt suivant.
- Écart 6 : `demain.heure_depart_depot` reste `null` par contrat (ACHT1515, commit 99f54bc42f de `srv-terrain` : aucune donnée ne porte une heure prévue) → la ligne reste omise, l'écran l'affiche dès qu'elle est servie (test existant). Le lien « Voir la liste » (vers `/chantiers/materiel`) est maintenant là même sans préparation.
- Écart 7 : la clé `contact_site` {nom, telephone, peut_appeler, motif} est lue ; refus de contact = phrase du serveur, aucun numéro ; contact sans téléphone = « à renseigner ». « 3 à envoyer », 0 photo, 100 sur 222 : données semées, rien à faire à l'écran. Mes tests reprennent la forme du contrat à la main : le `ma_tournee_journee.json` de ma branche n'a pas encore ces clés (fichier du lot `srv-terrain`).

Lecteurs trouvés. État « journée finie » : pastille, ligne « depuis », bouton or, choix de l'arrêt courant (`MaJourneePage.jsx`) → tous corrigés ; `sessionGps` (même fichier) et `GpsTrackingToggle.jsx` (pas à moi) lisent encore le seul statut : changés depuis (voir « Complément »). `FinDeJournee.jsx` : source de la règle, pas à moi. `TourneeStops*`, `BarreJournee`, `ManqueMateriel` : aucun lecteur. Téléphone du site : carte du haut et liste du pli (`MaJourneePage.jsx`), tous deux passés à `contactSite()`. Libellé « Check-list du chantier » : `InterventionFieldExecution.jsx` (message d'erreur, autre sens) et `FinDeJournee.test.jsx` (négation), inchangés ; aucun e2e ne le lit. Pli : l'aide de test `ouvrirFiche.aide.js` (bureau) reste valable.

Pas fait, et pourquoi. (1) Suivi GPS après un retour au dépôt : fait depuis, voir « Complément » en fin de rapport. (2) Picto de « Il me manque du matériel » (boîte + point d'exclamation dans la maquette, `PackageX` ici) et hauteur de la puce d'envoi (44 px maquette, 48 px ici, règle des cibles) : gardés. (3) « Photo rapide » et la liste des autres arrêts du pli proposent encore d'ouvrir un arrêt fini : comportement voulu (rien n'est retiré).

À juger à l'écran : tout tient en 844 px sans défiler, états « Maintenant » (avec la puce GPS dans le rang « Ensuite ») et « Journée terminée » ; « Il me manque du matériel » entièrement au-dessus du pied ; les trois libellés sur une ligne ; filets à 64 px ; ouverture du pli depuis « Plus » (défilement jusqu'à lui).
Fichiers partagés touchés : aucun. Aucun fichier hors de mon brief, sauf `GpsTrackingToggle.jsx` et son test, ouverts ensuite par l'orchestrateur (« Complément »).

## Complément — la journée finie arrête le suivi GPS (ACHT1521, commit 490be64e44)
Demandé par l'orchestrateur, après fusion `--no-ff` de `origin/dev-l5-chantiers-lot3` (f63f1df444, sans conflit).
- Journée finie : plus aucun relevé (`watchPosition` coupé), puce neutre « Suivi arrêté · journée terminée ». Les positions prises AVANT la fin et gardées hors ligne partent encore au retour du réseau, comme à toute fermeture de session.
- Lendemain : un nouvel arrêt sans retour est suivi comme avant ; le MÊME arrêt repris (départ postérieur au retour noté) l'est aussi. Un premier arrêt fini, resté « Sur site », ne prend plus la place de l'arrêt suivant.
- Règle : `GpsTrackingToggle` reçoit `journeeFinie` et ne recopie rien ; la page l'obtient de `etatJournee` (déjà là). RESTE : `FinDeJournee.jsx` (lot `toit-photos`) écrit encore la même règle en ligne ; la source unique demande qu'il importe `etatJournee`, fichier non ouvert pour moi.
- Contrôles : `npx vitest run` sur `pages/interventions` → 83 verts, sur `terrain`, `GpsTrackingToggle`, `TourneeStops*` → 58 verts ; eslint 0. Sans le correctif : 3 rouges (journée finie côté puce, journée finie côté page, second arrêt en route). Les deux tests « lendemain » et celui du tampon hors ligne étaient déjà verts : ils gardent le comportement existant.

Lecteurs de `sessionGps` : tous dans `MaJourneePage.jsx` (choix de l'arrêt courant ; montage de la puce), corrigés ou vérifiés.
Lecteurs du statut « sur site », écran : `GpsTrackingToggle.jsx` (session ouverte, haute précision) corrigé ; `MaJourneePage.jsx` (dérivation du statut, « Sur site depuis », `sessionGps`, prochaine action de la fiche) ; `statuses.js` (libellés) ; `AujourdhuiChantiers.jsx` (statut d'équipe servi, qui connaît « rentré »). `TicketClotureWizard.jsx` : autre sens (canal SAV). Serveur : `gps_tracking_service.py` (`interruptions_suivi`, périmètre), `views/gps_tracking.py` (relevé accepté ou 409), `synthese_chantiers.py` (lit déjà le retour), `field_sync.py`, `services.py`, `selectors.py`.

À traiter ailleurs :
1. **Fausse alerte au bureau (serveur, lot `srv-terrain`)** : `interruptions_suivi` ne regarde pas `retour_depot_le`. Après un retour un jour intermédiaire, 15 min de silence donnent « Suivi interrompu » au responsable et dans l'en-tête de la fiche, alors que l'arrêt est voulu. Lu dans le code, pas rejoué. À corriger AVANT de livrer ce changement : exclure un retour postérieur au dernier départ.
2. Dernier jour, retour noté mais intervention pas « Terminée » : la règle ne dit pas « finie », donc le suivi continue, comme avant.
3. Retour noté SANS réseau : la page ne le sait qu'après synchronisation ; d'ici là le suivi continue si « Ma journée » est rouverte.
À juger à l'écran : la puce « Suivi arrêté · journée terminée » dans le rang « Ensuite » à 390 px (elle peut passer à la ligne).

## Rejeu P4 n°1 — défauts du lot (24/12)
Après fusion `--no-ff` de `origin/dev-l5-chantiers-lot3`, deux fois, sans conflit. Chaque correctif a au moins un test rouge sur l'ancien code (joué dans un arbre à part), vert après.

| Défaut | Sort | Commit | Preuve |
|---|---|---|---|
| 6 écran coupé | fermé, **mesuré** | 2f54490eb0, f8b5c6a5d1 | 3 tests, un par état (3 rouges avant) ; mesures ci-dessous |
| 9 « Continuer », journée d'Atlas oubliée, mauvaise « Fin de journée » | fermé | d5ea965846, 6e981b3f1c | 4 tests (3 rouges avant ; « jour 2 : Continuer » garde l'existant) |
| 10 liste du jour | fermé ; origine du « 1 » **non trouvée** | 9127ad1ca1 | 1 test (rouge avant) |
| 11 volet rouvert seul | fermé | b72a2319d3 | 3 tests (2 rouges avant ; le 3e garde VX105) |
| 3 réquisition | lien corrigé | b2e153d04a | 3 tests purs, 2 tests de clic (technicien rouge avant) |
| 5 heures | fermé dans mes fichiers | 6d36293d36 | 3 tests, hiver et été, téléphone réglé sur Tokyo (3 rouges avant) |
| 4 « Voir la liste » | rien d'inventé à l'écran ; **écart côté serveur** | aucun | lecture du code, ci-dessous |

**Mesures (6).** Vraie application dans Chromium à 390×844, réponses de l'API simulées : pas la pile réelle, pas un vrai téléphone. `.layout-content` fait 844 pour 844 dans les sept cas.

| État | « Il me manque » | Haut du pied |
|---|---|---|
| GPS accordé ; GPS refusé ; manque envoyé (désignation courte ou de 60 caractères) ; journée finie seule | 650 à 698 | 708 |
| journée finie puis arrêt suivant | 641 à 689 | 699 |
| idem, arrêt suivant avec sa barre de check-list | 650 à 698 | 708 |

Le cas « manque envoyé, désignation courte » a été mesuré avant la dernière retouche de feuille, qui ne touche que l'état « arrêt suivant ». Non mesuré : refus de contact affiché sous la carte, bandeau hors ligne ; chacun ajoute une ligne et peut faire défiler l'écran.

**Ce qui change**
- 6 : la puce GPS tient toujours sur une ligne (`compact`) : « GPS refusé, à autoriser », « Suivi arrêté ». Le libellé entier reste dans l'info-bulle et pour les lecteurs d'écran ; la marche à suivre est dans « Pourquoi ? ». Après l'envoi, la réponse prend la place du bouton, avec « Autre demande » à côté.
- 9 : « Commencer le chantier » tant qu'il n'y a ni départ, ni arrivée, ni statut « En route » ou plus, ni jour de pose précédent. Une ligne « Usine Atlas Plast : journée terminée » mène à son bilan. « Fin de journée » vise le chantier commencé, sinon le dernier fini. **Conséquence** : si rien n'est commencé ni fini, « Fin de journée » n'est plus proposée ici ; elle reste dans « Sur le toit ».
- 10 : tous les arrêts, au rang du repère, et l'arrêt fini dit « Journée terminée ». Le serveur sert Omar (sans GPS) en premier, donc « 2 » est juste pour Atlas. Le code rejoué calculait déjà ce même rang : je n'explique pas le « 1 » de la capture. À revérifier au prochain rejeu. Le titre interne de la carte n'apparaît plus qu'au focus clavier.
- 11 : la fiche d'un arrêt fini n'est plus rouverte ; quitter l'écran oublie la fiche ; un rechargement subi en pleine saisie la rouvre toujours.
- 3 : qui ne peut pas approuver une demande d'achat va à `/chantiers/demandes-achat?da=<id>` ; un approbateur garde `/approbations`.

**Lecteurs**
- Puce GPS : `MaJourneePage.jsx` seul la monte ; `ConsentementGpsBloquant.jsx` n'en reprend que la notice. `e2e/acceptation/chantiers.spec.js` attend « Suivi actif » ou « interrompu » : le libellé entier est toujours dans le texte (e2e non lancé).
- `mj.activeId` : `MaJourneePage.jsx` ; écrit aussi par `adep.spec.js`, `chantiers.spec.js`, `acht2.spec.js` avant un rechargement, cas conservé.
- Rang d'un arrêt : liste du pli et `TourneeStops.helpers.js`, même ordre. L'onglet « Ma tournée » de la planification n'est pas touché.
- `AFaireAujourdhui` : Ma journée, `CockpitHome`, `CommercialHome` (et `EquipeCommercialeHome`) ; seul le lien d'une réquisition change, pour qui ne peut pas l'approuver.
- Titre interne de la carte : `MapView.jsx` (partagé, inchangé) ; masqué seulement dans Ma journée.
- Heures : « depuis », « Retour au dépôt à » et « Mes positions du jour ».

**Hors de mes fichiers**
1. Approbations : l'écran `pages/approbations/ApprobationsPage.jsx` montre encore « Approuver » et « Refuser » à un technicien qui y arrive autrement. Lu dans le code, non rejoué : le serveur refuserait (403, réservé au Responsable ou à l'Admin). « Demandeur — » vient de `apps/reporting/approbations.py`, `_installations_items`, qui sert `demandeur: None` en dur.
2. Demain (4) : « Demain vendredi 25 · Usine Atlas Plast, jour 3 » vient tel quel de `demain` servi par `ma-tournee`. `journee_terrain.demain` lit les interventions du technicien à cette date ; Matériel lit `planning_semaine.sorties_du_jour`. Deux lectures de « qui sort demain » : à unifier côté serveur. De plus, `demain.a_charger` n'exclut pas les prestations, alors que Matériel le fait.
3. Heures : `InterventionFieldExecution.jsx` ligne 938 formate encore à l'heure du téléphone (« Sur le toit », lot `toit-photos`).
4. `features/offlinesync/mobile/` n'est pas à mon lot : ouvert par l'orchestrateur pour ce seul lien.

**Contrôles** : `npx vitest run` (interventions, terrain, puce GPS, `TourneeStops*`, offlinesync, `MapView`) → 202 verts ; `node --test` (offlinesync/mobile, dateLocale) → 24 verts ; eslint 0 ; `check_ownership.py` OK. Non lancés : e2e, tests serveur.

## Verdict du tour 1 (`verdicts-1/TelJournee.md`) — réponses
Trois commits, pas un par défaut : la page, sa feuille et ses tests portent plusieurs défauts à la fois. Travail fait sans sous-agent : les défauts se croisent dans `MaJourneePage.jsx`.

| Point | Sort | Commit |
|---|---|---|
| Forme 1, hors réseau | fermé : le bandeau général est masqué sur cet écran au téléphone, l'en-tête dit « Hors ligne · jeudi 24 décembre », la puce reste « 3 à envoyer ». Un prénom de plus de 10 lettres passe à 18 px. | 2cac8402f4 |
| Forme 2, suivi GPS | contraste fermé (lien bleu, 6,02 calculé). **Place à juger** : la maquette n'a pas cette puce, le figé 14 l'exige visible. Elle passe dans le rang « À faire sur ce chantier », sans hauteur ; « Pourquoi ? » devient une icône, toute la puce est touchable. | 2cac8402f4 |
| Forme 3, « Demain » | fermé : « Demain ven. 25 · Usine Atlas Plast, jour 3 » sur une ligne, nom entier. Un nom plus long passe sur une 2e ligne. | 2cac8402f4 |
| Formes 4 à 6 | fermées : « Check-list du jour » (le compte du jour reste dans l'info-bulle et pour les lecteurs d'écran), pied à 712, bouton doré à 716, barre 780 à 844, pastille 44 px (48 au doigt), dessins de la maquette | 2cac8402f4 |
| G2, check-list hors réseau | fermé : la check-list de chaque chantier du jour est gardée dès que l'écran s'ouvre avec du réseau, même jamais ouverte ; la copie dit son heure. Un refus du serveur (403) reste un refus. | a050de1c73, 2cac8402f4 |
| G3, compteurs | fermé : check-list, photos et séries comptent les saisies en attente (pas celles refusées) ; la tournée est relue après l'envoi | 2cac8402f4 |
| G4, photos | fermé : groupe « Sans emplacement » dans `PhotosPanel`, donc aussi partout où ce panneau est monté | fb6946c49a |
| G5, puce d'envoi | fermé : une feuille dit ce qui attend, et propose d'envoyer s'il y a du réseau | 2cac8402f4 |
| G1, second arrêt du jour | rien changé, comme demandé. À trancher avec Reda. | aucun |

**Défaut trouvé en chemin** : deux écritures simultanées de la copie locale (`readCache.js`) s'effaçaient l'une l'autre ; elles se suivent désormais.

**Mesures**, Chromium à 390×844, API simulée : 844 pour 844 dans les neuf états, dont trois hors réseau ; « Il me manque » finit à 698 au plus, le pied commence à 712. Joué aussi : réseau coupé, check-list ouverte, trois points cochés (9 / 11, 2 restants), réseau rendu : les trois points partent en un envoi, puis « Tout est envoyé » et 9 / 11.

**Preuve par les tests** : sur l'ancien code, 10 tests d'écran et 1 test de la copie locale échouent (dont 2 tests existants mis au nouveau libellé). Après fusion de l'intégration : vitest 2 038 verts, `node --test` 113 verts, eslint 0, `check_ownership.py` et `check_duplicats_litteraux.py` OK.

**Fichiers hors de mon brief**, ouverts par ce verdict : `ChantierChecklist.jsx`, `InterventionFieldExecution.jsx` (groupe « Sans emplacement » seul), `installationsApi.js` (option de `getChecklist`), `readCache.js`, `useFieldOutbox.js` (prévient les autres compteurs après un envoi). Nouveau : `terrain/saisiesEnAttente.js`.

**Lecteurs**
- `ChantierChecklist` : Ma journée et la fiche chantier du bureau, qui gagne la même lecture sans réseau.
- `readCache` : tournée, plan de pose, check-list, préchargement du matin.
- `useFieldOutbox` : puce d'envoi, `OfflineSyncIndicator`, badge d'en-tête, « Sur le toit ».

**Reste, hors de ce lot**
1. Serveur : `demain.heure_depart_depot` et `demain.a_charger` sont nulles, donc pas de « Départ du dépôt à » et « à renseigner ».
2. « Sur le toit » lit sa check-list sans copie : hors réseau elle dit « non chargée ». `readCache.get('checklist', id)` et `saisiesEnAttente.js` sont prêts à y servir.
3. Hors réseau après une relecture, « Demain » devient « à renseigner » : la copie locale ne garde que les arrêts.
4. `DonneesHorsLigneBanner.jsx` donne son heure dans le fuseau du téléphone.

**Non vérifié** : pile réelle, vrai téléphone, e2e, tests serveur.

## Verdict du tour 2 (`verdicts-2/TelJournee.md`) — réponses
Trois commits : 998c618001 (G4), 1bce52e49d (G6, G9), a12c56eec6 (le reste). Fait sans sous-agent : presque tout tient dans `MaJourneePage.jsx` et sa feuille de style.

**Les trois défauts de gravité haute ne sont PAS fermés à l'écran.** Leurs écrans sont dans le brief `toit-photos` (« Sur le toit et Fin de journée »). Ma part est faite : « Ma journée » garde dès son ouverture, par arrêt, ce qu'il faut pour les ouvrir sans réseau. Personne ne lit encore les copies `photos` et `series`.

| Défaut | À corriger par `toit-photos` | Copie prête (`readCache.get(type, id)`) |
|---|---|---|
| G1, photos sans réseau | `InterventionFieldExecution.jsx`, `PhotosPanel` : sans `data`, il rend « Photos indisponibles. » (l. 659) et cache les boutons. L'envoi en file existe déjà (`envoyerPhoto`, `filerPhoto`). | `'photos'`, id de l'intervention : la réponse de `getPhotos` |
| G2, numéros de série sans réseau | `InterventionCapturePanels.jsx`, `SerialsPanel` : `if (echec) return` (l. 283) cache la saisie. La mise en file existe déjà (`withOfflineFallback`). | `'series'`, id de l'intervention : `{ lignes, attendus }` |
| G3, « Continuer » sans réseau | `InterventionFieldExecution.jsx`, `SurLeToitPage` : son `catch` dit « pas dans votre journée » (l. 1280) sans lire la copie. `FinDeJourneePage` montre comment faire. | `'tournee'`, date du jour : la liste des arrêts (existait déjà) |

| Point | Sort |
|---|---|
| G4, photos en double | fermé : mon groupe « Sans emplacement » doublait « Hors créneau », plié par l'autre lot. Le mien est retiré. |
| G5, « Demain » | fermé : « Demain » et « À charger » gardent leur dernière valeur (copie `'demain'`). Au téléphone, l'âge des données passe dans la ligne de la date (« Hors ligne · données de 03:41 », heure du Maroc) : avec « Demain » en plus, le bandeau faisait déborder l'écran de 43 px. |
| G6, or sur blanc | fermé : bleu des liens, rgb(31, 79, 216). Aussi dans la liste « Ma tournée » du bureau (`TourneeStops.jsx`). |
| Message passager | fermé : posé sous l'en-tête, comme sur « Sur le toit ». Il couvre alors quelques secondes le haut de la carte. « Ma journée » n'en émet plus quand sa propre lecture échoue. |
| G7, second arrêt du jour | rien changé, à trancher avec Reda |
| G8, « Mes chantiers » | **pas à moi** : `InstallationsPage.jsx` (lot `chantiers`). La page ne lit aucun filtre dans l'adresse, un lien ne suffit donc pas. Attention : le filtre « Mes chantiers » du serveur ne rend que les chantiers dont la personne est l'installateur responsable, pas ceux où elle est seulement dans l'équipe. |
| G9, feuille GPS | fermé : croix de 48 px, avertissement en texte foncé, l'orange ne reste que sur l'icône |
| G10, heure des vignettes | fermé dans la feuille de « Ma journée », sur deux lignes. Dans « Sur le toit », la vignette (l. 852) reste coupée : `toit-photos`. |
| Forme : positions | fermé : titres à 296 et 516, listes à 322-504 et 542-643, « Il me manque » à 653, comme la maquette |
| Forme : ombre à gauche | fermé sur cet écran. Elle vient du menu fermé (`12-progression-mobile.css`) et reste donc sur les autres écrans du téléphone. |
| Forme : lueur et vert | lueur (87, 76, 60) au point 340,85 pour (87, 76, 61) ; vert repris de la maquette par `oklch(from …)`, avec l'ancienne teinte en repli pour un vieux navigateur |
| Forme : icônes | fermé : presse-papiers, colonnes libres, épingle de 14 px, calendrier simple |
| Forme : « ven. 25 » | fermé tant que l'heure de départ n'est pas servie : date entière, sur deux lignes si besoin. Avec l'heure, il ne reste qu'une ligne : un nom long fait de nouveau abréger le jour. |

**Côté serveur, non corrigé** : `demain.heure_depart_depot` et `demain.a_charger` sont servis vides.

**Mesures**, Chromium 390×844, API simulée : 844 pour 844 dans les neuf états, dont trois hors réseau.

**Tests** : sur l'ancien code, 5 tests échouent. Sur le nouveau, vitest 2 296 verts, `node --test` 93 verts, eslint 0, construction du site réussie, `check_ownership.py` OK. `check_duplicats_litteraux.py` est **rouge**, pas à cause de ce lot : 6 lignes communes à `InterventionCapturePanels.verdict1.test.jsx` et `InterventionCapturePanels.wir210.test.jsx` (`toit-photos`).

**Fichiers hors de mon brief** : `installationsApi.js` (option `config` sur quatre lectures) et `InterventionFieldExecution.jsx` (retrait de mon groupe).

**Coût** : trois lectures de plus par arrêt à la première ouverture. La copie locale garde 30 fiches au total ; au-delà d'environ neuf arrêts par jour, les plus anciennes sortent.

**Non vérifié** : pile réelle, vrai téléphone, e2e, tests serveur.

## Verdict du tour 3 — réponses
`verdicts-3/TelJournee.md` et `preuve-3/TelJournee-*.png` n'étaient pas dans la tête d'intégration au moment du travail : corrigé d'après le message seul. Fait sans sous-agent, les points se partageant les mêmes fichiers.
Commits : 7c0e6f967a (photos), 35deb800de (GPS), cdd9d66a5d (« Mes chantiers », barre du bas).

| Point | Sort |
|---|---|
| T3-J2, rafale perdue | fermé : fermer la feuille (ou changer d'onglet) avant « Envoyer » met les photos dans la file d'envoi, avec leur emplacement et leur rotation, et le dit. Avec réseau, elles partent aussitôt. « Tout effacer » reste la seule façon de les jeter. Reste ouvert : si le navigateur est tué pendant que la rafale est à l'écran, elle est perdue. |
| T3-J3, deux états | fermé : « Hors ligne — rien en attente d'envoi. ». « Connexion rétablie » ne pouvait s'afficher que hors ligne : retiré. |
| Pastille GPS | « GPS à autoriser » ne sort que si le GPS est refusé et une intervention en route ou sur site ; journée finie : plus rien. Forme : un point et trois mots gris, sans l'icône bleue. **Écart au message, à trancher par Reda** : « Suivi actif » reste affiché pendant qu'une position est relevée. La notice que le technicien accepte dit « Un indicateur dans l'application vous le signale pendant le suivi », et le point figé 14 interdit un suivi caché. |
| « Mes chantiers » | fermé, deux cas. Le technicien AVAIT un chantier (capture du tour 2 : « En cours · 1 »), caché à droite des colonnes vides : au téléphone le tableau s'ouvre sur la première étape remplie. S'il n'en a aucun : « Aucun chantier ne vous est confié pour le moment. » et plus de colonnes. « Pour le moment » et non « aujourd'hui » : la liste n'est pas celle du jour. |
| J4, « Pourquoi ? » | fermé : toute la puce est le bouton, 104 × 48 px mesurés |
| J5, conditions GPS | fermé : titre, carte, bouton or et barre de « Ma journée ». Le bouton d'accord reste APRÈS la notice, pas collé en bas : on la parcourt avant d'accepter. Même texte. Vaut aussi pour « Sur le toit » et « Fin de journée ». |
| J6, barre du bas | fermé sur « Mes chantiers » et « Matériel » pour qui a « Ma journée », Directeur compris ; « Plus » s'allume sur Matériel. Les autres écrans du module gardent la barre générale. |
| J7, accord | fermé : photos et actions de la ligne d'envoi |
| T3-J1, second arrêt | pas touché |

**Mesures** (Chromium 390×844, API simulée) : les neuf états de « Ma journée » tiennent en 844 px ; barre à 780-844 sur « Ma journée », conditions GPS, « Mes chantiers » et « Matériel ».

**Tests** : 15 échouent sur l'ancien code et passent sur le nouveau. Suite complète : 2 437 verts, **1 rouge** : `PlanificationPage.test.jsx`, « ACHT1527 · charge lue sur premier_jour / dernier_jour » (« conflit: expected false to be true »). Il échoue aussi sans mes changements, sur la tête d'intégration fusionnée : au lot `planning`. eslint 0, construction du site réussie, `check_ownership.py` et `check_duplicats_litteraux.py` OK.

**Fichiers hors de mon brief**, ouverts par le message : `InterventionFieldExecution.jsx`, `offline/OfflineSyncIndicator.jsx`, `ConsentementGpsBloquant.jsx`, `coque/CoqueChantiers.jsx`, `InstallationsPage.jsx`, `views/KanbanView.jsx`, `63-tous-les-chantiers.css`.

**Vu, pas corrigé** : dans `PhotosPanel`, ouvrir « Rafale » sur un second emplacement avant d'avoir envoyé la première range toutes les photos dans le second.

**Non vérifié** : pile réelle, vrai téléphone, e2e, tests serveur.

**Après le pli de l'intégration (tour 3)** : conflit dans `InterventionFieldExecution.tour2.test.jsx` résolu en gardant les deux blocs (15 tests ici, 13 côté lot, 11 communs, 17 après). `src/features/installations` et `src/pages/interventions` : 814 verts. `src/pages/installations` : 590 verts, le test rouge du Planning signalé plus haut passe désormais.

## Verdict du tour 4 — réponses
D'après `verdicts-4/TelJournee.md`. Fait sans sous-agent, les points se partageant les mêmes fichiers.
Commits : 5c7b2cfd73 (hors ligne), 1d69085088 (Ma journée), 441f437cd5 (Interventions), 5db6ed713d (Bienvenue), 7c4a0b6a62 (Rafale), eaf0bd3846 (barre du bas), 55085afd27 (point figé 14).

| Point | Sort |
|---|---|
| T4-J1, application perdue hors ligne | fermé. **Ce que j'ai trouvé** : les deux liens étaient déjà des navigations internes. La recharge venait de `lib/journalProblemes.js` (`vite:preloadError`) : quand le code d'un écran ne se charge pas, l'application se recharge une fois, utile après un déploiement, destructeur sans réseau. Le défaut touchait donc TOUS les écrans pas encore ouverts (rejoué aussi sur « Interventions »). Corrigé : jamais de recharge hors ligne ; un écran dont le code manque dit « Hors ligne », avec « Revenir » et « Réessayer », et se charge au retour du réseau ; « Mes chantiers » et « Matériel » sont chargés d'avance depuis « Ma journée » et disent eux-mêmes « Hors ligne ». |
| T4-J2, « à renseigner » | fermé : sans préparation, « Ma journée » lit `a_charger` de `chantiers/materiel/` (même jour, même chantier) : ses lignes, « Rien, tout est déjà sorti », ou « Aucun article listé ». Gardé pour la lecture hors ligne. La phrase du verdict (« Rien à charger, tout est déjà sorti du dépôt ») était coupée à 390 px. |
| T4-J3, « Technicien » vide | fermé : nom en texte sur la carte et dans le détail tant que la liste des comptes n'est pas reçue ; menu inchangé pour les autres. |
| T4-J4, second accord GPS | fermé : la tournée lue avant l'accord disait encore « à accepter ». L'accord lu ou donné l'emporte ; la page revient en haut ; le bouton de la carte d'accord fait 44 px. Ma première correction gardait l'accord sous une clé commune au téléphone : voir « Point figé 14 ». |
| T4-J5, prestation proposée | fermé à l'écran, sur l'intitulé (installation, mise en service, pose, transport, livraison, main-d'œuvre, déplacement, étude). **Cause au serveur, pas corrigée** : `field_services._sync_materiel` n'écarte que la catégorie `service` (`_nature_ligne_bom`) ; `materiel_chantiers._est_prestation` lit aussi le rôle déclaré du produit. La préparation devrait appeler la seconde. |
| T4-J6, « Bienvenue » | partiel. Rien n'efface la marque « déjà vu » à la déconnexion, mais elle vit dans le navigateur : un navigateur neuf (celui d'un relecteur) la perd. Corrigé : noté dès l'affichage, plus montré à un compte de plus de 30 jours (règle des visites guidées), « Plus tard » à 44 px. Un compte récent dans un navigateur neuf le reverra : l'éviter demande de le garder au serveur. |
| T4-J7, « Rafale » | fermé : « 2 photos à vérifier » au lieu de « en attente » ; tourner et retirer sous la vignette, 44 × 48 px. Fermé aussi le défaut signalé au tour 3 : chaque photo garde l'emplacement choisi. |
| T4-J8 et T3-J6 | fermés : au chargement de « Mes chantiers », plus d'ancienne barre ; les titres « Chantiers » et « Matériel » sont entiers (74 px), le code « FR » cède sa place, le globe reste. |
| T3-J1, deuxième arrêt | pas touché : décision de Reda |

### Point figé 14 — « jamais de GPS à l'insu » (téléphone partagé)
Le vérificateur avait raison : mon commit 1d69085088 gardait l'accord sous une clé commune. **Une seconde porte existait avant lui** : le champ `gps_consentement` d'une tournée est l'accord du technicien de l'intervention, pas de la personne connectée, et la copie hors ligne de la tournée est commune au téléphone. Sans réseau, B ouvrait la tournée de A et était suivi.
- Seul `mon-consentement`, ou un accord gardé au nom du compte, ouvre le suivi. La tournée ne suffit plus.
- L'accord gardé (`taqinor.gps-accord.<compte>`) est vidé à chaque déconnexion, par `session-bridge.js`, même si « Ma journée » n'a pas été ouverte.
- Tant que le serveur n'a pas répondu : aucun relevé. S'il ne répond pas et que rien n'est gardé au nom du compte : une carte dit que les conditions n'ont pas pu être chargées et que la position n'est pas relevée, avec « Réessayer ». Le TEXTE de la notice vient du serveur : il ne s'affiche en entier qu'à sa réponse (bouton, ou retour du réseau).
- Dans cet état rare, la carte pousse l'écran : il dépasse 844 px et défile.
- Six essais échouent sur l'ancien code. Au navigateur, position autorisée et `mon-consentement` en panne : 0 suivi, 0 envoi.

**Pas corrigé, à trancher** (existait avant) : (1) les positions de A restées en attente sur le téléphone (`gps-tampon-<intervention>`) partent à l'ouverture suivante, même si c'est B qui est connecté : les vider à la déconnexion perdrait des relevés de A ; (2) les copies hors ligne de A (tournée, photos, check-list) restent lisibles par B.

**Essai ACHT1521 instable** : il lisait `watchPosition` dès l'affichage de la puce, alors que React lance l'effet juste après. Reproduit : 1 échec sur 150 sous charge (« 0 appel »). Il attend maintenant l'effet, date figée et stockage vidé.

**Trois passages de suite** (`src/pages/interventions src/features/installations`) : 908 verts, 908 verts, 908 verts, 0 rouge, après fusion de l'intégration. Autres dossiers touchés (composants, routeur, session, chantiers, hors ligne) : 1 389 verts ; `node --test` : 4 741 verts ; eslint, `check_ownership.py`, `check_duplicats_litteraux.py` : OK.

**Mesures** (site construit, Chromium 390×844, API simulée, réseau coupé, sans service worker). Avant : « Mes chantiers », « Voir la liste » et « Interventions » finissent sur `chrome-error://`. Après : les trois restent dans l'application, et la liste arrive seule au retour du réseau. « Ma journée » tient en 844 px, bouton or 716-772, barre 780-844.

**Tests** : 21 essais échouent sur l'ancien code et passent sur le nouveau.

**Fichiers hors de mon brief** : `RouteErrorBoundary.jsx`, `EcranHorsLigne.jsx` (neuf), `PageErreurChargement.jsx`, `lib/journalProblemes.js`, `router/prefetchMap.js`, `MaterielChantiers.jsx`, `65-materiel.css`, `installationsApi.js`, `InterventionsPage.jsx`, `WelcomeMoment.jsx`, `InterventionFieldExecution.jsx`, `BottomTabBar.jsx`, `CoqueChantiers.jsx`, `providers/session-bridge.js`. Les trois premiers et `journalProblemes.js` servent toute l'application.

**Reste possible** : si le téléphone se dit connecté alors que rien ne répond, et avant que le bandeau « Hors ligne » l'ait vu, la recharge peut encore partir.

**Non vérifié** : pile réelle, vrai téléphone, service worker de production, e2e, tests serveur.

## Verdict du tour 5 — réponses
`verdicts-5/TelJournee.md` n'était pas dans la tête d'intégration : corrigé d'après le message seul.
Commits : 8410847bed et 480b4a3ead (« Ensuite », « À charger » : à prendre ensemble, le premier ne tient pas seul), 9c90b9c7f7 (ouverture), 39905555a9 (titres), 1c5c762d94 (accord), 753438ea08 (essais).

| Point | Sort |
|---|---|
| T3-J1, deuxième arrêt | fermé : « Aujourd'hui · Omar Tazi » avant « Demain … », même ligne que la maquette, une par arrêt ; ordre de l'heure promise (`fenetre_debut`), puis les arrêts sans heure dans l'ordre de la tournée. Ni annulé ni fini. **À savoir** : chaque arrêt ajoute 53 px. Un arrêt : 844 px, inchangé. Deux arrêts : 896 px, l'écran défile et « Il me manque du matériel » passe en partie sous le bouton or. |
| T5-J1, attente | fermé : « Chargement… » pendant la lecture ; lecture impossible : « Liste non chargée » ; « à renseigner » seulement si l'écran Matériel, lu, n'a rien pour demain. |
| T5-J1, « tout est déjà sorti » | fermé, **la faute était à l'écran** : voir ci-dessous. |
| T4-J4, seconde notice | essai ajouté : accord donné, tournée relue encore « a_accepter », écran rouvert : ni notice, ni bouton, un seul accord envoyé. Pas rejoué sur la pile. |
| T5-J2, page vide | fermé. Cause : l'attente ne s'affichait qu'entre 300 et 500 ms, puis plus rien. La silhouette de l'écran est là dès la première image. **Même défaut, pas corrigé** : `InterventionsPage.jsx`, `MesActivitesPage.jsx`, `WarrantiesPage.jsx` (`showSpinner` lu sans `showSkeleton`). |
| T5-J3, titres coupés hors ligne | fermé : l'état d'envoi s'ajoutait à la barre du haut et ne laissait que 17 à 34 px au titre. Hors ligne, au téléphone, l'emblème, « FR » et le Copilote (muet sans réseau) s'effacent : 114 px. Vaut pour tous les écrans de l'ERP au téléphone. |
| T5-J4, autre barre du bas | **pas corrigé, la coque n'est pas à moi : à router à la transverse.** La liste des écrans est à deux endroits, à changer ensemble : `coque/CoqueChantiers.jsx` (`AVEC_BARRE`) et `layout/BottomTabBar.jsx` (`porteSaBarre`). Aujourd'hui : `/chantiers` et `/chantiers/materiel`. Vérifier que chaque écran ajouté passe bien par `CoqueChantiers`, sinon il n'aurait plus aucune barre. |
| T5-J5, accord | fermé : « 1 photo requise », « 6 photos requises ». |

### « À charger demain matin » : la clé lue
- Je lisais `demain.a_charger` (`ma-tournee`), et sans préparation `a_charger.equipes` (`chantiers/materiel/`), **filtré sur le seul chantier `demain.installation`**.
- Or `demain` ne porte que la PREMIÈRE intervention du lendemain (`journee_terrain.demain`, `.first()`). Son chantier est `deja_sorti` ; la seconde pose, avec ses panneaux et son onduleur, est un autre élément de `equipes`, que je jetais.
- La liste de Matériel est donc bien servie. L'écran additionne maintenant toutes les sorties de demain ; la préparation du premier chantier garde la main pour lui, car elle sait ce qui est coché « chargé ».
- Établi en lisant le code et rejoué avec une réponse simulée de cette forme ; les données de la pile ne me sont pas accessibles.
- **Reste au serveur** : `demain` ne sert qu'une intervention. La ligne « Demain … » nomme donc un seul chantier quand il y en a deux.

**Preuve** : 9 essais échouent sur l'ancien code et passent sur le nouveau. Chromium 390×844, API simulée, un arrêt : carte 72-285, « Ensuite » 516-643, « Il me manque » 653-701, or 716-772, barre 780-844, comme avant.

**Suite entière, trois passages** (avant la fusion suivante de l'intégration) : 15 635 verts sur 15 635 à chaque passage, 1 171 fichiers ; `node:test` 4 741 verts, 0 échec ; eslint, propriété, doublons, étapes : verts.

**Non vérifié** : pile réelle, vrai téléphone, e2e, tests serveur.

### Après le tour 5
- **ACHT1515** (343da4f37b) : la maquette montre bien cette ligne (« Départ du dépôt à 07:30 »). Elle dit maintenant « Départ du dépôt : à renseigner » quand la clé est `null`, et l'heure quand elle existe ; sans intervention demain, pas de ligne. L'essai du cas `null` échoue sans le correctif ; celui de l'heure passait déjà. Mesuré à 390 px : rien ne bouge (« Ensuite » 516-643, page 844). La seconde ligne étant prise, le jour s'abrège (« Demain ven. 25 »), le nom reste entier. Reste vrai : personne ne peut encore saisir cette heure. Le texte de la tâche dans le plan (« l'écran omet la ligne ») contredit cette règle : plan non touché.
- **CI rouge, `TourneeStopsDedup.test.mjs`** (0734a26e77) : l'essai lisait le texte du fichier et trouvait `getMaTournee(today)` dans `FinDeJourneePage`, pas dans « Ma journée ». Le commit 733c176e37 (« Fin de journée ») y a ajouté un argument, d'où le rouge. Remplacé par trois essais qui exécutent « Ma journée » et Planification avec le vrai client d'API : un seul appel de la tournée, l'arrêt affiché en vient, aucune autre adresse. Vérifié : ajouter un second appel le fait échouer.
- **Second rouge signalé** (`InterventionFieldExecution.tour2.test.jsx`, T3-J3, J7) : pas mon fichier ; vert ici après fusion, seul et avec les dossiers voisins. Pas reproduit.

## Verdict du tour 6 — réponses (ca63484c6e)
`verdicts-6/TelJournee.md` n'était pas dans la tête d'intégration : corrigé d'après le message seul.

| Point | Sort |
|---|---|
| T6-J1, matériel d'un autre chantier | fermé. **La faute était à l'écran, pas au serveur** : `a_charger.equipes` (`chantiers/materiel/`) sert une liste et un nom PAR chantier ; mon correctif du tour 5 les additionnait. Dès deux chantiers demain : une rangée par chantier, « À charger : … » dessous avec sa seule liste, puis « Départ du dépôt » et « Voir la liste ». L'écran ne garde que les chantiers de `demain.installations`. Liste non lue : « Demain aussi : 1 autre chantier ». |
| T6-J2, bouton caché | fermé. Au téléphone, « Il me manque du matériel » vit dans le pied collant, au-dessus du bouton or. La forme se resserre dès deux arrêts ou deux chantiers demain (cibles de 44 px au moins). Un arrêt à 390×844 : au pixel près comme avant (carte 72-285, bouton 653-701, or 716-772). |
| T6-J3, « jour 1 » | fermé : le rang ne s'affiche que si le chantier compte plusieurs jours, sur la carte comme dans « Ensuite ». |
| T6-J4, ligne sans effet | fermé : la ligne est un bouton avec chevron et ouvre « Sur le toit » de cet arrêt, comme le nom sur la carte. |
| T6-J5, deux lignes | fermé : « Appeler le client » tient sur une ligne à 360 et 320 px. |

**Mesuré** (Chromium, API simulée) : un ou deux arrêts, un ou deux chantiers demain, à 390×844, 360×800, 360×640 et 320×568 : le bouton est entier et rien ne le couvre dans les 16 cas.

**À savoir**
- Écran de moins de 844 px de haut : la forme resserrée s'applique même à un arrêt, sinon le pied cacherait « À charger ». La taille de la maquette n'est pas concernée.
- Deux arrêts ET deux chantiers demain à 360×800 : la page défile de 42 px, « Départ du dépôt » et « Voir la liste » sont sous le pied à l'ouverture.
- La mesure à 360×800 est faite au navigateur, hors de la suite : jsdom ne calcule pas la mise en page. L'essai de la suite vérifie que le bouton est dans le pied collant et que la forme resserrée s'applique.
- `demain.installations` ne compte que les interventions dont la personne est le technicien. Celles de son équipe, que l'écran Matériel montre, n'apparaissent pas dans « Ensuite ». À trancher au serveur : `journee_terrain.demain`, filtre `technicien=`.

**Essais** : 7 échouent sur l'ancien code et passent sur le nouveau. `node:test` 4 743 verts, 0 échec ; eslint, propriété, doublons : verts. Suite entière (ca63484c6e) : 15 789 verts sur 15 789, 1 173 fichiers, un passage. Après la fusion suivante de l'intégration : interventions, installations et features/installations 1 643 verts, `node:test` 4 743 verts.

**Non vérifié** : pile réelle, vrai téléphone, e2e.

**`verdicts-6/TelJournee.md` relu après coup** : aucun point de plus pour cet écran. Un détail reste : le résumé « À charger » tient sur une ligne et peut se couper après le premier article (« 12 panneaux mono 550W, 1 on… »), comme la maquette le veut sur une ligne ; la liste entière est derrière « Voir la liste ». T6-J6 est au cadre commun.

## Tour 7

**Articles sans stock — corrigé (T7-J1, constaté aussi au tour 7 de Matériel).** Aucune route ni clé ne manquait :
`GET /installations/chantiers/materiel/` sert déjà `a_charger.equipes[].lignes[].etat` (`a_charger` ou `manquant`),
la clé que lit l'écran Matériel. Mon écran l'ignorait. Maintenant :
- « À charger » ne compte que les lignes `a_charger` ; les autres sont dites dessous : « Manquant : … — prévenez le bureau » ;
- une ligne sans `etat` se lit « … : disponibilité à renseigner », jamais « à charger » ;
- tout manque : « Rien en stock » ; deux équipes sur le même chantier : la nomenclature n'est comptée qu'une fois ;
- le texte passe à la ligne au lieu d'être coupé par « … ».

**T4-FIN-2 — corrigé.** Ce n'est aucune requête de la page (tournée, matériel, accord et suivi GPS sont tous muets).
C'est le CADRE de l'application : « Fin de journée » est un écran plein, donc le retour sur `/ma-journee` remonte le cadre,
qui relit d'un coup ses compteurs. Rejeu au navigateur, réseau coupé, le message suit le premier échec non muet :
**`GET /notifications/attention-summary/`** (`hooks/useApprobationsCount.js`), suivi de `core/jobs-status`,
`notifications/unread-count`, `entites/mes-entites`, `adminops/impersonation/session-active`,
`core/maintenance-windows/actives` et `core/theme/courant`. Les rendre muets un par un aurait laissé passer le suivant.
La règle AVIS342 veut un seul message par coupure : la page, qui affiche déjà « Hors ligne · données de HH:MM » dans la
ligne de la date, note la coupure comme dite. Avant : message affiché au retour. Après : 6 rejeux sur 6 sans message,
« Journée terminée · Retour au dépôt à HH:MM » visible, encore 19 s plus tard. Le libellé « données de HH:MM » est gardé :
« dernière mise à jour à HH:MM » ne tient pas à côté de « 1 à envoyer ».
Limite : si le téléphone se croit en ligne et que la panne n'a encore touché aucune lecture de l'écran, un appel du cadre
peut encore échouer le premier.

**« Tournée indisponible » avec du réseau — corrigé.** Le code ne relisait jamais seul. Il relit toutes les 10 s tant que
la lecture échoue sans réponse ou en 5xx, et aussitôt au retour du réseau. Un refus 4xx ne se relit pas.

**T7-J2 — corrigé.** Le code d'Interventions est chargé d'avance avec celui de Chantiers et de Matériel : hors ligne, jamais
ouvert, l'écran a sa barre du bas et dit « Hors ligne : cette liste se charge avec le réseau ». L'en-tête de l'ERP et le
bandeau orange y restent : c'est l'écran Interventions lui-même, pas le mien.

**T7-J3 — corrigé.** Sous 380 px, la date cède la place au nom : « Demain · Usine Atlas Plast, jour 3 » en entier à 360 px.

**« Voir la liste » avec deux chantiers — corrigé.** Le lien est dans l'en-tête d'« Ensuite », visible sans défiler.
En contrepartie, les lignes entières et « Manquant » allongent la carte : son bas demande encore de défiler dans ce cas.

Fichier hors de mon brief : `router/prefetchMap.js` (une ligne, `/interventions`), déjà ouvert au T4-J1.

## Tour 8 (verdict : FIDÈLE) — deux mineurs, rien d'autre

**T8-J1 (= T8-3) — corrigé.** « 20 câbles solaire 6 mm² (au mètre) » se lit « 20 m de câble solaire 6 mm² », pour « À charger »
comme pour « Manquant ». La fonction lue est `deLigne`, celle de l'écran Matériel. Elle vivait dans `MaterielChantiers.jsx`,
non exportée : elle et ses aides sont déplacées telles quelles dans `features/installations/libelleArticle.js`, que les deux
écrans lisent. Un article à la pièce garde sur mon écran le texte jugé FIDÈLE (« 12 panneaux … »).
L'unité est déjà servie : `GET /installations/chantiers/materiel/`, `a_charger.equipes[].lignes[].unite`.

**T8-J2 — corrigé.** Demain non lu et sans copie : « Demain : indisponible pour l'instant ». Le serveur répond sans dire
demain : « Demain : à renseigner ». Il répond qu'il n'y a rien : « Aucune intervention prévue demain » (inchangé).

**Clé absente, côté serveur (dite, pas corrigée).** `GET …/interventions/ma-tournee/` sert `demain.a_charger[]` sans `unite` ni
`etat` (`journee_terrain.py`) : je les prends dans la liste Matériel du même chantier. Si elle ne se lit pas, un article au mètre
dont le nom ne dit pas « (au mètre) » reste sans unité.

**Réglages société servis au Technicien : OUI (lu dans le code, pas rejoué).** `GET /api/django/parametres/`
(`views_profile.get_profile`) est ouvert à `IsAnyRole` et rend `CompanyProfileSerializer` en `fields = '__all__'`, sans masque
par rôle : `prix_cible_kwc_defaut`, `remise_max_pct`, `discount_approval_threshold`, `bande_prix_kwc_ci`, `commission_mode`,
`commission_valeur`. Même ouverture pour `GET /api/django/parametres/tarification/` (`views_tariff.get_tariff_settings`),
qui porte les tarifs d'électricité.

**Rouge trouvé, pas à moi.** `MaterielChantiers.test.jsx`, « T7-2 : dossier réseau « Non concerné » sans état » échouait sur
l'intégration : l'essai attend une phrase, `direDossier` (`PlanningSemaine.helpers`) rend maintenant `null`.
Réparé sur l'intégration depuis (vert après la fusion e2ade24625).

Fichiers hors de mon brief : `libelleArticle.js` (neuf), `MaterielChantiers.jsx` (déplacement seul).

## ACHT1515 — la ligne « Départ du dépôt » omise sans heure (rejugement à l'aveugle)

Ceci remplace la consigne précédente (« Départ du dépôt : à renseigner »). La ligne n'est rendue que si le serveur sert une
heure ; valeur `null` ou clé absente : elle est omise, avec un comme avec deux chantiers demain.
Mesuré au navigateur, positions relevées avant et après, 5 cas × 4 tailles : avec l'heure, relevés identiques ; sans heure,
à 390×844 et 360×800, les rangées voisines, les boutons et la barre gardent leur place, et « Demain … » se centre dans sa
rangée. Un nom de client trop long passe sur la ligne libérée au lieu d'être coupé. Avec deux chantiers, la page de 390×844
ne défile plus.

**ACHT1517 — laissé tel quel, aucune raison de faire autrement.** Le cas est différent : le serveur sert une vraie valeur
(`panneaux_poses` compté sur les numéros saisis, `chantier_nettoye` lu sur la photo) et le technicien peut agir sur les deux,
en scannant ou en prenant la photo. Omettre la ligne de nettoyage retirerait le bouton qui sert à la remplir.
