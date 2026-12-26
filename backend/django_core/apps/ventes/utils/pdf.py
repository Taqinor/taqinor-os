"""
PDF generation pipeline:
  1. Load CompanyProfile (logo, signature, branding)
  2. Embed images as base64 data-URIs (WeasyPrint needs inline images)
  3. Render Jinja2 template → HTML string
  4. WeasyPrint HTML → PDF bytes
  5. Upload to MinIO erp-pdf bucket
  6. Update model.fichier_pdf with the stored key
"""
import base64
import logging
from io import BytesIO

from django.conf import settings
from django.template.loader import get_template
import weasyprint

from .minio_client import get_minio_client

logger = logging.getLogger(__name__)


# ── MinIO helpers ────────────────────────────────────────────────────────────

def _download(bucket, key):
    """Download bytes from MinIO. Returns None on error."""
    try:
        client = get_minio_client()
        resp = client.get_object(Bucket=bucket, Key=key)
        return resp['Body'].read()
    except Exception as exc:
        logger.warning('MinIO download failed %s/%s: %s', bucket, key, exc)
        return None


def cle_document_pdf(prefixe, company_id, reference) -> str:
    """AUD156 — LA construction de clé MinIO d'un document client, SCOPÉE
    SOCIÉTÉ. Un seul propriétaire, pour les cinq documents.

    ``Facture.Meta`` déclare ``unique_together = [('company','reference')]`` et
    la numérotation est PAR SOCIÉTÉ + période : deux sociétés produisent
    légitimement la même référence ``FAC-YYYYMM-NNNN``. Or la clé de stockage
    ne contenait que la référence pour la facture, l'avoir et la note de débit
    — deux sociétés émettant ``FAC-202609-0001`` le même mois, la seconde
    écrasait le PDF de la première et le client de A téléchargeait la facture
    du client de B. Le devis (ERR75) et le bordereau de remise avaient reçu ce
    correctif ; les trois documents de facturation jamais.

    REPLI DE LECTURE : le ``fichier_pdf`` déjà stocké sous l'ANCIENNE clé n'est
    pas touché — il reste lisible tel quel et migre vers la clé scopée à la
    première régénération (``cle_facture_pdf_a_jour`` re-rend dès que
    l'empreinte diverge).
    """
    return f'{prefixe}/{company_id}/{reference}.pdf'


def _upload_pdf(pdf_bytes, key):
    client = get_minio_client()
    client.put_object(
        Bucket=settings.MINIO_BUCKET_PDF,
        Key=key,
        Body=pdf_bytes,
        ContentType='application/pdf',
    )


def download_pdf(key):
    """Stream a PDF from MinIO. Returns bytes or raises."""
    client = get_minio_client()
    resp = client.get_object(Bucket=settings.MINIO_BUCKET_PDF, Key=key)
    return resp['Body'].read()


def figer_pdf_envoye(facture):
    """APOD69 — garde la dernière version RENDUE d'une facture sous une clé
    qu'aucun rendu ne réécrit ; rend cette clé, None sans PDF stocké. Stockage
    en panne : 409, l'appelant n'a encore rien écrit."""
    from botocore.exceptions import BotoCoreError, ClientError
    from django.utils import timezone
    from core.conflit_etat import ConflitEtat
    if not facture.fichier_pdf:
        return None
    cle = cle_document_pdf('factures', facture.company_id, (
        f'envois/{facture.reference}-{timezone.now():%Y%m%dT%H%M%S%f}'))
    try:
        _upload_pdf(download_pdf(facture.fichier_pdf), cle)
    except (BotoCoreError, ClientError) as exc:
        if getattr(exc, 'response', {}).get('Error', {}).get('Code') == 'NoSuchKey':
            return None
        raise ConflitEtat("La version envoyée au client n'a pas pu être gardée (stockage "
                          "indisponible) : rien n'est modifié. Réessayez.") from exc
    return cle


# ── Q4 — Rendu 3D de toiture (image) dans le bucket PDF ──────────────────────
# Le snapshot 3D est stocké dans le MÊME bucket que les PDF (réutilise toute
# l'infra existante : client MinIO + bucket erp-pdf), sous une clé scopée
# société pour éviter toute collision/fuite inter-tenant. La récupération se
# fait par URL pré-signée (lecture seule, expiration courte) — jamais d'accès
# public direct au bucket.

def upload_roof_image(image_bytes, key, content_type='image/png'):
    """Upload a roof-render image to the (existing) PDF bucket under `key`."""
    client = get_minio_client()
    client.put_object(
        Bucket=settings.MINIO_BUCKET_PDF,
        Key=key,
        Body=image_bytes,
        ContentType=content_type,
    )


def download_roof_image(key):
    """Stream a roof-render image from the PDF bucket. Returns bytes or raises."""
    client = get_minio_client()
    resp = client.get_object(Bucket=settings.MINIO_BUCKET_PDF, Key=key)
    return resp['Body'].read()


def roof_image_signed_url(key, expires=3600):
    """Pre-signed, read-only GET URL for a stored roof-render image (1 h).

    ACAL314 — JAMAIS pour un navigateur : l'URL porte l'hôte INTERNE du
    magasin (``MINIO_ENDPOINT`` = ``minio:9000``). Une affiche destinée à un
    navigateur passe par le proxy Django même origine
    (``services.url_fichier_toiture_devis`` / ``…_proposition``)."""
    client = get_minio_client()
    return client.generate_presigned_url(
        'get_object',
        Params={'Bucket': settings.MINIO_BUCKET_PDF, 'Key': key},
        ExpiresIn=expires,
    )


# ── Image embedding ──────────────────────────────────────────────────────────

def _trim_image_whitespace(raw_bytes):
    """QD1 — Rogne les marges transparentes/blanches autour d'un logo.

    Beaucoup de logos sont livrés dans un canevas quasi carré avec de larges
    marges : la règle CSS ``max-height`` s'applique alors au canevas entier et
    rapetisse le logo VISIBLE. On recadre donc au contenu réel (transparence
    d'abord, sinon marges blanches) avant l'embarquement, pour que la hauteur
    max s'applique au logo lui-même.

    Renvoie ``(bytes, ext)`` — l'image rognée en PNG (ext='png') si un rognage a
    eu lieu, sinon ``(raw_bytes, None)`` (image inchangée). Best-effort et
    GARDÉ : sans Pillow, ou en cas d'erreur, on renvoie l'image inchangée
    (dégradation propre, aucun crash, aucune distorsion du ratio)."""
    try:
        from io import BytesIO as _BytesIO
        from PIL import Image, ImageChops
        img = Image.open(_BytesIO(raw_bytes))
        img.load()
        has_alpha = img.mode in ('RGBA', 'LA') or (
            img.mode == 'P' and 'transparency' in img.info)
        if has_alpha:
            work = img.convert('RGBA')
            # Boîte englobante des pixels non totalement transparents.
            bbox = work.getchannel('A').getbbox()
        else:
            work = img.convert('RGB')
            # Différence avec un fond blanc → boîte du contenu non-blanc.
            bg = Image.new('RGB', work.size, (255, 255, 255))
            bbox = ImageChops.difference(work, bg).getbbox()
        if not bbox:
            return raw_bytes, None  # image vide / uniforme → ne touche à rien
        # Rognage nul (le logo occupe déjà tout le canevas) → inchangé.
        if bbox == (0, 0, work.width, work.height):
            return raw_bytes, None
        cropped = work.crop(bbox)
        out = _BytesIO()
        cropped.save(out, format='PNG')
        return out.getvalue(), 'png'
    except Exception as exc:  # noqa: BLE001 — best-effort, jamais de crash (D-ENF22-BLE001)
        logger.warning('Rognage du logo échoué (image inchangée) : %s', exc)
        return raw_bytes, None


