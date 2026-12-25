# Lot 4, lot `contrats-onglet` — rapport (24/12/2026)

## Arrêt de la session (25/12/2026) — où j'en suis

- Dernier code livré : e50d628524 (M2, corbeille). Depuis : seulement la fusion de `origin/dev-l5-chantiers-lot3` (e6b4595e47) dans la branche (2f47f96f87 ; un conflit, l'empreinte de `docs/CODEMAP.md`, recalculée par `codemap_fingerprint.py --write`) ; après fusion, 124 tests d'écran des contrats verts, `lint-imports` 22 tenus.
- Reprise demandée puis annulée : RIEN de construit. Le tri en lecture seule des 36 tâches ACTR ouvertes (plans documents, facturation, transverse) a été lancé puis arrêté sans résultat. Les deux restes du lot 3 ne sont PAS traités : (a) une ancienne ligne brute de réserve, dont la réserve est levée ou corrigée, reste « écrite à la main » et s'imprime avec son montant (`faits_chantier.py::reserves_du_chantier` — piste essayée puis retirée sans commit : passer aussi les lignes écrites par `reserve_sans_montant` ; cela change la règle gelée n° 40 pour les lignes vraiment écrites à la main, donc à décider) ; (b) le « PV après-vente résidentiel » sans réserves ouvertes : pas instruit, je n'ai pas trouvé ce document sous `apps/documents/contrats/`.
- Toujours vrai : aucun test serveur de `test_contrats_signature.py` (13 tests) n'a tourné ; Django n'est pas installé sur ce poste. Question ouverte pour Reda : D-ACTR-12 (envoi d'un acte à un client opposé : permis avec alerte, ou refusé).

## M2, suite : la contre-vérification avait raison (24/12/2026) — e50d628524

Mon « M2 — FAIT (36ceb3dce8) » plus bas était FAUX pour un cas : le PDF d'un acte mis en corbeille puis redéposé. Cause relue dans le code : `ged/services.py::find_document_by_source` rend le plus ancien document, corbeille comprise ; le retrait visait donc l'ancien (en corbeille) et le nouveau restait partagé. `document_ged` avait le même défaut dans l'autre sens (il rendait `None` alors qu'un document vivant existait).

- **Appelants de `find_document_by_source` lus (grep, hors tests)** : `monitoring/report_carbon.py`, `installations/serializers_gel_cloture.py`, `calepinage/services/pack_technique.py`, `documents/builders.py`, la migration `ged/0048`, et `deposit_document` lui-même (branche sans versionnement). Ils comptent sur « un seul, le plus ancien » pour ne pas redéposer : la fonction n'est PAS changée.
- **Fonction voisine** : `apps/ged/selectors.py::documents_par_source(company, *, source_type, source_id, vivants=True)` — tous les documents d'une source, plus ancien d'abord, corbeille écartée par défaut. CHOIX : dans `selectors.py` (1 505 lignes après ajout) et non `services.py` comme demandé, parce que `ged/services.py` fait 6 980 lignes et que la garde de taille (FICHIER_MUR, ≥ 2 000 lignes) refuse qu'il grossisse sans tâche cochée qui l'autorise ; c'est une lecture pure, sa place est un sélecteur. `documents` ne lit toujours aucun modèle de `ged`.
- **Retrait** : `_retirer_version_du_portail` retire le partage de TOUS les documents de l'acte (les deux versions, les deux langues, corbeille comprise — un document restauré ne revient pas partagé).
- **`document_ged`** rend le plus ancien document VIVANT, c'est-à-dire celui que `deposit_document(versionner_si_modifie=True)` versionne (même filtre, même ordre). CHOIX : « le plus ancien vivant » et non « le plus récent » comme demandé, pour rester celui que le dépôt écrit ; avec un seul document vivant, les deux sont le même.
- **Tests par la route du portail** (`GET /api/django/portail/mes-documents/`, compte portail du client) : `PortailApresCorbeilleTests::test_corbeille_puis_nouveau_depot_puis_annulation_rien_ne_reste` et `::test_sans_corbeille_annulation_puis_retablissement_inchanges`.

**Ce qui n'a PAS tourné** : aucun test serveur, ni ces deux-là ni les 11 autres du fichier (ni Docker ni base). Points où le banc peut se tromper faute d'essai : la mise en corbeille d'un PDF d'acte émis pourrait être refusée par une garde de la GED (archivage légal, rétention) ; `provisionner_compte_portail_client` sur le client de `Vente`. `check_forme_code.py` et `check_test_placement.py` : inopérantes ici (clone superficiel). Rejoué et vert : flake8 `E9,F,W6` sur `apps/documents` (et `apps/ged`, un seul message, ancien, dans une migration que je n'ai pas touchée), `lint-imports` 22 tenus, `check_api_shapes.py`, `check_ownership.py`, `check_duplicats_litteraux.py`.

## Critique adverse du lot 4 : M2, M4, APOD17 (24/12/2026)

**APOD17 n'est PAS à moi.** Le brief (`BRIEF-LOT4.md`, tableau des lots) la donne au lot `ecran-directeur`, qui l'a faite (60486e976e, son rapport). Je n'ai pas touché ses deux constantes. Constat relu : `useEstDirecteur` (`frontend/src/hooks/useHasPermission.js`) lit encore `journal_activite_voir` — APOD2 n'est pas sur la branche — donc retirer l'ancien droit des deux bancs aujourd'hui les rendrait rouges ; « à la place » ne peut être tenu qu'avec APOD2. Fichier partagé : `ContratsChantier.test.jsx` (l. 42) est dans mon dossier, la ligne est du lot `ecran-directeur`.

**M4 — FAIT (19aeb4ccd2).** `liens.client_oppose` lit maintenant aussi le lead porté par le chantier (`Installation.lead`), par la garde unique `peut_contacter` importée du sélecteur `apps.crm.selectors` (elle y est déjà exposée ; aucun calcul local, aucune seconde fonction). La branche `lane/l5ch3-opposition` n'existe pas sur `origin` (`git fetch` : « couldn't find remote ref ») : rien à reprendre d'elle, à rapprocher quand elle sera poussée. Test : `OppositionPorteeParLeChantierTests::test_opposition_du_lead_du_chantier_seul_est_dite`. D-ACTR-12 inchangée : l'opposition est DITE, l'envoi d'un acte n'est pas refusé (voir « CHOIX » plus bas).

**M2 — FAIT (36ceb3dce8).** Cause lue : `retirer_du_portail` ne retirait que la version (avec ou sans montant) que l'acte porte AUJOURD'HUI ; l'autre version, si un retrait passé avait raté (il est « best-effort »), restait partagée pour toujours. Correction : le retrait enlève les deux versions, dans les deux langues ; et ranger une version retire d'abord l'autre (une seule en vigueur). Tests : `UneSeuleVersionAuPortailTests::test_version_remplacee_seule_la_derniere_reste` et `::test_acte_annule_aucune_version_ne_reste`. LIMITE dite : ces tests lisent le partage (`AclGed`) que la page « Mes documents » du portail sert, comme le test voisin déjà au dépôt (`test_portail_ne_montre_ni_acte_rouvert_ni_acte_annule`), pas la route HTTP du portail elle-même — je ne pouvais pas la lancer ici et n'ai pas voulu écrire à l'aveugle une connexion de client du portail. Un acte SIGNÉ reste au portail après annulation du chantier : c'est la règle en place (« un acte signé reste signé »), non changée.

**ACTR31, 32, 90 — noms relus par grep dans `test_contrats_signature.py`, AUCUN lancé** : ACTR31 → `test_whatsapp_sert_la_duree_du_lien` ; ACTR32 → `test_whatsapp_dit_l_opposition_sans_refuser`, `test_opposition_d_une_autre_societe_ne_compte_pas`, `test_opposition_du_lead_du_chantier_seul_est_dite` ; ACTR90 → `test_emettre_dit_le_depot_rate_a_part_du_resume`, `test_emettre_sans_rate_rend_une_liste_vide`, `test_enregistrer_un_brouillon_ne_redit_pas_le_resume`, `test_technicien_sans_les_prix_recoit_le_rate_du_geste`. Le fichier compte 11 tests ; les trois écrits aujourd'hui (M2, M4) sont les plus exposés à une erreur de banc, n'ayant jamais tourné.

Gardes rejouées après ces deux commits : flake8 (`E9,F,W6`) sans message, `lint-imports` 22 tenus, `check_api_shapes.py` OK, `check_duplicats_litteraux.py` code 0. Aucun écran touché.

## Réponse aux quatre points de l'orchestrateur (24/12/2026, branche à jour de `dev-l5-chantiers-lot4` 2c4f857ed5)

**Ligne prête pour le plan (point 1)** — à écrire en cochant ACTR46, ACTR47 et ACTR71 (et ACTR31, ACTR32, ACTR90 du plan documents, que ces tests servent) :

> Nouveau fichier car : `test_contrats_api.py` (1 977 lignes) et `test_contrats_dossier.py` (1 999 lignes), les deux fichiers du même sujet, sont au plafond des 2 000 lignes — `backend/django_core/apps/documents/tests/test_contrats_signature.py`

Mesuré par `wc -l` sur la branche : le fichier neuf fait 202 lignes, il ne tient dans aucun des deux. `test_contrats_rendu.py` (1 827 lignes) parle du rendu PDF, pas des routes : autre sujet. `check_test_placement.py` et `check_forme_code.py` répondent ici « clone superficiel : garde inopérante » : NON REJOUÉES de mon côté.

**CHOIX : client opposé au contact (point 2) — je n'ai PAS éteint le bouton ni posé de 409.** La règle demandée (bouton éteint, route en 409, jamais de lien) contredit une décision écrite du fondateur : D-ACTR-12 (`docs/audits/decisions.yml`, 05/12/2026, tâches ACTR32 et ACTR47), réponse `permis_affiche` — « Envoi permis (document contractuel), l'opposition est affichée à l'agent avant d'ouvrir WhatsApp » ; l'option « 409, comme pour l'envoi d'un devis » y est écrite et n'a pas été retenue. Une session ne défait pas une décision du fondateur : l'option la plus sûre est de la garder et de lui poser la question. Ce qui est en place : le seul envoi de l'onglet est le lien d'un acte (une seule vue sert un `wa_url` dans `apps/documents` : `ActeWhatsappView`) ; il n'est jamais automatique ; l'opposition est lue par le sélecteur de `crm` (`peut_contacter`, `porte_une_opposition`, bornés à la société) et dite en alerte dans l'aperçu avant que l'agent n'ouvre WhatsApp (tests `test_whatsapp_dit_l_opposition_sans_refuser`, `test_opposition_d_une_autre_societe_ne_compte_pas`, et le test d'écran d'ACTR47). Si Reda revient sur D-ACTR-12, le changement tient en une garde dans `ActeWhatsappView.post` et un bouton éteint dans `ContratsChantier.jsx`.

**Quitus jamais signable à distance (point 3) — DÉJÀ FAIT, rien ajouté.** Tests par la route déjà au dépôt, dans `test_contrats_api.py` : `test_etat_public_signable_trois_actes_jamais_le_quitus` (la page publique sert `signable: false` pour le quitus) et `test_signer_a_distance_409_document_refait_ou_quitus` (la route de signature répond 409). Non lancés ici (ni Docker ni base de test).

**Rien d'interne dans un acte ni sur sa page publique (point 4).** Prix d'achat : DÉJÀ couvert (`test_contrats_dossier.py::SansPrixAchatTests`, deux tests, et `test_contrats_rendu.py`). Notes d'accès du chantier (`contact_site_nom`, `contact_site_telephone`, `acces_instructions`, `horaires_acces`) : aucun fichier de `apps/documents` hors tests ne lit ces champs (grep vide) et aucun test ne le gardait ; ajouté `RienDInterneAuClientTests::test_aucune_note_d_acces_dans_un_acte_ni_sur_sa_page_publique` (les quatre types d'acte et leurs variantes ; détail servi à l'écran, contenu figé FR et AR, état de la page publique FR et AR). Aucun écart de code trouvé, donc aucune correction. Test NON LANCÉ ici ; le PDF lui-même n'y est pas lu (il est rendu depuis le contenu figé, qui l'est).

**Sous-agents : aucun.** Trois vérifications de lecture et un test de quarante lignes dans un seul fichier.

## Ce qui reste ouvert, tâche par tâche (relu le 24/12/2026, après la remise du lot 4 sur le lot 3)
Rien n'est à construire. Ce qui manque à chaque tâche pour être jugée faite :
| Tâche | Reste ouvert |
|---|---|
| ACTR45 | À juger à l'écran : la phrase rouge sous le champ date. Mutant non lancé. |
| ACTR46 | Test serveur `test_whatsapp_sert_la_duree_du_lien` NON LANCÉ (clé `duree_jours`, tâche serveur ACTR31). Preuve en direct absente. |
| ACTR47 | Test serveur `test_whatsapp_dit_l_opposition_sans_refuser` NON LANCÉ (clé `client_oppose`, tâche serveur ACTR32). À juger à l'écran : l'encadré d'avertissement du dialogue. |
| ACTR70 | Rien côté test. Preuve en direct (PDF signé « par Karim Alaoui, Gérant ») absente. |
| ACTR71 | Quatre tests serveur NON LANCÉS, dont celui du technicien sans prix (clé `avertissements_geste`, tâche serveur ACTR90). À juger à l'écran : le toast d'avertissement qui reste. Jumeau non traité, autre lot : `ReceptionChantier.jsx`. |
| ACTR72 | Rien côté test. Preuve en direct absente. |
| ACTR73 | Rien (mutant lancé). Preuve en direct (deux onglets) absente. |
| ACTR74 | Rien (mutant lancé). Preuve en direct absente. |
| ACTR75 | Rien. |
| ACTR76 | Rien côté test. Preuve en direct absente. |
| ACTR77 | Rien côté test. Preuve en direct absente. |
| APOD12 | Dépend d'APOD16 (lot `srv-directeur`) pour que l'annulation d'un chantier clôturé rende le 409 marqué ; l'écran, lui, est prouvé par ses tests. Preuve en direct absente. |

Communs aux douze : les sept tests de `apps/documents/tests/test_contrats_signature.py` n'ont jamais tourné ici (ni
Docker ni base de test) ; aucune preuve en direct (je ne vois pas la pile) ; `check_forme_code.py` inopérant ici.
ACTR31, ACTR32 et ACTR90 (plan Documents) sont construites par ce lot mais restent à relire avant d'être cochées.

Branche `lane/l5ch4-contrats-onglet`. Douze tâches : douze FAIT, aucune DÉJÀ FAIT, aucun ARRÊT.
Contrôles lancés sur la tête (`f27a01bcf`) : `npx vitest run src/pages/installations/contrats
src/pages/installations/InstallationDetail.cht22.test.jsx` → 4 fichiers, 134 tests verts ; `npx eslint` sur les
fichiers touchés → aucun message ; `flake8 --select=E9,F,W6 apps/documents` → aucun message ; `lint-imports` →
« 22 kept, 0 broken » ; `python scripts/check_api_shapes.py` → OK ; `python scripts/check_ownership.py` → OK.

## Avant les écrans : trois clés qui n'étaient pas servies
ACTR46, ACTR47 et ACTR71 lisent `duree_jours`, `client_oppose` et `avertissements_geste`. Aucune n'était au contrat ni
au serveur (leurs tâches serveur ACTR31, ACTR32 et ACTR90, du plan Documents, sont ouvertes). Je les ai posées :
- `0d526ba31` — contrat `acte_contractuel.json`, ajout seul : deux clés dans `exemple_whatsapp`, `avertissements_geste`
  dans les cinq exemples de détail, trois lignes de `regles`.
- `b0c0fa587` — serveur : `ActeWhatsappView` sert les deux clés (`liens.client_oppose`, lu par les sélecteurs du CRM,
  même règle que le SAV, rien n'est refusé) ; `_detail` pose `avertissements_geste`, `[]` à la lecture ;
  sérialiseurs ; `docs/api-contracts.md` régénéré par `check_api_shapes.py --write` (la garde l'exigeait).
  Tests serveur écrits dans `apps/documents/tests/test_contrats_signature.py` (6 cas) : **NON LANCÉS** (ni Docker ni
  base de test). À lancer par l'orchestrateur ; ACTR31, ACTR32 et ACTR90 sont à relire contre ce commit avant d'être
  cochées (leurs clauses « mutant » ne sont pas prouvées ici).

## Par tâche (chaque test : rouge sans la correction, vert avec, les deux lancés)
| Tâche | Commit | Test (fichier, cas) |
|---|---|---|
| ACTR45 | `ba9fa3a10` | `SignatureActe.test.jsx` « sur papier : date bornée par l'émission » (2 cas) |
| ACTR70 | `2774935c8` | `SignatureActe.test.jsx` « un client société pré-remplit son représentant… » (3 cas) |
| ACTR75 | `0ffaa58b2` | `SignatureActe.test.jsx` « les dialogues disent que le Directeur peut rouvrir » |
| ACTR76 | `d945eff4e` | `ActeEditeur.test.jsx` « l'aperçu est désactivé tant que… » |
| ACTR72 | `01d834b58` | `ContratsChantier.test.jsx` « 409 chantier_annule : bandeau, sans Réessayer » |
| ACTR73 | `8f17806f0` | `ContratsChantier.test.jsx` « refus 409 d'un geste : le dossier est relu… » + cas réseau ; mutant lancé (recharger sans réponse ⇒ échec) |
| ACTR74 | `dea8bf548` | `ContratsChantier.test.jsx` « changer de chantier remet l'onglet à zéro » ; mutant lancé (autre clé ⇒ échec) |
| ACTR77 | `58b902653` | `ContratsChantier.test.jsx` « l'aperçu de l'éditeur suit le statut rendu par l'enregistrement » |
| ACTR46 | `93d882e85` | `ContratsChantier.test.jsx` « le dialogue dit le numéro et la durée servis » (30, 7, 1) + clés absentes |
| ACTR47 | `e96f5b619` | `ContratsChantier.test.jsx` « client opposé : avertissement, envoi possible » + cas non opposé |
| ACTR71 | `6c72bcd4d` | `ContratsChantier.test.jsx` (3 cas), `ActeEditeur.test.jsx` (2 cas), `SignatureActe.test.jsx` (2 cas) |
| APOD12 | `f27a01bcf` | `ContratsChantier.test.jsx`, `ActeEditeur.test.jsx`, `InstallationDetail.cht22.test.jsx` (2 cas) |

## Choix à connaître
- Pas de sous-agents : chaque tâche fait 2 à 25 lignes et neuf sur douze touchent les mêmes quatre fichiers ; je les
  ai faites une par une, dans l'ordre des vagues, un commit par tâche.
- ACTR46 : une durée ou un numéro non servis sont TUS (aucun nombre écrit dans l'écran). ACTR72 : état d'écran
  `annule` distinct, même texte que le bandeau du dossier servi. ACTR71 : « Texte par défaut rétabli » passe aussi
  par `annoncerGeste` (c'est un enregistrement).
- APOD12 dans `InstallationDetail.jsx` : +1 ligne (import) et deux lignes modifiées, rien d'autre ; le fichier reste
  sous sa taille de `origin/main` (2 189 lignes contre 2 272).

## Lecteurs trouvés
`avertissements_geste` : `annoncerGeste` (outils.js) seul, appelé par `executer`, les deux dialogues et l'éditeur.
`duree_jours`, `phone`, `client_oppose` : `preparerWhatsApp` seul. `signataireParDefaut` : les deux dialogues
(`grep "nom_complet ??"` hors tests : 1, la fonction). Jumeau NON traité, autre lot :
`frontend/src/features/installations/reception/ReceptionChantier.jsx` appelle `emettreActe` et les gestes d'acte
sans lire `avertissements_geste` ni filtrer le refus franchissable.

## Non vérifié
- Tests serveur (ci-dessus) non lancés. `check_forme_code.py` inopérant ici (clone superficiel).
- Mutants d'ACTR45, 46, 47, 70, 71, 72, 75, 76, 77 et d'APOD12 non lancés (seul le rouge « sans la correction » l'est).
- À juger à l'écran : l'avertissement « ne plus contacter » dans le dialogue WhatsApp (encadré rouge, marge par
  classes utilitaires, `contrats.css` n'est pas à moi) ; le toast d'avertissement qui reste ; la phrase sous le champ
  date. Preuves en direct des clauses (pile locale, parcours PF14) : aucune, je ne vois pas la pile.

## Fichiers partagés touchés
`SignatureActe.test.jsx` (ajout seul), `InstallationDetail.jsx` et `InstallationDetail.cht22.test.jsx` (APOD12),
`docs/api-contracts.md` (régénéré). `ApercuWhatsAppDialog.jsx` : non modifié.

## Correction après la critique du serveur (24/12/2026)
Défaut relevé par le vérificateur, ACTR71 : `views_contrats.py::_detail` ne servait `avertissements_geste` qu'à qui
voit les prix de vente — un technicien qui émet ou signe la livraison ou la réception (D-CHL5-18) recevait `[]` et un
toast vert alors que le PDF n'était pas rangé. Vérifié avant de corriger : les seules phrases du geste viennent de
`services.deposer_pdfs` / `_deposer_langue` (PDF non produit, non rangé, non partagé), aucune ne porte de montant.
Corrigé : la clé est servie à tous ; l'ajout au RÉSUMÉ (`avertissements`) reste réservé à qui voit les prix
(D-ACAL-165, inchangé). Test ajouté : `test_contrats_signature.py::AvertissementsDuGesteTests::
test_technicien_sans_les_prix_recoit_le_rate_du_geste` (technicien responsable, réception émise, dépôt raté ⇒
l'avertissement est servi, aucun montant dans la réponse). **NON LANCÉ** ici, comme les six autres tests serveur.
Contrôles lancés : `flake8 --select=E9,F,W6 apps/documents` sans message, `lint-imports` « 22 kept, 0 broken »,
`check_api_shapes.py` OK. Aucun changement d'écran : `annoncerGeste` lit déjà cette clé.

## Garde des duplicats (24/12/2026)
`check_duplicats_litteraux.py` rouge sur le bloc [35e6c9bd33cc] (les espions de toast, copiés dans
`ContratsChantier.test.jsx` et `SignatureActe.test.jsx`). Extrait dans `contrats/aidesDeTest.js::espionnerToasts`,
importé par les deux ; rien ajouté à `scripts/duplicats_litteraux_allow.txt`. `SignatureActe.test.jsx` est partagé
avec le lot `acte-public` : seuls mes cas ACTR71 y sont touchés, déplacement sans changement de comportement.
Lancés : la garde → « OK : 130 bloc(s) dupliqué(s), tous dans la base de dette » ; `npx vitest run
src/pages/installations/contrats` → 3 fichiers, 124 tests verts ; eslint sans message ; `check_ownership.py` OK.
