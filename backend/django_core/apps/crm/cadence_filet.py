"""Filet de sécurité après réponse : prochaine étape, paliers sans réponse, visite à planifier, rappel FDA (SPL12,
extrait de crm/services.py : déplacement pur).

Module de type (a) de la scission : il n'importe ni ``.services`` ni un
module racine ; ``services`` réexporte ce qu'il faut (façade).
"""
import datetime
import logging

from django.utils import timezone

from core.dates import aujourd_hui_local

from . import cadence_config, stages
from .cadence_config import (
    CLE_APPEL_APRES_REPONSE,
    CLE_CONFIRMATION,
    CLE_DEBRIEF,
    CLE_DECIDER_SUITE,
    CLE_DERNIER_APPEL,
    CLE_DEVIS,
    CLE_DEVIS_MODIFIE,
    CLE_MESSAGE_CRENEAU,
    CLE_PLANIFIER,
    CLE_RAPPEL_CONVENU,
    cle_de,
    q_etape,
)
from .cadence_reperes import _lead_premier_argument
from .portee_selectors import peut_contacter
from .cadence_plan import (
    _a_un_historique_client,
    _recaler_file,
    _sous_verrou_du_lead,
    arreter_cadence,
    deplacer_echeance_etape,
    initialiser_plan_relance,
    materialiser_touche_suivante,
    reporter_prochaine_touche,
    rouvrir_touches_arretees,
)
from .cadence_messages import SEGMENTS_PRO
from .cadence_reperes import (
    CLE_INFOS_DEVIS,
    CLE_PIECES_RECUES,
    CLE_RAPPEL_FDA,
    LIBELLE_CONFIRMER_SIGNATURE,
    LIBELLE_RELANCE_ACOMPTE,
    RAISON_FROID_REVEILS,
    journaliser_mise_au_froid,
    VISITE_CADENCE,
    VISITE_ORDRE_FILET,
    _KINDS_MESSAGE,
    _canal_configure,
    _echeance_configuree,
    _jour_de_visite_configure,
    q_etape_moteur,
    q_visite,
)
from .models import Lead, LeadActivity, RelanceEtape
from .activity import journal_systeme

logger = logging.getLogger(__name__)


#: AGR530 — la note de l'étape « Planifier la visite » posée à la place du
#: devis pour un pompage au point d'eau inconnu.
NOTE_RELEVE_POINT_EAU = (
    'Relevé du point d’eau : niveau et débit inconnus — demandez d’abord une '
    'photo de la fiche du foreur ou de l’autorisation ABH ; sinon le '
    'technicien les mesure.')

#: AGR530 — les gestes de VISITE : après eux, la reprise ne redemande ni pièces
#: ni visite (l'appel d'information, lui, passe toujours avant le devis).
_CLES_GESTES_VISITE = (CLE_PLANIFIER, CLE_CONFIRMATION, CLE_DEBRIEF)


#: Fondateur, 17/11/2026 — les marches de l'escalier « Après l'appel » qui
#: n'existent que parce que le client a communiqué (il a répondu par message,
#: ou demandé qu'on le rappelle).
CLES_ESCALIER_REPONSE = (CLE_APPEL_APRES_REPONSE, CLE_MESSAGE_CRENEAU,
                         CLE_DERNIER_APPEL, CLE_RAPPEL_CONVENU)


def q_traces_de_reponse():
    """Les étapes (tout statut) qui prouvent que le client a parlé : une visite
    (il l'a acceptée) ou une marche de ``CLES_ESCALIER_REPONSE``."""
    return q_visite() | q_etape(*CLES_ESCALIER_REPONSE)


def _client_a_deja_repondu(lead):
    """Fondateur, 17/11/2026 — joint ou chiffré (``_a_un_historique_client``), ou
    une étape ``q_traces_de_reponse`` déjà posée : son devis reste la suite du
    filet. Lu en lot par la promesse (``suite_touche.LecteurParcage``)."""
    return (_a_un_historique_client(lead)
            or lead.relance_etapes.filter(q_traces_de_reponse()).exists())


def _leads_visite_refusee(lead_ids):
    """17/12/2026 — ceux de ``lead_ids`` dont le client a déjà dit « Ne veut
    plus de visite » (``repondre_visite_abandonnee``) : le filet ne la lui
    redemande plus."""
    from .cadence_reponses import REPONSE_VISITE_ABANDONNEE, REPONSES_TOUCHE

    return set(RelanceEtape.objects.filter(
        q_etape(*_CLES_GESTES_VISITE), lead_id__in=lead_ids,
        statut=RelanceEtape.Statut.FAIT,
        note__startswith=REPONSES_TOUCHE[REPONSE_VISITE_ABANDONNEE]['note'],
    ).values_list('lead_id', flat=True))


def releve_eau_possible(lead):
    """AGR530 — ce que la FICHE seule dit, sans requête : pompage au niveau
    d'eau ou au débit inconnu, sans visite effectuée, et relançable."""
    from .devis_auto import visite_point_eau_avant_devis

    bloc = visite_point_eau_avant_devis(lead, point_eau_valide=False)
    return bool(bloc and bloc['requise'] and _lead_relancable(lead)
                and not getattr(lead, 'visite_effectuee', False))


def releves_eau_avant_devis(leads, company_id):
    """LA règle, lue par le moteur (``_poser_releve_point_eau``) et par la
    promesse d'écran (``suite_touche``) : les identifiants de ``leads`` (de la
    société ``company_id``) dont le devis cède la place au relevé du point
    d'eau. Aucun après un relevé validé, une visite déjà refusée par le client
    ou un rendez-vous déjà calé. Lecture en lot."""
    from apps.visites.selectors import (
        lead_ids_visite_a_venir, lead_ids_visite_close_ou_annulee,
        leads_a_point_eau_valide)

    candidats = {lead.pk: lead for lead in leads if releve_eau_possible(lead)}
    if not candidats:
        return set()
    ids = set(candidats) - _leads_visite_refusee(list(candidats))
    ids -= leads_a_point_eau_valide(company_id, list(ids))
    # Seules les fiches qui ont une visite relisent leur date, une par une.
    avec_visite = set(lead_ids_visite_a_venir(company_id, aujourd_hui_local())
                      .filter(lead_id__in=ids).values_list('lead_id', flat=True))
    avec_visite |= set(lead_ids_visite_close_ou_annulee(company_id, list(ids))
                       .values_list('lead_id', flat=True))
    return {i for i in ids
            if i not in avec_visite or not _visite_a_venir(candidats[i])}


def _poser_releve_point_eau(lead, user):
    """AGR530 — pose « Planifier la visite » (clé ``CLE_PLANIFIER``) au lieu
    du devis quand ``releves_eau_avant_devis`` le dit, sa note disant
    pourquoi. ``None`` (la suite ordinaire s'applique) pour tout autre lead,
    une visite déjà effectuée, déjà refusée par le client ou un rendez-vous
    déjà calé."""
    lead.refresh_from_db()
    if lead.pk not in releves_eau_avant_devis([lead], lead.company_id):
        return None
    etape = poser_filet_visite_a_planifier(lead, user)
    if etape is None:
        return None
    etape.note = NOTE_RELEVE_POINT_EAU
    etape.save(update_fields=['note'])
    journal_systeme(
        company=lead.company, lead=lead,
        kind=LeadActivity.Kind.NOTE,
        body=(f'Étape « {etape.libelle} » posée automatiquement à la place du '
              f'devis — {NOTE_RELEVE_POINT_EAU}'))
    return etape


