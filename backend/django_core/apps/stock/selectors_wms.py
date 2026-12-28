"""Groupe NTWMS — sélecteurs LECTURE SEULE de la couche entrepôt.

Ré-exporté par ``apps/stock/selectors.py`` (fin de fichier) : les appelants
continuent d'écrire ``from apps.stock.selectors import …``.

FRONTIÈRE INTER-APPS. La hiérarchie de casiers zone/allée/casier existe DÉJÀ
et vit dans ``installations`` (``BinLocation``/``BinAffectation``, FG319 ;
``RegleRangement``/``CategorieStockage``, ZSTK9). Ce module ne la duplique
JAMAIS : il la lit soit par l'accesseur inverse posé sur ``stock.Produit``
(``produit.installations_bin_affectations``), soit via
``apps.installations.selectors`` — jamais en important ses modèles.
"""


# ═══════════════════════════════════════════════════════════════════════════
# NTWMS1 — Localisation d'un produit, CASIER PAR CASIER
# ═══════════════════════════════════════════════════════════════════════════

def localisation_casiers(produit):
    """Localisation casier par casier d'un produit, dans l'ordre de parcours
    physique du magasin.

    Renvoie ``[{bin_id, code, zone, allee, casier, ordre, emplacement_id,
    emplacement_nom, quantite}]`` — liste VIDE tant qu'aucun casier n'est
    affecté (comportement historique préservé). Les casiers archivés sont
    exclus.
    """
    if produit is None:
        return []
    affectations = (produit.installations_bin_affectations
                    .select_related('bin', 'bin__emplacement')
                    .filter(bin__archived=False)
                    .order_by('bin__ordre', 'bin__code'))
    return [{
        'bin_id': aff.bin_id,
        'code': aff.bin.code,
        'zone': aff.bin.zone or '',
        'allee': aff.bin.allee or '',
        'casier': aff.bin.casier or '',
        'ordre': aff.bin.ordre,
        'emplacement_id': aff.bin.emplacement_id,
        'emplacement_nom': (aff.bin.emplacement.nom
                            if aff.bin.emplacement_id else ''),
        'quantite': aff.quantite,
    } for aff in affectations]


# ═══════════════════════════════════════════════════════════════════════════
# NTWMS3 — Stratégies de prélèvement FIFO / FEFO / ZONE
# ═══════════════════════════════════════════════════════════════════════════

def strategie_picking_produit(produit):
    """Stratégie de prélèvement applicable à un produit : celle de sa
    catégorie, ou ``aucune`` (comportement historique) sans catégorie."""
    from .models import Categorie
    categorie = getattr(produit, 'categorie', None)
    if categorie is None:
        return Categorie.StrategiePicking.AUCUNE
    return (categorie.strategie_picking_defaut
            or Categorie.StrategiePicking.AUCUNE)


