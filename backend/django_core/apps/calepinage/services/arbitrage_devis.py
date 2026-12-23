"""ACAL2178 (D-ACAL-321) — le calepinage et son devis en BROUILLON ne sont pas d'accord : on demande.

Décision du fondateur (22/12/2026) : ni l'atelier ni le devis ne gagne en silence. Ce module compare ce que
les deux portent (onduleur, panneaux, batterie ; pas la structure), sert la liste des écarts sans aucun prix,
et applique le choix : garder le devis (le calepinage reprend ses éléments, par ``electrique.enregistrer_entree`` et ses
contrôles) ou garder le calepinage (l'écran ouvre ensuite l'aperçu de la resynchronisation, qui reste le SEUL
chemin d'écriture du devis). Le choix se fait ARTICLE PAR ARTICLE (:func:`choix_par_article`) : l'onduleur du
devis et la batterie du calepinage, par exemple. Un devis envoyé n'est pas concerné : sa mise à jour crée une
version 2.
"""
from __future__ import annotations

import hashlib
import json

from django.db import transaction

from .valeurs import nombre

GARDER_DEVIS = 'devis'
GARDER_CALEPINAGE = 'calepinage'

#: Rôles figés d'une ligne d'onduleur (``core.product_roles.ROLES_DEVIS``) : les deux au devis = deux options.
ROLE_ONDULEUR_RESEAU = 'onduleur_reseau'
ROLE_ONDULEUR_HYBRIDE = 'onduleur_hybride'

LIBELLES = {'onduleur': 'Onduleur', 'panneau': 'Panneaux', 'batterie': 'Batterie'}

GESTE_ONDULEUR = '« Garder le devis » désigne cet onduleur dans le calepinage.'
GESTE_ONDULEUR_A_LA_MAIN = ('Le devis ne désigne pas un onduleur unique du catalogue : choisissez-le à l’étape '
                            'Électrique, ou mettez à jour le devis.')
GESTE_PANNEAUX = 'Les panneaux se règlent dans le dessin, à l’étape Panneaux, ou en mettant à jour le devis.'
GESTE_BATTERIE = '« Garder le devis » désigne cette batterie dans le calepinage.'
GESTE_BATTERIE_RETIREE = '« Garder le devis » retire la batterie désignée dans le calepinage.'
GESTE_BATTERIE_A_LA_MAIN = ('Le devis ne désigne pas une batterie unique du catalogue : choisissez-la à l’étape '
                            'Électrique, ou mettez à jour le devis.')
GESTE_BATTERIE_ABSENTE = ('« Garder le devis » désigne cette batterie dans le calepinage. Pour un projet sans '
                          'batterie, gardez le calepinage puis mettez à jour le devis : elle en sera retirée.')
GESTE_BATTERIE_ABSENTE_A_LA_MAIN = ('Le devis ne désigne pas une batterie unique du catalogue : choisissez-la à '
                                    'l’étape Électrique, ou gardez le calepinage puis mettez à jour le devis : elle en '
                                    'sera retirée.')
AUCUNE_BATTERIE = 'aucune batterie'

PHRASE = ('Le calepinage et le devis en brouillon ne portent pas les mêmes éléments : %s. Le contrôle électrique '
          'juge ceux du calepinage tant que vous n’avez pas choisi.')
ALERTE = ('Ce contrôle juge les éléments du calepinage (%s) ; ils diffèrent de ceux du devis en brouillon. '
          'Choisissez lequel garder.')
MESSAGE_PERIME = ('Le devis ou le calepinage a changé depuis l’affichage : relisez les différences, puis '
                  'choisissez de nouveau.')
MESSAGE_RIEN_A_REPRENDRE = ('Aucun de ces éléments ne peut être repris du devis automatiquement : modifiez le '
                            'calepinage, ou mettez à jour le devis.')
