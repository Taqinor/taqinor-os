# Rapport du lot srv-regles (lot 3) — branche `lane/l5ch3-srv-regles`, 24/12/2026

Vérifications lancées à chaque commit (toutes vertes) : `python -m py_compile` ; `flake8 backend --max-line-length=120 --exclude=migrations,parked` → rien ; `lint-imports` → « Contracts: 22 kept, 0 broken » ; `python scripts/check_forme_code.py --base origin/main` → « OK — forme du code conforme (C20) » ; `python scripts/check_ownership.py` → « OK — 20593 fichiers, chacun à UN propriétaire ». Tests SANS base lancés : `manage.py test` sur `ContratChangerStatutTests`, `SautDEtapesReglesTests`, `PvReceptionAvantInstalleTests`, `TrancheExigibleTests` et, du gel, `SeptPasFigesTests`, `PasseOutreConstantesTests`, `EmpreintesContratsTests` → 25 tests, OK. **Tous les tests à base (TestCase) sont « non lancés »** (ni Docker ni base de test ici) : ceux que j'ai écrits, ceux du gel K10 et `test_regime.py`. La tenue du gel ci-dessous est établie par lecture, pas par exécution.

- **Contrat — `70c9b0ed`** : `contract_samples/chantier_changer_statut.json` + test de forme (`ContratChangerStatutTests`, lancé, vert). La clé qui dit « passable outre » est celle du mécanisme commun (`passe_outre`, `passe_outre_effet`, en-tête `X-Taqinor-Passe-Outre: directeur`) ; aucun écran n'a de dialogue à écrire.
- **ACHT1908 — `d61f026c`** : `commander-besoin` (bons au brouillon) ne fait plus avancer le chantier ; il reste « Signé » avec une phrase qui dit pourquoi, et avance si un bon de ce chantier est déjà envoyé. Appelants trouvés : `views/installation.py::_avancer_materiel_commande` (seul appelant en `exiger_couverture=False`, corrigé), `stock/views/bon_commande_fournisseur.py::_mark_bcf_envoye` (à l'envoi, inchangé), le test du gel. Gel : `GardeMaterielCommandeTests.test_sans_besoin_ni_bcf_avance_a_materiel_commande` appelle le service directement, que je n'ai pas modifié → tient ; `tests_revue_chantier_appro::test_brouillon_ne_securise_pas_le_gate` et `::test_etapes_amorcees_materiel_commande_a_l_envoi` → tiennent (la phrase de la garde d'étape passe toujours en premier). Tests à base ajoutés dans `tests_revue_chantier_appro.py` : non lancés.
- **ACHT1514 — `ce1fa033`** : AUCUNE migration. Le jalon appro / pose que l'étape atteignait déjà porte maintenant, dans la même écriture, `tranche_echeancier='intermediaire'` quand la vente a encore à facturer une échéance de clé `materiel` / `livraison_materiel` (à « Matériel commandé ») ou `pose` / `installation` (à « Installé ») ; le rappel « à facturer » part une fois ; un recul remet le jalon non atteint (plus dans les tranches dues), même ligne au retour. L'échéancier standard 30/60/10 n'a pas de tranche de pose : rien n'est inventé à « Installé ». Colonne « À encaisser » : une tranche intermédiaire due n'y ajoute ni montant ni étape (`synthese_chantiers._a_encaisser` ne retient que acompte et solde) → D-CHL5-11 inchangée. Limite, champ qui manque si on veut mieux : `JalonProjet.tranche_echeancier` ne connaît que acompte / intermediaire / solde, donc deux tranches intermédiaires (matériel ET pose) ne se distinguent pas une fois l'une facturée ; il faudrait la clé de l'échéance sur le jalon (migration, lot `srv-terrain`). Rien n'est posé si le devis du chantier n'est plus la tête de sa vente. `TrancheExigibleTests` lancé, vert ; 3 tests à base non lancés.
- **ACHT1500 — `547a3941`** : saut en avant de plus d'un rang → même 409, même texte pour tous (`raison_machine_etats` non touchée) ; pour un Directeur, marqué passable outre avec la liste des étapes. Rejoué avec l'en-tête : chaque étape passe par `changer_statut_chantier` (gardes + effets), une transaction, une ligne au journal d'activité + une note à l'historique. Gel : `MatriceTransitionsTests` et `RefusHttpTests.test_saut_en_avant_409_texte_exact` (profil non directeur, sans en-tête) → tiennent ; `EffetsDesPasTests` (pas à pas) → inchangé. Conditions qui ne sont pas des gels de statut, pendant un saut : acompte avant planification, étapes bloquantes, site professionnel sans convention → chacune s'applique à son étape et ARRÊTE tout le saut (rien n'est écrit, le 409 nomme l'étape, non marqué) ; leurs motifs propres (`motif_override_acompte`, `motif_derogation_8221`) envoyés dans le même PATCH restent pris en compte ; aucune n'est levée en silence. Écart au brief : le mécanisme commun n'a pas de champ « motif » — la trace est la ligne de journal. Pas de saut par `mise-en-service` ni `avancer-etape` (PATCH seulement). `SautDEtapesReglesTests` lancé, vert (corps du 409 = contrat) ; 4 tests à base non lancés.
- **ACHT1428 — `a1d93bf1` puis `dd9d8aba`** : règle dans `apps/installations/regles_etape.py`, appelée par `apps/documents/views_contrats.py` (`POST documents/actes/<pk>/emettre/`, bureau et tablette : même route) sur précision de l'orchestrateur ; `contrats/services.py` non touché. Refus en clair (étape du chantier, étape qui manque) + `code: etat_invalide` ; Directeur : passe outre, ligne au journal. Chemins trouvés : cette route (gardée) ; modifier / régénérer un PV DÉJÀ émis (non gardés, voulu) ; lien public = signature d'un PV déjà émis ; ancien `GET documents/chantiers/<pk>/pv-reception/` refusait déjà ; **`POST chantiers/<pk>/signer-client/` (signature du bon de livraison) fige encore un ancien PV + BL en GED quelle que soit l'étape : NON gardé** (une dizaine de modules de test y signent à des étapes quelconques) → réponse de l'orchestrateur : reste NON gardé, une livraison se signe avant « Installé » et ce n'est pas le PV de réception. Test existant adapté : `documents/tests/test_contrats_rendu.py::test_d_chl5_18_emis_remis_et_signe_par_le_lien_sans_montant` (refus à « Signé », puis émission à « Installé ») — non lancé. Si le passe-outre est accordé puis que l'émission échoue pour une autre raison, la ligne de journal reste.

Fichiers hors de ma liste d'origine : créés `apps/installations/regles_etape.py` (les deux fichiers de ma liste sont des « murs » ≥ 2 000 lignes, la garde C20 interdit d'y ajouter) et le contrat ; touchés sur autorisation `apps/documents/views_contrats.py` et son test ; tests dans `tests_revue_chantier_appro.py` et `tests_adoc172_jalons_statut.py` (modules de test existants des fichiers touchés). Aucun fichier partagé append-only touché, aucune migration, gel et `test_regime.py` intacts.

Notes hors périmètre : à l'envoi d'un bon, le chantier n'avance que si les bons envoyés + le stock couvrent TOUT le manque (plus strict que « un bon envoyé ») ; le PATCH manuel « Signé → Matériel commandé » par un responsable reste permis (figé par le gel).

Correctifs demandés par l'orchestrateur après ce rapport : (a) le contrat `chantier_changer_statut.json` a la forme attendue par `scripts/check_api_shapes.py` (`endpoint` = verbe + chemin seul, clé `exemple` = le refus reçu par un Directeur, ex-`exemple_409_saut_directeur`) ; seul lecteur : `tests_acht_machine_etats.py`, adapté ; `python scripts/check_api_shapes.py` → « OK : 369 endpoint(s)… ». (b) `apps/installations/agent_actions.py` dit la règle du 23/12 (le chantier ne passe à « Matériel commandé » que lorsqu'un bon de commande de ce chantier est envoyé) ; carte de l'assistant régénérée (`python scripts/assistant_carte_erp.py --check` → « OK : carte de l'ERP à jour »). 36 tests sans base relancés, verts.

## Contre-vérification adverse à 3417bbf3dd — un commit et un test par point

**Ce qui n'est PAS fait (une ligne par point, à inscrire au plan)**
- Fiche SAV interne : la cause et le remède d'un ticket ne passent pas par le masque des montants (mineur de la contre-vérification, pas regardé).
- G4 : la note du fil qui recopie une réserve n'a pas de test par la route (prouvé par le code seulement).
- Légende d'une photo : une retouche par un autre que son créateur n'est pas tracée, le créateur reste l'auteur.
- Textes écrits avant le commit `4e12707f3c` (justification, valeur de fiche, désignation) : aucun auteur connu, lus masqués par tous sans le droit.
- Détecteur : arrêté ici. Limites connues laissées : « Facture 2025 payée », « Budget 2026 » (année sans « de »), « Prix 12 par pièce », « Montant 1 250 » sans devise ; score sur les batteries entières du vérificateur (80 + 150 phrases) non mesuré par moi.
- Document du client : une proposition chiffrée sans mot de défaut part en entier (« … au portail vert » perdu dans une consigne d'accès).
- Tous les tests par la route de ce tour : non lancés ici (pas de base), à juger par la CI.
- `check_forme_code` rouge sur `apps/documents/tests/test_contrats_api.py` (autre lot, commit `228ab5b8b6`).

**Limites écrites pour le contrat de sortie (auteur d'un texte, AUCUNE migration créée), champ par champ**
- Réserve — `description` : créateur (`created_by`) ; `resolution` : qui a levé (`levee_par`) ; `motif_retrait` : qui a retiré (`retiree_par`) ; puis la dernière retouche tracée.
- Mémo vocal — `transcript` : créateur, puis la dernière retouche tracée.
- Légende d'une photo — `caption` : créateur de l'annotation SEULEMENT. Limite : une retouche par quelqu'un d'autre n'est pas tracée (l'annotation n'a pas de journal) ; le créateur reste l'auteur.
- Justification d'une ligne de consommation, valeur d'une fiche, désignation d'un numéro de série : RIEN dans le modèle ; l'auteur est celui de la dernière retouche tracée au journal de l'intervention (ligne « Texte modifié : … », posée à chaque écriture en ligne ; hors ligne pour la justification). Limite : un texte écrit AVANT ce commit n'a pas d'auteur (lu masqué par tous sans le droit).
- Notes, consignes d'accès, horaires du chantier ; champs de l'intervention : dernier auteur au journal du champ (`TRACKED_FIELDS`). Limite : un champ non suivi par le journal n'a pas d'auteur ; je n'ai pas vérifié champ par champ lesquels sont suivis.
- Réserve rattachée à rien (ni intervention ni chantier) : pas de journal, donc créateur seulement.
- Conséquence visible : chaque retouche d'un de ces textes ajoute une ligne « Texte modifié : … » au journal de l'intervention.

| Point | Commit | Ce qui est fait | Test |
|---|---|---|---|
| **B1** — texte masqué qui écrasait l'original en ligne | `ecc8e8b155` | UNE fonction, `core.texte_libre.garder` (sur `ecrire`), lue par le mixin et par chaque action : valeur reçue qui contient la mention, ou valeur en base qui porte un montant que ce profil ne lit pas → champ IGNORÉ (valeur en base gardée, `champs_ignores`, trace). Branché sur : justification (`modifier_ligne_consommation`), mémo (`modifier_memo`), légende (`annoter_photo`), fiche (`renseigner_fiche`), résolution (réouverture ET levée d'une réserve), désignation d'un numéro de série (trouvée par la garde). `views/intervention.py` : croissance logique nette 0. | Garde `test_toute_action_qui_reecrit_un_texte_passe_par_la_regle` (introspection du code compilé, aucun source lu ; elle a trouvé `modifier_serial`) ; `test_une_action_par_la_regle_garde_l_original` ; par la route `test_le_technicien_relit_la_justification_qu_il_a_ecrite` (non lancé). 9 écritures de TRANSITION sont exemptées par une table nommée dans le test (annuler, réactiver, signer, retirer, rebut, fusion) : le champ y est posé par le changement d'état, pas retouché. |
| **G4** — le fil recopiait la réserve | `ecc8e8b155` | La note qui recopie une réserve (« Réserve levée : … », « Réserve retirée … ») est marquée (`log_note(cite='reserve')`) : elle n'est le texte de personne, donc qui lève la réserve la lit masquée comme tout profil sans le droit. | Par le code : `_de_la_ligne` rend `None` pour une ligne marquée ; pas de test par la route. |
| **Mineur** — faux `champs_ignores` | `ecc8e8b155` | Un champ en lecture seule renvoyé n'est plus dit ignoré. | `test_champ_obligatoire_reserve_renvoye_vide_ne_fait_pas_echouer` (bloc lecture seule). |
| **G2** — documents du client | `727cda44d5` | `pour_document` / `reserve_pour_document` ne regardent plus le profil : ni mention interne ni montant écrit, le défaut reste. Notes du contrat sur le PDF de maintenance (`templates/pdf/maintenance.html`, `apps/sav/pdf.py`) ; « Accès au site » du compte rendu (`intervention_pdf.py`). | `test_document_du_client_jamais_la_mention_interne`, `ReserveSurDocumentTests` ; par la route : `tests_ntsrv28` et le compte rendu des chantiers (non lancés). |
| **G3** — auteur | `4e12707f3c` | Voir les limites ci-dessus. | `test_auteur_porte_par_le_modele_sans_retouche` (sans base, vert). |
| **Détecteur** | `036a099fe1` | Sur-masquages d'abord, puis les prix manqués. | `ContreVerificationAdverseTests` (19 sans montant, 11 avec). |

CHOIX : trois tests affirmaient que le bureau imprime le montant sur un document du client ; ils affirment maintenant l'inverse — `core/tests/test_texte_libre.py` (`test_document_du_client_jamais_la_mention_interne`, `ReserveSurDocumentTests`), `apps/installations/tests_montants_reserves.py` (compte rendu : le Directeur n'y lit plus « 900 DH »), `apps/sav/tests_ntsrv28.py` (le rapport remis au client ne porte plus le montant pour le responsable ; la fiche interne, si). Ce dernier fichier est celui d'un autre lot : touché parce que ma règle change son attente.
CHOIX : sur un document du client, une proposition chiffrée SANS mot de défaut part en entier (« Gardien 900 DH, reste 4 500 à encaisser au portail vert. » → « Gardien. ») : « portail vert » est perdu avec elle. C'est la règle du figé n° 40 appliquée telle quelle aux consignes d'accès.
Non touché à dessein : le PV de réception et les actes (`reserves_pour_acte`, version avec / sans montant selon le droit) — autre chemin, hors de la demande ; G1 (`apps/visites`) et G5.
NON FAIT : le mineur « cause et remède non masqués dans la fiche SAV interne » (pas regardé, faute de temps dans ce tour).

**Détecteur — score final sur les deux listes citées** : sur-masquages cités (« Récupérer 1 échelle », « Reste 150 ml », « Facture de 2025 ») et leurs voisins : 19/19 en clair ; manqués cités (« négocié à 78k », « Budget client 90 000 maximum », « donné 300 au gardien », « manque 1 800 sur le règlement », « Vendu 1,2 million de dirhams » en entier, « Vendu à 81 000 », « 1,2 MDH », second nombre de « Payé 40 000 / 81 000 ») : 11/11 pris. Les tables antérieures (140 + 60 + 27 + dates) restent vertes. Je n'avais PAS les 80 + 150 phrases du vérificateur : le score sur ses batteries entières reste à mesurer par lui. Restes vus et laissés (ambigus) : « Facture 2025 payée », « Budget 2026 » (année sans « de » prise pour un montant), « Prix 12 par pièce » (pris).

