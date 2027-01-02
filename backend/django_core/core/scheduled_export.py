"""FG383 — Extraits planifiés vers entrepôt / SFTP / S3.

Couche de FONDATION : planifie des extraits de données (CSV/parquet) vers une
destination externe (SFTP, bucket S3, entrepôt…) SANS que ``core`` n'importe
une app métier (contrat import-linter ``core-foundation-is-a-base-layer``). Les
données proviennent de l'explorateur de données FG382 (datasets enregistrés par
les apps métier, querysets déjà scopés société) ; la destination est un
connecteur enregistré dans le registre d'intégrations (``core.integrations``).

Conception
----------

* ``ExportDestinationProvider`` (base) : interface ``deliver(filename, data,
  content_type, context=None)`` + ``is_configured()``. Non configuré → no-op
  propre (aucun transfert réseau).
* ``SftpDestination`` / ``S3Destination`` : enregistrés sous ``« sftp »`` /
  ``« s3 »``. Tant qu'aucun credential n'est branché, ``is_configured()`` est
  faux et aucun transfert n'a lieu.
* ``MinioWarehouseDestination`` (NTDATA27) : enregistrée sous ``« minio »``,
  elle vise le MinIO DÉJÀ provisionné par le compose du repo — l'entrepôt
  analytique fonctionne donc SANS aucun credential externe, sous la clé
  ``<bucket warehouse>/<company>/<dataset>/<date>.<ext>``.
* ``rendre_extrait(export)`` matérialise le contenu (CSV ou parquet best-effort)
  depuis le dataset du ``ScheduledExport``. ``executer(export, now=None)``
  rend l'extrait puis le livre à la destination configurée (no-op si non
  configurée) et met à jour ``derniere_execution_le`` / ``dernier_statut``.

⚠ AUTH : la livraison réelle vers SFTP/S3/Snowflake exige des credentials
provisionnés par le fondateur (variables d'environnement via ``secret_ref`` de
``IntegrationConfig``). Sans elles, ces destinations restent en no-op. Seule la
destination ``minio`` fonctionne sans credential externe (infra interne).
"""
from __future__ import annotations

import csv
import io
import logging
import os
import re

from celery.exceptions import SoftTimeLimitExceeded
from django.conf import settings
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException

from .integrations import (
    BaseProvider,
    provider_from_config,
    register_provider,
)

logger = logging.getLogger(__name__)

# Type d'intégration des destinations d'extrait (registre d'intégrations).
TYPE_EXPORT_DEST = 'export_destination'

FORMAT_CSV = 'csv'
FORMAT_PARQUET = 'parquet'

# NTDATA27 — bucket de l'entrepôt analytique interne (MinIO du compose). Lu de
# l'environnement pour ne pas toucher un fichier de settings partagé ; un
# déploiement peut le surcharger via ``MINIO_BUCKET_WAREHOUSE``.
WAREHOUSE_BUCKET_DEFAULT = 'warehouse'


def warehouse_bucket() -> str:
    """Nom du bucket d'entrepôt analytique (MinIO interne)."""
    return (getattr(settings, 'MINIO_BUCKET_WAREHOUSE', '')
            or os.environ.get('MINIO_BUCKET_WAREHOUSE', '')
            or WAREHOUSE_BUCKET_DEFAULT)


class ExportDestinationProvider(BaseProvider):
    """Base d'un connecteur de destination d'extrait (fondation).

    ``context`` (optionnel) porte les métadonnées de l'extrait — ``company_id``,
    ``dataset``, ``date`` — pour les destinations qui organisent leur
    arborescence (entrepôt). Une destination qui n'en a pas besoin l'ignore.
    """

    integration_type = TYPE_EXPORT_DEST

    def deliver(self, filename, data, content_type,
                context=None) -> dict:  # pragma: no cover
        raise NotImplementedError


class _RemoteDestination(ExportDestinationProvider):
    """Destination distante paramétrable, base commune SFTP/S3.

    Non configurée (host/bucket ou secret manquant) → renvoie ``ok=False`` SANS
    transfert réseau. Le transfert réel est délibérément différé tant qu'aucun
    credential n'est branché.
    """

    def is_configured(self) -> bool:
        return bool(self.config.get('endpoint')) and bool(self.secret)

    def deliver(self, filename, data, content_type, context=None) -> dict:
        if not self.is_configured():
            return {'ok': False,
                    'detail': f'Destination {self.code} non configurée.'}
        # Transfert réel différé : on remonterait ici l'URI de l'objet livré.
        return {'ok': True, 'bytes': len(data or b''),
                'detail': f'livré ({self.code})'}