def _to_data_uri(raw_bytes, key):
    """Convert raw image bytes to a base64 data-URI."""
    ext = key.rsplit('.', 1)[-1].lower() if '.' in key else 'png'
    mime = {
        'jpg': 'image/jpeg', 'jpeg': 'image/jpeg',
        'png': 'image/png', 'webp': 'image/webp',
    }.get(ext, 'image/png')
    b64 = base64.b64encode(raw_bytes).decode()
    return f'data:{mime};base64,{b64}'


# ── Company context ──────────────────────────────────────────────────────────

#: APAR61 — clés TEXTE de l'identité vendeur figées à l'émission d'une
#: facture (le logo est figé par sa clé MinIO, ``logo_key``).
CLES_IDENTITE_VENDEUR = (
    'entreprise_nom', 'entreprise_adresse', 'entreprise_email',
    'entreprise_telephone', 'entreprise_siret', 'entreprise_tva_intra',
    'entreprise_ice', 'entreprise_if', 'entreprise_rc', 'entreprise_patente',
    'entreprise_cnss', 'couleur_principale', 'rib', 'banque',
    'instructions_paiement', 'conditions_generales',
    # VNT39 — forme juridique et capital (phrase de la bande légale).
    'entreprise_forme_juridique', 'entreprise_capital_social',
)

#: VNT39 — clés qu'une facture ÉMISE ne lit JAMAIS du profil vivant : sans
#: instantané (facture antérieure) ou instantané sans ces clés ⇒ vides.
CLES_CAPITAL_FIGE = ('entreprise_forme_juridique', 'entreprise_capital_social')


def identite_vendeur_courante(company):
    """APAR61 — instantané JSON de l'identité vendeur du jour (sans aucun
    téléchargement MinIO : le logo est désigné par sa clé)."""
    from apps.parametres.models import CompanyProfile
    profile = CompanyProfile.lire(company=company)
    textes = _identite_textes(profile)
    instantane = {k: (textes.get(k) or '') for k in CLES_IDENTITE_VENDEUR}
    instantane['logo_key'] = profile.logo_key or ''
    instantane['signature_key'] = profile.signature_key or ''
    return instantane


def virement_de_la_facture(facture):
    """ASOC43 — ``{beneficiaire, banque, rib}`` d'une facture : identité FIGÉE à
    l'émission (APAR61, celle du PDF), sinon le profil (brouillon, avant APAR61).
    UNE définition : page publique de paiement et « Payer » du portail."""
    figee = facture.identite_vendeur if isinstance(facture.identite_vendeur, dict) else {}
    if not figee:
        from apps.parametres.selectors import company_identity
        vivant = company_identity(facture.company)
        figee = {'entreprise_nom': vivant.get('nom'), 'banque': vivant.get('banque'), 'rib': vivant.get('rib')}
    return {'beneficiaire': figee.get('entreprise_nom') or '', 'banque': figee.get('banque') or '',
            'rib': (figee.get('rib') or '').strip()}


#: Emplacement du logo des documents à en-tête CLAIR (factures, avoirs, bons,
#: procès-verbaux, reçus…), au sens du module image des devis
#: (``quote_engine.logo.CAPITALE_MM``) : « couverture » = le logo d'une
#: couverture de devis sur fond clair — mot-marque et signature de marque,
#: capitale 6 mm.
ROLE_LOGO_DOCUMENT = 'couverture'


def logo_document_html(logo_uri, alt='Logo'):
    """LE logo des devis pour un document à en-tête clair (décision de Reda du
    24/11/2026 : « use the quote logo on all other documents too ») : même
    module image que les devis (rogné au trait, détouré), même bloc et même
    taille que sur une couverture claire de devis. Rend la balise ``<img>``
    (fabriquée par le moteur : base64 de son propre PNG, ``alt`` échappé — la
    pièce ``_logo.html`` l'imprime avec ``|safe``), ou ``''`` quand l'image est
    absente ou n'est pas un raster lisible (SVG, fichier corrompu) : la pièce
    imprime alors l'image d'origine, comme avant."""
    if not logo_uri:
        return ''
    try:
        from apps.ventes.quote_engine import logo
        b64 = logo.societe_b64(logo_uri, 'clair')
        if b64:
            return logo.img_html(
                logo.pour_role(b64, ROLE_LOGO_DOCUMENT), ROLE_LOGO_DOCUMENT,
                alt=alt)
    except Exception:  # noqa: BLE001 — logo intraitable : l'image d'origine
        logger.warning('logo_document_html : logo intraitable, image '
                       "d'origine imprimée", exc_info=True)
    return ''


def _appliquer_identite_figee(ctx, identite, company=None):
    """APAR61 — le contexte de rendu reprend l'identité FIGÉE (textes + logo
    du jour de l'émission) à la place du profil vivant."""
    if not isinstance(identite, dict) or not identite:
        return ctx
    for cle in CLES_IDENTITE_VENDEUR:
        if cle in identite:
            ctx[cle] = identite[cle]
    for cle_fichier, cle_uri in (('logo_key', 'logo_uri'),
                                 ('signature_key', 'signature_uri')):
        if cle_fichier not in identite:
            continue
        cle = identite.get(cle_fichier) or ''
        if not cle:
            ctx[cle_uri] = None
            continue
        raw = _download(settings.MINIO_BUCKET_UPLOADS, cle)
        if raw and cle_uri == 'logo_uri':
            trimmed, ext = _trim_image_whitespace(raw)
            ctx[cle_uri] = _to_data_uri(trimmed, ext or cle)
        elif raw:
            ctx[cle_uri] = _to_data_uri(raw, cle)
    # Le logo figé change la balise imprimée : même traitement que le vivant.
    ctx['logo_html'] = logo_document_html(ctx.get('logo_uri'))
    return ctx


#: AMSG41 — couleur vide (CSS jamais cassé) : le défaut du MODÈLE, pas un global.
_COULEUR_DEFAUT = '#2563EB'


def _identite_textes(profile):
    """Textes d'identité vendeur du SEUL profil de la société (AMSG41,
    D-APDF : jamais de repli sur les variables globales ``ENTREPRISE_*``)."""
    return {
        'entreprise_nom': profile.nom,
        'entreprise_adresse': profile.adresse,
        'entreprise_email': profile.email,
        'entreprise_telephone': profile.telephone,
        'entreprise_siret': profile.siret,
        'entreprise_tva_intra': profile.tva_intra,
        'entreprise_ice': getattr(profile, 'ice', ''),
        'entreprise_if': getattr(profile, 'identifiant_fiscal', ''),
        'entreprise_rc': getattr(profile, 'rc', ''),
        'entreprise_patente': getattr(profile, 'patente', ''),
        'entreprise_cnss': getattr(profile, 'cnss', ''),
        'couleur_principale': profile.couleur_principale or _COULEUR_DEFAUT,
        'rib': profile.rib,
        'banque': profile.banque,
        'instructions_paiement': getattr(profile, 'instructions_paiement', ''),
        'conditions_generales': getattr(profile, 'conditions_generales', ''),
        'entreprise_forme_juridique': getattr(profile, 'forme_juridique', ''),
        'entreprise_capital_social': getattr(profile, 'capital_social', ''),
    }


def _mention_capital(context, facture):
    """VNT39 — « <raison sociale> <forme> au capital de <capital> » (phrase
    de ``quote_engine/identite.mentions_legales``, sans balise) en tête de
    la bande légale. Facture ÉMISE : forme et capital lus de l'instantané
    SEUL (absents ⇒ rien d'imprimé, jamais le capital du jour) ; brouillon :
    profil vivant."""
    from .mentions_societe import poser_mention_capital
    if facture.statut != 'brouillon':
        figee = (facture.identite_vendeur
                 if isinstance(facture.identite_vendeur, dict) else {})
        for cle in CLES_CAPITAL_FIGE:
            context[cle] = figee.get(cle) or ''
    return poser_mention_capital(context)


