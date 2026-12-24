# -*- coding: utf-8 -*-
"""PV39 — schéma unifilaire : ce qui est DESSINÉ est ce qui a été CALCULÉ.

Le test central : le tableau d'équipements du schéma EST la liste des
protections et des câbles du résultat — même repères, mêmes calibres, mêmes
quantités. Un schéma qui montre un organe absent du bordereau (ou l'inverse) est
exactement le défaut qu'un bureau de contrôle relève, et c'est la seule chose
qu'un rendu SVG peut faire semblant de bien faire.

Trois dossiers golden : mono réseau 8 panneaux, triphasé 24 panneaux sur deux
pans, hybride avec batterie.

Aucune base de données : ``unittest`` pur.
"""

import dataclasses
import hashlib
import re
import unittest
import xml.etree.ElementTree as ET

from core.electrique import concevoir
from core.electrique.schema import (
    FORMAT_A3_PAYSAGE,
    FORMAT_A4_PAYSAGE,
    Bloc,
    blocs_du_schema,
    lignes_tableau,
    rendre_schema,
)
from core.electrique.types import (
    EntreeElectrique,
    GroupePan,
    SpecModule,
    SpecOnduleur,
)

MODULE_550 = SpecModule(vmp_v=41.5, voc_v=49.5, isc_a=13.9, imp_a=13.26,
                        pmax_wc=550.0, temp_coeff_voc_pct_c=-0.25,
                        temp_coeff_pmax_pct_c=-0.35)


def _mono_reseau(**kwargs):
    return EntreeElectrique(
        module=MODULE_550,
        onduleur=SpecOnduleur(n_mppt=2, mppt_v_min=80.0, mppt_v_max=550.0,
                              v_max_abs=600.0, i_max_mppt_a=16.0, ac_kw=4.0,
                              phases=1, v_demarrage_v=90.0),
        groupes=(GroupePan("Sud", 8, 180.0, 20.0),),
        dc_m=12.0, ac_m=8.0, phases=1, **kwargs)


def _triphase_deux_pans():
    return EntreeElectrique(
        module=MODULE_550,
        onduleur=SpecOnduleur(n_mppt=2, mppt_v_min=200.0, mppt_v_max=850.0,
                              v_max_abs=1000.0, i_max_mppt_a=26.0, ac_kw=12.0,
                              phases=3, v_demarrage_v=200.0),
        groupes=(GroupePan("Sud", 12, 180.0, 15.0),
                 GroupePan("Ouest", 12, 270.0, 15.0)),
        dc_m=25.0, ac_m=15.0, phases=3)


def _une_seule_chaine():
    """5 modules : UNE chaîne pour DEUX entrées MPPT — la seconde est libre."""
    return EntreeElectrique(
        module=MODULE_550,
        onduleur=SpecOnduleur(n_mppt=2, mppt_v_min=80.0, mppt_v_max=550.0,
                              v_max_abs=600.0, i_max_mppt_a=16.0, ac_kw=3.0,
                              phases=1, v_demarrage_v=90.0),
        groupes=(GroupePan("Sud", 5, 180.0, 20.0),),
        dc_m=12.0, ac_m=8.0, phases=1)


def _hybride_batterie():
    return EntreeElectrique(
        module=MODULE_550,
        onduleur=SpecOnduleur(n_mppt=2, mppt_v_min=80.0, mppt_v_max=550.0,
                              v_max_abs=600.0, i_max_mppt_a=16.0, ac_kw=8.0,
                              phases=1, v_demarrage_v=90.0),
        groupes=(GroupePan("Sud", 16, 180.0, 25.0),),
        dc_m=8.0, ac_m=6.0, phases=1, batterie=True)


def _textes(svg):
    """Tous les textes du SVG — le rendu est parsé, jamais deviné."""
    racine = ET.fromstring(svg)
    espace = "{http://www.w3.org/2000/svg}"
    return [(noeud.text or "") for noeud in racine.iter(espace + "text")]


class LeSvgEstBienForme(unittest.TestCase):
    def test_les_trois_dossiers_rendent_un_svg_parsable(self):
        for entree in (_mono_reseau(), _triphase_deux_pans(),
                       _hybride_batterie()):
            svg = rendre_schema(entree, concevoir(entree))
            self.assertTrue(svg.startswith("<svg "))
            self.assertTrue(svg.endswith("</svg>"))
            racine = ET.fromstring(svg)       # lève si le XML est cassé
            self.assertIn("viewBox", racine.attrib)

    def test_le_viewbox_est_fixe_pour_un_format(self):
        premier = rendre_schema(_mono_reseau(), concevoir(_mono_reseau()))
        second = rendre_schema(_hybride_batterie(),
                               concevoir(_hybride_batterie()))
        motif = re.compile(r'viewBox="([^"]+)"')
        self.assertEqual(motif.search(premier).group(1),
                         motif.search(second).group(1))
        self.assertEqual(
            motif.search(premier).group(1),
            "0 0 %s %s" % (int(FORMAT_A4_PAYSAGE[0]),
                           int(FORMAT_A4_PAYSAGE[1])))

    def test_a3_au_dela_du_seuil_de_largeur(self):
        """Une chaîne assez longue pour déborder deux rangées passe en A3."""
        chaine_courte = blocs_du_schema(_mono_reseau(),
                                        concevoir(_mono_reseau()))
        longue = chaine_courte + tuple(
            Bloc("reseau", "Organe %d" % i) for i in range(6))
        from core.electrique.schema import _format_planche
        self.assertEqual(_format_planche(len(chaine_courte)),
                         FORMAT_A4_PAYSAGE)
        self.assertEqual(_format_planche(len(longue)), FORMAT_A3_PAYSAGE)

    def test_aucun_prix_dans_le_rendu(self):
        svg = rendre_schema(_hybride_batterie(), concevoir(_hybride_batterie()))
        for interdit in ("MAD", "DH", "prix", "€", "Total"):
            self.assertNotIn(interdit, svg)


class LaChaineCanoniqueSuitLesRegles(unittest.TestCase):
    def test_l_ordre_canonique_des_blocs(self):
        entree = _mono_reseau()
        clefs = [b.clef for b in blocs_du_schema(entree, concevoir(entree))]
        self.assertEqual(clefs, [
            "champ", "coffret_dc", "parafoudre_dc", "sectionneur_dc",
            "onduleur", "disjoncteur_ac", "parafoudre_ac", "ddr",
            "compteur_production", "tgbt", "reseau"])

    def test_pas_de_fusible_dessine_quand_il_n_est_pas_exige(self):
        entree = _mono_reseau()
        clefs = [b.clef for b in blocs_du_schema(entree, concevoir(entree))]
        self.assertNotIn("fusibles", clefs)

    def test_fusibles_dessines_des_trois_chaines_en_parallele(self):
        entree = EntreeElectrique(
            module=MODULE_550,
            onduleur=SpecOnduleur(n_mppt=1, mppt_v_min=80.0, mppt_v_max=550.0,
                                  v_max_abs=600.0, i_max_mppt_a=60.0,
                                  ac_kw=6.0, phases=1, v_demarrage_v=90.0),
            groupes=(GroupePan("Sud", 12, 180.0, 20.0),),
            dc_m=12.0, ac_m=8.0, phases=1, longueur_chaine_forcee=4)
        clefs = [b.clef for b in blocs_du_schema(entree, concevoir(entree))]
        self.assertIn("fusibles", clefs)

    def test_pas_de_parafoudre_dc_sur_une_liaison_courte(self):
        entree = _hybride_batterie()          # liaison DC de 8 m
        clefs = [b.clef for b in blocs_du_schema(entree, concevoir(entree))]
        self.assertNotIn("parafoudre_dc", clefs)

    def test_la_branche_batterie_apparait_avec_le_stockage(self):
        avec = [b.clef for b in blocs_du_schema(
            _hybride_batterie(), concevoir(_hybride_batterie()))]
        sans = [b.clef for b in blocs_du_schema(
            _mono_reseau(), concevoir(_mono_reseau()))]
        self.assertIn("batterie", avec)
        self.assertNotIn("batterie", sans)

    def test_huit_panneaux_dessinent_UNE_chaine_et_UN_depart_dc(self):
        """RÈGLE FONDATEUR 24/08/2026 — le schéma suit la chaîne unique.

        Le dessin annonçait « 2 × 4 modules », un coffret à 2 chaînes et DEUX
        amorces MPPT. Avec la chaîne unique : un seul départ DC (une paire
        descendante), donc deux conducteurs au câble W1 — le courant de chaîne,
        lui, ne change pas (les modules sont en SÉRIE), c'est le courant du
        départ commun qui n'additionne plus deux chaînes.
        """
        entree = _mono_reseau()
        resultat = concevoir(entree)
        textes = _textes(rendre_schema(entree, resultat))
        self.assertIn("MPPT 1 · 1 chaîne(s)", textes)
        self.assertNotIn("MPPT 2 · 1 chaîne(s)", textes)
        sous_titres = {b.clef: b.sous_titre
                       for b in blocs_du_schema(entree, resultat)}
        self.assertIn("1 × 8 modules", sous_titres["champ"])
        self.assertIn("1 chaîne(s)", sous_titres["coffret_dc"])
        dc = [c for c in resultat.cables if c.repere == "W1"][0]
        self.assertEqual(dc.nb_conducteurs, 2)

    def test_les_amorces_mppt_annoncent_leurs_chaines(self):
        entree = _triphase_deux_pans()
        textes = _textes(rendre_schema(entree, concevoir(entree)))
        self.assertIn("MPPT 1 · 1 chaîne(s)", textes)
        self.assertIn("MPPT 2 · 1 chaîne(s)", textes)

    def test_deux_onduleurs_l_amorce_dit_onduleur_et_entree_jamais_le_numero_global(self):
        """Lot 50 — 2 onduleurs × 2 entrées (``n_mppt`` 4, 2 par exemplaire), chaînes sur les entrées
        GLOBALES 3 et 4 : l'étiquette dit « Ond. 2 · MPPT 1 », jamais « MPPT 3 » que personne n'a saisi."""
        from dataclasses import replace

        base = _triphase_deux_pans()
        entree = replace(base, onduleur=replace(base.onduleur, n_mppt=4, mppt_par_onduleur=2))
        resultat = concevoir(entree)
        resultat = replace(resultat, chaines=tuple(replace(c, mppt=3 + i) for i, c in enumerate(resultat.chaines)))
        textes = _textes(rendre_schema(entree, resultat))
        self.assertIn("Ond. 2 · MPPT 1 · 1 chaîne(s)", textes)
        self.assertIn("Ond. 2 · MPPT 2 · 1 chaîne(s)", textes)
        self.assertEqual([t for t in textes if re.search(r"MPPT [34]\b", t)], [])

    def test_variante_mono_et_tri_sur_les_conducteurs(self):
        mono = _textes(rendre_schema(_mono_reseau(),
                                     concevoir(_mono_reseau())))
        tri = _textes(rendre_schema(_triphase_deux_pans(),
                                    concevoir(_triphase_deux_pans())))
        self.assertIn("P + N + T · 230 V", mono)
        self.assertIn("3P + N + T · 400 V", tri)
        self.assertTrue(any("monophasé" in t for t in mono))
        self.assertTrue(any("triphasé" in t for t in tri))

    def test_la_batterie_pend_en_branche_hors_de_la_chaine_serie(self):
        """Dessinée EN SÉRIE, elle laisserait croire que l'énergie la traverse."""
        from core.electrique.schema import (_BLOC_H, _format_planche,
                                            _positions)
        entree = _hybride_batterie()
        blocs = blocs_du_schema(entree, concevoir(entree))
        largeur = _format_planche(len(blocs))[0]
        places = _positions(blocs, largeur)
        batterie = next(p for p in places if p[0].clef == "batterie")
        onduleur = next(p for p in places if p[0].clef == "onduleur")
        self.assertTrue(batterie[4], "la batterie doit être une branche")
        self.assertFalse(onduleur[4])
        self.assertGreater(batterie[2], onduleur[2] + _BLOC_H)
        # Décalée de l'aplomb de l'onduleur : c'est par là que le serpentin
        # redescend vers la rangée suivante.
        self.assertNotEqual(batterie[1], onduleur[1])
        # « ⇄ » : le courant batterie va dans LES DEUX sens (charge et
        # décharge) — la pointe dessinée, elle, ne peut en montrer qu'un.
        self.assertIn("branche DC ⇄",
                      _textes(rendre_schema(entree, concevoir(entree))))

    def test_un_organe_dc_hors_chaine_est_dessine_apres_le_sectionneur(self):
        """ACAL1551 — une protection côté continu RETENUE que la chaîne ne
        dessine pas (décision société : la coupure d'urgence DC) a son bloc."""
        import dataclasses

        from core.electrique.types import COTE_DC, Protection

        entree = _mono_reseau()
        resultat = concevoir(entree)
        soc = Protection(repere="SOC1", designation="Coupure d'urgence DC",
                         calibre="", quantite=1, cote=COTE_DC,
                         regle_source="décision société — exigé par le dossier")
        avec = dataclasses.replace(resultat,
                                   protections=resultat.protections + (soc,))
        blocs = blocs_du_schema(entree, avec)
        clefs = [b.clef for b in blocs]
        self.assertEqual(clefs.index("organe_dc"),
                         clefs.index("sectionneur_dc") + 1)
        organe = blocs[clefs.index("organe_dc")]
        self.assertEqual((organe.titre, organe.sous_titre, organe.repere),
                         ("Coupure d'urgence DC", "décision société", "SOC1"))
        self.assertIn('data-repere="SOC1"', rendre_schema(entree, avec))
        # Sans organe hors chaîne : la chaîne d'avant, bloc pour bloc.
        self.assertNotIn("organe_dc", [b.clef for b in blocs_du_schema(
            entree, resultat)])

    def test_la_barrette_de_terre_est_unique(self):
        entree = _mono_reseau()
        textes = _textes(rendre_schema(entree, concevoir(entree)))
        barrettes = [t for t in textes if t.startswith("Barrette de terre")]
        self.assertEqual(len(barrettes), 1)
        self.assertIn("liaison équipotentielle", barrettes[0])


