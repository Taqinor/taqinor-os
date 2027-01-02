import json
import logging

from django.db.models import Q
from rest_framework import generics, permissions
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier, IsAdminRole, IsAnyRole, IsResponsableOrAdmin,
)
from core.conflit_etat import ConflitEtat
from core.events import saved_view_shared
from core.permissions import declared_action_permissions
from core.viewsets import CompanyScopedModelViewSet

from .models import EcranRecent, FavoriUtilisateur, SavedView, UxParametres
from .permissions import PeutDefinirVueDefautRole, PeutPartagerVueEquipe
from .serializers import (
    TYPES_FAVORISABLES, FavoriUtilisateurSerializer, SavedViewSerializer,
    UxParametresSerializer, cible_du_favori,
)
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework.parsers import JSONParser

logger = logging.getLogger(__name__)


def _is_valid_configuration(configuration):
    """NTUX34 — validation STRUCTURELLE de `configuration` (aucun registre de
    champs par écran n'existe côté serveur — `SavedView.configuration` est un
    blob JSON opaque au backend, cf. models.py — donc on vérifie sa FORME,
    pas la validité métier de chaque champ). `colonnes_visibles`, si présent,
    doit être une liste ; `filtres`, si présent, doit respecter le contrat
    `{op, conditions: [...]}`  de `filterLogic.js` (`isGroup`)."""
    if not isinstance(configuration, dict):
        return False
    colonnes = configuration.get('colonnes_visibles')
    if colonnes is not None and not isinstance(colonnes, list):
        return False
    filtres = configuration.get('filtres')
    if filtres is not None:
        if not isinstance(filtres, dict) or not isinstance(filtres.get('conditions'), list):
            return False
    return True


# NTUX35 — champs CONVENTIONNELS servant d'identifiant métier STABLE entre
# environnements (jamais l'`object_id` brut, qui diffère). Testés dans cet
# ordre ; le premier PRÉSENT ET NON VIDE sur l'instance cible est retenu.
# Générique : aucune app métier n'est importée ici, seule une introspection
# `getattr` par nom de champ conventionnel (`reference` — Devis/Facture/
# BonCommande/Ticket… ; `numero` ; `sku` — Produit ; `email` — Lead/Client).
_CHAMPS_IDENTIFIANT_CANDIDATS = ('reference', 'numero', 'sku', 'email', 'code')


def _identifiant_metier(instance):
    """(champ, valeur) du premier champ candidat non vide sur `instance`, ou
    (None, None) si aucun ne correspond (ex. un `Chantier` sans référence
    propre) — la ligne export reste alors identifiée par son seul libellé,
    et l'import la marquera « non résolue » plutôt que d'inventer une clé."""
    if instance is None:
        return None, None
    for champ in _CHAMPS_IDENTIFIANT_CANDIDATS:
        valeur = getattr(instance, champ, None)
        if valeur:
            return champ, str(valeur)
    return None, None


def _lignes_du_fichier_ou_400(fichier):
    """Lignes (en-têtes normalisés) du CSV/XLSX déposé, ou 400 « fichier
    illisible ». CI #1003 (fuzz) — un PNG déposé sous le nom ``fichier`` était
    lu comme un CSV : ``csv.Error`` (retour chariot isolé) remontait en 500. Un
    XLSX corrompu (zip, XML) prenait le même chemin. Le schéma ne dit que
    ``format: binary`` : le refus d'un fichier non tabulaire est un 400 honnête."""
    import csv
    import zipfile

    from openpyxl.utils.exceptions import InvalidFileException

    from apps.dataimport.parsing import iter_rows, normalize_header

    try:
        _headers, raw_rows = iter_rows(fichier.read(), fichier.name)
    except (csv.Error, zipfile.BadZipFile, InvalidFileException, KeyError,
            ValueError, OSError, SyntaxError):
        raise ValidationError({'fichier': (
            'Lecture du fichier impossible : un CSV ou un XLSX est attendu.')})
    return [{normalize_header(k): v for k, v in row.items()} for row in raw_rows]


def _texte_hors_bornes(valeur, longueur_max):
    """Vrai si ``valeur`` ne tient pas dans un ``CharField(longueur_max)``
    PostgreSQL (trop longue, ou portant l'octet NUL qu'il refuse — 500)."""
    return len(valeur) > longueur_max or chr(0) in valeur


