"""CALX244 — le POINT DE RACCORDEMENT, servi en HTTP.

LE CONSTAT
----------
``views/electrique.py`` n'offrait que trois actions (``resultat``,
``entree-electrique``, ``evaluer-electrique``) et ``CHAMPS_ENTREE``
(``services/electrique.py``) n'admet AUCUNE clé de raccordement : un
installateur n'avait nulle part où déclarer sa puissance souscrite, son
régime de branchement, sa limite d'élévation ni le cos φ que son contrat de
raccordement lui impose. Les trois calculs existaient (CALX241-243) —
personne ne pouvait les atteindre.

UNE SEULE FORME D'URL (CAL233) : ``@action`` du viewset pivot, servie sous
``/api/django/calepinage/calepinages/<pk>/raccordement/``, jamais un second
viewset. Le ``GET`` lit, le ``POST`` enregistre la saisie ET REND le
raccordement recalculé — l'appelant n'a aucun second appel à enchaîner.
C'est pourquoi la garde est ``PeutLireOuEcrireCalepinage`` (CAL18) : elle
choisit le code par la MÉTHODE, donc un simple lecteur ne peut pas écrire et
un rédacteur n'est pas fermé en lecture.

OÙ VIT LA SAISIE
-----------------
Dans ``Calepinage.resultat['raccordement_saisie']`` — le ``JSONField`` qui
porte déjà ``sld_edition`` (CALX234) et le reste de ce que le moteur dépose.
Aucune migration, et ``update_fields=['resultat', 'updated_at']`` pour qu'une
saisie de raccordement ne réécrive jamais une conception.

CE QUI EST ENREGISTRÉ EST CE QUI EST REPUBLIÉ : la saisie persistée est le
bloc ``saisie`` NORMALISÉ que ``services/raccordement.py::bloc_raccordement``
vient de valider. Une valeur illisible n'entre donc jamais en base, et le
refus NOMME son champ (``source_limite``, ``phases``…, noms NUS du
contrat CALX205) pour que l'écran pose le message SOUS lui (règle fondateur
du 08/09/2026).

CE QUE CETTE VUE NE FAIT PAS
-----------------------------
Elle ne calcule rien : la conception, les tronçons et les réglages société
sont LUS (lecture seule), puis passés à la fonction pure qui assemble le
contrat CALX205. Aucun seuil n'est posé ici, aucun barème marocain n'est
supposé, aucun montant n'est publié (D-CALX 5).

La société vient TOUJOURS du serveur : ``get_object()`` est borné par le
queryset du viewset, donc un calepinage d'une autre société est INTROUVABLE
(404), jamais « interdit ».
"""
from __future__ import annotations

from drf_spectacular.extensions import OpenApiSerializerFieldExtension
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response

from core.champs_stricts import ChaineStricte
from core.parseurs import PARSEURS_JSON

from ..permissions import PeutLireOuEcrireCalepinage
from ..serializers import forme_du_contrat
from ..services.raccordement import (  # ACAL155 : clé + lecture uniques
    CLE_SAISIE, PREFIXE_CHAMP, RaccordementInvalide, SAISIE_MAXIMUM,
    bloc_raccordement,
    proposition_du_lead, puissances_du_site, saisie_du_calepinage,
)
from ..services.comparaison import en_une_lecture
from ..services.layout import DocumentModifie
from ..services.resultat import empreinte_entree, exiger_empreinte, modifier_resultat
from .calepinages import CalepinageViewSet, _jeton_if_match

__all__ = ['raccordement', 'CLE_SAISIE', 'champ_du_refus']


def champ_du_refus(champ):
    """Le nom de champ PUBLIÉ par un refus 400.

    Le service qualifie son champ (``raccordement.source_limite``) pour qu'un
    appelant interne sache de quel formulaire il parle ; le contrat CALX205,
    lui, fige les deux refus sur le nom NU du champ de provenance
    (``refus_limite_sans_source`` porte ``source_limite``, et sa garde exige
    « ce champ, et lui seul »). La porte HTTP publie donc le nom nu : c'est
    lui que l'écran cherche pour poser le message SOUS le bon champ.
    """
    nom = (champ or '').strip()
    if nom.startswith(PREFIXE_CHAMP):
        nom = nom[len(PREFIXE_CHAMP):]
    return nom or 'raccordement'


