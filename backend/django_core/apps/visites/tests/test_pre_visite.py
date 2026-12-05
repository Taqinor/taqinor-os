# Nouveau fichier car : vues publiques nouvelles (pré-visite) et
# test_visite_terrain.py dépasse 2 000 lignes (il ne grossit plus).
"""AVIS150 — pré-visite à distance : lien public à jeton, photos du client,
réponses aux questions.

Ce qui est prouvé, et pourquoi :

* **le jeton ne mène qu'à SA visite** — la page publique ne sert ni adresse,
  ni téléphone, ni id interne ; toute écriture prend la société et le lead de
  la visite du lien ; un jeton inconnu, révoqué, expiré, ou d'une visite close
  répond 404 (indiscernables) ;
* **portée ERP** — une autre société, ou un collègue hors portée, ne crée ni
  ne lit le lien d'une visite (404) ;
* **fichiers contrôlés côté serveur** — octets d'image exigés (un PDF renommé
  en .jpg est refusé), plafond par demande ;
* **provenance « client »** — la photo arrive dans l'emplacement de la visite,
  visible, mais ne le remplit jamais.
"""
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import LeadActivity
from apps.records.models import Attachment
from apps.visites import pre_visite
from apps.visites.models import PreVisiteLien, VisiteMedia, VisiteTerrain
from apps.visites.tests.test_visite_terrain import (
    PNG, TERRAIN, VisiteTerrainBase, auth, make_user)

PDF = b'%PDF-1.4\n' + b'0' * 64


class PreVisiteBase(VisiteTerrainBase):

    def setUp(self):
        super().setUp()
        self.public = APIClient()
        self.visite_id = self.creer_visite()

    def url_bureau(self, visite_id=None):
        return f'/api/django/visites/visites/{visite_id or self.visite_id}/pre-visite/'

    def creer_lien(self, api=None, **corps):
        resp = (api or self.api).post(self.url_bureau(), corps, format='json')
        self.assertIn(resp.status_code, (200, 201), resp.data)
        return resp

    def token(self):
        return PreVisiteLien.objects.get(
            visite_id=self.visite_id, revoque_le__isnull=True).token

    def url_public(self, token, suite=''):
        return f'/api/django/public/visites/pre-visite/{token}/{suite}'

    def deposer(self, token, demande, contenu=PNG, nom='photo.jpg'):
        fichier = SimpleUploadedFile(nom, contenu, content_type='image/jpeg')
        return self.public.post(self.url_public(token, 'photos/'),
                                {'demande': demande, 'fichier': fichier},
                                format='multipart')


