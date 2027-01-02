"""DT-55 — « déjà là, sur… » : le fichier qu'on dépose existe déjà dans la
bibliothèque, sur un autre document. L'avis ne nomme que ce que la personne a le
droit de voir ; rien n'est refusé, elle relie l'existant ou elle continue.
"""
from .models import DocumentVersion
from .recherche_pieces import _cle_du_document, _fiches_par_cle
from .selectors import document_ids_visibles


def document_identique(user, empreinte):
    """Le plus récent document visible qui porte ce contenu, ou ``None``."""
    version = (DocumentVersion.objects
               .filter(company_id=user.company_id, checksum=empreinte, document__in=document_ids_visibles(user))
               .select_related('document__folder').prefetch_related('document__liens__content_type')
               .order_by('-created_at', '-pk').first())
    if version is None:
        return None
    document = version.document
    fiche = _fiches_par_cle(user, [_cle_du_document(document)]).get(_cle_du_document(document))
    return {
        'id': document.pk, 'nom': document.nom,
        'endroit': (fiche or {}).get('libelle') or f'dossier {document.folder.nom}',
        'url': f'/api/django/ged/versions/{version.pk}/apercu/',
    }
