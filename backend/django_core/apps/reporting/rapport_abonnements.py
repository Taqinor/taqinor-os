"""NTEXT12 — envoi PLANIFIÉ des rapports sauvegardés (abonnements).

Une tâche Celery Beat unique (``reporting.envoyer_rapports_planifies``) parcourt
les ``RapportAbonnement`` ACTIFS, garde ceux qui sont DUS, rejoue leur
``RapportDefinition`` (NTEXT10 : ``core.data_explorer.run_query`` + éventuel
``core.pivot.build_pivot``) et envoie le résultat par email.

Principes (règles fondatrices), calqués sur ``reporting.email_saved_reports`` et
``core.scheduled_export`` :
  * NO-OP SÛR — sans canal email configuré, AUCUN envoi réseau : le run est
    journalisé ``non_configure`` sur la ligne, rien d'autre ne se passe ;
  * MULTI-TENANT — chaque rapport est exécuté DANS la société de l'abonnement,
    et les destinataires ``users`` sont résolus dans CETTE société uniquement ;
  * DÉFENSIF / IDEMPOTENT — un abonnement en échec n'arrête pas les suivants, et
    un abonnement déjà exécuté dans l'HEURE courante n'est jamais renvoyé
    (``acks_late`` peut rejouer la tâche après un crash worker) ;
  * aucun texte n'est exécuté : ``cron`` est parsé par un matcheur pur.

GRAIN DE PLANIFICATION = L'HEURE. Le beat tourne à chaque heure pile ; le champ
MINUTE du cron n'entre donc PAS dans la décision « dû ou pas » (« 0 8 * * 1 » et
« 30 8 * * 1 » sont tous deux dus le lundi entre 8 h et 9 h). Les quatre autres
champs (heure, jour du mois, mois, jour de semaine) sont respectés à la lettre.
"""
import csv
import io
import logging
from datetime import timedelta
from types import SimpleNamespace

from celery import shared_task
from django.utils import timezone

logger = logging.getLogger(__name__)

CASABLANCA_TZ = 'Africa/Casablanca'


# ── Cron : matcheur PUR (aucune exécution de texte) ────────────────────────

def _champ_valeurs(champ, borne_min, borne_max):
    """Ensemble des valeurs couvertes par UN champ cron (``*``, ``a,b``,
    ``a-b``, ``*/n``, ``a-b/n``). ``None`` si le champ est illisible."""
    champ = (champ or '').strip()
    if not champ:
        return None
    valeurs = set()
    for morceau in champ.split(','):
        morceau = morceau.strip()
        if not morceau:
            return None
        pas = 1
        if '/' in morceau:
            morceau, _, brut_pas = morceau.partition('/')
            if not brut_pas.isdigit() or int(brut_pas) < 1:
                return None
            pas = int(brut_pas)
            morceau = morceau.strip() or '*'
        if morceau == '*':
            debut, fin = borne_min, borne_max
        elif '-' in morceau:
            brut_debut, _, brut_fin = morceau.partition('-')
            if not (brut_debut.strip().isdigit() and brut_fin.strip().isdigit()):
                return None
            debut, fin = int(brut_debut), int(brut_fin)
        elif morceau.isdigit():
            debut = fin = int(morceau)
        else:
            return None
        if debut > fin or debut < borne_min or fin > borne_max:
            return None
        valeurs.update(range(debut, fin + 1, pas))
    return valeurs


def cron_du(expression, now):
    """L'expression cron 5 champs est-elle DUE à ``now`` (grain = heure) ?

    Champs : ``minute heure jour_du_mois mois jour_de_semaine``. Le champ MINUTE
    est accepté puis IGNORÉ (cf. docstring du module). ``jour_de_semaine`` suit
    la convention cron : 0 = dimanche (7 accepté comme dimanche aussi).
    Expression vide ou illisible → JAMAIS due (aucun envoi surprise).
    """
    champs = (expression or '').split()
    if len(champs) != 5:
        return False
    _minute, heure, jour_mois, mois, jour_semaine = champs
    heures = _champ_valeurs(heure, 0, 23)
    jours_mois = _champ_valeurs(jour_mois, 1, 31)
    moiss = _champ_valeurs(mois, 1, 12)
    jours_semaine = _champ_valeurs(jour_semaine, 0, 7)
    if None in (heures, jours_mois, moiss, jours_semaine):
        return False
    if 7 in jours_semaine:
        jours_semaine = set(jours_semaine) | {0}
    return (now.hour in heures
            and now.day in jours_mois
            and now.month in moiss
            and (now.isoweekday() % 7) in jours_semaine)


