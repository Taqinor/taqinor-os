"""Lien WhatsApp vers le client d'un chantier, derrière la garde de contact (ACRM50).

L'écran ne fabrique jamais lui-même un lien ``wa.me`` pré-rempli : il le demande
au serveur, qui refuse (409) quand le client a demandé à ne plus être contacté
(``apps.crm.selectors.peut_contacter``, loi 09-08). Rien ne part tout seul :
le lien ne fait qu'ouvrir WhatsApp, l'utilisateur envoie.

``refuser_envoi`` est la garde des autres émetteurs (rappel de la veille, avis
de livraison, avis de jalon, lien de suivi) : ils l'appellent AVANT de
construire un message, un brouillon ou un lien vers le client. L'acte du
dossier n'en est pas (D-ACTR-12) : il part, et l'écran dit l'opposition.
"""
import logging

logger = logging.getLogger(__name__)

LONGUEUR_MAX_MESSAGE = 2000
MOTIF_SANS_NUMERO = 'Aucun numéro de contact sur la fiche'
MOTIF_NUMERO_INUTILISABLE = "Le numéro de contact de la fiche n'est pas un numéro WhatsApp valide"

#: Pourquoi on n'écrit pas au client : ``code`` stable d'un 409 → ``detail``.
CODE_CLIENT_OPPOSE = 'client_oppose'
CODE_CONTACT_NON_VERIFIE = 'contact_non_verifie'
DETAILS_REFUS = {
    CODE_CLIENT_OPPOSE: 'Ce client a demandé à ne plus être contacté.',
    CODE_CONTACT_NON_VERIFIE: ("Impossible de vérifier si ce client accepte d'être contacté : "
                               "rien n'est envoyé. Réessayez."),
}


def refus_de_contact(installation):
    """``None`` si on peut écrire au client du chantier, sinon la clé de
    ``DETAILS_REFUS``. Garde illisible (pas de chantier, exception) : refus,
    dit comme tel, jamais « opposé ». Une liste appelle d'abord
    ``partager_oppositions`` (ACHT1923). Lecture pure, ne lève jamais."""
    try:
        if installation is None:
            return CODE_CONTACT_NON_VERIFIE
        from apps.crm.selectors import peut_contacter
        return None if peut_contacter(installation) else CODE_CLIENT_OPPOSE
    except Exception:
        logger.warning('Garde de contact illisible (chantier %s) : rien ne part',
                       getattr(installation, 'pk', None), exc_info=True)
        return CODE_CONTACT_NON_VERIFIE


def tracer_non_envoye(installation, user, quoi):
    """Une ligne au fil du chantier : « <quoi> non envoyé : client opposé au
    contact. ». Ce n'est PAS une nouvelle donnée au client (note sans marque,
    cf. ``synthese_chantiers.dernieres_nouvelles``). Ne lève jamais."""
    from django.db import transaction

    from . import activity
    try:
        with transaction.atomic():
            activity.log_note(installation, user, f'{quoi} non envoyé : client opposé au contact.')
    except Exception:
        logger.warning('Trace « non envoyé » impossible (chantier %s)',
                       getattr(installation, 'pk', None), exc_info=True)


def refuser_envoi(installation, user, quoi):
    """``refus_de_contact``, avec sa trace quand le client est opposé."""
    refus = refus_de_contact(installation)
    if refus == CODE_CLIENT_OPPOSE:
        tracer_non_envoye(installation, user, quoi)
    return refus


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


def _bonjour(installation):
    """« Bonjour M. Alaoui, » : la salutation de la page de suivi ; « Bonjour, »
    quand elle ne nomme personne."""
    from .suivi_client import _salutation
    appel = (_salutation(installation) or {}).get('appel')
    return f'Bonjour {appel},' if appel else 'Bonjour,'


def _message_reserve_levee(bonjour, description):
    """La description telle qu'un document du client la dit : sans montant."""
    from core.texte_libre import pour_document
    point = ' '.join((pour_document(description) or '').split())
    if not point:
        return f'{bonjour} un point noté sur votre installation est réglé.'
    return f'{bonjour} le point noté sur votre installation est réglé : « {point} ».'


