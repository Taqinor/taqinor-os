"""N49/N70/N95/N78/N80 — Insights (revenu récurrent, journal d'audit unifié,
coût de revient chantier, analytics). Lecture seule, multi-tenant.

Suit le patron de `tests_reports.py` : une société + un utilisateur
responsable/admin + objets minimaux, puis assertions HTTP 200, forme JSON, et
isolation par société (la donnée d'une 2e société n'est jamais renvoyée).
"""
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client, Lead, LeadActivity
from apps.installations.models import Installation
from apps.sav.models import ContratMaintenance
from apps.ventes.models import (
    Devis, LigneDevis, Facture, LigneFacture, PlanCommission,
)
from apps.stock.models import Produit
from apps.parametres.models import CompanyProfile

User = get_user_model()

BASE = '/api/django/reporting/insights'


def _ligne_au_cout_saisi(devis, sku):
    """D5 — une ligne dont le produit a un prix d'achat : coût complet."""
    produit = Produit.objects.create(
        company=devis.company, nom=f'Kit {sku}', sku=sku,
        prix_vente=Decimal('10'), prix_achat=Decimal('6'), quantite_stock=0)
    LigneDevis.objects.create(
        devis=devis, produit=produit, designation=produit.nom,
        quantite=Decimal('1'), prix_unitaire=Decimal('10'))


class InsightsBase(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='ins-co', defaults={'nom': 'Ins Co'})[0]
        self.other = Company.objects.get_or_create(
            slug='ins-other', defaults={'nom': 'Ins Other'})[0]
        self.user = User.objects.create_user(
            username='ins_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')


class TestRecurringRevenue(InsightsBase):
    def test_shape_and_scope(self):
        client = Client.objects.create(company=self.company, nom='C1')
        other_client = Client.objects.create(company=self.other, nom='CX')
        ContratMaintenance.objects.create(
            company=self.company, client=client, periodicite='mensuel',
            date_debut=date.today(), prix=Decimal('1200'), actif=True)
        ContratMaintenance.objects.create(
            company=self.company, client=client, periodicite='annuel',
            date_debut=date.today(), prix=Decimal('600'), actif=False)
        ContratMaintenance.objects.create(
            company=self.other, client=other_client, periodicite='mensuel',
            date_debut=date.today(), prix=Decimal('9999'), actif=True)

        resp = self.api.get(f'{BASE}/recurring-revenue/')
        self.assertEqual(resp.status_code, 200)
        for key in ('monthly_total', 'annual_total', 'active_count',
                    'lapsed_count', 'upcoming', 'contracts'):
            self.assertIn(key, resp.data)
        # Société courante : 1 actif, 1 lapsed ; la 2e société est exclue.
        self.assertEqual(resp.data['active_count'], 1)
        self.assertEqual(resp.data['lapsed_count'], 1)
        # Mensuel 1200/mois → mensuel équivalent 1200, annuel 14400.
        self.assertEqual(Decimal(resp.data['monthly_total']), Decimal('1200'))
        self.assertEqual(Decimal(resp.data['annual_total']), Decimal('14400'))
        # xlsx.
        x = self.api.get(f'{BASE}/recurring-revenue/?export=xlsx')
        body = b''.join(x.streaming_content) if x.streaming else x.content
        self.assertTrue(body.startswith(b'PK'))

    def _lire_comme(self, nom, suffixe='', permissions=None):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        role, _ = Role.objects.get_or_create(
            company=self.company, nom=nom, defaults={'permissions': list(
                permissions or dict(CANONICAL_SYSTEM_ROLES)[nom])})
        user, _ = User.objects.get_or_create(
            username=f'recurrent-{nom}',
            defaults={'company': self.company, 'role': role})
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api.get(f'{BASE}/recurring-revenue/{suffixe}')

    def test_sans_droit_aux_prix_de_vente_refuse(self):
        """D-ACAL-165 — le prix d'un contrat est un prix de VENTE : sans
        `prix_vente_voir`, 403 au JSON et au classeur, même avec le droit
        d'export ; les rôles qui voient les prix gardent le rapport."""
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        client = Client.objects.create(company=self.company, nom='C-SECRET')
        ContratMaintenance.objects.create(
            company=self.company, client=client, periodicite='mensuel',
            date_debut=date.today(), prix=Decimal('1234'), actif=True)
        tr = list(dict(CANONICAL_SYSTEM_ROLES)['Technicien responsable'])
        exportateur = tr + ['reporting_export']
        for nom, droits in (('Technicien', None),
                            ('Technicien responsable', None),
                            ('Technicien exportateur', exportateur)):
            for suffixe in ('', '?export=xlsx', '?export=xlsx&sortie=donnees'):
                with self.subTest(role=nom, suffixe=suffixe):
                    resp = self._lire_comme(nom, suffixe, droits)
                    self.assertEqual(resp.status_code, 403,
                                     getattr(resp, 'data', resp))
                    self.assertNotIn(b'1234', resp.content)
                    self.assertNotIn(b'C-SECRET', resp.content)
        for nom in ('Directeur', 'Commercial responsable', 'Commercial'):
            with self.subTest(role=nom):
                resp = self._lire_comme(nom)
                self.assertEqual(resp.status_code, 200)
                self.assertEqual(
                    Decimal(resp.data['contracts'][0]['prix']),
                    Decimal('1234'))


