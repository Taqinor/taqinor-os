"""« Annuler » un geste ou un mouvement saisi à la main (L5 Stock, D7).

Rien n'est effacé ni modifié : l'inverse s'ajoute, lié à ce qu'il annule.
"""
import re

from django.db import transaction
from django.http import Http404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from core.exceptions import ConflitEtat

from .droits_gestes import exiger_le_droit, gestes_lisibles
from .droits_magasin import gere_le_magasin
from .lieux import quantite_du_lieu
from .services_rebut import exiger_l_origine, origine_connue, remettre_de_cote

POSES, RENDUS = ('déjà posé', 'déjà posés'), ('déjà rendu', 'déjà rendus')
RESERVATION = ' La réservation du chantier n’est pas rouverte.'

# Ce que l'application écrit elle-même : l'inverse se fait depuis le document.
NOTES_TOUJOURS_AUTOMATIQUES = ('Stock initial', 'Dotation EPI', 'Restitution EPI', 'NTWMS41')
NOTES_DE_DOCUMENT = (
    'Sortie du lot', 'Sortie — ', 'Consommation', 'Assemblage', 'Démontage', 'Découpe', 'Réception', 'Retour',
    'Livraison', 'Inventaire', 'Comptage cyclique', 'Expédition', 'Mise en consignation', 'Contre-passation',
    'Rapprochement', 'Retrait pièce', 'Prêt équipement', 'Annulation', 'Déplacement', 'Écart de réception',
    'Rebut ordre')
REFERENCE_DE_DOCUMENT = re.compile(
    r'^(INVENTAIRE|SEED-CATALOGUE|CONSIGNATION-|RETOUR-|ANNUL-|CYC-|[A-Z]{2,}-\d{6}-\d{4,})')


def mouvement_annulable(mouvement, annule_par):
    """Ce que le journal et les réponses servent : saisi à la main, pas encore annulé."""
    return annule_par is None and mouvement_manuel(mouvement) and origine_connue(mouvement)


def geste_annulable(geste, inverse):
    """Un geste s'annule une fois ; une annulation ne s'annule pas."""
    return inverse is None and geste.type != geste.Type.ANNULATION


def mouvement_manuel(mouvement):
    """LA règle : ce mouvement a-t-il été saisi à la main, sans document derrière ?
    Une référence libre (« BL-4521 ») reste manuelle ; une casse aussi."""
    from apps.installations.sorties_de_stock import DEBUT_NOTE_POSE
    types = mouvement.TypeMouvement
    if mouvement.type_mouvement not in (types.ENTREE, types.SORTIE, types.AJUSTEMENT, types.REBUT):
        return False
    if mouvement.bin_source_id or mouvement.bin_destination_id or mouvement.unite_logistique_id:
        return False  # poste scanner : casiers et palettes se corrigent là-bas
    contexte = getattr(mouvement, 'contexte', None)
    if contexte is not None and contexte.annulation_de_id:
        return False
    reference, note = mouvement.reference or '', (mouvement.note or '').strip()
    chantier = contexte.installation if contexte is not None else None
    if mouvement.type_mouvement == types.SORTIE and chantier is not None and chantier.reference == reference:
        # Faite pour ce chantier : la note est libre au magasin ; seule la pose écrit la sienne.
        return not note.startswith((DEBUT_NOTE_POSE, f'Consommation chantier {reference}'))
    if note.startswith(NOTES_TOUJOURS_AUTOMATIQUES):
        return False
    if not reference or reference == 'REBUT' or note.startswith('Rebut ('):
        return True
    if note.startswith(NOTES_DE_DOCUMENT):
        return False
    return not REFERENCE_DE_DOCUMENT.match(reference)


def _a(instant, avec_le_jour=False):
    return timezone.localtime(instant).strftime('%d/%m/%Y à %H:%M' if avec_le_jour else '%H:%M')


def _impossible(manque, quantite, nom, etat):
    if quantite == 1:
        return ConflitEtat(f'Impossible : « {nom} » est {etat[0]}.')
    verbe, mot = ('est', etat[0]) if manque == 1 else ('sont', etat[1])
    return ConflitEtat(f'Impossible : {manque} de ces {quantite} « {nom} » {verbe} {mot}.')


def _parti(lieu):
    return f'sorti de « {lieu.nom} » entre-temps', f'sortis de « {lieu.nom} » entre-temps'


