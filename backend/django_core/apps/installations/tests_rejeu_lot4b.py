"""Rejeu des chantiers L5, lot 4 : les défauts de l'intervention tenus au
serveur (P48-02, P48-04, P410-01, P410-03)."""
from datetime import date, timedelta
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client
from apps.installations import (
    entete_chantier, field_services, gps_tracking_service, partage_rapport, public_views,
    selectors_recette, whatsapp_client,
)
from apps.installations.droits_intervention import (
    MESSAGE_COMPTE_RENDU_AU_BUREAU, MESSAGE_RESERVE_AU_BUREAU, message_du_refus,
)
from apps.installations.models import Installation, Intervention, Reserve, VoiceMemo
from apps.records.models import Attachment
from apps.roles.models import Role
from core.conflit_etat import ConflitEtat

User = get_user_model()
BASE = '/api/django/installations'
PROFILS = ('Directeur', 'Responsable', 'Technicien', 'Admin Ventes')
Statut = Intervention.Statut


def _interv(**champs):
    """Une intervention en mémoire, terminée aujourd'hui sauf mention."""
    return SimpleNamespace(**{**dict(
        annulee=False, installation=SimpleNamespace(annule=False),
        statut=Statut.TERMINEE, cloturee_notifiee_le=None,
        date_realisee=timezone.localdate(), date_creation=timezone.now(),
        ensure_lien_rapport_token=mock.Mock(return_value='jeton')), **champs})


class RapportPartageableTests(SimpleTestCase):
    """P48-02 — un lien donné est un lien qui s'ouvre."""

    REFUS = (
        ({'statut': Statut.EN_ROUTE}, partage_rapport.MOTIF_NON_TERMINEE),
        ({'annulee': True}, partage_rapport.MOTIF_ANNULEE),
        ({'installation': SimpleNamespace(annule=True)}, partage_rapport.MOTIF_ANNULEE),
        ({'date_realisee': timezone.localdate() - timedelta(days=91)},
         partage_rapport.MOTIF_EXPIRE),
    )

    def test_une_seule_regle_pour_le_lien_et_la_page(self):
        self.assertIs(public_views._rapport_publiable, partage_rapport.rapport_partageable)
        for statut in (Statut.TERMINEE, Statut.VALIDEE):
            self.assertTrue(partage_rapport.rapport_partageable(_interv(statut=statut)))
        for champs, motif in self.REFUS:
            self.assertEqual(
                partage_rapport.motif_non_partageable(_interv(**champs)), motif)

    def test_lien_refuse_sans_creer_de_jeton(self):
        """Mutant : créer le jeton avant de juger ⇒ échec."""
        for champs, motif in self.REFUS:
            interv = _interv(**champs)
            with self.assertRaises(ConflitEtat) as refus:
                whatsapp_client.corps_lien_rapport(interv, mock.Mock())
            self.assertEqual(str(refus.exception.detail), motif)
            interv.ensure_lien_rapport_token.assert_not_called()


class PhraseDuRefusTests(SimpleTestCase):
    """P48-04 — le refus parle de ce qui a été envoyé."""

    def test_phrase_selon_les_champs(self):
        for champs in ({'compte_rendu'}, {'compte_rendu', 'statut'}):
            self.assertEqual(message_du_refus(champs), MESSAGE_COMPTE_RENDU_AU_BUREAU)
        for champs in ((), {'statut'}, {'date_prevue', 'statut'}):
            self.assertEqual(message_du_refus(champs), MESSAGE_RESERVE_AU_BUREAU)
        mixte = message_du_refus({'compte_rendu', 'date_prevue'})
        self.assertIn(MESSAGE_COMPTE_RENDU_AU_BUREAU, mixte)
        self.assertIn(MESSAGE_RESERVE_AU_BUREAU, mixte)


