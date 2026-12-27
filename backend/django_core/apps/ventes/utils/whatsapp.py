"""Construction du message WhatsApp prêt à envoyer (lien wa.me).

Le client reçoit un lien PUBLIC, en lecture seule, expirant (30 j) vers le PDF
CLIENT du devis/facture — jamais de prix d'achat ni de marge (le PDF client ne
les contient pas). On NE fait QU'ouvrir WhatsApp avec le message pré-rempli ; le
commercial appuie lui-même sur Envoyer. Aucun envoi automatique, aucune pièce
jointe (cela exigerait l'API payante WhatsApp Business — hors périmètre).
"""
import re
from urllib.parse import quote

from .phone import normalize_phone_e164
import logging

logger = logging.getLogger(__name__)


def render_message_template(text, ctx):
    """Remplace {placeholders} et nettoie les espaces parasites.

    Les placeholders connus : {civilite} {nom} {reference} {lien} {n}
    {lien_rdv} (XSAL17 — lien de réservation de visite, résolu par
    l'appelant via ``apps.crm.services.resoudre_lien_rdv``). Un placeholder
    vide (ex. civilité inconnue) ne doit pas laisser de double espace ni
    d'espace avant une ponctuation.
    """
    out = text
    for key, val in ctx.items():
        out = out.replace('{' + key + '}', str(val if val is not None else ''))
    out = re.sub(r'[ \t]+', ' ', out)        # espaces multiples → un seul
    out = re.sub(r' +([,.;])', r'\1', out)   # espace avant , . ; (pas « : »)
    out = re.sub(r'[ \t]+\n', '\n', out)     # espace en fin de ligne
    return out.strip()


def marque_societe(company):
    """APAR50 — nom de marque AFFICHÉ de la société émettrice : raison sociale
    du profil (``CompanyProfile.nom``), sinon ``Company.nom`` — jamais un nom de
    marque codé en dur (même source que ``crm.services._nom_affiche_marque``)."""
    if company is None:
        return ''
    nom = ''
    try:
        from apps.parametres.selectors import company_identity
        nom = (company_identity(company).get('nom') or '').strip()
    except Exception:  # noqa: BLE001 — un profil illisible ne bloque jamais (D-ENF22-BLE001)
        logger.warning("whatsapp.marque_societe : erreur ignorée (mode dégradé)", exc_info=True)
        nom = ''
    return nom or (getattr(company, 'nom', '') or '').strip()


def public_document_url(request, token):
    """URL absolue publique vers le PDF (déduite de la requête, ou réglage)."""
    from apps.ventes.domain.encaissements import public_url
    return public_url(f'/api/django/public/document/{token}/', request)


def build_wa_url(phone_raw, message):
    """Construit l'URL wa.me, ou None si le numéro est inexploitable.

    25/08/2026 — LANE NUMÉROS INTERNATIONAUX : accepte tout numéro E.164
    plausible (marocain OU étranger à indicatif explicite), pas seulement le
    Maroc — wa.me fonctionne avec n'importe quel indicatif pays."""
    number = normalize_phone_e164(phone_raw)
    if not number:
        return None
    return f'https://wa.me/{number}?text={quote(message)}'


def _nom_complet(prenom, nom):
    prenom = (prenom or '').strip()
    nom = (nom or '').strip()
    return f'{prenom} {nom}'.strip() if prenom else nom


def _lien_rdv_for(lead, request):
    """XSAL17 — Résout le lien de réservation de visite d'un lead, best-effort
    (jamais bloquant pour l'envoi d'un devis). Lazy import : ventes lit crm
    via son services.py, jamais crm.models directement."""
    try:
        from apps.crm.services import public_booking_url
        return public_booking_url(lead, request=request)
    except Exception:  # noqa: BLE001 — jamais bloquer l'envoi du devis (D-ENF22-BLE001)
        logger.warning("whatsapp._lien_rdv_for : erreur ignorée (mode dégradé)", exc_info=True)
        return ''


