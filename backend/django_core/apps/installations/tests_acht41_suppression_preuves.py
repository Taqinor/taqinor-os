"""ACHT41 (C-ACHT-040) — chaque suppression de pièce de preuve d'une
intervention (photo, série, mémo, ligne de consommation) est tracée au
chatter et refusée (409) sans `motif` sur une intervention terminée/validée.

Rejoue CINT-15 : `supprimer-photo` sur une validée -> 204, objet stocké
supprimé, 0 ligne d'historique.

Seule la suppression de l'objet stocké (MinIO) est remplacée par un faux :
frontière externe.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht41_suppression_preuves"
"""
import itertools
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm.models import Client, Lead
from apps.installations.models import (
    ChantierChecklistItem, ComponentSerial, ConsommationLigne, Installation,
    Intervention, InterventionActivity, MaterielConsommation, PhotoChecklistMeta,
    PieceChantierRetiree, Reserve, VoiceMemo,
)
from apps.installations.pieces_retirees import retirer
from apps.installations.selectors import chantier_photos
from apps.installations.services import create_installation_from_devis
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.ventes.models import Devis

User = get_user_model()
BASE = '/api/django/installations/interventions'
_seq = itertools.count(1)
PIECES = '/api/django/records/attachments/'
CORBEILLE = '/api/django/trash/corbeille/'
CHANTIERS = '/api/django/installations/chantiers/'
MSG = 'Intervention terminée : indiquez le motif de la suppression'


