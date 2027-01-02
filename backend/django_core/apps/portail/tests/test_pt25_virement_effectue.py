"""PT-25 — « J'ai effectué le virement » : un avis et une tâche du bureau,
jamais un paiement ; la facture reste due."""
import json
import pathlib
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from apps.facturation.models import Facture, Paiement
from apps.portail.avis_virement import RESUME_TACHE, corrections
from apps.portail.models import AvisVirementPortail, PaiementFacturePortail
from apps.portail.tests.test_ntprt11_mes_factures import (
    make_client, make_company, make_facture, make_portal_user,
)
from apps.records.models import Activity, Attachment
from authentication.models import CustomUser

CONTRAT = json.loads((pathlib.Path(__file__).parents[1] / 'contract_samples'
                      / 'mes_factures_virement.json').read_text(encoding='utf-8'))
STOCKAGE = 'apps.records.storage.store_attachment'
JPEG = b'\xff\xd8\xff\xe0' + b'0' * 64


class VirementEffectueTests(TestCase):
    def setUp(self):
        self.company = make_company('pt25-co', 'PT25')
        self.bureau = CustomUser.objects.create_user(
            username='pt25-bureau', password='x', company=self.company)
        client = make_client(self.company, 'Alpha')
        self.facture = make_facture(self.company, client)
        Facture.objects.filter(pk=self.facture.pk).update(created_by=self.bureau)
        self.autre = make_facture(self.company, make_client(self.company, 'Beta'))
        self.api = APIClient()
        self.api.force_authenticate(make_portal_user(
            self.company, 'pt25-client', CustomUser.PORTEE_PORTAIL_CLIENT, client.pk))

    def _annoncer(self, facture=None, **corps):
        corps = {'date': date.today().isoformat(), 'montant': '1200.00', **corps}
        return self.api.post(
            f'/api/django/portail/mes-factures/{(facture or self.facture).pk}/virement-effectue/',
            corps, format='multipart')

    def _ligne(self):
        return self.api.get('/api/django/portail/mes-factures/').json()['results'][0]

    def test_la_tache_ne_va_pas_a_une_personne_dont_l_acces_est_fini(self):
        hier = date.today() - timedelta(days=1)
        CustomUser.objects.filter(pk=self.bureau.pk).update(acces_jusquau=hier)
        self.assertEqual(self._annoncer().status_code, 201)
        self.assertIsNone(Activity.objects.get(summary=RESUME_TACHE).assigned_to)

    def test_avis_avec_recu_tache_du_bureau_et_facture_toujours_due(self):
        stocke = {'file_key': 'k', 'filename': 'recu.jpg', 'size': 68, 'mime': 'image/jpeg'}
        with patch(STOCKAGE, return_value=(stocke, None)) as stocker, \
                patch('apps.notifications.services.notify_many') as prevenir:
            r = self._annoncer(recu=SimpleUploadedFile('recu.jpg', JPEG, 'image/jpeg'))
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(prevenir.call_args.kwargs['link'], f'/ventes/factures?facture={self.facture.pk}')
        self.assertEqual(stocker.call_args.kwargs['company'], self.company)
        self.assertEqual(set(r.json()['virement_annonce']), set(CONTRAT['exemple']['virement_annonce']))
        tache = Activity.objects.get(summary=RESUME_TACHE)
        self.assertEqual((tache.assigned_to, tache.object_id, tache.done),
                         (self.bureau, self.facture.pk, False))
        self.assertIn(self.facture.reference, tache.note)
        self.assertEqual(Attachment.objects.get().object_id, self.facture.pk)
        ligne = self._ligne()
        self.assertEqual(ligne['virement_annonce'], r.json()['virement_annonce'])
        self.assertEqual((ligne['statut'], ligne['montant_du'], ligne['payable']),
                         ('emise', '1200.00', True))
        self.assertFalse(Paiement.objects.exists() or PaiementFacturePortail.objects.exists())

    def test_un_seul_avis_a_la_fois_puis_le_bureau_traite(self):
        self.assertEqual(self._annoncer().status_code, 201)
        # RES-3 — le même envoi (réponse perdue) rend le premier avis et ne prévient pas deux fois.
        with patch('apps.notifications.services.notify_many') as prevenir:
            self.assertEqual(self._annoncer().status_code, 201)
        prevenir.assert_not_called()
        self.assertEqual(AvisVirementPortail.objects.count(), 1)
        self.assertEqual(Activity.objects.filter(summary=RESUME_TACHE).count(), 1)
        # Un autre montant, ou un reçu que le premier n'avait pas : dit, jamais perdu en silence.
        self.assertEqual(self._annoncer(montant='900').status_code, 409)
        self.assertEqual(self._annoncer(
            recu=SimpleUploadedFile('recu.jpg', JPEG, 'image/jpeg')).status_code, 409)
        Activity.objects.filter(summary=RESUME_TACHE).update(done=True)
        self.assertIsNone(self._ligne()['virement_annonce'])
        self.assertEqual(self._annoncer().status_code, 201)
        # règlement partiel enregistré sans cocher la tâche : plus « en vérification »
        Paiement.objects.create(company=self.company, facture=self.facture,
                                montant=Decimal('500'), date_paiement=date.today())
        ligne = self._ligne()
        self.assertEqual((ligne['montant_du'], ligne['virement_annonce']), ('700.00', None))

    def test_p_le_client_corrige_son_annonce_tant_que_le_bureau_n_a_pas_verifie(self):
        recu = SimpleUploadedFile('recu.jpg', JPEG, 'image/jpeg')
        self.assertEqual(self._annoncer(corrige='true').status_code, 409)  # rien à corriger
        stocke = {'file_key': 'k', 'filename': 'recu.jpg', 'size': 68, 'mime': 'image/jpeg'}
        with patch(STOCKAGE, return_value=(stocke, None)):
            self.assertEqual(self._annoncer(recu=recu).status_code, 201)
        avis, tache = AvisVirementPortail.objects.get(), Activity.objects.get(summary=RESUME_TACHE)
        ancien = avis.recu_id
        hier = (date.today() - timedelta(days=1)).isoformat()
        with patch('apps.notifications.services.notify_many') as prevenir:
            r = self._annoncer(date=hier, montant='900', corrige='true')
            self.assertEqual(r.status_code, 201, r.content)
            self.assertEqual(self._annoncer(date=hier, montant='900', corrige='true').status_code, 201)  # renvoi
        self.assertEqual(prevenir.call_count, 1)
        self.assertIn('virement corrigé', prevenir.call_args.args[2])
        self.assertEqual(r.json()['virement_annonce'], {'date': hier, 'montant': '900.00', 'recu_joint': True})
        self.assertEqual(self._ligne()['virement_annonce'], r.json()['virement_annonce'])
        # Un seul avis, une seule tâche ; elle garde ce que le client avait dit d'abord.
        corrige = AvisVirementPortail.objects.get()
        self.assertEqual((corrige.pk, corrige.tache_id, corrige.recu_id), (avis.pk, tache.pk, ancien))
        tache.refresh_from_db()
        self.assertIn('Corrigé par le client', tache.note)
        self.assertIn('il avait dit', tache.note)
        self.assertEqual(self._ligne()['montant_du'], '1200.00')
        # Corrigée une seconde fois : le bureau relit les deux, la première d'abord.
        self.assertEqual(self._annoncer(date=hier, montant='950', corrige='true').status_code, 201)
        tache.refresh_from_db()
        dites = corrections(tache)
        self.assertEqual([('1\u202f200,00' in d, '900,00' in d) for d in dites], [(True, False), (False, True)], dites)
        # Vérifiée par le bureau : plus de correction, rien n'est écrit.
        Activity.objects.filter(pk=tache.pk).update(done=True)
        r = self._annoncer(montant='800', corrige='true')
        self.assertEqual(r.status_code, 409)
        self.assertIn('déjà vérifié', r.json()['detail'])
        self.assertEqual(AvisVirementPortail.objects.get().montant, Decimal('950'))

    def test_reglee_ou_annulee_pendant_l_envoi_du_recu_rien_ne_reste_a_verifier(self):
        stocke = {'file_key': 'k', 'filename': 'recu.jpg', 'size': 68, 'mime': 'image/jpeg'}
        for statut in (Facture.Statut.PAYEE, Facture.Statut.ANNULEE):
            with self.subTest(statut):
                Facture.objects.filter(pk=self.facture.pk).update(statut=Facture.Statut.EMISE)

                def pendant_l_envoi(*_a, **_k):
                    Facture.objects.filter(pk=self.facture.pk).update(statut=statut)
                    return stocke, None
                with patch(STOCKAGE, side_effect=pendant_l_envoi):
                    r = self._annoncer(recu=SimpleUploadedFile('recu.jpg', JPEG, 'image/jpeg'))
                self.assertEqual(r.status_code, 409, r.content)
                self.assertFalse(AvisVirementPortail.objects.exists() or Activity.objects.filter(
                    summary=RESUME_TACHE).exists())

    def test_p_verifiee_au_meme_instant_la_correction_est_refusee_sans_erreur(self):
        from apps.portail import avis_virement
        self.assertEqual(self._annoncer().status_code, 201)
        lire = avis_virement._deja

        def puis_le_bureau_coche(*a, **k):
            rendu = lire(*a, **k)
            if puis_le_bureau_coche.fois:
                Activity.objects.filter(summary=RESUME_TACHE).update(done=True)
            puis_le_bureau_coche.fois += 1
            return rendu
        puis_le_bureau_coche.fois = 0
        with patch.object(avis_virement, '_deja', puis_le_bureau_coche):
            r = self._annoncer(montant='800', corrige='true')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(AvisVirementPortail.objects.get().montant, Decimal('1200'))

    def test_vir1_la_facture_reglee_ferme_la_tache_et_elle_seule(self):
        from apps.ventes.services import enregistrer_paiement, marquer_facture_soldee
        self.assertEqual(self._annoncer().status_code, 201)
        tache = Activity.objects.get(summary=RESUME_TACHE)
        autre = Activity.objects.create(
            company=self.company, content_type=tache.content_type, object_id=self.facture.pk, summary='Rappeler')
        for montant, faite in ((Decimal('200'), False), (Decimal('1000'), True)):
            enregistrer_paiement(facture=self.facture, montant=montant, date_paiement=date.today(),
                                 mode='virement', user=self.bureau)
            self.facture.refresh_from_db()
            marquer_facture_soldee(self.facture, user=self.bureau)
            tache.refresh_from_db()
            self.assertEqual(tache.done, faite)
        autre.refresh_from_db()
        self.assertEqual((tache.done_by, autre.done), (self.bureau, False))

    def test_refus_en_clair_rien_n_est_ecrit(self):
        demain = (date.today() + timedelta(days=1)).isoformat()
        for corps, champ in (({'date': demain}, 'date'), ({'montant': '0'}, 'montant')):
            r = self._annoncer(**corps)
            self.assertEqual((r.status_code, champ in r.json()), (400, True), r.content)
        r = self._annoncer(recu=SimpleUploadedFile('recu.exe', b'MZ' + b'0' * 64))
        self.assertEqual((r.status_code, 'recu' in r.json()), (400, True), r.content)
        self.assertEqual(self._annoncer(self.autre).status_code, 404)
        Facture.objects.filter(pk=self.facture.pk).update(statut='annulee')
        self.assertEqual(self._annoncer().status_code, 409)
        with patch('apps.portail.services.peut_ecrire_portail_client', return_value=False):
            self.assertEqual(self._annoncer().status_code, 403)
        self.assertFalse(AvisVirementPortail.objects.exists()
                         or Activity.objects.filter(summary=RESUME_TACHE).exists())
