"""
Helpers SAV — arithmétique de garantie (sans dépendance externe).

`add_months` ajoute un nombre de mois à une date en restant dans la stdlib
(calendar), avec recadrage du jour pour les fins de mois (ex. 31 jan + 1 mois
→ 28/29 fév). Sert au calcul des dates de fin de garantie des équipements.
"""
import json
import logging
import os

import requests
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

logger = logging.getLogger(__name__)


# ── Point d'entrée cross-app : ajout au parc installé (sav.Equipement) ───────
# Les autres apps (installations) poussent un équipement dans le parc à travers
# ce service plutôt qu'en important `apps.sav.models` directement (voir CLAUDE.md,
# règle de modularité). Comportement identique à la création inline d'origine.

def create_equipement_from_serial(*, company, produit, installation,
                                  numero_serie, date_pose, created_by):
    """Crée un Equipement au parc, recalcule ses garanties et le sauve. Renvoie
    l'équipement créé. Écriture identique au bloc inline d'origine."""
    from .models import Equipement
    equip = Equipement.objects.create(
        company=company, produit=produit, installation=installation,
        numero_serie=numero_serie, date_pose=date_pose, created_by=created_by)
    equip.recompute_garanties()
    equip.save(update_fields=[
        'date_fin_garantie', 'date_fin_garantie_production'])
    return equip


def creer_equipement_import(company, champs, *, produit, installation,
                            user=None):
    """AUD517 — point d'entrée d'ÉCRITURE de l'import de parc (dataimport).

    Le bloc ``equipements`` de ``apps.dataimport.services`` faisait
    ``Equipement.objects.create(...)`` en important ``apps.sav.models``
    directement. Trois conséquences mesurées :

    * ``recompute_garanties()`` n'était jamais appelé → ``date_fin_garantie``
      restait NULL et TOUT le parc importé était classé hors garantie ;
    * ``equipement_token`` (QR FG85) n'était jamais posé → le parc importé
      était invisible au scan QR du SAV ;
    * la pré-vérification de doublon portait sur
      ``(company, produit, installation, numero_serie)`` alors que la
      contrainte DB réelle est ``(company, numero_serie)`` — plus étroite :
      deux lignes de même série sur des produits/chantiers différents
      passaient la garde puis levaient un ``IntegrityError`` capable
      d'annuler TOUT le lot déjà importé.

    Cette fonction fait les trois : garde de doublon ALIGNÉE sur la contrainte
    DB, création + garanties + jeton QR dans UNE transaction, et
    ``IntegrityError`` capturé (course entre deux lignes du même lot) rendu
    comme un ``'doublon'`` de LIGNE — jamais une explosion du lot.

    ``champs`` = colonnes déjà mappées/nettoyées (numero_serie, date_pose…).
    Retourne ``('cree'|'doublon'|'erreur', message|None)`` — même contrat que
    ``creer_vehicule_import``/``creer_contrat_import`` (ARC13/XFLT22)."""
    from .models import Equipement

    champs = dict(champs or {})
    numero_serie = (champs.get('numero_serie') or '').strip() \
        if isinstance(champs.get('numero_serie'), str) \
        else champs.get('numero_serie')

    # Garde alignée sur la contrainte DB réelle (company, numero_serie).
    if numero_serie and Equipement.objects.filter(
            company=company, numero_serie=numero_serie).exists():
        return 'doublon', None

    try:
        with transaction.atomic():
            equipement = Equipement.objects.create(
                company=company, produit=produit, installation=installation,
                created_by=user if getattr(user, 'pk', None) else None,
                **champs)
            equipement.recompute_garanties()
            # FG85 — même valeur que ``Equipement.set_token`` ; posée ici dans
            # la MÊME écriture que les garanties (une seule sauvegarde).
            equipement.equipement_token = f'EQUIP:{equipement.pk}'
            equipement.save(update_fields=[
                'date_fin_garantie', 'date_fin_garantie_production',
                'equipement_token'])
    except IntegrityError:
        # Course entre deux lignes du MÊME lot (la garde ci-dessus a lu avant
        # l'insertion de la précédente) : la ligne est un doublon, le lot
        # continue — le savepoint annule cette ligne seule.
        return 'doublon', None
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning("sav.creer_equipement_import : exception ignorée", exc_info=True)
        return 'erreur', str(exc)

    return 'cree', None


def ensure_equipement_for_bom_line(*, company, produit, installation,
                                   date_pose, created_by):
    """FG70 — garantit qu'AU MOINS UN Equipement (sans n° de série) existe au
    parc pour la paire (chantier, produit). IDEMPOTENT : si un équipement de ce
    produit existe déjà pour ce chantier (avec ou sans série), ne crée rien et
    renvoie ``(equipement_existant, False)``. Sinon crée un équipement
    serial-less daté de ``date_pose`` (garanties recalculées) et renvoie
    ``(equipement, True)``.

    Sert au balayage de la nomenclature gelée (`Installation.bom`) à la
    réception : la couverture de garantie ne dépend plus d'un technicien qui
    pense à saisir chaque n° de série. Le n° de série reste optionnel et peut
    être renseigné plus tard sur l'équipement créé."""
    from .models import Equipement
    existing = (Equipement.objects
                .filter(company=company, installation=installation,
                        produit=produit)
                .first())
    if existing is not None:
        return existing, False
    equip = create_equipement_from_serial(
        company=company, produit=produit, installation=installation,
        numero_serie=None, date_pose=date_pose, created_by=created_by)
    return equip, True


#: ACHT45 (D-ACHT-1 a) — types de catégorie qui n'entrent PAS au parc SAV à
#: la réception : prestations et consommables (câbles, structures,
#: protections, accessoires). Une catégorie sans type entre (historique).
TYPES_HORS_PARC = frozenset(
    {'service', 'cable', 'structure', 'protection', 'accessoire'})


def sweep_bom_to_parc(*, installation, company, date_pose, created_by,
                      resolve_produit):
    """FG70 — balaye la nomenclature gelée du chantier (`installation.bom`) et
    garantit un Equipement de parc (sans n° de série) par ligne de BoM ayant un
    produit catalogue. IDEMPOTENT et ADDITIF : ne duplique jamais un équipement
    déjà présent pour une paire (chantier, produit) — un re-passage à
    « Réceptionné » ne crée rien de neuf.

    ``resolve_produit(produit_id)`` est fourni par l'appelant (installations)
    pour résoudre le produit catalogue scopé société sans coupler les apps. Les
    lignes sans ``produit_id``, ou dont le produit est introuvable, sont
    ignorées (on ne crée pas d'équipement pour une ligne libre).

    Renvoie un dict-résumé pour la note de remise / la section PDF :
      {'crees': int, 'existants': int, 'lignes': [
          {'designation': str, 'cree': bool}, ...]}.
    """
    bom = getattr(installation, 'bom', None) or []
    crees = 0
    existants = 0
    lignes = []
    # ACHT46 — une entrée par produit, quantité cumulée des lignes.
    ordre = []
    quantites = {}
    designations = {}
    for ligne in bom:
        produit_id = (ligne or {}).get('produit_id')
        if not produit_id:
            continue
        if produit_id not in quantites:
            ordre.append(produit_id)
            quantites[produit_id] = 0
            designations[produit_id] = ligne.get('designation')
        quantites[produit_id] += _quantite_ligne(ligne)
    for produit_id in ordre:
        produit = resolve_produit(produit_id)
        if produit is None:
            continue
        # ACHT45 (D-ACHT-1 a) — seuls les biens à garantie suivis à l'unité
        # entrent au parc ; une catégorie non typée entre toujours.
        categorie = getattr(produit, 'categorie', None)
        if getattr(categorie, 'type_equipement', None) in TYPES_HORS_PARC:
            continue
        created = _balayer_produit(
            company=company, installation=installation, produit=produit,
            quantite_ligne=quantites[produit_id], date_pose=date_pose,
            created_by=created_by)
        designation = (designations[produit_id]
                       or getattr(produit, 'nom', '') or '')
        lignes.append({'designation': designation, 'cree': created})
        if created:
            crees += 1
        else:
            existants += 1
    return {'crees': crees, 'existants': existants, 'lignes': lignes}


def _quantite_ligne(ligne):
    """Quantité entière (≥ 1) d'une ligne de nomenclature."""
    from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
    try:
        qte = int(Decimal(str((ligne or {}).get('quantite') or 1)).quantize(
            Decimal('1'), rounding=ROUND_HALF_UP))
    except (InvalidOperation, ValueError):
        qte = 1
    return max(qte, 1)


def _equipements_produit(company, installation, produit):
    """(séries relevées, placeholders sans série) du chantier pour ce produit,
    hors équipements mis au rebut."""
    from django.db.models import Q

    from .models import Equipement
    base = Equipement.objects.filter(
        company=company, installation=installation, produit=produit,
        mis_au_rebut=False)
    sans_serie = Q(numero_serie__isnull=True) | Q(numero_serie='')
    return base.exclude(sans_serie), base.filter(sans_serie).order_by('pk')


def _balayer_produit(*, company, installation, produit, quantite_ligne,
                     date_pose, created_by):
    """ACHT46 — état cible du parc d'un (chantier, produit) à la réception,
    indépendant de l'ordre réception / relevé : les séries relevées AVANT la
    réception (datées du jour du relevé ou de la pose réelle — ACHT125) sont
    recalées à la réception, et un placeholder sans série existe tant que les séries
    relevées sont moins nombreuses que la quantité de la ligne. Renvoie True
    si un équipement a été créé."""
    series, placeholders = _equipements_produit(company, installation, produit)
    nb_series = series.count()
    if date_pose:
        for eq in series.filter(garantie_plancher__isnull=True):  # ACSV55
            machine = {getattr(installation, 'date_pose_reelle', None),  # ACHT125
                       eq.date_creation and timezone.localtime(eq.date_creation).date()}
            if eq.date_pose and eq.date_pose in machine and eq.date_pose != date_pose:
                eq.date_pose = date_pose
                eq.recompute_garanties()
                eq.save(update_fields=[
                    'date_pose', 'date_fin_garantie',
                    'date_fin_garantie_production'])
    if placeholders.exists() or nb_series >= quantite_ligne:
        return False
    create_equipement_from_serial(
        company=company, produit=produit, installation=installation,
        numero_serie=None, date_pose=date_pose, created_by=created_by)
    return True


def assurer_equipement_chantier(*, company, installation, produit,
                                numero_serie, quantite_ligne, date_pose,
                                created_by):
    """ACHT46 — ÉCRIVAIN UNIQUE du parc d'un chantier : le relevé d'une série
    remplit le placeholder sans série de (chantier, produit) quand c'est la
    dernière série attendue de la ligne, sinon crée l'équipement et laisse le
    placeholder. Garde de doublon alignée sur la contrainte DB
    ``(company, numero_serie)`` + savepoint : jamais d'exception.

    Renvoie ``('cree'|'rempli'|'doublon', equipement)``."""
    from .models import Equipement

    numero_serie = (numero_serie or '').strip() or None
    if numero_serie:
        existant = Equipement.objects.filter(
            company=company, numero_serie=numero_serie).first()
        if existant is not None:
            return 'doublon', existant
    series, placeholders = _equipements_produit(company, installation, produit)
    placeholder = placeholders.first() if numero_serie else None
    quantite_ligne = max(int(quantite_ligne or 1), 1)
    try:
        with transaction.atomic():
            if placeholder is not None and series.count() + 1 >= quantite_ligne:
                placeholder.numero_serie = numero_serie
                placeholder.save(update_fields=['numero_serie'])
                return 'rempli', placeholder
            equip = create_equipement_from_serial(
                company=company, produit=produit, installation=installation,
                numero_serie=numero_serie, date_pose=date_pose,
                created_by=created_by)
            return 'cree', equip
    except IntegrityError:
        existant = Equipement.objects.filter(
            company=company, numero_serie=numero_serie).first()
        return 'doublon', existant


def recaler_garanties_chantier(*, company, installation, ancienne_date,
                               nouvelle_date):
    """ACHT46 — la date de réception d'un chantier est corrigée : les
    équipements datés de l'ANCIENNE date passent à la nouvelle (garanties
    recalculées) ; un équipement dont la date a été modifiée à la main est
    intact. Renvoie le nombre d'équipements recalés."""
    from .models import Equipement

    if not nouvelle_date or ancienne_date == nouvelle_date:
        return 0
    recales = 0
    for eq in Equipement.objects.filter(
            company=company, installation=installation,
            date_pose=ancienne_date, mis_au_rebut=False,
            garantie_plancher__isnull=True):  # ACSV55
        eq.date_pose = nouvelle_date
        eq.recompute_garanties()
        eq.save(update_fields=[
            'date_pose', 'date_fin_garantie', 'date_fin_garantie_production'])
        recales += 1
    return recales


def assign_technicien_auto(*, company):
    """XSAV9 — Choisit le technicien actif le MOINS chargé (nb de tickets
    ouverts assignés) pour une affectation automatique.

    Renvoie l'utilisateur choisi, ou None si aucun technicien actif éligible
    (repli : le ticket reste sans affectation — comportement OFF inchangé).
    Un technicien = tout utilisateur ACTIF de la société ayant déjà été
    assigné à au moins un ticket (participe au pool de charge) — ce périmètre
    évite d'affecter un compte administratif jamais destiné au terrain.
    """
    from django.contrib.auth import get_user_model
    from django.db.models import Count, Q
    from .models import Ticket

    User = get_user_model()

    candidats = list(
        User.objects.filter(
            company=company, is_active=True,
            tickets_techniques__isnull=False,
        ).distinct()
        .annotate(
            nb_ouverts=Count(
                'tickets_techniques',
                filter=Q(
                    tickets_techniques__statut__in=Ticket.OPEN_STATUTS,
                    tickets_techniques__annule=False),
            ),
        )
        .order_by('nb_ouverts', 'id'))

    return candidats[0] if candidats else None


def technicien_a_la_creation(company):
    """XSAV9 — technicien à poser sur un ticket NEUF, AVANT son INSERT
    (la notification de création le voit), pour toute porte de création.

    ``None`` quand le réglage société ``affectation_auto_sav`` est éteint
    (défaut) ou qu'aucun technicien n'est éligible."""
    from .models import SavSlaSettings

    if not SavSlaSettings.get(company).affectation_auto_sav:
        return None
    return assign_technicien_auto(company=company)


# ── AUD519 — Échéance SLA posée par TOUS les producteurs de tickets ─────────
# Avant AUD519, ``TicketViewSet.perform_create`` était le SEUL point qui
# calculait ``sla_due_at`` : tous les autres producteurs (WhatsApp, alias
# e-mail, QR public, visites préventives, monitoring, tâche projet, NCR,
# escalade d'alarme onduleur) créaient un Ticket sans échéance. Or
# ``recompute_sla_breach`` ne calcule JAMAIS ``sla_due_at`` s'il est None :
# ces tickets étaient silencieusement exclus des scans quotidiens — SLA
# purement décoratif sur tous les canaux non manuels.
# Une seule implémentation vit ici ; la vue s'y branche aussi.

def resolution_days_pour(company, client, priorite):
    """XSAV7 — délai de résolution (jours), précédence inchangée : override
    du contrat de maintenance ACTIF du client > ``sla_par_priorite`` >
    défauts société. Extrait tel quel de ``TicketViewSet``."""
    from .models import ContratMaintenance, SavSlaSettings

    sla = SavSlaSettings.get(company)
    contrat = ContratMaintenance.actif_pour_client(client)
    if contrat is not None and contrat.sla_resolution_days is not None:
        return contrat.sla_resolution_days
    _, resolution_days = sla.days_for(priorite)
    return resolution_days


def response_days_pour(company, client, priorite):
    """ASAV19 — délai de PREMIÈRE RÉPONSE (jours), même précédence que la
    résolution : override du contrat de maintenance ACTIF du client >
    ``sla_par_priorite`` (``response``) > défaut société."""
    from .models import ContratMaintenance, SavSlaSettings

    sla = SavSlaSettings.get(company)
    contrat = ContratMaintenance.actif_pour_client(client)
    if contrat is not None and contrat.sla_response_days is not None:
        return contrat.sla_response_days
    response_days, _ = sla.days_for(priorite)
    return response_days


