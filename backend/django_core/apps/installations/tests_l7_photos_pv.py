"""D-CHL5-96 — une photo de réserve ou de livraison portée par un PV signé ne
se retire plus par l'équipe ; le Directeur la retire par passe-outre, vers la
corbeille, avec une ligne au journal.

Nouveau fichier car : règle neuve du lot 7, un module par décision du fondateur.

Run :
    python manage.py test apps.installations.tests_l7_photos_pv -v2
"""
import itertools
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.audit.models import AuditLog
from apps.crm.models import Client
from apps.documents.models import ActeContractuel
from apps.installations.models import (
    Installation, Intervention, Livraison, PieceChantierRetiree,
    PreuveLivraison, Reserve)
from apps.installations.photos_pv import (
    EFFET_RETRAIT, MESSAGE_LIVRAISON, MESSAGE_RESERVE, photos_figees)
from apps.records.models import Attachment
from apps.roles.models import Role
from authentication.models import Company

BASE = '/api/django/installations'
PIECES = '/api/django/records/attachments/'
ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
_seq = itertools.count(1)


class PhotosPvTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='CHL596', slug='chl596-co')
        call_command('init_roles', verbosity=0)
        self.directeur = self._compte('Directeur')
        self.bureau = self._compte('Responsable')
        self.tech = self._compte('Technicien')
        # Administrateur au rôle fin sans le passe-outre : il a le droit de
        # retirer une pièce, pas celui de franchir le gel.
        role = Role.objects.get(company=self.company, nom='Directeur')
        self.admin = self._compte(None, role=Role.objects.create(
            company=self.company, nom='Administrateur sans passe-outre',
            permissions=[p for p in role.permissions if p != 'passe_outre_directeur']))
        client = Client.objects.create(
            company=self.company, nom='Bennani', email='chl596@example.invalid')
        self.chantier = Installation.objects.create(
            company=self.company, reference='CHT-CHL596', client=client,
            created_by=self.directeur, technicien_responsable=self.tech)
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.chantier,
            technicien=self.tech, created_by=self.bureau)
        for cible in ('apps.records.views.delete_attachment',
                      'apps.records.storage.delete_attachment'):
            patch = mock.patch(cible)
            setattr(self, 'efface_' + cible.split('.')[2], patch.start())
            self.addCleanup(patch.stop)

    def _compte(self, nom, role=None, company=None):
        company = company or self.company
        return get_user_model().objects.create_user(
            username=f'chl596-{next(_seq)}', password='x', company=company,
            role=role or Role.objects.get(company=company, nom=nom))

    def _api(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _photo(self, porteur, nom='toit.jpg', phase='avant'):
        return Attachment.objects.create(
            company=self.company, object_id=porteur.pk, filename=nom,
            content_type=ContentType.objects.get_for_model(porteur),
            file_key=f'k/chl596-{next(_seq)}', mime='image/jpeg', phase=phase,
            uploaded_by=self.bureau)

    def _reserve(self, photo, **champs):
        champs = {'installation': self.chantier, **champs}
        return Reserve.objects.create(
            company=self.company, description='Rail rayé', photo=photo, **champs)

    def _signer(self, le=None):
        Installation.objects.filter(pk=self.chantier.pk).update(
            signe_le=le or timezone.now())

    def _retirer(self, user, piece, **entete):
        return self._api(user).delete(f'{PIECES}{piece.pk}/', **entete)

    def _supprimer(self, user, piece, corps=None, **entete):
        return self._api(user).post(
            f'{BASE}/interventions/{self.iv.pk}/supprimer-photo/',
            {'photo': piece.pk, **(corps or {})}, format='json', **entete)

    def _refus(self, r):
        """Le statut et le corps, sans l'enveloppe technique commune."""
        return r.status_code, {k: str(v) for k, v in (r.data or {}).items() if k != 'error'}

    def _journal(self):
        return AuditLog.objects.filter(detail__startswith='Passe-outre du directeur')

    def _intacte(self, piece):
        self.assertTrue(Attachment.objects.filter(pk=piece.pk).exists())
        self.assertFalse(PieceChantierRetiree.objects.filter(attachment=piece).exists())
        self.assertFalse(self._journal().exists())

    # ── La règle ────────────────────────────────────────────────────────────
    def test_seule_la_photo_que_le_pv_signe_porte_est_figee(self):
        portee, levee, tardive, libre = (self._photo(self.chantier) for _ in range(4))
        self._reserve(portee)
        self._reserve(levee, resolue_le=timezone.now() - timedelta(hours=1), statut='levee')
        self.assertEqual(photos_figees([portee, levee, libre]), {})  # PV pas signé
        self._signer()
        apres = self._reserve(tardive)
        Reserve.objects.filter(pk=apres.pk).update(
            date_creation=timezone.now() + timedelta(hours=1))
        with self.assertNumQueries(3):
            figees = photos_figees([portee, levee, tardive, libre])
        self.assertEqual({pk: f.raison for pk, f in figees.items()},
                         {portee.pk: MESSAGE_RESERVE})

    def test_l_acte_signe_du_dossier_vaut_signature(self):
        photo = self._photo(self.iv)
        self._reserve(photo, installation=None, intervention=self.iv)
        acte = ActeContractuel.objects.create(
            company=self.company, chantier=self.chantier, type='pv_reception',
            statut='emis')
        self.assertEqual(photos_figees([photo]), {})
        ActeContractuel.objects.filter(pk=acte.pk).update(
            statut='signe', signe_le=timezone.now())
        self.assertIn(photo.pk, photos_figees([photo]))

    # ── La fiche du chantier ────────────────────────────────────────────────
    def test_reserve_l_equipe_refusee_le_directeur_passe_outre(self):
        photo = self._photo(self.chantier)
        reserve = self._reserve(photo)
        self._signer()
        r = self._retirer(self.admin, photo, **ENTETE)
        self.assertEqual(self._refus(r), (409, {'detail': MESSAGE_RESERVE}))
        for user in (self.bureau, self.tech):  # le droit de retirer d'abord
            self.assertEqual(self._retirer(user, photo, **ENTETE).status_code, 403)
        r = self._retirer(self.directeur, photo)
        self.assertEqual(self._refus(r), (409, {
            'detail': MESSAGE_RESERVE, 'passe_outre': 'directeur',
            'passe_outre_effet': EFFET_RETRAIT}))
        self._intacte(photo)
        r = self._retirer(self.directeur, photo, **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertTrue(Attachment.objects.filter(pk=photo.pk).exists())
        self.efface_views.assert_not_called()
        marque = PieceChantierRetiree.objects.get(attachment=photo)
        self.assertEqual(marque.installation_id, self.chantier.pk)
        reserve.refresh_from_db()
        self.assertIsNone(reserve.photo_id)
        ligne = self._journal().get()
        self.assertEqual(ligne.user, self.directeur)
        self.assertIn('CHT-CHL596 : toit.jpg', ligne.detail)

    def test_photo_libre_se_retire_sans_passe_outre(self):
        photo = self._photo(self.chantier)
        self._reserve(self._photo(self.chantier))
        self._signer()
        self.assertEqual(self._retirer(self.admin, photo).status_code, 204)
        self.assertFalse(self._journal().exists())

    def test_supprimer_releve_suit_la_meme_regle(self):
        photo = self._photo(self.chantier, phase='releve')
        self._reserve(photo)
        self._signer()
        url = f'{BASE}/chantiers/{self.chantier.pk}/supprimer-releve/'
        corps = {'releve': photo.pk}
        r = self._api(self.bureau).post(url, corps, format='json', **ENTETE)
        self.assertEqual(self._refus(r), (409, {'detail': MESSAGE_RESERVE}))
        self._intacte(photo)
        r = self._api(self.directeur).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertTrue(PieceChantierRetiree.objects.filter(attachment=photo).exists())

    def test_le_pv_non_fige_arrete_aussi_le_directeur(self):
        photo = self._photo(self.chantier)
        self._reserve(photo)
        self._signer()
        with mock.patch('apps.documents.builders.pv_signe_est_fige', return_value=False):
            r = self._retirer(self.directeur, photo, **ENTETE)
        self.assertEqual(r.status_code, 409)
        self.assertNotIn('passe_outre', r.data)
        self._intacte(photo)

    def test_autre_societe_introuvable(self):
        photo = self._photo(self.chantier)
        self._reserve(photo)
        self._signer()
        autre = Company.objects.create(nom='Autre', slug='chl596-autre')
        call_command('init_roles', verbosity=0)
        etranger = self._compte('Directeur', company=autre)
        self.assertEqual(self._retirer(etranger, photo, **ENTETE).status_code, 404)
        self.assertEqual(self._supprimer(etranger, photo, **ENTETE).status_code, 404)
        self._intacte(photo)

    # ── La photo d'une intervention ─────────────────────────────────────────
    def _servie(self, user, piece):
        r = self._api(user).get(f'{BASE}/interventions/{self.iv.pk}/photos/')
        self.assertEqual(r.status_code, 200, r.data)
        return next((p for p in r.data['sans_creneau'] if p['id'] == piece.pk), None)

    def test_intervention_corbeille_et_bouton_disent_la_meme_chose(self):
        photo, libre = self._photo(self.iv), self._photo(self.iv, 'sol.jpg')
        self._reserve(photo, installation=None, intervention=self.iv)
        self._signer()
        for user, permis in ((self.tech, False), (self.bureau, False), (self.directeur, True)):
            servie = self._servie(user, photo)
            self.assertEqual((servie['peut_supprimer'], servie['photo_figee']),
                             (permis, MESSAGE_RESERVE), user)
            autre = self._servie(user, libre)
            self.assertEqual((autre['peut_supprimer'], autre['photo_figee']), (True, None))
            r = self._supprimer(user, photo)
            self.assertEqual((r.status_code, r.data['detail'], 'passe_outre' in r.data),
                             (409, MESSAGE_RESERVE, permis))
        self.assertEqual(self._supprimer(self.tech, photo, **ENTETE).status_code, 409)
        self._intacte(photo)
        r = self._supprimer(self.directeur, photo, **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        # À la corbeille, pas détruite ; la galerie ne la montre plus.
        self.efface_storage.assert_not_called()
        self.assertTrue(Attachment.objects.filter(pk=photo.pk).exists())
        self.assertEqual(PieceChantierRetiree.objects.get(attachment=photo).installation_id,
                         self.chantier.pk)
        self.assertIsNone(self._servie(self.directeur, photo))
        self.assertEqual(self._journal().count(), 1)
        # Une photo libre s'efface comme hier.
        self.assertEqual(self._supprimer(self.tech, libre).status_code, 204)
        self.efface_storage.assert_called_once()

    def test_intervention_terminee_l_equipe_lit_le_vrai_refus_d_abord(self):
        photo = self._photo(self.iv)
        self._reserve(photo)
        self._signer()
        Intervention.objects.filter(pk=self.iv.pk).update(statut='terminee')
        r = self._supprimer(self.bureau, photo)
        self.assertEqual(self._refus(r), (409, {'detail': MESSAGE_RESERVE}))
        r = self._supprimer(self.directeur, photo)
        self.assertIn('motif', r.data['detail'])
        r = self._supprimer(self.directeur, photo, {'motif': 'doublon'}, **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))

    # ── Remplacer, c'est retirer ────────────────────────────────────────────
    def test_remplacer_la_photo_d_une_reserve_du_pv_signe(self):
        photo, nouvelle = self._photo(self.chantier), self._photo(self.chantier, 'n.jpg')
        reserve = self._reserve(photo)
        sans_photo = self._reserve(None)
        self._signer()

        def joindre(user, cible, **entete):
            return self._api(user).post(
                f'{BASE}/chantiers/{self.chantier.pk}/reserves/{cible.pk}/photo/',
                {'photo': nouvelle.pk}, format='json', **entete)
        r = joindre(self.tech, reserve, **ENTETE)
        self.assertEqual(self._refus(r), (409, {'detail': MESSAGE_RESERVE}))
        reserve.refresh_from_db()
        self.assertEqual(reserve.photo_id, photo.pk)
        self.assertEqual(joindre(self.tech, sans_photo).status_code, 200)
        self.assertEqual(joindre(self.directeur, reserve, **ENTETE).status_code, 200)
        reserve.refresh_from_db()
        self.assertEqual(reserve.photo_id, nouvelle.pk)
        self.assertEqual(self._journal().count(), 1)

    # ── La preuve de livraison ──────────────────────────────────────────────
    def test_photo_d_une_livraison_signee(self):
        photo, nouvelle = self._photo(self.chantier), self._photo(self.chantier, 'n.jpg')
        livraison = Livraison.objects.create(
            company=self.company, installation=self.chantier, reference='LIV-CHL596')
        preuve = PreuveLivraison.objects.create(
            company=self.company, livraison=livraison, photo=photo,
            horodatage=timezone.now())
        self.assertEqual(photos_figees([photo]), {})  # rien de signé encore
        PreuveLivraison.objects.filter(pk=preuve.pk).update(signataire_nom='M. Bennani')
        r = self._retirer(self.admin, photo, **ENTETE)
        self.assertEqual(self._refus(r), (409, {'detail': MESSAGE_LIVRAISON}))
        url = f'{BASE}/preuves-livraison/{preuve.pk}/'
        for corps in ({'photo': nouvelle.pk}, {'photo': None}):
            r = self._api(self.bureau).patch(url, corps, format='json', **ENTETE)
            self.assertEqual(self._refus(r), (409, {'detail': MESSAGE_LIVRAISON}))
        self.assertEqual(self._api(self.bureau).patch(
            url, {'note': 'Quai nord'}, format='json').status_code, 200)
        self._intacte(photo)
        self.assertEqual(self._retirer(self.directeur, photo, **ENTETE).status_code, 204)
        preuve.refresh_from_db()
        self.assertIsNone(preuve.photo_id)
        self.assertEqual(preuve.signataire_nom, 'M. Bennani')
        self.assertEqual(self._journal().count(), 1)
