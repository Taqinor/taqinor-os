"""A3 — l'option retenue à l'acceptation (« Sans batterie » / « Avec batterie »)
est AUTORITATIVE en aval.

La facture (échéancier) et le chantier (nomenclature/BOM) n'utilisent QUE les
lignes de l'option acceptée :

  * « Sans batterie » → exclut les batteries et les onduleurs hybrides ;
  * « Avec batterie » → exclut les onduleurs réseau/injection.

Le découpage réutilise EXACTEMENT les mêmes prédicats que le moteur de devis
(``quote_engine.builder``) pour rester identique au PDF. On ne filtre que pour
un VRAI devis à deux options (réseau ET hybride+batterie) ; un devis à option
unique, un pompage ou une liste libre garde TOUTES ses lignes — comportement
historique strictement inchangé.

Les totaux sont calculés par la MÊME formule que ``Devis.total_ht/total_tva``
(somme des lignes, TVA par ligne), donc au centime près et cohérents avec les
factures existantes ; on ne réimplémente aucun calcul d'argent à la main.
"""
from __future__ import annotations

import copy

from django.db.models import Prefetch, prefetch_related_objects

from core.product_roles import role_va_dans_avec, role_va_dans_sans

# Prédicats de classification — partagés avec le moteur de devis. Purs (chaînes).
from apps.ventes.quote_engine.lignes_classement import (
    _is_battery, _is_hybrid_inverter, _is_inverter, _is_offgrid_inverter,
    _is_reseau_inverter, _is_smart_meter, _is_wifi_dongle, fiches_figees,
)
# AOOM1 — clés d'``etude_params`` annotables (module feuille, sans import).
from apps.ventes.utils.annotations_devis import cle_etude
import logging

logger = logging.getLogger(__name__)

SANS_BATTERIE = 'sans_batterie'
AVEC_BATTERIE = 'avec_batterie'

#: QJR400 — LES TROIS LIBELLÉS QUI DÉCLARENT UNE ALTERNATIVE COMMERCIALE.
#: Ce tuple vivait DEUX fois : ici (``deux_options_declarees``) et dans le
#: moteur PDF (``builder._valid_choices``). Il n'y en a plus qu'un ; le moteur
#: l'IMPORTE.
SCENARIOS_ALTERNATIVE = ('Sans batterie', 'Avec batterie',
                         'Les deux (Sans + Avec)')

#: QJR400 — LES DEUX LIBELLÉS **MONO** et l'option qu'ils désignent. Un
#: scénario mono RESTREINT le document à une seule option (règle QF6 du moteur
#: PDF) : c'est ici que la correspondance libellé → option est déclarée, une
#: seule fois, pour que l'argent du noyau suive l'option que le document titre.
SCENARIOS_MONO = {'Sans batterie': SANS_BATTERIE,
                  'Avec batterie': AVEC_BATTERIE}


# ── QJR301 — UNE SEULE CONVENTION DE TEXTE POUR CLASSER UNE LIGNE ───────────
#
# Il y en avait QUATRE, avec des divergences prouvées dans les DEUX sens :
# le noyau lisait désignation + nom du produit (``_blob``), les paniers du PDF
# la désignation SEULE (``builder._item_classement``), la répartition du PDF
# une troisième variante (``builder._blob_item``), et le garde-fou legacy une
# quatrième avec ses propres mots-clés en dur. Un mot-clé qui ne vit que dans
# le NOM du produit était donc vu par le noyau et pas par les paniers PDF.
#
# LES DEUX FONCTIONS CI-DESSOUS SONT LA SEULE DÉFINITION. Les adaptateurs
# (LigneDevis ORM ici, dicts d'items dans le moteur) les IMPORTENT ; ils ne les
# recopient plus.

def texte_classement(designation, produit_nom='') -> str:
    """Le texte qui CLASSE une ligne (accessoire ? onduleur ? batterie ?) :
    désignation + nom du produit lié — une désignation éditée à la main ne peut
    pas casser silencieusement le découpage."""
    return f"{designation or ''} {produit_nom or ''}"


def texte_marque(designation, marque='', produit_nom='') -> str:
    """Le texte qui porte la MARQUE d'une ligne : désignation + marque + nom du
    produit lié — les trois champs que le moteur PDF lisait déjà."""
    return f"{designation or ''} {marque or ''} {produit_nom or ''}"


def _blob(ligne) -> str:
    """Adaptateur ``LigneDevis`` de :func:`texte_classement`."""
    produit = getattr(ligne, 'produit', None)
    return texte_classement(getattr(ligne, 'designation', ''),
                            getattr(produit, 'nom', ''))


#: L-2OPT — les deux variantes EXPLICITES de ``LigneDevis.variante`` ('' =
#: ligne commune, soumise au découpage par mots-clés comme avant).
VARIANTE_SANS = 'sans'
VARIANTE_AVEC = 'avec'


def lignes_avec_produit(devis):
    """QJR302 — LES LIGNES DU DEVIS **AVEC** LEUR PRODUIT, SANS REFAIRE LA
    REQUÊTE QUAND L'APPELANT L'A DÉJÀ FAITE.

    ``devis.lignes.select_related('produit').all()`` construit un queryset NEUF :
    il IGNORE le ``_prefetched_objects_cache`` de l'appelant (l'invariant Django
    que ce dépôt documente déjà, cf. ``domain.argent._lignes_du_devis``). Chaque
    devis à deux options d'une liste repayait donc jusqu'à DEUX requêtes — une
    pour le prédicat « deux options », une pour les totaux — qui grandissent
    avec le nombre de devis : un N+1 que le test de budget ne pouvait pas voir
    (ses fixtures étaient toutes mono-option).

    Ici : quand l'appelant a préfetché ``lignes__produit`` (donc quand chaque
    ligne porte DÉJÀ son produit en cache, ou n'en a pas), on sert le cache —
    ZÉRO requête. Sinon on retombe MOT POUR MOT sur la requête d'hier. Aucun
    montant ne change : ce sont les mêmes objets, dans le même ordre.
    """
    cache = getattr(devis, '_prefetched_objects_cache', None) or {}
    if 'lignes' in cache:
        lignes = list(devis.lignes.all())
        if all(li.produit_id is None
               or 'produit' in li._state.fields_cache
               for li in lignes):
            return lignes
    return list(devis.lignes.select_related('produit').all())


