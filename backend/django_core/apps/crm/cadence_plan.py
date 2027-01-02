"""Moteur du plan de relance : échéances, plan, démarrage, arrêt, réveils (SPL11, extrait de crm/services.py :
déplacement pur).

Module de type (a) de la scission : il n'importe ni ``.services`` ni un
module racine ; ``services`` réexporte ce qu'il faut (façade).
"""
import datetime
import logging

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.records.provenance import ecrire_si_libre

from . import stages
from .cadence_config import CLES_APRES_CONTACT, est_etape
from .cadence_echeances import (
    _canal_touche_de_plus,
    _creneau_dans,
    calculer_echeances_cadence,
    hors_du_creux,
)
from .cadence_echeances import (  # noqa: F401
    _a_un_historique_client,
    _normaliser_depart,
    _realisation_eligible,
    nombre_reveils_permis,
)
from .cadence_initialisation import (
    CadenceActiveConflit,
    _adapter_gabarits_reveil,
    _refus_cadence,
    _verrouiller_lead,
    initialiser_plan_relance,
)
from .cadence_initialisation import (  # noqa: F401
    CadenceRemplacementAConfirmer,
    _sous_verrou_du_lead,
)
from .cadence_reperes import (
    CLES_ETAPES_MOTEUR,
    FIN_NOTE_REPORT,
    MOTIF_PARQUE_AU_FROID,
    RAISONS_FROID_CADENCE,
    journaliser_mise_au_froid,
    OUTCOME_VISITE_ACCEPTEE,
    CHAMP_RAPPEL_POSE,
    PREFIXE_NOTE_REPORT,
    _CLOTURE_PLAFOND,
    _CLOTURE_TAGS,
    _LIBELLES_FILET_HORS_GABARIT,
    _canal_effectif,
    _lead_premier_argument,
    est_etape_de_visite,
    ordre_prochaine_touche,
    q_visite,
    tag_injoignable,
)
from .fiche_funnel import (
    RAISON_STANDBY_TRIMESTRIEL,
    ParcRefuse,
    _rang_funnel,
    parquer_lead,
    poser_tag_lead,
    raison_fin_de_cadence,
)
from .leads_doublons import find_duplicates_by_contact
from .models import Lead, LeadActivity, RelanceEtape
from .portee_selectors import peut_contacter
from .tasks import REVEILS_SAISONNIERS_LIMITE_PAR_PASSAGE
from .activity import creer_activite, journal_systeme

logger = logging.getLogger(__name__)

#: L5S-229 — l'arrêt et la ligne de journal qui date le geste lisent deux
#: fois l'horloge : ``traite_le`` peut précéder ``depuis`` d'un rien.
TOLERANCE_REOUVERTURE = datetime.timedelta(seconds=5)


def sync_relance_activity(lead, user):
    """Garde UN seul système de rappel : la `relance_date` du lead pilote une
    activité « Relance » auto-gérée (records.Activity). On ne crée jamais deux
    rappels concurrents — le Calendrier continue d'afficher relance_date, qui
    EST l'échéance de cette activité.

    relance_date posée  → crée/maj l'activité Relance ouverte (échéance + owner).
    relance_date vidée  → clôt l'activité Relance ouverte s'il y en a une.
    Best-effort : n'échoue jamais l'enregistrement du lead. La fiche d'exemple
    (PEM21) n'en pose aucune : ni agenda, ni rappel.
    """
    if getattr(lead, 'exemple', False):
        return
    try:
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Activity, ActivityType
        ct = ContentType.objects.get_for_model(lead.__class__)
        open_qs = Activity.objects.filter(
            content_type=ct, object_id=lead.id,
            auto_relance=True, done=False)
        if lead.relance_date:
            atype = (ActivityType.objects
                     .filter(company=lead.company, nom='Relance').first())
            if atype is None:
                atype = ActivityType.objects.create(
                    company=lead.company, nom='Relance', icone='📅',
                    ordre=40, est_systeme=True)
            act = open_qs.first()
            if act is None:
                Activity.objects.create(
                    company=lead.company, content_type=ct, object_id=lead.id,
                    activity_type=atype, auto_relance=True,
                    summary='Relance commerciale',
                    due_date=lead.relance_date,
                    assigned_to=lead.owner, created_by=user)
            else:
                act.due_date = lead.relance_date
                act.assigned_to = lead.owner
                act.save(update_fields=['due_date', 'assigned_to'])
        else:
            for act in open_qs:
                act.done = True
                act.done_at = timezone.now()
                act.done_by = user
                act.save(update_fields=['done', 'done_at', 'done_by'])
    except Exception:
        logger.warning('%s : échec ignoré (dégradé)', 'sync_relance_activity', exc_info=True)


#: MRY11 × MRY12 — les gabarits de la cadence « réveil » dépendent du DOSSIER.
#: Le gabarit seedé dit « reveil_a1 » (A1 du Guide : « vous aviez reçu un
#: devis chez nous ») à J30 pour tout le monde — faux, donc interdit, pour un
#: lead jamais chiffré (clôture de la cadence de contact). Un lead sans devis
#: reçoit M6 (« reveil_a2 ») à J30 ; à J60, tous reçoivent la dernière chance
#: (« reveil_a3 »). Seuls les barreaux encore au gabarit d'origine sont
#: adaptés : une clé personnalisée par le fondateur est respectée.
_REVEIL_GABARITS = {
    True: ('reveil_a1', 'reveil_a3'),    # dormant AVEC devis
    False: ('reveil_a2', 'reveil_a3'),   # jamais chiffré
}


_TAG_DECISION_A_PLUSIEURS = 'décision à plusieurs'


#: CAD55 — les deux phrases qui préviennent AVANT le lancement d'un suivi
#: « après devis » depuis la fiche (jamais découvert touche par touche).
MESSAGE_RELANCE_SANS_DEVIS = (
    'Aucun devis envoyé sur ce lead — les messages ne pourront pas citer la '
    'proposition.')
MESSAGE_RELANCE_PLUSIEURS_DEVIS = (
    'Plusieurs devis envoyés sur ce lead : lequel ce suivi doit-il citer ?')


# L5S-234 — reste ICI, pas dans `cadence_initialisation` (L5S-023) : son seul
# appelant de production y est (`devis_pour_relance`), et
# `check_services_appeles.py` refuse une fonction publique lue par son seul
# module. Aucun cycle d'imports n'est en cause.
def devis_envoyes_pour_relance(lead):
    """CAD55 — les devis ENVOYÉS du lead, toujours en attente de réponse, le
    PLUS RÉCENT d'abord : ceux qu'un suivi « après devis » peut citer.

    Même ensemble que ``ventes.selectors.dernier_devis_envoye_par_lead``
    (statut ``envoye``, ``date_envoi`` renseignée) — dont le premier élément
    est donc le « dernier devis envoyé ». Lecture via le sélecteur de ventes
    (frontière M3), jamais ``ventes.models``."""
    from apps.ventes.selectors import devis_envoyes_en_attente
    return list(
        devis_envoyes_en_attente(lead.company)
        .filter(lead_id=lead.pk).order_by('-date_envoi', '-id'))


#: CKP2 — les issues qui ARRÊTENT la cadence (le récepteur MRY9
#: ``_arreter_cadence_on_outcome`` s'en charge, en ANNULANT les touches
#: restantes) et qui n'ont donc AUCUNE touche suivante à matérialiser : on a
#: joint la personne, elle est intéressée, ou elle refuse. Toute autre issue —
#: y compris l'absence d'issue sur un message ou un e-mail — fait naître le
#: geste suivant du protocole.
_OUTCOMES_ARRET_CADENCE = frozenset({'joint', 'interesse', 'refuse'})


#: Les issues qui disent « le client a été JOINT » — il a répondu, jusqu'à
#: accepter un rendez-vous. Ce sont elles qui font avancer le funnel (QJ7 :
#: Nouveau → Contacté ; QJ-FUNNEL : Devis envoyé → Relance) et qui confirment
#: une réponse pour l'annulation d'une touche (RLC1). Décision fondateur du
#: 24/09/2026, relevée au 25/09 : « visite acceptée » en fait partie — un
#: lead Nouveau qui acceptait la visite dès le premier appel restait Nouveau.
ISSUES_CLIENT_JOINT = ('joint', 'interesse', OUTCOME_VISITE_ACCEPTEE)


