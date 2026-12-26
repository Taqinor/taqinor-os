"""VT2 — API de la visite technique terrain (``apps.visites``).

UN ViewSet company-scopé (``CompanyScopedModelViewSet`` : queryset filtré sur
``request.user.company``, ``company`` forcée côté serveur au ``perform_create``
— jamais lue du corps de requête) qui sert :

* la LISTE des visites (``?mine=1`` = les miennes), avec le badge de
  complétude calculé serveur ;
* l'AGRÉGAT complet du contrat PACT10 en lecture
  (``selectors.contexte_visite_terrain``) ;
* les actions du terrain : ajout/suppression d'une photo dans un SLOT nommé,
  saisie des mesures par catégorie, et la transition ``terminer`` — REFUSÉE
  tant que la complétude serveur n'est pas atteinte.

Deux règles de la maison sont câblées ici :

* **l'erreur NOMME le champ fautif** — une mesure invalide renvoie
  ``400 {"erreurs": {"<champ>": "<message clair en français>"}}``, jamais un
  « non enregistré » générique ;
* **aucun verdict automatique** — le serveur vérifie la PRÉSENCE et la NATURE
  d'une mesure, jamais si sa valeur est « suffisante ». Aucun seuil technique
  n'existe dans ce module.
"""
from django.utils import timezone
from drf_spectacular.utils import (
    OpenApiParameter, OpenApiResponse, extend_schema, inline_serializer)
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.crm.services import GESTE_REFUSE, OuvreMonExemple
from authentication.permissions import HasPermissionOrLegacy
from core.champs_stricts import MOTIF_SANS_NUL, ChaineStricte, entier_ou_400
from core.conflit_etat import ConflitEtat
from core.exemple_ouverture import lead_ouvert
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
from core.openapi_operations import mots_operation
from core.permissions import ScopedPermission, _user_has_or_legacy
from core.texte_libre import EcritureSansMentionMixin, LectureSansMontantMixin
from core.viewsets import CompanyScopedModelViewSet

from . import annotation as annotation_photo
from . import assistant
from . import qualification as vocabulaire_qualification
from . import selectors, services, textes_reserves, visite_checklist as checklist
from .models import VisiteMedia, VisiteTerrain
from .serializers import (
    VisiteAnnulerSerializer, VisiteRenvoiSerializer, VisiteTerrainSerializer)
from drf_spectacular.types import OpenApiTypes
from rest_framework.parsers import JSONParser, MultiPartParser

import logging

logger = logging.getLogger(__name__)

#: Types MIME acceptés pour une photo de visite. ``records.storage`` valide
#: déjà les octets magiques et la taille (10 Mo) ; on restreint en plus aux
#: IMAGES — un PDF n'est pas une photo de toit.
MIMES_PHOTO = ('image/png', 'image/jpeg', 'image/webp')

#: ALEA24 — code rendu pour une action d'écriture non déclarée dans
#: ``PERMISSIONS_ECRITURE`` : il n'existe dans aucun rôle, donc refusé.
CODE_ACTION_NON_DECLAREE = 'visites_action_non_declaree'

#: ERR-ENF11-FUZZ-VISITES — amplitude GPS de la prise de vue (colonnes
#: ``numeric(9,6)`` : au-delà, l'écriture levait une erreur SQL).
LIMITE_LAT, LIMITE_LNG = services.LIMITE_LAT, services.LIMITE_LNG  # AVIS32


def _erreur(champ, message, code=status.HTTP_400_BAD_REQUEST):
    """400 qui NOMME le champ fautif (règle maison)."""
    return Response({'erreurs': {champ: message}}, status=code)


# VTA10 — la validation/écriture d'une mesure vit dans ``services.py`` : la
# MÊME fonction sert la route en ligne (ci-dessous) et le rejeu hors-ligne du
# moteur ``apps.offlinesync``. Deux copies seraient deux vérités.


#: AVIS9 — les quatre messages client d'une visite (``services.messages_client``).
_MESSAGES_CLIENT = inline_serializer('VisiteMessagesClient', {
    'messages': inline_serializer('VisiteMessageClient', {
        'type': serializers.CharField(),
        'libelle': serializers.CharField(),
        'corps_fr': serializers.CharField(allow_blank=True),
        'corps_darija': serializers.CharField(allow_blank=True),
        'wa_url_fr': serializers.CharField(allow_null=True),
        'wa_url_darija': serializers.CharField(allow_null=True),
    }, many=True),
})


#: ERR-ENF11-FUZZ-VISITES — UNE ligne de la liste
#: (``selectors.ligne_visite_terrain``). drf-spectacular enveloppe lui-même la
#: réponse d'un ``list`` dans un tableau : publier un tableau ici donnait un
#: tableau DE tableaux (« réponse hors schéma » du 13/10/2026).
_VISITE_LIGNE = inline_serializer('VisiteTerrainLigne', {
    'id': serializers.IntegerField(),
    'lead': serializers.IntegerField(),
    'lead_nom': serializers.CharField(allow_blank=True),
    'ville': serializers.CharField(allow_blank=True),
    'statut': serializers.CharField(),
    'date_prevue': serializers.CharField(allow_null=True),
    'complet': serializers.BooleanField(),
    'manquants_count': serializers.IntegerField(),
    'heure_debut': serializers.CharField(allow_null=True),
    'duree_minutes': serializers.IntegerField(allow_null=True),
    'technicien': serializers.JSONField(allow_null=True),
    'completude_pourcent': serializers.IntegerField(),
    # AVIS331 (T2) — « N/M points ».
    'points_faits': serializers.IntegerField(),
    'points_total': serializers.IntegerField(),
})

_VISITE_CONTEXTE = inline_serializer('VisiteTerrainContexte', {
    'id': serializers.IntegerField(),
    'lead': serializers.IntegerField(allow_null=True),
    'commercial': serializers.JSONField(allow_null=True),
    'exemple': serializers.BooleanField(),
    'statut': serializers.CharField(),
    'gabarit': serializers.CharField(),
    'date_prevue': serializers.CharField(allow_null=True),
    'date_realisee': serializers.CharField(allow_null=True),
    'notes': serializers.CharField(allow_blank=True),
    'modifiable': serializers.BooleanField(),
    'raison_lecture_seule': serializers.JSONField(allow_null=True),
    'photo_toit': serializers.JSONField(allow_null=True),
    'checklist': serializers.JSONField(allow_null=True),
    'mesures': serializers.JSONField(allow_null=True),
    'completude': serializers.JSONField(allow_null=True),
    'client_panel': serializers.JSONField(allow_null=True),
    'devis': serializers.JSONField(allow_null=True),
    'en_route_le': serializers.JSONField(allow_null=True),
    'arrivee_le': serializers.JSONField(allow_null=True),
    'qualification': serializers.JSONField(allow_null=True),
    # AVIS2 — créneau, fin prévue et liens du dossier.
    'heure_debut': serializers.CharField(allow_null=True),
    'duree_minutes': serializers.IntegerField(allow_null=True),
    'fin_prevue': serializers.CharField(allow_null=True),
    'liens': serializers.JSONField(allow_null=True),
    # AVIS29 — la signature du client : {nom, signee_le, url} | null.
    'signature': serializers.JSONField(allow_null=True),
    '_non_releves': serializers.JSONField(required=False, allow_null=True),
    'releve_ci': serializers.JSONField(required=False, allow_null=True),
})


#: Refus d'état à la création : date passée (sous son champ) ou visite à venir
#: déjà posée (D-CHL5-74 : ``code`` = ``visite_existante``).
_VISITE_EXISTANTE = inline_serializer('VisiteTerrainRefusCreation', {
    'date_prevue': serializers.ListField(
        child=serializers.CharField(), required=False),
    'detail': serializers.CharField(required=False),
    'code': serializers.CharField(required=False),
    'visite_existante': serializers.DictField(required=False),
    'error': serializers.DictField(required=False),
})

#: AVIS3 — la forme courte « résumé de visite »
#: (``contract_samples/visite_resume.json``), lue par la fiche client et le chantier.
_VISITE_RESUME_LIGNE = inline_serializer('VisiteTerrainResume', {
    'id': serializers.IntegerField(),
    'statut': serializers.CharField(),
    'statut_libelle': serializers.CharField(),
    'gabarit': serializers.CharField(),
    'date_prevue': serializers.CharField(allow_null=True),
    'heure_debut': serializers.CharField(allow_null=True),
    'duree_minutes': serializers.IntegerField(allow_null=True),
    'technicien': serializers.JSONField(allow_null=True),
    'completude_pourcent': serializers.IntegerField(),
    'photos_count': serializers.IntegerField(),
    'validee_le': serializers.CharField(allow_null=True),
    'url': serializers.CharField(),
    'lead_nom': serializers.CharField(allow_blank=True),
    'ville': serializers.CharField(allow_blank=True),
}, many=True)
_VISITE_RESUME = inline_serializer('VisiteTerrainResumeListe', {
    'count': serializers.IntegerField(),
    'next': serializers.URLField(allow_null=True),
    'previous': serializers.URLField(allow_null=True),
    'results': _VISITE_RESUME_LIGNE,
})

_ENTIER_ID = {'type': 'integer', 'minimum': 1, 'maximum': 2 ** 31 - 1}

