"""FG1 — Balayages quotidiens (Celery Beat) pour les EventTypes « morts ».

`CHANTIER_DUE`, `WARRANTY_EXPIRING`, `MAINTENANCE_DUE`, `SAV_TICKET_BREACHING`
étaient déclarés dans `models.py` mais jamais émis. Ces tâches idempotentes les
activent sans rien modifier : elles scannent, notifient, et s'arrêtent là.

Principes :
  - IDEMPOTENT : ne mute aucune donnée métier ; ré-exécuter ne fait que
    ré-émettre des notifications (la préférence in-app peut désactiver).
  - MULTI-TENANT : chaque société est traitée isolément, bornée par company.
  - DÉFENSIF : chaque section est dans son propre try/except — une société en
    erreur n'empêche pas les suivantes. Aucune exception ne remonte.
  - DESTINATAIRE : l'owner/responsable de l'enregistrement si disponible,
    sinon les gérants/staff de la société (même logique que digests.py).
"""
import logging
from datetime import date, timedelta

from celery import shared_task
from django.utils.timezone import localdate

from authentication.selectors import peut_se_connecter

from .calendar_utils import is_jour_ouvre
from .etats import (
    deja_annoncee, mettre_a_jour, reserver_emission as _reserver_emission)
from .gabarit import jours, le_jour, litteral, objet_de
from .traitees import dossier_du_lien
from .types_evenements import EventType
from .services import notify, resolve_recipients

logger = logging.getLogger(__name__)

# ── Seuils (constants défensives) ────────────────────────────────────────────
WARRANTY_HORIZON_DAYS = 90   # garantie expirant dans les 90 prochains jours
BREACH_OPEN_DAYS = 7         # ticket ouvert depuis ≥ 7 jours sans résolution
CHANTIER_DUE_DAYS = 14      # chantier dont date_pose_prevue arrive dans 14 j
DA_STALE_DAYS = 3            # VX213 — DA soumise sans décision depuis ≥ 3 jours
STOCK_EXPIRATION_HORIZON_DAYS = 30  # VX209(d) — lot expirant dans 30 jours
NOTIFICATION_RETENTION_DAYS = 60    # VX209(c) — purge lues / archive non-lues


def _companies():
    """Toutes les sociétés actives. Vide si erreur."""
    try:
        from authentication.models import Company
        return list(Company.objects.filter(actif=True))
    except Exception:  # pragma: no cover
        logger.warning('sweeps: chargement des sociétés impossible', exc_info=True)
        return []


def _managers(company, event_type=None):
    """Gérants/staff de la société (même logique que digests._recipients).

    APAR21 — quand ``event_type`` est donné et qu'une règle de routage ACTIVE
    existe pour cet événement (Paramètres › Notifications), ses destinataires
    (``resolve_recipients``) remplacent la liste par défaut : la règle est
    LUE par tous les émetteurs de l'app, plus seulement par quelques-uns."""
    if event_type is not None:
        from .services import regle_de_routage_active, resolve_recipients
        if regle_de_routage_active(company, event_type):
            return list(resolve_recipients(company, event_type))
    try:
        from .selectors import utilisateurs_internes_actifs
        # APAR20 — internes seulement (jamais un compte portail).
        base = utilisateurs_internes_actifs(company)
        mgrs = [u for u in base if _is_manager(u)]
        return mgrs if mgrs else list(base)
    except Exception:  # pragma: no cover
        logger.warning("managers : échec ignoré, comportement dégradé", exc_info=True)
        return []


def _is_manager(user):
    # APAR21 — palier faisant autorité (``menu_tier``) : l'ancien
    # ``role_tier`` n'existait pas sur le modèle (toujours None).
    from .services import est_manager
    return est_manager(user)


def _notify_user_or_managers(user, company, event_type, title, body, link='',
                             objet='', phrase=''):
    """Notifie `user` s'il peut se connecter (ASOC1), sinon les managers
    de la société. `objet`/`phrase` : la ligne de la cloche (`gabarit.py`)."""
    if peut_se_connecter(user):
        notify(user, event_type, title, body=body, link=link, company=company,
               objet=objet, phrase=phrase)
        return
    for mgr in _managers(company, event_type):
        notify(mgr, event_type, title, body=body, link=link, company=company,
               objet=objet, phrase=phrase)


# ── WARRANTY_EXPIRING sweep ───────────────────────────────────────────────────

def _owner_of_equipement(eq):
    """VX209(d) — le technicien responsable du chantier de l'équipement,
    s'il en a un (`Installation.technicien_responsable`) ; `None` sinon (les
    équipements vendus au comptoir — `client_vente` — n'ont pas de chantier)."""
    installation = getattr(eq, 'installation', None)
    return getattr(installation, 'technicien_responsable', None) \
        if installation is not None else None


