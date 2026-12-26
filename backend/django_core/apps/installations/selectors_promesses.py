"""Les réservations de chantier dites en « promesses » (lues par le Stock)."""


def _nom_du_client(inst):
    client = inst.client
    return ' '.join(p for p in (client.prenom, client.nom) if p) if client is not None else ''


def promesses_du_produit(company, produit_id):
    """Une ligne par chantier qui attend cet article : nom, ville, quantité,
    date de pose retenue, équipe. La pose la plus proche d'abord."""
    from .date_de_pose import date_retenue, poses_retenues
    from .entete_chantier import equipes_des_chantiers
    from .models import StockReservation
    resas = list(StockReservation.objects.filter(
        company=company, produit_id=produit_id, active=True, consomme=False, quantite__gt=0,
    ).select_related('installation', 'installation__client'))
    chantiers = [r.installation for r in resas]
    poses = poses_retenues(chantiers)
    equipes = equipes_des_chantiers(chantiers, poses)
    lignes = []
    for resa in resas:
        inst = resa.installation
        jour = date_retenue(inst, poses.get(inst.pk))
        lignes.append({
            'installation_id': inst.pk, 'reference': inst.reference,
            'nom': _nom_du_client(inst) or inst.reference,
            'ville': (inst.site_ville or '').strip() or None, 'quantite': resa.quantite,
            'date_pose': jour.isoformat() if jour else None, 'equipe': equipes.get(inst.pk)})
    return sorted(lignes, key=lambda li: (li['date_pose'] is None, li['date_pose'] or '', li['installation_id']))
