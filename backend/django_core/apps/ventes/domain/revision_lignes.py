"""Lot 90, A2 — les lignes d'un devis RÉVISÉ sur la conception de son lead.

La recomposition remplace toutes les lignes de la version suivante. Deux règles :

* une ligne que la conception ne décide pas (coffret ajouté par le vendeur, câble que le kit ne
  compose pas…) et dont la provenance est inconnue est GARDÉE (:func:`garder_les_lignes_non_decidees`),
  sauf, à la révision, celle du même genre qu'une ligne composée : elle part (D-ACAL-387, 27/12/2026) ;
* tout ce qui change entre les deux versions est DIT (:func:`lignes_changees`).

Aucun prix n'est décidé ici, aucun statut n'est écrit (règle #4).
"""
import contextlib
import re
from contextvars import ContextVar
from decimal import Decimal

from core.money import quantize_mad

from .classe_ligne import SERVICE_D_ENTRETIEN, entretien_sous_un_autre_article

#: Ce que la conception décide toujours : l'absence dans la composition est un choix, jamais un oubli.
CLASSES_DECIDEES = frozenset({
    'panneau', 'onduleur', 'onduleur_reseau', 'onduleur_hybride', 'onduleur_offgrid', 'batterie', 'structure',
    'structure_acier', 'structure_alu', 'socle'})
#: La famille qu'une fiche (ou une catégorie) prouve ; un onduleur dont elle ne dit pas la famille reste un onduleur.
CLASSE_DE_LA_FICHE = {'module': 'panneau', 'panneau': 'panneau', 'onduleur': 'onduleur', 'batterie': 'batterie',
                      'structure': 'structure'}
#: Même liste dans les vocabulaires propres au commercial / industriel et au pompage (jamais mêlés à celui-ci).
ROLES_DE_MARCHE_DECIDES = frozenset({
    ('ci', 'onduleur_string_tri'), ('ci', 'onduleur_string_mono'), ('ci', 'structure_ci'), ('ci', 'batterie_ci'),
    ('ci', 'boitier_batterie_ht'), ('ci', 'rack_batterie_ht'),
    ('pompage', 'pompe'), ('pompage', 'variateur_pompage'), ('pompage', 'afficheur_variateur'),
    ('pompage', 'structure_sol')})
#: Le duo Huawei : il part avec le dernier onduleur Huawei (règle du 07/12/2026).
CLASSES_HUAWEI = frozenset({'smart_meter', 'wifi_dongle'})
#: Lot 90, C6 — une composition de pompage n'a ni onduleur, ni batterie, ni accessoire de batterie : ces rôles C&I
#: y sont décidés aussi, et un nom qui en parle suffit (sauf rôle de pompage, lu avant).
ROLES_CI_HORS_POMPAGE = frozenset({'onduleur_string_tri', 'onduleur_string_mono', 'batterie_ci',
                                   'boitier_batterie_ht', 'rack_batterie_ht'})
NOM_HORS_POMPAGE = re.compile(r'onduleur|batterie|\bbos-b')
#: Lot 90, C7 — les côtés que protège un rôle de coffret ou de protection (le tableau AC/DC : les deux).
COTES_PROTEGES = {'tableau': {'ac', 'dc'}, 'protection_ac': {'ac'}, 'coffret_ac': {'ac'},
                  'protection_dc': {'dc'}, 'coffret_dc': {'dc'}}
#: Lot 90, C7 — les genres que deux noms différents peuvent vendre deux fois (« Coffret… » / « Tableau… »).
GENRES_PAR_LE_NOM = (re.compile(r'coffret|tableau|protection|parafoudre|disjoncteur'),
                     re.compile(r"main[ -]d.\s?(?:oe|œ)uvre|\bpose\b|installation|montage"),
                     re.compile(r'transport|livraison'), re.compile(r'suivi|monitoring|supervision'))


#: Lot 90, C18 — le rang, dans :data:`GENRES_PAR_LE_NOM`, du genre que dit un rôle rangé, déclaré ou de marché.
GENRE_DU_ROLE = {**dict.fromkeys(COTES_PROTEGES, 0), 'installation': 1, 'installation_pompage': 1, 'transport': 2,
                 'transport_ci': 2, 'suivi': 3, 'logger_supervision': 3}

#: Ce que :func:`classe_de_la_ligne` lit du produit, chargé d'un coup.
RELATIONS = ('produit', 'produit__fiche_technique', 'produit__categorie')


def _produits(devis):
    return [li for li in devis.lignes.select_related(*RELATIONS).order_by('ordre', 'pk')
            if (li.type_ligne or 'produit') == 'produit']


