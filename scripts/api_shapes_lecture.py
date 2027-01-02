"""Lecture AST d'UNE vue Django, pour `check_api_shapes.py` (ACHT1993).

Sorti de la garde (fichier de plus de 2 000 lignes) : le parcours du corps
PROPRE d'une fonction, ses affectations locales, et la difference entre une
reponse de succes et un refus. Aucune lecture de fichier ici.
"""
from __future__ import annotations

import ast
import copy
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


class FormeDeListe(FormeDeVue):
    """ACHT1993 — la reponse est une LISTE NUE ; les cles sont celles d'UN element."""


#: Methodes qui changent le contenu d'une liste apres sa construction.
AJOUTS_A_UNE_LISTE = ("append", "extend", "insert")


def element_de_liste(expression):
    """(expression d'un element, noms lies par la boucle), ou None.

    ACHT1993 — les trois ecritures d'une liste construite element par element :
    `[carte(x) for x in qs]`, `list(carte(x) for x in qs)`, `list(map(carte, qs))`.
    """
    if isinstance(expression, ast.Call) and isinstance(expression.func, ast.Name) \
            and expression.func.id == "list" and len(expression.args) == 1:
        expression = expression.args[0]
        if isinstance(expression, ast.Call) \
                and isinstance(expression.func, ast.Name) \
                and expression.func.id == "map" and len(expression.args) >= 2:
            fonction = expression.args[0]
            if isinstance(fonction, ast.Lambda):
                return fonction.body, {a.arg for a in fonction.args.args}
            return ast.Call(func=fonction, args=[], keywords=[]), set()
        if not isinstance(expression, ast.GeneratorExp):
            return None
    elif not isinstance(expression, ast.ListComp):
        return None
    return expression.elt, {
        nom.id for boucle in expression.generators
        for nom in ast.walk(boucle.target) if isinstance(nom, ast.Name)}


def elements_modifies(fonction, nom: str) -> bool:
    """La liste `nom` est-elle completee, ou ses elements enrichis en boucle ?

    `for ligne in lignes: ligne['rang'] = …` ajoute une cle que la construction
    ne montre pas : la forme lue serait INCOMPLETE et accuserait un ecran juste.
    """
    for noeud in _parcours_propre(fonction):
        if isinstance(noeud, ast.Call) and isinstance(noeud.func, ast.Attribute) \
                and isinstance(noeud.func.value, ast.Name) \
                and noeud.func.value.id == nom and noeud.func.attr in AJOUTS_A_UNE_LISTE:
            return True
        if not isinstance(noeud, ast.For) or not any(
                isinstance(n, ast.Name) and n.id == nom for n in ast.walk(noeud.iter)):
            continue
        lies = {n.id for n in ast.walk(noeud.target) if isinstance(n, ast.Name)}
        for interne in (n for ligne in noeud.body for n in ast.walk(ligne)):
            touche = None
            if isinstance(interne, ast.Subscript) and isinstance(interne.ctx, ast.Store):
                touche = interne.value
            elif isinstance(interne, ast.Call) and isinstance(interne.func, ast.Attribute) \
                    and interne.func.attr in ("update", "pop", "setdefault", "clear"):
                touche = interne.func.value
            if isinstance(touche, ast.Name) and touche.id in lies:
                return True
    return False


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


def _object_body(code: str, brace: int):
    """Texte entre l'accolade ouvrante et sa fermante."""
    depth = 0
    for index in range(brace, len(code)):
        char = code[index]
        if char in "{[(":
            depth += 1
        elif char in "}])":
            depth -= 1
            if depth == 0:
                return code[brace + 1:index]
    return None


def _js_kind(value: str) -> str:
    if not value:
        return INCONNU
    head = value[0]
    if head == "{":
        return OBJET
    if head == "[":
        return LISTE
    if head in "'\"`":
        return TEXTE
    if head.isdigit() or (head == "-" and value[1:2].isdigit()):
        return NOMBRE
    if value.startswith(("true", "false")):
        return BOOLEEN
    return INCONNU


def _verbe_teste(test):
    """`get` pour `request.method == 'GET'` ; None pour toute autre condition."""
    if (isinstance(test, ast.Compare) and len(test.ops) == 1
            and isinstance(test.ops[0], ast.Eq)
            and isinstance(test.left, ast.Attribute) and test.left.attr == "method"
            and isinstance(test.left.value, ast.Name) and test.left.value.id == "request"
            and isinstance(test.comparators[0], ast.Constant)
            and isinstance(test.comparators[0].value, str)):
        return test.comparators[0].value.lower()
    return None


def pour_ce_verbe(found, verb: str):
    """La vue reduite a ce qu'elle execute pour CE verbe (L5S-172).

    Une seule fonction sert parfois deux verbes, separes en tete par
    `if request.method == 'GET': … return …`. Sans ce tri, la liste (GET) et la
    creation (POST) etaient lues comme UNE reponse, et l'exemple juste de l'une
    etait accuse d'omettre les cles de l'autre. Seules les egalites litterales
    de PREMIER niveau sont triees ; toute autre condition garde l'union.
    """
    if found is None:
        return None
    module, node = found
    corps = []
    for statement in node.body:
        teste = _verbe_teste(statement.test) if isinstance(statement, ast.If) else None
        if teste is None:
            corps.append(statement)
            continue
        branche = statement.body if teste == verb.lower() else statement.orelse
        corps.extend(branche)
        if branche and isinstance(branche[-1], (ast.Return, ast.Raise)):
            break
    if len(corps) == len(node.body) and all(a is b for a, b in zip(corps, node.body)):
        return found
    reduite = copy.copy(node)
    reduite.body = corps or [ast.Pass()]
    return module, reduite
