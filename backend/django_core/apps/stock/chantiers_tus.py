"""Le chantier d'un autre ne se lit dans aucune réponse (ASTK348, ASTK352).

UNE règle, celle des gestes (``droits_gestes.chantiers_vus``), appliquée à
la sortie de toutes les vues du Stock, des Achats et des Chantiers (``RouteurQuiTait``) : les
identifiants de chantier et ce qui les nomme à côté, et toute référence de chantier
écrite dans un texte, même saisie à la main (note, motif, référence).
"""
import re
from functools import lru_cache

from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.routers import DefaultRouter

from .droits_gestes import autres_chantiers, chantiers_lus, chantiers_vus
from .droits_magasin import gere_le_magasin

#: Les clés qui désignent un chantier, puis celles qui, à côté, disent lequel c'est.
LIENS = ('installation', 'chantier', 'chantier_origine', 'chantier_livraison')
CITES = (*LIENS, 'installation_id', 'chantier_id')
NOMMENT = ('installation_nom', 'installation_reference', 'chantier_nom', 'chantier_reference',
           'chantier_origine_reference', 'client', 'client_id', 'client_nom', 'ticket',
           'adresse', 'gps_lat', 'gps_lng')
_MOT = re.compile(r'\w(?:[\w-]*\w)?')


def _parcourir(valeur, ids, mots):
    """Relève les identifiants déclarés et les mots de tous les textes."""
    if isinstance(valeur, dict):
        ids.update(valeur[cle] for cle in CITES if isinstance(valeur.get(cle), int))
        valeur = valeur.values()
    if isinstance(valeur, str):
        for mot in _MOT.findall(valeur.upper()):  # « BL-CHT-… », « RETOUR-CHT-… » : sans leurs préfixes aussi
            parts = mot.split('-')
            mots.update('-'.join(parts[rang:]) for rang in range(len(parts)))
    elif not isinstance(valeur, (bytes, int, float, type(None))) and hasattr(valeur, '__iter__'):
        for element in valeur:
            _parcourir(element, ids, mots)


def _motif(company, lecteur, mots):
    """L'expression qui reconnaît les références non lues parmi ``mots``."""
    lisibles = chantiers_vus(company, lecteur)
    caches = lisibles.model.objects.filter(company=company, reference__in=mots).exclude(
        pk__in=lisibles.order_by().values('pk')).values_list('reference', flat=True) if mots else ()
    references = '|'.join(re.escape(r) for r in sorted(caches, key=len, reverse=True))
    return re.compile(
        r'(?<![\w-])(?:(?P<article>que\s+le|que|les|le|ce|des|du|de|au)\s+)?(?:chantiers?\s+)?'
        rf'(?:RETOUR-)?(?P<piece>(?:[a-z]+-)*)(?:{references})(?!\w|-\w)',
        re.IGNORECASE) if references else None


def _un_autre(trouve):
    """« du chantier X » → « d’un autre chantier » ; « le BL-X » → « le BL d’un autre chantier »."""
    article, piece = trouve['article'] or '', trouve['piece'].rstrip('-')
    if piece:
        return f"{article} {piece} d’{autres_chantiers(1)}".strip()
    liaisons = {'que': 'qu’', 'des': 'd’', 'du': 'd’', 'de': 'd’', 'au': 'à '}
    dit = liaisons.get(article.lower()[:3].strip(), '') + autres_chantiers(1)
    return dit[0].upper() + dit[1:] if article[:1].isupper() else dit


def _taire(valeur, tus, motif):
    if isinstance(valeur, dict):
        caches = {cle for cle in CITES if isinstance(valeur.get(cle), int) and valeur[cle] in tus}
        caches.update(NOMMENT if caches else ())
        return {cle: None if cle in caches else _taire(v, tus, motif) for cle, v in valeur.items()}
    if isinstance(valeur, str):
        if motif is None or not motif.search(valeur):
            return valeur
        return None if motif.fullmatch(valeur) else motif.sub(_un_autre, valeur)
    if isinstance(valeur, (list, tuple)):
        return [_taire(v, tus, motif) for v in valeur]
    return valeur


