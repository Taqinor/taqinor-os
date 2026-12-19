"""ACAL277 — LA règle « nombre fini borné » du module, écrite UNE fois.

Constat C-ACAL-142 (audit 2026-10-04) : ``float('nan')``, ``float('inf')``
et ``float('1e400')`` passent un ``float(valeur)`` nu. Un relevé, un champ de
dossier, un montant de « Générer le devis » ou un nom de variante du mauvais
type finissait donc en 500 (``ValueError`` / ``OverflowError`` /
``DataError`` d'un JSONField NaN) au lieu d'un refus 400 qui NOMME le champ.

Chaque service garde SON exception métier (le refus reste nommé dans le
vocabulaire de sa vue) : il passe sa classe en ``erreur=``. Aucune valeur
n'est jamais devinée ni rabotée — hors bornes ⇒ refus, jamais un écrêtage.
"""
from __future__ import annotations

import logging
import math

__all__ = ['PREMIER_NUMERO', 'ValeurRefusee', 'motif_du_refus', 'nombre', 'nombre_fini',
           'pente_du_pan']

logger = logging.getLogger(__name__)

#: Le numéro de la première entrée d'une liste dans une phrase affichée
#: (« Retrait d'arête n° 1 ») : les modules gardés sans littéral l'importent d'ici.
PREMIER_NUMERO = 1


class ValeurRefusee(ValueError):
    """Refus par défaut : message français, champ nommé."""

    def __init__(self, message, champ=''):
        super().__init__(message)
        self.champ = champ


def _en_clair(valeur):
    """N6 — un nombre écrit en toutes lettres de chiffres : jamais « 1e+09 ».

    Mise en forme PURE : la valeur ne change pas ; les milliers se groupent
    (espace fine) à partir de 5 chiffres, les zéros de queue tombent."""
    texte = ('%.12f' % valeur).rstrip('0').rstrip('.')
    signe = '-' if texte.startswith('-') else ''
    entier, point, reste = texte.lstrip('-').partition('.')
    if len(entier) >= 5:
        entier = '{:,}'.format(int(entier)).replace(',', ' ')
    return signe + entier + point + reste


def nombre_fini(valeur, champ, *, libelle='', mini=None, maxi=None,
                mini_exclu=False, decimales=None, obligatoire=False,
                erreur=ValeurRefusee):
    """``valeur`` lue comme un réel FINI dans ses bornes, ou un refus nommé.

    Args:
        valeur: la saisie brute (nombre ou texte numérique ; un booléen
            n'est jamais un nombre).
        champ: le champ à NOMMER dans le refus.
        libelle: le nom lisible du champ (défaut : ``champ``).
        mini / maxi: bornes INCLUSES (``mini_exclu`` : strictement > mini).
        decimales: nombre maximal de décimales admises (``None`` : libre).
        obligatoire: ``True`` refuse une valeur absente ; sinon ``None``.
        erreur: la classe d'exception métier levée, appelée
            ``erreur(message, champ=champ)``.

    Returns:
        Le ``float`` lu, ou ``None`` pour une valeur absente non obligatoire.
    """
    nom = libelle or champ
    if valeur is None or (isinstance(valeur, str) and not valeur.strip()):
        if obligatoire:
            raise erreur(f'« {nom} » est obligatoire.', champ=champ)
        return None
    if isinstance(valeur, bool) or not isinstance(valeur, (int, float, str)):
        raise erreur(f'« {nom} » doit être un nombre '
                     f'(reçu : {valeur!r}).', champ=champ)
    try:
        nombre = float(valeur)
    except (TypeError, ValueError, OverflowError):
        raise erreur(f'« {nom} » doit être un nombre '
                     f'(reçu : {valeur!r}).', champ=champ)
    if not math.isfinite(nombre):
        raise erreur(f'« {nom} » doit être un nombre fini '
                     f'(reçu : {valeur!r}).', champ=champ)
    if mini is not None and (nombre <= mini if mini_exclu else nombre < mini):
        signe = '>' if mini_exclu else '≥'
        raise erreur(f'« {nom} » doit être {signe} {_en_clair(mini)} '
                     f'(reçu : {_en_clair(nombre)}).', champ=champ)
    if maxi is not None and nombre > maxi:
        raise erreur(f'« {nom} » doit être ≤ {_en_clair(maxi)} '
                     f'(reçu : {_en_clair(nombre)}).', champ=champ)
    if decimales is not None and round(nombre, decimales) != nombre:
        raise erreur(f'« {nom} » admet au plus {decimales} décimale(s) '
                     f'(reçu : {valeur!r}).', champ=champ)
    return nombre


