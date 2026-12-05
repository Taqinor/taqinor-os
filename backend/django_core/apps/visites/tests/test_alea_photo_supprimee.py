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
        VisiteTerrain.objects.filter(pk=self.visite_id).update(
            commercial=self.technicien)
        resp = self.poster_photo(self.visite_id, 'general_facade')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.media = VisiteMedia.objects.filter(
            visite_id=self.visite_id).latest('id')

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

    def test_media_d_une_autre_visite_est_404(self):
        autre_visite = self.creer_visite()
        VisiteTerrain.objects.filter(pk=autre_visite).update(
            commercial=self.technicien)
        resp = self.api_tech.get(self._url('vignette', visite_id=autre_visite))
        self.assertEqual(resp.status_code, 404)

    def test_autre_societe_est_404(self):
        from apps.visites.tests.test_visite_terrain import auth
        resp = auth(self.etranger).get(self._url('vignette'))
        self.assertEqual(resp.status_code, 404)

    def test_taille_hors_liste_nomme_le_champ(self):
        resp = self.api_tech.get(self._url('bidon'))
        self.assertEqual(resp.status_code, 400)
        self.assertIn('taille', resp.data['erreurs'])
