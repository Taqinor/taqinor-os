"""La forme servie d'un geste (``contract_samples/gestes_stock.json``). Aucun prix."""
from django.utils import timezone

from core.user_display import nom_affiche

from .droits_magasin import gere_le_magasin
from .lieux import lieu_servi
from .profil_article import poser_noms_courts
from .services_annulation import geste_annulable
from .services_gestes import nom_du_chantier


def heure_servie(instant):
    return timezone.localtime(instant).isoformat(timespec='seconds')


def chantiers_servis(installations):
    """``{id: {id, reference, nom, ville, date_pose}}`` : une requête pour les dates."""
    from apps.installations.selectors_lot import dates_de_pose_chantiers
    installations = list(installations)
    dates = dates_de_pose_chantiers(installations) if installations else {}
    return {i.pk: {
        'id': i.pk, 'reference': i.reference, 'nom': nom_du_chantier(i),
        'ville': (i.site_ville or '').strip() or None,
        'date_pose': dates[i.pk].isoformat() if dates.get(i.pk) else None} for i in installations}


def avec_ses_liens(gestes):
    """Tout ce que ``gestes_servis`` lit, en un nombre fixe de requêtes."""
    return gestes.select_related(
        'source__profil', 'destination__profil', 'installation__client', 'created_by', 'annule_par',
    ).prefetch_related('lignes__produit', 'lignes__points')


def gestes_servis(gestes, user):
    gestes = list(gestes)
    chantiers = chantiers_servis({g.installation_id: g.installation for g in gestes if g.installation_id}.values())
    magasin = gere_le_magasin(user)
    servis = [_geste(g, chantiers.get(g.installation_id), magasin or g.created_by_id == user.pk) for g in gestes]
    return poser_noms_courts(user.company, servis)


def geste_servi(geste, user):
    from .models import GesteStock
    return gestes_servis(avec_ses_liens(GesteStock.objects.filter(pk=geste.pk)), user)[0]


def _geste(geste, chantier, le_sien):
    inverse = getattr(geste, 'annule_par', None)
    lignes = [_ligne(ligne) for ligne in geste.lignes.all()]
    auteur = geste.created_by
    return {
        'id': geste.pk, 'type': geste.type, 'reference': geste.reference, 'date': heure_servie(geste.created_at),
        'par': {'id': auteur.pk, 'nom': nom_affiche(auteur)} if auteur else None,
        'source': lieu_servi(geste.source), 'destination': lieu_servi(geste.destination),
        'installation': chantier, 'remis_a': geste.remis_a, 'note': geste.note, 'lignes': lignes,
        'annulable': bool(le_sien and geste_annulable(geste, inverse)),
        'annule_par_geste_id': inverse.pk if inverse else None, 'annule_geste_id': geste.annulation_de_id,
        'annule_le': heure_servie(inverse.created_at) if inverse else None,
        'a_verifier': sum(1 for ligne in geste.lignes.all() for p in ligne.points.all() if p.regle_le is None)}


def _ligne(ligne):
    return {
        'id': ligne.pk, 'produit_id': ligne.produit_id, 'nom': ligne.produit.nom, 'sku': ligne.produit.sku,
        'quantite': ligne.quantite, 'unite': ligne.produit.unite_stock, 'etat': ligne.etat,
        'numeros_serie': ligne.numeros_serie, 'reste_source': ligne.reste_source,
        'reste_destination': ligne.reste_destination, 'en_tout': ligne.en_tout,
        'a_verifier': any(p.regle_le is None for p in ligne.points.all())}


def bilans_servis(paires):
    """``[(chantier, lignes de bilan)]`` → la forme du bilan, dans le même ordre."""
    chantiers = chantiers_servis([installation for installation, _lignes in paires])
    servis = [{
        'installation': chantiers[installation.pk], 'lignes': [{
            'produit_id': li['produit'].pk, 'nom': li['produit'].nom, 'sku': li['produit'].sku,
            'unite': li['produit'].unite_stock, 'charge': li['charge'], 'pose': li['pose'], 'rendu': li['rendu'],
            'a_rendre': li['a_rendre'], 'emplacement': lieu_servi(li['emplacement'])} for li in lignes],
        'pose_dite': any(li['pose'] for li in lignes)} for installation, lignes in paires]
    return poser_noms_courts(paires[0][0].company_id, servis) if servis else servis