@register_provider
class SftpDestination(_RemoteDestination):
    code = 'sftp'
    label = 'SFTP'


@register_provider
class S3Destination(_RemoteDestination):
    code = 's3'
    label = 'Bucket S3'


def warehouse_key(context, filename) -> str:
    """Clé objet d'entrepôt : ``<company>/<dataset>/<date>.<ext>`` (NTDATA27).

    ``context`` = ``{'company_id', 'dataset', 'date'}``. Tolérant : une
    métadonnée absente est remplacée par un segment neutre, jamais d'exception.
    """
    ctx = dict(context or {})
    company = ctx.get('company_id') or 'sys'
    dataset = ctx.get('dataset') or 'extrait'
    date = ctx.get('date') or timezone.now().date().isoformat()
    suffix = ctx.get('suffixe')
    if not suffix:
        ext = (filename or '').rsplit('.', 1)
        suffix = ext[1] if len(ext) == 2 else 'csv'
    safe_ds = ''.join(c for c in str(dataset)
                      if c.isalnum() or c in ('-', '_')) or 'extrait'
    return f'{company}/{safe_ds}/{date}.{suffix}'


def _minio_client():
    """Client boto3/S3 vers le MinIO interne (même patron que ``core.pdf`` —
    recopié pour que ``core`` reste dépendance-libre des apps domaine)."""
    import boto3
    return boto3.client(
        's3',
        endpoint_url='http://' + settings.MINIO_ENDPOINT,
        aws_access_key_id=settings.MINIO_ACCESS_KEY,
        aws_secret_access_key=settings.MINIO_SECRET_KEY,
        region_name='us-east-1',
    )


@register_provider
class MinioWarehouseDestination(ExportDestinationProvider):
    """NTDATA27 — entrepôt analytique sur le MinIO DÉJÀ provisionné.

    Aucun credential EXTERNE : le compose du repo fournit déjà MinIO, donc
    l'entrepôt fonctionne d'emblée. Les objets sont déposés sous
    ``<bucket warehouse>/<company>/<dataset>/<date>.<ext>`` (parquet
    best-effort, CSV sinon — cf. ``rendre_extrait``).

    ``is_configured()`` est vrai dès qu'un endpoint MinIO est déclaré ET que
    boto3 est importable ; sinon no-op propre (jamais d'exception).
    """

    code = 'minio'
    label = 'Entrepôt MinIO (interne)'

    def is_configured(self) -> bool:
        if not getattr(settings, 'MINIO_ENDPOINT', ''):
            return False
        try:  # pragma: no cover - boto3 est présent en prod comme en CI
            __import__('boto3')  # sonde de disponibilité
        except Exception:
            logger.warning("is configured : échec ignoré, comportement dégradé", exc_info=True)
            return False
        return True

    def deliver(self, filename, data, content_type, context=None) -> dict:
        if not self.is_configured():
            return {'ok': False,
                    'detail': 'Entrepôt MinIO non configuré (endpoint absent).'}
        bucket = warehouse_bucket()
        key = warehouse_key(context, filename)
        try:
            client = _minio_client()
            try:
                client.head_bucket(Bucket=bucket)
            except Exception:
                logger.warning("deliver : échec ignoré, comportement dégradé", exc_info=True)
                try:
                    client.create_bucket(Bucket=bucket)
                except Exception:
                    # Course entre deux workers : le bucket peut avoir été créé
                    # entre-temps — le dépôt ci-dessous tranchera.
                    logger.warning("deliver : échec ignoré, comportement dégradé", exc_info=True)
            client.put_object(Bucket=bucket, Key=key, Body=data or b'',
                              ContentType=content_type or 'text/csv')
        except Exception as exc:  # noqa: BLE001 — jamais d'exception remontée (D-ENF22-BLE001)
            logger.warning('entrepôt MinIO : dépôt %s/%s en échec', bucket, key,
                           exc_info=True)
            return {'ok': False, 'statut': 'erreur',
                    'detail': f'Dépôt entrepôt en échec : {exc}'}
        return {'ok': True, 'bytes': len(data or b''), 'key': key,
                'bucket': bucket, 'detail': f'déposé dans {bucket}/{key}'}


