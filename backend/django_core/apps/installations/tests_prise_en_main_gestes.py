"""PEM13 — un geste de chantier se coche par SON auteur, en ligne ou rejoué
depuis la file hors réseau ; le fait d'un collègue ne coche rien."""
import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from django.utils import timezone

from apps.onboarding import preuves_prise_en_main as preuves
from apps.onboarding.models import PriseEnMainAccord
from apps.records.models import Attachment
from apps.roles.models import Role
from core.events import intervention_completed
from core.models import ModuleToggle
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

    def _ligne_du_collegue(self):
        r = auth(self.collegue).post(
            f'{API}/interventions/{self.iv.pk}/ajouter-ligne-consommation/',
            {'designation': 'Câble 6 mm²', 'quantite_utilisee': 2,
             'justification': 'Rallonge en toiture'},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data['id']

    def _coche_pour_moi(self):
        # Le collègue a ajouté la ligne : son geste à lui est fait aussi.
        lire = PAR_CLE['noter_consommation'].lire
        self.assertEqual(lire(self.moi, self.avant)[0], self.moi)

    # B3-02 — le technicien note, le bureau valide : la preuve est la ligne
    # qu'il enregistre, pas la validation.
    def test_noter_consommation(self):
        self._post('ajouter-ligne-consommation',
                   {'designation': 'Connecteurs MC4', 'quantite_utilisee': 4})
        self.assertCoche('noter_consommation')

    def test_noter_consommation_quantite(self):
        ligne = self._ligne_du_collegue()
        self._post('modifier-ligne-consommation',
                   {'ligne': ligne, 'quantite_utilisee': 3})
        self._coche_pour_moi()

    def test_noter_consommation_hors_reseau(self):
        ligne = self._ligne_du_collegue()
        self._rejouer('intervention.consommation_ligne',
                      ligne=ligne, quantite_utilisee=3)
        self._coche_pour_moi()

    def test_noter_consommation_d_un_autre(self):
        ligne = self._ligne_du_collegue()
        lire = PAR_CLE['noter_consommation'].lire
        # La même quantité renvoyée n'est pas une saisie.
        self._post('modifier-ligne-consommation',
                   {'ligne': ligne, 'quantite_utilisee': 2})
        self._rejouer('intervention.consommation_ligne',
                      ligne=ligne, quantite_utilisee=2)
        self._post('valider-consommation')
        self.assertIsNone(lire(self.moi, self.avant))
        self.assertEqual(lire(self.collegue, self.avant)[0], self.collegue)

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


class FicheSansModeleTests(TestCase):
    """B3-01 — « Remplir la fiche » n'est ni proposé ni compté quand aucun
    modèle de fiche ne permet de la remplir : l'écran répondrait « Aucune
    fiche à remplir » et le technicien ne pourrait jamais finir."""

    def setUp(self):
        self.company = make_company('pem-b301')
        ModuleToggle.objects.create(
            company=self.company, module=preuves.INTERRUPTEUR, actif=True)
        role = Role.objects.create(
            company=self.company, nom='Technicien',
            permissions=['intervention_gerer'])
        self.tech = get_user_model().objects.create_user(
            username='tech-b301', password='pw', company=self.company,
            role=role)
        self.accord = PriseEnMainAccord.objects.create(
            company=self.company, user=self.tech, accorde=True,
            accorde_le=timezone.now() - timedelta(days=1))

    def _intervention(self, type_intervention='pose', **champs):
        inst = Installation.objects.create(
            company=self.company, reference=f'CH-B301-{type_intervention}')
        champs.setdefault('technicien', self.tech)
        return Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=type_intervention, **champs)

    def _modele(self, type_intervention, actif=True, champ=True):
        modele = FicheInterventionTemplate.objects.create(
            company=self.company, nom=type_intervention,
            type_intervention=type_intervention, actif=actif)
        if champ:
            FicheInterventionChamp.objects.create(
                company=self.company, template=modele, cle='tension',
                libelle='Tension DC', type_champ='mesure', ordre=1)

    def _palier(self):
        """(clés, total) de « Cette semaine », tel que « moi » le sert."""
        moi = preuves.prise_en_main_de(
            self.accord, preuves.masques_de(self.company))
        palier = next(
            p for p in moi['paliers'] if p['cle'] == 'cette_semaine')
        return [g['cle'] for g in palier['gestes']], palier['total']

    def assertFiche(self, proposee):
        cles, total = self._palier()
        self.assertEqual('remplir_fiche' in cles, proposee, cles)
        attendu = len([g for g in GESTES if g.palier == 'cette_semaine'])
        self.assertEqual(total, attendu if proposee else attendu - 1)

    def test_aucun_modele_ni_propose_ni_compte(self):
        self._intervention()
        self.assertFiche(False)

    def test_reapparait_des_qu_un_modele_existe(self):
        self._intervention()
        self._modele('pose')
        self.assertFiche(True)

    def test_un_modele_d_un_autre_type_ne_suffit_pas(self):
        self._intervention('pose')
        self._modele('maintenance')
        # Ni celle d'un collègue, ni une intervention annulée ne l'ouvrent.
        self._intervention('maintenance', technicien=None, annulee=True)
        self.assertFiche(False)

    def test_modele_eteint_ou_sans_champ(self):
        self._intervention('pose')
        self._modele('pose', actif=False)
        self.assertFiche(False)
        FicheInterventionTemplate.objects.all().delete()
        self._modele('pose', champ=False)
        self.assertFiche(False)

    def test_sans_intervention_un_modele_de_la_societe_suffit(self):
        self.assertFiche(False)
        self._modele('maintenance')
        self.assertFiche(True)