class RaisonSuite:
    """ACRM12 (C-ACRM-007) — POURQUOI ``materialiser_touche_suivante`` n'a
    rien fait naître. Seule ``FIN_GABARIT`` (aucun barreau ACTIF d'ordre
    supérieur, relu sur ``CadenceRelanceEtape.cadence_pour``) autorise
    ``marquer_etape_relance`` à CLORE la cadence (Froid + étiquette) ; les
    autres raisons laissent le filet poser la suite."""

    CREEE = 'creee'                  # une touche est née
    FIN_GABARIT = 'fin_gabarit'      # plus aucun barreau actif après celle-ci
    INDETERMINE = 'indetermine'      # ancre introuvable, panne : on ne sait pas
    DEJA_PRISE = 'deja_prise'        # le barreau suivant existe déjà
    NON_RELANCABLE = 'non_relancable'  # lead hors relance, filet, visite


def materialiser_touche_suivante(etape_close, user=None, *, avec_raison=False):
    """ACRM12 — ``avec_raison=True`` rend ``(etape | None, RaisonSuite.*)``
    au lieu de la seule étape (les appelants historiques sont inchangés).

    ACRM35 — sous ``transaction.atomic()`` + verrou du lead : la lecture
    d'idempotence (ordres déjà pris) se fait APRÈS le verrou, donc deux
    clôtures concurrentes ne font naître qu'UNE touche suivante. Appelée
    depuis une transaction, l'``atomic`` est un point de sauvegarde : une
    panne ici n'empoisonne pas la transaction de l'appelant."""
    from django.db import transaction
    with transaction.atomic():
        _verrouiller_lead(getattr(etape_close, 'lead', None))
        etape, raison = _materialiser_touche_suivante(etape_close, user)
    return (etape, raison) if avec_raison else etape


def _materialiser_touche_suivante(etape_close, user=None):
    """CKP2 — Fait naître LA touche suivante du gabarit, à partir d'une touche
    qu'on vient de CLORE sans avoir joint le client.

    C'est le cœur de la cadence RÉACTIVE (décision fondateur 2026-09-10) : on
    ne programme que le prochain geste, et c'est l'issue saisie (« pas de
    réponse ») qui programme celui d'après. Les trois appels J0 créés d'avance
    encombraient la file de la commerciale de rappels que le premier appel rendait
    caducs.

    ÉCHÉANCE, deux régimes — c'est là que tout se joue :

      * gabarit ``delai_jours == 0`` (les touches du JOUR MÊME) → ancrée sur
        l'INSTANT DE CLÔTURE, plus l'écart intra-journée que le protocole
        prévoit entre les deux touches (``delai_minutes`` de la suivante moins
        celui de la close). Ancrer sur le départ serait faux : un appel
        d'ouverture passé à 15 h ne se rappelle pas « 2 h 30 après 08 h 30 »,
        c'est-à-dire dans le passé.
      * gabarit ``delai_jours > 0`` → ancrée sur le DÉPART DE CADENCE, comme
        aujourd'hui : le J+5 du protocole est un J+5 depuis l'arrivée du lead,
        pas depuis le dernier geste — sinon un dossier repris tardivement
        décalerait tout son plan et l'aperçu MRY30 mentirait.

    Dans les deux cas le recalage fenêtres/dimanche est celui des fonctions
    existantes (``horaires.prochain_creneau_appel`` / ``prochain_dimanche``,
    via ``calculer_echeances_cadence``) — aucune règle d'horaire n'est
    réécrite ici.

    IDEMPOTENTE : une touche déjà matérialisée pour cet ``ordre`` (et ce
    devis) n'est jamais recréée. Ne touche NI ``Lead.relance_date`` NI le
    chatter : c'est l'appelant (``marquer_etape_relance``) qui recale la file
    en une fois, comme il le faisait déjà.

    Rend ``(RelanceEtape créée | None, RaisonSuite.*)`` — ACRM12 : la raison
    d'une absence est TYPÉE (fin du gabarit, lead qu'on ne relance plus,
    barreau déjà pris, ancre introuvable) et seule la fin réelle du gabarit
    clôt la cadence. Un barreau DÉSACTIVÉ (celui de la touche close) n'est
    plus une fin : la suite part du premier barreau actif d'ordre supérieur."""
    from apps.parametres.models_relance import CadenceRelanceEtape

    from . import cadence_temps, horaires

    lead = etape_close.lead
    if (getattr(lead, 'ne_plus_contacter', False)
            or getattr(lead, 'perdu', False)
            or getattr(lead, 'is_archived', False)):
        return None, RaisonSuite.NON_RELANCABLE

    # Les étapes du FILET (MRY34 / QJ-INVARIANT) portent la cadence
    # `generique` mais ne sont PAS un barreau de protocole : ce sont des
    # étapes posées à la main par `assurer_prochaine_etape_apres_succes`, dont
    # la suite est décidée par le filet lui-même (plan après-devis si un devis
    # est parti, sinon une nouvelle étape générique). Leur faire naître le
    # « barreau 2 » du gabarit `generique` remplissait la file d'une touche
    # sans objet ET — parce qu'une prochaine touche existait alors — empêchait
    # le filet de démarrer le vrai suivi de proposition (cas AR du 07/09).
    # VISITE-CADENCE — les trois étapes du RENDEZ-VOUS portent la cadence
    # `apres_devis` (elles suivent bien la proposition) sans être des barreaux
    # du gabarit : leur `ordre` est hors plage exprès, mais on le dit ICI aussi
    # plutôt que de compter sur ce hasard — « confirmer la veille » n'a jamais
    # à faire naître « le PDF s'ouvre bien ? ».
    # PARAM-CADENCE — reconnues par leur CLÉ, jamais par leur libellé.
    if est_etape_de_filet(etape_close) or est_etape_de_visite(etape_close):
        return None, RaisonSuite.NON_RELANCABLE

    cadence = etape_close.cadence
    gabarits = CadenceRelanceEtape.cadence_pour(lead.company, cadence)
    if not gabarits:
        # Cadence sans gabarit (« generique », posée à la main par le filet) :
        # il n'y a pas de suite à faire naître — l'invariant « jamais un lead
        # actif sans prochaine touche » reste tenu par le filet lui-même.
        return None, RaisonSuite.NON_RELANCABLE
    # ACRM12 — la FIN du gabarit se lit sur les barreaux ACTIFS : aucun
    # barreau d'ordre supérieur à celui de la touche close.
    if not any(g.ordre > etape_close.ordre for g in gabarits):
        return None, RaisonSuite.FIN_GABARIT

    ancre = etape_close.cadence_depart
    if ancre is None:
        # Lignes d'avant CKP2 : l'ancre n'a jamais été écrite. La plus
        # ancienne échéance de la cadence en est la meilleure approximation
        # connue — jamais une valeur inventée.
        ancre = (lead.relance_etapes.filter(cadence=cadence)
                 .exclude(due_at=None).order_by('due_at')
                 .values_list('due_at', flat=True).first())
    if ancre is None:
        return None, RaisonSuite.INDETERMINE

    echeances = calculer_echeances_cadence(
        lead, cadence, ancre, gabarits=gabarits)
    rang = next((i for i, (g, _e) in enumerate(echeances)
                 if g.ordre == etape_close.ordre), None)
    if rang is None:
        # ACRM12 — le barreau de la touche close a été DÉSACTIVÉ (ou
        # renuméroté) : ce n'est pas une fin de gabarit. La suite part du
        # premier barreau actif d'ordre supérieur ; l'écart intra-journée se
        # lit alors depuis 0 (pas de barreau de référence).
        premier = next((i for i, (g, _e) in enumerate(echeances)
                        if g.ordre > etape_close.ordre), None)
        if premier is None:
            return None, RaisonSuite.FIN_GABARIT
        rang = premier - 1
        gabarit_close = None
    else:
        gabarit_close = echeances[rang][0]

    deja = lead.relance_etapes.filter(cadence=cadence)
    if etape_close.devis_id is not None:
        deja = deja.filter(devis_id=etape_close.devis_id)
    if etape_close.cadence_depart is not None:
        # TREADMILL-1538 — un plan REDÉMARRÉ (nouvelle ancre) vit sa vie :
        # les ordres consommés par une génération PRÉCÉDENTE (closes) ne
        # doivent pas étouffer la naissance de ses propres barreaux.
        deja = deja.filter(cadence_depart=etape_close.cadence_depart)
    ordres_pris = set(deja.values_list('ordre', flat=True))

    for suivant in range(rang + 1, len(echeances)):
        gabarit, echeance = echeances[suivant]
        if gabarit.ordre in ordres_pris:
            # IDEMPOTENCE : le barreau qui suit celui qu'on vient de clore
            # existe DÉJÀ (double appel, ou cadence rétrodatée dont plusieurs
            # touches échues ont été matérialisées d'un coup). On s'arrête —
            # SAUTER par-dessus pour en créer un plus loin ferait naître deux
            # touches au lieu d'une et casserait l'ordre du protocole.
            return None, RaisonSuite.DEJA_PRISE
        if (gabarit.delai_jours == 0
                and not getattr(gabarit, 'dimanche_ok', False)
                and getattr(gabarit, 'heure_cible', None) is None):
            ecart = ((getattr(gabarit, 'delai_minutes', 0) or 0)
                     - (getattr(gabarit_close, 'delai_minutes', 0) or 0))
            base = etape_close.traite_le or timezone.now()
            # ACRM36 — le samedi du barreau (CAD43) tient aussi ici.
            echeance = horaires.prochain_creneau_appel(
                base + datetime.timedelta(minutes=max(0, ecart)), lead.company,
                canal=_canal_effectif(gabarit),
                samedi=bool(getattr(gabarit, 'samedi_ok', False)))
        # CAD22 — une touche ne NAÎT JAMAIS déjà échue : après l'appel du
        # dimanche (posé entre J+5 et J+11), la J+7 du protocole naissait avec
        # une date passée et ne pouvait plus jamais être « à l'heure ». Elle
        # est ramenée au prochain créneau joignable — le J+N du protocole
        # n'est pas touché, seule cette échéance-ci l'est.
        # ACRM36 — samedi et heure cible du barreau transmis au recalage.
        echeance = cadence_temps.echeance_jamais_echue(
            echeance, company=lead.company,
            dimanche=bool(getattr(gabarit, 'dimanche_ok', False)),
            canal=_canal_effectif(gabarit),
            samedi=bool(getattr(gabarit, 'samedi_ok', False)),
            heure_cible=getattr(gabarit, 'heure_cible', None),
            # RAPPEL-LENDEMAIN (09/11/2026) — un appel sans réponse n'est
            # jamais relancé par un barreau J+N le même jour.
            rappel_apres=cadence_temps.instant_appel_clos(
                etape_close, gabarit, _canal_effectif(gabarit)))
        echeance = hors_du_creux(gabarit, gabarits, echeance, lead.company)
        etape = RelanceEtape(
            company=lead.company, lead=lead, cadence=cadence,
            ordre=gabarit.ordre, due_at=echeance, due_initial_at=echeance,
            due_date=echeance.astimezone(horaires.CASABLANCA).date(),
            canal=_canal_effectif(gabarit), libelle=gabarit.libelle,
            template_cle=getattr(gabarit, 'template_cle', '') or '',
            devis_id=etape_close.devis_id, cadence_depart=ancre)
        if cadence == 'reveil':
            _adapter_gabarits_reveil(lead, [etape], rang_initial=suivant)
        try:
            with transaction.atomic():
                etape.save()
        except IntegrityError:
            # ACRM55 — ce barreau est déjà OUVERT (contrainte) : même issue
            # que l'idempotence ci-dessus, jamais une 500.
            return None, RaisonSuite.DEJA_PRISE
        return etape, RaisonSuite.CREEE
    return None, RaisonSuite.FIN_GABARIT