class TestAuditLog(InsightsBase):
    def setUp(self):
        # ADRG69 — le journal exige `journal_activite_voir` : le compte du
        # patron porte le rôle LIVRÉ Directeur (le compte hérité ne l'a pas).
        super().setUp()
        self.user.role = self._role_livre('Directeur')
        self.user.save(update_fields=['role'])

    def _role_livre(self, nom):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        return Role.objects.create(
            company=self.company, nom=nom,
            permissions=list(dict(CANONICAL_SYSTEM_ROLES)[nom]))

    def test_coordonnees_du_lead_masquees_comme_dans_sa_fiche(self):
        """CRX19 — le journal rend l'avant / après d'une coordonnée du lead
        comme l'historique de sa fiche : « ••• » sans `client_pii_voir`, en
        clair avec ; à l'écran et au classeur. Rien n'est réécrit en base."""
        from io import BytesIO

        from openpyxl import load_workbook

        from apps.parametres.models import SettingsAuditLog
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS,
        )
        lead = Lead.objects.create(company=self.company, nom='LPII')
        secrets = ('0612345678', '0698765432', 'lead.secret@exemple.ma',
                   '0655443322', '12 rue Cachée')
        for champ, libelle, avant, apres in (
                ('telephone', 'Téléphone', secrets[0], secrets[1]),
                ('email', 'Email', '', secrets[2]),
                ('whatsapp', 'WhatsApp', secrets[3], ''),
                ('adresse', 'Adresse', '', secrets[4]),
                ('stage', 'Étape', 'Nouveau', 'Contacté')):
            LeadActivity.objects.create(
                company=self.company, lead=lead, kind='modification',
                field=champ, field_label=libelle,
                old_value=avant, new_value=apres)
        SettingsAuditLog.objects.create(
            company=self.company, user=self.user, section='Société',
            field='email', field_label='Email société',
            old_value='', new_value='contact@societe.ma')
        en_base = list(lead.activites.order_by('pk').values_list(
            'old_value', 'new_value'))

        for nom, droits, lisible in (
                ('Directeur', DIRECTEUR_PERMISSIONS, True),
                ('Commercial avec journal',
                 COMMERCIAL_PERMISSIONS + ['journal_activite_voir', 'reporting_export'], True),
                ('Directeur sans coordonnées',
                 [c for c in DIRECTEUR_PERMISSIONS if c != 'client_pii_voir'], False),
                ('Commercial sans coordonnées',
                 [c for c in COMMERCIAL_PERMISSIONS if c != 'client_pii_voir']
                 + ['journal_activite_voir', 'reporting_export'], False)):
            role = Role.objects.create(
                company=self.company, nom=f'PII {nom}',
                permissions=sorted(set(droits)))
            api = APIClient()
            api.force_authenticate(User.objects.create_user(
                username=f'pii-{role.pk}', password='x', company=self.company,
                role=role))
            with self.subTest(role=nom, sortie='écran'):
                resp = api.get(f'{BASE}/audit-log/')
                self.assertEqual(resp.status_code, 200, resp.content)
                ecran = [i['summary'] for i in resp.data['items']]
                for secret in secrets:
                    self.assertEqual(
                        secret in ' | '.join(ecran), lisible, ecran)
                self.assertIn('Étape : Nouveau → Contacté', ecran)
                self.assertIn('Email société : ∅ → contact@societe.ma', ecran)
                if not lisible:
                    self.assertIn('Téléphone : ••• → •••', ecran)
                    self.assertIn('Email : ∅ → •••', ecran)
            with self.subTest(role=nom, sortie='classeur'):
                x = api.get(f'{BASE}/audit-log/?export=xlsx')
                self.assertEqual(x.status_code, 200)
                brut = b''.join(x.streaming_content) if x.streaming else x.content
                texte = ' | '.join(
                    str(c) for f in load_workbook(BytesIO(brut))
                    for ligne in f.iter_rows(values_only=True) for c in ligne)
                for secret in secrets:
                    self.assertEqual(secret in texte, lisible, texte)
        self.assertEqual(
            list(lead.activites.order_by('pk').values_list(
                'old_value', 'new_value')), en_base)

    def test_commercial_sans_journal_activite_voir_refuse(self):
        """ADRG69 (C-ADRG-018) — Commercial livré : 403 au JSON et à
        l'export ; Directeur livré : 200."""
        lead = Lead.objects.create(company=self.company, nom='LJ', stage='CONTACTED')
        LeadActivity.objects.create(
            company=self.company, lead=lead, kind='note', body='n', user=self.user)
        commercial = User.objects.create_user(
            username='ins_com', password='x', company=self.company,
            role=self._role_livre('Commercial'))
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(commercial)}')
        for url in (f'{BASE}/audit-log/', f'{BASE}/audit-log/?export=xlsx'):
            self.assertEqual(api.get(url).status_code, 403, url)
        self.assertEqual(self.api.get(f'{BASE}/audit-log/').status_code, 200)

    def test_unified_feed_and_scope(self):
        # stage CONTACTED (pas NEW) : la note ne déclenche pas l'auto-avance QJ7
        # (qui ajouterait une activité « modification ») — le feed reste focalisé.
        lead = Lead.objects.create(company=self.company, nom='L1', stage='CONTACTED')
        LeadActivity.objects.create(
            company=self.company, lead=lead, kind='note',
            body='Appel passé', user=self.user)
        # Donnée d'une autre société : doit être exclue.
        other_lead = Lead.objects.create(
            company=self.other, nom='LX', stage='NEW')
        LeadActivity.objects.create(
            company=self.other, lead=other_lead, kind='note',
            body='Secret', user=None)

        resp = self.api.get(f'{BASE}/audit-log/')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('items', resp.data)
        self.assertEqual(resp.data['count'], 1)
        item = resp.data['items'][0]
        for key in ('date', 'user', 'type', 'type_label', 'object_ref',
                    'summary'):
            self.assertIn(key, item)
        self.assertEqual(item['type'], 'lead')
        self.assertEqual(item['user'], 'ins_admin')

        # Filtre par type inexistant → flux vide.
        empty = self.api.get(f'{BASE}/audit-log/?type=parametres')
        self.assertEqual(empty.data['count'], 0)
        # xlsx.
        x = self.api.get(f'{BASE}/audit-log/?export=xlsx')
        body = b''.join(x.streaming_content) if x.streaming else x.content
        self.assertTrue(body.startswith(b'PK'))

    def test_limit_illisible_400_et_cf_group_by_vide_400(self):
        """ERR-ENF11-FUZZ-REPORTING — ``limit=abc`` n'est plus avalé en 200 ;
        ``cf-group-by`` sans module ni code = 400."""
        resp = self.api.get(f'{BASE}/audit-log/?limit=abc')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('limit', resp.data)
        self.assertEqual(
            self.api.get(f'{BASE}/audit-log/?limit=5').status_code, 200)
        # api-fuzz full 24/10 : ``limit`` vide et ``since`` illisible = 400
        # (ils retombaient en silence sur le défaut) ; ``since`` vide = 200.
        for requete in ('?limit=', '?since=abc', '?since=2026-1-5',
                        '?limit=5&limit=6'):
            resp = self.api.get(f'{BASE}/audit-log/{requete}')
            self.assertEqual(resp.status_code, 400, (requete, resp.data))
        self.assertEqual(
            self.api.get(f'{BASE}/audit-log/?since=').status_code, 200)
        vide = self.api.get(f'{BASE}/cf-group-by/?module=&code=')
        self.assertEqual(vide.status_code, 400)

    def test_deep_link_object_ref(self):
        # N83 (L16) — chaque ligne porte object_type + object_id pour lier vers
        # la fiche concernée (lead/devis/chantier/ticket).
        lead = Lead.objects.create(company=self.company, nom='Linkable',
                                   stage='NEW')
        LeadActivity.objects.create(
            company=self.company, lead=lead, kind='note',
            body='Note', user=self.user)
        resp = self.api.get(f'{BASE}/audit-log/?type=lead')
        self.assertEqual(resp.status_code, 200)
        item = resp.data['items'][0]
        self.assertEqual(item['object_type'], 'lead')
        self.assertEqual(item['object_id'], lead.id)

    def test_field_change_format_consistent(self):
        # N83 (L16) — un changement de champ du chatter ET un changement de
        # réglage rendent le MÊME format « champ : ancien → nouveau ».
        from apps.parametres.models import SettingsAuditLog
        lead = Lead.objects.create(company=self.company, nom='L2', stage='NEW')
        LeadActivity.objects.create(
            company=self.company, lead=lead, kind='modification',
            field='stage', field_label='Étape', old_value='NEW',
            new_value='CONTACTED', user=self.user)
        SettingsAuditLog.objects.create(
            company=self.company, section='entreprise', field='nom',
            field_label='Nom', old_value='Ancien', new_value='Nouveau',
            user=self.user)
        resp = self.api.get(f'{BASE}/audit-log/')
        self.assertEqual(resp.status_code, 200)
        summaries = [it['summary'] for it in resp.data['items']]
        self.assertIn('Étape : NEW → CONTACTED', summaries)
        self.assertIn('Nom : Ancien → Nouveau', summaries)

    def test_field_change_empty_values(self):
        # Valeurs absentes → symbole ∅ identique des deux côtés.
        from apps.parametres.models import SettingsAuditLog
        SettingsAuditLog.objects.create(
            company=self.company, section='entreprise', field='note',
            field_label='Note', old_value='', new_value='Texte',
            user=self.user)
        resp = self.api.get(f'{BASE}/audit-log/?type=parametres')
        summaries = [it['summary'] for it in resp.data['items']]
        self.assertIn('Note : ∅ → Texte', summaries)