class UnSonNEstPasUnePhotoTests(SimpleTestCase):
    """P410-03 — la carte des photos ignore l'enregistrement d'un mémo."""

    def setUp(self):
        def piece(pk, nom, mime):
            return SimpleNamespace(pk=pk, filename=nom, mime=mime)
        self.iv = SimpleNamespace(**{field_services.PHOTOS_PRECHARGEES_ATTR: [
            piece(1, 'slot:toit|toit.jpg', 'image/jpeg'),
            piece(2, 'memo.webm', 'audio/webm'),
            piece(3, 'slot:onduleur|son.ogg', 'audio/ogg'),
            piece(4, 'releve.pdf', 'application/pdf')]})

    def test_galerie_sans_le_son(self):
        self.assertEqual(
            {cle: [p.pk for p in pieces]
             for cle, pieces in field_services.photos_by_slot(self.iv).items()},
            {'toit': [1], '': [4]})

    def test_un_son_ne_couvre_pas_une_photo_obligatoire(self):
        creneaux = [SimpleNamespace(cle=cle, obligatoire=True) for cle in ('toit', 'onduleur')]
        self.assertEqual(
            field_services.missing_required_shots(self.iv, slots=creneaux), creneaux[1:])


class SonFermeALaReceptionTests(SimpleTestCase):
    """P410-01 — jamais l'adresse d'un son que la route refuse."""

    def test_adresse_nulle_et_reserve_dite(self):
        memo = SimpleNamespace(pk=7, intervention_id=88, audio_id=3, transcript='')
        with mock.patch.object(field_services, 'son_reserve', return_value=False):
            for audibles, servi in ((None, True), ({88}, True), (set(), False)):
                lu = selectors_recette._memo(memo, audibles)
                self.assertEqual((bool(lu['url']), lu['audio_reserve']), (servi, not servi))
            memo.audio_id = None
            lu = selectors_recette._memo(memo, set())
            self.assertEqual((lu['url'], lu['audio_reserve']), (None, False))


class AdresseDuSiteTests(SimpleTestCase):
    def test_la_ville_une_seule_fois_et_jamais_perdue(self):
        """La fiche suit la règle des documents : code postal ignoré, une rue
        au nom d'une ville ne fait pas disparaître la vraie."""
        for rue, ville, attendu in (
                ('12 rue Atlas, Rabat', 'Rabat', '12 rue Atlas, Rabat'),
                ('12 rue Atlas, 10000 Rabat', 'Rabat', '12 rue Atlas, 10000 Rabat'),
                ('Casablanca, route de Rabat', 'Casablanca',
                 'Casablanca, route de Rabat, Casablanca'),
                ('', 'Rabat', 'Rabat'), (None, None, None)):
            inst = SimpleNamespace(site_adresse=rue, site_ville=ville)
            self.assertEqual(entete_chantier._adresse(inst), attendu)


class _Socle(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='rejeu-l4b', nom='Rejeu L4B')
        call_command('init_roles', verbosity=0)
        self.comptes = {nom: User.objects.create_user(
            username=f'l4b-{nom}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom)) for nom in PROFILS}
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-L4B',
            client=Client.objects.create(company=self.company, nom='Berrada'),
            created_by=self.comptes['Directeur'],
            technicien_responsable=self.comptes['Technicien'])
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, date_prevue=date.today(),
            technicien=self.comptes['Technicien'],
            created_by=self.comptes['Directeur'])
        self.url = f'{BASE}/interventions/{self.iv.pk}/'

    def _api(self, nom):
        api = APIClient()
        api.force_authenticate(self.comptes[nom])
        return api


