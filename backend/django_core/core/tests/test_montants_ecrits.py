"""Le détecteur de montants écrits (``core.montants_ecrits``) — tout repose
sur lui : la lecture interne (seule l'expression du montant est masquée) et
les documents du client.

Cinq tables paramétrées : ``MASQUE`` / ``LISIBLE`` (exemples des tours 5 à
7 du rejeu des droits), ``DEUX`` (gelé n° 40 : réserves à deux défauts),
``CRITIQUE`` (les 140 phrases du relecteur, recopiées telles quelles, avec
``LIMITES_CONNUES``), ``CONTRE_VERIFICATION`` (phrases hors réglage),
``NEUVES_AVEC`` / ``NEUVES_SANS`` (60 phrases neuves). D-CHL5-92, le nombre
nu : ``PRIX_NUS``, ``NOMBRES_TECHNIQUES``, ``UN_EXEMPLE_PAR_CONTEXTE``."""
from unittest import mock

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
#: Une fourchette que la devise ferme : ses deux bornes sont des montants. Sans
#: monnaie, ou quand le premier nombre est un rang ou un jour, rien ne change.
FOURCHETTES = [
 ('500 à 600 dhs', '[x]'), ('Compter 500 à 600 dhs de main', 'Compter [x] de main'),
 ('500 a 600 DH', '[x]'), ('de 500 à 600 DH', '[x]'), ('entre 500 et 600 DH', '[x]'),
 ('entre 1 500 et 2 000 dirhams', '[x]'), ('500-600 DH', '[x]'),
 ('500 - 600 DH', '[x]'), ('500 – 600 €', '[x]'),
 ('1 500-2 000 DH', '[x]'), ('1 500 à 2 000 DH TTC', '[x]'), ('500 ou 600 DH', '[x]'),
 ('500 ou 600 ou 700 DH', '[x]'), ('5 à 6 mille DH', '[x]'), ('5K à 6K DH', '[x]'), ('entre 5K et 6K DH', '[x]'),
 ('5 à 6 KDH', '[x]'), ('500 à 600 (DH)', '[x]'), ('12,50 à 13,50 DH le mètre', '[x] le mètre'),
 ('10 à 12 panneaux', '10 à 12 panneaux'), ('6-10 mm²', '6-10 mm²'),
 ('entre 10 et 12 modules', 'entre 10 et 12 modules'),
 ('3 ou 4 crochets', '3 ou 4 crochets'), ('500 à 600 kWh', '500 à 600 kWh'),
 ('Câble 6-10 mm², 900 DH', 'Câble 6-10 mm², [x]'),
 ('10 à 12 panneaux, 500 à 600 DH', '10 à 12 panneaux, [x]'),
 ('10 à 12 panneaux à 900 DH', '10 à 12 panneaux à [x]'),
 ('Lot 3 à 900 DH', 'Lot 3 à [x]'), ('Livré le 15 à 900 DH', 'Livré le 15 à [x]'),
 ('Rangée 3 - 900 DH', 'Rangée 3 - [x]'),
 ('Onduleur 5 - 900 DH', 'Onduleur 5 - [x]'), ('Vis 8x80 à 5 DH', 'Vis 8x80 à [x]'),
 ('Coffret DH 40 ou DH 63', 'Coffret DH 40 ou DH 63'),
 ('Disjoncteur 125 A 900 DH', 'Disjoncteur 125 A [x]'), ('500 A 600 DH', '[x]'),
 ('06 61 23 45 67 ou 900 DH', '06 61 23 45 67 ou [x]'),
 ('Rangée 12\n- 900 DH', 'Rangée 12\n- [x]'),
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


#: Gelé n° 40 — réserves dans un document du client : (texte, ce qui
#: s'imprime sans le droit). Un SECOND défaut ne disparaît jamais ; seule la
#: proposition bornée des deux côtés et sans mot de défaut part en entier.
DEUX = [
 ("Câble à tirer, retenue de 900 DH et goulotte à refixer", "Câble à tirer et goulotte à refixer"),
 # Ni mot de retenue orphelin, ni fragment : le défaut seul.
 ("Goulotte à refixer, 900 DH à déduire", "Goulotte à refixer"),
 ("Écrous desserrés, retenus 900 DH sur le solde", "Écrous desserrés"),
 ("Câble à tirer et 900 DH de retenue sur le coffret", "Câble à tirer et le coffret"),
 ("On retient 900 DH car le coffret est bruyant", "Le coffret est bruyant"),
 ("Retenue de 900 DH sur le solde car le coffret est bruyant", "Le coffret est bruyant"),
 ("Montant 45 tordu, à remplacer", "Montant 45 tordu, à remplacer"),
 ("Onduleur à refixer, retenue de 900 DH jusqu'à la reprise (avant le 15/01)", "Onduleur à refixer (avant le 15/01)"),
 ("Retenue de 900 DH, goulotte à refixer et câble à tirer", "Goulotte à refixer et câble à tirer"),
 ("Goulotte à refixer et câble à tirer, retenue de 900 DH", "Goulotte à refixer et câble à tirer"),
 ("Goulotte à refixer, retenue de 900 DH, câble à tirer", "Goulotte à refixer, câble à tirer"),
 ("Goulotte à refixer mais retenue de 900 DH, câble à tirer", "Goulotte à refixer, câble à tirer"),
 ("Goulotte à refixer, retenue de 900 DH mais câble à tirer", "Goulotte à refixer mais câble à tirer"),
 ("Goulotte à refixer puis câble à tirer, geste de 500 DH promis.", "Goulotte à refixer puis câble à tirer."),
 ("Retenue de 900 DH, goulotte à refixer, remise de 300 DH, câble à tirer", "Goulotte à refixer, câble à tirer"),
 ("Goulotte à refixer avec retenue de 900 DH et câble abîmé facturé 300 DH", "Goulotte à refixer et câble abîmé"),
 ("Tuile cassée ; reste 4 500 à encaisser ; photo à refaire", "Tuile cassée ; photo à refaire"),
 ("Goulotte à refixer. Geste de 500 DH promis. Joint à refaire", "Goulotte à refixer. Joint à refaire"),
 ("Câble abîmé - facturé 300 DH - à remplacer", "Câble abîmé - à remplacer"),
 ("Joint à refaire\nRetenue de 900 DH\nGoulotte à refixer", "Joint à refaire\nGoulotte à refixer"),
 ("Carrelage fendu retenue 900 DH et vis manquante", "Carrelage fendu et vis manquante"),
 ("Câble à remplacer pour 300 DH, goulotte à refixer", "Câble à remplacer, goulotte à refixer"),
 ("Retenue de 500 dirhams", ""),
 ("Prix du câble à revoir, rangée 3 panneau 12", "Prix du câble à revoir, rangée 3 panneau 12"),
 ("Carrelage fendu avec retenue de 900 DH (signalée le 01/12/2026)", "Carrelage fendu (signalée le 01/12/2026)"),
 ("Retenue de 900 DH (signalée le 01/12/2026 ; à lever avant le 15/01/2027 ; responsable : Karim)",
  "(signalée le 01/12/2026 ; à lever avant le 15/01/2027 ; responsable : Karim)"),
 ("Onduleur rayé, retenue de 900 DH.", "Onduleur rayé."),
 # RC10-1 — la phrase reste une phrase : ni « : » en tête, ni « Tant que … » orphelin.
 ("900 DH retenus : goulotte à refermer côté cour", "Goulotte à refermer côté cour"),
 ("Retenue de 900 DH : goulotte à refermer", "Goulotte à refermer"),
 ("Retenue de 900 DH tant que le coffret AC n'est pas fermé", "Le coffret AC n'est pas fermé"),
 ("Joint à refaire, retenue de 900 DH tant qu'il fuit", "Joint à refaire, il fuit"),
 ("Tant que le coffret n'est pas fermé, ne rien brancher, retenue de 900 DH",
  "Tant que le coffret n'est pas fermé, ne rien brancher"),
]


class ContreVerificationAdverseTests(SimpleTestCase):
    """Les deux listes de la contre-vérification adverse du 24/12 : ce qui
    était masqué à tort d'abord (ne cacher que les prix), puis les prix
    manqués (« k », « million », « MDH », second nombre d'une paire)."""
    SANS = ('Récupérer 1 échelle', 'Reste 150 ml', 'Facture de 2025', 'Facture de mars 2025',
            'Reste 3 panneaux à poser', 'Reste 20 m de câble', 'Manque 4 crochets', 'Total 18 modules',
            'Récupérer 2 clés chez le gardien', 'Reste 12 kg de visserie', 'Reste 2 jours de pose',
            'Livraison de 2026', 'Vendu 3 panneaux', 'Donné 2 clés au gardien', 'Vendredi 12 à 9 h',
            'Payer 1 ouvrier', 'Câble 10k ohm', 'Rendez-vous donné à 14 h', 'Négocié avec 2 voisins')
    AVEC = (('négocié à 78k', '78k'), ('Budget client 90 000 maximum', '90 000'),
            ('donné 300 au gardien', '300'), ('manque 1 800 sur le règlement', '1 800'),
            ('Vendu 1,2 million de dirhams', '1,2 million de dirhams'), ('Vendu à 81 000', '81 000'),
            ('1,2 MDH', '1,2 MDH'), ('Payé 40 000 / 81 000', '40 000 / 81 000'),
            ('Reste 2 MDH à encaisser', '2 MDH'), ('Prix 1,5 million', '1,5 million'))

    def test_rien_n_est_masque_a_tort(self):
        for texte in self.SANS:
            with self.subTest(texte=texte):
                self.assertEqual(M.portees(texte), [])

    def test_les_prix_sont_pris_en_entier(self):
        for texte, somme in self.AVEC:
            with self.subTest(texte=texte):
                pris = ' '.join(texte[a:b] for a, b in M.portees(texte))
                self.assertIn(somme, pris)
        self.assertEqual([t for t in ('Payé 40 000 sur 81 000',) if len(M.portees(t)) != 2], [])


class ProduitOuMontantTests(SimpleTestCase):
    """Un nom de produit ou une référence n'est pas un montant ; un nombre
    suivi d'une devise en est un. Colonnes : texte, lecture interne, document
    du client."""
    TABLE = (
        # Le modèle d'un onduleur : lisible (ROUGE sans la correction).
        ('Onduleur Deye 12K', 'Onduleur Deye 12K', 'Onduleur Deye 12K'),
        ('Onduleur hybride Deye 12K triphasé', 'Onduleur hybride Deye 12K triphasé',
         'Onduleur hybride Deye 12K triphasé'),
        ('Onduleur Deye 12K 900 DH', 'Onduleur Deye 12K [x]', 'Onduleur Deye 12K'),
        # Un calibre en K sans mot d'argent direct est lisible (fondateur,
        # 27/12/2026 : « il faut just cacher les prix rien dautre »).
        *((texte,) * 3 for texte in (
            'Onduleur Deye 12k', 'Onduleur Deye à 12K', 'Onduleur Deye 12K vendu', 'Prix onduleur Deye 12K',
            'Batterie Dyness 12K', 'Karim 12K')),
        ('Onduleur Deye 12K cash', 'Onduleur Deye [x] cash', 'Onduleur Deye'),
        # La référence collée devant le montant reste entière (ROUGE : « B »).
        ('B51 900 DH', 'B51 [x]', 'B51'), ('Modèle B51 1 900,50 DH', 'Modèle B51 [x]', 'Modèle B51'),
        ('F-2026-0042 900 DH', 'F-2026-0042 [x]', 'F-2026-0042'),
        # Un petit mot, une devise ou un mot d'argent collé n'est pas une référence.
        ('PAR51 900 DH', 'PAR[x]', 'PAR'), ('A51 900 DH', 'A[x]', ''), ('PU51 900 DH', 'PU[x]', 'PU'),
        ('TOTAL51 900 DH', 'TOTAL[x]', ''), ('soit 51 900 DH', 'soit [x]', ''),
        ('MC4 900 DH', 'MC4 [x]', 'MC4'), ('Disjoncteur C16 900 DH', 'Disjoncteur C16 [x]', 'Disjoncteur C16'),
        # P46-03 : une quantité n'est jamais réservée au bureau ; la somme, si.
        # Sans objet nommé, des milliers sont une somme (fondateur, 26/12/2026).
        ('Il manque 1 800', 'Il manque [x]', 'Il manque'),
        ('Il manque 1 800 m de câble', 'Il manque 1 800 m de câble', 'Il manque 1 800 m de câble'),
        ('Reste 1 800 boulon à poser', 'Reste 1 800 boulon à poser', 'Reste 1 800 boulon à poser'),
        ('Il manque 1 800 DH', 'Il manque [x]', 'Il manque'),
        ('Il manque 1 800 sur le règlement', 'Il manque [x] sur le règlement', 'Il manque'),
        # Sans devise ni mot d'argent : lisible, question posée au fondateur.
        ('Location nacelle 900', 'Location nacelle 900', 'Location nacelle 900'),
    )

    def test_table(self):
        for texte, lecture, document in self.TABLE:
            with self.subTest(texte=texte):
                self.assertEqual(M.sans_montant(texte, '[x]', expression=True), lecture)
                self.assertEqual(M.sans_proposition(texte), document)

    def test_aucune_fuite_dans_le_doute(self):
        """Contre-vérification adverse : un mot collé n'est pas une référence,
        « 45K » écrit dans une liste de prix est un prix. Aucun chiffre ne reste."""
        for texte in ('CLIENT A DONNE CHQ20 000 DH', 'SOLDE EST15 000 DH A ENCAISSER', 'RESTE MT7 500 DH',
                      "C'EST7 500 DH", 'P.U7 500 DH', 'VIR7 500 DH', 'NON7 500 DH', 'B20 000 DH',
                      'Prix onduleurs : Deye 12K, Huawei 15K', 'Prix onduleurs :\nDeye 45K\nHuawei 50K',
                      'Tarifs : panneaux 900 DH, onduleur Deye 45K', 'Client négocie : onduleur Huawei 45K, Deye 40K',
                      'Onduleur Deye 45K la pièce', 'Onduleur Deye 45K net', 'Payé 4 500 goulotte',
                      'Avance 2 000 carton de tuile', 'Solde 4 500 boulon'):
            with self.subTest(texte=texte):
                self.assertNotRegex(M.sans_montant(texte, '[x]', expression=True), r'\d')
        self.assertEqual([int(v) for v in M.montants_en_dirhams('CHQ20 000 DH, RESTE MT7 500 DH')], [20000, 7500])

    def test_la_somme_lue_est_celle_du_montant_seul(self):
        """ROUGE sans la correction : 51 900 lus pour « B51 900 DH »."""
        self.assertEqual([int(v) for v in M.montants_en_dirhams('B51 900 DH, puis 51 900 DH')], [900, 51900])


class CalibreOuMontantTests(SimpleTestCase):
    """Fondateur, 27/12/2026 : « pourquoi cacher les consignes et les horaires
    ??? il faut just cacher les prix rien dautre ». Un nombre n'est un montant
    que si une marque d'argent le touche ou le gouverne directement ; calibre,
    heure et date restent lisibles, même à côté d'un vrai montant."""
    LISIBLES = (
        'Installer onduleur Huawei 10K et batterie 5K', 'Disjoncteur DH 125 A à poser',
        'Disjoncteur DH 125A à poser', 'DH 125 A', 'Solde payé. Onduleur Deye 12K posé.',
        'Solde payé, onduleur Deye 12K posé', 'Solde payé onduleur Deye 12K posé', 'Solde payé batterie 5K posée',
        'Coffret DH 63 posé, onduleur Deye 12K', 'Coffret DH 63 et armoire DH 125',
        'Coffret DH 63 posé, disjoncteur DH 125 A à poser', 'Remplacer le 10K par un 12K', '10K', 'Onduleur 5 kW',
        'Passer de 8K à 12K', "Passer l'onduleur Deye à 12K", 'Onduleur réglé à 10K',
        'Onduleur Huawei 10K à régler', 'Onduleur Deye 12K vendu avec batterie 5K',
        "Facture de l'onduleur Deye 12K à joindre", "Prix de l'onduleur 12K à confirmer",
        'Acompte reçu installer 10K demain', 'Devis signé : onduleur Deye 12K, batterie 5K', 'Il a payé un 12K',
        'Solde du 12K Huawei à voir', 'Acompte reçu à 14:30', 'Acompte reçu à 14h30',
        'Solde à encaisser vendredi 24', 'Solde payé le 24/12/2026 à 9 h', 'Le client veut un 12K',
        'DISJONCTEUR DH 125 A A POSER', 'Disjoncteur DH 63 4P', 'DISJONCTEUR DH 125 A POSER',
        'DISJONCTEUR DH 63 A LA CAVE', 'Disjoncteur DH 125 à poser', '2 onduleurs 10K, câble 6 mm², 125 A',
        'Disjoncteur dh 125 A', 'Onduleur Huawei SUN2000 10K-MAP0', 'Câble 10K Ω', 'Compresseur 12K BTU',
        'Solde payé et coffret DH 63 posé', 'Facture client, coffret DH 63 posé', 'Reste 10K à poser',
        'Deye 12K payé par le client', 'Onduleur Deye 45K au lieu de 50K', 'Acheté onduleur Deye 45K',
        'Offre onduleur Deye 45K', 'Onduleur Deye 45K + batterie 30K', 'Deye 45K',
    )
    CACHES = (
        ('Installer onduleur Huawei 10K et batterie 5K. Le client a payé 12 000 DH.',
         'Installer onduleur Huawei 10K et batterie 5K. Le client a payé [x].'),
        ('Disjoncteur DH 125 A à poser, solde 4 500 DH', 'Disjoncteur DH 125 A à poser, solde [x]'),
        ('Coffret DH 63 posé, onduleur Deye 12K. Reste 4 500 DH à payer.',
         'Coffret DH 63 posé, onduleur Deye 12K. Reste [x] à payer.'),
        ('Payé 900 DH. Coffret DH 63 posé, onduleur Deye 12K', 'Payé [x]. Coffret DH 63 posé, onduleur Deye 12K'),
        ('Prix convenu : 45 000 DH, onduleur Deye 12K', 'Prix convenu : [x], onduleur Deye 12K'),
        ('Retenue 900 DH, onduleur 10K', 'Retenue [x], onduleur 10K'),
        ('Onduleur Deye 12K 45 000 DH', 'Onduleur Deye 12K [x]'), ('Acompte de 12k', 'Acompte de [x]'),
        ('acompte 12K', 'acompte [x]'),
        ('acompte de 12K sur onduleur Deye 10K', 'acompte de [x] sur onduleur Deye 10K'),
        ('Solde 12K', 'Solde [x]'), ('Solde Karim 12K', 'Solde Karim [x]'), ('Prix : 45K', 'Prix : [x]'),
        ('Prix onduleur : 45K', 'Prix onduleur : [x]'), ('négocié à 78k', 'négocié à [x]'),
        ('Vendu 45K au lieu de 50K', 'Vendu [x] au lieu de [x]'), ('Payé 40K sur 80K', 'Payé [x] sur [x]'),
        ('12K cash', '[x] cash'), ('12k DH', '[x]'), ('12K DH', '[x]'), ('DH 12K', '[x]'),
        ('PAYE DH 900 A KARIM', 'PAYE [x] A KARIM'), ('12K€', '[x]'),
        ('Budget client 90K maximum', 'Budget client [x] maximum'),
        ('Onduleur Deye facturé 45K', 'Onduleur Deye facturé [x]'),
        ('Reste 12K à encaisser', 'Reste [x] à encaisser'), ('Il reste 12K', 'Il reste [x]'),
        ('Négocié entre 45K et 50K', 'Négocié entre [x] et [x]'),
        ('prix entre 45K et 50K', 'prix entre [x] et [x]'), ('12K payés hier', '[x] payés hier'),
        ("12K d'acompte", "[x] d'acompte"), ('Offre à 45K', 'Offre à [x]'), ('Valeur 45K', 'Valeur [x]'),
        ('DH 900 A PAYER', '[x] A PAYER'), ('DH 4 500 A LA LIVRAISON', '[x] A LA LIVRAISON'),
        ('DH 125 à payer', '[x] à payer'), ('DH 125 a payer', '[x] a payer'), ('DH 125', '[x]'), ('MAD 900', '[x]'),
        ('€ 300', '[x]'), ('Disjoncteur DH 125 A 900 DH', 'Disjoncteur DH 125 A [x]'),
        ('Disjoncteur 900 DH', 'Disjoncteur [x]'), ('Disjoncteur 125 A à 900 DH', 'Disjoncteur 125 A à [x]'),
        ('Le client doit 12K', 'Le client doit [x]'), ('Le client doit encore 12K', 'Le client doit encore [x]'),
        ('Acompte (12K)', 'Acompte ([x])'), ('Acompte de 12,5K', 'Acompte de [x]'), ('Payé 12 k', 'Payé [x]'),
        ('marge 12K', 'marge [x]'), ('versement 12K', 'versement [x]'), ('Reste à payer 12K', 'Reste à payer [x]'),
        ('Coffret DH 63, 900 DH', 'Coffret DH 63, [x]'), ('12K TTC', '[x] TTC'),
    )

    def test_un_calibre_une_heure_une_date_ne_sont_jamais_caches(self):
        for texte in self.LISIBLES:
            with self.subTest(texte=texte):
                self.assertEqual(M.portees(texte), [])
                self.assertEqual(M.sans_montant(texte, '[x]', expression=True), texte)

    def test_un_montant_reste_cache_et_lui_seul(self):
        for texte, attendu in self.CACHES:
            with self.subTest(texte=texte):
                self.assertEqual(M.sans_montant(texte, '[x]', expression=True), attendu)


class DatesTests(SimpleTestCase):
    """Une date n'est jamais un montant ; « dû » (accent) reste un mot d'argent."""

    def test_table(self):
        for texte, masque in (
                ('Pose du 24 déc.', None), ('Pose du 10 au 12 janvier', None),
                ('Livraison prévue le 3 mars', None), ('RDV du 5', None), ('du 24', None),
                ("Pose du 24 déc. : le client n'a pas encore confirmé.", None),
                ('Acompte du 24 déc. : 4 500 DH', '4 500 DH'),
                ('Solde dû 4 500', '4 500'), ('Dû : 900', '900')):
            with self.subTest(texte=texte):
                lu = M.sans_montant(texte, 'X', expression=True)
                self.assertEqual(lu, texte if masque is None else texte.replace(masque, 'X'))


class ReservesADeuxDefautsTests(SimpleTestCase):
    def test_jamais_un_fragment(self):
        """Plus aucun mot du défaut : la ligne type, jamais « On »."""
        self.assertEqual(M.reserve_sans_montant('On retient 900 DH', 3),
                         'Réserve n° 3 — détail au dossier du chantier')
        self.assertEqual(M.reserve_sans_montant('900 DH à déduire du solde', 4),
                         'Réserve n° 4 — détail au dossier du chantier')

    def test_table(self):
        self.assertGreaterEqual(len(DEUX), 12)
        for texte, attendu in DEUX:
            with self.subTest(texte=texte):
                lu = M.sans_proposition(texte)
                self.assertEqual(lu, attendu)
                self.assertEqual(M.portees(lu), [])
                self.assertNotIn('réservé au bureau', lu)

    def test_aucun_defaut_ne_disparait(self):
        defauts = ('à tirer', 'à refixer', 'à remplacer', 'à refaire', 'abîmé', 'fendu',
                   'manquante', 'cassée', 'tordu', 'rayé')
        for texte, _ in DEUX:
            lu = M.sans_proposition(texte).lower()
            for mot in defauts:
                if mot in texte.lower():
                    with self.subTest(texte=texte, defaut=mot):
                        self.assertIn(mot, lu)


CRITIQUE = [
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

#: Montants SANS devise que la règle laisse lisibles, et pourquoi : la même
#: phrase peut dire une quantité ou un repère, qu'on ne cache jamais.
LIMITES_CONNUES = {
    'Location nacelle 900': "aucun mot d'argent : 900 peut être un modèle de nacelle",
    'Il manque 300': 'trois chiffres sans objet : aussi bien 300 vis',
    'Coffret posé, il manque 1 800': 'un matériel est nommé avant : le nombre peut le compter',
    'Montant 1250': "« montant » est aussi une pièce de structure, 1250 sa cote",
    'Laisser 300 à Karim': "la personne n'est pas nommée par son rôle (gardien, client…)",
    'Demande 1 500 pour le passage': "« demander » n'est pas un verbe d'argent ici",
}


class TableDeLaCritiqueTests(SimpleTestCase):
    def test_table(self):
        self.assertEqual(len(CRITIQUE), 140)
        for phrase, masquee in CRITIQUE:
            with self.subTest(phrase=phrase):
                pris = bool(M.portees(phrase))
                self.assertEqual(pris, masquee)
                if not pris:
                    self.assertEqual(M.sans_montant(phrase, '[#]', expression=True), phrase)

    def test_les_limites_connues_echappent_encore(self):
        self.assertLessEqual(len(LIMITES_CONNUES), 10)
        self.assertFalse(set(LIMITES_CONNUES) & {phrase for phrase, _ in CRITIQUE})
        for phrase, raison in LIMITES_CONNUES.items():
            with self.subTest(phrase=phrase):
                self.assertTrue(raison)
                self.assertEqual(M.portees(phrase), [], 'limite levée : la retirer de LIMITES_CONNUES')
                self.assertFalse(M.AVEC_DEVISE.search(phrase))


#: Contre-vérification du 24/12 (R3) — phrases HORS de celles sur lesquelles
#: la règle a été réglée : (phrase, ce qui est pris, dans l'ordre).
CONTRE_VERIFICATION = [
    ('SOLDE 4 500', ['4 500']), ('RETENUE DE 900', ['900']), ('PAYÉ 900', ['900']),
    ('Payé 3 000 espèces', ['3 000']), ('Entre 900 et 1 200 DH', ['Entre 900 et 1 200 DH']),
    ('de 900 à 1 200 DH', ['de 900 à 1 200 DH']), ('900-1200 DH', ['900-1200 DH']),
    ('Payé 1200/2400', ['1200/2400']), ('Il nous manque 900 balles', ['900 balles']),
    ('deux briques et demie de dirhams', ['deux briques et demie de dirhams']),
    ('Reste 4 500 de solde', ['4 500']), ('900 de retenue', ['900']),
    ('Compteur à remplacer, facturé 900', ['900']),
    # Jamais pris : un nombre après un mot de mesure, une unité, un rang.
    ('Compteur total : 45872', []), ('Pression réglée : 3', []), ('Total modules : 96', []),
    ('Tension 230 V', []), ('Production 4500 kWh', []), ('Total : 12 m de câble', []),
    ('Intensité totale 16 A', []), ('Total 96 %', []), ('total 30 mm', []),
    ('Payé le 12/01', []), ('4 balles de laine', []), ('12 briques cassées', []),
    ('FACTURE ONEE 45872', []), ('Montant 45 tordu, à remplacer', []),
]


class ContreVerificationTests(SimpleTestCase):
    def test_table(self):
        for phrase, attendu in CONTRE_VERIFICATION:
            with self.subTest(phrase=phrase):
                self.assertEqual([phrase[a:b] for a, b in M.portees(phrase)], attendu)

    def test_rang_puis_montant_le_rang_reste(self):
        for phrase in ('Rangée 3 - 900 DH', 'panneau 12 à 900 DH'):
            self.assertEqual([phrase[a:b] for a, b in M.portees(phrase)], ['900 DH'])


#: 60 phrases NEUVES (règle définitive du 24/12), écrites AVANT tout réglage
#: et jamais utilisées pour régler le détecteur : 30 avec montant, 30 sans
#: (consignes d'accès avec code et heure, horaires, mesures). Score au premier
#: passage : 56/60 (28 + 28) ; les quatre ratés corrigés depuis : « Reste
#: 7 500 à la livraison », « Payé 40 000 sur 81 000 », « le voisin du 14 »
#: (« du » pris pour « dû »), « total onduleurs : 2 ».
NEUVES_AVEC = [
    ('Le voisin réclame 2 000 DH pour le passage', ['2 000 DH']),
    ('Avance de 5 000 reçue ce matin', ['5 000']),
    ('Reste 7 500 à la livraison', ['7 500']),
    ('Il a réglé 3 200 par virement', ['3 200']),
    ('Le client retient 1 500 jusqu\'à la reprise', ['1 500']),
    ('La nacelle coûte 800 par jour', ['800']),
    ('Acompte 30 000 encaissé, solde 51 000', ['30 000', '51 000']),
    ('Facturer 450 DH de déplacement', ['450 DH']),
    ('Geste commercial : 1 000 dirhams', ['1 000 dirhams']),
    ('ENCAISSER 12 000 AVANT DE POSER', ['12 000']),
    ('Doit 900 depuis mars', ['900']),
    ('On lui a versé 2 500 en liquide', ['2 500']),
    ('Supplément de 350 MAD pour le coffret', ['350 MAD']),
    ('Le gardien demande 50 DH par passage', ['50 DH']),
    ('Tranche pose : 24 300 DH TTC', ['24 300 DH TTC']),
    ('Prix revu à 78 000 après remise', ['78 000']),
    ('Remise exceptionnelle 2 000', ['2 000']),
    ('Pénalité de retard 500 par jour', ['500']),
    ('Chèque n° 4471 de 15 000 remis au bureau', ['15 000']),
    ('Il manque 1 200 DH sur le règlement', ['1 200 DH']),
    ('Coût de la grue : entre 1 500 et 2 000 DH', ['entre 1 500 et 2 000 DH']),
    ('Solde restant dû 8 100', ['8 100']),
    ('Payé 40 000 sur 81 000', ['40 000', '81 000']),
    ('Avoir de 600 DH à déduire', ['600 DH']),
    ('Le client paiera 5 000 à la mise en service', ['5 000']),
    ('Caution 3 000 rendue', ['3 000']),
    ('Devis complémentaire à 4 200 DH envoyé', ['4 200 DH']),
    ('Il a encaissé le chèque de 9 000', ['9 000']),
    ('Facture de 1 850,50 DH impayée', ['1 850,50 DH']),
    ('3 500 DH en espèces remis à Karim', ['3 500 DH']),
]
NEUVES_SANS = [
    'Code portail 4582, sonner à 9 h',
    'Digicode 1947 puis 2e étage porte gauche',
    'Ouvert de 8 h 30 à 12 h et de 14 h à 18 h',
    'Appeler le gardien au 06 12 34 56 78 avant 10 h',
    '12 rue des Orangers, villa 7',
    'Onduleur n° de série SN2209 4471 8830',
    'Tension string 1 : 412 V, string 2 : 409 V',
    'Courant de court-circuit 13,8 A',
    'Puissance installée 6,6 kWc sur 12 panneaux',
    'Production du jour 28 kWh',
    'Compteur relevé à 45 872',
    'Pression du circuit 3 bar',
    'Clé chez le voisin du 14',
    'Passer après 17 h, le client rentre à 16 h 45',
    'Hauteur sous faîtage 6 m, échelle de 8 m',
    'Disjoncteur 32 A à remplacer par un 40 A',
    'Section du câble 6 mm², longueur 35 m',
    'Parking au sous-sol, place 23',
    'Badge 0457 à demander à l\'accueil',
    'Rendez-vous le 15/01/2027 à 9 h',
    'Total modules : 18, total onduleurs : 2',
    'Reste 4 panneaux à poser demain',
    'Il manque 6 crochets et 2 rails',
    'Étage 3, appartement 12, interphone 312',
    'Résistance d\'isolement 550 MΩ',
    'Inclinaison 20°, azimut 185',
    'Retour prévu semaine 3',
    'Ticket SAV-2026-0457 lié',
    'Le client doit confirmer avant vendredi',
    'Régler le variateur sur 50 Hz',
]


class PhrasesNeuvesTests(SimpleTestCase):
    def test_trente_avec_montant(self):
        self.assertEqual(len(NEUVES_AVEC), 30)
        for phrase, attendu in NEUVES_AVEC:
            with self.subTest(phrase=phrase):
                pris = [phrase[a:b].lower() for a, b in M.portees(phrase)]
                self.assertEqual(pris, [a.lower() for a in attendu])

    def test_trente_sans_montant_lues_mot_pour_mot(self):
        self.assertEqual(len(NEUVES_SANS), 30)
        for phrase in NEUVES_SANS:
            with self.subTest(phrase=phrase):
                self.assertEqual(M.sans_montant(phrase, '[x]', expression=True), phrase)


#: ACHT1922 — (texte, lecture interne) : les sommes sans devise, et la gamme DH.
SOMMES_SANS_DEVISE = [
    ('Montant 1 250', 'Montant [x]'), ('Montant 1 250, à régler samedi', 'Montant [x], à régler samedi'),
    ('Montant 12 500 payé hier', 'Montant [x] payé hier'), ('montant 1250,00', 'montant [x]'),
    ('Le montant est de 1 250', 'Le montant est de [x]'), ('Le montant est de 1250', 'Le montant est de [x]'),
    ('Montant 1 250 à voir samedi', 'Montant [x] à voir samedi'),
    ('Le montant sera 3 400 environ', 'Le montant sera [x] environ'),
    ('Montant 1 250 samedi avec Karim', 'Montant [x] samedi avec Karim'),
    ('Montant 1 250 à confirmer', 'Montant [x] à confirmer'),
    ('Laisser 300 au gardien', 'Laisser [x] au gardien'),
    ('Laissé 1 500 pour le chauffeur', 'Laissé [x] pour le chauffeur'),
    ('Coffret DH 63 DH', 'Coffret [x] DH'),
    ("Laisser encore 200 à l'équipe", "Laisser encore [x] à l'équipe"),
    ('retenue, après discussion avec le client, de 900', 'retenue, après discussion avec le client, de [x]'),
    ('Retenue, vue avec Karim, de 1 200', 'Retenue, vue avec Karim, de [x]'),
    ('retenue de 900 appliqués', 'retenue de [x] appliqués'), ('Retenue de 450 déduits', 'Retenue de [x] déduits'),
    ('Il manque 1 800', 'Il manque [x]'),
    ('Client vu ce matin. Il manque 1 800.', 'Client vu ce matin. Il manque [x].'),
    ('il manque encore 12 500, à revoir avec lui', 'il manque encore [x], à revoir avec lui'),
    ('Il nous manque 1 800', 'Il nous manque [x]'), ('IL MANQUE 1 800 !', 'IL MANQUE [x] !'),
    # Une gamme de matériel n'est pas un prix ; dans le doute, c'en est un.
    ('Coffret DH 63', 'Coffret DH 63'), ('Coffret DH 63 à refixer', 'Coffret DH 63 à refixer'),
    ('Coffret DH 63 pour le garage', 'Coffret DH 63 pour le garage'),
    ('Remplacer le sectionneur DH 125', 'Remplacer le sectionneur DH 125'),
    ('Coffret DH 900', 'Coffret [x]'), ('Coffret DH 63 000', 'Coffret [x]'), ('Coffret 63 DH', 'Coffret [x]'),
    ('Coffret dh 63', 'Coffret [x]'), ('Coffret DH 63 TTC', 'Coffret [x] TTC'), ('Coffret DH 63,50', 'Coffret [x]'),
    ('Coffret DH 63 payé', 'Coffret [x] payé'), ('Prix coffret DH 63', 'Prix coffret [x]'),
    ('Coffret DH 63, vis DH 40', 'Coffret [x], vis [x]'), ('Gardien DH 63', 'Gardien [x]'),
]

#: ACHT1922 — phrases de chantier sans aucun montant : quantités, références,
#: puissances, cotes, dates. Lues mot pour mot.
CHANTIER_SANS_MONTANT = [
    'Montant 45 tordu', 'Montant 1250', 'Montant 1 250 tordu', 'Montant 1 250, à refixer', 'Montant 1 250 mm',
    'Montant 1 250 côté cour', 'Montant 1250 percé', 'Montants 3 et 4 à redresser', 'Montant 2 à reprendre',
    'Montant 1 250 x 40', 'Montant 6005 en aluminium', 'Montant droit 1 250 mm', 'Hauteur du montant 1 250',
    'Montant A12 à visser', 'Montant 40x40 à couper', '4 montants de 2 m', 'Montant 40x40', 'montant 40x40',
    'Montant 1 250 à redresser', 'Montant 1 250 en alu', 'Montant 1 250 de la façade', 'Montant 1 250 abîmé',
    'Le montant est tordu', 'Le montant est de 2 m', 'La hauteur du montant est de 1 250',
    'Laisser 30 cm au bord du toit', 'Laisser 300 mm au faîtage', 'Laisser 2 clés au gardien',
    'Laisser 300 vis au gardien', 'Laisser 300 au bord', 'Laisser 300 entre les rails', 'Laisser 12 au gardien',
    'Laisser le code 4512 au gardien', 'Laisser le badge 0457 au gardien', 'Laisser 3 jours au client',
    'Laisser 100 m de câble au client', 'Laisser 500 de chaque côté', 'Laissé 4 tuiles de rechange au client',
    'Laisser 150 pour la dilatation', 'Laisser passer 24 h', 'Laisser le client confirmer le 15',
    'Laisser onduleur Deye 12K au garage', 'Laisser les 2 échelles chez le voisin', 'Laisser 200 à droite du compteur',
    'Retenue, côté cour, de 4 vis', "Retenue d'eau, côté jardin, de 200 litres", 'Retenue, côté rue, de 12 crochets',
    'Retenue par 4 vis, à droite, de 8 mm', 'Bâche retenue, côté nord, par 6 sangles',
    'Étiquettes : 18 autocollants appliqués', '2 couches appliquées', 'Joint appliqué sur 12 m',
    'Total 120 appliqués', 'Laisser 300 au voisinage',
    '3 enduits appliqués le 12/01/2027', '4 points accordés avec le voisin',
    'Il manque 1 800 vis', 'Il manque 1 800 boulon', 'Il manque 1 800 m de câble', 'Vis : il manque 1 800',
    'Vis M8 livrées. Il manque 1 800', 'Il manque 1 800, des vis et des boulons', 'Il manque 1 800 tuiles',
    'Il manque 1 800 mm', 'Il manque 1 800 entre appuis', 'Il manque 12 crochets', 'Il manque 40 m de câble',
    'Il manque 2 disjoncteurs 16 A', 'Il manque la page 3 du plan', 'Il manque 300', 'Il manque 6 kWc sur le toit sud',
    'Coffret DH 63', 'Coffrets DH 63 à étiqueter', 'Armoire DH 125 au sous-sol', 'Sectionneur DH 40 côté DC',
    'Coffret DH 63 contre le mur', 'Coffret DH 63 remis en place', 'COFFRET DH 63', 'Coffret DC 1000 V',
    'Coffret IP65 au garage', 'Disjoncteur C63', 'Disjoncteur courbe C 32 A', 'Parafoudre type 2, 40 kA',
    'Différentiel 30 mA à tester', 'Fusible gPV 15 A', 'Sectionneur 1000 V 32 A', 'Interrupteur 4P 63 A',
    'Onduleur 100 kW', 'Onduleur SUN-12K-SG04LP3', 'Panneau 580 W, 144 cellules', 'Batterie 10,24 kWh',
    'Batterie 51,2 V 200 Ah', 'Puissance crête 9,6 kWc', 'Câble solaire 6 mm² rouge, 80 m', 'Câble R2V 5G10',
    'Tube IRL 32, 14 m', 'Chemin de câble 200 x 60', 'Rail alu 4 200 mm', 'Vis M8 x 80', 'Boulons M10, 24 pièces',
    'String 2 : 14 modules', 'Tension à vide 685 V', 'Courant 13,8 A', 'Terre mesurée à 12 ohms',
    'Isolement 2 000 MΩ', 'Serrage 16 Nm', 'Azimut 170, pente 15°', 'Toit de 120 m²', 'Portée 1 800 entre appuis',
    'Entraxe 1 200', 'Référence JKM580N-72HL4', 'Série 2407123456', 'Dossier CH-2026-0191', 'Bon BL-2026-0033',
    'Devis DV-2026-0184 signé', 'Facture F-2026-0191 à joindre', 'Réserve n° 4 levée', 'Plan indice 3 du 12/11/2026',
    'Pose le 24 décembre 2026', 'Visite le 05/01/2027 à 10 h 30', 'Semaine 52 fermée', 'Contrôle prévu en 2027',
    'Pose du 4 au 6 janvier', 'Appeler le 06 61 23 45 67', 'Étage 2, porte 14', 'Code du portail 2580',
    '3 techniciens sur place', 'Départ à 7 h 30, 45 km', 'Photo 12 à refaire', 'Garantie 25 ans',
]


class PhrasesQueLeDetecteurLaissaitPasserTests(SimpleTestCase):
    """ACHT1922 — « Il manque 1 800 », sans objet nommé, est une somme ; dès
    qu'un matériel est nommé, c'est une quantité, lue mot pour mot."""

    def test_les_sommes_partent_et_leurs_voisins_restent(self):
        for texte, attendu in SOMMES_SANS_DEVISE:
            with self.subTest(texte=texte):
                self.assertEqual(M.sans_montant(texte, '[x]', expression=True), attendu)

    def test_les_phrases_de_chantier_sont_lues_mot_pour_mot(self):
        self.assertGreaterEqual(len(CHANTIER_SANS_MONTANT), 100)
        for texte in CHANTIER_SANS_MONTANT:
            with self.subTest(texte=texte):
                self.assertEqual(M.sans_montant(texte, '[x]', expression=True), texte)


#: Rejeu 15 — un nombre porté par une marque de monnaie, avant ou après, est un
#: montant ; le nombre voisin (rang, date, téléphone, quantité) reste entier.
MONNAIE_QUI_ECHAPPAIT = [
 ('Reste 1.2M DH à payer', 'Reste [x] à payer'), ('Projet à 1,2 M DH', 'Projet à [x]'), ('1,2 M€', '[x]'),
 ('3 millions DH', '[x]'), ('2 millions de drahem', '[x]'), ('DH 1.2M', '[x]'), ('DH 12 mille', '[x]'),
 ('Payé 12 000 (DH) hier', 'Payé [x] hier'), ('Vu Karim, 12 000 [DH] hier', 'Vu Karim, [x] hier'),
 ('12 000 (en dirhams) vus', '[x] vus'), ('12 000 (DH cash) vus', '[x] (DH cash) vus'), ('(900) DH', '[x]'),
 ('(DH) 12 000', '[x]'), ('DH (12 000)', '[x]'), ('Montant (DH) : 12 000', 'Montant [x]'),
 ('Réparation 1 200,- DH', 'Réparation [x]'), ('Réparation 1 200.- DH', 'Réparation [x]'), ('900/- DH', '[x]'),
 ('Réparation 1 200,- voir Karim', 'Réparation [x] voir Karim'), ('DH-900', '[x]'), ('1’200 DH', '[x]'),
 ('drahem 500', '[x]'), ('500 drahem au gardien', '[x] au gardien'), ('500 drhm', '[x]'), ('500 dhm', '[x]'),
 ('derham 500', '[x]'), ('500 derham', '[x]'), ('5 dirhem', '[x]'), ('500 dh.', '[x].'), ('dh. 500', '[x]'),
 ('500 dhs.', '[x].'), ('cinq mille drahem', '[x]'), ('درهم 500', '[x]'), ('500 درهم', '[x]'), ('500 د.م', '[x]'),
 ('٥٠٠ درهم', '[x]'), ('Rangée 3 - DH 900', 'Rangée 3 - [x]'), ('panneau 3 DH 900', 'panneau 3 [x]'),
 ('panneau 12\nDH 900 payé', 'panneau 12\n[x] payé'), ('lot 4 1 200 DH', 'lot 4 [x]'),
 ('le 12/11 900 DH', 'le 12/11 [x]'), ('06 61 22 33 44 900 DH', '06 61 22 33 44 [x]'),
 ('DH 900 3 panneaux', '[x] 3 panneaux'), ('12 DH 50', '[x]'), ('un DH 63 payé', 'un [x] payé'),
 ('câble 10 m DH 63', 'câble 10 m [x]'), ('900 DH 125 A', '[x] DH 125 A'), ('40 et DH 63', '40 et [x]'),
]
#: « DH » devant un nombre reste un prix dès que rien ne nomme un appareil, et
#: un prix écrit à côté d'une référence part seul.
PRIX_A_COTE_D_UN_APPAREIL = [
 ('Coffret DH 40 et 900 DH', 'Coffret DH 40 et [x]'), ('Coffret DH 40 et DH 900', 'Coffret DH 40 et [x]'),
 ('Coffret DH 40 et DH 63 payé', 'Coffret DH 40 et [x] payé'), ('Coffret DH 63 40 DH', 'Coffret DH 63 [x]'),
 ('Coffret DH 40 et DH 63 : 900 DH', 'Coffret DH 40 et DH 63 : [x]'), ('Coffret : DH 63', 'Coffret : [x]'),
 ('Coffret remis au gardien DH 50', 'Coffret remis au gardien [x]'), ('Coffret facturé DH 63', 'Coffret facturé [x]'),
 ('DH 63 et DH 125', '[x] et [x]'), ('Nacelle 50 DH 63 coffrets', 'Nacelle [x] 63 coffrets'),
 ('OK pour 10K', 'OK pour [x]'), ('OK pour 45K TTC', 'OK pour [x] TTC'), ('Offre à 45K', 'Offre à [x]'),
 ('Offre à 45K hybride', 'Offre à [x] hybride'), ('Prix hybride : 45K', 'Prix hybride : [x]'),
]
REFERENCES_D_APPAREIL = [
 'Coffret DH 40 et DH 63', 'Coffret DH 40 et DH 63 à refixer', 'Coffrets DH 40, DH 63 et DH 125',
 'Coffret DH 40/DH 63', 'Coffret DH 63 ou DH 80 selon stock', 'Disjoncteurs DH 63 et DH 125',
 'Disjoncteur DH 40 puis DH 63 A', 'Disjoncteur différentiel DH 63 à changer', 'Coffret AC Schneider DH 63 posé',
 'Calibre DH 63', 'Interrupteur sectionneur DH 125 kA', 'Sectionneur DH 100 posé', 'DH 63 du coffret à changer',
 '2 DH 63 et 1 DH 125 A', 'Poser DH 63 puis DH 40', 'Remplacer DH 63 par DH 125', 'DH 30 mA à tester',
 'Coffret DH (3 pôles)', 'Rail MAD-12', 'Réglé en DH. 3 panneaux posés',
 'OK pour 10K hybride', 'OK pour 10K Deye', 'OK pour 12K kWc', 'Onduleur OK pour 12K', 'Offre de 10K hybride',
 'Prix 10K hybride à revoir', 'Batterie 10K OK',
]


class MarquesDeMonnaieTests(SimpleTestCase):
    def test_la_monnaie_est_masquee_et_elle_seule(self):
        for phrase, attendu in MONNAIE_QUI_ECHAPPAIT + PRIX_A_COTE_D_UN_APPAREIL:
            with self.subTest(phrase=phrase):
                self.assertEqual(M.sans_montant(phrase, '[x]', expression=True), attendu)

    def test_une_reference_d_appareil_est_lue_mot_pour_mot(self):
        for phrase in REFERENCES_D_APPAREIL:
            with self.subTest(phrase=phrase):
                self.assertEqual(M.sans_montant(phrase, '[x]', expression=True), phrase)

    def test_les_deux_bornes_d_une_fourchette_en_monnaie_sont_masquees(self):
        for phrase, attendu in FOURCHETTES:
            with self.subTest(phrase=phrase):
                self.assertEqual(M.sans_montant(phrase, '[x]', expression=True), attendu)

    def test_le_multiplicateur_compte_dans_la_somme_lue(self):
        for phrase, somme in (('1.2M DH', 1200000), ('1,2 MDH', 1200000), ('12 mille DH', 12000), ('DH 12K', 12000),
                              ('5 KDH', 5000), ('drahem 500', 500), ('Rangée 3 - DH 900', 900)):
            with self.subTest(phrase=phrase):
                self.assertEqual(M.montants_en_dirhams(phrase), [somme])


#: D-CHL5-92 : un nombre NU qui ressemble à un prix. (phrase, lue sans le droit)
PRIX_NUS = [
 # nK, nM
 ('Karim 12K', 'Karim [x]'), ('Voir Karim pour les 12K', 'Voir Karim pour les [x]'),
 ('12K pour Karim', '[x] pour Karim'),
 ('Prends 12K', 'Prends [x]'), ('10K', '[x]'), ('Karim demande 12 K', 'Karim demande [x]'),
 ('On est à 22K', 'On est à [x]'),
 ('Voir pour 2M', 'Voir pour [x]'), ('12,5K et on signe', '[x] et on signe'), ('KARIM 12K', 'KARIM [x]'),
 ('Entre 10K et 12K', '[x]'), ('10 à 12K', '[x]'),
 # Quatre chiffres ou plus
 ('onduleur à 18 500', 'onduleur à [x]'), ('reste 8500', 'reste [x]'), ('Onduleur Deye 18 500', 'Onduleur Deye [x]'),
 ('Coffret posé 8 500', 'Coffret posé [x]'), ('Karim 12 000', 'Karim [x]'), ('KARIM 12000', 'KARIM [x]'),
 ('Vu avec MAX 12000', 'Vu avec MAX [x]'), ('bénéfice 12 000', 'bénéfice [x]'), ('60 000 encaissés', '[x] encaissés'),
 ('12 000 payés', '[x] payés'), ('Demande 1 500 pour le passage', 'Demande [x] pour le passage'),
 ('5000 en espèces', '[x] en espèces'), ('45 000', '[x]'), ('total 45 000', 'total [x]'),
 ('18.500 et rien de plus', '[x] et rien de plus'),
 ('voir pour 18,500', 'voir pour [x]'), ("18'500 dit Karim", '[x] dit Karim'), ('18500,00 convenu', '[x] convenu'),
 ('Pose à 12 000 le tout', 'Pose à [x] le tout'), ('Panneaux à 1 200', 'Panneaux à [x]'),
 ('Villa 145 000', 'Villa [x]'),
 ('Entre 10 000 et 12 000', '[x]'), ('10 000 à 12 000 max', '[x] max'),
 ('Production vendue 12 000', 'Production vendue [x]'),
 ('Compteur remplacé 8 500', 'Compteur remplacé [x]'), ('Code payé 12 000', 'Code payé [x]'),
 ('12 mille pour Karim', '[x] pour Karim'),
 # Aucun instrument listé : un nom propre et quatre chiffres, c'est un prix.
 ('Bennani 4500', 'Bennani [x]'), ('Avec Bennani 4500', 'Avec Bennani [x]'), ('Zorglub 1664', 'Zorglub [x]'),
 ('Pince Bennani 4500', 'Pince Bennani [x]'),
 ('Karim 4500', 'Karim [x]'), ('Karim 12000', 'Karim [x]'), ('Reste 8500', 'Reste [x]'),
 ('Prends 4500', 'Prends [x]'), ('Prévoir 4500', 'Prévoir [x]'),
 ('Voir Karim, 4500', 'Voir Karim, [x]'), ('Nettoyage 1500', 'Nettoyage [x]'),
 ('Acompte Bennani 4500', 'Acompte Bennani [x]'), ('Chez Bennani 4500', 'Chez Bennani [x]'),
 ('Bennani 12000', 'Bennani [x]'), ('Zorglub 18 500', 'Zorglub [x]'), ('Fluke 18 500', 'Fluke [x]'),
 ('Fluke acheté 4500', 'Fluke acheté [x]'), ('Fluke 1664 acheté 4500', 'Fluke [x] acheté [x]'),
 ('Pince à 1500', 'Pince à [x]'), ('Multimètre Karim 4500', 'Multimètre Karim [x]'),
 # Pourcentages
 ('marge de 20 %', 'marge de [x]'), ('remise 5%', 'remise [x]'), ('Karim veut 5 pour cent', 'Karim veut [x]'),
 ("Remise 5 % sur l'onduleur", "Remise [x] sur l'onduleur"), ('15 % du solde', '[x] du solde'),
 ('30 % à la commande', '[x] à la commande'), ('Payé à 100 %', 'Payé à [x]'), ('20% pour Karim', '[x] pour Karim'),
 ('Perte de 20 %', 'Perte de [x]'), ('Total 96 %', 'Total [x]'), ('Intérêt 5 %/an', 'Intérêt [x]/an'),
]

#: D-CHL5-92 : un exemple par contexte de ``M.CONTEXTES_TECHNIQUES``, lisible
#: GRÂCE À LUI SEUL (sans lui, le nombre serait caché).
UN_EXEMPLE_PAR_CONTEXTE = {
 'valeur de champ': '81000.00', 'année': 'Karim 2026', 'code à zéro initial': 'Karim 0522',
 'identifiant long': 'Colis 2203456789', 'décimale': 'Coefficient 1,134',
 'adresse web': 'Voir http://ecran:5173/plan', 'unité': 'Régler à 5000 W',
 'petite fourniture comptée': 'Livrer 1200 colliers', 'objets comptés': 'Prévoir 1200 étriers',
 'cote': 'Poser à 1200 du bord', 'adresse': '1250, route de Mehdia', 'photo': 'Voir 1234.jpg',
 'coordonnées GPS': '33.570, -7.580', 'jour et mois': 'Le 12 janvier 1975',
 'référence ou numéro': 'Code portail 4582', 'rang numéroté': 'Rangée 1200', 'code postal': '20250 Casablanca',
 'norme ou sigle': 'Conforme IEC 62446', 'seconde cote': 'Tracer 1722 x 1134', 'grandeur mesurée': 'Pression 1200',
 'modèle de matériel': 'Huawei 10K', 'pièce « montant »': 'Montant gauche 1250', 'instrument / modèle': 'pince 4210',
 'borne de saisie': 'Doit être entre 0 et 50 %', 'facteur': 'Grammes : diviser par 1000',
 'mise en page': '<td style="width:72%">', 'pourcentage de grandeur': 'Pente 15 %',
 'batterie chargée': 'Batterie à 80 %', 'part d\'une grandeur': '20 % de pertes', 'avancement': 'Avancement 60 %',
 'tolérance': 'Pmax ±3 %', 'garantie de puissance': '87,4 % à 30 ans', 'rien ou tout': 'Testé à 100 %',
}

#: D-CHL5-92 : ce que le Technicien lit MOT POUR MOT, sans fragment perdu.
NOMBRES_TECHNIQUES = [
 # Calibres et puissances
 'Autoconsommation retenue : 60 % sans batterie', 'Entre 1 et 1000.',
 'color:rgba(255,255,255,.72)', '6 % (variabilité météo)', 'azimut 180°', '20 % de pertes',
 "Le devis DEV-31 lit l'ombrage de ce calepinage (8,0 %)",
 'Huawei 10 kW', 'Deye 12 kVA', '10 k W', 'Deye 8 kW ou 12 kW',
 '10 kW', '5000 W', '6000 Wh', '15000 BTU', '12 000 BTU', '1500 à 2000 W', 'Panneau JKM 5400',
 # Unités
 '1000 V', '1500 Vdc', '2000 A', '10 kA', '1000 mA', '1000 kWc', '4500 kWh', '5000 Ah', '1000 Hz', '3000 mm',
 '1200 mm²', '1200 cm',
 '2500 m', '1200 m²', '1 200 m³', '1500 kg', '2000 L', '1200 °C', '1500 tr/min', '1200 h', '1200 j',
 '6000 cycles',
 # Quantités de matériel
 '216 panneaux', '1200 vis', '2500 m de câble', '1 200 colliers', 'Câble 6 mm² 1200 m', '1200 modules',
 '2 000 crochets livrés',
 # Dates, heures, téléphones
 'le 21/12/2026', '2026', 'à 14h30', '2026-12-21T08:00:00Z', 'Appeler le 0661234567', 'Tél 06 61 23 45 67',
 '+212 661 234 567',
 # Références et numéros
 'CHT-202612-0052', 'n° 12345', 'lot 3', 'SN 2203456789', 'N° de série 45821', '20000 Casablanca',
 'norme NF C 15-100',
 'Deye SUN-12K-SG04LP3', 'Batterie US5000', 'Compteur relevé à 45 872', '33.5731, -7.5898', 'IMG_20261212.jpg',
 'RC : 9911',
 '1722 x 1134 x 30 mm', 'Table de 2,384 × 1,303',
 # Instruments et modèles
 'Fluke 1664', 'FLUKE 1664', 'Fluke 1664 FC n° 4512', 'Metrel MI 3109', 'Metrel MI 3109, étalonné 2026',
 'Chauvin Arnoux 4210', 'Hioki 3280', 'testeur 1653B', 'multimètre 1500', 'Pince ampèremétrique Hioki 3280',
 'mégohmmètre 5060', 'contrôleur 2500', "Contrôleur d'installation Metrel 3152", 'analyseur 8335',
 'caméra thermique 2400',
 'testeur de terre 1625', 'Mesuré au Fluke 1664, terre 12 ohms',
 # Pourcentages techniques
 'pente 15 %', 'ombrage 20 %', 'batterie à 80 %', 'rendement 98 %', 'SOC 20 %', 'charge à 50 %', 'inclinaison 30 %',
 'Humidité 45 %', 'Chute de tension 2 %', 'Travaux à 80 %', 'Accès solaire 79,7 %',
]

#: Le contexte technique TOUCHE le nombre : un mot de matériel, un lieu ou une marque
#: ailleurs dans la phrase ne protège rien, un mot d'argent l'emporte. (phrase, lue)
MATERIEL_PAS_A_COTE = [
 # Les huit phrases du critique, rendues entières avant la correction.
 ('Karim demande 5K pour poser les panneaux', 'Karim demande [x] pour poser les panneaux'),
 ("Le client a dit 45K pour l'onduleur et les panneaux", "Le client a dit [x] pour l'onduleur et les panneaux"),
 ('Les panneaux nous reviennent à 18K', 'Les panneaux nous reviennent à [x]'),
 ('facture onduleur 14K', 'facture onduleur [x]'),
 ("on prend 15 % sur l'onduleur", "on prend [x] sur l'onduleur"),
 ('Chantier Casablanca 85000', 'Chantier Casablanca [x]'), ('villa 85000', 'villa [x]'),
 ('puissance 6 kWc pour 72000', 'puissance 6 kWc pour [x]'),
 # nK et nM sans unité collée ni marque listée juste devant.
 ('OK pour 10K hybride', 'OK pour [x] hybride'),
 ('batterie 5K', 'batterie [x]'), ('Deye 10K ou 12K', 'Deye [x]'), ('Le 10K est posé', 'Le [x] est posé'),
 ('Onduleurs Deye 8K, 10K et 12K', 'Onduleurs Deye 8K, [x] et [x]'), ('Blanc 3000K', 'Blanc [x]'),
 ('5K a été demandé', '[x] a été demandé'), ('12K-Karim', '[x]-Karim'), ('12 000K', '[x]'),
 ("10k pour l'onduleur 5 kW", "[x] pour l'onduleur 5 kW"), ('onduleur 5 kW à 10k', 'onduleur 5 kW à [x]'),
 ('le 12 45K pour Karim', 'le 12 [x] pour Karim'), ('Karim 3 2M', 'Karim 3 [x]'),
 # La marque de matériel listée ne protège que le nombre qui la suit IMMÉDIATEMENT,
 # et rien quand un mot d'argent est dans la phrase.
 ('Huawei 10K acheté 45K', 'Huawei [x] acheté [x]'), ('Karim demande Huawei 10K', 'Karim demande Huawei [x]'),
 ('Huawei 10K pour 45K', 'Huawei 10K pour [x]'), ('Huawei 10K, 45K', 'Huawei 10K, [x]'),
 ('Huawei 10K 45K', 'Huawei 10K [x]'), ('Huawei 10K - 45K', 'Huawei [x]'), ('Huawei à 45K', 'Huawei à [x]'),
 ('Huawei : 45K', 'Huawei : [x]'), ('10K Huawei', '[x] Huawei'), ('Huawei 12 000K', 'Huawei [x]'),
 ('Huawei 2M', 'Huawei [x]'), ('Deye 8000 4500', 'Deye [x]'), ('Batterie Lithium 5K', 'Batterie Lithium [x]'),
 ('KARIM REC 4500', 'KARIM REC [x]'), ('Karim 12K', 'Karim [x]'), ('Bennani 4500', 'Bennani [x]'),
 # Quatre chiffres ou plus
 ('onduleur 14000', 'onduleur [x]'), ('Deye 45000', 'Deye [x]'),
 ("4500 l'onduleur", "[x] l'onduleur"), ('Bureau 4500', 'Bureau [x]'), ('Lot 12000', 'Lot [x]'),
 ('Chantier Rabat 12000', 'Chantier Rabat [x]'), ('Rabat 10000', 'Rabat [x]'), ('Vis 1 200', 'Vis [x]'),
 ('Karim parle de 4500', 'Karim parle de [x]'), ('Karim=4500', 'Karim=[x]'), ('Karim,4500', 'Karim,[x]'),
 ('Bruno 4500', 'Bruno [x]'), ("85000 m'a dit Karim", "[x] m'a dit Karim"), ('4500 va falloir', '[x] va falloir'),
 ('payé 4500 2 fois', 'payé [x] 2 fois'), ('4500 min', '[x] min'), ('1440 min', '[x] min'),
 ('10 000-12 000 pour Karim', '[x] pour Karim'), ('4500 route de Fès pour Karim', '[x] route de Fès pour Karim'),
 ('Karim 4500 4800', 'Karim [x]'), ('Karim 4500 4800 5000', 'Karim [x]'), ('Karim 2 4500', 'Karim 2 [x]'),
 ('Karim 4500 06 61 23 45 67', 'Karim [x] 06 61 23 45 67'), ('12 000 4500', '[x] [x]'),
 ('charge de 5000 pour Karim', 'charge de [x] pour Karim'),
 # Pourcentages
 ('prend 20 % sur la batterie', 'prend [x] sur la batterie'), ('Batterie 15 % moins', 'Batterie [x] moins'),
 ('20 % la pose des panneaux', '[x] la pose des panneaux'), ('azimut 180°, 25 %', 'azimut 180°, [x]'),
 ('rabais de 20 % puissance', 'rabais de [x] puissance'),
]

#: Le contexte est collé au nombre : ces phrases restent lues mot pour mot.
TECHNIQUE_A_COTE = [
 'câble 6 mm² sur 25 m', '12 panneaux de 550 W', 'onduleur 5000 W', 'rendement 21 %', 'inclinaison 20 %',
 'Fluke 1664 mesuré 0,35 Ω', 'tél 0661 23 45 67', 'rendez-vous le 28/12/2026 à 14h30', 'référence CHT-202612-0006',
 'batterie 10 kWh', '6 kWc', 'disjoncteur DH 63', 'réf. 12345', 'facture n° 4512', 'onduleur 5000 W payé',
 'Prix du câble à revoir en 2026', 'Compteur total : 45872', '+1 415 555 2671', '+212 661 234 567',
 'Écart hors limites (± 9 999,99 %)', 'chute cumulée de 1,18 %', 'Production -7,7 %', "rendement jusqu'à ≈ 22,9 %",
 '6 000 cycles (80 % DoD)', "55 % d'accès solaire",
 # Une marque de matériel listée, juste devant son modèle.
 'Huawei 10K', 'Deye 12K', 'Growatt 5000', 'onduleur Huawei 10K posé', 'Deye 8000', 'HUAWEI 10K', 'Sungrow 8 K',
 'SMA 5000', 'Fronius 6,5K', 'GoodWe 10K', 'Solis 5K', 'Victron 5000', 'Pylontech 3000', 'BYD 10K', 'Jinko 5400',
 'Longi 5500', 'Canadian Solar 7100', 'Trina 5500', 'JA Solar 5500', 'Veichi 4K', 'Schneider 5000', 'Legrand 4125',
 'Hager 1250', 'Dyness 5K', 'Nexans 1500', 'Huawei 10K, pente 15 %', 'Coffret fermé. Onduleur Deye 12K à régler',
]


def _lu(phrase):
    """Ce que lit un compte interne sans le droit."""
    return M.sans_montant_pour_lecteur_sans_droit(phrase, '[x]')


#: Rejeu en direct, F2 : « Il manque 1 800 » suivi d'un autre texte.
IL_MANQUE_SUIVI = [
    ('Il manque 1 800 lundi', 'Il manque [x] lundi'),
    ('Il manque 1 800 Le client rappelle samedi', 'Il manque [x] Le client rappelle samedi'),
    ('Il manque 1 800. Panneaux livrés', 'Il manque [x]. Panneaux livrés'),
    ('Il manque 1 800\n12 panneaux de 550 W', 'Il manque [x]\n12 panneaux de 550 W')]
#: Rejeu en direct, F3 : le matériel de la ligne SUIVANTE ne protège rien.
MATERIEL_A_LA_LIGNE = [
    ('Acompte 12 000\nPanneaux livrés', 'Acompte [x]\nPanneaux livrés'),
    ('Reste 4500\nOnduleur à poser', 'Reste [x]\nOnduleur à poser'),
    ('Onduleur payé 18500\nPanneaux livrés ce matin', 'Onduleur payé [x]\nPanneaux livrés ce matin'),
    ('Coût matériel 8200\nOnduleur posé au garage', 'Coût matériel [x]\nOnduleur posé au garage'),
    ('Solde : 15.000,00\nDevis signé', 'Solde : [x]\nDevis signé'),
    ('Karim 4500\r\nPanneaux livrés', 'Karim [x]\r\nPanneaux livrés'),
    ('Onduleur Deye.\n4500 Karim', 'Onduleur Deye.\n[x] Karim')]
#: Une unité, une cote ou une fourchette à cheval sur deux lignes non plus.
COUPE_PAR_LA_LIGNE = [
    ('Karim 1200\nde long, le rail', 'Karim [x]\nde long, le rail'),
    ('Karim 1200\npanneaux posés', 'Karim [x]\npanneaux posés'),
    ('Karim 4500\nx 1200 mm', 'Karim [x]\nx 1200 mm'),
    ('Karim 4500\n- 2000 W onduleur', 'Karim [x]\n- 2000 W onduleur')]
#: Trois chiffres gouvernés par l'argent : « prix », « veut », « laisser… à Karim ».
TROIS_CHIFFRES_PAYES = [
    ("prix 900 l'unité", "prix [x] l'unité"), ('prix 900 l’unité', 'prix [x] l’unité'),
    ('le gardien veut 200', 'le gardien veut [x]'), ('Laisser 300 à Karim', 'Laisser [x] à Karim'),
    ('remettre 400 à Karim', 'remettre [x] à Karim'), ('le gardien demande 200', 'le gardien demande [x]'),
    ('donner 250 au voisin', 'donner [x] au voisin'), ('donner à Karim 300', 'donner à Karim [x]'),
    ('payer Karim 350', 'payer Karim [x]'), ('prix négocié avec Karim 900', 'prix négocié avec Karim [x]'),
    ("On doit 800 à l'électricien", "On doit [x] à l'électricien"), ('prix unitaire : 450', 'prix unitaire : [x]'),
    ('le maçon veut 200\nPanneaux posés', 'le maçon veut [x]\nPanneaux posés')]
#: Les mêmes mots autour d'une cote, d'un calibre, d'un compte : lus mot pour mot.
TROIS_CHIFFRES_DE_CHANTIER = [
    'Laisser 200 à droite du compteur', 'Laisser 300 entre les rails', 'laisser 300 mm', 'donner 120 vis',
    'Laisser un joint de 300', 'Laisser le rail à 300', 'le client veut 200 panneaux', 'le client veut 500 W',
    'Le client veut un disjoncteur 125', 'il doit poser 120 panneaux', 'la tension doit rester sous 250, sinon couper',
    'la valeur doit être 230', 'On doit lire 230', 'donner le code 458 au gardien', 'payer la facture n° 123',
    'régler le disjoncteur sur 125', 'Remettre les 120 au stock', 'prix du câble 100 m', 'devis 312', 'chambre 120',
    'le client veut le modèle 550', 'disjoncteur 125', 'tension 230', 'Il manque 1 800 vis']
#: Rejeu final : la somme est masquée QUOI QUI SUIVE, pas seulement en fin de phrase.
TROIS_CHIFFRES_ET_LA_SUITE = [
    ('le gardien veut 200 pour ouvrir', 'le gardien veut [x] pour ouvrir'),
    ("le voisin veut 300 pour l'échelle", "le voisin veut [x] pour l'échelle"),
    ('Karim a pris 350', 'Karim a pris [x]'), ('Karim a pris 350 hier soir', 'Karim a pris [x] hier soir'),
    ('il me faut 700 pour la quincaillerie', 'il me faut [x] pour la quincaillerie'),
    ('il faut 700 pour la quincaillerie', 'il faut [x] pour la quincaillerie'),
    ('Karim prend 250 par jour', 'Karim prend [x] par jour'),
    ('il veut encore 100 pour le parking', 'il veut encore [x] pour le parking'),
    ('il faut prévoir 300 pour le transport', 'il faut prévoir [x] pour le transport'),
    ('Il le fait pour 300 demain', 'Il le fait pour [x] demain'),
    ("le gardien demande 200 parce qu'il ouvre", "le gardien demande [x] parce qu'il ouvre"),
    ('donner 250 sinon il ferme', 'donner [x] sinon il ferme'), ('laisser 300 chez lui', 'laisser [x] chez lui'),
    ('payer 350 le maçon', 'payer [x] le maçon'), ('On doit 800 depuis mardi', 'On doit [x] depuis mardi'),
    ('ça coûte 450 chez le voisin', 'ça coûte [x] chez le voisin'), ('prix 900 chez lui', 'prix [x] chez lui'),
    # Un matériel plus loin, une autre phrase recollée ou une fourchette ne protège rien.
    ('le gardien veut 200 pour les panneaux', 'le gardien veut [x] pour les panneaux'),
    ('le maçon veut 200 Panneaux posés', 'le maçon veut [x] Panneaux posés'),
    ('le gardien veut 200 12 panneaux posés', 'le gardien veut [x] 12 panneaux posés'),
    ('Pose des panneaux : laisser 300 à Karim', 'Pose des panneaux : laisser [x] à Karim'),
    ('le gardien veut 200 à 300 pour ouvrir', 'le gardien veut [x] pour ouvrir'),
    ('le gardien veut 200-300 pour ouvrir', 'le gardien veut [x] pour ouvrir'),
    ('le gardien veut 200 A rappeler demain', 'le gardien veut [x] A rappeler demain')]
#: L'unité, le matériel compté ou la cote qui touche le nombre le laisse lisible.
TROIS_CHIFFRES_ET_LEUR_UNITE = [
    'il faut 300 m de câble', 'il me faut 250 vis', 'prend 120 A', 'demande 400 V', 'demande 400 V pour démarrer',
    'la pompe prend 120 A au démarrage', 'il me faut 200 petites vis', 'il faut 300 mètres de câble',
    'Karim a pris 120 photos', 'il faut 230 entre phase et neutre', 'il faut 300 pour la dilatation',
    'il faut laisser 300 entre les panneaux', 'Entre les rails, laisser 300', 'Remettre 120 au stock',
    'il faut un disjoncteur 125', 'disjoncteur pour 125', 'il faut 120 de large', 'il faut 100 x 200',
    'LE CLIENT VEUT 200 PANNEAUX', 'Karim demande 1 250 vis', 'on prend 1200 tuiles',
    'le numéro de facture dépasse 100 caractères']
#: Les deux listes du rejeu, à recoller en UNE ligne : (phrase, lue), puis à lire en entier.
A_MASQUER_RECOLLEES = [
    ('Acompte de 12 000 DH reçu', 'Acompte de [x] reçu'), ('reste 4500 MAD à payer', 'reste [x] à payer'),
    ('Karim 12K', 'Karim [x]'), ('onduleur à 18 500', 'onduleur à [x]'), ('marge de 20 %', 'marge de [x]'),
    ('remise 5% accordée', 'remise [x] accordée'), ('DH 63', '[x]'), ('Bennani 4500', 'Bennani [x]'),
    ('facture 23 400,50 dirhams', 'facture [x]'), ('Il manque 1 800 lundi', 'Il manque [x] lundi'),
    ('Karim demande 5K pour poser les panneaux', 'Karim demande [x] pour poser les panneaux'),
    ('facture onduleur 14K', 'facture onduleur [x]'), ("on prend 15 % sur l'onduleur", "on prend [x] sur l'onduleur"),
    ('Chantier Casablanca 85000', 'Chantier Casablanca [x]'), ("prix 900 l'unité", "prix [x] l'unité"),
    ('le gardien veut 200', 'le gardien veut [x]')]
A_LIRE_RECOLLEES = [
    'disjoncteur DH 63', 'câble 6 mm² sur 25 m', '12 panneaux de 550 W', 'onduleur 5000 W', 'rendement 21 %',
    'inclinaison 20 %', 'Fluke 1664 mesuré 0,35 Ω', 'tél 0661 23 45 67', 'rendez-vous le 28/12/2026 à 14h30',
    'référence CHT-202612-0006', 'batterie 10 kWh', 'Huawei 10K', 'Deye 12K', 'Growatt 5000']


class NombreNuDChl592Tests(SimpleTestCase):
    """D-CHL5-92 : « masquer quand le nombre ressemble à un prix », sauf si une
    unité ou un mot technique TOUCHE ce nombre."""

    def _table(self, table):
        for phrase, attendu in table:
            with self.subTest(phrase=phrase):
                self.assertEqual(_lu(phrase), attendu)

    def test_f2_il_manque_une_somme_quoi_qui_suive(self):
        self._table(IL_MANQUE_SUIVI)

    def test_f3_la_ligne_suivante_ne_protege_pas_la_somme(self):
        self._table(MATERIEL_A_LA_LIGNE)

    def test_une_ligne_ou_une_phrase_coupe_l_unite_et_la_fourchette(self):
        self._table(COUPE_PAR_LA_LIGNE)

    def test_trois_chiffres_gouvernes_par_l_argent(self):
        self._table(TROIS_CHIFFRES_PAYES)

    def test_trois_chiffres_de_chantier_se_lisent(self):
        for phrase in TROIS_CHIFFRES_DE_CHANTIER:
            with self.subTest(phrase=phrase):
                self.assertEqual(_lu(phrase), phrase)

    def test_trois_chiffres_gouvernes_quoi_qui_suive(self):
        self._table(TROIS_CHIFFRES_ET_LA_SUITE)

    def test_l_unite_ou_le_materiel_qui_suit_protege_trois_chiffres(self):
        self._table([(phrase, phrase) for phrase in TROIS_CHIFFRES_ET_LEUR_UNITE])

    def test_les_phrases_recollees_en_une_ligne(self):
        """Un champ d'une ligne perd ses retours : chaque somme reste masquée, chaque mesure lisible."""
        for lien in (' ', '. ', '.'):
            self._table([(lien.join(p for p, _ in A_MASQUER_RECOLLEES), lien.join(lu for _, lu in A_MASQUER_RECOLLEES)),
                         (lien.join(A_LIRE_RECOLLEES),) * 2])
        # « le gardien veut 200 » devant chacune des autres, et non plus en dernier.
        for phrase, lue in A_MASQUER_RECOLLEES:
            if phrase != 'DH 63':        # « 200 DH 63 » : une seule somme
                self._table([(f'le gardien veut 200 {phrase}', f'le gardien veut [x] {lue}')])

    def test_un_mot_de_materiel_ailleurs_dans_la_phrase_ne_protege_rien(self):
        for phrase, attendu in MATERIEL_PAS_A_COTE:
            with self.subTest(phrase=phrase):
                self.assertEqual(_lu(phrase), attendu)

    def test_le_contexte_colle_au_nombre_le_laisse_lisible(self):
        for phrase in TECHNIQUE_A_COTE:
            with self.subTest(phrase=phrase):
                self.assertEqual(_lu(phrase), phrase)

    def test_un_nombre_nu_qui_ressemble_a_un_prix_est_masque(self):
        self.assertGreaterEqual(len(PRIX_NUS), 40)
        for phrase, attendu in PRIX_NUS:
            with self.subTest(phrase=phrase):
                self.assertEqual(_lu(phrase), attendu)

    def test_un_nombre_technique_est_lu_mot_pour_mot(self):
        self.assertGreaterEqual(len(NOMBRES_TECHNIQUES), 60)
        for phrase in NOMBRES_TECHNIQUES:
            with self.subTest(phrase=phrase):
                self.assertEqual(_lu(phrase), phrase)

    def test_chaque_contexte_technique_protege_son_exemple(self):
        noms = [contexte.nom for contexte in M.CONTEXTES_TECHNIQUES]
        self.assertEqual(sorted(noms), sorted(UN_EXEMPLE_PAR_CONTEXTE))
        for contexte in M.CONTEXTES_TECHNIQUES:
            phrase = UN_EXEMPLE_PAR_CONTEXTE[contexte.nom]
            autres = tuple(c for c in M.CONTEXTES_TECHNIQUES if c is not contexte)
            with self.subTest(contexte=contexte.nom, phrase=phrase):
                self.assertEqual(_lu(phrase), phrase)
                with mock.patch.object(M, 'CONTEXTES_TECHNIQUES', autres):
                    self.assertIn('[x]', _lu(phrase))

    def test_la_detection_des_documents_ne_voit_pas_le_nombre_nu(self):
        """Actes, exports, refus d'émission : « 30 % à la commande » y reste."""
        for phrase in ('Karim 12K', 'onduleur à 18 500', 'marge de 20 %', 'remise de 5 %', 'bénéfice 12 000',
                       'Karim 12 000', '60 000 encaissés', 'Voir Karim pour les 12K', '12K pour Karim', 'Prends 12K',
                       'Coffret posé 8 500', '30 % à la commande', '15 % du solde'):
            with self.subTest(phrase=phrase):
                self.assertIn('[x]', _lu(phrase))
                self.assertEqual(M.portees(phrase), [])
                self.assertEqual(M.sans_montant(phrase, '[x]'), phrase)
                self.assertEqual(M.sans_montant(phrase, '[x]', expression=True), phrase)
                self.assertEqual(M.reserve_sans_montant(phrase, 1), phrase)
                self.assertEqual(M.montants_en_dirhams(phrase), [])

    def test_la_detection_large_contient_la_stricte(self):
        """Un montant écrit que la stricte retire n'est jamais rendu au lecteur sans le droit."""
        for phrase in (*MASQUE, *LISIBLE, *(p for p, _ in CRITIQUE)):
            with self.subTest(phrase=phrase):
                larges = M.portees_pour_lecteur_sans_droit(phrase)
                for debut, fin in M.portees(phrase):
                    self.assertTrue(any(d <= debut and fin <= f for d, f in larges))


class DhSeulDChl593Tests(SimpleTestCase):
    def test_d_chl5_93_dh_63_ecrit_seul_reste_masque(self):
        for phrase in ('DH 63', 'DH 63.', ' DH 63 ', 'DH 63\nGoulotte à refixer'):
            with self.subTest(phrase=phrase):
                attendu = phrase.replace('DH 63', '[x]')
                self.assertEqual(_lu(phrase), attendu)
                self.assertEqual(M.sans_montant(phrase, '[x]', expression=True), attendu)
        self.assertEqual(_lu('Coffret DH 63'), 'Coffret DH 63')
