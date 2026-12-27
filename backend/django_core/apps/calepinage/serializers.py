"""Sérialiseurs du module « calepinage » — CAL16.

RAPPEL multi-tenant : ``company`` n'est JAMAIS exposée en écriture — elle est
toujours forcée côté serveur (``CompanyScopedModelViewSet.perform_create``).
Un ``company`` envoyé dans le corps est donc ignoré, pas « refusé » : il
n'existe simplement pas pour ce sérialiseur.

LE RATTACHEMENT : AU MOINS UN, ET COHÉRENT (ACAL179)
---------------------------------------------------
La base garantit qu'un calepinage a un lead et/ou un client (``CheckConstraint``
``calepinage_lead_ou_client``, OU INCLUSIF), mais une contrainte de base rend
une ``IntegrityError`` — un « non enregistré » générique côté écran. Le
sérialiseur refuse donc AVANT, en français, en NOMMANT le champ fautif (règle
fondateur « erreurs → le champ fautif »). Lead ET client à la fois sont
ADMIS — c'est ce que posent depuis-lead, la création pour un devis,
``lier_devis`` et la duplication — à une condition : le client est CELUI DU
LEAD (un calepinage retrouvé depuis deux fiches doit parler du même client).
La règle n'agit que sur les champs ÉCRITS : renommer (``{titre}``) ou confier
(``{responsable}``) un calepinage lead+client passe toujours.

PATCH STRICT (ACAL179) : une clé en lecture seule (``nom``, dérivé du titre ;
``devis``, écrit par ``lier_devis`` seul…) ou inconnue dans le corps d'une
modification est REFUSÉE en la nommant — jamais un 200 silencieux qui
n'écrit rien. ``company`` (et ``id``) restent ignorés, jamais lus : la société
est forcée côté serveur.

Les lectures cross-app passent par les ``selectors.py`` des apps cibles
(``apps.crm.selectors``) — jamais un import de leurs modèles.
"""
from __future__ import annotations

import math

from drf_spectacular.extensions import OpenApiSerializerFieldExtension
from drf_spectacular.openapi import AutoSchema
from drf_spectacular.utils import (
    OpenApiResponse, extend_schema_field, inline_serializer,
)
from rest_framework import serializers

from core.champs_stricts import (
    MOTIF_NON_BLANC_SANS_NUL, MOTIF_SANS_NUL, ChaineStricte,
    ChampsStrictsMixin, IdInconnu404Mixin,
)
from core.mixins import SameCompanyFKSerializerMixin
from core.parseurs import ObjetJSON

from .models import Calepinage, CalepinageVariante
from .services.import_plan import (
    COORDONNEE_CALAGE_MAX, DISTANCE_CALAGE_MAX_M, DISTANCE_CALAGE_MIN_M,
    ROTATION_CALAGE_MAX_DEG,
)
from .services.presentation import image_apercu, reference_calepinage
from apps.customfields.serializers import ChampsPersonnalisesField  # noqa: E402 — champ partagé (fuzz #997/#1022)


def _lead_apercu(lead):
    """``{id, nom, ville}`` du lead déjà résolu, ou ``None`` — même forme que
    ``views/calepinages.py::_lead`` (le détail)."""
    if lead is None:
        return None
    nom = ' '.join(p for p in [getattr(lead, 'nom', ''),
                               getattr(lead, 'prenom', '') or ''] if p).strip()
    ville = (getattr(lead, 'ville', '') or '').strip() or None
    return {'id': lead.pk, 'nom': nom or f'Lead #{lead.pk}', 'ville': ville,
            'supprime': bool(getattr(lead, 'is_deleted', False))}


#: ERR-ENF11-FUZZ-CALEPINAGE — le 409 d'ÉTAT d'une lecture (pas de conception,
#: approbation exigée, aucun résultat…) : le crochet ``ErreurApi`` ne déclare
#: le 409 que sur les écritures, une lecture qui le sert doit le dire.
REPONSE_REFUS_ETAT = OpenApiResponse(
    description="Conflit d'état : la conception n'est pas dans l'état "
                "requis (corps ``{champ: message}`` nommant le champ).")

#: ACAL922 — le 409 de ``generer-devis`` : la charge ventes mot pour mot OU la
#: demande de confirmation de taille ``{detail, code: 'confirmation_taille',
#: champ: 'confirmer_taille', kwc, total_ttc, refus}`` (contrat
#: ``calepinage_publication.json::exemple_409_confirmation_taille``).
REPONSE_REFUS_GENERER_DEVIS = OpenApiResponse(
    response=inline_serializer('CalepinageGenererDevisRefus', {
        'detail': serializers.CharField(required=False),
        'code': serializers.CharField(required=False),
        'champ': serializers.CharField(required=False),
        'kwc': serializers.FloatField(required=False, allow_null=True),
        'total_ttc': serializers.CharField(required=False),
        'refus': serializers.CharField(required=False),
        # Recette R2-22 — ``code: devis_existant`` (et ``exemple_409_deja_rattache``).
        'devis': serializers.IntegerField(required=False),
        'reference': serializers.CharField(required=False)}),
    description="Refus du serveur ventes (pré-vol, catalogue invalide) : sa "
                "charge, mot pour mot ; ou ``code: confirmation_taille`` : "
                "rien ne dimensionne le devis, ou la pose dépasse 2 × la cible "
                "des factures, renvoyer le corps avec ``confirmer_taille: true`` "
                "pour confirmer ; ou ``code: devis_existant`` : le lead a un "
                "brouillon libre né avant ce calepinage, renvoyer le corps avec "
                "``rattacher_devis: <devis>`` ou ``creer_autre_devis: true``.")

#: ACAL1005 — le texte posé au contrat ``calepinage_detail.json`` (exemple_rapide).
MOTIF_ETAT_RAPIDE = 'ouvert depuis un devis automatique : à vérifier sur place'


def etat_conception_du_calepinage(calepinage):
    """``rapide`` | ``complet`` (défaut : un calepinage sans la colonne est complet)."""
    return 'rapide' if getattr(calepinage, 'etat_conception', 'complet') == 'rapide' else 'complet'


