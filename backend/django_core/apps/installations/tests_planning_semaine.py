"""ACHT1330 — ``GET chantiers/planning-semaine/`` : cartes par équipe et jour,
conflit d'une équipe sur deux chantiers le même jour, « À placer », charge, clés
du contrat, cloisonnement société. Nouveau fichier car : module neuf
``planning_semaine.py``.

Run :
    python manage.py test apps.installations.tests_planning_semaine -v2
"""
import datetime
import itertools
import json
import uuid
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.installations.models import Equipe, Installation, Intervention
from apps.roles.models import Role

User = get_user_model()
_seq = itertools.count(1)
URL = '/api/django/installations/chantiers/planning-semaine/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantiers_planning_semaine.json').read_text(encoding='utf-8'))['exemple']
LUNDI = datetime.date(2026, 12, 21)


def _company():
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'acht1330-{n}', nom=f'ACHT1330 {n}')


class JourDuMarocTests(SimpleTestCase):
    """T13 — « aujourd'hui » est le jour du Maroc (``core.dates``), jamais celui
    de l'horloge du système (``date.today()``), dont la base de fuseaux peut
    encore dire UTC+1 : dès 23 h, elle donnait le lendemain."""

    def test_dimanche_23h30_au_maroc_la_semaine_reste_la_semaine_en_cours(self):
        from types import SimpleNamespace

        from apps.installations.views import chantier_fiche
        dimanche = datetime.datetime(2026, 11, 15, 23, 30, tzinfo=datetime.timezone.utc)
        vue = SimpleNamespace(get_queryset=lambda: None)
        requete = SimpleNamespace(query_params={}, user=SimpleNamespace(company=None))
        with mock.patch('django.utils.timezone.now', return_value=dimanche), \
                mock.patch.object(chantier_fiche.planning_semaine, 'planning_semaine',
                                  return_value={}) as calcul:
            chantier_fiche.ChantierFicheMixin.planning_semaine(vue, requete)
        self.assertEqual(calcul.call_args.args[-1], datetime.date(2026, 11, 9))

    def test_23h30_au_maroc_le_jour_servi_est_le_jour_meme(self):
        from core.dates import aujourd_hui_local
        with mock.patch('django.utils.timezone.now', return_value=datetime.datetime(
                2026, 12, 24, 23, 30, tzinfo=datetime.timezone.utc)):
            self.assertEqual(aujourd_hui_local(), datetime.date(2026, 12, 24))


class PlanningSemaineTests(TestCase):
    def setUp(self):
        self.company = _company()
        call_command('init_roles', verbosity=0)
        self.user = User.objects.create_user(
            username=f'acht1330-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Directeur'))
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')

    def _chantier(self, nom, **kw):
        n = next(_seq)
        client = Client.objects.create(company=self.company, nom=nom,
                                       email=f'acht1330-{n}@example.invalid')
        return Installation.objects.create(
            company=self.company, client=client, reference=f'CHT-1330-{n}',
            site_ville='Fès', **kw)

    def _interv(self, inst, jour, equipe=True):
        return Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=jour, equipe_ref=self.equipe if equipe else None)

    def _get(self, api=None, debut=LUNDI):
        return (api or self.api).get(URL, {'debut': debut.isoformat()})

    def test_peut_modifier_servi_sur_cartes_et_a_placer_selon_le_compte(self):
        """ACHT1426 — le Technicien reçoit `peut_modifier: false` (cartes et
        « À placer »), le Directeur `true` ; même garde que l'écriture."""
        a = self._chantier('Usine')
        self._chantier('Riad')
        tech = User.objects.create_user(
            username=f'acht1426-t-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Technicien'))
        a.technicien_responsable = tech
        a.save(update_fields=['technicien_responsable'])
        self._interv(a, LUNDI)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(tech)}')
        for compte, attendu in ((self.api, True), (api, False)):
            r = self._get(compte)
            self.assertEqual(r.status_code, 200, r.data)
            cartes = [c for e in r.data['equipes'] for j in e['jours'] for c in j['cartes']]
            self.assertTrue(cartes)
            self.assertEqual({c['peut_modifier'] for c in cartes}, {attendu})
            for item in r.data['a_placer']:
                self.assertIs(item['peut_modifier'], attendu)
            self.assertEqual(set(cartes[0]), set(CONTRAT['equipes'][0]['jours'][0]['cartes'][0]))

    def test_calendrier_des_techniciens_redater_faux_ssi_la_route_refuse(self):
        """« Calendrier techniciens » : une carte se glisse seulement si le PATCH de
        CETTE intervention est accepté. ROUGE avant : aucune clé ``ecritures``."""
        role = 'Technicien responsable'
        chef = User.objects.create_user(
            username=f'calendrier-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=role))
        self.equipe.membres.add(chef)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(chef)}')
        sienne = self._interv(self._chantier('Sienne', created_by=chef), LUNDI)
        equipe = self._interv(self._chantier('Equipe', created_by=self.user), LUNDI)
        Intervention.objects.filter(pk=sienne.pk).update(technicien=chef)
        routes = '/api/django/installations/interventions/'
        for client, attendu in ((self.api, {sienne.pk: True, equipe.pk: True}),
                                (api, {sienne.pk: True, equipe.pk: False})):
            r = client.get(f'{routes}calendrier/', {'date_from': LUNDI, 'date_to': LUNDI})
            self.assertEqual(r.status_code, 200, r.data)
            servis = {iv['id']: iv['ecritures']['redater'] for g in r.data for iv in g['interventions']}
            self.assertEqual(servis, attendu)
            for pk, peut in servis.items():
                code = client.patch(f'{routes}{pk}/', {'date_prevue': 'x'}, format='json').status_code
                self.assertIs(peut, code not in (403, 404), (pk, code))

    def test_peut_modifier_faux_ssi_les_routes_refusent_ce_chantier(self):
        """Le Technicien responsable LIT la semaine de son équipe et n'écrit que
        ce qu'il porte. ROUGE sans la portée : vrai partout, puis un 404."""
        role = 'Technicien responsable'
        chef = User.objects.create_user(
            username=f'portee-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=role))
        self.equipe.membres.add(chef)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(chef)}')
        sien, bureau, date_seule, melange = (
            self._chantier('Sien', created_by=chef), self._chantier('Bureau', created_by=self.user),
            self._chantier('Date', created_by=chef, statut='planifie', date_pose_prevue=LUNDI),
            self._chantier('Mélange', created_by=chef))
        a_dater = self._chantier('A dater', created_by=chef, statut='signe')
        for i, inst in enumerate((sien, bureau, melange)):
            iv = self._interv(inst, LUNDI + datetime.timedelta(days=i))
            if inst is sien:
                iv.technicien = chef
                iv.save(update_fields=['technicien'])
        routes = '/api/django/installations/'
        for compte, client in (('directeur', self.api), (role, api)):
            data, vus = self._get(client).data, {}
            for c in [c for e in data['equipes'] for j in e['jours'] for c in j['cartes']] + data['a_placer']:
                # Un corps refusé (400) après les droits : rien n'est écrit.
                codes = {client.post(f"{routes}chantiers/{c['installation_id']}/planifier-pose/",
                                     {'date_pose_prevue': 'x'}, format='json').status_code}
                if c.get('intervention_id'):
                    codes.add(client.patch(f"{routes}interventions/{c['intervention_id']}/",
                                           {'date_prevue': 'x'}, format='json').status_code)
                vus[c['installation_id']] = c['peut_modifier']
                self.assertIs(c['peut_modifier'], not codes & {403, 404}, (compte, c['client'], codes))
            attendus = {sien.pk: True, date_seule.pk: True, a_dater.pk: True, bureau.pk: False, melange.pk: False}
            if compte == 'directeur':
                attendus = dict.fromkeys(attendus, True)
            self.assertEqual({k: vus.get(k) for k in attendus}, attendus, compte)

    def test_jour_n_sur_m_regle_unique(self):
        """Critique C4 — même scénario que « Ma journée » et « Aujourd'hui » :
        pose prévue sur 3 jours dès lundi, poses lundi et mercredi → mercredi
        2 sur 3 ; deux poses le même jour sans durée → 1 sur 1 ; hors pose → null."""
        mercredi = LUNDI + datetime.timedelta(days=2)
        a = self._chantier('Usine', duree_pose_jours=3, date_pose_prevue=LUNDI)
        lundi_a, mercredi_a = self._interv(a, LUNDI), self._interv(a, mercredi)
        b = self._chantier('Riad')
        b1, b2 = self._interv(b, LUNDI + datetime.timedelta(days=1)), \
            self._interv(b, LUNDI + datetime.timedelta(days=1))
        controle = Intervention.objects.create(
            company=self.company, installation=b, type_intervention='controle',
            date_prevue=LUNDI + datetime.timedelta(days=3), equipe_ref=self.equipe)
        r = self._get()
        self.assertEqual(r.status_code, 200, r.data)
        cartes = {c['intervention_id']: (c['jour_rang'], c['jour_total'])
                  for e in r.data['equipes'] for j in e['jours'] for c in j['cartes']}
        self.assertEqual(cartes[lundi_a.id], (1, 3))
        self.assertEqual(cartes[mercredi_a.id], (2, 3))
        self.assertEqual((cartes[b1.id], cartes[b2.id]), ((1, 1), (1, 1)))
        self.assertEqual(cartes[controle.id], (None, None))

    def test_conflit_d_une_equipe_sur_deux_chantiers_le_meme_jour_servi(self):
        a, b = self._chantier('Usine'), self._chantier('Riad')
        ia, ib = self._interv(a, LUNDI), self._interv(b, LUNDI)
        r = self._get()
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT))
        self.assertEqual(len(r.data['conflits']), 1)
        c = r.data['conflits'][0]
        self.assertEqual((c['date'], c['equipe_nom']), ('2026-12-21', 'Équipe Hamza'))
        self.assertEqual(set(c['cartes']), {ia.id, ib.id})
        self.assertEqual(set(c), set(CONTRAT['conflits'][0]))
        ligne = r.data['equipes'][0]
        self.assertEqual(ligne['initiale'], 'H')
        cartes = ligne['jours'][0]['cartes']
        self.assertEqual(len(cartes), 2)
        self.assertEqual(set(cartes[0]), set(CONTRAT['equipes'][0]['jours'][0]['cartes'][0]))
        self.assertTrue(all(x['conflit'] for x in cartes))
        self.assertEqual(r.data['charge'][0]['jours_en_double'], ['2026-12-21'])
        self.assertEqual(r.data['charge'][0]['nb_cartes'], 2)

    def test_un_chantier_seul_pas_de_conflit_et_cles_absentes_null(self):
        self._interv(self._chantier('Villa'), LUNDI)
        r = self._get()
        self.assertEqual(r.data['conflits'], [])
        for cle in ('meteo', 'a_confirmer_par_client'):
            self.assertIsNone(r.data[cle])
        self.assertEqual(r.data['indisponibilites'], [])   # lot 3 : liste, plus jamais null
        self.assertEqual(len(r.data['jours']), 6)

    def test_a_placer_chantier_sans_date_et_manques_en_cles(self):
        sans_date = self._chantier('Nour', statut='materiel_commande')
        self._chantier('Datee', statut='planifie', date_pose_prevue=LUNDI)
        r = self._get()
        ids = [x['installation_id'] for x in r.data['a_placer']]
        self.assertEqual(ids, [sans_date.id])
        item = r.data['a_placer'][0]
        self.assertEqual(set(item), set(CONTRAT['a_placer'][0]))
        self.assertFalse(set(item['manques']) - {'acompte', 'materiel'})

    def test_autre_societe_et_hors_semaine_invisibles(self):
        self._interv(self._chantier('Villa'), LUNDI + datetime.timedelta(days=10))
        r = self._get()
        self.assertEqual(sum(x['nb_cartes'] for x in r.data['charge']), 0)
        autre = _company()
        call_command('init_roles', verbosity=0)
        intrus = User.objects.create_user(
            username=f'acht1330-x-{next(_seq)}', password='x', company=autre,
            role=Role.objects.get(company=autre, nom='Directeur'))
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(intrus)}')
        r = self._get(api)
        self.assertEqual((r.data['equipes'], r.data['a_placer']), ([], []))

    def test_debut_invalide_refuse_en_clair(self):
        self.assertEqual(self.api.get(URL, {'debut': 'demain'}).status_code, 400)

    def test_a_placer_borne_en_base_avant_la_boucle(self):
        """CRITIQUE I5 — « À placer » filtre le statut en base (anciens statuts
        rabattus compris) et tronque à MAX_A_PLACER AVANT le calcul par ligne."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from apps.installations import planning_semaine as module
        herite = self._chantier('Ancien', statut='a_planifier')
        self._chantier('EnPose', statut='en_cours')
        with CaptureQueriesContext(connection) as q:
            res = module._a_placer(Installation.objects.filter(company=self.company), self.user)
        self.assertEqual([x['installation_id'] for x in res], [herite.id])
        sql = [x['sql'] for x in q.captured_queries
               if 'date_pose_prevue' in x['sql'] and 'IS NULL' in x['sql']]
        self.assertTrue(sql, 'requête « À placer » introuvable')
        self.assertIn(f'LIMIT {module.MAX_A_PLACER}', sql[0])
        self.assertIn('"statut" IN', sql[0])

    def test_deux_interventions_sans_equipe_pas_de_faux_conflit(self):
        """CRITIQUE I7 — « Sans équipe » n'est pas une équipe : deux chantiers
        sans équipe le même jour ne font ni conflit ni jour en double."""
        a, b = self._chantier('Usine'), self._chantier('Riad')
        self._interv(a, LUNDI, equipe=False)
        self._interv(b, LUNDI, equipe=False)
        r = self._get()
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['conflits'], [])
        sans = next(x for x in r.data['charge'] if x['equipe_id'] is None)
        self.assertEqual((sans['nb_cartes'], sans['jours_en_double']), (2, []))
        ligne = next(x for x in r.data['equipes'] if x['equipe_id'] is None)
        self.assertFalse(any(c['conflit'] for c in ligne['jours'][0]['cartes']))

    def test_chantier_date_sans_intervention_dans_la_grille(self):
        """Lot 2, cohérence 3 — Villa Idrissi (Planifié, ``date_pose_prevue``
        posée par le passage à « Planifié », aucune intervention de pose)
        n'était ni dans la grille ni dans « À placer ». Il est servi dans la
        ligne « Sans équipe », sans intervention ni « jour N sur M » inventés."""
        jour = LUNDI + datetime.timedelta(days=2)
        idrissi = self._chantier('Idrissi', statut=Installation.Statut.PLANIFIE, date_pose_prevue=jour)
        self._chantier('Plus tard', statut=Installation.Statut.PLANIFIE,
                       date_pose_prevue=LUNDI + datetime.timedelta(days=9))
        # La pose datée par une intervention garde sa seule carte (pas de doublon).
        couvert = self._chantier('Couvert', statut=Installation.Statut.PLANIFIE, date_pose_prevue=LUNDI)
        self._interv(couvert, LUNDI + datetime.timedelta(days=1))
        r = self._get()
        self.assertEqual(r.status_code, 200, r.data)
        ligne = next(x for x in r.data['equipes'] if x['equipe_id'] is None and x['technicien_id'] is None)
        cartes = [(j['date'], c['installation_id'], c['intervention_id'], c['jour_rang'], c['conflit'])
                  for j in ligne['jours'] for c in j['cartes']]
        self.assertEqual(cartes, [(jour.isoformat(), idrissi.id, None, None, False)])
        self.assertNotIn(idrissi.id, [x['installation_id'] for x in r.data['a_placer']])
        sans = next(x for x in r.data['charge'] if x['equipe_id'] is None and x['technicien_id'] is None)
        self.assertEqual((sans['nb_cartes'], sans['jours_occupes'], sans['jours_en_double']), (1, 1, []))
        hamza = [c['installation_id'] for x in r.data['equipes'] if x['equipe_id'] == self.equipe.id
                 for j in x['jours'] for c in j['cartes']]
        self.assertEqual(hamza, [couvert.id])

    def test_pose_d_un_technicien_sans_equipe_rangee_sous_son_nom(self):
        """ACHT1430 — ni « Sans équipe » ni l'identifiant de connexion : le
        nom (à défaut le courriel) du technicien."""
        youssef = User.objects.create_user(
            username=f'acht1430-{next(_seq)}', password='x',
            company=self.company, first_name='Youssef', last_name='Alami',
            role=Role.objects.get(company=self.company, nom='Technicien'))
        sans_nom = User.objects.create_user(
            username=f'acht1430-b-{next(_seq)}', password='x',
            company=self.company, email='zed@example.invalid',
            role=Role.objects.get(company=self.company, nom='Technicien'))
        for u, ch in ((youssef, 'Usine'), (sans_nom, 'Riad')):
            iv = self._interv(self._chantier(ch), LUNDI, equipe=False)
            iv.technicien = u
            iv.save(update_fields=['technicien'])
        r = self._get()
        self.assertEqual(r.status_code, 200, r.data)
        lignes = {e['nom']: e for e in r.data['equipes']}
        self.assertEqual(lignes['Youssef Alami']['technicien_id'], youssef.id)
        self.assertIsNone(lignes['Youssef Alami']['equipe_id'])
        self.assertEqual(len(lignes['Youssef Alami']['jours'][0]['cartes']), 1)
        self.assertIn('zed@example.invalid', lignes)
        self.assertNotIn('Sans équipe', lignes)
        self.assertEqual(r.data['conflits'], [])
        self.assertEqual(
            {c['nom'] for c in r.data['charge'] if c['technicien_id']},
            {'Youssef Alami', 'zed@example.invalid'})

    def test_equipe_au_nom_blanc_sans_initiale(self):
        """CRITIQUE (facultatif) — un nom d'équipe blanc ne lève plus
        d'IndexError (500) : ``initiale`` = ``None``."""
        Equipe.objects.create(company=self.company, nom='  ')
        r = self._get()
        self.assertEqual(r.status_code, 200)
        self.assertEqual({e['nom']: e['initiale'] for e in r.data['equipes']},
                         {'  ': None, 'Équipe Hamza': 'H'})


