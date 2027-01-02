"""Services XKB2/XKB3/ZCTR7/ZCTR8 — demandes d'approbation ad-hoc + délégation
+ options de catégorie + demande d'info + ordre séquentiel/parallèle.

Toute la logique de validation/soumission des ``ApprovalRequest`` vit ici
pour que les vues restent minces. Reste à l'intérieur de ``apps.automation`` ;
utilise ``apps.records`` (app fondation, exemptée de la règle de frontière
cross-app) directement pour les pièces jointes génériques. La notification du
demandeur (ZCTR8) passe par ``apps.notifications.services.notify`` — best-
effort : si l'événement n'est pas (encore) enregistré côté ``notifications``,
l'appel no-op proprement (aucune exception), donc rien ne casse ici.
"""
import logging

from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.utils import timezone

from core.user_display import nom_affiche

from .models import ApprovalDecision, ApprovalDelegation, ApprovalRequest

logger = logging.getLogger(__name__)


def _notify_best_effort(user, event_type, title, body='', company=None,
                        link=None):
    """Notifie ``user`` best-effort ; n'élève JAMAIS (voir docstring module)."""
    if user is None:
        return
    try:
        from apps.notifications.services import notify
        notify(user, event_type, title, body=body, company=company, link=link)
    except Exception:  # pragma: no cover - best-effort
        logger.debug('automation: notification best-effort échouée',
                     exc_info=True)


def _prevenir_approbateurs(req, titre, corps):
    """ASOC21 — les approbateurs (``resolve_recipients``, APPROVAL_REQUESTED)
    hors demandeur et hors décideurs déjà passés : ceux qui doivent agir."""
    from apps.notifications.services import resolve_recipients
    from apps.notifications.types_evenements import EventType

    deja = {req.demandeur_id, *req.decisions.values_list('decided_by_id',
                                                         flat=True)}
    prevenus = [
        user for user in resolve_recipients(
            req.company, EventType.APPROVAL_REQUESTED) if user.pk not in deja]
    for user in prevenus:
        _notify_best_effort(user, EventType.APPROVAL_REQUESTED, titre,
                            body=corps, company=req.company)
    prevenir_suppleants(
        prevenus, titre, corps, company=req.company,
        link='/approbations?source=demande_libre',
        absent_pour=lambda suppleant, absents: delegant_demande(
            req, suppleant, delegants=absents))


def prevenir_suppleants(prevenus, titre, corps, *, company, link,
                        absent_pour):
    """L5 (H5) — l'avis « approbation demandée » que ``prevenus`` viennent de
    recevoir, porté aux suppléants de ceux d'entre eux qui sont absents.

    ``absent_pour(suppleant, absents)`` rend la personne au nom de qui le
    suppléant peut décider CETTE demande (règle de la source), ou ``None`` : il
    n'est alors pas prévenu, pas plus que s'il a déjà reçu l'avis lui-même.
    Best-effort : une panne ne touche ni la demande ni les autres avis."""
    from apps.notifications.types_evenements import EventType

    from . import selectors
    recu = {user.pk for user in prevenus}
    avis = []
    try:
        with transaction.atomic():
            for suppleant, remplaces in selectors.suppleances_en_cours(
                    company).items():
                if (suppleant.pk in recu
                        or not any(d.pk in recu for d in remplaces)):
                    continue
                absent = absent_pour(suppleant, remplaces)
                if absent is not None:
                    avis.append((suppleant, absent))
    except Exception:  # noqa: BLE001 — best-effort, journalisé
        logger.warning('automation: avis aux suppléants non envoyés',
                       exc_info=True)
        return
    for suppleant, absent in avis:
        _notify_best_effort(
            suppleant, EventType.APPROVAL_REQUESTED, titre, company=company,
            link=link, body=f'{corps}\nVous pouvez décider au nom de '
                            f'{nom_affiche(absent)}.')


def prevenir_suppleants_palier(prevenus, titre, corps, *, company, link,
                               demandeur_id, peut=None):
    """:func:`prevenir_suppleants` pour les automatisations et les étapes de
    circuit : le palier approbateur, ou la règle ``peut`` de l'étape."""
    if peut is None:
        from core.workflow import a_palier_approbateur as peut

    prevenir_suppleants(
        prevenus, titre, corps, company=company, link=link,
        absent_pour=lambda suppleant, absents: delegant_pour(
            suppleant, company_id=company.pk, demandeur_id=demandeur_id,
            peut=peut, delegants=absents))


