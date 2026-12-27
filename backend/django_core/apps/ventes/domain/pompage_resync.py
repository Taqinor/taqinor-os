"""P99-15 — un devis AGRICOLE en brouillon suit la pose de son calepinage.

Le nombre de panneaux dessinés fait foi : les lignes qui en dépendent (panneaux,
structure au sol, socles, coffret DC) sont recalculées par LA composition du
pompage (``core.pompage.kit.composer_kit``), jouée pour l'ancien compte et pour
le nouveau. Une ligne ne suit que si elle portait encore la valeur composée ;
sinon elle reste telle quelle et le vendeur est averti. La pompe, le variateur,
les prix et les remises ne bougent jamais ici, ni le statut du devis.
"""
from decimal import Decimal

#: Les clés de ``composer_kit`` dont la QUANTITÉ suit le nombre de panneaux.
CLES_AU_PANNEAU = ('panneaux', 'structure', 'socles')

AUCUN_PANNEAU_DESSINE = ('Aucun panneau dessiné dans le calepinage : le devis agricole garde ses '
                         'lignes. Dessinez le champ, puis mettez le devis à jour.')
AUCUNE_LIGNE_PANNEAU = ('Ce devis agricole n\'a pas de ligne de panneaux : ajoutez-la dans le '
                        'devis, puis mettez-le à jour.')
PLUSIEURS_MODELES = ('Ce devis agricole porte plusieurs modèles de panneaux : le nombre dessiné ne '
                     'dit pas lequel changer. Corrigez les quantités dans le devis.')

#: Lot 90, A60 — le code stable de l'avertissement servi dans ``alertes`` à l'enregistrement d'un devis.
CODE_ONDULEUR_BATTERIE = 'pompage_onduleur_ou_batterie'
PHRASE_ONDULEUR_BATTERIE = ('« %s » : un pompage solaire fonctionne sans onduleur ni batterie. La ligne est '
                            'enregistrée telle quelle ; retirez-la si elle n\'était pas voulue.')


def alertes_onduleur_ou_batterie(devis):
    """Lot 90, A60 — un onduleur ou une batterie au devis de POMPAGE : accepté, jamais en silence. Même classement
    que le devis (rôle rangé, sinon nom) ; un article de pompage (variateur) n'est ni l'un ni l'autre."""
    from apps.stock.selectors import role_pompage_produit

    from .. import solar_classification as sc
    from .lignes import _classe_ligne

    if devis.mode_installation != 'agricole':
        return []
    return [{'code': CODE_ONDULEUR_BATTERIE, 'message': PHRASE_ONDULEUR_BATTERIE % ligne.designation}
            for ligne in devis.lignes.select_related('produit', 'produit__categorie').order_by('ordre', 'pk')
            if ligne.type_ligne == 'produit' and (ligne.quantite or 0) > 0
            and not (ligne.produit_id and role_pompage_produit(ligne.produit))
            and (_classe_ligne(ligne, sc.is_inverter) or _classe_ligne(ligne, sc.is_battery))]


def _cle_de_la_ligne(ligne, roles):
    """La clé de ``composer_kit`` que porte cette ligne, ``None`` hors du kit du champ."""
    from .catalogue import classer_produit

    role = roles.get(ligne.produit_id)
    if role in ('structure_sol', 'protection_dc'):
        return {'structure_sol': 'structure', 'protection_dc': 'coffret_dc'}[role]
    if role:
        return None
    classe = getattr(ligne.produit, 'role_devis', None) or classer_produit(ligne.produit.nom)
    return {'panneau': 'panneaux', 'socle': 'socles'}.get(classe)


