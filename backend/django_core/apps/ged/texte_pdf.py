"""Les mots écrits dans un PDF se retrouvent dans la recherche.

PDF faits par un logiciel seulement : le texte y est déjà, il se lit sur place,
sans service extérieur. Un scan n'a pas de texte et ne se trouve que par son
nom, comme avant. Les fichiers arrivés avant cette règle se lisent par la
commande ``lire_les_pdf_existants``.
"""
import logging
import re
from functools import partial

from django.contrib.postgres.search import SearchQuery, SearchVector
from django.db import transaction
from django.db.models import F, Func, Q, TextField, Value
from django.db.models.signals import post_save
from django.dispatch import receiver

from core.parseurs import sans_nul
from core.recherche_fts import ACCENTS, SANS_ACCENTS, sans_accents

logger = logging.getLogger(__name__)

#: Un index de mots a une taille maximale en base (1 Mo) : le début du fichier suffit.
PAGES = 200
OCTETS = 400_000


def est_un_pdf(version):
    return 'pdf' in (version.mime or '').lower() or (version.filename or '').lower().endswith('.pdf')


def lire_pdf(source, au_premier_mot=False):
    """``(texte, '')``, ou ``('', raison)`` : ``scan``, ``protege``, ``illisible``.
    ``source`` : des octets, ou le chemin d'un fichier, lu page à page."""
    import fitz
    options = {'stream': source} if isinstance(source, bytes) else {'filename': source}
    try:
        with fitz.open(filetype='pdf', **options) as pdf:
            if pdf.needs_pass:
                return '', 'protege'
            morceaux, taille = [], 0
            for page in pdf.pages(0, min(PAGES, pdf.page_count)):
                # Sans les ligatures : « ﬁche » s'écrit « fiche ».
                morceaux.append(page.get_text('text', flags=fitz.TEXTFLAGS_TEXT & ~fitz.TEXT_PRESERVE_LIGATURES))
                taille += len(morceaux[-1].encode('utf-8', 'ignore'))
                fitz.TOOLS.store_shrink(100)  # les images de la page ne restent pas en mémoire
                if taille >= OCTETS or (au_premier_mot and sans_nul(morceaux[-1]).strip()):
                    break
    except Exception:  # noqa: BLE001 — un fichier illisible reste trouvable par son nom (D-ENF22-BLE001)
        logger.info('lire_pdf : fichier illisible, texte ignoré')
        return '', 'illisible'
    texte = ''.join(morceaux).encode('utf-8', 'ignore')[:OCTETS].decode('utf-8', 'ignore')
    texte = sans_nul(texte).strip()
    return texte, '' if texte else 'scan'


def vecteur_du_texte():
    """Les mots du texte, sans accents : « electricite » trouve « Électricité »."""
    lu = Func(F('texte_ocr'), Value(ACCENTS), Value(SANS_ACCENTS), function='translate', output_field=TextField())
    return SearchVector(lu, weight='C', config='french')


def critere_du_texte(recherche):
    """Tous les mots tapés, accents mis à part, le dernier pouvant être
    inachevé. Une recherche à guillemets ou à tirets garde son sens exact."""
    recherche = sans_accents(str(recherche))
    critere = Q(search_vector=SearchQuery(recherche, config='french', search_type='websearch'))
    mots = [mot for mot in re.findall(r'\w+', recherche) if len(mot) >= 3]
    if mots and not re.search(r'["-]', recherche):
        critere |= Q(search_vector=SearchQuery(
            ' & '.join([*mots[:-1], f'{mots[-1]}:*']), config='french', search_type='raw'))
    return critere


def indexer(version_id):
    """Range le texte de la version, si c'est encore la dernière du document."""
    from apps.records.storage import fetch_attachment

    from .models import DocumentVersion
    from .services import cle_d_une_autre_societe
    version = DocumentVersion.objects.select_related('document').filter(pk=version_id).first()
    if version is None or cle_d_une_autre_societe(version.document.company_id, version.file_key):
        return False
    octets, erreur = fetch_attachment(version.file_key)
    texte = '' if erreur else lire_pdf(octets)[0]
    return bool(texte) and ranger(version, texte)


def ranger(version, texte, si_vide=False):
    """Écrit les mots de la version, si c'est encore la dernière du document.
    ``si_vide`` : jamais à la place d'un texte déjà là."""
    from .models import Document
    from .services import update_search_vector
    with transaction.atomic():
        document = Document.objects.select_for_update().get(pk=version.document_id)
        if document.versions.filter(version__gt=version.version).exists() or (
                si_vide and document.texte_ocr):
            return False
        Document.objects.filter(pk=document.pk).update(texte_ocr=texte)
        update_search_vector(document)
    return True


def _demander(version_id):
    from .tasks import lire_le_texte_du_pdf
    try:
        lire_le_texte_du_pdf.delay(version_id)
    except Exception:  # noqa: BLE001 — file d'attente absente : le dépôt du fichier a réussi (D-ENF22-BLE001)
        logger.warning('texte_pdf : lecture du texte non demandée (version %s)', version_id, exc_info=True)


@receiver(post_save, sender='ged.DocumentVersion', dispatch_uid='ged_texte_des_pdf')
def _nouvelle_version(sender, instance, created, raw=False, **kwargs):
    """Une nouvelle version remplace les mots de la précédente."""
    if not created or raw:
        return
    from .models import Document
    from .services import update_search_vector
    if instance.version > 1 and Document.objects.filter(
            pk=instance.document_id).exclude(texte_ocr='').update(texte_ocr=''):
        update_search_vector(instance.document)
    if est_un_pdf(instance):
        transaction.on_commit(partial(_demander, instance.pk))