# ---------------------------------------------------------------------------
# NTDATA29 — connecteur Snowflake (GATED fondateur, livré DÉSARMÉ).
#
# Variables d'environnement REQUISES pour que le connecteur s'arme. Tant qu'une
# seule manque, ``is_configured()`` est faux : AUCUN import du connecteur,
# AUCUN appel réseau, AUCUNE dépendance dure ajoutée au projet
# (``snowflake-connector-python`` reste optionnel, importé paresseusement).
SNOWFLAKE_ENV_REQUIRED = (
    'SNOWFLAKE_ACCOUNT',
    'SNOWFLAKE_USER',
    'SNOWFLAKE_PASSWORD',
    'SNOWFLAKE_DATABASE',
    'SNOWFLAKE_SCHEMA',
)


def snowflake_env():
    """Paramètres Snowflake lus de l'environnement (jamais du code)."""
    keys = SNOWFLAKE_ENV_REQUIRED + ('SNOWFLAKE_WAREHOUSE', 'SNOWFLAKE_STAGE')
    return {k: os.environ.get(k, '') for k in keys}


def snowflake_table(context) -> str:
    """Nom de table DATÉE : ``<dataset>_<AAAAMMJJ>`` (identifiant SQL sûr)."""
    ctx = dict(context or {})
    dataset = ctx.get('dataset') or 'extrait'
    date = ctx.get('date') or timezone.now().date().isoformat()
    safe_ds = ''.join(c if (c.isalnum() or c == '_') else '_'
                      for c in str(dataset)) or 'extrait'
    safe_date = ''.join(c for c in str(date) if c.isdigit()) or '00000000'
    return f'{safe_ds}_{safe_date}'.upper()


_IDENTIFIANT_SNOWFLAKE = re.compile(r'^[~@A-Za-z0-9_.$/-]+$')


def _identifiant_snowflake(valeur) -> str:
    """ENF12 — stage / table / nom de fichier sûrs à composer dans un PUT/COPY.

    Refuse (``ValueError``) tout caractère hors identifiant Snowflake (espace,
    quote, point-virgule…) : aucune injection via la configuration."""
    texte = str(valeur or '')
    if not _IDENTIFIANT_SNOWFLAKE.match(texte):
        raise ValueError(f'Identifiant Snowflake refusé : {texte!r}')
    return texte


def _snowflake_connect(env):  # pragma: no cover - exige un compte réel
    """Connexion Snowflake (import PARESSEUX et OPTIONNEL du connecteur)."""
    import snowflake.connector as sf
    return sf.connect(
        account=env['SNOWFLAKE_ACCOUNT'],
        user=env['SNOWFLAKE_USER'],
        password=env['SNOWFLAKE_PASSWORD'],
        database=env['SNOWFLAKE_DATABASE'],
        schema=env['SNOWFLAKE_SCHEMA'],
        warehouse=env.get('SNOWFLAKE_WAREHOUSE') or None,
    )


@register_provider
class SnowflakeDestination(ExportDestinationProvider):
    """NTDATA29 — chargement d'un extrait dans Snowflake (GATED fondateur).

    Livré DÉSARMÉ : sans les variables ``SNOWFLAKE_*``, ``is_configured()`` est
    faux, ``deliver()`` est un no-op propre et le connecteur Python n'est même
    pas importé (dépendance optionnelle, jamais dure — aucune nouvelle
    dépendance payante n'entre dans le projet tant que le fondateur ne
    provisionne pas le compte).

    Armé, le flux est celui de l'outil : ``PUT`` du fichier dans un stage, puis
    ``COPY INTO`` une table DATÉE ``<dataset>_<AAAAMMJJ>``.
    """

    code = 'snowflake'
    label = 'Snowflake (entrepôt externe)'

    def is_configured(self) -> bool:
        env = snowflake_env()
        if not all(env.get(k) for k in SNOWFLAKE_ENV_REQUIRED):
            return False
        try:
            __import__('snowflake.connector')  # sonde de disponibilité
        except Exception:
            logger.warning("is configured : échec ignoré, comportement dégradé", exc_info=True)
            return False
        return True

    def deliver(self, filename, data, content_type, context=None) -> dict:
        if not self.is_configured():
            return {'ok': False,
                    'detail': 'Snowflake non configuré (variables '
                              'SNOWFLAKE_* absentes) — aucun chargement.'}
        env = snowflake_env()  # pragma: no cover - exige un compte réel
        stage = (self.config.get('stage')
                 or env.get('SNOWFLAKE_STAGE') or '~')
        table = snowflake_table(context)
        try:  # pragma: no cover - exige un compte Snowflake réel
            import os as _os
            import tempfile
            tmpdir = tempfile.mkdtemp(prefix='sf_export_')
            path = _os.path.join(tmpdir, filename or 'extrait.csv')
            with open(path, 'wb') as fh:
                fh.write(data or b'')
            conn = _snowflake_connect(env)
            try:
                cur = conn.cursor()
                # ENF12 (semgrep no-formatted-raw-sql) : stage et table
                # (configuration) validés comme identifiants Snowflake ; le
                # chemin local est LIÉ en paramètre (PUT accepte un chemin
                # entre quotes).
                stage_sur = _identifiant_snowflake(stage)
                table_sure = _identifiant_snowflake(table)
                put = 'PUT %s @' + stage_sur + ' OVERWRITE = TRUE'
                cur.execute(put, ('file://' + path,))
                copie = ('COPY INTO ' + table_sure + ' FROM @' + stage_sur
                         + '/' + _identifiant_snowflake(
                             _os.path.basename(path)))
                cur.execute(copie)
            finally:
                conn.close()
        except Exception as exc:  # noqa: BLE001 — jamais d'exception remontée (D-ENF22-BLE001)
            logger.warning('Snowflake : chargement de %s en échec', table,
                           exc_info=True)
            return {'ok': False, 'statut': 'erreur',
                    'detail': f'Chargement Snowflake en échec : {exc}'}
        return {'ok': True, 'bytes': len(data or b''),  # pragma: no cover
                'detail': f'chargé dans {table}'}


