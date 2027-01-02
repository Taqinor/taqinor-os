"""T16 — service : génération à la lecture des tickets SAV préventifs dus.

Aucun planificateur : on matérialise les visites dues quand l'utilisateur
consulte la liste « à venir » / déclenche la génération. Idempotent — on avance
`derniere_visite` à la date de la visite générée pour ne pas dupliquer.

FG88 — Planification de tournée maintenance préventive. Les visites préventives
matérialisées (tickets PREVENTIF ouverts) restent sans date ni groupage bien
que le GPS du chantier existe. On expose la file des visites DUES avec leur GPS
(triée par proximité, haversine — aucun service de routage externe) et une
action de planification BULK posant date_tournee + technicien sur un lot de
tickets, scopée société côté serveur.
"""
from math import asin, cos, radians, sin, sqrt

from django.contrib.auth import get_user_model
from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_view, inline_serializer)
from rest_framework import serializers as drf_serializers
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from authentication.permissions import IsResponsableOrAdmin, LectureDuModule
from apps.roles.permissions import DroitDeLaGrille
from core.openapi_operations import mots_operation
from core.parametres_requete import choix_ou_400
from core.parseurs import PARSEURS_JSON
from core.texte_libre import EcritureSansMentionMixin
from core.viewsets import CompanyScopedModelViewSet
from apps.ventes.utils.references import create_with_reference
from .models import ContratMaintenance, Ticket
from .pdf import rapport_maintenance_pdf
from .query_params import (
    DATE_OU_VIDE, ENTIER_ID, ID_MAX, date_param, entier_param, nombre_param,
    ou_vide,
)
from .droits_sav import EcritureBureauSav
from .regles_vues import contrats_lisibles
from .serializers_maintenance import ContratMaintenanceSerializer


def _haversine_km(lat1, lng1, lat2, lng2):
    """Distance en kilomètres entre deux points GPS (haversine). Renvoie None si
    une coordonnée manque. Math pure — aucun service externe (FG88)."""
    if None in (lat1, lng1, lat2, lng2):
        return None
    try:
        lat1, lng1, lat2, lng2 = float(lat1), float(lng1), float(lat2), float(lng2)
    except (TypeError, ValueError):
        return None
    r = 6371.0
    dlat = radians(lat2 - lat1)
    dlng = radians(lng2 - lng1)
    a = (sin(dlat / 2) ** 2
         + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) ** 2)
    return round(2 * r * asin(sqrt(a)), 3)


def tournee_preventive(company, origin_lat=None, origin_lng=None, user=None):
    """FG88 — File des visites préventives DUES, enrichie du GPS du chantier et
    triée par proximité (haversine) depuis un point d'origine optionnel.

    Une « visite due » = un ticket PREVENTIF ouvert (NOUVEAU/PLANIFIE/EN_COURS),
    non annulé, de la société. Le GPS est lu via le sélecteur installations
    (jamais un import direct du modèle). Sans point d'origine, l'origine est le
    premier chantier doté d'un GPS (tri relatif : on regroupe les voisins).
    Les tickets sans GPS sont placés en fin de liste (distance None).
    Renvoie une liste de dicts plats (jamais l'instance ORM).
    """
    from apps.installations.selectors import installation_gps_map

    qs = Ticket.objects.filter(
        company=company, type=Ticket.Type.PREVENTIF,
        statut__in=Ticket.OPEN_STATUTS, annule=False)
    if user is not None:  # ALEC26 — même portée que `_tickets_visibles`
        from authentication.scoping import scope_queryset
        qs = scope_queryset(qs, user, ['technicien_responsable', 'created_by'])
    tickets = list(
        qs.select_related('client', 'installation', 'technicien_responsable')
        .order_by('date_ouverture', 'id'))

    gps = installation_gps_map(
        [t.installation_id for t in tickets if t.installation_id])

    # Point d'origine : explicite, sinon le premier chantier géolocalisé.
    if origin_lat is None or origin_lng is None:
        for t in tickets:
            coord = gps.get(t.installation_id)
            if coord and coord[0] is not None and coord[1] is not None:
                origin_lat, origin_lng = coord
                break

    rows = []
    for t in tickets:
        coord = gps.get(t.installation_id) or (None, None)
        lat, lng = coord
        distance = _haversine_km(origin_lat, origin_lng, lat, lng)
        rows.append({
            'id': t.id,
            'reference': t.reference,
            'statut': t.statut,
            'client_id': t.client_id,
            'client_nom': getattr(t.client, 'nom', None),
            'installation_id': t.installation_id,
            'date_ouverture': (t.date_ouverture.isoformat()
                               if t.date_ouverture else None),
            'date_tournee': (t.date_tournee.isoformat()
                             if t.date_tournee else None),
            'technicien_id': t.technicien_responsable_id,
            'technicien': getattr(t.technicien_responsable, 'username', None),
            'gps_lat': str(lat) if lat is not None else None,
            'gps_lng': str(lng) if lng is not None else None,
            'distance_km': distance,
        })

    # Tri par proximité : les chantiers sans distance (GPS manquant) en fin.
    rows.sort(key=lambda r: (r['distance_km'] is None,
                             r['distance_km'] if r['distance_km'] is not None
                             else 0.0))
    return rows


