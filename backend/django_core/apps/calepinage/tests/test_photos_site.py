"""CAL52 — la photo drone / oblique du site : reçue, rangée, jamais devinée.

CE QUI EST PROUVÉ ICI
---------------------
* **UN SEUL MAGASIN** — les octets passent par les fonctions minces
  d'``apps.ventes.services`` (celles de ``roof-image``, CAL19), la clé est
  DÉRIVÉE côté serveur et porte la société (``roofs/<company_id>/…``) ;
* **AUCUN champ fichier** — la ligne de fichier est un ``records.Attachment``
  rattaché au calepinage par ``ContentType`` ;
* **la date de prise de vue est SAISIE** — absente, illisible ou future, la
  photo est refusée en NOMMANT ``prise_le`` ; jamais la date d'import ;
* un fichier NON-IMAGE est refusé (magic-bytes du chemin ventes), et un refus
  ne laisse RIEN en base ;
* la relecture rend une URL pré-signée et toutes les clés, ``calage`` à
  ``null`` tant que CAL53 n'a pas posé de calage ;
* l'isolation société tient : le calepinage d'une autre société est
  INTROUVABLE (404), même avec un fichier valide ;
* aucun statut ne bouge (règle #4).

Le stockage MinIO est remplacé par un double : aucun test ne sort.

Run :
    python manage.py test apps.calepinage.tests.test_photos_site -v2
"""
import csv
import datetime
import io
from unittest import mock

from django.contrib.auth import get_user_model
from django.utils import timezone
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.core.management.base import CommandError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.calepinage.models import Calepinage, PhotoSite, ReleveTerrain
from apps.calepinage.selectors import photos_site
from apps.calepinage.services.photos import (
    PhotoRefusee,
    ajouter_photo_site,
    calage_photo_site,
)
from apps.crm.models import Lead
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication.models import Company

User = get_user_model()

#: Un PNG minimal (signature + IHDR) : les magic-bytes du chemin ventes.
PNG = (b'\x89PNG\r\n\x1a\n' + b'\x00\x00\x00\rIHDR'
       + b'\x00' * 40)
PAS_UNE_IMAGE = b'%PDF-1.4 ceci est un PDF, pas une photo'

HIER = timezone.localdate() - datetime.timedelta(days=1)
DEMAIN = timezone.localdate() + datetime.timedelta(days=1)


def _fichier(octets=PNG, nom='vol-drone.png'):
    return SimpleUploadedFile(nom, octets, content_type='image/png')


class BasePhoto(TestCase):
    """Deux sociétés, un calepinage, et un stockage remplacé par un double."""

    def setUp(self):
        self.company = Company.objects.create(nom='Photo Co',
                                              slug='photo-co-52')
        self.autre = Company.objects.create(nom='Voisine Photo',
                                            slug='voisine-photo-52')
        self.role = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = User.objects.create_user(
            username='cal52', password='x', company=self.company,
            role=self.role)
        self.lead = Lead.objects.create(company=self.company, nom='Toit Anfa')
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Toit Anfa')

        self.stocke = mock.patch(
            'apps.ventes.services.stocker_image_toiture').start()
        self.url_presignee = mock.patch(
            'apps.ventes.services.url_image_toiture',
            return_value='https://minio/presigne').start()
        self.addCleanup(mock.patch.stopall)

    def _api(self, user=None):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(user or self.user)}'))
        return api