@_sous_verrou_du_lead(_lead_premier_argument)
def assurer_prochaine_etape_apres_succes(lead, user,
                                         libelle=None,
                                         avec_plan_devis=True,
                                         brouillon_compris=False,
                                         canal_touche=None,
                                         libelle_touche_close='',
                                         issue_touche_close='',
                                         demarrer_plan=True,
                                         cle=None,
                                         cle_touche_close=None):
    """QJ-INVARIANT (fondateur 07/09/2026) — un lead ACTIF ne reste JAMAIS
    sans prochaine étape : sa liste de relances ne se termine que par le
    parking Froid ou la signature.

    Appelée partout où un geste de relance peut laisser zéro touche ouverte
    (issue « joint »/« intéressé », étape générique traitée, refus, reprise
    d'un lead perdu). Suites possibles, dans cet ordre :

    * le lead a un devis ENVOYÉ encore relançable → le PLAN APRÈS-DEVIS
      démarre (idempotent par devis, ``initialiser_plan_relance``).
      RELANCE-SUITE (fondateur 08/09/2026, lead test1 aa) : un BROUILLON ne
      compte que si ``brouillon_compris`` — quand l'humain vient de cocher
      l'étape « préparer et envoyer le devis » (devis parti par WhatsApp hors
      ERP, statut resté brouillon : cas AR du 07/09). JAMAIS depuis une issue
      « joint » : le suivi de proposition vient APRÈS l'envoi du devis, pas
      après la première réponse du client (le 08/09, un brouillon jamais
      envoyé faisait sauter l'appel ET l'envoi du devis) ;
    * sinon, si la touche qui vient d'aboutir était un MESSAGE
      (``canal_touche`` WhatsApp/e-mail) → UNE étape « appeler le client »
      au prochain créneau d'appel : il a répondu, on l'appelle ;
    * sinon → UNE étape `generique` (``libelle``, par défaut « préparer et
      envoyer le devis ») à demain, au prochain créneau de la société.

    No-op dès qu'une prochaine étape existe déjà, ou que le lead est signé,
    au froid (le réveil s'en charge), perdu ou archivé. Renvoie l'étape
    posée (la première du plan) ou ``None``.

    CAD2 — ``demarrer_plan=False`` : le suivi de proposition peut être
    POURSUIVI (barreau suivant d'un plan déjà consommé, CAD1) mais JAMAIS
    DÉMARRÉ depuis son barreau 1. C'est le cas d'une étape de VISITE close :
    après un débrief, « Le PDF s'ouvre bien ? » serait un contresens — la
    suite est alors l'étape générique.

    PARAM-CADENCE (décision fondateur du 25/09/2026) — l'étape posée est une
    CLÉ du gabarit « Après l'appel (avant devis) » de Paramètres (``cle`` ;
    ``libelle`` n'est plus lu que pour retrouver la clé d'un libellé par
    défaut) : libellé, délai, canal, heure et gabarit de message viennent du
    barreau de la société (``cadence_config.config_cle``). La touche close est
    reconnue par sa clé (``cle_touche_close``, déduite de
    ``libelle_touche_close`` à défaut)."""
    from . import horaires

    if not getattr(lead, 'pk', None):
        return None
    # L'instance peut être périmée (même précaution que `cloturer_cadence`).
    lead.refresh_from_db(
        fields=['stage', 'perdu', 'is_archived', 'ne_plus_contacter'])
    if (lead.perdu or lead.is_archived
            or not peut_contacter(lead)):  # opposition, et exemple (K7)
        return None
    if lead.stage in (stages.SIGNED, stages.COLD):
        return None
    if lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).exists():
        return None
    suivi = _reprendre_suivi_de_proposition(
        lead, user, avec_plan_devis=avec_plan_devis,
        brouillon_compris=brouillon_compris, demarrer_plan=demarrer_plan)
    if suivi is not None:
        return suivi
    # PARAM-CADENCE — l'étape à poser est une CLÉ (défaut : le devis).
    par_defaut = not cle and not libelle and canal_touche is None
    cle = (cle or (cle_de(RelanceEtape(libelle=libelle)) if libelle else '')
           or CLE_DEVIS)
    cle_close = (cle_touche_close if cle_touche_close is not None
                 else cle_de(RelanceEtape(libelle=libelle_touche_close or '')))

    def _actif(cle_palier):
        return cadence_config.config_cle(lead.company, cle_palier)['actif']

    if canal_touche in _KINDS_MESSAGE and _actif(CLE_APPEL_APRES_REPONSE):
        # RELANCE-SUITE — message répondu : on l'appelle, dès le prochain
        # créneau d'appel (maintenant si la fenêtre est ouverte). Palier
        # désactivé dans Paramètres : sauté, la suite est le devis.
        cle = CLE_APPEL_APRES_REPONSE
    # CAD102 — « il a écrit, puis il ne décroche plus » : avant de réclamer un
    # devis pour quelqu'un que personne n'a jamais eu au téléphone, on pose un
    # ou deux gestes rapprochés pour LE JOINDRE (voir
    # `_FILET_SANS_REPONSE_PALIERS`, bas de fichier). Chaque palier est une
    # étape de filet de plus, jamais un barreau du protocole, et il n'y en a
    # qu'UNE d'ouverte à la fois (CKP2). Un palier désactivé est SAUTÉ.
    palier = prochain_palier_sans_reponse(cle_close, issue_touche_close,
                                          _actif)
    if palier is not None:
        cle = palier
    if cle_close and cle == cle_close:
        # CEINTURE anti-tapis-roulant (TREADMILL-1538) : ne JAMAIS re-poser à
        # l'identique la touche qu'on vient de clore — « Fait » doit toujours
        # faire avancer. L'étape de DÉCISION prend le relais.
        # CAD3 — sauf si l'issue saisie est « à rappeler » : le client n'a rien
        # arbitré, il a demandé du temps. L'étape porte alors un libellé de
        # RAPPEL, jamais « perdu (motif) ou relance ultérieure ».
        cle = (CLE_RAPPEL_CONVENU if issue_touche_close == 'rappel'
               else CLE_DECIDER_SUITE)
    # AGR530 (D-AGR-4 côté cadence) — l'étape à poser serait le DEVIS, mais le
    # lead est AGRICOLE et un groupe HYDRAULIQUE de la règle « devis auto
    # prêt » manque (HMT/niveau, ou débit/besoin) : le devis ne se chiffre
    # pas. La suite est « Planifier la visite — relevé du point d'eau ».
    # Jamais après un geste de VISITE (« Ne veut plus de visite » : la reprise
    # pose le devis comme aujourd'hui), ni après une visite effectuée.
    if cle == CLE_DEVIS and cle_close not in _CLES_GESTES_VISITE:
        # CADV29 (D-CADV-10) — un lead PRO sans pièce ne reçoit pas le devis
        # d'emblée : « Pièces reçues ? » d'abord (J+3, puis J+7).
        pieces = _poser_pieces_ci(lead, user, cle_close=cle_close)
        if pieces is not None:
            return pieces
        visite = _poser_releve_point_eau(lead, user)
        if visite is not None:
            return visite
    # Fondateur, 17/11/2026 — le filet ne réclame jamais le devis d'un client
    # qui n'a jamais répondu (``_client_a_deja_repondu``) : « Décider la suite ».
    # Sauf suite demandée par l'appelant (clé, libellé ou canal d'une réponse),
    # « à rappeler » (il a parlé), geste de visite, ou « Décider la suite » close.
    if (cle == CLE_DEVIS and par_defaut and issue_touche_close != 'rappel'
            and cle_close not in _CLES_GESTES_VISITE + (CLE_DECIDER_SUITE,)
            and not _client_a_deja_repondu(lead)):
        cle = CLE_DECIDER_SUITE
    # Fondateur, 15/12/2026 — « contacté » ne veut pas dire « qualifié » : tant
    # que la fiche ne permet pas de chiffrer, la suite est UN appel pour obtenir
    # ce qui manque, jamais l'étape devis (``infos_devis_dues``). 17/12/2026 —
    # une visite refusée ou annulée n'y échappe pas.
    manquantes = []
    if cle == CLE_DEVIS:
        infos = _poser_appel_infos_devis(lead, user, cle_close=cle_close,
                                         issue_close=issue_touche_close)
        if infos is not None:
            return infos
        manquantes = infos_devis_manquantes(lead)
    config = cadence_config.config_cle(lead.company, cle)
    # CAD102 — le recalage suit le CANAL de l'étape posée : un message se cale
    # sur la fenêtre des messages, un appel sur celle des appels (la pause du
    # vendredi ne vise que les appels). Aucune règle d'horaire n'est réécrite.
    quand = _echeance_configuree(lead, config)
    libelle = config['libelle']
    etape = RelanceEtape.objects.create(
        company=lead.company, lead=lead, cadence='generique', ordre=1,
        canal=_canal_configure(config), libelle=libelle, cle=cle,
        # CAD18 — l'étape de filet porte un GABARIT quand son barreau en a un
        # (« Appeler le client — il a répondu au message » : le lead le plus
        # chaud du portefeuille était le seul à perdre son script).
        template_cle=config['template_cle'],
        due_at=quand, due_date=quand.astimezone(horaires.CASABLANCA).date(),
        note=('Posée automatiquement : aucune autre relance ouverte.'
              + (f' {DEBUT_NOTE_INFOS_MANQUANTES}{", ".join(manquantes)}.'
                 if manquantes else '')))
    # ACRM37 — LE recalage unique : la file pointe la prochaine touche
    # ouverte (celle-ci, sauf si une plus proche existe déjà).
    _recaler_file(lead, user)
    # Note SYSTÈME (``user=None``, même motif que `arreter_cadence`) : poser
    # un rappel n'est pas AVOIR contacté le lead (garde QJ7).
    quand_local = quand.astimezone(horaires.CASABLANCA)
    journal_systeme(
        company=lead.company, lead=lead,
        kind=LeadActivity.Kind.NOTE,
        body=(f'Étape « {libelle} » posée automatiquement pour le '
              f'{quand_local:%d/%m/%Y à %H:%M} — aucune autre relance '
              'ouverte.'))
    return etape


#: L5S-077 — ce que portent en note les étapes du suivi mises en pause : c'est
#: à elle que la reprise les reconnaît.
MOTIF_SUIVI_EN_PAUSE = 'question de prix, suivi de proposition en pause'


def mettre_en_pause_le_suivi(lead, user):
    """L5S-077 — ferme TOUTES les étapes ouvertes du suivi de proposition, quelle
    que soit l'étape où le client a répondu (visite et filet compris). Les
    gestes de visite restent : ce ne sont pas des relances. Renvoie leur
    nombre ; ``_rouvrir_le_suivi_en_pause`` les rend."""
    return arreter_cadence(
        lead, user=user, motif=MOTIF_SUIVI_EN_PAUSE,
        cadences=[VISITE_CADENCE], garder=q_visite())