def _classe_par_le_nom(ligne):
    from .composition import _classe_kit_de_ligne

    classe = _classe_kit_de_ligne(ligne)
    if classe:
        return classe
    nom = _nom(ligne)
    if nom.startswith(('onduleur', 'micro-onduleur')):  # « Onduleur <marque> <modèle> » : aucun mot de famille
        return 'onduleur'
    return 'batterie' if re.search(r'\d\s*kwh\b(?!\s*/)', nom) else None


def classe_de_la_ligne(ligne):
    """Lot 90, C3 — ce qu'est une ligne d'AVANT, dans l'ordre de la maison (24/11/2026) : rôle déclaré du produit,
    fiche, rôle rangé sur la ligne, catégorie, nom en dernier. « Accessoires » est un fourre-tout : le rôle ne dit
    pas que deux accessoires se remplacent, seul le nom peut le dire."""
    from apps.stock.selectors import type_fiche_produit
    from core.product_roles import role_declare

    from .classe_ligne import role_range

    produit = ligne.produit
    classe = produit and (role_declare(produit.role_devis) or CLASSE_DE_LA_FICHE.get(type_fiche_produit(produit)))
    classe = classe or role_declare(role_range(ligne)) or (produit and CLASSE_DE_LA_FICHE.get(
        getattr(produit.categorie, 'type_equipement', None)))
    par_le_nom = _classe_par_le_nom(ligne)
    if classe == 'accessoires' and par_le_nom != 'accessoires':
        return None
    return classe or par_le_nom


def _nom(ligne):
    return ' '.join((ligne.designation or '').split()).casefold()


def _role_de_marche(ligne, marche):
    """Lot 90, C4 — ``(vocabulaire, rôle)`` d'une ligne commerciale, industrielle ou agricole, ``None`` sinon."""
    from apps.stock.selectors import role_ci_pour, role_pompage_produit

    if ligne.produit is None or marche not in ('commercial', 'industriel', 'agricole'):
        return None
    vocabulaire, role = (('pompage', role_pompage_produit(ligne.produit)) if marche == 'agricole'
                         else ('ci', role_ci_pour(ligne.produit)[0]))
    return (vocabulaire, role) if role else None


def _hors_pompage(ligne, role):
    """Lot 90, C6 — un onduleur, une batterie ou un accessoire de batterie, quel que soit le champ qui le dit
    (rôle C&I déclaré, fiche ou nom), sur un pompage ; jamais une ligne que seul
    un rôle de pompage (``role``) décrit."""
    from apps.stock.selectors import role_ci_pour

    produit = ligne.produit
    if role is not None and not (produit and produit.role_ci in ROLES_CI_HORS_POMPAGE):
        return False
    return bool(produit and role_ci_pour(produit)[0] in ROLES_CI_HORS_POMPAGE) or any(
        NOM_HORS_POMPAGE.search((nom or '').casefold()) for nom in (ligne.designation, getattr(produit, 'nom', '')))


def _deja_protege(ligne, classes):
    """Lot 90, C7 — la FICHE de cette ligne dit une protection que la composition décide déjà, au même côté (côté non
    publié : les deux). Un rôle déclaré sur le produit garde la main."""
    from core.product_roles import role_declare

    produit = ligne.produit
    fiche = getattr(produit, 'fiche_technique', None)
    if fiche is None or fiche.type_fiche != 'protection' or role_declare(produit.role_devis):
        return False
    decides = set()
    for lue in classes:
        decides |= COTES_PROTEGES.get(lue[1] if isinstance(lue, tuple) else lue, set())
    return ({fiche.prot_cote} if fiche.prot_cote in ('ac', 'dc') else {'ac', 'dc'}) <= decides


#: Lot 90, C18 — les appareils qu'un coffret réunit ; seuls, l'un ne double pas l'autre (kit minimum d'un pompage).
APPAREILS = ('parafoudre', 'disjoncteur', 'fusible', 'sectionneur')


def _genre(ligne, marche):
    """Lot 90, C18 et C19 — ``(rang du genre, protections couvertes)`` d'une ligne : son rôle, sinon son nom ;
    ``None`` pour un matériel que la conception décide et pour un service d'entretien, jamais l'installation."""
    if entretien_sous_un_autre_article(ligne) or SERVICE_D_ENTRETIEN.match(_nom(ligne)):
        return None
    nom, classe = _nom(ligne), classe_de_la_ligne(ligne)
    role = (_role_de_marche(ligne, marche) or ('', None))[1] or classe
    if classe in CLASSES_DECIDEES or (role is not None and role not in GENRE_DU_ROLE and role != 'accessoires'):
        return None
    rang = GENRE_DU_ROLE.get(role)
    if rang is None:
        rang = next((i for i, genre in enumerate(GENRES_PAR_LE_NOM) if genre.search(nom)), None)
    if rang != 0:
        return None if rang is None else (rang, frozenset())
    fiche = getattr(ligne.produit, 'fiche_technique', None)
    cote = getattr(fiche, 'prot_cote', None) if getattr(fiche, 'type_fiche', None) == 'protection' else None
    cotes = (COTES_PROTEGES.get(role) or ({cote} if cote in ('ac', 'dc') else None)
             or re.findall(r'\b(ac|dc)\b', nom) or ('ac', 'dc'))
    seuls = [] if re.search(r'coffret|tableau', nom) else [a for a in APPAREILS if a in nom]
    return rang, frozenset((c, a) for c in cotes for a in seuls or APPAREILS)


