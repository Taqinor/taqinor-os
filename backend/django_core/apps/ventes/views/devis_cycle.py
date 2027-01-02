"""SPL136 — le cycle de vie du devis (variantes, révision, acceptation,
refus, lots, dérive lead, modèle, notes), déplacement pur depuis
``views/devis.py`` : corps octet-identiques, routes inchangées.

``variante_config`` RESTE dans ``DevisViewSet`` : seule action sans
``permission_classes=`` en ligne, elle est gardée par le ``get_permissions``
du viewset (``core/action_permission_scan``). Les imports function-locaux
des corps restent dans les corps (les ``mock.patch`` ``apps.ventes.services.*``
n'interceptent qu'ainsi).
"""
import functools
from ..openapi_params import qint
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from . import openapi_docs as D
from core.champs_stricts import ChaineStricte, EntierStrict
from core.conflit_etat import ConflitEtat
from ..utils.corps import valider_corps, valider_corps_schema
from rest_framework import status
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from ..models import Devis
from ..serializers import (
    DevisSerializer, DevisActivitySerializer, DevisPresetSerializer,
)
from authentication.permissions import (
    IsResponsableOrAdmin,
    IsAdminRole,
    IsAdminOrResponsableTier,
    HasPermissionOrLegacy,
)
from apps.facturation.views.facture_gardes import PeutEncaisser
from ..gardes_lecture import LectureVentes
from .devis_gardes import _refus_modifiabilite, _reponse_non_modifiable


def _rejouable(suffixe):
    """ACNC13 — ``IdempotentCreateMixin._avec_idempotence`` (LA primitive)
    autour d'une action de création ; clé = champ ``idempotency_key`` du corps
    (l'en-tête ``Idempotency-Key`` reste lu). Sans clé : appel inchangé."""
    def decorer(vue):
        @functools.wraps(vue)
        def enveloppe(self, request, *args, **kwargs):
            brute = request.data.get('idempotency_key') if hasattr(request.data, 'get') else None
            return self._avec_idempotence(
                request, lambda: vue(self, request, *args, **kwargs), suffixe=suffixe,
                cle=str(brute).strip()[:255] if brute else None)
        return enveloppe
    return decorer


class _LotCreationSerializer(serializers.Serializer):
    """QJR648 — le corps de ``POST /devis/<id>/lots/`` : ``nom_lot`` requis,
    ``adresse_site`` facultative, ``ordre`` entier ≥ 0 facultatif, ``lignes``
    liste d'entiers facultative. Une entrée invalide répond 400, jamais 500.

    api-fuzz — LA MÊME forme est publiée (``openapi_docs.LotCreationRequest``,
    mêmes types stricts et mêmes bornes) : texte = chaîne (nom non blanc,
    150 / 255 signes), ``ordre`` et identifiants de ligne = entiers JSON dans
    la plage d'un entier 32 bits (``ordre: 2291855056940682054`` débordait la
    colonne → 500)."""

    nom_lot = ChaineStricte(
        max_length=150, error_messages={
            'max_length': 'Nom de lot trop long (150 max).'})
    adresse_site = ChaineStricte(
        max_length=255, required=False, allow_blank=True, allow_null=True)
    ordre = EntierStrict(
        min_value=0, max_value=D.ENTIER_32_MAX, required=False,
        allow_null=True,
        error_messages={'invalid': 'Ordre : entier positif attendu.',
                        'min_value': 'Ordre : entier positif attendu.',
                        'max_value': 'Ordre : entier positif attendu.'})
    lignes = serializers.ListField(
        child=EntierStrict(
            min_value=1, max_value=D.ENTIER_32_MAX,
            error_messages={'invalid': 'Lignes : identifiants entiers '
                                       'attendus.'}),
        required=False, allow_null=True)

    def validate_nom_lot(self, valeur):
        nom = (valeur or '').strip()
        if not nom:
            raise serializers.ValidationError('Nom de lot requis.')
        return nom

    def validate(self, attrs):
        if not (attrs.get('nom_lot') or '').strip():
            raise serializers.ValidationError(
                {'nom_lot': 'Nom de lot requis.'})
        return attrs


#: VNT60 — palier des gestes d'argent de la vente (arbitrage 5 du Groupe
#: VNT) : un Commercial porte ``ventes_valider`` et passerait
#: ``IsResponsableOrAdmin`` seul ; le palier ``IsAdminOrResponsableTier``
#: l'écarte (comme ``peut_gerer_la_vente``).
PALIER_VENTE = [IsAdminOrResponsableTier, IsResponsableOrAdmin]

#: VNT60 — formes OpenAPI du contrat ``devis_prix_negocie.json``.
_PRIX_NEGOCIE_REPONSE = inline_serializer('DevisPrixNegocieReponse', {
    'devis_v2': serializers.DictField(),
    'remise_pct': serializers.CharField(),
    'total_ttc': serializers.CharField(),
    'factures_annulees': serializers.ListField(
        child=serializers.DictField()),
    'factures_reprises': serializers.ListField(
        child=serializers.DictField()),
    'ecart_ttc': serializers.CharField(),
    'regularisation': serializers.DictField(),
    'reste_a_facturer': serializers.CharField(),
})
#: Lot 90 — ce qu'une révision a changé, servi sous ``revision`` avec le devis créé.
_REVISION_BILAN = inline_serializer('DevisRevisionBilan', {
    'lignes_changees': inline_serializer('DevisRevisionLigneChangee', {
        'designation': serializers.CharField(),
        'avant': serializers.CharField(allow_null=True),
        'apres': serializers.CharField(allow_null=True),
        'prix_avant': serializers.CharField(allow_null=True),
        'prix_apres': serializers.CharField(allow_null=True),
        'variante': serializers.ChoiceField(choices=['', 'sans', 'avec']),
        'motif': serializers.CharField(allow_blank=True),
    }, many=True),
    'total_ttc_avant': serializers.CharField(),
    'total_ttc_apres': serializers.CharField(),
    'non_appliquees': inline_serializer('DevisRevisionNonAppliquee', {
        'champ': serializers.CharField(), 'raison': serializers.CharField()}, many=True),
    'simulation_a_relancer': serializers.BooleanField(),
    'message_simulation': serializers.CharField(allow_blank=True),
})


class DevisReviseSerializer(DevisSerializer):
    """Forme publiée de « Réviser » : le devis créé et son bilan (la vue assemble les deux)."""

    revision = _REVISION_BILAN

    class Meta(DevisSerializer.Meta):
        ref_name = 'DevisRevise'