def _rouvrir_le_suivi_en_pause(lead, user, devis):
    """La reprise après ``mettre_en_pause_le_suivi`` : les mêmes étapes, à leur
    place dans le plan. Une date passée entre-temps glisse au prochain créneau,
    le reste du plan avec elle. ``None`` si rien n'est en pause pour ce devis ou
    si le suivi a avancé depuis."""
    from django.db.models import Q

    from . import cadence_temps
    from .cadence_echeances import apres_le_creux

    barreaux = lead.relance_etapes.filter(
        cadence=VISITE_CADENCE, devis=devis).exclude(q_visite())
    pause = barreaux.filter(
        statut=RelanceEtape.Statut.ANNULEE, traite_par__isnull=True,
        note=MOTIF_SUIVI_EN_PAUSE).order_by('-traite_le').first()
    if pause is None or barreaux.filter(
            Q(created_at__gt=pause.traite_le)
            | Q(traite_par__isnull=False, traite_le__gt=pause.traite_le)
    ).exists():
        return None
    rouvertes = rouvrir_touches_arretees(
        lead, user, motif=MOTIF_SUIVI_EN_PAUSE, depuis=pause.traite_le)
    if not rouvertes:
        return None
    premiere = min(rouvertes, key=lambda e: (e.due_date, e.ordre))
    quand = premiere.due_at and cadence_temps.echeance_jamais_echue(
        premiere.due_at, company=lead.company, canal=premiere.canal)
    if quand and quand != premiere.due_at:
        reporter_prochaine_touche(
            lead, user, apres_le_creux(quand, lead.company, premiere.canal),
            etape=premiere, journaliser=False, compter_report=False)
    return premiere


def _reprendre_suivi_de_proposition(lead, user, *, avec_plan_devis,
                                    brouillon_compris, demarrer_plan):
    """La PREMIÈRE suite du filet (extraite telle quelle de
    ``assurer_prochaine_etape_apres_succes``) : le suivi de proposition
    POURSUIVI (CAD1, SUIVI E6) ou DÉMARRÉ (devis envoyé relançable, ou devis
    parti hors ERP avec ``brouillon_compris``). Renvoie sa touche ouverte, ou
    ``None`` : l'appelant pose alors son étape générique (le filet) ou rien
    (``cloturer_reveils_sans_reponse``)."""
    # Frontière M3 : le devis du lead se lit via le sélecteur de ventes.
    from apps.ventes.selectors import dernier_devis_relancable_du_lead
    # ``avec_plan_devis=False`` (refus) : relancer la PROPOSITION que le
    # client vient de refuser serait un contresens — étape de décision
    # générique seulement.
    devis = (dernier_devis_relancable_du_lead(
                 lead, brouillon_compris=brouillon_compris)
             if avec_plan_devis else None)
    if avec_plan_devis:
        en_pause = _rouvrir_le_suivi_en_pause(lead, user, devis)
        if en_pause is not None:
            return en_pause
    if devis is not None:
        # CAD1 — le filet ne REJOUE jamais un plan dont des barreaux sont
        # déjà CONSOMMÉS pour le MÊME devis. Il le POURSUIT : la suite d'une
        # touche 5 clôturée « intéressé » est la touche 6, jamais la touche 1.
        # Sans ce garde-fou, l'idempotence de `initialiser_plan_relance` — qui
        # ne porte que sur les touches OUVERTES (TREADMILL-1538) — laissait
        # repartir les dix barreaux depuis « maintenant », et le client qui
        # venait de se dire intéressé recevait « Le PDF s'ouvre bien ? ».
        # « Consommé » = traité par un humain (FAIT/SAUTÉE) : un plan ANNULÉ
        # par le moteur reste redémarrable, c'est tout l'objet de
        # TREADMILL-1538.
        consomme = _dernier_barreau_consomme(lead, 'apres_devis', devis)
        if consomme is not None:
            suite = materialiser_touche_suivante(consomme, user)
            if suite is not None:
                # SUIVI I6 (30/09/2026) — ``materialiser_touche_suivante`` ne
                # touche ni ``Lead.relance_date`` ni le Calendrier : l'appelant
                # (``marquer_etape_relance``) les avait recalés AVANT ce filet,
                # sur « plus rien d'ouvert ». Sans ce recalage, la touche
                # reprise était ouverte et ``relance_date`` restait vide.
                _recaler_file(lead, user)
                return suite
        elif demarrer_plan:
            etapes = initialiser_plan_relance(
                lead, user, cadence='apres_devis', devis=devis)
            ouvertes = [e for e in etapes
                        if e.statut == RelanceEtape.Statut.A_FAIRE]
            if ouvertes:
                _recaler_file(lead, user)
                return ouvertes[0]
        # Plan déjà consommé pour CE devis → l'étape générique de l'appelant.
        # CAD2 — idem quand l'appelant interdit le DÉMARRAGE (étape de visite
        # close) : on poursuit, on ne rejoue jamais depuis le barreau 1.
    elif avec_plan_devis:
        # SUIVI E6 (30/09/2026) — aucun devis relançable dans l'ERP, mais un
        # suivi de proposition a DÉJÀ servi (devis parti hors ERP,
        # TREADMILL-1538) : on le POURSUIT depuis son dernier barreau
        # consommé, exactement comme CAD1 le fait pour un devis de l'ERP.
        # Sans cela, « Client joint » sur un barreau sans devis posait
        # « Préparer et envoyer le devis » À CÔTÉ du barreau suivant (deux
        # touches ouvertes), et clore « Question de prix » re-posait l'étape
        # devis au lieu de reprendre le suivi. Plan épuisé : l'étape
        # générique de l'appelant.
        consomme = (_dernier_barreau_consomme(lead, 'apres_devis', None)
                    if _suivi_de_proposition_existe(lead) else None)
        if consomme is not None:
            suite = materialiser_touche_suivante(consomme, user)
            if suite is not None:
                # SUIVI I6 — même recalage que la reprise CAD1 ci-dessus.
                _recaler_file(lead, user)
                return suite
        elif brouillon_compris:
            # TREADMILL-1538 — cas AR intégral : « un devis parti hors ERP
            # compte aussi ». Aucun devis dans l'ERP, mais l'humain vient de
            # cocher « préparer et envoyer le devis » : le suivi de
            # proposition démarre SANS objet devis (les gabarits vivent très
            # bien sans lui — MRY13 omet toute phrase sans valeur réelle),
            # plutôt que de re-poser le même filet à l'infini. SUIVI E6 —
            # seulement si AUCUN barreau n'a été consommé : sinon le suivi
            # est poursuivi (ci-dessus), jamais rejoué depuis le barreau 1.
            etapes = initialiser_plan_relance(
                lead, user, cadence='apres_devis', depart=timezone.now(),
                devis=None)
            ouvertes = [e for e in etapes
                        if e.statut == RelanceEtape.Statut.A_FAIRE]
            if ouvertes:
                _recaler_file(lead, user)
                return ouvertes[0]
    return None


#: Décision fondateur du 16/11/2026 — « un DERNIER réveil sans réponse envoie le
#: lead au Froid et ne pose rien ». Raison de parcage : celle d'un suivi de devis
#: épuisé (« Pas maintenant (sans date) », Nurture) — « injoignable » exigerait
#: des appels tracés (CADV22). La note du chatter dit pourquoi.
RAISON_FIN_DES_REVEILS = 'pas_maintenant_sans_date'
NOTE_FIN_DES_REVEILS = ('Réveils terminés sans réponse : le dossier est rangé au '
                        'Froid, plus aucune relance n’est programmée.')


@_sous_verrou_du_lead(_lead_premier_argument)
def cloturer_reveils_sans_reponse(lead, user):
    """La fin de la cadence ``reveil`` (``cloturer_cadence`` : dernière touche
    close « pas de réponse » ou une de ses précisions, ou sautée).

    Décision fondateur du 16/11/2026 : avant, un lead HORS Froid recevait du
    filet « Préparer et envoyer le devis » pour le lendemain (64 leads jamais
    joints en production). Désormais un suivi de proposition pas allé au bout
    REPREND (la moitié « sauf suivi », inchangée) ; sinon le lead est PARQUÉ au
    Froid (``parquer_lead``) et RIEN n'est posé — ni réveil (pas de boucle), ni
    étape. ``exiger_touche=False`` : la règle des appels tracés protège la prise
    de contact d'un lead frais ; ici la cadence de réveil est la touche, et son
    refus reposerait un appel, ce que la décision exclut. Un client pro est
    parqué comme les autres (aucun chemin pro au bout des réveils : CADV103 ne
    lui en pose plus). No-op au Froid, signé, perdu, archivé, « ne plus
    contacter », ou si une autre étape reste ouverte. Renvoie True si parqué."""
    from .fiche_funnel import parquer_lead

    lead.refresh_from_db(fields=['stage', 'perdu', 'is_archived', 'ne_plus_contacter',
                                 'parc_etat', 'parc_raison', 'parc_jusqu_au'])
    if (lead.stage in (stages.SIGNED, stages.COLD) or lead.perdu or lead.is_archived
            or lead.ne_plus_contacter
            or lead.relance_etapes.filter(statut=RelanceEtape.Statut.A_FAIRE).exists()):
        return False
    if _reprendre_suivi_de_proposition(lead, user, avec_plan_devis=True,
                                       brouillon_compris=False,
                                       demarrer_plan=True) is not None:
        return False
    parquer_lead(lead, RAISON_FIN_DES_REVEILS, None, user, exiger_touche=False)
    journaliser_mise_au_froid(lead, RAISON_FROID_REVEILS, body=NOTE_FIN_DES_REVEILS)
    return True