def prevenir_suppleant_nomme(delegation, *, par):
    """L5 (H5) — dit au suppléant qui il remplace, et quand. Rien si la période
    est finie, ou s'il s'est nommé lui-même (un administrateur)."""
    from apps.notifications.types_evenements import EventType

    suppleant = delegation.suppleant
    if (suppleant.pk == par.pk or not suppleant.is_active
            or delegation.date_fin < timezone.now()):
        return
    debut, fin = (timezone.localtime(moment).strftime('%d/%m/%Y') for moment
                  in (delegation.date_debut, delegation.date_fin))
    nom = nom_affiche(delegation.delegant)
    _notify_best_effort(
        suppleant, EventType.APPROVAL_REQUESTED,
        f'Vous remplacez {nom} pour les approbations',
        body=(f'Vous remplacez {nom} du {debut} au {fin}. Pendant cette '
              'période, vous pouvez décider en son nom les demandes qui '
              "l'attendent."),
        company=delegation.company, link='/approbations')


# ── APAR27 — service UNIQUE d'écriture du journal de configuration ─────────
#
# Toute écriture de CONFIGURATION des automatisations (règle, recette
# installée, webhook entrant, restauration de version, type de demande
# d'approbation) laisse UNE ligne ``SettingsAuditLog`` (section
# ``automatisations``) : qui, quand, avant/après. Un secret ou un jeton n'y
# apparaît JAMAIS en clair (:func:`masquer_secret`).

def masquer_secret(valeur):
    """Rend un secret/jeton affichable : ``••••`` + 4 derniers caractères
    (au-delà de 8 caractères), sinon ``••••`` ; vide si absent."""
    texte = str(valeur or '')
    if not texte:
        return ''
    return '••••' + texte[-4:] if len(texte) > 8 else '••••'


def journaliser_config(user, field, label, old=None, new=None, company=None):
    """APAR27 — écrit UNE ligne du Journal d'audit des Paramètres (section
    ``automatisations``). Acteur + société côté serveur. Une panne remonte :
    l'appelant écrit le réglage et cette ligne dans la même transaction."""
    from apps.parametres.models import SettingsAuditLog
    SettingsAuditLog.log_change(
        company=company or getattr(user, 'company', None), user=user,
        section='automatisations', field=field, field_label=label,
        old=old, new=new)


def etat_config(instance):
    """Ce qui décide d'une automatisation ou d'une demande d'accord, champ par
    champ (un choix est rendu par son nom). Nom et marche/arrêt ont leur
    propre ligne."""
    etat = {}
    for f in instance._meta.concrete_fields:
        if f.name in ('id', 'company', 'nom', 'enabled', 'date_creation',
                      'date_modification'):
            continue
        valeur = getattr(instance, f.attname)
        etat[f.name] = (str(dict(f.flatchoices).get(valeur, valeur))
                        if f.choices else valeur)
    return etat


def journaliser_ecarts(user, genre, nom, avant, apres):
    """Une ligne par champ réellement changé : sans elle, réécrire le texte
    ou le destinataire d'un envoi automatique laissait au journal un avant et
    un après identiques."""
    from apps.parametres.journal_lisible import NOMS_CHAMPS
    for champ, nouveau in apres.items():
        if avant.get(champ) != nouveau:
            libelle = NOMS_CHAMPS.get(champ, champ.replace('_', ' '))
            journaliser_config(
                user, f'rule:{champ}:{nom}', f'{genre} « {nom[:80]} » : {libelle}',
                old=avant.get(champ), new=nouveau)


def resume_webhook(trigger):
    """État AFFICHABLE d'un webhook entrant (jeton/secret masqués)."""
    return (f'règle #{trigger.rule_id}, '
            f'{"actif" if trigger.enabled else "inactif"}, '
            f'jeton {masquer_secret(trigger.token)}, '
            f'HMAC {masquer_secret(trigger.hmac_secret) or "aucun"}')


def resume_delegation(delegation):
    """« Qui remplace qui, du … au … » pour le journal (heure de la société)."""
    from django.utils import timezone

    from apps.parametres.journal_lisible import nom_de

    def qui(personne):
        nom, compte = nom_de(personne), personne.get_username()
        return nom if nom == compte else f'{nom} ({compte})'

    def jour(moment):
        return f'{timezone.localtime(moment):%d/%m/%Y à %H:%M}'
    return (f'{qui(delegation.suppleant)} remplace '
            f'{qui(delegation.delegant)} du {jour(delegation.date_debut)} '
            f'au {jour(delegation.date_fin)}')


