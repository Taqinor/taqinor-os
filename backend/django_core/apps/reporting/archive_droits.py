"""D4 — ce que l'archive offre est ce que la route du document accepte.

L'archive ne porte aucune règle d'accès à elle : elle interroge la vue vers
laquelle ``download_url`` pointe, avec SES permissions et SA portée. Changer la
garde de la route change donc ce que l'archive propose."""
from copy import copy

from django.http import QueryDict
from django.urls import resolve
from rest_framework.request import Request


def _vue_du_document(url, user, brute):
    """``(vue, pk)`` de la route ``url`` prête à être interrogée en GET, sans
    les paramètres de l'archive (``?type=``, ``?sort=``, ``?export=``)."""
    route = resolve(url)
    brute = copy(brute)
    brute.GET, brute.method = QueryDict(), 'GET'
    requete = Request(brute)
    requete.user = user
    vue = route.func.cls(**route.func.initkwargs)
    vue.request, vue.args, vue.kwargs = requete, route.args, route.kwargs
    vue.format_kwarg = None
    vue.action = (getattr(route.func, 'actions', None) or {}).get('get')
    return vue, int(route.kwargs['pk'])


def _accepte(vue):
    return all(garde.has_permission(vue.request, vue)
               for garde in vue.get_permissions())


def _dans_la_portee(vue, pks):
    """Ceux de ``pks`` que ``get_object()`` de la vue trouverait : une requête.
    Une vue sans queryset (papiers de pose) borne le chantier par la portée que
    l'archive a déjà appliquée."""
    if not hasattr(vue, 'get_queryset'):
        return pks
    lus = vue.filter_queryset(vue.get_queryset()).filter(pk__in=pks)
    return set(lus.order_by().values_list('pk', flat=True))


def poser_les_droits(docs, request):
    """Pose ``pdf_permis`` sur chaque pièce : l'aperçu ET le téléchargement,
    servis par la même route. Une pièce refusée perd son ``download_url`` ;
    ``has_pdf`` continue de dire si le PDF existe."""
    par_route = {}
    for doc in docs:
        doc['pdf_permis'] = bool(doc['download_url']) and doc.get('pdf_permis', True)
        if doc['pdf_permis']:
            vue, pk = _vue_du_document(
                doc['download_url'], request.user, request._request)
            par_route.setdefault((type(vue), vue.action), (vue, []))[1].append((pk, doc))
    for vue, pieces in par_route.values():
        ouvertes = (_dans_la_portee(vue, {pk for pk, _ in pieces})
                    if _accepte(vue) else ())
        for pk, doc in pieces:
            doc['pdf_permis'] = pk in ouvertes
    for doc in docs:
        if not doc['pdf_permis']:
            doc['download_url'] = None
    return docs
