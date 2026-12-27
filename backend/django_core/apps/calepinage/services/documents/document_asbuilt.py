"""CALX318 — le DOCUMENT AS-BUILT : prévu, posé, écarts, photos.

Le constat
==========
La comparaison prévu/posé est calculée et testée (``services/asbuilt.py``
``ecarts_du_calepinage``, modèle ``PoseReelle``) mais n'a AUCUN consommateur
hors tests, et les photos de site existent avec genre, date et calage
(``models.py`` ``PhotoSite``, ``services/photos.py``) sans jamais être
imprimées : rien ne rassemble les trois en une pièce imprimable.

Ce que ce document fait
========================
* la table prévu/posé/écart, pan par pan, est CELLE de ``services.asbuilt
  .ecarts_du_calepinage`` — RIEN n'est recalculé ici, et la SOURCE du prévu
  (``SOURCE_VARIANTE``/``SOURCE_CALEPINAGE``) est publiée EN CLAIR ; un pan
  sans relevé imprime ``MENTION_SANS_SAISIE`` MOT POUR MOT, jamais un zéro ;
* la planche de pose est dessinée « en regard » (le MÊME SVG que la planche
  imprimable, ``services/planche.py``) — un calepinage sans conception ne
  fait pas échouer le document : la planche est simplement absente ;
* les photos de site (CAL52, ``PhotoSite``) sont listées, légendées et
  datées — LUES telles que déposées, jamais recadrées ni réinterprétées ;
* AUCUN import de ``apps.installations`` (règle fondateur 12/09/2026, rappelée
  par ``services/asbuilt.py`` : « le module chantier ne garde QUE son
  cœur ») — ce document travaille sur le calepinage qu'on lui donne, jamais
  l'inverse ;
* aucun montant : aucune des données lues ici (écarts géométriques, dates,
  photos) ne porte de grandeur de coût.
"""
from __future__ import annotations

import logging
from html import escape

logger = logging.getLogger(__name__)

__all__ = [
    'CODE_DOCUMENT',
    'html_du_document_asbuilt',
    'rendre_document_asbuilt',
]

#: Le code du document dans l'inventaire (contrat ``calepinage_documents``).
CODE_DOCUMENT = 'document_asbuilt'

#: Libellé FRANÇAIS de la source du prévu (``services.asbuilt.SOURCE_*``).
LIBELLE_SOURCE_PREVU = {
    'variante retenue': 'la variante retenue du calepinage',
    'document du calepinage': 'le document du calepinage (aucune variante '
                              'retenue)',
}


#: Une photo IMPRIMÉE (au plus une demi-largeur de page) n'a pas besoin de la
#: taille de l'appareil : côté long maximal et qualité JPEG de ce qui est
#: embarqué. En pleine taille, le PDF mettait des minutes à sortir.
COTE_LONG_PHOTO_PX = 1600
QUALITE_JPEG_PHOTO = 80


def _photo_pour_impression(octets, mime):
    """``(octets, mime)`` à embarquer : la photo redressée (EXIF), réduite à
    :data:`COTE_LONG_PHOTO_PX` et encodée en JPEG (fond blanc sous la
    transparence) ; l'original quand il est déjà petit et pas plus lourd.
    ``None`` quand les octets ne sont pas une image lisible."""
    import io

    from PIL import Image, ImageOps

    cadre = (COTE_LONG_PHOTO_PX, COTE_LONG_PHOTO_PX)
    try:
        with Image.open(io.BytesIO(octets)) as image:
            grande = max(image.size) > COTE_LONG_PHOTO_PX
            image.draft('RGB', cadre)  # JPEG : décodage déjà réduit
            droite = ImageOps.exif_transpose(image)
            droite.thumbnail(cadre, Image.Resampling.LANCZOS)
            droite = droite.convert('RGBA')
            fond = Image.new('RGB', droite.size, 'white')
            fond.paste(droite, mask=droite.getchannel('A'))
            sortie = io.BytesIO()
            fond.save(sortie, 'JPEG', quality=QUALITE_JPEG_PHOTO,
                      optimize=True)
    except Exception:  # image tronquée, format inconnu, bombe : jamais un 500
        logger.warning('photo de site illisible : non imprimée', exc_info=True)
        return None
    reduite = sortie.getvalue()
    if not grande and len(reduite) >= len(octets):
        return octets, mime
    return reduite, 'image/jpeg'


