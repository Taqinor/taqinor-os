"""AVIS303 (T1-F1-014) — compte rendu PDF de visite : libellés français des
choix et nombres au format français. Le document part au client : toujours
sans prix (AVIS35 inchangé). Nouveau fichier : test_visite_terrain.py dépasse
2 000 lignes et ne grossit plus.
"""
import base64
import io
import re
from datetime import datetime, timezone as dt_timezone
from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase
from django.utils import timezone
from PIL import Image

from apps.visites import compte_rendu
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


class CompteRenduGrillePhotosTests(SimpleTestCase):
    """AVIS329 — photos en grille (3 par ligne, 2 en portrait), légendées par
    leur emplacement et leur heure de prise, sans montant. Pur Python."""

    @staticmethod
    def _uri(largeur, hauteur):
        sortie = io.BytesIO()
        Image.new('RGB', (largeur, hauteur), 'gray').save(sortie, 'JPEG')
        return 'data:image/jpeg;base64,' + base64.b64encode(
            sortie.getvalue()).decode('ascii')

    def _html(self, libelle, formes):
        prise = datetime(2026, 12, 5, 10, 12, tzinfo=dt_timezone.utc)
        medias = {i: SimpleNamespace(
            id=i, attachment=SimpleNamespace(file_key=f'k{i}'),
            annotation=None, created_at=prise) for i in range(len(formes))}
        visite = SimpleNamespace(medias=SimpleNamespace(
            select_related=lambda *_: list(medias.values())))
        blocs = [{'libelle': 'Toit', 'slots': [{
            'libelle': libelle, 'photos': [{'id': i} for i in medias]}]}]
        uris = {f'k{i}': self._uri(*f) for i, f in enumerate(formes)}
        with patch.object(compte_rendu, '_image',
                          side_effect=lambda cle, **_: uris[cle]):
            return compte_rendu._section_photos(visite, blocs)

    def test_grille_legende_heure_et_portrait(self):
        html = self._html('Vue générale du toit', [(40, 30)] * 3 + [(30, 40)])
        self.assertEqual(html.count('<figure>'), 3)
        self.assertEqual(html.count('<figure class="portrait">'), 1)
        heure = timezone.localtime(datetime(
            2026, 12, 5, 10, 12, tzinfo=dt_timezone.utc)).strftime(
            '%d/%m/%Y %H:%M')
        self.assertEqual(html.count(
            f'<figcaption>Vue générale du toit · {heure}</figcaption>'), 4)

    def test_une_seule_grille_pour_tous_les_emplacements(self):
        """AVIS329 (T2) — 6 photos sur 4 emplacements : UNE grille continue
        (3 par ligne, les 6 sur une page), l'emplacement dans chaque légende ;
        plus un intertitre + une grille par emplacement (une photo par ligne)."""
        prise = datetime(2026, 12, 5, 10, 12, tzinfo=dt_timezone.utc)
        medias = {i: SimpleNamespace(
            id=i, attachment=SimpleNamespace(file_key=f'k{i}'),
            annotation=None, created_at=prise) for i in range(6)}
        visite = SimpleNamespace(medias=SimpleNamespace(
            select_related=lambda *_: list(medias.values())))
        repartition = {'Façade': [0], 'Vue générale': [1, 2],
                       'Obstacles': [3], 'Tableau': [4, 5]}
        blocs = [{'libelle': 'Visite', 'slots': [
            {'libelle': nom, 'photos': [{'id': i} for i in ids]}
            for nom, ids in repartition.items()]}]
        uri = self._uri(40, 30)
        with patch.object(compte_rendu, '_image', side_effect=lambda cle, **_: uri):
            html = compte_rendu._section_photos(visite, blocs)
        self.assertEqual(html.count('class="vignettes"'), 1)
        self.assertEqual(html.count('<figure>'), 6)
        self.assertNotIn('<h3>', html)
        for nom, ids in repartition.items():
            self.assertEqual(html.count(f'<figcaption>{nom} · '), len(ids))

    def test_legende_sans_montant(self):
        html = self._html('Devis 1500 MAD', [(40, 30)])
        self.assertNotIn('1500', html)
        self.assertIn(compte_rendu.MONTANT_RETIRE, html)

    def test_vignette_redresse_photo_portrait_exif(self):
        """Correction T2 — photo de téléphone portrait stockée couchée
        (Orientation=6) : la vignette est redressée, donc plus haute que large,
        et la grille la classe en portrait."""
        exif = Image.Exif()
        exif[0x0112] = 6  # Orientation : rotation de 90° à l'affichage
        brut = io.BytesIO()
        Image.new('RGB', (40, 30), 'gray').save(brut, 'JPEG', exif=exif.tobytes())
        vignette = compte_rendu._vignette(brut.getvalue())
        with Image.open(io.BytesIO(vignette)) as image:
            self.assertGreater(image.height, image.width)
        self.assertTrue(compte_rendu._est_portrait(
            'data:image/jpeg;base64,' + base64.b64encode(vignette).decode('ascii')))