def _now_casablanca():
    try:
        from zoneinfo import ZoneInfo
        return timezone.now().astimezone(ZoneInfo(CASABLANCA_TZ))
    except Exception:  # pragma: no cover - zoneinfo absent (très improbable)
        logger.warning("now casablanca : échec ignoré, comportement dégradé", exc_info=True)
        return timezone.localtime()


def _dans_le_fuseau_de(valeur, reference):
    """``valeur`` ramenée dans le fuseau de ``reference`` (tolère le naïf)."""
    if timezone.is_aware(valeur):
        fuseau = (reference.tzinfo if timezone.is_aware(reference)
                  else timezone.get_current_timezone())
        valeur = valeur.astimezone(fuseau)
    return valeur


def _deja_execute_cette_heure(abonnement, now):
    """Idempotence : l'abonnement a-t-il déjà tourné dans l'HEURE courante ?"""
    dernier = abonnement.derniere_execution_le
    if dernier is None:
        return False
    dernier = _dans_le_fuseau_de(dernier, now)
    return (dernier.year, dernier.month, dernier.day, dernier.hour) == (
        now.year, now.month, now.day, now.hour)


def _envoi_en_cours(abonnement):
    """Envoi commencé depuis moins d'un jour et jamais terminé, ou ``{}``."""
    en_cours = (abonnement.dernier_detail or {}).get('en_cours') or {}
    age = timezone.now() - abonnement.updated_at
    return en_cours if age < timedelta(days=1) else {}


def est_du(abonnement, now):
    """L'abonnement doit-il partir maintenant ? (actif + cron dû + pas déjà fait)"""
    if not abonnement.actif:
        return False
    if not cron_du(abonnement.cron, now):
        # Arrêté en route (dernier progrès vieux de 15 min) : il reprend.
        return bool(_envoi_en_cours(abonnement)) and (
            timezone.now() - abonnement.updated_at > timedelta(minutes=15))
    return not _deja_execute_cette_heure(abonnement, now)


# ── Destinataires ─────────────────────────────────────────────────────────

def destinataires_emails(abonnement):
    """Adresses email de l'abonnement, dédupliquées et ORDONNÉES.

    Les ``users`` sont résolus DANS la société de l'abonnement : un id d'un
    autre tenant ne résout rien (jamais de fuite cross-société)."""
    brut = abonnement.destinataires or {}
    if isinstance(brut, list):
        brut = {'emails': brut}
    if not isinstance(brut, dict):
        return []

    adresses = []
    for valeur in (brut.get('emails') or []):
        adresse = str(valeur or '').strip()
        if adresse:
            adresses.append(adresse)

    ids = [i for i in (brut.get('users') or []) if i not in (None, '')]
    if ids:
        from django.contrib.auth import get_user_model
        try:
            qs = get_user_model().objects.filter(
                pk__in=ids, company=abonnement.company)
            adresses.extend(
                a for a in qs.values_list('email', flat=True) if a)
        except Exception:  # pragma: no cover - défensif (ids illisibles)
            logger.warning(
                'envoyer_rapports_planifies: destinataires users illisibles '
                '(abonnement %s)', abonnement.pk, exc_info=True)

    vus = set()
    ordonnees = []
    for adresse in adresses:
        if adresse not in vus:
            vus.add(adresse)
            ordonnees.append(adresse)
    return ordonnees


# ── Rendu : rejoue la RapportDefinition puis sérialise ──────────────────────

