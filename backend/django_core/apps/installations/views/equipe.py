"""Vue DC40 — équipe terrain CANONIQUE.

``EquipeViewSet`` : CRUD des équipes terrain (membres = utilisateurs) — le
modèle d'équipe UNIQUE réutilisé par le roster (FG169), le plan de charge
(FG299) et le planning camionnette (FG303). Lecture tout rôle, écriture
responsable/admin. Multi-tenant via ``TenantMixin`` : le queryset est filtré
sur la société de l'utilisateur et la société + ``created_by`` sont posés côté
serveur (jamais lus du corps). Les cibles (membres, chef) sont validées tenant :
elles doivent appartenir à la société de l'utilisateur.

ACHT1900 — indisponibilité d'une ÉQUIPE (``indisponibilites/`` : lecture,
saisie ; ``indisponibilites/retirer/``). Un geste écrit UNE ligne qui vise
l'équipe (``IndisponibiliteRessource.equipe``) ; elle vaut pour chacun de ses
membres partout où une absence est lue (``indisponibilites.absences_des_personnes``).
Retirer MARQUE la ligne (``retiree_le``, ``retiree_par``) : rien n'est
supprimé, et une ligne retirée n'est plus lue par aucun écran
(``indisponibilites.indisponibilites_actives``). Lecture : ``planning_semaine
.lire_indisponibilites``, celle du Planning et d'« Aujourd'hui ». Saisie et
retrait : qui planifie (écriture des équipes), jamais le rôle Technicien."""
import datetime

from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.response import Response

from authentication.equipes_structure import enregistrer_equipe
from authentication.permissions import LectureDuModule, IsResponsableOrAdmin
from core.champs_stricts import date_ou_400
from core.dates import aujourd_hui_local
from core.permissions import declared_action_permissions
from core.viewsets import CompanyScopedModelViewSet
from apps.core.destroy_mixins import UsageGuardedDestroyMixin

from .. import garde_absence
from ..droits_intervention import EquipesAuBureau
from ..models import Equipe, IndisponibiliteRessource
from ..permissions import FicheReserveeAuBureau, lit_seulement_l_etat
from ..planning_semaine import lire_indisponibilites
from ..indisponibilites import indisponibilites_actives
from ..serializers import EquipeSerializer
from . import _openapi as oa

READ_ACTIONS = ['list', 'retrieve']
#: ACHT1900 — fenêtre lue par défaut (jours) et longueur maximale d'un motif.
FENETRE_INDISPO_JOURS = 60
MOTIF_INDISPO_MAX = 200
#: Borne d'une absence saisie (un an) : une date de fin lointaine ne casse aucun écran.
DUREE_INDISPO_MAX_JOURS = 366
#: Corps publiés (contrat ``chantiers_planning_semaine.json``,
#: ``saisie_indisponibilite``) : dates ISO, type du modèle FG302.
CORPS_INDISPONIBILITE = {
    'type': 'object', 'required': ['du'],
    'properties': {
        'du': {'type': 'string', 'format': 'date'},
        'au': {'type': 'string', 'format': 'date', 'nullable': True},
        'motif': {'type': 'string', 'nullable': True, 'maxLength': MOTIF_INDISPO_MAX},
        'type': {'type': 'string', 'enum': list(IndisponibiliteRessource.Type.values)}}}
CORPS_RETRAIT_INDISPONIBILITE = {
    'type': 'object', 'required': ['ids'],
    'properties': {'ids': {'type': 'array', 'minItems': 1, 'maxItems': 500,
                           'items': {'type': 'integer', 'minimum': 1}}}}


class LectureDesEquipes(LectureDuModule):
    """P45-02 (décision de l'orchestrateur, rejeu des droits du tour 5) — la
    LISTE des équipes se lit par tout profil qui ouvre le Planning : un rôle
    du module, ou celui qui lit les chantiers par l'octroi de la vue chantier
    (Admin Ventes) sans être réduit à la vue d'état (Commercial). Lecture
    seule : des noms, aucun coût ; rien d'autre de la route n'est ouvert."""

    def has_permission(self, request, view):
        if super().has_permission(request, view):
            return True
        user = getattr(request, 'user', None)
        role = getattr(user, 'role', None)
        if role is None or not getattr(user, 'is_authenticated', False) or (
                user.est_externe or lit_seulement_l_etat(user)):
            return False
        from apps.roles.permissions_registre import OCTROIS_LECTURE
        octroi = OCTROIS_LECTURE.get(('installations', 'InstallationViewSet'), ())
        return bool(set(octroi) & set(role.permissions or []))