class TestJobCosting(InsightsBase):
    def test_margin_and_scope(self):
        client = Client.objects.create(company=self.company, nom='C1')
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='J-1',
            prix_vente=Decimal('1000'), prix_achat=Decimal('600'),
            quantite_stock=0)
        devis = Devis.objects.create(
            company=self.company, reference='DEV-J1', client=client,
            statut=Devis.Statut.ACCEPTE)
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'))
        Installation.objects.create(
            company=self.company, reference='CH-J1', client=client,
            devis=devis, statut=Installation.Statut.RECEPTIONNE,
            date_reception=date.today(),
            puissance_installee_kwc=Decimal('5'))
        facture = Facture.objects.create(
            company=self.company, reference='FAC-J1', client=client,
            devis=devis, statut=Facture.Statut.EMISE)
        LigneFacture.objects.create(
            facture=facture, produit=produit, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'))

        # Donnée d'une autre société.
        other_client = Client.objects.create(company=self.other, nom='CX')
        Installation.objects.create(
            company=self.other, reference='CH-X', client=other_client,
            statut=Installation.Statut.SIGNE)

        resp = self.api.get(f'{BASE}/job-costing/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['internal'])
        self.assertEqual(len(resp.data['chantiers']), 1)
        row = resp.data['chantiers'][0]
        self.assertEqual(row['ref'], 'CH-J1')
        # Facturé 10×1000 = 10000 ; coût 10×600 = 6000 ; marge 4000.
        self.assertEqual(Decimal(row['invoiced_ht']), Decimal('10000'))
        self.assertEqual(Decimal(row['cost_estimate']), Decimal('6000'))
        self.assertEqual(Decimal(row['margin']), Decimal('4000'))
        self.assertEqual(row['margin_pct'], 40.0)

    def test_deux_options_et_multivilla(self):
        """AANA80 (C-AANA-VER4-030/031) — coût et marge sur les lignes VENDUES :
        option retenue « sans » (11 000, commission 700), ×3 villas (33 000)."""
        from apps.crm import stages
        commercial = User.objects.create_user(
            username='aana80_comm', password='x', role_legacy='responsable',
            company=self.company)
        PlanCommission.objects.create(
            company=self.company, owner=commercial,
            base=PlanCommission.Base.MARGE_INTERNE,
            taux_pct=Decimal('10'), actif=True)
        client = Client.objects.create(company=self.company, nom='C-AANA80')
        lead = Lead.objects.create(company=self.company, nom='L-AANA80',
                                   stage=stages.SIGNED, owner=commercial)

        def devis(ref, lignes, **kw):
            d = Devis.objects.create(
                company=self.company, reference=ref, client=client,
                lead=lead, statut=Devis.Statut.ACCEPTE,
                date_acceptation=date.today(), taux_tva=Decimal('20'), **kw)
            for i, (nom, var, q, pu, pa) in enumerate(lignes):
                p = Produit.objects.create(
                    company=self.company, nom=nom, sku=f'{ref}-{i}-{nom[:6]}',
                    prix_vente=pu, prix_achat=pa, quantite_stock=0)
                LigneDevis.objects.create(
                    devis=d, produit=p, designation=nom, quantite=q,
                    prix_unitaire=pu, variante=var)
            Installation.objects.create(
                company=self.company, reference=f'CH-{ref}', client=client,
                devis=d, statut=Installation.Statut.RECEPTIONNE,
                date_reception=date.today())
            return d

        d1 = devis('AANA80-1', [
            ('Panneau solaire 550W', '', Decimal('10'), Decimal('1000'),
             Decimal('600')),
            ('Onduleur réseau 8 kW injection', 'sans', Decimal('1'),
             Decimal('8000'), Decimal('5000')),
            ('Onduleur hybride 8 kW', 'avec', Decimal('1'), Decimal('12000'),
             Decimal('8000')),
            ('Batterie lithium 10 kWh', 'avec', Decimal('1'),
             Decimal('20000'), Decimal('15000')),
        ], option_acceptee='sans_batterie')
        self._facture(client, d1, 'FAC-AANA80-1', Facture.Statut.EMISE,
                      '18000')
        self.assertEqual(Decimal(Devis.objects.get(pk=d1.pk).total_ht),
                         Decimal('18000'))
        resp = self.api.get(f'{BASE}/job-costing/')
        self.assertEqual(resp.status_code, 200)
        row = next(r for r in resp.data['chantiers']
                   if r['ref'] == 'CH-AANA80-1')
        self.assertEqual(Decimal(row['cost_estimate']), Decimal('11000'))
        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(Decimal(resp.data['rows'][0]['commission']),
                         Decimal('700'))

        devis('AANA80-3', [
            ('Panneau solaire 550W', '', Decimal('10'), Decimal('1000'),
             Decimal('600')),
            ('Onduleur réseau 8 kW injection', '', Decimal('1'),
             Decimal('8333'), Decimal('5000')),
        ], etude_params={'nombre_proprietes': 3})
        resp = self.api.get(f'{BASE}/job-costing/')
        row = next(r for r in resp.data['chantiers']
                   if r['ref'] == 'CH-AANA80-3')
        self.assertEqual(Decimal(row['cost_estimate']), Decimal('33000'))

    def _vente_revisee(self):
        """VNT109 — chantier posé sur la V1 ; la vente vit sur la V2 (les
        factures re-pointées par la révision portent ``devis`` = V2)."""
        client = Client.objects.create(company=self.company, nom='C-VNT109')
        v2 = Devis.objects.create(
            company=self.company, reference='DEV-VNT109-2', client=client,
            statut=Devis.Statut.ACCEPTE, version=2)
        v1 = Devis.objects.create(
            company=self.company, reference='DEV-VNT109-1', client=client,
            statut=Devis.Statut.ACCEPTE, is_active=False, superseded_by=v2)
        Devis.objects.filter(pk=v2.pk).update(version_parent=v1)
        _ligne_au_cout_saisi(v1, 'VNT109-KIT')
        Installation.objects.create(
            company=self.company, reference='CH-VNT109', client=client,
            devis=v1, statut=Installation.Statut.RECEPTIONNE,
            date_reception=date.today())
        return client, v2

    def _facture(self, client, devis, ref, statut, ht):
        return Facture.objects.create(
            company=self.company, reference=ref, client=client, devis=devis,
            statut=statut, montant_ht=Decimal(ht),
            montant_tva=Decimal(ht) / 5, montant_ttc=Decimal(ht) * 6 / 5)

    def _facture_du_chantier(self):
        resp = self.api.get(f'{BASE}/job-costing/')
        self.assertEqual(resp.status_code, 200)
        row = next(r for r in resp.data['chantiers']
                   if r['ref'] == 'CH-VNT109')
        return Decimal(row['invoiced_ht'])

    def test_vnt109_facture_de_la_chaine_emises_seulement(self):
        """Acompte ÉMIS re-pointé sur la V2 ⇒ compté au chantier de la V1 ;
        brouillon de solde ⇒ inchangé ; facture annulée ⇒ exclue."""
        client, v2 = self._vente_revisee()
        self._facture(client, v2, 'FAC-VNT109-1', Facture.Statut.EMISE,
                      '12500')
        self.assertEqual(self._facture_du_chantier(), Decimal('12500'))
        self._facture(client, v2, 'BROUILLON-VNT109-2',
                      Facture.Statut.BROUILLON, '30000')
        self._facture(client, v2, 'FAC-VNT109-3', Facture.Statut.ANNULEE,
                      '7000')
        self.assertEqual(self._facture_du_chantier(), Decimal('12500'))
        resp = self.api.get(f'{BASE}/profitability/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(sum(Decimal(str(r['revenue_ht']))
                             for r in resp.data['rows']), Decimal('12500'))

    def test_vnt109_requetes_constantes_en_nombre_de_factures(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        client, v2 = self._vente_revisee()
        self._facture(client, v2, 'FAC-VNT109-A', Facture.Statut.EMISE, '100')
        with CaptureQueriesContext(connection) as une:
            self._facture_du_chantier()
        for n in ('B', 'C'):
            self._facture(client, v2, f'FAC-VNT109-{n}',
                          Facture.Statut.EMISE, '100')
        with CaptureQueriesContext(connection) as trois:
            self.assertEqual(self._facture_du_chantier(), Decimal('300'))
        self.assertEqual(len(une.captured_queries),
                         len(trois.captured_queries))

    def test_admin_gated(self):
        """Un responsable non-admin ne peut pas voir le coût de revient."""
        resp_user = User.objects.create_user(
            username='ins_resp', password='x', role_legacy='responsable',
            company=self.company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(resp_user)}')
        resp = api.get(f'{BASE}/job-costing/')
        self.assertEqual(resp.status_code, 403)


class TestCoutManquant(InsightsBase):
    """D5/F16 — jamais de marge inventée : chantier annulé exclu, chantier au
    coût incomplet sans marge, écarté des totaux et compté."""

    def setUp(self):
        super().setUp()
        self.client_obj = Client.objects.create(
            company=self.company, nom='C-D5')
        self._chantier('CH-COMPLET', achat='600')
        self._chantier('CH-ACHAT-VIDE', achat='0')
        Installation.objects.create(
            company=self.company, reference='CH-SANS-DEVIS',
            client=self.client_obj)
        self._chantier('CH-ANNULE', achat='600', annule=True)

    def _chantier(self, ref, achat, annule=False):
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-{ref}',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE)
        produit = Produit.objects.create(
            company=self.company, nom=ref, sku=ref, quantite_stock=0,
            prix_vente=Decimal('1000'), prix_achat=Decimal(achat))
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=ref,
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'))
        Installation.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            devis=devis, annule=annule, date_reception=date.today())
        Facture.objects.create(
            company=self.company, reference=f'FAC-{ref}',
            client=self.client_obj, devis=devis, statut=Facture.Statut.EMISE,
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'))

    def test_job_costing(self):
        d = self.api.get(f'{BASE}/job-costing/').data
        lignes = {r['ref']: r for r in d['chantiers']}
        self.assertEqual(
            sorted(lignes), ['CH-ACHAT-VIDE', 'CH-COMPLET', 'CH-SANS-DEVIS'])
        for ref in ('CH-ACHAT-VIDE', 'CH-SANS-DEVIS'):
            self.assertTrue(lignes[ref]['cout_manquant'])
            self.assertIsNone(lignes[ref]['margin'])
            self.assertIsNone(lignes[ref]['margin_pct'])
            self.assertIsNone(lignes[ref]['cost_estimate'])
        self.assertFalse(lignes['CH-COMPLET']['cout_manquant'])
        self.assertEqual(Decimal(lignes['CH-COMPLET']['margin']), 400)
        self.assertEqual(d['nb_cout_manquant'], 2)
        self.assertEqual(Decimal(d['total_invoiced_ht']), 1000)
        self.assertEqual(Decimal(d['total_cost_estimate']), 600)
        self.assertEqual(Decimal(d['total_margin']), 400)
        mois = d['margin_by_month']
        self.assertEqual([Decimal(m['margin']) for m in mois], [400])
        self.assertEqual(sum(m['nb_cout_manquant'] for m in mois), 1)
        self.assertEqual((d['en_cours']['nombre'],
                          d['en_cours']['nb_cout_manquant']), (1, 1))

    def test_marge_d_un_chantier_pas_fini_hors_des_mois(self):
        """D22 — signé mais pas fini : dans aucun mois, compté à part ;
        mois + en cours = total."""
        Installation.objects.filter(reference='CH-COMPLET').update(
            date_reception=None, date_signature=date.today())
        d = self.api.get(f'{BASE}/job-costing/').data
        self.assertEqual([m['margin'] for m in d['margin_by_month']], [None])
        self.assertEqual(d['en_cours']['nombre'], 2)
        self.assertEqual(Decimal(d['en_cours']['margin']), 400)
        self.assertEqual(Decimal(d['total_margin']), 400)

    def test_export_dit_cout_manquant(self):
        import io

        from openpyxl import load_workbook
        resp = self.api.get(f'{BASE}/job-costing/?export=xlsx')
        body = (b''.join(resp.streaming_content) if resp.streaming
                else resp.content)
        cellules = [
            str(c.value) for ws in load_workbook(io.BytesIO(body))
            for row in ws.iter_rows() for c in row]
        self.assertEqual(cellules.count('coût manquant'), 6)

    def test_profitability(self):
        d = self.api.get(f'{BASE}/profitability/').data
        self.assertEqual(d['nb_cout_manquant'], 2)
        self.assertEqual(Decimal(d['total_revenue_ht']), 1000)
        self.assertEqual(Decimal(d['total_margin']), 400)
        self.assertEqual(sum(r['count'] for r in d['rows']), 3)
        self.assertEqual(sum(r['nb_cout_manquant'] for r in d['rows']), 2)


class TestAnalytics(InsightsBase):
    def test_delai_et_kwc_selon_d3_et_d22(self):
        """D3 — du premier contact (pas de la création) à la signature ;
        D22 — un chantier signé mais pas fini n'est pas « installé »."""
        client = Client.objects.create(company=self.company, nom='C-D3')
        for ref, contact in (('A', timezone.now() - timedelta(days=9)),
                             ('B', None)):
            lead = Lead.objects.create(company=self.company, nom=ref)
            Lead.objects.filter(pk=lead.pk).update(
                date_creation=timezone.now() - timedelta(days=60),
                first_contacted_at=contact)
            Devis.objects.create(
                company=self.company, reference=f'DEV-D3-{ref}',
                client=client, lead=lead, statut=Devis.Statut.ACCEPTE,
                date_acceptation=timezone.localdate())
        for ref, fin, kwc in (('FINI', date(2026, 5, 4), '6'),
                              ('OUVERT', None, '11')):
            Installation.objects.create(
                company=self.company, reference=f'CH-{ref}', client=client,
                date_signature=date(2026, 3, 2), date_reception=fin,
                puissance_installee_kwc=Decimal(kwc))
        d = self.api.get(f'{BASE}/analytics/').data
        self.assertEqual(
            (d['avg_days_lead_to_signature'], d['lead_to_signature_count'],
             d['lead_to_signature_non_mesures']), (9.0, 1, 1))
        self.assertEqual([(m['mois'], Decimal(m['kwc']))
                          for m in d['kwc_by_month']], [('2026-05', 6)])
        self.assertEqual((d['kwc_en_cours']['nombre'],
                          Decimal(d['kwc_en_cours']['kwc'])), (1, 11))
        velocite = self.api.get(
            '/api/django/reporting/commercial/dashboard/').data['sales_velocity']
        self.assertEqual(velocite, {
            'avg_days': 9.0, 'sample_count': 1, 'non_mesures': 1})

    def test_shape_and_scope(self):
        client = Client.objects.create(company=self.company, nom='C1')
        lead = Lead.objects.create(company=self.company, nom='L1', stage='NEW')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-A1', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE,
            date_acceptation=date.today())
        Installation.objects.create(
            company=self.company, reference='CH-A1', client=client,
            devis=devis, statut=Installation.Statut.RECEPTIONNE,
            date_signature=date.today() - timedelta(days=10),
            date_reception=date.today(),
            puissance_installee_kwc=Decimal('7.5'))

        # D5 — un chantier annulé n'est pas installé.
        Installation.objects.create(
            company=self.company, reference='CH-ANN', client=client,
            annule=True, date_signature=date.today(),
            puissance_installee_kwc=Decimal('9'))

        # Donnée d'une autre société (chantier avec kWc) — ne doit pas compter.
        other_client = Client.objects.create(company=self.other, nom='CX')
        Installation.objects.create(
            company=self.other, reference='CH-X', client=other_client,
            statut=Installation.Statut.RECEPTIONNE,
            date_reception=date.today(),
            puissance_installee_kwc=Decimal('99'))

        resp = self.api.get(f'{BASE}/analytics/')
        self.assertEqual(resp.status_code, 200)
        for key in ('avg_days_lead_to_signature',
                    'avg_days_signature_to_commissioning',
                    'kwc_by_month'):
            self.assertIn(key, resp.data)
        # signature→mise en service = 10 jours.
        self.assertEqual(resp.data['avg_days_signature_to_commissioning'], 10)
        # kWc/mois : un seul mois, 7.5 (la 2e société exclue).
        self.assertEqual(len(resp.data['kwc_by_month']), 1)
        self.assertEqual(
            Decimal(resp.data['kwc_by_month'][0]['kwc']), Decimal('7.5'))

        # xlsx.
        x = self.api.get(f'{BASE}/analytics/?export=xlsx')
        body = b''.join(x.streaming_content) if x.streaming else x.content
        self.assertTrue(body.startswith(b'PK'))


class TestCommissions(InsightsBase):
    def _set_commission(self, mode, valeur):
        prof = CompanyProfile.get(self.company)
        prof.commission_mode = mode
        prof.commission_valeur = valeur
        prof.save(update_fields=['commission_mode', 'commission_valeur'])

    def test_disabled_by_default(self):
        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.data['enabled'])

    def test_pct_devis_per_commercial(self):
        self._set_commission('pct_devis', Decimal('5'))
        commercial = User.objects.create_user(
            username='comm1', password='x', role_legacy='responsable',
            company=self.company)
        client = Client.objects.create(company=self.company, nom='C1')
        lead = Lead.objects.create(
            company=self.company, nom='L1', stage='NEW', owner=commercial)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='CM-1',
            prix_vente=Decimal('1000'), quantite_stock=0)
        devis = Devis.objects.create(
            company=self.company, reference='DEV-CM1', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE,
            date_acceptation=date.today())
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation='P',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'))
        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['enabled'])
        self.assertEqual(len(resp.data['rows']), 1)
        row = resp.data['rows'][0]
        self.assertEqual(row['commercial'], 'comm1')
        # 5 % de 10×1000 = 500.
        self.assertEqual(Decimal(row['commission']), Decimal('500'))

    def test_admin_gated(self):
        resp_user = User.objects.create_user(
            username='cm_resp', password='x', role_legacy='responsable',
            company=self.company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(resp_user)}')
        resp = api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 403)

    # ── PACT186/XSAL6 — resoudre_plan_commission enfin consommé ──────────────
    def _devis_for_commercial(self, commercial, *, prix_vente=Decimal('1000'),
                              prix_achat=Decimal('0'), quantite=Decimal('10'),
                              reference='DEV-CM-XSAL6'):
        client = Client.objects.create(company=self.company, nom='C-XSAL6')
        lead = Lead.objects.create(
            company=self.company, nom='L-XSAL6', stage='NEW', owner=commercial)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku=f'{reference}-P',
            prix_vente=prix_vente, prix_achat=prix_achat, quantite_stock=0)
        devis = Devis.objects.create(
            company=self.company, reference=reference, client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE,
            date_acceptation=date.today())
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation='P',
            quantite=quantite, prix_unitaire=prix_vente)
        return devis

    def test_dedicated_plan_overrides_company_mode(self):
        """Un plan DÉDIÉ actif prime sur le mode société, même actif."""
        self._set_commission('pct_devis', Decimal('5'))
        commercial = User.objects.create_user(
            username='comm-plan', password='x', role_legacy='responsable',
            company=self.company)
        PlanCommission.objects.create(
            company=self.company, owner=commercial,
            base=PlanCommission.Base.CA_DEVIS_SIGNE,
            taux_pct=Decimal('10'), actif=True)
        self._devis_for_commercial(commercial)

        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['enabled'])
        row = resp.data['rows'][0]
        # 10 % (plan dédié) de 10×1000 = 1000 — PAS 5 % (mode société) = 500.
        self.assertEqual(Decimal(row['commission']), Decimal('1000'))

    def test_dedicated_plan_active_even_when_company_mode_off(self):
        """Un plan actif fait apparaître des commissions même mode='off'."""
        commercial = User.objects.create_user(
            username='comm-plan-off', password='x', role_legacy='responsable',
            company=self.company)
        PlanCommission.objects.create(
            company=self.company, owner=commercial,
            base=PlanCommission.Base.CA_DEVIS_SIGNE,
            taux_pct=Decimal('8'), actif=True)
        self._devis_for_commercial(commercial)

        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['enabled'])
        row = resp.data['rows'][0]
        self.assertEqual(Decimal(row['commission']), Decimal('800'))

    def test_default_company_plan_used_when_no_dedicated(self):
        """Sans plan dédié, le plan par défaut (owner=None) actif de la
        société s'applique — priorité plan dédié > plan défaut, prouvée par
        `test_dedicated_plan_overrides_company_mode` ci-dessus."""
        commercial = User.objects.create_user(
            username='comm-default-plan', password='x',
            role_legacy='responsable', company=self.company)
        PlanCommission.objects.create(
            company=self.company, owner=None,
            base=PlanCommission.Base.CA_DEVIS_SIGNE,
            taux_pct=Decimal('6'), actif=True)
        self._devis_for_commercial(commercial)

        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        row = resp.data['rows'][0]
        self.assertEqual(Decimal(row['commission']), Decimal('600'))

    def test_plan_par_kwc_base(self):
        commercial = User.objects.create_user(
            username='comm-kwc', password='x', role_legacy='responsable',
            company=self.company)
        PlanCommission.objects.create(
            company=self.company, owner=commercial,
            base=PlanCommission.Base.PAR_KWC,
            montant_par_kwc=Decimal('100'), actif=True)
        devis = self._devis_for_commercial(commercial, reference='DEV-CM-KWC')
        client = devis.client
        Installation.objects.create(
            company=self.company, reference='CH-XSAL6', client=client,
            devis=devis, statut=Installation.Statut.RECEPTIONNE,
            date_reception=date.today(),
            puissance_installee_kwc=Decimal('5'))

        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        row = resp.data['rows'][0]
        # 5 kWc × 100 MAD/kWc = 500.
        self.assertEqual(Decimal(row['commission']), Decimal('500'))

    def test_plan_marge_interne_base(self):
        commercial = User.objects.create_user(
            username='comm-marge', password='x', role_legacy='responsable',
            company=self.company)
        PlanCommission.objects.create(
            company=self.company, owner=commercial,
            base=PlanCommission.Base.MARGE_INTERNE,
            taux_pct=Decimal('20'), actif=True)
        self._devis_for_commercial(
            commercial, reference='DEV-CM-MARGE',
            prix_vente=Decimal('1000'), prix_achat=Decimal('600'))

        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        row = resp.data['rows'][0]
        # Marge = (1000-600)×10 = 4000 ; commission = 20 % de 4000 = 800.
        self.assertEqual(Decimal(row['commission']), Decimal('800'))

    def test_inactive_plan_ignored_falls_back_to_mode(self):
        self._set_commission('pct_devis', Decimal('5'))
        commercial = User.objects.create_user(
            username='comm-inactive', password='x', role_legacy='responsable',
            company=self.company)
        PlanCommission.objects.create(
            company=self.company, owner=commercial,
            base=PlanCommission.Base.CA_DEVIS_SIGNE,
            taux_pct=Decimal('99'), actif=False)
        self._devis_for_commercial(commercial, reference='DEV-CM-INACTIVE')

        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        row = resp.data['rows'][0]
        # Plan inactif ignoré -> repli mode société (5 %) = 500, jamais 99 %.
        self.assertEqual(Decimal(row['commission']), Decimal('500'))

    def test_other_company_plan_never_applies(self):
        """Un PlanCommission d'une AUTRE société n'influence jamais le calcul
        (isolation garantie par `resoudre_plan_commission`, re-vérifiée ici
        au niveau de l'endpoint)."""
        self._set_commission('pct_devis', Decimal('5'))
        commercial = User.objects.create_user(
            username='comm-scoped', password='x', role_legacy='responsable',
            company=self.company)
        PlanCommission.objects.create(
            company=self.other, owner=None,
            base=PlanCommission.Base.CA_DEVIS_SIGNE,
            taux_pct=Decimal('99'), actif=True)
        self._devis_for_commercial(commercial, reference='DEV-CM-SCOPED')

        resp = self.api.get(f'{BASE}/commissions/')
        self.assertEqual(resp.status_code, 200)
        row = resp.data['rows'][0]
        self.assertEqual(Decimal(row['commission']), Decimal('500'))


