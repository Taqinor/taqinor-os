"""
Tests for collision-proof reference numbering (apps.ventes.utils.references).

Reproduces the production crash: count-based numbering generated
DEV-202606-0002 while that reference already existed (the count and the
highest used number drift apart when documents are deleted), raising an
IntegrityError on "Créer le devis".

Run:
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_references -v 2
"""
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from django.utils import timezone

from apps.crm.models import Client, Lead
from apps.crm.tests_fiche_exemple import NUMERO, URL, SocleExemple
from apps.roles.models import Role
from apps.stock.models import Produit
from apps.ventes import services, selectors_cadence, selectors_publicite
from apps.ventes.bi_datasets import devis_queryset
from apps.ventes.domain.catalogue_events import (
    resynchroniser_devis_pour_produit)
from apps.ventes.domain.envoi import mark_devis_sent
from apps.ventes.email_service import send_document_email
from apps.ventes.models import Devis, BonCommande, Facture, LigneDevis, ShareLink
from apps.ventes.utils.company_settings import doc_prefix
from apps.ventes.utils.references import next_reference, create_with_reference
from core.conflit_etat import ConflitEtat
from core.events import devis_accepted

User = get_user_model()

MONTH = timezone.now().strftime('%Y%m')
YEAR = timezone.now().strftime('%Y')


def make_company(slug='test-ref-co'):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': 'Test Ref Co'},
    )
    return company


def make_user(company):
    return User.objects.create_user(
        username='test_ref_user', password='x', role_legacy='responsable',
        company=company,
    )


def make_client(company):
    return Client.objects.create(
        company=company, nom='Ref', prenom='Test',
        email='ref@example.com', telephone='+212600000001', adresse='Rabat',
    )


def make_devis(company, client, reference):
    return Devis.objects.create(
        company=company, reference=reference, client=client,
        statut='brouillon', taux_tva=Decimal('20.00'),
    )


class TestNextReference(TestCase):
    def setUp(self):
        self.company = make_company()
        self.client_obj = make_client(self.company)

    def test_starts_at_one_on_empty_table(self):
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company), f'DEV-{MONTH}-0001')

    def test_uses_highest_existing_number_not_the_count(self):
        # One single row numbered -0002 : the count (1) would regenerate
        # -0002 and crash — the fix must return -0003.
        make_devis(self.company, self.client_obj, f'DEV-{MONTH}-0002')
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company), f'DEV-{MONTH}-0003')

    def test_clears_gaps_and_large_numbers(self):
        make_devis(self.company, self.client_obj, f'DEV-{MONTH}-0001')
        make_devis(self.company, self.client_obj, f'DEV-{MONTH}-0010')
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company), f'DEV-{MONTH}-0011')

    def test_per_company_isolation(self):
        other = make_company(slug='test-ref-other')
        other_client = Client.objects.create(
            company=other, nom='Autre', email='a@example.com',
            telephone='+212600000002', adresse='Fès',
        )
        make_devis(other, other_client, f'DEV-{MONTH}-0042')
        # The other company's numbers must not leak into ours.
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company), f'DEV-{MONTH}-0001')

    def test_each_model_numbers_independently(self):
        make_devis(self.company, self.client_obj, f'DEV-{MONTH}-0005')
        self.assertEqual(
            next_reference(BonCommande, 'BC', self.company), f'BC-{MONTH}-0001')
        self.assertEqual(
            next_reference(Facture, 'FAC', self.company), f'FAC-{MONTH}-0001')


