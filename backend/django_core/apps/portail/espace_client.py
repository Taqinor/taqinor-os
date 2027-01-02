"""L'espace à onglets du client : la pose annoncée à l'accueil, ses propres dépôts, l'invitation renvoyée."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response

from . import services


def pose_annoncee(company, client_id, chantier_id=None):
    """Sans jalon, la pose que « Mes chantiers » annonce (même période, mêmes mots) ; sinon ``None``."""
    from apps.installations.periode_pose import periode_de_pose
    from apps.installations.selectors import chantier_du_client_portail_obj, chantiers_du_client_portail
    from apps.installations.suivi_client import _jour_en_lettres
    from core.dates import aujourd_hui_local

    # Les 3 chantiers les plus récents : le coût de la carte ne suit pas le nombre de chantiers.
    ids = [chantier_id] if chantier_id else [c['id'] for c in chantiers_du_client_portail(company, client_id)[:3]]
    for pk in ids:
        chantier = chantier_du_client_portail_obj(company, client_id, pk)
        if chantier is None:
            continue
        periode = periode_de_pose(chantier)
        debut = periode['debut']
        if periode['en_cours'].get('debut_pose'):
            libelle = 'Votre pose est en cours'
        elif debut is None or periode['periode'] or debut < aujourd_hui_local():
            continue
        else:
            jour = ('lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche')[debut.weekday()]
            libelle = f'Votre pose est prévue {jour} {_jour_en_lettres(debut)}'
        return {'chantier_id': chantier.pk, 'chantier_reference': chantier.reference,
                'libelle': libelle, 'date_jalon': debut.isoformat() if debut else None}
    return None


def devis_refuses_par_le_client(company, client_id):
    """Les devis envoyés que le client a déjà refusés : ils n'attendent plus rien de lui."""
    from apps.ventes.selectors_portail import devis_du_dossier_client
    return sum(d['statut'] == 'envoye' and (d['reponse'] or {}).get('type') == 'refuser'
               for d in devis_du_dossier_client(company, client_id))


def documents_deposes_par_le_client(company, client_id):
    """Les dépôts du client lui-même (tracés « via portail »), jamais ceux saisis par le bureau.
    Ni traitement ni commentaire interne."""
    from django.contrib.contenttypes.models import ContentType

    from apps.audit.models import AuditLog

    from .models import DocumentClientPortail

    documents = list(DocumentClientPortail.objects.filter(
        company=company, client_id=client_id).order_by('-date_depot', '-id'))
    du_client = set(AuditLog.objects.filter(
        company=company, via_portail=True, action=AuditLog.Action.CREATE,
        content_type=ContentType.objects.get_for_model(DocumentClientPortail),
        object_id__in=[str(d.pk) for d in documents]).values_list('object_id', flat=True))
    return [{'id': d.pk, 'nom': d.libelle or d.fichier_filename or 'Document',
             'type': d.get_type_document_display(), 'date': d.date_depot.isoformat()}
            for d in documents if str(d.pk) in du_client]


class RenvoiInvitationMixin:
    """Greffée sur ``MonEquipePortailViewSet``."""

    @extend_schema(parameters=[OpenApiParameter('id', OpenApiTypes.INT, OpenApiParameter.PATH)],
                   request=None, responses=inline_serializer(
        name='MonEquipePortailRenvoi', fields={'email_envoye': serializers.BooleanField()}))
    @action(detail=True, methods=['post'], url_path='renvoyer')
    def renvoyer(self, request, pk=None):
        """Renvoie l'e-mail d'une invitation en attente, avec une nouvelle échéance. RÉSERVÉ à l'admin."""
        from apps.ventes.services import public_url

        from .models import InvitationPortail

        if not services.est_admin_portail_client(request.user):
            return Response(
                {'detail': "Seul l'administrateur du portail peut renvoyer une invitation."},
                status=status.HTTP_403_FORBIDDEN)
        invitation = self._invitations(request).filter(
            pk=pk, statut=InvitationPortail.Statut.EN_ATTENTE).first()
        if invitation is None:
            return Response({'detail': 'Introuvable.'}, status=status.HTTP_404_NOT_FOUND)
        envoye = services.renvoyer_invitation_portail(invitation, base_url=public_url('/', request))
        return Response({**self._ligne(invitation), 'email_envoye': envoye})