def _compositions(devis, facture, catalogue, comptes):
    """Les lignes composées ``{clé: ligne}`` de chaque compte, et le nombre de chaînes de chacun."""
    from core.pompage.champ import _chaines_pour, spec_module
    from core.pompage.kit import composer_kit

    from .pompage import _parametres_kit, resoudre_entrees

    produits = catalogue['pompage']
    res, reglages = resoudre_entrees(devis.company, {}, devis=devis, lead=devis.lead)
    communs = _parametres_kit(res, reglages, catalogue, produits)
    variateur, module = facture['variateur'], spec_module(facture['panneau'])
    rendu = []
    for nb in comptes:
        chaines = {}
        if variateur and module is not None and facture['nb_variateurs'] == 1:
            chaines = _chaines_pour(variateur, module, nb, None, compte_fixe=True)[1]
        kit = composer_kit(
            mode_pompe='existante', variateur=variateur, panneau=facture['panneau'], nb_panneaux=nb,
            nb_chaines=chaines.get('paralleles'), motif_chaines=chaines.get('motif'),
            alimentation=res.valeur('alim'), **communs)
        rendu.append(({ligne['cle']: ligne for ligne in kit['inclus']}, chaines.get('paralleles')))
    return rendu


def _porter_quantites(lignes, avant, apres, avertissements):
    """Porte les quantités recalculées ; rend ``(lignes touchées, panneaux verrouillés)``."""
    from .lignes import porter_quantite
    from .resynchronisation import _avertir_verrouillee, _quantite_verrouillee

    touchees, panneaux_verrouilles = 0, False
    for cle, ligne in lignes:
        if cle not in CLES_AU_PANNEAU or cle not in apres:
            continue
        ancienne, nouvelle = Decimal(avant[cle]['quantite']), Decimal(apres[cle]['quantite'])
        if ligne.quantite == nouvelle:
            continue
        if _quantite_verrouillee(ligne):
            _avertir_verrouillee(avertissements, [ligne], 'le nombre de panneaux du calepinage')
            panneaux_verrouilles = panneaux_verrouilles or cle == 'panneaux'
        elif ligne.quantite != ancienne:
            avertissements.append(
                'La quantité de « %s » n\'est pas celle du calcul : elle reste telle quelle, à '
                'vérifier.' % ligne.designation)
        else:
            porter_quantite(ligne, nouvelle)
            touchees += 1
    return touchees, panneaux_verrouilles


def _porter_coffret(devis, lignes, avant, apres, avertissements):
    """Le coffret DC suit le nombre de chaînes ; rend le nombre de lignes touchées."""
    from apps.stock.selectors import get_produit_scoped

    from .lignes import poser_prix_unitaire

    coffrets = [ligne for cle, ligne in lignes if cle == 'coffret_dc']
    (kit_avant, chaines_avant), (kit_apres, chaines_apres) = avant, apres
    if not coffrets or (chaines_avant and chaines_avant == chaines_apres):
        return 0
    ancien = (kit_avant.get('coffret_dc') or {}).get('produit')
    nouveau = (kit_apres.get('coffret_dc') or {}).get('produit')
    ligne = coffrets[0]
    if ligne.produit_id == nouveau and chaines_apres:
        return 0
    produit = get_produit_scoped(devis.company, nouveau) if nouveau and chaines_apres else None
    if (produit is None or not produit.prix_vente or len(coffrets) > 1
            or ligne.produit_id != ancien or getattr(ligne, 'prix_manuel', False)):
        avertissements.append(
            'Le nombre de chaînes a pu changer : vérifiez que « %s » convient toujours.'
            % ligne.designation)
        return 0
    ligne.produit, ligne.designation = produit, produit.nom
    poser_prix_unitaire(ligne, Decimal(produit.prix_vente))
    ligne.save(update_fields=['produit', 'designation', 'prix_unitaire'])
    return 1


def _ranger_la_conception(devis, layout, toiture, empreinte, avertissements):
    """Le document et la puissance du devis ; jamais son statut. Rend le kWc des lignes."""
    from .creation_calepinage import _calepinage_range
    from .etude_schema import CALEPINAGE, appliquer
    from .scenario import puissance_kwc_du_devis

    devis.roof_layout = _calepinage_range(layout, toiture, None)[0]
    if empreinte:
        devis.layout_hash = empreinte
    kwc = puissance_kwc_du_devis(devis, avertissements=avertissements)
    appliquer(devis, proprietaire=CALEPINAGE, puissance_kwc=kwc or None)
    devis.save(update_fields=['roof_layout', 'layout_hash', 'etude_params'])
    return kwc