class TestNumberingOptions(TestCase):
    """D3 — padding width + reset period are configurable; defaults unchanged."""

    def setUp(self):
        self.company = make_company()
        self.client_obj = make_client(self.company)

    def test_default_keywords_match_historical(self):
        # Explicit defaults must produce the exact historical monthly/4-pad form.
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company, padding=4, period='monthly'),
            f'DEV-{MONTH}-0001')

    def test_custom_padding(self):
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company, padding=6),
            f'DEV-{MONTH}-000001')

    def test_yearly_period(self):
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company, period='yearly'),
            f'DEV-{YEAR}-0001')

    def test_continuous_period_has_no_date_segment(self):
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company, period='none'),
            'DEV-0001')

    def test_continuous_increments_within_its_own_bucket(self):
        make_devis(self.company, self.client_obj, 'DEV-0007')
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company, period='none'),
            'DEV-0008')

    def test_yearly_increments_within_its_own_bucket(self):
        make_devis(self.company, self.client_obj, f'DEV-{YEAR}-0003')
        self.assertEqual(
            next_reference(Devis, 'DEV', self.company, period='yearly'),
            f'DEV-{YEAR}-0004')


class TestNumberingConfigResolution(TestCase):
    """numbering_config merges editable prefix + padding/reset with defaults."""

    def setUp(self):
        self.company = make_company()

    def test_defaults_when_nothing_edited(self):
        from apps.ventes.utils.company_settings import numbering_config
        cfg = numbering_config(self.company, 'devis')
        self.assertEqual(cfg, {'prefix': 'DEV', 'padding': 4, 'period': 'monthly'})

    def test_reads_edited_padding_and_reset(self):
        from apps.parametres.models import CompanyProfile
        from apps.ventes.utils.company_settings import numbering_config
        prof = CompanyProfile.get(company=self.company)
        prof.doc_prefixes = {'facture': 'FACT'}
        prof.doc_numbering = {'facture': {'padding': 5, 'reset': 'yearly'}}
        prof.save(update_fields=['doc_prefixes', 'doc_numbering'])
        cfg = numbering_config(self.company, 'facture')
        self.assertEqual(cfg, {'prefix': 'FACT', 'padding': 5, 'period': 'yearly'})

    def test_invalid_reset_falls_back_to_monthly(self):
        from apps.parametres.models import CompanyProfile
        from apps.ventes.utils.company_settings import numbering_config
        prof = CompanyProfile.get(company=self.company)
        prof.doc_numbering = {'devis': {'padding': 0, 'reset': 'weekly'}}
        prof.save(update_fields=['doc_numbering'])
        cfg = numbering_config(self.company, 'devis')
        # padding < 1 clamps to 1; unknown reset falls back to monthly.
        self.assertEqual(cfg['padding'], 1)
        self.assertEqual(cfg['period'], 'monthly')


class TestCreateWithReferenceRetry(TestCase):
    def setUp(self):
        self.company = make_company()
        self.client_obj = make_client(self.company)

    def test_retries_when_a_concurrent_save_steals_the_number(self):
        from django.db import IntegrityError
        calls = {'n': 0}

        def save_fn(ref):
            calls['n'] += 1
            if calls['n'] == 1:
                # Simulate losing the race: a concurrent request committed the
                # same reference first, so our insert hits the unique
                # constraint. The helper must retry instead of crashing.
                raise IntegrityError(
                    'duplicate key value violates unique constraint '
                    '"ventes_devis_company_id_reference_2a3bcb46_uniq"'
                )
            return make_devis(self.company, self.client_obj, ref)

        devis = create_with_reference(Devis, 'DEV', self.company, save_fn)
        self.assertEqual(calls['n'], 2)
        self.assertTrue(devis.reference.startswith(f'DEV-{MONTH}-'))

    def test_non_reference_integrity_errors_are_not_swallowed(self):
        from django.db import IntegrityError

        def save_fn(ref):
            raise IntegrityError('null value in column "client_id"')

        with self.assertRaises(IntegrityError):
            create_with_reference(Devis, 'DEV', self.company, save_fn)


