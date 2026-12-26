"""Suppression d'un chantier — le directeur peut tout (règle fondateur du
03/12/2026).

Le seuil AUD304 (``views.installation.raison_blocage_suppression_chantier`` :
pas de suppression au-delà de « Planifié ») est un gel PAR STATUT : une règle
de l'équipe, que le Directeur passe outre (``core.passe_outre``). Son
refus lui revient marqué, avec en ``passe_outre_effet`` ce qui disparaît avec
le chantier ; sur son oui (en-tête), le chantier est supprimé par le même
chemin que pour les premières étapes, et le passe-outre est inscrit au journal
dans la même transaction.

Ce qui ne se passe JAMAIS outre, parce que ce n'est pas un statut mais la
cohérence du stock, du parc et des actes : du matériel sorti du stock pour le
chantier et pas revenu, des équipements du parc rattachés, des actes du
dossier contractuel émis ou signés. Ces refus (409 sans marque) nomment ce qui
retient et le geste qui le lève.
"""
from .models import Installation

#: Seul modèle dont la protection retient un chantier (``on_delete`` =
#: ``documents.proteger_actes_engages``) ; lu par son étiquette, jamais importé.
_LABEL_ACTE = 'documents.ActeContractuel'


def _est_acte(objet):
    return getattr(getattr(objet, '_meta', None), 'label', '') == _LABEL_ACTE


def _quantite_lisible(qte):
    """« 3 » plutôt que « 3.00 », « 2,5 » pour une quantité décimale."""
    texte = f'{qte.normalize():f}' if hasattr(qte, 'normalize') else str(qte)
    return texte.replace('.', ',')


def materiel_sorti_non_retourne(installation):
    """Matériel SORTI du stock AU NOM DU CHANTIER et pas encore revenu.

    Compte les seules sorties PROPRES au chantier : la consommation terrain
    F11 validée (``stock_applique``) et la consommation N14 au passage
    « Installé » (référence + note du chantier), moins les retours de
    matériel VALIDÉS. Les sorties du magasin faites pour le chantier comptent
    aussi : pour un article, c'est le plus grand de « consommé » et « sorti »
    (les mêmes unités ne comptent pas deux fois). Jamais les sorties de la VENTE (BC, facture, livraison
    sous les références du devis) : elles appartiennent à la vente, qui
    survit au chantier. Rend ``[(libellé produit, quantité)]`` des seuls
    soldes > 0, triés par libellé."""
    from decimal import Decimal
    from django.db.models import Sum
    from apps.stock.selectors import mouvements_par_reference
    from apps.stock.services import mouvement_type_sortie
    from apps.stock.services_sortie import libelles_des_articles, sorties_retenues
    from .models import ConsommationLigne
    from .models_retour_materiel import RetourMateriel, RetourMaterielLigne
    from .services import _note_consommation_n14
    from .sorties_de_stock import DEBUT_NOTE_POSE

    champs = ('produit_id', 'produit__sku', 'produit__nom')
    sources = (
        (ConsommationLigne.objects.filter(
            consommation__intervention__installation=installation,
            stock_applique=True), 'quantite_utilisee', 1),
        (mouvements_par_reference(installation.company, installation.reference)
         .filter(type_mouvement=mouvement_type_sortie(),
                 note=_note_consommation_n14(installation)), 'quantite', 1),
        (RetourMaterielLigne.objects.filter(
            retour__installation=installation,
            retour__statut=RetourMateriel.Statut.VALIDE), 'quantite', -1),
    )
    soldes, libelles = {}, {}
    for qs, champ, signe in sources:
        for ligne in qs.values(*champs).annotate(total=Sum(champ)):
            pid = ligne['produit_id']
            if pid is None:
                continue
            libelles[pid] = ligne['produit__sku'] or ligne['produit__nom'] or str(pid)
            soldes[pid] = soldes.get(pid, Decimal('0')) + signe * Decimal(
                str(ligne['total'] or 0))
    mouvements = {}
    for _chantier, pid, _note, quantite in sorties_retenues(
            [installation], DEBUT_NOTE_POSE, {_note_consommation_n14(installation)}):
        mouvements[pid] = mouvements.get(pid, 0) + quantite
    consommes = dict(soldes)
    for pid, qte in _retours_valides(installation).items():
        consommes[pid] = consommes.get(pid, 0) + qte
    for pid, qte in mouvements.items():
        ecart = Decimal(qte) - consommes.get(pid, 0)
        if ecart > 0:
            soldes[pid] = soldes.get(pid, Decimal('0')) + ecart
    libelles.update(libelles_des_articles(installation.company, set(soldes) - set(libelles)))
    return sorted(((libelles[pid], qte) for pid, qte in soldes.items()
                   if qte > 0), key=lambda paire: paire[0])


