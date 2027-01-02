"""SPL137 — les études, surcharges et offres de taille du devis,
déplacement pur depuis ``views/devis.py`` : corps octet-identiques, routes
inchangées.

Les imports function-locaux des corps (``from ..services import
rafraichir_etudes_du_devis``, ``from ..serializers import OverridesSerializer``
…) restent dans les corps : les ``mock.patch`` ``apps.ventes.services.*``
n'interceptent qu'ainsi.
"""
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from . import openapi_docs as D
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
import logging
from django.db import transaction
from rest_framework import status
from rest_framework import serializers
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from authentication.permissions import HasPermissionOrLegacy, IsAnyRole, IsResponsableOrAdmin
from .devis_gardes import (
    _refus_modifiabilite,
    _reponse_non_modifiable,
    _refus_verrou,
)

logger = logging.getLogger(__name__)


def _jeton(devis):
    """QJR545 — le jeton d'édition à renvoyer dans une réponse 2xx."""
    valeur = getattr(devis, 'updated_at', None)
    # Même représentation que le GET (DateTimeField de DRF) : le jeton
    # renvoyé est comparable, à l'octet, à celui que sert la fiche.
    return serializers.DateTimeField().to_representation(valeur) if valeur else None


class DevisEtudesActionsMixin:
    """SPL137 — actions études / surcharges / tailles de ``DevisViewSet`` (mixin, aucune base)."""

    # ── TAILLES (ordre fondateur, 26/08/2026) — les trois tailles côté vendeur ─
    #
    # TROIS actions, et le découpage n'est pas cosmétique : ``get_permissions``
    # raisonne sur ``self.action``, donc une action qui porterait à la fois le
    # GET et le PATCH sous un seul nom forcerait la LECTURE au niveau de garde
    # de l'ÉCRITURE. Une action par verbe = une garde juste par verbe.
    #
    # PIÈGE VX199 : les trois sont inscrites dans la liste de ``get_permissions``
    # ci-dessus, ET déclarent la MÊME classe dans leur décorateur. Sans
    # l'inscription, elles tomberaient sur le repli ``IsAdminRole`` — le
    # décorateur ne serait jamais consulté et fermerait l'écran aux
    # responsables tout en AYANT L'AIR ouvert.

    def _offres_tailles_reponse(self, devis):
        """L'état COMPLET des trois tailles, tel que l'écran vendeur le lit.

        MÊME dérivation que la page client (``offres_tailles.deriver``) : le
        vendeur et le client ne peuvent pas voir deux jeux de chiffres. Seule
        différence, assumée : ici aucune taille n'est cachée sous le seuil de
        deux (c'est un écran d'édition, pas une comparaison), et un devis non
        dérivable répond ``editable: false`` avec sa raison EN CLAIR plutôt
        qu'une section muette.
        """
        from ..conception.porte_calepinage import une_publication_par_dossier
        from ..offres_tailles import deriver
        from ..quote_engine.builder import build_quote_data

        try:
            # L93J-2 — l'étude, la batterie et les tailles relisent la simulation du même calepinage : une fois.
            with une_publication_par_dossier():
                if devis.statut == 'brouillon':
                    # L96F-5 — l'étude rangée d'un BROUILLON, périmée (rangée avant une règle, ou avant la simulation
                    # du calepinage), est relue ici : la carte dit le chiffre de la tuile. Jamais un envoyé ni un signé.
                    from ..domain.etudes import rafraichir_etudes_du_devis
                    rafraichir_etudes_du_devis(devis)
                    devis.refresh_from_db(fields=['etude_params'])
                data = build_quote_data(devis, {'pdf_mode': 'full'})
                bloc = deriver(devis, data)
        except Exception:  # noqa: BLE001 — un écran d'édition ne tombe jamais (D-ENF22-BLE001)
            logger.warning(
                "devis_etudes.DevisEtudesActionsMixin._offres_tailles_reponse "
                ": erreur ignorée (mode dégradé)", exc_info=True)
            logging.getLogger(__name__).warning(
                'offres_tailles indisponibles sur %s',
                getattr(devis, 'reference', '?'), exc_info=True)
            bloc = None
        if bloc is None:
            return {
                'offres_tailles': None,
                'editable': False,
                'raison_non_editable': (
                    'Ce devis ne permet pas encore de dériver des tailles : '
                    'il doit être résidentiel, porter un profil de '
                    'consommation réel et un tableau de dimensionnement.'
                ),
            }
        return {'offres_tailles': bloc, 'editable': True}

    # ── QJR58 — LE REGISTRE DE SURCHARGES (décision fondateur D12) ───────────

    @staticmethod
    def _overrides_reponse(devis, chemins_regeneres=()):
        """La forme du contrat PACT10 ``contract_samples/devis_overrides.json``.

        ``effectif`` est DÉRIVÉ À CHAQUE LECTURE, jamais stocké : la carte des
        valeurs ``auto`` est celle que le moteur rend AUJOURD'HUI.

        QJR216 — LA CARTE ``autos`` EST ENFIN ALIMENTÉE. Elle valait ``{}`` en
        dur depuis QJR58, si bien que **toute** réponse annonçait ``auto:
        null``, y compris sur les chemins dont le moteur a une valeur lisible :
        le bloc promettait « valeur posée vs valeur moteur, côte à côte » et ne
        portait que la première. Elle vient désormais de
        ``domain.overrides.autos_du_devis`` — les chemins que le moteur ne sait
        pas dériver restent OMIS, jamais remplis d'un défaut (règle Z2).

        ``chemins_regeneres`` — les chemins qui viennent de repasser en
        automatique (DELETE). Ils sont FORCÉS dans la vue pour que la réponse
        les porte avec leur valeur moteur : sortis du registre, ils
        disparaissaient purement et simplement de la réponse, alors que
        l'endpoint promet « retour à l'automatique ».

        QJR305 — ILS SONT FORCÉS DANS LA VUE, PAS DANS LA CARTE ``autos``. Les
        y insérer avec ``None`` (l'ancien ``setdefault``) faisait passer pour
        « valeur automatique nulle » un chemin dont le moteur n'a simplement
        AUCUNE valeur : ``vue_effective`` ne pouvait plus le marquer
        ``non_derivable`` et l'écran retombait sur le champ vide ambigu.

        ``lignes`` est une carte ``{id: {...}}`` — JAMAIS une liste indexée par
        position (une ligne supprimée déplacerait la surcharge sur une autre).
        """
        from ..domain import overrides as registre_overrides

        lignes = {}
        for ligne in devis.lignes.all():
            marques = {
                champ: bool(getattr(ligne, champ))
                for champ in ('quantite_manuelle', 'prix_manuel')
                if hasattr(ligne, champ)
            }
            if any(marques.values()):
                lignes[str(ligne.pk)] = marques
        autos = registre_overrides.autos_du_devis(devis)
        return {
            'overrides': registre_overrides.registre_du_devis(devis),
            'effectif': registre_overrides.vue_effective(
                devis, autos,
                chemins_supplementaires=tuple(chemins_regeneres)),
            'lignes': lignes,
        }

    @extend_schema(
        parameters=[OpenApiParameter(
            'chemin', str, OpenApiParameter.PATH,
            enum=['taille.nb_panneaux', 'taille.panel_watt', 'taille.kwc',
                  'scenario', 'recommended_option', 'etude.jour_reference'],
            description='Chemin à régénérer.')],
        # ENF11 — DELETE rend le registre (200), pas un 204 : sans le code
        # explicite, drf-spectacular déclare 204 « vide ».
        responses={200: D.OverridesResponse})
    @action(detail=True, methods=['delete'],
            url_path=r'overrides/(?P<chemin>[^/]+)',
            permission_classes=[IsResponsableOrAdmin])
    def override_regenerer(self, request, pk=None, chemin=None):
        """``regenerer`` : SUPPRIME l'override de CE chemin (retour à
        l'automatique). Il ne le REMPLACE jamais dans le REGISTRE par une valeur
        calculée : reposer une valeur exige un nouveau PATCH explicite. QJR216 —
        la RÉPONSE, elle, porte le chemin régénéré avec la valeur que le moteur
        calcule : sans quoi « retour à l'automatique » rendait un trou.

        api-fuzz-full 41773314544 — la route ne supprime pas le registre, elle en
        retire une entrée : ``DELETE overrides/?chemin=`` puis ``GET overrides/``
        200 lisait comme un « use after free ». Le chemin est donc dans l'URL.
        Même verrou de ligne que le PATCH (QJR223)."""
        from ..domain import overrides as registre_overrides
        from ..domain.modifiabilite import (
            debut_de_geste_devis, fin_de_geste_devis, trace_si_change)
        from ..domain.verrou_devis import toucher

        devis = self.get_object()
        if _refus_modifiabilite(devis, 'ETUDE', request):
            return _reponse_non_modifiable(devis, 'ETUDE', request=request)
        refus = _refus_verrou(devis, request)
        if refus is not None:
            return refus
        if not registre_overrides.chemin_autorise(chemin):
            return Response(
                {'chemin': registre_overrides.MSG_CHEMIN_INCONNU},
                status=status.HTTP_400_BAD_REQUEST)
        avant_geste = debut_de_geste_devis(devis, request.user)
        with trace_si_change(devis, request):
            with transaction.atomic():
                devis = registre_overrides.relire_verrouille(devis)
                registre_overrides.ecrire_colonne(
                    devis, registre_overrides.regenerer(devis, chemin))
            self._rafraichir_etudes_apres_surcharge(devis)
            fin_de_geste_devis(devis, request.user, avant=avant_geste,
                               objet='surcharges')
        toucher(devis)
        reponse = self._overrides_reponse(devis, chemins_regeneres=(chemin,))
        reponse['updated_at'] = _jeton(devis)
        return Response(reponse)

    @extend_schema(methods=['GET'], responses=D.OverridesResponse)
    # CI #997 fuzz (24/10) : un PATCH SANS corps était « conforme » (corps
    # non obligatoire pour un `request` en dict) puis refusé « corps vide » :
    # le corps est obligatoire, avec au moins un chemin de la liste blanche.
    @extend_schema(methods=['PATCH'], request=D.OverridesPatchRequest,
                   responses=D.OverridesResponse,
                   extensions={EXTENSION_CORPS_RESSERRE: {'anyOf': [
                       {'required': [chemin]}
                       for chemin in D.OverridesPatchRequest[
                           'application/json']['properties']]}})
    @action(detail=True, methods=['get', 'patch'],
            url_path='overrides',
            permission_classes=[IsResponsableOrAdmin])
    def overrides(self, request, pk=None):
        """GET / PATCH du REGISTRE de surcharges de CE devis.

        * **GET** — le registre + le bloc ``effectif`` dérivé à la lecture.
        * **PATCH** — FUSIONNE le sous-ensemble de chemins reçu : envoyer
          ``{"taille.nb_panneaux": {"valeur": 14}}`` ne touche AUCUN autre
          chemin déjà posé. Un champ DÉRIVÉ, un chemin hors liste blanche D12
          ou une clé indexée par POSITION sont refusés en 400 avec un message
          FR qui NOMME le chemin — jamais un silence.

        L'ÉCRITURE PASSE PAR UN ``UPDATE`` D'UNE SEULE COLONNE
        (``domain.overrides.ecrire_colonne``) : ni ``updated_at`` ni le gel
        ``prix_par_kwc`` ne bougent — les deux effets de bord de ``Devis.save``
        sont faux pour une pose d'override. Aucune ligne, aucun total, aucun
        statut n'est touché (règle #4).

        QJR223 — LE CYCLE LIRE-FUSIONNER-ÉCRIRE EST VERROUILLÉ (``select_for_
        update``), PAS SEULEMENT L'ÉCRITURE. ``ecrire_colonne`` fait un
        ``UPDATE`` inconditionnel de la colonne entière : sans verrou, deux
        PATCH concurrents sur deux chemins DIFFÉRENTS relisent tous deux le
        MÊME registre de départ, fusionnent chacun sur cette même base, puis
        s'écrasent l'un l'autre au ``UPDATE`` — le perdant répond quand même
        200 comme si sa surcharge était stockée (``ecrire_colonne`` réécrit
        aussi ``devis.overrides`` EN MÉMOIRE avant que la course ne tranche).
        Le verrou de ligne (``domain.overrides.relire_verrouille``, jamais
        ``Devis.save()`` — ce serait réintroduire les deux effets de bord
        ci-dessus) SÉRIALISE les deux requêtes : la seconde relit alors le
        registre DÉJÀ enrichi par la première et fusionne par-dessus — les
        deux surcharges survivent.
        """
        from ..domain import overrides as registre_overrides
        from ..domain.modifiabilite import (
            debut_de_geste_devis, fin_de_geste_devis, trace_si_change)
        from ..serializers import OverridesSerializer

        devis = self.get_object()
        if request.method == 'GET':
            return Response(self._overrides_reponse(devis))
        # QJR516 — PATCH gardé (geste ETUDE).
        if _refus_modifiabilite(devis, 'ETUDE', request):
            return _reponse_non_modifiable(devis, 'ETUDE', request=request)
        # QJR545 — verrou optimiste (jeton optionnel).
        refus = _refus_verrou(devis, request)
        if refus is not None:
            return refus
        from ..domain.verrou_devis import toucher

        serializer = OverridesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        avant_geste = debut_de_geste_devis(devis, request.user)
        with trace_si_change(devis, request):
            try:
                with transaction.atomic():
                    devis = registre_overrides.relire_verrouille(devis)
                    registre = registre_overrides.fusionner(
                        devis, serializer.validated_data, utilisateur=request.user)
                    registre_overrides.ecrire_colonne(devis, registre)
            except ValueError as exc:
                return Response({'detail': str(exc)},
                                status=status.HTTP_400_BAD_REQUEST)
            self._rafraichir_etudes_apres_surcharge(devis)
            fin_de_geste_devis(devis, request.user, avant=avant_geste,
                               objet='surcharges')
        toucher(devis)
        reponse = self._overrides_reponse(devis)
        reponse['updated_at'] = _jeton(devis)
        return Response(reponse)

    @staticmethod
    def _rafraichir_etudes_apres_surcharge(devis):
        """QJR564 — une surcharge posée ou régénérée (``etude.jour_reference``,
        ``taille.nb_panneaux``, ``taille.panel_watt``…) nourrit le moteur ; les
        études STOCKÉES (lues telles quelles par ``/proposal``) sont donc
        relancées APRÈS la transaction. Inconditionnel : les empreintes
        QJR43/QJR44 court-circuitent une étude dont les entrées n'ont pas
        bougé — aucune liste de chemins tenue à la main ici. Best-effort : une
        étude en échec n'annule jamais une surcharge enregistrée."""
        from ..services import rafraichir_etudes_du_devis
        try:
            rafraichir_etudes_du_devis(devis)
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning(
                "devis_etudes.DevisEtudesActionsMixin._rafraichir_etudes_apres_surcharge "
                ": erreur ignorée (mode dégradé)", exc_info=True)

    @extend_schema(methods=['GET'], responses=D.EtudeParamsGetResponse)
    # CI #997 fuzz (24/10) : corps obligatoire (au moins une clé d'étude, ou
    # le seul jeton optimiste) — sans lui, un PATCH vide « conforme » = 400.
    @extend_schema(methods=['PATCH'], request=D.EtudeParamsPatchRequest,
                   responses=D.EtudeParamsGetResponse,
                   extensions={EXTENSION_CORPS_RESSERRE: {'anyOf': [
                       {'required': [cle]}
                       for cle in D.EtudeParamsPatchRequest[
                           'application/json']['properties']]}})
    @action(detail=True, methods=['get', 'patch'], url_path='etude-params',
            permission_classes=[IsResponsableOrAdmin])
    def etude_params(self, request, pk=None):
        """QJR62 — GET / PATCH **FUSIONNANT** d'``etude_params``.

        LE TROU QUE CECI FERME. L'écran sauvegardait le devis en RECONSTRUISANT
        ``etude_params`` de zéro et en le PATCHant sur un sérialiseur
        permissif : chaque clé qu'il ne reconstruit pas lui-même —
        ``factures_mensuelles_reelles``, ``gamme``, et tout ce que les quatre
        rafraîchisseurs du serveur avaient écrit — DISPARAISSAIT à la
        sauvegarde suivante du vendeur.

        Ici, seules les clés REÇUES bougent ; les autres restent intouchées,
        bit à bit. Une clé inconnue du schéma ou d'un type impossible est
        refusée en 400 avec un message FR, jamais ignorée en silence ; une clé
        DÉRIVÉE dont l'écran n'est pas propriétaire (le bloc horaire, le
        tableau de dimensionnement, les profils comparatifs, la simulation)
        l'est aussi — c'est le moteur qui les calcule.

        Une valeur ``null`` RETIRE la clé (règle Z2 : une étude qui n'est plus
        calculable est retirée, jamais laissée périmée).

        Ce correctif est SERVEUR et ne dépend d'aucun changement d'écran.
        L'écriture est chirurgicale (``update_fields=['etude_params']``) :
        aucune ligne, aucun total, aucun statut ne bouge (règle #4).

        QJR66 / passe Fable pré-merge — LES ÉTUDES SUIVENT LEURS ENTRÉES.
        Depuis que l'écran écrit par ICI (et non plus dans le corps atomique du
        devis), ses factures réelles arrivent APRÈS le rafraîchissement des
        quatre études déclenché par l'écriture des lignes : le PDF servait
        alors des économies dérivées d'entrées PÉRIMÉES — une régression franche
        par rapport au chemin d'hier. On relance donc les études quand, et
        seulement quand, une clé qui NOURRIT le moteur vient de bouger. La
        liste vit dans le SCHÉMA (``entrees_du_moteur``), pas ici. L'appel est
        quasi gratuit quand rien n'a réellement changé : les empreintes
        QJR43/QJR44 court-circuitent chaque étude dont les entrées sont
        identiques — c'est exactement leur rôle.
        """
        from ..domain.etude_schema import ECRAN, ecrire, entrees_du_moteur

        devis = self.get_object()
        if request.method == 'GET':
            return Response({'etude_params': devis.etude_params or {}})
        # QJR516 — PATCH gardé (geste ETUDE).
        if _refus_modifiabilite(devis, 'ETUDE', request):
            return _reponse_non_modifiable(devis, 'ETUDE', request=request)
        # QJR545 — verrou optimiste (jeton optionnel, retiré du corps : ce
        # n'est pas une clé d'étude). Réponse littérale : la forme du 409
        # reste lisible par check_api_shapes.
        from ..domain.verrou_devis import verifier_jeton
        charge = verifier_jeton(devis, request.data, request.user)
        if charge is not None:
            return Response(
                {'code': charge['code'], 'detail': charge['detail'],
                 'updated_at': charge['updated_at'],
                 'updated_by_nom': charge['updated_by_nom'],
                 'par_vous': charge['par_vous']},
                status=status.HTTP_409_CONFLICT)

        corps = request.data
        if isinstance(corps, dict) and 'expected_updated_at' in corps:
            corps = {k: v for k, v in corps.items()
                     if k != 'expected_updated_at'}
            if not corps:
                # CI #1001 (merge group) — le seul jeton optimiste est un corps
                # CONFORME (minProperties 1) : rien à fusionner, l'état courant
                # est rendu (200), jamais un 400 sur un corps publié valide.
                return Response({'etude_params': devis.etude_params or {}})
        if not isinstance(corps, dict) or not corps:
            return Response(
                {'detail': 'Corps invalide : un objet {clé: valeur} non vide '
                           'est attendu.'},
                status=status.HTTP_400_BAD_REQUEST)
        # CI #997 fuzz (24/10) : valeurs libres rangées en jsonb -> nul et
        # demi-substituts Unicode normalisés (DataError 500 sinon).
        from ..utils.corps import nettoyer_json
        corps = nettoyer_json(corps)
        # Fondateur 19/11/2026 — la case « démarrer avec une seule batterie »
        # ne bascule que sur un brouillon ; une bascule relance l'étude C&I.
        from ..domain.depart_une_batterie_ci import phrase_demandee, refus_bascule
        bascule = refus_bascule(devis, corps)
        # T4-X6-004 — la case « Devis final » enregistrée suit la même garde.
        from .devis_pdf import refus_devis_final
        final = refus_devis_final(devis) if corps.get('devis_final') is True else None
        if final:
            return Response({'detail': final, 'field': 'devis_final'},
                            status=status.HTTP_409_CONFLICT)
        if bascule:
            return Response({'detail': bascule, 'field': 'options.phrase_une_batterie'},
                            status=status.HTTP_409_CONFLICT)
        phrase_avant = phrase_demandee(devis.etude_params)
        # QJR518 — l'option recommandée est IMPRIMÉE : sur un envoyé, sa
        # correction est tracée (instantané avant, trace après).
        from ..domain.modifiabilite import (
            debut_de_geste_devis, fin_de_geste_devis)
        avant_geste = debut_de_geste_devis(devis, request.user)
        from ..domain.modifiabilite import (
            noter_contenu_identique, photo_du_contenu,
            rebaser_echeancier_ou_409, ttc_du_devis)
        ttc_avant = ttc_du_devis(devis)
        # D1 — un passe-outre qui ne change rien ne laisse aucune trace.
        photo_avant = photo_du_contenu(devis, request)
        try:
            with transaction.atomic():
                bloc = ecrire(devis, proprietaire=ECRAN, **corps)
                noter_contenu_identique(devis, photo_avant, request)
                # AGNR63 — option/scénario changés : TTC neuf ⇒ re-base ou 409.
                rebaser_echeancier_ou_409(devis, ttc_avant=ttc_avant)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        except TypeError:
            return Response(
                {'detail': "Clé d'étude invalide : les noms de clés doivent "
                           'être des identifiants simples.'},
                status=status.HTTP_400_BAD_REQUEST)
        # Best-effort, comme sur les trois autres chemins d'écriture : une
        # étude qui échoue ne doit JAMAIS annuler une entrée correctement
        # enregistrée.
        from ..conception.recommandation import recommander_l_option_livrable
        from ..services import rafraichir_etudes_du_devis
        try:
            if entrees_du_moteur(corps.keys()) or phrase_demandee(devis.etude_params) != phrase_avant:
                rafraichir_etudes_du_devis(devis)
            # MAJEUR1e — un brouillon rendu à « Auto » reprend la recommandation du serveur (un choix écrit reste).
            recommander_l_option_livrable(devis)
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning(
                "devis_etudes.DevisEtudesActionsMixin.etude_params : erreur ignorée (mode dégradé)", exc_info=True)
        fin_de_geste_devis(devis, request.user, avant=avant_geste,
                           objet='étude')
        # La réponse reste LE BLOC FUSIONNÉ — ce que l'appelant vient de poser,
        # plus ce qui était déjà là. Délibéré : c'est le contrat de cet endpoint
        # (`contract_samples`), et y injecter les blocs dérivés fraîchement
        # recalculés en changerait la forme sans que personne les lise. Ils sont
        # en base, à leur place, pour le moteur PDF.
        # QJR545 — le jeton d'édition (avancé par ``ecrire``) accompagne le
        # bloc : clé ADDITIVE, la forme ``{etude_params}`` est inchangée.
        return Response({'etude_params': bloc, 'updated_at': _jeton(devis)})

    @extend_schema(responses=D.OffresTaillesResponse)
    @action(detail=True, methods=['get'], url_path='offres-tailles',
            permission_classes=[IsResponsableOrAdmin])
    def offres_tailles(self, request, pk=None):
        """LECTURE des trois tailles Éco / Recommandé / Max de ce devis."""
        return Response(self._offres_tailles_reponse(self.get_object()))

    # api-fuzz-full 28/10 (ENF11) : un PATCH SANS corps était « conforme »
    # (``request`` en dict = corps facultatif) puis refusé 400 : obligatoire.
    @extend_schema(request=D.OffreTailleConfigRequest,
                   responses=D.OffresTaillesResponse,
                   extensions={EXTENSION_CORPS_RESSERRE: {
                       'required': ['cle', 'config']}})
    @action(detail=True, methods=['patch'], url_path='offres-tailles/config',
            permission_classes=[IsResponsableOrAdmin])
    def offres_tailles_config(self, request, pk=None):
        """ÉCRITURE de la CONFIGURATION d'UNE taille — elle seule.

        Le sérialiseur refuse en 400 tout nombre dérivé : il n'existe aucun
        chemin par lequel un prix tapé à la main entre dans le stockage. Les
        deux autres tailles ne sont pas touchées, marqueur ``ajuste`` compris.
        Aucune ligne, aucun total, aucun statut du devis ne bouge (règle #4).
        """
        from ..domain.modifiabilite import trace_si_change
        from ..offres_tailles import enregistrer_config
        from ..serializers import OffreTailleEcritureSerializer

        devis = self.get_object()
        # QJR516 — geste ETUDE (configuration d'exploration).
        if _refus_modifiabilite(devis, 'ETUDE', request):
            return _reponse_non_modifiable(devis, 'ETUDE', request=request)
        serializer = OffreTailleEcritureSerializer(
            data=request.data, context={'company': devis.company})
        serializer.is_valid(raise_exception=True)
        with trace_si_change(devis, request):
            enregistrer_config(devis, serializer.validated_data['cle'],
                               serializer.validated_data['config'],
                               utilisateur=request.user)
        return Response(self._offres_tailles_reponse(devis))

    @extend_schema(request=D.OffreTailleCleRequest,
                   responses=D.OffresTaillesResponse)
    @action(detail=True, methods=['post'],
            url_path='offres-tailles/regenerer',
            permission_classes=[IsResponsableOrAdmin])
    def offres_tailles_regenerer(self, request, pk=None):
        """RÉGÉNÈRE UNE taille depuis le moteur — elle seule.

        Retire la configuration du vendeur pour CETTE taille (et donc son
        marqueur « ajustée ») : la dérivation moteur reprend la main. Les deux
        autres tailles restent intouchées, y compris leur propre marqueur.
        """
        from ..domain.modifiabilite import trace_si_change
        from ..offres_tailles import lire_config_stockee, regenerer_taille
        from ..serializers import OffreTailleRegenerationSerializer

        devis = self.get_object()
        # QJR516 — geste ETUDE.
        if _refus_modifiabilite(devis, 'ETUDE', request):
            return _reponse_non_modifiable(devis, 'ETUDE', request=request)
        # QJR545 — verrou optimiste (jeton optionnel).
        refus = _refus_verrou(devis, request)
        if refus is not None:
            return refus
        serializer = OffreTailleRegenerationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # COP2-V3 — geste commercial EXPLICITE : rend la main au
        # dimensionnement (marqueur de composition imposée retiré) — SEULEMENT
        # quand la régénération a lieu (une configuration est stockée pour
        # cette taille ; sinon ``regenerer_taille`` ne fait rien).
        cle = serializer.validated_data['cle']
        with trace_si_change(devis, request):
            if cle in lire_config_stockee(devis):
                from ..domain.composition_imposee import effacer_marqueur
                effacer_marqueur(devis)
            regenerer_taille(devis, cle)
        from ..domain.verrou_devis import toucher
        toucher(devis)
        reponse = self._offres_tailles_reponse(devis)
        reponse['updated_at'] = _jeton(devis)
        return Response(reponse)

    @extend_schema(request=D.OffreTailleAppliquerRequest,
                   responses={200: D.OffresTaillesResponse,
                              409: D.ErreurTailleOuTotal})
    @action(detail=True, methods=['post'],
            url_path='offres-tailles/appliquer',
            permission_classes=[IsResponsableOrAdmin])
    def offres_tailles_appliquer(self, request, pk=None):
        """APPLIQUE la taille « Recommandé » AU DEVIS (lignes, totaux, études).

        LA DIFFÉRENCE AVEC ``offres-tailles/config``, ET C'EST TOUT LE SUJET.
        Le PATCH écrit une CONFIGURATION d'exploration : la carte change, le
        devis officiel ne bouge pas. Ce POST-ci fait l'inverse — il RECOMPOSE
        le devis lui-même sur la configuration ajustée de « Recommandé », par
        ``sync_devis_from_layout`` (l'unique machinerie de recomposition), si
        bien que le PDF, les totaux et la page client changent réellement.

        Le STATUT n'est jamais écrit (règle #4) : c'est la garde de
        ``sync_devis_from_layout`` qui décide, et un refus revient en 409
        (CI #997 fuzz : refus d'ÉTAT, plus 400) avec son motif EN FRANÇAIS
        (``revision_possible`` dit si « Réviser » est la bonne suite). Éco et
        Max ne sont pas publiées : ce sont des explorations (400). Une longueur
        de câble inhabituelle : 409 ``apercu_a_confirmer`` avec les deux totaux,
        puis le même appel avec ``total_confirme``.
        """
        from ..domain.cable_dc import ApercuAConfirmer
        from ..offres_tailles import ApplicationImpossible, appliquer_au_devis
        from ..utils.corps import valider_corps

        devis = self.get_object()
        corps = valider_corps(request, D.OffreTailleAppliquerRequest)
        # QJR545 — verrou optimiste (jeton optionnel).
        refus = _refus_verrou(devis, request)
        if refus is not None:
            return refus
        # Passe-outre du directeur (vague 2, 03/12/2026) — le gel par statut
        # du geste TAILLE (devis ACTIF accepté, refusé ou expiré) est la règle
        # de l'équipe : le Directeur le franchit (en-tête) et la taille suit
        # son chemin normal (``appliquer_au_devis`` et sa resynchro relisent
        # le passe-outre accordé). Sans en-tête, la réponse d'hier : même 409
        # ``{detail, revision_possible}``, marqué pour le seul Directeur.
        from ..domain.modifiabilite import (
            TAILLE, marquer_refus_edition, passe_outre_edition, verdict)
        garde = verdict(devis, TAILLE)
        if not garde['modifiable'] and not passe_outre_edition(
                devis, TAILLE, request):
            corps = {'detail': garde['raison_non_modifiable'] + '.',
                     'revision_possible': bool(garde['revision_possible'])}
            marque = marquer_refus_edition(dict(corps), devis, request)
            if 'passe_outre' in marque:
                corps['passe_outre'] = marque['passe_outre']
                corps['passe_outre_effet'] = marque.get(
                    'passe_outre_effet', '')
            return Response(corps, status=status.HTTP_409_CONFLICT)
        from ..domain.modifiabilite import (
            rebaser_echeancier_ou_409, ttc_du_devis)
        ttc_avant = ttc_du_devis(devis)
        try:
            with transaction.atomic():
                # COP2-V3 — geste EXPLICITE : le marqueur de composition
                # imposée est retiré AVANT la recomposition, sous la même
                # transaction (un refus le rétablit).
                from ..domain.composition_imposee import effacer_marqueur
                effacer_marqueur(devis)
                resume = appliquer_au_devis(devis, corps['cle'],
                                            utilisateur=request.user,
                                            total_confirme=corps.get('total_confirme'))
                # AGNR63 — lignes recomposées : re-base ou 409 (rollback).
                rebaser_echeancier_ou_409(devis, ttc_avant=ttc_avant)
        except ApercuAConfirmer as attente:
            return Response(attente.corps, status=status.HTTP_409_CONFLICT)
        except ApplicationImpossible as erreur:
            # PAS de ``ValidationError`` ICI, ET C'EST DÉLIBÉRÉ. DRF passe le
            # detail d'une ``ValidationError`` par ``_get_error_details``, qui
            # transforme TOUTE feuille en ``ErrorDetail`` (une chaîne) et
            # enveloppe les scalaires dans une liste : ``revision_possible``
            # partait donc en ``["True"]`` sur le fil. L'écran teste un BOOLÉEN
            # pour choisir entre « Réviser » et un refus sec — une chaîne
            # « True » et une chaîne « False » sont toutes deux vraies en JS,
            # et le bouton « Réviser » se serait affiché sur un devis clos.
            return Response(
                {'detail': erreur.detail,
                 'revision_possible': bool(erreur.revision_possible)},
                status=status.HTTP_409_CONFLICT)
        from ..domain.verrou_devis import toucher
        toucher(devis)
        devis.refresh_from_db()
        reponse = self._offres_tailles_reponse(devis)
        reponse['applique'] = resume
        reponse['updated_at'] = _jeton(devis)
        return Response(reponse)


