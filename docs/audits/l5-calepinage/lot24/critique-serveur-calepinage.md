# Critique — `origin/lot24/serveur-calepinage` (tête d254ee2ca), 15/12/2026

Lecture seule. Base de comparaison : `git diff origin/main...origin/lot24/serveur-calepinage` (7 fichiers, +205/−20, joué).
Django n'est PAS installé sur l'hôte (`python -c "import django"` → `ModuleNotFoundError: No module named 'django'`) :
aucun test Django joué, verdicts « le test échouerait sans le correctif » établis par LECTURE.
Seule exécution : `python -m py_compile` des 7 fichiers Python de la branche (extraits par `git show`) → `COMPILE_OK`.

Textes jugés : plan `PLAN_AUDIT_CALEPINAGE.md` l.1038 (ACAL942), l.1929 (ACAL2013), l.1936 (ACAL2020) ; et la
consigne du lot 24 `docs/audits/l5-calepinage/lot24/defauts-etat-reel.md` l.76-86 (ACAL942 (c)), l.161-166 (ACAL2013 (c)),
l.167-171 (ACAL2020 (c)).

---

## f742145f5 — ACAL942 : « il manque le calcul » tant qu'aucune simulation n'est déposée — **ok**

- Changement : `services/documents/__init__.py::inventaire_des_documents` — `a_resultat = bool(_hash_de_simulation(resultat_brut))`
  au lieu de « dict non vide ». Même règle que `services/rapport/__init__.py::resultat_du_rapport` l.248-261 (lue : refus
  `SANS_RESULTAT` sans `hash_entree`). Le dépôt réel écrit bien `resultat['simulation']['hash_entree']`
  (`services/simulation.py` l.1712-1713, lu). Exception pompage conservée (`pompage = a_conception and est_pompage(...)`).
- Conforme à (c) de `defauts-etat-reel.md` l.83 (« faire dépendre `a_resultat` d'un résultat SIMULÉ ») ; la lane a pris
  l'empreinte plutôt que `simule` : cohérent avec ACAL111 et le rapport d'étude.
- Appelant de production : `views/documents.py::documents` l.225-233 (`self.get_object()` borné société → `inventaire_des_documents`).
- Isolation : inchangée ; `test_calx321…::EndpointDocumentsEnBaseTest::test_une_autre_societe_est_introuvable` (404) existe.
- Forme servie contre `contract_samples/calepinage_documents.json::exemple_sans_calcul` : même motif (« Conception enregistrée —
  il manque le calcul… ») et `manque[0].champ = 'resultat'` (lu par `python -c json.load`). Contrat non touché.
- Test rouge sans le correctif (lecture) : `test_resultat_non_vide_sans_simulation_dit_il_manque_le_calcul`
  (`resultat={'entree_electrique': {...}}` non vide ⇒ sur main `base_ok` vrai, `document_asbuilt` disponible ⇒ `assertFalse`
  échoue) ; `test_route_resultat_non_simule_dit_il_manque_le_calcul` (fixture `resultat={'prix_achat_absent': True}` non
  vide ⇒ même raisonnement) : discriminants.
- Jeux d'essai modifiés (`_SIMULATION_DEPOSEE` dans `test_acal_inventaire_vrai.py`, empreinte ajoutée à
  `FauxResultatCoute` dans `test_calx321…`) : **pas un test affaibli**. Les deux essais d'`inventaire_vrai` portent sur le
  motif PROPRE à une carte (chaînage absent ; grammaire `solarAccess.values[]` d'ACAL1615) ; sur main ils passaient avec
  un résultat non simulé, c'est-à-dire précisément l'état que (c) déclare fautif (« `plan_cablage` / `rapport_ombrage`
  disent un autre motif »). L'empreinte remet ces essais dans l'état où leur motif propre doit parler ; leurs assertions
  sont inchangées. `FauxResultatCoute` garde son objet (refus d'étanchéité `prix_achat`, levé avant le contrôle d'empreinte,
  `rapport/__init__.py` l.257).
- Autres modules de test qui lisent l'inventaire, relus : `test_calx322_versions_document` (RESULTAT = `calepinage_resultat.json::exemple`,
  porte `simulation.hash_entree = 'abab…'`, lu), `test_acal_remise_document` (`calepinage_simule_reel`) : non cassés par lecture.
