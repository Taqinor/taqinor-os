"""Les deux e-mails du portail : ses identifiants au client, l'invitation de son
équipe. Texte seul ; l'envoi et ses refus restent dans ``services``."""
from django.utils import timezone


def nom_du_client(company, client_id):
    """« Nadia Alaoui », ou ``''`` quand rien n'est connu."""
    from apps.crm.selectors import get_company_client
    from apps.installations.nom_client import nom_affiche_client
    client = get_company_client(company, client_id) if client_id else None
    return '' if client is None else (nom_affiche_client(client.prenom, client.nom) or '')


def corps_identifiants(nom, portee, societe, adresse, identifiant, mot_de_passe):
    """TXT-4 — le client est nommé : un mot de passe reçu sans nom passe pour
    un envoi douteux."""
    bonjour = f'Bonjour {nom},' if nom else 'Bonjour,'
    ou_entrer = f'Connectez-vous ici : {adresse}\n' if adresse else ''
    return (
        f'{bonjour}\n\n'
        f'Votre accès au portail {portee} de {societe} est ouvert.\n\n'
        f'{ou_entrer}'
        f'Identifiant : {identifiant}\n'
        f'Mot de passe temporaire : {mot_de_passe}\n\n'
        f'Il vous sera demandé de le changer à la première connexion.\n')


def corps_invitation(nom, societe, lien, connexion, expire_le):
    """TXT-5 — dit de quel client est l'espace : l'invité ne connaît pas
    toujours la société."""
    espace = f"l'espace client de {nom} chez {societe}" if nom else f"l'espace client de {societe}"
    return (
        f'Bonjour,\n\n'
        f'Vous êtes invité·e à rejoindre {espace}.\n\n'
        f'Ouvrez ce lien pour créer votre mot de passe :\n{lien}\n\n'
        f'Ensuite, connectez-vous ici avec votre e-mail : {connexion}\n\n'
        # AMSG71 — heure de Casablanca
        f'Ce lien expire le {timezone.localtime(expire_le):%d/%m/%Y à %H:%M}.\n')
