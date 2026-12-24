"""Retrouver un chantier par un numéro de série (paramètre ``serie`` de la liste).

Un numéro vit à deux endroits : RELEVÉ sur une intervention
(``ComponentSerial.numero_serie``, onglet « N° série »), puis, à la mise en
service seulement, au PARC (``sav.Equipement.numero_serie``). La recherche ne
lisait que le parc : un numéro relevé sur le toit ne ramenait aucun chantier.
Ici, l'union des deux, en SQL, sans requête par ligne.

Le droit est celui qui garde l'onglet des séries de l'intervention
(``LectureDuModule`` sur ``InterventionViewSet``, sans octroi) : un code du
module ``installations``. Sans lui, le paramètre est ignoré et la réponse le
dit (``serie_ignoree``), sans rien laisser deviner de la valeur cherchée.
"""
from django.db.models import Exists, OuterRef, Q


def lit_les_series(user):
    """Ce compte lit-il les séries relevées ? Directeur, superutilisateur et
    comptes hérités sans rôle fin : toujours. Compte inconnu : non."""
    from authentication.permissions import peut_lire_module
    return user is not None and peut_lire_module(user, 'installations')


def serie_demandee(request):
    """Le fragment cherché, sans espaces autour ; ``''`` = pas de filtre."""
    return (request.query_params.get('serie') or '').strip()


def series_relevees():
    """Séries non vides des interventions non annulées (à borner à la société)."""
    from .models import ComponentSerial
    return (ComponentSerial.objects.filter(intervention__annulee=False)
            .exclude(numero_serie=''))


def filtrer_par_serie(qs, request):
    """``qs`` (DÉJÀ borné à la portée du compte) réduit aux chantiers dont un
    numéro de série, relevé ou au parc, contient le fragment demandé (casse
    ignorée). Sans fragment ou sans le droit : ``qs`` inchangé. Sous-requêtes,
    jamais de jointure : un chantier sort une seule fois."""
    from apps.sav.selectors_chantier import chantiers_par_fragment_de_serie
    fragment = serie_demandee(request)
    if not fragment or not lit_les_series(request.user):
        return qs
    relevee = series_relevees().filter(
        intervention__installation_id=OuterRef('pk'),
        company_id=OuterRef('company_id'), numero_serie__icontains=fragment)
    return qs.filter(
        Q(Exists(relevee))
        | Q(pk__in=chantiers_par_fragment_de_serie(request.user.company, fragment)))


def dire_serie_ignoree(corps, request):
    """Pose ``serie_ignoree`` à côté de ``count`` / ``results``, seulement si un
    fragment est demandé : vrai = liste NON filtrée, faute de droit."""
    if serie_demandee(request):
        corps['serie_ignoree'] = not lit_les_series(request.user)