- Question « privé à tort ? » : OUI au sens strict — les routes `plan-cablage.pdf/` (lit `electrique.affectation` du servi),
  `export-projet.json/` (`export_projet.py::resultat_servi` = `resultat_calepinage`), `document-asbuilt.pdf/` (« ne refuse
  jamais ») et `rapport-ombrage.pdf/` (`rapport_ombrage.py` l.199-221 : refuse seulement sans conception, sans matrice 12×24
  ou températures illisibles) se rendent SANS simulation ; la carte les dit désormais « il manque le calcul ». Mais c'est
  exactement ce que demande (c) et le texte du plan (« la base = conception ET résultat de calcul », `MANQUE_RESULTAT`
  « Résultat de calcul enregistré (simulation) »). Aucune carte « liste de matériel » dans cet inventaire (10 codes lus :
  rapport_etude … pertes_en_postes) ; l'inventaire des sorties (`sorties/`, CAL175) n'est pas touché. → pas une
  constatation contre la tâche ; décision produit notée en FACULTATIF.
- À VOIR À L'ÉCRAN : Enregistrer sans simuler, ouvrir Documents : les 10 cartes disent « Conception enregistrée — il manque
  le calcul… » (aucune « prête », ni câblage ni ombrage) ; puis simuler : schéma et ombrage redeviennent disponibles.

## 465610881 — ACAL2013 : cause et geste des lignes de chaîne sans chaîne — **partiel**

- Changement : `services/pret_a_envoyer.py::pourquoi_sans_chaine` (cause lue : `resolu['absents']` → `conception.manquantes`
  → alerte « aucun module posé » quand `conception.resultat is None`) et `_sans_chaine` ; branché dans
  `controles_electriques` (l.736-743). Ordre demandé respecté. Cause par lecture seulement : vrai (aucune écriture, aucun calcul neuf).
- Appelant de production : `views/pret_a_envoyer.py` l.32 (`controles.controles_electriques`) et `pret_a_envoyer.py` l.1393
  (`PRODUCTEURS_ELECTRIQUE`) ; `parcours_guide.py` l.177-196 le relit aussi.
- Isolation : `absents` vient de `electrique.resoudre_materiel` (`get_produit_scoped(company, …)`), inchangé.
- Test rouge sans le correctif (lecture) : `test_sans_chaine_les_trois_lignes_disent_la_cause` — sans le correctif
  `cause == ''` ⇒ `assertEqual((cause, geste), …)` échoue. Il passe par `controles_electriques` (fonction de production),
  `_rapport` doublé.
- D-ACAL-228 : « Fiche technique incomplète — onduleur : tension DC maximale (Vmax) » nomme le champ ; les textes d'`absents`
  sont ceux déjà servis sur la ligne « Matériel électrique désigné » (`pret_a_envoyer.py` l.713-724). Aucun nom technique neuf.
- **Constat 1 (justesse, tâche « cause, geste et un lien ») — rien de neuf à l'écran pour le lien, la cause est cachée.**
  `frontend/src/features/calepinage/commun/GroupesPretAEnvoyer.jsx::Ligne` l.224/246 et `::LigneCourte` l.324/335 :
  le bouton « Régler » (le lien vers `cible`) n'existe que pour `a_regler`/`bloquant` ; les trois lignes sont `info`.
  `::Pourquoi` l.141-146 montre `cause` et `geste` pour tout état ≠ `ok`, donc DANS la bulle « ? » seulement ; et
  `estVisible` l.259 range ces lignes `info` dans le repli (« Autres contrôles » / « N pour information »). Le `cible`
  CIBLE_MATERIEL servi n'est lu par aucun écran pour un état `info`.
