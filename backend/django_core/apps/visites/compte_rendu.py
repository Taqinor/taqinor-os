"""AVIS30 (D-VIS-4) — le compte rendu PDF d'une visite technique, SANS AUCUN prix.

Ce document part au CLIENT : il dit ce qui a été vu (client, créneau,
technicien, photos par emplacement, mesures relevées, suite convenue, signature)
et RIEN d'autre — ni devis, ni montant, ni ``prix_achat``. Ce n'est PAS un PDF
de devis : la règle #4 (``/proposal``) ne le concerne pas ; il passe par le
service PDF partagé ``core.pdf.render_pdf`` (aucun nouveau moteur).

Choix dit : la qualification de fin de visite est une LECTURE COMMERCIALE
interne (température, frein, décideur, conseil de closing) ; seule la suite
donnée au devis (« Le devis convient », « Devis à modifier : … ») entre dans un
document remis au client.

Nouveau fichier car : un gabarit de document n'a pas sa place dans
``services.py`` (réécrit en parallèle par la lane L1).
"""
import base64
import io
import logging
import re
from html import escape

from django.utils import timezone

from . import qualification as vocabulaire

from . import annotation as annotation_photo
from . import selectors, visite_checklist as checklist

logger = logging.getLogger(__name__)

#: Vignettes par emplacement : au-delà, le document s'alourdit sans rien dire
#: de plus au client.
MAX_PHOTOS_PAR_EMPLACEMENT = 4
#: AVIS36 — plafonds mémoire : total de vignettes d'un document et largeur.
MAX_PHOTOS_TOTAL = 30
LARGEUR_MAX_VIGNETTE_PX = 800
MAX_OCTETS_NON_REDUITE = 200 * 1024
_MIMES_IMAGE = ('image/png', 'image/jpeg', 'image/webp')

_STYLE = """
@page{size:A4;margin:16mm 14mm;}
body{font-family:'DejaVu Sans',Arial,sans-serif;font-size:9.5pt;color:#1f2937;}
.hdr{display:flex;justify-content:space-between;align-items:center;
  border-bottom:2px solid #0f766e;padding-bottom:8px;margin-bottom:14px;}
.hdr img{max-height:46px;max-width:180px;}
.hdr .societe{font-size:14pt;font-weight:700;color:#0f172a;}
h1{font-size:15pt;margin:0 0 4px;color:#0f172a;}
h2{font-size:11pt;margin:16px 0 6px;color:#0f766e;
  border-bottom:1px solid #e5e7eb;padding-bottom:3px;}
h3{font-size:9.5pt;margin:10px 0 4px;}
table{border-collapse:collapse;width:100%;}
td{padding:3px 6px;border-bottom:1px solid #f1f5f9;vertical-align:top;}
td.k{color:#6b7280;width:45%;}
.vignettes{font-size:0;}
.vignettes figure{display:inline-block;width:31%;margin:0 1.5% 6px 0;
  vertical-align:top;page-break-inside:avoid;}
.vignettes figure.portrait{width:47%;margin-right:2%;}
.vignettes img{width:100%;height:42mm;object-fit:cover;
  border:1px solid #e5e7eb;}
.vignettes figure.portrait img{height:62mm;}
.vignettes figcaption{font-size:7pt;color:#4b5563;padding-top:2px;}
.vide{color:#9ca3af;font-style:italic;}
.signature img{max-height:30mm;max-width:80mm;border-bottom:1px solid #94a3b8;}
.pied{margin-top:22px;font-size:7.5pt;color:#9ca3af;text-align:center;}
"""


def _e(valeur):
    return escape(str(valeur if valeur is not None else ''))


#: AVIS60 (D-VIS-4) — un montant tapé dans un champ LIBRE (remarque de
#: mesure, nom, adresse) : un nombre accolé à une devise, dans les deux sens
#: (« 45 000 DH », « 1.200,50 MAD », « 300€ », « € 300 », « MAD 9000 »).
_DEVISE = r'(?:DHS?|MAD|dirhams?|EUR|euros?)\b|€'
# ``\s`` (motif str) couvre déjà les espaces insécables U+00A0 / U+202F.
_NOMBRE = r"\d(?:[\d\s.,']*\d)?"
_MONTANT = re.compile(
    rf'(?:{_NOMBRE}\s*(?:{_DEVISE}))|(?:(?:{_DEVISE})\s*{_NOMBRE})',
    re.IGNORECASE)