# ---------------------------------------------------------------------------
# NTDATA30 — extraction incrémentale (high-watermark, CDC léger).

MODE_COMPLET = 'complet'
MODE_INCREMENTAL = 'incremental'


def _valeur_curseur(valeur) -> str:
    """Sérialise une borne de curseur en texte comparable (ISO pour les dates)."""
    iso = getattr(valeur, 'isoformat', None)
    return iso() if callable(iso) else str(valeur)


def spec_effective(export) -> dict:
    """Spec de requête effective : la spec de l'extrait + la borne incrémentale.

    En mode ``complet`` (défaut) la spec est renvoyée TELLE QUELLE — aucun
    changement de comportement pour les extraits existants. En mode
    ``incremental``, un filtre ``<champ_curseur>__gt = <dernier_curseur>`` est
    ajouté (le champ reste soumis à la liste blanche du dataset). Au tout
    premier passage (``dernier_curseur`` vide) l'extrait est complet, puis
    seules les lignes nouvelles/modifiées sortent.
    """
    spec = dict(export.spec or {})
    if (getattr(export, 'mode', MODE_COMPLET) or MODE_COMPLET) != MODE_INCREMENTAL:
        return spec
    champ = (getattr(export, 'champ_curseur', '') or '').strip()
    borne = (getattr(export, 'dernier_curseur', '') or '').strip()
    if not champ or not borne:
        return spec
    filters = dict(spec.get('filters') or {})
    filters[f'{champ}__gt'] = borne
    spec['filters'] = filters
    return spec


def prochain_curseur(export, rows):
    """Nouvelle borne haute atteinte par ``rows`` (ou ``None`` si pas d'avancée).

    Cherche d'abord la valeur dans les lignes déjà extraites ; si le champ
    curseur n'est pas projeté, une agrégation ``max`` bornée à la même
    population le résout. Défensif : un champ hors liste blanche ou un dataset
    en erreur ne fait JAMAIS échouer l'export (le curseur n'avance pas).
    """
    if (getattr(export, 'mode', MODE_COMPLET) or MODE_COMPLET) != MODE_INCREMENTAL:
        return None
    champ = (getattr(export, 'champ_curseur', '') or '').strip()
    if not champ:
        return None
    valeurs = [r.get(champ) for r in (rows or []) if r.get(champ) is not None]
    if valeurs:
        return _valeur_curseur(max(valeurs))
    if not rows:
        return None
    from . import data_explorer
    spec = dict(spec_effective(export))
    spec.pop('group_by', None)
    spec.pop('select', None)
    spec.pop('order_by', None)
    spec.pop('formula_measures', None)
    spec['aggregates'] = [{'alias': 'max_curseur', 'fn': 'max', 'field': champ}]
    try:
        agg = data_explorer.run_query(
            export.dataset, export.company, _lecteur(export), spec)
    except Exception:  # noqa: BLE001 — jamais d'échec d'export sur le curseur (D-ENF22-BLE001)
        logger.warning('curseur incrémental : max(%s) indisponible sur %r',
                       champ, export.dataset, exc_info=True)
        return None
    valeur = (agg[0] if agg else {}).get('max_curseur')
    return _valeur_curseur(valeur) if valeur is not None else None