def compute_sla_reponse_due_at(company, client, priorite, date_ouverture):
    """ASAV19 — échéance de PREMIÈRE RÉPONSE, ou None quand la société n'a
    pas activé le SLA. Même service et même calendrier (jours ouvrés si
    ``sla_jours_ouvres``) que l'échéance de résolution."""
    from datetime import timedelta

    from .models import SavSlaSettings

    sla = SavSlaSettings.get(company)
    # ASAV57 (D-ASAV-5 Q2 a) — l'interrupteur ``sla_breach_enabled`` ne
    # gouverne plus que les NOTIFICATIONS : l'échéance est toujours calculée.
    jours = response_days_pour(company, client, priorite)
    if jours is None:
        return None
    if sla.sla_jours_ouvres:  # ASOC80 — calendrier de la société (n = 0 : inchangé)
        from apps.notifications.calendar_utils import ajouter_jours_ouvres
        return ajouter_jours_ouvres(date_ouverture, jours, company) if jours else date_ouverture
    return date_ouverture + timedelta(days=jours)


def poser_premiere_reponse(ticket, at=None):
    """ASAV19 — pose ``date_premiere_reponse`` UNE seule fois, à la première
    réponse réelle au client (e-mail, appel abouti, note visible client,
    action manuelle). Renvoie True si elle vient d'être posée."""
    if ticket.date_premiere_reponse is not None:
        return False
    ticket.date_premiere_reponse = at or timezone.now()
    ticket.save(update_fields=['date_premiere_reponse'])
    return True


def compute_sla_due_at(company, client, priorite, date_ouverture, depart=None):
    """FG81/XSAV5/XSAV7 — DATE de l'échéance (voir ``compute_sla_echeance``)."""
    return compute_sla_echeance(
        company, client, priorite, date_ouverture, depart=depart)[0]


def compute_sla_echeance(company, client, priorite, date_ouverture,
                         depart=None):
    """ASAV21 — ``(date, horodatage)`` de l'échéance SLA de résolution.

    L'horodatage (datetime AWARE, fuseau métier) n'existe que sur le chemin
    HEURES ouvrées (NTSRV11) — ``None`` sur le chemin en jours, où seule la
    date compte. ``(None, None)`` sans SLA activé.

    FG81/XSAV5/XSAV7 — échéance SLA cible, ou None quand la société n'a pas
    activé ``sla_breach_enabled``. Logique extraite telle quelle de
    ``TicketViewSet._compute_sla_due_at`` (jours ouvrés si ``sla_jours_ouvres``,
    calendaires sinon).

    NTSRV11 — quand la société a activé ``sla_heures_ouvrees_actif`` ET que la
    priorité porte un SLA en HEURES (``sla_par_priorite[<priorité>]
    ['resolution_heures']``), l'échéance est calculée en heures OUVRÉES
    (fenêtre intra-journée incluse) et la DATE obtenue est renvoyée. Aucune
    configuration existante ne porte cette clé : sans elle, le calcul en
    jours est strictement inchangé."""
    from datetime import timedelta

    from .models import SavSlaSettings

    sla = SavSlaSettings.get(company)
    # ASAV57 (D-ASAV-5 Q2 a) — l'échéance est TOUJOURS calculée ;
    # ``sla_breach_enabled`` ne gouverne plus que les notifications (scan,
    # pré-alerte, escalade).

    # NTSRV11 — chemin HEURES ouvrées (opt-in double : flag + clé de priorité).
    if sla.sla_heures_ouvrees_actif:
        heures = sla.heures_for(priorite)
        if heures is not None:
            from .selectors import echeance_sla_heures_ouvrees
            echeance = echeance_sla_heures_ouvrees(
                company, depart or _depart_sla(date_ouverture, sla), heures)
            if echeance is not None:
                # ASAV21 — heure murale locale → horodatage aware.
                if timezone.is_naive(echeance):
                    echeance = timezone.make_aware(
                        echeance, timezone.get_current_timezone())
                return timezone.localtime(echeance).date(), echeance

    resolution_days = resolution_days_pour(company, client, priorite)
    if sla.sla_jours_ouvres:  # ASOC80 — calendrier de la société (n = 0 : inchangé)
        from apps.notifications.calendar_utils import ajouter_jours_ouvres as plus_ouvres
        return (plus_ouvres(date_ouverture, resolution_days, company) if resolution_days else date_ouverture), None
    return date_ouverture + timedelta(days=resolution_days), None


def _depart_sla(date_ouverture, sla):
    """NTSRV11 — instant de DÉPART du décompte, en heure MURALE locale :
    l'heure courante quand le ticket est ouvert aujourd'hui, sinon
    l'ouverture de la fenêtre ce jour-là (une date seule ne porte pas
    d'heure)."""
    from .selectors import combiner_heure_locale

    maintenant = timezone.localtime()
    if date_ouverture == maintenant.date():
        return maintenant.replace(tzinfo=None)
    return combiner_heure_locale(
        date_ouverture, sla.horaires_effectifs()['debut'])


def poser_sla_due_at(ticket, *, persister=True):
    """AUD519 — pose ``sla_due_at`` sur un ticket FRAÎCHEMENT créé par un
    producteur automatique, exactement comme le chemin manuel.

    No-op si l'échéance est déjà posée, si la société n'a pas activé le SLA,
    ou si le ticket n'a pas de société. La ``couverture`` n'est
    DÉLIBÉRÉMENT pas figée ici : sur le chemin manuel elle reste
    ``a_determiner`` et se calcule à la lecture
    (``TicketSerializer.couverture_proposee``) et à la facturation
    (``couverture_calculee``) — la figer à la création divergerait du chemin
    manuel et gèlerait une couverture contrat qui peut expirer d'ici là
    (AUD502). Renvoie le ticket."""
    if ticket is None or ticket.sla_due_at or ticket.company_id is None:
        return ticket
    due, echeance_at = compute_sla_echeance(
        ticket.company, ticket.client, ticket.priorite,
        ticket.date_ouverture or timezone.localdate())
    if due is None:
        return ticket
    ticket.sla_due_at = due
    ticket.sla_echeance_at = echeance_at
    # ASAV19 — l'échéance de première réponse naît avec celle de résolution.
    ticket.sla_reponse_due_at = compute_sla_reponse_due_at(
        ticket.company, ticket.client, ticket.priorite,
        ticket.date_ouverture or timezone.localdate())
    if persister:
        ticket.save(update_fields=[
            'sla_due_at', 'sla_echeance_at', 'sla_reponse_due_at'])
    return ticket


#: CIQ642 — chantiers et régimes pour lesquels un arrêt d'exploitation se
#: notifie au distributeur (accord) ou aux services de l'énergie
#: (autorisation) : décret 2.25.100 art. 28. Les codes sont ceux stockés par
#: ``installations.Installation.regime_8221``.
REGIMES_NOTIFICATION_ARRET = ('accord_raccordement', 'autorisation_anre')
TYPE_CHANTIER_NOTIFICATION_ARRET = 'industriel'

#: CIQ642 — la prochaine action posée sur le dossier 82-21.
ACTION_NOTIFIER_ARRET = (
    "Notifier l'arrêt de l'installation au distributeur "
    '(décret 2.25.100 art. 28)')


def notifier_arret_installation(ticket):
    """CIQ642 — un ticket marqué « installation à l'arrêt » sur un chantier
    ``industriel`` dont le régime est accord ou autorisation pose, sur son
    dossier 82-21, la prochaine action « Notifier l'arrêt de l'installation au
    distributeur ». Aucun envoi, aucun délai inventé ; une seule fois (la
    façade ventes est idempotente) ; chantier résidentiel ou agricole, ticket
    sans chantier, régime autre ou dossier absent : rien, sans erreur.
    Lecture du chantier par ``installations.selectors``, écriture par
    ``ventes.services`` (jamais un import de modèle). Rend le dossier touché
    ou ``None``."""
    if not getattr(ticket, 'arret_installation', False):
        return None
    if ticket.installation_id is None or ticket.company_id is None:
        return None
    from apps.installations.selectors import installation_scoped
    from apps.ventes.services import ajouter_action_dossier_8221

    chantier = installation_scoped(ticket.company, ticket.installation_id)
    if (chantier is None
            or chantier.type_installation != TYPE_CHANTIER_NOTIFICATION_ARRET
            or chantier.regime_8221 not in REGIMES_NOTIFICATION_ARRET):
        return None
    return ajouter_action_dossier_8221(
        chantier.pk, ACTION_NOTIFIER_ARRET, company=ticket.company)


def create_corrective_ticket(*, company, client, installation, description,
                             created_by):
    """F16 — crée un ticket SAV correctif (référence sans collision via
    l'utilitaire commun). Renvoie le ticket créé. Identique au bloc inline."""
    from apps.ventes.utils.references import create_with_reference
    from .models import Ticket

    def _create(ref):
        return Ticket.objects.create(
            technicien_responsable=technicien_a_la_creation(company),
            company=company, reference=ref, client=client,
            installation=installation, type=Ticket.Type.CORRECTIF,
            description=description, created_by=created_by)
    # AUD519 — même échéance SLA que le chemin manuel.
    return poser_sla_due_at(
        create_with_reference(Ticket, 'SAV', company, _create))


def creer_ticket_preventif(*, company, client, installation, description,
                           created_by=None,
                           priorite=None):
    """WIR88 — crée un ticket SAV PRÉVENTIF (référence sans collision).

    Fonction FINE appelée depuis ``apps.monitoring.services`` (frontière
    cross-app : monitoring ne connaît QUE cette fonction, jamais ``sav.models``).
    ``client`` doit être déjà résolu par l'appelant. ``priorite`` par défaut =
    HAUTE. Référence via l'utilitaire commun (jamais ``count()+1``). Renvoie le
    ``Ticket`` créé."""
    from apps.ventes.utils.references import create_with_reference
    from .models import Ticket

    if priorite is None:
        priorite = Ticket.Priorite.HAUTE

    def _create(ref):
        return Ticket.objects.create(
            technicien_responsable=technicien_a_la_creation(company),
            company=company, reference=ref, client=client,
            installation=installation, type=Ticket.Type.PREVENTIF,
            statut=Ticket.Statut.NOUVEAU, priorite=priorite,
            description=description, created_by=created_by)
    # AUD519 — même échéance SLA que le chemin manuel.
    return poser_sla_due_at(
        create_with_reference(Ticket, 'SAV', company, _create))


def create_ticket_from_projet_tache(*, company, client, description):
    """ZPRJ11 — crée un ticket SAV CORRECTIF depuis une tâche de projet.

    Fonction FINE appelée depuis ``apps.gestion_projet.services`` (frontière
    cross-app : gestion_projet ne connaît QUE cette fonction, jamais
    ``sav.models``). ``client`` doit être un ``crm.Client`` déjà résolu par
    l'appelant (ex. via ``crm.selectors.get_company_client`` depuis
    ``Projet.client_id``). Référence via l'utilitaire commun (jamais
    ``count()+1``). Renvoie le ``Ticket`` créé."""
    from apps.ventes.utils.references import create_with_reference
    from .models import Ticket

    def _create(ref):
        return Ticket.objects.create(
            technicien_responsable=technicien_a_la_creation(company),
            company=company, reference=ref, client=client,
            type=Ticket.Type.CORRECTIF, description=description)
    # AUD519 — même échéance SLA que le chemin manuel.
    return poser_sla_due_at(
        create_with_reference(Ticket, 'SAV', company, _create))


# ── XSAV16 — Journal d'immobilisation (downtime) + disponibilité % ──────────

class DowntimeOverlapError(Exception):
    """XSAV16 — Levée quand une nouvelle fenêtre de downtime chevauche une
    fenêtre existante du MÊME équipement (une immobilisation double compterait
    la disponibilité %)."""


def ouvrir_downtime(*, company, equipement, debut, ticket=None, motif='',
                    created_by=None):
    """XSAV16 — Ouvre une immobilisation pour ``equipement`` à partir de
    ``debut``. Refuse tout chevauchement avec une fenêtre existante du même
    équipement : une fenêtre EN COURS (fin=None) chevauche toujours toute
    nouvelle ouverture (on ne peut pas ouvrir une seconde panne pendant que la
    première n'est pas close) ; une fenêtre déjà close chevauche si
    ``debut`` tombe dans son intervalle [debut, fin]. Lève
    ``DowntimeOverlapError`` en cas de chevauchement — jamais une seconde
    fenêtre concurrente créée par erreur."""
    from .models import EquipementDowntime

    en_cours = EquipementDowntime.objects.filter(
        equipement=equipement, fin__isnull=True).exists()
    if en_cours:
        raise DowntimeOverlapError(
            'Une immobilisation est déjà en cours pour cet équipement.')

    chevauche = EquipementDowntime.objects.filter(
        equipement=equipement, debut__lte=debut, fin__gte=debut).exists()
    if chevauche:
        raise DowntimeOverlapError(
            'Cette période chevauche une immobilisation existante.')

    return EquipementDowntime.objects.create(
        company=company, equipement=equipement, debut=debut,
        ticket=ticket, motif=motif or '', created_by=created_by)


def disponibilite_equipement(equipement, *, debut_periode, fin_periode):
    """XSAV16 — Disponibilité % d'un équipement sur ``[debut_periode,
    fin_periode]`` (bornes datetime timezone-aware, inclusives).

    Calcule le temps cumulé d'immobilisation qui INTERSECTE la période
    demandée (une fenêtre en cours utilise ``fin_periode`` comme borne haute
    provisoire), puis renvoie :
      {'duree_periode_heures': float, 'duree_downtime_heures': float,
       'disponibilite_pct': float}
    ``disponibilite_pct`` = 100 si la période est nulle/négative (repli sûr,
    aucune division par zéro)."""
    from django.db.models import Q
    from .models import EquipementDowntime

    duree_periode = (fin_periode - debut_periode).total_seconds() / 3600
    if duree_periode <= 0:
        return {
            'duree_periode_heures': 0.0, 'duree_downtime_heures': 0.0,
            'disponibilite_pct': 100.0,
        }

    qs = EquipementDowntime.objects.filter(
        equipement=equipement, debut__lte=fin_periode,
    ).filter(Q(fin__gte=debut_periode) | Q(fin__isnull=True))

    # AMON43 — une seule définition du cumul (union des fenêtres).
    from .selectors_supervision import heures_immobilisation
    downtime_heures = min(
        heures_immobilisation(qs, debut_periode, fin_periode), duree_periode)
    disponibilite_pct = round(
        (1 - downtime_heures / duree_periode) * 100, 2)
    return {
        'duree_periode_heures': round(duree_periode, 2),
        'duree_downtime_heures': round(downtime_heures, 2),
        'disponibilite_pct': disponibilite_pct,
    }


# ── XSAV17 — Relevés compteur (heures / kWh) + entretien conditionnel ────────

class ReleveDecroissantError(Exception):
    """XSAV17 — Levée quand un relevé est INFÉRIEUR au dernier relevé du même
    équipement (le compteur est cumulatif, jamais décroissant)."""


