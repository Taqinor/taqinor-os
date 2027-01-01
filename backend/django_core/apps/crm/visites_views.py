"""SPL79 — visites : actions visite de LeadViewSet
(``LeadVisitesActionsMixin``) et AppointmentViewSet (+ ses aides de rendez-vous),
déplacés de ``views.py`` à l'identique (move only).

Nom ``visites_views.py`` (jamais views_visites.py : core/action_permission_scan
ne lit que ``*_views.py``) — à ne pas confondre avec ``apps/crm/visites.py``
(T-TRACE). Règle d'import : ce module n'importe JAMAIS ``views.py``.
"""
import logging

from drf_spectacular.utils import extend_schema, extend_schema_view, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError as DRFValidationError
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from core.user_display import nom_affiche
from core.champs_stricts import ChaineStricte
from core.conflit_etat import ConflitEtat
from core.parseurs import ChoixDocumente
from core.viewsets import CompanyScopedModelViewSet
from authentication.scoping import scope_queryset
from .models import Appointment, Lead, RelanceEtape
from .serializers_journal import AppointmentSerializer
from .exemple_prise_en_main import GESTE_REFUSE
from .actions_crud import READ_ACTIONS
from .cadence_messages import (
    CLES_MESSAGE_DOSSIER, CLES_MESSAGE_VISITE, LANGUES_MESSAGE_VISITE)
from .cadence_views import _prochaine_touche_publique
from .params_requete import texte_verifie, verifier_corps_texte
from . import activity
from . import schema_docs as sd
from apps.roles.permissions import DroitDeLaGrille  # ACVI3 : refus nommé
from authentication.permissions import IsResponsableOrAdmin, HasPermissionOrLegacy

logger = logging.getLogger(__name__)


def _libelle_statut_rdv(statut):
    """ACRM23 — le libellé FR d'un statut de rendez-vous."""
    return dict(Appointment.Statut.choices).get(statut, statut or '—')


def _quand_rdv(quand):
    """ACRM23 — « JJ/MM/AAAA à HH:MM » (heure de Casablanca)."""
    if quand is None:
        return '—'
    from . import horaires
    return quand.astimezone(horaires.CASABLANCA).strftime('%d/%m/%Y à %H:%M')


def _noter_rdv(lead, user, corps):
    """ACRM23 — une ligne de chatter du lead pour un geste sur un RDV,
    l'acteur nommé (jamais un prénom en dur)."""
    if lead is None:
        return
    qui = nom_affiche(user) or 'système'
    activity.log_note(lead, user, f'{corps} (par {qui}).')


