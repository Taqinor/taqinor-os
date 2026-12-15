# Critique — origin/lot25/liste-devis-3 (3b0c3ced1, 58ba73ffe) : la ligne du calepinage lue une fois par lecture

Lecture seule. `git log --oneline origin/lot24/liste-devis-2..origin/lot25/liste-devis-3` → 58ba73ffe, 3b0c3ced1.
`git diff --stat` : `calepinage/selectors.py` +126/-?, `calepinage/selectors_devis.py` +16, `tests/test_calx390_budgets_requetes.py` +164
(58ba73ffe = test seul, +33). Arbre de la branche extrait par `git archive` dans le scratchpad ; Django absent de l'hôte
pour le projet (pas de base) : AUCUN test exécuté, les tests (a)-(d) et le test de l'empreinte ne sont PAS vérifiés verts.
Copie de modèle lue dans Django 5.1.15 installé localement (`db/models/base.py::Model.__reduce__/__getstate__`, l. 608-628) ;
le projet épingle Django 5.2.19 (`requirements.txt`), même mécanique.

## 1. Isolation multi-société et filtres — ok
- Clé : `selectors.py::_societe` = `str(getattr(company, 'pk', company))` → objet ou identifiant donnent la même clé
  (`_cle_ligne`, l. ~539-543 ; clé `devis` l. ~823). `company is None` sort AVANT toute mémoire
  (`calepinage_detail` l. 452, `calepinage_du_devis` l. 816).
- Toute ligne rangée vient d'une requête bornée société + actif : `calepinage_detail` (actifs) → `calepinages_actifs(company)`
  = `filter(company=company, archive_le__isnull=True)` (l. 431-439) ; `_calepinage_du_devis_en_base` → `calepinages_actifs(company)`
  (l. 843) ou `variante.calepinage` avec `calepinage__in=calepinages_actifs(company)` (`_variante_du_devis`, l. ~870).
- Coup au but croisé : `calepinage_detail` ne prend une ligne rangée par `calepinage_du_devis` que sous la même clé
  `(société, pk)` et si `archive_le is None` (l. 459-462) = exactement le filtre `actifs`. `inclure_archives=True` ne lit ni
  n'écrit la mémoire (l. 454). Le périmètre du rôle (`calepinages_visibles`) n'est pas mémorisé (aucun appel touché).
- Test (c) le garde : `calepinage_detail(pivot.pk, self.autre)` doit faire 1 requête et rendre `None` après lecture pour `company`.

## 2. JSON partagé — ok (aucune écriture en place trouvée)
- Ce qui change : seules les RELECTURES internes d'un même bloc partagent désormais `resultat` / `roof_layout` (avant : un
  décodage par relecture). L'instance passée par un appelant extérieur à `resultat_servi` n'est pas en mémoire ; dans
  `productible_pose_servi` elle l'est (copie de `calepinage_du_devis`).
- Lu : `electrique.py::conception_du_calepinage` copie l'entrée (`dict(entree_stockee(...))`, l. 1365 ; `entree_stockee`
  rend `dict(entree)`, l. 512-518) ; `_simulation_servie` sert des `copy.deepcopy` des blocs (l. 1633-1636) et
  `dire_les_mentions_de_chaleur` ne touche que ces copies ; `resultat_calepinage` construit `pose`, `electrique`, `messages`
  neufs (l. 1745-1990). Grep des écritures en place (`.pop(`, `.update(`, `setdefault`, `sort(`, `[..] =`) sur
  `document|donnees|resultat|roof_layout|blocs` dans `electrique.py`, `selectors.py`, `selectors_devis.py`,
  `ventes/selectors_calepinage.py`, `ventes/horaire/productible_pose.py`, `ventes/selectors_conception.py`,
  `ventes/conception/{porte_calepinage,service,moteur,entrees}.py` : seuls `electrique.py:1022/3005` (écrivain
  `modifier_resultat`, hors lecture), `selectors.py:1638` (dict local), `electrique.py:1367` (`donnees` = copie).
- Chaîne de l'empreinte (relit la ligne) : `porte_calepinage.py::_designations` fait `entree.pop('onduleur_produit')` mais sur
  `entree_stockee(...)` = COPIE (sans effet) ; `consommation_du_calepinage` lit `roof_layout['consumption']` sans écrire ;
  `service.py::_porteur`, `moteur.py::lead_du_calepinage`, `consommation_imposee.imposer` (copie du lead) : lecture.
- `creation.py::_sans_cles_privees` (lu par `_calepinage_lisible_pour_devis`) rend un dict neuf (l. 276-284).
- Copie de l'instance : `Model.__getstate__` copie `__dict__`, `_state` et `fields_cache` → attributs posés (mémo ACAL2012
  `devis_retenu.py::_lire_conception`, `setattr`) et relations chargées paresseusement restent propres à la copie ; la ligne
  rangée n'est jamais rendue telle quelle (`_servir_ligne` copie toujours).

## 3. Invalidation — ok
- `QuerySet.update()` sur Calepinage / Variante hors tests et migrations (grep) : `brouillon.py:92` (`_ecrire`),
  `creation.py:435` (`_marquer_l_adopte`), `layout.py:746` (`enregistrer_layout`), `lecture_liste.py:137` (`ranger_verdict`),
  `liens.py:312`, `releve.py:289/387-388` (`enregistrer_releve`), `dsr_provider.py:152` (`anonymiser_calepinage`). Tous des
  chemins d'ÉCRITURE ; aucun n'est atteint depuis `resultat_servi` / `productible_pose_servi`, seuls ouvreurs du bloc
  (`git grep lignes_lues_une_fois` hors tests : `selectors.py:1717`, `selectors_devis.py:127`). Un `update()` AVANT l'appel
  est relu : la mémoire naît vide à chaque appel le plus extérieur. Aucun `bulk_update` sur ces modèles.