# ── VISITE-CADENCE — LE SUIVI COMMERCIAL RÉAGIT À LA VISITE ──────────────────
#
# Ordre fondateur du 15/09/2026. La visite technique se place APRÈS l'envoi du
# devis, comme outil de closing. Trois conséquences, et elles vivent ICI (pas
# dans les récepteurs, qui restent minces et se contentent d'appeler) :
#
#   * quand un RENDEZ-VOUS est pris, les messages génériques de relance se
#     TAISENT jusqu'après la visite — continuer à demander « le PDF s'ouvre
#     bien ? » à quelqu'un qui reçoit le technicien jeudi est le genre de
#     faute qui décrédibilise tout le suivi — et deux gestes utiles les
#     remplacent en attendant ;
#
#     AMENDEMENT FONDATEUR (15/09/2026) — ils se TAISENT, ils ne MEURENT PAS.
#     La première écriture de ce lot ANNULAIT la cadence après-devis : le lead
#     perdait sa place dans le protocole, et une visite qui n'aboutit pas
#     laissait un dossier sans suivi (ou, pire, exigeait un REDÉMARRAGE de
#     cadence — un client reprenant le plan au barreau 1 après avoir déjà reçu
#     neuf messages). On DÉCALE désormais : la touche pendante, tout ce qui la
#     suit, ET l'ancre de la cadence glissent jusqu'après le débrief. Le lead
#     garde sa POSITION EXACTE (même ordre, même libellé, même reste de plan) ;
#     si la visite ne donne rien, le suivi reprend tout seul là où il en était.
#     Aucun `initialiser_plan_relance` n'est appelé sur un lead qui a déjà des
#     étapes après-devis : il n'y a JAMAIS de restart.
#   * quand le technicien repart, le RESPONSABLE doit rappeler sous 24-48 h,
#     tant que la visite est fraîche ;
#   * le TEXTE LIBRE du terrain entre dans l'historique du lead : c'est
#     souvent la seule trace de ce que le client a dit sur place.
#
# Aucune de ces fonctions ne touche ``Lead.stage`` : le statut d'une visite est
# un layer DOCUMENT, jamais une étape de funnel (``STAGES.py`` intact).


def _lead_relancable(lead):
    """Vrai si l'on a le droit de poser une relance sur ce lead.

    Les refus de ``initialiser_plan_relance``, relus ICI parce que les étapes
    de visite ne passent pas par lui : un lead perdu, archivé, « ne plus
    contacter » ou d'exemple (K7) ne reçoit AUCUNE touche — même pour une
    visite qui aurait été calée avant la décision."""
    return not (getattr(lead, 'ne_plus_contacter', False)
                or getattr(lead, 'exemple', False)
                or getattr(lead, 'perdu', False)
                or getattr(lead, 'is_archived', False))


def _visite_a_venir(lead):
    """Vrai si une visite technique est DÉJÀ calée à une date non passée.

    Lecture cross-app par le SÉLECTEUR de l'app visites (frontière M3 : `crm`
    n'importe jamais ``apps.visites.models``). Best-effort — module absent ou
    en erreur ⇒ « on ne sait pas » ⇒ on répond NON, et le filet se pose : un
    rappel en trop vaut mieux qu'une visite jamais calée."""
    try:
        from apps.visites.selectors import visites_pour_lead

        aujourdhui = aujourd_hui_local().isoformat()
        return any(ligne['date_prevue'] and ligne['date_prevue'] >= aujourdhui
                   for ligne in visites_pour_lead(lead))
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.warning(
            'VISITE-CADENCE: visites du lead #%s illisibles',
            getattr(lead, 'pk', '?'), exc_info=True)
        return False


def _etape_visite_ouverte(lead, *cles):
    """L'étape de visite de clé ``cles`` encore À FAIRE sur ce lead, ou
    ``None`` — reconnue par sa CLÉ (ou son libellé par défaut, étape posée
    avant la clé), jamais par un libellé renommé."""
    return (lead.relance_etapes
            .filter(q_etape(*cles), statut=RelanceEtape.Statut.A_FAIRE)
            .order_by('due_date', 'pk')
            .first())


def _config_visite(lead, cle):
    """PARAM-CADENCE — le barreau « Visite technique » de la société."""
    return cadence_config.config_cle(lead.company, cle)


def _poser_etape_visite(lead, *, cle, ordre, quand, devis_id=None,
                        config=None, note='', libelle=''):
    """Crée UNE étape de visite à la date LOCALE ``quand`` (un ``date``).

    Recalée sur la fenêtre d'appel/message de la société (MRY8), comme toute
    autre touche : confirmer une visite à 6 h du matin ne rendrait service à
    personne. IDEMPOTENTE par clé : une étape de la même clé déjà ouverte
    est DÉPLACÉE, jamais dupliquée — une re-planification ne doit pas laisser
    deux « Confirmer la visite » dans la file.

    PARAM-CADENCE — libellé, canal, heure et gabarit de message viennent du
    barreau « Visite technique » de la société (clé ``cle``) ; l'étape porte
    cette clé."""
    from . import horaires

    config = config or _config_visite(lead, cle)
    echeance = _jour_de_visite_configure(lead, config, quand)
    etape = _etape_visite_ouverte(lead, cle)
    if etape is not None:
        champs = []
        if note and etape.note != note:
            # CADV130 — une nouvelle demande du client : ses DERNIERS
            # créneaux remplacent les anciens (le panneau d'appel lit la note).
            etape.note = note
            champs.append('note')
        if libelle and etape.libelle != libelle:
            # R2-04 — l'étape née d'une demande du CLIENT le dit (rien n'est
            # « convenu ») ; reconnue par sa clé, jamais par ce libellé.
            etape.libelle = libelle
            champs.append('libelle')
        if champs:
            etape.save(update_fields=champs)
        # COCKPIT-CONTRÔLE — recalage sur la nouvelle date de visite : un
        # déplacement du MOTEUR (l'origine suit, rien n'est compté).
        return deplacer_echeance_etape(etape, echeance)
    canal = _canal_configure(config)
    if not peut_contacter(lead, canal):
        return None
    return RelanceEtape.objects.create(
        company=lead.company, lead=lead, cadence=VISITE_CADENCE, ordre=ordre,
        canal=canal, libelle=libelle or config['libelle'], cle=cle,
        template_cle=config['template_cle'],
        due_at=echeance,
        due_date=echeance.astimezone(horaires.CASABLANCA).date(),
        devis_id=devis_id,
        note=note or 'Posée automatiquement : visite technique planifiée.')


def poser_filet_visite_a_planifier(lead, user, *, devis_id=None, note='',
                                   libelle=''):
    """Le client a dit OUI au principe de la visite : reste à caler la date.

    Une étape d'APPEL due AUJOURD'HUI — pas demain : un accord de principe se
    transforme en rendez-vous dans la foulée, sinon il refroidit. No-op si un
    rendez-vous est déjà calé (le client avait déjà sa date) ou si le lead
    n'est plus relançable. Renvoie l'étape posée, ou ``None``.

    Appelée deux fois pour UNE issue « visite acceptée » saisie sur une touche
    (décision fondateur du 24/09/2026) : par le récepteur d'issue MRY9, qui ne
    connaît pas la touche, puis par ``marquer_etape_relance``, qui la connaît.
    L'étape est UNE (idempotente par libellé) ; le devis de la touche lui est
    rattaché s'il lui manquait."""
    if not _lead_relancable(lead) or _visite_a_venir(lead):
        return None
    config = _config_visite(lead, CLE_PLANIFIER)
    etape = _poser_etape_visite(
        lead, cle=CLE_PLANIFIER, ordre=VISITE_ORDRE_FILET,
        quand=aujourd_hui_local() + datetime.timedelta(
            days=config['delai_jours']),
        devis_id=devis_id, config=config, note=note, libelle=libelle)
    if devis_id is not None and etape.devis_id is None:
        etape.devis_id = devis_id
        etape.save(update_fields=['devis'])
    _recaler_file(lead, user)
    return etape


def _suivi_de_proposition_existe(lead):
    """Un suivi de proposition a-t-il déjà existé pour ce lead (un barreau
    ``apres_devis`` du protocole, quel que soit son statut — hors gestes de
    visite) ? C'est la trace d'un devis parti HORS ERP : cocher « préparer et
    envoyer le devis » démarre le suivi sans objet devis (TREADMILL-1538)."""
    return (lead.relance_etapes.filter(cadence='apres_devis')
            .exclude(q_visite()).exists())


# ── AGR522 — DOSSIER DE SUBVENTION FDA : LE RAPPEL DES 3 MOIS ───────────────
#
# Guide FDA 2024 (p.22-23, tableau « Délais ») : « Demande de subvention —
# 3 mois à compter de la date de l'approbation préalable », après la
# RÉALISATION. Au passage à « accordé », une étape MANUELLE datée est posée
# pour le lendemain (filet hors gabarit — jamais une touche de cadence,
# CAD124). Ce délai n'est JAMAIS écrit au client.


#: Délai du Guide FDA 2024 (p.22-23) entre l'approbation préalable et la
#: demande de subvention.
DELAI_DEMANDE_SUBVENTION_MOIS = 3


