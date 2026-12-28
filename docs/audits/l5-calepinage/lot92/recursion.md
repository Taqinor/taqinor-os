# Boucle ventes / calepinage : diagnostic (lecture seule)

Tête lue : `d13628ae67`. `origin/main` lu par `git show` / extraction, sans checkout.
Chemins relatifs à `backend/django_core/apps/`. Aucun fichier de produit modifié.

## 1. Verdict

1. **Réelle.** Le retour passe par `calepinage/services/equipements.py:262` (la phrase « l'onduleur du devis écrête »), **pas** par `phase_saisie_du_lead` : la piste du brief est fausse sur ce maillon.
2. **Déjà sur `origin/main`** depuis le 23/12 (`af123e2064b` et `12794d63861`). Le lot 92 ne la crée pas, il l'aggrave.
3. **Touche** toute lecture complète du résultat d'un calepinage simulé, lié à un devis brouillon résidentiel dont l'écrêtage rangé dépasse 2 % (ou dont le nombre de panneaux a changé).

## 2. Le cycle, dans l'ordre

1. `calepinage/services/electrique.py:4117` `resultat_calepinage` (enveloppe), puis `_resultat_calepinage_calcule`
2. `electrique.py:2052` → `calepinage/services/ecart_devis.py:114` `cles_ecart_devis`
3. → `calepinage/services/equipements.py:262` `devis_lie_et_pose` : `ecart = ecart_du_devis_lie(devis, calepinage, a_jour)`
4. → `ventes/selectors_conception.py:395` `ecart_du_devis_lie` (main : 393)
5. → `ventes/domain/choix_article.py:156` `ecart_avec_onduleur`
6. → `choix_article.py:141` `_onduleur_juge` : `ecretage.bloc_frais(devis) is not None`
7. → `ventes/domain/ecretage_onduleur.py:203` `bloc_frais` : `bloc['empreinte'] == empreinte(devis)`
8. → `ecretage_onduleur.py:186` `empreinte` → `:173` `_entrees_du_bloc`
9. → `ventes/domain/entrees.py:736` `empreinte_entrees_du_devis` → `entrees_depuis_devis`
10. Puis l'une des deux entrées :
    - **O (ombrage)** : `entrees.py:380` `_perte_ombrage_du_devis` → `ventes/horaire/ombrage.py:52` `perte_ombrage_du_devis` → `calepinage/selectors.py:1332` `ombrage_servi` → `:1985` `resultat_servi` → `:1995` `_resultat_servi` → **retour en 1**
    - **B (base de production)** : `entrees.py:383` `_base_production_du_devis` → `ventes/horaire/productible_pose.py:326` → `:272` → `:302` `_base_du_brouillon` → `:234` `_servi_du_brouillon` → `calepinage/selectors_devis.py:209` → `:233` → `:148` → `:180` `_servi_pour_le_contrat` → `selectors.py:1985` → **retour en 1**

Un même niveau fait jusqu'à cinq lectures, dans l'ordre O B O B O : les deux ci-dessus, `_base_dessinee` (O), puis `_angle_du_devis` → `_base_sert` (B) et `_base_dessinee` (O).

**La piste du brief.** `calepinage_ouvert_du_lead` (`calepinage/selectors.py:274`) est une simple requête ORM et ne rappelle pas `resultat_servi`. Elle est appelée à la ligne 261, juste avant le vrai retour (ligne 262) : c'est seulement là que la pile se trouvait souvent épuisée.

## 3. Pourquoi elle ne s'arrête pas

- `ombrage.py` (vers 53) et `productible_pose.py` (`_base_du_brouillon`) attrapent `except Exception`, donc `RecursionError`, rendent `None`, et le calcul passe à la lecture suivante. La boucle devient un **arbre qui se ramifie**.
- Aucune garde de réentrance : `_PUBLICATION_PAR_LECTURE` ne range qu'**après** le calcul, `_SERVI_MEMO` vaut `None` par défaut.
- La docstring de `ecart_devis.py` interdit ce chemin (« jamais un rendu du devis », ACON87) ; la ligne 262 l'a rouvert.

## 4. Condition de données (lue dans les gardes du code)

- devis `brouillon`, `residentiel`, consommation exploitable, règles d'un niveau suffisant, lié directement au calepinage ;
- calepinage simulé (`resultat.simulation.hash_entree`), et conception que `_conception_a_jour` ne déclare pas divergente ;
- `a_jour` non `None` ;
- `etude_params['onduleur_ecretage']` rangé avec une empreinte, **et** (écrêtage > `SEUIL_PALIER_PCT` = 2 % **ou** nombre de panneaux du bloc différent de celui du devis).

Un devis envoyé n'est pas touché : `bloc_frais` rend alors le bloc sans calculer d'empreinte.

## 5. Preuves

**Journaux de l'essai (`docker logs essai-django`).**
- Première copie (21:23:26 à 21:30:40 UTC) : 346 `RecursionError`, toutes pour le devis 798 : 204 partent de `ombrage.py:52`, 142 de `productible_pose.py:302`.
- La moitié « retour » n'apparaît dans aucune trace. L'ordre des erreurs la signe : 320 des 346 forment 64 blocs `OBOBO`, les cinq lectures du § 2.
- Seconde copie (jusqu'à 21:39:22) : 763 `RecursionError`, toujours le devis 798.

**Graphe d'appels statique** (ventes, calepinage, crm, core ; résolution par nom) : tous les chemins synchrones de `resultat_calepinage` vers les deux entrées passent par `bloc_frais → empreinte`. Sans cette arête, il n'en reste aucun.

**Exécution en Python pur.** Les vraies fonctions des étapes 3 à 10 sont extraites du dépôt par AST. Sont des doublures : l'ORM, le calcul du résultat, les entrées du moteur, `base_pose_dessinee`, `angle_du_devis`, les gardes de niveau de règles. Les étapes 1 et 2 sont remplacées par une doublure qui appelle `devis_lie_et_pose`. Résultat identique sur la tête et sur `origin/main` :

| Cas | Résultat |
|---|---|
| Code actuel, écrêtage 3,5 % | ne finit pas : arrêté à 200 000 calculs, 59 niveaux au plus |
| Code actuel, écrêtage 1,5 % | finit, 1 calcul |
| Avec la garde du § 8, 3,5 % | finit, 6 calculs, 2 niveaux |
| Avec la garde, bloc frais | finit, et la phrase « écrête 3,5 % » est toujours servie |

Script : `C:\Users\kasri\AppData\Local\Temp\claude\s\600115127897\scratchpad\rec_harness.py` (dossier temporaire).

## 6. Main ou lot 92

`git diff origin/main HEAD` est vide pour tous les fichiers du cycle, sauf `ventes/selectors_conception.py` (quelques lignes dans `_forme`, sans rapport).

Introduit par, tous sur main :
- `d0dda0a3a0f` (21/12) : l'empreinte des entrées entre dans celle de l'écrêtage ;
- `af123e2064b` (23/12, R104-7) : `equipements.py:262` ;
- `12794d63861` (23/12, lot 69) : `_onduleur_juge` appelle `bloc_frais`.

**Le lot 92 aggrave.** `calepinage/services/jugement_simulation.py` `_nature_du_jour` lit `resultat_servi` pour chaque calepinage simulé, dans la tâche `calepinage.juger_simulations` : après l'écriture d'un produit, d'une fiche, d'un lead ou d'un devis, et chaque nuit à 3 h 40 pour toutes les sociétés. `lecture_de_liste()` n'y protège pas : ni `ecart_devis.py` ni `equipements.py` ne lit ce drapeau. Un seul dossier de ce type peut donc occuper un worker Celery jusqu'à sa limite (1 500 s puis 1 800 s).

## 7. Déclencheurs et mémoire

**Routes, par lecture du code** (les journaux ne nomment aucune route) : `GET calepinages/<pk>/resultat/`, la page du devis (`calepinage_du_devis`), et les lecteurs de la base de production ou de l'ombrage (étude horaire, page publique, PDF).

**Mémoire : explication plausible, non prouvée.** À 21:36:29, `Worker (pid:8) was sent SIGKILL! Perhaps out of memory?`, en pleine boucle, puis les erreurs reprennent avec le nouveau worker. Chaque niveau garde en vie un calepinage et son résultat. La mémoire n'a pas été mesurée, et ce message est celui que gunicorn écrit pour tout SIGKILL. Une requête qui ne finit pas suffit en revanche à immobiliser un fil de gunicorn.

## 8. Correction proposée : un seul maillon

Dans l'enveloppe `resultat_calepinage` (`electrique.py`, vers 4111) : pendant la publication croisée d'un calepinage, une lecture imbriquée du **même** calepinage passe en `publication_croisee=False`, mode qui existe déjà (ACAL2085).

```python
_CROISEE_EN_COURS = _contextvars.ContextVar('calepinage_publication_croisee_en_cours', default=frozenset())

# En tête de l'enveloppe, AVANT la lecture de ``croisee`` et du mémo :
cible = args[0] if args else options.get('calepinage')
cle, en_cours = getattr(cible, 'pk', None), _CROISEE_EN_COURS.get()
if cle is not None and options.get('publication_croisee', True):
    if cle in en_cours:
        options['publication_croisee'] = False
    else:
        jeton = _CROISEE_EN_COURS.set(en_cours | {cle})
        try:
            ...  # corps actuel de l'enveloppe
        finally:
            _CROISEE_EN_COURS.reset(jeton)
```

**Pourquoi aucun chiffre servi ne devrait changer.** Ce mode n'omet que les lectures croisées (écart avec le devis, production du devis, conception, etc.). Les lecteurs imbriqués utilisent `simule`, `simulation_perimee`, `motif`, `ombrage`, `cascade`, `production`, `meteo`, `calcule_le` et `entree_electrique`. La lecture extérieure reste complète et garde la phrase sur l'onduleur. À confirmer par le test en base ci-dessous.

**À ne pas faire** : retirer `ecart` de `equipements.py:262`, ou sauter l'empreinte dans `bloc_frais` (la phrase disparaît, ou se fonde sur un bloc périmé) ; relever la limite de récursion ; se contenter de laisser remonter `RecursionError`.

**Tests.**
1. Python pur : `_resultat_calepinage_calcule` remplacé par une doublure qui relit le même calepinage. Vérifier : l'appel finit ; un seul calcul croisé ; la lecture imbriquée ne l'est pas ; un autre `pk` le reste ; le contexte est rendu après une exception.
2. En base : brouillon résidentiel lié, simulé, écrêtage > 2 %. Vérifier : aucun avertissement « illisible » ; `ombrage_servi` et `productible_pose_servi` égaux aux valeurs lues avec `publication_croisee=False` ; phrase sur l'onduleur présente.

## 9. Non établi

- La route HTTP exacte de l'essai.
- Les valeurs réelles du devis 798 : la condition est déduite du code, la base n'a pas été lue.
- La mémoire par niveau, et le lien de cause avec le SIGKILL.
- L'effet de la correction dans Django, avec de vraies données : ni Django ni base en local. Le banc du § 5 utilise des doublures.
- Le nombre de devis de production concernés. Le journal de production ne contenait aucune `RecursionError` depuis 20:03:45, mais seulement 14 lignes : ce zéro ne prouve rien.
- La réaction de la tâche du lot 92 à sa limite douce : `SoftTimeLimitExceeded` est une `Exception`, les `except Exception` du § 3 peuvent l'avaler (déduit, non testé).