def journaliser_delegation(user, delegation, geste, old=None, new=None):
    """La ligne du journal d'un remplacement pour les approbations."""
    journaliser_config(
        user, f'delegation:{delegation.pk}', f"Remplacement d'approbation {geste}",
        old=old, new=new, company=delegation.company)


class ApprovalError(Exception):
    """Erreur métier FR destinée à être renvoyée telle quelle en 400."""


def _approval_request_content_type():
    return ContentType.objects.get_for_model(ApprovalRequest)


def count_attachments(request_obj):
    """Nombre de pièces jointes (records.Attachment) sur cette demande."""
    from apps.records.models import Attachment
    return Attachment.objects.filter(
        content_type=_approval_request_content_type(),
        object_id=request_obj.pk,
    ).count()


def attach_file(request_obj, file, *, user, company):
    """Stocke un fichier (records.storage) et le rattache à la demande."""
    from apps.records.models import Attachment
    from apps.records.storage import store_attachment

    meta, err = store_attachment(file)
    if err:
        raise ApprovalError(err)
    return Attachment.objects.create(
        company=company,
        content_type=_approval_request_content_type(),
        object_id=request_obj.pk,
        uploaded_by=user,
        **meta,
    )


def submit_request(
        *, request_type, demandeur, company, payload, has_attachment=False):
    """Valide (champs requis du type) puis crée une ``ApprovalRequest``.

    ZCTR7 — quand ``request_type.piece_jointe_obligatoire`` est vrai, la
    soumission est refusée si ``has_attachment`` est faux (l'appelant
    signale ainsi qu'un fichier a été fourni dans la MÊME requête multipart).
    Rétrocompat : ``piece_jointe_obligatoire=False`` (défaut XKB2) ne change
    rien.

    Lève ``ApprovalError`` (message FR) si un champ requis manque ou si la
    PJ obligatoire est absente.
    """
    errors = request_type.validate_payload(payload)
    if errors:
        raise ApprovalError(' '.join(errors))
    if request_type.piece_jointe_obligatoire and not has_attachment:
        raise ApprovalError(
            'Une pièce jointe est requise pour ce type de demande.')
    req = ApprovalRequest.objects.create(
        company=company,
        request_type=request_type,
        demandeur=demandeur,
        payload=payload or {},
    )
    _prevenir_approbateurs(
        req, f'Approbation demandée — « {request_type.nom} »',
        'Une demande attend votre décision.')
    return req


# ── XKB3 — Délégation d'approbation (suppléant) ──────────────────────────────

def active_delegation_for(delegant, *, at=None):
    """Délégation ACTIVE (plage courante) où ``delegant`` est le délégant,
    ou ``None`` — hors plage, retour automatique au délégant (rien à faire)."""
    at = at or timezone.now()
    # ASEC30 — bornée à la société du délégant : une délégation d'une autre
    # société ne s'applique jamais.
    company_id = getattr(delegant, 'company_id', None)
    return ApprovalDelegation.objects.filter(
        company_id=company_id, suppleant__company_id=company_id,
        delegant=delegant, date_debut__lte=at, date_fin__gte=at,
    ).first()


def visible_demandeur_ids_for(user, *, at=None):
    """Ids de demandeurs dont ``user`` doit voir les demandes en attente :
    lui-même s'il est délégant actif (transparence) PLUS chaque délégant pour
    qui ``user`` est actuellement suppléant actif (XKB3)."""
    at = at or timezone.now()
    company_id = getattr(user, 'company_id', None)
    ids = {user.pk}
    ids.update(
        # ASEC30 — la ligne ET le délégant appartiennent à la société du
        # suppléant : une ligne incohérente portant le délégant d'une autre
        # société ne lui ouvre jamais ses demandes.
        ApprovalDelegation.objects.filter(
            company_id=company_id, delegant__company_id=company_id,
            suppleant=user, date_debut__lte=at, date_fin__gte=at,
        ).values_list('delegant_id', flat=True)
    )
    return ids