def enregistrer_releve_compteur(*, company, equipement, type_releve, valeur,
                                date_releve, created_by=None):
    """XSAV17 — Enregistre un relevé de compteur et, si un seuil
    (`Equipement.entretien_toutes_les_heures`) est configuré et franchi
    depuis le dernier entretien généré, matérialise EXACTEMENT UN ticket
    préventif (idempotent : `dernier_entretien_compteur_valeur` avance
    aussitôt qu'un ticket est généré, donc un second relevé au-dessus du
    même seuil — avant le prochain entretien — n'en recrée pas un second).

    Refuse (``ReleveDecroissantError``) un relevé strictement inférieur au
    dernier relevé DU MÊME TYPE pour cet équipement — le compteur est
    cumulatif, jamais décroissant. Renvoie ``(releve, ticket_ou_None)``.
    """
    from decimal import Decimal
    from .models import ReleveCompteurEquipement

    valeur = Decimal(str(valeur))
    dernier = (ReleveCompteurEquipement.objects
               .filter(equipement=equipement, type=type_releve)
               .order_by('-valeur').first())
    if dernier is not None and valeur < dernier.valeur:
        raise ReleveDecroissantError(
            'Ce relevé est inférieur au dernier relevé enregistré '
            f'({dernier.valeur}) — le compteur ne peut pas reculer.')

    releve = ReleveCompteurEquipement.objects.create(
        company=company, equipement=equipement, type=type_releve,
        valeur=valeur, date=date_releve, created_by=created_by)

    seuil = equipement.entretien_toutes_les_heures
    ticket = None
    # ZMFG12 — un équipement au rebut ne génère plus de ticket préventif par
    # franchissement de seuil (le parc « au rebut » est en fin de vie).
    # ERR-ENF11 (cron 41296444614) : sans client, aucun ticket possible (Ticket.client requis, 500 sinon).
    if seuil and not equipement.mis_au_rebut and getattr(equipement.installation, 'client_id', None):
        reference_base = equipement.dernier_entretien_compteur_valeur or Decimal('0')
        if valeur - reference_base >= seuil:
            ticket = _generer_ticket_preventif_compteur(
                company, equipement, type_releve, valeur, created_by)
            equipement.dernier_entretien_compteur_valeur = valeur
            equipement.save(
                update_fields=['dernier_entretien_compteur_valeur'])
    return releve, ticket


def _generer_ticket_preventif_compteur(company, equipement, type_releve,
                                       valeur, created_by):
    """XSAV17 — Matérialise le ticket préventif de franchissement de seuil."""
    from apps.ventes.utils.references import create_with_reference
    from .models import Ticket

    installation = equipement.installation
    client = getattr(installation, 'client', None)
    # AGR615 — un seuil franchi sur un compteur m³ est libellé « m³ ».
    label = {'heures': 'heures', 'm3': 'm³'}.get(type_releve, 'kWh')
    description = (
        f'Entretien préventif dû (seuil de {label} franchi — '
        f'compteur à {valeur} {label}).')

    def _create(ref):
        return Ticket.objects.create(
            technicien_responsable=technicien_a_la_creation(company),
            reference=ref, company=company, client=client,
            installation=installation, equipement=equipement,
            type=Ticket.Type.PREVENTIF, statut=Ticket.Statut.NOUVEAU,
            date_ouverture=timezone.localdate(), description=description,
            created_by=created_by)
    # AUD519 — même échéance SLA que le chemin manuel.
    return poser_sla_due_at(
        create_with_reference(Ticket, 'SAV', company, _create))


# ── XCTR16 — Facturation à l'usage depuis le monitoring ─────────────────────

def calculer_ligne_usage_contrat(contrat, periode_debut, periode_fin):
    """Calcule la ligne de facturation à l'usage d'un ``ContratMaintenance``
    sur ``[periode_debut, periode_fin)`` (borne de fin exclusive).

    Renvoie ``(montant_ht, description)`` quand une lecture d'usage existe
    (``max(0, usage − franchise) × tarif`` — jamais négatif), ou
    ``(None, motif)`` quand la ligne doit être OMISE : contrat sans
    ``tarif_usage``/``installation``, ou aucune lecture disponible sur la
    période (le motif est destiné au journal XCTR5, jamais une exception —
    l'absence de lecture est un cas attendu, pas une erreur)."""
    from decimal import Decimal

    if contrat.tarif_usage is None:
        return None, 'Pas de tarif à l\'usage sur ce contrat.'
    if contrat.installation_id is None:
        return None, 'Contrat sans installation liée — usage non calculable.'

    # AGR615 — contrat en m³ : la SEULE source est l'index des relevés
    # compteur m³ ; jamais des kWh de monitoring étiquetés m³.
    if contrat.unite_usage == contrat.UniteUsage.M3:
        from .selectors import usage_m3_periode
        usage = usage_m3_periode(contrat, periode_debut, periode_fin)
        if usage is None:
            return None, "Aucun relevé m³ sur la période — ligne d'usage omise."
        franchise = contrat.franchise_incluse or Decimal('0')
        facturable = max(Decimal('0'), usage - franchise)
        montant = (facturable * contrat.tarif_usage).quantize(Decimal('0.01'))
        description = (
            f'Facturation à l\'usage — {usage} m³ relevés, '
            f'franchise {franchise} m³, {facturable} m³ facturés '
            f'à {contrat.tarif_usage} MAD/m³.')
        return montant, description

    from apps.monitoring.selectors import usage_kwh_periode

    usage = usage_kwh_periode(
        contrat.company, contrat.installation, periode_debut, periode_fin)
    if usage is None:
        return None, (
            f"Aucun relevé de production sur la période {periode_debut}"
            f"–{periode_fin} — ligne d'usage omise.")

    franchise = contrat.franchise_incluse or Decimal('0')
    facturable = max(Decimal('0'), usage - franchise)
    montant = (facturable * contrat.tarif_usage).quantize(Decimal('0.01'))
    unite = contrat.get_unite_usage_display() if contrat.unite_usage else 'kWh'
    description = (
        f'Facturation à l\'usage — {usage} {unite} relevés, '
        f'franchise {franchise} {unite}, {facturable} {unite} facturés '
        f'à {contrat.tarif_usage} MAD/{unite}.')
    return montant, description


def creer_intervention_depuis_installation(
        *, company, installation_id, description, ncr_reference=None):
    """XQHS23 — fonction FINE appelée par QHSE pour ouvrir une intervention
    corrective depuis une non-conformité (pont NCR → SAV, sens inverse de
    ``qhse.services.creer_ncr_depuis_ticket``). QHSE ne lit/écrit jamais
    ``sav.models`` directement — cette fonction est le seul point d'entrée.

    Le ``client`` est dérivé de l'``Installation`` (via le sélecteur LECTURE
    SEULE ``installations.selectors.installation_scoped`` — jamais un import
    direct du modèle). Lève ``ValueError`` si l'installation est introuvable
    dans la société.

    Idempotent : si un ticket correctif porte déjà le marqueur
    ``[NCR:<ncr_reference>]`` pour la même installation, le ticket existant
    est réutilisé plutôt que dupliqué. Renvoie ``(ticket, created)``."""
    from apps.installations.selectors import installation_scoped
    from apps.ventes.utils.references import create_with_reference
    from .models import Ticket

    installation = installation_scoped(company, installation_id)
    if installation is None:
        raise ValueError("Installation introuvable dans votre société.")

    marqueur = f'[NCR:{ncr_reference}]' if ncr_reference else None
    if marqueur:
        existant = Ticket.objects.filter(
            company=company, installation_id=installation_id,
            description__startswith=marqueur).first()
        if existant is not None:
            return existant, False

    full_description = f'{marqueur} {description}' if marqueur else description

    def _create(ref):
        return Ticket.objects.create(
            technicien_responsable=technicien_a_la_creation(company),
            company=company, reference=ref, client=installation.client,
            installation=installation, type=Ticket.Type.CORRECTIF,
            description=full_description)
    # AUD519 — même échéance SLA que le chemin manuel.
    ticket = poser_sla_due_at(
        create_with_reference(Ticket, 'SAV', company, _create))
    return ticket, True


# ── XMFG10 — Pièces retirées / récupérées sur ticket SAV ─────────────────────

class OperationDestinationIncoherenteError(ValueError):
    """ZMFG8 — une pièce en ``recyclage`` doit avoir ``destination`` =
    ``stock_occasion`` (cohérence avec le restock XMFG10)."""


class RetraitHorsPerimetreError(ValueError):
    """ASAV8 — la série désigne un équipement hors du chantier / client du
    ticket (400 sous ``numero_serie``)."""


class RetraitProduitIncoherentError(ValueError):
    """ASAV8 — le produit déclaré n'est pas celui de l'équipement trouvé
    (400 sous ``produit``)."""


class EquipementDejaRemplaceError(Exception):
    """ASAV8 — l'équipement est déjà remplacé : un rejeu ne recrée ni retrait,
    ni mouvement de stock, ni RMA, ni signal (409)."""


class SerieNeuveDejaAuParcError(Exception):
    """ASAV9 — la série de l'appareil neuf est déjà au parc (400 sous
    ``serie_neuve``)."""


def remplacer_equipement(*, ticket, ancien, produit_neuf, serie_neuve,
                         date_pose, user):
    """ASAV9 — entrée du NEUF au parc quand ``ancien`` vient d'être retiré
    (ASAV8, ``retirer_piece``) : création par l'écrivain unique du parc
    (ACHT46) sur le même chantier / client, substitution dans le registre des
    contrats de maintenance, garantie selon D-ASAV-1 (repart à la date du
    remplacement avec la durée du produit neuf, au moins la fin restante de
    l'ancien — jamais moins que ce que le client avait).

    Lève ``SerieNeuveDejaAuParcError`` (aucune écriture) si la série neuve
    est déjà au parc. Renvoie l'équipement neuf."""
    from .models import ContratMaintenance, Equipement

    serie_neuve = (serie_neuve or '').strip()
    company = ticket.company
    if Equipement.objects.filter(
            company=company, numero_serie=serie_neuve).exists():
        raise SerieNeuveDejaAuParcError(
            'Ce numéro de série est déjà au parc.')
    date_pose = date_pose or timezone.localdate()
    # quantite_ligne démesurée : un remplacement CRÉE toujours l'équipement,
    # il ne remplit jamais le placeholder sans série d'une ligne de chantier.
    statut, neuf = assurer_equipement_chantier(
        company=company, installation=ancien.installation,
        produit=produit_neuf or ancien.produit, numero_serie=serie_neuve,
        quantite_ligne=10 ** 6, date_pose=date_pose, created_by=user)
    if statut == 'doublon':
        raise SerieNeuveDejaAuParcError(
            'Ce numéro de série est déjà au parc.')
    champs = []
    if ancien.client_vente_id and not neuf.client_vente_id:
        neuf.client_vente_id = ancien.client_vente_id
        champs.append('client_vente')
    reste = ancien.date_fin_garantie_effective
    # ACSV55 - le plancher survit aux recalculs (retour en Receptionne, PATCH).
    neuf.garantie_plancher = max(reste or date_pose, date_pose)
    champs.append('garantie_plancher')
    if reste and reste > date_pose:
        if neuf.date_fin_garantie is None or neuf.date_fin_garantie < reste:
            neuf.date_fin_garantie = reste
            champs.append('date_fin_garantie')
    if champs:
        neuf.save(update_fields=champs)
    for contrat in ContratMaintenance.objects.filter(
            company=company, equipements=ancien):
        contrat.equipements.add(neuf)
        contrat.equipements.remove(ancien)
    return neuf


def _equipement_dans_perimetre_ticket(equipement, ticket):
    """ASAV8 — l'équipement appartient-il au chantier ou au client du ticket ?

    Chantier du ticket = celui de l'équipement ; sinon client du ticket =
    client du chantier de l'équipement ou client de sa vente comptoir."""
    if ticket.installation_id and (
            equipement.installation_id == ticket.installation_id):
        return True
    if not ticket.client_id:
        return False
    if equipement.client_vente_id == ticket.client_id:
        return True
    installation = equipement.installation
    return bool(installation is not None
                and installation.client_id == ticket.client_id)


def equipement_vise(ticket, produit, verrou=False):
    """ACSV61 - repli quand la serie retiree est vide ou inconnue :
    l'equipement vise par le ticket (meme produit, non remplace) ou None."""
    from .models import Equipement
    if not ticket.equipement_id:
        return None
    qs = Equipement.objects.filter(
        pk=ticket.equipement_id, produit_id=produit.pk,
        company=ticket.company).exclude(statut=Equipement.Statut.REMPLACE)
    return (qs.select_for_update() if verrou else qs).first()


def retirer_piece(*, company, ticket, produit, quantite, numero_serie,
                  destination, user, operation=None):
    """Trace une pièce RETIRÉE du ticket (`PieceRetiree`) et applique les
    effets de bord de sa `destination` :

      * ``stock_occasion`` → ré-incrémente le stock (MouvementStock ENTRÉE,
        UNE seule fois via `restockee`) ;
      * ``retour_fournisseur`` → propose/crée un `WarrantyClaim` (FG83) lié
        à l'équipement si `numero_serie` matche un équipement de la société ;
      * ``rebut`` → aucun mouvement de stock.

    ``operation`` (ZMFG8) — ``retrait`` (défaut) ou ``recyclage`` ; lève
    ``OperationDestinationIncoherenteError`` si ``recyclage`` est demandé
    sans ``destination='stock_occasion'`` (garde de cohérence, aucun
    nouveau mouvement de stock au-delà de celui déjà déclenché par
    `stock_occasion`).

    Si `numero_serie` correspond à un `sav.Equipement` existant (société
    scoped), il est marqué REMPLACÉ. Renvoie la `PieceRetiree` créée."""
    from .models import Equipement, PieceRetiree, WarrantyClaim

    operation = operation or PieceRetiree.Operation.RETRAIT
    if (operation == PieceRetiree.Operation.RECYCLAGE
            and destination != PieceRetiree.Destination.STOCK_OCCASION):
        raise OperationDestinationIncoherenteError(
            "Une pièce en recyclage doit avoir une destination "
            "'stock_occasion'.")

    equipement_remplace = None
    if numero_serie or ticket.equipement_id:
        # ASAV8 — verrou de ligne : deux retraits concurrents de la même
        # série ne peuvent pas basculer (ni restocker) deux fois.
        equipements = Equipement.objects.filter(
            company=company, numero_serie=numero_serie)
        if connection.in_atomic_block:
            equipements = equipements.select_for_update()
        equipement_remplace = equipements.first() if numero_serie else None
        if equipement_remplace is None:  # ACSV61 : série vide ou inconnue
            equipement_remplace = equipement_vise(
                ticket, produit, verrou=connection.in_atomic_block)
        if equipement_remplace is not None:
            if not _equipement_dans_perimetre_ticket(
                    equipement_remplace, ticket):
                raise RetraitHorsPerimetreError(
                    "Ce numéro de série est hors du chantier / client du "
                    "ticket.")
            if equipement_remplace.produit_id != produit.pk:
                raise RetraitProduitIncoherentError(
                    "Le produit ne correspond pas à celui de l'équipement "
                    f"{numero_serie}.")
            if equipement_remplace.statut == Equipement.Statut.REMPLACE:
                ref = getattr(equipement_remplace.remplace_par_ticket,
                              'reference', '') or '—'
                raise EquipementDejaRemplaceError(
                    f"Équipement déjà remplacé par {ref}.")
            equipement_remplace.statut = Equipement.Statut.REMPLACE
            equipement_remplace.remplace_par_ticket = ticket
            equipement_remplace.save(
                update_fields=['statut', 'remplace_par_ticket'])
            # ARC37 — sav devient émetteur du bus : émet EXACTEMENT une fois
            # (une seule bascule REMPLACE par appel, garantie par le
            # ``if equipement_remplace is not None`` ci-dessus). Best-effort :
            # jamais bloquant pour le retrait de pièce déjà acté.
            try:
                from core.events import equipement_remplace as \
                    equipement_remplace_signal

                equipement_remplace_signal.send(
                    sender=None, equipement=equipement_remplace,
                    ticket=ticket, company=company, user=user)
            except Exception:  # pragma: no cover - défensif (best-effort)
                # ASAV8 — l'échec d'un abonné est journalisé, plus avalé.
                logger.exception(
                    'retirer_piece: envoi du signal equipement_remplace '
                    'en échec (ticket %s, série %s)',
                    ticket.reference, numero_serie)

    piece = PieceRetiree.objects.create(
        company=company, ticket=ticket, produit=produit, quantite=quantite,
        numero_serie=numero_serie or '', destination=destination,
        operation=operation,
        equipement_remplace=equipement_remplace, created_by=user)

    if destination == PieceRetiree.Destination.STOCK_OCCASION:
        if not piece.restockee:
            from apps.stock.services import (
                mouvement_type_entree, record_stock_movement,
                verrouiller_produit,
            )
            # AUD216 — VERROU de ligne produit AVANT la lecture de
            # `quantite_stock` : `refresh_from_db()` relisait sans verrouiller,
            # donc deux retraits de pièce concurrents sur le même produit
            # lisaient la même valeur et la seconde ré-incrémentation écrasait
            # la première (une pièce remise en stock disparaissait du registre).
            # Verrou pris par le thin service stock — jamais d'import des
            # models stock ici. Le bloc atomique est posé ICI parce que
            # `retirer_piece` est un service PUBLIC : la vue SAV l'enveloppe
            # déjà (imbrication = simple savepoint, sans effet), mais un appel
            # hors transaction ferait autrement échouer `select_for_update`.
            with transaction.atomic():
                produit = verrouiller_produit(produit.pk)
                qte_avant = produit.quantite_stock
                qte_apres = qte_avant + quantite
                record_stock_movement(
                    company=company, produit=produit,
                    type_mouvement=mouvement_type_entree(),
                    quantite=quantite, quantite_avant=qte_avant,
                    quantite_apres=qte_apres, reference=ticket.reference,
                    note=(f'Retrait pièce SAV {ticket.reference} '
                          '(stock occasion)'),
                    created_by=user)
                piece.restockee = True
                piece.save(update_fields=['restockee'])
    elif destination == PieceRetiree.Destination.RETOUR_FOURNISSEUR:
        if equipement_remplace is not None:
            claim = WarrantyClaim.objects.create(
                company=company, equipement=equipement_remplace,
                ticket=ticket, created_by=user,
                description=(
                    'RMA proposé automatiquement — pièce retirée '
                    f'(ticket {ticket.reference}).'))
            piece.warranty_claim = claim
            piece.save(update_fields=['warranty_claim'])

    return piece