_AVENANT_SIGNATURE_REPONSE = inline_serializer(
    'DevisAvenantSignatureReponse', {
        'share_link': serializers.CharField(),
        'tache_id': serializers.IntegerField(allow_null=True),
    })
#: CADV82 — formes OpenAPI du contrat ``devis_prolonger_validite.json``.
_PROLONGER_CORPS = inline_serializer('DevisProlongerValiditeCorps', {
    'date': serializers.DateField(required=False, allow_null=True)})
_PROLONGER_REPONSE = inline_serializer('DevisProlongerValiditeReponse', {
    'date_validite': serializers.DateField(allow_null=True),
    'prolongee': serializers.BooleanField()})


class DevisCycleActionsMixin:
    """SPL136 — actions de cycle de vie de ``DevisViewSet`` (mixin, aucune base)."""

    @extend_schema(request=D.SavePresetRequest,
                   responses={201: DevisPresetSerializer})
    @action(detail=True, methods=['post'], url_path='save-preset',
            permission_classes=[IsResponsableOrAdmin])
    def save_preset(self, request, pk=None):
        """QJ16-wiring — Enregistre le devis courant comme preset (modèle de devis).

        Body (tous optionnels sauf ``nom``) :
          - ``nom``         : nom du modèle (obligatoire, max 150 caractères)
          - ``description`` : note libre (optionnel)

        La company est TOUJOURS forcée depuis ``devis.company`` — jamais du corps.
        Retourne le preset créé (id, nom, mode_installation, lignes_snapshot…).
        """
        from ..services import save_devis_as_preset
        devis = self.get_object()
        corps = request.data if isinstance(request.data, dict) else {}
        nom = corps.get('nom')
        nom = nom.strip() if isinstance(nom, str) else ''
        if not nom:
            return Response(
                {'detail': 'Le nom du modèle est obligatoire.'},
                status=status.HTTP_400_BAD_REQUEST)
        # CI #997 — le corps suit sa forme publiée (``valider_corps``) : nom de
        # 151 caractères → 500 DataError, ``description: {}`` lue « vide »,
        # caractère nul refusé en base ; tout cela répond 400 nommé.
        description = valider_corps(request, D.SavePresetRequest).get(
            'description', '')
        try:
            preset = save_devis_as_preset(
                devis, nom, description, user=request.user)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(
            DevisPresetSerializer(preset).data,
            status=status.HTTP_201_CREATED)

    def _reponse_derive(self, request, devis, resultat):
        """QJR588 — la réponse 200 du contrat QJR505."""
        from ..domain.verrou_devis import toucher
        devis.refresh_from_db()
        toucher(devis)
        return Response({
            'devis': DevisSerializer(devis, context={'request': request}).data,
            'champs_repris': resultat.get('champs_repris', []),
            'corrige_apres_envoi': bool(resultat.get('corrige_apres_envoi')),
            'avertissements': resultat.get('avertissements', []),
        })

    @staticmethod
    def _refus_derive_fige(devis, request=None):
        """QJR588 — accepté / refusé / expiré / remplacé : 409 (CI #997
        fuzz : refus d'ÉTAT, corps inchangé) ``{detail, code: 'devis_fige'}``
        (garde QJR516, statut LU). Passe-outre du directeur (03/12/2026) :
        avec ``request``, le gel d'un devis ACTIF clos est marqué pour un
        Directeur et franchi avec l'en-tête (jamais un devis remplacé)."""
        from ..domain.modifiabilite import (
            DERIVE, LIGNES, DevisNonModifiable, exiger_modifiable,
            marquer_refus_edition, passe_outre_edition, phrase_du_refus)
        try:
            exiger_modifiable(devis, LIGNES)
        except DevisNonModifiable:
            if request is not None and passe_outre_edition(
                    devis, DERIVE, request):
                return None
            corps = {'detail': phrase_du_refus(devis, (
                'Devis figé — révisez-le (reviser) pour le modifier.')),
                'code': 'devis_fige'}
            if request is not None:
                corps = marquer_refus_edition(corps, devis, request)
            return Response(corps, status=status.HTTP_409_CONFLICT)
        return None

    @extend_schema(request=D.TotalConfirmeRequest,
                   responses={200: D.DeriveResponse,
                              409: D.ErreurFigeOuTotal})
    @action(detail=True, methods=['post'], url_path='reappliquer-lead',
            permission_classes=[IsResponsableOrAdmin])
    def reappliquer_lead(self, request, pk=None):
        """QJR588 (contrat ``devis_reappliquer_lead.json``) — « Reprendre
        les valeurs du lead » : études recalculées depuis le lead courant,
        compte de panneaux réconcilié (prix négociés, lignes manuelles,
        sections et notes intacts), estampille reposée. Brouillon et envoyé
        sur place (envoyé : correction tracée) ; figé, ou parti chez le
        client et lié à un calepinage → 409 ``devis_fige``. Une longueur de
        câble inhabituelle → 409 ``apercu_a_confirmer`` avec les deux totaux,
        puis le même appel avec ``total_confirme``."""
        from ..domain.cable_dc import ApercuAConfirmer
        from ..domain.modifiabilite import DevisNonModifiable, trace_si_change
        from ..domain.pipeline import reappliquer_lead
        from ..utils.corps import valider_corps
        devis = self.get_object()  # borné société
        refus = self._refus_derive_fige(devis, request)
        if refus is not None:
            return refus
        corps = valider_corps(request, D.TotalConfirmeRequest)
        try:
            with trace_si_change(devis, request):
                resultat = reappliquer_lead(
                    devis, user=request.user, company=request.user.company,
                    total_confirme=corps.get('total_confirme'))
        except ApercuAConfirmer as attente:
            return Response(attente.corps, status=status.HTTP_409_CONFLICT)
        except DevisNonModifiable as erreur:
            return Response({'detail': erreur.detail, 'code': 'devis_fige'},
                            status=status.HTTP_409_CONFLICT)
        return self._reponse_derive(request, devis, resultat)

    @extend_schema(request=None,
                   responses={200: D.DeriveResponse,
                              409: D.ErreurDevisFige})
    @action(detail=True, methods=['post'], url_path='acquitter-derive',
            permission_classes=[IsResponsableOrAdmin])
    def acquitter_derive(self, request, pk=None):
        """QJR588 — « Garder les valeurs du devis » : l'estampille est
        reposée sur les valeurs COURANTES du lead, rien d'autre (lignes et
        études octet-identiques). Figé → 409 ``devis_fige``."""
        from ..domain.modifiabilite import trace_si_change
        from ..domain.pipeline import restamper_provenance
        devis = self.get_object()
        refus = self._refus_derive_fige(devis, request)
        if refus is not None:
            return refus
        with trace_si_change(devis, request):
            restamper_provenance(devis)
        return self._reponse_derive(request, devis, {
            'champs_repris': [], 'corrige_apres_envoi': False,
            'avertissements': []})

    @extend_schema(request=D.DupliquerVarianteRequest,
                   responses={201: DevisSerializer(many=True)})
    @action(pagination_class=None, detail=True, methods=['post'], url_path='dupliquer-variante',
            permission_classes=[IsResponsableOrAdmin])
    @_rejouable('dupliquer-variante')
    def dupliquer_variante(self, request, pk=None):
        """QJ15 — Crée 2–3 variantes de taille du devis pour comparaison
        côte-à-côte.

        Chaque variante est un devis brouillon indépendant partageable :
          - même client / lead / mode / TVA / remise que l'original ;
          - lignes clonées puis recomposées pour un nombre ENTIER de panneaux
            selon le facteur (``scale``) passé dans le corps — ou déduit
            automatiquement : ×0.8 (−20 %) / ×1.0 (identique) / ×1.25 (+25 %) ;
          - ``version_parent`` positionné sur l'original (ou son propre parent)
            pour grouper les variantes sans créer une revision :
            ``is_active=True`` sur toutes → ce sont des alternatives, pas des
            remplacements ;
          - aucun changement de statut (règle #4) ;
          - numéros de référence séquentiels via ``create_numbered``.

        Corps optionnel :
          ``scales`` : liste de flottants explicites, ex. [0.8, 1.0, 1.25]
                       (override par requête, max 3 éléments) ;
          ``variante_pct`` : pourcentage p → échelles symétriques
                       [1−p, 1.0, 1+p] (override par requête).

        QG9 — Sans override, le pourcentage vient de
        ``CompanyProfile.variante_pct`` (défaut 20 → échelles 0.8 / 1.0 / 1.2),
        scopé société. Retourne la liste des devis créés.
        """
        source = self.get_object()
        # Tour 3 M1 — corps hors schéma (``variante_pct: {}``…) = 400.
        valider_corps(request, D.DupliquerVarianteRequest)
        company = source.company
        from ..selectors import racine_groupe
        root = racine_groupe(source)

        # QG9 — échelles depuis un pourcentage : override requête ``scales``
        # (rétro-compat) > override requête ``variante_pct`` > config société
        # ``CompanyProfile.variante_pct`` (défaut 20). Symétrique : [1−p, 1, 1+p].
        def _scales_from_pct(pct):
            try:
                p = float(pct) / 100.0
            except (TypeError, ValueError):
                return None
            if not (0 < p < 1):
                return None
            return [round(1 - p, 4), 1.0, round(1 + p, 4)]

        scales = None
        raw_scales = request.data.get('scales')
        if raw_scales:
            try:
                scales = [float(s) for s in raw_scales][:3]
            except (TypeError, ValueError):
                scales = None
        if scales is None:
            pct = request.data.get('variante_pct')
            if pct is None:
                from apps.parametres.models import CompanyProfile
                pct = getattr(CompanyProfile.lire(company=company),
                              'variante_pct', 20)
            scales = _scales_from_pct(pct) or [0.8, 1.0, 1.25]
        if not scales:
            scales = [0.8, 1.0, 1.25]

        # Labels FR dérivés de l'échelle : « −X % » / « Standard » / « +X % ».
        def _label_for(scale):
            if abs(scale - 1.0) < 1e-9:
                return 'Standard'
            pct = round((scale - 1.0) * 100)
            sign = '+' if pct > 0 else '−'
            return f'{sign}{abs(pct)} %'

        # Une variante se COMPOSE pour un nombre entier de panneaux : jamais une règle de trois sur les lignes. La
        # note CLIENT de la source reste telle quelle (ADEV32) ; ce qui est dit au vendeur va au chatter de la copie.
        from ..domain.variantes_taille import creer_variantes_de_taille

        created = creer_variantes_de_taille(
            source, scales, user=request.user, version_parent=root, libelle=_label_for)

        return Response(
            [DevisSerializer(v, context={'request': request, 'sans_apercu': True}).data
             for v in created],
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(request=D.DupliquerVarianteGammeRequest, responses={201: D.GammeResponse})
    @action(detail=True, methods=['post'], url_path='dupliquer-variante-gamme',
            permission_classes=[IsResponsableOrAdmin])
    @_rejouable('dupliquer-variante-gamme')
    def dupliquer_variante_gamme(self, request, pk=None):
        """GAMME (fondateur 2026-08-18) — crée la SŒUR « gamme » de ce devis.

        Une gamme = une VARIANTE de devis (même mécanique QJ15 : devis frère
        complet groupé par ``version_parent``, composition et prix PROPRES).
        Le libellé est une DONNÉE libre — aucune marque codée en dur : il est
        stocké dans ``etude_params['gamme']`` (aucun changement de modèle).

        Corps :
          ``nom``            : libellé de la gamme créée (défaut « Premium ») ;
          ``nom_source``     : libellé de la gamme du devis courant
                               (défaut « Essentielle », ou celui déjà posé) ;
          ``recommandee``    : ``true`` pour que la NOUVELLE gamme porte le
                               badge « Recommandé » (défaut : la source le
                               garde — le devis porteur est la recommandée).

        Aucun statut n'est touché (règle #4). Renvoie les DEUX devis."""
        from ..services import (
            GAMME_NOMS_DEFAUT, creer_variante_gamme, gamme_info,
        )
        source = self.get_object()
        corps = valider_corps(request, D.DupliquerVarianteGammeRequest)
        nom = (str(request.data.get('nom') or '').strip()
               or GAMME_NOMS_DEFAUT[1])
        nom_source = (str(request.data.get('nom_source') or '').strip()
                      or None)
        recommandee = bool(corps.get('recommandee', False))
        try:
            soeur = creer_variante_gamme(
                source, nom, user=request.user,
                nom_gamme_source=nom_source, recommandee=recommandee)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        source.refresh_from_db(fields=['etude_params'])
        ctx = {'request': request}
        return Response(
            {
                'source': DevisSerializer(source, context=ctx).data,
                'gamme': DevisSerializer(soeur, context=ctx).data,
                'gammes': [gamme_info(source), gamme_info(soeur)],
            },
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(responses=DevisSerializer(many=True))
    @action(pagination_class=None, detail=True, methods=['get'], url_path='variantes',
            permission_classes=[IsResponsableOrAdmin])
    def variantes(self, request, pk=None):
        """QJ15 — Liste les variantes liées à ce devis (même version_parent,
        toutes actives). Utilisé par la proposal côte-à-côte."""
        devis = self.get_object()
        from ..selectors import racine_groupe
        root = racine_groupe(devis)
        siblings = (
            Devis.objects
            .filter(company=devis.company, version_parent=root, is_active=True)
            .select_related('client')
            .order_by('version', 'id')
        )
        # An isolated devis (no version_parent and no child variants) is not
        # part of any variant group → return an empty comparison set.
        if devis.version_parent_id is None and not siblings.exists():
            return Response([])
        # Include root itself in the comparison set.
        root_devis = Devis.objects.filter(
            pk=root.pk, company=devis.company, is_active=True).first()
        results = []
        if root_devis:
            results.append(root_devis)
        for s in siblings:
            if s.pk not in {r.pk for r in results}:
                results.append(s)
        return Response(
            [DevisSerializer(v, context={'request': request, 'sans_apercu': True}).data
             for v in results],
        )

    # api-only: TEMPORAIRE (QJR667) — aucun bouton « Dupliquer » du devis n'appelle
    # encore cette action ; retirer ce marqueur dès que l'écran la câble.
    @extend_schema(request=None, responses={201: DevisSerializer})
    @action(detail=True, methods=['post'], url_path='dupliquer',
            permission_classes=[IsResponsableOrAdmin])
    @_rejouable('dupliquer')
    def dupliquer(self, request, pk=None):
        """NTUX13 — Duplication INDÉPENDANTE (à ne pas confondre avec
        ``dupliquer-variante``, QJ15, qui groupe ses copies via
        ``version_parent`` pour une comparaison côte-à-côte). Le duplicata
        repart TOUJOURS en ``brouillon`` avec un nouveau numéro, quel que
        soit le statut de la source (jamais une copie de statut ``accepte``/
        ``envoye``), et ne porte aucun lien vers le chantier/BonCommande/
        Facture de l'original (ces objets naissent en aval d'une acceptation
        et ne sont référencés nulle part sur ``Devis`` — rien à copier)."""
        source = self.get_object()
        from ..services import dupliquer_devis
        copie = dupliquer_devis(source, user=request.user)
        return Response(
            DevisSerializer(copie, context={'request': request}).data,
            status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses=DevisSerializer)
    @action(detail=True, methods=['post'], url_path='approuver-remise',
            permission_classes=[IsAdminRole])
    def approuver_remise(self, request, pk=None):
        """Approbation admin de la remise (T17) — débloque l'envoi du devis."""
        devis = self.get_object()
        # ADEV33 — la profondeur approuvée est mémorisée avec le booléen.
        from ..domain.tarification import approuver_remise_devis
        from ..domain.verrou_devis import toucher
        approuver_remise_devis(devis, request.user)
        toucher(devis)  # lot 7 : un geste humain ramène un vieux brouillon dans la liste
        return Response(
            DevisSerializer(devis, context={'request': request}).data)

    @extend_schema(request=None,
                   responses={201: DevisReviseSerializer, 409: D.ErreurDetail})
    @action(detail=True, methods=['post'], url_path='reviser',
            permission_classes=[IsResponsableOrAdmin])
    @_rejouable('reviser')  # lot 93, P5 : l'écran resté sans réponse relit ce que la révision a changé
    def reviser(self, request, pk=None):
        """Révise un devis en une NOUVELLE version (v2, v3…). La nouvelle version
        clone les lignes et repart en brouillon ; l'ancienne devient inactive et
        pointe vers sa remplaçante (lecture seule côté UI). Les liens lead/client
        et le schéma de numérotation sont préservés. Additif, sans perte."""
        # QJR521 — le corps inline (cloner_devis puis save HORS transaction :
        # fourche au double clic, v1 active à côté d'un brouillon orphelin)
        # est remplacé par LE service de domaine verrouillé. QJR407 (cloneur
        # unique, sept champs, lignes QJR224/QJR84) vit dans ``cloner_devis``,
        # appelé par ``reviser_devis``.
        from ..conception.brouillons import MiseAJourRefusee, reviser_et_dire
        from ..domain.revision import RevisionError
        from ..domain.taille import AutoDevisError
        old = self.get_object()
        try:
            # Lane E6e (T4-X5-011) — l'atelier demande la V2 SUR la conception courante du lead.
            sur_la_conception = str(request.data.get('sur_la_conception', '')).lower() in ('1', 'true')
            nd, bilan = reviser_et_dire(old, request.user, sur_la_conception=sur_la_conception)
        except (MiseAJourRefusee, AutoDevisError) as exc:
            motif = (getattr(exc, 'message', None) or str(exc)).rstrip('. ')
            return Response({'detail': "La nouvelle version n'a pas pu suivre la conception du lead (%s) : "
                                       'aucune version créée.' % motif,
                             'code': 'conception_non_appliquee'}, status=status.HTTP_409_CONFLICT)
        except RevisionError as exc:
            # VNT24 — même forme 409 que accepter / refuser / envoyer.
            from ..domain.modifiabilite import (
                CODE_VERSION_REMPLACEE, corps_version_remplacee)
            if exc.code == CODE_VERSION_REMPLACEE:
                old.refresh_from_db(fields=['is_active', 'superseded_by'])
                return Response(corps_version_remplacee(old, exc.message),
                                status=status.HTTP_409_CONFLICT)
            return Response({'detail': exc.message, 'code': exc.code},
                            status=status.HTTP_409_CONFLICT)
        # Lot 90 — le devis créé, et ce que la révision a changé (aucune ligne ne disparaît sans être dite).
        return Response({**DevisSerializer(nd, context={'request': request}).data, 'revision': bilan},
                        status=status.HTTP_201_CREATED)

    # api-only: l'écran « Prix négocié » arrive avec le panneau de vente (VNT75/VNT79).
    @extend_schema(request=D.PrixNegocieRequest,
                   extensions=D.corps_resserre({'oneOf': [
                       {'required': ['prix_ttc']},
                       {'required': ['remise_pct']}]}),
                   responses={200: _PRIX_NEGOCIE_REPONSE,
                              201: _PRIX_NEGOCIE_REPONSE,
                              400: D.ErreurDevisFige, 409: D.ErreurDevisFige})
    @action(detail=True, methods=['post'], url_path='prix-negocie',
            permission_classes=PALIER_VENTE)
    def prix_negocie(self, request, pk=None):
        """VNT60 — « Prix négocié » d'une vente acceptée (contrat
        ``devis_prix_negocie.json``) : ``mode='apercu'`` (défaut, aucun
        effet, 200) ou ``'appliquer'`` (V2 créée ET acceptée, 201). Refus au
        format du contrat (400 / 409 ``{detail, code, …}``)."""
        from ..domain.negociation import (
            PrixNegocieRefuse, apercu_prix_negocie, appliquer_prix_negocie)
        devis = self.get_object()
        # ENF11 — corps validé par le schéma PUBLIÉ (``D.PrixNegocieRequest``) :
        # mode énuméré, prix OU remise en texte décimal, drapeau booléen.
        donnees = valider_corps_schema(request, D.PrixNegocieRequest)
        mode = donnees.get('mode', 'apercu')
        saisie = {'prix_ttc': donnees.get('prix_ttc'),
                  'remise_pct': donnees.get('remise_pct'),
                  'user': request.user}
        try:
            if mode == 'apercu':
                corps = apercu_prix_negocie(devis, **saisie)
                corps = {k: v for k, v in corps.items()
                         if not k.startswith('_')}
                return Response(corps)
            from apps.facturation.views.facture_gardes import MOTIF_SANS_ENCAISSER, PeutEncaisser
            from core.numbering import est_reference_provisoire
            ap = None if PeutEncaisser().has_permission(request, self) else apercu_prix_negocie(devis, **saisie)
            if ap and (ap['regularisation']['type'] == 'avoir' or any(  # ASEC68 — un avoir exige encaisser ; ASEC93 :
                    not est_reference_provisoire(f['reference']) for f in ap['factures_annulees'])):  # contre-passation
                return Response({'detail': MOTIF_SANS_ENCAISSER},
                                status=status.HTTP_403_FORBIDDEN)
            corps = appliquer_prix_negocie(
                devis, confirmer_avoir=bool(donnees.get('confirmer_avoir')),
                **saisie)
        except PrixNegocieRefuse as exc:
            # ENF11 — un corps conforme que le DEVIS refuse (montant rond,
            # au-dessus du prix actuel, approbation, avoir à confirmer…) est un
            # refus d'état : 409, même corps ``{detail, code, …}``.
            statut = exc.statut_http
            if statut == status.HTTP_400_BAD_REQUEST and exc.code not in (
                    'saisie_vide', 'saisie_double'):
                statut = status.HTTP_409_CONFLICT
            return Response(exc.corps(), status=statut)
        return Response(corps, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses={
        200: inline_serializer('DevisConfirmerAvoirRevisionReponse', {
            'avoirs': serializers.ListField(child=serializers.DictField())}),
        409: D.ErreurDevisFige})
    @action(detail=True, methods=['post'], url_path='confirmer-avoir-revision',
            permission_classes=PALIER_VENTE + [PeutEncaisser])  # ASEC85 — un avoir exige encaisser
    def confirmer_avoir_revision(self, request, pk=None):
        """ATOT62 (C-ATOT-VER4-022) — émet l'avoir de révision qui attend sa
        confirmation (VNT64 ; contrat ``devis_confirmer_avoir_revision.json``,
        écran ``PanneauVente.jsx``). Aucun avoir produit ⇒ 409, rien d'écrit."""
        from ..domain.facturation_ops import AvoirPlafondDepasse
        from ..domain.facturation_vente import verrouiller_vente
        from ..domain.revision import rattacher_aval_financier_revision
        from ..models import Avoir
        devis, code, avoirs = self.get_object(), 'aucun_avoir_a_confirmer', []
        with transaction.atomic():
            verrouiller_vente(devis)
            devis.refresh_from_db()
            avant = list(Avoir.objects.filter(facture__devis=devis).values_list('pk', flat=True))
            try:
                if devis.statut == Devis.Statut.ACCEPTE and devis.is_active:
                    rattacher_aval_financier_revision(devis, user=request.user, confirmer_avoir=True)
                avoirs = list(Avoir.objects.filter(facture__devis=devis).exclude(pk__in=avant)
                              .select_related('facture').order_by('pk'))
            except AvoirPlafondDepasse:
                code = 'avoir_au_dela_du_creditable'
            if not avoirs:
                transaction.set_rollback(True)
        if not avoirs:
            detail = ("Aucun avoir de révision n'attend de confirmation sur cette vente."
                      if code == 'aucun_avoir_a_confirmer'
                      else "L'avoir dépasse le montant restant des factures de la vente.")
            return Response({'detail': detail, 'code': code}, status=status.HTTP_409_CONFLICT)
        return Response({'avoirs': [
            {'reference': a.reference, 'montant_ttc': f'{a.total_ttc:.2f}',
             'facture': a.facture.reference} for a in avoirs]})

    # api-only: l'écran « Faire signer l'avenant » arrive avec le panneau de vente (VNT75/VNT79).
    @extend_schema(request=None,
                   responses={200: _AVENANT_SIGNATURE_REPONSE,
                              409: D.ErreurDevisFige})
    @action(detail=True, methods=['post'],
            url_path='avenant/demander-signature',
            permission_classes=PALIER_VENTE)
    def avenant_demander_signature(self, request, pk=None):
        """VNT60 (D-ADEV-6) — demander au client de signer l'avenant
        (V2 acceptée d'une vente déjà signée) : le lien public de la V2
        (réutilisé, jamais régénéré) et UNE tâche « Faire signer l'avenant »
        sur le lead (``apps.crm.services.poser_tache_avenant``, idempotente).
        Aucun statut n'est écrit (règle #4)."""
        from ..models import ShareLink
        from ..selectors import predecesseur_accepte
        from ..utils.client_links import url_proposition
        devis = self.get_object()
        if (devis.statut != Devis.Statut.ACCEPTE
                or predecesseur_accepte(devis) is None):
            return Response(
                {'detail': "Ce devis n'est pas un avenant accepté à faire "
                           'signer.', 'code': 'pas_un_avenant'},
                status=status.HTTP_409_CONFLICT)
        lien = ShareLink.for_devis(devis)
        tache = None
        if devis.lead_id:
            from apps.crm.services import poser_tache_avenant
            tache = poser_tache_avenant(devis.lead, devis, request.user)
        return Response({
            'share_link': url_proposition(devis, lien.token),
            'tache_id': getattr(tache, 'pk', None)})

    @extend_schema(parameters=[qint('a'), qint('b')],
                   responses={200: D.HistoriqueConfigurationResponse,
                              404: D.ErreurDetail})
    @action(detail=True, methods=['get'],
            url_path='historique-configuration',
            permission_classes=[IsResponsableOrAdmin])
    def historique_configuration(self, request, pk=None):
        """NTCPQ20 — Historique FIN des configurations d'un devis brouillon
        ou ENVOYÉ (QJR552 : l'état vu par le client avant une correction après
        envoi, puis l'état corrigé — D-QJR5-1 / D-QJR5-7). Un instantané par
        geste d'enregistrement (QJR550), apparié par identité stable (QJR551).

        GET : la liste des instantanés (id, horodatage, auteur, nombre de
        lignes, contenu). ``?a=<id>&b=<id>`` renvoie EN PLUS le diff des lignes
        entre deux instantanés (ajoutées / retirées / modifiées). Lecture
        seule : ne crée ni ne modifie aucun instantané."""
        from ..services import diff_configurations_devis
        from ..domain.historique_config import contenu_servi
        devis = self.get_object()
        snapshots = list(devis.config_snapshots.select_related('auteur').all())
        payload = {
            'snapshots': [{
                'id': s.id,
                'date': s.date_creation.isoformat(),
                'auteur': (getattr(s.auteur, 'username', None)
                           if s.auteur_id else None),
                'nb_lignes': len((s.contenu or {}).get('lignes') or []),
                # AGNR9 — clés ÉCRAN absentes = null, même pour un
                # instantané stocké avant (normalisation à la lecture).
                'contenu': contenu_servi(s.contenu),
            } for s in snapshots],
        }
        a_id = request.query_params.get('a')
        b_id = request.query_params.get('b')
        # ENF11 — ``a`` / ``b`` présents mais non entiers : 400 (ils étaient
        # ignorés en silence quand l'un des deux manquait).
        for cle, brut in (('a', a_id), ('b', b_id)):
            if brut is not None:
                try:
                    int(brut)
                except (TypeError, ValueError):
                    return Response({cle: 'Entier attendu.'},
                                    status=status.HTTP_400_BAD_REQUEST)
        if a_id and b_id:
            index = {str(s.id): s for s in snapshots}
            a = index.get(str(a_id))
            b = index.get(str(b_id))
            if a is None or b is None:
                return Response({'detail': 'Instantané introuvable.'},
                                status=status.HTTP_404_NOT_FOUND)
            payload['diff'] = diff_configurations_devis(a, b)
        return Response(payload)

    @extend_schema(methods=['GET'], responses=D.LotsResponse)
    @extend_schema(methods=['POST'], request=D.LotCreationRequest,
                   responses={201: D.LotsResponse})
    @action(detail=True, methods=['get', 'post'], url_path='lots',
            permission_classes=[IsResponsableOrAdmin])
    def lots(self, request, pk=None):
        """NTCPQ18 — Lots (sites/bâtiments) d'un devis multi-sites.

        GET : sous-total HT par lot + total consolidé (chaîne canonique, donc
        cohérent au centime avec le total du devis). Devis sans lot →
        ``{'lots': [], 'total_consolide': None}`` (comportement mono-site
        inchangé).
        POST : crée un lot — corps ``{nom_lot, adresse_site?, ordre?,
        lignes?: [ligne_id, ...]}`` ; les lignes citées lui sont rattachées."""
        from ..models import LotDevis
        from ..selectors import lots_totaux
        devis = self.get_object()
        if request.method == 'POST':
            # QJR516 — rattacher des lignes à un lot est une édition de LIGNES.
            if _refus_modifiabilite(devis, 'LIGNES', request):
                return _reponse_non_modifiable(devis, 'LIGNES',
                                               request=request)
            # QJR648 — l'entrée est VALIDÉE avant toute écriture (un « ordre »
            # ou des « lignes » non numériques répondaient 500) et la création
            # + le rattachement tiennent dans UNE transaction : jamais de lot
            # orphelin qu'un nouvel essai refuserait comme « déjà existant ».
            entree = _LotCreationSerializer(data=request.data)
            entree.is_valid(raise_exception=True)
            donnees = entree.validated_data
            nom = donnees['nom_lot']
            if devis.lots.filter(nom_lot=nom).exists():
                # api-fuzz — le corps est conforme, c'est l'ÉTAT du devis (un
                # lot de ce nom y est déjà) qui s'oppose : 409.
                raise ConflitEtat(
                    {'nom_lot': 'Ce lot existe déjà sur ce devis.'})
            with transaction.atomic():
                lot = LotDevis.objects.create(
                    company=devis.company, devis=devis, nom_lot=nom,
                    adresse_site=(donnees.get('adresse_site') or '').strip(),
                    ordre=donnees.get('ordre') or 0)
                ids = donnees.get('lignes') or []
                if ids:
                    # Jamais une ligne d'un autre devis (donc d'une autre
                    # société).
                    devis.lignes.filter(id__in=ids).update(lot=lot)
                from ..domain.verrou_devis import toucher
                toucher(devis)  # lot 7 : rattacher des lignes est une retouche
        resultat = lots_totaux(devis)
        if resultat is None:
            resultat = {'lots': [], 'hors_lot': None,
                        'total_consolide': None}
        return Response(
            resultat,
            status=(status.HTTP_201_CREATED if request.method == 'POST'
                    else status.HTTP_200_OK))

    # api-only: TEMPORAIRE (QJR667) — aucun bouton « Renouveler » du devis n'appelle
    # encore cette action ; retirer ce marqueur dès que l'écran la câble.
    @extend_schema(request=None, responses={200: DevisSerializer, 201: DevisSerializer})
    @action(detail=True, methods=['post'], url_path='renouveler',
            permission_classes=[IsResponsableOrAdmin])
    def renouveler(self, request, pk=None):
        """NTCPQ13 — Renouvelle un devis ACCEPTÉ (ou expiré) : nouveau brouillon
        reprenant les lignes actuelles aux PRIX CATALOGUE COURANTS, lié à son
        devis d'origine (``devis_origine``) et numéroté
        (``numero_renouvellement``). Le devis source reste intact — distinct de
        ``reviser`` (qui crée la V+1 d'un devis envoyé, accepté, refusé ou
        expiré — D-QJR5-2 ; un accepté révisé garde son chantier, QJR559)."""
        from ..services import renouveler_devis
        nouveau = renouveler_devis(self.get_object(), user=request.user)
        return Response(
            DevisSerializer(nouveau, context={'request': request}).data,
            # ACNC13 — renouvellement déjà fait : RENDU (200), jamais doublé.
            status=200 if getattr(nouveau, 'deja_renouvele', False) else 201)

    # api-only: TEMPORAIRE (CADV82) — aucun bouton « Prolonger » du devis n'appelle
    # encore cette action ; retirer ce marqueur dès que l'écran la câble.
    @extend_schema(request=_PROLONGER_CORPS,
                   responses={200: _PROLONGER_REPONSE, 409: D.ErreurDevisFige})
    @action(detail=True, methods=['post'], url_path='prolonger-validite',
            permission_classes=[IsResponsableOrAdmin])
    def prolonger_validite(self, request, pk=None):
        """CADV82 — l'appel J28 prolonge un devis ENVOYÉ (contrat
        ``devis_prolonger_validite.json``) : ``date`` facultative (défaut :
        aujourd'hui + réglage société) ; jamais plus courte ; aucun statut
        écrit (règle #4). Un devis non envoyé — l'expiré se révise — : 409."""
        import datetime as _dt
        from ..services import (
            jours_validite_societe, prolonger_validite_devis)
        from ..utils.expiry import date_expiration
        devis = self.get_object()
        cible = valider_corps(request, _PROLONGER_CORPS).get('date') or (
            timezone.localdate() + _dt.timedelta(
                days=jours_validite_societe(devis.company)))
        if devis.statut != Devis.Statut.ENVOYE:
            detail = ('Devis expiré : réviser, pas prolonger.'
                      if devis.statut == Devis.Statut.EXPIRE else
                      'Seul un devis envoyé se prolonge.')
            return Response({'detail': detail, 'code': 'statut'},
                            status=status.HTTP_409_CONFLICT)
        nouvelle = prolonger_validite_devis(devis, cible)
        effective = nouvelle or date_expiration(devis)
        return Response({
            'date_validite': effective.isoformat() if effective else None,
            'prolongee': nouvelle is not None})

    @extend_schema(request=D.AccepterRequest,
                   # api-fuzz : le 409 « date future » est un ConflitEtat
                   # (``{date_acceptation: [...], error: {...}}``, sans
                   # ``detail``) — champs facultatifs comme ``refuser``.
                   responses={200: DevisSerializer, 403: D.ErreurGarde,
                              409: D.ErreurDevisFige})
    @action(detail=True, methods=['post'], url_path='accepter',
            permission_classes=[HasPermissionOrLegacy('ventes_valider')])
    def accepter(self, request, pk=None):
        """N25 — marque le devis « accepté » à une date choisie, en capturant le
        nom de la personne qui accepte ; l'acceptation est consignée dans le
        chatter du devis et avance le funnel CRM (→ SIGNED). C'est le
        déclencheur explicite de la création d'un chantier."""
        from datetime import date as _date
        from ..services import accept_devis, AcceptError
        devis = self.get_object()
        valider_corps(request, D.AccepterRequest)
        nom = (request.data.get('nom') or '').strip()
        date_str = (request.data.get('date') or '').strip()
        try:
            date_acc = _date.fromisoformat(date_str) if date_str \
                else timezone.now().date()
        except ValueError:
            return Response({'detail': 'Date invalide (attendu AAAA-MM-JJ).'},
                            status=status.HTTP_400_BAD_REQUEST)
        # CIQ323 — devis papier signé d'un C&I : raison sociale, qualité et
        # ICE FACULTATIFS ici (D-CIQ-11 ne les exige qu'en ligne) ; un ICE
        # saisi est validé par ``validate_ice_ma`` (400 qui nomme le champ).
        from ..domain.cycle_vie import (
            AcceptationBloquee, EntrepriseInvalide,
            lire_entreprise_acceptation,
        )
        try:
            entreprise = lire_entreprise_acceptation(
                devis, request.data.get('entreprise'), obligatoire=False)
        except EntrepriseInvalide as exc:
            return Response({'detail': exc.detail, 'champ': exc.champ},
                            status=status.HTTP_400_BAD_REQUEST)
        # A1 — option retenue (« Sans batterie » / « Avec batterie »). La
        # résolution (deux options → choix explicite obligatoire ; mono-option
        # → déduit du scénario) et le tampon d'acceptation passent désormais
        # par le service unique accept_devis (réutilisé par la proposition web
        # tokenisée Q7), préservant 1:1 la chaîne bon-commande/facture (règle #4).
        option = (request.data.get('option') or '').strip()
        try:
            # QJR135 / ES4 — ON SÉRIALISE L'INSTANCE QUE LE SERVICE A ÉCRITE.
            # ``accept_devis`` REBIND son nom local sur la relecture VERROUILLÉE
            # (``select_for_update().get(...)``) : l'objet de l'appelant reste
            # celui d'AVANT, donc ``statut`` y valait encore « envoyé »,
            # ``option_acceptee`` '' et ``accepte_par_nom`` '' juste après une
            # acceptation réussie. On reprend donc sa VALEUR DE RETOUR — jamais
            # un second ``refresh_from_db`` qui redemanderait ce que le service
            # a déjà en main.
            # ADEV13 — blocage crédit (XFAC28) et avertissement de vente
            # bloquant (ZSAL9) : la garde vit DANS ``accept_devis`` (une seule
            # règle pour les trois portes) ; cette vue ne fait que transmettre
            # les drapeaux d'override et traduire le refus en 403 détaillé.
            # ADVS19 — ``consentement=False`` : geste du commercial, pas une
            # e-signature du client (aucune preuve loi 43-20 fabriquée).
            devis = accept_devis(
                devis=devis, user=request.user, nom=nom,
                date_acceptation=date_acc, option=option, consentement=False,
                idempotent_reaccept=False, entreprise=entreprise,
                override_credit=bool(request.data.get('override_credit')),
                override_avertissement=bool(
                    request.data.get('override_avertissement')))
        except AcceptationBloquee as exc:
            if exc.nature == 'credit_hold':
                return Response(
                    {'detail': (
                        'Client en blocage crédit : '
                        f'{exc.motif}. Un responsable ou un administrateur '
                        'peut passer outre avec `override_credit: true`.'),
                     'credit_hold': True},
                    status=status.HTTP_403_FORBIDDEN)
            return Response(
                {'detail': (
                    f'Avertissement de vente bloquant : {exc.motif}. '
                    'Un responsable ou un administrateur peut passer outre '
                    'avec `override_avertissement: true`.'),
                 'sale_warning': True},
                status=status.HTTP_403_FORBIDDEN)
        except AcceptError as exc:
            # VNT24 — version remplacée : LA forme 409 avec ``successeur``.
            from ..domain.modifiabilite import (
                CODE_VERSION_REMPLACEE, corps_version_remplacee)
            if exc.code == CODE_VERSION_REMPLACEE:
                devis.refresh_from_db(fields=['is_active', 'superseded_by'])
                return Response(corps_version_remplacee(devis),
                                status=status.HTTP_409_CONFLICT)
            corps = {'detail': exc.message}
            if exc.code:
                corps['code'] = exc.code
            if getattr(exc, 'vente_active', None):  # VNT54 — {id, reference}
                corps['vente_active'] = exc.vente_active
            return Response(
                corps,
                status=(status.HTTP_409_CONFLICT if exc.conflict
                        else status.HTTP_400_BAD_REQUEST))
        return Response(
            DevisSerializer(devis, context={'request': request}).data)

    @extend_schema(request=D.RefuserRequest,
                   responses={200: DevisSerializer, 409: D.ErreurDevisFige})
    @action(detail=True, methods=['post'], url_path='refuser',
            permission_classes=[HasPermissionOrLegacy('ventes_valider')])
    def refuser(self, request, pk=None):
        """FG44 — marque le devis « refusé » avec date + motif + chatter.

        Symétrique à « accepter » : consigne le refus dans l'historique du devis.
        Body optionnel :
          - ``motif``  : raison du refus (libre, max 255 caractères)
          - ``date``   : date ISO AAAA-MM-JJ (défaut = aujourd'hui)
          - ``marquer_lead_perdu`` : true → émet devis_refused → CRM marque
                                     le lead associé perdu (si lead_id présent)
        """
        from datetime import date as _date
        from .. import activity
        from core.events import devis_refused

        devis = self.get_object()
        # ADEV7 — une version remplacée par une révision ne se refuse plus :
        # 409 ``version_remplacee`` (contrat devis_refuser.json), aucun
        # ``devis_refused`` (le lead et la cadence de la V2 restent intacts).
        from ..domain.modifiabilite import (
            REFUSER, corps_version_remplacee, geste_cycle_permis)
        if not geste_cycle_permis(devis, REFUSER)[0]:
            return Response(corps_version_remplacee(devis),
                            status=status.HTTP_409_CONFLICT)
        conflit = _conflit_statut_refus(devis)
        if conflit is not None:
            return conflit
        # ADEV44 (contrat devis_refuser.json) — ``motif`` = le NOM d'un
        # MotifPerte ACTIF de la société, validé par le CRM (sans casse) et
        # rangé sous son libellé exact ; un nom inconnu/archivé ⇒ 400 et le
        # devis reste en l'état. Un refus SANS motif reste accepté tant que la
        # question fondateur AGRM37 (motif obligatoire ?) est ouverte.
        valider_corps(request, D.RefuserRequest)
        motif_saisi = (request.data.get('motif') or '').strip()
        motif = ''
        if motif_saisi:
            from apps.crm.services import motif_refus_valide
            motif = motif_refus_valide(devis.company, motif_saisi) or ''
            if not motif:
                return Response(
                    {'motif': ['Choisissez un motif de refus de la liste.']},
                    status=status.HTTP_409_CONFLICT)  # ENF11 : liste de la société
        motif = motif[:255]
        note = (request.data.get('note') or '').strip()[:255]
        date_str = (request.data.get('date') or '').strip()
        try:
            date_ref = _date.fromisoformat(date_str) if date_str \
                else timezone.now().date()
        except ValueError:
            return Response({'detail': 'Date invalide (attendu AAAA-MM-JJ).'},
                            status=status.HTTP_400_BAD_REQUEST)
        marquer_lead_perdu = bool(
            request.data.get('marquer_lead_perdu', False))

        # ADVS22 (C-ADVS-026) — le statut est relu SOUS VERROU avant d'écrire :
        # une acceptation commitée depuis le contrôle ci-dessus l'emporte.
        with transaction.atomic():
            devis = Devis.objects.select_for_update().get(pk=devis.pk)
            conflit = _conflit_statut_refus(devis)
            if conflit is not None:
                return conflit
            devis.statut = Devis.Statut.REFUSE
            devis.date_refus = date_ref
            devis.motif_refus = motif
            devis.save(update_fields=['statut', 'date_refus', 'motif_refus'])
        activity.log_devis_refusal(devis, request.user, motif, date_ref,
                                   note=note)
        # VNT56 (D-ADEV-1) — une révision V2 refusée réactive la V1 acceptée.
        from ..domain.revision import abandonner_revision
        abandonner_revision(devis, request.user)

        # M6 — événement découplé : ventes émet, crm réagit
        # (marque le lead perdu si demandé et lead_id présent).
        devis_refused.send(
            sender=Devis, devis=devis, user=request.user,
            motif_refus=motif,
            marquer_lead_perdu=marquer_lead_perdu,
        )
        return Response(
            DevisSerializer(devis, context={'request': request}).data)

    @extend_schema(responses=DevisActivitySerializer(many=True))
    @action(pagination_class=None, detail=True, methods=['get'], url_path='historique',
            permission_classes=[LectureVentes])  # ADVS23
    def historique(self, request, pk=None):
        """Chatter du devis (notes + acceptation)."""
        devis = self.get_object()
        return Response(
            DevisActivitySerializer(
                devis.activites.all(), many=True, context={'request': request}).data)

    @extend_schema(request=D.NoterRequest,
                   responses={201: DevisActivitySerializer})
    @action(detail=True, methods=['post'], url_path='noter',
            permission_classes=[IsResponsableOrAdmin])
    def noter(self, request, pk=None):
        """Ajoute une note manuelle au chatter du devis."""
        from .. import activity
        devis = self.get_object()
        # api-fuzz-full 24/10 — le corps suit sa forme publiée (texte non blanc,
        # sans NUL) : un NUL atteignait PostgreSQL (500).
        body = valider_corps(request, D.NoterRequest)['body'].strip()
        if not body:
            return Response({'detail': 'Note vide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        act = activity.log_devis_note(devis, request.user, body)
        return Response(DevisActivitySerializer(act, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)


def _conflit_statut_refus(devis):
    """ADVS22 — LE contrôle de statut du refus (lu avant la validation du corps,
    relu sous verrou avant l'écriture) : la réponse 409, ou ``None``."""
    if devis.statut in (Devis.Statut.BROUILLON, Devis.Statut.ENVOYE):
        return None
    return Response(
        {'detail': (
            'Seul un devis en cours (brouillon ou envoyé) peut être '
            f'refusé ; statut actuel : '
            f'« {devis.get_statut_display()} ».'
        ), 'code': 'statut'},
        status=status.HTTP_409_CONFLICT,
    )
