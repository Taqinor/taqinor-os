"""SPL74 — cadence de relance : RelanceEtapeViewSet (cockpit des relances),
MessageTemplateViewSet et leurs aides, déplacés de ``views.py`` à
l'identique (move only).

Nom imposé ``cadence_views.py`` : ``core/action_permission_scan.py`` ne lit que
``views.py``, ``views/`` ou ``*_views.py``. Règle d'import : ce module
n'importe JAMAIS ``views.py`` (``views.py`` importe ce module, jamais
l'inverse).
"""
import logging

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    extend_schema, extend_schema_field, extend_schema_view, inline_serializer)
from rest_framework import serializers as drf_serializers
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, NotFound
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from core.mixins import TenantMixin
from .models import LeadActivity, RelanceEtape
from .serializers_cadence import RelanceEtapeSerializer
# ``urls.py`` importe la classe d'ici : elle reste visible après son déplacement.
from .modeles_message_views import MessageTemplateViewSet  # noqa: F401
from . import annulation_report, file_suivi
from .absences_views import AbsencesActionsMixin
from . import schema_docs as sd
from .cadence_selectors import SCOPE_FAITES, STATUTS_SUIVI
from .controle_listes import LISTES, MESSAGE_PAGE
from .controle_suivi import SEGMENTS_ADMIS
from core.exemple_ouverture import fermee, lead_ouvert
from .exemple_views import ExempleDansLeSuivi
from .geste_touche import (
    FicheRendueApresLeGeste, _parse_rappel, appliquer_report, controler_echeance, controler_fait,
    controler_note_report,
    controler_reponse, etapes_closes_par_le_geste, executer_fait, executer_reponse,
    refus_deja_traitee, refus_mode_report, horaire_du_report,
)
# ``assistant_touches`` lit ce nom ici : il y reste visible après son déplacement.
from .geste_touche import _refus_date_passee  # noqa: F401
from .params_requete import CorpsTexteMixin, entier_param, texte_verifie
from .cadence_reponses import CLES_MESSAGE_REPONSE, REPONSES_TOUCHE, TYPES_PIECE_RECUE
from core.champs_stricts import ChaineStricte, entier_ou_400
from core.conflit_etat import ConflitEtat
from core.parseurs import ChoixDocumente
from apps.roles.permissions import DroitDeLaGrille  # ACVI3 : refus nommé
from authentication.permissions import (
    IsAnyRole, IsResponsableOrAdmin,
)

logger = logging.getLogger(__name__)


def _best_effort(libelle, fn, *args, **kwargs):
    """ALEA30 — effet secondaire NON critique : exécuté dans son propre point
    de sauvegarde (une erreur SQL n'empoisonne pas la transaction appelante),
    sa panne est journalisée et n'échoue jamais l'appelant."""
    from django.db import transaction
    try:
        with transaction.atomic():
            return fn(*args, **kwargs)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning('ALEA30: effet secondaire « %s » échoué', libelle,
                       exc_info=True)
        return None


class GesteToucheEchoue(APIException):
    """ACRM22 — un geste de touche (fait, sauter, réponse, pièce reçue,
    note, report, WhatsApp) a échoué en cours d'écriture : la transaction
    est annulée, RIEN n'est écrit (ni touche close, ni chatter, ni pièce),
    et la réponse le dit explicitement."""
    status_code = 500
    default_detail = ('Le geste n’a pas pu être enregistré : rien n’a été '
                      'écrit. Réessayez.')
    default_code = 'geste_touche_echoue'


def _geste_atomique(methode):
    """ACRM22 (C-ACRM-015) — exécute un geste de touche dans
    ``transaction.atomic()`` : une panne du 2ᵉ ou 3ᵉ appel (report de la
    prochaine touche, enregistrement de la pièce…) annule AUSSI les
    écritures des appels précédents. Les fichiers déjà poussés au stockage
    par le geste (``request._acrm22_cles``) sont supprimés si la transaction
    échoue — jamais une pièce orpheline. Les refus (400/403/404) passent
    tels quels."""
    import functools

    @functools.wraps(methode)
    def enveloppe(self, request, *args, **kwargs):
        from django.core.exceptions import PermissionDenied
        from django.db import transaction
        from django.http import Http404

        request._acrm22_cles = []
        try:
            with transaction.atomic():
                return methode(self, request, *args, **kwargs)
        except (APIException, Http404, PermissionDenied):
            _supprimer_fichiers_du_geste(request)
            raise
        except Exception as exc:
            _supprimer_fichiers_du_geste(request)
            logger.warning('ACRM22: geste de touche annulé (%s)',
                           getattr(methode, '__name__', '?'), exc_info=True)
            raise GesteToucheEchoue() from exc
    return enveloppe


def _supprimer_fichiers_du_geste(request):
    """ACRM22 — retire du stockage les fichiers poussés par un geste dont
    la transaction n'a pas été validée (best-effort)."""
    from apps.records.storage import delete_attachment
    for cle in getattr(request, '_acrm22_cles', None) or []:
        delete_attachment(cle)


#: api-fuzz-full 28/10 (ENF11) — formes PUBLIÉES du rappel d'une interaction
#: (``log-interaction``) : date AAAA-MM-JJ, heure HH:MM[:SS], vides permis.
MOTIF_HEURE_RAPPEL = r'^(?:|(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)$'
SCHEMA_DATE_RAPPEL = {'anyOf': [{'type': 'string', 'format': 'date'},
                                {'type': 'string', 'maxLength': 0}]}


@extend_schema_field(SCHEMA_DATE_RAPPEL)
class DateRappelPubliee(serializers.CharField):
    """Champ de DÉCLARATION : date de rappel AAAA-MM-JJ ou vide."""


def rappel_saisi(date_str, heure_str):
    """``(quand, None)`` ou ``(None, {champ: message})`` — la date et
    l'heure d'un rappel validées dès qu'elles sont saisies, EXACTEMENT comme
    publiées (``SCHEMA_DATE_RAPPEL`` / ``MOTIF_HEURE_RAPPEL``) : un texte
    libre était « conforme » puis refusé 400, une heure illisible sans date
    passait en silence."""
    import re
    if heure_str and not re.fullmatch(MOTIF_HEURE_RAPPEL, heure_str):
        return None, {'rappel_heure': 'Heure invalide (HH:MM attendu).'}
    if not date_str:
        return None, None
    quand = (_parse_rappel(date_str, heure_str)
             if re.fullmatch(r'\d{4}-\d{2}-\d{2}', date_str) else None)
    if quand is None:
        return None, {'rappel_le': 'Date invalide (AAAA-MM-JJ attendu, '
                                   'heure HH:MM optionnelle).'}
    return quand, None


#: CAD4 (résiduel) — le refus d'un appel coché « Fait » sans issue NOMME les
#: réponses que le panneau propose RÉELLEMENT (`RelanceEtapeRow.jsx`,
#: QUESTIONS) : « Intéressé » n'existe plus à l'écran depuis CAD4 (un seul mot,
#: « Client joint »), le citer ici renvoyait vers un bouton introuvable.
MESSAGE_ISSUE_APPEL_OBLIGATOIRE = (
    "Issue de l'appel obligatoire : Client joint, Pas de réponse, "
    'À rappeler le… ou Client refuse. C\'est elle qui programme le prochain geste.')


#: SUIVI E8 (30/09/2026) — « Fait », « Sauter » et « Reporter » sur une
#: touche DÉJÀ traitée (deux onglets, double clic, liste périmée) rejouaient
#: toute la suite du moteur sur une touche close. Refus nommé, sous le champ
#: ``etape`` (même esprit que ``refus_reponse_touche`` / ``refus_piece_recue``).
MESSAGE_ETAPE_DEJA_TRAITEE = (
    'Cette étape est déjà traitée — rechargez la liste.')