#: AVIS9 — les langues d'un message client, libellées comme
#: ``crm.MessageTemplate.Langue`` (schéma uniquement ; la vue valide contre
#: ``services.LANGUES_MESSAGE_CLIENT``).
_CHOIX_LANGUE_MESSAGE = [('fr', 'Français'), ('darija', 'Darija')]

#: Copilote vague 2 (VIS3) — l'agenda de l'assistant : ``contract_samples/
#: assistant_agenda.json``. Les paramètres sont DÉCLARÉS ici : un paramètre de
#: requête non déclaré est refusé (400, ``core.parametres_requete``).
_PARAMETRES_AGENDA = [
    OpenApiParameter('du', OpenApiTypes.DATE, OpenApiParameter.QUERY,
                     required=False, description="Début de la fenêtre (défaut : aujourd'hui)."),
    OpenApiParameter('au', OpenApiTypes.DATE, OpenApiParameter.QUERY,
                     required=False, description='Fin de la fenêtre (défaut : du + 7 j ; au plus du + 31 j).'),
    OpenApiParameter('filtre', {'type': 'string', 'enum': list(assistant.FILTRES)},
                     OpenApiParameter.QUERY, required=False),
    OpenApiParameter('commercial', {'type': 'integer', 'minimum': 1, 'maximum': 2 ** 31 - 1},
                     OpenApiParameter.QUERY, required=False,
                     description="Id du compte qui fait la visite."),
    OpenApiParameter('limite', {'type': 'integer', 'minimum': 1, 'maximum': assistant.LIMITE_MAX},
                     OpenApiParameter.QUERY, required=False),
]

#: Refus nommé de l'assistant : ``{detail, field, code}`` (400 paramètre, 409 règle
#: d'ensemble ou d'état que le schéma ne dit pas).
_ERREUR_ASSISTANT = inline_serializer('VisitesErreurAssistant', {
    'detail': serializers.CharField(required=False), 'field': serializers.CharField(required=False),
    'code': serializers.CharField(required=False)})

_AGENDA_ASSISTANT = inline_serializer('VisitesAgendaAssistant', {
    'du': serializers.CharField(),
    'au': serializers.CharField(),
    'filtre': serializers.CharField(),
    'totaux': serializers.DictField(child=serializers.IntegerField()),
    'limite': serializers.IntegerField(),
    'lignes': serializers.ListField(child=serializers.DictField()),
    'lien': serializers.CharField(),
})

#: AVIS300 — le tableau des délais (``contract_samples/delais.json``).
_DELAIS_VISITES = inline_serializer('VisitesDelais', {
    'jours': serializers.IntegerField(),
    'du': serializers.CharField(),
    'au': serializers.CharField(),
    'leads': serializers.IntegerField(),
    'seuils': serializers.DictField(child=serializers.IntegerField()),
    'etapes': serializers.ListField(child=serializers.DictField()),
    'par_technicien': serializers.ListField(child=serializers.DictField()),
    'par_commercial': serializers.ListField(child=serializers.DictField()),
    'en_retard': serializers.ListField(child=serializers.DictField()),
    'en_retard_total': serializers.IntegerField(),
})

#: Copilote vague 2 (VIS5) — la charge d'équipe, au jour près
#: (``assistant_charge.json``).
_PARAMETRES_CHARGE = [
    OpenApiParameter('du', OpenApiTypes.DATE, OpenApiParameter.QUERY,
                     required=False, description="Premier jour (défaut : aujourd'hui)."),
    OpenApiParameter('jours', {'type': 'integer', 'minimum': 1,
                               'maximum': assistant.JOURS_CHARGE_MAX},
                     OpenApiParameter.QUERY, required=False,
                     description='Nombre de jours lus (défaut 7).'),
]

_CHARGE_ASSISTANT = inline_serializer('VisitesChargeAssistant', {
    'du': serializers.CharField(),
    'jours': serializers.IntegerField(),
    'note': serializers.CharField(),
    'lignes': serializers.ListField(child=serializers.DictField()),
    'a_faire': serializers.CharField(),
    'lien': serializers.CharField(),
})

#: Copilote vague 2 (VIS4) — la fiche compacte (``assistant_visite_resume.json``),
#: aussi la réponse de ``annuler`` (``visite_annuler.json``).
_RESUME_ASSISTANT = inline_serializer('VisiteResumeAssistant', {
    'id': serializers.IntegerField(),
    'lead': serializers.DictField(),
    'statut': serializers.CharField(),
    'statut_libelle': serializers.CharField(),
    'gabarit': serializers.CharField(),
    'date_prevue': serializers.CharField(allow_null=True),
    'date_realisee': serializers.CharField(allow_null=True),
    'commercial': serializers.JSONField(allow_null=True),
    'jalons': serializers.DictField(),
    'completude': serializers.DictField(),
    'qualification': serializers.JSONField(allow_null=True),
    'retour_terrain': serializers.CharField(allow_blank=True),
    'mesures_cles': serializers.CharField(allow_blank=True),
    'photos': serializers.DictField(),
    'modifiable': serializers.BooleanField(),
    'a_faire': serializers.CharField(),
    'lien': serializers.CharField(),
    'liens': serializers.DictField(),
})


def _schema_qualification():
    """ENF11 — le corps RÉEL de ``qualification`` (vocabulaire fermé de
    ``visites.qualification``, source unique) : les six champs à choix sont
    obligatoires, ``devis_details`` l'est dès que le devis est « à modifier »
    ou « nouveau ». Avant : ``OBJECT`` nu, donc ``{}`` « conforme » refusé."""
    choix = vocabulaire_qualification.CHOIX
    proprietes = {
        champ: {'type': 'string', 'enum': list(valeurs)}
        for champ, valeurs in choix.items()}
    proprietes['devis_details'] = {
        'type': 'string', 'pattern': MOTIF_SANS_NUL,
        'maxLength': vocabulaire_qualification.MAX_DEVIS_DETAILS}
    proprietes['conseil_closing'] = {
        'type': 'string', 'pattern': MOTIF_SANS_NUL,
        'maxLength': vocabulaire_qualification.MAX_CONSEIL}
    a_reprendre = list(vocabulaire_qualification.DEVIS_A_REPRENDRE)
    sans_reprise = [valeur for valeur in choix['devis']
                    if valeur not in a_reprendre]
    requis = list(choix)
    return {
        'type': 'object',
        'additionalProperties': False,  # « Champ inconnu dans la qualification »
        'properties': proprietes,
        'required': requis,
        'oneOf': [
            {'properties': {'devis': {'enum': sans_reprise}}},
            {'properties': {'devis': {'enum': a_reprendre},
                            'devis_details': {'type': 'string',
                                              'minLength': 1}},
             'required': ['devis_details']},
        ],
    }


def _codes_tous_gabarits(extraire):
    """Codes (ordre stable, sans doublon) que ``extraire(categorie)`` rend sur
    TOUS les gabarits — le vocabulaire fermé que la checklist accepte, publié au
    schéma (un texte libre annonçait valide un code que le serveur refuse)."""
    vus = {}
    for gabarit, contexte in (
            (checklist.GABARIT_TOITURE, {}),
            (checklist.GABARIT_POINT_EAU, {}),
            (checklist.GABARIT_CI, checklist._CONTEXTE_CI_COMPLET)):
        for categorie in checklist.categories(gabarit, **contexte):
            for code in extraire(categorie):
                vus[code] = None
    return list(vus)


#: ERR-ENF11-FUZZ-VISITES — un PATCH publie le composant « Patched… » (aucun
#: champ requis) : ``{}`` était donc conforme au schéma alors que le serveur
#: exige la catégorie et ses valeurs / la clé du calage. L'extension dit les
#: champs obligatoires de CES deux opérations (le corps est remplacé en bloc).
_CORPS_OBLIGATOIRE_MESURES = {
    EXTENSION_CORPS_RESSERRE: {'required': ['categorie', 'valeurs']}}
_CORPS_OBLIGATOIRE_CALAGE = {
    EXTENSION_CORPS_RESSERRE: {'required': ['texture_calage']}}

#: Vocabulaires FERMÉS (union des gabarits) publiés au schéma ; un code de
#: l'union mais étranger au gabarit de LA visite est un refus d'ÉTAT (409).
_SLOTS_TOUS_GABARITS = _codes_tous_gabarits(
    lambda categorie: [slot['code'] for slot in categorie['slots']])
_CATEGORIES_TOUS_GABARITS = _codes_tous_gabarits(
    lambda categorie: [categorie['categorie']])


class MesuresSerializer(serializers.Serializer):
    categorie = serializers.ChoiceField(choices=_CATEGORIES_TOUS_GABARITS)
    valeurs = serializers.DictField(help_text='{code du champ: valeur} ; clé inconnue de la catégorie : 409.')


class _CoinsCalageSerializer(serializers.Serializer):
    """Calage normalisé : quatre coins ``[latitude, longitude]``."""
    coins = serializers.ListField(
        child=serializers.ListField(
            child=serializers.FloatField(), min_length=2, max_length=2),
        min_length=4, max_length=4)


class CalageSerializer(serializers.Serializer):
    # ``null`` efface le calage ; la clé est obligatoire (son absence effaçait
    # le calage en silence).
    texture_calage = _CoinsCalageSerializer(allow_null=True)