def _reste_au_lieu(company, produit, lieu):
    """Ce que le lieu peut rendre ; le mis de côté est au dépôt, intouchable."""
    from .services_wms import quantite_en_quarantaine
    cote = quantite_en_quarantaine(company, produit=produit) if lieu.is_principal else 0
    return max(quantite_du_lieu(produit, lieu.pk) - cote, 0)


@transaction.atomic
def annuler_un_geste(*, company, user, pk):
    """Le geste inverse, lié. L'auteur annule le sien, le magasin les annule tous."""
    from .models import GesteStock
    from .services_gestes import ecrire_geste, verrouiller_les_articles
    from .services_series import exiger_numeros_intacts
    geste = gestes_lisibles(company, user).filter(pk=pk).select_related('source', 'destination', 'installation').first()
    if geste is None:
        raise Http404
    GesteStock.objects.select_for_update(of=('self',)).get(pk=geste.pk)
    if not gere_le_magasin(user):
        if geste.created_by_id != user.pk:
            raise PermissionDenied('Seul son auteur ou le magasin annule ce geste.')
        exiger_le_droit(company, user, geste.installation)
    if geste.type == GesteStock.Type.ANNULATION:
        raise ConflitEtat('Une annulation ne s’annule pas : refaites le geste.')
    deja = GesteStock.objects.filter(annulation_de=geste).first()
    if deja is not None:
        raise ConflitEtat(f'Ce geste est déjà annulé (à {_a(deja.created_at)}).')
    lignes = list(geste.lignes.select_related('transfert').order_by('pk'))
    demandes = verrouiller_les_articles(
        company, [{'produit': li.produit_id, 'quantite': li.quantite} for li in lignes])
    exiger_numeros_intacts(geste, lignes)
    _reprendre_l_abime(geste, lignes, user)
    _exiger_encore_la(geste, demandes, lignes)
    _fermer_les_points(company, user, ligne_geste__geste=geste)
    return ecrire_geste(
        company=company, user=user, type=GesteStock.Type.ANNULATION, source=geste.destination,
        destination=geste.source, demandes=demandes, installation=geste.installation, annulation_de=geste,
        note=f'Annulation de {geste.reference} de {_a(geste.created_at)}', lignes=[{
            'produit': li.produit_id, 'quantite': li.quantite, 'parti': _parti_du_depart(li), 'etat': li.etat,
            'numeros_serie': li.numeros_serie} for li in lignes])


def _parti_du_depart(ligne):
    """Ce que le lieu de départ a vraiment perdu (moins que la ligne après un dépassement)."""
    return ligne.transfert.quantite if ligne.transfert else ligne.quantite


def _encore_du_chargement(geste):
    """``{article: ligne de bilan}`` : ``encore`` = ce que son chantier devrait
    en moins sans CE chargement. Ce qui l'a suivi ne compte pas pour lui."""
    from .bilan_chantier import a_rendre_du_lieu
    if geste.type != geste.Type.CHARGEMENT or not geste.installation_id:
        return {}
    avec = a_rendre_du_lieu(geste.company, geste.installation, geste.destination)
    sans = a_rendre_du_lieu(geste.company, geste.installation, geste.destination, sauf_geste=geste)
    return {pk: {**ligne, 'encore': ligne['a_rendre'] - (sans[pk]['a_rendre'] if pk in sans else 0)}
            for pk, ligne in avec.items()}


def _du_aux_chantiers(geste, demandes):
    """``{article: quantité}`` que des chantiers devraient encore rendre de la
    camionnette, comme si CE chargement n'avait jamais eu lieu."""
    from .camionnettes_chargees import portages
    if geste.type != geste.Type.CHARGEMENT:
        return {}
    portes = portages(geste.company, {p.pk for p in demandes}, {geste.destination_id}, sauf_geste=geste)
    return {produit: sum(portage.par_chantier().values()) for (produit, _lieu), portage in portes.items()}


def _exiger_encore_la(geste, demandes, lignes):
    du_chantier, du = _encore_du_chargement(geste), _du_aux_chantiers(geste, demandes)
    for produit, quantite in demandes.items():
        repris = quantite
        if geste.destination.is_principal:
            repris = sum(_parti_du_depart(li) for li in lignes if li.produit_id == produit.pk)
        reste, etat = _reste_au_lieu(geste.company, produit, geste.destination), _parti(geste.destination)
        bilan = du_chantier.get(produit.pk)
        if bilan is not None and bilan['encore'] < min(reste, repris):
            reste, etat = bilan['encore'], POSES if bilan['pose'] else RENDUS if bilan['rendu'] else etat
        elif bilan is not None and reste < repris and bilan['pose'] >= repris - reste:
            etat = POSES
        elif reste - du.get(produit.pk, 0) < repris <= reste:
            # Ce qui resterait ne couvrirait plus ce que des chantiers doivent rendre.
            reste = max(reste - du[produit.pk], 0)
        if reste < repris:
            raise _impossible(repris - reste, repris, produit.nom, etat)