def _retours_valides(installation):
    """``{article: quantité revenue}`` par les retours de matériel validés."""
    from django.db.models import Sum
    from .models_retour_materiel import RetourMateriel, RetourMaterielLigne
    return {pid: total or 0 for pid, total in RetourMaterielLigne.objects.filter(
        retour__installation=installation, retour__statut=RetourMateriel.Statut.VALIDE,
        produit__isnull=False).values_list('produit_id').annotate(Sum('quantite'))}


def message_actes_engages(actes):
    """Refus d'un chantier dont des actes du dossier contractuel sont émis ou
    signés : NOMME les actes et dit quoi faire. ``actes`` : les instances que
    porte le ``ProtectedError`` (lues par leurs seuls attributs)."""
    noms = []
    for acte in sorted(actes, key=lambda a: getattr(a, 'pk', 0) or 0):
        libelle_type = (acte.get_type_display()
                        if hasattr(acte, 'get_type_display') else '')
        statut = (acte.get_statut_display().lower()
                  if hasattr(acte, 'get_statut_display') else '')
        nom = ' — '.join(p for p in (getattr(acte, 'reference', '') or '',
                                     libelle_type) if p) or str(acte)
        noms.append(f'{nom} ({statut})' if statut else nom)
    return (
        'Ce chantier porte des actes du dossier contractuel émis ou signés : '
        f"{', '.join(noms)}. Ils ne se suppriment pas avec lui : rouvrez "
        "d'abord chacun d'eux depuis le dossier contractuel du chantier (un "
        "acte signé ne se rouvre que par le Directeur), puis supprimez le "
        "chantier — ou annulez le chantier pour tout conserver.")


def _actes_engages(inst):
    """Actes émis/signés qui refuseraient la suppression, lus par un essai à
    blanc du collecteur de Django (rien n'est supprimé) — la règle reste
    celle de ``documents.proteger_actes_engages``, jamais recopiée ici."""
    from django.db import router
    from django.db.models import ProtectedError
    from django.db.models.deletion import Collector
    collecteur = Collector(using=router.db_for_write(Installation, instance=inst))
    try:
        collecteur.collect([inst])
    except ProtectedError as exc:
        return [o for o in exc.protected_objects if _est_acte(o)]
    return []


def raisons_suppression_impossible(inst):
    """Raisons NON franchissables de supprimer un chantier, Directeur compris.
    Chacune nomme ce qui retient et le geste qui le lève. Liste vide : rien ne
    retient."""
    raisons = []
    sorti = materiel_sorti_non_retourne(inst)
    if sorti:
        detail = ', '.join(f'{_quantite_lisible(qte)} × {libelle}'
                           for libelle, qte in sorti)
        raisons.append(
            "Du matériel est sorti du stock pour ce chantier et n'y est pas "
            f"revenu ({detail}) : enregistrez son retour au stock (« Retour "
            "de matériel » du chantier) avant de le supprimer — ou annulez le "
            "chantier si ce matériel est posé chez le client.")
    nb_equipements = inst.equipements.count()
    if nb_equipements:
        raisons.append(
            f"{nb_equipements} équipement(s) du parc (numéros de série, "
            "garanties) sont rattachés à ce chantier : retirez-les du parc "
            "depuis leur fiche avant de supprimer le chantier — ou annulez le "
            "chantier pour les garder.")
    actes = _actes_engages(inst)
    if actes:
        raisons.append(message_actes_engages(actes))
    return raisons


def _existe(inst, accesseur):
    """Fiche liée en un-à-un (recette, pack de remise…) présente ?"""
    from django.core.exceptions import ObjectDoesNotExist
    try:
        return getattr(inst, accesseur) is not None
    except ObjectDoesNotExist:
        return False


def _compter(morceaux, nombre, un, plusieurs):
    if nombre:
        morceaux.append(f'{nombre} {un if nombre == 1 else plusieurs}')


