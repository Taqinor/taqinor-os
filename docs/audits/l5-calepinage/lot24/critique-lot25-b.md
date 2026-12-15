# Critique lot 25 (b) — `origin/lot25/presentation-mesure`, commits 1dd6d8ee7 et 030d490a8

Lecture seule, 15/12/2026. `git fetch -q origin` puis `git show` sur `origin/lot25/presentation-mesure` (tête 030d490a8). Django absent de l'hôte : AUCUN test joué, verdicts à la lecture du code.

## 1. 1dd6d8ee7 — kWh de l'option retenue dans la présentation compacte

### BLOQUANT 1 — la branche « option retenue » ne s'exécute jamais en production (mauvaise clé)
- `calepinage/services/documents/presentation_compacte.py::_production_du_devis_lie` lit `conception.get('option_retenue')`.
- `conception` vient de `devis_retenu.py::conception_du_devis_lie` → `equipements.py::conception_retenue` (l.122-127) → `ventes/selectors_calepinage.py::conception_retenue_du_devis` (l.425-513), qui rend la clé **`option`**, jamais `option_retenue` (l.497-502 : `'option': option, 'deux_options': ...`). Le contrat `apps/calepinage/contract_samples/calepinage_conception_retenue.json` le fige aussi : clés `{devis, reference, statut, recu, option, deux_options, module, ...}`.
- `option_retenue` est la clé de la conception DU LEAD (`ventes/models_conception.py:47`, `selectors_conception.py:89`), pas de la conception retenue du devis. Le code a confondu les deux formes.
- Effet en production : `option` vaut toujours `None`, on passe toujours par `production_imprimee_detaillee`. Pour des options divergentes, le document imprime donc toujours « sans batterie : X kWh/an · avec batterie : Y kWh/an, N module(s) ». Or N est le compte de modules d'UNE seule option (`module.quantite` de l'option recommandée). Sur un devis divergent, les deux options ont par définition des comptes de panneaux différents (`_compte_panneaux` sans != avec, l.493-495). La taille d'une option est donc collée aux deux productions, ce qui contredit la règle T4-X5-015 du même module (« jamais la production d'une taille à côté [...] sans les deux tailles »).
- Les tests ne le voient pas : `test_calx315_presentation_compacte.py::MiseEnPagePage2Test._bloc_devis_lie` remplace `conception_du_devis_lie` par un double `{'option_retenue': ..., 'module': ...}`, une forme que le vrai sélecteur ne rend jamais. Le test est vert sur un double qui contredit le contrat : le chemin de production n'est pas testé.
- À faire : lire `conception.get('option')` (et faire porter au double de test la forme du contrat, `option`).