class AucunTraitNeTraverseUnOrgane(unittest.TestCase):
    """Sur un schéma, un trait qui coupe une boîte se lit comme une LIAISON.

    Ce test est le garde-fou de toute évolution de mise en page : il rejoue la
    géométrie réelle du rendu et refuse qu'un segment (liaison série, descente
    de terre, raccordement de branche) traverse l'intérieur d'un organe.
    """

    SEGMENT = re.compile(
        r'<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"')
    #: Tolérance : un trait a le droit d'ARRIVER sur le bord d'une boîte.
    BORD = 3.0

    def _boites(self, entree, resultat):
        from core.electrique.schema import (_BLOC_H, _BLOC_L, _format_planche,
                                            _positions)
        blocs = blocs_du_schema(entree, resultat)
        largeur = _format_planche(len(blocs))[0]
        return [(place[0].clef, place[1], place[2],
                 place[1] + _BLOC_L, place[2] + _BLOC_H)
                for place in _positions(blocs, largeur)]

    def test_les_traits_contournent_les_organes(self):
        cas = (("mono", _mono_reseau()), ("tri", _triphase_deux_pans()),
               ("hybride", _hybride_batterie()))
        for nom, entree in cas:
            resultat = concevoir(entree)
            svg = rendre_schema(entree, resultat)
            boites = self._boites(entree, resultat)
            for x1, y1, x2, y2 in self.SEGMENT.findall(svg):
                x1, y1, x2, y2 = float(x1), float(y1), float(x2), float(y2)
                for clef, bx1, by1, bx2, by2 in boites:
                    bx1, by1 = bx1 + self.BORD, by1 + self.BORD
                    bx2, by2 = bx2 - self.BORD, by2 - self.BORD
                    if x1 == x2:
                        traverse = (bx1 < x1 < bx2 and min(y1, y2) < by2
                                    and max(y1, y2) > by1)
                    elif y1 == y2:
                        traverse = (by1 < y1 < by2 and min(x1, x2) < bx2
                                    and max(x1, x2) > bx1)
                    else:
                        traverse = False
                    self.assertFalse(
                        traverse,
                        "%s : un trait traverse l'organe « %s »" % (nom, clef))

    def test_aucun_organe_n_en_recouvre_un_autre(self):
        for entree in (_mono_reseau(), _triphase_deux_pans(),
                       _hybride_batterie()):
            boites = self._boites(entree, concevoir(entree))
            for index, a in enumerate(boites):
                for b in boites[index + 1:]:
                    recouvre = (a[1] < b[3] and b[1] < a[3]
                                and a[2] < b[4] and b[2] < a[4])
                    self.assertFalse(recouvre,
                                     "« %s » recouvre « %s »" % (a[0], b[0]))


class ToutePointeDisposeDeSonDegagement(unittest.TestCase):
    """PVSLD — la flèche onduleur → batterie était ÉCRASÉE par son équerre.

    ``_BRANCHE_DY`` valait 96 en dur : l'équerre tombait 94 px sous le haut de
    l'onduleur, la boîte batterie 96 px — soit 2 px pour loger une pointe de 9.
    La pointe ÉTAIT bien émise ; elle était simplement tracée sous l'équerre,
    donc invisible, pendant que le libellé « branche DC », posé au-dessus de
    cette équerre, flottait au niveau de la gouttière de terre POINTILLÉE, qui
    récupérait la lecture. Aucun test ne pouvait le voir : le texte était
    présent, aucun trait ne traversait d'organe, le SVG restait bien formé.

    Le verrou est donc un INVARIANT, pas une coordonnée : devant CHAQUE pointe
    du rendu, le couloir « hauteur de pointe + marge » doit être libre de tout
    trait qui la barre et de toute boîte. Reposer les anciennes constantes le
    fait échouer.
    """

    POINTE = re.compile(r'<polygon points="([^"]+)"')
    SEGMENT = re.compile(
        r'<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"')
    #: Marge exigée EN AMONT de la base de la pointe, en plus de sa hauteur.
    MARGE = 6.0
    #: Deux coordonnées SVG écrites au dixième sont égales en deçà de ça.
    EPS = 0.01

    def _cas(self):
        return (("mono", _mono_reseau()), ("tri", _triphase_deux_pans()),
                ("hybride", _hybride_batterie()),
                ("simple", _une_seule_chaine()))

    def _boites(self, entree, resultat):
        from core.electrique.schema import (_BLOC_H, _BLOC_L, _format_planche,
                                            _positions)
        blocs = blocs_du_schema(entree, resultat)
        largeur = _format_planche(len(blocs))[0]
        return [(place[0].clef, place[1], place[2],
                 place[1] + _BLOC_L, place[2] + _BLOC_H)
                for place in _positions(blocs, largeur)]

    def _couloirs(self, svg):
        """Le rectangle à garder LIBRE devant chaque pointe RÉELLEMENT émise."""
        couloirs = []
        for points in self.POINTE.findall(svg):
            sommets = tuple(tuple(float(v) for v in couple.split(","))
                            for couple in points.split())
            self.assertEqual(len(sommets), 3, points)
            couloirs.append(self._couloir(sommets))
        return couloirs

    def _couloir(self, sommets):
        """``(axe, x1, y1, x2, y2)`` — la boîte du triangle ÉTIRÉE vers l'amont.

        La base est la paire de sommets alignés ; le sommet restant est la
        POINTE, et « l'amont » est le côté opposé à elle — celui d'où arrive le
        conducteur, et le seul qui doive rester dégagé (la pointe TOUCHE par
        construction la boîte qu'elle vise).
        """
        xs = [s[0] for s in sommets]
        ys = [s[1] for s in sommets]
        for index, sommet in enumerate(sommets):
            base = sommets[:index] + sommets[index + 1:]
            if abs(base[0][0] - base[1][0]) < self.EPS:       # base verticale
                amont = -self.MARGE if sommet[0] > base[0][0] else self.MARGE
                return ("horizontal", min(xs) + min(0.0, amont), min(ys),
                        max(xs) + max(0.0, amont), max(ys))
            if abs(base[0][1] - base[1][1]) < self.EPS:       # base horizontale
                amont = -self.MARGE if sommet[1] > base[0][1] else self.MARGE
                return ("vertical", min(xs), min(ys) + min(0.0, amont),
                        max(xs), max(ys) + max(0.0, amont))
        self.fail("pointe dégénérée : %r" % (sommets,))

    def test_aucune_pointe_du_schema_n_est_recouverte(self):
        """Le vrai garde-fou : il rejoue la géométrie de TOUS les dossiers."""
        for nom, entree in self._cas():
            resultat = concevoir(entree)
            svg = rendre_schema(entree, resultat)
            couloirs = self._couloirs(svg)
            self.assertTrue(couloirs, "%s : aucune pointe dans le rendu" % nom)
            boites = self._boites(entree, resultat)
            segments = [tuple(float(v) for v in quadruplet)
                        for quadruplet in self.SEGMENT.findall(svg)]
            for axe, cx1, cy1, cx2, cy2 in couloirs:
                for x1, y1, x2, y2 in segments:
                    # Un trait PARALLÈLE au couloir est le fût de la flèche (ou
                    # longe la branche) : il ne la cache pas. C'est le trait en
                    # TRAVERS — l'équerre — qui l'écrase.
                    if axe == "vertical" and abs(x1 - x2) < self.EPS:
                        continue
                    if axe == "horizontal" and abs(y1 - y2) < self.EPS:
                        continue
                    self.assertFalse(
                        (min(x1, x2) < cx2 and cx1 < max(x1, x2)
                         and min(y1, y2) < cy2 and cy1 < max(y1, y2)),
                        "%s : le trait (%s,%s)-(%s,%s) barre une pointe"
                        % (nom, x1, y1, x2, y2))
                for clef, bx1, by1, bx2, by2 in boites:
                    self.assertFalse(
                        (bx1 < cx2 and cx1 < bx2 and by1 < cy2 and cy1 < by2),
                        "%s : l'organe « %s » recouvre une pointe"
                        % (nom, clef))

    def test_la_branche_batterie_garde_le_degagement_de_reference(self):
        """L'ancien réglage (``_BRANCHE_DY`` = 96) ne laissait que 2 px."""
        from core.electrique.schema import (_BLOC_H, _BRANCHE_DY,
                                            _BRANCHE_EQUERRE_DY,
                                            _DEGAGEMENT_POINTE, _POINTE_H,
                                            _format_planche, _positions)
        degagement = _BRANCHE_DY - _BLOC_H - _BRANCHE_EQUERRE_DY
        self.assertGreaterEqual(
            degagement, _POINTE_H + self.MARGE,
            "il reste %s px entre l'équerre et la batterie pour une pointe "
            "de %s px" % (degagement, _POINTE_H))
        self.assertGreaterEqual(degagement, _DEGAGEMENT_POINTE)
        # Et sur la géométrie RÉELLE du dossier hybride, pas sur les seules
        # constantes : une position calculée autrement le dirait aussi.
        entree = _hybride_batterie()
        blocs = blocs_du_schema(entree, concevoir(entree))
        places = _positions(blocs, _format_planche(len(blocs))[0])
        batterie = next(p for p in places if p[0].clef == "batterie")
        onduleur = next(p for p in places if p[0].clef == "onduleur")
        equerre = onduleur[2] + _BLOC_H + _BRANCHE_EQUERRE_DY
        self.assertGreaterEqual(batterie[2] - equerre, _DEGAGEMENT_POINTE)

    def test_la_rangee_a_branche_loge_la_branche_entiere(self):
        """Descendre la branche SANS agrandir la rangée poserait la batterie
        sur l'organe de la rangée suivante."""
        from core.electrique.schema import (_BLOC_H, _BRANCHE_DY,
                                            _RANGEE_H_AVEC_BRANCHE)
        self.assertGreater(_RANGEE_H_AVEC_BRANCHE, _BRANCHE_DY + _BLOC_H)

    def test_le_libelle_de_branche_ne_flotte_plus_sur_la_terre(self):
        """Il doit se rattacher à l'équerre DC, pas à la gouttière pointillée.

        Posé à ``equerre − 5``, il tombait entre la ligne de terre et l'équerre,
        et l'œil le donnait à la ligne de terre. Il est maintenant SOUS
        l'équerre, du côté de la batterie qu'il nomme.
        """
        from core.electrique.schema import (_BLOC_H, _BRANCHE_EQUERRE_DY,
                                            _GOUTTIERE_DY, _format_planche,
                                            _positions)
        entree = _hybride_batterie()
        resultat = concevoir(entree)
        blocs = blocs_du_schema(entree, resultat)
        places = _positions(blocs, _format_planche(len(blocs))[0])
        onduleur = next(p for p in places if p[0].clef == "onduleur")
        batterie = next(p for p in places if p[0].clef == "batterie")
        equerre = onduleur[2] + _BLOC_H + _BRANCHE_EQUERRE_DY
        terre = onduleur[2] + _BLOC_H + _GOUTTIERE_DY
        espace = "{http://www.w3.org/2000/svg}"
        racine = ET.fromstring(rendre_schema(entree, resultat))
        libelles = [noeud for noeud in racine.iter(espace + "text")
                    if (noeud.text or "").startswith("branche DC")]
        self.assertEqual(len(libelles), 1)
        y = float(libelles[0].get("y"))
        self.assertGreater(
            y, equerre,
            "le libellé est repassé au-dessus de l'équerre, donc dans la "
            "bande de la gouttière de terre")
        self.assertLess(y, batterie[2])
        # Et il est franchement plus près de son équerre que de la terre.
        self.assertLess(abs(y - equerre), abs(y - terre))

    def _points_dessines(self, racine, espace):
        """Tous les points RÉELLEMENT posés sur la planche."""
        points = []
        for noeud in racine.iter():
            balise = noeud.tag.replace(espace, "")
            if balise == "rect":
                x, y = float(noeud.get("x")), float(noeud.get("y"))
                points.append((x, y))
                points.append((x + float(noeud.get("width")),
                               y + float(noeud.get("height"))))
            elif balise == "line":
                points.append((float(noeud.get("x1")), float(noeud.get("y1"))))
                points.append((float(noeud.get("x2")), float(noeud.get("y2"))))
            elif balise == "polygon":
                for couple in noeud.get("points").split():
                    x, y = couple.split(",")
                    points.append((float(x), float(y)))
            elif balise == "text":
                points.append((float(noeud.get("x")), float(noeud.get("y"))))
        return points

    def test_le_dessin_tient_dans_la_planche(self):
        """Agrandir la rangée à branche ne doit rien pousser hors du cadre."""
        espace = "{http://www.w3.org/2000/svg}"
        for nom, entree in self._cas():
            racine = ET.fromstring(rendre_schema(entree, concevoir(entree)))
            largeur, hauteur = [float(v)
                                for v in racine.get("viewBox").split()[2:]]
            for x, y in self._points_dessines(racine, espace):
                self.assertTrue(0.0 <= x <= largeur,
                                "%s : x=%s hors planche" % (nom, x))
                self.assertTrue(0.0 <= y <= hauteur,
                                "%s : y=%s hors planche" % (nom, y))