def resoudre_allocation_picking(produit, quantite, strategie=None):
    """Plan de prélèvement d'un produit : QUOI prendre, OÙ, dans quel ordre.

    Renvoie ``[{bin_id, bin_code, lot_id, numero_lot, date_peremption,
    quantite}]`` couvrant au mieux ``quantite``. ``strategie`` (défaut : celle
    de la catégorie du produit, NTWMS3) pilote l'ORDRE :

      * ``fefo`` — lots triés par ``date_peremption`` croissante (sans date en
        dernier), départage par ancienneté ;
      * ``fifo`` — lots triés par ``date_creation`` croissante ;
      * ``zone`` — casiers triés par ordre de parcours (le plus proche de la
        sortie d'abord), la traçabilité lot n'entrant pas en compte ;
      * ``aucune`` — une seule ligne sans lot ni casier : le comportement
        historique (le magasinier prend où il veut), JAMAIS une erreur.

    LECTURE SEULE : ne décrémente ni lot, ni stock, ni casier.
    """
    from django.db.models import F
    from .models import Categorie, LotEntrepot

    if produit is None:
        return []
    try:
        quantite = int(quantite)
    except (TypeError, ValueError):
        return []
    if quantite <= 0:
        return []

    strategie = strategie or strategie_picking_produit(produit)
    company = produit.company

    def _ligne(quantite_prise, lot=None, casier=None):
        return {
            'bin_id': casier['bin_id'] if casier else None,
            'bin_code': casier['code'] if casier else '',
            'lot_id': lot.id if lot is not None else None,
            'numero_lot': lot.numero_lot if lot is not None else '',
            'date_peremption': (lot.date_peremption
                                if lot is not None else None),
            'quantite': quantite_prise,
        }

    if strategie == Categorie.StrategiePicking.ZONE:
        restant = quantite
        plan = []
        for casier in localisation_casiers(produit):
            if restant <= 0:
                break
            disponible = casier['quantite'] or 0
            if disponible <= 0:
                continue
            prise = min(disponible, restant)
            plan.append(_ligne(prise, casier=casier))
            restant -= prise
        if not plan:
            # Aucun casier renseigné : ne jamais renvoyer une liste vide qui
            # ferait croire à une rupture — on retombe sur la ligne libre.
            return [_ligne(quantite)]
        return plan

    if strategie in (Categorie.StrategiePicking.FIFO,
                     Categorie.StrategiePicking.FEFO):
        lots = (LotEntrepot.objects
                .filter(company=company, produit=produit,
                        quantite_restante__gt=0))
        if strategie == Categorie.StrategiePicking.FEFO:
            lots = lots.order_by(
                F('date_peremption').asc(nulls_last=True), 'date_creation',
                'id')
        else:
            lots = lots.order_by('date_creation', 'id')
        # ASTK199 — la quantité d'un lot en quarantaine (rappel produit,
        # réception non conforme) n'est jamais proposée au prélèvement.
        from .services_wms import quantite_bloquee_par_lot
        bloquees = quantite_bloquee_par_lot(company, produit)
        lots = list(lots)
        restant = quantite
        plan = []
        for lot in lots:
            if restant <= 0:
                break
            libre = lot.quantite_restante - bloquees.get(lot.id, 0)
            if libre <= 0:
                continue
            prise = min(libre, restant)
            plan.append(_ligne(prise, lot=lot))
            restant -= prise
        if not plan and lots:
            # Lots présents mais tous bloqués : rien à prélever.
            return []
        if not plan:
            # Produit non suivi par lot : ligne libre, jamais une erreur.
            return [_ligne(quantite)]
        return plan

    # AUCUNE (défaut) — comportement historique.
    return [_ligne(quantite)]


# ═══════════════════════════════════════════════════════════════════════════
# NTWMS5 — Résolution universelle d'un code scanné (poste scanner mobile)
# ═══════════════════════════════════════════════════════════════════════════

def resoudre_code_scanne(company, code):
    """Résout un code scanné vers l'objet du magasin qu'il désigne.

    Ordre de résolution (le premier qui répond gagne) : casier (code
    ``BinLocation``) → produit (code-barres GTIN, puis SKU) → emplacement
    (nom) → lot (numéro de lot avec du restant). Renvoie
    ``{type, id, label, detail}`` ou ``None`` — jamais une erreur, jamais un
    objet d'une autre société.
    """
    from .models import EmplacementStock, LotEntrepot, Produit

    code = (code or '').strip()
    if not code or company is None:
        return None

    # 1) Casier (FG319) — lu par l'accesseur inverse de NOTRE string-FK, sans
    #    importer `apps.installations.models`.
    from .models_wms import LignePicking
    modele_bin = LignePicking._meta.get_field('bin').related_model
    casier = modele_bin.objects.filter(
        company=company, code__iexact=code, archived=False).first()
    if casier is not None:
        return {
            'type': 'casier',
            'id': casier.id,
            'label': casier.code,
            'detail': {
                'zone': casier.zone or '',
                'allee': casier.allee or '',
                'casier': casier.casier or '',
                'ordre': casier.ordre,
                'emplacement_id': casier.emplacement_id,
            },
        }

    # 2) Produit — code-barres (GTIN) puis SKU.
    produit = Produit.objects.filter(
        company=company, code_barres=code).first()
    if produit is None:
        produit = Produit.objects.filter(company=company, sku=code).first()
    if produit is not None:
        return {
            'type': 'produit',
            'id': produit.id,
            'label': produit.nom,
            'detail': {
                'sku': produit.sku or '',
                'quantite_stock': produit.quantite_stock,
                'strategie_picking': strategie_picking_produit(produit),
            },
        }

    # 3) Emplacement (dépôt/camionnette).
    emplacement = EmplacementStock.objects.filter(
        company=company, nom__iexact=code, archived=False).first()
    if emplacement is not None:
        return {
            'type': 'emplacement',
            'id': emplacement.id,
            'label': emplacement.nom,
            'detail': {'is_principal': emplacement.is_principal},
        }

    # 4) Lot encore disponible.
    lot = (LotEntrepot.objects
           .filter(company=company, numero_lot=code, quantite_restante__gt=0)
           .order_by('date_peremption', 'id')
           .first())
    if lot is not None:
        return {
            'type': 'lot',
            'id': lot.id,
            'label': lot.numero_lot,
            'detail': {
                'produit_id': lot.produit_id,
                'quantite_restante': lot.quantite_restante,
                'date_peremption': lot.date_peremption,
            },
        }
    return None


