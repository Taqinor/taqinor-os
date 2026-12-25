# -*- coding: utf-8 -*-
"""QJR608 — deux wattages de repli NOMMÉS, un propriétaire chacun.

* ``domain.lignes.LAYOUT_WATT_REPLI = 550`` — le repli d'un layout (ou d'une
  composition) qui ne dit aucun wattage ;
* ``domain.taille._AUTO_PANEL_WATT = 710`` — le panneau catalogue par défaut.

Les deux valeurs ne sont PAS unifiées (entrées différentes). La garde AST :
dans ``apps/ventes/{domain,views}``, chaque littéral n'apparaît qu'UNE fois —
sa définition.

D-ACAL-169 (rejeu) — le panneau par défaut DÉSIGNÉ et le devis automatique
(classes en fin de module) : 715 Wc désigné (fiche Isc 22,30 A), le couple
panneau / onduleur (PVCOMPAT) le juge incompatible avec les 5 kW (22,0 A
publiés par entrée) et compose le 710 ; la raison est nommée et servie. Rejeu 2 :
la phrase que la liste des panneaux du calepinage affiche quand un pan neuf ne
part pas du panneau par défaut.

Run :
    python manage.py test apps.ventes.tests.test_watt_defauts_uniques -v 2
"""
import ast
from decimal import Decimal
from pathlib import Path

from django.test import SimpleTestCase

from apps.ventes.tests.test_pvcompat_verdicts import (
    _batterie, _FausseFiche, _FauxProduit, _onduleur, _onduleur_5k_mono, _panneau_710)

VENTES = Path(__file__).resolve().parents[1]


def _occurrences(valeur):
    trouves = []
    for dossier in ('domain', 'views'):
        for fichier in sorted((VENTES / dossier).rglob('*.py')):
            arbre = ast.parse(fichier.read_text(encoding='utf-8'))
            for noeud in ast.walk(arbre):
                if (isinstance(noeud, ast.Constant)
                        and not isinstance(noeud.value, bool)
                        and noeud.value in (valeur, float(valeur),
                                            str(valeur))):
                    trouves.append('%s:%s' % (
                        fichier.relative_to(VENTES).as_posix(), noeud.lineno))
    return trouves


class DeuxWattagesNommes(SimpleTestCase):

    def test_550_defini_une_fois_dans_lignes(self):
        occ = _occurrences(550)
        self.assertEqual(len(occ), 1, occ)
        self.assertTrue(occ[0].startswith('domain/lignes.py:'), occ)

    def test_710_defini_une_fois_dans_taille(self):
        occ = _occurrences(710)
        self.assertEqual(len(occ), 1, occ)
        self.assertTrue(occ[0].startswith('domain/taille.py:'), occ)

    def test_valeurs_inchangees(self):
        from apps.ventes.domain.lignes import (
            CIBLE_WATT_DEFAUT, LAYOUT_WATT_REPLI)
        from apps.ventes.domain.taille import _AUTO_PANEL_WATT
        self.assertEqual(LAYOUT_WATT_REPLI, 550)
        self.assertEqual(CIBLE_WATT_DEFAUT, LAYOUT_WATT_REPLI)
        self.assertEqual(_AUTO_PANEL_WATT, 710)


# ── D-ACAL-169 — le panneau PAR DÉFAUT des choix automatiques ────────────────
# « always use 715w everywhere » : la puissance ET le produit viennent du
# panneau désigné au stock, jamais d'un littéral ; sans désigné, la règle
# d'aujourd'hui est rendue telle quelle (710 Wc, rien n'est dit).
from types import SimpleNamespace  # noqa: E402 — bloc D-ACAL-169 (D-ENF22)
from unittest import mock  # noqa: E402 — bloc D-ACAL-169 (D-ENF22)

_RESUME = 'apps.stock.selectors_panneau_defaut.resume_panneau_par_defaut'


def _resume(source='designe', produit_id=42, nom='Panneau Longi 715W', pmax_wc=715, motif=None):
    if source != 'designe':
        produit_id = nom = pmax_wc = None
    return {'produit_id': produit_id, 'nom': nom, 'pmax_wc': pmax_wc, 'source': source, 'motif': motif}


def _auto(resume=None):
    from apps.ventes.domain.panneau_defaut import panneau_auto
    with mock.patch(_RESUME, return_value=resume or _resume()):
        return panneau_auto(SimpleNamespace(pk=1))


def _produit(pk, nom, prix='1000'):
    return SimpleNamespace(pk=pk, id=pk, nom=nom, prix_vente=prix, is_archived=False, categorie=None,
                           fiche_technique=None, role_devis=None)