def _double_possible(ligne, autres, marche):
    """Lot 90, C7 et C18 — la désignation de la première ligne d'``autres`` du même genre que ``ligne``, que leurs
    articles soient classés ou non (deux protections : au moins un appareil commun, au même côté) ; ``''`` sinon."""
    genre = _genre(ligne, marche)
    for autre in autres if genre else ():
        sien = _genre(autre, marche)
        if sien and sien[0] == genre[0] and (genre[0] != 0 or genre[1] & sien[1]):
            return autre.designation
    return ''


def doubles_possibles(devis):
    """Lot 90, C15 et C18 — ``[(désignation, ligne qu'elle peut doubler)]`` des lignes de ``devis`` que le moteur n'a
    pas posées, quel que soit le chemin qui l'a écrit (recomposé, retouché, copié). Une seule phrase par paire : la
    ligne posée par le moteur, sinon la mieux classée, est celle que l'autre peut doubler."""
    marche, reconnues, sorties = devis.mode_installation, [], []
    for ligne in sorted(_produits(devis), key=lambda li: (
            li.ligne_composee is not True, not (classe_de_la_ligne(li) or _role_de_marche(li, marche)))):
        double = '' if ligne.ligne_composee is True else _double_possible(ligne, reconnues, marche)
        if double:
            sorties.append((ligne.designation, double))
        else:
            reconnues.append(ligne)
    return sorties


def _contredite(ligne, composees, classes, marche):
    """La conception a-t-elle décidé cette ligne autrement (ou la vend-elle déjà) ?"""
    from .resynchronisation import _onduleur_huawei_present

    if entretien_sous_un_autre_article(ligne):
        return _nom(ligne) in {_nom(li) for li in composees}
    classe, role = classe_de_la_ligne(ligne), _role_de_marche(ligne, marche)
    if (marche == 'agricole' and _hors_pompage(ligne, role)) or _deja_protege(ligne, classes):
        return True
    if any((ligne.produit_id and li.produit_id == ligne.produit_id) or _nom(li) == _nom(ligne) for li in composees):
        return True
    if role in ROLES_DE_MARCHE_DECIDES or (role is not None and role in classes):
        return True
    if classe in CLASSES_DECIDEES or (classe is not None and classe in classes):
        return True
    return classe in CLASSES_HUAWEI and not _onduleur_huawei_present(composees)


#: D-ACAL-387 — vrai pendant une révision : l'ancienne ligne qui ferait double part, et la réponse le dit.
_DOUBLES_RETIRES = ContextVar('doubles_retires', default=False)
#: Le ``motif`` d'une ligne retirée de ce fait dans :func:`lignes_changees`.
MOTIF_DOUBLE = 'retirée : faisait double avec « %s »'


@contextlib.contextmanager
def doubles_retires():
    """D-ACAL-387 (« Retirer d'office ») — posé par la révision qui recompose. Une mise à jour de brouillon, qui
    peut partir sans personne à l'écran, garde la ligne et la signale."""
    jeton = _DOUBLES_RETIRES.set(True)
    try:
        yield
    finally:
        _DOUBLES_RETIRES.reset(jeton)


def garder_les_lignes_non_decidees(devis, avant):
    """Remet sur ``devis``, à la fin et telles quelles, les lignes d'``avant`` que la recomposition vient de
    retirer sans que la conception les contredise. Une ligne posée par le moteur (``ligne_composee`` vraie)
    n'est jamais remise, ni, sous :func:`doubles_retires`, celle qui ferait double. Une ligne réservée à une
    option que la version ne vend plus part avec elle. Rend ``[(désignation, ligne décidée qu'elle peut doubler
    ou '')]``, une paire par ligne gardée."""
    from .lignes import CHAMPS_CLONES, creer_ligne

    composees = _produits(devis)
    marche = devis.mode_installation
    classes = {lue for li in composees for lue in (classe_de_la_ligne(li), _role_de_marche(li, marche))}
    options = {li.variante or '' for li in composees} - {''}
    ordre = max([li.ordre or 0 for li in composees] or [0])
    gardees = []
    for ligne in avant:
        if ligne.ligne_composee is True or _contredite(ligne, composees, classes, marche):
            continue
        variante = ligne.variante or ''
        if variante and variante not in options:
            if options:
                continue
            variante = ''
        double = _double_possible(ligne, composees, marche)
        if double and _DOUBLES_RETIRES.get():
            continue
        ordre += 1
        champs = {champ: getattr(ligne, champ) for champ in CHAMPS_CLONES}
        creer_ligne(devis, **{**champs, 'variante': variante, 'ordre': ordre})
        gardees.append((ligne.designation, double))
    return gardees


