"""Lot 69 — les dates et heures IMPRIMÉES par le calepinage (D-ACAL-120).

Le même instant donne le même texte, à l'heure du Maroc, quel que soit le
fuseau du processus (jouer le fichier sous ``TZ=UTC``, ``TZ=Africa/Casablanca``
et ``TZ=Europe/Paris``). Sans base de données.

Le Maroc est à UTC+1 le 18/09/2026 (23:30Z = le 19/09 à 00:30) et à UTC+0 le
24/12/2026 (23:30Z = le 24/12 à 23:30).
"""
import datetime as dt
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

UTC = dt.timezone.utc
SEPTEMBRE = dt.datetime(2026, 9, 18, 23, 30, tzinfo=UTC)
DECEMBRE = dt.datetime(2026, 12, 24, 23, 30, tzinfo=UTC)


def maintenant(instant):
    return mock.patch('django.utils.timezone.now', return_value=instant)


class DatesAuJourMarocainTest(SimpleTestCase):

    def test_date_du_calcul_dans_la_phrase_de_peremption(self):
        from apps.calepinage.services.electrique import _date_de_calcul

        def lu(texte):
            return _date_de_calcul({'calcule_le': texte})

        self.assertEqual(lu('2026-09-18T23:30:00Z'), '19/09/2026')
        self.assertEqual(lu('2026-12-24T23:30:00Z'), '24/12/2026')
        # Un jour seul, un horodatage sans fuseau et un texte illisible
        # restent tels qu'enregistrés.
        self.assertEqual(lu('2026-09-18'), '18/09/2026')
        self.assertEqual(lu('2026-09-18T23:30:00'), '18/09/2026')
        self.assertEqual(lu('hier'), 'hier')
        self.assertEqual(lu(''), '')

    def test_date_d_emission_du_pied_de_planche(self):
        from apps.calepinage.services.planche_mentions import _date_du_pied

        self.assertEqual(_date_du_pied(SEPTEMBRE), 'Émis le 19/09/2026')
        self.assertEqual(_date_du_pied(DECEMBRE), 'Émis le 24/12/2026')
        with maintenant(SEPTEMBRE):
            self.assertEqual(_date_du_pied(), 'Émis le 19/09/2026')

    def test_date_de_production_de_la_garde(self):
        from apps.calepinage.services.documents import gabarit_document as g

        with mock.patch.object(g, 'client_du_calepinage', return_value=''):
            for instant, attendu in ((SEPTEMBRE, '19/09/2026'),
                                     (DECEMBRE, '24/12/2026')):
                identite = g.identite_du_calepinage(
                    SimpleNamespace(), moment=instant)
                self.assertEqual(identite['produit_le'], attendu)
        self.assertEqual(g._date_lisible(SEPTEMBRE), '19/09/2026')
        self.assertEqual(g._date_lisible(None), '')

    def test_date_d_import_d_un_profil(self):
        from apps.calepinage import models
        from apps.calepinage.services import profils_types

        objet = mock.MagicMock()
        modele = mock.MagicMock(return_value=objet)
        modele.objects.filter.return_value.first.return_value = None
        with mock.patch.object(models, 'ProfilTypeConsommation', modele), \
                mock.patch('django.db.transaction.atomic'), \
                mock.patch.object(profils_types, 'profils_de_societe',
                                  return_value=[]), \
                maintenant(SEPTEMBRE):
            profils_types.profil_depuis_import(
                object(), {'valeurs': [1.0] * 8760}, cle='essai',
                libelle='Essai', famille='residentiel', origine='demo.csv')
        self.assertIn('importé le 2026-09-19.', objet.provenance)

    def test_annee_maximale_d_une_mesure(self):
        from apps.calepinage.services.production_mesuree import (
            _annee_maximale)

        with maintenant(dt.datetime(2030, 12, 31, 12, 0, tzinfo=UTC)):
            self.assertEqual(_annee_maximale(), 2031)
        # 31/12/2025 à 23:30 UTC : déjà 2026 au Maroc (UTC+1).
        with maintenant(dt.datetime(2025, 12, 31, 23, 30, tzinfo=UTC)):
            self.assertEqual(_annee_maximale(), 2027)

    def test_age_d_une_partie_existante_a_l_annee_marocaine(self):
        from apps.calepinage.services import production_parties

        ages = []

        def partie(lignes, les_ages, contexte):
            ages.extend(les_ages)
            return {'kwc': 1.0, 'p50_kwh_neuf': 1.0, 'p50_kwh_avec_age': 1.0}

        document = {'zones': [
            {'id': 'z1', 'existant': True, 'anneeMiseEnService': 2021}]}
        with mock.patch.object(production_parties, '_partie', partie):
            production_parties.parties_de_la_production(
                document, [{'pan': 'z1'}], None,
                dt.datetime(2025, 12, 31, 23, 30, tzinfo=UTC))
        self.assertEqual(ages, [5])

    def test_verification_perimee_au_jour_marocain(self):
        from apps.calepinage.services.reglementaire import (
            _verification_perimee)

        with maintenant(SEPTEMBRE):
            # Le 19/09 au Maroc : deux jours après le 17/09.
            self.assertTrue(_verification_perimee(dt.date(2026, 9, 17), 1))
            self.assertFalse(_verification_perimee(dt.date(2026, 9, 18), 5))


class HeuresImprimeesTest(SimpleTestCase):
    """Les endroits déjà justes, désormais sur le formateur unique."""

    def test_mention_et_suffixe_de_version(self):
        from apps.calepinage.services import versions

        with mock.patch.object(versions, 'instant_de_la_pose',
                               return_value=SEPTEMBRE):
            self.assertIn('19/09/2026', versions.mention_de_version(None))
            self.assertIn('00:30', versions.mention_de_version(None))
            self.assertEqual(versions.suffixe_de_version(None),
                             '-2026-09-19-00h30m00s')
        with mock.patch.object(versions, 'instant_de_la_pose',
                               return_value=None):
            self.assertEqual(versions.mention_de_version(None), '')
            self.assertEqual(versions.suffixe_de_version(None), '')

    def test_note_de_calcul_rapport_et_ombrage(self):
        from apps.calepinage.services.note_calcul import _instant_du_maroc
        from apps.calepinage.services.rapport.pompage import _instant_lisible
        from apps.calepinage.services.rapport.production import _date_d_envoi
        from apps.calepinage.services.rapport_ombrage import _date_de_depot

        self.assertEqual(_instant_du_maroc('2026-09-18T23:30:00Z'),
                         '19/09/2026 à 00 h 30')
        self.assertEqual(_instant_du_maroc('2026-12-24T23:30:00Z'),
                         '24/12/2026 à 23 h 30')
        self.assertEqual(_instant_lisible('2026-09-18T23:30:00Z'),
                         '19/09/2026 00:30')
        self.assertEqual(_instant_lisible('2026-12-24T23:30:00Z'),
                         '24/12/2026 23:30')
        self.assertEqual(_date_d_envoi('2026-09-18T23:30:00Z'), '19/09/2026')
        self.assertEqual(_date_d_envoi('x'), '')
        self.assertEqual(_date_de_depot(SEPTEMBRE), '19/09/2026')
        self.assertEqual(_date_de_depot(None), 'date non enregistrée')