def langue_effective_devis(company, langue, nb_devis):
    """T4-X1-010 — la langue dans laquelle le message devis SERA écrit.

    Un message ``darija`` n'existe que si un texte darija est RÉDIGÉ pour
    chaque clé qu'il utilise (le corps darija de la société, sinon le défaut
    validé) : sinon ``MessageTemplate.get_corps`` retombe sur le français, et
    l'écran ne doit pas présenter ce français comme une variante darija. Rien
    n'est traduit ici : la fonction ne fait que LIRE ce qui existe.
    """
    if langue != 'darija':
        return langue
    from apps.parametres.models import MessageTemplate
    from apps.parametres.models_messages import MESSAGE_TEMPLATE_DEFAULTS_DARIJA

    cles = (('devis_unique',) if nb_devis == 1
            else ('devis_multi_entete', 'devis_multi_ligne'))
    for cle in cles:
        ligne = MessageTemplate.objects.filter(company=company, cle=cle).first()
        redige = ((ligne is not None and (ligne.corps_darija or '').strip())
                  or MESSAGE_TEMPLATE_DEFAULTS_DARIJA.get(cle))
        if not redige:
            return 'fr'
    return 'darija'


def build_devis_whatsapp(request, lead, devis_list, langue='fr'):
    """Construit le message WhatsApp pour un ou plusieurs devis d'un lead.

    Renvoie (message, links). Crée/réutilise un lien public par devis.
    XSAL17 — {lien_rdv} est résolu paresseusement (une seule fois) SEULEMENT
    si le gabarit configuré le contient, pour ne jamais créer de
    ``BookingLink`` inutile sur un template qui ne l'utilise pas.
    """
    from apps.ventes.models import ShareLink
    from apps.parametres.models import MessageTemplate
    from apps.ventes.utils.client_links import url_proposition

    company = lead.company
    nom = _nom_complet(lead.prenom, lead.nom)
    links = []
    for d in devis_list:
        link = ShareLink.for_devis(d)
        links.append({
            'devis_id': d.id, 'reference': d.reference,
            # ADVS42 — la page (code d'accès, sections, signer), jamais le PDF brut.
            'token': link.token, 'url': url_proposition(d, link.token),
        })

    if len(devis_list) == 1:
        tpl = MessageTemplate.get_corps(company, 'devis_unique', langue)
        lien_rdv = _lien_rdv_for(lead, request) if '{lien_rdv}' in tpl else ''
        message = render_message_template(tpl, {
            'civilite': '', 'nom': nom,
            'reference': links[0]['reference'], 'lien': links[0]['url'],
            'lien_rdv': lien_rdv, 'marque': marque_societe(company)})
    else:
        entete = MessageTemplate.get_corps(
            company, 'devis_multi_entete', langue)
        ligne = MessageTemplate.get_corps(
            company, 'devis_multi_ligne', langue)
        lien_rdv = (_lien_rdv_for(lead, request)
                    if ('{lien_rdv}' in entete or '{lien_rdv}' in ligne) else '')
        head = render_message_template(entete, {
            'civilite': '', 'nom': nom, 'n': len(devis_list),
            'lien_rdv': lien_rdv, 'marque': marque_societe(company)})
        body = '\n'.join(
            render_message_template(ligne, {
                'reference': ln['reference'], 'lien': ln['url'],
                'lien_rdv': lien_rdv})
            for ln in links)
        message = f'{head}\n{body}'
    return message, links


def devis_recipient_phone(devis):
    """QG8 / AMSG33 — Numéro du destinataire d'un devis : contact du lead
    d'abord (WhatsApp puis téléphone), client en repli — même ordre que
    ``_build_acceptance_wa_url``. Renvoie la chaîne brute ou '' si aucune."""
    lead = getattr(devis, 'lead', None)
    if lead is not None:
        phone = (getattr(lead, 'whatsapp', None)
                 or getattr(lead, 'telephone', None))
        if phone:
            return phone
    client = getattr(devis, 'client', None)
    return (getattr(client, 'telephone', None) or '') if client is not None else ''


#: Ce que le message d'un devis d'exemple montre à la place du lien client.
LIEN_D_EXEMPLE = '(ici, le lien vers la proposition)'


