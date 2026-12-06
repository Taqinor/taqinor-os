"""LOT22 (refus en clair) — le jeton absent et la zone absente se disent en mots.

Une seule phrase pour le jeton d'écriture absent : celle de la porte HTTP
(``views/schemas_calepinages.py::JETON_MANQUANT``) et celle du service
(``services/layout.py::MESSAGE_JETON_MANQUANT``, aussi relue par ``releve.py``).
Les clés (``base_empreinte``, ``zone_id``) restent le ``champ`` du corps de refus.
"""
from __future__ import annotations

import unittest

from apps.calepinage.services import layout
from apps.calepinage.views.schemas_calepinages import JETON_MANQUANT


class JetonManquantTest(unittest.TestCase):
    def test_une_seule_phrase_pour_le_service_et_la_vue(self):
        self.assertEqual(layout.MESSAGE_JETON_MANQUANT, JETON_MANQUANT)

    def test_aucune_cle_technique_dans_les_phrases(self):
        for phrase in (layout.MESSAGE_JETON_MANQUANT, layout.MESSAGE_ZONE_MANQUANTE):
            for cle in ('base_empreinte', 'zone_id'):
                self.assertNotIn(cle, phrase)


if __name__ == '__main__':
    unittest.main()