def executer_definition(rapport_def, lecteur=None, lecteurs=()):
    """Rejoue la définition (NTEXT10) et renvoie ``(lignes, pivot|None)``.

    AANA25 — ``lecteur`` : l'utilisateur qui EXPORTE (sa portée et ses
    permissions s'appliquent) ; absent (envoi planifié, sans acteur) : le
    propriétaire. Dans les deux cas la spec est purgée des champs sous
    permission du dataset : un fichier de rapport ne porte JAMAIS de prix
    d'achat, même rejoué par un admin.

    F25 — ``lecteurs`` (comptes internes destinataires de l'envoi) : rendu
    borné par leurs droits ET ceux du propriétaire, ou ``DestinataireRefuse``."""
    from core import data_explorer
    from core.pivot import PivotSpec, build_pivot

    from .scheduled_reports import lecture_commune

    acteur, spec = lecture_commune(
        rapport_def.dataset, rapport_def.spec, rapport_def.company,
        lecteur if lecteur is not None else rapport_def.owner, lecteurs)
    lignes = data_explorer.run_query(
        rapport_def.dataset, rapport_def.company, acteur, spec)
    pivot_spec = rapport_def.pivot_spec or {}
    if not pivot_spec:
        return lignes, None
    return lignes, build_pivot(lignes, PivotSpec(**pivot_spec))


def _lignes_pivot(pivot):
    """Aplatit un tableau croisé en ``(en-têtes, lignes)`` lisibles."""
    colonnes = [','.join(ck) for ck in pivot['col_keys']]
    entetes = ['Ligne'] + colonnes + ['Total']
    lignes = []
    for rk in pivot['row_keys']:
        cle = ','.join(rk)
        cellules = pivot['cells'].get(cle, {})
        lignes.append([cle] + [cellules.get(c, 0) for c in colonnes]
                      + [pivot['row_totals'].get(cle, 0)])
    return entetes, lignes


def _lignes_plates(rows):
    if not rows:
        return [], []
    entetes = list(rows[0].keys())
    return entetes, [[r.get(c, '') for c in entetes] for r in rows]


def rendre_abonnement(abonnement, lecteurs=()):
    """Rend le rapport de l'abonnement : ``(filename, bytes, content_type)``.

    ``xlsx`` best-effort : si le constructeur partagé n'est pas disponible, on
    dégrade proprement en CSV (jamais d'exception ni de dépendance dure) —
    même politique que ``core.scheduled_export.rendre_extrait`` pour parquet.

    F25 — ``lecteurs`` : voir :func:`executer_definition`.
    """
    from .models import RapportAbonnement

    from .export_fichier import ligne_coupure, octets_xlsx, plafond_atteint
    from .rapport_builder import _sans_colonnes_interdites

    rapport_def = abonnement.rapport_def
    rows, pivot = executer_definition(
        rapport_def, getattr(abonnement, 'lecteur', None), lecteurs)
    if not rows and getattr(abonnement, 'refuser_vide', False):
        from .scheduled_reports import RapportVide
        raise RapportVide()
    entetes, lignes = (_lignes_pivot(pivot) if pivot
                       else _lignes_plates(rows))
    # AUD801 — le chemin E-MAIL n'appelait même pas le filtre de colonnes
    # interdites que l'export téléchargé applique (NTEXT11) : un rapport
    # abonné partait donc en pièce jointe avec ses colonnes internes. Le
    # verrou principal est en amont (``core.data_explorer`` gated_fields, qui
    # écarte déjà ``cout`` pour ``rapport_def.owner`` sans permission) ; ceci
    # est la défense en profondeur du RENDU, alignée sur l'export manuel.
    entetes, lignes = _sans_colonnes_interdites(
        entetes, lignes, rapport_def.dataset)
    limite = plafond_atteint(rapport_def.spec, len(rows))
    if limite:
        lignes = lignes + [ligne_coupure(limite)]

    base = rapport_def.titre or rapport_def.dataset or 'rapport'
    sur = ''.join(c for c in base if c.isalnum() or c in ('-', '_')) or 'rapport'

    if abonnement.format == RapportAbonnement.Format.XLSX:
        try:
            contenu = octets_xlsx(entetes, lignes, sheet_title=base[:31])
            return (f'{sur}.xlsx', contenu,
                    'application/vnd.openxmlformats-officedocument'
                    '.spreadsheetml.sheet')
        except Exception:  # pragma: no cover - dépend d'openpyxl
            logger.warning(
                'envoyer_rapports_planifies: xlsx indisponible, repli CSV '
                '(abonnement %s)', abonnement.pk, exc_info=True)

    tampon = io.StringIO()
    writer = csv.writer(tampon)
    if entetes:
        writer.writerow(entetes)
    writer.writerows(lignes)
    return f'{sur}.csv', tampon.getvalue().encode('utf-8'), 'text/csv'