class LesEtiquettesMpptNeMordentAucunOrgane(unittest.TestCase):
    """PV85 — les amorces MPPT s'écrivaient PAR-DESSUS le disjoncteur AC.

    Sur une rangée parcourue de droite à gauche, l'organe qui suit l'onduleur
    est dessiné à sa GAUCHE : c'est exactement la place où les étiquettes
    étaient ancrées. Le test rejoue la géométrie réelle du rendu et refuse
    qu'une étiquette recouvre une boîte — et refuse aussi qu'une entrée sans
    chaîne soit annoncée.
    """

    #: Même estimation de largeur que le halo du rendu (font-size 8).
    LARGEUR_CAR = 8.0 * 0.58

    def _etiquettes(self, svg):
        racine = ET.fromstring(svg)
        espace = "{http://www.w3.org/2000/svg}"
        return [(float(noeud.get("x")), float(noeud.get("y")),
                 noeud.text or "")
                for noeud in racine.iter(espace + "text")
                if (noeud.text or "").startswith("MPPT")]

    def _boites(self, entree, resultat):
        from core.electrique.schema import (_BLOC_H, _BLOC_L, _format_planche,
                                            _positions)
        blocs = blocs_du_schema(entree, resultat)
        largeur = _format_planche(len(blocs))[0]
        return [(place[0].clef, place[1], place[2],
                 place[1] + _BLOC_L, place[2] + _BLOC_H)
                for place in _positions(blocs, largeur)]

    def _cas(self):
        return (("mono", _mono_reseau()), ("tri", _triphase_deux_pans()),
                ("hybride", _hybride_batterie()), ("simple", _une_seule_chaine()))

    def test_aucune_etiquette_ne_recouvre_une_boite(self):
        for nom, entree in self._cas():
            resultat = concevoir(entree)
            etiquettes = self._etiquettes(rendre_schema(entree, resultat))
            self.assertTrue(etiquettes, "%s : aucune étiquette MPPT" % nom)
            for x, y, texte in etiquettes:
                x2 = x + len(texte) * self.LARGEUR_CAR
                haut, bas = y - 8.0, y + 2.0
                for clef, bx1, by1, bx2, by2 in self._boites(entree, resultat):
                    recouvre = (x < bx2 and bx1 < x2
                                and haut < by2 and by1 < bas)
                    self.assertFalse(
                        recouvre,
                        "%s : « %s » recouvre l'organe « %s »"
                        % (nom, texte, clef))

    def test_les_etiquettes_sont_au_dessus_du_bloc_onduleur(self):
        """Au-dessus, jamais à gauche : à gauche il n'y a que 34 px."""
        for nom, entree in self._cas():
            resultat = concevoir(entree)
            boites = dict((b[0], b) for b in self._boites(entree, resultat))
            _clef, ond_x, ond_y, _x2, _y2 = boites["onduleur"]
            for x, y, texte in self._etiquettes(
                    rendre_schema(entree, resultat)):
                self.assertGreaterEqual(x, ond_x, "%s : %s" % (nom, texte))
                self.assertLess(y, ond_y, "%s : %s" % (nom, texte))

    def test_une_entree_sans_chaine_n_est_jamais_annoncee(self):
        """« MPPT 2 · 0 chaîne(s) » décrivait une amorce qui n'existe pas."""
        for nom, entree in self._cas():
            svg = rendre_schema(entree, concevoir(entree))
            self.assertNotIn("0 chaîne(s)", svg, nom)
        # Le cas qui produisait le défaut : 1 chaîne, 2 entrées MPPT.
        entree = _une_seule_chaine()
        resultat = concevoir(entree)
        self.assertEqual(resultat.nb_chaines, 1)
        self.assertEqual(entree.onduleur.n_mppt, 2)
        textes = _textes(rendre_schema(entree, resultat))
        self.assertIn("MPPT 1 · 1 chaîne(s)", textes)
        self.assertFalse([t for t in textes if t.startswith("MPPT 2")])
        # Le nombre d'entrées de l'appareil reste lisible sous son titre.
        self.assertTrue(any("2 entrée(s) MPPT" in t for t in textes))


class LeTableauEstLaListeDesProtections(unittest.TestCase):
    """Le verrou : tableau == protections[] + cables[], pour les 3 dossiers."""

    def _cas(self):
        return (_mono_reseau(), _triphase_deux_pans(), _hybride_batterie())

    def test_le_tableau_reprend_chaque_protection_et_chaque_cable(self):
        for entree in self._cas():
            resultat = concevoir(entree)
            lignes = lignes_tableau(resultat)
            self.assertEqual(len(lignes),
                             len(resultat.protections) + len(resultat.cables))
            for index, protection in enumerate(resultat.protections):
                self.assertEqual(lignes[index][0], protection.repere)
                self.assertEqual(lignes[index][1], protection.designation)
                self.assertEqual(lignes[index][2], protection.calibre)
                self.assertEqual(lignes[index][3],
                                 "%d u" % protection.quantite)
            decalage = len(resultat.protections)
            for index, cable in enumerate(resultat.cables):
                self.assertEqual(lignes[decalage + index][0], cable.repere)

    def test_chaque_repere_du_tableau_est_dessine(self):
        for entree in self._cas():
            resultat = concevoir(entree)
            textes = _textes(rendre_schema(entree, resultat))
            for protection in resultat.protections:
                self.assertIn(protection.repere, textes,
                              "repère absent du schéma : %s"
                              % protection.repere)
            for cable in resultat.cables:
                self.assertIn(cable.repere, textes)

    def test_une_longueur_inconnue_se_dit_a_mesurer(self):
        entree = dataclasses.replace(_mono_reseau(), dc_m=0.0, ac_m=0.0)
        resultat = concevoir(entree)
        self.assertTrue(resultat.cables)
        quantites = [ligne[3] for ligne in lignes_tableau(resultat)]
        self.assertEqual(quantites[-len(resultat.cables):],
                         ["à mesurer à la visite"] * len(resultat.cables))
        self.assertNotIn("0,0 m", _textes(rendre_schema(entree, resultat)))

    def test_le_parafoudre_dc_sans_longueur_est_note_a_confirmer(self):
        texte = ("parafoudre DC : à confirmer à la visite — longueur de la "
                 "liaison DC non relevée")
        for dc_m, attendu in ((0.0, 1), (9.0, 0), (30.0, 0)):
            entree = dataclasses.replace(_mono_reseau(), dc_m=dc_m)
            resultat = concevoir(entree)
            for standard in (False, True):
                with self.subTest(dc_m=dc_m, standard=standard):
                    svg = rendre_schema(entree, resultat, standard=standard)
                    self.assertEqual(_textes(svg).count(texte), attendu)
                    self.assertEqual(svg.count("data-note="), attendu)
                    self.assertEqual(
                        svg.count("<g data-cable="),
                        0 if standard else len(resultat.cables))

    def test_le_tableau_a_ses_entetes(self):
        entree = _mono_reseau()
        textes = _textes(rendre_schema(entree, concevoir(entree)))
        for entete in ("Repère", "Désignation", "Calibre / section", "Qté"):
            self.assertIn(entete, textes)
        self.assertIn("Nomenclature des équipements", textes)

    def test_sans_norme_la_nomenclature_liste_panneaux_onduleur_et_coffret(self):
        """ACAL1713 c2 — sans norme, les protections sont retirées du DESSIN.
        La nomenclature liste quand même panneaux, onduleur, coffret et
        protections, chacun avec sa quantité, et les protections avec leur
        repère : ce sont ceux du noyau (``concevoir``), jamais un second
        calcul. Aucun calibre n'est écrit ; une ligne dit qu'ils restent à
        calculer, et pourquoi."""
        import dataclasses

        from core.electrique.schema import NOTE_SANS_NORME
        entree = _mono_reseau()
        noyau = concevoir(entree)
        resultat = dataclasses.replace(noyau, protections=())
        svg = rendre_schema(entree, resultat, standard=True,
                            protections_sans_norme=noyau.protections)
        racine = ET.fromstring(svg)
        lignes = [[(t.text or "") for t in g.iter(
            "{http://www.w3.org/2000/svg}text")]
            for g in racine.iter("{http://www.w3.org/2000/svg}g")
            if "data-equipement" in g.attrib]
        attendues = [["Modules 550 Wc", "8 u"], ["Onduleur", "1 u"]]
        attendues += [[p.repere, p.designation, "%d u" % p.quantite]
                      for p in noyau.protections]
        attendues += [["Barrette de terre", "1 u"], [NOTE_SANS_NORME]]
        # Le coffret est ARM1 (sa quantité vient du noyau) : plus de ligne
        # « Coffret DC » sans quantité.
        self.assertEqual([ligne[:1] + ligne[-1:] if len(ligne) > 2 else ligne
                          for ligne in lignes],
                         [ligne[:1] + ligne[-1:] if len(ligne) > 2 else ligne
                          for ligne in attendues])
        self.assertIn("ARM1", [ligne[0] for ligne in lignes])
        self.assertIn("à calculer", NOTE_SANS_NORME)
        self.assertIn("aucune norme", NOTE_SANS_NORME)
        from core.electrique.schema import (NOTE_BATTERIE_SANS_NORME,
                                            _TABLEAU_L, _largeur_titre)
        for note in (NOTE_SANS_NORME, NOTE_BATTERIE_SANS_NORME):
            # Mesurée en gras (majorant) : la note tient dans le tableau.
            self.assertLessEqual(_largeur_titre(note, 8), _TABLEAU_L - 16)
        for protection in noyau.protections:
            self.assertNotIn(protection.calibre, svg)
        # Une ligne de quantité n'est jamais vide.
        for ligne in lignes[:-1]:
            self.assertRegex(ligne[-1], r"^\d+ u$")
        # Sans les protections du noyau, la planche d'avant (aucun appelant
        # ne change d'un octet).
        avant = rendre_schema(entree, resultat, standard=True)
        self.assertIn(">Coffret DC<", avant.split("Nomenclature")[1])
        self.assertNotIn("data-repere", svg.split("Nomenclature")[1])
        # Avec norme, le tableau reste la liste des protections et des câbles.
        avec = concevoir(entree)
        self.assertNotIn("data-equipement", rendre_schema(entree, avec))
        self.assertEqual(lignes_tableau(avec),
                         lignes_tableau(avec, entree=entree,
                                        protections_sans_norme=avec.protections))

    def test_sans_norme_la_batterie_dit_a_calculer_et_pourquoi(self):
        """ACAL1713 c2 — jumeau hybride : le nombre de batteries n'est pas
        connu du schéma ; la quantité dit « à calculer » et une ligne dit
        pourquoi, jamais une case vide ni un nombre inventé."""
        import dataclasses

        from core.electrique.schema import NOTE_BATTERIE_SANS_NORME
        entree = _hybride_batterie()
        noyau = concevoir(entree)
        lignes = lignes_tableau(dataclasses.replace(noyau, protections=()),
                                standard=True, entree=entree,
                                protections_sans_norme=noyau.protections)
        par_designation = {ligne[1]: ligne for ligne in lignes}
        self.assertEqual(par_designation["Batterie"][3], "à calculer")
        self.assertIn(NOTE_BATTERIE_SANS_NORME, par_designation)
        self.assertNotIn("Coffret DC", par_designation)
        self.assertEqual(par_designation[noyau.protections[0].designation][0],
                         noyau.protections[0].repere)


