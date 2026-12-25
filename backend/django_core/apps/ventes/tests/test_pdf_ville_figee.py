# -*- coding: utf-8 -*-
"""QJR591 — le PDF garde la ville sur laquelle le devis a été chiffré et
l'affiche « X, près de Y ».

Constat : ``builder.py`` relisait la ville du lead à CHAQUE rendu : corriger
la ville d'un lead changeait en silence la production et le ROI d'un devis
ENVOYÉ. ``pipeline.rafraichir_etudes`` consigne désormais la ville de calcul
dans ``etude_params['ville_calcul']`` et le builder la lit.

Run :
    python manage.py test apps.ventes.tests.test_pdf_ville_figee -v 2
"""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase

from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from authentication.models import Company

User = get_user_model()


class LibelleVille(SimpleTestCase):
    def test_pres_de_quand_elles_different(self):
        from apps.ventes.quote_engine.etude_chiffrage import _libelle_ville
        self.assertEqual(_libelle_ville('Douar X', 'Settat'),
                         'Douar X, près de Settat')
        self.assertEqual(_libelle_ville('Settat', 'Settat'), 'Settat')
        self.assertEqual(_libelle_ville('', 'Settat'), 'Settat')
        self.assertEqual(_libelle_ville('Agadir', ''), 'Agadir')
        self.assertEqual(_libelle_ville('', ''), '')