class TestSalesLeaderboard(InsightsBase):
    """FG93 — classement commerciaux : CA HT, taux victoire, deal moyen, kWc."""

    def _make_devis_with_ligne(self, company, reference, client, produit,
                               lead=None, statut='accepte',
                               date_acceptation=None):
        """Crée un devis avec une ligne (total_ht calculé dynamiquement)."""
        from datetime import date
        from apps.ventes.models import Devis, LigneDevis
        devis = Devis.objects.create(
            company=company, reference=reference, client=client,
            lead=lead, statut=statut,
            date_acceptation=date_acceptation or date.today())
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation='Produit test',
            quantite=Decimal('5'), prix_unitaire=Decimal('10000'))
        return devis

    def test_leaderboard_shape_and_scope(self):
        """CA HT calculé depuis les lignes ; classement borné à la société."""
        from apps.crm.models import Client
        # Crée un commercial avec un lead et un devis signé.
        owner = User.objects.create_user(
            username='lb_comm1', password='x',
            role_legacy='responsable', company=self.company)
        client = Client.objects.create(company=self.company, nom='CLI-LB')
        produit = Produit.objects.create(
            company=self.company, nom='P-LB', sku='LB-1',
            prix_vente=Decimal('10000'))
        lead = Lead.objects.create(
            company=self.company, nom='Lead LB', stage='SIGNED', owner=owner)
        self._make_devis_with_ligne(
            self.company, 'D-LB-1', client, produit, lead=lead)

        resp = self.api.get('/api/django/reporting/insights/sales-leaderboard/')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('rows', resp.data)
        rows = resp.data['rows']
        self.assertTrue(len(rows) >= 1)
        row = next((r for r in rows if r['commercial'] == 'lb_comm1'), None)
        self.assertIsNotNone(row, 'lb_comm1 manquant dans le classement')
        for key in ('ca_ht', 'nb_devis_signes', 'avg_deal_ht', 'kwc'):
            self.assertIn(key, row)
        self.assertEqual(row['nb_devis_signes'], 1)
        # CA HT = 5 × 10 000 = 50 000
        self.assertEqual(Decimal(row['ca_ht']), Decimal('50000'))

    def test_other_company_excluded(self):
        """Données d'une autre société jamais incluses."""
        from datetime import date
        from apps.crm.models import Client
        other_client = Client.objects.create(company=self.other, nom='OtherCli')
        other_produit = Produit.objects.create(
            company=self.other, nom='P-OTHER', sku='OTH-1',
            prix_vente=Decimal('100'))
        User.objects.create_user(
            username='other_lbcom', password='x',
            role_legacy='responsable', company=self.other)
        from apps.ventes.models import Devis, LigneDevis
        devis = Devis.objects.create(
            company=self.other, reference='D-LB-OTHER', client=other_client,
            statut=Devis.Statut.ACCEPTE, date_acceptation=date.today())
        LigneDevis.objects.create(
            devis=devis, produit=other_produit, designation='P',
            quantite=Decimal('1'), prix_unitaire=Decimal('9999'))
        resp = self.api.get('/api/django/reporting/insights/sales-leaderboard/')
        self.assertEqual(resp.status_code, 200)
        names = {r['commercial'] for r in resp.data['rows']}
        self.assertNotIn('other_lbcom', names)

    def test_xlsx_export(self):
        resp = self.api.get(
            '/api/django/reporting/insights/sales-leaderboard/?export=xlsx')
        self.assertEqual(resp.status_code, 200)
        body = b''.join(resp.streaming_content) if resp.streaming else resp.content
        self.assertTrue(body.startswith(b'PK'))

    def test_single_calc_matches_commercial_dashboard(self):
        """WIR82 — le classement de sales_leaderboard et celui inline du
        tableau de bord commercial proviennent du MÊME calcul partagé."""
        from apps.crm.models import Client
        owner = User.objects.create_user(
            username='lb_shared', password='x',
            role_legacy='responsable', company=self.company)
        client = Client.objects.create(company=self.company, nom='CLI-SHARED')
        produit = Produit.objects.create(
            company=self.company, nom='P-SH', sku='SH-1',
            prix_vente=Decimal('10000'))
        lead = Lead.objects.create(
            company=self.company, nom='Lead SH', stage='SIGNED', owner=owner)
        self._make_devis_with_ligne(
            self.company, 'D-SH-1', client, produit, lead=lead)

        lb = self.api.get('/api/django/reporting/insights/sales-leaderboard/')
        dash = self.api.get('/api/django/reporting/commercial/dashboard/')
        self.assertEqual(lb.status_code, 200)
        self.assertEqual(dash.status_code, 200)

        def row_for(rows, name):
            return next((r for r in rows if r['commercial'] == name), None)
        r_lb = row_for(lb.data['rows'], 'lb_shared')
        r_dash = row_for(dash.data['leaderboard'], 'lb_shared')
        self.assertIsNotNone(r_lb)
        self.assertIsNotNone(r_dash)
        # Mêmes chiffres depuis les deux endpoints (calcul unique).
        for key in ('ca_ht', 'nb_devis_signes', 'avg_deal_ht', 'kwc'):
            self.assertEqual(r_lb[key], r_dash[key], key)