class SaisieIndisponibilite(BasePermission):
    """ACHT1900 — lire les indisponibilités d'une équipe : tout rôle du module ;
    les poser ou les retirer : qui planifie (``IsResponsableOrAdmin``, la garde
    d'écriture des équipes) et jamais le rôle Technicien
    (``FicheReserveeAuBureau``, dont le message est rendu)."""

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            gardes = [LectureDuModule()]
        else:
            gardes = [IsResponsableOrAdmin(), FicheReserveeAuBureau()]
        for garde in gardes:
            if not garde.has_permission(request, view):
                message = getattr(garde, 'message', None)
                if message:
                    self.message = message
                return False
        return True


def _check_members_tenant(serializer, company):
    """Tenant safety : les membres et le chef ciblés doivent appartenir à la
    société de l'utilisateur (sinon on affecterait/fuiterait une autre
    société)."""
    cid = getattr(company, 'id', None)
    membres = serializer.validated_data.get('membres')
    if membres:
        for membre in membres:
            if getattr(membre, 'company_id', None) != cid:
                raise ValidationError({'membres': 'Membre inconnu.'})
    chef = serializer.validated_data.get('chef')
    if chef is not None and getattr(chef, 'company_id', None) != cid:
        raise ValidationError({'chef': 'Chef inconnu.'})