# ── XPOS9 — Capture n° de série à la vente comptoir → garantie SAV auto ─────

class SerieDejaEnregistreeError(Exception):
    """Le n° de série est déjà rattaché à un équipement de la société."""


def creer_equipement_depuis_vente_pos(*, company, produit, client,
                                      numero_serie, date_vente, created_by):
    """XPOS9 — pendant « vente au détail » de `create_equipement_from_serial`
    (le pendant chantier existant, FG70) : crée l'Equipement SAV garanti pour
    un produit sérialisé vendu au comptoir SANS chantier (`installation=None`,
    `client_vente=client`), garantie courant depuis `date_vente`.

    No-op côté appelant si `produit.suivi_serie` est faux ou `numero_serie`
    est vide — c'est à l'appelant de ne PAS invoquer cette fonction dans ce
    cas (flag additif, comportement inchangé par défaut). Lève
    `SerieDejaEnregistreeError` si la série existe déjà dans la société
    (contrainte `uniq_equipement_serie_par_societe`).

    Si la série est déjà enregistrée au registre entrepôt (`SerieEntrepot`,
    FG323), la marque SORTI (best-effort, jamais bloquant) via
    `installations.services.marquer_serie_entrepot_sortie`."""
    from .models import Equipement

    serie = (numero_serie or '').strip()
    if not serie:
        raise ValueError('numero_serie requis.')
    if Equipement.objects.filter(
            company=company, numero_serie=serie).exists():
        raise SerieDejaEnregistreeError(
            f'Le n° de série {serie} est déjà enregistré dans votre société.')

    equip = Equipement.objects.create(
        company=company, produit=produit, installation=None,
        client_vente=client, numero_serie=serie, date_pose=date_vente,
        created_by=created_by)
    equip.recompute_garanties()
    equip.save(update_fields=[
        'date_fin_garantie', 'date_fin_garantie_production'])

    try:
        from apps.installations.services import marquer_serie_entrepot_sortie
        marquer_serie_entrepot_sortie(
            company=company, produit_id=produit.id, numero_serie=serie)
    except Exception:  # pragma: no cover - défensif (best-effort)
        logger.warning('%s : échec ignoré (dégradé)', 'creer_equipement_depuis_vente_pos', exc_info=True)

    return equip


# ── XFSM15 — Suivi des récidives (callbacks / retour sur panne) ────────────

def suggerer_recidive(*, company, installation_id, exclure_ticket_id=None,
                      a_la_date=None):
    """XFSM15 — suggère une récidive à la création d'un ticket : cherche la
    dernière intervention TERMINÉE/VALIDÉE du MÊME chantier dans la fenêtre
    paramétrable (`SavSlaSettings.recidive_fenetre_jours`, défaut 30 jours).

    Lit `installations.Intervention` UNIQUEMENT via
    `installations.selectors.intervention_recente_pour_chantier` (jamais un
    import direct de `installations.models` — règle de modularité). Renvoie
    ``(intervention_id, motif)`` ou ``(None, '')`` si rien ne matche."""
    from .models import SavSlaSettings

    if not installation_id:
        return None, ''
    sla = SavSlaSettings.get(company)
    fenetre = sla.recidive_fenetre_jours
    if not fenetre:
        return None, ''

    from apps.installations.selectors import intervention_recente_pour_chantier
    interv = intervention_recente_pour_chantier(
        company, installation_id, depuis_jours=fenetre, avant=a_la_date,
        exclure_ticket_id=exclure_ticket_id)
    if interv is None:
        return None, ''
    type_label = interv.get_type_intervention_display()
    motif = (
        f'Intervention #{interv.id} ({type_label}) réalisée le '
        f'{interv.date_realisee} sur le même chantier (< {fenetre} j).')
    return interv.id, motif


def marquer_recidive(ticket):
    """ACSV51 — marque ``ticket`` récidive + non facturable (XFSM15) à
    l'INSERT de tout ticket CORRECTIF lié à un chantier, quelle que soit la
    porte (API, QR public, escalade d'alarme...) ; appelée par le récepteur
    ``post_save`` ``created`` de ``receivers.py``."""
    if (ticket.type != ticket.Type.CORRECTIF or not ticket.installation_id
            or ticket.est_recidive):
        return
    interv_id, motif = suggerer_recidive(
        company=ticket.company, installation_id=ticket.installation_id,
        exclure_ticket_id=ticket.id,
        a_la_date=ticket.date_ouverture or timezone.localdate())
    if interv_id is not None:
        ticket.est_recidive, ticket.intervention_origine_id = True, interv_id
        ticket.motif_recidive, ticket.non_facturable = motif, True
        ticket.save(update_fields=[
            'est_recidive', 'intervention_origine_id', 'motif_recidive',
            'non_facturable'])


# ── XSAV26 — WhatsApp entrant → ticket SAV (gated BSP) ──────────────────────

def router_whatsapp_entrant_vers_ticket(*, company, expediteur, texte):
    """XSAV26 — route un message WhatsApp entrant vers le SAV quand
    l'expéditeur matche un ``crm.Client`` existant (via
    ``crm.selectors.find_client_by_phone``, normalisation
    ``normalize_ma_phone``) :

      * si le client n'a AUCUN ticket ouvert (statuts ``OPEN_STATUTS``), crée
        un ticket correctif dont la description démarre par le message ;
      * sinon, ajoute le texte en note chatter du ticket ouvert le plus
        récent.

    Renvoie ``('ticket_cree', ticket)`` / ``('note_ajoutee', ticket)`` quand
    un client a matché, ou ``(None, None)`` si l'expéditeur ne correspond à
    aucun client de la société (l'appelant route alors vers le lead comme
    avant — comportement inchangé, XSAV26 ne touche jamais ce chemin)."""
    from apps.crm.selectors import find_client_by_phone
    from apps.ventes.utils.references import create_with_reference
    from . import activity
    from .models import Ticket

    client = find_client_by_phone(company, expediteur)
    if client is None:
        return None, None

    ticket = (
        Ticket.objects
        .filter(company=company, client=client, statut__in=Ticket.OPEN_STATUTS,
                annule=False)
        .order_by('-date_creation')
        .first())
    if ticket is not None:
        activity.log_note(
            ticket, None, f'WhatsApp de {expediteur} : {texte}'.strip())
        return 'note_ajoutee', ticket

    def _create(ref):
        return Ticket.objects.create(
            technicien_responsable=technicien_a_la_creation(company),
            company=company, reference=ref, client=client,
            type=Ticket.Type.CORRECTIF,
            description=f'[WhatsApp] {texte}'.strip())
    # AUD519 — même échéance SLA que le chemin manuel.
    ticket = poser_sla_due_at(
        create_with_reference(Ticket, 'SAV', company, _create))
    # XSAV24 — la trace de création (CREATION) est posée automatiquement par
    # le récepteur `post_save` de `receivers.py` (voir
    # `_log_creation_on_ticket_created`), plus besoin de l'appel explicite ici.
    return 'ticket_cree', ticket


# ── XSAV27 — Prêt / échange anticipé d'équipement (loaner) ─────────────────

class PretEquipementError(Exception):
    """Erreur métier sur un prêt d'équipement (statut incohérent, stock…)."""


def creer_pret_equipement(*, company, ticket, produit, numero_serie,
                          date_sortie, date_retour_prevue, user):
    """XSAV27 — crée un `PretEquipement` et sort IMMÉDIATEMENT l'unité du
    stock (MouvementStock SORTIE, idempotent via `stock_sorti`). Lève
    `PretEquipementError` si le stock est insuffisant (jamais négatif —
    même garde que `TicketViewSet.pieces`)."""
    from apps.stock.services import (
        mouvement_type_sortie, record_stock_movement, verrouiller_produit,
    )
    from .models import PretEquipement

    # ACNC27 — stock lu SOUS VERROU (dans l'atomic de l'appelant) avant le calcul.
    produit = verrouiller_produit(produit.pk)
    if produit.quantite_stock < 1:
        raise PretEquipementError(
            f'Stock insuffisant pour prêter {produit.nom} '
            f'({produit.quantite_stock} en main).')

    pret = PretEquipement.objects.create(
        company=company, ticket=ticket, produit=produit,
        numero_serie=numero_serie or '', date_sortie=date_sortie,
        date_retour_prevue=date_retour_prevue, created_by=user)

    qte_avant = produit.quantite_stock
    qte_apres = qte_avant - 1
    record_stock_movement(
        company=company, produit=produit,
        type_mouvement=mouvement_type_sortie(),
        quantite=1, quantite_avant=qte_avant, quantite_apres=qte_apres,
        reference=ticket.reference,
        note=f'Prêt équipement SAV {ticket.reference}', created_by=user)
    pret.stock_sorti = True
    pret.save(update_fields=['stock_sorti'])
    return pret


def retourner_pret_equipement(*, pret, date_retour_reelle, user):
    """XSAV27 — clôt un prêt EN_COURS : réintègre le stock (MouvementStock
    ENTRÉE, idempotent via `stock_reintegre`) et marque RETOURNE.
    Idempotent : un second appel sur un prêt déjà retourné ne fait rien
    (renvoie le prêt tel quel)."""
    from .models import PretEquipement

    if pret.statut == PretEquipement.Statut.RETOURNE:
        return pret

    if pret.stock_sorti and not pret.stock_reintegre:
        from apps.stock.services import (
            mouvement_type_entree, record_stock_movement, verrouiller_produit,
        )
        produit = verrouiller_produit(pret.produit_id)  # ACNC27
        qte_avant = produit.quantite_stock
        qte_apres = qte_avant + 1
        record_stock_movement(
            company=pret.company, produit=produit,
            type_mouvement=mouvement_type_entree(),
            quantite=1, quantite_avant=qte_avant, quantite_apres=qte_apres,
            reference=pret.ticket.reference,
            note=f'Retour prêt équipement SAV {pret.ticket.reference}',
            created_by=user)
        pret.stock_reintegre = True

    pret.statut = PretEquipement.Statut.RETOURNE
    pret.date_retour_reelle = date_retour_reelle
    pret.save(update_fields=[
        'statut', 'date_retour_reelle', 'stock_reintegre'])
    return pret


def prets_en_retard(company):
    """XSAV27 — liste des prêts EN_COURS dont `date_retour_prevue` est
    dépassée aujourd'hui. Utilisé par le scan d'alerte (idempotent via
    `alerte_depassement_notifiee`)."""
    from .models import PretEquipement

    today = timezone.localdate()
    return list(PretEquipement.objects.filter(
        company=company, statut=PretEquipement.Statut.EN_COURS,
        date_retour_prevue__isnull=False,
        date_retour_prevue__lt=today))


# ── XSAV28 — Triage IA du ticket + brouillon de réponse (clé-gated) ─────────
# Key-gated (GROQ_API_KEY, même clé que XQHS25 — pas de nouvelle dépendance
# externe/payante ajoutée ici). Sans clé, `ia_disponible()` est False et
# `suggerer_triage_ticket` renvoie `{'disponible': False}` — jamais
# d'exception, jamais de no-op cassant. TOUJOURS une proposition éditable,
# JAMAIS auto-appliquée (pattern propose→confirm, groupe AG).

_GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions'
_GROQ_MODEL_DEFAUT = 'llama-3.1-8b-instant'


def _groq_api_key():
    return os.environ.get('GROQ_API_KEY', '') or ''


def ia_disponible():
    """True si une clé IA (GROQ) est configurée. Sert de garde côté vue/
    front (masque les boutons IA quand False)."""
    return bool(_groq_api_key())


def _appeler_groq(system_prompt, user_prompt, *, timeout=15):
    """Appel HTTP direct à l'API Groq (compatible OpenAI), sans SDK
    supplémentaire (``requests`` est déjà une dépendance du projet). Renvoie
    le contenu texte de la réponse, ou lève une exception (capturée par
    l'appelant) en cas d'échec réseau/clé/timeout."""
    resp = requests.post(
        _GROQ_CHAT_URL,
        headers={
            'Authorization': f'Bearer {_groq_api_key()}',
            'Content-Type': 'application/json',
        },
        json={
            'model': _GROQ_MODEL_DEFAUT,
            'messages': [
                {'role': 'system', 'content': system_prompt},
                {'role': 'user', 'content': user_prompt},
            ],
            'temperature': 0,
            'response_format': {'type': 'json_object'},
        },
        timeout=timeout,
    )
    resp.raise_for_status()
    data = resp.json()
    return data['choices'][0]['message']['content']


_TRIAGE_SYSTEM_PROMPT = (
    "Tu es un assistant SAV pour un installateur solaire au Maroc. À partir "
    "de la description d'un ticket entrant (email, portail, WhatsApp) et "
    "d'articles de base de connaissance pertinents (fournis en contexte), "
    "propose un triage structuré. Réponds UNIQUEMENT en JSON valide avec "
    "les clés : \"type_panne_suggere\" (texte court, ex. « Onduleur en "
    "défaut »), \"priorite_suggeree\" (une valeur parmi basse|normale|"
    "haute|urgente), \"resume\" (une phrase résumant le problème), "
    "\"brouillon_reponse\" (un brouillon de première réponse au client, "
    "poli et concis, en français, qui s'appuie sur les articles KB fournis "
    "si pertinents)."
)


def suggerer_triage_ticket(*, company, description):
    """XSAV28 — suggère type de panne / priorité / résumé + brouillon de
    première réponse pour un ticket entrant (email FG373, portail, WhatsApp
    XSAV26). Key-gated : sans ``GROQ_API_KEY``, renvoie
    ``{'disponible': False}`` (jamais d'exception).

    Les articles KB pertinents (``selectors.kb_articles_pertinents``) sont
    injectés en contexte du prompt. TOUJOURS une proposition éditable —
    l'appelant (vue) ne l'applique JAMAIS automatiquement au ticket."""
    if not ia_disponible():
        return {'disponible': False}
    description = (description or '').strip()
    if not description:
        return {'disponible': True, 'suggestion': None,
                'erreur': 'description vide'}

    from .selectors import kb_articles_pertinents
    articles = kb_articles_pertinents(company, description)
    contexte_kb = '\n'.join(
        f"- {a['titre']} : {a['extrait']}" for a in articles)
    user_prompt = description
    if contexte_kb:
        user_prompt = (
            f'{description}\n\nArticles KB pertinents :\n{contexte_kb}')

    try:
        contenu = _appeler_groq(_TRIAGE_SYSTEM_PROMPT, user_prompt)
        suggestion = json.loads(contenu)
    except Exception as exc:  # pragma: no cover - dépend d'un service externe
        logger.warning("sav.suggerer_triage_ticket : exception ignorée", exc_info=True)
        return {'disponible': True, 'suggestion': None, 'erreur': str(exc)}

    return {'disponible': True, 'suggestion': suggestion,
            'kb_articles': articles}