def copie_a_lignes_lues(devis):
    """Lot 69 — une COPIE de ``devis`` dont les lignes (avec leur produit) sont lues une fois, à neuf : les
    règles d'option et l'appelant servent les mêmes objets. Le devis reçu n'est pas touché."""
    vue = copy.copy(devis)
    vue._prefetched_objects_cache = {}
    lignes = devis.lignes.model.objects.select_related('produit')
    prefetch_related_objects([vue], Prefetch('lignes', queryset=lignes))
    return vue


def _variante(ligne) -> str:
    """Variante déclarée d'une ligne, '' quand elle n'en porte pas (ligne
    commune, ligne historique, ou objet de test sans le champ)."""
    return getattr(ligne, 'variante', '') or ''


def _blob_marque(ligne) -> str:
    """Adaptateur ``LigneDevis`` de :func:`texte_marque`.

    ADVS7 — la marque FIGÉE à l'envoi quand l'instantané porte ce produit, comme
    ``_line_to_item`` côté moteur : sans quoi une marque corrigée au catalogue
    ferait diverger le total imprimé d'un envoyé de celui du noyau. Sans
    instantané (brouillon, envoyé d'avant ce gel, tous les devis ≤ 9) : la marque
    du jour, à l'octet."""
    produit = getattr(ligne, 'produit', None)
    fiche = fiches_figees(getattr(ligne, 'devis', None)).get(
        str(getattr(produit, 'pk', '')))
    marque = fiche.get('marque') if fiche else getattr(produit, 'marque', '')
    return texte_marque(getattr(ligne, 'designation', ''), marque,
                        getattr(produit, 'nom', ''))


# ── QJR200 — LES ACCESSOIRES HUAWEI SONT UNE RÈGLE DU NOYAU, PAS DU RENDU ────
#
# QF9 (puis QJR124) avait posé la règle DANS ``quote_engine.builder`` : sur une
# option dont l'onduleur n'est pas Huawei, le Smart Meter et la clé Wi-Fi sont
# retirés EN AMONT, pour que le tableau et les totaux du PDF décrivent le même
# panier. La chaîne monnaie, elle, n'avait AUCUNE règle équivalente : elle
# continuait d'additionner l'accessoire. Sur le devis résidentiel COURANT
# (option réseau Huawei + option hybride Deye), le total imprimé et le total du
# noyau divergeaient donc de 3 000 MAD — deux prix pour la même vente.
#
# LA RÈGLE EST DÉCLARÉE ICI, UNE SEULE FOIS ; le moteur PDF l'IMPORTE (il ne la
# recopie plus). Les paniers d'option du noyau l'appliquent, donc l'échéancier,
# le solde, la pro-forma, la commission et ``Devis.total_ttc`` en héritent.


def est_accessoire_huawei(texte: str) -> bool:
    """True quand ``texte`` désigne un accessoire propre à l'onduleur Huawei
    (Smart Meter ou clé Wi-Fi / dongle)."""
    return bool(_is_smart_meter(texte) or _is_wifi_dongle(texte))


def _panier_sert_huawei(rows, classement, marque) -> bool:
    """QF9 — True quand l'onduleur du PANIER est Huawei.

    Reprise EXACTE de l'ancien ``builder._quote_is_huawei`` : sans onduleur
    identifiable → False (on n'affiche pas ces accessoires par défaut) ; le
    moindre onduleur non-Huawei suffit à les retirer (conservateur).
    """
    onduleurs = [r for r in rows if _is_inverter(classement(r))]
    if not onduleurs:
        return False
    huawei_vu = False
    for r in onduleurs:
        if 'huawei' in (marque(r) or '').lower():
            huawei_vu = True
        else:
            # Un onduleur non-Huawei dans le panier → pas d'accessoires Huawei.
            return False
    return huawei_vu


def retirer_accessoires_huawei(rows, classement=None, marque=None):
    """``rows`` PRIVÉ de ses accessoires Huawei orphelins.

    ``classement(row)`` rend le texte qui CLASSE la ligne (accessoire ?
    onduleur ?) et ``marque(row)`` celui qui porte la marque. Par défaut on lit
    une ``LigneDevis`` (``_blob`` / ``_blob_marque``) ; le moteur PDF fournit
    ses propres lecteurs pour ses dicts d'items — les ADAPTATEURS diffèrent, la
    RÈGLE est celle-ci et il n'y en a pas d'autre.
    """
    classement = classement or _blob
    marque = marque or _blob_marque
    rows = list(rows)
    if _panier_sert_huawei(rows, classement, marque):
        return rows
    return [r for r in rows if not est_accessoire_huawei(classement(r))]


# ── QJR400 — L'ENSEMBLE D'EXCLUSION DES DEUX PANIERS, DÉCLARÉ UNE FOIS ──────
#
# S8-F5 (CORRIGÉ ICI). ``_garder_dans_sans`` excluait batterie + hybride mais
# **PAS l'off-grid**, là où le moteur PDF (``builder._repartir_options``) exclut
# les TROIS depuis QJR-OFFGRID. Tant que les deux portes « devis à deux
# options » divergeaient, le trou restait latent ; il devient une divergence
# per-option ACTIVE au moment exact où elles s'alignent — d'où sa correction
# dans le MÊME commit.
#
# Les deux fonctions ci-dessous sont LA définition ; ``builder._repartir_options``
# les IMPORTE (il ne les recopie plus).