# ── ADEV148 (D-ACAL-97, Q2 du 23/11) — « Mettre à jour » un brouillon retouché ─

class _GardeReprendreLeLead(IsResponsableOrAdmin):
    """Relecture E4 M4 — LA garde de « Reprendre les valeurs du lead »
    (``DevisViewSet.reappliquer_lead``) : aucun rôle n'est élargi."""
    message = ("Votre rôle ne permet pas de mettre à jour un devis sur la conception du lead : "
               "demandez-le à un responsable.")


_MAJ_NOTES = inline_serializer('DevisMiseAJourConceptionNote', {
    'champ': serializers.CharField(), 'raison': serializers.CharField()}, many=True)
_MAJ_ERREUR = inline_serializer('DevisMiseAJourConceptionErreur', {
    'detail': serializers.CharField(), 'code': serializers.CharField(required=False)})


@extend_schema(
    request=D.TotalConfirmeRequest,
    responses={200: inline_serializer('DevisMiseAJourConceptionResponse', {
                   'devis_id': serializers.IntegerField(),
                   'appliquees': serializers.ListField(child=serializers.CharField()),
                   'non_appliquees': _MAJ_NOTES}),
               403: _MAJ_ERREUR, 404: _MAJ_ERREUR, 409: D.ErreurFigeOuTotal},
    summary='ADEV148 — réaligner un brouillon sur la conception courante de son lead',
    description=("Brouillon actif seulement (envoyé, accepté… : 409 « Réviser le devis »). Les quantités "
                 "saisies à la main restent et sont nommées. Une longueur de câble inhabituelle : 409 "
                 "« apercu_a_confirmer » avec les deux totaux, puis le même appel avec « total_confirme ». "
                 "Forme : apps/ventes/contract_samples/"
                 "conception_lead.json (clé « mettre_a_jour_conception »). 404 hors société ou hors portée."))