class PanneauAutoDuStock(SimpleTestCase):
    """``panneau_defaut.panneau_auto`` : UNE lecture du résumé du stock."""

    def test_designe_donne_son_produit_et_sa_puissance(self):
        auto = _auto()
        self.assertEqual((auto.produit_id, auto.watt, auto.motif, auto.source), (42, 715, None, 'designe'))
        self.assertEqual(auto.prefere(715), 42)
        self.assertEqual(auto.prefere(715.0), 42)

    def test_aucun_designe_rend_la_regle_d_aujourd_hui_sans_rien_dire(self):
        from apps.ventes.domain.taille import _AUTO_PANEL_WATT
        auto = _auto(_resume(source='aucun', motif="Aucun panneau par défaut n'est désigné : x."))
        self.assertEqual((auto.produit_id, auto.watt, auto.motif), (None, _AUTO_PANEL_WATT, None))
        self.assertIsNone(auto.prefere(_AUTO_PANEL_WATT))

    def test_designe_inutilisable_rend_la_regle_d_aujourd_hui_et_dit_pourquoi(self):
        from apps.ventes.domain.taille import _AUTO_PANEL_WATT
        for source in ('archive', 'sans_prix', 'pas_un_panneau', 'watt_contradictoire'):
            with self.subTest(source=source):
                auto = _auto(_resume(source=source, motif='Le panneau désigné est %s.' % source))
                self.assertEqual((auto.produit_id, auto.watt), (None, _AUTO_PANEL_WATT))
                self.assertEqual(auto.motif, 'Le panneau désigné est %s.' % source)
                self.assertIsNone(auto.prefere(715))

    def test_designe_sans_puissance_lisible_n_est_jamais_compose_a_710(self):
        from apps.ventes.domain.taille import _AUTO_PANEL_WATT
        auto = _auto(_resume(pmax_wc=None))
        self.assertEqual((auto.produit_id, auto.watt, auto.source), (None, _AUTO_PANEL_WATT, 'refuse'))
        self.assertIn('Panneau Longi 715W', auto.motif)

    def test_une_puissance_tapee_garde_la_regle_d_aujourd_hui(self):
        auto = _auto()
        self.assertIsNone(auto.prefere(550))
        self.assertIsNone(auto.prefere(None))

    def test_sans_societe_ni_stock_lisible_rien_ne_change(self):
        from apps.ventes.domain.panneau_defaut import aucun_panneau_auto, panneau_auto
        self.assertEqual(panneau_auto(None), aucun_panneau_auto())
        with mock.patch(_RESUME, side_effect=ValueError('stock illisible')), \
                self.assertLogs('apps.ventes.domain.panneau_defaut', level='WARNING'):
            self.assertEqual(panneau_auto(SimpleNamespace(pk=1)), aucun_panneau_auto())

    def test_resume_servi_a_l_ecran(self):
        self.assertEqual(_auto().resume(), {
            'produit_id': 42, 'nom': 'Panneau Longi 715W', 'pmax_wc': 715, 'source': 'designe', 'motif': None})
        refuse = _auto().refus('la composition', 'raison').resume()
        self.assertEqual((refuse['produit_id'], refuse['pmax_wc'], refuse['source']), (None, None, 'refuse'))
        self.assertIn('la composition (raison)', refuse['motif'])


class LaCompositionAccepteLePanneauParDefaut(SimpleTestCase):
    """``panneau_auto_composition`` : l'acceptation de la composition résidentielle."""

    def _auto(self, catalogue, marques=None, resume=None):
        from apps.ventes.domain.panneau_defaut import panneau_auto_composition
        reglages = SimpleNamespace(catalogue=catalogue, marques=marques or {}, ordre_lignes=None)
        with mock.patch(_RESUME, return_value=resume or _resume()):
            return panneau_auto_composition(SimpleNamespace(pk=1), reglages=reglages)

    def test_au_catalogue_tarife_et_classe_panneau(self):
        auto = self._auto([_produit(42, 'Panneau Longi 715W')])
        self.assertEqual((auto.produit_id, auto.watt), (42, 715))

    def test_le_watt_vient_de_la_lecture_de_la_composition(self):
        # Contrat du stock : chaque moteur lit le watt du produit à SA façon (ici le nom).
        auto = self._auto([_produit(42, 'Panneau Longi 715W')], resume=_resume(pmax_wc=716))
        self.assertEqual(auto.watt, 715)
        sans_watt_au_nom = self._auto([_produit(42, 'Panneau Longi bifacial')], resume=_resume(pmax_wc=716))
        self.assertEqual(sans_watt_au_nom.watt, 716)

    def test_absent_ou_non_tarife_regle_d_aujourd_hui_dite(self):
        from apps.ventes.domain.taille import _AUTO_PANEL_WATT
        for catalogue in ([], [_produit(42, 'Panneau Longi 715W', prix=None)]):
            with self.subTest(catalogue=catalogue):
                auto = self._auto(catalogue)
                self.assertEqual((auto.produit_id, auto.watt, auto.source), (None, _AUTO_PANEL_WATT, 'refuse'))
                self.assertIn('la composition', auto.motif)

    def test_marque_epinglee_differente_regle_d_aujourd_hui_dite(self):
        auto = self._auto([_produit(42, 'Panneau Longi 715W')], marques={'panneau': 'Jinko'})
        self.assertIsNone(auto.produit_id)
        self.assertIn('« Jinko »', auto.motif)


class LeChoixDuPanneauDeLaComposition(SimpleTestCase):
    """``composition_residentielle._choisir_panneau`` — ``prefere_id``."""

    POOL = [_produit(7, 'Panneau Canadien Solar 715W'), _produit(42, 'Panneau Longi 715W'),
            _produit(9, 'Panneau Jinko 550W')]

    def test_sans_prefere_le_choix_d_aujourd_hui(self):
        from apps.ventes.domain.composition_residentielle import _choisir_panneau
        self.assertEqual(_choisir_panneau(self.POOL, 715)[2].pk, 7)  # « Canadien » gagne l'égalité
        self.assertEqual(_choisir_panneau(self.POOL, 715, None)[2].pk, 7)

    def test_le_panneau_par_defaut_passe_devant_a_sa_puissance(self):
        from apps.ventes.domain.composition_residentielle import _choisir_panneau
        tries, exacts, panneau = _choisir_panneau(self.POOL, 715, 42)
        self.assertEqual(panneau.pk, 42)
        self.assertEqual(sorted(c[1].pk for c in exacts), [7, 42])  # replis PVCOMPAT inchangés
        self.assertEqual(len(tries), 3)

    def test_hors_vivier_le_choix_d_aujourd_hui(self):
        from apps.ventes.domain.composition_residentielle import _choisir_panneau
        self.assertEqual(_choisir_panneau(self.POOL, 715, 999)[2].pk, 7)