**Exécuté** : 77 tests sans base verts ; flake8 propre ; `lint-imports` 22 tenus ; `check_tests_source_regex` vert ; `check_api_shapes` OK ; `check_ownership` OK ; `check_forme_code` : seul le constat hérité de `test_contrats_api.py` (autre lot). **Non lancé** : tout test par la route.

## Deux tests rouges en CI (shard 7, 7cae9bc6b8) — commit `a91623edad`

**(1) `test_champ_a_montant_d_un_autre_est_ignore` (SAV) : 400 au lieu de 200 — défaut du PRODUIT, corrigé.** `core/texte_libre.py::SansMontantMixin.to_internal_value` validait d'abord (`super()`), puis retirait le champ réservé : un champ obligatoire renvoyé vide échouait donc à la validation (`blank`) avant d'être ignoré. Maintenant, AVANT la validation, chaque champ réservé envoyé reprend sa valeur en base (`_sans_champs_reserves`), puis il est retiré de ce qui sera enregistré. Raisonnement ligne à ligne pour ce test : PATCH `{description: '', priorite: 'haute'}` par le Technicien → `TicketSerializer` a `SansMontantMixin` en tête de sa chaîne, donc son `to_internal_value` passe le premier ; l'objet existe, le Technicien est masqué ; pour `description`, `ecrire(ticket, 'description', '', tech, requête)` : la valeur en base porte « 900 DH », il n'est pas l'auteur (le ticket est créé par un autre dans le test), '' ≠ base → champ noté ignoré, rend `False` ; `data['description']` reprend le texte en base → la validation du champ passe ; `description` est retiré des valeurs validées ; `validate()` du ticket (l. 810-862) ne lit ni `description` ni `instructions` ; `priorite` est enregistrée → 200, `champs_ignores` porte `description`. Même chemin pour le texte masqué renvoyé et pour « Nouveau texte ». PUT : même reprise, donc pas de « champ requis ».
Prouvé sans base par `SerialiseurTests.test_champ_obligatoire_reserve_renvoye_vide_ne_fait_pas_echouer` (champ obligatoire non vide ; PATCH et PUT ; vide, masqué, autre texte, `null`) : vert. Portée : le correctif est dans le mixin, donc il vaut pour TOUS les sérialiseurs qui le portent (installations, SAV, commentaires). Hors sérialiseur : `description_ecrite` (réserve) rend déjà la valeur en base, la synchro hors ligne n'écrit pas le champ (`field_sync.py`), note de checklist et feuille de maintenance passent par `textes_reserves` — aucun n'a de validation « non vide » en amont à ma lecture ; non rejoué par la route.

**(2) `test_l_auteur_lit_et_ecrit_son_texte`, l. 248 : défaut du TEST, pas du produit.** La ligne 248 est `assertTrue(texte_libre.reserve(self.inst, 'notes', autre))`. Le test pose `notes` par `Installation.objects.filter(...).update(notes=TEXTE)` : l'objet `self.inst` en mémoire garde `notes = None`, et `reserve()` rend `False` pour une valeur qui n'est pas un texte. Le chemin « l'auteur lit le sien en clair » est, lui, déjà prouvé vert par la CI : l'assertion de la ligne 242 (`r.data['notes'] == TEXTE`, lue par la ROUTE, auteur reconnu par la ligne de journal `field='notes'`) a passé puisque l'échec est plus bas. Corrigé : `self.inst.refresh_from_db()` avant les assertions sur l'objet ; alors `reserve` lit le texte de la base (montant détecté, `autre` masqué, auteur = le premier Technicien ≠ `autre`) → `True`, et la ligne 243 (`ecrire` par l'auteur) vérifie enfin quelque chose.

Non lancé ici (pas de base) : les deux tests eux-mêmes ; la CI juge.

**Garde rouge héritée de la branche d'intégration, pas de mon lot** : `check_forme_code` → `apps/documents/tests/test_contrats_api.py` : 2001 lignes, +17 lignes logiques nettes (fichier-mur). Vient du commit `228ab5b8b6` (« Acte par WhatsApp : 409 client_oppose », lane l5ch3-opposition), présent à la tête 98cc7dd362 ; ce fichier est identique dans ma branche et dans la tête. Non corrigé par moi (fichier d'un autre lot).

## « Pose du [montant réservé au bureau] déc. » — quelle cause (commit `fa22ca25cd`)

**C'était la cause (2), le détecteur** : `backend/django_core/core/montants_ecrits.py:76` (liste des verbes d'argent) lisait « du » comme « dû », donc « du 24 » comme une somme due. Rejoué sur le détecteur de la pile du relecteur (a564847dcd) : « Pose du 24 déc. » → « 24 » pris. Ce point était déjà corrigé dans ma branche depuis `eaa1a0a84e` (« dû » avec accent seulement), pliée après le passage du relecteur (tête 477d2f7ec0) : à la tête actuelle, la phrase ressort intacte.
Durci quand même, des deux côtés :
- (2) `core/montants_ecrits.py:168` `_est_une_date` : un nombre d'un ou deux chiffres suivi d'un mois (entier ou abrégé) ou précédé de « le / du / au / jusqu'au » n'est jamais un montant. Test `DatesTests` exécuté par la fonction : « Pose du 24 déc. », « Pose du 10 au 12 janvier », « Livraison prévue le 3 mars », « RDV du 5 », « du 24 » en clair ; « Solde dû 4 500 », « Dû : 900 » masqués ; « Acompte du 24 déc. : 4 500 DH » ne masque plus que la somme.
- (1) `apps/installations/prochaine_action.py:160-170` : « Poser le … » et « Pose du … : le client n'a pas encore confirmé / propose plutôt le … » sont fabriquées par le serveur ; elles sont marquées déjà jugées (`TexteLu`) et ne passent plus par le détecteur. Les autres libellés fabriqués de la prochaine action ne sont pas marqués un à un (aucun ne porte de nombre nu à ma lecture de ces deux fonctions ; non passé en revue au complet).
- Exécuté : tests sans base du détecteur et de la règle verts, flake8 propre, `lint-imports` 22 tenus. Non vu à l'écran (pas de navigateur ici) : à rejouer sur l'accueil « Aujourd'hui » et la fiche du chantier.

## Règle définitive du 24/12 — « il faut juste cacher les prix, rien d'autre »

**Confirmation : rien de « texte caché » ne reste dans la branche.** Rien n'en avait été poussé (aucun commit de retour nécessaire) ; le travail en cours a été abandonné puis remis sur la règle définitive. `grep -rn "TEXTE_RESERVE|texte_reserve|Texte réservé|changement_structure|cles_texte_libre|MODELES_DE_REFERENCE|servi_masque" backend/django_core/apps backend/django_core/core` : vide.

### Lignes prêtes pour le plan (fichiers de test neufs)

Je n'ai trouvé dans `docs/plans/PLAN_AUDIT_CHANTIERS.md` AUCUNE tâche qui porte la règle « aucun montant visible sans le droit » (elle est née des rejeux de droits P45/P47 et des critiques, pas d'une tâche du plan) : pour ces fichiers la tâche est à désigner par l'orchestrateur. Les autres citent leur tâche.

- Nouveau fichier car : la règle des montants écrits vit dans `core` (un seul détecteur pour chantiers, SAV, commentaires, actes) et `core/tests/` n'avait aucun test de ce sujet — `backend/django_core/core/tests/test_montants_ecrits.py` (8 méthodes, 5 tables paramétrées) — tâche : à désigner (règle des montants).
- Nouveau fichier car : même raison, pour la règle de lecture et d'écriture (`core/texte_libre.py`) — `backend/django_core/core/tests/test_texte_libre.py` (26) — tâche : à désigner.
- Nouveau fichier car : `apps/installations/tests.py` dépasse le seuil du fichier-mur, et aucun fichier existant ne porte les textes libres par profil — `backend/django_core/apps/installations/tests_montants_reserves.py` (26 ; remplace `tests_p45_montants_reserves.py`, 25) — tâche : à désigner.
- Nouveau fichier car : les droits par profil des routes sœurs n'ont pas de fichier existant hors `tests_acht79_balai_permissions.py` (un balai de codes de permission, autre sujet) — `backend/django_core/apps/installations/tests_droits_par_profil.py` (23 ; ancien `tests_critique_tour3.py`, renommé, aucun test perdu) — tâche : ACHT1500 (passe-outre du seul Directeur) pour les refus marqués ; le reste à désigner. `tests_rejeu_droits_tour7.py` reste TEL QUEL : un autre lot y écrit encore (la fusion de la branche d'intégration y a apporté trois tests) ; je ne l'ai ni renommé ni fondu — à ranger par ce lot.
- Nouveau fichier car : le SAV n'avait aucun test des textes par profil — `backend/django_core/apps/sav/tests_montants_reserves.py` (18 ; remplace `tests_masque_montants.py`, 5) — tâche : à désigner.
- Nouveau fichier car : `apps/records/tests.py` ne joue aucune route par profil — `backend/django_core/apps/records/tests_montants_reserves.py` (9 ; remplace `tests_g5_sans_montant.py`, 6) — tâche : à désigner.
- Nouveau fichier car : `test_contrats_rendu.py` (1 827 lignes) est au bord du fichier-mur — `backend/django_core/apps/documents/tests/test_pv_reception_par_route.py` (5 ; ancien nom `test_acht1428_pv_par_route.py`, renommé sans changement) — tâche : ACHT1428.
- `backend/django_core/apps/reporting/tests_search_portee.py` (6) : fichier du lot srv-fiche (P47-03), que j'ai seulement modifié ; `tests_garde_absence.py` et `tests_reserve_retiree.py` ne sont pas de mon lot.

Compte des méthodes de test, avant → après : tables du détecteur 2 + 3 (deux fichiers) → 8 (un fichier) ; installations 25 → 26 ; droits 23 → 23 (renommé) ; SAV 5 → 18 ; records 6 → 9 ; recherche 5 → 6 ; `test_texte_libre.py` 25 → 26.

### (1) La règle, telle qu'elle est construite (commit `9de21332ac`)

