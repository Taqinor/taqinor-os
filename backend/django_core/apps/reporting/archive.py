"""Archive documentaire (lecture seule) — N32.

Agrège tous les documents d'un client ou d'un chantier (devis, factures,
avoirs, bons de commande + documents post-vente du chantier) et renvoie, pour
chacun, l'URL de téléchargement de l'endpoint EXISTANT qui régénère le PDF à la
demande. Aucune écriture, aucun prix d'achat / marge n'est exposé.

Tout est filtré par société (multi-tenant) : un id d'une autre société renvoie
404.

Filtres (L862) : ?type=<type> restreint à un type de document, ?sort=asc|desc
trie par date (récent d'abord par défaut) — le compte reflète le filtre.
Export (L864) : ?export=xlsx renvoie la liste filtrée (type/référence/date) en
.xlsx, scopé société, sans aucun prix d'achat / marge.
"""
from datetime import datetime

from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import IsResponsableOrAdmin
from .gardes_lecture import lecture_source  # ADRG70
from .services import borner_portee  # ALEC22 — portée du rôle
from core.scoping import scope_client_queryset
from apps.roles.permissions import DroitDeLaGrille, IsInternalWriterOrPortalClientOwner  # ASEC50
from apps.crm.models import Client
from apps.documents.selectors import motif_du_refus
from apps.ventes.gardes_lecture import LectureVentesHorsPortail
from apps.ventes.models import Devis, Facture, Avoir, BonCommande
from apps.installations.models import Installation
from apps.installations.selectors_portee import chantiers_du_compte
from .export_fichier import PARAM_SORTIE, export_xlsx, valider_sortie
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as drf_serializers
from drf_spectacular.utils import inline_serializer

# Libellés FR des types de document (miroir de archiveDocs.js côté front).
TYPE_LABELS = {
    'devis': 'Devis',
    'facture': 'Facture',
    'avoir': 'Avoir',
    'bon_commande': 'Bon de commande',
    'pv_reception': 'PV de réception',
    'bon_livraison': 'Bon de livraison',
    'dossier_remise': 'Dossier de remise',
    'attestation': 'Attestation',
}


# D4 — les gardes de la route qui OUVRE chaque document de vente ; un test sans
# base les compare à celles que la route applique vraiment.
GARDES_OUVERTURE = {
    'devis': (IsInternalWriterOrPortalClientOwner, LectureVentesHorsPortail),
    'facture': (IsResponsableOrAdmin, DroitDeLaGrille('ventes_pdf')),
    'avoir': (IsResponsableOrAdmin, DroitDeLaGrille('ventes_pdf')),
}


def _co(user):
    """Kwargs de filtre société, ou None si accès refusé."""
    if user.company_id:
        return {'company': user.company}
    if user.is_superuser:
        return {}
    return None


def _doc(type_, label, reference, dt, url, peut_ouvrir=True):
    """Forme une entrée de document typée pour l'archive.

    ``has_pdf`` (L863) indique explicitement si un PDF téléchargeable existe —
    le front affiche « Pas de PDF » plutôt qu'une affordance morte quand non.
    ``peut_ouvrir`` (D4) dit si CE compte peut l'ouvrir : « Aperçu » n'est
    offert que sur un document que sa route rendrait.
    """
    return {
        'type': type_,
        'label': label,
        'reference': reference or '',
        'date': dt.isoformat() if dt else None,
        'download_url': url,
        'has_pdf': bool(url),
        'peut_ouvrir': bool(url) and peut_ouvrir,
    }


def _apply_filters(docs, request):
    """Filtre par ?type= et trie par ?sort=asc|desc (récent d'abord défaut)."""
    type_ = (request.query_params.get('type') or '').strip()
    if type_:
        docs = [d for d in docs if d['type'] == type_]
    sort = (request.query_params.get('sort') or 'desc').strip().lower()
    reverse = sort != 'asc'
    docs.sort(key=lambda d: (d['date'] or ''), reverse=reverse)
    return docs


