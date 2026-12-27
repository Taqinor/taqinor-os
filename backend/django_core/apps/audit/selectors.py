"""YHARD3 — reconstruction générique « à une date » (as-of) + diff structuré.

L'historique riche existant (chatter CRM ``crm.LeadActivity``, piste comptable
hash-chaînée ``compta.PisteAuditComptable``, valorisation stock XSTK13) reste
inchangé et hors périmètre. Ce module ajoute un sélecteur FONDATION générique,
purement en lecture, qui rejoue le champ ``AuditLog.changes`` (diff structuré
best-effort, voir ``recorder.record``) pour reconstruire l'état des champs
suivis d'un objet à une date passée.

Dégradation : les lignes historiques SANS ``changes`` (tout le legacy) sont
ignorées pour la reconstruction champ-par-champ mais n'empêchent jamais le
calcul — le résultat reflète simplement les diffs disponibles. Aucune app
métier n'est importée ici (fondation, cf. ``core``/``audit``).
"""
from __future__ import annotations

from typing import Any, Dict

from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import FieldDoesNotExist, ValidationError

from .models import AuditLog


def lignes_de(instance, action):
    """Lignes du journal d'UN objet, dans sa société, dans l'ordre d'écriture.

    Lu à travers ``core.audit_registry.lignes`` par les apps qui ne peuvent
    pas importer ``apps.audit``."""
    return AuditLog.objects.filter(
        company_id=instance.company_id, action=action,
        content_type=ContentType.objects.get_for_model(instance),
        object_id=str(instance.pk),
    ).select_related('user').order_by('timestamp', 'pk')


def nom_de_reference(modele, champ, valeur, company_id, cache=None):
    """Une clé étrangère journalisée se LIT par le nom ou la référence de ce
    qu'elle désigne, jamais par son numéro. Résolu à la lecture : la ligne
    enregistrée ne change pas (et aucun nom n'y est recopié). Un champ
    ordinaire, ou une valeur déjà écrite en toutes lettres, est rendu tel quel.
    """
    try:
        field = modele._meta.get_field(champ)
        cible = field.related_model if field.concrete else None
        if cible is None or field.many_to_many or valeur in (None, ''):
            return valeur
        pk = cible._meta.pk.to_python(valeur)
    except (AttributeError, FieldDoesNotExist, ValidationError, ValueError,
            TypeError):
        return valeur
    cache = {} if cache is None else cache
    cle = (cible, pk, company_id)
    if cle not in cache:
        objet = cible._base_manager.filter(pk=pk).first()
        autre = getattr(objet, 'company_id', None)
        if objet is None or (company_id and autre and autre != company_id):
            cache[cle] = 'élément supprimé'
        else:
            cache[cle] = str(objet).strip()
    return cache[cle]


def reconstruct_as_of(instance_or_ct, object_id=None, dt=None, *, company=None):
    """Reconstruit les valeurs de champs suivis d'un objet à la date ``dt``.

    Deux formes d'appel :
      * ``reconstruct_as_of(instance, dt=...)`` — content_type/object_id
        dérivés de l'instance ;
      * ``reconstruct_as_of(content_type, object_id, dt=...)`` — utile en
        lecture seule sans charger l'objet (ex. objet déjà supprimé).

    Renvoie un dict ``{"as_of": dt, "fields": {field: value, ...},
    "covered_changes": int}`` — ``fields`` ne contient que les champs pour
    lesquels au moins un diff structuré a été trouvé ≤ ``dt``. Company-scopé
    quand ``company`` est fourni (ou dérivée de l'instance) : une entrée
    d'une autre société n'est jamais utilisée.
    """
    if dt is None:
        from django.utils import timezone
        dt = timezone.now()

    if isinstance(instance_or_ct, ContentType):
        content_type = instance_or_ct
    else:
        instance = instance_or_ct
        content_type = ContentType.objects.get_for_model(instance.__class__)
        if object_id is None:
            object_id = str(getattr(instance, 'pk', '') or '')
        if company is None:
            company = getattr(instance, 'company', None)

    qs = AuditLog.objects.filter(
        content_type=content_type,
        object_id=str(object_id),
        timestamp__lte=dt,
    ).exclude(changes__isnull=True).order_by('timestamp')

    if company is not None:
        qs = qs.filter(company=company)

    from .redaction import caviarder_valeur
    modele = content_type.model_class()
    fields: Dict[str, Any] = {}
    covered = 0
    for entry in qs:
        changes = entry.changes
        if not changes:
            continue
        for change in changes:
            try:
                field = change.get('field')
                new = change.get('new')
            except AttributeError:
                continue
            if not field:
                continue
            # ASEC8 — un champ secret n'est jamais restitué en clair (même une
            # ligne écrite avant le caviardage).
            fields[field] = nom_de_reference(
                modele, field, caviarder_valeur(modele, field, new),
                entry.company_id)
            covered += 1

    return {
        'as_of': dt,
        'fields': fields,
        'covered_changes': covered,
    }


