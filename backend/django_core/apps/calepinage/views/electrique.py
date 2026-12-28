"""Les sous-ressources ÉLECTRIQUES du calepinage — CAL125 (+ CAL128).

UNE SEULE FORME D'URL (CAL233) : ces vues ne sont PAS une nouvelle famille
d'URL. Elles sont un MIXIN d'``@action`` monté sur le viewset pivot, donc
servies sous ``/api/django/calepinage/calepinages/<pk>/…`` comme tout le reste
de l'objet métier. Le mixin existe pour que la lane électrique n'écrive pas
dans le fichier du viewset (lanes réellement file-disjointes) — pas pour
ouvrir une seconde porte.

CE QUE CHAQUE ACTION GARANTIT
-----------------------------
* la SOCIÉTÉ vient du serveur : ``get_object()`` est borné par le queryset du
  viewset (``CompanyScopedModelViewSet``), donc un calepinage d'une autre
  société est INTROUVABLE (404) et jamais « interdit » ;
* chaque action déclare SA garde (``PeutVoirCalepinage`` /
  ``PeutGererCalepinage``) — le cliquet ``core.tests.test_action_permissions``
  refuse une action gardée seulement au niveau classe ;
* un refus métier est rendu 400 EN NOMMANT le champ fautif (règle fondateur du
  08/09/2026 : jamais un « non enregistré » générique) ;
* AUCUN prix, AUCUN ``prix_achat`` : le résultat électrique ne publie que des
  grandeurs électriques et des quantités.
"""
from __future__ import annotations

from rest_framework import status
from drf_spectacular.utils import (
    OpenApiParameter, OpenApiResponse, extend_schema, inline_serializer)
from rest_framework import serializers as drf_serializers
from drf_spectacular.types import OpenApiTypes
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
from core.parseurs import PARSEURS_JSON

from ..permissions import (
    CAL_VOIR, PeutApprouverCalepinage, PeutGererCalepinage, PeutLireOuEcrireCalepinage, PeutVoirCalepinage,
)
from ..champs_entree import corps_entree_resserre, refuser_caractere_interdit
from ..serializers import forme_du_contrat, forme_reponse
from ..services.arbitrage_devis import signaler_ecart_devis
from ..services.archivage import est_archive
from ..services.autoconsommation import sans_code_de_regle
from ..services.ecart_devis import avec_batterie_du_devis
from ..services.electrique import (
    CLE_PUBLICATION, EntreeInvalide, TemperaturesInvalides, enregistrer_entree,
    entree_electrique_servie, entree_stockee, evaluation_electrique,
    resultat_calepinage, verdict_publiable, _valider_produits_designes,
)
from ..services.equipements import lecture_sans_relance
from ..services.fraicheur import avec_nature
from ..services.layout import DocumentModifie
from ..services.lecture_liste import ranger_jugement
from ..services.pret_a_envoyer import points_a_regler
from ..services.protections import DecisionInvalide
from ..services.rapport.champs_lisibles import avec_motifs_lisibles
from ..services.suppositions import (
    avec_consommation_a_renseigner, avec_part_de_la_consommation, avec_phrases_justes)
from ..services.terre import TerreInvalide
from ..services.verrou import est_verrouille

__all__ = ['ElectriqueActionsMixin']

#: ACAL150 — les refus qui DOIVENT rester des 400 nommés (jamais un 500) :
#: températures, décision de check-list, décision de terre. La lecture du
#: résultat les tolère déjà ; la vue les attrape quand même, par sûreté.
_REFUS_DE_LECTURE = (TemperaturesInvalides, DecisionInvalide, TerreInvalide)


def _lisible(servi):
    """Ce que l'écran lit : la part des énergies servies, les motifs en clair, aucun code de règle."""
    return sans_code_de_regle(avec_motifs_lisibles(avec_part_de_la_consommation(servi)))


def lecture_seule(vue, request, calepinage):
    """Lot 69 — vrai quand CE compte ne peut que LIRE ce dossier : archivé, figé par son devis (accepté, refusé,
    expiré ou remplacé), ou droit de lire sans celui de modifier. Une lecture ne lance et n'écrit alors rien."""
    return (est_archive(calepinage) or not PeutGererCalepinage().has_permission(request, vue)
            or est_verrouille(calepinage))