class ContratLot3PlanningTests(TestCase):
    """Lot 3 — forme des clés ajoutées au contrat (ACHT1511, 1527, 1900, 1901)."""
    setUp = PlanningSemaineTests.setUp
    _chantier = PlanningSemaineTests._chantier
    _interv = PlanningSemaineTests._interv
    _get = PlanningSemaineTests._get

    def test_forme_lot3_suit_le_contrat(self):
        a = self._chantier('Usine')
        self._interv(a, LUNDI)
        r = self._get()
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT))
        carte = r.data['equipes'][0]['jours'][0]['cartes'][0]
        self.assertEqual(set(carte), set(CONTRAT['equipes'][0]['jours'][0]['cartes'][0]))
        self.assertEqual((carte['latitude'], carte['longitude']), (None, None))
        self.assertEqual(set(r.data['charge'][0]), set(CONTRAT['charge'][0]))
        self.assertEqual(r.data['legende'], CONTRAT['legende'])
        self.assertEqual(r.data['indisponibilites'], [])
        self.assertIs(r.data['peut_saisir_indisponibilite'], True)
        self.assertIsNone(r.data['meteo'])   # aucune prévision en cache
        self.assertIsNone(r.data['a_confirmer_par_client'])

    def test_acht1511_position_sur_les_cartes(self):
        """ACHT1511 — la carte d'une intervention ET la carte d'une pose datée
        sans intervention portent la position du site."""
        from decimal import Decimal
        a = self._chantier('Usine', gps_lat=Decimal('33.686100'), gps_lng=Decimal('-7.382800'))
        self._interv(a, LUNDI)
        b = self._chantier('Villa', statut='planifie', date_pose_prevue=LUNDI,
                           gps_lat=Decimal('34.033100'), gps_lng=Decimal('-5.000300'))
        r = self._get()
        cartes = {c['installation_id']: c for e in r.data['equipes']
                  for j in e['jours'] for c in j['cartes']}
        self.assertEqual((cartes[a.pk]['latitude'], cartes[a.pk]['longitude']), (33.6861, -7.3828))
        self.assertEqual((cartes[b.pk]['latitude'], cartes[b.pk]['longitude']), (34.0331, -5.0003))

    def test_la_carte_dit_si_la_ville_du_chantier_est_reconnue(self):
        """D-CHL5-40 — sans position, une ville reconnue suffit à la météo : la
        carte le dit, l'écran ne demande pas de position."""
        connue = self._chantier('Connue')
        self._interv(connue, LUNDI)
        inconnue = self._chantier('Inconnue', statut='planifie', date_pose_prevue=LUNDI)
        for chantier, ville in ((connue, 'Casablanca'), (inconnue, 'Douar Zzzz')):
            chantier.site_ville = ville
            chantier.save(update_fields=['site_ville'])
        r = self._get()
        cartes = {c['installation_id']: c for e in r.data['equipes']
                  for j in e['jours'] for c in j['cartes']}
        self.assertIs(cartes[connue.pk]['ville_reconnue'], True)
        self.assertIs(cartes[inconnue.pk]['ville_reconnue'], False)

    def test_acht1527_charge_chiffree_et_remede_nomme_par_une_personne(self):
        """ACHT1527 — la charge porte son nombre de jours et leur étendue ; le
        remède d'un conflit nomme une personne (prénom et nom) et son équipe,
        jamais l'identifiant du compte."""
        from unittest import mock
        youssef = User.objects.create_user(
            username=f'acht1527-{next(_seq)}', password='x', company=self.company,
            first_name='Youssef', last_name='Alami',
            role=Role.objects.get(company=self.company, nom='Technicien'))
        karim = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        karim.membres.add(youssef)
        a, b = self._chantier('Usine'), self._chantier('Riad')
        self._interv(a, LUNDI)
        self._interv(b, LUNDI)
        self._interv(a, LUNDI + datetime.timedelta(days=3))
        proposition = {'chantier_id': b.id, 'propositions': [{
            'technicien_id': youssef.id, 'nom': youssef.username,
            'date': '2026-12-24', 'score': 1}]}
        with mock.patch('apps.installations.selectors.suggerer_creneau',
                        return_value=proposition):
            r = self._get()
        self.assertEqual(r.status_code, 200, r.data)
        remede = r.data['conflits'][0]['remede']
        self.assertEqual(set(remede), set(CONTRAT['conflits'][0]['remede']))
        self.assertEqual((remede['nom_personne'], remede['equipe_nom']),
                         ('Youssef Alami', 'Équipe Karim'))
        self.assertNotIn(youssef.username, remede['nom_personne'])
        hamza = next(c for c in r.data['charge'] if c['equipe_id'] == self.equipe.id)
        self.assertEqual(
            (hamza['jours_occupes'], hamza['nb_chantiers'], hamza['premier_jour'],
             hamza['dernier_jour'], hamza['nb_cartes']),
            (2, 2, '2026-12-21', '2026-12-24', 3))
        libre = next(c for c in r.data['charge'] if c['equipe_id'] == karim.id)
        self.assertEqual((libre['jours_occupes'], libre['premier_jour'], libre['dernier_jour']),
                         (0, None, None))
        self.assertEqual([x['cle'] for x in r.data['legende']],
                         ['confirmee', 'a_confirmer', 'propose', 'indisponible', 'conflit'])

    def test_chaque_etat_que_la_grille_sert_a_son_entree_de_legende(self):
        """ACHT1527 — « la légende couvre chaque état affiché ». Les états d'une
        carte : son ``statut`` (littéraux du module), la réponse du client
        (``a_confirmer``), le conflit et la cellule indisponible. ROUGE sans
        l'entrée ``conflit`` ; le redevient si un état neuf est servi sans elle."""
        import re
        from apps.installations import planning_semaine
        source = Path(planning_semaine.__file__).read_text(encoding='utf-8')
        etats = set(re.findall(r"'statut': '([a-z_]+)'", source))
        self.assertIn('confirmee', etats)
        etats |= {'a_confirmer', 'conflit', 'indisponible'}
        self.assertLessEqual(etats, {cle for cle, _libelle in planning_semaine.LEGENDE})

    def _membres(self, *noms):
        membres = []
        for prenom, nom in noms:
            membres.append(User.objects.create_user(
                username=f'acht1900-{next(_seq)}', password='x', company=self.company,
                first_name=prenom, last_name=nom,
                role=Role.objects.get(company=self.company, nom='Technicien')))
        self.equipe.membres.set(membres)
        return membres

    def test_acht1900_indisponibilite_d_equipe_saisie_puis_lue(self):
        """ACHT1900 — le responsable pose l'absence de TOUTE l'équipe en un
        geste ; le planning la relit (une ligne, la forme du contrat) et le jour
        entre dans ``jours_indisponibles`` de la charge."""
        self._membres(('Youssef', 'Amrani'), ('Anas', 'Tahiri'))
        vendredi = LUNDI + datetime.timedelta(days=4)
        url = f'/api/django/installations/equipes/{self.equipe.pk}/indisponibilites/'
        r = self.api.post(url, {'du': vendredi.isoformat(), 'au': vendredi.isoformat(),
                                'type': 'conge'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(set(r.data), set(CONTRAT['indisponibilites'][0]))
        self.assertIs(r.data['toute_l_equipe'], True)
        self.assertEqual(len(r.data['ids']), 1)   # UNE ligne vise l'équipe
        self.assertEqual(r.data['personnes'], ['Youssef Amrani', 'Anas Tahiri'])
        self.assertEqual((r.data['libelle'], r.data['motif']), ('Congé', None))
        self.assertEqual(r.data['jours'], [vendredi.isoformat()])
        data = self._get().data
        self.assertEqual(data['indisponibilites'], [r.data])
        charge = next(c for c in data['charge'] if c['equipe_id'] == self.equipe.pk)
        self.assertEqual(charge['jours_indisponibles'], [vendredi.isoformat()])

    def test_acht1900_un_seul_membre_absent_ne_hachure_pas_l_equipe(self):
        """ACHT1900 — l'absence d'UN membre est dite (``toute_l_equipe`` faux)
        mais l'équipe n'est pas « indisponible » ce jour-là ; une équipe d'une
        autre société n'est jamais lue."""
        from apps.installations.models import IndisponibiliteRessource
        omar, _anas = self._membres(('Omar', 'Idrissi'), ('Anas', 'Tahiri'))
        IndisponibiliteRessource.objects.create(
            company=self.company, technicien=omar, type_indispo='arret',
            date_debut=LUNDI, date_fin=LUNDI + datetime.timedelta(days=1),
            motif='véhicule au garage')
        IndisponibiliteRessource.objects.create(
            company=_company(), technicien=omar, type_indispo='conge',
            date_debut=LUNDI, date_fin=LUNDI)
        data = self._get().data
        self.assertEqual(len(data['indisponibilites']), 1)
        ligne = data['indisponibilites'][0]
        self.assertIs(ligne['toute_l_equipe'], False)
        self.assertEqual((ligne['personnes'], ligne['libelle']),
                         (['Omar Idrissi'], 'véhicule au garage'))
        self.assertEqual(len(ligne['jours']), 2)
        charge = next(c for c in data['charge'] if c['equipe_id'] == self.equipe.pk)
        self.assertEqual(charge['jours_indisponibles'], [])

    def test_acht1900_le_technicien_ne_saisit_pas(self):
        """ACHT1900 — qui planifie seulement : le Technicien lit le drapeau
        ``peut_saisir_indisponibilite`` faux et la route lui répond 403."""
        tech, = self._membres(('Omar', 'Idrissi'))
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(tech)}')
        a = self._chantier('Usine')
        a.technicien_responsable = tech
        a.save(update_fields=['technicien_responsable'])
        self._interv(a, LUNDI)
        self.assertIs(self._get(api).data['peut_saisir_indisponibilite'], False)
        r = api.post(f'/api/django/installations/equipes/{self.equipe.pk}/indisponibilites/',
                     {'du': LUNDI.isoformat()}, format='json')
        self.assertEqual(r.status_code, 403, r.data)

    def test_acht1901_meteo_null_sans_prevision_puis_risque_depuis_le_cache(self):
        """ACHT1901 — sans prévision en cache : ``meteo`` ``null`` (jamais un
        risque supposé) ; avec une pluie annoncée en cache : la pose porte sa
        cause, et aucun appel réseau n'est fait par la requête."""
        from decimal import Decimal
        from unittest.mock import patch
        from django.core.cache import cache
        from apps.installations import weather
        from core.dates import aujourd_hui_local
        # Une semaine À VENIR : un travail passé n'est plus « à revoir ».
        auj = aujourd_hui_local()
        lundi = auj + datetime.timedelta(days=7 - auj.weekday())
        a = self._chantier('Riad Fassi', gps_lat=Decimal('34.033100'),
                           gps_lng=Decimal('-5.000300'))
        iv = self._interv(a, lundi)
        calme = self._chantier('Usine', gps_lat=Decimal('33.570000'), gps_lng=Decimal('-7.590000'))
        self._interv(calme, lundi, equipe=False)
        with patch.object(weather, '_fetch_json', side_effect=AssertionError('réseau')) as reseau:
            self.assertIsNone(self._get(debut=lundi).data['meteo'])
            for lat, lng, pluie in ((34.03, -5.0, 9.0), (33.57, -7.59, 0.0)):
                cle = weather.cle_prevision(lat, lng, lundi)
                cache.set(cle, {'precipitation_mm': pluie, 'windgusts_kmh': 12.0}, 60)
                self.addCleanup(cache.delete, cle)
            meteo = self._get(debut=lundi).data['meteo']
        reseau.assert_not_called()
        self.assertEqual(set(meteo), set(CONTRAT['meteo']))
        self.assertEqual((meteo['seuil_pluie_mm'], meteo['seuil_vent_kmh']), (5, 40))
        self.assertEqual(len(meteo['risques']), 1)
        risque = meteo['risques'][0]
        self.assertEqual(set(risque), set(CONTRAT['meteo']['risques'][0]))
        self.assertEqual(
            (risque['date'], risque['installation_id'], risque['intervention_id'],
             risque['nature'], risque['causes']),
            (lundi.isoformat(), a.pk, iv.pk, 'pose', ['pluie']))
        self.assertEqual(risque['texte'],
                         f'Pluie annoncée lundi {lundi.day} à Fès : pose à revoir (Riad Fassi).')
        self.assertEqual((risque['source'], meteo['par_ville']), ('site', []))
        # ACHT1940 — ni ciel ni température dans ces prévisions : rien n'est dit.
        self.assertEqual((risque['temperature_c'], meteo['ciels']), (None, []))

    def test_sans_position_la_meteo_est_celle_de_la_ville_et_le_dit(self):
        """Décision du 24/12/2026 — sans position : la prévision de la ville,
        marquée ``source: ville`` ; prévision absente ou ville inconnue : le
        chantier n'est pas dit lu."""
        from django.core.cache import cache
        from apps.installations import weather
        from core.dates import aujourd_hui_local
        auj = aujourd_hui_local()
        lundi = auj + datetime.timedelta(days=7 - auj.weekday())
        mardi = lundi + datetime.timedelta(days=1)
        riad = self._chantier('Riad Fassi', gps_lat=None, gps_lng=None)   # Fès
        inconnu = self._chantier('Ferme', gps_lat=None, gps_lng=None)
        Installation.objects.filter(pk=inconnu.pk).update(site_ville='Zzz')
        for jour in (lundi, mardi):
            self._interv(riad, jour)
            self._interv(inconnu, jour, equipe=False)
        point = weather.point_meteo(None, None, 'Fès')
        cle = weather.cle_prevision(point['lat'], point['lng'], lundi)
        cache.set(cle, {'precipitation_mm': 9.0, 'windgusts_kmh': 0.0,
                        'code_ciel': 61, 'temperature_max_c': 12.4}, 60)
        self.addCleanup(cache.delete, cle)
        meteo = self._get(debut=lundi).data['meteo']
        self.assertEqual(meteo['par_ville'],
                         [{'date': lundi.isoformat(), 'installation_id': riad.pk}])
        # ACHT1940 — le ciel du jour, lu à la ville lui aussi.
        self.assertEqual(meteo['ciels'], [
            {'date': lundi.isoformat(), 'ville': 'Fès', 'source': 'ville',
             'ciel': 'pluie', 'temperature_c': 12}])
        self.assertEqual(set(meteo['ciels'][0]), set(CONTRAT['meteo']['ciels'][0]))
        risque, = meteo['risques']
        self.assertEqual((risque['installation_id'], risque['source'], risque['ville']),
                         (riad.pk, 'ville', 'Fès'))
        self.assertEqual(risque['texte'], f'Pluie annoncée lundi {lundi.day} à Fès '
                                          '(météo de la ville) : pose à revoir (Riad Fassi).')

    def test_acht1901_meteo_bureau_seulement_et_jamais_sur_un_travail_passe(self):
        """ACHT1901 (D-CHL5-2, critique S1 et M1) — le rôle Technicien reçoit
        ``meteo`` ``null`` même avec un risque en cache ; une pose d'un jour
        passé ou terminée n'est plus « à revoir » pour le bureau."""
        from decimal import Decimal
        from django.core.cache import cache
        from apps.installations import weather
        from core.dates import aujourd_hui_local
        auj = aujourd_hui_local()
        lundi = auj + datetime.timedelta(days=7 - auj.weekday())
        tech, = self._membres(('Omar', 'Idrissi'))
        a = self._chantier('Riad Fassi', gps_lat=Decimal('34.033100'),
                           gps_lng=Decimal('-5.000300'))
        a.technicien_responsable = tech
        a.save(update_fields=['technicien_responsable'])
        iv = self._interv(a, lundi)
        passe = self._interv(a, auj - datetime.timedelta(days=auj.weekday() + 7))
        for jour in (lundi, passe.date_prevue):
            cle = weather.cle_prevision(34.03, -5.0, jour)
            cache.set(cle, {'precipitation_mm': 9.0, 'windgusts_kmh': 12.0}, 60)
            self.addCleanup(cache.delete, cle)
        self.assertEqual(len(self._get(debut=lundi).data['meteo']['risques']), 1)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(tech)}')
        self.assertIsNone(self._get(api, debut=lundi).data['meteo'])
        # Semaine passée : prévision en cache, mais plus rien « à revoir ».
        self.assertEqual(self._get(debut=passe.date_prevue).data['meteo'], None)
        # Pose terminée : plus aucun travail exposé dans la semaine, donc
        # ``meteo`` ``null`` (règle de ``_meteo`` : jamais « pas de risque »
        # sans prévision lue pour un travail à venir).
        Intervention.objects.filter(pk=iv.pk).update(statut='terminee')
        self.assertIsNone(self._get(debut=lundi).data['meteo'])


