"""DT-35 — les pièces d'une fiche en UNE liste (D-PP-19) : celles jointes à la
fiche, celles de ses devis, factures et chantiers, et les documents de la
bibliothèque. Rien n'est déplacé : chaque fichier reste où il est, avec ses
droits (``pieces_visibles`` pour les pièces jointes, ``documents_visible_to_user``
pour la bibliothèque).
"""
from django.contrib.contenttypes.models import ContentType
from django.db.models import Prefetch, Q

from . import selectors
from .auteur_document import depose_par_lien
from .models import DocumentLien, DocumentVersion
from .routage_source import CLE_CLIENT


def fiches_liees(user, **liens):
    """Fiches CRM, ventes et chantiers que ``user`` voit, via la porte de
    lecture de chaque module."""
    from apps.crm.selectors_libelles import fiches_a_pieces as du_crm
    from apps.installations.selectors_libelles import fiches_a_pieces as des_chantiers
    from apps.ventes.selectors_libelles import fiches_a_pieces as des_ventes

    from .appareils import fiches_a_pieces as du_parc
    chantier = liens.pop('chantier', None)
    return [*du_crm(user, **liens), *des_ventes(user, **liens), *des_chantiers(user, **liens),
            *du_parc(user, chantier=chantier, **liens)]


def fiches_de(user, model, objet):
    """La fiche elle-même, puis celles dont elle montre les pièces."""
    liens = {
        'crm.client': lambda: {'client': objet.pk},
        'crm.lead': lambda: {'lead': objet.pk},
        'installations.installation': lambda: {
            'devis': objet.devis_id, 'lead': objet.lead_id, 'chantier': objet.pk},
    }.get(model, dict)()
    autres = fiches_liees(user, **liens) if any(liens.values()) else []
    elle = {'model': model, 'id': objet.pk, 'libelle': '',
            'client': objet.pk if model == 'crm.client' else getattr(objet, 'client_id', None)}
    if model == 'facturation.facture':
        # La facture ouverte elle-même : ses rendus rangés se retrouvent par
        # sa référence, comme pour les factures liées (sinon KeyError → 500).
        elle['reference'] = objet.reference
    return [elle, *(f for f in autres if (f['model'], f['id']) != (model, objet.pk))]


def cibles(fiches):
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


def pieces_lisibles(user):
    """Pièces jointes de la société que ``user`` peut ouvrir, récentes d'abord."""
    from apps.records.models import Attachment
    from apps.records.views import pieces_visibles, sans_pieces_retirees, sans_sons_reserves

    qs = pieces_visibles(Attachment.objects.filter(company_id=user.company_id), user)
    return sans_pieces_retirees(sans_sons_reserves(qs, user)).select_related(
        'uploaded_by', 'content_type').order_by('-created_at')


def ligne_de_piece(piece, user, fiche):
    from apps.records.corbeille_pieces import peut_retirer
    from apps.records.selectors import creneau_du_nom, nom_lu

    nom = nom_lu(piece, user)
    # La règle de ``records.renommer_pieces`` : un administrateur, ou qui a ajouté la pièce.
    peut_renommer = bool(user.is_admin_role or piece.uploaded_by_id == user.pk)
    return {
        'source': 'piece', 'id': piece.pk, 'nom': type(nom)(nom[len(creneau_du_nom(piece)):]), 'mime': piece.mime,
        'taille': piece.size, 'date': piece.created_at, 'auteur': _nom_de(piece.uploaded_by),
        'origine': _origine(fiche), 'client_nom': (fiche or {}).get('client_nom', ''),
        'url': f'/api/django/records/attachments/{piece.pk}/download/',
        'lien': None, 'peut_retirer': peut_retirer(piece, user), 'peut_renommer': peut_renommer,
    }


def avec_details(documents):
    return documents.select_related('created_by').prefetch_related(
        'liens__content_type', Prefetch('versions', queryset=DocumentVersion.objects.order_by('-version')))


def ligne_de_document(document, fiche, lien=None):
    version = next(iter(document.versions.all()), None)
    return {
        'source': 'document', 'id': document.pk, 'nom': document.nom,
        'mime': version.mime if version else '', 'taille': version.size if version else 0,
        'date': document.created_at,
        'auteur': _nom_de(document.created_by) or depose_par_lien(document) or '',
        'origine': _origine(fiche), 'client_nom': (fiche or {}).get('client_nom', ''),
        'url': (f'/api/django/ged/versions/{version.pk}/apercu/' if version else document.url_externe),
        'lien': lien, 'peut_retirer': False, 'peut_renommer': False,
    }


def _pieces_jointes(user, critere, index):
    return [ligne_de_piece(piece, user, index.get((piece.content_type_id, piece.object_id)))
            for piece in pieces_lisibles(user).filter(critere)]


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


def tient_a(fiches, critere):
    """Critère sur les documents : liés à l'une de ``fiches``, rendu d'une de
    leurs factures, ou produits pour un de leurs clients."""
    return (
        Q(pk__in=DocumentLien.objects.filter(critere).values('document_id'))
        | Q(custom_data__routage_reference__in=[
            f['reference'] for f in fiches if f['model'] == 'facturation.facture'])
        | Q(**{f'custom_data__{CLE_CLIENT}__in': [f['id'] for f in fiches if f['model'] == 'crm.client']}))


def _documents(user, critere, index, fiches):
    factures = {f['reference']: f for f in fiches if f['model'] == 'facturation.facture'}
    clients = {str(f['id']): f for f in fiches if f['model'] == 'crm.client'}
    lignes = []
    for document in avec_details(selectors.documents_visible_to_user(user).filter(tient_a(fiches, critere))):
        liens = list(document.liens.all())
        fiche = _fiche_du_document(document, liens, index, factures, clients)
        if fiche is not None:
            lignes.append(ligne_de_document(document, fiche, next(
                (lien.pk for lien in liens if not fiche['libelle']
                 and index.get((lien.content_type_id, lien.object_id)) is fiche), None)))
    return lignes


def pieces_de_la_fiche(user, model, objet):
    """Toutes les pièces de ``objet`` que ``user`` peut ouvrir, récentes d'abord."""
    fiches = fiches_de(user, model, objet)
    critere, index = cibles(fiches)
    lignes = _pieces_jointes(user, critere, index) + _documents(user, critere, index, fiches)
    return sorted(lignes, key=lambda ligne: ligne['date'], reverse=True)