#: D-CADV22-PROMESSE (02/11/2026) — la dernière touche ne peut pas parquer le lead.
LIBELLE_TOUCHE_AVANT_FROID = 'Appeler le client — appel à tracer avant le Froid'
LIBELLE_MESSAGE_AVANT_FROID = 'Écrire au client une dernière fois avant le Froid'
#: CADV102 (D-CADV-10) — le pro au bout de sa cadence : 13 semaines de Standby, puis cet appel.
LIBELLE_APPEL_TRIMESTRIEL = 'Appel trimestriel'
STANDBY_PRO_JOURS = 91


def _poser_touche_avant_froid(lead, user, cadence, *, libelle=LIBELLE_TOUCHE_AVANT_FROID,
                              quand=None):
    """D-CADV22-PROMESSE — un AUTRE appel (``_canal_touche_de_plus``), jamais
    « Préparer et envoyer le devis » ; un lead « WhatsApp uniquement » reçoit le
    message « je classe ? ». CADV102 — ou l'« Appel trimestriel » d'un pro.

    Dans SA cadence, après le dernier barreau : hors gabarit, sa clôture sans
    réponse donne ``FIN_GABARIT`` et rejoue la fin de cadence. Pas une boucle :
    chaque appel tracé rapproche le seuil (une touche SAUTÉE reposera la même) ;
    chaque trimestre consomme un cycle (``CYCLES_STANDBY_PRO_MAX``)."""
    from apps.parametres.models_relance import CadenceRelanceEtape

    from . import horaires

    gabarits = CadenceRelanceEtape.cadence_pour(lead.company, cadence)
    canal = _canal_touche_de_plus(lead)
    quand = quand or _creneau_dans(lead, 1)
    template_cle = ''  # 17/11/2026 — aucun script pour le trimestriel pro.
    if libelle == LIBELLE_TOUCHE_AVANT_FROID:
        libelle, template_cle = ((libelle, 'appel_dernier') if canal == RelanceEtape.Canal.APPEL
                                 else (LIBELLE_MESSAGE_AVANT_FROID, 'je_classe_j7'))
    # Le suivi d'un devis garde son devis, comme ``materialiser_touche_suivante``.
    close = (lead.relance_etapes.filter(cadence=cadence, traite_le__isnull=False)
             .order_by('-traite_le').first())
    etape = RelanceEtape(
        company=lead.company, lead=lead, cadence=cadence,
        ordre=max((g.ordre for g in gabarits), default=0) + 1,
        canal=canal, libelle=libelle, template_cle=template_cle,
        due_at=quand, due_initial_at=quand,
        due_date=quand.astimezone(horaires.CASABLANCA).date(),
        devis_id=close.devis_id if close else None,
        cadence_depart=close.cadence_depart if close else timezone.now())
    try:
        with transaction.atomic():
            etape.save()
    except IntegrityError:
        # Double clic (contrainte : un barreau ouvert une seule fois).
        return None
    _recaler_file(lead, user)
    return etape


def cloturer_cadence(lead, user, cadence):
    """MRY11 — Fin de cadence : dormance COLD, étiquette, réveils J30/J60.

    Un lead dont les touches sont toutes traitées sans réponse ne doit pas
    rester au milieu du pipeline à encombrer la vue de la commerciale : il part au
    PARKING (COLD) avec une étiquette qui dit POURQUOI, et deux réveils
    J30/J60 qui le rendront un jour. C'est ce qui distingue « mis de côté »
    de « oublié ». CADV25 — la prise de contact d'un lead jamais joint ni chiffré
    finit sans réveil (liste saisonnière) ; le suivi d'un devis et la deuxième
    affaire ont un historique par construction.

    Trois garanties :
      * COLD est un parking, PAS une perte — aucun motif de perte n'est posé
        ici ; `Lead.perdu` n'est jamais touché (décision humaine, MRY22) ;
      * `avancer_stage_lead_vers` respecte le rang du funnel : un lead déjà
        plus avancé (devis envoyé, signé) ne RECULE jamais vers COLD ;
      * la cadence `reveil` ne pose jamais de réveil (pas de boucle infinie) :
        hors Froid, le lead est parqué sans rien poser, sauf suivi de devis
        repris (décision fondateur du 16/11/2026, ``cadence_filet``).

    Best-effort : ne lève jamais."""
    from . import horaires

    try:
        if cadence == 'reveil':
            from .cadence_filet import cloturer_reveils_sans_reponse
            cloturer_reveils_sans_reponse(lead, user)
            return
        plafond = _CLOTURE_PLAFOND.get(cadence)
        if plafond is None:
            return
        # L'instance peut être PÉRIMÉE (le lead a bougé pendant la cadence,
        # exactement le cas que le plafond ci-dessous doit attraper) : on relit
        # l'étape courante avant d'en juger — même précaution que
        # `avancer_stage_new_vers_contacted`.
        if lead.pk:
            lead.refresh_from_db(fields=['stage', 'perdu', 'is_archived',
                                         'parc_etat', 'parc_raison',
                                         'parc_jusqu_au'])
        deja_froid = lead.stage == stages.COLD
        if lead.stage != stages.COLD and (
                _rang_funnel(lead.stage) > _rang_funnel(plafond)):
            # Le lead a PROGRESSÉ pendant la cadence (devis envoyé, signé) :
            # la touche restée ouverte ne doit pas le faire retomber.
            return
        raison = raison_fin_de_cadence(lead, cadence)
        # CADV102 (D-CADV-10) — le pro : Standby daté, pas de Froid ni de réveil.
        trimestre = (_creneau_dans(lead, STANDBY_PRO_JOURS)
                     if raison == RAISON_STANDBY_TRIMESTRIEL else None)
        try:
            parquer_lead(lead, raison, (
                trimestre.astimezone(horaires.CASABLANCA).date() if trimestre else None), user)
        except ParcRefuse as refus:
            # CADV22 — le lead reste à son étape, le refus se lit au chatter ;
            # D-CADV22-PROMESSE — la suite est un autre appel, jamais le devis.
            journal_systeme(
                company=lead.company, lead=lead,
                kind=LeadActivity.Kind.NOTE,
                body=f'Mise au Froid refusée : {refus}.')
            _poser_touche_avant_froid(lead, user, cadence)
            return
        if trimestre is not None:
            _poser_touche_avant_froid(lead, user, cadence,
                                      libelle=LIBELLE_APPEL_TRIMESTRIEL, quand=trimestre)
            return
        tag = (tag_injoignable(lead.company) if cadence == 'contact'
               else _CLOTURE_TAGS.get(cadence))
        if tag:
            poser_tag_lead(lead, user, tag)
        if lead.stage == stages.COLD and not deja_froid:
            journaliser_mise_au_froid(lead, RAISONS_FROID_CADENCE[cadence])
        # SUIVI E19 (30/09/2026) — une étape de FILET encore ouverte (cadence
        # ``generique`` : « Appeler le client », « Question de prix »,
        # « Rappeler le client (il l'a demandé) »…) BLOQUAIT les réveils :
        # ``initialiser_plan_relance`` levait ``CadenceActiveConflit`` (une
        # seule cadence à la fois, CADX), avalé plus bas — et le lead restait
        # au Froid SANS aucun réveil. Le dossier est parqué : ces étapes
        # n'ont plus d'objet, elles sont annulées (statut moteur, motif
        # tracé) AVANT de poser les réveils.
        arreter_cadence(lead, user=user, motif=MOTIF_PARQUE_AU_FROID,
                        cadences=['generique'])
        initialiser_plan_relance(
            lead, user, cadence='reveil', depart=timezone.now(),
            reveil_justifie=cadence in ('apres_devis', 'deuxieme_affaire'))
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning(
            'MRY11: clôture de cadence échouée (lead #%s, cadence %s)',
            getattr(lead, 'pk', '?'), cadence, exc_info=True)