def _date_lue(iso):
    """Le jour au Maroc, en vraie date (cellule DATE) ; None sans date."""
    if not iso:
        return None
    lu = datetime.fromisoformat(iso)
    return (timezone.localtime(lu) if timezone.is_aware(lu) else lu).date()


def _xlsx_export(docs, filename, type_='', request=None):
    """Export .xlsx de la liste (type/référence/date) — sans prix d'achat."""
    headers = ['Type', 'Référence', 'Date']
    rows = [
        [TYPE_LABELS.get(d['type'], d['label'] or d['type']),
         d['reference'] or '', _date_lue(d['date'])]
        for d in docs
    ]
    return export_xlsx(
        filename, headers, rows, 'Documents',
        filtres={'Type': TYPE_LABELS.get(type_, type_)}, request=request)


def _ouvrables(request, type_, qs):
    """Ids de ``qs`` que la route du document rendrait à ce compte : ses gardes,
    puis sa portée (auteur ; pour un devis, aussi le responsable du lead)."""
    if not all(garde().has_permission(request, None) for garde in GARDES_OUVERTURE[type_]):
        return frozenset()
    sorte = 'devis' if type_ == 'devis' else 'factures'
    return frozenset(borner_portee(qs, request.user, sorte).values_list('id', flat=True))


def _devis_docs(devis_qs, request):
    ouvrables = _ouvrables(request, 'devis', devis_qs)
    return [
        _doc('devis', 'Devis', d.reference,
             getattr(d, 'date_creation', None),
             f'/api/django/ventes/devis/{d.id}/proposal/', d.id in ouvrables)
        for d in devis_qs
    ]


def _facture_docs(facture_qs, request):
    ouvrables = _ouvrables(request, 'facture', facture_qs)
    return [
        _doc('facture', 'Facture', f.reference,
             getattr(f, 'date_emission', None),
             f'/api/django/ventes/factures/{f.id}/telecharger-pdf/', f.id in ouvrables)
        for f in facture_qs
    ]


def _avoir_docs(avoir_qs, request):
    ouvrables = _ouvrables(request, 'avoir', avoir_qs)
    return [
        _doc('avoir', 'Avoir', a.reference,
             getattr(a, 'date_emission', None),
             f'/api/django/ventes/avoirs/{a.id}/telecharger-pdf/', a.id in ouvrables)
        for a in avoir_qs
    ]


def _bon_commande_docs(bc_qs):
    # Le bon de commande client n'a pas de PDF dédié ; on le liste tout de même
    # (référence + date) avec download_url=None → has_pdf=False, ce qui fait
    # afficher « Pas de PDF » au lieu d'une affordance morte (L863).
    return [
        _doc('bon_commande', 'Bon de commande', bc.reference,
             getattr(bc, 'date_creation', None), None)
        for bc in bc_qs
    ]


def _attestation_ouverte(request, installation):
    """Les gardes de la route de l'attestation, puis sa portée : le
    responsable du chantier, jamais qui y intervient seulement (D4)."""
    from apps.documents.views import AttestationView
    from apps.installations.selectors import scoper_chantiers
    vue = AttestationView()
    return (all(g.has_permission(request, vue) for g in vue.get_permissions())
            and scoper_chantiers(Installation.objects.filter(pk=installation.pk),
                                 request.user).exists())


def _chantier_post_sale_docs(installation, request=None):
    """Documents post-vente d'un chantier (régénérés à la demande) ; aucun tant
    que la route du document le refuserait (pas installé, annulé)."""
    if motif_du_refus(installation) is not None:
        return []
    iid = installation.id
    ref = installation.reference
    dt = getattr(installation, 'date_creation', None)
    base = f'/api/django/documents/chantiers/{iid}'
    return [
        _doc('pv_reception', 'PV de réception', ref, dt,
             f'{base}/pv-reception/'),
        _doc('bon_livraison', 'Bon de livraison', ref, dt,
             f'{base}/bon-livraison/'),
        _doc('dossier_remise', 'Dossier de remise', ref, dt,
             f'{base}/dossier-remise/'),
        _doc('attestation', 'Attestation', ref, dt,
             f'{base}/attestation/',
             request is None or _attestation_ouverte(request, installation)),
    ]


