"""Vues FG324 — sessions de comptage tournant (cycle count ABC).

``SessionComptageViewSet`` : CRUD des sessions ; référence anti-collision posée
serveur ; action ``ajouter-ligne`` qui ajoute un SKU avec sa quantité théorique
SNAPSHOTÉE serveur (lue via ``stock.selectors`` — jamais d'import du modèle
stock) ; cycle ``demarrer`` / ``appliquer`` / ``terminer``. ``ComptageLigneViewSet`` :
saisie de la quantité comptée (``services_comptage``) — le théorique est celui
du lieu de la feuille, re-snapshoté à la saisie (ERR-ASTK39, « stock à la
saisie »). Lecture tout rôle. Ouvrir et compter : le magasin partout, le
technicien dans sa camionnette. Corriger le stock (``appliquer``, et ``terminer``
qui applique ce qui reste) : administrateur. Multi-tenant via ``TenantMixin``.
"""
from django.db import transaction
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from apps.stock.chantiers_tus import ChantiersDesAutresTus
from authentication.permissions import IsAdminRole, LectureDuModule, IsResponsableOrAdmin
from core.conflit_etat import ConflitEtat
from core.idempotency import IdempotentCreateMixin
from core.viewsets import CompanyScopedModelViewSet

from apps.ventes.utils.references import create_with_reference

from ..models import SessionComptage, ComptageLigne
from .. import services_comptage as comptage
from ..serializers_comptage import (
    SessionComptageSerializer, ComptageLigneSerializer,
)
from . import _openapi as oa

READ_ACTIONS = ['list', 'retrieve']


class PeutCompter(BasePermission):
    """Ouvrir une feuille et y saisir ; le LIEU est vérifié ensuite par
    ``services_comptage.exiger_sa_camionnette`` (même règle)."""

    def has_permission(self, request, view):
        return comptage.peut_saisir_un_comptage(request.user)