MESSAGE_CHOIX = 'Choisissez « devis » ou « calepinage ».'
MESSAGE_CHOIX_VIDE = 'Choisissez « devis » ou « calepinage » pour chaque article affiché.'
MESSAGE_CHOIX_INCONNU = '« %s » n’est pas un article à choisir : onduleur, panneau ou batterie.'
MESSAGE_CHOIX_COTE = '%s : choisissez « devis » ou « calepinage ».'
MESSAGE_CHOIX_SANS_ECART = '%s : le devis et le calepinage sont d’accord, il n’y a rien à choisir.'
MESSAGE_CHOIX_MANQUANT = '%s : dites aussi ce que vous gardez, le devis ou le calepinage.'
MESSAGE_NON_REPRIS = '%s : le choix « devis » ne peut pas être repris. %s'
MESSAGE_HYBRIDE_SANS_BATTERIE = ('Batterie : « %s » est un onduleur hybride, le devis le vend avec une batterie. '
                                 'Gardez aussi la batterie, ou gardez l’autre onduleur.')


class ArbitrageRefuse(ValueError):
    """409 — le choix ne s'applique pas ; ``champ`` nomme ce qui est en cause."""

    def __init__(self, message, *, champ):
        super().__init__(message)
        self.champ = champ


def _compte_lisible(valeur):
    """Un compte lisible : entier quand il l'est, ``None`` quand il n'est pas établi."""
    lu = nombre(valeur)
    return int(lu) if lu is not None and lu.is_integer() else lu


def _meme_nom(gauche, droite):
    return ' '.join(str(gauche or '').split()).casefold() == ' '.join(str(droite or '').split()).casefold()


def _porte(ligne, retenu):
    """La ligne du devis porte-t-elle le produit du calepinage ? Une ligne libre se compare par son nom ; un
    calepinage sans produit connu (panneaux dessinés sans fiche) ne contredit aucun produit."""
    if retenu.get('produit') is None:
        return True
    if ligne.get('produit') is None:
        return _meme_nom(ligne.get('designation'), retenu.get('designation'))
    return str(ligne['produit']) == str(retenu['produit'])


def _portees(lignes):
    """Les lignes de chaque option du devis (sans / avec batterie), lignes communes comprises."""
    options = [[ligne for ligne in lignes if (ligne.get('variante') or '') in ('', option)]
               for option in ('sans', 'avec')]
    return [option for option in options if option]


def _cote_devis(lignes):
    """``{produit, designation, quantite}`` des lignes montrées ; ``produit`` seulement s'il est unique."""
    if not lignes:
        return None
    produits = {ligne.get('produit') for ligne in lignes}
    noms = list(dict.fromkeys(ligne.get('designation') or '' for ligne in lignes))
    return {'produit': next(iter(produits)) if len(produits) == 1 else None,
            'designation': ' + '.join(nom for nom in noms if nom),
            'quantite': _compte_lisible(sum(ligne.get('quantite') or 0 for ligne in lignes))}


def _lignes_montrees(portees, comparee):
    """``(lignes, seules)`` — les lignes du devis à montrer face au calepinage : celles du produit de la ligne que
    la mise à jour compare (identifiant ``comparee``), dans son option ; ``seules`` est faux quand un autre produit
    du même rôle est vendu à côté (« garder le devis » ne saurait le reprendre). Sans ligne : la 1re option."""
    for option in portees:
        ligne = next((li for li in option if comparee is not None and li.get('pk') == comparee), None)
        if ligne is not None:
            montrees = [li for li in option if li is ligne or (
                ligne['produit'] is not None and li['produit'] == ligne['produit'])]
            return montrees, not any(li not in montrees and li.get('role') == ligne.get('role') for li in option)
    return (portees[0] if portees else []), True


def _ecart(element, lignes, retenu, ligne_comparee):
    """L'écart d'UN élément (``{devis, calepinage, seules}``), ``None`` quand une option du devis concorde."""
    calepinage = {'produit': retenu.get('produit'), 'designation': retenu.get('designation') or '',
                  'quantite': _compte_lisible(retenu.get('quantite'))}
    portees = _portees(lignes)
    concordantes = [option for option in portees if any(_porte(ligne, retenu) for ligne in option)]
    if not concordantes:
        montrees, seules = _lignes_montrees(portees, None if element == 'panneau' or not lignes
                                            else ligne_comparee(element, retenu))
        return {'devis': _cote_devis(montrees), 'calepinage': calepinage, 'seules': seules}
    # Les panneaux se comparent au TOTAL (plusieurs modules possibles), le reste au produit retenu.
    comparees = [option if element == 'panneau' else [ligne for ligne in option if _porte(ligne, retenu)]
                 for option in concordantes]
    cotes = [_cote_devis(option) for option in comparees]
    if calepinage['quantite'] is None or any(cote['quantite'] == calepinage['quantite'] for cote in cotes):
        return None
    return {'devis': cotes[0], 'calepinage': calepinage}