class PhotoVisiteSerializer(serializers.Serializer):
    fichier = serializers.FileField()
    slot_code = serializers.ChoiceField(choices=_SLOTS_TOUS_GABARITS)
    commentaire = ChaineStricte(required=False, allow_blank=True)
    gps_lat = serializers.FloatField(
        required=False, min_value=-LIMITE_LAT, max_value=LIMITE_LAT)
    gps_lng = serializers.FloatField(
        required=False, min_value=-LIMITE_LNG, max_value=LIMITE_LNG)


class FormeAnnotationSerializer(serializers.Serializer):
    """AVIS44 — une forme (``annotation.py`` : coordonnées en fractions)."""
    type = serializers.ChoiceField(choices=annotation_photo.TYPES)
    couleur = serializers.ChoiceField(
        choices=list(annotation_photo.COULEURS), required=False)
    points = serializers.ListField(
        child=serializers.ListField(
            child=serializers.FloatField(min_value=0, max_value=1),
            min_length=2, max_length=2),
        min_length=1, max_length=annotation_photo.MAX_POINTS_TRAIT)
    texte = ChaineStricte(
        required=False, allow_blank=True,
        max_length=annotation_photo.MAX_TEXTE)


class AnnotationPhotoSerializer(serializers.Serializer):
    """AVIS44 — la couche ENTIÈRE (remplace la précédente ; ``[]`` l'efface)."""
    formes = FormeAnnotationSerializer(
        many=True, max_length=annotation_photo.MAX_FORMES)


_CORPS_OBLIGATOIRE_ANNOTATION = {
    EXTENSION_CORPS_RESSERRE: {'required': ['formes']}}


class NotesVisiteSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True)
    retour_terrain = serializers.CharField(required=False, allow_blank=True)


