"""XFSM6 — Rappel client J-1 automatique avec lien de confirmation.

Tâche Celery Beat quotidienne (patron G9/FG1) : pour chaque intervention
planifiée DEMAIN (heure Africa/Casablanca) non confirmée (``rdv_confirme``
False — FG78), génère un brouillon WhatsApp (``wa.me``, jamais d'envoi
automatique — cohérent avec la politique manuel-first existante) pour le
responsable ET envoie un email (Brevo, key-gated, NO-OP sans clé) au client.

Le modèle de message vit dans ``apps.parametres`` (app foundation, exempte de
la règle cross-app selectors/services — cf. CLAUDE.md), clé ``rappel_rdv``
(FR + darija). AMSG76 — idempotent par marqueur : le sweep ne pose que
``rappel_j1_traite_le`` (e-mail parti ou brouillon remis en tâche), si bien
qu'un balayage rejoué le même jour (worker tué, acks tardifs) ne renvoie rien ;
l'état du RDV ne change que par ``confirmer-rdv`` (FG78).
"""
import logging

from celery import shared_task
from celery.exceptions import SoftTimeLimitExceeded

from core.societes_essai import hors_societes_essai

logger = logging.getLogger(__name__)

CASABLANCA_TZ = 'Africa/Casablanca'


def casablanca_today():
    """Date « aujourd'hui » au fuseau Africa/Casablanca (jamais UTC)."""
    from django.utils import timezone
    try:
        from zoneinfo import ZoneInfo
        return timezone.now().astimezone(ZoneInfo(CASABLANCA_TZ)).date()
    except Exception:  # pragma: no cover - zoneinfo absent (très improbable)
        logger.warning("casablanca today : échec ignoré, comportement dégradé", exc_info=True)
        return timezone.localdate()


def _rendre_rappel(interv, tpl, client):
    """APAR62 — rendu du texte de rappel J-1 destiné au CLIENT. Aucun lien de
    confirmation n'existe (le lien de confirmation de RDV n'est pas construit) :
    la PHRASE qui porte ``{lien}`` est omise (règle d'omission de phrase du
    moteur de relances), au lieu de laisser « Merci de confirmer : » orphelin
    ou une accolade."""
    import re

    from apps.ventes.utils.whatsapp import render_message_template

    installation = interv.installation
    nom_client = ''
    if client is not None:
        nom_client = f"{getattr(client, 'prenom', '') or ''} {client.nom}".strip()
    lien = ''
    if not lien:
        # AMSG67 — découpe aussi sur « ؟ », « ؛ » et les retours à la ligne :
        # seul le segment portant ``{lien}`` part, les autres gardent leur
        # séparateur (un texte arabe ou en lignes n'est plus vidé en entier).
        morceaux = re.split(r'((?<=[.!?؟؛])\s+|\s*\n\s*)', tpl.strip())
        garde = ''
        for i in range(0, len(morceaux), 2):
            if '{lien}' not in morceaux[i]:
                garde += (morceaux[i - 1] if garde else '') + morceaux[i]
        tpl = garde
    return render_message_template(tpl, {
        'civilite': '', 'nom': nom_client,
        'reference': installation.reference or installation.id,
        'lien': lien,
    })


def _corps_rappel_client(interv):
    """AMSG56 — ``(client, corps)`` du rappel J-1 dans la langue du client."""
    from apps.parametres.i18n_resolver import resolve_langue_sortie
    from apps.parametres.models import MessageTemplate

    client = getattr(interv.installation, 'client', None)
    if client is None:
        return None, ''
    tpl = MessageTemplate.get_corps(interv.company, 'rappel_rdv', resolve_langue_sortie(
        client=client, company=interv.company))  # ASOC83 — langue du client
    return client, _rendre_rappel(interv, tpl, client)