def _photos_du_calepinage(calepinage):
    """Les photos de site (CAL52), LÉGENDÉES et DATÉES, dans l'ordre de prise
    de vue — ``[]`` pour un calepinage non enregistré ou sans photo.

    ACAL200 : ``url`` est ici une data URI lue par le SERVEUR (bucket résolu
    par la clé de la pièce) — le moteur de PDF n'a ni session ni accès au
    proxy, et une photo reprise d'une visite s'affichait en cadre vide.
    Chaque photo est réduite à la taille d'impression
    (:func:`_photo_pour_impression`). Pièce que le magasin ne rend pas ⇒
    ``url`` vide (« Image indisponible »), jamais un lien mort. Octets qui ne
    sont pas une image lisible ⇒ photo sautée avec sa légende ; si AUCUNE ne
    se lit, elles restent « Image indisponible » (jamais « aucune photo
    déposée » alors qu'il y en a).
    """
    if not getattr(calepinage, 'pk', None):
        return []
    import base64

    from ...models import PhotoSite
    from ..photos import lire_octets_piece, photo_en_ligne

    photos, illisibles = [], []
    for photo in (PhotoSite.objects.filter(calepinage=calepinage)
                  .select_related('attachment', 'ajoutee_par')
                  .order_by('prise_le', 'id')):
        ligne = photo_en_ligne(photo)
        octets = lire_octets_piece(photo.attachment.file_key)
        ligne['url'] = ''
        if octets:
            image = _photo_pour_impression(
                octets, photo.attachment.mime or 'image/png')
            if image is None:
                illisibles.append(ligne)
                continue
            ligne['url'] = 'data:%s;base64,%s' % (
                image[1], base64.b64encode(image[0]).decode('ascii'))
        photos.append(ligne)
    return photos or illisibles


def _construire_document(calepinage, *, ecarts=None, photos=None,
                         svg_planche=None, identite=None, site=None,
                         styles=None, provenance=None, etat=None):
    """L'agrégat prêt à mettre en page — chaque lecture est REMPLAÇABLE par
    l'appelant (essai pur : fournir ``ecarts``/``photos``/``svg_planche``
    évite toute base)."""
    # ACAL248 — UNE conception pour le tableau ET la planche en regard (celle
    # que le chantier a reçue : ``conception_du_chantier``) : la planche ne
    # dessine plus un toit que le tableau ne compte pas.
    conception = None
    if ecarts is None or svg_planche is None:
        from ..asbuilt import conception_du_chantier

        conception = conception_du_chantier(calepinage)
    if ecarts is None:
        from ..asbuilt import ecarts_du_calepinage

        ecarts = ecarts_du_calepinage(calepinage, conception=conception)
    if photos is None:
        photos = _photos_du_calepinage(calepinage)
    if svg_planche is None:
        from ..planche import planche_svg_ou_vide

        svg_planche = planche_svg_ou_vide(calepinage,
                                          roof_layout=conception[0])

    from .gabarit_document import (
        etat_de_conception, identite_du_calepinage,
        reference_du_dossier, styles_de_societe,
    )

    company = getattr(calepinage, 'company', None)
    if styles is None:
        styles = styles_de_societe(company)
    if identite is None:
        identite = identite_du_calepinage(
            calepinage, titre_document='Plan de recollement (as-built)')
    if site is None:
        from ... import selectors

        site = selectors.contexte_geographique(calepinage)
    if provenance is None:
        # ACAL145 — l'empreinte de la SIMULATION enregistrée
        # (``resultat.simulation``), lue par ``provenance_document`` — plus
        # ``layout_hash`` imprimé sous le nom ``hash_entree``.
        from ..provenance_document import provenance_de_simulation

        provenance = provenance_de_simulation(
            getattr(calepinage, 'resultat', None))
        if not provenance['version_moteur']:
            provenance['version_moteur'] = (
                getattr(calepinage, 'version_moteur', '') or '')
    if etat is None:
        etat = etat_de_conception(calepinage)

    return {
        'code': CODE_DOCUMENT,
        'reference_pied': reference_du_dossier(
            calepinage, produit_le=(identite or {}).get('produit_le'),
            document=conception[0] if conception else None),
        'ecarts': ecarts,
        'photos': list(photos or ()),
        'svg_planche': svg_planche or '',
        'identite': dict(identite or {}),
        'site': dict(site or {}),
        'styles': dict(styles or {}),
        'provenance': dict(provenance or {}),
        'etat': dict(etat or {}),
    }


