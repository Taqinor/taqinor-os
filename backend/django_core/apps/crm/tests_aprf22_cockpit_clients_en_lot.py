"""APRF22 — « Comptes dormants », « Portefeuille »
calculés EN LOT : 3 puis 13 clients coûtent le même nombre de requêtes aux
deux endpoints, et rendent les mêmes listes/scores que le calcul unitaire
d'AVANT (recopié ici comme oracle, sur les sélecteurs ventes d'origine).

Test-du-test : rappeler un calcul par client (ancien
``compute_engagement_score`` en boucle) ⇒ +N requêtes, test_requetes_plates
échoue.
"""
import datetime
import itertools

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company, UserSession
from core.dates import aujourd_hui_local
from apps.crm import selectors, stages
from apps.crm.engagement import compute_engagement_score
from apps.crm.models import (
    Client, EquipeCommerciale, Lead, LeadActivity, PointContact, RelanceEtape,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SUBTREE
from apps.ventes.models import Devis, Facture, ShareLink

User = get_user_model()
BASE = '/api/django/crm/clients/'


def _ancien_score(client, now):
    """Oracle : le calcul UNITAIRE d'avant APRF22 (sélecteurs ventes)."""
    from apps.ventes.selectors import (
        devis_du_client_portail, devis_ouverts_ratio_client,
        factures_du_client_portail)
    company = client.company
    lead_ids = list(Lead.objects.filter(
        company=company, client=client).values_list('id', flat=True))
    score = 0
    st = devis_ouverts_ratio_client(company, client.id, limit=200)
    if st['total']:
        score += round(20 * st['ouverts'] / st['total'])
    if lead_ids:
        seuil = now - timezone.timedelta(days=90)
        n = PointContact.objects.filter(
            lead_id__in=lead_ids, date_contact__gte=seuil).count()
        score += min(20, n * 6)
        dates = []
        a = (LeadActivity.objects.filter(lead_id__in=lead_ids)
             .order_by('-created_at').values_list('created_at', flat=True)
             .first())
        c = (PointContact.objects.filter(lead_id__in=lead_ids)
             .order_by('-date_contact')
             .values_list('date_contact', flat=True).first())
        dates = [d for d in (a, c) if d]
        if dates:
            age = (now - max(dates)).days
            if age <= 0:
                score += 20
            elif age < 90:
                score += round(20 * (1 - age / 90))
    factures = factures_du_client_portail(company, client.id, limit=200)
    if factures:
        score += round(20 * sum(1 for f in factures if f.get('payee'))
                       / len(factures))
    devis = devis_du_client_portail(company, client.id, limit=200)
    if devis:
        score += round(20 * sum(1 for d in devis if d.get('accepte'))
                       / len(devis))
    return min(score, 100)


def _anciens_dormants(company, now, seuil):
    """Oracle : ``comptes_dormants`` d'avant APRF22 → {client_id: jours}."""
    from apps.ventes.selectors import (
        devis_du_client_portail, factures_du_client_portail)
    today = now.date()
    out = {}
    for client in Client.objects.filter(company=company):
        dl = devis_du_client_portail(company, client.id, limit=1)
        fl = factures_du_client_portail(company, client.id, limit=1)
        if not dl and not fl:
            continue
        dates = []
        if dl:
            dates.append(selectors._as_date(dl[0]['date_creation']))
        if fl:
            dates.append(selectors._as_date(fl[0]['date_emission']))
        lead_ids = list(Lead.objects.filter(
            company=company, client=client).values_list('id', flat=True))
        if lead_ids:
            dates.append(selectors._as_date(
                LeadActivity.objects.filter(lead_id__in=lead_ids)
                .order_by('-created_at')
                .values_list('created_at', flat=True).first()))
            dates.append(selectors._as_date(
                PointContact.objects.filter(lead_id__in=lead_ids)
                .order_by('-date_contact')
                .values_list('date_contact', flat=True).first()))
        dates = [d for d in dates if d is not None]
        jours = (today - max(dates)).days
        if jours >= seuil:
            out[client.pk] = jours
    return out


class CockpitClientsEnLotTests(TestCase):

    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ADMIN_PERMISSIONS
        self.company = Company.objects.create(
            nom='APRF22 Solaire', slug='aprf22-cockpit')
        role, _ = Role.objects.get_or_create(
            company=self.company, nom='Administrateur',
            defaults={'permissions': ADMIN_PERMISSIONS, 'est_systeme': True})
        self.user = User.objects.create_user(
            username='aprf22-admin', password='x', company=self.company,
            role=role, role_legacy='admin')
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.now = timezone.now()
        self.n = 0

    def _clients(self, nombre):
        for _ in range(nombre):
            self.n += 1
            i = self.n
            client = Client.objects.create(
                company=self.company, nom=f'Client {i}')
            lead = Lead.objects.create(
                company=self.company, nom=f'Lead {i}', owner=self.user,
                client=client)
            age = 200 if i % 2 else 10  # un sur deux dormant
            devis = Devis.objects.create(
                company=self.company, client=client, lead=lead,
                reference=f'DV-APRF22-{i}',
                statut=(Devis.Statut.ACCEPTE if i % 3 == 0
                        else Devis.Statut.ENVOYE))
            Devis.objects.filter(pk=devis.pk).update(
                date_creation=self.now - datetime.timedelta(days=age))
            if i % 2 == 0:
                ShareLink.objects.create(
                    company=self.company, devis=devis, view_count=2)
                Facture.objects.create(
                    company=self.company, client=client, devis=devis,
                    reference=f'FA-APRF22-{i}',
                    statut=(Facture.Statut.PAYEE if i % 4 == 0
                            else Facture.Statut.EMISE))
                PointContact.objects.create(
                    company=self.company, lead=lead, canal='telephone',
                    date_contact=self.now - datetime.timedelta(days=3))
                LeadActivity.objects.create(
                    company=self.company, lead=lead,
                    kind=LeadActivity.Kind.NOTE, body='note')

    def _appels(self):
        sorties = {}
        nb = {}
        for nom in ('dormants/', 'mon-portefeuille/'):
            with CaptureQueriesContext(connection) as ctx:
                resp = self.api.get(BASE + nom)
            self.assertEqual(resp.status_code, 200, resp.data)
            nb[nom] = len(ctx.captured_queries)
            sorties[nom] = resp.data
        return nb, sorties

    def test_requetes_plates(self):
        self._clients(3)
        self._appels()  # échauffement
        avant, _ = self._appels()
        self._clients(10)
        apres, _ = self._appels()
        self.assertEqual(apres, avant)

    def test_sorties_egales_au_calcul_unitaire(self):
        self._clients(13)
        clients = list(Client.objects.filter(company=self.company))
        attendu = {c.pk: _ancien_score(c, self.now) for c in clients}
        for c in clients:
            self.assertEqual(compute_engagement_score(c, now=self.now),
                             attendu[c.pk], c.nom)
        portefeuille = selectors.portefeuille_commercial(
            self.company, self.user, now=self.now)
        self.assertEqual({r['client_id']: r['score'] for r in portefeuille},
                         attendu)
        self.assertEqual([r['score'] for r in portefeuille],
                         sorted(attendu.values()))
        dormants = selectors.comptes_dormants(
            self.company, seuil_jours=90, now=self.now)
        self.assertEqual(
            {e['client'].pk: e['jours_inactivite'] for e in dormants},
            _anciens_dormants(self.company, self.now, 90))
        self.assertTrue(dormants)

    def test_v1_signee_revisee_en_v2_brouillon_comptee(self):
        # APRF44 (C-APRF-VER-002) — la vente signée en vigueur (V1 acceptée
        # dont la révision V2 n'est pas signée) compte au ratio et au dernier
        # devis, comme ``devis_du_client_portail`` (ADVS37).
        from apps.crm.engagement import _signaux_pour_clients
        client = Client.objects.create(company=self.company, nom='Client V1')
        v1 = Devis.objects.create(
            company=self.company, client=client, reference='DV-APRF44-V1',
            statut=Devis.Statut.ACCEPTE)
        v2 = Devis.objects.create(
            company=self.company, client=client, reference='DV-APRF44-V2',
            statut=Devis.Statut.BROUILLON)
        date_v1 = self.now - datetime.timedelta(days=200)
        Devis.objects.filter(pk=v1.pk).update(
            is_active=False, superseded_by=v2, date_creation=date_v1)
        sig = _signaux_pour_clients(self.company.id, [client.pk], self.now)[client.pk]
        self.assertEqual((sig['d_actifs'], sig['d_acceptes']), (1, 1))
        self.assertEqual(compute_engagement_score(client, now=self.now),
                         _ancien_score(client, self.now))
        dormants = {e['client'].pk: e for e in selectors.comptes_dormants(
            self.company, seuil_jours=90, now=self.now)}
        self.assertEqual(dormants[client.pk]['derniere_activite'],
                         selectors._as_date(date_v1))
        # V2 acceptée : une seule vente (la V2), jamais deux.
        Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.ACCEPTE)
        sig = _signaux_pour_clients(self.company.id, [client.pk], self.now)[client.pk]
        self.assertEqual((sig['d_actifs'], sig['d_acceptes']), (1, 1))


