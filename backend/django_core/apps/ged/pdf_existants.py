"""Les PDF arrivés avant la recherche par les mots (``texte_pdf.py``) se lisent
après coup, sans rien redéposer.

Un document déjà lu n'est jamais repris : on arrête et on relance quand on
veut. Un fichier passe du stockage au disque par morceaux, puis se lit page à
page : un gros fichier n'entre jamais entier en mémoire.
"""
import shutil
import tempfile
from collections import Counter

from botocore.exceptions import BotoCoreError, ClientError
from django.conf import settings
from django.db import DatabaseError
from django.db.models import Exists, OuterRef, Q

from .models import DocumentVersion
from .services import cle_d_une_autre_societe
from .texte_pdf import lire_pdf, ranger

MORCEAU = 1024 * 1024
ABSENT = {'NoSuchKey', '404', 'NotFound'}


class StockageInjoignable(Exception):
    """Rien ne se lit : on s'arrête, au lieu de tout compter « introuvable »."""


def a_lire(company=None):
    """La dernière version PDF de chaque document en place, sans texte encore."""
    plus_recente = DocumentVersion.objects.filter(document=OuterRef('document'), version__gt=OuterRef('version'))
    versions = DocumentVersion.objects.filter(
        ~Exists(plus_recente), Q(mime__icontains='pdf') | Q(filename__iendswith='.pdf'),
        document__texte_ocr='', document__supprime_le__isnull=True)
    if company is not None:
        versions = versions.filter(document__company=company)
    return versions.select_related('document').order_by('document_id')


def _sur_disque(client, cle, fichier):
    """Copie l'objet par morceaux ; ``False`` s'il n'existe plus."""
    try:
        objet = client.get_object(Bucket=settings.MINIO_BUCKET_UPLOADS, Key=cle)
        shutil.copyfileobj(objet['Body'], fichier, MORCEAU)
    except ClientError as erreur:
        if erreur.response.get('Error', {}).get('Code') in ABSENT:
            return False
        raise StockageInjoignable(str(erreur)) from erreur
    except BotoCoreError as erreur:
        raise StockageInjoignable(str(erreur)) from erreur
    fichier.flush()
    return True


def _traiter(client, version, appliquer):
    """Ce qu'est devenu (ou deviendrait) un document : un mot du bilan."""
    if not version.file_key or cle_d_une_autre_societe(version.document.company_id, version.file_key):
        return 'introuvable'
    with tempfile.NamedTemporaryFile(suffix='.pdf') as fichier:
        if not _sur_disque(client, version.file_key, fichier):
            return 'introuvable'
        texte, raison = lire_pdf(fichier.name, au_premier_mot=not appliquer)
    if raison or not appliquer:
        return raison or 'lu'
    try:
        return 'lu' if ranger(version, texte, si_vide=True) else 'change'
    except DatabaseError:
        return 'refuse'


def lire(*, appliquer=False, company=None, apres=0, lot=50, limite=None):
    """Rend ``(dernier document vu, bilan du lot)`` après chaque lot."""
    import fitz

    from apps.ventes.utils.minio_client import get_minio_client
    client, vus = get_minio_client(), 0
    while limite is None or vus < limite:
        taille = lot if limite is None else min(lot, limite - vus)
        versions = list(a_lire(company).filter(document_id__gt=apres)[:taille])
        if not versions:
            return
        bilan = Counter(_traiter(client, version, appliquer) for version in versions)
        fitz.TOOLS.store_shrink(100)
        vus, apres = vus + len(versions), versions[-1].document_id
        yield apres, bilan