def _company_context(company=None):
    """Return branding variables for PDF templates."""
    from apps.parametres.models import CompanyProfile
    profile = CompanyProfile.lire(company=company)

    ctx = {
        # AMSG41 — le SEUL profil de la société, sans repli ``ENTREPRISE_*``.
        'entreprise_nom': profile.nom,
        'entreprise_adresse': profile.adresse,
        'entreprise_email': profile.email,
        'entreprise_telephone': profile.telephone,
        'entreprise_siret':     profile.siret,
        'entreprise_tva_intra': profile.tva_intra,
        # Identifiants légaux marocains (l'ICE est obligatoire sur facture).
        'entreprise_ice':       getattr(profile, 'ice', ''),
        'entreprise_if':        getattr(profile, 'identifiant_fiscal', ''),
        'entreprise_rc':        getattr(profile, 'rc', ''),
        'entreprise_patente':   getattr(profile, 'patente', ''),
        'entreprise_cnss':      getattr(profile, 'cnss', ''),
        'couleur_principale': profile.couleur_principale or _COULEUR_DEFAUT,
        'rib':    profile.rib,
        'banque': profile.banque,
        # Feature B — blocs paiement & conditions (rendus seulement si non-vides).
        'instructions_paiement': getattr(profile, 'instructions_paiement', ''),
        'conditions_generales': getattr(profile, 'conditions_generales', ''),
        # VNT39 — forme juridique et capital (bande légale de la facture).
        'entreprise_forme_juridique': getattr(profile, 'forme_juridique', ''),
        'entreprise_capital_social': getattr(profile, 'capital_social', ''),
        'logo_uri':      None,
        'signature_uri': None,
    }

    if profile.logo_key:
        raw = _download(settings.MINIO_BUCKET_UPLOADS, profile.logo_key)
        if raw:
            # QD1 — rogne d'abord les marges pour que la hauteur max CSS
            # s'applique au logo lui-même, pas à un canevas à larges marges.
            trimmed, ext = _trim_image_whitespace(raw)
            ctx['logo_uri'] = _to_data_uri(
                trimmed, ext or profile.logo_key)

    if profile.signature_key:
        raw = _download(
            settings.MINIO_BUCKET_UPLOADS, profile.signature_key
        )
        if raw:
            ctx['signature_uri'] = _to_data_uri(
                raw, profile.signature_key
            )

    # LE logo des devis, prêt pour la pièce ``_logo.html`` des gabarits.
    ctx['logo_html'] = logo_document_html(ctx['logo_uri'])
    return ctx


# ── Core render/convert ──────────────────────────────────────────────────────

def _render_html(template_name, context):
    template = get_template(template_name)
    return template.render(context)


def _html_to_pdf(html_string):
    buf = BytesIO()
    weasyprint.HTML(string=html_string).write_pdf(buf)
    buf.seek(0)
    return buf.read()


# ── Public API ───────────────────────────────────────────────────────────────

def generate_devis_pdf(devis_id):
    """Generate, upload and persist PDF for a Devis. Returns MinIO key."""
    from apps.ventes.models import Devis
    devis = (
        Devis.objects
        .select_related('client', 'created_by', 'company')
        .prefetch_related('lignes__produit')
        .get(pk=devis_id)
    )

    context = _company_context(company=devis.company)
    context['devis'] = devis

    html = _render_html('devis.html', context)
    pdf_bytes = _html_to_pdf(html)

    # ERR75 — company-scope the legacy fallback key so two tenants sharing a
    # reference (per-company/month numbering) can never collide on the same
    # MinIO object. Mirrors the premium path (builder._pdf_key).
    # AUD156 — même construction que les quatre autres documents.
    key = cle_document_pdf('devis', devis.company_id, devis.reference)
    _upload_pdf(pdf_bytes, key)

    devis.fichier_pdf = key
    devis.save(update_fields=['fichier_pdf'])

    logger.info('PDF devis généré : %s', key)
    return key


def _emettre_document_produit(source, company, pdf_bytes, reference, *,
                              date=None, client=None, uploaded_by=None):
    """WIR165 + ADOC74 — émet ``core.events.document_produit`` après le
    stockage d'un PDF de facturation (facture, avoir, note de débit,
    bordereau de remise).

    Best-effort : sans ``RoutageDocumentaire`` configuré pour ``source``, le
    receveur ged (apps/ged/receivers.py) est un no-op strict — la génération
    de PDF est INCHANGÉE tant qu'un admin n'a rien réglé ; une exception est
    journalisée, jamais propagée (le PDF est déjà stocké). ``ventes``
    n'importe jamais ``apps.ged`` (frontière cross-app) : l'événement est le
    seul canal. Idempotent par source+reference (router_document_module) ;
    un rendu au contenu différent devient une nouvelle version (ADOC61).
    """
    try:
        from django.core.files.base import ContentFile

        from core.events import document_produit

        filename = f'{reference}.pdf'
        reponses = document_produit.send(
            sender=None, source=source, company=company,
            file=ContentFile(pdf_bytes, name=filename),
            filename=filename, reference=reference,
            contexte={
                'annee': date.year if date else '',
                'reference': reference,
                'client': getattr(client, 'nom', '') or '',
                # APOD81 : un numéro repris pour un autre client ouvre un
                # nouveau document GED. Un bordereau n'a pas de client.
                **({'client_id': client.pk} if client else {}),
            },
            uploaded_by=uploaded_by)
        return any(r is not None for _recepteur, r in reponses)  # ACEL92 : vrai = routé
    except Exception:  # noqa: BLE001 — émission best-effort (D-ENF22-BLE001)
        logger.exception(
            'document_produit (%s) — échec émission pour %s', source, reference)