class LienBureauTests(PreVisiteBase):

    def test_creer_puis_relire_le_meme_lien(self):
        premier = self.creer_lien()
        self.assertEqual(premier.status_code, 201)
        lien = premier.data['lien']
        self.assertIn('/pre-visite/', lien['url'])
        token = self.token()
        self.assertGreaterEqual(len(token), 43)  # 256 bits, urlsafe
        self.assertTrue(lien['url'].endswith(token))
        self.assertIn(token, premier.data['message']['corps_fr'])
        self.assertIn(token, premier.data['message']['corps_darija'])
        second = self.creer_lien()
        self.assertEqual(second.status_code, 200)
        self.assertEqual(PreVisiteLien.objects.filter(visite_id=self.visite_id).count(), 1)

    def test_regenerer_revoque_l_ancien(self):
        self.creer_lien()
        ancien = self.token()
        self.creer_lien(regenerer=True)
        self.assertNotEqual(self.token(), ancien)
        self.assertEqual(self.public.get(self.url_public(ancien)).status_code, 404)

    def test_revoquer(self):
        self.creer_lien()
        token = self.token()
        resp = self.api.delete(self.url_bureau())
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIsNone(resp.data['lien'])
        self.assertIsNone(resp.data['message'])
        self.assertEqual(self.public.get(self.url_public(token)).status_code, 404)

    def test_autre_societe_et_collegue_hors_portee_404(self):
        for api in (auth(self.etranger),
                    auth(make_user(self.company, 'pv-collegue', TERRAIN))):
            self.assertEqual(api.post(self.url_bureau(), {}, format='json').status_code, 404)
            self.assertEqual(api.get(self.url_bureau()).status_code, 404)
        self.assertFalse(PreVisiteLien.objects.exists())

    def test_sans_droit_d_ecriture_403(self):
        lecteur = make_user(self.company, 'pv-lecteur', ['crm_voir', 'visites_voir'])
        VisiteTerrain.objects.filter(pk=self.visite_id).update(commercial=lecteur)
        resp = auth(lecteur).post(self.url_bureau(), {}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_visite_close_refuse_le_lien(self):
        VisiteTerrain.objects.filter(pk=self.visite_id).update(
            statut=VisiteTerrain.Statut.VALIDEE)
        resp = self.api.post(self.url_bureau(), {}, format='json')
        self.assertEqual(resp.status_code, 409)
        self.assertIn('statut', resp.data['erreurs'])

    def test_journaliser_l_ouverture_whatsapp(self):
        self.creer_lien()
        resp = self.api.post(self.url_bureau() + 'journaliser/',
                             {'langue': 'darija'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        activite = LeadActivity.objects.get(pk=resp.data['activite'])
        self.assertEqual(activite.lead_id, self.lead.id)
        self.assertIn('pré-visite', activite.body)
        refus = self.api.post(self.url_bureau() + 'journaliser/',
                              {'langue': 'xx'}, format='json')
        self.assertEqual(refus.status_code, 400)


class PagePubliqueTests(PreVisiteBase):

    def test_payload_minimal_sans_donnee_interne(self):
        self.creer_lien()
        resp = self.public.get(self.url_public(self.token()))
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['prenom'], 'Karim')
        self.assertEqual([d['code'] for d in resp.data['demandes']],
                         ['compteur', 'tableau', 'toiture'])
        rendu = str(resp.data)
        for interdit in ('Lotissement', '+212600000001', 'Bennani', 'prix'):
            self.assertNotIn(interdit, rendu)
        self.assertNotIn('id', resp.data)
        self.assertEqual(resp['X-Robots-Tag'], 'noindex, nofollow, noarchive')
        self.assertEqual(resp['Cache-Control'], 'private, no-store')
        lien = PreVisiteLien.objects.get(token=self.token())
        self.assertIsNotNone(lien.ouvert_le)

    def test_jeton_inconnu_expire_ou_visite_close_404(self):
        self.assertEqual(self.public.get(self.url_public('x' * 43)).status_code, 404)
        self.creer_lien()
        token = self.token()
        PreVisiteLien.objects.filter(token=token).update(
            expires_at=timezone.now() - timedelta(minutes=1))
        self.assertEqual(self.public.get(self.url_public(token)).status_code, 404)
        self.assertEqual(self.deposer(token, 'toiture').status_code, 404)
        PreVisiteLien.objects.filter(token=token).update(
            expires_at=timezone.now() + timedelta(days=1))
        VisiteTerrain.objects.filter(pk=self.visite_id).update(
            statut=VisiteTerrain.Statut.ANNULEE)
        self.assertEqual(self.public.get(self.url_public(token)).status_code, 404)

    def test_une_session_connectee_ne_change_rien(self):
        # Les vues publiques n'authentifient pas : un Bearer ne donne aucun accès.
        self.creer_lien()
        self.assertEqual(self.api.get(self.url_public('y' * 43)).status_code, 404)


class PhotosClientTests(PreVisiteBase):

    def test_la_photo_arrive_dans_l_emplacement_avec_la_provenance_client(self):
        self.creer_lien()
        token = self.token()
        resp = self.deposer(token, 'toiture')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['demandes'][2]['recues'], 1)
        media = VisiteMedia.objects.get(visite_id=self.visite_id)
        self.assertEqual((media.provenance, media.slot_code),
                         ('client', 'toiture_vue_generale'))
        # La société et le lead viennent de la VISITE du lien.
        self.assertEqual(media.company_id, self.company.id)
        piece = Attachment.objects.get(pk=media.attachment_id)
        self.assertEqual((piece.company_id, piece.object_id, piece.uploaded_by_id),
                         (self.company.id, self.lead.id, None))
        # Visible dans l'agrégat, mais l'emplacement reste « manquant ».
        agregat = self.api.get(f'/api/django/visites/visites/{self.visite_id}/').data
        slot = next(s for bloc in agregat['checklist'] for s in bloc['slots']
                    if s['code'] == 'toiture_vue_generale')
        self.assertEqual(slot['photos'][0]['provenance'], 'client')
        self.assertEqual(slot['etat'], 'manquant')
        # Et le panneau ERP la liste.
        etat = self.api.get(self.url_bureau()).data
        self.assertEqual([(p['demande'], p['slot_code']) for p in etat['photos']],
                         [('toiture', 'toiture_vue_generale')])

    def test_le_compteur_sans_emplacement_reste_visible(self):
        # Gabarit toiture : pas d'emplacement compteur dans la checklist.
        self.creer_lien()
        self.assertEqual(self.deposer(self.token(), 'compteur').status_code, 201)
        media = VisiteMedia.objects.get(visite_id=self.visite_id)
        self.assertEqual(media.slot_code, 'client_compteur')
        etat = self.api.get(self.url_bureau()).data
        self.assertEqual(etat['photos'][0]['demande'], 'compteur')

    def test_photo_du_terrain_inchangee(self):
        resp = self.poster_photo(self.visite_id, 'toiture_vue_generale')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(VisiteMedia.objects.get(visite_id=self.visite_id).provenance,
                         'terrain')

    def test_fichier_non_image_et_demande_inconnue_refuses(self):
        self.creer_lien()
        token = self.token()
        refus = self.deposer(token, 'toiture', contenu=PDF, nom='faux.jpg')
        self.assertEqual(refus.status_code, 400)
        self.assertIn('fichier', refus.data['erreurs'])
        inconnue = self.deposer(token, 'cuisine')
        self.assertEqual(inconnue.status_code, 400)
        self.assertIn('demande', inconnue.data['erreurs'])
        sans = self.public.post(self.url_public(token, 'photos/'),
                                {'demande': 'toiture'}, format='multipart')
        self.assertEqual(sans.status_code, 400)
        self.assertFalse(VisiteMedia.objects.exists())
        self.assertFalse(Attachment.objects.filter(object_id=self.lead.id).exists())

    def test_plafond_par_demande(self):
        self.creer_lien()
        token = self.token()
        for _ in range(pre_visite.MAX_PHOTOS_PAR_DEMANDE):
            self.assertEqual(self.deposer(token, 'tableau').status_code, 201)
        trop = self.deposer(token, 'tableau')
        self.assertEqual(trop.status_code, 400)
        self.assertEqual(VisiteMedia.objects.filter(provenance='client').count(),
                         pre_visite.MAX_PHOTOS_PAR_DEMANDE)

    def test_les_photos_client_n_entrent_pas_au_releve_du_calepinage(self):
        from apps.visites import selectors

        self.creer_lien()
        self.deposer(self.token(), 'toiture')
        VisiteTerrain.objects.filter(pk=self.visite_id).update(
            statut=VisiteTerrain.Statut.VALIDEE, validee_le=timezone.now())
        releve = selectors.releve_pour_calepinage(self.lead)
        self.assertEqual(releve['visite_id'], self.visite_id)
        self.assertEqual(releve['photos'], [])


class ReponsesClientTests(PreVisiteBase):

    def poster(self, corps):
        return self.public.post(self.url_public(self.token(), 'reponses/'),
                                corps, format='json')

    def test_reponses_enregistrees_et_fusionnees(self):
        self.creer_lien()
        resp = self.poster({'reponses': {'type_toit': 'terrasse',
                                         'facture_mensuelle_dh': '1 200,5'}})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(resp.data['reponses_envoyees'])
        self.assertEqual(resp.data['reponses']['facture_mensuelle_dh'], 1200.5)
        self.poster({'reponses': {'alimentation': 'tri'}})
        lien = PreVisiteLien.objects.get(token=self.token())
        self.assertEqual(lien.reponses, {'type_toit': 'terrasse',
                                         'facture_mensuelle_dh': 1200.5,
                                         'alimentation': 'tri'})
        etat = self.api.get(self.url_bureau()).data
        self.assertIn({'code': 'alimentation',
                       'question': 'Votre compteur est-il monophasé ou triphasé ?',
                       'reponse': 'Triphasé'}, etat['reponses'])
        # Une seule note au chatter, à la première réponse.
        self.assertEqual(LeadActivity.objects.filter(
            lead=self.lead, body__startswith='Pré-visite').count(), 1)

    def test_refus_nommes(self):
        self.creer_lien()
        cas = (
            ({'reponses': {'type_toit': 'chateau'}}, 'type_toit'),
            ({'reponses': {'inconnue': 'x'}}, 'inconnue'),
            ({'reponses': {'facture_mensuelle_dh': '-3'}}, 'facture_mensuelle_dh'),
            ({'reponses': {'facture_mensuelle_dh': 'beaucoup'}}, 'facture_mensuelle_dh'),
            ({'reponses': {'acces_toit': True}}, 'acces_toit'),
            ({'reponses': ['x']}, 'reponses'),
            ([1, 2], 'reponses'),
        )
        for corps, champ in cas:
            resp = self.poster(corps)
            self.assertEqual(resp.status_code, 400, (corps, resp.data))
            self.assertIn(champ, resp.data['erreurs'], corps)
        self.assertEqual(PreVisiteLien.objects.get(token=self.token()).reponses, {})


class ContratPreVisiteTests(SimpleTestCase):

    def test_lien_expire_invalide(self):
        lien = PreVisiteLien(expires_at=timezone.now() - timedelta(hours=1))
        self.assertFalse(lien.is_valid)
        lien.expires_at = timezone.now() + timedelta(hours=1)
        self.assertTrue(lien.is_valid)
        lien.revoque_le = timezone.now()
        self.assertFalse(lien.is_valid)

    def test_jeton_long_et_imprevisible(self):
        from apps.visites.models import _jeton_pre_visite

        jetons = {_jeton_pre_visite() for _ in range(50)}
        self.assertEqual(len(jetons), 50)
        self.assertTrue(all(len(j) >= 43 for j in jetons))

    def test_vues_publiques_throttlees_sans_authentification(self):
        from apps.visites import public_views

        for vue in (public_views.PreVisitePubliqueView,
                    public_views.PreVisitePhotoPubliqueView,
                    public_views.PreVisiteReponsesPubliqueView):
            self.assertTrue(vue.throttle_classes, vue)
            self.assertEqual(vue.authentication_classes, [], vue)