def forme_reponse(nom, *cles, **typees):
    """ERR-ENF11-FUZZ-CALEPINAGE — le schéma d'une réponse AGRÉGÉE.

    ``cles`` : les clés de PREMIER niveau du contrat (``contract_samples/``),
    chacune un ``JSONField`` optionnel (les sous-documents restent libres) ;
    ``typees`` : les clés dont la nature est connue (champ DRF déjà construit).
    Sans cette déclaration drf-spectacular publie le ``Calepinage`` du
    viewset pour TOUTE ``@action`` — un schéma qui ment.
    """
    champs = {cle: serializers.JSONField(required=False) for cle in cles}
    champs.update(typees)
    return inline_serializer(nom, champs)


#: ``{composant: (fichier, cle)}`` de chaque forme tirée d'un échantillon : la
#: garde de dérive (``tests/test_structure_urls.py``) relit les échantillons.
FORMES_DU_CONTRAT = {}


def forme_du_contrat(nom, fichier, cle='exemple', **typees):
    """``forme_reponse`` dont les clés sont celles de l'échantillon committé
    ``contract_samples/<fichier>`` (clé ``cle``) : une seule source du contrat."""
    import json
    from pathlib import Path

    FORMES_DU_CONTRAT[nom] = (fichier, cle)
    dossier = Path(__file__).resolve().parent / 'contract_samples'
    try:
        exemple = json.loads(
            (dossier / fichier).read_text(encoding='utf-8'))[cle]
        cles = tuple(exemple) if isinstance(exemple, dict) else ()
    except (OSError, ValueError, KeyError):
        # Un échantillon illisible n'empêche JAMAIS le serveur de démarrer :
        # le schéma s'affaiblit, la garde de dérive (tests) le dit.
        cles = ()
    return forme_reponse(nom, *cles, **typees)


#: Le DÉTAIL agrégé (CAL17) : servi par ``retrieve`` et par ``depuis-modele``.
FORME_DETAIL_CALEPINAGE = forme_du_contrat(
    'CalepinageDetail', 'calepinage_detail.json')


class _SchemaCorpsObligatoire(AutoSchema):
    """ERR-ENF11-FUZZ-CALEPINAGE — publie le corps de requête ``required``.

    drf-spectacular ne marque un corps obligatoire que si son composant porte
    des champs requis à la racine : un corps ``oneOf`` / ``anyOf`` (lead OU
    client, dossier OU gabarit…) ou un schéma brut passait pour FACULTATIF,
    et une requête SANS corps — refusée en 400 — était « conforme »."""

    def _get_request_body(self, direction='request'):
        corps = super()._get_request_body(direction)
        if corps:
            corps['required'] = True
        return corps


def corps_obligatoire(vue):
    """Pose ``_SchemaCorpsObligatoire`` sur une vue ; à placer SOUS les
    ``@extend_schema`` (qui en héritent) et AU-DESSUS de ``@action``."""
    if getattr(vue, 'kwargs', None) is None:
        vue.kwargs = {}
    vue.kwargs['schema'] = _SchemaCorpsObligatoire
    return vue


def corps_objet(request):
    """Corps de requête GARANTI objet (``.get`` disponible), sinon 400 FR.

    ENF11 — un scalaire ou un tableau JSON en corps (``2.2e-313``, ``[]``)
    levait ``AttributeError`` sur ``request.data.get`` (500)."""
    from collections.abc import Mapping

    from rest_framework.exceptions import ValidationError

    if not isinstance(request.data, Mapping):
        raise ValidationError({'detail': 'Un objet est attendu en corps.'})
    return request.data


class LeadApercuSerializer(serializers.Serializer):
    """``{id, nom, ville, supprime}`` : ce que ``to_representation`` publie
    à la place de l'identifiant ``lead`` (lecture seule)."""

    id = serializers.IntegerField()
    nom = serializers.CharField()
    ville = serializers.CharField(allow_null=True)
    supprime = serializers.BooleanField()


def nb_panneaux_du_document(calepinage):
    """R3-12 — le compte du DOCUMENT du calepinage (``mesures_du_document``,
    le même que la présentation, le journal et les exports), ``None`` sans
    document : rien à compter, jamais un zéro inventé. Sert aussi sans devis."""
    document = getattr(calepinage, 'roof_layout', None)
    if not (isinstance(document, dict) and document):
        return None
    from .services.mesures import mesures_du_document

    return mesures_du_document(document)['modules']


def peremption_du_calepinage(devis, calepinage):
    """ACAL47 (C-ACAL-112) — ``{layout_stale, layout_nb_panneaux}`` du badge du
    MODULE, lus sur LE sélecteur ventes ``peremption_layout_devis`` AVEC le
    calepinage (jamais une seconde règle) :

    * ``layout_stale`` — périmé si la règle des comptes le dit OU si la
      conception imprimée du calepinage a divergé du devis
      (``conception_divergente``, empreintes) : un calepinage passé de 12 à
      16 panneaux sans resynchronisation n'est plus « à jour » ;
    * ``layout_nb_panneaux`` — le compte du DOCUMENT DU CALEPINAGE (ce que
      l'écran du module montre), pas celui de la copie du devis ; repli sur
      celui du devis seulement quand le calepinage n'en porte aucun.

    Clés et forme INCHANGÉES (seules les valeurs) ; le devis est déjà borné
    société par l'appelant.
    """
    from apps.ventes.selectors import peremption_layout_devis

    brut = peremption_layout_devis(devis, calepinage=calepinage)
    stale_comptes = brut.get('layout_stale')
    divergente = brut.get('conception_divergente')
    if stale_comptes is None and divergente is None:
        layout_stale = None
    else:
        layout_stale = bool(stale_comptes) or bool(divergente)
    nb_calepinage = nb_panneaux_du_document(calepinage)
    return {
        'layout_stale': layout_stale,
        'layout_nb_panneaux': (nb_calepinage if nb_calepinage is not None
                               else brut.get('layout_nb_panneaux')),
    }


def pans_optimisables(document):
    """Lot 42 (R42-12) — voir ``services.balayage.pans_optimisables`` (servi au détail)."""
    from .services.balayage import pans_optimisables as lire
    return lire(document)


