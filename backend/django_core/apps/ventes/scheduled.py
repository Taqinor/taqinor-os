"""G9/QJ4 — Tâches planifiées (Celery Beat). TROIS jobs, toute la logique de
temps en Africa/Casablanca :

  1. ``relance_reminders`` — envoie les rappels de relance programmés : pour
     chaque facture impayée dont ``prochaine_relance`` est arrivée à échéance
     (en date Casablanca), envoie l'email de relance via l'intégration N87
     (NO-OP réseau sans clé) et consigne une RelanceLog.
  2. ``check_overdue_factures`` — contrôle quotidien des factures en retard :
     une facture est en retard si son échéance est dépassée ET qu'elle n'est
     pas entièrement réglée. Sans ``date_echeance``, l'échéance par défaut est
     la date d'émission + 30 jours. Le job bascule alors ``statut`` →
     ``en_retard``. Idempotent : une facture déjà ``en_retard`` n'est pas
     re-basculée, une facture réglée/annulée est ignorée.
  3. ``devis_followup_nudges`` (QJ4) — relance automatique cadencée pour les
     devis « envoyés » toujours en attente de validation. Paliers j+2 / j+5 /
     j+10 après date_envoi (configurable via DEVIS_NUDGE_DAYS). Surface un
     draft wa.me au vendeur (ou email si configuré). Idempotent via
     DevisNudgeLog. S'arrête dès que le devis passe « accepté » / « refusé ».

La planification réelle (cadence) est définie dans ``CELERY_BEAT_SCHEDULE``
(settings) ; ces tâches sont sûres à ré-exécuter (idempotentes).
"""
import logging
from datetime import timedelta

from celery import shared_task

# AARG43 — UN préchargement de module pour les trois beats de recouvrement :
# tout ce que lisent `montant_exigible` / `jours_retard` (APRF11, survivant).
from apps.facturation.selectors import RELATIONS_MONTANT_DU
from core.societes_essai import hors_societes_essai

logger = logging.getLogger(__name__)

# Toute la logique de dates de ces jobs raisonne en heure du Maroc.
CASABLANCA_TZ = 'Africa/Casablanca'

# Échéance par défaut quand aucune date d'échéance n'est posée : AFAC48 —
# ``apps.facturation.models.DEFAULT_ECHEANCE_DAYS`` (LA seule définition).


def casablanca_today():
    """Date « aujourd'hui » au fuseau Africa/Casablanca (jamais UTC)."""
    from django.utils import timezone
    try:
        from zoneinfo import ZoneInfo
        return timezone.now().astimezone(ZoneInfo(CASABLANCA_TZ)).date()
    except Exception:  # pragma: no cover - zoneinfo absent (très improbable)
        logger.warning("scheduled.casablanca_today : erreur ignorée (mode dégradé)", exc_info=True)
        return timezone.localdate()


def _echeance_effective(facture, today):
    """Échéance retenue : ``date_echeance`` si posée (jamais écrasée — input
    freedom), sinon dérivée des conditions de paiement du client (XFAC23 —
    délai négocié 30/60/90 j, fin de mois), sinon repli émission + 30 j
    (comportement historique inchangé pour un client sans réglage).

    AARG53 — une part plus récente que la facture reste seule due (note de débit,
    retenue libérée) : son échéance à elle."""
    # AARG70 — le délai client vit dans ``Facture.echeance_appliquee`` (une
    # seule règle pour le beat, la liste des relances et ``jours_retard``).
    from apps.facturation.models import DEFAULT_ECHEANCE_DAYS
    return facture.echeance_exigible or today + timedelta(days=DEFAULT_ECHEANCE_DAYS)


@shared_task(name='ventes.check_overdue_factures')
def check_overdue_factures():
    """Bascule en ``en_retard`` les factures dues dont l'échéance est dépassée.

    Idempotent : ne touche que les factures encore ``emise`` (ou brouillon
    émis) avec un reste à payer > 0 et une échéance (effective) passée. Renvoie
    le nombre de factures basculées.

    AUD131 (PAY-9) — AMORCE de la cadence automatique. ``relance_reminders``
    sélectionne ``prochaine_relance__lte=today``, or le seul site d'écriture
    non nulle était l'action manuelle `relancer` : aucune facture impayée
    n'était donc relancée tant qu'un humain n'avait pas relancé une première
    fois à la main. La bascule EN_RETARD initialise désormais la date, à
    ``échéance + delai_jours`` du PREMIER ``FollowupLevel`` de la société —
    et seulement si aucune date n'est déjà posée (une date existante n'est
    JAMAIS écrasée). Aucun niveau configuré ⇒ rien n'est posé, comportement
    strictement inchangé."""
    from .models import Facture
    from .domain.recouvrement import amorcer_cadence, niveaux_cadence

    today = casablanca_today()
    flipped = 0
    # Un seul SELECT par société, pas un par facture.
    premiers_niveaux = {}
    # On ne considère que les statuts « ouverts » : émise (déjà en retard exclu
    # car déjà au bon statut → idempotence), jamais payée/annulée.
    # AFAC43 (C-AFAC-036) — un locataire suspendu (`actif=False`) n'est
    # jamais balayé (SCA19, `authentication.selectors.active_company_ids`).
    from authentication.selectors import active_company_ids
    candidates = Facture.objects.filter(
        statut=Facture.Statut.EMISE,
        company_id__in=active_company_ids(),
    ).select_related('client').prefetch_related(
        *RELATIONS_MONTANT_DU)
    a_basculer = [
        f.pk for f in candidates
        # CIQ214 — en retard seulement si l'EXIGIBLE reste dû (une retenue de
        # garantie non libérée n'est pas un retard).
        if f.montant_exigible > 0 and _echeance_effective(f, today) < today]
    # ACEL68 (C-ACEL-010) — relecture SOUS VERROU (celui que prend déjà
    # l'encaissement) du statut et de l'exigible avant d'écrire : une facture
    # soldée pendant le passage reste soldée. Une requête pour le lot (AARG43).
    from django.db import transaction
    with transaction.atomic():
        verrouillees = Facture.objects.select_for_update(of=('self',)).filter(
            pk__in=a_basculer, statut=Facture.Statut.EMISE,
        ).select_related('client').prefetch_related(*RELATIONS_MONTANT_DU)
        for facture in verrouillees:
            if facture.montant_exigible <= 0:
                continue
            echeance = _echeance_effective(facture, today)
            if echeance >= today:
                continue
            facture.statut = Facture.Statut.EN_RETARD
            champs = ['statut']
            # AUD131 — amorce de cadence : sans cette date, le beat ne verrait
            # JAMAIS cette facture (cf. docstring). AFAC46 — LA règle partagée
            # (`amorcer_cadence`, aussi appelée à la réouverture après un rejet).
            cid = facture.company_id
            if cid not in premiers_niveaux:
                premiers_niveaux[cid] = niveaux_cadence(facture.company)
            if amorcer_cadence(facture, echeance=echeance,
                               niveaux=premiers_niveaux[cid], save=False):
                champs.append('prochaine_relance')
            facture.save(update_fields=champs)
            flipped += 1
    logger.info('check_overdue_factures: %s facture(s) basculée(s) en retard',
                flipped)
    return flipped


