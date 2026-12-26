"""D'où part une casse, et comment son annulation l'y remet (L5 Stock, D7).

Le contexte du mouvement retient le lieu, ce qu'il a vraiment perdu et la part
qui était mise de côté : sans lui, l'annulation ne peut que deviner.
"""
CASSE_SANS_ORIGINE = ('Impossible : cette casse a été saisie avant que le lieu et le matériel mis de côté soient '
                      'retenus. Corrigez le stock par une entrée.')


def evacuer(mouvement, emplacement, motif):
    """Au dépôt, où il se trouve, la casse vide d'abord le mis de côté ; ailleurs
    elle n'y touche pas. Puis elle baisse son lieu, et retient les deux. Article
    verrouillé, dans la transaction du rebut."""
    from .lieux import ecart_au_lieu
    from .services_sortie import noter_contexte
    from .services_wms import imputer_sortie_sur_quarantaine
    company, produit, quantite = mouvement.company, mouvement.produit, mouvement.quantite
    avant = _mis_de_cote(company, produit)
    if emplacement is None or emplacement.is_principal:
        imputer_sortie_sur_quarantaine(
            company=company, produit=produit, quantite=quantite, user=mouvement.created_by,
            motif=f'évacué par le rebut ({motif})')
    apres = _mis_de_cote(company, produit)
    pris = [{'blocage_id': pk, 'quantite': cote - apres.get(pk, (0, ''))[0], 'motif': raison}
            for pk, (cote, raison) in avant.items() if cote > apres.get(pk, (0, ''))[0]]
    noter_contexte(mouvement, emplacement=emplacement, mis_de_cote=pris,
                   perdu=-ecart_au_lieu(produit, emplacement, -quantite))


def _mis_de_cote(company, produit):
    """``{blocage: (quantité, motif)}`` encore mis de côté."""
    from .models_wms import BlocageQualite
    return {pk: (quantite, motif) for pk, quantite, motif in BlocageQualite.objects.filter(
        company=company, produit=produit, statut=BlocageQualite.Statut.EN_QUARANTAINE,
    ).order_by('pk').values_list('pk', 'quantite', 'motif')}


def exiger_l_origine(mouvement):
    """Une casse ancienne, sans contexte, ne s'annule pas : 409, dit en clair."""
    from core.exceptions import ConflitEtat
    if not origine_connue(mouvement):
        raise ConflitEtat(CASSE_SANS_ORIGINE)


def origine_connue(mouvement):
    return mouvement.type_mouvement != mouvement.TypeMouvement.REBUT or getattr(mouvement, 'contexte', None) is not None


def remettre_de_cote(contexte, lieu, produit, user):
    """Ce que la casse avait pris au mis de côté y retourne, jamais au disponible."""
    from .models_wms import BlocageQualite
    from .services_sortie import solde_retenu
    from .services_wms import mettre_en_quarantaine
    pris = solde_retenu(contexte, lieu.pk if lieu is not None else None).get('mis_de_cote', [])
    origines = BlocageQualite.objects.filter(company=produit.company).in_bulk([p['blocage_id'] for p in pris])
    for part in pris:
        origine = origines.get(part['blocage_id'])
        mettre_en_quarantaine(
            company=produit.company, produit=produit, quantite=part['quantite'], user=user, motif=part['motif'],
            bin_quarantaine=origine and origine.bin, lot=origine and origine.lot,
            reception=origine and origine.reception)