def optimiser_du_detail(calepinage, document):
    """Les clés « Optimiser » du détail : ``pans_optimisables`` (R42-12), ``devis_refus_connu``
    (ACAL2112), Lot 63 : ``dernier_balayage`` (R27-8) et ``balayage_tour`` (``tasks.tour_de_balayage``)."""
    from .services.balayage import dernier_balayage_servi
    from .tasks import tour_de_balayage
    return {'pans_optimisables': pans_optimisables(document), 'devis_refus_connu': devis_refus_connu(document),
            'dernier_balayage': dernier_balayage_servi(calepinage), 'balayage_tour': tour_de_balayage()}


def surfaces_chiffrables(document, devis=None):
    """ACAL915 (D-ACAL-5) — ``[{cle, kind, libelle, modules, chiffree}]`` : les
    pans et surfaces de pose POSÉS que le devis additionne, lus de LA primitive
    ``pans_du_document`` (un pan non pavé n'est pas chiffré ; un pan existant,
    Critique D1, n'est pas proposé : ``pans_vendus``). ACAL1413 : ``chiffree``
    dit si le devis LIÉ ``devis`` retient la surface, d'après la sélection
    qu'il porte (``surfaces_chiffrees_du_devis``) ; ``None`` sans devis lié ou
    quand le devis n'a aucune sélection écrite (il chiffre alors tout le
    document). Lecture seule."""
    from apps.ventes.selectors_calepinage import surfaces_chiffrees_du_devis
    from apps.ventes.services import pans_du_document, pans_vendus

    selection = surfaces_chiffrees_du_devis(devis) if devis is not None else None
    return [{'cle': pan['cle'], 'kind': pan['kind'], 'libelle': pan['libelle'],
             'modules': int(pan['modules']),
             'chiffree': None if selection is None else pan['cle'] in selection}
            for pan in pans_vendus(pans_du_document(document if isinstance(document, dict) else {}))
            if int(pan.get('modules') or 0) > 0]


def devis_refus_connu(document):
    """ACAL2112 — la phrase du refus que « Générer le devis » rendrait pour ce
    document (tous les panneaux posés sont déjà en place), dite AVANT le clic ;
    ``None`` quand rien ne s'y oppose. Même règle et même phrase que le 400."""
    from apps.ventes.services import refus_tout_deja_en_place

    return refus_tout_deja_en_place(document)


class _CalepinageListSerializer(serializers.ListSerializer):
    """CALX407 — la PAGE précharge tous ses leads en UNE requête.

    Le cache mémo posé par ``CalepinageSerializer._lead_de_la_societe`` (sur
    ``self``, le ``child``) suffit déjà quand plusieurs lignes de la page
    PARTAGENT un même lead — le cas mesuré par CALX390. Il ne suffit PAS
    quand la page porte ``N`` calepinages sur ``N`` leads DIFFÉRENTS (le cas
    réel) : sans préchargement, chaque lead reste une première lecture, donc
    ``N`` requêtes (plus ``N`` de plus pour le repli ``.owner``).

    ``ListSerializer.to_representation`` (DRF) délègue à ``self.child`` —
    CE MÊME enfant pour toute la page — donc on résout ICI, AVANT de laisser
    DRF itérer, la liste ENTIÈRE des ``lead_id`` distincts de la page via
    ``apps.crm.selectors.get_company_leads_by_ids`` (UNE requête,
    ``select_related('owner')`` inclus), et on SEED le dict mémo du child
    avec le résultat. L'itération ligne-par-ligne
    (``CalepinageSerializer._lead_de_la_societe``) ne trouve plus alors que
    des cache-hits, jamais une lecture de plus — le comportement PAR LIGNE
    (garde même-société, repli ``responsable``) reste rigoureusement
    identique, seule la SOURCE du lead change (déjà en mémoire, jamais un
    second calcul).
    """

    def to_representation(self, data):
        lignes = list(data.all() if hasattr(data, 'all') else data)
        request = self.child.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is not None:
            ids = {lid for lid in
                   (getattr(ligne, 'lead_id', None) for ligne in lignes)
                   if lid}
            if ids:
                from apps.crm.selectors import get_company_leads_by_ids

                cache = self.child.__dict__.setdefault(
                    '_calx407_cache_leads', {})
                for lead_id, lead in get_company_leads_by_ids(
                        company, ids, avec_corbeille=True).items():
                    cache[(company.pk, lead_id)] = lead
        # Lot 73 (E1) — la page ouverte : les valeurs rangées de toute la page en une fois,
        # les réglages de la société lus une seule fois, aucune conception composée.
        from .selectors import page_de_liste
        from .services.lecture_liste import precharger_la_page, ranger_les_resumes

        with page_de_liste():
            precharger_la_page(lignes, company)
            servies = [self.child.to_representation(ligne) for ligne in lignes]
            ranger_les_resumes(lignes)
            return servies


@extend_schema_field({
    'type': 'object', 'additionalProperties': False, 'nullable': True,
    'description': (
        "Absent ou vide à la création : les contraintes de site (assureur, "
        "dégagements, îlot, source) ne sont pas posées par ce geste, elles se "
        "règlent par PATCH sur le calepinage — une clé inconnue est refusée "
        "en la nommant.")})
class ContraintesSiteCreationField(serializers.JSONField):
    """CI #997 fuzz (2) — à la CRÉATION, ``contraintes_site`` est validée
    (``normaliser_contraintes_site``) mais jamais posée : le schéma n'annonce
    que l'objet vide, une clé de plus répondait 400 « Clé(s) inconnue(s) »."""


class ContraintesSiteField(serializers.JSONField):
    """``contraintes_site`` en écriture (PATCH) : objet fermé dont le schéma de
    REQUÊTE est celui de ``normaliser_contraintes_site`` (api-fuzz-full 24/10 :
    publié en JSON libre, une clé de plus était « conforme » puis refusée
    « Clé(s) inconnue(s) »)."""