def _reprendre_l_abime(geste, lignes, user):
    """Lève ce que CE retour avait mis de côté ; refusé si le magasin l'a déjà traité."""
    from .models_wms import BlocageQualite
    from .services_wms import lever_quarantaine
    abimes = sum(_parti_du_depart(li) for li in lignes if li.etat == li.Etat.ABIME)
    if not abimes or geste.type != geste.Type.RETOUR:
        return
    blocages = list(BlocageQualite.objects.select_for_update(of=('self',)).filter(
        company=geste.company, motif__contains=f'({geste.reference})',
        statut=BlocageQualite.Statut.EN_QUARANTAINE).order_by('pk'))
    if sum(b.quantite for b in blocages) < abimes:
        raise ConflitEtat('Impossible : le matériel abîmé de ce retour a déjà été traité.')
    for blocage in blocages:
        lever_quarantaine(blocage=blocage, user=user)


@transaction.atomic
def annuler_un_mouvement(*, company, user, pk):
    """Le mouvement inverse, lié. Seul le magasin, et seulement une saisie à la main."""
    from .models import ContexteMouvement, EmplacementStock, MouvementStock
    if not gere_le_magasin(user):
        raise PermissionDenied('Seul le magasin annule un mouvement.')
    mouvement = MouvementStock.objects.select_for_update(of=('self',)).filter(company=company, pk=pk).first()
    if mouvement is None:
        raise Http404
    deja = ContexteMouvement.objects.filter(annulation_de=mouvement).select_related('mouvement').first()
    if deja is not None:
        raise ConflitEtat(f'Ce mouvement est déjà annulé (à {_a(deja.mouvement.date)}).')
    if not mouvement_manuel(mouvement):
        raise ConflitEtat('Ce mouvement vient d’un document : corrigez-le depuis ce document.')
    exiger_l_origine(mouvement)
    contexte = getattr(mouvement, 'contexte', None)
    lieu = (contexte.emplacement if contexte is not None else None) or EmplacementStock.objects.filter(
        company=company, is_principal=True).first()
    inverse = _ecrire_l_inverse(mouvement, lieu, contexte, user)
    _fermer_les_points(company, user, mouvement=mouvement)
    return inverse


def _fermer_les_points(company, user, **de_quoi):
    """Ce qu'on annule n'est plus à regarder : ses points encore ouverts sont fermés."""
    from .models import PointAVerifier
    PointAVerifier.objects.filter(company=company, regle_le__isnull=True, **de_quoi).update(
        regle_le=timezone.now(), regle_par=user, note_reglement='annulé')


def _phrase_promesse(installation, rouvert):
    if installation is None:
        return ''
    if not rouvert:
        return RESERVATION
    return f' {rouvert} {"redevient promis" if rouvert == 1 else "redeviennent promis"} à ce chantier.'


def _rendu_au_lieu(contexte, lieu, ecart):
    """Ce que ce lieu retrouve : ce qu'il avait vraiment perdu ; le reste est au
    dépôt principal, qui se déduit du total."""
    from .services_sortie import solde_retenu
    if ecart <= 0 or lieu is None or lieu.is_principal:
        return ecart
    return min(ecart, solde_retenu(contexte, lieu.pk).get('perdu', ecart))


def _phrase_du_lieu(lieu, ecart, rendu):
    if lieu is None:
        return ''
    if ecart < 0:
        return f', repris à « {lieu.nom} »'
    if not rendu:
        return ', remis au dépôt principal'
    if rendu < ecart:
        return f', {rendu} remis à « {lieu.nom} » et {ecart - rendu} au dépôt principal'
    return f', remis à « {lieu.nom} »'


def _ce_qui_est_annule(mouvement, lieu, ecart, rendu):
    return (f'Annulation {ecart:+d} : {mouvement.get_type_mouvement_display().lower()} du {_a(mouvement.date, True)}'
            f'{_phrase_du_lieu(lieu, ecart, rendu)}.')