def _q_plan_ouvert():
    """ACRM46 — LE prédicat « plan ouvert » (TREADMILL-1538) : une touche
    de cadence À FAIRE qui n'est pas un geste de visite. Partagé par
    ``initialiser_plan_relance`` (idempotence) et le placement des anciens
    leads (``deja_en_cadence``) : des touches toutes closes ne tiennent plus
    un lead."""
    from django.db.models import Q

    return Q(statut=RelanceEtape.Statut.A_FAIRE) & ~q_visite()


#: MRY6 — codes de garde dont le refus est TRACÉ en chatter. Les autres
#: (cadence déjà en place, lead qu'on ne relance plus…) restent muets : les
#: journaliser inonderait l'historique de chaque import.
#:
#: CAD103 (21/09/2026) — `deja_contacte` REJOINT les refus tracés. Le cas est
#: le plus courant de tous : la commerciale reçoit un appel, crée la fiche,
#: la passe en « Contacté » parce que c'est la vérité — et le dossier n'entre
#: dans AUCUN plan, sans une ligne pour le dire. Même silence pour l'API
#: publique partenaire, qui accepte une étape dans sa requête puis appelle la
#: cadence. Un refus muet est le pire des deux mondes.
#: CAD104 (21/09/2026) — `miroir` REJOINT les refus tracés. Odoo est le
#: cockpit où la commerciale travaille encore, et trois chemins donnaient
#: trois résultats sur la MÊME population : la cadence automatique refusait en
#: silence, l'écran « placer les anciens leads » ne filtre AUCUNE source, et
#: la commande de reprise passe, elle, par cette garde. L'asymétrie
#: automatique/manuel reste VOULUE (elle est datée et commentée) — ce qui
#: change est seulement qu'un dossier non suivi cesse de l'être en silence.
_GARDES_CADENCE_TRACEES = frozenset({'sans_numero', 'doublon',
                                     'deja_contacte', 'miroir'})

#: CAD103 — ce que le refus PROPOSE, en toutes lettres. Le protocole ne
#: change pas : c'est la touche 3 (le rappel du jour même) qui reprend un
#: dossier après un premier échange, et le placement à barreau intermédiaire
#: existe déjà (MRY30, « Placer les anciens leads » : il pose le plan depuis
#: une ancre rétrodatée et annule les touches déjà passées).
SUITE_DEJA_CONTACTE = (
    'démarrez le protocole à l’étape 3 (le rappel du jour même) depuis '
    '« Placer les anciens leads »')


def _garde_cadence_contact(lead):
    """MRY6/MRY23 — Les six gardes de la cadence « contact », SANS AUCUNE
    écriture.

    Renvoie ``None`` si la cadence peut partir, sinon ``(code, motif)``. La
    partie PURE est isolée parce que deux appelants en ont besoin :
    ``demarrer_cadence_contact`` (qui écrit) et le DRY-RUN de la reprise
    MRY23, qui annonçait jusqu'ici un nombre de leads que ``--apply``
    n'atteignait jamais — il ne comptait que « pas de cadence existante »,
    ignorant numéro et doublon. Une simulation qui ne simule pas la vraie
    décision ne vaut rien."""
    if lead is None:
        return ('absent', 'lead absent')
    if lead.source == Lead.Source.ODOO_IMPORT_TEST:
        # CAD105 [TRANCHÉ 21/09/2026] — la synchronisation démarre la cadence
        # des leads NEUFS, avec EXACTEMENT les mêmes gardes que le site : un
        # lead né dans Odoo après la bascule tombe donc à travers cette garde
        # et affronte les suivantes (numéro, doublon, étape, inactivité).
        # « Neuf » se juge sur la date de création DANS ODOO (CAD119), jamais
        # sur l'instant de synchronisation — sans quoi les 930 fiches du
        # rattrapage historique seraient toutes « neuves ».
        from . import odoo_sync
        if not odoo_sync.lead_odoo_neuf(lead):
            # CAD104 — le motif DIT la suite : ce refus est désormais tracé,
            # et le libellé du modèle reconnaît lui-même qu'« Import Odoo »
            # n'est plus un test. Le placement à la main, lui, ne filtre
            # aucune source.
            return ('miroir',
                    'lead du miroir Odoo antérieur à la mise en service de '
                    'la synchronisation — le suivi automatique ne démarre pas '
                    'sur le rattrapage historique ; lancez-le depuis '
                    '« Placer les anciens leads » si ce dossier doit être '
                    'suivi')
    if lead.stage != stages.NEW or lead.first_contacted_at is not None:
        # CAD103 — le motif DIT la suite : ce refus est désormais tracé, et
        # une ligne qui constate sans proposer ne sert à rien.
        return ('deja_contacte',
                'lead déjà contacté ou hors étape « Nouveau » — '
                f'{SUITE_DEJA_CONTACTE}')
    if lead.perdu or lead.is_archived or lead.ne_plus_contacter:
        return ('inactif', 'lead perdu, archivé ou « ne plus contacter »')
    # CAD34 — on cherche le premier numéro EXPLOITABLE de la fiche :
    # `lead.whatsapp or lead.telephone` ne se repliait sur le téléphone que si
    # le champ WhatsApp était VIDE, jamais s'il était INUTILISABLE. Une ligne
    # FIXE ne bloque plus rien : la cadence démarre par un APPEL (CAD34).
    # L'erreur NOMME les champs à remplir (règle fondateur du 08/09/2026).
    from . import cadence_temps
    if not cadence_temps.numero_joignable(lead):
        return ('sans_numero',
                'aucun numéro exploitable — renseignez « Téléphone » ou '
                '« WhatsApp » sur la fiche')
    doublons = [
        autre for autre in find_duplicates_by_contact(
            lead.company, phone=lead.telephone, email=lead.email,
            exclude_pk=lead.pk, whatsapp=lead.whatsapp)  # ACRM32
        if not autre.is_archived and not autre.perdu]
    # CAD128 — un homonyme SIGNÉ n'est pas un doublon vivant : c'est un CLIENT
    # qui revient, le meilleur lead du portefeuille. Il sort de la garde
    # UNIQUEMENT couplé à la cadence courte « deuxième affaire »
    # (``demarrer_cadence_contact`` la lance à sa place) — jamais le protocole
    # contact, six appels sur quatorze jours sur quelqu'un qui a déjà acheté.
    if doublons and all(d.stage == stages.SIGNED for d in doublons):
        return ('deuxieme_affaire',
                'client déjà signé qui revient — suivi court « deuxième '
                'affaire », jamais le protocole contact')
    if doublons:
        refs = ', '.join(f'#{d.pk}' for d in doublons[:3])
        return ('doublon',
                f'doublon possible de {refs} — fusionner ou lancer le '
                'suivi à la main')
    if lead.relance_etapes.filter(cadence='contact').exists():
        return ('deja_en_place', 'suivi de prise de contact déjà en place')
    return None