class LesTextesTiennentDansLeursBoites(unittest.TestCase):
    """Le SVG ne coupe pas un texte trop long : il le laisse déborder.

    Un détail d'organe qui dépasse sa boîte va se poser sur le voisin — défaut
    invisible à tout test qui se contente de chercher une sous-chaîne.
    """

    def test_l62a_g2_02_une_designation_qui_tient_reste_entiere(self):
        """L62A-G2-02 — « Onduleur hybride Deye 10kW Monophasé » tient dans
        la colonne Désignation d'une planche sans norme (de « Désignation » à
        « Qté ») et dans la valeur du cartouche : il est écrit ENTIER. Le mot
        qui distingue mono et triphasé ne saute plus."""
        import dataclasses
        nom = "Onduleur hybride Deye 10kW Monophasé"
        entree = _mono_reseau()
        entree = dataclasses.replace(entree, onduleur=dataclasses.replace(
            entree.onduleur, designation=nom))
        resultat = dataclasses.replace(concevoir(entree), protections=())
        textes = _textes(rendre_schema(entree, resultat, standard=True))
        # Une fois dans la nomenclature, une fois dans le cartouche.
        self.assertGreaterEqual(textes.count(nom), 2, textes)
        self.assertFalse([t for t in textes if t.startswith("Onduleur hybride")
                          and t.endswith("…")])

    def test_p102_12_trop_long_se_replie_a_un_mot_entier_mesure(self):
        """P102-12 — un texte plus large que sa colonne passe à la ligne, à la
        fin d'un mot, chaque ligne tenant dans la largeur mesurée ; rien n'est
        perdu et une valeur garde son unité sur sa ligne."""
        from core.electrique.schema import _largeur_titre, _replier
        for texte, largeur in (
                ("Liaison équipotentielle des masses (structure, cadres modules)", 120.0),
                ("1000 V DC, In 20 kA, Up ≤ 4 kV", 78.0)):
            lignes = _replier(texte, largeur, 8.0)
            self.assertGreater(len(lignes), 1)
            self.assertEqual(" ".join(lignes), texte)
            for ligne in lignes:
                self.assertLessEqual(_largeur_titre(ligne, 8.0), largeur, ligne)
        self.assertEqual(lignes, ("1000 V DC, In 20 kA,", "Up ≤ 4 kV"))
        self.assertEqual(_replier("Onduleur", 120.0, 8.0), ("Onduleur",))
        self.assertEqual("".join(_replier("A" * 60, 78.0, 8.0)), "A" * 60)

    def test_p102_12_la_planche_ne_porte_aucune_ellipse(self):
        """P102-12 — « Parafoudre DC Type 2 (coffret de… » ne nomme plus
        l'organe, « Up ≤ 4… » n'a plus d'unité : blocs, nomenclature et
        cartouche portent leurs textes ENTIERS, et le tableau agrandi s'arrête
        avant le cartouche."""
        long = "Onduleur hybride triphasé de référence très longue 10 kW Monophasé, version export"
        entrees = [_mono_reseau(), _triphase_deux_pans(), _hybride_batterie()]
        entrees.append(dataclasses.replace(entrees[2], batterie_designation=long, onduleur=dataclasses.replace(
            entrees[2].onduleur, designation=long)))
        for entree in entrees:
            resultat = concevoir(entree)
            for standard in (False, True):
                svg = rendre_schema(entree, resultat, standard=standard, cartouche={"client": long})
                self.assertEqual([t for t in _textes(svg) if "…" in t], [])
                racine = ET.fromstring(svg)
                groupes = [" ".join(noeud.itertext()) for noeud in racine
                           if noeud.get("data-repere") is not None or noeud.get("data-cable") is not None]
                for ligne in lignes_tableau(resultat, standard=standard):
                    entier = " ".join(cellule for cellule in ligne if cellule)
                    self.assertIn(entier, groupes)
                blocs = {noeud.get("data-bloc"): " ".join(noeud.itertext()) for noeud in racine
                         if noeud.get("data-bloc")}
                for bloc in blocs_du_schema(entree, resultat, standard=standard):
                    for mot in bloc.sous_titre.split():
                        self.assertIn(mot, blocs[bloc.clef].split() + ["·"])
                cadres = [noeud for noeud in racine if noeud.get("fill") == "#ffffff" and noeud.get("stroke-width")]
                (haut, h), (cartouche, _) = [(float(c.get("y")), float(c.get("height"))) for c in cadres]
                self.assertLessEqual(haut + h, cartouche)

    def test_textes_entiers_faux_rend_l_ancien_dessin_a_l_octet(self):
        """Un document déjà signé garde le dessin d'avant P102-12 : sha256 du
        SVG rendu par ``fad68a2562~1``, une archive qui ne se refige pas. Le
        défaut reste la mise en page aux textes entiers."""
        long = "Onduleur hybride triphasé de référence très longue 10 kW Monophasé, version export"
        entree = _hybride_batterie()
        entree = dataclasses.replace(entree, batterie_designation=long, onduleur=dataclasses.replace(
            entree.onduleur, designation=long))
        resultat = concevoir(entree)
        for standard, reference in (
                (False, "b874185a0ed8bdd2173b45e0d3af6fb43564b68a8c7e2e7b7f83ba003f4ac242"),
                (True, "127639f4f47651b43d7fcc250bf81b16a1ae2138fa563be63d2bc714e34cfab2")):
            rendu = {"standard": standard, "cartouche": {"client": long}}
            ancien = rendre_schema(entree, resultat, textes_entiers=False, **rendu)
            self.assertEqual(hashlib.sha256(ancien.encode()).hexdigest(), reference)
            self.assertEqual(rendre_schema(entree, resultat, **rendu),
                             rendre_schema(entree, resultat, textes_entiers=True, **rendu))

    def test_p102_12_un_tableau_charge_se_resserre_avant_le_cartouche(self):
        """Des dizaines de lignes repliées resserrent l'interligne, elles ne
        passent pas sur le cartouche."""
        entree = _mono_reseau()
        resultat = concevoir(entree)
        resultat = dataclasses.replace(resultat, protections=resultat.protections + resultat.protections[:6] * 2)
        racine = ET.fromstring(rendre_schema(entree, resultat))
        cadres = [noeud for noeud in racine if noeud.get("fill") == "#ffffff" and noeud.get("stroke-width")]
        (haut, h), (cartouche, _) = [(float(c.get("y")), float(c.get("height"))) for c in cadres]
        self.assertLessEqual(haut + h, cartouche)

    def test_le_detail_se_repartit_sur_deux_lignes_au_plus(self):
        from core.electrique.schema import (_CARACTERES_SOUS_TITRE,
                                            _lignes_sous_titre)
        lignes = _lignes_sous_titre("8,0 kW · monophasé · 2 entrée(s) MPPT")
        self.assertEqual(lignes, ("8,0 kW · monophasé", "2 entrée(s) MPPT"))
        for ligne in lignes:
            self.assertLessEqual(len(ligne), _CARACTERES_SOUS_TITRE)

    def test_un_detail_court_reste_sur_une_ligne(self):
        from core.electrique.schema import _lignes_sous_titre
        self.assertEqual(_lignes_sous_titre("40 A / 230 V"), ("40 A / 230 V",))
        self.assertEqual(_lignes_sous_titre(""), ())

    def test_p102_12_un_detail_trop_long_reste_entier_dans_la_boite(self):
        """P102-12 — le détail se replie sur « · », puis les virgules, puis
        les espaces ; s'il ne tient toujours pas, le corps baisse comme celui
        du titre. Jamais une ellipse, jamais un segment perdu, et la dernière
        ligne reste dans la boîte même sous un titre de deux lignes."""
        from core.electrique.schema import (GEOMETRIE, _lignes_sous_titre,
                                            bloc_svg)
        self.assertEqual(_lignes_sous_titre("1000 V DC, In 20 kA, Up ≤ 4 kV"),
                         ("1000 V DC, In 20 kA,", "Up ≤ 4 kV"))
        details = ("1000 V DC, In 20 kA, Up ≤ 4 kV", "x" * 80,
                   "10,0 kW · triphasé · η 97,0 % · 2 entrée(s) MPPT · sortie secourue 10,0 kW",
                   "À confirmer\nréglages fixés par l'étude du distributeur\ntroisième segment")
        for titre in ("Onduleur", "Trina Vertex N TSM-NEG21C.20 700W"):
            for detail in details:
                noeuds = list(ET.fromstring(bloc_svg(0, 0, Bloc("onduleur", titre, detail))).iter("text"))
                lignes = [n for n in noeuds if n.get("font-weight") is None]
                ecrit = " ".join(n.text for n in lignes)
                self.assertEqual(ecrit.replace(" · ", " ").split(), detail.replace(" · ", " ").split())
                for noeud in lignes:
                    taille = float(noeud.get("font-size"))
                    self.assertLessEqual(len(noeud.text) * taille, 28 * 9.0 + 1e-6, noeud.text)
                    self.assertLess(float(noeud.get("y")) + 0.25 * taille, GEOMETRIE.bloc_h, noeud.text)

    def test_aucun_libelle_de_bloc_ne_deborde_a_l_ecran(self):
        from core.electrique.schema import (_CARACTERES_SOUS_TITRE,
                                            _CARACTERES_TITRE)
        limite = max(_CARACTERES_TITRE, _CARACTERES_SOUS_TITRE)
        espace = "{http://www.w3.org/2000/svg}"
        for entree in (_mono_reseau(), _triphase_deux_pans(),
                       _hybride_batterie()):
            svg = rendre_schema(entree, concevoir(entree))
            for noeud in ET.fromstring(svg).iter(espace + "text"):
                if noeud.get("text-anchor") != "middle":
                    continue          # textes du tableau / cartouche, alignés
                self.assertLessEqual(len(noeud.text or ""), limite,
                                     "libellé trop long : %r" % noeud.text)


class CartoucheEtSurcharges(unittest.TestCase):
    def test_le_cartouche_porte_les_mentions_attendues(self):
        entree = _mono_reseau()
        svg = rendre_schema(entree, concevoir(entree), cartouche={
            "client": "SARL Exemple", "reference": "DEV-2026-0042",
            "date": "14/08/2026", "indice": "B"})
        textes = _textes(svg)
        for attendu in ("Client", "Référence", "Puissance crête", "Date",
                        "Indice", "Schéma de principe",
                        "SARL Exemple", "DEV-2026-0042", "14/08/2026", "B",
                        "4,40 kWc"):
            self.assertIn(attendu, textes)
        # Aucune mention interne sur un document remis (R92-10) : ni ligne
        # « Moteur », ni version, ni « Brouillon ».
        self.assertNotIn("Moteur", textes)
        self.assertNotIn("v%s" % concevoir(entree).version_moteur, textes)
        self.assertNotIn("Brouillon", svg)

    def test_sans_cartouche_le_rendu_reste_valide(self):
        entree = _mono_reseau()
        textes = _textes(rendre_schema(entree, concevoir(entree)))
        self.assertIn("—", textes)          # champs non renseignés
        self.assertIn("A", textes)          # indice par défaut

    def test_une_position_forcee_est_honoree(self):
        entree = _mono_reseau()
        resultat = concevoir(entree)
        defaut = rendre_schema(entree, resultat)
        force = rendre_schema(entree, resultat,
                              positions={"onduleur": {"x": 500.0, "y": 600.0}})
        self.assertNotEqual(defaut, force)
        self.assertIn('x="500" y="600"', force)

    def test_une_clef_inconnue_dans_les_surcharges_est_ignoree(self):
        entree = _mono_reseau()
        resultat = concevoir(entree)
        self.assertEqual(
            rendre_schema(entree, resultat),
            rendre_schema(entree, resultat,
                          positions={"organe_inexistant": {"x": 1.0}}))

    def test_les_libelles_sont_en_francais(self):
        entree = _mono_reseau()
        textes = " ".join(_textes(rendre_schema(entree, concevoir(entree))))
        for attendu in ("Champ PV", "Coffret DC", "Sectionneur DC",
                        "Onduleur", "Disjoncteur AC", "Différentiel type A",
                        "Compteur de production", "TGBT", "Compteur ONEE",
                        "Schéma unifilaire"):
            self.assertIn(attendu, textes)