def _soldes(ventilation):
    return [{'emplacement_id': li['emplacement_id'], 'nom': li['emplacement_nom'], 'quantite': int(li['quantite'])}
            for li in ventilation if li['emplacement_id'] is not None]


def _ecrire_l_inverse(mouvement, lieu, contexte, user):
    """Article verrouillé, puis ce que le lieu peut rendre, puis l'écriture. Une
    sortie faite pour un chantier lui redevient promise."""
    from apps.installations.promesse_du_magasin import a_rouvrir, rouvrir
    from .models import ContexteMouvement, Produit
    from .services import credit_emplacement_destination, record_stock_movement, stock_breakdown
    from .services_sortie import rendre_les_numeros
    company, installation = mouvement.company, contexte and contexte.installation
    produit = Produit.objects.select_for_update(of=('self',)).get(company=company, pk=mouvement.produit_id)
    ecart = mouvement.quantite_avant - mouvement.quantite_apres  # l'inverse de ce qu'il a fait
    reste = _reste_au_lieu(company, produit, lieu) if ecart < 0 and lieu is not None else -ecart
    if reste < -ecart:
        raise _impossible(-ecart - reste, -ecart, produit.nom, _parti(lieu))
    types = mouvement.TypeMouvement
    type_inverse = types.ENTREE if ecart > 0 else types.SORTIE
    if mouvement.type_mouvement == types.AJUSTEMENT and (lieu is None or lieu.is_principal):
        type_inverse = types.AJUSTEMENT
    rendu = _rendu_au_lieu(contexte, lieu, ecart)
    rouvert = a_rouvrir(installation, mouvement)
    inverse = record_stock_movement(
        company=company, produit=produit, type_mouvement=type_inverse, quantite=abs(ecart),
        quantite_avant=produit.quantite_stock, quantite_apres=produit.quantite_stock + ecart,
        reference=f'ANNUL-{mouvement.pk}', created_by=user, emplacement_source=lieu if ecart < 0 else None,
        note=f'{_ce_qui_est_annule(mouvement, lieu, ecart, rendu)}{_phrase_promesse(installation, rouvert)}')
    credit_emplacement_destination(company, produit, lieu, rendu)
    remettre_de_cote(contexte, lieu, produit, user)
    rendre_les_numeros(mouvement, contexte, lieu)
    ContexteMouvement.objects.create(
        company=company, mouvement=inverse, annulation_de=mouvement, installation=installation,
        emplacement=lieu, soldes=_soldes(stock_breakdown(produit)))
    if rouvert:
        rouvrir(installation, mouvement, rouvert, user)
    return inverse


def retirer_des_articles(company, user, articles, entrees):
    """Reprend l'entrée de chaque article et l'archive, en une écriture par article.

    ``entrees`` : ``{article: son seul mouvement}``. À appeler articles
    verrouillés, dont on sait que rien d'autre ne les cite (aucun lieu, aucune
    mise de côté) : tout est donc au dépôt principal.
    """
    from .models import ContexteMouvement, EmplacementStock, MouvementStock
    from .services import profils_saisonniers_index, record_stock_movement, stock_breakdown_map
    depot = EmplacementStock.objects.filter(company=company, is_principal=True).first()
    profils, inverses = profils_saisonniers_index(company), []
    for article in articles:
        article.company, article.profils_lus, champs = company, profils, []
        entree = entrees.get(article.pk)
        if entree is not None:
            ecart = entree.quantite_avant - entree.quantite_apres
            reste = article.quantite_stock + ecart
            if reste < 0:
                raise _impossible(-reste, -ecart, article.nom, _parti(depot))
            inverses.append((entree, record_stock_movement(
                company=company, produit=article, type_mouvement=MouvementStock.TypeMouvement.SORTIE,
                quantite=-ecart, quantite_avant=article.quantite_stock, quantite_apres=reste,
                reference=f'ANNUL-{entree.pk}', created_by=user, emplacement_source=depot,
                note=_ce_qui_est_annule(entree, depot, ecart, ecart), save_produit=False,
                verrouiller_produit=False)))
            article.quantite_stock, champs = reste, ['quantite_stock']
        if not article.is_archived:
            article.is_archived = True
            champs.append('is_archived')
        if champs:
            article.save(update_fields=champs)
    ventilation = stock_breakdown_map(company) if inverses else {}
    ContexteMouvement.objects.bulk_create([
        ContexteMouvement(company=company, mouvement=inverse, annulation_de=entree, emplacement=depot,
                          soldes=_soldes(ventilation[inverse.produit_id])) for entree, inverse in inverses])