def _ajouter_mois(jour, mois):
    """``jour`` + ``mois`` mois calendaires (jour ramené à la fin du mois)."""
    import calendar

    total = jour.month - 1 + mois
    annee, mois_cible = jour.year + total // 12, total % 12 + 1
    dernier = calendar.monthrange(annee, mois_cible)[1]
    return jour.replace(year=annee, month=mois_cible,
                        day=min(jour.day, dernier))


def _libelle_rappel_subvention(approbation):
    """Le libellé de l'étape « délai FDA » pour une approbation préalable."""
    limite = _ajouter_mois(approbation, DELAI_DEMANDE_SUBVENTION_MOIS)
    return (f'Approbation préalable du {approbation:%d/%m} : la pose ET le '
            'dépôt de la demande de subvention doivent tenir avant le '
            f'{limite:%d/%m} (3 mois — Guide FDA 2024, p.22-23)')


#: ACRM45 (C-ACRM-040) — la CLÉ STABLE du rappel FDA : l'étape se retrouve
#: par elle, jamais par son libellé (qui porte la date d'approbation et
#: changeait donc à chaque correction de cette date — deux rappels ouverts).
#: La constante vit dans ``cadence_reperes`` (importée plus haut) : le filet
#: la reconnaît (``est_etape_de_filet``) sans cycle d'import.

#: Le début du libellé d'avant ACRM45 (``cle`` vide) : une étape ouverte
#: posée avant la clé est ADOPTÉE (sa clé est posée), jamais doublée.
_PREFIXE_LIBELLE_RAPPEL_FDA = 'Approbation préalable du '


def _rappel_fda_ouvert(lead):
    """ACRM45 — l'étape « délai FDA » OUVERTE du lead (clé stable, ou
    libellé d'avant la clé), ou ``None``."""
    from django.db.models import Q

    return (lead.relance_etapes
            .filter(statut=RelanceEtape.Statut.A_FAIRE)
            .filter(Q(cle=CLE_RAPPEL_FDA)
                    | Q(cle='',
                        libelle__startswith=_PREFIXE_LIBELLE_RAPPEL_FDA,
                        libelle__contains='Guide FDA'))
            .order_by('due_date', 'pk').first())


def poser_rappel_subvention(lead, user=None):
    """AGR522 — pose (ou retrouve) l'étape MANUELLE du délai FDA pour demain.

    ACRM45 — l'étape se retrouve par sa CLÉ STABLE (``CLE_RAPPEL_FDA``) :
      * « accordé » daté, aucune étape ouverte → elle est posée (demain) ;
      * la date d'approbation CHANGE → l'étape ouverte est DÉPLACÉE (libellé
        à la nouvelle date, échéance au prochain créneau de demain) — jamais
        un second rappel ;
      * le statut QUITTE « accordé » → l'étape ouverte est ANNULÉE (tracée).
    Puis la file est recalée (``_recaler_file``). Renvoie l'étape ouverte, ou
    ``None`` quand il n'y en a plus."""
    if lead is None:
        return None
    ouverte = _rappel_fda_ouvert(lead)
    accorde = (lead.dossier_subvention == Lead.DossierSubvention.ACCORDE
               and lead.dossier_subvention_le is not None)
    if not accorde:
        if ouverte is not None:
            ouverte.statut = RelanceEtape.Statut.ANNULEE
            ouverte.note = ('Annulée : le dossier de subvention n\'est plus '
                            '« accordé ».')
            ouverte.traite_le = timezone.now()
            ouverte.save(update_fields=['statut', 'note', 'traite_le'])
            journal_systeme(
                company=lead.company, lead=lead,
                kind=LeadActivity.Kind.NOTE,
                body=('Rappel du délai FDA annulé : le dossier de subvention '
                      'n\'est plus « accordé ».'))
            _recaler_file(lead, user)
        return None
    from . import horaires

    libelle = _libelle_rappel_subvention(lead.dossier_subvention_le)
    if ouverte is not None:
        if ouverte.libelle != libelle or ouverte.cle != CLE_RAPPEL_FDA:
            ouverte.libelle = libelle
            ouverte.cle = CLE_RAPPEL_FDA
            ouverte.save(update_fields=['libelle', 'cle'])
            quand = horaires.prochain_creneau_appel(
                timezone.now() + datetime.timedelta(days=1), lead.company,
                canal=ouverte.canal)
            ouverte = deplacer_echeance_etape(ouverte, quand)
        _recaler_file(lead, user)
        return ouverte
    etape = _poser_etape_de_filet(
        lead, libelle=libelle, canal=RelanceEtape.Canal.APPEL,
        vise=timezone.now() + datetime.timedelta(days=1),
        note='Posée automatiquement : dossier de subvention accordé — délai '
             'interne, jamais écrit au client.')
    if etape is None:
        return None
    if etape.cle != CLE_RAPPEL_FDA:
        etape.cle = CLE_RAPPEL_FDA
        etape.save(update_fields=['cle'])
    _recaler_file(lead, user)
    return etape


#: CADV29 (D-CADV-10) — un devis commercial/industriel exige des factures :
#: avant l'étape devis, UNE étape WhatsApp « Relancer le client pour ses pièces »
#: à J+3, puis une seconde à J+7 (après le premier « joint »). Retrouvée par sa
#: CLÉ (jamais par son libellé : les étapes déjà ouvertes gardent l'ancien
#: « Pièces reçues ? »). Son message est ``relance_pieces``.
LIBELLE_PIECES_RECUES = 'Relancer le client pour ses pièces (factures, schéma)'
TEMPLATE_PIECES_RECUES = 'relance_pieces'
_PIECES_CI_JOURS = (3, 4)


def etat_pieces_ci(lead_ids):
    """CADV29 — ``{lead_id: (pièce reçue ?, passages « Pièces reçues ? » posés)}``,
    en lot : deux requêtes, quel que soit le nombre de leads. La pièce se lit au
    chatter « Pièce reçue » de ``enregistrer_piece_recue``."""
    from collections import Counter

    ids = set(lead_ids)
    recues = set(LeadActivity.objects.filter(
        lead_id__in=ids, body__icontains='Pièce reçue',
    ).values_list('lead_id', flat=True))
    passes = Counter(RelanceEtape.objects.filter(
        lead_id__in=ids, cle=CLE_PIECES_RECUES,
    ).values_list('lead_id', flat=True))
    return {i: (i in recues, passes[i]) for i in ids}


def pieces_ci_dues(lead, cle_close, piece_recue, nb_passes):
    """CADV29 — LA règle, lue par le moteur (``_poser_pieces_ci``) et par la
    promesse d'écran (``suite_touche``) : la prochaine étape « devis » de ce lead
    cède-t-elle la place à « Pièces reçues ? » ? Fonction PURE.

    Lead commercial/industriel sans pièce reçue, premier passage, ou second si
    c'est le premier qu'on vient de clore. Sinon le devis."""
    if lead.type_installation not in SEGMENTS_PRO or piece_recue:
        return False
    return nb_passes == 0 or (nb_passes == 1 and cle_close == CLE_PIECES_RECUES)


def _poser_pieces_ci(lead, user=None, *, cle_close=''):
    """CADV29 — pose « Pièces reçues ? » (WhatsApp, générique) quand
    ``pieces_ci_dues``. Première étape à J+3 ; sa clôture en pose une seconde à
    J+7 (échéance de la première + 4 j) ; la clôture de celle-ci rend la main à
    l'étape devis. Renvoie l'étape posée ou ``None``."""
    if lead.type_installation not in SEGMENTS_PRO:
        return None
    piece_recue, nb_passes = etat_pieces_ci({lead.pk})[lead.pk]
    if not pieces_ci_dues(lead, cle_close, piece_recue, nb_passes):
        return None
    if nb_passes == 0:
        vise = timezone.now() + datetime.timedelta(days=_PIECES_CI_JOURS[0])
    else:
        premiere = lead.relance_etapes.get(cle=CLE_PIECES_RECUES)
        vise = max(premiere.due_at
                   + datetime.timedelta(days=_PIECES_CI_JOURS[1]),
                   timezone.now() + datetime.timedelta(days=1))
    etape = _poser_etape_de_filet(
        lead, libelle=LIBELLE_PIECES_RECUES, canal=RelanceEtape.Canal.WHATSAPP,
        vise=vise,
        note='Posée automatiquement : lead professionnel sans pièce reçue — '
             'le devis attend la pièce ou la 2e relance.')
    if etape.cle != CLE_PIECES_RECUES or etape.template_cle != TEMPLATE_PIECES_RECUES:
        etape.cle = CLE_PIECES_RECUES
        etape.template_cle = TEMPLATE_PIECES_RECUES
        etape.save(update_fields=['cle', 'template_cle'])
    _recaler_file(lead, user)
    return etape