MONTANT_RETIRE = '(montant retiré)'


def _sans_montant(texte):
    """Le texte libre sans aucun montant : le compte rendu part au client et
    ne porte AUCUN prix (D-VIS-4), quel que soit ce que le terrain a tapé."""
    if texte is None:
        return ''
    return _MONTANT.sub(MONTANT_RETIRE, str(texte))


def _libre(valeur):
    """Un texte saisi (jamais un libellé du gabarit), échappé et sans montant."""
    return _e(_sans_montant(valeur))


def _data_uri(octets, mime):
    return f'data:{mime};base64,' + base64.b64encode(octets).decode('ascii')


def _mime_image(octets):
    if octets.startswith(b'\x89PNG'):
        return 'image/png'
    if octets.startswith(b'\xff\xd8'):
        return 'image/jpeg'
    if octets[:4] == b'RIFF' and octets[8:12] == b'WEBP':
        return 'image/webp'
    return None


def _image(cle, reduire=False, annotation=None):
    """Data URI d'une image stockée, ou ``None`` (absente, illisible) ;
    ``reduire`` ramène une photo à une vignette JPEG (AVIS36), sur laquelle
    est posée l'``annotation`` de la photo (AVIS44 — jamais sur l'original)."""
    from apps.records.storage import fetch_attachment

    if not cle:
        return None
    octets, message = fetch_attachment(cle)
    if message or not octets:
        return None
    mime = _mime_image(octets)
    if mime not in _MIMES_IMAGE:
        return None
    if reduire:
        reduit = _vignette(octets, annotation)
        if reduit:
            return _data_uri(reduit, 'image/jpeg')
        # Illisible par Pillow : gardée telle quelle seulement si déjà légère.
        return (_data_uri(octets, mime)
                if len(octets) <= MAX_OCTETS_NON_REDUITE else None)
    return _data_uri(octets, mime)


def _vignette(octets, annotation=None, largeur_max=None):
    """AVIS36 — JPEG ≤ ``LARGEUR_MAX_VIGNETTE_PX`` de large (ou ``largeur_max``,
    AVIS302 : la vignette de l'écran), ou ``None`` si l'image est illisible
    (l'original, jusqu'à 10 Mo, n'est jamais encodé).
    AVIS44 — la couche d'annotation est dessinée sur cette COPIE réduite."""
    largeur_max = largeur_max or LARGEUR_MAX_VIGNETTE_PX
    from PIL import Image, ImageOps

    try:
        with Image.open(io.BytesIO(octets)) as image:
            # Correction T2 — redressée selon l'EXIF AVANT toute largeur : une
            # photo portrait de téléphone n'est plus servie couchée.
            image = ImageOps.exif_transpose(image).convert('RGB')
            if image.width > largeur_max:
                hauteur = max(1, round(image.height * largeur_max / image.width))
                image = image.resize((largeur_max, hauteur))
            image = annotation_photo.dessiner(image, annotation)
            sortie = io.BytesIO()
            image.save(sortie, 'JPEG', quality=70)
            return sortie.getvalue()
    except Exception:  # noqa: BLE001 — image corrompue : on l'omet
        logger.warning('compte rendu de visite : vignette illisible, photo omise', exc_info=True)
        return None


def _entete(company):
    """Logo du profil société (comme les autres documents), sinon son nom."""
    from apps.parametres.models import CompanyProfile

    profil = CompanyProfile.lire(company=company)
    nom = _e(getattr(profil, 'nom', '') or getattr(company, 'nom', ''))
    logo = _image(getattr(profil, 'logo_key', '') or '')
    gauche = (f'<img src="{logo}" alt="{nom}">' if logo
              else f'<span class="societe">{nom}</span>')
    coord = ' · '.join(_e(v) for v in (
        getattr(profil, 'telephone', ''), getattr(profil, 'email', '')) if v)
    return f'<div class="hdr"><div>{gauche}</div><div>{coord}</div></div>'


