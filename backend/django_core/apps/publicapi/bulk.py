"""NTAPI13/14/15/16/43 — jobs bulk (export/import) de l'API publique.

Machinerie PARTAGÉE par les endpoints qui manipulent un `BulkJob` :

  * `POST /api/public/v1/exports/`            (NTAPI14) — crée + lance un export.
  * `POST /api/public/v1/imports/`            (NTAPI15) — crée + lance un import.
  * `GET  /api/public/v1/jobs/…`              (NTAPI16) — suivi (statut/%/liens).
  * `POST /api/public/v1/jobs/<id>/relancer/` (NTAPI43) — reprise sur curseur.

Traitement HORS requête (Celery, `tasks.py`) mais chaque fonction `run_*` est
un pur appelable synchrone (testable sans broker — la tâche Celery n'est
qu'un mince wrapper qui l'invoque par `job_id`). Si le broker est injoignable,
on traite EN LIGNE plutôt que de laisser un job orphelin bloqué `en_file`
(dégradation propre, jamais un 500 côté appelant HTTP puisque le job est déjà
créé et renvoyé avant ce traitement).

Réutilise STRICTEMENT les points d'entrée déjà sanctionnés :
  * lecture — les MÊMES querysets/serializers que `public_views.py` (jamais
    une seconde définition qui pourrait diverger et exposer un prix d'achat) ;
  * écriture — `apps.crm.services` (jamais un import direct de `apps.crm.models`) ;
  * stockage — `apps.records.storage` (MinIO, isolation par société existante).
"""
import csv
import io
import json
import logging

from celery.exceptions import SoftTimeLimitExceeded
from django.db import transaction

from apps.records.xlsx import neutralize_csv_cell  # APUB47 — ENF12, définition unique
from .models import BulkJob

logger = logging.getLogger(__name__)

DEFAULT_BATCH_SIZE = 500

EXPORTABLE_ENTITIES = ('leads', 'devis', 'factures', 'chantiers', 'produits')
IMPORTABLE_ENTITIES = ('leads', 'activites')
IMPORT_MODES = ('create', 'upsert')
IMPORT_DEDUP_KEYS = ('email', 'telephone')
EXPORT_FORMATS = ('csv', 'jsonl')


class BulkJobError(ValueError):
    """Entrée utilisateur invalide (traduite en 400 par la vue) — jamais un 500."""


def _export_registry():
    # Import paresseux : `public_views` est déjà chargé par `public_urls` au
    # démarrage — on évite juste un import de niveau module ici pour ne rien
    # figer avant que les apps soient prêtes.
    from .public_views import (
        PublicLeadViewSet, PublicDevisViewSet, PublicFactureViewSet,
        PublicChantierViewSet, PublicProduitViewSet,
    )
    return {
        'leads': PublicLeadViewSet,
        'devis': PublicDevisViewSet,
        'factures': PublicFactureViewSet,
        'chantiers': PublicChantierViewSet,
        'produits': PublicProduitViewSet,
    }


def _cle_coupee(job):
    """REP-1 — la clé qui a demandé ce job l'ouvrirait-elle encore ? Relu au
    départ du traitement : un job en file ne survit pas à une clé coupée. Clé
    supprimée : coupée aussi."""
    from .plafond import portees_actives
    from .portees import EXPORT_SCOPE_BY_ENTITY, IMPORT_SCOPE_BY_ENTITY
    portees = EXPORT_SCOPE_BY_ENTITY if job.type == BulkJob.TYPE_EXPORT else IMPORT_SCOPE_BY_ENTITY
    cle = job.api_key
    return (cle is None or not cle.enabled or cle.coupee or cle.est_expiree
            or portees.get(job.entite) not in portees_actives(cle))


MESSAGE_CLE_COUPEE = "La clé qui a demandé ce travail ne l'ouvre plus : relancez-le avec une clé qui a ce droit."


# ── NTAPI14 — Export ─────────────────────────────────────────────────────────

def create_export_job(*, company, api_key, entite, fmt='csv', filtres=None):
    """Crée un `BulkJob` export `en_file` et dispatche son traitement."""
    if entite not in EXPORTABLE_ENTITIES:
        raise BulkJobError(
            f"Entité inconnue : {entite!r} (attendu : "
            f"{', '.join(EXPORTABLE_ENTITIES)}).")
    fmt = (fmt or 'csv').lower()
    if fmt not in EXPORT_FORMATS:
        raise BulkJobError(
            f"Format inconnu : {fmt!r} (attendu : {', '.join(EXPORT_FORMATS)}).")
    if filtres is not None and not isinstance(filtres, dict):
        raise BulkJobError('« filtres » doit être un objet.')
    job = BulkJob.objects.create(
        company=company, api_key=api_key, type=BulkJob.TYPE_EXPORT,
        entite=entite, params={'format': fmt, 'filtres': filtres or {}})
    _dispatch_export(job)
    return job


