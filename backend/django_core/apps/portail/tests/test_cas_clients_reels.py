"""CAS-1 à CAS-5 — cinq clients réels joués de bout en bout par leurs liens : deux
installations, aucune facture, chantier clos, lien expiré, deuxième téléphone ; et PT-52, aucun de ces liens ne
demande d'identifiant."""
from datetime import date, timedelta

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.facturation.models import Facture
from apps.installations.models import Installation, Intervention
from apps.portail import lien_dossier
from apps.portail.models import AvisVirementPortail
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_facture
from apps.ventes.models import Devis, ShareLink
from apps.ventes.tests.test_l_niv_niveau import make_devis


class CasClientsReelsTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = make_company('cas-co', 'CAS')
        self.client_a = make_client(self.company, 'Alpha')
        # Deux téléphones : deux navigateurs sans rien en commun.
        self.tel1, self.tel2 = APIClient(), APIClient()
        token = lien_dossier.ouvrir(self.company, self.client_a, None).token
        self.dossier = f'/api/django/public/portail/dossier/{token}/'

    def _chantier(self, ville, **champs):
        devis = Devis.objects.create(company=self.company, client=self.client_a, statut='accepte',
                                     reference=f'DEV-{ville}', date_acceptation=date(2026, 12, 1))
        return Installation.objects.create(
            company=self.company, client=self.client_a, devis=devis, reference=f'CHT-{ville}',
            site_ville=ville, garantie_installation_mois=24, **champs)

    def _suivi(self, chantier, jour):
        pose = Intervention.objects.create(
            company=self.company, installation=chantier,
            type_intervention=Intervention.Type.POSE, date_prevue=jour)
        return f'/api/django/public/installations/intervention/{pose.ensure_lien_client_token()}/'

    def _lire(self, tel=None, url=None):
        r = (tel or self.tel1).get(url or self.dossier)
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()

    def test_cas1_deux_installations_chaque_facture_dit_la_sienne(self):
        tanger = self._chantier('Tanger')
        facture = make_facture(self.company, self.client_a)
        Facture.objects.filter(pk=facture.pk).update(devis=tanger.devis)
        self.assertEqual([f['lieu'] for f in self._lire()['factures']], [None])
        rabat = self._chantier('Rabat')
        corps = self._lire()
        self.assertEqual([f['lieu'] for f in corps['factures']], ['Tanger'])
        self.assertEqual({d['nom']: d['lieu'] for d in corps['documents']},
                         {'Devis signé DEV-Tanger': 'Tanger', 'Devis signé DEV-Rabat': 'Rabat'})
        self.assertEqual({g['lieu'] for g in corps['garanties']}, {'Tanger', 'Rabat'})
        demain = timezone.localdate() + timedelta(days=1)
        for chantier in (tanger, rabat):
            suivi = self._lire(url=self._suivi(chantier, demain))
            self.assertIn(chantier.site_ville, str(suivi['suivi_client']))

    def test_par4_le_dossier_mene_au_suivi_deja_remis_et_a_lui_seul(self):
        demain = timezone.localdate() + timedelta(days=1)
        chantier = self._chantier('Salé')
        self.assertEqual(self._lire()['chantiers'], [])  # aucun lien remis : aucun n'est créé
        self.assertFalse(Intervention.objects.filter(lien_client_token__isnull=False).exists())
        api = self._suivi(chantier, demain)
        ligne, = self._lire()['chantiers']
        self.assertEqual((ligne['lieu'], ligne['panne_signalable']), (None, False))
        self.assertEqual(ligne['suivi'].rsplit('/', 1)[1], api.rstrip('/').rsplit('/', 1)[1])
        Installation.objects.filter(pk=chantier.pk).update(statut=Installation.Statut.INSTALLE)
        self.assertTrue(self._lire()['chantiers'][0]['panne_signalable'])
        # Coupé par le bureau : il ne revient pas par le dossier.
        Intervention.objects.update(lien_client_token=None)
        self.assertEqual(self._lire()['chantiers'], [])

    def test_cas2_aucune_facture_encore(self):
        corps = self._lire()
        self.assertEqual((corps['a_faire'], corps['factures'], corps['documents']), ([], [], []))

    def test_cas3_chantier_clos_le_suivi_s_eteint_le_dossier_reste(self):
        fini = timezone.localdate() - timedelta(days=800)
        chantier = self._chantier('Fès')
        suivi = self._suivi(chantier, fini)
        self._lire(url=suivi)
        Installation.objects.filter(pk=chantier.pk).update(
            statut=Installation.Statut.CLOTURE, date_cloture=fini,
            regime_8221=Installation.Regime8221.NON_CONCERNE)
        self.assertEqual(self.tel1.get(suivi).status_code, 404)
        corps = self._lire()
        self.assertEqual([d['nom'] for d in corps['documents']], ['Devis signé DEV-Fès'])
        self.assertEqual(corps['garanties'][0]['chantier'], 'CHT-Fès')

    def test_cas4_lien_expire_aucune_page_du_dossier_ne_s_ouvre(self):
        facture = make_facture(self.company, self.client_a)
        self.client_a.liens_dossier.update(expire_le=timezone.now() - timedelta(seconds=1))
        for suite in ('', f'factures/{facture.pk}/pdf/', f'documents/devis-signe/{facture.pk}/'):
            self.assertEqual(self.tel1.get(self.dossier + suite).status_code, 404, suite)
        r = self.tel1.post(f'{self.dossier}factures/{facture.pk}/virement-effectue/', {})
        self.assertEqual(r.status_code, 404)

    def test_cas5_deuxieme_telephone_meme_dossier_un_seul_avis(self):
        facture = make_facture(self.company, self.client_a)
        virement = f'{self.dossier}factures/{facture.pk}/virement-effectue/'
        self.assertEqual(self._lire(), self._lire(self.tel2))
        jour = timezone.localdate().isoformat()
        r = self.tel1.post(virement, {'date': jour, 'montant': '100.00'})
        self.assertEqual(r.status_code, 201, r.content)
        vu, = self._lire(self.tel2)['factures']
        self.assertEqual(vu['virement_annonce']['montant'], '100.00')
        # Le deuxième téléphone, resté sur l'ancienne page, envoie autre chose : refus dit.
        r = self.tel2.post(virement, {'date': jour, 'montant': '200.00'})
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('déjà annoncé', r.json()['detail'])
        self.assertEqual(AvisVirementPortail.objects.count(), 1)

    def test_pt52_proposition_suivi_et_facture_s_ouvrent_sans_connexion(self):
        devis = make_devis(self.company, None, self.client_a, 'DEV-PT52-0001')
        proposition = f'/api/django/public/proposal/{ShareLink.for_devis(devis).token}/data/'
        suivi = self._suivi(self._chantier('Salé'), timezone.localdate() + timedelta(days=3))
        facture = make_facture(self.company, self.client_a)
        for url in (proposition, suivi, self.dossier):
            self._lire(APIClient(), url)
        self.assertEqual(self._lire(APIClient())['factures'][0]['id'], facture.pk)
