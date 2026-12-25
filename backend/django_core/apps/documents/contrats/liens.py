"""Remettre un acte au client par WhatsApp : lien public pour le lire et,
s'il est signable, le signer.

Demande du fondateur (04/12/2026) : ne plus imprimer un acte pour le porter
au client. Le geste n'envoie RIEN : il prépare un message ``wa.me`` (même
patron que la facture) dont le lien ouvre la page publique de l'acte, sans
compte : le client y lit le PDF et, pour un acte émis signable à distance
(``signable_a_distance``), y trace sa signature.

Le jeton est signé (``django.core.signing``, sel propre à ce module) et ne
nomme qu'UN acte, dans UNE version, et une langue ; il vit ``DUREE_JOURS``
jours. Aucune table : le lien suit l'acte. Il sert la version pour laquelle il
a été préparé tant qu'elle est émise ou signée, et plus rien dès que l'acte
est rouvert, régénéré ou annulé, ou que son chantier est annulé : un acte
ré-émis (version suivante) se remet par un nouveau lien.
"""
from datetime import datetime, timezone

from django.core import signing

from . import identite_client as IC
from . import types as T

_SEL = 'documents.contrats.lien-public'
DUREE_JOURS = 30
_AGE_MAX_S = DUREE_JOURS * 24 * 3600

#: Un acte se remet au client une fois émis (ou signé) : jamais un brouillon,
#: qui porte la mention PROJET.
STATUTS_ENVOYABLES = (T.EMIS, T.SIGNE)

#: Chemin public du PDF (monté par ``erp_agentique/urls.py``).
CHEMIN_PUBLIC = '/api/django/public/documents/acte/{jeton}/'
#: Page publique de l'ERP (route React ``/acte/:token``, sans compte) : le
#: lien du message. Elle lit l'état et le PDF par les routes publiques.
CHEMIN_PAGE = '/acte/{jeton}'

_MESSAGES = {
    'fr': ('{salut}\n\n'
           'Voici votre document « {titre} » (réf. {reference}) :\n{lien}\n\n'
           'Ce lien reste valable {jours} jours : pensez à enregistrer le '
           'document.\n\n{marque}'),
    'ar': ('{salut}\n\n'
           'تجدون وثيقتكم (المرجع {reference}) في الرابط التالي:\n{lien}\n\n'
           'يبقى هذا الرابط صالحا لمدة {jours} يوما، يُستحسن حفظ الوثيقة.'
           '\n\n{marque}'),
}
#: L'acte attend la signature du client : le message le dit.
_MESSAGES_A_SIGNER = {
    'fr': ('{salut}\n\n'
           'Voici votre document « {titre} » (réf. {reference}), à lire et '
           'à signer en ligne :\n{lien}\n\n'
           'Ce lien reste valable {jours} jours.\n\n{marque}'),
    'ar': ('{salut}\n\n'
           'تجدون وثيقتكم (المرجع {reference}) في الرابط التالي، ويمكنكم '
           'قراءتها وتوقيعها مباشرة:\n{lien}\n\n'
           'يبقى هذا الرابط صالحا لمدة {jours} يوما.\n\n{marque}'),
}
_SALUTS = {'fr': ('Bonjour {nom},', 'Bonjour,'),
           'ar': ('السلام عليكم {nom}،', 'السلام عليكم،')}


def envoyable(acte):
    """L'acte peut-il être remis au client ? Émis ou signé, chantier vivant,
    et établi au nom du client d'aujourd'hui (``identite_client``)."""
    return (acte.statut in STATUTS_ENVOYABLES and not acte.chantier.annule
            and not IC.autre_client(acte))


def signable_a_distance(acte):
    """Le client peut-il signer cet acte depuis son lien ? Émis (ni
    brouillon, ni déjà signé), chantier vivant, et l'un des trois actes qui
    se signent — jamais le quitus."""
    return (acte.statut == T.EMIS and not acte.chantier.annule
            and acte.type in T.TYPES_SIGNABLES_A_DISTANCE)


def jeton_public(acte, langue=T.LANGUE_DEFAUT, sans_montant=False):
    """Jeton du lien public de ``acte``, dans sa version du moment
    (ACTR33) et dans ``langue``. ``sans_montant``
    (D-CHL5-18, lien remis par qui ne voit pas les prix de vente) : la page,
    le PDF et la signature du lien sont ceux de la version sans montant ; la
    marque n'est posée que dans ce cas (les autres jetons sont inchangés)."""
    donnees = {'a': acte.pk, 'l': langue, 'v': acte.version}
    if sans_montant and acte.type in T.TYPES_SANS_MONTANT:
        donnees['s'] = 1
    brut = signing.dumps(donnees, salt=_SEL)
    # ``:`` (séparateur de django.core.signing) → ``.`` : le jeton reste un
    # seul segment d'URL, rendu cliquable en entier par les messageries. Le
    # corps, l'horodatage et la signature n'emploient jamais de point.
    return brut.replace(':', '.')


