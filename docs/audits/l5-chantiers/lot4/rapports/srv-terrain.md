# Lot 4 — srv-terrain (serveur) : rapport

Branche `lane/l5ch4-srv-terrain`, tirée de `origin/dev-l5-chantiers-lot3` (e6b4595e47) + fusion de `origin/lane/l5ch4-reponses-2412`. Aucune PR, aucune fusion dans le lot, aucun déploiement ; ni Docker ni base de test (les tests en base ne tournent pas ici).

## DÉCISION DE REDA (25/12/2026, tapée dans la session srv-terrain) : « Garder les messages »

- Question posée : « Un client sous contrat qui a demandé à ne plus être contacté doit-il encore recevoir les messages de son chantier (WhatsApp et e-mail) ? » — réponse de Reda : **garder les messages**. D-ACVI-10 (05/11/2026, `docs/audits/decisions.yml`) est donc CONFIRMÉE : l'opposition vaut pour la prospection ; les messages liés au contrat partent.
- Conséquence : `installations/tasks.py` (rappel de la veille), `installations/livraison_client_notify.py` (avis de livraison, e-mail et brouillon), `documents/views_contrats.py::ActeWhatsappView` (bouton WhatsApp des actes) restent INCHANGÉS, et leurs lignes « transactionnel (D-ACVI-10) » de `scripts/check_garde_contact.py` restent. La demande de les faire passer par `peut_contacter` est close : non faite, par décision.
- Incohérence laissée à l'orchestrateur : `installations/whatsapp_client.py` (commits a8c21ecf6b et 791cf29b7a du tour 5, autre session) REFUSE les liens WhatsApp de chantier (compte rendu, suivi) à un client opposé — l'inverse de la décision confirmée. Je n'y ai pas touché (hors de mes fichiers, non demandé par Reda).

## État de départ

- Conflit de fusion dans `installations/tests_montants_reserves.py` (deux séries de tests ajoutées au même endroit) : résolu en gardant les deux côtés ; `py_compile` et `flake8` verts.
- Constat DÉJÀ PRÉSENT sur la base reçue, pas de ce lot : `check_forme_code` rouge sur `documents/tests/test_contrats_api.py` (2 001 lignes, +17 lignes logiques nettes). Non corrigé ici.

## Point 2 — le son d'un mémo réservé : route générique et import dans la GED — FAIT (tests en base non lancés ici)

- **Route `records/attachments/<id>/download/`** : elle lit la règle unique `installations/field_services.py::son_reserve` par le module neuf `installations/selectors_sons.py::piece_est_un_son_reserve` (import local, `lint-imports` 22 gardés, 0 cassé). Son réservé pour ce compte → le 404 d'une pièce inexistante, avant toute lecture du stockage. Qui voit les montants, et l'auteur du mémo, l'obtiennent toujours ; aucune requête de plus pour le bureau.
- **CHOIX (import GED)** : `migrate_attachments_to_ged` SAUTE le son d'un mémo réservé et l'annonce à part (« sons de mémos réservés au bureau, non importés : N »). Raison : la commande n'a qu'un dossier d'arrivée ordinaire ; un dossier réservé aurait demandé d'en créer un et d'en régler les droits. Aucun marqueur posé : la pièce s'importe si le mémo cesse d'être réservé.
- Tests par la route : `tests_montants_reserves…test_telechargement_generique_du_son_reserve_404_sans_le_droit_des_prix` ; test de la commande dans `ged/tests/test_wir73_beat_task.py` (`ged/tests/test_ged.py` est un mur).
- **RESTES, non traités (hors de la demande) :** (a) un son réservé DÉJÀ importé dans la GED y reste, de même qu'un son importé avant que son texte ne reçoive un montant ; (b) dans `records`, la liste, la fiche et la SUPPRESSION d'une pièce ne lisent pas la règle : un compte `roles_gerer` sans les prix voit encore le nom et la taille du fichier et, d'après le code, peut le supprimer ; (c) le journal de la tâche planifiée `ged/tasks.py` n'affiche pas le nouveau compteur.

## Point 4 — dates dites au client : une seule source — FAIT (tests par les routes non lancés ici)