def blob_va_dans_sans(blob) -> bool:
    """Le texte de classement ``blob`` appartient-il au panier « sans » ?

    Ni batterie, ni onduleur hybride, ni onduleur AUTONOME (une option « sans
    batterie » sur un système de site isolé n'existe pas).
    """
    return (not _is_battery(blob) and not _is_hybrid_inverter(blob)
            and not _is_offgrid_inverter(blob))


def blob_va_dans_avec(blob) -> bool:
    """Miroir de :func:`blob_va_dans_sans` : tout sauf l'onduleur RÉSEAU."""
    return not _is_reseau_inverter(blob)


def panier_de_ligne(variante, role, blob) -> tuple:
    """ADVS5 (D-ADVS-3) — ``(sans, avec)`` : LA règle de classement d'une ligne,
    contrat ``contract_samples/classement_options.json``.

    F14 — la variante déclarée est EXCLUSIVE et tranche seule (une contradiction
    est remontée par le moteur PDF en avertissement interne, jamais en retrait
    de ligne). Puis le rôle stocké ; tout accessoire de batterie (rôle des deux
    paniers, mot « batterie » au texte) n'est que dans « avec ». Une ligne sans
    rôle garde les mots-clés d'hier.
    """
    if variante == VARIANTE_SANS:
        return True, False
    if variante == VARIANTE_AVEC:
        return False, True
    role_sans, role_avec = role_va_dans_sans(role), role_va_dans_avec(role)
    if role_sans is None:
        return blob_va_dans_sans(blob), blob_va_dans_avec(blob)
    if role_sans and role_avec and _is_battery(blob):
        return False, True
    return role_sans, role_avec


def panier_unique(devis) -> bool:
    """Niveau 10 (ADVS5/ADVS6, « nouveaux rendus seulement ») — ce devis suit-il
    :func:`panier_de_ligne` ? Un devis marqué ≤ 9 garde ce que le client a reçu ;
    ``None`` et une doublure sans le champ suivent les règles courantes."""
    from apps.ventes.domain.regles_calcul import (
        REGLES_PANIER_UNIQUE_0211, regles_au_moins)
    return regles_au_moins(devis, REGLES_PANIER_UNIQUE_0211)


def panier_du_moteur(role, blob, devis=None) -> tuple:
    """``(sans, avec)`` d'une ligne pour ``builder._repartir_options``, variante
    à part. Niveau ≤ 9 : la répartition d'hier du PDF, le rôle stocké seul (un
    câble batterie ``cable_dc`` reste dans les deux), mots-clés en repli."""
    if panier_unique(devis):
        return panier_de_ligne('', role, blob)
    role_sans, role_avec = role_va_dans_sans(role), role_va_dans_avec(role)
    return (blob_va_dans_sans(blob) if role_sans is None else role_sans,
            blob_va_dans_avec(blob) if role_avec is None else role_avec)


def _panier_de(li, unique=True) -> tuple:
    # Niveau ≤ 9 : le noyau d'hier ne lisait jamais le rôle (variante, mots-clés).
    role = getattr(li, 'role_devis', None) if unique else None
    return panier_de_ligne(_variante(li), role, _blob(li))


def _garder_dans_sans(li, unique=True) -> bool:
    """True si ``li`` appartient au panier « sans batterie »."""
    return _panier_de(li, unique)[0]


def _garder_dans_avec(li, unique=True) -> bool:
    """True si ``li`` appartient au panier « avec batterie »."""
    return _panier_de(li, unique)[1]


def filter_lines_for_option(lignes, option, devis=None):
    """Filtre PUR d'une liste de lignes selon l'option (testable sans Django).

    ADVS5/ADVS6 — ``devis`` porte le niveau de règles (:func:`panier_unique`) :
    TOUT appelant de production le passe (garde dans ``tests/test_options.py``),
    sans quoi un devis envoyé changerait de total à son re-rendu.

    Miroir exact du split de ``build_quote_data`` : « sans » = ni batterie ni
    onduleur hybride ; « avec » = pas d'onduleur réseau. Toute autre valeur
    (vide / inconnue) renvoie toutes les lignes.

    L-2OPT — LA VARIANTE DÉCLARÉE PASSE DEVANT LES MOTS-CLÉS, et elle est
    EXCLUSIVE : une ligne ``variante='avec'`` ne part JAMAIS dans un document
    aval « sans batterie », et réciproquement. C'est ce qui rend facturable un
    devis dont les deux options n'ont pas le même champ PV — sans elle, les
    panneaux, la structure et la pose des DEUX options seraient commandés,
    puisque les mots-clés les classent « commun ». Une ligne SANS variante
    ('' — toutes celles d'hier) reste soumise aux mots-clés, mot pour mot :
    aucun devis existant ne change de périmètre.

    F14 (26/08/2026) — CORRECTIF : avant ce correctif, une ligne DÉCLARÉE
    ('sans'/'avec') restait quand même filtrée par les mots-clés en second
    passage (ex. une batterie taguée 'sans' était retirée du panier « sans »
    malgré sa déclaration), ce qui contredisait ce docstring ET le moteur PDF
    canonique (``quote_engine.builder._repartir_options``, ligne 499-541 :
    la déclaration prime, point final). La ligne était alors facturée par le
    PDF mais absente de l'échéancier/nomenclature écran — divergence F14.

    QJR200 (31/08/2026) — LE PANIER D'OPTION APPLIQUE LA RÈGLE QF9. Un panier
    dont l'onduleur n'est pas Huawei perd ses accessoires Huawei orphelins
    (Smart Meter, clé Wi-Fi), EXACTEMENT comme le panier du PDF : sans quoi le
    total du noyau (échéancier, solde, pro-forma, commission, ``total_ttc``)
    additionnait une ligne que le document n'imprime pas. La règle ne
    s'applique qu'aux paniers NOMMÉS : une option inconnue ou vide rend toutes
    les lignes, comportement historique inchangé (le devis mono-option, le
    pompage et la liste libre ne bougent pas d'un centime).

    QJR300 (01/09/2026) — CETTE PORTÉE EST LA RÈGLE, ET LE DOCUMENT S'Y ALIGNE.
    Le moteur PDF retirait l'accessoire INCONDITIONNELLEMENT (paniers d'option
    ET liste libre), donc AUSSI sur les devis où ce noyau ne le retire pas :
    sur un devis mono-option à onduleur non-Huawei portant un Smart Meter, le
    total imprimé / affiché / public tombait SOUS le total qui pilote
    l'échéancier, le solde, la commission et ``Devis.total_ttc`` — deux prix
    pour la même vente. Direction tranchée (D12 « les lignes du vendeur sont
    souveraines » + zéro-chiffre-inventé) : ``quote_engine.builder`` n'applique
    plus QF9 que dans le cas DEUX-OPTIONS, comme ici. Une ligne accessoire d'un
    devis mono-option ou d'une liste libre est donc IMPRIMÉE **et** FACTURÉE.
    """
    unique = panier_unique(devis)
    if option == SANS_BATTERIE:
        return retirer_accessoires_huawei(
            [li for li in lignes if _garder_dans_sans(li, unique)])
    if option == AVEC_BATTERIE:
        return retirer_accessoires_huawei(
            [li for li in lignes if _garder_dans_avec(li, unique)])
    return list(lignes)