class LeChoixDesMoteursCiEtPompage(SimpleTestCase):
    """``panneau_defaut.choisir_avec_defaut`` — l'acceptation propre au moteur."""

    CANDIDATS = [((True, True, 720.0, -1), _produit(1, 'Panneau 720W'), {}),
                 ((True, True, 715.0, -42), _produit(42, 'Panneau Longi 715W'), {}),
                 ((False, True, 0, -5), _produit(5, 'Panneau 600W'), {})]

    def test_accepte_le_designe(self):
        from apps.ventes.domain.panneau_defaut import choisir_avec_defaut
        choisi, motif = choisir_avec_defaut(_auto(), self.CANDIDATS, lambda c: c[0] and c[1],
                                            moteur='m', raison='r')
        self.assertEqual((choisi[1].pk, motif), (42, None))

    def test_refuse_par_le_moteur_regle_d_aujourd_hui_dite(self):
        from apps.ventes.domain.panneau_defaut import choisir_avec_defaut
        choisi, motif = choisir_avec_defaut(_auto(_resume(produit_id=5, nom='Panneau 600W')),
                                            self.CANDIDATS, lambda c: c[0] and c[1], moteur='m', raison='r')
        self.assertIsNone(choisi)
        self.assertIn('m (r)', motif)
        choisi, motif = choisir_avec_defaut(_auto(_resume(produit_id=77)), self.CANDIDATS,
                                            lambda c: True, moteur='m', raison='r')
        self.assertIsNone(choisi)
        self.assertIn('absent', motif)

    def test_sans_designe_rien_ne_change(self):
        from apps.ventes.domain.panneau_defaut import aucun_panneau_auto, choisir_avec_defaut
        self.assertEqual(choisir_avec_defaut(None, self.CANDIDATS, bool, moteur='m', raison='r'), (None, None))
        self.assertEqual(choisir_avec_defaut(aucun_panneau_auto(), self.CANDIDATS, bool, moteur='m', raison='r'),
                         (None, None))
        motif = 'Le panneau désigné « X » est archivé : x.'
        self.assertEqual(choisir_avec_defaut(_auto(_resume(source='archive', motif=motif)), self.CANDIDATS, bool,
                                             moteur='m', raison='r'), (None, motif))


class LeDevisExistantLitSonProprePanneau(SimpleTestCase):
    """LA RÈGLE (``panneau_defaut``) : un devis EXISTANT se calcule sur SA ligne panneau (brouillon), jamais sur le
    défaut ni sur 710 ; un devis envoyé garde le calcul d'aujourd'hui."""

    LIGNE = 'apps.ventes.domain.geometrie._produit_panneau_du_devis'

    def _du_devis(self, devis, produit=_produit(7, 'Panneau Jinko 550W')):
        from apps.ventes.domain.panneau_defaut import panneau_du_devis
        with mock.patch(self.LIGNE, return_value=produit), mock.patch(_RESUME, return_value=_resume()):
            return panneau_du_devis(devis)

    def test_brouillon_sa_ligne_panneau(self):
        auto = self._du_devis(SimpleNamespace(pk=3, statut='brouillon'))
        self.assertEqual((auto.produit_id, auto.watt, auto.source), (7, 550, 'devis'))
        self.assertEqual(auto.prefere(550), 7)

    def test_envoye_accepte_ou_sans_ligne_la_regle_d_aujourd_hui(self):
        from apps.ventes.domain.panneau_defaut import aucun_panneau_auto
        for statut in ('envoye', 'accepte', 'refuse', 'expire'):
            with self.subTest(statut=statut):
                self.assertEqual(self._du_devis(SimpleNamespace(pk=3, statut=statut)), aucun_panneau_auto())
        self.assertEqual(self._du_devis(SimpleNamespace(pk=3, statut='brouillon'), produit=None),
                         aucun_panneau_auto())

    def test_un_seul_predicat_devis_a_naitre(self):
        from apps.ventes.domain.panneau_defaut import devis_a_naitre, panneau_du_contexte
        self.assertTrue(devis_a_naitre(None))
        self.assertTrue(devis_a_naitre(SimpleNamespace(pk=None, statut='brouillon')))
        self.assertFalse(devis_a_naitre(SimpleNamespace(pk=3, statut='brouillon')))
        reglages = SimpleNamespace(catalogue=[_produit(42, 'Panneau Longi 715W')], marques={}, ordre_lignes=None)
        with mock.patch(self.LIGNE, return_value=_produit(7, 'Panneau Jinko 550W')), \
                mock.patch(_RESUME, return_value=_resume()):
            neuf = panneau_du_contexte(SimpleNamespace(pk=1), SimpleNamespace(pk=None), reglages=reglages)
            existant = panneau_du_contexte(SimpleNamespace(pk=1), SimpleNamespace(pk=3, statut='brouillon'),
                                           reglages=reglages)
        self.assertEqual((neuf.produit_id, neuf.watt), (42, 715))
        self.assertEqual((existant.produit_id, existant.watt), (7, 550))

    def test_le_moteur_qui_refuse_le_panneau_du_devis_le_dit(self):
        auto = self._du_devis(SimpleNamespace(pk=3, statut='brouillon'))
        self.assertIn('Le panneau du devis « Panneau Jinko 550W »', auto.refus("l'étude C&I", 'r').motif)


