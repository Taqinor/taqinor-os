"""« Charger » et « Rendre » (L5 Stock, D8 et D9) : un geste déplace plusieurs articles
entre deux lieux, tout ou rien. Le total de la société ne change jamais :
chaque ligne s'écrit par un ``TransfertStock``, aucun mouvement.
"""
from django.db import transaction
from rest_framework.exceptions import ValidationError

from core.conflit_etat import ConflitEtat

from .camionnettes_chargees import imputer_un_retour
from .droits_gestes import exiger_le_droit
from .droits_magasin import gere_le_magasin
from .lieux import est_camionnette, quantite_du_lieu, soldes_par_lieu
from .services_a_verifier import Depassement, depassements, inscrire_point

SEUIL_DEPASSE = ("Ce transfert dépasse le seuil d'approbation de la société : "
                 'exécutez la demande de transfert approuvée.')


def nom_du_chantier(installation):
    """Le client, à défaut la référence : le nom que l'écran affiche."""
    from apps.installations.nom_client import nom_affiche_client
    client = installation.client
    return (nom_affiche_client(client.prenom, client.nom) if client else '') or installation.reference


@transaction.atomic
def charger(*, company, user, source, destination, lignes, installation=None, intervention=None,
            remis_a='', note='', accepter_depassement=False):
    """Du dépôt vers une camionnette. ``lignes`` : ``[{produit, quantite, numeros_serie}]``."""
    from .models import GesteStock, PointAVerifier
    from .selectors_a_charger import effacer_preparations
    from apps.installations.promesse_du_magasin import verrouiller_le_chantier
    exiger_le_droit(company, user, installation)
    exiger_chantier_ouvert(installation)
    if not est_camionnette(destination):
        raise ConflitEtat(f'« {destination.nom} » n’est pas une camionnette : choisissez celle à charger.')
    verrouiller_le_chantier(installation)
    demandes = verrouiller_les_articles(company, lignes)
    exiger_deplacable(company, demandes, source, destination)
    lecteur = None if accepter_depassement else user  # un refus tait les chantiers non lus
    trop = depassements(company, demandes, source, installation, lecteur)
    if trop and not accepter_depassement:
        raise Depassement(trop)
    geste = ecrire_geste(
        company=company, user=user, type=GesteStock.Type.CHARGEMENT, source=source, destination=destination,
        lignes=lignes, demandes=demandes, installation=installation, intervention=intervention,
        remis_a=remis_a, note=note)
    signaler_les_depassements(geste, demandes, trop, PointAVerifier.Type.CHARGEMENT_AU_DELA)
    if installation is not None:
        # Ce qui est monté dans la camionnette n'est plus « à préparer ».
        effacer_preparations(installation, [produit.pk for produit in demandes])
    return geste


@transaction.atomic
def rendre(*, company, user, source, destination, lignes, installation=None, note='', accepter_depassement=False):
    """D'une camionnette vers le dépôt. L'abîmé rentre aussi, mis de côté :
    compté en stock, pas disponible. ``lignes`` : ``[{produit, quantite, etat, note}]``."""
    from .models import GesteStock, LigneGeste, PointAVerifier
    exiger_le_droit(company, user, installation)
    exiger_chantier_ouvert(installation)
    if not est_camionnette(source):
        raise ConflitEtat(f'« {source.nom} » n’est pas une camionnette : choisissez celle à vider.')
    if not destination.is_principal and any(li.get('etat') == LigneGeste.Etat.ABIME for li in lignes):
        # Le mis de côté se compte au dépôt principal : ailleurs, rien ne le retiendrait.
        raise ConflitEtat('Le matériel abîmé se rend au dépôt principal : choisissez-le comme arrivée.')
    demandes = verrouiller_les_articles(company, lignes)
    exiger_deplacable(company, demandes, source, destination)
    if installation is None:
        note = '\n'.join(filter(None, (note, imputer_un_retour(company, demandes, source))))
    lecteur = None if accepter_depassement else user
    trop = _au_dela_du_reste(company, demandes, source, installation, lecteur)
    if trop and not accepter_depassement:
        refus = Depassement(trop)
        refus.detail['detail'] = refus.detail['detail'].replace('ce qui est libre', 'ce qui restait à rendre')
        raise refus
    geste = ecrire_geste(
        company=company, user=user, type=GesteStock.Type.RETOUR, source=source, destination=destination,
        lignes=lignes, demandes=demandes, installation=installation, note=note)
    signaler_les_depassements(geste, demandes, trop, PointAVerifier.Type.RETOUR_AU_DELA)
    _controler_le_retour(geste)
    return geste