def _promesse_honoree(promesse, facture):
    """AFAC49 — Σ des encaissements VALIDES (paiements non rejetés) reçus
    depuis la création de la promesse ≥ ``montant_promis``."""
    from decimal import Decimal
    from .models import Paiement
    depuis = promesse.date_creation.date() if promesse.date_creation else None
    recu = sum(
        (p.montant for p in facture.paiements.all()
         if p.statut not in Paiement.STATUTS_NON_COMPTES
         and (depuis is None or p.date_paiement >= depuis)),
        Decimal('0'))
    return recu >= (promesse.montant_promis or Decimal('0')) > 0


def _check_promesses_expirees(today):
    """XFAC5 — marque ``rompue`` toute promesse ``en_cours`` dont la date est
    dépassée SANS encaissement suffisant, et libère la suspension de relance
    (``exclu_relances_jusquau``) de la facture pour que ``relance_reminders``
    reprenne avec un flag « promesse rompue » (priorité haute dans la liste
    des impayés de ``recouvrement.py``). Une promesse tenue (facture réglée
    avant/à la date promise) n'est jamais touchée ici — elle est marquée
    ``tenue`` dès que la facture passe payée (voir ``enregistrer_paiement``
    côté vue, qui referme les promesses en cours à ce moment-là)."""
    from .models import PromessePaiement

    rompues = 0
    # AFAC43 — sociétés suspendues ignorées (SCA19).
    from authentication.selectors import active_company_ids
    en_cours = PromessePaiement.objects.filter(
        statut=PromessePaiement.Statut.EN_COURS,
        date_promise__lt=today,
        facture__company_id__in=active_company_ids(),
    ).select_related('facture').prefetch_related(
        'facture__paiements', 'facture__avoirs',
        'facture__retenues_subies', 'facture__affectations_paiement')
    a_rompre = []
    for promesse in en_cours:
        facture = promesse.facture
        if (facture.montant_exigible <= 0
                or _promesse_honoree(promesse, facture)):
            # CIQ214 — exigible réglé ; AFAC49 (D-AFAC-C10, option a) — ou le
            # client a payé AU MOINS le montant promis depuis la promesse,
            # même si un solde reste dû : la promesse est TENUE.
            promesse.statut = PromessePaiement.Statut.TENUE
            promesse.save(update_fields=['statut'])
            continue
        a_rompre.append((promesse.pk, facture.pk))
    # ACEL68 (C-ACEL-010) — relecture SOUS VERROU de la facture (celui que
    # prend l'encaissement) et de la promesse avant d'écrire « rompue ».
    from django.db import transaction
    from .models import Facture
    for pk, facture_pk in a_rompre:
        with transaction.atomic():
            facture = Facture.objects.select_for_update().prefetch_related(
                *RELATIONS_MONTANT_DU).get(pk=facture_pk)
            promesse = PromessePaiement.objects.select_for_update().filter(
                pk=pk, statut=PromessePaiement.Statut.EN_COURS).first()
            if promesse is None:
                continue
            tenue = (facture.montant_exigible <= 0
                     or _promesse_honoree(promesse, facture))
            promesse.statut = (PromessePaiement.Statut.TENUE if tenue
                               else PromessePaiement.Statut.ROMPUE)
            promesse.save(update_fields=['statut'])
            if tenue:
                continue
            if facture.exclu_relances_jusquau is not None:
                facture.exclu_relances_jusquau = None
                facture.save(update_fields=['exclu_relances_jusquau'])
            rompues += 1
    return rompues