def delegant_pour(suppleant, *, company_id, demandeur_id, peut,
                  delegants=None):
    """L5 (H5) — l'absent AU NOM DUQUEL ``suppleant`` peut décider, ou
    ``None``. ``peut(delegant)`` : la règle de la source, appliquée au délégant
    (le suppléant n'a jamais plus que lui). Jamais sa propre demande, jamais
    celle d'une personne qu'il remplace, jamais hors de sa société."""
    if delegants is None:
        from .selectors import delegants_actifs
        delegants = delegants_actifs(suppleant)
    if not delegants or company_id != suppleant.company_id:
        return None
    if demandeur_id in {suppleant.pk, *(d.pk for d in delegants)}:
        return None
    return next((d for d in delegants if peut(d)), None)


def demande_figee(req):
    """ASEC69 / APFS44 — une demande DÉCIDÉE ou portant déjà une décision
    est figée : ni PATCH de son contenu, ni suppression (409)."""
    return (req.status in (ApprovalRequest.Status.APPROVED,
                           ApprovalRequest.Status.REJECTED)
            or req.decisions.exists())


def _distinct_favorable_approvers(req):
    return (
        req.decisions
        .filter(decision=ApprovalDecision.Decision.APPROVE)
        .values('decided_by_id').distinct().count()
    )


def rank_of_next_approver(req):
    """Rang (1-based) du PROCHAIN approbateur attendu — nombre de décisions
    favorables déjà enregistrées + 1. Utilisé en mode SEQUENTIEL (ZCTR8) pour
    déterminer qui notifier ensuite."""
    return _distinct_favorable_approvers(req) + 1


MOTIF_DEJA_DECIDE = 'Vous avez déjà décidé pour cette demande.'
MOTIF_COMPLEMENT_A_SOI = (
    'Vous avez fait cette demande : vous ne pouvez pas vous la renvoyer.')
MOTIF_TYPE_ADMIN = ('Décision réservée au palier administrateur '
                    'pour ce type de demande.')


def obstacle_demande(req, personne):
    """L5 (H6) — ce qui empêche ``personne`` de décider cette demande libre :
    l'exception à lever, ou ``None``. Lecture pure, lue par
    :func:`decide_request` et par la boîte d'approbations ; la séparation des
    tâches (journalisée) n'y est pas."""
    from core.workflow import MOTIF_PALIER, a_palier_approbateur

    # Une personne, une voix : celle donnée par son suppléant compte pour elle.
    if any(personne.pk in (d.decided_by_id, d.on_behalf_of_id)
           for d in req.decisions.all()):
        return ApprovalError(MOTIF_DEJA_DECIDE)
    # APFS111 — le palier du TYPE : « admin » n'est décidé que par un admin
    # (superutilisateur compris) ; 403 sans décision ni changement d'état.
    if (req.request_type.palier_approbateur
            == req.request_type.ApproverTier.ADMIN
            and not getattr(personne, 'is_admin_role', False)):
        return DecisionInterdite(MOTIF_TYPE_ADMIN)
    if not a_palier_approbateur(personne):
        return DecisionInterdite(MOTIF_PALIER)
    return None


def delegant_demande(req, suppleant, delegants=None):
    """L5 (H5) — l'absent au nom duquel ``suppleant`` peut décider cette
    demande libre, ou ``None``. Qui a déjà décidé n'a pas de seconde voix."""
    if any(d.decided_by_id == suppleant.pk for d in req.decisions.all()):
        return None
    return delegant_pour(
        suppleant, company_id=req.company_id, demandeur_id=req.demandeur_id,
        peut=lambda personne: obstacle_demande(req, personne) is None,
        delegants=delegants)