def _quantites(devis):
    """``{nom: (désignation, {option: quantité})}``, l'option vide pour une ligne commune."""
    sorties = {}
    for ligne in _produits(devis):
        _designation, options = sorties.setdefault(_nom(ligne), (ligne.designation or '', {}))
        cle = ligne.variante or ''
        options[cle] = options.get(cle, Decimal(0)) + Decimal(ligne.quantite or 0)
    return sorties


def _par_option(options, en_options):
    """Une ligne commune compte dans chaque option dès que l'autre version la vend option par option."""
    if not en_options:
        return dict(options)
    commune = options.get('', Decimal(0))
    return {cle: options.get(cle, Decimal(0)) + commune for cle in ('sans', 'avec')}


def _texte(quantite):
    return format(quantite.normalize(), 'f') if quantite else None


def _prix(devis):
    """Lot 90, C11 — ``{nom: {option: {prix unitaire HT, remise de la ligne déduite}}}``."""
    sorties = {}
    for ligne in _produits(devis):
        net = Decimal(ligne.prix_unitaire or 0) * (1 - Decimal(ligne.remise or 0) / 100)
        sorties.setdefault(_nom(ligne), {}).setdefault(ligne.variante or '', set()).add(quantize_mad(net))
    return sorties


def _prix_dit(prix, option):
    """Le prix d'une option (lignes communes comprises) en texte ; plusieurs prix : ``« 10.00 / 12.00 »``."""
    lus = prix.get('', set()) | (prix.get(option, set()) if option else set().union(*prix.values(), set()))
    return ' / '.join(str(valeur) for valeur in sorted(lus)) or None


def lignes_changees(ancien, nouveau):
    """Chaque ligne retirée, ajoutée, ou dont la quantité ou le prix unitaire change entre deux versions :
    ``[{designation, avant, apres, prix_avant, prix_apres, variante, motif}]``. ``avant`` vide : ligne ajoutée ;
    ``apres`` vide : ligne retirée ; égaux : seul le prix change. ``prix_avant`` / ``prix_apres`` : prix unitaire
    HT, remise de la ligne déduite. ``variante`` : ``'sans'`` / ``'avec'`` quand une seule option change.
    ``motif`` : :data:`MOTIF_DOUBLE` d'une ligne retirée parce que la nouvelle version vend déjà le même genre de
    ligne, vide sinon (D-ACAL-387)."""
    vendues, proposees = _quantites(ancien), _quantites(nouveau)
    prix = _prix(ancien), _prix(nouveau)
    nouvelles, sorties = _produits(nouveau), []
    anciennes = {_nom(li): li for li in _produits(ancien) if li.ligne_composee is not True}
    for nom in [*vendues, *(n for n in proposees if n not in vendues)]:
        designation = (vendues.get(nom) or proposees[nom])[0]
        options = [cote.get(nom, ('', {}))[1] for cote in (vendues, proposees)]
        en_options = any(cle for cote in options for cle in cote)
        avant, apres = (_par_option(cote, en_options) for cote in options)
        ecarts = [(cle, avant.get(cle, Decimal(0)), apres.get(cle, Decimal(0)),
                   *(_prix_dit(cote.get(nom, {}), cle) for cote in prix))
                  for cle in (('sans', 'avec') if en_options else ('',))]
        if en_options and ecarts[0][1:] == ecarts[1][1:]:
            ecarts = [('', *ecarts[0][1:])]
        double = nom in anciennes and nom not in proposees and _double_possible(
            anciennes[nom], nouvelles, nouveau.mode_installation)
        sorties.extend({'designation': designation, 'avant': _texte(a), 'apres': _texte(b),
                        'prix_avant': pa if a else None, 'prix_apres': pb if b else None, 'variante': cle,
                        'motif': MOTIF_DOUBLE % double if double else ''}
                       for cle, a, b, pa, pb in ecarts if a != b or (a and pa != pb))
    return sorties