def _wa_draft_for_intervention(interv):
    """Brouillon WhatsApp ``wa.me`` du rappel J-1, RÉDIGÉ POUR LE CLIENT et donc
    adressé au téléphone du CLIENT (APAR62 — il partait au technicien
    responsable), réutilisant le patron ``apps.ventes.utils.whatsapp``
    (normalisation téléphone). Renvoie l'URL, ou None si le client n'a aucun
    numéro exploitable."""
    from apps.ventes.utils.whatsapp import build_wa_url

    client, corps = _corps_rappel_client(interv)
    phone = getattr(client, 'telephone', None) if client is not None else None
    if not phone:
        return None
    if not corps.strip():  # AMSG67 — rappel vide : aucun brouillon
        logger.info('AMSG67 : rappel vide, aucun brouillon (intervention %s)',
                    interv.id)
        return None
    return build_wa_url(phone, corps)


def _remettre_brouillon_whatsapp(interv, url):
    """AMSG56 — l'e-mail n'est pas parti : le brouillon WhatsApp devient une
    tâche « Envoyer ce WhatsApp » sur l'intervention (patron APAR25), au lieu
    d'être compté puis jeté. Rend True si la tâche est créée."""
    from apps.automation.actions import RESUME_TACHE_WHATSAPP, _creer_tache

    from .livraison_client_notify import assigne_tache_chantier
    _client, corps = _corps_rappel_client(interv)
    try:
        assigne_tache_chantier(_creer_tache(  # AMSG96 — visible dans « Mes activités »
            interv, interv.company, None, RESUME_TACHE_WHATSAPP,
            f'{corps}\n\n{url}' if corps else url), interv.installation)
        return True
    except Exception:  # noqa: BLE001 — le balayage continue (journalisé)
        logger.warning('AMSG56 : tâche WhatsApp non créée (intervention %s)',
                       interv.id, exc_info=True)
        return False


def _envoyer_email_client(interv):
    """Email de rappel J-1 au client. AMSG56 — rend le NOMBRE d'e-mails
    réellement remis (0 ou 1) : 0 sans e-mail client, sans envoi opérationnel
    (``is_email_configured`` — backend console de la prod) ou sur échec ;
    jamais d'exception propagée."""
    from django.core.mail import send_mail
    from django.conf import settings
    from apps.notifications.services import _is_email_configured

    client, corps = _corps_rappel_client(interv)
    if client is None or not getattr(client, 'email', None):
        return 0
    if not _is_email_configured():
        return 0
    if not corps.strip():  # AMSG67 — jamais un e-mail au corps vide
        logger.info('AMSG67 : rappel vide, aucun e-mail (intervention %s)',
                    interv.id)
        return 0
    from apps.parametres.i18n_resolver import resolve_langue_sortie
    from apps.parametres.models_email import EmailTemplate
    try:
        sujet = EmailTemplate.render(  # AMSG66 — sujet éditable et traduit
            interv.company, 'rappel_rdv', resolve_langue_sortie(
                client=client, company=interv.company), civilite='',
            nom=f"{getattr(client, 'prenom', '') or ''} {client.nom}".strip(),
            reference=interv.installation.reference
            or interv.installation.id)['sujet']
        return send_mail(
            subject=sujet,
            message=corps,
            from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', '')
            or 'noreply@erp.local',
            recipient_list=[client.email],
            fail_silently=False) or 0
    except Exception as exc:  # noqa: BLE001 — journalisé, compté 0
        logger.warning('XFSM6 : envoi email rappel RDV échoué : %s', exc)
        return 0


def _rappel_deja_traite_aujourdhui(interv):
    """AMSG76 — vrai si le rappel J-1 a déjà été traité AUJOURD'HUI
    (balayage rejoué : worker tué, acks tardifs). Un marqueur d'un jour passé
    (RDV replanifié depuis) ne bloque pas le nouveau rappel."""
    from django.utils import timezone
    traite = getattr(interv, 'rappel_j1_traite_le', None)
    return (traite is not None
            and timezone.localtime(traite).date() >= casablanca_today())


def _marquer_rappel_traite(interv):
    """AMSG76 — pose atomique du marqueur (``update()``, sans ``save``)."""
    from django.utils import timezone
    from .models import Intervention
    Intervention.objects.filter(pk=interv.pk).update(
        rappel_j1_traite_le=timezone.now())