def _sweep_warranty_expiring(company):
    """Équipements EN SERVICE dont la garantie expire dans WARRANTY_HORIZON_DAYS.

    VX209(d) — notifie le technicien responsable du chantier quand il existe
    (`_owner_of_equipement`), sinon les managers de la société (comportement
    historique préservé pour les équipements sans chantier)."""
    try:
        from apps.sav.models import Equipement
        today = date.today()
        horizon = today + timedelta(days=WARRANTY_HORIZON_DAYS)
        qs = Equipement.objects.filter(
            company=company,
            statut=Equipement.Statut.EN_SERVICE,
            date_fin_garantie__isnull=False,
            date_fin_garantie__gte=today,
            date_fin_garantie__lte=horizon,
        ).select_related('produit', 'installation__client')
        count = 0
        for eq in _une_par_une(qs):
            try:
                produit_nom = (
                    getattr(eq.produit, 'designation', '')
                    or str(eq.produit_id)
                )
                quand = le_jour(eq.date_fin_garantie, today)
                title = 'Garantie bientôt expirée'
                body = (
                    f"L'équipement « {produit_nom} » "
                    f"(n° série : {litteral(eq.numero_serie or '—')}) "
                    f"voit sa garantie expirer {quand}."
                )
                # WIR176 — `/sav/equipements/<pk>` n'existe pas côté front
                # (route réelle : `/equipements`, sans deep-link par id
                # aujourd'hui — jamais un paramètre fabriqué).
                link = '/equipements'
                if not _reserver_emission(  # ASOC23 — une fois par fin de garantie
                        company, EventType.WARRANTY_EXPIRING, f'equipement:{eq.pk}', eq.date_fin_garantie.isoformat()):
                    continue
                _notify_user_or_managers(
                    _owner_of_equipement(eq), company,
                    EventType.WARRANTY_EXPIRING, title, body, link,
                    objet=objet_de(getattr(eq.installation, 'client', None),
                                   produit_nom),
                    phrase=(f'Garantie de « {produit_nom} » : fin le '
                            f'{eq.date_fin_garantie:%d/%m/%Y}.'))
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: warranty eq %s échoué', eq.pk,
                               exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: warranty_expiring société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── MAINTENANCE_DUE sweep ─────────────────────────────────────────────────────

def _sweep_maintenance_due(company):
    """Contrats de maintenance actifs dont une visite est due aujourd'hui.

    Réutilise ContratMaintenance.is_due() (même oracle que le digest).
    VX209(d) — notifie le technicien responsable du chantier rattaché quand
    il existe, sinon les managers (comportement historique préservé pour les
    contrats sans chantier)."""
    try:
        from apps.sav.models import ContratMaintenance
        qs = ContratMaintenance.objects.filter(
            company=company, actif=True
        ).select_related('client', 'installation')
        count = 0
        for contrat in _une_par_une(qs):
            try:
                if not contrat.is_due() or not _reserver_emission(  # ASOC23
                        company, EventType.MAINTENANCE_DUE, f'contrat:{contrat.pk}',
                        contrat.prochaine_visite().isoformat()):
                    continue
                client_nom = (
                    getattr(contrat.client, 'nom', '')
                    or str(contrat.client_id)
                )
                title = 'Visite de maintenance due'
                body = (
                    f"Une visite de maintenance est à faire aujourd'hui chez "
                    f"« {client_nom} » "
                    f"(contrat : {contrat.get_periodicite_display()})."
                )
                # WIR176 — `/sav/maintenances/<pk>` n'existe pas côté front
                # (route réelle : `/sav/contrats`, sans deep-link par id
                # aujourd'hui — jamais un paramètre fabriqué).
                link = '/sav/contrats'
                owner = getattr(
                    getattr(contrat, 'installation', None),
                    'technicien_responsable', None)
                _notify_user_or_managers(
                    owner, company, EventType.MAINTENANCE_DUE, title, body,
                    link, objet=objet_de(contrat.client, 'Client'),
                    phrase=('Visite de maintenance due le '
                            f'{contrat.prochaine_visite():%d/%m/%Y}.'))
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: maintenance contrat %s échoué',
                               contrat.pk, exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: maintenance_due société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── SAV_TICKET_BREACHING sweep ────────────────────────────────────────────────

def _sweep_sav_breaching(company):
    """ASAV20 — tickets EN RETARD SLA (drapeau de ``sav.selectors.
    ticket_en_retard_sla``, pauses décomptées), seulement si la société a le
    SLA activé ; UNE notification par ticket et par épisode de retard (le
    drapeau ``sla_breach`` est la clé partagée avec ``scan_sla_breaches`` :
    qui le pose le premier notifie).

    Notifie le technicien responsable ou les managers si absent."""
    try:
        from apps.sav.services import signaler_tickets_en_retard
        today = date.today()
        qs = signaler_tickets_en_retard(company, today)
        count = 0
        for ticket in qs:
            try:
                user = ticket.technicien_responsable
                anciennete = (
                    (today - ticket.date_ouverture).days
                    if ticket.date_ouverture else 0)
                client_nom = (
                    getattr(ticket.client, 'nom', '')
                    or str(ticket.client_id)
                )
                title = 'Ticket SAV en retard'
                body = (
                    f"Le ticket SAV « {ticket.reference} » "
                    f"({client_nom}) a dépassé son délai "
                    f"(ouvert depuis {jours(anciennete)}, "
                    f"priorité : {ticket.get_priorite_display()})."
                )
                # WIR176 — `/sav/tickets/<pk>` n'existe pas côté front ;
                # TicketsPage (`/sav`) consomme `?id=<pk>`.
                link = f'/sav?id={ticket.pk}'
                _notify_user_or_managers(
                    user, company, EventType.SAV_TICKET_BREACHING,
                    title, body, link,
                    objet=objet_de(ticket.client, f'Ticket {ticket.reference}'),
                    phrase=(f'Ticket {ticket.reference} en retard, ouvert le '
                            f'{ticket.date_ouverture or today:%d/%m/%Y}.'))
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: breach ticket %s échoué', ticket.pk,
                               exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: sav_breaching société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── CHANTIER_DUE sweep ───────────────────────────────────────────────────────