#: SUIVI E2 (30/09/2026) — « refus » n'est pas une réponse de « Décider la
#: suite » : c'est la décision elle-même qui se prend ici.
MESSAGE_REFUS_SUR_DECIDER_SUITE = (
    '« Décider la suite » : choisissez « Perdu — clore le dossier » (avec '
    'son motif) ou une relance ultérieure.')


#: COCKPIT-CONTRÔLE B4 (30/09/2026) — une TÂCHE (préparer le devis, planifier
#: la visite, décider la suite, devis modifié, question de prix) ne se saute
#: pas : l'écran masquait le bouton, le serveur ne gardait rien — un « Sauter »
#: envoyé à la main effaçait une tâche du cockpit sans trace de traitement.
MESSAGE_TACHE_NON_SAUTABLE = (
    '« Sauter » : une tâche ne se saute pas — traitez-la ou reportez-la.')


def _message_ouvert_sur_touche(etape):
    """CAD45 — le message de CETTE touche a-t-il été ouvert depuis l'ERP ?

    Les boutons « Appeler » et « WhatsApp » sont rendus sur CHAQUE ligne quel
    que soit le canal : le geste est donc déjà libre, et la commerciale écrit
    parfois au lieu d'appeler. L'issue restait pourtant OBLIGATOIRE dès que le
    canal vaut « appel » — elle devait répondre « Joint / Non joint » à propos
    d'un appel qu'elle n'avait pas passé. C'est ce frottement-là qui gênait,
    pas une impossibilité d'agir.

    La preuve est celle que RLC3 écrit déjà : l'activité « WhatsApp ouvert »
    portant le préfixe de cette touche, posée par le clic humain — jamais une
    mémoire d'écran. Le préfixe vient de ``services`` (la même fonction que
    l'écriture), jamais d'un second littéral.

    Coût : une requête d'existence, et seulement quand la clôture arrive SANS
    issue sur un canal « appel » — le seul cas où la réponse sert.
    """
    from .cadence_reperes import prefixe_activite_message_ouvert
    return LeadActivity.objects.filter(
        company_id=etape.company_id, lead_id=etape.lead_id,
        kind=LeadActivity.Kind.WHATSAPP,
        body__startswith=prefixe_activite_message_ouvert(etape),
    ).exists()


def _prochaine_touche_publique(etape, *, retard=None):
    """SUIVI E9 (30/09/2026) — la forme PUBLIQUE de l'étape qu'un « Fait »
    annonce (``prochaine_touche`` des réponses de ``fait``, du report d'une
    étape de filet et de ``piece-recue``), ou ``None``.

    Elle ne portait que ``{due_at, due_date, canal}`` : l'écran annonçait
    « Prochain appel programmé » pour « Préparer et envoyer le devis ». Elle
    NOMME désormais l'étape (ADDITIF) : ``libelle`` (celui de l'étape, tel que
    la société l'a réglé) et ``cle`` (``cadence_config.cle_de`` : la clé
    moteur, retrouvée aussi pour une étape posée avant la clé ; ``''`` pour un
    barreau du protocole). Sans ``retard``, aucune requête.

    ``retard`` — les gestes du suivi ajoutent ``jours_ouvres_retard`` : le
    retard de CETTE étape, jamais celui de la fiche. Une étape à venir n'en a
    pas (0) ; seule une étape EN RETARD (la règle unique de
    ``controle_suivi.etape_en_retard`` : jours ouvrés, absences) garde le
    retard ``retard`` déjà calculé pour la fiche (L5S-262)."""
    if etape is None:
        return None
    from . import controle_suivi
    from .cadence_config import cle_de

    if retard and not controle_suivi.etape_en_retard(etape):
        retard = 0

    return {
        'due_at': etape.due_at.isoformat() if etape.due_at else None,
        'due_date': etape.due_date.isoformat() if etape.due_date else None,
        'canal': etape.canal,
        'libelle': etape.libelle or '',
        'cle': cle_de(etape),
        **({} if retard is None else {'jours_ouvres_retard': retard}),
    }


#: L5S-227 — les champs longs de la fiche (textes libres, JSON) que ni la
#: file ni sa ligne ne lisent : ``list`` ne les charge pas.
FICHE_HORS_FILE = tuple(f'lead__{champ}' for champ in (
    'saisies_humaines', 'mois_irrigation', 'ombrage_notes', 'visite_notes',
    'roof_point', 'roof_outline', 'futures_charges', 'web_questionnaire',
    'web_estimate', 'custom_data', 'reponses_categorie', 'jours_ouverture',
    'fermeture_mois', 'releve_conso', 'adresse_siege',
    'facture_tranche_declaree'))


# ── RELANCE FOUNDATION — file « Relances du jour » + actions Fait/Sauter ────
@extend_schema_view(list=extend_schema(parameters=[sd.param_entier_ou_vide('lead', 'Identifiant du lead.'),
                                                   sd.param_entier_ou_vide('owner', 'Identifiant du responsable.'),
                                                   *file_suivi.PARAMETRES], responses=sd.OBJ))