class VisiteTerrainViewSet(OuvreMonExemple, EcritureSansMentionMixin,
                           CompanyScopedModelViewSet):
    """Visites techniques terrain — CRUD + actions de terrain (VT2/VT3/VT9)."""

    #: A3-08 — ce que l'employé fait sur la visite de SA fiche d'exemple ; ni
    #: photo, ni signature, ni message, ni validation (409).
    GESTES_EXEMPLE = frozenset({
        'partial_update', 'mesures', 'demarrer_route', 'arriver',
        'qualification', 'terminer'})

    queryset = VisiteTerrain.objects.select_related('lead', 'commercial').all()
    serializer_class = VisiteTerrainSerializer
    parser_classes = [JSONParser]
    # ADCG50 — pagination standard de la plateforme (50 par page, plafond 200) :
    # `list` sert l'enveloppe count/next/previous/results (schéma
    # PaginatedVisiteTerrainLigneList), plus un tableau nu sans plafond (ENF11).
    read_permission = 'visites_voir'
    #: CI #1601 (ENF11) — ``…/resume/`` (AVIS3, la liste courte) et
    #: ``…/{id}/resume/`` (VIS4, la fiche de l'assistant) ont les mêmes jetons
    #: de chemin : la liste est ``…_resume_list``, la fiche garde son nom.
    schema = mots_operation(resume_liste='list')

    #: ALEA24 — code d'écriture EXPLICITE pour CHAQUE action d'écriture du
    #: viewset (CRUD + toute ``@action`` non GET). Plus aucun repli implicite
    #: sur ``visites_modifier`` : une action absente de cette table est
    #: REFUSÉE (code inexistant), et la garde
    #: ``tests/test_alea_garde_codes_actions.py`` nomme toute nouvelle
    #: ``@action`` d'écriture oubliée ici.
    PERMISSIONS_ECRITURE = {
        'create': 'visites_creer',
        'update': 'visites_modifier',
        'partial_update': 'visites_modifier',
        'destroy': 'visites_modifier',
        'photos': 'visites_modifier',
        'supprimer_photo': 'visites_modifier',
        'mesures': 'visites_modifier',
        'demarrer_route': 'visites_modifier',
        'arriver': 'visites_modifier',
        'qualification': 'visites_modifier',
        'terminer': 'visites_modifier',
        'assembler_photos': 'visites_modifier',
        'calage': 'visites_modifier',
        'valider': 'visites_valider',
        # Copilote vague 2 (VIS7) — annuler un rendez-vous EN ATTENTE : un geste
        # de celui qui planifie (comme le PATCH de la date), pas du bureau d'études.
        'annuler': 'visites_modifier',
        # ALEA8 — renvoyer est un geste du BUREAU D'ÉTUDES (« celui qui
        # relève n'est pas celui qui donne — ou retire — le feu vert ») : le
        # Technicien responsable (sans ``visites_modifier``) renvoie, le
        # Commercial terrain ne se renvoie pas sa propre visite validée.
        'renvoyer': 'visites_valider',
        # AVIS29 (D-VIS-4) — la signature du client : un geste de l'assigné.
        'signature': 'visites_modifier',
        # AVIS9 — journaliser le message client ouvert dans WhatsApp : un
        # geste de terrain (technicien ou commercial), comme arriver/terminer.
        'journaliser_message_client': 'visites_modifier',
        # AVIS44 — annoter une photo : un geste de celui qui relève (comme
        # ajouter ou retirer une photo) ; la couche ne touche pas l'original.
        'annoter_photo': 'visites_modifier',
    }

    @property
    def write_permission(self):
        """Code exigé côté écriture, par action.

        Exprimé en PROPRIÉTÉ plutôt qu'en ``get_permissions()`` surchargé :
        ``ScopedPermission`` (le défaut de la base) lit cet attribut, donc
        aucune garde déclarée sur une ``@action`` ne peut être écrasée en
        silence (garde AUD421).

        ALEA24 — une action d'écriture ABSENTE de la table rend un code qui
        n'existe dans aucun rôle (refus 403), jamais ``visites_modifier`` par
        défaut. Seul le cas ``action is None`` (méthode HTTP non routée — DRF
        répondra 405, aucun handler ne s'exécute) garde ``visites_modifier``.
        """
        action = getattr(self, 'action', None)
        if action is None:
            return 'visites_modifier'
        return self.PERMISSIONS_ECRITURE.get(action, CODE_ACTION_NON_DECLAREE)

    # -- VTA6 : PORTEE DURE "MES VISITES" -------------------------------------
    #
    # Avant VTA6, ne voir que ses visites etait un OPT-IN du client
    # (``?mine=1``) : un commercial terrain curieux -- ou un ecran mal cable --
    # listait toute la societe. Depuis que l'app a son propre utilisateur
    # (role "Commercial terrain", VTA4), la restriction est imposee par le
    # SERVEUR, sur TOUTES les routes du viewset (liste, detail, actions) :
    #
    #   * sans ``visites_valider``, on ne voit QUE ``commercial=self`` ;
    #   * avec ``visites_valider`` (bureau d'etudes / responsable), on voit
    #     l'equipe -- c'est son metier d'arbitrer les dossiers des autres.
    #
    # Consequence voulue : un GET sur la visite d'un collegue rend 404 (elle
    # n'est pas dans le queryset), jamais 403 -- on ne confirme pas l'existence
    # d'un enregistrement qu'on n'a pas le droit de voir. Le ``?mine=1``
    # historique reste accepte : il RESTREINT encore un valideur a ses propres
    # visites, il n'elargit jamais la portee de personne.

    def destroy(self, request, *args, **kwargs):
        # ALEA58 — une visite validée reste refusée (VT3 : gelée).
        return (self._refus_si_gelee(self.get_object())
                or super().destroy(request, *args, **kwargs))

    def perform_destroy(self, instance):
        """ALEA58 — supprimer la visite retire ses photos par LE service
        unique (``services.supprimer_media`` : pièce jointe du lead + objet
        de stockage après commit), jamais par la seule cascade."""
        from django.db import transaction
        # ACVI60 — le lead est compensé par LA porte d'annulation, avant que
        # la ligne disparaisse.
        if instance.date_prevue is not None:
            services.annuler_visite(instance, self.request.user)
        with transaction.atomic():
            for media in list(instance.medias.select_related('attachment')):
                services.supprimer_media(media)
            instance.delete()

    def lead_de_la_route(self):
        """Le lead d'exemple dont l'URL vise la visite, ou ``None``."""
        pk = str(self.kwargs.get('pk'))
        return VisiteTerrain._base_manager.filter(
            pk=pk, company_id=self.request.user.company_id,
            lead__exemple=True,
        ).values_list('lead_id', flat=True).first() if pk.isdecimal() else None

    def ouvrir_exemple(self, lead_id):
        # En lecture, la fiche de la visite seule : ses messages au client et
        # ses documents restent introuvables.
        if self.request.method in SAFE_METHODS and self.action != 'retrieve':
            return False
        return super().ouvrir_exemple(lead_id)

    def get_queryset(self):
        if lead_ouvert():
            # Le droit vient d'être tranché par ``lead_ouvrable`` ; le queryset
            # de classe, figé à l'import, exclut toujours l'exemple.
            return VisiteTerrain.objects.select_related(
                'lead', 'commercial').filter(
                    company_id=self.request.user.company_id,
                    lead_id=lead_ouvert())
        qs = super().get_queryset()
        if self.action == 'list':
            # ACVI82 — la LISTE seule : une action qui écrit puis relit
            # l'agrégat ne doit pas lire des photos préchargées avant l'écriture.
            qs = qs.prefetch_related('medias__attachment')
        # La règle de portée (VTA6 + ACVI8 / D-ACVI-3) vit dans
        # ``selectors.visites_visibles`` : l'assistant lit la même.
        mine = str(self.request.query_params.get('mine', '')).strip()
        return selectors.visites_visibles(
            self.request.user, base=qs, mine=mine in ('1', 'true'))

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        if self.action == 'list':
            # CI #956 (fuzz) — ``lead`` est déclaré entier : ``?lead=null``
            # (ou ``abc``) répond 400 « Entier attendu. », plus un filtre
            # ignoré en silence ; vide = pas de filtre.
            lead = entier_ou_400(
                self.request.query_params.get('lead'), 'lead', maxi=2 ** 31 - 1)
            if lead is not None:
                queryset = queryset.filter(lead_id=lead)
        return queryset

    @extend_schema(
        parameters=[
            OpenApiParameter('mine', OpenApiTypes.STR, required=False),
            OpenApiParameter(
                'lead', {'anyOf': [{'type': 'integer'},
                                   {'type': 'string', 'maxLength': 0}]},
                required=False,
                description="Identifiant du lead : seulement ses visites."),
        ],
        responses={200: _VISITE_LIGNE})
    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.filter_queryset(self.get_queryset()))
        return self.get_paginated_response(
            [selectors.ligne_visite_terrain(visite) for visite in page])

    @extend_schema(
        parameters=[
            OpenApiParameter('lead', _ENTIER_ID, required=False),
            OpenApiParameter('client', _ENTIER_ID, required=False),
            OpenApiParameter('installation', _ENTIER_ID, required=False),
            # Même sens que la liste (``get_queryset``) : ``1``/``true`` =
            # seulement mes visites.
            OpenApiParameter('mine', OpenApiTypes.STR, required=False),
            # Paginée comme la liste (StandardPagination) : le front lit
            # toutes les pages (APRF29, ``lireToutesLesPages``).
            OpenApiParameter('page', {'type': 'integer', 'minimum': 1},
                             required=False),
            OpenApiParameter('page_size',
                             {'type': 'integer', 'minimum': 1},
                             required=False),
        ],
        responses={200: _VISITE_RESUME})
    @action(detail=False, methods=['get'], url_path='resume',
            permission_classes=[ScopedPermission])
    def resume_liste(self, request):
        """AVIS3 — la forme courte « résumé de visite » d'un lead, d'un
        client ou d'un chantier (``?lead=`` / ``?client=`` / ``?installation=``),
        de la plus récente à la plus ancienne, mêmes droits et même portée que
        la liste (``get_queryset``). Réponse paginée comme la liste :
        ``{count, next, previous, results}``, 200 lignes au plus."""
        def entier(nom):
            return entier_ou_400(
                request.query_params.get(nom), nom, maxi=2 ** 31 - 1)

        lignes = selectors.visites_resume(
            request.user.company, lead_id=entier('lead'),
            client_id=entier('client'), installation_id=entier('installation'),
            base=self.get_queryset())
        return self.get_paginated_response(self.paginate_queryset(lignes))

    @extend_schema(responses=_VISITE_CONTEXTE)
    def retrieve(self, request, *args, **kwargs):
        visite = self.get_object()
        services.expirer_assemblage_perime(visite)
        return Response(selectors.contexte_visite_terrain(visite, self.request.user))

    def _agregat(self, visite):
        services.expirer_assemblage_perime(visite)
        return Response(selectors.contexte_visite_terrain(visite, self.request.user))

    # ── Création ─────────────────────────────────────────────────────────────

    @extend_schema(request=VisiteTerrainSerializer,
                   responses={201: _VISITE_CONTEXTE,
                              409: _VISITE_EXISTANTE})
    def create(self, request, *args, **kwargs):
        # Le sérialiseur ne fait que LIRE et BORNER le corps (lead/commercial
        # de la société, date au bon format) ; l'écriture est déléguée.
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        donnees = serializer.validated_data
        # ALEA9 — UNE porte : ``services.planifier_visite``, la même que la
        # fiche lead. Mêmes gardes (date passée, commercial inactif → 400
        # nommant le champ), un rendez-vous EN ATTENTE est DÉPLACÉ au lieu
        # d'être doublé, et le chatter ne porte qu'UNE note (« Visite
        # technique planifiée le … » publiée par ``visite_planifiee`` ; une
        # visite sans date garde « Visite technique créée. »). Le gabarit
        # (AGR412), la cloche de l'assigné (VTA7) et l'événement
        # ``visite_planifiee`` (VISITE-CADENCE) sont posés par le service.
        visite, erreurs = services.planifier_visite(
            donnees['lead'], request.user, donnees.get('date_prevue'),
            commercial=donnees.get('commercial'),
            notes=donnees.get('notes') or '',
            replanifier=True, date_requise=False,
            avertir_existante=not donnees.get('replanifier'),
            assigne_par_defaut=request.user,
            heure_debut=donnees.get('heure_debut'),
            duree_minutes=donnees.get('duree_minutes'))
        if erreurs:
            # CI #997 fuzz : une date déjà passée dépend de l'HORLOGE (état),
            # pas de la forme du corps : 409, même corps ``{date_prevue: […]}``
            # (l'écran l'affiche sous le champ). Toute autre erreur reste 400.
            date_passee = erreurs == {
                'date_prevue': [services.MESSAGE_DATE_PASSEE]}
            return Response(erreurs, status=(
                status.HTTP_409_CONFLICT if date_passee
                else status.HTTP_400_BAD_REQUEST))
        # AVIS6 — chevauchements du technicien : avertissement, jamais refus
        # (contrat ``visite_planifier.json``).
        return Response({
            **selectors.contexte_visite_terrain(visite, self.request.user),
            'conflits': services.conflits_creneau(visite)},
            status=status.HTTP_201_CREATED)

    # ── Garde de lecture seule (VT3 : une visite validée est gelée) ───────────

    def _refus_si_terminee(self, visite, action):
        """ACVI58 — le gel ALEA7 d'une visite terminée (mesures, photos)."""
        refus = services.refus_transition(visite, action)
        return None if refus is None else Response(refus, status=status.HTTP_400_BAD_REQUEST)

    def _refus_si_gelee(self, visite):
        # ENF11 (nocturne 41958593088) : une visite validée ou annulée est
        # gelée par son ÉTAT — le corps était conforme : 409, même corps.
        if visite.modifiable:
            return None
        return Response(
            {'erreurs': {'statut': visite.raison_lecture_seule}},
            status=status.HTTP_409_CONFLICT)

    # ERR-ENF11-FUZZ-VISITES — le PUT rend l'ENTÊTE écrite par le sérialiseur
    # (``super().update``), pas l'agrégat : la réponse publiée le dit.
    @extend_schema(request=NotesVisiteSerializer,
                   responses=VisiteTerrainSerializer)
    def update(self, request, *args, **kwargs):
        # api-fuzz-full 28/10 (ENF11) : un corps non objet (``-9183``) levait
        # ``TypeError`` sur ``'notes' in request.data`` (500) → 400 FR.
        if not isinstance(request.data, dict):
            raise ValidationError({'detail': 'Corps JSON de type objet attendu.'})
        visite = self.get_object()
        if visite.lead.exemple and set(request.data) - {
                'notes', 'retour_terrain'}:
            # Une heure poserait un rendez-vous, un autre assigné la verrait.
            raise ConflitEtat(GESTE_REFUSE)
        refus = self._refus_si_gelee(visite)
        if refus is not None:
            return refus
        # ALEA7 — les notes d'une visite TERMINÉE sont parties au CRM avec le
        # retour terrain : un changement réel est refusé (renvoi BE). Un
        # texte réservé sera ignoré : ce n'est pas un changement.
        for champ in ('notes', 'retour_terrain'):
            if (champ in request.data and (request.data.get(champ) or '')
                    != (getattr(visite, champ) or '')
                    and not textes_reserves.sera_ignore(
                        visite, champ, request.data.get(champ), request.user)):
                refus = services.refus_transition(visite, 'notes')
                if refus is not None:
                    return Response(refus,
                                    status=status.HTTP_400_BAD_REQUEST)
        # VTA7 — on releve l'assigne AVANT l'ecriture : une REASSIGNATION
        # (changement reel d'assigne) previent le nouveau. Un PATCH qui ne
        # touche pas `commercial` ne notifie personne -- sinon chaque
        # correction de notes sonnerait la cloche.
        avant = visite.commercial_id
        # VISITE-CADENCE — on releve aussi la DATE PREVUE avant l'ecriture :
        # une RE-PLANIFICATION (« finalement jeudi ») doit recaler la
        # confirmation de la veille et le debrief du lendemain. Un PATCH qui
        # ne touche pas la date n'emet rien -- sinon chaque correction de
        # notes reprogrammerait le suivi du lead.
        date_avant = visite.date_prevue
        creneau_avant = (visite.heure_debut, visite.duree_minutes)
        reponse = super().update(request, *args, **kwargs)
        visite.refresh_from_db()
        date_changee = (visite.date_prevue != date_avant
                        and visite.date_prevue is not None)
        # ``_deplacer_visite`` prévient déjà l'assigné : une seule notification.
        if visite.commercial_id != avant and not date_changee:
            services.notifier_assignation(visite, acteur=request.user)
        if visite.date_prevue is None and date_avant is not None:
            # ACVI60 — date vidée : c'est une annulation, jamais un silence.
            services.annuler_visite(visite, request.user, jour=date_avant)
            reponse.data.update(statut=visite.statut, notes=visite.notes)
        elif date_changee:
            # ACVI71 — LA porte de déplacement (ligne « déplacé du … au … »,
            # gabarit recalé, ``visite_planifiee``) : elle compare à l'ancienne
            # date, que le sérialiseur vient d'écraser.
            nouvelle = visite.date_prevue
            visite.date_prevue = date_avant
            services._deplacer_visite(visite, request.user, nouvelle, None, '')
            reponse.data['notes'] = visite.notes
        elif (visite.heure_debut, visite.duree_minutes) != creneau_avant:
            # AVIS5 — l'heure seule a bougé : le rendez-vous d'agenda la suit.
            services.synchroniser_rdv(visite, request.user)
        if date_changee or (visite.heure_debut,
                            visite.duree_minutes) != creneau_avant:
            reponse.data['conflits'] = services.conflits_creneau(visite)  # AVIS6
        return reponse

    # ── Photos par slot ──────────────────────────────────────────────────────

    @extend_schema(
        request={'multipart/form-data': PhotoVisiteSerializer},
        responses=_VISITE_CONTEXTE)
    @action(detail=True, methods=['post'], url_path='photos',
            parser_classes=[MultiPartParser])
    def photos(self, request, pk=None):
        """Ajoute UNE photo dans un slot NOMMÉ de la checklist."""
        visite = self.get_object()
        refus = self._refus_si_gelee(visite) or self._refus_si_terminee(visite, 'photos')
        if refus is not None:
            return refus

        slot_code = (request.data.get('slot_code') or '').strip()
        # AGR412 — la garde lit le gabarit de LA visite.
        codes = checklist.codes_slots(visite.gabarit,
                                      **selectors.contexte_checklist(visite))
        if slot_code not in codes:
            # Un slot du vocabulaire publié mais étranger au gabarit de CETTE
            # visite est un ÉTAT (409) ; hors vocabulaire : 400.
            return _erreur(
                'slot_code',
                f'Emplacement photo inconnu « {slot_code} ». La checklist ne '
                'connaît que : ' + ', '.join(sorted(codes)) + '.',
                status.HTTP_409_CONFLICT if slot_code in _SLOTS_TOUS_GABARITS
                else status.HTTP_400_BAD_REQUEST)
        gps_lat, message = _coordonnee(request.data.get('gps_lat'), LIMITE_LAT)
        if message:
            return _erreur('gps_lat', message)
        gps_lng, message = _coordonnee(request.data.get('gps_lng'), LIMITE_LNG)
        if message:
            return _erreur('gps_lng', message)
        commentaire = (request.data.get('commentaire') or '').strip()
        if '\x00' in commentaire:
            return _erreur('commentaire', 'Le caractère nul est interdit.')
        fichier = request.FILES.get('fichier')
        if fichier is None:
            return _erreur('fichier', 'Aucun fichier reçu.')

        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Attachment
        from apps.records.storage import store_attachment

        meta, message = store_attachment(fichier, company=request.user.company)
        if message:
            return _erreur('fichier', message)
        if meta['mime'] not in MIMES_PHOTO:
            return _erreur(
                'fichier',
                'Une photo de visite doit être une image (PNG, JPEG ou WebP).')

        # La pièce jointe cible le LEAD : elle reste visible dans le panneau
        # de pièces jointes existant — jamais un second magasin de fichiers.
        content_type = ContentType.objects.get(app_label='crm', model='lead')
        attachment = Attachment.objects.create(
            company=request.user.company, content_type=content_type,
            object_id=visite.lead_id, uploaded_by=request.user, **meta)

        nouvelle = VisiteMedia.objects.create(
            company=request.user.company, visite=visite, attachment=attachment,
            slot_code=slot_code, commentaire=commentaire,
            gps_lat=gps_lat, gps_lng=gps_lng)
        # ALEA12 — la nouvelle photo REMPLACE une photo « à refaire » du même
        # slot : le terrain reprend la photo, il n'a pas à supprimer l'autre
        # à la main avant de pouvoir « Terminer » (chemin UI réel, et la file
        # hors-ligne ``PHOTO_VISITE`` arrive aussi ici).
        services.remplacer_photo_a_refaire(visite, slot_code,
                                           nouvelle=nouvelle)
        # ALEA14 — une photo toiture de plus : l'assemblage est périmé.
        services.invalider_assemblage_si_toiture(visite, slot_code)
        _marquer_en_cours(visite)
        return self._agregat(visite)

    @extend_schema(responses={200: _VISITE_CONTEXTE}, parameters=[OpenApiParameter(
        'media_id', int, OpenApiParameter.PATH,
        description='Identifiant du VisiteMedia à retirer.')])
    @action(detail=True, methods=['delete'],
            url_path=r'photos/(?P<media_id>[^/.]+)')
    def supprimer_photo(self, request, pk=None, media_id=None):
        visite = self.get_object()
        refus = self._refus_si_gelee(visite) or self._refus_si_terminee(visite, 'photos')
        if refus is not None:
            return refus
        media = visite.medias.filter(pk=media_id).first()
        if media is None:
            return _erreur('media_id', 'Cette photo n’existe pas sur cette '
                                       'visite.', status.HTTP_404_NOT_FOUND)
        services.supprimer_media(media)
        # ALEA14 — la suppression a pu remettre l'assemblage à zéro.
        visite.refresh_from_db()
        return self._agregat(visite)

    @extend_schema(
        request=AnnotationPhotoSerializer, responses={200: _VISITE_CONTEXTE},
        extensions=_CORPS_OBLIGATOIRE_ANNOTATION,
        parameters=[OpenApiParameter(
            'media_id', int, OpenApiParameter.PATH,
            description='Identifiant du VisiteMedia à annoter.')])
    @action(detail=True, methods=['patch'],
            url_path=r'photos/(?P<media_id>[^/.]+)/annotation',
            parser_classes=[JSONParser],
            permission_classes=[ScopedPermission])
    def annoter_photo(self, request, pk=None, media_id=None):
        """AVIS44 — pose (ou efface, ``formes: []``) la couche d'annotation
        d'UNE photo ; la pièce jointe d'origine n'est jamais modifiée.

        Permis tant que la visite n'est pas gelée (validée ou annulée) — y
        compris une visite terminée, que le bureau d'études relit.
        """
        visite = self.get_object()
        refus = self._refus_si_gelee(visite)
        if refus is not None:
            return refus
        if not isinstance(request.data, dict) or 'formes' not in request.data:
            return _erreur('formes', 'Le champ « formes » (liste) est requis.')
        media = None
        if str(media_id).isdigit() and len(str(media_id)) <= 9:
            media = visite.medias.filter(pk=int(media_id)).first()
        if media is None:
            return _erreur('media_id', 'Cette photo n’existe pas sur cette '
                                       'visite.', status.HTTP_404_NOT_FOUND)
        propre, message = annotation_photo.valider(
            textes_reserves.proteger_annotation(
                media, request.data.get('formes'), request.user))
        if message:
            return _erreur('formes', message)
        annotation_photo.enregistrer(media, propre)
        return self._agregat(visite)

    # ── Mesures par catégorie ────────────────────────────────────────────────

    @extend_schema(request=MesuresSerializer, responses=_VISITE_CONTEXTE,
                   extensions=_CORPS_OBLIGATOIRE_MESURES)
    @action(detail=True, methods=['patch'], url_path='mesures')
    def mesures(self, request, pk=None):
        """Enregistre les mesures d'UNE catégorie, champ par champ."""
        visite = self.get_object()
        refus = self._refus_si_gelee(visite) or self._refus_si_terminee(visite, 'mesures')
        if refus is not None:
            return refus

        # ERR-ENF11-FUZZ-VISITES — un corps tableau n'a pas de ``.get`` et une
        # catégorie non texte pas de ``.strip`` (500) : 400 qui nomme le champ.
        if not hasattr(request.data, 'get'):
            return _erreur('corps', 'Un objet JSON est attendu.')
        categorie = request.data.get('categorie') or ''
        if not isinstance(categorie, str):
            return _erreur('categorie', 'La catégorie doit être un texte.')
        categorie = categorie.strip()
        visite, erreurs = services.enregistrer_mesures(
            visite, categorie, request.data.get('valeurs'), request.user)
        if erreurs:
            # Une catégorie de l'union des gabarits mais étrangère à celui de
            # CETTE visite, ou des clés absentes de la catégorie (le
            # vocabulaire dépend du gabarit et du contexte de LA visite, que
            # le schéma ne peut pas énumérer) : un ÉTAT, 409 ; une valeur
            # refusée pour un champ connu : 400.
            etat = str(erreurs.get('categorie', '')).startswith(
                services.CATEGORIE_MESURES_INCONNUE) and (
                categorie in _CATEGORIES_TOUS_GABARITS) or all(
                str(message).startswith(services.CHAMP_MESURE_INCONNU)
                for message in erreurs.values())
            return Response({'erreurs': erreurs}, status=(
                status.HTTP_409_CONFLICT if etat
                else status.HTTP_400_BAD_REQUEST))
        return self._agregat(visite)

    # -- VTA6 : PROGRESSION TERRAIN (deux boutons au pouce) -------------------
    #
    # "En route" puis "Arrive". L'heure vient TOUJOURS du serveur : un
    # telephone dont l'horloge derive (ou qu'on avance expres) ne peut pas
    # ecrire une heure d'arrivee. Les deux actions sont IDEMPOTENTES -- un
    # double tap dans une zone a reseau faible ne repousse pas le jalon -- et
    # reservees a l'ASSIGNE : un valideur voit la journee de son equipe, il ne
    # pointe pas l'arrivee a la place du commercial qui roule.

    def _refus_si_pas_l_assigne(self, visite):
        if visite.commercial_id == self.request.user.id:
            return None
        return _erreur(
            'commercial',
            "Seul le commercial assigne a cette visite peut pointer sa "
            "progression sur le terrain.",
            status.HTTP_403_FORBIDDEN)

    @extend_schema(request=None, responses=_VISITE_CONTEXTE)
    @action(detail=True, methods=['post'], url_path='demarrer-route')
    def demarrer_route(self, request, pk=None):
        """Pointe le DEPART vers le site (horodatage serveur, idempotent)."""
        visite = self.get_object()
        refus = self._refus_si_gelee(visite) or self._refus_si_pas_l_assigne(
            visite)
        if refus is not None:
            return refus
        services.pointer_depart(visite)  # AVIS32 — même geste hors ligne
        return self._agregat(visite)

    @extend_schema(
        request=inline_serializer('VisiteArriverCorps', {
            'lat': serializers.DecimalField(
                max_digits=9, decimal_places=6, required=False,
                allow_null=True, min_value=-LIMITE_LAT, max_value=LIMITE_LAT),
            'lng': serializers.DecimalField(
                max_digits=9, decimal_places=6, required=False,
                allow_null=True, min_value=-LIMITE_LNG, max_value=LIMITE_LNG),
            'precision_m': serializers.IntegerField(
                required=False, allow_null=True, min_value=0, max_value=100000),
        }),
        responses=_VISITE_CONTEXTE)
    @action(detail=True, methods=['post'], url_path='arriver')
    def arriver(self, request, pk=None):
        """Pointe l'ARRIVEE sur le site (horodatage serveur, idempotent).

        Ne reclame PAS que "En route" ait ete pointe : un commercial deja sur
        place quand il ouvre l'app doit pouvoir dire qu'il est arrive -- lui
        refuser l'arrivee parce qu'il a oublie un bouton serait une donnee
        perdue pour rien. Le depart reste alors simplement ``null``, ce qui est
        la verite.

        AVIS7 — le corps PEUT porter la position du téléphone
        (``{lat, lng, precision_m}``) : jamais exigée ; une valeur hors bornes
        est refusée en 400 nommant son champ, AVANT toute écriture ; une
        position déjà posée n'est jamais réécrite (même idempotence que
        l'heure d'arrivée).
        """
        visite = self.get_object()
        refus = self._refus_si_gelee(visite) or self._refus_si_pas_l_assigne(
            visite)
        if refus is not None:
            return refus
        corps = request.data if isinstance(request.data, dict) else {}
        # AVIS37 — le front envoie ``{gps: {lat, lng, precision_m}}`` ; la forme
        # à plat reste acceptée (l'objet ``gps`` est prioritaire).
        if isinstance(corps.get('gps'), dict):
            corps = corps['gps']
        lat, message = _coordonnee(corps.get('lat'), LIMITE_LAT)
        if message:
            return _erreur('lat', message)
        lng, message = _coordonnee(corps.get('lng'), LIMITE_LNG)
        if message:
            return _erreur('lng', message)
        precision, message = _precision_gps(corps.get('precision_m'))
        if message:
            return _erreur('precision_m', message)
        # AVIS32 — même geste que le rejeu hors ligne (``visite.jalon``).
        services.pointer_arrivee(visite, lat, lng, precision)
        return self._agregat(visite)

    # ── VISITE-CADENCE — la QUALIFICATION de fin de visite ───────────────────
    #
    # Ordre fondateur du 15/09/2026 : avant de repartir, le commercial terrain
    # dit ce qu'il a compris du client. C'est la seule lecture que quelqu'un
    # ait faite CHEZ LUI, et c'est elle qui décide de la suite commerciale (le
    # débrief se cale sur le moment de rappel choisi ici, et devient « préparer
    # le devis modifié » si le devis doit être repris).
    #
    # Réservée à l'ASSIGNÉ, comme les jalons de progression : un valideur voit
    # la journée de son équipe, il ne qualifie pas un client qu'il n'a pas vu.
    # Gelée par VT3 comme toute autre écriture.

    # ERR-ENF11-FUZZ-VISITES — le corps est OBLIGATOIRE (six champs requis) :
    # un dict ``request=`` ne pose pas ``required: true``, le fuzz omettait le
    # corps (conforme) et recevait 400 « champ obligatoire ». L'extension
    # (règle exigeante) rend le corps requis.
    @extend_schema(request={'application/json': _schema_qualification()},
                   responses=_VISITE_CONTEXTE,
                   extensions={EXTENSION_CORPS_RESSERRE: {
                       'required': [*vocabulaire_qualification.CHOIX]}})
    @action(detail=True, methods=['post'], url_path='qualification')
    def qualification(self, request, pk=None):
        """Enregistre la qualification de fin de visite (vocabulaire fermé)."""
        visite = self.get_object()
        refus = self._refus_si_gelee(visite) or self._refus_si_pas_l_assigne(
            visite)
        if refus is not None:
            return refus
        # ALEA7 — une visite TERMINÉE a déjà envoyé sa qualification au CRM :
        # la corriger passe par un renvoi du bureau d'études.
        refus = services.refus_transition(visite, 'qualification')
        if refus is not None:
            return Response(refus, status=status.HTTP_400_BAD_REQUEST)
        visite, erreurs = services.enregistrer_qualification(
            visite, request.data, request.user)
        if erreurs:
            return Response({'erreurs': erreurs},
                            status=status.HTTP_400_BAD_REQUEST)
        return self._agregat(visite)

    # ── Transition « terminer » (gate de complétude SERVEUR) ─────────────────

    @extend_schema(request=None, responses=_VISITE_CONTEXTE)
    @action(detail=True, methods=['post'], url_path='terminer')
    def terminer(self, request, pk=None):
        visite = self.get_object()
        if visite.lead.exemple:
            return self._agregat(
                services.terminer_a_blanc(visite, request.user))
        refus = self._refus_si_gelee(visite)
        if refus is not None:
            return refus
        # CADV133 — ``{"constat": true}`` : « Visite faite » sans relevé (même
        # action, aucune transition ni permission nouvelle).
        if isinstance(request.data, dict) and request.data.get('constat') is True:
            constatee, refus = services.constater_visite_faite(visite, request.user)
            if refus:
                return Response({'detail': refus}, status=status.HTTP_409_CONFLICT)
            return self._agregat(constatee)
        # AVIS32 — LE geste « terminer » (garde de complétude, idempotence,
        # effets) vit dans le service, partagé avec le rejeu hors ligne.
        terminee, manquants = services.terminer_visite(visite, request.user)
        if manquants:
            # ERR-ENF11-FUZZ-VISITES — la requête est bien formée, c'est
            # l'ÉTAT de la visite (complétude) qui empêche : 409, même corps.
            message = services.message_terminer_incomplet(manquants)
            return Response({'manquants': manquants, 'message': message,
                             'detail': message},
                            status=status.HTTP_409_CONFLICT)
        return self._agregat(terminee)

    # ── VT3 — Feu vert du bureau d'études ────────────────────────────────────

    @extend_schema(request=None, responses=_VISITE_CONTEXTE)
    @action(detail=True, methods=['post'], url_path='valider')
    def valider(self, request, pk=None):
        """Feu vert calepinage — réservé au code ``visites_valider``."""
        visite = self.get_object()
        # ALEA6 — la table des transitions (services.TRANSITIONS) : seule une
        # visite TERMINÉE et COMPLÈTE reçoit le feu vert.
        refus = services.refus_transition(visite, 'valider')
        if refus is not None:
            # ERR-ENF11-FUZZ-VISITES — transition hors table : conflit d'état.
            return Response(refus, status=status.HTTP_409_CONFLICT)
        services.valider_visite(visite, request.user)
        return self._agregat(visite)

    @extend_schema(request=VisiteRenvoiSerializer, responses=_VISITE_CONTEXTE)
    @action(detail=True, methods=['post'], url_path='renvoyer')
    def renvoyer(self, request, pk=None):
        """Renvoie la visite au commercial, avec ce qu'il doit refaire."""
        visite = self.get_object()
        serializer = VisiteRenvoiSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({'erreurs': serializer.errors},
                            status=status.HTTP_400_BAD_REQUEST)
        # ALEA6 — un brouillon (ou une visite déjà « à refaire ») ne se
        # renvoie pas : seule une visite terminée ou validée a été revue.
        refus = services.refus_transition(visite, 'renvoyer')
        if refus is not None:
            # ERR-ENF11-FUZZ-VISITES — transition hors table : conflit d'état.
            return Response(refus, status=status.HTTP_409_CONFLICT)
        donnees = serializer.validated_data
        message = services.renvoyer_visite(
            visite, request.user,
            photos=donnees['photos'], mesures=donnees['mesures'],
            motif=donnees['motif'])
        if message:
            return _erreur('photos', message)
        return self._agregat(visite)

    # ── VT9 — Toit assemblé (panorama serveur) + VT11 calage ─────────────────

    @extend_schema(request=None, responses=_VISITE_CONTEXTE)
    @action(detail=True, methods=['post'], url_path='assembler-photos')
    def assembler_photos(self, request, pk=None):
        """Lance l'assemblage des photos du toit (tâche Celery).

        Réponse IMMÉDIATE avec ``photo_toit.assemblage_etat = 'en_cours'`` ;
        l'écran suit l'avancement en relisant l'agrégat (le GET est le
        polling — aucun second endpoint d'état à tenir synchrone).
        """
        visite = self.get_object()
        refus = self._refus_si_gelee(visite)
        if refus is not None:
            return refus
        visite.assemblage_etat = VisiteTerrain.Assemblage.EN_COURS
        visite.assemblage_erreur = ''
        visite.assemblage_demande_le = timezone.now()
        visite.save(update_fields=['assemblage_etat', 'assemblage_erreur',
                                   'assemblage_demande_le'])

        from .tasks import assembler_photos_toit_task

        try:
            assembler_photos_toit_task.delay(visite.pk)
        except Exception:  # pragma: no cover - courtier indisponible
            # Sans courtier, on exécute en ligne plutôt que de laisser la
            # visite bloquée « en cours » pour toujours.
            logger.warning("assembler photos : échec ignoré, comportement dégradé", exc_info=True)
            assembler_photos_toit_task(visite.pk)
        visite.refresh_from_db()
        return self._agregat(visite)

    @extend_schema(responses={(200, 'image/png'): OpenApiTypes.BINARY, 404: None,
                              409: OpenApiResponse(description='Aucune image assemblée.')})
    @action(detail=True, methods=['get'], url_path='photo-toit')
    def photo_toit(self, request, pk=None):
        """Sert l'image assemblée par le proxy Django (jamais MinIO direct).

        ENF47 (api-fuzz-full 42017839549) — visite d'une autre société ou
        absente : 404 (``get_object``) ; visite de la société SANS image (ou
        objet manquant) : 409, son état s'y oppose (même règle que
        ``devis/{id}/roof-image/fichier``) — c'était un 404 « introuvable »."""
        from django.http import HttpResponse

        from apps.records.storage import fetch_attachment

        visite = self.get_object()
        if not visite.photo_toit_key:
            return _erreur('photo_toit', "Aucune image de toit assemblée pour "
                                         'cette visite.',
                           status.HTTP_409_CONFLICT)
        data, message = fetch_attachment(visite.photo_toit_key)
        if message:
            return _erreur('photo_toit', message, status.HTTP_409_CONFLICT)
        return HttpResponse(data, content_type='image/png')

    @extend_schema(request=CalageSerializer, responses=_VISITE_CONTEXTE,
                   extensions=_CORPS_OBLIGATOIRE_CALAGE)
    @action(detail=True, methods=['patch'], url_path='calage')
    def calage(self, request, pk=None):
        """VT11 — enregistre les 4 coins du drapage sur le contour du toit.

        ACAL202 — la forme est jugée par LE validateur unique du noyau
        (``core.calepinage.calage.valider_quatre_coins``, partagé avec le
        calage des photos de site du calepinage) : coins confondus, alignés
        ou croisés sont refusés en nommant ``texture_calage``.
        """
        from core.calepinage.calage import CalageInvalide, valider_quatre_coins

        visite = self.get_object()
        refus = self._refus_si_gelee(visite)
        if refus is not None:
            return refus
        if (not isinstance(request.data, dict)
                or 'texture_calage' not in request.data):
            return _erreur('texture_calage',
                           'Le champ texture_calage est obligatoire '
                           '(null pour effacer le calage).')
        calage = request.data.get('texture_calage')
        if calage is None:
            visite.texture_calage = None
            visite.save(update_fields=['texture_calage'])
            return self._agregat(visite)
        try:
            normalise = valider_quatre_coins(calage)
        except CalageInvalide as refus_calage:
            # Géométrie (coins confondus, alignés, croisés) : règle entre les
            # quatre coins que le schéma ne dit pas -> 409.
            return _erreur('texture_calage', str(refus_calage),
                           status.HTTP_409_CONFLICT)
        visite.texture_calage = normalise
        visite.save(update_fields=['texture_calage'])
        return self._agregat(visite)

    # ── Copilote vague 2 — lectures et gestes de l'assistant ─────────────────
    #
    # Les formes sont celles de ``contract_samples/assistant_*.json`` et
    # ``visite_annuler.json`` (construites par ``assistant.py``) ; la portée est
    # celle de l'écran (``selectors.visites_visibles``). Un refus nomme son
    # champ : ``{detail, field, code}``.

    @extend_schema(parameters=_PARAMETRES_AGENDA,
                   responses={200: _AGENDA_ASSISTANT, 400: _ERREUR_ASSISTANT,
                              409: _ERREUR_ASSISTANT})
    @action(detail=False, methods=['get'], url_path='agenda',
            permission_classes=[ScopedPermission])
    def agenda(self, request):
        """VIS3 — l'agenda des visites (carte ``liste_visites``) : totaux de la
        fenêtre et lignes compactes ; lecture ``visites_voir``."""
        try:
            return Response(assistant.agenda(
                request.user, request.query_params, timezone.localdate()))
        except assistant.ErreurAssistant as erreur:
            return Response(erreur.corps(), status=erreur.statut)

    @extend_schema(responses={200: _RESUME_ASSISTANT, 404: _ERREUR_ASSISTANT})
    @action(detail=True, methods=['get'], url_path='resume',
            permission_classes=[ScopedPermission])
    def resume(self, request, pk=None):
        """VIS4 — la fiche COMPACTE d'une visite (carte ``fiche_visite``, ≤ 1,5 Ko) :
        jalons, complétude, qualification, retour terrain, photos à refaire.
        Hors portée ou autre société : 404, comme le détail."""
        return Response(assistant.resume_visite(self.get_object()))

    @extend_schema(
        parameters=[OpenApiParameter(
            'jours', {'type': 'integer', 'minimum': 1,
                      'maximum': selectors.PERIODE_DELAIS_MAX_JOURS},
            OpenApiParameter.QUERY, required=False,
            description='Période en jours (défaut 30).')],
        responses={200: _DELAIS_VISITES})
    @action(detail=False, methods=['get'], url_path='delais',
            permission_classes=[ScopedPermission])
    def delais(self, request):
        """AVIS300 — le tableau de bord des DÉLAIS du responsable
        (``contract_samples/delais.json``) : délais lead → visite planifiée →
        réalisée → validée → premier devis, médiane et 80e centile, et dossiers
        en retard. Lecture ``visites_voir`` + ``visites_valider`` ; aucun prix."""
        if not _user_has_or_legacy(request.user, 'visites_valider'):
            return Response(
                {'detail': "Réservé au responsable des visites."},
                status=status.HTTP_403_FORBIDDEN)
        jours = entier_ou_400(
            request.query_params.get('jours'), 'jours',
            defaut=selectors.PERIODE_DELAIS_DEFAUT_JOURS, mini=1)
        if jours > selectors.PERIODE_DELAIS_MAX_JOURS:
            raise ValidationError({'jours': ['Valeur hors plage.']})
        return Response(selectors.delais_visites(request.user, jours))

    @extend_schema(parameters=_PARAMETRES_CHARGE,
                   responses={200: _CHARGE_ASSISTANT, 400: _ERREUR_ASSISTANT,
                              409: _ERREUR_ASSISTANT})
    @action(detail=False, methods=['get'], url_path='charge',
            permission_classes=[ScopedPermission])
    def charge(self, request):
        """VIS5 — « qui peut faire la visite ? » : la CHARGE de chaque assignable
        au jour près (visites, interventions de chantier, indisponibilité). Une
        visite n'a qu'une date : aucune heure ni trajet n'est calculé."""
        try:
            return Response(assistant.charge_equipe(
                request.user, request.query_params, timezone.localdate()))
        except assistant.ErreurAssistant as erreur:
            return Response(erreur.corps(), status=erreur.statut)

    @extend_schema(request=VisiteAnnulerSerializer,
                   responses={200: _RESUME_ASSISTANT, 400: _ERREUR_ASSISTANT,
                              404: _ERREUR_ASSISTANT, 409: _ERREUR_ASSISTANT})
    @action(detail=True, methods=['post'], url_path='annuler',
            permission_classes=[ScopedPermission])
    def annuler(self, request, pk=None):
        """VIS7 — annule un rendez-vous de visite EN ATTENTE (brouillon daté,
        jamais commencé), motif obligatoire : la visite passe ``annulee`` (gelée,
        ses photos restent), sa date est vidée, l'assigné est prévenu, le
        rendez-vous d'agenda est annulé et le lead compensé — par la porte
        d'annulation existante, jamais un DELETE. Réponse : la fiche compacte."""
        visite = self.get_object()
        corps = VisiteAnnulerSerializer(data=request.data)
        refus = None if corps.is_valid() else assistant.refus_motif()
        refus = refus or assistant.refus_annulation(visite)
        if refus is not None:
            return Response(refus.corps(), status=refus.statut)
        services.annuler_visite(visite, request.user, motif=corps.validated_data['motif'])
        return Response(assistant.resume_visite(visite))

    @extend_schema(responses={200: _MESSAGES_CLIENT})
    @action(detail=True, methods=['get'], url_path='messages-client',
            permission_classes=[ScopedPermission])
    def messages_client(self, request, pk=None):
        """AVIS9 (D-VIS-3) — les quatre messages client de la visite
        (confirmation, rappel la veille, « en route », compte rendu), FR +
        darija, avec leur lien wa.me construit par le serveur. Rien n'est
        envoyé. Rôle sans ``client_pii_voir`` : liens ``null`` (aucun numéro
        ne sort — même règle que ``crm.serializers.pii_masquee_pour``)."""
        visite = self.get_object()
        masquer = not getattr(request.user, 'can_view_client_pii', True)
        return Response({'messages': services.messages_client(
            visite, request.user, masquer_numero=masquer)})

    @extend_schema(
        # CI #1601 — le type est DÉCLARÉ (chaîne, les quatre types servis) :
        # drf-spectacular ne le devinait pas (aucun champ du modèle).
        parameters=[OpenApiParameter(
            'type_message', OpenApiTypes.STR, OpenApiParameter.PATH,
            enum=services.types_message_client())],
        # Mêmes libellés que ``crm.MessageTemplate.Langue`` : le schéma
        # réutilise ``LangueEnum`` (pas de nouvelle énumération « langue »).
        request=inline_serializer('VisiteMessageClientJournaliserCorps', {
            'langue': serializers.ChoiceField(
                choices=_CHOIX_LANGUE_MESSAGE, required=False)}),
        responses={201: inline_serializer(
            'VisiteMessageClientJournalise', {
                'type': serializers.CharField(),
                'langue': serializers.CharField(),
                'activite': serializers.IntegerField()})})
    @action(detail=True, methods=['post'],
            url_path=r'messages-client/(?P<type_message>[^/.]+)/journaliser',
            permission_classes=[ScopedPermission])
    def journaliser_message_client(self, request, pk=None, type_message=None):
        """AVIS9 — le message ``type_message`` a été ouvert dans WhatsApp :
        UNE ligne au chatter du LEAD (par ``crm``), rien d'autre n'est écrit.
        Type inconnu : 400 nommant ``type`` ; langue inconnue : 400 nommant
        ``langue`` (défaut ``fr``)."""
        visite = self.get_object()
        if type_message not in services.types_message_client():
            return _erreur('type', 'Type de message inconnu : '
                           + ', '.join(services.types_message_client()) + '.')
        corps = request.data if isinstance(request.data, dict) else {}
        langue = corps.get('langue') or 'fr'
        if langue not in services.LANGUES_MESSAGE_CLIENT:
            return _erreur('langue', 'Langue inconnue : fr ou darija.')
        activite = services.journaliser_message_client(
            visite, request.user, type_message, langue)
        return Response({'type': type_message, 'langue': langue,
                         'activite': activite.pk},
                        status=status.HTTP_201_CREATED)


