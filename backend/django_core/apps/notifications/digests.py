"""N76 — Récapitulatifs (digests) quotidien & hebdomadaire par société.

Deux tâches Celery Beat construisent, POUR CHAQUE société, un résumé FR de l'état
opérationnel (chantiers à planifier, devis en attente d'acceptation, paiements en
retard, maintenances dues, SAV ouverts) et l'émettent via le moteur de
notifications unifié (`notify`) — in-app TOUJOURS, et email/WhatsApp best-effort
quand le canal est activé ET configuré (NO-OP silencieux sinon : comportement
actuel préservé).

Principes (règles fondatrices) :
  - MULTI-TENANT : chaque société est traitée isolément ; les requêtes sont
    bornées par `company`. Les destinataires sont les gérants/staff de CETTE
    société uniquement.
  - DÉFENSIF : chaque section est interrogée dans son propre try/except — un
    modèle absent ou en erreur n'empêche jamais les autres sections ni le digest.
  - IDEMPOTENT : produire un digest ne mute aucune donnée métier ; ré-exécuter la
    tâche ne fait que ré-émettre des notifications (jamais de double comptage).
  - NO-OP sûr : sans société ni destinataire, la tâche ne fait rien et ne lève
    jamais. Texte utilisateur en FRANÇAIS, code/identifiants en anglais.
"""
import logging

from celery import shared_task
from django.utils.timezone import localdate

from .calendar_utils import is_jour_ouvre
from .models import Notification
from .types_evenements import EventType
from .droits import a_le_droit
from .resume_directeur import destinataires_en_attente
from .services import notify
from .silence import en_nombre
from .traitees import terminer

logger = logging.getLogger(__name__)


#: NT-48 — au-delà, une messagerie de téléphone coupe l'objet.
OBJET_EMAIL_MAX = 50


def _companies():
    """Toutes les sociétés actives (best-effort). Liste vide si erreur."""
    try:
        from authentication.models import Company
        return list(Company.objects.filter(actif=True))
    except Exception:  # pragma: no cover - défensif
        logger.warning('digest: chargement des sociétés impossible', exc_info=True)
        return []


def _recipients(company):
    """Destinataires du digest : la règle de routage ACTIVE sur ``digest``
    (Paramètres › Notifications), sinon le Directeur (NT-06 — plus jamais
    « tous les responsables »), sinon les responsables, sinon les comptes
    internes actifs. Toujours borné à la société (multi-tenant)."""
    from .selectors import utilisateurs_internes_actifs
    from .services import regle_de_routage_active, resolve_recipients
    choisis = list(resolve_recipients(company, EventType.DIGEST))
    if choisis or regle_de_routage_active(company, EventType.DIGEST):
        return choisis
    return list(utilisateurs_internes_actifs(company))


# ── Sections du résumé (chacune défensive et bornée à la société) ────────────

def _count_chantiers_a_planifier(company):
    """Chantiers signés/à planifier mais pas encore planifiés."""
    from apps.installations.models import Installation
    statuts = [
        Installation.Statut.SIGNE,
        Installation.Statut.MATERIEL_COMMANDE,
        Installation.Statut.A_PLANIFIER,
    ]
    return Installation.objects.filter(
        company=company, statut__in=statuts).count()


def _count_devis_en_attente(company):
    """Devis envoyés en attente de réponse du client (ni acceptés ni refusés)."""
    from apps.ventes.models import Devis
    from apps.ventes.selectors import devis_en_jeu
    # ADEV45 — une V1 remplacée par sa révision ne compte pas une 2e fois.
    return devis_en_jeu(Devis.objects.filter(
        company=company, statut=Devis.Statut.ENVOYE)).count()


def _count_paiements_en_retard(company):
    """Factures en retard (échéance dépassée, non réglées) — ASOC94 : LA
    définition de l'alerte (``factures_echues``), pas le statut du beat."""
    from apps.ventes.selectors import factures_echues
    return sum(1 for f in factures_echues(company) if f.jours_retard > 0)