def planifier_tournee(company, ticket_ids, date_tournee, technicien_id=None,
                      user=None):
    """FG88 — Affecte EN LOT une date de tournée (et un technicien optionnel) à
    un ensemble de tickets préventifs de la société.

    Tenant safety : seuls les tickets de `company` sont touchés (les ids
    étrangers sont ignorés silencieusement), et le technicien doit appartenir à
    la même société. Pose date_tournee + technicien_responsable et passe le
    ticket en PLANIFIE s'il était encore NOUVEAU. Renvoie le nombre mis à jour.
    """
    technicien = None
    if technicien_id is not None:
        User = get_user_model()
        technicien = User.objects.filter(
            id=technicien_id, company=company,
            portee=User.PORTEE_INTERNE).first()
        if technicien is None:
            # ENF11 (nocturne 41958593088, UVE3n5) : un id BIEN FORMÉ qui ne
            # désigne aucun technicien de la société (absent ou voisin, même
            # réponse) est une ressource manquante — 404, plus un 400 dont le
            # ``detail`` (objet) violait le schéma d'erreur publié.
            # ``detail`` TEXTE : ce que l'écran affiche (ContratsMaintenance).
            raise NotFound({'detail': 'Technicien inconnu.',
                            'technicien': 'Technicien inconnu.'})

    qs = Ticket.objects.filter(
        company=company, id__in=ticket_ids, type=Ticket.Type.PREVENTIF,
        annule=False)
    updated = 0
    for ticket in qs:
        ticket.date_tournee = date_tournee
        fields = ['date_tournee']
        if technicien is not None:
            ticket.technicien_responsable = technicien
            fields.append('technicien_responsable')
        ticket.save(update_fields=fields)
        if ticket.statut == Ticket.Statut.NOUVEAU:
            # ASAV75 — NOUVEAU → PLANIFIE par LE service gardé (effets
            # complets d'ASAV12), jamais une écriture directe du statut.
            from .services import (
                TransitionTicketRefusee, appliquer_transition_ticket,
            )
            try:
                appliquer_transition_ticket(
                    ticket, Ticket.Statut.PLANIFIE, user)
            except TransitionTicketRefusee:
                pass
        updated += 1
    return updated


