# Lot 3 : les 48 comportements figés et le gel K10 (vérificateur adverse)

HEAD `caa1c4979e`. Lecture seule. **Tests NON lancés** : les verdicts sur les tests viennent de la lecture du code.
Source des 48 : `docs/audits/l5-chantiers/inventaire/I3-parcours-et-decisions.md` §2.
`B` = `backend/django_core/apps`, `I` = `B/installations`, `F` = `frontend/src/features/installations`.

## Résultat

- **TIENT 45, CHANGÉ PAR DÉCISION 2 (n° 8 et 9), CASSÉ 1 (n° 37).**
- Les deux fichiers figés sont intacts : `git diff --stat origin/main...HEAD -- test_gel_l5_chantiers.py test_regime.py` ne rend rien.
- Gel K10 : 26 tests lus, aucun ne me paraît devoir tomber ; aucune attente à réaligner.

## Constats

### A. BLOQUANT : n° 37 cassé sur l'écran Réception (geste gelé désactivé au Directeur)

- **Où** : `F/reception/ReceptionChantier.jsx:236` (`tropTot`), `:239` (`peutSigner = gesteOuvert && !tropTot`), `:483` et `:486` (`disabled={!peutSigner}`). Aucun `useEstDirecteur` dans le fichier.
- **Ce que fait le code** : avant « Installé », les deux boutons de signature sont grisés pour tous, Directeur compris.
- **Ce qu'il doit faire** : ACHT1428 (`DECISIONS-2312.md:22`) dit « le Directeur passe outre ». Le serveur le permet (`I/regles_etape.py:176`, `B/documents/views_contrats.py:370-382`). La règle 37 interdit de désactiver un geste gelé au Directeur : le 409 marqué puis le dialogue commun doivent pouvoir s'ouvrir.
- **Scénario** : le Directeur ouvre la Réception d'un chantier « En cours », PV en brouillon. « Faire signer la réception » est gris : aucune requête ne part, aucun dialogue.
- **Aggravant** : le commentaire `:240-242` (« le serveur n'a aucune garde ») est devenu faux, et le test « aucun chemin de signature, même pour le Directeur » de `ReceptionChantier.test.jsx` fige le mauvais comportement (chantier « Signé », Directeur, bouton attendu inactif).
- **Nuance** : le même grisage existait sur `origin/main`, légitime alors puisque le serveur n'avait pas de garde. C'est la garde du lot 3 qui en fait un écart. Un détour existe : l'onglet Contrats (`frontend/src/pages/installations/contrats/ContratsChantier.jsx:218-222`).

### B. SÉRIEUX (hors des 48) : une réserve retirée compte encore comme ouverte

- **Où** : `I/views/commissioning.py:439-442` écrit `retiree_le/par/motif` ; le statut reste « ouverte » (`I/models_field.py:487`). `I/services.py:2768 reserves_ouvertes` filtre le seul statut. `grep retiree_le` : aucun lecteur ne l'exclut (seuls le modèle, la vue de retrait et `selectors_recette.py`, qui sert l'information).
- **Doit** : ACHT1528 (D-CHL5-29), « une réserve retirée ne compte plus dans les réserves ouvertes ni dans le PV à émettre » (`briefs/srv-fiche.md:55` ; même phrase dans `models_field.py:486-488`). Le constructeur l'avait signalé « à router » (`rapports/srv-fiche.md:16`) : rien ne l'a repris.
- **Scénario** : chantier industriel « Installé », réserve bloquante saisie par erreur. Le bureau la retire avec motif : 200. Le passage à « Réceptionné » est encore refusé pour elle (`raison_reserves_bloquantes`, `services.py:2782`), et `reserve_contrat` (`:2801`) la sert encore `statut: ouverte`.
- **Visible par le client** : le PV de recette industriel imprime « Réserves ouvertes » (`B/documents/builders.py:708-724`) depuis `I/selectors.py:3120`, sans exclure les retirées : une réserve saisie par erreur puis retirée figure encore dans le document remis.
- **Écran absent** : `grep` de `retirerReserve`, `reserves/…retir`, `retirer-reserve` dans `frontend/src` : aucun résultat, alors que `TACHES.md:21` confie l'écran à « reception ».

