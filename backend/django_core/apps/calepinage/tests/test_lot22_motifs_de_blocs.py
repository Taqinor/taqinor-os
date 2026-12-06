"""LOT22 (refus en clair) — un bloc qui n'est pas calculé le dit en français.

Les motifs des blocs ``batterie``, ``hors_reseau`` et ``autoconsommation`` sont lus tels quels
par l'écran (``MotifAbsence.jsx``) et par la section « autoconsommation » du rapport : ni
« est omis », ni clé de bloc entre guillemets, ni code de tâche (CAL153…).
"""
from __future__ import annotations

import re
import unittest

from apps.calepinage.services.etapes import autoconsommation, batterie, hors_reseau

_OMIS = re.compile(r'\bomise?s?\b', re.IGNORECASE)
_CLES = ('« batterie »', '« hors_reseau »', '« autoconsommation »')
_CODE = re.compile(r'\bCAL[X]?\d+\b')


class MotifsDeBlocsTest(unittest.TestCase):
    def test_aucun_motif_ne_dit_omis_ni_ne_cite_une_cle_de_bloc(self):
        for module in (batterie, hors_reseau, autoconsommation):
            for nom in dir(module):
                valeur = getattr(module, nom)
                if not nom.startswith('MOTIF_') or not isinstance(valeur, str):
                    continue
                with self.subTest(module=module.__name__, motif=nom):
                    self.assertIsNone(_OMIS.search(valeur), valeur)
                    self.assertIsNone(_CODE.search(valeur), valeur)
                    for cle in _CLES:
                        self.assertNotIn(cle, valeur)


if __name__ == '__main__':
    unittest.main()
