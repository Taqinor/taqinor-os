"""La table de la critique adverse du tour 7 (140 phrases, recopiée TELLE
QUELLE de ``docs/audits/l5-chantiers/lot3/critique-masque-tour7.md``) :
(phrase, masquée ?). Chaque ligne passe, ou figure dans ``LIMITES_CONNUES``
avec sa raison — dix au plus, jamais une fuite AVEC devise."""
from django.test import SimpleTestCase

from core import montants_ecrits as M

TABLE = [
    ('retenue de 900 DH', True),
    ('DH 900', True),
    ('5 KDH', True),
    ('900 D.H.', True),
    ('900-DH', True),
    ('900DHTTC', True),
    ('12 mille DH', True),
    ('solde : 4 500', True),
    ('chèque de 12 000', True),
    ('reste 4 500 à encaisser', True),
    ('Le client paie 12 000 en espèces', True),
    ('Il doit encore 3 200', True),
    ('1 200,50 dirhams', True),
    ('2.500 MAD', True),
    ('٩٠٠ درهم', True),
    ('900 درهم', True),
    ('900 dhs', True),
    ('acompte versé 15 000', True),
    ('Le client me doit 2 000', True),
    ('Il a donné 5000 cash', True),
    ('Il a versé 3 000 hier', True),
    ('Remise de 10 000 accordée', True),
    ('On lui rembourse 1 500', True),
    ('Total 45 000 TTC', True),
    ('45 000 TTC', True),
    ('Total : 45 000', True),
    ('Pénalité de 2 000', True),
    ('Marge 12 000 sur ce chantier', True),
    ('Tarif 3 500 la journée', True),
    ('Coût des travaux de reprise du mur : 4 800', True),
    ('Prix convenu avec le client hier : 7 000', True),
    ('Avoir de 650', True),
    ('Reste à payer 8 000', True),
    ('Facturer 350 en plus', True),
    ('MAD 1,200.00', True),
    ('12k DH', True),
    ('acompte de 12k', True),
    ('cinq mille dirhams', True),
    ('deux briques et demie de dirhams', True),
    ('4 500 dh à récupérer', True),
    ('4500drh', True),
    ('4500 Dhs.', True),
    ('900 DH/jour', True),
    ('300€', True),
    ('€ 300', True),
    ('$ 500', True),
    ('500 USD', True),
    ('caution 2 000', True),
    ("prime de 500 pour l'équipe", True),
    ('devis de 85 000', True),
    ('Devis à 85 000', True),
    ('facturé 1 200', True),
    ('Payé 1200/2400', True),
    ('versement 5 000', True),
    ('Virement reçu 20 000', True),
    ('Solde (4 500) à voir', True),
    ('Solde, soit 4 500', True),
    ('paiement du solde de tout compte 9 000', True),
    ('retenue 900,00', True),
    ('Il nous manque 900 balles', True),
    ('900 dirham', True),
    ('dix mille DH', True),
    ('4 500 à encaisser', True),
    ('Encaisser 4500 au client', True),
    ('Il faut récupérer 4 500 chez le client', True),
    ('Montant 1 250', True),
    ('12.000,00 DH', True),
    ('900\xa0DH', True),
    ('900\nDH', True),
    ('prix 0612', True),
    ('5 000 riyals', True),
    ('100 000 centimes', True),
    ('Prix du câble à revoir, rangée 3 panneau 12', False),
    ('Il faut avoir 12 câbles', False),
    ('Il faut avoir 12 vis inox', False),
    ('remise en état de 4 chevrons', False),
    ('Prix convenu 06 61 23 45 67', False),
    ('Prix convenu, appeler le 0661234567', False),
    ('Prix convenu, appeler le +212 661 23 45 67', False),
    ('norme européenne', False),
    ('Eurotherm', False),
    ('5 centimetres', False),
    ('5 centimètres', False),
    ('avant le 15/01', False),
    ('6 mm²', False),
    ('12 panneaux de 580 W', False),
    ('devis n° 2026-0412', False),
    ('facture F-2026-118', False),
    ('Facture 2026-118 à joindre', False),
    ('Devis de 12 panneaux', False),
    ("Devis d'extension 2 onduleurs", False),
    ('Remise des clés à 14h30', False),
    ('Remise des 4 clés au client', False),
    ('Remise à la terre 10 ohms', False),
    ('Remise en eau 2 bars', False),
    ('Avoir 3 échelles sur place', False),
    ('Il devait avoir 2 ouvriers', False),
    ('On doit avoir 25 cm entre les rails', False),
    ('Tranche 2 du chantier', False),
    ('Tranchée de 40 cm', False),
    ('Tranchées 12 mètres', False),
    ('Tranche de 6 disjoncteurs', False),
    ("Retenue d'eau 200 litres", False),
    ('Retenue par 4 vis', False),
    ("Paysage : 3 arbres font de l'ombre", False),
    ('Pays 212', False),
    ('Payer attention au rail 4', False),
    ('Coût en temps : 2 jours', False),
    ('Montant 3 du portique', False),
    ('Montants 60x60 à visser', False),
    ('Montant gauche 120 cm', False),
    ('Facture ONEE à photographier, compteur 45872', False),
    ('Facture ONEE 45872 à photographier', False),
    ('Onduleur 10 K, 3 phases', False),
    ('Tension 400 V', False),
    ('Irradiance 950 W/m²', False),
    ('Code portail 4512', False),
    ('Le client a 2 chiens', False),
    ('N° de série 123456789', False),
    ('Rendez-vous le 15 janvier 2027', False),
    ('Livraison le 3 mars', False),
    ('Prix fixé le 12 janvier', False),
    ('Paiement reçu le 15 janvier 2027', False),
    ('Solde prévu semaine 12', False),
    ('Câble 4x6 mm²', False),
    ('Température 45 °C', False),
    ('Rail de 3 200 mm', False),
    ('Rail MAD-12', False),
    ('Couple de serrage 14 Nm', False),
    ('Couple de serrage 12 N.m, avoir 2 clés', False),
    ('Encaissement de la boîte 60 mm', False),
    ('Encaisser 3 boîtes dans le mur', False),
    ('Le mur a été payé', False),
    ('Avoirs : 2 rails restants', False),
    ("Espèces d'oiseaux : 3 nids", False),
    ('Un centime de jeu', False),
    ('Réserve n° 3 sur le solde', False),
    ('Acompte de 30 % reçu', False),
    ('Virement attendu sous 48 h', False),
    ('la dhs', False),
]