def schema_contraintes_site():
    """Le schéma de requête de ``contraintes_site`` : MÊMES clés, MÊMES bornes
    et MÊME exigence de source que ``services.degagements``
    (``normaliser_contraintes_site``) — jamais plus large que lui."""
    from .services.degagements import ASSUREURS, CLES_DEGAGEMENT_PROJET

    metre = {'type': 'number', 'minimum': 0, 'nullable': True}
    texte = {'type': 'string', 'pattern': MOTIF_SANS_NUL}
    ilot_dim = {'type': 'number', 'minimum': 0, 'exclusiveMinimum': True}
    # ``null`` = absent : c'est ce que le détail sert quand rien n'est saisi.
    vide = {'type': 'object', 'maxProperties': 0, 'nullable': True}
    return {
        'type': 'object', 'additionalProperties': False, 'nullable': True,
        'properties': {
            'assureur': {'type': 'string',
                         'pattern': '^(?:%s)$' % '|'.join(ASSUREURS)},
            'degagements_m': {
                'type': 'object', 'additionalProperties': False,
                'properties': {cle: dict(metre)
                               for cle in CLES_DEGAGEMENT_PROJET}},
            # Îlot maximal : longueur ET largeur, strictement positives.
            'ilot_max_m': {'anyOf': [vide, {
                'type': 'object', 'additionalProperties': False,
                'required': ['longueur', 'largeur'],
                'properties': {'longueur': dict(ilot_dim),
                               'largeur': dict(ilot_dim)}}]},
            'allee_ilot_m': dict(metre),
            'source': {
                'type': 'object', 'additionalProperties': False,
                'properties': {'document': dict(texte),
                               'date': {**texte, 'nullable': True},
                               'reference': dict(texte)}},
            'regles': {'type': 'object', 'additionalProperties': dict(texte)},
        },
        # Une valeur saisie (dégagement, îlot, allée) exige sa source : soit
        # AUCUNE valeur, soit un ``source.document`` non blanc.
        'anyOf': [
            {'properties': {
                'degagements_m': {'type': 'object', 'maxProperties': 0},
                'ilot_max_m': dict(vide),
                'allee_ilot_m': {'type': 'number', 'nullable': True,
                                 'enum': [None]}}},
            {'required': ['source'], 'properties': {'source': {
                'required': ['document'], 'properties': {'document': {
                    'type': 'string', 'pattern': MOTIF_NON_BLANC_SANS_NUL}}}}},
        ],
    }


class _ContraintesSiteRequete(OpenApiSerializerFieldExtension):
    target_class = 'apps.calepinage.serializers.ContraintesSiteField'

    def map_serializer_field(self, auto_schema, direction):
        schema = auto_schema._map_serializer_field(
            self.target, direction, bypass_extensions=True)
        return schema_contraintes_site() if direction == 'request' else schema


