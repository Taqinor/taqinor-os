# -*- coding: utf-8 -*-
"""CALX233 — les libellés et les repères ÉDITÉS du schéma unifilaire.

CE QUE CE FICHIER ARME
----------------------
1. **Un libellé posé** est persisté sur le calepinage
   (``resultat['sld_edition']``), relu tel quel, et il devient le TITRE du
   bloc — dans ``blocs`` comme dans le SVG.
2. **Un repère posé** suit la même route et se retrouve en ``data-repere``
   du groupe dessiné.
3. **Une clef inconnue est refusée EN LA NOMMANT** : l'édition ne peut pas
   faire apparaître un organe que les protections n'ont pas retenu.
4. **Rien d'autre ne bouge.** Le tableau d'équipements — calibres, sections,
   quantités — est identique avant et après édition, dans le SVG comme dans
   ``lignes_tableau``.
5. **Aucun prix.** La garde de mot-prix du contrat CALX204 est rejouée à
   l'écriture : « prix », « marge », « montant », « MAD », « TVA »,
   « remise » sont refusés dans un libellé comme dans un repère.

``SimpleTestCase`` : aucune base de données. Le pivot est un objet factice
qui porte ``resultat`` (le ``JSONField``) et compte ses ``save()`` — c'est
tout ce que le service touche.

Run :
    python manage.py test apps.calepinage.tests.test_calx233_sld_libelles
"""
from __future__ import annotations

import re

from django.test import SimpleTestCase

from core.electrique import concevoir
from core.electrique.schema import lignes_tableau
from core.electrique.types import (
    EntreeElectrique, GroupePan, SpecModule, SpecOnduleur,
)

from apps.calepinage.services.sld import (
    CLE_EDITION, SldEnConflit, SldRefuse, edition_sld,
    enregistrer_edition_sld, rendu_du_schema,
)

MODULE = SpecModule(vmp_v=34.0, voc_v=41.0, isc_a=13.8, imp_a=13.0,
                    pmax_wc=550.0, temp_coeff_voc_pct_c=-0.27,
                    temp_coeff_pmax_pct_c=-0.35,
                    designation='Canadian Solar 550 Wc')
ONDULEUR = SpecOnduleur(n_mppt=2, mppt_v_min=120.0, mppt_v_max=850.0,
                        v_max_abs=1000.0, i_max_mppt_a=26.0, ac_kw=10.0,
                        v_demarrage_v=90.0,
                        designation='Deye SUN-10K-SG05LP3')

#: Les lignes du TABLEAU d'équipements dans le SVG : le noyau les enveloppe
#: dans ``<g data-repere="…">`` (un bloc dessiné, lui, ouvre sur
#: ``<g data-bloc=``) — le motif ne peut donc pas les confondre.
LIGNES_TABLEAU_SVG = re.compile(r'<g data-repere="[^"]*">.*?</g>')


def _entree():
    return EntreeElectrique(module=MODULE, onduleur=ONDULEUR,
                            groupes=(GroupePan('Sud', 24, 180.0, 15.0),),
                            dc_m=30.0, ac_m=12.0)


class CalepinageFactice:
    """Le pivot RÉDUIT à ce que le service touche : ``resultat`` et ``save``.

    ``pk`` à ``None`` reproduit le calcul hors base (le service ne sauvegarde
    alors pas, comme ``services/electrique.py`` le fait déjà) ; un ``pk``
    posé fait compter l'appel et ses ``update_fields``.
    """

    def __init__(self, resultat=None, pk=None):
        self.pk = pk
        self.resultat = resultat
        self.sauvegardes = []

    def save(self, **kwargs):
        self.sauvegardes.append(kwargs)