class UneCouleurParChaine(unittest.TestCase):
    """ACAL1337 — la liaison champ → organe suivant : un trait par chaîne de SA couleur,
    la légende les nomme ; le reste du schéma (côté réseau) garde la couleur neutre."""

    COULEURS = (("Chaîne 1", "rgb(36, 130, 214)"), ("Chaîne 2", "rgb(232, 125, 33)"),
                ("Chaîne 3", "rgb(46, 163, 89)"), ("Chaîne 4", "rgb(184, 64, 158)"))

    def _traits(self, svg):
        espace = "{http://www.w3.org/2000/svg}"
        return [n.attrib for n in ET.fromstring(svg).iter(espace + "line")]

    def test_chaque_chaine_a_sa_couleur_et_sa_ligne_de_legende(self):
        entree = _triphase_deux_pans()
        svg = rendre_schema(entree, concevoir(entree), couleurs_chaines=self.COULEURS)
        traits = self._traits(svg)
        for _libelle, couleur in self.COULEURS:
            # un trait de liaison + un échantillon de légende par chaîne
            self.assertEqual(sum(1 for t in traits if t["stroke"] == couleur), 2, couleur)
        self.assertIn("Chaîne 1", _textes(svg))
        self.assertIn("Chaîne 4", _textes(svg))
        # Noir et blanc : deux chaînes voisines ne se confondent pas (épaisseur, tirets).
        premiere, seconde = ([t for t in traits if t["stroke"] == c][0] for _l, c in self.COULEURS[:2])
        self.assertNotEqual((premiere["stroke-width"], premiere.get("stroke-dasharray")),
                            (seconde["stroke-width"], seconde.get("stroke-dasharray")))
        # Côté réseau : toujours le trait neutre.
        self.assertGreater(sum(1 for t in traits if t["stroke"] == "#1f3a5f"), 5)

    def test_quatre_puis_six_chaines_restent_distinctes_en_noir_et_blanc(self):
        entree = _triphase_deux_pans()
        resultat = concevoir(entree)
        plus = (("Chaîne 5", "rgb(1, 2, 3)"), ("Chaîne 6", "rgb(4, 5, 6)"))
        for nombre in (4, 6):
            couleurs = (self.COULEURS + plus)[:nombre]
            traits = self._traits(rendre_schema(entree, resultat, couleurs_chaines=couleurs))
            styles = []
            for _libelle, couleur in couleurs:
                t = [x for x in traits if x["stroke"] == couleur][0]
                styles.append((t["stroke-width"], t.get("stroke-dasharray")))
            self.assertEqual(len(set(styles)), nombre, styles)

    def test_sans_couleur_la_planche_d_avant_octet_pour_octet(self):
        entree = _mono_reseau()
        resultat = concevoir(entree)
        self.assertEqual(rendre_schema(entree, resultat),
                         rendre_schema(entree, resultat, couleurs_chaines=()))
        self.assertNotIn("Chaîne 1", _textes(rendre_schema(entree, resultat)))


# ═══════════════════════════════════════ SCHEL-B1 — le document « schéma électrique »
def _contrat_schema_electrique():
    import json
    import os
    chemin = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
        os.path.abspath(__file__)))), "apps", "ventes", "contract_samples",
        "schema_electrique.json")
    with open(chemin, encoding="utf-8") as fichier:
        return json.load(fichier)


def _formes(valeur):
    """La FORME d'une valeur JSON : les clés imbriquées, sans les valeurs."""
    if isinstance(valeur, dict):
        return {cle: _formes(v) for cle, v in valeur.items()}
    if isinstance(valeur, list):
        return [_formes(valeur[0])] if valeur else []
    return None


class LeDocumentSchemaElectrique(unittest.TestCase):
    """SCHEL-B1 — toutes les clés toujours présentes, rien d'inventé, aucun montant."""

    QUATRE_CHAINES = ({"numero": 1, "nb_panneaux": 12, "onduleur": 1, "entree": 1},
                      {"numero": 2, "nb_panneaux": 12, "onduleur": 1, "entree": 1},
                      {"numero": 3, "nb_panneaux": 12, "onduleur": 1, "entree": 2},
                      {"numero": 4, "nb_panneaux": 12, "onduleur": 1, "entree": 2})

    def _doc(self, entree=None, **kwargs):
        from core.electrique.schema_electrique import document_schema_electrique
        entree = entree or _hybride_batterie()
        return document_schema_electrique(entree, concevoir(entree), **kwargs)

    def test_les_cles_sont_celles_du_contrat_dans_tous_les_exemples(self):
        from core.electrique.schema_electrique import CLES_DOCUMENT
        contrat = _contrat_schema_electrique()
        for nom in ("exemple", "exemple_standard", "exemple_champ_sans_repartition"):
            for doc in contrat[nom]["schema_electrique"]["options"].values():
                if doc is not None:
                    self.assertEqual(tuple(doc), CLES_DOCUMENT, nom)
        self.assertEqual(tuple(self._doc()), CLES_DOCUMENT)

    def test_la_forme_rejoint_celle_du_contrat(self):
        exemple = _contrat_schema_electrique()["exemple"]["schema_electrique"]
        avec = exemple["options"]["avec_batterie"]
        doc = self._doc(chaines=self.QUATRE_CHAINES, unites_batterie=3,
                        nombre_onduleurs=1, option="avec_batterie",
                        source="calepinage", batterie={
                            "designation": "Dyness BX51100", "unites": 3,
                            "capacite_kwh": 15.36, "tension_v": 51.2})
        for cle in ("panneaux", "chaines", "onduleurs", "batterie", "cote_reseau",
                    "liaisons", "compteur_production", "tgbt", "reseau"):
            self.assertEqual(_formes(doc[cle]), _formes(avec[cle]), cle)
        self.assertEqual(_formes(doc["coffret_ac"]["organes"][0]),
                         _formes(avec["coffret_ac"]["organes"][0]))

    def test_le_parafoudre_dc_sans_longueur_est_dans_le_coffret(self):
        from core.electrique.schema_electrique import rendre_schema_electrique_svg
        for dc_m, attendu in ((0.0, "à confirmer à la visite"), (9.0, None)):
            doc = self._doc(dataclasses.replace(_hybride_batterie(), dc_m=dc_m))
            organes = [o for o in doc["coffret_dc"]["organes"]
                       if o["clef"] == "parafoudre_dc"]
            with self.subTest(dc_m=dc_m):
                self.assertEqual([o["calibre"] for o in organes],
                                 [attendu] if attendu else [])
                self.assertEqual("à confirmer à la visite"
                                 in rendre_schema_electrique_svg(doc),
                                 bool(attendu))

    def test_douze_chaines_ont_douze_couleurs_distinctes(self):
        from core.electrique.schema_electrique import couleur_de_chaine
        self.assertEqual(len({couleur_de_chaine(n) for n in range(1, 13)}), 12)

    def test_quatre_chaines_sur_deux_entrees_colorees_par_la_palette(self):
        from core.electrique.schema import PALETTE_CHAINES
        doc = self._doc(chaines=self.QUATRE_CHAINES)
        self.assertEqual([c["couleur"] for c in doc["chaines"]], list(PALETTE_CHAINES[:4]))
        self.assertEqual([c["entree"] for c in doc["chaines"]], [1, 1, 2, 2])
        self.assertEqual([c["couleur_index"] for c in doc["chaines"]], [0, 1, 2, 3])
        self.assertTrue(doc["chaines_reparties"])

    def test_la_couleur_suit_le_numero_jamais_l_ordre_d_apparition(self):
        # S3 : la chaîne 1 reste la première teinte même quand la chaîne 3 apparaît d'abord (recâblage manuel).
        from core.electrique.schema_electrique import chaines_colorees
        chaines = chaines_colorees([{"numero": 3, "nb_panneaux": 5},
                                    {"numero": 1, "nb_panneaux": 4},
                                    {"numero": 3, "nb_panneaux": 1}])
        self.assertEqual([(c["numero"], c["couleur_index"], c["nb_panneaux"])
                          for c in chaines], [(1, 0, 4), (3, 2, 6)])

    def test_avec_batterie_et_sans_batterie(self):
        avec = self._doc(unites_batterie=2)
        self.assertEqual(avec["batterie"]["unites"], 2)
        self.assertIsNone(avec["batterie"]["protection"])
        self.assertIsNone(avec["batterie"]["capacite_kwh"])   # fiche muette : rien d'inventé
        self.assertIsNone(self._doc(_mono_reseau())["batterie"])
        impose = self._doc(_mono_reseau(), batterie={"designation": "Dyness BX51100",
                                                     "unites": 3, "capacite_kwh": 15.36,
                                                     "tension_v": 51.2})
        self.assertEqual(impose["batterie"]["capacite_kwh"], 15.36)

    def test_niveau_standard_masque_calibres_sections_et_tension(self):
        doc = self._doc(standard=True, batterie={"designation": "B", "unites": 1,
                                                 "capacite_kwh": 5.12, "tension_v": 51.2})
        self.assertTrue(doc["calibres_masques"])
        for coffret in (doc["coffret_dc"], doc["coffret_ac"]):
            self.assertTrue(coffret["organes"])
            self.assertTrue(all(o["calibre"] is None for o in coffret["organes"]))
        self.assertEqual(doc["liaisons"], {"dc": {"section_mm2": None, "longueur_m": None},
                                           "ac": {"section_mm2": None, "longueur_m": None}})
        self.assertIsNone(doc["batterie"]["tension_v"])
        confiance = self._doc()
        self.assertEqual([o["clef"] for o in doc["coffret_ac"]["organes"]],
                         [o["clef"] for o in confiance["coffret_ac"]["organes"]])

    def test_etage_moyenne_tension_a_confirmer(self):
        import dataclasses
        from core.electrique.types import EtageMt, TransformateurMt
        entree = dataclasses.replace(_triphase_deux_pans(), etage_mt=EtageMt(
            transformateurs=(TransformateurMt(nb=1, kva=400.0),), cellule="IM"))
        doc = self._doc(entree)
        self.assertEqual([b["clef"] for b in doc["etage_mt"]],
                         ["transformateur_mt", "cellule_mt", "decouplage_mt"])
        self.assertTrue(all(b["detail"].startswith("à confirmer") for b in doc["etage_mt"]))
        self.assertEqual(self._doc(_mono_reseau())["etage_mt"], [])

    def test_hors_reseau_ni_compteur_ni_reseau(self):
        doc = self._doc(cote_reseau={"etat": "hors_reseau"})
        self.assertEqual(doc["cote_reseau"], {"etat": "hors_reseau", "motif": None})
        self.assertIsNone(doc["compteur_production"])
        self.assertIsNone(doc["reseau"])
        self.assertEqual(doc["etage_mt"], [])

    def test_liaisons_section_commune_longueur_d_un_seul_troncon(self):
        doc = self._doc(troncons=[{"cote": "dc", "section_mm2": 6, "longueur_m": 18.4},
                                  {"cote": "dc", "section_mm2": 6, "longueur_m": 12},
                                  {"cote": "ac", "section_mm2": 10, "longueur_m": 15}])
        self.assertEqual(doc["liaisons"], {"dc": {"section_mm2": 6, "longueur_m": None},
                                           "ac": {"section_mm2": 10, "longueur_m": 15}})
        mixte = self._doc(troncons=[{"cote": "dc", "section_mm2": 6},
                                    {"cote": "dc", "section_mm2": 4}])
        self.assertIsNone(mixte["liaisons"]["dc"]["section_mm2"])

    def test_champ_sans_repartition(self):
        from core.electrique.schema_electrique import document_sans_repartition
        attendu = _contrat_schema_electrique()["exemple_champ_sans_repartition"][
            "schema_electrique"]["options"]["sans_batterie"]
        doc = document_sans_repartition(
            option="sans_batterie", nb_panneaux=35,
            module_designation="Canadian Solar TOPBiHiKu7 715 Wc", puissance_wc=715,
            onduleurs=[{"designation": "Huawei SUN2000-20KTL-M2", "nombre": 1}],
            motif=attendu["cote_reseau"]["motif"])
        self.assertEqual(doc, attendu)

    def test_02_12_ats_et_titre_du_reseau_eteints_par_defaut(self):
        """Fondateur 02/12/2026 — les deux options de dessin, éteintes, rendent
        le document d'avant octet pour octet (le calepinage ne les passe pas)."""
        for entree in (_hybride_batterie(), _mono_reseau()):
            self.assertEqual(self._doc(entree, unites_batterie=2),
                             self._doc(entree, unites_batterie=2, avec_ats=False,
                                       titre_reseau=None))
        self.assertEqual(self._doc()["reseau"]["titre"], "Compteur ONEE")
        self.assertNotIn("ats", [o["clef"] for o in self._doc()["coffret_ac"]["organes"]])

    def test_02_12_l_ats_au_bout_du_coffret_cote_reseau_avec_batterie_seulement(self):
        from core.electrique.schema_electrique import CLES_DOCUMENT
        sans_ats = self._doc(unites_batterie=2)
        doc = self._doc(unites_batterie=2, avec_ats=True)
        self.assertEqual(tuple(doc), CLES_DOCUMENT)
        self.assertEqual(doc["coffret_ac"]["organes"][:-1], sans_ats["coffret_ac"]["organes"])
        self.assertEqual(doc["coffret_ac"]["organes"][-1], {
            "clef": "ats", "repere": None, "titre": "Inverseur de source automatique (ATS)",
            "calibre": None, "quantite": 1})
        # Le reste du document ne bouge pas (aucune protection, aucun calibre ajouté).
        self.assertEqual(dict(doc, coffret_ac=None), dict(sans_ats, coffret_ac=None))
        # Sans batterie, ou sans coffret côté réseau calculé : aucun ATS.
        self.assertEqual(self._doc(_mono_reseau(), avec_ats=True), self._doc(_mono_reseau()))
        self.assertNotIn("ats", [o["clef"] for o in self._doc(
            _hybride_batterie(), avec_ats=True, batterie=False)["coffret_ac"]["organes"]])
        # Niveau standard : même organe (il n'a aucun calibre à masquer).
        standard = self._doc(unites_batterie=2, avec_ats=True, standard=True)
        self.assertEqual(standard["coffret_ac"]["organes"][-1]["clef"], "ats")

    def test_02_12_titre_du_bloc_reseau(self):
        doc = self._doc(titre_reseau="Compteur SRM")
        self.assertEqual(doc["reseau"], {"titre": "Compteur SRM",
                                         "detail": self._doc()["reseau"]["detail"]})
        self.assertIsNone(self._doc(titre_reseau="Compteur SRM",
                                    cote_reseau={"etat": "hors_reseau"})["reseau"])

    def test_aucun_mot_d_argent_ni_dans_le_document_ni_dans_le_dessin(self):
        import json
        from core.electrique.schema_electrique import rendre_schema_electrique_svg
        doc = self._doc(unites_batterie=2)
        textes = json.dumps(doc, ensure_ascii=False).lower()
        for langue in ("fr", "en", "ar"):
            textes += rendre_schema_electrique_svg(doc, langue).lower()
        for mot in ("prix", " mad", "dh ", "€", "montant", "tarif", "marge"):
            self.assertNotIn(mot, textes, mot)