# ── Envoi ─────────────────────────────────────────────────────────────────

def _email_configure():
    """Réutilise l'helper de configuration email existant (Brevo/SMTP)."""
    try:
        from apps.ventes.email_service import is_email_configured
        return is_email_configured()
    except Exception:  # pragma: no cover - défensif
        logger.warning("email configure : échec ignoré, comportement dégradé", exc_info=True)
        return False


def _envoyer(abonnement, adresses, filename, contenu, content_type, now):
    """Même texte que les envois programmés (D16) : la date de la situation et
    l'heure du calcul. Un ancien envoi n'est filtré sur aucune période."""
    from django.conf import settings
    from django.core.mail import EmailMessage, get_connection

    from .envois_periodes import Periode, textes_du_message

    titre = abonnement.rapport_def.titre
    objet, corps = textes_du_message(
        titre, 'rapport croisé', Periode(None, now.date()), now)
    message = EmailMessage(
        subject=objet, body=corps,
        from_email=(getattr(settings, 'DEFAULT_FROM_EMAIL', '')
                    or 'noreply@erp.local'),
        to=adresses, connection=get_connection(fail_silently=False))
    message.attach(filename, contenu, content_type)
    message.send(fail_silently=False)  # AMSG80 — l'échec lève : statut ``erreur``


def _prevenir(abonnement, motif):
    """D16 — même avis d'échec, au propriétaire, que les envois programmés."""
    from .envois_periodes import prevenir_proprietaire

    definition = abonnement.rapport_def
    prevenir_proprietaire(SimpleNamespace(
        pk=abonnement.pk, owner=definition.owner, name=definition.titre,
        company=abonnement.company), [motif])


def _envoyer_a_chacun(abonnement, adresses, now):
    """F25 — chaque compte interne à part avec SES droits, jamais une adresse
    sans compte actif de la société. Renvoie ``(statut, detail)`` ; les
    destinataires écartés sont nommés avec leur motif. Les adresses servies
    sont enregistrées après CHAQUE envoi : un envoi interrompu reprend aux
    suivantes, sans double message."""
    from .models import RapportAbonnement
    from .scheduled_reports import (
        MOTIF_DESACTIVE, MOTIF_INCONNUE, MOTIF_SANS_EXPORT, DestinataireRefuse,
        partager_destinataires,
    )
    from .envois_periodes import peut_exporter_fichier

    inconnues, internes, desactives = partager_destinataires(
        abonnement.company, adresses)
    creneau = now.strftime('%Y-%m-%dT%H')
    en_cours = _envoi_en_cours(abonnement)
    servies = []
    # Une nouvelle échéance du cron est un nouvel envoi, à tout le monde.
    if en_cours.get('creneau') == creneau or not cron_du(abonnement.cron, now):
        servies = list(en_cours.get('servies') or [])
        creneau = en_cours.get('creneau') or creneau

    def _noter():
        abonnement.dernier_detail = {
            'detail': 'Envoi en cours.',
            'en_cours': {'creneau': creneau, 'servies': servies}}
        abonnement.save(update_fields=['dernier_detail', 'updated_at'])

    _noter()
    fichier, ecarts = '', []
    for adresse, lecteurs in internes:
        if adresse in servies:
            continue
        try:
            filename, contenu, content_type = (
                rendre_abonnement(abonnement, lecteurs))
            if not all(peut_exporter_fichier(c) for c in lecteurs):  # D23
                raise DestinataireRefuse(MOTIF_SANS_EXPORT)
            _envoyer(abonnement, [adresse], filename, contenu, content_type,
                     now)
        except DestinataireRefuse as exc:
            ecarts.append((adresse, str(exc)))
        except Exception as exc:  # n'arrête pas les destinataires suivants
            logger.warning(
                "envoyer_rapports_planifies: échec sur l'abonnement %s",
                abonnement.pk, exc_info=True)
            ecarts.append((adresse, str(exc)))
        else:
            fichier = fichier or filename
            servies.append(adresse)
            _noter()
    remis = len(servies)
    ecarts += [(adresse, MOTIF_DESACTIVE) for adresse in desactives]
    ecarts += [(adresse, MOTIF_INCONNUE) for adresse in inconnues]
    motifs = ' ; '.join(f'{adresse} : {motif}' for adresse, motif in ecarts)
    if not remis:
        return RapportAbonnement.Statut.ERREUR, {
            'detail': (motifs or 'Aucun message envoyé.')[:2000]}
    detail = 'Rapport envoyé.' + (f' Non envoyé à {motifs}' if motifs else '')
    return RapportAbonnement.Statut.OK, {
        'detail': detail[:2000], 'fichier': fichier, 'destinataires': remis,
        **({'non_envoyes': motifs[:2000]} if motifs else {})}