class VilleFigeeAuChiffrage(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(slug='qjr591', nom='qjr591')
        cls.user = User.objects.create_user(
            username='qjr591', password='x', company=cls.company,
            role_legacy='admin')
        cls.client_obj = Client.objects.create(company=cls.company,
                                               nom='QJR591')

    def _devis(self, ville, ville_reference, statut='envoye'):
        lead = Lead.objects.create(
            company=self.company, nom='QJR591', client=self.client_obj,
            ville=ville, ville_reference=ville_reference,
            facture_hiver=Decimal('900'), ete_differente=False,
            type_installation='residentiel')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-QJR591-%s' % lead.pk,
            client=self.client_obj, lead=lead, statut=statut,
            taux_tva=Decimal('20.00'), created_by=self.user,
            mode_installation='residentiel')
        for ordre, (nom, qte, prix) in enumerate((
                ('Panneau Jinko 550W', 10, '1100'),
                ('Onduleur réseau Huawei 5kW', 1, '14000'))):
            produit = Produit.objects.create(
                company=self.company, nom=nom,
                sku='Q591-%s-%d' % (lead.pk, ordre),
                prix_vente=Decimal(prix), prix_achat=Decimal('1'),
                quantite_stock=10)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=nom,
                quantite=Decimal(qte), prix_unitaire=Decimal(prix),
                ordre=ordre)
        return lead, devis

    def _chiffrer(self, devis):
        from apps.ventes.domain.pipeline import rafraichir_etudes
        rafraichir_etudes(devis)
        devis.refresh_from_db()
        return devis

    def test_ville_consignee_au_chiffrage(self):
        _lead, devis = self._devis('Douar X', 'Settat')
        devis = self._chiffrer(devis)
        self.assertEqual(devis.etude_params.get('ville_calcul'),
                         {'ville': 'Douar X', 'reference': 'Settat'})

    def test_patch_lead_ne_change_ni_ville_ni_productible(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        lead, devis = self._devis('Settat', '')
        devis = self._chiffrer(devis)
        avant = build_quote_data(devis)
        Lead.objects.filter(pk=lead.pk).update(ville='Marrakech')
        devis = Devis.objects.get(pk=devis.pk)
        apres = build_quote_data(devis)
        self.assertEqual(apres['client_city'], 'Settat')
        self.assertEqual(apres['client_ville_libelle'], 'Settat')
        self.assertEqual(
            (apres.get('hypotheses') or {}).get('productible_ville'),
            (avant.get('hypotheses') or {}).get('productible_ville'))
        self.assertEqual(apres.get('production_annuelle'),
                         avant.get('production_annuelle'))

    def test_reappliquer_lead_reprend_la_ville_du_lead(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        lead, devis = self._devis('Settat', '')
        devis = self._chiffrer(devis)
        Lead.objects.filter(pk=lead.pk).update(ville='Marrakech')
        from apps.ventes.domain.pipeline import reappliquer_lead
        reappliquer_lead(Devis.objects.get(pk=devis.pk), user=self.user,
                         company=self.company)
        devis = Devis.objects.get(pk=devis.pk)
        self.assertEqual(build_quote_data(devis)['client_city'], 'Marrakech')

    def test_libelle_pres_de(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        _lead, devis = self._devis('Douar X', 'Settat')
        devis = self._chiffrer(devis)
        data = build_quote_data(devis)
        self.assertEqual(data['client_city'], 'Settat')
        self.assertEqual(data['client_ville_libelle'],
                         'Douar X, près de Settat')

    def test_devis_ancien_sans_ville_calcul_relit_le_lead(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        _lead, devis = self._devis('Douar X', 'Settat')
        self.assertNotIn('ville_calcul', devis.etude_params or {})
        data = build_quote_data(devis)
        self.assertEqual(data['client_city'], 'Settat')
        self.assertEqual(data['client_ville_libelle'],
                         'Douar X, près de Settat')

    # ── R11-20 — devis SANS lead : la ville tapée sur le générateur reste avec le devis ──
    def _sans_lead(self, client, etude):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        lignes = []
        for ordre, (nom, qte, prix) in enumerate((
                ('Panneau Jinko 550W', 10, '1100'), ('Onduleur réseau Huawei 5kW', 1, '14000'))):
            produit = Produit.objects.create(
                company=self.company, nom=nom, sku='R1120-%s-%d' % (client.pk, ordre),
                prix_vente=Decimal(prix), prix_achat=Decimal('1'), quantite_stock=10)
            lignes.append({'produit': produit.id, 'designation': nom,
                           'quantite': str(qte), 'prix_unitaire': prix})
        cree = api.post('/api/django/ventes/devis/atomic/', {
            'client': client.id, 'taux_tva': '20', 'mode_installation': 'residentiel',
            'lignes': lignes, 'etude_params': etude}, format='json')
        self.assertEqual(cree.status_code, 201, cree.content)
        rouvert = api.get('/api/django/ventes/devis/%s/' % cree.data['id']).data
        return rouvert, Devis.objects.get(pk=cree.data['id'])

    def test_sans_lead_la_ville_tapee_est_rouverte_et_chiffree(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        client = Client.objects.create(company=self.company, nom='R11-20')
        rouvert, devis = self._sans_lead(client, {
            'site': {'ville': 'Agadir'},
            'factures_hiver_ete': {'hiver_mad': 900, 'ete_mad': 900, 'ete_differente': False}})
        self.assertEqual(rouvert['etude_params']['site'], {'ville': 'Agadir'})
        self.assertEqual(rouvert['etude_params'].get('ville_calcul'),
                         {'ville': 'Agadir', 'reference': 'Agadir'})
        _lead, temoin = self._devis('Agadir', '', statut='brouillon')
        attendu = build_quote_data(self._chiffrer(temoin))
        rendu = build_quote_data(devis)
        self.assertEqual(rendu['client_city'], 'Agadir')
        self.assertEqual(rendu['prod_kwh'], attendu['prod_kwh'])

    def test_sans_lead_ni_saisie_la_ville_vient_de_l_adresse_du_client(self):
        client = Client.objects.create(company=self.company, nom='R11-20 b',
                                       adresse='12 rue des Orangers, Agadir')
        rouvert, _devis = self._sans_lead(client, {})
        self.assertEqual(rouvert['etude_params'].get('ville_calcul'),
                         {'ville': 'Agadir', 'reference': 'Agadir'})

    FACTURES = {'factures_hiver_ete': {'hiver_mad': 900, 'ete_mad': 900, 'ete_differente': False}}

    def _envoyer(self, devis):
        from apps.ventes.domain.envoi import mark_devis_sent
        mark_devis_sent(devis=devis, user=self.user)
        return Devis.objects.get(pk=devis.pk)

    def _reenregistrer(self, devis, **etude):
        """Le geste de l'écran : mêmes lignes, les seuls choix d'écran (+ ``etude``)."""
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        lignes = [{'produit': ligne.produit_id, 'designation': ligne.designation,
                   'quantite': str(ligne.quantite), 'prix_unitaire': str(ligne.prix_unitaire)}
                  for ligne in LigneDevis.objects.filter(devis=devis).order_by('pk')]
        reponse = api.post('/api/django/ventes/devis/%s/replace-lines/' % devis.pk, {
            'lignes': lignes, 'etude_params': dict({'nombre_proprietes': None}, **etude)}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return Devis.objects.get(pk=devis.pk)

    def _etude(self, devis):
        etude = dict(devis.etude_params or {})
        etude.pop('resync_apres_envoi', None)  # horodatage de la correction sur place
        etude.pop('nombre_proprietes', None)
        return etude

    def test_sans_lead_envoye_reenregistre_a_l_identique_ne_change_rien(self):
        for nom, saisie in (('ville du client', {}), ('ville saisie', {'site': {'ville': 'Agadir'}})):
            with self.subTest(nom):
                client = Client.objects.create(company=self.company, nom=nom, adresse='12 rue des Orangers, Agadir')
                _rouvert, devis = self._sans_lead(client, dict(self.FACTURES, **saisie))
                devis = self._envoyer(devis)
                self.assertIn('etude_horaire', devis.etude_params)
                avant, chiffres = self._etude(devis), self._chiffres(devis)
                apres = self._reenregistrer(devis, **saisie)
                self.assertEqual(self._etude(apres), avant)
                self.assertEqual(self._chiffres(apres), chiffres)

    def test_sans_lead_envoye_ville_effacee_garde_la_ville_figee(self):
        """Un devis parti ne change pas de ville : ni ses chiffres, ni la ville qu'il affiche."""
        client = Client.objects.create(company=self.company, nom='effacée', adresse='Bd Zerktouni, Casablanca')
        _rouvert, devis = self._sans_lead(client, dict(self.FACTURES, site={'ville': 'Agadir'}))
        devis = self._envoyer(devis)
        chiffres = self._chiffres(devis)
        apres = self._reenregistrer(devis, site=None)
        self.assertNotIn('site', apres.etude_params)
        self.assertEqual(apres.etude_params['ville_calcul'], {'ville': 'Agadir', 'reference': 'Agadir'})
        self.assertIn('etude_horaire', apres.etude_params)
        self.assertEqual(self._chiffres(apres), chiffres)

    def test_sans_lead_brouillon_ville_effacee_sans_ville_client(self):
        """Ville effacée et client sans ville : l'ancienne ne chiffre plus et n'est plus affichée."""
        from apps.ventes.quote_engine.builder import build_quote_data
        client = Client.objects.create(company=self.company, nom='sans ville')
        _rouvert, temoin = self._sans_lead(client, dict(self.FACTURES))
        autre = Client.objects.create(company=self.company, nom='sans ville b')
        _rouvert, devis = self._sans_lead(autre, dict(self.FACTURES, site={'ville': 'Agadir'}))
        apres = self._reenregistrer(devis, site=None)
        self.assertNotIn('ville_calcul', apres.etude_params)
        self.assertEqual(build_quote_data(apres)['client_city'], '')
        self.assertEqual(self._chiffres(apres), self._chiffres(temoin))

    def _parti_sans_ville_figee(self, statut, nom, marche='industriel', **site):
        """Un devis parti d'AVANT R11-20 : fait à la main, sans lead, sans ``ville_calcul`` ; son
        profil (``site``) peut déjà porter une ville, que le document n'a jamais lue."""
        client = Client.objects.create(company=self.company, nom=nom, adresse='12 rue X, Casablanca')
        _rouvert, devis = self._sans_lead(client, dict(self.FACTURES))
        etude = dict(devis.etude_params, **site)
        for cle in ('ville_calcul', 'etude_horaire', 'etude_horaire_sans', 'dimensionnement'):
            etude.pop(cle, None)
        Devis.objects.filter(pk=devis.pk).update(etude_params=etude, mode_installation=marche, statut=statut)
        return Devis.objects.get(pk=devis.pk)

    def _imprime_ville(self, devis):
        from apps.ventes.quote_engine.builder import build_quote_data
        data = build_quote_data(Devis.objects.get(pk=devis.pk))
        return {cle: data.get(cle) for cle in (
            'client_city', 'client_ville_libelle', 'client_address', 'prod_kwh', 'prod_kwh_sans')}

    def test_parti_sans_ville_figee_ne_recoit_pas_la_ville_du_profil(self):
        """Un devis parti ne change pas de ville : réenregistré à l'identique, ni titre ni production."""
        from apps.ventes.domain.pipeline import rafraichir_etudes
        site = {'ville': 'Agadir'}
        for statut in ('envoye', 'accepte'):
            with self.subTest(statut=statut):
                devis = self._parti_sans_ville_figee(statut, 'main ' + statut, site=site)
                avant = self._imprime_ville(devis)
                if statut == 'envoye':
                    self._reenregistrer(devis, site=site)
                else:  # ses lignes sont figées : seul un recalcul des études l'atteint
                    rafraichir_etudes(devis)
                devis = Devis.objects.get(pk=devis.pk)
                self.assertNotIn('ville_calcul', devis.etude_params)
                self.assertEqual(self._imprime_ville(devis), avant)

    def _lu(self, devis):
        """Ce que le client lit (ville, production, économie) et la ville donnée aux études."""
        from apps.crm.selectors import site_location_for_devis
        devis = Devis.objects.get(pk=devis.pk)
        return (site_location_for_devis(devis)['site_ville'], self._imprime_ville(devis), self._chiffres(devis))

    def test_parti_residentiel_ou_agricole_ne_lit_pas_la_ville_du_profil(self):
        """Lu puis réenregistré à l'identique, un devis parti sans ville figée se rend comme sans ``site``."""
        for marche in ('residentiel', 'agricole'):
            for statut in ('envoye', 'accepte', 'refuse', 'expire'):
                with self.subTest(marche=marche, statut=statut):
                    devis = self._parti_sans_ville_figee(statut, marche + statut, marche=marche)
                    avant = self._lu(devis)
                    self.assertIsNone(avant[0])
                    site = {'ville': 'Agadir'}
                    Devis.objects.filter(pk=devis.pk).update(etude_params=dict(devis.etude_params, site=site))
                    self.assertEqual(self._lu(devis), avant)
                    if statut == 'envoye':  # les autres statuts ont leurs lignes figées
                        apres = self._reenregistrer(devis, site=site)
                        self.assertNotIn('ville_calcul', apres.etude_params)
                        self.assertEqual(self._lu(apres), avant)

    def test_brouillon_residentiel_ou_agricole_lit_la_ville_du_profil(self):
        from apps.crm.selectors import site_location_for_devis
        for marche in ('residentiel', 'agricole'):
            with self.subTest(marche=marche):
                devis = self._parti_sans_ville_figee(
                    'brouillon', 'brouillon ' + marche, marche=marche, site={'ville': 'Agadir'})
                self.assertEqual(site_location_for_devis(devis)['site_ville'], 'Agadir')
                apres = self._reenregistrer(devis, site={'ville': 'Agadir'})
                self.assertEqual(apres.etude_params.get('ville_calcul'), {'ville': 'Agadir', 'reference': 'Agadir'})

    def test_parti_ville_figee_sans_bloc_horaire_reenregistre_ne_change_rien(self):
        """Lead retiré du brouillon après le chiffrage C&I, puis résidentiel et envoyé : ville figée, aucun bloc
        horaire. Le réenregistrement ne calcule pas ce bloc et ne réécrit pas la ville."""
        figee = {'ville': 'Douar X', 'reference': 'Agadir'}
        devis = self._parti_sans_ville_figee('envoye', 'sans bloc', marche='residentiel', site={'ville': 'Agadir'})
        Devis.objects.filter(pk=devis.pk).update(etude_params=dict(devis.etude_params, ville_calcul=figee))
        avant = self._lu(devis)
        apres = self._reenregistrer(devis, site={'ville': 'Agadir'})
        self.assertNotIn('etude_horaire', apres.etude_params)
        self.assertEqual(apres.etude_params['ville_calcul'], figee)
        self.assertEqual(self._lu(apres), avant)

    def test_parti_residentiel_le_vendeur_choisit_une_ville_elle_chiffre(self):
        devis = self._parti_sans_ville_figee('envoye', 'choix res', marche='residentiel')
        apres = self._reenregistrer(devis, site={'ville': 'Agadir'})
        self.assertIn('etude_horaire', apres.etude_params)
        chiffres = self._chiffres(apres)
        self.assertEqual(self._chiffres(self._reenregistrer(apres, site={'ville': 'Agadir'})), chiffres)

    def test_parti_sans_ville_figee_le_vendeur_choisit_une_ville(self):
        devis = self._parti_sans_ville_figee('envoye', 'choix')
        apres = self._reenregistrer(devis, site={'ville': 'Agadir'})
        self.assertEqual(apres.etude_params.get('ville_calcul'), {'ville': 'Agadir', 'reference': 'Agadir'})
        self.assertEqual(self._imprime_ville(apres)['client_city'], 'Agadir')
        apres = self._reenregistrer(apres, site={'ville': 'Casablanca'})  # puis il la corrige
        self.assertEqual(self._imprime_ville(apres)['client_city'], 'Casablanca')

    def test_brouillon_sans_ville_figee_consigne_la_ville_du_profil(self):
        devis = self._parti_sans_ville_figee('brouillon', 'brouillon', site={'ville': 'Agadir'})
        apres = self._reenregistrer(devis, site={'ville': 'Agadir'})
        self.assertEqual(apres.etude_params.get('ville_calcul'), {'ville': 'Agadir', 'reference': 'Agadir'})

    def _chiffres(self, devis):
        from apps.ventes.quote_engine.builder import build_quote_data
        data = build_quote_data(Devis.objects.get(pk=devis.pk))
        return {
            'productible': (data.get('hypotheses') or {}).get(
                'productible_kwh_kwc'),
            'prod_kwh': data.get('prod_kwh'),
            'economie': (data.get('savings_method') or {}).get('economie'),
            'roi_s': data.get('roi_s'),
        }

    def _changer_reglages(self):
        from apps.parametres.models import CompanyProfile
        from apps.parametres.models_tariff import TariffSettings
        profil = CompanyProfile.get(self.company)
        profil.productible_kwh_kwc = 1200
        profil.save()
        tarif = TariffSettings.get(company=self.company)
        tarif.redevance_compteur_mad_mois = Decimal('120')
        tarif.save()

    def _devis_sans_bloc_horaire(self, statut):
        """Sans ``rafraichir_etudes`` : aucun bloc ``etude_horaire`` rangé. Un
        bloc rangé fixe ``prod_kwh`` à lui seul, quels que soient les réglages :
        le chemin qui les lit à chaque rendu (celui d'ADVS1) ne serait pas
        exercé et ces trois tests ne prouveraient rien."""
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(self.company)
        profil.productible_kwh_kwc = None
        profil.save()
        _lead, devis = self._devis('Casablanca', '', statut=statut)
        return devis

    def _assert_sans_bloc_horaire(self, devis):
        etude = Devis.objects.get(pk=devis.pk).etude_params or {}
        self.assertNotIn('etude_horaire', etude)

    def test_envoye_garde_productible_et_redevance_figes(self):
        """ADVS1 — rouge si le rendu relit ``tariff_for`` vivant."""
        from apps.ventes.domain.envoi import mark_devis_sent
        devis = self._devis_sans_bloc_horaire('brouillon')
        mark_devis_sent(devis=devis, user=self.user)
        self._assert_sans_bloc_horaire(devis)
        avant = self._chiffres(devis)
        self.assertNotEqual(avant['productible'], 1200)
        self._changer_reglages()
        self.assertEqual(self._chiffres(devis), avant)

    def test_brouillon_suit_les_reglages_du_jour(self):
        devis = self._devis_sans_bloc_horaire('brouillon')
        self._assert_sans_bloc_horaire(devis)
        avant = self._chiffres(devis)
        self._changer_reglages()
        self.assertNotEqual(self._chiffres(devis)['prod_kwh'], avant['prod_kwh'])

    def test_envoye_sans_instantane_suit_les_reglages_du_jour(self):
        """Un envoyé d'AVANT le gel se rend comme hier (aucun instantané)."""
        devis = self._devis_sans_bloc_horaire('envoye')
        self._assert_sans_bloc_horaire(devis)
        avant = self._chiffres(devis)
        self._changer_reglages()
        self.assertNotEqual(self._chiffres(devis)['prod_kwh'], avant['prod_kwh'])

    # ── Lot 69 (ville-inconnue) — hors table, l'ancre tracée ; jamais Casablanca en silence ──
    INSTANT = datetime(2026, 12, 24, 9, 0, tzinfo=timezone.utc)
    #: Productible annuel à 20° de l'ancre (somme arrondie de ``PRODUCTIBLE_MENSUEL_VILLE``).
    OUARZAZATE, BOUZNIKA, CASABLANCA = 1848, 1676, 1651

    def _hors_table(self, ville, statut='brouillon', envoye_le=None, gps=None):
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(self.company)
        profil.productible_kwh_kwc = None
        profil.save()
        lead, devis = self._devis(ville, '', statut=statut)
        if gps:
            Lead.objects.filter(pk=lead.pk).update(gps_lat=gps[0], gps_lng=gps[1])
        if envoye_le:
            Devis.objects.filter(pk=devis.pk).update(date_envoi=envoye_le)
        return lead, Devis.objects.get(pk=devis.pk)

    def _imprime(self, devis, instant=None):
        with mock.patch('apps.ventes.selectors_deploiement._instant_en_service', return_value=instant):
            chiffres = self._chiffres(devis)
        return chiffres['productible'], chiffres['prod_kwh']

    def _attendu(self, productible):
        from apps.ventes.quote_engine.pricing import PRODUCTION_DERATE
        return productible, round(5.5 * productible * PRODUCTION_DERATE)

    def test_ville_hors_table_lit_le_productible_de_son_ancre(self):
        for ville, attendu in (('Ouarzazate', self.OUARZAZATE), ('Skhirat', self.BOUZNIKA),
                               ('Casablanca', self.CASABLANCA), ('Settat', self.CASABLANCA)):
            with self.subTest(ville=ville):
                _lead, devis = self._hors_table(ville)
                self.assertEqual(self._imprime(devis), self._attendu(attendu))

    def test_ville_illisible_suit_le_point_gps_du_lead(self):
        _lead, devis = self._hors_table('Xyzzyville', gps=(Decimal('30.92'), Decimal('-6.89')))
        self.assertEqual(self._imprime(devis), self._attendu(self.OUARZAZATE))

    def test_un_devis_envoye_avant_la_mise_en_service_ne_change_pas(self):
        """Portée « nouveaux rendus seulement » : envoyé (ou accepté) avant l'instant réel, ou instant
        non posé, le chiffre imprimé reste celui d'hier ; envoyé depuis, il garde l'ancre qu'il a
        imprimée. Mutant « tous les devis » : rouge."""
        avant, apres = self.INSTANT - timedelta(days=3), self.INSTANT + timedelta(days=3)
        for statut in ('envoye', 'accepte'):
            with self.subTest(statut=statut):
                _lead, ancien = self._hors_table('Ouarzazate', statut=statut, envoye_le=avant)
                self.assertEqual(self._imprime(ancien, self.INSTANT), self._attendu(self.CASABLANCA))
                self.assertEqual(self._imprime(ancien, None), self._attendu(self.CASABLANCA))
                _lead, neuf = self._hors_table('Ouarzazate', statut=statut, envoye_le=apres)
                self.assertEqual(self._imprime(neuf, self.INSTANT), self._attendu(self.OUARZAZATE))

    def test_le_productible_de_la_societe_prime_sur_l_ancre(self):
        from apps.parametres.models import CompanyProfile
        _lead, devis = self._hors_table('Ouarzazate')
        profil = CompanyProfile.get(self.company)
        profil.productible_kwh_kwc = 1200
        profil.save()
        self.assertEqual(self._imprime(devis), self._attendu(1200))

    def test_l_envoi_fige_l_ancre_lue_sur_le_point_gps(self):
        """Déplacer le point du lead après l'envoi ne change plus la production du devis envoyé."""
        from apps.ventes.domain.envoi import mark_devis_sent
        lead, devis = self._hors_table('Xyzzyville', gps=(Decimal('30.92'), Decimal('-6.89')))
        mark_devis_sent(devis=devis, user=self.user)
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['ville_calcul']['ancre_gps'], 'ouarzazate')
        instant = devis.date_envoi - timedelta(days=1)
        Lead.objects.filter(pk=lead.pk).update(gps_lat=Decimal('35.76'), gps_lng=Decimal('-5.83'))
        self.assertEqual(self._imprime(devis, instant), self._attendu(self.OUARZAZATE))

    def _alerte(self, devis):
        from apps.ventes.serializers import DevisSerializer
        return DevisSerializer(devis).data['alerte_ville_production']

    def test_l_ecran_interne_dit_la_ville_de_reference(self):
        for ville, phrase in (
                ('Skhirat', 'Production estimée sur Bouznika, ville du lead « Skhirat » non reconnue : '
                            'corrigez la ville de la fiche.'),
                ('Xyzzyville', 'Production estimée sur Casablanca, ville du lead « Xyzzyville » non reconnue : '
                               'corrigez la ville de la fiche ou posez le point GPS (envoi bloqué d’ici là).'),
                ('', 'Production estimée sur Casablanca, ville du lead non renseignée : '
                     'renseignez la ville de la fiche.')):
            with self.subTest(ville=ville):
                _lead, devis = self._hors_table(ville)
                self.assertEqual(self._alerte(devis), {
                    'code': 'ville_reference', 'champ_lead': 'ville', 'message': phrase})
        for ville in ('Ouarzazate', 'Casablanca', 'Settat'):
            with self.subTest(ville=ville):
                self.assertIsNone(self._alerte(self._hors_table(ville)[1]))
        self.assertIsNone(self._alerte(self._hors_table('Skhirat', statut='envoye')[1]))

    def test_portee_ville_ancree(self):
        from apps.ventes.domain import regles_calcul as RC
        avant, apres = self.INSTANT - timedelta(days=1), self.INSTANT + timedelta(days=1)

        def ouverte(devis, instant=self.INSTANT):
            with mock.patch.object(RC, 'instant_ville_ancree', return_value=instant):
                return RC.ville_ancree_ouverte(devis)

        def devis(**champs):
            return SimpleNamespace(**dict({'statut': 'envoye', 'date_envoi': None, 'date_creation': avant}, **champs))
        for ouvert in (None, SimpleNamespace(), devis(statut='brouillon'), devis(date_envoi=apres)):
            self.assertTrue(ouverte(ouvert))
        for ferme in (devis(), devis(date_envoi=avant), devis(statut='accepte'), devis(statut='refuse')):
            self.assertFalse(ouverte(ferme))
        self.assertFalse(ouverte(devis(date_envoi=apres), None))

    def test_le_moteur_de_conception_refuse_une_ville_illisible_en_nommant_le_champ(self):
        from apps.ventes.conception.moteur import calculer_conception, refus_localisation
        lead, _devis = self._hors_table('Xyzzyville')
        refus = calculer_conception(Lead.objects.get(pk=lead.pk), self.company).refus
        self.assertEqual((refus['code'], refus['champ']), ('localisation_inconnue', 'ville'))
        self.assertEqual(refus['message'], 'Ville du lead « Xyzzyville » non reconnue : corrigez la ville '
                                           'de la fiche ou posez le point GPS.')
        for ville, gps in (('Ouarzazate', None), ('Skhirat', None),
                           ('Xyzzyville', (Decimal('30.92'), Decimal('-6.89')))):
            with self.subTest(ville=ville, gps=gps):
                lead, _devis = self._hors_table(ville, gps=gps)
                self.assertIsNone(refus_localisation(Lead.objects.get(pk=lead.pk)))
        self.assertIsNone(refus_localisation(lead, situe_par_la_pose=True))