def generate_facture_pdf(facture_id):
    """Generate, upload and persist PDF for a Facture. Returns MinIO key."""
    from apps.ventes.models import Facture
    facture = (
        Facture.objects
        .select_related('client', 'created_by', 'bon_commande', 'company')
        .prefetch_related('lignes__produit')
        .get(pk=facture_id)
    )

    context = _company_context(company=facture.company)
    # APAR61 — une facture ÉMISE se rend depuis son identité vendeur FIGÉE
    # (repli documenté : sans instantané, le profil vivant comme avant).
    _appliquer_identite_figee(
        context, getattr(facture, 'identite_vendeur', None))
    _mention_capital(context, facture)
    context['facture'] = facture
    # AARG27 — l'acheteur FIGÉ à l'émission (repli : le client vivant).
    from apps.ventes.domain.instantanes_facture import acheteur_de_la_facture
    acheteur = acheteur_de_la_facture(facture)
    context['acheteur'] = acheteur
    # AFAC56 — ICE/IF/RC du client imprimés selon la règle B2B du modèle.
    context['client_est_pro'] = Facture._client_est_pro(acheteur)
    # XFAC19 — QR paiement/vérification (PDF facture LEGACY uniquement, jamais
    # le moteur devis premium). Ajout silencieux : None → footer inchangé.
    try:
        from apps.ventes.services import qr_svg_for_facture_pdf
        context['facture_qr_svg'] = qr_svg_for_facture_pdf(facture)
    except Exception as exc:  # noqa: BLE001 — best-effort, jamais de crash PDF (D-ENF22-BLE001)
        logger.warning('QR facture %s indisponible : %s', facture_id, exc)
        context['facture_qr_svg'] = None

    # XSAL13 — rendu arabe RTL quand Client.langue_document == 'ar'. Défaut
    # FR octet-identique : langue absente/non-AR → 'fr', gabarit inchangé.
    # NTI18N4 — `company=` ajoute le repli société (NTI18N34, pas encore
    # construit) à la chaîne de résolution : sans effet tant que ce champ
    # n'existe pas, prêt dès qu'il arrivera.
    from .libelles_ar import document_langue, libelle, arabic_font_face_css
    langue = (getattr(acheteur, 'langue', None)
              or document_langue(facture.client, company=facture.company))
    # APDF31 — une langue sans dictionnaire (« en ») rend le FRANÇAIS avec
    # une mention de repli imprimée (jamais silencieux).
    from .libelles_ar import mention_repli
    rendue = langue if langue in ('fr', 'ar') else 'fr'
    context['mention_repli'] = mention_repli(langue, rendue)
    langue = rendue
    context['langue_document'] = langue
    context['L'] = lambda cle: libelle(cle, langue)
    context['arabic_font_face_css'] = arabic_font_face_css() if langue == 'ar' else ''
    # Fondateur 05/10/2026 — bloc « Déjà payé / Reste à payer » après le
    # Total TTC. None (aucun règlement) → rien d'imprimé, PDF inchangé.
    context['reglements'] = reglements_facture_pdf(facture)
    # Groupe VNT — la vente sur la facture (objet, garanties, situation,
    # prochaines échéances) ; clés absentes = blocs omis (gabarit inchangé).
    context.update(contexte_vente_facture(facture, langue))

    html = _render_html('facture.html', context)
    pdf_bytes = _html_to_pdf(html)

    # AUD156 — clé SCOPÉE SOCIÉTÉ (collision/fuite inter-tenant).
    key = cle_document_pdf('factures', facture.company_id, facture.reference)
    _upload_pdf(pdf_bytes, key)

    # PVFRESH (fondateur, 19/08/2026) — on persiste EN MÊME TEMPS l'empreinte
    # des données rendues : la clé ci-dessus est DÉTERMINISTE (dérivée de la
    # seule référence), elle ne dit donc rien de la fraîcheur du fichier ;
    # cette empreinte, si (``cle_facture_pdf_a_jour`` la relit). Miroir de
    # ``Devis.pdf_render_meta`` — n'écrit que ce qui a réellement changé.
    champs = []
    if facture.fichier_pdf != key:
        facture.fichier_pdf = key
        champs.append('fichier_pdf')
    ancien = facture.pdf_render_meta if isinstance(facture.pdf_render_meta, dict) else {}
    empreinte = empreinte_donnees_facture_pdf(facture)
    # ACEL70 (C-ACEL-037) — la GED ne reçoit le PDF que si les DONNÉES ont
    # changé (le gabarit imprime l'heure : les octets changent à chaque rendu).
    # ACEL92 — « changé » = depuis le dernier ROUTAGE RÉUSSI (``ged``) : un échec se reprend.
    if ancien.get('empreinte') != empreinte:
        facture.pdf_render_meta = {**ancien, 'empreinte': empreinte}
        champs.append('pdf_render_meta')
    if champs:
        facture.save(update_fields=champs)

    logger.info('PDF facture généré : %s', key)

    # WIR165 — premier émetteur RÉEL de core.events.document_produit (ZGED6).
    # ADOC74 — l'émission est factorisée dans ``_emettre_document_produit``
    # (helper unique des quatre générateurs facture/avoir/note de débit/
    # bordereau de remise). VNT34 — réservé aux factures à référence
    # LÉGALE : un brouillon (« BROUILLON-<id> », sans valeur comptable)
    # n'est jamais archivé en GED.
    from core.numbering import est_reference_provisoire
    if (ancien.get('ged') != empreinte and facture.statut != Facture.Statut.BROUILLON
            and not est_reference_provisoire(facture.reference)):
        if _emettre_document_produit(
                'ventes_facture', facture.company, pdf_bytes, facture.reference,
                date=facture.date_emission,
                client=facture.client,
                uploaded_by=facture.created_by):
            facture.pdf_render_meta = {**facture.pdf_render_meta, 'ged': empreinte}
            facture.save(update_fields=['pdf_render_meta'])

    return key


def reglements_facture_pdf(facture):
    """Bloc « Déjà payé » du PDF facture client (fondateur, 05/10/2026).

    Une ligne par règlement qui RÉDUIT le reste à payer, exactement les termes
    de ``Facture.montant_du`` : paiements directs non rejetés (+ leur escompte
    XFAC12), avances ventilées (XFAC1) dont le paiement source n'est pas
    rejeté, avoirs actifs et retenues à la source subies (XFAC4). « Reste à
    payer » = ``facture.montant_du`` (la propriété canonique, jamais recalculée
    ici). Aucun règlement → ``None`` (le gabarit n'imprime rien : PDF
    strictement inchangé).

    Renvoie ``{lignes: [{date, mode, reference, montant}], total_deja_paye,
    reste_a_payer, soldee}`` — montants en ``Decimal``, date en jj/mm/aaaa.
    """
    from decimal import Decimal

    from apps.ventes.models import Paiement

    def _date(d):
        return d.strftime('%d/%m/%Y') if d else ''

    lignes = []
    for p in sorted(facture.paiements.all(),
                    key=lambda p: (p.date_paiement, p.id)):
        if p.statut in Paiement.STATUTS_NON_COMPTES:
            continue
        lignes.append({
            'date': _date(p.date_paiement), 'mode': p.get_mode_display(),
            'reference': p.reference or '',
            'montant': Decimal(str(p.montant))})
        if p.escompte_montant:
            lignes.append({
                'date': _date(p.date_paiement),
                'mode': 'Escompte pour règlement anticipé', 'reference': '',
                'montant': Decimal(str(p.escompte_montant))})
    for a in sorted(facture.affectations_paiement.select_related('paiement'),
                    key=lambda a: a.id):
        source = a.paiement
        if source is None or source.statut in Paiement.STATUTS_NON_COMPTES:
            continue
        lignes.append({
            'date': _date(source.date_paiement),
            'mode': f'{source.get_mode_display()} (avance)',
            'reference': source.reference or '',
            'montant': Decimal(str(a.montant))})
    for av in sorted(facture.avoirs.all(), key=lambda av: av.id):
        if av.statut == 'annulee':
            continue
        lignes.append({
            'date': _date(av.date_emission), 'mode': 'Avoir',
            'reference': av.reference or '',
            'montant': Decimal(str(av.total_ttc))})
    for r in sorted(facture.retenues_subies.all(), key=lambda r: r.id):
        if r.annulee:  # AARG35
            continue
        lignes.append({
            'date': _date(getattr(r, 'attestation_date', None)),
            'mode': f'Retenue à la source ({r.get_type_retenue_display()})',
            'reference': '', 'montant': Decimal(str(r.montant))})
    # AFAC31 (C-AFAC-031) — les deux termes de `decomposition_du` que le
    # bloc taisait : une note de débit AUGMENTE ce qui est dû (ligne
    # « Note de débit +x »), un abandon de créance (arrondi espèces compris)
    # le réduit (« Abandon de créance −x ») — le reste se recalcule à la main.
    notes_debit = [
        {'date': _date(nd.date_emission), 'reference': nd.reference or '',
         'montant': Decimal(str(nd.total_ttc))}
        for nd in sorted(facture.notes_debit.all(), key=lambda nd: nd.id)
        if nd.statut == 'emise']
    abandon = None
    if facture.abandon_montant and facture.abandon_montant > 0:
        abandon = {
            'libelle': ('Arrondi espèces'
                        if facture.abandon_motif == 'arrondi_caisse'
                        else 'Abandon de créance'),
            'montant': Decimal(str(facture.abandon_montant))}
    if not lignes and not notes_debit and abandon is None:
        return None
    total = sum((li['montant'] for li in lignes), Decimal('0'))
    reste = Decimal(str(facture.montant_du))
    return {
        'lignes': lignes,
        'notes_debit': notes_debit,
        'abandon': abandon,
        'total_deja_paye': total,
        'reste_a_payer': reste,
        'soldee': reste <= 0,
    }


# ── Groupe VNT — la vente sur la facture (« facture qui fait confiance ») ──

def _est_tranche_de_vente(facture):
    """Une facture de TRANCHE rattachée à un devis : aucune ligne (une
    facture complète montre déjà son matériel)."""
    return bool(facture.devis_id) and not list(facture.lignes.all())


def objet_vente_pdf(facture):
    """VNT35 — bloc « Objet de la vente » d'une facture de tranche : l'
    instantané figé à l'émission (``Facture.objet_vente``) pour une facture
    émise, sinon (brouillon, émise antérieure sans instantané) la vente
    VIVANTE (version qui fait foi). ``None`` sans devis ou avec lignes."""
    if not _est_tranche_de_vente(facture):
        return None
    if facture.statut != 'brouillon' and facture.objet_vente:
        return facture.objet_vente
    from apps.ventes.domain.instantanes_facture import (
        devis_de_la_vente, objet_vente_du_devis)
    return objet_vente_du_devis(devis_de_la_vente(facture.devis))