#: AVIS32 — validateurs GPS déplacés dans le service (partagés avec le rejeu
#: hors ligne du jalon « arriver ») ; alias gardés pour la prise de vue.
_coordonnee = services.coordonnee_gps
_precision_gps = services.precision_gps


#: VTA10 — alias du service (source unique, partagée avec le rejeu hors-ligne).
_marquer_en_cours = services.marquer_en_cours


# -- VTA6 : "MA JOURNEE", L'ACCUEIL DE L'APP ---------------------------------
#
# Recherche field-service : l'ecran d'accueil d'un terrain est SA JOURNEE, pas
# un tableau de bord. Endpoint LITTERAL du contrat VTA0
# (``apps/visites/contract_samples/ma_journee.json``) :
# ``GET /api/django/visites/ma-journee/`` -- un segment de MODULE, pas une
# ressource du routeur, d'ou un ``path()`` explicite dans ``urls.py``.

class MaJourneeView(LectureSansMontantMixin, APIView):
    """Les visites du JOUR + celles EN RETARD de l'appelant.

    Portee, dans cet ordre et toujours cote serveur :

    1. la SOCIETE (``request.user.company``) -- jamais lue du corps ni de la
       query ;
    2. la portee dure "mes visites" : sans ``visites_valider``, on ne voit que
       ``commercial=self``. Un valideur voit sa propre journee par defaut et
       celle de l'EQUIPE avec ``?tous=1`` -- un elargissement qu'un terrain ne
       peut pas s'accorder, puisqu'il est conditionne a la permission.

    La date vient de l'horloge SERVEUR dans le fuseau du projet
    (``timezone.localdate()``) : le telephone ne choisit pas quel jour on est.
    """

    permission_classes = [HasPermissionOrLegacy('visites_voir')]

    @extend_schema(
        parameters=[OpenApiParameter(
            'tous', {'type': 'string', 'enum': ['', '0', '1', 'true', 'false']},
            OpenApiParameter.QUERY,
            description=("Reserve aux porteurs de visites_valider : la "
                         "journee de toute l'equipe au lieu de la sienne."))],
        responses=inline_serializer(
            name='VisitesMaJournee',
            fields={
                'date': serializers.CharField(),
                'en_retard_count': serializers.IntegerField(),
                'visites': serializers.ListField(
                    child=serializers.DictField()),
            }))
    def get(self, request):
        visites = (VisiteTerrain.objects
                   .select_related('lead', 'commercial')
                   .prefetch_related('medias__attachment')
                   .filter(company=request.user.company))
        brut = str(request.query_params.get('tous', '')).strip().lower()
        if brut not in ('', '0', '1', 'true', 'false'):
            raise ValidationError({'tous': 'Booléen attendu (true/false).'})
        tous = brut in ('1', 'true')
        if not (tous and _user_has_or_legacy(request.user,
                                             'visites_valider')):
            visites = visites.filter(commercial=request.user)
        return Response(selectors.ma_journee(
            visites, aujourdhui=timezone.localdate()))


