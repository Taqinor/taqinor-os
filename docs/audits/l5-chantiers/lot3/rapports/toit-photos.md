# Rapport — lane `toit-photos` (« Sur le toit » et « Fin de journée », 390 × 844)

## À écrire au plan : fichiers de test neufs (24/12)

Trois fichiers neufs restent, contre quatorze. **Ces lignes remplacent toutes les lignes « Nouveau fichier car » écrites plus bas pour des tests** (tours 2 à 6) : ces anciens fichiers n'existent plus.

- **ACHT1407** — Nouveau fichier car : ces tests jouent la vraie file d'envoi du téléphone, que `InterventionFieldExecution.materiel.test.jsx` remplace par une doublure pour tout le fichier — `frontend/src/features/installations/InterventionFieldExecution.horsLigne.test.jsx`
- **ACHT1407** — Nouveau fichier car : les tests existants de ce dossier tournent sous `node --test`, qui ne peut pas monter un composant React — `frontend/src/features/installations/offline/gardeSurLeTelephone.test.jsx`
- **ACHT1408** — Nouveau fichier car : la page est jouée avec le vrai client HTTP et son message commun, que les tests de « Ma journée » remplacent par une doublure — `frontend/src/pages/interventions/FinDeJourneePage.test.jsx`

Le reste est rangé dans des fichiers déjà sur `main` : `InterventionCapturePanels.wir210.test.jsx` (trois fichiers) et `terrain/FinDeJournee.test.jsx` (trois fichiers, dont `etatJournee.test.js`, absent de la liste reçue mais refusé aussi par la garde).

**Aucun test perdu** : 273 tests avant, 273 après, tous verts, mêmes titres (un seul raccourci de « tour 8 »). `check_test_placement.py` ne cite plus, pour cette lane, que les trois fichiers ci-dessus ; `check_forme_code.py` vert. `node --test` : 4 759 verts, 0 rouge. Périmètre chantiers, `src/api` et `src/lib` après fusion de la branche commune : 2 156 verts, 1 rouge hors lane (`MaterielChantiers.test.jsx`, T7-2 « Non concerné » sans état). La suite vitest entière n'a pas été rejouée après ce rangement.

Contrôle commun, dernier état : `npx vitest run src/features/installations src/pages/interventions/MaJourneePage.test.jsx` → 30 fichiers, 344 tests verts ; `npx eslint src/features/installations src/api/installationsApi.js` → 0 erreur ; `check_forme_code.py --base origin/main` et `check_ownership.py` → OK. Tests des deux écrans : `InterventionFieldExecution.materiel.test.jsx` et `terrain/FinDeJournee.test.jsx`.

**Fermés, « Sur le toit » (ACHT1407)**
- Écart 1, bouclier écrasé : `d0cbd9c7b7`. Écart 2, « Pose · jour N sur M » : `8864e594f1`. Écart 3, lien « Tout le détail » : `6d11c55e99` (rendu avant l'arrivée seulement ; ensuite un temps fait se rouvre).
- Forme de l'étape : `a0c57a1895` puis `8ad5641b1d` (état d'envoi dans la pastille du bandeau, un appui envoie). ACHT1521, heure du retour au dépôt au temps 4 : `8dc3b26662` + `884980d03d` (le premier ne compilait pas, corrigé par le second).

**Fermés, « Fin de journée » (ACHT1408, ACHT1903 côté technicien)**
- Écart 5, rond vide : `19ac319c5d`. Écart 2, en-tête : `1d30fc3dcc`. Forme : `36722561f6`, `fece420808`.
- Écarts 1, 3 et 4 : `d91bb5687d` : bloc « Pour le client » (3 photos au plus, relues par le bureau, aucun envoi automatique), panneaux posés, « Chantier nettoyé, photo prise » (photo prise sur la ligne).
- `ea839988a1` : libellés de créneau du serveur ; « Envoyer le compte rendu » retiré pour le Technicien, conséquence de D-CHL5-15 (ACHT1906), à relire.

**Dépend du serveur** : le bloc « Pour le client » suit le contrat `intervention_photos_client.json` de `lane/l5ch3-srv-terrain`. À ma dernière lecture, seul le contrat était poussé, pas la route : testé sur réponses simulées, jamais contre le vrai serveur. Sans réponse, le bloc n'est pas rendu. Tests des deux écrans rejoués avec le nouveau `ma_tournee_journee.json` à l'état `d91bb5687d` : 47 verts.