def effet_suppression_chantier(inst):
    """La conséquence annoncée au Directeur avant son oui
    (``passe_outre_effet``) : ce qui disparaît avec le chantier, ce qui en est
    seulement détaché, et ce qui ne bouge pas."""
    part = []
    _compter(part, inst.interventions.count(), 'intervention', 'interventions')
    for accesseur, libelle in (('commissioning_record', 'la fiche de recette'),
                               ('recette_pompage', 'la recette pompage'),
                               ('handover_pack', 'le pack de remise')):
        if _existe(inst, accesseur):
            part.append(libelle)
    for qs, un, plusieurs in (
            (inst.jalons, 'jalon', 'jalons'),
            (inst.inst_documents, 'document de projet', 'documents de projet'),
            (inst.livraisons, 'livraison', 'livraisons'),
            (inst.retours_materiel, 'retour de matériel', 'retours de matériel'),
            (inst.reservations.filter(active=True, consomme=False),
             'réservation de stock (libérée)', 'réservations de stock (libérées)'),
            (inst.reserves_chantier, 'réserve', 'réserves'),
            (inst.actes_contractuels,
             'acte brouillon ou annulé du dossier contractuel',
             'actes brouillons ou annulés du dossier contractuel')):
        _compter(part, qs.count(), un, plusieurs)
    if _existe(inst, 'production_warranty') or inst.production_readings.exists():
        part.append('la garantie et les relevés de production (supervision)')
    part.append("l'historique du chantier")
    detaches = []
    for nombre, un, plusieurs in (
            (inst.tickets.count(), 'ticket SAV', 'tickets SAV'),
            (inst.contrats_maintenance.count(),
             'contrat de maintenance', 'contrats de maintenance'),
            (inst.bons_commande_livraison_directe.count()
             + inst.bons_commande_besoin_origine.count(),
             'bon de commande fournisseur', 'bons de commande fournisseur'),
            (inst.demandes_achat.count(), "demande d'achat", "demandes d'achat"),
            (inst.dossiers_reglementaires_ventes.count(),
             'dossier réglementaire', 'dossiers réglementaires')):
        _compter(detaches, nombre, un, plusieurs)
    texte = (f"Le chantier {inst.reference} sera supprimé définitivement, "
             f"avec {', '.join(part)}.")
    if detaches:
        texte += f" Resteront, détachés de tout chantier : {', '.join(detaches)}."
    texte += (" Le devis, ses factures et ses paiements ne changent pas ; les "
              "mouvements déjà passés restent au journal de stock.")
    # APOD15 — l'abonnement de supervision ne part pas en cascade (il porte
    # l'identifiant du chantier, pas une clé) : il est résilié, et c'est dit.
    from apps.monitoring.services import abonnements_actifs_installation
    actifs = abonnements_actifs_installation(inst.company, inst.pk).count()
    if actifs == 1:
        texte += " Enfin, l'abonnement de supervision actif sera résilié."
    elif actifs:
        texte += (f" Enfin, les {actifs} abonnements de supervision actifs "
                  "seront résiliés.")
    return texte


def _exiger_rien_a_bord(inst):
    """Refuse tant qu'une camionnette porte du matériel pour ``inst`` : le
    supprimer perdrait le « à rendre ». Aucun passe-outre."""
    from apps.stock.bilan_chantier import bilans
    from core.conflit_etat import ConflitEtat

    a_bord = [f"{ligne['a_rendre']} × {ligne['produit'].nom}, {ligne['emplacement'].nom}"
              for ligne in bilans(inst.company, [inst])[inst.pk] if ligne['a_rendre'] > 0]
    if a_bord:
        raise ConflitEtat({'detail': (
            "Du matériel est encore dans une camionnette pour ce chantier "
            f"({' ; '.join(a_bord)}) : rendez-le au dépôt avant de supprimer le chantier.")})


def supprimer_chantier(inst, request, raison, supprimer):
    """Supprime ``inst`` par ``supprimer`` (le ``perform_destroy`` de la vue).

    ``raison`` : le refus de statut AUD304, ou ``None`` en deçà de
    « Planifié ». Refus de statut → 409 (marqué pour le Directeur) tant que le
    passe-outre n'est pas accordé ; les raisons non franchissables sont
    vérifiées AVANT de proposer le passe-outre. Un abonnement de supervision
    actif du chantier est résilié avec lui (APOD15). Un acte engagé qui retient le
    chantier (``ProtectedError``) est nommé dans le refus, à toute étape."""
    from django.db import transaction
    from django.db.models import ProtectedError
    from core import passe_outre
    from core.conflit_etat import ConflitEtat

    _exiger_rien_a_bord(inst)
    effet = None
    if raison and passe_outre.est_directeur(getattr(request, 'user', None)):
        bloquantes = raisons_suppression_impossible(inst)
        if bloquantes:
            raise ConflitEtat({'detail': ' '.join(bloquantes),
                               'raisons': bloquantes})
        effet = effet_suppression_chantier(inst)
    libelle = dict(Installation.Statut.choices).get(inst.statut, inst.statut)
    try:
        with transaction.atomic():
            if raison:  # la ligne de journal vit et meurt avec la suppression
                passe_outre.franchir(  # G1 — motif tracé s'il est écrit
                    {'detail': raison}, request=request, objet=inst,
                    action='delete', effet=effet,
                    geste=(f"Suppression du chantier {inst.reference} au statut "
                           f"« {libelle} » (client {inst.client_id or '—'})"),
                    changes=[{'field': champ, 'old': ancien, 'new': None}
                             for champ, ancien in (('reference', inst.reference),
                                                   ('statut', inst.statut),
                                                   ('client', inst.client_id))])
            # APOD15 — à toute étape : un abonnement de supervision actif du
            # chantier est résilié AVEC lui (même transaction), jamais orphelin.
            from apps.monitoring.services import resilier_abonnements_installation
            resilier_abonnements_installation(
                inst.company, inst.pk, user=getattr(request, 'user', None),
                motif=f'Chantier {inst.reference} supprimé')
            supprimer(inst)
    except ProtectedError as exc:
        objets = list(exc.protected_objects)
        if not objets or not all(_est_acte(o) for o in objets):
            raise  # autre protection : le 409 générique de core.exceptions
        raise ConflitEtat({'detail': message_actes_engages(objets)})
