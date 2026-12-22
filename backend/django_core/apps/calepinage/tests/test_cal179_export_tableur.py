"""CAL179 — modules, chaînes et nomenclature : les quantités, et AUCUN prix.

Essais PURS (ni base, ni WeasyPrint) : ``openpyxl`` est déjà une dépendance du
dépôt, et le classeur produit est RELU cellule par cellule — un fichier « écrit
sans erreur » peut être vide.

Ce qui est prouvé :

* les quantités exportées sont celles de la géométrie stockée (pas une
  approximation, pas un compte recalculé) ;
* la rangée est un GROUPEMENT des ordonnées relevées : deux modules de même
  ordonnée sont sur la même rangée, deux modules d'ordonnées différentes non ;
* AUCUNE colonne, AUCUNE cellule ne porte de prix — et la garde refuse
  l'export si l'on en glisse un, plutôt que de le filtrer en silence ;
* l'injection de formules est neutralisée (la règle de ``apps/records/xlsx.py``
  n'est pas recodée, elle est appelée).

Run :
    python manage.py test apps.calepinage.tests.test_cal179_export_tableur -v2
"""
import copy
import io
import json
import pathlib

from django.test import SimpleTestCase

from apps.calepinage.services.export_tableur import (
    FEUILLES, ExportRefuse, _classeur_octets, _csv_octets, _table_chaines,
    _table_modules, table_nomenclature, _tables_du_resultat,
    verifier_absence_de_prix,
)
from apps.calepinage.services.planche import geometrie_de_planche

from .test_cal171_planche import LAYOUT

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]
RESULTAT = json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_resultat.json')
    .read_text(encoding='utf-8'))['exemple']


def geometrie():
    return geometrie_de_planche(LAYOUT)


def relire(octets):
    from openpyxl import load_workbook

    return load_workbook(io.BytesIO(octets))


class TableModulesTest(SimpleTestCase):
    def test_une_ligne_par_module_pose(self):
        _entetes, lignes = _table_modules(geometrie(), RESULTAT)
        poses = sum(len(pan['modules']) for pan in geometrie()['pans'])
        self.assertEqual(len(lignes), poses)
        self.assertEqual(poses, 2)

    def test_la_position_relevee_est_exportee_en_metres(self):
        entetes, lignes = _table_modules(geometrie(), RESULTAT)
        est = entetes.index('Est (m)')
        self.assertAlmostEqual(lignes[1][est] - lignes[0][est], 2.5, places=2)

    def test_deux_modules_de_meme_ordonnee_partagent_leur_rangee(self):
        entetes, lignes = _table_modules(geometrie(), RESULTAT)
        rangee = entetes.index('Rangée')
        self.assertEqual(lignes[0][rangee], lignes[1][rangee])

    def test_un_module_d_une_autre_ordonnee_change_de_rangee(self):
        layout = copy.deepcopy(LAYOUT)
        layout['zones'][0]['geometry']['panels'][1]['cy'] = 4.0
        entetes, lignes = _table_modules(geometrie_de_planche(layout),
                                         RESULTAT)
        rangee = entetes.index('Rangée')
        self.assertNotEqual(lignes[0][rangee], lignes[1][rangee])

    def test_les_angles_sortent_a_l_entier(self):
        layout = copy.deepcopy(LAYOUT)
        layout['zones'][0]['geometry']['azimuthDeg'] = 270.0000238
        layout['zones'][0]['geometry']['tiltDeg'] = 15.00000004
        entetes, lignes = _table_modules(geometrie_de_planche(layout), RESULTAT)
        azimut = entetes.index('Azimut (°)')
        pente = entetes.index('Inclinaison (°)')
        self.assertEqual((lignes[0][azimut], lignes[0][pente]), (270, 15))

    def test_une_orientation_absente_reste_vide_jamais_zero(self):
        layout = copy.deepcopy(LAYOUT)
        layout['zones'][0]['geometry'].pop('azimuthDeg')
        layout['zones'][0]['geometry'].pop('tiltDeg')
        entetes, lignes = _table_modules(geometrie_de_planche(layout), None)
        self.assertIsNone(lignes[0][entetes.index('Azimut (°)')])
        self.assertIsNone(lignes[0][entetes.index('Inclinaison (°)')])


