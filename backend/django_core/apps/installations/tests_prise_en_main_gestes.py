"""PEM13 — un geste de chantier se coche par SON auteur, en ligne ou rejoué
depuis la file hors réseau ; le fait d'un collègue ne coche rien."""
import uuid
from datetime import timedelta

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from django.utils import timezone

from apps.records.models import Attachment
from core.events import intervention_completed
from testkit.time import frozen

from . import field_services
from .models import (
    FicheInterventionChamp,
    FicheInterventionTemplate,
    Installation,
    Intervention,
)
from .prise_en_main import GESTES
from .tests_field_sync import auth, make_company, make_user

API = '/api/django/installations'
SIG = 'data:image/png;base64,QUFB'
PAR_CLE = {g.cle: g for g in GESTES}


@frozen('2026-03-10T10:00:00+00:00')
class GestesChantierTests(TestCase):
    def setUp(self):
        self.company = make_company('pem13-co')
        self.moi = make_user(self.company, 'responsable')
        self.collegue = make_user(self.company, 'responsable')
        self.api = auth(self.moi)
        inst = Installation.objects.create(
            company=self.company, reference='CH-PEM13')
        self.iv = Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='pose', created_by=self.moi, technicien=self.moi)
        self.avant = timezone.now() - timedelta(days=2)
        Intervention.objects.filter(pk=self.iv.pk).update(
            date_creation=self.avant)

    def _post(self, action, corps=None):
        r = self.api.post(f'{API}/interventions/{self.iv.pk}/{action}/',
                          corps or {}, format='json')
        self.assertIn(r.status_code, (200, 201), r.data)
        return r

    def _rejouer(self, op_type, saisie=None, **payload):
        payload['intervention'] = self.iv.pk
        op = {'client_op_id': str(uuid.uuid4()), 'op_type': op_type,
              'payload': payload}
        if saisie:
            op['client_ts'] = saisie.isoformat()
        r = self.api.post(f'{API}/sync/', {'ops': [op]}, format='json')
        self.assertEqual(r.data['results'][0]['status'], 'applied', r.data)

    def assertCoche(self, cle):
        """Coché pour moi, pas pour le collègue, pas pour un fait plus tard."""
        lire = PAR_CLE[cle].lire
        auteur, le, texte = lire(self.moi, self.avant)
        self.assertEqual(auteur, self.moi)
        self.assertIn('CH-PEM13', texte)
        self.assertIsNone(lire(self.collegue, self.avant), cle)
        demain = timezone.now() + timedelta(days=1)
        self.assertIsNone(lire(self.moi, demain))
        return le

    def test_ouvrir_ma_journee(self):
        self.assertEqual(PAR_CLE['ouvrir_ma_journee'].preuve, 'ouverture')

    def test_cocher_materiel(self):
        self._post('confirmer-charge')
        self.assertCoche('cocher_materiel')

    def test_pointer_arrivee(self):
        self._post('checkin')
        self.assertCoche('pointer_arrivee')

    def test_signer_securite(self):
        signoff = self.api.get(f'{API}/interventions/{self.iv.pk}/safety/')
        for point in signoff.data['items']:
            self._post('cocher-safety', {'cle': point['cle']})
        self._post('signer-safety')
        self.assertCoche('signer_securite')

    def test_prendre_photos(self):
        photo = Attachment.objects.create(
            company=self.company, object_id=self.iv.pk, uploaded_by=self.moi,
            content_type=ContentType.objects.get_for_model(Intervention),
            filename='toit.jpg', file_key='attachments/toit.jpg')
        prise = timezone.now() - timedelta(hours=3)
        field_services.enregistrer_meta_photo_intervention(
            self.iv, photo, {'client_ts': prise.isoformat()})
        self.assertEqual(self.assertCoche('prendre_photos'), prise)

    def test_remplir_fiche(self):
        template = FicheInterventionTemplate.objects.create(
            company=self.company, nom='Pose', type_intervention='pose')
        FicheInterventionChamp.objects.create(
            company=self.company, template=template, cle='tension',
            libelle='Tension DC', type_champ='mesure', ordre=1)
        fiche = self.api.get(f'{API}/interventions/{self.iv.pk}/fiche/')
        valeur_id = fiche.data['valeurs'][0]['id']
        self._post('renseigner-fiche', {'valeur_id': valeur_id, 'valeur': ''})
        self.assertIsNone(PAR_CLE['remplir_fiche'].lire(self.moi, None))
        self._post('renseigner-fiche', {'valeur_id': valeur_id, 'valeur': '9'})
        self.assertCoche('remplir_fiche')

    def test_scanner_series(self):
        self._rejouer('intervention.serial', numero_serie='SN-PEM13')
        self.assertCoche('scanner_series')

    def test_noter_consommation(self):
        self._post('valider-consommation')
        self.assertCoche('noter_consommation')

    def test_signaler_reserve(self):
        self._post('ajouter-reserve', {'description': 'Joint à reprendre'})
        self.assertCoche('signaler_reserve')

    def test_signer_fin_journee(self):
        self._post('signer-client', {'signature_client': SIG})
        self.assertIsNone(PAR_CLE['signer_fin_journee'].lire(self.moi, None))
        self._post('retour')
        self.assertCoche('signer_fin_journee')

    def test_cloturer_chantier(self):
        lire = PAR_CLE['cloturer_chantier'].lire
        recus = []
        intervention_completed.connect(
            lambda **kw: recus.append(kw), weak=False, dispatch_uid='pem13')
        self.addCleanup(intervention_completed.disconnect,
                        dispatch_uid='pem13')
        self._post('confirmer-charge')
        self._rejouer('intervention.terminer')
        auteur, _le, texte = lire(**recus[0])
        self.assertEqual(auteur, self.moi)
        self.assertIn('CH-PEM13', texte)
        self.assertIsNone(lire(**{**recus[0], 'user': None}))

    def test_rejeu_hors_reseau(self):
        arrivee = timezone.now() - timedelta(hours=5)
        retour = arrivee + timedelta(hours=4)
        self._rejouer('intervention.checkin', arrivee)
        self._rejouer('intervention.signer_client', retour,
                      signature_client=SIG)
        self._rejouer('intervention.retour', retour)
        self._rejouer('intervention.reserve', description='Câble à fixer')
        # Mutant visé : l'heure de réception à la place de l'heure du geste.
        self.assertEqual(self.assertCoche('pointer_arrivee'), arrivee)
        self.assertEqual(self.assertCoche('signer_fin_journee'), retour)
        self.assertCoche('signaler_reserve')