class ScenarioSld(SimpleTestCase):
    """Le décor commun : une conception complète et son dessin."""

    def setUp(self):
        self.entree = _entree()
        self.resultat = concevoir(self.entree)
        self.dessin = rendu_du_schema(self.entree, self.resultat)
        self.calepinage = CalepinageFactice(pk=7)

    def _poser(self, corps):
        return enregistrer_edition_sld(self.calepinage, corps,
                                       dessin=self.dessin)

    def _dessin_edite(self, edition):
        return rendu_du_schema(self.entree, self.resultat, edition=edition)

    def _bloc(self, dessin, clef):
        for bloc in dessin['blocs']:
            if bloc['clef'] == clef:
                return bloc
        self.fail('Bloc « %s » absent du dessin.' % clef)


class LibellePoseTest(ScenarioSld):
    """1 — un libellé posé, persisté, relu, et DESSINÉ."""

    def test_le_libelle_est_persiste_sous_sa_cle_json(self):
        self._poser({'libelles': {'ddr': 'Interrupteur différentiel'}})
        self.assertEqual(
            self.calepinage.resultat[CLE_EDITION]['libelles'],
            {'ddr': 'Interrupteur différentiel'})

    def test_le_libelle_est_relu_par_edition_sld(self):
        self._poser({'libelles': {'ddr': 'Interrupteur différentiel'}})
        self.assertEqual(edition_sld(self.calepinage)['libelles'],
                         {'ddr': 'Interrupteur différentiel'})

    def test_le_libelle_devient_le_titre_du_bloc(self):
        edition = self._poser({'libelles': {'ddr': 'Interrupteur diff.'}})
        dessin = self._dessin_edite(edition)
        self.assertEqual(self._bloc(dessin, 'ddr')['titre'],
                         'Interrupteur diff.')

    def test_le_libelle_est_ecrit_dans_le_svg(self):
        edition = self._poser({'libelles': {'ddr': 'Interrupteur diff.'}})
        dessin = self._dessin_edite(edition)
        self.assertIn('Interrupteur diff.', dessin['svg'])
        self.assertNotIn('Différentiel type A', dessin['svg'])

    def test_l_ecriture_ne_touche_que_le_champ_resultat(self):
        self._poser({'libelles': {'tgbt': 'Tableau général'}})
        self.assertEqual(self.calepinage.sauvegardes,
                         [{'update_fields': ['resultat', 'updated_at']}])

    def test_sans_pk_rien_n_est_sauvegarde(self):
        """Calcul hors base : l'édition vit en mémoire, aucune écriture."""
        calepinage = CalepinageFactice(pk=None)
        enregistrer_edition_sld(calepinage, {'libelles': {'tgbt': 'TGBT B'}},
                                dessin=self.dessin)
        self.assertEqual(calepinage.sauvegardes, [])
        self.assertEqual(calepinage.resultat[CLE_EDITION]['libelles'],
                         {'tgbt': 'TGBT B'})


class ReperePoseTest(ScenarioSld):
    """2 — un repère posé écrase celui de la protection AU DESSIN."""

    def test_le_repere_est_persiste_et_relu(self):
        self._poser({'reperes': {'ddr': 'Q2'}})
        self.assertEqual(edition_sld(self.calepinage)['reperes'],
                         {'ddr': 'Q2'})

    def test_le_repere_est_celui_du_bloc_publie(self):
        edition = self._poser({'reperes': {'ddr': 'Q2'}})
        self.assertEqual(self._bloc(self._dessin_edite(edition), 'ddr')
                         ['repere'], 'Q2')

    def test_le_repere_est_porte_par_le_groupe_dessine(self):
        edition = self._poser({'reperes': {'ddr': 'Q2'}})
        svg = self._dessin_edite(edition)['svg']
        self.assertIn('<g data-bloc="ddr" data-repere="Q2">', svg)

    def test_un_noeud_de_topologie_peut_recevoir_un_repere(self):
        """Le TGBT n'a pas de repère de bordereau : l'éditeur peut en poser
        un sans que rien ne soit inventé par le calcul."""
        edition = self._poser({'reperes': {'tgbt': 'TGBT-1'}})
        self.assertEqual(self._bloc(self._dessin_edite(edition), 'tgbt')
                         ['repere'], 'TGBT-1')


