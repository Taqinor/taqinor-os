"""ZSAL3 — CRUD des équipes commerciales (Paramètres → CRM), distinct du
dashboard « Mes équipes » (tests_zsal3_equipes.py, qui couvre stats_equipe()).

Covers:
  - Lecture ouverte à tout rôle, écriture réservée au palier ADMIN
    (ACRM26 : une équipe pilote une portée — un responsable non admin ne
    s'y nomme plus).
  - Société forcée côté serveur (jamais acceptée du corps de la requête).
  - Isolation multi-tenant (une équipe d'une autre société n'apparaît jamais,
    n'est jamais modifiable/supprimable via l'API).
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import EquipeCommerciale

User = get_user_model()


def make_company(slug='zsal3crud-co'):
    from authentication.models import Company
    return Company.objects.get_or_create(slug=slug, defaults={'nom': slug})[0]


def role_ecriture_crm(company):
    """ADRG15 — rôle fin des chefs d'équipe / directeurs des tests : écrire
    la règle d'équipe exige ``crm_modifier`` (sans ``crm_creer`` : hors
    rotation des leads, comme les comptes hérités qu'ils remplacent)."""
    from apps.roles.models import Role
    return Role.objects.get_or_create(
        company=company, nom='Chef test ADRG15', defaults={'permissions': [
            'crm_voir', 'crm_modifier', 'client_pii_voir']})[0]


