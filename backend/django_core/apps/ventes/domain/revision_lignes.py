"""Lot 90, A2 — les lignes d'un devis RÉVISÉ sur la conception de son lead.

La recomposition remplace toutes les lignes de la version suivante. Deux règles :

* une ligne que la conception ne décide pas (coffret ajouté par le vendeur, câble que le kit ne
  compose pas…) et dont la provenance est inconnue est GARDÉE (:func:`garder_les_lignes_non_decidees`),
  sauf, à la révision, celle qui ne dit que le genre d'une ligne composée : elle part (D-ACAL-387, 27/12/2026) ;
* tout ce qui change entre les deux versions est DIT (:func:`lignes_changees`).

Aucun prix n'est décidé ici, aucun statut n'est écrit (règle #4).
"""
import contextlib
import re
import unicodedata
from contextvars import ContextVar
from decimal import Decimal

from core.money import quantize_mad

from .classe_ligne import SERVICE_D_ENTRETIEN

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

#: Lot 91 (D-ACAL-387) — les seuls mots, sans accent, d'un nom qui ne dit RIEN D'AUTRE que son genre, dans l'ordre de
#: :data:`GENRES_PAR_LE_NOM`. Tout autre mot (« garde-corps », « borne »…) nomme un travail ou un matériel à part.
MOTS_DU_GENRE = tuple(frozenset(mots.split()) for mots in (
    'coffret coffrets tableau protection protections parafoudre parafoudres disjoncteur disjoncteurs fusible fusibles '
    'sectionneur sectionneurs ac dc electrique electriques string strings chaine chaines',
    'main oeuvre pose installation montage systeme solaire photovoltaique pompage',
    'transport livraison materiel site chantier',
    'suivi monitoring supervision logger production distance',
    'rail rails support supports fixation fixations kit kits structure structures montage pose toit toiture incline '
    'inclinee panneau panneaux module modules solaire solaires alu aluminium acier galva galvanise inox'))
MOTS_NEUTRES = frozenset('a au aux avec c d de des du en et i kit l la le les pour sur un une'.split())
#: Un calibre ou une taille (« 63A », « 10 kW », « IP65 », « 4P ») ne nomme pas autre chose.
CALIBRE = re.compile(r'(?:ip|t)?\d+(?:ma|a|v|vac|vdc|w|kw|kwc|kva|p|ph|mm2)?|'
                     r'ma|v|vac|vdc|kw|kwc|kva|mono|tri|monophase|triphase')
MATERIEL = re.compile(r'panneau|module|onduleur|batterie|structure|pompe|variateur')
#: Critique du lot 92 — une fixation nommée « … de montage » ou « … et pose » est une structure, pas de la main d'œuvre.
MATERIEL_DE_STRUCTURE = re.compile(r'\b(?:rail|support|fixation|socle)s?\b')
#: Lot 93 — le rang, dans :data:`MOTS_DU_GENRE`, d'une fixation vendue sous un article sans rôle (« Rails de montage »).
RANG_FIXATION = 4
NOM_DE_FIXATION = re.compile(r'(?:kits? (?:de |d.)?)?(?:rail|support(?! technique)|fixation)s?\b')
#: Critique du lot 93 — « Fixation et pose des panneaux » vend aussi la main d'œuvre (rang 1 des genres).
ET_LA_POSE = re.compile(r'\bet (?:la |l.)?(?:pose|installation|montage)\b')
#: Ce qui, dit AVANT le mot d'entretien, est le vrai sujet (« Panneau 715 W, entretien inclus »).
SUJET_AVANT = re.compile(MATERIEL.pattern + '|' + '|'.join(genre.pattern for genre in GENRES_PAR_LE_NOM))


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


def _entretien(ligne):
    """Lot 90, C16 puis lot 91 — un service d'entretien, où que le nom le dise (« Contrat annuel de nettoyage de
    l'installation ») : ni l'installation, ni l'article sous lequel il est vendu. Jamais un double."""
    nom = _nom(ligne)
    service = SERVICE_D_ENTRETIEN.search(nom)
    return bool(service) and not SUJET_AVANT.search(nom[:service.start()])


def _mots(texte):
    sans_accent = unicodedata.normalize('NFKD', (texte or '').casefold().replace('œ', 'oe'))
    return re.findall(r'[a-z0-9]+', ''.join(c for c in sans_accent if not unicodedata.combining(c)))


def _dit_autre_chose(ligne, rang):
    """Lot 91 (D-ACAL-387) — la désignation, ou le nom de l'article, nomme autre chose que le genre ``rang`` (la
    marque et le calibre ne comptent pas). Dans le doute, vrai : la ligne vendue reste."""
    produit = ligne.produit
    lus = _mots(ligne.designation)
    connus = MOTS_DU_GENRE[rang] | MOTS_NEUTRES | set(_mots(getattr(produit, 'marque', '')))
    return not lus or any(mot not in connus and not CALIBRE.fullmatch(mot)
                          for mot in [*lus, *_mots(getattr(produit, 'nom', ''))])