def garanties_pdf(facture, langue='fr'):
    """VNT38 — tableau « Garanties » de toute facture rattachée à un devis :
    l'instantané figé à l'émission pour une émise, sinon (brouillon, émise
    antérieure sans instantané) les garanties VIVANTES du catalogue.
    ``[]`` (tableau omis) sans devis ou sans garantie connue."""
    if not facture.devis_id:
        return []
    if facture.statut != 'brouillon' and facture.garanties is not None:
        return facture.garanties
    from apps.ventes.domain.instantanes_facture import (
        devis_de_la_vente, garanties_du_devis)
    return garanties_du_devis(devis_de_la_vente(facture.devis), langue)


def _libelle_tranche_facture(facture, tete):
    """Libellé de l'échéancier de la tranche de ``facture`` (sa clé), sinon
    le type de facture — jamais lu du libellé de la facture."""
    from apps.ventes.utils.echeancier import (
        cles_tranches, tranches_normalisees)
    tranches = tranches_normalisees(tete)
    libelles = dict(zip(cles_tranches(tranches),
                        (t['libelle'] for t in tranches)))
    return (libelles.get(facture.cle_tranche)
            or facture.get_type_facture_display())


def part_vente_pdf(facture, tete, etat):
    """VNT36 — la part de la vente portée par une facture de tranche,
    CALCULÉE au rendu (jamais lue du libellé ni de ``Facture.pourcentage``) :
    ``{libelle, ttc, pourcentage, prix_convenu, derniere}``. ``derniere`` =
    cette facture ferme la vente (rien ne reste à facturer et c'est la plus
    récente facture vivante) ⇒ « reste de la vente »."""
    from decimal import Decimal

    from core.money import quantize_mad
    if not _est_tranche_de_vente(facture):
        return None
    prix = Decimal(etat['prix_convenu_ttc'])
    ttc = quantize_mad(facture.total_ttc or 0)
    vivantes = [f['id'] for f in etat['factures']
                if f['statut'] != 'annulee']
    derniere = bool(Decimal(etat['reste_a_facturer_ttc']) <= 0 and vivantes
                    and facture.pk == max(vivantes))
    pct = quantize_mad(ttc / prix * 100) if prix > 0 else Decimal('0.00')
    return {'libelle': _libelle_tranche_facture(facture, tete),
            'ttc': f'{ttc:.2f}', 'pourcentage': f'{pct:.2f}',
            'prix_convenu': etat['prix_convenu_ttc'], 'derniere': derniere}


#: VNT40 — statuts d'une facture ÉMISE (un brouillon n'est jamais facturé).
STATUTS_EMIS_VENTE = ('emise', 'payee', 'en_retard')
_CLES_FACTURE_SITUATION = ('id', 'reference', 'date_emission', 'nature',
                           'total_ttc', 'montant_paye', 'statut')


def situation_vente_pdf(tete, etat):
    """VNT40 — « Situation de la vente » : sous-ensemble ÉMIS de
    ``etat_vente`` (mêmes noms que le bloc ``vente`` de ``vente_etat.json``,
    contrat ``facture_situation_vente.json``), VIVANT (un état de paiement,
    comme « Déjà payé »). Chaque facture émise porte aussi ``reste_du_ttc``
    (TTC − payé, texte) pour la ligne « payée ou reste »."""
    from decimal import Decimal
    factures = []
    for f in etat['factures']:
        if f['statut'] not in STATUTS_EMIS_VENTE:
            continue
        ligne = {cle: f[cle] for cle in _CLES_FACTURE_SITUATION}
        reste = Decimal(f['total_ttc']) - Decimal(f['montant_paye'])
        ligne['reste_du_ttc'] = f'{max(reste, Decimal("0")):.2f}'
        factures.append(ligne)
    return {
        'devis_reference': tete.reference,
        **{cle: etat[cle] for cle in (
            'prix_convenu_ttc', 'emis_ttc', 'paye_ttc', 'reste_a_payer_ttc',
            'reste_a_facturer_ttc')},
        'factures': factures,
    }


def prochaines_echeances_pdf(part, etat):
    """VNT41 (D-VNT-6) — « Prochaines échéances » d'une facture de tranche
    NON dernière : les tranches encore à facturer de la vente, libellé de
    l'échéancier du devis qui fait foi et TTC projeté par le plan
    (``etat_vente.prochaines_echeances`` ← ``tranches_a_venir``, la formule
    de ``next_tranche``) — jamais une date ni un événement inventés. ``[]``
    (bloc omis) sur la dernière tranche, une facture complète ou quand rien
    ne reste."""
    if not part or part['derniere']:
        return []
    return list(etat['prochaines_echeances'])


def remise_negociee_pdf(facture):
    """VNT71 — vrai quand la remise globale de ``facture`` est celle d'un
    AVENANT négocié : son devis remplace une vente déjà acceptée
    (``selectors.predecesseur_accepte``, VNT51). La chaîne des totaux imprime
    alors « Remise négociée » (montant seul) ; faux sans devis, sans remise
    globale (aucune requête) ou pour une première vente."""
    if not facture.devis_id or not (facture.remise_globale or 0) > 0:
        return False
    from apps.ventes.selectors import predecesseur_accepte
    return predecesseur_accepte(facture.devis) is not None


def contexte_vente_facture(facture, langue='fr'):
    """Les blocs de la vente du PDF facture (dict à fusionner dans le
    contexte du gabarit) ; une facture sans devis n'en porte aucun. L'état
    de la vente est lu UNE fois (``vente_facturation.etat_vente`` sur la
    version qui fait foi)."""
    if not facture.devis_id:
        return {}
    from apps.ventes.domain.instantanes_facture import devis_de_la_vente
    from apps.ventes.vente_facturation import etat_vente
    tete = devis_de_la_vente(facture.devis)
    etat = etat_vente(tete)
    part = part_vente_pdf(facture, tete, etat)
    return {'objet_vente': objet_vente_pdf(facture),
            'part_vente': part,
            'prochaines_echeances': prochaines_echeances_pdf(part, etat),
            'garanties_vente': garanties_pdf(facture, langue),
            'situation_vente': situation_vente_pdf(tete, etat),
            # VNT71 — clé posée seulement si vraie : empreinte PVFRESH d'une
            # facture qui n'est pas d'avenant inchangée.
            **({'remise_negociee': True}
               if remise_negociee_pdf(facture) else {})}


