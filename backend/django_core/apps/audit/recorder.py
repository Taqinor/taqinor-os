"""Capture best-effort du Journal d'activité (Feature G).

Conception : un thread-local porte la requête courante (posée par
``AuditActorMiddleware``). Les signaux CRUD ne journalisent QUE pendant une
requête — les écritures ORM directes (migrations, seed, tests sans requête) ne
produisent donc aucune ligne, ce qui évite tout bruit et toute interférence.
L'acteur est résolu PARESSEUSEMENT depuis ``request.user`` : DRF ne renseigne
l'utilisateur (JWT) qu'au moment de la vue, après le middleware — on lit donc
``request.user`` au moment où le signal se déclenche (dans la vue), pas avant.

``record`` n'élève JAMAIS : toute erreur est avalée pour ne jamais casser ni
bloquer la requête de l'utilisateur (même esprit que le « chatter » existant).

Quel journal pour quoi (ARC16 — entonnoir unique de journalisation)
-------------------------------------------------------------------

Quatre mécanismes de journalisation SE RECOUVRENT dans le repo ; ce module est
l'entonnoir de FAIT pour le couple « trace d'audit + chatter » d'un changement
de champ. Carte de décision :

* ``apps.audit`` (``AuditLog`` via ``recorder.record``) — le journal d'audit
  INTERNE unique (réservé au Directeur) : QUI a fait QUOI et QUAND, sur TOUS les
  objets. C'est ici.
* ``apps.records`` (``records.Activity`` via ``records.services.log_activity``)
  — le « chatter » générique visible dans la fiche de l'objet (le « mail.thread »
  maison, ARC8) : la timeline lisible par l'utilisateur métier.
* ``record_field_change`` (ci-dessous) — l'ENTONNOIR : pour un changement de
  champ, écrit l'``AuditLog`` ET (si demandé) la ligne de chatter
  ``modification`` en UN SEUL appel, au lieu de deux appels séparés qui divergent.
* ``apps.parametres.models_audit.SettingsAuditLog`` reste un SATELLITE de
  conformité intentionnel (journal des réglages) : il N'est PAS fusionné ici —
  une éventuelle fusion serait une DECISION future hors périmètre. FG18 nomme
  le satellite « réglages » pour la complétude.
"""
import logging
import threading

logger = logging.getLogger(__name__)
_state = threading.local()
_UNSET = object()  # sentinelle : « user non fourni » ≠ « user=None » (système)


def begin_request(request):
    _state.request = request


def end_request():
    _state.request = None


def current_request():
    return getattr(_state, 'request', None)


def current_user():
    req = current_request()
    user = getattr(req, 'user', None)
    if user is not None and getattr(user, 'is_authenticated', False):
        return user
    return None


def in_request():
    return current_request() is not None


def _company_of(instance):
    """Société d'une instance : champ direct, sinon via ``produit``."""
    company = getattr(instance, 'company', None)
    if company is not None:
        return company
    produit = getattr(instance, 'produit', None)
    return getattr(produit, 'company', None)


def record(action, *, instance=None, content_type=None, object_id=None,
           object_repr=None, detail='', company=None, user=_UNSET,
           actor_username=None, changes=None, via_portail=False):
    """Écrit une ligne d'audit. Best-effort : aucune exception ne remonte.

    Si ``instance`` est fourni, content_type/object_id/object_repr/company en
    sont dérivés (sauf surcharge explicite). ``user`` par défaut = acteur courant
    (résolu depuis la requête) ; passer ``user=None`` pour une action système.

    ``changes`` (YHARD3, optionnel) — diff structuré best-effort pour les
    UPDATE : liste de ``{"field": ..., "old": ..., "new": ...}``. Purement
    additif ; ``None`` par défaut (comportement inchangé). Consommé par
    ``selectors.reconstruct_as_of`` pour rejouer l'état d'un objet à une date
    passée.

    ``via_portail`` (NTPRT7, optionnel, additif) — ``True`` quand l'action est
    déclenchée DEPUIS le portail externe (client/fournisseur/partenaire),
    jamais un 2e système d'audit : la même table ``AuditLog``, juste un
    drapeau. Défaut ``False`` — comportement inchangé pour tous les appelants
    existants."""
    try:
        from django.contrib.contenttypes.models import ContentType
        from core.jetons import jetons_de, masquer_changements, masquer_jetons

        from .models import AuditLog

        if user is _UNSET:
            user = current_user()

        ct = content_type
        if instance is not None:
            if ct is None:
                ct = ContentType.objects.get_for_model(instance.__class__)
            if object_id is None:
                object_id = str(getattr(instance, 'pk', '') or '')
            if object_repr is None:
                try:
                    object_repr = str(instance)
                except Exception:
                    logger.warning("recorder.record : erreur ignorée (mode dégradé)", exc_info=True)
                    object_repr = ''
            if company is None:
                company = _company_of(instance)

        # La société de l'acteur prime quand l'instance n'en porte pas.
        if company is None and user is not None:
            company = getattr(user, 'company', None)

        if actor_username is None:
            actor_username = getattr(user, 'username', '') or ''

        # D10 — le jeton d'un lien public n'entre jamais dans une ligne : ses
        # 4 premiers caractères au plus. AVANT la coupe à 255 et le chaînage.
        connus = jetons_de(instance)

        entry = AuditLog.objects.create(
            company=company,
            user=user if (user and getattr(user, 'is_authenticated', False))
            else None,
            actor_username=actor_username,
            action=action,
            content_type=ct,
            object_id=str(object_id or '')[:64],
            object_repr=masquer_jetons(object_repr or '', connus)[:255],
            detail=masquer_jetons(detail or '', connus),
            changes=masquer_changements(changes),
            via_portail=bool(via_portail),
        )
        _chain_entry(entry, company)
    except Exception:  # noqa: BLE001 — best-effort, ne jamais bloquer la requête (D-ENF22-BLE001)
        logger.debug('audit record failed', exc_info=True)


