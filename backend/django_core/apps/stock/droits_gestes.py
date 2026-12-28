"""Qui fait et qui lit un geste de stock (L5 Stock, D9 et D12).

Le magasin fait tout ; le technicien charge et rend SON chantier seulement.
"""
from django.db.models import F, OuterRef, Q, Subquery, TextField, Value
from django.db.models.functions import Concat, StrIndex
from rest_framework.exceptions import PermissionDenied

from authentication.permissions import IsAnyRole
from core.permissions import _user_has_or_legacy

from .droits_magasin import REFUS_HORS_DE_SON_CHANTIER, gere_le_magasin

GESTES_DU_TERRAIN = ('intervention_gerer', 'installation_gerer')


def chantiers_lisibles(company, user):
    """Les chantiers de la société que ce compte peut voir au magasin."""
    from apps.installations.selectors_portee import chantiers_du_compte

    from .models import GesteStock
    chantiers = GesteStock._meta.get_field('installation').related_model.objects.filter(company=company)
    return chantiers if gere_le_magasin(user) else chantiers_du_compte(chantiers, user)


def chantiers_lus(company, lecteur, ids):
    """Parmi ``ids``, ceux qu'un refus peut nommer à ``lecteur`` (sans lecteur : tous)."""
    if lecteur is None:
        return set(ids)
    return set(chantiers_lisibles(company, lecteur).filter(pk__in=list(ids)).values_list('pk', flat=True))


def chantier_montre(company, lecteur, chantier):
    """``chantier`` si ``lecteur`` peut le lire (sans lecteur : toujours), sinon ``None``."""
    return chantier if chantier is not None and chantiers_lus(company, lecteur, [chantier.pk]) else None


def autres_chantiers(n):
    """Ce qu'on dit des ``n`` chantiers que le lecteur ne lit pas."""
    return 'un autre chantier' if n == 1 else 'd’autres chantiers'


def promis_lisibles(company, lecteur, lignes):
    """Les lignes « Promis à » : d'un chantier que ``lecteur`` ne lit pas, il
    reste la quantité, la date et les numéros ; ni nom, ni référence, ni lien."""
    lus = chantiers_lus(company, lecteur, [ligne['installation_id'] for ligne in lignes])
    tu = {'installation_id': None, 'reference': None, 'nom': autres_chantiers(1), 'ville': None, 'equipe': None}
    return [ligne if ligne['installation_id'] in lus else {**ligne, **{c: tu[c] for c in tu if c in ligne}}
            for ligne in lignes]


def chantier_tu(company, lecteur, cles, note=None):
    """Sous-requête : la référence du chantier que cite la ligne quand ``lecteur``
    ne le lit pas, nulle sinon. ``cles`` : conditions (``Q``) sur ce chantier ;
    ``note`` : le champ de texte de la ligne qui peut aussi le citer, entre espaces."""
    chantiers = chantiers_lisibles(company, lecteur).model.objects.filter(company=company)
    caches = chantiers.exclude(pk__in=chantiers_lisibles(company, lecteur).order_by().values('pk'))
    if note:
        mot = Concat(Value(' '), F('reference'), Value(' '), output_field=TextField())
        texte = Concat(Value(' '), OuterRef(note), Value(' '), output_field=TextField())
        caches = caches.annotate(cite=StrIndex(texte, mot))
        cles |= Q(cite__gt=0)
    return Subquery(caches.filter(cles).order_by('pk').values('reference')[:1])


def sans_le_nommer(texte, reference):
    """``texte`` où la référence d'un chantier non lu ne se lit plus."""
    return texte.replace(reference, autres_chantiers(1)) if texte else texte


def exiger_le_droit(company, user, installation):
    """403 si ce compte ne peut ni gérer le magasin ni agir pour CE chantier."""
    if gere_le_magasin(user):
        return
    du_terrain = any(_user_has_or_legacy(user, code) for code in GESTES_DU_TERRAIN)
    if (not du_terrain or installation is None
            or not chantiers_lisibles(company, user).filter(pk=installation.pk).exists()):
        raise PermissionDenied(REFUS_HORS_DE_SON_CHANTIER)


class PeutEchangerUnNumero(IsAnyRole):
    """Le magasin ou le terrain ; SON chantier se juge sur le corps (``exiger_le_droit``)."""

    def has_permission(self, request, view):
        return super().has_permission(request, view) and (
            gere_le_magasin(request.user)
            or any(_user_has_or_legacy(request.user, code) for code in GESTES_DU_TERRAIN))


def gestes_lisibles(company, user):
    """Un compte borné lit les gestes de ses chantiers et ceux de ses mains."""
    from core.scoping import visible_user_ids

    from .models import GesteStock
    gestes = GesteStock.objects.filter(company=company)
    if gere_le_magasin(user) or visible_user_ids(user) is None:
        return gestes
    return gestes.filter(
        Q(created_by=user) | Q(installation__in=chantiers_lisibles(company, user).order_by().values('pk')))