def _facture_render_data(facture) -> dict:
    """Données qui déterminent le RENDU du PDF facture — miroir, réduit au
    moteur LÉGATAIRE de la facture (règle #4), de ce que ``build_quote_data``
    fait pour les devis (PVFRESH). Deux appels rendent la MÊME empreinte si et
    seulement si rien de ce qui compte pour le PDF n'a changé.

    Lignes triées par ``id`` (pas d'``ordering`` déclaré sur ``LigneFacture``)
    pour une empreinte stable quel que soit le chemin d'appel (queryset
    prefetché depuis ``generate_facture_pdf``, ou requête fraîche depuis
    ``cle_facture_pdf_a_jour``)."""
    lignes = sorted(facture.lignes.all(), key=lambda li: li.id)
    return {
        'reference': facture.reference,
        'statut': facture.statut,
        'client_id': facture.client_id,
        'type_facture': facture.type_facture,
        'pourcentage': (str(facture.pourcentage)
                        if facture.pourcentage is not None else None),
        'libelle': facture.libelle,
        'montant_ht': (str(facture.montant_ht)
                       if facture.montant_ht is not None else None),
        'montant_tva': (str(facture.montant_tva)
                        if facture.montant_tva is not None else None),
        'montant_ttc': (str(facture.montant_ttc)
                        if facture.montant_ttc is not None else None),
        'taux_tva': str(facture.taux_tva),
        'remise_globale': str(facture.remise_globale),
        'date_emission': (str(facture.date_emission)
                          if facture.date_emission else None),
        'date_echeance': (str(facture.date_echeance)
                          if facture.date_echeance else None),
        'date_livraison': (str(facture.date_livraison)
                           if facture.date_livraison else None),
        'conditions_paiement': facture.conditions_paiement,
        'note': facture.note,
        'devise': facture.devise,
        'taux_change': str(facture.taux_change),
        'lignes': [
            {
                'id': li.id,
                'produit_id': li.produit_id,
                'designation': li.designation,
                'quantite': str(li.quantite),
                'prix_unitaire': str(li.prix_unitaire),
                'remise': str(li.remise),
                'taux_tva': (str(li.taux_tva)
                             if li.taux_tva is not None else None),
            }
            for li in lignes
        ],
        # Fondateur 05/10/2026 — le PDF imprime désormais les règlements et le
        # reste à payer : un nouvel encaissement doit donc re-rendre le PDF
        # (sinon le fichier servi afficherait un « Reste à payer » périmé).
        'reglements': _reglements_empreinte(facture),
        # APAR61 — l'identité vendeur figée entre dans l'empreinte (clé posée
        # seulement si présente : empreinte d'hier inchangée sans instantané).
        **({'identite_vendeur': facture.identite_vendeur}
           if getattr(facture, 'identite_vendeur', None) else {}),
        # AARG27 — idem pour l'identité acheteur figée.
        **({'identite_acheteur': facture.identite_acheteur}
           if getattr(facture, 'identite_acheteur', None) else {}),
        # VNT42 — blocs de la vente et filigrane (clés posées seulement si
        # présentes : empreinte d'une facture émise sans devis inchangée).
        **_vente_empreinte(facture),
    }


def _vente_empreinte(facture):
    """VNT42 — ce que les blocs de la vente impriment entre dans l'empreinte
    PVFRESH : un paiement sur une facture SŒUR (situation) ou le passage
    brouillon → émise re-rend ; une révision de la tête ou une garantie
    changée ne re-rend une ÉMISE que si son rendu change (instantanés
    ``objet_vente``/``garanties`` figés), un brouillon toujours (vivant)."""
    blocs = {}
    if facture.statut == 'brouillon':
        blocs['filigrane'] = True
    if facture.devis_id:
        from apps.ventes.domain.instantanes_facture import (
            langue_de_la_facture)
        blocs['vente'] = contexte_vente_facture(
            facture, langue_de_la_facture(facture))
    return blocs


def _reglements_empreinte(facture):
    """Forme sérialisable (textes) du bloc « Déjà payé » pour l'empreinte."""
    bloc = reglements_facture_pdf(facture)
    if bloc is None:
        return None
    return {
        'lignes': [
            {'date': li['date'], 'mode': li['mode'],
             'reference': li['reference'], 'montant': str(li['montant'])}
            for li in bloc['lignes']],
        'total_deja_paye': str(bloc['total_deja_paye']),
        'reste_a_payer': str(bloc['reste_a_payer']),
        # AFAC31 — clés posées seulement si présentes : l'empreinte d'une
        # facture sans note de débit ni abandon reste inchangée.
        **({'notes_debit': [
            {'reference': nd['reference'], 'montant': str(nd['montant'])}
            for nd in bloc['notes_debit']]} if bloc['notes_debit'] else {}),
        **({'abandon': {'libelle': bloc['abandon']['libelle'],
                        'montant': str(bloc['abandon']['montant'])}}
           if bloc['abandon'] else {}),
    }


def empreinte_donnees_facture_pdf(facture) -> str | None:
    """Empreinte stable des données de rendu d'une facture — RÉUTILISE le
    mécanisme QX8/PVFRESH (``quote_engine.empreinte_donnees_pdf``, la MÊME
    fonction qui empreint les données devis), jamais une seconde
    implémentation de hachage. ``None`` sur donnée non sérialisable →
    l'appelant re-rend (jamais un fichier servi à l'aveugle)."""
    from apps.ventes.quote_engine import empreinte_donnees_pdf

    return empreinte_donnees_pdf(_facture_render_data(facture))


def cle_facture_pdf_a_jour(facture) -> str:
    """Clé MinIO d'un PDF facture dont on GARANTIT qu'il correspond aux
    données du jour.

    PVFRESH — même contrat que ``quote_engine.cle_pdf_a_jour`` côté devis,
    appliqué au moteur LÉGATAIRE de la facture (règle #4 : les factures
    gardent leur PDF séparé — ceci ne les fait PAS passer par le moteur
    devis, seule la petite fonction d'empreinte générique est réutilisée) :

    * empreinte stockée == empreinte courante → renvoie ``facture.fichier_pdf``
      tel quel (aucun re-rendu) ;
    * différentes, absentes, ou fichier jamais rendu → RE-REND
      (``generate_facture_pdf``, qui persiste clé + empreinte), renvoie la
      clé fraîche.

    Document figé ? — la Facture n'a PAS d'équivalent de la signature Devis
    (loi 43-20, instantané juridique toujours figé). Son seul verrou est
    XFAC24 (``CompanyProfile.factures_immuables``, opt-in, défaut OFF) : une
    fois la facture ÉMISE, les champs FINANCIERS deviennent en lecture seule
    à la fois sur la facture elle-même (``FactureViewSet.perform_update``,
    ``FACTURE_CHAMPS_FINANCIERS``) et sur ses LIGNES
    (``LigneFactureViewSet._check_immuable`` — créer/modifier/supprimer une
    ligne est refusé) — les données que cette empreinte lit ne peuvent alors
    plus changer, donc l'empreinte ne change plus non plus : la fraîcheur se
    stabilise d'elle-même après émission, sans logique de gel séparée à
    maintenir ici. Sans ce réglage (comportement par défaut), une facture
    émise reste modifiable comme aujourd'hui et se re-rend comme n'importe
    quel document actif — c'est le comportement voulu.
    """
    meta = facture.pdf_render_meta if isinstance(
        facture.pdf_render_meta, dict) else {}
    empreinte_stockee = meta.get('empreinte')
    if facture.fichier_pdf and empreinte_stockee:
        try:
            attendue = empreinte_donnees_facture_pdf(facture)
        except Exception:  # noqa: BLE001 — une facture illisible se re-rend (D-ENF22-BLE001)
            logger.warning("pdf.cle_facture_pdf_a_jour : erreur ignorée (mode dégradé)", exc_info=True)
            attendue = None
        if attendue and attendue == empreinte_stockee:
            return facture.fichier_pdf
    return generate_facture_pdf(facture.pk)


def _contexte_langue(context, client, company, *, traduit):
    """APDF31 (C-APDF-018, D-APDF-3 a) — pose ``langue_document``, ``L``,
    ``arabic_font_face_css`` et ``mention_repli`` d'un document client.

    ``traduit`` : le document a un dictionnaire arabe (facture, avoir, note
    de débit, reçu, lettre de relance). Sinon (bon de commande, pro-forma)
    ou pour une langue sans dictionnaire (« en ») : rendu FRANÇAIS et
    mention de repli imprimée. Client français : contexte français,
    ``mention_repli`` vide (rendu inchangé)."""
    from .libelles_ar import (
        arabic_font_face_css, document_langue, libelle, mention_repli,
    )
    try:
        demandee = document_langue(client, company=company) or 'fr'
    except Exception:  # noqa: BLE001 — jamais de crash PDF sur la langue (D-ENF22-BLE001)
        logger.warning("pdf._contexte_langue : erreur ignorée (mode dégradé)", exc_info=True)
        demandee = 'fr'
    rendue = 'ar' if (traduit and demandee == 'ar') else 'fr'
    context['langue_document'] = rendue
    context['L'] = lambda cle: libelle(cle, rendue)
    context['arabic_font_face_css'] = (
        arabic_font_face_css() if rendue == 'ar' else '')
    context['mention_repli'] = mention_repli(demandee, rendue)
    return rendue