def _cellule_nombre(valeur):
    return escape(str(valeur)) if valeur is not None else '—'


def _cellule_prevu(pan):
    """ACAL248 — le prévu AU RELEVÉ (date) quand il a été figé ; sinon le
    prévu de la conception courante, tel quel."""
    prevu = _cellule_nombre(pan.get('prevu'))
    releve = pan.get('releve_le')
    if pan.get('prevu_fige') and pan.get('prevu') is not None and releve:
        return '%s (au relevé du %s)' % (prevu, escape(str(releve)))
    return prevu


def _mention(pan):
    """La mention de la ligne, + « conception modifiée depuis le relevé »
    (et le prévu d'aujourd'hui) quand le toit a changé après le relevé."""
    from ..asbuilt import MENTION_CONCEPTION_MODIFIEE

    morceaux = [pan.get('mention') or '']
    if pan.get('conception_modifiee'):
        morceaux.append('%s (prévu actuel : %s)' % (
            MENTION_CONCEPTION_MODIFIEE,
            _cellule_nombre(pan.get('prevu_actuel'))))
    return escape(' — '.join(m for m in morceaux if m))


def _table_ecarts(ecarts):
    entete = (
        '<tr><th>Pan</th><th class="num">Prévu au relevé (date)</th>'
        '<th class="num">Posé</th>'
        '<th class="num">Écart</th><th>Relevé le</th>'
        '<th>Écarts de position</th><th>Mention</th></tr>')
    lignes = []
    for pan in ecarts.get('pans') or ():
        releve = pan.get('releve_le')
        lignes.append(
            '<tr><td>%s</td><td class="num">%s</td><td class="num">%s</td>'
            '<td class="num">%s</td><td>%s</td><td>%s</td><td>%s</td></tr>'
            % (escape(str(pan.get('pan') or '')),
               _cellule_prevu(pan),
               _cellule_nombre(pan.get('pose')),
               _cellule_nombre(pan.get('ecart')),
               escape(str(releve)) if releve else '—',
               escape(pan.get('ecarts_position') or ''),
               _mention(pan)))
    return '<table class="asbuilt-pans">%s%s</table>' % (
        entete, ''.join(lignes))


def _compte_modules(nombre):
    """ACAL2164 — « 1 module », « -1 module », « 4 modules »."""
    return '%s module%s' % (_cellule_nombre(nombre), '' if nombre in (-1, 0, 1) else 's')