def _batterie_du_devis_seul(lignes):
    """La batterie que le devis vend et que le calepinage ne désigne pas ; ``None`` quand une option du devis se
    vend sans batterie (variantes des lignes, ou onduleur réseau à côté d'un hybride) : le calepinage suit celle-là."""
    batteries = [ligne for ligne in lignes if ligne['element'] == 'batterie']
    if any(ligne.get('variante') for ligne in lignes):
        options = [[ligne for ligne in batteries if (ligne.get('variante') or '') in ('', option)]
                   for option in ('sans', 'avec')]
    elif {ROLE_ONDULEUR_RESEAU, ROLE_ONDULEUR_HYBRIDE} <= {ligne.get('role') for ligne in lignes}:
        return None
    else:
        options = [batteries]
    return {'devis': _cote_devis(options[-1]), 'calepinage': None} if all(options) else None


def _reprise(element, devis, calepinage, seules=True):
    """``(reprise_possible, geste)`` — ce que « Garder le devis » sait faire de cet élément."""
    if element == 'panneau':
        return False, GESTE_PANNEAUX
    unique = seules and bool(devis) and devis['produit'] is not None
    if element == 'onduleur':
        return unique, GESTE_ONDULEUR if unique else GESTE_ONDULEUR_A_LA_MAIN
    if devis is None:
        return True, GESTE_BATTERIE_RETIREE
    if calepinage is None:
        return unique, GESTE_BATTERIE_ABSENTE if unique else GESTE_BATTERIE_ABSENTE_A_LA_MAIN
    return unique, GESTE_BATTERIE if unique else GESTE_BATTERIE_A_LA_MAIN


def _comparer(lignes, retenus, ligne_comparee=lambda element, retenu: None):
    """Les écarts entre les ``lignes`` du devis (``{element, variante, produit, designation, quantite}``) et
    les éléments ``retenus`` par le calepinage (``{element: {produit, designation, quantite}}``). Fonction
    PURE. ``ligne_comparee(element, retenu)`` : l'identifiant de la ligne que la mise à jour du devis compare à
    l'article retenu, pour montrer la même. Un onduleur ou des panneaux que le calepinage ne désigne pas ne
    sont pas un écart (l'étape n'est pas faite) ; une batterie vendue par le devis seul en est un. Un devis
    vide n'en a aucun."""
    if not lignes:
        return []
    ecarts = []
    for element, libelle in LIBELLES.items():
        retenu = retenus.get(element)
        if retenu:
            trouve = _ecart(element, [li for li in lignes if li['element'] == element], retenu, ligne_comparee)
        else:
            trouve = _batterie_du_devis_seul(lignes) if element == 'batterie' else None
        if trouve:
            possible, geste = _reprise(element, trouve['devis'], trouve['calepinage'], trouve.pop('seules', True))
            ecarts.append({'element': element, 'libelle': libelle, **trouve,
                           'reprise_possible': possible, 'geste': geste})
    return ecarts


def _element_du_role(role):
    from core.product_roles import est_onduleur_devis

    return 'onduleur' if est_onduleur_devis(role) else role if role in LIBELLES else None


def _le_nom_seul_dit_batterie(ligne):
    """B73-D2 — la ligne n'est « batterie » que par un mot de son nom (« Support batterie au sol ») : ni rôle déclaré
    ou rangé d'ailleurs, ni fiche ni catégorie de batterie, ni capacité lue dans le nom (celle que le PDF compte).
    « Batterie … » nomme l'article lui-même : sans fiche, elle reste une batterie, dite non simulée."""
    from .equipements import classer_produit_nom, kwh_du_nom, type_fiche_produit

    nom = (ligne.designation or '').strip()
    if nom.lower().startswith('batterie') or kwh_du_nom(nom) or classer_produit_nom(nom) != 'batterie':
        return False
    produit = ligne.produit if ligne.produit_id else None
    return produit is None or not (
        produit.role_devis == 'batterie' or type_fiche_produit(produit) == 'batterie'
        or getattr(produit.categorie, 'type_equipement', None) == 'batterie')