def decide_request(req, *, decider, approve, note=''):
    """Enregistre UNE décision d'approbateur (ZCTR7 : ``ApprovalDecision``),
    en posant automatiquement la mention « au nom de » (XKB3, L5/H5) quand
    ``decider`` ne peut pas décider lui-même mais remplace en ce moment un
    approbateur absent qui le pourrait (:func:`delegant_demande`).

    ZCTR7 — la demande ne passe APPROVED qu'après ``min_approbations``
    décisions FAVORABLES d'approbateurs DISTINCTS (rétrocompat : min=1 = un
    seul « approve » suffit, comportement XKB2 identique). Un REJECT clôt
    immédiatement la demande (une décision défavorable suffit).

    ZCTR8 — en mode ``SEQUENTIEL``, chaque décision favorable fait AVANCER le
    rang attendu : le prochain rang n'est notifié (best-effort) qu'APRÈS
    cette décision. En mode ``PARALLELE`` (défaut), rien ne change
    (comportement XKB1/XKB2 inchangé : tous notifiés dès la soumission par
    l'appelant existant, hors du périmètre de cette fonction).

    YEVNT11 — SOD : le demandeur ne peut jamais approuver sa propre demande
    (override admin audité, journalisé par ``engine``). La garde SOD
    s'applique à CHAQUE décision (y compris la 2e/3e d'un seuil > 1)."""
    if req.status != ApprovalRequest.Status.PENDING:
        raise ApprovalError('Décision déjà prise.')

    if len(note or '') > ApprovalDecision._meta.get_field('note').max_length:
        raise ApprovalError('Le motif dépasse 255 caractères.')

    _refuser_sa_propre_demande(
        req.demandeur, decider, req.company, f'approval_request#{req.pk}')
    obstacle = obstacle_demande(req, decider)
    on_behalf_of = (
        None if obstacle is None else delegant_demande(req, decider))
    if obstacle is not None and on_behalf_of is None:
        raise obstacle

    ApprovalDecision.objects.create(
        request=req, decided_by=decider,
        decision=(ApprovalDecision.Decision.APPROVE if approve
                  else ApprovalDecision.Decision.REJECT),
        note=note or '', on_behalf_of=on_behalf_of,
    )

    if not approve:
        req.status = ApprovalRequest.Status.REJECTED
        req.decided_by = decider
        req.decided_at = timezone.now()
        req.decision_note = note or ''
        req.decided_on_behalf_of = on_behalf_of
        req.save(update_fields=[
            'status', 'decided_by', 'decided_at', 'decision_note',
            'decided_on_behalf_of'])
        return req

    min_needed = max(1, req.request_type.min_approbations or 1)
    if _distinct_favorable_approvers(req) >= min_needed:
        req.status = ApprovalRequest.Status.APPROVED
        req.decided_by = decider
        req.decided_at = timezone.now()
        req.decision_note = note or ''
        req.decided_on_behalf_of = on_behalf_of
        req.save(update_fields=[
            'status', 'decided_by', 'decided_at', 'decision_note',
            'decided_on_behalf_of'])
    # Sinon : décision favorable enregistrée mais le seuil n'est pas encore
    # atteint — la demande reste PENDING (visible pour les autres
    # approbateurs), sans lever d'erreur (l'appelant voit sa décision prise).
    # ZCTR8 — mode séquentiel : le rang suivant vient de devenir éligible ;
    # notifie best-effort (no-op sûr sans EventType enregistré) le prochain
    # rang. En mode PARALLELE, rien de plus à faire ici (déjà notifiés).
    is_sequential = (
        req.request_type.sequence_approbateurs
        == req.request_type.SequenceApprobateurs.SEQUENTIEL)
    if req.status == ApprovalRequest.Status.PENDING and is_sequential:
        notify_next_rank(req)
    return req


def notify_next_rank(req):
    """ZCTR8 — notifie best-effort le PROCHAIN rang d'approbateurs (mode
    séquentiel) : appelé après chaque décision favorable qui ne clôt pas
    encore la demande. ASOC21 — sans destinataire nommé par rang, ce sont
    les approbateurs du palier qui n'ont pas encore décidé (jamais le
    demandeur) — un futur ciblage nommé garde la signature."""
    rank = rank_of_next_approver(req)
    _prevenir_approbateurs(
        req, f'Approbation « {req.request_type.nom} » — rang {rank}',
        'Le rang précédent a approuvé : la demande attend votre décision.')


# ── ZCTR8 — Demander un complément d'information ────────────────────────────