def _dispatch_relance_canal(facture, niveau, note, user=None):
    """XFAC8 — route la relance selon ``niveau.canal`` et renvoie un dict
    ``{'canal': …, 'courrier_pdf_key': …}`` à consigner sur la RelanceLog.

    - email (défaut, historique inchangé) : ``send_relance_email``.
    - whatsapp : prépare un brouillon wa.me (jamais d'envoi auto) via le
      ShareLink/MessageTemplate existants — n'échoue jamais le job (best
      effort, ex. téléphone absent).
    - courrier : génère la lettre de relance PDF (file d'attente
      d'impression, jamais d'envoi postal automatisé) et stocke sa clé MinIO.
    - appel : crée une ``records.Activity`` type Appel assignée au owner du
      client, au lieu d'un message.
    """
    from .email_service import send_relance_email
    from .models import FollowupLevel

    canal = getattr(niveau, 'canal', FollowupLevel.Canal.EMAIL) \
        if niveau is not None else FollowupLevel.Canal.EMAIL
    niveau_nom = niveau.nom if niveau is not None else ''
    # AUD130 — le beat passait `niveau.message` BRUT aux quatre canaux : le
    # `{reference}` des niveaux semés atteignait donc aussi l'activité d'appel
    # que lit le gestionnaire. Un seul rendu, partagé avec email et lettre.
    from .recouvrement import rendre_message_relance
    message = rendre_message_relance(niveau, facture)

    if canal == FollowupLevel.Canal.WHATSAPP:
        # AMSG29 — le brouillon est REMIS au responsable (activité portant le
        # lien wa.me) ; sans brouillon (tél. absent), le niveau est gardé.
        envoye = False
        try:
            from .utils.phone import normalize_phone_e164
            from .utils.whatsapp import build_facture_whatsapp_draft, build_wa_url
            telephone = facture.client.telephone if facture.client_id else ''
            if normalize_phone_e164(telephone):
                texte, _lien = build_facture_whatsapp_draft(
                    facture, modele='relance')
                envoye = _activite_relance(
                    facture, 'WhatsApp', '💬',
                    f'Relance WhatsApp à envoyer — facture {facture.reference}',
                    build_wa_url(telephone, texte))
        except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
            logger.warning(
                'relance_reminders: brouillon WhatsApp indisponible pour '
                'facture %s', facture.id, exc_info=True)
        return {'canal': canal, 'courrier_pdf_key': '', 'envoye': envoye}

    if canal == FollowupLevel.Canal.COURRIER:
        courrier_key = ''
        try:
            from .utils.pdf import generate_lettre_relance_pdf, _upload_pdf
            pdf_bytes = generate_lettre_relance_pdf(facture, {
                'ordre': getattr(niveau, 'ordre', None), 'nom': niveau_nom,
                'delai_jours': getattr(niveau, 'delai_jours', None),
            } if niveau is not None else None, message)
            cle = (
                f'relances/courrier/{facture.company_id}/'
                f'{facture.reference}-{casablanca_today().isoformat()}.pdf')
            _upload_pdf(pdf_bytes, cle)
            courrier_key = cle  # AMSG29 — clé posée seulement si la lettre existe
        except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
            logger.warning(
                'relance_reminders: lettre courrier indisponible pour '
                'facture %s', facture.id, exc_info=True)
        return {'canal': canal, 'courrier_pdf_key': courrier_key,
                'envoye': bool(courrier_key)}

    if canal == FollowupLevel.Canal.APPEL:
        envoye = _activite_relance(
            facture, 'Appel', '📞',
            f'Relance téléphonique — facture {facture.reference}', message)
        return {'canal': canal, 'courrier_pdf_key': '', 'envoye': envoye}

    # Défaut / email. AFAC45 (C-AFAC-033) — le résultat RÉEL de l'envoi est
    # rendu : un `EmailLog` en échec (adresse absente, SMTP en panne) ne
    # consomme pas le niveau (l'appelant reporte au prochain jour ouvré).
    log = send_relance_email(
        facture, niveau_nom=niveau_nom, message=message, user=user,
        attach_pdf=True)  # AARG58 — comme la relance manuelle
    return {'canal': FollowupLevel.Canal.EMAIL, 'courrier_pdf_key': '',
            'envoye': _email_parti(log)}


def _activite_relance(facture, nom_type, icone, summary, note):
    """XFAC8/AMSG29 — activité assignée au responsable du client (appel ou
    brouillon WhatsApp à envoyer) ; False si elle n'a pas pu être créée."""
    try:
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Activity, ActivityType
        atype = ActivityType.objects.filter(
            company=facture.company, nom=nom_type).first()
        if atype is None:
            atype = ActivityType.objects.create(
                company=facture.company, nom=nom_type, icone=icone,
                ordre=45, est_systeme=True)
        Activity.objects.create(
            company=facture.company,
            content_type=ContentType.objects.get_for_model(facture.__class__),
            object_id=facture.id, activity_type=atype, summary=summary,
            note=note, due_date=casablanca_today(),
            assigned_to=(getattr(facture.client, 'owner', None)
                         or getattr(facture.client, 'created_by', None)
                         or facture.created_by))
        return True
    except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('relance_reminders: activité %s indisponible pour '
                       'facture %s', nom_type, facture.id, exc_info=True)
        return False


def _clients_manuels():
    """ZFAC8 — un client en mode MANUEL est ignoré par les crons automatiques
    (son responsable le suit via la liste manuelle). AFAC47 (C-AFAC-035) —
    couples (société, client) : un paramétrage « manuel » d'une AUTRE société
    ne coupe jamais le client d'un voisin. AMSG32 — partagé par la relance et
    le rappel avant échéance."""
    from authentication.selectors import active_company_ids
    from .models import ParametrageRelanceClient
    # AUD415 — les deux crons ne balaient que les sociétés actives (SCA19).
    return set(ParametrageRelanceClient.objects.filter(
        mode=ParametrageRelanceClient.Mode.MANUEL,
        company_id__in=active_company_ids(),
    ).values_list('company_id', 'client_id'))


def _email_sans_envoi():
    """AMSG29 — le backend chargé n'envoie rien (console/dummy) : aucun
    e-mail ne consomme alors un niveau ni ne pose un marqueur."""
    from core.email_backends import backend_reel  # AMSG61 : le backend RÉEL sous l'enveloppe
    from .email_service import EMAIL_BACKENDS_SANS_ENVOI  # AMSG28 : constante déplacée ici
    return backend_reel() in EMAIL_BACKENDS_SANS_ENVOI


def _email_parti(log):
    """AFAC45 — True si l'``EmailLog`` dit l'e-mail réellement parti."""
    from .models import EmailLog
    return log is not None and getattr(log, 'statut', None) == \
        EmailLog.Statut.ENVOYE


