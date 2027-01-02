"""
Tests FG81 (SLA), FG82 (Checklist), FG83 (RMA), FG84 (Monitoring history),
FG85 (QR équipements), FG87 (KB SAV), FG89 (Prévision pièces), FG90 (nb_tickets_12m).

Run :
    python manage.py test apps.sav.tests_fg81_fg90 --noinput
"""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.stock.models import Produit
from apps.installations.models import Installation
from apps.sav.models import (
    Equipement, Ticket, PieceConsommee,
    SavSlaSettings, MaintenanceChecklistTemplate, MaintenanceChecklistItem,
    TicketChecklistItem, WarrantyClaim, KbArticle,
)

User = get_user_model()


# ── Fixtures ──────────────────────────────────────────────────────────────────

def make_company(slug='sav-fg-co', nom='SAV FG Co'):
    c, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return c


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, username='fg_admin', role='admin'):
    return User.objects.create_user(
        username=username, password='x', role_legacy=role, company=company)


def make_produit(company, nom='Onduleur', sku='OND-FG'):
    return Produit.objects.create(
        company=company, nom=nom, sku=sku,
        prix_achat=Decimal('100'), prix_vente=Decimal('200'))


def make_installation(company, ref='CHT-FG'):
    client = Client.objects.create(
        company=company, nom='Client', prenom='FG',
        email=f'fg-{company.id}-{ref}@example.invalid')
    return Installation.objects.create(
        company=company, reference=ref, client=client), client


def make_equipement(company, user, produit, installation, serie='SN-FG-1'):
    eq = Equipement.objects.create(
        company=company, produit=produit, installation=installation,
        numero_serie=serie, created_by=user)
    eq.equipement_token = f'EQUIP:{eq.pk}'
    eq.save(update_fields=['equipement_token'])
    return eq


def make_ticket(company, user, client, installation, equipement=None,
                priorite='normale', statut='nouveau'):
    from apps.ventes.utils.references import create_with_reference

    def _create(ref):
        return Ticket.objects.create(
            company=company, reference=ref, client=client,
            installation=installation, equipement=equipement,
            type='correctif', priorite=priorite, statut=statut,
            date_ouverture=date.today(), created_by=user)
    return create_with_reference(Ticket, 'SAV', company, _create)


# ── FG81 — SLA ───────────────────────────────────────────────────────────────