def _count_maintenances_dues(company):
    """Contrats de maintenance actifs dont une visite est due aujourd'hui."""
    from apps.sav.models import ContratMaintenance
    due = 0
    for contrat in ContratMaintenance.objects.filter(
            company=company, actif=True):
        try:
            if contrat.is_due():
                due += 1
        except Exception:  # pragma: no cover - défensif (date malformée)
            logger.warning("count maintenances dues : échec ignoré, comportement dégradé", exc_info=True)
            continue
    return due


def _count_sav_ouverts(company):
    """Tickets SAV encore ouverts (nouveau/planifié/en cours) et NON annulés.

    APAR24 — lu via ``sav.selectors`` (frontière cross-app : plus d'import du
    modèle SAV) : ``resume_par_equipe`` compte les tickets ouverts
    non annulés par équipe active + « Sans équipe ». Un ticket annulé ne
    gonfle plus « SAV ouverts »."""
    from apps.sav.selectors import resume_par_equipe
    return sum(ligne['ouverts'] for ligne in resume_par_equipe(company))


# Chaque section : (libellé FR, fonction de comptage). L'ordre est l'ordre
# d'affichage dans le corps du digest.
_SECTIONS = [
    ('Chantiers à planifier', _count_chantiers_a_planifier),
    ('Devis en attente d’acceptation', _count_devis_en_attente),
    ('Paiements en retard', _count_paiements_en_retard),
    ('Maintenances dues', _count_maintenances_dues),
    ('SAV ouverts', _count_sav_ouverts),
]

# NT-07 — le droit de lecture qui ouvre chaque section.
_DROIT_SECTION = {
    'Chantiers à planifier': 'installation_voir',
    'Devis en attente d’acceptation': 'ventes_voir',
    'Paiements en retard': 'ventes_voir',
    'Maintenances dues': 'sav_voir',
    'SAV ouverts': 'sav_voir',
}


def build_summary(company):
    """Construit le résumé d'une société : liste de (libellé, compte).

    Chaque section est isolée : une erreur sur l'une (modèle absent, requête en
    échec) ne casse pas les autres — la section vaut alors 0. Renvoie toujours
    une ligne par section pour un corps de digest stable et lisible."""
    summary = []
    for label, fn in _SECTIONS:
        try:
            count = int(fn(company))
        except Exception:  # pragma: no cover - défensif par section
            logger.warning('digest: section %r en échec pour la société %s',
                           label, getattr(company, 'pk', None), exc_info=True)
            count = 0
        summary.append((label, count))
    return summary


def jour_de_la_semaine(jour):
    """F1 — le lundi, le récapitulatif de la semaine remplace celui du jour :
    il porte les mêmes chiffres et le même « nouveau »."""
    return jour.weekday() == 0


def _resume_personnel(user, company, summary, periode, quotidien):
    """Suite de l'objet, corps et phrase du récapitulatif de ``user``, puis
    les lignes masquées qu'il annonce (D-PP-7 : celui du Directeur reprend ce
    qui n'a pas sonné). Corps vide : rien ne part. NT-48 — le quotidien ne part
    que s'il y a du nouveau non lu."""
    from .resume_directeur import (
        en_attente, lignes_du_resume, nouvelles, taches_du_jour)
    lignes = [(label, compte) for label, compte in summary
              if a_le_droit(user, _DROIT_SECTION[label])]
    attente = en_attente(user, company)
    pks = list(attente.values_list('pk', flat=True))
    faire, lire = nouvelles(user, company)
    lire += len(pks)
    if not (faire or lire if quotidien else lignes):
        return '', '', '', []
    suite = ', '.join(f'{nombre} {mot}' for nombre, mot in (
        (faire, 'à faire'), (lire, 'à lire')) if nombre)
    corps = format_body(lignes, periode)
    if suite:
        corps = f'Nouveau depuis votre dernier récapitulatif : {suite}.\n\n{corps}'
    taches = taches_du_jour(user)
    if taches:
        corps += f'\n\n{taches}'
    if pks:
        corps += '\n\nDepuis le dernier récapitulatif :\n' + '\n'.join(
            lignes_du_resume(attente.filter(pk__in=pks)))
    phrase = ', '.join(  # « SAV ouverts » garde ses capitales
        f'{label if label[:2].isupper() else label[:1].lower() + label[1:]}'
        f' : {compte}' for label, compte in lignes if compte)
    phrase = phrase[:1].upper() + phrase[1:] or 'Rien en attente.'
    return suite, corps, phrase, pks


