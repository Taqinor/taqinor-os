"""Chaque réglage chiffré a une limite : le serveur la tient, l'écran la dit.

La table ``contract_samples/tables/bornes_reglages.json`` est comparée ici à
``bornes.py`` et, côté écran, à ``limites.js``."""
import json
from decimal import Decimal
from pathlib import Path

from django.test import TestCase

from apps.parametres.bornes import BORNES_AILLEURS, table_bornes
from apps.parametres.models import CompanyProfile
from apps.parametres.models_tariff import TariffSettings
from apps.parametres.serializers_company import CompanyProfileSerializer
from apps.parametres.serializers_referentiels import (
    ConditionPaiementSerializer, TauxTVASerializer,
)
from apps.parametres.serializers_tariff import TariffSettingsSerializer
from authentication.models import Company

CONTRAT = Path(__file__).parent / 'contract_samples/tables/bornes_reglages.json'


class BornesReglagesTests(TestCase):
    def setUp(self):
        company = Company.objects.create(nom='Bornes Co', slug='bornes-co')
        self.ecrans = {
            'profil': (CompanyProfileSerializer, CompanyProfile.get(company)),
            'tarif': (TariffSettingsSerializer, TariffSettings.get(company=company)),
            'taux_tva': (TauxTVASerializer, None),
            'condition_paiement': (ConditionPaiementSerializer, None),
        }

    def _refus(self, ecran, champ, valeur):
        classe, instance = self.ecrans[ecran]
        serialiseur = classe(instance, data={champ: valeur}, partial=True)
        serialiseur.is_valid()
        return ' '.join(str(e) for e in serialiseur.errors.get(champ, []))

    def test_la_table_de_l_ecran_est_celle_du_serveur(self):
        contrat = json.loads(CONTRAT.read_text(encoding='utf-8'))
        contrat.pop('pourquoi')
        self.assertEqual(contrat, json.loads(json.dumps(table_bornes())))

    def _cas(self):
        for ecran, bornes in table_bornes().items():
            for champ, borne in bornes.items():
                yield ecran, champ, borne

    def test_hors_limite_refuse_et_le_refus_dit_la_limite(self):
        for ecran, champ, borne in self._cas():
            for cle, pas in (('mini', -1), ('maxi', 1)):
                if borne[cle] is None:
                    continue
                valeur = int(Decimal(str(borne[cle])) + pas)
                refus = self._refus(ecran, champ, valeur)
                self.assertTrue(refus, f'{champ} accepte {valeur}')
                if champ not in BORNES_AILLEURS and refus.startswith('Valeur'):
                    self.assertEqual(refus, f"Valeur refusée. {borne['limite']}")

    def test_la_limite_elle_meme_est_acceptee(self):
        # Ces trois-là exigent en plus leur source ou leur mode.
        liees = {'taux_imposition_pct', 'amortissement_coefficient', 'commission_valeur'}
        for ecran, champ, borne in self._cas():
            for cle in ('mini', 'maxi'):
                if borne[cle] is None or champ in liees:
                    continue
                # Un décimal se lit en texte, un entier en nombre.
                refus = [self._refus(ecran, champ, forme)
                         for forme in (borne[cle], str(borne[cle]))]
                self.assertIn('', refus, f'{champ} refuse {borne[cle]}')

    def test_la_largeur_du_numero_va_de_un_a_douze(self):
        for largeur in (0, 13):
            self.assertIn('va de 1 à 12 chiffres', self._refus(
                'profil', 'doc_numbering', {'devis': {'padding': largeur}}))