def _porte_un_nul(valeur):
    """Vrai si une chaîne (clé ou valeur) du JSON ``valeur`` porte l'octet NUL
    (refusé par ``jsonb`` : 500 à l'écriture)."""
    if isinstance(valeur, str):
        return chr(0) in valeur
    if isinstance(valeur, list):
        return any(_porte_un_nul(element) for element in valeur)
    if isinstance(valeur, dict):
        return any(_porte_un_nul(cle) or _porte_un_nul(element)
                   for cle, element in valeur.items())
    return False


_VIEWS_SAVED_VIEW_VIEW_SET_IMPORTER_REPONSE = inline_serializer('ViewsSavedViewViewSetImporterReponse', {
    'created': drf_serializers.JSONField(allow_null=True),
    'erreurs': drf_serializers.JSONField(allow_null=True),
})


@extend_schema_view(list=extend_schema(parameters=[
    OpenApiParameter('ecran', OpenApiTypes.STR, required=False)]))
class SavedViewViewSet(CompanyScopedModelViewSet):
    """NTUX1/2 — CRUD des vues sauvegardées, filtré par `?ecran=`. Une vue est
    visible si l'appelant en est le propriétaire, OU si elle est partagée à
    l'équipe (`visibilite=EQUIPE`) — la société est déjà bornée par
    `TenantMixin.get_queryset`. Lecture ouverte à tout rôle authentifié ;
    écriture limitée au propriétaire (une vue d'un autre utilisateur n'est
    modifiable/supprimable que si elle est la vue par défaut d'un rôle ET que
    l'appelant a le droit de la définir — cf. `IsResponsableOrAdmin`)."""
    queryset = SavedView.objects.select_related('owner', 'role').all()
    serializer_class = SavedViewSerializer
    parser_classes = [JSONParser]

    def get_queryset(self):
        qs = super().get_queryset()
        ecran = self.request.query_params.get('ecran')
        if ecran:
            qs = qs.filter(ecran=ecran)
        user = self.request.user
        return qs.filter(
            Q(owner=user) | Q(visibilite=SavedView.Visibilite.EQUIPE),
        )

    def list(self, request, *args, **kwargs):
        # NTUX39 — marque CET utilisateur comme ayant consulté `ecran`
        # MAINTENANT (`EcranRecent`, substitut serveur de NTUX11 — le widget
        # « Récents » vit en localStorage, jamais transmis au serveur). Une
        # ligne par (company, owner, ecran), best-effort : jamais bloquant.
        ecran = request.query_params.get('ecran')
        if ecran:
            try:
                EcranRecent.objects.update_or_create(
                    company=request.user.company, owner=request.user, ecran=ecran)
            except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
                logger.exception(
                    'EcranRecent: mise à jour échouée (%s, %s)',
                    request.user.pk, ecran)
        return super().list(request, *args, **kwargs)

    def get_permissions(self):
        # NTUX23/34 — les actions de gouvernance de l'écran `/parametres/vues`
        # (liste TOUTE la company, export xlsx, import CSV) sont réservées
        # Directeur/Admin, comme `definir_par_defaut_role` (NTUX2).
        # NTUX31 — `definir_par_defaut_role` exige EN PLUS la permission fine
        # `ux.vue.definir_defaut_role`, administrable dans l'éditeur de rôles
        # (jamais à la place du palier existant — un compte hérité sans rôle
        # fin garde son accès via le repli légacy de `_user_has_or_legacy`).
        if self.action == 'definir_par_defaut_role':
            return [IsResponsableOrAdmin(), PeutDefinirVueDefautRole()]
        if self.action in ('toutes_company', 'export_xlsx', 'importer'):
            return [IsAdminRole()]  # ADRG81 — Directeur/Admin, comme dit
        return [IsAnyRole()]

    def _verifier_partage_autorise(self, serializer, instance=None):
        """NTUX27 — refuse de PARTAGER une vue à l'équipe quand la société a
        désactivé `permettre_vues_partagees_equipe`.

        Ne fire QUE sur une bascule vers EQUIPE : une vue DÉJÀ partagée éditée
        pour une autre raison garde sa visibilité (le réglage repasse les vues
        existantes en lecture seule, il n'en supprime ni n'en départage aucune).
        """
        if serializer.validated_data.get('visibilite') != SavedView.Visibilite.EQUIPE:
            return
        if instance is not None and instance.visibilite == SavedView.Visibilite.EQUIPE:
            return
        parametres = UxParametres.get_or_default(self.request.user.company)
        if not parametres.permettre_vues_partagees_equipe:
            # api-fuzz : corps conforme, c'est le réglage STOCKÉ de la société
            # qui s'y oppose (état) : 409, plus 400.
            raise ConflitEtat(
                "Le partage de vues à l'équipe est désactivé pour votre société.")
        # NTUX31 — permission fine EN PLUS du réglage société ci-dessus (jamais
        # à sa place) : un rôle fin doit porter `ux.vue.partager_equipe` pour
        # partager une vue ; un compte hérité sans rôle fin garde son accès
        # actuel via le repli légacy de `PeutPartagerVueEquipe`.
        if not PeutPartagerVueEquipe().has_permission(self.request, self):
            raise PermissionDenied(
                "Permission « ux.vue.partager_equipe » requise pour partager "
                "une vue à l'équipe.")

    def perform_create(self, serializer):
        self._verifier_partage_autorise(serializer)
        self._verifier_limite_vues()
        instance = serializer.save(
            company=self.request.user.company, owner=self.request.user)
        if instance.visibilite == SavedView.Visibilite.EQUIPE:
            self._emettre_saved_view_shared(instance, 'partagee')

    def _verifier_limite_vues(self):
        """NTUX28 — refuse la création au-delà de `max_vues_par_utilisateur`
        (réglage société, NTUX27) ; jamais de suppression automatique
        silencieuse d'une vue existante."""
        parametres = UxParametres.get_or_default(self.request.user.company)
        limite = parametres.max_vues_par_utilisateur
        actuel = SavedView.objects.filter(
            company=self.request.user.company, owner=self.request.user,
        ).count()
        if actuel >= limite:
            # api-fuzz full 24/10 — corps conforme, c'est le NOMBRE de vues
            # déjà enregistrées (état) qui s'y oppose : 409, plus 400.
            raise ConflitEtat(
                f'Limite de {limite} vues personnelles atteinte. '
                'Supprimez-en une avant d\'en créer une nouvelle.')

    def perform_update(self, serializer):
        instance = self.get_object()
        # Garde-fou NTUX2 : une vue par défaut de rôle n'est modifiable que par
        # son propriétaire OU par qui a le droit de la (re)définir.
        if instance.owner_id != self.request.user.id and not (
            instance.est_defaut_role and IsResponsableOrAdmin().has_permission(self.request, self)
        ):
            raise PermissionDenied("Vous ne pouvez modifier que vos propres vues.")
        self._verifier_partage_autorise(serializer, instance=instance)
        etait_equipe = instance.visibilite == SavedView.Visibilite.EQUIPE
        ancienne_configuration = instance.configuration
        updated = serializer.save()
        # NTUX39 — notifie SEULEMENT si la vue ÉTAIT et RESTE partagée à
        # l'équipe ET que ses filtres/colonnes (`configuration`) ont changé
        # (jamais sur le partage initial, déjà couvert par NTUX32
        # `saved_view_shared`, ni sur un simple renommage).
        if (etait_equipe and updated.visibilite == SavedView.Visibilite.EQUIPE
                and updated.configuration != ancienne_configuration):
            self._notifier_vue_equipe_modifiee(updated)

    def _notifier_vue_equipe_modifiee(self, view):
        """NTUX39 — notifie les utilisateurs ayant consulté récemment (30
        derniers jours, `EcranRecent`) l'écran de cette vue — jamais toute la
        société, jamais le propriétaire qui vient de la modifier."""
        try:
            from datetime import timedelta

            from django.contrib.auth import get_user_model
            from django.utils import timezone

            from apps.notifications.types_evenements import EventType
            from apps.notifications.services import notify_many

            seuil = timezone.now() - timedelta(days=30)
            destinataire_ids = (
                EcranRecent.objects
                .filter(company=view.company, ecran=view.ecran,
                        consulte_le__gte=seuil)
                .exclude(owner_id=self.request.user.id)
                .values_list('owner_id', flat=True)
            )
            destinataires = list(
                get_user_model().objects.filter(pk__in=destinataire_ids))
            if not destinataires:
                return
            notify_many(
                destinataires, EventType.UXVIEWS_VUE_EQUIPE_MODIFIEE,
                title=f'La vue « {view.nom} » a changé',
                body=(
                    f"Les filtres/colonnes de la vue d'équipe « {view.nom} » "
                    f'(écran {view.ecran}) ont été modifiés par '
                    f'{self.request.user.get_full_name() or self.request.user.username}.'
                ),
                company=view.company,
            )
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.exception(
                'saved_view_shared: notification de modification échouée (%s)',
                view.pk)

    def perform_destroy(self, instance):
        # Garde-fou NTUX2 : une vue par défaut de rôle ne peut être supprimée
        # que par qui a le droit de la définir (jamais un simple propriétaire
        # accidentel — la vue peut appartenir à quelqu'un d'autre après un
        # transfert de portefeuille).
        if instance.est_defaut_role and not IsResponsableOrAdmin().has_permission(self.request, self):
            raise PermissionDenied(
                "Seul un Directeur/Admin peut supprimer une vue par défaut de rôle.",
            )
        if instance.owner_id != self.request.user.id and not instance.est_defaut_role:
            raise PermissionDenied("Vous ne pouvez supprimer que vos propres vues.")
        etait_equipe = instance.visibilite == SavedView.Visibilite.EQUIPE
        instance.delete()
        if etait_equipe:
            self._emettre_saved_view_shared(instance, 'suppression')

    def _emettre_saved_view_shared(self, instance, action):
        """NTUX32 — webhook sortant (voir
        ``apps/publicapi/uxviews_event_receivers.py``). Best-effort : un
        abonné qui casse ne doit jamais faire échouer la requête d'origine."""
        try:
            saved_view_shared.send(
                sender=SavedView, view=instance, company=self.request.user.company,
                user=self.request.user, action=action)
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.exception('saved_view_shared: envoi du signal échoué (%s)',
                             instance.pk)

    @extend_schema(
        request=inline_serializer('VueDefautRoleRequete', {
            'role': drf_serializers.IntegerField(required=False)}),
        responses=SavedViewSerializer)
    @action(detail=True, methods=['post'], url_path='definir-par-defaut-role')
    def definir_par_defaut_role(self, request, pk=None):
        """NTUX2 — Directeur/Admin uniquement. Définit CETTE vue comme vue par
        défaut du rôle (celui déjà porté par la vue, ou fourni dans le corps
        `{role: <id>}`). Un seul défaut actif par (company, ecran, role) : les
        autres vues du même rôle+écran perdent `est_defaut_role`."""
        instance = self.get_object()
        # Corps JSON `null`/liste = pas de corps objet : repli sur le rôle de la
        # vue (`request.data.get` levait AttributeError, 500).
        corps = request.data if isinstance(request.data, dict) else {}
        role_id = corps.get('role', instance.role_id)
        if not role_id:
            # ERR-ENF11-FUZZ-UXVIEWS : `role` est facultatif quand la vue en
            # porte déjà un — son absence ici est un refus d'ÉTAT (409).
            raise ConflitEtat('Un rôle est requis pour définir une vue par défaut.')
        # AANA17 — le rôle doit être de LA société de la vue : un rôle d'une
        # autre société reçoit la même réponse qu'un id absent.
        from apps.roles.models import Role
        try:
            role_existe = Role.objects.filter(
                pk=role_id, company=instance.company).exists()
        except (TypeError, ValueError):
            role_existe = False
        if not role_existe:
            raise ValidationError({'role': f'Rôle introuvable : « {role_id} ».'})
        # NTUX27 — une vue par défaut de rôle EST une vue partagée : si la
        # société a désactivé le partage d'équipe, on ne peut plus en poser.
        parametres = UxParametres.get_or_default(request.user.company)
        if not parametres.permettre_vues_partagees_equipe:
            raise ConflitEtat(
                "Le partage de vues à l'équipe est désactivé pour votre société.")
        # NTUX27 — restriction FINE optionnelle : quand la société a nommé des
        # rôles autorisés, le Directeur/Admin ne suffit plus, il faut porter
        # l'un de ces rôles. Liste VIDE = comportement historique inchangé.
        autorises = list(
            parametres.roles_autorises_definir_defaut.values_list('id', flat=True))
        if autorises and request.user.role_id not in autorises:
            raise PermissionDenied(
                "Votre rôle n'est pas autorisé à définir une vue par défaut.")
        SavedView.objects.filter(
            company=instance.company, ecran=instance.ecran, role_id=role_id,
            est_defaut_role=True,
        ).exclude(pk=instance.pk).update(est_defaut_role=False)
        instance.role_id = role_id
        instance.est_defaut_role = True
        instance.visibilite = SavedView.Visibilite.EQUIPE
        instance.save(update_fields=['role', 'est_defaut_role', 'visibilite', 'updated_at'])
        # NTUX38 — traçabilité audit d'une action UX sensible (modèle
        # `audit.AuditLog` existant, jamais un nouveau journal ; import
        # fonction-local, même patron que `authentication/views.py`).
        # Requête dédiée pour le nom du rôle : `instance.role` a été mis en
        # cache par `select_related('role')` du queryset AVANT la réaffectation
        # de `role_id` ci-dessus — le lire ici renverrait l'ANCIEN rôle.
        from apps.audit.models import AuditLog
        from apps.audit.recorder import record as audit_record
        from apps.roles.models import Role
        role_nom = Role.objects.filter(pk=role_id).values_list(
            'nom', flat=True).first() or role_id
        audit_record(
            AuditLog.Action.UPDATE, instance=instance, user=request.user,
            company=instance.company,
            detail=(
                f'Vue par défaut du rôle « {role_nom} » définie sur '
                f'« {instance.ecran} » : « {instance.nom} ».'))
        return Response(SavedViewSerializer(instance).data)

    # ENF11 — la réponse est un tableau NU (pas l'enveloppe count/results) :
    # sans `pagination_class=None`, le schéma annonçait PaginatedSavedViewList.
    @extend_schema(responses=SavedViewSerializer(many=True))
    @action(detail=False, methods=['get'], url_path='toutes-company',
            pagination_class=None)
    def toutes_company(self, request):
        """NTUX23 — Rapport « configuration des vues actives » : liste ADMIN
        de TOUTES les `SavedView` de la company (au-delà du filtre perso/
        équipe de `list()`/`get_queryset` ci-dessus), pour l'écran de
        gouvernance `/parametres/vues`. Directeur/Admin uniquement — sert de
        base à l'audit avant un contrôle qualité ou un onboarding commercial."""
        views = SavedView.objects.filter(
            company=request.user.company,
        ).select_related('owner', 'role').order_by('ecran', 'nom')
        return Response(SavedViewSerializer(views, many=True).data)

    @extend_schema(responses={
        (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY,
    })
    @action(detail=False, methods=['get'], url_path='export-xlsx')
    def export_xlsx(self, request):
        """NTUX23 — export .xlsx du même rapport de gouvernance (colonnes :
        écran, nom, propriétaire, visibilité, rôle par défaut, dernière
        modification) — moteur .xlsx PARTAGÉ `apps.records.xlsx` (foundation
        app, exempte de la frontière inter-apps), jamais le moteur
        `quote_engine` (rule #4, hors périmètre — les vues n'ont rien à voir
        avec les devis)."""
        from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE

        from apps.records.xlsx import build_xlsx_response

        def _cellule(texte):
            # ERR-ENF11-FUZZ-UXVIEWS : un caractère de contrôle saisi dans un
            # nom de vue faisait lever openpyxl (IllegalCharacterError, 500).
            return ILLEGAL_CHARACTERS_RE.sub('', texte or '')

        views = SavedView.objects.filter(
            company=request.user.company,
        ).select_related('owner', 'role').order_by('ecran', 'nom')
        headers = ['Écran', 'Nom', 'Propriétaire', 'Visibilité', 'Rôle par défaut', 'Dernière modification']
        rows = []
        for v in views:
            owner = v.owner
            owner_nom = ''
            if owner:
                full = f'{getattr(owner, "first_name", "")} {getattr(owner, "last_name", "")}'.strip()
                owner_nom = full or getattr(owner, 'username', '') or getattr(owner, 'email', '') or ''
            rows.append([
                _cellule(v.ecran),
                _cellule(v.nom),
                _cellule(owner_nom),
                v.get_visibilite_display(),
                _cellule(v.role.nom if v.est_defaut_role and v.role_id else ''),
                v.updated_at,
            ])
        return build_xlsx_response(
            'vues-sauvegardees.xlsx', headers, rows, sheet_title='Vues sauvegardées')

    @extend_schema(
        request={'multipart/form-data': inline_serializer('SavedViewImportRequete', {
            'fichier': drf_serializers.FileField()})},
        responses=_VIEWS_SAVED_VIEW_VIEW_SET_IMPORTER_REPONSE)
    @action(detail=False, methods=['post'], url_path='importer', parser_classes=[MultiPartParser])
    def importer(self, request):
        """NTUX34 — import CSV/XLSX de `SavedView` entre environnements (ex.
        staging → prod, ou d'une company sœur), depuis `/parametres/vues`
        (NTUX23). Colonnes attendues : `ecran`, `nom`, `configuration` (JSON
        sérialisé). Directeur/Admin uniquement.

        Validation STRICTE ligne par ligne (numérotée à partir de 1 = 1re
        ligne de données, après l'en-tête) : JSON invalide ou structure
        `configuration` invalide (cf. `_is_valid_configuration`) → ligne
        REJETÉE avec un message, les autres lignes valides sont importées
        quand même — jamais un import tout-ou-rien.

        Jamais d'écrasement silencieux : une vue existante du même
        (owner, écran, nom) est renommée `<nom> (import)` plutôt que
        remplacée. La vue importée devient TOUJOURS personnelle (owner =
        l'utilisateur qui importe, jamais une visibilité équipe automatique —
        le partage reste un acte explicite, cf. `definir_par_defaut_role`)."""
        fichier = request.FILES.get('fichier')
        if not fichier:
            raise ValidationError({'fichier': 'Un fichier CSV ou XLSX est requis.'})

        rows = _lignes_du_fichier_ou_400(fichier)

        created = []
        erreurs = []
        for i, row in enumerate(rows, start=1):
            ecran = str(row.get('ecran') or '').strip()
            nom = str(row.get('nom') or '').strip()
            config_raw = row.get('configuration')
            if not ecran or not nom:
                erreurs.append({'ligne': i, 'message': "colonnes 'ecran' et 'nom' requises."})
                continue
            try:
                configuration = json.loads(config_raw) if config_raw else {}
            except (TypeError, ValueError):
                erreurs.append({'ligne': i, 'message': 'JSON de configuration invalide.'})
                continue
            if not _is_valid_configuration(configuration):
                erreurs.append({
                    'ligne': i,
                    'message': "configuration invalide : 'colonnes_visibles' doit être une liste et "
                               "'filtres' doit être un groupe {op, conditions}.",
                })
                continue

            # CI #1003 (fuzz) — une valeur hors des colonnes (longueur, octet
            # NUL que PostgreSQL refuse jusque dans un filtre) était un 500 :
            # la ligne est rejetée et nommée AVANT toute requête.
            max_ecran = SavedView._meta.get_field('ecran').max_length
            max_nom = SavedView._meta.get_field('nom').max_length
            message_bornes = {
                'ligne': i,
                'message': f"'ecran' ({max_ecran} signes) ou 'nom' ({max_nom} signes) "
                           'trop long, ou caractère nul dans la ligne.',
            }
            if (_texte_hors_bornes(ecran, max_ecran) or _texte_hors_bornes(nom, max_nom)
                    or _porte_un_nul(configuration)):
                erreurs.append(message_bornes)
                continue

            final_nom = nom
            if SavedView.objects.filter(
                company=request.user.company, owner=request.user, ecran=ecran, nom=nom,
            ).exists():
                final_nom = f'{nom} (import)'
            if len(final_nom) > max_nom:
                # Le suffixe « (import) » ferait déborder la colonne.
                erreurs.append(message_bornes)
                continue

            view = SavedView.objects.create(
                company=request.user.company, owner=request.user,
                ecran=ecran, nom=final_nom, configuration=configuration,
                visibilite=SavedView.Visibilite.PERSONNELLE,
            )
            created.append(SavedViewSerializer(view).data)

        return Response({'created': created, 'erreurs': erreurs})


_VIEWS_FAVORI_UTILISATEUR_VIEW_SET_IMPORTER_REPONSE = inline_serializer(
    'ViewsFavoriUtilisateurViewSetImporterReponse',
    {
        'importes': drf_serializers.JSONField(allow_null=True),
        'non_resolues': drf_serializers.JSONField(allow_null=True),
    },
)


class FavoriUtilisateurViewSet(CompanyScopedModelViewSet):
    """NTUX12 — CRUD des favoris épinglés + réordonnancement.

    STRICTEMENT PERSONNEL : `get_queryset` restreint à `owner=request.user`
    PAR-DESSUS le scoping société de `TenantMixin`. Un favori d'un collègue est
    donc invisible (404 en détail), même pour un Directeur — c'est une
    préférence d'affichage, pas une donnée de gouvernance.
    """

    queryset = FavoriUtilisateur.objects.select_related('content_type').all()
    serializer_class = FavoriUtilisateurSerializer
    parser_classes = [JSONParser]

    def get_permissions(self):
        # Une garde déclarée par l'@action PRIME (sinon le `permission_classes=`
        # du décorateur serait silencieusement jeté — cf. core.permissions).
        declared = declared_action_permissions(self)
        if declared is not None:
            return declared
        return [IsAnyRole()]

    def get_queryset(self):
        return super().get_queryset().filter(owner=self.request.user)

    def perform_create(self, serializer):
        # `company` ET `owner` posés côté serveur — jamais lus du corps. Un
        # favori sans `ordre` explicite s'ajoute EN FIN de liste (le
        # glisser-déposer de NTUX21 le remontera ensuite).
        self._verifier_limite_favoris(serializer)
        extra = {'company': self.request.user.company, 'owner': self.request.user}
        if serializer.validated_data.get('ordre') is None:
            extra['ordre'] = self._prochain_ordre()
        serializer.save(**extra)

    def _verifier_limite_favoris(self, serializer):
        """NTUX28 — refuse l'épinglage au-delà de `max_favoris_par_utilisateur`
        (réglage société, NTUX27). Épingler deux fois la MÊME cible est un
        no-op géré par `FavoriUtilisateurSerializer.create` : on ne bloque donc
        jamais ce cas, seule une VRAIE nouvelle cible compte contre la limite."""
        content_type = getattr(serializer, '_content_type', None)
        object_id = serializer.validated_data.get('object_id')
        if content_type is not None and object_id is not None:
            deja_epingle = self.get_queryset().filter(
                content_type=content_type, object_id=object_id).exists()
            if deja_epingle:
                return
        parametres = UxParametres.get_or_default(self.request.user.company)
        limite = parametres.max_favoris_par_utilisateur
        actuel = self.get_queryset().count()
        if actuel >= limite:
            # Même règle que les vues : la limite est un état (409).
            raise ConflitEtat(
                f'Limite de {limite} favoris atteinte. '
                'Supprimez-en un avant d\'en épingler un nouveau.')

    def perform_update(self, serializer):
        serializer.save(company=self.request.user.company, owner=self.request.user)

    def _prochain_ordre(self):
        dernier = (FavoriUtilisateur.objects
                   .filter(company=self.request.user.company, owner=self.request.user)
                   .order_by('-ordre').values_list('ordre', flat=True).first())
        # Colonne entière : un favori déjà posé en dernière position ne déborde pas.
        return 0 if dernier is None else min(dernier + 1, 2147483647)

    @extend_schema(
        request=inline_serializer('FavoriReordonnerRequete', {
            'ordre': drf_serializers.IntegerField(min_value=0)}),
        responses=FavoriUtilisateurSerializer(many=True))
    # ERR-ENF11-FUZZ-UXVIEWS — la réponse est un tableau NU : sans
    # `pagination_class=None` le schéma annonçait PaginatedFavoriUtilisateurList.
    @action(detail=True, methods=['post'], url_path='reordonner',
            permission_classes=[IsAnyRole], pagination_class=None)
    def reordonner(self, request, pk=None):
        """NTUX21 — déplace CE favori à la position `ordre` (0 = en tête) et
        renumérote la liste de l'utilisateur de façon contiguë.

        Renvoie la liste complète déjà ordonnée : l'écran n'a pas à recharger."""
        favori = self.get_object()
        try:
            cible = int(request.data.get('ordre'))
        except (TypeError, ValueError):
            raise ValidationError({'ordre': 'Un entier est requis.'})
        if cible < 0:
            raise ValidationError({'ordre': 'La position ne peut pas être négative.'})

        autres = list(self.get_queryset().exclude(pk=favori.pk))
        cible = min(cible, len(autres))
        autres.insert(cible, favori)
        for position, element in enumerate(autres):
            if element.ordre != position:
                element.ordre = position
                element.save(update_fields=['ordre', 'updated_at'])
        return Response(
            FavoriUtilisateurSerializer(self.get_queryset(), many=True).data)

    @extend_schema(responses={(200, 'text/csv'): OpenApiTypes.STR})
    @action(detail=False, methods=['get'], url_path='export-csv')
    def export_csv(self, request):
        """NTUX35 — export CSV de MES favoris (jamais ceux d'un collègue, cf.
        `get_queryset` ci-dessus) — pour transférer manuellement les favoris
        d'un utilisateur qui change de compte (démission, reprise de
        portefeuille). Colonnes : `type`, `champ_identifiant`, `identifiant`,
        `libelle` — JAMAIS l'`object_id` brut, qui diffère d'un environnement
        à l'autre (cf. `importer` ci-dessous, qui résout par ces colonnes)."""
        import csv

        from django.http import HttpResponse

        favoris = self.get_queryset().select_related('content_type').order_by('ordre')
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="favoris.csv"'
        writer = csv.writer(response)
        writer.writerow(['type', 'champ_identifiant', 'identifiant', 'libelle'])
        for favori in favoris:
            # AANA15 — jamais le libellé/identifiant d'une cible d'une autre
            # société (ligne héritée d'avant la garde).
            cible = cible_du_favori(favori)
            champ, valeur = _identifiant_metier(cible)
            writer.writerow([
                favori.cle_modele, champ or '', valeur or '',
                str(cible) if cible is not None else '',
            ])
        return response

    @extend_schema(
        request={'multipart/form-data': inline_serializer('FavoriImportRequete', {
            'fichier': drf_serializers.FileField()})},
        responses=_VIEWS_FAVORI_UTILISATEUR_VIEW_SET_IMPORTER_REPONSE)
    @action(detail=False, methods=['post'], url_path='importer', parser_classes=[MultiPartParser])
    def importer(self, request):
        """NTUX35 — import CSV/XLSX des favoris d'un utilisateur qui change de
        compte (démission/reprise de portefeuille) — un acte manuel explicite,
        jamais un transfert automatique. Résout chaque ligne par son
        IDENTIFIANT MÉTIER (`champ_identifiant` + `identifiant`, ex. la
        référence d'un devis), jamais par `object_id` brut (qui diffère d'un
        environnement à l'autre — c'est tout le problème que ce format
        résout). Une ligne dont le champ/la valeur ne résout à AUCUN
        enregistrement de LA SOCIÉTÉ de l'appelant est ignorée SILENCIEUSEMENT
        (jamais une erreur bloquante) ; leur nombre est rapporté. Épingler une
        cible déjà favorite est un no-op (même dédoublonnage que la création
        directe, cf. `perform_create`/`get_or_create` ci-dessous)."""
        from django.contrib.contenttypes.models import ContentType

        fichier = request.FILES.get('fichier')
        if not fichier:
            raise ValidationError({'fichier': 'Un fichier CSV ou XLSX est requis.'})

        rows = _lignes_du_fichier_ou_400(fichier)

        importes = 0
        non_resolues = 0
        for row in rows:
            type_cible = str(row.get('type') or '').strip()
            champ = str(row.get('champ_identifiant') or '').strip()
            valeur = str(row.get('identifiant') or '').strip()
            content_type = None
            # AANA15 — même liste blanche que la création directe.
            if type_cible.lower() in TYPES_FAVORISABLES:
                app_label, _, modele_nom = type_cible.partition('.')
                content_type = ContentType.objects.filter(
                    app_label=app_label, model=modele_nom).first()
            modele = content_type.model_class() if content_type else None
            cible = None
            # AANA16 — `champ_identifiant` limité aux identifiants métier
            # connus : jamais une clé ORM libre (`prix_achat__gte` servait
            # d'oracle par dichotomie sur le prix d'achat).
            if champ not in _CHAMPS_IDENTIFIANT_CANDIDATS:
                champ = ''
            if modele is not None and champ and valeur:
                manager = getattr(modele, 'all_objects', modele._default_manager)
                try:
                    cible = manager.filter(
                        company=request.user.company, **{champ: valeur}).first()
                except Exception:  # noqa: BLE001 — champ inconnu sur ce modèle (D-ENF22-BLE001)
                    logger.warning(
                        "views.FavoriUtilisateurViewSet.importer : erreur ignorée (mode dégradé)",
                        exc_info=True)
                    cible = None
            if cible is None:
                non_resolues += 1
                continue
            FavoriUtilisateur.objects.get_or_create(
                company=request.user.company, owner=request.user,
                content_type=content_type, object_id=cible.pk,
                defaults={'ordre': self._prochain_ordre()},
            )
            importes += 1

        return Response({'importes': importes, 'non_resolues': non_resolues})


class UxParametresView(generics.RetrieveUpdateAPIView):
    """NTUX27 — réglages UX de la société (écran `/parametres/ux`).

    SINGLETON par société : il n'y a rien à lister ni à créer, la ressource est
    résolue depuis `request.user.company` (jamais depuis une URL ni un corps —
    aucune fuite inter-société possible) et créée au défaut à la première
    lecture. D'où une vue de DÉTAIL sans identifiant plutôt qu'un ModelViewSet.

    LECTURE ouverte à tout collaborateur interne : `duree_hover_peek_ms` et
    `duree_undo_toast_s` pilotent l'UI de CHAQUE utilisateur, ils doivent donc
    être lisibles par tous. ÉCRITURE réservée Directeur/Admin : réglage de toute
    la société, donc `parametres_modifier` (D-ADRG-5), en plus du palier.
    """

    serializer_class = UxParametresSerializer
    parser_classes = [JSONParser]
    # Pas de PUT : un réglage se modifie champ par champ (PATCH), jamais par
    # remplacement complet (qui réinitialiserait silencieusement les autres).
    http_method_names = ['get', 'patch', 'head', 'options']

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [IsAnyRole()]
        return [IsAdminOrResponsableTier(), HasPermissionOrLegacy('parametres_modifier')()]

    def get_serializer_context(self):
        context = super().get_serializer_context()
        # Sert au garde « pas de rôle d'une autre société » du serializer.
        context['company'] = self.request.user.company
        return context

    def get_object(self):
        return UxParametres.get_or_default(self.request.user.company)

    def perform_update(self, serializer):
        # La société est TOUJOURS celle de l'appelant — jamais lue du corps.
        serializer.save(company=self.request.user.company)
