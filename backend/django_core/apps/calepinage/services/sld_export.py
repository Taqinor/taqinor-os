# -*- coding: utf-8 -*-
"""CALX235 — l'export DXF du SCHÉMA UNIFILAIRE (pas de la planche de toiture).

LE CONSTAT
----------
Le seul export DXF du dépôt est celui de la TOITURE (``services/export_dxf
.py``, calques ``TOITURE``/``OBSTACLES``/``MODULES``/``COTES``). Le schéma
unifilaire, lui, n'existait qu'en SVG inline : aucun bureau d'études ne
pouvait le reprendre dans son logiciel. Parité : HelioScope exporte son SLD
en DXF, PV*SOL exporte son schéma de chaînes en DXF.

Aucune dépendance nouvelle : ``ezdxf`` est déjà au dépôt
(``requirements.txt``), importée EN FONCTION-LOCAL comme dans
``export_dxf.py`` — la bibliothèque n'a aucune raison d'être chargée au
démarrage de Django pour une sortie qu'on demande rarement.

QUATRE CALQUES, ET RIEN D'AUTRE
--------------------------------
* ``SLD_BLOCS``    — un rectangle par organe DESSINÉ ;
* ``SLD_LIAISONS`` — une polyligne par liaison dessinée (chaîne série, puis
  les branches) ;
* ``SLD_TEXTES``   — le repère et la désignation de chaque organe ;
* ``SLD_TABLEAU``  — la nomenclature, telle que la planche la publie.

JAMAIS UNE SECONDE GÉOMÉTRIE
-----------------------------
Les blocs, leurs positions (édition CALX234 comprise) et les liaisons
viennent de ``services/sld.py::rendu_du_schema`` — le MÊME dessin que le
SVG. Ce module ne fait que le transposer : pixels de planche → millimètres,
et axe ``y`` retourné (un DXF compte vers le HAUT, un SVG vers le bas).

FICHE INCOMPLÈTE ⇒ AUCUN FICHIER
---------------------------------
Même discipline que le SVG : une conception dont une fiche est muette, ou
qui porte un bloquant, ne produit AUCUN fichier — et le refus NOMME le champ
en cause (règle fondateur « erreur → champ fautif »).

REPRODUCTIBLE, OCTET POUR OCTET
--------------------------------
Deux exports de la même conception doivent donner le MÊME fichier : sans
cela, un dossier déposé ne peut plus prouver que la pièce n'a pas bougé. La
bibliothèque pose pourtant, à chaque écriture, deux estampilles volatiles
(un GUID de version et l'horodatage de l'écrivain) ; elles sont FIGÉES ici.
Aucune donnée de dessin n'est touchée.
"""
from __future__ import annotations

import re

__all__ = [
    'CALQUE_BLOCS', 'CALQUE_LIAISONS', 'CALQUE_TEXTES', 'CALQUE_TABLEAU',
    'CALQUES', 'MM_PAR_PX', 'exporter_sld_dxf', 'exporter_sld_pdf',
]

CALQUE_BLOCS = 'SLD_BLOCS'
CALQUE_LIAISONS = 'SLD_LIAISONS'
CALQUE_TEXTES = 'SLD_TEXTES'
CALQUE_TABLEAU = 'SLD_TABLEAU'

#: Les quatre calques, avec leur couleur d'INDEX AutoCAD (7 = noir/blanc
#: selon le fond, 5 = bleu, 3 = vert, 1 = rouge) — des index et non des RVB,
#: parce que c'est ce que tout lecteur DXF, même ancien, sait afficher
#: (même choix que ``services/export_dxf.py``).
CALQUES = (
    (CALQUE_BLOCS, 7),
    (CALQUE_LIAISONS, 5),
    (CALQUE_TEXTES, 3),
    (CALQUE_TABLEAU, 1),
)

#: Le moteur dessine en pixels CSS à 96 ppp (``core/electrique/schema.py``,
#: « A4 paysage 297 × 210 mm ») ; le DXF est déclaré en MILLIMÈTRES. Un DXF
#: sans unité s'ouvre en pouces chez la moitié des lecteurs, et la planche y
#: fait 39 fois sa taille.
MM_PAR_PX = 25.4 / 96.0