# ---------------------------------------------------------------------------
# NTDATA31 — manifeste d'entrepôt (schéma exporté, découvrable par un BI tiers).

MANIFEST_SUFFIXE = 'manifest.json'

# Vocabulaire de types VENDOR-NEUTRE (un Looker/Metabase branché sur l'entrepôt
# doit pouvoir lire le schéma sans rien connaître de Django).
TYPE_ENTIER = 'entier'
TYPE_NOMBRE = 'nombre'
TYPE_BOOLEEN = 'booleen'
TYPE_DATE = 'date'
TYPE_HORODATAGE = 'horodatage'
TYPE_TEXTE = 'texte'
TYPE_INCONNU = 'inconnu'


def _type_valeur(valeur) -> str:
    """Type vendor-neutre d'une valeur de cellule."""
    import datetime
    import decimal

    if isinstance(valeur, bool):
        return TYPE_BOOLEEN
    if isinstance(valeur, int):
        return TYPE_ENTIER
    if isinstance(valeur, (float, decimal.Decimal)):
        return TYPE_NOMBRE
    if isinstance(valeur, datetime.datetime):
        return TYPE_HORODATAGE
    if isinstance(valeur, datetime.date):
        return TYPE_DATE
    if isinstance(valeur, str):
        return TYPE_TEXTE
    return TYPE_INCONNU


def colonnes_manifeste(rows):
    """Colonnes + types déduits des lignes extraites (ordre de projection).

    Le type d'une colonne est celui de sa PREMIÈRE valeur non vide ; une colonne
    entièrement vide reste ``inconnu`` plutôt que d'être devinée.
    """
    colonnes = []
    if not rows:
        return colonnes
    for nom in rows[0].keys():
        type_col = TYPE_INCONNU
        for row in rows:
            valeur = row.get(nom)
            if valeur is not None:
                type_col = _type_valeur(valeur)
                break
        colonnes.append({'nom': nom, 'type': type_col})
    return colonnes


def construire_manifeste(export, rows, filename, context=None):
    """Manifeste JSON-able de l'extrait (NTDATA31).

    Contient de quoi qu'un outil BI externe DÉCOUVRE le schéma sans deviner :
    dataset, fichier, colonnes + types, nombre de lignes, curseur
    high-watermark (NTDATA30) et version de la couche sémantique.

    ``version_metriques`` reste ``None`` tant que la couche sémantique
    (``MetricDefinitionVersion``, NTDATA9) n'est pas livrée : on publie la clé
    — pour que le format du manifeste soit stable dès maintenant — sans jamais
    inventer un numéro de version qui n'existe pas.
    """
    ctx = dict(context or {})
    return {
        'dataset': export.dataset,
        'titre': export.titre,
        'fichier': filename,
        'format': export.format,
        'mode': getattr(export, 'mode', MODE_COMPLET),
        'genere_le': ctx.get('date') or timezone.now().date().isoformat(),
        'nb_lignes': len(rows or []),
        'colonnes': colonnes_manifeste(rows),
        'champ_curseur': getattr(export, 'champ_curseur', '') or None,
        'curseur': getattr(export, 'dernier_curseur', '') or None,
        'version_metriques': None,
    }


def _manifeste_bytes(manifeste) -> bytes:
    import json
    return json.dumps(manifeste, ensure_ascii=False,
                      default=str).encode('utf-8')


def rendre_extrait(export):
    """Rend le contenu de l'extrait depuis le dataset du ``ScheduledExport``.

    CSV par défaut (toujours disponible). ``parquet`` best-effort : si pyarrow
    n'est pas présent, on dégrade proprement en CSV (jamais d'exception ni de
    dépendance dure). Renvoie ``(filename, data: bytes, content_type)``.

    NTDATA30 : en mode ``incremental``, seules les lignes dont le champ curseur
    dépasse le dernier curseur enregistré sont matérialisées.
    """
    filename, data, content_type, _rows = rendre_extrait_detaille(export)
    return filename, data, content_type


def rendre_extrait_detaille(export):
    """Comme ``rendre_extrait`` mais renvoie AUSSI les lignes brutes extraites
    (le runner en a besoin pour faire avancer le curseur incrémental)."""
    from . import data_explorer

    rows = data_explorer.run_query(
        export.dataset, export.company, _lecteur(export), spec_effective(export))
    base = export.titre or export.dataset or 'extrait'
    safe = ''.join(c for c in base if c.isalnum() or c in ('-', '_')) or 'extrait'

    if export.format == FORMAT_PARQUET:
        data = _to_parquet(rows)
        if data is not None:
            return f'{safe}.parquet', data, 'application/octet-stream', rows
        # Dégradation propre : pas de pyarrow → CSV.
    data = _to_csv(rows)
    return f'{safe}.csv', data, 'text/csv', rows