def executer_abonnement(abonnement, now=None):
    """Exécute UN abonnement et journalise le résultat SUR la ligne.

    Ne lève jamais : toute erreur devient un statut ``erreur`` journalisé.
    """
    from .models import RapportAbonnement
    from .scheduled_reports import (
        CAUSE_PROPRIETAIRE_INACTIF, MOTIF_PROPRIETAIRE_SANS_EXPORT,
        _proprietaire_inactif,
    )
    from .envois_periodes import peut_exporter_fichier

    now = now or _now_casablanca()
    statut = RapportAbonnement.Statut.OK
    detail = {}
    try:
        adresses = destinataires_emails(abonnement)
        if _proprietaire_inactif(abonnement.rapport_def):
            # ADRG156 — même règle que les rapports sauvegardés.
            statut = RapportAbonnement.Statut.ERREUR
            detail = {'detail': CAUSE_PROPRIETAIRE_INACTIF}
        elif (proprietaire := abonnement.rapport_def.owner) and not (
                peut_exporter_fichier(proprietaire)):  # D23
            statut = RapportAbonnement.Statut.ERREUR
            detail = {'detail': MOTIF_PROPRIETAIRE_SANS_EXPORT}
        elif not adresses:
            statut = RapportAbonnement.Statut.SANS_DESTINATAIRE
            detail = {'detail': 'Aucun destinataire résolu : envoi ignoré.'}
        elif not _email_configure():
            statut = RapportAbonnement.Statut.NON_CONFIGURE
            detail = {'detail': 'Canal email non configuré : envoi ignoré.',
                      'destinataires': len(adresses)}
        else:
            statut, detail = _envoyer_a_chacun(abonnement, adresses, now)
    except Exception as exc:  # défensif : jamais de propagation
        logger.warning(
            'envoyer_rapports_planifies: échec sur l\'abonnement %s',
            getattr(abonnement, 'pk', None), exc_info=True)
        statut = RapportAbonnement.Statut.ERREUR
        detail = {'detail': str(exc)[:500]}

    abonnement.dernier_statut = statut
    abonnement.dernier_detail = detail
    abonnement.derniere_execution_le = now
    abonnement.save(update_fields=[
        'dernier_statut', 'dernier_detail', 'derniere_execution_le',
        'updated_at'])
    motif = detail.get('non_envoyes') or (
        detail.get('detail') if statut == RapportAbonnement.Statut.ERREUR else '')
    if motif:
        _prevenir(abonnement, motif)
    return statut


@shared_task(name='reporting.envoyer_rapports_planifies')
def envoyer_rapports_planifies():
    """Exécute les abonnements DUS. Renvoie le nombre d'abonnements traités."""
    from authentication.selectors import active_companies
    from .models import RapportAbonnement

    now = _now_casablanca()
    try:
        # APFS63 — sociétés actives seulement.
        abonnements = list(
            RapportAbonnement.objects.filter(
                actif=True, company__in=active_companies())
            .select_related('rapport_def'))
    except Exception:  # pragma: no cover - défensif
        logger.warning('envoyer_rapports_planifies: chargement impossible',
                       exc_info=True)
        return 0

    traites = 0
    for abonnement in abonnements:
        try:
            if not est_du(abonnement, now):
                continue
            executer_abonnement(abonnement, now)
            traites += 1
        except Exception:  # pragma: no cover - défensif par abonnement
            logger.warning(
                'envoyer_rapports_planifies: abonnement %s en échec',
                getattr(abonnement, 'pk', None), exc_info=True)
            continue
    logger.info('envoyer_rapports_planifies: %s abonnement(s) traité(s)',
                traites)
    return traites