#: Hauteurs de texte, en millimètres — CONVERTIES des tailles de police que
#: la planche SVG emploie (12 px pour un titre de bloc, 9 px pour son détail,
#: 8 px pour une ligne de nomenclature), jamais choisies ici.
HAUTEUR_TITRE_MM = 12.0 * MM_PAR_PX
HAUTEUR_DETAIL_MM = 9.0 * MM_PAR_PX
HAUTEUR_TABLEAU_MM = 8.0 * MM_PAR_PX

#: Pas de ligne et retrait de colonne du tableau — convention de dessin, en
#: millimètres : un tableau ne porte aucune géométrie électrique, il n'a
#: donc rien à partager avec la planche que sa colonne d'accueil.
_PAS_LIGNE_MM = HAUTEUR_TABLEAU_MM * 2.0
_COLONNES_MM = (0.0, 18.0, 74.0, 103.0)

#: Les estampilles que la bibliothèque régénère À CHAQUE écriture. Figées
#: pour que deux exports de la même conception soient identiques.
#:
#: Les QUATRE variables d'en-tête ci-dessous sont des dates JULIENNES posées
#: par ``ezdxf.new()`` : une seconde écoulée entre deux exports suffisait à
#: faire diverger deux fichiers de la MÊME conception (constaté en suite
#: complète, vert en isolation — le pire des rouges). Elles sont figées comme
#: le GUID : « aucune date d'écriture », ce qui est exact — un DXF décrit une
#: conception, pas un instant.
_GUID_FIGE = '{00000000-0000-0000-0000-000000000000}'
_ECRIVAIN_FIGE = 'taqinor-sld'
_HORODATAGE_ECRIVAIN = re.compile(r'^\d+\.\d+\.\d+ @ \d{4}-\d{2}-\d{2}T')
_DATES_FIGEES = ('$TDCREATE', '$TDUCREATE', '$TDUPDATE', '$TDUUPDATE')
_DATE_FIGEE = '0.0'


def _mm(valeur):
    return float(valeur) * MM_PAR_PX


def _point(x, y, hauteur_px):
    """Pixels de planche (``y`` vers le bas) → millimètres (``y`` vers le
    haut)."""
    return (_mm(x), _mm(hauteur_px - y))


def _refuser_si_empeche(conception, donnees, fichier='DXF'):
    """Le refus commun au DXF et au PDF : fiche muette, bloquant, micro seul.

    ``fichier`` : le fichier réellement demandé (« DXF » ou « PDF »), nommé dans la phrase.

    Les bloquants sont ceux du câblage EFFECTIF (``donnees`` porte
    l'affectation manuelle enregistrée — ``sld.bloquants_du_cablage``), jamais
    ceux des seules chaînes automatiques qu'elle remplace.

    Raises:
        SldRefuse: aucune pièce n'est produite, et le refus NOMME le champ.
    """
    from .sld import SldRefuse, bloquants_du_cablage

    empechements = (list(getattr(conception, 'manquantes', ()) or ())
                    + list(bloquants_du_cablage(conception, donnees) or ()))
    if getattr(conception, 'micro_seul', False):
        from .sld import MOTIF_SCHEMA_MICRO_SEUL

        empechements.append(MOTIF_SCHEMA_MICRO_SEUL)
    if not empechements:
        # R64 D3 — rien à dessiner (aucun panneau posé) : refus nommé, jamais
        # ``None`` présenté au noyau du dessin (500). Lot 22 (reprise) — rien
        # n'y est deviné : sans panneau posé, le refus est la phrase de
        # l'écran, seule ; sans chaîne calculée, la même ouverture que les
        # autres refus, sans le suffixe de la caractéristique devinée. Le
        # champ est ``schema`` : la phrase n'en nomme aucun.
        from .sld import MOTIF_SCHEMA_SANS_PANNEAU, motif_sans_dessin

        motif = motif_sans_dessin(conception)
        if motif == MOTIF_SCHEMA_SANS_PANNEAU:
            raise SldRefuse(motif, champ='schema')
        if motif:
            raise SldRefuse(
                "Le schéma unifilaire n'est pas exportable : %s Aucun fichier "
                "n'est produit." % motif, champ='schema')
    if empechements:
        premier = empechements[0]
        champ = premier.split(' : ', 1)[0] if ' : ' in premier else 'schema'
        # Lot 22 (reprise) — le suffixe « caractéristique devinée » ne vaut
        # que pour une fiche muette (``manquantes``) : un bloquant ou le
        # régime micro seul ne devinent rien, leur refus ne le prétend pas.
        if list(getattr(conception, 'manquantes', ()) or ()):
            suite = ("Aucun fichier n'est produit — un %s d'aspect officiel "
                     "bâti sur une caractéristique devinée est un défaut "
                     "invisible." % fichier)
        else:
            suite = "Aucun fichier n'est produit."
        raise SldRefuse(
            "Le schéma unifilaire n'est pas exportable : %s %s" % (premier, suite),
            champ=champ)