def _sweep_chantier_due(company):
    """Chantiers dont la date de pose (règle commune) arrive dans
    CHANTIER_DUE_DAYS jours
    et dont le statut est encore en préparation (signé / matériel / à planifier).

    Notifie le technicien responsable, sinon les managers."""
    try:
        from apps.installations.models import Installation
        from apps.installations.selectors_lot import chantiers_poses_entre
        today = date.today()
        horizon = today + timedelta(days=CHANTIER_DUE_DAYS)
        statuts_planif = [
            Installation.Statut.SIGNE,
            Installation.Statut.MATERIEL_COMMANDE,
            Installation.Statut.A_PLANIFIER,
        ]
        qs = Installation.objects.filter(
            company=company,
            statut__in=statuts_planif,
        ).select_related('client', 'technicien_responsable')
        count = 0
        for chantier, pose_le in _une_par_une(
                chantiers_poses_entre(qs, today, horizon, today)):
            try:
                client_nom = (
                    getattr(chantier.client, 'nom', '')
                    or str(chantier.client_id)
                )
                quand = le_jour(pose_le, today)
                title = 'Chantier à installer bientôt'
                body = (
                    f"Le chantier « {chantier.reference} » "
                    f"(client : {client_nom}) est prévu {quand}. "
                    f"Statut : {chantier.get_statut_display()}."
                )
                # WIR176 — `/installations/<pk>` n'existe pas côté front ;
                # InstallationsPage (`/chantiers`) consomme `?id=<pk>`.
                link = f'/chantiers?id={chantier.pk}'
                if not _reserver_emission(  # ASOC23 — une fois par date de pose
                        company, EventType.CHANTIER_DUE, f'installation:{chantier.pk}',
                        pose_le.isoformat()):
                    continue
                _notify_user_or_managers(  # NT-06 — son technicien d'abord
                    chantier.technicien_responsable, company,
                    EventType.CHANTIER_DUE, title, body, link,
                    objet=objet_de(chantier.client, chantier.reference),
                    phrase=(f'Pose le {pose_le:%d/%m/%Y}, {chantier.reference} '
                            f'({chantier.get_statut_display()}).'))
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: chantier_due %s échoué',
                               chantier.pk, exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: chantier_due société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── FACTURE_OVERDUE sweep (YEVNT3) ────────────────────────────────────────────

def _une_par_une(elements):
    """ACEL75 — chaque élément d'un balayage est traité dans SA transaction :
    le marqueur d'émission (``_reserver_emission``) et la diffusion
    (``notify``) sont validés ensemble ou pas du tout. Une mort du worker entre
    les deux (ou une exception non rattrapée) annule le marqueur : l'alerte
    repart au passage suivant au lieu d'être perdue pour toujours."""
    from django.db import transaction
    for element in elements:
        with transaction.atomic():
            yield element


def _sweep_facture_overdue(company):
    """Factures en retard (échéance dépassée, non payées) → notifie
    l'auteur (`created_by`) de la facture, sinon les managers.

    NT-26 : une alerte par échéance manquée ; ensuite la ligne reste dans
    « À faire » et son texte compte les jours."""
    try:
        from apps.ventes.selectors import factures_echues
        today = date.today()
        qs = factures_echues(company, today=today)
        count = 0
        for facture in _une_par_une(qs):
            try:
                # AARG53 — le retard de la part encore due, pas celui de la
                # date brute. Avant le marqueur : rien à émettre, rien à poser.
                retard = facture.jours_retard
                if not retard:
                    continue
                # WIR176 — `/ventes/factures/<pk>` n'existe pas côté front ;
                # FactureList consomme `?facture=<pk>`.
                link = f'/ventes/factures?facture={facture.pk}'
                client_nom = (
                    getattr(facture.client, 'nom', '')
                    or str(facture.client_id)
                )
                title = 'Facture en retard'
                body = (
                    f"La facture « {facture.reference} » "
                    f"(client : {client_nom}) est en retard de "
                    f"{jours(retard)} "
                    f"(échéance : {facture.echeance_exigible:%d/%m/%Y})."
                )
                ligne = {
                    'objet': objet_de(
                        facture.client, f'Facture {facture.reference}'),
                    'phrase': (f'Facture {facture.reference} en retard de '
                               f'{jours(retard)}.')}
                if not _reserver_emission(
                        company, EventType.FACTURE_OVERDUE,
                        f'facture:{facture.pk}',
                        facture.echeance_exigible.isoformat()
                ) or deja_annoncee(
                        company, EventType.FACTURE_OVERDUE, link=link):
                    mettre_a_jour(company, EventType.FACTURE_OVERDUE,
                                  f'facture:{facture.pk}', title, body, **ligne)
                    continue
                _notify_user_or_managers(
                    facture.created_by, company, EventType.FACTURE_OVERDUE,
                    title, body, link, **ligne)
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: facture_overdue %s échouée',
                               facture.pk, exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: facture_overdue société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── DA_SOUMISE_STALE sweep (VX213) ────────────────────────────────────────────