def _reporter_relance(facture, today):
    """AFAC45 — envoi en échec : le niveau n'est PAS consommé, la relance
    est retentée au prochain jour ouvré de la société. AARG42 — au 3e échec
    consécutif (EmailLog ECHEC depuis le dernier ENVOYE), la relance s'arrête
    et le créateur de la facture est prévenu UNE fois."""
    from .models import EmailLog
    logs = EmailLog.objects.filter(company=facture.company, facture=facture)
    dernier = logs.filter(statut=EmailLog.Statut.ENVOYE).order_by(
        '-created_at').values_list('created_at', flat=True).first()
    if logs.filter(statut=EmailLog.Statut.ECHEC, **(
            {'created_at__gt': dernier} if dernier else {})).count() >= 3:
        facture.prochaine_relance = None
        facture.save(update_fields=['prochaine_relance'])
        if facture.created_by_id:
            from apps.notifications.services import notify
            from apps.notifications.types_evenements import EventType
            notify(facture.created_by, EventType.FACTURE_OVERDUE,
                   'Relance impossible : adresse e-mail du client à corriger',
                   body=f'Facture {facture.reference}', company=facture.company)
        return
    cible = today + timedelta(days=1)
    try:
        from apps.notifications.calendar_utils import prochain_jour_ouvre
        cible = prochain_jour_ouvre(cible, facture.company)
    except Exception:  # noqa: BLE001 — calendrier absent → date brute (D-ENF22-BLE001)
        logger.warning("scheduled._reporter_relance : erreur ignorée (mode dégradé)", exc_info=True)
    facture.prochaine_relance = cible
    facture.save(update_fields=['prochaine_relance'])


@shared_task(name='ventes.relance_reminders')
def relance_reminders():
    """Envoie les relances programmées arrivées à échéance (date Casablanca).

    ERR36 — séquence de relance multi-niveaux NON destructive. Pour chaque
    facture impayée non exclue dont ``prochaine_relance`` est atteinte, on
    envoie le PROCHAIN niveau non encore relancé (et non le plus dur d'emblée),
    on consigne une RelanceLog, puis on AVANCE ``prochaine_relance`` à la date
    d'échéance du niveau suivant (au lieu de la nullifier) — la séquence
    progresse donc niveau par niveau au lieu de ne tirer qu'une fois. Quand le
    dernier niveau a été envoyé (ou s'il n'existe aucun niveau), on efface la
    date pour stopper proprement. Renvoie le nombre de relances déclenchées.

    XFAC5 — avant tout envoi, expire les promesses de paiement dépassées
    (``_check_promesses_expirees``), puis SAUTE toute facture dont
    ``exclu_relances_jusquau`` est encore dans le futur (promesse active en
    cours) : la relance reste suspendue jusqu'à la date promise ou la rupture
    de la promesse."""
    from datetime import timedelta
    from .models import Facture, FollowupLevel, RelanceLog
    from .email_service import send_relance_email

    today = casablanca_today()
    _check_promesses_expirees(today)
    sent = 0
    sans_envoi = _email_sans_envoi()  # AMSG29 — lu une fois par passage
    clients_manuels = _clients_manuels()
    # AUD131 — MÊME liste de statuts que la vue `relancer` et que la liste des
    # impayés : un seul propriétaire de la définition (`recouvrement`).
    from .recouvrement import STATUTS_NON_RELANCABLES, facture_relancable

    # AFAC43 — sociétés suspendues ignorées (SCA19).
    from authentication.selectors import active_company_ids
    factures = hors_societes_essai(Facture.objects).filter(
        prochaine_relance__lte=today, exclu_relances=False,
        company_id__in=active_company_ids(),
    ).exclude(
        statut__in=STATUTS_NON_RELANCABLES,
    ).exclude(
        exclu_relances_jusquau__gte=today,
    ).select_related('client', 'company').prefetch_related(
        *RELATIONS_MONTANT_DU)

    from .recouvrement import ensure_default_followup_levels
    from apps.parametres.selectors import envoi_client_coupe
    societes_pourvues, societes_coupees = set(), set()

    for facture in factures:
        if (facture.company_id, facture.client_id) in clients_manuels:
            continue  # ZFAC8 / AFAC47 — client MANUEL de SA société
        # AUD131 — le prédicat partagé remplace le court-circuit local
        # `montant_du <= 0` (le filtre de statut est déjà appliqué en SQL).
        if not facture_relancable(facture)[0]:
            if getattr(facture, 'contestee_le', None):
                continue  # AARG60 — suspendue : la cadence reprend à la levée
            facture.prochaine_relance = None
            facture.save(update_fields=['prochaine_relance'])
            continue
        # Fondateur 05/10/2026 — les 3 niveaux par défaut existent toujours :
        # une société qui n'en a aucun les reçoit (une fois par passage).
        if facture.company_id not in societes_pourvues:
            ensure_default_followup_levels(facture.company)
            societes_pourvues.add(facture.company_id)
            if envoi_client_coupe(facture.company, 'facture_impayee'):
                societes_coupees.add(facture.company_id)
        # AFAC46 — UN tri des niveaux (``ordre``, ``delai_jours``), partagé
        # avec l'aperçu, la liste et les relances manuelles.
        from .domain.recouvrement import niveaux_cadence, prochain_niveau
        levels = niveaux_cadence(facture.company)
        if not levels:
            if sans_envoi or facture.company_id in societes_coupees:  # TP-53
                continue  # AMSG29 — rien ne partirait : niveau intact
            # Aucun niveau configuré : envoi générique unique, puis stop.
            log = send_relance_email(
                facture, niveau_nom='', message='', user=None,
                attach_pdf=True)  # AARG58 — comme la relance manuelle
            if not _email_parti(log):  # AFAC45 — retenté, jamais consommé
                _reporter_relance(facture, today)
                continue
            RelanceLog.objects.create(
                company=facture.company, facture=facture, niveau=None,
                niveau_nom='', note='Relance automatique programmée (email).')
            facture.prochaine_relance = None
            facture.save(update_fields=['prochaine_relance'])
            sent += 1
            continue

        # AFAC46 — niveau courant = LE prochain niveau du journal EFFECTIF
        # (tous canaux et auteurs : une relance manuelle niveau 3 n'est plus
        # suivie d'un « Rappel courtois » niveau 1). Tous partis → séquence
        # terminée, rien n'est envoyé.
        niveau, deja_tous = prochain_niveau(facture, levels)
        if deja_tous:
            facture.prochaine_relance = None
            facture.save(update_fields=['prochaine_relance'])
            continue
        idx = levels.index(niveau)
        if niveau.canal == FollowupLevel.Canal.EMAIL and (
                facture.company_id in societes_coupees):
            continue  # TP-53 — coupé : niveau et date gardés, rien consommé
        if sans_envoi and niveau.canal == FollowupLevel.Canal.EMAIL:
            continue  # AMSG29 — e-mail qui ne partirait pas : rien consommé

        # XFAC8 — route selon le canal configuré sur CE niveau (email par
        # défaut = comportement historique inchangé).
        dispatch = _dispatch_relance_canal(
            facture, niveau, 'Relance automatique programmée (email).',
            user=None)
        if not dispatch.get('envoye', True):
            # AFAC45 — e-mail non parti : aucun RelanceLog, niveau conservé,
            # l'EmailLog en échec reste visible sur la facture.
            _reporter_relance(facture, today)
            continue
        RelanceLog.objects.create(
            company=facture.company, facture=facture, niveau=niveau.ordre,
            niveau_nom=niveau.nom,
            note='Relance automatique programmée (email).',
            canal=dispatch['canal'],
            courrier_pdf_key=dispatch['courrier_pdf_key'])

        # Avance vers le niveau suivant : prochaine_relance = aujourd'hui +
        # (délai du niveau suivant − délai du niveau courant). Dernier niveau
        # atteint → on efface la date (séquence terminée).
        # DC19 — la date de relance est reportée au prochain JOUR OUVRÉ de la
        # société (week-end/férié → jour ouvré suivant) via le référentiel
        # calendrier partagé : on ne relance jamais un client un jour non ouvré.
        next_idx = idx + 1
        if next_idx < len(levels):
            gap = max(levels[next_idx].delai_jours - niveau.delai_jours, 1)
            cible = today + timedelta(days=gap)
            try:
                from apps.notifications.calendar_utils import prochain_jour_ouvre
                cible = prochain_jour_ouvre(cible, facture.company)
            except Exception:  # noqa: BLE001 — calendrier absent → date brute (D-ENF22-BLE001)
                logger.warning("scheduled.relance_reminders : erreur ignorée (mode dégradé)", exc_info=True)
            facture.prochaine_relance = cible
        else:
            facture.prochaine_relance = None
        facture.save(update_fields=['prochaine_relance'])
        sent += 1

    logger.info('relance_reminders: %s relance(s) envoyée(s)', sent)
    return sent