def generer_visites_dues(company, user, avance_jours=0):
    """Crée un ticket SAV préventif pour chaque contrat actif dont la visite est
    due, et avance la date de dernière visite. Renvoie le nombre généré.

    YSERV5 — ``avance_jours`` (0 par défaut, comportement historique
    inchangé) décale la comparaison « dû » vers le futur : une visite dont
    l'échéance tombe dans les ``avance_jours`` prochains jours est
    matérialisée dès aujourd'hui (utilisé par la tâche Celery quotidienne
    opt-in, jamais par le bouton manuel qui garde ``avance_jours=0``)."""
    from datetime import timedelta

    horizon = timezone.localdate() + timedelta(days=avance_jours or 0)
    genere = 0
    for contrat in ContratMaintenance.objects.filter(company=company, actif=True):
        if not contrat.is_due(today=horizon):
            continue
        # ACEL47 — ticket + avance du contrat dans UNE transaction, contrat
        # verrouillé et échéance relue : ni ticket orphelin ni doublon.
        with transaction.atomic():
            contrat = ContratMaintenance.objects.select_for_update().get(
                pk=contrat.pk)
            if not contrat.is_due(today=horizon):
                continue
            due = contrat.prochaine_visite()

            def _save(ref, c=contrat, d=due):
                return Ticket.objects.create(
                    reference=ref, company=company, client=c.client,
                    installation=c.installation, type=Ticket.Type.PREVENTIF,
                    statut=Ticket.Statut.NOUVEAU, date_ouverture=d,
                    description=f'Visite de maintenance préventive (contrat #{c.pk}).',
                    created_by=user)

            # AUD519 — la visite préventive porte la même échéance SLA que le
            # chemin manuel (sans quoi elle était exclue des scans quotidiens).
            from .services import poser_sla_due_at
            poser_sla_due_at(create_with_reference(Ticket, 'SAV', company, _save))
            contrat.derniere_visite = due
            contrat.save(update_fields=['derniere_visite'])
        genere += 1
    return genere


_RentabiliteContrat = inline_serializer('RentabiliteContrat', {
    'contrat_id': drf_serializers.IntegerField(),
    'client_id': drf_serializers.IntegerField(),
    'installation_id': drf_serializers.IntegerField(allow_null=True),
    'revenu': drf_serializers.FloatField(),
    'cout': drf_serializers.FloatField(),
    'marge': drf_serializers.FloatField(),
    'nb_visites': drf_serializers.IntegerField(),
    'marge_par_visite': drf_serializers.FloatField(allow_null=True),
})

_TourneeLigne = inline_serializer('TourneeVisiteDue', {
    'id': drf_serializers.IntegerField(),
    'reference': drf_serializers.CharField(),
    'statut': drf_serializers.CharField(),
    'client_id': drf_serializers.IntegerField(),
    'client_nom': drf_serializers.CharField(allow_null=True),
    'installation_id': drf_serializers.IntegerField(allow_null=True),
    'date_ouverture': drf_serializers.CharField(allow_null=True),
    'date_tournee': drf_serializers.CharField(allow_null=True),
    'technicien_id': drf_serializers.IntegerField(allow_null=True),
    'technicien': drf_serializers.CharField(allow_null=True),
    'gps_lat': drf_serializers.CharField(allow_null=True),
    'gps_lng': drf_serializers.CharField(allow_null=True),
    'distance_km': drf_serializers.FloatField(allow_null=True),
})


class PlanifierTourneeRequete(drf_serializers.Serializer):
    """Corps de ``planifier-tournee`` : validé AVANT toute écriture (liste
    d'ids non vide et bornée, date ISO) — le schéma publie ces mêmes bornes."""
    ticket_ids = drf_serializers.ListField(
        child=drf_serializers.IntegerField(min_value=1, max_value=ID_MAX),
        min_length=1)
    date_tournee = drf_serializers.DateField()
    technicien_id = drf_serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=ID_MAX)