def _sweep_da_soumise_stale(company):
    """VX213 (d) — réquisitions d'achat (``installations.DemandeAchat``) restées
    SOUMISE au-delà de ``DA_STALE_DAYS`` sans décision → relance les
    approbateurs (managers de la société).

    Miroir de ``_sweep_sav_breaching`` : cross-app lecture seule via le
    sélecteur ``installations.selectors.demandes_achat_soumises_stale`` (jamais
    un import du modèle installations). NT-26 : une alerte par soumission, puis
    la ligne reste dans « À faire » et son texte compte les jours."""
    try:
        from django.utils import timezone as tz
        from apps.installations.selectors import demandes_achat_soumises_stale
    except Exception:  # pragma: no cover — installations indisponible
        logger.warning("sweep da soumise stale : échec ignoré, comportement dégradé", exc_info=True)
        return 0
    try:
        cutoff = tz.now() - timedelta(days=DA_STALE_DAYS)
        qs = demandes_achat_soumises_stale(company, cutoff)
        today = date.today()
        count = 0
        for da in _une_par_une(qs):
            try:
                # WIR176 — `/installations/demandes-achat` n'existe pas côté
                # front (préfixe réel : `/chantiers/…`) ; NT-08 :
                # DemandesAchatList ouvre la demande de `?da=`.
                link = f'/chantiers/demandes-achat?da={da.pk}'
                # Ancienneté depuis la dernière touche (soumission).
                dm = da.date_modification
                if dm is not None:
                    anciennete = (today - tz.localdate(dm)).days
                else:  # pragma: no cover - défensif
                    anciennete = DA_STALE_DAYS
                title = "Demande d'achat en attente d'approbation"
                body = (
                    f"La demande d'achat « {da.reference} » ({da.objet}) est "
                    f"soumise depuis {jours(anciennete)} sans décision."
                )
                ligne = {
                    'objet': f"Demande d'achat {da.reference}",
                    'phrase': (f'« {da.objet} » attend une décision depuis '
                               f'{jours(anciennete)}.')}
                if not _reserver_emission(
                        company, EventType.DA_SOUMISE_STALE, f'da:{da.pk}',
                        tz.localdate(dm).isoformat() if dm else ''
                ) or deja_annoncee(
                        company, EventType.DA_SOUMISE_STALE,
                        link__in=(link, link.replace('?da=', '?demande='))):
                    mettre_a_jour(company, EventType.DA_SOUMISE_STALE,
                                  dossier_du_lien(link), title, body, **ligne)
                    continue
                for mgr in _managers(company, EventType.DA_SOUMISE_STALE):
                    notify(mgr, EventType.DA_SOUMISE_STALE, title,
                           body=body, link=link, company=company, **ligne)
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: da_soumise_stale %s échouée',
                               da.pk, exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: da_soumise_stale société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── SAV_ACTIVITE_DUE sweep (VX209(d) — ZSAV3 déclarée, jamais émise) ─────────

def _sweep_sav_activite_due(company):
    """Activités planifiées (``sav.TicketActiviteAFaire``) dont l'échéance est
    atteinte ou dépassée et qui ne sont pas encore ``fait`` → notifie l'
    utilisateur ``assigne``, sinon les managers de la société (même politique
    « owner d'abord » que les autres sweeps de ce fichier)."""
    try:
        from apps.sav.models import TicketActiviteAFaire
        today = date.today()
        qs = TicketActiviteAFaire.objects.filter(
            company=company, fait=False, echeance__lte=today,
        ).select_related('ticket', 'assigne')
        count = 0
        for taf in _une_par_une(qs):
            try:
                ticket_ref = getattr(taf.ticket, 'reference', '') or str(
                    taf.ticket_id)
                title = 'Activité SAV à échéance'
                body = (
                    f"{taf.get_type_display()} « {taf.titre} » sur le ticket "
                    f"« {ticket_ref} » : à faire pour le "
                    f"{taf.echeance:%d/%m/%Y}."
                )
                # WIR176 — `/sav/tickets/<pk>` n'existe pas côté front ;
                # TicketsPage (`/sav`) consomme `?id=<pk>`.
                link = f'/sav?id={taf.ticket_id}'
                if not _reserver_emission(  # ASOC23 — une fois par échéance
                        company, EventType.SAV_ACTIVITE_DUE, f'activite:{taf.pk}', taf.echeance.isoformat()):
                    continue
                _notify_user_or_managers(
                    taf.assigne, company, EventType.SAV_ACTIVITE_DUE,
                    title, body, link)
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: sav_activite_due %s échouée',
                               taf.pk, exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: sav_activite_due société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── STOCK_EXPIRATION_SOON sweep (VX209(d) — ZSTK2 déclarée, jamais émise) ────

