"""ACHT41 (C-ACHT-040) — chaque suppression de pièce de preuve d'une
intervention (photo, série, mémo, ligne de consommation) est tracée au
chatter et refusée (409) sans `motif` sur une intervention terminée/validée.

Rejoue CINT-15 : `supprimer-photo` sur une validée -> 204, 0 ligne
d'historique. D-CHL5-101 : la photo et le mémo partent à la corbeille
commune, rien n'est détruit ; la série et la ligne sont supprimées.

D-CHL5-96 (``PhotosPvTest``) — une photo de réserve ou de livraison portée par
un PV signé ne se retire plus par l'équipe ; le Directeur la retire par
passe-outre, vers la corbeille, avec une ligne au journal.

Seule la suppression de l'objet stocké (MinIO) est remplacée par un faux :
frontière externe.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht41_suppression_preuves"
"""
import itertools
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.audit.models import AuditLog
from apps.crm.models import Client, Lead
from apps.documents.models import ActeContractuel
from apps.installations.models import (
    ChantierChecklistItem, ComponentSerial, ConsommationLigne, Installation,
    Intervention, InterventionActivity, Livraison, MaterielConsommation,
    PhotoChecklistMeta, PieceChantierRetiree, PreuveLivraison, Reserve,
    VoiceMemo,
)
from apps.installations.photos_pv import (
    EFFET_RETRAIT, MESSAGE_LIVRAISON, MESSAGE_RESERVE, photos_figees)