- **Constat 2 (justesse) — « aucun module posé » : mauvais lien, phrase du noyau au lieu de la phrase décidée.**
  `pret_a_envoyer.py::pourquoi_sans_chaine` l.448-451 rend `cible=None` ⇒ `_elec` met la cible par défaut
  (étape Électrique, onglet Schéma, l.286-288) alors que le geste est « Poser les panneaux » et que `CIBLE_PANNEAUX`
  existe (`pret_a_envoyer.py` l.965). Le jumeau `services/sans_chaine.py::MOTIF_RIEN_A_RACCORDER` (D-ACAL-169 : « Aucun
  panneau posé sur ce calepinage : il n'y a rien à raccorder. Posez les panneaux à l'étape Panneaux… ») n'est pas
  réutilisé : la ligne sert le texte brut du noyau « Aucun module posé : il n'y a rien à chaîner » (`chaines.py` l.1040/1057).
- **Constat 3 (justesse, préexistant, désormais répété sur 3 lignes de plus) — texte faux atteignable.**
  `services/equipements.py::_produit_actif` l.200-208 → `stock/selectors.py::produits_par_type_fiche_qs` l.3666-3675 filtre
  `fiche_technique__type_fiche='onduleur'`. Or le moteur choisit l'onduleur par son NOM
  (`ventes/domain/resolution_catalogue.py::vivier` l.157-169 : `classer_produit(nom)`, jamais `type_fiche`) et
  `type_fiche` vaut `''` par défaut « sur les fiches existantes » (`stock/models_fiche_technique.py` l.165-191). Un
  onduleur actif dont la fiche n'est pas typée « onduleur » (ou sans fiche) est donc dit « L'onduleur de la conception
  (…) est introuvable ou archivé dans le catalogue » (`equipements.py` l.248-252) : faux (il existe, actif). La vraie
  cause est la fiche non typée / incomplète. Atteignabilité établie par lecture, non observée sur données.
- Constat 4 (mineur, lecture) : `absents` reçoit aussi les avertissements NON bloquants de la conception
  (« …(le module posé sert en attendant) », `equipements.py` l.252) ; s'il en existe un et que la vraie cause est une
  fiche incomplète, `pourquoi_sans_chaine` dit l'avertissement et « Choisir le module et l'onduleur ». Même priorité que
  la ligne matériel existante (l.713), donc cohérent avec elle, mais la cause dite peut ne pas être celle qui empêche le chaînage.
- À VOIR À L'ÉCRAN : calepinage sans onduleur désigné ni conception : « Prêt à envoyer ? » → ouvrir le repli, cliquer
  le « ? » de « Tension des chaînes par grand froid » : la cause et « Choisir le module et l'onduleur » doivent y être ;
  constater qu'aucun « Régler » n'est offert sur ces trois lignes.

## d254ee2ca — ACAL2020 : « selon votre relevé » — **ok (serveur), persistance partielle à voir**

- Changement : `services/consommation.py::_selon_le_releve` (supposition `consommation_du_releve` ET
  `entrees_utilisees.conso_mensuelle_kwh.source == 'calepinage'`) ; `AVIS_CONSO_DU_RELEVE` remplace la phrase du chemin
  lead dans `_depuis_la_conception`. Tuple de `_consommation_de_la_conception` passé à 5 ; les deux lecteurs
  (`document_avec_conso_de_la_conception` l.1403-1411 indexe `lu[0]`, `lu[3]` ; `_depuis_lead` l.1418-1420) et les doubles
  de test à 4 éléments (`lu[:4]`, `len(lu) > 4`) restent compatibles (grep des appelants joué).
- Affirmée à tort ? NON par lecture : les deux marques ne sont posées ENSEMBLE que par
  `ventes/conception/consommation_imposee.py::dire` l.119-135, et seulement quand `imposee['source'] == 'releve'`
  (relevé collé au calepinage). Le contrat `ventes/contract_samples/conception_lead.json` sert `suppositions` et
  `entrees_utilisees` au premier niveau (lu), là où `_selon_le_releve` les lit. Texte d'écran interne (atelier), aucun PDF client.