def vend_un_pompage(devis):
    """Lot 90, A23 — le devis vend une pompe et ni onduleur ni batterie : c'est un pompage, même si son marché ne dit
    pas « agricole ». Une maison qui ajoute une pompe garde son onduleur, donc sa composition."""
    from apps.stock.selectors import role_pompage_produit

    from .revision_lignes import RELATIONS, classe_de_la_ligne

    lignes = [(li, role_pompage_produit(li.produit)) for li in devis.lignes.select_related(*RELATIONS)
              if li.produit_id]
    return any(role == 'pompe' for _li, role in lignes) and not any(
        role is None and (classe_de_la_ligne(li) or '').startswith(('onduleur', 'batterie')) for li, role in lignes)


def suivre_la_pose(devis, layout, toiture, *, nb_dessines, empreinte, comptes_avant):
    """Porte un brouillon agricole (VERROUILLÉ par l'appelant, dans sa transaction) au nombre de
    panneaux dessinés. Rend le dict de ``resynchronisation.reconcilier`` ; lève ``SyncLayoutError``
    avant toute écriture quand le devis ne peut pas suivre."""
    from .lignes import retarifer_forfaits_par_panneau
    from .pompage import _panneau_de_l_etude, facture_du_devis, lire_catalogue
    from .resynchronisation import SyncLayoutError
    from .scenario import puissance_kwc_du_devis

    catalogue = lire_catalogue(devis.company, panneau_defaut=_panneau_de_l_etude(devis.company, devis))
    facture = facture_du_devis(devis, catalogue)
    au_devis = facture['nb_panneaux']
    for refuse, phrase in ((nb_dessines <= 0, AUCUN_PANNEAU_DESSINE),
                           (au_devis <= 0, AUCUNE_LIGNE_PANNEAU),
                           (facture['modeles_panneaux'] > 1, PLUSIEURS_MODELES)):
        if refuse:
            raise SyncLayoutError(phrase)
    resultat = {'inchange': True, 'panneaux': au_devis, 'kwc': puissance_kwc_du_devis(devis) or 0,
                'scenario': 'reseau', 'batterie': False, 'lignes_modifiees': 0,
                'lignes_ajoutees': 0, 'avertissements': []}
    if au_devis == nb_dessines and empreinte and devis.layout_hash == empreinte:
        return resultat
    avertissements = resultat['avertissements']
    modifiees, verrouille = 0, False
    if au_devis != nb_dessines:
        avant, apres = _compositions(devis, facture, catalogue, (au_devis, nb_dessines))
        roles = {p.get('id'): p.get('role_pompage') for p in catalogue['pompage']}
        lignes = [(_cle_de_la_ligne(ligne, roles), ligne)
                  for ligne in devis.lignes.select_related('produit').order_by('ordre', 'id')
                  if ligne.produit_id and not ligne.optionnelle]
        modifiees, verrouille = _porter_quantites(lignes, avant[0], apres[0], avertissements)
        modifiees += _porter_coffret(devis, lignes, avant, apres, avertissements)
        retarifer_forfaits_par_panneau(devis, avertissements=avertissements,
                                       comptes_avant=comptes_avant)
    # Une quantité tapée laisse un écart : l'ancienne empreinte reste, le devis reste « à rejouer ».
    kwc = _ranger_la_conception(devis, layout, toiture, None if verrouille else empreinte,
                                avertissements)
    return dict(resultat, inchange=False, kwc=kwc or 0, lignes_modifiees=modifiees,
                panneaux=facture_du_devis(devis, catalogue)['nb_panneaux'])