class LeMoteurHoraireRecoitLePanneauDuDevis(SimpleTestCase):
    """Revue 3 — ``taille._panneaux_dimensionnement_horaire(panneau=…)`` le transmet au balayage ; sans lui
    (devis à naître) l'appel au balayage est celui d'aujourd'hui, au mot près."""

    def _appel(self, **kw):
        from apps.ventes.domain.taille import _panneaux_dimensionnement_horaire
        entrees = SimpleNamespace(
            company=None, conso_kwh_mensuelles=[300] * 12, ville='Casablanca', lat=None, lon=None,
            occupation=None, equipements=None, source_conso='kwh', jour_reference=None, gamme_nom_devis=None,
            tranches=None, charges_fixes_mad=None, hors_reseau=False)
        reco = {'recommandation': {'panneaux': 8, 'panel_watt': 710}, 'recommandation_avec': None}
        with mock.patch('apps.ventes.domain.entrees.entrees_depuis_lead', return_value=entrees), \
                mock.patch('apps.ventes.dimensionnement.recommander_taille', return_value=reco) as moteur:
            resultat = _panneaux_dimensionnement_horaire(lead=object(), company=None, phase=None, **kw)
        return resultat, moteur.call_args.kwargs

    def test_sans_panneau_l_appel_d_aujourd_hui(self):
        resultat, kwargs = self._appel()
        self.assertEqual(tuple(resultat)[:2], (8, 710))
        self.assertNotIn('panneau', kwargs)

    def test_le_panneau_du_devis_va_au_balayage(self):
        from apps.ventes.domain.panneau_defaut import PanneauAuto
        panneau = PanneauAuto(produit_id=7, watt=550, nom='Panneau Jinko 550W', source='devis')
        _resultat, kwargs = self._appel(panneau=panneau)
        self.assertIs(kwargs['panneau'], panneau)


class AucunLitteral715(SimpleTestCase):
    """La puissance du panneau par défaut vient du produit désigné, jamais d'un littéral."""

    def test_715_jamais_ecrit_dans_domain_ni_views(self):
        self.assertEqual(_occurrences(715), [])


# ── D-ACAL-169 (c), fondateur 27/11/2026 — la marque épinglée gagne PARTOUT ──
# Le résidentiel refusait déjà un panneau par défaut d'une autre marque que celle épinglée sur la gamme ; l'étude
# C&I et l'étude de pompage le refusent aussi, avec la MÊME phrase, et retiennent un panneau de la marque.
_MARQUE = 'apps.ventes.domain.catalogue.marque_preferee'


def _pour_etude(marque, devis=None, resume=None):
    from apps.ventes.domain.panneau_defaut import panneau_pour_etude
    with mock.patch(_RESUME, return_value=resume or _resume()), mock.patch(_MARQUE, return_value=marque):
        return panneau_pour_etude(SimpleNamespace(pk=1), devis)


