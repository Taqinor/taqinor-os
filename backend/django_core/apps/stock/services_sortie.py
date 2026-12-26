"""Sortir du stock pour un chantier (L5 Stock, D8 et D9).

Une sortie faite au nom d'un chantier retient pour qui elle est partie, de quel
lieu, et ce qui y reste (``ContexteMouvement``) ; elle solde la promesse du
chantier, pour que la pose ne ressorte pas les mêmes unités.
"""
from django.db.models import Q

CLES_DE_SORTIE = ('installation', 'emplacement_source', 'accepter_depassement')


def noter_contexte(mouvement, *, installation=None, emplacement=None, **retenu):
    """Retient le chantier, le lieu et les soldes par lieu APRÈS le mouvement.
    Sans lieu, c'est le dépôt principal qui a baissé. ``retenu`` s'ajoute au
    solde de ce lieu, pour l'annulation : ``perdu`` (ce qu'il a vraiment perdu
    quand il n'avait pas tout), ``mis_de_cote`` (ce qu'une casse y a pris)."""
    from .models import ContexteMouvement
    from .services import stock_breakdown
    lignes = [li for li in stock_breakdown(mouvement.produit) if li['emplacement_id'] is not None]
    depot = next((li['emplacement_id'] for li in lignes if li['is_principal']), None)
    lieu = emplacement.pk if emplacement is not None else depot
    return ContexteMouvement.objects.create(
        company=mouvement.company, mouvement=mouvement, installation=installation, emplacement_id=lieu,
        soldes=[{'emplacement_id': li['emplacement_id'], 'nom': li['emplacement_nom'],
                 'quantite': int(li['quantite']), **(retenu if li['emplacement_id'] == lieu else {})}
                for li in lignes])


def solde_retenu(contexte, emplacement_id):
    """Le solde de CE lieu retenu par :func:`noter_contexte`, ``{}`` sans contexte."""
    soldes = contexte.soldes if contexte is not None else None
    return next((s for s in soldes or [] if s['emplacement_id'] == emplacement_id), {})


def verrouiller_les_articles_du_chantier(installation, produits=None):
    """Les articles qu'un geste du chantier va bouger (sans ``produits`` : ceux
    qui lui sont promis ou chargés), verrouillés d'un coup, par numéro, AVANT ses
    promesses. Un seul ordre partout : chantier, articles, promesses ; le magasin
    tient déjà l'article quand il solde la promesse."""
    from .models import LigneGeste, Produit
    if produits is None:
        produits = {*installation.reservations.filter(active=True, consomme=False)
                    .values_list('produit_id', flat=True),
                    *LigneGeste.objects.filter(geste__company=installation.company, geste__installation=installation)
                    .values_list('produit_id', flat=True)}
    list(Produit.objects.select_for_update(of=('self',)).filter(
        company=installation.company, pk__in=produits).order_by('pk'))


def _parts_par_lieu(produit, quantite, charges, emplacement):
    """``[(lieu ou None, quantité)]`` : d'abord ce qui est chargé pour ce
    chantier, borné à ce que la camionnette contient ; le reste au lieu
    habituel. ``charges`` (``bilan_chantier.reste_charge``) est décompté."""
    if not charges:
        return [(emplacement, quantite)]
    from .lieux import quantite_du_lieu
    from .models import EmplacementStock
    pris, reste = {}, quantite
    for cle in sorted(c for c in charges if c[0] == produit.pk):
        part = min(reste, charges[cle], quantite_du_lieu(produit, cle[1]))
        if part > 0:
            charges[cle] -= part
            pris[cle[1]], reste = part, reste - part
    if reste > 0 or not pris:
        habituel = emplacement.pk if emplacement is not None else None
        pris[habituel] = pris.get(habituel, 0) + reste
    lieux = EmplacementStock.objects.filter(company=produit.company).in_bulk([pk for pk in pris if pk])
    return [(lieux.get(pk), part) for pk, part in pris.items()]