def generate_avoir_pdf(avoir_id):
    """Generate, upload and persist PDF for an Avoir. Returns MinIO key.

    Réutilise le STYLE facture (templates/pdf/avoir.html en est une copie
    relabellée « AVOIR »), aucune refonte visuelle."""
    from apps.ventes.models import Avoir
    avoir = (
        Avoir.objects
        .select_related('client', 'created_by', 'company', 'facture')
        .prefetch_related('lignes__produit')
        .get(pk=avoir_id)
    )

    context = _company_context(company=avoir.company)
    context['avoir'] = avoir
    # ASUP57 — l'acheteur FIGÉ de la facture d'origine (repli : client vivant).
    from apps.ventes.domain.instantanes_facture import acheteur_de_la_facture
    context['acheteur'] = acheteur_de_la_facture(avoir.facture)
    _contexte_langue(context, avoir.client, avoir.company, traduit=True)

    html = _render_html('avoir.html', context)
    pdf_bytes = _html_to_pdf(html)

    # AUD156 — clé SCOPÉE SOCIÉTÉ (collision/fuite inter-tenant).
    key = cle_document_pdf('avoirs', avoir.company_id, avoir.reference)
    _upload_pdf(pdf_bytes, key)

    avoir.fichier_pdf = key
    avoir.save(update_fields=['fichier_pdf'])

    logger.info('PDF avoir généré : %s', key)
    # ADOC74 — archivage GED (best-effort, no-op sans routage).
    _emettre_document_produit(
        'ventes_avoir', avoir.company, pdf_bytes, avoir.reference,
        date=avoir.date_emission,
        client=avoir.client,
        uploaded_by=avoir.created_by)
    return key


def generate_note_debit_pdf(note_debit_id):
    """ZFAC4 — generate, upload and persist PDF for a NoteDebit. Returns MinIO
    key. Layout legacy facture (templates/pdf/note_debit.html, copie
    relabellée de avoir.html), aucune refonte visuelle."""
    from apps.ventes.models import NoteDebit
    note_debit = (
        NoteDebit.objects
        .select_related('client', 'created_by', 'company', 'facture')
        .prefetch_related('lignes__produit')
        .get(pk=note_debit_id)
    )

    context = _company_context(company=note_debit.company)
    context['note_debit'] = note_debit
    # ASUP57 — l'acheteur FIGÉ de la facture d'origine (repli : client vivant).
    from apps.ventes.domain.instantanes_facture import acheteur_de_la_facture
    context['acheteur'] = acheteur_de_la_facture(note_debit.facture)
    _contexte_langue(context, note_debit.client, note_debit.company,
                     traduit=True)

    html = _render_html('note_debit.html', context)
    pdf_bytes = _html_to_pdf(html)

    # AUD156 — clé SCOPÉE SOCIÉTÉ (collision/fuite inter-tenant).
    key = cle_document_pdf(
        'notes-debit', note_debit.company_id, note_debit.reference)
    _upload_pdf(pdf_bytes, key)

    note_debit.fichier_pdf = key
    note_debit.save(update_fields=['fichier_pdf'])

    logger.info('PDF note de débit généré : %s', key)
    # ADOC74 — archivage GED (best-effort, no-op sans routage).
    _emettre_document_produit(
        'ventes_note_debit', note_debit.company, pdf_bytes,
        note_debit.reference, date=note_debit.date_emission,
        client=note_debit.client,
        uploaded_by=note_debit.created_by)
    return key


def generate_bon_commande_pdf(bc_id):
    """ZSAL8 — PDF imprimable du bon de commande CLIENT (rendu à la volée,
    non stocké — layout maison LEGACY, PAS le moteur devis premium, réservé
    au devis client par la règle #4). Identité société (ICE/IF/RC),
    lignes de l'option retenue du devis d'origine (jamais ``prix_achat``),
    chaîne Sous-total → Remise → HT → TVA → TTC, statut de livraison."""
    from decimal import Decimal

    from apps.ventes.models import BonCommande
    from apps.ventes.utils.options import option_lines, option_totaux

    bc = (
        BonCommande.objects
        .select_related('client', 'devis', 'company')
        .get(pk=bc_id)
    )

    context = _company_context(company=bc.company)
    context['bc'] = bc
    if bc.devis:
        context['lignes'] = option_lines(bc.devis)
        totaux = option_totaux(bc.devis)
        # QX1 — ``option_totaux`` renvoie désormais les totaux NETS (remise
        # globale déjà appliquée), plus le brut/remise pour l'affichage. Le
        # template reçoit le brut (Sous-total HT) + la remise (delta) + les
        # valeurs nettes (HT net, TVA sur net, TTC) : plus de double
        # soustraction, plus de sur-facturation.
        context['total_ht_brut'] = totaux.get('ht_brut', totaux['ht'])
        context['total_ht'] = totaux['ht']          # HT NET (après remise)
        context['total_tva'] = totaux['tva']         # TVA sur le HT net
        context['total_ttc'] = totaux['ttc']         # TTC net
        context['remise_montant'] = totaux.get('remise', Decimal('0'))
        # ARRONDI-100 — la baisse au palier de 100 MAD inférieur.
        context['arrondi_montant'] = totaux.get('arrondi', Decimal('0'))
        context['remise_globale'] = bc.devis.remise_globale or Decimal('0')
        # ERR-QAC-MULTIVILLA-TOTAL-XN — totaux ×N, lignes d'une villa : le
        # gabarit l'annonce pour que le document s'additionne.
        from apps.ventes.selectors import nombre_proprietes
        context['nombre_proprietes'] = nombre_proprietes(bc.devis)
    else:
        context['lignes'] = []
        context['total_ht_brut'] = Decimal('0')
        context['total_ht'] = Decimal('0')
        context['total_tva'] = Decimal('0')
        context['total_ttc'] = Decimal('0')
        context['remise_montant'] = Decimal('0')
        context['remise_globale'] = Decimal('0')

    _contexte_langue(context, bc.client, bc.company, traduit=False)
    html = _render_html('bon_commande.html', context)
    return _html_to_pdf(html)


def generate_releve_pdf(client, releve_data):
    """Relevé de compte client (style maison) — rendu à la volée, non stocké."""
    context = _company_context(company=client.company)
    context['releve'] = releve_data
    _contexte_langue(context, client, client.company, traduit=False)
    html = _render_html('releve.html', context)
    return _html_to_pdf(html)


def generate_lettre_relance_pdf(facture, niveau, message):
    """Lettre de relance pour une facture en retard (style maison).

    AUD130 — le gabarit rendait `{{ message }}` tel quel, donc le `{reference}`
    des niveaux semés s'imprimait littéralement sur un document de recouvrement
    remis au client. Le rendu passe désormais par l'unique fonction partagée
    avec `send_relance_email` : c'est le SEUL endroit où `{…}` est substitué.
    """
    from apps.ventes.recouvrement import rendre_message_relance

    context = _company_context(company=facture.company)
    context['facture'] = facture
    context['niveau'] = niveau
    context['message'] = rendre_message_relance(message, facture)
    _contexte_langue(context, facture.client, facture.company, traduit=True)
    html = _render_html('lettre_relance.html', context)
    return _html_to_pdf(html)