class LaMarqueEpingleeGagneDansLesEtudes(SimpleTestCase):
    """``panneau_pour_etude`` + la sélection RÉELLE de chaque étude (``etude_ci_module.module_ci_retenu``,
    ``pompage.lire_catalogue``) ; fiches et catalogue simulés (aucune base)."""

    REFUS = 'la marque épinglée des panneaux est « Jinko »'
    COMPLETE = {'vmp_v': 41.0, 'voc_v': 49.0, 'isc_a': 18.0, 'imp_a': 17.0,
                'temp_coeff_voc_pct_c': None, 'temp_coeff_pmax_pct_c': None}

    @staticmethod
    def _produits(jinko=True, prix_jinko='1500'):
        from decimal import Decimal

        def produit(pk, nom, marque, prix='1500'):
            return SimpleNamespace(pk=pk, id=pk, nom=nom, sku='', marque=marque,
                                   prix_vente=Decimal(prix) if prix else None,
                                   role_devis='panneau', tva=None, paliers_prix_vente=[])
        produits = [produit(42, 'Panneau Longi 715W', 'Longi'), produit(1, 'Panneau Trina 720W', 'Trina')]
        if jinko:
            produits.insert(1, produit(9, 'Panneau Jinko 600W', 'Jinko', prix_jinko))
        return produits

    def _ci(self, marque, **catalogue):
        from apps.ventes.domain.etude_ci_module import module_ci_retenu
        pmax = {42: 715, 9: 600, 1: 720}
        alertes = []
        with mock.patch('apps.stock.selectors.specs_for_produit', side_effect=lambda p: {'pmax_wc': pmax[p.pk]}), \
                mock.patch('apps.calepinage.services.chaines.specs_module', return_value=(None, [])):
            module, _spec = module_ci_retenu({p.pk: p for p in self._produits(**catalogue)},
                                             panneau_defaut=_pour_etude(marque), alertes=alertes)
        return module['produit'], [a['message'] for a in alertes if a['code'] == 'panneau_par_defaut']

    def _pompage(self, marque, **catalogue):
        from apps.ventes.domain import pompage
        pmax = {42: 715.0, 9: 600.0, 1: 720.0}
        alertes = []
        with mock.patch('apps.stock.selectors.produits_pompage', return_value=[]), \
                mock.patch('apps.ventes.domain.catalogue.catalogue_de_la_societe',
                           return_value=self._produits(**catalogue)), \
                mock.patch.object(pompage, '_specs_module', side_effect=lambda p: dict(self.COMPLETE,
                                                                                       pmax_wc=pmax[p.pk])):
            catalogue = pompage.lire_catalogue(object(), panneau_defaut=_pour_etude(marque), alertes=alertes)
        return catalogue['panneau']['id'], [a['message'] for a in alertes if a['code'] == 'panneau_par_defaut']

    def test_marque_epinglee_autre_le_defaut_n_est_pas_retenu_et_c_est_dit(self):
        for etude, moteur in ((self._ci, "l'étude C&I"), (self._pompage, "l'étude de pompage")):
            with self.subTest(moteur=moteur):
                retenu, motifs = etude('Jinko')
                self.assertEqual(retenu, 9)  # le panneau de la marque épinglée, jamais le 715 W Longi
                self.assertEqual(len(motifs), 1, motifs)
                self.assertIn('« Panneau Longi 715W »', motifs[0])
                self.assertIn(moteur, motifs[0])
                self.assertEqual(motifs[0], "Le panneau par défaut « Panneau Longi 715W » n'est pas retenu par %s "
                                            "(%s) : le panneau « Panneau Jinko 600W » de cette marque est retenu."
                                 % (moteur, self.REFUS))

    # Revue 16 (A1) — aucun panneau UTILISABLE de la marque épinglée (aucun au catalogue, ou aucun que l'étude
    # accepte : un panneau sans prix ne se chiffre jamais d'office) : le panneau par défaut est retenu, et la
    # phrase le dit — jamais « n'est pas retenu » sur une étude qui le retient.
    ABSENTE = ("Aucun panneau de la marque épinglée « Jinko » n'est utilisable par {moteur} (absent du "
               "catalogue, ou {raison}) : le panneau par défaut « Panneau Longi 715W » est retenu.")
    RAISONS = {"l'étude C&I": 'Pmax non publiée ou prix de vente absent',
               "l'étude de pompage": 'prix de vente absent ou fiche électrique incomplète'}

    def test_aucun_panneau_utilisable_de_la_marque_le_defaut_est_retenu_et_c_est_dit(self):
        for etude, moteur in ((self._ci, "l'étude C&I"), (self._pompage, "l'étude de pompage")):
            for catalogue in ({'jinko': False}, {'prix_jinko': None}):
                with self.subTest(moteur=moteur, **catalogue):
                    retenu, motifs = etude('Jinko', **catalogue)
                    self.assertEqual(retenu, 42)
                    self.assertEqual(motifs, [self.ABSENTE.format(moteur=moteur, raison=self.RAISONS[moteur])])

    def test_sans_marque_ou_de_la_marque_du_defaut_rien_ne_change(self):
        for etude in (self._ci, self._pompage):
            for marque in (None, '', 'Longi', 'longi '):
                with self.subTest(etude=etude.__name__, marque=marque):
                    self.assertEqual(etude(marque), (42, []))

    def test_sans_marque_le_panneau_d_aujourd_hui_a_l_identique(self):
        from apps.ventes.domain.panneau_defaut import panneau_auto
        with mock.patch(_RESUME, return_value=_resume()):
            aujourd_hui = panneau_auto(SimpleNamespace(pk=1))
        self.assertEqual(_pour_etude(None), aujourd_hui)
        self.assertEqual(getattr(_pour_etude('Jinko'), 'marque', None), 'Jinko')

    def test_un_devis_existant_garde_son_panneau_sans_marque(self):
        from apps.ventes.domain.panneau_defaut import aucun_panneau_auto
        ligne = 'apps.ventes.domain.geometrie._produit_panneau_du_devis'
        with mock.patch(ligne, return_value=_produit(7, 'Panneau Longi 550W')):
            brouillon = _pour_etude('Jinko', SimpleNamespace(pk=3, statut='brouillon'))
            envoye = _pour_etude('Jinko', SimpleNamespace(pk=3, statut='envoye'))
        self.assertEqual((brouillon.produit_id, brouillon.watt, getattr(brouillon, 'marque', None)), (7, 550, None))
        self.assertEqual(envoye, aucun_panneau_auto())

    def test_la_meme_phrase_qu_en_residentiel(self):
        from apps.ventes.domain.panneau_defaut import panneau_auto_composition
        reglages = SimpleNamespace(catalogue=[_produit(42, 'Panneau Longi 715W')], marques={'panneau': 'Jinko'},
                                   ordre_lignes=None)
        with mock.patch(_RESUME, return_value=_resume()):
            residentiel = panneau_auto_composition(SimpleNamespace(pk=1), reglages=reglages)
        self.assertIn(self.REFUS, residentiel.motif)


class _MarqueEpingleeDeBout:
    """Les points d'entrée RÉELS (``POST etude-ci/preview`` → ``etude_ci.etudier_ci``, ``POST
    etude-pompage/preview`` → ``pompage.etudier_pompage``) : le panneau des fixtures (« Panneau 710W », marque
    Longi) est le panneau par défaut ; un panneau Jinko 700W tarifé à fiche complète est au catalogue."""

    @classmethod
    def _ajouter_jinko(cls):
        from decimal import Decimal

        from apps.stock.models import FicheTechnique, Produit
        Produit.objects.filter(pk=cls.panneau.pk).update(panneau_par_defaut=True, marque='Longi')
        cls.jinko = Produit.objects.create(company=cls.co, nom='Panneau Jinko 700W', marque='Jinko',
                                           prix_vente=Decimal('1200'), prix_achat=Decimal('600'))
        FicheTechnique.objects.create(
            company=cls.co, produit=cls.jinko, type_fiche='module', pmax_wc=Decimal('700'), vmp_v=Decimal('40'),
            voc_v=Decimal('48'), isc_a=Decimal('18'), imp_a=Decimal('17'))

    def _epingler(self, marque):
        from apps.ventes.models import ParametresGammes
        ParametresGammes.objects.update_or_create(company=self.co, defaults={'marques': {
            ParametresGammes.SLOT_ESSENTIELLE: {'panneau': marque}}})

    def _etude(self):
        """``(id du produit de LA ligne panneau servie, motifs panneau_par_defaut)`` — :meth:`_ligne_panneau`."""
        data = self.post(self.corps())
        motifs = [a.get('message') for a in data.get('alertes') or [] if a.get('code') == 'panneau_par_defaut']
        return self._ligne_panneau(data)['produit'], motifs

    def test_marque_epinglee_autre_le_defaut_n_est_pas_retenu(self):
        self._epingler('Jinko')
        retenu, motifs = self._etude()
        self.assertEqual(retenu, self.jinko.pk)
        self.assertEqual(len(motifs), 1, motifs)
        self.assertIn('la marque épinglée des panneaux est « Jinko »', motifs[0])

    def test_sans_marque_ou_de_la_marque_du_defaut_le_defaut_reste(self):
        for marque in (None, 'Longi'):
            with self.subTest(marque=marque):
                if marque:
                    self._epingler(marque)
                retenu, motifs = self._etude()
                self.assertEqual(retenu, self.panneau.pk)
                self.assertEqual(motifs, [])