def request_more_info(req, *, user, motif):
    """Renvoie la demande à son émetteur SANS la rejeter (statut dédié
    ``INFO_REQUESTED``) — motif obligatoire, journalisé (``decision_note``)
    et notifié best-effort au demandeur.

    L5 (H2) — par qui pourrait DÉCIDER cette demande, lui-même ou au nom d'un
    absent (``DecisionInterdite``, 403, sinon) ; jamais la sienne, même pour un
    administrateur : on ne se pose pas la question à soi-même."""
    if req.status != ApprovalRequest.Status.PENDING:
        raise ApprovalError('Décision déjà prise.')
    motif = (motif or '').strip()
    if not motif:
        raise ApprovalError('Un motif est requis.')
    if len(motif) > ApprovalRequest._meta.get_field(
            'decision_note').max_length:
        raise ApprovalError('Le motif dépasse 255 caractères.')
    if req.demandeur_id is not None and req.demandeur_id == user.pk:
        raise DecisionInterdite(MOTIF_COMPLEMENT_A_SOI)
    obstacle = obstacle_demande(req, user)
    on_behalf_of = None if obstacle is None else delegant_demande(req, user)
    if obstacle is not None and on_behalf_of is None:
        raise obstacle

    req.status = ApprovalRequest.Status.INFO_REQUESTED
    req.decided_by = user
    req.decided_at = timezone.now()
    req.decision_note = motif
    req.decided_on_behalf_of = on_behalf_of
    req.save(update_fields=[
        'status', 'decided_by', 'decided_at', 'decision_note',
        'decided_on_behalf_of'])

    from apps.notifications.types_evenements import EventType

    _notify_best_effort(
        req.demandeur, EventType.APPROVAL_DECIDED,
        title=f'Complément demandé — « {req.request_type.nom} »',
        body=motif, company=req.company)
    return req


def resoumettre(req, *, demandeur, payload=None):
    """Le demandeur ré-ouvre un cycle d'approbation après un
    ``INFO_REQUESTED`` : met à jour ``payload`` (si fourni), revalide les
    champs requis du type, repasse en PENDING, efface les anciennes
    décisions (nouveau cycle — sinon un ancien « approve » compterait encore
    pour un nouveau seuil ``min_approbations``)."""
    if req.status != ApprovalRequest.Status.INFO_REQUESTED:
        raise ApprovalError(
            'Seule une demande « complément demandé » peut être resoumise.')
    if req.demandeur_id != getattr(demandeur, 'pk', None):
        raise ApprovalError(
            'Seul le demandeur original peut resoumettre cette demande.')

    if payload is not None:
        req.payload = payload
    errors = req.request_type.validate_payload(req.payload)
    if errors:
        raise ApprovalError(' '.join(errors))

    req.decisions.all().delete()
    req.status = ApprovalRequest.Status.PENDING
    req.decided_by = None
    req.decided_at = None
    req.decision_note = ''
    req.decided_on_behalf_of = None
    req.save(update_fields=[
        'payload', 'status', 'decided_by', 'decided_at', 'decision_note',
        'decided_on_behalf_of'])
    _prevenir_approbateurs(
        req, f'Demande complétée — « {req.request_type.nom} »',
        'Elle attend de nouveau votre décision.')
    return req


class DecisionError(Exception):
    """Décision invalide sur une approbation (statut non éligible)."""


# ── XPLT18 — Brouillon de règle proposé par l'agent (langage naturel) ───────

class DraftRuleError(Exception):
    """Brouillon de règle invalide (message FR, destiné à un 400)."""


def create_draft_rule_from_agent(
        *, company, nom, trigger_type, trigger_config,
        action_type, action_config, ordre=0):
    """XPLT18 — crée une ``AutomationRule`` DÉSACTIVÉE à partir d'un brouillon
    structuré produit par l'agent (LLM) après confirmation utilisateur.

    Le LLM ne produit JAMAIS de code libre : ``trigger_type``/``action_type``
    doivent appartenir au catalogue FERMÉ (``TriggerType``/``ActionType``),
    validé ici contre ``selectors.closed_rule_catalogue()`` — jamais contre une
    liste dupliquée côté agent. La règle est TOUJOURS créée ``enabled=False``
    (revue admin obligatoire avant toute exécution réelle) ; ``company`` est
    imposée par l'appelant serveur (jamais lue du brouillon LLM).

    Lève ``DraftRuleError`` (FR) si le déclencheur/l'action n'appartient pas
    au catalogue fermé, ou si ``nom`` est vide.
    """
    from . import selectors
    from .models import AutomationRule

    nom = (nom or '').strip()
    if not nom:
        raise DraftRuleError('Un nom de règle est requis.')

    catalogue = selectors.closed_rule_catalogue()
    if trigger_type not in catalogue['trigger_types']:
        raise DraftRuleError(
            f"Déclencheur inconnu du catalogue : {trigger_type!r}.")
    if action_type not in catalogue['action_types']:
        raise DraftRuleError(
            f"Action inconnue du catalogue : {action_type!r}.")

    if not isinstance(trigger_config, dict):
        raise DraftRuleError('trigger_config doit être un objet JSON.')
    if not isinstance(action_config, dict):
        raise DraftRuleError('action_config doit être un objet JSON.')
    from .serializers import _refus_accolades_config
    accolade = _refus_accolades_config(action_config)
    if accolade:
        raise DraftRuleError(accolade)

    return AutomationRule.objects.create(
        company=company,
        nom=nom,
        enabled=False,  # XPLT18 — toujours désactivée : revue admin requise.
        trigger_type=trigger_type,
        trigger_config=trigger_config or {},
        action_type=action_type,
        action_config=action_config or {},
        ordre=ordre or 0,
    )


