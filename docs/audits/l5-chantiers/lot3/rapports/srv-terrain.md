# Rapport du lot srv-terrain (lot 3, écrans Chantiers) — 24/12/2026

Branche `lane/l5ch3-srv-terrain`, partie de `origin/dev-l5-chantiers-lot3`. Aucune PR, aucune fusion, aucun déploiement. **Aucun test en base n'a été lancé** (interdit ici) : chaque test ci-dessous est « non lancé ». Ce qui a réellement tourné est dit ligne par ligne.

1. **Contrat d'abord** — `99f54bc4` : `chantier_suivi_client.json`, `ma_tournee_journee.json` étendus ; `chantier_confirmation_date_pose.json` et `intervention_photos_client.json` neufs. `python3 scripts/check_api_shapes.py` → « OK : 369 endpoint(s)… 0 dette(s) ». Les 6 tests de forme (sans base) : « Ran 6 tests… OK ».
2. **ACHT1519** — `f09725f4` + `d4abb02d` : la page publique lit la date de pose unique et sa fin, jamais d'arrivée prévue dans le passé, chronologie des étapes croissante ou date omise, technicien nommé par prénom et nom seulement. Le second commit répare une forme que la garde d'API ne lisait plus (trouvé en relançant `check_api_shapes`).
3. **ACHT1516** — `00b8cd1f` : `contact_site {nom, telephone, peut_appeler, motif}` par arrêt, derrière `crm.selectors.peut_contacter` ; contact refusé = aucun numéro par aucune clé.
4. **ACHT1517** — `51c4c506` : `bilan_du_jour.panneaux_poses` (séries distinctes de panneaux saisies sur l'arrêt, `null` jamais 0) et `chantier_nettoye` (photo du créneau `chantier_nettoye`).
5. **ACHT1906** — `a685f314` : constat, le Technicien passait `noter` ET `lien-rapport`. `noter` reste ouvert ; `lien-rapport` et `couper-lien-rapport` rendent 403 en clair. `check_action_permission_override` → OK.
6. **ACHT1518** — `43e2fd06` : `jour_chantier` sur `GET interventions/<id>/`, même règle que Ma journée et le planning. Le fichier-mur `views/intervention.py` : 2 lignes changées, 0 ajoutée ; `check_forme_code --base origin/main` → « OK — forme du code conforme ».
7. **ACHT1520 (+ ACHT1501/1502 côté page publique)** — `b6f87cae` : `garanties` (durées saisies sur le chantier, sinon liste vide), `nouvelles` (passages d'étape datés, 8 au plus), `salutation_client`, `conseiller {prenom, telephone}`. La page APPELLE `entete_chantier.salutation_client` et `conseiller_du_chantier` (lot srv-fiche, pas encore dans cette branche) : tant que les deux branches ne sont pas réunies, la salutation est `null` et le conseiller est le créateur du devis sans téléphone.
8. **ACHT1902** — `b5d337bb` (table) + `242e86b0` : source `confirmation_pose.py` ; `GET|POST chantiers/<id>/confirmation-date-pose/`, `GET chantiers/confirmations-date-pose/`, publique `POST public/installations/intervention/<jeton>/date-de-pose/` (10 par minute, corps borné, idempotente, 404 neutre, 409 si la date a changé). « Autre date » crée une tâche pour le responsable, ne touche jamais le planning.
9. **ACHT1903** — `14e244bd` (table) + `f0cba233` : source `photos_client.py` ; `GET|POST interventions/<id>/photos-client/`, `GET chantiers/<id>/photos-client/`, `POST chantiers/<id>/photos-client/<photo>/relire/`, publique `GET public/installations/photo-client/<jeton>/`. Aucun envoi automatique.
10. **ACHT1515** — pas de code : aucune donnée ne porte une heure de départ PRÉVUE (cherché dans les modèles d'installations et les réglages société ; `depart_depot_le` est le départ réel déclaré). `demain.heure_depart_depot` reste `null`, dit au contrat, test existant gardé. Il faudrait une décision : qui saisit cette heure, et où.

**Migrations (les seules d'`apps/installations`), chaîne 0141 → 0145** — `0142_confirmation_date_pose.py` : `ReponseDatePose` (installation, date_pose, reponse, canal, date_proposee, par, tache, repondu_le). `0143_photo_client_choisie.py` : `PhotoClient` (installation, intervention, attachment, etat, choisie_par, relue_par, relue_le, token). `0144_indisponibilite_equipe.py` (ACHT1900, `a77ab705`) : `IndisponibiliteRessource.equipe` (FK `installations.Equipe`, nullable, accesseur `equipe.indisponibilites`) ; du = `date_debut`, au = `date_fin` inclus, `motif`, saisie par = `created_by` ; `clean()` exige une seule cible parmi trois. `0145_retrait_reserve.py` (ACHT1528, `824d6d94`) : `Reserve.retiree_le`, `Reserve.retiree_par`, `Reserve.motif_retrait` (200 caractères, nullable). Les noms 0142 et 0143 ont été alignés sur le plan (`3719abc1`).
Vérifié pour de vrai (Django installé hors Docker, sans base) : `manage.py makemigrations installations --check --dry-run` → « No changes detected in app 'installations' » ; `manage.py check` → 0 erreur ; `lint-imports` → « Contracts: 22 kept, 0 broken ». Gardes : `check_safe_migrations`, `check_migration_safety`, `check_on_delete`, `check_company_fk`, `check_platform`, `check_unique_scoping`, `check_except_larges`, `check_ownership`, `check_test_placement`, `flake8 --max-line-length=120` → OK.

**Rouge connu, hors de mes fichiers** — `check_openapi_schema.py` : l'instantané `docs/openapi-schema.yml` ne connaît pas les routes neuves ; à régénérer par `python scripts/check_openapi_schema.py --write` (le générateur tourne sans avertissement).

**Lecteurs à brancher par leurs lots** — `confirmation_pose.confirmation_date_pose(installation)` et `confirmations_date_pose(installations)` pour « Prêt à poser ? », la prochaine action et le planning ; `Reserve.retiree_le` à écarter de chaque lecture des réserves ouvertes ; `IndisponibiliteRessource.equipe` pour le planning et Aujourd'hui. `frontend/src/api/installationsApi.js` : non touché (les fonctions d'appel restent aux lots d'écran).

**Effets sur les autres lots** — FinDeJournee appelle `lien-rapport` : 403 pour le Technicien désormais. Les tests d'écran qui lisent les exemples de contrat changés peuvent rougir jusqu'à leur mise à jour. `synthese_chantiers.py` appelle `calculer_arrets` sans compte : il reçoit `contact_site` `null` et une requête de plus (photos pour le client).

**Limites dites** — si le bureau replanifie de A vers B puis revient à A, l'ancienne réponse pour A redevient valable. Aucune route pour décocher une confirmation. Garanties des panneaux et de l'onduleur : elles existent sur les fiches produit (`stock.Produit.garantie` texte, `garantie_mois`, `garantie_production_mois`), aucune route de la réception ne les sert ; je n'en ai inventé aucune.

**À juger à l'écran** — le texte des six « nouvelles » d'étape ; le message 403 du lien de rapport ; la note de la tâche « autre date » ; l'ordre des nouvelles à date égale.

Fichiers partagés touchés : `apps/installations/urls.py` (5 routes ajoutées avant le routeur), `models.py` (2 ré-exports). Gel et `test_regime.py` : non modifiés. Message direct à la session d'orchestration : refusé depuis cette session cloud, ce rapport le remplace.


























## EN TÊTE — CI rouge (tête 7cae9bc6b8) : `_telephone_imprime()` appelé à l'ancienne signature

- Faute de ma correction précédente (415cbb1470) : j'ai rendu `numero` obligatoire sans relire tous les appelants. `git grep _telephone_imprime` sur tout le serveur : DEUX appelants de production, tous deux dans `intervention_pdf.py` et déjà à la nouvelle signature (aucun 500 possible sur un PDF) ; UN test resté à l'ancienne, `tests_journee_terrain.py:170`, corrigé (il passe maintenant le numéro du jeu, l'attente « rien d'imprimé pour un client opposé » est inchangée).
- Fusion de `origin/dev-l5-chantiers-lot3` faite juste avant la poussée ; test en base, non lancé ici.

## EN TÊTE — Préparation de l'acceptation en direct : ACHT1515 et ACHT1514 (aucun code changé, lu à la tête fusionnée)

### (1) ACHT1515 — cas « AUCUNE donnée » ; la clé reste `null`, c'est la LIGNE DE L'ÉCRAN qui s'écarte de la tâche

- **Lequel des deux cas** : aucune donnée du modèle ne porte une heure PRÉVUE de départ du dépôt. `Intervention.depart_depot_le` est le départ DÉCLARÉ (réel, posé par le geste « départ dépôt ») ; `fenetre_debut` est l'heure d'ARRIVÉE promise au client ; aucun réglage société, aucune saisie du bureau. Une heure déduite (arrivée moins trajet) serait une heure estimée : la tâche l'exclut (« Hors périmètre : une heure par défaut ou estimée »).
- **Phrases de la tâche qui fondent le choix** : « fini quand l'heure enregistrée est servie, `null` sinon » ; « sans donnée enregistrée qui porte ce départ, la clé reste `null` et la lane le dit » ; « la seconde `null` et **l'écran omet la ligne** ».
- **CHOIX** : je ne retire PAS la clé. La tâche écrit `null`, le contrat partagé `ma_tournee_journee.json` la porte à `null`, et une clé absente changerait un contrat que l'écran lit. Le serveur est conforme à la tâche.
- **La ligne d'écran à envoyer à sa session** (je n'y ai pas touché) : `frontend/src/pages/interventions/MaJourneePage.jsx:610-615` — sur `heure_depart_depot` nul, l'écran affiche « Départ du dépôt : à renseigner » (commentaire sur place : « une heure que personne n'a enregistrée se dit, elle ne disparaît pas »). La tâche dit l'inverse : la ligne est OMISE. À l'acceptation, tout technicien lira donc « à renseigner » tant que cette ligne reste, puisque le serveur ne peut servir que `null`.

### (2) ACHT1514 — pour une vente standard, le jalon de pose ne porte AUCUNE tranche, et c'est la règle écrite, pas un trou du semis

- **D'où vient l'échéancier par défaut (code, pas semis)** : `apps/ventes/utils/echeancier.py::tranches_normalisees` — l'échéancier personnalisé du devis s'il existe, sinon celui de la société par marché (`company_settings.payment_terms_for`), sinon le repli historique. Vente standard (résidentiel) : **acompte, matériel, solde** (`TRANCHE_ORDER`). Aucune tranche de pose. Les marchés à jalons (industriel) ont : commande, livraison du matériel, **mise en service**, réception définitive.
- **Règle appliquée** (`installations/jalon_reception.py::CLES_TRANCHE_PAR_PHASE`, ACHT1533, Reda 24/12/2026) : à « Installé », la tranche rendue exigible est « mise en service » quand l'échéancier en a une ; sinon rien, le solde reste dû à la réception. La tâche le dit aussi : « un devis sans tranche pose n'en reçoit aucune ».
- **Donc à l'acceptation** : sur un chantier né d'un devis standard, « Matériel commandé » rend la tranche matériel exigible, « Installé » ne rend RIEN exigible (attendu), la réception rend le solde. Pour voir une tranche à « Installé », il faut un devis industriel ou un échéancier qui porte « mise en service ».
- **Tests existants, tous sur un chantier créé depuis un devis accepté SANS échéancier personnalisé** (`tests_adoc172_jalons_statut.py`) : `test_acht1514_materiel_commande_rend_la_tranche_materiel_exigible`, `test_acht1514_installe_sans_tranche_pose_ne_rend_rien_exigible`, `test_acht1514_recul_puis_retour_une_seule_tranche_due` (standard) et `test_acht1514_installe_rend_la_tranche_de_pose_exigible_vrai_echeancier` (industriel, vrai échéancier). Ils passent par le service de changement d'étape, celui que la route appelle, pas par la route HTTP elle-même : je n'ai PAS ajouté de test par la route à l'aveugle (sans base ici, un test neuf sur une route que je ne peux pas exécuter serait un rouge de plus). Tests en base : non lancés ici.
- Fichiers : `jalon_reception.py` et le test sont à moi ; `ventes/utils/echeancier.py` et `company_settings.py` ne sont pas de mon lot — lus, non touchés.

## EN TÊTE — Critique adverse (tête af9c55eb59) : réponses point par point

1. **Repli du téléphone du client sur le contact sur site** : déjà corrigé à `ad7d2fa328` (après af9c55eb59) ; DURCI ici : `_telephone_imprime(inst, numero)` n'a plus AUCUN repli, le numéro est toujours donné par l'appelant (rejoué : `None` → `''`). Même repli cherché dans `installations` et `documents` : aucun autre document du client ne lit `contact_site_*` (PV, bon de livraison, page de suivi : zéro lecture ; les autres lecteurs sont des écrans internes).
2. **`TypeError` du test SAV** : corrigé à `ad7d2fa328` (signature `self, _dl`). Noms revérifiés par `grep` : `AccessToken`, `patch`, `User`, `Ticket`, `TicketActivity`, `Role`, `self.intervention`, `self.user`.
3. **`PhotosClientTests` l. 1129** : test faux par construction (l'id « 12 » trouvé dans « 2026-12-24 »), corrigé — l'URL exacte est déjà affirmée par l'égalité juste au-dessus ; reste « aucun chemin par identifiant ». Les deux barres `/photo-client//` venaient du TEST (il retirait le jeton du texte avant de chercher), pas du produit.
4. **Rapport SAV** : **CHOIX** — le « Rapport d'intervention » (remis au client) passe en mode document (`pour_document`, jamais la mention interne) ; la fiche du ticket (interne) garde le mode lecture. Rejoué sans base pour un Technicien : rapport → « Onduleur à refixer. » + ligne du montant remplacée par la mention des actes ; fiche → « [montant réservé au bureau] ». Test adapté (mention interne présente sur la fiche seulement).
5. **Garde `peut_contacter` sur les émetteurs contractuels** : NON FAIT, voir la section suivante (décision D-ACVI-10 du fondateur).

## EN TÊTE — CHOIX (redit) : émetteurs contractuels vers un client opposé — RIEN changé, la décision D-ACVI-10 du fondateur l'interdit à une session

- Demande reçue une seconde fois (vérification « une seule source », tête af9c55eb59) : faire lire `peut_contacter` à `rappel_rdv_j1`, à `livraison_client_notify` et au bouton WhatsApp des actes, et à tout émetteur d'`installations` et de `documents` vers le client.
- **CHOIX : non fait, pour la même raison qu'au tour précédent.** Ces émetteurs ne sont pas un oubli de la garde : ils sont inscrits, ligne par ligne, dans la liste blanche de `scripts/check_garde_contact.py` sous « transactionnel (D-ACVI-10) … permis même à un opposé », et D-ACVI-10 (`docs/audits/decisions.yml`, réponse `contractuel_autorise`, 05/11/2026, « Reda, question interactive ») dit en toutes lettres que les messages de chantier vers un client sous contrat PARTENT. La demande est l'option `tout_bloquer` que Reda a écartée ce jour-là.
- « Option la plus sûre » ne tranche pas ici : elle dit à la fois « ne contacte aucun client opposé » et « ne change aucun comportement gelé ». Défaire une réponse écrite du fondateur n'est pas un choix de session, ni le mien ni celui de l'orchestrateur. La question est posée à Reda dans mes réponses ; elle n'a pas encore de réponse.
- Prêt dès son « oui, tout bloquer » : un commit (garde lue par `apps.crm.selectors`, trace au fil du chantier, 409 lisible sur le bouton, retrait des lignes de la liste blanche, un test par émetteur).
- Tests P47 rouges : poussés à `ad7d2fa328` (section suivante).

## EN TÊTE — CI rouge (tête 9b4d877c92) : deux de mes tests du tour 7

1. **`test_p47_02_pdf_public…` : « 0611223344 » trouvé — VRAI défaut du produit, corrigé.** Le numéro est celui du CONTACT SUR SITE (champ interne), imprimé dans le bloc « Client & site » à la place du téléphone du client. Cause EXÉCUTÉE ici : `_telephone_imprime(inst, numero)` retombe sur le contact sur site quand `numero` vaut `None`, et un client sans téléphone donne justement `None` (avant : `'0611223344'` ; après : `''`). Correction : `compte_rendu_pdf` passe `telephone du client or ''` — un client sans numéro n'emprunte plus jamais celui du contact sur site, par aucune des deux portes. Le test est inchangé : il avait raison. Relu contre le gabarit entier : après ce correctif, les seuls champs du chantier imprimés par la porte publique sont la référence, l'adresse et la ville du site, et le téléphone du CLIENT.
2. **`test_p47_01_pdf_du_ticket…` : `TypeError` — faute de mon test.** La classe porte `@patch('apps.ventes.utils.pdf._download')` : chaque test reçoit le mock ; signature corrigée (`self, _dl`). Le test n'avait donc jamais tourné. Relu ligne à ligne contre la classe (`setUp`, jeton, rôle `sav_voir`, ticket confié au technicien) ; le masque lui-même est EXÉCUTÉ sans base sur le texte exact (section du tour 7). Il reste à voir tourner en CI.

## EN TÊTE — Tour 7 : P47-01 (PDF lus par le technicien) et inventaire des documents du client

- **CHOIX 1** : je n'ai écrit AUCUN détecteur ; les trois PDF appellent le point de masque de l'écran, `core.texte_libre.sans_montant` (lecteur = le compte de la requête), tenu par la session « serveur règles ».
- **CHOIX 2** : la justification d'écart de matériel du compte rendu passe par `core.texte_libre.pour_document` (mode document, comme les réserves du même PDF) : jamais la mention interne sur un document qui peut partir chez le client.
- **CHOIX 3** : fichiers hors de mon lot touchés parce que la demande les nomme — `apps/sav/pdf.py`, deux gabarits `templates/pdf/sav_*.html` (une variable chacun), un test dans `apps/sav/tests_ntsrv28.py` et un dans `installations/tests_p45_montants_reserves.py`.

### P47-01, partie PDF — fait

| PDF | Route | Textes passés par le masque |
|---|---|---|
| « Rapport d'intervention » du SAV | `sav/tickets/<id>/rapport-pdf/` | description du ticket, compte rendu de chaque intervention, valeurs texte de la feuille de maintenance |
| Fiche du ticket | `sav/tickets/<id>/fiche-pdf/` | les mêmes, plus chaque ligne du journal |
| « Compte-rendu » de l'intervention | `installations/interventions/<id>/compte-rendu/` | contact sur site, horaires d'accès, consignes d'accès ; justification d'écart (mode document) |

- EXÉCUTÉ ici, sans base, avec un compte au rôle Technicien réel : « Onduleur à refixer, 900 DH facturés, reste 4 500 à encaisser. » → « Onduleur à refixer, [montant réservé au bureau] facturés, reste [montant réservé au bureau] à encaisser. » par `sav/pdf._lu` et par `_acces_au_site` ; hors requête, le texte ressort entier.
- Tests PAR LA ROUTE (en base, NON lancés ici) : `tests_ntsrv28…test_p47_01_pdf_du_ticket_sans_montant_pour_le_technicien` (les deux PDF du SAV, technicien puis responsable), `tests_p45_montants_reserves…test_p47_01_compte_rendu_pdf_de_l_intervention_lu_par_le_technicien` (technicien puis Directeur).
- INCERTAIN tant que la CI n'a pas tourné : le rôle de test du SAV ne porte que `sav_voir` ; si la portée des tickets lui refuse le ticket, le test rendra 404 et non une fuite.

### Inventaire — ce que chaque document ou page du client lit du chantier et de l'intervention

Champs INTERNES cherchés partout : consignes d'accès, horaires d'accès, contact sur site, notes, notes de réception internes, motif d'annulation, compte rendu libre de l'intervention.

| Document servi au client | Champs lus | Champ interne ? |
|---|---|---|
| Page de suivi (`suivi_client.py`) | statut, dates prévue et réalisée, heure d'arrivée, durée de pose, client, jeton du compte rendu | client : oui — aucun champ interne |
| Page publique du compte rendu (`selectors.py`, données) | statut, type, référence, ville, date réalisée, équipe, photos, numéros de série, matériel consommé + justification, réserves, signataire | client : oui — aucun champ d'accès ; VOIR les deux notes ci-dessous |
| PDF public du compte rendu | les mêmes, plus adresse du site, téléphone du client, dates de départ et de retour | client : oui — section « Accès au site » RETIRÉE (P47-02) |
| Actes : contrat, livraison, PV de réception, clôture (`contenu.py`, `faits_chantier.py`) | référence, client, adresse et ville du site, type, puissance, durée de pose, dates de réception et de mise en service, garanties, devis | client : oui — aucun champ interne ; réserves et lignes écrites déjà sans montant (tours 4-5) |
| Bon de livraison (`livraison_pdf.py`) | référence du chantier, client, adresse et ville du site, date prévue, transporteur, numéro de suivi, lignes | client : oui — aucun champ interne |
| Pack de remise (`services.assemble_handover_pieces`) | pièces : plans conformes, fiches techniques, garanties | client : oui — aucun texte libre du chantier |
| Consignes d'accès, horaires, contact sur site, notes, motif d'annulation, compte rendu libre | — | client : NON — lus par aucun des documents ci-dessus après ce tour |

**Deux points laissés ouverts, hors de mes fichiers (mur `selectors.py`) :**
- la page publique du compte rendu sert l'équipe par `_equipe_payload(interv)` SANS le mode prénoms (le PDF public, lui, l'a) : le nom complet d'un technicien peut encore s'y lire — à vérifier à l'écran ;
- la justification d'écart et les réserves s'affichent au client EN ENTIER (lecteur sans compte : rien n'est masqué, décision déjà prise pour les réserves). Un montant écrit dans une justification (« refacturé 900 DH ») est donc lu par le client. Si ce n'est pas voulu, c'est une règle à poser dans `core/texte_libre.py`, pas ici.

## EN TÊTE — Tour 7, rejeu des droits : P47-02 FERMÉ (compte rendu public sans champ interne)

- **CHOIX** : la section « Accès au site » (contact sur site et son téléphone, horaires d'accès, consignes d'accès) est RETIRÉE du compte rendu servi par le lien public du client — rien n'est remis au gabarit, ce n'est pas un masque. Par la route du bureau, elle reste (comportement XFSM8 inchangé). Raison : option la plus sûre demandée ; le client n'a pas à lire comment on entre chez lui ni un montant interne.
- Code : `installations/intervention_pdf.py::_acces_au_site(inst, public)` ; `compte_rendu_pdf(…, prenoms=True)` (porte publique) l'appelle avec `public=True`.
- Tests : sans base, `ContratLot3FormeTests.test_p47_02_compte_rendu_public_sans_section_acces_au_site` (le VRAI gabarit rendu pour les deux portes, texte « gardien 900 DH, reste 4 500 à encaisser ») — vert ici ; en base, par la route, `tests_zfsm2_lien_rapport…test_p47_02_pdf_public_sans_aucun_champ_interne_du_chantier` — NON lancé ici.

## EN TÊTE — CHOIX : les trois liens WhatsApp contractuels restent tels que le fondateur les a décidés (D-ACVI-10)

- **CHOIX** : ne RIEN changer à `tasks.py:97`, `livraison_client_notify.py:95`, `views_contrats.py:559`, ni à la liste blanche de `check_garde_contact.py`.
- **RAISON** : la consigne « option la plus sûre » dit à la fois « ne contacte aucun client opposé » et « ne change aucun comportement gelé ». Ici les deux s'opposent, et le comportement en place n'est pas un oubli : c'est la réponse de Reda du 05/11/2026 (`docs/audits/decisions.yml:3883`, D-ACVI-10, « contractuel autorisé » : l'opposition vaut pour la prospection, les messages liés au contrat partent, tracés). L'option qui ne défait aucune décision écrite du fondateur et ne change aucun comportement est de laisser en l'état. Une consigne relayée par une autre session ne remplace pas une décision écrite de Reda ; seul Reda la change.
- **Ce que cela laisse ouvert, pour le rapport final à Reda** : le chantier 81 de la pile (client opposé) reçoit toujours un brouillon prêt pour ces trois messages contractuels — c'est D-ACVI-10 appliquée. À l'inverse, `installations/whatsapp_client.py` (autre session, tour 5) refuse déjà les liens de chantier à un client opposé. Question à trancher par Reda, une seule fois, pour les deux : « un client sous contrat qui a demandé à ne plus être contacté reçoit-il encore les messages de SON chantier ? ». Si la réponse devient « non », le travail est prêt à faire en un commit (garde du CRM dans les trois fonctions, retrait des trois lignes de la liste blanche, un test par lien).
- Aucune question n'est plus posée à l'écran par cette session.

## EN TÊTE — Critique adverse du diff serveur : (1) trois liens WhatsApp NON CHANGÉS, décision du fondateur contraire ; (2) source unique des montants

### (1) `tasks.py:97`, `livraison_client_notify.py:95`, `views_contrats.py:559` — NON FAIT, et pourquoi

- Ces trois liens ne sont pas un oubli : ils sont inscrits dans la liste blanche de `scripts/check_garde_contact.py` sous le motif « transactionnel (D-ACVI-10) : message contractuel à un client (facture, chantier, SAV, portail, O&M, signature, OTP, acceptation), **permis même à un opposé** ».
- **D-ACVI-10 est une décision du FONDATEUR** (`docs/audits/decisions.yml:3883`, « Reda, question interactive », 05/11/2026) : entre « tout bloquer, contractuels compris » et « l'opposition vaut pour la prospection (loi 09-08, art. 9) : factures, relances, messages chantier / SAV / portail vers un client sous contrat partent, tracés », Reda a répondu **contractuel autorisé**. Les trois messages sont de cette famille : rappel de la veille d'une intervention, avis de livraison, envoi d'un acte du contrat à signer.
- Faire passer ces trois liens par la garde du CRM (client opposé → aucun lien) reviendrait à appliquer l'option que Reda a écartée. Une session ne défait pas une décision du fondateur sur la demande d'une autre session : je n'ai rien changé, ni au code ni à la liste blanche. La question est posée à Reda.
- À SAVOIR pour la cohérence : `installations/whatsapp_client.py` (commits a8c21ecf6b et 791cf29b7a, autre session, tour 5) refuse déjà tout lien WhatsApp d'un chantier à un client opposé (compte rendu, lien de suivi). C'est le comportement inverse de D-ACVI-10 pour des messages de chantier. Les deux ne peuvent pas rester vrais ensemble : la réponse de Reda tranche les deux.

### (2) Détecteur de montants — ce que je propose comme source unique

- **Module** : `apps/documents/contrats/montants_ecrits.py` (pur, ni modèle ni base). **Fonction source** : `portees(texte)`. À côté, dans le même module : `montants_en_dirhams(texte)` (refus d'émission).
- **Fonctions d'usage, qui ne détectent rien elles-mêmes** : `apps/documents/contrats/faits_chantier.py::porte_un_montant(texte)` et `::texte_sans_montant(texte, langue='fr', mention=None, expression=False)` ; passe-plat public pour les autres apps : `apps/documents/contrats/services.py::texte_sans_montant` (même signature).
- Poussé depuis 72d9f2241a (tête actuelle de la lane) : « DH 900 », « MAD 900 », « 5 KDH », « 900 D.H. », « 900-DH », « 900DHTTC », saut de ligne, mot d'argent + nombre nu, limites de mot, mode lecture (`expression=True`).
- État lu après fusion de la branche du lot : `installations/texte_libre.py` appelle toujours `texte_sans_montant(texte, mention=MENTION)` sans `expression=True` (mode ligne entière). Il n'existe qu'UN `montants_ecrits.py` dans le dépôt, le mien.

### Rappels — déjà poussés

RC6-1 (PV qui n'affirme que ce qui est prouvé), P45-04 (acte de livraison sans phrase contradictoire), tests 1508 et 1514 refaits : voir les sections plus bas.

## EN TÊTE — Tour 6, écran Réception : RC6-1 (le PV n'affirme que ce qui est daté ou coché) et RC6-4 (mode lecture)

### RC6-1 — fait. Chaque affirmation suit SA donnée (français et arabe)

Donnée posée par `faits_chantier.faits_de_reception` dans `contenu.options` du PV de réception (deux clés NEUVES au contrat `acte_contractuel.json`, exemple du PV) : `mise_en_service_datee`, `notices_remises`.

| Document | Phrase affirmative | Donnée qui la prouve | Sans la donnée |
|---|---|---|---|
| PV réception, chapeau | « Les travaux sont terminés et votre installation fonctionne. » | date de mise en service du PV portée | chapeau sans cette phrase (« En signant, vous constatez… que le travail prévu au contrat a été réalisé ») — **corrigé** |
| PV réception, article « Ce que vaut la réception » | « …conforme à ces documents **et fonctionne** » | date de mise en service portée | « …conforme à ces documents, et qu'il n'a constaté… » — **corrigé** |
| PV réception, même article | « Les notices et les fiches techniques sont remises au Client ce jour » | case « J'ai reçu les notices… » COCHÉE | phrase non imprimée ; reste « Le certificat de garantie récapitulatif est remis… avec l'acte de clôture » — **corrigé** |
| PV réception, carte « Mise en service » | la date | date portée | « Date à porter » (déjà ainsi) |
| PV réception, cases « Ce que nous avons vérifié ensemble » | cinq constats | chaque case, cochée ou non, s'imprime dans son état (déjà ainsi) | case vide |
| PV réception, « avec / sans réserves », délai de levée | état des réserves | réserves ouvertes du chantier + lignes écrites (tours 4-5) | « sans réserve » seulement sans aucune réserve |
| PV réception, article « Solde » | « reconnaît devoir {somme} » | reste à payer de la vente (source unique) | somme à zéro : dit zéro |
| PV réception, « Les garanties commencent ce jour » | la signature du PV elle-même | — (effet de l'acte, pas un fait du chantier) | inchangé |
| PV réception, « a achevé les travaux… conforme » | ce que le client RECONNAÎT en signant (objet de l'acte) | — | inchangé |
| Acte de livraison, « La pose est programmée dès l'encaissement » | pose NON commencée | — | non imprimée dès que la pose est commencée ou faite (P45-04) |
| Acte de livraison, « Pose le X » / « Pose commencée le X » / « Date de pose à convenir » | date de pose réelle, premier jour réel, état du chantier | — | « Pose commencée » sans date si pose lancée (P45-04) |
| Acte de livraison, cases de constat (conforme, colis fermés, entreposé) | chaque case | — | case vide (déjà ainsi) |
| Acte de livraison, « Rien n'est à payer à la livraison » / « sommes dues… » | paiements encaissés de la vente (variante de l'acte) | — | la variante suit les encaissements (refus d'émission sinon, code `tranche_reglee`) |
| Acte de livraison, « Le Client reconnaît avoir reçu le matériel listé ci-dessus » | objet de l'acte, la liste imprimée | — | inchangé |

- Test sans base : `test_pv_de_reception_n_affirme_que_ce_qui_est_date_ou_coche` — les quatre combinaisons (date portée ou non × case notices cochée ou non), une AUTRE case cochée ne prouvant rien, en français et en arabe, sur le PV RENDU.
- LIMITES : un article « Ce que vaut la réception » PERSONNALISÉ (modèle de la société ou acte) garde le texte tapé, la condition ne s'y applique pas ; un acte déjà émis garde son texte figé ; la case « notices » se reconnaît au mot « notices » de son texte (un constat réécrit sans ce mot ne prouve plus la remise : la phrase n'est alors pas imprimée, jamais l'inverse).

### RC6-4 — le mode LECTURE est poussé depuis le tour précédent ; il n'est PAS branché, et ce n'est pas dans mes fichiers

- `documents/contrats/services.texte_sans_montant(texte, langue='fr', mention=None, expression=False)` : `expression=True` ne remplace que l'expression du montant (« Onduleur à refixer, retenue de [montant réservé au bureau] »). Test sans base vert.
- Le lecteur du technicien, `installations/texte_libre.py:58` (session « serveur règles »), appelle encore `texte_sans_montant(texte, mention=MENTION)` : ligne entière. Il faut y ajouter `expression=True`.
- Je ne l'ai PAS fait à sa place, pour une raison précise : son test `tests_p45_montants_reserves.py:39-41` attend la ligne entière remplacée, et sa garde `refuser_reecriture` (refus d'enregistrer un texte qui contient la mention) est écrite pour ce mode ; changer l'appel sans revoir les deux casserait sa CI et peut-être sa garde. À faire par elle : l'argument, l'attente du test, et relire `refuser_reecriture` avec une mention au milieu d'une phrase.

## EN TÊTE — CI rouge (tête 3d3e6c5a89) : trois tests sur `equipe` de la page du client — trace et correction

- **Trace, lue ligne à ligne.** `test_technicien_nomme_au_client_jamais_un_compte` : `public_views` → `nom_public(interv.technicien)` ; `suivi_client._equipe_montree` → `_prenom(chef)` → `nom_public`. Depuis MON commit PC5-03 (« une seule règle du prénom affichable »), `nom_public` appelle `tire_de_l_identifiant` : compte SANS nom de famille dont le prénom est le début de l'identifiant → aucun nom. Le chef du jeu de données de la classe était exactement ce cas : prénom « Hamza », identifiant `hamza.connexion`, PAS de nom de famille. D'où `None` aux trois endroits (l.451, l.164, l.123). Ce n'est ni la fenêtre du lien, ni le masque de texte libre (il ne passe sur aucun prénom), ni le pli de la fiche.
- **Le code n'est PAS faux : c'est la règle demandée.** Le cas vu à l'écran (verdict `verdicts-5/PageClient.md`, PC5-03) est le compte `rev_solo`, prénom « Rev », sans nom : même forme que « Hamza » / `hamza.connexion`. Aucune règle ne peut refuser l'un et servir l'autre. Critique M3 du tour 5 (« Hkarim » / `hkarim.benali`) : même forme encore.
- **Ce qui est recalé, et la décision qui le porte : PC5-03 (décision de l'orchestrateur, tour 5 : « sans prénom réellement saisi, aucun nom ; votre équipe »).** Je n'ai changé AUCUNE attente : le JEU DE DONNÉES de `SuiviClientTests` donne maintenant un nom de famille au chef (« Hamza Alami », identifiant `hamza.connexion` gardé pour prouver qu'il ne sort jamais). Les trois tests attendent toujours « Hamza » et l'effectif. Ajouts : le nom de famille n'est jamais sur la page publique ; le cas « Hamza » sans nom de famille est épinglé → aucun nom.
- **À TRANCHER si la règle paraît trop dure** : tout technicien dont le compte n'a pas de nom de famille et dont l'identifiant commence par son prénom devient « votre équipe » pour le client. Remède côté bureau : saisir le nom de famille sur le compte. Autre règle possible (à décider, pas faite) : ne refuser que le prénom ÉGAL à l'identifiant entier — mais « Rev » / `rev_solo` repasserait.
- Tests en base : NON lancés ici.

## EN TÊTE — Cochage à l'aveugle (tour 5) : deux preuves refaites, comportement inchangé

Deux tests EN BASE ajoutés, NON lancés ici (ni Docker ni base de test) : la prochaine CI dit s'ils passent. Aucun code de production changé.

- **ACHT1508 — signature jamais sur la page publique.** `tests_suivi_client…test_acht1508_signature_presente_au_bureau_absente_de_toute_reponse_publique` : l'acte de réception EST signé (tracé enregistré) et le chantier porte aussi un tracé ; l'image est PRÉSENTE au bureau avec le droit (`GET chantiers/<id>/reception/`, `signature.image`) et ABSENTE de la porte publique comme de l'aperçu « ce que voit le client » (ni `data:image`, ni le tracé, ni le nom du signataire). L'ancienne ligne (chantier non signé, `tests_suivi_client.py:169`) reste, elle ne prouvait rien seule.
- **ACHT1514 — tranche « pose » avec un VRAI échéancier.** `tests_adoc172_jalons_statut…test_acht1514_installe_rend_la_tranche_de_pose_exigible_vrai_echeancier` : devis industriel (tranches réelles commande / livraison du matériel / mise en service / réception définitive), aucun état de vente simulé. « Installé » → jalon de pose atteint, clé `mise_en_service`, tranche due ; recul → plus due ; ré-avancer → due une seule fois, même jalon.
  - RISQUE DIT : ce test s'appuie sur l'échéancier par défaut du mode industriel lu par le VRAI `etat_vente` ; je n'ai pas pu l'exécuter. S'il échoue à sa première assertion (`mise_en_service` absent des échéances à venir), c'est le jeu de données du test (devis de la classe) qui ne produit pas cet échéancier, pas la règle.
- **Texte périmé « aucune migration » (il y a la 0148)** : il n'est dans AUCUN de mes fichiers ni de mes commits (recherche faite). Il est dans le rapport d'une autre session, `docs/audits/l5-chantiers/lot3/rapports/srv-regles.md:7` (« ACHT1514 — AUCUNE migration »). Non touché : ce n'est pas mon rapport.

## EN TÊTE — PRIORITÉ « aucun montant visible sans le droit » : la détection refaite, deux modes, signature finale

Verdict PARTIEL du vérificateur adverse traité sur LA RÈGLE DE DÉTECTION seule. Aucun sérialiseur ni lecteur touché.

- **SOURCE UNIQUE** : `apps/documents/contrats/montants_ecrits.py` (NEUF, module pur) — `portees(texte)` rend les portées de chaque montant écrit. Tout le reste la lit : `faits_chantier.porte_un_montant`, `faits_chantier.texte_sans_montant`, et le refus d'émission `contenu.montants_du_texte` (l'expression à part `_MONTANT_DH` est SUPPRIMÉE ; `montants_ecrits.montants_en_dirhams`, « 5 KDH » = 5 000).
- **SIGNATURE FINALE du service public** (inchangée par défaut) : `apps.documents.contrats.services.texte_sans_montant(texte, langue='fr', mention=None, expression=False)`.
  - `expression=False` (défaut) = mode ACTE : la LIGNE entière qui porte un montant est remplacée par la mention. Inchangé.
  - `expression=True` = mode LECTURE : seule l'EXPRESSION du montant est remplacée par `mention` ; le reste de la phrase reste.
  - **À FAIRE PAR « serveur règles » (un mot, dans son fichier `installations/texte_libre.py:45`)** : appeler `texte_sans_montant(texte, mention=MENTION, expression=True)`. Tant que ce n'est pas fait, le lecteur interne reste en mode ligne entière (aucune fuite, mais la réserve d'une ligne disparaît encore en entier). Je n'ai pas touché ce fichier.
- **Reconnu maintenant** : devise avant ou après le nombre, collée, avec tiret, points, saut de ligne, préfixe K, suffixe HT/TTC — « DH 900 », « MAD 900 », « 5 KDH », « 5kdh », « 900 D.H. », « 900-DH », « 900DHTTC », « 900 » puis « DH » à la ligne ; dh, dhs, d.h., mad, dirham(s), kdh, €, euro(s), eur, درهم ; somme en lettres (« cinq mille dirhams »).
- **Nombre nu** : jamais masqué (« 96 panneaux », « 3 jours », « 10 mm² », date, téléphone, « 15 % du solde ») SAUF après un mot d'argent dans la même proposition (retenue, facture, prix, montant, acompte, solde de, avoir, remise, coût, payer/payé, tranche, devis de) : « retenue de 900 » et « facture F-2026-0042 de 4 500 » masqués, le numéro de facture reste.
- **Plus masqués à tort** : « norme européenne », « Eurotherm », « Eurocable 6 mm² », « 5 centimetres » (limites de mot sur toutes les devises).
- Tests sans base (`VersionSansMontantRenduTests`) : `test_une_seule_regle_de_detection_d_un_montant_ecrit` (24 fuites et 16 textes lisibles, chacun joué par les deux modes) et `test_mode_lecture_garde_la_phrase_mode_acte_retire_la_ligne`. Avant le correctif (ancien motif exécuté sur ces cas, cette session) : « DH 900 », « MAD 900 », « 5 KDH », « 5kdh », « 900 D.H. », « 900-DH », « 900DHTTC », « retenue de 900 », « facture F-2026-0042 de 4 500 » n'étaient pas reconnus ; « norme européenne », « Eurotherm », « Eurocable 6 mm² », « 5 centimetres » étaient masqués à tort.
- LIMITES CONNUES : après un mot d'argent, un nombre nu suivi d'un mot hors de ma liste d'unités est masqué (« payer 2 acomptes » → le 2) : sur-masquage, jamais une fuite ; un montant en lettres SANS mot de devise (« retenue de neuf cents ») n'est pas reconnu ; les chiffres arabes orientaux (٩٠٠) non plus.

## EN TÊTE — Conflit de fusion résolu (`faits_chantier.py`) : la source unique de la détection des montants

Fusion de `origin/dev-l5-chantiers-lot3` (tête cfa850ec65), sans rebase ni force. Les deux intentions sont gardées.

- **SOURCE UNIQUE** : `apps/documents/contrats/faits_chantier.py` — le motif `MONTANT_ECRIT`, `porte_un_montant(texte)` (la détection, booléen) et `texte_sans_montant(texte, langue='fr', mention=None)` (chaque LIGNE qui porte un montant est remplacée EN ENTIER par la mention ; jamais le seul mot « DH »). `mention` (apport du « serveur règles ») : la phrase d'un autre lecteur que l'acte, même détection.
- **QUI L'APPELLE** :
  - les actes : `contenu.sans_montant` → `faits_chantier.champs_libres_sans_montant` (réserves, conditions particulières, suite de la livraison, constats, délai de levée) et `contenu.py` (paragraphes d'articles : `porte_un_montant`) ;
  - le chantier (« serveur règles ») : `installations/texte_libre.py` → `documents/contrats/services.texte_sans_montant` (un passe-plat de trois lignes vers la fonction ci-dessus, avec sa propre mention) pour le fil et le texte des réserves des profils sans le droit.
- Vérifié : aucun autre motif de devise dans `apps/installations` (recherche du motif) ; une seule règle.
- Rejoué après fusion : 108 tests sans base OK ; flake8 ; `lint-imports` 22 kept, 0 broken ; `check_tests_source_regex`, `check_api_shapes`, `check_openapi_shapes`, `check_frontend_errors`, `check_ownership`, `check_forme_code` OK. La liste des classes sans base rejouées est celle d'avant la fusion (27 classes) : une classe sans base AJOUTÉE par une autre session n'y est pas.
- **GARDE ROUGE, HORS DE MON LOT, toujours là après fusion** : `check_garde_contact` échoue sur `apps/installations/whatsapp_client.py:50` (`_lien_ou_motif()`, lien wa.me sans garde de contact). Rouge aussi sur la branche du lot SEULE (vérifié à a8c21ecf6b, commit « un seul numéro contactable par chantier » d'une autre session). Non touché.

## EN TÊTE — Rejeu des droits du tour 5 : P45-04 (phrases de l'acte contre l'état du chantier) et règle unique des montants

Un seul commit pour les deux points (ils touchent les mêmes fichiers). Tests en base NON lancés ici.

- **P45-04 — « Pose commencée le 23 décembre 2026 » puis « La pose est programmée dès l'encaissement ».** L'article « Paiement de cette étape » de l'acte de livraison ne porte plus la phrase « La pose est programmée dès l'encaissement de cette somme. » (ni sa version arabe) quand la pose est commencée ou faite. Le reste de l'article (la somme due) ne change pas.
  - État lu : `selectors_recette.pose_lancee_pour_acte` (ajout dans un fichier de srv-fiche, comme les deux précédents) = un premier jour de pose réel, OU un chantier « en cours », installé, réceptionné, clôturé. Lu par `Lecture.pose_lancee()` (et son double pur), posé dans `contenu.options.pose_lancee` de l'acte de LIVRAISON seulement.
  - CONTRAT : `options.pose_lancee` (booléen, NEUF) dans les deux exemples de PV de livraison de `acte_contractuel.json`. L'écran n'a rien à en faire ; un acte déjà émis (contenu figé) garde son texte.
  - Deuxième phrase relue, même défaut : sans date de pose connue, l'acte disait « Date de pose à convenir » même sur un chantier en cours ou installé. Il dit maintenant « Pose commencée » (arabe « بدأ التركيب ») ; phrase reconnue comme phrase du système (`POSE_DATEE`), donc relue à chaque construction.
  - Phrases conditionnelles relues sans changement : PV de réception (case « avec réserves », délai de levée : suivent les réserves ouvertes, tour 4/5) ; contrat (ne dépend pas de l'état de la pose).
  - RESTE, non changé : variante « tranche réglée » de l'acte de livraison, « Le reste du prix sera exigible à la réception des travaux » — fausse seulement si l'acte de livraison est émis APRÈS la réception (cas anormal) ; « Pose commencée » est aussi la phrase d'un chantier installé sans date de pose (pas de « Pose faite »). À trancher si l'écran le montre.
  - Test sans base : `test_acte_de_livraison_aucune_phrase_ne_contredit_l_etat_du_chantier` — huit cas (signé, matériel commandé, planifié, planifié avec premier jour réel, en cours, installé, réceptionné, clôturé), avec et sans date, français et arabe, sur l'acte RENDU.
- **Règle unique de détection d'un montant écrit (coordination « serveur règles »).** `apps.documents.contrats.faits_chantier.porte_un_montant(texte)` (booléen) et `texte_sans_montant(texte, langue='fr')` (la ligne entière remplacée par la mention neutre). Module PUR (aucun modèle, aucune base) : `apps.installations` peut l'importer, de préférence dans la fonction. La version sans montant des actes n'appelle plus le motif directement. À NE PAS recopier : le motif `MONTANT_ECRIT`.
  - Sur « S3 » : depuis le tour 5, la version sans montant remplace la LIGNE ENTIÈRE (le chiffre ne reste pas). Limite inchangée et connue : un chiffre SANS devise (« geste de 500 ») n'est pas reconnu.
  - Test sans base : `test_une_seule_regle_de_detection_d_un_montant_ecrit`.

## EN TÊTE — Tour 5 vu à l'écran : PC5-01, PC5-02, PC5-03 (page publique du client)

Un commit par point. Tests en base : écrits ou mis à jour, NON lancés ici. Tests sans base rejoués : voir la fin.

- **PC5-01 — durée de vie du lien de suivi.** `Intervention.lien_client_expire` lit `lien_suivi.lien_de_suivi_expire` (module NEUF, feuille : le modèle ne peut pas importer `date_de_pose`, contrat d'imports M1). Règle : tant que le chantier n'est ni réceptionné ni clôturé, le lien d'une intervention datée ne s'éteint pas ; ensuite, un jour (durée inchangée, `GRACE_LIEN_CLIENT`) après le DERNIER de : date de l'intervention, dernier jour de pose planifié, date de réception. Inchangés : coupure à la main (jeton retiré), intervention ou chantier annulé, intervention sans date (éteinte à sa clôture). Même propriété lue par la photo publique (`photos_client._lien_du_client_servi`).
  - Test sans base (`ContratLot3FormeTests.test_lien_de_suivi_valide_pendant_toute_la_pose_puis_grace_apres_reception`) : pose de 4 jours, lien du jour 1 lu le jour 3 → valide ; réceptionné + grâce écoulée → éteint.
  - Trois tests en base attendaient l'ancienne règle (« lendemain de la date prévue ») : `tests_xfsm7_lien_client.test_expired_link_returns_404`, `tests_suivi_client` (jeton expiré, photo publique). Mis à jour : 200 tant que le chantier n'est pas réceptionné, 404 neutre après.
  - CONSÉQUENCE À CONNAÎTRE : un chantier jamais réceptionné garde ses liens de suivi sans limite de date (c'est la règle demandée) ; seule la coupure à la main les éteint. Le lien d'une intervention qui n'est pas une pose (contrôle, mise en service) suit la même règle.
  - Une requête de plus par lecture d'un lien, seulement une fois le chantier réceptionné.
- **PC5-02 — même prochain jour de présence pour tous les liens.** Cause : l'écran (`SuiviClient.jsx`, `retourDeLEquipe`) écrit « Votre équipe revient … » avec la date de l'intervention DU LIEN ouvert. Serveur : `pose.prochain_jour` (NEUF, contrat `chantier_suivi_client.json` mis à jour) = le prochain jour de pose PLANIFIÉ du chantier après aujourd'hui (calcul de la carte, `pose_commencee`), `null` hors pose en cours. Aucun jour deviné : pas de calcul de jours ouvrés, le serveur ne sert que des jours réellement planifiés. Test en base : deux liens du même chantier, même `prochain_jour`.
  - **RESTE À L'ÉCRAN (hors de mon lot)** : `SuiviClient.jsx` doit lire `pose.prochain_jour` à la place de `intervention.date_prevue` dans `retourDeLEquipe` ; tant que ce n'est pas fait, les deux liens disent encore deux jours différents. La fenêtre horaire de ce jour n'est pas servie (elle reste celle de l'intervention du lien).
- **PC5-03 — une seule règle du prénom affichable.** `suivi_client.tire_de_l_identifiant(prenom, compte)` : sur un compte SANS nom de famille, un prénom qui n'est que le début de l'identifiant ou du courriel n'est pas servi. Appelée par `nom_public` (chef d'équipe, technicien du lien, compte rendu par le lien public) et par le conseiller. `nom_public` refuse aussi tout prénom en minuscules. Test sans base : « Rev » (`rev.chef`, `reviseur`) → aucun nom ; « Hamza » avec nom de famille, ou sans nom mais identifiant `tech-03` → « Hamza ».
  - Les ACTES ne nomment personne par un compte (vérifié : aucun appel de prénom de compte dans `documents/contrats`).
  - Limite : un vrai prénom saisi sans nom de famille sur un compte dont l'identifiant commence par ce prénom (« Hamza », `hamza`) n'est plus affiché ; il suffit de saisir le nom de famille.

## EN TÊTE — CI rouge du paquet 1 : date d'une nouvelle (photo) contre date de pose

- `tests_suivi_client…test_le_bureau_relit_et_seule_l_acceptee_parait_chez_le_client` attendait la NOUVELLE datée du jour de pose, qui est dans trois jours dans ce jeu. Tranché par le sens (PC3-09) : une nouvelle ne se date jamais du futur ; la photo acceptée aujourd'hui se date d'aujourd'hui. L'attente du test est mise à jour, la raison écrite dans le test. Le code de `photos_client.py` n'est PAS changé.
- La date de POSE dite au client n'est pas touchée (PC4-01) : `nouvelles_du_chantier` ne date que les lignes de photo ; `pose.date_debut` vient de `date_de_pose` (l'intervention de pose). Le même test lit maintenant LA MÊME PAGE publique et distingue les deux : `pose.date_debut` = jour de pose (futur), date de la nouvelle = aujourd'hui.
- Test en base : NON lancé ici. flake8 OK.

## EN TÊTE — CI rouge (39 tests des contrats) et garde ATST53 : fermés

- **Cause 1 et 2 (38 tests de `test_contrats_dossier`, sans base)** : le contenu d'un acte lisait la date de pose et les réserves par un appel DIRECT au sélecteur des chantiers. Les deux lectures sont maintenant des méthodes de `Lecture` (`date_de_pose()`, `reserves_ouvertes()`), mémoïsées ; `LecturePure` les sert sans base ; plus aucun appel direct dans `contenu.py` ni `faits_chantier.py`.
- **Cause 3 (test du PV en base)** : `acte(T.LIVRAISON)` sans variante → corrigé. Le test PROUVE maintenant dans le HTML du PV que les deux réserves ouvertes s'impriment, que la levée n'y est pas, et qu'une réserve écrite à la main finissant par « (à faire avant le 15/01/2027) » reste imprimée après enregistrement (zone du bloquant B1). NON lancé ici (base).
- **Garde `check_tests_source_regex` (ATST53)** : le test de l'avoir ne lit plus le source. Il EXÉCUTE `construire_contenu`, `avertissements` et le rendu sur la même vente et compare les trois sommes. Rien ajouté à l'allowlist.
- **CORRECTION de ce que j'ai écrit aux tours 4 et 5 sur l'avoir.** Un test existant (`AvoirsPursTests`, antérieur au lot) fixait déjà la règle : le dû d'une étape = cible − PAYÉ, borné au reste ; donc un avoir efface les DERNIÈRES tranches. Mon correctif du tour 4 l'avait inversée (avoir imputé aux premières tranches) et ce test était rouge. Règle d'origine rétablie, et la frise la suit. Sur l'exemple (prix 81 000, payé 24 300, avoir 8 100, reste 48 600) : **livraison = 48 600 à régler (tranche matériel), solde effacé par l'avoir ; réception = 48 600** — et non 40 500 comme annoncé. Frise, encadré et avertissement : même somme, exécutée. Chantier 75 (payé 56 700, reste 24 300) inchangé : 16 200 + 8 100. À savoir : une tranche effacée par un avoir s'affiche « Réglé » sans date.
- **Rejoué sans base, comme demandé** : les 27 classes sans base de `apps/documents/tests/test_contrats_*.py` + `ContratLot3FormeTests` → **105 tests, OK** (dont `test_contrats_dossier` : 0 échec, 0 erreur ; `python manage.py test <classes>` avec les réglages de dev, les classes à base du même fichier exclues faute de base). Gardes : flake8, `lint-imports` 22/0, `check_tests_source_regex`, `check_api_shapes`, `check_frontend_errors`, `check_garde_contact`, `check_openapi_shapes`, `check_ownership`, `check_forme_code` → OK.
- Forme : `test_contrats_dossier.py` est à 1 999 lignes (seuil 2 000) : le double des deux lectures tient en deux lignes dans `LecturePure.__init__`.

## EN TÊTE — critique adverse du tour 5 (un commit par point, un test sans base qui échoue sans le correctif pour chacun)

| Point | Commit | Ce qui change |
|---|---|---|
| **B1** réserve écrite à la main retirée du PV (régression de mon correctif du tour 4) | 424a773607 | La règle de forme est SUPPRIMÉE. Seule la ligne mot pour mot d'une réserve OUVERTE n'est pas répétée, une au plus par réserve (elle s'imprime de toute façon). À l'enregistrement, seul l'écrit est gardé. Testé : date entre parenthèses, date seule, parenthèses, deux réserves au même texte (les deux s'impriment), HTML du PV. |
| **S2** numéro d'un client opposé sur le compte rendu imprimé | 7b5065cbc4 | Le gabarit lit `client_telephone`, passé par `telephone_servi_au_terrain`. `check_garde_contact` OK. |
| **S3** version sans montant | fb99302163 | Une ligne libre qui porte un montant est remplacée EN ENTIER par « Mention portant un montant : non reproduite dans cette version. » : réserves, conditions, suite de livraison, constats, délai de levée. |
| **S1** jetons des liens publics dans les journaux | 5458c59654 | Déclarés à `core.chemins_sensibles` par `installations` (page du client, compte rendu, photo) et `documents` (acte à signer) dans leur `ready()` ; `core` non modifié. |
| **M1** avertissement qui ignore l'avoir | 3be7141b9f | Une formule (`du_a_l_etape`) pour l'encadré et l'avertissement. CHIFFRE CORRIGÉ depuis (voir la section du dessus) : 48 600 des deux côtés sur l'exemple, pas 40 500. |
| **M2** phrase tapée « Pose le … » réécrite | e6081f93a2 | Seule la phrase du système, ENTIÈRE, est relue. |
| **M3** « Hkarim » | f1200bc517 | Prénom égal à l'identifiant (ou à son début) sur un compte SANS nom de famille : aucun prénom servi. |
| **M4** deux échéances sur le PV | f856934b81 | Dès qu'une réserve porte son échéance, le titre n'en dit aucune autre ; une réserve sans échéance dit « délai de levée à convenir » sur sa ligne. |
| (forme) | f8e858167d | `contenu.py` passait les 2 000 lignes : mes ajouts sont dans `contrats/faits_chantier.py`, sans changement de comportement. |

**Limites dites, à décider par l'orchestrateur :**
- B1 : pas d'identifiant de réserve dans le contenu d'un acte (du texte seulement). Un contenu déjà enregistré AVANT ce correctif avec la ligne d'une réserve levée depuis garde cette ligne comme texte écrit : rien n'est retiré, c'est le sens voulu.
- S3 : un montant sans monnaie (« Retenue de 500 ») n'est pas reconnaissable et reste. Et le coût de la règle : « Onduleur rayé, retenue de 900 DH. » perd AUSSI son constat dans la version sans montant (celle du technicien) ; la version complète le garde.
- M3 : « Hkarim » sur un compte qui porte un nom de famille passe encore. M4 : un délai saisi sur l'acte n'est pas imprimé quand une réserve porte sa propre échéance (la plus précise gagne).

**S1 — à router, fichiers non touchés :**
- `core/observability.py` : RIEN à changer. Il passe déjà `request.path` et `request_id` par `chemins_sensibles.masquer` ; les nouveaux motifs s'appliquent seuls (journal JSON, journal d'accès, requêtes lentes, Sentry).
- `backend/nginx/nginx.conf` : nginx écrit `$request` et `$http_referer` sans passer par Django. Ajouter aux deux chaînes de `map` existantes (`$requete_masquee`, `$referent_masque`) un étage pour `(/|%2F)(intervention-rapport|intervention|photo-client|acte)(/|%2F)` suivi de `[A-Za-z0-9_.:-]{16,}` → `<jeton>`, et étendre `scripts/tests/test_nginx_cache_control.py::JournalJetonMasqueTests` qui compare nginx à Django. Même limite que l'existant : une occurrence par ligne.
- Hors de mon lot, même défaut probable : `/rdv/`, `/payer/`, `/suivi/` (ticket SAV), `/pre-visite/`, `/ged/…`, `/e/` — non traités.

**Sorties rejouées avant de pousser :** flake8 OK ; `lint-imports` 22 gardés, 0 cassé ; `check_api_shapes` OK ; `check_frontend_errors` OK ; `check_garde_contact` OK ; `check_openapi_shapes` OK ; `check_ownership` OK ; `check_forme_code` OK ; garde nginx (13 tests) OK ; 59 tests sans base → OK. Tests en base non lancés (dont `test_pv_de_reception_imprime_les_reserves_ouvertes_du_chantier`, réécrit pour passer par l'enregistrement).

## EN TÊTE — rejeu des droits et verdict Réception (piles antérieures à mes derniers commits)

- **P43-04 (chantier 73, pose commencée le 23/12, acte « Pose le 24 décembre ») — PAS fermé avant, corrigé MAINTENANT (f3afe260ec).** L'acte lisait la date de pose fixée (le prochain jour), pas le début réel. `date_de_pose_pour_acte` rend `(date, commencee)` : le début réel de `carte_chantier.pose_commencee` (la valeur de la fiche et de la page du client) quand la pose a commencé. L'acte dit « Pose commencée le 23 décembre 2026 » (arabe : « بدأ التركيب يوم … », à faire relire). Cas ajouté au test de la date de pose de l'acte, sans base → OK.
- **RC4-1 (frise du PV du 75 : 56 700 contre 24 300) — DÉJÀ fermé par f706329c23 (alias f706329c23 côté intégration), confirmé MAINTENANT par un test aux montants du semis (f3afe260ec).** Prix 81 000, encaissé 56 700, reste 24 300 → frise 0 + 16 200 + 8 100 = 24 300, encadré 24 300. **Cause corrigée dans ce rapport** : ce n'était pas un avoir mais une tranche payée EN PARTIE — l'ancienne frise affichait le montant ENTIER de toute tranche non soldée (48 600 + 8 100). Le test passe aussi si l'acte ne rattachait que 24 300 de payé.
- **RC4-2 (échéance et responsable par réserve) — échéance déjà imprimée au tour 4, responsable ajouté MAINTENANT (f3afe260ec).** Ligne : « Goulotte à refixer (signalée le 23/12/2026 ; à lever avant le 05/01/2027 ; responsable : Karim) » ; rien d'ajouté quand ce n'est pas saisi. À savoir : le responsable est un texte libre saisi au bureau, il s'imprime tel quel sur un acte remis au client.
- flake8 OK, `lint-imports` 22 gardés 0 cassé, 54 tests sans base → OK. Tests en base non lancés.

## EN TÊTE — critique adverse du tour 4 (tout dans le commit 69b1b80266)

- **(1) Numéro d'un client opposé dans la fiche du chantier — fermé.** `InstallationSerializer.to_representation` (un seul endroit : la ligne 576 est la classe, la 777 sa méthode) passe `contact_site_telephone` par `telephone_servi_au_terrain`. `serializers.py` est d'un autre lot : je n'y ai ajouté que cet appel. Rejoué sans base : la règle rend `None`, la fiche rend `None`. Le bureau garde le numéro.
- **(2) Avoir : frise et encadré — fermé, UNE source.** L'acte ne calcule pas de reste : il lit `solde_devis['restant']`, la même formule que le « reste à payer » de la fiche et de la page du client (`etat_vente` : dû des factures émises + reste à facturer). **Ce que cette source fait d'un avoir : il réduit le reste.** Exemple demandé (prix 81 000, payé 24 300, avoir 8 100) : reste = **48 600**. Acte de livraison : tranche matériel « à régler · reste 40 500 », solde 8 100 à venir, encadré 40 500. PV de réception : 40 500 + 8 100 à régler, encadré 48 600. Règle posée : l'encadré = la somme des tranches « à régler » de la frise (plusieurs tranches peuvent l'être). Test sans base → OK.
- **Réserve corrigée ou traduite** : une ligne recopiée du chantier se reconnaît à sa FORME (date de signalement entre parenthèses en fin de ligne), plus à son texte ; corrigée, traduite ou levée, elle ne s'imprime ni en double ni après sa levée. Limite dite : pas de rattachement par identifiant (le contenu d'un acte ne garde que du texte) ; une réserve écrite à la main qui finirait par « (… JJ/MM/AAAA) » serait prise pour une ligne du chantier.
- **Délai de levée** : `Reserve.date_echeance` est lue et imprimée sur la ligne de la réserve (« à lever avant le … ») ; délai saisi sur l'acte = imprimé au titre ; ni l'un ni l'autre = une seule formule, « délai de levée à convenir ». Mot arabe doublé retiré. NON changé : la phrase « s'engage à lever dans le délai indiqué » (texte d'engagement, à faire relire avec les autres).
- **Date de pose figée par une personnalisation** : tant que l'acte est vivant, une phrase de pose datée (« Pose le X », « Date de pose à convenir », et l'arabe) est relue à chaque construction ; une phrase écrite autrement à la main n'est pas touchée.
- **`hkarim`** : un prénom tout en minuscules n'est plus servi (« votre conseiller ») ; pour les équipes, seulement s'il est aussi le début de l'identifiant.
- Sorties : flake8 OK, `lint-imports` 22 gardés 0 cassé, `check_forme_code` OK, `check_api_shapes` OK, `check_openapi_shapes` OK, `check_ownership` OK ; 51 tests sans base → OK. Tests en base non lancés (dont l'ajout à `tests_journee_terrain`).

## EN TÊTE — contre-vérification à l'écran (pile 5f8ff3793f, avant mes derniers commits)

| Point | État | Commit |
|---|---|---|
| (1) frise des paiements, chantier 75 (réception et livraison) | corrigé MAINTENANT | f706329c23 |
| (2) livraison du chantier 71 sans pose fixée : « Pose le 24 décembre » | DÉJÀ corrigé, absent de la pile relue | b44e63943a |
| (3) chantier 80 : 28/12 à l'écran, 29/12 sur l'acte de livraison | DÉJÀ corrigé par le même commit | b44e63943a |
| (4) délai de levée des réserves promis, pas imprimé | corrigé MAINTENANT | f706329c23 |
| `test_formes_egales_aux_echantillons` | déjà envoyé, complété maintenant (`reste_ttc`) | b2556af489, f706329c23 |

- (1) Cause établie par lecture, PAS rejouée sur le chantier 75 (pas de base ici) : `contenu.py::situation` réglait les tranches avec le seul PAYÉ, alors que l'encadré retranchait aussi ce qui est soldé SANS paiement (avoir, retenue à la source, abandon : `solde_devis['restant']`). 81 000 de prix, 24 300 payés, 24 300 restants → frise 48 600 + 8 100, encadré 24 300 : les chiffres du relecteur. Désormais ce qui est couvert (prix − reste) règle les tranches dans l'ordre, chaque tranche porte `reste_ttc`, la frise écrit « À régler · reste 16 200,00 DH » sur une tranche en partie couverte ; somme des restes = reste à régler. Sans part soldée hors paiement, rien ne change (le chantier 77 reste juste). Test sans base avec ce cas, pour la réception ET la livraison → OK. À confirmer à l'écran sur le 75 : si la cause réelle est autre, le test le dira.
- (2)(3) L'acte de livraison lit `date_de_pose` (la fonction de la fiche et de la page du client), dans les deux langues ; ce n'était pas un décalage de fuseau (une date sans heure) mais deux sources : l'estampille du chantier d'un côté, l'intervention de pose de l'autre.
- (4) Avec des réserves : délai saisi imprimé, sinon « à lever sous un délai à convenir » (arabe : « أجل يُتفق عليه », à faire relire). Sans réserve : rien.
- Ce qui tenait (2 réserves et case sur 75 et 77, montants du 77) : inchangé. 45 tests des actes sans base lancés → OK. Tests en base non lancés.

## EN TÊTE — CI rouge du paquet 0 causée par mon correctif du PV (corrigée)

- Cause : j'ai ajouté deux clés au contenu d'un PV de réception (`reserves_chantier`, `reserves_ecrites`) sans les porter à l'échantillon `apps/documents/contract_samples/acte_contractuel.json` ; `test_formes_egales_aux_echantillons` compare les CLÉS servies à celles de l'échantillon, sans écart admis. La forme d'une réserve n'a pas changé (une chaîne).
- Correction : les deux clés (listes vides) ajoutées à `exemple_pv_reception`. Pas de générateur dans le dépôt pour cet échantillon (`apercu_actes` le LIT) : modifié à la main, deux lignes. `reception.avec_reserves` n'y figure pas exprès : la clé n'est servie que s'il existe une réserve ouverte. L'acte de livraison ne change pas de forme (même clé `suite`, autre texte).
- Récursion du lanceur : rien d'auto-référent dans le contenu. Preuve jouée hors base sur de fausses réserves (2 ouvertes, 1 levée, 1 retirée) : le sélecteur rend `(liste de chaînes, ensemble de chaînes)`, le contenu construit passe `json.dumps` (version sans montant comprise). La récursion vient du message d'échec du sous-test que le lanceur parallèle ne sait pas transmettre ; elle disparaît avec l'échec.
- Non lancé ici : le test en base lui-même, et les tests d'écran qui lisent cet échantillon (`ContratsChantier.test.jsx`).

## EN TÊTE — tour 3, suite (24/12) : fin de journée et critique adverse

Tests en base écrits, NON lancés (ni base ni Docker). Lancés ici sans base : 4 tests de forme (`ContratLot3FormeTests`, dont prénom et coupure à l'annulation) et 17 tests de rendu des actes → OK. `flake8`, `lint-imports` (22 tenus), `check_api_shapes`, `check_openapi_shapes`, `check_openapi_schema`, `check_ownership`, `check_forme_code --base origin/main` → OK.

**Fin de journée**
- TelFin M4 — cause établie par lecture : le refus 409 existait déjà à la tête relue, mais la journée était jugée « rouverte » dès qu'une heure de départ était postérieure au retour, même sur l'intervention déjà revenue (le cas du semis : heures dans le désordre). Désormais seul un départ sur une intervention PAS ENCORE revenue rouvre le suivi. Limite dite : un second départ sur la même intervention déjà revenue ne rouvre pas le suivi. Réponse gardée : **409 en clair** (pas un 200 muet) — l'écran le lit comme tout refus de règle.
- `journee_terminee_le` servi au niveau de la réponse de « Ma journée » (instant avec décalage, `null` sinon) : tout appareil du technicien le lit à l'ouverture. L'écran doit s'en servir (lot d'écran).
- TelFin M3 — le geste rejoué hors connexion portait déjà l'heure de l'appareil ; elle était écartée quand elle précédait l'arrivée (semis : arrivée 08:12 après le geste réel). Borne ajoutée pour ce geste : au plus 24 h en arrière, jamais avant l'arrivée ni dans le futur, sinon heure du serveur (dite dans la note). Le geste fait EN LIGNE garde l'heure du serveur (pas de champ ajouté : le schéma d'API figé n'est pas à moi).
- Pose qui a encore des jours (jour 2 sur 4) : le retour rejoué hors connexion ne passe plus l'intervention à « Terminée » (`field_sync._h_retour`) ; le chemin en ligne ne l'a jamais fait côté serveur.

**Critique adverse tour 3**
- S1 (ACHT1516) — UNE fonction, `journee_terrain.telephone_servi_au_terrain` : rien au Technicien pour un client opposé, le bureau garde le numéro. Appelée par : toute lecture d'une intervention (`serializers_blocs.SansJetonsPublicsMixin`, donc `serializers.py:343`, les interventions imbriquées `:612`, toutes les réponses de `views/intervention.py` et `views/installation.py:1598`), l'en-tête de la fiche (`entete_chantier.client_site`) et le compte rendu imprimé (`intervention_pdf.py`, traité comme le terrain : un PDF circule, donc le numéro d'un opposé n'y est plus, même imprimé par le bureau). Fichiers d'autres lots touchés par le seul appel : `serializers_blocs.py`, `entete_chantier.py`. Coût : une lecture par chantier pour un Technicien, aucune pour le bureau.
- S2 — PV de réception : `reserves_chantier` (relues à CHAQUE construction du contenu vivant, lecture seule), `reserves_ecrites` (texte à la main, à part), `reserves` (ce qui s'imprime = les deux). Une ligne recopiée d'une réserve du chantier, levée ou retirée depuis, disparaît. **Pour la session Réception** : l'éditeur doit montrer `reserves_chantier` en lecture seule et n'éditer que `reserves_ecrites` ; il continue d'enregistrer dans `reserves` (le serveur retire ce qui vient du chantier). Limite dite : une ligne recopiée puis dont le libellé de la réserve a changé reste comme texte écrit.
- S8 — acte de livraison : date de pose lue par la fonction de la fiche (`date_de_pose`, jamais l'estampille) ; sans pose fixée : « Date de pose à convenir » (arabe : « تاريخ التركيب يُحدَّد باتفاق لاحق », à faire relire). L'estampille n'est pas touchée ; un acte déjà émis garde son texte.
- M2 — `suivi_client.est_un_prenom` (ni point, ni chiffre, ni @) pour l'équipe ET le conseiller.
- M3 — PV arabe : les réserves du chantier restent imprimées telles que saisies (français) ; l'avertissement de l'éditeur le dit maintenant (« ces textes s'impriment en français : réserves »). Rien n'est présenté comme traduit.
- M1 — compte rendu public coupé dès l'annulation de l'intervention ou du chantier.
- Y1 (frise des paiements du PV) : la critique du tour 3 juge frise et solde « sur la même source : conformes ». Je n'ai rien changé ; mon hypothèse d'hier n'est pas confirmée.

## EN TÊTE — tour 3 (24/12) : procès-verbal de réception et page du client

**PV de réception sans réserve imprimée (majeur) — corrigé.** Fichiers HORS de mon lot, modifiés à la demande de l'orchestrateur : `apps/documents/contrats/contenu.py` (`_reserves_du_chantier`), `apps/documents/contrats/rendu/documents.py` (case), `apps/installations/selectors_recette.py` (`reserves_ouvertes_pour_acte`, fichier du lot srv-fiche, ajout seul), `apps/documents/tests/test_contrats_rendu.py`.
- Le contenu VIVANT d'un PV de réception porte les réserves OUVERTES du chantier (jamais levées ni retirées) : libellé + « (signalée le JJ/MM/AAAA) ». Pas d'emplacement : la réserve n'a pas ce champ. Ni photo, ni nom de personne. Elles passent AVANT celles écrites à la main et ne peuvent pas être effacées par une liste vide enregistrée sur l'acte.
- Case « avec réserves » cochée d'office dès qu'elles existent (`reception.avec_reserves`), même si la réception n'est pas encore marquée prononcée. Sans réserve : encadré vide, aucune case tant que non prononcée, puis « sans réserve ».
- Un acte émis ou signé garde son contenu figé (`contenu_de` sert le figé ; la marque `avec_reserves` n'existe que dans les contenus neufs).
- Preuve : 17 tests de rendu SANS base lancés → OK (dont les 2 neufs sur les cases). Test de contenu en base (2 ouvertes + 1 levée + 1 retirée → 2 lignes ; figé inchangé) écrit, NON lancé.

**Y1, frise des paiements du PV (48 600 + 8 100 à côté d'un solde de 24 300) — NON corrigé, cause lue, non rejouée.** Ce n'est pas `_lignes_paiements` (quitus de clôture seulement). Sur le PV, la frise vient de `contenu.py::situation` : elle marque les tranches « réglées » en comparant le CUMUL payé aux cibles cumulées, dans l'ordre ; le solde vient de `solde_devis['restant']`. Hypothèse (non établie, pas de base ici) : acompte et dernière tranche payés, tranche du milieu impayée — la frise et l'écran ne rangent pas les mêmes tranches comme réglées. Je n'ai pas changé ce calcul : il sert les quatre actes signés (contrat, livraison, réception, clôture) et je ne peux lancer aucun de leurs tests en base. À rejouer sur la pile avec le chantier en cause avant de toucher.

**Page du client (PC3-02, PC3-03, PC3-09) — corrigé.**
- PC3-02 : une seule date de pose pour toute la page, le calcul de la fiche (pose commencée = son premier jour réel, sinon la date de pose du chantier) ; l'étape « Pose » porte ce même jour ; `pose.commencee` et `pose.jour` (`{n, total}`) servis.
- PC3-03 : cause = le lien du compte rendu était bâti sur l'hôte de la requête d'API quand ni `PUBLIC_BASE_URL` ni en-tête `Origin` n'étaient là. `documents[].url` est maintenant un chemin RELATIF (`/intervention-rapport/<jeton>`) que l'écran ouvre sur sa propre origine. En production, l'écran et l'API partagent le même hôte : le lien y marchait déjà.
- PC3-09 : la date d'une photo venait du CODE, pas du semis : jour PRÉVU de son intervention. Une intervention datée plus tard sert maintenant le jour où la photo a été acceptée, jamais un jour à venir.
- Tests en base écrits, non lancés.

## Suite du rejeu P4 n° 1 (24/12/2026)

Parti de `git merge --no-ff origin/dev-l5-chantiers-lot3` (pas de rebase). Aucun test en base lancé ; ce qui a tourné est dit.

- **Routes d'ACHT1903 et « chantier nettoyé » absentes du banc** : le banc `8b5af2567` ne contenait ni `51c4c506` (ACHT1517) ni `f0cba233` (ACHT1903), vérifié par `git merge-base --is-ancestor`. Elles sont sur la branche depuis ; rien à corriger.
- **Défaut 1, photo en 404** — `ff61dc3d`. Cause PROUVÉE dans le code, pas à l'exécution : `records/attachments/<id>/download/` passe par `pieces_visibles`, qui retire aux non-administrateurs toute cible non déclarée ; `('installations','intervention') in ALLOWED_TARGETS` → `False` (interrogé dans Django). Je n'ai PAS déclaré la cible dans `platform.py` : cela ouvrait chaque photo à tout compte du module, sans lien avec l'intervention, et rendait l'intervention ciblable par les notes et pièces génériques. Route neuve `GET interventions/<id>/photos/<pièce>/fichier/` : portée `interventions_visibles`, et un Technicien seulement s'il est technicien ou membre de l'équipe, sinon 404. `photos`, `ajouter-photo` et `photos-client` servent cette adresse. 4 tests (`tests_suivi_client.py`). Restent sur l'ancienne adresse, hors de mes fichiers : `serializers.py` (plaque, mémo audio, photo de réserve) et `intervention_pdf.py`.
- **Défaut 12, « Photos 0 »** — lecture trouvée : `fil_chantier.py` (lot srv-fiche) compte `selectors.chantier_photos`, les seules images attachées au CHANTIER ; les photos du jour sont attachées à l'INTERVENTION. Non corrigé (pas mon fichier).
- **Défaut 4, « demain »** — `9f624b20` : `demain()` lit `selectors.interventions_actives`, la lecture de `planning_semaine.qui_sort`. Côté fautif, lu dans le code et non rejoué : `materiel_chantiers.materiel_tous_chantiers` (lot srv-syntheses) borne « qui sort » aux chantiers de la portée du lecteur (responsable ou créateur du chantier) ; un technicien affecté à l'intervention seulement reçoit une liste vide.
- **Gestes du technicien sur Interventions** — `636d10e6`. Le serveur ACCEPTAIT (rôle Technicien = `intervention_gerer`) : `PATCH statut=validee`, toute autre modification, `annuler`, supprimer. Désormais 403 en clair pour ce seul rôle, sauf le changement du seul statut jusqu'à « Terminée » (utilisé par Ma journée). Règle jouée hors base sur 7 gestes ; 5 tests, un par geste (`tests_lien_whatsapp.py`). « Émettre » = `documents/actes/<id>/emettre/` (`apps/documents`, hors lot) : réponse au technicien non établie.

Contrôles relancés sur l'ensemble : `flake8`, `check_platform`, `check_except_larges`, `check_ownership`, `check_action_permission_override`, `check_forme_code`, `makemigrations --check`, `lint-imports` (22 tenus) → OK. Rouges qui viennent de la réunion des lots, hors de mes fichiers : `check_api_shapes` (`docs/api-contracts.md` à régénérer : trois fonctions d'écran rencontrent les routes de photos) ; `check_test_placement` (`PhotosDuClient.test.jsx`, fichier de test neuf d'un autre lot) ; l'instantané OpenAPI.

## Critique adverse et décisions du 24/12 (suite)

Parti de `git merge --no-ff origin/dev-l5-chantiers-lot3`. Aucun test en base lancé. Contrôles relancés sur l'ensemble après le dernier commit : `flake8`, `makemigrations --check` (« No changes detected »), `lint-imports` (22 tenus), gardes de migration, `check_platform`, `check_except_larges`, `check_action_permission_override`, `check_ownership`, `check_forme_code` → OK.

**Migrations, chaîne 0141 → 0148** — `0146_retrait_indisponibilite.py` (`8581716e`) : `IndisponibiliteRessource.retiree_le`, `retiree_par` ; chaque lecteur doit écarter `retiree_le` non nul. `0147_reponse_date_pose_perimee.py` (`386b3777`) : `ReponseDatePose.perimee_le`. `0148_jalon_cle_echeance.py` (`8a6c295f`) : `JalonProjet.cle_echeance` (40 caractères, vide autorisé, défaut « »). **Attention au numéro** : la clé d'échéance est en 0148 et non 0147, le 0147 étant déjà poussé quand la demande est arrivée.

- **(2) ACHT1903, 4 photos publiques** — `ff985121` : la relecture s'écrit sous le verrou de l'intervention ; la 4e acceptation rend 409 en clair. Test du scénario exact.
- **(3) retour à l'ancienne date** — `386b3777` : toute modification de la date périme la réponse (`perimee_le`), posée après chaque enregistrement d'un chantier ou d'une intervention (`receivers.py`, chargé au démarrage) ; le client peut reconfirmer. Limite dite : une écriture par `QuerySet.update()` ne déclenche pas ce récepteur (les chemins lus, PATCH et `replanifier`, enregistrent l'objet). Coût : une requête de plus par enregistrement d'un chantier ou d'une intervention ; un test d'un autre lot qui compte les requêtes d'une ÉCRITURE peut bouger d'une unité.
- **(4) 2e jour de pose** — même commit : une pose partie (au-delà de « Prête ») ou dont un jour est passé n'est plus à confirmer.
- **(6) tâches en double** — même commit : une seule tâche vivante par chantier, mise à jour à chaque proposition, close à la confirmation ; rien n'est supprimé.
- **(5) ACHT1906, noter** — `9f3c3399` : le Technicien ne note que l'intervention où il est affecté (technicien ou équipe), 403 en clair sinon.
- **ACHT1529** — dernier commit de la branche : règle unique `droits_intervention.py`. Chemins fermés au Technicien : PATCH vers « Validée », toute autre modification, annuler, supprimer, `confirmer-rdv` avec une date, `replanifier-en-masse`, clôture « validee » par la synchro hors ligne (`field_sync.py`, deux lignes ajoutées hors de ma liste de fichiers, sur demande). Clés servies : `peut_valider`, `peut_annuler`, `peut_redater` sur `GET interventions/`, `GET interventions/<id>/` et chaque arrêt de Ma journée (contrat `ma_tournee_journee.json`).

**Non fait, et pourquoi**
- **« Prêt à poser ? » et prochaine action ignorent la confirmation** : `prochaine_action.py` appartient au lot srv-regles et son contrat `chantier_pret_a_poser.json` est lu par plusieurs écrans ; y ajouter un point change une forme servie que je ne peux pas rejouer sans base. La source est prête : `confirmation_pose.confirmations_date_pose(installations)` (deux requêtes pour une liste).
- **(8) « jour 2 sur 3 » au premier jour réel** : `selectors_lot.jours_de_pose_par_chantier` compte VOLONTAIREMENT une `date_pose_prevue` antérieure à la première pose comme premier jour (test « pose prévue sur 3 jours dès J-2 » des lots planning et Aujourd'hui). Distinguer « début prévu sans pose ce jour-là » de « date restée en arrière » demande une règle que le code ne porte pas : à décider, puis à corriger dans cette règle partagée.
- **« Émettre »** : D-CHL5-22 dit que le Technicien émet un acte, version sans montant ; rien à fermer.

## CI de la branche d'intégration et fiche du technicien (suite)

Parti de `git merge --no-ff origin/dev-l5-chantiers-lot3`. Aucun test en base lancé.

- **(1) forme vide** — `68bb3c48` : `DatePosePubliqueView.post` décrit sa réponse et ses erreurs par des sérialiseurs en ligne. `python scripts/check_openapi_shapes.py` → « OK : 0 forme vide ». Mes autres vues neuves : aucune autre signalée par la garde.
- **(2) api-fuzz, photos citées deux fois** — `563367cd` : une photo citée deux fois compte une fois, plus de 400. Joué hors base : `{'photos': [1, 1, 2]}` → valide, `[1, 2]`.
- **(3) api-fuzz, `date` absente** — même commit : corps déclaré `ConfirmerDatePoseRequete`, `date` requise (présente au schéma généré). Les autres corps du lot : `photos` requis (0 à 3 entiers), `decision` requise (deux valeurs) ; après validation, tout refus de règle est un 409, jamais un 400. La route publique rend 404 avant de lire le corps pour un jeton inconnu.
- **Prochaine action** — `54de3e00` : `confirmer_pose`, « Confirmer la pose avec <prénom nom> », détail « Pose du 5 janv. : le client n'a pas encore confirmé. » ; « poser » dès la confirmation ou la pose commencée. Fichier `prochaine_action.py` du lot srv-regles, modifié sur demande ; contrat `chantier_pret_a_poser.json` complété ; un test existant de ce lot accepte désormais `poser` ou `confirmer_pose`. Coût : deux requêtes de plus par liste. Règle jouée hors base ; « Prêt à poser ? » (les quatre points) n'est pas changé.
- **404 du technicien à l'ouverture d'une fiche** — `563367cd` : ce qu'il a le droit de lire = la confirmation de la date et les photos proposées du chantier où il est affecté à une intervention non annulée. Il reçoit 200, lecture seule (`peut_confirmer` et `peut_relire` à `false`) ; écrire reste 403 ; un technicien sans intervention sur le chantier garde 404.
- **ACHT1529** : la phrase du refus n'a plus qu'un nom (`droits_intervention.MESSAGE_RESERVE_AU_BUREAU`), la garde de forme refusait l'alias.

Contrôles sur l'ensemble : `flake8`, `check_openapi_shapes`, `lint-imports` (22 tenus), `check_platform`, `check_except_larges`, `check_ownership` → OK. `check_forme_code` → ÉCHEC sur un fichier que ce lot n'a jamais modifié : `selectors.py` (+3 lignes logiques nettes, venues de la réunion des lots).

## Conflit avec l'intégration résolu (suite)

`git merge --no-ff origin/dev-l5-chantiers-lot3` (intégration `3d90cf6e44`), fusion `944b7f6b`. Conflit dans `prochaine_action.py` : la version de l'intégration est gardée entière (étape et phrase par `carte_chantier.etape_utile`, ACHT1512) ; quand l'étape est « poser », la fiche sert « confirmer la pose » tant que le client n'a pas confirmé (ACHT1902). Le test carte / fiche de l'intégration confirme la date de son cas « prêt à poser » et gagne un cas « client pas encore confirmé ». Aucun test en base lancé.

- **Écart restant, dit** : la CARTE d'un chantier prêt mais non confirmé dit toujours « Pose prévue le … » (`carte_chantier.etape_utile`, lot srv-syntheses, non touché) ; seule la FICHE dit « confirmer la pose ». Même étape, deux formulations : à décider si la carte doit le dire aussi.
- **Alias** : `MESSAGE_INTERVENTION_AU_BUREAU` n'existe plus (retiré au commit d'avant). `python scripts/check_forme_code.py --base origin/main` → « OK — forme du code conforme (C20) » (le constat sur `selectors.py` a disparu avec cette intégration).
- Contrôles sur l'ensemble après la fusion : `flake8`, `check_openapi_shapes`, `check_api_shapes` (395 routes), `lint-imports` (22 tenus), `makemigrations --check`, `check_platform`, `check_except_larges`, `check_ownership`, `check_action_permission_override` → OK. `check_test_placement` → ÉCHEC sur deux fichiers de test d'écran d'autres lots (`PhotosDuClient.test.jsx`, `etatJournee.test.js`).

## Rejeu de la page publique du client (suite)

Parti de `git merge --no-ff origin/dev-l5-chantiers-lot3`. Aucun test en base lancé ; les tests ajoutés sont dans `tests_suivi_client.py`.

- **C1, nom de famille** : `technicien_nom` = le prénom seul (`suivi_client.nom_public`). Test : la réponse JSON entière ne contient plus le nom de famille. Joué hors base : « Hamza Ouazzani » → « Hamza ».
- **`duree_jours`** : durée saisie, sinon comptée du début à la fin servis. Joué hors base : 28 → 29 déc. = 2 ; sans dates = `null`.
- **Date de signature** : même règle que la frise de la fiche (`entete_chantier._date_atteinte` : jalon saisi, sinon journal, sinon création). Une requête de plus par page (lecture du journal).
- **Visite technique** : ligne « La visite technique est faite. » dans `nouvelles` si une visite réalisée, non annulée, existe sur le lead ; sinon omise. Sélecteur ajouté HORS de mon lot : `apps/visites/selectors_delais.py::date_visite_faite_du_lead` (`visites/selectors.py` est à 1 999 lignes, je n'y ai rien ajouté).
- **Garanties** : inchangé. La clé `garanties` porte les durées saisies sur le chantier (pose, étanchéité) et reste vide sinon ; je n'ai pas ajouté de ligne de nouvelles, faute de date de départ de garantie à dire. Non vérifié : si le jeu de démonstration en a de saisies.
- **Civilité et conseiller** : aucun changement de code. `salutation_client.civilite` vient du lead, `null` si elle n'y est pas saisie ; le conseiller est le commercial du lead, `telephone` = le numéro de son compte, `null` s'il n'en a pas. Si la pile montre « Responsable » sans téléphone, c'est la donnée (prénom du compte, numéro non saisi), pas la règle — non vérifié sur la pile, je n'y ai pas accès. Test ajouté sur les deux.
- **G1** : la réponse du client écrit une note au journal du chantier, donc au fil : « Le client a confirmé la pose du 28 déc. », « Le client propose le 30 déc. au lieu du 28 déc. », « … par téléphone » quand le bureau coche. Rejouée : rien de plus. La ligne du client n'a pas d'auteur (compte nul) : le fil l'affiche avec son libellé neutre d'auteur.
- **Documents** : le devis signé n'est PAS servi sur la page publique (il porte des prix). `documents` ne contient que les comptes rendus d'intervention publiés ; vide sinon. Dit au contrat.

Contrôles après ces commits : `flake8`, `lint-imports` (22 tenus), `check_api_shapes`, `check_openapi_shapes`, `check_forme_code --base origin/main`, `check_ownership`, `check_platform` → OK.

## Deux tests périmés de la suite Django (suite)

Parti de `git merge --no-ff origin/dev-l5-chantiers-lot3`. Aucun des deux tests n'a été lancé ici (pas de base) ; relus ligne à ligne jusqu'à la dernière assertion.

- **(B) `tests_acht55_gardes_inline.py`, ASEC72** : la garde ACHT1529 est VOULUE, pas trop large ; test mis à jour. Preuve, appels d'écran lus : `MaJourneePage.jsx:515` et `:1166`, `InterventionsPage.jsx:299` et `:621` n'envoient que `{statut}` ; `InterventionsPage.jsx:321` et `:638`, `PlanificationPage.jsx:361`, `:427`, `:452` envoient technicien ou dates (écrans du bureau) ; le seul PATCH portant `compte_rendu`, `InstallationDetail.jsx:387`, envoie aussi `date_prevue` (ancienne fiche, bureau). Le test prouve : 403 « réservé au bureau » sur `compte_rendu`, texte inchangé, et `{statut: 'prete'}` non refusé par la garde.
- **À décider, hors de mon lot** : `features/offlinesync/mobile/EquipeTerrainHome.jsx:77` réaffecte une intervention (`{technicien}`) depuis un écran de terrain ; un compte au rôle Technicien y reçoit maintenant 403. Non vérifié : quel rôle ouvre cet écran.
- **(G) `tests_suivi_client.py`, « autre date »** : attente mise à jour — une seule tâche, la même, portant la dernière date proposée et plus l'ancienne ; planning vérifié intact après la seconde réponse aussi.

## Verdicts du tour 2 : page du client, lien public, PV de réception (suite)

Parti de `git merge --no-ff origin/dev-l5-chantiers-lot3`. Aucun test en base lancé ; tests ajoutés dans `tests_suivi_client.py`.

**Page du client (mon lot)**
- **(1) Matériel** : l'étape dit « Matériel reçu » à la date de la dernière réception confirmée quand TOUTE la commande du chantier est reçue ; sinon « Matériel commandé » et la date de commande. La ligne de nouvelles suit (« Votre matériel est reçu. »). Sélecteur ajouté HORS de mon lot : `apps/achats/selectors.py::date_materiel_recu_du_chantier` (aucun prix, aucun fournisseur). Deux requêtes de plus par page. Non vérifié sur la pile : que le chantier vu a bien une réception confirmée complète.
- **(2) Salutation** : sans civilité ni prénom, `appel` = `null` (« Bonjour, »). La civilité est servie quand elle est saisie sur le lead (« Mme Coopérative Atlas » dans le test). Correction faite dans `suivi_client.py` ; la règle de l'en-tête (`entete_chantier.salutation_client`, lot srv-fiche) n'est pas touchée : la FICHE peut encore dire le nom seul.
- **(3) Conseillère** : la règle sert le commercial du lead (prénom, téléphone de son compte), à défaut le prénom de l'auteur du devis sans téléphone, à défaut rien. Je ne peux PAS dire si la donnée existe sur la pile (aucun accès à sa base) : à lire sur le chantier vu — lead lié ? responsable du lead ? numéro sur son compte ?
- **(4) Garanties et notices** : `garanties` sert libellé + durée en mois (pose, étanchéité) quand elles sont saisies sur le chantier, sans prix ; vide sinon. « Notices » : aucune donnée de notice n'est attachée à un chantier dans ce module, rien n'est servi et rien n'est inventé.
- **(5) Lien public** : `field_services.url_page_client` — `PUBLIC_BASE_URL` d'abord (le seul réglage qui porte l'adresse publique de l'ERP ; il n'existe pas de réglage séparé « URL du front ») ; sans lui, l'origine de l'écran appelant si le serveur la connaît (`CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS`) ; à défaut l'hôte de la requête, comme avant. Joué hors base, les trois cas : `https://erp.example.invalid/intervention/abc`, `http://ecran.example.invalid:5173/intervention/abc`, `http://testserver/intervention/abc`. Sur la pile de revue : poser `PUBLIC_BASE_URL` sur l'adresse de l'écran reste le réglage propre. Les liens des comptes rendus servis au client passent par le même constructeur.

**PV de réception : PAS dans mon lot, rien corrigé**
- Fichier : `backend/django_core/apps/documents/contrats/contenu.py` (module « documents » de `docs/ownership.yml`, plan `docs/plans/PLAN_AUDIT_DOCUMENTS.md`). Aucun brief du lot 3 ne cite `apps/documents` : aucune session du lot n'en est propriétaire.
- **G1** : `contenu.py::_textes_par_defaut` pose `contenu['reserves'] = []` pour la livraison et la réception ; l'encadré n'est rempli que par un texte saisi à la main (`gabarits.py`, clé `reserves`). Les réserves du chantier (`installations.Reserve`, ouvertes, non retirées) n'y sont jamais lues. Lu dans le code, non rejoué.
- **G2** : les montants du PV viennent de `contenu.py::_etat_paiement` (`exigible_maintenant`, `restera_ensuite`, `reste_a_regler`, calculés sur les tranches du contrat) et non de la source de « À encaisser » (`installations/synthese_chantiers.py::tranches_a_encaisser`, ACHT1530). Ce qui vient du semis : non établi, je n'ai pas la base de la pile.

## Tour 2 sur le téléphone et critique adverse du serveur (suite)

Aucun test en base lancé ; tests écrits dans les modules existants (`tests_revue_chantier_gps.py`, `tests_suivi_client.py`, `tests_apdf_nom_intervenant.py`, `tests_acht42_intervenants_compte_rendu.py`, `tests_journee_terrain.py`).

- **(1) GPS après « Terminer la journée »** : refus **409 en clair** (« Votre journée est terminée : votre position n'est plus relevée… »), sur `ping` et `ping-lot`, rien n'est écrit. Pourquoi 409 et pas 204 : un 204 muet laisserait le téléphone continuer d'envoyer sans le savoir ; le 409 est le refus de règle de la maison et dit à l'écran d'arrêter. « Journée terminée » = dernier retour au dépôt du jour sur les interventions du technicien, sans nouveau départ du dépôt après. Un tampon relevé AVANT la fin reste accepté ; un nouveau départ rouvre le suivi. Choix de l'orchestrateur, à confirmer par Reda (DECISIONS-2312).
- **Durée sur site** : arrivée d'aujourd'hui sans retour déclaré = minutes écoulées depuis l'arrivée ; arrivée → retour sinon ; `null` sans heure d'arrivée (jamais déduite du GPS). Joué hors base : 45.
- **Heures et fuseau** : les heures sont servies comme des instants avec leur décalage ; nouvelle clé `fuseau` (« Africa/Casablanca ») au niveau de la réponse de « Ma journée » pour que l'écran les affiche à l'heure de la société. L'écran doit s'en servir (lot d'écran). `docs/api-contracts.md` régénéré : une ligne (`fuseau`), fichier partagé.
- **(2) M2** : `photos_client.photo_publique` refuse (404 neutre) si l'intervention de la photo est annulée ou non datée, ou si le chantier n'a plus de lien du client servi (coupé ou expiré).
- **(3) M1** — choix de l'orchestrateur du 24/12, le plus protecteur : par le lien public, la page du compte rendu ET son PDF public nomment l'équipe et l'affecté d'une réserve par le PRÉNOM seul ; le compte rendu du bureau garde le nom complet (APDF41). Conséquence dite : sur le PDF public, la ligne de signature de l'installateur porte aussi le prénom seul ; un intervenant sans prénom saisi n'est plus nommé par le lien public.
- **« Utilisé » à 216 pour 96 panneaux posés** : `field_capture.py::ensure_consommation` (ligne 326) pré-remplit « Utilisé » avec la quantité PRÉVUE du chantier entier (la nomenclature : 216) moins ce que des réconciliations déjà APPLIQUÉES au stock ont posé (`_deja_pose_f11`). Les numéros de série saisis le jour (96) n'y entrent pas. Rien changé : règle AAPV31, à décider (pré-remplir par les séries du jour, ou laisser vide).

Contrôles après ces commits : `flake8`, `lint-imports` (22 tenus), `check_api_shapes`, `check_openapi_shapes`, `check_openapi_schema`, `check_forme_code --base origin/main`, `check_ownership` → OK.

## Jugement à l'aveugle : ACHT1502, ACHT1519, ACHT1516 (suite)

Aucun test en base lancé ; tests dans `tests_suivi_client.py` et `tests_journee_terrain.py`.

- **ACHT1502** : `suivi_client._conseiller` ne retombe plus sur l'auteur du devis. Une seule règle, celle de la fiche (`entete_chantier.conseiller_du_chantier`, le commercial du lead) ; sans commercial, `conseiller` = `null` et la page a le contact de la société (`societe.nom`, `societe.telephone`). Les deux tests (ex-lignes 149 et 197-200) affirment maintenant la règle. À voir par la session de la page du client : l'écran doit écrire le contact de la société quand `conseiller` est nul.
- **ACHT1508 (facultatif)** : la page publique du suivi affirme l'absence de toute image de signature (`data:image`). Je n'ai PAS écrit de test sur `documents/contrats/selectors.py::etat_public` : module Documents, hors de mon lot.
- **ACHT1519** : `_prenom` passe par `nom_public` (règle unique) : un identifiant ou un courriel saisi comme prénom, ou un prénom vide, rend `null`. Joué hors base : `hamza.connexion` → `None`. Lecteurs de `_prenom` : `equipe.chef_prenom` seul. Lecteurs de `nom_public` : `technicien_nom` (page publique), et le compte rendu public (équipe, affecté d'une réserve, PDF public). Le test joue les quatre comptes et affirme `chef_prenom`. `pose.a_venir` reste servi (non lu par l'écran, dit par l'orchestrateur).
- **ACHT1516** : `serializers.py:343` appartient au lot **srv-fiche** ; je ne l'ai pas modifié. La règle est appliquée à la SORTIE des deux routes que je porte (`GET interventions/` et `GET interventions/<id>/`, `views/intervention_liens.py`) par `journee_terrain.masquer_telephone_refuse`. Reste pour srv-fiche, non traité : tout AUTRE lecteur de ce sérialiseur (interventions imbriquées dans la fiche d'un chantier, par exemple) sert encore le numéro brut. Autres lecteurs du téléphone du contact lus : `entete_chantier.py:369` (fiche, srv-fiche), `whatsapp_client.py:23`, `intervention_pdf.py:265` — non vérifiés contre la règle de contact.

## Conflit de pli sur `views/intervention_liens.py` (24/12)

Cause : mon import de la règle du téléphone (ACHT1516) et l'import `refus_de_role` du lot srv-regles touchaient la même ligne d'en-tête. Mon import est devenu local aux deux fonctions qui s'en servent ; comportement inchangé, les deux comportements sont gardés (refus de création par le Technicien et code `droit_manquant` côté srv-regles, numéro masqué côté terrain). Preuve : pli d'essai de `origin/lane/l5ch3-srv-regles` (2a2737897a) sur ma branche → « Automatic merge went well », puis annulé. À ce moment la tête du lot 3 (28abd38237) ne portait pas encore ce changement : pli « Already up to date ». `flake8`, `lint-imports` (22 tenus), `check_forme_code` → OK.