# -- VTA16 : CHOISIR LE CLIENT D'UNE VISITE A PLANIFIER ----------------------
#
# L'ecran "Planifier une visite" doit retrouver un lead par son nom ou son
# telephone. Il ne tape PAS la liste CRM : il tape cet endpoint, qui sert
# EXACTEMENT {id, nom, ville, telephone} et rien d'autre (ni email, ni etape de
# pipeline, ni montant) via `apps.crm.selectors.rechercher_leads_minimal` --
# frontiere M3, jamais les models du CRM.
#
# La PORTE est portee par L'ENDPOINT (`visites_valider`), pas par l'ecran : un
# commercial terrain qui ne planifie pas ne doit pas pouvoir enumerer le
# fichier leads au moteur de recherche. Un ecran qui cache le champ ne protege
# rien -- la garde est ici, cote serveur (AUD421 : la permission est NOMMEE sur
# la vue, jamais devinee).

class LeadsRechercheView(LectureSansMontantMixin, APIView):
    """Recherche lead MINIMALE, bornee societe — contrat `leads_recherche`."""

    permission_classes = [HasPermissionOrLegacy('visites_valider')]

    @extend_schema(
        parameters=[
            OpenApiParameter(
                'q', {'type': 'string', 'pattern': MOTIF_SANS_NUL},
                location=OpenApiParameter.QUERY,
                description=('Terme recherche dans le nom, le prenom, la '
                             'ville OU le telephone. '
                             'Vide : aucun resultat (on n’enumere pas '
                             'l’annuaire).')),
            OpenApiParameter(
                'limit', {'anyOf': [{'type': 'integer'},
                                    {'type': 'string', 'maxLength': 0}]},
                OpenApiParameter.QUERY,
                description='Nombre maximum de resultats (defaut 10, max 50).'),
        ],
        responses=inline_serializer(
            name='VisitesLeadsRecherche',
            fields={'results': serializers.ListField(
                child=serializers.DictField())}))
    def get(self, request):
        from apps.crm import selectors as crm_selectors

        # ENF11 — ``limit`` est un entier : « null », « abc » → 400 nommant
        # le paramètre (avant, la valeur était ignorée et la réponse 200).
        limite = request.query_params.get('limit')
        if limite not in (None, ''):
            try:
                # Forme exacte du schéma : ``int()`` lit « 5_0 », « +5 »,
                # « 5 » entouré de blancs ou des chiffres non latins.
                if not (limite.isascii() and limite.lstrip('-').isdigit()):
                    raise ValueError(limite)
                int(limite)
            except (TypeError, ValueError):
                raise ValidationError(
                    {'limit': 'Un entier est attendu (1 à 50).'})
        terme = request.query_params.get('q')
        if terme and '\x00' in terme:
            # Postgres refuse le caractère nul dans un littéral (500).
            raise ValidationError({'q': 'Caractère nul interdit.'})
        # ACRM30 — bornée aux leads visibles de l'appelant. Correction T2 —
        # l'aide dit « nom, ville, téléphone » : la ville est cherchée aussi.
        return Response({'results': crm_selectors.rechercher_leads_minimal(
            request.user.company,
            terme,
            limit=limite or 10,
            user=request.user,
            par_ville=True)})


# AVIS29-30 (D-VIS-4) — signature du client et compte rendu PDF : actions
# attachées à ``VisiteTerrainViewSet`` par leur propre module (patron de
# ``apps/calepinage/views/documents.py``). Importé APRÈS la classe.
from . import views_compte_rendu  # noqa: E402,F401
