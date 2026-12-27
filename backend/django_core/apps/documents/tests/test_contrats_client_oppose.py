"""L'acte contractuel et son client : opposé au contact, le lien WhatsApp est
rendu et l'opposition est dite ; le chantier passé à un autre client, l'acte de
l'ancien ne se montre plus (sorti de ``test_contrats_api.py``, au mur des 2 000 lignes)."""
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase, TestCase

from apps.documents.contrats import identite_client as IC
from apps.documents.tests import test_contrats_api as base


class ActeClientOpposeTests(TestCase):
    setUp = base.ApiContratsTests.setUp
    _lien_public = base.ApiContratsTests._lien_public

    def test_whatsapp_client_oppose_lien_prepare_et_opposition_dite(self):
        """D-ACTR-12 — client opposé au contact : l'acte (document
        contractuel) se remet quand même, le lien est préparé et tracé, et
        ``client_oppose`` le dit à l'écran. Opposition levée : ``false``."""
        from apps.crm.models import Lead
        acte = base.figer(self.v.acte(base.T.CONTRAT), base.T.EMIS)
        lead = Lead.objects.create(
            company=self.v.company, nom='EXEMPLE', ne_plus_contacter=True)
        base.Installation.objects.filter(pk=self.v.chantier.pk).update(lead=lead)
        fil = self.v.chantier.activites
        for oppose in (True, False):
            with self.subTest(oppose=oppose):
                Lead.objects.filter(pk=lead.pk).update(ne_plus_contacter=oppose)
                r, _chemin = self._lien_public(acte)
                self.assertIs(r.data['client_oppose'], oppose)
                self.assertTrue(r.data['wa_url'].startswith('https://wa.me/'))
        self.assertEqual(
            fil.filter(body__contains='Lien WhatsApp préparé').count(), 2)
        self.assertFalse(fil.filter(body__contains='non envoyé').exists())
        # L'historique garde que l'agent savait : une ligne sur les deux.
        self.assertEqual(fil.filter(
            body__contains='demandé à ne plus être contacté').count(), 1)

    def test_numero_masque_dans_l_historique_comme_sur_la_fiche(self):
        """Défaut attrapé : la ligne « Lien WhatsApp préparé » servait le
        numéro du client à un rôle sans ``client_pii_voir``."""
        from authentication.models import CustomUser
        from apps.roles.models import Role
        acte = base.figer(self.v.acte(base.T.CONTRAT), base.T.EMIS)
        numero = self._lien_public(acte)[0].data['phone'].lstrip('+')
        base_url = f'/api/django/installations/chantiers/{self.v.chantier.pk}/'
        for droits, lu in ((['installation_voir', 'installation_gerer'], False),
                           (['installation_voir', 'installation_gerer',
                             'client_pii_voir'], True)):
            role = Role.objects.create(company=self.v.company, nom=f'Pii {lu}',
                                       permissions=droits)
            lecteur = CustomUser.objects.create_user(
                username=f'pii-{lu}-{self.v.chantier.pk}', password='x',
                company=self.v.company, role=role)
            base.Installation.objects.filter(pk=self.v.chantier.pk).update(
                technicien_responsable=lecteur)
            for route in ('historique/', 'fil/'):
                with self.subTest(route=route, droit=lu):
                    r = base.api(lecteur).get(base_url + route)
                    self.assertEqual(r.status_code, 200)
                    texte = r.content.decode()
                    self.assertIn('Lien WhatsApp préparé', texte)
                    self.assertEqual(numero in texte, lu)


A = {'nom_complet': 'Youssef EL AMRANI', 'cin': 'BE123', 'ice': '', 'telephone': '0661 22 33 44'}
B = {'nom_complet': 'Sara ALAOUI', 'cin': 'K9', 'ice': '', 'telephone': '0655000000'}