def taire(company, lecteur, donnees):
    """``donnees`` sans rien qui nomme ou désigne un chantier que ``lecteur`` ne
    lit pas. Deux lectures au plus, quel que soit le nombre de lignes."""
    if lecteur is None or company is None or gere_le_magasin(lecteur):
        return donnees
    ids, mots = set(), set()
    _parcourir(donnees, ids, mots)
    tus = ids - chantiers_lus(company, lecteur, ids) if ids else set()
    motif = _motif(company, lecteur, mots)
    return _taire(donnees, tus, motif) if tus or motif else donnees


class ChantiersDesAutresTus:
    """En tête d'une vue : ses réponses passent par :func:`taire` ; le fichier d'un
    chantier non lu répond 404. Une vue peut lever la règle
    pour un compte avec ``lit_tous_les_chantiers(user)``."""

    def _tait(self, user):
        leve = getattr(self, 'lit_tous_les_chantiers', None)
        return bool(getattr(user, 'company_id', None)) and not gere_le_magasin(user) and not (leve and leve(user))

    def __init_subclass__(cls, **kwargs):
        """``get_object`` et ``get_serializer`` ne sont posés que sur une vue qui les
        a déjà : en donner un à une vue qui n'en a pas ferait chercher à DRF
        (réponse à OPTIONS) un sérialiseur qui n'existe pas."""
        super().__init_subclass__(**kwargs)
        for nom in ('get_object', 'get_serializer'):
            if nom not in cls.__dict__ and hasattr(super(ChantiersDesAutresTus, cls), nom):
                setattr(cls, nom, getattr(ChantiersDesAutresTus, f'_tus_{nom}'))

    def _tus_get_object(self):
        self._objet = super(ChantiersDesAutresTus, self).get_object()
        return self._objet

    def _fichier_d_un_autre(self, user):
        """L'objet dont la vue rend le fichier est-il d'un chantier non lu ?"""
        objet = getattr(self, '_objet', None)
        ids = {getattr(objet, f'{cle}_id', None) for cle in LIENS} - {None}
        return bool(ids - chantiers_lus(user.company, user, ids)) if ids else False

    def finalize_response(self, request, response, *args, **kwargs):
        try:
            user = getattr(request, 'user', None)
        except APIException:
            # Refusée avant d'être authentifiée (format inconnu) : un jeton refusé ici
            # ne change pas la réponse déjà décidée, et il n'y a personne à qui taire.
            user = None
        if self._tait(user):
            if getattr(response, 'data', None) is not None:
                response.data = taire(user.company, user, response.data)
            elif not isinstance(response, Response) and self._fichier_d_un_autre(user):
                # Un PDF ou une étiquette ne se masque pas : il ne se donne pas.
                response = Response({'detail': 'Introuvable.'}, status=status.HTTP_404_NOT_FOUND)
        return super().finalize_response(request, response, *args, **kwargs)

    def _tus_get_serializer(self, *args, **kwargs):
        """Une valeur tue renvoyée telle quelle est remplacée par la vraie :
        modifier une ligne n'efface pas ce que le lecteur n'a pas pu lire."""
        user, corps = self.request.user, kwargs.get('data')
        instance = args[0] if args else kwargs.get('instance')
        if instance is not None and isinstance(corps, dict) and self._tait(user):
            reel = dict(super(ChantiersDesAutresTus, self).get_serializer(instance).data)
            tu = taire(user.company, user, reel)
            kwargs['data'] = {
                champ: reel[champ] if champ in reel and tu[champ] != reel[champ] and valeur == tu[champ] else valeur
                for champ, valeur in corps.items()}
        return super(ChantiersDesAutresTus, self).get_serializer(*args, **kwargs)


@lru_cache(maxsize=None)
def vue_qui_tait(viewset):
    """``viewset`` avec la règle en tête : une seule classe, même servie par deux routeurs."""
    return type(viewset.__name__, (ChantiersDesAutresTus, viewset), {
        '__module__': viewset.__module__, '__doc__': viewset.__doc__, '__qualname__': viewset.__qualname__})


class RouteurQuiTait(DefaultRouter):
    """Le routeur du Stock, des Achats et des Chantiers : toute vue enregistrée, présente ou
    à venir, suit la règle sans avoir à la redire."""

    def register(self, prefix, viewset, basename=None):
        super().register(prefix, vue_qui_tait(viewset), basename)
