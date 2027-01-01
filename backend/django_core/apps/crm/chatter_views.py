"""Rangement S13 (L5F-042) — le chatter de la fiche lead : historique, note,
journal d'appel, discussion WhatsApp ouverte, épingler et désépingler.

Mixin hérité par ``views.LeadViewSet`` (URL, noms de route et droits
inchangés) ; les droits effectifs restent posés par son ``get_permissions``.
"""
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response

from authentication.permissions import HasPermissionOrLegacy, IsResponsableOrAdmin
from core.conflit_etat import ConflitEtat

from . import activity
from . import schema_docs as sd
from . import stages
from .cadence_views import (
    DateRappelPubliee, MOTIF_HEURE_RAPPEL, _geste_atomique, rappel_saisi)
from .exemple_prise_en_main import refuser_piece_exemple
from .fiche_ecritures import (
    journaliser_interaction, refuser_perdu_dans_interaction,
    refuser_relance_si_suivi_actif)
from .fiche_funnel import ETAT_PAR_RAISON
from .models import LeadActivity
from .params_requete import (
    CORPS_NOTER_JSON, CORPS_NOTER_MULTIPART, ID_MAXI, NOTER_REPERE, corps_objet,
    texte_verifie)
from .serializers_journal import LeadActivitySerializer