# ACAL2094 — LE motif d'une puissance saisie mais négative ou nulle (une seule définition) : la valeur n'est pas
# « à saisir », elle est fausse. Suit le nom du champ : « … la puissance CONTINUE (kW) doit être positive — … ».
def motif_du_refus(erreur, contexte):
    """ACAL2062 (rejeu 15, restes) — la phrase d'un refus DE L'APPLICATION, ou ``None``.

    Une exception définie dans ``apps.*`` porte une phrase métier en français :
    elle s'affiche telle quelle (« le plan de masse exige la parcelle »). Une
    erreur brute de bibliothèque (``ValueError`` nu, pilote MinIO, PyMuPDF…) ne
    sort jamais à l'écran : son détail va au journal AVEC la trace et l'appelant
    garde sa phrase de repli. ``contexte`` nomme l'endroit dans le journal.
    """
    phrase = str(erreur).strip()
    if type(erreur).__module__.startswith('apps.') and phrase:
        return phrase
    logger.error('%s : %s', contexte, erreur, exc_info=erreur)
    return None


MOTIF_POSITIVE = 'doit être positive — saisissez un nombre positif.'


def nombre(valeur):
    """ACAL323 — LA lecture tolérante d'un nombre du module : ``float`` FINI
    ou ``None``, jamais un refus.

    Un booléen n'est JAMAIS un nombre (``True`` n'est pas ``1.0``) ; ``nan`` et
    ``±inf`` valent ``None`` (une valeur illisible est une valeur NON
    RENSEIGNÉE, jamais une valeur corrigée) ; une chaîne numérique est lue
    (``' 4 '`` → ``4.0``) ; tout le reste vaut ``None``. Survivant UNIQUE des
    copies privées ``_nombre(valeur)`` / ``_flottant(valeur)`` du module
    (garde AST ``tests/test_acal_nombre_unique.py``). Pour REFUSER en nommant
    le champ, c'est :func:`nombre_fini`.
    """
    if type(valeur) is float:  # lot 21 : float(x) rend x lui-même — même lecture, sans try
        return valeur if math.isfinite(valeur) else None
    if valeur is None or isinstance(valeur, bool):
        return None
    try:
        lu = float(valeur)
    except (TypeError, ValueError, OverflowError):
        return None
    return lu if math.isfinite(lu) else None


def pente_du_pan(zone):
    """ACAL1923 — la pente EFFECTIVE d'un pan du document : 0 sur un toit plat.

    Sur un pan ``roofType: flat``, ``pitchDeg`` n'est PAS une pente : c'est la
    valeur mémorisée du curseur (22 par défaut à la création) ; l'inclinaison
    des tables vit dans ``geometry.tiltDeg``. Même règle que l'atelier
    (``EtapeToit.jsx`` : ``plat ? 0 : Number(zone.pitchDeg)``). Ailleurs,
    ``nombre(pitchDeg)`` (``None`` si absente). Le document n'est jamais lu
    pour autre chose ni réécrit. D-ACAL-149 : la règle vit dans
    ``core.calepinage.geo.pente_effective_du_pan`` (lue aussi par ``apps.ventes``).
    """
    from core.calepinage.geo import pente_effective_du_pan

    return pente_effective_du_pan(zone)