class SuppressionPreuvesTests(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-acht41', defaults={'nom': 'Co ACHT41'})
        self.user = User.objects.create_user(
            username='resp-acht41', password='x', company=self.company,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        inst = Installation.objects.create(
            company=self.company, reference='CH-ACHT41')
        self.validee = self._iv(inst, Intervention.Statut.VALIDEE)
        self.en_cours = self._iv(inst, Intervention.Statut.SUR_SITE)
        patch = mock.patch('apps.records.storage.delete_attachment')
        self.delete_mock = patch.start()
        self.addCleanup(patch.stop)

    def _iv(self, inst, statut):
        return Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='pose', created_by=self.user,
            technicien=self.user, statut=statut)

    def _photo(self, iv):
        ct = ContentType.objects.get_for_model(Intervention)
        return Attachment.objects.create(
            company=self.company, content_type=ct, object_id=iv.id,
            file_key=f'k/{iv.id}', filename='slot:facade|p.png',
            uploaded_by=self.user)

    def _historique(self, iv):
        return list(InterventionActivity.objects.filter(
            intervention=iv, kind='note').values_list('body', flat=True))

    def test_photo_validee_sans_motif_refusee(self):
        photo = self._photo(self.validee)
        r = self.api.post(f'{BASE}/{self.validee.id}/supprimer-photo/',
                          {'photo': photo.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(MSG, str(r.data))
        self.assertTrue(Attachment.objects.filter(pk=photo.pk).exists())
        self.assertFalse(self.delete_mock.called)

    def test_photo_supprimee_tracee(self):
        photo = self._photo(self.validee)
        r = self.api.post(f'{BASE}/{self.validee.id}/supprimer-photo/',
                          {'photo': photo.id, 'motif': 'photo floue'},
                          format='json')
        self.assertEqual(r.status_code, 204)
        self.assertFalse(Attachment.objects.filter(pk=photo.pk).exists())
        lignes = self._historique(self.validee)
        self.assertTrue(any(
            'Photo supprimée — facade' in b
            and 'motif : photo floue' in b and 'resp-acht41' in b
            for b in lignes), lignes)
        # En cours : pas de motif exigé, mais tracé.
        photo2 = self._photo(self.en_cours)
        r = self.api.post(f'{BASE}/{self.en_cours.id}/supprimer-photo/',
                          {'photo': photo2.id}, format='json')
        self.assertEqual(r.status_code, 204)
        self.assertTrue(any('Photo supprimée' in b
                            for b in self._historique(self.en_cours)))

    def test_serial_memo_ligne_tracees(self):
        serial = ComponentSerial.objects.create(
            company=self.company, intervention=self.validee,
            numero_serie='SN-41', created_by=self.user)
        memo = VoiceMemo.objects.create(
            company=self.company, intervention=self.validee,
            created_by=self.user)
        cons = MaterielConsommation.objects.create(
            company=self.company, intervention=self.validee)
        ligne = ConsommationLigne.objects.create(
            company=self.company, consommation=cons, designation='Vis',
            quantite_utilisee=Decimal('3'), hors_nomenclature=True)
        # Sans motif : 409 (série et mémo ; la ligne est d'abord refusée en 400
        # par la garde de réconciliation si elle est validée).
        r = self.api.post(f'{BASE}/{self.validee.id}/supprimer-serial/',
                          {'serial': serial.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        r = self.api.post(f'{BASE}/{self.validee.id}/supprimer-memo/',
                          {'memo': memo.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        r = self.api.post(
            f'{BASE}/{self.validee.id}/supprimer-ligne-consommation/',
            {'ligne': ligne.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        # Avec motif : 204 + trace.
        for url, corps in (
                ('supprimer-serial', {'serial': serial.id}),
                ('supprimer-memo', {'memo': memo.id}),
                ('supprimer-ligne-consommation', {'ligne': ligne.id})):
            corps['motif'] = 'erreur de saisie'
            r = self.api.post(f'{BASE}/{self.validee.id}/{url}/', corps,
                              format='json')
            self.assertEqual(r.status_code, 204, (url, r.data))
        lignes = ' | '.join(self._historique(self.validee))
        for attendu in ('N° de série SN-41 supprimé', 'Mémo vocal supprimé',
                        'Ligne de consommation Vis supprimée'):
            self.assertIn(attendu, lignes)


class CleLibereeParLaLigneTests(TestCase):
    """ADOC200 (C-ADOC-VER4-010) — la photo supprimée libère sa clé
    (``liberee_par``) : son binaire part ; une photo importée en créatif
    garde le sien. Seul le client MinIO est simulé (frontière externe) :
    ``delete_attachment`` est RÉEL ici."""

    _iv = SuppressionPreuvesTests._iv
    _photo = SuppressionPreuvesTests._photo

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-adoc200', defaults={'nom': 'Co ADOC200'})
        self.user = User.objects.create_user(
            username='resp-adoc200', password='x', company=self.company,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        inst = Installation.objects.create(
            company=self.company, reference='CH-ADOC200')
        self.validee = self._iv(inst, Intervention.Statut.VALIDEE)
        self.en_cours = self._iv(inst, Intervention.Statut.SUR_SITE)

    def test_photo_importee_en_creatif_conservee(self):
        from apps.adsengine.models import CreativeAsset
        p, q = self._photo(self.en_cours), self._photo(self.validee)
        Attachment.objects.filter(pk=q.pk).update(file_key='k/creatif')
        CreativeAsset.objects.create(
            company=self.company, asset_type='static', file_key='k/creatif')
        client = mock.MagicMock()
        with mock.patch('apps.records.storage.get_minio_client',
                        return_value=client):
            for iv, photo in ((self.en_cours, p), (self.validee, q)):
                r = self.api.post(
                    f'{BASE}/{iv.id}/supprimer-photo/',
                    {'photo': photo.id, 'motif': 'doublon'}, format='json')
                self.assertEqual(r.status_code, 204, r.data)
        self.assertFalse(Attachment.objects.filter(
            pk__in=(p.pk, q.pk)).exists())
        self.assertEqual(
            [c.kwargs['Key'] for c in client.delete_object.call_args_list],
            [p.file_key])
        self.assertTrue(CreativeAsset.objects.filter(
            file_key='k/creatif').exists())

    def test_photo_checklist_supprimee_decoche_et_trace(self):
        """ACSV18 (C-ACSV-023) — supprimer l'unique photo d'une étape à photo
        obligatoire cochée la décoche (gate photos la redemande) et le note au
        chatter ; avec une seconde photo restante : cochée, note seule.
        ROUGE AVANT : `fait` vrai, 0 note."""
        from django.utils import timezone

        from apps.installations.models import (
            ChantierChecklistItem, InstallationActivity, PhotoChecklistMeta,
        )
        from apps.installations.services import raison_refus_cocher_etape
        admin = User.objects.create_user(
            username='admin-acsv18', password='x', company=self.company,
            role_legacy='admin')
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(admin)}')
        inst = Installation.objects.create(company=self.company, reference='CH-ACSV18')
        item = ChantierChecklistItem.objects.create(
            company=self.company, installation=inst, cle='tableau',
            libelle='Photo du tableau', photo_obligatoire=True, fait=True,
            fait_par=self.user, fait_le=timezone.now())
        ct = ContentType.objects.get_for_model(Installation)

        def photo(n):
            att = Attachment.objects.create(
                company=self.company, content_type=ct, object_id=inst.id,
                file_key=f'k/acsv18-{n}', filename=f'tableau-{n}.png',
                uploaded_by=self.user)
            PhotoChecklistMeta.objects.create(
                company=self.company, attachment=att, checklist_item=item)
            return att

        def notes():
            return list(InstallationActivity.objects.filter(
                installation=inst, body__startswith="Photo de l'étape").values_list('body', flat=True))

        p1, p2 = photo(1), photo(2)
        with mock.patch('apps.records.views.delete_attachment'):
            r = api.delete(f'/api/django/records/attachments/{p1.id}/')
            self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
            item.refresh_from_db()
            self.assertTrue(item.fait)
            self.assertEqual(notes(), ["Photo de l'étape « Photo du tableau » retirée."])
            r = api.delete(f'/api/django/records/attachments/{p2.id}/')
            self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        item.refresh_from_db()
        self.assertFalse(item.fait)
        self.assertIsNone(item.fait_par)
        self.assertIsNone(item.fait_le)
        self.assertIn("Photo de l'étape « Photo du tableau » retirée — étape décochée "
                      '(aucune photo restante).', notes())
        self.assertIsNotNone(raison_refus_cocher_etape(item, True))


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class PhotoRetireeDuChantierTests(TestCase):
    """Lot 5, D2 — retirer une photo de la fiche d'un chantier ne détruit rien.

    ROUGE AVANT : DELETE détruisait la pièce et son fichier stocké, rien
    n'était à la corbeille, et le fil perdait « 1 photo ajoutée ». Seul
    l'effacement de l'objet stocké est un faux : il n'est jamais demandé."""

    def setUp(self):
        self.company = Company.objects.create(
            nom='Co pièces retirées', slug=f'co-pieces-retirees-{next(_seq)}')
        call_command('init_roles', verbosity=0)
        self.directeur = self._compte('Directeur')
        self.responsable = self._compte('Commercial responsable')
        self.inst = self._chantier()
        patch = mock.patch('apps.records.views.delete_attachment')
        self.effacement = patch.start()
        self.addCleanup(patch.stop)

    def _compte(self, role):
        return User.objects.create_user(
            username=f'piece-retiree-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=role))

    def _chantier(self):
        n = next(_seq)
        client = Client.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef',
            email=f'piece-retiree-{n}@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef', stage='SIGNED')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-PR-{n}', client=client, lead=lead,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'), created_by=self.directeur)
        return create_installation_from_devis(devis, self.directeur, self.company)[0]

    def _piece(self, nom='toit.jpg', mime='image/jpeg'):
        return Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(self.inst),
            object_id=self.inst.id, file_key=f'k/piece-{next(_seq)}', filename=nom,
            mime=mime, phase='avant', uploaded_by=self.directeur)

    def _retirer(self, piece, user=None):
        return _api(user or self.directeur).delete(f'{PIECES}{piece.id}/')

    def _fil(self):
        r = _api(self.directeur).get(f'{CHANTIERS}{self.inst.id}/fil/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def _corbeille(self, user=None):
        r = _api(user or self.directeur).get(CORBEILLE)
        self.assertEqual(r.status_code, 200, r.data)
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        return [e for e in lignes if e['modele'] == 'installations.piecechantierretiree']

    def _ids_servis(self):
        r = _api(self.directeur).get(
            PIECES, {'model': 'installations.installation', 'id': self.inst.id})
        self.assertEqual(r.status_code, 200, r.data)
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        return {p['id'] for p in lignes}

    def test_retirer_garde_la_piece_son_fichier_et_dit_qui_et_quand(self):
        photo, reste = self._piece(), self._piece('facade.jpg')
        r = self._retirer(photo)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertTrue(Attachment.objects.filter(pk=photo.pk, file_key=photo.file_key).exists())
        self.effacement.assert_not_called()
        marque = PieceChantierRetiree.objects.get(attachment=photo)
        self.assertEqual(
            (marque.company_id, marque.installation_id, marque.retiree_par_id, marque.restauree_le),
            (self.company.id, self.inst.id, self.directeur.id, None))
        # La fiche ne la montre plus, ni sa liste, ni son fichier, ni son compte.
        self.assertEqual(self._ids_servis(), {reste.id})
        self.assertEqual(
            _api(self.directeur).get(f'{PIECES}{photo.id}/download/').status_code, 404)
        self.assertEqual(
            list(chantier_photos(self.company, self.inst.id).values_list('pk', flat=True)),
            [reste.pk])
        # Un second retrait ne trouve plus rien et n'écrit rien.
        self.assertEqual(self._retirer(photo).status_code, 404)
        self.assertEqual(PieceChantierRetiree.objects.filter(attachment=photo).count(), 1)

    def test_le_fil_garde_l_ajout_et_gagne_le_retrait(self):
        photo, reste = self._piece(), self._piece('facade.jpg')
        self.assertEqual(self._retirer(photo).status_code, 204)
        fil = self._fil()
        ajout = next(e for e in fil['entrees'] if e['genre'] == 'photo')
        self.assertEqual((ajout['titre'], ajout['detail']),
                         ('2 photos ajoutées', 'dont 1 retirée depuis'))
        self.assertEqual([v['id'] for v in ajout['vignettes']], [reste.id])
        self.assertEqual(fil['compteurs']['photos'], 1)
        retrait = next(e for e in fil['entrees'] if e['titre'] == 'Photo retirée du chantier : toit.jpg')
        self.assertTrue(retrait['auteur'])
        self.assertTrue(retrait['date_heure'])
        # La dernière partie, l'ajout reste dit.
        self.assertEqual(self._retirer(reste).status_code, 204)
        ajout = next(e for e in self._fil()['entrees'] if e['genre'] == 'photo')
        self.assertEqual((ajout['titre'], ajout['detail'], ajout['vignettes']),
                         ('2 photos ajoutées', 'retirées depuis', []))

    def test_la_corbeille_la_rend_a_la_fiche(self):
        photo = self._piece()
        self._retirer(photo)
        entree, = self._corbeille()
        self.assertEqual(entree['type_libelle'], 'Photo de chantier')
        self.assertEqual(entree['libelle_snapshot'], f'toit.jpg · {self.inst.reference}')
        r = _api(self.directeur).post(f"{CORBEILLE}{entree['id']}/restaurer/", {}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.assertEqual(self._ids_servis(), {photo.id})
        self.assertIsNotNone(PieceChantierRetiree.objects.get(attachment=photo).restauree_le)
        fil = self._fil()
        ajout = next(e for e in fil['entrees'] if e['genre'] == 'photo')
        self.assertEqual((ajout['titre'], ajout['detail']), ('1 photo ajoutée', None))
        titres = [e['titre'] for e in fil['entrees']]
        self.assertIn('Photo retirée du chantier : toit.jpg', titres)
        self.assertIn('Photo restaurée depuis la corbeille : toit.jpg', titres)
        # Retirée de nouveau : une nouvelle marque, une nouvelle entrée.
        self.assertEqual(self._retirer(photo).status_code, 204)
        self.assertEqual(PieceChantierRetiree.objects.filter(attachment=photo).count(), 2)

    def test_etape_et_reserve_sont_detachees_puis_rendues(self):
        photo = self._piece()
        etape = ChantierChecklistItem.objects.create(
            company=self.company, installation=self.inst, cle='tableau-d2',
            libelle='Photo du tableau', photo_obligatoire=True, fait=True,
            fait_par=self.directeur, fait_le=timezone.now())
        PhotoChecklistMeta.objects.create(
            company=self.company, attachment=photo, checklist_item=etape)
        reserve = Reserve.objects.create(
            company=self.company, installation=self.inst, description='Joint à reprendre',
            photo=photo)
        self.assertEqual(self._retirer(photo).status_code, 204)
        etape.refresh_from_db()
        reserve.refresh_from_db()
        self.assertFalse(etape.fait)
        self.assertFalse(etape.photos.exists())
        self.assertIsNone(reserve.photo_id)
        entree, = self._corbeille()
        _api(self.directeur).post(f"{CORBEILLE}{entree['id']}/restaurer/", {}, format='json')
        etape.refresh_from_db()
        reserve.refresh_from_db()
        self.assertEqual([m.attachment_id for m in etape.photos.all()], [photo.id])
        self.assertEqual(reserve.photo_id, photo.id)
        self.assertFalse(etape.fait, 'cocher une étape reste un geste')

    def test_un_montant_du_nom_n_entre_ni_au_fil_ni_a_la_corbeille(self):
        self._retirer(self._piece('devis_45000_DH.pdf', 'application/pdf'))
        entree, = self._corbeille()
        self.assertEqual(entree['type_libelle'], 'Fichier de chantier')
        textes = [entree['libelle_snapshot'], *(
            self.inst.activites.filter(body__startswith='Fichier retiré').values_list('body', flat=True))]
        self.assertEqual(len(textes), 2)
        for texte in textes:
            self.assertNotIn('45000', texte)
            self.assertIn('[montant réservé au bureau]', texte)

    def test_autre_societe_introuvable(self):
        photo = self._piece()
        autre = Company.objects.create(nom='Autre', slug=f'autre-pieces-{next(_seq)}')
        etranger = User.objects.create_user(
            username=f'piece-retiree-{next(_seq)}', password='x', company=autre,
            role_legacy='admin')
        self.assertEqual(self._retirer(photo, etranger).status_code, 404)
        self.assertFalse(PieceChantierRetiree.objects.exists())
        self._retirer(photo)
        entree, = self._corbeille()
        self.assertEqual(self._corbeille(etranger), [])
        r = _api(etranger).post(f"{CORBEILLE}{entree['id']}/restaurer/", {}, format='json')
        self.assertEqual(r.status_code, 404)
        self.assertIsNone(PieceChantierRetiree.objects.get(attachment=photo).restauree_le)

    def test_droit_de_retirer_inchange(self):
        """Retirer reste un geste d'administrateur."""
        photo = self._piece()
        self.assertEqual(self._retirer(photo, self.responsable).status_code, 403)
        self.assertEqual(self._ids_servis(), {photo.id})

    def test_retirer_deux_fois_en_parallele_garde_une_seule_marque(self):
        photo = self._piece()
        premiere = retirer(photo, self.directeur)
        self.assertEqual(retirer(photo, self.directeur), premiere)
        self.assertEqual(len(self._corbeille()), 1)