### C. À TRANCHER par l'orchestrateur (pas un CASSÉ) : portée de D-CHL5-17

« Matériel commandé exige un bon ENVOYÉ » n'est appliqué qu'à l'avance automatique (`I/regles_etape.py:19-49`). Un passage manuel Signé vers Matériel commandé sans aucun bon reste accepté, et le gel le fige (`test_un_pas_en_avant_puis_recul_permis`, l.191). Si la décision vise aussi le geste manuel, ce test et `test_sans_besoin_ni_bcf_avance_a_materiel_commande` (l.376) sont à réaligner.

## Les 48

« Diff vide » = `git diff --stat origin/main...HEAD` ne rend rien pour cette app : comportement inchangé, non relu ligne à ligne. Vérifié vide : `core`, `stock`, `achats`, `ventes`, `roles`, `sav`, `offlinesync`. Dans `documents`, seul `views_contrats.py` change (+10 lignes, plus un test).

| n° | Comportement | Verdict | Preuve |
|---|---|---|---|
| 1 | Un chantier par devis | TIENT | `I/models_installation.py:363-370` (contrainte unique) ; `I/services.py:834` |
| 2 | Annulé = drapeau, pas une étape | TIENT | `I/views/installation.py:760-784` |
| 3 | Sortie de « Signé » refusée, preuve jamais supprimée | TIENT | `B/crm/fiche_funnel.py:112-120`, hors diff (le diff de `crm` ne touche que les collègues assignables et le nom du commercial) ; ventes diff vide |
| 4 | V2 acceptée : nomenclature et réservations réalignées avant « Installé » | TIENT | `I/services.py:700`, `:811`, `:873`, hors diff |
| 5 | Désacceptation refusée si bon envoyé ou DA commandée | TIENT | ventes et achats diff vide ; ligne exacte non localisée |
| 6 | Instantané figé de la version acceptée | TIENT | `B/calepinage/services/asbuilt.py:39`, `:192` |
| 7 | Chantier d'essai avancé : retour matériel puis annulation | TIENT | `I/services.py:752 annuler_chantiers_desaccepte` |
| 8 | Un pas à la fois ; annulé figé ; réouverture Directeur + motif | **CHANGÉ PAR DÉCISION D-CHL5-21** | `I/regles_etape.py:64-147` : saut en avant seulement, Directeur seulement, chaque pas joué. Règles de base inchangées : `I/services.py:5962`, `:6025`, `:3170` |
| 9 | « Matériel commandé » | **CHANGÉ PAR DÉCISION D-CHL5-17** | `I/regles_etape.py:19-49` ; `B/achats/selectors.py:15-49` ; `B/stock/views/bon_commande_fournisseur.py:150-163`. Voir constat C |
| 10 | Checklist figée à la création | TIENT | `I/services.py:431`, hors diff |
| 11 | Synchro terrain par `/installations/sync/`, conflits | TIENT | `I/field_sync.py:298` ; `B/offlinesync/conflicts.py:28` diff vide |
| 12 | Montants DA masqués, prix d'achat hors droit invisible | TIENT | `I/serializers.py:1575` |
| 13 | Technicien : aucun prix de vente | TIENT | `I/views/installation.py:255-275` ; écrans terrain relus : aucun prix ; `ReceptionChantier.jsx` ne lit l'argent qu'avec `peutLireVentes` |
| 14 | GPS jamais à l'insu, purge 30 jours | TIENT | `I/gps_tracking_service.py:66-160`, `:299`, `:667` ; puce toujours rendue, `F/GpsTrackingToggle.jsx:28`, `:202` |
| 15 | Parc SAV à la réception, biens à l'unité | TIENT | sav diff vide ; code de création hors des trois blocs modifiés de `services.py` |
| 16 | Garantie d'un remplacement | TIENT | `B/sav/services.py:896`, `models.py:417`, diff vide |
| 17 | Garantie « à confirmer », jamais facturée d'office | TIENT | `B/sav/models.py:1090`, `services.py:2799`, diff vide |
| 18 | Réception définitive, plancher de date ; signature client refusée sur annulé seulement | TIENT | `I/services.py:2923` ; `I/views/installation.py:1128-1142`, `:1859`. ACHT1428 ne garde que l'émission de l'acte |
| 19 | Parc visible par qui voit le chantier | TIENT | `B/sav/views.py:350`, `:2151`, diff vide |
| 20 | F11 ne libère que ses produits | TIENT | `I/field_capture.py:459` ; `I/services.py:1390` |
| 21 | Module désinstallé : rien créé | TIENT | `I/receivers.py:37-51` |
| 22 | Lecture = droit du module ; recette = droits chantiers | TIENT | `I/views/installation.py:263-270` ; `B/roles/permissions_registre.py:785` ; `B/ventes/views/commissioning.py:33` |
| 23 | Lien de compte rendu 90 jours, révocable | TIENT | `I/public_views.py:221`, `:248-258` |
| 24 | Plan de pose lisible par qui lit le chantier | TIENT | `I/calepinage_retenu.py:43-46`, `:94` |
| 25 | Aucun prix d'achat dans les listes blanches du PV | TIENT | `B/documents/builders.py:404`, `:687`, `:853`, hors diff ; `I/suivi_client.py:40` |
| 26 | Quatre actes à la création, 30 jours, pas de pénalité | TIENT | `B/documents/contrats/`, hors diff |
| 27 | Signataire : nom et qualité du modèle société | TIENT | `B/documents/contrats/contenu.py:916`, `:1212`, hors diff |
| 28 | Français et arabe | TIENT | `B/documents/contrats/contenu.py:211`, hors diff |
| 29 | Un seul logo | TIENT | `B/ventes/selectors_calepinage.py:1775`, diff vide |
| 30 | Textes retirés non remis | TIENT | `B/documents/contrats/textes.py:44`, hors diff |
| 31 | « Régénérer » : tout ou rien | TIENT | `B/documents/contrats/services.py:598`, hors diff |
| 32 | Durée de garantie réglable en brouillon | TIENT | `B/documents/contrats/`, hors diff |
| 33 | Client société : raison sociale et ICE | TIENT | `B/documents/contrats/contenu.py:494-520`, hors diff |
| 34 | Remise par lien 30 jours, jamais le quitus à signer | TIENT | `B/documents/contrats/liens.py:21`, `:69` ; `services.py:678` |
| 35 | Acte émis ou signé : rien d'autre requis | TIENT | `B/documents/contrats/services.py`, hors diff |
| 36 | Quitus refusé tant que la vente n'est pas réglée | TIENT | `B/documents/contrats/services.py:308-314` |
| 37 | Gel = règle d'équipe ; jamais désactivé au Directeur | **CASSÉ** | `F/reception/ReceptionChantier.jsx:236-239`, `:483`, `:486`. Constat A. Conforme sur la fiche, le kanban et l'onglet Contrats |
| 38 | Qui est Directeur | TIENT | `backend/django_core/core/passe_outre.py:53-66`, diff vide |
| 39 | Suppression par le Directeur ; champs gelés en passe-outre | TIENT | `I/suppression_chantier.py:202` ; `I/serializers.py:716` ; `I/views/installation.py:541-544` |
| 40 | Jamais outre : société, lecture, vérité, numéro, stock | TIENT | saut du Directeur : chaque pas repasse par `changer_statut_chantier` (`I/regles_etape.py:88-119`) |
| 41 | Facture jamais bloquée par la quarantaine | TIENT | ventes et stock diff vide |
| 42 | Écart d'inventaire, RAS-TVA | TIENT | `B/ventes/domain/encaissements.py:1202`, diff vide |
| 43 | 60 % avant la pose, sans lire la trésorerie | TIENT | `B/ventes/quote_engine/conditions_commerciales.py` (`materiel: 60`) ; `I/jalon_reception.py` (« appro » exigible à « Matériel commandé », lu dans l'échéancier) |
| 44 | PDF client par `/proposal`, sans prix d'achat | TIENT | ventes diff vide |
| 45 | Refus en clair | TIENT | `B/documents/views_contrats.py:137`, `:380` ; `InstallationDetail.jsx` affiche `err.statut[0]` |
| 46 | Rampe bleu vers or, maquette v2 | TIENT (non jugé à l'œil) | aucune contradiction lue ; relève des relecteurs d'écran |
| 47 | « Construit » = capture comparée par un relecteur neuf | TIENT (règle de procédé) | non vérifiable par le code |
| 48 | Rien déployé par la lane | TIENT (règle de procédé) | aucun fichier `deploy/`, `.github/` ni compose dans le diff ; l'absence de déploiement n'est pas vérifiable d'ici |

## `test_gel_l5_chantiers.py`, test par test (par lecture)

| Classe::méthode | l. | Passera ? |
|---|---|---|
| SeptPasFigesTests::test_ordre_canonique_et_libelles | 105 | oui |
| SeptPasFigesTests::test_statuts_herites_et_rabattement | 111 | oui |
| MatriceTransitionsTests::test_matrice_sept_par_sept | 138 | oui : la matrice de base ne change pas |
| MatriceTransitionsTests::test_chantier_annule_refuse_tout_autre_statut | 150 | oui |
| MatriceTransitionsTests::test_statut_herite_compte_comme_son_canonique | 159 | oui |
| RefusHttpTests::test_saut_en_avant_409_texte_exact | 184 | oui |
| RefusHttpTests::test_un_pas_en_avant_puis_recul_permis | 191 | oui (constat C) |
| RefusHttpTests::test_recul_de_deux_rangs_409 | 197 | oui : le saut ne vaut qu'en avant |
| RefusHttpTests::test_annule_409_texte_exact | 203 | oui |
| ReouvertureClotureTests::test_verrou_pose_a_l_entree_et_date_cloture | 227 | oui |
| ReouvertureClotureTests::test_sans_motif_409_texte_exact_pour_tous | 231 | oui |
| ReouvertureClotureTests::test_non_directeur_avec_motif_403 | 239 | oui |
| ReouvertureClotureTests::test_directeur_avec_motif_200_note_et_verrou_leve | 246 | oui |
| ReouvertureClotureTests::test_reouverture_vers_n_importe_quel_rang | 256 | oui |
| GardeAcompteTests::test_patch_planifie_sans_acompte_409_texte_exact | 307 | oui |
| GardeAcompteTests::test_motif_vide_refuse_motif_rempli_passe_avec_note | 315 | oui |
| GardeAcompteTests::test_planifier_pose_409_corps_exact_et_aucun_motif_accepte | 330 | oui |
| GardeAcompteTests::test_planifier_pose_date_passee_409 | 360 | oui |
| GardeMaterielCommandeTests::test_sans_besoin_ni_bcf_avance_a_materiel_commande | 376 | oui : appelle le service inchangé (`I/services.py:6158`) ; constat C |
| PasseOutreConstantesTests::test_constantes | 396 | oui |
| PasseOutreChampsGelesTests::test_equipe_400_directeur_409_marque_puis_200_journalise | 424 | oui |
| EffetsDesPasTests::test_reservation_a_la_creation_sortie_a_installe | 465 | oui |
| EffetsDesPasTests::test_installe_rejoue_ne_ressort_rien | 480 | oui |
| EffetsDesPasTests::test_dates_estampillees_au_fil_des_pas | 486 | oui |
| EmpreintesContratsTests::test_sha256_des_cinq_contrats | 521 | oui : empreintes des cinq fichiers commités recalculées, égales |
| ContratEtapesChantierTests::test_cles_servies_egales_a_l_echantillon | 539 | oui |

`test_regime.py` : budgets de requêtes l.409, 466 et 500 attendus tenus. Les lectures ajoutées (`I/carte_chantier.py:328-367`) se font par page, pas par chantier. À confirmer par l'exécution.

## Non regardé

- Aucun test exécuté, aucune comparaison visuelle.
- N° 3, 5, 6, 10, 15 à 17, 19, 20, 22, 24, 26 à 36, 41, 42, 44 : établis par l'absence de diff et un repère dans le code, sans relecture complète.

## OPTIONNEL

- `I/regles_etape.py:193 garder_emission_pv_reception` n'est appelé que par des tests.
- N° 38 : l'inventaire nomme un droit `passe_outre_directeur` ; le code lit `journal_activite_voir`. Antérieur au lot 3.
- `mise-en-service` et `avancer-etape` (`I/views/installation.py`, vers l.736 et l.1971) rendent un 409 non marqué au Directeur. Antérieur au lot 3.
- `equipe.py::retirer_indisponibilites` et `photos_client.choisir` suppriment des lignes en base.
