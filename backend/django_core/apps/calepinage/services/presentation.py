"""ACAL200 — UN constructeur d'URL de fichier servi par Django (même origine).

Le navigateur ne lit JAMAIS MinIO : l'hôte interne ``minio:9000`` d'une URL
pré-signée lui est injoignable. Toute pièce visible d'un calepinage (photo de
site, plan importé, aperçu de toiture) est donc servie par un proxy Django, et
ce module est l'UNIQUE endroit qui fabrique son chemin — jamais une URL
pré-signée recopiée trois fois (``photos``, ``plan-importe``, ``roof-image``).

Le chemin est RELATIF (``/api/django/…``) : il se résout sur l'origine de la
page, derrière nginx comme en développement.
"""
from __future__ import annotations

from datetime import timedelta

__all__ = ['RACINE_API', 'DUREE_URL_IMAGE', 'url_fichier_photo',
           'url_fichier_plan', 'url_fichier_roof_image',
           'reference_calepinage', 'image_apercu', 'version_vignette',
           'vignette_reduite']

#: Durée de validité annoncée du rendu (celle du stockage ventes).
DUREE_URL_IMAGE = timedelta(hours=1)

#: Lot 92 (R2) — la vignette d'une carte de la liste (cadre de 168 px de haut) : côté servi, et durée gardée. Son
#: adresse porte sa version (:func:`version_vignette`) : une image redéposée change d'adresse, jamais d'ancienne vue.
COTE_VIGNETTE_PX = 640
DUREE_VIGNETTE_S = 7 * 24 * 3600

#: La racine de l'API du module, telle que ``urls.py`` la monte.
RACINE_API = '/api/django/calepinage/calepinages'


def _url_fichier(calepinage_id, ressource, ressource_id=None):
    """``/api/django/calepinage/calepinages/<id>/<ressource>[/<rid>]/fichier/``.

    ``ressource`` : ``photos`` (avec ``ressource_id`` = id de la photo),
    ``plan-importe`` ou ``roof-image`` (sans identifiant).
    """
    milieu = f'{ressource}/{ressource_id}' if ressource_id is not None \
        else ressource
    return f'{RACINE_API}/{calepinage_id}/{milieu}/fichier/'


def url_fichier_photo(calepinage_id, photo_id):
    return _url_fichier(calepinage_id, 'photos', photo_id)


def url_fichier_plan(calepinage_id):
    return _url_fichier(calepinage_id, 'plan-importe')


def url_fichier_roof_image(calepinage_id):
    return _url_fichier(calepinage_id, 'roof-image')


def reference_calepinage(calepinage):
    """« CAL-AAMM-0001 » — DÉRIVÉE, jamais un numéro stocké.

    ACAL196 — LA fonction unique : le détail (``views/calepinages.py``) et la
    LISTE (``serializers.py``) publient la même référence, sans que le
    sérialiseur ait à importer une vue (cycle). Le modèle ne porte pas de
    référence (aucune migration) : l'étiquette est déduite de la date de
    création et de l'identifiant, donc stable dans le temps et incapable de
    « rétrécir » comme un ``count()+1``. Le jour où une vraie numérotation
    arrivera, elle passera par ``apps/ventes/utils/references.py``.
    """
    cree = getattr(calepinage, 'created_at', None)
    if cree is None:
        return f'CAL-{calepinage.pk:04d}'
    return f'CAL-{cree.strftime("%y%m")}-{calepinage.pk:04d}'


def image_apercu(calepinage, *, vignette=False):
    """``{url, genere_le, expire_le}`` du rendu stocké, ou trois ``null``.

    ACAL200 : l'URL est un chemin RELATIF même origine servi par Django
    (``roof-image/fichier/``) — jamais une URL pré-signée vers l'hôte interne
    de MinIO, et aucune signature n'est calculée par ligne (ACAL196). Sans
    rendu enregistré, trois ``null``. ``expire_le`` garde la forme du contrat
    (génération + une heure : la fenêtre pendant laquelle l'aperçu est
    garanti frais). ``vignette`` (la liste) : l'adresse de l'image réduite.
    """
    from django.utils import timezone

    cle = getattr(calepinage, 'roof_image', '')
    cle = cle.strip() if isinstance(cle, str) else ''
    if not cle:
        return {'url': None, 'genere_le': None, 'expire_le': None}
    maintenant = timezone.now()
    return {
        'url': url_fichier_roof_image(calepinage.pk) + (
            f'?vignette={version_vignette(calepinage)}' if vignette else ''),
        'genere_le': maintenant.isoformat(),
        'expire_le': (maintenant + DUREE_URL_IMAGE).isoformat(),
    }


def version_vignette(calepinage):
    """Ce qui date l'image rangée : sa clé et la dernière écriture du dossier (chaque dépôt la change)."""
    import hashlib

    return hashlib.sha256(f'{calepinage.roof_image}|{calepinage.updated_at}'.encode()).hexdigest()[:12]


def vignette_reduite(calepinage, lire):
    """Lot 92 (R2) — les octets de l'image réduite à :data:`COTE_VIGNETTE_PX`, gardés sous leur version ; ``lire``
    rend l'original, lu une seule fois. Une image que Pillow n'ouvre pas est servie telle quelle, absente ⇒ ``None``."""
    import io

    from django.core.cache import cache
    from PIL import Image

    cle = f'calepinage:vignette:{calepinage.pk}:{version_vignette(calepinage)}'
    gardee = cache.get(cle)
    if gardee is not None:
        return gardee
    octets = lire()
    if not octets:
        return None
    try:
        with Image.open(io.BytesIO(octets)) as image:
            image.thumbnail((COTE_VIGNETTE_PX, COTE_VIGNETTE_PX), reducing_gap=2.0)
            sortie = io.BytesIO()
            image.save(sortie, 'WEBP', quality=80)  # garde la transparence du rendu 3D
    except (OSError, ValueError, Image.DecompressionBombError):
        return octets
    cache.set(cle, sortie.getvalue(), DUREE_VIGNETTE_S)
    return sortie.getvalue()
