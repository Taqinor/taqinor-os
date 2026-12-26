"""Vues FG324 — sessions de comptage tournant (cycle count ABC).

``SessionComptageViewSet`` : CRUD des sessions ; référence anti-collision posée
serveur ; action ``ajouter-ligne`` qui ajoute un SKU avec sa quantité théorique
SNAPSHOTÉE serveur (lue via ``stock.selectors`` — jamais d'import du modèle
stock) ; cycle ``demarrer`` / ``terminer``. ``ComptageLigneViewSet`` : saisie de
la quantité comptée (cochage `compte`) — le théorique est re-snapshoté à la
saisie (ERR-ASTK39, « stock à la saisie »). Lecture tout rôle, écriture
responsable/admin. Multi-tenant via ``TenantMixin``.
"""
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from authentication.permissions import IsAdminRole, LectureDuModule, IsResponsableOrAdmin
from core.viewsets import CompanyScopedModelViewSet

from apps.ventes.utils.references import create_with_reference

from ..models import SessionComptage, ComptageLigne
from ..serializers import (
    SessionComptageSerializer, ComptageLigneSerializer,
)
from . import _openapi as oa

READ_ACTIONS = ['list', 'retrieve']


@oa.listing(p0=oa.qs('classe_abc'), p1=oa.qs('statut'), p2=oa.qi('emplacement'))
class SessionComptageViewSet(oa.CorpsObjetMixin, oa.JsonOnlyMixin, CompanyScopedModelViewSet):
    """FG324 — sessions de comptage tournant. Lecture tout rôle, écriture
    responsable/admin. Filtrable par `statut`, `classe_abc`, `emplacement`."""
    queryset = SessionComptage.objects.select_related(
        'emplacement', 'created_by').prefetch_related('lignes__produit').all()
    serializer_class = SessionComptageSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        if self.action == 'terminer':  # ADRG43 (D-ADRG-11) — poste des ajustements de stock : admin, comme le stock
            return [IsAdminRole()]
        return [IsResponsableOrAdmin()]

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

        def _save(reference):
            return serializer.save(
                company=company, created_by=self.request.user,
                reference=reference)

        create_with_reference(SessionComptage, 'CYC', company, _save)

    def perform_update(self, serializer):
        self._check_tenant(serializer)
        serializer.save(company=self.request.user.company)

    @oa.extend_schema(
        request=oa.body('AjouterLigneComptageRequete', produit=oa.i(True)),
        responses={201: ComptageLigneSerializer},
    )
    @action(detail=True, methods=['post'], url_path='ajouter-ligne')
    def ajouter_ligne(self, request, pk=None):
        """FG324 — ajoute un SKU à compter ; la quantité théorique est
        snapshotée serveur (lecture via stock.selectors). Body : `produit`."""
        session = self.get_object()
        company = request.user.company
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
        ligne = ComptageLigne.objects.create(
            session=session, produit=produit,
            designation=getattr(produit, 'nom', None),
            quantite_theorique=getattr(produit, 'quantite_stock', 0) or 0)
        return Response(
            ComptageLigneSerializer(ligne).data,
            status=status.HTTP_201_CREATED)

    @oa.extend_schema(request=None)
    @action(detail=True, methods=['post'])
    def demarrer(self, request, pk=None):
        """FG324 — passe la session en cours."""
        session = self.get_object()
        if session.statut != SessionComptage.Statut.PLANIFIE:  # AAPV50
            return Response(
                {'detail': 'Seule une session planifiée peut démarrer.'},
                status=status.HTTP_409_CONFLICT)
        session.statut = SessionComptage.Statut.EN_COURS
        session.save(update_fields=['statut', 'date_modification'])
        return Response(self.get_serializer(session).data)

    @oa.extend_schema(request=None)
    @action(detail=True, methods=['post'])
    def terminer(self, request, pk=None):
        """FG324/YSTCK1 — clôture la session (→ terminé) ET poste l'écart
        constaté en `MouvementStock` AJUSTEMENT (couche de CONSTAT → le
        stock canonique s'aligne enfin sur le compté). IDEMPOTENTE : une
        session déjà TERMINE ne re-poste jamais.

        AUD320 — L'IDEMPOTENCE NE TENAIT QUE POUR DES APPELS SÉQUENTIELS. La
        lecture de `statut` se faisait par un `get_object()` simple, SANS
        `select_for_update()` et sans `transaction.atomic()` englobant
        lecture + écriture + appel à `appliquer_ecarts_comptage` ; ce dernier
        verrouille chaque `Produit` mais jamais la SESSION, et ne revérifie
        pas son état sous verrou. Deux POST concurrents (double-clic, retry
        réseau, deux onglets) lisaient donc tous deux `statut=EN_COURS` avant
        que l'un ou l'autre committe : les deux passaient la garde et
        postaient DEUX `MouvementStock` AJUSTEMENT pour le même écart.

        Le verrou est pris sur la SESSION elle-même, et le statut relu SOUS
        ce verrou : le second appel voit TERMINE et ne poste rien."""
        from django.db import transaction
        session = self.get_object()
        with transaction.atomic():
            verrouillee = (SessionComptage.objects
                           .select_for_update()
                           .get(pk=session.pk))
            deja_terminee = (
                verrouillee.statut == SessionComptage.Statut.TERMINE)
            verrouillee.statut = SessionComptage.Statut.TERMINE
            verrouillee.save(
                update_fields=['statut', 'date_modification'])
            if not deja_terminee:
                from apps.stock.services import appliquer_ecarts_comptage
                appliquer_ecarts_comptage(
                    company=request.user.company,
                    lignes=list(verrouillee.lignes.all()),
                    user=request.user, reference=verrouillee.reference,
                    emplacement=verrouillee.emplacement)
        session.refresh_from_db()
        return Response(self.get_serializer(session).data)