class TablesChainesEtNomenclatureTest(SimpleTestCase):
    def test_le_chainage_est_celui_publie_par_le_moteur(self):
        _entetes, lignes = _table_chaines(RESULTAT)
        valeurs = dict((ligne[0], ligne[1]) for ligne in lignes)
        chainage = RESULTAT['electrique']['chainage']
        self.assertEqual(valeurs['Nombre de chaînes'], chainage['chaines'])
        self.assertEqual(valeurs['Modules par chaîne'],
                         chainage['modules_par_chaine'])

    def test_la_nomenclature_porte_designation_et_quantite(self):
        entetes, lignes = table_nomenclature(RESULTAT)
        self.assertEqual(entetes, ['Désignation', 'Quantité', 'Unité'])
        self.assertEqual(lignes[0][1], RESULTAT['pose']['total_modules'])
        self.assertIn('720', lignes[0][0])

    def test_sans_resultat_les_tables_restent_lisibles(self):
        for entetes, lignes in (_table_chaines(None), table_nomenclature(None)):
            self.assertTrue(entetes)
            self.assertIsInstance(lignes, list)


class AucunPrixTest(SimpleTestCase):
    def test_aucune_colonne_de_prix_dans_les_trois_feuilles(self):
        for _titre, entetes, lignes in _tables_du_resultat(geometrie(),
                                                           RESULTAT):
            for entete in entetes:
                self.assertNotIn('prix', str(entete).lower())
                self.assertNotIn('achat', str(entete).lower())
            for ligne in lignes:
                for cellule in ligne:
                    self.assertNotIn('prix_achat', str(cellule).lower())

    def test_la_garde_refuse_un_prix_glisse_dans_un_en_tete(self):
        with self.assertRaises(ExportRefuse) as capture:
            verifier_absence_de_prix(['Désignation', "Prix d'achat"], [])
        self.assertIn('prix', str(capture.exception).lower())

    def test_la_garde_refuse_un_prix_glisse_dans_une_cellule(self):
        with self.assertRaises(ExportRefuse):
            verifier_absence_de_prix(['Désignation'],
                                     [['Module 720 Wc — 1 200 MAD']])


class ClasseurTest(SimpleTestCase):
    def setUp(self):
        self.classeur = relire(
            _classeur_octets(_tables_du_resultat(geometrie(), RESULTAT)))

    def test_les_trois_feuilles_sont_la_et_nommees(self):
        self.assertEqual(self.classeur.sheetnames, list(FEUILLES))

    def test_la_feuille_modules_porte_ses_lignes(self):
        feuille = self.classeur[FEUILLES[0]]
        self.assertEqual(feuille.max_row, 3)  # en-tête + 2 modules
        self.assertEqual(feuille.cell(row=1, column=1).value, 'Pan')

    def test_l_injection_de_formule_est_neutralisee(self):
        tables = [('Modules', ['Pan'], [['=1+1']])]
        feuille = relire(_classeur_octets(tables))['Modules']
        self.assertEqual(feuille.cell(row=2, column=1).value, "'=1+1")


class CsvTest(SimpleTestCase):
    def test_le_csv_reprend_la_feuille_demandee(self):
        octets = _csv_octets(_tables_du_resultat(geometrie(), RESULTAT),
                             feuille='Nomenclature')
        texte = octets.decode('utf-8-sig')
        self.assertTrue(texte.startswith('Désignation;Quantité;Unité'))
        self.assertIn('720 Wc;12;u', texte)

    def test_le_csv_s_ouvre_sans_ecran_d_import(self):
        # BOM utf-8 + point-virgule : ce qu'Excel fr-MA ouvre directement.
        octets = _csv_octets(_tables_du_resultat(geometrie(), RESULTAT))
        self.assertTrue(octets.startswith(b'\xef\xbb\xbf'))
        self.assertIn(b';', octets)

    def test_une_feuille_inconnue_est_refusee_en_la_nommant(self):
        with self.assertRaises(ExportRefuse) as capture:
            _csv_octets(_tables_du_resultat(geometrie(), RESULTAT),
                        feuille='Tarifs')
        self.assertIn('Tarifs', str(capture.exception))