- Où la tâche la demande : plan l.1936, clause « Persistance : … la conception relue porte « selon votre relevé » » ;
  (c) : « là où la conception relue dit sa source de consommation (serveur `consommation.py` + l'écran qui la lit) ».
  Y est-elle : servie dans `avertissements` de `POST consommation/proposer/` (source `lead`) ; écran :
  `apps/web/src/scripts/roofPro11/consumption.ts` l.765 (`avisEl.textContent = [… rep.avertissements]`) via le bouton
  « Reprendre du lead » l.837/874-875. Elle n'est PAS relue à la réouverture (le texte n'existe qu'après le geste ;
  aucun lecteur de `source.origine == 'conception'` à l'écran). « Relire / rouvrir ⇒ identique » n'est donc tenu que si
  l'on relance « Reprendre du lead ».
- Appelant de production : `views/consommation.py` l.115-143 (`get_object()` borné société, `company=request.user.company`)
  → `proposer` → `_depuis_lead` (`consommation.py` l.1531) → `_depuis_la_conception`.
- Test rouge sans le correctif (lecture) : `test_acal2020_conception_du_releve_dit_selon_votre_releve` — la chaîne
  « selon votre relevé » n'existait nulle part (`defauts-etat-reel.md` l.168, grep joué par l'orchestrateur) ⇒ `assertIn`
  échoue ; le contre-essai (source `lead`) protège contre une affirmation sur la seule supposition.
- À VOIR À L'ÉCRAN : coller un relevé au calepinage, laisser la conception se relancer (niveau 15), cliquer « Reprendre
  du lead » : la phrase dit « …(version N), selon votre relevé… » ; fermer/rouvrir : la phrase n'est plus là.

---

## FACULTATIF

- ACAL942 : la carte « Plan de câblage » (schéma électrique) et l'export JSON se rendent sans simulation mais sont
  désormais refusés par la carte ; décision conforme à (c), à confirmer au rejeu si le schéma avant simulation est voulu.
- ACAL2020 (non vérifié) : la conception est celle du LEAD (`devis_retenu.py::_lire_conception` l.98-112) ; si un lead a
  deux calepinages, le second lirait « selon votre relevé » pour un relevé collé au premier. Vrai sur l'origine des kWh,
  trompeur sur « votre ». Non lu jusqu'à l'appelant de `imposer(..., calepinage_id)`.
- `NON_EVALUEE_SANS_CHAINE` sert seulement deux des trois lignes (le courant garde un littéral « Non évalué ») : style.

## NON VÉRIFIÉ

- Aucun test Django joué (Django absent). Aucun écran. Les constats 3 et 4 d'ACAL2013 sont atteignables par lecture,
  non observés sur données.

A REPRENDRE:
1. `backend/django_core/apps/calepinage/services/pret_a_envoyer.py:446-451` (`pourquoi_sans_chaine`, branche « aucun module posé ») : servir `services/sans_chaine.py::MOTIF_RIEN_A_RACCORDER` (D-ACAL-169) et `cible=CIBLE_PANNEAUX`, pas le texte brut du noyau avec le lien par défaut vers Électrique/Schéma ; ajouter le cas au test `test_sans_chaine_les_trois_lignes_disent_la_cause`.
2. `frontend/src/features/calepinage/commun/GroupesPretAEnvoyer.jsx:224,246,324,335` : la tâche demande « un lien » ; sur une ligne `info` qui sert `cause` + `geste` + `cible`, rien ne l'offre (seule la bulle « ? » du repli montre cause et geste). Soit offrir le « Régler » vers la `cible` servie sur ces lignes, soit amender le texte de la tâche (le lien reste porté par la ligne « Matériel électrique désigné »), au choix de l'orchestrateur.
3. `backend/django_core/apps/calepinage/services/equipements.py:200-208,248-252` (préexistant, désormais répété sur les trois lignes) : `_produit_actif` exige `type_fiche='onduleur'` alors que le moteur choisit l'onduleur par son nom (`ventes/domain/resolution_catalogue.py:157-169`) ⇒ « introuvable ou archivé » dit d'un produit actif à fiche non typée. Dire la vraie cause (fiche non typée/incomplète) ou relire le produit comme `resoudre_materiel` (`get_produit_scoped`) ; tâche neuve acceptable.