# ═══════════════════════════════════════════════════════════════════════════
# NTWMS7 — Planning des quais (vue jour / semaine)
# ═══════════════════════════════════════════════════════════════════════════

def planning_quais(company, *, date_str=None, vue='jour', quai_id=None):
    """Planning des rendez-vous par quai, en vue JOUR ou SEMAINE.

    ``date_str`` (``YYYY-MM-DD``) est la date d'ancrage — OBLIGATOIRE : le
    serveur ne devine jamais « aujourd'hui » pour un planning (une réponse qui
    change à minuit rend l'écran et ses tests non déterministes).

    Renvoie ``{date_debut, date_fin, vue, quais: [{quai_id, quai_nom,
    type_quai, rendez_vous: [...]}]}``. LECTURE SEULE.
    """
    import datetime

    from .models_wms import Quai, RendezVousTransporteur

    if vue not in ('jour', 'semaine'):
        raise ValueError('Vue de planning inconnue (jour ou semaine).')
    if not date_str:
        raise ValueError('Paramètre date requis (AAAA-MM-JJ).')
    try:
        ancre = datetime.date.fromisoformat(str(date_str))
    except (TypeError, ValueError):
        raise ValueError('Date invalide (format attendu AAAA-MM-JJ).')

    if vue == 'semaine':
        debut = ancre - datetime.timedelta(days=ancre.weekday())
        fin = debut + datetime.timedelta(days=6)
    else:
        debut = fin = ancre

    quais = Quai.objects.filter(company=company, actif=True)
    if quai_id and str(quai_id).isdigit():
        quais = quais.filter(id=int(quai_id))
    quais = list(quais.order_by('nom'))

    rdvs = (RendezVousTransporteur.objects
            .filter(company=company, quai__in=quais,
                    date_heure_debut__date__gte=debut,
                    date_heure_debut__date__lte=fin)
            .select_related('transporteur')
            .order_by('date_heure_debut', 'id'))
    par_quai = {}
    for rdv in rdvs:
        par_quai.setdefault(rdv.quai_id, []).append({
            'id': rdv.id,
            'debut': rdv.date_heure_debut,
            'fin': rdv.date_heure_fin,
            'statut': rdv.statut,
            'transporteur_id': rdv.transporteur_id,
            'transporteur_nom': getattr(rdv.transporteur, 'nom', '') or '',
            'chauffeur_nom': rdv.chauffeur_nom,
            'immatriculation': rdv.immatriculation,
        })
    return {
        'date_debut': debut,
        'date_fin': fin,
        'vue': vue,
        'quais': [{
            'quai_id': quai.id,
            'quai_nom': quai.nom,
            'type_quai': quai.type_quai,
            'rendez_vous': par_quai.get(quai.id, []),
        } for quai in quais],
    }


