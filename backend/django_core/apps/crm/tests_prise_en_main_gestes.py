"""PEM9 — les six gestes du suivi et des visites : cochés par le vrai fait."""
import datetime
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.cadence_plan import reporter_prochaine_touche
from apps.crm.cadence_reperes import journaliser_whatsapp_ouvert
from apps.crm.cadence_reponses import repondre_rappel_convenu
from apps.crm.cadence_touche import marquer_etape_relance
from apps.crm.models import Lead, RelanceEtape
from apps.onboarding.preuves_prise_en_main import PALIERS_ESSENTIELS
from apps.onboarding.registre_gestes import collecter_gestes
from apps.parametres.models import CompanyProfile
from apps.visites import services as visites
from authentication.models import Company
from core.events import visite_planifiee, visite_terminee

User = get_user_model()

CLES = ('ouvrir_file_du_jour', 'noter_appel', 'envoyer_whatsapp',
        'fixer_rappel', 'planifier_visite', 'terminer_visite')


class GestesCrmTests(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='pem9', defaults={'nom': 'pem9'})
        CompanyProfile.objects.get_or_create(company=self.company)
        self.moi, self.collegue = [
            User.objects.create_user(
                username=f'pem9-{nom}', password='x',
                role_legacy='responsable', company=self.company)
            for nom in ('moi', 'collegue')]
        self.lead = Lead.objects.create(
            company=self.company, civilite='M.', prenom='Karim',
            nom='Bennis', ville='Casablanca', owner=self.moi,
            telephone='+212651971400')
        self.depuis = timezone.now() - datetime.timedelta(minutes=1)
        self.gestes = collecter_gestes()

    def etape(self, canal, ordre=1):
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact',
            ordre=ordre, canal=canal, libelle=f'Touche {ordre}',
            due_date=timezone.localdate(),
            due_at=timezone.now() + datetime.timedelta(hours=1))

    def lire(self, cle, user=None, depuis=None):
        return self.gestes[cle].lire(user or self.moi, depuis or self.depuis)

    def coche(self, cle):
        """Coché pour moi avec client et heure ; rien pour le collègue."""
        auteur, le, texte = self.lire(cle)
        self.assertEqual(auteur, self.moi)
        self.assertGreaterEqual(le, self.depuis)
        self.assertEqual(texte, 'M. Karim Bennis (Casablanca)')
        self.assertIsNone(self.lire(cle, user=self.collegue))
        self.assertIsNone(self.lire(
            cle, depuis=timezone.now() + datetime.timedelta(minutes=1)))

    def test_declarations_conformes_a_l_echantillon(self):
        echantillon = json.loads((
            Path(__file__).resolve().parents[1] / 'onboarding'
            / 'contract_samples' / 'prise_en_main_registre.json'
        ).read_text(encoding='utf-8'))['exemple']['gestes']
        attendus = {g['cle']: g for g in echantillon if g['cle'] in CLES}
        for cle in CLES:
            for champ, valeur in attendus[cle].items():
                if champ == 'essentiel':  # calculé du palier (D-15)
                    self.assertEqual(
                        self.gestes[cle].palier in PALIERS_ESSENTIELS, valeur,
                        f'{cle}.{champ}')
                elif champ not in ('en_service', 'masque'):
                    self.assertEqual(
                        getattr(self.gestes[cle], champ), valeur,
                        f'{cle}.{champ}')

    def test_appel_note(self):
        etape = self.etape(RelanceEtape.Canal.APPEL)
        self.assertIsNone(self.lire('noter_appel'))
        marquer_etape_relance(
            etape, self.moi, RelanceEtape.Statut.FAIT, outcome='non_joint')
        self.coche('noter_appel')

    def touche_filet(self, ordre=1, **champs):
        etape = self.etape(RelanceEtape.Canal.APPEL, ordre=ordre)
        RelanceEtape.objects.filter(pk=etape.pk).update(
            cadence='generique', **champs)
        etape.refresh_from_db()
        return etape

    def test_appel_marque_fait_sur_la_fiche_coche_l_appel(self):
        # PEM24 — « Fait » sur la touche d'appel d'un filet : l'écran n'y
        # propose pas d'issue, c'est l'autre chemin du même geste.
        self.assertEqual(self.clore(self.touche_filet(), {}), 200)
        self.coche('noter_appel')

    def test_tache_saut_ou_message_ne_cochent_pas_l_appel(self):
        self.assertEqual(self.clore(self.touche_filet(cle='devis'), {}), 200)
        marquer_etape_relance(
            self.touche_filet(ordre=2), self.moi, RelanceEtape.Statut.SAUTEE)
        ecrite = self.touche_filet(ordre=3)
        journaliser_whatsapp_ouvert(ecrite, self.moi)
        self.assertEqual(self.clore(ecrite, {}), 200)
        self.assertIsNone(self.lire('noter_appel'))

    def test_whatsapp(self):
        etape = self.etape(RelanceEtape.Canal.WHATSAPP)
        self.assertIsNone(self.lire('envoyer_whatsapp'))
        journaliser_whatsapp_ouvert(etape, self.moi)
        self.coche('envoyer_whatsapp')

    def test_conversation_vide_sur_un_vrai_lead_ne_compte_pas(self):
        journaliser_whatsapp_ouvert(
            self.etape(RelanceEtape.Canal.WHATSAPP), self.moi, {'message': ''})
        self.assertIsNone(self.lire('envoyer_whatsapp'))

    def test_whatsapp_coche_sans_ouverture_ne_compte_pas(self):
        marquer_etape_relance(
            self.etape(RelanceEtape.Canal.WHATSAPP), self.moi,
            RelanceEtape.Statut.FAIT)
        self.assertIsNone(self.lire('envoyer_whatsapp'))

    def test_rappel(self):
        etape = self.etape(RelanceEtape.Canal.APPEL)
        self.assertIsNone(self.lire('fixer_rappel'))
        reporter_prochaine_touche(
            self.lead, self.moi,
            timezone.now() + datetime.timedelta(days=3), etape=etape)
        self.coche('fixer_rappel')

    def test_rappel_sans_date_ne_compte_pas(self):
        marquer_etape_relance(
            self.etape(RelanceEtape.Canal.APPEL), self.moi,
            RelanceEtape.Statut.FAIT, outcome='rappel', suite=False)
        self.assertIsNone(self.lire('fixer_rappel'))

    def test_un_texte_tape_ne_coche_rien(self):
        for route, corps in (
                ('noter', {'body': 'Rappel demandé le client veut réfléchir'}),
                ('log-interaction', {'kind': 'whatsapp',
                                     'body': 'WhatsApp ouvert'}),
                ('log-interaction', {'kind': 'appel', 'outcome': 'rappel'})):
            self.assertEqual(self.poster(route, corps), 201, route)
        self.assertIsNone(self.lire('fixer_rappel'))
        self.assertIsNone(self.lire('envoyer_whatsapp'))

    def test_rappel_convenu_date(self):
        repondre_rappel_convenu(
            self.etape(RelanceEtape.Canal.WHATSAPP), self.moi,
            timezone.now() + datetime.timedelta(days=2))
        self.coche('fixer_rappel')

    def test_rappel_date_sur_la_fiche_sans_touche(self):
        api = APIClient()
        api.force_authenticate(self.moi)
        jour = timezone.localdate() + datetime.timedelta(days=3)
        reponse = api.patch(f'/api/django/crm/leads/{self.lead.pk}/',
                            {'relance_date': jour.isoformat()}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.coche('fixer_rappel')

    def poster(self, route, corps):
        api = APIClient()
        api.force_authenticate(self.moi)
        return api.post(f'/api/django/crm/leads/{self.lead.pk}/{route}/',
                        corps, format='json').status_code

    def clore(self, etape, corps):
        api = APIClient()
        api.force_authenticate(self.moi)
        return api.post(f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
                        corps, format='json').status_code

    def test_appel_note_depuis_une_touche_message(self):
        # D6 — un appel noté EST le geste, quel que soit son résultat, même
        # quand la touche prévoyait un message.
        etape = self.etape(RelanceEtape.Canal.WHATSAPP)
        self.assertEqual(self.clore(
            etape, {'outcome': 'non_joint', 'canal_reel': 'appel'}), 200)
        self.coche('noter_appel')

    def test_reponse_du_client_au_telephone_est_un_appel_note(self):
        etape = self.etape(RelanceEtape.Canal.WHATSAPP)
        rappel = timezone.localdate() + datetime.timedelta(days=20)
        self.assertEqual(self.clore(etape, {
            'reponse': 'plus_tard', 'rappel_le': rappel.isoformat(),
            'canal_reel': 'appel'}), 200)
        self.coche('noter_appel')

    def test_un_message_sans_appel_declare_ne_coche_pas_l_appel(self):
        for ordre, corps in (
                (1, {'outcome': 'non_joint'}),
                (5, {'outcome': 'non_joint', 'canal_reel': 'email'})):
            etape = self.etape(RelanceEtape.Canal.WHATSAPP, ordre=ordre)
            self.assertEqual(self.clore(etape, corps), 200)
        self.assertIsNone(self.lire('noter_appel'))

    def recu(self, signal):
        """Les arguments réels du signal, tels que l'abonné les reçoit."""
        recus = []

        def ecoute(**kwargs):
            recus.append(kwargs)

        signal.connect(ecoute, weak=False)
        self.addCleanup(signal.disconnect, ecoute)
        return recus

    def planifier(self):
        visite, erreurs = visites.planifier_visite(
            self.lead, self.moi, timezone.localdate(), commercial=self.moi)
        self.assertFalse(erreurs)
        return visite

    def verifier_evenement(self, cle, kwargs):
        auteur, le, texte = self.gestes[cle].lire(**kwargs)
        self.assertEqual(auteur, self.moi)
        self.assertGreaterEqual(le, self.depuis)
        self.assertEqual(texte, 'M. Karim Bennis (Casablanca)')
        self.assertIsNone(self.gestes[cle].lire(**{**kwargs, 'user': None}))

    def test_visite_planifiee(self):
        recus = self.recu(visite_planifiee)
        self.planifier()
        self.assertEqual(len(recus), 1)
        self.verifier_evenement('planifier_visite', recus[0])

    def test_visite_terminee(self):
        visite = self.planifier()
        recus = self.recu(visite_terminee)
        _visite, refus = visites.constater_visite_faite(visite, self.moi)
        self.assertIsNone(refus)
        self.assertEqual(len(recus), 1)
        self.verifier_evenement('terminer_visite', recus[0])