def demarrer_cadence_contact(lead, *, user=None, origine=''):
    """MRY6 — Démarre la cadence « contact » à l'arrivée d'un lead VIVANT.

    Déclenchement EXPLICITE, appelé par chaque créateur de lead — JAMAIS un
    ``post_save(Lead)`` global : un signal se déclencherait aussi sur
    l'``dataimport``, sur l'import Odoo (930 leads miroir) et sur les tests,
    et inonderait la file de la commerciale de milliers de touches qui ne
    correspondent à aucune demande réelle.

    Six gardes, dans cet ordre (``_garde_cadence_contact``, fonction PURE — la
    reprise MRY23 s'en sert pour que son DRY-RUN annonce exactement ce que
    ``--apply`` fera) :

      1. le lead vient bien d'une demande réelle (``source != ODOO_IMPORT_TEST``
         — le miroir Odoo n'en est pas une ; OS_NATIVE/SITE_WEB/META_LEAD_ADS
         le sont TOUTES : un lead Meta Ads ou site web mérite sa cadence
         exactement comme une saisie manuelle, cf. ``test_meta_lead_ads``) ;
      2. il est neuf (étape NEW) et jamais contacté ;
      3. ni perdu, ni archivé, ni « ne plus contacter » ;
      4. il porte un numéro exploitable — sans lui, aucune des touches
         (appel comme WhatsApp) n'est réalisable ;
      5. il n'est pas un DOUBLON d'un lead vivant : deux cadences sur la même
         personne, c'est deux commerciaux qui l'appellent le même jour ;
      6. aucune cadence `contact` n'existe déjà.

    Les deux refus RATTRAPABLES À LA MAIN (4 et 5) sont journalisés en chatter
    — un refus muet ferait croire que le lead est suivi. Les autres restent
    volontairement muets : les écrire inonderait l'historique de chaque import.

    Best-effort intégral : toute exception est journalisée, jamais propagée —
    une cadence en échec ne doit JAMAIS faire échouer la création du lead.
    Renvoie la liste des touches créées (vide si refus)."""
    try:
        garde = _garde_cadence_contact(lead)
        if garde is not None:
            code, motif = garde
            if code == 'deuxieme_affaire':
                # CAD128 — le client acquis prend la cadence COURTE. Les deux
                # fiches sont LIÉES par une note, jamais fusionnées d'office.
                return _demarrer_deuxieme_affaire(lead, user)
            if code in _GARDES_CADENCE_TRACEES:
                # MRY6/MRY10 — les deux refus « rattrapables à la main » sont
                # ÉCRITS : sans numéro exploitable ou sur un doublon vivant,
                # La commerciale doit savoir que le lead n'est PAS suivi.
                return _refus_cadence(lead, user, motif)
            return []          # gardes muettes (import, déjà contacté…)
        return initialiser_plan_relance(
            lead, user, cadence='contact', depart=timezone.now())
    except CadenceActiveConflit as exc:
        # CADX — le refus est ÉCRIT (chatter) : la commerciale voit pourquoi le lead
        # n'a pas reçu de nouvelle prise de contact.
        return _refus_cadence(lead, user, str(exc))
    except Exception:  # noqa: BLE001 — jamais vers l'appelant (D-ENF22-BLE001)
        logger.warning(
            'demarrer_cadence_contact: échec sur le lead #%s (%s)',
            getattr(lead, 'pk', '?'), origine, exc_info=True)
        return []


def reprendre_cadence_si_numero_ajoute(lead, numero_avant, user=None):
    """ACVI27 — un PATCH rend joignable un lead qui ne l'était pas : la cadence
    refusée « sans numéro » repart, ou la garde suivante trace son refus. Rien
    d'autre à décider ici : ``demarrer_cadence_contact`` et ses gardes tranchent."""
    from . import cadence_temps

    if numero_avant or not cadence_temps.numero_joignable(lead):
        return []
    return demarrer_cadence_contact(lead, user=user, origine='numéro ajouté')


def deplacer_echeance_etape(etape, quand, *, report_humain=False):
    """COCKPIT-CONTRÔLE (30/09/2026) — LE geste qui déplace l'échéance d'une
    étape OUVERTE, avec la règle de ses deux traces écrite UNE fois
    (``RelanceEtape.due_initial_at`` / ``nb_reports``) :

    * ``report_humain=True`` — un HUMAIN repousse CETTE étape (« Reporter »,
      « Mettre en veille », « À rappeler le… » / « Plus tard » qui la garde,
      rappel demandé au journal d'appel) : ``nb_reports`` + 1 (incrément
      ATOMIQUE, ``F()``) et l'échéance d'origine NE BOUGE PAS — c'est tout
      l'intérêt de la garder : un retard ne disparaît plus en silence ;
    * sinon — le MOTEUR déplace l'étape (ricochet d'un report sur la suite du
      plan, relances décalées autour d'une visite, recalage d'une
      confirmation ou d'un débrief sur la nouvelle date de visite, filet
      déplacé, redatage d'un suivi) : l'origine suit l'échéance du MÊME
      écart, rien n'est compté. Une étape sans origine connue prend la
      nouvelle échéance.

    ``quand`` est un datetime AWARE ; ``due_date`` reste sa date LOCALE
    Casablanca (MRY5). Écriture bornée aux colonnes en jeu
    (``save(update_fields=…)``). Rend l'étape, ``nb_reports`` relu."""
    from django.db.models import F

    from . import horaires

    ancien = etape.due_at
    origine = etape.due_initial_at
    etape.due_at = quand
    etape.due_date = quand.astimezone(horaires.CASABLANCA).date()
    champs = ['due_at', 'due_date']
    if report_humain:
        if origine is None and ancien is not None:
            # Une étape née sans trace d'origine garde au moins l'échéance
            # qu'on lui retire (défensif : la création et la reprise 0116 la
            # posent partout).
            etape.due_initial_at = ancien
            champs.append('due_initial_at')
        etape.nb_reports = F('nb_reports') + 1
        champs.append('nb_reports')
    else:
        etape.due_initial_at = (quand if origine is None or ancien is None
                                else origine + (quand - ancien))
        champs.append('due_initial_at')
    etape.save(update_fields=champs)
    if report_humain:
        etape.refresh_from_db(fields=['nb_reports'])
    return etape