def _lignes_du_devis(devis, lignes=None):
    """Les lignes COMPTÉES du devis (options non activées et notes exclues), sans aucun prix. P94-02 — une ligne
    sans rôle, que son nom ne classe pas (« Pack 10 kWh »), est une batterie quand la FICHE de son produit le dit ;
    un accessoire que seul son nom dit batterie n'en est pas une. ``lignes`` : déjà lues par l'appelant."""
    from .devis_apercu import _role_de_ligne
    from .equipements import type_fiche_produit

    lues = []
    for ligne in (devis.lignes.select_related('produit').order_by('ordre', 'pk') if lignes is None
                  else sorted(lignes, key=lambda ligne: (ligne.ordre, ligne.pk))):
        role = _role_de_ligne(ligne) if ligne.compte_dans_totaux else None
        element = _element_du_role(role) if role else None
        if (role is None and ligne.compte_dans_totaux and ligne.produit_id
                and type_fiche_produit(ligne.produit) == 'batterie'):
            element = role = 'batterie'
        if element and not (element == 'batterie' and _le_nom_seul_dit_batterie(ligne)):
            lues.append({'pk': ligne.pk, 'element': element, 'role': role, 'variante': ligne.variante or '',
                         'produit': ligne.produit_id, 'designation': ligne.designation or '',
                         'quantite': ligne.quantite})
    return lues


def _nom_du_produit(company, identifiant):
    from .produits_de_page import get_produit_scoped

    produit = get_produit_scoped(company, identifiant) if identifiant not in (None, '') else None
    return getattr(produit, 'nom', '') or ''


def _onduleur_retenu(calepinage, entree, a_chaud):
    """L'onduleur que le contrôle électrique JUGE ; son nombre n'est dit que s'il est établi."""
    from .devis import _onduleur_designe
    from .electrique import resoudre_materiel

    resolu = resoudre_materiel(calepinage.company, entree, calepinage=calepinage)
    identifiant = resolu['produits'].get('onduleur')
    if identifiant is None:
        return None
    if a_chaud:  # dessin ou entrée non enregistrés : seul un nombre saisi compte
        brut = entree.get('nombre_onduleurs')
        nombre = brut if isinstance(brut, int) and not isinstance(brut, bool) and brut >= 1 else None
    else:
        designe = _onduleur_designe(calepinage) or {}
        nombre = designe.get('nombre') if str(designe.get('produit_id')) == str(identifiant) else None
    return {'produit': identifiant, 'designation': resolu['designations'].get('onduleur') or '', 'quantite': nombre}


def _panneaux_retenus(calepinage, layout):
    """Les panneaux posés sur les surfaces que le devis chiffre ; ``None`` sans pose ou sélection illisible."""
    from .devis import DevisRefuse, _devis_a_resynchroniser
    from .modules_pans import panneaux_poses

    if not isinstance(layout, dict) or not layout:
        return None
    try:
        _devis, chiffre = _devis_a_resynchroniser(calepinage, None, layout, None)
    except DevisRefuse:  # la surface vendue n'est plus au dessin : la resynchronisation le dira, nommée
        return None
    produit, nombre = panneaux_poses(chiffre)
    if not nombre:
        return None
    return {'produit': produit, 'designation': _nom_du_produit(calepinage.company, produit), 'quantite': nombre}


def _batterie_retenue(calepinage, entree):
    batterie = entree.get('batterie')
    if not isinstance(batterie, dict) or batterie.get('produit') in (None, ''):
        return None
    packs = batterie.get('packs')
    nombre = packs if isinstance(packs, int) and not isinstance(packs, bool) and packs >= 1 else None
    return {'produit': batterie['produit'], 'designation': _nom_du_produit(calepinage.company, batterie['produit']),
            'quantite': nombre}