def has_two_options(devis) -> bool:
    """ALIAS DÉPRÉCIÉ de :func:`deux_options_declarees` (QJR55).

    Ce nom répondait à la MÊME question avec des règles DIFFÉRENTES : il
    traversait ``build_quote_data`` (le moteur PDF complet) pour lire son
    ``nb_options``. Lequel des deux prédicats s'exécutait décidait si la liste
    montrait le total d'UNE option ou la somme sans signification des DEUX —
    et il coûtait un rendu de document à chaque lecture d'argent.

    Il n'y a plus qu'UNE règle, celle de :func:`deux_options_declarees`.
    Conservé comme alias parce que plusieurs appelants l'importent par ce nom ;
    à retirer quand ils auront migré.
    """
    return deux_options_declarees(devis)


def option_effective(devis) -> str:
    """QJR24 / D9 — L'OPTION QUE SUIT L'ARGENT D'UN DEVIS.

    Décision fondateur D9 du 29/08/2026 :

      * APRÈS acceptation → l'option acceptée (comportement A3, inchangé) ;
      * AVANT acceptation → l'option du TOTAL AFFICHÉ, c'est-à-dire celle mise
        en avant : l'option AVEC (``quote_engine.builder`` pose
        ``display_total = totaux_avec['ttc']`` dès qu'il y a deux options —
        LANE CHOIX-AVEC du 25/08, d'où la liste, le une-page et le PDF tirent
        déjà le MÊME nombre).

    PLUS JAMAIS la somme des deux paniers : jusqu'ici, un devis à deux options
    non accepté renvoyait ``''`` ici, donc AUCUN filtre, donc un solde et un
    échéancier construits sur l'addition des deux options — un montant qui
    n'existe dans aucun document et que le client ne paiera jamais.

    Un devis à option unique (ou pompage / liste libre) renvoie ``''`` : aucun
    filtre, périmètre complet, comportement historique strictement inchangé.

    COÛT — un devis NON accepté consulte le prédicat « deux options » (avant,
    l'option vide le court-circuitait). QJR55 a ramené ce prédicat à UNE règle
    LÉGÈRE (:func:`deux_options_declarees`, deux requêtes, aucun rendu) : la
    lecture de l'argent d'un devis ne traverse plus le moteur PDF.

    QJR400 (02/09/2026) — UN SCÉNARIO **MONO** DÉCLARÉ DÉCIDE, ET IL EST LU
    ICI. Le moteur PDF rétrécit depuis toujours le document à UNE option quand
    ``scenario`` vaut « Sans batterie » / « Avec batterie » (règle QF6) et
    imprime alors le total de CETTE option. Le noyau, lui, servait
    invariablement l'option AVEC : sur un devis titré « Sans batterie » le
    client lisait un prix et l'ERP en facturait un autre. La correspondance
    libellé → option est déclarée UNE fois (:data:`SCENARIOS_MONO`) et le
    moteur PDF l'importe : les deux moitiés ne peuvent plus diverger.

    CIQ302 (03/10/2026) — UN C&I MET EN AVANT L'OFFRE RÉSEAU. Pour un devis
    commercial / industriel à deux options non accepté sans scénario mono,
    l'option effective est SANS (:func:`option_mise_en_avant`), la même que le
    moteur sert dans ``all_items``/``display_total`` — jumeau du geste, dans
    le même commit. L'option acceptée et le scénario mono gardent la priorité.
    """
    acceptee = getattr(devis, 'option_acceptee', '') or ''
    if acceptee:
        return acceptee
    if not has_two_options(devis):
        return ''
    return (option_du_scenario_mono(scenario_declare(devis))
            or option_mise_en_avant(devis))


#: CIQ302 — marchés dont l'offre principale d'un devis à deux options est
#: l'offre RÉSEAU seule (la batterie n'y est qu'une option).
MODES_OFFRE_RESEAU_PRINCIPALE = ('commercial', 'industriel')


