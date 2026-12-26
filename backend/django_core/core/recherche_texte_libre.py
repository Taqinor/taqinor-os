"""Chercher sans confirmer un montant masqué (``core.texte_libre``).

Pour un compte qui ne voit pas les montants de vente, une ligne trouvée par la
seule partie masquée d'un texte n'est pas rendue : la recherche dirait le
montant. L'auteur du texte, qui le lit en clair, la retrouve.
"""
from django.db.models import Q
from rest_framework.filters import SearchFilter

from . import montants_ecrits as M
from .recherche_fts import _JETON, sans_accents
from .texte_libre import est_auteur, lecteur, masque

#: Une valeur qui peut porter un montant : un chiffre, ou une somme en lettres.
_PEUT_PORTER_UN_MONTANT = r'[0-9]|dirham|euro|million|milliard|mille|dh|mad|درهم|دراهم'


def _trouve(textes, terme):
    """``terme`` se lit-il dans ``textes`` ? Tel quel, ou mot par mot en début
    de mot (recherche plein-texte), sans tenir compte des accents."""
    lu = sans_accents('\n'.join(textes)).casefold()
    cherche = sans_accents(terme).casefold()
    if cherche in lu:
        return True
    mots, lus = _JETON.findall(cherche), _JETON.findall(lu)
    return bool(mots) and all(any(x.startswith(m) for x in lus) for m in mots)


def _affiche(valeur):
    """La valeur telle qu'elle est lue, la place du montant laissée vide."""
    return M.sans_montant(valeur, ' ', expression=True) if M.portees(valeur) else valeur


def lu_seulement_dans_un_montant(valeurs, terme):
    """``terme`` est dans les ``valeurs`` enregistrées mais plus dans ce que ce
    lecteur en lit."""
    return _trouve(valeurs, terme) and not _trouve([_affiche(v) for v in valeurs], terme)


def _textes_des_lignes(qs, champs):
    """``{pk: {champ: [valeurs]}}`` des lignes de ``qs`` dont un des ``champs``
    peut porter un montant (une requête)."""
    critere = Q()
    for champ in champs:
        critere |= Q(**{f'{champ}__iregex': _PEUT_PORTER_UN_MONTANT})
    candidats = qs.model._default_manager.filter(
        pk__in=qs.order_by().values('pk')).filter(critere).values_list('pk', flat=True)
    lignes = {}
    for pk, *valeurs in qs.model._default_manager.filter(
            pk__in=candidats).values_list('pk', *champs):
        textes = lignes.setdefault(pk, {champ: [] for champ in champs})
        for champ, valeur in zip(champs, valeurs):
            if isinstance(valeur, str) and valeur:
                textes[champ].append(valeur)
    return lignes


def sans_trouvailles_masquees(qs, termes, champs, user=None):
    """PUBLIC — ``qs``, déjà filtré par la recherche des ``termes`` dans les
    ``champs``, sans les lignes que ce lecteur n'a trouvées que par un montant
    masqué. Inchangé pour qui voit les montants."""
    user = lecteur(user)
    if not champs or not termes or not masque(user):
        return qs
    caches = {}
    for pk, textes in _textes_des_lignes(qs, champs).items():
        valeurs = [v for liste in textes.values() for v in liste]
        for terme in termes:
            if lu_seulement_dans_un_montant(valeurs, terme):
                caches.setdefault(pk, []).append(terme)
    if not caches:
        return qs
    # L'auteur d'un texte le lit en clair : ses lignes restent trouvables.
    for objet in qs.model._default_manager.filter(pk__in=list(caches)):
        ecrits = [getattr(objet, c) or '' for c in champs
                  if '__' not in c and est_auteur(objet, c, user)]
        if all(_trouve(ecrits, terme) for terme in caches[objet.pk]):
            del caches[objet.pk]
    return qs.exclude(pk__in=list(caches)) if caches else qs


class RechercheSansMontant(SearchFilter):
    """``?search=`` d'une liste, sans les lignes trouvées par un montant masqué."""

    def filter_queryset(self, request, queryset, view):
        return sans_trouvailles_masquees(
            super().filter_queryset(request, queryset, view),
            self.get_search_terms(request),
            [c.lstrip('^=@$') for c in self.get_search_fields(view, request) or ()],
            request.user)