def message_devis_exemple(devis, langue='fr'):
    """Le même message que ``build_single_devis_whatsapp``, SANS lien : ni
    ``ShareLink`` ni page de rendez-vous ne sont créés pour un exemple."""
    return _message_devis_unique(devis, langue, LIEN_D_EXEMPLE, lambda: '')


def _message_devis_unique(devis, langue, url, lien_rdv):
    from apps.parametres.models import MessageTemplate

    client = getattr(devis, 'client', None)
    lead = getattr(devis, 'lead', None)
    if client is not None:
        nom = _nom_complet(getattr(client, 'prenom', ''), client.nom)
    elif lead is not None:
        nom = _nom_complet(getattr(lead, 'prenom', ''), getattr(lead, 'nom', ''))
    else:
        nom = ''
    tpl = MessageTemplate.get_corps(devis.company, 'devis_unique', langue)
    # APAR84 — ``{lien_rdv}`` résolu comme la voie lead ; vide sans lead.
    return render_message_template(tpl, {
        'civilite': '', 'nom': nom,
        'reference': devis.reference, 'lien': url,
        'lien_rdv': lien_rdv() if '{lien_rdv}' in tpl else '',
        'marque': marque_societe(devis.company)})


def build_single_devis_whatsapp(request, devis, langue='fr'):
    """QG8 — Message WhatsApp pour UN devis (miroir de la voie lead CRM).

    Réutilise le modèle « devis_unique » de la société, crée/réutilise un lien
    public tokenisé (30 j) vers la page ``/proposition`` du devis (ADVS42 :
    jamais le PDF brut, ni prix d'achat ni marge). Renvoie (message, link_info).
    Le nom du destinataire vient du client, sinon du lead."""
    from apps.ventes.models import ShareLink
    from apps.ventes.utils.client_links import url_proposition
    from apps.ventes.domain.envoi import exiger_contact_permis

    exiger_contact_permis(devis)  # ACVI102 — ni message ni lien vers un opposé
    lead = getattr(devis, 'lead', None)
    link = ShareLink.for_devis(devis)
    url = url_proposition(devis, link.token)
    message = _message_devis_unique(
        devis, langue, url,
        lambda: _lien_rdv_for(lead, request) if lead is not None else '')
    return message, {'token': link.token, 'url': url}


def build_facture_whatsapp(request, facture, modele='facture', langue='fr'):
    """Construit le message WhatsApp pour une facture (ou un rappel).

    Renvoie (message, link_info). `modele` ∈ {'facture', 'relance'}.
    """
    url_builder = (lambda token: public_document_url(request, token))
    return _build_facture_whatsapp_message(facture, modele, langue, url_builder)


def build_facture_whatsapp_draft(facture, modele='relance', langue='fr'):
    """XFAC8 — variante SANS ``request`` (job planifié, pas de vue HTTP).

    L'URL publique s'appuie sur ``settings.PUBLIC_BASE_URL`` (déjà utilisé en
    priorité par ``public_document_url``) ; sans ce réglage, le lien reste un
    chemin relatif (le message garde son sens, seul le lien est incomplet).
    Ne fait QU'ouvrir un brouillon wa.me — aucun envoi automatique."""
    def _url(token):
        from apps.ventes.domain.encaissements import public_url
        return public_url(f'/api/django/public/document/{token}/')
    return _build_facture_whatsapp_message(facture, modele, langue, _url)


def _build_facture_whatsapp_message(facture, modele, langue, url_builder):
    from apps.ventes.models import ShareLink
    from apps.parametres.models import MessageTemplate

    company = facture.company
    link = ShareLink.for_facture(facture)
    url = url_builder(link.token)
    cle = 'relance' if modele == 'relance' else 'facture'
    tpl = MessageTemplate.get_corps(company, cle, langue)
    nom = facture.client.nom if facture.client_id else ''
    message = render_message_template(tpl, {
        'civilite': '', 'nom': nom,
        'reference': facture.reference, 'lien': url,
        'marque': marque_societe(company)})
    return message, {'token': link.token, 'url': url}