@shared_task(name='crm.appointment_reminders')
def appointment_reminders():
    """QJ20 — Envoie les rappels de visites planifiées arrivant dans l'heure.

    Délègue toute la logique à ``crm.services.send_due_appointment_reminders``
    pour que la logique métier reste testable sans Celery. RAMADAN-AWARE :
    les rappels pendant la plage 18h–21h Casablanca sont différés si le drapeau
    est actif sur la société (voir ``crm.services.dispatch_appointment_reminder``).
    Idempotent : safe à ré-exécuter. Ne touche JAMAIS au statut du Lead ou du
    Devis (rule #4). Renvoie le nombre de rappels envoyés.
    """
    from apps.crm.services import send_due_appointment_reminders
    count = send_due_appointment_reminders()
    logger.info('appointment_reminders: %d rappel(s) envoyé(s)', count)
    return count


@shared_task(name='ventes.expire_stale_devis')
def expire_stale_devis():
    """QJ5 — Expiration automatique des devis dépassés + hygiène du funnel CRM.

    Bascule ``envoye → expire`` pour tout devis dont la date de validité effective
    est dépassée (via ``services.expire_stale_devis``, même logique que
    l'indicateur à la volée — cohérence garantie). Avance ensuite l'étape funnel
    du lead lié : QUOTE_SENT → FOLLOW_UP, puis FOLLOW_UP → COLD si inactif
    depuis 30 jours. Ne touche JAMAIS un devis ``accepte`` / ``refuse`` (rule #4),
    ne recule JAMAIS un lead déjà plus avancé (SIGNED), ignore les leads perdus.
    Idempotent et safe à ré-exécuter.
    """
    from .services import expire_stale_devis as _expire
    result = _expire()
    logger.info(
        'expire_stale_devis: %d expiré(s), %d → FOLLOW_UP, %d → COLD',
        result['expired'], result['funnel_followup'], result['funnel_cold'])
    return result


#: Lot 7 (G3) — sous la limite de 540 s, avec la marge d'un paquet de 50 devis.
DUREE_DU_RANGEMENT_S = 420


@shared_task(name='ventes.ranger_totaux_affiches', soft_time_limit=540, time_limit=600)  # ACEL2
def ranger_totaux_affiches_planifie():
    """ADEV162 — toutes les 10 min : le total affiché rangé des devis en jeu
    dont l'empreinte a bougé (``domain.etudes.ranger_totaux_affiches``,
    l'écrivain unique ; deux colonnes de cache, jamais un statut). Société
    par société, les seules sociétés actives (AUD415/SCA19) : un tenant
    suspendu ou en fermeture n'est plus balayé. Le passage s'arrête de lui-même
    avant la limite de la tâche et garde ce qu'il a rangé (lot 7, G3)."""
    import time

    from authentication.selectors import active_companies
    from .domain.etudes import ranger_totaux_affiches
    from .models import Devis
    ranges, echeance = 0, time.monotonic() + DUREE_DU_RANGEMENT_S
    for company in active_companies():  # AUD415/SCA19 — pas les suspendus
        ranges += ranger_totaux_affiches(
            Devis.objects.filter(company=company, is_active=True), echeance=echeance)
    return ranges