def sortir_pour_la_pose(*, installation, produit, quantite, note, user, charges, emplacement=None):
    """La pose vide la camionnette : une sortie par lieu, contexte compris.
    ``produit`` est verrouillé et ``quantite`` déjà bornée par l'appelant. Sans
    chargement pour ce chantier : un seul mouvement, au lieu habituel."""
    from .services import mouvement_type_sortie, record_stock_movement
    for lieu, part in _parts_par_lieu(produit, quantite, charges, emplacement):
        avant = produit.quantite_stock
        mouvement = record_stock_movement(
            company=installation.company, produit=produit, type_mouvement=mouvement_type_sortie(),
            quantite=part, quantite_avant=avant, quantite_apres=avant - part,
            reference=installation.reference, note=note, created_by=user, emplacement_source=lieu)
        noter_contexte(mouvement, installation=installation, emplacement=lieu)


#: Début et fin de la note d'un vidage de camionnette, autour de la référence.
NOTE_DEJA_SORTI = ('Posé au chantier ', ' : déjà sorti du stock')


def note_deja_sorti(installation):
    """La note EXACTE d'un vidage de camionnette : elle l'écrit et le relit."""
    return installation.reference.join(NOTE_DEJA_SORTI)


def reference_du_vidage(note):
    """La référence du chantier d'une note de vidage, sinon ``None``."""
    debut, fin = NOTE_DEJA_SORTI
    if note and note.startswith(debut) and note.endswith(fin):
        return note[len(debut):-len(fin)]
    return None


def vider_la_camionnette(*, installation, produit, quantite, user, charges):
    """Ce qui est posé mais déjà sorti du stock (par la vente, le magasin ou
    « Installé ») quitte la camionnette chargée pour ce chantier. Le total ne
    baisse pas une seconde fois : la première sortie avait baissé le dépôt pour
    des unités qui étaient dans la camionnette, le transfert rend au dépôt ce
    qu'elle lui avait pris. Borné à ce qui y est chargé et à ce qu'elle
    contient ; ``charges`` est décompté."""
    from .lieux import quantite_du_lieu
    from .models import EmplacementStock
    from .services import ensure_emplacements, transfer_stock
    depot, reste = None, int(quantite)
    for cle in sorted(c for c, q in charges.items() if c[0] == produit.pk and q > 0):
        part = min(reste, charges[cle], quantite_du_lieu(produit, cle[1]))
        if part <= 0:
            continue
        if depot is None:
            ensure_emplacements(installation.company)
            depot = EmplacementStock.objects.get(
                company=installation.company, is_principal=True, archived=False)
        transfer_stock(
            company=installation.company, user=user, produit_id=produit.pk, source_id=cle[1],
            destination_id=depot.pk, quantite=part, note=note_deja_sorti(installation), demande_approuvee=True)
        charges[cle] -= part
        reste -= part


def vider_ce_que_la_vente_a_sorti(installation, user, charges):
    """À « Installé », sans relevé de pose : la part chargée que le bilan compte
    déjà comme posée (sortie du stock sans dire d'où) quitte sa camionnette."""
    if not any(charges.values()):
        return
    from .bilan_chantier import bilans
    for ligne in bilans(installation.company, [installation])[installation.pk]:
        cle = (ligne['produit'].pk, ligne['emplacement'].pk)
        if ligne['sans_lieu'] and charges.get(cle):
            vider_la_camionnette(
                installation=installation, produit=ligne['produit'], quantite=ligne['sans_lieu'],
                user=user, charges={cle: charges[cle]})


def vidages(company, installations):
    """``[(instant, chantier, article, camionnette, quantité)]`` des
    :func:`vider_la_camionnette` de ces chantiers. Une requête."""
    from .models import TransfertStock
    par_note = {note_deja_sorti(i): i.pk for i in installations}
    return [(le, par_note[note], produit, lieu, quantite) for le, note, produit, lieu, quantite in (
        TransfertStock.objects.filter(company=company, note__in=list(par_note), statut=TransfertStock.Statut.RECU)
        .values_list('date', 'note', 'produit_id', 'source_id', 'quantite'))]