_LIBELLES_CHOIX = {'mono': 'Monophasé', 'tri': 'Triphasé'}


def _libelle_choix(declaration, valeur):
    """Libellé de l'option (déclaration en dict), sinon libellé usuel, sinon
    le code lisible : « sud_est » → « Sud est », « mono » → « Monophasé »."""
    for option in declaration.get('choix') or []:
        if isinstance(option, dict) and option.get('value') == valeur:
            return option.get('label') or valeur
    code = str(valeur)
    if code in _LIBELLES_CHOIX:
        return _LIBELLES_CHOIX[code]
    texte = code.replace('_', ' ')
    return texte[:1].upper() + texte[1:]


def _nombre_fr(valeur):
    """8.5 -> « 8,5 » ; 6.0 -> « 6 » (jamais de « .0 » ni de point décimal)."""
    if isinstance(valeur, float) and valeur.is_integer():
        valeur = int(valeur)
    return str(valeur).replace('.', ',')


def _valeur_mesure(declaration, valeur):
    if isinstance(valeur, bool):
        return 'Oui' if valeur else 'Non'
    if isinstance(valeur, (list, tuple)):
        return ', '.join(_valeur_mesure(declaration, v) for v in valeur)
    if isinstance(valeur, dict):
        return ', '.join(f'{_e(k)} : {_valeur_mesure(None, v)}'
                         for k, v in valeur.items())
    if declaration and declaration.get('nature') == checklist.CHOIX:
        return _libre(_libelle_choix(declaration, valeur))
    if isinstance(valeur, (int, float)):
        return _e(_nombre_fr(valeur))
    return _libre(valeur)


def _section_mesures(visite, mesures):
    contexte = selectors.contexte_checklist(visite)
    lignes = []
    for categorie in checklist.categories(visite.gabarit, **contexte):
        valeurs = mesures.get(categorie['categorie']) or {}
        rangs = []
        for declaration in categorie.get('mesures', []):
            valeur = valeurs.get(declaration['code'])
            if valeur in (None, '', [], {}):
                continue
            rangs.append(f'<tr><td class="k">{_e(declaration["libelle"])}</td>'
                         f'<td>{_valeur_mesure(declaration, valeur)}</td></tr>')
        if rangs:
            lignes.append(f'<h3>{_e(categorie["libelle"])}</h3>'
                          f'<table>{"".join(rangs)}</table>')
    return ''.join(lignes) or '<p class="vide">Aucune mesure relevée.</p>'


def _est_portrait(src):
    """Vrai si la vignette (data URI) est plus haute que large."""
    from PIL import Image

    try:
        brut = base64.b64decode(src.split(',', 1)[1])
        with Image.open(io.BytesIO(brut)) as image:
            return image.height > image.width
    except Exception:  # noqa: BLE001 — orientation inconnue : paysage
        logger.warning('compte rendu de visite : orientation illisible, paysage supposé',
                       exc_info=True)
        return False


def _figure_photo(src, slot, media):
    """AVIS329 — une photo de la grille (3 par ligne, 2 en portrait), légendée
    par son emplacement et son heure de prise ; légende sans montant."""
    legende = _libre(slot['libelle'])
    prise = getattr(media, 'created_at', None)
    if prise:
        legende += ' · ' + timezone.localtime(prise).strftime('%d/%m/%Y %H:%M')
    classe = ' class="portrait"' if _est_portrait(src) else ''
    return (f'<figure{classe}><img src="{src}" alt="">'
            f'<figcaption>{legende}</figcaption></figure>')