# ═══════════════════════════════════════════════════════════════════════════
# NTWMS10 — Comparateur de tarifs transporteurs (rate shopping)
# ═══════════════════════════════════════════════════════════════════════════

def comparer_tarifs_transporteurs(unite_logistique, destination=''):
    """Tableau comparatif coût/délai AVANT de sceller le choix du transporteur.

    Interroge ``estimer_tarif`` de chaque connecteur GATED configuré pour la
    société (NTWMS9). REPLI GRACIEUX, sans aucune régression : les
    transporteurs du référentiel interne (``installations.Transporteur``,
    FG331) sont TOUJOURS listés avec leur ``tarif_base`` — donc sans le moindre
    connecteur configuré, la réponse est exactement l'information dont on
    disposait déjà.

    Renvoie ``[{source, code, libelle, cout, devise, delai_jours}]`` trié du
    moins cher au plus cher (les lignes sans coût connu en dernier).
    LECTURE SEULE : n'appelle aucun connecteur non configuré, n'écrit rien.
    """
    from decimal import Decimal

    from .models_wms import ExpeditionTransporteur
    from .providers import providers_configures

    if unite_logistique is None:
        return []
    company = unite_logistique.company
    poids = unite_logistique.poids_kg
    dimensions = unite_logistique.dimensions or ''

    lignes = []

    # 1) Connecteurs gated réellement configurés (le NoOp ne cote jamais).
    for code, provider in providers_configures(company):
        estimation = provider.estimer_tarif(
            poids_kg=poids, dimensions=dimensions, destination=destination)
        if not estimation:
            continue
        lignes.append({
            'source': 'provider',
            'code': code,
            'libelle': getattr(provider, 'label', '') or code,
            'cout': estimation.get('cout'),
            'devise': estimation.get('devise') or 'MAD',
            'delai_jours': estimation.get('delai_jours'),
        })

    # 2) Référentiel interne — le repli qui existait déjà (FG331).
    modele_transporteur = (
        ExpeditionTransporteur._meta.get_field('transporteur').related_model)
    internes = (modele_transporteur.objects
                .filter(company=company, active=True)
                .order_by('nom'))
    for transporteur in internes:
        lignes.append({
            'source': 'interne',
            'code': str(transporteur.id),
            'libelle': transporteur.nom,
            'cout': transporteur.tarif_base,
            'devise': 'MAD',
            'delai_jours': None,
        })

    def _cle(ligne):
        cout = ligne.get('cout')
        # Les lignes sans coût connu passent en dernier, jamais devant une
        # offre chiffrée.
        return (0, Decimal(str(cout))) if cout is not None else (1, Decimal(0))

    lignes.sort(key=_cle)
    return lignes


# ═══════════════════════════════════════════════════════════════════════════
# NTWMS13 — Classification ABC de rotation (comptage tournant)
# ═══════════════════════════════════════════════════════════════════════════

# Bornes de PARETO : A = les produits couvrant les 20 premiers % de la valeur
# de rotation cumulée, B = les 30 % suivants, C = le reste.
SEUIL_CLASSE_A = 0.20
SEUIL_CLASSE_B = 0.50