@shared_task(name='ventes.devis_followup_nudges')
def devis_followup_nudges():
    """QJ4 — Relance automatique cadencée des devis envoyés toujours en attente.

    Délègue toute la logique à ``services.send_devis_followup_nudges`` pour que
    la logique métier reste testable sans Celery. Renvoie le nombre de nudges
    déclenchés.

    Idempotent : safe à ré-exécuter. Ne touche JAMAIS au statut du Devis
    (RULE #4). Toute la logique de temps raisonne en Africa/Casablanca.
    """
    from .services import send_devis_followup_nudges
    count = send_devis_followup_nudges()
    logger.info('devis_followup_nudges: %d nudge(s) déclenchés', count)
    return count


# XFAC7 — marqueur dédié du rappel de courtoisie pré-échéance, pour
# distinguer son log d'un email de relance classique (idempotence par jour).
PRE_ECHEANCE_MARKER = 'pre_echeance'


@shared_task(name='ventes.pre_echeance_reminders')
def pre_echeance_reminders():
    """XFAC7 — rappel de courtoisie J-N AVANT échéance (jamais après).

    Pour chaque facture ÉMISE (jamais payée/annulée/exclue) dont l'échéance
    tombe dans la fenêtre ]aujourd'hui, aujourd'hui + N] (ASOC85 : un beat
    raté ou un délai < N n'empêche plus le rappel ; N = ``CompanyProfile.
    rappel_pre_echeance_jours`` de la société, défaut 5, 0 = désactivé), envoie l'email de
    courtoisie (clé ``EmailTemplate`` ``pre_echeance``, NO-OP réseau sans clé
    d'envoi) avec le lien de paiement FG53 si disponible, et consigne dans
    ``EmailLog``. Idempotent : un log dédié (``reference`` suffixée du
    marqueur) empêche un second envoi pour la même facture. Renvoie le
    nombre de rappels envoyés."""
    from .models import EmailLog, Facture
    from .email_service import send_pre_echeance_email
    from apps.parametres.models_company import CompanyProfile

    today = casablanca_today()
    sent = 0
    if _email_sans_envoi():  # AMSG29 — aucun rappel ne partirait
        return sent
    # AFAC43 — sociétés suspendues ignorées (SCA19). AMSG32 — mêmes
    # exclusions que la relance : promesse active, client MANUEL, contestée.
    from authentication.selectors import active_company_ids
    from .recouvrement import facture_relancable
    candidates = hors_societes_essai(Facture.objects).filter(
        statut=Facture.Statut.EMISE, exclu_relances=False,
        date_echeance__isnull=False,
        company_id__in=active_company_ids(),
    ).exclude(
        exclu_relances_jusquau__gte=today,
    ).select_related('client', 'company').prefetch_related(
        *RELATIONS_MONTANT_DU)
    clients_manuels = _clients_manuels()
    from apps.notifications.calendar_utils import feries_entre
    profiles_cache, veilles = {}, {}
    for facture in candidates:
        if (facture.company_id, facture.client_id) in clients_manuels:
            continue
        # CIQ214 (exigible seulement) + AARG22 (contestée) : LE prédicat.
        if not facture_relancable(facture)[0]:
            continue
        company_id = facture.company_id
        if company_id not in profiles_cache:
            profiles_cache[company_id] = CompanyProfile.lire(
                company=facture.company)
        profile = profiles_cache[company_id]
        n = getattr(profile, 'rappel_pre_echeance_jours', 5) or 0
        if n <= 0:
            continue
        if company_id not in veilles:
            # AMSG88 — beat du lundi au vendredi (AMSG43) : la fenêtre court
            # jusqu'à la veille du prochain passage + N (le vendredi couvre le
            # week-end) ; AMSG101 — un férié de la société (Holiday) n'envoie
            # rien et allonge la borne comme un jour de week-end.
            feries = set(feries_entre(facture.company, today, today + timedelta(days=31)))
            veille = today
            while (veille + timedelta(days=1)).weekday() >= 5 or veille + timedelta(days=1) in feries:
                veille += timedelta(days=1)
            veilles[company_id] = None if today in feries else veille
        veille = veilles[company_id]
        if veille is None or not (
                today < facture.date_echeance <= veille + timedelta(days=n)):
            continue
        # Idempotence : un seul rappel par facture (le marqueur reste tant
        # que la facture n'a qu'une échéance figée — pas de doublon possible
        # même si le job tourne plusieurs fois le même jour).
        # AFAC45 — seul un rappel réellement PARTI compte : un échec est
        # retenté au passage suivant.
        deja_envoye = EmailLog.objects.filter(
            facture=facture, reference__endswith=f'::{PRE_ECHEANCE_MARKER}',
            statut=EmailLog.Statut.ENVOYE,
        ).exists()
        if deja_envoye:
            continue
        log = send_pre_echeance_email(facture, user=None)
        # Marque le log avec le suffixe dédié (idempotence future) sans
        # perdre la référence facture d'origine.
        log.reference = f'{(facture.reference or "")[:70]}::' \
            f'{PRE_ECHEANCE_MARKER}'
        log.save(update_fields=['reference'])
        if _email_parti(log):
            sent += 1

    logger.info('pre_echeance_reminders: %s rappel(s) envoyé(s)', sent)
    return sent


# XFAC25 — marqueur dédié du relevé mensuel automatique, pour l'idempotence
# (un seul envoi par client et par mois, jamais deux).
RELEVE_MENSUEL_MARKER = 'releve_mensuel'