def _brouillon_a_arbitrer(calepinage):
    """Le devis lié quand la question se pose : en brouillon, calepinage modifiable et non archivé."""
    from .archivage import est_archive
    from .devis import _devis_lie_actif
    from .verrou import est_verrouille

    if not getattr(calepinage, 'devis_id', None):
        return None
    devis = _devis_lie_actif(calepinage)
    if devis is None or devis.statut != 'brouillon' or est_archive(calepinage) or est_verrouille(calepinage):
        return None
    return devis


def _ecarts(calepinage, devis, *, entree=None, layout=None):
    from apps.ventes.services import ligne_comparee_au_calepinage

    from .electrique import entree_stockee

    lignes = _lignes_du_devis(devis)
    if not lignes:
        return []
    a_chaud = entree is not None or layout is not None
    entree = entree_stockee(calepinage) if entree is None else entree
    layout = calepinage.roof_layout if layout is None else layout
    return _comparer(lignes, {'onduleur': _onduleur_retenu(calepinage, entree, a_chaud),
                              'panneau': _panneaux_retenus(calepinage, layout),
                              'batterie': _batterie_retenue(calepinage, entree)},
                     lambda element, retenu: ligne_comparee_au_calepinage(devis, element, retenu['produit'],
                                                                          retenu['designation']))


def _jeton(ecarts):
    if not ecarts:
        return None
    return hashlib.sha256(json.dumps(ecarts, sort_keys=True, default=str).encode('utf-8')).hexdigest()


def _avec_caracteristiques(company, ecarts):
    """Chaque côté des écarts, avec la marque, la puissance et la capacité nominale que sa fiche publie."""
    from apps.stock.selectors import caracteristiques_materiel

    from .produits_de_page import get_produit_scoped

    def cote(element):
        if element is None:
            return None
        produit = get_produit_scoped(company, element['produit']) if element['produit'] not in (None, '') else None
        return {**element, **caracteristiques_materiel(produit)}

    return [{**ecart, 'devis': cote(ecart['devis']), 'calepinage': cote(ecart['calepinage'])} for ecart in ecarts]


def ecarts_avec_le_devis(calepinage, user):
    """Le document servi (contrat ``calepinage_ecarts_devis.json``). Lecture PURE, sans aucun prix."""
    from .devis import lit_les_devis
    from .devis_apercu import MOTIF_LECTURE_VENTES

    servi = {'ecarts': [], 'devis': None, 'phrase': None, 'jeton': None, 'motif': None}
    devis = _brouillon_a_arbitrer(calepinage)
    if devis is None:
        return servi
    if not lit_les_devis(user):
        return {**servi, 'motif': MOTIF_LECTURE_VENTES}
    ecarts = _ecarts(calepinage, devis)
    noms = ', '.join(ecart['libelle'].lower() for ecart in ecarts)
    return {**servi, 'ecarts': _avec_caracteristiques(calepinage.company, ecarts),
            'devis': {'id': devis.pk, 'reference': devis.reference},
            'phrase': PHRASE % noms if ecarts else None, 'jeton': _jeton(ecarts)}


def _signaler_au_verdict(evaluation, ecarts):
    """Le verdict électrique DIT qu'il juge les éléments du calepinage : une alerte, et « conforme » devient
    « alerte ». « bloquant » et « indetermine » restent ; seul le calepinage est nommé (aucun détail du devis)."""
    if not ecarts:
        return evaluation
    noms = ', '.join((ecart['calepinage']['designation'] or ecart['libelle'].lower()) if ecart['calepinage']
                     else AUCUNE_BATTERIE for ecart in ecarts)
    evaluation['alertes'] = [*(evaluation.get('alertes') or ()), ALERTE % noms]
    if evaluation.get('verdict') == 'conforme':
        evaluation['verdict'] = 'alerte'
    return evaluation


def signaler_ecart_devis(evaluation, calepinage, *, entree=None, layout=None):
    """:func:`_signaler_au_verdict` sur l'état jugé (enregistré, ou à chaud)."""
    devis = _brouillon_a_arbitrer(calepinage)
    if devis is None:
        return evaluation
    return _signaler_au_verdict(evaluation, _ecarts(calepinage, devis, entree=entree, layout=layout))