class TestDevisCreateApiNoCollision(TestCase):
    """End-to-end repro of the founder's crash, through the real endpoint."""

    def setUp(self):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.api = APIClient()
        token = str(AccessToken.for_user(self.user))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def _create(self):
        return self.api.post('/api/django/ventes/devis/', {
            'client': self.client_obj.id,
            'statut': 'brouillon',
            'taux_tva': '20.00',
            'remise_globale': '0',
        }, format='json')

    def test_create_succeeds_when_next_number_already_taken(self):
        # The exact production scenario: a quote already sits at -0002
        # while only one row exists (count+1 would regenerate -0002).
        make_devis(self.company, self.client_obj, f'DEV-{MONTH}-0002')
        resp = self._create()
        self.assertEqual(resp.status_code, 201, resp.data)
        ref = Devis.objects.get(pk=resp.data['id']).reference
        self.assertEqual(ref, f'DEV-{MONTH}-0003')

    def test_arbitrary_line_values_persist_exactly(self):
        """A freely-typed price/quantity/discount must be stored and returned
        exactly — no snapping, no drift. 1453 MAD TTC typed on the screen is
        saved as 1210.83 HT and re-displays as exactly 1453 (x1.2, rounded)."""
        from apps.stock.models import Produit
        resp = self._create()
        self.assertEqual(resp.status_code, 201, resp.data)
        produit = Produit.objects.create(
            company=self.company, nom='Module test', sku='MOD-T',
            prix_vente=Decimal('1'), quantite_stock=10,
        )
        line_resp = self.api.post('/api/django/ventes/devis-lignes/', {
            'devis': resp.data['id'],
            'produit': produit.id,
            'designation': 'Module test',
            'quantite': '3.5',
            'prix_unitaire': '1210.83',   # = htFromTtc(1453) côté écran
            'remise': '12.5',
        }, format='json')
        self.assertEqual(line_resp.status_code, 201, line_resp.data)

        detail = self.api.get(f"/api/django/ventes/devis/{resp.data['id']}/")
        ligne = detail.data['lignes'][0]
        self.assertEqual(str(ligne['prix_unitaire']), '1210.83')
        self.assertEqual(str(ligne['quantite']), '3.50')
        self.assertEqual(str(ligne['remise']), '12.50')
        # Re-displayed TTC = exactly the typed 1453, no dirham of drift
        self.assertEqual(round(float(ligne['prix_unitaire']) * 1.2), 1453)

    def test_several_creates_in_a_row_after_a_deletion(self):
        first = self._create()
        second = self._create()
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)
        # Delete the first — the count shrinks, the max stays.
        Devis.objects.get(pk=first.data['id']).delete()
        third = self._create()
        self.assertEqual(third.status_code, 201, third.data)
        ref = Devis.objects.get(pk=third.data['id']).reference
        self.assertEqual(ref, f'DEV-{MONTH}-0003')


DEVIS = '/api/django/ventes/devis/'
LIGNES = '/api/django/ventes/devis-lignes/'