def _au_dela_du_reste(company, demandes, source, installation, lecteur=None):
    """Les articles rendus au-delà du reste du chantier ou de la camionnette, forme du 409."""
    from .bilan_chantier import a_rendre_du_lieu
    from .camionnettes_chargees import charge_pour_les_autres, dont_charges_pour
    from .profil_article import poser_noms_courts
    restes = a_rendre_du_lieu(company, installation, source) if installation is not None else {}
    pour_les_autres = charge_pour_les_autres(company, demandes, source, installation) if installation else {}
    trop = []
    for produit, demande in demandes.items():
        au_lieu = quantite_du_lieu(produit, source.pk)
        reste = au_lieu if installation is None else restes.get(produit.pk, {}).get('a_rendre', 0)
        if demande <= min(reste, au_lieu):
            continue
        phrase = f'Il ne restait que {reste} à rendre.' if reste else 'Il ne restait rien à rendre.'
        autres = pour_les_autres.get(produit.pk)
        compte = f'« {source.nom} » en compte {au_lieu}'
        compte += f', dont {dont_charges_pour(company, autres, lecteur)}.' if autres else '.'
        if au_lieu < reste or installation is None:
            phrase = compte
        elif autres:
            phrase = f'{phrase} {compte}'
        trop.append({'produit_id': produit.pk, 'nom': produit.nom, 'demande': demande, 'au_lieu': au_lieu,
                     'disponible': reste, 'promis_a': [], 'message': phrase})
    return poser_noms_courts(company.pk, trop)


def motif_abime(geste):
    """La référence du geste y reste : son annulation retrouve ce qu'il a mis de côté."""
    de = nom_du_chantier(geste.installation) if geste.installation else geste.source.nom
    return f'Abîmé, rendu de {de} ({geste.reference})'


def _controler_le_retour(geste):
    """L'abîmé est mis de côté, pour ce qui a vraiment quitté la camionnette (le
    reste est dans le point « au-delà ») ; ce que le terrain rend se recompte au magasin (D12)."""
    from .models import LigneGeste, PointAVerifier
    from .services_wms import mettre_en_quarantaine
    par_le_terrain = not gere_le_magasin(geste.created_by)
    for ligne in geste.lignes.select_related('produit', 'transfert'):
        if ligne.etat == LigneGeste.Etat.ABIME and ligne.transfert.quantite:
            mettre_en_quarantaine(company=geste.company, produit=ligne.produit, quantite=ligne.transfert.quantite,
                                  user=geste.created_by, motif=motif_abime(geste))
        if par_le_terrain:
            inscrire_point(
                company=geste.company, type=PointAVerifier.Type.RETOUR_A_CONTROLER, produit=ligne.produit,
                message=f'{ligne.quantite} × {ligne.produit.nom} rendu(s) de « {geste.source.nom} » : à recompter.',
                quantite=ligne.quantite, user=geste.created_by, emplacement=geste.destination,
                installation=geste.installation, ligne_geste=ligne)


def est_ferme(installation):
    """Annulé ou clôturé : plus aucun geste ne se fait pour lui."""
    return installation.annule or installation.canonical_statut(installation.statut) == installation.Statut.CLOTURE


def exiger_chantier_ouvert(installation):
    if installation is not None and est_ferme(installation):
        raise ConflitEtat(f'Le chantier {nom_du_chantier(installation)} est '
                          f'{"annulé" if installation.annule else "clôturé"}.')


def verrouiller_les_articles(company, lignes):
    """``{produit verrouillé: quantité cumulée}``, verrous pris dans l'ordre des
    ids : deux gestes croisés ne se bloquent jamais l'un l'autre."""
    from .models import Produit
    cumul = {}
    for ligne in lignes:
        cumul[ligne['produit']] = cumul.get(ligne['produit'], 0) + ligne['quantite']
    produits = list(Produit.objects.select_for_update(of=('self',)).filter(
        company=company, pk__in=cumul).order_by('pk'))
    inconnus = sorted(set(cumul) - {p.pk for p in produits})
    if inconnus:
        raise ValidationError({'lignes': [f'Article inconnu : {inconnus[0]}.']})
    return {p: cumul[p.pk] for p in produits}


def exiger_deplacable(company, demandes, source, destination):
    """Ce qu'aucune confirmation n'ouvre : même lieu, seuil d'approbation de la
    société, matériel mis de côté (il est au dépôt, compté mais intouchable)."""
    from .services_wms import quantite_en_quarantaine, transfert_exige_approbation
    if source.pk == destination.pk:
        raise ConflitEtat('Le départ et l’arrivée sont le même lieu.')
    for produit, demande in demandes.items():
        if transfert_exige_approbation(company, produit, demande, source_id=source.pk, destination_id=destination.pk):
            raise ConflitEtat(SEUIL_DEPASSE)
        cote = quantite_en_quarantaine(company, produit=produit) if source.is_principal else 0
        permis = max(quantite_du_lieu(produit, source.pk) - cote, 0)
        if cote and demande > permis:
            raise ConflitEtat(f'« {produit.nom} » : {cote} mis de côté, {permis} seulement peuvent partir.')