# ── Fondateur, 15/12/2026 — « contacté » n'est pas « qualifié » ──────────────
#
# Un client marqué « joint » recevait d'office « Préparer et envoyer le devis »,
# même quand sa fiche ne portait ni facture ni ville : l'ERP supposait que
# l'appel avait tout recueilli. Désormais, tant que la règle du devis
# automatique (``devis_auto.champs_manquants``, la seule) dit qu'il manque
# quelque chose, la suite est UN appel « Appeler le client — compléter les
# informations du devis », qui nomme ce qui manque. Un seul passage : après
# lui, l'étape devis vient, avec la liste de ce qui manque encore — jamais une
# boucle d'appels.
LIBELLE_INFOS_DEVIS = 'Appeler le client — compléter les informations du devis'
DEBUT_NOTE_INFOS = 'À demander au client avant de chiffrer : '
DEBUT_NOTE_INFOS_MANQUANTES = 'Informations encore manquantes pour chiffrer : '


def infos_devis_manquantes(lead, piece_recue=None):
    """Les libellés de ce qui manque à la fiche pour chiffrer — LA règle du
    devis automatique (``devis_auto.champs_manquants``), jamais une copie.
    Un client professionnel dont une pièce est reçue ne manque de rien : sa
    facture est au dossier (CADV29). ``piece_recue`` : déjà lue en lot, sinon
    lue ici. Best-effort : une règle illisible ne retient pas le devis."""
    from .devis_auto import champs_manquants

    if lead.type_installation in SEGMENTS_PRO:
        if piece_recue is None:
            piece_recue = etat_pieces_ci({lead.pk})[lead.pk][0]
        if piece_recue:
            return []
    try:
        return list(champs_manquants(lead))
    except Exception:  # noqa: BLE001 — le filet pose toujours sa suite (D-ENF22-BLE001)
        logger.warning('infos devis illisibles (lead #%s)',
                       getattr(lead, 'pk', '?'), exc_info=True)
        return []


def passes_infos_devis(lead_ids):
    """``{lead_id: appels « compléter les informations » déjà posés}``, en lot."""
    from collections import Counter

    ids = set(lead_ids)
    passes = Counter(RelanceEtape.objects.filter(
        lead_id__in=ids, cle=CLE_INFOS_DEVIS,
    ).values_list('lead_id', flat=True))
    return {i: passes[i] for i in ids}


def infos_devis_dues(cle_close, issue_close, nb_passes, manquantes):
    """LA règle, lue par le moteur (``_poser_appel_infos_devis``) et par la
    promesse d'écran (``suite_touche``) : l'étape « devis » cède-t-elle la place
    à l'appel d'information ? Fonction PURE.

    Oui s'il manque quelque chose et qu'aucun appel d'information n'a encore été
    posé sur ce lead. Jamais après « Relancer le client pour ses pièces » (le
    devis y est promis, D-CADV-10), ni sur un essai resté sans réponse (« on
    chiffre quand même »)."""
    if not manquantes or nb_passes:
        return False
    if cle_close == CLE_PIECES_RECUES:
        return False
    return (issue_close or '').strip() not in _ISSUES_SANS_REPONSE


def _poser_appel_infos_devis(lead, user=None, *, cle_close='', issue_close=''):
    """Pose l'appel « compléter les informations du devis » (demain, prochain
    créneau d'appel) quand ``infos_devis_dues``. Renvoie l'étape ou ``None``."""
    lead.refresh_from_db()
    manquantes = infos_devis_manquantes(lead)
    if not infos_devis_dues(cle_close, issue_close,
                            passes_infos_devis({lead.pk})[lead.pk], manquantes):
        return None
    note = DEBUT_NOTE_INFOS + ', '.join(manquantes) + '.'
    etape = _poser_etape_de_filet(
        lead, libelle=LIBELLE_INFOS_DEVIS, canal=RelanceEtape.Canal.APPEL,
        vise=timezone.now() + datetime.timedelta(days=1), note=note)
    etape.cle = CLE_INFOS_DEVIS
    etape.save(update_fields=['cle'])
    _recaler_file(lead, user)
    journal_systeme(
        company=lead.company, lead=lead, kind=LeadActivity.Kind.NOTE,
        body=(f'Étape « {LIBELLE_INFOS_DEVIS} » posée automatiquement à la place '
              f'du devis — {note}'))
    return etape


def _dernier_barreau_consomme(lead, cadence, devis=None):
    """CAD1 — le barreau de PROTOCOLE le plus avancé que cette cadence a déjà
    consommé pour ce devis, ou ``None``.

    « Consommé » = traité par un humain, donc ``fait`` ou ``sautee``. Une
    touche ``annulee`` par le MOTEUR (arrêt de cadence) ne compte pas : un
    plan entièrement annulé doit rester redémarrable, c'est tout l'objet de
    TREADMILL-1538 — et c'est la différence qui permet à ce garde-fou d'être
    strict sans casser la reprise d'un dossier.

    Les étapes de FILET et les trois gestes de VISITE sont exclues : elles
    portent une cadence de protocole sans en être des barreaux (leur suite est
    décidée ailleurs), et les prendre pour le dernier barreau ferait naître un
    rang qui n'a rien à voir avec elles.
    """
    qs = lead.relance_etapes.filter(
        cadence=cadence,
        statut__in=(RelanceEtape.Statut.FAIT, RelanceEtape.Statut.SAUTEE),
    ).exclude(q_etape_moteur())
    if devis is not None:
        qs = qs.filter(devis=devis)
    else:
        qs = qs.filter(devis__isnull=True)
    return qs.order_by('-ordre', '-pk').first()


# ── CAD-A ── CAD3 — « à rappeler » sur une étape de filet la REPORTE ─────────


# ── CAD-A ── CAD102 — « il a écrit, puis il ne décroche plus » ───────────────
#
#: Les issues qui, sur une étape de FILET, veulent dire « je n'ai pas eu le
#: client ». ``non_joint`` porte aussi Répondeur et Occupé (CKP4 : la
#: précision part dans la note, aucune valeur d'énumération n'est ajoutée).
#: La chaîne VIDE ne vaut « pas joint » que sur une étape ÉCRITE, où l'écran
#: ne propose aucune issue : sur un appel, « Fait — passer à la suite » veut
#: dire que l'appel a eu lieu, et le devis est alors la bonne suite.
_ISSUES_SANS_REPONSE = ('non_joint',)

#: CAD102 — l'escalier du filet quand le client a RÉPONDU PAR ÉCRIT puis n'a
#: plus décroché. Chaque entrée : libellé clos → (libellé suivant, canal,
#: délai en jours), avec les issues qui déclenchent le palier.
#:
#: Deux gestes rapprochés, puis le devis. Le dernier appel n'a PAS d'entrée :
#: après lui, le filet reprend son cours normal (« préparer et envoyer le
#: devis »). C'est la garantie que l'escalier se termine — jamais une boucle.
#:
#: Les délais sont ceux du filet : le message part le jour même (prochain
#: créneau de MESSAGE), le dernier appel le lendemain (prochain créneau
#: d'APPEL) — aucun horaire nouveau n'est inventé, les fenêtres de la société
#: décident.
#:
#: Décision fondateur du 24/09/2026 — le DÉBRIEF de visite (sous ses deux
#: libellés) resté sans réponse monte sur la même dernière marche : « Rappeler
#: — dernier essai avant de chiffrer », demain. Il parquait le lead au Froid
#: (clôture MRY11), même sans devis. Le palier n'agit que quand le filet
#: s'exécute, c'est-à-dire quand RIEN d'autre n'est ouvert : un suivi de
#: proposition pendant (devis envoyé, plan repris après la visite) continue
#: seul, et un plan déjà servi est poursuivi avant tout palier (CAD1). Après
#: ce dernier essai, l'escalier retombe sur « préparer et envoyer le devis »
#: — jamais une boucle.
#:
#: PARAM-CADENCE (25/09/2026) — l'escalier est écrit en CLÉS du gabarit
#: « Après l'appel (avant devis) » : libellé, canal et délai de chaque marche
#: viennent du barreau de la société. Un PALIER désactivé (ou supprimé) dans
#: Paramètres est SAUTÉ : la chaîne passe à la marche suivante
#: (``_MARCHE_APRES_PALIER``), puis, au bout, au devis — jamais une boucle.
_PALIER_DEBRIEF_SANS_REPONSE = {
    'issues': _ISSUES_SANS_REPONSE,
    'suite': CLE_DERNIER_APPEL,
}
_FILET_SANS_REPONSE_PALIERS = {
    CLE_APPEL_APRES_REPONSE: {
        'issues': _ISSUES_SANS_REPONSE,
        'suite': CLE_MESSAGE_CRENEAU,
    },
    CLE_MESSAGE_CRENEAU: {
        # Une touche ÉCRITE se clôt sans issue : l'écran n'en propose pas.
        'issues': _ISSUES_SANS_REPONSE + ('',),
        'suite': CLE_DERNIER_APPEL,
    },
    # SUIVI E11 (30/09/2026) — le RAPPEL CONVENU (le client avait fixé
    # lui-même le moment) resté sans réponse : on ne chiffre pas encore, on
    # tente un dernier essai demain. Palier désactivé : sauté, comme les
    # autres (le devis).
    CLE_RAPPEL_CONVENU: {
        'issues': _ISSUES_SANS_REPONSE,
        'suite': CLE_DERNIER_APPEL,
    },
    CLE_DEBRIEF: _PALIER_DEBRIEF_SANS_REPONSE,
    CLE_DEVIS_MODIFIE: _PALIER_DEBRIEF_SANS_REPONSE,
    # 15/12/2026 — l'appel d'information resté sans réponse : un dernier essai
    # demain, puis le devis (avec ce qui manque encore).
    CLE_INFOS_DEVIS: _PALIER_DEBRIEF_SANS_REPONSE,
}
#: La marche qui suit un palier SAUTÉ (``None`` : le filet reprend son cours
#: normal — « préparer et envoyer le devis »).
_MARCHE_APRES_PALIER = {
    CLE_MESSAGE_CRENEAU: CLE_DERNIER_APPEL,
    CLE_DERNIER_APPEL: None,
}