def _jours_cibles(company, aujourdhui):
    """AMSG72 (D-AMSG-1) — poses rappelées par le balayage d'``aujourdhui`` : aucune un jour non ouvré ; sinon
    du lendemain au jour ouvré suivant inclus (vendredi → samedi, dimanche et lundi)."""
    from datetime import timedelta
    from apps.notifications.calendar_utils import is_jour_ouvre, prochain_jour_ouvre
    if not is_jour_ouvre(aujourdhui, company):
        return []
    demain = aujourdhui + timedelta(days=1)
    return [demain + timedelta(days=i) for i in range((prochain_jour_ouvre(demain, company) - demain).days + 1)]


@shared_task(name='installations.rappel_rdv_j1')
def rappel_rdv_j1(company_id=None, jours_cibles=None):
    """XFSM6 — sweep quotidien : cible les interventions planifiées DEMAIN
    (AMSG72 : jusqu'au jour ouvré suivant, un jour ouvré, dans la fenêtre des
    messages de la société — sinon reprise à son ouverture) non confirmées (``rdv_confirme=False``), génère
    le brouillon WhatsApp responsable + envoie l'email client. Ne pose que le
    marqueur ``rappel_j1_traite_le`` (AMSG76 — jamais deux rappels le même
    jour ; le brouillon WhatsApp n'est jamais auto-envoyé). Client opposé au
    contact : ni e-mail ni brouillon, une ligne au fil du chantier. Renvoie un
    compte {cibles, wa_generes, emails_envoyes} pour observabilité/tests."""
    from datetime import timedelta
    from django.conf import settings
    from django.utils import timezone
    from authentication.selectors import active_companies
    from apps.crm.selectors import partager_oppositions
    from apps.notifications.selectors import fenetre_notifications
    from apps.parametres.selectors import envoi_client_coupe
    from .models import Intervention
    from .whatsapp_client import (
        CODE_CLIENT_OPPOSE, refus_de_contact, tracer_non_envoye)

    aujourdhui = casablanca_today()
    demain = aujourdhui + timedelta(days=1)

    cibles = 0
    wa_generes = 0
    emails_envoyes = 0
    traces = set()  # une seule trace par chantier et par balayage
    societes = hors_societes_essai(active_companies(), 'slug')  # ACHT51 — ni suspendus ni sociétés d'essai
    for company in (societes if company_id is None else societes.filter(pk=company_id)):
        if envoi_client_coupe(company, 'rappel_rendez_vous'):
            continue  # TP-50 — coupé : ni e-mail, ni brouillon, ni marqueur
        jours = jours_cibles  # AMSG72 — reprise à l'ouverture : jours figés par le balayage
        if jours is None:
            jours = _jours_cibles(company, aujourdhui)
            if not jours:  # jour non ouvré : rien
                continue
        fenetre = fenetre_notifications(company)  # AMSG106 — la reprise relit aussi la fenêtre
        if not fenetre.ouverte:  # 07:45 : reprise à l'ouverture (08:30 par défaut)
            if timezone.localdate(fenetre.prochaine_ouverture) == timezone.localdate():
                rappel_rdv_j1.apply_async(kwargs={  # AMSG98 : jamais au-delà du délai du broker
                    'company_id': company.pk, 'jours_cibles': [str(j) for j in jours]},
                    eta=min(fenetre.prochaine_ouverture, timezone.now() + timedelta(
                        seconds=settings.CELERY_BROKER_TRANSPORT_OPTIONS['visibility_timeout'] - 600)))
            continue
        # ACHT51 — jamais d'intervention annulée (rien n'est annoncé).
        qs = (Intervention.objects.actives()
              .filter(company=company, date_prevue__in=jours,
                      rdv_confirme=False)
              .select_related('installation', 'installation__client', 'installation__lead',
                              'installation__technicien_responsable'))
        interventions = list(qs)
        partager_oppositions(i.installation for i in interventions)  # ACHT1923
        for interv in interventions:
            if _rappel_deja_traite_aujourdhui(interv):  # AMSG76 — rejoué
                continue
            cibles += 1
            refus = refus_de_contact(interv.installation)  # avant tout message
            if refus:
                if refus == CODE_CLIENT_OPPOSE:
                    if interv.installation_id not in traces:
                        traces.add(interv.installation_id)
                        tracer_non_envoye(interv.installation, None, 'Rappel de rendez-vous')
                    _marquer_rappel_traite(interv)  # rejoué : pas de seconde trace
                continue
            url = None
            try:
                url = _wa_draft_for_intervention(interv)
                if url:
                    wa_generes += 1
            except Exception as exc:  # pragma: no cover - défensif
                logger.warning(
                    'XFSM6 : brouillon WhatsApp échoué (intervention %s) : '
                    '%s', interv.id, exc)
            envoyes = _envoyer_email_client(interv)
            emails_envoyes += envoyes
            remis = bool(envoyes) or bool(  # AMSG56 — brouillon remis
                url and _remettre_brouillon_whatsapp(interv, url))
            if remis:  # AMSG76 — marqueur posé après l'envoi ou la remise
                _marquer_rappel_traite(interv)

    return {
        'jour_cible': str(demain), 'cibles': cibles,
        'wa_generes': wa_generes, 'emails_envoyes': emails_envoyes,
    }


