# Les 48 comportements gelés, contrôle du tour 4

Vérificateur neuf, lecture seule, 24/12/2026. Tête vérifiée : `64dc35c64237ed86a830f6ab560c6835b7112ab2`, comparée à `origin/main` = `cf030ad5a9`.
La tête a bougé pendant le contrôle (départ `2763d62d61`) : ces 25 fichiers ne touchent que `frontend/` et `docs/CODEMAP.md`. Le serveur est identique ; l'écart d'écran a été relu.

**Résultat : 0 CASSÉ, 1 MENACÉ (n° 14), 2 CHANGÉS PAR DÉCISION (n° 8 et 9), 42 TIENNENT, 3 non établissables par le code (n° 46, 47, 48).**
S'y ajoute 1 ligne MENACÉE du gel K10 : l'estampille de « Planifié ».

La liste des 48 n'est pas dans `lot1/GEL-K10.md` (18 lignes, 7 points « surprenants », 26 tests). Elle est dans `inventaire/I3-parcours-et-decisions.md` §2, l. 194-257 ; le contrat de sortie la cite au critère K11. Les deux listes sont traitées ici.

## 1. MENACÉS

### N° 14, GPS « jamais à l'insu » : l'accord d'un technicien peut servir à un autre sur un téléphone partagé

Introduit par le commit `1d69085088` (T4-J4), dans `frontend/src/pages/interventions/MaJourneePage.jsx::MaJourneePage`.

- L. 829 et 894 : l'accord est gardé dans l'appareil sous la clé fixe `('consentement-gps', 'moi')`, sans utilisateur ni société.
- L. 833-835 : si l'appel `mon-consentement` échoue, quelle qu'en soit la cause (pas seulement le réseau), l'accord gardé « actif » est repris.
- L. 931-932 : une intervention servie `a_accepter` est alors passée comme `actif` à `GpsTrackingToggle`, qui lance `watchPosition`.
- Rien ne vide cette copie à la déconnexion : aucun appel de `readCache.vider()` dans `frontend/src` (les deux seuls `.vider()` trouvés sont ceux des copilotes). `offline/fieldOutbox.js::purgeOutboxes` vide les files à `taqinor:auth-logout`, pas cette copie.

Scénario : A accepte puis se déconnecte. B se connecte sur le même téléphone, son appel échoue, sa tournée dit `a_accepter`. B ne voit pas la notice ; sa position est lue et mise en file sur le téléphone.

Ce qui limite :
- la puce « Suivi actif » reste visible ;
- le serveur refuse les positions tant que B n'a pas accepté (`views/gps_tracking.py::_garde_consentement`, l. 382-390).

Ce qui reste : si B accepte plus tard, les positions gardées avant son accord partent, et `ping_lot` ne compare pas leur heure à celle de l'accord.

Avant ce commit, un appel en échec laissait « rien » et la carte demandait l'accord. Aucun test ne le voit : `MaJourneePage.tour4.test.jsx` (l. 102-118) ne couvre qu'un seul utilisateur. Établi par lecture, pas rejoué dans un navigateur.

Correction possible : une clé par utilisateur, vidée à `taqinor:auth-logout`.

### Gel K10, ligne « dates » : l'estampille de « Planifié » n'est pas remise « à l'identique »

- **La colonne : oui.** `services.py:5706` porte de nouveau `PLANIFIE: 'date_pose_prevue'`, et `_stamp_statut_dates` (l. 5713) écrit la date du jour si elle est vide, comme sur `origin/main`.
- **Le comportement servi : non.** La fonction appelle aussi `marquer_estampille` et écrit `custom_data['date_pose_estampillee']` (`date_de_pose.py:28,67`). La fiche sert ensuite `date_pose_prevue: null` pour une simple estampille (`serializers.py`, `to_representation`, l. 774). Le planning, le retard, le fil, l'état de préparation et le contrat (« Date de pose à convenir ») l'ignorent aussi.
- **Le gel ne le voit pas** : `EffetsDesPasTests.test_dates_estampillees_au_fil_des_pas` (l. 499) lit seulement l'attribut en base.
- La nouvelle règle est voulue et testée ailleurs (`tests_acht_replanifier.py:166-209`), et décrite dans `rapports/srv-fiche.md:91-103`. Je n'ai trouvé aucune décision nommée qui la porte.