def prochain_palier_sans_reponse(cle_touche_close, issue_touche_close,
                                 est_actif):
    """CAD102 × PARAM-CADENCE — la CLÉ du palier suivant de l'escalier « ne
    décroche pas », ou ``None`` si cette clôture n'en déclenche aucun (ou si
    tous les paliers restants sont désactivés).

    ``est_actif(cle)`` dit si la société a gardé ce palier : un palier
    inactif est sauté, la marche suivante est essayée. Fonction PURE — le
    moteur passe la lecture qui seede (``config_cle``), l'écran la lecture
    qui n'écrit rien (``cles_actives``)."""
    palier = _FILET_SANS_REPONSE_PALIERS.get(cle_touche_close or '')
    if palier is None:
        return None
    if (issue_touche_close or '').strip() not in palier['issues']:
        return None
    cle = palier['suite']
    while cle is not None and not est_actif(cle):
        cle = _MARCHE_APRES_PALIER.get(cle)
    return cle


def poser_chaine_apres_acceptation(devis, user):
    """CADV36 (D-CADV-3) — devis accepté, cadences arrêtées : DEUX touches d'appel
    pour le commercial, confirmation à J+2 et rappel d'acompte à J+7 (sauf
    acompte déjà payé). Une étape déjà ouverte se déplace, jamais doublée
    (``_poser_etape_de_filet``). Rien sur un lead opposé ou archivé."""
    from apps.ventes.selectors import acompte_paye_pour_devis

    lead = Lead.objects.filter(pk=getattr(devis, 'lead_id', None),
                               company=devis.company).first()
    if lead is None or lead.ne_plus_contacter or lead.is_archived:
        return
    note = 'Posée automatiquement : le devis est accepté.'
    maintenant = timezone.now()
    _poser_etape_de_filet(
        lead, libelle=LIBELLE_CONFIRMER_SIGNATURE, canal='appel', note=note,
        vise=maintenant + datetime.timedelta(days=2))
    if not acompte_paye_pour_devis(devis.pk, devis.company):
        _poser_etape_de_filet(
            lead, libelle=LIBELLE_RELANCE_ACOMPTE, canal='appel', note=note,
            vise=maintenant + datetime.timedelta(days=7))
    _recaler_file(lead, user)


def _q_chaine_ouverte():
    from django.db.models import Q

    return Q(cadence='generique', cle='', statut=RelanceEtape.Statut.A_FAIRE,
             libelle__in=(LIBELLE_CONFIRMER_SIGNATURE, LIBELLE_RELANCE_ACOMPTE))


#: L5S-060 — les motifs que le retrait de la chaîne écrit en note.
_MOTIFS_CHAINE_RETIREE = ('acceptation annulée', 'acompte reçu')


def q_chaine_retiree():
    """Les touches de la chaîne retirées pour l'un de ces motifs : aucun
    « Annuler » d'une autre touche ne les rouvre."""
    from django.db.models import Q

    return Q(cadence='generique', cle='', note__in=_MOTIFS_CHAINE_RETIREE,
             libelle__in=(LIBELLE_CONFIRMER_SIGNATURE, LIBELLE_RELANCE_ACOMPTE))


def retirer_chaine_apres_acceptation(lead_id, company, motif='acceptation annulée'):
    """CADV36 — l'acceptation est annulée (CADV112 : l'acompte est reçu) : ses deux
    touches n'ont plus d'objet, la file pointe la suivante."""
    lead = Lead.objects.filter(pk=lead_id, company=company).first()
    if lead is None:
        return 0
    annulees = lead.relance_etapes.filter(_q_chaine_ouverte()).update(
        statut=RelanceEtape.Statut.ANNULEE, note=motif,
        traite_le=timezone.now())
    if annulees:
        _recaler_file(lead, None)
    return annulees


#: CADV112 — l'escalade part à J+14 et jusqu'à J+21 si le beat a manqué un passage :
#: jamais sur l'historique des ventes (22 signés, aucun n'a demandé à être rejoué).
_ESCALADE_ACOMPTE_JOURS = 14
_ESCALADE_ACOMPTE_FENETRE_JOURS = 7


def _marqueur_escalade_acompte(devis):
    return f'Acompte non reçu à J+14 — direction prévenue (devis {devis.reference}).'


def traiter_chaine_acceptation(maintenant=None):
    """CADV112 (D-CADV-3) — le passage quotidien : la direction est prévenue UNE
    fois d'un devis accepté sans acompte payé à J+14 (marqueur au chatter), et
    les touches de la chaîne d'un acompte reçu sont annulées. Rend les compteurs."""
    from authentication.selectors import active_companies

    from apps.notifications.services import notify_many
    from apps.notifications.types_evenements import EventType
    from apps.ventes.selectors import (
        acompte_paye_pour_devis, devis_acceptes_actifs, devis_signes_en_vigueur)

    from . import horaires
    from .dispatch import _destinataires_direction

    jour = (maintenant or timezone.now()).astimezone(horaires.CASABLANCA).date()
    seuil = jour - datetime.timedelta(days=_ESCALADE_ACOMPTE_JOURS)
    bilan = {'escalades': 0, 'annulees': 0}
    for company in active_companies():
        ouverts = set(RelanceEtape.objects.filter(
            _q_chaine_ouverte(), company=company).values_list('lead_id', flat=True))
        for lead_id in ouverts:
            try:
                if any(acompte_paye_pour_devis(devis.pk, company) for devis in
                       devis_acceptes_actifs(company, lead_id=lead_id)):
                    bilan['annulees'] += retirer_chaine_apres_acceptation(
                        lead_id, company, motif='acompte reçu')
            except Exception:  # noqa: BLE001 — ACVI85 : un lead en échec n'arrête rien (D-ENF22-BLE001)
                logger.warning('traiter_chaine_acceptation : lead %s en échec',
                               lead_id, exc_info=True)
        echus = devis_signes_en_vigueur(company).filter(
            lead__isnull=False, date_acceptation__lte=seuil,
            date_acceptation__gte=seuil - datetime.timedelta(
                days=_ESCALADE_ACOMPTE_FENETRE_JOURS)).select_related('lead')
        for devis in echus:
            marqueur = _marqueur_escalade_acompte(devis)
            if (acompte_paye_pour_devis(devis.pk, company)
                    or devis.lead.activites.filter(body=marqueur).exists()):
                continue
            destinataires = _destinataires_direction(company)
            if not destinataires:
                continue
            try:
                notify_many(
                    destinataires, EventType.DEVIS_ACCEPTED,
                    title=f'Acompte non reçu à J+14 — {devis.lead.nom}',
                    body=f'Devis {devis.reference} accepté le '
                         f'{devis.date_acceptation:%d/%m/%Y}, aucun acompte payé.',
                    link=f'/crm/leads?lead={devis.lead_id}', company=company)
                journal_systeme(
                    company=company, lead=devis.lead,
                    kind=LeadActivity.Kind.NOTE, body=marqueur)
                bilan['escalades'] += 1
            except Exception:  # noqa: BLE001 — ACVI85 : un lead en échec n'arrête rien (D-ENF22-BLE001)
                logger.warning('traiter_chaine_acceptation : devis %s en échec',
                               devis.pk, exc_info=True)
    _traiter_alertes_du_matin(maintenant)
    return bilan


#: CADV120 — un brouillon de plus de 48 h sur un lead déjà joint est signalé.
_BROUILLON_AGE_HEURES = 48


def _alerter_une_fois(lead, company, marqueur, destinataires, evenement, titre, corps):
    """CADV120 — UNE notification pour ``marqueur`` : jamais deux fois (la
    ligne de chatter marqueur est la mémoire), jamais sans destinataire.
    Rend vrai quand l'alerte part. Rien n'est envoyé au client."""
    from apps.notifications.services import notify_many

    if not destinataires or lead.activites.filter(body=marqueur).exists():
        return False
    notify_many(destinataires, evenement, title=titre, body=corps,
                link=f'/crm/leads?lead={lead.pk}', company=company)
    journal_systeme(company=company, lead=lead, kind=LeadActivity.Kind.NOTE,
                    body=marqueur)
    return True


def _responsable_et_direction(lead, company):
    """Le responsable du lead (actif) puis la direction, sans doublon."""
    from .dispatch import _destinataires_direction

    vus, sortie = set(), []
    responsable = lead.owner if lead.owner_id else None
    for user in [responsable, *_destinataires_direction(company)]:
        if user is not None and user.is_active and user.pk not in vus:
            vus.add(user.pk)
            sortie.append(user)
    return sortie