@shared_task(name='installations.alerter_poses_depassees', soft_time_limit=540, time_limit=600)
def alerter_poses_depassees():
    """PT-13 — chaque matin : une tâche au bureau par chantier dont la date de
    pose vient de passer sans que la pose commence. PT-12 — et le rappel de qui
    a promis une nouvelle au client ce jour-là. Une société en échec ne
    prive pas les autres. Rend le nombre de tâches créées."""
    from authentication.selectors import active_companies

    from .alerte_pose_depassee import alerter_bureau
    from .prochaine_nouvelle import rappeler
    jour, creees = casablanca_today(), 0
    for company in hors_societes_essai(active_companies(), 'slug'):
        try:
            rappeler(company, jour)
            creees += alerter_bureau(company, jour)
        except SoftTimeLimitExceeded:
            raise
        except Exception:  # noqa: BLE001 — journalisé, société suivante (D-ENF22-BLE001)
            logger.exception('PT-13 : alertes non créées (société %s)', company.pk)
    return creees


#: ACHT1901 — le cache météo est alimenté d'aujourd'hui à J+7 compris.
FENETRE_PREVISIONS_JOURS = 8


def _sites_exposes(company, debut, fin):
    """ACHT1901 — positions des chantiers de ``company`` qui portent, entre
    ``debut`` et ``fin``, un travail exposé à la météo : intervention non
    annulée (pose ou électricité), ou ``date_pose_prevue`` d'un chantier non
    annulé avant « En cours » (pose datée sans intervention). Deux requêtes,
    un couple ``(lat, lng)`` par travail (doublons compris) ; sans position,
    celui de la ville (``weather.point_meteo``), le même que lit l'écran."""
    from itertools import chain

    from . import weather
    from .models import Installation, Intervention
    from .selectors_lot import statuts_avant_pose

    par_intervention = (
        Intervention.objects.actives()
        .filter(company=company, date_prevue__range=(debut, fin),
                type_intervention__in=(weather.NATURE_POSE, *weather.TYPES_ELECTRIQUES))
        .values_list('installation__gps_lat', 'installation__gps_lng', 'installation__site_ville'))
    par_date = (
        Installation.objects
        .filter(company=company, annule=False, statut__in=statuts_avant_pose(),
                date_pose_prevue__range=(debut, fin))
        .values_list('gps_lat', 'gps_lng', 'site_ville'))
    for lat, lng, ville in chain(par_intervention, par_date):
        point = weather.point_meteo(lat, lng, ville)
        if point['source']:
            yield point['lat'], point['lng']


def _alimenter_previsions(aujourdhui):
    """ACHT1901 — remplit le cache lu par le Planning et « Aujourd'hui » : UN
    appel de plage par site distinct (arrondi de ``weather.cle_prevision``),
    jamais un appel par intervention. Panne = silencieuse. Renvoie le nombre de
    sites dont au moins un jour a été rangé."""
    from datetime import timedelta

    from authentication.selectors import active_companies

    from . import weather

    fin = aujourdhui + timedelta(days=FENETRE_PREVISIONS_JOURS - 1)
    sites = {}
    for company in active_companies():  # ACHT51 — pas les suspendus
        for lat, lng in _sites_exposes(company, aujourdhui, fin):
            cle = (round(float(lat), weather.COORD_PRECISION),
                   round(float(lng), weather.COORD_PRECISION))
            sites.setdefault(cle, (lat, lng))

    prevus = 0
    for lat, lng in sites.values():
        try:
            if weather.memoriser_previsions(
                    lat, lng, aujourdhui, FENETRE_PREVISIONS_JOURS):
                prevus += 1
        except Exception as exc:  # pragma: no cover - réponse inattendue
            logger.warning('ACHT1901 : prévisions non mémorisées : %s', exc)
    return prevus


