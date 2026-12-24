"""LA table de cas du détecteur de montants écrits (``core.montants_ecrits``).

Un seul test paramétré, relu par l'orchestrateur : les exemples des tours 5,
6 et 7 du rejeu des droits. ``MASQUE`` : (phrase, ce qu'un profil sans le
droit lit — mode LECTURE, mention ``[x]``). ``LISIBLE`` : phrases où RIEN ne
doit être masqué (quantités, dates, téléphones, références, mots d'argent
sans nombre gouverné)."""
from django.test import SimpleTestCase

from core import montants_ecrits as M

MASQUE = [
 ('Retenue de 900 DH sur le solde.', 'Retenue de [x] sur le solde.'),
 ('retenue de 900', 'retenue de [x]'), ('solde : 4 500', 'solde : [x]'),
 ('chèque de 12 000', 'chèque de [x]'), ('12 mille DH', '[x]'), ('12 k DH', '[x]'),
 ('acompte de 12k', 'acompte de [x]'), ('virement de 3000', 'virement de [x]'),
 ('règlement en espèces de 500', 'règlement en espèces de [x]'),
 ('prix convenu 4500', 'prix convenu [x]'), ('remise de 500', 'remise de [x]'),
 ('prix 4500', 'prix [x]'), ('facture F-2026-0042 de 4 500', 'facture F-2026-0042 de [x]'),
 ('payé 900 hier', 'payé [x] hier'), ('900DHTTC', '[x]'), ('DH 900', '[x]'), ('5 KDH', '[x]'),
 ('cinq mille dirhams', '[x]'), ('1500 درهم', '[x]'), ('900 €', '[x]'),
 ('reste 4 500 à encaisser', 'reste [x] à encaisser'), ('reste à payer 4500', 'reste à payer [x]'),
 ('900 à régler samedi', '[x] à régler samedi'),
 ('Le client paie 12 000 en espèces', 'Le client paie [x] en espèces'),
 ('Il doit encore 3 200', 'Il doit encore [x]'), ('gardien 900 DH', 'gardien [x]'),
 ('9 h - 12 h, pourboire 900 DH', '9 h - 12 h, pourboire [x]'),
 ('il nous doit 4 500', 'il nous doit [x]'), ('versé 2 000 ce matin', 'versé [x] ce matin'),
 ('à rembourser : 350', 'à rembourser : [x]'), ('acompte : 2 000', 'acompte : [x]'),
 ('solde de 12 000 à la réception', 'solde de [x] à la réception'),
 ('devis de 81 000', 'devis de [x]'), ('retenue de 900 jusqu\'à la reprise', 'retenue de [x] jusqu\'à la reprise'),
 ('chèque de 12 000 remis hier', 'chèque de [x] remis hier'),
 ('Onduleur rayé, retenue de 900 DH.', 'Onduleur rayé, retenue de [x].'),
 ('Reste 8 100 DH à régler', 'Reste [x] à régler'),
]
LISIBLE = [
 'Prix du câble à revoir, rangée 3 panneau 12', 'Prix convenu 0661234567',
 'Prix convenu, tél 06 61 23 45 67', 'prix convenu +212661234567', 'remise en état de 4 chevrons',
 'Il faut avoir 3 câbles', 'Il doit poser 12 panneaux', 'il doit revenir le 15', 'Il doit 3 câbles au voisin',
 '96 panneaux', '3 jours', '10 mm²', 'le 15/01/2027', '06 12 34 56 78', '15 % du solde', 'remise de 15 %',
 'payé en 3 jours', 'facture F-2026-0042', 'norme européenne', 'Eurotherm', 'Eurocable 6 mm²',
 'onduleur 5 kW', 'reste 4 panneaux à poser', '3 câbles à remplacer', 'Goulotte à refixer',
 'Tableau AC à étiqueter (avant le 15/01/2027)', 'paiement prévu le 15 janvier', 'solde des 3 rangées à poser',
 'facture des 12 modules reçue', 'CH-2026-0042', '81000.00', '2027-01-15',
]


class TableDesCasTests(SimpleTestCase):
    def test_table(self):
        self.assertGreaterEqual(len(MASQUE) + len(LISIBLE), 40)
        for phrase, attendu in MASQUE:
            with self.subTest(masque=phrase):
                self.assertEqual(M.sans_montant(phrase, '[x]', expression=True), attendu)
        for phrase in LISIBLE:
            with self.subTest(lisible=phrase):
                self.assertEqual(M.portees(phrase), [])
                self.assertEqual(M.sans_montant(phrase, '[x]', expression=True), phrase)
                self.assertEqual(M.sans_montant(phrase, '[x]'), phrase)