class RelanceEtapeViewSet(AbsencesActionsMixin, FicheRendueApresLeGeste, ExempleDansLeSuivi,
                          CorpsTexteMixin, TenantMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """Étapes de plan de relance structuré (``RelanceEtape``). AUCUNE création/
    édition brute exposée : les étapes sont matérialisées UNIQUEMENT par
    ``LeadViewSet.initialiser_relance`` (jamais un POST/PUT client direct) —
    seules ``list`` (la file due) et les deux actions ``fait``/``sauter`` sont
    routées. Aucun envoi automatique (WhatsApp/e-mail) n'est jamais déclenché
    ici : ce sont des rappels VISUELS pour le commercial."""
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    # ENF11 — clés lues comme du TEXTE par les gestes (fait, sauter, reporter,
    # pièce reçue…) : une liste/un objet y levait ``.strip()`` (500).
    champs_texte = ('note', 'outcome', 'body', 'motif_refus', 'perdu_junk',
                    'rappel_le', 'rappel_heure', 'langue', 'reponse',
                    'type_piece', 'mode', 'due_at', 'raison_attente')
    queryset = RelanceEtape.objects.select_related('lead', 'lead__owner').all()
    serializer_class = RelanceEtapeSerializer
    # ENF15 — ``list`` est écrit à la main (``{count, results}`` de la file due
    # complète) : jamais paginé par DRF.
    pagination_class = None

    def get_permissions(self):
        # MRY10/MRY13 — `reporter` et `message` sont listées EXPLICITEMENT :
        # get_permissions() PRIME sur le `permission_classes` de l'@action
        # (bug CI #25), une action non listée retomberait silencieusement sur
        # la mauvaise garde. `message` est une LECTURE (préparer le texte
        # n'engage rien) ; `whatsapp` ÉCRIT (touche faite, activité, premier
        # contact, AuditLog) et reste donc réservée.
        # MRY30 — `suivi` est une LECTURE pure (la file PAR PÉRIODE, tous
        # statuts) : même garde que `list`, et listée ICI parce que
        # get_permissions() PRIME sur le `permission_classes` de l'@action.
        # ACRM64 (D-ACRM-6 (i)=(a), 09/10/2026) — `kpi_adherence` et
        # `mes_stats` sont RETIRÉES (écrans retirés le 30/09) : plus de route.
        # RLC2 — `journal` est une LECTURE PURE (le sélecteur n'écrit rien) :
        # même garde que `list`, et listée ICI nommément parce que
        # get_permissions() PRIME sur le `permission_classes` de l'@action.
        # CAD99 — `cadences_echues` est une LECTURE PURE (le sélecteur CAD75
        # ne clôt rien, n'écrit rien) : même garde que `list`, listée ICI
        # nommément pour la même raison que `journal`.
        # Chaîne commerciale (25/09/2026) — `chaine_commerciale` est une
        # LECTURE PURE du cockpit : même garde que `journal`, listée ICI
        # nommément pour la même raison.
        # COCKPIT-CONTRÔLE — `controle` reste ouvert à tous (transparence CKP3).
        if self.action == 'controle':
            return [IsAnyRole()]
        # ACVI3 (D-ACVI-2 = portée) — les lectures exigent `crm_voir`.
        if self.action in ('list', 'message', 'suivi', 'journal',
                           'cadences_echues', 'chaine_commerciale',
                           'absences_apercu') or (
                self.action == 'absences' and self.request.method == 'GET'):
            return [DroitDeLaGrille('crm_voir')()]
        # ADRG79 — une écriture neuve exige « Modifier », jamais le seul
        # palier (même garde que sur son @action).
        if self.action in ('annuler_report', 'absences', 'absence_retirer'):
            return [IsResponsableOrAdmin(), DroitDeLaGrille('crm_modifier')()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        # TenantMixin.get_queryset() borne déjà à la société ; on ajoute ici
        # la portée de visibilité (Feature F, même convention que LeadViewSet)
        # de façon INCONDITIONNELLE (get_object() des actions fait/sauter
        # passe aussi par ici — jamais filtrée par le scope date de `list()`,
        # sinon une étape EN RETARD deviendrait introuvable pour l'action).
        qs = super().get_queryset()
        if not self.request.user.company_id:
            return qs
        # ACRM28 — portée propriétaire ET périmètre d'entités (une seule
        # définition, ``selectors.leads_visibles``).
        if lead_ouvert():
            return qs.filter(lead_id=lead_ouvert())
        from .selectors import leads_visibles
        visibles = leads_visibles(
            self.request.user, self.request.user.company)
        return qs.filter(lead_id__in=visibles.values('id'))

    @file_suivi.servir_les_reponses_courtes
    def list(self, request, *args, **kwargs):
        """File « Relances du jour ». ``?scope=overdue|today|all`` (défaut
        today) + ``?owner=<id>``.

        MRY5 — ``?lead=<id>`` renvoie TOUTES les touches de CE lead, tous
        statuts et toutes cadences confondus (tri cadence puis ordre) : c'est
        la FRISE de la fiche lead, qui doit montrer le passé autant que le
        futur — `scope` est alors ignoré. La visibilité reste garantie par
        ``get_queryset`` : un lead hors portée renvoie une liste vide, jamais
        un 403 qui confirmerait son existence.

        COCKPIT-CONTRÔLE (30/09/2026) — ``?scope=all`` est la file du cockpit
        (« maintenant » : échéances du jour et en retard PLUS les tâches
        ouvertes), et la réponse porte alors le bloc ``file`` (compteurs
        ``maintenant`` / ``demain`` / ``semaine`` / ``traitees_aujourdhui``,
        ``selectors.file_du_cockpit``) — servi SEULEMENT quand ``scope`` est
        demandé, dans la même portée (et le même ``owner``) que la liste.

        L5S-222 — ``?lead=<id>&scope=all`` porte le MÊME bloc ``file`` : celui
        de toute la file de l'appelant, pas de la seule fiche (``count`` et
        ``results`` restent ceux de la fiche)."""
        # CI #997 (fuzz) — ``lead`` / ``owner`` entiers : « null » faisait 500.
        lead_id = entier_param(request, 'lead')
        owner = entier_param(request, 'owner')
        exemples, qs = self.touches_listees(lead_id, owner)
        # L5S-227 — la file ne lit aucun de ces champs : sans cela, chaque
        # étape ramène le questionnaire, le tracé du toit et les notes de
        # visite de sa fiche.
        qs = qs.defer(*FICHE_HORS_FILE)
        scope = request.query_params.get('scope')
        complete, rangee = scope == 'all', None
        if lead_id is None and (complete or scope == SCOPE_FAITES):
            lire = (file_suivi.lire_la_file if complete
                    else file_suivi.lire_les_faites)
            payload, rangee = lire(
                qs, self.get_serializer, request, exemples)
        else:
            lignes = self.get_serializer(
                file_suivi.annoter_lignes(qs), many=True).data
            payload = {'count': len(lignes), 'results': exemples + lignes}
        if 'scope' in request.query_params:
            from .selectors import file_du_cockpit
            # PEM21 — refermée : l'exemple ne se compte jamais dans la file.
            with fermee():
                payload['file'] = file_du_cockpit(
                    request.user.company, request.user, owner=owner,
                    maintenant=payload['count'] if rangee else None)
                if complete:
                    file_suivi.completer(
                        payload['file'], rangee, request, owner)
        return Response(payload)

    @extend_schema(parameters=[sd.param('date_debut', OpenApiTypes.DATE, required=True),
                               sd.param('date_fin', OpenApiTypes.DATE, required=True),
                               sd.param_entier_ou_vide('owner', 'Identifiant du responsable (entier >= 1).', minimum=1),
                               sd.param_enum_ou_vide('statut', STATUTS_SUIVI)],
                   responses={200: sd.OBJ,
                              409: inline_serializer('CrmSuiviConflit', {  # ENF11 : écart > 62 j = 409 d'état
                                  # Corps réel : le dict de ConflitEtat (`date_fin`, `detail` ACVI76) + `error`.
                                  'detail': drf_serializers.CharField(),
                                  'date_fin': drf_serializers.CharField(),
                                  'error': drf_serializers.DictField()})})
    @action(detail=False, methods=['get'], url_path='suivi',
            pagination_class=None,  # ENF15 : liste calculée complète, jamais paginée
            permission_classes=[IsAnyRole])
    def suivi(self, request):
        """MRY30 — « Suivi des relances » : TOUTES les touches d'une PÉRIODE,
        tous statuts (forme `relance_etapes_suivi`).

        ``?date_debut=&date_fin=`` (AAAA-MM-JJ, OBLIGATOIRES, 62 jours d'écart
        au plus) ``&owner=<id>&statut=a_faire|fait|sautee|annulee|en_retard``.

        CKP1 — ``annulee`` (« Annulée (moteur) ») s'AJOUTE aux statuts filtrables
        et au ``resume`` : une touche retirée du plan par le moteur (cadence
        arrêtée parce que le client a répondu) n'est PAS un saut humain, et la
        vue d'adhérence ne doit jamais la compter comme un manquement. Aucune
        clé du ``resume`` n'est retirée — l'écran existant continue de lire
        ``sautee`` à l'identique.

        Une action DISTINCTE de ``list`` — et non un paramètre de plus — parce
        que les deux répondent à deux questions opposées : ``list`` sert la
        FILE (ce qu'il reste à faire aujourd'hui, statut `a_faire` seulement)
        et ``suivi`` sert le JOURNAL (ce qui a été fait, sauté ou oublié sur
        une période). Mélanger les deux dans une même route obligeait l'écran
        à deviner lequel des deux contrats il venait de recevoir.

        ``resume`` est compté CÔTÉ SERVEUR sur la période, jamais recompté à
        l'écran depuis ``results`` (qui, lui, est filtré par ``statut``)."""
        from django.utils.dateparse import parse_date

        from .selectors import (
            SUIVI_JOURS_MAX, STATUTS_SUIVI, relance_etapes_periode)

        bornes = {}
        for nom in ('date_debut', 'date_fin'):
            brut = (request.query_params.get(nom) or '').strip()
            if not brut:
                return Response(
                    {nom: 'Borne obligatoire (AAAA-MM-JJ attendu).'},
                    status=status.HTTP_400_BAD_REQUEST)
            try:
                valeur = parse_date(brut)
            except ValueError:
                valeur = None
            if valeur is None:
                return Response(
                    {nom: 'Date invalide (AAAA-MM-JJ attendu).'},
                    status=status.HTTP_400_BAD_REQUEST)
            bornes[nom] = valeur
        date_debut, date_fin = bornes['date_debut'], bornes['date_fin']
        # ERR-ENF11-FUZZ-CRM — deux dates conformes au schéma dont l'ÉCART est
        # refusé : une règle entre deux paramètres, que le schéma ne sait pas
        # dire → 409 (jamais un 400 sur une requête conforme).
        if date_fin < date_debut:
            raise ConflitEtat(
                {'date_fin': 'La borne de fin précède la borne de début.'})
        if (date_fin - date_debut).days > SUIVI_JOURS_MAX:
            # Au-delà, ce n'est plus une période de travail mais un export :
            # un refus net vaut mieux qu'un écran qui met dix secondes.
            raise ConflitEtat(
                {'date_fin': f'Période trop longue ({SUIVI_JOURS_MAX} jours '
                             'au plus).'})
        statut = (request.query_params.get('statut') or '').strip()
        if statut and statut not in STATUTS_SUIVI:
            return Response(
                {'statut': 'Statut inconnu. Choisir parmi : '
                           + ', '.join(STATUTS_SUIVI) + '.'},
                status=status.HTTP_400_BAD_REQUEST)
        # Entier >= 1 comme le publie ``P_OWNER_ID`` : un texte atteindrait le
        # `filter()` (ValueError -> 500) et ``0`` passait alors que le schéma le
        # refuse (CI #1001 fuzz « accepted schema-violating request »).
        owner = entier_ou_400(
            request.query_params.get('owner'), 'owner', mini=1)

        filtres = {'date_debut': date_debut, 'date_fin': date_fin,
                   'owner': owner, 'statut': statut or None}
        etapes, resume = relance_etapes_periode(
            request.user.company, request.user, **filtres)
        lignes = self.get_serializer(
            file_suivi.annoter_lignes(etapes), many=True).data
        return Response({
            'count': len(lignes),
            'date_debut': date_debut.isoformat(),
            'date_fin': date_fin.isoformat(),
            'resume': resume,
            'jours_ouvres': file_suivi.jours_ouvres_de(request.user.company),
            'results': self.avec_exemple(lignes, **filtres),
        })

    @extend_schema(parameters=[sd.P_LEAD_REQ], responses=inline_serializer('CrmJournalRelance', {
        'lead': serializers.IntegerField(),
        'etat': serializers.DictField(),
        'lignes': serializers.ListField(child=serializers.DictField()),
    }))
    @action(detail=False, methods=['get'], url_path='journal',
            permission_classes=[IsAnyRole])
    def journal(self, request):
        """RLC2 — le journal « ce qui s'est passé » du plan de relance d'un lead,
        et son état courant en une phrase (forme `journal_relance`).

        ``?lead=<id>`` OBLIGATOIRE. LECTURE PURE : le sélecteur
        ``journal_relance`` fusionne les touches traitées et la tranche utile du
        chatter — aucune écriture, aucun nouveau journal.

        404 « Lead inconnu. » quand le lead n'existe pas OU sort de la portée de
        visibilité du demandeur : les deux cas sont indistinguables exprès — un
        message différent servirait d'oracle d'existence."""
        lead_id = entier_param(request, 'lead')
        if lead_id is None:
            return Response(
                {'lead': 'Identifiant de lead obligatoire.'},
                status=status.HTTP_400_BAD_REQUEST)
        journal = self.journal_du_lead(lead_id)
        if journal is None:
            return Response({'detail': 'Lead inconnu.'},
                            status=status.HTTP_404_NOT_FOUND)
        return Response(journal)

    @extend_schema(parameters=[sd.param('jours', {'type': 'integer', 'minimum': 0}, required=True)],
                   responses=inline_serializer('CrmCadencesEchues', {
                       'count': serializers.IntegerField(),
                       'jours': serializers.IntegerField(),
                       'results': serializers.ListField(child=serializers.DictField()),
                   }))
    @action(detail=False, methods=['get'], url_path='cadences-echues',
            pagination_class=None,  # ENF15 : liste calculée complète, jamais paginée
            permission_classes=[IsAnyRole])
    def cadences_echues(self, request):
        """CAD99 — la liste « cadences échues à clore » (forme
        `cadences_echues`), moitié écran de CAD75.

        ``?jours=`` OBLIGATOIRE : le seuil de retard, en jours, que l'écran
        AFFICHE — ni la tâche ni aucun réglage société ne porte ce nombre, le
        sélecteur ``cadences_echues_a_clore`` refuse donc d'en inventer un.
        Refus 400 ``{"jours": …}`` qui nomme le champ.

        LECTURE PURE — garde-fou de la tâche : rien n'est clos, rien n'est
        écrit ; la clôture reste une décision humaine, prise sur la fiche. La
        portée de visibilité du demandeur s'applique (sélecteur)."""
        from .selectors import cadences_echues_a_clore

        try:
            jours = entier_param(request, 'jours')
        except DRFValidationError:
            jours = None
        if jours is None or jours < 0:
            # Levée : la forme versionnée reste celle de la réponse.
            raise DRFValidationError({'jours': (
                '« Retard de plus de (jours) » : un nombre entier de jours '
                '(0 ou plus) est obligatoire.')})
        # ENF11 — au-delà d'un siècle aucune cadence n'est « échue » : le
        # plafond évite le débordement de date (500) sur 999999999.
        jours = min(jours, 36500)
        lignes = cadences_echues_a_clore(
            request.user.company, request.user, jours=jours)
        return Response({'count': len(lignes), 'jours': jours,
                         'results': lignes})

    @extend_schema(responses=inline_serializer('CrmChaineCommerciale', {
        'joints_sans_devis': serializers.DictField(),
        'visites_a_venir': serializers.DictField(),
        'devis_a_preparer': serializers.DictField(),
        'limite': serializers.IntegerField(),
    }))
    @action(detail=False, methods=['get'], url_path='chaine-commerciale',
            permission_classes=[IsAnyRole])
    def chaine_commerciale(self, request):
        """Les trois compteurs de la chaîne commerciale du cockpit (forme
        ``chaine_commerciale`` — décision fondateur du 25/09/2026) : joints
        sans devis, visites à venir, devis à préparer, chacun avec ses
        dossiers les plus urgents et son total. LECTURE PURE, même portée que
        la file du jour ; jamais un classement entre commerciaux."""
        from .selectors import chaine_commerciale

        return Response(
            chaine_commerciale(request.user, request.user.company))

    @extend_schema(parameters=[sd.param('jours', OpenApiTypes.INT, enum=[7, 14, 30]), sd.P_OWNER_ID,
                               sd.param('segment', enum=[*SEGMENTS_ADMIS]),
                               sd.param('liste', enum=[*LISTES]),
                               sd.param_entier_borne('page', 1, 10 ** 18 - 1, MESSAGE_PAGE)],
                   responses=inline_serializer('CrmControleSuivi', {
                       'periode_jours': serializers.IntegerField(),
                       'owner': serializers.IntegerField(allow_null=True),
                       'commerciaux': serializers.ListField(child=serializers.DictField()),
                       'seuils': serializers.DictField(),
                       'verdict': serializers.DictField(),
                       'jours': serializers.ListField(child=serializers.DictField()),
                       'par_commercial': serializers.ListField(child=serializers.DictField()),
                       'sans_responsable': serializers.DictField(allow_null=True),
                       'jours_ouvres': serializers.ListField(child=serializers.DictField()),
                       'exceptions': serializers.DictField(),
                       'par_type': serializers.ListField(child=serializers.DictField()),
                       'premier_contact': serializers.DictField(),
                       'resultats': serializers.DictField(),
                       'periode_precedente': serializers.DictField(allow_null=True),
                       'raison': serializers.CharField(allow_null=True),
                       'portee': serializers.CharField(allow_null=True),
                   }))
    @action(detail=False, methods=['get'], url_path='controle',
            permission_classes=[IsAnyRole])
    def controle(self, request):
        """COCKPIT-CONTRÔLE (fondateur, 30/09/2026) — le bloc « Contrôle du
        suivi » du cockpit (forme ``controle_suivi``) : verdict, frise d'un
        jour par case, exceptions de l'instant, détail par type d'étape,
        premier contact, résultats. ``?jours=7|14|30`` (14 par défaut),
        ``?owner=<id>`` (un responsable de la portée, facultatif).

        Jamais de 403 (l'écran du cockpit l'appelle pour tous). L5S-043 : qui
        n'a ni le droit ``crm_voir`` ni fiche à suivre reçoit ``controle_vide``
        et ``raison: "hors_role"``, sans lire ``jours``, ``owner`` ni
        ``segment`` (``liste``/``page`` hors contrat : 400, L5S-277). Pour les
        autres (transparence CKP3), la portée de visibilité (``scope_queryset``
        via le lead) borne ce qui est lu. Refus 400 ``{"erreurs": {champ:
        message}}`` qui NOMME le champ : ``jours`` hors 7/14/30, ``owner``
        non numérique — levés (``DRFValidationError``) pour que la forme
        versionnée reste celle de la réponse. ``owner`` ENTIER mais inconnu
        ou hors portée : 404, même corps (ERR-ENF11-FUZZ-CRM).

        L5S-068 — ``?liste=<clé>&page=<n>`` ajoute dans ``liste`` les lignes
        d'un nombre, 50 à la fois (clé inconnue : 400 qui nomme ``liste``)."""
        from .controle_listes import (
            avec_regle_premier_contact,
            bloc_de_liste, parametres_liste)
        from .controle_suivi import (
            a_des_fiches_a_suivre, controle_suivi, controle_vide,
            entier_ascii, parametre_segment, parametres_controle,
        )

        cle, page, erreurs_liste = parametres_liste(request.query_params)
        if (not DroitDeLaGrille('crm_voir')().has_permission(request, self)
                and not a_des_fiches_a_suivre(request.user.company,
                                              request.user)):
            # L5S-277 — clé ou page hors contrat : même 400 quel que soit le
            # rôle. Les autres paramètres restent non lus (aucun oracle).
            if erreurs_liste:
                raise DRFValidationError({'erreurs': erreurs_liste})
            vide = controle_vide('hors_role')
            if cle is not None:
                vide['liste'] = bloc_de_liste(cle, page)
            return Response(avec_regle_premier_contact(vide))
        jours, owner, erreurs = parametres_controle(
            request.user.company, request.user,
            request.query_params.get('jours'),
            request.query_params.get('owner'))
        # AGR542 — ``?segment=`` (type du lead, ``non_renseigne`` = vide) ;
        # une valeur inconnue est refusée en nommant ``segment``.
        segment, erreur_segment = parametre_segment(
            request.query_params.get('segment'))
        if erreur_segment:
            erreurs = {**erreurs, 'segment': erreur_segment}
        erreurs = {**erreurs, **erreurs_liste}
        if erreurs:
            if (list(erreurs) == ['owner']
                    and entier_ascii(
                        (request.query_params.get('owner') or '').strip())):
                # ERR-ENF11-FUZZ-CRM — un identifiant ENTIER (conforme au
                # schéma) qui n'est pas un responsable de la portée : id
                # inconnu = 404, même corps que le refus nommé (jamais un
                # oracle d'existence). Un texte non numérique reste un 400.
                raise NotFound({'erreurs': erreurs})
            raise DRFValidationError({'erreurs': erreurs})
        return Response(avec_regle_premier_contact(controle_suivi(
            request.user.company, request.user, jours=jours, owner=owner,
            segment=segment, ouverte=cle and (cle, page))))

    def _refus(self, refus):
        """Rend un refus des contrôles de ``geste_touche``."""
        return Response({'erreurs': {refus.champ: refus.phrase}},
                        status=refus.statut)

    @_geste_atomique
    def _marquer(self, request, statut):
        etape = self.get_object()
        geste, refus = controler_fait(etape, request.user, statut, request.data)
        if refus:
            return self._refus(refus)
        # Dernier refus passé. Cette écriture reste dans la vue : c'est par
        # elle que ``check_actions_atomiques.py`` voit le geste.
        if geste.frein:
            from .cadence_messages import definir_frein_principal
            definir_frein_principal(etape.lead, request.user, geste.frein)
        return self._reponse_fait(executer_fait(geste, request.data))

    def _reponse_fait(self, etape):
        """La réponse d'un « Fait » : la touche (forme `relance_etape_v2`) et
        la PROCHAINE étape à faire du LEAD, toutes cadences confondues.

        CKP2/CKP4 — c'est elle (et jamais un calcul d'écran) qui alimente le
        message « prochain appel programmé le … ». ``prochaine_touche`` vaut
        ``None`` quand plus rien n'est ouvert sur le lead.

        Relevé du 25/09/2026 (décision fondateur du 24/09) : la suite d'une
        touche vit souvent dans une AUTRE cadence que la sienne — « visite
        acceptée » sur un appel de prise de contact pose « Planifier la visite
        technique convenue » (cadence du suivi), « joint » pose l'étape devis
        (cadence générique). Lue par cadence, la réponse annonçait « rien »
        alors qu'une étape du jour attendait. Toutes cadences confondues,
        la prochaine À VENIR (D-SUIVI-27, ``prochaine_touche_annoncee``).

        SUIVI E9 — elle NOMME l'étape (``libelle``, ``cle``) :
        ``_prochaine_touche_publique``."""
        from .cadence_plan import prochaine_touche_annoncee

        data = self.get_serializer(etape).data
        data['prochaine_touche'] = _prochaine_touche_publique(
            prochaine_touche_annoncee(etape.lead),
            retard=data['jours_ouvres_retard'])
        # L5S-054 — ce que le geste a clos, et ce qu'un arrêt a retiré.
        data.update(etapes_closes_par_le_geste(
            etape, getattr(self, '_ouvertes_avant', {})))
        return Response(data)

    @_geste_atomique
    def _repondre(self, request, reponse):
        """CAD-A — une RÉPONSE du client saisie sur la touche (``reponse``).

        La clé est validée par le SERVEUR (``services.REPONSES_TOUCHE``) :
        l'issue enregistrée en est dérivée ici, jamais envoyée par l'écran.
        Refus en 400 ``{"erreurs": {"reponse": …}}`` — le message nomme la
        réponse et dit où elle vaut."""
        from .cadence_touche import declarer_canal

        etape = self.get_object()
        declarer_canal(etape, request.data)
        saisie, refus = controler_reponse(etape, reponse, request.data)
        if refus:
            return self._refus(refus)
        return self._reponse_fait(
            executer_reponse(etape, request.user, reponse, saisie))

    @extend_schema(request=sd.corps('CrmRelanceFaitRequest',
                                    outcome=ChoixDocumente(choices=[k for k, _ in LeadActivity.OUTCOMES],
                                                           required=False),
                                    reponse=ChoixDocumente(choices=['', *REPONSES_TOUCHE], required=False),
                                    langue=ChoixDocumente(choices=['', *sd.LANGUES_RELANCE], required=False),
                                    note=ChaineStricte(required=False, allow_blank=True)),
                   responses=RelanceEtapeSerializer)
    @action(detail=True, methods=['post'])
    def fait(self, request, pk=None):
        """Marque cette étape FAITE.

        Corps : ``{note?, outcome?, body?, rappel_le?, rappel_heure?}``.
        L'``outcome`` déclenche les règles d'arrêt de MRY9 (« joint » arrête
        la prise de contact) ; ``rappel_le`` reporte la touche suivante.

        CKP2 — ``outcome`` est OBLIGATOIRE sur une touche de canal ``appel``
        (409 ``{"erreurs": {"outcome": …}}`` : c'est un ÉTAT, le canal de la
        touche — ERR-ENF11-FUZZ-CRM ; de même touche déjà traitée, réponse
        sans valeur sur cette touche, motif / date / raison manquants) : c'est
        l'issue qui programme le
        geste suivant du protocole. Facultatif sur WhatsApp / e-mail / visite.
        Toute issue autre que « joint »/« intéressé »/« refus » fait naître la
        touche suivante de la cadence — de même qu'un saut humain.

        CAD-A — ``reponse`` (clé de ``services.REPONSES_TOUCHE``, par exemple
        ``ne_plus_contacter``) remplace ``outcome`` : c'est la phrase du
        client, et le serveur en dérive l'issue ET la suite.

        CAD63 — ``langue`` (facultatif, ``fr``/``darija``) : la réponse « ne
        parle que darija » saisie SUR la touche pose ``Lead.langue_preferee``
        une fois pour toutes — seulement si la touche a bien été enregistrée
        (un refus 400 ne change rien). Une langue inconnue est refusée AVANT
        tout, en 400 ``{"erreurs": {"langue": …}}``."""
        from .cadence_messages import definir_langue_preferee, refus_langue_relance
        # Les quatre textes du corps sont des chaînes (schéma) : ``outcome: true``
        # levait un ``AttributeError`` (500) à ``.strip()``.
        if not hasattr(request.data, 'get'):
            return Response({'erreurs': {'corps': 'Objet JSON attendu.'}},
                            status=status.HTTP_400_BAD_REQUEST)
        fautif = [c for c in ('outcome', 'reponse', 'langue', 'note')
                  if not isinstance(request.data.get(c, ''), str)]
        if fautif:
            return Response({'erreurs': {c: 'Texte attendu.' for c in fautif}},
                            status=status.HTTP_400_BAD_REQUEST)
        langue = (request.data.get('langue') or '').strip()
        if langue:
            refus = refus_langue_relance(langue)
            if refus:
                return Response({'erreurs': {'langue': refus}},
                                status=status.HTTP_400_BAD_REQUEST)
        reponse = (request.data.get('reponse') or '').strip()
        if reponse:
            resultat = self._repondre(request, reponse)
        else:
            resultat = self._marquer(request, RelanceEtape.Statut.FAIT)
        if langue and resultat.status_code < 400:
            # Relu par la MÊME portée que l'action (société + visibilité).
            definir_langue_preferee(self.get_object().lead, request.user,
                                    langue)
            resultat.data['lead_langue'] = langue
        if resultat.status_code < 400:
            # CAD178 — compteur BEST-EFFORT du geste « Fait », par famille
            # d'appareil (jamais bloquant, jamais compté sur un refus 400).
            from .mesure_cadence import enregistrer_geste_appareil
            enregistrer_geste_appareil(
                request.user.company, 'fait',
                request.META.get('HTTP_USER_AGENT', ''))
        return resultat

    @extend_schema(request=None, responses=RelanceEtapeSerializer)
    @action(detail=True, methods=['post'])
    def sauter(self, request, pk=None):
        """Marque cette étape de relance SAUTÉE (note optionnelle).

        CKP2 — sauter une touche n'éteint PAS la cadence : la touche suivante
        du protocole est matérialisée, exactement comme sur un « pas de
        réponse ». Sans cela, sauter le message d'identité supprimait les dix
        gestes qui suivent.

        COCKPIT-CONTRÔLE B4 — refusé sur une TÂCHE (409 ``{"erreurs":
        {"etape": …}}``, rien n'est écrit) : une tâche se traite ou se
        reporte, elle ne se saute pas."""
        return self._marquer(request, RelanceEtape.Statut.SAUTEE)

    @extend_schema(request=None, responses=RelanceEtapeSerializer)
    @action(detail=True, methods=['post'])
    def annuler(self, request, pk=None):
        """RLC1 — Annule une touche « Fait »/« Sautée » traitée par erreur.

        La touche redevient à faire À SON ÉCHÉANCE D'ORIGINE et les effets
        automatiques de son issue sont défaits tant qu'ils le sont encore
        (touches rouvertes par le retrait de l'arrêt de cadence, étape
        programmée supprimée, avance d'étape défaite) — le service
        ``annuler_touche_relance`` porte toute la règle.

        Refus MOTIVÉ en 409 ``{"erreurs": {champ: message}}`` (même forme que
        ``fait``, refus d'ÉTAT — ENF11) : passé 24 h, devis parti, dossier parqué au froid, lead
        signé/perdu, étape suivante déjà traitée. Écriture → garde
        ``IsResponsableOrAdmin`` par défaut de ``get_permissions`` (jamais
        listée parmi les lectures).

        L5S-289 (D-SUIVI-19) — seuls l'auteur du geste et son responsable
        l'annulent : tout autre compte reçoit 403, même corps, champ
        ``traite_par``."""
        etape = self.get_object()
        from .cadence_touche import (
            AnnulationToucheInterdite, AnnulationToucheRefusee,
            annuler_touche_relance)
        try:
            etape = annuler_touche_relance(etape, request.user)
        except AnnulationToucheRefusee as refus:
            interdit = isinstance(refus, AnnulationToucheInterdite)
            return Response(
                {'erreurs': {refus.champ: refus.message}},
                status=(status.HTTP_403_FORBIDDEN if interdit
                        else status.HTTP_409_CONFLICT))
        return Response(self.get_serializer(etape).data)

    @extend_schema(parameters=sd.parametres_message(CLES_MESSAGE_REPONSE, sd.LANGUES_RELANCE),
                   responses={200: sd.OBJ, 409: sd.REFUS_RENDU_WHATSAPP})
    @action(detail=True, methods=['get'])
    def message(self, request, pk=None):
        """MRY13 — Le message de CETTE touche, rendu côté serveur.

        Forme `relance_etape_message` (contrat MRY25). LECTURE PURE : rien
        n'est envoyé, rien n'est marqué — l'écran affiche une modale d'aperçu
        et c'est le clic humain qui ouvre WhatsApp (décision D5).

        CAD-A — ``?cle=`` (une de ``services.CLES_MESSAGE_REPONSE``) rend le
        texte de RÉPONSE convenu pour le client de cette touche (l'accusé
        « ne plus contacter », « je vous rappelle plus tard ») : même forme.
        Une autre clé est refusée en 400 nommant le champ ``cle``.

        CAD63 — ``?langue=fr|darija`` rend CE message dans la langue choisie
        à l'aperçu, sans toucher la fiche (le basculeur FR / Darija). Une
        autre valeur est refusée en 400 nommant le champ ``langue``."""
        etape = self.get_object()
        from .cadence_messages import garde_rendu_whatsapp, message_pour_etape, refus_langue_relance
        cle = (request.query_params.get('cle') or '').strip()
        if cle and cle not in CLES_MESSAGE_REPONSE:
            # Levée, jamais un second `return` : la forme du contrat
            # `relance_etape_message` (lue sur les `return` de cette vue par
            # `check_api_shapes.py`) reste celle du rendu, sans `erreurs`.
            raise DRFValidationError({'erreurs': {'cle': (
                f'Texte de réponse inconnu : « {cle} ». Textes disponibles : '
                + ', '.join(CLES_MESSAGE_REPONSE) + '.')}})
        langue = (request.query_params.get('langue') or '').strip()
        if langue and refus_langue_relance(langue):
            raise DRFValidationError(
                {'erreurs': {'langue': refus_langue_relance(langue)}})
        garde_rendu_whatsapp(etape, cle=cle or None)
        return Response(message_pour_etape(
            etape, request=request, user=request.user, cle=cle or None,
            langue=langue or None))

    @extend_schema(request=sd.corps('CrmRelanceWhatsappRequest',
                                    langue=ChoixDocumente(choices=[*sd.LANGUES_RELANCE], required=False)),
                   responses=sd.OBJ)
    @action(detail=True, methods=['post'])
    @_geste_atomique
    def whatsapp(self, request, pk=None):
        """MRY13 — Le CLIC : même rendu, puis le clic est JOURNALISÉ.

        Le POST n'envoie RIEN (décision D5). RELANCE-WA (fondateur 08/09/2026) :
        ouvrir WhatsApp n'avance plus la touche — une activité « WhatsApp
        ouvert » entre dans l'historique, le premier contact est horodaté
        (MRY19) et la touche reste À FAIRE jusqu'à la réponse aux questions
        « Fait ». Refusé (409) si le numéro est inexploitable — prétendre
        avoir contacté quelqu'un qu'on ne peut pas joindre fausserait aussi
        bien la file que le KPI.

        CAD63 — ``langue`` (corps, facultatif) : la langue CHOISIE à l'aperçu,
        pour que le rendu vérifié ici soit celui qui vient d'être ouvert."""
        etape = self.get_object()
        from .cadence_messages import garde_rendu_whatsapp, message_pour_etape, refus_langue_relance
        from .cadence_reperes import journaliser_whatsapp_ouvert
        from .leads_premier_contact import marquer_premier_contact
        langue = (request.data.get('langue') or '').strip()
        if langue and refus_langue_relance(langue):
            # Levée (même motif que `message`) : la forme versionnée du
            # contrat reste celle du rendu, sans `erreurs`.
            raise DRFValidationError(
                {'erreurs': {'langue': refus_langue_relance(langue)}})
        rendu = message_pour_etape(etape, request=request, user=request.user,
                                   langue=langue or None)
        if rendu.get('preuve_manquante'):
            # CAD70 — sans réalisation publiée, le message J4 se réduit à une
            # phrase orpheline : il n'est pas « ouvert ». ERR-ENF11-FUZZ-CRM —
            # la fiche et le catalogue s'y opposent, pas le corps : 409.
            from .cadence_messages import REFUS_PREUVE_MANQUANTE
            raise ConflitEtat(
                {'erreurs': {'preuve': REFUS_PREUVE_MANQUANTE}})
        garde_rendu_whatsapp(etape, rendu=rendu)  # ACVI44
        journaliser_whatsapp_ouvert(etape, request.user, rendu)
        marquer_premier_contact(etape.lead)

        def _audit():
            from apps.audit.models import AuditLog
            from apps.audit.recorder import record
            record(AuditLog.Action.WHATSAPP, instance=etape.lead,
                   detail=f'Message de relance ouvert (touche #{etape.pk})')
        # ACRM22 — AuditLog et mesure CAD178 en BEST-EFFORT (point de
        # sauvegarde propre) : leur panne n'annule pas le geste.
        _best_effort('AuditLog WhatsApp', _audit)
        # CAD178 — compteur BEST-EFFORT du geste « WhatsApp », par famille
        # d'appareil.
        from .mesure_cadence import enregistrer_geste_appareil
        _best_effort(
            'mesure CAD178 WhatsApp', enregistrer_geste_appareil,
            etape.company, 'whatsapp', request.META.get('HTTP_USER_AGENT', ''))
        rendu['etape'] = self.get_serializer(etape).data
        return Response(rendu)

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=['post'], url_path='appel-compose')
    def appel_compose(self, request, pk=None):
        """CAD178 — compteur BEST-EFFORT du geste « Appeler ».

        Jusqu'ici, ce bouton cède la main au téléphone (``tel:``, CAD80) sans
        JAMAIS toucher le serveur — CAD86 note qu'aucun des 4 écrans de
        cadence n'a de trace d'usage mobile. Cette action n'écrit RIEN sur la
        touche ni sur le lead, ne journalise aucune activité chatter : elle
        compte seulement le geste, par famille d'appareil, pour
        `mesure_cadence`. Toujours 204, même si le comptage échoue en
        interne (mesure best-effort, jamais bloquante pour l'appel)."""
        etape = self.get_object()
        from .mesure_cadence import enregistrer_geste_appareil
        enregistrer_geste_appareil(
            etape.company, 'appeler', request.META.get('HTTP_USER_AGENT', ''))
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(request=sd.corps('CrmRelanceLangueRequest',
                                    langue=ChoixDocumente(choices=sd.LANGUES_RELANCE)),
                   responses=RelanceEtapeSerializer)
    @action(detail=True, methods=['post'])
    def langue(self, request, pk=None):
        """CAD63 — enregistre la langue du CLIENT de cette touche, en un geste.

        Corps : ``{langue}`` (``fr`` | ``darija`` — le vocabulaire du champ
        ``Lead.langue_preferee``). C'est la confirmation de l'aperçu : la
        commerciale a basculé le message en darija au téléphone et coche
        « c'est sa langue » — plus besoin de quitter la touche pour ouvrir la
        fiche. Le changement est journalisé comme une édition de la fiche.

        Réponse : la touche, forme `relance_etape_v2` (``lead_langue`` à
        jour). Refus 400 ``{"erreurs": {"langue": …}}`` nommant le champ.
        Écriture → garde ``IsResponsableOrAdmin`` par défaut de
        ``get_permissions``."""
        etape = self.get_object()
        from .cadence_messages import definir_langue_preferee, refus_langue_relance
        langue = (request.data.get('langue') or '').strip()
        refus = (refus_langue_relance(langue) if langue else
                 '« Langue du client » : choisissez la langue à enregistrer.')
        if refus:
            return Response({'erreurs': {'langue': refus}},
                            status=status.HTTP_400_BAD_REQUEST)
        definir_langue_preferee(etape.lead, request.user, langue)
        return Response(self.get_serializer(etape).data)

    @extend_schema(request={'application/json': sd.corps('CrmPieceRecueRequest',
                                                         type_piece=ChoixDocumente(choices=tuple(TYPES_PIECE_RECUE)),
                                                         note=ChaineStricte(required=False, allow_blank=True)),
                            'multipart/form-data': sd.corps('CrmPieceRecueMultipartRequest',
                                                            type_piece=ChoixDocumente(choices=tuple(TYPES_PIECE_RECUE)),
                                                            note=ChaineStricte(required=False, allow_blank=True),
                                                            fichier=serializers.FileField(required=False))},
                   responses=sd.OBJ)
    @action(detail=True, methods=['post'], url_path='piece-recue',
            parser_classes=[MultiPartParser, FormParser, JSONParser])
    @_geste_atomique
    def piece_recue(self, request, pk=None):
        """CAD101 — « pièce reçue » : le client a envoyé sa facture, son
        adresse ou sa localisation (sur WhatsApp, le plus souvent).

        Corps (multipart ou JSON) : ``type_piece`` (``facture`` | ``adresse``
        | ``localisation``, OBLIGATOIRE), ``fichier`` (facultatif — attaché à
        la fiche, magasin ``records.Attachment`` existant), ``note``
        (facultative). UN geste : la touche est close (issue « joint »), le
        document attaché, et l'étape « Préparer et envoyer le devis » posée.

        Réponse : la touche (forme `relance_etape_v2`) + ``prochaine_touche``
        (l'étape « préparer le devis »), comme le « Fait ». Refus 400
        ``{"erreurs": {champ: message}}`` nommant le champ (409 pour une touche
        déjà traitée : un ÉTAT, ERR-ENF11-FUZZ-CRM). Jamais déclenché
        par un message ENTRANT : c'est un geste humain. Écriture → garde
        ``IsResponsableOrAdmin`` par défaut de ``get_permissions``."""
        etape = self.get_object()
        from .cadence_reponses import enregistrer_piece_recue, refus_piece_recue
        type_piece = (request.data.get('type_piece') or '').strip()
        refus = refus_piece_recue(etape, type_piece)
        if refus:
            champ, message = refus
            # ERR-ENF11-FUZZ-CRM — « touche déjà traitée » = ÉTAT : 409.
            return Response({'erreurs': {champ: message}}, status=(
                status.HTTP_409_CONFLICT if champ == 'etape'
                else status.HTTP_400_BAD_REQUEST))
        attachment = None
        fichier = request.FILES.get('fichier')
        if fichier:
            from django.contrib.contenttypes.models import ContentType

            from apps.records.models import Attachment
            from apps.records.storage import store_attachment
            meta, err = store_attachment(fichier, company=etape.company)
            if err:
                return Response(
                    {'erreurs': {'fichier': f'« Pièce jointe » : {err}'}},
                    status=status.HTTP_400_BAD_REQUEST)
            # ACRM22 — supprimée du stockage si le geste échoue ensuite.
            request._acrm22_cles.append(meta.get('file_key'))
            attachment = Attachment.objects.create(
                company=etape.company,
                content_type=ContentType.objects.get(
                    app_label='crm', model='lead'),
                object_id=etape.lead_id, uploaded_by=request.user, **meta)
        etape, _etape_devis = enregistrer_piece_recue(
            etape, request.user, type_piece=type_piece,
            attachment=attachment,
            note=(request.data.get('note') or '').strip())
        # SUIVI I7 — ``prochaine_touche`` = la plus proche touche OUVERTE du
        # lead (d'ordinaire l'étape « préparer le devis » posée ici).
        return self._reponse_fait(etape)

    @extend_schema(request=sd.corps('CrmReporterRequest',
                                    mode=serializers.ChoiceField(choices=['decaler', 'veille'], required=False),
                                    due_at=serializers.DateTimeField(required=False),
                                    rappel_le=sd.ChampJour(required=False),
                                    rappel_heure=serializers.RegexField(sd.MOTIF_HEURE, required=False),
                                    note=serializers.CharField(required=False, allow_blank=True,
                                                               max_length=500)),
                   extensions=sd.REPORTER_ECHEANCE, responses=RelanceEtapeSerializer)
    @action(detail=True, methods=['post'])
    @_geste_atomique
    def reporter(self, request, pk=None):
        """MRY10 — Reporte CETTE touche (et décale les suivantes du même
        delta). Corps : ``{due_at}`` (ISO) ou ``{rappel_le, rappel_heure?}``,
        et ``note`` (500 signes au plus), gardée sur l'étape et au journal.

        Décaler la seule touche du jour serait faux : les suivantes se
        téléscoperaient avec elle.

        CAD26 — ``mode`` : ``decaler`` (défaut, le geste historique) ou
        ``veille`` (« Mettre en veille jusqu'au… ») — la cadence se tait
        jusqu'à la date et reprend au MÊME barreau ; au-delà d'un mois, elle
        bascule en réveil daté (``services.mettre_en_veille``). La réponse est
        la touche qui portera la reprise (forme `relance_etape_v2`)."""
        mode = (request.data.get('mode') or '').strip()
        refus = refus_mode_report(mode)
        if refus:
            return self._refus(refus)
        etape = self.get_object()
        # SUIVI E8 — reporter une touche close déplaçait tout le reste du plan
        # (et son ancre) depuis une touche qui n'est plus la prochaine.
        refus = refus_deja_traitee(etape)
        if refus:
            return self._refus(refus)
        quand, champ, refus = controler_echeance(request.data)
        if refus:
            return self._refus(refus)
        note, refus = controler_note_report(request.data)
        if refus:
            return self._refus(refus)
        quand = horaire_du_report(etape, quand, champ, request.data)
        # CAD178 — compteur BEST-EFFORT du geste « Reporter », par famille
        # d'appareil (les deux modes, decaler ET veille, comptent). ACRM22 —
        # dans son propre point de sauvegarde.
        from .mesure_cadence import enregistrer_geste_appareil
        _best_effort(
            'mesure CAD178 reporter', enregistrer_geste_appareil,
            etape.company, 'reporter', request.META.get('HTTP_USER_AGENT', ''))
        avant = annulation_report.Photo(etape)
        etape = appliquer_report(
            etape, request.user, quand, mode, champ, note=note)
        from .cadence_plan import prochaine_touche_annoncee
        data = self.get_serializer(etape).data
        data['prochaine_touche'] = _prochaine_touche_publique(
            prochaine_touche_annoncee(etape.lead),
            retard=data['jours_ouvres_retard'])
        data['annulation_report'] = avant.jeton(request.user)
        return Response(data)

    @extend_schema(request=sd.corps('CrmAnnulerReportRequest',
                                    jeton=serializers.CharField(max_length=annulation_report.JETON_MAX)),
                   responses=RelanceEtapeSerializer)
    @action(detail=True, methods=['post'], url_path='annuler-report',
            permission_classes=[IsResponsableOrAdmin,
                                DroitDeLaGrille('crm_modifier')])
    @_geste_atomique
    def annuler_report(self, request, pk=None):
        """Annule le report qu'on vient de faire : ``jeton`` = la clé
        ``annulation_report`` rendue par ``reporter``. L'étape, sa suite et la
        date de relance reviennent où elles étaient ; 409 si la fiche a bougé
        depuis, passé 24 h, ou si le geste est celui d'un autre (403)."""
        etape = self.get_object()
        jeton = texte_verifie(request, 'jeton')
        if not jeton:
            return Response({'erreurs': {'jeton': 'Jeton obligatoire.'}},
                            status=status.HTTP_400_BAD_REQUEST)
        etape = annulation_report.annuler(etape, request.user, jeton)
        return Response(self.get_serializer(etape).data)


def __getattr__(nom):
    """``views.py`` importe ``LeadCadenceActionsMixin`` d'ici : la classe reste
    visible après son déplacement. Import à la demande : ``cadence_lead_views``
    lit ``_geste_atomique`` dans ce module, jamais l'inverse au chargement."""
    if nom == 'LeadCadenceActionsMixin':
        from .cadence_lead_views import LeadCadenceActionsMixin
        return LeadCadenceActionsMixin
    raise AttributeError(f'module {__name__!r} has no attribute {nom!r}')