def _sweep_stock_expiration_soon(company):
    """Lots en entrepôt (``stock.LotEntrepot``) avec un reliquat non nul dont
    la péremption arrive dans ``STOCK_EXPIRATION_HORIZON_DAYS`` jours → notifie
    les managers (un lot n'a pas d'owner dédié, même politique que
    ``STOCK_LOW``)."""
    try:
        from apps.stock.models import LotEntrepot
        today = date.today()
        horizon = today + timedelta(days=STOCK_EXPIRATION_HORIZON_DAYS)
        qs = LotEntrepot.objects.filter(
            company=company,
            quantite_restante__gt=0,
            date_peremption__isnull=False,
            date_peremption__gte=today,
            date_peremption__lte=horizon,
        ).select_related('produit')
        # NT-51 — la même péremption, connue par la réception, part déjà avec
        # l'alerte groupée de ``stock.expiration_alerts``.
        from apps.parametres.models import CompanyProfile
        from apps.stock.services import produits_expirant_bientot
        jours = CompanyProfile.lire(company=company).jours_alerte_peremption
        annoncees = {
            (e['produit_id'], e['date_peremption'])
            for e in produits_expirant_bientot(company, jours=jours or 30)}
        count = 0
        for lot in _une_par_une(qs):
            if (lot.produit_id, lot.date_peremption.isoformat()) in annoncees:
                continue
            try:
                produit_nom = getattr(lot.produit, 'nom', '') or str(
                    lot.produit_id)
                title = 'Lot bientôt périmé'
                body = (
                    f"Le lot « {lot.numero_lot} » de « {produit_nom} » "
                    f"({lot.quantite_restante} restant(s)) expire "
                    f"{le_jour(lot.date_peremption, today)}."
                )
                if not _reserver_emission(  # ASOC23 — une fois par péremption
                        company, EventType.STOCK_EXPIRATION_SOON, f'lot:{lot.pk}', lot.date_peremption.isoformat()):
                    continue
                for mgr in resolve_recipients(  # NT-06
                        company, EventType.STOCK_EXPIRATION_SOON):
                    notify(mgr, EventType.STOCK_EXPIRATION_SOON, title,
                           body=body, link='/stock/lots-entrepot', company=company)
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: stock_expiration_soon lot %s échoué',
                               lot.pk, exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: stock_expiration_soon société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── Purge périodique (VX209(c)) ──────────────────────────────────────────────

