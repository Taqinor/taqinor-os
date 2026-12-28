"""Le chantier d'un autre ne se lit dans aucune réponse (ASTK348, ASTK352).

UNE règle, celle des gestes (``droits_gestes.chantiers_lisibles``), appliquée à
la sortie : les identifiants que la vue déclare, et toute référence de chantier
écrite dans un texte, même saisie à la main (note, motif, référence).
"""
import re

from .droits_gestes import autres_chantiers, chantiers_lisibles, chantiers_lus
from .droits_magasin import gere_le_magasin

_MOT = re.compile(r'\w(?:[\w-]*\w)?')


def _parcourir(valeur, cites, ids, mots):
    """Relève les identifiants déclarés et les mots de tous les textes."""
    if isinstance(valeur, dict):
        ids.update(valeur[cle] for cle in cites if isinstance(valeur.get(cle), int))
        valeur = valeur.values()
    if isinstance(valeur, str):
        mots.update(mot.upper().removeprefix('RETOUR-') for mot in _MOT.findall(valeur))
    elif not isinstance(valeur, (bytes, int, float, type(None))) and hasattr(valeur, '__iter__'):
        for element in valeur:
            _parcourir(element, cites, ids, mots)


def _motif(company, lecteur, mots):
    """L'expression qui reconnaît les références non lues parmi ``mots``."""
    lisibles = chantiers_lisibles(company, lecteur)
    caches = lisibles.model.objects.filter(company=company, reference__in=mots).exclude(
        pk__in=lisibles.order_by().values('pk')).values_list('reference', flat=True) if mots else ()
    references = '|'.join(re.escape(r) for r in sorted(caches, key=len, reverse=True))
    return re.compile(
        rf'(?<![\w-])(?:chantier\s+)?(?:RETOUR-)?(?:{references})(?!\w|-\w)', re.IGNORECASE) if references else None


def _taire(valeur, cites, tus, motif):
    if isinstance(valeur, dict):
        caches = {nom for cle, noms in cites.items() if valeur.get(cle) in tus for nom in (cle, *noms)}
        return {cle: None if cle in caches else _taire(v, cites, tus, motif) for cle, v in valeur.items()}
    if isinstance(valeur, str):
        if motif is None or not motif.search(valeur):
            return valeur
        return None if motif.fullmatch(valeur) else motif.sub(autres_chantiers(1), valeur)
    if isinstance(valeur, (list, tuple)):
        return [_taire(v, cites, tus, motif) for v in valeur]
    return valeur


def taire(company, lecteur, donnees, cites=None):
    """``donnees`` sans rien qui nomme ou désigne un chantier que ``lecteur`` ne
    lit pas. ``cites`` : ``{clé d'un identifiant: clés qui le nomment}``. Deux
    lectures au plus, quel que soit le nombre de lignes."""
    if lecteur is None or company is None or gere_le_magasin(lecteur):
        return donnees
    cites, ids, mots = cites or {}, set(), set()
    _parcourir(donnees, cites, ids, mots)
    tus = ids - chantiers_lus(company, lecteur, ids) if ids else set()
    motif = _motif(company, lecteur, mots)
    return _taire(donnees, cites, tus, motif) if tus or motif else donnees


class ChantiersDesAutresTus:
    """À mettre en tête d'une vue : ses réponses passent par :func:`taire`."""

    chantiers_cites = {}

    def tait_les_chantiers(self, user):
        return True

    def finalize_response(self, request, response, *args, **kwargs):
        user = getattr(request, 'user', None)
        if (getattr(user, 'company_id', None) and getattr(response, 'data', None) is not None
                and self.tait_les_chantiers(user)):
            response.data = taire(user.company, user, response.data, self.chantiers_cites)
        return super().finalize_response(request, response, *args, **kwargs)

    def get_serializer(self, *args, **kwargs):
        """Une valeur tue renvoyée telle quelle est remplacée par la vraie :
        modifier une ligne n'efface pas ce que le lecteur n'a pas pu lire."""
        user, corps = self.request.user, kwargs.get('data')
        instance = args[0] if args else kwargs.get('instance')
        if instance is not None and isinstance(corps, dict) and self.tait_les_chantiers(user):
            reel = dict(super().get_serializer(instance).data)
            tu = taire(user.company, user, reel, self.chantiers_cites)
            kwargs['data'] = {
                champ: reel[champ] if champ in reel and tu[champ] != reel[champ] and valeur == tu[champ] else valeur
                for champ, valeur in corps.items()}
        return super().get_serializer(*args, **kwargs)