class TestSavSlaSettings(TestCase):
    def setUp(self):
        self.co = make_company(slug='sla-co', nom='SLA Co')
        self.user = make_user(self.co, username='sla_admin')
        self.api = auth(self.user)

    def test_singleton_created_on_first_get(self):
        sla = SavSlaSettings.get(self.co)
        self.assertIsNotNone(sla.pk)
        self.assertEqual(sla.sla_response_days, 1)
        self.assertEqual(sla.sla_resolution_days, 7)
        self.assertFalse(sla.sla_breach_enabled)

    def test_days_for_uses_par_priorite(self):
        sla = SavSlaSettings.get(self.co)
        sla.sla_par_priorite = {'urgente': {'response': 0, 'resolution': 1}}
        sla.save()
        resp_days, resol_days = sla.days_for('urgente')
        self.assertEqual(resp_days, 0)
        self.assertEqual(resol_days, 1)

    def test_days_for_falls_back_to_default(self):
        sla = SavSlaSettings.get(self.co)
        resp_days, resol_days = sla.days_for('basse')
        self.assertEqual(resp_days, 1)
        self.assertEqual(resol_days, 7)

    def test_api_list_returns_singleton(self):
        r = self.api.get('/api/django/sav/sla-settings/')
        self.assertEqual(r.status_code, 200)
        self.assertIn('sla_response_days', r.data)

    def test_singleton_sans_pagination_declaree(self):
        # CI #956 (fuzz « accepted schema-violating », ?page_size=null) : le
        # singleton ne pagine pas, le schéma ne déclare donc plus page_size.
        from apps.sav.views import SavSlaSettingsViewSet
        self.assertIsNone(SavSlaSettingsViewSet.pagination_class)
        r = self.api.get('/api/django/sav/sla-settings/?page_size=null')
        self.assertEqual(r.status_code, 200)
        self.assertIn('sla_response_days', r.data)

    def test_api_update_singleton(self):
        r = self.api.post('/api/django/sav/sla-settings/', {
            'sla_response_days': 2,
            'sla_resolution_days': 14,
            'sla_breach_enabled': True,
        }, format='json')
        self.assertEqual(r.status_code, 200)
        sla = SavSlaSettings.get(self.co)
        self.assertEqual(sla.sla_resolution_days, 14)
        self.assertTrue(sla.sla_breach_enabled)

    def test_api_delais_en_jours_bornes_400(self):
        # CI #997 api-fuzz (3e passe) : ces délais alimentent des timedelta
        # (SLA, alerte, auto-clôture, récidive, avance des visites) ; un entier
        # à 10 chiffres faisait déborder le calcul. Le schéma publie maximum 3650.
        for cle in ('sla_response_days', 'sla_resolution_days',
                    'sla_warning_days', 'auto_cloture_jours',
                    'recidive_fenetre_jours', 'visites_avance_jours'):
            r = self.api.post('/api/django/sav/sla-settings/',
                              {cle: 3651}, format='json')
            self.assertEqual(r.status_code, 400, (cle, r.content))
            self.assertIn(cle, r.data)
            ok = self.api.post('/api/django/sav/sla-settings/',
                               {cle: 3650}, format='json')
            self.assertEqual(ok.status_code, 200, (cle, ok.content))

    def test_sla_due_at_computed_at_ticket_creation(self):
        """FG81 — sla_due_at = date_ouverture + resolution_days si breach activé."""
        sla = SavSlaSettings.get(self.co)
        sla.sla_breach_enabled = True
        sla.sla_resolution_days = 5
        sla.save()

        make_produit(self.co, sku='SLAP')
        inst, client = make_installation(self.co, ref='CHT-SLA')
        r = self.api.post('/api/django/sav/tickets/', {
            'client': client.id, 'installation': inst.id,
            'description': 'test SLA', 'priorite': 'normale',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        ticket = Ticket.objects.get(pk=r.data['id'])
        expected = date.today() + timedelta(days=5)
        self.assertEqual(ticket.sla_due_at, expected)

    def test_sla_breach_false_when_not_enabled(self):
        """FG81/ASAV57 — l'échéance est calculée même interrupteur OFF."""
        make_produit(self.co, sku='SLAP2')
        inst, client = make_installation(self.co, ref='CHT-SLA2')
        r = self.api.post('/api/django/sav/tickets/', {
            'client': client.id, 'installation': inst.id,
            'description': 'no SLA', 'priorite': 'normale',
        }, format='json')
        self.assertEqual(r.status_code, 201)
        ticket = Ticket.objects.get(pk=r.data['id'])
        self.assertIsNotNone(ticket.sla_due_at)

    def test_recompute_sla_breach(self):
        """FG81 — recompute_sla_breach marque True si dépassé et ouvert."""
        inst, client = make_installation(self.co, ref='CHT-SLA3')
        t = make_ticket(self.co, self.user, client, inst)
        t.sla_due_at = date.today() - timedelta(days=1)
        t.statut = 'nouveau'
        t.recompute_sla_breach()
        self.assertTrue(t.sla_breach)

    def test_recompute_sla_breach_false_when_closed(self):
        inst, client = make_installation(self.co, ref='CHT-SLA4')
        t = make_ticket(self.co, self.user, client, inst)
        t.sla_due_at = date.today() - timedelta(days=1)
        t.statut = 'cloture'
        t.recompute_sla_breach()
        self.assertFalse(t.sla_breach)

    def test_premier_reponse_action(self):
        """FG81 — action premier-reponse pose date_premiere_reponse."""
        inst, client = make_installation(self.co, ref='CHT-PR1')
        t = make_ticket(self.co, self.user, client, inst)
        r = self.api.post(
            f'/api/django/sav/tickets/{t.pk}/premier-reponse/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        t.refresh_from_db()
        self.assertIsNotNone(t.date_premiere_reponse)

    def test_premier_reponse_idempotent(self):
        """FG81 — un second appel ne change pas la date déjà posée."""
        inst, client = make_installation(self.co, ref='CHT-PR2')
        t = make_ticket(self.co, self.user, client, inst)
        self.api.post(f'/api/django/sav/tickets/{t.pk}/premier-reponse/', {}, format='json')
        t.refresh_from_db()
        first_ts = t.date_premiere_reponse
        self.api.post(f'/api/django/sav/tickets/{t.pk}/premier-reponse/', {}, format='json')
        t.refresh_from_db()
        self.assertEqual(t.date_premiere_reponse, first_ts)

    def test_sla_company_isolation(self):
        """FG81 — Les réglages d'une société ne sont pas visibles depuis l'autre."""
        other = make_company(slug='sla-other', nom='Other Co')
        other_user = make_user(other, username='sla_other_admin')
        other_api = auth(other_user)
        # Configurer la société principale.
        sla = SavSlaSettings.get(self.co)
        sla.sla_resolution_days = 99
        sla.save()
        # L'autre société voit ses propres réglages (défaut).
        r = other_api.get('/api/django/sav/sla-settings/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['sla_resolution_days'], 7)  # défaut, pas 99


# ── FG82 — Checklist maintenance ─────────────────────────────────────────────

class TestMaintenanceChecklist(TestCase):
    def setUp(self):
        self.co = make_company(slug='ck-co', nom='CK Co')
        self.user = make_user(self.co, username='ck_admin')
        self.api = auth(self.user)
        self.inst, self.client = make_installation(self.co, ref='CHT-CK')

    def _make_template(self):
        tmpl = MaintenanceChecklistTemplate.objects.create(
            company=self.co, nom='Visite standard')
        for i, (cle, libelle) in enumerate([
            ('panneaux', 'Nettoyage panneaux'),
            ('couples', 'Vérification couples'),
            ('logs', 'Lecture logs onduleur'),
        ]):
            MaintenanceChecklistItem.objects.create(
                company=self.co, template=tmpl, cle=cle,
                libelle=libelle, ordre=i)
        return tmpl

    def test_template_list(self):
        tmpl = self._make_template()
        r = self.api.get('/api/django/sav/checklist-templates/')
        self.assertEqual(r.status_code, 200)
        ids = [x['id'] for x in r.data['results']]
        self.assertIn(tmpl.pk, ids)

    def test_init_checklist_from_template(self):
        """FG82 — POST checklist initialise les items depuis le template."""
        tmpl = self._make_template()
        t = make_ticket(self.co, self.user, self.client, self.inst)
        r = self.api.post(
            f'/api/django/sav/tickets/{t.pk}/checklist/',
            {'template_id': tmpl.pk}, format='json')
        self.assertIn(r.status_code, [200, 201])
        items = TicketChecklistItem.objects.filter(ticket=t)
        self.assertEqual(items.count(), 3)

    def test_init_checklist_corps_illisible_400(self):
        # CI #997 api-fuzz : `template_id: [null, null]` levait un 500.
        t = make_ticket(self.co, self.user, self.client, self.inst)
        for corps in ({'template_id': [None, None]}, {'template_id': 0},
                      {}, [None, None]):
            r = self.api.post(
                f'/api/django/sav/tickets/{t.pk}/checklist/', corps,
                format='json')
            self.assertEqual(r.status_code, 400, (corps, r.content))

    def test_init_checklist_idempotent(self):
        """FG82 — Initialiser deux fois ne duplique pas les items."""
        tmpl = self._make_template()
        t = make_ticket(self.co, self.user, self.client, self.inst)
        self.api.post(f'/api/django/sav/tickets/{t.pk}/checklist/',
                      {'template_id': tmpl.pk}, format='json')
        self.api.post(f'/api/django/sav/tickets/{t.pk}/checklist/',
                      {'template_id': tmpl.pk}, format='json')
        self.assertEqual(TicketChecklistItem.objects.filter(ticket=t).count(), 3)

    def test_patch_checklist_item(self):
        """FG82 — PATCH cocher un item."""
        tmpl = self._make_template()
        t = make_ticket(self.co, self.user, self.client, self.inst)
        self.api.post(f'/api/django/sav/tickets/{t.pk}/checklist/',
                      {'template_id': tmpl.pk}, format='json')
        r = self.api.patch(f'/api/django/sav/tickets/{t.pk}/checklist/',
                           {'cle': 'panneaux', 'coche': True}, format='json')
        self.assertEqual(r.status_code, 200)
        item = TicketChecklistItem.objects.get(ticket=t, cle='panneaux')
        self.assertTrue(item.coche)
        self.assertIsNotNone(item.coche_par)

    def test_patch_checklist_cle_inconnue_409(self):
        """ENF47 (api-fuzz-full 42017839549) : ticket existant, clé absente
        de sa checklist = refus d'état (409), plus un 404 « introuvable »."""
        t = make_ticket(self.co, self.user, self.client, self.inst)
        r = self.api.patch(f'/api/django/sav/tickets/{t.pk}/checklist/',
                           {'cle': 'schema_electrique_valide'}, format='json')
        self.assertEqual(r.status_code, 409, r.content)

    def test_get_checklist_items(self):
        """FG82 — GET checklist liste les items."""
        tmpl = self._make_template()
        t = make_ticket(self.co, self.user, self.client, self.inst)
        self.api.post(f'/api/django/sav/tickets/{t.pk}/checklist/',
                      {'template_id': tmpl.pk}, format='json')
        r = self.api.get(f'/api/django/sav/tickets/{t.pk}/checklist/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 3)

    def test_company_isolation_template(self):
        """FG82 — Un template d'une autre société n'est pas accessible."""
        other = make_company(slug='ck-other', nom='CK Other')
        other_user = make_user(other, username='ck_other_u')
        other_api = auth(other_user)
        tmpl = self._make_template()
        r = other_api.get('/api/django/sav/checklist-templates/')
        self.assertEqual(r.status_code, 200)
        # Aucun modèle de la société d'origine n'est visible ; seuls les
        # modèles semés pour l'autre société (réseau, pompage, site
        # professionnel) peuvent apparaître.
        ids = [x['id'] for x in r.data['results']]
        self.assertNotIn(tmpl.pk, ids)
        self.assertEqual(
            [x['nom'] for x in r.data['results']],
            ['Entretien maison raccordée au réseau',
             'Entretien pompage solaire', 'Entretien site professionnel'])


# ── FG83 — RMA ────────────────────────────────────────────────────────────────

class TestWarrantyClaim(TestCase):
    def setUp(self):
        self.co = make_company(slug='rma-co', nom='RMA Co')
        self.user = make_user(self.co, username='rma_admin')
        self.api = auth(self.user)
        self.prod = make_produit(self.co, sku='RMA-P')
        self.inst, self.client = make_installation(self.co, ref='CHT-RMA')
        self.equip = make_equipement(self.co, self.user, self.prod, self.inst,
                                     serie='SN-RMA-1')

    def test_create_warranty_claim(self):
        r = self.api.post('/api/django/sav/warranty-claims/', {
            'equipement': self.equip.pk,
            'description': 'Onduleur défaillant sous garantie',
            'date_signalement': date.today().isoformat(),
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['statut'], 'ouvert')

    def test_meme_cle_une_seule_reclamation_meme_reponse(self):
        corps = {'equipement': self.equip.pk, 'description': 'Envoyée deux fois'}
        premiere, rejeu = (self.api.post(
            '/api/django/sav/warranty-claims/', corps, format='json',
            HTTP_IDEMPOTENCY_KEY='rma-double-clic') for _ in range(2))
        self.assertEqual((rejeu.status_code, rejeu.data['id']),
                         (201, premiere.data['id']))
        self.assertEqual(WarrantyClaim.objects.filter(company=self.co).count(), 1)

    def test_claim_linked_to_ticket(self):
        t = make_ticket(self.co, self.user, self.client, self.inst, self.equip)
        r = self.api.post('/api/django/sav/warranty-claims/', {
            'equipement': self.equip.pk,
            'ticket': t.pk,
            'description': 'Test RMA ticket',
        }, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data['ticket'], t.pk)

    def test_update_rma_ref(self):
        claim = WarrantyClaim.objects.create(
            company=self.co, equipement=self.equip,
            statut='ouvert', created_by=self.user)
        r = self.api.patch(f'/api/django/sav/warranty-claims/{claim.pk}/', {
            'rma_ref': 'HW-2026-001',
            'statut': 'envoye',
        }, format='json')
        self.assertEqual(r.status_code, 200)
        claim.refresh_from_db()
        self.assertEqual(claim.rma_ref, 'HW-2026-001')

    def test_company_isolation(self):
        """FG83 — RMA d'une société n'est pas visible par l'autre."""
        other = make_company(slug='rma-other', nom='RMA Other')
        other_user = make_user(other, username='rma_other_u')
        WarrantyClaim.objects.create(
            company=self.co, equipement=self.equip, statut='ouvert',
            created_by=self.user)
        other_api = auth(other_user)
        r = other_api.get('/api/django/sav/warranty-claims/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 0)

    def test_filter_by_equipement(self):
        WarrantyClaim.objects.create(
            company=self.co, equipement=self.equip, statut='ouvert',
            created_by=self.user)
        r = self.api.get(f'/api/django/sav/warranty-claims/?equipement={self.equip.pk}')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 1)

    def test_filtres_identifiants_illisibles_repondent_400(self):
        # api-fuzz ERR-ENF11-FUZZ-SAV : `?equipement=abc` levait une
        # ValueError de l'ORM (500) ; le filtre est borné comme son schéma.
        for requete in ('equipement=abc', 'ticket=0', 'ticket=null'):
            r = self.api.get(f'/api/django/sav/warranty-claims/?{requete}')
            self.assertEqual(r.status_code, 400, (requete, r.content))
        r = self.api.get('/api/django/sav/warranty-claims/?equipement=&ticket=')
        self.assertEqual(r.status_code, 200, r.content)

    def test_formulaire_refuse_415_json_seul(self):
        # Aucun upload sur ce viewset : le schéma ne publie que le JSON.
        r = self.api.post('/api/django/sav/warranty-claims/',
                          {'equipement': self.equip.pk}, format='multipart')
        self.assertEqual(r.status_code, 415, r.content)

    def test_cross_company_equipement_rejected(self):
        """FG83 — Équipement d'une autre société est rejeté."""
        other = make_company(slug='rma-cross', nom='RMA Cross')
        other_user = make_user(other, username='rma_cross_u')
        other_prod = make_produit(other, sku='OND-CROSS')
        other_inst, _ = make_installation(other, ref='CHT-CROSS')
        other_equip = make_equipement(other, other_user, other_prod, other_inst,
                                      serie='SN-CROSS')
        r = self.api.post('/api/django/sav/warranty-claims/', {
            'equipement': other_equip.pk,
            'description': 'Cross-company test',
        }, format='json')
        self.assertEqual(r.status_code, 400)

    def test_equipement_sert_fournisseur_du_produit(self):
        """ASAV118 — la liste des équipements sert ``produit_fournisseur``."""
        from apps.stock.models import Fournisseur
        f1 = Fournisseur.objects.create(company=self.co, nom='Huawei Maroc')
        Produit.objects.filter(pk=self.prod.pk).update(fournisseur=f1)
        sans = make_equipement(self.co, self.user,
                               make_produit(self.co, sku='RMA-P2'), self.inst,
                               serie='SN-RMA-2')
        r = self.api.get('/api/django/sav/equipements/?page_size=100')
        self.assertEqual(r.status_code, 200, r.content)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        par_id = {row['id']: row for row in rows}
        self.assertEqual(par_id[self.equip.pk]['produit_fournisseur'], f1.pk)
        self.assertIsNone(par_id[sans.pk]['produit_fournisseur'])


# ── FG85 — QR équipements ────────────────────────────────────────────────────

class TestEquipementQR(TestCase):
    def setUp(self):
        self.co = make_company(slug='qr-co', nom='QR Co')
        self.user = make_user(self.co, username='qr_admin')
        self.api = auth(self.user)
        self.prod = make_produit(self.co, sku='QR-P')
        self.inst, self.client = make_installation(self.co, ref='CHT-QR')

    def test_token_set_at_creation(self):
        """FG85 — Le jeton EQUIP:<id> est posé à la création via l'API."""
        r = self.api.post('/api/django/sav/equipements/', {
            'produit': self.prod.id, 'installation': self.inst.id,
            'numero_serie': 'SN-QR-1',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        equip = Equipement.objects.get(pk=r.data['id'])
        self.assertEqual(equip.equipement_token, f'EQUIP:{equip.pk}')

    def test_etiquettes_action_returns_html(self):
        """FG85 — /etiquettes/ renvoie du HTML avec le token."""
        r_e = self.api.post('/api/django/sav/equipements/', {
            'produit': self.prod.id, 'installation': self.inst.id,
            'numero_serie': 'SN-QR-2',
        }, format='json')
        equip_id = r_e.data['id']
        r = self.api.get(f'/api/django/sav/equipements/etiquettes/?ids={equip_id}')
        self.assertEqual(r.status_code, 200)
        self.assertIn('text/html', r['Content-Type'])
        self.assertIn(f'EQUIP:{equip_id}', r.content.decode())

    def test_etiquettes_symbologie_inconnue_repond_400(self):
        # api-fuzz ERR-ENF11-FUZZ-SAV : `symbology` ne vaut que qr|code128
        # (vide = défaut) — plus de repli silencieux sur une valeur inconnue.
        r = self.api.get('/api/django/sav/equipements/etiquettes/?symbology=AAA')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('symbology', r.data)

    def test_resolve_equip_token(self):
        """FG85 — /stock/produits/resolve/?code=EQUIP:<id> résout l'équipement."""
        equip = make_equipement(self.co, self.user, self.prod, self.inst,
                                serie='SN-QR-3')
        r = self.api.get(f'/api/django/stock/produits/resolve/?code=EQUIP:{equip.pk}')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['type'], 'equipement')
        self.assertEqual(r.data['id'], equip.pk)

    def test_resolve_equip_other_company_404(self):
        """FG85 — Équipement d'une autre société → 404."""
        other = make_company(slug='qr-other', nom='QR Other')
        other_user = make_user(other, username='qr_other_u')
        other_prod = make_produit(other, sku='QR-OTHER')
        other_inst, _ = make_installation(other, ref='CHT-QR-OTHER')
        other_equip = make_equipement(other, other_user, other_prod, other_inst,
                                      serie='SN-QR-OTHER')
        r = self.api.get(f'/api/django/stock/produits/resolve/?code=EQUIP:{other_equip.pk}')
        self.assertEqual(r.status_code, 404)


# ── FG87 — Base de connaissances SAV ─────────────────────────────────────────

class TestKbArticle(TestCase):
    def setUp(self):
        self.co = make_company(slug='kb-co', nom='KB Co')
        self.user = make_user(self.co, username='kb_admin')
        self.api = auth(self.user)

    def test_create_kb_article(self):
        r = self.api.post('/api/django/sav/kb-articles/', {
            'titre': 'Erreur E07 Huawei SUN2000',
            'corps': 'Vérifier les strings, tester la résistance à la terre.',
            'categorie': 'Onduleur',
            'tags': ['E07', 'Huawei', 'string'],
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['categorie'], 'Onduleur')

    def test_search_by_title(self):
        KbArticle.objects.create(
            company=self.co, titre='Code E07 onduleur', corps='Body',
            actif=True)
        r = self.api.get('/api/django/sav/kb-articles/?search=E07')
        self.assertEqual(r.status_code, 200)
        self.assertGreater(r.data['count'], 0)

    def test_filter_by_categorie(self):
        KbArticle.objects.create(
            company=self.co, titre='Pompe défaillante', corps='HMT trop élevée',
            categorie='Pompage', actif=True)
        KbArticle.objects.create(
            company=self.co, titre='Onduleur E07', corps='Check strings',
            categorie='Onduleur', actif=True)
        r = self.api.get('/api/django/sav/kb-articles/?categorie=Pompage')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 1)
        self.assertEqual(r.data['results'][0]['categorie'], 'Pompage')

    def test_company_isolation(self):
        """FG87 — Articles d'une autre société invisibles."""
        other = make_company(slug='kb-other', nom='KB Other')
        other_user = make_user(other, username='kb_other_u')
        KbArticle.objects.create(
            company=self.co, titre='Article Co1', corps='Corps', actif=True)
        other_api = auth(other_user)
        r = other_api.get('/api/django/sav/kb-articles/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 0)

    def test_patch_vide_rend_les_libelles_lies_a_null(self):
        # api-fuzz ERR-ENF11-FUZZ-SAV : sur un PATCH (sérialiseur partiel) DRF
        # SAUTAIT un champ `source='produit.nom'` dont le lien est vide dès qu'il
        # portait un `default` — la clé manquait alors que le schéma l'exige.
        art = KbArticle.objects.create(
            company=self.co, titre='Sans produit', corps='Texte', actif=True)
        r = self.api.patch(
            f'/api/django/sav/kb-articles/{art.pk}/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn('produit_nom', r.data)
        self.assertIsNone(r.data['produit_nom'])

    def test_filtre_produit_illisible_repond_400(self):
        for brut in ('abc', '0', 'null'):
            r = self.api.get(f'/api/django/sav/kb-articles/?produit={brut}')
            self.assertEqual(r.status_code, 400, (brut, r.content))
            self.assertIn('produit', r.data)

    def test_filter_by_produit(self):
        """FG87 — Filtrage d'articles par produit (lien depuis ticket)."""
        prod = make_produit(self.co, sku='KB-PROD')
        KbArticle.objects.create(
            company=self.co, titre='Notice produit', corps='Instructions',
            produit=prod, actif=True)
        r = self.api.get(f'/api/django/sav/kb-articles/?produit={prod.pk}')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 1)


# ── FG89 — Prévision pièces SAV ───────────────────────────────────────────────

class TestPartsF89(TestCase):
    def setUp(self):
        self.co = make_company(slug='parts-co', nom='Parts Co')
        self.user = make_user(self.co, username='parts_admin')
        self.api = auth(self.user)
        self.prod = make_produit(self.co, sku='PIECE-1')
        self.inst, self.client = make_installation(self.co, ref='CHT-PARTS')

    def test_parts_forecast_empty(self):
        r = self.api.get('/api/django/sav/insights/sav-parts-forecast/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data, [])

    def test_parts_forecast_aggregates_consumption(self):
        t = make_ticket(self.co, self.user, self.client, self.inst)
        PieceConsommee.objects.create(
            company=self.co, ticket=t, produit=self.prod, quantite=Decimal('3'))
        r = self.api.get('/api/django/sav/insights/sav-parts-forecast/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 1)
        row = r.data[0]
        self.assertEqual(row['produit'], self.prod.pk)
        self.assertEqual(float(row['total_consomme']), 3.0)
        self.assertIn('qte_suggere_reappro', row)

    def test_parts_forecast_months_invalide_repond_400(self):
        # ENF11 — jamais 500 sur une fenêtre non numérique ou démesurée.
        for valeur in ('abc', '0', '-3', '99999999999'):
            r = self.api.get(
                '/api/django/sav/insights/sav-parts-forecast/',
                {'months': valeur})
            self.assertEqual(r.status_code, 400, valeur)

    def test_parts_forecast_company_isolation(self):
        """FG89 — Les pièces d'une autre société n'apparaissent pas."""
        other = make_company(slug='parts-other', nom='Parts Other')
        other_user = make_user(other, username='parts_other_u')
        other_prod = make_produit(other, sku='PIECE-OTHER')
        other_inst, other_client = make_installation(other, ref='CHT-PARTS-O')
        t = make_ticket(other, other_user, other_client, other_inst)
        PieceConsommee.objects.create(
            company=other, ticket=t, produit=other_prod, quantite=Decimal('5'))
        r = self.api.get('/api/django/sav/insights/sav-parts-forecast/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data, [])

    def test_analyses_sav_refusees_sans_lecture_sav(self):
        """ADRG72 (C-ADRG-019) — les trois analyses SAV exigent la lecture du
        module SAV : Admin Ventes (rôle LIVRÉ sans code SAV) ⇒ 403 aux trois,
        Technicien ⇒ 200 aux trois. Mutant : remettre ``IsAnyRole`` sur une
        des trois ⇒ échec."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            ADMIN_VENTES_PERMISSIONS, TECHNICIEN_PERMISSIONS)
        t = make_ticket(self.co, self.user, self.client, self.inst)
        make_equipement(self.co, self.user, self.prod, self.inst)
        PieceConsommee.objects.create(
            company=self.co, ticket=t, produit=self.prod, quantite=Decimal('1'))
        comptes = {}
        for nom, perms in (('Admin Ventes', ADMIN_VENTES_PERMISSIONS),
                           ('Technicien', TECHNICIEN_PERMISSIONS)):
            role = Role.objects.create(
                company=self.co, nom=nom, est_systeme=True,
                permissions=list(perms))
            comptes[nom] = auth(User.objects.create_user(
                username=f'adrg72_{nom.split()[0].lower()}', password='x',
                role_legacy='normal', company=self.co, role=role))
        routes = ('sav-parts-forecast/', 'sav-pannes/', 'sav-fiabilite/')
        for route in routes:
            url = f'/api/django/sav/insights/{route}'
            self.assertEqual(
                comptes['Admin Ventes'].get(url).status_code, 403, route)
            self.assertEqual(
                comptes['Technicien'].get(url).status_code, 200, route)


# ── FG90 — nb_tickets_12m ────────────────────────────────────────────────────

class TestFg90NbTickets12m(TestCase):
    def setUp(self):
        self.co = make_company(slug='fg90-co', nom='FG90 Co')
        self.user = make_user(self.co, username='fg90_admin')
        self.api = auth(self.user)
        self.prod = make_produit(self.co, sku='FG90-P')
        self.inst, self.client = make_installation(self.co, ref='CHT-FG90')
        self.equip = make_equipement(self.co, self.user, self.prod, self.inst,
                                     serie='SN-FG90')

    def test_nb_tickets_12m_zero_initially(self):
        r = self.api.get(f'/api/django/sav/equipements/{self.equip.pk}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['nb_tickets_12m'], 0)

    def test_nb_tickets_12m_counts_recent_correctif(self):
        make_ticket(self.co, self.user, self.client, self.inst, self.equip)
        make_ticket(self.co, self.user, self.client, self.inst, self.equip)
        r = self.api.get(f'/api/django/sav/equipements/{self.equip.pk}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['nb_tickets_12m'], 2)

    def test_nb_tickets_12m_excludes_preventif(self):
        """FG90 — Les tickets préventifs ne comptent pas."""
        from apps.ventes.utils.references import create_with_reference

        def _create(ref):
            return Ticket.objects.create(
                company=self.co, reference=ref, client=self.client,
                installation=self.inst, equipement=self.equip,
                type='preventif', statut='nouveau',
                date_ouverture=date.today(), created_by=self.user)
        create_with_reference(Ticket, 'SAV', self.co, _create)
        r = self.api.get(f'/api/django/sav/equipements/{self.equip.pk}/')
        self.assertEqual(r.data['nb_tickets_12m'], 0)

    def test_nb_tickets_ouverts_in_serializer(self):
        """FG90 — nb_tickets_ouverts et nb_tickets_12m exposés côté API."""
        make_ticket(self.co, self.user, self.client, self.inst, self.equip)
        r = self.api.get(f'/api/django/sav/equipements/{self.equip.pk}/')
        self.assertIn('nb_tickets_ouverts', r.data)
        self.assertIn('nb_tickets_12m', r.data)
        self.assertEqual(r.data['nb_tickets_ouverts'], 1)
        self.assertEqual(r.data['nb_tickets_12m'], 1)


# ── FG84 — Historique production monitoring ───────────────────────────────────

class TestFg84MonitoringHistory(TestCase):
    def setUp(self):
        from apps.monitoring.models import MonitoringConfig, ProductionReading
        self.co = make_company(slug='fg84-co', nom='FG84 Co')
        self.user = make_user(self.co, username='fg84_admin')
        self.api = auth(self.user)
        self.inst, _ = make_installation(self.co, ref='CHT-FG84')
        # Crée la config de monitoring.
        self.config = MonitoringConfig.objects.create(
            company=self.co, installation=self.inst,
            expected_annual_kwh=Decimal('12000'))
        # Insère 3 relevés sur les derniers mois.
        for i in range(3):
            d = date.today().replace(day=15) - timedelta(days=30 * i)
            ProductionReading.objects.create(
                company=self.co, installation=self.inst,
                date=d, period_days=30, energy_kwh=Decimal('900'),
                source='manual', created_by=self.user)

    def test_history_returns_data(self):
        r = self.api.get(
            f'/api/django/monitoring/configs/{self.config.pk}/history/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn('data', r.data)
        self.assertGreater(len(r.data['data']), 0)

    def test_history_includes_expected_kwh(self):
        r = self.api.get(
            f'/api/django/monitoring/configs/{self.config.pk}/history/')
        self.assertEqual(r.status_code, 200)
        # expected_annual_kwh renseigné → expected_kwh présent dans chaque point.
        for pt in r.data['data']:
            self.assertIn('expected_kwh', pt)
            self.assertIsNotNone(pt['expected_kwh'])
            self.assertIn('ratio_pct', pt)

    def test_history_csv_export(self):
        r = self.api.get(
            f'/api/django/monitoring/configs/{self.config.pk}/history/?export=csv')
        self.assertEqual(r.status_code, 200)
        self.assertIn('text/csv', r['Content-Type'])
        content = b''.join(r.streaming_content).decode()
        self.assertIn('month', content)
        self.assertIn('actual_kwh', content)

    def test_history_company_isolation(self):
        """FG84 — La config d'une autre société n'est pas accessible."""
        other = make_company(slug='fg84-other', nom='FG84 Other')
        other_user = make_user(other, username='fg84_other_u')
        other_api = auth(other_user)
        r = other_api.get(
            f'/api/django/monitoring/configs/{self.config.pk}/history/')
        self.assertEqual(r.status_code, 404)


class CorpsStrictsCi997Tests(TestCase):
    """CI #997 api-fuzz : le schéma publié dit EXACTEMENT ce que le serveur lit
    (texte/booléen stricts, JSON non nuls déclarés listes, décimal sans chaîne
    vide)."""

    def _refus(self, classe, corps, champ):
        ser = classe(data=corps, partial=True)
        self.assertFalse(ser.is_valid(), (classe.__name__, corps))
        self.assertIn(champ, ser.errors)

    def test_types_stricts(self):
        from apps.sav import serializers as S
        for classe, corps, champ in (
                (S.AlarmeOnduleurSerializer, {'description': 0}, 'description'),
                (S.WarrantyClaimSerializer, {'description': 0}, 'description'),
                (S.CategorieEquipementSerializer, {'alias_email': 0},
                 'alias_email'),
                (S.CompatibilitePieceSerializer, {'note': 0}, 'note'),
                (S.EquipeMaintenanceSerializer, {'actif': 0}, 'actif'),
                (S.EquipeMaintenanceSerializer, {'membres': {}}, 'membres'),
                (S.KbArticleSerializer, {'tags': None}, 'tags'),
                (S.KbArticleSerializer, {'tags': [1]}, 'tags'),
                (S.WorksheetMaintenanceModeleSerializer, {'champs': None},
                 'champs'),
                (S.ReponseTypeSerializer, {'canaux_autorises': {}},
                 'canaux_autorises')):
            with self.subTest(classe=classe.__name__, corps=corps):
                self._refus(classe, corps, champ)

    def test_valeurs_conformes_acceptees(self):
        from apps.sav import serializers as S
        for classe, corps in (
                (S.KbArticleSerializer, {'tags': ['a', '']}),
                (S.WorksheetMaintenanceModeleSerializer,
                 {'champs': [{'cle': 'p', 'type': 'nombre'}]}),
                (S.ReponseTypeSerializer, {'canaux_autorises': None}),
                (S.ReponseTypeSerializer, {'canaux_autorises': ['email']})):
            with self.subTest(classe=classe.__name__, corps=corps):
                ser = classe(data=corps, partial=True)
                self.assertTrue(ser.is_valid(), ser.errors)

    def test_prix_prestation_chaine_vide_refusee(self):
        from apps.sav.serializers_maintenance import PrestationContratSerializer
        for valeur, ok in (('', False), ('  ', False), (None, True),
                           ('12.50', True), (12.5, True)):
            ser = PrestationContratSerializer(data={'prix_ht': valeur},
                                              partial=True)
            with self.subTest(valeur=valeur):
                self.assertEqual(ser.is_valid(), ok, ser.errors)

    def test_deuxieme_passe_corps_stricts(self):
        # CI #997 api-fuzz (2e passe) : TOUS les champs de ces corps sont exacts
        # (booléen 0, entier chaîne, nombre pour un décimal-chaîne → 400).
        from apps.sav import serializers as S
        from apps.sav.serializers_maintenance import (
            ContratMaintenanceSerializer, PrestationContratSerializer)
        for classe, corps, champ in (
                (S.KbArticleSerializer, {'actif': 0}, 'actif'),
                (S.KbArticleSerializer, {'corps': 0}, 'corps'),
                (S.WorksheetMaintenanceModeleSerializer, {'actif': 0}, 'actif'),
                (S.WarrantyClaimSerializer, {'fournisseur_id_ext': '5'},
                 'fournisseur_id_ext'),
                (S.WarrantyClaimSerializer, {'cout_recupere': 5},
                 'cout_recupere'),
                (ContratMaintenanceSerializer, {'actif': 0}, 'actif'),
                (ContratMaintenanceSerializer, {'notes': 0}, 'notes'),
                (ContratMaintenanceSerializer, {'equipements': {}},
                 'equipements'),
                (PrestationContratSerializer, {'incluse': 0}, 'incluse'),
                (PrestationContratSerializer, {'id': '1'}, 'id')):
            ser = classe(data=corps, partial=True)
            self.assertFalse(ser.is_valid(), (classe.__name__, corps))
            self.assertIn(champ, ser.errors, (classe.__name__, corps))

    def test_deuxieme_passe_valeurs_conformes(self):
        # Les écrans envoient `prix`/`prix_ht` en chaîne OU nombre, une
        # réclamation sans coût (`""`) et un fournisseur numérique : acceptés.
        from apps.sav import serializers as S
        from apps.sav.serializers_maintenance import (
            ContratMaintenanceSerializer, PrestationContratSerializer)
        for classe, corps in (
                (S.WarrantyClaimSerializer, {'cout_recupere': ''}),
                (S.WarrantyClaimSerializer, {'cout_recupere': '12.50',
                                             'fournisseur_id_ext': 5}),
                (ContratMaintenanceSerializer, {'prix': '1200.00'}),
                (ContratMaintenanceSerializer, {'prix': 1200}),
                (ContratMaintenanceSerializer, {'duree_mois': '12'}),
                (PrestationContratSerializer, {'prix_ht': 0}),
                (PrestationContratSerializer, {'prix_ht': '0'})):
            ser = classe(data=corps, partial=True)
            self.assertTrue(ser.is_valid(), (classe.__name__, corps, ser.errors))
