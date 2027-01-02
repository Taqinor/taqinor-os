"""Ce que le portail écrit au client : ses identifiants, l'invitation de son équipe,
le message du lien « Votre dossier ». Texte seul ; l'envoi et ses refus restent dans
``services``. Question N : ``en_arabe`` choisit le texte de ``messages_arabe``."""
from django.utils import timezone

from . import messages_arabe as arabe


def nom_du_client(company, client_id):
    """« Nadia Alaoui », ou ``''`` quand rien n'est connu."""
    from apps.crm.selectors import get_company_client
    from apps.installations.nom_client import nom_affiche_client
    client = get_company_client(company, client_id) if client_id else None
    return '' if client is None else (nom_affiche_client(client.prenom, client.nom) or '')


def en_arabe(company, client_id):
    from apps.crm.selectors import get_company_client
    return bool(client_id) and arabe.en_arabe(get_company_client(company, client_id))


def sujet_identifiants(portee, societe, ar=False):
    return arabe.sujet_identifiants(societe) if ar else f'Votre accès {a_l_espace(portee)} {societe}'


def sujet_invitation(societe, ar=False):
    return arabe.sujet_invitation(societe) if ar else f"Invitation à l'espace client {societe}"


def a_l_espace(portee):
    """MSG-2 — le client lit « espace client » sur tous ses écrans, jamais « portail »."""
    return "à l'espace client" if portee == 'client' else f'au portail {portee}'


def message_lien_dossier(nom, url, ar=False):
    """MSG-1 — le lien « Votre dossier » partait seul, sans un mot : une adresse reçue
    sans nom passe pour un envoi douteux. L'adresse vient en dernier, seule à toucher."""
    if ar:
        return arabe.message_lien_dossier(nom, url)
    bonjour = f'Bonjour {nom},' if nom else 'Bonjour,'
    return (f'{bonjour} voici votre dossier : vos devis, vos factures et vos documents. '
            f"Il s'ouvre sans mot de passe : {url}")


def corps_identifiants(nom, portee, societe, adresse, identifiant, mot_de_passe, ar=False):
    """TXT-4 — le client est nommé : un mot de passe reçu sans nom passe pour
    un envoi douteux."""
    if ar:
        return arabe.corps_identifiants(nom, societe, adresse, identifiant, mot_de_passe)
    bonjour = f'Bonjour {nom},' if nom else 'Bonjour,'
    ou_entrer = f'Connectez-vous ici : {adresse}\n' if adresse else ''
    return (
        f'{bonjour}\n\n'
        f'Votre accès {a_l_espace(portee)} de {societe} est ouvert.\n\n'
        f'{ou_entrer}'
        f'Identifiant : {identifiant}\n'
        f'Mot de passe temporaire : {mot_de_passe}\n\n'
        f'Il vous sera demandé de le changer à la première connexion.\n')


def corps_invitation(nom, societe, lien, connexion, expire_le, ar=False):
    """TXT-5 — dit de quel client est l'espace : l'invité ne connaît pas toujours la société.
    MSG-3 — un seul geste à faire ; l'adresse de connexion (PT-05) vient après, pour plus tard."""
    if ar:
        return arabe.corps_invitation(nom, societe, lien, connexion, expire_le)
    espace = f"l'espace client de {nom} chez {societe}" if nom else f"l'espace client de {societe}"
    return (
        f'Bonjour,\n\n'
        f'Un accès à {espace} vous est ouvert.\n\n'
        f'Ouvrez ce lien pour choisir votre mot de passe :\n{lien}\n\n'
        f'Ce lien expire le {timezone.localtime(expire_le):%d/%m/%Y à %H:%M}.\n\n'
        f'Pour revenir plus tard, avec cette adresse e-mail : {connexion}\n')
