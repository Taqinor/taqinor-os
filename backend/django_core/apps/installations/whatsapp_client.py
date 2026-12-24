"""Lien WhatsApp vers le client d'un chantier, derrière la garde de contact (ACRM50).

L'écran ne fabrique jamais lui-même un lien ``wa.me`` pré-rempli : il le demande
au serveur, qui refuse (409) quand le client a demandé à ne plus être contacté
(``apps.crm.selectors.peut_contacter``, loi 09-08). Rien ne part tout seul :
le lien ne fait qu'ouvrir WhatsApp, l'utilisateur envoie.
"""

LONGUEUR_MAX_MESSAGE = 2000
MOTIF_SANS_NUMERO = 'Aucun numéro de contact sur la fiche'
MOTIF_NUMERO_INUTILISABLE = "Le numéro de contact de la fiche n'est pas un numéro WhatsApp valide"


def _texte(valeur):
    return (valeur or '').strip() or None


def numero_du_chantier(installation):
    """LE numéro du client d'un chantier, ``None`` si aucun, dans l'ordre de la
    fiche : contact du site, client, puis lead (WhatsApp, téléphone ; le lead du
    devis est recopié sur le chantier à sa création). SANS la garde de contact
    ni le droit sur les coordonnées : l'appelant les applique
    (``contact_du_chantier`` ici, ``telephone_servi_au_terrain`` sur la fiche).
    Aucune requête si ``client`` et ``lead`` sont chargés."""
    client = installation.client if installation.client_id else None
    lead = installation.lead if installation.lead_id else None
    return (_texte(installation.contact_site_telephone)
            or _texte(getattr(client, 'telephone', None))
            or _texte(getattr(lead, 'whatsapp', None))
            or _texte(getattr(lead, 'telephone', None)))


def contact_du_chantier(installation):
    """``{'numero', 'motif'}`` : le numéro à qui écrire, ou pourquoi il n'y en a
    pas. Client opposé (loi 09-08) : aucun numéro, le motif du refus."""
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE, peut_contacter
    if not peut_contacter(installation):
        return {'numero': None, 'motif': MOTIF_CONTACT_REFUSE}
    numero = numero_du_chantier(installation)
    return {'numero': numero, 'motif': None if numero else MOTIF_SANS_NUMERO}


def _lien_ou_motif(installation, message):
    """``(url wa.me, None)`` ou ``(None, motif)`` : jamais un lien sans
    destinataire. ``message`` tronqué à ``LONGUEUR_MAX_MESSAGE``."""
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE, peut_contacter
    from apps.ventes.utils.whatsapp import build_wa_url
    # La garde de contact, ICI, avant tout lien : client opposé → aucun lien.
    if not peut_contacter(installation):
        return None, MOTIF_CONTACT_REFUSE
    numero = numero_du_chantier(installation)
    if numero is None:
        return None, MOTIF_SANS_NUMERO
    url = build_wa_url(numero, (message or '')[:LONGUEUR_MAX_MESSAGE])
    return (url, None) if url else (None, MOTIF_NUMERO_INUTILISABLE)


def lien_whatsapp_client(installation, message):
    """URL ``wa.me`` du client du chantier. 409 (``ConflitEtat``) avec le motif
    en clair quand on ne peut pas lui écrire : contact refusé, aucun numéro."""
    from core.conflit_etat import ConflitEtat
    url, motif = _lien_ou_motif(installation, message)
    if url is None:
        raise ConflitEtat(motif)
    return url


def corps_lien_rapport(interv, request):
    """Réponse de ``lien-rapport`` : jeton, chemin, URL publique de la PAGE
    ``/intervention-rapport/<jeton>`` (WIR264) et lien WhatsApp du client (409
    si opposé, ACRM50). Sans numéro utilisable, la page reste à copier :
    ``wa_url`` est ``None`` et ``motif`` dit pourquoi."""
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE
    from apps.ventes.services import public_url
    from core.conflit_etat import ConflitEtat

    token = interv.ensure_lien_rapport_token()
    path = f'/intervention-rapport/{token}'
    url = public_url(path, request)  # AMSG69 — base publique
    message = f'Bonjour, voici le compte rendu de notre intervention : {url}'
    wa_url, motif = _lien_ou_motif(interv.installation, message)
    if motif == MOTIF_CONTACT_REFUSE:
        raise ConflitEtat(motif)
    return {'token': token, 'path': path, 'url': url, 'wa_url': wa_url, 'motif': motif}