def _dessin_et_tableau(calepinage):
    """Le dessin d'aujourd'hui et sa nomenclature — ou un REFUS qui nomme.

    Raises:
        SldRefuse: la conception ne permet pas de dessiner (fiche muette,
            bloquant) — aucun fichier n'est produit, et le message est celui
            du service électrique, tel quel.
    """
    from core.electrique.schema import blocs_du_schema, lignes_tableau

    from .electrique import (
        _reglages_electrique_societe, conception_du_calepinage,
        parametres_societe,
    )
    from .norme import norme_applicable
    from .sld import (
        branches_onduleur_de_la_conception,
        cartouche_du_calepinage, document_electrique_du_calepinage,
        edition_sld, gabarit_de_schema,
        rendu_du_schema, resultat_et_gabarit_decides,
    )
    from .troncons import noyau_des_longueurs_servies

    lecture = conception_du_calepinage(calepinage)
    conception, _materiel, donnees, _document = lecture
    _refuser_si_empeche(conception, donnees)

    norme = norme_applicable(parametres_societe(calepinage))
    # ACAL55 — le DXF transpose un ``ResultatElectrique`` COMPLET (le tableau
    # lit ``bom``, le dessin ``protections``), jamais le ``ResultatChaines`` ;
    # ACAL159 — réduit à la check-list DÉCIDÉE, comme le SVG.
    resultat, gabarit = resultat_et_gabarit_decides(
        conception, donnees, norme, gabarit=gabarit_de_schema(norme),
        # REP-sld-export — les MÊMES réglages société que le SVG (sld.py).
        reglages=_reglages_electrique_societe(calepinage),
        noyau=noyau_des_longueurs_servies(calepinage, lecture, norme))
    entree = getattr(conception, 'entree', None)
    branches = branches_onduleur_de_la_conception(conception)
    dessin = rendu_du_schema(
        entree, resultat,
        edition=edition_sld(calepinage), gabarit=gabarit,
        cartouche=cartouche_du_calepinage(calepinage),
        # CALX238 — le DXF transpose le MÊME dessin que le SVG : il reçoit
        # donc les mêmes branches d'onduleur.
        branches_onduleur=branches)
    # ACAL1713 — sans norme (aucune protection), le tableau du DXF liste les
    # équipements dessinés, comme la planche SVG.
    blocs = (blocs_du_schema(entree, resultat, standard=gabarit['standard'],
                             branches_onduleur=branches or None)
             if entree is not None else None)
    # ACAL1508 — le DXF nomme les coffrets et la terre d'après le MÊME document « schéma électrique »
    # que le PDF (une seule lecture de la conception, aucun second calcul).
    schema = document_electrique_du_calepinage(calepinage, lecture=lecture)
    return dessin, lignes_tableau(
        resultat, standard=gabarit['standard'], entree=entree, blocs=blocs,
        # ACAL1713 c2 — les mêmes protections du noyau que la planche SVG.
        protections_sans_norme=gabarit.get('protections_sans_norme') or ()), schema