@oa.listing(p0=oa.qs('classe_abc'), p1=oa.qs('statut'), p2=oa.qi('emplacement'))
class SessionComptageViewSet(ChantiersDesAutresTus, IdempotentCreateMixin, oa.CorpsObjetMixin, oa.JsonOnlyMixin,
                             CompanyScopedModelViewSet):
    """FG324 — sessions de comptage tournant. Lecture tout rôle, ouverture
    et saisie ``PeutCompter``. Filtrable par `statut`, `classe_abc`, `emplacement`."""
    queryset = SessionComptage.objects.select_related(
        'emplacement', 'created_by').prefetch_related(
        'lignes__produit', 'lignes__compte_par').all()
    serializer_class = SessionComptageSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        if self.action in ('appliquer', 'terminer'):
            # ADRG43 (D-ADRG-11) — poste des ajustements de stock : admin seul.
            return [IsAdminRole()]
        if self.action in ('create', 'ajouter_ligne', 'demarrer'):
            return [PeutCompter()]
        return [IsResponsableOrAdmin()]

    def _rejouable(self, request, geste):
        """Geste d'une feuille rejouable sous ``Idempotency-Key`` : la clé est
        propre à l'action ET à la feuille ; un refus n'est pas mémorisé."""
        session = self.get_object()
        return self._avec_idempotence(
            request, lambda: geste(request, session),
            suffixe=f'{self.action}.{session.pk}')

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        statut = params.get('statut')
        if statut:
            qs = qs.filter(statut=statut)
        classe = params.get('classe_abc')
        if classe:
            qs = qs.filter(classe_abc=classe)
        emplacement = params.get('emplacement')
        if emplacement:
            qs = qs.filter(emplacement_id=emplacement)
        return qs

    def _check_tenant(self, serializer):
        company = self.request.user.company
        cid = getattr(company, 'id', None)
        emplacement = serializer.validated_data.get('emplacement')
        if emplacement is not None and getattr(
                emplacement, 'company_id', None) != cid:
            raise ValidationError(
                {'emplacement': 'Emplacement inconnu pour cette société.'})

    def perform_create(self, serializer):
        company = self.request.user.company
        self._check_tenant(serializer)
        ouvrir, allee = self._retirer_ouverture(serializer)
        emplacement = serializer.validated_data.get('emplacement')
        if ouvrir and emplacement is None:
            raise ValidationError({'emplacement': 'Choisissez le lieu à compter.'})
        comptage.exiger_sa_camionnette(self.request.user, getattr(emplacement, 'pk', None))

        if ouvrir:
            session = comptage.ouvrir_feuille(
                company, self.request.user, serializer.validated_data, allee)
            serializer.instance = self.queryset.get(pk=session.pk)
            return

        def _save(reference):
            return serializer.save(
                company=company, created_by=self.request.user,
                reference=reference)

        create_with_reference(SessionComptage, 'CYC', company, _save)

    @staticmethod
    def _retirer_ouverture(serializer):
        """Retire les deux consignes d'ouverture, qui ne sont pas des champs."""
        donnees = serializer.validated_data
        return (donnees.pop('avec_les_articles', False),
                (donnees.pop('allee', '') or '').strip())

    def perform_update(self, serializer):
        self._check_tenant(serializer)
        self._retirer_ouverture(serializer)
        session, user = serializer.instance, self.request.user
        comptage.exiger_sa_camionnette(user, session.emplacement_id)
        lieu = serializer.validated_data.get('emplacement', session.emplacement)
        if lieu != session.emplacement:
            comptage.exiger_sa_camionnette(user, getattr(lieu, 'pk', None))
            comptage.exiger_feuille_ouverte(session)
            if session.lignes.filter(quantite_comptee__isnull=False).exists():
                raise ConflitEtat('Des articles sont déjà comptés : le lieu ne change plus.')
        serializer.save(company=user.company)

    def perform_destroy(self, instance):
        comptage.exiger_sa_camionnette(self.request.user, instance.emplacement_id)
        instance.delete()

    @oa.extend_schema(
        request=oa.body('AjouterLigneComptageRequete', produit=oa.i(True)),
        responses={201: ComptageLigneSerializer},
    )
    @action(detail=True, methods=['post'], url_path='ajouter-ligne')
    def ajouter_ligne(self, request, pk=None):
        """FG324 — ajoute un SKU à compter ; la quantité théorique est
        snapshotée serveur (lecture via stock.selectors). Body : `produit`."""
        return self._rejouable(request, self._ajouter_ligne)

    def _ajouter_ligne(self, request, session):
        company = request.user.company
        comptage.exiger_sa_camionnette(request.user, session.emplacement_id)
        comptage.exiger_feuille_ouverte(session)
        produit_id = request.data.get('produit')
        if not produit_id:
            return Response(
                {'produit': 'Paramètre `produit` requis.'},
                status=status.HTTP_400_BAD_REQUEST)
        from apps.stock import selectors as stock_selectors
        try:
            produit = stock_selectors.get_produit_scoped(company, produit_id)
        except (ValueError, TypeError):
            produit = None
        if produit is None:
            return Response(
                {'produit': 'Produit inconnu pour cette société.'},
                status=status.HTTP_400_BAD_REQUEST)
        from apps.stock.services import theorique_a_la_saisie
        ligne = ComptageLigne.objects.create(
            session=session, produit=produit,
            designation=getattr(produit, 'nom', None),
            quantite_theorique=theorique_a_la_saisie(
                company, produit.pk, emplacement_id=session.emplacement_id))
        return Response(
            ComptageLigneSerializer(ligne).data,
            status=status.HTTP_201_CREATED)

    @oa.extend_schema(request=None)
    @action(detail=True, methods=['post'])
    def demarrer(self, request, pk=None):
        """FG324 — passe la session en cours."""
        return self._rejouable(request, self._demarrer)

    def _demarrer(self, request, session):
        comptage.exiger_sa_camionnette(request.user, session.emplacement_id)
        with transaction.atomic():
            # La feuille relue sous verrou : deux démarrages ne passent pas.
            verrou = SessionComptage.objects.select_for_update().get(pk=session.pk)
            if verrou.statut != SessionComptage.Statut.PLANIFIE:  # AAPV50
                return Response(
                    {'detail': 'Seule une session planifiée peut démarrer.'},
                    status=status.HTTP_409_CONFLICT)
            verrou.statut = SessionComptage.Statut.EN_COURS
            verrou.save(update_fields=['statut', 'date_modification'])
        session.statut = verrou.statut
        session.date_modification = verrou.date_modification
        return Response(self.get_serializer(session).data)

    @oa.extend_schema(
        request=oa.body('AppliquerComptageRequete', lignes=oa.ids(True)),
        responses={200: SessionComptageSerializer},
    )
    @action(detail=True, methods=['post'])
    def appliquer(self, request, pk=None):
        """ASTK281 — corrige les écarts des lignes choisies, sans fermer."""
        return self._rejouable(request, self._appliquer)

    def _appliquer(self, request, session):
        comptage.appliquer_lignes(session, oa.ids_entiers(request.data.get('lignes'), 'lignes'),
                                  request.user)
        return Response(self.get_serializer(self.get_object()).data)

    @oa.extend_schema(request=None)
    @action(detail=True, methods=['post'])
    def terminer(self, request, pk=None):
        """FG324/YSTCK1 — clôture la feuille et corrige les écarts pas encore
        appliqués (``services_comptage.terminer`` : verrou et idempotence)."""
        return self._rejouable(request, self._terminer)

    def _terminer(self, request, session):
        comptage.terminer(session, request.user)
        return Response(self.get_serializer(self.get_object()).data)