def _reprises_du_devis(ecarts, batterie_stockee):
    """L'entrée électrique à enregistrer pour « Garder le devis ». Fonction PURE ; ``{}`` : rien à reprendre."""
    donnees = {}
    for ecart in ecarts:
        if not ecart['reprise_possible']:
            continue
        devis = ecart['devis']
        quantite = (devis or {}).get('quantite')
        entier = quantite if isinstance(quantite, int) and quantite >= 1 else None
        if ecart['element'] == 'onduleur':
            donnees.update({'onduleur_produit': devis['produit'], 'nombre_onduleurs': entier})
        else:
            gardee = {cle: valeur for cle, valeur in (batterie_stockee or {}).items()
                      if cle not in ('produit', 'packs')}
            if devis is not None:
                gardee.update({'produit': devis['produit'], **({'packs': entier} if entier else {})})
            donnees['batterie'] = gardee or None
    return donnees


def _choisir_sans_batterie(calepinage, ecarts, user):
    """Lot 73 — « Garder le calepinage » devant une batterie que seul le devis porte : l'installation est SANS
    batterie. Le document l'écrit comme un CHOIX (``scenarioSource``), sans quoi la mise à jour du devis lirait
    une pose muette et garderait la batterie. Un calepinage sans dessin n'a rien à porter."""
    from .layout import LayoutRefuse, enregistrer_layout

    layout = calepinage.roof_layout
    if not isinstance(layout, dict) or not layout or not any(
            ecart['element'] == 'batterie' and ecart['calepinage'] is None for ecart in ecarts):
        return
    voulu = {cle: valeur for cle, valeur in layout.items() if cle != 'battery'}
    voulu.update(scenario='reseau', scenarioSource='choix')
    if voulu == layout:
        return
    try:
        enregistrer_layout(calepinage, voulu, user=user, libelle='Installation sans batterie')
    except LayoutRefuse as refus:
        raise ArbitrageRefuse(str(refus), champ='garde') from refus
    calepinage.refresh_from_db()


def erreur_de_forme(garde):
    """La phrase du 400 quand ``garde`` n'est ni un côté, ni un côté par article ; ``None`` quand il se lit."""
    cotes = (GARDER_DEVIS, GARDER_CALEPINAGE)
    if not isinstance(garde, dict):
        return None if isinstance(garde, str) and garde in cotes else MESSAGE_CHOIX
    if not garde:
        return MESSAGE_CHOIX_VIDE
    for element, cote in garde.items():
        if element not in LIBELLES:
            return MESSAGE_CHOIX_INCONNU % element
        if not isinstance(cote, str) or cote not in cotes:
            return MESSAGE_CHOIX_COTE % LIBELLES[element]
    return None


def choix_par_article(ecarts, garde):
    """``{element: côté gardé}`` pour les écarts VUS. Fonction PURE. Un seul côté (l'ancienne forme) vaut pour
    tous : ce que le devis ne sait pas rendre reste alors au calepinage, comme avant. Un côté par article doit
    couvrir chaque écart affiché, aucun autre, et ne demande au devis que ce qui peut en être repris."""
    if not isinstance(garde, dict):
        return {ecart['element']: garde for ecart in ecarts}
    vus = {ecart['element']: ecart for ecart in ecarts}
    for element in garde:
        if element not in vus:
            raise ArbitrageRefuse(MESSAGE_CHOIX_SANS_ECART % LIBELLES[element], champ='garde')
    for element, ecart in vus.items():
        if element not in garde:
            raise ArbitrageRefuse(MESSAGE_CHOIX_MANQUANT % ecart['libelle'], champ='garde')
        if garde[element] == GARDER_DEVIS and not ecart['reprise_possible']:
            raise ArbitrageRefuse(MESSAGE_NON_REPRIS % (ecart['libelle'], ecart['geste']), champ='garde')
    return dict(garde)