def _libelles_du_schema(schema):
    """ACAL1508 — les libellés nommés du PDF que le dessin du DXF ne porte pas : les coffrets et la terre,
    tels que ``schema_electrique`` les décide pour CE document (jamais un second calcul)."""
    from core.electrique.schema_electrique import _blocs_ac, _libelle

    if not schema:
        return []
    libelles = []
    if schema.get('coffret_dc'):
        libelles.append(_libelle('coffret_dc', 'fr'))
    if any(bloc[0] == 'coffret_ac' for bloc in _blocs_ac(schema, 'fr')):
        libelles.append(_libelle('coffret_ac', 'fr'))
    if schema.get('terre'):
        libelles.append(_libelle('terre_detail', 'fr'))
    return libelles


def _document_dxf(dessin, lignes, schema=None):
    """``rendu_du_schema(...)`` + sa nomenclature -> un document ``ezdxf``."""
    from core.electrique.schema import GEOMETRIE

    import ezdxf
    from ezdxf import units

    bloc_l, bloc_h = GEOMETRIE.bloc_l, GEOMETRIE.bloc_h
    hauteur = dessin['hauteur']
    document = ezdxf.new(setup=True)
    document.units = units.MM
    document.header['$INSUNITS'] = units.MM
    for nom, couleur in CALQUES:
        document.layers.add(name=nom, color=couleur)
    espace = document.modelspace()

    for bloc in dessin['blocs']:
        x, y = bloc['x'], bloc['y']
        coins = [_point(x, y + bloc_h, hauteur),
                 _point(x + bloc_l, y + bloc_h, hauteur),
                 _point(x + bloc_l, y, hauteur),
                 _point(x, y, hauteur)]
        espace.add_lwpolyline(coins, close=True,
                              dxfattribs={'layer': CALQUE_BLOCS})
        _texte(espace, bloc['titre'], _point(x + 6.0, y + 22.0, hauteur),
               HAUTEUR_TITRE_MM, CALQUE_TEXTES)
        if bloc['sous_titre']:
            _texte(espace, bloc['sous_titre'],
                   _point(x + 6.0, y + 38.0, hauteur), HAUTEUR_DETAIL_MM,
                   CALQUE_TEXTES)
        if bloc['repere']:
            _texte(espace, bloc['repere'], _point(x + 6.0, y - 4.0, hauteur),
                   HAUTEUR_DETAIL_MM, CALQUE_TEXTES)

    for liaison in dessin['liaisons']:
        depart, arrivee = liaison['points']
        espace.add_lwpolyline(
            [_point(depart[0], depart[1], hauteur),
             _point(arrivee[0], arrivee[1], hauteur)],
            dxfattribs={'layer': CALQUE_LIAISONS})

    for rang, libelle in enumerate(_libelles_du_schema(schema)):
        _texte(espace, libelle,
               _point(GEOMETRIE.marge, hauteur - GEOMETRIE.marge - 14.0 * rang, hauteur),
               HAUTEUR_DETAIL_MM, CALQUE_TEXTES)

    origine_x = _mm(dessin['largeur'] - GEOMETRIE.marge
                    - GEOMETRIE.tableau_l)
    origine_y = _mm(hauteur - GEOMETRIE.marge)
    for rang, ligne in enumerate(lignes):
        y = origine_y - _PAS_LIGNE_MM * (rang + 1)
        for index, valeur in enumerate(ligne):
            if not valeur:
                continue
            _texte(espace, valeur, (origine_x + _COLONNES_MM[index], y),
                   HAUTEUR_TABLEAU_MM, CALQUE_TABLEAU)
    return document


def _texte(espace, contenu, position, hauteur, calque):
    espace.add_text(str(contenu), height=hauteur,
                    dxfattribs={'layer': calque}).set_placement(position)


def _fige_les_estampilles(texte):
    """Remplace les deux estampilles volatiles de l'écriture.

    ``$VERSIONGUID`` (valeur en code de groupe 2, deux lignes plus bas), les
    quatre DATES d'en-tête (même forme : la valeur est deux lignes plus bas)
    et la signature « <version> @ <horodatage ISO> » que la bibliothèque
    dépose dans ses métadonnées. Rien d'autre n'est touché : ni une
    coordonnée, ni un texte du dessin.
    """
    lignes = texte.split('\n')
    for index, ligne in enumerate(lignes):
        depouillee = ligne.strip()
        if depouillee == '$VERSIONGUID' and index + 2 < len(lignes):
            lignes[index + 2] = _GUID_FIGE
        elif depouillee in _DATES_FIGEES and index + 2 < len(lignes):
            lignes[index + 2] = _DATE_FIGEE
        elif _HORODATAGE_ECRIVAIN.match(depouillee):
            lignes[index] = _ECRIVAIN_FIGE
    return '\n'.join(lignes)