def classes_abc_produits(company, *, depuis=None, jusqu_a=None):
    """Classe ABC de CHAQUE produit de la société, sur la valeur de rotation.

    La rotation d'un produit = Σ des quantités SORTIES sur la période × son
    ``prix_achat`` (valeur interne, jamais client-facing). Les produits triés
    par valeur décroissante sont coupés selon Pareto : 20 % de la valeur
    cumulée → A, 30 % suivants → B, reste → C. Un produit SANS mouvement de
    sortie est classé C (il ne tourne pas).

    ``depuis``/``jusqu_a`` (dates) bornent la fenêtre — l'appelant fournit
    TOUJOURS la fenêtre (12 mois par défaut côté service) : ce sélecteur ne lit
    jamais l'horloge, pour rester déterministe.

    Renvoie ``{produit_id: 'A'|'B'|'C'}``. LECTURE SEULE.
    """
    from decimal import Decimal

    from django.db.models import Sum

    from .models import MouvementStock, Produit

    if company is None:
        return {}

    sorties = MouvementStock.objects.filter(
        company=company,
        type_mouvement=MouvementStock.TypeMouvement.SORTIE)
    if depuis is not None:
        sorties = sorties.filter(date__date__gte=depuis)
    if jusqu_a is not None:
        sorties = sorties.filter(date__date__lte=jusqu_a)
    quantites = {
        ligne['produit_id']: ligne['total'] or 0
        for ligne in sorties.values('produit_id').annotate(
            total=Sum('quantite'))
    }

    prix = {
        produit.id: produit.prix_achat or Decimal('0')
        for produit in Produit.objects.filter(company=company).only(
            'id', 'prix_achat')
    }

    valeurs = {
        produit_id: Decimal(str(abs(quantites.get(produit_id, 0)))) * prix_unit
        for produit_id, prix_unit in prix.items()
    }
    total = sum(valeurs.values())
    classes = {produit_id: 'C' for produit_id in prix}
    if total <= 0:
        # Aucune rotation valorisée : tout est C (rien ne justifie un
        # recomptage fréquent).
        return classes

    cumul = Decimal('0')
    for produit_id, valeur in sorted(
            valeurs.items(), key=lambda item: (-item[1], item[0])):
        if valeur <= 0:
            classes[produit_id] = 'C'
            continue
        # La classe est décidée sur le cumul AVANT ce produit : le premier
        # produit est donc toujours A, même s'il pèse à lui seul plus de 20 %.
        part_avant = float(cumul / total)
        if part_avant < SEUIL_CLASSE_A:
            classes[produit_id] = 'A'
        elif part_avant < SEUIL_CLASSE_B:
            classes[produit_id] = 'B'
        else:
            classes[produit_id] = 'C'
        cumul += valeur
    return classes


def _tracabilite_squelette(lot, serie):
    return {
        'lot': lot or '', 'serie': serie or '',
        'produit': None,
        'amont': [],
        'stock': {'quantite_restante': 0, 'emplacement_id': None,
                  'emplacement_nom': '', 'casiers': []},
        'aval': [],
    }