def _lien_du_dossier(installation, request):
    """L'adresse que le client peut DÉJÀ ouvrir : son espace s'il a un compte
    actif, sinon sa page de suivi déjà créée, et seulement si elle n'ouvre
    aucun document de la vente (D-CHL5-47 : jamais un document à montants sur
    un lien sans compte). ``None`` sinon ; aucun lien n'est créé ici."""
    from apps.portail.selectors import acces_portail_client

    from .field_services import url_page_client
    from .suivi_client import _documents_de_la_vente, _jeton_servi
    if acces_portail_client(installation.company_id, installation.client_id):
        return url_page_client('/portail/client', request)
    jeton = _jeton_servi(installation)
    if not jeton or any(
            d['url'] for d in _documents_de_la_vente(installation, None, jeton, None)):
        return None
    return url_page_client(f'/intervention/{jeton}', request)


def _message_dossier(installation, bonjour, request):
    """D-CHL5-44 — ``(message, motif)`` : ``(None, None)`` tant que la réception
    n'est pas signée ; un motif quand une pièce obligatoire manque (on ne dit
    pas « prêt » d'un dossier incomplet). Aucun document n'est nommé."""
    from .selectors_recette import pv_reception_signe
    if not pv_reception_signe(installation):
        return None, None
    from .services import assemble_handover_pieces
    manquent = [p['libelle'] for p in assemble_handover_pieces(installation)['pieces']
                if p['obligatoire'] and not p['present']]
    if manquent:
        return None, f"il manque au dossier : {', '.join(manquent)}"
    lien = _lien_du_dossier(installation, request)
    suite = (f'Vous pouvez suivre votre chantier ici : {lien}' if lien
             else 'Répondez à ce message pour nous dire comment vous souhaitez le recevoir.')
    return (f'{bonjour} la réception de votre installation est signée et '
            f'votre dossier est prêt. {suite}'), None


def messages_de_reception(installation, reserves, user, request=None):
    """D-CHL5-43, D-CHL5-44 — les messages au client que la Réception tient
    prêts, UN toucher chacun, rien ne part seul : ``{motif, reserves_levees:
    [{reserve, wa_url}], dossier: {wa_url, motif} | None}``. ``reserves`` :
    celles que sert ``reserves_de_reception`` ; une réserve retirée n'a pas de
    message. ``motif`` : pourquoi aucun lien n'est
    possible. ``None`` sur un chantier annulé ou pour qui n'écrit pas au client."""
    from apps.ventes.utils.whatsapp import build_wa_url

    from .permissions import peut_ecrire_au_client
    if installation.annule or not peut_ecrire_au_client(user):
        return None
    contact = contact_du_chantier(installation)
    motif = contact['motif']
    if motif is None and not build_wa_url(contact['numero'], ''):
        motif = MOTIF_NUMERO_INUTILISABLE
    if motif:
        return {'motif': motif, 'reserves_levees': [], 'dossier': None}
    bonjour = _bonjour(installation)

    def lien(message):
        return build_wa_url(contact['numero'], message[:LONGUEUR_MAX_MESSAGE])
    texte, manque = _message_dossier(installation, bonjour, request)
    dossier = {'wa_url': texte and lien(texte), 'motif': manque} if texte or manque else None
    return {'motif': None, 'dossier': dossier, 'reserves_levees': [
        {'reserve': r['id'], 'wa_url': lien(_message_reserve_levee(bonjour, r['description']))}
        for r in reserves if r['statut'] == 'resolue' and not r['retrait']]}


def corps_lien_rapport(interv, request):
    """Réponse de ``lien-rapport`` : jeton, chemin, URL publique de la PAGE
    ``/intervention-rapport/<jeton>`` (WIR264) et lien WhatsApp du client (409
    si opposé, ACRM50). P48-02 — 409 aussi, AVANT tout jeton, quand la page
    publique refuserait ce compte-rendu (``partage_rapport``). Sans numéro utilisable, la page reste à copier :
    ``wa_url`` est ``None`` et ``motif`` dit pourquoi."""
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE
    from apps.ventes.services import public_url
    from core.conflit_etat import ConflitEtat

    from .partage_rapport import motif_non_partageable

    refus = motif_non_partageable(interv)
    if refus:
        raise ConflitEtat(refus)
    token = interv.ensure_lien_rapport_token()
    path = f'/intervention-rapport/{token}'
    url = public_url(path, request)  # AMSG69 — base publique
    message = f'Bonjour, voici le compte rendu de notre intervention : {url}'
    wa_url, motif = _lien_ou_motif(interv.installation, message)
    if motif == MOTIF_CONTACT_REFUSE:
        raise ConflitEtat(motif)
    return {'token': token, 'path': path, 'url': url, 'wa_url': wa_url, 'motif': motif}