def est_mode_ci(devis) -> bool:
    """CIQ302 — devis commercial ou industriel (``mode_installation``)."""
    mode = (getattr(devis, 'mode_installation', '') or '').strip().lower()
    return mode in MODES_OFFRE_RESEAU_PRINCIPALE


def option_mise_en_avant(devis) -> str:
    """L'option que titre un devis à deux options NON accepté, sans scénario
    mono déclaré — LA règle partagée par le moteur PDF (``builder``
    ``option_servie``/``display_total``) et le noyau monnaie.

    Résidentiel : l'option AVEC (LANE CHOIX-AVEC, 25/08/2026).
    CIQ302 (convention 5, D-CIQ) : commercial / industriel → l'offre RÉSEAU
    seule (SANS) ; la batterie est une option. Le moteur ne sert cette règle
    que si l'offre réseau est servable — toujours vrai d'un devis à deux
    options (``deux_options`` implique ``sans_ok``)."""
    return SANS_BATTERIE if est_mode_ci(devis) else AVEC_BATTERIE


def option_echeancier(devis):
    """AMOT122 — l'option FACTURÉE (``option_effective``) d'un devis
    résidentiel au niveau 12, en branche d'échéancier « sans » / « avec »,
    passée par ``quote_engine.builder`` à
    ``conditions_commerciales.branche_echeancier`` (qui n'importe jamais ce
    module — SPL164). None pour un devis hors base, de niveau 11 (aucune
    lecture de plus : rendu d'hier), C&I ou d'option inconnue."""
    from apps.ventes.domain.regles_calcul import REGLES_ECARTS_0411, regles_au_moins
    if (getattr(devis, 'pk', None) is None or not regles_au_moins(devis, REGLES_ECARTS_0411)
            or est_mode_ci(devis)):
        return None
    return {SANS_BATTERIE: 'sans', AVEC_BATTERIE: 'avec'}.get(option_effective(devis))


def option_lines(devis, option=None):
    """Lignes RÉELLES du devis pour l'option retenue (nomenclature du chantier).

    Ne filtre que pour un vrai devis à deux options ; sinon renvoie toutes les
    lignes (option unique, pompage, liste libre → périmètre complet inchangé).

    QJR24/D9 — l'option par défaut est celle d'``option_effective`` (acceptée,
    sinon celle du total affiché) : les LIGNES et l'ARGENT décrivent toujours
    la même vente, jamais l'une les deux options et l'autre une seule.
    """
    if option is None:
        option = option_effective(devis)
    # XSAL5/XSAL14 — la nomenclature aval ne contient QUE des lignes produit
    # effectives : on exclut les lignes de section/note (sans produit) et les
    # options non activées (``compte_dans_totaux``). Une option activée
    # (optionnelle=False) est une ligne produit normale → incluse.
    lignes = [li for li in lignes_avec_produit(devis)
              if li.compte_dans_totaux]
    if not option or not has_two_options(devis):
        return lignes
    return filter_lines_for_option(lignes, option, devis=devis)


def lignes_vendues(devis):
    """ADOC191 (C-ADOC-VER4-002) — ``[(ligne, quantité vendue)]`` : les
    lignes de l'option retenue (``option_lines``) × nombre de villas
    (``multivilla.nombre_proprietes``), lignes sans quantité exclues. LA
    lecture du matériel vendu d'un devis multi-villas (82-21, fiche de
    remise, contrat de maintenance)."""
    from decimal import Decimal, InvalidOperation
    from apps.ventes.multivilla import nombre_proprietes
    n = nombre_proprietes(devis)
    vendues = []
    for ligne in option_lines(devis):
        try:
            qte = Decimal(str(ligne.quantite or 0)) * n
        except (InvalidOperation, ValueError):
            continue
        if qte:
            vendues.append((ligne, qte))
    return vendues


def _totaux_canoniques(devis, lignes) -> dict:
    """Totaux canoniques d'une liste de lignes de CE devis — le cœur partagé
    d'``option_totaux`` et du repli sans moteur (``totaux_affichage_repli``) :
    HT brut → remise globale → TVA par taux → TTC, au centime.

    ERR-QAC-MULTIVILLA-TOTAL-XN (décision fondateur 30/09/2026) — un devis
    « ×N villas identiques » (``etude_params['nombre_proprietes']``) est
    FACTURÉ au total ×N que le document imprime : les lignes décrivent UNE
    villa, la chaîne est mise à l'échelle ×N ici, exactement comme le moteur
    PDF. Échéancier, solde, acompte public, BC, pro-forma, CA et commission
    héritent de ce seul point. N=1 → inchangé."""
    from apps.ventes.domain.argent import PAS_ARRONDI_DEVIS, centaine_remontee
    from apps.ventes.domain.noyau_totaux import (
        _canonical_totaux, totaux_multi_proprietes,
    )
    from apps.ventes.multivilla import nombre_proprietes
    # ARRONDI-100 — le palier de 100 MAD inférieur, par villa (avant le ×N),
    # exactement comme ``domain.argent`` : échéancier, solde, acompte public,
    # BC, pro-forma et commission héritent du même total rond.
    can = totaux_multi_proprietes(_canonical_totaux(
        lignes,
        remise_globale_pct=getattr(devis, 'remise_globale', 0) or 0,
        fallback_taux=devis.taux_tva,
        arrondi_pas=PAS_ARRONDI_DEVIS,
        arrondi_montee=centaine_remontee(devis)), nombre_proprietes(devis))
    return {
        'ht': can['ht_net'], 'tva': can['tva'], 'ttc': can['ttc'],
        'ht_brut': can['ht_brut'], 'remise': can['remise'],
        'arrondi': can['arrondi'],
        # CIQ215 — bases et TVA par taux de l'option (ventilation des
        # factures de tranche à taux mixtes).
        'tva_par_taux': can['tva_par_taux'],
    }