- Effets de bord dans le bloc : `selectors_conception._perimee` → `receivers.mettre_en_file` = marqueur cache + `apply_async`
  (`receivers.py:82-128`) ; `service.py::conception_ou_calcul` : « jamais un calcul dans la requête ». L'écrivain du
  `resultat` passe par `save(update_fields=...)` (`services/resultat.py:95/108`) → `post_save` → mémoire vidée.
- Transaction annulée : le signal a déjà vidé → relecture en base (conservateur).
- Receveurs : connectés UNE fois à l'import du module (`dispatch_uid`, `weak=False`, expéditeur paresseux
  `'calepinage.Calepinage'` accepté par `ModelSignal._lazy_method`) ; hors bloc `oublier_lignes_lues` ne fait rien
  (`_LIGNES.get()` is None). Aucun modèle proxy de Calepinage (grep `proxy = True` : rien). La mémoire ne peut exister que si
  le module est importé, donc receveurs présents.

## 4. Fuite entre requêtes / tâches / fils — ok
`lignes_lues_une_fois` : `jeton = _LIGNES.set(...)` puis `try: yield finally: _LIGNES.reset(jeton)` (l. 507-511) ; branche
imbriquée `yield; return` sans état. Les deux ouvreurs font `with ...: return <dict>` (aucun générateur rendu). ContextVar :
par fil / par contexte. Test (c) : `assertIsNone(selectors._memoire())` après le bloc.

## 5. Contrôle de péremption — ok
`resultat_calepinage`, `_simulation_servie`, `selectors_conception._perimee/_empreinte_des_entrees` inchangés (diff : 3 fichiers,
aucun d'eux). Mêmes entrées : la ligne lue par l'empreinte est la même ligne (même société, même filtre), lue quelques ms plus
tôt dans le même appel au lieu d'être relue — seule différence : une écriture CONCURRENTE d'une autre requête entre deux
relectures d'un même appel n'est plus vue (lecture plus cohérente, pas moins stricte). Le test de 58ba73ffe compare le nombre
d'appels à `_empreinte_des_entrees` avec / sans mémoire et la réponse entière. « Aucun chiffre servi ne change » : vrai à la
lecture.

## 6. Tests — ok à la lecture, NON exécutés
- (a) rougit sans le correctif (0 requête exigée sur 5 relectures ; mutant `_memoire → None` exige ≥ 3× les chargements).
  Le mutant patche `_memoire`, pas `_LIGNES` : il désactive bien la lecture de la mémoire.
- (b) équivalence mémoire / sans mémoire sur 8 calepinages simulés ET non simulés ; ne rougit pas sans correctif (garde de
  non-régression, c'est son rôle) — c'est lui qui verrait une écriture en place du JSON.
- (c) rougirait si la clé perdait la société (le pivot serait servi à `autre`) ou si l'imbrication ne partageait pas.
- (d) rougirait sans receveurs (titre périmé, 0 requête). `creer_variante` → `CalepinageVariante.objects.create`
  (`variantes.py`) : déclenche le receveur de variante.
- Budgets figés : `assertNumQueries(<n>)` dans les tests qui touchent ces chemins (grep) = seulement des `assertNumQueries(0)`
  sans rapport (`test_calx406`, `test_ciq141`, `test_qjr144`, `test_regles_calcul_nouveaux_rendus`) ; le reste du dépôt borne
  par `assertMaxQueries` (`core/test_utils.py:43`, borne haute) : une BAISSE ne rougit rien. Aucun `assertEqual(len(...captured_queries), n)`
  sur ces chemins (grep).

## 7. Frontière — ok
Imports ajoutés à `calepinage/selectors.py` : `contextlib`, `contextvars`, `copy`, `django.db.models.signals` (git diff) ;
aucun `apps.ventes` au niveau module. L'import `apps.ventes.selectors.get_devis_by_pk` de `_calepinage_du_devis_en_base` est
antérieur (porte selectors). `import-linter` non lancé.

## Verdicts
1 ok · 2 ok · 3 ok · 4 ok · 5 ok · 6 ok (non exécuté) · 7 ok (linter non lancé). Aucun constat bloquant.

## Non couvert
Exécution des tests (pas de base) ; `lint-imports` ; mesure du gain ; lecture exhaustive de TOUT le code appelé par
`resultat_calepinage` (bordereau, câbles, tronçons…) pour une écriture en place indirecte (alias local puis écriture) : seul le
grep des motifs directs et les fonctions de la chaîne de l'empreinte ont été lus.

## FACULTATIF
- Gain pour la LISTE (ACAL866) : aucun appelant de production n'ouvre le bloc autour d'une boucle de devis (la docstring de
  `productible_pose_servi` l'invite, personne ne le fait) ; le gain est par appel (relectures de l'empreinte), non mesuré.
- La table `devis` dépend aussi de `Devis.superseded_by` et des variantes : une écriture d'un Devis dans le bloc ne vide pas
  la mémoire. Aucun écrivain de Devis dans ces lectures aujourd'hui.
- Celery en mode « eager » (dev / tests) : `mettre_en_file` exécuterait la relance DANS le bloc ; ses écritures de Calepinage
  passent par `save` (vidage) ; le test mocke `apply_async`.
- Les copies portent un attribut `_django_version` (posé par `Model.__setstate__`) et partagent `_prefetched_objects_cache`
  et les objets liés déjà chargés (`client`, `devis`) : sans effet dans une lecture pure.
- Société non enregistrée (`pk None`) ⇒ clé `'None'` commune ; Django 5 refuse déjà un filtre sur instance non enregistrée.

A REPRENDRE: AUCUN