def _alerter_brouillons_a_envoyer(company, maintenant):
    """CADV120 — un devis resté ``brouillon`` plus de 48 h sur un lead déjà
    joint (la définition du compteur « Joints sans devis » du cockpit) :
    le responsable et la direction sont prévenus UNE fois par devis."""
    from apps.notifications.types_evenements import EventType
    from apps.ventes.selectors import dernier_devis_relancable_du_lead

    from .cadence_selectors import leads_joints_sans_devis

    actifs = Lead.objects.filter(company=company, perdu=False, is_archived=False,
                                 ne_plus_contacter=False)
    limite = maintenant - datetime.timedelta(hours=_BROUILLON_AGE_HEURES)
    envoyees = 0
    for lead in leads_joints_sans_devis(actifs, company):
        try:
            devis = dernier_devis_relancable_du_lead(lead, brouillon_compris=True)
            if devis is None or devis.statut != 'brouillon' or devis.date_creation > limite:
                continue
            heures = int((maintenant - devis.date_creation).total_seconds() // 3600)
            envoyees += _alerter_une_fois(
                lead, company, f'Devis brouillon à envoyer — {devis.reference}.',
                _responsable_et_direction(lead, company), EventType.DEVIS_NUDGE_DUE,
                f'Devis à envoyer — {lead.nom}',
                f'Devis {devis.reference} resté brouillon depuis {heures} h.')
        except Exception:  # noqa: BLE001 — ACVI85 : un lead en échec n'arrête rien (D-ENF22-BLE001)
            logger.warning('_alerter_brouillons_a_envoyer : lead %s en échec',
                           lead.pk, exc_info=True)
    return envoyees


#: CADV121 — une visite acceptée sans retour 3 jours après sa date prévue est signalée.
_VISITE_SANS_RETOUR_JOURS = 3  # rattrapage borné aux 60 derniers jours, comme l'acompte


def _alerter_visites_sans_retour(company, maintenant):
    """CADV121 — le responsable et la direction sont prévenus UNE fois par date
    prévue d'une visite sans retour (fiche ni terminée, ni validée, ni annulée,
    ``visite_effectuee`` faux) ; une visite re-planifiée peut alerter de nouveau."""
    from apps.notifications.types_evenements import EventType
    from apps.visites.selectors import lead_ids_visite_close_ou_annulee

    from . import horaires

    seuil = (maintenant.astimezone(horaires.CASABLANCA).date()
             - datetime.timedelta(days=_VISITE_SANS_RETOUR_JOURS))
    leads = list(Lead.objects.filter(
        company=company, perdu=False, is_archived=False, ne_plus_contacter=False,
        visite_effectuee=False, visite_prevue_le__lte=seuil,
        visite_prevue_le__gte=seuil - datetime.timedelta(days=_ACOMPTE_A_EMETTRE_FENETRE_JOURS)))
    closes = set(lead_ids_visite_close_ou_annulee(
        company.pk, [lead.pk for lead in leads]).values_list('lead_id', flat=True))
    envoyees = 0
    for lead in (lead for lead in leads if lead.pk not in closes):
        try:
            prevue = f'{lead.visite_prevue_le:%d/%m/%Y}'
            envoyees += _alerter_une_fois(
                lead, company, f'Visite sans retour — prévue le {prevue}.',
                _responsable_et_direction(lead, company), EventType.RELANCE_DUE,
                f'Visite sans retour — {lead.nom}',
                f'Visite prévue le {prevue}, aucun retour du terrain.')
        except Exception:  # noqa: BLE001 — ACVI85 : un lead en échec n'arrête rien (D-ENF22-BLE001)
            logger.warning('_alerter_visites_sans_retour : lead %s en échec',
                           lead.pk, exc_info=True)
    return envoyees


#: CADV125 — la facture d'acompte doit être ÉMISE 7 jours après l'acceptation ; le
#: rattrapage est borné aux acceptations des 60 derniers jours (jamais l'historique).
_ACOMPTE_A_EMETTRE_JOURS = 7
_ACOMPTE_A_EMETTRE_FENETRE_JOURS = 60


def _alerter_acompte_non_emis(company, maintenant):
    """CADV125 — la direction est prévenue UNE fois par devis accepté depuis 7
    jours ou plus sans facture d'acompte ÉMISE (un brouillon compte comme non
    émise). Il s'agit d'ÉMETTRE : jamais un mot sur l'encaissement."""
    from apps.notifications.types_evenements import EventType
    from apps.ventes.selectors import devis_signes_en_vigueur, tranche_facturee

    from . import horaires
    from .dispatch import _destinataires_direction

    jour = maintenant.astimezone(horaires.CASABLANCA).date()
    echus = devis_signes_en_vigueur(company).filter(
        lead__isnull=False,
        date_acceptation__lte=jour - datetime.timedelta(days=_ACOMPTE_A_EMETTRE_JOURS),
        date_acceptation__gte=jour - datetime.timedelta(
            days=_ACOMPTE_A_EMETTRE_FENETRE_JOURS)).select_related('lead')
    envoyees = 0
    for devis in echus:
        try:
            if tranche_facturee(devis, 'acompte'):
                continue
            envoyees += _alerter_une_fois(
                devis.lead, company,
                f"Facture d'acompte à émettre — devis {devis.reference}.",
                _destinataires_direction(company), EventType.DEVIS_ACCEPTED,
                f"Facture d'acompte à émettre — {devis.lead.nom}",
                f'Devis {devis.reference} accepté le {devis.date_acceptation:%d/%m/%Y}, '
                "facture d'acompte non émise.")
        except Exception:  # noqa: BLE001 — ACVI85 : un devis en échec n'arrête rien (D-ENF22-BLE001)
            logger.warning('_alerter_acompte_non_emis : devis %s en échec',
                           devis.pk, exc_info=True)
    return envoyees


def _traiter_alertes_du_matin(maintenant=None):
    """CADV120 — les alertes de 08:45, dans la tâche ``crm.traiter_chaine_acceptation``
    (aucune entrée de beat nouvelle). Rend le nombre d'alertes parties par genre."""
    from authentication.selectors import active_companies

    maintenant = maintenant or timezone.now()
    bilan = {'brouillons': 0, 'visites': 0, 'acomptes': 0}
    for company in active_companies():
        bilan['brouillons'] += _alerter_brouillons_a_envoyer(company, maintenant)
        bilan['visites'] += _alerter_visites_sans_retour(company, maintenant)
        bilan['acomptes'] += _alerter_acompte_non_emis(company, maintenant)
    return bilan


def _poser_etape_de_filet(lead, *, note, cle='', libelle='', canal=None,
                          vise=None, jours=None, a_la_date=None,
                          exemple_admis=False):
    """Pose UNE étape de FILET (cadence ``generique``, hors protocole) au
    prochain créneau de son canal — ou DÉPLACE celle encore ouverte : jamais
    deux fois la même étape dans la file.

    PARAM-CADENCE — avec ``cle`` (gabarit « Après l'appel (avant devis) ») :
    libellé, canal, délai (``jours`` l'impose quand l'appelant le connaît),
    heure et gabarit de message viennent du barreau de la société, et
    l'étape ouverte se retrouve par sa CLÉ. Sans clé (question de prix, hors
    gabarit) : ``libelle``/``canal``/``vise`` tels quels.

    SUIVI E10 — ``a_la_date`` (un instant AWARE, convenu DEVANT le client) :
    l'étape de clé ``cle`` est posée à CET instant, recalé sur la fenêtre de
    son canal (jamais née déjà échue), au lieu du délai du barreau.

    L5S-237 — ``exemple_admis`` : la fiche d'exemple montre le vrai parcours
    (aucun envoi) ; « ne plus contacter » l'emporte toujours."""
    from . import cadence_temps, horaires

    if cle:
        config = cadence_config.config_cle(lead.company, cle)
        if a_la_date is not None:
            canal_config = _canal_configure(config)
            # ACRM36 — le samedi de la clé (CAD43) tient aussi à la date
            # convenue ; l'heure cible n'y entre pas (l'heure est convenue).
            quand = horaires.prochain_creneau_appel(
                a_la_date, lead.company, canal=canal_config,
                samedi=bool(config.get('samedi_ok')))
            if quand < timezone.now():
                quand = cadence_temps.echeance_jamais_echue(
                    quand, company=lead.company, canal=canal_config,
                    samedi=bool(config.get('samedi_ok')))
        else:
            quand = _echeance_configuree(lead, config, jours=jours)
        libelle = config['libelle']
        canal = _canal_configure(config)
        template_cle = config['template_cle']
        ouvertes = lead.relance_etapes.filter(q_etape(cle))
    else:
        quand = horaires.prochain_creneau_appel(vise, lead.company,
                                                canal=canal)
        template_cle = ''
        ouvertes = lead.relance_etapes.filter(cle='', libelle=libelle)
    ouverte = (ouvertes.filter(statut=RelanceEtape.Statut.A_FAIRE)
               .order_by('due_date', 'pk').first())
    if ouverte is not None:
        # COCKPIT-CONTRÔLE — un filet DÉPLACÉ par le moteur : l'origine suit
        # l'échéance, aucun report n'est compté.
        return deplacer_echeance_etape(ouverte, quand)
    if not peut_contacter(lead, canal) and not (
            exemple_admis and lead.exemple and not lead.ne_plus_contacter):
        return None
    return RelanceEtape.objects.create(
        company=lead.company, lead=lead, cadence='generique', ordre=1,
        canal=canal, libelle=libelle, cle=cle, template_cle=template_cle,
        due_at=quand, due_date=quand.astimezone(horaires.CASABLANCA).date(),
        note=note)