#: Montants SANS devise que la règle laisse lisibles, et pourquoi.
LIMITES_CONNUES = {
    'Payé 1200/2400': "deux nombres séparés par une barre : la forme d'une date ou d'une référence",
    'Montant 1 250': "« montant » est aussi une pièce de structure (« Montant 45 tordu ») : sans devise ni "
                     "« de », le nombre qui le suit est un repère (règle tranchée, gelé n° 40)",
    'Il nous manque 900 balles': "argot sans devise ni mot d'argent ; « balles » est aussi un nom d'objet",
}


class TableDeLaCritiqueTests(SimpleTestCase):
    def test_table(self):
        self.assertEqual(len(TABLE), 140)
        self.assertLessEqual(len(LIMITES_CONNUES), 10)
        phrases = {phrase for phrase, _ in TABLE}
        for phrase, masquee in TABLE:
            with self.subTest(phrase=phrase):
                pris = bool(M.portees(phrase))
                if phrase in LIMITES_CONNUES:
                    # Une limite connue est une phrase à masquer, sans devise, qui ne l'est pas.
                    self.assertTrue(masquee)
                    self.assertFalse(pris, 'limite levée : la retirer de LIMITES_CONNUES')
                    self.assertFalse(M.AVEC_DEVISE.search(phrase))
                else:
                    self.assertEqual(pris, masquee)
                if not pris:
                    self.assertEqual(M.sans_montant(phrase, '[#]', expression=True), phrase)
        self.assertLessEqual(set(LIMITES_CONNUES), phrases)