def tracabilite_produit(company, *, lot=None, serie=None, lecteur=None):
    """NTWMS16 — chaîne de traçabilité COMPLÈTE d'un lot ou d'un n° de série.

    AMONT : fournisseur + réception d'origine (``achats`` lu par l'accesseur
    inverse de nos propres string-FK). STOCK : ce qu'il reste et dans quels
    casiers (FG319, lu par ``localisation_casiers``). AVAL : où la marchandise
    est partie — vagues de prélèvement (chantier demandeur), colis/palettes
    expédiés, et pour un n° de série l'équipement installé chez le client
    (``sav``/``installations``, lus par LEURS selectors — aucune frontière
    franchie).

    Renvoie ``{lot, serie, produit, amont, stock, aval}``, ou ``None`` si le
    numéro est inconnu dans cette société (l'appelant renvoie 404).
    LECTURE SEULE. Le chantier que ``lecteur`` ne lit pas n'est pas nommé.
    """
    from .droits_gestes import chantiers_lus, lit_le_chantier
    from .models import LigneReceptionFournisseur, LotEntrepot
    from .models_wms import LignePicking, UniteLogistiqueLigne

    lot = (lot or '').strip()
    serie = (serie or '').strip()
    if not lot and not serie:
        return None

    chaine = _tracabilite_squelette(lot, serie)
    trouve = False
    produit = None
    lots = []

    if lot:
        lots = list(LotEntrepot.objects
                    .filter(company=company, numero_lot=lot)
                    .select_related('produit', 'emplacement')
                    .order_by('-date_creation'))
        if lots:
            trouve = True
            produit = lots[0].produit
            chaine['stock'].update({
                'quantite_restante': sum(
                    lot_obj.quantite_restante or 0 for lot_obj in lots),
                'emplacement_id': lots[0].emplacement_id,
                'emplacement_nom': (lots[0].emplacement.nom
                                    if lots[0].emplacement_id else ''),
            })

    # ── AMONT — la réception fournisseur qui a fait entrer la marchandise ──
    lignes_reception = LigneReceptionFournisseur.objects.filter(
        reception__company=company).select_related(
            'reception', 'reception__bon_commande',
            'reception__bon_commande__fournisseur', 'produit')
    if lot:
        lignes_reception = lignes_reception.filter(numero_lot=lot)
    else:
        lignes_reception = lignes_reception.filter(numeros_serie__isnull=False)
    for ligne in lignes_reception:
        if serie:
            valeurs = [str(v).strip() for v in (ligne.numeros_serie or [])]
            if serie not in valeurs:
                continue
        trouve = True
        produit = produit or ligne.produit
        bon = (ligne.reception.bon_commande
               if ligne.reception.bon_commande_id else None)
        chaine['amont'].append({
            'type': 'reception',
            'reception_reference': ligne.reception.reference,
            'bcf_reference': bon.reference if bon else None,
            'fournisseur_nom': (bon.fournisseur.nom
                                if bon and bon.fournisseur_id else None),
            'date': (ligne.reception.date_reception.isoformat()
                     if ligne.reception.date_reception else None),
            'quantite': ligne.quantite,
            'produit_id': ligne.produit_id,
        })

    # ── STOCK — les casiers qui portent encore ce produit (FG319) ─────────
    if produit is not None:
        chaine['produit'] = {
            'id': produit.id, 'nom': produit.nom, 'sku': produit.sku or ''}
        chaine['stock']['casiers'] = localisation_casiers(produit)

    # ── AVAL — vagues de prélèvement (chantier demandeur) ─────────────────
    lots_ids = [lot_obj.id for lot_obj in lots]
    if lots_ids:
        prelevees = list(LignePicking.objects.filter(company=company, lot_id__in=lots_ids)
                         .select_related('vague', 'installation').order_by('id'))
        lus = chantiers_lus(company, lecteur, {li.installation_id for li in prelevees if li.installation_id})
        for ligne in prelevees:
            trouve = True
            chantier = ligne.installation if ligne.installation_id in lus else None
            chaine['aval'].append({
                'type': 'picking',
                'vague_reference': ligne.vague.reference,
                'quantite_prelevee': ligne.quantite_prelevee,
                'chantier_id': chantier and chantier.pk,
                'chantier_reference': (chantier.reference
                                       if chantier is not None else None),
            })
        for ligne in (UniteLogistiqueLigne.objects
                      .filter(company=company, lot_id__in=lots_ids)
                      .select_related('unite')
                      .order_by('id')):
            trouve = True
            chaine['aval'].append({
                'type': 'colis',
                'sscc': ligne.unite.sscc,
                'statut': ligne.unite.statut,
                'quantite': ligne.quantite,
            })

    # ── AVAL — équipement installé chez le client (n° de série) ───────────
    if serie:
        from apps.sav.selectors import equipement_scoped_by_serial
        equipement = equipement_scoped_by_serial(company, serie)
        if equipement is not None:
            trouve = True
            installation = equipement.installation
            if not lit_le_chantier(company, lecteur, installation):
                installation = None
            client_nom = ''
            if installation is not None and installation.client_id:
                client = installation.client
                client_nom = f'{client.nom} {client.prenom or ""}'.strip()
            chaine['aval'].append({
                'type': 'equipement',
                'equipement_id': equipement.id,
                'statut': equipement.statut,
                'chantier_reference': (installation.reference
                                       if installation is not None else None),
                'client_nom': client_nom or None,
            })
        if produit is not None:
            from apps.installations.selectors import (
                serie_entrepot_scoped_by_serial,
            )
            serie_entrepot = serie_entrepot_scoped_by_serial(
                company, produit.id, serie)
            if serie_entrepot is not None:
                trouve = True
                chaine['stock'].update({
                    'emplacement_id': serie_entrepot.emplacement_id,
                    'quantite_restante': (
                        1 if serie_entrepot.statut == 'en_stock' else 0),
                })

    if not trouve:
        return None
    if produit is None and not lots:
        # Un produit peut rester inconnu (série reçue sans ligne produit) :
        # la chaîne reste honnête plutôt que d'inventer un produit.
        chaine['produit'] = None
    return chaine


