"""Le conseil d'un refus d'accolade ne propose ``{mot}`` que pour un vrai mot."""
from django.test import SimpleTestCase

from apps.parametres.texte_modele import refus_accolade


class ConseilAccoladeTests(SimpleTestCase):
    def test_sans_mot_pas_de_conseil_absurde(self):
        for texte in ('Merci :}', '{"a": 1}', 'Salut {:>5}', '{- -:x}',
                      'voir (x)} ici', '{{"a"}}'):
            with self.subTest(texte=texte):
                refus = refus_accolade(texte)
                self.assertIsNotNone(refus)
                self.assertNotIn('Écrivez', refus)
                self.assertIn('Les accolades ne servent qu', refus)
                self.assertIn('{reference}', refus)

    def test_un_mot_reste_propose(self):
        for texte, mot in (('Bonjour {nom du client', '{nom}'),
                           ('Devis {{reference}}', '{reference}'),
                           ('Total {montant:>9}', '{montant}'),
                           ('Lot {client.nom!r}', '{client.nom}')):
            with self.subTest(texte=texte):
                self.assertIn(f'Écrivez {mot}.', refus_accolade(texte))
