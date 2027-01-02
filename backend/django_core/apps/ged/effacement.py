"""Une personne effacée (loi 09-08) : ses liens de documents sont coupés aussitôt.

Partages, dépôts et signatures ouverts sur les documents de ses fiches ne
répondent plus. Les documents et les preuves de signature restent, selon leur
durée de conservation.
"""
from django.apps import apps
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import FieldDoesNotExist
from django.db import transaction
from django.db.models import Q
from django.db.models.functions import Now
from django.db.models.signals import post_save
from django.dispatch import receiver

from core.events import lead_erased

from .routage_source import CLE_CLIENT

#: Comment une fiche (devis, chantier, ticket…) mène à la personne.
CHEMINS = ('', 'devis__', 'facture__', 'installation__', 'chantier__', 'lead__')


def _existe(modele, chemin):
    """Vrai si ``chemin`` (« devis__client ») suit de vraies relations."""
    for nom in chemin.split('__'):
        try:
            modele = modele._meta.get_field(nom).related_model
        except FieldDoesNotExist:
            return False
        if modele is None:
            return False
    return True


def chemins_vers(modele, quoi):
    """Les relations de ``modele`` qui mènent à ``quoi`` (« client » ou « lead »)."""
    directs = ['client_vente'] if quoi == 'client' else []  # un appareil vendu au comptoir, sans chantier
    return [chemin for chemin in [f'{c}{quoi}' for c in CHEMINS] + directs
            if _existe(modele, chemin) and modele._meta.get_field(chemin.split('__')[0]).concrete]


def _fiches_de(type_de_fiche, quoi, pk):
    """Les fiches d'un type qui tiennent à la personne ; ``None`` si aucune ne peut."""
    modele = type_de_fiche.model_class()
    if modele is None:
        return None
    if modele._meta.label_lower == f'crm.{quoi}':
        return [pk]
    critere = Q(pk__in=[])
    for chemin in chemins_vers(modele, quoi):
        critere |= Q(**{chemin: pk})
    return modele._base_manager.filter(critere).values('pk') if critere.children else None


def _prospect_devenu_client(quoi, pk):
    """Le prospect s'efface, le client qu'il est devenu reste : ses affaires gardent leurs liens."""
    return quoi == 'lead' and apps.get_model('crm', 'Lead')._base_manager.filter(
        pk=pk, client__is_anonymized=False).exists()


def _critere_des_fiches(company, quoi, pk):
    """``Q(content_type, object_id)`` : la personne et tout ce qui tient à elle."""
    if _prospect_devenu_client(quoi, pk):
        return Q(content_type=ContentType.objects.get_by_natural_key('crm', 'lead'), object_id=pk)
    from .models import DemandeDocument, DocumentLien
    types = {lie for modele in (DocumentLien, DemandeDocument) for lie in modele.objects.filter(
        company=company, content_type__isnull=False).order_by().values_list('content_type_id', flat=True).distinct()}
    critere = Q(pk__in=[])
    for type_de_fiche in ContentType.objects.filter(pk__in=types):
        fiches = _fiches_de(type_de_fiche, quoi, pk)
        if fiches is not None:
            critere |= Q(content_type=type_de_fiche, object_id__in=fiches)
    return critere


def _documents(company, quoi, pk, fiches):
    from .models import Document, DocumentLien
    factures = apps.get_model('facturation', 'Facture')
    # Le certificat d'un fabricant couvre les appareils de plusieurs clients : effacer l'un
    # ne coupe pas ce que l'autre reçoit. Relié à la personne elle-même, il est coupé.
    liens, appareils = DocumentLien.objects.filter(company=company), Q(
        content_type=ContentType.objects.get_by_natural_key('sav', 'equipement'))
    ailleurs = liens.filter(appareils).exclude(fiches).values('document_id')
    critere = Q(pk__in=liens.filter(fiches).exclude(appareils, document__in=ailleurs).values('document_id'))
    siennes = factures._base_manager.filter(company=company, **{quoi: pk}).exclude(reference='')
    if not _prospect_devenu_client(quoi, pk):
        critere |= Q(custom_data__routage_reference__in=list(siennes.values_list('reference', flat=True)))
    if quoi == 'client':
        critere |= Q(contact_id=pk) | Q(**{f'custom_data__{CLE_CLIENT}__in': [pk, str(pk)]})
    return Document.objects.filter(critere, company=company).values('pk')


@transaction.atomic
def couper_les_liens(company, quoi, pk):
    """Coupe tout lien public tenant à la personne (``quoi`` : client ou lead)."""
    from .models import (
        DEMANDE_DOC_ANNULEE, DEMANDE_DOC_EN_ATTENTE, SIGNATURE_ANNULE, SIGNATURE_EN_ATTENTE, DemandeDocument,
        DemandeSignatureDocument, DepotPublic, PartageGed,
    )
    fiches = _critere_des_fiches(company, quoi, pk)
    documents = list(_documents(company, quoi, pk, fiches).values_list('pk', flat=True))
    PartageGed.objects.filter(
        Q(document__in=documents) | Q(pk__in=PartageGed.objects.filter(autres_documents__in=documents).values('pk')),
        company=company, actif=True).update(actif=False, updated_at=Now())
    demandes = DemandeDocument.objects.filter(fiches, company=company)
    DepotPublic.objects.filter(
        pk__in=demandes.values('depot_id'), actif=True).update(actif=False, updated_at=Now())
    demandes.filter(statut=DEMANDE_DOC_EN_ATTENTE).update(statut=DEMANDE_DOC_ANNULEE, updated_at=Now())
    signatures = DemandeSignatureDocument.objects.filter(company=company, document__in=documents)
    signatures.filter(statut=SIGNATURE_EN_ATTENTE).update(
        statut=SIGNATURE_ANNULE, annule_le=Now(), updated_at=Now())
    # Une demande déjà signée montrait encore son document par son lien.
    signatures.filter(Q(expires_at__isnull=True) | Q(expires_at__gt=Now())).update(expires_at=Now())


@receiver(post_save, sender='crm.Client', dispatch_uid='ged_client_efface_coupe_ses_liens')
def _client_efface(sender, instance, raw=False, **kwargs):
    if not raw and getattr(instance, 'is_anonymized', False):
        couper_les_liens(instance.company, 'client', instance.pk)


@receiver(lead_erased, dispatch_uid='ged_lead_efface_coupe_ses_liens')
def _lead_efface(sender, company=None, crm_lead_id=None, **kwargs):
    if company and crm_lead_id:
        couper_les_liens(company, 'lead', crm_lead_id)
