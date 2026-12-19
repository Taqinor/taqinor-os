"""Lien WhatsApp vers le client d'un chantier, derrière la garde de contact (ACRM50).

L'écran ne fabrique jamais lui-même un lien ``wa.me`` pré-rempli : il le demande
au serveur, qui refuse (409) quand le client a demandé à ne plus être contacté
(``apps.crm.selectors.peut_contacter``, loi 09-08). Rien ne part tout seul :
le lien ne fait qu'ouvrir WhatsApp, l'utilisateur envoie.
"""
from urllib.parse import quote

LONGUEUR_MAX_MESSAGE = 2000


def lien_whatsapp_client(installation, message):
    """URL ``wa.me`` du message vers le contact du chantier (sans numéro :
    WhatsApp s'ouvre sans destinataire). 409 si le client est opposé."""
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE, peut_contacter
    from apps.ventes.utils.whatsapp import build_wa_url
    from core.conflit_etat import ConflitEtat

    if not peut_contacter(installation):
        raise ConflitEtat(MOTIF_CONTACT_REFUSE)
    message = (message or '')[:LONGUEUR_MAX_MESSAGE]
    return (build_wa_url(installation.contact_site_telephone, message)
            or f'https://wa.me/?text={quote(message)}')


def corps_lien_rapport(interv, request):
    """Réponse de ``lien-rapport`` : jeton, chemin, URL publique de la PAGE
    ``/intervention-rapport/<jeton>`` (WIR264) et lien WhatsApp du client (409
    si opposé, ACRM50)."""
    from apps.ventes.services import public_url

    token = interv.ensure_lien_rapport_token()
    path = f'/intervention-rapport/{token}'
    url = public_url(path, request)  # AMSG69 — base publique
    message = f'Bonjour, voici le compte rendu de notre intervention : {url}'
    return {'token': token, 'path': path, 'url': url,
            'wa_url': lien_whatsapp_client(interv.installation, message)}