@extend_schema_view(list=extend_schema(parameters=[sd.P_LEAD]))
class AppointmentViewSet(CompanyScopedModelViewSet):
    """QJ20 — Rendez-vous planifiés sur les leads (visites commerciales/techniques).

    Lecture tout rôle, écriture responsable/admin.
    Toujours scopé par société (TenantMixin). La société est posée côté serveur
    depuis l'utilisateur actif (jamais lue du corps de requête — multi-tenant).
    Filtre ?lead=<id> pour n'avoir que les RDV d'un lead donné.
    """
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    serializer_class = AppointmentSerializer
    queryset = Appointment.objects.select_related('lead', 'company').all()
    filterset_fields = ['lead', 'statut']
    ordering_fields = ['scheduled_at', 'date_creation']
    ordering = ['scheduled_at']

    def get_permissions(self):
        # VX245(a) — `ics` (téléchargement, lecture seule) rejoint les
        # READ_ACTIONS : tout rôle peut télécharger le `.ics` d'un RDV qu'il
        # peut déjà VOIR (queryset scopé société, jamais un nouveau droit).
        # ACVI3 (D-ACVI-2 = portée) — lecture sous `crm_voir`.
        if self.action in READ_ACTIONS or self.action == 'ics':
            return [DroitDeLaGrille('crm_voir')()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        # ALEA27 — portée équipe/sous-arbre : seuls les RDV d'un lead dans la
        # portée (responsable visible) ou créés par un utilisateur visible.
        # Portée 'all' (admin) → inchangé.
        qs = scope_queryset(qs, self.request.user, ['lead__owner', 'created_by'])
        lead_id = self.request.query_params.get('lead')
        if lead_id:
            qs = qs.filter(lead_id=lead_id)
        return qs

    def perform_create(self, serializer):
        """Company et created_by toujours posés côté serveur."""
        from .visites_rdv import book_appointment
        lead = serializer.validated_data['lead']
        scheduled_at = serializer.validated_data['scheduled_at']
        notes = serializer.validated_data.get('notes') or ''
        appt = book_appointment(
            lead=lead,
            scheduled_at=scheduled_at,
            notes=notes,
            user=self.request.user,
            # D-CHL5-74 — une visite à venir ne se remplace qu'après confirmation.
            avertir_existante=not serializer.validated_data.get('replanifier'),
        )
        # The serializer's save() would create a duplicate — we bypass it here
        # and return the already-created appointment via the serializer for the
        # response. Patch self so the serializer picks up the instance.
        serializer.instance = appt

    def perform_update(self, serializer):
        """ACRM23 (C-ACRM-016) — l'annulation, le changement de statut et le
        DÉPLACEMENT d'un rendez-vous sont journalisés au chatter du lead
        (acteur + ancien → nouveau) ; un déplacement RÉARME le rappel
        (``reminder_sent=False``). Un PATCH qui ne change rien reste muet."""
        avant = serializer.instance
        ancien_statut = avant.statut
        ancien_quand = avant.scheduled_at
        ancien_lead_id = avant.lead_id
        # AVIS5 (D-VIS-2) — déplacer le rendez-vous d'une visite en attente,
        # c'est déplacer la VISITE (seule source) : elle dérive ce rendez-vous.
        from .visites_rdv import deplacer_visite_du_rdv
        deplacer_visite_du_rdv(avant, serializer.validated_data,
                               self.request.user)
        rdv = serializer.save()
        changements = []
        if rdv.statut != ancien_statut:
            changements.append(
                f'{_libelle_statut_rdv(ancien_statut)} → '
                f'{_libelle_statut_rdv(rdv.statut)}')
        if rdv.scheduled_at != ancien_quand:
            changements.append(
                f'déplacé du {_quand_rdv(ancien_quand)} au '
                f'{_quand_rdv(rdv.scheduled_at)}')
            if rdv.reminder_sent:
                rdv.reminder_sent = False
                rdv.save(update_fields=['reminder_sent'])
        if changements and rdv.lead_id:
            _noter_rdv(rdv.lead, self.request.user,
                       f'RDV #{rdv.pk} : ' + ' ; '.join(changements))
        if rdv.lead_id and rdv.lead_id != ancien_lead_id and ancien_lead_id:
            _noter_rdv(Lead.objects.filter(pk=ancien_lead_id).first(),
                       self.request.user,
                       f'RDV #{rdv.pk} : rattaché à un autre lead')

    def perform_destroy(self, instance):
        """ACRM23 — la SUPPRESSION d'un rendez-vous est journalisée au
        chatter du lead (acteur, date du rendez-vous)."""
        lead = instance.lead
        pk, quand = instance.pk, instance.scheduled_at
        super().perform_destroy(instance)
        if lead is not None:
            _noter_rdv(lead, self.request.user,
                       f'RDV #{pk} du {_quand_rdv(quand)} : supprimé')

    @extend_schema(responses=sd.EXPORT_ICS)
    @action(detail=True, methods=['get'], url_path='ics')
    def ics(self, request, pk=None):
        """VX245(a) — `.ics` d'ÉVÉNEMENT UNIQUE pour CE rendez-vous (RFC 5545,
        1 VEVENT horodaté) — distinct du flux d'ABONNEMENT complet de
        `reporting.calendar.calendar_ics`. Réutilise la MÊME fonction pure
        `build_ics` (extraite pour être réutilisable, jamais une 2ᵉ
        implémentation ICS).

        Scopé société via `get_object()` (`CompanyScopedModelViewSet` — le
        RDV d'une autre société renvoie 404, jamais fabriqué)."""
        appt = self.get_object()
        from datetime import timedelta

        from django.http import HttpResponse

        from apps.reporting.calendar import build_ics

        lead_nom = f'{appt.lead.nom} {appt.lead.prenom or ""}'.strip()
        titre = f'RDV — {lead_nom}' if lead_nom else f'RDV #{appt.pk}'
        events = [{
            'uid': f'appointment-{appt.pk}',
            'start_dt': appt.scheduled_at,
            'end_dt': appt.scheduled_at + timedelta(hours=1),
            'summary': titre,
            'description': appt.notes or '',
        }]
        body = build_ics(request.user, events, calname=titre)
        resp = HttpResponse(body, content_type='text/calendar; charset=utf-8')
        resp['Content-Disposition'] = f'attachment; filename="rdv-{appt.pk}.ics"'
        return resp

    @extend_schema(request=None, responses=sd.OBJ)
    @action(detail=True, methods=['post'], url_path='confirmer-whatsapp',
            permission_classes=[IsResponsableOrAdmin])
    def confirmer_whatsapp(self, request, pk=None):
        """VX245(b) — aperçu du message de CONFIRMATION WhatsApp post-RDV
        (date/heure + lien `.ics`). N'ENVOIE RIEN : le commercial ouvre
        WhatsApp lui-même après avoir vérifié l'aperçu (même convention que
        `LeadViewSet.whatsapp_devis`)."""
        from .devis_views import _refus_pii_whatsapp
        from .visites_rdv import build_appointment_confirmation_whatsapp

        if refus := _refus_pii_whatsapp(request):  # ACVI4 — levé : le contrat reste celui du rendu.
            raise PermissionDenied(refus.data)
        appt = self.get_object()
        from .cadence_messages import garde_contact_du_lead
        garde_contact_du_lead(appt.lead)
        from django.utils import timezone  # AMSG15 — rien à confirmer
        if (appt.statut not in (Appointment.Statut.PLANIFIE, Appointment.Statut.CONFIRME)
                or appt.scheduled_at < timezone.now()):
            raise ConflitEtat('Rendez-vous annulé, effectué, manqué ou passé : rien à confirmer.')
        message, wa_url, ics_url = build_appointment_confirmation_whatsapp(
            request, appt)
        if wa_url is None:
            # ERR-ENF11-FUZZ-CRM — numéro lu sur la fiche du lead : refus
            # d'ÉTAT, 409 (même corps ``{detail}``).
            raise ConflitEtat('Numéro de téléphone invalide.')
        return Response({
            'message': message, 'wa_url': wa_url, 'ics_url': ics_url,
        })


def _creneau_du_corps(donnees):
    """AVIS33 (D-VIS-1) — ``(heure_debut, duree_minutes)`` lus du corps de
    « Planifier la visite », tous deux facultatifs (``None`` absents). Une
    heure illisible ou une durée non entière est un 400 nommant son champ ;
    les BORNES de la durée sont celles de ``planifier_visite``
    (``erreur_duree``), jamais une seconde copie."""
    from django.utils.dateparse import parse_time

    from core.champs_stricts import entier_ou_400

    brute = donnees.get('heure_debut') if hasattr(donnees, 'get') else None
    heure = None
    if brute not in (None, ''):
        try:
            heure = parse_time(brute) if isinstance(brute, str) else None
        except ValueError:
            heure = None
        if heure is None:
            raise DRFValidationError({'heure_debut': [
                'Heure illisible (format HH:MM attendu).']})
        heure = heure.replace(tzinfo=None, microsecond=0)
    duree = entier_ou_400(
        donnees.get('duree_minutes') if hasattr(donnees, 'get') else None,
        'duree_minutes')
    return heure, duree


class LeadVisitesActionsMixin:
    """SPL79 — actions visite de LeadViewSet (lecture des visites,
    planification, message de visite et son ouverture), déplacées de
    ``views.py`` à corps inchangés. ``locataire`` RESTE dans LeadViewSet.

    ``get_permissions`` coopératif (patron SPL75) : il ne garde QUE ses
    actions, sinon ``super()`` (la chaîne finit sur ``_RepliIsAdminMixin``).
    """

    def get_permissions(self):
        if self.action in ('visites', 'message_visite'):
            # VISITE-CADENCE — les deux LECTURES de la visite depuis la fiche
            # lead : sans cette garde elles retomberaient sur le
            # `[IsAdminRole()]` final — 403 pour la Commerciale, qui lit.
            return [HasPermissionOrLegacy('crm_voir')()]
        if self.action == 'planifier_visite':
            # VISITE-CADENCE — POSER un rendez-vous de visite est une
            # ÉCRITURE commerciale ordinaire (`crm_modifier`).
            return [HasPermissionOrLegacy('crm_modifier')()]
        if self.action == 'message_visite_ouvert':
            # CAD111 — journaliser l'ouverture du message de visite : une
            # ÉCRITURE commerciale (chatter), même garde que `whatsapp_devis`.
            return [IsResponsableOrAdmin()]
        return super().get_permissions()

    @extend_schema(responses=inline_serializer('CrmLeadVisites', {
        'visites': serializers.ListField(child=serializers.DictField()),
        'avertissement_sans_devis': serializers.CharField(),
        'rappel_juridique': serializers.CharField(),
    }))
    @action(detail=True, methods=['get'], url_path='visites',
            permission_classes=[HasPermissionOrLegacy('crm_voir')])
    def visites(self, request, pk=None):
        """Les visites techniques du lead, de la plus récente à la plus ancienne.

        CAD123 — plus l'AVERTISSEMENT (jamais un blocage) quand aucun devis
        n'est encore parti : la règle « la visite se propose après le devis »
        et son effet de bord juridique (CAD122), textes du serveur — deux
        chaînes vides sinon."""
        from apps.visites.selectors import visites_pour_lead

        from .cadence_visite import avertissement_visite

        lead = self.get_object()
        avertissement = avertissement_visite(lead)
        return Response({
            'visites': visites_pour_lead(lead),
            'avertissement_sans_devis': avertissement[
                'avertissement_sans_devis'],
            'rappel_juridique': avertissement['rappel_juridique'],
        })

    @extend_schema(request=sd.corps('CrmPlanifierVisiteRequest', commercial=serializers.IntegerField(required=False),
                                    date_prevue=serializers.DateField(),
                                    etape=serializers.RegexField(r'^[0-9]+$', required=False),
                                    # ERR-ENF11-FUZZ-CRM — publiés sans caractère nul (refusé 400).
                                    note_etape=ChaineStricte(required=False, allow_blank=True),
                                    notes=ChaineStricte(required=False, allow_blank=True),
                                    replanifier=serializers.BooleanField(required=False),
                                    # AVIS33 (D-VIS-1) — le créneau, facultatif.
                                    heure_debut=serializers.TimeField(
                                        required=False, allow_null=True),
                                    duree_minutes=serializers.IntegerField(
                                        required=False, allow_null=True,
                                        min_value=1, max_value=600)),
                   responses={201: inline_serializer('CrmLeadVisitePlanifiee', {
                       'visite': serializers.DictField(),
                       'prochaine_touche': serializers.DictField(allow_null=True),
                       'conflits': serializers.ListField(
                           child=serializers.DictField()),
                   }),
                       # ENF11 : « pas dans le passé » dépend de l'horloge du
                       # serveur, pas du corps → refus d'ÉTAT, 409.
                       409: inline_serializer('CrmLeadVisitePassee', {
                           'date_prevue': serializers.ListField(
                               child=serializers.CharField(), required=False),
                           'etape': serializers.ListField(
                               child=serializers.CharField(), required=False),
                           # D-CHL5-74 — visite à venir déjà posée.
                           'code': serializers.CharField(required=False),
                           'detail': serializers.CharField(required=False),
                           'visite_existante': serializers.DictField(
                               required=False),
                           'error': serializers.DictField(required=False)})})
    @action(detail=True, methods=['post'], url_path='visites/planifier',
            permission_classes=[HasPermissionOrLegacy('crm_modifier')])
    def planifier_visite(self, request, pk=None):
        """POSE un rendez-vous de visite technique sur ce lead.

        Corps : ``{date_prevue: 'AAAA-MM-JJ', commercial?: <id>, notes?,
        replanifier?, etape?, note_etape?}``. Chaque refus NOMME son champ
        (règle fondateur 08/09/2026) : jamais un « non enregistré » générique.

        L'écriture elle-même vit dans ``apps.visites.services.planifier_visite``
        — la visite appartient à cette app, le CRM ne fait que la lui demander.
        Les effets de bord (cadence recalée, chatter, notification à l'assigné)
        naissent de l'événement ``visite_planifiee``, pas d'ici.

        SUIVI E18 (30/09/2026) — la planification CLÔT la touche qui l'a
        demandée : ``etape`` (une touche de CE lead) et ``note_etape`` ; après
        la planification réussie, la touche encore à faire est close
        « visite acceptée » (``services.clore_etape_apres_planification``).
        ``replanifier`` DÉPLACE le rendez-vous en attente (SUIVI E5) ; sans lui,
        une visite à venir répond 409 ``visite_existante`` (D-CHL5-74). La
        réponse porte aussi ``prochaine_touche`` (forme E9, ou ``null``).
        """
        from django.utils.dateparse import parse_date

        from apps.visites.selectors import ligne_visite_pour_lead
        from apps.visites.services import (
            conflits_creneau, erreur_date_passee, planifier_visite)

        from .cadence_visite import clore_etape_apres_planification
        from .cadence_plan import _prochaine_touche_a_faire

        lead = self.get_object()
        # api-fuzz PR #1176 — corps non objet, ``notes``/``note_etape`` non
        # texte : 400 nommé (jamais un 500 plus loin).
        verifier_corps_texte(request, ('notes', 'note_etape'))
        # ENF11 (nocturne 15/10) — publiée ``format: date`` (« 0 » était un
        # texte « conforme » refusé) ; un non-texte est refusé, jamais un 500.
        brut = request.data.get('date_prevue') if hasattr(request.data, 'get') else None
        brut = brut.strip() if isinstance(brut, str) else ('?' if brut is not None else '')
        try:
            date_prevue = parse_date(brut) if brut else None
        except ValueError:  # bien formée mais impossible (2026-02-30)
            date_prevue = None
        if brut and date_prevue is None:
            return Response(
                {'date_prevue': ['Date illisible (format AAAA-MM-JJ '
                                 'attendu).']},
                status=status.HTTP_400_BAD_REQUEST)

        commercial = None
        brut_commercial = request.data.get('commercial')
        if brut_commercial not in (None, '', 0):
            from django.contrib.auth import get_user_model

            from core.champs_stricts import entier_ou_400
            # Borné à la SOCIÉTÉ de l'appelant : un id d'un autre locataire est
            # indiscernable d'un id inconnu (on ne confirme pas son existence).
            # api-fuzz PR #1176 — un identifiant non entier (``{}`` levait
            # dans le filtre : 500) est un 400 nommant ``commercial``.
            commercial = (get_user_model().objects
                          .filter(pk=entier_ou_400(brut_commercial, 'commercial'),
                                  company=request.user.company)
                          .first())
            if commercial is None:
                # Nocturne 24/10 : identifiant bien formé inconnu = 404 (corps
                # inchangé : l'exemple du contrat ``lead_visite_planifier``).
                return Response(
                    {'commercial': ['Utilisateur inconnu dans votre '
                                    'société.']},
                    status=status.HTTP_404_NOT_FOUND)

        # SUIVI E18 — la touche qui a demandé la planification : une touche
        # de CE lead (donc de la société de l'appelant, ``get_object`` étant
        # borné), vérifiée AVANT toute écriture.
        etape = None
        brut_etape = request.data.get('etape')
        if brut_etape not in (None, '', 0):
            numerique = str(brut_etape).isascii() and str(brut_etape).isdigit()
            if numerique and len(str(brut_etape)) <= 18:
                etape = lead.relance_etapes.filter(pk=int(brut_etape)).first()
            if etape is None:
                # Le schéma publie ``^[0-9]+$`` — un identifiant bien formé
                # (même trop long pour une clé) inconnu de ce lead est un refus
                # d'état, 409 : le lead, lui, existe (api-fuzz-full 41773314544,
                # « Resource is not available after creation » sur le 404) ; un
                # texte qui n'en est pas un reste un 400.
                return Response(
                    {'etape': ['Étape de relance inconnue sur ce lead.']},
                    status=(status.HTTP_409_CONFLICT if numerique
                            else status.HTTP_400_BAD_REQUEST))
        replanifier = request.data.get('replanifier') in (
            True, 'true', 'True', '1', 1)
        # COCKPIT-CONTRÔLE B8 — l'échéance que la touche avait au moment où on
        # la TRAITE, lue AVANT la planification : celle-ci décale le suivi
        # pendant (donc cette touche) jusqu'après la visite.
        echeance_avant = (None if etape is None else
                          (etape.due_at, etape.due_date, etape.due_initial_at))

        # ENF11 — date passée = refus d'ÉTAT (horloge serveur) : 409, même
        # corps ``{date_prevue: [message]}`` que l'ancien 400.
        heure_debut, duree_minutes = _creneau_du_corps(request.data)

        passee = erreur_date_passee(date_prevue)
        if passee:
            raise ConflitEtat({'date_prevue': [passee]})
        # Fiche d'exemple : le bouton fait ce que fait la date tapée sur la
        # fiche (rien ne part, la même visite se déplace) ; ni créneau, ni
        # autre personne (K22).
        if lead.exemple and (heure_debut or duree_minutes
                             or commercial not in (None, request.user)):
            raise ConflitEtat(GESTE_REFUSE)
        visite, erreurs = planifier_visite(
            lead, request.user, date_prevue, commercial=commercial,
            notes=(request.data.get('notes') or ''), replanifier=replanifier or lead.exemple,
            assigne_par_defaut=request.user if lead.exemple else None,
            heure_debut=heure_debut, duree_minutes=duree_minutes,
            avertir_existante=not (replanifier or lead.exemple))
        if erreurs:
            # ERR-ENF11-FUZZ-CRM — un commercial désactivé (société déjà
            # vérifiée plus haut) est un refus d'ÉTAT : 409, même corps.
            if set(erreurs) == {'commercial'}:
                raise ConflitEtat(erreurs)
            return Response(erreurs, status=status.HTTP_400_BAD_REQUEST)
        if etape is not None:
            clore_etape_apres_planification(
                etape, request.user,
                note=(request.data.get('note_etape') or ''),
                echeance_avant=echeance_avant)
        # AVIS33 — chevauchements du technicien : avertissement, jamais refus
        # (même fonction que la création côté visites, AVIS6).
        return Response({'visite': ligne_visite_pour_lead(visite),
                         'prochaine_touche': _prochaine_touche_publique(
                             _prochaine_touche_a_faire(lead)),
                         'conflits': conflits_creneau(visite)},
                        status=status.HTTP_201_CREATED)

    @extend_schema(parameters=[sd.param('cle', enum=[*CLES_MESSAGE_VISITE], required=True,
                                        description='Clé du message.')],
                   responses={200: inline_serializer('CrmLeadMessageVisite', {
                       'corps_fr': serializers.CharField(),
                       'corps_darija': serializers.CharField(),
                   }), 409: sd.REFUS_RENDU_WHATSAPP})
    @action(detail=True, methods=['get'], url_path='message-visite',
            permission_classes=[HasPermissionOrLegacy('crm_voir')])
    def message_visite(self, request, pk=None):
        """Le message de visite à copier-coller, rendu côté serveur.

        ``?cle=visite_proposition|visite_confirmation``. MÊME machinerie que
        les messages de cadence : ``{conseiller}`` est le RESPONSABLE du lead
        (jamais un prénom codé en dur), et une phrase dont le placeholder n'a
        pas de valeur réelle est OMISE — un lead sans date de visite ne reçoit
        donc pas « la visite prévue  chez vous ».

        LECTURE PURE : le serveur REND, il n'ENVOIE pas (décision D5).
        """
        from .serializers_communs import pii_masquee_pour
        from .cadence_messages import (
            cles_message_visite_du_lead, garde_contact_du_lead, message_visite_pour_lead)

        cle = (request.query_params.get('cle') or '').strip()
        lead = self.get_object()
        garde_contact_du_lead(lead)
        # CAD111 — les liens wa.me sont construits ICI (E.164) ; un rôle sans
        # `client_pii_voir` ne reçoit aucun numéro (liens nuls, `phone` vide).
        # AGR526 — `dossier_fda` / `dossier_8221` seulement pour le lead dont
        # le playbook de segment les confirme.
        rendu = message_visite_pour_lead(
            lead, cle, user=request.user,
            masquer_numero=pii_masquee_pour(request.user))
        if rendu is None:
            return Response(
                {'cle': ['Message de visite inconnu « ' + cle + ' ». Clés '
                         'connues : '
                         + ', '.join(cles_message_visite_du_lead(lead)) + '.']},
                status=status.HTTP_400_BAD_REQUEST)
        return Response(rendu)

    @extend_schema(request=sd.corps('CrmMessageVisiteOuvertRequest',
                                    cle=ChoixDocumente(choices=CLES_MESSAGE_VISITE + CLES_MESSAGE_DOSSIER),
                                    etape=serializers.RegexField(r'^[0-9]+$', required=False),
                                    langue=ChoixDocumente(choices=LANGUES_MESSAGE_VISITE, required=False)),
                   responses=inline_serializer('CrmMessageVisiteOuvert', {
                       'journalise': serializers.BooleanField(),
                       'cle': serializers.CharField(),
                       'langue': serializers.CharField(),
                       'etape': serializers.IntegerField(allow_null=True),
                   }))
    @action(detail=True, methods=['post'], url_path='message-visite/ouvert',
            permission_classes=[IsResponsableOrAdmin])
    def message_visite_ouvert(self, request, pk=None):
        """CAD111 — le message de VISITE vient d'être OUVERT dans WhatsApp.

        Jumeau POST de la lecture ``message-visite`` (même patron que la
        touche : ``window.open`` d'abord, puis cet appel best-effort). Corps :
        ``{cle, langue, etape?}``. Journalise « WhatsApp ouvert » au chatter
        (tentative + premier contact + AuditLog) — JAMAIS « fait » : aucune
        issue, aucune touche avancée. ``etape`` (une touche à faire de CE lead)
        rattache l'ouverture à la touche, que son panneau « Fait » reconnaît.
        Refus 400 nommant le champ (``cle``, ``langue``, ``etape``) ; une
        ``etape`` numérique qui ne désigne aucune touche à faire de CE lead
        = 409 nommé (ENF51)."""
        from .cadence_messages import (
            LANGUES_MESSAGE_VISITE,
            cle_message_visite_autorisee,
            cles_message_visite_du_lead,
            journaliser_message_visite_ouvert,
        )
        lead = self.get_object()
        from .cadence_messages import garde_contact_du_lead
        garde_contact_du_lead(lead)
        # api-fuzz PR #1176 — ``cle``/``langue`` non texte (``[null, null]``
        # levait ``.strip()`` : 500) ou corps non objet : 400 nommé.
        cle = texte_verifie(request, 'cle', 'langue')
        # AGR526 — mêmes clés que la lecture `message-visite` pour CE lead.
        # ERR-ENF11-FUZZ-CRM : une clé PUBLIÉE que CE lead n'ouvre pas (dossier
        # FDA/82-21 hors profil) est un refus d'ÉTAT, 409 ; hors liste, 400.
        if not cle_message_visite_autorisee(lead, cle):
            from core.conflit_etat import ConflitEtat
            refus = (ConflitEtat if cle in CLES_MESSAGE_VISITE + CLES_MESSAGE_DOSSIER
                     else DRFValidationError)
            raise refus({'erreurs': {'cle': (
                f'« Message de visite » inconnu : « {cle} ». Clés connues : '
                + ', '.join(cles_message_visite_du_lead(lead)) + '.')}})
        langue = (request.data.get('langue') or 'fr').strip()
        if langue not in LANGUES_MESSAGE_VISITE:
            raise DRFValidationError({'erreurs': {'langue': (
                f'« Langue du message » inconnue : « {langue} ». Langues : '
                + ', '.join(LANGUES_MESSAGE_VISITE) + '.')}})
        etape = None
        brut = str(request.data.get('etape') or '').strip()
        if brut:
            if brut.isdigit():
                etape = (RelanceEtape.objects
                         .filter(pk=int(brut), lead=lead, company=lead.company,
                                 statut=RelanceEtape.Statut.A_FAIRE)
                         .first())
            if etape is None:  # ENF51 : le lead existe, la touche nommée non → 409 (règle d'ENF40)
                from core.conflit_etat import ConflitEtat
                refus = ConflitEtat if brut.isdigit() else DRFValidationError
                raise refus({'erreurs': {'etape': (
                    '« Touche » : aucune touche à faire de ce lead ne porte '
                    f'l’identifiant « {brut} ».')}})
        journaliser_message_visite_ouvert(
            lead, request.user, cle=cle, langue=langue, etape=etape)
        try:
            from apps.audit.models import AuditLog
            from apps.audit.recorder import record
            record(AuditLog.Action.WHATSAPP, instance=lead,
                   detail=f'Message de visite ouvert ({cle})')
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning('CAD111: AuditLog non écrit (lead #%s)', lead.pk,
                           exc_info=True)
        return Response({'journalise': True, 'cle': cle, 'langue': langue,
                         'etape': etape.pk if etape is not None else None})
