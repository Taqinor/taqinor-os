"""VC-11 — DE QUEL chantier parle cette page ? Un client à plusieurs chantiers reçoit
un lien de suivi par chantier, aux pages identiques : le lieu les distingue."""
from collections import Counter


def lieux_du_client(company_id, client_id):
    """``{chantier: lieu}`` des chantiers non annulés du client, VIDE s'il n'en a
    qu'un. Le lieu : la ville ; l'adresse quand deux chantiers ont la même ;
    sinon la référence du chantier. Jamais deux fois le même mot."""
    from .models import Installation
    if not company_id or not client_id:
        return {}
    chantiers = list(Installation.objects.filter(
        company_id=company_id, client_id=client_id, annule=False,
    ).values_list('pk', 'reference', 'site_ville', 'site_adresse'))
    if len(chantiers) < 2:
        return {}

    def dit(texte):
        return ' '.join((texte or '').split())
    villes = Counter(dit(v).casefold() for _, _, v, _ in chantiers)
    adresses = Counter(dit(a).casefold() for _, _, _, a in chantiers)
    lieux = {}
    for pk, reference, ville, adresse in chantiers:
        ville, adresse = dit(ville), dit(adresse)
        if ville and villes[ville.casefold()] == 1:
            lieux[pk] = ville
        elif adresse and adresses[adresse.casefold()] == 1:
            lieux[pk] = adresse
        else:
            lieux[pk] = reference
    return lieux