@oa.listing(p0=oa.qi('session'))
class ComptageLigneViewSet(oa.JsonOnlyMixin, viewsets.ModelViewSet):
    """FG324 — lignes de comptage. Pas de `company` propre : scope via la
    session parente. Filtrable par `session`. Lecture tout rôle, écriture
    responsable/admin (saisie de `quantite_comptee` / `compte`)."""
    queryset = ComptageLigne.objects.select_related('session', 'produit').all()
    serializer_class = ComptageLigneSerializer
    # ENF2 — lignes GÉNÉRÉES serveur (action `generer-lignes` de la session),
    # `session` en lecture seule : un POST ne pouvait QUE violer le NOT NULL
    # du parent (500 au fuzz du 07/10). Pas de création directe : 405.
    http_method_names = ['get', 'put', 'patch', 'delete', 'head', 'options']

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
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

    def _theorique_a_la_saisie(self, serializer):
        """ERR-ASTK39 — règle D-ASTK « stock à la saisie » : quand la quantité
        comptée est saisie, le théorique est RE-SNAPSHOTÉ serveur au stock
        live du produit (``stock.services.theorique_a_la_saisie``, même règle
        que la session d'inventaire). Sinon un mouvement survenu entre
        ``ajouter-ligne`` et la saisie (ex. sortie de 20) était compté une
        seconde fois dans l'écart posté par ``terminer`` (stock faux).
        Renvoie les kwargs à passer à ``save()`` ({} si pas de saisie)."""
        data = serializer.validated_data
        if data.get('quantite_comptee') is None:
            return {}
        instance = getattr(serializer, 'instance', None)
        produit = data.get('produit') or getattr(instance, 'produit', None)
        session = data.get('session') or getattr(instance, 'session', None)
        if produit is None or session is None:
            return {}
        from apps.stock.services import theorique_a_la_saisie
        return {'quantite_theorique': theorique_a_la_saisie(
            session.company, getattr(produit, 'pk', produit),
            emplacement_id=session.emplacement_id)}

    def perform_create(self, serializer):
        self._check_parent(serializer)
        serializer.save(**self._theorique_a_la_saisie(serializer))

    def perform_update(self, serializer):
        self._check_parent(serializer)
        serializer.save(**self._theorique_a_la_saisie(serializer))