def option_totaux(devis, option=None, lignes=None) -> dict:
    """Totaux HT / TVA / TTC (Decimals, centime) pour l'option retenue.

    QX1 — SOURCE UNIQUE DE LA MONNAIE : les totaux passent désormais par la
    chaîne canonique ``selectors._canonical_totaux`` (HT brut → **remise
    globale** → TVA par taux → TTC), EXACTEMENT comme le PDF client
    (``quote_engine/builder``). La ``remise_globale`` du devis est donc honorée
    de bout en bout : échéancier, solde et bon de commande héritent
    automatiquement de la remise (avant QX1 elle était perdue → sur-facturation).

    ``ht`` / ``tva`` / ``ttc`` sont les valeurs **NETTES** (après remise). Le
    détail brut/remise est aussi exposé (``ht_brut``, ``remise``) pour les
    documents qui affichent la ligne « Remise globale » (BC). Sans option double
    et sans remise, les valeurs restent identiques au comportement historique.

    NPLUS1 (27/08/2026) — ``lignes`` accepte les lignes DÉJÀ CHARGÉES par
    l'appelant (patron YOPSB13 : la relation préchargée filtrée en Python) : le
    chemin d'acceptation publique appelait cette fonction deux fois de suite,
    chaque appel refaisant sa propre requête lignes+produit sur des lignes qui
    ne bougent pas pendant l'acceptation. Paramètre ABSENT (tous les autres
    appelants) ⇒ la requête d'hier, résultat identique.

    QJR24 (29/08/2026) — L'OPTION PAR DÉFAUT N'EST PLUS « aucune ». Un devis à
    deux options NON accepté tombait ici sur ``option = ''`` : aucun filtre,
    donc les totaux de l'ADDITION des deux options — c'est ce montant sans
    signification qui alimentait le solde et l'échéancier affichés. La
    résolution passe désormais par ``option_effective`` (décision fondateur
    D9). Un devis accepté et un devis à option unique sont inchangés.
    """
    if option is None:
        option = option_effective(devis)
    if lignes is None:
        lignes = lignes_avec_produit(devis)
    else:
        lignes = list(lignes)
    if option and has_two_options(devis):
        lignes = filter_lines_for_option(lignes, option, devis=devis)
    return _totaux_canoniques(devis, lignes)


# ── Repli SANS MOTEUR — l'affichage de la liste (PVAB, fondateur 20/08) ──────

def deux_options_declarees(devis, *, lignes=None) -> bool:
    """QJR55 — LE prédicat « devis à deux options ». Il n'y en a plus qu'un.

    Miroir volontairement PRUDENT de la décision de ``build_quote_data``
    (PV86) : l'alternative doit être DÉCLARÉE (``etude_params['scenario']``)
    ET les lignes doivent réellement porter les deux familles — onduleur
    réseau d'un côté, onduleur hybride AVEC batterie de l'autre (Z1 : sans
    batterie réelle, jamais deux options).

    L-2OPT — UNE LIGNE VARIANTÉE COURT-CIRCUITE TOUT : elle n'existe que parce
    que la composition a DÉJÀ distingué les deux options, et c'est une preuve
    plus forte que la déclaration. Ce contrôle vivait dans ``has_two_options``
    et est repris ici, sinon un devis à deux champs PV dont
    ``etude_params['scenario']`` a été perdu (le trou que QJR66 referme côté
    écran) redeviendrait « mono-option » et son argent redeviendrait la somme
    des DEUX paniers.

    NE TRAVERSE PLUS LE MOTEUR PDF. ``has_two_options`` rendait ce verdict en
    construisant tout le document (``build_quote_data``) : lequel des deux
    prédicats s'exécutait décidait si la liste montrait le total d'UNE option
    ou la somme sans signification des deux, et chaque lecture d'argent d'un
    devis mono-option payait un rendu complet (``models.Devis.total_ttc`` →
    ``domain.argent`` → ``option_effective`` → ici).

    Ne lève JAMAIS : dans le doute il répond False, et l'affichage retombe sur
    le total complet — le comportement d'avant.

    NPLUS1 (29/08/2026, QJR51) — LE SCAN DES VARIANTES SE FAIT EN PYTHON, PAS
    EN SQL. Ce contrôle s'écrivait ``devis.lignes.exclude(variante='')
    .exists()`` : chaîner ``exclude`` construit un nouveau queryset, donc une
    requête NEUVE qui IGNORE le ``prefetch_related('devis__lignes')`` de
    l'appelant — et comme ``Devis.total_ttc`` traverse ce prédicat depuis la
    décision D2, la liste des leads repayait cette requête pour CHAQUE devis
    (moitié de la régression « 23 (5 leads) → 33 (10 leads) »). ``.all()`` nu
    est la seule forme que le gestionnaire de relation sert depuis
    ``_prefetched_objects_cache``. Le verdict est IDENTIQUE au bit :
    ``LigneDevis.variante`` est un ``CharField(blank=True, default='')`` NON
    NULLABLE, donc « exclure la chaîne vide » et « une variante non vide en
    Python » désignent exactement les mêmes lignes. Sans prefetch, c'est une
    requête comme avant (un SELECT complet au lieu d'un ``EXISTS`` — les
    lignes sont de toute façon relues juste après par l'appelant).

    QJR400 (02/09/2026) — CE PRÉDICAT EST LE SEUL PROPRIÉTAIRE, ET IL A CESSÉ
    DE CONTREDIRE LE DOCUMENT. Trois écarts prouvés le séparaient de
    ``build_quote_data`` et sont fermés ici :

    * **l'off-grid** — le document sert l'option « avec » depuis un onduleur
      hybride **OU AUTONOME** (QJR-OFFGRID) ; ce prédicat exigeait un hybride,
      donc un devis de site isolé déclaré deux options rendait deux options au
      PDF et une seule au noyau (deux prix pour la même vente) ;
    * **le scénario du REGISTRE** — le document résout ``scenario`` par
      ``overrides.effectif`` (décision fondateur D12) ; ce prédicat ne lisait
      que ``etude_params``, si bien qu'un scénario posé par l'**endpoint de
      surcharges livré** n'était jamais relu ici. C'est cet axe qui a fait
      monter le constat de medium à HAUT ;
    * **le court-circuit variante** — il rendait ``True`` sans regarder les
      familles, alors que le document ne rend jamais une option dépourvue
      d'onduleur (règle dure). La variante remplace désormais la DÉCLARATION
      (c'est sa raison d'être : la composition a déjà distingué les deux
      options), jamais la SERVABILITÉ.

    Le moteur PDF consomme les mêmes fonctions (:func:`familles_servables`,
    :func:`deux_options_depuis_paniers`, :func:`scenario_declare`) : ses
    recalculs ont été SUPPRIMÉS dans le même commit (règle permanente 2).

    ``lignes`` (facultatif) : les lignes du devis AVEC leur produit que l'appelant a DÉJÀ lues
    (``lignes_avec_produit``) — le même verdict sans relire la base (budget de requêtes de
    ``resultat/``, CI du 25/11 : +1 requête par ``selectors_conception._payback_servi``).
    """
    try:
        lignes = [li for li in (lignes_avec_produit(devis) if lignes is None else lignes)
                  if li.compte_dans_totaux]
    except Exception:  # noqa: BLE001 — l'aval ne doit jamais casser ici (D-ENF22-BLE001)
        logger.warning("options.deux_options_declarees : erreur ignorée (mode dégradé)", exc_info=True)
        return False
    scenario = scenario_declare(devis)
    familles = familles_des_lignes(lignes)
    sans_ok, avec_ok = familles_servables(**familles)
    return deux_options_depuis_paniers(
        sans_ok, avec_ok,
        alternative_declaree=est_alternative_declaree(scenario),
        variantes=any(_variante(li) for li in lignes))