# NTWMS18 — champ AUTEUR associé à chaque champ de date agrégé par
# ``productivite_operateur`` (filtre « un seul opérateur »).
_AUTEURS = {
    'date': 'created_by',
    'scanne_le': 'scanne_par',
    'created_at': 'cree_par',
}


def productivite_operateur(company, *, user=None, debut=None, fin=None):
    """NTWMS18 — lignes traitées PAR OPÉRATEUR et PAR TYPE d'opération.

    Aucun nouveau modèle : tout est déjà horodaté et signé côté existant —
    ``MouvementStock.created_by`` (réceptions/rangements/prélèvements/
    ajustements/rebuts), ``UniteLogistiqueLigne.scanne_par`` (colisage,
    NTWMS11) et ``VaguePicking.cree_par`` (préparation de tournée). Les
    ordres d'assemblage d'atelier (``installations``, FG328) ne sont PAS
    comptés ici : leur exposition par opérateur demanderait un nouveau
    sélecteur dans ``installations`` — hors périmètre de cette app.

    ``debut``/``fin`` sont des DATES fournies par l'appelant (bornes incluses,
    jamais l'horloge lue ici). Renvoie
    ``[{operateur_id, operateur, total, operations: {…}}]`` trié du plus
    productif au moins productif. LECTURE SEULE — indicateur, JAMAIS un
    instrument de sanction automatisée.
    """
    from django.db.models import Count

    from .models import MouvementStock
    from .models_wms import UniteLogistiqueLigne, VaguePicking

    def _borner(qs, champ):
        if debut:
            qs = qs.filter(**{f'{champ}__date__gte': debut})
        if fin:
            qs = qs.filter(**{f'{champ}__date__lte': fin})
        if user is not None:
            qs = qs.filter(**{f'{_AUTEURS[champ]}': user})
        return qs

    agrege = {}

    def _ajouter(auteur_id, auteur_nom, operation, nombre):
        if not auteur_id:
            return
        ligne = agrege.setdefault(auteur_id, {
            'operateur_id': auteur_id, 'operateur': auteur_nom or '',
            'total': 0, 'operations': {}})
        ligne['operations'][operation] = (
            ligne['operations'].get(operation, 0) + nombre)
        ligne['total'] += nombre

    mouvements = _borner(
        MouvementStock.objects.filter(company=company,
                                      created_by__isnull=False), 'date')
    for row in (mouvements
                .values('created_by', 'created_by__username', 'type_mouvement')
                .annotate(nb=Count('id'))):
        _ajouter(row['created_by'], row['created_by__username'],
                 row['type_mouvement'], row['nb'])

    colisages = _borner(
        UniteLogistiqueLigne.objects.filter(company=company,
                                            scanne_par__isnull=False),
        'scanne_le')
    for row in (colisages
                .values('scanne_par', 'scanne_par__username')
                .annotate(nb=Count('id'))):
        _ajouter(row['scanne_par'], row['scanne_par__username'], 'colisage',
                 row['nb'])

    vagues = _borner(
        VaguePicking.objects.filter(company=company,
                                    cree_par__isnull=False), 'created_at')
    for row in (vagues
                .values('cree_par', 'cree_par__username')
                .annotate(nb=Count('id'))):
        _ajouter(row['cree_par'], row['cree_par__username'], 'vague',
                 row['nb'])

    return sorted(agrege.values(), key=lambda ligne: (-ligne['total'],
                                                      ligne['operateur']))