#: Mention du journal relue par ``selectors.suppleances_notees``.
NOTE_AU_NOM_DE = ' au nom de '


class DecisionInterdite(PermissionDenied):
    """APAR46 — le décideur n'a pas le palier approbateur, ou il est le
    demandeur lui-même (séparation des tâches). Traduit en 403."""


def _refuser_sa_propre_demande(demandeur, user, company, label):
    """YEVNT11 — séparation des tâches : ``DecisionInterdite`` (403) si
    ``user`` est le demandeur ; l'override administrateur est journalisé."""
    from . import engine

    try:
        engine.enforce_requester_not_approver(
            requester=demandeur, approver=user, company=company, label=label)
    except engine.SodViolation as exc:
        raise DecisionInterdite(str(exc)) from exc


def verifier_decideur_approval(approval, user):
    """APAR46 — « qui peut décider » une ``AutomationApproval`` : palier
    Responsable/Admin ET séparation des tâches (le demandeur ne décide pas sa
    propre demande ; override admin audité, YEVNT11). ``user=None`` = décision
    système (jamais refusée). L5 (H5) — rend l'approbateur absent AU NOM DUQUEL
    ``user`` décide, ``None`` quand il décide pour lui-même."""
    from core.workflow import MOTIF_PALIER, a_palier_approbateur

    if user is None:
        return None
    if not a_palier_approbateur(user):
        delegant = delegant_pour(
            user, company_id=approval.company_id,
            demandeur_id=approval.requested_by_id, peut=a_palier_approbateur)
        if delegant is None:
            raise DecisionInterdite(MOTIF_PALIER)
        return delegant
    _refuser_sa_propre_demande(
        approval.requested_by, user, approval.company,
        f'approval#{approval.pk}')
    return None


def decider_approval(approval, *, approve, user, motif=''):
    """XKB1 — approuve/rejette une ``AutomationApproval`` en attente.

    Lève ``DecisionError`` si l'approbation n'est pas ``PENDING``. Une
    approbation relance l'action différée (``engine.run_approved``) ; un rejet
    n'exécute jamais l'action.

    APAR46 — lève ``DecisionInterdite`` (403) si ``user`` n'a pas le palier
    approbateur ou s'il est le demandeur, QUEL QUE SOIT le chemin (boîte
    unifiée, décision en masse, jeton push).

    H11 — ``motif`` est gardé avec la décision et transmis au demandeur."""
    from django.db import transaction

    from . import engine
    from .models import AutomationApproval

    if approval.status != AutomationApproval.Status.PENDING:
        raise DecisionError('Décision déjà prise.')
    # APAR46 — « qui peut décider » AVANT la transaction : la ligne d'audit
    # SOD (refus ou override) ne doit pas être annulée avec elle.
    on_behalf_of = verifier_decideur_approval(approval, user)
    # APAR17 — la décision est VERROUILLÉE : la ligne est relue PENDING sous
    # ``select_for_update`` dans une transaction. Deux décisions concurrentes
    # (approuver + refuser lues avant la première) ne donnent plus qu'UNE
    # exécution et UN statut ; la seconde lève « Décision déjà prise. ».
    with transaction.atomic():
        verrou = (AutomationApproval.objects.select_for_update()
                  .filter(pk=approval.pk,
                          status=AutomationApproval.Status.PENDING)
                  .first())
        if verrou is None:
            raise DecisionError('Décision déjà prise.')
        verrou.status = (
            AutomationApproval.Status.APPROVED if approve
            else AutomationApproval.Status.REJECTED)
        verrou.decided_by = user
        verrou.decided_at = timezone.now()
        verrou.decision_note = (motif or '').strip()
        verrou.save(update_fields=[
            'status', 'decided_by', 'decided_at', 'decision_note'])
        if on_behalf_of is not None:
            from core import audit_registry
            audit_registry.record(
                'status', instance=verrou, user=user, company=verrou.company,
                detail=f'Décidé par {user}{NOTE_AU_NOM_DE}{on_behalf_of}')
        if approve:
            # L'action différée part APRÈS le commit de la décision.
            transaction.on_commit(
                lambda: engine.run_approved(verrou, user=user))
    approval.status = verrou.status
    approval.decided_by = verrou.decided_by
    approval.decided_at = verrou.decided_at
    approval.decision_note = verrou.decision_note
    return approval