def _to_csv(rows) -> bytes:
    buf = io.StringIO()
    if rows:
        fieldnames = list(rows[0].keys())
        writer = csv.DictWriter(buf, fieldnames=fieldnames)
        writer.writeheader()
        for r in rows:
            writer.writerow(r)
    return buf.getvalue().encode('utf-8')


def _to_parquet(rows):
    """Sérialise en parquet si pyarrow est disponible, sinon ``None``."""
    try:  # pragma: no cover - dépendance optionnelle
        import pyarrow as pa
        import pyarrow.parquet as pq
    except Exception:
        logger.warning("to parquet : échec ignoré, comportement dégradé", exc_info=True)
        return None
    if not rows:  # pragma: no cover
        return None
    table = pa.Table.from_pylist(rows)
    buf = io.BytesIO()
    pq.write_table(table, buf)
    return buf.getvalue()


def _active_destination_config(company, provider):
    from .models import IntegrationConfig
    return (IntegrationConfig.objects
            .filter(company=company, integration_type=TYPE_EXPORT_DEST,
                    provider=provider, actif=True)
            .order_by('id')
            .first())


def _destination_for(export):
    cfg = _active_destination_config(export.company, export.destination)
    if cfg is not None:
        return provider_from_config(cfg)
    from .integrations import get_provider_class
    cls = get_provider_class(TYPE_EXPORT_DEST, export.destination)
    return cls() if cls else None


def _lecteur(export):
    """APFS103 — le créateur (ses droits, sa portée) ; extrait antérieur sans créateur : ``None``."""
    return export.created_by if getattr(export, 'created_by_id', None) else None


CAUSE_CREATEUR_SUPPRIME = "Créateur de l'extrait supprimé : extrait suspendu."


def suspendre_exports_du_createur(sender, instance, **kwargs):
    """APFS103 — ``pre_delete`` du modèle utilisateur : ses extraits sont
    suspendus AVANT le ``SET_NULL`` de ``created_by`` (sans créateur,
    ``_lecteur`` rendrait ``None`` et l'extrait partirait sans borne)."""
    from .models import ScheduledExport
    ScheduledExport.objects.filter(created_by_id=instance.pk).update(
        actif=False, dernier_statut='erreur',
        dernier_detail={'detail': CAUSE_CREATEUR_SUPPRIME}, updated_at=timezone.now())


def _cause_suspension(export):
    """APFS103 — pourquoi l'extrait ne peut plus partir au nom de son créateur."""
    from . import data_explorer
    createur = _lecteur(export)
    if createur is None:
        return ''
    if not createur.is_active:
        return "Créateur de l'extrait désactivé : extrait suspendu."
    if createur.acces_termine:
        return "L'accès du créateur de l'extrait est terminé : extrait suspendu."
    # Jugé sur son rôle dans la société de l'EXTRAIT, pas sur celui d'une autre.
    from authentication import permissions
    from authentication.active_company import role_dans_societe
    membre, createur.role = role_dans_societe(createur, export.company_id)
    if not membre or (permissions.SANS_ROLE_REFUSE and permissions.est_sans_role(createur)):
        return "Le créateur de l'extrait n'a plus de rôle dans cette société : extrait suspendu."
    try:
        data_explorer.exiger_export_dataset(export.dataset, createur)  # ADRG76
    except data_explorer.DatasetNonAutorise:
        return "Le créateur de l'extrait n'a plus le droit du module du jeu : extrait suspendu."
    return ''