class TestCFGroupBy(InsightsBase):
    """FG94 — group-by sur champ personnalisé (visible_liste)."""

    def setUp(self):
        super().setUp()
        from apps.customfields.models import CustomFieldDef
        # Crée un champ visible_liste sur lead pour la société courante.
        self.cf = CustomFieldDef.objects.create(
            company=self.company, module='lead', code='segment',
            libelle='Segment', type='choice',
            options=['Résidentiel', 'Industriel'],
            visible_liste=True, actif=True)

    def test_group_by_returns_counts(self):
        """L'endpoint compte les leads par valeur du champ personnalisé."""
        Lead.objects.create(
            company=self.company, nom='L1', stage='NEW',
            custom_data={'segment': 'Résidentiel'})
        Lead.objects.create(
            company=self.company, nom='L2', stage='NEW',
            custom_data={'segment': 'Résidentiel'})
        Lead.objects.create(
            company=self.company, nom='L3', stage='NEW',
            custom_data={'segment': 'Industriel'})
        # Lead sans valeur → groupe '(vide)'.
        Lead.objects.create(company=self.company, nom='L4', stage='NEW')

        resp = self.api.get(
            '/api/django/reporting/insights/cf-group-by/'
            '?module=lead&code=segment')
        self.assertEqual(resp.status_code, 200, resp.data)
        rows = {r['valeur']: r['count'] for r in resp.data['rows']}
        self.assertEqual(rows.get('Résidentiel'), 2)
        self.assertEqual(rows.get('Industriel'), 1)
        self.assertEqual(rows.get('(vide)'), 1)
        self.assertEqual(resp.data['total'], 4)

    def test_non_visible_liste_returns_404(self):
        """Un champ non visible_liste renvoie 404."""
        from apps.customfields.models import CustomFieldDef
        CustomFieldDef.objects.create(
            company=self.company, module='lead', code='interne',
            libelle='Interne', type='text',
            visible_liste=False, actif=True)
        resp = self.api.get(
            '/api/django/reporting/insights/cf-group-by/'
            '?module=lead&code=interne')
        self.assertEqual(resp.status_code, 404)

    def test_missing_params_returns_400(self):
        resp = self.api.get('/api/django/reporting/insights/cf-group-by/')
        self.assertEqual(resp.status_code, 400)

    def test_other_company_data_excluded(self):
        """Les leads d'une autre société ne sont pas comptés."""
        Lead.objects.create(
            company=self.other, nom='LX', stage='NEW',
            custom_data={'segment': 'Résidentiel'})
        Lead.objects.create(
            company=self.company, nom='L1', stage='NEW',
            custom_data={'segment': 'Résidentiel'})
        resp = self.api.get(
            '/api/django/reporting/insights/cf-group-by/'
            '?module=lead&code=segment')
        self.assertEqual(resp.status_code, 200)
        rows = {r['valeur']: r['count'] for r in resp.data['rows']}
        # Seul le lead de la société courante (1) doit apparaître.
        self.assertEqual(rows.get('Résidentiel'), 1)
        self.assertEqual(resp.data['total'], 1)

    def test_xlsx_export(self):
        resp = self.api.get(
            '/api/django/reporting/insights/cf-group-by/'
            '?module=lead&code=segment&export=xlsx')
        self.assertEqual(resp.status_code, 200)
        body = b''.join(resp.streaming_content) if resp.streaming else resp.content
        self.assertTrue(body.startswith(b'PK'))


