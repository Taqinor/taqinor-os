# Rapport final de la session serveur — lot « finir la liste des leads »

Branche `l5-crm-fiche/liste-fin-serveur`, partie de `origin/main` (47fd109476). Tête du code : le commit qui porte ce rapport (correctif de la CI de la PR 1817 compris). Aucune PR ouverte par cette session, aucune migration, rien dans `frontend/`.
Chemins des tests : sous `backend/django_core/apps/crm/`.

## Noms servis (pour la session écran)

- **Compteurs** : `GET /api/django/crm/leads/compteurs/` (et `/api/v1/…`), droit `crm_voir`, non paginée.
  Paramètres facultatifs : `owner`, `entite` (entiers de 1 à 2^63-1), `canal`, `type_installation`, `ville`, `stage`,
  `source`, `archived` (`all`, `only`, sinon actifs). Réponse : `total`, `par_etape`, `archives`, `perdus`, `opposes`,
  `fiches_masquees`, `sans_responsable`, `en_retard`, `aujourdhui`. Contrat : `contract_samples/lead_compteurs.json`.
  **`fiches_masquees`** = le « N » de « N fiches masquées » de la vue par défaut (« À traiter », perdus masqués) :
  les fiches, sous les filtres de la demande, qui sont archivées, Froid, Signé, perdues ou « ne plus contacter » —
  chacune comptée UNE fois, quel que soit `archived`. L'écran l'affiche tel quel, sans additionner ni soustraire
  (plus besoin des deux lectures `stage=`). Hors de la vue par défaut (perdus affichés, `vue` vide), ce nombre
  n'est PAS le bon : garder le calcul de l'écran.
  `en_retard` / `aujourdhui` comptent les RAPPELS (`relance_date`), pas les groupes de l'écran : ne pas les afficher
  comme nombres des groupes « En retard » / « Aujourd'hui ».
- **Dernier contact** : champ `dernier_contact_le` sur chaque ligne de la liste (et de `relances/`, `sla-breach/`) :
  date ISO ou `null`. Absent de la fiche seule. Pas de `?ordering=` pour lui : tri dans le navigateur.