def sorties_retenues(installations, debut_note, notes):
    """``[(installation_id, produit_id, note, quantité)]`` : les sorties non
    annulées faites pour ces chantiers, plus celles de leur référence dont la
    note commence par ``debut_note`` ou figure dans ``notes`` (écrites avant que
    le contexte existe). Une requête, quel que soit le nombre de chantiers."""
    from .models import MouvementStock
    par_reference = {(i.company_id, i.reference): i.pk for i in installations}
    voulus = set(par_reference.values())
    retenues = []
    for chantier, societe, reference, produit_id, note, quantite in MouvementStock.objects.filter(
            Q(contexte__installation__in=voulus)
            | Q(reference__in=[ref for _societe, ref in par_reference], note__startswith=debut_note)
            | Q(reference__in=[ref for _societe, ref in par_reference], note__in=notes),
            company__in={societe for societe, _ref in par_reference},
            type_mouvement=MouvementStock.TypeMouvement.SORTIE,
            contexte_annulation__isnull=True, contexte__annulation_de__isnull=True,
    ).values_list('contexte__installation_id', 'company_id', 'reference', 'produit_id', 'note', 'quantite'):
        chantier = chantier or par_reference.get((societe, reference))
        if chantier in voulus:
            retenues.append((chantier, produit_id, note, quantite))
    return retenues


def libelles_des_articles(company, produit_ids):
    """``{article: référence interne ou nom}``."""
    from .models import Produit
    return {pk: sku or nom for pk, sku, nom in Produit.objects.filter(
        company=company, pk__in=produit_ids).values_list('pk', 'sku', 'nom')}


def solder_la_promesse(mouvement, installation):
    """La promesse du chantier baisse de ce qui vient de sortir pour lui."""
    from apps.installations.promesse_du_magasin import solder
    solder(installation, mouvement)


class SortieDuMagasin:
    """Une sortie saisie au magasin : contrôlée avant, terminée après.

    ``installation`` : celui du corps, sinon celui de la référence tapée, si
    c'est exactement celle d'un chantier de la société. ``emplacement`` : le
    lieu qui baisse (None : le dépôt principal). ``guidee`` : le corps porte une
    des clés de sortie."""

    def __init__(self, produit, quantite, donnees, lecteur=None):
        self.lecteur = lecteur
        self.emplacement = donnees.get('emplacement_source')
        self.reference = donnees.get('reference')
        self.guidee = any(cle in donnees for cle in CLES_DE_SORTIE)
        self.installation = donnees.get('installation') or self._chantier_de_la_reference(produit.company)
        self.lignes = []
        if self.guidee:
            self._controler_le_libre(produit, quantite, donnees.get('accepter_depassement'))
        else:
            self._exiger_le_stock(produit, quantite)

    def _chantier_de_la_reference(self, company):
        from apps.installations.sorties_de_stock import chantier_de_reference
        return chantier_de_reference(company, self.reference) if self.reference else None

    def _controler_le_libre(self, produit, quantite, accepte):
        """Au-delà de ce qui est libre : refus nommé (409), puis, confirmée, la
        sortie passe et reste à vérifier. La part mise de côté ne sort jamais."""
        from .models import EmplacementStock
        from .services_a_verifier import Depassement, depassements
        self._refuser_la_part_de_cote(produit, quantite)
        self.lieu_de_depart = self.emplacement or EmplacementStock.objects.filter(
            company=produit.company, is_principal=True, archived=False).first()
        self.lignes = depassements(produit.company, {produit: quantite}, self.lieu_de_depart, self.installation,
                                   None if accepte else self.lecteur)
        if self.lignes and not accepte:
            raise Depassement(self.lignes)

    def _exiger_le_stock(self, produit, quantite):
        """Jamais sous zéro (ERR10), jamais la part mise de côté (ASTK248)."""
        from .erreurs_achats import ConflitEtat
        if quantite > produit.quantite_stock:
            raise ConflitEtat('Stock insuffisant : la sortie dépasse le stock '
                              f'disponible ({produit.quantite_stock}).')
        self._refuser_la_part_de_cote(produit, quantite)

    @staticmethod
    def _refuser_la_part_de_cote(produit, quantite):
        from .erreurs_achats import ConflitEtat
        from .services_wms import exiger_hors_quarantaine
        try:
            exiger_hors_quarantaine(produit.company, produit, quantite)
        except ValueError as exc:
            raise ConflitEtat(str(exc))

    def terminer(self, mouvement):
        """Dans la transaction du mouvement : contexte, promesse, point à vérifier."""
        if self.guidee or self.installation is not None:
            retenu = {'perdu': li['au_lieu'] for li in self.lignes if li['au_lieu'] < mouvement.quantite}
            noter_contexte(mouvement, installation=self.installation, emplacement=self.emplacement, **retenu)
        if self.installation is not None:
            solder_la_promesse(mouvement, self.installation)
        for ligne in self.lignes:
            self._inscrire(mouvement, ligne)

    def _inscrire(self, mouvement, ligne):
        """Ce qui est passé quand même, avec ce qu'il y avait avant la sortie."""
        from .services_a_verifier import LigneAuDelaDuBesoin, inscrire_point, reste_de_libre
        lieu, au_lieu, libre = self.lieu_de_depart, ligne['au_lieu'], ligne['disponible']
        constat = (f'« {lieu.nom if lieu else "Le stock"} » en comptait {au_lieu}'
                   if ligne['demande'] > au_lieu else reste_de_libre(libre, passe=True))
        if isinstance(ligne, LigneAuDelaDuBesoin):
            constat = ligne['message'].rstrip('.')
        inscrire_point(
            company=mouvement.company, type='sortie_au_dela', produit=mouvement.produit,
            message=f'Sortie de {ligne["demande"]} « {ligne["nom"][:150]} » : {constat}.',
            quantite=ligne['demande'] - min(au_lieu, libre), user=mouvement.created_by,
            emplacement=lieu, installation=self.installation, mouvement=mouvement)


