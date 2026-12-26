"""Selectors du module Achats (``apps.achats``).

Point d'entrée des LECTURES cross-app du domaine Achats (CLAUDE.md : les autres
apps lisent ``achats`` via ``apps.achats.selectors`` ou par string-FK, jamais via
``apps.achats.models``).

Les lectures plus anciennes passent encore par
``apps.stock.selectors``/``services`` (shims transitoires ODX19). Ajouter ici une
fonction de lecture fine dès qu'une autre app en aura besoin — jamais un import
direct de ``apps.achats.models`` depuis l'extérieur.
"""


def bcf_du_chantier(installation, *, avec_jours=False):
    """Revue chantier 26/10/2026 — les BCF dont ``chantier_origine`` est ce
    chantier (tous statuts, annulés exclus), bornés à SA société, avec
    l'avancement de réception par ligne. AUCUN prix (D-ASTK-2 : le prix
    d'achat ne sort jamais d'ici). Lecture seule.

    Rend une liste de dicts (forme ``bons_commande`` du contrat
    ``installations/contract_samples/chantier_approvisionnement.json``) :
    ``{id, reference, statut, statut_display, fournisseur_id,
    fournisseur_nom, date_commande, date_livraison_prevue, nb_lignes,
    quantite_commandee, quantite_recue, lignes: [{produit_id, designation,
    quantite, quantite_recue}]}``. ``avec_jours`` (fil du chantier) ajoute
    ``date_envoi`` et ``cree_le``."""
    from django.utils.timezone import localdate

    from .models import BonCommandeFournisseur
    if installation is None or getattr(installation, 'pk', None) is None:
        return []
    bons = (BonCommandeFournisseur.objects
            .filter(company_id=installation.company_id,
                    chantier_origine_id=installation.pk)
            .exclude(statut=BonCommandeFournisseur.Statut.ANNULE)
            .select_related('fournisseur')
            .prefetch_related('lignes__produit')
            .order_by('date_creation', 'pk'))
    out = []
    for bon in bons:
        lignes = []
        for ligne in bon.lignes.all():
            lignes.append({
                'produit_id': ligne.produit_id,
                'designation': (ligne.designation
                                or (ligne.produit.nom if ligne.produit_id
                                    else '')),
                'quantite': ligne.quantite,
                'quantite_recue': ligne.quantite_recue,
            })
        out.append({
            'id': bon.pk,
            'reference': bon.reference,
            'statut': bon.statut,
            'statut_display': bon.get_statut_display(),
            'fournisseur_id': bon.fournisseur_id,
            'fournisseur_nom': (bon.fournisseur.nom if bon.fournisseur_id
                                else None),
            'date_commande': (bon.date_commande.isoformat()
                              if bon.date_commande else None),
            **({'date_envoi': bon.date_envoi.isoformat() if bon.date_envoi else None,
                'cree_le': localdate(bon.date_creation).isoformat()} if avec_jours else {}),
            'date_livraison_prevue': (
                bon.date_livraison_prevue.isoformat()
                if bon.date_livraison_prevue else None),
            'nb_lignes': len(lignes),
            'quantite_commandee': sum(li['quantite'] for li in lignes),
            'quantite_recue': sum(li['quantite_recue'] for li in lignes),
            'lignes': lignes,
        })
    return out


def date_de_commande_du_chantier(installation):
    """Jour où le premier bon de commande est PARTI pour ce chantier (envoyé ou
    reçu ; ni brouillon ni annulé), jamais un jour futur ; ``None`` sans date.
    ACHT1960 — ``date_envoi`` fait foi ; un bon parti avant ce champ garde la
    date de commande qu'il porte. Lue par la page publique du chantier : une
    date, AUCUN prix, aucun nom de fournisseur."""
    from django.db.models.functions import Coalesce

    from core.dates import aujourd_hui_local

    from .models import BonCommandeFournisseur
    if installation is None or getattr(installation, 'pk', None) is None:
        return None
    Statut = BonCommandeFournisseur.Statut
    return (BonCommandeFournisseur.objects
            .filter(company_id=installation.company_id,
                    chantier_origine_id=installation.pk,
                    statut__in=[Statut.ENVOYE, Statut.RECU])
            .annotate(parti_le=Coalesce('date_envoi', 'date_commande'))
            .filter(parti_le__lte=aujourd_hui_local())
            .order_by('parti_le').values_list('parti_le', flat=True).first())