@shared_task(name='installations.meteo_planning_j3')
def meteo_planning_j3():
    """XFSM21 — sweep quotidien : récupère la prévision J+3 (Open-Meteo,
    gratuit, sans clé) aux GPS des interventions de type POSE planifiées ce
    jour-là, et positionne `meteo_risque` selon les seuils (pluie/vent).
    Panne API → SILENCIEUSE (le champ reste inchangé pour cette intervention,
    le sweep continue sur les suivantes). Notifie le responsable du chantier
    quand un risque est détecté (best-effort, jamais bloquant).

    ACHT1901 — alimente d'abord le cache des prévisions à 7 jours des travaux
    exposés (``_alimenter_previsions``), seule source du risque servi au bureau.
    Renvoie un compte {jour_cible, cibles, evaluees, a_risque, sites_prevus}
    pour observabilité/tests."""
    from datetime import timedelta

    from authentication.selectors import active_companies

    from . import weather
    from .models import Intervention

    aujourdhui = casablanca_today()
    jour_cible = aujourdhui + timedelta(days=3)
    sites_prevus = _alimenter_previsions(aujourdhui)  # ACHT1901

    cibles = 0
    evaluees = 0
    a_risque = 0
    # ACHT51 — sociétés actives, interventions non annulées uniquement.
    interventions = [
        interv
        for company in active_companies()
        for interv in (
            Intervention.objects.actives()
            .filter(company=company, date_prevue=jour_cible,
                    type_intervention=Intervention.Type.POSE)
            .select_related('installation',
                            'installation__technicien_responsable'))]
    for interv in interventions:
        cibles += 1
        inst = interv.installation
        lat = getattr(inst, 'gps_lat', None)
        lng = getattr(inst, 'gps_lng', None)
        try:
            forecast = weather.fetch_forecast(lat, lng, jour_cible)
            risque = weather.evaluate_risk(forecast)
        except Exception as exc:  # pragma: no cover - défensif
            logger.warning(
                'XFSM21 : évaluation météo échouée (intervention %s) : %s',
                interv.id, exc)
            continue
        if risque is None:
            continue
        evaluees += 1
        from django.utils import timezone
        interv.meteo_risque = risque
        interv.meteo_verifie_le = timezone.now()
        interv.save(update_fields=['meteo_risque', 'meteo_verifie_le'])
        if risque:
            a_risque += 1
            _notifier_meteo_risque(interv)

    return {
        'jour_cible': str(jour_cible), 'cibles': cibles,
        'evaluees': evaluees, 'a_risque': a_risque,
        'sites_prevus': sites_prevus,
    }


def _notifier_meteo_risque(interv):
    """XFSM21 — notifie le responsable du chantier d'un risque météo détecté
    sur une pose planifiée (best-effort, ne lève jamais)."""
    try:
        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType
    except Exception:  # pragma: no cover - défensif
        logger.warning("notifier meteo risque : échec ignoré, comportement dégradé", exc_info=True)
        return
    responsable = getattr(interv.installation, 'technicien_responsable', None)
    if responsable is None:
        return
    try:
        # CHT9 — exclusion EXPLICITE du désenchevêtrement : cette alerte parle
        # bien de la date de POSE du chantier (le fait métier de
        # CHANTIER_DUE), contrairement aux 3 autres sites qui l'empruntaient
        # par facilité — elle reste donc CHANTIER_DUE.
        notify(
            responsable, EventType.CHANTIER_DUE,
            f"Risque météo — pose du {interv.date_prevue}",
            body="Pluie/vent au-delà des seuils prévus J+3 — "
                 "envisager une replanification.",
            company=interv.company)
    except Exception:  # pragma: no cover - défensif
        logger.warning("notifier meteo risque : échec ignoré, comportement dégradé", exc_info=True)