À faire : corriger la phrase « remise à l'identique (d9a29567d8) » du contrat de sortie (l. 98) et y nommer la règle.

## 2. Les fichiers de test du gel

- `test_gel_l5_chantiers.py` : 14 insertions, 1 suppression (l'aide `_bon_envoye()`, l. 171, utilisée l. 200 et 462). **Aucune valeur attendue changée.** Cela correspond aux quatre attentes nommées au contrat de sortie, l. 93-97.
- `test_regime.py` : aucun changement.
- Empreintes des cinq contrats : conformes sur le contenu git.

**Exécuté.** Les trois classes sans base (4 tests), avec `weasyprint` remplacé par un mock car absent de ce poste :
- `SeptPasFigesTests` et `PasseOutreConstantesTests` passent.
- `EmpreintesContratsTests` échoue sur ses 5 fichiers. Cause locale : fins de ligne Windows sur le disque. Quatre fichiers ont été revérifiés, en LF sur le disque et dans git ; `acte_public.json` dans git seulement. Tous conformes.
- `raison_machine_etats` sur les 49 couples de statuts, sans base : aucun écart avec la règle « un pas à la fois ». Chantier annulé : tout autre statut refusé.

**Non exécuté** : toutes les classes du gel qui demandent la base (22 des 26 tests).

## 3. Tests du gel trop lâches

| Test | Ce qu'il ne voit pas | Couvert ailleurs |
|---|---|---|
| `GardeMaterielCommandeTests.test_sans_besoin_ni_bcf_avance_a_materiel_commande` (l. 385) | Il appelle `avancer_materiel_commande_si_couvert` avec un défaut qu'aucun appelant de production n'utilise. Il reste vert sans bon envoyé, alors que la production l'exige (ACHT1531). | `tests_revue_chantier_appro.py:292,316` |
| `RefusHttpTests.test_saut_en_avant_409_texte_exact` et `test_recul_de_deux_rangs_409` (l. 191, 206) | Joués comme Responsable seulement. Le Directeur reçoit maintenant un 409 marqué `passe_outre`. | `tests_acht_machine_etats.py:208,240,735` et suivants |
| `EffetsDesPasTests.test_dates_estampillees_au_fil_des_pas` (l. 499) | La date en base est la même, la valeur servie est vide. | `tests_acht_replanifier.py:166` |
| Aide `_bon_envoye()` dans `EffetsDesPasTests.setUp` (l. 462) | Le mock masque l'exigence du bon envoyé pour toute la classe. | `tests_acht_machine_etats.py:322,898,938` |

## 4. Table des 48

Chemins sous `backend/django_core/apps/`, sauf `frontend/`. « Inchangé » = aucun diff avec `origin/main` sur le fichier cité ou sur le passage cité.

| N° | Comportement | Verdict | Preuve |
|---|---|---|---|
| 1 | Un chantier par devis | TIENT | `installations/models_installation.py:366`, `services.py:839` |
| 2 | Annulé = drapeau | TIENT | `models_installation.py:268`, `views/installation.py:759` |
| 3 | Sortie de « Signé » refusée | TIENT | `installations/selectors_annulation.py:7-45` inchangé, `crm/fiche_funnel.py:122` |
| 4 | V2 réaligne nomenclature et réservations | TIENT | `services.py:704` |
| 5 | Désacceptation refusée si bon envoyé | TIENT | `selectors_annulation.py:7-45` inchangé |
| 6 | Instantané de la version acceptée | TIENT | `ventes/selectors.py:1567`, `calepinage/services/asbuilt.py:39` inchangés |
| 7 | Chantier d'essai avancé | TIENT | `services.py:757`, `receivers.py:69` |
| 8 | Un pas à la fois, annulé figé, réouverture Directeur + motif | CHANGÉ PAR DÉCISION D-CHL5-21 / ACHT1500 | `services.py:5985` inchangé pour l'équipe ; Directeur : `regles_etape.py:79,105,177,271`. Voir §5. |
| 9 | « Matériel commandé » = bons envoyés | CHANGÉ PAR DÉCISION D-CHL5-17 / ACHT1531 | `regles_etape.py:19,28,235,247`. Le bon envoyé est maintenant exigé aussi au passage manuel, dans le sens du comportement gelé. |
| 10 | Checklist figée | TIENT | `services.py:419` |
| 11 | Synchro terrain et conflits | TIENT | `installations/field_sync.py:56,568`, `offlinesync/conflicts.py:28` inchangé |
| 12 | Montants de demande d'achat masqués | TIENT | `installations/serializers.py:1601-1613` |
| 13 | Technicien sans prix de vente | TIENT | `prochaine_action.py:18`, `fil_chantier.py:177`, `synthese_chantiers.py:374`, `views/chantier_fiche.py:51` |
| 14 | GPS jamais à l'insu | **MENACÉ** | `frontend/src/pages/interventions/MaJourneePage.jsx:829-835,931`. Le reste tient : `gps_tracking_service.py:66,693`, 30 jours `models_gps_tracking.py:76`, journée finie `views/gps_tracking.py:185` |
| 15 | Parc SAV à la réception | TIENT | `services.py:5767`, `sav/services.py:135` inchangé |
| 16 | Garantie d'un remplacement | TIENT | `sav/services.py:896` inchangé |
| 17 | Garantie de pose « à confirmer » | TIENT | `sav/models.py:1090`, `sav/services.py:2818` inchangés |
| 18 | Réception définitive, signature client | TIENT | `services.py:2929,2964`, `views/installation.py:1125,1847` |
| 19 | Parc visible par qui voit le chantier | TIENT | `sav/views.py:350,2151` inchangé |
| 20 | F11 ne libère que ses produits | TIENT | `field_capture.py:459`, `services.py:1392` |
| 21 | Module désinstallé : rien créé | TIENT | `receivers.py:50` |
| 22 | Lecture = droit du module | TIENT | `views/installation.py:264`, `roles/permissions_registre.py:785` inchangé |
| 23 | Lien du compte rendu, 90 jours, révocable | TIENT | `public_views.py:238,278`, `views/intervention_liens.py:191` |
| 24 | Plan de pose, chaînes par numéro | TIENT | `views/installation.py:1269`, `calepinage_retenu.py:94` inchangé |
| 25 | PV client sans `prix_achat` | TIENT | `documents/builders.py:11,407,690,856` |
| 26 | Quatre actes, 30 jours, pas de pénalité chiffrée | TIENT | `documents/contrats/types.py:155`, `textes.py:7`, `gabarits.py:790` inchangés |
| 27 | Signataire = modèle de société | TIENT | `documents/contrats/contenu.py:925,1221` |
| 28 | FR + AR | TIENT | `textes_ar.py`, `libelles.py` ; relecture par un arabophone hors code |
| 29 | Un logo | TIENT | `rendu/composants.py:272-280` |
| 30 | Textes retirés | TIENT | `documents/contrats/textes.py` inchangé |
| 31 | « Régénérer » tout ou rien | TIENT | `documents/contrats/services.py:598` inchangé |
| 32 | Garantie réglable en brouillon | TIENT | `contenu.py:201` |
| 33 | Client société | TIENT | `contenu.py:488,528` |
| 34 | Remise WhatsApp, jamais le quitus | TIENT | `liens.py:21,59,64`, `types.py:187` inchangés |
| 35 | Acte émis : rien à ajouter | TIENT | `documents/contrats/services.py:107` inchangé |
| 36 | Quitus refusé tant que non réglé | TIENT | `documents/contrats/services.py:309-315` inchangé, `contenu.py:414` |
| 37 | Gel par statut, geste jamais masqué au Directeur | TIENT, avec remarque | CASSÉ au contrôle précédent, corrigé : `ReceptionChantier.jsx:325`, `KanbanView.jsx::refusDuDepot`. Remarque en §7. |
| 38 | Qui est Directeur | TIENT | `core/passe_outre.py::est_directeur` |
| 39 | Suppression, chantier clôturé | TIENT | `suppression_chantier.py:114,202` et `serializers_gel_cloture.py:66` inchangés |
| 40 | Jamais passé outre | TIENT | `regles_etape.py:177` ; filtrage par société relu dans le code neuf |
| 41 | Facture jamais bloquée par la quarantaine | TIENT | `ventes/domain/facturation_ops.py:254-326` inchangé |
| 42 | Écart d'inventaire, RAS-TVA | TIENT | `stock/services.py:3152,5782` inchangé |
| 43 | 60 % avant la pose | TIENT | `ventes/quote_engine/conditions_commerciales.py:55` inchangé, `garde_acompte.py` |
| 44 | PDF client par `/proposal` | TIENT | `ventes/urls.py:51,159` inchangé |
| 45 | Refus dits en clair | TIENT | messages de `regles_etape.py` et `views/installation.py`, `statuses.js::raisonRefusStatut` |
| 46 | Rampe bleu vers or, maquette v2 | NON ÉTABLI | visuel, hors de ce contrôle |
| 47 | « Construit » = comparé à la maquette | NON ÉTABLI | règle de travail, pas du code |
| 48 | Rien déployé par la lane | NON ÉTABLI | aucun fichier de déploiement repéré dans la liste du diff ; l'absence de déploiement ne se lit pas dans le code |

## 5. À faire nommer au contrat de sortie (n° 8)

D-CHL5-21 dit seulement : le Directeur peut **sauter** des étapes, ligne au journal, effets rejoués. Le code ajoute deux règles posées en cours de lot par l'orchestrateur ou un rejeu, pas par cette décision :
- le **recul** de plusieurs étapes est ouvert au Directeur (`regles_etape.py:105`, rejeu P42-04) ;
- le **motif est obligatoire** (`regles_etape.py:140`, « Décision de l'orchestrateur (24/12/2026) »).

Les points « surprenants » 2 et 6 de `GEL-K10.md` ne sont plus vrais : le Directeur a un 409 marqué, et un bon brouillon ne suffit plus.

## 6. Écart avec `figes-48.md` (tête `caa1c4979e`, lu après mon passage)

Il donnait 45 TIENT, 2 CHANGÉS, 1 CASSÉ.
- N° 37 : CASSÉ devenu TIENT.
- N° 14 : TIENT devenu MENACÉ, par un commit postérieur.
- N° 46 à 48 : je ne les compte pas comme tenus.
- Sa phrase « le saut ne vaut qu'en avant » est dépassée.
- Il ne relevait pas les tests trop lâches du §3.

## 7. Non couvert

- Les 22 tests du gel qui demandent la base ; aucun test d'écran lancé ; aucun navigateur ouvert.
- Pour les fichiers inchangés, le verdict repose sur l'absence de diff et sur le passage cité, pas sur une relecture complète.

## 8. FACULTATIF

- La colonne brute (jour du clic) est encore lue comme date de pose, comme avant le lot : `reporting/calendar.py:228-237` et `:507-510` (« Pose prévue », flux ICS), `dataimport/exports_view.py:85`, `installations/tasks.py:280`, `selectors_assistant.py:214-264`.
- Les chantiers passés à « Planifié » avant cette branche n'ont pas de marque : leur jour du clic reste servi comme date de pose.
- N° 37 : `fiche/ChampStatut.jsx` (l. 14-20) et `KanbanView.jsx::StatusMover` (l. 51-58) ne proposent pas au Directeur le recul de plusieurs étapes que le serveur permet ; seul le glisser le fait. Le commentaire « fermé à tous » de `ChampStatut` est faux.
- N° 38 : le nom `passe_outre_directeur` n'existe pas en production ; le code lit `journal_activite_voir`. Antérieur au lot.
- La copie de la tournée dans `readCache` n'est pas non plus séparée par utilisateur. Antérieur au lot.