from apps.ventes.tests import test_agr121_etude_pompage_preview as _pompage_t  # noqa: E402 — bloc D-ACAL-169 (D-ENF22)
from apps.ventes.tests import test_ciq118_etude_ci_preview as _ci_t  # noqa: E402 — bloc D-ACAL-169 (D-ENF22)

_BasePompage, _BaseCi = _pompage_t._Base, _ci_t._Base


class EtudeCiMarqueEpinglee(_MarqueEpingleeDeBout, _BaseCi):

    @staticmethod
    def _ligne_panneau(data):
        # ``moteur_ci.composition`` : la ligne ``role == 'panneau'`` porte ``produit``.
        return next(ligne for ligne in data['composition']['lignes'] if ligne['role'] == 'panneau')

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls._ajouter_jinko()


class EtudePompageMarqueEpinglee(_MarqueEpingleeDeBout, _BasePompage):

    @staticmethod
    def _ligne_panneau(data):
        # ``core.pompage.kit._ligne`` : la ligne ``inclus`` ``cle == 'panneaux'`` porte ``produit``.
        return next(ligne for ligne in data['kit']['inclus'] if ligne['cle'] == 'panneaux')

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls._ajouter_jinko()


# --- D-ACAL-169 (rejeu) : le panneau par défaut désigné, le devis automatique et la liste du calepinage ---

DESIGNE_ID = 1165
NOM_715 = 'Panneau Canadien Solar 715W'
#: D-ACAL-169 (rejeu 3) — la phrase attendue sur la pile du rejeu (715 W, Isc 22,30 A ; Huawei 5 kW, 22,0 A).
PHRASE_715_HUAWEI = ("Module du devis : Panneau Canadien Solar 710W. Le panneau par défaut (Panneau Canadien Solar "
                     "715W) n'est pas retenu : son courant (22,3 A) dépasse ce qu'une entrée de l'onduleur "
                     "« Onduleur réseau Huawei 5kW Monophasé » accepte (22,0 A). Pour en sortir : choisir un autre "
                     "panneau par défaut ou un autre onduleur.")
_REGLAGES = 'apps.ventes.domain.etape_composer.reglages_de_composition'


def _panneau_715(isc):
    """Le 715 désigné : fiche du rejeu (Isc 22,30 A) ou une fiche qui passe (18,0 A). Stock à 0 :
    la quantité n'est pas un critère."""
    return _FauxProduit(DESIGNE_ID, NOM_715, prix_vente='1200', quantite_stock=0, fiche=_FausseFiche(
        'module', pmax_wc=Decimal('715.00'), voc_v=Decimal('48.50'), vmp_v=Decimal('40.60'),
        isc_a=Decimal(isc), imp_a=Decimal('17.60'), temp_coeff_voc_pct_c=Decimal('-0.250'),
        temp_coeff_pmax_pct_c=Decimal('-0.290'), longueur_mm=2384, largeur_mm=1303))


def _onduleur_reseau_5k():
    """L'onduleur réseau 5 kW mono du rejeu : 22,0 A d'Isc maxi par entrée, 90-560 V, 600 V absolus."""
    return _onduleur(55, 'Onduleur réseau Huawei 5kW Monophasé', ond_ac_kw=Decimal('5.00'), ond_phases=1,
                     ond_mppt_v_min=Decimal('90.0'), ond_mppt_v_max=Decimal('560.0'),
                     ond_v_max_abs=Decimal('600.0'), ond_v_demarrage_v=Decimal('90.0'),
                     ond_i_max_mppt_a=Decimal('22.0'), ond_isc_max_mppt_a=Decimal('22.0'),
                     ond_bat_aucune=True, ond_bat_v_min=None, ond_bat_v_max=None)


def _catalogue(isc):
    return [_panneau_710(pk=1070, nom='Panneau Canadien Solar 710W'), _panneau_715(isc),
            _onduleur_reseau_5k(), _onduleur_5k_mono(), _batterie()]


def _reglages(isc):
    return SimpleNamespace(catalogue=_catalogue(isc), marques={}, ordre_lignes=None)


def _resume_715():
    return {'produit_id': DESIGNE_ID, 'nom': NOM_715, 'pmax_wc': 715, 'source': 'designe', 'motif': None}