@oa.listing(p0=oa.qi('session'))
class ComptageLigneViewSet(IdempotentCreateMixin, oa.JsonOnlyMixin, viewsets.ModelViewSet):
    """FG324 — lignes de comptage. Pas de `company` propre : scope via la
    session parente. Filtrable par `session`. Lecture tout rôle, saisie de
    `quantite_comptee` / `compte` : ``PeutCompter``."""
    queryset = ComptageLigne.objects.select_related(
        'session__emplacement', 'produit', 'compte_par').all()
    serializer_class = ComptageLigneSerializer
    # ENF2 — lignes GÉNÉRÉES serveur (action `generer-lignes` de la session),
    # `session` en lecture seule : un POST ne pouvait QUE violer le NOT NULL
    # du parent (500 au fuzz du 07/10). Pas de création directe : 405.
    http_method_names = ['get', 'put', 'patch', 'delete', 'head', 'options']

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        if self.action in ('update', 'partial_update'):
            return [PeutCompter()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.company_id:
            qs = qs.filter(session__company=user.company)
        elif not user.is_superuser:
            qs = qs.none()
        session = self.request.query_params.get('session')
        if session:
            qs = qs.filter(session_id=session)
        return qs

    def _check_parent(self, serializer):
        company = self.request.user.company
        cid = getattr(company, 'id', None)
        session = serializer.validated_data.get('session')
        if session is not None and getattr(
                session, 'company_id', None) != cid:
            raise ValidationError(
                {'session': 'Session inconnue pour cette société.'})

    def update(self, request, *args, **kwargs):
        """La saisie rejouée (même clé, même corps) rend la même réponse sans
        relire le stock une seconde fois ; la clé est propre à la ligne."""
        ligne = self.get_object()
        return self._avec_idempotence(
            request, lambda: super(ComptageLigneViewSet, self).update(
                request, *args, **kwargs),
            suffixe=f'{request.method.lower()}.{ligne.pk}')

    def perform_update(self, serializer):
        self._check_parent(serializer)
        comptage.exiger_sa_camionnette(
            self.request.user, serializer.instance.session.emplacement_id)
        comptage.enregistrer_saisie(serializer, self.request.user)

    def perform_destroy(self, instance):
        comptage.exiger_sa_camionnette(self.request.user, instance.session.emplacement_id)
        with transaction.atomic():
            comptage.verrouiller_ligne(instance).delete()