def lire_jeton(jeton):
    """``(id de l'acte, langue, version)`` d'un jeton valide, sinon ``None``
    (absent, altéré, expiré, sans version, de forme inattendue). Jamais
    d'exception : un jeton est une entrée non fiable."""
    try:
        donnees = signing.loads(str(jeton or '').replace('.', ':'),
                                salt=_SEL, max_age=_AGE_MAX_S)
        acte_id, langue = int(donnees['a']), donnees['l']
        version = int(donnees['v'])
    except (signing.BadSignature, KeyError, TypeError, ValueError):
        return None
    if langue not in T.LANGUES:
        return None
    return acte_id, langue, version


def jeton_sans_montant(jeton):
    """Le jeton (déjà lu valide par ``lire_jeton``) ouvre-t-il la version
    sans montant de l'acte ?"""
    try:
        donnees = signing.loads(str(jeton or '').replace('.', ':'),
                                salt=_SEL, max_age=_AGE_MAX_S)
    except signing.BadSignature:
        return False
    return isinstance(donnees, dict) and donnees.get('s') == 1


def lien_prepare_le(jeton):
    """Quand le lien de ce jeton (déjà lu valide par ``lire_jeton``) a été
    préparé, en ISO : l'horodatage que la signature du jeton couvre déjà."""
    secondes = signing.b62_decode(jeton.split('.')[-2])
    return datetime.fromtimestamp(secondes, timezone.utc).isoformat()


def telephone_du_client(chantier):
    """Numéro auquel écrire : le premier numéro EXPLOITABLE parmi celui du
    devis de la vente (WhatsApp du lead, puis téléphone) et le téléphone de
    la fiche client ; ``''`` si aucun ne l'est. Un numéro mal saisi sur le
    lead ne cache donc pas le bon numéro de la fiche client. Chantier passé
    à un AUTRE client que celui du devis : le numéro du devis est écarté
    (l'acte est au nom du client du chantier, lui seul le signe)."""
    from apps.ventes.utils.phone import normalize_phone_e164
    candidats = []
    devis = getattr(chantier, 'devis', None)
    client = getattr(chantier, 'client', None)
    if devis is not None and (client is None or devis.client_id == client.pk):
        from apps.ventes.utils.whatsapp import devis_recipient_phone
        candidats.append(devis_recipient_phone(devis))
    candidats.append(getattr(client, 'telephone', '') if client else '')
    for numero in candidats:
        if numero and normalize_phone_e164(numero):
            return numero
    return ''


def client_oppose(chantier, numero=''):
    """Le client du chantier a-t-il demandé à ne plus être contacté ?
    D-ACTR-12 : la remise d'un acte reste permise, l'écran AVERTIT l'agent.
    Vrai quand le lead du chantier, celui de la vente ou la fiche client
    est marqué « ne plus contacter », ou qu'une opposition de la société
    porte sur l'e-mail du client, son téléphone ou le numéro retenu pour
    l'envoi. Lu par les
    sélecteurs du CRM (même règle que le SAV). Lecture pure."""
    from apps.crm.selectors import peut_contacter, porte_une_opposition
    client = getattr(chantier, 'client', None)
    devis = getattr(chantier, 'devis', None)
    # Le chantier porte son propre lead : l'opposition peut n'être que là.
    for porteur in (chantier, devis, client):
        if porteur is not None and not peut_contacter(porteur):
            return True
    return bool(porte_une_opposition(
        chantier.company_id,
        email=getattr(client, 'email', None) or None,
        telephone=getattr(client, 'telephone', None) or None,
        whatsapp=numero or None))


def message_whatsapp(acte, langue, lien):
    """Le texte pré-rempli : salutation, document, lien, durée, société.
    Un acte que le client peut signer depuis le lien le dit."""
    from apps.ventes.utils.whatsapp import marque_societe

    from .contenu import _bloc_client
    client = _bloc_client(acte.chantier)
    # Client société : la raison sociale n'est pas une personne à saluer.
    nom = client['nom_complet'] if client['type'] == 'particulier' else ''
    avec_nom, sans_nom = _SALUTS[langue]
    modeles = _MESSAGES_A_SIGNER if signable_a_distance(acte) else _MESSAGES
    return modeles[langue].format(
        salut=avec_nom.format(nom=nom) if nom else sans_nom,
        titre=T.TITRES[acte.type], reference=acte.reference, lien=lien,
        jours=DUREE_JOURS, marque=marque_societe(acte.company)).strip()