def _section_photos(visite, blocs):
    # AVIS329 (T2) — UNE grille continue pour tous les emplacements (3 par
    # ligne) : une grille par emplacement sortait une photo par ligne. Chaque
    # légende garde son emplacement (``_figure_photo``).
    medias = {m.id: m for m in visite.medias.select_related('attachment')}
    figures = []
    for bloc in blocs:
        for slot in bloc.get('slots', []):
            # AVIS150 — le compte rendu montre le relevé du terrain seul.
            photos = [p for p in slot.get('photos') or []
                      if p.get('provenance') != 'client']
            for p in photos[-MAX_PHOTOS_PAR_EMPLACEMENT:]:
                if len(figures) >= MAX_PHOTOS_TOTAL:
                    break
                media = medias.get(p['id'])
                src = _image(media.attachment.file_key if media else None,
                             reduire=True,
                             annotation=media.annotation if media else None)
                if src:
                    figures.append(_figure_photo(src, slot, media))
    if not figures:
        return '<p class="vide">Aucune photo.</p>'
    return f'<div class="vignettes">{"".join(figures)}</div>'


def _suite_convenue(qualification):
    """La seule part de la qualification remise au client : la suite donnée
    au devis, en libellé lisible du vocabulaire fermé."""
    if not isinstance(qualification, dict) or not qualification.get('devis'):
        return ''
    gabarit = vocabulaire.LIBELLES['devis'].get(qualification['devis'], '')
    # AVIS35 — D-VIS-4 : aucun prix au client ; le détail libre tapé par le
    # commercial n'entre JAMAIS dans le document, seul le libellé fixe.
    texte = re.sub(r'\s*:?\s*\{details\}', '', gabarit)
    return f'<h2>Suite convenue</h2><p>{_e(texte)}</p>' if texte else ''


def _creneau(agregat):
    date = agregat.get('date_prevue')
    if not date:
        return 'Date à fixer'
    jour = '/'.join(reversed(date.split('-')))
    debut, fin = agregat.get('heure_debut'), agregat.get('fin_prevue')
    if not debut:
        return f'{jour} · sans heure'
    return f'{jour} · {debut}–{fin[11:16]}' if fin else f'{jour} · {debut}'


def html_compte_rendu(visite):
    """Le HTML complet du compte rendu (testable sans WeasyPrint)."""
    agregat = selectors.contexte_visite_terrain(visite)
    client = agregat.get('client_panel') or {}
    technicien = (agregat.get('commercial') or {}).get('nom_affiche') or '—'
    adresse = ', '.join(v for v in (client.get('adresse'), client.get('ville'))
                        if v)
    infos = [('Client', client.get('lead_nom')), ('Adresse', adresse),
             ('Date et créneau', _creneau(agregat)),
             ('Technicien', technicien)]
    tableau = ''.join(f'<tr><td class="k">{_e(k)}</td>'
                      f'<td>{_libre(v or "—")}</td></tr>' for k, v in infos)
    signature = ''
    if agregat.get('signature'):
        image = _image(visite.signature_client_key)
        signee = (timezone.localtime(visite.signee_le).strftime('%d/%m/%Y')
                  if visite.signee_le else '')
        signature = (
            '<h2>Signature du client</h2><div class="signature">'
            + (f'<img src="{image}" alt="Signature">' if image else '')
            + f'<p>{_libre(visite.signature_nom)} — le {_e(signee)}</p></div>')
    return (
        '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">'
        f'<title>Compte rendu de visite {visite.pk}</title>'
        f'<style>{_STYLE}</style></head><body>'
        + _entete(visite.company)
        + '<h1>Compte rendu de visite technique</h1>'
        + f'<table>{tableau}</table>'
        + '<h2>Photos par emplacement</h2>'
        + _section_photos(visite, agregat.get('checklist') or [])
        + '<h2>Mesures relevées</h2>'
        + _section_mesures(visite, agregat.get('mesures') or {})
        + _suite_convenue(agregat.get('qualification'))
        + signature
        + '<p class="pied">Document établi à l\'issue de la visite technique. '
          'Il ne constitue ni un devis ni une offre.</p></body></html>')


def pdf_compte_rendu(visite):
    """Les octets du PDF, par le service PDF partagé du dépôt."""
    from core.pdf import render_pdf

    return render_pdf(html=html_compte_rendu(visite), company=visite.company)