class RelectureProduitPlanningTests(TestCase):
    """Relecture du Planning sur le produit réel (24/12/2026) : G1 (le poseur
    voit ses poses), G2 (une personne en double), G3 (réponse du client), G5
    (dimanche) et les clés de carte sans source servie jusque-là."""
    setUp = PlanningSemaineTests.setUp
    _chantier = PlanningSemaineTests._chantier
    _interv = PlanningSemaineTests._interv
    _get = PlanningSemaineTests._get

    def _technicien(self, prenom, nom):
        return User.objects.create_user(
            username=f'g1-{next(_seq)}', password='x', company=self.company,
            first_name=prenom, last_name=nom,
            role=Role.objects.get(company=self.company, nom='Technicien'))

    def _api(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _seul(self, inst, jour, technicien, **kw):
        return Intervention.objects.create(
            company=self.company, installation=inst, date_prevue=jour,
            technicien=technicien, **{'type_intervention': 'pose', **kw})

    @staticmethod
    def _cartes(data):
        """``{intervention_id: (nom de la ligne, carte)}``"""
        return {c['intervention_id']: (e['nom'], c)
                for e in data['equipes'] for j in e['jours'] for c in j['cartes']}

    @staticmethod
    def _lundi_a_venir():
        from core.dates import aujourd_hui_local
        auj = aujourd_hui_local()
        return auj + datetime.timedelta(days=7 - auj.weekday())

    # ── G1 ────────────────────────────────────────────────────────────────

    def test_g1_technicien_affecte_voit_sa_pose_et_elle_seule(self):
        """G1 — ``technicien`` d'une pose sur un chantier dont il n'est ni
        responsable ni créateur. Échoue sans la correction : la grille ne lisait
        que les chantiers de sa portée, aucune carte ne lui était servie."""
        hamza = self._technicien('Hamza', 'Chef')
        inst = self._chantier('Usine')
        mienne = self._seul(inst, LUNDI, hamza)
        self._interv(inst, LUNDI + datetime.timedelta(days=1))   # une autre équipe
        data = self._get(self._api(hamza)).data
        cartes = self._cartes(data)
        self.assertEqual(set(cartes), {mienne.id})
        ligne, carte = cartes[mienne.id]
        self.assertEqual(ligne, 'Hamza Chef')
        self.assertIs(carte['peut_modifier'], False)
        self.assertIsNone(data['meteo'])
        charge = next(c for c in data['charge'] if c['technicien_id'] == hamza.id)
        self.assertEqual((charge['jours_occupes'], charge['nb_cartes']), (1, 1))
        partielles = {e['nom']: e['lecture_partielle'] for e in data['equipes']}
        self.assertEqual(partielles, {'Équipe Hamza': True, 'Hamza Chef': False})

    def test_g1_membre_et_chef_voient_les_poses_de_leur_equipe(self):
        """G1 — ni ``technicien`` ni créateur de l'intervention : membre ou chef
        de l'équipe affectée. Échoue sans la correction : « Libre » et 0 jour,
        ``scoper_interventions`` seul ne connaissant pas les équipes."""
        membre, chef = self._technicien('Omar', 'Idrissi'), self._technicien('Hamza', 'Chef')
        self.equipe.membres.set([membre])
        self.equipe.chef = chef
        self.equipe.save(update_fields=['chef'])
        iv = self._interv(self._chantier('Usine'), LUNDI)
        for compte in (membre, chef):
            data = self._get(self._api(compte)).data
            self.assertEqual({k: v[0] for k, v in self._cartes(data).items()},
                             {iv.id: 'Équipe Hamza'})
            charge = next(c for c in data['charge'] if c['equipe_id'] == self.equipe.id)
            self.assertEqual(charge['jours_occupes'], 1)
            self.assertIs(data['equipes'][0]['lecture_partielle'], False)

    def test_g1_technicien_etranger_ne_voit_rien_le_directeur_tout(self):
        """G1 — l'élargissement ne fuit pas : un technicien sans lien
        avec elles ne reçoit aucune carte et sa lecture est dite partielle
        (échoue sans la correction : clé absente) ; le Directeur voit tout."""
        etranger = self._technicien('Anas', 'Tahiri')
        a = self._interv(self._chantier('Usine'), LUNDI)
        b = self._seul(self._chantier('Riad'), LUNDI, self._technicien('Omar', 'Idrissi'))
        data = self._get(self._api(etranger)).data
        self.assertEqual(self._cartes(data), {})
        self.assertEqual(data['conflits'], [])
        self.assertTrue(all(e['lecture_partielle'] for e in data['equipes']))
        data = self._get().data
        self.assertEqual(set(self._cartes(data)), {a.id, b.id})
        self.assertFalse(any(e['lecture_partielle'] for e in data['equipes']))

    def test_d1_aujourdhui_dit_la_meme_lecture_partielle_que_le_planning(self):
        """Lot 5, D1 — l'équipe pose aujourd'hui sur un chantier que ce
        technicien ne lit pas : il lisait « Pas de chantier aujourd'hui ». Une
        équipe d'un autre est ``lecture_partielle``, occupée ou libre (rien
        n'est révélé), la sienne non ; Responsable et Directeur lisent tout."""
        from core.dates import aujourd_hui_local
        jour, hamza = aujourd_hui_local(), self._technicien('Hamza', 'Chef')
        libre, sienne = (Equipe.objects.create(company=self.company, nom=nom)
                         for nom in ('Équipe Omar', 'Équipe Sienne'))
        sienne.membres.set([hamza])
        cache = self._chantier('Ouarzazate')
        self._interv(cache, jour)
        for equipe in (self.equipe, libre):   # demain, il épaule les deux
            self._seul(self._chantier('Usine'), jour + datetime.timedelta(days=1), hamza, equipe_ref=equipe)
        url = '/api/django/installations/chantiers/aujourdhui/'
        r = self._api(hamza).get(url)
        self.assertEqual(r.status_code, 200, r.data)
        detail = {d['nom']: d for d in r.data['equipes_sorties']['detail']}
        self.assertEqual({nom: (d['statut'], d['lecture_partielle']) for nom, d in detail.items()}, {
            'Équipe Hamza': ('dispo', True), 'Équipe Omar': ('dispo', True), 'Équipe Sienne': ('dispo', False)})
        for secret in (cache.reference, 'Ouarzazate'):
            self.assertNotIn(secret, str(r.data))
        semaine = self._get(self._api(hamza), jour - datetime.timedelta(days=jour.weekday())).data
        self.assertEqual({e['nom']: e['lecture_partielle'] for e in semaine['equipes'] if e['nom'] in detail},
                         {nom: d['lecture_partielle'] for nom, d in detail.items()})
        self.user.role = Role.objects.get(company=self.company, nom='Responsable')
        for _role in ('Directeur', 'Responsable'):
            data = self.api.get(url).data
            self.assertFalse(any(d['lecture_partielle'] for d in data['equipes_sorties']['detail']))
            self.assertIn(cache.pk, [t['installation_id'] for t in data['sur_le_terrain']])
            self.user.save(update_fields=['role'])

    def test_aujourdhui_sans_aucune_equipe_montree_dit_sa_lecture_partielle(self):
        """Aucune équipe montrée à ce technicien : l'écran lisait « Aucune
        équipe sur le terrain aujourd'hui » alors que l'Équipe Hamza pose.
        Échoue sans la correction : clé absente. Équipe libre ou occupée, même
        réponse ; sans équipe active dans la société, rien n'est caché."""
        from core.dates import aujourd_hui_local
        etranger = self._api(self._technicien('Anas', 'Tahiri'))
        url = '/api/django/installations/chantiers/aujourdhui/'
        attendu = {'sorties': 0, 'total': 0, 'detail': [], 'lecture_partielle': True}
        self.assertEqual(etranger.get(url).data['equipes_sorties'], attendu)
        cache = self._chantier('Ouarzazate')
        self._interv(cache, aujourd_hui_local())
        r = etranger.get(url)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['equipes_sorties'], attendu)
        self.assertEqual(r.data['sur_le_terrain'], [])
        for secret in (cache.reference, 'Ouarzazate', self.equipe.nom):
            self.assertNotIn(secret, str(r.data))
        self.assertIs(self.api.get(url).data['equipes_sorties']['lecture_partielle'], False)
        Equipe.objects.filter(company=self.company).update(actif=False)
        self.assertIs(etranger.get(url).data['equipes_sorties']['lecture_partielle'], False)

    # ── G2 ────────────────────────────────────────────────────────────────

    def test_g2_une_personne_sur_deux_lignes_le_meme_jour(self):
        """G2 — Omar pose avec l'Équipe Hamza ET seul ailleurs le même jour.
        Échoue sans la correction : le conflit n'était cherché que dans une
        même ligne d'équipe."""
        omar = self._technicien('Omar', 'Idrissi')
        self.equipe.membres.set([omar, self._technicien('Anas', 'Tahiri')])
        a = self._interv(self._chantier('Usine'), LUNDI)
        b = self._seul(self._chantier('Riad'), LUNDI, omar)
        data = self._get().data
        self.assertEqual(len(data['conflits']), 1)
        conflit = data['conflits'][0]
        self.assertEqual(set(conflit), set(CONTRAT['conflits'][0]))
        self.assertEqual(
            (conflit['genre'], conflit['personnes'], conflit['equipe_id'], conflit['equipe_nom']),
            ('personne', ['Omar Idrissi'], None, 'Omar Idrissi'))
        self.assertEqual(set(conflit['cartes']), {a.id, b.id})
        self.assertTrue(all(c['conflit'] for _n, c in self._cartes(data).values()))
        self.assertEqual([c['jours_en_double'] for c in data['charge']],
                         [[LUNDI.isoformat()], [LUNDI.isoformat()]])

    def test_g2_technicien_seul_sur_deux_chantiers(self):
        """G2 — deux chantiers le même jour pour un technicien sans équipe :
        conflit (échoue sans la correction : une ligne de technicien était
        écartée) ; deux interventions d'un MÊME chantier n'en font pas un."""
        omar = self._technicien('Omar', 'Idrissi')
        a, mardi = self._chantier('Usine'), LUNDI + datetime.timedelta(days=1)
        self._seul(a, LUNDI, omar)
        self._seul(self._chantier('Riad'), LUNDI, omar)
        self._seul(a, mardi, omar)
        self._seul(a, mardi, omar, type_intervention='controle')
        data = self._get().data
        self.assertEqual([(c['date'], c['personnes']) for c in data['conflits']],
                         [(LUNDI.isoformat(), ['Omar Idrissi'])])
        charge = next(c for c in data['charge'] if c['technicien_id'] == omar.id)
        self.assertEqual(charge['jours_en_double'], [LUNDI.isoformat()])

    def test_g2_le_conflit_d_equipe_n_est_pas_repete_par_membre(self):
        """G2 — une équipe sur deux chantiers = UN conflit, pas un de plus pour
        ses membres (échoue sans la correction : ``genre`` absent)."""
        self.equipe.membres.set([self._technicien('Omar', 'Idrissi')])
        self._interv(self._chantier('Usine'), LUNDI)
        self._interv(self._chantier('Riad'), LUNDI)
        self.assertEqual([(c['genre'], c['equipe_id'], c['personnes'])
                          for c in self._get().data['conflits']],
                         [('equipe', self.equipe.id, [])])

    # ── D2 ────────────────────────────────────────────────────────────────

    def test_d2_conflit_dont_l_autre_chantier_n_est_pas_lu(self):
        """D2 — l'Équipe Hamza est sur deux chantiers mercredi ; Anas n'en suit
        qu'un. Sa fiche dit le conflit, son Planning le taisait : ROUGE sans la
        correction (``conflits`` vide). Il reçoit SA carte, sans remède ni un
        mot de l'autre chantier. Le Directeur garde un conflit, deux cartes."""
        anas = self._technicien('Anas', 'Tahiri')
        lundi = self._lundi_a_venir()
        mercredi = lundi + datetime.timedelta(days=2)
        suivi = self._chantier('Usine', technicien_responsable=anas)
        cache = self._chantier('Riad Confidentiel')
        sienne, autre = self._interv(suivi, mercredi), self._interv(cache, mercredi)
        # Le lundi d'après n'est pas dans la semaine lue.
        for inst in (suivi, cache):
            self._interv(inst, lundi + datetime.timedelta(days=7))
        r = self._get(self._api(anas), debut=lundi)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['conflits'], [{
            'date': mercredi.isoformat(), 'equipe_id': self.equipe.id,
            'equipe_nom': 'Équipe Hamza', 'genre': 'equipe', 'personnes': [],
            'cartes': [sienne.id], 'remede': None,
            'conflit_id': f'{mercredi.isoformat()}:equipe:{self.equipe.id}'}])
        self.assertEqual(set(r.data['conflits'][0]), set(CONTRAT['conflits'][0]))
        cartes = self._cartes(r.data)
        self.assertEqual({pk: c['conflit'] for pk, (_n, c) in cartes.items()}, {sienne.id: True})
        charge = next(c for c in r.data['charge'] if c['equipe_id'] == self.equipe.id)
        self.assertEqual(charge['jours_en_double'], [mercredi.isoformat()])
        corps = r.content.decode('utf-8')
        for secret in ('Riad Confidentiel', cache.reference):
            self.assertNotIn(secret, corps)
        tout = self._get(debut=lundi).data['conflits']
        self.assertEqual([(c['conflit_id'], c['cartes']) for c in tout],
                         [(r.data['conflits'][0]['conflit_id'], [sienne.id, autre.id])])

    def test_d2_personne_en_double_et_conflit_deja_lu_dit_une_fois(self):
        """D2 — Omar pose seul chez Anas et ailleurs : son nom est dit à Anas,
        avec sa carte seule. Omar, qui lit les deux, a UN conflit à deux cartes ;
        un technicien qui n'en lit aucune ne reçoit rien."""
        anas, omar = self._technicien('Anas', 'Tahiri'), self._technicien('Omar', 'Idrissi')
        a = self._seul(self._chantier('Usine', technicien_responsable=anas), LUNDI, omar)
        b = self._seul(self._chantier('Riad'), LUNDI, omar)
        self._seul(self._chantier('Villa'), LUNDI, self._technicien('Karim', 'Alami'))
        etranger = self._technicien('Youssef', 'Fassi')
        for compte, attendu in ((anas, [(['Omar Idrissi'], [a.id])]),
                                (omar, [(['Omar Idrissi'], [a.id, b.id])]), (etranger, [])):
            with self.subTest(compte=compte.last_name):
                data = self._get(self._api(compte)).data
                self.assertEqual([(c['personnes'], c['cartes']) for c in data['conflits']], attendu)

    # ── S4 ────────────────────────────────────────────────────────────────

    def test_s4_pose_sans_equipe_suit_l_equipe_du_chantier_sans_conflit(self):
        """S4 — la pose de mardi n'a personne, celle de lundi est à l'Équipe
        Hamza : la carte de mardi est sur sa ligne et dans sa charge. L'équipe
        déduite ne fait pas de conflit avec l'autre chantier de Hamza mardi ;
        une visite sans personne reste « Sans équipe ». ROUGE sans la
        correction : la carte de mardi était sur « Sans équipe »."""
        mardi = LUNDI + datetime.timedelta(days=1)
        usine, riad = self._chantier('Usine'), self._chantier('Riad')
        lundi_u = self._interv(usine, LUNDI)
        mardi_u = self._interv(usine, mardi, equipe=False)
        mardi_r = self._interv(riad, mardi)
        visite = Intervention.objects.create(
            company=self.company, installation=usine, type_intervention='controle',
            date_prevue=mardi)
        data = self._get().data
        cartes = self._cartes(data)
        self.assertEqual({k: v[0] for k, v in cartes.items()},
                         {lundi_u.id: 'Équipe Hamza', mardi_u.id: 'Équipe Hamza',
                          mardi_r.id: 'Équipe Hamza', visite.id: 'Sans équipe'})
        self.assertEqual(data['conflits'], [])
        self.assertFalse(any(c['conflit'] for _nom, c in cartes.values()))
        charge = next(c for c in data['charge'] if c['equipe_id'] == self.equipe.id)
        self.assertEqual((charge['nb_cartes'], charge['nb_chantiers'], charge['jours_occupes'],
                          charge['jours_en_double']), (3, 2, 2, []))

    def test_s4_pose_datee_sans_intervention_suit_l_equipe_du_chantier(self):
        """S4 — une date de pose seule, et une intervention de pose encore
        sans date à l'Équipe Hamza : la fiche dit « Équipe Hamza », la carte
        datée est sur sa ligne. ROUGE sans la correction : « Sans équipe »."""
        from apps.installations.entete_chantier import equipe_du_chantier
        inst = self._chantier('Villa', statut=Installation.Statut.PLANIFIE,
                              date_pose_prevue=LUNDI)
        self._interv(inst, None)
        self.assertEqual(equipe_du_chantier(inst), 'Équipe Hamza')
        data = self._get().data
        self.assertEqual(
            [(e['nom'], c['installation_id'], c['intervention_id'])
             for e in data['equipes'] for j in e['jours'] for c in j['cartes']],
            [('Équipe Hamza', inst.id, None)])
        self.assertNotIn('Sans équipe', [e['nom'] for e in data['equipes']])

    def test_n4_pose_heritee_un_jour_d_absence_sur_la_ligne_indisponible(self):
        """N4 — l'Équipe Hamza, absente mardi, hérite de la pose de mardi (sans
        personne) : la carte est sur sa ligne et mardi y est un jour
        indisponible, ce que dit aussi « À régler » (``pose_a_deplacer``).
        Garde de la parité ; ROUGE si la carte retombe sur « Sans équipe »."""
        from apps.installations.models import IndisponibiliteRessource
        self.equipe.membres.set([self._technicien('Omar', 'Idrissi')])
        mardi = LUNDI + datetime.timedelta(days=1)
        inst = self._chantier('Usine')
        self._interv(inst, LUNDI)
        heritee = self._interv(inst, mardi, equipe=False)
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=self.equipe, type_indispo='conge',
            date_debut=mardi, date_fin=mardi)
        data = self._get().data
        self.assertEqual(self._cartes(data)[heritee.id][0], 'Équipe Hamza')
        charge = next(c for c in data['charge'] if c['equipe_id'] == self.equipe.id)
        self.assertEqual(charge['jours_indisponibles'], [mardi.isoformat()])

    def test_date_estampillee_n_est_pas_une_pose_de_la_grille(self):
        """Une date seulement estampillée au clic n'est pas une pose : le
        chantier reste « À placer », sans carte ; son jumeau à la date saisie a
        sa carte. ROUGE si ``_dates_sans_intervention`` lit la colonne brute."""
        from apps.installations.date_de_pose import CLE_ESTAMPILLE
        champs = {'statut': Installation.Statut.PLANIFIE, 'date_pose_prevue': LUNDI}
        estampille = self._chantier(
            'Villa', custom_data={CLE_ESTAMPILLE: LUNDI.isoformat()}, **champs)
        saisi = self._chantier('Riad', **champs)
        data = self._get().data
        self.assertEqual([c['installation_id'] for e in data['equipes']
                          for j in e['jours'] for c in j['cartes']], [saisi.id])
        self.assertEqual([x['installation_id'] for x in data['a_placer']], [estampille.id])

    def test_conflit_id_servi_sur_chaque_conflit(self):
        """Chaque entrée de ``conflits[]`` porte son identité stable
        (``synthese_chantiers.conflit_id``). ROUGE sans la clé."""
        self._interv(self._chantier('Usine'), LUNDI)
        self._interv(self._chantier('Riad'), LUNDI)
        self.assertEqual([c['conflit_id'] for c in self._get().data['conflits']],
                         [f'{LUNDI.isoformat()}:equipe:{self.equipe.id}'])

    # ── G3 ────────────────────────────────────────────────────────────────

    def test_g3_reponse_du_client_sur_tous_les_jours_de_la_pose(self):
        """G3 — la réponse du client est servie sur CHAQUE jour de la pose, y
        compris une pose datée sans intervention, jamais sur un contrôle.
        Échoue sans la correction : la clé n'existait pas."""
        from django.utils import timezone
        from apps.installations.models import ReponseDatePose
        lundi = self._lundi_a_venir()
        mardi, propose = lundi + datetime.timedelta(days=1), lundi + datetime.timedelta(days=9)
        a = self._chantier('Villa', statut='planifie')
        jours = [self._interv(a, lundi), self._interv(a, mardi)]
        controle = self._seul(a, mardi, None, type_intervention='controle')
        b = self._chantier('Idrissi', statut='planifie', date_pose_prevue=lundi)
        data = self._get(debut=lundi).data
        cartes = self._cartes(data)
        attendu = {'etat': 'a_confirmer', 'date': lundi.isoformat(), 'date_proposee': None}
        for iv in jours:
            self.assertEqual(cartes[iv.id][1]['confirmation_client'], attendu)
        self.assertIsNone(cartes[controle.id][1]['confirmation_client'])
        self.assertEqual((cartes[None][1]['installation_id'], cartes[None][1]['confirmation_client']),
                         (b.id, attendu))
        ReponseDatePose.objects.create(
            company=self.company, installation=a, date_pose=lundi, reponse='autre_date',
            canal='lien_client', date_proposee=propose, repondu_le=timezone.now())
        cartes = self._cartes(self._get(debut=lundi).data)
        for iv in jours:
            self.assertEqual(cartes[iv.id][1]['confirmation_client'],
                             {'etat': 'autre_date_proposee', 'date': lundi.isoformat(),
                              'date_proposee': propose.isoformat()})

    # ── G5 ────────────────────────────────────────────────────────────────

    def test_g5_dimanche_servi_quand_il_porte_une_carte(self):
        """G5 — une pose du dimanche 27 : 7e jour servi partout (grille, charge,
        conflits, indisponibilités). Échoue sans la correction : six jours lus,
        la pose n'était nulle part."""
        from apps.installations.models import IndisponibiliteRessource
        dimanche = LUNDI + datetime.timedelta(days=6)
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=self.equipe, type_indispo='arret',
            date_debut=dimanche, date_fin=dimanche, motif='véhicule au garage')
        self.assertEqual(len(self._get().data['jours']), 6)   # rien ce jour-là : inchangé
        self._interv(self._chantier('Usine'), dimanche)
        self._interv(self._chantier('Riad'), dimanche)
        data = self._get().data
        self.assertEqual([j['date'] for j in data['jours']][-1], dimanche.isoformat())
        self.assertEqual((len(data['jours']), len(data['equipes'][0]['jours'])), (7, 7))
        self.assertEqual(len(data['equipes'][0]['jours'][6]['cartes']), 2)
        self.assertEqual([c['date'] for c in data['conflits']], [dimanche.isoformat()])
        self.assertEqual(data['indisponibilites'][0]['jours'], [dimanche.isoformat()])
        charge = data['charge'][0]
        self.assertEqual((charge['dernier_jour'], charge['jours_indisponibles'],
                          charge['jours_en_double']), (dimanche.isoformat(),) + ([dimanche.isoformat()],) * 2)

    def test_g5_dimanche_d_une_pose_datee_sans_intervention(self):
        """G5 — même règle pour la seule ``date_pose_prevue`` (échoue sans la
        correction : ni dans la grille ni dans « À placer »)."""
        inst = self._chantier('Idrissi', statut='planifie',
                              date_pose_prevue=LUNDI + datetime.timedelta(days=6))
        data = self._get().data
        self.assertEqual(len(data['jours']), 7)
        self.assertEqual(self._cartes(data)[None][1]['installation_id'], inst.id)

    # ── Clés de carte ─────────────────────────────────────────────────────

    def _bom(self):
        from apps.stock.models import Produit
        lignes = []
        for nom, role, quantite in (('Panneau 580 W', 'panneau', 12), ('Rail alu', None, 8)):
            produit = Produit.objects.create(
                company=self.company, nom=nom, sku=f'PL-{next(_seq)}', prix_vente=100,
                quantite_stock=0, **({'role_devis': role} if role else {}))
            lignes.append({'produit_id': produit.pk, 'designation': nom, 'quantite': quantite})
        return lignes

    def test_a_placer_dit_pourquoi_le_materiel_manque(self):
        """« Attend le matériel : pas encore commandé » : un bon en brouillon ne
        compte pas comme une commande ; un bon parti, si."""
        from apps.stock.models import (
            BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur)
        bom = self._bom()
        chantier = self._chantier('Nour', statut='materiel_commande', bom=bom)

        def raison():
            return self._get().data['a_placer'][0]['raison_materiel']
        self.assertEqual(raison(), 'pas encore commandé')
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-RAI-{next(_seq)}', chantier_origine=chantier,
            fournisseur=Fournisseur.objects.create(company=self.company, nom='F'))
        lignes = [LigneBonCommandeFournisseur.objects.create(
            bon_commande=bon, produit_id=ligne['produit_id'], quantite=ligne['quantite'])
            for ligne in bom]
        self.assertEqual(raison(), 'pas encore commandé')
        BonCommandeFournisseur.objects.filter(pk=bon.pk).update(statut='envoye')
        self.assertEqual(raison(), 'commandé, en route')
        lignes[1].delete()
        self.assertEqual(raison(), 'commandé en partie')

    def test_carte_panneaux_manques_et_retard_a_leur_source(self):
        """« 12 panneaux », « 2 manquent », « En retard de 2 jours » : lus aux
        règles des autres écrans ; ``null`` sans nomenclature ni retard. Échoue
        sans la correction : les clés n'existaient pas."""
        from core.dates import aujourd_hui_local
        jour = aujourd_hui_local() - datetime.timedelta(days=2)
        a = self._interv(self._chantier('Usine', statut='planifie', bom=self._bom()), jour)
        b = self._interv(self._chantier('Riad', statut='installe'), jour + datetime.timedelta(days=1))
        cartes = self._cartes(self._get(debut=jour).data)
        cles = ('nb_panneaux', 'materiel_manques', 'retard_jours')
        self.assertEqual([cartes[a.id][1][c] for c in cles], [12, 2, 2])
        self.assertEqual([cartes[b.id][1][c] for c in cles], [None, None, None])

    def test_t82_carte_dit_la_livraison_attendue(self):
        """T8-2 — Ferme Aït Lahcen, livrée la veille de la pose : le Matériel
        disait « manque », la carte rien. ROUGE sans la correction : pas de clé.
        ``null`` quand un article manque vraiment ou que tout est là."""
        from unittest import mock
        from apps.installations import planning_semaine as module
        ferme, sans_date, manque = (self._chantier(n) for n in ('Ferme', 'Sans date', 'Manque'))

        def resume(etat, manques=0):
            return {'manques': manques, 'etat': etat}
        with mock.patch.object(module, 'resumes_materiel', return_value={
                ferme.pk: resume('en_route'), sans_date.pk: resume('en_route'),
                manque.pk: resume('a_commander', 1)}), \
                mock.patch.object(module, '_livraisons_prevues',
                                  return_value={ferme.pk: datetime.date(2026, 12, 27)}) as lues:
            dits = module._complements(self.company, [ferme, sans_date, manque], self.user)
        self.assertEqual([dits[c.pk]['materiel_en_route'] for c in (ferme, sans_date, manque)],
                         [{'livraison_prevue': '2026-12-27'}, {'livraison_prevue': None}, None])
        self.assertEqual({c.pk for c in lues.call_args[0][0]}, {ferme.pk, sans_date.pk})

    def test_raison_du_jour_hache_dans_la_charge(self):
        """« Véhicule au garage » : la charge ne donnait que des dates (échoue
        sans la correction), la raison et le dernier jour y sont."""
        from apps.installations.models import IndisponibiliteRessource
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=self.equipe, type_indispo='arret',
            date_debut=LUNDI, date_fin=LUNDI, motif='véhicule au garage')
        raisons = self._get().data['charge'][0]['raisons_indisponibles']
        self.assertEqual(raisons, [{
            'date': LUNDI.isoformat(), 'libelle': 'véhicule au garage',
            'phrase': 'Équipe Hamza indisponible : véhicule au garage',
            'jusquau': LUNDI.isoformat()}])

    def test_remede_designe_la_ligne_proposee(self):
        """« Proposé ici » — le remède porte la ligne visée (équipe et
        technicien). Échoue sans la correction : des noms seulement."""
        from unittest import mock
        youssef = self._technicien('Youssef', 'Alami')
        karim = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        karim.membres.add(youssef)
        self._interv(self._chantier('Usine'), LUNDI)
        self._interv(self._chantier('Riad'), LUNDI)
        with mock.patch('apps.installations.selectors.suggerer_creneau', return_value={
                'propositions': [{'technicien_id': youssef.id, 'nom': 'x', 'date': '2026-12-24'}]}):
            remede = self._get().data['conflits'][0]['remede']
        self.assertEqual((remede['equipe_id'], remede['technicien_id'], remede['date']),
                         (karim.id, youssef.id, '2026-12-24'))

    def test_equipes_sorties_d_aujourd_hui_compte_les_equipes_du_planning(self):
        """Trois équipes dont une sans chantier, et un technicien seul en route :
        « Aujourd'hui » dit 2 sur 3 (il disait 3 sur 4), les équipes de cette page."""
        from core.dates import aujourd_hui_local
        jour = aujourd_hui_local()
        karim, _ = [Equipe.objects.create(company=self.company, nom=nom)
                    for nom in ('Équipe Karim', 'Équipe Youssef')]
        seul = User.objects.create_user(
            username=f'seul-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Technicien'))
        for qui in ({'equipe_ref': self.equipe}, {'equipe_ref': karim}, {'technicien': seul}):
            Intervention.objects.create(
                company=self.company, installation=self._chantier('Villa'),
                type_intervention='pose', date_prevue=jour, statut='en_route', **qui)
        r = self.api.get('/api/django/installations/chantiers/aujourdhui/')
        self.assertEqual(r.status_code, 200, r.data)
        bloc = r.data['equipes_sorties']
        self.assertEqual((bloc['sorties'], bloc['total']), (2, 3))
        semaine = self._get(debut=jour - datetime.timedelta(days=jour.weekday())).data
        self.assertEqual({e['equipe_id'] for e in semaine['equipes'] if e['equipe_id']},
                         {d['equipe_id'] for d in bloc['detail'] if d['equipe_id']})

    def test_nombre_de_requetes_constant(self):
        """Les clés ajoutées sont lues EN LOT : 2 ou 6 chantiers, même nombre de
        requêtes (échouerait avec une lecture par carte)."""
        from django.db import connection
        from unittest import mock
        from django.test.utils import CaptureQueriesContext
        from apps.installations import planning_semaine as module
        qs = Installation.objects.filter(company=self.company)
        mesures = []
        # Horloge gelée AVANT la semaine lue : les deux mesures portent des
        # poses à venir, quel que soit le jour où la suite tourne.
        with mock.patch('core.dates.aujourd_hui_local',
                        return_value=LUNDI - datetime.timedelta(days=3)):
            for jours in (range(2), range(2, 6)):
                for n in jours:
                    self._interv(self._chantier(f'C{n}', statut='planifie', bom=self._bom()),
                                 LUNDI + datetime.timedelta(days=n))
                with CaptureQueriesContext(connection) as q:
                    data = module.planning_semaine(self.company, qs, self.user, LUNDI)
                mesures.append((sum(c['nb_cartes'] for c in data['charge']), len(q)))
        self.assertEqual([m[0] for m in mesures], [2, 6])
        self.assertEqual(mesures[0][1], mesures[1][1])