class CalepinageSerializer(IdInconnu404Mixin, ChampsStrictsMixin,
                           SameCompanyFKSerializerMixin,
                           serializers.ModelSerializer):
    """Le calepinage en liste et en écriture (le DÉTAIL agrégé est CAL17).

    ``lead`` est un identifiant OPAQUE (``PositiveIntegerField``) : il est
    exposé sous le nom ``lead`` côté API — celui que l'écran emploie — et
    VALIDÉ contre ``apps.crm.selectors.get_company_lead`` pour qu'un lead
    d'une autre société soit refusé comme « introuvable » (jamais un 403 qui
    confirmerait son existence).
    """

    lead = serializers.IntegerField(source='lead_id', required=False,
                                    allow_null=True)
    custom_data = ChampsPersonnalisesField(required=False, allow_null=True,
                                           write_only=True)
    contraintes_site = ContraintesSiteField(required=False, allow_null=True)
    #: ACAL114 (D-ACAL-19) — ``statut`` et son libellé sont DÉRIVÉS de
    #: l'approbation (brouillon | valide | perime), en LECTURE SEULE : un
    #: PATCH ``{statut}`` est sans effet. La colonne reste en base.
    statut = serializers.SerializerMethodField()
    statut_libelle = serializers.SerializerMethodField()
    #: CAL189 — le calepinage décrit-il encore ce que le devis vend ?
    layout_stale = serializers.SerializerMethodField()
    layout_nb_panneaux = serializers.SerializerMethodField()
    #: Ce que la carte de la LISTE affiche, LU sans rien recalculer
    #: (``services/lecture_liste.py``) : kWc du document, P50 déjà enregistré.
    kwc = serializers.SerializerMethodField()
    production_kwh_an = serializers.SerializerMethodField()
    #: Lot 69 — ce que ``production_kwh_an`` est : simulation_non_verifiee | simulation_perimee | null.
    production_nature = serializers.SerializerMethodField()
    #: Lot 73 — l'instant du calcul de ce P50 (l'écran ne l'écrit jamais sans sa date).
    production_calculee_le = serializers.SerializerMethodField()
    #: ACAL1333 — le dernier verdict « Prêt à envoyer ? » RANGÉ (aucun contrôle).
    points_a_regler = serializers.SerializerMethodField()
    etape_commerciale = serializers.SerializerMethodField()
    points_a_regler_lu_le = serializers.SerializerMethodField()
    points_a_regler_perime = serializers.SerializerMethodField()
    #: ACAL1335 — le tracé des pans du document (0 à 100), ou ``None``.
    apercu_toit = serializers.SerializerMethodField()
    #: CALX406 — le NOM du responsable, pour la colonne de la liste (le champ
    #: ``responsable`` lui-même reste l'identifiant, en lecture-écriture).
    responsable_nom = serializers.SerializerMethodField()
    #: ACAL196 — ce que la LISTE affiche, DÉRIVÉ et en lecture seule : la
    #: référence (la même que le détail), l'aperçu (chemin RELATIF du proxy
    #: Django, aucune signature par ligne), l'instant de dernière
    #: modification, et l'aperçu du client rattaché (le champ ``client`` reste
    #: l'identifiant, clé d'écriture inchangée).
    reference = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    modifie_le = serializers.DateTimeField(source='updated_at',
                                           read_only=True)
    client_apercu = serializers.SerializerMethodField()

    #: AUD601 — une FK cross-app ne pointe jamais la ligne d'une autre société.
    #: CALX406 — le responsable non plus : un compte d'une société voisine est
    #: refusé sous le champ ``responsable``, sans jamais être nommé.
    same_company_fields = ('client', 'devis', 'responsable')

    class Meta:
        model = Calepinage
        #: CALX407 — la LISTE (``many=True``) précharge tous ses leads en
        #: une requête (voir ``_CalepinageListSerializer``) ; le détail et
        #: l'écriture (``many=False``) ne passent jamais par cette classe.
        list_serializer_class = _CalepinageListSerializer
        fields = [
            'id', 'titre', 'statut', 'statut_libelle',
            'lead', 'client', 'devis',
            'layout_hash', 'roof_image', 'version_moteur',
            'layout_stale', 'layout_nb_panneaux',
            'kwc', 'production_kwh_an', 'production_nature',  # carte de la liste, lecture seule
            'production_calculee_le',
            'points_a_regler', 'points_a_regler_lu_le',  # ACAL1333
            'points_a_regler_perime', 'apercu_toit',  # ACAL1335
            'etape_commerciale',  # lot 69 — pastilles de la liste
            'cree_par', 'created_at', 'updated_at',
            'responsable', 'responsable_nom',  # CALX406
            'reference', 'image', 'modifie_le', 'client_apercu',  # ACAL196
            'contraintes_site',  # CIQ136
            'exemple',  # ACAL895 — modèle d'exemple, LECTURE SEULE
            'custom_data',  # ACAL294 — écrit ici, LU par le détail (CAL17)
        ]
        #: ACAL33 — ``devis`` est LU, jamais écrit par le CRUD : le seul
        #: écrivain est ``services.liens.lier_devis`` (refus nommés, journal,
        #: unicité « un calepinage par devis »).
        read_only_fields = [
            'layout_hash', 'roof_image', 'version_moteur', 'cree_par',
            'created_at', 'updated_at', 'devis', 'exemple',
        ]
        #: ACAL294 — ``custom_data`` est publié par le DÉTAIL (contrat
        #: ``calepinage_detail.json``) ; la LISTE ne le porte pas.
        extra_kwargs = {'custom_data': {'write_only': True},
                        # null = « aucune contrainte » ({}), normalisé ci-dessous.
                        'contraintes_site': {'allow_null': True}}

    # YAPIC6 — la nature est DÉCLARÉE (même patron que le jumeau côté ventes,
    # `apps/ventes/serializers.py`) : sans cela drf-spectacular ne sait pas
    # typer un SerializerMethodField et publie un contrat muet.
    def validate_custom_data(self, value):
        """ACAL294 — validé par LE registre ``customfields`` (définitions
        ACTIVES du module ``calepinage`` de la société de l'appelant) : une
        clé hors définition est refusée en la NOMMANT (jamais ignorée en
        silence), un type faux sort sous son code."""
        from apps.customfields.models import CustomFieldDef
        from apps.customfields.serializers import validate_custom_data

        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is None:
            raise serializers.ValidationError(
                "Champs personnalisés : aucune société pour les valider.")
        if value is not None and not isinstance(value, dict):
            raise serializers.ValidationError(
                "Les champs personnalisés se donnent en objet "
                "« code : valeur ».")
        connus = set(CustomFieldDef.objects.filter(
            company=company, module='calepinage', actif=True)
            .values_list('code', flat=True))
        inconnus = sorted(set(value or {}) - connus)
        if inconnus:
            raise serializers.ValidationError(
                "Champ personnalisé inconnu pour les calepinages : %s. "
                "Créez-le dans Réglages › Avancé (module Calepinage)."
                % ', '.join('« %s »' % code for code in inconnus))
        return validate_custom_data('calepinage', company, value)

    def validate_contraintes_site(self, value):
        """CIQ136 — normalisées ; une valeur sans source → 400 FR."""
        from core.conflit_etat import ConflitEtat

        from .services.degagements import (
            CleInterdite, ContraintesSiteInvalides, normaliser_contraintes_site,
        )

        try:
            return normaliser_contraintes_site(value)
        except CleInterdite as refus:  # api-fuzz-full 25/10 — clé : 409
            raise ConflitEtat({'contraintes_site': [refus.message]})
        except ContraintesSiteInvalides as refus:
            raise serializers.ValidationError(refus.message)

    @extend_schema_field(serializers.CharField())
    def get_statut(self, obj):
        from .services.approbation import statut_derive

        return statut_derive(obj)

    @extend_schema_field(serializers.CharField())
    def get_statut_libelle(self, obj):
        from .services.approbation import LIBELLES_STATUT, statut_derive

        return LIBELLES_STATUT[statut_derive(obj)]

    # Lot 2 critique #20 — le type booléen (nullable) revient à SA méthode.
    @extend_schema_field(serializers.BooleanField(allow_null=True))
    def get_layout_stale(self, calepinage):
        """``True``/``False`` d'après le DEVIS lié — ``None`` sans devis.

        SANS devis, la péremption est INCONNUE, pas fausse : il n'y a rien à
        quoi comparer la conception. Publier ``False`` ferait afficher « à
        jour » sur un calepinage dont personne ne peut le dire (l'écran affiche
        « — », CAL188).
        """
        return self._peremption(calepinage)['layout_stale']

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_layout_nb_panneaux(self, calepinage):
        return self._peremption(calepinage)['layout_nb_panneaux']

    @extend_schema_field(serializers.FloatField(allow_null=True))
    def get_kwc(self, calepinage):
        from .services.lecture_liste import kwc_pose

        return kwc_pose(calepinage)

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_production_kwh_an(self, calepinage):
        from .services.lecture_liste import production_annuelle

        return production_annuelle(calepinage)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_production_nature(self, calepinage):
        from .services.lecture_liste import production_nature

        return production_nature(calepinage)

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_production_calculee_le(self, calepinage):
        from .services.lecture_liste import production_calculee_le

        return production_calculee_le(calepinage)

    @extend_schema_field(serializers.CharField())
    def get_etape_commerciale(self, calepinage):
        from .selectors import etape_commerciale_de

        return etape_commerciale_de(calepinage)

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_points_a_regler(self, calepinage):
        from .services.lecture_liste import verdict_range

        return verdict_range(calepinage)['points_a_regler']

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_points_a_regler_lu_le(self, calepinage):
        from .services.lecture_liste import verdict_range

        return verdict_range(calepinage)['lu_le']

    @extend_schema_field(serializers.BooleanField(allow_null=True))
    def get_points_a_regler_perime(self, calepinage):
        from .services.lecture_liste import verdict_range

        return verdict_range(calepinage)['perime']

    @extend_schema_field({
        'type': 'object', 'nullable': True,
        'properties': {'viewBox': {'type': 'string'},
                       'contours': {'type': 'array', 'items': {
                           'type': 'array', 'items': {
                               'type': 'array', 'items': {'type': 'number'}}}}}})
    def get_apercu_toit(self, calepinage):
        from .services.lecture_liste import apercu_toit

        return apercu_toit(calepinage)

    @extend_schema_field(serializers.CharField())
    def get_reference(self, calepinage):
        """ACAL196 — « CAL-AAMM-NNNN », la même que le détail."""
        return reference_calepinage(calepinage)

    @extend_schema_field(serializers.DictField())
    def get_image(self, calepinage):
        """ACAL196 — ``{url, genere_le, expire_le}`` ; chemin relatif du
        proxy Django, trois ``null`` sans rendu enregistré. Lot 92 : l'image réduite."""
        return image_apercu(calepinage, vignette=True)

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_client_apercu(self, calepinage):
        """ACAL196 — ``{id, nom}`` du client rattaché, ``None`` sans
        client. Lu sur le client DÉJÀ CHARGÉ par la liste
        (``select_related('client')``) : aucune requête par ligne."""
        client = getattr(calepinage, 'client', None)
        if client is None:
            return None
        # ACAL1750 — ``crm.Client`` n'a pas de colonne ville : la ville de la carte se lit sur le lead.
        # ``Client.__str__`` ajoute une espace finale sans prénom : rognée.
        return {'id': client.pk, 'nom': str(client).strip()}

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_responsable_nom(self, calepinage):
        """CALX406 — ``None`` sans responsable, jamais un nom deviné.

        Lu sur l'utilisateur DÉJÀ CHARGÉ par la liste
        (``select_related('responsable')`` du viewset) : aucune requête par
        ligne (budget CALX390).
        """
        user = getattr(calepinage, 'responsable', None)
        if user is None:
            return None
        nom = (getattr(user, 'get_full_name', lambda: '')() or '').strip()
        return nom or getattr(user, 'username', '') or None

    def _peremption(self, calepinage):
        """Le MÊME helper serveur que le détail devis et la page publique.

        CALX390 — calculé UNE fois par calepinage (les deux champs le lisent)
        et sur le devis DÉJÀ CHARGÉ par la liste (``select_related('devis')``
        et ``prefetch_related('devis__lignes')`` du viewset) : relire le devis
        par ``get_devis_by_pk`` et la société par ``calepinage.company`` coûtait
        cinq requêtes PAR LIGNE de la liste. La garde de société compare les
        identifiants, sans charger la société.
        """
        memo = getattr(calepinage, '_calx390_peremption', None)
        if memo is not None:
            return memo
        # R3-12 : sans devis, la péremption reste inconnue (CAL188) mais le
        # compte du document se lit quand même.
        vide = {'layout_stale': None,
                'layout_nb_panneaux': nb_panneaux_du_document(calepinage)}
        if not getattr(calepinage, 'devis_id', None):
            memo = vide
        else:
            devis = getattr(calepinage, 'devis', None)
            company_id = getattr(calepinage, 'company_id', None)
            if devis is None or (company_id is not None
                                 and devis.company_id != company_id):
                memo = vide
            else:
                memo = peremption_du_calepinage(devis, calepinage)
        try:
            calepinage._calx390_peremption = memo
        except AttributeError:  # objet figé (essais) : pas de mémo, rien de faux
            pass
        return memo

    def _lead_de_la_societe(self, company, lead_id):
        """CALX407 — le lead rattaché, borné société, ou ``None``.

        BUDGET (CALX390) — mémorisé UNE fois PAR LEAD et PAR SÉRIALISEUR :
        ``ListSerializer.to_representation`` appelle ``self.child`` (CE MÊME
        sérialiseur) pour CHAQUE ligne de la page — jamais une instance par
        ligne — donc un dict tenu sur ``self`` survit toute la liste. Un lead
        rattaché à PLUSIEURS calepinages de la page (le cas courant : un même
        prospect, plusieurs études) ne le relit qu'une fois, et l'accès
        ``.owner`` (repli ``responsable``, plus bas) n'est payé qu'à la
        PREMIÈRE lecture de ce lead — Django mémorise ensuite la relation sur
        l'objet ``Lead`` réutilisé du cache, jamais une requête de plus pour
        les lignes suivantes du même lead. Sans ce cache, chaque ligne
        relisait son lead PUIS son responsable : deux requêtes de plus par
        ligne (30 requêtes à 10 lignes, 60 à 25 — le N+1 d'ERR-QAH-CALEPINAGE-
        LISTE-SANS-RATTACHEMENT, réintroduit par ce même correctif).
        """
        # ``company`` : l'objet Company OU son identifiant (``company_id``).
        # La liste passe l'IDENTIFIANT lu sur la ligne (``instance.company_id``,
        # jamais ``instance.company`` : la FK n'est pas jointe par le queryset
        # de liste et coûtait UNE requête PAR LIGNE — le +1/ligne mesuré par
        # CALX390 : 21 requêtes à 10 lignes, 36 à 25).
        if not lead_id or company is None:
            return None
        company_id = getattr(company, 'pk', company)
        cache = self.__dict__.setdefault('_calx407_cache_leads', {})
        cle = (company_id, lead_id)
        if cle in cache:
            return cache[cle]
        from apps.crm.selectors import get_company_lead

        if not hasattr(company, 'pk'):
            # Chemin RARE (détail hors liste, ou lead absent du préchargement) :
            # on résout l'objet société une fois, depuis la requête si c'est
            # la même, sinon par lecture.
            request = self.context.get('request')
            candidate = getattr(getattr(request, 'user', None), 'company', None)
            if candidate is not None and candidate.pk == company_id:
                company = candidate
            else:
                from authentication.models import Company
                company = Company.objects.filter(pk=company_id).first()
                if company is None:
                    cache[cle] = None
                    return None
        lead = get_company_lead(company, lead_id, avec_corbeille=True)
        cache[cle] = lead
        return lead

    def to_representation(self, instance):
        """CALX407 — la LISTE (et la bibliothèque des modèles) publient le
        MÊME nom et le MÊME rattachement que le détail agrégé
        (``views/calepinages.py::detail_calepinage``) : la lecture ne change
        pas, seule la REPRÉSENTATION est complétée après coup.

        * ``nom`` — ERR-QAH-CALEPINAGE-NOM-CREATION-PERDU : le champ SAISI
          est ``titre`` — la liste ne rendait que lui, sous sa propre clé ;
          l'écran (atelier ET liste) lit ``nom``, exactement le même calcul
          que le détail (``_texte(titre) or str(calepinage)``, ici
          ``str(instance)`` — ``Calepinage.__str__`` fait le même repli).
        * ``lead`` — ERR-QAH-CALEPINAGE-LISTE-SANS-RATTACHEMENT : la liste ne
          publiait que l'identifiant OPAQUE ; l'écran affichait « Sans
          rattachement » faute du nom. Rendu en ``{id, nom, ville}``, comme
          le détail — jamais un second calcul : lu via
          ``apps.crm.selectors.get_company_lead`` (cross-app, jamais le
          modèle), et mémorisé par lead — voir ``_lead_de_la_societe``
          (budget CALX390).
        * ``responsable``/``responsable_nom`` — MÊME bug : une étude SANS
          responsable SAISI (``Calepinage.responsable`` vide) retombait sur
          ``null`` alors que le détail sait retomber sur le responsable du
          lead rattaché (CALX406, ``views/calepinages.py::_responsable``).
          Le CHAMP saisi garde la priorité (inchangé, aucune requête de plus
          quand il est posé) ; SEUL le repli manquant est ajouté ici, sur le
          lead déjà résolu (mémorisé) ci-dessus.
        """
        data = super().to_representation(instance)
        data['nom'] = str(instance)
        company_id = getattr(instance, 'company_id', None)
        lead_id = getattr(instance, 'lead_id', None)
        lead = self._lead_de_la_societe(company_id, lead_id)
        data['lead'] = _lead_apercu(lead)
        # ACAL297 — le responsable publié EST la colonne (posée à la création
        # par ``creation.responsable_par_defaut``, rattrapée par la migration
        # 0030) : plus de repli sur le propriétaire du lead à la lecture.
        return data

    #: ACAL179 — clés ignorées (jamais lues, jamais refusées) d'un PATCH :
    #: la société est forcée côté serveur, l'id est celui de l'URL.
    CLES_IGNOREES = frozenset({'company', 'id'})

    @classmethod
    def cles_patch(cls):
        """ENF11 — clés qu'un PATCH peut porter sans refus ACAL179 (champs
        inscriptibles + clés ignorées) : publiées au corps du ``partial_update``
        (``additionalProperties: false``), même liste que la garde."""
        champs = cls().get_fields()
        return sorted({nom for nom, champ in champs.items() if not champ.read_only}
                      | cls.CLES_IGNOREES)

    def validate(self, attrs):
        """Au moins un rattachement, un client COHÉRENT avec le lead (règle
        appliquée aux seuls champs écrits), un lead qui existe VRAIMENT dans
        la société, et un PATCH strict sur ses clés (ACAL179)."""
        self._refuser_cles_non_inscriptibles()
        attrs = super().validate(attrs)
        instance = getattr(self, 'instance', None)
        lead_id = attrs.get('lead_id', getattr(instance, 'lead_id', None))
        client = attrs.get('client', getattr(instance, 'client', None))

        if not lead_id and client is None and instance is not None:
            # ERR-ENF11-FUZZ-CALEPINAGE — PATCH : le corps (``lead``/``client``
            # à ``null``) est conforme au schéma, c'est l'ÉTAT résultant du
            # calepinage (aucun rattachement) qui s'y oppose : 409, pas 400.
            from core.conflit_etat import ConflitEtat

            raise ConflitEtat(
                "Rattachez ce calepinage à un lead ou à un client : "
                "renseignez « Client » ou « Lead ».")
        if not lead_id and client is None:
            raise serializers.ValidationError({
                'client': (
                    "Rattachez ce calepinage à un lead ou à un client : "
                    "renseignez « Client » ou « Lead »."
                ),
            })
        lead = None
        if lead_id and 'lead_id' in attrs:
            lead = self._exiger_lead_de_la_societe(lead_id)
            if (instance is not None and 'client' not in attrs
                    and lead is not None
                    and lead_id != getattr(instance, 'lead_id', None)):
                # ACAL180 — changer le LEAD seul : le client SUIT le lead
                # (règle de cohérence ACAL179), jamais l'ancien client gardé.
                attrs['client'] = getattr(lead, 'client', None)
                client = attrs['client']
        self._exiger_responsable_qui_ouvre(attrs, lead_id, instance)
        ecrit = 'lead_id' in attrs or 'client' in attrs
        if ecrit and lead_id and client is not None:
            if lead is None:
                lead = self._lead_de_la_requete(lead_id)
            if lead is not None and lead.client_id != client.pk:
                erreur = {
                    'client': (
                        "Le client doit être celui du lead : ce lead "
                        + (f"est rattaché à un autre client (#{lead.client_id})"
                           if lead.client_id else "n'a pas de client")
                        + ". Laissez « Client » vide, ou choisissez le "
                        "client du lead."
                    ),
                }
                if instance is not None:
                    # api-fuzz 24/10 — PATCH ``{"client": 1}`` : le corps est
                    # conforme, c'est le lead DÉJÀ rattaché qui s'y oppose
                    # (état du calepinage) : 409, même corps nommant le champ.
                    from core.conflit_etat import ConflitEtat

                    raise ConflitEtat(erreur)
                raise serializers.ValidationError(erreur)
        return attrs

    @staticmethod
    def _exiger_responsable_qui_ouvre(attrs, lead_id, instance=None):
        """T4-X3-016 — un responsable qui ne pourrait pas OUVRIR le calepinage
        (compte qui ne lit que par sa visite, sans visite sur ce lead) est
        refusé sous ``responsable``, en une phrase : le menu ne le propose pas
        (``assignable-users?permission=calepinage_voir&lead=``), l'API ne le
        laisse pas non plus créer l'impasse. Seul un responsable POSÉ ou
        CHANGÉ est jugé : renvoyer celui qui est déjà là passe. Création :
        400 ; modification : 409 (le corps est conforme, c'est l'ÉTAT qui s'y
        oppose, comme ses voisins de ``validate``)."""
        responsable = attrs.get('responsable')
        if responsable is None:
            return
        if instance is not None and responsable.pk == instance.responsable_id:
            return
        from .selectors import peut_ouvrir_une_fois_responsable

        if peut_ouvrir_une_fois_responsable(responsable, lead_id):
            return
        erreur = {'responsable': (
            "Ce compte ne pourrait pas ouvrir ce calepinage : il ne lit "
            "que celui d'une visite qui lui est assignée. Choisissez un "
            "autre responsable.")}
        if instance is not None:
            from core.conflit_etat import ConflitEtat

            raise ConflitEtat(erreur)
        raise serializers.ValidationError(erreur)

    def _refuser_cles_non_inscriptibles(self):
        """ACAL179 — un PATCH qui écrit une clé en lecture seule ou inconnue
        est refusé EN LA NOMMANT (jamais un 200 qui n'écrit rien)."""
        if getattr(self, 'instance', None) is None:
            return
        corps = getattr(self, 'initial_data', None)
        if not isinstance(corps, dict):
            return
        inscriptibles = {nom for nom, champ in self.fields.items()
                         if not champ.read_only}
        erreurs = {}
        for cle in corps:
            if cle in inscriptibles or cle in self.CLES_IGNOREES:
                continue
            if cle == 'nom':
                erreurs[cle] = "Champ en lecture seule : renommez par titre."
            elif cle in self.fields:
                erreurs[cle] = "Champ en lecture seule : il ne s'écrit pas ici."
            else:
                erreurs[cle] = "Champ inconnu : il ne s'écrit pas ici."
        if erreurs:
            raise serializers.ValidationError(erreurs)

    def _lead_de_la_requete(self, lead_id, *, en_portee=False):
        from .services.creation import lead_en_portee

        request = self.context.get('request')
        user = getattr(request, 'user', None)
        company = getattr(user, 'company', None)
        if company is None:
            return None
        # ACON3 — l'ÉCRITURE du lead se borne à la portée CRM de l'appelant.
        return lead_en_portee(company, lead_id, user if en_portee else None)

    def _exiger_lead_de_la_societe(self, lead_id):
        """Un lead d'une AUTRE société est « introuvable », jamais « interdit ».

        Lecture cross-app par le sélecteur crm uniquement : ce module
        n'importe jamais ``apps.crm.models``. Rend le lead (ou ``None`` sans
        société connue).
        """
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is None:
            return None
        lead = self._lead_de_la_requete(lead_id, en_portee=True)
        if lead is None:
            # ENF11 — un id de lead bien formé qui ne désigne rien (ou un lead
            # d'une autre société, même réponse) est introuvable : 404.
            from rest_framework.exceptions import NotFound

            raise NotFound({'lead': [f"Lead introuvable (#{lead_id})."]})
        return lead