class ServiceTest(BasePhoto):
    """Le chemin d'écriture : un magasin, une pièce jointe, une date saisie."""

    def test_photo_rangee_dans_le_magasin_ventes(self):
        photo = ajouter_photo_site(self.calepinage, _fichier(),
                                   genre='drone', prise_le=HIER,
                                   user=self.user)
        self.assertEqual(self.stocke.call_count, 1)
        cle = self.stocke.call_args[0][1]
        self.assertTrue(cle.startswith(f'roofs/{self.company.pk}/'), cle)
        self.assertIn(f'calepinage-{self.calepinage.pk}-photo-', cle)
        self.assertTrue(cle.endswith('.png'), cle)
        self.assertEqual(photo.attachment.file_key, cle)

    def test_la_piece_jointe_cible_le_calepinage(self):
        photo = ajouter_photo_site(self.calepinage, _fichier(),
                                   prise_le=HIER, user=self.user)
        piece = photo.attachment
        self.assertEqual(piece.content_type,
                         ContentType.objects.get_for_model(Calepinage))
        self.assertEqual(piece.object_id, self.calepinage.pk)
        self.assertEqual(piece.company, self.company)
        self.assertEqual(piece.filename, 'vol-drone.png')
        self.assertEqual(piece.size, len(PNG))

    def test_la_societe_et_l_auteur_viennent_du_serveur(self):
        photo = ajouter_photo_site(self.calepinage, _fichier(),
                                   prise_le=HIER, user=self.user)
        self.assertEqual(photo.company, self.company)
        self.assertEqual(photo.ajoutee_par, self.user)

    def test_genre_par_defaut_drone(self):
        photo = ajouter_photo_site(self.calepinage, _fichier(),
                                   prise_le=HIER)
        self.assertEqual(photo.genre, PhotoSite.Genre.DRONE)

    def test_genre_oblique_accepte(self):
        photo = ajouter_photo_site(self.calepinage, _fichier(),
                                   genre='oblique', prise_le=HIER)
        self.assertEqual(photo.genre, 'oblique')

    def test_date_texte_acceptee(self):
        photo = ajouter_photo_site(self.calepinage, _fichier(),
                                   prise_le=HIER.isoformat())
        self.assertEqual(photo.prise_le, HIER)

    def test_calage_vide_attend_cal53(self):
        photo = ajouter_photo_site(self.calepinage, _fichier(),
                                   prise_le=HIER)
        self.assertIsNone(photo.calage)

    def test_aucun_statut_ne_bouge(self):
        ajouter_photo_site(self.calepinage, _fichier(), prise_le=HIER)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.statut, Calepinage.Statut.BROUILLON)

    def test_plusieurs_photos_ont_des_cles_distinctes(self):
        ajouter_photo_site(self.calepinage, _fichier(), prise_le=HIER)
        ajouter_photo_site(self.calepinage, _fichier(), prise_le=HIER)
        cles = {p.attachment.file_key for p in PhotoSite.objects.all()}
        self.assertEqual(len(cles), 2)


class RefusTest(BasePhoto):
    """Chaque refus nomme SON champ, et ne laisse rien derrière lui."""

    def _refus(self, champ, **kwargs):
        kwargs.setdefault('fichier', _fichier())
        fichier = kwargs.pop('fichier')
        with self.assertRaises(PhotoRefusee) as capture:
            ajouter_photo_site(self.calepinage, fichier, **kwargs)
        self.assertEqual(capture.exception.champ, champ,
                         str(capture.exception))
        return capture.exception

    def test_date_manquante_refusee(self):
        erreur = self._refus('prise_le')
        self.assertIn('elle est saisie', str(erreur))

    def test_date_illisible_refusee(self):
        self._refus('prise_le', prise_le='hier matin')

    def test_date_future_refusee(self):
        self._refus('prise_le', prise_le=DEMAIN)

    def test_genre_inconnu_refuse(self):
        self._refus('genre', genre='satellite', prise_le=HIER)

    def test_fichier_manquant_refuse(self):
        self._refus('photo', fichier=None, prise_le=HIER)

    def test_fichier_non_image_refuse(self):
        self._refus('photo', fichier=_fichier(PAS_UNE_IMAGE, 'plan.pdf'),
                    prise_le=HIER)

    def test_fichier_vide_refuse(self):
        self._refus('photo', fichier=_fichier(b'', 'vide.png'),
                    prise_le=HIER)

    def test_un_refus_ne_laisse_rien_en_base(self):
        for cas in ({}, {'prise_le': DEMAIN},
                    {'prise_le': HIER, 'genre': 'satellite'}):
            with self.assertRaises(PhotoRefusee):
                ajouter_photo_site(self.calepinage, _fichier(), **cas)
        self.assertEqual(PhotoSite.objects.count(), 0)
        self.assertEqual(Attachment.objects.count(), 0)

    def test_un_refus_de_formulaire_ne_televerse_rien(self):
        """Date et genre sont validés AVANT le téléversement."""
        with self.assertRaises(PhotoRefusee):
            ajouter_photo_site(self.calepinage, _fichier(), prise_le=DEMAIN)
        self.assertEqual(self.stocke.call_count, 0)


