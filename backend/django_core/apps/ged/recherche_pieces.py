"""DT-39 — la recherche de la bibliothèque trouve aussi les pièces jointes des
fiches, selon les droits : un nom de client ramène sa facture et la photo de son
lead. Mêmes portes que le volet d'une fiche (``pieces_fiche``).
"""
from django.db.models import OuterRef, Q, Subquery, prefetch_related_objects

from core.scoping import portee_memorisee

from . import selectors
from .models import DocumentVersion
from .mots_recherche import document_dit, piece_dit, termes
from .pieces_fiche import (
    avec_details, cibles, fiches_de, fiches_liees, ligne_de_document, ligne_de_piece, pieces_lisibles, tient_a,
)
from .routage_source import CLE_CLIENT

LIMITE = 200


def _par_mot(user, q):
    """(critère des pièces jointes, critère des documents) : chaque mot se lit sur
    le fichier (nom, date, nature) ou dans le nom de sa fiche (client, référence)."""
    des_pieces, des_documents = Q(), Q()
    for terme in termes(q):
        cherche = {'telephone': terme.telephone} if terme.telephone else {'q': terme.ecritures[0]}
        fiches = [] if terme.jours else fiches_liees(user, **cherche)
        critere, _index = cibles(fiches)
        des_pieces &= piece_dit(terme) | critere
        des_documents &= document_dit(terme) | tient_a(fiches, critere)
    return des_pieces or Q(pk__in=[]), des_documents or Q(pk__in=[])  # « , » seule ne dit rien


def _cle_du_document(document):
    """La fiche à laquelle le document tient : un lien posé, sinon son client."""
    lien = next(iter(document.liens.all()), None)
    if lien:
        return _modele(lien), lien.object_id
    donnees = document.custom_data if isinstance(document.custom_data, dict) else {}
    client = str(donnees.get(CLE_CLIENT) or '')
    return ('crm.client', int(client)) if client.isdigit() else None


def _modele(ligne):
    return f'{ligne.content_type.app_label}.{ligne.content_type.model}'


def _fiches_par_cle(user, cles):
    """Les fiches nommées par ``cles``, pour celles que ``user`` voit."""
    demandees = {}
    for model, pk in filter(None, cles):
        demandees.setdefault(model, set()).add(pk)
    return {(f['model'], f['id']): f for f in fiches_liees(user, fiches=demandees)} if demandees else {}


def _du_type(mime, voulu):
    photo, pdf = Q(**{f'{mime}__startswith': 'image/'}), Q(**{mime: 'application/pdf'})
    return {'photo': photo, 'pdf': pdf, 'autre': ~photo & ~pdf}[voulu]


def _filtrer(pieces, documents, user, *, client=None, type=None, depuis=None, jusqua=None, tag=None):
    """DT-42 — client, type, dates et étiquette, cumulés."""
    if client:
        fiches = fiches_de(user, 'crm.client', client)
        critere, _index = cibles(fiches)
        pieces, documents = pieces.filter(critere), documents.filter(tient_a(fiches, critere))
    if type:
        documents = documents.annotate(mime_lu=Subquery(DocumentVersion.objects.filter(
            document=OuterRef('pk')).order_by('-version').values('mime')[:1]))
        pieces, documents = pieces.filter(_du_type('mime', type)), documents.filter(_du_type('mime_lu', type))
    bornes = {cle: jour for cle, jour in (
        ('created_at__date__gte', depuis), ('created_at__date__lte', jusqua)) if jour}
    pieces, documents = pieces.filter(**bornes), documents.filter(**bornes)
    if tag:
        pieces, documents = pieces.none(), documents.filter(tag_assignments__tag_id=tag).distinct()
    return pieces, documents


@portee_memorisee()
def rechercher(user, q='', **filtres):
    """``(total, lignes)`` : les ``LIMITE`` plus récentes, même forme que le volet."""
    pieces, documents = pieces_lisibles(user), selectors.documents_visible_to_user(user)
    if q:
        des_pieces, des_documents = _par_mot(user, q)
        pieces = pieces.filter(des_pieces)
        documents = documents.filter(
            des_documents | Q(pk__in=selectors.search_documents(user, q).order_by().values('pk')))
    pieces, documents = _filtrer(pieces, documents, user, **filtres)
    total = pieces.count() + documents.count()
    pieces = [(piece, (_modele(piece), piece.object_id)) for piece in pieces[:LIMITE]]
    documents = [(document, _cle_du_document(document))
                 for document in avec_details(documents.order_by('-created_at')[:LIMITE])]
    fiches = _fiches_par_cle(user, [cle for _ligne, cle in pieces + documents])
    lignes = ([ligne_de_piece(piece, user, fiches.get(cle)) for piece, cle in pieces]
              + [ligne_de_document(document, fiches.get(cle)) for document, cle in documents])
    return total, sorted(lignes, key=lambda ligne: ligne['date'], reverse=True)[:LIMITE]


class ClientDesDocumentsMixin:
    """DT-44 — la liste des documents dit le client de chacun, lu en une fois
    pour la page, et seulement s'il tient à une fiche que l'on peut ouvrir."""

    def dispatch(self, request, *args, **kwargs):
        # Pas `list` : la redéfinir sortirait la liste du contrat d'API versionné.
        if request.method != 'GET':
            return super().dispatch(request, *args, **kwargs)
        with portee_memorisee():
            return super().dispatch(request, *args, **kwargs)

    def paginate_queryset(self, queryset):
        page = super().paginate_queryset(queryset)
        if page and self.action == 'list':
            prefetch_related_objects(page, 'liens__content_type')
            cles = [_cle_du_document(document) for document in page]
            fiches = _fiches_par_cle(self.request.user, cles)
            for document, cle in zip(page, cles):
                document.client_nom = (fiches.get(cle) or {}).get('client_nom', '')
        return page