@shared_task(name='ventes.releve_mensuel_reminders')
def releve_mensuel_reminders():
    """XFAC25 — envoi programmé (mensuel, 1er du mois) du relevé de compte.

    Pour chaque client opt-in (``releve_mensuel_auto=True``) AVEC email ET
    encours (montant dû total sur ses factures ouvertes) non nul, envoie le
    relevé PDF existant (``recouvrement._releve_data`` /
    ``email_service.send_releve_email``) et consigne un ``EmailLog``.
    Idempotent : un log dédié (``reference`` suffixée du marqueur + mois
    YYYYMM) empêche un second envoi le même mois même si le job tourne
    plusieurs fois. Solde nul / opt-out / sans email → rien n'est tenté ni
    consigné. Renvoie le nombre de relevés envoyés."""
    from decimal import Decimal
    from .models import EmailLog
    from .email_service import send_releve_email
    from .recouvrement import _releve_data
    from apps.crm.selectors import client_base_qs

    today = casablanca_today()
    mois = today.strftime('%Y%m')
    marker = f'{RELEVE_MENSUEL_MARKER}-{mois}'
    sent = 0
    if _email_sans_envoi():  # AMSG29 — aucun relevé ne partirait
        return sent

    # AFAC43 — sociétés suspendues ignorées (SCA19).
    from authentication.selectors import active_company_ids
    clients = client_base_qs().filter(
        releve_mensuel_auto=True,
        company_id__in=active_company_ids(),
    ).exclude(email__isnull=True).exclude(email='')

    from apps.notifications.calendar_utils import feries_entre
    from apps.parametres.selectors import envoi_client_coupe
    feries = {}  # AMSG101 — jour férié de la société : aucun relevé (rattrapé)
    for client in clients:
        if client.company_id not in feries:
            feries[client.company_id] = bool(
                feries_entre(client.company, today, today)
                or envoi_client_coupe(client.company, 'releve_mensuel'))  # TP-48
        if feries[client.company_id]:
            continue
        # Idempotence : un seul envoi par client et par mois.
        # AFAC45 — seul un relevé réellement PARTI compte (échec retenté).
        deja_envoye = EmailLog.objects.filter(
            client=client, reference=marker, statut=EmailLog.Statut.ENVOYE,
        ).exists()
        if deja_envoye:
            continue
        data = _releve_data(client, user=None)
        try:
            solde_du = Decimal(data['totaux']['du'])
        except Exception:  # noqa: BLE001 — repli prudent si format inattendu (D-ENF22-BLE001)
            logger.warning("scheduled.releve_mensuel_reminders : erreur ignorée (mode dégradé)", exc_info=True)
            solde_du = Decimal('0')
        if solde_du <= 0:
            continue
        log = send_releve_email(client, data, user=None)
        if log is None:
            continue
        log.reference = f'{marker}'[:80]
        log.save(update_fields=['reference'])
        if _email_parti(log):
            sent += 1

    logger.info('releve_mensuel_reminders: %s relevé(s) envoyé(s)', sent)
    return sent


@shared_task(name='ventes.devis_a_facturer_reminder')
def devis_a_facturer_reminder(jours=7):
    """ZFAC12 — rappel de courtoisie pré-échéance côté DEVIS accepté non
    facturé (backlog à facturer). Pour chaque ``Devis`` ``accepte`` sans
    ``Facture`` liée depuis > ``jours`` jours (défaut 7, réglable), pose une
    entrée SYSTÈME dans son chatter (``DevisActivity``) — NO-OP d'envoi,
    comme les autres rappels (aucun email/SMS). Un devis déjà facturé est
    ignoré. Idempotent : une seule entrée par devis et par acceptation, quel
    que soit le nombre de passages du job. Renvoie le nombre de rappels posés."""
    from . import activity
    from .selectors import devis_a_facturer
    from authentication.selectors import active_companies

    total = 0
    for company in active_companies():  # AUD415/SCA19 — pas les suspendus
        candidats = devis_a_facturer(company, jours=jours)
        for devis in candidats:
            jours_ecoules = (casablanca_today() - devis.date_acceptation).days
            note = activity.log_devis_a_facturer_reminder(devis, jours_ecoules)
            if note is not None:
                total += 1

    logger.info('devis_a_facturer_reminder: %s rappel(s) posé(s)', total)
    return total


@shared_task(name='ventes.poll_inbound_mailboxes')
def poll_inbound_mailboxes():
    """QX36 — interroge la boîte email entrante de chaque société et dispatche
    aux handlers du bus ``core.email_intake`` (SAV email→ticket, ventes
    réponse→devis). Sans boîte configurée par société, ``poll_mailbox`` est un
    no-op propre (aucune connexion réseau) — donc cette tâche est sûre à
    planifier même quand aucune boîte n'est câblée.

    Multi-tenant : la société est imposée société par société (jamais du corps
    d'une requête). Best-effort par société : un échec n'arrête pas les autres.
    Renvoie le total {fetched, handled}."""
    from core.email_intake import poll_mailbox
    from authentication.selectors import active_companies

    fetched = handled = 0
    for company in active_companies():  # AUD415/SCA19 — pas les suspendus
        try:
            res = poll_mailbox(company)
            fetched += int(res.get('fetched', 0) or 0)
            handled += int(res.get('handled', 0) or 0)
        except Exception:  # noqa: BLE001 — best-effort par société (D-ENF22-BLE001)
            logger.warning('ventes.poll_inbound_mailboxes: échec société %s',
                           getattr(company, 'pk', '?'), exc_info=True)
    logger.info('ventes.poll_inbound_mailboxes: %d relevé(s), %d dispatché(s)',
                fetched, handled)
    return {'fetched': fetched, 'handled': handled}


#: CAD137 — nombre de VISITES DISTINCTES au-delà duquel « le client hésite,
#: appelez » se déclenche. Nommé plutôt qu'écrit en dur : le seuil et le
#: libellé de l'alerte (« rouverte 3 fois ») doivent dire la même chose.
_REOUVERTURES_ALERTE = 3