class JourneeDesMembresTests(TestCase):
    """L5S-168 — ``membres[].jour`` : la journée de chaque personne."""

    def setUp(self):
        self.company = Company.objects.create(nom='Jour', slug='l5s168')
        self.chef, self.membre = (
            User.objects.create_user(
                username=f'l5s168-{nom}', password='x', company=self.company,
                role_legacy='responsable') for nom in ('chef', 'membre'))
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Equipe', responsable=self.chef)
        equipe.membres.add(self.membre)
        self.api = APIClient()
        self.api.force_authenticate(self.chef)
        self.today = aujourd_hui_local()

    def _lead(self, owner=None, **champs):
        lead = Lead.objects.create(
            company=self.company, nom='Fiche', owner=owner or self.membre,
            stage=stages.CONTACTED, **champs)
        RelanceEtape.objects.filter(lead=lead).delete()
        return lead

    def _etape(self, lead, decalage=0, **champs):
        return RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='contact',
            ordre=next(self._rang), libelle='Appel', canal='appel',
            due_date=self.today + datetime.timedelta(days=decalage), **champs)

    _rang = itertools.count(20)

    def _jour(self):
        resp = self.api.get('/api/django/crm/cockpit-equipe/')
        self.assertEqual(resp.status_code, 200, resp.data)
        return ({m['id']: m['jour'] for m in resp.data['membres']},
                resp.data['equipe_totaux']['jour'])

    def test_les_comptes_sont_ceux_de_la_file_de_la_personne(self):
        lead = self._lead()
        for decalage in (-1, 0, 1):
            self._etape(lead, decalage)
        for quand in (timezone.now(),
                      timezone.now() - datetime.timedelta(days=2)):
            self._etape(lead, statut=RelanceEtape.Statut.FAIT, traite_le=quand,
                        traite_par=self.chef)
        self._etape(self._lead(is_archived=True))
        jours, total = self._jour()
        self.assertEqual(
            (jours[self.membre.pk]['faites_aujourdhui'],
             jours[self.membre.pk]['restantes']), (1, 2))
        self.assertEqual(jours[self.chef.pk], {
            'faites_aujourdhui': 0, 'restantes': 0, 'jointes_30_jours': 0,
            'jours_sans_activite': None})
        self.assertEqual(total, {'faites_aujourdhui': 1, 'restantes': 2,
                                 'jointes_30_jours': 0})
        self.api.force_authenticate(self.membre)
        file = self.api.get('/api/django/crm/relance-etapes/',
                            {'scope': 'all', 'owner': self.membre.pk})
        self.assertEqual(
            {cle: file.data['file'][cle]
             for cle in ('faites_aujourdhui', 'restantes')},
            {cle: jours[self.membre.pk][cle]
             for cle in ('faites_aujourdhui', 'restantes')})

    def test_jointes_et_jours_sans_activite(self):
        lead = self._lead()
        for issue, jours in (('joint', 5), ('interesse', 4), ('joint', 31),
                             ('non_joint', 3)):
            activite = LeadActivity.objects.bulk_create([LeadActivity(
                company=self.company, lead=lead, user=self.membre,
                kind=LeadActivity.Kind.APPEL, outcome=issue)])[0]
            LeadActivity.objects.filter(pk=activite.pk).update(
                created_at=timezone.now() - datetime.timedelta(days=jours))
        jours, _total = self._jour()
        self.assertEqual(
            (jours[self.membre.pk]['jointes_30_jours'],
             jours[self.membre.pk]['jours_sans_activite']), (1, 3))

    def test_requetes_plates(self):
        from apps.crm.cockpit_equipe_jour import journee_des_membres

        ids = [self.chef.pk, self.membre.pk]
        for taille in (1, 6):
            for _ in range(taille):
                self._etape(self._lead())
            with self.assertNumQueries(4):
                journee_des_membres(self.company, ids)