class ClefInconnueTest(ScenarioSld):
    """3 — l'édition ne crée AUCUN organe, et le refus nomme la clef."""

    def test_un_libelle_sur_une_clef_absente_est_refuse(self):
        with self.assertRaises(SldRefuse) as refus:
            self._poser({'libelles': {'coffret_ac': 'Coffret AC'}})
        self.assertIn('coffret_ac', str(refus.exception))
        self.assertEqual(refus.exception.champ,
                         'edition.libelles.coffret_ac')

    def test_un_repere_sur_une_clef_absente_est_refuse(self):
        with self.assertRaises(SldRefuse) as refus:
            self._poser({'reperes': {'batterie': 'BAT1'}})
        self.assertIn('batterie', str(refus.exception))
        self.assertEqual(refus.exception.champ, 'edition.reperes.batterie')

    def test_un_refus_n_ecrit_rien(self):
        with self.assertRaises(SldRefuse):
            self._poser({'libelles': {'coffret_ac': 'Coffret AC'}})
        self.assertEqual(self.calepinage.sauvegardes, [])
        self.assertIsNone(self.calepinage.resultat)

    def test_une_rubrique_inconnue_est_refusee_en_la_nommant(self):
        with self.assertRaises(SldRefuse) as refus:
            self._poser({'couleurs': {'ddr': 'rouge'}})
        self.assertIn('couleurs', str(refus.exception))
        self.assertEqual(refus.exception.champ, 'edition.couleurs')

    def test_un_texte_vide_est_refuse_plutot_qu_efface(self):
        with self.assertRaises(SldRefuse) as refus:
            self._poser({'libelles': {'ddr': '   '}})
        self.assertEqual(refus.exception.champ, 'edition.libelles.ddr')


class NatureDuRefusTest(ScenarioSld):
    """ERR-ENF11-FUZZ-CALEPINAGE (w4) — la NATURE du refus décide du statut.

    Ce que le schéma publié de l'édition dit (type, texte vide / trop long /
    nul, position négative) reste ``SldRefuse`` (400) ; ce qu'il ne peut pas
    dire — bloc non dessiné, mot d'argent, position hors planche — est
    ``SldEnConflit`` (409)."""

    def test_etat_de_la_planche_et_garde_de_contenu_sont_des_conflits(self):
        largeur = self.dessin['largeur']
        cas = ({'libelles': {'coffret_ac': 'Coffret AC'}},
               {'reperes': {'batterie': 'BAT1'}},
               {'libelles': {'': None}}, {'reperes': {'': 'Q1'}},
               {'positions': {'': None}},
               {'libelles': {'ddr': 'Différentiel (prix révisé)'}},
               {'positions': {'tgbt': {'x': largeur + 50, 'y': 0}}})
        for corps in cas:
            with self.assertRaises(SldEnConflit):
                self._poser(corps)
        self.assertEqual(self.calepinage.sauvegardes, [])

    def test_la_forme_fautive_reste_un_refus_de_forme(self):
        cas = (None, [], 'texte', {'libelles': 0}, {'libelles': [1]},
               {'positions': 'x'}, {'libelles': {'ddr': 5}},
               {'libelles': {'ddr': ''}}, {'libelles': {'ddr': ' \t '}},
               {'libelles': {'ddr': 'a' * 121}},
               {'libelles': {'ddr': 'a\x00b'}},
               {'positions': {'tgbt': {'x': '10', 'y': 0}}},
               {'positions': {'tgbt': {'x': True, 'y': 0}}},
               {'positions': {'tgbt': {'x': float('nan'), 'y': 0}}},
               {'positions': {'tgbt': {'x': -1, 'y': 0}}},
               {'positions': {'tgbt': {'x': 1}}}, {'positions': {'tgbt': 3}})
        for corps in cas:
            with self.assertRaises(SldRefuse) as refus:
                self._poser(corps)
            self.assertNotIsInstance(refus.exception, SldEnConflit, corps)

    def test_le_texte_a_la_borne_et_l_effacement_restent_admis(self):
        edition = self._poser({'libelles': {'ddr': 'a' * 120},
                               'reperes': {'ddr': None, 'inconnu': None}})
        self.assertEqual(len(edition['libelles']['ddr']), 120)
        # ``null`` EFFACE la clef (même d'un organe non dessiné) : rien n'est
        # stocké, rien n'est refusé.
        self.assertEqual(edition['reperes'], {})


