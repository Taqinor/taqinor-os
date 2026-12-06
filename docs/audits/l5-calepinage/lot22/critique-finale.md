# Critique finale du lot 22 (lecture seule) — état gelé `9ae40a02f`

Jugé : `git diff origin/main...9ae40a02f` (base `afc96b714`, 574 commits, 582 fichiers, +31703 / −1893), lu par
`git show 9ae40a02f:<chemin>`. Aucun fichier du produit modifié. Aucun test Django lancé (Django absent du poste) ;
aucun `vitest` lancé ; seuls des harnais Python purs ont tourné (parcours des JSON de référence, croisement des
tâches cochées). Tout ce qui suit est appuyé sur une commande de cette séance ; ce qui ne l'est pas est dit en (e).

## (a) BLOQUANTS

Aucun défaut bloquant NOUVEAU trouvé par cette lecture (fuite entre sociétés, prix d'achat ou marge dans une sortie
client, statut changé par le moteur de devis, chiffre d'un devis envoyé qui bouge, perte de données) dans ce qui a été
lu. Les points ouverts sont en (b).

## (b) À REPRENDRE AVANT FUSION

1. **CI de `9ae40a02f` rouge sur `backend-tests-shard (0)`** (5 tests, déjà confiés à une lane ; non rejugés ici, rien
   vu d'autre que la liste connue). Le commit gelé n'est pas fusionnable tel quel tant que ce lot de tests n'est pas vert.
2. **`ce51d7ed6` — l'oracle d'ACAL1010 réimplémente le lecteur du produit.**
   `backend/django_core/apps/calepinage/tests/test_acal_verdict_unique.py:550` (`etude_imprimee_du_devis`) relit
   lui-même `etude_horaire(_sans).annuel.production_kwh` / `economie_<option>_mad` au lieu d'appeler le lecteur du
   document. Preuve : `git show 9ae40a02f:…/test_acal_verdict_unique.py | sed -n '550,566p'` (le corps reconstruit la
   règle « saisie devant le bloc » à la main). Le test peut rester vert alors que le PDF imprime autre chose. À faire :
   lire `apps.ventes.selectors_calepinage.production_imprimee_du_devis` (et un sélecteur public pour l'économie).
   Déjà relevé par `critique-plis-finaux.md` ; une reprise existe APRÈS le commit gelé (`12e5b7ae7`), non jugée ici.
3. **`c77b1da1d` — message faux sur le site public pour un toit incliné.**
   `apps/web/src/scripts/roofToolShared.ts:31` pose `INVITE_CHAMP_SURFACE_REFUSEE`
   (`apps/web/src/lib/roof.ts:167`, « Tracé de plus de … ha : redessinez le toit ou saisissez la surface ») aussi quand
   c'est la PENTE qui fait dépasser la borne (l'infobulle, elle, dit vrai : `MOTIF_SURFACE_INCLINEE_REFUSEE`,
   `roof.ts:170`). Preuve : `git show 9ae40a02f:apps/web/src/scripts/roofToolShared.ts | sed -n '20,40p'`. Gravité
   faible (tracé proche de la borne) mais texte faux vu du visiteur. Déjà relevé ; reprises après le commit gelé
   (`e8945a7e7`, `451573a9a`), non jugées ici.
4. **`05c03214d` — fichier de référence dont le TEXTE change de chiffres sans décision écrite (D-ACAL-242).**
   `backend/django_core/apps/ventes/contract_samples/etude_horaire.json:364, 377, 489, 502, 667, 680` : les six
   avertissements du couple module / onduleur perdent le nombre de l'Isc cumulé et gagnent la configuration supposée
   (compte de panneaux, chaînes, froid et chaleur de dimensionnement). Cause dans le code : `0170ba5ef`
   (`apps/ventes/compatibilites.py::_annonce_de_l_hypothese`). Preuve : `verification-references-lot22.md` dernière
   ligne (`CHIFFRES SANS DECISION`), et aucune mention d'`etude_horaire.json` dans les décisions à `9ae40a02f`
   (`git grep etude_horaire.json 9ae40a02f -- docs/audits/l5-calepinage/lot22 docs/decisions`). Portée : texte d'écran
   interne — aucun lecteur de `avertissements` dans `quote_engine/`
   (`git grep … -- apps/ventes/horaire apps/ventes/quote_engine apps/ventes/views` : seuls `views/devis.py:725-727`,
   `views/devis_edition.py:337`, `horaire/base.py:71`). À faire : une ligne de décision écrite, pas de code. Le
   « compte de panneaux » de la phrase n'a pas été recalculé ici.

## (c) À REPORTER AU LOT 23

1. **Code de tâche dans un motif réécrit par le lot (D-ACAL-228).**
   `backend/django_core/apps/calepinage/services/coffrets.py:396` : « … chaque départ porte son propre organe
   (CALX210) … ». Le code existait sur `origin/main` (même ligne) ; `1a892e5f5` a réécrit la phrase (« OMIS » → « non
   calculé ») sans l'ôter. Preuve : `git grep -n "CALX210)" 9ae40a02f -- …/coffrets.py` et idem sur `origin/main`.
   Seule occurrence trouvée par le balayage des 10 434 lignes ajoutées hors tests.
2. **Effet croisé à connaître : la garde « résultat à relancer » déplace des empreintes de livrables.**
   `apps/calepinage/services/electrique.py:1621-1626` (`_simulation_servie`) vide les blocs servis et pose
   `simulation_perimee` quand `simulation.py::motif_resultat_a_relancer` répond (période météo partielle, chaleur du
   sol / ombrière non comptée). Cette garde n'est PAS sous la porte `textes_tels_que_ranges()` :
   `empreinte_livrable.py::_simulation_servie` hache `simulation_perimee` et `blocs`, donc l'empreinte d'un livrable
   déjà figé sur un tel ancien résultat change (voulu : le résultat est périmé), contrairement aux mentions de chaleur
   « en clair », qui, elles, ne déplacent rien. À dire dans la note de mise en service ; pas un défaut.
3. **`f2f3dd630`** — documentation des repères e2e (déjà relevé, documentation seule ; `6ef0c6caf` après le gel, non jugé).
4. `apps/ventes/compatibilites.py::verdict_panneau_onduleur` (`5b0b705c4`) : sans tension de démarrage sur la fiche,
   la borne basse jugée passe du défaut de marché au bas de plage MPPT. Ce verdict est aussi lu par la garde de
   resynchronisation et les compositions (`domain/composition.py:1165`, `composition_imposee.py:509`,
   `composition_residentielle.py:78`) : un couple peut changer de verdict pour un NOUVEAU devis. Jugé « électriquement
   juste » par `critique-compat-materiel.md` ; aucun rejeu chiffré sur le catalogue réel n'a été fait (ni par moi).

## (d) FACULTATIF

- Le verdict d'ACAL1924 (et des autres tâches tracées par `preuves-P*.md`) vit dans
  `verification-preuves-lot22-*.md`, pas dans un `verdicts-R*.md` : deux noms de fichier pour le même rôle.
- `_motif_quantile` (`chaine_pertes.py`) range le `commentaire` de `bankable` dans le résultat ; le rapport client lit
  bien une phrase à part (`rapport/synthese.py::_motif_client_du_quantile`), mais l'écran lit le texte rangé.

## Ce qui a été vérifié et tient (preuve dans la séance)

- **1. Fichiers de référence** — parcours JSON base → gel des 13 JSON changés : zéro valeur non textuelle changée.
  Changements non purement textuels, tous listés : `calepinage_resultat.json` clé ajoutée `devis_lie_reference` (×5,
  forme du contrat, `7dbdb7d5f`) et pourcentages écrits à la virgule (format seul, `7f3d6353c`) ;
  `calepinage_publication_electrique.json` clé ajoutée `exemple_refus_403` ; `toitureDesign.devis.boot.json` ordre de
  `api_builder_appels` ; `data/explications.json` une entrée insérée (106 → 107) ; `etude_horaire.json` (point b-4) ;
  goldens HTML : boussole `div` → `button`, bloc soleil ajouté, champ d'allée `type=number` → `type=text
  inputmode=decimal` ; `ToitureDesign.golden.test.jsx` un `waitFor` de plus.
- **2. Empreintes** — une seule porte : `empreinte_livrable.py::_simulation_servie` appelle
  `selectors.resultat_servi` sous `textes_tels_que_ranges()` ; `dire_les_mentions_de_chaleur` n'a qu'un point d'appel
  (`electrique.py`, sous la `ContextVar`). Les quatre appelants d'`empreinte_des_entrees`
  (`versions_document.py:202`, `pack_technique.py:287`, `reglementaire.py:474` et `:924`) passent par elle. La tâche
  Celery ajoutée (`tasks.py::_refus_de_la_pose`) lit `simulation_perimee_du_calepinage`, pas une empreinte de livrable.
- **3. Moteur de devis** — 8 fichiers touchés (`validite.py`, `builder.py`, `generate_devis_premium.py`,
  `residential/theme.py`, `residential/cover.py`, `ci/couverture.py`, `rib_devis_final.py`, `artefacts_rendu.py`) :
  aucun `.save(` / `.update(` / écriture de statut ajouté ; `builder.py` LIT le statut pour le drapeau
  `validite_prix_convenu` ; `validite.py::date_seule` est une lecture pure. Aucune ligne ajoutée ne contient
  `prix_achat`, ni de marge interne, ni un second chemin de PDF (balayage de `prod.diff`).
- **4 / 5. Frontières et sociétés** — imports inter-apps ajoutés tous par `selectors` / `services`
  (`apps.stock.selectors`, `apps.ventes.services`, `apps.calepinage.services.refus_simulation`) ; les requêtes
  ajoutées sont bornées à la société (`Devis.objects.filter(company=company, pk=devis_id)`, `get_produit_scoped`) ;
  aucun `company` lu dans le corps d'une requête.
- **7. Assertions retirées après `483e07a50`** (58 commits, 28 fichiers de test) — toutes relues : renommage
  (`test_calx188_batterie.py`, `nom_du_champ` → `_nom_du_champ`), texte suivi (`« south »` → `« Plein sud »`), ou
  remplacées par plus strict (`ReleveVisite.test.jsx` : égalité exacte sur deux états de la file ;
  `EtapeToit.test.jsx` : même compte 7 / 8 plus un second cas ; `test_calx300_section_pertes.py` : égalité sur la
  phrase entière et test du rapport sans consigne ; `test_acal_regle_de_copie.py` : phrase servie rendue, plus un
  `assertNotIn` ; `test_regles_calcul_rendu_origine.py` : bascule recalée sur le fuseau réel, avec assertion de
  l'écart au fuseau). Aucun affaiblissement de plus ; reste `ce51d7ed6` (point b-2).
- **8. Effets croisés** — `selectors.py::ombrage_servi` ne pose `calepinage.devis = devis` que si
  `calepinage.devis_id == devis.pk`, le calepinage venant d'une lecture bornée à la société ; `rapport/pompage.py` :
  notes de catalogue omises du PDF, réserve variateur en phrase client (le test anglais rouge est celui du shard 0).
  Les deux « à reprendre » de critiques antérieures sans commit de reprise nommé sont corrigés dans le code gelé :
  `simulation.py::_serie_de_chaine` recopie `service` et `motif_composantes` (l. 1003-1004) ;
  `zones.ts::moduleDuPan` résout par `moduleEffectifDuPan(…, ctx.modulesDuDocument, …)` (l. 1193).
- **9. Tâches cochées** — 85 lignes `[x]` ajoutées (84 nouvelles ; ACAL707 déjà cochée, amendée sous D-ACAL-229) :
  85 / 85 figurent dans une étape `PASS` avec trace d'un `2026-12-0*-*.results.json`, aucune en `couvre_avec_ecart`.
  Échantillon de 8 (graine fixe) : ACAL1438, ACAL1550, ACAL1292, ACAL840, ACAL2048, ACAL1512 « sans réserve »
  (`verdicts-R73`, `R76`, `R41-R83`, `R56`, `R69`, `R76`) ; ACAL1432 « avec test nommé » (`verdicts-R42-R48-R61`) ;
  ACAL1924 « sans réserve » (`verification-preuves-lot22-b.md:31`, trace `preuves-P3.md`). Chaque trace citée dit
  « PROUVEE » pour CETTE tâche, avec deux nuances écrites dans la trace : ACAL840 (lecture de photo simulée par
  interception réseau) et ACAL2048 (une clause du « Then » hors « fini quand » non jouée, couverte par un test nommé au
  verdict). Les deux défauts hors clauses notés par `verdicts-R56.md` ont des commits de reprise
  avant le gel (`3c191f904`, `aec18f68b`, `74ec38028`).

## (e) NON COUVERT

- Aucun test exécuté : ni Django, ni `vitest`. Aucun PDF rendu, aucun écran ouvert, aucune égalité d'empreinte
  rejouée de bout en bout. Les verdicts « tient » ci-dessus sont des lectures de code.
- **Chiffres vus du client non relus** : `apps/web/src` (site public, hors les deux fichiers cités), tout
  `frontend/src/features/calepinage` (134 fichiers), `rapport/annexe_hypotheses.py`, `rapport/electrique.py`,
  `rapport/consommation.py`, `rapport/autoconsommation.py`, `rapport/champs_lisibles.py`,
  `core/electrique/schema.py`, `services/pret_a_envoyer.py`, `ventes/domain/creation_calepinage.py`, les vues.
  Je ne peux donc PAS affirmer qu'aucun chiffre de la page publique ou de la page client n'a bougé.
- Les sites de hachage autres que l'empreinte de livrable (`ventes/domain/comparaison_pose.py`,
  `apercu_resynchro.py`, `ventes/tasks.py`, `residential/renderer.py`, `selectors_listes.py`,
  `electrical_service.py`) n'ont pas été ouverts un à un.
- `etapes/batterie.py` (`eec8df8ce`) : repris du verdict de `critique-plis-finaux.md`, pas relu.
- Les reprises des 25 commits « à reprendre » des critiques antérieures : un commit de reprise est retrouvé par son
  objet pour 18 d'entre eux, le code est vérifié pour 3 (`5efb67253`, `085c6a2f6`, `9632b2283`) ; le contenu des
  autres reprises n'a pas été rejugé (dont `0243dd550`, pour lequel `a04bbf188` semble la reprise, non lue). Les quatre défauts de `critique-plis-0612.md` : état non vérifié.
- Refus en mots (D-ACAL-228) : balayage par motif des lignes ajoutées, pas une lecture de chaque phrase.
- `apps/ventes/selectors_calepinage.py::economie_imprimee_du_devis` : absent du commit gelé, non jugé (consigne).
- Tout commit postérieur à `9ae40a02f` (dont le pli `reprise-finale`) : non jugé.

VERDICT: A REPRENDRE: shard 0 rouge (5 tests, lane en cours) ; ce51d7ed6 (oracle ACAL1010) ; c77b1da1d (message faux, toit incliné) ; décision écrite pour etude_horaire.json (05c03214d)