class LeadChatterMixin:
    """Historique, note, journal d'appel et épingles : actions de la fiche."""

    @extend_schema(responses=LeadActivitySerializer(many=True))
    @action(detail=True, methods=['get'], url_path='historique', pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('crm_voir')])
    def historique(self, request, pk=None):
        """Timeline chatter du lead (auto + notes), du plus récent au plus ancien.

        LW8 — ``select_related('user','attachment')`` : sans lui,
        ``LeadActivitySerializer.get_user_nom``/``get_attachment_*`` retouchent
        chacune une FK PAR LIGNE (N+1 réel, recon 02 §5). ``order_by`` explicite
        (au lieu du tri implicite ``Meta.ordering`` du modèle) — LW28 : les
        notes ÉPINGLÉES remontent en tête, hors chronologie.

        CRX19 — deux corrections : la lecture exige ``crm_voir`` (elle était
        ouverte à TOUT porteur de rôle, alors qu'elle sert l'historique
        complet d'un lead), et le CONTEXTE est propagé au sérialiseur, sans
        quoi le masquage PII du chatter ne s'appliquerait pas ici."""
        lead = self.get_object()
        from core.archive_union import archive_demandee
        if archive_demandee(request):
            from .views_archive import historique_avec_archive
            return historique_avec_archive(request, lead)
        activites = (
            lead.activites
            .select_related('user', 'attachment')
            # L5F-277 — même instant : l'identifiant départage (le plus récent
            # d'abord), jamais l'ordre de la base.
            .order_by('-pinned', '-created_at', '-id')
        )
        return Response(LeadActivitySerializer(
            activites, many=True, context={'request': request}).data)

    def _poser_epingle(self, request, activite_id, epinglee):
        """L5F-070 — le corps commun d'``epingler`` et ``desepingler``."""
        lead = self.get_object()
        try:
            act = lead.activites.get(pk=activite_id)
        except (LeadActivity.DoesNotExist, ValueError):
            return Response({'detail': 'Activité introuvable.'}, status=404)
        if act.pinned != epinglee:
            act.pinned = epinglee
            act.save(update_fields=['pinned'])
        return Response(LeadActivitySerializer(
            act, context={'request': request}).data)

    @extend_schema(request=None, responses=LeadActivitySerializer,
                   parameters=[sd.P_ACTIVITE_ID])
    @action(detail=True, methods=['post'],
            url_path=r'activites/(?P<activite_id>[^/.]+)/epingler',
            permission_classes=[HasPermissionOrLegacy('crm_modifier')])
    def epingler(self, request, pk=None, activite_id=None):
        """LW28 — Épingle une entrée du chatter (mise en avant en tête,
        hors chronologie). Scopée au lead courant (déjà company-scopé via
        ``get_object()``) : un ``activite_id`` d'un AUTRE lead — même dans la
        même société — ou d'une autre société renvoie 404, jamais une fuite."""
        return self._poser_epingle(request, activite_id, True)

    @extend_schema(request=None, responses=LeadActivitySerializer,
                   parameters=[sd.P_ACTIVITE_ID])
    @action(detail=True, methods=['post'],
            url_path=r'activites/(?P<activite_id>[^/.]+)/desepingler',
            permission_classes=[HasPermissionOrLegacy('crm_modifier')])
    def desepingler(self, request, pk=None, activite_id=None):
        """LW28 — Désépingle une entrée du chatter (retour dans la
        chronologie normale). Même garde 404 hors-tenant que ``epingler``."""
        return self._poser_epingle(request, activite_id, False)

    @extend_schema(request={'application/json': CORPS_NOTER_JSON,
                            # ENF11 nocturne — `body` facultatif en multipart : une
                            # pièce jointe seule EST une note (VX111, « Pièce
                            # jointe ») ; sans texte NON BLANC ni fichier → 400
                            # `body` (corps : `params_requete._corps_noter`).
                            'multipart/form-data': CORPS_NOTER_MULTIPART},
                   responses={201: LeadActivitySerializer},
                   extensions=NOTER_REPERE)
    @action(detail=True, methods=['post'], url_path='noter',
            permission_classes=[IsResponsableOrAdmin],
            parser_classes=[MultiPartParser, FormParser, JSONParser])
    @_geste_atomique
    def noter(self, request, pk=None):
        """Note manuelle (appel, commentaire…) — auteur pris de la requête.

        FG28 : si le lead est encore en NEW et n'a jamais été contacté, cette
        note constitue la première prise de contact → first_contacted_at est posé.

        VX111 — accepte en plus un fichier multipart optionnel (`file`, ex.
        photo prise depuis mobile pendant une visite) : réutilise le magasin
        `records.Attachment` EXISTANT (déjà whitelisté ('crm','lead')) — la
        pièce jointe créée cible directement le LEAD (visible aussi dans
        AttachmentsPanel) et est liée à cette note. Jamais un second magasin.
        """
        lead = self.get_object()
        body = texte_verifie(request, 'body')
        file = request.FILES.get('file')
        refuser_piece_exemple(lead, file)  # PEM21 — aucune vraie pièce
        if not body and not file:
            return Response({'body': 'Note vide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        attachment = None
        if file:
            from apps.records.storage import store_attachment
            from apps.records.models import Attachment
            from django.contrib.contenttypes.models import ContentType
            meta, err = store_attachment(file, company=request.user.company)
            if err:
                return Response({'file': err}, status=status.HTTP_400_BAD_REQUEST)
            # ACRM22 — supprimée du stockage si le geste échoue ensuite.
            request._acrm22_cles.append(meta.get('file_key'))
            ct = ContentType.objects.get(app_label='crm', model='lead')
            attachment = Attachment.objects.create(
                company=request.user.company, content_type=ct, object_id=lead.id,
                uploaded_by=request.user, **meta)
        act = activity.log_note(lead, request.user, body or '📎 Pièce jointe')
        if attachment:
            act.attachment = attachment
            act.save(update_fields=['attachment'])
        # FG28/MRY19 — première note = premier contact. La condition
        # « lead encore en NEW » a DISPARU : un lead saisi à la main, déjà
        # CONTACTED, ne recevait jamais d'horodatage et sortait du KPI.
        from .leads_premier_contact import marquer_premier_contact
        marquer_premier_contact(lead)
        return Response(LeadActivitySerializer(
            act, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)

    # FG30 — Interaction typée (appel/e-mail) dans le chatter ─────────────────
    @extend_schema(request=sd.corps('CrmLogInteractionRequest',
                                    kind=serializers.ChoiceField(choices=[LeadActivity.Kind.APPEL,
                                                                          LeadActivity.Kind.EMAIL,
                                                                          LeadActivity.Kind.WHATSAPP]),
                                    body=serializers.CharField(required=False, allow_blank=True),
                                    outcome=serializers.ChoiceField(choices=[k for k, _ in LeadActivity.OUTCOMES if k],
                                                                    required=False),
                                    rappel_le=DateRappelPubliee(required=False, allow_blank=True),
                                    rappel_heure=serializers.RegexField(MOTIF_HEURE_RAPPEL, required=False,
                                                                        allow_blank=True),
                                    stage=serializers.ChoiceField(choices=stages.STAGE_CHOICES, required=False),
                                    parc_raison=serializers.CharField(required=False),
                                    relance_date=serializers.DateField(required=False, allow_null=True)),
                   extensions=sd.interaction_vers_le_froid(),
                   responses={201: LeadActivitySerializer})
    @action(detail=True, methods=['post'], url_path='log-interaction',
            permission_classes=[IsResponsableOrAdmin])
    def log_interaction(self, request, pk=None):
        """Enregistre un appel ou un e-mail dans le chatter du lead.

        Corps requis :
          - kind : 'appel' | 'email'
          - body : texte libre (résumé de l'échange), facultatif
          - outcome : parmi les choix LeadActivity.OUTCOMES, facultatif

        L5F-068, facultatifs, en UN envoi (un refus n'écrit rien du tout) :
          - stage : la nouvelle étape, par le même chemin que la fiche
            (``parc_raison`` obligatoire vers le Froid)
          - relance_date : refusée (409) quand une relance est à faire
        « Perdu » est refusé (400) : il a son geste sur la fiche.

        L'auteur et la société sont toujours pris côté serveur.
        """
        from .models import LeadActivity
        lead = self.get_object()
        # ENF11 nocturne — `rappel_heure: {}` (falsy) passait `or ''` et la
        # requête était acceptée : tout champ texte non texte → 400 nommé.
        kind = texte_verifie(
            request, 'kind', 'body', 'outcome', 'rappel_le', 'rappel_heure')
        # MRY10 — le WhatsApp est le canal PRINCIPAL de Meryem : il devait
        # être journalisable comme un appel, pas noyé dans une note libre.
        valid_kinds = {LeadActivity.Kind.APPEL, LeadActivity.Kind.EMAIL,
                       LeadActivity.Kind.WHATSAPP}
        if kind not in valid_kinds:
            return Response(
                {'kind': f"Valeur invalide. Choisir parmi : {', '.join(valid_kinds)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        body = (request.data.get('body') or '').strip()
        outcome = (request.data.get('outcome') or '').strip()
        valid_outcomes = {k for k, _ in LeadActivity.OUTCOMES}
        if outcome and outcome not in valid_outcomes:
            return Response(
                {'outcome': f"Valeur invalide. Choisir parmi : {', '.join(valid_outcomes)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # MRY10 — « rappelez-moi jeudi » : le rappel demandé au téléphone
        # DÉPLACE la touche de cadence au lieu d'ouvrir un second système de
        # rappel à côté d'elle.
        rappel_le = (request.data.get('rappel_le') or '').strip()
        rappel_heure = (request.data.get('rappel_heure') or '').strip()
        quand, refus = rappel_saisi(rappel_le, rappel_heure)  # forme publiée, toujours
        if refus:
            return Response(refus, status=status.HTTP_400_BAD_REQUEST)
        quand = quand if outcome == 'rappel' else None
        refuser_perdu_dans_interaction(request.data)
        suite = {c: request.data[c] for c in ('stage', 'relance_date')
                 if c in request.data}
        with transaction.atomic():
            if 'relance_date' in suite:
                refuser_relance_si_suivi_actif(lead)
            act = journaliser_interaction(
                lead, request.user, kind, body, outcome, quand)
            if suite:
                self._ecrire_suite_interaction(request, suite)
        return Response(LeadActivitySerializer(
            act, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)

    def _ecrire_suite_interaction(self, request, suite):
        """L5F-068 — l'étape et la relance saisies avec l'interaction passent par
        le chemin du PATCH de la fiche (``LeadSerializer`` puis
        ``perform_update``) : mêmes refus, même historique, même plan de
        relance. Appelée APRÈS l'écriture de l'interaction (un premier appel
        compte comme le contact exigé par certaines raisons de Froid), dans sa
        transaction : un refus annule aussi l'interaction."""
        if 'parc_raison' in request.data:
            suite = {**suite, 'parc_raison': request.data['parc_raison']}
        # Relue : l'interaction a pu poser le premier contact.
        serializer = self.get_serializer(
            self.get_object(), data=suite, partial=True)
        try:
            serializer.is_valid(raise_exception=True)
        except ConflitEtat as refus:
            raison = request.data.get('parc_raison')
            if 'parc_raison' not in refus.detail or (
                    isinstance(raison, str)
                    and ETAT_PAR_RAISON.get(raison, 'standby') != 'standby'):
                raise  # raison valable : c'est l'état du lead qui refuse, 409
            # La raison manque DANS ce corps : 400 sous le champ.
            raise serializers.ValidationError(
                {'parc_raison': refus.detail['parc_raison']}) from refus
        self.perform_update(serializer)

    @extend_schema(request=sd.corps('CrmDiscussionOuverteRequest',
                                    modele=serializers.IntegerField(min_value=1, max_value=ID_MAXI)),
                   responses={201: LeadActivitySerializer})
    @action(detail=True, methods=['post'], url_path='discussion-ouverte',
            permission_classes=[HasPermissionOrLegacy('crm_modifier')])
    @_geste_atomique
    def discussion_ouverte(self, request, pk=None):
        """L5F-069 — un message préparé (Paramètres → Modèles de message) vient
        d'ouvrir WhatsApp depuis la fiche : UNE ligne « Discussion ouverte » au
        chatter, avec le nom du modèle, et le premier contact. Rien n'est
        envoyé ni marqué fait, aucune relance ne bouge.

        Corps : ``{modele: <id>}``. 400 ``modele`` mal formé ; 404 modèle
        absent, archivé ou d'une autre société ; 409 lead « ne plus
        contacter », perdu ou archivé (``garde_contact_du_lead``)."""
        from .cadence_messages import garde_contact_du_lead
        from .cadence_reperes import CHAMP_WHATSAPP_OUVERT
        from .leads_premier_contact import marquer_premier_contact
        from .models import MessageTemplate
        lead = self.get_object()
        garde_contact_du_lead(lead)
        cle = corps_objet(request).get('modele')
        if type(cle) is not int or not 1 <= cle <= ID_MAXI:
            return Response({'modele': ['Modèle de message obligatoire (identifiant).']},
                            status=status.HTTP_400_BAD_REQUEST)
        modele = MessageTemplate.objects.filter(
            pk=cle, company=request.user.company, archived=False).first()
        if modele is None:
            return Response({'modele': ['Modèle de message introuvable.']},
                            status=status.HTTP_404_NOT_FOUND)
        act = activity.log_discussion_ouverte(
            lead, request.user, modele, champ=CHAMP_WHATSAPP_OUVERT)
        marquer_premier_contact(lead)
        return Response(LeadActivitySerializer(
            act, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)