class LeDessinDuSchemaElectrique(unittest.TestCase):
    """SCHEL-B4 — le SVG du document : bien formé, une couleur par chaîne, la batterie."""

    def _svg(self, entree, langue="fr", **kwargs):
        from core.electrique.schema_electrique import (
            document_schema_electrique, rendre_schema_electrique_svg)
        doc = document_schema_electrique(entree, concevoir(entree), **kwargs)
        return rendre_schema_electrique_svg(doc, langue, largeur_px=680)

    def test_bien_forme_dans_les_trois_langues(self):
        for langue, bande in (("fr", "Côté panneaux · courant continu"),
                              ("en", "Panel side · direct current"),
                              ("ar", "جهة الألواح · تيار مستمر")):
            svg = self._svg(_triphase_deux_pans(), langue)
            self.assertEqual(ET.fromstring(svg).attrib["width"], "680")
            self.assertIn(bande, _textes(svg))

    def test_chaque_chaine_a_sa_couleur_et_la_batterie_est_dessinee(self):
        svg = self._svg(_hybride_batterie(), unites_batterie=3,
                        chaines=LeDocumentSchemaElectrique.QUATRE_CHAINES)
        for couleur in ("rgb(36, 130, 214)", "rgb(232, 125, 33)",
                        "rgb(46, 163, 89)", "rgb(184, 64, 158)"):
            self.assertIn('fill="%s"' % couleur, svg)
            self.assertIn('stroke="%s"' % couleur, svg)
        textes = _textes(svg)
        # « charge / décharge » s'écrit sur deux lignes (elle ne franchit plus la boîte de l'onduleur), même sens.
        for attendu in ("Batterie", "3 unités", "charge /", "décharge", "Liaison batterie"):
            self.assertIn(attendu, textes)
        self.assertNotIn("Batterie", _textes(self._svg(_mono_reseau())))

    def test_acal1337_quatre_chaines_lisibles_en_noir_et_blanc(self):
        """ACAL1337 — PDF du schéma (``traits_distincts``) : chaque fil de chaîne a
        SA couleur et un couple (épaisseur, tirets) propre aux 4 chaînes ; sans
        l'option (annexe du devis), le trait d'avant, 2.0 plein."""
        from core.electrique.schema_electrique import (
            document_schema_electrique, rendre_schema_electrique_svg)
        entree = _hybride_batterie()
        doc = document_schema_electrique(entree, concevoir(entree), unites_batterie=3,
                                         chaines=LeDocumentSchemaElectrique.QUATRE_CHAINES)
        couleurs = ("rgb(36, 130, 214)", "rgb(232, 125, 33)",
                    "rgb(46, 163, 89)", "rgb(184, 64, 158)")

        def traits(svg):
            racine = ET.fromstring(svg)
            vus = {}
            for ligne in racine.iter("{http://www.w3.org/2000/svg}line"):
                if ligne.get("stroke") in couleurs:
                    vus.setdefault(ligne.get("stroke"), set()).add(
                        (ligne.get("stroke-width"), ligne.get("stroke-dasharray")))
            return vus

        imprime = traits(rendre_schema_electrique_svg(doc, "fr", traits_distincts=True))
        self.assertEqual(set(imprime), set(couleurs))
        for couleur in couleurs:
            self.assertEqual(len(imprime[couleur]), 1, couleur)
        self.assertEqual(len({min(v) for v in imprime.values()}), 4, imprime)
        annexe = traits(rendre_schema_electrique_svg(doc, "fr"))
        self.assertEqual({t for v in annexe.values() for t in v}, {("2.0", None)})

    def test_02_12_l_ats_et_le_compteur_srm_dessines_dans_les_trois_langues(self):
        """L'ATS tient dans la carte du coffret côté réseau (deux lignes au plus,
        sous le dernier organe) ; « Compteur SRM » est traduit ; sans ces
        options, le dessin d'avant octet pour octet."""
        from core.electrique import schema_electrique as se
        espace = "{http://www.w3.org/2000/svg}"
        attendus = {"fr": (["Inverseur de source", "automatique (ATS)"], "Compteur SRM"),
                    "en": (["Automatic transfer switch", "(ATS)"], "SRM meter"),
                    "ar": (["مفتاح تحويل تلقائي (ATS)"], "عداد SRM")}
        for langue, (ats, compteur) in attendus.items():
            svg = self._svg(_hybride_batterie(), langue, unites_batterie=2, avec_ats=True,
                            titre_reseau="Compteur SRM")
            racine = ET.fromstring(svg)
            textes = _textes(svg)
            for ligne in ats:
                self.assertIn(ligne, textes, langue)
            self.assertIn(compteur, textes, langue)
            self.assertNotIn("Compteur ONEE", textes, langue)
            # La carte du coffret côté réseau (la plus haute boîte de la bande
            # alternative) contient la dernière ligne de l'ATS.
            fond_ac = next(r for r in racine.iter(espace + "rect")
                           if r.attrib.get("fill") == se._FOND_AC)
            boites = [r for r in racine.iter(espace + "rect") if r.attrib.get("rx")
                      and float(r.attrib["y"]) > float(fond_ac.attrib["y"])
                      and float(r.attrib["x"]) < se._X_ONDULEUR]
            bas_carte = max(float(r.attrib["y"]) + float(r.attrib["height"]) for r in boites)
            y_ats = max(float(t.attrib["y"]) for t in racine.iter(espace + "text")
                        if t.text in ats)
            self.assertLess(y_ats + 4.0, bas_carte, langue)
            self.assertLessEqual(bas_carte, float(fond_ac.attrib["y"]) + float(
                fond_ac.attrib["height"]), langue)
        self.assertEqual(self._svg(_hybride_batterie(), unites_batterie=2),
                         self._svg(_hybride_batterie(), unites_batterie=2, avec_ats=False,
                                   titre_reseau=None))
        self.assertIn("Compteur ONEE", _textes(self._svg(_hybride_batterie(), "en")))

    def test_les_reperes_du_document_sont_dans_le_dessin(self):
        svg = self._svg(_mono_reseau())
        reperes = {n.attrib["data-repere"] for n in ET.fromstring(svg).iter(
            "{http://www.w3.org/2000/svg}g") if "data-repere" in n.attrib}
        self.assertEqual(reperes, {"PDC1", "QDC1", "QAC1", "PAC1", "DDR1"})

    def _chaines(self, n):
        return [{"numero": k, "nb_panneaux": 12, "onduleur": 1, "entree": 1 + k % 2}
                for k in range(1, n + 1)]

    def test_s3_l_etiquette_de_la_liaison_batterie_ne_franchit_aucune_boite(self):
        from core.electrique import schema_electrique as se
        espace = se._X_BATTERIE - (se._X_ONDULEUR + se._L_ONDULEUR)
        for langue in ("fr", "en", "ar"):
            svg = self._svg(_hybride_batterie(), langue, unites_batterie=3)
            self.assertIn('data-schema="electrique"', svg)
            libelle = se._libelle("charge", langue)
            self.assertNotIn(libelle, _textes(svg), langue)  # plus d'étiquette d'un seul tenant
            morceaux = [t for t in _textes(svg) if t in (libelle.split(" / ")[0] + " /", libelle.split(" / ", 1)[1])]
            self.assertEqual(len(morceaux), 2, langue)
            for ligne in morceaux:  # ≈ 0,6 em par signe à 8 px : plus étroit que l'écart entre les deux boîtes
                self.assertLessEqual(len(ligne) * 8.0 * 0.6, espace, (langue, ligne))

    def test_s3_une_valeur_ne_quitte_jamais_son_unite_et_l_ellipse_tombe_sur_un_mot(self):
        from core.electrique.schema_electrique import (
            _couper, _designation_affichee, document_schema_electrique, rendre_schema_electrique_svg)
        self.assertEqual(_couper("3P + N + T · 400 V", 16, 3), ["3P + N + T ·", "400 V"])
        self.assertEqual(_couper("SUN2000-100KTL-M2-ABCDEFGH", 10, 3), ["SUN2000-10", "0KTL-M2-AB", "CDEFGH"])
        self.assertEqual(_couper("Parafoudre In 20 kA, Up ≤ 1,5 kV", 22, 2), ["Parafoudre In 20 kA,", "Up ≤ 1,5 kV"])
        for ligne in _couper("Parafoudre In 20 kA, Up ≤ 1,5 kV", 14, 3):
            self.assertNotRegex(ligne, r"^(kV|kA|V|A)\b")
        long = "Onduleur hybride très long designation supercalifragilistic extra"
        coupe = _couper(long, 20, 2)
        self.assertEqual(coupe, ["Onduleur hybride", "très long…"])
        self.assertTrue(all(len(ligne) <= 21 for ligne in coupe))
        # Marque répétée : « Deye » + « Onduleur hybride Deye 20kW » du catalogue.
        self.assertEqual(_designation_affichee("Deye Onduleur hybride Deye 20kW Triphasé"),
                         "Onduleur hybride Deye 20kW Triphasé")
        self.assertEqual(_designation_affichee("Deye SUN-10K-SG05LP3"), "Deye SUN-10K-SG05LP3")
        # Rendu : la désignation du bloc onduleur n'est coupée qu'entre deux mots, jamais au milieu.
        entree = _triphase_deux_pans()
        doc = document_schema_electrique(entree, concevoir(entree))
        doc["onduleurs"][0]["designation"] = "Deye Onduleur hybride Deye 20kW Triphasé"
        textes = _textes(rendre_schema_electrique_svg(doc, "fr"))
        self.assertIn("Onduleur hybride Deye", textes)
        self.assertFalse([t for t in textes if t.startswith("Deye Onduleur")])
        self.assertFalse([t for t in textes if t in ("kV", "kA", "V")])

    def test_le_pdf_detaille_les_dix_chaines(self):
        from core.electrique.schema_electrique import (
            document_schema_electrique, rendre_schema_electrique_svg)
        entree = _triphase_deux_pans()
        doc = document_schema_electrique(entree, concevoir(entree), chaines=self._chaines(10))
        textes = _textes(rendre_schema_electrique_svg(doc, "fr", detailler_les_chaines=True))
        for numero in range(1, 11):
            self.assertIn("Chaîne %d · 12 panneaux" % numero, textes)
        self.assertFalse([t for t in textes if t.startswith("+ ")])

    def test_hauteur_bornee_et_suite_aux_vrais_totaux(self):
        """SCHEL-B4 (revue) — 8, 16 ou 30 chaînes : la planche de l'annexe garde
        la MÊME hauteur bornée ; au-delà de 4 rangées, une ligne de suite porte
        les vrais totaux des autres chaînes ; le document les garde toutes."""
        from core.electrique.schema_electrique import (
            document_schema_electrique, rendre_schema_electrique_svg)
        entree = _triphase_deux_pans()
        hauteurs = set()
        for n in (8, 16, 30):
            doc = document_schema_electrique(entree, concevoir(entree), chaines=self._chaines(n))
            self.assertEqual(len(doc["chaines"]), n)
            svg = rendre_schema_electrique_svg(doc, "fr", largeur_px=680)
            hauteurs.add(float(ET.fromstring(svg).attrib["height"]))
            textes = _textes(svg)
            self.assertIn("+ %d chaînes · %d panneaux" % (n - 3, 12 * (n - 3)), textes)
            for numero in (1, 2, 3):
                self.assertIn("Chaîne %d · 12 panneaux" % numero, textes)
            self.assertNotIn("Chaîne 4 · 12 panneaux", textes)
        self.assertEqual(len(hauteurs), 1, hauteurs)
        self.assertLessEqual(hauteurs.pop(), 380.0)
        quatre = rendre_schema_electrique_svg(document_schema_electrique(
            entree, concevoir(entree), chaines=self._chaines(4)), "fr", largeur_px=680)
        self.assertIn("Chaîne 4 · 12 panneaux", _textes(quatre))
        self.assertFalse([t for t in _textes(quatre) if t.startswith("+ ")])

    def test_les_blocs_du_cote_reseau_ne_se_chevauchent_pas(self):
        import dataclasses
        from core.electrique.schema_electrique import (
            document_schema_electrique, rendre_schema_electrique_svg)
        from core.electrique.types import EtageMt, TransformateurMt
        entree = dataclasses.replace(_triphase_deux_pans(), etage_mt=EtageMt(
            transformateurs=(TransformateurMt(nb=1, kva=400.0),), cellule="IM",
            compteur_production=True, injection_limitee=True))
        for e in (entree, _mono_reseau()):
            svg = rendre_schema_electrique_svg(document_schema_electrique(e, concevoir(e)))
            rects = list(ET.fromstring(svg).iter("{http://www.w3.org/2000/svg}rect"))
            haut_ac = next(float(r.attrib["y"]) for r in rects
                           if r.attrib.get("fill") == "#f7f4fb")
            bande = [r for r in rects if r.attrib.get("rx")
                     and float(r.attrib["y"]) > haut_ac and float(r.attrib["x"]) < 600]
            boites = sorted((float(r.attrib["x"]), float(r.attrib["x"]) + float(r.attrib["width"]))
                            for r in bande)
            self.assertGreaterEqual(boites[0][0], 16.0)
            for (_a, fin), (debut, _b) in zip(boites, boites[1:]):
                self.assertLessEqual(fin, debut, boites)

    def test_cote_reseau_a_calculer_en_creux(self):
        from core.electrique.schema_electrique import (
            document_sans_repartition, rendre_schema_electrique_svg)
        doc = document_sans_repartition(option="sans_batterie", nb_panneaux=10,
                                        onduleurs=[{"designation": "X", "nombre": 1}])
        svg = rendre_schema_electrique_svg(doc)
        ET.fromstring(svg)
        self.assertIn("à calculer", _textes(svg))
        self.assertIn("répartition en chaînes non calculée", _textes(svg))
        self.assertEqual(rendre_schema_electrique_svg(None), "")