class CalepinageLectureSerializer(CalepinageSerializer):
    """ERR-ENF11-FUZZ-CALEPINAGE — la FORME LUE d'un calepinage (réponse
    seule, jamais utilisée pour écrire).

    ``CalepinageSerializer.to_representation`` remplace l'identifiant ``lead``
    (entier, à l'écriture) par ``{id, nom, ville, supprime}`` et ajoute
    ``nom`` : le schéma de RÉPONSE le dit, au lieu de promettre un entier.
    """

    lead = LeadApercuSerializer(read_only=True, allow_null=True)
    nom = serializers.CharField(read_only=True)

    class Meta(CalepinageSerializer.Meta):
        fields = [*CalepinageSerializer.Meta.fields, 'nom']


class CalepinageVarianteSerializer(serializers.ModelSerializer):
    """CAL21 — une variante en lecture et en écriture, SAUF ``retenue``.

    ``retenue`` est en LECTURE SEULE ici : elle n'a qu'un seul chemin
    d'écriture (``services.variantes.retenir_variante``, bascule atomique
    gardée par ``garde_retenue``). Un sérialiseur qui l'écrirait ouvrirait la
    seconde porte par laquelle on se retrouve avec deux retenues, ou zéro.
    """

    # api-fuzz (vague 10) : la conception est un OBJET (ou null) — le service
    # refuse tout autre type ; le schéma le publie au lieu de « tout JSON ».
    roof_layout = ObjetJSON(required=False, allow_null=True)
    # fuzz 01/11 : le nom est un texte non blanc SANS NUL publié (le service le
    # refusait 400 alors que le schéma l'autorisait), <= 160 (NOM_MAX).
    nom = ChaineStricte(max_length=160)

    class Meta:
        model = CalepinageVariante
        fields = ['id', 'nom', 'roof_layout', 'resultat', 'retenue',
                  'layout_hash', 'cree_par', 'created_at', 'updated_at']
        read_only_fields = ['retenue', 'layout_hash', 'cree_par',
                            'created_at', 'updated_at']