class ComptesAViderTests(TestCase):
    """L5S-080 — ``comptes_a_vider`` du cockpit d'équipe."""

    URL = '/api/django/crm/cockpit-equipe/'

    def setUp(self):
        self.company, self.admin, self.api = self._societe('vider')
        self.vieux = timezone.now() - datetime.timedelta(days=90)

    def _societe(self, nom):
        company = Company.objects.create(nom=nom, slug=f'l5s080-{nom}')
        admin = User.objects.create_user(
            username=f'l5s080-{nom}', password='x', company=company,
            role_legacy='admin')
        EquipeCommerciale.objects.create(
            company=company, nom='Equipe', responsable=admin)
        api = APIClient()
        api.force_authenticate(admin)
        return company, admin, api

    def _compte(self, nom, *, company=None, fiches=0, dues=0, vu_il_y_a=None,
                **champs):
        """Un compte créé il y a 90 jours, ses ``fiches`` ouvertes et ``dues``
        étapes échues ; une étape à venir ne compte pas."""
        company = company or self.company
        compte = User.objects.create_user(
            username=f'l5s080-{company.pk}-{nom}', first_name=nom, password='x',
            company=company, **champs)
        User.objects.filter(pk=compte.pk).update(date_joined=self.vieux)
        if vu_il_y_a is not None:
            session = UserSession.objects.create(
                company=company, user=compte, jti=f'jti-{compte.pk}')
            UserSession.objects.filter(pk=session.pk).update(
                last_seen_at=timezone.now()
                - datetime.timedelta(days=vu_il_y_a))
        leads = [Lead.objects.create(company=company, nom=f'{nom} {i}',
                                     owner=compte) for i in range(fiches)]
        RelanceEtape.objects.filter(lead__in=leads).delete()
        today = aujourd_hui_local()
        for rang in range(dues + bool(leads)):
            RelanceEtape.objects.create(
                company=company, lead=leads[0], cadence='contact',
                ordre=50 + rang, libelle='Appel', canal='appel',
                due_date=(today - datetime.timedelta(days=rang) if rang < dues
                          else today + datetime.timedelta(days=3)))
        return compte

    def _liste(self, api=None):
        resp = (api or self.api).get(self.URL)
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data['comptes_a_vider']

    def test_desactiver_un_compte_qui_a_trois_fiches(self):
        compte = self._compte('Sara', fiches=3, dues=2, vu_il_y_a=1)
        self.assertEqual(self._liste(), [])
        User.objects.filter(pk=compte.pk).update(is_active=False)
        self.assertEqual(self._liste(), [{
            'id': compte.pk, 'nom': 'Sara', 'actif': False, 'fiches': 3,
            'etapes_dues': 2}])

    def test_sans_connexion_depuis_trente_jours(self):
        absent = self._compte('Absent', fiches=1, vu_il_y_a=31)
        jamais = self._compte('Jamais', fiches=2)
        self._compte('Present', fiches=1, vu_il_y_a=29)
        neuf = self._compte('Neuf', fiches=1)
        User.objects.filter(pk=neuf.pk).update(date_joined=timezone.now())
        self.assertEqual(
            [(ligne['id'], ligne['actif'], ligne['fiches'])
             for ligne in self._liste()],
            [(jamais.pk, True, 2), (absent.pk, True, 1)])

    def test_un_compte_sans_fiche_ouverte_n_y_est_pas(self):
        self._compte('Vide', is_active=False)
        ferme = self._compte('Ferme', fiches=3, is_active=False)
        leads = list(Lead.objects.filter(owner=ferme).order_by('pk'))
        Lead.objects.filter(pk=leads[0].pk).update(stage=stages.SIGNED)
        Lead.objects.filter(pk=leads[1].pk).update(perdu=True)
        Lead.objects.filter(pk=leads[2].pk).update(is_archived=True)
        self.assertEqual(self._liste(), [])

    def test_une_autre_societe_n_y_lit_rien(self):
        self._compte('Parti', fiches=3, dues=1, is_active=False)
        _company, _admin, api = self._societe('voisine')
        self.assertEqual(self._liste(api), [])
        self.assertEqual(len(self._liste()), 1)

    def test_un_responsable_ne_lit_que_sa_portee_et_son_equipe(self):
        """Un responsable à portée « sa branche » : son ancien subordonné et un
        membre de son équipe, jamais le compte d'une autre branche."""
        role = Role.objects.create(
            company=self.company, nom='Chef de branche',
            permissions=['crm_voir', SCOPE_SUBTREE])
        chef = User.objects.create_user(
            username='l5s080-chef', password='x', company=self.company,
            role=role)
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Branche', responsable=chef)
        subordonne = self._compte('Ancien', fiches=2, is_active=False,
                                  supervisor=chef)
        membre = self._compte('Membre', fiches=1, is_active=False)
        equipe.membres.add(membre)
        self._compte('Ailleurs', fiches=4, is_active=False)
        api = APIClient()
        api.force_authenticate(chef)
        self.assertEqual([ligne['id'] for ligne in self._liste(api)],
                         [subordonne.pk, membre.pk])

    def test_requetes_plates(self):
        def requetes():
            with CaptureQueriesContext(connection) as ctx:
                self._liste()
            return len(ctx.captured_queries)

        self._compte('Un', fiches=2, dues=1, is_active=False)
        requetes()  # échauffement
        avant = requetes()
        for rang in range(5):
            self._compte(f'Plus {rang}', fiches=3, dues=2, is_active=False)
        self.assertEqual(requetes(), avant)
        self.assertEqual(len(self._liste()), 6)