def _octets_dxf(document):
    """Le DXF en OCTETS (utf-8) — aucun fichier n'est écrit sur le disque."""
    import io

    from ezdxf.document import CREATED_BY_EZDXF

    document.header['$FINGERPRINTGUID'] = _GUID_FIGE
    document.ezdxf_metadata()[CREATED_BY_EZDXF] = _ECRIVAIN_FIGE
    tampon = io.StringIO()
    document.write(tampon)
    return _fige_les_estampilles(tampon.getvalue()).encode('utf-8')


def exporter_sld_dxf(calepinage, *, dessin=None, lignes=None, schema=None):
    """Le DXF du schéma unifilaire de CE calepinage, en octets.

    ``dessin``/``lignes`` court-circuitent le calcul de la conception : ils
    sont réservés aux APPELS INTERNES et aux tests, exactement comme
    ``materiel=`` sur ``conception_du_calepinage`` — aucune vue ne les
    expose, pour qu'un corps de requête ne puisse jamais fournir une
    géométrie de schéma inventée.

    Raises:
        SldRefuse: conception incomplète ou bloquée — AUCUN fichier.
    """
    if dessin is None or lignes is None:
        dessin, lignes, schema = _dessin_et_tableau(calepinage)
    return _octets_dxf(_document_dxf(dessin, lignes, schema))


# ── ACAL1507 — le MÊME schéma, en PDF A3 paysage ──────────────────────────
#: La planche tient dans UNE feuille A3 paysage (420 × 297 mm) : le cartouche
#: prend ``_CARTOUCHE_MM``, le dessin ``_DESSIN_MM``, et ``_SECURITE_MM`` restent
#: libres : un arrondi du moteur PDF ne peut pas pousser une seconde page vide.
_CARTOUCHE_MM = 16
_FEUILLE_HAUTEUR_MM = 297
_SECURITE_MM = 6
_DESSIN_MM = _FEUILLE_HAUTEUR_MM - _CARTOUCHE_MM - _SECURITE_MM
_STYLE_PDF = (
    '.cartouche{height:%(c)dmm;box-sizing:border-box;padding:3mm 8mm 0;'
    'font:11pt Helvetica,Arial,sans-serif;color:#1f2937;}'
    '.cartouche b{font-size:14pt;}'
    '.cartouche span{margin-left:10mm;}'
) % {'c': _CARTOUCHE_MM}
_FEUILLE_LARGEUR_MM = 420


def _style_du_dessin(svg):
    """Le dessin à SA proportion, collé sous le cartouche (plus de bande vide en haut) : la pleine largeur de
    la feuille quand la hauteur tient, sinon la largeur qui fait tenir la hauteur disponible. Le ``viewBox``
    du SVG fait foi ; sans lui, le dessin garde la pleine largeur."""
    trouve = re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg)
    if not trouve or float(trouve.group(1)) <= 0 or float(trouve.group(2)) <= 0:
        return 'svg{width:100%;}'
    largeur_vb, hauteur_vb = float(trouve.group(1)), float(trouve.group(2))
    largeur_mm = min(float(_FEUILLE_LARGEUR_MM), _DESSIN_MM * largeur_vb / hauteur_vb)
    hauteur_mm = largeur_mm * hauteur_vb / largeur_vb
    # Centré dans la place libre sous le cartouche : la largeur de la feuille borne l'échelle (le dessin est large),
    # le reste de la hauteur se partage en haut et en bas au lieu de tomber tout en bas.
    haut_mm = max(0.0, (_DESSIN_MM - hauteur_mm) / 2.0)
    return 'svg{width:%.1fmm;height:%.1fmm;margin:%.1fmm auto 0;}' % (largeur_mm, hauteur_mm, haut_mm)


