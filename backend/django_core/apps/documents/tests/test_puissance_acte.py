"""Un acte imprime la puissance VENDUE (panneaux × puissance unitaire, sinon
l'étude du devis accepté), sinon « à renseigner » ; jamais la taille souhaitée
du prospect, que le chantier peut porter. Sans base."""
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.template.loader import get_template
from django.test import SimpleTestCase

from apps.documents import builders
from apps.documents.contrats import contenu as K
from apps.documents.contrats.rendu.documents import _resume_systeme
from apps.documents.puissance_acte import puissance_de_l_acte

SOUHAITEE = Decimal('8.10')


def ligne(designation, quantite, *, fiche=None, role=None):
    produit = SimpleNamespace(nom=designation, role_devis=None, fiche=fiche, marque='')
    return SimpleNamespace(designation=designation, produit=produit, role_devis=role), Decimal(quantite)


class PuissanceActeTests(SimpleTestCase):
    def _lire(self, *vendues, etude=None, bom=None, devis=True, chantier=SOUHAITEE):
        objet = SimpleNamespace(
            company=None, bom=bom, puissance_installee_kwc=chantier,
            devis=SimpleNamespace(etude_params=etude or {}) if devis else None)
        produits = {n: li.produit for n, (li, _q) in enumerate(vendues, 1)}
        with mock.patch('apps.ventes.utils.options.lignes_vendues', return_value=list(vendues)), \
                mock.patch('apps.stock.selectors.get_produit_scoped',
                           side_effect=lambda societe, pk: produits.get(pk)), \
                mock.patch('apps.ventes.domain.lignes._pmax_wc_du_produit',
                           side_effect=lambda p: getattr(p, 'fiche', None)):
            return puissance_de_l_acte(objet)

    def test_panneaux_vendus_et_non_la_taille_souhaitee(self):
        self.assertEqual(self._lire(ligne('Panneau 550W', 14), ligne('Onduleur 8 kW', 1)),
                         (Decimal('7.70'), False))
        # La fiche avant le nom ; le rôle rangé avant le nom.
        self.assertEqual(self._lire(ligne('Panneau 550W', 10, fiche=555))[0], Decimal('5.55'))
        self.assertEqual(self._lire(ligne('Référence X 590 W', 10, role='panneau'))[0], Decimal('5.90'))

    def test_nomenclature_gelee_du_chantier(self):
        bom = [{'produit_id': 1, 'designation': 'Panneau 550W', 'quantite': 216.0},
               {'produit_id': None, 'designation': 'Panneau 550 Wc', 'quantite': None},
               {'produit_id': 2, 'designation': 'Batterie 5 kWh', 'quantite': 1.0}]
        self.assertEqual(self._lire(ligne('Panneau 550W', 1), ligne('Batterie 5 kWh', 1), bom=bom),
                         (Decimal('118.80'), False))

    def test_panneau_illisible_l_etude_puis_a_renseigner(self):
        panneau = ligne('Panneau solaire', 14)
        self.assertEqual(self._lire(panneau, etude={'puissance_kwc': '7.7'}), (Decimal('7.70'), False))
        self.assertEqual(
            self._lire(panneau, etude={'puissance_kwc': 7.7, 'nombre_proprietes': 3}), (Decimal('23.10'), False))
        self.assertEqual(self._lire(panneau), (None, True))
        # Un seul panneau illisible : jamais un total partiel.
        self.assertEqual(self._lire(panneau, ligne('Panneau 550W', 2)), (None, True))
        self.assertEqual(self._lire(), (None, True))

    def test_vente_sans_panneau_et_chantier_sans_devis(self):
        self.assertEqual(self._lire(ligne('Batterie 5 kWh', 1)), (None, False))
        self.assertEqual(self._lire(devis=False), (SOUHAITEE, False))
        self.assertEqual(self._lire(devis=False, chantier=None), (None, True))


class ActesTests(SimpleTestCase):
    GABARITS = ('document_pv_reception', 'document_bon_livraison', 'document_dossier_remise',
                'document_attestation')

    def _html(self, gabarit, kwc, a_renseigner, langue='fr'):
        libelles = {'puissance': 'القدرة', 'a_renseigner': 'تُحدَّد لاحقًا'}
        return get_template(f'{gabarit}.html').render({
            'systeme': {'puissance_kwc': kwc, 'puissance_a_renseigner': a_renseigner},
            'L': lambda cle: libelles.get(cle, ''), 'client': {}, 'chantier': {}, 'attestation': {},
            'composants': [], 'photos': {}, 'langue': langue})

    def test_gabarits(self):
        for gabarit in self.GABARITS:
            with self.subTest(gabarit):
                self.assertIn('à renseigner', self._html(gabarit, None, True))
                self.assertNotIn('à renseigner', self._html(gabarit, None, False))
                servi = self._html(gabarit, Decimal('7.70'), False)
                self.assertIn('7,7 kWc', servi)
                self.assertNotIn('à renseigner', servi)
        for gabarit in ('document_pv_reception_ar', 'document_bon_livraison_ar'):
            self.assertIn('تُحدَّد لاحقًا', self._html(gabarit, None, True, 'ar'))

    def test_contrat_et_actes_du_dossier(self):
        def bloc(puissance):
            lecture = SimpleNamespace(composants=lambda: [], puissance=lambda: puissance)
            return K._bloc_systeme(SimpleNamespace(puissance_installee_kwc=SOUHAITEE), lecture)
        vendu = bloc((Decimal('7.70'), False))
        self.assertEqual(vendu['puissance_kwc'], '7.70')
        self.assertNotIn('puissance_a_renseigner', vendu)
        inconnu = bloc((None, True))
        self.assertEqual(_resume_systeme(inconnu)[0], 'Puissance à renseigner')
        self.assertIn('تُحدَّد لاحقًا', _resume_systeme(inconnu, 'ar')[0])
        self.assertEqual(_resume_systeme(bloc((None, False)))[0], 'Installation solaire')

    def test_resume_des_actes_lit_la_vente_et_non_le_chantier(self):
        chantier = mock.MagicMock(bom=None, puissance_installee_kwc=SOUHAITEE)
        chantier.devis.etude_params = {}
        with mock.patch('apps.ventes.utils.options.lignes_vendues',
                        return_value=[ligne('Panneau 550W', 14)]), \
                mock.patch('apps.ventes.domain.lignes._pmax_wc_du_produit', return_value=None):
            self.assertEqual(builders._systeme_summary(chantier)['puissance_kwc'], Decimal('7.70'))

    def test_attestation(self):
        chantier = SimpleNamespace(site_adresse='', site_ville='', client=None)
        for systeme, attendu in (((None, True), '(puissance à renseigner)'), ((Decimal('7.7'), False), 'de 7,7 kWc')):
            ctx = {'client': {}, 'chantier': {}, 'entreprise_nom': 'Société',
                   'systeme': dict(zip(('puissance_kwc', 'puissance_a_renseigner'), systeme))}
            with mock.patch.object(builders, '_base_context', return_value=ctx), \
                    mock.patch.object(builders, '_html_to_pdf', side_effect=lambda html: html):
                self.assertIn(attendu, builders.generate_attestation(chantier, 'installation'))