class TestEquipeCommercialeCRUD(TestCase):
    def setUp(self):
        self.company = make_company()
        self.other_company = make_company('zsal3crud-other')
        # ACRM26 — l'écriture des équipes est réservée au palier admin.
        self.resp = User.objects.create_user(
            username='zsal3cruresp', password='x', role_legacy='admin',
            company=self.company)
        self.commercial = User.objects.create_user(
            username='zsal3crucommercial', password='x', company=self.company)
        self.api = APIClient()

    def auth_as(self, user):
        token = AccessToken.for_user(user)
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_responsable_cree_une_equipe_societe_forcee(self):
        self.auth_as(self.resp)
        resp = self.api.post('/api/django/crm/equipes/', {
            'nom': 'Équipe Sud',
            'company': self.other_company.id,  # doit être ignoré
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        equipe = EquipeCommerciale.objects.get(id=resp.data['id'])
        self.assertEqual(equipe.company_id, self.company.id)

    def test_commercial_peut_lire_mais_pas_creer(self):
        EquipeCommerciale.objects.create(company=self.company, nom='Équipe Nord')
        self.auth_as(self.commercial)
        resp = self.api.get('/api/django/crm/equipes/')
        self.assertEqual(resp.status_code, 200)
        create_resp = self.api.post(
            '/api/django/crm/equipes/', {'nom': 'Tentative'}, format='json')
        self.assertEqual(create_resp.status_code, 403)

    def test_membres_et_nb_membres_reflete_la_composition(self):
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Équipe Ouest')
        equipe.membres.set([self.commercial])
        self.auth_as(self.resp)
        resp = self.api.get(f'/api/django/crm/equipes/{equipe.id}/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['nb_membres'], 1)
        self.assertIn(self.commercial.id, resp.data['membres'])

    def test_cross_company_404_sur_detail_update_delete(self):
        equipe_autre = EquipeCommerciale.objects.create(
            company=self.other_company, nom='Équipe Ailleurs')
        self.auth_as(self.resp)
        get_resp = self.api.get(f'/api/django/crm/equipes/{equipe_autre.id}/')
        self.assertEqual(get_resp.status_code, 404)
        patch_resp = self.api.patch(
            f'/api/django/crm/equipes/{equipe_autre.id}/',
            {'nom': 'Renommée'}, format='json')
        self.assertEqual(patch_resp.status_code, 404)
        del_resp = self.api.delete(f'/api/django/crm/equipes/{equipe_autre.id}/')
        self.assertEqual(del_resp.status_code, 404)
        equipe_autre.refresh_from_db()
        self.assertEqual(equipe_autre.nom, 'Équipe Ailleurs')

    def test_responsable_archive_une_equipe(self):
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Équipe À archiver')
        self.auth_as(self.resp)
        resp = self.api.patch(
            f'/api/django/crm/equipes/{equipe.id}/', {'actif': False}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        equipe.refresh_from_db()
        self.assertFalse(equipe.actif)


class TestEquipeStructurePersonnel(TestCase):
    """Fondateur 26/10/2026 — l'équipe est la source de « qui encadre qui » :
    son responsable devient le superviseur de ses membres, une personne
    n'appartient qu'à une équipe, et une seule équipe reçoit les leads."""

    URL = '/api/django/crm/equipes/'

    def setUp(self):
        self.company = make_company('structure-co')
        self.admin = User.objects.create_user(
            username='struct_admin', password='x', role_legacy='admin',
            company=self.company)
        self.chef = User.objects.create_user(
            username='struct_chef', password='x', company=self.company)
        self.m1 = User.objects.create_user(
            username='struct_m1', password='x', company=self.company)
        self.m2 = User.objects.create_user(
            username='struct_m2', password='x', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')

    def _creer(self, nom, membres, responsable=None, **extra):
        r = self.api.post(self.URL, {
            'nom': nom, 'membres': [u.id for u in membres],
            'responsable': responsable.id if responsable else None, **extra,
        }, format='json')
        return r

    def _sup(self, user):
        user.refresh_from_db()
        return user.supervisor_id

    def test_responsable_devient_superviseur_des_membres(self):
        r = self._creer('Casa', [self.m1, self.m2], self.chef)
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self._sup(self.m1), self.chef.id)
        self.assertEqual(self._sup(self.m2), self.chef.id)
        self.assertIsNone(self._sup(self.chef))

    def test_membre_retire_ou_equipe_supprimee_libere_le_superviseur(self):
        r = self._creer('Casa', [self.m1, self.m2], self.chef)
        eid = r.data['id']
        r = self.api.patch(f'{self.URL}{eid}/', {'membres': [self.m2.id]},
                           format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIsNone(self._sup(self.m1))
        self.assertEqual(self._sup(self.m2), self.chef.id)
        self.assertEqual(self.api.delete(f'{self.URL}{eid}/').status_code, 204)
        self.assertIsNone(self._sup(self.m2))

    def test_une_personne_une_seule_equipe(self):
        self.assertEqual(self._creer('Casa', [self.m1], self.chef).status_code, 201)
        r = self._creer('Rabat', [self.m1])
        # api-fuzz-full 27/10 — refus d'ÉTAT (corps conforme) : 409, ENF11.
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('membres', r.data)

    def test_cycle_refuse(self):
        # m1 encadre déjà le chef : il ne peut pas devenir membre de son équipe.
        self.chef.supervisor = self.m1
        self.chef.save(update_fields=['supervisor'])
        r = self._creer('Casa', [self.m1], self.chef)
        self.assertEqual(r.status_code, 409, r.content)

    def test_une_seule_equipe_recoit_les_leads(self):
        a = self._creer('Casa', [self.m1], self.chef, recoit_leads=True)
        b = self._creer('Rabat', [self.m2], recoit_leads=True)
        self.assertEqual(b.status_code, 201, b.content)
        self.assertFalse(
            EquipeCommerciale.objects.get(pk=a.data['id']).recoit_leads)
        self.assertTrue(
            EquipeCommerciale.objects.get(pk=b.data['id']).recoit_leads)


class TestVisibiliteMembreEquipe(TestCase):
    """Fondateur 26/10/2026 — un Commercial (``records_scope_soi``) ne voit
    pas les leads de ses coéquipiers ; le responsable d'équipe les voit."""

    def test_membre_voit_les_siens_responsable_voit_l_equipe(self):
        from apps.crm.models import Lead
        from apps.crm.selectors import leads_visibles
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, SCOPE_SELF, SCOPE_TEAM)

        self.assertIn(SCOPE_SELF, COMMERCIAL_PERMISSIONS)
        self.assertNotIn(SCOPE_TEAM, COMMERCIAL_PERMISSIONS)
        company = make_company('visibilite-co')
        role = Role.objects.create(
            company=company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        chef = User.objects.create_user(
            username='vis_chef', password='x', company=company, role=role)
        a = User.objects.create_user(
            username='vis_a', password='x', company=company, role=role,
            supervisor=chef)
        b = User.objects.create_user(
            username='vis_b', password='x', company=company, role=role,
            supervisor=chef)
        la = Lead.objects.create(company=company, nom='A', owner=a)
        lb = Lead.objects.create(company=company, nom='B', owner=b)
        self.assertEqual(
            set(leads_visibles(a, company).values_list('id', flat=True)),
            {la.id})
        self.assertEqual(
            set(leads_visibles(chef, company).values_list('id', flat=True)),
            {la.id, lb.id})


class TestEquipeAnterieureEditable(TestCase):
    """Une équipe d'avant la règle « une seule équipe » dont un membre figure
    aussi ailleurs reste renommable ; seul un AJOUT est contrôlé."""

    def test_renommer_equipe_chevauchante_autorise(self):
        company = make_company('legacy-co')
        admin = User.objects.create_user(
            username='legacy_admin', password='x', role_legacy='admin',
            company=company)
        m = User.objects.create_user(
            username='legacy_m', password='x', company=company)
        e1 = EquipeCommerciale.objects.create(company=company, nom='Un')
        e2 = EquipeCommerciale.objects.create(company=company, nom='Deux')
        e1.membres.set([m])
        e2.membres.set([m])
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(admin)}')
        r = api.patch(f'/api/django/crm/equipes/{e1.id}/', {'nom': 'Un bis'},
                      format='json')
        self.assertEqual(r.status_code, 200, r.content)


def _cles(valeur):
    """Squelette de clés d'un JSON (listes : leur premier élément)."""
    if isinstance(valeur, dict):
        return {k: _cles(v) for k, v in valeur.items()}
    if isinstance(valeur, list):
        return [_cles(valeur[0])] if valeur else []
    return None


class TestDispatchLeads(TestCase):
    """Fondateur 27/10/2026 — file d'attribution du responsable d'équipe
    (contrat ``contract_samples/dispatch_leads.json``) et sa décision."""

    def setUp(self):
        from apps.crm.leads_attribution import default_responsable_for
        from apps.crm.models import Lead
        from apps.parametres.models import CompanyProfile
        self.company = make_company('dispatch-co')
        CompanyProfile.objects.create(company=self.company)
        mk = User.objects.create_user
        chef_role = role_ecriture_crm(self.company)
        self.chef = mk(username='dsp_chef', password='x', company=self.company,
                       role=chef_role)
        self.m1 = mk(username='dsp_m1', password='x', company=self.company,
                     first_name='Sara')
        self.m2 = mk(username='dsp_m2', password='x', company=self.company)
        self.autre_chef = mk(username='dsp_chef2', password='x',
                             company=self.company, role=chef_role)
        self.admin = mk(username='dsp_admin', password='x',
                        role_legacy='admin', company=self.company)
        self.equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Casa', responsable=self.chef,
            recoit_leads=True, confirmation_responsable=True)
        self.equipe.membres.set([self.m1, self.m2])
        self.autre = EquipeCommerciale.objects.create(
            company=self.company, nom='Rabat', responsable=self.autre_chef)
        self.lead = Lead.objects.create(
            company=self.company, nom='Tazi', prenom='Karim',
            ville='Casablanca', owner=default_responsable_for(self.company))
        self.api = APIClient()

    def auth_as(self, user):
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')

    def _attribuer(self, user, owner, lead=None):
        self.auth_as(user)
        return self.api.post(
            f'/api/django/crm/dispatch/{(lead or self.lead).pk}/attribuer/',
            {'owner': owner.pk if owner else None}, format='json')

    def test_choix_fait_sur_la_fiche_jamais_defait_par_la_tache(self):
        # Revue Fable 27/10 : le responsable change le propriétaire depuis la
        # fiche du lead ; à l'échéance, la tâche ne le remet pas au proposé.
        import datetime
        from django.utils import timezone
        from apps.crm.dispatch import attribuer_echeances
        from apps.crm.models_clients import AttributionEnAttente
        self.lead.owner = self.m2
        self.lead.save(update_fields=['owner'])
        attribuer_echeances(timezone.now() + datetime.timedelta(days=30))
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.owner_id, self.m2.pk)
        self.assertFalse(AttributionEnAttente.objects.filter(
            lead=self.lead).exists())

    def test_changement_de_responsable_rapatrie_la_file(self):
        # Revue Fable 27/10 : les leads en attente suivent le nouveau
        # responsable ; sans responsable, ils partent à leur proposition.
        from apps.crm.models_clients import AttributionEnAttente
        self.auth_as(self.admin)
        url = f'/api/django/crm/equipes/{self.equipe.pk}/'
        r = self.api.patch(url, {'responsable': self.autre_chef.pk},
                           format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.owner_id, self.autre_chef.pk)
        self.assertTrue(AttributionEnAttente.objects.filter(
            lead=self.lead).exists())
        avant = AttributionEnAttente.objects.get(lead=self.lead).echeance
        r = self.api.patch(url, {'responsable': None}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        # Échéance avancée (« maintenant ») : la tâche l'attribue à la minute.
        attente = AttributionEnAttente.objects.get(lead=self.lead)
        self.assertLess(attente.echeance, avant)

    def test_changement_de_responsable_depasse_la_version_lue(self):
        # L5F-282 : la fiche lue avant le changement ne peut plus écraser le
        # nouveau responsable en silence.
        self.auth_as(self.admin)
        fiche = f'/api/django/crm/leads/{self.lead.pk}/'
        vue = self.api.get(fiche).data['lock_version']
        r = self.api.patch(f'/api/django/crm/equipes/{self.equipe.pk}/',
                           {'responsable': self.autre_chef.pk}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        corps = {'owner': self.m2.pk, 'lock_version': vue}
        r = self.api.patch(fiche, corps, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()['code'], 'conflit_version')
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.owner_id, self.autre_chef.pk)
        corps['lock_version'] = self.api.get(fiche).data['lock_version']
        r = self.api.patch(fiche, corps, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.owner_id, self.m2.pk)

    def test_la_permanence_du_moment_est_proposee_en_premier(self):
        # CADV104 : permanence samedi 14/11/2026 matin = Sara (m1), dimanche
        # 15/11 après-midi = le responsable ; sans permanence : règles puis
        # rotation comme avant. Rota écrite et relue par l'API.
        import datetime
        from unittest import mock
        from apps.crm import dispatch, horaires
        lignes = [
            {'date': '2026-11-14', 'demi_journee': 'matin',
             'commercial': self.m1.pk},
            {'date': '2026-11-15', 'demi_journee': 'apres_midi',
             'commercial': self.chef.pk},
        ]
        url = f'/api/django/crm/dispatch/permanences/{self.equipe.pk}/'
        self.auth_as(self.m1)  # un membre ne règle pas la rota
        self.assertEqual(self.api.put(
            url, {'permanences': lignes}, format='json').status_code, 403)
        self.auth_as(self.chef)
        r = self.api.put(url, {'permanences': lignes}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        r = self.api.get(url)
        self.assertEqual(
            [(p['date'], p['demi_journee'], p['commercial'], p['libelle'])
             for p in r.json()['permanences']],
            [('2026-11-14', 'matin', self.m1.pk, 'Permanence samedi matin'),
             ('2026-11-15', 'apres_midi', self.chef.pk,
              'Permanence dimanche après-midi')])
        # Une ligne par (équipe, date, demi-journée) : reposer = remplacer.
        self.api.put(url, {'permanences': [dict(lignes[0], commercial=self.m2.pk)]},
                     format='json')
        self.assertEqual(len(self.api.get(url).json()['permanences']), 2)
        self.api.put(url, {'permanences': lignes[:1]}, format='json')
        # Commercial hors équipe : 409 (corps conforme, état refusé).
        r = self.api.put(url, {'permanences': [{
            'date': '2026-11-16', 'demi_journee': 'matin',
            'commercial': self.autre_chef.pk}]}, format='json')
        self.assertEqual(r.status_code, 409, r.content)

        def a(jour, h):
            return datetime.datetime(2026, 11, jour, h, tzinfo=horaires.CASABLANCA)

        def propose(instant):
            with mock.patch('django.utils.timezone.now', return_value=instant):
                return dispatch.proposer(self.equipe, self.lead)

        self.assertEqual(propose(a(14, 10)),
                         (self.m1, 'Permanence samedi matin'))
        self.assertEqual(propose(a(15, 17)),
                         (self.chef, 'Permanence dimanche après-midi'))
        # Sans permanence saisie ce jour-là : rotation de charge.
        membre, raison = propose(a(16, 10))
        self.assertIn(membre, (self.m1, self.m2))
        self.assertEqual(raison, dispatch.RAISON_ROTATION)

    def test_le_responsable_peut_prendre_le_lead_lui_meme(self):
        # Fondateur 28/10 : le responsable figure parmi les choix (en tête,
        # marqué) et peut s'attribuer le lead, ou être le membre d'une règle.
        self.auth_as(self.chef)
        r = self.api.get('/api/django/crm/dispatch/')
        self.assertEqual(r.status_code, 200, r.content)
        premier = r.json()['membres'][0]
        self.assertEqual((premier['id'], premier['est_responsable']),
                         (self.chef.pk, True))
        self.assertFalse(any(m['est_responsable']
                             for m in r.json()['membres'][1:]))
        r = self._attribuer(self.chef, self.chef)
        self.assertEqual(r.status_code, 200, r.content)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.owner_id, self.chef.pk)
        r = self.api.post('/api/django/crm/regles-attribution/', {
            'equipe': self.equipe.pk, 'membre': self.chef.pk, 'ordre': 0,
            'villes': 'Casablanca'}, format='json')
        self.assertEqual(r.status_code, 201, r.content)

    def test_file_attente_masque_la_pii_sans_droit(self):
        """ALEC35 (C-ALEC-032) — file partagée : un Commercial terrain membre
        (sans `client_pii_voir`) reçoit téléphone, WhatsApp et e-mail à null ;
        un Commercial membre lit les valeurs."""
        from django.core.management import call_command
        from apps.crm.models import Lead
        from apps.roles.models import Role
        call_command('init_roles', verbosity=0)
        Lead.objects.filter(pk=self.lead.pk).update(
            telephone='+212600000035', whatsapp='+212600000035',
            email='alec35@example.invalid')
        EquipeCommerciale.objects.filter(pk=self.equipe.pk).update(
            file_a_prendre=True)

        def membre(nom):
            u = User.objects.create_user(
                username='alec35-' + nom.replace(' ', '-'), password='x',
                company=self.company,
                role=Role.objects.get(company=self.company, nom=nom))
            self.equipe.membres.add(u)
            self.auth_as(u)
            r = self.api.get('/api/django/crm/dispatch/')
            self.assertEqual(r.status_code, 200, r.content)
            ligne = r.json()['leads'][0]
            return [ligne[c] for c in ('telephone', 'whatsapp', 'email')]
        self.assertEqual(membre('Commercial terrain'), [None, None, None])
        self.assertEqual(membre('Commercial'), [
            '+212600000035', '+212600000035', 'alec35@example.invalid'])

    def test_file_reservee_au_responsable_et_a_la_direction(self):
        from apps.roles.models import Role
        rh = Role.objects.create(company=self.company, nom='Admin RH',
                                 permissions=['users_voir'])
        u = User.objects.create_user(username='dsp_rh', password='x',
                                     company=self.company, role=rh)
        self.auth_as(u)
        r = self.api.get('/api/django/crm/dispatch/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['leads'], [])

    def test_file_respecte_le_contrat(self):
        import json
        import pathlib
        chemin = (pathlib.Path(__file__).resolve().parent
                  / 'contract_samples' / 'dispatch_leads.json')
        contrat = json.loads(chemin.read_text(encoding='utf-8'))
        self.auth_as(self.chef)
        r = self.api.get('/api/django/crm/dispatch/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(_cles(r.json()), _cles(contrat['exemple']))
        self.assertEqual(r.json()['en_attente'], 1)
        self.assertEqual(r.json()['leads'][0]['nom'], 'Karim Tazi')
        self.assertEqual(r.json()['equipe']['delai_minutes'], 5)

    def test_file_vide_pour_une_societe_sans_equipe(self):
        seul = User.objects.create_user(
            username='dsp_seul', password='x', company=make_company('dsp-vide'))
        self.auth_as(seul)
        r = self.api.get('/api/django/crm/dispatch/')
        self.assertEqual(r.json(), {'equipe': None, 'en_attente': 0,
                                    'leads': [], 'membres': [],
                                    'equipes_reglables': []})

    def test_responsable_confirme_la_proposition(self):
        from apps.crm.models import LeadActivity
        propose = self.lead.attribution_en_attente.proposee
        r = self._attribuer(self.chef, propose)
        self.assertEqual(r.status_code, 200, r.content)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.owner, propose)
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, body__endswith='(proposition confirmée)').exists())
        # Double clic : le lead n'attend plus → 409.
        self.assertEqual(self._attribuer(self.chef, propose).status_code, 409)

    def test_responsable_choisit_un_autre_membre(self):
        autre = ({self.m1, self.m2}
                 - {self.lead.attribution_en_attente.proposee}).pop()
        self.assertEqual(self._attribuer(self.chef, autre).status_code, 200)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.owner, autre)

    def test_membre_et_responsable_d_une_autre_equipe_refuses(self):
        self.assertEqual(self._attribuer(self.m1, self.m1).status_code, 403)
        self.assertEqual(
            self._attribuer(self.autre_chef, self.m1).status_code, 403)

    def test_admin_peut_attribuer(self):
        self.assertEqual(self._attribuer(self.admin, self.m2).status_code, 200)

    def test_owner_hors_equipe_400(self):
        r = self._attribuer(self.chef, self.autre_chef)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual(self._attribuer(self.chef, None).status_code, 400)

    def test_lead_d_une_autre_societe_404(self):
        from apps.crm.models import Lead
        etranger = Lead.objects.create(
            company=make_company('dsp-autre'), nom='Etranger')
        self.assertEqual(
            self._attribuer(self.admin, self.m1, lead=etranger).status_code, 404)

    def test_regles_responsable_de_son_equipe_seulement(self):
        url = '/api/django/crm/regles-attribution/'
        self.auth_as(self.chef)
        r = self.api.post(url, {'equipe': self.equipe.pk, 'membre': self.m1.pk,
                                'villes': 'Casablanca', 'ordre': 1},
                          format='json')
        self.assertEqual(r.status_code, 201, r.content)
        regle = r.json()['id']
        r = self.api.post(url, {'equipe': self.autre.pk,
                                'membre': self.m1.pk}, format='json')
        self.assertIn(r.status_code, (403, 409), r.content)
        self.auth_as(self.autre_chef)
        self.assertEqual(self.api.patch(f'{url}{regle}/', {'ordre': 2},
                                        format='json').status_code, 403)
        self.assertEqual(self.api.delete(f'{url}{regle}/').status_code, 403)
        self.auth_as(self.m1)
        self.assertEqual(self.api.get(f'{url}?equipe={self.equipe.pk}')
                         .status_code, 200)
        self.assertEqual(self.api.post(url, {'equipe': self.equipe.pk,
                                             'membre': self.m1.pk},
                                       format='json').status_code, 403)

    def test_regle_membre_hors_equipe_409_et_societe_forcee(self):
        url = '/api/django/crm/regles-attribution/'
        self.auth_as(self.admin)
        r = self.api.post(url, {'equipe': self.equipe.pk,
                                'membre': self.autre_chef.pk}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        r = self.api.post(url, {'equipe': self.equipe.pk, 'membre': self.m2.pk,
                                'facture_min': '3000.00',
                                'facture_max': '1000.00'}, format='json')
        # api-fuzz-full 28/10 (ENF11) : max < min est une règle entre deux
        # champs, inexprimable au schéma — 409, même corps nommant le champ.
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('facture_max', r.json())
        # api-fuzz-full 28/10 (ENF11) : équipe inconnue (ou d'une autre
        # société) = 404, même réponse dans les deux cas.
        r = self.api.post(url, {'equipe': 999999, 'membre': self.m2.pk},
                          format='json')
        self.assertEqual(r.status_code, 404, r.content)
        r = self.api.post(url, {'equipe': self.equipe.pk, 'membre': self.m2.pk,
                                'types_installation': ['agricole'],
                                'sources': ['meta_ads'],
                                'company': make_company('dsp-x').pk},
                          format='json')
        self.assertEqual(r.status_code, 201, r.content)
        from apps.crm.models_clients import RegleAttribution
        self.assertEqual(RegleAttribution.objects.get(
            pk=r.json()['id']).company_id, self.company.pk)

    def test_regles_d_une_autre_societe_invisibles(self):
        from apps.crm.models_clients import RegleAttribution
        etrangere = make_company('dsp-etr')
        eq = EquipeCommerciale.objects.create(company=etrangere, nom='X')
        regle = RegleAttribution.objects.create(company=etrangere, equipe=eq)
        self.auth_as(self.admin)
        r = self.api.get('/api/django/crm/regles-attribution/')
        ids = [x['id'] for x in (r.json().get('results', r.json())
                                 if isinstance(r.json(), dict) else r.json())]
        self.assertNotIn(regle.pk, ids)
        self.assertEqual(self.api.patch(
            f'/api/django/crm/regles-attribution/{regle.pk}/', {'ordre': 3},
            format='json').status_code, 404)

    # ── Réglages par responsable / directeur commercial (fondateur, 28/10/2026)
    def _organigramme(self):
        from apps.roles.models import Departement
        mk = User.objects.create_user
        self.directeur = mk(username='dsp_dir', password='x',
                            company=self.company,
                            role=role_ecriture_crm(self.company))
        self.autre_dir = mk(username='dsp_dir2', password='x',
                            company=self.company,
                            role=role_ecriture_crm(self.company))
        commercial = Departement.objects.create(
            company=self.company, nom='Commercial', responsable=self.directeur)
        Departement.objects.create(
            company=self.company, nom='Technique', responsable=self.autre_dir)
        self.equipe.departement = commercial
        self.equipe.save(update_fields=['departement'])

    def _reglages(self, user, equipe, corps):
        self.auth_as(user)
        return self.api.patch(f'/api/django/crm/dispatch/reglages/{equipe.pk}/',
                              corps, format='json')

    def test_reglages_matrice_des_droits(self):
        self._organigramme()
        corps = {'delai_minutes': 7}
        for user, attendu in ((self.chef, 200), (self.directeur, 200),
                              (self.admin, 200), (self.autre_dir, 403),
                              (self.autre_chef, 403), (self.m1, 403)):
            r = self._reglages(user, self.equipe, corps)
            self.assertEqual(r.status_code, attendu, (user.username, r.content))
        etrangere = EquipeCommerciale.objects.create(
            company=make_company('dsp-regl-etr'), nom='Ailleurs')
        self.assertEqual(
            self._reglages(self.admin, etrangere, corps).status_code, 404)

    def test_viewer_responsable_d_equipe_ne_regle_pas(self):
        """ADRG15 (D-ADRG-6) — un « Viewer » responsable d'équipe lit son
        cockpit mais n'écrit ni réglage ni objectif (403 nommant le droit)."""
        from apps.crm.models import ObjectifCommercial
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            COMMERCIAL_RESP_PERMISSIONS, VIEWER_PERMISSIONS)

        def compte(nom, perms):
            return User.objects.create_user(
                username=f'dsp_{nom}', password='x', company=self.company,
                role=Role.objects.create(company=self.company, nom=nom,
                                         permissions=list(perms)))
        viewer = compte('viewer', VIEWER_PERMISSIONS)
        membre = User.objects.create_user(
            username='dsp_m_fes', password='x', company=self.company)
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Fès', responsable=viewer)
        equipe.membres.set([membre])
        r = self._reglages(viewer, equipe, {'delai_minutes': 9})
        self.assertEqual(r.status_code, 403, r.content)
        self.assertIn('crm_modifier', r.json()['detail'])
        self.auth_as(viewer)
        r = self.api.post('/api/django/crm/objectifs/', {
            'owner': membre.pk, 'metric': 'nb_contacts', 'period_type': 'month',
            'period_year': 2026, 'period_month': 10, 'cible': '5'},
            format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertIn('crm_modifier', r.json()['detail'])
        equipe.refresh_from_db()
        self.assertEqual(equipe.delai_attribution_minutes, 5)
        self.assertFalse(ObjectifCommercial.objects.filter(owner=membre).exists())
        self.assertEqual(self.api.get('/api/django/crm/cockpit-equipe/', {
            'equipe': equipe.pk}).status_code, 200)
        equipe.responsable = compte('resp', COMMERCIAL_RESP_PERMISSIONS)
        equipe.save(update_fields=['responsable'])
        self.assertEqual(self._reglages(equipe.responsable, equipe, {
            'delai_minutes': 9}).status_code, 200)

    def test_reglages_ecrit_les_deux_champs_seuls(self):
        r = self._reglages(self.chef, self.equipe, {
            'confirmation_responsable': False, 'delai_minutes': 12,
            'nom': 'Pirate', 'recoit_leads': False})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {'id': self.equipe.pk, 'nom': 'Casa',
                                    'confirmation_responsable': False,
                                    'delai_minutes': 12,
                                    'commercial_par_defaut': None})
        self.equipe.refresh_from_db()
        self.assertEqual(self.equipe.nom, 'Casa')
        self.assertTrue(self.equipe.recoit_leads)
        self.assertFalse(self.equipe.confirmation_responsable)
        self.assertEqual(self.equipe.delai_attribution_minutes, 12)

    def test_reglages_commercial_par_defaut(self):
        # Fondateur 13/11/2026 — le responsable désigne le commercial qui
        # reçoit les leads qu'il n'a pas attribués ; un membre actif de
        # l'équipe seulement, null l'efface.
        r = self._reglages(self.chef, self.equipe, {'commercial_par_defaut': self.m1.pk})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['commercial_par_defaut'], self.m1.pk)
        self.equipe.refresh_from_db()
        self.assertEqual(self.equipe.commercial_par_defaut, self.m1)
        etranger = User.objects.create_user(
            username='dsp_defaut_etr', password='x', company=make_company('dsp-defaut-etr'))
        for cible in (self.autre_chef.pk, etranger.pk, 999999, '5'):
            r = self._reglages(self.chef, self.equipe, {'commercial_par_defaut': cible})
            self.assertEqual(r.status_code, 400, (cible, r.content))
            self.assertIn('commercial_par_defaut', r.json())
        r = self._reglages(self.chef, self.equipe, {'commercial_par_defaut': None})
        self.assertEqual(r.status_code, 200, r.content)
        self.equipe.refresh_from_db()
        self.assertIsNone(self.equipe.commercial_par_defaut)
        self.assertEqual(self._reglages(self.m1, self.equipe, {
            'commercial_par_defaut': self.m1.pk}).status_code, 403)

    def test_reglages_types_json_stricts(self):
        for corps in ({'delai_minutes': 0}, {'delai_minutes': 481},
                      {'delai_minutes': '5'}, {'delai_minutes': True},
                      {'confirmation_responsable': 1},
                      {'confirmation_responsable': 'oui'}):
            r = self._reglages(self.chef, self.equipe, corps)
            self.assertEqual(r.status_code, 400, (corps, r.content))
            self.assertIn(next(iter(corps)), r.json())

    def test_couper_la_confirmation_ne_bloque_aucun_lead(self):
        # Les attentes déjà posées gardent leur échéance : la tâche les
        # attribue toujours à la proposition.
        import datetime
        from django.utils import timezone
        from apps.crm.dispatch import attribuer_echeances
        from apps.crm.models_clients import AttributionEnAttente
        propose = self.lead.attribution_en_attente.proposee
        r = self._reglages(self.chef, self.equipe,
                           {'confirmation_responsable': False})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(AttributionEnAttente.objects.filter(
            lead=self.lead).exists())
        self.assertEqual(
            attribuer_echeances(timezone.now() + datetime.timedelta(days=30)), 1)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.owner_id, propose.pk)

    def test_equipes_reglables_selon_le_role(self):
        self._organigramme()
        EquipeCommerciale.objects.create(
            company=self.company, nom='Archivée', responsable=self.chef,
            actif=False)

        def reglables(user):
            self.auth_as(user)
            r = self.api.get('/api/django/crm/dispatch/')
            self.assertEqual(r.status_code, 200, r.content)
            return [e['nom'] for e in r.json()['equipes_reglables']]

        self.assertEqual(reglables(self.chef), ['Casa'])
        self.assertEqual(reglables(self.directeur), ['Casa'])
        self.assertEqual(reglables(self.autre_chef), ['Rabat'])
        self.assertEqual(reglables(self.admin), ['Casa', 'Rabat'])
        self.assertEqual(reglables(self.autre_dir), [])
        self.assertEqual(reglables(self.m1), [])
        self.auth_as(self.chef)
        ligne = dict(self.api.get('/api/django/crm/dispatch/').json()
                     ['equipes_reglables'][0])
        membres = ligne.pop('membres')
        self.assertEqual(ligne, {'id': self.equipe.pk, 'nom': 'Casa',
                                 'confirmation_responsable': True,
                                 'delai_minutes': 5,
                                 'commercial_par_defaut': None})
        # Membres ACTIFS servis pour l'éditeur de règles (un responsable au
        # rôle Commercial n'a pas accès à /crm/assignable-users/).
        # Le responsable figure en tête des choix (il prend aussi des leads).
        self.assertEqual({m['id'] for m in membres},
                         {self.chef.pk, self.m1.pk, self.m2.pk})

    def test_file_vide_respecte_le_contrat(self):
        import json
        import pathlib
        chemin = (pathlib.Path(__file__).resolve().parent
                  / 'contract_samples' / 'dispatch_leads.json')
        contrat = json.loads(chemin.read_text(encoding='utf-8'))
        self.auth_as(self.m1)
        r = self.api.get('/api/django/crm/dispatch/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(_cles(r.json()), _cles(contrat['exemple_vide']))

    def test_regles_directeur_commercial_de_son_departement(self):
        self._organigramme()
        url = '/api/django/crm/regles-attribution/'
        self.auth_as(self.directeur)
        r = self.api.post(url, {'equipe': self.equipe.pk,
                                'membre': self.m1.pk}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        regle = r.json()['id']
        self.assertEqual(self.api.patch(f'{url}{regle}/', {'ordre': 4},
                                        format='json').status_code, 200)
        self.auth_as(self.autre_dir)
        self.assertEqual(self.api.post(url, {'equipe': self.equipe.pk,
                                             'membre': self.m1.pk},
                                       format='json').status_code, 403)
        self.assertEqual(self.api.patch(f'{url}{regle}/', {'ordre': 2},
                                        format='json').status_code, 403)
        self.assertEqual(self.api.delete(f'{url}{regle}/').status_code, 403)
        self.auth_as(self.admin)
        self.assertEqual(self.api.delete(f'{url}{regle}/').status_code, 204)

    def test_regle_choix_multiples_api(self):
        url = '/api/django/crm/regles-attribution/'
        self.auth_as(self.chef)
        r = self.api.post(url, {
            'equipe': self.equipe.pk, 'membre': self.m1.pk,
            'types_installation': ['agricole', 'industriel', 'agricole'],
            'sources': ['meta_ads', 'site_web']}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()['types_installation'],
                         ['agricole', 'industriel'])
        self.assertEqual(r.json()['sources'], ['meta_ads', 'site_web'])
        r = self.api.post(url, {'equipe': self.equipe.pk,
                                'membre': self.m1.pk}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.json()['types_installation'], r.json()['sources']),
                         ([], []))
        for champ, valeur in (('types_installation', 'agricole'),
                              ('types_installation', ['inconnu']),
                              ('types_installation', [1]),
                              ('sources', {'a': 1}), ('sources', None),
                              ('sources', [''])):
            r = self.api.post(url, {'equipe': self.equipe.pk,
                                    'membre': self.m1.pk, champ: valeur},
                              format='json')
            self.assertEqual(r.status_code, 400, (champ, valeur, r.content))
            self.assertIn(champ, r.json())

    def test_equipe_expose_confirmation_et_delai(self):
        self.auth_as(self.admin)
        url = f'/api/django/crm/equipes/{self.autre.pk}/'
        r = self.api.patch(url, {'confirmation_responsable': True,
                                 'delai_attribution_minutes': 15},
                           format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['delai_attribution_minutes'], 15)
        self.assertEqual(self.api.patch(
            url, {'delai_attribution_minutes': 0}, format='json').status_code, 400)


class TestCockpitEquipe(TestCase):
    """Cockpit d'équipe du responsable (fondateur, 28/10/2026) — contrat
    ``contract_samples/cockpit_equipe.json`` ; objectifs fixés par les mêmes
    personnes (``dispatch.peut_regler``) pour les membres de leurs équipes."""

    URL = '/api/django/crm/cockpit-equipe/'
    OCT = {'periode': 'month', 'annee': 2026, 'mois': 10}

    def setUp(self):
        import datetime
        from decimal import Decimal
        from apps.crm import horaires
        from apps.crm.leads_attribution import default_responsable_for
        from apps.crm.models import (
            Appointment, Client, Lead, ObjectifCommercial, RelanceEtape)
        from apps.parametres.models import CompanyProfile
        from apps.roles.models import Departement
        from apps.stock.models import Produit
        from apps.ventes.models import Devis, LigneDevis
        self.company = make_company('cockpit-co')
        CompanyProfile.objects.create(company=self.company)
        mk = User.objects.create_user
        chef_role = role_ecriture_crm(self.company)
        self.chef = mk(username='ck_chef', password='x', company=self.company,
                       first_name='Meryem', role=chef_role)
        self.m1 = mk(username='ck_m1', password='x', company=self.company,
                     first_name='Sara', poste='Chargée de clientèle')
        self.m2 = mk(username='ck_m2', password='x', company=self.company,
                     first_name='Amine')
        self.autre_chef = mk(username='ck_chef2', password='x',
                             company=self.company, role=chef_role)
        self.m3 = mk(username='ck_m3', password='x', company=self.company)
        self.directeur = mk(username='ck_dir', password='x',
                            company=self.company, role=chef_role)
        self.autre_dir = mk(username='ck_dir2', password='x',
                            company=self.company, role=chef_role)
        self.admin = mk(username='ck_admin', password='x', role_legacy='admin',
                        company=self.company)
        commercial = Departement.objects.create(
            company=self.company, nom='Commercial', responsable=self.directeur)
        Departement.objects.create(
            company=self.company, nom='Technique', responsable=self.autre_dir)
        self.equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Casa', responsable=self.chef,
            departement=commercial, recoit_leads=True,
            confirmation_responsable=True)
        self.equipe.membres.set([self.m1, self.m2])
        self.autre = EquipeCommerciale.objects.create(
            company=self.company, nom='Rabat', responsable=self.autre_chef)
        self.autre.membres.set([self.m3])

        def a(jour, h, mi=0):
            return datetime.datetime(2026, 10, jour, h, mi,
                                     tzinfo=horaires.CASABLANCA)

        # m1 — 3 leads d'octobre : contacté en 2 min ouvrées, en 60 min,
        # jamais contacté (lundi 05 et mardi 06/10, en pleine fenêtre).
        self.leads = []
        for cree, contacte in ((a(5, 10), a(5, 10, 2)), (a(5, 11), a(5, 12)),
                               (a(6, 10), None)):
            lead = Lead.objects.create(company=self.company, nom='Lead',
                                       owner=self.m1)
            Lead.objects.filter(pk=lead.pk).update(
                date_creation=cree, first_contacted_at=contacte)
            self.leads.append(lead)
        self.obj_leads = ObjectifCommercial.objects.create(
            company=self.company, owner=self.m1, metric='nb_leads',
            cible=Decimal('4'), period_type='month', period_year=2026,
            period_month=10)
        Appointment.objects.create(
            company=self.company, lead=self.leads[0], created_by=self.m1,
            scheduled_at=a(7, 10), statut=Appointment.Statut.EFFECTUE)
        # Touche échue en janvier, jamais faite (ordre hors plan : aucune
        # collision avec une touche posée à la création du lead).
        RelanceEtape.objects.create(
            company=self.company, lead=self.leads[2], cadence='contact',
            ordre=99, libelle='Appel', due_date=datetime.date(2026, 1, 5),
            canal=RelanceEtape.Canal.APPEL)
        client = Client.objects.create(company=self.company, nom='Client')
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='CK-P',
            prix_vente=Decimal('1000'), quantite_stock=50)
        for ref, statut in (('DEV-CK-1', 'envoye'), ('DEV-CK-2', 'brouillon')):
            devis = Devis.objects.create(
                company=self.company, reference=ref, client=client,
                lead=self.leads[0], statut=statut, taux_tva=Decimal('20.00'),
                remise_globale=Decimal('0'), created_by=self.m1,
                date_envoi=a(8, 10) if statut == 'envoye' else None)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation='Panneau',
                quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
                remise=Decimal('0'))
            if statut == 'envoye':
                self.envoye = devis
        # Un lead en attente d'attribution (chez le responsable) : proposé au
        # moins chargé, m2.
        self.attente = Lead.objects.create(
            company=self.company, nom='Attente',
            owner=default_responsable_for(self.company))
        # Date figée (jamais l'horloge réelle) : le lead garé compte dans le
        # réalisé « leads » du responsable, jamais dans son suivi/pipeline.
        Lead.objects.filter(pk=self.attente.pk).update(date_creation=a(6, 11))
        self.a = a
        self.api = APIClient()

    def auth_as(self, user):
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')

    def _get(self, user, **params):
        self.auth_as(user)
        return self.api.get(self.URL, params)

    def _contrat(self):
        import json
        import pathlib
        chemin = (pathlib.Path(__file__).resolve().parent
                  / 'contract_samples' / 'cockpit_equipe.json')
        return json.loads(chemin.read_text(encoding='utf-8'))

    def test_respecte_le_contrat(self):
        from apps.crm.models import Lead
        # L5S-080 — un compte fermé qui porte une fiche : ``comptes_a_vider``.
        parti = User.objects.create_user(
            username='ck_parti', password='x', company=self.company,
            is_active=False)
        Lead.objects.create(company=self.company, nom='Lead', owner=parti)
        r = self._get(self.chef, **self.OCT)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(_cles(r.json()), _cles(self._contrat()['exemple']))
        r = self._get(self.m1)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), self._contrat()['exemple_vide'])

    def test_matrice_des_acces(self):
        for user, attendu in ((self.chef, 200), (self.directeur, 200),
                              (self.admin, 200), (self.autre_dir, 403),
                              (self.autre_chef, 403), (self.m1, 403)):
            r = self._get(user, equipe=self.equipe.pk)
            self.assertEqual(r.status_code, attendu, (user.username, r.content))
        etranger = User.objects.create_user(
            username='ck_etr', password='x', role_legacy='admin',
            company=make_company('cockpit-etr'))
        self.assertEqual(self._get(etranger, equipe=self.equipe.pk).status_code,
                         404)
        self.assertEqual(
            [e['nom'] for e in self._get(self.admin).json()['equipes_accessibles']],
            ['Casa', 'Rabat'])
        self.assertEqual(self._get(self.autre_chef).json()['equipe']['nom'],
                         'Rabat')
        for params, cle in (({'periode': 'semaine'}, 'periode'),
                            ({'mois': 13}, 'mois'), ({'annee': 'abc'}, 'annee'),
                            ({'trimestre': 5}, 'trimestre'),
                            ({'equipe': 'x'}, 'equipe')):
            r = self._get(self.chef, **params)
            self.assertEqual(r.status_code, 400, (params, r.content))
            self.assertIn(cle, r.json())

    def test_chiffres(self):
        from decimal import Decimal
        corps = self._get(self.chef, **self.OCT).json()
        self.assertEqual(corps['equipe'], {'id': self.equipe.pk, 'nom': 'Casa',
                                           'responsable': 'Meryem'})
        self.assertEqual(corps['periode']['debut'], '2026-10-01')
        self.assertEqual(corps['periode']['fin'], '2026-10-31')
        self.assertEqual(corps['periode']['libelle'], 'Octobre 2026')
        # Le responsable (non membre) EN PREMIER, puis les membres par nom.
        self.assertEqual([m['nom'] for m in corps['membres']],
                         ['Meryem', 'Amine', 'Sara'])
        self.assertEqual([m['est_responsable'] for m in corps['membres']],
                         [True, False, False])
        sara = corps['membres'][2]
        self.assertEqual(sara['fonction'], 'Chargée de clientèle')
        self.assertEqual(sara['objectifs']['nb_leads'], {
            'objectif_id': self.obj_leads.pk, 'cible': 4.0, 'realise': 3.0,
            'pct': 75.0})
        self.assertEqual(sara['objectifs']['nb_contacts'], {
            'objectif_id': None, 'cible': None, 'realise': 2.0, 'pct': None})
        self.assertEqual(sara['objectifs']['nb_rdv']['realise'], 1.0)
        self.assertEqual(sara['objectifs']['nb_devis']['realise'], 1.0)
        # Même réalisé que crm/objectifs/<id>/attainment/.
        self.auth_as(self.admin)
        attainment = self.api.get(
            f'/api/django/crm/objectifs/{self.obj_leads.pk}/attainment/').data
        self.assertEqual(Decimal(str(attainment['realise'])), Decimal('3'))
        self.assertEqual(sara['suivi'], {
            'premier_contact_5min_pct': 33.3, 'premier_contact_mesures': 3,
            'premier_contact_sous_objectif': 1, 'relances_en_retard': 1,
            'rappels_manuels_en_retard': 0,
            'leads_non_contactes': 1, 'leads_en_attente': 0})
        valeur = float(Decimal(str(self.envoye.total_ttc)))
        self.assertGreater(valeur, 0)
        self.assertEqual(sara['pipeline'], {
            'leads_ouverts': 3, 'devis_ouverts': 1,
            'valeur_devis_ouverts': valeur})
        amine = corps['membres'][1]
        self.assertEqual(amine['suivi']['leads_en_attente'], 1)
        self.assertIsNone(amine['suivi']['premier_contact_5min_pct'])
        totaux = corps['equipe_totaux']
        # Réalisé = toutes les lignes (le lead garé compte dans le réalisé
        # « leads » du responsable) ; % = lignes ciblées seulement (3/4).
        self.assertEqual(totaux['objectifs']['nb_leads'],
                         {'cible': 4.0, 'realise': 4.0, 'pct': 75.0})
        self.assertIsNone(totaux['objectifs']['ca_signe']['cible'])
        self.assertEqual(totaux['suivi']['leads_en_attente'], 1)
        self.assertEqual(totaux['suivi']['premier_contact_mesures'], 3)
        self.assertEqual(totaux['pipeline']['devis_ouverts'], 1)

    def test_objectifs_matrice_d_ecriture(self):
        url = '/api/django/crm/objectifs/'

        def corps(owner, metric='nb_contacts'):
            return {'owner': owner.pk if owner else None, 'metric': metric,
                    'period_type': 'month', 'period_year': 2026,
                    'period_month': 10, 'cible': '5'}

        self.auth_as(self.chef)
        r = self.api.post(url, corps(self.m1), format='json')
        self.assertEqual(r.status_code, 201, r.content)
        objectif = r.json()['id']
        self.assertEqual(self.api.post(url, corps(self.m3),
                                       format='json').status_code, 403)
        self.assertEqual(self.api.post(url, corps(None),
                                       format='json').status_code, 403)
        self.assertEqual(self.api.patch(f'{url}{objectif}/', {'cible': '8'},
                                        format='json').status_code, 200)
        self.assertEqual(self.api.patch(f'{url}{objectif}/', {'owner': self.m3.pk},
                                        format='json').status_code, 403)
        for user in (self.autre_chef, self.autre_dir, self.m1):
            self.auth_as(user)
            self.assertEqual(self.api.patch(f'{url}{objectif}/', {'cible': '9'},
                                            format='json').status_code, 403)
            self.assertEqual(self.api.delete(f'{url}{objectif}/').status_code, 403)
        self.auth_as(self.directeur)
        self.assertEqual(self.api.post(url, corps(self.m2),
                                       format='json').status_code, 201)
        self.auth_as(self.chef)
        self.assertEqual(self.api.delete(f'{url}{objectif}/').status_code, 204)
        self.auth_as(self.admin)
        self.assertEqual(self.api.post(url, corps(None),
                                       format='json').status_code, 201)
        # Unicité membre + métrique + période : 409 (le front PATCHe alors
        # l'``objectif_id`` servi par le cockpit). En DERNIER : selon la
        # version de DRF, le refus vient du validateur ou de la contrainte.
        self.auth_as(self.chef)
        self.assertEqual(self.api.post(url, corps(self.m2),
                                       format='json').status_code, 409)

    def test_ligne_du_responsable(self):
        """Le responsable prend des leads : SES leads comptent, le lead garé
        chez lui en attendant l'attribution non."""
        from apps.crm.models import Lead
        from apps.crm.models_clients import AttributionEnAttente
        self.assertEqual(self.attente.owner_id, self.chef.pk)
        self.assertTrue(AttributionEnAttente.objects.filter(
            lead=self.attente).exists())
        propre = Lead.objects.create(company=self.company, nom='Propre',
                                     owner=self.chef)
        Lead.objects.filter(pk=propre.pk).update(
            date_creation=self.a(7, 10), first_contacted_at=self.a(7, 10, 1))
        chef = self._get(self.chef, **self.OCT).json()['membres'][0]
        self.assertTrue(chef['est_responsable'])
        self.assertEqual(chef['id'], self.chef.pk)
        self.assertEqual(chef['suivi']['premier_contact_mesures'], 1)
        self.assertEqual(chef['suivi']['premier_contact_5min_pct'], 100.0)
        self.assertEqual(chef['suivi']['leads_non_contactes'], 0)
        self.assertEqual(chef['pipeline']['leads_ouverts'], 1)
        # Sans attente, le même lead (toujours à lui) compte normalement.
        AttributionEnAttente.objects.filter(lead=self.attente).delete()
        chef = self._get(self.chef, **self.OCT).json()['membres'][0]
        self.assertEqual(chef['pipeline']['leads_ouverts'], 2)
        self.assertEqual(chef['suivi']['leads_non_contactes'], 1)
        self.assertEqual(chef['suivi']['premier_contact_mesures'], 2)

    def test_objectif_du_responsable(self):
        url = '/api/django/crm/objectifs/'
        corps = {'owner': self.chef.pk, 'metric': 'nb_rdv',
                 'period_type': 'month', 'period_year': 2026,
                 'period_month': 10, 'cible': '6'}
        self.auth_as(self.directeur)
        r = self.api.post(url, corps, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        objectif = r.json()['id']
        self.auth_as(self.chef)
        self.assertEqual(self.api.patch(f'{url}{objectif}/', {'cible': '7'},
                                        format='json').status_code, 200)
        for user in (self.autre_chef, self.autre_dir, self.m1):
            self.auth_as(user)
            self.assertEqual(self.api.patch(f'{url}{objectif}/', {'cible': '9'},
                                            format='json').status_code, 403)
        ligne = self._get(self.chef, **self.OCT).json()['membres'][0]
        self.assertEqual(ligne['objectifs']['nb_rdv']['cible'], 7.0)

    def test_pct_d_equipe_sur_les_seules_lignes_ciblees(self):
        from apps.crm.cockpit_equipe import METRIQUES, _totaux

        def ligne(cible, realise):
            return {'objectifs': {m.value: {'cible': cible, 'realise': realise}
                                  for m in METRIQUES},
                    'pipeline': {'leads_ouverts': 0, 'devis_ouverts': 0,
                                 'valeur_devis_ouverts': 0.0}}
        objectifs, _ = _totaux([ligne(40.0, 36.0), ligne(None, 20.0)])
        self.assertEqual(objectifs['nb_leads'],
                         {'cible': 40.0, 'realise': 56.0, 'pct': 90.0})
        objectifs, _ = _totaux([ligne(None, 5.0)])
        self.assertEqual(objectifs['nb_leads'],
                         {'cible': None, 'realise': 5.0, 'pct': None})

    def test_devis_des_leads_clos_hors_pipeline(self):
        from apps.crm.models import Lead
        for champs in ({'perdu': True}, {'is_archived': True}):
            Lead.objects.filter(pk=self.leads[0].pk).update(
                perdu=False, is_archived=False)
            Lead.objects.filter(pk=self.leads[0].pk).update(**champs)
            corps = self._get(self.chef, **self.OCT).json()
            sara = next(m for m in corps['membres'] if m['id'] == self.m1.pk)
            self.assertEqual(sara['pipeline']['devis_ouverts'], 0, champs)
            self.assertEqual(sara['pipeline']['valeur_devis_ouverts'], 0.0,
                             champs)
            self.assertEqual(
                corps['equipe_totaux']['pipeline']['devis_ouverts'], 0, champs)

    def test_equipe_archivee_introuvable(self):
        self.equipe.actif = False
        self.equipe.save(update_fields=['actif'])
        self.assertEqual(
            self._get(self.admin, equipe=self.equipe.pk).status_code, 404)

    def test_pas_de_409_revelateur(self):
        """Le droit passe AVANT l'unicité : un objectif existant pour un
        membre d'une autre équipe répond 403, jamais 409."""
        from decimal import Decimal
        from apps.crm.models import ObjectifCommercial
        ObjectifCommercial.objects.create(
            company=self.company, owner=self.m3, metric='nb_contacts',
            cible=Decimal('5'), period_type='month', period_year=2026,
            period_month=10)
        self.auth_as(self.chef)
        r = self.api.post('/api/django/crm/objectifs/', {
            'owner': self.m3.pk, 'metric': 'nb_contacts',
            'period_type': 'month', 'period_year': 2026, 'period_month': 10,
            'cible': '5'}, format='json')
        self.assertEqual(r.status_code, 403, r.content)

    def test_corps_non_objet_400(self):
        """api-fuzz-full 29/10 : un corps JSON qui n'est pas un objet
        (nombre, liste, chaîne) répond 400, jamais 500."""
        self.auth_as(self.admin)
        for corps in (-1.5, [1, 2], 'x'):
            r = self.api.post('/api/django/crm/objectifs/', corps,
                              format='json')
            self.assertEqual(r.status_code, 400, r.content)

    def test_fuzz_1176_patch_periode_corps_400_etat_409_publie(self):
        """api-fuzz PR #1176 — ``PATCH`` mensuel avec ``period_month: null``
        était « conforme » (règle publiée en création/PUT seulement) puis
        refusé 400 : la règle du corps est publiée pour le PATCH ; le refus
        qui dépend de la LIGNE (période absente du corps) est un 409."""
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.crm import urls as crm_urls
        url = f'/api/django/crm/objectifs/{self.obj_leads.pk}/'
        self.auth_as(self.admin)
        r = self.api.patch(url, {
            'owner': self.m1.pk, 'metric': 'nb_leads', 'period_type': 'month',
            'period_year': 2000, 'period_month': None, 'period_quarter': 1,
            'cible': '0', 'notes': ''}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('period_month', r.json())
        r = self.api.patch(url, {'period_type': 'quarter'}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(self.api.patch(url, {'cible': '5'}, format='json').status_code, 200)
        chemins = SchemaGenerator(patterns=[
            path('api/django/crm/', include(crm_urls)),
        ]).get_schema(request=None, public=True)['paths']
        corps = chemins['/api/django/crm/objectifs/{id}/']['patch']['requestBody']
        self.assertFalse(corps.get('required', False))  # {} reste un PATCH conforme
        regle = corps['content']['application/json']['schema']['allOf'][1]
        self.assertIn('anyOf', regle['allOf'][0])


class TestPagesEquipeVisibles(TestCase):
    """L5F-291 — le menu ne montre « Cockpit d'équipe » et « Attribution des
    leads » qu'aux comptes pour qui la page a un contenu. Chaque ligne compare
    le booléen servi à la réponse RÉELLE de la page."""

    CRM = ['crm_voir', 'crm_modifier']

    def setUp(self):
        from apps.parametres.models import CompanyProfile
        from apps.roles.models import Departement
        self.company = make_company('pages-equipe')
        self.voisine = make_company('pages-equipe-voisine')
        self.deserte = make_company('pages-equipe-deserte')
        for societe in (self.company, self.voisine, self.deserte):
            CompanyProfile.objects.create(company=societe)
        self.chef = self._compte('chef')
        self.tete = self._compte('tete')
        self.membre = self._compte('membre')
        self.preneur = self._compte('preneur')
        dep = Departement.objects.create(
            company=self.company, nom='Commercial', responsable=self.tete)
        self.nord = self._equipe('Nord', responsable=self.chef, departement=dep)
        self.nord.membres.set([self.membre])
        self.libre = self._equipe('Libre', file_a_prendre=True)
        self.libre.membres.set([self.preneur])
        self.api = APIClient()

    def _compte(self, nom, company='pages', perms=None, **champs):
        from apps.roles.models import Role
        company = self.company if company == 'pages' else company
        role = Role.objects.create(
            company=company or self.company, nom=f'Rôle {nom}',
            permissions=self.CRM if perms is None else perms)
        return User.objects.create_user(
            username=f'pev-{nom}', password='x', company=company,
            **{'role': role, **champs})

    def _equipe(self, nom, company=None, **champs):
        return EquipeCommerciale.objects.create(
            company=company or self.company, nom=nom, **champs)

    def _attente(self, equipe, nom, **champs):
        """Lead garé chez le responsable de ``equipe``, encore à décider."""
        import datetime
        from django.utils import timezone
        from apps.crm.models import Lead
        from apps.crm.models_clients import AttributionEnAttente
        lead = Lead.objects.create(company=equipe.company, nom=nom,
                                   owner=equipe.responsable)
        Lead.objects.filter(pk=lead.pk).update(
            owner=equipe.responsable, **champs)
        AttributionEnAttente.objects.filter(lead=lead).delete()
        return AttributionEnAttente.objects.create(
            company=equipe.company, lead=lead, equipe=equipe,
            echeance=timezone.now() + datetime.timedelta(days=1))

    def _pages(self, user):
        """(cockpit, attribution) : la page rend-elle un contenu ? Les mêmes
        états vides que l'écran : cockpit sans ``equipe`` ; attribution sans
        ``equipe`` ni ``equipes_reglables``."""
        self.api.force_authenticate(User.objects.get(pk=user.pk))
        cockpit = self.api.get('/api/django/crm/cockpit-equipe/')
        file = self.api.get('/api/django/crm/dispatch/')
        self.assertEqual(cockpit.status_code, file.status_code)
        if cockpit.status_code == 403:
            return False, False
        self.assertEqual(cockpit.status_code, 200, cockpit.content)
        cockpit, file = cockpit.json(), file.json()
        return (cockpit['equipe'] is not None,
                file['equipe'] is not None or bool(file['equipes_reglables']))

    def _visibles(self, user):
        from apps.crm.selectors import pages_equipe_visibles
        servi = pages_equipe_visibles(User.objects.get(pk=user.pk))
        self.assertEqual(list(servi),
                         ['cockpit_equipe_visible', 'attribution_leads_visible'])
        for valeur in servi.values():
            self.assertIs(type(valeur), bool)
        return tuple(servi.values())

    def test_table_de_verite_par_role(self):
        inactif = self._compte('chef-inactive')
        equipe = self._equipe('Archivée', responsable=inactif, actif=False,
                              file_a_prendre=True)
        ancien = self._compte('membre-inactive')
        equipe.membres.set([ancien])
        etranger = self._compte('etranger', company=self.voisine)
        # Rattachement fautif : responsable et membre d'une équipe d'ailleurs.
        ailleurs = self._equipe('Ailleurs', responsable=etranger,
                                file_a_prendre=True)
        ailleurs.membres.set([etranger])
        admin = ['roles_gerer', *self.CRM]
        table = (
            ('administrateur', self._compte('admin', perms=admin), True, True),
            ('administrateur hérité', self._compte(
                'admin-herite', role=None, role_legacy='admin'), True, True),
            ('administrateur, société sans équipe', self._compte(
                'admin-desert', company=self.deserte, perms=admin), False, False),
            ('responsable', self.chef, True, True),
            ('tête du département', self.tete, True, True),
            ('membre « À prendre »', self.preneur, False, True),
            ('membre sans « À prendre »', self.membre, False, False),
            ('commercial sans équipe', self._compte('seul'), False, False),
            ('sans crm_voir ni équipe', self._compte(
                'rh', perms=['users_voir']), False, False),
            ('sans société', self._compte('orphelin', company=None),
             False, False),
            ('super-utilisateur sans société', self._compte(
                'racine', company=None, is_superuser=True), False, False),
            ('compte du portail', self._compte(
                'portail', portee='client'), False, False),
            ('responsable, équipe inactive', inactif, False, False),
            ('membre « À prendre », équipe inactive', ancien, False, False),
            ("équipe d'une autre société", etranger, False, False),
        )
        for nom, user, cockpit, attribution in table:
            with self.subTest(nom):
                attendu = (cockpit, attribution)
                self.assertEqual(self._pages(user), attendu, 'page')
                self.assertEqual(self._visibles(user), attendu, 'menu')

    def test_equipe_archivee_avec_un_lead_encore_a_decider(self):
        """La file garde les leads d'une équipe archivée : la page a donc un
        contenu tant qu'un lead y attend VRAIMENT."""
        chef = self._compte('chef-archive')
        equipe = self._equipe('Fermée', responsable=chef, actif=False)
        attente = self._attente(equipe, 'Prospect fermé', perdu=True)
        self.assertEqual(self._pages(chef), (False, False))
        self.assertEqual(self._visibles(chef), (False, False))
        type(attente.lead).objects.filter(pk=attente.lead_id).update(perdu=False)
        self.assertEqual(self._pages(chef), (False, True))
        self.assertEqual(self._visibles(chef), (False, True))

    def test_sans_crm_voir_le_menu_ne_montre_rien(self):
        """Seul écart voulu avec les pages : elles s'ouvrent à tout compte
        interne et ne lisent pas ``crm_voir`` ; le menu, si."""
        sans = self._compte('chef-sans-crm', perms=['users_voir'])
        self._equipe('Sud', responsable=sans)
        herite = self._compte('preneur-herite', role=None)
        self.libre.membres.add(herite)
        self.assertEqual(self._pages(sans), (True, True))
        self.assertEqual(self._visibles(sans), (False, False))
        self.assertEqual(self._pages(herite), (False, True))
        self.assertEqual(self._visibles(herite), (False, False))

    def test_anonyme_ou_absent_sans_lever(self):
        from django.contrib.auth.models import AnonymousUser
        from apps.crm.selectors import pages_equipe_visibles
        faux = {'cockpit_equipe_visible': False,
                'attribution_leads_visible': False}
        self.assertEqual(pages_equipe_visibles(AnonymousUser()), faux)
        self.assertEqual(pages_equipe_visibles(None), faux)

    def test_deux_requetes_au_plus_quel_que_soit_le_nombre(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from apps.crm.selectors import pages_equipe_visibles
        chef = self._compte('chef-archives')
        for i in range(4):
            equipe = self._equipe(f'Close {i}', responsable=chef, actif=False)
            self._attente(equipe, f'Prospect clos {i}', perdu=True)
        for compte in (chef, self.chef, self.tete, self.preneur, self.membre):
            user = User.objects.select_related('role').get(pk=compte.pk)
            with self.subTest(user.username), \
                    CaptureQueriesContext(connection) as requetes:
                pages_equipe_visibles(user)
            self.assertLessEqual(len(requetes), 2, requetes.captured_queries)