def _dispatch_export(job):
    from .tasks import process_bulk_export_job
    try:
        process_bulk_export_job.delay(job.id)
    except Exception:  # noqa: BLE001 — broker injoignable : jamais un job orphelin (D-ENF22-BLE001)
        logger.exception(
            'BulkJob export %s : envoi Celery impossible, traitement inline',
            job.id)
        run_export_job(job.id)


def _serialize_row(serializer_class, instance):
    data = serializer_class(instance).data
    # CSV/JSONL exigent un enregistrement PLAT (jamais de sous-liste comme
    # `lignes` sur devis/factures) — un champ non-scalaire est déposé en JSON
    # dans sa cellule plutôt que de casser la forme tabulaire.
    flat = {}
    for key, value in data.items():
        if isinstance(value, (list, dict)):
            flat[key] = json.dumps(value, ensure_ascii=False, default=str)
        else:
            flat[key] = value
    return flat


def run_export_job(job_id, *, batch_size=DEFAULT_BATCH_SIZE):
    """Traite un job d'export du début à la fin — IDEMPOTENT (peut être
    ré-invoqué depuis `job.cursor`, NTAPI43, sans doublon)."""
    try:
        job = BulkJob.objects.select_related('company').get(
            id=job_id, type=BulkJob.TYPE_EXPORT)
    except BulkJob.DoesNotExist:
        logger.warning('BulkJob export %s introuvable — abandon', job_id)
        return
    if job.statut == BulkJob.STATUT_TERMINE:
        return  # déjà terminé : un rejeu (ex. tâche dupliquée) est un no-op
    if _cle_coupee(job):
        return job.marquer_echec(MESSAGE_CLE_COUPEE)

    viewset_cls = _export_registry().get(job.entite)
    if viewset_cls is None:
        job.marquer_echec(f"Entité inconnue : {job.entite!r}.")
        return

    params = job.params or {}
    fmt = params.get('format', 'csv')
    filtres = params.get('filtres') or {}
    serializer_class = viewset_cls.serializer_class
    queryset = viewset_cls.queryset.filter(company_id=job.company_id)
    whitelist = getattr(viewset_cls, 'filter_whitelist', ())
    for key, value in filtres.items():
        if key not in whitelist:
            continue  # même liste blanche que la lecture synchrone (FG104)
        queryset = queryset.filter(**{key: value})

    total = queryset.count()
    start = job.cursor  # NTAPI43 — reprise : ne recommence jamais de zéro
    job.marquer_progression(total=total, cursor=start)

    buf = io.StringIO()
    writer = None
    written = job.succes

    def ecrire(instance):
        nonlocal writer
        row = _serialize_row(serializer_class, instance)
        if fmt == 'jsonl':
            buf.write(json.dumps(row, ensure_ascii=False, default=str))
            buf.write('\n')
        else:
            if writer is None:
                writer = csv.DictWriter(buf, fieldnames=list(row.keys()))
                writer.writeheader()
            writer.writerow({k: neutralize_csv_cell(v) for k, v in row.items()})

    try:
        # AANA35 — le fichier stocké est TOUJOURS complet : sur une reprise,
        # les lignes déjà comptées avant le curseur sont réécrites dans le
        # fichier (un export n'a aucun effet de bord) sans être recomptées.
        # Sans cela, un export repris à cursor=2 ne stockait que la fin.
        offset = 0
        while offset < start:
            chunk = list(queryset[offset:min(offset + batch_size, start)])
            if not chunk:
                break
            for instance in chunk:
                ecrire(instance)
            offset += len(chunk)
        offset = start
        while offset < total:
            chunk = list(queryset[offset:offset + batch_size])
            if not chunk:
                break
            for instance in chunk:
                ecrire(instance)
                written += 1
            offset += len(chunk)
            job.marquer_progression(traites=offset, succes=written, cursor=offset)
    except Exception as exc:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.exception('BulkJob export %s : échec au curseur %s',
                         job.id, job.cursor)
        job.marquer_echec(str(exc))
        return

    from apps.records.storage import store_export_result
    data = buf.getvalue().encode('utf-8')
    ext = 'jsonl' if fmt == 'jsonl' else 'csv'
    content_type = 'application/x-ndjson' if fmt == 'jsonl' else 'text/csv'
    key = store_export_result(
        data, company_id=job.company_id, job_id=job.id, ext=ext,
        content_type=content_type)
    job.marquer_progression(traites=total, succes=written, cursor=total)
    job.marquer_termine(resultat_file_key=key)