class IdentiteFigeeTests(SimpleTestCase):
    """Décision du fondateur (25/12/2026) : un acte figé au nom de A n'est ni
    envoyé à B ni signé par lui (le portail, lui, suit le chantier :
    26/12/2026). Sans base : l'identité figée face à celle du jour."""

    def _autre(self, fige, vif, *, note=None, fiche=2, statut=base.T.EMIS):
        acte = SimpleNamespace(
            statut=statut, contenu={'client': fige}, type=base.T.CONTRAT,
            preuve={} if note is None else {'client_id': note},
            chantier=SimpleNamespace(annule=False, client=SimpleNamespace(pk=fiche)))
        with mock.patch('apps.documents.contrats.contenu._bloc_client', return_value=vif):
            autre = IC.autre_client(acte)
            self.assertEqual(base.L.envoyable(acte), not autre and statut != base.T.BROUILLON)
            self.assertEqual(base.L.signable_a_distance(acte) and base.L.envoyable(acte),
                             statut == base.T.EMIS and not autre)
        return autre

    def test_les_phrases_sont_celles_du_contrat_partage(self):
        self.assertEqual(IC.PHRASES_AUTRE_CLIENT, base.charger_echantillon(
            'dossier_contractuel.json')['phrases_autre_client'])

    def test_un_autre_client_ne_recoit_rien(self):
        for statut in (base.T.EMIS, base.T.SIGNE):
            for note in (1, None):
                with self.subTest(statut=statut, note=note):
                    self.assertTrue(self._autre(A, B, note=note, statut=statut))
        self.assertFalse(self._autre(A, B, statut=base.T.BROUILLON))
        # Deux noms qui ne diffèrent que par une lettre isolée ou un chiffre :
        # deux personnes dès que le téléphone diffère ou manque (constat de l'acceptation du lot 5).
        sans = {'nom_complet': 'Test Client A', 'cin': '', 'ice': '', 'telephone': '0600000001'}
        for autre_nom in ('Test Client B', 'Test Client 2'):
            for tel in ('0600000002', ''):
                with self.subTest(autre_nom=autre_nom, tel=tel):
                    self.assertTrue(self._autre(
                        sans, {**sans, 'nom_complet': autre_nom, 'telephone': tel}, note=1))
        self.assertTrue(self._autre(sans, {**sans, 'nom_complet': 'Test Client B', 'telephone': ''}))
        # Deux homonymes : la CIN tranche.
        self.assertTrue(self._autre(A, {**A, 'cin': 'X1'}, note=1))

    def test_le_meme_client_garde_ses_actes(self):
        sans_cin = {**A, 'cin': ''}
        for cas, fige, vif, note in (
                ('même fiche, nom corrigé', A, B, 2),
                ('fiches fusionnées', A, A, 1),
                ('acte ancien, même nom', sans_cin, {**sans_cin, 'telephone': ''}, None),
                ('acte ancien, nom corrigé, même téléphone', sans_cin,
                 {**sans_cin, 'nom_complet': 'Yousef El Amrani', 'telephone': '+212661223344'}, None),
                ('acte sans nom', {**A, 'nom_complet': ''}, B, None)):
            with self.subTest(cas):
                self.assertFalse(self._autre(fige, vif, note=note))


class ActeAuNomDeLAncienClientTests(TestCase):
    setUp = base.ApiContratsTests.setUp

    def test_ni_whatsapp_ni_page_publique_ni_signature_puis_reemis(self):
        from apps.crm.models import Client
        acte = base.figer(self.v.acte(base.T.CONTRAT), base.T.EMIS)
        jeton = base.L.jeton_public(acte)
        page = base.L.CHEMIN_PUBLIC.format(jeton=jeton) + 'etat/'
        self.assertEqual(self.api.get(page).status_code, 200)
        b = Client.objects.create(company=self.v.company, nom='Alaoui', prenom='Sara',
                                  telephone='+212655000000')
        base.Installation.objects.filter(pk=self.v.chantier.pk).update(client=b)
        self.assertEqual(self.api.get(page).status_code, 404)
        r = self.api.post(base.ACTE.format(acte.pk) + 'whatsapp/', {'langue': 'fr'}, format='json')
        self.assertEqual(r.status_code, 409)
        self.assertIn("ancien client : à réémettre", r.data['detail'])
        ligne = next(a for a in self.api.get(base.DOSSIER.format(
            self.v.chantier.pk)).data['actes'] if a['id'] == acte.pk)
        self.assertIn("Établi au nom de l'ancien client : à réémettre", ligne['avertissements'][0])
        self.assertEqual((ligne['peut_envoyer'], ligne['peut_signer']), (False, False))
        with mock.patch('apps.documents.contrats.rendu.pdf_de', return_value=b'%PDF-1.4 x'):
            r = self.api.post(base.ACTE.format(acte.pk) + 'regenerer/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['contenu']['client']['nom_complet'], 'Sara Alaoui')
        self.assertTrue(r.data['peut_envoyer'])