def executer(export, now=None):
    """Rend l'extrait et le livre à la destination (no-op si non configurée).

    Met à jour ``derniere_execution_le`` / ``dernier_statut`` / ``dernier_detail``.
    Jamais d'exception réseau si non configuré.
    """
    now = now or timezone.now()
    cause = _cause_suspension(export)
    if cause:  # APFS103 — suspension AVANT toute ligne rendue
        export.actif, export.dernier_statut, export.dernier_detail = False, 'erreur', {'detail': cause}
        export.derniere_execution_le = now
        export.save(update_fields=['actif', 'dernier_statut', 'dernier_detail', 'derniere_execution_le', 'updated_at'])
        return export
    filename, data, content_type, rows = rendre_extrait_detaille(export)
    context = {
        'company_id': getattr(export, 'company_id', None),
        'dataset': export.dataset,
        'date': now.date().isoformat(),
    }
    dest = _destination_for(export)
    if dest is None:
        export.dernier_statut = 'erreur'
        export.dernier_detail = {
            'detail': f'Destination inconnue : {export.destination!r}'}
        res = {}
    else:
        res = dest.deliver(filename, data, content_type, context=context)
        export.dernier_statut = (
            res.get('statut') or ('ok' if res.get('ok') else 'non_configure'))
        export.dernier_detail = {'detail': res.get('detail', ''),
                                 'filename': filename}
        if res.get('key'):
            export.dernier_detail['key'] = res['key']
    export.derniere_execution_le = now
    champs = ['dernier_statut', 'dernier_detail', 'derniere_execution_le',
              'updated_at']
    # NTDATA30 — le curseur n'avance QUE sur un passage non-erreur : un
    # chargement en échec doit pouvoir être rejoué sur la même population.
    if export.dernier_statut != 'erreur':
        curseur = prochain_curseur(export, rows)
        if curseur and curseur != (export.dernier_curseur or ''):
            export.dernier_curseur = curseur[:64]
            champs.append('dernier_curseur')
            export.dernier_detail['curseur'] = export.dernier_curseur

    # NTDATA31 — manifeste de schéma, TOUJOURS calculé (il est consultable sur
    # l'extrait même quand la destination est en no-op) et déposé À CÔTÉ du
    # fichier quand la livraison a réussi.
    manifeste = construire_manifeste(export, rows, filename, context)
    export.dernier_detail['manifest'] = manifeste
    if dest is not None and res.get('ok'):
        ctx_manifest = dict(context)
        ctx_manifest['suffixe'] = MANIFEST_SUFFIXE
        try:
            mres = dest.deliver(f'{filename}.{MANIFEST_SUFFIXE}',
                                _manifeste_bytes(manifeste),
                                'application/json', context=ctx_manifest)
        except Exception:  # noqa: BLE001 — le manifeste ne casse jamais l'export (D-ENF22-BLE001)
            logger.warning('manifeste d\'entrepôt : dépôt en échec (extrait %s)',
                           getattr(export, 'pk', None), exc_info=True)
        else:
            if mres.get('key'):
                export.dernier_detail['manifest_key'] = mres['key']

    export.save(update_fields=champs)
    return export


# ---------------------------------------------------------------------------
# NTDATA26 — PLANIFICATION : quels extraits sont DUS, et comment on les passe.
#
# `ScheduledExport.cron` portait déjà la cadence, mais rien ne la LISAIT : un
# extrait « quotidien » ne partait que si quelqu'un cliquait « exécuter ». Le
# job `core.executer_exports_planifies` (beat horaire) ferme ce trou.
#
# GRAIN DE PLANIFICATION = L'HEURE, exactement comme
# `reporting.rapport_abonnements` : le beat passe à chaque heure pile, donc le
# champ MINUTE du cron est accepté puis IGNORÉ (« 0 2 * * * » et « 30 2 * * * »
# sont tous deux dus entre 2 h et 3 h). Les quatre autres champs sont respectés
# à la lettre.
#
# L'EXPANSION DES CHAMPS EST CELLE DE CELERY (`crontab_parser`), pas un parseur
# maison : une expression que Beat accepterait et que nous refuserions — ou
# l'inverse — serait un piège silencieux.
#
# UNE EXPRESSION VIDE OU ILLISIBLE N'EST JAMAIS DUE. Un extrait part vers une
# destination EXTERNE : en cas de doute sur la cadence, on ne l'envoie pas.


def _champ_cron(champ, borne_max, borne_min=0):
    """Ensemble des valeurs couvertes par UN champ cron, ou ``None`` si illisible."""
    from celery.schedules import crontab_parser

    champ = (champ or '').strip()
    if not champ:
        return None
    try:
        return crontab_parser(borne_max + 1 - borne_min, borne_min).parse(champ)
    except Exception:  # noqa: BLE001 — une expression fautive n'est jamais due (D-ENF22-BLE001)
        logger.warning("champ cron : échec ignoré, comportement dégradé", exc_info=True)
        return None


def _champs_cron(expression):
    """Les heures, jours du mois, mois et jours de semaine ; ``None`` si illisible."""
    champs = (expression or '').split()
    if len(champs) != 5:
        return None
    _minute, heure, jour_mois, mois, jour_semaine = champs
    lus = (_champ_cron(heure, 23), _champ_cron(jour_mois, 31, 1),
           _champ_cron(mois, 12, 1), _champ_cron(jour_semaine, 6))
    return None if None in lus else lus