def date_materiel_recu_du_chantier(installation):
    """Jour où le matériel commandé pour ce chantier a été ENTIÈREMENT reçu :
    la date de la dernière réception confirmée, seulement si chaque ligne de
    chaque BCF du chantier (annulés exclus) est reçue en totalité ; ``None``
    sinon (aucun BCF, réception partielle ou sans date). Lue par la page
    publique du chantier : une date, AUCUN prix, aucun nom de fournisseur."""
    from .models import BonCommandeFournisseur
    if installation is None or getattr(installation, 'pk', None) is None:
        return None
    bons = list(BonCommandeFournisseur.objects
                .filter(company_id=installation.company_id,
                        chantier_origine_id=installation.pk)
                .exclude(statut=BonCommandeFournisseur.Statut.ANNULE)
                .prefetch_related('lignes', 'receptions'))
    lignes = [ligne for bon in bons for ligne in bon.lignes.all()]
    if not lignes or any(ligne.quantite_recue < ligne.quantite for ligne in lignes):
        return None
    dates = [rec.date_reception for bon in bons for rec in bon.receptions.all()
             if rec.statut == 'confirme' and rec.date_reception]
    return max(dates) if dates else None


def quantites_en_route_des_chantiers(societes, chantier_ids, produit_ids):
<<<<<<< HEAD
    """``{(chantier_id, produit_id): quantité}`` commandée et encore attendue
    (reçu et abandonné déduits) sur les BCF ENVOYÉS dont le chantier est
    l'origine : requêtes constantes, bornées à ``societes`` (ids). AUCUN prix."""
    from .models import BonCommandeFournisseur, LigneBonCommandeFournisseur
    en_route = {}
    lignes = (LigneBonCommandeFournisseur.objects.filter(
        bon_commande__company_id__in=societes,
        bon_commande__statut=BonCommandeFournisseur.Statut.ENVOYE,
        bon_commande__chantier_origine_id__in=chantier_ids,
        produit_id__in=produit_ids,
    ).select_related('bon_commande').prefetch_related('restes_abandonnes'))
    for ligne in lignes:
        cle = (ligne.bon_commande.chantier_origine_id, ligne.produit_id)
        en_route[cle] = en_route.get(cle, 0) + ligne.quantite_restante
    return en_route
=======
    """``(envoyées, au brouillon)``, chacune ``{(chantier_id, produit_id):
    quantité}`` pas encore reçue sur les BCF dont le chantier est l'origine :
    une requête, bornée à ``societes`` (ids). Seul l'ENVOYÉ couvre un manque ;
    le brouillon évite de le commander deux fois. AUCUN prix."""
    from .models import BonCommandeFournisseur, LigneBonCommandeFournisseur
    Statut = BonCommandeFournisseur.Statut
    envoyees, au_brouillon = {}, {}
    for statut, cid, pid, qte, recue in LigneBonCommandeFournisseur.objects.filter(
            bon_commande__company_id__in=societes,
            bon_commande__statut__in=[Statut.ENVOYE, Statut.BROUILLON],
            bon_commande__chantier_origine_id__in=chantier_ids,
            produit_id__in=produit_ids,
    ).values_list('bon_commande__statut', 'bon_commande__chantier_origine_id',
                  'produit_id', 'quantite', 'quantite_recue'):
        cible, cle = envoyees if statut == Statut.ENVOYE else au_brouillon, (cid, pid)
        cible[cle] = cible.get(cle, 0) + max((qte or 0) - (recue or 0), 0)
    return envoyees, au_brouillon
>>>>>>> origin/main


def livraisons_prevues_des_chantiers(societes, chantier_ids):
    """``{chantier_id: date}`` : plus proche date de livraison prévue des BCF
    ENVOYÉS dont le chantier est l'origine, une requête bornée à ``societes``."""
    from django.db.models import Min

    from .models import BonCommandeFournisseur
    return dict(BonCommandeFournisseur.objects.filter(
        company_id__in=societes,
        statut=BonCommandeFournisseur.Statut.ENVOYE,
        chantier_origine_id__in=chantier_ids,
        date_livraison_prevue__isnull=False,
    ).values('chantier_origine_id').annotate(
        d=Min('date_livraison_prevue')).values_list('chantier_origine_id', 'd'))


def chantiers_deja_commandes(societes, chantier_ids):
    """Ids des chantiers qui ont au moins un BCF PARTI (envoyé ou reçu ; jamais
    un brouillon) dont ils sont l'origine : une requête bornée à ``societes``."""
    from .models import BonCommandeFournisseur
    Statut = BonCommandeFournisseur.Statut
    return set(BonCommandeFournisseur.objects.filter(
        company_id__in=societes, chantier_origine_id__in=chantier_ids,
        statut__in=[Statut.ENVOYE, Statut.RECU],
    ).values_list('chantier_origine_id', flat=True))


def facture_fournisseur_de(company, facture_id):
    """ACHT1983 — la facture fournisseur ``facture_id`` de ``company``, ou
    ``None``. Une requête. Montants INTERNES : jamais dans une sortie client."""
    from .models import FactureFournisseur
    return FactureFournisseur.objects.filter(id=facture_id, company=company).first()


def bon_commande_de(company, bcf_id):
    """ACHT1983 — le bon de commande fournisseur ``bcf_id`` de ``company``, ou
    ``None``. Une requête. Montants INTERNES : jamais dans une sortie client."""
    from .models import BonCommandeFournisseur
    return BonCommandeFournisseur.objects.filter(id=bcf_id, company=company).first()