def _persister(calepinage, saisie, empreinte=None):
    """Écrit la saisie NORMALISÉE, sans toucher au reste de ``resultat``.

    ACAL57 — par l'écrivain unique : relecture sous verrou au moment
    d'écrire, jamais l'instantané lu au début de la requête. Le jeton
    ``empreinte`` est comparé à la saisie relue sous ce verrou (R105-7).
    """
    def _poser(resultat):
        exiger_empreinte(resultat.get(CLE_SAISIE), empreinte)
        resultat[CLE_SAISIE] = saisie

    modifier_resultat(calepinage, _poser)
    return saisie


def _avec_empreinte(calepinage, bloc):
    """Le bloc et son jeton : l'empreinte de la saisie STOCKÉE, à renvoyer dans ``If-Match``."""
    return dict(bloc, empreinte=empreinte_entree((calepinage.resultat or {}).get(CLE_SAISIE)))


@en_une_lecture
def _bloc_du_calepinage(calepinage, saisie):
    """Les trois lectures du serveur, puis la fonction PURE qui assemble.

    Les tronçons viennent de ``services/troncons.py`` (leur ``ib_a`` est le
    seul courant lu) et les réglages de la section société
    « electrique_societe » du registre : aucun seuil n'est écrit ici.
    """
    from ..services.electrique import (
        _phases_du_raccordement, conception_du_calepinage, parametres_societe,
    )
    from ..services.parametres_cles import SECTION_ELECTRIQUE_SOCIETE
    from ..services.troncons import troncons_du_calepinage

    conception, _materiel, _donnees, _document = conception_du_calepinage(
        calepinage)
    troncons = troncons_du_calepinage(calepinage).get('troncons') or []
    reglages = (parametres_societe(calepinage)
                .get(SECTION_ELECTRIQUE_SOCIETE) or {})
    # ACAL782 — le régime 82-21 lit les puissances du site et le mode hors
    # réseau déclaré ; le seuil vit dans le noyau, jamais ici.
    dc_kwc, ac_kw = puissances_du_site(conception)
    # ACAL783 — l'injection simulée FRAÎCHE (``null`` si absente/périmée)
    # face au plafond légal lu de ventes (selector).
    from apps.ventes.selectors_calepinage import plafond_injection_loi_8221

    from .. import selectors
    servi = selectors.resultat_servi(calepinage) or {}
    # ACAL1512 — les phases de « Saisies électriques » complètent la saisie
    # comme pour ``evaluer-electrique`` (même règle, ACAL687).
    completee = _phases_du_raccordement(saisie, _donnees)
    # ACAL157 — la proposition du LEAD voyage à côté de la saisie, jamais
    # dedans : elle ne devient saisie que par un POST explicite.
    return _sans_recopie(saisie, completee, bloc_raccordement(
        conception, completee, troncons, reglages,
        proposition_lead=proposition_du_lead(calepinage),
        puissance_dc_kwc=dc_kwc, puissance_ac_kw=ac_kw,
        autoconsommation=servi.get('autoconsommation'),
        plafond_legal=plafond_injection_loi_8221(),
        hors_reseau=((_donnees or {}).get('hors_reseau') or {}).get('actif')))


def _sans_recopie(saisie, completee, bloc):
    """ACAL1512 — la phase venue d'ailleurs JUGE (sa source citée sur le
    verdict de régime) mais n'entre jamais dans la saisie de l'écran : ce qui
    est publié, puis enregistré par un POST, reste ce que l'écran a saisi."""
    from ..services.raccordement import CODE_REGIME_PHASES

    source = (completee or {}).get('phases_source')
    if not source:
        return bloc
    verdicts = [dict(v, source=source)
                if v.get('code') == CODE_REGIME_PHASES and v.get('source')
                else v for v in bloc['verdicts']]
    saisie_ecran = (bloc['saisie']
                    if (saisie or {}).get('phases') not in (None, '')
                    else dict(bloc['saisie'], phases=None))
    return dict(bloc, saisie=saisie_ecran, verdicts=verdicts)


class FlottantPositif(serializers.FloatField):
    """ENF11 — nombre STRICTEMENT positif (``_nombre_saisi`` refuse ``<= 0``) :
    publié ``minimum: 0`` + ``exclusiveMinimum`` (DRF ne sait dire que ``>=``)."""


class _FlottantPositifSchema(OpenApiSerializerFieldExtension):
    target_class = 'apps.calepinage.views.raccordement.FlottantPositif'

    def map_serializer_field(self, auto_schema, direction):
        schema = dict(auto_schema._map_serializer_field(
            self.target, direction, bypass_extensions=True))
        schema.update(minimum=0, exclusiveMinimum=True)
        return schema


_FORME_RACCORDEMENT = forme_du_contrat(
    'CalepinageRaccordement', 'calepinage_raccordement.json')