- **Ordre d'urgence** : `GET /api/django/crm/leads/?ordering=urgence`. Sans ce paramètre, rien ne change.
  Jeu partagé : `golden/liste_urgence.json` (`instant`, `leads`, `ordre` = les noms dans l'ordre attendu).

## Preuves par tâche

### L5F-300 — 28524b1a6c (session précédente), 2141486ea4, f94e9f797b

- Règle citée : `scoring.py`, `_recency_score` — 12 / 10 / 7 / 3 / 1 points aux seuils 1, 7, 30, 90 jours depuis la
  dernière interaction, sinon la création. Décision du 31/12 : points gardés, phrase corrigée.
- Test qui fige les cinq paliers et les textes : `tests_cad133_score_comportement.py:198` (`PALIERS`), `:213`, `:224`.
- Point ouvert de l'orchestrateur (fiche créée ce matin) : `:236` → « Créé aujourd'hui, jamais contacté ».
  Cas voisin trouvé en le corrigeant : une note ou une modification n'est pas un échange → `:248`,
  « Dernière activité il y a 2 jours, jamais contacté ». **Cette troisième phrase n'a pas été décidée par Reda.**
- Captures : le texte seul change (48 fichiers au premier commit, 45 lignes au second), aucun nombre.
- Limite : « aujourd'hui » / « hier » / « il y a N jours » comptent des tranches de 24 h, comme les points, pas des
  jours de calendrier (un échange d'hier 23 h lu à 8 h dit « aujourd'hui »).

### L5F-299 — 3c6e6d6bdd

- Route revenue, nombres servis : `tests_yopsb13_lead_query_budget.py:187`, `:216` (portée du rôle), `:222` (droit).
- Bornes dans le schéma et refus propre : `:335` (hors bornes → 400 nommant le champ), `:343` (répété → 400),
  `:352` (`page` sans effet : la route n'est pas paginée, le schéma ne lui publie ni `page` ni `page_size`).
  `docs/openapi-schema.yml` régénéré.
- Budget : `:245` (même nombre de requêtes à 5 et 60 leads). `core.tests.test_action_permissions` rejoué vert.
- Rouge avant : 41 échecs avec les fichiers produit de `main`.
- « N fiches masquées affiche un nombre servi » et le test d'écran : à la session écran.

### L5F-301 — b0c9744a5e

- Contrôle dans la CI : `scripts/check_raisons_froid.py`, branché dans `scripts/ci_guards.py`.
- Rougit sur un libellé modifié d'un seul côté : `scripts/tests/test_check_raisons_froid.py:49` (serveur), `:53`
  (écran) ; exception nommée `plus_tard_date` : `:70`.

### L5F-302 — c187a668b4

- Test serveur : `tests.py:1523`. Caractérisation, pas d'état rouge. Le texte de l'écran : à la session écran.

### L5F-298 (serveur) — 8ec2e819ca

- Date pour un lead contacté, `null` sinon : `tests_mry20_tentatives.py:184`, `:181` ; note, ligne système, appel
  non joint : `:190` ; visite réalisée / annulée : `:197`, `:205`.
- Sans requête par ligne : `:240`. Budget de la page 1 inchangé : `tests_yopsb13_lead_query_budget.py:89`
  (plafond 15, non modifié).
- Rouge avant : 8 erreurs sur 8. Colonne et « Jamais » : à la session écran.

### L5F-311 — 4c80bda776

- La première page contient les plus urgentes : `tests_yopsb13_lead_query_budget.py:564`.
- Même ordre que l'écran : `:526` (deux instants : un mercredi, un lundi après week-end) compare l'ordre servi à une
  transcription Python de `groupesUrgence.js` / `sectionsUrgence.js` ; `:540` fige le jeu partagé.
  Le VRAI `sectionsUrgence`, lancé à la main avec node sur ce jeu, rend le même ordre (non rejoué en CI : l'image
  serveur n'a pas node). Pour le tenir en CI côté écran : un test `.test.mjs` qui lit
  `golden/liste_urgence.json`, fige l'horloge à `instant`, et attend `sectionsUrgence(leads)` = `ordre`.
- Budget : `:590` (même nombre à 20 et 45 leads, au plus 3 de plus que la liste par défaut : le seuil de retard).
- Autres tris inchangés : `:578`. Rouge avant : 4 échecs.
- L'ordre de l'écran ne dépend d'aucune donnée absente du serveur. À égalité complète, il dépend de l'ordre d'arrivée.
- Non fait : « la seule vue demandée » ; la durée d'ouverture avant / après (production interdite à cette session).

### L5F-312 (serveur) — 0e8a3803a7

- Règle : le jour bascule à minuit, heure du Maroc, par `core/dates.py:65` (`aujourd_hui_local`, fuseau
  `core/dates.py:48`). Lu par : la touche en retard `serializers_lead.py:1324` ; les rappels
  `cadence_selectors.py:596` (« aujourd'hui » `:614`, « en retard » `:604`) ; le seuil `controle_suivi.py:266`.
- Exception trouvée : l'état d'une activité planifiée lit `date.today()`, l'horloge du processus
  (`apps/records/serializers.py:119`), pas `aujourd_hui_local`. Non corrigé : fichier hors du CRM.
- Test à 23 h 30 et 00 h 30 UTC : `tests_crx26_timezone_casablanca.py:212` et `:223`. Caractérisation, pas d'état rouge.
- Cause probable de l'essai du 28/12 (non prouvée) : une base de fuseaux d'avant le décret place 23 h 21 UTC au
  lendemain, et tout ce qui était dû le jour même passe en retard (235 + 378 = 613).
- Le cadre vide et le calcul de l'écran : à la session écran.

### L5F-308 — 5bd7272599

- Fichier : `fiche_funnel.py` (`refus_lead_jamais_contacte`, ligne 695) — fichier de la fiche, pas un bloc `cadence_*`.
- Message clair, rattaché au champ `parc_raison`, avec les deux issues essayées : `tests_mry22_motif_obligatoire.py:60`.
- Le lot en masse : corrigé ensuite, voir « Corrections après le vérificateur ».

## Correctifs après la CI de la PR 1817 (tête 29f97a42c3)

- **`api-fuzz-pr (0)`, six constats « dernier_contact_le is a required property »** : le schéma exigeait la clé sur la
  fiche, la création, l'archivage, alors qu'elle n'est servie que par la liste. Corrigé côté schéma seulement
  (`serializers_lead.py`, `_CleDeListeFacultative`) : la clé reste décrite, elle n'est plus exigée. Ce qui est servi
  ne change pas : la fiche seule ne porte toujours pas la clé — **l'écran ne doit pas y lire « jamais »**.
  Test : `tests_mry20_tentatives.py:228` (`test_le_schema_n_exige_la_cle_nulle_part`), rouge avant, vert après.
  `check_openapi_schema.py --write` rejoué : l'instantané ne bouge pas (il ne liste pas les clés exigées).
  Non rejoué ici : le fuzz lui-même (pas de Docker sur ce poste).
- **`check_api_shapes` et `codemap_fingerprint --check`** : VERTS sur cette branche, rouges seulement sur la branche
  fusionnée (`l5-crm-fiche/liste-fin`). Ils se régénèrent donc là-bas, après la refusion :
  `python scripts/check_api_shapes.py --write` puis `python scripts/codemap_fingerprint.py --write`. Seul fichier ajouté
  hors rapport entre les deux branches : `frontend/src/pages/crm/leads/useCompteursLeads.js`. La cause exacte du
  retard de `docs/api-contracts.md` n'a pas été cherchée plus loin.
  La ligne de `docs/CODEMAP.md` pour ce lot (route des compteurs, tri, clé, garde) est écrite ici.
- **`check_frontend_query_params`** (`useCompteursLeads.js:90`, à la session écran) : les huit paramètres de
  `leads/compteurs` sont déclarés sur la vue (`tests_yopsb13_lead_query_budget.py:335` le tient).
- **`backend-tests`** : lots 0, 1, 2, 4, 5, 6, 7 verts sur 29f97a42c3 ; le 3 encore en cours à l'écriture. Les 122
  échecs et 14 erreurs des visites vus ici étaient donc, pour les lots finis, ce poste (MinIO absent).
- **`frontend-vitest` (1) et (2)** : `RelanceEtapeRow.cockpit_controle.test.jsx`, deux tests de date
  (« 23:30 UTC = le lendemain ») — fichier non touché par ce lot ; à la session écran ou à l'orchestrateur.

## Corrections après le vérificateur (PR 1817, tête ae736367fc)

- **L5F-299 — « N fiches masquées » sans nombre** : la route sert `fiches_masquees` (règle ci-dessus, dans
  `leads_selectors.compteurs_leads`). Même requête d'agrégats : aucune requête de plus
  (`tests_yopsb13_lead_query_budget.py:245`, budget rejoué vert). Une fiche perdue ET opposée compte une fois :
  `:197`. Contrat et schéma mis à jour. Rouge avant : 3 tests.
- **L5F-308 — refus en masse** (`POST crm/leads/bulk/`, `set_stage` vers Froid) : chaque fiche sautée porte la
  phrase d'une fiche seule dans `reason` et la clé ADDITIVE `champ: "parc_raison"` ; la réponse porte la clé
  ADDITIVE `erreurs: {"parc_raison": ["2 fiches n'ont encore jamais été contactées : elles ne peuvent pas passer
  au Froid pour cette raison. Notez d'abord un premier contact (appel, WhatsApp ou e-mail), ou choisissez une
  raison qui ne demande pas de contact : Faux numéro, Doublon ou Fiche de test."]}` (« 1 fiche n'a… » au
  singulier ; clé absente sans refus de ce genre). Test : `tests_mry22_motif_obligatoire.py:98`, rouge avant.
  Le refus « injoignable exige N appels tracés » garde son texte et reçoit aussi `champ`. Le texte de
  l'exception du moteur (« aucun parcage à 0 touche ») ne bouge pas : il n'est plus servi par cette route, et
  `tests_suivi_e19_parquer_au_froid` le lit encore. `docs/api-contracts.md` régénéré (une ligne : `erreurs`).
  Après les deux rouges de la CI à c2ce4eab0c (`FONCTION_MUR`, puis le gel `tests_services_split_golden`) : le
  corps de `apply_bulk_action` est IDENTIQUE à `origin/main`, son empreinte n'a pas changé. La mise en forme se
  fait après lui, dans `fiche_bulk.habiller_refus_du_froid`, appelée par la vue (`masse_export_views.py`,
  `LeadViewSet.bulk`), qui pose aussi la clé `erreurs`. Une fiche sautée est reconnue quand son motif est celui
  que le moteur rend pour elle (`_refus_parcage`), jamais par un texte recopié. Coût : une lecture des fiches
  sautées, puis le contrôle du moteur rejoué pour chacune — seulement sur un lot « mettre au Froid » qui a des
  refus. Même réponse, mêmes tests. Seule empreinte mise à jour : celle de la vue `LeadViewSet.bulk`
  (`golden/scission_crm/ast__views.py.json`), dont le corps porte l'appel ; aucune capture de réponse ne change.
- **L5F-300 — le mot « échange »** : un appel non joint n'est plus un échange (même règle que
  `dernier_contact_le`), et « Dernier échange … » n'est servi que si le dernier échange réel a bien l'âge annoncé.
  Sinon : « Dernière activité il y a N jours » (un échange plus ancien existe) ou « …, jamais contacté » (aucun).
  Points inchangés. Tests : `tests_cad133_score_comportement.py:274` (appel non joint seul) et `:287` (joint il y
  a 20 jours, non joint il y a 3 jours). Rouge avant pour les deux. Aucune requête de plus : même agrégat, même
  annotation, filtre changé ; les budgets de la liste et du PATCH rejoués verts. Aucune capture du gel ne change.
  Reste vrai : la proposition consultée, le questionnaire répondu et la préférence de contact posée comptent
  comme un échange pour cette phrase, pas pour la colonne « Dernier contact » (journal et visites seulement).
- **Demande du suivi** (851e27ba0e) : `lignes_retirees` et `apres` reconnues comme des étapes par le gel.
- Rejoué sur cette tête : 89 modules de tests du CRM qui touchent score, lot, compteurs ou mise au Froid, le gel,
  `apps.crm.tests`, `core.tests.test_action_permissions` — 2 046 tests verts (base sans migrations, Python 3.11).
  `flake8`, `lint-imports`, `check_api_shapes`, `check_openapi_schema`, `codemap_fingerprint --check` : verts.

## Diff exact de `apps/visites/selectors_delais.py`

```diff
@@ -290,10 +290,16 @@ def dernieres_visites_par_lead(company, lead_ids):
     requête. Lue par ``installations`` (« sans nouvelle depuis N jours »)."""
     from django.db.models import Max
 
-    from .models import VisiteTerrain
-    return dict(VisiteTerrain.objects
-                .filter(company=company, lead_id__in=list(lead_ids),
-                        date_realisee__isnull=False)
-                .exclude(statut=VisiteTerrain.Statut.ANNULEE)
+    return dict(visites_realisees(company)
+                .filter(lead_id__in=list(lead_ids))
                 .values('lead_id').annotate(d=Max('date_realisee'))
                 .values_list('lead_id', 'd'))
+
+
+def visites_realisees(company):
+    """Les visites techniques RÉALISÉES de ``company`` (``date_realisee``
+    posée, non annulée). Lue aussi par la liste des leads du CRM (L5F-298)."""
+    from .models import VisiteTerrain
+    return (VisiteTerrain.objects
+            .filter(company=company, date_realisee__isnull=False)
+            .exclude(statut=VisiteTerrain.Statut.ANNULEE))
```

## Ce qui a tourné (tête f94e9f797b, Python 3.11, base migrée complète, sans MinIO)

- `apps.crm` + `core.tests.test_action_permissions` : 6 451 tests, 6 échecs — les six mêmes que sur `origin/main`
  (pièces jointes et PDF : `tests_vx111_note_attachment` ×3, `tests_cad101_piece_recue`, `tests_devis_preview` ×2).
- `apps.visites` : 717 tests, 122 échecs et 14 erreurs. Les 122 : MinIO absent (connexion refusée au port 9000) ;
  même liste sur `origin/main` et sur la branche, mesurée sur une base sans migrations. Les 14 erreurs : clé
  étrangère de `audit_auditlog` vers un type de contenu, propre à ce poste ; non comparées à `main`.
- `flake8`, `lint-imports` (22 contrats), `check_openapi_schema`, `check_api_shapes`, `check_binaires_image`,
  `codemap_fingerprint --check`, aucun marqueur de conflit : verts.
- Les deux jeux de gardes (`ci_guards.py`) : rouges attendus ci-dessous ; deux tests de scripts rouges aussi sur
  `main` propre ici (`test_ci_guards` ×2, `test_nightly_qa_scripts` faute de `pwsh`).

## Gardes rouges attendues

- `check_routes_appelees` (et son test `test_depot_vert`) : la route des compteurs sans appelant, jusqu'à l'écran.
- `check_forme_code` (GARDE_NEUVE) : une tâche cochée par la PR doit citer `scripts/check_raisons_froid.py`.
- `check_test_placement` : une tâche cochée doit citer `scripts/tests/test_check_raisons_froid.py` avec
  « Nouveau fichier car : ».

## Non vérifié

- Les visites avec MinIO, et tout test marqué `pdf` ou `slow` : la CI de la PR 1817 fait foi.
- L'heure que Postgres donne à une touche (`AT TIME ZONE 'Africa/Casablanca'`, utilisée par le tri) dépend de la base
  de fuseaux de Postgres, pas du paquet `tzdata` épinglé : non contrôlé sur l'ERP d'essai ni en production.
- Le fuseau du processus en production pour `date.today()` (activités planifiées).
- La durée d'ouverture de la liste en production, avant et après.