# ---------------------------------------------------------------------------
# NTSEC15 — Journal de sécurité dédié & exportable.
#
# Sélecteur FONDATION lecture seule : filtre ``AuditLog`` sur les actions de
# sécurité (connexion/déconnexion/échec/alerte — les évènements SSO/SCIM/break-
# glass typés arriveront via NTSEC18 et sont déjà couverts tant qu'ils émettent
# ``security_alert``). Company-scopé : jamais les évènements d'une autre société.
# ---------------------------------------------------------------------------

SECURITY_ACTION_VALUES = [
    'login', 'logout', 'login_failed', 'security_alert',
]


def security_events(company, since=None, until=None):
    """Queryset des évènements de sécurité d'une société sur une fenêtre.

    ``company`` obligatoire (scope strict) ; ``since``/``until`` optionnels
    (datetimes). Ordonné du plus récent au plus ancien."""
    from .models import AuditLog
    if company is None:
        return AuditLog.objects.none()
    qs = AuditLog.objects.filter(
        company=company, action__in=SECURITY_ACTION_VALUES)
    if since is not None:
        qs = qs.filter(timestamp__gte=since)
    if until is not None:
        qs = qs.filter(timestamp__lte=until)
    return qs.order_by('-timestamp')


def rechercher_journal(company, terme, debut=None, fin=None, limite=200):
    """NTGRC31 — lignes du journal correspondant à un TERME, sur une fenêtre.

    Fonction FINE ajoutée pour la recherche e-discovery de ``grc`` : une autre
    app doit pouvoir interroger le journal d'activité SANS importer
    ``apps.audit.models``. Le terme est cherché dans l'ACTEUR
    (``actor_username``), le LIBELLÉ de la cible (``object_repr``) et le
    DÉTAIL — les trois champs qui portent du texte lisible ; jamais dans le
    diff structuré, qui n'est pas fait pour ça.

    ``company`` obligatoire (scope strict) ; un terme vide ne renvoie RIEN
    (une recherche e-discovery sans terme ramènerait tout le journal, ce qui
    n'est pas une recherche). Ordonné du plus récent au plus ancien et borné
    par ``limite`` : un jeu de résultats ingérable n'est pas exploitable dans
    un dossier.
    """
    from django.db.models import Q

    from .models import AuditLog

    if company is None or not (terme or '').strip():
        return AuditLog.objects.none()
    terme = terme.strip()
    qs = AuditLog.objects.filter(company=company).filter(
        Q(actor_username__icontains=terme)
        | Q(object_repr__icontains=terme)
        | Q(detail__icontains=terme))
    if debut is not None:
        qs = qs.filter(timestamp__gte=debut)
    if fin is not None:
        qs = qs.filter(timestamp__lte=fin)
    return qs.order_by('-timestamp')[:max(1, int(limite or 200))]


# ---------------------------------------------------------------------------
# NTSEC17 — vérification du chaînage d'inviolabilité + rétention plancher.
# ---------------------------------------------------------------------------

