"""DT-35 — les pièces d'une fiche en UNE liste (D-PP-19) : celles jointes à la
fiche, celles de ses devis, factures et chantiers, et les documents de la
bibliothèque. Rien n'est déplacé : chaque fichier reste où il est, avec ses
droits (``pieces_visibles`` pour les pièces jointes, ``documents_visible_to_user``
pour la bibliothèque).
"""
from django.contrib.contenttypes.models import ContentType
from django.db.models import Prefetch, Q

from . import selectors
from .models import DocumentLien, DocumentVersion
from .routage_source import CLE_CLIENT


def _fiches_liees(user, **liens):
    """Fiches CRM, ventes et chantiers que ``user`` voit, via la porte de
    lecture de chaque module."""
    from apps.crm.selectors_libelles import fiches_a_pieces as du_crm
    from apps.installations.selectors_libelles import fiches_a_pieces as des_chantiers
    from apps.ventes.selectors_libelles import fiches_a_pieces as des_ventes
    return [*du_crm(user, **liens), *des_ventes(user, **liens), *des_chantiers(user, **liens)]


def fiches_de(user, model, objet):
    """La fiche elle-même, puis celles dont elle montre les pièces."""
    liens = {
        'crm.client': lambda: {'client': objet.pk},
        'crm.lead': lambda: {'lead': objet.pk},
        'installations.installation': lambda: {'devis': objet.devis_id, 'lead': objet.lead_id},
    }.get(model, dict)()
    autres = _fiches_liees(user, **liens) if any(liens.values()) else []
    elle = {'model': model, 'id': objet.pk, 'libelle': '',
            'client': objet.pk if model == 'crm.client' else getattr(objet, 'client_id', None)}
    return [elle, *(f for f in autres if (f['model'], f['id']) != (model, objet.pk))]


def _cibles(fiches):
    """(critère sur ``content_type``/``object_id``, fiche par cible)."""
    par_modele = {}
    for fiche in fiches:
        par_modele.setdefault(fiche['model'], {})[fiche['id']] = fiche
    critere, index = Q(pk__in=[]), {}
    for model, trouvees in par_modele.items():
        type_id = ContentType.objects.get_by_natural_key(*model.split('.')).pk
        critere |= Q(content_type_id=type_id, object_id__in=list(trouvees))
        index.update({(type_id, pk): fiche for pk, fiche in trouvees.items()})
    return critere, index


def _nom_de(compte):
    return (compte.get_full_name() or compte.username) if compte else ''


def _origine(fiche):
    if not fiche or not fiche['libelle']:
        return None  # la fiche ouverte elle-même
    return {cle: fiche[cle] for cle in ('model', 'id', 'libelle')}


def _pieces_jointes(user, critere, index, q=''):
    from apps.records.corbeille_pieces import peut_retirer
    from apps.records.models import Attachment
    from apps.records.selectors import nom_lu
    from apps.records.views import pieces_visibles, sans_pieces_retirees, sans_sons_reserves

    if q:
        critere |= Q(filename__icontains=q)
    qs = Attachment.objects.filter(critere, company_id=user.company_id)
    qs = sans_pieces_retirees(sans_sons_reserves(pieces_visibles(qs, user), user))
    return [{
        'source': 'piece', 'id': piece.pk, 'nom': nom_lu(piece, user), 'mime': piece.mime,
        'taille': piece.size, 'date': piece.created_at, 'auteur': _nom_de(piece.uploaded_by),
        'origine': _origine(index.get((piece.content_type_id, piece.object_id))),
        'url': f'/api/django/records/attachments/{piece.pk}/download/',
        'lien': None, 'peut_retirer': peut_retirer(piece, user),
    } for piece in qs.select_related('uploaded_by')]


def _fiche_du_document(document, liens, index, factures, clients):
    """La fiche à laquelle le document tient : un lien posé, la facture dont il
    est le rendu, ou le client pour qui il a été produit ; ``None`` sinon."""
    poses = [index[cle] for lien in liens if (cle := (lien.content_type_id, lien.object_id)) in index]
    if poses:  # lié à la fiche ouverte d'abord
        return min(poses, key=lambda fiche: bool(fiche['libelle']))
    donnees = document.custom_data if isinstance(document.custom_data, dict) else {}
    client = str(donnees.get(CLE_CLIENT) or '')
    facture = factures.get(donnees.get('routage_reference'))
    if facture and client in ('', str(facture['client'])):
        return facture
    return clients.get(client)


def _documents(user, critere, index, fiches):
    factures = {f['reference']: f for f in fiches if f['model'] == 'facturation.facture'}
    clients = {str(f['id']): f for f in fiches if f['model'] == 'crm.client'}
    qs = selectors.documents_visible_to_user(user).filter(
        Q(pk__in=DocumentLien.objects.filter(critere).values('document_id'))
        | Q(custom_data__routage_reference__in=list(factures))
        | Q(**{f'custom_data__{CLE_CLIENT}__in': [f['id'] for f in fiches if f['model'] == 'crm.client']})
    ).select_related('created_by').prefetch_related(
        'liens', Prefetch('versions', queryset=DocumentVersion.objects.order_by('-version')))
    lignes = []
    for document in qs:
        liens = list(document.liens.all())
        fiche = _fiche_du_document(document, liens, index, factures, clients)
        if fiche is None:
            continue
        version = next(iter(document.versions.all()), None)
        sur_elle = next((lien.pk for lien in liens if not fiche['libelle']
                         and index.get((lien.content_type_id, lien.object_id)) is fiche), None)
        lignes.append({
            'source': 'document', 'id': document.pk, 'nom': document.nom,
            'mime': version.mime if version else '', 'taille': version.size if version else 0,
            'date': document.created_at, 'auteur': _nom_de(document.created_by),
            'origine': _origine(fiche),
            'url': f'/api/django/ged/documents/{document.pk}/apercu/',
            'lien': sur_elle, 'peut_retirer': False,
        })
    return lignes


def pieces_de_la_fiche(user, model, objet):
    """Toutes les pièces de ``objet`` que ``user`` peut ouvrir, récentes d'abord."""
    fiches = fiches_de(user, model, objet)
    critere, index = _cibles(fiches)
    lignes = _pieces_jointes(user, critere, index) + _documents(user, critere, index, fiches)
    return sorted(lignes, key=lambda ligne: ligne['date'], reverse=True)