# ── ZSAV9 — Suiveurs de ticket (followers) ───────────────────────────────────

def notify_followers(ticket, *, event_type, title, body='', link=None,
                     exclude_user=None):
    """ZSAV9 — Notifie tous les suiveurs (``TicketFollower``) d'un ticket,
    best-effort (``notify()`` est déjà mute-aware par utilisateur), en plus
    du technicien assigné (notifié séparément par les sites d'appel
    existants). ``exclude_user`` évite d'auto-notifier l'auteur de l'action
    (ex. la personne qui vient de poster la note)."""
    from apps.notifications.services import notify

    followers = ticket.followers.select_related('user')
    for follower in followers:
        user = follower.user
        if exclude_user is not None and user.id == getattr(
                exclude_user, 'id', None):
            continue
        try:
            notify(
                user=user, event_type=event_type, title=title, body=body,
                link=link, company=ticket.company)
        except Exception:  # pragma: no cover - best-effort, jamais bloquant
            logger.warning('%s : échec ignoré (dégradé)', 'notify_followers', exc_info=True)


# ── ARC37 — sav devient émetteur du bus (core.events) ───────────────────────

def emettre_ticket_resolu(ticket, *, company, user=None, ancien_statut):
    """ARC37 — émet ``core.events.ticket_resolu`` sur le FRANCHISSEMENT vers
    RESOLU. Point d'émission UNIQUE appelé par les DEUX sites où la bascule
    RESOLU peut être atteinte : l'action gardée ``resoudre``
    (``apps/sav/views.py``) et l'avancement automatique sur intervention
    terminée (``apps/sav/receivers.py``, YSERV2). Best-effort : une erreur ici
    ne doit jamais remonter (la transition, côté appelant, est déjà actée)."""
    from .models import Ticket

    if ticket.statut != Ticket.Statut.RESOLU or ancien_statut == Ticket.Statut.RESOLU:
        return  # pas une bascule VERS résolu — ne réémet jamais.
    try:
        from core.events import ticket_resolu

        ticket_resolu.send(
            sender=None, ticket=ticket, company=company, user=user,
            ancien_statut=ancien_statut)
    except Exception:  # pragma: no cover - défensif (best-effort)
        logger.warning('%s : échec ignoré (dégradé)', 'emettre_ticket_resolu', exc_info=True)


def emettre_changement_statut_ticket(ticket, *, company, user=None,
                                     ancien_statut):
    """ARC34 — évalue les règles no-code automation ``RECORD_STATE_CHANGE``
    après une transition de statut RÉUSSIE du ticket. Appelée par l'UNIQUE
    site de transition gardée (``TicketViewSet._appliquer_transition_statut``,
    juste à côté de l'émission ARC37 ``emettre_ticket_resolu`` ci-dessus).

    Frontière : même précédent que ``gestion_projet.services`` (appel direct
    ``apps.automation.engine.evaluate()``, import FONCTION-LOCAL, chemin
    parallèle documenté dans automation/models.py). Le couple (sav.ticket,
    statut) est déclaré automatisable dans ``apps/sav/platform.py``
    (automation_state_fields) ; statut de DOMAINE ``Ticket.Statut``, jamais
    STAGES.py (rule #2). Best-effort : aucune erreur ne remonte (la
    transition, côté appelant, est déjà actée)."""
    if ticket.statut == ancien_statut:
        return  # pas de changement réel — n'émet jamais.
    try:
        from apps.automation.engine import evaluate
        from apps.automation.models import TriggerType

        evaluate(
            TriggerType.RECORD_STATE_CHANGE, ticket, company,
            context={
                'model': 'sav.ticket', 'field': 'statut',
                'old_value': ancien_statut, 'new_value': ticket.statut,
            },
            user=user)
    except Exception:  # pragma: no cover - défensif (best-effort)
        logger.warning('%s : échec ignoré (dégradé)', 'emettre_changement_statut_ticket', exc_info=True)


# ── ASAV12 — LE service unique de transition de statut d'un ticket ──────────

class TransitionTicketRefusee(Exception):
    """ASAV12 — transition refusée (graphe ou garde YSERV2). ``detail`` est le
    dict d'erreur DRF à renvoyer tel quel (400) par une vue."""

    def __init__(self, detail):
        super().__init__(str(detail))
        self.detail = detail


def ticket_a_facturer_non_facture(ticket, user=None):
    """ACSV60/ACSV111 - facturable, pièces (dont F11) ou MO, sans facture."""
    from apps.installations.selectors import consommations_appliquees_du_ticket as f11
    if ticket.facture_id_ext or not (ticket.pieces.exists() or (ticket.heures_main_oeuvre or 0) > 0
                                     or any(c.quantite for c in f11(ticket.company, ticket.id))):
        return False
    return not any(decision_facturation(ticket, user, False)[k] for k in ('refuse', 'couvert'))


@transaction.atomic  # ACNC32 — savepoint quand l'appelant ouvre déjà une transaction
def appliquer_transition_ticket(ticket, cible, user, *, systeme=False,
                                request=None, canal_resolution_defaut=None,
                                sans_facture=''):
    """ASAV12 — applique UNE transition de statut GARDÉE et TOUS ses effets.

    Chemin unique pour la vue (actions ``planifier/demarrer/resoudre/
    cloturer/reouvrir``, actions groupées, ``planifier-intervention``) et le
    récepteur d'intervention terminée : machine d'états (``systeme`` ouvre
    les transitions automatiques AUD514), garde de clôture YSERV2, canal de
    résolution YSERV12, ``ticket_resolu`` (ARC37), RECORD_STATE_CHANGE
    (ARC34), ``sla_breach`` (FG81), ``reopen_count`` (XSAV11), chatter,
    notification client (XSAV4), suiveurs (ZSAV9), clôture des
    immobilisations (XSAV16). Lève ``TransitionTicketRefusee`` sans rien
    écrire sur une transition refusée. Renvoie le ticket."""
    from django.db.models import F

    from . import activity, machine_etats
    from .models import Ticket

    clotures = (Ticket.Statut.RESOLU, Ticket.Statut.CLOTURE)
    # ACNC32 — état « avant » relu SOUS VERROU : une transition croisée attend,
    # puis décide sur le statut commité (jamais deux émissions de ticket_resolu).
    old = Ticket.objects.select_for_update().get(pk=ticket.pk)
    ticket.statut = old.statut
    # YSERV2 — garde de clôture : refuse CLOTURE tant qu'une intervention
    # liée (apps.installations) n'est pas TERMINEE/VALIDEE.
    if cible == Ticket.Statut.CLOTURE and old.statut != Ticket.Statut.CLOTURE:
        from apps.installations.selectors import (
            interventions_ouvertes_pour_ticket,
        )
        ouvertes = interventions_ouvertes_pour_ticket(ticket.id)
        if ouvertes:
            raise TransitionTicketRefusee({
                'statut': ('Impossible de clôturer : intervention(s) encore '
                           'ouverte(s) sur ce ticket.'),
                'interventions_ouvertes': ouvertes,
            })
    # ACSV67 - garde soeur de YSERV2 : un pret d'equipement encore dehors
    # (stock sorti) empeche la cloture.
    if cible == Ticket.Statut.CLOTURE and old.statut != Ticket.Statut.CLOTURE:
        prets = list(old.prets_equipement.filter(statut='en_cours')
                     .values_list('pk', flat=True))
        if prets:
            raise TransitionTicketRefusee({
                'statut': ('Impossible de cl\u00f4turer : pr\u00eat(s) '
                           "d'\u00e9quipement encore en cours sur ce ticket."),
                'prets_en_cours': prets})
    # ACSV60 - cloture d'un ticket facturable non facture : refusee, sauf
    # forcage responsable motive (``sans_facture``) ; le balayage (systeme)
    # laisse le ticket Resolu.
    forcage = ''
    if cible == Ticket.Statut.CLOTURE and old.statut != Ticket.Statut.CLOTURE \
            and ticket_a_facturer_non_facture(old, user):
        forcage = (sans_facture or '').strip()
        if not forcage or systeme:
            raise TransitionTicketRefusee({
                'statut': ('Impossible de cl\u00f4turer : ticket facturable '
                           'sans facture (pi\u00e8ces ou main-d\u0027\u0153uvre '
                           '\u00e0 facturer).'),
                'code': 'ticket_non_facture'})
    try:
        machine_etats.changer_statut(
            ticket, cible, persister=False, systeme=systeme)
    except machine_etats.TransitionInterdite as exc:
        raise TransitionTicketRefusee({'statut': str(exc)})
    # YSERV12 — à la transition vers RESOLU, propose canal_resolution si
    # l'appelant n'en a pas déjà posé un (jamais écrasé) ; le champ est
    # toujours listé dans update_fields (sinon perdu en silence).
    update_fields = ['statut']
    if cible == Ticket.Statut.RESOLU and old.statut != Ticket.Statut.RESOLU:
        if not ticket.canal_resolution:
            ticket.canal_resolution = (
                canal_resolution_defaut or old.canal_resolution_propose())
        update_fields.append('canal_resolution')
    # ASAV14 — la date de résolution est posée par le SERVEUR (date locale
    # Maroc) au passage à résolu/clôturé si vide, et vidée à la réouverture.
    if ticket.statut in clotures and old.statut not in clotures:
        if not ticket.date_resolution:
            ticket.date_resolution = timezone.localdate()
            update_fields.append('date_resolution')
    elif old.statut in clotures and ticket.statut in Ticket.OPEN_STATUTS:
        if ticket.date_resolution:
            ticket.date_resolution = None
            update_fields.append('date_resolution')
    # ASAV16 — cycle SLA attaché aux transitions : la résolution clôt la
    # pause « en attente client » (jours figés, l'échéance cesse de glisser) ;
    # la réouverture (D-ASAV-5 Q1) repart de la date de réouverture avec le
    # délai de la priorité, remet les drapeaux d'alerte à False et ne
    # réactive pas la pause.
    if ticket.statut in clotures and old.statut not in clotures:
        if ticket.en_attente_client:
            ticket.reprendre_apres_attente()
            update_fields += ['en_attente_client', 'attente_depuis',
                              'jours_pause']
    elif old.statut in clotures and ticket.statut in Ticket.OPEN_STATUTS:
        due, echeance_at = compute_sla_echeance(
            ticket.company, ticket.client, ticket.priorite,
            timezone.localdate())
        if due is not None:
            ticket.sla_due_at = due
            ticket.sla_echeance_at = echeance_at
            update_fields += ['sla_due_at', 'sla_echeance_at']
        ticket.en_attente_client = False
        ticket.attente_depuis = None
        ticket.jours_pause = 0
        ticket.sla_pre_alert_notifiee = False
        ticket.sla_escalade_notifiee = False
        ticket.sla_escalade_paliers_notifies = None
        update_fields += [
            'en_attente_client', 'attente_depuis', 'jours_pause',
            'sla_pre_alert_notifiee', 'sla_escalade_notifiee',
            'sla_escalade_paliers_notifies']
    ticket.save(update_fields=update_fields)
    emettre_ticket_resolu(
        ticket, company=ticket.company, user=user, ancien_statut=old.statut)
    emettre_changement_statut_ticket(
        ticket, company=ticket.company, user=user, ancien_statut=old.statut)
    # FG81 — recalcule sla_breach après toute mise à jour de statut.
    ticket.recompute_sla_breach()
    # XSAV11 / AUD829 — réouverture comptée par incrément atomique.
    if old.statut in clotures and ticket.statut in Ticket.OPEN_STATUTS:
        Ticket.objects.filter(pk=ticket.pk).update(
            reopen_count=F('reopen_count') + 1)
        ticket.refresh_from_db(fields=['reopen_count'])
    ticket.save(update_fields=['sla_breach'])
    activity.log_changes(old, ticket, user)
    if forcage:
        activity.log_note(ticket, user, f'Cl\u00f4tur\u00e9 sans facture : {forcage}')
    if old.statut != ticket.statut:
        # XSAV4 — notification client best-effort (toggle OFF = no-op).
        from .notifications_client import notify_ticket_transition, remettre_brouillon_whatsapp
        remettre_brouillon_whatsapp(ticket, notify_ticket_transition(ticket, ticket.statut, request=request), user)
        # ZSAV9 — notifie les suiveurs de la transition (best-effort).
        from apps.notifications.types_evenements import EventType
        notify_followers(
            ticket, event_type=EventType.SAV_TICKET_FOLLOWED_UPDATE,
            title=f'Statut changé — {ticket.reference}',
            body=f'Nouveau statut : {ticket.get_statut_display()}.',
            link=f'/sav/tickets/{ticket.pk}',
            exclude_user=user)
        # XSAV16 — la résolution / clôture referme (idempotent) toute
        # immobilisation EN COURS de CE ticket.
        if ticket.statut in clotures:
            for dt in ticket.downtimes.filter(fin__isnull=True):
                dt.clore()
    return ticket


def abonner_suiveurs_globaux(ticket):
    """ZSAV9 — Abonne automatiquement (idempotent) chaque utilisateur listé
    dans ``SavSlaSettings.suivre_tous_tickets_sav`` au ticket nouvellement
    créé. Liste vide (défaut) = no-op, comportement actuel inchangé."""
    from .models import SavSlaSettings, TicketFollower

    sla = SavSlaSettings.get(ticket.company)
    users = list(sla.suivre_tous_tickets_sav.all())
    if not users:
        return
    for user in users:
        TicketFollower.objects.get_or_create(
            company=ticket.company, ticket=ticket, user=user)


# ── XCTR1 — Devis accepté (ligne récurrente) → contrat de maintenance ───────

def _marqueur_desaccepte(devis_id):
    """Marqueur porté par un contrat désactivé par une dés-acceptation."""
    return f'[devis-desaccepte:{devis_id}]'


def desactiver_contrat_desaccepte(*, devis, user=None):
    """Décision fondateur (08/10/2026) — l'acceptation de ``devis`` est
    annulée (lead sorti de « Signé ») : le contrat de maintenance qu'elle
    avait créé (marqueur ``[devis:<id>]``) est DÉSACTIVÉ (jamais supprimé) et
    son marqueur devient ``[devis-desaccepte:<id>]`` — ce qui permet à la
    ré-acceptation de le réactiver au lieu d'en créer un second. Le contrôle
    de blocage (``selectors.blocage_annulation_acceptation``) a déjà garanti
    qu'il n'était pas engagé. Rend le nombre de contrats désactivés."""
    from .models import ContratMaintenance

    marqueur = f'[devis:{devis.pk}]'
    nb = 0
    for contrat in (ContratMaintenance.objects
                    .select_for_update()
                    .filter(company=devis.company, actif=True,
                            notes__contains=marqueur)
                    .order_by('pk')):
        contrat.actif = False
        contrat.notes = (contrat.notes or '').replace(
            marqueur, _marqueur_desaccepte(devis.pk))
        contrat.notes += (
            f"\nDésactivé : l'acceptation du devis {devis.reference} a été "
            'annulée (lead sorti de « Signé »).')
        contrat.save(update_fields=['actif', 'notes'])
        nb += 1
    return nb