- **Lecture** : le Technicien lit TOUS les textes — consignes d'accès, horaires, instructions SAV, notes, fil, historique, réserves. Seule l'expression du montant devient « [montant réservé au bureau] », le reste mot pour mot. Un texte sans prix ressort identique (test par la route : « Code portail 4582, sonner à 9 h, gardien au 06 12 34 56 78 », « Ouvert de 8 h 30 à 12 h », « Compteur total : 45872 »).
- **Auteur** : le dernier auteur d'un texte le lit en clair et peut l'écrire. Chaque app déclare comment il est connu (`auteurs_textes.py`) : chantier et intervention par la dernière ligne du journal qui nomme le champ ; ligne du fil par son rédacteur ; ticket SAV par le journal du champ, sinon le créateur (description, instructions) ; note de checklist et texte de feuille de maintenance par une ligne d'historique posée à l'écriture ; commentaire et activité par la dernière retouche journalisée, sinon le créateur. **Auteur jamais connu** (donc pas lui) : réserve, justification d'une ligne de consommation (aucun journal par champ), notes du contrat de maintenance, problème SAV, fil d'e-mails.
- **Écriture** : un champ dont la valeur EN BASE porte un montant, pour un profil sans le droit et non auteur, est IGNORÉ quoi qu'il envoie (texte masqué renvoyé tel quel, mention effacée, autre texte, vide) : l'original reste, le reste de la requête est enregistré (200), la réponse porte `champs_ignores: [{champ, motif: 'montant_reserve_au_bureau'}]`, une ligne part au journal. Plus aucun 409. Même règle par la synchro hors ligne (l'opération reste `applied`, son résultat porte `champs_ignores`). Un champ sans montant s'écrit normalement (« Compteur total : 45872 », « Pression réglée : 3 » ne sont plus des montants : R4).
- Ferme R2 (l'écran SAV qui renvoie `instructions` inchangé : enregistré, champ ignoré), R4, R5 (`views/intervention.py` réserve, `sav/views.py` checklist et feuille : la décision se prend sur la valeur en base, plus sur la présence de la mention).
- Mineurs traités : `sav/selectors.py` masque AVANT de couper ; `reporting/insights.py` et `reporting/calendar.py` passent par la règle ; fil d'e-mails du ticket (sujet et corps) couvert ; ligne `cout` de l'historique SAV et du journal retirée sans le droit.
- La recherche trouve les textes normalement ; l'extrait servi est masqué avant d'être coupé.

**Exécuté** : 70 tests sans base verts (`core.tests.test_texte_libre`, `core.tests.test_montants_ecrits`, `RegleSansBaseTests`, `GardeSerialiseursTests`, `SansBaseTests`, `DeclarationDesPorteesTests`, `VersionSansMontantRenduTests`, `ReservesDuPvDeReceptionHtmlTests`) ; `flake8 backend --exclude=migrations,parked` propre ; `lint-imports` 22 tenus, 0 cassé ; `check_forme_code` OK ; `check_api_shapes` OK (410) ; `check_ownership` OK ; les modules de test s'importent.
**Non lancé (pas de base, la CI juge)** : tous les tests par la route — installations (lecture par profil, auteur, réserve ignorée, n° 11 hors ligne), SAV (13), records (5), recherche, `tests_ntsrv28`, `tests_droits_par_profil`.

**Fusion de la branche d'intégration (tête af9c55eb59 → suivante)** : conflit sur `apps/sav/pdf.py` et `apps/sav/tests_ntsrv28.py` — j'ai pris la version de la branche d'intégration (lot srv-terrain, propriétaire du PDF SAV) : les retouches de mon lot dans ce PDF (lignes de coût de la fiche interne) ne sont donc PAS dans la branche.

**Restes ouverts, dits tels quels**
- Une réponse à une écriture qui ne passe pas par une vue portant le passage (`LectureSansMontantMixin`) n'ajoute pas seule `champs_ignores` ; toutes les vues des chantiers, du SAV et des commentaires le portent.
- Lecteurs bâtis à la main qui appellent la règle sans l'objet (fil du chantier, prochaine action, fiche d'arrivée) : l'auteur y lit son propre montant masqué (côté sûr).
- Auteur inconnu pour la réserve et la justification : un Technicien qui écrit lui-même « facturé 300 DH » ne peut plus corriger ce champ ; il faudrait un champ « écrit par » (migration d'`apps/installations`, réservée au lot srv-terrain).
- Écrire une note de checklist ou un texte de feuille de maintenance ajoute désormais une ligne à l'historique du ticket (c'est la trace qui désigne l'auteur).
- `creer_lead` recopie la description du ticket dans l'historique du lead CRM, `ventes/domain/gammes.py:304` : hors de mon périmètre, non modifiés.
- Le coût dans l'historique suit le droit aux montants de vente, pas `prix_achat_voir` (comportement antérieur).
- Une liste de commentaires ou d'activités lue par un Technicien coûte une requête par texte qui porte un montant (recherche de l'auteur).
- Le lot « chantiers » confié à un sous-agent n'a rien produit en 45 minutes : arrêté, partie faite par l'orchestrateur du lot (écritures, auteurs, tests).

### (2) Figé n° 40 — commit `91237df8ea` (inchangé par le contre-ordre)

Suite de la contre-vérification adverse — commit `7e6a456e27` (`core/montants_ecrits.py::sans_proposition`, table `DEUX` + `test_jamais_un_fragment`) :
- le mot de retenue part avec le montant qu'il porte, connecteur compris : « Goulotte à refixer, 900 DH à déduire » → « Goulotte à refixer » ; « Écrous desserrés, retenus 900 DH sur le solde » → « Écrous desserrés » ; « Câble à tirer et 900 DH de retenue sur le coffret » → « Câble à tirer et le coffret » ;
- plus de fragment : « On retient 900 DH car le coffret est bruyant » → « Le coffret est bruyant » (la raison donnée dit le défaut) ; s'il ne reste aucun mot du défaut (« On retient 900 DH ») → « Réserve n° N — détail au dossier du chantier ».
- Je n'avais pas les 36 phrases du vérificateur sous les yeux : les entrées ci-dessus sont celles que j'ai reconstituées d'après ses restes cités (« à déduire », « desserrés, retenus », « et de retenue sur le coffret », « On car le coffret est bruyant ») — à rejouer sur ses phrases exactes.
- Exécuté : 66 tests sans base verts, flake8 propre, `lint-imports` 22 tenus.

Garde ATST53 (`check_tests_source_regex.py`) — commit `d82c0d246e` : `test_tout_serialiseur_a_textes_passe_par_le_mixin` ne lit plus aucun source ; il importe les sérialiseurs réels, et pour chaque redéfinition de `to_representation` / `to_internal_value` il l'EXÉCUTE et exige qu'elle atteigne le mixin. Aucune entrée ajoutée à l'allowlist. Garde relancée : verte ; `core.tests.test_texte_libre` vert sans base.

CHOIX : le motif du Directeur qui déplace une pose sur l'agenda est tracé au journal quand il est écrit, mais il n'est pas exigé — déplacer une pose n'est pas un saut d'étape (`6c27619ba8`, laissé tel quel).

### (3) Détecteur — commits `8c24b85164` puis `eaa1a0a84e`

Score sur les **60 phrases neuves** (30 avec montant, 30 sans : consignes avec code et heure, horaires, mesures), écrites avant tout réglage : **56/60 au premier passage** (28/30 + 28/30). Les quatre ratés : « Reste 7 500 à la livraison » (non pris), « Payé 40 000 sur 81 000 » (second nombre non pris), « Clé chez le voisin du 14 » (« du » lu comme « dû », 14 pris à tort), « Total modules : 18, total onduleurs : 2 » (2 pris à tort). Corrigés : **60/60**, les 140 phrases de la critique et les autres tables restant vertes (une seule limite connue : « Montant 1 250 » sans devise, conséquence de la règle « montant = pièce de structure »). Limite résiduelle vue en passant : « Payé 2 sur 3 » est pris (ambigu : deux échéances sur trois).

### (4) Les autres points, chacun poussé seul

| Point | Commit | Ce qui change |
|---|---|---|
| Tests du n° 11 et de la réserve alignés sur la règle du tour 7 | `53dca86be0` | réécrits ensuite sur la règle définitive (`9de21332ac`) |
| Gel de statut jamais une impasse pour le Directeur (agenda, planning, assistant de pose) | `6c27619ba8` | Responsable : 409 sans marque ; Directeur : 409 marqué « passe-outre possible » ; Directeur avec l'en-tête : 200 + ligne au journal avec le motif. Test avec base `test_gel_de_statut_jamais_une_impasse_pour_le_directeur` : non lancé ici. |
| Gelé n° 40 — `sans_proposition` | `91237df8ea` | Dans un document du client, seule la proposition du montant bornée DES DEUX CÔTÉS et sans mot de défaut part ; sinon seul le groupe du montant (« retenue de 900 DH ») part. « Montant 45 tordu » n'est pas une somme. Table paramétrée de 22 réserves à deux défauts (début, milieu, fin, « et », « mais », « puis », deux montants) + test « aucun mot de défaut ne disparaît ». Conséquence assumée : « Montant 1 250 » seul (sans devise, sans « de ») n'est plus pris — inscrit dans `LIMITES_CONNUES`. |
| api-fuzz `PUT sav/tickets/{id}/` | `93e2f2abac` | Cause LUE dans le log du run (tête af9c55eb) : `equipement=2` « n'est plus en service » — un équipement mis au rebut par le fuzz lui-même pendant le run ; mon analyse précédente (cause/remède sans semence) n'était que partiellement juste (seuls, ces identifiants inconnus rendent 409, accepté). Correctif au HARNAIS seulement (`scripts/fuzz/prepare_fuzz_env.py`, `schemathesis_hooks.py`) : un équipement réservé au fuzz, protégé du rebut sur sa fiche, et des semences pour cause, remède, catégorie de ticket, catégorie d'équipement. Rien ajouté à la dette gelée, `validate_equipement` intact, `docs/openapi-schema.yml` non touché (le schéma ne mentait pas). 109 tests du harnais verts. NON PROUVÉ : le fuzz lui-même (pas de base). Reste connu, plus étroit : l'équipement réservé peut encore être retiré par `tickets/{id}/pieces-retirees/` ou par une réclamation garantie résolue par remplacement. |
| Détecteur (R3), mode document seulement | `8c24b85164` | Pris de nouveau : « SOLDE 4 500 », « RETENUE DE 900 », « Payé 3 000 espèces », « Entre 900 et 1 200 DH » (fourchette entière), « Payé 1200/2400 », « Il nous manque 900 balles », « deux briques et demie de dirhams », mot d'argent APRÈS le nombre (« 900 de retenue »). Jamais pris : un nombre après un mot de mesure (compteur, pression, tension, modules…), une unité, un rang (« Rangée 3 - 900 DH » ne prend que « 900 DH »). Table `CONTRE_VERIFICATION` (27 phrases hors réglage) dans `core/tests/test_montants_ecrits.py`. Les deux anciennes limites sont levées. |
| Docstring de `LectureSansMontantMixin` (facultatif 4) | dans le commit de la règle | Dit maintenant : erreurs, fichiers et requêtes sans compte résolu ne sont pas relus. |
| Rangement des fichiers de test | `8c24b85164`, `9de21332ac`, `8ae56c1d5a` | Dans mes fichiers, plus aucun nom « tour », « p45 », « g5 », « critique », « acht1428 » ; lignes prêtes en tête de cette section. Reste `tests_rejeu_droits_tour7.py` (autre lot). |

## Après la critique adverse et les décisions de Reda du 24/12 (branche fusionnée avec `origin/dev-l5-chantiers-lot3`, sans rebase)

Gardes relancées sur l'ensemble, vertes : flake8 backend, `lint-imports` (22 kept), `check_forme_code.py` (OK C20), `check_ownership.py` (OK), `check_api_shapes.py` (OK : 394 endpoints), `assistant_carte_erp.py --check` (OK). 30 tests SANS base lancés, verts. **Tous les tests à base restent « non lancés ».**

- **Critique ACHT1908 (sérieux) — corrigé** : à l'envoi d'un bon, le chantier passe à « Matériel commandé » dès le PREMIER bon envoyé (côté stock : un seul argument, `exiger_couverture=False`). Test ajouté : `tests_revue_chantier_appro::test_acht1908_deux_fournisseurs_un_seul_bon_envoye_fait_avancer`. Reste vrai et à connaître : une société qui a des ÉTAPES configurées garde la garde de son étape bloquante « approvisionnement » (tout le manque couvert par des bons envoyés ; test existant `test_etapes_amorcees_materiel_commande_a_l_envoi`, cité par le gel) — non touché, à trancher si Reda veut « un bon suffit » là aussi.
- **Critique ACHT1500 (motif)** : le dialogue commun de passe-outre (`frontend/src/lib/passeOutre.js`) ne transmet AUCUN motif, seulement l'en-tête ; rien à inscrire. La ligne de journal dit le saut, les étapes et l'auteur.
- **Critique ACHT1428 (journal)** — corrigé : la ligne « Émission du PV de réception … avant Installé » ne s'écrit qu'APRÈS l'émission réussie, dans la même transaction.
- **`statut_raison`** : clé de la réponse 201 de `POST /api/django/installations/chantiers/<pk>/commander-besoin/` (à côté de `statut_chantier`) ; aucun écran ne l'affiche aujourd'hui (`ChantierApprovisionnement.jsx` ne lit que `statut_chantier`) → pour le lot d'écran.
- **ACHT1531** : PATCH manuel « Signé » → « Matériel commandé » sans bon envoyé → 409 en clair pour tous (ce qu'il faut faire), marqué passable outre pour le Directeur ; son passe-outre est inscrit au journal et à l'historique après le passage. Exemples au contrat (`passage_manuel_sans_bon_envoye`). La règle est posée sur le PATCH (le geste manuel), pas dans le service. **Tests du gel K10 qui tombent (non modifiés), attente à recaler** : `RefusHttpTests.test_un_pas_en_avant_puis_recul_permis` (1er PATCH : 200 attendu → 409, ou créer un bon envoyé avant) ; `EffetsDesPasTests` : tout test qui fait `_pas('materiel_commande')` depuis « Signé » (`test_reservation_a_la_creation_sortie_a_installe`, le test voisin qui parcourt jusqu'à « Réceptionné », `test_dates_estampillees_au_fil_des_pas`) : 200 attendu → 409, à recaler en créant un bon de commande envoyé du chantier dans `_monter`/avant le premier pas. `GardeMaterielCommandeTests.test_sans_besoin_ni_bcf_avance_a_materiel_commande` (ligne 376) TIENT : il appelle le service automatique, que la règle manuelle ne touche pas. Non couverts, dits ici : l'action `avancer-etape` (sociétés à étapes : la garde de l'étape bloquante s'y applique déjà) et le saut du Directeur (son passe-outre couvre le pas, la ligne de journal dit le saut).
- **ACHT1532** (fait par un sous-agent, diff relu) : `signer-client` appelle `documents.builders.figer_bon_livraison_signe` : bon de livraison SEUL figé et partagé, à toute étape. Les PV déjà figés restent en GED, restent servis et partagés : rien n'est supprimé ni retiré, on n'en crée plus par ce chemin. Attentes alignées (bon de livraison seul) dans `test_adoc_signature_fige_documents.py`, `tests_revue_chantier_reception.py`, `test_adoc_signature_client_validee.py`, `documents/tests/test_adoc_documents_signes_figes.py` ; test ajouté `test_signature_a_l_etape_signe_bl_seul_et_pv_deja_fige_garde`. Restes signalés, hors périmètre : l'e-mail de réception (`services.py`) annonce encore « PV et BL dès leur signature » ; à partir de « Installé », l'ancien `GET documents/chantiers/<pk>/pv-reception/` imprime encore sur le PV la signature donnée pour le bon de livraison (à trancher par Reda) ; textes de `views/commissioning.py` qui parlent de « PV signé ».
- **ACHT1533** : clé d'échéance retenue = `mise_en_service` (puis `pose`, `installation`). **Champ demandé au lot `srv-terrain` : `JalonProjet.cle_echeance`** (texte court, vide autorisé, `max_length` ≥ 40 pour les clés suffixées `#n`). Mon code est écrit contre ce nom et ne lit ni n'écrit rien tant que le champ n'existe pas (comportement d'hier). Dès qu'il existe : le jalon reçoit la clé de son échéance dans la même écriture, et `ventes.selectors.tranche_facturee(devis, type, cle_echeance)` + `chantiers_a_facturer` jugent par clé (nouveau sélecteur `ventes.selectors.echeances_a_venir`). Test « matériel facturé, puis Installé → rappel mise en service » écrit dans `tests_adoc172_jalons_statut.py`, SAUTÉ tant que le champ manque ; la règle est prouvée sans base par `JalonsNonFacturesTests` (lancé, vert).
- Vu en passant, pas de mon lot : avant la dernière fusion, `check_api_shapes.py` signalait `docs/api-contracts.md` en retard (routes « photos client » d'un autre lot) ; vert après fusion.

## CI de la PR (tête 40f0268c45) — deux rouges corrigés

Branche fusionnée avec `origin/dev-l5-chantiers-lot3` (sans rebase). Gardes relancées, vertes : flake8 backend, `check_tests_sautes_environnement.py` (135 sauts, tous signés), `check_forme_code.py`, `check_ownership.py`. Tests à base toujours « non lancés » ici : c'est la CI qui les jugera.

- **Shard 7, `chantiers/materiel/` 200 au lieu de 403** : la décision COUVRE le cas, donc c'est le TEST qui est recalé, `permissions.py` n'est pas touché. D-CHL5-10 (`DECISIONS-2312.md`, « Technicien et commercial sans droit d'achat : "à charger" seulement », confirmé) ; `docs/claude-memory/chantiers-decisions-l5.md` ne la cite que par renvoi (« D-CHL5-6 à 14 »). Limite de lecture : la décision dit « commercial », j'y range les deux rôles Commercial et Commercial responsable. `tests_asec11_revue_chantier_depuis_devis.py` : `materiel/` sort de la liste des 403 ; nouveau test `test_le_commercial_lit_materiel_a_charger_seulement` (200, seules les clés `date` et `a_charger`, aucun mot prix / montant / coût / achat / marge / total dans la réponse).
- **stage-names, ENF23** : les trois `skipUnless` d'attente de migration sont retirés (`tests_adoc172_jalons_statut.py::test_acht1533_…`, deux tests de `tests_fg302_indispo.py`), avec les constantes devenues mortes. Le test ACHT1533 tourne donc pour la PREMIÈRE fois en CI : il n'a jamais été lancé ici.

## Tour 2 du Planning (pile réelle) — deux points de règle

Branche à jour de `origin/dev-l5-chantiers-lot3` (fusion : rien à fusionner). Gardes vertes : flake8 backend, `lint-imports` (22 kept), `check_forme_code.py` (OK C20), `check_ownership.py`, `check_api_shapes.py`. 3 tests sans base lancés, verts ; **les 7 tests à base de `tests_garde_absence.py` ne sont pas lancés ici** (la CI les jugera).

### (1) G1 — pose acceptée sur une équipe absente : corrigé

Cause : aucun chemin d'écriture ne lisait les indisponibilités ; seule la suggestion de créneau les évitait. UNE garde, `apps/installations/garde_absence.py`, même lecture que le Planning (`planning_semaine.lire_indisponibilites` : jour où TOUTE l'équipe est absente, celui que l'écran hachure). Refus 409 sous `date_prevue`, par exemple : « Pose refusée le 29/12/2026 : Équipe Youssef indisponible : véhicule au garage (jusqu'au 31/12/2026 inclus). Choisissez une autre date ou une autre équipe. » Directeur : 409 marqué passable outre, puis rejeu avec l'en-tête commun, ligne au journal et à l'historique de l'intervention APRÈS l'écriture.

Chemins couverts, un test chacun :
- création d'une intervention (`POST interventions/`) : `test_creation_d_une_pose_refusee` ;
- PATCH d'une intervention, date ou équipe (c'est ce qu'appellent le déplacement du Planning et le créneau proposé accepté : `updateIntervention`) : `test_patch_de_la_date_refuse_puis_directeur_passe_outre`, `test_patch_de_l_equipe_refuse` ;
- `POST interventions/<pk>/confirmer-rdv/` : `test_confirmer_rdv_refuse_puis_directeur` ;
- replanification en masse : `test_replanification_en_masse_refusee` (une pose refusée fait refuser TOUT le lot, rien n'est écrit) ;
- « planifie la pose » de l'assistant (`POST chantiers/<pk>/planifier-pose/`, pose ouverte déplacée) : `test_planifier_pose_refuse_sans_rien_ecrire`.
Branchement : un mixin sur `InterventionSerializer` (création + PATCH) et deux lignes dans le service unique `services.replanifier` (les trois autres chemins).

Limites, dites :
- Le PATCH du CHANTIER (`date_pose_prevue`) n'est PAS gardé : un chantier ne porte pas d'équipe ; dès qu'une intervention de pose existe, c'est SA date qui fait foi (`date_de_pose.py:66`), et elle est gardée.
- La garde porte sur l'ÉQUIPE de l'intervention (`equipe_ref`). Une pose sans équipe nommée, affectée à un seul technicien lui-même absent, n'est pas refusée (non demandé).
- Seules les POSES sont gardées (pas un contrôle ni une mise en service).
- La pose CRÉÉE par l'assistant n'a pas d'équipe : rien à garder à cet instant.
- Les écritures directes en base (synchro terrain, commandes de gestion) ne passent pas par ces chemins.

### (2) « Acompte exigé » et déplacement d'une pose déjà planifiée : rien changé

La garde d'acompte ne vaut que pour deux moments, jamais pour un déplacement :
- le passage du chantier à « Planifié » : `apps/installations/services.py:6027-6032` (c'est ce que fige `GardeAcompteTests`, non touché) ;
- une pose DATÉE POUR LA PREMIÈRE FOIS : `views/intervention.py:515` (`old.date_prevue is None and date_new`, ou changement de type) et `planification_pose.py:109` (retour immédiat si la pose a déjà une date).
Déplacer une pose déjà datée ne la rejoue donc pas, par construction (ACSV12), et je n'ai rien modifié. De plus la garde ne bloque que si le réglage société « acompte avant planification » est allumé (`services.py:5629`, éteint par défaut) : si l'écran affiche « acompte exigé » alors que ce réglage est éteint, l'écran et la garde ne lisent pas la même chose. Je n'ai pas pu le vérifier ici (pas de pile) : à regarder côté écran. Si Reda veut qu'un déplacement soit refusé tant que l'acompte n'est pas encaissé, c'est une décision nouvelle.

## Critique adverse du serveur, tour 2 (tête 66e0717f77)

**Le fichier de la critique (`critique/serveur-regles-tour2.md`) n'était pas encore sur `origin/dev-l5-chantiers-lot3` à deux lectures** : j'ai travaillé depuis le message de l'orchestrateur, sans le tableau complet des chemins. À recroiser quand il arrive.

Gardes vertes sur l'ensemble : flake8 backend, `lint-imports` (22 kept), `check_api_shapes.py`, `check_forme_code.py` (OK C20), `check_ownership.py`, carte de l'assistant. 17 tests sans base lancés, verts. **Tous les tests à base (nouveaux et recalés) ne sont pas lancés ici.** Aucune attente du gel K10 ne change : il ne passe ni par `avancer-etape`, ni par l'agenda, ni par une création d'intervention du Technicien.

SÉRIEUX
1. **`avancer-etape` contournait ACHT1531 — corrigé.** La vue appelle `regles_etape.avancer_par_etape` : même garde, même 409 sous `statut`, marqué passable outre pour le Directeur, passe-outre inscrit après le passage. Tests : `tests_acht_machine_etats::test_avancer_etape_exige_le_meme_bon_envoye`, `test_avancer_etape_passe_avec_un_bon_envoye`.
2. **Le Technicien redatait par l'agenda — fermé.** `POST reporting/calendar/reschedule/` : 403 en clair pour le rôle Technicien sur `pose`, `mise_en_service` et `intervention` ; il garde la lecture. Règle lue chez `installations` (`droits_intervention.peut_redater_par_l_agenda`, `TYPES_AGENDA_DU_BUREAU`), pas recopiée. Choix de l'orchestrateur du 24/12 : ACHT1529 (« planifier est un geste du bureau ») est plus récente qu'ASEC11 et l'emporte. **Écart avec la consigne, voulu et à trancher** : la consigne dit « ne redate RIEN » ; je n'ai PAS fermé le type `activite` (la tâche personnelle du technicien, pas la planification d'un chantier : `tests_calendar::test_reschedule_activite_hors_vue_404` le laisse déplacer SA tâche). Une ligne à ajouter à `TYPES_AGENDA_DU_BUREAU` si « rien » inclut ses tâches. Test recalé : `reporting/tests_calendar.py::test_reschedule_hors_portee_404` (le Technicien : 403 sur sa propre intervention, sur celle d'un autre, sur une pose et une mise en service ; l'admin déplace toujours).
3. **Le Technicien créait une pose datée et levait l'acompte — fermé.** `create` ajouté aux gestes du bureau (`views/intervention_liens.py`) : 403 pour le rôle Technicien sur toute création d'intervention. Le motif `motif_override_acompte` d'une intervention n'est plus lu que d'un compte du bureau (`gere_les_interventions`) ; d'un autre il est ignoré, donc la garde refuse. Le Responsable garde la levée par motif : c'est ce que fige `GardeAcompteTests` sur le chantier, je ne l'ai pas restreinte au seul Directeur. Tests : `tests_garde_absence::CreationInterventionTests` (3) ; recalé : `tests_acht55_gardes_inline.py` (le Technicien : 201 → 403 à la création). Le message 403 réutilisé dit « valider, annuler, supprimer ou changer la date » sans le mot « créer » : texte à compléter par le lot qui le possède.

Autres chemins regardés, non modifiés, avec la raison :
- `apps/sav/views.py` (`planifier`, `replanifier`, `planifier_intervention`) : gardés par `sav_gerer`, que le rôle Technicien PORTE (décision antérieure NTSRV40). Ils datent une tournée de ticket et créent un DÉPANNAGE, jamais une pose : la garde d'absence (poses) ne s'y applique pas. Les fermer au Technicien change les droits du SAV, autre unité : décision à prendre, pas faite.
- Interventions récurrentes (`services.py`, génération planifiée) : aucun utilisateur, donc aucune question de rôle ; type et technicien de la récurrence, pas d'équipe : rien à garder.
- « Champs ouverts aux automatisations » : je n'ai trouvé aucune écriture de `date_prevue` / `date_pose_prevue` hors `installations` et `reporting/calendar.py` (recherche par nom de champ). Sans le tableau de la critique, je ne peux pas affirmer que la liste est complète.
- Agenda, `pose` / `mise_en_service` par un compte du bureau : écrit toujours la date du chantier sans garde d'absence (un chantier ne porte pas d'équipe) ; inchangé.

MINEURS
4. **Masse** : une pose dont l'équipe est absente va dans `non_resolues`, le reste du lot est déplacé (`tests_garde_absence::test_replanification_en_masse_laisse_la_pose_non_resolue`).
5. **Saut du Directeur sans bon** : l'effet annoncé ajoute « Aucun bon de commande fournisseur de ce chantier n'est envoyé : ce sera inscrit aussi. » et la ligne du journal finit par « ; aucun bon de commande fournisseur envoyé » (tests sans base lancés + `test_saut_du_directeur_sans_bon_annonce_et_inscrit`).
- `planifier-pose` crée une pose sans équipe : pas de garde possible à cet instant, l'équipe se choisit ensuite par le PATCH, qui est gardé. Inchangé.
- `POST interventions/` avec un statut refusé laissait la ligne : la création tient maintenant dans une transaction (`CreationAtomiqueMixin`, test `test_statut_refuse_ne_laisse_aucune_ligne`).

## Tour 3 du Planning (pile réelle, tête 8a8f175c96) — le défaut majeur restait

**`verdicts-3/Planning.md` et ses captures n'étaient pas encore sur `origin/dev-l5-chantiers-lot3` à trois lectures** : j'ai travaillé depuis le message de l'orchestrateur. `critique/serveur-regles-tour2.md` est arrivé entre-temps : son tableau des chemins recoupe ce que j'avais couvert, rien à ajouter.

Gardes vertes : flake8 backend, `lint-imports` (22 kept), `check_api_shapes.py`, `check_forme_code.py` (OK C20), `check_ownership.py`. 5 tests sans base lancés, verts. **Les tests à base ne sont pas lancés ici, et je n'ai pas de pile : je n'ai PAS rejoué le geste du tour 3 moi-même.** Gel non touché.

Cause confirmée à la lecture : le geste de l'écran est `POST chantiers/<pk>/planifier-pose/` avec un technicien (`PlanificationPage.jsx`, « Pose planifiée le … »). Ma garde du tour 2 ne lisait que l'équipe déjà inscrite sur la pose, jamais la personne choisie.

- **G1 — corrigé.** La garde (`garde_absence.py`) juge la CIBLE : l'équipe d'arrivée, puis chaque personne affectée (son absence propre, ou celle d'une équipe dont elle est membre). Refus type : « Pose refusée le 29/12/2026 : Hamza Ouazzani est membre de Équipe Youssef indisponible : véhicule au garage. Choisissez une autre date ou une autre personne. » Le refus quand la pose est rattachée à l'équipe absente, et le « Passer outre » du Directeur, sont inchangés. Tests : `test_g1_patch_confie_a_un_membre_de_l_equipe_absente_refuse`, `test_g1_absence_propre_de_la_personne_refuse` (création), `test_g1_planifier_pose_confiee_a_un_membre_absent_refuse` (le geste du rejeu, pose déplacée puis pose créée), plus les tests du tour 2 par chemin (PATCH, `confirmer-rdv`, masse, `planifier-pose`).
- **G2 — corrigé.** Quand seule l'affectation change, seul ce qui ARRIVE est jugé (nouvelle équipe, nouveau technicien, nouveaux membres) ; l'équipe quittée ne refuse jamais. Test : `test_g2_quitter_l_equipe_absente_n_est_jamais_refuse` (PATCH de l'équipe, puis `planifier-pose` vers quelqu'un d'une équipe présente).
- **G3 — corrigé.** `planifier-pose` avec un technicien pose la pose sur SON équipe (membre ou chef, quand il n'en a qu'une, équipe active), à la création comme au déplacement ; plus de ligne personnelle. S'il a zéro ou plusieurs équipes, aucune n'est devinée (ligne personnelle, comme avant). Tests : `test_g3_pose_creee_sur_l_equipe_du_technicien_choisi`, `test_g3_le_chef_d_equipe_appartient_a_son_equipe`.
- **G4 — corrigé.** Les remèdes d'une même semaine partagent la liste des créneaux déjà proposés (`planning_semaine._remede`) : le conflit suivant prend la proposition suivante, ou aucun remède. Test sans base, lancé : `RemedesDistinctsTests`.
- **G5 — fait.** `POST equipes/<pk>/indisponibilites/` : l'absence est enregistrée et, si elle tombe sur des poses (de l'équipe, ou confiées à un de ses membres ; non terminées, non annulées), le 201 porte EN PLUS `poses_touchees` (`intervention_id`, `installation_id`, `reference`, `client`, `date`) et `avertissement`. Sans pose touchée les deux clés sont absentes (le test existant qui compare les clés au contrat tient). Contrat complété : `chantiers_planning_semaine.json`, bloc `saisie_indisponibilite.avertissement_poses_touchees`. **À brancher par le lot d'écran** : aucun écran ne lit encore ces clés. Test : `test_g5_saisir_une_absence_avertit_des_poses_touchees`.
- **G8 — NON reproduit, partiellement traité.** Sans le verdict je ne sais pas sur quel écran ni quel jour « Hamza Chef » est servi « Libre ». Hypothèse, non vérifiée : un chef d'équipe qui n'est pas dans les membres avait sa pose sur une ligne personnelle, donc son équipe se lisait libre. La correction G3 compte désormais le chef comme appartenant à son équipe pour le geste « planifie la pose ». Si le défaut vient d'ailleurs (lecture de la charge dans `planning_semaine`), il reste entier : à reprendre avec le verdict.

Changement de comportement à connaître : en masse, une pose réaffectée à un technicien membre d'une équipe absente va elle aussi dans `non_resolues`.

## CI rouge sur la tête 92d11988ca — deux causes dans ce lot, corrigées

Tests à base toujours **non lancés ici** : la CI jugera. Gardes vertes (flake8, `lint-imports`, `check_api_shapes.py`, `check_forme_code.py`).

1. **`CreationInterventionTests` (3 tests en erreur)** : la classe empruntait le `setUp` de `PoseSurEquipeAbsenteTests` sans ses dates. `JOUR` et `LIBRE` y sont maintenant définis. J'ai relu tous les tests écrits au tour 3 (attributs, aides, imports) : rien d'autre de ce genre trouvé à la lecture.
2. **`apps/roles/tests.py::test_roles_systeme_suivent_la_grille`** (fichier non touché) : deux corrections.
   - À la CRÉATION d'une intervention, la grille des rôles parle maintenant AVANT mon refus : un Technicien qui crée en affectant quelqu'un reçoit de nouveau le refus qui nomme `technicien_assign`. Sans affectation, il reçoit toujours « réservé au bureau ».
   - Tous mes refus de rôle portent `code: 'droit_manquant'` : interventions (PATCH, POST, annuler, supprimer, masse, `confirmer-rdv` avec date) et agenda. **Aussi posé sur le refus partagé « Seul le bureau modifie la fiche du chantier. »** (`FicheReserveeAuBureau`, qui garde `planifier-pose`, `avancer-etape` et les autres écritures de la fiche) : ce refus n'est pas de mon lot, la phrase est inchangée, seule la clé `code` s'ajoute au corps. Les exemples de contrat qui le citent ne montrent que `detail` ; je ne les ai pas modifiés.

## Conflit de pli, ACHT1428 (réémission), ACHT1500 (passe-outre motivé) — 24/12

Tests à base toujours **non lancés ici**. Gardes vertes : flake8, `lint-imports` (22 kept), `check_api_shapes.py`, `check_ownership.py`, `check_forme_code.py`. 16 tests sans base lancés, verts (dont `PasseOutreConstantesTests` du gel). Gel non touché.

**Conflit sur `planification_pose.py` — résolu, poussé.** Les deux comportements sont gardés : ma garde d'absence sur la cible de l'écriture (équipe du technicien choisi, pose créée gardée) ET `trace_chantier=False` de l'autre côté dans l'appel à `replanifier`. La branche contient la tête du lot 3.

**ACHT1428 — contournement fermé** (`apps/documents/views_contrats.py`, fichier déjà modifié par ce lot). Une seule garde `_emission_pv_gardee` sert maintenant trois routes : émettre, régénérer, et modifier un acte DÉJÀ émis (le PATCH le réémet). Un PV émis à « Installé » puis un chantier reculé : 409 en clair, marqué passable outre pour le Directeur seul ; avec l'en-tête, le geste passe et le passe-outre d'étape est inscrit au journal du chantier après la réémission réussie. Tests par route dans un fichier à part, `apps/documents/tests/test_acht1428_pv_par_route.py::PvReceptionParRouteTests` (`test_contrats_api.py` dépasse la taille permise, la garde de forme y refuse tout ajout) : `test_acht1428_emettre_le_pv_avant_installe_par_la_route`, `…_regenerer_le_pv_d_un_chantier_recule`, `…_modifier_le_pv_emis_d_un_chantier_recule` (chacun : Responsable, Directeur sans en-tête, en-tête d'un Responsable, puis passe-outre du Directeur par la route), et `…_a_installe_le_pv_se_regenere_sans_passe_outre`. Incertitude dite : le « 200 » du Directeur suppose que rien d'autre ne refuse l'émission du PV sur le jeu d'essai à l'étape « Signé » ; je ne l'ai pas exécuté.

**ACHT1500 — clause « passe-outre motivé » construite (choix de l'orchestrateur du 24/12, pas une décision du fondateur).**
- Le saut d'étapes du Directeur exige un motif non vide dans le corps : `motif_passe_outre`. En-tête sans motif : 409 « Saut d'étapes refusé : écrivez le motif de ce passe-outre… », toujours marqué passable outre, plus `motif_requis: "motif_passe_outre"` ; rien n'est écrit. Avec en-tête et motif : le saut passe.
- UNE ligne au journal du chantier : étape quittée, étape atteinte, étapes traversées, auteur, « — motif : … » (et, déjà en place, l'absence de bon de commande quand le saut enjambe « Matériel commandé »). La note à l'historique du chantier porte le même motif.
- Le premier 409 (sans en-tête) est inchangé, mot pour mot. Un seul pas en avant (dont le passage manuel sans bon, ACHT1531) ne demande pas de motif : la demande ne visait que le saut.
- `core/passe_outre.py::tracer` : un seul argument optionnel `motif`, ajouté à la fin de la ligne ; rien d'autre.
- Contrat : `chantier_changer_statut.json`, bloc `saut_motive`. Tests : `SautDEtapesReglesTests.test_saut_sans_motif_409_qui_le_demande_puis_motif_au_journal` (sans base, lancé), `MachineEtatsChantierTests.test_acht1500_saut_sans_motif_refuse_puis_motif_au_journal` (par la route). Mes tests de saut existants envoient désormais un motif.
- **Gel : aucune attente cassée à la lecture.** `test_gel_l5_chantiers.py` ne fait aucun saut en avant avec l'en-tête ; son seul test de saut (`test_saut_en_avant_409_texte_exact`) est sans en-tête, donc inchangé.

**POUR LA SESSION D'ÉCRAN — bloquant à l'écran tant que ce n'est pas fait.** Le dialogue commun « Passer outre » n'a AUCUN champ de motif : `frontend/src/providers/ConfirmProvider.jsx:56` ouvre une simple confirmation (`texteDuDialogue(message, effet)`, `frontend/src/lib/passeOutre.js:54`), et `frontend/src/api/axios.js:179-180` rejoue la MÊME requête avec l'en-tête seul (`avecPasseOutre`, `passeOutre.js:98`), une fois. Aujourd'hui donc, à l'écran, le Directeur qui confirme un saut reçoit le second 409 (motif demandé) sans moyen de l'écrire. À faire côté écran : quand le refus porte `motif_requis`, demander le motif et rejouer avec ce champ dans le corps.

## Rejeu des droits (tête efd8759f37) — P42-04, le Directeur dans une impasse au recul

Tests à base **non lancés ici** (dont les deux tests par route ci-dessous). Gardes vertes : flake8, `lint-imports`, `check_api_shapes.py`, `check_forme_code.py`. Tests sans base lancés, verts. **Gel non touché, aucune attente cassée à la lecture** : `test_recul_de_deux_rangs_409` du gel est joué par un Responsable, qui garde son 409 mot pour mot.

**Corrigé (`regles_etape.py`).** Le recul de plus d'une étape suit maintenant la règle du saut en avant, par le PATCH **et** par `avancer-etape` (qui ne connaissait ni l'un ni l'autre : un changement de plusieurs rangs y sortait en « Étape bloquée par un gate », sans marque) :
- équipe : le 409 « un pas à la fois » d'aujourd'hui, sans marque, même avec l'en-tête et un motif ;
- Directeur sans en-tête : le même 409, marqué passable outre, avec l'effet annoncé (« Le chantier reculera dans l'ordre : En cours, Planifié… ») ;
- Directeur avec l'en-tête sans motif : le 409 qui demande le motif (`motif_requis`) ;
- Directeur avec l'en-tête et `motif_passe_outre` : le chantier recule étape par étape par le service d'écriture unique, dans une transaction, et UNE ligne du journal dit « Recul du chantier … de « Installé » à « Planifié » (étapes reculées dans l'ordre : En cours, Planifié) — motif : … », avec l'auteur.
- Contrat : `chantier_changer_statut.json`, bloc `recul_de_plusieurs_etapes`.
- Tests : sans base, lancés — `SautDEtapesReglesTests.test_recul_de_plusieurs_rangs_marque_puis_passe_motive` (remplace mon ancien `test_recul_de_deux_rangs_jamais_marque`, qui figeait l'impasse) et `test_avancer_par_etape_plusieurs_rangs_meme_regle`. Par route, non lancés — `MachineEtatsChantierTests.test_recul_de_deux_etapes_par_le_patch` et `test_recul_de_deux_etapes_par_avancer_etape` (Responsable 409 sans marque, Directeur 409 marqué, puis 200 avec passe-outre motivé). Incertitude dite : le « 200 » par `avancer-etape` suppose qu'aucun effet d'un recul intermédiaire ne refuse sur ce jeu d'essai.

**Restent fermés pour tous, je n'en ai ouvert aucun :**
- ceux que `core/passe_outre.py` nomme : cloisonnement par société, droits de lecture, vérité d'un document (montants d'un acte, paiement supposé), unicité d'un numéro légal ;
- **un chantier annulé** : tout changement de statut y reste refusé, sans marque, Directeur compris (`raison_machine_etats`). Ce n'est pas dans la liste de `core/passe_outre.py` : c'est un refus de statut que je n'ai PAS ouvert, parce que le rouvrir revient à désannuler un chantier, un autre geste. **À trancher par l'orchestrateur.**
- un Clôturé ne passe pas par ce chemin : il se rouvre par son verrou propre (`motif_reouverture`, Directeur), inchangé.

**Les deux points « à vérifier », LUS dans le code, non joués :**
- *Verrou de recette / étapes bloquantes* (`services.py::verifier_transition_statut` et `verifier_avancement_etape`) : quand la société a configuré ses étapes, une étape bloquante non satisfaite (checklist, photos, séries, essais, matériel, dossier 82-21, fiche de recette) refuse l'AVANCE à tout le monde, Directeur compris, sans marque passable. Le recul n'est jamais bloqué par ces verrous. Ce sont des conditions de travail, pas un gel par statut ; je ne les ai pas ouvertes. **À trancher** : le Directeur doit-il pouvoir les passer outre ?
- *Saut arrêté en chemin* : oui, un saut du Directeur peut s'arrêter sur une de ces conditions (ou sur l'acompte, ou la convention 82-21) ; le 409 nomme l'étape et la raison, n'est pas marqué, rien n'est écrit. L'acompte et la convention 82-21 ont déjà leur propre motif de dérogation dans le corps (`motif_override_acompte`, `motif_derogation_8221`), transmis à chaque étape du saut ; les étapes bloquantes configurées n'en ont pas.

**Rappel pour l'écran** : le recul du Directeur a besoin, comme le saut, du champ de motif que le dialogue « Passer outre » n'a pas encore.

## Critique adverse du serveur, tour 3 (tête c746f99da1)

Tests à base **non lancés ici** : les 10 tests de `apps/installations/tests_critique_tour3.py` (un par route) attendent la CI. Gardes vertes : flake8, `lint-imports` (22 kept), `check_api_shapes.py`, `check_ownership.py`, `check_forme_code.py`. 17 tests sans base lancés, verts. Gel non touché. Travail fait sans sous-agent : les sept points se croisent dans les mêmes fichiers (`services.py`, `views/installation.py`, `garde_absence.py`).

**Point 3 — la clé du motif, pour la session transverse.** Nom exact : `motif_passe_outre`. Lue dans le **CORPS** de la requête (`request.data`), jamais dans un en-tête : `apps/installations/regles_etape.py::motif_du_saut`, constante `CHAMP_MOTIF_SAUT`. L'en-tête `X-Taqinor-Passe-Outre: directeur` reste nécessaire en plus. Quand le motif manque, le 409 porte `motif_requis: "motif_passe_outre"`. Routes qui la lisent : `PATCH chantiers/<id>/`, `POST chantiers/<id>/avancer-etape/`, `POST chantiers/<id>/mise-en-service/` ; en avant comme en arrière.

1. **Routes sœurs fermées au Technicien** (403, `code: droit_manquant`) :
   - `POST recurrences-intervention/` et `desactiver` : permission `PlanifierAuBureau` (`droits_intervention.py`) ajoutée à la vue.
   - `POST chantiers/<id>/creer-interventions-standard/` : garde d'entrée de la vue chantier (`permissions.py::GardesDEntree`, liste `ACTIONS_DU_BUREAU_AVANT_TOUT`). Je ne l'ai pas mise dans `ACTIONS_FICHE_DU_BUREAU` : cette liste n'est appliquée que branche par branche.
   - Ticket SAV : garde posée dans le service d'`installations` (`garde_absence.creer_depuis_ticket`, appelé par `services.creer_intervention_depuis_ticket`), **sans toucher `apps/sav`**. **Écart voulu, à trancher** : je ne refuse au Technicien que la POSE née d'un ticket ; le dépannage reste son geste (il porte `sav_gerer`, et la critique elle-même laisse ce point à l'orchestrateur). Pour tout fermer : une ligne dans `droits_intervention.refuser_pose_au_technicien`.
2. **Installateur par défaut** : il est affecté d'abord, jugé ensuite (`garde_absence.affecter_installateur`). Absent ce jour-là : 409 qui le nomme, la création (atomique) est annulée ; passe-outre du Directeur inscrit.
4. **Poses nées d'un ticket ou d'une récurrence** :
   - ticket : garde d'absence (409, passable outre par le Directeur) et garde d'acompte (409) ;
   - récurrence : c'est une tâche planifiée, personne à qui refuser. Quand le technicien par défaut est absent, la pose est créée SANS lui et son historique le dit (« Créée par la récurrence sans technicien : … À affecter. »). **Non fait, dit** : la garde d'acompte n'est pas appliquée aux récurrences (refuser dans la tâche ferait perdre l'occurrence en silence) ; à trancher si une récurrence de type pose doit exister.
5. **Membre ajouté à la main** : jugé aussi quand une équipe est nommée et que la pose est déplacée (`personnes_de` et la validation du PATCH).
6. **`mise-en-service`** : passe par `regles_etape.avancer_par_etape`. Le refus de rang revient marqué passable outre pour le Directeur, qui passe avec l'en-tête et un motif (étape par étape, les champs de mise en service écrits à l'arrivée). L'équipe garde son refus d'aujourd'hui, mot pour mot et dans la même forme (`raisons`) ; j'ai rétabli cette forme aussi pour `avancer-etape`, que mon envoi précédent avait changée pour l'équipe.
7. **Code `droit_manquant`** ajouté : lien du compte rendu et sa coupure, suppression du chantier, `commander-besoin`. Pour ces deux derniers le Technicien reçoit maintenant « Seul le bureau modifie la fiche du chantier. » au lieu du refus générique.

Point 8 (contrat de sortie) : non traité, il n'était pas dans la liste à fermer et le fichier n'est pas de mon lot.

## Contre-vérification à l'écran (pile sur 5f8ff3793f)

`docs/audits/l5-chantiers/lot3/verdicts-4/ContreVerification.md` n'était pas sur `origin/dev-l5-chantiers-lot3` à ma lecture : j'ai répondu depuis le message de l'orchestrateur. Tests à base **non lancés ici**.

- **`POST recurrences-intervention/` → 201 pour le Technicien : DÉJÀ corrigé**, dans le commit `8874e6fb18` (« Critique du serveur, tour 3 : routes sœurs fermées au Technicien… »), postérieur à la pile rejouée. Le Technicien reçoit 403 `droit_manquant`, rien n'est créé (test `test_1_recurrence_refusee_au_technicien`). **PATCH / PUT / DELETE** de cette route : elle ne les a pas, pour personne (`http_method_names = get, post` → 405) ; `desactiver` est refusé au Technicien. Test ajouté : `test_cv_recurrence_ni_modifiee_ni_supprimee_par_cette_route`. Constat à part, non corrigé : la création d'une récurrence ne vérifie pas la portée du compte sur le chantier (le chantier 80 répondait 404 à ce Technicien) ; pour le Technicien c'est fermé par le refus de rôle, pour un autre compte borné la question reste ouverte.
- **C4-3, menus de statut vides.** Le serveur ne sert au Technicien **aucune liste de transitions**, et n'en a jamais servi : aucun champ de ce genre dans la réponse d'une intervention. Rien n'a donc été retiré côté serveur. L'écran construit son menu seul (`frontend/src/pages/interventions/InterventionsPage.jsx:95`, `statutsOfferts` : la liste fixe `INTERVENTION_STATUSES` moins « Validée » quand `peut_valider` n'est pas vrai). Ce que le serveur ACCEPTE du Technicien sur son intervention : un PATCH dont le corps est `{statut}` seul, vers « À préparer », « Prête », « En route », « Sur site », « Terminée » (`views/intervention_liens.py::STATUTS_DU_TERRAIN`) ; « Validée » et tout autre champ sont refusés (403 `droit_manquant`). Il peut donc la commencer et la terminer. Test ajouté : `test_cv_le_technicien_commence_et_termine_son_intervention`. **Le menu vide est un défaut d'écran, hors de mes fichiers** : je ne l'ai pas reproduit (pas de pile) et je n'en connais pas la cause ; à voir par la session d'écran avec la capture du verdict.

## Critique adverse du serveur, tour 4 (tête 2b58a8b9dd)

`critique/serveur-regles-tour4.md` n'était pas encore sur la branche d'intégration : travail fait depuis le message. Tests à base **non lancés ici** (CI) : ils sont dans `apps/installations/tests_critique_tour3.py` (tests `test_t4_…` et `test_4_…`). Gardes vertes : flake8, `lint-imports` (22 kept), `check_api_shapes.py`, `check_ownership.py`, `check_forme_code.py`. Gel non touché. Sans sous-agent : les points se croisent dans `garde_absence.py`, `views/intervention.py` et `views/intervention_liens.py`.

1. **Équipes de pose : bureau seul.** Créer, modifier, supprimer une équipe est refusé au rôle Technicien (403 `droit_manquant`, « Seul le bureau crée, modifie ou supprime une équipe de pose. ») : `droits_intervention.EquipesAuBureau`, posée sur `views/equipe.py`. La lecture et la saisie d'indisponibilité gardent leurs règles.
2. **Suppression d'une intervention signée ou validée.** Le refus (phrase de l'équipe inchangée) revient marqué passable outre pour le Directeur ; il passe avec l'en-tête ET le motif `motif_passe_outre` (corps de la requête DELETE), inscrits au journal du chantier. Sans motif : 409 avec `motif_requis`. **Pour l'écran** : le DELETE doit porter un corps JSON.
3. **Une seule garde d'acompte** : `apps/installations/garde_acompte.py`. Elle est appelée par le formulaire d'intervention (création, PATCH), `confirmer-rdv`, l'agenda et la replanification de masse (par `garde_absence.garder_report`, quand une pose reçoit sa PREMIÈRE date — même règle que le PATCH, ACSV12), le ticket SAV et la récurrence. Récurrence : acompte non encaissé → la pose naît SANS date et son historique le dit (rien n'est perdu, rien n'est daté). **Non touché, volontairement** : `planifier-pose` garde sa propre garde, dont le corps exact est figé par le gel.
4. **Qui lève la garde** : le motif du bureau (`motif_override_acompte`) là où la vue a un corps que le service peut lire (formulaire) ; partout, le passe-outre du Directeur (en-tête, journal). **Limite dite** : par le ticket SAV, `confirmer-rdv` et l'agenda, le Responsable ne peut pas écrire de motif — le service ne reçoit pas le corps, et le faire passer demanderait de toucher `apps/sav` (interdit) et les signatures de `services.replanifier`. Il date la pose depuis sa fiche avec le motif. Le Directeur, lui, passe partout.
5. **Code `droit_manquant`** ajouté : note hors de l'équipe, configuration des étapes (« réservée au Directeur »), vue d'état du Commercial (permission de la vue chantier). **Non fait, dit** : (a) `tool-return` (`views/intervention.py`) est refusé par la permission commune `IsResponsableOrAdmin` de `authentication`, sans code dans tout l'ERP — hors de mon lot ; (b) trois refus directs de la même phrase d'état dans `views/photos_client.py` et `views/confirmation_pose.py` restent sans code (fichiers non nommés par la critique).
7. **Test d'acompte par ticket corrigé** : le chantier a maintenant un devis accepté sans acompte payé, et le test vérifie d'abord que la garde refuse bien ce chantier ; il échoue sans elle.

## Critique adverse du serveur, tour 5 (lane 55a7262590)

Tests à base **non lancés ici** (CI) : les tests `test_t5_…` de `apps/installations/tests_critique_tour3.py`. Gardes vertes : flake8, `lint-imports` (22 kept), `check_api_shapes.py`, `check_ownership.py`, `check_forme_code.py`. Gel non touché. Trois commits au lieu de six : les points 1, 2, 3 et 6 réécrivent les mêmes fonctions et vont ensemble ; le point 4 et le point 5 ont chacun le leur. Sans sous-agent, pour la même raison.

1. **Le refus d'acompte dit quoi faire.** Par le ticket SAV, `confirmer-rdv`, l'agenda et la replanification de masse, qui n'est pas Directeur lit la phrase du refus suivie de « Encaissez l'acompte, ou demandez au Directeur de passer outre. », avec `code: droit_manquant`. Au Directeur la phrase reste celle de l'équipe, marquée passable outre. Le formulaire d'intervention, où le bureau écrit son motif, est inchangé.
2. **Le motif du Directeur est au journal.** `motif_passe_outre` (corps) est inscrit avec chaque garde levée (`garde_acompte.tracer`, `garde_absence.tracer`). **Limite dite** : par le ticket SAV le motif n'est pas lisible (la vue est dans `apps/sav`, que je ne touche pas) ; le passe-outre y est inscrit sans motif. Pour l'y rendre lisible : une ligne dans la vue SAV, `garde_acompte.memoriser_requete(request)`.
3. **Acompte et absence jugés ensemble** (`garde_absence.garder_acompte_et_absence`, appelée par le report et par le ticket SAV) : le 409 porte les DEUX phrases dans `date_prevue` et `passe_outre_effet` annonce les deux conséquences ; un passe-outre lève les deux et chacune a sa ligne au journal. **Non couvert, dit** : le formulaire d'intervention juge encore l'absence (à la validation) puis l'acompte (à l'écriture), en deux refus successifs.
4. **`droit_manquant`** : `commander-manques` (permission de la grille au lieu de la permission sans code), refus de la vue d'état dans `views/confirmation_pose.py` et `views/photos_client.py` (une seule constante, `permissions.REFUS_VUE_ETAT`). Tests ajoutés pour ceux-là et pour les trois du tour 4 (note hors équipe, configuration des étapes, vue d'état).
5. **Annuler une intervention terminée ou validée** : le Directeur passe par `core/passe_outre.py` (refus marqué, en-tête, son motif d'annulation inscrit au journal du chantier). Les autres gardent le 409, avec « Demandez au Directeur si elle doit l'être. ». À savoir : `core/passe_outre.py` demande de ne pas écrire dans la phrase de l'équipe ce que seul le Directeur peut faire ; j'ai suivi la consigne du tour 5, qui demande cette phrase.
6. **Agenda testé par sa route** (`POST reporting/calendar/reschedule/`) : refus du Responsable, passage du Directeur, motif au journal.

Facultatifs : **non faits** (seconde copie de la garde dans `planification_pose.py`, dont le corps est figé par le gel ; journal écrit avant l'action).

## CI rouge (tête 9ba07c267d) — `test_cv_recurrence_ni_modifiee_ni_supprimee_par_cette_route`

Cause : `PlanifierAuBureau` jugeait aussi les verbes que la route ne sert à personne (PATCH, PUT, DELETE), et DRF juge les permissions (`initial()` → `check_permissions`) AVANT de choisir `http_method_not_allowed` (`rest_framework/views.py`, `dispatch`) ; le Technicien lisait donc 403 au lieu de 405. Correctif dans la vue, test inchangé : sur un verbe non servi, `self.action` est vide (`ViewSetMixin.initialize_request` : `action_map.get(method)`), et la permission du bureau n'est alors pas posée. Restent les deux gardes d'avant le tour 3, que le Technicien passait déjà (il créait des récurrences par elles) : il lit 405 comme tout le monde. Sur les verbes servis (`create`, `desactiver`), son 403 `droit_manquant` est inchangé. **Non lancé ici** (base) : relu sur le code de DRF installé, la CI confirmera.

## CI rouge (tête 5ff2fc0376) — `test_t5_4_refus_de_role_avec_le_code`, 404 au lieu de 403 sur `noter`

Défaut du TEST, pas de la vue : son intervention n'avait ni le Technicien comme technicien ni un créateur dans sa portée (`selectors.CHAMPS_PORTEE_INTERVENTION` = technicien, créateur), elle lui était donc cachée (404) avant tout refus de rôle. Le test tient maintenant les deux cas : (a) intervention hors de sa portée → 404 ; (b) intervention d'un collègue qu'il encadre (visible, mais il n'en est ni technicien ni membre) → 403 `droit_manquant`, phrase « seule son équipe y écrit une note », rien d'écrit. Vue non touchée. **Non lancé ici** (base) ; le cas (b) est relu sur le code (`core/scoping.visible_user_ids` : soi et ceux qu'on encadre ; `NoteDeSonInterventionMixin`), la CI confirmera. Le rouge des trois `cv_recurrence` est corrigé dans le commit précédent de cette lane (permission du bureau posée sur les seuls verbes servis).

## Rejeu des droits du tour 5 — P45-01 et P45-02 (pile sur 5ff2fc0376)

`rejeu-p4-5/RAPPORT.md` n'était pas sur la branche d'intégration : travail fait depuis le message. Tests à base **non lancés ici** (CI) : `apps/installations/tests_p45_montants_reserves.py`. Lancés ici, verts : les 4 tests sans base de la règle (`RegleSansBaseTests`). Gardes vertes : flake8, `lint-imports` (22 kept), `check_api_shapes.py`, `check_ownership.py`, `check_forme_code.py`. Gel non touché.

### P45-01 — aucun montant écrit sans le droit

**Une fonction** : `apps/installations/texte_libre.py::sans_montant(texte, user)`. Pour un compte connecté qui ne voit pas les montants de vente (`prochaine_action.voit_montants_vente`, la règle du lot), chaque LIGNE qui porte un montant écrit est remplacée en entier par « [montant réservé au bureau] ». **Une détection** : celle des actes (`MONTANT_ECRIT`), servie par `apps/documents/contrats/services.py::texte_sans_montant` (ajoutée ; `faits_chantier.texte_sans_montant` accepte une mention). Le texte enregistré n'est jamais modifié : Responsable et Directeur lisent tout. Sans compte connecté (lien public du client) et hors requête (tâche), rien n'est touché.

**Lecteurs couverts** (test par route avec le Technicien, le Responsable et le Directeur, sauf mention) :
- réserves du chantier, `GET chantiers/<id>/reserves/` (`services.reserve_contrat`, description et motif du retrait) ;
- réserves de l'intervention, `GET interventions/<id>/reserves/` et toutes les réponses du même sérialiseur (description, résolution, retrait) ;
- fil du chantier, `GET chantiers/<id>/fil/` ;
- historique du chantier et de l'intervention (corps, ancienne et nouvelle valeur), y compris la réponse de `noter` ;
- Réception, `GET chantiers/<id>/reception/` (test : aucun chiffre pour le Technicien) ;
- lignes de réserves servies aux actes (`selectors_recette`), bloc recette et pont vers la qualité (`selectors.py`), compte rendu d'intervention en PDF demandé par un compte connecté, phrase « Réserve(s) ouverte(s) : … » des refus — couverts par la fonction, **sans test de route propre**.

**Limites dites** :
- la détection est celle des actes : un chiffre SANS unité (« retenue de 900 ») n'est pas reconnu, pas plus ici que sur les actes ;
- c'est la ligne entière qui part, pas la seule phrase : un texte écrit sur une ligne est remplacé en entier ;
- le masquage du fil et des historiques vaut pour TOUTE note, pas seulement les réserves (c'est la règle « aucun montant visible sans le droit ») ;
- **non couverts, hors de mes fichiers** : le journal d'activité (lu par le seul Directeur, qui voit les montants), le flux d'activité de `apps/reporting/insights.py`, les notifications et les exports (aucun trouvé qui serve le texte d'une réserve ; je n'ai pas lu les autres apps ligne à ligne) ;
- **l'écran** lit des réponses déjà masquées ; je n'ai rien vérifié à l'écran.

### P45-02 — liste des équipes pour qui ouvre le Planning

`views/equipe.py::LectureDesEquipes`, sur la seule action `list` : passe un rôle du module, ou le profil qui lit les chantiers par l'octroi de la vue chantier sans être réduit à la vue d'état (Admin Ventes). Le Commercial, qui n'ouvre pas le Planning, reste refusé. Lecture seule ; créer, modifier, supprimer et la fiche d'une équipe restent fermés. Le sérialiseur des équipes ne porte aucun coût. Tests : Admin Ventes 200 puis 403 sur les écritures, Commercial 403, Technicien 200.

## P45-01, suite — lecteurs non couverts relevés par le vérificateur adverse

Tests à base **non lancés ici** (CI) : `AutresLecteursTests` dans `apps/installations/tests_p45_montants_reserves.py`. Lancés ici, verts : les 6 tests sans base (`RegleSansBaseTests`). Gardes vertes : flake8, `lint-imports` (22 kept), `check_api_shapes.py`, `check_ownership.py`, `check_forme_code.py`. Gel non touché. **Détection non touchée** (elle est à la session « serveur terrain et client »).

**Un point de passage en lecture** : `texte_libre.SansMontantMixin` (une liste de clés de texte libre, `texte_libre.CLES`), posé sur les sérialiseurs ; `texte_libre.sans_montant` pour les lecteurs qui ne sont pas des sérialiseurs.

1. **Note dictée** : `selectors_recette._memo` (`transcription`) et `VoiceMemoSerializer` (`transcript`). Test.
2. **Ticket SAV né d'une réserve** : `apps/sav/serializers.py::TicketSerializer` porte le mixin (`description`, `resume_resolution`) ; il importe la règle, aucun modèle. C'est la consigne de ce message ; jusqu'ici `apps/sav` m'était interdit. Test. **Non couvert, dit** : la RECHERCHE de tickets filtre encore sur la description brute (`sav/views.py`, `search_fields`) : un Technicien qui cherche « 900 » retrouve le ticket sans en lire le chiffre.
3. **Champs libres du chantier** (`notes`, `mes_pv_notes`, `acces_instructions`, `motif_annulation`) et **de l'intervention** (`compte_rendu`, `motif_annulation`) : mixin sur `InstallationSerializer` et `InterventionSerializer`. Tests (notes, instructions d'accès, compte rendu).
4. **Lus seulement** — mixin posé, **sans test de route propre** : justification de consommation, légende de photo (`caption`), note de retour d'outil, observations de re-vérification et de mise en service, commentaire d'écart de la recette de pompage. **Non couverts** : le PDF de consommation, les commentaires génériques de `records` et le filtre de la GED (apps de fondation, que le masque du chantier ne peut pas atteindre sans inverser les dépendances : à porter par une règle dans `core`, décision d'architecture).

**Écriture** : `texte_libre.EcritureSansMentionMixin`, un seul point de passage sur les deux vues (chantier et intervention : `modifier-reserve`, note dictée, PATCH, synchro). Un corps reçu d'un profil sans le droit qui porte « [montant réservé au bureau] » : 409 « Ce texte contient un montant réservé au bureau : demandez au bureau de le modifier. », rien n'est écrit. Test par la route `modifier-reserve`.

**Client** : le masque ne vise que les comptes INTERNES (`portee`) ; le client du portail lit sa réserve entière. Le « Technicien responsable » reste masqué. Test sans base.

**Mode LECTURE de la détection** : pas encore sur la branche d'intégration à ma lecture. Le jour où il l'est, UN seul appel est à changer : `texte_libre.sans_montant` (qui appelle aujourd'hui `documents.contrats.services.texte_sans_montant`, ligne entière remplacée).

## CI rouge (tête 3d3e6c5a89) — deux échecs, trace du chemin d'exécution

Je n'ai ni base ni Docker : **aucun des deux tests n'a été lancé ici**. Ce qui suit est la lecture ligne à ligne du code installé (`/usr/local/lib/python3.13/site-packages/rest_framework/`) et du dépôt.

### 1. `test_cv_recurrence_ni_modifiee_ni_supprimee_par_cette_route` — 403 au lieu de 405

**Pourquoi mon correctif précédent ne tenait pas.** Il jugeait `self.action` vide. Or le routeur donne une action à PATCH / PUT / DELETE même quand la route ne les sert pas : `routers.py` (route de détail) mappe `put → update`, `patch → partial_update`, `delete → destroy` dès que la classe porte ces méthodes, et un `ModelViewSet` les porte toutes. `http_method_names` ne retire rien de cette table. `self.action` valait donc `partial_update`, et la permission du bureau restait posée.

**Correctif** (`views/recurrence_intervention.py::get_permissions`) : on juge le VERBE — `request.method.lower() in self.http_method_names`.

**Trace, Technicien, `PATCH recurrences-intervention/<id>/`** :
1. `APIView.dispatch` (`views.py:514`) appelle `self.initial()` AVANT de choisir le gestionnaire.
2. `initial()` → `check_permissions()` → `get_permissions()` : `patch` n'est pas dans `['get', 'post', 'head', 'options']` → gardes = `IsResponsableOrAdmin` + `DroitDeLaGrille('intervention_gerer')`, sans `PlanifierAuBureau`.
3. Ces deux gardes laissent passer le Technicien : ce sont exactement celles avec lesquelles il obtenait 201 sur le POST avant le tour 3 (contre-vérification à l'écran, chantier 80), et il porte `intervention_gerer`.
4. Retour dans `dispatch` (`views.py:517-521`) : `patch` hors de `http_method_names` → `http_method_not_allowed` → **405**.
Même trace pour PUT et DELETE, et pour le Responsable. `POST …/desactiver/` par le Technicien : verbe servi → `PlanifierAuBureau` → 403 `droit_manquant`, inchangé.

### 2. `test_t5_4_refus_de_role_avec_le_code` — refus sans `droit_manquant` sur `chantiers/<id>/photos-client/`

**Pourquoi la route échappait à la fabrique.** La vue portait `permission_classes = [LectureDuModule]`. Le Commercial n'a d'octroi de lecture que pour la vue chantier (`OCTROIS_LECTURE[('installations', 'InstallationViewSet')]`) : sur `PhotosClientChantierView`, la permission COMMUNE `LectureDuModule` (`authentication`) le refusait la première, avec « Accès réservé aux rôles du module. », sans code. Mon refus codé, plus bas dans la vue, n'était jamais atteint.

**Correctif** : `permission_classes = [LectureDeLEtatSeulement, LectureDuModule]` sur les trois vues de `views/photos_client.py` et les deux de `views/confirmation_pose.py`.

**Trace, Commercial, `GET chantiers/<id>/photos-client/`** : `check_permissions` parcourt les permissions dans l'ordre ; `LectureDeLEtatSeulement.has_permission` : le compte lit seulement l'état → la vue n'a pas d'`action` → `None` n'est dans aucune liste d'actions ouvertes → refus ; `permission_denied(message=REFUS_VUE_ETAT)` (`views.py:180`) lève `PermissionDenied(detail={'detail': …, 'code': 'droit_manquant'})` → le corps porte `code`. Aucun profil ne gagne ni ne perd un accès : `LectureDuModule` refusait déjà ce compte, seule la phrase et le code changent.

**Autres refus nus trouvés dans `apps/installations/views/`** (grep de `PermissionDenied(` et des 403), maintenant codés `droit_manquant` : approbation d'un bon de commande (2), « Argent » du chantier, choix des photos du client, deux refus « hors de l'équipe » du suivi GPS, réouverture et clôture réservées au Directeur, dérogation à la date prévue, export des interventions. **Laissés tels quels, volontairement** : les quatre refus de consentement à la géolocalisation (ce ne sont pas des refus de rôle). **Hors de mes fichiers** : `LectureDuModule` et `IsResponsableOrAdmin` (`authentication`) refusent sans code dans tout l'ERP ; un profil autre que le Commercial qui bute sur elles lit encore un refus sans code.

## Critique adverse du diff serveur + gelés menacés (N° 40, N° 11, G1, G3, G4, suppression, P46)

**Lancé ici, vert** (sans base) : `core.tests.test_texte_libre` (10 tests), `RegleSansBaseTests` (6), et les 7 tests du détecteur de la session terrain (`VersionSansMontantRenduTests`), inchangés. **Non lancé ici** (base requise, la CI juge) : `GelMenaceTests`, `AutresLecteursTests`, `LecteursDesReservesTests`, `tests_critique_tour3`, `tests_aud302_destroy_garde`. Gardes vertes : flake8, `lint-imports` (22 kept), `check_api_shapes.py`, `check_ownership.py`, `check_forme_code.py`. Gel non touché. Un seul commit pour N° 40, N° 11, G1, G3, G4 (les points partagent les mêmes fichiers) ; un second pour la suppression et P46-03.

### Le module qui reste (G3)

- **Détection : `core/montants_ecrits.py`**, seul. C'est le module de la session terrain (`documents/contrats/montants_ecrits.py`), DÉPLACÉ dans `core` et corrigé ; l'ancien chemin n'existe plus. `faits_chantier.texte_sans_montant` et `contenu.montants_du_texte` l'appellent.
- **Deux modes, au même endroit** : `montants_ecrits.sans_montant(texte, mention, expression=False)` — LECTURE (`expression=True`, seule l'expression part) et ACTE (la ligne entière part).
- **Règle de lecture et gardes d'écriture : `core/texte_libre.py`** (déplacé de `installations/texte_libre.py`, qui n'existe plus). `sav` et `installations` l'importent de `core` : plus d'import d'une app à l'autre.
- Ajouté à la détection : chèque, virement, espèces, règlement, solde, encaissement, « mille » et « k », « reste à payer », un nombre suivi de « à encaisser / payer / régler » (P46-03). **N'est plus un montant** : un mot d'argent sans nombre qu'il introduit (trois mots au plus, pas de virgule entre les deux), « remise en état », un téléphone.
- **Limite dite** : la règle « trois mots au plus, sans virgule » laisse passer « retenue, après discussion avec le client, de 900 » (sans devise). Avec « DH », il est toujours pris.

### N° 40 — document du client

- `selectors_recette.reserves_pour_acte` rend le texte d'ORIGINE, quel que soit l'émetteur. La version sans montant est faite par l'acte (mode ACTE). **Réponse à la question du relecteur : non**, le client ne signe pas un acte masqué par le profil du Technicien.
- `intervention_pdf._reserves_payload` et `selectors.pv_recette_ci` passent par `texte_libre.pour_document` : jamais la mention interne ; pour un profil sans le droit, la ligne qui porte un vrai montant devient la mention des actes.
- « Prix du câble à revoir, rangée 3 panneau 12 » n'est plus retirée (exécuté).
- **Non fait** : le test demandé par la route d'émission du PV (PDF extrait). J'ai testé le sélecteur que l'acte lit, puis la version sans montant appliquée à ses lignes ; le PDF lui-même n'est pas rendu dans mon test.

### N° 11 et G1 — écriture

- **Tout sérialiseur masqué refuse** (409) un corps qui porte la mention : la garde est dans `SansMontantMixin.to_internal_value`. Test générique exécuté : chaque sous-classe du mixin (au moins 12) refuse.
- **Vues** : `EcritureSansMentionMixin` sur les vues chantier, intervention, recette et recette de pompage. Test générique exécuté sur toutes les routes de l'ERP. **Exception dite** : `TicketViewSet` (SAV) n'a pas la garde de vue — `sav/views.py` est un fichier au budget de lignes fermé ; son PATCH est gardé par le sérialiseur.
- **Synchro hors ligne** : `field_sync._apply_one` appelle `texte_libre.sans_reecriture` pour TOUS les types d'opération : l'élément est accepté, le champ qui porte la mention est ignoré, et le journal de l'opération (`FieldOp.result`) porte `champs_ignores` et le motif. La réponse de conflit ne rend plus la justification en clair.

### G4 et P46-02 — LISTE des champs et lecteurs couverts (à suivre par le relecteur)

Clés masquées en lecture (`texte_libre.CLES`) : `description`, `resolution`, `body`, `old_value`, `new_value`, `notes`, `mes_pv_notes`, `acces_instructions`, `motif_annulation`, `compte_rendu`, `transcript`, `transcription`, `justification`, `caption`, `note`, `observations`, `commentaire`, `commentaire_ecart`, `resume_resolution`, `instructions`, et le motif d'un `retrait`.

| Lecteur | Où | Test par la route |
|---|---|---|
| Réserves du chantier, de l'intervention | `chantiers/<id>/reserves/`, `interventions/<id>/reserves/` | oui |
| Fil du chantier | `chantiers/<id>/fil/` | oui |
| Historique du chantier, de l'intervention | `…/historique/` | oui |
| Réception | `chantiers/<id>/reception/` | oui (aucun chiffre) |
| Fiche du chantier : notes, consignes d'accès, notes de mise en service, motif d'annulation | `chantiers/<id>/` | oui (notes, consignes) |
| Fiche de l'intervention : compte rendu, motif d'annulation | `interventions/<id>/` | oui (compte rendu) |
| Mémo dicté | `interventions/<id>/memos/` et réserves du chantier | oui |
| Ticket SAV : description, résumé de résolution, instructions | `sav/tickets/<id>/` | **RETIRÉ (voie A du fuzz) : en clair** |
| Historique du ticket SAV | `sav/tickets/<id>/historique/` | **RETIRÉ (voie A du fuzz) : en clair** |
| Consommation (justification), légende de photo, retour d'outil, re-vérification, recette, recette de pompage | leurs sérialiseurs | non |
| Bloc recette, pont qualité, phrase « Réserve(s) ouverte(s) » des refus | sélecteurs | non |

**Non couverts** : la recherche de tickets SAV (filtre sur le texte brut) ; les commentaires génériques de `records` et le filtre de la GED (la règle est maintenant dans `core`, ils peuvent l'appeler : non fait, hors de mes fichiers) ; le flux d'activité de `reporting/insights.py` ; le PDF de consommation ; toute clé de texte libre qui ne porte pas l'un des noms ci-dessus.

**P46-04** : le mode LECTURE ne remplace plus que l'expression (« retenue de [montant réservé au bureau] sur le solde »).

### Suppression d'une intervention (hors liste)

`intervention_liens.garder_suppression` : tout profil autre que le Directeur lit 403 `droit_manquant`, « Supprimer une intervention est réservé au Directeur : demandez au Directeur. Pour l'écarter sans la supprimer, annulez-la. » Le Directeur supprime comme avant (trace au fil du chantier et au journal ; signée ou validée : en-tête et motif). **Tests modifiés, à connaître** : `tests_aud302_destroy_garde.py` jouait la suppression avec un Responsable, il la joue maintenant avec le Directeur ; `tests_critique_tour3.test_t4_…` attendait 409 pour le Responsable, il attend 403. Le Technicien lisait déjà 403, avec la phrase du bureau.

## CI rouge `api-fuzz-pr (3)` — PUT `sav/tickets/{id}/` : voie A, et ce qu'elle coûte

**Voie prise : A.** `apps/sav/serializers.py` est revenu EXACTEMENT à sa version de `main` ; plus aucun fichier d'`apps/sav` n'est dans le diff.

**Vérifié par exécution** : `scripts/fuzz/api_fuzz_scope.py proprietaires` choisit les apps d'après les fichiers modifiés (un fichier d'`apps/<x>/` hors tests ajoute `apps.<x>`). Nourri de la liste des fichiers de la branche d'intégration plus les miens, il rend : achats, crm, dataimport, documents, installations, notifications, reporting, stock, ventes, visites, authentication, core — **`apps.sav` n'y est plus**. Mon fichier était le seul d'`apps/sav` dans le diff de la branche d'intégration. Je n'ai pas lancé le fuzz lui-même (pas de base).

**Ce que la voie A coûte, à dire au relecteur : le ticket SAV n'est PLUS masqué.** La description, les instructions, le résumé de résolution et l'historique d'un ticket SAV se relisent en clair par un Technicien (G4 et le point 2 du vérificateur précédent sont ROUVERTS). La règle étant dans `core`, il n'existe pas de moyen de masquer un sérialiseur du SAV sans toucher un fichier du SAV, sauf un masque global dans la vue de base de `core` (toutes les réponses de l'ERP) : changement d'architecture, non fait, à décider par Reda.

**Pourquoi pas la voie B ici.** Lu dans le code, pas exécuté :
- `cause` / `remede` : le harnais (`scripts/fuzz/prepare_fuzz_env.py`, `REGLES_PAR_CHEMIN`) n'a aucune règle ni semence pour `sav.CauseDefaillance` et `sav.RemedeDefaillance` ; le fuzz envoie donc un identifiant quelconque. Correctible au harnais (deux règles, deux semences).
- `equipement` : la semence crée UN équipement en service ; le refus « n'est plus en service » vient d'un équipement retiré PENDANT le run par une autre opération du fuzz. Un filtre au départ ne le garantit pas ; le correctif juste est côté SAV (un refus d'état en 409 comme le reste du dépôt, sans toucher à la règle `validate_equipement`), donc un changement du contrat du SAV.
- Les trois erreurs arrivent mêlées, ce qui garde le 400 (`IdInconnu404Mixin` ne convertit que les identifiants inconnus SEULS).
Sans pouvoir lancer le fuzz, je ne peux pas prouver B ; et B ne serait jugé par la CI que si le SAV revient dans le diff. **Ordre proposé** : B dans un lot du SAV (harnais + 409), puis les trois lignes du masque sur `TicketSerializer` et `TicketActivitySerializer` (`from core.texte_libre import SansMontantMixin`), avec les deux tests de route que j'ai retirés (`test_ticket_sav_ne_d_une_reserve`, `test_g4_instructions_et_historique_du_ticket_sav`, lisibles dans l'historique de `tests_p45_montants_reserves.py`).

Lancé ici, vert : `core.tests.test_texte_libre` (10) et `RegleSansBaseTests` (6). Gardes vertes : flake8, `lint-imports`, `check_api_shapes.py`, `check_ownership.py`, `check_forme_code.py`.

## CI rouge (tête ff56ad77f1, `backend-tests-shard (7)`) — les deux tests, par le code

Ni base ni Docker : **aucun des deux tests n'a été relancé ici**. Lancés ici, verts : `core.tests.test_texte_libre` (11) et `RegleSansBaseTests` (6). Gardes : flake8, `lint-imports`, `check_api_shapes.py`, `check_ownership.py` verts ; `check_forme_code.py` rouge sur le seul `frontend/src/pages/installations/PlanificationPage.test.jsx` (lane Planning, déjà rouge sur la branche d'intégration seule).

### 1. `test_n11_synchro_hors_ligne_n_ecrase_pas_la_justification` — `'error' != 'applied'`

**Cause lue dans le code : c'est mon test, pas la synchro.** `field_sync._h_consommation_ligne` rappelle `field_capture.ensure_consommation(iv)` à chaque opération ; cette fonction SUPPRIME toute ligne de nomenclature (`hors_nomenclature=False`) absente du devis du chantier (`field_capture.py`, « Retire les lignes nomenclature disparues »). Ma ligne d'essai était de ce type, sur un chantier sans devis : elle était supprimée juste avant d'être cherchée → `FieldOpError('Ligne de consommation inconnue.')` → `status: 'error'`. Ce refus ne vient pas de la garde du texte masqué, qui ne lève jamais (`texte_libre.sans_reecriture` rend le corps sans le champ et la liste des champs ignorés).
**Changé** : la ligne du test est créée `hors_nomenclature=True` (jamais retirée). Le produit n'est pas modifié. **Non prouvé ici** : que le test passe ; la trace ci-dessus est une lecture.
**Trace attendue** : `_apply_one` → droit `intervention_gerer` (le Technicien l'a) → `sans_reecriture(payload, user)` retire `justification` (elle porte la mention) → le gestionnaire pose la quantité, `'justification' in payload` est faux donc elle reste → `FieldOp.result` porte `champs_ignores: ['justification']` → `status: 'applied'`.

### 2. `test_champs_libres_du_chantier` — `98765` dans le détail du chantier servi au Technicien

**Je n'ai pas pu imprimer la clé fautive** (pas de base pour servir la route). Par le code : le mixin masquait une LISTE de clés au premier niveau seulement ; le détail du chantier imbrique des objets (interventions, réserves, résumés) et sert du texte sous d'autres noms.
**Changé, au point de passage** (`core/texte_libre.py`) : plus de liste de champs. `SansMontantMixin.to_representation` passe TOUTE chaîne de la réponse, à toute profondeur (objets et listes imbriqués), par la règle de lecture. Une chaîne sans montant écrit (référence, date, téléphone, libellé, nombre servi en texte comme « 81000.00 ») ressort identique — testé sans base (`PointDePassageTests`). `texte_libre.CLES` n'existe plus.
**Conséquences à connaître** : sur les réponses des sérialiseurs masqués (chantier, intervention, réserve, historiques, mémo, consommation, photo, retour d'outil, re-vérification, recettes), un Technicien ne lit plus aucun montant écrit avec devise ou mot d'argent, quel que soit le champ, y compris un libellé fabriqué par le serveur. La garde d'écriture, elle, regardait déjà tout le corps reçu. **Risque dit** : un test existant qui attendrait, pour un Technicien, une chaîne exacte portant un montant écrit passerait au rouge ; je n'en ai pas cherché la liste.

### Rappel `api-fuzz-pr (3)`

Traité au tour précédent par la voie A (plus aucun fichier d'`apps/sav` dans le diff ; section ci-dessus). Le ticket SAV reste en clair pour le Technicien tant que le lot du SAV n'a pas pris la voie B.

## Tour 7 à l'écran — « Horaires » de la fiche d'arrivée en clair : le point de passage monte à la VUE

Vu sur la pile ff56ad77f1, donc AVANT mon commit « toute chaîne de la réponse ». Ce commit couvrait déjà les sérialiseurs ; il ne couvrait pas les réponses bâties à la main (en-tête du chantier, tournée, fiche d'arrivée : `entete_chantier.py` joint consignes et horaires hors sérialiseur).

**Changé** (`core/texte_libre.py`) :
- `LectureSansMontantMixin.finalize_response` : pour un profil interne sans le droit des montants, TOUTE chaîne de la réponse JSON d'une vue, à toute profondeur, passe par la règle — sérialiseur ou objet bâti à la main, refus compris. Un fichier (PDF, photo) n'est pas touché.
- `EcritureSansMentionMixin` en hérite (lecture + refus 409 d'un corps qui porte la mention).
- **Où il est posé** : sur `views/_openapi.py::JsonOnlyMixin`, que toutes les vues de l'app des chantiers portent ; ajouté aux quatre vues qui ne l'avaient pas (`ControleBudgetaireCommandeView`, `PhotoInterventionView` ; `FieldSyncView` et `TourneeLivraisonView` en lecture seule, sans 409 pour ne pas bloquer la file hors ligne).
- **Liste blanche explicite** (`PAS_DU_TEXTE_LIBRE`) : `url`, `reference`, `numero`, `email`, `telephone`, `code`, `token`, `jeton`, `lien`, `slug`, `uuid`, `client_op_id`, et toute clé finissant par `_url`. Tout le reste est relu.

**Test générique exécuté ici, vert** : chaque vue interne de l'app des chantiers résolue par le routeur porte le point de passage (plus de 50 vues) ; seule exception, nommée dans le test : `views_meteo.meteo_terrain` (météo, aucun texte libre). Autre test exécuté : une réponse bâtie à la main passe par le crochet réel de la vue (« 9 h - 12 h, pourboire [montant réservé au bureau] » pour le Technicien, texte entier pour le bureau, `url` intacte). Total sans base : 13 tests `core.tests.test_texte_libre` + 6 `RegleSansBaseTests`, verts. **Non lancé** : tout test à base.

**Limites dites** :
- la couverture est celle de l'app des chantiers. Un texte du chantier servi par une AUTRE app (reporting, GED, SAV, documents, portail) n'est pas masqué ;
- un montant écrit sans devise ni mot d'argent (« 900 » seul) n'est pas reconnu, où qu'il soit ;
- les vues d'achats et de stock de l'app reçoivent le même masque : un profil sans `prix_vente_voir` n'y lit plus de montant ÉCRIT en toutes lettres dans un texte ; les montants servis en nombres ne sont pas concernés (ils ont leurs propres droits) ;
- **risque de tests existants** : un test qui attend, pour un Technicien, une chaîne exacte portant un montant écrit passera au rouge ; non recensé.

## Gelé n° 40, règle précisée — une réserve reste imprimée dans la version sans montant

**Changé** :
- `core/montants_ecrits.py::sans_proposition(texte)` : retire la seule PROPOSITION qui porte le montant — du séparateur qui la précède (virgule, point-virgule, tiret, « avec », « et ») jusqu'à sa fin (ponctuation, tiret, parenthèse, fin de ligne) — sans mention de remplacement.
- `documents/contrats/faits_chantier.py::reserve_sans_montant(ligne, numero, langue)` : appliquée aux trois listes de réserves d'un acte (`reserves`, `reserves_chantier`, `reserves_ecrites`). S'il ne reste aucun mot du défaut : « Réserve n° N — détail au dossier du chantier », suivie de sa date et de son responsable (texte arabe prévu). Les AUTRES champs libres d'un acte (conditions, constats, suite de livraison, délai) gardent la règle de la ligne entière remplacée par la mention : la précision ne visait que les réserves.

**Exécuté ici, vert** (62 tests sans base : rendu HTML et PDF des actes, version sans montant, règle partagée) :
- « Onduleur à refixer, retenue de 900 DH jusqu'à la reprise (avant le 15/01) » → « Onduleur à refixer (avant le 15/01) » ;
- « Retenue de 900 DH (signalée le 01/12/2026 ; à lever avant le 15/01/2027 ; responsable : Karim) » → « Réserve n° 2 — détail au dossier du chantier (signalée le … ; responsable : Karim) » ;
- « Prix du câble à revoir, rangée 3 panneau 12 » et « Goulotte à refixer » : inchangées ;
- le compte : autant de lignes imprimées que de réserves ; ni mention de remplacement ni « 900 » dans les réserves.

**Tests de la session terrain modifiés, à connaître** (`apps/documents/tests/test_contrats_rendu.py`) : deux attentes fixaient l'ancienne règle pour les réserves (`[mention]`) ; elles attendent maintenant « Réserve n° 1 — détail au dossier du chantier » et « Onduleur rayé. ». Un test ajouté : `test_reserve_sans_montant_reste_imprimee`.

**Limites dites** : « N » est le rang de la réserve dans l'acte, pas un numéro enregistré (l'acte ne reçoit pas d'identifiant) ; une proposition sans séparateur (« Carrelage fendu retenue 900 DH ») part en entier, la ligne dit alors son numéro ; non vérifié à l'écran ni par la route d'émission.

**Rappel de l'écran des droits (fiche 73, consignes et horaires)** : vu sur une pile antérieure à mes deux derniers commits ; la couverture par le point de passage de la vue est celle de la section précédente. Non rejoué par moi.

## CI rouge (tête 656b1b544f) — suppression réservée au Directeur : appelants et test ancien

**En tête : aucun appelant légitime du produit ne dépend d'une suppression par un autre profil.** Cherché par le code :
- écran : `frontend/src/features/installations/fiche/GestesIntervention.jsx:32` n'offre « Supprimer » qu'au Directeur (`useEstDirecteur`) ; c'est le seul appelant de `installationsApi.supprimerIntervention`. `installationsApi.deleteIntervention` (l.194) n'a aucun appelant hors tests ;
- assistant : aucune action de suppression d'intervention dans les `agent_actions.py` ;
- synchro hors ligne : aucun type d'opération ne supprime une intervention (`field_sync.FIELD_OP_HANDLERS`) ;
- serveur : aucun `Intervention…delete()` hors de la route.
La suppression n'est donc laissée ouverte à aucun autre cas.

**Test ancien adapté, sans l'affaiblir** — `apps/installations/tests.py::TestStatusAndMES.test_intervention_edit_and_delete_log_chantier_chatter` : garde la modification et sa ligne au fil ; ajoute le refus 403 `droit_manquant` du Responsable d'origine (rien supprimé, rien noté) ; puis la suppression par le Directeur et sa ligne « Intervention supprimée » au fil. L'intervention n'est ni signée ni validée : la règle n'exige ni en-tête ni motif dans ce cas (ils le sont pour une signée ou validée, test `test_t4_…` de `tests_critique_tour3.py`). **Non lancé ici** (base).
**Autres tests qui suppriment une intervention** : `tests_aud302_destroy_garde.py` et `tests_critique_tour3.py`, déjà adaptés au tour de la règle. Mon premier grep avait manqué `tests.py` (appel écrit sur deux lignes) ; repassé avec un motif sur deux lignes : aucun autre.

**Les deux tests de `tests_p45_montants_reserves` encore rouges sur 656b1b544f** : cette tête ne contenait PAS mes correctifs (vérifié : `git merge-base --is-ancestor` répond non pour les deux commits). `test_champs_libres_du_chantier` : commits 5876b158f4 (toute chaîne de la réponse) et 3857e16b1d (point de passage à la vue). `test_n11_…` : commit 5876b158f4 (ligne d'essai hors nomenclature). Test ancien de suppression : 5a97627a61. Ils sont sur la lane depuis ; à juger sur la tête suivante.

## Rejeu des droits du tour 7 (P47-01, P47-04) — ce qui est déjà fermé, ce qui change, la fonction publique

Le rejeu a été joué sur ff56ad77f1, sans mes commits postérieurs. Rien de ce qui suit n'a été rejoué à l'écran par moi ; les tests à base ne sont pas lancés ici.

### Déjà fermé par des commits postérieurs à la pile (par le code)

- **(1) carte client de la fiche, consignes d'accès** et **(2) onglet Trajet, horaires d'accès (cinq réponses)** : toute réponse JSON d'une vue de l'app des chantiers passe par le masque, sérialiseur ou non (5876b158f4 puis 3857e16b1d). **Réserve** : je n'ai pas la liste des cinq réponses ; si l'une d'elles est servie par une AUTRE app, elle n'est pas couverte.
- **« Ma journée »** : deux routes portent ce nom. Celle de l'app des chantiers est couverte par le même point de passage. **Celle de `apps/visites` (`MaJourneeView`) ne l'est pas** : hors de mes fichiers ; une ligne suffit (voir « fonction publique »).

### Changé ce tour — détecteur (`core/montants_ecrits.py`)

- **(7) verbes d'argent** : payer / paie / payé, doit / devoir, encaisser, verser, régler, rembourser, facturer gouvernent DIRECTEMENT le nombre (rien entre eux, ou de petits mots : encore, déjà, nous, lui…). « Le client paie 12 000 en espèces », « Il doit encore 3 200 » sont pris ; « il doit revenir le 15 » ne l'est pas.
- **P47-04, sur-masquage** : « avoir » n'est un mot d'argent que suivi de « de » (« un avoir de 300 ») — « Il faut avoir 3 câbles » reste lisible. Un nombre suivi d'un nom d'objet (mot au pluriel qui n'est ni un petit mot ni un participe d'argent, ou une liste d'objets au singulier) ou d'un mois n'est jamais un montant.
- **La table de cas** : `core/tests/test_montants_ecrits_table.py`, UN test paramétré, **69 phrases** (37 masquées avec le texte exact lu, 32 lisibles), exemples des tours 5, 6 et 7 inclus. Exécutée ici : 0 écart.
- **Limites dites** : un montant sans devise suivi d'un mot au pluriel inconnu de la liste des participes (« retenue de 900 appliqués ») serait pris pour une quantité, donc laissé lisible ; « 1 câble » au singulier n'est reconnu comme quantité que pour les objets de la liste ; un nombre seul sans devise ni mot ou verbe d'argent n'est jamais reconnu.

### La fonction publique, pour « serveur terrain et client » (PDF) et « serveur fiche » (recherche)

Tout est dans `core` (aucun import d'app, `lint-imports` vert, 22 contrats) :

| Besoin | Appel | Mode |
|---|---|---|
| Un texte lu par un profil interne | `core.texte_libre.sans_montant(texte, user=None)` | LECTURE : seule l'expression du montant devient « [montant réservé au bureau] » |
| Une réponse entière (objet ou liste imbriqués : résultats de recherche) | `core.texte_libre.lecture(donnees, user=None)` | LECTURE, sur toute chaîne ; liste blanche `PAS_DU_TEXTE_LIBRE` |
| Une vue entière | hériter de `core.texte_libre.LectureSansMontantMixin` (ou `EcritureSansMentionMixin` : lecture + refus 409 d'un corps qui porte la mention) | LECTURE |
| Un texte imprimé sur un DOCUMENT (PDF du rapport SAV, fiche, compte rendu) | `core.texte_libre.pour_document(texte, user=None, langue='fr')` | ACTE : jamais la mention interne ; pour un profil sans le droit, la ligne qui porte un montant devient la mention des actes |
| Une réserve dans la version sans montant d'un acte | `apps.documents.contrats.faits_chantier.reserve_sans_montant(ligne, numero, langue)` | ACTE précisé : seule la proposition du montant part |
| La règle nue | `core.montants_ecrits.portees(texte)`, `.sans_montant(texte, mention, expression=False)`, `.sans_proposition(texte)` | détection, deux modes |

`user=None` : le lecteur de la requête en cours. Qui est masqué : `core.texte_libre.masque(user)` (compte interne connecté sans `ventes_voir` + `prix_vente_voir`). Rien n'est masqué hors requête, sans compte, ni pour le client du portail.

### Non couvert, à porter par leurs propriétaires

PDF du rapport SAV et fiche-pdf, ticket SAV et son historique, recherche globale, `MaJourneeView` des visites, commentaires génériques, GED, flux d'activité du reporting.

## Critique adverse du tour 7 (`critique-masque-tour7.md`) et bloquant api-fuzz

### EN TÊTE — ce que je n'ai PAS fermé

1. **Le fuzz re-sélectionne le SAV.** B1 remet `apps/sav` dans mon diff : le défaut ancien de `PUT sav/tickets/{id}/` (route A du tour précédent) peut rougir `api-fuzz` de nouveau. Non rejoué ici (base). La route B (graines du harnais, 409 d'un équipement retiré) reste à faire par un lot SAV.
2. **PDF du contrat de maintenance : `notes` imprimées en clair.** La session terrain avait masqué `apps/sav/pdf.py` de son côté (fonction `_lu`, mode LECTURE) ; à la fusion j'ai gardé SA version entière. Elle ne couvre pas les notes du contrat, ni cause / remède / catégorie. Les tests du PDF écrits par mon sous-agent sont retirés avec son code.
3. **Coût du ticket dans l'historique du SAV** (`old_value` / `new_value` du champ `cout`, nombre nu) : lisible par un profil qui ne voit pas le coût sur le ticket. Fuite structurée, hors texte libre : à trancher.
4. **Copies d'un texte vers une autre app** : réserve recopiée dans la note CLIENT du devis (`ventes/domain/gammes.py:304`, M3) ; description du ticket recopiée dans une note de lead (`creer_lead`) ; résumé d'activité recopié au journal du CRM. Non touchées : elles changent le contenu d'un document d'une autre app.
5. **Lecteurs d'autres apps non couverts** : `reporting/calendar.py` (l.114, 406, 565) et `reporting/search.py` l.690 lisent `records.Activity` directement ; export de données personnelles du SAV (`dsr_provider.py`) ; exports fichier génériques ; `MaJourneeView` des visites ; GED.
6. **Réponses d'erreur (4xx, 5xx) : plus jamais relues par le masque** (consigne du bloquant). Un refus qui recopierait un texte d'origine le servirait en clair ; le conflit de la synchro masque déjà le sien lui-même.
7. **Deux limites connues du détecteur**, sans devise : « Payé 1200/2400 », « Il nous manque 900 balles » (listées dans le test avec leur raison).
8. **Conséquence de G3 à connaître** : un Technicien qui écrit lui-même un montant dans son compte rendu ne peut plus modifier ce champ ensuite (il lui est servi masqué) ; le bureau le peut.
9. Rien n'est rejoué à l'écran ; aucun test à base lancé ici. Sans base : 44 tests verts.

### Bloquant api-fuzz — 500 au lieu de 401 (commit 1392c2da52)

`LectureSansMontantMixin.finalize_response` n'authentifie plus : il lit le compte DÉJÀ résolu par DRF (`request._user`) ; non résolu ou réponse d'erreur → rien n'est touché. Une panne du masque rend le champ VIDE et trace l'erreur, jamais 500 ni l'original. Tests par la vraie `dispatch` (sans base), pour les deux mixins de vue, GET et POST : en-tête mal formé + suffixe → 404 ; sans suffixe → 401 ; anonyme → 401 ; compte résolu → masqué comme avant ; panne du masque → 200, champ vide ; garde : aucun mixin de vue ne lit `request.user` hors de `initial()`. **Prouvé** : ces tests échouent sur l'ancien code (1 échec, 5 erreurs), passent sur le nouveau.

### Par point

| Point | Commit | Fait |
|---|---|---|
| G1 détecteur | 3bd97289c3 | La table des 140 phrases, recopiée telle quelle, est le test `core/tests/test_montants_ecrits_critique.py` : 138 passent, 2 limites connues sans devise. (La tête jugée n'avait pas mon commit précédent : 29 écarts restaient, pas 53.) |
| G3 écriture | 33ca1a2ca8 | Un champ servi masqué ne s'écrit pas du tout : jugé sur la valeur EN BASE (`core.texte_libre.refuser_ecriture`, `servi_masque`), dans tout sérialiseur masqué, dans `modifier-reserve`, et hors ligne (justification ignorée avec trace). Cinq retouches testées : toutes refusées. M2 : plus de réserve hors ligne créée vide (l'opération est en erreur). |
| B3 + G4 PDF | b29e6be21e, 188eceef3e | Justification de consommation par `pour_document` ; réserves du PDF du compte rendu et du PV par `core.texte_libre.reserve_pour_document(texte, numero, user=None, langue='fr')` — la règle des actes, déplacée dans `core.montants_ecrits.reserve_sans_montant`. Ligne de la justification rendue identique à celle de la session terrain (aucun conflit). |
| B1 SAV | f1e3d5c63b | Sérialiseurs (ticket, historique, intervention, garantie, problème, contrat…), vues, fiche de l'assistant. PDF : version de la session terrain (voir en tête, 2). La réserve recopiée dans le ticket reste entière en base ; elle est masquée à la lecture du ticket. |
| G5 commentaires | 19b55364a5 | Commentaires et activités masqués à la lecture ; chaque notification masquée pour SON destinataire, avant la coupe à 200. |
| Garde générique | a220e6e38b | `LecteursOubliesTests` : tout module qui fabrique un PDF (chantiers, SAV) appelle la règle ou figure dans une liste d'exceptions motivée ; tout sérialiseur du SAV et des commentaires qui sert un `TextField` porte le mixin. Guide de montage passé par la règle. |

**Les autres sessions appellent bien ma fonction** (vérifié sur leurs branches) : `reporting/search.py` (serveur fiche) importe `core.texte_libre.sans_montant` ; `intervention_pdf.py` et `sav/pdf.py` (serveur terrain) aussi. Aucun second détecteur trouvé.

Sous-agents : deux lanes légères (SAV, commentaires), relues par moi avant validation. Gardes au dernier commit : flake8 0, `lint-imports` 22/0, `check_forme_code` OK, `check_api_shapes` OK, `check_ownership` OK.