# ── NTAPI15 — Import ─────────────────────────────────────────────────────────

def _store_import_source(file_bytes, *, company_id, job_id, ext):
    from apps.records.storage import get_minio_client, ensure_uploads_bucket
    from django.conf import settings

    key = f'imports/{company_id or 0}/{job_id}.{ext}'
    client = get_minio_client()
    ensure_uploads_bucket()
    client.upload_fileobj(
        io.BytesIO(file_bytes), settings.MINIO_BUCKET_UPLOADS, key)
    return key


def _fetch_bytes(key):
    from apps.records.storage import fetch_attachment
    data, err = fetch_attachment(key)
    if err:
        raise BulkJobError(err)
    return data


def create_import_job(*, company, api_key, entite, mode='create',
                      dedup_key=None, file_bytes, filename=''):
    """Crée un `BulkJob` import `en_file` (fichier déposé en MinIO) et
    dispatche son traitement."""
    if entite not in IMPORTABLE_ENTITIES:
        raise BulkJobError(
            f"Entité inconnue : {entite!r} (attendu : "
            f"{', '.join(IMPORTABLE_ENTITIES)}).")
    mode = (mode or 'create').lower()
    if mode not in IMPORT_MODES:
        raise BulkJobError(
            f"Mode inconnu : {mode!r} (attendu : {', '.join(IMPORT_MODES)}).")
    if mode == 'upsert' and dedup_key not in IMPORT_DEDUP_KEYS:
        raise BulkJobError(
            "Clé de dédup requise en mode upsert (attendu : "
            f"{', '.join(IMPORT_DEDUP_KEYS)}).")
    if not file_bytes:
        raise BulkJobError('Fichier vide ou manquant (champ « file »).')

    ext = 'jsonl' if (filename or '').lower().endswith('.jsonl') else 'csv'
    job = BulkJob.objects.create(
        company=company, api_key=api_key, type=BulkJob.TYPE_IMPORT,
        entite=entite,
        params={'mode': mode, 'dedup_key': dedup_key, 'format': ext,
                'filename': (filename or '')[:255]})
    source_key = _store_import_source(
        file_bytes, company_id=job.company_id, job_id=job.id, ext=ext)
    job.params['source_file_key'] = source_key
    job.save(update_fields=['params'])
    _dispatch_import(job)
    return job


def _dispatch_import(job):
    from .tasks import process_bulk_import_job
    try:
        process_bulk_import_job.delay(job.id)
    except Exception:  # noqa: BLE001 — broker injoignable : jamais un job orphelin (D-ENF22-BLE001)
        logger.exception(
            'BulkJob import %s : envoi Celery impossible, traitement inline',
            job.id)
        run_import_job(job.id)


def _parse_rows(raw_bytes, fmt):
    """Renvoie [(numéro_ligne, dict)] — une ligne illisible devient une ligne
    en erreur (`__parse_error__`) au lieu de faire échouer tout le fichier."""
    text = raw_bytes.decode('utf-8-sig', errors='replace')
    rows = []
    if fmt == 'jsonl':
        for i, line in enumerate(text.splitlines(), start=1):
            line = line.strip()
            if not line:
                continue
            try:
                valeur = json.loads(line)
            except (ValueError, TypeError) as exc:
                valeur = {'__parse_error__': str(exc)}
            # ACEL100 — JSON valide mais pas un objet (liste, nombre, null, chaîne) : ligne en erreur.
            rows.append((i, valeur if isinstance(valeur, dict) else {'__parse_error__': 'objet JSON attendu'}))
    else:
        reader = csv.DictReader(io.StringIO(text))
        for i, row in enumerate(reader, start=1):
            rows.append((i, dict(row)))
    return rows