@shared_task(name='ventes.engagement_followup_engine')
def engagement_followup_engine():
    """QX30be — relance déclenchée par le COMPORTEMENT (pas le calendrier).

    Trois déclencheurs, dérivés des données déjà enregistrées (ShareLink
    first_viewed_at/view_count + proposition ENVOYÉE) :
      * ``not_opened_24h`` — devis envoyé, lien JAMAIS ouvert depuis > 24 h ;
      * ``opened_not_signed_48h`` — ouvert mais non signé depuis > 48 h de la
        1ʳᵉ ouverture (46 % des signataires signent < 48 h de l'ouverture) ;
      * ``reopened_3x`` — rouvert ≥ 3 fois (les propositions perdantes sont
        vues 3,5× — « hésite, appelez maintenant »).

    Chaque déclencheur pose une Notification au vendeur, UNE SEULE FOIS par lien
    (idempotence via ``ShareLink.engagement_triggers_fired``). RULE #4 : ne
    touche jamais au statut. Renvoie le nombre de notifications posées."""
    from django.utils import timezone
    from apps.ventes.models import Devis, ShareLink
    from authentication.selectors import active_companies

    now = timezone.now()
    posted = 0

    from .selectors import devis_en_jeu

    # ADEV45 — le lien d'une V1 remplacée par sa révision ne déclenche
    # jamais de relance : seule la version EN JEU est candidate.
    links = (ShareLink.objects
             .filter(company__in=active_companies(),  # ENF15 — pas les suspendus
                     devis__isnull=False,
                     devis__statut=Devis.Statut.ENVOYE,
                     devis__in=devis_en_jeu(Devis.objects.all()),
                     # ACRM11 — explicite : jamais un signal sur une V1
                     # remplacée (même règle que ``devis_en_jeu``).
                     devis__is_active=True,
                     expires_at__gt=now)
             .select_related('devis', 'devis__created_by', 'company'))

    for link in links:
        devis = link.devis
        if getattr(devis, 'created_by', None) is None:
            continue
        from .domain.recouvrement import _lead_ecarte
        if _lead_ecarte(devis):
            continue  # ASUP42 — lead opposé, perdu ou archivé : lien sauté
        # ASOC90 — vendeur inactif ⇒ responsable actif du lead, sinon managers.
        from apps.notifications.services import destinataire_actif
        vendeur = destinataire_actif(devis.created_by, lead=devis.lead)
        # CAD138 — les déclencheurs sont désormais DATÉS (forme dict), pour
        # qu'ils puissent se périmer côté panier. L'idempotence ne change
        # pas : un déclencheur déjà allumé ne re-notifie jamais.
        from .selectors import dates_declencheurs, marquer_declencheur
        fired = set(dates_declencheurs(link))
        to_fire = []

        sent_at = getattr(devis, 'date_envoi', None)
        if (link.view_count == 0 and 'not_opened_24h' not in fired
                and sent_at is not None
                and (now - sent_at).total_seconds() >= 24 * 3600):
            to_fire.append(('not_opened_24h',
                            'Proposition non ouverte depuis 24 h'))
        if (link.first_viewed_at is not None
                and 'opened_not_signed_48h' not in fired
                and (now - link.first_viewed_at).total_seconds() >= 48 * 3600):
            to_fire.append(('opened_not_signed_48h',
                            'Ouverte mais non signée depuis 48 h — appelez'))
        # CAD137 — « rouverte 3 fois » se déclenchait sur UNE seule visite :
        # le compteur montait à chaque GET (page, PDF public, document
        # tokenisé), et lire sa page puis télécharger le PDF puis recharger
        # suffisait. Depuis CAD137, ``view_count`` compte des VISITES
        # DISTINCTES — la fenêtre de sessionisation de 15 minutes qui
        # protégeait déjà la notification s'applique au compteur
        # (``public_views._stamp_view``). Le seuil, lui, ne bouge pas : ce
        # sont bien trois RETOURS du client.
        if (link.view_count >= _REOUVERTURES_ALERTE
                and 'reopened_3x' not in fired):
            to_fire.append(('reopened_3x',
                            'Rouverte 3 fois — le client hésite, appelez'))

        for key, label in to_fire:
            _post_engagement_notification(devis, vendeur, key, label)
            if key == 'reopened_3x':
                # CAD130 — la cadence BOUGE : une touche « Proposition
                # rouverte — appeler » dans la file du CRM, pas seulement une
                # cloche. Une fois par lien (même idempotence que la
                # notification), et le CRM décide seul de ses gardes.
                _poser_touche_signal_reouverture(devis)
            # CAD138 — la date d'allumage est écrite AVEC la clé : c'est elle
            # qui fait courir la péremption du panier.
            marquer_declencheur(link, key, quand=now)
            fired.add(key)
            posted += 1
        if to_fire:
            link.save(update_fields=['engagement_triggers_fired'])

    logger.info('ventes.engagement_followup_engine: %d notification(s)', posted)
    return posted


def _poser_touche_signal_reouverture(devis):
    """CAD130 — « rouverte 3 fois » pose UNE touche d'appel dans la file du
    lead, par la porte d'écriture du CRM (``apps.crm.services``, frontière M3 :
    jamais ses modèles). La société est celle du DEVIS. Best-effort : la
    notification est déjà partie, une touche non posée ne casse rien."""
    lead_id = getattr(devis, 'lead_id', None)
    if not lead_id:
        return None
    try:
        from apps.crm.services import (
            SIGNAL_PROPOSITION_ROUVERTE, poser_touche_signal_du_lead_id)
        return poser_touche_signal_du_lead_id(
            lead_id, SIGNAL_PROPOSITION_ROUVERTE, company=devis.company)
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('CAD130: touche signal échec devis %s : %s',
                       getattr(devis, 'reference', '?'), exc)
        return None


def _post_engagement_notification(devis, vendeur, key, label):
    """QX30be — pose une Notification d'engagement (best-effort, in-lane)."""
    try:
        from apps.notifications.sweeps import _notify_user_or_managers
        from apps.notifications.types_evenements import EventType
        from apps.ventes.utils.client_links import proposition_url
        from apps.ventes.models import ShareLink
        try:
            token = ShareLink.for_devis(devis).token
            url = proposition_url(token)
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("scheduled._post_engagement_notification : erreur ignorée (mode dégradé)", exc_info=True)
            url = ''
        _notify_user_or_managers(
            vendeur, devis.company, EventType.DEVIS_NUDGE_DUE,
            f'{label} — devis {devis.reference}',
            (f'Déclencheur d\'engagement : {key}. '
             f'Proposition : {url or "—"}'),
            link=f'/ventes/devis?devis={devis.id}')
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('QX30: notification engagement échec devis %s : %s',
                       getattr(devis, 'reference', '?'), exc)