from apps.installations.pieces_retirees import retirer, sans_pieces_retirees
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
ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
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
        # D-CHL5-101 — à la corbeille : la pièce et son fichier restent.
        self.assertTrue(Attachment.objects.filter(pk=photo.pk).exists())
        self.assertTrue(PieceChantierRetiree.objects.filter(attachment=photo).exists())
        self.assertFalse(self.delete_mock.called)
        lignes = self._historique(self.validee)
        self.assertTrue(any(
            'Photo mise à la corbeille — facade' in b
            and 'motif : photo floue' in b and 'resp-acht41' in b
            for b in lignes), lignes)
        # En cours : pas de motif exigé, mais tracé.
        photo2 = self._photo(self.en_cours)
        r = self.api.post(f'{BASE}/{self.en_cours.id}/supprimer-photo/',
                          {'photo': photo2.id}, format='json')
        self.assertEqual(r.status_code, 204)
        self.assertTrue(any('Photo mise à la corbeille' in b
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
        for attendu in ('N° de série SN-41 supprimé', 'Mémo vocal mis à la corbeille',
                        'Ligne de consommation Vis supprimée'):
            self.assertIn(attendu, lignes)


class CleLibereeParLaLigneTests(TestCase):
    """D-CHL5-101 — la photo retirée d'une intervention garde son binaire,
    importée en créatif ou non (ADOC200, C-ADOC-VER4-010, effaçait l'autre).
    Seul le client MinIO est simulé (frontière externe) : rien ne lui demande
    d'effacer."""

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

    def test_photo_retiree_garde_son_binaire_importee_ou_non(self):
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
        self.assertEqual(Attachment.objects.filter(pk__in=(p.pk, q.pk)).count(), 2)
        client.delete_object.assert_not_called()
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
        """Retirer la pièce d'un autre reste un geste d'administrateur."""
        photo = self._piece()
        technicien = self._compte('Technicien')
        # Pas son chantier : la photo n'existe pas pour lui ; le sien : refusé.
        self.assertEqual(self._retirer(photo, technicien).status_code, 404)
        self.inst.technicien_responsable = technicien
        self.inst.save(update_fields=['technicien_responsable'])
        self.assertEqual(self._retirer(photo, technicien).status_code, 403)
        self.assertEqual(self._ids_servis(), {photo.id})

    def test_retirer_deux_fois_en_parallele_garde_une_seule_marque(self):
        photo = self._piece()
        premiere = retirer(photo, self.directeur)
        self.assertEqual(retirer(photo, self.directeur), premiere)
        self.assertEqual(len(self._corbeille()), 1)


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
        return User.objects.create_user(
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
            f'{BASE}/{self.iv.pk}/supprimer-photo/',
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
        # DT-29 : qui a ajouté la photo bute sur le document signé, un autre sur le droit.
        r = self._retirer(self.bureau, photo, **ENTETE)
        self.assertEqual(self._refus(r), (409, {'detail': MESSAGE_RESERVE}))
        self.assertEqual(self._retirer(self.tech, photo, **ENTETE).status_code, 403)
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
        url = f'{CHANTIERS}{self.chantier.pk}/supprimer-releve/'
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
        r = self._api(user).get(f'{BASE}/{self.iv.pk}/photos/')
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
        # D-CHL5-101 — une photo libre suit le même chemin, sans passe-outre.
        self.assertEqual(self._supprimer(self.tech, libre).status_code, 204)
        self.efface_storage.assert_not_called()
        self.assertTrue(Attachment.objects.filter(pk=libre.pk).exists())
        self.assertTrue(PieceChantierRetiree.objects.filter(attachment=libre).exists())
        self.assertIsNone(self._servie(self.tech, libre))
        self.assertEqual(self._journal().count(), 1)

    def test_intervention_figee_la_route_des_pieces_suit_la_meme_regle(self):
        """``DELETE attachments/<id>/`` : la photo d'une intervention n'y est ni
        détruite, ni retirée en silence d'un PV signé."""
        photo = self._photo(self.iv)
        reserve = self._reserve(photo, installation=None, intervention=self.iv)
        self._signer()
        for user in (self.tech, self.bureau):  # elle se retire sur sa fiche, pas ici
            self.assertEqual(self._retirer(user, photo, **ENTETE).status_code, 404)
        r = self._retirer(self.admin, photo, **ENTETE)
        self.assertEqual(self._refus(r), (409, {'detail': MESSAGE_RESERVE}))
        r = self._retirer(self.directeur, photo)
        self.assertEqual(self._refus(r), (409, {
            'detail': MESSAGE_RESERVE, 'passe_outre': 'directeur',
            'passe_outre_effet': EFFET_RETRAIT}))
        autre = Company.objects.create(nom='Autre', slug='chl596-iv-autre')
        call_command('init_roles', verbosity=0)
        etranger = self._compte('Directeur', company=autre)
        self.assertEqual(self._retirer(etranger, photo, **ENTETE).status_code, 404)
        self._intacte(photo)
        r = self._retirer(self.directeur, photo, **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.efface_views.assert_not_called()
        marque = PieceChantierRetiree.objects.get(attachment=photo)
        self.assertEqual(marque.installation_id, self.chantier.pk)
        self.assertEqual(self._journal().get().user, self.directeur)
        self.assertIsNone(self._servie(self.directeur, photo))
        # Restaurée : elle revient sur l'intervention ET sur sa réserve.
        self._restaurer_la_seule_piece()
        self.assertIsNotNone(self._servie(self.directeur, photo))
        reserve.refresh_from_db()
        self.assertEqual(reserve.photo_id, photo.pk)

    def _restaurer_la_seule_piece(self, modele='installations.piecechantierretiree'):
        api = self._api(self.directeur)
        r = api.get(CORBEILLE)
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        entree, = [e for e in lignes if e['modele'] == modele]
        r = api.post(f"{CORBEILLE}{entree['id']}/restaurer/", {}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return entree

    def _lignes_de_l_intervention(self):
        return list(InterventionActivity.objects.filter(
            intervention=self.iv).values_list('body', flat=True))

    def test_photo_d_intervention_a_la_corbeille_puis_rendue(self):
        """D-CHL5-101. ROUGE AVANT : la photo libre et son fichier étaient détruits."""
        photo = self._photo(self.iv)
        reserve = self._reserve(photo, installation=None, intervention=self.iv)
        self.assertEqual(self._supprimer(self.tech, photo).status_code, 204)
        self.assertTrue(Attachment.objects.filter(pk=photo.pk, file_key=photo.file_key).exists())
        self.efface_storage.assert_not_called()
        self.assertIsNone(self._servie(self.directeur, photo))
        reserve.refresh_from_db()
        self.assertIsNone(reserve.photo_id)
        # À la corbeille, elle est inconnue de l'intervention (409, ``statut_inconnu``).
        inconnue = (409, {'detail': 'Photo inconnue.'})
        self.assertEqual(self._refus(self._supprimer(self.tech, photo)), inconnue)
        r = self._api(self.directeur).post(
            f'{BASE}/{self.iv.pk}/annoter-photo/',
            {'photo': photo.pk, 'caption': 'x'}, format='json')
        self.assertEqual(self._refus(r), inconnue)
        entree = self._restaurer_la_seule_piece()
        self.assertEqual(entree['libelle_snapshot'], 'toit.jpg · CHT-CHL596')
        self.assertIsNotNone(self._servie(self.directeur, photo))
        reserve.refresh_from_db()
        self.assertEqual(reserve.photo_id, photo.pk)
        dite = 'Photo restaurée depuis la corbeille : toit.jpg'
        self.assertTrue(self.chantier.activites.filter(body=dite).exists())
        self.assertIn(dite, self._lignes_de_l_intervention())

    def test_photo_d_une_intervention_supprimee_n_est_pas_dite_restauree(self):
        """Critique D-CHL5-101 (C1). ROUGE AVANT : 200 « restaurée » et une
        ligne au fil, alors que l'intervention n'existe plus."""
        photo = self._photo(self.iv)
        self.assertEqual(self._supprimer(self.tech, photo).status_code, 204)
        Intervention.objects.filter(pk=self.iv.pk).delete()
        self._restaurer_la_seule_piece()
        self.assertIsNone(PieceChantierRetiree.objects.get(attachment=photo).restauree_le)
        self.assertFalse(self.chantier.activites.filter(
            body__startswith='Photo restaurée depuis la corbeille').exists())

    def _memos(self, user):
        r = self._api(user).get(f'{BASE}/{self.iv.pk}/memos/')
        self.assertEqual(r.status_code, 200, r.data)
        return [(m['id'], m['transcript'], m['created_by_nom']) for m in r.data]

    def test_memo_a_la_corbeille_puis_rendu_avec_son_et_transcription(self):
        """D-CHL5-101. ROUGE AVANT : la ligne, le son et le texte étaient détruits."""
        texte = 'Rail coupé, 4 200 DH de reprise.'
        son = self._photo(self.iv, 'memo.webm')
        Attachment.objects.filter(pk=son.pk).update(mime='audio/webm')
        memo = VoiceMemo.objects.create(
            company=self.company, intervention=self.iv, audio=son, transcript=texte,
            created_by=self.tech)
        reserve, autre = (Reserve.objects.create(
            company=self.company, intervention=self.iv, description=d, memo=memo) for d in 'ab')
        avant = self._memos(self.directeur)
        self.assertEqual(len(avant), 1)
        r = self._api(self.directeur).post(
            f'{BASE}/{self.iv.pk}/supprimer-memo/', {'memo': memo.pk}, format='json')
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        # Tout est gardé, plus rien ne le lit.
        garde = VoiceMemo.all_objects.get(pk=memo.pk)
        self.assertEqual((garde.audio_id, garde.transcript, garde.deleted_by_id),
                         (son.pk, texte, self.directeur.pk))
        self.assertTrue(Attachment.objects.filter(pk=son.pk, file_key=son.file_key).exists())
        self.efface_storage.assert_not_called()
        self.assertEqual(self._memos(self.directeur), [])
        self.assertFalse(self.iv.voice_memos.exists())
        self.assertFalse(sans_pieces_retirees(Attachment.objects).filter(pk=son.pk).exists())
        for ligne in (reserve, autre):
            ligne.refresh_from_db()
            self.assertIsNone(ligne.memo_id)
        # La place prise entre-temps reste prise.
        nouveau = VoiceMemo.objects.create(company=self.company, intervention=self.iv)
        Reserve.objects.filter(pk=autre.pk).update(memo=nouveau)
        # Ce qu'il dit n'entre ni à la corbeille, ni au fil du chantier.
        entree = self._restaurer_la_seule_piece('installations.voicememo')
        self.assertEqual(entree['type_libelle'], 'Mémo vocal')
        self.assertTrue(entree['libelle_snapshot'].endswith(' · CHT-CHL596'))
        fil = list(self.chantier.activites.values_list('body', flat=True))
        self.assertNotIn('4 200', f'{entree} {fil}')
        nouveau.delete()
        self.assertEqual(self._memos(self.directeur), avant)   # même auteur, pas qui l'a retiré
        self.assertTrue(sans_pieces_retirees(Attachment.objects).filter(pk=son.pk).exists())
        reserve.refresh_from_db()
        autre.refresh_from_db()
        self.assertEqual((reserve.memo_id, autre.memo_id), (memo.pk, None))
        for debut in ('Mémo vocal mis à la corbeille : ', 'Mémo vocal restauré depuis la corbeille : '):
            self.assertEqual(sum((b or '').startswith(debut) for b in fil), 1, fil)
        self.assertTrue(any((b or '').startswith('Mémo vocal restauré depuis la corbeille')
                            for b in self._lignes_de_l_intervention()))

    def test_memo_restaure_garde_son_auteur_et_ses_droits(self):
        """Le retirer n'est pas le retoucher : rendu, il reste au Technicien."""
        from apps.installations.auteurs_textes import noter_retouche
        memo = VoiceMemo.objects.create(
            company=self.company, intervention=self.iv, transcript='4 200 DH', created_by=self.tech)
        noter_retouche(memo, 'transcript', self.tech)
        avant = self._memos(self.tech)
        self.assertIn('4 200', avant[0][1])
        for user in (self.directeur, self.tech):
            r = self._api(user).post(
                f'{BASE}/{self.iv.pk}/supprimer-memo/', {'memo': memo.pk}, format='json')
            self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
            self._restaurer_la_seule_piece('installations.voicememo')
            self.assertEqual(self._memos(self.tech), avant)

    def test_intervention_photo_libre_par_la_route_des_pieces_va_a_la_corbeille(self):
        # Un chantier qui porte le NUMÉRO de l'intervention : jamais le sien.
        Intervention.objects.filter(pk=self.iv.pk).delete()
        self.iv = Intervention.objects.create(
            pk=self.chantier.pk + 500, company=self.company, installation=self.chantier,
            technicien=self.tech, created_by=self.bureau)
        voisin = Installation.objects.create(
            pk=self.iv.pk, company=self.company, reference='CHT-VOISIN',
            client=self.chantier.client, created_by=self.directeur)
        photo = self._photo(self.iv)
        self.assertEqual(self._retirer(self.admin, photo).status_code, 204)
        self.efface_views.assert_not_called()
        marque = PieceChantierRetiree.objects.get(attachment=photo)
        self.assertEqual(marque.installation_id, self.chantier.pk)
        self.assertFalse(voisin.activites.filter(body__startswith='Photo retirée').exists())
        self.assertTrue(self.chantier.activites.filter(
            body='Photo retirée du chantier : toit.jpg').exists())
        self.assertFalse(self._journal().exists())
        self._restaurer_la_seule_piece()
        self.assertIsNotNone(self._servie(self.directeur, photo))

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
                f'{CHANTIERS}{self.chantier.pk}/reserves/{cible.pk}/photo/',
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
        url = f'/api/django/installations/preuves-livraison/{preuve.pk}/'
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

    # ── « Photos du chantier » (« Tout le détail ») ──────────────────────────
    def _fiche(self, user):
        r = self._api(user).get(PIECES, {
            'model': 'installations.installation', 'id': self.chantier.pk})
        self.assertEqual(r.status_code, 200, r.data)
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        return {ligne['id']: ligne['photo_figee'] for ligne in lignes}

    def test_la_fiche_du_chantier_sert_la_raison_de_la_photo_figee(self):
        figee, libre = self._photo(self.chantier), self._photo(self.chantier, 'b.jpg')
        self._reserve(figee)
        self.assertEqual(self._fiche(self.admin), {figee.pk: None, libre.pk: None})
        self._signer()
        for user in (self.admin, self.directeur, self.bureau):
            self.assertEqual(
                self._fiche(user), {figee.pk: MESSAGE_RESERVE, libre.pk: None})
        # Ce que l'écran éteint est ce que la route refuse, mot pour mot.
        r = self._retirer(self.admin, figee)
        self.assertEqual((r.status_code, str(r.data['detail'])), (409, MESSAGE_RESERVE))
        self.assertEqual(self._retirer(self.admin, libre).status_code, 204)

    def test_la_raison_ne_coute_pas_une_requete_par_photo(self):
        self._signer(timezone.now() + timedelta(hours=1))

        def requetes():
            with CaptureQueriesContext(connection) as lues:
                self._fiche(self.admin)
            return len(lues)
        self._reserve(self._photo(self.chantier))
        requetes()  # caches de types et de droits remplis
        une = requetes()
        for _ in range(4):
            self._reserve(self._photo(self.chantier))
        self.assertEqual(requetes(), une)