class TestCohorts(InsightsBase):
    """FG98 — analyse cohortes leads par mois d'acquisition."""

    def _make_lead(self, nom, stage, months_ago=0, canal=None):
        """Crée un lead dont la date_creation est décalée de months_ago mois."""
        from datetime import timedelta

        from core.dates import aujourd_hui_local
        # CRX26/AUD836 — date MÉTIER (Casablanca), pas `date.today()` (fuseau
        # système du serveur CI, qui peut diverger d'un jour autour de
        # minuit et faire retomber le lead dans le mauvais mois de cohorte).
        today = aujourd_hui_local()
        # Décaler au premier du mois cible.
        target_month = today.replace(day=1)
        for _ in range(months_ago):
            target_month = (target_month - timedelta(days=1)).replace(day=1)
        lead = Lead.objects.create(
            company=self.company, nom=nom, stage=stage,
            canal=canal or '')
        Lead.objects.filter(pk=lead.pk).update(date_creation=target_month)
        lead.refresh_from_db()
        return lead

    def test_cohorts_shape(self):
        """L'endpoint retourne from/to/cohorts."""
        resp = self.api.get('/api/django/reporting/insights/cohorts/')
        self.assertEqual(resp.status_code, 200)
        for key in ('from', 'to', 'cohorts'):
            self.assertIn(key, resp.data)
        self.assertIsInstance(resp.data['cohorts'], list)

    def test_cohorts_counts_leads_by_month(self):
        """Deux leads du mois courant appartiennent à la même cohorte."""
        self._make_lead('A', 'NEW', months_ago=0)
        self._make_lead('B', 'SIGNED', months_ago=0)
        resp = self.api.get('/api/django/reporting/insights/cohorts/')
        self.assertEqual(resp.status_code, 200)
        from core.dates import aujourd_hui_local
        month_key = aujourd_hui_local().strftime('%Y-%m')
        entry = next(
            (c for c in resp.data['cohorts'] if c['cohorte'] == month_key), None)
        self.assertIsNotNone(entry, f'Cohorte {month_key} absente')
        self.assertGreaterEqual(entry['nb_leads'], 2)

    def test_cohorts_taux_et_delai_d3(self):
        """D3 — 10 leads, 5 devis envoyés, 2 signés : 40 %, jamais 20 %. Le
        délai va du premier contact à la signature (9 jours), quoi qu'on
        modifie ensuite sur le lead."""
        contact = timezone.now() - timedelta(days=20)
        client = Client.objects.create(company=self.company, nom='C-COH')
        for i in range(10):
            lead = self._make_lead(f'C{i}', 'NEW', months_ago=1)
            if i < 5:
                signe = i < 2
                Devis.objects.create(
                    company=self.company, reference=f'DEV-COH-{i}',
                    client=client, lead=lead, date_envoi=contact,
                    statut=(Devis.Statut.ACCEPTE if signe
                            else Devis.Statut.ENVOYE),
                    date_acceptation=(timezone.localtime(contact).date()
                                      + timedelta(days=9)) if signe else None)
            # Le second signé n'a aucun premier contact noté : non mesuré.
            Lead.objects.filter(pk=lead.pk).update(
                first_contacted_at=None if i == 1 else contact)
        resp = self.api.get('/api/django/reporting/insights/cohorts/')
        self.assertEqual(resp.status_code, 200)
        (cohorte,) = resp.data['cohorts']
        self.assertEqual(
            (cohorte['nb_leads'], cohorte['devis_envoyes'],
             cohorte['devis_signes'], cohorte['taux_signature'],
             cohorte['avg_days_to_sign']), (10, 5, 2, 40.0, 9.0))

    def test_cohorts_company_scoped(self):
        """Les leads d'une autre société n'apparaissent pas."""
        Lead.objects.create(company=self.other, nom='Foreign', stage='NEW')
        self._make_lead('Local', 'NEW', months_ago=0)
        resp = self.api.get('/api/django/reporting/insights/cohorts/')
        total_leads = sum(c['nb_leads'] for c in resp.data['cohorts'])
        # Seulement le lead local.
        self.assertGreaterEqual(total_leads, 1)
        # Tous les leads comptés sont de la société courante.
        from apps.crm.models import Lead as L
        local_count = L.objects.filter(company=self.company, is_archived=False).count()
        self.assertEqual(total_leads, local_count)

    def test_cohorts_xlsx_export(self):
        """?export=xlsx retourne un fichier ZIP (xlsx)."""
        resp = self.api.get('/api/django/reporting/insights/cohorts/?export=xlsx')
        self.assertEqual(resp.status_code, 200)
        body = b''.join(resp.streaming_content) if resp.streaming else resp.content
        self.assertTrue(body.startswith(b'PK'))

    def test_cohorts_group_by_canal(self):
        """?group_by=canal scinde les cohortes par canal."""
        self._make_lead('G1', 'NEW', months_ago=0, canal='facebook')
        self._make_lead('G2', 'NEW', months_ago=0, canal='google')
        resp = self.api.get(
            '/api/django/reporting/insights/cohorts/?group_by=canal')
        self.assertEqual(resp.status_code, 200)
        # Les clés de cohorte contiennent un séparateur '/'.
        keys_with_canal = [
            c['cohorte'] for c in resp.data['cohorts']
            if '/' in c['cohorte']
        ]
        self.assertTrue(len(keys_with_canal) > 0,
                        'Les cohortes group_by=canal doivent avoir "mois/canal"')