# Plancher légal de rétention du journal d'audit (jours) : la purge n'efface
# JAMAIS en-deçà, même si une société configure un délai plus court.
AUDIT_RETENTION_FLOOR_DAYS = 365
#: ASUP17 (D-ASUP-5 = dix_ans) — plancher des lignes d'audit des PIÈCES
#: COMPTABLES ``(app_label, modèle)`` : jamais purgées avant 10 ans.
AUDIT_RETENTION_FLOOR_COMPTABLE_DAYS = 3650
MODELES_COMPTABLES = (('facturation', 'facture'), ('facturation', 'avoir'),
                      ('facturation', 'paiement'), ('stock', 'mouvementstock'),
                      ('ventes', 'boncommande'), ('ventes', 'notedebit'))


def verify_audit_chain(company_id):
    """Recalcule et vérifie le chaînage hash d'une société.

    Renvoie ``{'ok': bool, 'checked': int, 'broken_pk': pk|None}``. Ne
    considère que les lignes chaînées (``entry_hash`` non vide) ; les lignes
    legacy non chaînées sont ignorées. Company-scopé.

    APAR77 — une purge de rétention TRACÉE (``SettingsAuditLog``
    ``PURGE_SECTION``/``PURGE_FIELD``) supprime légalement la tête de chaîne :
    la vérification part alors du ``prev_hash`` de la plus ancienne ligne
    restante ; toute ligne restante altérée casse toujours la chaîne."""
    from django.apps import apps as django_apps

    from apps.parametres.retention import PURGE_FIELD, PURGE_SECTION

    from .models import AuditLog, compute_entry_hash
    rows = list(
        AuditLog.objects.filter(company_id=company_id, entry_hash__gt='')
        .order_by('id'))
    purgee = django_apps.get_model('parametres', 'SettingsAuditLog').objects.filter(
        company_id=company_id, section=PURGE_SECTION, field=PURGE_FIELD).exists()
    prev_hash = rows[0].prev_hash if rows and purgee else ''
    checked = 0
    for row in rows:
        expected = compute_entry_hash(
            prev_hash=prev_hash,
            company_id=company_id,
            action=row.action,
            actor_username=row.actor_username,
            object_id=row.object_id,
            object_repr=row.object_repr,
            detail=row.detail,
            timestamp=row.timestamp,
        )
        if expected != row.entry_hash or row.prev_hash != prev_hash:
            return {'ok': False, 'checked': checked, 'broken_pk': row.pk}
        prev_hash = row.entry_hash
        checked += 1
    return {'ok': True, 'checked': checked, 'broken_pk': None}


def effective_retention_days(configured_days):
    """Rétention effective = max(config, plancher légal) ; 0 = illimité.

    Une société qui n'a PAS armé de rétention (0) conserve indéfiniment ; sinon
    la fenêtre ne descend jamais sous ``AUDIT_RETENTION_FLOOR_DAYS``."""
    days = configured_days or 0
    if days <= 0:
        return 0
    return max(days, AUDIT_RETENTION_FLOOR_DAYS)


def journaux_purgeables(company, cutoff):
    """ASUP17 — lignes d'audit purgeables d'une société : antérieures à
    ``cutoff``, SAUF celles des pièces comptables de moins de 10 ans. Unique
    filtre de purge (``purge_audit_log`` ; ASUP18 pour le beat société)."""
    from datetime import timedelta

    from django.db.models import Q
    from django.utils import timezone
    comptable = Q(pk__in=[])
    for app_label, modele in MODELES_COMPTABLES:
        comptable |= Q(content_type__app_label=app_label, content_type__model=modele)
    plancher = timezone.now() - timedelta(days=AUDIT_RETENTION_FLOOR_COMPTABLE_DAYS)
    return AuditLog.objects.filter(company=company, timestamp__lt=cutoff).exclude(
        comptable & Q(timestamp__gte=plancher))