def _refuser_l_hybride_sans_batterie(calepinage, ecarts, choix):
    """Un choix MÊLÉ qui garde l'onduleur hybride d'un côté et l'absence de batterie de l'autre : la mise à jour
    composerait une batterie quand même (D-ACAL-159). On le dit avant, au lieu de ne pas suivre le choix."""
    from .produits_de_page import get_produit_scoped, specs_for_produit
    from .ratio_devis import famille_de_l_onduleur, onduleur_designe_est_hybride

    vus = {ecart['element']: ecart for ecart in ecarts}
    if (not {'onduleur', 'batterie'} <= set(vus) or choix['onduleur'] == choix['batterie']
            or vus['batterie'][choix['batterie']] is not None):
        return
    garde = vus['onduleur'][choix['onduleur']] or {}
    produit = get_produit_scoped(calepinage.company, garde['produit']) if garde.get('produit') else None
    if produit is not None and onduleur_designe_est_hybride(specs_for_produit(produit), produit.nom,
                                                            famille_de_l_onduleur(produit)):
        raise ArbitrageRefuse(MESSAGE_HYBRIDE_SANS_BATTERIE % produit.nom, champ='garde')


@transaction.atomic
def arbitrer(calepinage, garde, jeton, *, user):
    """Applique le choix du vendeur sur les écarts qu'il a VUS, puis rend les écarts relus. ``garde`` : un côté
    pour tous, ou un côté par article (:func:`choix_par_article`). Un refus ne laisse rien d'écrit.

    Raises:
        ArbitrageRefuse: écarts changés depuis l'affichage, choix incomplet, ou rien à reprendre.
        EntreeInvalide: l'élément du devis ne passe pas les contrôles de l'étape Électrique.
        VerrouilleRefuse: calepinage en lecture seule.
    """
    from .electrique import enregistrer_entree, entree_stockee
    from .variantes import onduleur_designe_a_la_main
    from .verrou import verifier_ecriture_autorisee

    verifier_ecriture_autorisee(calepinage, champ='garde')
    vus = ecarts_avec_le_devis(calepinage, user)
    if not vus['ecarts'] or vus['jeton'] != jeton:
        raise ArbitrageRefuse(MESSAGE_PERIME, champ='jeton')
    choix = choix_par_article(vus['ecarts'], garde)
    _refuser_l_hybride_sans_batterie(calepinage, vus['ecarts'], choix)
    du_devis, du_calepinage = ([ecart for ecart in vus['ecarts'] if choix[ecart['element']] == cote]
                               for cote in (GARDER_DEVIS, GARDER_CALEPINAGE))
    donnees = _reprises_du_devis(du_devis, entree_stockee(calepinage).get('batterie'))
    if du_devis and not donnees:
        raise ArbitrageRefuse(MESSAGE_RIEN_A_REPRENDRE, champ='garde')
    if du_calepinage and not onduleur_designe_a_la_main(calepinage):
        # La resynchronisation ne porte au devis qu'un onduleur DÉSIGNÉ : celui qui est jugé le devient.
        donnees.update({'onduleur_produit': ecart['calepinage']['produit'] for ecart in du_calepinage
                        if ecart['element'] == 'onduleur'})
    _choisir_sans_batterie(calepinage, du_calepinage, user)
    if donnees:
        enregistrer_entree(calepinage, donnees, user=user)
        calepinage.refresh_from_db()
    if du_calepinage:
        # P98-03 — la mise à jour posera l'article choisi, même sur une ligne du devis changée à la main.
        from .ecart_devis import suivre_le_calepinage  # la porte de ventes (cliquet des imports croisés)

        suivre_le_calepinage(_brouillon_a_arbitrer(calepinage), [ecart['element'] for ecart in du_calepinage])
    return ecarts_avec_le_devis(calepinage, user)


# ── D-ACAL-322 — la pompe du devis agricole et celle du calcul : même règle que pour l'onduleur ──
PHRASE_POMPE = 'Le devis %s et le calcul ne retiennent pas la même pompe : choisissez laquelle garder.'
PHRASE_POMPE_DEVIS_PARTI = ('Le devis %s est déjà parti et garde sa pompe ; le calcul en retient une autre. Gardez ici '
                            'la pompe du devis, ou préparez une nouvelle version du devis.')
#: Aucune écriture de ventes ne remplace la pompe d'un devis : le geste se fait à la main, l'écran le dit.
PHRASE_POMPE_CALCUL_GARDEE = ('Vous gardez la pompe du calcul. Le devis %s en porte encore une autre : remplacez-la à '
                              'la main dans le devis.')