# ── QJR400 — LES BRIQUES PARTAGÉES AVEC LE MOTEUR PDF ────────────────────────
#
# Le moteur PDF les IMPORTE (``builder.build_quote_data``) au lieu de les
# recalculer : c'est ce qui rend la contradiction structurellement impossible.


def est_alternative_declaree(scenario) -> bool:
    """Le scénario ``scenario`` DÉCLARE-t-il une alternative commerciale ?"""
    return scenario in SCENARIOS_ALTERNATIVE


def option_du_scenario_mono(scenario) -> str:
    """L'option que le scénario RESTREINT le document à servir, ``''`` sinon.

    « Sans batterie » / « Avec batterie » titrent UNE offre : le document ne
    rend que celle-là (règle QF6) et l'argent doit la suivre.
    """
    return SCENARIOS_MONO.get(scenario, '')


def scenario_declare(devis):
    """Le scénario qui FAIT FOI pour ce devis — registre d'abord.

    Décision fondateur D12 : ``scenario`` est un chemin du REGISTRE de
    surcharges ; une déclaration humaine survit à tout recalcul aval, y compris
    à celui qui a écrit ``etude_params`` en dernier. Aucun override posé ⇒ la
    valeur stockée, à l'octet. Ne lève jamais (un registre illisible ne décide
    rien).

    AOOM1 — la valeur STOCKÉE passe par ``annotations_devis.cle_etude`` :
    ``etude_params ->> 'scenario'`` quand la liste a déferré le champ, le JSON
    sinon. Le texte rendu est le MÊME que ``.get('scenario')`` pour les
    libellés de ``SCENARIOS_ALTERNATIVE``/``SCENARIOS_MONO``, les seuls que
    l'aval compare, et une clé absente rend ``None`` comme ``.get``.
    """
    stocke = cle_etude(devis, 'scenario')
    try:
        from apps.ventes.domain.lecture_overrides import effectif
        impose, source = effectif(devis, 'scenario', stocke)
        if source != 'auto' and impose:
            return impose
    except Exception:  # noqa: BLE001 — un registre illisible ne décide rien (D-ENF22-BLE001)
        logger.warning("options.scenario_declare : erreur ignorée (mode dégradé)", exc_info=True)
    return stocke


def familles_des_lignes(lignes) -> dict:
    """Les quatre familles d'équipement présentes dans ``lignes``.

    Une ligne de quantité nulle ne compte pas (même règle que le moteur PDF,
    ``domain.classe_ligne.paires_portent``) : elle n'équipe rien.

    Lecteurs en aval (fondateur 24/11/2026) — la MÊME règle que le moteur PDF :
    le rôle RANGÉ sur la ligne, puis les mots-clés (``domain.classe_ligne``).
    """
    from apps.ventes.domain.classe_ligne import est

    vivantes = [li for li in lignes if float(getattr(li, 'quantite', 0) or 0) > 0]

    def _porte(predicat):
        return any(est(li, predicat, lambda li=li: predicat(_blob(li))) for li in vivantes)
    return {
        'has_reseau': _porte(_is_reseau_inverter),
        'has_hybride': _porte(_is_hybrid_inverter),
        'has_offgrid': _porte(_is_offgrid_inverter),
        'has_batterie': _porte(_is_battery),
    }