**Gardé, avec raison** : écart 4 (Sur le toit) et écart 6 (Fin de journée) = données semées ; mot « panneaux » omis sous les séries (le total compte tous les produits à numéro) ; « Le client reçoit… » omis (D-CHL5-4) ; compte de check-list du chantier + cochés du jour (rejeu 5) ; bouton « Dicter » (composant d'un autre propriétaire).

**À juger à l'écran** (mesuré sur un rendu local à données fictives, pas sur la pile de revue) : les deux pages font 844 px ; carte de l'étape 410, tuiles 110 × 62, carte du bilan 201 (maquette 196). Regarder les libellés longs dans les tuiles, la tuile « à envoyer » sans vignette, la consigne de « Pour le client » sur deux lignes, et le choix de photos hors ligne (refusé en clair, pas mis en file).

**Lecteurs** : `SafetyPanel` = `InterventionsPage`, `DetailSurLeToit`, `SurLeToit` ; `FinDeJournee` = `MaJourneePage` ; `envoyerPhoto` est maintenant exporté. **Fichier partagé** : `installationsApi.js`, ajout seul (`getPhotosClient`, `choisirPhotosClient`). `ChantierPhotos.jsx` et `ChantierChecklist.jsx` non touchés. Aucun Python, aucune PR.

## Suite : après le pli des lots serveur dans `dev-l5-chantiers-lot3`

- **Test rouge corrigé.** Le contrat plié sert `panneaux_poses` = 52 ; l'écran taisait alors toujours le relevé du jour. Il ne le tait plus que s'il est égal aux panneaux posés : un onduleur relevé en plus reste dit (test ajouté).
- **Contrôles** sur `src/features/installations` et `src/pages/interventions` : tous mes tests sont verts, eslint 0 erreur. Restent 2 échecs dans `ecrans/AujourdhuiChantiers.test.jsx` (ACHT1901, ACHT1904), hors de mes fichiers et identiques sur la branche de campagne : non touchés.
- **Route des trois photos : toujours pas poussée.** Sur `origin/lane/l5ch3-srv-terrain` (b6f87caef0) il y a le contrat, le modèle et la migration 0143, mais aucune route `photos-client`. Mes deux méthodes suivent le chemin écrit au contrat.
- **`check_api_contract.py` ne prouve rien pour ces deux appels** : la garde classe tout le préfixe `installations/interventions` comme opaque et les saute. Vérifier la route à la main à son arrivée. Son seul échec actuel est `date-de-pose` (ACHT1902, autre lane), route pas encore servie.

## Suite : défauts du rejeu P4 n°1

- **Défaut 2, « Aucun mot laissé pour demain »** : `d6ad69bae1`. L'écran ne relisait le mot nulle part. Aucune clé ne le porte dans `ma-tournee` ; il est relu par `GET chantiers/<id>/historique/` (dernière note « Un mot pour demain : » du jour affiché ou du jour du retour). « Aucun mot » ne s'affiche que si l'historique a été relu ; sinon l'écran dit qu'il n'a pas pu le relire. Clé qui éviterait cette lecture, si le serveur la veut : `stops[].bilan_du_jour.mot_pour_demain`.
- **Défaut 7, « Caméra » hors de l'écran** : `f107450cea`. Rendu local 390 × 844 : les trois boutons tiennent, plus aucun bouton au-delà de 386 px.
- **Défaut 8, journée finie** : `e6f1186553`. Plus de bouton doré, de micro, de Scanner ni de « En cours » ; « Journée terminée », l'état réel des cinq temps (« non signée », « 4 sur 6 photos ») et « Voir le bilan du jour ». Règle unique dans `terrain/etatJournee.js`, lue par les deux écrans. Le dernier jour, retour noté mais intervention non « Terminée », garde ses gestes : on y revient pour compléter.
  - `MaJourneePage.jsx` (autre lane) garde sa propre copie : un test compare les deux. Écart connu : la règle partagée rouvre la journée si le départ du dépôt est postérieur au retour. À faire lire depuis `etatJournee.js`.
- **Défaut 12, coche sur « 0 sur 17 »** : `39fdd3a369`, tiret à la place. **Check-list « à renseigner » puis « 0 / 8 » : c'est le serveur**, comme le contrat l'écrit. `GET chantiers/<id>/checklist/` crée les points à la première lecture (`ensure_checklist_items`) ; avant, `ma-tournee` sert `checklist: null`. Rien changé à l'écran.
- **Défaut 1, côté écran seulement** : `8c6aa63374`, `cbcc5a21d4`. Image en 404 : « Image non affichée » sur les vignettes, une phrase complète en plein écran. Le 404 lui-même reste au serveur.
- **Contrôles** : `vitest` sur `src/features/installations` et `src/pages/interventions`, 494 tests verts, aucun échec ; après la dernière retouche de style, `InterventionFieldExecution.materiel.test.jsx` rejoué (21 verts). eslint, `check_forme_code.py`, `check_ownership.py` et `check_api_contract.py` OK (ce dernier saute toujours les appels `interventions/…`).
- **Non vérifié** : rien n'a été rejoué sur la pile réelle ; rendus locaux à données fictives.
- **Route des trois photos : arrivée** (pli de `srv-terrain`, fusionné ici). Relue à la main, puisque la garde d'API saute ces appels : `GET|POST interventions/<id>/photos-client/`, corps `{photos}`, réponse et refus 403 / 409 (`detail`) conformes à mes deux méthodes. Les 494 tests repassent après cette fusion. Reste à jouer « Pour le client » sur la pile réelle.

## Suite : une heure d'écart (arrivée 09:12 au lieu de 08:12)

- **Vérifié** : `Africa/Casablanca` est à UTC+0 depuis le 20/09/2026 ; 08:12Z se lit bien 08:12. Mes écrans formataient l'heure avec le fuseau de l'appareil.
- **Corrigé dans mes fichiers** : heures par `heureMaroc`, dates avec heure par `dateHeureMaroc` (Sur le toit, Trajet, photos, signature des consignes, Fin de journée), jour du mot par `fuseauMaroc`. Plus aucun formatage d'heure maison.
- **Tests** : hiver 2026 (08:12), été 2026 encore à UTC+1 (09:12), été 2027 (08:12), sur les deux écrans. 74 verts sous UTC, Casablanca et Tokyo ; 6 échecs sur 6 sans le correctif (poste à l'heure de Paris). Ensemble : 500 tests verts, eslint, `check_forme_code.py` et `check_ownership.py` OK.
- **Même défaut hors de mes fichiers, non touché** : `MaJourneePage.jsx` (`fr`, ligne 224 : « Sur site depuis », « Retour au dépôt à »). Même formatage au fuseau de l'appareil : `SignatureClientPanel.jsx:62`, `GpsTrackingToggle.jsx:414`, `SuiviGpsPage.jsx:49` et `:480`, `InterventionsPage.jsx:489`, `InterventionSuiviPublicPage.jsx:22` (page du client). À relire : `ecrans/AujourdhuiChantiers.jsx:319`, `ecrans/MaterielChantiers.jsx:233`, `InstallationsPage.jsx:45`, et `contrats/outils.js:30` (fuseau Casablanca demandé en dur, faux sur un navigateur à base ancienne).

## Suite : défauts du jugement sur la pile réelle (tour 1)

Dix-sept commits, un par défaut ; les tests sont tous dans le dernier, donc les étapes intermédiaires n'ont pas leurs tests. `verdicts-1/TelIntervention.md` et `TelPhotos.md` n'étaient pas sur la branche de campagne : travail fait d'après le message reçu.

**À décider ou à fermer ailleurs, d'abord**
- **Trou côté serveur, « Valider la consommation ».** L'écran ne l'offre plus si `peut_valider` vaut `false`. Mais, à la lecture du code (non rejoué), le serveur accepterait encore le Technicien : `valider-consommation` exige `IsResponsableOrAdmin` + `intervention_gerer`, que son rôle passe, et `_geste_du_bureau` ne couvre pas cette action. À fermer dans le lot serveur.
- **`peut_valider` est la clé de « valider l'intervention »**, reprise ici faute d'une clé propre à la consommation.
- **`MaJourneePage.jsx`** (autre lane) : « 6 prises » y compte toutes les photos. « Sur le toit » dit maintenant les deux faits, « 6 prises » et « 0 sur 6 » demandées.

**Sur le toit**
- Libellés : deux ou trois lignes, « (avant) » et « (après) » toujours lisibles. Même défaut corrigé sur les vignettes de Fin de journée.
- « 96 / 222 appareils », pas « panneaux » : le total compte aussi les onduleurs. Quantités sans « .00 ». Le serveur ne sert pas d'unité pour les lignes de consommation : aucune inventée.
- Étape cochée par erreur : la ligne « Check-list 6 / 11 » ouvre la liste entière, où elle se décoche.
- Retour du téléphone : le détail est dans l'adresse (`?detail=`), le Retour revient à « Sur le toit ». Les volets du bas (Scanner, micro, check-list) ne sont pas dans l'adresse : le Retour y quitte encore l'écran.
- Corbeilles 44 px (48 sur les photos), cases 48 px dans le détail, « Check-in » neutre après l'arrivée, sept phrases « Chargement… » corrigées, Scanner avec code-barres, tons de « suivante » et des étapes 4 et 5.
- Trouvé en route : les photos sans créneau (`sans_creneau`) n'étaient affichées nulle part dans le détail ; elles le sont sous « Hors créneau ». La barre d'onglets du détail s'écrasait sur une longue page.

**Fin de journée**
- 844 px dans les deux états mesurés : tout fait, et chantier à nettoyer avec refus de la 4e photo. Mot, « Dicter », ligne du nettoyage et refus aux cotes de la maquette.
- Pied : « Le client verra les photos relues par le bureau. » et non « Le client reçoit… » : rien ne part tout seul (D-CHL5-4). « L'intervention reste ouverte » est dit après « Terminer ».
- G1 : le choix de photos n'a pas de file hors ligne ; il n'est pas mis en attente, l'écran le dit et demande de le refaire. Même vérité pour le mot, le lien du compte rendu, la signature des consignes, la fiche et les suppressions.
- Trouvé en route : une photo ni envoyée ni mise en file était comptée « prise » ; elle ne l'est plus.

**Reste faux, hors de mes fichiers** : le message général d'`api/axios.js` (« Connexion perdue. Vos saisies sont conservées… ») s'affiche encore une fois par coupure, en plus de la phrase vraie, pour les gestes sans file. Le choix des photos, lui, est déjà exclu.

**Contrôles** : 1 164 tests verts (`features/installations`, `pages/installations`, `pages/interventions`, `styles`), eslint propre à chaque commit, `check_forme_code.py`, `check_ownership.py`, `check_api_contract.py` OK. Sans les correctifs : 7 tests rouges sur « Sur le toit », 19 sur les panneaux, 14 sur Fin de journée. Hauteurs mesurées sur un rendu local 390 × 844 à données fictives. **Rien n'a été rejoué sur la pile réelle.**

## Suite : verdict du tour 2

**Qui a pris quoi, avec la session « écran Ma journée »** (écrit avant la suite du travail, pour éviter le double travail)
- **Pris ici** : la page « Sur le toit » sans réseau (donc « Continuer le chantier » vu depuis Ma journée), les onglets Photos et Numéros de série sans réseau, les photos montrées deux fois (G1 à G4 de `verdicts-2/TelJournee.md`), et l'arrêt du relevé de position après « Terminer la journée ».
- **Touché dans `MaJourneePage.jsx`** (fichier de l'autre lane) : la règle « journée finie » vient maintenant de `terrain/etatJournee.js` (même nom, toujours exporté), et le suivi s'arrête aussi quand le retour est noté sans « Terminée ».
- **Laissé à l'autre lane** : G5 à G10, les écarts E1 à E9, et tout le reste de `MaJourneePage.jsx`, `GpsTrackingToggle.jsx`, `readCache.js`, `saisiesEnAttente.js`.

**Fusion avec `lane/l5ch3-journee`** (conflit sur `MaJourneePage.jsx`)
- **Gardé de l'autre lane** : sa garde d'avance des feuilles du jour (une fois par arrêt, sans message, reprise après un échec), la copie de « Demain », la fiche `series` = `{ lignes, attendus }`, le retrait de son groupe « Sans emplacement », la mise en forme.
- **Gardé d'ici** : la règle commune de fin de journée et l'arrêt du suivi.
- **Fondu en un** : ma propre garde d'avance est retirée. `terrain/copieTerrain.js` lit et met à jour ses fiches. Seul ajout : les consignes de sécurité (`securite`), donc cinq fiches par arrêt. La copie locale en garde 30 : au-delà de six arrêts par jour environ, les plus anciennes sortent.

**À fermer ailleurs ou à décider**
- **Positions après la fin de journée, côté serveur.** D'après le code (`views/gps_tracking.py`, `_intervention_du_ping`), le serveur accepte une position tant que l'intervention est « en route » ou « sur site », sans regarder `retour_depot_le`. Le téléphone n'en envoie plus ; le refus reste à écrire dans le lot serveur.
- **Heures : la demande n'est pas suivie, elle est fausse.** Le Maroc est à l'heure universelle depuis le 20/09/2026 (`zdump -v Africa/Casablanca`, base 2026e : UTC+0 à partir du 20/09/2026 01:00 UTC). Le 24/12/2026, 08:12 universel = 08:12 à Casablanca. Un navigateur qui lit 09:12 a probablement une base de fuseaux plus ancienne. Rien changé.
- **« Installation et mise en service » dans le matériel.** La réponse servie n'a aucun champ qui distingue une prestation ; l'écran ne filtre pas sur le nom. `field_services.py` écarte déjà les articles de nature « service » : l'article de la pile n'est sans doute pas classé ainsi (à vérifier au catalogue).
- **« Utilisé » à 216.** Le serveur propose le prévu moins le déjà posé (`field_capture.py`). L'écran le dit et offre « Reprendre N » d'après les numéros relevés sur cette intervention ; rien n'est repris tout seul.
- **Ordre des 3 photos.** Le serveur ne le garde pas : il est gardé sur ce téléphone seulement.

**Sur le toit**
- **Photo sans réseau (grave).** Cause : toute lecture ratée de la journée était prise pour « pas dans votre journée ». L'écran était démonté, donc plus rien n'écoutait le retour du réseau. Maintenant l'arrêt reste, ou vient de la copie ; la photo attend sur sa tuile puis passe à « prise » sans quitter l'écran.
- Photos et Numéros de série s'utilisent sans réseau, saisies « à envoyer » visibles et comptées. La signature de sécurité n'a pas de file : l'écran le dit.
- Position et heure de la prise partent avec la photo, même rejouée plus tard.
- Onglet Fiche : il dit qu'il n'y a pas de fiche à remplir, ou que la lecture a échoué.
- Pastille d'envoi et compte des photos lisent la même file.
- Forme : noms courts en Sécurité (« … et 4 autres »), « suivante » en 12 px sous le libellé, pastilles brunes, « En cours » dans la police du texte, chevron sorti de l'alignement, libellés à x 84, heure entière sous les vignettes. Libellé long : l'icône rejoint « suivante » sur la dernière ligne, pour que « (avant) » reste lisible.
- Trajet (aucun détail reçu, lu sur la capture) : heure seule pour un fait du jour, gestes déjà faits marqués « déjà noté ».

**Fin de journée**
- **Position après « Terminer » (grave).** La fin de journée est notée aussi sur le téléphone ; Ma journée, Sur le toit et Fin de journée la lisent. Un nouveau départ du dépôt la rouvre. Cause probable du constat, non rejouée : un départ horodaté après le retour, lu comme une reprise.
- Mot pour demain : brouillon gardé (Retour, rechargement). La note n'a pas de file : sans réseau, elle reste dans le champ avec « Envoyer le mot ».
- Rouvert, l'écran dit la journée terminée, envoyée ou en attente, et montre le mot. Exception : le dernier jour, si l'intervention n'est pas passée à « Terminée », il dit pourquoi.
- Confirmation avant de terminer ; compteur de photos à jour ; durée sur site calculée depuis l'arrivée tant que le retour n'est pas noté.
- « Voir les N autres » devient la sixième case ; étiquettes de 22 px sur une ligne ; « 1 envoi partira », « Chantier nettoyé ».

**Contrôles** : 1 303 tests verts (`features/installations`, `pages/installations`, `pages/interventions`, `styles`), 60 tests `node --test`, eslint propre, `check_forme_code.py`, `check_ownership.py`, `check_api_contract.py` et `check_duplicats_litteraux.py` OK (le bloc `596f86d570b4` est dans l'utilitaire de test commun, liste d'exceptions inchangée). Sans les correctifs, 9 des 11 nouveaux tests échouent sur « Sur le toit », 9 sur 11 sur les panneaux, 11 sur 17 sur Fin de journée. Rendu local 390 × 844 à données fictives : 844 px dans les douze états, bandeau d'envoi entier avec onze photos. Ce rendu utilise une police de repli plus large que la vraie. **Rien n'a été rejoué sur la pile réelle.** Position (latitude, longitude) d'une prise en rafale : câblée, sans test propre.

**Commits** : regroupés par écran plutôt qu'un par défaut, les corrections hors réseau partageant les mêmes lignes. `verdicts-2/TelIntervention.md` et `TelPhotos.md` n'étaient pas sur la branche du lot : travail fait d'après le message reçu.

## Suite : trois restes du second rejeu de P4 (tête `efd8759f37`)

- **P42-09, « Sécurité, En cours » au chargement : corrigé.** Tant que la sécurité n'est pas lue, « Sur le toit » montre une forme d'attente, sans étape ni compte, et « Prendre la photo suivante » attend aussi. Si la lecture échoue sans copie, l'étape s'ouvre sans la pastille « En cours ».
- **P42-10, une prestation dans « Il me manque » : à renvoyer au serveur, rien changé à l'écran.** La liste vient de `preparation/` ; ses lignes (`PreparationMaterielLigneSerializer`) portent `produit`, `designation`, `quantite_requise`, `charge`, `manquant`, `quantite_manquante`, `ordre` : aucun type. Filtrer sur le nom serait une devinette. Le serveur retire déjà les prestations (`field_services.py::_sync_materiel`), mais seulement si la nomenclature gelée ou la catégorie du produit dit `service`. L'article montré n'est donc sans doute classé `service` ni dans l'une ni dans l'autre (non vérifié sur la pile). À faire : classer sa catégorie, ou servir une nature par ligne ; la préparation profite du même correctif.
- **« Sur site depuis 08:12 » après la fin de journée : corrigé sur le téléphone, reste un cas au bureau.**
  - « Ma journée » dit l'heure de fin dans tous les cas où la journée est terminée, y compris le dernier jour et sans réseau (heure notée sur le téléphone). « Sur le toit » dit la même heure.
  - Au bureau, « Aujourd'hui » écrit « Sur site depuis … » quand le serveur sert `sur_site`. `synthese_chantiers.py::_statut_terrain` ne reconnaît la fin que si le retour est POSTÉRIEUR à l'arrivée. Cause probable du constat : l'arrivée d'essai est à 08:12, or la tête rejouée date de 04:32 (heure universelle) ; un retour noté avant 08:12 y est ignoré. Avec de vraies heures, le cas ne se produit pas. À confirmer en rejouant avec une arrivée passée.

**Fusion** de `origin/dev-l5-chantiers-lot3` (`--no-ff`) : aucun conflit.

**Contrôles** : `features/installations`, `pages/installations`, `pages/interventions`, `styles` : 1 383 tests verts, **1 rouge qui n'est pas de cette lane** : `PlanificationPage.test.jsx`, « ACHT1527 · charge lue sur `premier_jour` / `dernier_jour`, conflit nommé par une personne ». Il échoue aussi sur la fusion seule, sans ces changements ; il est à la lane Planning, non touché. eslint propre. Rendu local 390 × 844 : 844 px, état de chargement compris. Rien rejoué sur la pile réelle.

## Suite : verdict du tour 3 (`verdicts-3/TelToit.md`, `TelFin.md`, tête `efd8759f37`)

**À faire côté serveur, sans quoi TelFin M3 reste ouvert**
- **« Terminée » au jour 2 sur 4.** L'écran met en file le même geste que l'appel en ligne : `intervention.retour`, corps `{intervention}`. C'est `field_sync.py::_h_retour` qui passe toujours l'intervention à « Terminée » (`_deriver_statut`). En ligne, le statut est un second appel, que l'écran ne fait pas un jour intermédiaire. Correctif proposé : dans `_h_retour`, ne pas dériver quand `selectors_lot.jour_sur_total` donne n < total. Les demandes déjà en file sur les téléphones sont alors couvertes. Aucune clé n'est ajoutée au corps.
- **Heure du geste.** Elle part déjà (`client_ts`, prise avant l'appel). `_instant_saisie` la remplace par l'heure de synchro si elle précède le départ ou l'arrivée. Cause probable du constat : l'arrivée semée à 08:12 était encore à venir au moment du rejeu. À vérifier dans l'historique de l'intervention (mention de l'heure ramenée), puis en rejouant avec une arrivée passée.
- **Relevés de position après la fin** : refus toujours à écrire (`views/gps_tracking.py`, `_intervention_du_ping`).

**Écarts majeurs**
| Point | Sort | Ce qui change |
|---|---|---|
| TelToit M1 | corrigé | Tout envoi en ligne est compté jusqu'à la réponse (`offline/envoisEnCours.js`) : photo dès la prise, rafale, note vocale, mot, choix des photos, et tout geste qui a une file. « Tout est envoyé » ne se dit que si rien n'attend, rien ne part, rien n'a échoué, et qu'aucun mot n'est resté sur le téléphone |
| TelToit M2 | corrigé | Une vignette est gardée dès qu'une photo s'est affichée une fois (`terrain/vignettes.js`, 60 au plus) et sert sans réseau. L'originale est redemandée au retour du réseau. Sans vignette : une icône dans le coin, jamais sur le nom |
| TelFin M1 | corrigé | Le choix attend dans la file existante et part seul ; seul le dernier choix est gardé. « 3 photos partiront dès qu'il y a du réseau. » Un refus du serveur reste dit |
| TelFin M2 | corrigé | La carte vient de la copie du téléphone ; sans copie, elle reste et le dit ; elle se relit au retour du réseau |
| TelFin M3 | **ouvert, serveur** | voir ci-dessus. Le pied dit l'heure du geste tant que le retour attend |
| TelFin M4 | corrigé à l'écran, sous réserve | L'autre téléphone lit déjà `retour_depot_le`. Il croyait à une reprise, sans doute parce que le départ semé était postérieur au retour. Un départ encore à venir ne rouvre plus la journée. Une fois l'heure semée passée, il la rouvrirait : avec de vraies heures, le cas n'existe pas |

**Écarts moyens et forme, « Sur le toit »** : pied sur une ligne hors ligne (104 px) ; pastille neutre à coche verte quand tout est parti ; noms courts, deux lignes au plus, « (avant) » et « (après) » entiers ; la feuille des séries compte ce qui attend ; messages passagers posés au-dessus du pied (règle de feuille de style, **non vue à l'écran**) ; « N prises » retiré ; long libellé à côté de sa case. Gardés : le « › » de la check-list (il ouvre la liste) et « appareils » (le total comprend les onduleurs).

**Écarts moyens et forme, « Fin de journée »** : « Au total : 98 sur 222 appareils relevés » sur une ligne, donc le bas remonte ; le relevé du jour n'y est plus dit. « Appareils » explique l'écart avec les panneaux posés. Noms de photo d'un ou deux mots (« Chantier nettoyé » se lit « Chantier », nom entier pour lecteur d'écran). « Arrêter » et un carré pendant la dictée. Phrase du pied centrée. « sur site » à la hauteur des autres chiffres. Page ouverte par son adresse : terminer sans réseau ne la vide plus. Retour déjà noté : la fenêtre de confirmation dit qu'il sera remplacé, avec son heure ; **limite** : un écran ouvert avant que l'autre téléphone ne termine ne le sait pas. Gardés : « N sur 11 · cochés aujourd'hui », la case « Voir les N autres », la phrase du pied (D-CHL5-4).

**Sort des points du tour 2 encore ouverts**
| Point | Réponse |
|---|---|
| Toit E2, deux comptes côte à côte | fait |
| Toit E3, tuile à quatre lignes | fait : trois lignes au plus, « suivante » comprise |
| Toit G4, « 1 à envoyer » avec « Tout est envoyé » | fait par M1 ; jamais reproduit |
| Toit G6, « Utilisé » à 216 | inchangé : valeur proposée par le serveur, l'écran l'explique et offre « Reprendre N » |
| Toit G7, photo avant la signature des consignes | fait : bouton fermé, la raison se lit dans le pied ; une sécurité non lue ne bloque pas |
| Toit G8, « Arrivée » ouvre le détail | gardé : c'est la seule entrée vers les douze parties ; les gestes faits disent « déjà noté » |
| Toit G9, signature offerte tous les jours | fait : « Le client signe le dernier jour. », avec « Faire signer aujourd'hui quand même » pour une pose finie en avance |
| Fin E1, « sur site » avant la fin | calculé depuis l'arrivée ; absent sur la pile sans doute parce que l'arrivée semée était à venir |
| Fin E2, E4, E7 : bas décalé, ligne du total, alignements | fait |
| Fin E3, noms coupés | fait |
| Fin E5, E6, accords et accents | faits au tour 2 |
| Fin G1, position après la fin | voir M4 et le refus côté serveur |
| Fin G2, G3, G5 à G7 | faits au tour 2, non rejugés dans le fichier reçu |
| Fin G8, message général de coupure | hors de mes fichiers (`api/axios.js`) |

**Ajouts de la version complète de `TelFin.md`, reçue après la correction**
- **M3, heure** : geste à 05:34:12, heure retenue 05:34:31, arrivée semée à 08:12. C'est bien le cas où `_instant_saisie` prend l'heure de synchro (heure du geste antérieure au plancher). L'historique le confirmerait ; avec une arrivée passée, l'heure du geste doit rester.
- **Moyen 6**, page vide ouverte par son adresse : corrigé. **Moyen 7**, autre téléphone : corrigé par la même règle que M4, avec la même réserve ; le mot envoyé est alors relu.
- **G8**, « Connexion perdue » à côté de « Rien n'est perdu » : **non fait**. Le message vient d'`api/axios.js`. `retourDepot` et `noter` d'`installationsApi.js` ne demandent pas son silence, et ce fichier m'est ouvert en ajout seul. Correctif : passer `{ suppressErrorToast: true }` à ces deux appels ; l'écran dit déjà lui-même la panne.
- **Boutons de la fenêtre de confirmation à 40 px** : composant commun, non touché.
- **À trancher** : « Terminer la journée » est offert sur un chantier où l'arrivée n'est pas notée. Laissé tel quel.

**Touché hors de mes fichiers** : `MaJourneePage.jsx` (`FinDeJourneePage` seulement), `offline/fieldOutbox.js`, `offline/useFieldOutbox.js`. Pour la lane Ma journée : `useFieldOutbox` rend maintenant `enCours` ; la puce « Tout est envoyé » de Ma journée ne le lit pas encore et garde donc le défaut M1.

**Contrôles** : `features/installations`, `pages/installations`, `pages/interventions`, `styles`, `components/layout`, `components/offline` : 1 622 tests ; un passage complet, un rouge (attente d'un nom de tuile que je venais de raccourcir), corrigé ; un second test, instable sous charge (copie écrite en différé), stabilisé ; puis `features/installations` rejoué deux fois, vert. eslint propre, `node --test` de la file 41 sur 41, `check_forme_code.py`, `check_ownership.py`, `check_api_contract.py`, `check_duplicats_litteraux.py` OK. Sans les correctifs : 13 des 13 tests du tour 3 échouent sur « Sur le toit », 15 sur 18 sur « Fin de journée ». Rendu local 390 × 844, données fictives, police de repli : 844 px dans les treize états, carte « Aujourd'hui » de 197 px (maquette 196). États hors ligne, dictée en cours, messages passagers et vignettes : testés sans navigateur, **pas vus à l'écran**. **Rien n'a été rejoué sur la pile réelle.**

**Test retiré** : « C5, choix sans réseau : il est perdu » disait l'inverse du comportement demandé ; remplacé par les tests de la file.

## Suite : garde `check_api_shapes.py` et fichiers de test neufs

`FinDeJourneePage.tour3.test.jsx` part maintenant de l'exemple de contrat `ma_tournee_journee` ; la garde est verte. `origin/dev-l5-chantiers-lot3` fusionnée ; un conflit, dans la fin de l'envoi d'une rafale (`InterventionFieldExecution.jsx`) : les deux côtés sont gardés, le compte des envois en cours et la rafale non envoyée qui rejoint la file. Après fusion : 1 442 tests verts (`features/installations`, `pages/interventions`, `pages/installations`, `styles`), eslint propre.

Aucun de ces fichiers n'est encore cité dans `PLAN_AUDIT_CHANTIERS.md`, que cette lane ne modifie pas. À poser sur la ligne de la tâche :

- **ACHT1407** (Sur le toit)
  - Nouveau fichier car : `frontend/src/features/installations/InterventionFieldExecution.tour2.test.jsx`
  - Nouveau fichier car : `frontend/src/features/installations/InterventionFieldExecution.tour3.test.jsx`
  - Nouveau fichier car : `frontend/src/features/installations/InterventionCapturePanels.tour2.test.jsx`
  - Nouveau fichier car : `frontend/src/features/installations/InterventionCapturePanels.verdict1.test.jsx`
  - Nouveau fichier car : `frontend/src/features/installations/terrain/copieTerrain.test.js`
  - Nouveau fichier car : `frontend/src/features/installations/offline/photoPosition.test.js`
  - Nouveau fichier car : `frontend/src/features/installations/offline/tour3.socle.test.jsx` (sert aussi ACHT1408)
- **ACHT1408** (Fin de journée)
  - Nouveau fichier car : `frontend/src/features/installations/terrain/FinDeJournee.tour2.test.jsx`
  - Nouveau fichier car : `frontend/src/features/installations/terrain/FinDeJournee.tour3.test.jsx`
  - Nouveau fichier car : `frontend/src/features/installations/terrain/etatJournee.test.js`
  - Nouveau fichier car : `frontend/src/pages/interventions/FinDeJourneePage.tour3.test.jsx`

## Suite : verdict du tour 4 (`verdicts-4/TelToit.md` ; `TelFin.md` pas encore publié)

| Point | Sort | Ce qui change |
|---|---|---|
| T4-TOIT-1 | corrigé | La signature des consignes compte comme un envoi en cours et le bouton dit « Envoi… ». Même règle pour les autres gestes directs des panneaux : suppressions, transcription, réserve levée, retour d'outils, fiche, consommation, « Tout est chargé » |
| T4-TOIT-2 | corrigé | La case se coche au toucher, les autres restent utilisables ; un refus la remet comme avant et le dit. La signature attend la fin des envois |
| T4-TOIT-3 | corrigé | Supprimer un numéro fait relire le compte de l'écran |
| T4-TOIT-4 | corrigé | La ligne demande « Supprimer ce relevé ? » (« Garder » / « Supprimer ») |
| T4-TOIT-5 | corrigé | Consignes en erreur du serveur : bouton photo fermé, « Photo possible une fois les consignes lues. », et « Réessayer » le rouvre. Sans réseau ni copie il reste ouvert : rien ne le débloquerait sur le toit |
| T4-TOIT-6 et chevron du tour 3 | corrigé | Le chevron suit le mot « Check-list », dans la colonne |
| G8 | corrigé | « Arrivée » s'ouvre sur place en feuille basse ; « Tout le détail de l'intervention » y reste, les douze parties aussi. Les heures restent corrigeables, « déjà noté » |
| G6 | en partie | La fenêtre de validation redit l'écart (« Panneau, 96 sur 216 ») avant la sortie de stock. La quantité proposée reste celle du serveur : ne plus pré-remplir au prévu est une décision côté serveur |
| T4-FIN-1 | corrigé | Sans réponse du serveur, le mot rejoint la file et part seul. Il est dit « Gardé sur le téléphone, envoyé au retour du réseau. » jusqu'à sa sortie de la file ; « Ma journée » le compte. Avant de le renvoyer, la file relit le journal : une réponse perdue ne crée pas de doublon. Un refus au renvoi est dit avec sa raison, et le mot reste |
| T4-FIN-2 | corrigé | Fin de journée et mot ne déclenchent plus « Connexion perdue… » ; le pied dit « Journée terminée à HH:MM. Gardé sur le téléphone, envoyé au retour du réseau. » |
| T4-FIN-3 à 7 | **non traités** | leur texte est dans `TelFin.md`, absent de `origin/dev-l5-chantiers-lot3` au moment d'écrire |

**Reste** : le message « Connexion perdue » peut encore sortir sur « Sur le toit » pour une coche, un numéro ou une photo mis en file (signalé « à vérifier » par le relecteur) ; les appels concernés d'`installationsApi.js` ne sont pas modifiables ici (ajout seul). Un mot envoyé un autre jour que celui de la saisie porte la date de l'envoi dans l'historique.

**Touché hors de mes fichiers** : `offline/fieldOutbox.js`, `offline/useFieldOutbox.js`, `installationsApi.js` (ajouts en fin de fichier).

**Vérification** : tests de rendu et de file, rendu local 390 × 844 (844 px, « Sur le toit » et « Fin de journée » inchangés hors chevron). La feuille « Arrivée », la confirmation de suppression et le pied hors ligne sont testés mais **pas vus à l'écran**. Rien rejoué sur la pile réelle.

## Suite : verdict du tour 5 (`verdicts-5/TelToit.md`, `TelFin.md`)

| Point | Sort | Ce qui change |
|---|---|---|
| T5-TOIT-1 | corrigé | Une photo est d'abord gardée dans la file, puis part en fond : plus aucun bouton de l'étape ne s'éteint. Une photo prise pendant l'envoi d'une autre part à la suite. Téléphone plein : envoi direct, comme avant |
| T5-TOIT-2 | corrigé | Changer une heure notée, ou noter le retour au dépôt, demande confirmation puis laisse « Annuler » 6 s. Le geste attend dans la file avec l'heure de l'appui. Déjà parti, « Annuler » le dit. Premier départ et première arrivée : un seul toucher, comme avant. Le bouton dit ce qu'il fait (« Changer l'heure d'arrivée »), plus « déjà noté » |
| T5-TOIT-3 | corrigé | Vignette locale tout de suite, comptée (« 4 sur 6 », « 1 à envoyer »), et la toucher l'ouvre en grand, sans réseau aussi |
| T5-TOIT-4 | corrigé | Pied hors ligne : « Tout est gardé. La dictée demande le réseau. » Pas de mémo vocal hors ligne : attend Reda |
| T5-TOIT-5 | corrigé | La pastille et la tuile lisent le même état : « Tout est envoyé » seulement une fois la tuile relue |
| T5-TOIT-6 | corrigé | La note vient sous les cases et le bouton de signature |
| T4-FIN-2 | corrigé | Au tour 4 ce rapport le disait corrigé, à tort : la relecture de la journée et celle du journal criaient encore. Un test avec le vrai client HTTP le garde ; sans le correctif, il échoue |
| T4-FIN-3, T5-FIN-1 | corrigés | Refus, bandeau et pied forment un seul bloc au bas de l'écran ; un seul point en fin de phrase |
| T4-FIN-4 | corrigé | Fenêtre : 20 px au-dessus du titre, boutons de 48 px (« Sur le toit » aussi) |
| T4-FIN-5 | corrigé | La place de « Pour le client » (238 px) est tenue pendant la lecture |
| T4-FIN-6 | corrigé | « Votre choix de 2 photos partira dès qu'il y a du réseau. » |
| T4-FIN-7 | corrigé | Le mot est relu au retour du réseau |

Aussi : la photo « Chantier nettoyé » refusée par le serveur ne coche plus la ligne.

**Tests changés de sens** : la tuile en attente est maintenant une photo prise (`data-attente`), plus une tuile « en-file » ; « déjà noté » devient « Changer l'heure… » ; le texte du pied hors ligne ; « 2 photos partiront » devient « Votre choix de 2 photos partira ».

**Touché hors de mes fichiers** : `MaJourneePage.jsx` (une lecture rendue muette), `offline/fieldOutbox.js`, `offline/OfflineSyncIndicator.jsx` (nom lisible d'un envoi refusé), `installationsApi.js` (ajout en fin), `e2e/acceptation/chantiers.spec.js` (« Retour dépôt » se confirme ; non rejoué).

**À faire au pli** : `docs/api-contracts.md` est à régénérer (`python scripts/check_api_shapes.py --write`, deux lignes pour `ajouterPhotoMuet`) ; `check_api_shapes.py` est rouge jusque-là. `check_garde_contact.py` est rouge sur `whatsapp_client.py`, fichier que cette lane ne touche pas.
- **ACHT1408** — Nouveau fichier car : `frontend/src/pages/interventions/FinDeJourneePage.tour5.test.jsx` (vrai client HTTP, les autres tests de la page doublent l'API)

**Reste** : l'envoi d'une « Rafale » (détail, Photos) bloque encore son panneau ; « Connexion perdue » peut encore sortir sur « Sur le toit » pour une coche, une consigne ou un numéro ; quantité de consommation pré-remplie au prévu (serveur) ; un mot envoyé un autre jour porte la date de l'envoi.

**Vérification** : 1 774 tests verts (`features/installations`, `pages/interventions`, `pages/installations`, `styles`, `api`), 41 tests de file, eslint propre. Rendu local 390 × 844 regardé : les deux écrans tiennent en 844 px avant la fin de journée. Rien rejoué sur la pile réelle ni sur un téléphone.

## Suite : mot pour demain écrit deux fois quand le serveur masque un montant

`offline/fieldOutbox.js` est dans ce lot. La comparaison du mot relu au mot saisi est supprimée, et la relecture du journal avant renvoi avec elle. Le téléphone génère une clé au premier essai ; la file, « Envoyer le mot » et l'écran rouvert renvoient la même clé pour le même texte.

**Il manque le côté serveur, à livrer AVANT la fusion vers `main`.** Aujourd'hui `NoterRequete` ne lit que `body` : la clé est envoyée mais ignorée. Tant que c'est le cas, une réponse perdue peut écrire **n'importe quel** mot deux fois, pas seulement ceux qui portent un montant. À demander à la session du serveur :

1. `POST /installations/chantiers/<id>/noter/` et `POST /installations/interventions/<id>/noter/` lisent `client_op_id` (texte facultatif, 64 caractères au plus, le même nom que pour les réserves et les numéros de série).
2. Une clé déjà appliquée rend la note existante (200) sans en écrire une seconde. `field_sync.rejeu_op_en_ligne` et `memoriser_op_en_ligne` font déjà ce travail pour `ajouter_serial` ; `memoriser_op_en_ligne` écrit `target_type='intervention'` en dur, à adapter pour le chantier.
3. Aucun champ à ajouter à l'historique : le téléphone ne relit plus rien pour décider.

**Autre effet du masquage, vu dans le code, non corrigé ici** : la ligne masquée perd aussi son début « Un mot pour demain : ». Relu par un technicien sur un autre téléphone, un mot qui porte un montant n'est donc plus reconnu, et l'écran dit « Aucun mot laissé pour demain. », ce qui est faux. Il faut que le serveur garde ce début de ligne et ne masque que la suite.

Test : un mot portant « 900 DH », première réponse perdue, est renvoyé avec la même clé et n'existe qu'une fois au journal (serveur simulé). Le test « déjà au journal » par comparaison de textes est retiré. 1 790 tests verts, 41 tests de file, eslint propre ; pas rejoué sur la pile réelle.

## Suite : deux rouges après le pli (tête `3d3e6c5a89`)

- **« Hors ligne : un seul état »** (`InterventionFieldExecution.tour2.test.jsx`) : attente du test inchangée, code corrigé. Dans `useFieldOutbox.js`, deux lectures de la file pouvaient se croiser, et la plus ancienne remettait le compte à zéro alors qu'une photo attendait. Un test neuf le rejoue à coup sûr (rouge avant, vert après). L'échec du pli n'a pas pu être reproduit (26 passages verts, seul et sous charge) : ce croisement en est la cause très probable, pas prouvée.
- **`TourneeStopsDedup.test.mjs`** : rougi par la lecture muette de la journée ajoutée au tour 5. Même adresse appelée ; l'attente accepte l'option.

## Suite : verdict du tour 6 (`verdicts-6/TelToit.md`, `TelFin.md`) et textes libres

| Point | État | Ce qui a changé |
|---|---|---|
| T5-TOIT-3 | corrigé | Cause : `source.bytes` est une méthode dans les navigateurs récents. L'image vient du fichier pris, s'ouvre en grand, reste ouverte pendant l'envoi, et sert de repli si l'image servie ne se charge pas. Le compte dit « 1 à envoyer » à côté de « X sur Y » |
| T6-TOIT-1 | corrigé | Case refusée : elle revient à vide, « 1 en échec » se touche pour réessayer, le motif se lit dessous. L'écran renvoie d'abord seul une fois. Même règle pour les consignes, les numéros de série (panne du serveur seulement), le départ, l'arrivée, le matériel utilisé et la check-list du chantier |
| T6-TOIT-2 | corrigé pour les gestes de cet écran | Hors ligne, un geste va droit dans la file, sans appel voué à l'échec ; la check-list lit sa copie |
| T4-FIN-2, reste | **pas corrigé, hors de mes fichiers** | Voir « Émetteur » |
| T6-FIN-1 | corrigé côté écran, **besoin serveur** | Le mot envoyé d'ici se reconnaît à l'identifiant de sa note. Ligne masquée en entier : « Votre mot est enregistré. Il contient un montant réservé au bureau, qui le lit en entier. » ; sur un autre téléphone, « n'a pas pu être relu ». Jamais le mot précédent |
| T5-FIN-1, T4-FIN-3 | corrigés | Le refus du mot se lit dans sa carte ; quand un refus ou le bandeau couvrirait la carte, la page défile |
| Textes libres | corrigés | Justification de consommation, transcription de mémo, champs de la fiche : envoyés seulement s'ils ont changé ; en lecture seule avec la phrase demandée si un montant y est masqué |

**Émetteur de « Connexion perdue »** : ni `MaJourneePage.jsx`, ni la fin de journée. En arrivant sur « Ma journée », le cadre de l'ERP (`Layout`) se remonte et lance une quinzaine de lectures non muettes (notifications, paramètres, thème, fenêtres de maintenance…). Correctif proposé, dans `frontend/src/api/axios.js` : ne pas afficher ce message pour une lecture quand `navigator.onLine === false` ; l'écran dit déjà « Hors ligne ».

**Besoins serveur** :
1. `texte_libre.sans_montant` masque la ligne entière. Pour que le technicien relise son mot avec la seule expression remplacée, il faut masquer l'expression et garder le début « Un mot pour demain : ». L'écran l'affiche déjà bien dans ce cas (test).
2. `NoterRequete` ne lit toujours que `body` : la clé `client_op_id` est envoyée mais ignorée.

**Même schéma ailleurs, hors lane** : `AteliersPage.jsx` (trois champs envoyés en quittant, vers les lignes 453, 523 et 1027), non examiné en détail. Réserves et mot pour demain : envoyés par bouton, pas concernés.

**Reste** : la signature des consignes ne passe pas par la file (refus dit, à refaire à la main) ; dictée sans réseau, non construite (attend Reda).

**Tests changés de sens** : la mise en file porte maintenant de quoi garder un refus (`InterventionCapturePanels.wir210.test.jsx`) ; un test de la file se met en ligne, puisque l'appel n'est plus tenté hors ligne.

**Touché hors de mes fichiers** : `terrain/saisiesEnAttente.js` (un envoi refusé fait aussi relire l'écran), `offline/OfflineSyncIndicator.jsx` (nom des envois refusés, « Synchroniser » réessaie les refus).

- **ACHT1407** — Nouveau fichier car : `frontend/src/features/installations/InterventionCapturePanels.texteLibre.test.jsx` (vraie file et vrais panneaux, les autres tests de ces panneaux doublent la file)

**Vérification** : 1 848 tests verts (`features/installations`, `pages/installations`, `pages/interventions`, `features/offlinesync`, `styles`, `api`), 4 759 tests `node --test` verts, eslint et gardes propres (`check_api_shapes.py` compris). Application bâtie et regardée à 390 × 844 dans un Chromium local, serveur simulé : photo prise, case refusée puis réessayée, mot à 900 DH, refus du retour, fin de journée hors ligne. Rien rejoué sur la pile réelle ni sur un téléphone.

## Suite : verdict du tour 7 et garde des paramètres de requête

La pile jugée ne contenait pas les correctifs du tour 6 ; ils ne sont pas refaits.

| Point | État | Constat |
|---|---|---|
| T4-FIN-2 | corrigé après un geste gardé | Émetteur prouvé (vraie application, appels tracés) : `components/layout/UsageTracker.jsx:25`, premier appel non muet du cadre de l'ERP, suivi de treize autres ; message affiché par `api/axios.js`. Un geste mis en file déclare désormais la coupure déjà dite : ni ce geste ni l'écran suivant ne répètent « Connexion perdue ». La première réponse du serveur rend la parole au message commun |
| T6-TOIT-2 | corrigé | Coche hors ligne : seulement « Hors ligne — enregistré, synchro au retour du réseau ». Vaut aussi quand le téléphone se croit en ligne sans réseau |
| T6-TOIT-1, depuis la carte | couvert par `f5e5464456` | Vu sur la carte : la case revient à vide, « 1 en échec », puis l'appui réessaie |
| T7-TOIT-1 | **serveur** | La ligne « Horaires » lit `horaires_acces` (`InterventionFieldExecution.jsx:604`). Cette clé manque dans `CLES` de `core/texte_libre.py`, où `acces_instructions` figure |
| Retour sans réseau, page en anglais | **reproduit, hors lane** | `components/layout/Header.jsx:240` charge `BoutonTachesIci` à la demande, hors de toute barrière d'erreur : sans réseau, « Unexpected Application Error! » remplace l'application. Remède : une barrière au rendu vide autour de ce bouton |

**Version installée** : le service worker garde les 666 fichiers de code de l'application (vérifié dans `sw.js` bâti) ; la page anglaise ne devrait donc pas y sortir. Lu, pas essayé.

**Reste** : ouvrir « Ma journée » hors ligne SANS aucun geste gardé affiche encore « Connexion perdue » une fois. C'est l'affaire du cadre : rendre ses appels muets, ou ne pas afficher ce message dans `api/axios.js` quand `navigator.onLine === false`.

**Garde `check_frontend_query_params.py`** : l'option muette est écrite à l'appel de la check-list ; garde verte.

**Gardes rouges sur des fichiers que cette lane ne touche pas** : `check_forme_code.py` (`PlanificationPage.test.jsx`, 2 089 lignes) et `check_platform.py` (marque en dur dans `routes.meta.js`).

Rouges aussi hors lane : `LeadCardDensity.apx2.test.mjs` (une couleur en dur dans la feuille de style du calepinage) et `check_test_placement.py`, qui attend au pli les tâches cochées citant les fichiers de test neufs. `check_openapi_schema.py` ne se joue pas ici (Django absent).

**Vérification** : 1 903 tests vitest verts (périmètre chantiers), les quatre tests neufs du tour 7 rouges sans le correctif ; `node --test` : tout vert sauf le test de la carte de lead ci-dessus. Vu à 390 × 844 sur un serveur simulé ; pile réelle, version installée et téléphone non rejoués.

## Suite : verdict du tour 8

**Touché hors de mes fichiers**, à relire d'abord :
- `frontend/src/api/axios.js`, une ligne : quand le téléphone se sait hors ligne, une LECTURE sans réponse ne lève plus « Connexion perdue ». Une écriture perdue se dit toujours. **Cela vaut pour tout l'ERP.**
- `features/adminops/adminopsApi.js` (`trackerUsage`) et `api/crmApi.js` (`enregistrerNavigateurEquipe`) : ces deux envois de fond du cadre sont muets.
- `terrain/saisiesEnAttente.js` et `offline/useFieldOutbox.js` : voir T8-TOIT-1 et T8-TOIT-2.

La pile jugée (`6fbe5d202a`) ne contenait pas `723e357eb9`, le correctif du tour 7 pour T4-FIN-2.

| Point | État | Constat |
|---|---|---|
| T4-FIN-2 | corrigé | Émetteur : `api/axios.js`, texte dans `lib/voice.js:37`, levé par les lectures du cadre de l'ERP et non par « Ma journée ». Le tour 7 couvrait l'écran ouvert après un geste gardé ; la ligne ci-dessus couvre aussi l'ouverture sans aucun geste |
| T5-TOIT-3 | corrigé | Une photo prise compte tout de suite : « 1 à envoyer · 1 sur 4 », puis « 1 sur 4 » une fois partie |
| T8-TOIT-1 | corrigé | Le message de refus d'une coche se retire quand le renvoi réussit, sur le toit comme dans la check-list (message et texte sous l'étape) |
| T8-TOIT-2 | corrigé | Ce qui a été refusé repart seul après 15 s, 30 s, 1 min, 2 min puis 5 min, écran resté ouvert. Après cinq essais, « N en échec » attend un appui. Un conflit ne repart jamais seul ; une photo ou un mot ne repart seul que si la panne vient du serveur (5xx) |
| Garde « MUET » | fermée | `9ba09259d3` ; garde verte |
| `tour2.test.jsx:230` | corrigé à la cause probable | Le test attendait déjà avec `findBy…`. Si le réseau tombait entre le premier rendu et la pose de l'écouteur, l'événement était perdu : `useFieldOutbox` relit maintenant l'état du réseau en posant l'écouteur. Rouge de CI non reproduit ici ; six passages verts pendant que la suite entière tournait |

**Limite de T8-TOIT-2** : la file des gestes ne garde pas le code du refus. Une coche refusée pour un vrai motif est donc aussi retentée, cinq fois au plus.

**Tests changés de sens** : les tests de la check-list doublent maintenant `cocherChecklistMuet` ; l'un attend le message avec son identifiant.

**Rouge venu de la branche commune, non touché** : `PlanificationPage.droits.test.jsx` (P45-02), rouge aussi sans mes changements.

**Vérification**, après fusion de `dev-l5-chantiers-lot3` : vitest entier, 16 041 verts et 3 rouges, tous sur des fichiers d'autres lanes ; après une seconde fusion de la branche commune, périmètre chantiers, `src/api` et `src/lib` : 2 143 verts, 1 rouge (ci-dessus) ; `node --test`, 4 759 verts, 0 rouge ; eslint propre sur les chantiers, les interventions et `src/api` ; gardes vertes : paramètres de requête, contrat d'API, erreurs, propriété, étapes, plateforme, forme du code, doublons. `docs/api-contracts.md` régénéré (une entrée). Vu à 390 × 844 dans l'application bâtie, serveur simulé : photo prise, coche hors ligne, coche refusée puis renvoyée, renvoi seul après 15 s, fin de journée hors ligne puis « Ma journée ». Pile réelle et téléphone non rejoués.

## Suite : verdict du tour 9

**À décider par l'orchestrateur, dans `MaJourneePage.jsx`, non touché comme demandé** : la page « Fin de journée » (`FinDeJourneePage`) vit dans ce fichier.
- Ligne 1672, `Chargement…` : cet écran d'attente n'a pas de bouton retour. Il dure désormais 1 s au plus quand une copie existe ; sans aucune copie (première ouverture, réseau muet), il dure encore jusqu'à 20 s. Remède : y ajouter le bouton « Retour à Ma journée » (`onClick={() => navigate('/ma-journee')}`).
- Lignes 818 et 1637, les deux lectures de la tournée : elles ne montrent la copie qu'après un échec. La couche partagée leur rend maintenant la main en 1 s ; un affichage immédiat, à 0 s, demande de lire la copie avant l'appel dans ces deux fonctions.

**Touché hors de mes fichiers** : `api/installationsApi.js` (`getMaTournee`, modifiée et non ajoutée), `api/axios.js` (une ligne : note qu'une saisie de chantier vient d'être acceptée), `features/offlinesync/PrechargementTournee.jsx` et `mobile/AFaireAujourdhui.jsx` (`sansRepli` : ces lectures de fond n'ont pas de copie à montrer et attendent la réponse), `components/layout/Layout.test.jsx` (l'option `sansRepli` ajoutée à l'appel attendu), `terrain/saisiesEnAttente.js`.

**Nouveau fichier de code** : `frontend/src/features/offlinesync/lectureRapide.js`, la même attente courte pour « Ma journée », « Fin de journée » et « Sur le toit ».

| Point | État | Constat (application bâtie, serveur simulé qui ne répond jamais) |
|---|---|---|
| T9-FIN-1 | corrigé, sauf la ligne 1672 ci-dessus | « Fin de journée » : journée gardée, « données de 16:44 » et bouton retour après 1,0 s (20 s avant), carte des photos à 1,3 s. « Ma journée » ensuite : « Données gardées de 16:44 » à 0,4 s. « Sur le toit » : 0,6 s. La requête continue derrière ; sa réponse remplace la copie sur « Fin de journée » et « Sur le toit ». « Ma journée », non touchée, la reprend à sa relecture toutes les 10 s |
| T9-FIN-2 | corrigé | Sur « Fin de journée », le bandeau se pose sous l'en-tête (y 74, l'en-tête finit à y 66). Il recouvre le haut de la carte « Aujourd'hui » le temps du message |
| T8-TOIT-1, carte | corrigé | Si le renvoi était accepté avant la sortie du message, plus rien ne le retirait. Le message ne sort plus dans ce cas, et tout message de refus se retire dès que la saisie quitte la file. Je n'ai pas reproduit les 4,5 s sur l'application bâtie : le message y partait déjà en 0,3 s |

**Garde-fou** : dans les 3 s qui suivent une saisie de chantier acceptée, la relecture attend la vraie réponse, comme avant. Sans cela, une relecture lente rendait la vieille copie et le statut « Terminée » ne suivait plus.

**Conséquence à connaître** : sur un réseau lent mais vivant (réponse en plus de 1 s), « Ma journée » montre d'abord « Données gardées de HH:MM ».

**Changé depuis le tour 8 sur les points non joués** :
- T4-FIN-1 (mot sans réseau) : comportement inchangé. Un mot refusé par une panne du serveur (5xx) repart maintenant seul, à 15 s puis de plus en plus espacé.
- T4-FIN-3 et T5-FIN-1 (refus lisible, rien ne couvre la carte du mot) : code du refus et du défilement inchangé. Seul le bandeau commun est descendu sous l'en-tête.
- T6-FIN-1 (montant masqué dans le mot) : rien changé ; le besoin côté serveur reste ouvert.

**Tests ajoutés** : réseau muet (copie, réponse tardive, sans copie, après une saisie) dans `gardeSurLeTelephone.test.jsx` ; page réelle en réseau muet dans `FinDeJourneePage.test.jsx` ; message de refus dans `InterventionFieldExecution.horsLigne.test.jsx` ; place du bandeau dans `FinDeJournee.test.jsx`. Aucun fichier de test neuf de plus.

**Garde rouge venue de la branche commune, non touchée** : `check_forme_code.py` (`apps/documents/tests/test_contrats_api.py`, 2 001 lignes). `check_test_placement.py` cite toujours mes trois fichiers de test neufs du tour 8 (lignes à écrire au plan, en tête de ce rapport) et des fichiers d'autres lanes.

**Contrôles du tour 9**, après fusion de `origin/dev-l5-chantiers-lot3` : vitest entier 16 100 verts, 1 rouge (`Layout.test.jsx`, dû à l'option `sansRepli` : attente adaptée). Après ces dernières retouches et une seconde fusion de la branche commune, le périmètre seul a été rejoué (chantiers, interventions, hors ligne, `api`, `lib`, `layout`, styles) : 2 410 verts, 0 rouge ; pas la suite entière. `node --test` : 4 759 verts, 0 rouge.