def _doc_blocs(masque=False):
    """Le document d'un devis réel (DEV-202611-0126, option avec batterie,
    matériel seulement) : 3 chaînes, 2 organes DC, 3 organes AC, batterie."""
    calibre = (lambda texte: None if masque else texte)
    organe = (lambda clef, repere, titre, cal: {"clef": clef, "repere": repere, "titre": titre,
                                                "calibre": calibre(cal), "quantite": 1})
    return {
        "version": 1, "source": "conception_devis", "option": "avec_batterie",
        "calibres_masques": masque,
        "panneaux": {"nombre": 29, "module": {"designation": "Canadien Solar 710 Wc", "puissance_wc": 710}},
        "chaines_reparties": True,
        "chaines": [{"numero": 1, "couleur_index": 0, "couleur": "rgb(36, 130, 214)", "nb_panneaux": 10,
                     "onduleur": None, "entree": 1},
                    {"numero": 2, "couleur_index": 1, "couleur": "rgb(232, 125, 33)", "nb_panneaux": 10,
                     "onduleur": None, "entree": 1},
                    {"numero": 3, "couleur_index": 2, "couleur": "rgb(46, 163, 89)", "nb_panneaux": 9,
                     "onduleur": None, "entree": 2}],
        "coffret_dc": {"organes": [
            organe("parafoudre_dc", "PDC1", "Parafoudre DC Type 2", "1000 V DC, In 20 kA, Up ≤ 4 kV"),
            organe("sectionneur_dc", "QDC1", "Sectionneur DC", "1000 V DC, 37 A")]},
        "onduleurs": [{"designation": "Deye SUN-20K-SG05LP3-EU-SM2", "puissance_kw": 20, "nombre": 1,
                       "nb_entrees": 2}],
        "batterie": {"designation": "Dyness 48,2 kWh", "unites": 3, "capacite_kwh": 48.2,
                     "tension_v": None if masque else 51.2, "protection": None},
        "coffret_ac": {"organes": [
            organe("disjoncteur_ac", "QAC1", "Disjoncteur AC", "32 A / 400 V"),
            organe("parafoudre_ac", "PAC1", "Parafoudre AC Type 2", "In 20 kA, Up ≤ 1,5 kV"),
            organe("ddr", "DDR1", "Différentiel type A", "300 mA, 32 A")]},
        "compteur_production": {"titre": "Compteur de production", "detail": "énergie produite"},
        "tgbt": {"titre": "TGBT", "detail": "3P + N + T · 400 V"}, "etage_mt": [],
        "reseau": {"titre": "Compteur ONEE", "detail": "injection / soutirage"},
        "cote_reseau": {"etat": "calcule", "motif": None},
        "liaisons": {"dc": {"section_mm2": None if masque else 6, "longueur_m": None if masque else 30},
                     "ac": {"section_mm2": None if masque else 4, "longueur_m": None if masque else 15}},
        "terre": True,
    }


def _avec_ats_srm(doc):
    doc["coffret_ac"]["organes"].append({"clef": "ats", "repere": None,
                                         "titre": "Inverseur de source automatique (ATS)",
                                         "calibre": None, "quantite": 1})
    doc["reseau"]["titre"] = "Compteur SRM"
    return doc


class LeSchemaEnBlocsDeLAnnexe(unittest.TestCase):
    """Fondateur 02/12/2026 — le schéma EN BLOCS du calepinage, porté pour
    l'annexe PDF (``core/electrique/schema_blocs_svg``) : la géométrie de
    l'écran, ses pictogrammes, sans texte « None », fr / en / ar, l'ATS et
    « Compteur SRM », document masqué sans étiquette de câble."""

    ESPACE = "{http://www.w3.org/2000/svg}"

    def _svg(self, doc, langue="fr", **kwargs):
        from core.electrique.schema_blocs_svg import rendre_schema_blocs_svg
        return rendre_schema_blocs_svg(doc, langue, **kwargs)

    def _rects(self, svg):
        return [tuple(float(r.attrib[k]) for k in ("x", "y", "width", "height"))
                for r in ET.fromstring(svg).iter(self.ESPACE + "rect")]

    def test_la_geometrie_est_celle_de_l_ecran(self):
        """Mêmes boîtes que ``SchemaEnBlocs`` sur ce document (relevées sur le
        dessin de l'ERP) : planche 872 × 624, coffret côté panneaux, onduleur,
        batterie, coffret côté réseau ; WeasyPrint : ni classe, ni style, ni
        marker, ni filtre, ni transform."""
        svg = self._svg(_doc_blocs())
        racine = ET.fromstring(svg)
        self.assertEqual(racine.attrib["viewBox"], "0 0 872 624")
        self.assertEqual(racine.attrib["data-dessin"], "blocs")
        rects = self._rects(svg)
        for boite in ((302, 44, 196, 223), (696, 148, 160, 328), (522, 34, 150, 108),
                      (428, 356, 196, 240), (16, 382, 140, 130), (284, 398, 104, 98),
                      (188, 415, 64, 64)):
            self.assertIn(tuple(float(v) for v in boite), rects)
        for interdit in ("class=", "style", "<marker", "filter", "transform", "<use", "foreignObject"):
            self.assertNotIn(interdit, svg)
        textes = _textes(svg)
        for attendu in ("Chaîne 1 · 10 panneaux", "10 × 710 Wc", "Coffret côté panneaux", "Parafoudre",
                        "1000 V DC, In", "20 kA, Up ≤ 4 kV", "Onduleur", "20 kW", "Deye",
                        "SUN-20K-SG05LP3-EU-SM2", "2 entrées : 1 et 2", "continu → alternatif",
                        "Batterie", "3 unités", "48,2 kWh au total", "51,2 V", "Disjoncteur",
                        "32 A / 400 V", "Réseau du", "distributeur", "Compteur ONEE", "TGBT",
                        "Compteur de", "production", "6 mm²", "entrée 2 · 6 mm²", "4 mm²", "15 m",
                        "Terre : coffrets, onduleur et structure"):
            self.assertIn(attendu, textes)

    def test_les_pictogrammes_sont_dessines(self):
        svg = self._svg(_doc_blocs())
        for trace in ("l10 36",          # pylône du réseau
                      "s6 5 9 0",        # onde de l'onduleur
                      "l3 -6 3 6",       # compteur
                      "l-3 4h4l-3 4",    # parafoudre
                      "l5 6",            # disjoncteur
                      "v5M"):            # batterie
            self.assertIn(trace, svg, trace)
        self.assertGreaterEqual(svg.count('stroke-linecap="round"'), 10)

    def test_aucun_none_et_tout_champ_peut_etre_nul(self):
        doc = _doc_blocs()
        doc["onduleurs"] = [{"designation": None, "puissance_kw": None, "nombre": None, "nb_entrees": None}]
        doc["batterie"] = {"designation": None, "unites": None, "capacite_kwh": None, "tension_v": None,
                           "protection": None}
        doc["panneaux"] = {"nombre": 29, "module": {"designation": None, "puissance_wc": None}}
        doc["coffret_ac"]["organes"][0].update(titre=None, calibre=None)
        doc["compteur_production"] = {"titre": None, "detail": None}
        doc["reseau"] = {"titre": None, "detail": None}
        doc["liaisons"] = {"dc": None, "ac": None}
        doc["chaines"][0]["couleur"] = None
        for langue in ("fr", "en", "ar"):
            svg = self._svg(doc, langue)
            ET.fromstring(svg)
            self.assertNotIn("None", svg, langue)
            self.assertNotIn("null", svg, langue)
        self.assertEqual(self._svg(None), "")
        self.assertEqual(self._svg(dict(doc, onduleurs=[])), "")
        self.assertEqual(self._svg(dict(doc, chaines=[], chaines_reparties=False,
                                        panneaux={"nombre": None})), "")

    def test_document_masque_sans_etiquette_de_cable(self):
        textes = _textes(self._svg(_doc_blocs(masque=True)))
        self.assertFalse([t for t in textes if "mm²" in t or t.endswith(" m")], textes)
        self.assertIn("entrée 1", textes)
        for role in ("protège de la", "foudre", "coupe les panneaux", "calibre : note de"):
            self.assertIn(role, textes)
        self.assertNotIn("51,2 V", textes)

    def test_l_ats_et_le_compteur_srm_dans_les_trois_langues(self):
        attendus = {"fr": ("Inverseur ATS", "bascule automatique", "Compteur SRM"),
                    # Nom court et rôle du jumeau web (« ATS transfer switch » passe sur deux lignes).
                    "en": ("ATS transfer", "automatic grid /…", "SRM meter"),
                    "ar": ("مفتاح التحويل ATS", "تحويل تلقائي بين", "عداد SRM")}
        for langue, (nom, role, compteur) in attendus.items():
            svg = self._svg(_avec_ats_srm(_doc_blocs()), langue)
            textes = [t.strip("\u202b\u202c") for t in _textes(svg)]
            for attendu in (nom, role, compteur):
                self.assertIn(attendu, textes, langue)
            self.assertNotIn("Compteur ONEE", textes, langue)
            # La carte de l'ATS (quatrième organe) tient dans le coffret, et le
            # coffret dans la bande côté réseau (qui grandit pour lui).
            rects = self._rects(svg)
            coffret = next(r for r in rects if r[0] == 428 and r[2] == 196)
            carte = max((r for r in rects if r[0] == 440 and r[2] == 172), key=lambda r: r[1])
            bande = max((r for r in rects if r[0] == 0.5), key=lambda r: r[1])
            self.assertLessEqual(carte[1] + carte[3], coffret[1] + coffret[3])
            self.assertLessEqual(coffret[1] + coffret[3], bande[1] + bande[3])

    def test_trois_langues_et_organe_inconnu(self):
        doc = _doc_blocs()
        doc["coffret_ac"]["organes"].append({"clef": "contacteur", "repere": "KM1",
                                             "titre": "Contacteur de délestage", "calibre": None,
                                             "quantite": 1})
        for langue, bande in (("fr", "Côté panneaux · courant continu"),
                              ("en", "Panel side · direct current"),
                              ("ar", "جهة الألواح · تيار مستمر")):
            textes = [t.strip("\u202b\u202c") for t in _textes(self._svg(doc, langue))]
            self.assertIn(bande, textes)
            # Titre servi de 23 signes (> _NOM_MAX) : sur deux lignes.
            self.assertIn("Contacteur de", textes, langue)
            self.assertIn("délestage", textes, langue)

    def test_un_nom_d_organe_long_tient_dans_sa_carte_sans_role_interne(self):
        """Revue 02/12/2026 — un titre servi long (``organe_dc``, clef inconnue)
        passe sur deux lignes (``_NOM_MAX`` = ``NOM_MAX`` du jumeau web) et ne
        sort plus de la carte ; ``organe_dc`` sans calibre n'écrit aucun rôle
        (« décision société » est un mot de l'ERP, pas du client)."""
        long_titre = "Coupure d'urgence DC (arrêt rapide)"
        self.assertEqual(len(long_titre), 35)
        doc = _doc_blocs()
        doc["coffret_dc"]["organes"].append({"clef": "organe_dc", "repere": "SOC1", "titre": long_titre,
                                             "calibre": None, "quantite": 1})
        doc["coffret_ac"]["organes"].append({"clef": "relais_futur", "repere": "KM1", "titre": long_titre,
                                             "calibre": None, "quantite": 1})
        for langue in ("fr", "en", "ar"):
            svg = self._svg(doc, langue)
            racine = ET.fromstring(svg)
            textes = [t.strip("\u202b\u202c") for t in _textes(svg)]
            self.assertIn("Coupure d'urgence", textes, langue)
            self.assertIn("DC (arrêt rapide)", textes, langue)
            self.assertNotIn(long_titre, textes, langue)
            for interne in ("décision société", "company decision", "قرار الشركة"):
                self.assertNotIn(interne, svg, langue)
            cartes = [r for r in racine.iter(self.ESPACE + "rect") if r.attrib.get("width") == "196"]
            for t in racine.iter(self.ESPACE + "text"):
                x = float(t.attrib["x"])
                carte = next((c for c in cartes if float(c.attrib["x"]) + 54 == x
                              and float(c.attrib["y"]) <= float(t.attrib["y"])
                              <= float(c.attrib["y"]) + float(c.attrib["height"])), None)
                if carte is None:
                    continue
                # ≈ 0,55 em par signe (gras 14 px, texte 12 px) : jamais au-delà du bord droit.
                fin = x + len(t.text or "") * float(t.attrib["font-size"]) * 0.55
                self.assertLessEqual(fin, float(carte.attrib["x"]) + 196, (langue, t.text))

    def test_reduit_en_entier_sous_la_hauteur_bornee(self):
        svg = self._svg(_doc_blocs(), largeur_px=680, hauteur_max_px=400)
        racine = ET.fromstring(svg)
        self.assertEqual(racine.attrib["viewBox"], "0 0 872 624")
        self.assertEqual(float(racine.attrib["height"]), 400.0)
        self.assertAlmostEqual(float(racine.attrib["width"]) / 400.0, 872 / 624, places=2)
        large = ET.fromstring(self._svg(_doc_blocs(), largeur_px=680))
        self.assertEqual(float(large.attrib["width"]), 680.0)


