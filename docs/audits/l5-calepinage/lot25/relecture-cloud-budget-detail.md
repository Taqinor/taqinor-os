# Relecture adverse — origin/cloud/budget-detail

Tête relue : 69728f47ac · base : origin/dev-lot25 bdcd40f2b9 (base de fusion unique) · 15/12/2026
ATTENTION : pendant la relecture, `origin/cloud/budget-detail` a avancé à 69728f47ac. Les 3 commits ajoutés (922b581eaf docs, cbfe0cff99 test consommation, 69728f47ac tasks.py) ne sont PAS relus ici.
Commits relus :
- 4b0fadec7e : perf, le détail lit le lead et les réglages une fois.
- 64ed3d060e : refactor, `get_devis_by_pk(avec_signature)`.

## Exécuté
- `py_compile` sur selectors.py, consommation.py, views/calepinages.py et ventes/selectors.py : OK.
- `flake8 --max-line-length=120` sur les 4 fichiers : sortie 0. Le retrait de l'import `get_company_lead` dans `contexte_geographique` ne laisse aucun nom indéfini.
- Script hors dépôt, sans base (`scratchpad/scripts/memo_check.py`, `django.setup()`, `get_company_lead` simulé). Il vérifie :
  - hors détail : 2 appels = 2 lectures ;
  - dans `detail_lu_une_fois` : même instance pour (A, 7), lecture séparée pour la société B, la clé `'7'` vaut la clé `7`, l'appel ré-entrant reprend la même mémoire ;
  - après l'appel et après une exception : `_DETAIL.get()` vaut `None` ;
  - réglages : chaque appel reçoit une copie profonde (modifier p1 ne change pas p2) et une seule lecture est faite.
- Mutant (clé du lead sans `_societe(company)`) : le script montre que la société B reçoit le lead de A. Le script tranche donc, mais aucun test du dépôt ne le ferait (voir Facultatif). Fichier restauré.
- Non exécuté, faute de base Postgres : `test_calx390_budgets_requetes`. Les « 26 → 22 requêtes » du commit ne sont pas vérifiés ici.

## Mémoïsation : le détail sert-il les mêmes données ?
- Clé : `('lead', _societe(company), str(lead_id))` et `('parametres_calepinage', _societe(company))`. Chaque clé est donc par société.
  - `company is None` ou lead absent : appel direct, comme avant (`selectors.py::lead_lu`).
- Portée : un `ContextVar` posé par `detail_lu_une_fois` et remis à zéro dans `finally`. Seul `CalepinageViewSet.retrieve` l'ouvre (views/calepinages.py l.648).
  - Aucun cache partagé entre requêtes ni entre sociétés.
  - Hors du détail, la lecture est refaite à chaque appel, y compris dans les chemins qui écrivent (`_notifier_la_note`, suppositions, simulation).
- Valeur périmée : le détail est un GET pur. `parametres_de_societe` ne crée rien (docstring et code l.1548-1557). Aucun appelant de `lead_lu`, `_lead_objet` ou `_lire_lead` n'écrit sur le lead (grep de `lead.x =`, `setattr(lead`, `lead.save` : rien).
  - L'instance partagée (`copie=False`) reste sûre en lecture.
  - Les réglages sont servis en copie profonde, comme `lu_pour_la_page`.
- Données servies : la même fonction de lecture CRM (`get_company_lead(..., avec_corbeille=True)`) et le même `lire()` des réglages. Le contenu est donc identique à avant.
- Imports entre apps : `apps.crm.selectors` uniquement. consommation.py importe `..selectors` de sa propre app.

## Plafond de 25
- `test_calx390_budgets_requetes.py::test_le_detail_ne_grandit_pas_avec_versions_et_variantes` lit le plafond dans `docs/query-budgets.yml` (25, `enforced: true`, inchangé) et fait `assertLessEqual(a_25, budget)`.
  - Il rougirait à 26, si son banc emprunte bien les trois lectures du lead (lead avec facture). Non vérifié sans base.
- La branche ne relève aucun plafond et ne modifie aucun test.

## get_devis_by_pk(avec_signature)
- Comportement : `Devis.objects.select_related('signature').filter(pk=pk).first()` produit le même SQL que l'ancien `filter().select_related().first()`. Sans le drapeau : `Devis.objects.filter(pk=pk).first()`, comme avant.
- Appelants : grep `get_devis_by_pk`, une trentaine d'appels hors tests. Un seul passe `avec_signature=True` (views/calepinages.py l.1837).
- Cloisonnement : la fonction reste « non scopée, l'appelant vérifie la société », comme avant. Aucun appelant n'est touché.

## Bloquant
aucun

## Facultatif
- Aucun test du dépôt ne couvre la mémoire elle-même : société dans la clé, remise à zéro, copie des réglages. Le mutant « clé sans société » resterait vert dans la suite. Un SimpleTestCase de 20 lignes suffirait.
- `views/bibliotheque.py` l.302 sert aussi `detail_calepinage` (réponse d'une création), sans la mémoire. C'est correct mais plus coûteux, et le rapport de la branche le dit.

## Non vérifié
- Le décompte réel de requêtes (26 → 22) et la suite Django de la branche : pas de base.
- Les 3 commits arrivés après 64ed3d060e.

## Suite relue par l'orchestrateur : 922b581eaf (docs), cbfe0cff99, 69728f47ac
- cbfe0cff99 : deux appels de test passent la déclaration par le mot-clé `consommation=` ; pas de code produit. Test à base, non exécuté.
- 69728f47ac : `tasks.py::_publier_echec` n'écrit plus « champ : motif » mais le motif seul (D-ACAL-228) ; le champ reste servi à part. Aucun lecteur ne découpe ce préfixe (recherche dans `frontend/src/features/calepinage` et `apps/web/src/scripts` : rien). Aucun test ne fige ce texte : facultatif.
PRÊTE
