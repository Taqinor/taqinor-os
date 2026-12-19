"""``conception.service.phrase_du_declencheur`` — l'heure affichée est celle
du fuseau de la SOCIÉTÉ, jamais celle du serveur.

Déplacé tel quel de ``test_conception_lead.py`` (fichier gelé, C20).
"""
import json
from pathlib import Path

from django.test import SimpleTestCase


class PhraseDuDeclencheurFuseauTests(SimpleTestCase):
    def test_heure_de_la_societe_pas_du_serveur(self):
        """Serveur en UTC, société dans un autre fuseau (UTC+9, sans heure d'été) :
        23 h 30 UTC s'affiche le lendemain à 8 h 30, l'heure que montre l'arbre du lead."""
        from datetime import datetime, timezone as tz
        from types import SimpleNamespace
        from unittest import mock

        from django.utils import timezone

        from apps.ventes.conception.service import phrase_du_declencheur

        quand = datetime(2026, 11, 23, 23, 30, tzinfo=tz.utc)
        with timezone.override(tz.utc), mock.patch('core.tz_display._company_timezone_name',
                                                   return_value='Asia/Tokyo'):
            phrase = phrase_du_declencheur(SimpleNamespace(company=object()), [], 'pose_enregistree', quand)
        self.assertTrue(phrase.startswith('Recalculé le 24/11 à 8 h 30'), phrase)

    def test_r44_5_plages_horaires_en_clair(self):
        """R44-5 — la plage d'ouverture se lit en heures, jamais en structure Python brute."""
        from datetime import datetime, timezone as tz
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception.service import phrase_du_declencheur

        champs = [{'champ': 'plages', 'avant': {'ouvre': [[8, 22]]}, 'apres': {'ouvre': [[6, 22]]}}]
        with mock.patch('core.tz_display._company_timezone_name', return_value='Africa/Casablanca'):
            phrase = phrase_du_declencheur(SimpleNamespace(company=object()), champs, 'pose_enregistree',
                                           datetime(2026, 12, 19, 0, 47, tzinfo=tz.utc))
        self.assertIn("Heures d'ouverture : 8 h–22 h → 6 h–22 h", phrase)
        self.assertNotIn('ouvre', phrase)
        self.assertNotIn('[', phrase)

    def test_r45_7_acal2127_debut_et_fin_de_journee_en_une_plage_sans_valeur_inchangee(self):
        """R45-7 / ACAL2127 — début et fin de journée se disent en une plage (l'heure inchangée lue sur le
        lead), et une valeur inchangée (« 22 → 22 ») n'est jamais listée."""
        from datetime import datetime, timezone as tz
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception.service import phrase_du_declencheur

        lead = SimpleNamespace(company=object(), heure_debut=6, heure_fin=22)
        champs = [{'champ': 'heure_debut', 'avant': 8, 'apres': 6},
                  {'champ': 'heure_fin', 'avant': 22, 'apres': 22}]
        with mock.patch('core.tz_display._company_timezone_name', return_value='Africa/Casablanca'):
            phrase = phrase_du_declencheur(lead, champs, 'pose_enregistree',
                                           datetime(2026, 12, 19, 0, 47, tzinfo=tz.utc))
        self.assertTrue(phrase.endswith(": Heures d'ouverture : 8 h–22 h → 6 h–22 h"), phrase)
        self.assertNotIn('Heure de début', phrase)
        self.assertNotIn('Heure de fin', phrase)


class ContratConceptionAucuneTests(SimpleTestCase):
    """Un lead neuf sans conception : `exemple_aucune` a exactement les clés que la vue
    `conception_du_lead` sert dans ce cas (200, jamais une version rangée)."""

    def test_exemple_aucune_a_les_cles_de_la_vue(self):
        doc = json.loads((Path(__file__).resolve().parent.parent / 'contract_samples'
                          / 'conception_lead.json').read_text(encoding='utf-8'))
        self.assertEqual(set(doc['exemple_aucune']), {'etat', 'code', 'detail'})
        self.assertEqual((doc['exemple_aucune']['etat'], doc['exemple_aucune']['code']),
                         ('aucune', 'conception_absente'))