class LienDuRapportTests(_Socle):
    def _servi(self):
        api = self._api('Directeur')
        fiche, liste = api.get(self.url), api.get(f'{BASE}/interventions/')
        self.assertEqual((fiche.status_code, liste.status_code), (200, 200))
        lignes = liste.data['results'] if isinstance(liste.data, dict) else liste.data
        ligne = next(x for x in lignes if x['id'] == self.iv.pk)
        self.assertIs(ligne['peut_partager_rapport'], True)
        self.assertIs(ligne['rapport_partageable'], fiche.data['rapport_partageable'])
        return fiche.data['rapport_partageable']

    def test_lien_refuse_avant_la_fin_puis_donne(self):
        api = self._api('Directeur')
        self.assertIs(self._servi(), False)
        r = api.get(f'{self.url}lien-rapport/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Terminez d', str(r.data['detail']))
        self.iv.refresh_from_db()
        self.assertFalse(self.iv.lien_rapport_token)
        Intervention.objects.filter(pk=self.iv.pk).update(statut=Statut.TERMINEE)
        self.assertIs(self._servi(), True)
        r = api.get(f'{self.url}lien-rapport/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['token'])

    def test_couper_un_lien_reste_possible_apres_annulation(self):
        self.iv.ensure_lien_rapport_token()
        Intervention.objects.filter(pk=self.iv.pk).update(annulee=True)
        r = self._api('Directeur').post(f'{self.url}couper-lien-rapport/')
        self.assertEqual(r.status_code, 200, r.data)
        self.iv.refresh_from_db()
        self.assertFalse(self.iv.lien_rapport_token)


class CompteRenduAuBureauTests(_Socle):
    def test_le_technicien_lit_la_phrase_du_compte_rendu(self):
        """P48-04 — mutant : la phrase générale ⇒ échec. Droits inchangés."""
        r = self._api('Technicien').patch(
            self.url, {'compte_rendu': 'Pose finie.'}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertEqual((r.data['detail'], r.data['code']),
                         (MESSAGE_COMPTE_RENDU_AU_BUREAU, 'droit_manquant'))
        r = self._api('Technicien').patch(
            self.url, {'date_prevue': '2027-01-05'}, format='json')
        self.assertEqual((r.status_code, r.data['detail']), (403, MESSAGE_RESERVE_AU_BUREAU))
        r = self._api('Technicien').post(
            f'{self.url}noter/', {'body': 'Pose finie.'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r = self._api('Responsable').patch(
            self.url, {'compte_rendu': 'Pose finie.'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)


class SonDeLaReceptionTests(_Socle):
    def test_adresse_servie_si_et_seulement_si_la_route_l_ouvre(self):
        """P410-01 — mutant : servir l'adresse à tous ⇒ échec (Admin Ventes)."""
        son = Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Intervention),
            object_id=self.iv.pk, file_key='test/son.webm', filename='son.webm', size=3,
            mime='audio/webm')
        memo = VoiceMemo.objects.create(
            company=self.company, intervention=self.iv, audio=son,
            transcript='Goulotte à refixer.', created_by=self.comptes['Directeur'])
        Reserve.objects.create(company=self.company, intervention=self.iv, memo=memo,
                               description='Goulotte')

        def lu(nom):
            api = self._api(nom)
            r = api.get(f'{BASE}/chantiers/{self.inst.pk}/reception/')
            self.assertEqual(r.status_code, 200, (nom, r.data))
            servi = r.data['reserves'][0]['memo']
            with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'son', None)):
                route = api.get(f'{self.url}memos/{memo.pk}/fichier/')
            return servi, route.status_code
        for nom in PROFILS:
            servi, code = lu(nom)
            ouvert = nom != 'Admin Ventes'
            self.assertEqual(code, 200 if ouvert else 403, nom)
            self.assertIs(bool(servi['url']), ouvert, nom)
            self.assertIs(servi['audio_reserve'], not ouvert, nom)
        # Technicien du chantier, mais pas de cette intervention : 404 → rien.
        Intervention.objects.filter(pk=self.iv.pk).update(technicien=None)
        servi, code = lu('Technicien')
        self.assertEqual((code, servi['url'], servi['audio_reserve']), (404, None, True))


class JourneeDuMembreTests(_Socle):
    def test_le_retour_au_depot_termine_aussi_la_journee_du_membre(self):
        """Mutant : ne regarder que le technicien désigné ⇒ échec (``None``)."""
        membre = User.objects.create_user(
            username='l4b-membre', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Technicien'))
        retour = timezone.now()
        Intervention.objects.filter(pk=self.iv.pk).update(retour_depot_le=retour)
        jour = timezone.localdate(retour)
        lire = gps_tracking_service.journee_terminee_le
        self.assertIsNone(lire(self.company, membre, jour=jour))
        self.iv.equipe.add(membre)
        self.assertEqual(lire(self.company, membre, jour=jour), retour)
        self.assertEqual(lire(self.company, self.comptes['Technicien'], jour=jour), retour)