class LaCompositionDitPourquoiElleRemplaceLeDefaut(SimpleTestCase):
    """``composition_residentielle`` — le point d'entrée réel des lignes."""

    def _composer(self, isc):
        from apps.ventes.domain.composition_residentielle import composition_residentielle
        avertissements = []
        lignes = composition_residentielle(
            _catalogue(isc), kwc=4.29, panel_watt=715, nb_panneaux=6, avec_batterie=True,
            avertissements=avertissements, panneau_prefere_id=DESIGNE_ID)
        return lignes, [ligne.designation for ligne in lignes]

    def test_eligible_le_designe_est_compose_a_sa_puissance(self):
        lignes, designations = self._composer('18.00')
        self.assertIn(NOM_715, designations)
        self.assertNotIn('Panneau Canadien Solar 710W', designations)
        self.assertIn(DESIGNE_ID, [getattr(ligne.produit, 'pk', None) for ligne in lignes])
        self.assertEqual(lignes.panel_watt_reel, 715)
        self.assertIsNone(lignes.panneau_prefere_refuse)

    def test_incompatible_le_designe_est_remplace_et_la_raison_est_nommee(self):
        lignes, designations = self._composer('22.30')
        self.assertIn('Panneau Canadien Solar 710W', designations)
        self.assertNotIn(NOM_715, designations)
        refus = lignes.panneau_prefere_refuse
        # Rejeu 3 — le refus est STRUCTURÉ : panneau écarté, panneau pris à la place, raison rédigée des valeurs.
        self.assertEqual((refus['defaut'], refus['retenu']), (NOM_715, 'Panneau Canadien Solar 710W'))
        self.assertEqual(refus['cause'], "son courant (22,3 A) dépasse ce qu'une entrée de l'onduleur "
                                         "« Onduleur hybride Deye 5kW Monophasé » accepte (22,0 A)")


class LeDevisAutomatiqueDitPourquoiLeDefautNEstPasRetenu(SimpleTestCase):
    """``decisions.decider_taille_residentielle`` — le moteur horaire dimensionne sur la sonde réelle
    (``sonder_wattage`` → composition) ; la décision sert la raison au vendeur (journal ``alertes``)."""

    def _decider(self, isc):
        from apps.ventes.conception.decisions import decider_taille_residentielle
        from apps.ventes.domain.etape_composer import contexte_sonde_neuf, sonder_wattage
        reglages = _reglages(isc)

        def dimensionner(*, lead, company, phase):
            # Le balayage de tailles : sonde du contexte NEUF (panneau par défaut), comme balayer_tailles.
            watt = sonder_wattage(contexte_sonde_neuf(company=company, reglages=reglages, phase=phase))
            return 6, watt, 'moteur_horaire', None

        lead = SimpleNamespace(taille_souhaitee_kwc=None, batterie_souhaitee='sans', phase='')
        with mock.patch(_RESUME, return_value=_resume_715()), \
                mock.patch(_REGLAGES, return_value=reglages), \
                mock.patch('apps.ventes.etude_horaire.controle_kwh_declare_du_lead', return_value=None), \
                mock.patch('apps.ventes.domain.taille.phase_et_isolement_du_lead', return_value=(None, False)), \
                mock.patch('apps.ventes.domain.geometrie.zone_toit_depuis_contour', return_value=None):
            return decider_taille_residentielle(lead=lead, company=SimpleNamespace(pk=1),
                                                dimensionner=dimensionner)

    def _alertes(self, decision):
        return [a for a in decision.journal.get('alertes', []) if a.get('code') == 'panneau_par_defaut']

    def test_eligible_le_devis_automatique_retient_le_designe(self):
        decision = self._decider('18.00')
        self.assertEqual((decision.watt, decision.panneau_prefere_id), (715, DESIGNE_ID))
        self.assertEqual(self._alertes(decision), [])

    def test_incompatible_regle_d_aujourd_hui_et_raison_servie(self):
        decision = self._decider('22.30')
        self.assertEqual((decision.watt, decision.panneau_prefere_id), (710, None))
        alertes = self._alertes(decision)
        self.assertEqual(len(alertes), 1, decision.journal)
        # Rejeu 3 — LA phrase de la liste des panneaux (même fonction) : les deux panneaux, l'onduleur testé
        # par le devis sans batterie, le courant et la limite, une sortie possible (une seule chaîne).
        self.assertEqual(alertes[0]['message'], PHRASE_715_HUAWEI)


class LaListeDesPanneauxDitPourquoiLeDepartNEstPasLeDefaut(SimpleTestCase):
    """D-ACAL-169 (rejeu 2) — ``apps.ventes.services.motif_depart_hors_panneau_par_defaut`` : la phrase que la liste
    des panneaux du calepinage affiche quand un pan neuf part du module de la conception (710 W) et non du panneau
    par défaut (715 W). La raison est celle du devis automatique (même sonde, même composition)."""

    def _motif(self, isc, resume=None, nom_depart='Panneau Canadien Solar 710W', **lien):
        from apps.ventes.services import motif_depart_hors_panneau_par_defaut
        with mock.patch(_RESUME, return_value=resume or _resume_715()), \
                mock.patch(_REGLAGES, return_value=_reglages(isc)), \
                mock.patch('apps.ventes.domain.panneau_ecarte._phase_du_lead', return_value=None):
            return motif_depart_hors_panneau_par_defaut(SimpleNamespace(pk=1), 5, 710.0, nom_depart=nom_depart,
                                                        **lien)

    def test_incompatible_la_raison_electrique_du_devis_automatique(self):
        # Rejeu 3 — UNE phrase simple, celle de l'alerte du devis automatique, mot pour mot.
        self.assertEqual(self._motif('22.30'), PHRASE_715_HUAWEI)

    def test_compatible_la_conception_est_calculee_avec_ce_module(self):
        from apps.ventes.domain.panneau_ecarte import RAISON_CONCEPTION
        self.assertEqual(self._motif('18.00'), "Module du devis : Panneau Canadien Solar 710W. Le panneau par défaut "
                                               "(%s) n'est pas retenu : %s." % (NOM_715, RAISON_CONCEPTION))

    def test_module_sans_devis_lie_la_phrase_nomme_la_conception(self):
        """MODULE — sans aucun devis lié, rien n'est « le module du devis » : « Module de la conception : … »."""
        from apps.ventes.domain.panneau_ecarte import RAISON_CONCEPTION
        suite = (" : Panneau Canadien Solar 710W. Le panneau par défaut (%s) n'est pas retenu : %s."
                 % (NOM_715, RAISON_CONCEPTION))
        self.assertEqual(self._motif('18.00', devis_lie=False), 'Module de la conception' + suite)
        self.assertEqual(self._motif('18.00', devis_lie=True), 'Module du devis' + suite)
        self.assertEqual(self._motif('22.30', devis_lie=False),
                         PHRASE_715_HUAWEI.replace('Module du devis', 'Module de la conception'))

    def test_sans_panneau_designe_aucune_phrase(self):
        aucun = {'produit_id': None, 'nom': None, 'pmax_wc': None, 'source': 'aucun', 'motif': None}
        self.assertIsNone(self._motif('22.30', resume=aucun))