def generate_proforma_pdf(devis, reference):
    """XFAC10 — facture pro-forma NON comptabilisée (layout facture legacy,
    variante filigranée). Rendu à la volée, non stocké — ne touche jamais le
    moteur devis premium (RULE #4 : /proposal reste le seul chemin PDF
    client-facing pour un DEVIS ; ceci est un rendu FACTURE, pas un devis).

    QJR19 (décision fondateur D1 du 29/08/2026 — l'endpoint est CONSERVÉ) :
    l'argent de ce document n'est plus une SECONDE arithmétique. Il imprimait
    ``Devis.total_ht``/``total_ttc``, qui ignorent ``remise_globale`` et
    SOMMENT les deux options ; le gabarit plantait sur une ligne section/note
    (XSAL14) et se trompait de total sur une ligne optionnelle non activée
    (XSAL5). Lignes et totaux viennent désormais de la chaîne canonique
    (``utils.options.option_lines``/``option_totaux``, qui filtrent
    ``compte_dans_totaux`` et honorent la remise globale) — la même que le PDF
    client, au centime. Le jour où la façade ``argent.totaux(vue=…)`` (QJR49)
    remplacera ``option_totaux``, la substitution est mécanique : ce module ne
    calcule RIEN lui-même.

    ATOT10 (C-ATOT-015) — l'option vient d'``option_effective`` (acceptée,
    sinon scénario mono déclaré, sinon option mise en avant — SANS pour un
    C&I, CIQ302), exactement comme le BC : ``option_lines``/``option_totaux``
    sans argument. Le pro-forma imprime donc ``Devis.total_ttc``, le total de
    la liste et du PDF /proposal ; l'ancien ``_proforma_option`` (AVEC dès
    qu'il y avait deux options) est supprimé.
    """
    from apps.ventes.utils.options import option_lines, option_totaux

    lignes = option_lines(devis)
    totaux = option_totaux(devis, lignes=lignes)

    context = _company_context(company=devis.company)
    context['devis'] = devis
    context['reference'] = reference
    context['lignes'] = lignes
    context['totaux'] = totaux
    # ERR-QAC-MULTIVILLA-TOTAL-XN — totaux ×N, lignes d'une villa (annoncé).
    from apps.ventes.selectors import nombre_proprietes
    context['nombre_proprietes'] = nombre_proprietes(devis)
    # APDF29 — date de validité de l'offre (même règle que l'expiration du
    # devis) ; RIB/banque viennent déjà de `_company_context` (SA société).
    from apps.ventes.utils.expiry import date_expiration
    try:
        context['date_validite'] = date_expiration(devis)
    except Exception:  # noqa: BLE001 — une date indéterminable n'imprime rien (D-ENF22-BLE001)
        logger.warning("pdf.generate_proforma_pdf : erreur ignorée (mode dégradé)", exc_info=True)
        context['date_validite'] = None
    _contexte_langue(context, devis.client, devis.company, traduit=False)
    html = _render_html('proforma.html', context)
    return _html_to_pdf(html)


def assurer_numero_recu(paiement):
    """APDF30 (C-APDF-011) — numéro de reçu de la SOCIÉTÉ, posé à la
    première émission puis STABLE : ``REC-0001``, ``REC-0002``… par
    plus-haut-utilisé + 1 (``core.numbering`` via ``utils.references`` —
    jamais ``count()+1``, jamais la séquence Postgres globale). Écriture
    conditionnelle (``numero_recu=''``) sous savepoint + retry : deux rendus
    concurrents ne posent jamais deux numéros. Renvoie le numéro."""
    from django.db import IntegrityError, transaction
    from apps.ventes.models import Paiement
    from apps.ventes.utils.references import MAX_ATTEMPTS, next_reference

    if paiement.numero_recu:
        return paiement.numero_recu
    for _ in range(MAX_ATTEMPTS):
        numero = next_reference(
            Paiement, 'REC', paiement.company, period='none',
            field='numero_recu')
        try:
            with transaction.atomic():
                Paiement.objects.filter(
                    pk=paiement.pk, numero_recu='').update(
                    numero_recu=numero)
        except IntegrityError:
            continue
        paiement.numero_recu = Paiement.objects.filter(
            pk=paiement.pk).values_list('numero_recu', flat=True).first()
        return paiement.numero_recu
    raise IntegrityError('Numéro de reçu : trop de collisions concurrentes.')


def reste_vente_recu(paiement):
    """VNT92 — ce que le reçu imprime de la VENTE quand la facture réglée est
    rattachée à un devis : ``{devis_reference, reste_a_payer_ttc}`` lus d'
    ``etat_vente`` sur la version qui fait foi (le même état que le bloc
    « Situation de la vente » du PDF facture). ``None`` pour un paiement
    sans facture, réparti (affectations) ou dont la facture n'a pas de
    devis : reçu inchangé."""
    if not paiement.facture_id or not paiement.facture.devis_id:
        return None
    from apps.ventes.domain.instantanes_facture import devis_de_la_vente
    from apps.ventes.vente_facturation import etat_vente
    tete = devis_de_la_vente(paiement.facture.devis)
    return {'devis_reference': tete.reference,
            'reste_a_payer_ttc': etat_vente(tete)['reste_a_payer_ttc']}


def generate_recu_pdf(paiement):
    """XFAC9 — quittance (reçu de paiement) PDF. Layout maison (PAS le moteur
    devis) : identité société, montant en chiffres ET en lettres, mode,
    référence(s) facture(s) réglée(s) avec le détail d'affectation (XFAC1 si
    présent), solde restant. Rendu à la volée, non stocké (jamais de prix
    d'achat)."""
    from decimal import Decimal
    from apps.ventes.utils.nombre_lettres import montant_en_lettres

    company = paiement.company
    client = paiement.facture.client if paiement.facture_id else paiement.client
    client_nom = ''
    if client is not None:
        from apps.installations.nom_client import nom_affiche_client
        client_nom = nom_affiche_client(client.prenom, client.nom)

    affectations = list(paiement.affectations.select_related('facture').all()) \
        if paiement.facture_id is None else []
    facture_reference = paiement.facture.reference if paiement.facture_id else None
    if affectations:
        solde_restant = sum(
            (a.facture.montant_du for a in affectations), Decimal('0'))
    elif paiement.facture_id:
        solde_restant = paiement.facture.montant_du
    else:
        solde_restant = paiement.montant_disponible

    from .mentions_societe import poser_mention_capital
    context = poser_mention_capital(_company_context(company=company))
    context['paiement'] = paiement
    # APDF30 — numéro imprimé = séquence de la société (jamais `paiement.id`).
    context['numero_recu'] = assurer_numero_recu(paiement)
    context['client_nom'] = client_nom
    context['facture_reference'] = facture_reference
    context['affectations'] = affectations
    context['solde_restant'] = solde_restant
    context['montant_lettres'] = montant_en_lettres(paiement.montant)
    # VNT92 — « Reste dû sur la vente » à côté du solde de la facture ;
    # None (paiement sans facture de devis) → reçu inchangé.
    context['reste_vente'] = reste_vente_recu(paiement)
    _contexte_langue(context, client, company, traduit=True)

    html = _render_html('recu.html', context)
    return _html_to_pdf(html)


def generate_bordereau_remise_pdf(remise_id):
    """XFSM19 — bordereau PDF d'une remise d'encaissement terrain.

    Layout maison (PAS le moteur devis) : identité société, technicien,
    lignes (paiement/mode/date/facture), montant déclaré vs somme des
    lignes, écart. Généré à la clôture ; uploadé + persisté sur
    ``RemiseEncaissement.fichier_pdf`` comme les autres PDF stockés
    (devis/facture/avoir). Renvoie les octets PDF."""
    from apps.ventes.models import RemiseEncaissement

    remise = (
        RemiseEncaissement.objects
        .select_related('technicien', 'company')
        .prefetch_related('lignes__paiement__facture')
        .get(pk=remise_id)
    )

    context = _company_context(company=remise.company)
    context['remise'] = remise
    context['lignes'] = list(remise.lignes.all())
    context['montant_lignes'] = remise.montant_lignes
    context['ecart'] = remise.ecart

    html = _render_html('bordereau_remise.html', context)
    pdf_bytes = _html_to_pdf(html)

    key = f'remises-encaissement/{remise.company_id}/{remise.reference or remise.id}.pdf'
    _upload_pdf(pdf_bytes, key)

    remise.fichier_pdf = key
    remise.save(update_fields=['fichier_pdf'])

    logger.info('PDF bordereau de remise généré : %s', key)
    # ADOC74 — archivage GED (best-effort, no-op sans routage). Pas de
    # client : un bordereau regroupe les encaissements d'un technicien.
    _emettre_document_produit(
        'ventes_remise', remise.company, pdf_bytes,
        remise.reference or str(remise.id), date=remise.date_collecte,
        uploaded_by=remise.created_by)
    return pdf_bytes
