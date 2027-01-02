"""La langue du client à qui un lien public est destiné (DT-57).

Lue DEPUIS le lien : la fiche du client, ou la fiche (devis, chantier, ticket…)
qui mène à lui. Le français si rien ne désigne un client, ou si le lien en
touche plusieurs qui n'ont pas la même langue.
"""
from django.apps import apps

from .effacement import CHEMINS, _existe
from .models import DemandeDocument, DocumentLien
from .partage_plusieurs import documents_du_partage
from .routage_source import CLE_CLIENT

FRANCAIS = 'fr'


def _clients_de_la_fiche(lien):
    """Identifiants des clients d'une fiche liée (``content_type`` + ``object_id``)."""
    modele = lien.content_type.model_class() if lien.content_type_id else None
    if modele is None:
        return set()
    if modele._meta.label_lower == 'crm.client':
        return {lien.object_id}
    chemins = [f'{c}client' for c in CHEMINS if _existe(modele, f'{c}client')
               and modele._meta.get_field(f'{c}client'.split('__')[0]).concrete]
    if not chemins:
        return set()
    ligne = modele._base_manager.filter(pk=lien.object_id).values_list(*chemins).first()
    return {pk for pk in ligne or () if pk}


def _clients(documents, fiches):
    clients = {d.contact_id for d in documents if d.contact_id}
    for document in documents:
        route = str((document.custom_data or {}).get(CLE_CLIENT) or '')
        clients |= {int(route)} if route.isdigit() else set()
    for lien in fiches:
        clients |= _clients_de_la_fiche(lien)
    return clients


def langue_du_lien(lien):
    """« ar » ou « fr » pour un partage, un dépôt ou une demande de signature."""
    if lien._meta.model_name == 'depotpublic':
        documents, fiches = [], list(DemandeDocument.objects.filter(depot=lien).select_related('content_type'))
    else:
        documents = ([lien.document] if lien._meta.model_name != 'partageged' else documents_du_partage(lien))
        fiches = list(DocumentLien.objects.filter(document__in=documents).select_related('content_type'))
    langues = set(apps.get_model('crm', 'Client').objects.filter(
        pk__in=_clients(documents, fiches), company=lien.company,
    ).values_list('langue_document', flat=True))
    return langues.pop() if len(langues) == 1 else FRANCAIS