def _process_lead_row(company, mode, dedup_key, row):
    from apps.crm import services as crm_services

    from .public_write_views import erreurs_champs_lead

    # AANA39 — même validation par champ que l'écriture unitaire : une ligne
    # au `canal` inconnu ou à l'e-mail invalide est une ligne EN ERREUR
    # (journalisée champ par champ), jamais un lead stocké tel quel.
    erreurs = erreurs_champs_lead(row)
    if erreurs:
        raise BulkJobError(json.dumps(erreurs, ensure_ascii=False))

    if mode == 'upsert' and dedup_key:
        value = (row.get(dedup_key) or '').strip()
        existing = None
        if value:
            if dedup_key == 'email':
                existing = crm_services.find_lead_by_email(company, value)
            elif dedup_key == 'telephone':
                existing = crm_services.find_lead_by_phone(company, value)
        if existing is not None:
            crm_services.update_lead_from_public_api(
                company=company, lead_id=existing.id, fields=row,
                ligne_controle=False)  # L5F-296 — masse, pas un geste
            return
    crm_services.create_lead_from_public_api(company=company, fields=row)


def _process_activite_row(company, row):
    from apps.crm.services import create_activity_from_public_api

    lead_id = row.get('lead_id')
    if not lead_id:
        raise BulkJobError("Champ « lead_id » requis.")
    create_activity_from_public_api(
        company=company, lead_id=lead_id, body=row.get('body'))


def _echec_limite_lecture(job):
    """ACEL97 — limite douce à la lecture du stockage : job relançable."""
    job.marquer_echec(
        "Limite de temps atteinte — relancez le job, "
        f"il reprend à la ligne {job.cursor + 1}")


def run_import_job(job_id, *, batch_size=DEFAULT_BATCH_SIZE):
    """Traite un job d'import du début à la fin — IDEMPOTENT (reprend depuis
    `job.cursor`, NTAPI43). Une ligne en erreur n'arrête JAMAIS les
    suivantes ; toutes les erreurs sont journalisées dans
    `erreurs_file_key` (JSONL : ligne/erreur/données)."""
    try:
        job = BulkJob.objects.select_related('company').get(
            id=job_id, type=BulkJob.TYPE_IMPORT)
    except BulkJob.DoesNotExist:
        logger.warning('BulkJob import %s introuvable — abandon', job_id)
        return
    if job.statut == BulkJob.STATUT_TERMINE:
        return
    if _cle_coupee(job):
        return job.marquer_echec(MESSAGE_CLE_COUPEE)

    params = job.params or {}
    source_key = params.get('source_file_key')
    fmt = params.get('format', 'csv')
    mode = params.get('mode', 'create')
    dedup_key = params.get('dedup_key')

    try:
        raw = _fetch_bytes(source_key)
        rows = _parse_rows(raw, fmt)  # ACEL98 — la limite douce peut tomber ici aussi
    except BulkJobError as exc:
        job.marquer_echec(str(exc))
        return
    except SoftTimeLimitExceeded:  # ACEL97 — limite douce pendant la lecture du stockage
        return _echec_limite_lecture(job)
    except (csv.Error, RecursionError) as exc:  # ACEL99 — source indécoupable
        return job.marquer_echec(f"Fichier illisible : {exc}")

    total = len(rows)
    start = job.cursor  # NTAPI43 — reprise : jamais retraiter une ligne déjà appliquée
    succes = job.succes
    erreurs_count = job.erreurs
    error_rows = []
    if job.erreurs_file_key:
        try:
            previous = _fetch_bytes(job.erreurs_file_key)
            error_rows = [
                json.loads(line) for line in previous.decode('utf-8').splitlines()
                if line.strip()
            ]
        except SoftTimeLimitExceeded:  # ACEL97 — jamais repartir d'un journal vide
            return _echec_limite_lecture(job)
        except Exception:  # noqa: BLE001 — repli : repart d'un journal vide (D-ENF22-BLE001)
            logger.warning("bulk.run_import_job : erreur ignorée (mode dégradé)", exc_info=True)
            error_rows = []

    job.marquer_progression(total=total, cursor=start)

    def _ecrire_journal():
        if not error_rows:
            return ''
        blob = '\n'.join(
            json.dumps(r, ensure_ascii=False, default=str) for r in error_rows
        ).encode('utf-8')
        from apps.records.storage import store_export_result
        return store_export_result(
            blob, company_id=job.company_id, job_id=f'{job.id}-erreurs',
            ext='jsonl', content_type='application/x-ndjson')

    # AANA35 — le curseur est l'INDEX de la ligne de DONNÉES traitée (rang
    # dans ``rows``), jamais le numéro de ligne du fichier : un JSONL avec
    # des lignes vides décale ces deux nombres, et reprendre à
    # ``rows[numéro_de_ligne:]`` sautait des lignes jamais importées.
    for rang, (ligne, row) in enumerate(rows[start:], start=start + 1):
        if row.get('__parse_error__'):
            erreurs_count += 1
            error_rows.append({
                'ligne': ligne, 'erreur': row['__parse_error__'], 'donnees': {}})
        else:
            try:
                with transaction.atomic():  # ACEL83 — une ligne = tout ou rien
                    if job.entite == 'leads':
                        _process_lead_row(job.company, mode, dedup_key, row)
                    else:
                        _process_activite_row(job.company, row)
                succes += 1
            except SoftTimeLimitExceeded:
                # ACEL33 — limite douce : la ligne en cours n'est PAS une erreur ;
                # curseur laissé avant elle, journal accumulé écrit, job relançable.
                job.erreurs_file_key = _ecrire_journal()
                job.save(update_fields=['erreurs_file_key', 'updated_at'])
                job.marquer_echec(
                    "Limite de temps atteinte — relancez le job, "
                    f"il reprend à la ligne {rang}")
                return
            except Exception as exc:  # noqa: BLE001 — une ligne en erreur n'arrête PAS les suivantes (D-ENF22-BLE001)
                logger.warning("bulk.run_import_job : erreur ignorée (mode dégradé)", exc_info=True)
                erreurs_count += 1
                error_rows.append(
                    {'ligne': ligne, 'erreur': str(exc), 'donnees': row})
        job.marquer_progression(
            traites=rang, succes=succes, erreurs=erreurs_count, cursor=rang)

    job.marquer_termine(erreurs_file_key=_ecrire_journal())


