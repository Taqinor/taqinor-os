"""Textes libres rangés dans un champ JSON de la capture terrain : les
caractéristiques d'un relevé de n° de série et le dessin posé sur une photo.

Même règle que les autres textes (``core.texte_libre``) : un compte sans le
droit lit le JSON sans ses montants ; ce qu'il renvoie ne remplace jamais un
montant écrit par le bureau, le reste de sa saisie s'enregistre, et ce qu'il n'a
pas pu effacer est dit dans ``champs_ignores``. L'auteur d'une valeur JSON n'est
pas tracé : inconnu, donc réservé. Ce qui est « réservé » est exactement ce que
la lecture masque (``texte_libre.lecture``)."""
import copy
import json

from core import texte_libre

from .field_capture import CARACTERISTIQUES_MAX_VALEUR, cle_de_caracteristique

_ABSENT = object()


def porte_un_texte_reserve(objet, champ, user):
    """PUBLIC — le JSON ``champ`` de ``objet`` (``None`` : rien) porte-t-il un
    texte que ce compte ne lit pas ? L'effacer l'emporterait."""
    valeur = getattr(objet, champ, None)
    return bool(valeur) and texte_libre.lecture(copy.deepcopy(valeur), user) != valeur


def _porte_mention(valeur):
    return texte_libre.MENTION in json.dumps(valeur, ensure_ascii=False)


def _fusion_objet(ancien, lu, nouveau):
    sortie, gardee = {}, False
    for cle, valeur in nouveau.items():
        valeur, garde = _fusionner(ancien.get(cle, _ABSENT), lu.get(cle, _ABSENT), valeur)
        if valeur is not _ABSENT:
            sortie[cle] = valeur
        gardee = gardee or garde
    for cle in ancien:
        if cle not in nouveau and lu[cle] != ancien[cle]:
            sortie[cle], gardee = ancien[cle], True
    return sortie, gardee


def _est_renvoye(ancien, lu, nouveau):
    """``nouveau`` est-il l'élément ``ancien`` : le même, ou un objet retouché
    qui porte encore ses textes réservés tels qu'ils ont été lus ?"""
    if nouveau in (ancien, lu):
        return True
    if not (isinstance(ancien, dict) and isinstance(nouveau, dict)):
        return False
    reserves = [cle for cle in ancien if lu[cle] != ancien[cle]]
    return bool(reserves) and all(nouveau.get(cle) in (ancien[cle], lu[cle]) for cle in reserves)


def _fusion_liste(ancien, lu, nouveau):
    """Un élément réservé retiré ou réécrit est remis à la fin."""
    restants, sortie, gardee = list(zip(ancien, lu)), [], False
    for element in nouveau:
        rang = next((i for i, (a, m) in enumerate(restants) if _est_renvoye(a, m, element)), None)
        if rang is None and _porte_mention(element):
            gardee = True   # réécrit autour de la mention : l'original est remis
            continue
        a, m = restants.pop(rang) if rang is not None else (_ABSENT, _ABSENT)
        valeur, garde = _fusionner(a, m, element)
        sortie.append(valeur)
        gardee = gardee or garde
    remis = [a for a, m in restants if a != m]
    return sortie + remis, gardee or bool(remis)


def _fusionner(ancien, lu, nouveau):
    """``(valeur à écrire, une saisie a-t-elle été ignorée ?)`` ; ``lu`` est
    ``ancien`` tel que ce compte le lit. ``_ABSENT`` : rien à écrire."""
    if lu == ancien and not _porte_mention(nouveau):
        return nouveau, False
    if nouveau in (ancien, lu):
        return ancien, False
    for forme, fusion in ((dict, _fusion_objet), (list, _fusion_liste)):
        if isinstance(nouveau, forme):
            if isinstance(ancien, forme):
                return fusion(ancien, lu, nouveau)
            if lu == ancien:   # rien à garder : la saisie, sans la mention
                return fusion(forme(), forme(), nouveau)
    if isinstance(ancien, str) and isinstance(nouveau, str) and lu != ancien:
        return texte_libre.completer(ancien, nouveau)
    return ancien, True


def _a_ecrire(objet, champ, nouveau, request):
    ancien = getattr(objet, champ)
    lu = texte_libre.lecture(copy.deepcopy(ancien), request.user)
    valeur, gardee = _fusionner(ancien, lu, nouveau)
    return ancien, lu, valeur, gardee


def caracteristiques_a_valider(serie, request):
    """Les caractéristiques reçues, AVANT leur validation (elle coupe les
    textes longs : un texte masqué coupé ne se reconnaîtrait plus)."""
    recu = request.data.get('caracteristiques')
    if isinstance(recu, str) and recu:
        try:
            recu = json.loads(recu)
        except ValueError:
            return recu   # refusé par la validation
    recu = {} if recu in (None, '') else recu
    if not isinstance(recu, dict):
        return recu
    recu = {cle_de_caracteristique(cle): valeur for cle, valeur in recu.items()}
    ancien, lu, valeur, gardee = _a_ecrire(serie, 'caracteristiques', recu, request)
    for cle, texte in valeur.items():
        if (cle in ancien and lu[cle] != ancien[cle] and texte != ancien[cle]
                and len(texte.strip()) > CARACTERISTIQUES_MAX_VALEUR):
            valeur[cle], gardee = ancien[cle], True   # la coupe emporterait le texte du bureau
    if gardee:
        texte_libre.noter_ignore('caracteristiques', serie, request, request.user)
    return valeur


def dessin_a_ecrire(annotation, request):
    """Le dessin à poser ; celui en base quand le corps n'en porte pas."""
    recu = request.data.get('drawing')
    if not isinstance(recu, list):
        return annotation.drawing
    _, _, valeur, gardee = _a_ecrire(annotation, 'drawing', recu, request)
    if gardee:
        texte_libre.noter_ignore('drawing', annotation, request, request.user)
    return valeur