- **La règle** reste dans `installations/jours_reels.py` (`dates_dites_au_client`) ; elle est maintenant lue aussi par : le portail « Mes chantiers » (jalons, prochain jalon, réception provisoire — `portail/views_client.py`, par `jalons_dits_au_client` / `jalon_dit` / `jour_de_reception_provisoire`), la page publique du compte rendu et la liste des documents de la page de suivi (`jour_du_compte_rendu` : arrivée pointée, sinon date réalisée SAISIE, jamais le jour du clic « Terminée »), la date de la visite technique (`visites/selectors_delais.py` : arrivée pointée d'abord). Clés de réponse inchangées.
- **« Même jour » corrigé** : une date réelle que le journal montre saisie AVANT le clic du même jour est retenue (`_jours_estampilles`, pur, testé sans base : `SaisieDuJourDuClicTests`, 13 tests sans base verts avec `ContratLot3FormeTests`). Vérifié à part : le journal écrit bien une date au format ISO (`activity._display` → `str(date)`), celui que la règle compare.
- **CHOIX 1** : `date_signature` et `date_materiel_commande` entrent au journal du chantier (`activity.TRACKED_FIELDS`), sinon une saisie du jour est improuvable. EFFET : chaque geste qui remplit ces champs ajoute une ligne au fil du chantier. RISQUE DIT : un test existant qui compterait les lignes du fil peut rougir en CI — non vérifiable ici.
- **CHOIX 2** : au portail, une date de jalon corrigée à la main par le bureau est gardée ; la « prévue le… » va dans le libellé. Compte rendu sans arrivée ni saisie : date nulle (pas de « prévue » : il faudrait une clé et un écran).
- **CHOIX 3** : visite technique sans arrivée pointée : la date n'est dite que si elle n'est pas postérieure à la date prévue.
- Le PDF du compte rendu n'imprime pas de date réalisée (« Date prévue » libellée et « Arrivée » pointée seulement) : inchangé.
- Fichier hors de mes dossiers touché parce que la demande nomme la visite : `visites/selectors_delais.py` (sans test neuf). `installations/selectors.py` (mur) : lignes remplacées, aucune ajoutée en net (`check_forme_code` : aucun constat sur ce fichier).
- **LIMITES** : une date posée à la création du chantier puis cliquée le même jour reste écartée ; une intervention créée déjà « Terminée » garde sa date automatique ; `ventes/selectors.py` (~l. 688) sert encore la date brute du jalon au suivi du DEVIS (non touché, hors module) ; réception définitive inchangée.

## Point 5 — « Matériel commandé » : AUCUN champ d'envoi n'existe ; migration décrite, NON faite

- Preuve lue : `achats.BonCommandeFournisseur` porte `statut` (« envoyé », non daté), `date_commande`, `date_livraison_prevue`, `date_confirmee_fournisseur`, `date_creation`, `date_mise_a_jour` — aucune date d'envoi ; `achats/selectors.py` l'écrit lui-même (« L'envoi lui-même n'est pas horodaté en base »). La page du client lit donc `date_commande` (la date saisie sur le chantier prime).
- **Migration additive à faire (par la session propriétaire d'`achats`)** : `BonCommandeFournisseur.date_envoi = DateTimeField(null=True, blank=True, editable=False)`, sans reprise de l'existant. Écrite UNE fois par `_mark_bcf_envoye` (`stock/views/bon_commande_fournisseur.py` : envoyer, envoyer par e-mail, WhatsApp), jamais par la réception ni les recalculs de statut. Lue par `achats.selectors.date_de_commande_du_chantier` (plus ancien jour local d'envoi, au plus aujourd'hui).
- **Tranché par Reda (25/12/2026)** : pour les bons déjà envoyés (sans date d'envoi), la page GARDE la date de commande.

## Point 1 — `peut_supprimer` sur chaque photo et chaque relevé de numéro de série — FAIT (tests par les routes non lancés ici)

- UNE règle, lue par la route de suppression ET par la réponse : `views/intervention_liens.py::refus_photo`, `refus_serie`, `role_accepte`. La clé `peut_supprimer` est servie sur `photos/`, `ajouter-photo/` et tous les relevés de série ; échantillons de contrat et `docs/api-contracts.md` mis à jour (seule cette clé s'ajoute).
- **CHOIX** : intervention terminée ou validée → `peut_supprimer` reste vrai (le serveur n'y demande qu'un motif, il ne refuse pas) ; relevé déjà entré au parc → faux.
- VU, non corrigé : le `peut_supprimer` des MÉMOS ne lit pas le droit d'écriture (un compte en lecture seule lit « vrai » sur un mémo sans montant).

## Point 3 — mémo retouché par le bureau avec un montant : refus dit en clair — FAIT, règle inchangée

- Le créateur lit : « Le bureau a écrit dans votre mémo un montant réservé au bureau : vous ne pouvez plus le supprimer. Demandez au Responsable ou au Directeur de le supprimer. » (même texte par `supprimer-photo`). Test par la route sur ce cas, texte affirmé.
- LIMITE : le message dit « le bureau » même si c'est un autre technicien qui a écrit le montant.

## Point 6 — fichiers de la réception servis dans la portée de la fiche — FAIT (404 de portée et de société non exécutés ici)

- Module neuf `views/fichiers_reserves.py`, quatre routes de lecture : `chantiers/<id>/reserves/<rid>/photo/fichier/`, `chantiers/<id>/reserves/<rid>/memos/<memo>/fichier/`, `interventions/<id>/reserves/<rid>/photo/fichier/`, `interventions/<id>/serials/<sid>/plaque/fichier/`. La réception, `ReserveSerializer.photo_url` et `plaque_url` servent ces adresses. Zéro ligne nette dans le mur `views/intervention.py`.
- Le son d'un mémo RÉSERVÉ reste refusé à qui ne voit pas les prix (403 avec le motif, sur ces routes ; 404 neutre sur la route générique du point 2).
- **CHOIX 1** : portée des routes « chantier » = celle de `reception/` (`scoper_chantiers`), pas la portée élargie de la fiche.
- **CHOIX 2** : photo et plaque — seule une IMAGE de ce chantier ou de ses interventions sort, sinon 404, même pour le bureau. Raison : `ajouter-reserve` accepte comme photo n'importe quelle pièce de la société (à resserrer un jour : non fait).
- RESTES : les vignettes du fil du chantier (`chantier_fil`) et `intervention_pdf.py:99` portent encore l'adresse générique ; `docs/openapi-schema.yml` est à régénérer par son propriétaire (4 routes, 1 champ) — non touché, consigne.

## Contrôles à la tête poussée

Voir le message de commit et la sortie ci-dessous (ajoutée par l'orchestrateur de la lane à chaque poussée). Tests en base : AUCUN lancé dans cette session (ni Docker ni base) — tous les tests par les routes des six points attendent la CI.

## PASSATION — arrêt de la session cloud (25/12/2026), reprise par la session locale

Rien n'est en cours : aucun sous-agent ne tourne, aucun fichier non commité. Les SHA ci-dessous sont ceux de `lane/l5ch4-srv-terrain`.

| Point | État | Commits |
|---|---|---|
| Départ (fusion des réponses du 24/12, conflit résolu) | fait | 923e783cd4 |
| 1 — `peut_supprimer` photos et séries | fait | 7c7044bc83, bcc5d64818 |
| 2 — son réservé : route générique, import GED | fait | bf7f8543f9, f3a3d4e2b7, dac5f93564, d3f64ebd44 |
| 3 — refus clair du mémo retouché | fait, règle inchangée | ec024af5f0 |
| 4 — dates dites au client | fait | 96056c8a4a |
| 5 — date d'envoi du bon | NON fait : aucun champ ; migration décrite plus haut | — |
| 6 — fichiers de la réception dans la portée de la fiche | fait | f0742c2e0d |

(Les SHA exacts de chaque commit : `git log --oneline 923e783cd4..origin/lane/l5ch4-srv-terrain`.)

**Ce qui n'a PAS tourné** : tout test en base (ni Docker ni base ici) — donc tous les tests par les routes des points 1, 2, 3, 4 et 6, et les suites existantes du suivi client, du portail, des chantiers et de la GED. Verts ici, à la dernière tête : 124 tests sans base, `flake8`, `lint-imports` (22 gardés, 0 cassé), `check_tests_source_regex`, `check_api_shapes`, `check_openapi_shapes`, `check_garde_contact`, `check_ownership`, `check_frontend_errors`. Rouge hérité, pas de ce lot : `check_forme_code` sur `documents/tests/test_contrats_api.py`.

**Premier geste de la reprise** : lancer la CI (ou la base locale) sur cette branche ; risque nommé — les deux champs ajoutés au journal du chantier (point 4) peuvent faire rougir un test qui compte les lignes du fil.

**Reste à faire, non commencé** : champ `date_envoi` du bon de commande (point 5) ; son réservé déjà importé dans la GED ; liste, fiche et suppression d'une pièce dans `records` sans la règle du son réservé ; compteur absent du journal de `ged/tasks.py` ; vignettes du fil et `intervention_pdf.py:99` encore à l'adresse générique ; `peut_supprimer` des mémos sans le droit d'écriture ; `ajouter-reserve` accepte toute pièce de la société comme photo ; `docs/openapi-schema.yml` à régénérer ; `installations/whatsapp_client.py` contraire à la décision confirmée « garder les messages » ; lot 3 : ligne « Départ du dépôt : à renseigner » de `MaJourneePage.jsx`, équipe en nom complet sur la page publique du compte rendu.

**Questions** : FERMÉE — messages de chantier vers un client opposé : Reda a répondu « garder les messages » (25/12). FERMÉE — bons déjà envoyés sans date d'envoi : Reda a répondu « garder la date de commande » (25/12, tapé dans la session srv-terrain). Donc, quand le champ `date_envoi` existera : la page du client lit la date d'envoi si elle existe, sinon elle garde la date de commande (repli), jamais « aucune date ».