class NombreFiniStrict(serializers.FloatField):
    """Nombre JSON RÉEL et fini : ``"12"``, ``true`` et ``NaN`` sont refusés
    (400) au lieu d'être convertis en silence — ce que le schéma déclare."""

    def to_internal_value(self, data):
        if isinstance(data, bool) or not isinstance(data, (int, float)):
            self.fail('invalid')
        try:
            valeur = super().to_internal_value(data)
        except OverflowError:  # entier JSON > 1e308 : ``float()`` déborde
            self.fail('invalid')
        if not math.isfinite(valeur):
            self.fail('invalid')
        return valeur


def _point_du_plan():
    return serializers.ListField(
        child=NombreFiniStrict(min_value=-COORDONNEE_CALAGE_MAX,
                               max_value=COORDONNEE_CALAGE_MAX),
        min_length=2)


# ERR-ENF11-FUZZ-CALEPINAGE (w4) — le CALAGE d'un plan importé
# (``importer-plan``) : deux points du plan et leur distance réelle. UN seul
# prédicat : ``services.import_plan.lire_calage`` valide avec CE sérialiseur,
# et le schéma publie ses bornes. Ce que la forme ne peut pas dire (A = B,
# aucun calque, pas d'épingle) est un 409 (``CalageEnConflit``). (Commentaire
# et non docstring : une docstring fuiterait dans la description OpenAPI.)
class CalageSerializer(serializers.Serializer):
    pointA = _point_du_plan()
    pointB = _point_du_plan()
    distanceM = NombreFiniStrict(min_value=DISTANCE_CALAGE_MIN_M,
                                 max_value=DISTANCE_CALAGE_MAX_M)
    rotationDeg = NombreFiniStrict(
        required=False, allow_null=True,
        min_value=-ROTATION_CALAGE_MAX_DEG, max_value=ROTATION_CALAGE_MAX_DEG)