# ── AUD231 — ZFSM3 : la prestation périodique SANS contrat de maintenance ───
# La commande ``generer_interventions_recurrentes`` annonçait « Pensé pour être
# exécuté à la demande ou par un planificateur (cron / Celery beat) » ; le grep
# sur ``erp_agentique/`` rendait ZÉRO. Aucune occurrence récurrente n'était donc
# générée tant que personne ne lançait la commande à la main.

@shared_task(name='installations.generer_interventions_recurrentes')
def generer_interventions_recurrentes_task():
    """ZFSM3 (AUD231) — génère la prochaine ``Intervention`` de chaque
    récurrence active à échéance, pour toutes les sociétés. Idempotente : deux
    passages le même jour ne créent jamais deux occurrences pour la même
    échéance. Une exception sur une société n'empêche jamais les suivantes.
    Renvoie le nombre total d'interventions créées."""
    from authentication.selectors import active_companies
    from .services import generer_interventions_recurrentes
    total = 0
    for company in active_companies():  # AUD415/SCA19 — pas les suspendus
        try:
            total += len(generer_interventions_recurrentes(company))
        except Exception as exc:  # société suivante
            logger.warning(
                'installations.generer_interventions_recurrentes: échec '
                'société %s', company.id, exc_info=True)
            from apps.reporting.journal_problemes import consigner_echec_tache
            consigner_echec_tache('installations.generer_interventions_recurrentes', exc)
    return total


def _deja_notifie_aujourdhui(event_type, titre, recipient=None, company=None):
    """Vrai si CETTE notification (même événement, même titre, même
    destinataire) a déjà été créée aujourd'hui.

    ``stock.tasks._deja_notifie_aujourdhui`` clé sur le ``link`` parce que
    là-bas le lien EST une clé de dédoublonnage stable, passée telle quelle à
    ``notify_many``. Ici le lien posé est la ROUTE RÉELLE de l'écran (WIR176 —
    ``/chantiers/consultations``), donc identique pour toutes les relances et
    jamais égal à la clé calculée : la garde ne trouvait rien et chaque passage
    re-notifiait. Le TITRE, lui, nomme la RFQ ET le fournisseur — c'est-à-dire
    exactement la consultation relancée. ``company`` borne la requête à la
    société balayée (ENF15 : jamais un balayage global des notifications)."""
    from apps.notifications.models import Notification
    today = casablanca_today()
    try:
        qs = Notification.objects.filter(
            company=company, event_type=event_type, title=titre,
            created_at__date=today)
        if recipient is not None:
            qs = qs.filter(recipient=recipient)
        return qs.exists()
    except Exception:  # pragma: no cover - défensif
        logger.warning("deja notifie aujourdhui : échec ignoré, comportement dégradé", exc_info=True)
        return False