def _basculer_contrats_chantier(installation, actif, phrase):
    """ACSV64 — éteint les contrats actifs du chantier (``installation`` ou ``[devis:<id>]``) ou
    rallume ceux marqués ``[chantier-annule:<id>]`` ; rend leur nombre."""
    from django.db.models import Q
    from .models import ContratMaintenance
    marqueur = f'[chantier-annule:{installation.pk}]'
    q = Q(notes__contains=marqueur) if actif else Q(actif=True) & (
        Q(installation_id=installation.pk)
        | Q(notes__contains=f'[devis:{installation.devis_id}]'))  # '[devis:None]' : aucun
    jour = timezone.localdate().strftime('%d/%m/%Y')
    with transaction.atomic():
        contrats = list(ContratMaintenance.objects.select_for_update().filter(
            q, company_id=installation.company_id).order_by('pk'))
        for contrat in contrats:
            notes = (contrat.notes or '').replace(marqueur, '')
            contrat.notes = notes + ('' if actif else f'\n{marqueur}') + (
                f'\n{phrase} le {jour} : chantier {installation.reference}.')
            contrat.actif = actif
            contrat.save(update_fields=['actif', 'notes'])
    return len(contrats)


def desactiver_contrats_chantier(installation, user=None):
    """ACSV64 — abonné de ``chantier_annule`` : éteint les contrats du chantier."""
    return _basculer_contrats_chantier(installation, False, 'Désactivé (chantier annulé)')


def reactiver_contrats_chantier(installation, user=None):
    """ACSV64 — rallume les seuls contrats éteints par l'annulation du chantier."""
    return _basculer_contrats_chantier(installation, True, 'Réactivé (chantier réactivé)')


def _reactiver_contrat_reaccepte(devis):
    """Ré-acceptation : réactive le contrat désactivé par la dés-acceptation
    de ce devis (marqueur restauré), ou rend ``None`` s'il n'y en a pas."""
    from .models import ContratMaintenance

    contrat = (ContratMaintenance.objects
               .select_for_update()
               .filter(company=devis.company,
                       notes__contains=_marqueur_desaccepte(devis.pk))
               .order_by('pk').first())
    if contrat is None:
        return None
    contrat.actif = True
    contrat.notes = contrat.notes.replace(
        _marqueur_desaccepte(devis.pk), f'[devis:{devis.pk}]')
    contrat.notes += (
        f'\nRéactivé : le devis {devis.reference} a été accepté de nouveau.')
    champs = ['actif', 'notes']
    if devis.date_acceptation:
        contrat.date_debut = devis.date_acceptation
        champs.append('date_debut')
    contrat.save(update_fields=champs)
    return contrat


def creer_contrat_depuis_devis_accepte(*, devis, user=None):
    """XCTR1 — quand un ``ventes.Devis`` contenant AU MOINS UNE ligne dont le
    produit est marqué ``est_recurrent`` passe à accepté, crée IDEMPOTENT un
    ``ContratMaintenance`` pour le client du devis : prix = total TTC des
    lignes récurrentes, périodicité = celle du premier produit récurrent
    trouvé (défaut annuel), ``facturation_active=False`` (comportement
    historique — la facturation récurrente reste un opt-in explicite,
    cf. FG40). Le contrat est lié au devis via une note dans ``notes`` (pas de
    nouvelle FK cross-app).

    Aucune écriture cross-app directe : appelé UNIQUEMENT depuis le receveur
    ``apps/sav/receivers.py`` abonné à ``core.events.devis_accepted``.

    Idempotence : si un ``ContratMaintenance`` référence déjà ce devis dans
    ``notes`` (marqueur ``[devis:<id>]``), ne crée rien (ré-émission du signal,
    double clic) et renvoie ``None``. Un devis SANS ligne récurrente ne crée
    rien non plus (renvoie ``None``).
    """
    from decimal import Decimal

    from .models import ContratMaintenance

    marqueur = f'[devis:{devis.pk}]'
    # Décision fondateur 08/10/2026 — ré-acceptation d'un devis dés-accepté :
    # le contrat désactivé par la dés-acceptation est RÉACTIVÉ, jamais doublé.
    reactive = _reactiver_contrat_reaccepte(devis)
    if reactive is not None:
        return reactive
    if ContratMaintenance.objects.filter(
            company=devis.company, notes__contains=marqueur).exists():
        return None
    # QJR559 — V2 d'un devis signé : un contrat qui porte le marqueur d'une
    # version REMPLACÉE (révision, lue par ``ventes.selectors``) couvre déjà
    # cette vente — jamais un second ContratMaintenance.
    from apps.ventes.selectors import devis_predecesseurs_revision_ids
    for pred_id in devis_predecesseurs_revision_ids(devis):
        if ContratMaintenance.objects.filter(
                company=devis.company,
                notes__contains=f'[devis:{pred_id}]').exists():
            return None

    # ADEV55 — seules les lignes de l'OPTION ACCEPTÉE (comme le gel de
    # nomenclature du chantier) ; les lignes optionnelles non activées sont
    # exclues : le client n'est pas engagé sur la maintenance d'un équipement
    # qu'il n'a pas acheté.
    from apps.ventes.utils.options import lignes_vendues, option_lines
    lignes = list(option_lines(devis))
    lignes_recurrentes = [
        ligne for ligne in lignes
        if getattr(ligne.produit, 'est_recurrent', False)
    ]
    # CIQ640 — ligne O&M C&I (rôle ``om_ci`` du contrat CIQ7) : contrat O&M
    # avec ses prestations nommées, fréquences et prix « à renseigner ».
    lignes_om = [
        ligne for ligne in lignes
        if getattr(ligne.produit, 'role_ci', None) == ROLE_OM_CI
    ]
    if not lignes_recurrentes and not lignes_om:
        return None
    if not lignes_recurrentes:
        return _creer_contrat_om(devis, lignes_om[0], marqueur)

    # ADOC191/ADOC199 — prix × nombre de villas (quantité VENDUE ÷ quantité).
    prix = sum((ligne.total_ht * qte / ligne.quantite * (
        1 + (ligne.taux_tva_effectif or 0) / Decimal('100'))
        for ligne, qte in lignes_vendues(devis) if ligne in lignes_recurrentes), Decimal('0'))

    premiere_periodicite = None
    for ligne in lignes_recurrentes:
        periodicite = getattr(ligne.produit, 'periodicite_defaut', None)
        if periodicite:
            premiere_periodicite = periodicite
            break

    kwargs = dict(
        company=devis.company,
        client=devis.client,
        date_debut=devis.date_acceptation or timezone.localdate(),
        prix=prix,
        actif=True,
        facturation_active=False,
        notes=f'Créé automatiquement depuis le devis {marqueur} '
              f'(ligne(s) récurrente(s) — XCTR1).',
    )
    if premiere_periodicite:
        kwargs['periodicite'] = premiere_periodicite

    installation = _chantier_du_devis(devis)
    if installation is not None:
        kwargs['installation'] = installation

    contrat = ContratMaintenance.objects.create(**kwargs)
    if lignes_om:
        _poser_om(contrat, devis, lignes_om[0])
    return contrat


#: CIQ640 — rôle produit de la ligne O&M C&I (``core.product_roles.ROLES_CI``).
ROLE_OM_CI = 'om_ci'

#: CIQ640 — les quatre prestations nommées d'un contrat O&M C&I (D-CIQ-12),
#: libellés du contrat partagé ``contract_samples/contrat_om.json``. AUCUNE
#: fréquence ni prix : « à renseigner » par Reda.
PRESTATIONS_OM_CI = (
    ('nettoyage', 'Nettoyage des modules'),
    ('inspection', 'Inspection'),
    ('thermographie', 'Thermographie infrarouge'),
    ('test_protections', 'Test des protections'),
)


def _delai_intervention_societe(company):
    """``delai_intervention_suivi_heures`` du réglage société (CIQ622), ou
    None (non engagé)."""
    from apps.parametres.models import CompanyProfile
    try:
        return CompanyProfile.lire(company=company).delai_intervention_suivi_heures
    except CompanyProfile.DoesNotExist:  # profil absent : non engagé
        return None


def _poser_om(contrat, devis, ligne_om):
    """CIQ640 — délai, origine et prestations nommées d'un contrat O&M."""
    from .models import PrestationContrat

    contrat.delai_intervention_heures = _delai_intervention_societe(
        devis.company)
    contrat.origine_devis_id = devis.pk
    contrat.origine_ligne_om_id = ligne_om.pk
    contrat.save(update_fields=['delai_intervention_heures',
                                'origine_devis_id', 'origine_ligne_om_id'])
    PrestationContrat.objects.bulk_create([
        PrestationContrat(company=devis.company, contrat=contrat,
                          type=type_, libelle=libelle)
        for type_, libelle in PRESTATIONS_OM_CI])


def _chantier_du_devis(devis):
    """ASAV6 — le chantier d'un devis, lu par le sélecteur d'installations.

    Le devis n'a PAS d'attribut ``installation`` (le lien est porté par le
    chantier, related_name ``installations``) : l'ancien ``getattr`` rendait
    toujours None. Lecture inter-app scopée société, sans exception avalée.
    """
    from apps.installations.selectors import installation_for_devis
    return installation_for_devis(devis, devis.company)


def _creer_contrat_om(devis, ligne_om, marqueur):
    """CIQ640 — contrat O&M C&I d'un devis accepté SANS ligne récurrente :
    prix « à renseigner » (NULL), aucune facturation, prestations vides."""
    from .models import ContratMaintenance

    kwargs = dict(
        company=devis.company,
        client=devis.client,
        date_debut=devis.date_acceptation or timezone.localdate(),
        prix=None,
        actif=True,
        facturation_active=False,
        notes=f'Créé automatiquement depuis le devis {marqueur} '
              f'(ligne O&M — CIQ640 ; prix et fréquences à renseigner).',
    )
    installation = _chantier_du_devis(devis)
    if installation is not None:
        kwargs['installation'] = installation
    contrat = ContratMaintenance.objects.create(**kwargs)
    _poser_om(contrat, devis, ligne_om)
    return contrat


# ── ZMFG7 — Alias e-mail par catégorie d'équipement ──────────────────────────

def _extract_to_addresses(message):
    """Extrait les adresses du header ``To`` (brut) d'un ``InboundMessage``
    (``core.email_intake``), en minuscules, sans nom affiché."""
    from email.utils import getaddresses

    to_header = (message.raw_headers or {}).get('To', '')
    if not to_header:
        return []
    return [addr.strip().lower()
            for _, addr in getaddresses([to_header]) if addr]


def categorie_pour_alias(company, message):
    """ZMFG7 — ``CategorieEquipement`` de la société dont ``alias_email``
    correspond à UNE des adresses ``To`` du message, ou ``None`` si aucune
    catégorie ne configure cet alias (route FG373 générique inchangée)."""
    from .models import CategorieEquipement

    adresses = _extract_to_addresses(message)
    if not adresses:
        return None
    return (CategorieEquipement.objects
            .filter(company=company, alias_email__in=adresses)
            .exclude(alias_email__isnull=True)
            .exclude(alias_email='')
            .first())


def creer_ticket_depuis_email_alias(message, company):
    """ZMFG7 — Handler enregistré auprès de ``core.email_intake`` (FG373) :
    si le message entrant est adressé à l'alias e-mail d'une
    ``CategorieEquipement``, crée un ticket CORRECTIF pré-catégorisé
    (catégorie posée sur l'équipement via son alias + équipe responsable de
    la catégorie si posée).

    NO-OP total (ne crée rien) si :
      * aucune catégorie de la société ne configure cet alias (route
        générique FG373 inchangée) ;
      * l'expéditeur ne correspond à AUCUN client existant de la société
        (on ne devine jamais un client — mieux vaut ne rien créer qu'un
        ticket orphelin).

    Idempotent par Message-ID : un même message ne crée jamais deux
    tickets (re-poll IMAP, redélivrance).
    """
    categorie = categorie_pour_alias(company, message)
    if categorie is None:
        return None  # pas d'alias configuré → route générique inchangée.

    # ASAV35 — un message d'un fil CONNU ne crée jamais de ticket, même adressé
    # à l'alias d'une catégorie (« répondre à tous ») : le handler de fil
    # (NTSRV1) le rattache au ticket d'origine.
    if ticket_du_fil_email(company, message) is not None:
        return None

    from apps.crm.selectors import find_client_by_email
    from apps.ventes.utils.references import create_with_reference
    from .models import Ticket

    client = find_client_by_email(message.from_email, company=company)
    if client is None:
        return None  # expéditeur inconnu → aucun ticket orphelin créé.

    marqueur = f'[email:{message.message_id}]' if message.message_id else None
    if marqueur:
        existant = Ticket.objects.filter(
            company=company, description__startswith=marqueur).first()
        if existant is not None:
            return existant

    sujet = (message.subject or 'Demande reçue par e-mail').strip()
    corps = message.body or ''
    description = f'{marqueur} {sujet}\n\n{corps}' if marqueur else f'{sujet}\n\n{corps}'

    def _create(ref):
        return Ticket.objects.create(
            technicien_responsable=technicien_a_la_creation(company),
            company=company, reference=ref, client=client,
            type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.NOUVEAU,
            categorie_equipement=categorie,
            equipe=categorie.equipe_responsable,
            date_ouverture=timezone.localdate(),
            description=description[:4000])
    # AUD519 — même échéance SLA que le chemin manuel.
    return poser_sla_due_at(
        create_with_reference(Ticket, 'SAV', company, _create))


def register_email_alias_handler():
    """ZMFG7 — Abonne ``creer_ticket_depuis_email_alias`` au bus e-mail
    entrant (``core.email_intake``), câblé depuis ``SavConfig.ready()``.
    ``core`` ne connaît jamais ``apps.sav`` — même patron de découplage que
    les autres handlers du registre (docstring ``core/email_intake.py``)."""
    from core.email_intake import register_handler

    register_handler(creer_ticket_depuis_email_alias)


# ── NTSRV1 — Threading e-mail entrant → ticket (handler du registre FG373) ───
# AUCUNE connexion IMAP ici : la récupération + le parsing (Message-ID /
# In-Reply-To / References) sont faits UNE FOIS par le registre générique
# ``core/email_intake.py`` (FG373), gated par la même ``IntegrationConfig``
# TYPE_EMAIL_IN société-scopée. ``apps.sav`` ne fait qu'ABONNER un handler
# depuis son ``apps.py ready()`` — jamais un second poller.

def _racines_fil(message):
    """Identifiants qui rattachent ``message`` à un fil déjà connu."""
    return {r for r in (getattr(message, 'thread_root', '') or '',
                        getattr(message, 'in_reply_to', '') or '',
                        getattr(message, 'message_id', '') or '') if r}


def ticket_du_fil_email(company, message):
    """NTSRV1 — ticket déjà rattaché au fil de ``message``, ou ``None``.

    Un message est « du même fil » si sa racine (1er ``References``, sinon
    ``In-Reply-To``, sinon son propre ``Message-ID``) correspond à la racine
    OU au ``Message-ID`` d'un message déjà enregistré pour la société. C'est
    ce qui garantit qu'une réponse du client revient sur le MÊME ticket au
    lieu d'en ouvrir un second."""
    from django.db.models import Q

    from .models import TicketEmailThread

    racines = _racines_fil(message)
    if not racines:
        return None
    ligne = (TicketEmailThread.objects
             .filter(company=company)
             .filter(Q(thread_root__in=racines) | Q(message_id__in=racines))
             .select_related('ticket')
             .order_by('id')
             .first())
    return ligne.ticket if ligne is not None else None


def _ticket_deja_cree_par_alias(company, message):
    """ZMFG7 crée un ticket AVANT ce handler quand le message arrive sur
    l'alias d'une catégorie d'équipement (il est enregistré en premier) et
    marque sa description ``[email:<message_id>]``. On le RÉUTILISE au lieu
    d'ouvrir un doublon — les deux handlers du registre coexistent."""
    from .models import Ticket

    message_id = getattr(message, 'message_id', '') or ''
    if not message_id:
        return None
    return Ticket.objects.filter(
        company=company,
        description__startswith=f'[email:{message_id}]').first()