class TableauInchangeTest(ScenarioSld):
    """4 — un libellé édité ne change AUCUN calibre, section ni quantité."""

    def test_les_lignes_du_bordereau_sont_identiques(self):
        avant = lignes_tableau(self.resultat)
        edition = self._poser({'libelles': {'ddr': 'Interrupteur diff.'},
                               'reperes': {'ddr': 'Q2'}})
        self._dessin_edite(edition)
        self.assertEqual(lignes_tableau(self.resultat), avant)

    def test_le_tableau_dessine_est_identique(self):
        avant = LIGNES_TABLEAU_SVG.findall(self.dessin['svg'])
        edition = self._poser({'libelles': {'ddr': 'Interrupteur diff.'},
                               'reperes': {'ddr': 'Q2'}})
        apres = LIGNES_TABLEAU_SVG.findall(self._dessin_edite(edition)['svg'])
        self.assertEqual(apres, avant,
                         "Le tableau d'équipements a bougé : un libellé "
                         "édité ne touche ni calibre, ni section, ni "
                         'quantité.')

    def test_le_sous_titre_du_bloc_garde_son_calibre(self):
        avant = self._bloc(self.dessin, 'ddr')['sous_titre']
        edition = self._poser({'libelles': {'ddr': 'Interrupteur diff.'}})
        self.assertEqual(self._bloc(self._dessin_edite(edition), 'ddr')
                         ['sous_titre'], avant)

    def test_aucun_bloc_n_apparait_ni_ne_disparait(self):
        avant = [bloc['clef'] for bloc in self.dessin['blocs']]
        edition = self._poser({'libelles': {'ddr': 'Interrupteur diff.'}})
        apres = [bloc['clef']
                 for bloc in self._dessin_edite(edition)['blocs']]
        self.assertEqual(apres, avant)


class MotDArgentTest(ScenarioSld):
    """5 — aucun montant dans un texte de planche (D-CALX 5)."""

    def test_un_libelle_qui_porte_un_prix_est_refuse(self):
        with self.assertRaises(SldRefuse) as refus:
            self._poser({'libelles': {'ddr': 'Différentiel (prix révisé)'}})
        self.assertIn('prix', str(refus.exception))
        self.assertEqual(refus.exception.champ, 'edition.libelles.ddr')

    def test_un_repere_qui_porte_un_montant_est_refuse(self):
        with self.assertRaises(SldRefuse):
            self._poser({'reperes': {'ddr': 'Q2 — 1200 MAD'}})

    def test_un_mot_qui_contient_un_mot_d_argent_reste_admis(self):
        """« Madrier » n'est pas « MAD » : la garde travaille par MOT."""
        edition = self._poser({'libelles': {'tgbt': 'Tableau madrier'}})
        self.assertEqual(edition['libelles']['tgbt'], 'Tableau madrier')