@extend_schema_view(
    list=extend_schema(parameters=[
        OpenApiParameter(
            'due', OpenApiTypes.STR, required=False, enum=['1', 'true'],
            description="'1' ou 'true' : seulement les contrats dont la visite est due."),
        OpenApiParameter(
            'a_renouveler', OpenApiTypes.STR, required=False,
            enum=['1', 'true'],
            description="'1' ou 'true' : seulement les contrats à renouveler."),
        OpenApiParameter(
            'client', ENTIER_ID, required=False,
            description="Identifiant du client : seulement ses contrats."),
    ]),
)
class ContratMaintenanceViewSet(EcritureSansMentionMixin, CompanyScopedModelViewSet):
    """Contrats de maintenance (T16). Lecture tout rôle, écriture responsable/
    admin. ?due=1 → seulement les contrats dont la visite est due."""
    queryset = ContratMaintenance.objects.select_related(
        'client', 'installation').all()
    serializer_class = ContratMaintenanceSerializer
    parser_classes = PARSEURS_JSON  # aucun upload : JSON seul (api-fuzz #956)
    #: ENF11 — ``…/rentabilite/`` (tous les contrats) et ``…/{id}/rentabilite/``
    #: ont les mêmes jetons de chemin : la vue d'ensemble est ``…_list``.
    schema = mots_operation(rentabilite_liste='list')

    #: ASUP21 — un contrat client (prestations) ne se supprime pas : DELETE hors
    #: ``http_method_names`` ⇒ 405, et la route n'est plus publiée (api-fuzz #1377).
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    def get_permissions(self):
        if self.action in ('list', 'retrieve', 'a_venir', 'tournee'):
            return [LectureDuModule()]
        if self.action == 'planifier_tournee':
            # ADRG40 — affecter un technicien en lot = réaffectation (sav_reassign).
            # D8 ne ferme que les CONTRATS : dater des tickets reste ouvert.
            return [IsResponsableOrAdmin(), DroitDeLaGrille('sav_reassign', champ='technicien_id')()]
        return [EcritureBureauSav()]

    def _check_tenant(self, serializer):
        """Tenant safety : le client et le chantier ciblés (FK inscriptibles)
        doivent appartenir à la société du user — sinon un contrat lierait les
        enregistrements d'une autre société (et la visite/PDF générés
        fuiteraient le chantier étranger)."""
        from rest_framework.exceptions import ValidationError
        company = self.request.user.company
        cid = getattr(company, 'id', None)
        client = serializer.validated_data.get('client')
        installation = serializer.validated_data.get('installation')
        if client is not None and client.company_id != cid:
            raise ValidationError({'client': 'Client inconnu.'})
        if installation is not None and installation.company_id != cid:
            raise ValidationError({'installation': 'Chantier inconnu.'})

    def perform_create(self, serializer):
        self._check_tenant(serializer)
        serializer.save(company=self.request.user.company)

    def perform_update(self, serializer):
        self._check_tenant(serializer)
        serializer.save()

    def get_queryset(self):
        qs = contrats_lisibles(super().get_queryset(), self.request.user)
        client = entier_param(self.request, 'client')
        if client:
            qs = qs.filter(client_id=client)
        # CI #997 : énumération PUBLIÉE — toute autre valeur (vide comprise) → 400.
        if choix_ou_400(self.request, 'due', ('1', 'true')):
            ids = [c.id for c in qs if c.is_due()]
            qs = qs.filter(id__in=ids)
        # AUD502 — file « à renouveler » : date de renouvellement atteinte OU
        # échéance duree_mois dépassée (période de grâce comprise — la
        # couverture tombe à la fin de la fenêtre de 30 jours).
        if choix_ou_400(self.request, 'a_renouveler', ('1', 'true')):
            ids = [c.id for c in qs if c.a_renouveler()]
            qs = qs.filter(id__in=ids)
        return qs

    @extend_schema(
        request=None,
        responses=inline_serializer('GenererDusReponse', {
            'ok': drf_serializers.BooleanField(),
            'tickets_generes': drf_serializers.IntegerField(),
        }))
    @action(detail=False, methods=['post'], url_path='generer-dus',
            permission_classes=[EcritureBureauSav])
    def generer_dus(self, request):
        """Matérialise (à la demande, sans planificateur) les tickets préventifs
        des contrats dont la visite est due."""
        n = generer_visites_dues(request.user.company, request.user)
        return Response({'ok': True, 'tickets_generes': n},
                        status=status.HTTP_200_OK)

    @extend_schema(
        parameters=[
            OpenApiParameter('lat', ou_vide({
                'type': 'number', 'minimum': -90, 'maximum': 90}),
                required=False, description="Latitude du point d'origine."),
            OpenApiParameter('lng', ou_vide({
                'type': 'number', 'minimum': -180, 'maximum': 180}),
                required=False, description="Longitude du point d'origine."),
        ],
        responses=inline_serializer('TourneeReponse', {
            'count': drf_serializers.IntegerField(),
            'results': type(_TourneeLigne)(many=True),
        }))
    @action(detail=False, methods=['get'], url_path='tournee',
            pagination_class=None,  # ENF15 : liste calculée complète, jamais paginée
            permission_classes=[LectureDuModule])
    def tournee(self, request):
        """FG88 — File des visites préventives DUES à planifier.

        GET /sav/contrats-maintenance/tournee/[?lat=..&lng=..]

        Renvoie les tickets préventifs ouverts de la société avec le GPS du
        chantier, triés par proximité (haversine) depuis le point d'origine
        fourni (?lat/?lng) ou, à défaut, le premier chantier géolocalisé. Aucun
        service de routage externe."""
        rows = tournee_preventive(
            request.user.company, nombre_param(request, 'lat', -90, 90),
            nombre_param(request, 'lng', -180, 180), user=request.user)
        return Response({'count': len(rows), 'results': rows},
                        status=status.HTTP_200_OK)

    @extend_schema(
        request=PlanifierTourneeRequete,
        responses=inline_serializer('PlanifierTourneeReponse', {
            'ok': drf_serializers.BooleanField(),
            'tickets_planifies': drf_serializers.IntegerField(),
        }))
    @action(detail=False, methods=['post'], url_path='planifier-tournee',
            permission_classes=[IsResponsableOrAdmin])
    def planifier_tournee(self, request):
        """FG88 — Affecte EN LOT date + technicien à un lot de visites.

        POST /sav/contrats-maintenance/planifier-tournee/
        body: {ticket_ids: [int], date_tournee: "AAAA-MM-JJ",
               technicien_id: int|null}

        Pose date_tournee (+ technicien optionnel) sur les tickets préventifs
        de la société et passe NOUVEAU → PLANIFIE. La société n'est jamais lue
        du corps : seuls les tickets de l'utilisateur sont touchés."""
        entree = PlanifierTourneeRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        corps = entree.validated_data
        n = planifier_tournee(
            request.user.company, corps['ticket_ids'],
            corps['date_tournee'], corps.get('technicien_id'),
            user=request.user)
        return Response({'ok': True, 'tickets_planifies': n},
                        status=status.HTTP_200_OK)

    @extend_schema(
        parameters=[OpenApiParameter(
            'date', DATE_OU_VIDE, required=False,
            description='Date de la visite (défaut : dernière visite).')],
        responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    @action(detail=True, methods=['get'], url_path='rapport-pdf',
            permission_classes=[IsResponsableOrAdmin])
    def rapport_pdf(self, request, pk=None):
        """N47 — rapport court de visite de maintenance (PDF, client-facing).

        Sans prix d'achat. ?date=AAAA-MM-JJ pour la date de visite (défaut :
        dernière visite enregistrée)."""
        contrat = self.get_object()
        visite = date_param(request, 'date')
        pdf_bytes = rapport_maintenance_pdf(contrat, visite)
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = (
            f'attachment; filename="maintenance-contrat-{contrat.pk}.pdf"')
        return resp

    @extend_schema(responses=_RentabiliteContrat)
    @action(detail=True, methods=['get'], url_path='rentabilite',
            permission_classes=[EcritureBureauSav])
    def rentabilite(self, request, pk=None):
        """XSAV18 — P&L de CE contrat (revenu FG40 vs coût tickets liés).

        Admin-only (`prix_achat_voir`) — jamais client-facing, jamais dans un
        PDF. 403 explicite sans la permission (pas de champ silencieusement
        absent)."""
        if not request.user.can_view_buy_prices:
            return Response(
                {'detail': 'Coût interne réservé (permission prix_achat_voir).'},
                status=status.HTTP_403_FORBIDDEN)
        from .selectors import rentabilite_contrat
        contrat = self.get_object()
        return Response(rentabilite_contrat(contrat))

    @extend_schema(responses=inline_serializer('RentabiliteContratsReponse', {
        'results': type(_RentabiliteContrat)(many=True)}))
    @action(detail=False, methods=['get'], url_path='rentabilite',
            pagination_class=None,  # ENF15 : liste calculée complète, jamais paginée
            permission_classes=[EcritureBureauSav])
    def rentabilite_liste(self, request):
        """XSAV18 — Rentabilité de TOUS les contrats, classée par marge
        croissante (les contrats vendus à perte en premier). Admin-only."""
        if not request.user.can_view_buy_prices:
            return Response(
                {'detail': 'Coût interne réservé (permission prix_achat_voir).'},
                status=status.HTTP_403_FORBIDDEN)
        from .selectors import rentabilite_contrats
        data = rentabilite_contrats(request.user.company)
        return Response({'results': data})
