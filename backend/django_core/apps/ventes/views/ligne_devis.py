from django.db import transaction
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework.parsers import JSONParser
from rest_framework import viewsets
from ..exemple_devis import LIGNES_D_ESSAI
from ..models import LigneDevis
from ..serializers import LigneDevisSerializer
from ..gardes_lecture import SansMontantsVenteMixin  # D-ACAL-165
from authentication.permissions import (
    LectureDuModule,
    IsResponsableOrAdmin,
    IsAdminRole,
)
from core.viewsets import CompanyScopedModelViewSet  # ARC5
from . import openapi_docs as D
import logging

logger = logging.getLogger(__name__)

READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']


def _comptes_avant(devis):
    """ADEV30 — compte de panneaux AVANT le geste (best-effort)."""
    from ..domain.lignes import comptes_panneaux_du_devis
    try:
        return comptes_panneaux_du_devis(devis)
    except Exception:  # noqa: BLE001 — best-effort, comme la re-tarification (D-ENF22-BLE001)
        logger.warning("ligne_devis._comptes_avant : erreur ignorée (mode dégradé)", exc_info=True)
        return None


def _retarifer_forfaits(devis, comptes_avant=None):
    """QJR220 — les FORFAITS AU PANNEAU suivent le compte réellement écrit.

    ``retarifer_forfaits_par_panneau`` (QJR83) n'avait qu'UN appelant :
    ``lignes.remplacer_lignes``. Ce viewset change pourtant lui aussi le
    compte de panneaux d'un devis existant (ajouter, modifier ou retirer une
    ligne panneau), et la pose / les accessoires / le tableau restaient au
    barème de l'ANCIEN compte — de l'argent faux sur un document client.

    Best-effort et sans avertissement remonté, exactement comme le
    rafraîchissement des études juste à côté : une re-tarification ratée ne
    doit jamais annuler l'écriture de ligne que l'utilisateur vient de faire.
    Les abstentions D12 (``prix_manuel``, forfait commun divergent) sont
    celles de la fonction elle-même — ce chemin n'en ajoute aucune.
    """
    from ..domain.lignes import retarifer_forfaits_par_panneau

    try:
        with transaction.atomic():  # AGNR63 — savepoint : l'appelant est atomique
            retarifer_forfaits_par_panneau(devis, comptes_avant=comptes_avant)
    except Exception:  # noqa: BLE001 — best-effort, comme les études (D-ENF22-BLE001)
        logger.warning("ligne_devis._retarifer_forfaits : erreur ignorée (mode dégradé)", exc_info=True)


def _ttc_avant(devis):
    """AGNR63 — TTC du devis AVANT le geste de ligne (``None`` sans devis)."""
    from ..domain.modifiabilite import ttc_du_devis
    return ttc_du_devis(devis) if devis is not None else None


def _retarifer_et_rebaser(devis, comptes_avant, ttc_avant):
    """AGNR63 — sous la transaction du geste : forfaits re-tarifés PUIS
    échéancier re-basé au nouveau TTC, ou 409 ``{echeancier}`` (rollback)."""
    from ..domain.modifiabilite import rebaser_echeancier_ou_409
    _retarifer_forfaits(devis, comptes_avant)
    rebaser_echeancier_ou_409(devis, ttc_avant=ttc_avant)


def _rafraichir(devis):
    """QJR554 — le mode RAFRAICHIR du pipeline après une écriture de ligne :
    les quatre études (best-effort) PUIS les caches du devis (kWc depuis les
    lignes, marge interne) — sans lui, ``puissance_kwc`` et ``marge_snapshot``
    restaient ceux d'avant la ligne ajoutée / modifiée / retirée."""
    from ..domain.pipeline import (
        MODE_RAFRAICHIR, ORIGINE_ECRAN, IntentionDevis, appliquer)
    appliquer(devis, IntentionDevis(
        origine=ORIGINE_ECRAN, mode=MODE_RAFRAICHIR, company=devis.company))


def _instantane(devis, user):
    """QJR550 — UN instantané de configuration par geste de ligne, avec son
    auteur (``request.user``) ; remplace le signal ``post_save`` par ligne."""
    from ..domain.historique_config import instantane_de_geste
    instantane_de_geste(devis, user=user)


# NOTE: ce module fait partie du découpage de l'ancien views.py monolithe
# (un module par ressource). Comportement et symboles inchangés : le
# package __init__ ré-exporte toutes les vues publiques.