def _sweep_purge_notifications(company):
    """Table ``Notification`` bornée dans le temps par société : les LUES de
    plus de ``NOTIFICATION_RETENTION_DAYS`` jours sont supprimées (historique
    non requis une fois traitées) ; les NON-LUES du même âge sont ARCHIVÉES.
    NT-50 — un « à faire » sans suite n'est ni l'un ni l'autre, quel que soit
    son âge : lu n'est pas fait. Une ligne archivée n'est jamais supprimée
    (``archived=True`` la retire de ``list()``). Renvoie le nombre de lignes affectées (supprimées +
    archivées)."""
    try:
        from django.utils import timezone as tz
        from .models import Notification
        from .severity import ACTION_EVENT_TYPES
        cutoff = tz.now() - timedelta(days=NOTIFICATION_RETENTION_DAYS)
        anciennes = Notification.objects.filter(
            company=company, created_at__lt=cutoff,
        ).exclude(event_type__in=ACTION_EVENT_TYPES, terminee_le__isnull=True)
        deleted, _ = anciennes.filter(read=True, archived=False).delete()
        archived = anciennes.filter(
            read=False, archived=False).update(archived=True)
        return deleted + archived
    except Exception:  # pragma: no cover
        logger.warning('sweeps: purge_notifications société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


@shared_task(name='notifications.purge_notifications_anciennes')
def purge_notifications_anciennes():
    """VX209(c) — tâche Celery périodique : purge la table ``Notification``
    par société (lues > 60 j supprimées, non-lues > 60 j archivées). Idempotent
    et best-effort par société."""
    total = 0
    for company in _companies():
        try:
            total += _sweep_purge_notifications(company)
        except Exception:  # pragma: no cover
            logger.warning('sweeps: purge_notifications_anciennes société %s échouée',
                           getattr(company, 'pk', None), exc_info=True)
    logger.info('purge_notifications_anciennes: %s ligne(s) affectée(s)', total)
    return total


# ── Annonce sweep (XKB5) ──────────────────────────────────────────────────────

def _sweep_annonces_due(company):
    """Publie les annonces programmées dont l'heure est atteinte (XKB5).

    Idempotent : `publish_annonce` no-op si déjà publiée ; `Annonce.is_due`
    exclut déjà les annonces publiées/non-programmées."""
    try:
        from django.utils import timezone
        from .models import Annonce
        from .services import publish_annonce
        now = timezone.now()
        qs = Annonce.objects.filter(
            company=company, publiee=False,
            date_publication__isnull=False, date_publication__lte=now)
        count = 0
        for annonce in qs:
            try:
                publish_annonce(annonce, now=now)
                count += 1
            except Exception:  # pragma: no cover
                logger.warning('sweeps: annonce %s échouée', annonce.pk,
                               exc_info=True)
        return count
    except Exception:  # pragma: no cover
        logger.warning('sweeps: annonces_due société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── Relance de lecture obligatoire (XKB6) ──────────────────────────────────────

def _sweep_annonce_reminders(company):
    """Relance les non-lecteurs d'annonces à lecture obligatoire (XKB6)."""
    try:
        from .services import sweep_annonce_reminders
        return sweep_annonce_reminders(company)
    except Exception:  # pragma: no cover
        logger.warning('sweeps: annonce_reminders société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


# ── Relance/escalade des approbations en attente (YEVNT9) ──────────────────────

def _sweep_approval_reminders(company):
    """Relance/escalade les approbations en attente au-delà des seuils
    (YEVNT9), pour le moteur automation (SOLMVP19 : compta est sorti)."""
    try:
        from .services import sweep_approval_reminders
        return sweep_approval_reminders(company)
    except Exception:  # pragma: no cover
        logger.warning('sweeps: approval_reminders société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


def _sweep_a_faire_sans_suite(company):
    """NT-41 — rappel puis montée d'un « à faire » laissé sans suite."""
    try:
        from .rappels import relancer
        return relancer(company)
    except Exception:  # pragma: no cover
        logger.warning('sweeps: a_faire_sans_suite société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


def _sweep_workflow_step_reminders(company):
    """NTWFL5 — relance à mi-SLA des étapes BPM (core.WorkflowStepInstance),
    distinct de YEVNT9 ci-dessus (seuils en jours depuis la création)."""
    try:
        from .services import sweep_workflow_step_reminders
        return sweep_workflow_step_reminders(company)
    except Exception:  # pragma: no cover
        logger.warning(
            'sweeps: workflow_step_reminders société %s échouée',
            getattr(company, 'pk', None), exc_info=True)
        return 0


# ── QX31be / CAD132 — filet speed-to-lead des leads chauds non contactés ─────
# CAD132 (audit L3 du 21/09/2026) — le filet regardait la NOTIFICATION
# d'arrivée, pas le lead : il exigeait un score ≥ 70 qu'un lead Meta ne peut
# pas atteindre, un clic « tout marquer comme lu » l'éteignait sans qu'aucun
# appel ait été passé, et son délai se comptait en minutes de PENDULE sur un
# balayage 24 h/24 (il pouvait sonner à 3 h du matin). Il suit désormais
# EXACTEMENT les règles de l'escalade premier-contact
# (`apps/crm/management/commands/escalader_premier_contact.py`) : condition
# « `first_contacted_at` NULL », minutes OUVRÉES
# (`crm.horaires.minutes_ouvrees_entre`), toutes les sources hors miroir
# Odoo, dossiers perdus/opposés/archivés/clos écartés. Ce qui le distingue
# encore d'elle : il ne vise que les leads CHAUDS, et il remonte aux managers.
#
# Seuil de score UNIQUE : 60, le même que la file « leads chauds non
# contactés » (`apps.crm.selectors.leads_chauds_non_contactes`) — un lead est
# « chaud » partout ou nulle part. À recalibrer sur les scores réels de
# production (CADM7), jamais au jugé.
HOT_LEAD_SCORE_THRESHOLD = 60
#: Minutes OUVRÉES sans premier contact au-delà desquelles le filet escalade.
HOT_LEAD_MINUTES_OUVREES = 30
#: Plafond par passage et par société — appliqué APRÈS le tri (les plus chauds,
#: puis les plus anciens), jamais sur un ordre arbitraire de la base.
HOT_LEAD_LOT_MAX = 500
#: Titre de l'escalade — sert aussi de clé d'idempotence : ``HOT_LEAD_UNREAD``
#: est également émis par l'alerte SLA Meta de l'adsengine (PUB68) sous un
#: autre titre, qui ne doit ni éteindre ni doubler ce filet.
HOT_LEAD_TITRE = 'Lead chaud non contacté'
#: Canal de la première prise de contact du protocole : un MESSAGE (ouvert dès
#: 08:30), comme le défaut de `minutes_ouvrees_entre` — la fenêtre et le
#: décompte se lisent sur la même horloge.
_CANAL_PREMIER_CONTACT = 'whatsapp'


def _lead_id_from_link(link):
    """Extrait ``lead`` d'un deep-link « /crm/leads?lead=42 » (ou None)."""
    if not link:
        return None
    import re
    m = re.search(r'[?&]lead=(\d+)', link)
    return int(m.group(1)) if m else None


def _cle_lead(lead_pk):
    return f'lead:{lead_pk}'


def _leads_deja_escalades(company):
    """Ids des leads dont le filet a DÉJÀ sonné (une escalade par lead, comme
    le marqueur de l'escalade premier-contact).

    APAR23 — lus sur le MARQUEUR d'émission (indépendant des préférences de
    canal : in-app coupé, aucune notification ne reste) ; les notifications
    déjà émises avant le marqueur comptent encore (lues ou non : leur état de
    lecture ne décide de rien)."""
    from .models import MarqueurEmissionBalayage, Notification

    ids = set()
    for cle in MarqueurEmissionBalayage.objects.filter(
            company=company, event_type=EventType.HOT_LEAD_UNREAD,
            periode='').values_list('cle', flat=True):
        try:
            ids.add(int(cle.split(':', 1)[1]))
        except (IndexError, ValueError):
            continue
    liens = Notification.objects.filter(
        company=company, event_type=EventType.HOT_LEAD_UNREAD,
        title=HOT_LEAD_TITRE,
    ).values_list('link', flat=True)
    anciens = {i for i in (_lead_id_from_link(lien) for lien in liens) if i} - ids
    # La purge supprime ces lignes après 60 jours : le marqueur les remplace.
    MarqueurEmissionBalayage.objects.bulk_create([
        MarqueurEmissionBalayage(
            company=company, event_type=EventType.HOT_LEAD_UNREAD,
            cle=f'lead:{pk}') for pk in sorted(anciens)], ignore_conflicts=True)
    return ids | anciens


def _sweep_hot_leads(company, now=None):
    """QX31be / CAD132 — escalade les leads CHAUDS jamais contactés au-delà du
    seuil de minutes OUVRÉES, aux managers ET au responsable du dossier.

    * condition : ``first_contacted_at`` NULL — le LEAD, plus la notification
      (« tout marquer comme lu » n'éteint plus rien) ;
    * toutes les sources (Meta, CTWA, site, saisie) sauf le miroir Odoo, dont
      les leads importés ne sont pas des demandes à rappeler ;
    * le balayage écarte LUI-MÊME les leads perdus, « ne plus contacter »,
      archivés et clos (clés de ``STAGES.py``) ;
    * rien ne part hors de la fenêtre ouvrée : le décompte est en minutes
      ouvrées ET l'instant du balayage doit lui-même être ouvré (un lead
      arrivé à 19 h franchit le seuil la nuit, il sonne à l'ouverture) ;
    * tri (score décroissant, puis le plus ancien) AVANT la troncature, et
      les leads déjà escaladés sortent avant elle : jamais un lot de 500
      saturé par des dossiers déjà signalés.

    Idempotent : une escalade par lead. ``now`` fixe l'horloge (tests).
    ``notifications`` est une app satellite, pas l'un des cinq domaines cœur :
    elle lit ``crm.Lead`` directement, comme ``signals.py`` (import local).
    Best-effort par société."""
    from django.conf import settings
    from django.utils import timezone as tz

    try:
        from apps.crm import horaires
        from apps.crm.models import Lead
        from apps.crm.stages import COLD, SIGNED
    except Exception:  # pragma: no cover — crm indisponible
        logger.warning("sweep hot leads : échec ignoré, comportement dégradé", exc_info=True)
        return 0

    maintenant = now or tz.now()
    if not horaires.est_dans_fenetre(
            maintenant, company, canal=_CANAL_PREMIER_CONTACT):
        return 0
    score_min = getattr(
        settings, 'HOT_LEAD_SCORE_THRESHOLD', HOT_LEAD_SCORE_THRESHOLD)
    minutes = getattr(
        settings, 'HOT_LEAD_MINUTES_OUVREES', HOT_LEAD_MINUTES_OUVREES)

    candidats = Lead.objects.filter(
        company=company, first_contacted_at__isnull=True,
        perdu=False, ne_plus_contacter=False, is_archived=False,
        score__gte=score_min,
        # Une minute ouvrée n'est jamais plus longue qu'une minute de pendule :
        # un lead arrivé depuis moins de `minutes` ne peut pas être en retard.
        date_creation__lte=maintenant - timedelta(minutes=minutes),
    ).exclude(
        source=Lead.Source.ODOO_IMPORT_TEST,
    ).exclude(
        stage__in=[SIGNED, COLD],
    ).exclude(
        pk__in=_leads_deja_escalades(company),
    ).select_related('owner').order_by(
        '-score', 'date_creation', 'pk')[:HOT_LEAD_LOT_MAX]

    posted = 0
    managers = None
    with horaires.cache_local():
        for lead in _une_par_une(candidats):
            try:
                ecoulees = horaires.minutes_ouvrees_entre(
                    lead.date_creation, maintenant, company,
                    canal=_CANAL_PREMIER_CONTACT)
            except Exception:  # noqa: BLE001 — un lead en échec n'arrête rien (D-ENF22-BLE001)
                logger.warning('sweeps: hot_leads calcul échoué (lead %s)',
                               lead.pk, exc_info=True)
                continue
            if ecoulees <= minutes:
                continue
            # APAR23 — une escalade par lead, réservée AVANT la diffusion.
            if not _reserver_emission(
                    company, EventType.HOT_LEAD_UNREAD, _cle_lead(lead.pk)):
                continue
            if managers is None:
                managers = _managers(company, EventType.HOT_LEAD_UNREAD)
            destinataires = list(managers)
            owner = getattr(lead, 'owner', None)
            if owner is not None and owner.pk not in {
                    u.pk for u in destinataires}:
                destinataires.append(owner)
            body = (f'Ce prospect très intéressé attend un premier contact '
                    f'depuis {ecoulees} minutes de travail (objectif : '
                    f'{minutes}). Appelez-le maintenant.')
            lien = f'/crm/leads?lead={lead.pk}'
            for utilisateur in destinataires:
                notify(utilisateur, EventType.HOT_LEAD_UNREAD, HOT_LEAD_TITRE,
                       body, link=lien, company=company,
                       objet=objet_de(lead, 'Prospect sans nom'), phrase=body)
                posted += 1
    return posted


# ── VX210 — réveil actif des items snoozés (activités VX85 + approbations
# VX210(b)), déclenché par l'échéance OU par un événement métier (VX210(c)).

def _sweep_reveiller_snoozes_activites(company):
    """VX210(a)/(c) — réveille les `records.Activity` snoozées de `company`.

    `records` est une app de FONDATION : ce sweep VIT côté `notifications`
    (satellite) et appelle `records.services.reveiller_snoozes` — jamais
    l'inverse (records n'importe jamais `apps.notifications` pour SA propre
    tâche planifiée)."""
    try:
        from apps.records import services as records_services
        return records_services.reveiller_snoozes(company)
    except Exception:  # pragma: no cover - défensif
        logger.warning('sweeps: reveiller_snoozes (activités) société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


def _sweep_reveiller_snoozes_approbations(company):
    """VX210(b) — réveille les `SnoozedItem` (approbations snoozées depuis
    « Ma file ») échus : supprime la ligne (redevient visible immédiatement)
    et notifie légèrement le propriétaire. Idempotent (une ligne supprimée ne
    peut plus matcher au prochain passage)."""
    try:
        from django.utils import timezone

        from .models import SnoozedItem
        today = timezone.now().date()
        rows = list(SnoozedItem.objects.filter(
            company=company, snoozed_until__lte=today).select_related('user'))
        for item in rows:
            try:
                notify(
                    item.user, EventType.SNOOZE_REVEIL,
                    "De retour : une approbation attend votre décision",
                    link=f'/approbations?source={item.source}', company=company)
            except Exception:  # pragma: no cover - défensif
                logger.warning(
                    "sweep reveiller snoozes approbations : échec ignoré, comportement dégradé", exc_info=True)
        if rows:
            SnoozedItem.objects.filter(id__in=[r.id for r in rows]).delete()
        return len(rows)
    except Exception:  # pragma: no cover - défensif
        logger.warning('sweeps: reveiller_snoozes (approbations) société %s échouée',
                       getattr(company, 'pk', None), exc_info=True)
        return 0


@shared_task(name='notifications.reveiller_snoozes')
def reveiller_snoozes():
    """VX210 — sweep dédié (cadence propre, comme `sweep_hot_leads`) : réveille
    les items snoozés (activités VX85/VX210(c) + approbations VX210(b)) de
    TOUTES les sociétés, échéance ou déclencheur métier, et publie les annonces
    programmées échues (ACEL76). Best-effort par
    société ; renvoie le nombre total d'items réveillés."""
    total = 0
    for company in _companies():
        try:
            total += _sweep_reveiller_snoozes_activites(company)
            total += _sweep_reveiller_snoozes_approbations(company)
            # ACEL76 — annonces programmées : demi-heure, jours chômés compris.
            total += _sweep_annonces_due(company)
        except Exception:  # pragma: no cover
            logger.warning('sweeps: reveiller_snoozes société %s échouée',
                           getattr(company, 'pk', None), exc_info=True)
    logger.info('reveiller_snoozes: %s item(s) réveillé(s)', total)
    return total


@shared_task(name='notifications.livrer_differees')
def livrer_differees(now=None):
    """N1 — livre les notifications DIFFÉRÉES arrivées à échéance (émises hors
    de la fenêtre de travail de leur société, `services.notify`). Toutes les
    5 minutes : une notification de nuit arrive au plus 5 minutes après
    l'ouverture. Idempotent (réclamation atomique par ligne), best-effort."""
    from .services import livrer_notifications_differees
    from .envois import relayer
    total = livrer_notifications_differees(now=now)
    relayer(now)  # NT-42
    logger.info('livrer_differees: %s notification(s) livrée(s)', total)
    return total


@shared_task(name='notifications.envoyer_apres_retouches')
def envoyer_apres_retouches(pk, touchee):
    """NT-28 — l'envoi d'une ligne, une minute après sa dernière retouche."""
    from .regroupement import envoyer
    return envoyer(pk, touchee)


@shared_task(name='notifications.sweep_hot_leads')
def sweep_hot_leads(now=None):
    """QX31be / CAD132 — balayage rapide (toutes les 15 min) : escalade les
    leads chauds jamais contactés au-delà du seuil de minutes OUVRÉES — et
    seulement pendant la fenêtre ouvrée de chaque société, même si le beat
    tourne 24 h/24. Best-effort par société."""
    total = 0
    for company in _companies():
        try:
            total += _sweep_hot_leads(company, now=now)
        except Exception:  # pragma: no cover
            logger.warning('sweeps: hot_leads société %s échouée',
                           getattr(company, 'pk', None), exc_info=True)
    logger.info('sweep_hot_leads: %s escalade(s)', total)
    return total


# ── Tâche Celery Beat ─────────────────────────────────────────────────────────

@shared_task(name='notifications.sweep_daily')
def sweep_daily():
    """Balayage quotidien des EventTypes « morts » (FG1).

    Pour chaque société active : garanties expirantes, maintenances dues,
    tickets SAV en rupture de délai, chantiers à venir, factures en retard
    (YEVNT3), relances de lecture
    obligatoire en retard (XKB6), relances/escalades d'approbations en
    attente (YEVNT9), relances à mi-SLA des étapes BPM (NTWFL5), demandes
    d'achat soumises non décidées (VX213), activités SAV à échéance et lots
    bientôt périmés (VX209(d)).
    Best-effort par société ; renvoie le total de notifications émises."""
    total = 0
    for company in _companies():
        if not is_jour_ouvre(localdate(), company):
            continue  # ASOC22 — rien un jour chômé de la société.
        try:
            total += _sweep_warranty_expiring(company)
            total += _sweep_maintenance_due(company)
            total += _sweep_sav_breaching(company)
            total += _sweep_chantier_due(company)
            total += _sweep_facture_overdue(company)
            total += _sweep_annonce_reminders(company)
            total += _sweep_approval_reminders(company)
            total += _sweep_a_faire_sans_suite(company)
            total += _sweep_workflow_step_reminders(company)
            total += _sweep_da_soumise_stale(company)
            total += _sweep_sav_activite_due(company)
            total += _sweep_stock_expiration_soon(company)
        except Exception:  # pragma: no cover
            logger.warning('sweeps: société %s échouée globalement',
                           getattr(company, 'pk', None), exc_info=True)
    logger.info('sweep_daily: %s notification(s) émise(s)', total)
    return total