class FeuilleVerificationTest(SimpleTestCase):
    """ACAL885 — la Voc à froid et le ratio DC/AC se refont À LA MAIN."""

    @staticmethod
    def _conception(coefficients_non_sources=(), froid_c=-5.0):
        from types import SimpleNamespace

        from core.electrique.types import SpecModule

        module = SpecModule(vmp_v=41.0, voc_v=49.5, isc_a=14.0, imp_a=13.0,
                            pmax_wc=580.0, temp_coeff_voc_pct_c=-0.265)
        voc_froid = 18 * module.tension_voc_a(froid_c)
        return SimpleNamespace(
            entree=SimpleNamespace(module=module),
            chaines=[SimpleNamespace(repere='S1', pan='PAN-A', nb_modules=18,
                                     voc_froid_v=voc_froid)],
            coefficients_non_sources=coefficients_non_sources,
            temperatures=SimpleNamespace(froid_c=froid_c, sourcees=True))

    EVALUATION = None

    def _lignes(self, conception):
        from types import SimpleNamespace

        from apps.calepinage.services.export_tableur import (
            _lignes_verification)

        evaluation = SimpleNamespace(
            nombre=2, ac_kw_unitaire=5.0, puissance_dc_kwc=12.0,
            ratio_dc_ac=SimpleNamespace(valeur=1.2))
        return _lignes_verification(conception, evaluation)

    @staticmethod
    def _nombres(texte):
        import re

        return [float(m.replace(',', '.'))
                for m in re.findall(r'-?\d+(?:,\d+)?', texte)]

    def test_la_voc_a_froid_se_retrouve_a_0_1_v(self):
        ligne = self._lignes(self._conception())[0]
        n, voc, beta, tmin = self._nombres(ligne[2])
        refait = n * voc * (1 + (beta / 100) * (tmin - 25))
        self.assertAlmostEqual(self._nombres(ligne[3])[0], refait, delta=0.1)
        self.assertIn('N × Voc × (1 + (β %/°C ÷ 100) × (Tmin − 25))', ligne[1])
        self.assertFalse(ligne[1].startswith('='))

    def test_module_pose_different_du_defaut_la_fiche_du_pan(self):
        # Pan B : module 400 posé, module par défaut 550. La feuille doit
        # montrer la fiche du module POSÉ, celle avec laquelle la chaîne a
        # été calculée, sinon le lecteur ne retrouve pas le résultat.
        from .test_acal_module_par_pan import (
            FICHE_400, FICHES, _concevoir, _layout)

        conception = _concevoir(_layout(), FICHES)
        lignes = self._lignes(conception)[:-1]
        self.assertTrue(any('(B)' in ligne[0] for ligne in lignes))
        for ligne in lignes:
            n, voc, beta, tmin = self._nombres(ligne[2])
            refait = n * voc * (1 + (beta / 100) * (tmin - 25))
            self.assertAlmostEqual(self._nombres(ligne[3])[0], refait,
                                   delta=0.1, msg=ligne)
            if '(B)' in ligne[0]:
                self.assertEqual((voc, beta), (FICHE_400['voc_v'],
                                               FICHE_400['temp_coeff_voc_pct_c']))

    def test_fiche_sans_beta_non_publiee(self):
        ligne = self._lignes(self._conception(
            ('temp_coeff_voc_pct_c',)))[0]
        self.assertEqual(ligne[3], 'non publiée')
        self.assertIn('β', ligne[2])

    def test_le_ratio_dc_ac_porte_ses_valeurs(self):
        ligne = self._lignes(self._conception())[-1]
        self.assertEqual(ligne[0], 'Ratio DC/AC')
        self.assertEqual(self._nombres(ligne[2]), [12.0, 2.0, 5.0])
        self.assertEqual(ligne[3], '1,20')

    def test_la_feuille_est_hors_feuilles_et_sans_formule_executable(self):
        from apps.calepinage.services.export_tableur import (
            FEUILLE_VERIFICATION)

        entetes = ['Grandeur', 'Formule (texte)', 'Valeurs de la fiche',
                   'Résultat']
        lignes = self._lignes(self._conception())
        verifier_absence_de_prix(entetes, lignes)  # aucun prix
        classeur = relire(_classeur_octets(
            [(FEUILLE_VERIFICATION, entetes, lignes)]))
        self.assertNotIn(FEUILLE_VERIFICATION, FEUILLES)
        for ligne in classeur[FEUILLE_VERIFICATION].iter_rows(values_only=True):
            for cellule in ligne:
                self.assertFalse(str(cellule).startswith('='))