### BLOQUANT 2 — l'option d'un devis ACCEPTÉ n'est pas l'option acceptée
- Même après correction de la clé, `option` est l'option RECOMMANDÉE (`conception_retenue_du_devis` l.483-485 : `recommended_option_effective`). Le devis porte pourtant un champ rangé `Devis.option_acceptee` (`ventes/models.py:144`, `sans_batterie` | `avec_batterie`, « ce qui sera FACTURÉ », l.1601).
- Cas : devis accepté sur « sans batterie » alors que « avec » était recommandée. La présentation, posée devant le client en visite (docstring du module : « rien de COURT à poser devant un client en visite »), imprimerait le kWh (et les modules) de l'option qu'il n'a pas achetée. C'est un chiffre faux montré au client.
- Une partie de ce défaut existait déjà (le compte de modules suivait déjà l'option recommandée), mais ce commit l'étend au kWh qu'il ajoute.
- À faire : quand `devis.option_acceptee` est posé, c'est lui qui donne l'option (`sans_batterie`→`sans`, `avec_batterie`→`avec`), sinon l'option recommandée. À trancher dans le sélecteur ventes ou dans la présentation, avec un test sur un devis accepté dont l'option acceptée diffère de la recommandée.

### Points vérifiés et justes
- Même source et même arrondi que le PDF : `production_imprimee_detaillee` lit UN rendu `build_quote_data(devis, {'pdf_mode': 'full'})`. Le cas unique passe par `figures.production_imprimee` (`_num`, > 0). Le cas par option passe par `figures_depuis_proposition` → `_Collecte.mettre` (`normaliser`, 0 rejeté), avec les mêmes gardes `_divergent` / `options_affichees` que le gabarit. La valeur imprimée passe par `nombre_tel_que_servi` comme avant. **Non vérifié** : le format exact que `cover.build` imprime pour `prod_kwh_sans` / `prod_kwh_avec` (gabarit non relu).
- Devis à option unique : `unique` n'est pas None, donc rendu tel quel, que l'option soit passée ou non (`production_imprimee_du_devis` : `if unique is not None or not option: return unique`). Inchangé. Cas couvert par `test_production_unique_inchangee_avec_option_retenue`.
- Production nulle ou absente : `mettre` rejette 0, `par_option` vide, `kwh` vaut None, aucun « kWh/an » imprimé. Pompage et C&I : `{}`. Rendu en échec : `(None, {})`. Rien d'imprimé plutôt qu'un chiffre faux. « Figures périmées » : le rendu est recalculé à la demande (même réserve qu'avant, ACON87). Rien de neuf sur ce point.
- Frontière : la présentation (calepinage) n'appelle que `apps.ventes.selectors_calepinage` (`production_imprimee_detaillee`, `production_imprimee_du_devis`). Aucun import de `models` ou `views` de ventes ajouté. OK.
- Autres appelants de `production_imprimee_du_devis` : `git grep` sur `backend/` (hors tests) n'en trouve aucun autre que `presentation_compacte.py`. Paramètre optionnel, rien à mettre à jour.
- Golden et contrat : aucun `contract_samples` ne contient « celle du devis », « kWh/an » ou `kwh_par_option` (`git grep` sur `apps/calepinage`, 0 occurrence dans `calepinage_documents.json`). La CI ne rougira pas sur un échantillon figé.
- Tests à la lecture : test 1 (option retenue) et test 2 (deux étiquetées) rougiraient sans le correctif (`kwh` None, pas de `kwh_par_option`). Tests 3 et 4 sont des non-régressions, vertes avant comme après. Défaut : voir BLOQUANT 1, le double n'a pas la forme du contrat.

## 2. 030d490a8 — `mesurer_verdicts_demarrage`

- Lecture seule : aucun `save`, `create`, `update` ni `delete` dans la commande. Les lectures se font dans `transaction.atomic()` suivi de `transaction.set_rollback(True)`. Seul effet de bord : le remplacement à chaud de `cp.fenetre_onduleur_pour_produit`, restitué dans un `finally` (`mesurer`). Le remplacement agit bien : `verdict_panneau_onduleur` (compatibilites.py l.375) appelle le nom global du module. Il ne vit que dans le processus de la commande. Aucun signal ni cache écrit n'a été vu sur le chemin `catalogue_de_la_societe` → `_famille` → `verdict_panneau_onduleur` (« Ne lève jamais », aucune écriture). OK.
- Isolation par société : `--company` est obligatoire (`required=True`), résolu par `slug` ou `pk`, et une société inconnue lève `CommandError`. Le catalogue vient de `domain/catalogue.py::catalogue_de_la_societe` (`Q(company=company) | Q(company__isnull=True)`, `is_archived=False`), le même vivier que l'écran Compatibilités (compatibilites.py l.667-672). OK.
- Sortie : comptes, statuts, et `nom` du panneau et de l'onduleur. Aucun prix, aucun client. Le nom de la société est imprimé (commande interne, acceptable). OK.
- Variante « 90 V » : conforme à la règle d'avant R59 (`git show 5b0b705c4` : `inv = {**DEFAULT_INVERTER_WINDOW, **fenetre}` avec `DEFAULT_INVERTER_WINDOW['v_min'] = 90.0`, solar_design.py l.86). Le libellé « règle d'avant R59 » est exact. La variante « bas MPPT » retire `v_min`, et le code de production retombe alors sur `v_mppt_min` : c'est exact aussi.
- Tests (à la lecture) : imports présents (`json`, `mock`, `Decimal`, `cp`, `_onduleur`, `_panneau_710`). Les attentes sont cohérentes avec MPPT 30-60 V, `v_max_abs` 60 V et un panneau Vmp 40,4 V : démarrage 90 V incompatible, muet sur 30 V. **Non joués.**

## FACULTATIF
- 030d490a8 : la ligne « 90 V quand la fiche est muette... : n couple(s) changent de verdict » se lit comme une règle à venir, alors que c'est un retour en arrière (ce que R59 a déjà changé). Un mot du type « (rétrospectif) » dans `LIBELLES['ancien_90_v']` lèverait le doute.
- 030d490a8 : le `help` dit « (bas MPPT, démarrage, 90 V) » alors qu'il n'y a que deux variantes face au verdict actuel.
- 030d490a8 : `test_la_sortie_ne_contient_aucun_prix` cherche « 1500 » ou « 30000 » dans le JSON. Le test est faible mais juste.

## NON VÉRIFIÉ
Aucun test Django joué (Django absent). Le format d'impression de `cover.build` par option n'a pas été relu.

A REPRENDRE: 1. backend/django_core/apps/calepinage/services/documents/presentation_compacte.py:231 (`_production_du_devis_lie`) — lire `conception.get('option')` (clé du contrat `calepinage_conception_retenue.json`), pas `option_retenue` ; refaire le double de `test_calx315_presentation_compacte.py::_bloc_devis_lie` avec la forme du contrat. 2. même fonction — devis accepté : l'option imprimée (kWh et modules) doit être `Devis.option_acceptee` quand elle est posée, pas l'option recommandée ; ajouter un test « accepté sur sans, recommandé avec ».