#: Les fragments du diagnostic brut du moteur qui ne doivent jamais atteindre le vendeur.
FRAGMENTS_MOTEUR = ('hors spécification', '→', 'chaîne(s)', 'MPPT', 'Isc', 'maxi admissible')


class LaRaisonDuRefusEstUnePhraseSimple(SimpleTestCase):
    """D-ACAL-169 (rejeu 3) — ``panneau_ecarte.cause_du_refus`` : la raison rédigée des valeurs STRUCTURÉES du
    refus (``compatibilites`` : code du contrôle, valeur mesurée, limite, chaînes sur l'entrée), un modèle par
    sorte de refus, jamais le texte du moteur ; la sortie proposée est toujours un geste possible."""

    ONDULEUR = 'Onduleur réseau Huawei 5kW Monophasé'

    def _cause(self, *refus):
        from apps.ventes.domain.panneau_ecarte import cause_du_refus
        return cause_du_refus(self.ONDULEUR, list(refus))

    def _isc(self, valeur, chaines):
        return {'code': 'CH_ISC_CUMULE_HORS_SPECIFICATION', 'valeur': valeur, 'borne': 22.0,
                'chaines_sur_entree': chaines}

    def _sans_fragment_moteur(self, *textes):
        for texte in textes:
            for fragment in FRAGMENTS_MOTEUR:
                self.assertNotIn(fragment, texte)

    def test_le_verdict_du_couple_porte_les_valeurs_structurees(self):
        from apps.ventes.compatibilites import verdict_panneau_onduleur
        verdict = verdict_panneau_onduleur(_panneau_715('22.30'), _onduleur_reseau_5k())
        self.assertEqual(verdict['statut'], 'incompatible')
        isc = [r for r in verdict['refus'] if r['code'] == 'CH_ISC_CUMULE_HORS_SPECIFICATION']
        self.assertEqual([(round(r['valeur'], 2), r['borne'], r['chaines_sur_entree']) for r in isc][:1],
                         [(22.3, 22.0, 1)])

    def test_une_chaine_jamais_reduire_le_nombre_de_chaines(self):
        cause, sortie = self._cause(self._isc(22.3, 1))
        self.assertEqual(cause, "son courant (22,3 A) dépasse ce qu'une entrée de l'onduleur « %s » accepte (22,0 A)"
                         % self.ONDULEUR)
        self.assertEqual(sortie, 'choisir un autre panneau par défaut ou un autre onduleur')
        self.assertNotIn('réduire', cause + sortie)
        self._sans_fragment_moteur(cause, sortie)

    def test_plusieurs_chaines_sur_l_entree_reduire_est_possible(self):
        cause, sortie = self._cause(self._isc(44.6, 2))
        self.assertIn('2 chaînes', cause)
        self.assertIn('(44,6 A)', cause)
        self.assertTrue(sortie.startswith('réduire le nombre de chaînes sur cette entrée'), sortie)
        self._sans_fragment_moteur(cause, sortie)

    def test_tension_par_grand_froid(self):
        cause, _ = self._cause({'code': 'CH_VOC_FROID_AU_DESSUS_V_MAX', 'valeur': 612.4, 'borne': 600.0,
                                'chaines_sur_entree': None})
        self.assertEqual(cause, "par grand froid, la tension de ses panneaux en série (612,4 V) dépasse ce que "
                                "l'onduleur « %s » supporte (600,0 V)" % self.ONDULEUR)

    def test_fenetre_de_tension_sans_chiffres(self):
        cause, _ = self._cause({'code': 'CH_FENETRE_VIDE', 'valeur': None, 'borne': None,
                                'chaines_sur_entree': None})
        self.assertEqual(cause, "la tension de ses panneaux en série ne tient pas dans la plage de l'onduleur « %s »"
                         % self.ONDULEUR)

    def test_sorte_inconnue_phrase_generique_vraie(self):
        for refus in ([{'code': 'CH_INCONNU_DEMAIN', 'valeur': 1.0, 'borne': 2.0, 'chaines_sur_entree': None}], []):
            with self.subTest(refus=refus):
                cause, sortie = self._cause(*refus)
                self.assertEqual(cause, "il ne se raccorde pas à l'onduleur « %s »" % self.ONDULEUR)
                self.assertEqual(sortie, 'choisir un autre panneau par défaut ou un autre onduleur')

    def test_la_phrase_entiere_de_la_pile_du_rejeu(self):
        from apps.ventes.domain.panneau_ecarte import phrase_panneau_ecarte
        cause, sortie = self._cause(self._isc(22.3, 1))
        phrase = phrase_panneau_ecarte({'defaut': NOM_715, 'retenu': 'Panneau Canadien Solar 710W',
                                        'cause': cause, 'sortie': sortie})
        self.assertEqual(phrase, PHRASE_715_HUAWEI)
        self._sans_fragment_moteur(phrase)