def enregistrer_message_email(ticket, *, message_id, thread_root='',
                              in_reply_to='', expediteur='', destinataire='',
                              sujet='', corps='', direction=None,
                              date_reception=None):
    """NTSRV1 — enregistre UNE ligne de fil e-mail sur un ticket.

    ``pieces_jointes`` reste ``None`` sur le chemin entrant : le registre
    générique FG373 ne parse pas (encore) les pièces jointes — le champ est
    prêt à recevoir les ids ``records.Attachment`` (magasin MinIO existant)
    le jour où il les exposera, jamais un second magasin de fichiers."""
    from .models import TicketEmailThread

    direction = direction or TicketEmailThread.Direction.ENTRANT
    return TicketEmailThread.objects.create(
        company=ticket.company, ticket=ticket,
        message_id=message_id, in_reply_to=in_reply_to or '',
        thread_root=thread_root or message_id or '',
        expediteur=(expediteur or '')[:254],
        destinataire=(destinataire or '')[:254],
        sujet=(sujet or '')[:255], corps_brut=corps or '',
        direction=direction,
        date_reception=date_reception or timezone.now())


def handler_ticket_entrant(message, company):
    """NTSRV1 — Handler enregistré sur le registre ``core.email_intake``
    (FG373) : rattache un e-mail entrant au ticket de son FIL, ou ouvre un
    ticket quand le fil est inconnu.

    Précédence :
      1. message déjà enregistré (même ``Message-ID``) → no-op (idempotent :
         re-poll IMAP / redélivrance ne duplique jamais) ;
      2. fil connu (``thread_root``/``In-Reply-To``) → on attache le message
         au ticket existant, JAMAIS un second ticket ;
      3. ticket tout juste créé par l'alias ZMFG7 pour ce même message → on
         le réutilise ;
      4. sinon, on ouvre un ticket ``canal_ouverture=email`` — à condition
         que l'expéditeur corresponde à un client connu de la société (sinon
         NO-OP : mieux vaut ne rien créer qu'un ticket orphelin, même règle
         que ZMFG7).

    Le corps du message est journalisé au chatter en interaction typée
    ``TicketActivity`` ``kind='email'``. Ne lève jamais : un handler qui
    échoue n'arrête pas les autres (``core.email_intake._dispatch``)."""
    from . import activity
    from .models import Ticket, TicketEmailThread

    message_id = (getattr(message, 'message_id', '') or '').strip()
    if message_id and TicketEmailThread.objects.filter(
            company=company, message_id=message_id).exists():
        return None  # déjà traité — idempotent.

    ticket = ticket_du_fil_email(company, message)
    if ticket is None:
        ticket = _ticket_deja_cree_par_alias(company, message)

    sujet = (getattr(message, 'subject', '') or '').strip()
    corps = getattr(message, 'body', '') or ''
    expediteur = (getattr(message, 'from_email', '') or '').strip()

    if ticket is None:
        from apps.crm.selectors import find_client_by_email
        from apps.ventes.utils.references import create_with_reference

        client = find_client_by_email(expediteur, company=company)
        if client is None:
            return None  # expéditeur inconnu → aucun ticket orphelin.

        def _create(ref):
            return Ticket.objects.create(
                technicien_responsable=technicien_a_la_creation(company),
                company=company, reference=ref, client=client,
                type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.NOUVEAU,
                canal_ouverture=Ticket.CanalOuverture.EMAIL,
                date_ouverture=timezone.localdate(),
                description=(f'{sujet or "Demande reçue par e-mail"}\n\n'
                             f'{corps}')[:4000])
        # AUD519 — même échéance SLA que le chemin manuel.
        ticket = poser_sla_due_at(
            create_with_reference(Ticket, 'SAV', company, _create))

    enregistrer_message_email(
        ticket, message_id=message_id,
        thread_root=getattr(message, 'thread_root', '') or '',
        in_reply_to=getattr(message, 'in_reply_to', '') or '',
        expediteur=expediteur, sujet=sujet, corps=corps,
        direction=TicketEmailThread.Direction.ENTRANT)
    activity.log_email(
        ticket, None,
        f'E-mail reçu de {expediteur or "expéditeur inconnu"}'
        + (f' — « {sujet} »' if sujet else '')
        + (f'\n\n{corps}' if corps else ''))
    return ticket


def register_email_ticket_handler():
    """NTSRV1 — Abonne ``handler_ticket_entrant`` au registre e-mail entrant.

    Câblé depuis ``SavConfig.ready()`` APRÈS le handler d'alias ZMFG7 : le
    routage par alias (catégorie d'équipement) garde la priorité, et ce
    handler-ci récupère son ticket au lieu d'en ouvrir un second."""
    from core.email_intake import register_handler

    register_handler(handler_ticket_entrant)


# ── NTSRV8 — Débordement d'équipe : une PROPOSITION, jamais une action ──────

def debordement_equipe(equipe):
    """NTSRV8 — PROPOSE le transfert des tickets excédentaires d'une équipe
    saturée vers l'équipe active la MOINS chargée. **N'ÉCRIT RIEN.**

    Renvoie toujours un dict lisible :
    ``{'equipe_id', 'equipe_nom', 'capacite', 'charge', 'excedent',
    'equipe_cible_id', 'equipe_cible_nom', 'tickets_proposes': [...]}``.

    ``excedent = 0`` (et ``tickets_proposes = []``) quand l'équipe n'a
    déclaré AUCUNE capacité (``capacite_max_tickets_ouverts`` NULL) ou qu'elle
    est sous sa capacité — c'est le comportement par défaut de tout le parc
    existant. La réaffectation réelle passe par une ACTION explicite
    (``tickets/{id}/reaffecter-equipe/``) : jamais un effet de bord de cette
    lecture (critère d'acceptation NTSRV8).
    """
    from .models import EquipeMaintenance
    from .selectors import charge_equipe, charges_equipes, file_attente_equipe

    base = {
        'equipe_id': getattr(equipe, 'pk', None),
        'equipe_nom': getattr(equipe, 'nom', ''),
        'capacite': getattr(equipe, 'capacite_max_tickets_ouverts', None),
        'charge': 0,
        'excedent': 0,
        'equipe_cible_id': None,
        'equipe_cible_nom': '',
        'tickets_proposes': [],
    }
    if equipe is None:
        return base

    base['charge'] = charge_equipe(equipe)
    capacite = equipe.capacite_max_tickets_ouverts
    if not capacite:
        return base  # aucune capacité déclarée → aucun débordement.

    excedent = base['charge'] - capacite
    if excedent <= 0:
        return base

    # Équipe cible = l'équipe ACTIVE la moins chargée (hors elle-même) qui
    # n'est pas elle-même déjà saturée.
    charges = charges_equipes(equipe.company)
    charges.pop(equipe.pk, None)
    cible = None
    if charges:
        autres = {e.pk: e for e in EquipeMaintenance.objects.filter(
            pk__in=list(charges.keys()))}
        candidates = []
        for equipe_id, charge in charges.items():
            autre = autres.get(equipe_id)
            if autre is None:
                continue
            plafond = autre.capacite_max_tickets_ouverts
            if plafond and charge >= plafond:
                continue  # déjà saturée : on ne déplace pas le problème.
            candidates.append((charge, equipe_id, autre))
        if candidates:
            candidates.sort(key=lambda item: (item[0], item[1]))
            cible = candidates[0][2]

    # Les tickets proposés sont les PLUS RÉCENTS de la file d'attente : les
    # plus anciens restent où ils sont (leur SLA court déjà).
    file_attente = list(file_attente_equipe(equipe))
    proposes = list(reversed(file_attente))[:excedent]

    base['excedent'] = excedent
    if cible is not None:
        base['equipe_cible_id'] = cible.pk
        base['equipe_cible_nom'] = cible.nom
    base['tickets_proposes'] = [{
        'id': t.pk, 'reference': t.reference,
        'client': getattr(t.client, 'nom', '') or '',
        'date_ouverture': t.date_ouverture,
        'sla_due_at': t.sla_due_at,
    } for t in proposes]
    return base


def reaffecter_equipe(ticket, equipe, user=None):
    """NTSRV8 — ACTION explicite : change l'équipe d'un ticket et le trace au
    chatter. C'est le SEUL chemin d'écriture du débordement — la proposition
    (``debordement_equipe``) n'écrit jamais.

    Lève ``ValueError`` (message FR nommant le champ) si l'équipe cible
    appartient à une autre société."""
    from . import activity

    if equipe is not None and equipe.company_id != ticket.company_id:
        raise ValueError('equipe: équipe inconnue.')

    ancienne = ticket.equipe
    if ancienne is not None and equipe is not None and ancienne.pk == equipe.pk:
        return ticket  # idempotent : déjà sur cette équipe.

    ticket.equipe = equipe
    ticket.save(update_fields=['equipe'])
    activity.log_note(
        ticket, user,
        'Équipe réaffectée : '
        f'{getattr(ancienne, "nom", "—")} → {getattr(equipe, "nom", "—")}')
    return ticket


# ── NTSRV3 — Canal WhatsApp entrant (GATED par clé, no-op sans clé) ─────────

def whatsapp_api_key():
    """NTSRV3 — clé WhatsApp Business configurée, ou chaîne vide.

    Précédence : ``settings.WHATSAPP_BUSINESS_API_KEY`` (posé par
    ``override_settings`` en test / par l'env en prod) puis la variable
    d'environnement du même nom. Vide = intégration ÉTEINTE : le webhook
    répond 404 et AUCUN appel sortant n'est jamais tenté."""
    import os

    from django.conf import settings

    valeur = getattr(settings, 'WHATSAPP_BUSINESS_API_KEY', None)
    if valeur is None:
        valeur = os.environ.get('WHATSAPP_BUSINESS_API_KEY', '')
    return (valeur or '').strip()


def extraire_message_whatsapp(payload):
    """NTSRV3 — ``(message_id, telephone, texte)`` d'une charge utile WhatsApp
    Cloud API, ou ``(None, None, None)`` si elle n'en contient aucun.

    Accepte la forme officielle Meta
    (``entry[].changes[].value.messages[]``) ET une forme plate
    ``{'message_id', 'from', 'text'}`` (relais interne / rejeu manuel).
    Purement défensive : jamais d'exception sur une charge inattendue."""
    if not isinstance(payload, dict):
        return (None, None, None)

    for entry in (payload.get('entry') or []):
        if not isinstance(entry, dict):
            continue
        for change in (entry.get('changes') or []):
            valeur = (change or {}).get('value') or {}
            for message in (valeur.get('messages') or []):
                if not isinstance(message, dict):
                    continue
                texte = ((message.get('text') or {}).get('body')
                         if isinstance(message.get('text'), dict)
                         else message.get('text'))
                return (str(message.get('id') or '').strip(),
                        str(message.get('from') or '').strip(),
                        (texte or '').strip())

    telephone = str(payload.get('from') or payload.get('telephone') or '').strip()
    if telephone:
        texte = payload.get('text')
        if isinstance(texte, dict):
            texte = texte.get('body')
        return (str(payload.get('message_id') or payload.get('id') or '').strip(),
                telephone, (texte or '').strip())
    return (None, None, None)


def _reglage_sav(nom, defaut=''):
    """Réglage lu à l'APPEL : ``settings`` d'abord (``override_settings``
    en test), puis la variable d'environnement du même nom."""
    import os

    from django.conf import settings

    valeur = getattr(settings, nom, None)
    if valeur is None:
        valeur = os.environ.get(nom, defaut)
    return valeur


def whatsapp_app_secret():
    """ASEC36 — secret d'application Meta qui signe le webhook SAV entrant
    (``SAV_WHATSAPP_APP_SECRET``), ou chaîne vide. Vide = le webhook REFUSE
    tout (fail-closed) : aucun message non signé n'écrit jamais en base."""
    return str(_reglage_sav('SAV_WHATSAPP_APP_SECRET') or '').strip()


def extraire_destinataire_whatsapp(payload):
    """ASEC36 — identifiant du NUMÉRO DESTINATAIRE (le numéro WhatsApp
    Business de la société qui reçoit) : ``value.metadata.phone_number_id``
    de la forme Meta, ou ``phone_number_id`` de la forme plate. Chaîne vide
    si absent. Jamais d'exception sur une charge inattendue."""
    if not isinstance(payload, dict):
        return ''
    for entry in (payload.get('entry') or []):
        if not isinstance(entry, dict):
            continue
        for change in (entry.get('changes') or []):
            valeur = (change or {}).get('value') if isinstance(
                change, dict) else None
            if not isinstance(valeur, dict):
                continue
            meta = valeur.get('metadata')
            if isinstance(meta, dict) and meta.get('phone_number_id'):
                return str(meta.get('phone_number_id')).strip()
    return str(payload.get('phone_number_id') or '').strip()


def societe_pour_numero_whatsapp(phone_number_id):
    """ASEC36 — société rattachée au numéro destinataire, ou ``None``.

    ``SAV_WHATSAPP_NUMEROS`` déclare le rattachement ``numéro → société`` :
    un dict ``{phone_number_id: company_id}`` (settings) ou la chaîne
    ``"<phone_number_id>=<company_id>,..."`` (environnement). Un numéro non
    déclaré ne se rattache à RIEN — jamais de repli sur « la première
    société » (C-ASEC-012)."""
    from authentication.models import Company

    cle = str(phone_number_id or '').strip()
    if not cle:
        return None
    brut = _reglage_sav('SAV_WHATSAPP_NUMEROS') or {}
    table = {}
    if isinstance(brut, dict):
        table = {str(k).strip(): v for k, v in brut.items()}
    else:
        for paire in str(brut).split(','):
            if '=' in paire:
                numero, _, cid = paire.partition('=')
                table[numero.strip()] = cid.strip()
    company_id = table.get(cle)
    try:
        company_id = int(str(company_id).strip())
    except (TypeError, ValueError):
        return None
    return Company.objects.filter(pk=company_id).first()


def ticket_whatsapp_ouvert(company, client):
    """NTSRV3 — ticket OUVERT le plus récent de ce client déjà ouvert par
    WhatsApp, ou ``None`` (on ne rattache jamais un message WhatsApp à un
    ticket ouvert par un AUTRE canal : cela mélangerait deux conversations)."""
    from .models import Ticket

    return (Ticket.objects
            .filter(company=company, client=client, annule=False,
                    statut__in=Ticket.OPEN_STATUTS,
                    canal_ouverture=Ticket.CanalOuverture.WHATSAPP)
            .order_by('-date_creation', '-id')
            .first())


def traiter_message_whatsapp(company, *, message_id, telephone, texte):
    """NTSRV3 — rattache un message WhatsApp entrant au ticket ouvert du
    client (matché par NUMÉRO via ``crm.selectors.find_client_by_phone``), ou
    en ouvre un nouveau. Renvoie ``(ticket, cree)`` ou ``(None, False)``
    quand le numéro ne correspond à aucun client (aucun ticket orphelin —
    même règle que les canaux e-mail)."""
    from apps.crm.selectors import find_client_by_phone
    from apps.ventes.utils.references import create_with_reference

    from . import activity
    from .models import Ticket

    client = find_client_by_phone(company, telephone)
    if client is None:
        return (None, False)

    ticket = ticket_whatsapp_ouvert(company, client)
    cree = False
    if ticket is None:
        def _create(ref):
            return Ticket.objects.create(
                technicien_responsable=technicien_a_la_creation(company),
                company=company, reference=ref, client=client,
                type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.NOUVEAU,
                canal_ouverture=Ticket.CanalOuverture.WHATSAPP,
                date_ouverture=timezone.localdate(),
                description=(texte or 'Message WhatsApp reçu')[:4000])
        # AUD519 — même échéance SLA que le chemin manuel.
        ticket = poser_sla_due_at(
            create_with_reference(Ticket, 'SAV', company, _create))
        cree = True

    activity.log_whatsapp(
        ticket, None,
        f'WhatsApp reçu de {telephone}' + (f'\n\n{texte}' if texte else ''))
    return (ticket, cree)


# ── NTPRT16 — « Mes contrats » : demande client de renouvellement/résiliation ─

class DemandeContratMaintenanceError(Exception):
    """Levée quand une demande portail sur un contrat de maintenance est
    invalide (type inconnu)."""