def _html_du_schema_pdf(document, cartouche):
    """Le HTML A3 du schéma : cartouche + dessin du document (aucun montant).

    Le dessin est celui de l'écran : ``rendre_schema_electrique_svg`` lit le
    même document que la clé ``schema_electrique`` de ``schema-unifilaire/``.
    """
    from django.utils.html import escape

    from core.electrique.schema_electrique import rendre_schema_electrique_svg

    from .planche import html_de_planche

    svg = rendre_schema_electrique_svg(document, 'fr', traits_distincts=True,
                                       motif_cote_reseau=True,
                                       detailler_les_chaines=True)
    cartouche = cartouche or {}
    morceaux = ['<b>Schéma unifilaire</b>']
    for etiquette, clef in (('Client', 'client'), ('Référence', 'reference'),
                            ('Date', 'date'), ('Indice', 'indice')):
        if cartouche.get(clef):
            morceaux.append('<span>%s : %s</span>'
                            % (etiquette, escape(cartouche[clef])))
    entete = '<div class="cartouche">%s</div>' % ''.join(morceaux)
    return html_de_planche(entete + svg, _STYLE_PDF + _style_du_dessin(svg))


def _document_exportable(calepinage):
    """Le document électrique que le PDF dessine, ou le refus qui le nomme.

    P94-06 — la SEULE condition d'export : ``exporter_sld_pdf`` la passe avant
    de rendre, la carte « Schéma électrique » la lit
    (:func:`motif_schema_non_exportable`)."""
    from .electrique import conception_du_calepinage
    from .sld import SldRefuse, document_electrique_du_calepinage

    # UNE seule lecture de la conception : refus et document la partagent.
    lecture = conception_du_calepinage(calepinage)
    _refuser_si_empeche(lecture[0], lecture[2], fichier='PDF')
    document = document_electrique_du_calepinage(calepinage, lecture=lecture)
    if document is None:
        # Aucun empêchement connu, et pourtant pas de document : sa construction a
        # échoué (l'exception est journalisée par ``sld._document_electrique_tolerant``).
        raise SldRefuse(
            "Le schéma unifilaire n'est pas exportable : le schéma n'a pas pu être "
            "construit (erreur interne, journalisée). Aucun fichier n'est produit ; "
            "réessayez, et signalez-le si cela se répète.", champ='schema')
    _refuser_sans_onduleur(document)
    return document


def _refuser_sans_onduleur(document):
    from .sld import SldRefuse

    if not document.get('onduleurs'):
        raise SldRefuse(
            "Le schéma unifilaire n'est pas exportable : aucun onduleur "
            "n'est retenu par la conception. Aucun fichier n'est produit.",
            champ='onduleur')


def motif_schema_non_exportable(calepinage):
    """P94-06 — la phrase du refus (409) que rendrait le PDF du schéma, ou
    ``''`` quand il s'exporte : l'inventaire ``documents/`` l'annonce."""
    from .electrique import TemperaturesInvalides
    from .sld import SldRefuse

    try:
        _document_exportable(calepinage)
    except (SldRefuse, TemperaturesInvalides) as refus:
        return str(refus)
    return ''


def exporter_sld_pdf(calepinage, *, company=None, document=None,
                     cartouche=None):
    """Le PDF A3 du schéma unifilaire de CE calepinage, en octets.

    ``document``/``cartouche`` court-circuitent le calcul : réservés aux
    appels internes et aux tests (jamais exposés par une vue). Le PDF est
    calculé à chaque appel, jamais stocké ; il passe par ``core.pdf.render_pdf``
    (ARC11), jamais par un import direct de WeasyPrint.

    Raises:
        SldRefuse: conception incomplète ou bloquée — AUCUN fichier.
    """
    from core.pdf import render_pdf

    from .sld import cartouche_du_calepinage

    if document is None:
        document = _document_exportable(calepinage)
        cartouche = cartouche_du_calepinage(calepinage)
    _refuser_sans_onduleur(document)
    return render_pdf(
        html=_html_du_schema_pdf(document, cartouche),
        company=company or getattr(calepinage, 'company', None))