@api_view(['POST'])
@permission_classes([IsAnyRole, HasPermissionOrLegacy('crm_voir'), _GardeReprendreLeLead])
def mettre_a_jour_conception(request, devis_id):
    """Portée des routes de la conception (``crm_voir`` + ``leads_visibles``) :
    le devis d'un lead que l'appelant ne voit pas répond 404, avant tout ; la
    garde de rôle est celle de « Reprendre les valeurs du lead »."""
    from apps.crm.selectors import leads_visibles

    from ..conception.brouillons import MiseAJourRefusee, appliquer_a_la_demande
    from ..domain.cable_dc import ApercuAConfirmer
    from ..models import Devis
    from ..utils.corps import valider_corps

    company = getattr(request.user, 'company', None)
    devis = Devis.objects.filter(company=company, pk=devis_id).first() if company is not None else None
    if devis is None or not devis.lead_id or not leads_visibles(request.user, company).filter(
            pk=devis.lead_id).exists():
        return Response({'detail': 'Devis introuvable.'}, status=404)
    corps = valider_corps(request, D.TotalConfirmeRequest)
    try:
        with transaction.atomic():
            resultat = appliquer_a_la_demande(devis, request.user, total_confirme=corps.get('total_confirme'))
    except ApercuAConfirmer as attente:
        corps = attente.corps
        return Response({'detail': corps['detail'], 'code': corps['code'],
                         'ancien_total_ttc': corps['ancien_total_ttc'],
                         'nouveau_total_ttc': corps['nouveau_total_ttc']}, status=409)
    except MiseAJourRefusee as exc:
        return Response({'detail': str(exc), 'code': 'reviser_le_devis'}, status=409)
    return Response(resultat)


# Une vue-fonction relève du module ``rest_framework`` pour ``module_de_la_vue`` :
# sans ce module explicite, ``IsResponsableOrAdmin`` refuserait tout rôle fin non
# administrateur (ASEC11). Même module que ``DevisViewSet`` : ``ventes``.
mettre_a_jour_conception.cls.permission_module = 'ventes'