class TestProfitability(InsightsBase):
    """FG99 — rentabilité par segment (ADMIN uniquement, prix achat INTERNE)."""

    def setUp(self):
        super().setUp()
        # L'utilisateur InsightsBase a role_legacy='admin' mais IsAdminRole
        # vérifie le rôle via can_view_activity_log ou role_legacy.
        # On force role_legacy='admin' déjà fait dans InsightsBase.setUp.

    def test_requires_admin_role(self):
        """Un responsable non-admin ne peut pas accéder."""
        User = get_user_model()
        resp_user = User.objects.create_user(
            username='resp_p99', password='x', role_legacy='responsable',
            company=self.company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(resp_user)}')
        resp = api.get('/api/django/reporting/insights/profitability/')
        self.assertEqual(resp.status_code, 403)

    def test_shape_and_200(self):
        """L'admin reçoit un 200 avec les clés attendues."""
        resp = self.api.get('/api/django/reporting/insights/profitability/')
        self.assertEqual(resp.status_code, 200)
        for key in ('internal', 'segment', 'rows',
                    'total_revenue_ht', 'total_cost_estimate', 'total_margin'):
            self.assertIn(key, resp.data, f'Clé manquante : {key}')
        self.assertTrue(resp.data['internal'])

    def test_invalid_segment_returns_400(self):
        """Un segment non supporté retourne 400."""
        resp = self.api.get(
            '/api/django/reporting/insights/profitability/?segment=invalid')
        self.assertEqual(resp.status_code, 400)

    def test_rows_have_margin_fields(self):
        """Chaque ligne contient revenue_ht, cost_estimate, margin, margin_pct."""
        from apps.installations.models import Installation
        from apps.crm.models import Client
        client = Client.objects.create(company=self.company, nom='ProfCli')
        Installation.objects.create(
            company=self.company, client=client, reference='PROF-01',
            type_installation='residentiel')
        resp = self.api.get('/api/django/reporting/insights/profitability/')
        self.assertEqual(resp.status_code, 200)
        for row in resp.data['rows']:
            for key in ('segment_value', 'count', 'revenue_ht',
                        'cost_estimate', 'margin', 'margin_pct'):
                self.assertIn(key, row, f'Clé manquante dans row: {key}')

    def test_company_scoped(self):
        """Les chantiers d'une autre société ne sont pas inclus."""
        from apps.installations.models import Installation
        from apps.crm.models import Client
        other_client = Client.objects.create(company=self.other, nom='OtherCli')
        Installation.objects.create(
            company=self.other, client=other_client, reference='OTHER-PROF')
        resp = self.api.get('/api/django/reporting/insights/profitability/')
        self.assertEqual(resp.status_code, 200)
        # total count n'inclut que la société courante
        total = sum(r['count'] for r in resp.data['rows'])
        from apps.installations.models import Installation as Inst
        local_count = Inst.objects.filter(company=self.company).count()
        self.assertEqual(total, local_count)

    def test_xlsx_export(self):
        """?export=xlsx retourne un fichier xlsx valide."""
        resp = self.api.get(
            '/api/django/reporting/insights/profitability/?export=xlsx')
        self.assertEqual(resp.status_code, 200)
        body = b''.join(resp.streaming_content) if resp.streaming else resp.content
        self.assertTrue(body.startswith(b'PK'))

    def test_tri_par_ca_numerique(self):
        """R7 — 100000 passe devant 90000 (tri sur le nombre, pas le texte)."""
        cas = {'residentiel': Decimal('90000'), 'industriel': Decimal('100000')}
        client = Client.objects.create(company=self.company, nom='TriCli')
        montants = {}
        for i, (segment, montant) in enumerate(cas.items()):
            devis = Devis.objects.create(
                company=self.company, reference=f'DEV-TRI-{i}', client=client)
            montants[devis.pk] = montant
            _ligne_au_cout_saisi(devis, f'TRI-KIT-{i}')
            Installation.objects.create(
                company=self.company, client=client, reference=f'TRI-{i}',
                type_installation=segment, devis=devis)
        with mock.patch('apps.reporting.insights._facture_ht_vente',
                        side_effect=lambda d: montants[d.pk]):
            resp = self.api.get('/api/django/reporting/insights/profitability/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            [r['segment_value'] for r in resp.data['rows']],
            ['industriel', 'residentiel'])
        self.assertEqual(resp.data['rows'][0]['revenue_ht'], '100000')