_ARCHIVE_ARCHIVE_CLIENT_REPONSE = inline_serializer('ArchiveArchiveClientReponse', {
    'client': drf_serializers.JSONField(allow_null=True),
    'count': drf_serializers.JSONField(allow_null=True),
    'documents': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('export', OpenApiTypes.STR, required=False),
    ],
    responses={(200, 'application/json'): _ARCHIVE_ARCHIVE_CLIENT_REPONSE,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('ventes'),
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def archive_client(request, pk):
    """Tous les documents d'un client. Lecture seule, scopé société."""
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    try:
        client = scope_client_queryset(Client.objects.all(), request.user).get(pk=pk, **co)  # ALEC22
    except Client.DoesNotExist:
        return Response({'detail': 'Client introuvable.'}, status=404)

    docs = []
    docs += _devis_docs(borner_portee(Devis.objects.filter(**co, client_id=client.id), request.user, 'devis'), request)
    docs += _facture_docs(
        borner_portee(Facture.objects.filter(**co, client_id=client.id), request.user, 'factures'), request)
    docs += _avoir_docs(Avoir.objects.filter(**co, client_id=client.id), request)
    docs += _bon_commande_docs(
        BonCommande.objects.filter(**co, client_id=client.id))
    for inst in chantiers_du_compte(Installation.objects.filter(**co, client_id=client.id), request.user):
        docs += _chantier_post_sale_docs(inst, request)

    docs = _apply_filters(docs, request)
    if (request.query_params.get('export') or '').lower() == 'xlsx':
        return _xlsx_export(docs, f'archive-client-{client.id}.xlsx',
                            (request.query_params.get('type') or '').strip(),
                            request)
    return Response({
        'client': {'id': client.id, 'nom': str(client)},
        'count': len(docs),
        'documents': docs,
    })


_ARCHIVE_ARCHIVE_CHANTIER_REPONSE = inline_serializer('ArchiveArchiveChantierReponse', {
    'chantier': drf_serializers.JSONField(allow_null=True),
    'count': drf_serializers.JSONField(allow_null=True),
    'documents': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('export', OpenApiTypes.STR, required=False),
    ],
    responses={(200, 'application/json'): _ARCHIVE_ARCHIVE_CHANTIER_REPONSE,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('installations'),
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def archive_chantier(request, pk):
    """Tous les documents d'un chantier. Lecture seule, scopé société."""
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    try:
        # D3 — la portée de la fiche du chantier : qui l'ouvre lit son archive.
        inst = chantiers_du_compte(
            Installation.objects.filter(**co).select_related('client'), request.user).get(pk=pk)
    except Installation.DoesNotExist:
        return Response({'detail': 'Chantier introuvable.'}, status=404)

    docs = []
    if inst.devis_id:
        docs += _devis_docs(Devis.objects.filter(**co, id=inst.devis_id), request)
        docs += _facture_docs(
            Facture.objects.filter(**co, devis_id=inst.devis_id), request)
    if inst.bon_commande_id:
        docs += _bon_commande_docs(
            BonCommande.objects.filter(**co, id=inst.bon_commande_id))
    if inst.devis_id:
        facture_ids = list(
            Facture.objects.filter(**co, devis_id=inst.devis_id)
            .values_list('id', flat=True))
        if facture_ids:
            docs += _avoir_docs(
                Avoir.objects.filter(**co, facture_id__in=facture_ids), request)
    docs += _chantier_post_sale_docs(inst, request)

    docs = _apply_filters(docs, request)
    if (request.query_params.get('export') or '').lower() == 'xlsx':
        return _xlsx_export(docs, f'archive-chantier-{inst.id}.xlsx',
                            (request.query_params.get('type') or '').strip(),
                            request)
    return Response({
        'chantier': {
            'id': inst.id, 'reference': inst.reference,
            'client': str(inst.client) if inst.client else '',
        },
        'count': len(docs),
        'documents': docs,
    })