@shared_task(name='installations.relancer_rfq_en_attente')
def relancer_rfq_en_attente_task():
    """NTP2P33 — pour CHAQUE société active, notifie l'acheteur (créateur de
    la RFQ, repli managers) des ``RFQConsultation`` non répondues
    (``a_repondu`` False, i.e. ``offre`` non posée) dont la RFQ approche sa
    ``date_limite_reponse`` (J-2) ET n'est pas révoquée.

    Réutilise le pattern ``stock.tasks.relancer_bcf_en_retard_task`` (même
    garde d'idempotence par lien) — EMPRUNTE l'``EventType`` achats existant
    ``BCF_RELANCE_PROPOSEE`` (« brouillon de relance proposé ») plutôt que
    d'ajouter une valeur ``EventType`` non déclarée : ``apps.notifications``
    est hors périmètre de cette lane (même choix que
    ``stock.alerter_surcapacite_zones_task``, qui emprunte ``STOCK_LOW``).
    Le libellé de la notification, lui, nomme explicitement la RFQ.

    Idempotent : au plus une notification par jour par consultation. Best-
    effort par société et par consultation. Renvoie
    ``{company_id: nb_consultations_notifiees}``."""
    from datetime import timedelta

    from authentication.selectors import active_companies

    from .models_rfq import RFQ, RFQConsultation

    today = casablanca_today()
    cible = today + timedelta(days=2)
    result = {}
    for company in active_companies():  # AUD415/SCA19 — pas les suspendus
        try:
            consultations = list(
                RFQConsultation.objects.filter(
                    company=company, revoque=False, offre__isnull=True,
                    rfq__statut=RFQ.Statut.ENVOYEE,
                    rfq__date_limite_reponse=cible,
                ).select_related('rfq', 'rfq__created_by', 'fournisseur'))
        except Exception:  # société suivante
            logger.warning(
                'installations.relancer_rfq_en_attente: échec calcul '
                'société %s', company.id, exc_info=True)
            continue
        count = 0
        for consultation in consultations:
            acheteur = consultation.rfq.created_by
            if acheteur is None:
                continue
            fournisseur_nom = (
                consultation.fournisseur.nom
                if consultation.fournisseur_id else '')
            titre = (f'RFQ {consultation.rfq.reference} — '
                     f'{fournisseur_nom} n\'a pas répondu')
            # Idempotence du jour : la clé est le TITRE (RFQ + fournisseur =
            # la consultation), pas le lien — celui-ci est la route réelle de
            # l'écran, la même pour toutes les relances (cf. la garde).
            if _deja_notifie_aujourdhui(
                    'bcf_relance_proposee', titre, recipient=acheteur,
                    company=company):
                continue
            try:
                from apps.notifications.types_evenements import EventType
                from apps.notifications.services import notify
                notify(
                    acheteur, EventType.BCF_RELANCE_PROPOSEE,
                    title=titre,
                    body=(f'La date limite de réponse de la RFQ '
                          f'{consultation.rfq.reference} approche (J-2) et '
                          f'{fournisseur_nom or "ce fournisseur"} n\'a pas '
                          'encore répondu. Une relance est recommandée.'),
                    # WIR176 — route réelle du module (`RFQ.jsx`), pas un
                    # chemin `/installations/...` fabriqué.
                    link='/chantiers/consultations',
                    company=company)
                count += 1
            except Exception:  # best-effort, jamais bloquant
                logger.warning(
                    'installations.relancer_rfq_en_attente: notification '
                    'échouée (consultation %s)', consultation.pk,
                    exc_info=True)
        result[company.id] = count
    return result


# ── NTP2P35 — purge (ARCHIVAGE) des brouillons de demande d'achat abandonnés ──

#: Ancienneté par défaut (jours) au-delà de laquelle un brouillon de
#: ``DemandeAchat`` jamais retouché est archivé. Surchargeable par société via
#: ``stock.AchatsParametres`` (cf. ``_seuil_purge_brouillon_jours``).
PURGE_BROUILLON_JOURS_DEFAUT = 90


def _normaliser_seuil_purge(valeur):
    """Normalise un seuil de purge lu d'un réglage société.

    Toute valeur absente, non entière ou ≤ 0 retombe sur
    ``PURGE_BROUILLON_JOURS_DEFAUT`` : un réglage vide ou aberrant ne doit
    JAMAIS archiver des brouillons du jour."""
    try:
        valeur = int(valeur)
    except (TypeError, ValueError):
        return PURGE_BROUILLON_JOURS_DEFAUT
    return valeur if valeur > 0 else PURGE_BROUILLON_JOURS_DEFAUT


def _seuil_purge_brouillon_jours(company):
    """Seuil d'ancienneté (jours) des brouillons à archiver, par société.

    Lu sur ``stock.AchatsParametres`` — le porteur EXISTANT des réglages
    Procure-to-Pay par société — par le sélecteur de ``stock``
    (``parametres_achats``, frontière cross-app). Tant que le réglage n'est pas
    posé sur ce modèle, on retombe sur ``PURGE_BROUILLON_JOURS_DEFAUT`` — la
    tâche n'a donc jamais besoin de son propre référentiel.
    """
    try:
        from apps.stock.selectors_fournisseur import parametres_achats
        params = parametres_achats(company)
    except Exception:  # pragma: no cover - app stock absente/non migrée
        logger.warning("seuil purge brouillon jours : échec ignoré, comportement dégradé", exc_info=True)
        return PURGE_BROUILLON_JOURS_DEFAUT
    return _normaliser_seuil_purge(
        getattr(params, 'purge_brouillon_jours', None))


