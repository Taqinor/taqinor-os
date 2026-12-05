"""ALEA13 — ``supprimer_photo`` supprime aussi la pièce jointe et le fichier.

Rejoue la sonde V4 LVIS-9 : après DELETE, l'``Attachment`` restait sur le
lead (photo fantôme dans le panneau pièces jointes). Le stockage est le
backend de test configuré du projet (MinIO en CI), jamais un mock de
``records``.
"""
from django.contrib.contenttypes.models import ContentType

from apps.records.models import Attachment
from apps.records.storage import fetch_attachment
from apps.visites import services
from apps.visites.models import VisiteMedia, VisiteTerrain
from apps.visites.tests.test_visite_terrain import VisiteTerrainBase


class PhotoSupprimeeTests(VisiteTerrainBase):
    def _pieces_du_lead(self):
        ct = ContentType.objects.get(app_label='crm', model='lead')
        return Attachment.objects.filter(content_type=ct,
                                         object_id=self.lead.id)

    def _photo(self, visite_id):
        resp = self.poster_photo(visite_id, 'general_facade')
        self.assertEqual(resp.status_code, 200, resp.data)
        return VisiteMedia.objects.filter(visite_id=visite_id).latest('id')

    def test_delete_supprime_attachment(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        attachment_id = media.attachment_id
        cle = media.attachment.file_key
        self.assertTrue(self._pieces_du_lead().filter(
            pk=attachment_id).exists())

        with self.captureOnCommitCallbacks(execute=True):
            resp = self.api.delete(
                f'/api/django/visites/visites/{visite_id}/photos/{media.id}/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(VisiteMedia.objects.filter(pk=media.id).exists())
        self.assertFalse(Attachment.objects.filter(pk=attachment_id).exists())
        self.assertFalse(self._pieces_du_lead().exists())
        # L'objet de stockage a été effacé par le service de records.
        donnees, message = fetch_attachment(cle)
        self.assertIsNone(donnees)
        self.assertTrue(message)
        # Persistance : la visite rouverte ne liste plus la photo.
        detail = self.api.get(f'/api/django/visites/visites/{visite_id}/')
        ids = [photo['id'] for cat in detail.data['checklist']
               for slot in cat['slots'] for photo in slot['photos']]
        self.assertNotIn(media.id, ids)

    def test_delete_visite_validee_toujours_refuse(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        VisiteTerrain.objects.filter(pk=visite_id).update(
            statut=VisiteTerrain.Statut.VALIDEE)
        resp = self.api.delete(
            f'/api/django/visites/visites/{visite_id}/photos/{media.id}/')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertTrue(VisiteMedia.objects.filter(pk=media.id).exists())
        self.assertTrue(
            Attachment.objects.filter(pk=media.attachment_id).exists())

    def test_photo_remplacee_ne_garde_pas_sa_piece_jointe(self):
        """Décision ALEA13 : la photo remplacée (ALEA12) perd sa pièce
        jointe, comme une photo supprimée."""
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        media.a_refaire = True
        media.save(update_fields=['a_refaire'])
        attachment_id = media.attachment_id
        nouvelle = self._photo(visite_id)
        self.assertNotEqual(nouvelle.id, media.id)
        self.assertFalse(VisiteMedia.objects.filter(pk=media.id).exists())
        self.assertFalse(Attachment.objects.filter(pk=attachment_id).exists())
        self.assertTrue(
            Attachment.objects.filter(pk=nouvelle.attachment_id).exists())

    def test_objet_garde_si_une_version_ged_le_reference(self):
        """ALEA13-revue — une photo classée en GED (même clé de stockage
        qu'une ``DocumentVersion``) : la suppression de la photo retire le
        média et la pièce jointe, mais JAMAIS l'objet de stockage, que le
        document GED lit encore."""
        from apps.ged.models import Cabinet, Document, DocumentVersion, Folder
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        cle = media.attachment.file_key
        cab = Cabinet.objects.create(company=self.company, nom='Cab ALEA')
        dossier = Folder.objects.create(
            company=self.company, cabinet=cab, nom='Photos visite')
        doc = Document.objects.create(
            company=self.company, folder=dossier, nom='facade.png')
        DocumentVersion.objects.create(
            company=self.company, document=doc, version=1, file_key=cle,
            filename='facade.png', size=1, mime='image/png')

        with self.captureOnCommitCallbacks(execute=True):
            resp = self.api.delete(
                f'/api/django/visites/visites/{visite_id}/photos/{media.id}/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(VisiteMedia.objects.filter(pk=media.id).exists())
        donnees, _message = fetch_attachment(cle)
        self.assertIsNotNone(donnees)

    def test_service_unique_de_suppression(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        attachment_id = media.attachment_id
        services.supprimer_media(media)
        self.assertFalse(Attachment.objects.filter(pk=attachment_id).exists())

    def test_delete_visite_supprime_ses_photos(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        attachment_id = media.attachment_id
        with self.captureOnCommitCallbacks(execute=True):
            resp = self.api.delete(f'/api/django/visites/visites/{visite_id}/')
        self.assertEqual(resp.status_code, 204, getattr(resp, 'data', None))
        self.assertFalse(VisiteTerrain.objects.filter(pk=visite_id).exists())
        self.assertFalse(Attachment.objects.filter(pk=attachment_id).exists())
        self.assertFalse(self._pieces_du_lead().exists())

    def test_delete_visite_validee_refusee_photos_gardees(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        VisiteTerrain.objects.filter(pk=visite_id).update(
            statut=VisiteTerrain.Statut.VALIDEE)
        resp = self.api.delete(f'/api/django/visites/visites/{visite_id}/')
        self.assertEqual(resp.status_code, 409, getattr(resp, 'data', None))
        self.assertTrue(VisiteTerrain.objects.filter(pk=visite_id).exists())
        self.assertTrue(Attachment.objects.filter(pk=media.attachment_id).exists())


class PhotoFichierTests(VisiteTerrainBase):
    """AVIS302 — la route de la visite sert la photo (vignette / original) au
    technicien assigné, sans ``crm_voir`` ni lead dans sa portée."""

    def setUp(self):
        super().setUp()
        from apps.visites.tests.test_visite_terrain import auth, make_user
        self.technicien = make_user(
            self.company, 'avis60-tech', ['visites_voir', 'visites_modifier'])
        self.api_tech = auth(self.technicien)
        self.visite_id = self.creer_visite()
        # La photo d'abord : sans ``visites_valider``, le commercial ne voit
        # que SES visites — réassignée avant, la visite lui rend 404.
        resp = self.poster_photo(self.visite_id, 'general_facade')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.media = VisiteMedia.objects.filter(
            visite_id=self.visite_id).latest('id')
        VisiteTerrain.objects.filter(pk=self.visite_id).update(
            commercial=self.technicien)

    def poster_photo(self, visite_id, slot_code, nom='p.png', **extra):
        """Une VRAIE image : la route sert une vignette recodée (le faux PNG
        de la base de test est illisible → 404 « Photo illisible »)."""
        import io

        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        tampon = io.BytesIO()
        Image.new('RGB', (40, 30), (200, 120, 40)).save(tampon, 'PNG')
        corps = {'slot_code': slot_code, 'fichier': SimpleUploadedFile(
            nom, tampon.getvalue(), content_type='image/png')}
        corps.update(extra)
        return self.api.post(
            f'/api/django/visites/visites/{visite_id}/photos/', corps,
            format='multipart')

    def _url(self, taille=None, visite_id=None, media_id=None):
        suite = f'?taille={taille}' if taille else ''
        return (f'/api/django/visites/visites/{visite_id or self.visite_id}'
                f'/photos/{media_id or self.media.id}/fichier/{suite}')

    def test_technicien_lit_vignette_et_originale(self):
        agregat = self.api_tech.get(
            f'/api/django/visites/visites/{self.visite_id}/')
        self.assertEqual(agregat.status_code, 200, agregat.data)
        photo = next(p for cat in agregat.data['checklist']
                     for slot in cat['slots'] for p in slot['photos'])
        self.assertEqual(photo['url'], self._url('vignette'))
        self.assertEqual(photo['url_originale'], self._url('originale'))
        vignette = self.api_tech.get(photo['url'])
        self.assertEqual(vignette.status_code, 200)
        self.assertEqual(vignette['Content-Type'], 'image/jpeg')
        originale = self.api_tech.get(photo['url_originale'])
        self.assertEqual(originale.status_code, 200)

    def test_photo_servie_porte_son_heure_de_prise(self):
        """AVIS322 (correction T2) — ``prise_le`` = création du média, ISO."""
        agregat = self.api_tech.get(
            f'/api/django/visites/visites/{self.visite_id}/')
        photo = next(p for cat in agregat.data['checklist']
                     for slot in cat['slots'] for p in slot['photos'])
        self.media.refresh_from_db()
        self.assertEqual(photo['prise_le'], self.media.created_at.isoformat())
        self.assertEqual(list(photo)[-1], 'prise_le')

    def test_media_d_une_autre_visite_est_404(self):
        autre_visite = self.creer_visite()
        VisiteTerrain.objects.filter(pk=autre_visite).update(
            commercial=self.technicien)
        resp = self.api_tech.get(self._url('vignette', visite_id=autre_visite))
        self.assertEqual(resp.status_code, 404)

    def test_calque_de_la_visite_precedente_servi_par_la_courante(self):
        """AVIS61 — ``photo_precedente`` : la photo retenue de la visite
        PRÉCÉDENTE du lead est servie par la route de la visite COURANTE,
        à son technicien, même si la précédente ne lui est pas assignée."""
        VisiteTerrain.objects.filter(pk=self.visite_id).update(
            commercial=self.commercial,
            statut=VisiteTerrain.Statut.TERMINEE)
        courante = self.creer_visite()
        VisiteTerrain.objects.filter(pk=courante).update(
            commercial=self.technicien)
        agregat = self.api_tech.get(f'/api/django/visites/visites/{courante}/')
        self.assertEqual(agregat.status_code, 200, agregat.data)
        calque = next(slot['photo_precedente'] for cat in agregat.data['checklist']
                      for slot in cat['slots'] if slot['code'] == 'general_facade')
        self.assertEqual(calque['url'],
                         self._url('vignette', visite_id=courante))
        self.assertEqual(self.api_tech.get(calque['url']).status_code, 200)
        # La précédente elle-même reste hors de sa portée.
        self.assertEqual(self.api_tech.get(self._url('vignette')).status_code, 404)

    def test_autre_societe_est_404(self):
        from apps.visites.tests.test_visite_terrain import auth
        resp = auth(self.etranger).get(self._url('vignette'))
        self.assertEqual(resp.status_code, 404)

    def test_taille_hors_liste_nomme_le_champ(self):
        resp = self.api_tech.get(self._url('bidon'))
        self.assertEqual(resp.status_code, 400)
        self.assertIn('taille', resp.data['erreurs'])

    def test_media_id_non_entier_ascii_est_404(self):
        """Correction T2 — « ² » passait ``isdigit()`` puis faisait une 500 ;
        un chiffre non ASCII ou plus de 9 chiffres est un 404, jamais une 500."""
        from urllib.parse import quote
        for brut in ('²', '٣', '1234567890', 'abc'):
            resp = self.api_tech.get(self._url('vignette', media_id=quote(brut)))
            self.assertEqual(resp.status_code, 404, brut)


class PhotoAnnotationTests(VisiteTerrainBase):
    """AVIS44 — annotation d'une photo : une COUCHE vectorielle à part,
    l'original (pièce jointe et objet de stockage) n'est jamais touché."""

    FORMES = [
        {'type': 'fleche', 'couleur': 'rouge', 'points': [[0.1, 0.1], [0.5, 0.5]]},
        {'type': 'cercle', 'couleur': 'jaune', 'points': [[0.6, 0.6], [0.9, 0.8]]},
        {'type': 'trait', 'couleur': 'blanc',
         'points': [[0.2, 0.7], [0.25, 0.72], [0.3, 0.75]]},
        {'type': 'texte', 'couleur': 'noir', 'points': [[0.05, 0.9]],
         'texte': '  Fissure ici  '},
    ]

    def _photo(self, visite_id):
        resp = self.poster_photo(visite_id, 'general_facade')
        self.assertEqual(resp.status_code, 200, resp.data)
        return VisiteMedia.objects.filter(visite_id=visite_id).latest('id')

    def _annoter(self, visite_id, media_id, formes):
        return self.api.patch(
            f'/api/django/visites/visites/{visite_id}/photos/{media_id}/annotation/',
            {'formes': formes}, format='json')

    def _photo_servie(self, data, media_id):
        return next(photo for cat in data['checklist'] for slot in cat['slots']
                    for photo in slot['photos'] if photo['id'] == media_id)

    def test_couche_rangee_servie_et_original_intact(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        cle, taille = media.attachment.file_key, media.attachment.size
        octets_avant, _ = fetch_attachment(cle)

        resp = self._annoter(visite_id, media.id, self.FORMES)
        self.assertEqual(resp.status_code, 200, resp.data)
        servie = self._photo_servie(resp.data, media.id)
        self.assertEqual(servie['annotation']['version'], 1)
        self.assertEqual([f['type'] for f in servie['annotation']['formes']],
                         ['fleche', 'cercle', 'trait', 'texte'])
        self.assertEqual(servie['annotation']['formes'][3]['texte'], 'Fissure ici')

        media.refresh_from_db()
        self.assertEqual(media.annotation, servie['annotation'])
        self.assertEqual(media.attachment.file_key, cle)
        self.assertEqual(media.attachment.size, taille)
        octets_apres, _ = fetch_attachment(cle)
        self.assertEqual(octets_apres, octets_avant)
        # Persistance : la visite rouverte sert la même couche.
        detail = self.api.get(f'/api/django/visites/visites/{visite_id}/')
        self.assertEqual(self._photo_servie(detail.data, media.id)['annotation'],
                         media.annotation)

    def test_liste_vide_efface_la_couche(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        self._annoter(visite_id, media.id, self.FORMES)
        resp = self._annoter(visite_id, media.id, [])
        self.assertEqual(resp.status_code, 200, resp.data)
        media.refresh_from_db()
        self.assertIsNone(media.annotation)
        self.assertIsNone(self._photo_servie(resp.data, media.id)['annotation'])

    def test_forme_vide_ignoree_jamais_refusee(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        resp = self._annoter(visite_id, media.id, [
            {'type': 'fleche', 'points': [[0.3, 0.3], [0.3, 0.3]]},
            {'type': 'texte', 'points': [[0.3, 0.3]], 'texte': '   '},
            {'type': 'trait', 'points': [[0.3, 0.3]]},
        ])
        self.assertEqual(resp.status_code, 200, resp.data)
        media.refresh_from_db()
        self.assertIsNone(media.annotation)

    def test_refus_nomment_le_champ(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        for formes in (
            [{'type': 'etoile', 'points': [[0.1, 0.1], [0.2, 0.2]]}],
            [{'type': 'fleche', 'couleur': 'violet',
              'points': [[0.1, 0.1], [0.2, 0.2]]}],
            [{'type': 'fleche', 'points': [[0.1, 0.1], [1.5, 0.2]]}],
            [{'type': 'texte', 'points': [[0.1, 0.1]], 'texte': 'x' * 121}],
            'pas une liste',
        ):
            with self.subTest(formes=formes):
                resp = self._annoter(visite_id, media.id, formes)
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertIn('formes', resp.data['erreurs'])
        resp = self.api.patch(
            f'/api/django/visites/visites/{visite_id}/photos/{media.id}/annotation/',
            {}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        media.refresh_from_db()
        self.assertIsNone(media.annotation)

    def test_photo_inconnue_404(self):
        visite_id = self.creer_visite()
        autre_visite = self.creer_visite()
        media = self._photo(autre_visite)
        for media_id in (media.id, 'abc', '99999999999999999999'):
            with self.subTest(media_id=media_id):
                resp = self._annoter(visite_id, media_id, self.FORMES)
                self.assertEqual(resp.status_code, 404, resp.data)
        media.refresh_from_db()
        self.assertIsNone(media.annotation)

    def test_visite_terminee_annotable_validee_gelee(self):
        visite_id = self.creer_visite()
        media = self._photo(visite_id)
        VisiteTerrain.objects.filter(pk=visite_id).update(
            statut=VisiteTerrain.Statut.TERMINEE)
        resp = self._annoter(visite_id, media.id, self.FORMES)
        self.assertEqual(resp.status_code, 200, resp.data)
        VisiteTerrain.objects.filter(pk=visite_id).update(
            statut=VisiteTerrain.Statut.VALIDEE)
        resp = self._annoter(visite_id, media.id, [])
        self.assertEqual(resp.status_code, 409, resp.data)
        media.refresh_from_db()
        self.assertIsNotNone(media.annotation)

    def test_vignette_du_compte_rendu_porte_la_couche(self):
        """La couche est dessinée sur la COPIE réduite du compte rendu."""
        import io

        from PIL import Image

        from apps.visites import annotation, compte_rendu

        tampon = io.BytesIO()
        Image.new('RGB', (800, 600), (255, 255, 255)).save(tampon, 'PNG')
        originale = tampon.getvalue()
        couche, message = annotation.valider([
            {'type': 'trait', 'couleur': 'rouge',
             'points': [[0.0, 0.5], [1.0, 0.5]]}])
        self.assertIsNone(message)
        nue = Image.open(io.BytesIO(compte_rendu._vignette(originale)))
        annotee = Image.open(io.BytesIO(
            compte_rendu._vignette(originale, couche)))
        r, g, b = annotee.convert('RGB').getpixel((400, 300))
        self.assertGreater(r, 180)
        self.assertLess(g, 100)
        self.assertEqual(nue.convert('RGB').getpixel((400, 300))[1] > 200, True)
        # L'original n'a pas bougé.
        self.assertEqual(Image.open(io.BytesIO(originale)).getpixel((400, 300)),
                         (255, 255, 255))