# ── ACEL32 — Job resté « en cours » après la mort du worker ──────────────────

DELAI_JOB_BLOQUE_MIN = 10  # > limite dure Celery (180 s) et > l'écart entre deux progressions


def expirer_jobs_bloques(now=None):
    """Passe en `echec` les jobs `en_cours` sans progression (`updated_at`)
    depuis plus de 10 min — worker tué sans `except`. Idempotent : un job déjà
    en échec n'est plus `en_cours`. `relancer_job` le reprend à son curseur."""
    from datetime import timedelta
    from django.utils import timezone
    limite = (now or timezone.now()) - timedelta(minutes=DELAI_JOB_BLOQUE_MIN)
    bloques = list(BulkJob.objects.filter(
        statut=BulkJob.STATUT_EN_COURS, updated_at__lt=limite))
    for job in bloques:
        job.marquer_echec(
            "Traitement interrompu (arrêt du serveur) — relancez le job, "
            f"il reprend à la ligne {job.cursor + 1}")
    return len(bloques)


# ── NTAPI43 — Reprise sur curseur ────────────────────────────────────────────

def relancer_job(job, *, api_key=None):
    """Relance un `BulkJob` EN ÉCHEC (ou resté bloqué `en_cours`, ex. worker
    tué) depuis son `cursor` PERSISTANT — jamais de zéro, jamais de doublon
    (les lignes déjà appliquées avant `cursor` ne sont jamais rejouées).
    Refuse un job déjà `termine`/`en_file` (rien à reprendre), et (ACNC46) un
    `en_cours` qui a progressé depuis moins de `DELAI_JOB_BLOQUE_MIN` : il
    tourne encore, un second traitement repartirait du même curseur.
    ``api_key`` : la clé qui relance répond de la suite, avec ses droits à elle
    (celle du départ a pu être remplacée)."""
    from datetime import timedelta
    from django.utils import timezone
    with transaction.atomic():
        job = BulkJob.objects.select_for_update().get(pk=job.pk)
        if job.statut not in (BulkJob.STATUT_ECHEC, BulkJob.STATUT_EN_COURS):
            raise BulkJobError(
                "Seul un job en échec (ou bloqué en cours) peut être relancé.")
        if job.statut == BulkJob.STATUT_EN_COURS and job.updated_at > (
                timezone.now() - timedelta(minutes=DELAI_JOB_BLOQUE_MIN)):
            raise BulkJobError("Ce job est encore en cours de traitement.")
        job.statut = BulkJob.STATUT_EN_FILE
        job.message_erreur = ''
        job.api_key = api_key or job.api_key
        job.save(update_fields=['statut', 'message_erreur', 'api_key', 'updated_at'])
        dispatch = _dispatch_export if job.type == BulkJob.TYPE_EXPORT else _dispatch_import
        transaction.on_commit(lambda: dispatch(job))
    return job