def _chain_entry(entry, company):
    """NTSEC17 — pose le chaînage d'inviolabilité sur ``entry`` (best-effort).

    ``prev_hash`` = ``entry_hash`` de la dernière ligne chaînée de la même
    société ; ``entry_hash`` = hash canonique de cette ligne. Ne chaîne que les
    lignes portant une société (le chaînage est par société)."""
    try:
        from .models import AuditLog, compute_entry_hash
        if company is None:
            return
        prev = AuditLog.objects.filter(
            company=company, entry_hash__gt='',
        ).exclude(pk=entry.pk).order_by('-id').first()
        prev_hash = prev.entry_hash if prev is not None else ''
        entry_hash = compute_entry_hash(
            prev_hash=prev_hash,
            company_id=getattr(company, 'pk', company),
            action=entry.action,
            actor_username=entry.actor_username,
            object_id=entry.object_id,
            object_repr=entry.object_repr,
            detail=entry.detail,
            timestamp=entry.timestamp,
        )
        AuditLog.objects.filter(pk=entry.pk).update(
            prev_hash=prev_hash, entry_hash=entry_hash)
    except Exception:
        logger.debug('audit chain failed', exc_info=True)


def record_field_change(instance, field, old, new, *, user=_UNSET,
                        field_label='', company=None, action=None,
                        chatter=True, detail=None):
    """Entonnoir unique (ARC16) : journalise un changement de champ en UN appel.

    Écrit l'``AuditLog`` (via ``record``, avec un diff structuré
    ``changes=[{"field", "old", "new"}]``) ET — si ``chatter`` — la ligne de
    chatter ``modification`` correspondante (``records.services.log_activity``).
    Remplace le patron « deux appels séparés » (un audit + un chatter) qui
    divergeaient. ``action`` par défaut = STATUS pour un champ nommé ``statut`` /
    ``status`` / ``etat`` / ``stage`` / ``etape``, sinon UPDATE.

    Best-effort de bout en bout : chaque branche est indépendante et n'élève
    JAMAIS (même contrat que ``record`` et que le chatter existant) — un audit ou
    un chatter qui échoue ne casse ni l'autre ni la requête de l'utilisateur.

    Args:
        instance: instance métier modifiée (sa société/CT/repr en sont dérivés).
        field: nom technique du champ modifié (ex. ``'statut'``).
        old / new: valeurs avant / après (converties en texte pour l'affichage).
        user: acteur ; défaut = acteur courant (résolu depuis la requête).
        field_label: libellé humain du champ pour le chatter (ex. ``'Statut'``).
        company: société explicite ; par défaut déduite de ``instance``.
        action: ``AuditLog.Action`` explicite ; sinon STATUS/UPDATE auto.
        chatter: si ``False``, n'écrit QUE l'``AuditLog`` (pour un appelant qui
            gère déjà son propre chatter applicatif — évite un doublon).
        detail: libellé d'audit explicite ; sinon composé « label : old → new »
            (permet à un appelant de conserver un texte 1:1 à l'identique).
    """
    from core.jetons import valeur_de_journal
    old_txt = '' if old is None else valeur_de_journal(field, str(old))
    new_txt = '' if new is None else valeur_de_journal(field, str(new))

    if action is None:
        from .models import AuditLog
        status_like = (field or '').lower() in (
            'statut', 'status', 'etat', 'état', 'stage', 'etape', 'étape')
        action = AuditLog.Action.STATUS if status_like else AuditLog.Action.UPDATE

    label = field_label or field or ''
    if detail is None:
        detail = f'{label} : « {old_txt} » → « {new_txt} »' if label else \
            f'« {old_txt} » → « {new_txt} »'

    # Branche 1 — trace d'audit (best-effort, gérée dans record()).
    record(
        action, instance=instance, company=company, user=user,
        detail=detail,
        changes=[{'field': field or '', 'old': old_txt, 'new': new_txt}])

    # Branche 2 — chatter « modification » (best-effort, indépendant).
    if chatter:
        try:
            from apps.records.services import log_field_change
            act_user = current_user() if user is _UNSET else user
            log_field_change(
                instance, field, old_txt, new_txt, user=act_user,
                field_label=field_label, company=company)
        except Exception:  # noqa: BLE001 — best-effort, ne jamais bloquer (D-ENF22-BLE001)
            logger.debug('audit chatter mirror failed', exc_info=True)
