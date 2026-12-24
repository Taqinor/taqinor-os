"""Lecture AST d'UNE vue Django, pour `check_api_shapes.py` (ACHT1993).

Sorti de la garde (fichier de plus de 2 000 lignes) : le parcours du corps
PROPRE d'une fonction, ses affectations locales, et la difference entre une
reponse de succes et un refus. Aucune lecture de fichier ici.
"""
from __future__ import annotations

import ast
import re
from collections import deque

import check_api_contract as contract

# Natures comparables entre un dictionnaire Python et un litteral JS.
OBJET, LISTE, NOMBRE, TEXTE, BOOLEEN, INCONNU = (
    "objet", "liste", "nombre", "texte", "booleen", "inconnu")


def _sans_response(expression):
    """`Response(x, status=…)` -> `x`. Toute autre expression, inchangee.

    Le deballage existait deja pour un `return Response(...)` de premier
    niveau ; QJR228 en a besoin AUSSI a l'interieur d'une enveloppe
    (`return _noindex(Response(payload))`).
    """
    if isinstance(expression, ast.Call) \
            and contract._call_name(expression) == "Response" \
            and expression.args:
        return expression.args[0]
    return expression


class FormeDeVue(dict):
    """Forme d'une vue, plus les cles servies SEULEMENT par un refus.

    ACHT1993 — `return Response({'detail': "Reserve au responsable."},
    status=403)` entre dans l'union des `return` (le sens sur pour un mock :
    une cle en trop ne rougit jamais). Mais l'echantillon de contrat decrit la
    reponse de SUCCES : exiger qu'il porte `detail` serait un faux rouge.
    `cles_de_refus` nomme ces cles ; seul le controle « l'exemple l'OMET » les
    lit. Un exemple qui les porte quand meme reste accepte.
    """

    cles_de_refus: frozenset = frozenset()


def _est_un_refus(expression) -> bool:
    """`Response(x, status=403)` / `status=status.HTTP_4xx_…` / `HTTP_5xx_…`."""
    if not (isinstance(expression, ast.Call)
            and contract._call_name(expression) == "Response"):
        return False
    for mot in expression.keywords:
        if mot.arg != "status":
            continue
        valeur = mot.value
        if isinstance(valeur, ast.Constant) and isinstance(valeur.value, int):
            return valeur.value >= 400
        nom = valeur.attr if isinstance(valeur, ast.Attribute) else (
            valeur.id if isinstance(valeur, ast.Name) else "")
        return bool(re.match(r"HTTP_[45]\d\d_", nom))
    return False


_PORTEES_IMBRIQUEES = (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda,
                       ast.ClassDef)


def _parcours_propre(node):
    """`ast.walk` qui ne DESCEND PAS dans les fonctions ou classes imbriquees.

    ACHT1993 — `ast.walk` sur la vue lisait aussi les `return` d'une fonction
    locale (`def carte(iv): return {...}`) et les unissait a ceux de la vue :
    la forme lue etait fausse. La definition imbriquee est rendue (son nom
    reste resoluble), son corps n'est pas parcouru.
    """
    file = deque(ast.iter_child_nodes(node))
    while file:
        courant = file.popleft()
        yield courant
        if not isinstance(courant, _PORTEES_IMBRIQUEES):
            file.extend(ast.iter_child_nodes(courant))


def _fonction_locale(fonction, appel: ast.Call):
    """La `def` imbriquee dans `fonction` appelee nue par `appel`, ou None."""
    if fonction is None or not isinstance(appel.func, ast.Name):
        return None
    for noeud in _parcours_propre(fonction):
        if isinstance(noeud, (ast.FunctionDef, ast.AsyncFunctionDef)) \
                and noeud.name == appel.func.id:
            return noeud
    return None


def _local_assignments(node):
    """nom -> expression affectee UNE SEULE fois (`resultat = {...}`, `d = f()`).

    PACT175 (b) — la version d'origine ne retenait que les Dict litteraux et
    BANNISSAIT tout le reste : `data = selectors.stats(…)` puis
    `return Response(data)` — la convention de TOUT le depot — etait illisible.
    Un nom reaffecte reste banni : sa forme finale n'est pas certaine.
    """
    out, banned = {}, set()
    for statement in _parcours_propre(node):
        if isinstance(statement, ast.Assign) and len(statement.targets) == 1 \
                and isinstance(statement.targets[0], ast.Name):
            name = statement.targets[0].id
            if name in out:
                banned.add(name)               # reaffecte : trop incertain
            out[name] = statement.value
    return {k: v for k, v in out.items() if k not in banned}


#: `from '…/apps/<app>/contract_samples/<nom>.json'` -> (app, « nom.json »).
_IMPORTE_ECHANTILLON = re.compile(
    r"""from\s+['"][^'"]*/apps/([\w-]+)/contract_samples/([\w.-]+\.json)['"]""")


def echantillons_importes(source: str) -> set:
    """Les exemples de contrat qu'un test frontend importe directement."""
    return set(_IMPORTE_ECHANTILLON.findall(source))


def _nature_json(valeur) -> str:
    if isinstance(valeur, bool):
        return BOOLEEN
    if isinstance(valeur, dict):
        return OBJET
    if isinstance(valeur, list):
        return LISTE
    if isinstance(valeur, (int, float)):
        return NOMBRE
    if isinstance(valeur, str):
        return TEXTE
    return INCONNU          # `null` : le serveur peut le rendre en toute nature