def familles_servables(*, has_reseau, has_hybride, has_offgrid,
                       has_batterie) -> tuple:
    """``(sans_ok, avec_ok)`` — ce que l'ÉQUIPEMENT permet de servir.

    « sans » a besoin d'un onduleur RÉSEAU ; « avec » d'un onduleur HYBRIDE ou
    AUTONOME (QJR-OFFGRID) **et** d'une batterie RÉELLE (Z1 : sans batterie
    chiffrée, jamais d'option « avec »)…

    …SAUF le cas BAT-DIFF (ordre fondateur, 17/09/2026 — « le client veut les
    deux options, mais l'option avec batterie ne contient que l'onduleur
    hybride, il ajoutera les batteries plus tard ») : un onduleur HYBRIDE
    face à un onduleur RÉSEAU sert l'option « avec » MÊME sans batterie
    chiffrée. L'alternative commerciale est alors RÉELLE (deux onduleurs
    différents, deux prix réellement présentés) ; la batterie est simplement
    DIFFÉRÉE — le document le dit en toutes lettres
    (``builder.LIBELLE_AVEC_BATTERIE_DIFFEREE``) et ses économies « avec »
    sont calculées SANS stockage. Rien n'est inventé : Z1 tient (aucune
    batterie de synthèse, jamais), seule la composition des lignes RÉELLES
    fait l'option. Un hybride SEUL (pas d'onduleur réseau, pas de batterie)
    reste mono-option « Sans batterie » (Z1 inchangé : il n'y a rien à
    comparer) ; l'onduleur AUTONOME exige toujours une batterie réelle (un
    site isolé sans stockage n'est pas une offre).
    """
    return (bool(has_reseau),
            bool((has_hybride and (has_batterie or has_reseau))
                 or (has_offgrid and has_batterie)))


def deux_options_depuis_paniers(sans_ok, avec_ok, *, alternative_declaree,
                                variantes=False) -> bool:
    """Deux VRAIES options : les deux paniers sont servables ET l'alternative
    est déclarée — par ``etude_params['scenario']`` / le registre, ou par des
    lignes VARIANTÉES (la composition a déjà distingué les deux options, une
    preuve plus forte que la déclaration)."""
    return (bool(sans_ok) and bool(avec_ok)
            and bool(alternative_declaree or variantes))


def deux_options_composables(deux_options, hors_reseau) -> bool:
    """QJR400 — un site HORS RÉSEAU n'a JAMAIS deux options.

    Une seule composition y est possible (onduleur autonome + stockage) : la
    forme deux options n'a aucun sens. La règle vivait DEUX fois, à la
    composition et à la création ; elle vit ici, et c'est le pendant amont de
    :func:`familles_servables` (sans onduleur réseau, ``sans_ok`` est faux et
    aucun document à deux options ne peut sortir).
    """
    return bool(deux_options) and not bool(hors_reseau)


def totaux_affichage_repli(devis) -> dict:
    """Repli de ``display_totals`` quand ``build_quote_data`` lève.

    L'incident (DEV-202608-0015) : le repli historique renvoyait
    ``devis.total_ttc`` — pour un devis à deux options, la SOMME des deux
    paniers, un montant qui n'existe dans AUCUN document — sans badge (le
    ``nb_options: 1`` du repli masquait tout). Ici : deux options déclarées →
    le total de l'option mise en avant, par la même chaîne canonique que le
    PDF, et ``comparaison_repli`` porte les deux totaux pour l'affichage
    « A / B » de la liste. Mono-option → total stocké, historique inchangé.

    F1 (26/08/2026) — LE REPLI SUIT LA CHAÎNE CANONIQUE. Ce repli servait
    encore le total de l'option 1 (« Sans batterie ») alors que la chaîne
    canonique a basculé sur l'option AVEC le 25/08 (LANE CHOIX-AVEC :
    ``builder.display_total`` = ``totaux_avec['ttc']`` dès qu'il y a deux
    options, pour que la liste, le une-page et le PDF portent la MÊME option).
    Le jour où le moteur lève, la liste passait donc silencieusement d'un
    total à l'autre. Repli sur « sans » gardé quand « avec » n'a pas de total
    lisible — jamais rien d'inventé.

    QJR400 (02/09/2026) — ``nb_options`` DIT CE QUE LE DOCUMENT REND. Un
    scénario MONO déclaré rétrécit le document à une seule option (QF6) : le
    repli annonçait pourtant « 2 » et servait le total de l'option AVEC, y
    compris sur un devis titré « Sans batterie ». Il suit désormais
    :func:`option_du_scenario_mono`, le MÊME propriétaire que le moteur PDF.
    """
    if not deux_options_declarees(devis):
        return {'total': float(devis.total_ttc), 'nb_options': 1}
    lignes = lignes_avec_produit(devis)
    sans = _totaux_canoniques(
        devis, filter_lines_for_option(lignes, SANS_BATTERIE, devis=devis))
    avec = _totaux_canoniques(
        devis, filter_lines_for_option(lignes, AVEC_BATTERIE, devis=devis))
    # QJR401 / DR1 — le repli suit lui aussi l'option SIGNÉE : sans cela, le
    # jour où le moteur lève, la liste réafficherait le prix de l'option NON
    # signée sur un devis déjà accepté.
    mono = (getattr(devis, 'option_acceptee', '') or ''
            or option_du_scenario_mono(scenario_declare(devis)))
    if mono == SANS_BATTERIE:
        return {'total': float(sans['ttc']), 'nb_options': 1}
    if mono == AVEC_BATTERIE:
        return {'total': float(avec['ttc']), 'nb_options': 1}
    # CIQ302 — un C&I met en avant l'offre réseau seule (même règle que le
    # moteur, :func:`option_mise_en_avant`).
    if option_mise_en_avant(devis) == SANS_BATTERIE and sans.get('ttc'):
        _avant = sans['ttc']
    else:
        _avant = avec['ttc'] if avec.get('ttc') else sans['ttc']
    return {
        'total': float(_avant),
        'nb_options': 2,
        'comparaison_repli': {'sans': sans, 'avec': avec},
    }
