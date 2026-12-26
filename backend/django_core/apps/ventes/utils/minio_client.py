import logging
from contextlib import contextmanager
from contextvars import ContextVar

import boto3
from botocore.config import Config
from botocore.exceptions import EndpointConnectionError
from django.conf import settings

logger = logging.getLogger(__name__)


#: État du bloc ``sans_reessayer`` en cours (None : hors bloc). Une valeur par
#: requête, remise à zéro à la sortie : rien ne passe à la suivante.
_BLOC = ContextVar('stockage_sans_reessayer', default=None)


@contextmanager
def sans_reessayer():
    """Dans ce bloc (ou cette fonction, en décorateur), après une première
    connexion ratée au stockage, les appels suivants échouent sans y
    retourner : leurs délais ne s'additionnent pas. Réentrant."""
    if _BLOC.get() is not None:
        yield
        return
    jeton = _BLOC.set({'injoignable': False})
    try:
        yield
    finally:
        _BLOC.reset(jeton)


def _brancher(client, etat):
    """Retient la connexion ratée et refuse les appels d'après. L'état est lié
    au client : les fils d'envoi de boto3 le voient aussi."""
    def refuser(**_):
        if etat['injoignable']:
            raise EndpointConnectionError(
                endpoint_url=client.meta.endpoint_url)

    def retenir(**_):
        etat['injoignable'] = True

    client.meta.events.register('before-call.s3', refuser)
    client.meta.events.register('after-call-error.s3', retenir)


def get_minio_client():
    client = boto3.client(
        's3',
        endpoint_url=f'http://{settings.MINIO_ENDPOINT}',
        aws_access_key_id=settings.MINIO_ACCESS_KEY,
        aws_secret_access_key=settings.MINIO_SECRET_KEY,
        region_name='us-east-1',  # required by boto3, ignored by MinIO
        # Stockage injoignable : le refus revient en quelques secondes, avant le
        # délai de l'écran (20 s), au lieu de ~5 essais de 60 s. Le délai de
        # LECTURE reste celui par défaut : un gros fichier n'est pas coupé.
        config=Config(connect_timeout=3, retries={'max_attempts': 2, 'mode': 'standard'}),
    )
    etat = _BLOC.get()
    if etat is not None:
        _brancher(client, etat)
    return client


def ensure_uploads_bucket() -> None:
    """Create the uploads bucket if it does not exist yet (idempotent, best-effort).

    N108 — mirrors ``apps.ventes.quote_engine.builder._ensure_pdf_bucket``: the
    PDF path already self-heals a missing bucket (head_bucket → create_bucket on
    miss), but the ``erp-uploads`` bucket (``settings.MINIO_BUCKET_UPLOADS``) had
    no equivalent, so on a fresh MinIO every attachment / avatar / company
    logo-signature / field-photo / voice-memo upload crashed with HTTP 500
    (NoSuchBucket). Call this immediately before any upload that writes to the
    uploads bucket. Best-effort: never raises (a create failure is logged and the
    subsequent upload surfaces the real error)."""
    client = get_minio_client()
    bucket = settings.MINIO_BUCKET_UPLOADS
    try:
        client.head_bucket(Bucket=bucket)
    except Exception:
        try:
            client.create_bucket(Bucket=bucket)
            logger.info("Created MinIO bucket: %s", bucket)
        except Exception as exc:
            logger.warning("Could not ensure MinIO bucket %s: %s", bucket, exc)