def _bornes_temperature():
    """``{champ: {min_value, max_value}}`` — la plage du calcul complet, non recopiée."""
    formes = corps_entree_resserre()['properties']
    return {champ: {'min_value': formes[champ]['minimum'],
                    'max_value': formes[champ]['maximum']}
            for champ in ('temperature_min_c', 'temperature_max_c')}


_BORNES_TEMPERATURE = _bornes_temperature()

_FORME_RESULTAT = forme_du_contrat(
    'CalepinageResultatServi', 'calepinage_resultat.json')


def _avec_refus_de_conception(servi, calepinage):
    """Lot 42 (R42-1) — ``conception_refusee`` posée sur le résultat servi : l'état PERSISTANT de la
    conception courante (``null`` ou ``{champ, motif}``), relu à chaque ouverture de la page."""
    from ..services.devis_retenu import refus_de_la_conception

    servi['conception_refusee'] = refus_de_la_conception(calepinage)
    return servi


def _avec_note_interne(servi, porteur):
    """D-ACAL-316 (reprise) — ``note_interne``, absente sans objet : le résultat gardé d'un devis non brouillon (ou
    remplacé) dont la chaleur n'est pas comptée. Posée à l'écran seul (les documents impriment les avertissements)."""
    from ..services.etapes.thermique import note_chaleur_gardee

    note = '' if servi.get('simulation_perimee') else note_chaleur_gardee(porteur)
    return dict(servi, note_interne=note) if note else servi


def _sans_ecart_du_devis(servi, requete):
    """D-ACAL-106 — la phrase d'écart du devis lié porte des montants du devis : sans le droit de lire les devis
    (``lit_les_devis``), la clé ``ecart`` n'est pas servie (absente, comme quand il n'y a rien à dire)."""
    from ..services.devis import lit_les_devis

    conception = servi.get('conception') or {}
    lie = conception.get('devis_lie') or {}
    if 'ecart' not in lie or lit_les_devis(getattr(requete, 'user', None)):
        return servi
    sans = {cle: valeur for cle, valeur in lie.items() if cle != 'ecart'}
    return dict(servi, conception=dict(conception, devis_lie=sans))


