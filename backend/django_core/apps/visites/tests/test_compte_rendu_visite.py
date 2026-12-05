"""AVIS303 (T1-F1-014) — compte rendu PDF de visite : libellés français des
choix et nombres au format français. Le document part au client : toujours
sans prix (AVIS35 inchangé). Nouveau fichier : test_visite_terrain.py dépasse
2 000 lignes et ne grossit plus.
"""
import re

from apps.visites.compte_rendu import html_compte_rendu
from apps.visites.models import VisiteTerrain
from apps.visites.tests.test_visite_terrain import VisiteTerrainBase


class CompteRenduLibellesFrancaisTests(VisiteTerrainBase):
    def _html(self):
        visite_id = self.creer_visite()
        for categorie, valeurs in (
                ('toiture', {'longueur_m': 8.5, 'largeur_m': 6.0,
                             'pente_deg': 15, 'orientation': 'sud',
                             'type_couverture': 'tuile',
                             'etat_couverture': 'bon'}),
                ('tableau', {'calibre_disjoncteur_a': 63,
                             'type_alimentation': 'mono',
                             'emplacements_libres': 33.0})):
            resp = self.api.patch(
                f'/api/django/visites/visites/{visite_id}/mesures/',
                {'categorie': categorie, 'valeurs': valeurs}, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        return html_compte_rendu(VisiteTerrain.objects.get(pk=visite_id))

    def test_libelles_et_nombres_francais_sans_prix(self):
        html = self._html()
        for attendu in ('<td>Sud</td>', '<td>Tuile</td>', '<td>Bon</td>',
                        '<td>Monophasé</td>', '<td>8,5</td>', '<td>6</td>',
                        '<td>33</td>'):
            self.assertIn(attendu, html)
        for brut in ('<td>sud</td>', '<td>mono</td>', '8.5', '33.0', '6.0'):
            self.assertNotIn(brut, html)
        texte = re.sub(r'data:[^"]+', '', html)
        self.assertNotRegex(texte, re.compile(r'prix', re.IGNORECASE))