class LectureToleranteTest(SimpleTestCase):
    """Un stockage abîmé ne fait pas tomber une LECTURE."""

    def test_un_resultat_absent_rend_une_edition_vide(self):
        self.assertEqual(edition_sld(CalepinageFactice()),
                         {'libelles': {}, 'reperes': {}, 'positions': {}})

    def test_les_entrees_illisibles_sont_ignorees_pas_levees(self):
        calepinage = CalepinageFactice(resultat={CLE_EDITION: {
            'libelles': {'ddr': 'OK', 'tgbt': 42},
            'reperes': 'pas un objet',
            'positions': {'ddr': {'x': 1.0, 'y': 2.0}, 'tgbt': {'x': 'a'}},
        }})
        edition = edition_sld(calepinage)
        self.assertEqual(edition['libelles'], {'ddr': 'OK'})
        self.assertEqual(edition['reperes'], {})
        self.assertEqual(edition['positions'], {'ddr': {'x': 1.0, 'y': 2.0}})


class CartoucheClientDuLeadTest(SimpleTestCase):
    """ACAL1713 — « Client » du cartouche : le client, sinon le nom du LEAD."""

    def _calepinage(self, **champs):
        from types import SimpleNamespace

        base = {'client': None, 'lead_id': None, 'company': 'societe-1',
                'created_at': None, 'titre': 'Villa'}
        base.update(champs)
        return SimpleNamespace(**base)

    def test_un_calepinage_de_lead_porte_le_nom_du_lead(self):
        from unittest import mock

        from apps.calepinage.services.sld import cartouche_du_calepinage

        lead = mock.Mock(nom='Alami', prenom='Sara')
        with mock.patch('apps.crm.selectors.get_company_lead',
                        return_value=lead) as lecture:
            cartouche = cartouche_du_calepinage(self._calepinage(lead_id=7))
        self.assertEqual(cartouche['client'], 'Alami Sara')
        lecture.assert_called_once_with('societe-1', 7, avec_corbeille=True)

    def test_le_client_rattache_reste_prioritaire_sans_lire_le_lead(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services.sld import cartouche_du_calepinage

        with mock.patch('apps.crm.selectors.get_company_lead') as lecture:
            cartouche = cartouche_du_calepinage(self._calepinage(
                client=SimpleNamespace(nom='Société Atlas'), lead_id=7))
        self.assertEqual(cartouche['client'], 'Société Atlas')
        lecture.assert_not_called()

    def test_conception_en_recalcul_la_reference_dit_provisoire(self):
        """Lot 69 — le cartouche du schéma (écran et PDF) dit « provisoire »
        tant que la conception est en recalcul ; sinon, le titre seul."""
        from unittest import mock

        from apps.calepinage.services.sld import cartouche_du_calepinage

        self.assertEqual(
            cartouche_du_calepinage(self._calepinage())['reference'], 'Villa')
        with mock.patch('apps.calepinage.services.equipements.'
                        'conception_en_recalcul', return_value=True):
            cartouche = cartouche_du_calepinage(self._calepinage())
        self.assertEqual(cartouche['reference'],
                         'Villa — Provisoire — conception en recalcul')

    def test_reference_du_devis_lie_et_date_de_l_edition(self):
        """D107-10 — le cartouche porte la référence du devis lié (celle du
        pied des autres pièces) et la date d'édition, pas celle de création."""
        from datetime import datetime, timezone as fuseau
        from unittest import mock

        from apps.calepinage.services.sld import cartouche_du_calepinage

        calepinage = self._calepinage(
            created_at=datetime(2026, 12, 15, 9, 0, tzinfo=fuseau.utc))
        edition = datetime(2026, 12, 23, 9, 0, tzinfo=fuseau.utc)
        with mock.patch('django.utils.timezone.now', return_value=edition), \
                mock.patch('apps.calepinage.services.equipements.'
                           'reference_du_devis_lie',
                           return_value='DEV-202612-0007'):
            cartouche = cartouche_du_calepinage(calepinage)
        self.assertEqual(cartouche['reference'], 'DEV-202612-0007')
        self.assertEqual(cartouche['date'], '23/12/2026')

    def test_ni_client_ni_lead_laisse_le_champ_vide(self):
        from apps.calepinage.services.sld import cartouche_du_calepinage

        self.assertEqual(
            cartouche_du_calepinage(self._calepinage())['client'], '')


class TitreDeBlocLongTest(SimpleTestCase):
    """Un titre de bloc trop long n'est jamais coupé au milieu d'un mot."""

    def test_un_titre_court_reste_sur_une_ligne(self):
        from core.electrique.schema import _lignes_titre
        self.assertEqual(_lignes_titre('Onduleur'), ('Onduleur',))

    def test_un_modele_long_passe_sur_deux_lignes_sans_etre_coupe(self):
        from core.electrique.schema import _lignes_titre
        lignes = _lignes_titre('Jinko Tiger Neo JKM575N-72HL4-BDV')
        self.assertEqual(lignes, ('Jinko Tiger Neo', 'JKM575N-72HL4-BDV'))

    def test_un_reste_trop_long_reste_entier_a_une_taille_reduite(self):
        # Critique lot 22 C5 : l'ancienne attente (seconde ligne finie par
        # « … ») perdait « 575 Wc » ; plus rien n'est tronqué, la taille baisse.
        from core.electrique.schema import _TAILLE_TITRE, _mise_en_page_titre
        taille, lignes = _mise_en_page_titre(
            'Module bifacial Jinko Tiger Neo type N monocristallin 575 Wc')
        self.assertEqual(lignes, ('Module bifacial Jinko Tiger Neo',
                                  'type N monocristallin 575 Wc'))
        self.assertLess(taille, _TAILLE_TITRE)

    def test_un_mot_unique_trop_long_reste_entier_a_une_taille_reduite(self):
        # Critique lot 22 C5 : l'ancienne attente (13 « A » + « … ») amputait
        # le mot ; il reste entier, sur une ligne, à la taille qui tient.
        from core.electrique.schema import _TAILLE_TITRE, _mise_en_page_titre
        taille, lignes = _mise_en_page_titre('A' * 30)
        self.assertEqual(lignes, ('A' * 30,))
        self.assertLess(taille, _TAILLE_TITRE)

    def test_aucune_ligne_de_titre_ne_depasse_la_boite(self):
        # Cause : la coupe comptait 22 caractères alors qu'un titre gras de
        # 12 px en occupe ~7 chacun (capitales, chiffres) : 22 × 7 > 132 px.
        # La largeur se mesure à la taille RENDUE (C5 : elle baisse quand une
        # référence ne tient pas entière à 12 px).
        from core.electrique.schema import (_BLOC_L, _mise_en_page_titre,
                                            _largeur_titre)
        titres = ('Compteur de production', 'Compteur production MT',
                  'Parafoudre DC Type 2', 'Protection découplage',
                  'Transformateur MT/BT', 'Jinko Tiger Neo JKM575N-72HL4-BDV',
                  'HUAWEI SUN2000-100KTL-M2', 'SUNGROW SG110CX-P2 XXL',
                  'A' * 30, 'MMMMMMMMMMMMMMMMMMMM',
                  'Module bifacial Jinko Tiger Neo type N monocristallin 575')
        for titre in titres:
            taille, lignes = _mise_en_page_titre(titre)
            self.assertLessEqual(len(lignes), 2, titre)
            for ligne in lignes:
                self.assertLessEqual(_largeur_titre(ligne, taille), _BLOC_L,
                                     ligne)

    def test_un_titre_qui_tient_en_largeur_reste_sur_une_ligne(self):
        from core.electrique.schema import _lignes_titre
        self.assertEqual(_lignes_titre('Différentiel type A'),
                         ('Différentiel type A',))
        self.assertEqual(_lignes_titre('Compteur ONEE'), ('Compteur ONEE',))

    def test_un_titre_large_passe_sur_deux_lignes_au_mot_entier(self):
        from core.electrique.schema import _lignes_titre
        self.assertEqual(_lignes_titre('Compteur de production'),
                         ('Compteur de', 'production'))