def _pompe_du_devis_agricole(calepinage):
    """``(devis, pompe)`` du devis agricole courant du lead (borné société), ``(None, None)`` sans devis ni pompe."""
    lead_id = getattr(calepinage, 'lead_id', None)
    if not lead_id:
        return None, None
    from apps.ventes.selectors_calepinage import cible_du_devis_agricole_du_lead

    lu = cible_du_devis_agricole_du_lead(lead_id, getattr(calepinage, 'company', None))
    pompe = (lu or {}).get('pompe')
    return (lu['devis'], pompe) if pompe and pompe.get('produit') is not None else (None, None)


def _vise(choix, cote, produit):
    """Le choix rangé porte-t-il encore sur CE produit ? Une pompe changée depuis rouvre la question."""
    choix = choix if isinstance(choix, dict) else {}
    return choix.get(cote) is not None and str(choix[cote]) == str(produit)


def pompe_du_devis_a_garder(calepinage, choix):
    """Le produit à dimensionner quand l'utilisateur garde la pompe du devis ; ``None`` sans ce choix, ou quand le
    devis ne vend plus cette pompe (le calcul reprend sa sélection et la question est posée de nouveau)."""
    if not isinstance(choix, dict) or choix.get('cote') != GARDER_DEVIS:
        return None
    _devis, pompe = _pompe_du_devis_agricole(calepinage)
    return pompe['produit'] if pompe and _vise(choix, GARDER_DEVIS, pompe['produit']) else None


def ecart_pompe(calepinage, pompe, choix):
    """L'écart entre la pompe du devis agricole et ``pompe`` (celle du dernier dimensionnement), sans aucun prix ;
    ``None`` quand elles sont d'accord ou que l'une manque. ``garde`` vaut « calepinage » tant que ce choix porte sur
    les deux mêmes pompes et que le devis est un brouillon : seul un brouillon suit le calepinage."""
    if not isinstance(pompe, dict) or pompe.get('produit') is None:
        return None
    devis, vendue = _pompe_du_devis_agricole(calepinage)
    if vendue is None or str(vendue['produit']) == str(pompe['produit']):
        return None
    from apps.ventes.selectors_pompage import etat_du_devis_agricole

    brouillon = bool((etat_du_devis_agricole(devis['id'], calepinage.company) or {}).get('brouillon'))
    garde = (brouillon and isinstance(choix, dict) and choix.get('cote') == GARDER_CALEPINAGE
             and _vise(choix, GARDER_DEVIS, vendue['produit']) and _vise(choix, GARDER_CALEPINAGE, pompe['produit']))
    phrase = PHRASE_POMPE_CALCUL_GARDEE if garde else PHRASE_POMPE if brouillon else PHRASE_POMPE_DEVIS_PARTI
    return {'devis': {**devis, **vendue},
            'calepinage': {'produit': pompe['produit'], 'designation': pompe.get('nom') or '',
                           'pompe_kw': nombre(pompe.get('pompe_kw'))},
            'garde': GARDER_CALEPINAGE if garde else None,
            'calepinage_possible': brouillon,
            'phrase': phrase % devis['reference']}


def ecart_pompe_range(calepinage, resultat=None):
    """:func:`ecart_pompe` du dernier dimensionnement RANGÉ et du choix rangé avec lui."""
    resultat = getattr(calepinage, 'resultat', None) if resultat is None else resultat
    resultat = resultat if isinstance(resultat, dict) else {}
    dernier, saisie = resultat.get('pompage_dernier'), resultat.get('pompage_saisie')
    return ecart_pompe(calepinage, dernier.get('pompe') if isinstance(dernier, dict) else None,
                       saisie.get('choix_pompe') if isinstance(saisie, dict) else None)


def autre_pompe_au_devis(calepinage, resultat=None):
    """Le rapport d'étude doit-il dire que le devis prévoit une autre pompe ? Faux une fois le choix fait."""
    ecart = ecart_pompe_range(calepinage, resultat)
    return ecart is not None and ecart['garde'] is None