class ElectriqueActionsMixin:
    """Les ``@action`` électriques du viewset pivot, et SA règle de lecture (lot 69) : aucune route de lecture
    ne met un calcul en file pour qui ne peut que lire (:func:`lecture_seule`)."""

    #: Les actions en POST qui ne font que lire (le corps porte un dessin à chaud).
    LECTURES_EN_POST = ('evaluer_electrique',)
    #: Le dossier que la route a lu, posé par :meth:`get_object`.
    _dossier_lu = None

    def dispatch(self, request, *args, **kwargs):
        with lecture_sans_relance(self._relance_refusee):
            return super().dispatch(request, *args, **kwargs)

    def get_object(self):
        self._dossier_lu = super().get_object()
        return self._dossier_lu

    def _relance_refusee(self, *, lead_id=None, calepinage_id=None):
        """Lot 69 — vrai quand la relance qui allait partir vient d'une lecture en lecture seule : du dossier de la
        route, ou de celui du porteur (``du-lead``, dossiers comparés). Une écriture relance toujours."""
        if self.request.method not in SAFE_METHODS and self.action not in self.LECTURES_EN_POST:
            return False
        lu = self._dossier_lu
        if lu is not None and lecture_seule(self, self.request, lu):
            return True
        if lu is None and not PeutGererCalepinage().has_permission(self.request, self):
            return True
        if lu is not None and (lu.pk == calepinage_id or (lead_id and lu.lead_id == lead_id)):
            return False
        from ..selectors import calepinage_ouvert_du_lead

        vise = calepinage_ouvert_du_lead(self.request.user.company, lead_id)
        return vise is not None and lecture_seule(self, self.request, vise)

    @extend_schema(
        parameters=[OpenApiParameter(
            'variante', OpenApiTypes.INT, required=False,
            description='Variante du même calepinage à évaluer.')],
        responses={200: _FORME_RESULTAT, 409: OpenApiResponse(
            description='La variante demandée n\'a pas de conception.')})
    @action(detail=True, methods=['get'], url_path='resultat',
            permission_classes=[PeutVoirCalepinage])
    def resultat(self, request, pk=None):
        """CAL125 — le ``resultat`` du calepinage, affectation comprise.

        Forme EXACTE du contrat committé
        ``contract_samples/calepinage_resultat.json`` (CAL244, publié seul sur
        ``main`` AVANT cette tâche — PACT10) : toutes les clés sont toujours
        présentes, et ce qui n'a pas été calculé vaut ``null`` (jamais ``0``).

        ``electrique.affectation`` donne, module par module, sa chaîne ET son
        entrée MPPT : c'est la table que l'écran teinte (CAL126). Sans elle,
        l'écran recalculerait une partition — donc une AUTRE partition que
        celle qui a été dimensionnée.

        Lecture : aucun statut n'est touché. Le verdict servi (R104-3, ``production_nature``) est rangé tel quel
        pour que la liste le répète (``lecture_liste.ranger_jugement``), jamais en lecture seule.
        """
        from .. import selectors

        calepinage = self.get_object()
        # ACAL172 — ``?variante=<id>`` : le résultat (verdict électrique
        # compris) calculé sur le ``roof_layout`` de CETTE variante du même
        # calepinage ; rien n'est écrit. Variante étrangère ⇒ 404.
        variante = None
        brut = request.query_params.get('variante')
        if brut is not None:
            if not str(brut).strip():
                # Publié entier : le vide (``?variante=``) n'en est pas un,
                # il n'est plus lu comme « pas de variante ».
                return Response(
                    {'variante': "« variante » attend l'identifiant "
                                 'numérique de la variante.'},
                    status=status.HTTP_400_BAD_REQUEST)
            variante = (selectors.variantes(calepinage).filter(pk=brut).first()
                        if brut.isascii() and brut.isdigit()
                        and len(brut) < 19 else None)
            if variante is None:
                return Response({'variante': 'Variante introuvable.'},
                                status=status.HTTP_404_NOT_FOUND)
            if not isinstance(variante.roof_layout, dict) \
                    or not variante.roof_layout:
                # Lot 2 critique #17 — jamais le résultat du calepinage sous
                # l'étiquette d'une variante sans conception.
                return Response(
                    {'variante': "La variante n'a pas de conception : "
                                 "dessinez-la avant de l'évaluer."},
                    status=status.HTTP_409_CONFLICT)  # ENF11 : état stocké
        try:
            # Le devis lié et ses lignes, lus une fois pour tout le résultat (comme ``selectors.resultat_servi``).
            with selectors.lignes_lues_une_fois():
                if variante is None:
                    servi = avec_nature(resultat_calepinage(calepinage), calepinage)
                    if not lecture_seule(self, request, calepinage):  # ACAL2173 — un lecteur n'écrit rien
                        ranger_jugement(calepinage, servi)
                    servi = avec_consommation_a_renseigner(avec_batterie_du_devis(servi, calepinage), calepinage)
                    servi = avec_phrases_justes(servi, calepinage)  # à la LECTURE : l'empreinte ne bouge pas
                    return Response(_sans_ecart_du_devis(_avec_note_interne(_avec_refus_de_conception(
                        _lisible(servi), calepinage), calepinage), request))
                # Lot 2 critique #17 — la simulation servie est celle de LA
                # variante (ACAL112 l'écrit sur ``variante.resultat``).
                servi = avec_nature(resultat_calepinage(
                    calepinage, layout=variante.roof_layout,
                    porteur_simulation=variante), variante)
                servi = avec_consommation_a_renseigner(avec_batterie_du_devis(servi, calepinage), calepinage)
                servi = dict(avec_phrases_justes(servi, calepinage, variante.roof_layout))
            servi['variante'] = {'id': variante.pk, 'nom': variante.nom}
            return Response(_sans_ecart_du_devis(_avec_note_interne(_avec_refus_de_conception(
                _lisible(servi), calepinage), variante), request))
        except _REFUS_DE_LECTURE as refus:
            return Response({refus.champ or 'temperatures': str(refus)},
                            status=status.HTTP_400_BAD_REQUEST)

    @extend_schema(methods=['GET'], responses=forme_du_contrat(
        'CalepinageEntreeElectrique', 'calepinage_entree_electrique.json'))
    @extend_schema(
        methods=['POST'],
        parameters=[OpenApiParameter(
            'If-Match', OpenApiTypes.STR, OpenApiParameter.HEADER, required=False,
            description="R105-7 — « empreinte » lue avec les saisies (GET) : périmée, 409 et rien n'est écrit ; "
                        "absente, l'écriture est acceptée sans comparaison (client d'avant le jeton).")],
        request=inline_serializer('CalepinageEntreeElectriqueCorps', {
            'derogations': drf_serializers.JSONField(required=False)}),
        # ERR-ENF11-FUZZ-CALEPINAGE - ``enregistrer_entree`` refuse (400) toute
        # cle hors ``CHAMPS_ENTREE`` ; chaque champ est publie avec la forme
        # que le service accepte (``champs_entree.py``).
        extensions={EXTENSION_CORPS_RESSERRE: corps_entree_resserre()},
        responses=_FORME_RESULTAT)
    @action(detail=True, methods=['get', 'post'], url_path='entree-electrique',
            permission_classes=[PeutLireOuEcrireCalepinage])
    def entree_electrique(self, request, pk=None):
        """CAL125 — enregistre l'ENTRÉE du calcul électrique, puis republie.

        ACAL56 — ``GET`` relit l'entrée STOCKÉE clé par clé, avec le matériel
        RÉSOLU et sa provenance (désignation explicite, sinon lignes du devis
        lié — D-ACAL-10), les rôles absents et les candidats du catalogue de
        la société (contrat ``calepinage_entree_electrique.json``). Lecture
        PURE, garde de LECTURE ; ``POST`` reste gardé en écriture.

        Le matériel est DÉSIGNÉ (identifiants produit, résolus par le
        sélecteur du stock et bornés société) ou, à défaut, celui du devis
        lié ; les longueurs et les températures sont SAISIES : rien n'est
        tiré d'un catalogue « par défaut ». La réponse du ``POST`` est le
        ``resultat`` recalculé — l'appelant n'a pas à enchaîner un second
        appel.

        CALX215 — ``derogations`` (``[{code, motif}]``) passe outre des
        ALERTES nommées par leur code : l'AUTEUR est l'utilisateur de la
        requête (jamais un nom envoyé dans le corps) et l'instant est posé
        par le serveur.

        R105-7 — ``If-Match`` (``empreinte`` du ``GET``) : une écriture partie
        de saisies périmées est refusée (409 ``document_modifie``).
        """
        from .calepinages import _jeton_if_match

        calepinage = self.get_object()
        if request.method.lower() == 'get':
            return Response(entree_electrique_servie(
                calepinage, entree_stockee(calepinage)))
        corps = request.data if isinstance(request.data, dict) else {}
        if corps.get('derogations') and not PeutApprouverCalepinage() \
                .has_permission(request, self):
            # ACAL283 / D-ACAL-9 — toute dérogation électrique exige
            # ``calepinage_approuver`` ; refus NOMMÉ, rien n'est écrit. La
            # phrase dit le droit en mots, jamais le nom de la permission.
            return Response(
                {'derogations': "Passer outre une alerte électrique exige le "
                                "droit d’approuver un calepinage : demandez à "
                                "un approbateur de poser la dérogation."},
                status=status.HTTP_403_FORBIDDEN)
        refuser_caractere_interdit(corps)  # 409 : inexprimable au schéma
        try:
            enregistrer_entree(calepinage, corps, user=request.user, empreinte=_jeton_if_match(request))
            servi = avec_phrases_justes(resultat_calepinage(calepinage), calepinage)
            return Response(_sans_ecart_du_devis(
                _lisible(servi), request))
        except DocumentModifie as conflit:
            return Response(conflit.corps(), status=status.HTTP_409_CONFLICT)
        except (EntreeInvalide, *_REFUS_DE_LECTURE) as refus:
            introuvable = getattr(refus, 'introuvable', False)
            return Response(getattr(refus, 'refus', None) or {refus.champ or 'entree_electrique': str(refus)},
                            status=(status.HTTP_404_NOT_FOUND if introuvable
                                    else status.HTTP_409_CONFLICT  # ENF11 : règle de paire
                                    if getattr(refus, 'etat', False)
                                    else status.HTTP_400_BAD_REQUEST))

    @extend_schema(responses=forme_du_contrat(
        'CalepinageConfigurationsOnduleur',
        'calepinage_configurations_onduleur.json'))
    @action(detail=True, methods=['get'], url_path='configurations-onduleur',
            permission_classes=[PeutVoirCalepinage])
    def configurations_onduleur(self, request, pk=None):
        """ACAL616 — l'onduleur retenu et ses deux voisins, évalués à chaud.

        Lecture PURE, catalogue borné société, aucun prix (ACAL614)."""
        from ..services.configurations_onduleur import configurations_onduleur
        return Response(configurations_onduleur(self.get_object()))

    @extend_schema(request=inline_serializer(
        'CalepinageControleChaineCorps', {
            # Bornes publiées = celles que le service refuse en 400 (ENF11) :
            # identifiant de clé primaire, plage de température du calcul complet.
            'module_produit': drf_serializers.IntegerField(
                min_value=1, max_value=2147483647),
            'onduleur_produit': drf_serializers.IntegerField(
                min_value=1, max_value=2147483647),
            'nombre_modules': drf_serializers.IntegerField(min_value=1),
            'temperature_min_c': drf_serializers.FloatField(
                **_BORNES_TEMPERATURE['temperature_min_c']),
            # ACAL1545 — facultative : absente, le repli du noyau (70 °C).
            'temperature_max_c': drf_serializers.FloatField(
                required=False, allow_null=True,
                **_BORNES_TEMPERATURE['temperature_max_c']),
        }), responses=forme_du_contrat(
            'CalepinageControleChaine', 'calepinage_controle_chaine.json'))
    @action(detail=False, methods=['post'], url_path='controle-chaine',
            permission_classes=[PeutVoirCalepinage],
            PERMISSIONS_ECRITURE_PAR_ACTION={'controle_chaine': CAL_VOIR},  # lot 69 : lire suffit, rien n'est écrit
            parser_classes=PARSEURS_JSON)  # api-fuzz #1523 : entiers = JSON
    def controle_chaine(self, request):
        """ACAL627 — le verdict d'UNE chaîne sans dessin ; rien n'est écrit.

        Fiches lues dans le stock de la société de l'utilisateur ; un produit
        d'une autre société répond comme un produit absent (404 nommé)."""
        from ..services.controle_chaine import ControleInvalide, controle_chaine
        try:
            return Response(controle_chaine(
                getattr(request.user, 'company', None), request.data))
        except ControleInvalide as refus:
            return Response({refus.champ: str(refus)}, status=(
                status.HTTP_404_NOT_FOUND if refus.introuvable
                else status.HTTP_409_CONFLICT if refus.etat  # ENF11 : règle de paire
                else status.HTTP_400_BAD_REQUEST))

    @extend_schema(request=inline_serializer(
        'CalepinageImportAffectationCorps', {
            'csv': drf_serializers.CharField()}),
        responses=forme_du_contrat('CalepinageImportAffectation',
                                   'calepinage_import_affectation.json'))
    @action(detail=True, methods=['post'], url_path='importer-affectation',
            permission_classes=[PeutVoirCalepinage])
    def importer_affectation(self, request, pk=None):
        """ACAL630 — un plan de chaînes CSV VERDICTÉ, jamais enregistré.

        Chaque refus nomme sa ligne de fichier ; la validation reste
        l'enregistrement de l'entrée électrique (garde en LECTURE)."""
        from ..services.import_affectation import importer_affectation
        calepinage = self.get_object()
        texte = request.data.get('csv') if isinstance(
            request.data, dict) else None
        if not isinstance(texte, str):
            return Response({'csv': "« csv » attend le texte du fichier "
                                    "(séparateur « ; »)."},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(importer_affectation(calepinage, texte))
        except _REFUS_DE_LECTURE as refus:
            return Response({refus.champ or 'temperatures': str(refus)},
                            status=status.HTTP_400_BAD_REQUEST)

    @extend_schema(request=inline_serializer(
        'CalepinageEvaluerElectriqueRequete', {
            'layout': drf_serializers.DictField(required=False),
            'entree_electrique': drf_serializers.DictField(required=False),
        }),
        responses=forme_reponse(
            'CalepinageEvaluationElectrique', 'verdict', 'publiable',
            'bloquants', 'alertes', 'manquantes', 'regle_mppt',
            'regle_chaine', 'temperatures', 'chaines', 'onduleurs_suggeres', 'boucles_dc',
            'modules_sous_seuil', 'publication'))
    # Lot 69 — un calcul qui n'enregistre rien se lit comme le détail : droit de LECTURE, dossier archivé compris.
    # Ces deux réglages ne valent que pour CETTE action (attributs posés par ``@action``). En lecture seule, le
    # premier calcul de la conception du lead ne part pas en file (``LECTURES_EN_POST``).
    @action(detail=True, methods=['post'], url_path='evaluer-electrique',
            permission_classes=[PeutVoirCalepinage],
            PERMISSIONS_ECRITURE_PAR_ACTION={'evaluer_electrique': CAL_VOIR},
            ACTIONS_ADMISES_SUR_ARCHIVE=frozenset({'evaluer_electrique'}))
    def evaluer_electrique(self, request, pk=None):
        """CAL128 — le verdict onduleur À CHAUD, pendant la conception.

        L'atelier l'appelle après anti-rebond avec le dessin EN COURS
        (``layout`` dans le corps) : l'utilisateur est averti PENDANT qu'il
        dessine, pas au moment de chiffrer. Rien n'est écrit — ni conception,
        ni statut, ni résultat : c'est une évaluation, pas un enregistrement
        (d'où la garde en LECTURE).

        Le message NOMME la contrainte (Isc / MPPT / V_max), le pan et la
        chaîne fautifs. Une fiche technique incomplète rend
        ``verdict: 'indetermine'`` et AUCUN bloquant : le silence, jamais un
        faux vert.

        CALX248 — la clé ``publication`` porte le verdict PUBLIABLE complet
        (``{publiable, motifs}``) : norme omise, raccordement, équilibrage,
        terre et tronçons non calculables, tout ce qui empêche de publier au
        MÊME endroit. Il se prononce sur la conception ENREGISTRÉE — on
        publie ce qui est enregistré, pas ce qui est en cours de dessin — et
        il est donc omis quand l'appel porte un dessin à chaud.
        """
        calepinage = self.get_object()
        corps = request.data if isinstance(request.data, dict) else {}
        layout = corps.get('layout')
        if layout is not None and not isinstance(layout, dict):
            return Response(
                {'layout': "La conception envoyée doit être un objet "
                           "(reçu : %s)." % type(layout).__name__},
                status=status.HTTP_400_BAD_REQUEST)
        entree = corps.get('entree_electrique')
        if entree is not None and not isinstance(entree, dict):
            return Response(
                {'entree_electrique': "L'entrée électrique doit être un "
                                      "objet."},
                status=status.HTTP_400_BAD_REQUEST)
        try:
            if entree:
                # ACAL615 — un produit désigné à chaud est validé comme à
                # l'enregistrement (borné société, 404 nommé, jamais un 500).
                _valider_produits_designes(calepinage, entree)
            evaluation = evaluation_electrique(
                calepinage, entree=entree, layout=layout)
            # La clé est TOUJOURS présente : ``None`` quand l'appel porte un
            # dessin ou une entrée à chaud, pour que l'écran n'ait jamais à
            # deviner si elle manque ou si elle est vide.
            # ACAL612 — ``titre`` et ``phrase`` composés par le serveur.
            from ..services.synthese_publication import synthese_de_publication

            publication = (None if (layout is not None or entree is not None)
                           else verdict_publiable(calepinage))
            # ACAL934 / ACAL1937 — UN nombre de points : la racine dit celui de la publication.
            points = points_a_regler(calepinage, publication)
            evaluation[CLE_PUBLICATION] = synthese_de_publication(publication, points)
            # Lot 22 (compte-pose-vivante) — la racine ne sert JAMAIS un autre compte que celui du dossier publié :
            # sans publication (appel à chaud) ou sur un état différent, le compte à chaud (`len(manquantes)`,
            # `len(bloquants)`) n'est pas celui du rail ⇒ `None` (l'écran écrit « À compléter » sans nombre).
            meme_dossier = publication is not None and evaluation.get('etat') == publication['etat']
            evaluation['points'] = points if meme_dossier else None
            # ACAL2178 (D-ACAL-321) — plus de jugement silencieux : un écart avec le devis en brouillon est DIT.
            return Response(signaler_ecart_devis(evaluation, calepinage, entree=entree, layout=layout))
        except (EntreeInvalide, *_REFUS_DE_LECTURE) as refus:
            introuvable = getattr(refus, 'introuvable', False)
            return Response(getattr(refus, 'refus', None) or {refus.champ or 'entree_electrique': str(refus)},
                            status=(status.HTTP_404_NOT_FOUND if introuvable
                                    else status.HTTP_409_CONFLICT  # ENF11 : règle de paire
                                    if getattr(refus, 'etat', False)
                                    else status.HTTP_400_BAD_REQUEST))