#: Libellés FR des deux demandes possibles — mêmes intitulés que le pendant
#: ``contrats.services.demander_action_portail`` (XCTR14) pour que l'écran
#: « Mes contrats » présente une seule terminologie au client.
DEMANDES_CONTRAT_MAINTENANCE = {
    'renouvellement': 'Demande de renouvellement',
    'resiliation': 'Demande de résiliation',
}


def demander_action_portail_maintenance(contrat, *, type_demande, message='',
                                        demandeur=None):
    """NTPRT16 — enregistre une DEMANDE client sur un contrat de maintenance.

    Côté client, « Demander un renouvellement » / « Demander une résiliation »
    reste une DEMANDE traitée en interne : cette fonction ne touche JAMAIS
    ``ContratMaintenance.actif`` ni aucune date du contrat. Elle journalise la
    demande et notifie l'interne — la décision, elle, se prend dans l'ERP.

    ``ContratMaintenance`` n'a pas de chatter propre (contrairement à
    ``contrats.Contrat`` → ``ContratActivity``) : la note est donc portée par le
    chatter GÉNÉRIQUE du socle ``records.Activity`` (ARC8, ``kind=note``,
    ``company`` explicite) plutôt que par un nouveau journal maison, et jamais
    par ``TicketActivity`` — un renouvellement d'abonnement n'est pas un ticket
    SAV et ne doit pas entrer dans les compteurs/SLA du support.

    Renvoie l'entrée ``records.Activity`` créée.
    """
    libelle = DEMANDES_CONTRAT_MAINTENANCE.get(type_demande)
    if libelle is None:
        raise DemandeContratMaintenanceError('Type de demande invalide.')

    texte = libelle
    message = (message or '').strip()
    if message:
        texte = f'{texte} — {message[:2000]}'

    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Activity

    activite = Activity.objects.create(
        company=contrat.company,
        content_type=ContentType.objects.get_for_model(type(contrat)),
        object_id=contrat.id,
        kind=Activity.Kind.NOTE,
        summary=libelle[:255],
        body=f'[Portail client] {texte}',
        created_by=demandeur,
    )
    _notifier_demande_contrat_maintenance(contrat, libelle)
    return activite


def _notifier_demande_contrat_maintenance(contrat, titre):
    """Notifie l'interne d'une demande portail sur un contrat de maintenance.

    Frontière cross-app : appelle EXCLUSIVEMENT
    ``apps.notifications.services`` (jamais ses ``models``/``views``), import
    fonction-local. BEST-EFFORT : une erreur de notification ne fait jamais
    échouer l'enregistrement de la demande, déjà journalisée."""
    try:
        from apps.notifications.services import notify_many, resolve_recipients
    except Exception:  # pragma: no cover - app notifications absente
        logger.warning("sav._notifier_demande_contrat_maintenance : exception ignorée", exc_info=True)
        return
    client_nom = str(contrat.client) if contrat.client_id else 'Un client'
    body = (f'{client_nom} a demandé « {titre.lower()} » sur son contrat de '
            'maintenance. Aucun statut n\'a été modifié : la demande est à '
            'traiter en interne.')
    try:
        notify_many(  # ASOC93 — type dédié, jamais `digest`
            resolve_recipients(contrat.company, cle := 'sav_demande_contrat_portail'), cle, titre,
            body=body, link='/sav/contrats', company=contrat.company)
    except Exception:  # pragma: no cover - défensif (best-effort)
        logger.warning(
            'NTPRT16: notification de demande portail échouée (contrat %s)',
            getattr(contrat, 'pk', '?'), exc_info=True)


class EmailNonConfigure(ValueError):
    """AMSG57 / api-fuzz #1377 — refus d'ÉTAT (aucun e-mail ne part sur ce
    serveur) : la vue le sert en 409, les autres ``ValueError`` restent 400."""


def repondre_par_email(ticket, *, corps, sujet='', destinataire='',
                       user=None):
    """NTSRV1 — envoie une réponse e-mail depuis un ticket et logue le fil.

    Le message sortant porte les en-têtes ``In-Reply-To``/``References`` du
    dernier message ENTRANT du fil : la réponse du client reste dans le même
    fil côté messagerie, et revient donc sur le même ticket.

    Key-gated par construction : l'envoi passe par ``django.core.mail`` —
    sans clé fournisseur configurée (``SENDGRID_API_KEY``…) le backend reste
    la console, donc NO-OP réseau silencieux. ``fail_silently`` : un envoi
    raté ne casse jamais le ticket. Renvoie la ligne ``TicketEmailThread``
    créée.

    Lève ``ValueError`` (message FR nommant le champ fautif) si le corps est
    vide ou si aucun destinataire n'est résolvable."""
    from email.utils import make_msgid

    from django.conf import settings
    from django.core.mail import EmailMessage

    from . import activity
    from .models import TicketEmailThread

    corps = (corps or '').strip()
    if not corps:
        raise ValueError('corps: le corps du message est obligatoire.')

    destinataire = (destinataire or '').strip()
    if not destinataire:
        destinataire = (getattr(ticket.client, 'email', '') or '').strip()
    if not destinataire:
        raise ValueError(
            'destinataire: aucune adresse e-mail — le client de ce ticket '
            "n'en a pas ; renseignez-la sur sa fiche ou saisissez-la ici.")
    from apps.ventes.email_service import is_email_configured
    if not is_email_configured():  # AMSG57 — jamais « envoyé » quand rien ne part
        raise EmailNonConfigure("detail: e-mail non configuré — rien n'est parti.")

    dernier = (TicketEmailThread.objects
               .filter(ticket=ticket,
                       direction=TicketEmailThread.Direction.ENTRANT)
               .order_by('-date_reception', '-id')
               .first())
    if not sujet:
        base = (dernier.sujet if dernier is not None else '') or ticket.reference
        sujet = base if base.lower().startswith('re:') else f'Re: {base}'

    message_id = make_msgid().strip('<> ')
    thread_root = (dernier.thread_root or dernier.message_id) if dernier else message_id

    email = EmailMessage(
        subject=sujet, body=corps,
        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
        to=[destinataire],
        headers={'Message-ID': f'<{message_id}>'},
    )
    if dernier is not None and dernier.message_id:
        email.extra_headers['In-Reply-To'] = f'<{dernier.message_id}>'
        email.extra_headers['References'] = f'<{thread_root}>'
    try:
        email.send(fail_silently=False)
    except Exception:  # noqa: BLE001 — un envoi raté ne casse jamais le ticket (D-ENF22-BLE001)
        logger.warning('NTSRV1: envoi e-mail sortant ticket %s échoué',
                       getattr(ticket, 'pk', '?'), exc_info=True)
        raise ValueError("detail: l'envoi de l'e-mail a échoué — rien n'est parti.")

    ligne = enregistrer_message_email(
        ticket, message_id=message_id, thread_root=thread_root,
        in_reply_to=(dernier.message_id if dernier is not None else ''),
        expediteur=getattr(settings, 'DEFAULT_FROM_EMAIL', '') or '',
        destinataire=destinataire, sujet=sujet, corps=corps,
        direction=TicketEmailThread.Direction.SORTANT)
    activity.log_email(
        ticket, user, f'E-mail envoyé à {destinataire} — « {sujet} »\n\n{corps}')
    return ligne


# ── AGR619 — modèle d'entretien « Pompage solaire » (semé, idempotent) ──────
# Aucun intervalle, aucun seuil, aucun chiffre : la périodicité vient du
# contrat et le seuil d'heures XSAV17 (`entretien_toutes_les_heures`) est
# saisi par la société.
MODELE_ENTRETIEN_POMPAGE_NOM = 'Entretien pompage solaire'
MODELE_ENTRETIEN_POMPAGE_ETAPES = [
    ('pompage_nettoyage_panneaux', 'Nettoyage des panneaux (poussière, sable)'),
    ('pompage_connexions_dc_terre',
     'Serrage et état des connexions DC et de la terre'),
    ('pompage_isolement', 'Isolement moteur + câble mesuré'),
    ('pompage_courant_phase', 'Courant par phase comparé à la plaque'),
    ('pompage_variateur', 'Paramètres et journal de défauts du variateur'),
    ('pompage_clapet_colonne', 'Clapet, colonne et étanchéité des raccords'),
    ('pompage_niveau_dynamique', 'Niveau dynamique relevé'),
    ('pompage_releves', "Relevé des heures et de l'index m³"),
    ('pompage_marche_a_sec', 'Sonde marche à sec (si posée)'),
    ('pompage_photos', 'Photos'),
]


def ensure_modele_entretien_pompage(company):
    """AGR619 — sème UNE SEULE FOIS le modèle de checklist d'entretien
    « Entretien pompage solaire » (idempotent, additif, sans gate). Jamais
    recréé s'il a été renommé ou désactivé : le marqueur est sa première
    étape (clé stable), cherchée sur TOUS les modèles de la société, actifs
    ou non. Renvoie le modèle créé, ou None s'il existait déjà."""
    if company is None:
        return None
    from .models import MaintenanceChecklistItem, MaintenanceChecklistTemplate
    marqueur = MODELE_ENTRETIEN_POMPAGE_ETAPES[0][0]
    if (MaintenanceChecklistItem.objects.filter(
            company=company, cle=marqueur).exists()
            or MaintenanceChecklistTemplate.objects.filter(
                company=company, nom=MODELE_ENTRETIEN_POMPAGE_NOM).exists()):
        return None
    modele = MaintenanceChecklistTemplate.objects.create(
        company=company, nom=MODELE_ENTRETIEN_POMPAGE_NOM, actif=True,
        protege=False)
    for i, (cle, libelle) in enumerate(MODELE_ENTRETIEN_POMPAGE_ETAPES):
        MaintenanceChecklistItem.objects.create(
            company=company, template=modele, cle=cle, libelle=libelle,
            ordre=i)
    return modele


# ── CIQ641 — modèle d'entretien « Site professionnel » (semé, idempotent) ───
# Même patron qu'AGR619. Aucun intervalle, aucun seuil, aucun chiffre : la
# fréquence de chaque prestation vient du contrat O&M (CIQ640).
MODELE_ENTRETIEN_CI_NOM = 'Entretien site professionnel'
MODELE_ENTRETIEN_CI_ETAPES = [
    ('ci_panneaux_etat_nettoyage', 'État et nettoyage des panneaux'),
    ('ci_connexions_dc_ac',
     'Serrage et échauffement des connexions DC/AC (thermographie si prévue '
     'au contrat)'),
    ('ci_parafoudres', 'État des parafoudres'),
    ('ci_onduleurs',
     'Filtres, ventilation et journal de défauts des onduleurs'),
    ('ci_protections_coupure',
     'Essai des protections et du dispositif de coupure'),
    ('ci_continuite_terre', 'Continuité de terre'),
    ('ci_etiquetage', 'Étiquetage'),
    ('ci_supervision_compteur',
     'Relevé de la supervision et du compteur de production'),
    ('ci_structure_etancheite', 'Structure, fixations et étanchéité'),
    ('ci_photos', 'Photos'),
]


def ensure_modele_entretien_ci(company):
    """CIQ641 — sème UNE SEULE FOIS le modèle de checklist d'entretien
    « Entretien site professionnel » (idempotent, additif). Jamais recréé
    s'il a été renommé ou désactivé : le marqueur est sa première étape (clé
    stable), cherchée sur TOUS les modèles de la société, actifs ou non.
    Renvoie le modèle créé, ou None s'il existait déjà."""
    if company is None:
        return None
    from .models import MaintenanceChecklistItem, MaintenanceChecklistTemplate
    marqueur = MODELE_ENTRETIEN_CI_ETAPES[0][0]
    if (MaintenanceChecklistItem.objects.filter(
            company=company, cle=marqueur).exists()
            or MaintenanceChecklistTemplate.objects.filter(
                company=company, nom=MODELE_ENTRETIEN_CI_NOM).exists()):
        return None
    modele = MaintenanceChecklistTemplate.objects.create(
        company=company, nom=MODELE_ENTRETIEN_CI_NOM, actif=True,
        protege=False)
    for i, (cle, libelle) in enumerate(MODELE_ENTRETIEN_CI_ETAPES):
        MaintenanceChecklistItem.objects.create(
            company=company, template=modele, cle=cle, libelle=libelle,
            ordre=i)
    return modele


# ── ASAV20 — retards SLA à signaler (lu par le balayage notifications) ──────
def signaler_tickets_en_retard(company, today=None):
    """ASAV20 — tickets de ``company`` NOUVELLEMENT en retard SLA, marqués
    ``sla_breach=True`` ici même (clé partagée avec ``scan_sla_breaches`` :
    qui pose le drapeau le premier notifie, l'autre voit « déjà signalé » —
    UNE notification par ticket et par épisode de retard).

    Vide quand la société n'a pas activé le SLA (l'interrupteur gouverne les
    notifications, ASAV57). La décision du retard est
    ``selectors.ticket_en_retard_sla`` (pauses décomptées)."""
    from .models import SavSlaSettings, Ticket
    from .selectors import ticket_en_retard_sla

    if not SavSlaSettings.get(company).sla_breach_enabled:
        return []
    today = today or timezone.localdate()
    signales = []
    candidats = (Ticket.objects
                 .filter(company=company, statut__in=Ticket.OPEN_STATUTS,
                         annule=False, sla_due_at__isnull=False,
                         sla_breach=False)
                 .select_related('technicien_responsable', 'client'))
    for ticket in candidats:
        if not ticket_en_retard_sla(ticket, today, sla_actif=True):
            continue
        ticket.sla_breach = True
        ticket.save(update_fields=['sla_breach'])
        signales.append(ticket)
    return signales


# ── ASAV2 — UNE décision « qui paie » pour toutes les portes ────────────────
def decision_facturation(ticket, user, override=False):
    """ASAV2 — LE service qui décide qui paie un ticket SAV, appelé par
    ``generer-facture``, ``facturer`` et ``creer-devis`` (les trois portes
    donnent la même réponse sur les mêmes cas).

    Ordre (ACSV109) : (1) couverture : celle posée à la main si elle l'est,
    sinon la calculée (garantie, contrat — quotas inclus —, facturable),
    jugée à l'ouverture (ASAV4) ; garantie de chantier à confirmer → 409 ;
    (2) récidive non facturable (XFSM15) → 403 sauf ``override`` responsable.

    Renvoie un dict ``{'refuse': bool, 'http': int|None, 'detail': str,
    'couverture': str, 'couvert': bool}``. ``couvert`` = garantie ou contrat
    : la facture est posée à 0 DH et aucun devis n'est créé."""
    from authentication.models import CustomUser
    from .models import Ticket

    couverture = ticket.couverture
    if couverture == Ticket.Couverture.A_DETERMINER:
        couverture = ticket.couverture_calculee()
    if couverture == Ticket.Couverture.A_DETERMINER:
        # ASAV11 (D-ASAV-2) — garantie de chantier à confirmer : jamais
        # facturé d'office (ACSV109 : avant le refus récidive).
        return {
            'refuse': True, 'http': 409,
            'detail': 'Garantie de chantier à confirmer avant de facturer.',
            'couverture': couverture, 'couvert': False,
        }
    if ticket.non_facturable:
        # ASAV104 — palier Administrateur/Responsable (``menu_tier``), celui
        # qui affiche le bouton : ``is_responsable`` passe pour tout rôle.
        est_responsable = getattr(user, 'menu_tier', None) in (
            CustomUser.ROLE_ADMIN, CustomUser.ROLE_RESPONSABLE)
        if not override or not est_responsable:
            return {
                'refuse': True, 'http': 403,
                'detail': ('Ticket récidive marqué non-facturable — '
                           'override responsable requis.'),
                'couverture': ticket.couverture, 'couvert': False,
            }
    return {
        'refuse': False, 'http': None, 'detail': '',
        'couverture': couverture,
        'couvert': couverture in (
            Ticket.Couverture.GARANTIE, Ticket.Couverture.CONTRAT),
    }