class LectureTest(BasePhoto):
    """La relecture : toutes les clés, une URL pré-signée, le bon ordre."""

    def test_liste_vide_rend_une_liste(self):
        self.assertEqual(photos_site(self.calepinage), [])

    def test_clefs_toujours_presentes(self):
        ajouter_photo_site(self.calepinage, _fichier(), prise_le=HIER,
                           legende='Vol du matin', user=self.user)
        ligne = photos_site(self.calepinage)[0]
        self.assertEqual(sorted(ligne), sorted([
            'id', 'genre', 'prise_le', 'legende', 'calage', 'file_key',
            'filename', 'mime', 'size', 'url', 'ajoutee_par', 'created_at']))
        self.assertEqual(
            ligne['url'],
            f'/api/django/calepinage/calepinages/{self.calepinage.pk}'
            f"/photos/{ligne['id']}/fichier/")
        self.assertEqual(ligne['prise_le'], HIER.isoformat())
        self.assertEqual(ligne['legende'], 'Vol du matin')
        self.assertIsNone(ligne['calage'])

    def test_ordre_par_date_de_prise_de_vue(self):
        vieille = HIER - datetime.timedelta(days=30)
        ajouter_photo_site(self.calepinage, _fichier(), prise_le=vieille,
                           legende='ancienne')
        ajouter_photo_site(self.calepinage, _fichier(), prise_le=HIER,
                           legende='récente')
        lignes = photos_site(self.calepinage)
        self.assertEqual([ligne['legende'] for ligne in lignes],
                         ['récente', 'ancienne'])