def _retenir_les_numeros(contexte, numeros, avant):
    """À part des soldes (lieu 0, aucun lieu réel) : l'annulation les relit."""
    contexte.soldes = [*contexte.soldes, {'emplacement_id': 0, 'series': numeros, 'avant': avant}]
    contexte.save(update_fields=['soldes'])


def rendre_les_numeros(mouvement, contexte, lieu):
    """Annulation d'une sortie : les numéros qu'elle citait reprennent leur état."""
    from apps.installations import series_du_depot
    from .models import EmplacementStock
    retenu = solde_retenu(contexte, 0)
    if not retenu:
        return
    depot = EmplacementStock.objects.get(company=mouvement.company, is_principal=True, archived=False)
    series_du_depot.annuler_la_sortie(
        mouvement.company_id, mouvement.produit_id, retenu['series'], retenu['avant'],
        lieu.pk if lieu is not None else depot.pk, depot.pk)


def sortir_du_magasin(*, company, user, source, installation, lignes, note, accepter_depassement):
    """Plusieurs articles d'un seul geste du magasin, tout ou rien (dans la
    transaction de l'appelant) : un seul refus qui nomme toutes les lignes.
    Rend ``[(mouvement, ce qui est à vérifier)]``."""
    from .services import mouvement_type_sortie, record_stock_movement
    from .services_a_verifier import Depassement, depassements
    from .services_gestes import verrouiller_les_articles
    from .services_series import exiger_numeros
    from .services_wms import note_sortie_sans_lot
    from apps.installations import series_du_depot
    from apps.installations.promesse_du_magasin import verrouiller_le_chantier
    verrouiller_le_chantier(installation)
    demandes = verrouiller_les_articles(company, lignes)
    au_dela = depassements(company, demandes, source, installation, None if accepter_depassement else user)
    if au_dela and not accepter_depassement:
        raise Depassement(au_dela)
    reference = installation.reference if installation is not None else None
    faites = []
    for produit, quantite in demandes.items():
        sortie = SortieDuMagasin(produit, quantite, {
            'emplacement_source': source, 'installation': installation, 'accepter_depassement': True})
        numeros = [n for li in lignes if li['produit'] == produit.pk for n in li.get('numeros_serie') or []]
        exiger_numeros(company.pk, produit.pk, numeros, 'sortie', installation and installation.pk, source,
                       lecteur=user)
        avant = produit.quantite_stock
        mouvement = record_stock_movement(
            company=company, produit=produit, type_mouvement=mouvement_type_sortie(), quantite=quantite,
            quantite_avant=avant, quantite_apres=avant - quantite, reference=reference,
            note=note_sortie_sans_lot(company, produit, note), created_by=user, emplacement_source=source)
        sortie.terminer(mouvement)
        if numeros:
            avant_sortie = series_du_depot.sortir_du_depot(
                company.pk, produit.pk, numeros, installation and installation.pk, source.pk, user.pk)
            _retenir_les_numeros(mouvement.contexte, numeros, avant_sortie)
        faites.append((mouvement, len(sortie.lignes)))
    return faites