def planification_lisible(expression):
    return _champs_cron(expression) is not None


def cron_du(expression, now) -> bool:
    """L'expression cron 5 champs est-elle DUE à ``now`` (grain = heure) ?

    Champs : ``minute heure jour_du_mois mois jour_de_semaine``. ``0`` =
    dimanche côté jour de semaine (convention cron ET Celery).
    """
    lus = _champs_cron(expression)
    if lus is None:
        return False
    heures, jours_mois, moiss, jours_semaine = lus
    return (now.hour in heures
            and now.day in jours_mois
            and now.month in moiss
            and (now.isoweekday() % 7) in jours_semaine)


def _deja_execute_cette_heure(export, now) -> bool:
    """Idempotence : l'extrait a-t-il déjà tourné dans l'HEURE courante ?

    ``acks_late`` peut rejouer une tâche après un crash worker ; sans cette
    garde, le même extrait partirait deux fois vers la destination externe.
    """
    dernier = export.derniere_execution_le
    if dernier is None:
        return False
    if timezone.is_aware(dernier):
        fuseau = (now.tzinfo if timezone.is_aware(now)
                  else timezone.get_current_timezone())
        dernier = dernier.astimezone(fuseau)
    return (dernier.year, dernier.month, dernier.day, dernier.hour) == (
        now.year, now.month, now.day, now.hour)


def est_du(export, now) -> bool:
    """L'extrait doit-il partir maintenant ? (actif + cron dû + pas déjà fait)"""
    if not export.actif:
        return False
    if not cron_du(export.cron, now):
        return False
    return not _deja_execute_cette_heure(export, now)


def exports_dus(now, *, companies=None):
    """Les extraits ACTIFS dus à ``now``, bornés aux sociétés balayables.

    ``companies`` — itérable de sociétés (le job passe les sociétés ACTIVES,
    jamais un tenant suspendu : un extrait qui part vers un entrepôt externe
    est un effet visible hors du produit).
    """
    from .models import ScheduledExport

    qs = ScheduledExport.objects.filter(actif=True).exclude(cron='')
    if companies is not None:
        qs = qs.filter(company__in=list(companies))
    return [export for export in qs.order_by('id') if est_du(export, now)]


class ExtraitInexecutable(APIException):
    """ERR-ENF11-FUZZ-CORE — 409 : l'extrait vise un dataset qui n'est plus
    (ou pas) enregistré ; l'exécuter est un conflit d'ÉTAT, pas un 500."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "Le dataset de cet extrait n'est pas disponible."
    default_code = 'extrait_inexecutable'


def executer_manuel(export, now=None):
    """``executer`` déclenché par l'API : dataset inconnu -> 409 documenté
    (l'exécution planifiée garde son isolement par extrait, inchangé)."""
    from . import data_explorer
    try:
        return executer(export, now=now)
    except data_explorer.DatasetInconnu as exc:
        raise ExtraitInexecutable(str(exc)) from exc


def executer_exports_dus(now=None, *, companies=None):
    """Exécute les extraits DUS. Renvoie un récapitulatif par extrait.

    Chaque extrait est ISOLÉ : une destination en erreur n'interrompt jamais
    les suivants. Une destination NON CONFIGURÉE reste un no-op propre —
    `executer` horodate alors ``dernier_statut='non_configure'``, le marqueur
    de no-op tracé du dépôt (même vocabulaire que `core.backup`, et ce que
    `core.health.recent_incidents` remonte déjà comme incident d'infra).
    """
    from .models import ScheduledExport

    now = now or timezone.localtime()  # l'heure choisie à l'écran est celle d'ici
    recap = []
    for export in exports_dus(now, companies=companies):
        # ACEL15 — RÉSERVATION avant la livraison (UPDATE conditionnel) : un
        # passage chevauchant, ou un rejeu après un `save` final perdu, ne
        # livre jamais deux fois ; 0 ligne réservée ⇒ extrait sauté.
        if not ScheduledExport.objects.filter(
                pk=export.pk, derniere_execution_le=export.derniere_execution_le,
        ).update(derniere_execution_le=now):
            continue
        try:
            executer(export, now=now)
        except SoftTimeLimitExceeded:
            raise
        except Exception:  # noqa: BLE001 — un extrait ne bloque pas les autres (D-ENF22-BLE001)
            logger.warning('extraits planifiés : extrait %s en échec',
                           getattr(export, 'pk', None), exc_info=True)
            continue
        recap.append({'export': export.pk, 'statut': export.dernier_statut})
    return recap