class EndpointTest(BasePhoto):
    """``calepinages/<pk>/photos/`` — l'objet d'abord, puis le fichier."""

    def setUp(self):
        super().setUp()
        self.url = ('/api/django/calepinage/calepinages/'
                    f'{self.calepinage.pk}/photos/')
        self.api = self._api()

    def test_get_liste_les_photos(self):
        ajouter_photo_site(self.calepinage, _fichier(), prise_le=HIER)
        reponse = self.api.get(self.url)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(len(reponse.data['photos']), 1)

    def test_post_range_la_photo(self):
        reponse = self.api.post(
            self.url,
            {'photo': _fichier(), 'prise_le': HIER.isoformat(),
             'genre': 'drone', 'legende': 'Vol du matin'},
            format='multipart')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(reponse.data['photo']['legende'], 'Vol du matin')
        self.assertEqual(len(reponse.data['photos']), 1)
        self.assertEqual(PhotoSite.objects.count(), 1)

    def test_post_sans_date_refuse_en_nommant_le_champ(self):
        reponse = self.api.post(self.url, {'photo': _fichier()},
                                format='multipart')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('prise_le', reponse.data)
        self.assertEqual(PhotoSite.objects.count(), 0)

    def test_post_date_future_en_conflit_409_les_autres_formes_en_400(self):
        """ERR-ENF11-FUZZ-CALEPINAGE (w4) — la FORME de ``prise_le`` (date
        ``AAAA-MM-JJ``) et le genre (énumération) sont publiés et refusés en
        400 ; une date FUTURE dépend du jour du serveur, le schéma ne peut pas
        la dire : 409. Rien n'est rangé dans aucun des cas."""
        cas = (({'prise_le': DEMAIN.isoformat()}, 409, 'prise_le'),
               ({'prise_le': 'hier matin'}, 400, 'prise_le'),
               ({'prise_le': '2026-1-5'}, 400, 'prise_le'),
               ({'prise_le': HIER.isoformat(), 'genre': 'satellite'}, 400,
                'genre'),
               ({'prise_le': HIER.isoformat(), 'genre': ''}, 400, 'genre'))
        for corps, statut, champ in cas:
            reponse = self.api.post(self.url, {'photo': _fichier(), **corps},
                                    format='multipart')
            self.assertEqual(reponse.status_code, statut, (corps,
                                                           reponse.data))
            self.assertIn(champ, reponse.data)
        self.assertEqual(PhotoSite.objects.count(), 0)

    def test_post_non_image_refuse(self):
        reponse = self.api.post(
            self.url,
            {'photo': _fichier(PAS_UNE_IMAGE, 'plan.pdf'),
             'prise_le': HIER.isoformat()},
            format='multipart')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('photo', reponse.data)

    def test_calepinage_d_une_autre_societe_introuvable(self):
        """L'OBJET D'ABORD : 404, jamais un oracle d'existence."""
        role = Role.objects.create(company=self.autre, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        voisin = User.objects.create_user(username='cal52_voisin',
                                          password='x', company=self.autre,
                                          role=role)
        reponse = self._api(voisin).post(
            self.url, {'photo': _fichier(), 'prise_le': HIER.isoformat()},
            format='multipart')
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(PhotoSite.objects.count(), 0)


class DepotIdempotentTest(BasePhoto):
    """Une photo dont la réponse s'est perdue repart avec SA clé
    (``Idempotency-Key``) : le serveur rend la photo déjà rangée, jamais une
    seconde (contrat ``calepinage_photos.json``, clé ``depot_idempotent``)."""

    def setUp(self):
        super().setUp()
        self.url = ('/api/django/calepinage/calepinages/'
                    f'{self.calepinage.pk}/photos/')
        self.api = self._api()

    def _deposer(self, cle=None, octets=PNG, nom='vol-drone.png', api=None,
                 url=None, legende='Vol du matin'):
        entetes = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return (api or self.api).post(
            url or self.url,
            {'photo': _fichier(octets, nom), 'prise_le': HIER.isoformat(),
             'genre': 'drone', 'legende': legende},
            format='multipart', **entetes)

    def test_reponse_perdue_puis_rejeu_une_seule_photo(self):
        premier = self._deposer('photo-toit-1')
        second = self._deposer('photo-toit-1')
        self.assertEqual(premier.status_code, 201, premier.data)
        self.assertEqual(second.status_code, 201, second.data)
        self.assertEqual(second.data['photo']['id'], premier.data['photo']['id'])
        self.assertEqual(PhotoSite.objects.count(), 1)
        self.assertEqual(Attachment.objects.count(), 1)
        self.assertEqual(self.stocke.call_count, 1)

    def test_meme_cle_autre_fichier_ou_autre_champ_conflit_409(self):
        self.assertEqual(self._deposer('photo-toit-2').status_code, 201)
        autre_contenu = self._deposer('photo-toit-2', octets=PNG + b'\x01')
        self.assertEqual(autre_contenu.status_code, 409, autre_contenu.data)
        autre_legende = self._deposer('photo-toit-2', legende='Autre vue')
        self.assertEqual(autre_legende.status_code, 409, autre_legende.data)
        self.assertEqual(PhotoSite.objects.count(), 1)

    def test_deux_cles_ou_sans_cle_deux_photos(self):
        self._deposer('photo-toit-3')
        self._deposer('photo-toit-4')
        self.assertEqual(PhotoSite.objects.count(), 2)
        self._deposer()
        self._deposer()
        self.assertEqual(PhotoSite.objects.count(), 4)

    def test_un_refus_ne_retient_pas_la_cle(self):
        refus = self._deposer('photo-toit-5', octets=PAS_UNE_IMAGE,
                              nom='plan.pdf')
        self.assertEqual(refus.status_code, 400, refus.data)
        # Corrigé, le même envoi avec la même clé est rangé.
        self.assertEqual(self._deposer('photo-toit-5').status_code, 201)
        self.assertEqual(PhotoSite.objects.count(), 1)

    def test_la_meme_cle_dans_une_autre_societe_range_sa_photo(self):
        role = Role.objects.create(company=self.autre, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        voisin = User.objects.create_user(username='cal52_voisin_cle',
                                          password='x', company=self.autre,
                                          role=role)
        lead = Lead.objects.create(company=self.autre, nom='Toit voisin')
        sien = Calepinage.objects.create(company=self.autre, lead_id=lead.pk,
                                         titre='Toit voisin')
        self.assertEqual(self._deposer('photo-toit-6').status_code, 201)
        reponse = self._deposer(
            'photo-toit-6', api=self._api(voisin),
            url=f'/api/django/calepinage/calepinages/{sien.pk}/photos/')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(PhotoSite.objects.filter(company=self.autre).count(), 1)
        self.assertEqual(PhotoSite.objects.filter(company=self.company).count(), 1)


COINS = [[33.5731, -7.5898], [33.5732, -7.5898],
         [33.5732, -7.5897], [33.5731, -7.5897]]


class CalageServiceTest(BasePhoto):
    """CAL53 — persister/effacer les 4 coins de calage d'une photo."""

    def _photo(self):
        return ajouter_photo_site(self.calepinage, _fichier(), prise_le=HIER)

    def test_pose_les_quatre_coins(self):
        photo = self._photo()
        calage_photo_site(photo, {'coins': COINS})
        photo.refresh_from_db()
        self.assertEqual(photo.calage, {'coins': COINS})

    def test_none_efface_le_calage(self):
        photo = self._photo()
        calage_photo_site(photo, {'coins': COINS})
        calage_photo_site(photo, None)
        photo.refresh_from_db()
        self.assertIsNone(photo.calage)

    def test_moins_de_quatre_coins_refuse(self):
        photo = self._photo()
        with self.assertRaises(PhotoRefusee) as capture:
            calage_photo_site(photo, {'coins': COINS[:3]})
        self.assertEqual(capture.exception.champ, 'calage')

    def test_coordonnee_hors_amplitude_refusee(self):
        photo = self._photo()
        hors_bornes = [[999, -7.5898], *COINS[1:]]
        with self.assertRaises(PhotoRefusee):
            calage_photo_site(photo, {'coins': hors_bornes})

    def test_coin_non_pair_refuse(self):
        photo = self._photo()
        with self.assertRaises(PhotoRefusee):
            calage_photo_site(photo, {'coins': [[1], *COINS[1:]]})


class CalageEndpointTest(BasePhoto):
    """``calepinages/<pk>/photos/<id>/calage/`` — l'objet ET la photo d'abord."""

    def setUp(self):
        super().setUp()
        self.api = self._api()
        self.photo = ajouter_photo_site(self.calepinage, _fichier(),
                                        prise_le=HIER)
        self.url = ('/api/django/calepinage/calepinages/'
                    f'{self.calepinage.pk}/photos/{self.photo.pk}/calage/')

    def test_patch_pose_le_calage_et_le_relit(self):
        reponse = self.api.patch(self.url, {'calage': {'coins': COINS}},
                                 format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['photo']['calage'], {'coins': COINS})
        self.photo.refresh_from_db()
        self.assertEqual(self.photo.calage, {'coins': COINS})

    def test_corps_formulaire_refuse_415_json_seul(self):
        """ENF48 — api-fuzz : ``calage=coins`` (formulaire) ne peut pas porter
        l'objet publié ; la route ne lit plus que du JSON (415), rien d'écrit."""
        reponse = self.api.patch(self.url, 'calage=coins',
                                 content_type='application/x-www-form-urlencoded')
        self.assertEqual(reponse.status_code, 415)
        self.photo.refresh_from_db()
        self.assertIsNone(self.photo.calage)

    def test_patch_calage_null_efface(self):
        calage_photo_site(self.photo, {'coins': COINS})
        reponse = self.api.patch(self.url, {'calage': None}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertIsNone(reponse.data['photo']['calage'])

    def test_patch_forme_invalide_400_nomme_le_champ(self):
        reponse = self.api.patch(self.url, {'calage': {'coins': COINS[:2]}},
                                 format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('calage', reponse.data)

    def test_photo_d_un_autre_calepinage_introuvable(self):
        autre_calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Autre toit')
        url = ('/api/django/calepinage/calepinages/'
               f'{autre_calepinage.pk}/photos/{self.photo.pk}/calage/')
        reponse = self.api.patch(url, {'calage': {'coins': COINS}},
                                 format='json')
        self.assertEqual(reponse.status_code, 404)

    def test_calepinage_d_une_autre_societe_introuvable(self):
        role = Role.objects.create(company=self.autre, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        voisin = User.objects.create_user(username='cal53_voisin',
                                          password='x', company=self.autre,
                                          role=role)
        reponse = self._api(voisin).patch(
            self.url, {'calage': {'coins': COINS}}, format='json')
        self.assertEqual(reponse.status_code, 404)


class ListeDesDoublesTest(BasePhoto):
    """La commande de lecture des photos et relevés rangés en double : elle MONTRE, elle ne retire rien."""

    def _photo(self, minutes, genre='drone', octets=PNG, calepinage=None):
        photo = ajouter_photo_site(calepinage or self.calepinage, _fichier(octets), genre=genre,
                                   prise_le=HIER, user=self.user)
        PhotoSite.objects.filter(pk=photo.pk).update(created_at=self.t0 + datetime.timedelta(minutes=minutes))
        return photo.pk

    def _releve(self, minutes, notes='Toit sud'):
        releve = ReleveTerrain.objects.create(
            company=self.company, calepinage=self.calepinage, releve_le=HIER, notes=notes,
            chaines=[{'nom': 'Longueur', 'cotes': [{'nom': 'Longueur', 'valeur': 12.4}]}])
        ReleveTerrain.objects.filter(pk=releve.pk).update(created_at=self.t0 + datetime.timedelta(minutes=minutes))
        return releve.pk

    def _lister(self, company=None):
        sortie = io.StringIO()
        call_command('lister_photos_releves_en_double', '--company-id', str((company or self.company).pk),
                     stdout=sortie)
        lignes = sortie.getvalue().strip().splitlines()
        return list(csv.DictReader(lignes[:-1])), lignes[-1]

    def setUp(self):
        super().setUp()
        self.t0 = timezone.now() - datetime.timedelta(days=2)

    def test_photos_et_releves_en_double_listes_sans_rien_ecrire(self):
        premiere = self._photo(0)
        double = self._photo(5)  # même genre, même taille, 5 minutes après : renvoi du téléphone
        self._photo(50)  # 45 minutes après la précédente : une autre prise
        self._photo(6, genre='sol')  # autre genre
        self._photo(7, octets=PNG + b'\x00')  # autre taille
        r1 = self._releve(0)
        r2 = self._releve(10)
        self._releve(12, notes='Toit nord')  # contenu différent
        avant = (PhotoSite.objects.count(), Attachment.objects.count(), ReleveTerrain.objects.count())

        lignes, total = self._lister()

        self.assertEqual([(li['sorte'], li['premier_id'], li['double_id']) for li in lignes],
                         [('photo', str(premiere), str(double)), ('releve', str(r1), str(r2))])
        self.assertEqual(lignes[0]['calepinage'], str(self.calepinage.pk))
        self.assertEqual(lignes[0]['taille_octets'], str(len(PNG)))
        self.assertEqual(lignes[0]['ecart_secondes'], '300')
        self.assertEqual(lignes[1]['ecart_secondes'], '600')
        self.assertEqual(total, 'total : 1 photo(s) en double, 1 relevé(s) en double, 1 calepinage(s) touché(s)')
        self.assertEqual(avant, (PhotoSite.objects.count(), Attachment.objects.count(),
                                 ReleveTerrain.objects.count()))

    def test_une_autre_societe_ne_voit_rien_et_la_sortie_ne_porte_aucun_nom(self):
        self._photo(0)
        self._photo(1)
        lignes, total = self._lister(company=self.autre)
        self.assertEqual(lignes, [])
        self.assertEqual(total, 'total : 0 photo(s) en double, 0 relevé(s) en double, 0 calepinage(s) touché(s)')
        sortie = io.StringIO()
        call_command('lister_photos_releves_en_double', '--company-id', str(self.company.pk), stdout=sortie)
        self.assertNotIn('Toit Anfa', sortie.getvalue())

    def test_la_societe_est_obligatoire(self):
        with self.assertRaises(CommandError):
            call_command('lister_photos_releves_en_double', stdout=io.StringIO())