@oa.listing(p0=oa.qs('actif'))
class EquipeViewSet(oa.JsonOnlyMixin, UsageGuardedDestroyMixin, CompanyScopedModelViewSet):
    """DC40 — équipes terrain (membres = utilisateurs). Lecture tout rôle,
    écriture responsable/admin. Société + `created_by` posés côté serveur ;
    membres/chef validés tenant. Filtrable par `actif`."""
    queryset = Equipe.objects.select_related(
        'chef', 'created_by').prefetch_related('membres').all()
    serializer_class = EquipeSerializer

    def get_permissions(self):
        declared = declared_action_permissions(self)
        if declared is not None:
            return declared          # la garde de l'@action prime (AUD421)
        if self.action == 'list':
            return [LectureDesEquipes()]  # P45-02 : qui ouvre le Planning
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin(), EquipesAuBureau()]  # jamais le Technicien

    def get_queryset(self):
        qs = super().get_queryset()
        actif = self.request.query_params.get('actif')
        if actif is not None:
            val = str(actif).lower() in ('1', 'true', 'oui', 'yes')
            qs = qs.filter(actif=val)
        return qs

    def destroy_guard_message(self, equipe):
        # ACHT73 — `Intervention.equipe_ref` est SET_NULL : supprimer une
        # équipe affectée effacerait l'équipe de ses interventions.
        nb = equipe.interventions.count()
        if nb:
            return (f"Affectée à {nb} intervention{'s' if nb > 1 else ''} — "
                    "désactivez l'équipe plutôt que de la supprimer.")
        return None

    def perform_create(self, serializer):
        company = self.request.user.company
        _check_members_tenant(serializer, company)
        # Fondateur 26/10/2026 — une seule équipe par personne ; le chef
        # devient le superviseur des membres (authentication.equipes_structure).
        enregistrer_equipe(
            serializer, 'chef', company=company, created_by=self.request.user)

    def perform_update(self, serializer):
        company = self.request.user.company
        _check_members_tenant(serializer, company)
        enregistrer_equipe(serializer, 'chef', company=company)

    def perform_destroy(self, instance):
        # Fondateur 26/10/2026 — l'équipe supprimée rend leur superviseur à
        # ses membres (posé par l'équipe, jamais à la main).
        # Organigramme (27/10/2026) : puis la hiérarchie est recalculée.
        from authentication.equipes_structure import supprimer_equipe
        supprimer_equipe(
            instance, 'chef', lambda: super(EquipeViewSet, self).perform_destroy(instance))

    # ── ACHT1900 — indisponibilités de l'équipe ─────────────────────────────

    def _fenetre_indispo(self, request):
        """Fenêtre lue ``(debut, fin)`` : 60 jours quand une borne manque (à
        partir d'aujourd'hui, de ``debut``, ou jusqu'à ``fin``). Une requête
        bien formée ne reçoit jamais 400 : fenêtre inversée ⇒ ``None`` (liste
        vide) ; fenêtre de plus d'un an ⇒ bornée à un an depuis ``debut``."""
        soixante = datetime.timedelta(days=FENETRE_INDISPO_JOURS)
        debut = date_ou_400(request.query_params.get('debut'), 'debut')
        fin = date_ou_400(request.query_params.get('fin'), 'fin')
        try:
            if debut is None:
                debut = fin - soixante if fin else aujourd_hui_local()
            if fin is None:
                fin = debut + soixante
        except OverflowError:  # borne au bout du calendrier
            debut, fin = debut or datetime.date.min, fin or datetime.date.max
        if fin < debut:
            return None
        # Lecture jour par jour : la fenêtre servie est bornée (un an), jamais refusée.
        if (fin - debut).days > DUREE_INDISPO_MAX_JOURS:
            fin = debut + datetime.timedelta(days=DUREE_INDISPO_MAX_JOURS)
        return debut, fin

    @oa.extend_schema(methods=['get'], parameters=[oa.qd('debut'), oa.qd('fin')],
                      responses={200: oa.LIST, 400: oa.OBJ, 404: oa.OBJ})
    @oa.extend_schema(methods=['post'], request={'application/json': CORPS_INDISPONIBILITE},
                      responses={201: oa.OBJ, 400: oa.OBJ, 403: oa.OBJ})
    @action(detail=True, methods=['get', 'post'], url_path='indisponibilites',
            permission_classes=[SaisieIndisponibilite])
    def indisponibilites(self, request, pk=None):
        """GET : les indisponibilités de l'équipe sur ``?debut=&fin=`` (60 jours
        à partir d'aujourd'hui par défaut). POST ``{du, au, motif, type}`` : pose
        l'absence de TOUTE l'équipe ; 201 = la ligne créée (même forme)."""
        equipe = self.get_object()
        company = request.user.company
        if request.method == 'GET':
            fenetre = self._fenetre_indispo(request)
            if fenetre is None:
                return Response([])
            lignes, _pleins = lire_indisponibilites(company, [equipe], *fenetre)
            return Response(lignes)
        corps = oa.corps_objet(request)
        du = date_ou_400(corps.get('du'), 'du')
        if du is None:
            raise ValidationError({'du': ['Ce champ est obligatoire.']})
        au = date_ou_400(corps.get('au'), 'au') or du
        if au < du:
            raise ValidationError({'au': ['La date de fin doit être postérieure ou égale '
                                          'à la date de début.']})
        if (au - du).days > DUREE_INDISPO_MAX_JOURS:
            raise ValidationError({'au': [
                f'Une indisponibilité dure {DUREE_INDISPO_MAX_JOURS} jours au plus.']})
        motif = oa.texte_corps(request, 'motif')
        if len(motif) > MOTIF_INDISPO_MAX:
            raise ValidationError(
                {'motif': [f'{MOTIF_INDISPO_MAX} caractères au plus.']})
        types = IndisponibiliteRessource.Type
        type_indispo = oa.choix_corps(
            request, 'type', types.values, types.AUTRE.value if motif else types.CONGE.value)
        # UNE ligne vise l'équipe. Rejouer le même geste ne double rien : la
        # ligne ACTIVE identique est rendue telle quelle.
        commun = dict(company=company, equipe=equipe, type_indispo=type_indispo,
                      date_debut=du, date_fin=au)
        with transaction.atomic():
            if not any((r.motif or '').strip() == motif
                       for r in indisponibilites_actives().filter(**commun)):
                IndisponibiliteRessource.objects.create(
                    **commun, motif=motif or None, created_by=request.user)
        lignes, _pleins = lire_indisponibilites(company, [equipe], du, au)
        ligne = next(x for x in lignes if (x['du'], x['au'], x['type'], x['motif'] or '') == (
            du.isoformat(), au.isoformat(), type_indispo, motif))
        # Tour 3 du Planning (G5) — l'absence tombe sur des poses déjà
        # placées : on AVERTIT avec leur liste (clés servies seulement alors).
        touchees = garde_absence.poses_touchees(company, equipe, du, au)
        if touchees:
            ligne = dict(ligne, poses_touchees=touchees,
                         avertissement=garde_absence.avertissement_poses_touchees(touchees))
        return Response(ligne, status=status.HTTP_201_CREATED)

    @oa.extend_schema(request={'application/json': CORPS_RETRAIT_INDISPONIBILITE},
                      responses={204: None, 400: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ})
    @action(detail=True, methods=['post'], url_path='indisponibilites/retirer',
            permission_classes=[SaisieIndisponibilite])
    def retirer_indisponibilites(self, request, pk=None):
        """POST ``{"ids": [...]}`` (les ``ids`` d'une ligne lue) : retire ces
        absences — celles de CETTE équipe seulement (jamais l'absence
        personnelle d'un membre, qui se retire sur sa propre ligne) ; 204.
        La ligne est MARQUÉE retirée (qui, quand), jamais supprimée."""
        equipe = self.get_object()
        ids = oa.ids_entiers(oa.corps_objet(request).get('ids'), 'ids')
        lignes = indisponibilites_actives().filter(
            equipe=equipe, company=request.user.company, id__in=ids)
        if not lignes.exists():
            raise NotFound('Indisponibilité introuvable pour cette équipe.')
        if not any(f.name == 'retiree_le' for f in IndisponibiliteRessource._meta.get_fields()):
            # Champs de retrait (migration 0146) pas encore posés : on refuse
            # plutôt que de supprimer une ligne.
            raise ValidationError({'ids': ["Le retrait n'est pas encore disponible."]})
        lignes.update(retiree_le=timezone.now(), retiree_par=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