def _genre_du_nom_seul(ligne, role):
    """Lot 91, N1 (L90I-3) — le rang du genre que dit la désignation d'une ligne vendue sous un article SANS RAPPORT
    (« Main d'oeuvre et pose » sous l'article de suivi) : le client lit la ligne, pas l'article. ``None`` quand la
    désignation nomme un matériel, reprend un mot de l'article ou dit déjà le genre du ``role``."""
    nom = _nom(ligne)
    rang = next((i for i, genre in enumerate(GENRES_PAR_LE_NOM) if genre.search(nom)), None)
    du_role = GENRE_DU_ROLE.get(role)
    if rang is None or MATERIEL.search(nom) or MATERIEL_DE_STRUCTURE.search(nom) or (
            du_role is not None and GENRES_PAR_LE_NOM[du_role].search(nom)):
        return None
    communs = set(_mots(nom)) & set(_mots(getattr(ligne.produit, 'nom', ''))) - (MOTS_NEUTRES - {'kit'})
    return None if communs else rang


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


def _tient_les_panneaux(ligne, marche):
    """Lot 93 — la ligne est la structure, les socles ou le kit de fixation de la version."""
    from .composition_residentielle import est_kit_de_fixation

    role = (_role_de_marche(ligne, marche) or ('', None))[1] or classe_de_la_ligne(ligne) or ''
    return role.startswith(('structure', 'socle')) or est_kit_de_fixation(ligne.designation, ligne.produit)


def _genre(ligne, marche):
    """Lot 90, C18 et C19 — ``(rang du genre, protections couvertes)`` d'une ligne : son rôle, sinon son nom ;
    ``None`` pour un matériel que la conception décide et pour un service d'entretien, jamais l'installation."""
    if _entretien(ligne):
        return None
    nom, classe = _nom(ligne), classe_de_la_ligne(ligne)
    role = (_role_de_marche(ligne, marche) or ('', None))[1] or classe
    rang_du_nom = _genre_du_nom_seul(ligne, role)
    if rang_du_nom is not None:
        classe = role = None
    if classe in CLASSES_DECIDEES or (role is not None and role not in GENRE_DU_ROLE and role != 'accessoires'):
        return None
    if role in (None, 'accessoires') and rang_du_nom is None and NOM_DE_FIXATION.match(nom):
        return None if _tient_les_panneaux(ligne, marche) else (RANG_FIXATION, frozenset())
    rang = GENRE_DU_ROLE.get(role, rang_du_nom)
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
    if genre and genre[0] == RANG_FIXATION:
        if ET_LA_POSE.search(_nom(ligne)) and not any((_genre(li, marche) or ('',))[0] == 1 for li in autres):
            return ''
        return next((autre.designation for autre in autres if _tient_les_panneaux(autre, marche)), '')
    for autre in autres if genre else ():
        sien = _genre(autre, marche)
        if sien and sien[0] == genre[0] and (genre[0] != 0 or genre[1] & sien[1]):
            return autre.designation
    return ''


def _double_a_retirer(ligne, autres, marche):
    """Lot 91 (D-ACAL-387) — :func:`_double_possible`, seulement quand ``ligne`` peut être RETIRÉE pour cela : elle
    ne dit que son genre et compte dans le total. ``''`` sinon : elle reste, l'avis la signale."""
    genre = None if ligne.optionnelle else _genre(ligne, marche)
    return '' if genre is None or _dit_autre_chose(ligne, genre[0]) else _double_possible(ligne, autres, marche)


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

    if ligne.optionnelle:  # lot 91 : une proposition hors total n'est jamais retirée
        return False
    if _nom(ligne) in {_nom(li) for li in composees}:
        return True
    if _entretien(ligne):
        return False
    classe, role = classe_de_la_ligne(ligne), _role_de_marche(ligne, marche)
    if marche == 'agricole' and _hors_pompage(ligne, role):
        return True
    genre = _genre(ligne, marche)
    if genre is not None and _dit_autre_chose(ligne, genre[0]):  # lot 91 : ni sa fiche ni son article ne l'effacent
        return False
    if _deja_protege(ligne, classes) or (ligne.produit_id and any(
            li.produit_id == ligne.produit_id for li in composees)):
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
    n'est jamais remise, ni, sous :func:`doubles_retires`, celle qui ferait double sans rien dire d'autre.
    Une ligne réservée à une option que la version ne vend plus part avec elle, sauf hors total (``optionnelle``).
    Rend ``[(désignation, ligne décidée qu'elle peut doubler ou '')]``, une paire par ligne gardée."""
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
            if options and not ligne.optionnelle:
                continue
            variante = ''
        if _DOUBLES_RETIRES.get() and _double_a_retirer(ligne, composees, marche):
            continue
        ordre += 1
        champs = {champ: getattr(ligne, champ) for champ in CHAMPS_CLONES}
        creer_ligne(devis, **{**champs, 'variante': variante, 'ordre': ordre})
        gardees.append((ligne.designation, _double_possible(ligne, composees, marche)))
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
        double = nom in anciennes and nom not in proposees and _double_a_retirer(
            anciennes[nom], nouvelles, nouveau.mode_installation)
        sorties.extend({'designation': designation, 'avant': _texte(a), 'apres': _texte(b),
                        'prix_avant': pa if a else None, 'prix_apres': pb if b else None, 'variante': cle,
                        'motif': MOTIF_DOUBLE % double if double else ''}
                       for cle, a, b, pa, pb in ecarts if a != b or (a and pa != pb))
    return sorties