def _bloc_totaux(ecarts):
    source = LIBELLE_SOURCE_PREVU.get(ecarts.get('source_prevu'),
                                      ecarts.get('source_prevu') or '—')
    lignes = [
        '<p class="grandeur">Prévu lu depuis : %s.</p>' % escape(source),
        '<p>Pans relevés : %s</p>' % _cellule_nombre(ecarts.get(
            'pans_releves')),
        '<p>Total prévu : %s</p>' % _compte_modules(ecarts.get('total_prevu')),
    ]
    total_pose = ecarts.get('total_pose')
    lignes.append('<p>Total posé : %s</p>' % (
        _cellule_nombre(None) if total_pose is None else _compte_modules(total_pose)))
    ecart_total = ecarts.get('ecart_total')
    if ecart_total is None:
        lignes.append(
            '<p class="motif">Écart total non affiché : aucun pan n\'a '
            'encore été relevé.</p>')
    else:
        lignes.append('<p>Écart total : %s</p>'
                      % _compte_modules(ecart_total))
    return ''.join(lignes)


def _bloc_photos(photos):
    if not photos:
        return ('<p class="motif">Aucune photo de site déposée pour ce '
                'calepinage.</p>')
    cartes = []
    for photo in photos:
        legende = escape(
            photo.get('legende') or photo.get('genre') or 'photo')
        prise_le = escape(photo.get('prise_le') or '—')
        url = photo.get('url') or ''
        if url:
            image = '<img src="%s" alt="%s">' % (
                escape(url, quote=True), legende)
        else:
            image = '<p class="motif">Image indisponible.</p>'
        cartes.append(
            '<figure class="photo-site">%s<figcaption>%s — %s</figcaption>'
            '</figure>' % (image, legende, prise_le))
    return ''.join(cartes)


#: La feuille propre au document — mêmes gris que la charte d'impression.
CSS_ASBUILT = (
    '.asbuilt-pans td.num,.asbuilt-pans th.num{text-align:right;}'
    '.planche-embarquee svg{width:100%;height:auto;}'
    '.photo-site{display:inline-block;width:45%;margin:1mm 2%;'
    'vertical-align:top;}'
    '.photo-site img{width:100%;height:auto;border:0.2mm solid #999;}'
    '.photo-site figcaption{font-size:7pt;color:#555;}'
)


def _html_de_document(document):
    """Le document as-built en HTML AUTONOME habillé du gabarit société."""
    from .gabarit_document import document_html, page_de_garde_html

    ecarts = document['ecarts']
    corps = [page_de_garde_html(document['identite'], document['site'],
                                document['provenance'], document['styles'])]
    corps.append('<section class="section-asbuilt" data-section="ecarts">'
                 '<h2>Prévu / posé / écarts</h2>%s%s</section>'
                 % (_bloc_totaux(ecarts), _table_ecarts(ecarts)))
    if document['svg_planche']:
        corps.append('<section class="section-asbuilt planche-embarquee" '
                     'data-section="planche">'
                     '<h2>Planche de pose (en regard)</h2>%s</section>'
                     % document['svg_planche'])
    corps.append('<section class="section-asbuilt" data-section="photos">'
                 '<h2>Photos de site</h2>%s</section>'
                 % _bloc_photos(document['photos']))
    return document_html(
        ''.join(corps), titre='Plan de recollement (as-built)', styles=document['styles'],
        provenance=document['provenance'], langue='fr', css=CSS_ASBUILT,
        etat=document.get('etat'), reference=document.get('reference_pied'))


def html_du_document_asbuilt(calepinage, *, langue=None, **options):
    """L'UNIQUE mise en page du document — le PDF et l'aperçu (CALX323) la
    partagent. ``langue`` est accepté pour la forme commune : ce document
    n'est servi qu'en français."""
    return _html_de_document(_construire_document(calepinage, **options))


def rendre_document_asbuilt(calepinage, *, company=None, **options):
    """Octets PDF du document as-built, via ``core.pdf.render_pdf`` (ARC11)."""
    from core.pdf import render_pdf

    return render_pdf(
        html=html_du_document_asbuilt(calepinage, **options),
        company=company or getattr(calepinage, 'company', None))