def reporter_prochaine_touche(lead, user, quand, *, etape=None,
                              journaliser=True, compter_report=True,
                              note='',
                              convenu=True, promis=False):
    """MRY10 — « Rappelez-moi jeudi » : décale une touche ET sa suite.

    Décaler la SEULE touche du jour serait faux : les suivantes se
    téléscoperaient avec elle (« rappelez-moi dans 10 jours » ferait tomber
    trois touches la même semaine). Toutes les touches SUIVANTES de la même
    cadence glissent donc du MÊME delta — jamais réordonnées, jamais
    recalculées depuis zéro —, puis sont recalées dans les heures de travail
    (``cadence_temps.recaler_suivantes``, SS17).

    CKP2 × VISITE-CADENCE (15/09/2026) — L'ANCRE GLISSE AUSSI. Depuis la
    cadence RÉACTIVE, les touches qui restent à venir n'existent pas encore :
    elles NAÎTRONT de l'issue saisie sur la touche courante, datées depuis
    ``cadence_depart`` (``materialiser_touche_suivante``). Décaler les seules
    lignes MATÉRIALISÉES laissait donc l'ancre au jour 0 : la touche suivante
    naissait à sa date d'origine — dans le passé, immédiatement en retard, et
    tout le report était annulé au premier geste. On applique le MÊME delta à
    ``cadence_depart`` des touches encore ouvertes : le lead garde sa POSITION
    exacte dans le protocole, l'ensemble du reste du plan glisse avec lui.

    ``quand`` est un datetime (ou une date) ; il est recalé sur la fenêtre de
    la société pour le CANAL de la touche déplacée (07/09/2026 : « rappelez-moi
    jeudi 8 h » vaut 08:30 pour un message, 09:00 pour un appel). ``etape``
    cible une touche précise ; sinon c'est la prochaine À FAIRE. Renvoie la
    touche déplacée, ou ``None`` s'il n'y en a aucune.

    ``convenu`` (défaut ``True``) : la date est convenue AVEC le client
    (« À rappeler le… », rappel demandé, date de relance saisie sur la
    fiche) et devient un rappel promis (``rappel_convenu_le``). Le simple
    « Reporter » passe ``False`` : un report décidé par le commercial n'est
    pas une promesse. ``promis=True`` écrit la date convenue même sans report
    compté : « À rappeler le… », dont la date place l'étape suivante.

    ``journaliser=False`` supprime la SEULE note « Rappel demandé le … » :
    l'appelant en écrit une qui dit la vraie raison. C'est le cas de la
    suspension pour visite technique — écrire « rappel demandé » là où le
    client n'a rien demandé serait un mensonge dans l'historique, et deux
    notes pour un seul geste rendraient le chatter illisible.

    COCKPIT-CONTRÔLE (30/09/2026) — ``compter_report`` (défaut ``True``) :
    un geste HUMAIN qui repousse CETTE touche (« Reporter », « Mettre en
    veille », « À rappeler le… » qui garde l'étape, rappel demandé au
    journal d'appel, date de relance saisie sur la fiche) incrémente son
    ``nb_reports`` et lui laisse son échéance d'origine. Les déplacements
    décidés par le MOTEUR — touche du plan glissée derrière une touche
    signal, relances décalées autour d'une visite, rappel demandé par le
    CLIENT, placement de la touche qu'une réponse vient de faire naître —
    passent ``False`` : rien n'est compté et l'origine suit l'échéance. Les
    touches SUIVANTES décalées par ricochet ne sont jamais comptées (elles
    n'ont pas été repoussées une à une) : leur origine glisse du même écart
    (``deplacer_echeance_etape``).
    """
    from . import cadence_temps, horaires

    cible = etape or _prochaine_touche_a_faire(lead)
    if cible is None:
        return None
    if not isinstance(quand, datetime.datetime):
        quand = datetime.datetime.combine(
            quand, datetime.time(0, 0), tzinfo=horaires.CASABLANCA)
    elif timezone.is_naive(quand):
        quand = timezone.make_aware(quand, datetime.timezone.utc)
    nouveau = horaires.prochain_creneau_appel(
        quand, lead.company, canal=getattr(cible, 'canal', None) or 'appel')

    ancien = cible.due_at
    delta = (nouveau - ancien) if ancien else None
    deplacer_echeance_etape(cible, nouveau, report_humain=compter_report)
    if note:  # EX-03 — la note écrite au moment du report reste sur la touche.
        cible.note = note
        cible.save(update_fields=['note'])
    # CADV11 — seul un geste humain écrit la date convenue ; c'est celle de la
    # touche recalée sur la fenêtre (la date que le client verra tenue).
    # ``convenu=False`` — le « Reporter » de la ligne : le commercial décale
    # seul, rien n'est promis au client, et une promesse d'avant tombe.
    if compter_report:
        cible.rappel_convenu_le = (
            nouveau.astimezone(horaires.CASABLANCA).date() if convenu
            else None)
        cible.save(update_fields=['rappel_convenu_le'])
    elif promis:
        # « À rappeler le… » : la date PLACE l'étape née de la réponse (aucun
        # report compté) et c'est une date donnée au client — promise.
        cible.rappel_convenu_le = nouveau.astimezone(horaires.CASABLANCA).date()
        cible.save(update_fields=['rappel_convenu_le'])
    # ERR-ALEA-RELANCE-DIMANCHE — la date de relance SAISIE pour ce report
    # (AMET20 la protège de ``_recaler_file``) suit le recalage de SA touche :
    # un dimanche ou un férié visé glisse au même jour ouvré que la touche
    # (``nouveau`` ci-dessus, seul calcul du décalage). Sinon lead et touche
    # divergeaient (lead 15/11 dimanche, touche 16/11 — ALEA30, P2.2).
    if ('relance_date' in (lead.saisies_humaines or [])
            and lead.relance_date == quand.astimezone(horaires.CASABLANCA).date()
            and lead.relance_date != cible.due_date):
        lead.relance_date = cible.due_date
        lead.save(update_fields=['relance_date'])

    if delta:
        # CAD22 — le jeu des touches à décaler est CHRONOLOGIQUE, pas
        # seulement `ordre__gt`. L'ordre du PROTOCOLE et l'ordre des DATES
        # divergent : l'appel du dimanche (ordre 8, J+5) est placé sur le
        # premier dimanche atteignant J+5, donc parfois APRÈS la touche J+7
        # (ordre 9). Ne glisser que les `ordre__gt` laissait cette touche-là
        # sur place et réordonnait le plan en silence. On décale donc toute
        # touche ouverte qui vient après la reportée — par l'ordre OU par la
        # date —, du MÊME delta : aucune n'est réordonnée, aucune n'est
        # laissée derrière.
        from django.db.models import Q

        suivantes = lead.relance_etapes.filter(
            cadence=cible.cadence, statut=RelanceEtape.Statut.A_FAIRE,
            due_at__isnull=False,
        ).filter(
            Q(ordre__gt=cible.ordre) | Q(due_at__gte=ancien)
        ).exclude(pk=cible.pk)
        for suivante, echeance in cadence_temps.recaler_suivantes(
                suivantes, delta=delta, nouveau=nouveau,
                company=lead.company, canal=cible.canal):
            # Ricochet : jamais un report compté, l'origine suit du même
            # écart (COCKPIT-CONTRÔLE).
            deplacer_echeance_etape(suivante, echeance)
        # CKP2 — l'ANCRE des touches encore ouvertes glisse du même delta,
        # sans quoi le prochain barreau naîtrait à sa date d'origine (voir la
        # docstring). EN UNE REQUÊTE, avec ``F()`` : c'est un incrément pur
        # (jamais un lire-décider-écrire), donc rien à verrouiller. Sur une
        # ligne d'avant CKP2 (`cadence_depart` NULL) il n'y a rien à décaler :
        # la matérialisation réactive retombe alors sur son repli — la plus
        # ancienne échéance de la cadence, qui vient d'être décalée.
        from django.db.models import F, Max, Min

        ancres = lead.relance_etapes.filter(
            cadence=cible.cadence, statut=RelanceEtape.Statut.A_FAIRE,
            cadence_depart__isnull=False,
        )
        # ENF50 — Postgres accepte une ancre au-delà de l'an 9999 que Python
        # ne relit plus (``refresh_from_db`` → ValueError, 500) : les bornes
        # décalées sont calculées ici d'abord, un ``OverflowError`` part vers
        # l'appelant (409 de ``reporter``, geste annulé) avant toute écriture.
        for borne in ancres.aggregate(a=Min('cadence_depart'), b=Max('cadence_depart')).values():
            borne is None or borne + delta  # aucune ancre : agrégat None
        ancres.update(cadence_depart=F('cadence_depart') + delta)
        if cible.cadence_depart is not None:
            # L'objet rendu doit porter la MÊME ancre que sa ligne : c'est lui
            # que l'appelant passera à `materialiser_touche_suivante`.
            cible.refresh_from_db(fields=['cadence_depart'])

    if journaliser:
        # COCKPIT-CONTRÔLE B4 — texte bâti sur les constantes que
        # ``est_note_de_report`` reconnaît : cette note ne pose pas le
        # premier contact.
        quand_local = nouveau.astimezone(horaires.CASABLANCA)
        creer_activite(
            company=lead.company, lead=lead, user=user,
            kind=LeadActivity.Kind.NOTE, field=CHAMP_RAPPEL_POSE,
            body=(PREFIXE_NOTE_REPORT
                  + f'{quand_local:%d/%m/%Y à %H:%M} — touche « '
                  + f'{(cible.libelle or cible.get_canal_display())} »'
                  + (f' (note : {note})' if note else '')
                  + FIN_NOTE_REPORT))

    # ACRM37 — LE recalage unique de la file (``_recaler_file``).
    _recaler_file(lead, user)
    return cible