@extend_schema(methods=['GET'], responses=_FORME_RACCORDEMENT)
@extend_schema(
    methods=['POST'],
    request=inline_serializer('CalepinageRaccordementCorps', {
        'puissance_souscrite_kva': FlottantPositif(
            required=False, max_value=SAISIE_MAXIMUM),
        # ENF11 — règle de ``_phases_saisies`` publiée : 1 ou 3 (ou vide).
        'phases': serializers.ChoiceField(choices=[1, 3], required=False,
                                          allow_null=True),
        'tension_nominale_v': FlottantPositif(
            required=False, max_value=SAISIE_MAXIMUM),
        'limite_elevation_pct': FlottantPositif(
            required=False, max_value=SAISIE_MAXIMUM),
        'source_limite': ChaineStricte(required=False),
        'cos_phi_impose': FlottantPositif(
            required=False, max_value=SAISIE_MAXIMUM),
        'source_cos_phi': ChaineStricte(required=False),
        'plafond_injection_kw': serializers.FloatField(
            required=False, min_value=0, max_value=SAISIE_MAXIMUM),
        'plafond_injection_a': serializers.FloatField(
            required=False, min_value=0, max_value=SAISIE_MAXIMUM),
        'plafond_injection_justification': ChaineStricte(
            required=False),
        # ACAL828 — jusqu'à trois plages {debut_h, fin_h, plafond_kw}.
        'plages_plafond_injection': serializers.ListField(
            child=inline_serializer('CalepinagePlagePlafondInjection', {
                'debut_h': serializers.IntegerField(min_value=0, max_value=23),
                'fin_h': serializers.IntegerField(min_value=1, max_value=24),
                'plafond_kw': serializers.FloatField(
                    min_value=0, max_value=SAISIE_MAXIMUM)}),
            required=False, allow_null=True, max_length=3),
        # ACAL829 — le plafond de soutirage (kW) et sa justification.
        'plafond_soutirage_kw': serializers.FloatField(
            required=False, min_value=0, max_value=SAISIE_MAXIMUM),
        'plafond_soutirage_justification': ChaineStricte(
            required=False),
        # ACAL1187/1188 — texte libre du dispositif qui tient le plafond
        # d'injection (``_texte_saisi`` : texte ou ``null``).
        'dispositif_limitation_injection': ChaineStricte(
            required=False, allow_null=True)}),
    responses=_FORME_RACCORDEMENT)
@action(detail=True, methods=['get', 'post'], url_path='raccordement',
        permission_classes=[PeutLireOuEcrireCalepinage],
        # fuzz CI : les plages sont une liste d'objets, un multipart n'en porte que des chaînes
        parser_classes=PARSEURS_JSON)
def raccordement(self, request, pk=None):
    """CALX244 — ``{saisie, calcul, verdicts}`` du point de raccordement.

    ``GET`` republie la saisie enregistrée ; ``POST`` valide, enregistre et
    rend le MÊME document recalculé. Un refus est 400 et NOMME son champ ;
    une valeur sans sa source (règle liant deux champs) est un 409 (ENF11).
    Un ``If-Match`` périmé est le 409 ``document_modifie`` des saisies électriques.
    """
    from ..services.electrique import TemperaturesInvalides

    calepinage = self.get_object()  # borné société par get_queryset
    ecriture = request.method.lower() == 'post'
    if ecriture:
        # ACAL43 — le verrou unique (devis lié figé ⇒ 409) AVANT toute
        # validation ou écriture.
        from ..services.verrou import verifier_ecriture_autorisee

        verifier_ecriture_autorisee(calepinage, champ='raccordement')
    corps = request.data if isinstance(request.data, dict) else {}
    saisie = corps if ecriture else saisie_du_calepinage(calepinage)
    try:
        bloc = _bloc_du_calepinage(calepinage, saisie)
    except RaccordementInvalide as refus:
        return Response({champ_du_refus(refus.champ): str(refus)},
                        status=(status.HTTP_409_CONFLICT if refus.etat
                                else status.HTTP_400_BAD_REQUEST))
    except TemperaturesInvalides as refus:
        return Response(
            {getattr(refus, 'champ', '') or 'temperatures': str(refus)},
            status=status.HTTP_400_BAD_REQUEST)
    if ecriture:
        try:
            _persister(calepinage, bloc['saisie'], _jeton_if_match(request))
        except DocumentModifie as conflit:
            return Response(conflit.corps(), status=status.HTTP_409_CONFLICT)
    return Response(_avec_empreinte(calepinage, bloc))


# Le nom d'attribut est EXACTEMENT celui de la fonction : DRF mappe par
# ``__name__`` (piège CALX7).
CalepinageViewSet.raccordement = raccordement