def _objet(title):
    return f'{title} du {localdate():%d/%m}'


def _deja_servis(company, title):
    """Une tâche rejouée par la file n'envoie pas deux fois le même
    récapitulatif."""
    return set(Notification.objects.filter(
        company=company, event_type=EventType.DIGEST, objet=_objet(title),
        created_at__date=localdate()).values_list('recipient_id', flat=True))


def _terminer_precedents(user, company, title, quotidien):
    """SEM-27 — le récapitulatif du jour remplace celui d'avant : chaque ligne
    qu'il annonçait est déjà dans la liste, à son nom. Celui de la semaine reste
    à côté des quotidiens qui le suivent, et remplace ceux qui le précèdent."""
    terminer(Notification.objects.filter(
        recipient=user, company=company, event_type=EventType.DIGEST,
        title__startswith=title if quotidien else 'Récapitulatif',
        created_at__date__lt=localdate(),
        terminee_le__isnull=True))


def _envoyer(user, company, title, summary, periode, quotidien):
    """Émet le récapitulatif de ``user`` ; rend 1 s'il est parti. Celui du
    Directeur part à l'heure dite, sans attendre l'ouverture des bureaux."""
    from .resume_directeur import (
        a_un_resume, deja_parti_sans_cloche, ranger)
    suite, body, phrase, pks = _resume_personnel(
        user, company, summary, periode, quotidien)
    if not body or deja_parti_sans_cloche(user, _objet(title)) or notify(
            user, EventType.DIGEST,
            (f'{title} : {suite}' if suite else title)[:OBJET_EMAIL_MAX],
            body=body, link='/notifications',
            company=company,
            objet=_objet(title), phrase=phrase,
            respect_quiet_hours=not a_un_resume(user)) is None:
        return 0
    ranger(company, pks)
    _terminer_precedents(user, company, title, quotidien)
    return 1


def format_body(summary, periode):
    """Corps FR lisible du digest à partir du résumé (libellé : compte)."""
    lignes = [f'Récapitulatif {periode} de votre activité :', '']
    for label, count in summary:
        lignes.append(f'• {label} : {count}')
    return '\n'.join(lignes)


def _run_digest(periode_label, title, quotidien=False):
    """Cœur commun : pour chaque société, construit le résumé et notifie ses
    gérants/staff. Renvoie le nombre de notifications émises. Best-effort par
    société : une société en erreur n'arrête pas les suivantes."""
    emitted = 0
    for company in _companies():
        try:
            recipients = _recipients(company)
            if quotidien:
                deja = {u.pk for u in recipients}
                if jour_de_la_semaine(localdate()):
                    recipients = []  # F1 — servis par ``weekly_digest``
                recipients += [u for u in destinataires_en_attente(company)
                               if u.pk not in deja]
            if not recipients or not is_jour_ouvre(localdate(), company):  # ASOC22
                continue
            summary = build_summary(company)
            # Le quotidien ne répète déjà que du nouveau (NT-48).
            servis = set() if quotidien else _deja_servis(company, title)
            with en_nombre():
                for user in recipients:
                    if user.pk in servis:
                        continue
                    emitted += _envoyer(
                        user, company, title, summary, periode_label, quotidien)
        except Exception:  # pragma: no cover - défensif par société
            logger.warning('digest: échec pour la société %s',
                           getattr(company, 'pk', None), exc_info=True)
            continue
    return emitted


@shared_task(name='notifications.daily_digest')
def daily_digest():
    """Récapitulatif QUOTIDIEN par société (planifié ~07:30 Casablanca)."""
    emitted = _run_digest('quotidien', 'Récapitulatif quotidien', quotidien=True)
    logger.info('daily_digest: %s notification(s) émise(s)', emitted)
    return emitted


@shared_task(name='notifications.weekly_digest')
def weekly_digest():
    """Récapitulatif HEBDOMADAIRE par société (lundi ~07:30 Casablanca)."""
    emitted = _run_digest('hebdomadaire', 'Récapitulatif hebdomadaire')
    logger.info('weekly_digest: %s notification(s) émise(s)', emitted)
    return emitted
