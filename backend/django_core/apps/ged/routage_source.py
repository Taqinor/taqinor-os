"""Retrouver le document GED d'une pièce déjà routée par un module.

Un numéro de pièce peut être réattribué (avoir supprimé, puis son numéro donné
à l'avoir d'un autre client) : la référence seule ne suffit pas à désigner le
document. L'émetteur qui connaît le client passe ``contexte['client_id']``, posé
sur le document à sa création. Le nom du client n'est jamais comparé (homonymes,
nom corrigé entre deux rendus).
"""
from .models import Document

CLE_CLIENT = 'routage_client_id'
#: Posée sur une copie (``copies.py``) : jamais le document d'un nouveau rendu.
COPIE_DE = 'copie_de'


def _id_client(donnees, cle):
    valeur = (donnees or {}).get(cle)
    return '' if valeur is None else str(valeur)


def etiquettes(source, reference, contexte):
    """``custom_data`` du document créé par le routage (ACHT1433)."""
    if not reference:
        return {}
    client = (contexte or {}).get('client_id')
    return {'routage_reference': reference, 'routage_source': source,
            **({CLE_CLIENT: client} if client is not None else {})}


def choisir(candidats, client_id):
    """Parmi les documents de même référence (plus ancien d'abord), celui dont
    le rendu est une nouvelle version ; ``None`` = nouveau document.

    Le document du même client d'abord, sinon un document sans client connu,
    jamais celui d'un autre client. Rendu sans client : le document sans client,
    sinon le seul client connu ; entre plusieurs clients, rien ne tranche."""
    client = '' if client_id is None else str(client_id)
    par_client = {}
    for document in candidats:
        par_client.setdefault(_id_client(document.custom_data, CLE_CLIENT), document)
    if client and client in par_client:
        return par_client[client]
    if '' in par_client:
        return par_client['']
    return next(iter(par_client.values())) if not client and len(par_client) == 1 else None


def document_deja_route(company, reference, contexte):
    """Document vivant de la société pour cette pièce, quel que soit son
    dossier (ASOC50), ou ``None``."""
    if not reference:
        return None
    return choisir(Document.objects.filter(
        company=company, supprime_le__isnull=True,
        custom_data__routage_reference=reference,
    ).exclude(custom_data__has_key=COPIE_DE).order_by('id'), (contexte or {}).get('client_id'))