# ─────────────────────────────────────────────────────────────────────────────
# YOPSB11 — Archivage par lots de `AutomationRun` (journal à forte croissance)
#
# Le journal des exécutions est append-only et grossit sans borne. La politique
# YOPSB11 (registre partagé YOPSB10) déplace les exécutions plus vieilles que
# `jours` vers `AutomationRunArchive` (par lots, un commit par lot) puis les
# supprime de la table vive. Fenêtre par défaut 0 = OFF (comportement inchangé) ;
# réglage via `AUTOMATION_RUN_ARCHIVE_DAYS`.

DEFAULT_AUTOMATION_RUN_ARCHIVE_DAYS = 0


def _automation_run_to_archive(row):
    return {
        'original_id': row.pk,
        'company_id': row.company_id,
        'rule_id': row.rule_id,
        'target_model': row.target_model,
        'target_id': row.target_id,
        'status': row.status,
        'message': row.message,
        'timestamp': row.timestamp,
    }


def archiver_anciens(now, jours, apply_=True):
    """YOPSB11 — archive les `AutomationRun` plus vieux que `jours` (par lots de
    5 000, un commit par lot). `jours <= 0` (défaut OFF) → 0 ; `apply_=False`
    (dry-run) compte sans déplacer. Renvoie le nombre archivé."""
    from core.retention import archive_old_rows
    from .models import AutomationRun, AutomationRunArchive

    return archive_old_rows(
        AutomationRun, AutomationRunArchive, _automation_run_to_archive,
        cutoff_field='timestamp', now=now, jours=jours, apply_=apply_,
    )


def declencher_bouton_ui(company, ref, target_model, target_id, user=None):
    """NTEXT20 — gestionnaire enregistré auprès de
    ``core.ui_extensions.register_trigger_handler('automation', ...)``
    (depuis ``AutomationConfig.ready()``) : un ``core.UiActionBouton`` de
    type ``automation`` désigne une ``AutomationRule`` (``ref`` = son id) et
    déclenche son exécution IMMÉDIATE et RÉELLE (pas un dry-run — cf.
    ``simulation.simuler_regle`` pour ça) sur l'enregistrement ciblé, avec la
    MÊME résolution que l'action ``simuler`` (NTEXT31). Renvoie
    ``(ok, message)`` : ``ok`` est faux uniquement sur un échec dur (règle/
    cible introuvable, ou l'action a réellement échoué) — un ``skipped``/
    ``noop`` légitime (module désactivé, action sans effet…) reste ``ok``."""
    from . import engine
    from .models import AutomationRule, AutomationRun

    rule = AutomationRule.objects.filter(
        company=company, pk=ref, enabled=True).first()
    if rule is None:
        return False, 'Règle introuvable ou désactivée.'
    instance = engine._resolve_target(target_model, target_id, company)
    if instance is None:
        return False, (
            f"Aucun enregistrement « {target_model} » d'identifiant "
            f'{target_id} dans cette société.')
    # APAR47 — même porte que le moteur (``evaluate``) : une règle à
    # approbation crée la DEMANDE au lieu d'exécuter, quel que soit le rôle de
    # celui qui clique (un Commercial ne contourne plus l'approbation).
    if engine._needs_approval(rule, {}):
        engine._create_approval(rule, company, instance, {}, user)
        message = "Demande d'approbation créée : l'action attend sa décision."
        engine._log_run(rule, company, instance,
                        AutomationRun.Status.PENDING_APPROVAL, message)
        return True, message
    status, message = engine.run_action(
        rule, instance, company, user=user)
    return status != AutomationRun.Status.FAILED, message