@shared_task(name='installations.purger_demandes_achat_brouillon')
def purger_demandes_achat_brouillon_task():
    """NTP2P35 — archive les brouillons de ``DemandeAchat`` abandonnés.

    JAMAIS de suppression dure : on pose ``archivee=True`` (+
    ``date_archivage``), donc la réquisition sort des listes actives par défaut
    mais reste intégralement consultable via le filtre « archivées ». Trois
    gardes :

      * seul le statut ``brouillon`` est concerné (une demande soumise,
        approuvée, refusée ou commandée n'est jamais touchée) ;
      * ``date_modification`` doit être plus vieille que le seuil de la société
        (``_seuil_purge_brouillon_jours``, défaut 90 jours) ;
      * un brouillon ``epinglee`` est exclu, quel que soit son âge.

    Idempotent : une demande déjà archivée est hors du filtre, donc une
    ré-exécution ne réécrit rien. Best-effort par société. Renvoie
    ``{company_id: nb_demandes_archivees}``.
    """
    from datetime import timedelta

    from django.utils import timezone

    from authentication.selectors import active_companies

    from .models_demande_achat import DemandeAchat

    maintenant = timezone.now()
    result = {}
    for company in active_companies():  # AUD415/SCA19 — pas les suspendus
        try:
            seuil = maintenant - timedelta(
                days=_seuil_purge_brouillon_jours(company))
            nb = DemandeAchat.objects.filter(
                company=company,
                statut=DemandeAchat.Statut.BROUILLON,
                archivee=False,
                epinglee=False,
                date_modification__lt=seuil,
            ).update(archivee=True, date_archivage=maintenant)
        except Exception:  # société suivante
            logger.warning(
                'installations.purger_demandes_achat_brouillon: échec société '
                '%s', company.id, exc_info=True)
            continue
        result[company.id] = nb
    return result


# ── Revue chantier 26/10/2026 — rétention des positions GPS (loi 09-08) ────
# ``purge_positions_expirees`` existait depuis XFSM23 mais RIEN ne l'appelait :
# les positions des techniciens s'accumulaient sans limite. Les alertes de
# franchissement survivent (``GeofenceAlert.position`` passe à NULL) : seul le
# détail point par point disparaît, l'historique de présence reste.

@shared_task(name='installations.purger_positions_gps')
def purger_positions_gps_task():
    """Supprime chaque nuit les positions GPS de plus de
    ``POSITION_RETENTION_JOURS`` (30 j), toutes sociétés. Idempotente.
    Renvoie le nombre de positions supprimées."""
    from .gps_tracking_service import purge_positions_expirees
    try:
        return purge_positions_expirees()
    except Exception as exc:  # best-effort : relancée la nuit suivante
        logger.warning('installations.purger_positions_gps: échec', exc_info=True)
        from apps.reporting.journal_problemes import consigner_echec_tache
        consigner_echec_tache('installations.purger_positions_gps', exc)  # ACEL45
        return 0


# ── Fondateur 27/10/2026 — interruptions du suivi GPS (prestataires) ───────
# Toutes les 10 minutes : une intervention en route / sur site dont le
# technicien a donné son accord mais qui n'a envoyé aucune position depuis
# plus de 15 min lève UNE alerte « interruption » notifiée au responsable.

@shared_task(name='installations.signaler_interruptions_gps')
def signaler_interruptions_gps_task():
    """Balaye les sociétés ACTIVES (jamais les suspendues) et lève les
    alertes d'interruption du suivi (``gps_tracking_service.
    signaler_interruptions``, dédoublonnées par épisode de silence). Une
    exception sur une société n'empêche jamais les suivantes. Renvoie le
    nombre d'alertes créées."""
    from authentication.selectors import active_companies
    from .gps_tracking_service import signaler_interruptions
    total = 0
    for company in active_companies():  # AUD415/SCA19 — pas les suspendus
        try:
            total += len(signaler_interruptions(company))
        except Exception:  # société suivante
            logger.warning(
                'installations.signaler_interruptions_gps: échec société %s',
                company.id, exc_info=True)
    return total
