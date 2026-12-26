"""L'identité du Client d'un acte : ce que l'écran doit dire avant d'émettre,
et l'acte figé au nom d'un AUTRE client que celui du chantier d'aujourd'hui.

Module voisin de ``contenu.py`` : règles pures sur la fiche client déjà
chargée avec le chantier (aucune lecture en base, aucune écriture).
"""
import re
import unicodedata

from . import types as T

#: ``ActeContractuel.preuve`` : la fiche client au nom de qui l'acte a été émis.
CLE_CLIENT = 'client_id'

#: Décisions du fondateur (25 et 26/12/2026) : le portail suit le client du
#: chantier, l'envoi et la signature attendent la réémission. Dit sur l'onglet Contrats.
PHRASES_AUTRE_CLIENT = {
    T.EMIS: "Établi au nom de l'ancien client : à réémettre. Le client "
            "d'aujourd'hui le lit sur son portail ; il ne peut ni le recevoir "
            "par WhatsApp ni le signer.",
    T.SIGNE: "Établi et signé au nom de l'ancien client : le client "
             "d'aujourd'hui le lit sur son portail, il ne lui est pas envoyé "
             "par WhatsApp.",
}


def _mots(nom):
    nu = ''.join(c for c in unicodedata.normalize('NFKD', str(nom or '').casefold())
                 if not unicodedata.combining(c))
    # Toute lettre compte, même isolée : « Client A » et « Client B » sont
    # deux personnes (sinon le contrat de l'un s'est montré à l'autre).
    return set(re.findall(r'[^\W_]+', nu))


def _chiffres(numero):
    return re.sub(r'\D', '', str(numero or ''))[-9:]


def _meme_personne(fige, vif):
    """Deux identités (``contenu._bloc_client``) de la même personne ? La CIN
    ou l'ICE tranche quand les deux la portent ; sinon le même nom, ou un nom
    corrigé (un mot commun) avec le même téléphone."""
    for cle in ('cin', 'ice'):
        a, b = ((d.get(cle) or '').strip().upper() for d in (fige, vif))
        if a and b:
            return a == b
    noms = _mots(fige.get('nom_complet')), _mots(vif.get('nom_complet'))
    if noms[0] == noms[1]:
        return True
    tel = _chiffres(fige.get('telephone'))
    return bool(noms[0] & noms[1] and tel and tel == _chiffres(vif.get('telephone')))


def autre_client(acte):
    """L'acte émis ou signé est-il figé au nom d'un AUTRE client que celui du
    chantier ? Il n'est alors ni envoyé ni signé (page publique, WhatsApp,
    signature sur place) ; le portail, lui, suit le client du chantier. La fiche notée à l'émission fait foi : une
    simple correction de nom n'en fait pas un autre client. Fiches fusionnées,
    ou acte émis avant que la fiche ne soit notée : l'identité FIGÉE se compare
    à celle d'aujourd'hui."""
    if acte.statut not in PHRASES_AUTRE_CLIENT:
        return False
    client = getattr(acte.chantier, 'client', None)
    fige = (getattr(acte, 'contenu', None) or {}).get('client') or {}
    if client is None or not fige.get('nom_complet'):
        return False
    note = (getattr(acte, 'preuve', None) or {}).get(CLE_CLIENT)
    if note is not None and note == client.pk:
        return False
    from .contenu import _bloc_client
    return not _meme_personne(fige, _bloc_client(acte.chantier))


def avertissement_autre_client(acte):
    """La phrase de l'onglet Contrats, ou ``[]``."""
    return [PHRASES_AUTRE_CLIENT[acte.statut]] if autre_client(acte) else []


def avertissements(client):
    """Client société dont la raison sociale reste « à confirmer » (la fiche
    vient d'une demande sans société : le nom de la personne en tient lieu) :
    la phrase nomme ce que l'acte imprimerait comme société."""
    if (getattr(client, 'type_client', '') != 'entreprise'
            or not getattr(client, 'raison_sociale_a_confirmer', False)):
        return []
    return ["La raison sociale du client est à confirmer : l'acte nommerait "
            f'« {client.nom} » comme société. Corrigez la fiche client avant '
            "d'émettre."]