class DevisExempleTests(SocleExemple):
    """PEM23 — le devis d'essai de la fiche d'exemple : hors série, sans aval,
    sans envoi, hors des chiffres. Un vrai devis sert de témoin."""

    def setUp(self):
        super().setUp()
        for role in Role.objects.filter(company=self.company):
            role.permissions = [*role.permissions, 'ventes_valider',
                                'facturation_voir', 'facturation_creer',
                                'encaisser']
            role.save()
        self.employe.refresh_from_db()
        self.creer()
        self.vrai_lead = Lead.objects.create(
            company=self.company, nom='Vrai', telephone='+212661000001',
            owner=self.employe)

    def poster(self, lead):
        return self.api.post(DEVIS, {
            'lead': lead.pk, 'taux_tva': '20.00', 'remise_globale': '0',
        }, format='json')

    def essai(self, statut=None):
        rep = self.poster(self.lead)
        self.assertEqual(rep.status_code, 201, rep.content)
        devis = Devis.all_objects.get(pk=rep.data['id'])
        LigneDevis.objects.create(
            devis=devis, designation='Module', quantite=10,
            prix_unitaire=Decimal('1000'))
        if statut:
            Devis.all_objects.filter(pk=devis.pk).update(statut=statut)
            devis.refresh_from_db()
        return devis

    def url(self, devis, geste=''):
        return f'{DEVIS}{devis.pk}/{geste}'

    def test_compteur_inchange(self):
        avant = next_reference(Devis, 'DEV', self.company)
        devis = self.essai()
        self.assertEqual(devis.reference, f'EXEMPLE-{devis.pk}')
        self.assertEqual(devis.client_id, self.lead.client_id)
        self.assertEqual(next_reference(Devis, 'DEV', self.company), avant)
        vrai = self.poster(self.vrai_lead)
        self.assertEqual(vrai.status_code, 201, vrai.content)
        self.assertEqual(
            Devis.objects.get(pk=vrai.data['id']).reference, avant)

    def test_prefixe_de_societe_jamais_exemple(self):
        """Une société qui choisirait « EXEMPLE » cacherait ses vrais devis."""
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(self.company)
        profil.doc_prefixes = {'devis': 'EXEMPLE'}
        profil.save()
        self.assertEqual(doc_prefix(self.company, 'devis'), 'DEV')

    def test_acceptation_sans_aval(self):
        devis = self.essai()
        recus, mail.outbox = [], []

        def noter(sender, devis, **kwargs):
            recus.append(devis.reference)
        devis_accepted.connect(noter)
        self.addCleanup(devis_accepted.disconnect, noter)
        etape = Lead.all_objects.get(pk=self.lead.pk).stage
        with mock.patch('apps.publicapi.signals._safe_dispatch') as webhook, \
                mock.patch('apps.notifications.signals._confier_a_l_outbox'
                           ) as notification, \
                self.captureOnCommitCallbacks(execute=True):
            rep = self.api.post(self.url(devis, 'accepter/'),
                                {'nom': 'Essai'}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual((recus, mail.outbox), ([], []))
        webhook.assert_not_called()
        notification.assert_not_called()
        self.assertFalse(devis.installations.exists())
        self.assertFalse(hasattr(devis, 'signature'))
        self.assertFalse(Facture.objects.filter(devis=devis).exists())
        self.assertEqual(
            Lead.all_objects.get(pk=self.lead.pk).stage, etape)

    def sorties(self):
        chef = self.api_de(self.referent)
        bord = chef.get('/api/django/ventes/dashboard/')
        self.assertEqual(bord.status_code, 200, bord.content)
        liste = chef.get(DEVIS)
        self.assertEqual(liste.status_code, 200, liste.content)
        return {
            'tableau': bord.json(), 'liste': liste.json(),
            'jeu': list(devis_queryset(self.company, self.referent)
                        .values_list('reference', flat=True)),
            'suivi': selectors_publicite.devis_view_tracking_segments(
                self.company),
            'expires': selectors_publicite.expired_devis_contacts(
                self.company),
            'signes': selectors_publicite.signed_clients_cross_sell_segments(
                self.company),
            'totaux': selectors_publicite.devis_accepted_totals_by_lead(
                self.company, [self.lead.pk]),
            'valeur': selectors_publicite.devis_value_for_lead(
                self.lead.pk, self.company),
            'cadence': selectors_cadence.devis_action_requise(self.company),
        }

    def test_absent_du_tableau_de_bord(self):
        self.poster(self.vrai_lead)
        avant = self.sorties()
        self.assertEqual(len(avant['jeu']), 1)
        for statut in Devis.Statut.values:
            self.essai(statut)
        apres = self.sorties()
        for sortie, valeur in avant.items():
            with self.subTest(sortie=sortie):
                self.assertEqual(apres[sortie], valeur)

    def test_son_employe_le_voit_sur_sa_fiche_seulement(self):
        devis = self.essai()
        self.assertEqual(self.api.get(self.url(devis)).status_code, 200)
        self.assertEqual(self.api.patch(
            self.url(devis), {'remise_globale': '5'},
            format='json').status_code, 200)

        def ids(params=''):
            corps = self.api.get(DEVIS + params).json()
            return [d['id'] for d in (
                corps['results'] if isinstance(corps, dict) else corps)]
        self.assertEqual(ids(f'?lead={self.lead.pk}'), [devis.pk])
        self.assertEqual(ids(), [])
        collegue = self.api_de(self.compte('coll', 'Commercial responsable'))
        self.assertEqual(collegue.get(self.url(devis)).status_code, 404)
        self.assertNotEqual(collegue.post(
            DEVIS, {'lead': self.lead.pk}, format='json').status_code, 201)

    def test_pdf_par_proposal_porte_exemple(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self.essai()
        LigneDevis.objects.create(
            devis=devis, designation='Onduleur réseau 5 kW', quantite=1,
            prix_unitaire=Decimal('9000'))
        self.assertEqual(build_quote_data(devis)['ref'], devis.reference)
        with mock.patch('apps.ventes.quote_engine.generate_premium_devis_pdf',
                        return_value='cle') as moteur, \
                mock.patch('apps.ventes.utils.pdf.download_pdf',
                           return_value=b'%PDF'):
            rep = self.api.get(self.url(devis, 'proposal/'))
        self.assertEqual(rep.status_code, 200)
        self.assertEqual(moteur.call_args.args[0], devis.pk)
        self.assertIn(devis.reference, rep['Content-Disposition'])

    def test_ni_envoi_ni_lien_ni_facture(self):
        """K22 — chaque porte refuse ; la même garde sert les appels internes."""
        devis = self.essai()
        mail.outbox = []
        for geste in ('envoyer-email', 'whatsapp',
                      'share-link', 'pdf-partage', 'contacter-superieur',
                      'generer-pdf', 'convertir-bc', 'generer-facture',
                      'facturer', 'facturer-complet', 'proforma-pdf',
                      'refuser'):
            with self.subTest(geste=geste):
                rep = self.api.post(self.url(devis, f'{geste}/'), {},
                                    format='json')
                self.assertEqual(rep.status_code, 409, rep.content)
        # PEM24 — l'aperçu est la porte de l'envoi à blanc : il répond, sans
        # lien wa.me ni lien client (et, plus bas, sans ``ShareLink``).
        rep = self.api.post(self.url(devis, 'whatsapp-preview/'), {},
                            format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        self.assertEqual((rep.data['wa_url'], rep.data['url']), (None, None))
        for nom, envoi in (
                ('statut', lambda: mark_devis_sent(
                    devis=devis, user=self.employe)),
                ('email', lambda: send_document_email(
                    devis, to_email='a@example.com', user=self.employe)),
                ('lien', lambda: ShareLink.for_devis(devis))):
            with self.subTest(interne=nom), self.assertRaises(ConflitEtat):
                envoi()
        devis.refresh_from_db()
        self.assertEqual((devis.statut, mail.outbox), ('brouillon', []))
        self.assertFalse(ShareLink.objects.filter(devis=devis).exists())

    def test_webhook_devis_envoye(self):
        """Même un statut posé à la main ne sort rien ; le vrai devis, si."""
        vrai = Devis.objects.get(pk=self.poster(self.vrai_lead).data['id'])
        with mock.patch('apps.publicapi.signals._safe_dispatch') as webhook:
            for devis in (self.essai(), vrai):
                webhook.reset_mock()
                devis.statut = Devis.Statut.ENVOYE
                devis.save()
                self.assertEqual(webhook.called, devis is vrai)

    def test_rien_de_reel_ne_s_y_rattache(self):
        devis = self.essai(Devis.Statut.ACCEPTE)
        for chemin in ('factures', 'bons-commande'):
            with self.subTest(chemin=chemin):
                rep = self.api.post(
                    f'/api/django/ventes/{chemin}/',
                    {'devis': devis.pk, 'client': self.lead.client_id},
                    format='json')
                self.assertIn(rep.status_code, (400, 404, 409), rep.content)
        self.assertFalse(Facture.objects.filter(devis=devis).exists())
        self.assertFalse(BonCommande.objects.filter(devis=devis).exists())

    def test_ne_change_jamais_de_monde(self):
        """Ni l'essai vers une vraie fiche, ni un vrai devis vers l'exemple."""
        devis = self.essai()
        client = make_client(self.company)
        vrai = make_devis(self.company, client, 'DEV-T-1')
        exemple = Lead.all_objects.get(pk=self.lead.pk)
        for objet, champ, valeur in (
                (devis, 'lead', self.vrai_lead), (devis, 'client', client),
                (vrai, 'lead', exemple)):
            with self.subTest(objet=objet.reference, champ=champ):
                relu = Devis.all_objects.get(pk=objet.pk)
                setattr(relu, champ, valeur)
                with self.assertRaises(ConflitEtat):
                    relu.save()
        self.api.patch(self.url(devis), {'lead': self.vrai_lead.pk},
                       format='json')
        devis.refresh_from_db()
        self.assertEqual(devis.lead_id, self.lead.pk)

    def test_retrait_efface_l_essai_seul(self):
        """Un vrai devis d'un lead du même nom et du même numéro reste."""
        jumeau = Lead.objects.create(
            company=self.company, nom=self.lead.nom, telephone=NUMERO,
            owner=self.employe)
        vrai = Devis.objects.get(pk=self.poster(jumeau).data['id'])
        essais = [self.essai(), self.essai(Devis.Statut.ACCEPTE)]
        self.assertEqual(self.api.delete(URL).status_code, 204)
        self.assertFalse(Devis.all_objects.filter(
            pk__in=[d.pk for d in essais]).exists())
        self.assertFalse(Client.all_objects.filter(
            pk=self.lead.client_id).exists())
        vrai.refresh_from_db()
        self.assertEqual(vrai.lead_id, jumeau.pk)

    def test_prix_catalogue_suit_les_vrais_brouillons_seuls(self):
        """Un essai portant le produit n'annule pas la propagation."""
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', prix_vente=Decimal('1000'),
            prix_achat=Decimal('600'), tva=Decimal('20'), quantite_stock=5)
        vrai = Devis.objects.get(pk=self.poster(self.vrai_lead).data['id'])
        lignes = [LigneDevis.objects.create(
            devis=devis, produit=produit, designation='Panneau', quantite=2,
            prix_unitaire=Decimal('1000')) for devis in (vrai, self.essai())]
        produit.prix_vente = Decimal('1200')
        produit.save()
        bilan = resynchroniser_devis_pour_produit(
            produit=produit, company=self.company,
            champs={'prix_vente': ('1000', '1200')})
        for ligne in lignes:
            ligne.refresh_from_db()
        self.assertEqual(
            [ligne.prix_unitaire for ligne in lignes],
            [Decimal('1200'), Decimal('1000')])
        self.assertEqual(bilan['devis_touches'], 1)

    def test_la_route_des_lignes_ignore_l_essai(self):
        """Ni liste, ni lecture, ni écriture : 404, jamais 500."""
        ligne = self.essai().lignes.get()
        vrai = self.poster(self.vrai_lead).data['id']
        temoin = LigneDevis.objects.create(
            devis_id=vrai, designation='Module', quantite=1,
            prix_unitaire=Decimal('1000'))
        autre = self.api_de(self.compte('admin', None, role_legacy='admin'))
        autre.raise_request_exception = False
        for nom, api in (('collègue', autre), ('employé', self.api)):
            with self.subTest(nom):
                rep = api.get(f'{LIGNES}?page_size=100')
                self.assertEqual(rep.status_code, 200, rep.content)
                vus = rep.data['results'] if 'results' in rep.data \
                    else rep.data
                self.assertEqual([li['id'] for li in vus], [temoin.pk])
                url = f'{LIGNES}{ligne.pk}/'
                self.assertEqual(api.get(url).status_code, 404)
                self.assertEqual(api.patch(
                    url, {'quantite': '3'}, format='json').status_code, 404)
                self.assertEqual(api.delete(url).status_code, 404)
        self.assertEqual(
            LigneDevis.objects.get(pk=ligne.pk).quantite, Decimal('10'))

    def test_annuler_l_acceptation_ne_publie_rien(self):
        devis = self.essai(Devis.Statut.ACCEPTE)
        with self.assertRaises(ConflitEtat):
            services.annuler_acceptation(devis=devis, user=self.employe)