def suggerer_reslotting(company, *, depuis=None, jusqu_a=None,
                        limite=50):
    """NTWMS30 — produits de CLASSE A rangés trop loin de l'expédition.

    La « distance à l'expédition » est l'ordre de parcours du casier
    (``BinLocation.ordre``, FG319 — c'est exactement l'axe que le serpentin
    NTWMS28 remonte) : plus il est élevé, plus le magasinier marche. Un
    produit à forte rotation (classe A, NTWMS13) rangé au-delà de la MÉDIANE
    des casiers occupés est signalé, avec le casier proche le plus
    intéressant comme cible.

    LECTURE SEULE, aucune action automatique : le magasinier valide (ou non)
    en passant par le transfert existant. Renvoie
    ``[{produit_id, produit_nom, classe_abc, bin_actuel_id, bin_actuel_code,
    ordre_actuel, bin_suggere_id, bin_suggere_code, ordre_suggere,
    gain_ordre, quantite}]``, du gain le plus fort au plus faible.
    """
    from .models import Produit

    if company is None:
        return []
    classes = classes_abc_produits(company, depuis=depuis, jusqu_a=jusqu_a)
    produits_a = [pid for pid, classe in classes.items() if classe == 'A']
    if not produits_a:
        return []

    # Casiers de la société, par ordre de parcours croissant (le plus proche
    # de la sortie d'abord). Le modèle est atteint par l'accesseur de NOTRE
    # propre string-FK : aucun import de `apps.installations.models`.
    from .models_wms import LignePicking

    modele_bin = LignePicking._meta.get_field('bin').related_model
    casiers = list(modele_bin.objects.filter(
        company=company, archived=False).order_by('ordre', 'code'))
    if not casiers:
        return []
    ordres = sorted(casier.ordre for casier in casiers)
    # Médiane BASSE : avec un nombre pair de casiers, on retient la borne du
    # bas — un casier situé au-delà est « loin » sans ambiguïté.
    mediane = ordres[(len(ordres) - 1) // 2]

    # Casiers déjà occupés par un produit de classe A : on ne propose pas de
    # déloger une autre référence à forte rotation.
    occupes_par_a = set()
    for produit in Produit.objects.filter(company=company, id__in=produits_a):
        for casier in localisation_casiers(produit):
            occupes_par_a.add(casier['bin_id'])

    suggestions = []
    for produit in (Produit.objects
                    .filter(company=company, id__in=produits_a)
                    .order_by('nom')):
        for casier in localisation_casiers(produit):
            ordre_actuel = casier['ordre'] or 0
            if ordre_actuel <= mediane:
                continue  # déjà proche de l'expédition
            cible = next(
                (c for c in casiers
                 if c.ordre < ordre_actuel and c.id not in occupes_par_a
                 and c.emplacement_id == casier['emplacement_id']), None)
            if cible is None:
                continue
            suggestions.append({
                'produit_id': produit.id,
                'produit_nom': produit.nom,
                'classe_abc': 'A',
                'bin_actuel_id': casier['bin_id'],
                'bin_actuel_code': casier['code'],
                'ordre_actuel': ordre_actuel,
                'bin_suggere_id': cible.id,
                'bin_suggere_code': cible.code,
                'ordre_suggere': cible.ordre,
                'gain_ordre': ordre_actuel - cible.ordre,
                'quantite': casier['quantite'],
            })
    suggestions.sort(key=lambda s: (-s['gain_ordre'], s['produit_nom']))
    return suggestions[:limite]


def _produit_du_lot(company, numero_lot):
    """Produit portant ce numéro de lot (ou ``None``)."""
    from .models import LotEntrepot

    lot = (LotEntrepot.objects
           .filter(company=company, numero_lot=numero_lot)
           .select_related('produit').first())
    return lot.produit if lot is not None else None


def classe_abc_produit(produit, *, depuis=None, jusqu_a=None):
    """Classe ABC d'UN produit (``'A'``/``'B'``/``'C'``)."""
    if produit is None:
        return 'C'
    classes = classes_abc_produits(
        produit.company, depuis=depuis, jusqu_a=jusqu_a)
    return classes.get(produit.id, 'C')


def mouvements_par_references(company, references):
    """ACHT1424 — ``selectors.mouvements_par_reference`` EN LOT : les
    mouvements de ``company`` dont la référence est l'une de ``references``,
    UNE requête quel que soit leur nombre. Lecture seule (champs plats via
    ``.values_list`` côté appelant)."""
    from .models import MouvementStock

    refs = {r for r in references if r}
    if not refs:
        return MouvementStock.objects.none()
    return MouvementStock.objects.filter(company=company, reference__in=refs)