@extend_schema_view(
    create=extend_schema(extensions=D.CORPS_LIGNE_DEVIS_ECRITURE),
    update=extend_schema(extensions=D.CORPS_LIGNE_DEVIS_ECRITURE),
    partial_update=extend_schema(extensions=D.CORPS_LIGNE_DEVIS_MODIF))
class LigneDevisViewSet(SansMontantsVenteMixin, CompanyScopedModelViewSet):
    parser_classes = [JSONParser]  # ENF11/D2 : aucun envoi de fichier
    # ARC5 — sweep TenantMixin : base transverse unique. LigneDevis N'A PAS de
    # champ `company` (elle est scopée via son parent `devis__company`), donc la
    # base TenantMixin ne convient PAS telle quelle : son get_queryset
    # (`qs.filter(company=…)`) lèverait un FieldError, et son perform_create
    # (`save(company=…)`) écrirait un champ inexistant. On SURCHARGE donc
    # INTÉGRALEMENT get_queryset (scoping via devis__company, en partant du
    # queryset ModelViewSet non filtré — PAS de super() TenantMixin) ainsi que
    # perform_create/perform_update. Comportement et matrice 401/403/404 (404
    # cross-tenant) STRICTEMENT inchangés ; l'héritage sert la classification au
    # socle (règle #4 : aucun statut/sérialisation touché).
    queryset = LigneDevis.objects.select_related('devis', 'produit').all()
    serializer_class = LigneDevisSerializer

    def get_queryset(self):
        # NE PAS passer par super() (TenantMixin filtrerait sur un champ
        # `company` absent de LigneDevis) : on part du queryset ModelViewSet brut.
        # Les lignes d'un devis d'essai ne passent pas par cette route : elles
        # se lisent et s'écrivent par le devis, sur la fiche d'exemple.
        qs = viewsets.ModelViewSet.get_queryset(self).exclude(LIGNES_D_ESSAI)
        user = self.request.user
        if user.company_id:
            # ADEV21 (C-ADEV-025) — même portée équipe que ``DevisViewSet``
            # (``owner_fields=['created_by']`` du devis parent) : une ligne
            # d'un devis hors portée est introuvable (404), jamais modifiable.
            qs = qs.filter(devis__company=user.company)
            from ..gardes_lecture import lecteur_sans_code_ventes
            if lecteur_sans_code_ventes(user):
                # APFS108 — entré par l'octroi ``installation_voir`` : les
                # lignes des devis de SES chantiers seulement.
                from apps.installations.selectors import chantiers_visibles
                return qs.filter(devis_id__in=chantiers_visibles(user)
                                 .values('devis_id'))
            from core.scoping import scope_queryset
            return scope_queryset(qs, user, ['devis__created_by'])
        if user.is_superuser:
            return qs
        return qs.none()

    def initial(self, request, *args, **kwargs):
        # Passe-outre du directeur — cette vue écrit la trace à sa réponse.
        from ..domain.modifiabilite import suivre_passe_outre
        suivre_passe_outre(request)
        super().initial(request, *args, **kwargs)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args,
                                             **kwargs)
        from ..domain.modifiabilite import tracer_passe_outre_edition
        tracer_passe_outre_edition(request, response.status_code)
        return response

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]  # APFS108
        elif self.action in WRITE_ACTIONS + ['destroy']:
            # Retirer une LIGNE fait partie de l'édition normale d'un
            # brouillon (le générateur remplace les lignes) — même niveau
            # que les autres écritures. Supprimer le DEVIS entier reste admin.
            return [IsResponsableOrAdmin()]
        return [IsAdminRole()]

    def _check_tenant(self, serializer):
        """ERR7 — le devis ciblé par la ligne doit appartenir à la société de
        l'utilisateur (refuse l'injection IDOR d'une ligne sur le document d'un
        autre tenant). Superuser sans société : non borné."""
        from rest_framework.exceptions import ValidationError
        user = self.request.user
        devis = serializer.validated_data.get('devis')
        if devis is not None and user.company_id \
                and devis.company_id != user.company_id:
            raise ValidationError({'devis': 'Devis inconnu.'})
        # ADEV41 — même portée équipe que la lecture (ADEV21) : on n'ajoute
        # pas de ligne au devis d'un collègue hors portée (même réponse que
        # pour un devis d'une autre société, aucun oracle d'existence).
        if devis is not None and user.company_id:
            from core.scoping import scope_queryset
            from ..models import Devis
            visible = scope_queryset(
                Devis.objects.filter(pk=devis.pk), user, ['created_by'])
            if not visible.exists():
                raise ValidationError({'devis': 'Devis inconnu.'})

    def _check_devis_not_frozen(self, devis):
        """YDOCF2 — les lignes d'un devis figé (accepté/refusé/expiré) ne sont
        plus librement éditables : le BC/Facture/BoM chantier aval sont déjà
        générés depuis le contenu figé. `reviser` (clone en V+1) reste la
        voie de modification."""
        from core.conflit_etat import ConflitEtat
        # QJR516 — le prédicat UNIQUE (domain/modifiabilite, geste LIGNES) ;
        # corps {'devis'} et son texte CONSERVÉS pour un devis clos ; un devis
        # remplacé/archivé reçoit la raison du prédicat. ENF11 : c'est l'ÉTAT
        # du devis qui s'oppose (la requête est valide) — 409, plus 400.
        #
        # Passe-outre du directeur (03/12/2026) — le gel d'un devis ACTIF
        # accepté / refusé / expiré est marqué pour un Directeur et franchi
        # avec l'en-tête : la ligne s'écrit par le chemin normal (re-tarif,
        # échéancier re-basé). Un devis remplacé ou archivé : jamais.
        from ..domain.modifiabilite import (
            LIGNES, marquer_refus_edition, passe_outre_edition,
            phrase_du_refus, verdict)
        if devis is None:
            return
        v = verdict(devis, LIGNES)
        if not v['modifiable']:
            if passe_outre_edition(devis, LIGNES, self.request):
                return
            raise ConflitEtat(marquer_refus_edition({'devis': (
                phrase_du_refus(devis, 'Devis figé — révisez-le (reviser) '
                                       'pour le modifier.')
                if devis.is_active else v['raison_non_modifiable'])},
                devis, self.request))

    def _check_devis_inchange(self, serializer):
        """QJR516 — une ligne ne CHANGE jamais de devis : ``PATCH {devis}``
        déplaçait une ligne d'un devis vers un autre (serializer
        ``__all__``), hors de toute garde du devis d'arrivée."""
        from core.conflit_etat import ConflitEtat
        cible = serializer.validated_data.get('devis')
        if cible is not None and cible.pk != serializer.instance.devis_id:
            # ENF11 — un devis RÉEL de la société, mais la ligne appartient
            # à un autre : les données s'opposent au déplacement (409).
            raise ConflitEtat({
                'devis': "Une ligne ne change pas de devis : supprimez-la et "
                         "ajoutez-la sur l'autre devis."})

    def _sauver_sous_garde_t17(self, serializer, devis):
        """ADEV33 — la garde T17 s'applique aussi aux lignes d'un ENVOYÉ :
        une remise de ligne qui porte la profondeur au-delà du seuil (et de
        la profondeur approuvée) est refusée en 400 nommant ``remise``, sans
        écriture (transaction annulée). Hors envoyé : simple ``save``.
        CI #997 fuzz — la profondeur APPROUVÉE est un état du devis : le
        refus répond 409 (corps ``{remise}`` inchangé), plus 400."""
        from django.db import transaction
        from core.conflit_etat import ConflitEtat
        if devis is None or devis.statut != 'envoye':
            serializer.save()
            return
        from ..domain.tarification import (
            RemiseNonApprouvee, profondeur_remise_effective,
            reverifier_remise_apres_correction)
        avant = profondeur_remise_effective(devis)
        try:
            with transaction.atomic():
                serializer.save()
                devis.refresh_from_db()
                reverifier_remise_apres_correction(
                    devis, self.request.user, avant=avant)
        except RemiseNonApprouvee as erreur:
            raise ConflitEtat({'remise': erreur.message})

    def _avec_alertes(self, response, ligne_id):
        """Lot 90, C20 — l'avertissement de l'éditeur (onduleur ou batterie sur un pompage), dit aussi ligne à ligne."""
        from ..models import Devis
        from .devis_edition import _alertes_d_ecriture
        devis = Devis.objects.filter(lignes=ligne_id).first() if ligne_id else None
        response.data = {**response.data, 'alertes': _alertes_d_ecriture(None, devis)}
        return response

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)
        return self._avec_alertes(response, response.data.get('id'))

    def update(self, request, *args, **kwargs):
        return self._avec_alertes(super().update(request, *args, **kwargs), self.get_object().pk)

    def perform_create(self, serializer):
        from ..domain.modifiabilite import (
            debut_de_geste_devis, fin_de_geste_devis)
        self._check_tenant(serializer)
        self._check_devis_not_frozen(serializer.validated_data.get('devis'))
        # QJR518 — état vu par le client capturé AVANT (envoyé seulement).
        avant_geste = debut_de_geste_devis(
            serializer.validated_data.get('devis'), self.request.user)
        comptes_avant = _comptes_avant(serializer.validated_data.get('devis'))
        ttc_avant = _ttc_avant(serializer.validated_data.get('devis'))
        with transaction.atomic():
            self._sauver_sous_garde_t17(
                serializer, serializer.validated_data.get('devis'))
            # ACAL90 — une ligne de kit AJOUTÉE à la main sort du marqueur.
            from ..domain.lignes import noter_ligne_ajoutee
            noter_ligne_ajoutee(serializer.instance)
            _retarifer_et_rebaser(serializer.instance.devis, comptes_avant,
                                  ttc_avant)
        # CJ2b / L-1V — une ligne AJOUTÉE peut changer la puissance kWc
        # résidentielle : les QUATRE études du devis (bloc horaire,
        # dimensionnement, profils comparatifs, CONCEPTION ÉLECTRIQUE) doivent
        # repartir de la composition COURANTE. Ce chemin n'en rafraîchissait
        # qu'UNE — le bloc horaire — si bien qu'ajouter une ligne faisait bouger
        # le graphe de la page client sans toucher au schéma unifilaire, qui
        # continuait de décrire la composition d'avant. Best-effort, ne lève
        # jamais (voir ``services.rafraichir_etudes_du_devis``).
        _rafraichir(serializer.instance.devis)
        _instantane(serializer.instance.devis, self.request.user)
        fin_de_geste_devis(serializer.instance.devis, self.request.user,
                           avant=avant_geste, objet='ligne')
        # ADEV23 — la réponse égale la ligne RELUE (après re-tarification).
        serializer.instance.refresh_from_db()

    def perform_update(self, serializer):
        from ..domain.modifiabilite import (
            debut_de_geste_devis, fin_de_geste_devis,
            noter_geste_sans_changement)
        self._check_tenant(serializer)
        self._check_devis_inchange(serializer)
        self._check_devis_not_frozen(serializer.instance.devis)
        noter_geste_sans_changement(
            serializer.instance.devis, serializer.instance,
            serializer.validated_data, self.request)
        avant_geste = debut_de_geste_devis(
            serializer.instance.devis, self.request.user)
        comptes_avant = _comptes_avant(serializer.instance.devis)
        ttc_avant = _ttc_avant(serializer.instance.devis)
        from ..domain.lignes import lignes_livrees, verifier_livraisons
        with transaction.atomic():
            livrees = lignes_livrees(serializer.instance.devis)
            self._sauver_sous_garde_t17(serializer, serializer.instance.devis)
            verifier_livraisons(serializer.instance.devis, livrees)
            _retarifer_et_rebaser(serializer.instance.devis, comptes_avant,
                                  ttc_avant)
        # CJ2b / L-1V — voir perform_create ci-dessus (même raison : la ligne
        # MODIFIÉE peut changer la puissance kWc).
        _rafraichir(serializer.instance.devis)
        _instantane(serializer.instance.devis, self.request.user)
        fin_de_geste_devis(serializer.instance.devis, self.request.user,
                           avant=avant_geste, objet='ligne')
        # ADEV23 — la réponse égale la ligne RELUE (après re-tarification).
        serializer.instance.refresh_from_db()

    def perform_destroy(self, instance):
        from ..domain.modifiabilite import (
            debut_de_geste_devis, fin_de_geste_devis)
        self._check_devis_not_frozen(instance.devis)
        devis = instance.devis
        avant_geste = debut_de_geste_devis(devis, self.request.user)
        comptes_avant = _comptes_avant(devis)
        ttc_avant = _ttc_avant(devis)
        # ACAL90 — LE point de suppression à la main : une ligne de kit
        # retirée est mémorisée (``kit_retire``), jamais recréée par la
        # resynchro (D-ACAL-22).
        from ..domain.lignes import supprimer_ligne
        with transaction.atomic():
            supprimer_ligne(instance)
            _retarifer_et_rebaser(devis, comptes_avant, ttc_avant)
        # CJ2b / L-1V — voir perform_create ci-dessus (même raison : une ligne
        # RETIRÉE peut changer, voire annuler, la puissance kWc).
        _rafraichir(devis)
        _instantane(devis, self.request.user)
        fin_de_geste_devis(devis, self.request.user, avant=avant_geste,
                           objet='ligne')