def ecrire_geste(*, company, user, type, source, destination, lignes, demandes, **champs):
    """L'en-tête, puis chaque ligne avec son déplacement et les soldes lus après."""
    from apps.installations import series_du_depot
    from apps.ventes.utils.references import create_with_reference

    from .models import GesteStock, LigneGeste
    from .services_series import exiger_numeros
    prefixe = {GesteStock.Type.CHARGEMENT: 'CHG', GesteStock.Type.RETOUR: 'RET'}.get(type, 'ANN')
    geste = create_with_reference(GesteStock, prefixe, company, lambda reference: GesteStock.objects.create(
        company=company, reference=reference, type=type, source=source, destination=destination,
        created_by=user, **champs))
    produits = {p.pk: p for p in demandes}
    installation = champs.get('installation')
    for ligne in lignes:
        produit = produits[ligne['produit']]
        if type != GesteStock.Type.ANNULATION:
            exiger_numeros(company.pk, produit.pk, ligne.get('numeros_serie'), type,
                           installation and installation.pk, source, destination, lecteur=user)
        transfert = _deplacer(geste, produit, ligne['quantite'], ligne.get('parti'))
        soldes = soldes_par_lieu(produit)
        promis = series_du_depot.avant_le_geste(company.pk, produit.pk, ligne.get('numeros_serie'))
        LigneGeste.objects.create(
            geste=geste, produit=produit, quantite=ligne['quantite'], transfert=transfert,
            etat=ligne.get('etat') or LigneGeste.Etat.BON, note=ligne.get('note') or '',
            numeros_serie=ligne.get('numeros_serie') or [], promis_avant=promis, reste_source=soldes.get(source.pk, 0),
            reste_destination=soldes.get(destination.pk, 0), en_tout=produit.quantite_stock)
    series_du_depot.noter_le_geste(geste, lignes)
    return geste


def _deplacer(geste, produit, quantite, arrivee=None):
    """Un ``TransfertStock``. Quand le lieu n'en compte pas assez (dépassement
    confirmé), le départ s'arrête à zéro, l'arrivée reçoit la quantité réelle et
    le transfert retient ce qui est vraiment parti ; l'annulation le rend
    (``arrivee``), ni plus ni moins."""
    from .models import StockEmplacement, TransfertStock
    from .services import transfer_stock
    company, source, destination = geste.company, geste.source, geste.destination
    arrivee, au_lieu = quantite if arrivee is None else arrivee, quantite_du_lieu(produit, source.pk)
    if arrivee == quantite <= au_lieu:
        # Seuil d'approbation déjà opposé sur le cumul (``exiger_deplacable``) ;
        # une annulation, elle, ne fait que remettre en place.
        return transfer_stock(
            company=company, user=geste.created_by, produit_id=produit.pk, source_id=source.pk,
            destination_id=destination.pk, quantite=quantite, note=geste.reference, demande_approuvee=True)
    for lieu, ecart in ((source, -quantite), (destination, arrivee)):
        if lieu.is_principal:
            continue  # déduit du total, jamais enregistré
        solde, _ = StockEmplacement.objects.select_for_update().get_or_create(
            company=company, produit=produit, emplacement=lieu, defaults={'quantite': 0})
        solde.quantite = max(solde.quantite + ecart, 0)
        solde.save(update_fields=['quantite'])
    return TransfertStock.objects.create(
        company=company, produit=produit, source=source, destination=destination, note=geste.reference,
        quantite=quantite if source.is_principal else min(quantite, au_lieu), created_by=geste.created_by)


def signaler_les_depassements(geste, demandes, trop, type_point):
    """Un point « à vérifier » par article passé quand même, sur sa dernière ligne."""
    produits = {p.pk: p for p in demandes}
    dernieres = {ligne.produit_id: ligne for ligne in geste.lignes.order_by('pk')}
    for t in trop:
        produit = produits[t['produit_id']]
        inscrire_point(
            company=geste.company, type=type_point, produit=produit, user=geste.created_by,
            message=f'{geste.get_type_display()} de {t["demande"]} × {produit.nom} : {t["message"]}',
            quantite=t['demande'] - min(t['au_lieu'], t['disponible']), emplacement=geste.source,
            installation=geste.installation, ligne_geste=dernieres[produit.pk])