class UneSourceMesChantiersTests(TestCase):
    """« MES chantiers » d'un compte borné : UNE source
    (``selectors_portee.chantiers_du_compte`` / ``interventions_du_compte``)
    pour la liste, l'accueil, la fiche, la recherche, le Planning, le Matériel
    et Ma journée. Cas A : membre de l'équipe de la pose, sans en être le
    ``technicien``. Cas B : ``technicien`` de la pose, ni responsable ni
    créateur du chantier."""
    setUp = PlanningSemaineTests.setUp
    _chantier = PlanningSemaineTests._chantier
    _interv = PlanningSemaineTests._interv
    _get = PlanningSemaineTests._get
    _technicien = RelectureProduitPlanningTests._technicien
    _api = RelectureProduitPlanningTests._api
    _seul = RelectureProduitPlanningTests._seul
    _cartes = staticmethod(RelectureProduitPlanningTests._cartes)
    _bom = RelectureProduitPlanningTests._bom

    CHANTIERS = '/api/django/installations/chantiers/'
    MA_JOURNEE = '/api/django/installations/interventions/ma-tournee/'
    RECHERCHE = '/api/django/reporting/search/'

    @staticmethod
    def _demain():
        from core.dates import aujourd_hui_local
        return aujourd_hui_local() + datetime.timedelta(days=1)

    def _pose_de_demain(self):
        """Un chantier du Directeur, vendu, à charger demain."""
        from apps.stock.models import Produit
        from apps.ventes.models import Devis, LigneDevis
        inst = self._chantier('Usine', statut=Installation.Statut.EN_COURS, bom=self._bom(),
                              date_pose_prevue=self._demain(), created_by=self.user)
        n = next(_seq)
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-SRC-{n}', client=inst.client,
            statut=Devis.Statut.ACCEPTE, date_acceptation=self._demain(), taux_tva=20)
        LigneDevis.objects.create(
            devis=devis, designation='Centrale', quantite=1, prix_unitaire=7654321,
            produit=Produit.objects.create(
                company=self.company, nom='Centrale', sku=f'SRC-{n}', prix_vente=7654321))
        inst.devis = devis
        inst.save(update_fields=['devis'])
        return inst

    def _cas_a(self):
        membre, inst = self._technicien('Omar', 'Idrissi'), self._pose_de_demain()
        self.equipe.membres.add(membre)
        return membre, inst, self._interv(inst, self._demain())

    def _cas_b(self):
        poseur, inst = self._technicien('Anas', 'Tahiri'), self._pose_de_demain()
        return poseur, inst, self._seul(inst, self._demain(), poseur)

    def _lire(self, api, url, params=None):
        r = api.get(url, params or {})
        self.assertEqual(r.status_code, 200, (url, getattr(r, 'data', None)))
        # Aucun montant de la vente (HT 7 654 321, TTC 9 185 185,20).
        corps = ''.join(r.content.decode('utf-8').split())
        for montant in ('7654321', '9185185'):
            self.assertNotIn(montant, corps, url)
        return r.data

    def _chantiers_vus(self, user, inst):
        """``{écran: ids de chantiers}`` par les routes, fiche mise à part."""
        api, demain = self._api(user), self._demain()
        liste = self._lire(api, self.CHANTIERS)
        accueil = self._lire(api, f'{self.CHANTIERS}aujourdhui/')
        synthese = self._lire(api, f'{self.CHANTIERS}synthese/')
        recherche = self._lire(api, self.RECHERCHE, {'q': inst.reference})
        planning = self._lire(api, URL, {
            'debut': (demain - datetime.timedelta(days=demain.weekday())).isoformat()})
        materiel = self._lire(api, f'{self.CHANTIERS}materiel/')
        journee = self._lire(api, self.MA_JOURNEE, {'date': demain.isoformat()})
        lignes = liste['results'] if isinstance(liste, dict) else liste
        return {
            'liste': [c['id'] for c in lignes],
            'accueil, compteurs': [p['installation_id'] for p in synthese['positions']],
            'accueil, 7 jours': [x['installation_id'] for j in accueil['jours']
                                 for x in j['lignes']],
            'recherche': [x['id'] for g in recherche['groups'] if g['type'] == 'chantier'
                          for x in g['results']],
            'planning': [c['installation_id'] for _nom, c in self._cartes(planning).values()],
            'materiel': [g['installation_id'] for g in materiel['a_charger']['equipes']],
            'ma journee': [s['installation'] for s in journee['stops']],
        }

    def _meme_chantier_partout(self, user, inst):
        for ecran, ids in self._chantiers_vus(user, inst).items():
            with self.subTest(ecran=ecran):
                self.assertEqual(ids, [inst.pk])
        self.assertEqual(self._lire(self._api(user), f'{self.CHANTIERS}{inst.pk}/')['id'], inst.pk)

    def _ecritures_refusees(self, user, inst):
        r = self._api(user).patch(
            f'{self.CHANTIERS}{inst.pk}/', {'notes': 'écrit'}, format='json')
        self.assertIn(r.status_code, (403, 404))
        inst.refresh_from_db()
        self.assertNotEqual(inst.notes, 'écrit')

    def test_cas_a_membre_de_l_equipe_meme_chantier_partout(self):
        """ROUGE sans la source : le Planning montrait la pose de demain, la
        fiche répondait 404, la liste, l'accueil et Ma journée étaient vides."""
        membre, inst, _iv = self._cas_a()
        self._meme_chantier_partout(membre, inst)
        self._ecritures_refusees(membre, inst)
        # La check-list garde la règle C7 : le ``technicien`` désigné seul.
        r = self._api(membre).post(f'{self.CHANTIERS}{inst.pk}/cocher-checklist/',
                                   {'cle': 'x', 'fait': True}, format='json')
        self.assertIn(r.status_code, (403, 404))

    def test_cas_b_technicien_de_la_pose_meme_chantier_partout(self):
        """ROUGE sans la source : Ma journée et la fiche montraient le
        chantier, la liste et l'accueil en comptaient 0."""
        poseur, inst, _iv = self._cas_b()
        self._meme_chantier_partout(poseur, inst)
        self._ecritures_refusees(poseur, inst)

    def test_equipe_ponctuelle_meme_chantier_partout(self):
        """Équipe ponctuelle (``equipe``, sans ``equipe_ref``) : même règle.
        ROUGE sans la source, comme le cas A."""
        poseur, inst = self._technicien('Karim', 'Alami'), self._pose_de_demain()
        self._interv(inst, self._demain(), equipe=False).equipe.add(poseur)
        self._meme_chantier_partout(poseur, inst)

    def test_technicien_etranger_ne_le_voit_nulle_part(self):
        """ROUGE si la source s'ouvre au-delà du compte et de son équipe."""
        _membre, inst, _iv = self._cas_a()
        etranger = self._technicien('Youssef', 'Fassi')
        for ecran, ids in self._chantiers_vus(etranger, inst).items():
            with self.subTest(ecran=ecran):
                self.assertEqual(ids, [])
        self.assertEqual(self._api(etranger).get(
            f'{self.CHANTIERS}{inst.pk}/').status_code, 404)

    def test_intervention_annulee_n_ouvre_rien(self):
        """Une seule règle : une intervention annulée ne compte nulle part.
        ROUGE sans la source : la fiche et la recherche la comptaient."""
        poseur, inst, iv = self._cas_b()
        Intervention.objects.filter(pk=iv.pk).update(annulee=True)
        for ecran, ids in self._chantiers_vus(poseur, inst).items():
            with self.subTest(ecran=ecran):
                self.assertEqual(ids, [])
        self.assertEqual(self._api(poseur).get(
            f'{self.CHANTIERS}{inst.pk}/').status_code, 404)

    def test_ma_journee_reste_celle_de_la_personne(self):
        """Le Directeur voit tout ailleurs ; sa journée ne devient pas celle
        de toute la société. ROUGE si Ma journée lit ``interventions_du_compte``."""
        self._cas_a()
        data = self.api.get(self.MA_JOURNEE, {'date': self._demain().isoformat()}).data
        self.assertEqual(data['stops'], [])

    def test_accueil_sans_le_conflit_d_une_autre_equipe(self):
        """Lire deux chantiers n'ouvre pas les interventions des autres équipes
        sur ces chantiers : le conflit de l'Équipe Karim n'est pas servi au
        poseur. ROUGE si l'accueil passe la portée élargie à ``qui_sort``."""
        poseur, a, _iv = self._cas_b()
        b = self._chantier('Riad', statut=Installation.Statut.EN_COURS)
        self._seul(b, self._demain() + datetime.timedelta(days=1), poseur)
        karim = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        jour = self._demain() + datetime.timedelta(days=2)
        for inst in (a, b):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='controle',
                date_prevue=jour, equipe_ref=karim)
        accueil = f'{self.CHANTIERS}aujourdhui/'
        conflits = {}
        for nom, api in (('directeur', self.api), ('poseur', self._api(poseur))):
            conflits[nom] = [x for x in api.get(accueil).data['a_regler']
                             if x['genre'] == 'conflit']
        self.assertEqual((len(conflits['directeur']), conflits['poseur']), (1, []))

    INTERVENTIONS = '/api/django/installations/interventions/'
    SYNCHRO = '/api/django/installations/sync/'
    CALENDRIER = '/api/django/reporting/calendar/'

    def _synchro(self, user, op_type, **payload):
        r = self._api(user).post(self.SYNCHRO, {'ops': [{
            'client_op_id': str(uuid.uuid4()), 'op_type': op_type, 'payload': payload}]},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['results'][0]

    def _gestes(self, user, iv):
        """``{geste: code HTTP}`` : ouvrir, retour au dépôt, consigne de
        sécurité, photo, statut."""
        from .tests_field_capture import png_file
        api, url = self._api(user), f'{self.INTERVENTIONS}{iv.pk}/'
        Intervention.objects.filter(pk=iv.pk).update(statut=Intervention.Statut.PRETE)
        with mock.patch('apps.records.storage.get_minio_client'):
            photo = api.post(f'{url}ajouter-photo/', {'file': png_file()}, format='multipart')
        return {
            'fiche': api.get(url).status_code,
            'retour': api.post(f'{url}retour/', {}, format='json').status_code,
            'securite': api.post(f'{url}cocher-safety/', {'cle': 'epi_portes', 'coche': True},
                                 format='json').status_code,
            'photo': photo.status_code,
            'statut': api.patch(url, {'statut': Intervention.Statut.EN_ROUTE},
                                format='json').status_code,
        }

    FAITS = {'fiche': 200, 'retour': 200, 'securite': 200, 'photo': 201, 'statut': 200}

    def test_membre_de_l_equipe_fait_les_gestes_de_terrain_en_ligne(self):
        """ROUGE sans ``interventions_de_terrain`` : « Ma journée » montrait
        l'arrêt au membre de l'équipe, chaque geste répondait 404."""
        membre, _inst, iv = self._cas_a()
        self.assertEqual(self._gestes(membre, iv), self.FAITS)
        iv.refresh_from_db()
        self.assertEqual(iv.statut, Intervention.Statut.EN_ROUTE)
        self.assertIsNotNone(iv.retour_depot_le)

    def test_equipe_ponctuelle_fait_les_gestes_de_terrain(self):
        """Équipe ponctuelle : même règle. ROUGE sans la portée de terrain."""
        poseur, inst = self._technicien('Karim', 'Alami'), self._pose_de_demain()
        iv = self._interv(inst, self._demain(), equipe=False)
        iv.equipe.add(poseur)
        self.assertEqual(self._gestes(poseur, iv), self.FAITS)

    def test_membre_de_l_equipe_synchronise_hors_ligne(self):
        """ROUGE sans la portée de terrain : « Intervention inconnue. ». La
        consommation et la réserve restent, comme en ligne, au technicien
        désigné ; la check-list du chantier garde la règle C7."""
        membre, inst, iv = self._cas_a()
        for op_type, corps in (('intervention.retour', {}),
                               ('intervention.cocher_safety', {'cle': 'epi_portes'}),
                               ('intervention.serial', {'numero_serie': 'SN-EQUIPE-1'})):
            with self.subTest(op_type=op_type):
                res = self._synchro(membre, op_type, intervention=iv.pk, **corps)
                self.assertEqual(res['status'], 'applied', res)
        self.assertEqual(iv.serials.get().numero_serie, 'SN-EQUIPE-1')
        for op_type in ('intervention.consommation_ligne', 'intervention.reserve'):
            with self.subTest(op_type=op_type):
                res = self._synchro(membre, op_type, intervention=iv.pk, description='x')
                self.assertEqual((res['status'], res['error']), ('error', 'Intervention inconnue.'))
        res = self._synchro(membre, 'chantier.cocher_checklist', chantier=inst.pk, cle='x', fait=True)
        self.assertEqual((res['status'], res['error']), ('error', 'Chantier inconnu.'))

    def test_membre_de_l_equipe_les_ecritures_du_bureau_restent_refusees(self):
        """ROUGE si la portée de terrain couvre une action du bureau : redater,
        changer l'équipe, valider, annuler, supprimer → 403 au Technicien ;
        consommation → 404, l'arrêt d'un autre pour cette écriture."""
        membre, _inst, iv = self._cas_a()
        api, url = self._api(membre), f'{self.INTERVENTIONS}{iv.pk}/'
        plus_tard = (self._demain() + datetime.timedelta(days=3)).isoformat()
        for corps in ({'date_prevue': plus_tard}, {'technicien': membre.pk}, {'equipe_ref': None},
                      {'statut': Intervention.Statut.PRETE, 'date_prevue': plus_tard},
                      {'statut': Intervention.Statut.VALIDEE}):
            with self.subTest(corps=corps):
                self.assertEqual(api.patch(url, corps, format='json').status_code, 403)
        self.assertEqual(api.post(f'{url}annuler/', {'motif': 'x'}, format='json').status_code, 403)
        self.assertEqual(api.delete(url).status_code, 403)
        self.assertEqual(
            api.post(f'{url}valider-consommation/', {}, format='json').status_code, 404)
        iv.refresh_from_db()
        self.assertEqual((iv.date_prevue, iv.technicien_id, iv.equipe_ref_id, iv.annulee),
                         (self._demain(), None, self.equipe.pk, False))

    def test_role_du_bureau_borne_a_son_equipe_ne_redate_pas_par_l_equipe(self):
        """Un rôle qui n'est pas « Technicien » passe la garde du bureau : seule
        la PORTÉE le retient. ROUGE si ``partial_update`` s'élargit au-delà du
        seul ``statut`` de terrain, ou si la synchro lui laisse valider."""
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        membre, _inst, iv = self._cas_a()
        membre.role = Role.objects.create(company=self.company, nom='Chef de travaux',
                                          permissions=list(TECHNICIEN_PERMISSIONS))
        membre.save(update_fields=['role'])
        api, url = self._api(membre), f'{self.INTERVENTIONS}{iv.pk}/'
        for corps in ({'date_prevue': self._demain().isoformat()},
                      {'statut': Intervention.Statut.VALIDEE}):
            with self.subTest(corps=corps):
                self.assertEqual(api.patch(url, corps, format='json').status_code, 404)
        self.assertEqual(api.delete(url).status_code, 404)
        res = self._synchro(membre, 'intervention.terminer', intervention=iv.pk,
                            statut=Intervention.Statut.VALIDEE)
        self.assertEqual((res['status'], res['error']), ('error', 'Intervention inconnue.'))

    def test_etranger_et_intervention_annulee_aucun_geste(self):
        """ROUGE si la portée de terrain s'ouvre au-delà de l'équipe, ou à une
        intervention annulée."""
        membre, _inst, iv = self._cas_a()
        etranger = self._technicien('Youssef', 'Fassi')
        self.assertEqual(self._gestes(etranger, iv), dict.fromkeys(self.FAITS, 404))
        res = self._synchro(etranger, 'intervention.retour', intervention=iv.pk)
        self.assertEqual((res['status'], res['error']), ('error', 'Intervention inconnue.'))
        Intervention.objects.filter(pk=iv.pk).update(annulee=True)
        self.assertEqual(self._gestes(membre, iv), dict.fromkeys(self.FAITS, 404))
        res = self._synchro(membre, 'intervention.retour', intervention=iv.pk)
        self.assertEqual((res['status'], res['error']), ('error', 'Intervention inconnue.'))
        iv.refresh_from_db()
        self.assertIsNone(iv.retour_depot_le)

    def test_lecteur_de_l_etat_membre_d_une_equipe_non_elargi(self):
        """Le Commercial (« état seulement »), même membre de l'équipe, n'ouvre
        aucun arrêt. ROUGE si ``interventions_de_terrain`` oublie
        ``_portee_inchangee``."""
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        from .permissions import lit_seulement_l_etat
        from .selectors_portee import interventions_de_terrain
        membre, _inst, iv = self._cas_a()
        membre.role = Role.objects.create(company=self.company, nom='Commercial (état)',
                                          permissions=list(COMMERCIAL_PERMISSIONS))
        membre.save(update_fields=['role'])
        membre = User.objects.get(pk=membre.pk)
        self.assertTrue(lit_seulement_l_etat(membre))
        self.assertFalse(interventions_de_terrain(
            Intervention.objects.filter(company=self.company), membre).exists())
        self.assertIn(self._api(membre).post(
            f'{self.INTERVENTIONS}{iv.pk}/retour/', {}, format='json').status_code, (403, 404))

    def test_actions_de_portee_existent_sur_la_vue(self):
        """Une action renommée quitterait la liste sans bruit. ROUGE si un nom
        de ``selectors_portee`` ne désigne plus une action de la vue."""
        from .selectors_portee import GESTES_DE_TERRAIN, LECTURES_D_INTERVENTION
        from .views.intervention import InterventionViewSet
        actions = {a.__name__ for a in InterventionViewSet.get_extra_actions()}
        self.assertEqual((GESTES_DE_TERRAIN | LECTURES_D_INTERVENTION)
                         - actions - {'list', 'retrieve'}, set())
        self.assertFalse(GESTES_DE_TERRAIN & LECTURES_D_INTERVENTION)

    def test_calendrier_montre_la_pose_a_l_equipe_et_au_technicien(self):
        """ROUGE sans la source : l'agenda gardait l'ancien calcul — rien pour
        le membre de l'équipe (cas A), l'intervention sans la pose pour le
        ``technicien`` (cas B)."""
        etranger = self._technicien('Youssef', 'Fassi')
        for nom, cas in (('A', self._cas_a), ('B', self._cas_b)):
            compte, inst, iv = cas()
            attendus = {f'pose-{inst.pk}', f'intervention-{iv.pk}'}
            with self.subTest(cas=nom):
                vus = {e['id'] for e in self._lire(self._api(compte), self.CALENDRIER)['events']}
                self.assertEqual(vus & attendus, attendus)
                vus = {e['id'] for e in self._lire(self._api(etranger), self.CALENDRIER)['events']}
                self.assertEqual(vus & attendus, set())


class SemaineParDefautTests(TestCase):
    """Sans ``debut`` : la semaine du jour LOCAL, pas celle de l'horloge du système."""

    def test_dimanche_23h30_puis_lundi_00h30(self):
        company = _company()
        call_command('init_roles', verbosity=0)
        api = APIClient()
        api.force_authenticate(User.objects.create_user(
            username=f'l5-semaine-{next(_seq)}', password='x', company=company,
            role=Role.objects.get(company=company, nom='Directeur')))
        utc = datetime.timezone.utc
        for instant, lundi in (
                (datetime.datetime(2026, 7, 12, 22, 30, tzinfo=utc), '2026-07-06'),
                (datetime.datetime(2026, 7, 12, 23, 30, tzinfo=utc), '2026-07-13')):
            with self.subTest(lundi=lundi), \
                    mock.patch('django.utils.timezone.now', return_value=instant):
                r = api.get(URL)
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(r.data['debut'], lundi)