def arreter_cadence(lead, *, user, motif, cadences=None, exclure=None, garder=None):
    """MRY9 — LA fonction d'arrêt d'une (ou de toutes les) cadence(s).

    UNE seule implémentation pour SIX déclencheurs (devis accepté, passage
    SIGNED/COLD, lead perdu, « ne plus contacter », issue d'appel « joint » /
    « intéressé » / « refus », devis refusé) : deux implémentations auraient
    dérivé, et un lead aurait continué d'être relancé après avoir signé — la
    faute la plus visible qu'un CRM puisse commettre.

    Toutes les touches ``A_FAIRE`` (restreintes à ``cadences`` si fourni)
    passent à ``ANNULEE`` en UNE requête, avec le motif et l'horodatage.
    CKP1 (fondateur 2026-09-10) — ``traite_par`` est mis à NULL, délibérément :
    ARRÊTER une cadence est un geste du MOTEUR, pas de l'humain qui a
    déclenché l'événement. Estampiller son nom sur les neuf touches restantes
    les affichait « Sautée par la commerciale » et les comptait comme neuf
    manquements dans les KPI d'adhérence — l'inverse exact de la vérité (le
    client avait répondu). Le motif, lui, reste écrit dans ``note``.
    UNE note chatter. ``Lead.relance_date`` est recalculée sur la prochaine
    touche restante (ou vidée) et ``sync_relance_activity`` remise en phase.

    IDEMPOTENTE : zéro touche ouverte ⇒ rien, pas même une note (sinon chaque
    passage d'étape empilerait des lignes vides dans l'historique).

    CAD5 — ``exclure`` (une touche) la laisse ouverte : la réponse « Ne plus
    me contacter » arrête TOUT le reste sous son vrai motif, puis clôt
    elle-même la touche sur laquelle le client l'a dit (qui porte l'issue).
    CADV36 — ``garder`` (un ``Q``) laisse ouvertes les touches qu'il désigne : un
    second devis accepté déplace les touches d'après-acceptation, sans les annuler.

    Renvoie le nombre de touches arrêtées."""
    ouvertes = lead.relance_etapes.filter(statut=RelanceEtape.Statut.A_FAIRE)
    if cadences:
        ouvertes = ouvertes.filter(cadence__in=list(cadences))
    if exclure is not None:
        ouvertes = ouvertes.exclude(pk=exclure.pk)
    if garder is not None:
        ouvertes = ouvertes.exclude(garder)
    pks = list(ouvertes.values_list('pk', flat=True))
    if not pks:
        return 0
    RelanceEtape.objects.filter(pk__in=pks).update(
        statut=RelanceEtape.Statut.ANNULEE,
        note=(motif or '')[:500],
        traite_par=None,
        traite_le=timezone.now())
    quelles = ', '.join(cadences) if cadences else 'toutes cadences'
    # FG28/MRY19 — note SYSTÈME (``user=None``), jamais l'utilisateur qui a
    # déclenché l'arrêt (même motif que ``initialiser_plan_relance`` et
    # ``_refus_cadence`` ci-dessus) : ARRÊTER une cadence n'est pas AVOIR
    # contacté le lead. Avec ``user`` posé ici, le récepteur QJ7
    # (``_avancer_stage_on_contact_activity``) traitait cette note comme un
    # premier contact manuel et avançait NEW → CONTACTED dès qu'un lead tout
    # neuf était marqué « perdu » / « ne plus contacter » — le bug était
    # visible dans ``test_une_seule_note_chatter`` (4 notes au lieu de 3).
    journal_systeme(
        company=lead.company, lead=lead,
        kind=LeadActivity.Kind.NOTE,
        body=f'Cadence {quelles} arrêtée ({len(pks)} touche(s)) : {motif}.')
    # ACRM37 — LE recalage unique de la file (``_recaler_file``).
    _recaler_file(lead, user)
    return len(pks)


@_sous_verrou_du_lead(_lead_premier_argument)
def rouvrir_touches_arretees(lead, user, *, motif, depuis):
    """L5S-229 — défait ``arreter_cadence(motif=…)`` : repasse À FAIRE, dates
    inchangées, les touches ANNULÉES sous ``motif`` depuis ``depuis`` et sans
    auteur (traitée à la main = laissée). Un barreau déjà ouvert n'est pas
    doublé. La note écrasée par l'arrêt n'est pas rendue. Rien pour un lead
    opposé, d'exemple, archivé, supprimé, perdu ou signé. Renvoie les touches."""
    lead.refresh_from_db(fields=[
        'stage', 'perdu', 'is_archived', 'is_deleted', 'ne_plus_contacter',
        'relance_date', 'saisies_humaines'])
    if (not peut_contacter(lead) or lead.is_archived or lead.is_deleted
            or lead.perdu or lead.stage == stages.SIGNED):
        return []
    touches = RelanceEtape.objects.filter(company=lead.company_id, lead=lead)

    def _barreau(etape):
        return (etape.cadence, etape.ordre, etape.devis_id, etape.cle)

    pris = {_barreau(e) for e in touches.filter(statut=RelanceEtape.Statut.A_FAIRE)}
    rouvertes = []
    for etape in touches.filter(
            statut=RelanceEtape.Statut.ANNULEE, traite_par__isnull=True,
            note=(motif or '')[:500],
            traite_le__gte=depuis - TOLERANCE_REOUVERTURE).order_by('pk'):
        if _barreau(etape) not in pris:
            pris.add(_barreau(etape))
            etape.statut = RelanceEtape.Statut.A_FAIRE
            etape.note, etape.traite_le = '', None
            rouvertes.append(etape)
    if not rouvertes:
        return []
    touches.filter(pk__in=[e.pk for e in rouvertes]).update(
        statut=RelanceEtape.Statut.A_FAIRE, note='', traite_le=None)
    journal_systeme(
        company=lead.company, lead=lead, kind=LeadActivity.Kind.NOTE,
        body=f'Arrêt annulé ({motif}) : {len(rouvertes)} étape(s) remise(s) à faire.')
    _recaler_file(lead, user)
    return rouvertes


def arreter_cadence_du_lead_id(lead_id, *, company=None, user=None, motif='',
                               cadences=None, garder=None):
    """Variante par ID, best-effort — pour les receivers qui ne tiennent qu'un
    ``devis.lead_id``. Ne lève JAMAIS : un arrêt de cadence en échec ne doit
    pas faire retomber l'acceptation d'un devis déjà actée."""
    if not lead_id:
        return 0
    from django.db import transaction
    try:
        # ADEV54 — point de sauvegarde PROPRE : une erreur base pendant
        # l'arrêt est annulée seule, jamais la signature du devis.
        with transaction.atomic():
            qs = Lead.objects.filter(pk=lead_id)
            if company is not None:
                qs = qs.filter(company=company)
            lead = qs.first()
            if lead is None:
                return 0
            return arreter_cadence(lead, user=user, motif=motif,
                                   cadences=cadences, garder=garder)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning(
            'arreter_cadence: échec sur le lead #%s', lead_id, exc_info=True)
        return 0


def _barreaux_ouverts(lead, cadence, devis):
    """ACRM55 — les barreaux À FAIRE de `cadence` (hors gestes de visite),
    relus quand la contrainte a refusé un doublon."""
    ouverts = (lead.relance_etapes
               .filter(cadence=cadence, statut=RelanceEtape.Statut.A_FAIRE)
               .exclude(q_visite()).order_by('ordre', 'due_date'))
    if devis is not None:
        ouverts = ouverts.filter(devis=devis)
    return list(ouverts)


def _prochaine_touche_a_faire(lead):
    """La prochaine touche À FAIRE du lead, toutes cadences confondues.

    Trie sur ``due_at`` d'abord (granularité minute, MRY5) avec les lignes
    d'avant MRY5 — qui n'ont pas d'heure — placées EN DERNIER plutôt qu'en
    tête : sans ``nulls_last``, Postgres les remonterait et ``relance_date``
    reculerait vers une vieille étape."""
    return (lead.relance_etapes
            .filter(statut=RelanceEtape.Statut.A_FAIRE)
            .order_by(*ordre_prochaine_touche())
            .first())


def prochaine_touche_annoncee(lead):
    """D-SUIVI-27 — l'étape qu'annonce la réponse d'un geste : la prochaine À
    VENIR (aujourd'hui compris), jamais une vieille étape en retard quand une
    suite existe. S'il ne reste que du retard, la plus ancienne : la fiche
    n'est pas « sans suite »."""
    from core.dates import aujourd_hui_local

    from .controle_suivi import premiere_a_venir

    return premiere_a_venir(
        lead.relance_etapes.filter(statut=RelanceEtape.Statut.A_FAIRE)
        .order_by(*ordre_prochaine_touche()), aujourd_hui_local())


def _recaler_file(lead, user):
    """Remet ``Lead.relance_date`` (et le rappel Calendrier) sur la prochaine
    touche ouverte — le geste de fin de toutes les écritures de relance."""
    prochaine = _prochaine_touche_a_faire(lead)
    # AMET20 — une date de relance SAISIE à la main (``saisies_humaines``)
    # n'est pas remplacée par le moteur (placement compris) TANT QU'elle est
    # à venir et que sa touche est ouverte (décision fondateur 11/10/2026,
    # « le moteur reprend après ») ; le refus n'est journalisé que s'il
    # change quelque chose.
    valeur = prochaine.due_date if prochaine else None
    champs = ['relance_date']
    if _saisie_relance_echue(lead):
        lead.saisies_humaines = [c for c in lead.saisies_humaines
                                 if c != 'relance_date']
        champs.append('saisies_humaines')
    if ecrire_si_libre(lead, 'relance_date', valeur, user=user,
                       journal=valeur != lead.relance_date):
        lead.save(update_fields=champs)
    sync_relance_activity(lead, user)