class TestCfModuleModelSingleSource(TestCase):
    """WIR83 — `_cf_module_model` dérive de la source unique (registre
    customfields), sans liste dupliquée."""

    def test_resolves_native_modules_via_registry(self):
        from apps.reporting.insights import _cf_module_model
        from apps.customfields import registry
        for key in ('lead', 'client', 'produit', 'devis',
                    'installation', 'ticket'):
            self.assertIs(_cf_module_model(key), registry.get_model(key), key)

    def test_unknown_module_returns_none(self):
        from apps.reporting.insights import _cf_module_model
        self.assertIsNone(_cf_module_model('module_inexistant_zzz'))

    def test_no_hardcoded_model_imports_in_helper(self):
        """La fonction ne doit plus re-hardcoder la liste (dérive interdite)."""
        import inspect
        from apps.reporting.insights import _cf_module_model
        src = inspect.getsource(_cf_module_model)
        self.assertIn('registry.get_model', src)
        # Aucune branche if module == '...' hardcodée ne subsiste.
        self.assertNotIn("if module ==", src)


class TestJournalExportFidele(InsightsBase):
    """F8 — le journal exporté date ses lignes et annonce sa coupure."""

    def setUp(self):
        super().setUp()
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        self.user.role = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Directeur']))
        self.user.save(update_fields=['role'])
        lead = Lead.objects.create(
            company=self.company, nom='LF', stage='CONTACTED')
        for corps in ('un', 'deux'):
            LeadActivity.objects.create(
                company=self.company, lead=lead, kind='note', body=corps,
                user=self.user)

    def _feuille(self, requete):
        from io import BytesIO
        from openpyxl import load_workbook
        resp = self.api.get(f'{BASE}/audit-log/?export=xlsx&{requete}')
        self.assertEqual(resp.status_code, 200, resp.content)
        return load_workbook(BytesIO(resp.content)).active

    def test_date_en_cellule_et_coupure_annoncee(self):
        ws = self._feuille('type=lead&limit=1')
        self.assertEqual(ws['A1'].value, 'Type : Lead')
        self.assertTrue(ws['A3'].is_date)
        self.assertEqual(ws.cell(ws.max_row, 1).value,
                         'Export limité à 1 lignes')

    def test_pas_de_coupure_sous_le_plafond(self):
        ws = self._feuille('type=lead&limit=50')
        self.assertEqual(ws.max_row, 4)