class LeBandeauTientDansLaPlanche(unittest.TestCase):
    """ACAL1713 — le bandeau d'omission est replié, et la nomenclature sans
    norme (niveau « standard ») liste quand même les équipements."""

    PHRASE = (
        "Calibres et sections non calculés (ma) : aucune norme électrique "
        "n'est choisie — choisissez-la dans « Norme électrique » des "
        "réglages. Cette planche ne montre que les appareils, leur nombre et "
        "leurs repères. Côté alternatif non dessiné (disjoncteur AC, "
        "compteur de production, TGBT, compteur du réseau) : il dépend de la "
        "norme.")

    def _lignes_du_bandeau(self, entree):
        svg = rendre_schema(entree, concevoir(entree), bandeau=self.PHRASE,
                            standard=True)
        largeur = float(re.search(r'viewBox="0 0 ([\d.]+)', svg).group(1))
        lignes = re.findall(
            r'<text[^>]*font-size="10.0"[^>]*fill="#9a3412">([^<]+)</text>',
            svg)
        return lignes, largeur

    def test_le_bandeau_est_replie_sur_trois_lignes_au_plus_et_se_lit_entier(self):
        lignes, largeur = self._lignes_du_bandeau(_mono_reseau())
        self.assertTrue(1 < len(lignes) <= 3, lignes)
        self.assertEqual(" ".join(lignes).replace("&#x27;", "'"),
                         self.PHRASE.replace("&", "&amp;"))
        for ligne in lignes:
            # ~0,58 em par signe en gras à 10 px : la ligne reste dans la planche.
            self.assertLessEqual(len(ligne) * 5.8 + 28.0, largeur, ligne)
        self.assertTrue(any("« Norme électrique »" in ligne
                            for ligne in lignes), lignes)

    def test_une_phrase_courte_reste_sur_une_ligne(self):
        entree = _mono_reseau()
        svg = rendre_schema(entree, concevoir(entree), bandeau="Calibres OMIS")
        self.assertEqual(svg.count("Calibres OMIS"), 1)

    def test_la_nomenclature_sans_norme_liste_reperes_et_quantites(self):
        entree = _mono_reseau()
        resultat = concevoir(entree)
        lignes = lignes_tableau(resultat, standard=True)
        self.assertTrue(lignes)
        textes = _textes(rendre_schema(entree, resultat, standard=True))
        for repere, designation, calibre, quantite in lignes:
            # La désignation est tronquée à la colonne : le repère la nomme.
            self.assertIn(repere, textes)
            self.assertEqual(calibre, "")
            self.assertIn(quantite, textes)


class BandeauEtLegendeNeSeChevauchentPas(unittest.TestCase):
    """ACAL1713 (revue) — le bandeau replié et la légende des chaînes ne partagent jamais une boîte.

    Largeur estimée à 0,6 em par signe (bandeau gras ou légende), hauteur de la ligne de base
    -corps à +0,25 corps ; l'échantillon de couleur fait 16 px de large sur 2 px de haut.
    """

    PHRASE = LeBandeauTientDansLaPlanche.PHRASE

    @staticmethod
    def _boites(svg):
        boites = []
        for x, y, taille, texte in re.findall(
                r'<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)"[^>]*>([^<]+)</text>', svg):
            x, y, taille = float(x), float(y), float(taille)
            boites.append((texte, x, y - taille, x + 0.6 * taille * len(texte), y + 0.25 * taille))
        return boites

    @staticmethod
    def _chevauchent(a, b):
        return a[1] < b[3] and b[1] < a[3] and a[2] < b[4] and b[2] < a[4]

    def _verifier(self, entree, nombre, blocs=None):
        couleurs = [("Chaîne %d" % (i + 1), "rgb(%d, 10, 10)" % (i * 20)) for i in range(nombre)]
        svg = rendre_schema(entree, concevoir(entree), bandeau=self.PHRASE, couleurs_chaines=couleurs,
                            blocs=blocs)
        boites = self._boites(svg)
        bandeau = [b for b in boites if b[0] in self.PHRASE or b[0] in self.PHRASE.replace("'", "&#x27;")]
        legende = [b for b in boites if b[0].startswith("Chaîne ")]
        self.assertEqual(len(legende), nombre)
        self.assertGreater(len(bandeau), 1)
        for b in bandeau:
            for g in legende:
                self.assertFalse(self._chevauchent(b, g), (b, g))
        for g in legende:  # l'échantillon de couleur, à gauche du libellé
            echantillon = ("", g[1] - 20.0, g[4] - 12.0, g[1] - 4.0, g[4] - 8.0)
            for b in bandeau:
                self.assertFalse(self._chevauchent(b, echantillon), (b, g))
        return float(re.search(r'viewBox="0 0 ([\d.]+)', svg).group(1))

    def test_a4_avec_1_2_4_et_8_chaines(self):
        largeurs = {self._verifier(_mono_reseau(), n) for n in (1, 2, 4, 8)}
        self.assertEqual(largeurs, {FORMAT_A4_PAYSAGE[0]})

    def test_a3_avec_1_2_4_et_8_chaines(self):
        entree = _triphase_deux_pans()
        blocs = blocs_du_schema(entree, concevoir(entree)) + tuple(
            Bloc("extra%d" % i, "Extra", "d") for i in range(6))
        largeurs = {self._verifier(entree, n, blocs=blocs) for n in (1, 2, 4, 8)}
        self.assertEqual(largeurs, {FORMAT_A3_PAYSAGE[0]})


class UneReferenceDeModeleNEstJamaisCoupee(unittest.TestCase):
    """C5 (critique lot 22, cf7608140) — un titre de bloc porte souvent la
    RÉFÉRENCE d'un matériel : elle ne se coupe qu'à une espace ou après un
    tiret, passe à la ligne, et rien n'en est perdu (aucune ellipse). Si rien
    ne tient dans la boîte, c'est la taille du titre qui baisse."""

    REFERENCES = ('Huawei SUN2000-100KTL-M2-EU',
                  'Trina Vertex N TSM-NEG21C.20 700W',
                  'Canadian Solar CS7N-665MB-AG 665 W',
                  'Jinko Tiger Neo JKM575N-72HL4-BDV',
                  'Module bifacial Jinko Tiger Neo type N monocristallin 575 Wc',
                  'A' * 30)

    @staticmethod
    def _recompose(lignes):
        texte = lignes[0]
        for ligne in lignes[1:]:
            texte += ligne if texte.endswith('-') else ' ' + ligne
        return texte

    def test_rien_n_est_perdu_et_la_coupe_tombe_a_une_espace_ou_un_tiret(self):
        from core.electrique.schema import _lignes_titre
        for titre in self.REFERENCES:
            lignes = _lignes_titre(titre)
            self.assertLessEqual(len(lignes), 2, titre)
            self.assertFalse(any('…' in ligne for ligne in lignes), lignes)
            self.assertEqual(self._recompose(lignes), titre, lignes)

    def test_chaque_ligne_tient_dans_la_boite_a_la_taille_rendue(self):
        from core.electrique.schema import (_LARGEUR_TITRE, _TAILLE_TITRE,
                                            _largeur_titre,
                                            _mise_en_page_titre)
        for titre in self.REFERENCES:
            taille, lignes = _mise_en_page_titre(titre)
            self.assertLessEqual(taille, _TAILLE_TITRE, titre)
            for ligne in lignes:
                self.assertLessEqual(_largeur_titre(ligne, taille),
                                     _LARGEUR_TITRE + 1e-6, (titre, taille))

    def test_une_reference_se_coupe_apres_un_tiret_a_la_taille_normale(self):
        from core.electrique.schema import _TAILLE_TITRE, _mise_en_page_titre
        self.assertEqual(_mise_en_page_titre('Huawei SUN2000-100KTL-M2-EU'),
                         (_TAILLE_TITRE, ('Huawei SUN2000-', '100KTL-M2-EU')))

    def test_un_mot_sans_coupe_possible_reduit_la_taille_sans_tronquer(self):
        from core.electrique.schema import _TAILLE_TITRE, _mise_en_page_titre
        taille, lignes = _mise_en_page_titre('A' * 30)
        self.assertEqual(lignes, ('A' * 30,))
        self.assertLess(taille, _TAILLE_TITRE)

    def test_le_svg_du_bloc_porte_la_reference_entiere_a_la_taille_reduite(self):
        from core.electrique.schema import bloc_svg
        svg = bloc_svg(0, 0, Bloc('onduleur', 'A' * 30, ''))
        self.assertIn('>%s</text>' % ('A' * 30), svg)
        self.assertNotIn('font-size="12" font-weight="600"', svg)
        # Un titre qui tient garde son rendu d'avant, à l'octet.
        self.assertIn('font-size="12" font-weight="600"',
                      bloc_svg(0, 0, Bloc('onduleur', 'Onduleur', '')))