def _saisie_relance_echue(lead):
    """AMET20 (décision fondateur 11/10/2026) — la ``relance_date`` saisie à
    la main a-t-elle fini de primer ? Oui quand elle est passée, ou quand la
    touche qu'elle couvre (une touche datée de ce jour) est close ; elle cesse
    alors d'être une saisie humaine et le moteur la déplace de nouveau."""
    from core.dates import aujourd_hui_local

    if 'relance_date' not in (lead.saisies_humaines or []):
        return False
    jour = lead.relance_date
    if jour is None or jour < aujourd_hui_local():
        return True
    couvertes = lead.relance_etapes.filter(due_date=jour)
    return (couvertes.exists() and not couvertes.filter(
        statut=RelanceEtape.Statut.A_FAIRE).exists())


# ── CAD-G ── CAD74 — réveil saisonnier (`reveil_b`) ────────────────────────
# Le câblage vit dans `apps/crm/cadence_reveil_saison.py` (module autonome —
# ce fichier est partagé par des dizaines de tâches). Ces deux passe-plats
# sont le point d'entrée attendu par les appelants de `services` ; ils ne
# dupliquent aucune logique. Crochet planifié : la tâche quotidienne
# ``crm.poser_reveils_saisonniers`` (``tasks.py``) ; aucun message envoyé.


def _poser_reveil_saisonnier(lead, user=None, *, maintenant=None):
    """CAD74 — pose LA touche `reveil_b` sur un dormant (ou ``None``)."""
    from .cadence_reveil_saison import _poser_reveil_saisonnier as _poser
    return _poser(lead, user, maintenant=maintenant)


def poser_reveils_saisonniers(company, user=None, *, maintenant=None,
                              limite=REVEILS_SAISONNIERS_LIMITE_PAR_PASSAGE):
    """CAD74 — passe la fenêtre juin-septembre sur les dormants d'une société."""
    from .cadence_reveil_saison import poser_reveils_saisonniers as _tous
    return _tous(company, user, maintenant=maintenant, limite=limite)


# ── CAD-E ── CAD57 — validité J+30 pour un dossier financé, J+14 sinon ─────
#
# [TRANCHÉ 21/09/2026] La validité était posée sur la DERNIÈRE touche de la
# cadence, c'est-à-dire J+14 : le devis expirait le jour exact où le suivi
# s'arrête. Pour un PARTICULIER, la loi 31-08 (consommateur) impose, une fois
# l'offre de crédit émise, 10 jours de réflexion + 7 jours de rétractation
# avant déblocage : il ne peut pas, légalement, boucler dans la fenêtre qu'on
# lui annonce. CIQ510 — pour un PROFESSIONNEL (la loi 31-08 vise les besoins
# non professionnels, art. 2), la même règle « financé » tient pour une autre
# raison : le délai d'instruction de la banque ou de l'organisme, ou l'attente
# d'un accord déclarée. Aucune conclusion juridique ici (avis d'un juriste :
# tâche manuelle).
#
# Garde-fou : la DURÉE vient d'un réglage société
# (``CompanyProfile.quote_validity_days``, lu par la façade de ventes), jamais
# d'un nombre écrit dans le code du message. Le message J9 et le PDF affichent
# la MÊME date (CAD59).

# ── CAD-J ── CAD126 — variantes de SEGMENT, par exception ─────────────────
#
# Les textes sont 100 % résidentiels : « vos panneaux posés sur votre toit »
# part à un pompage au bord d'un forage, où il n'y a littéralement pas de
# toit, et `valeur_j1` demande « votre facture », sans objet pour une
# exploitation au butane. Côté industriel, `dimanche_famille` EST filtré par
# l'étiquette « décision à plusieurs » — c'est donc un industriel TAGUÉ qui
# reçoit « en famille ».
#
# Le dictionnaire de variantes vit dans `apps/parametres/models_messages.py`
# (à côté des textes), sur le modèle du dictionnaire darija : dict SÉPARÉ,
# repli sur le FR quand la clé est absente. Rien ici n'est une matrice
# complète : uniquement les clés qui MENTENT.


# ── CAD-J ── CAD128 — le client DÉJÀ SIGNÉ qui redemande un devis ─────────
#
# La garde doublon retenait tout lead partageant le téléphone ou l'e-mail et
# n'écartait que les archivés et les perdus : une fiche SIGNÉE était donc un
# doublon vivant, et le meilleur lead du portefeuille — il a déjà acheté —
# repartait sans protocole, avec une simple ligne « doublon possible de #… ».
#
# Version RÉDUITE du round 2 : SIGNED sort de la garde **uniquement couplé**
# à une cadence courte « deuxième affaire », avec son propre texte — jamais
# le protocole contact, six appels sur quatorze jours sur un client acquis.
#
# Garde-fou : les deux fiches sont LIÉES par une note d'historique, JAMAIS
# fusionnées d'office. Le volume (signés partageant un téléphone avec un lead
# actif) est l'un des comptages de CADM7 : la liaison en base, s'il en faut
# une, se décidera là — pas ici.


#: CIQ510 — la fin de la note quand la validité vient d'une attente d'accord.
MOTIF_VALIDITE_ATTENTE = "en attente d'un accord (réglage société)"


#: Le nom de la cadence courte. Valeur de
#: ``parametres.Cadence.DEUXIEME_AFFAIRE``, reprise en littéral comme les
#: autres noms de cadence de ce module.
CADENCE_DEUXIEME_AFFAIRE = 'deuxieme_affaire'


def _homonymes_signes(lead):
    """Les fiches SIGNÉES qui partagent le téléphone ou l'e-mail de ``lead``.

    Lecture pure (aucune écriture) : sert à la garde, au geste manuel et au
    test. Les archivés et les perdus n'en font jamais partie.
    """
    if lead is None:
        return []
    return [
        autre for autre in find_duplicates_by_contact(
            lead.company, phone=lead.telephone, email=lead.email,
            exclude_pk=lead.pk, whatsapp=lead.whatsapp)  # ACRM32 (jumeau)
        if not autre.is_archived and not autre.perdu
        and autre.stage == stages.SIGNED
    ]


def _demarrer_deuxieme_affaire(lead, user):
    """CAD128 — lance la cadence COURTE et LIE les deux fiches.

    Renvoie les touches créées (liste vide si la cadence ne peut pas partir —
    même tolérance que le reste du moteur : jamais d'exception vers
    l'appelant).
    """
    anciens = _homonymes_signes(lead)
    refs = ', '.join(f'#{autre.pk}' for autre in anciens[:3])
    journal_systeme(
        company=lead.company, lead=lead,
        kind=LeadActivity.Kind.NOTE,
        body=(f'Client déjà signé qui revient (fiche {refs or "?"}) — '
              'cadence courte « deuxième affaire » lancée, PAS le protocole '
              'de prise de contact. Les deux fiches restent distinctes : '
              'aucune fusion automatique.'))
    for ancien in anciens[:3]:
        # La liaison est SYMÉTRIQUE : depuis la fiche signée, on doit voir
        # qu'une deuxième affaire est partie — sinon personne ne le sait.
        journal_systeme(
            company=lead.company, lead=ancien,
            kind=LeadActivity.Kind.NOTE,
            body=(f'Nouvelle demande de ce client : fiche #{lead.pk} — '
                  'cadence courte « deuxième affaire ».'))
    return initialiser_plan_relance(
        lead, user, cadence=CADENCE_DEUXIEME_AFFAIRE, depart=timezone.now())


def est_etape_de_filet(etape):
    """CAD3 — cette touche est-elle une étape posée par le FILET
    (``assurer_prochaine_etape_apres_succes``) plutôt qu'un barreau du
    protocole ?

    Les étapes de filet portent la cadence ``generique`` sans être des
    barreaux du gabarit : ce sont « préparer et envoyer le devis (ou fixer un
    rappel) », « appeler le client — il a répondu au message », « décider la
    suite » et le rappel convenu de CAD3. C'est sur elles que « rappelle-moi
    la semaine prochaine » tombe le plus souvent — l'étape que la commerciale
    voit le plus — et les CLORE pour en recréer une autre faisait perdre à la
    fois leur date et leur nom.
    """
    if etape is None:
        return False
    # PARAM-CADENCE — par la CLÉ (gabarit « Après l'appel »), ou le libellé
    # des deux étapes hors gabarit (passation, question de prix).
    if est_etape(etape, *CLES_APRES_CONTACT, *CLES_ETAPES_MOTEUR):
        return True
    return (not (getattr(etape, 'cle', '') or '')
            and (etape.libelle or '').strip() in _LIBELLES_FILET_HORS_GABARIT)
