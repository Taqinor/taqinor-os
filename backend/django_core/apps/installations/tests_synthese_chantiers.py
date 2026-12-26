"""ACHT1310 — ``chantiers/synthese/`` et ``chantiers/aujourdhui/`` : les clés
suivent les contrats, les compteurs portent sur TOUS les chantiers (pas une
page), le retard est la règle unique, ``a_encaisser`` suit le droit sur les
ventes, une autre société n'est jamais servie, requêtes en nombre constant."""
import itertools
import json
from datetime import datetime, timedelta, timezone as fuseau
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import Installation, Intervention
from apps.stock.models import Produit
from core.dates import aujourd_hui_local

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
DIR = Path(__file__).resolve().parent / 'contract_samples'
SYNTHESE = json.loads((DIR / 'chantiers_synthese.json').read_text(encoding='utf-8'))
AUJOURDHUI = json.loads((DIR / 'chantiers_aujourdhui.json').read_text(encoding='utf-8'))


def _societe(prefixe):
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'{prefixe}-{n}', nom=f'{prefixe} {n}')


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class SyntheseChantiersTests(TestCase):
    def setUp(self):
        self.company = _societe('acht1310')
        call_command('init_roles', verbosity=0)
        self.user = User.objects.create_user(
            username=f'acht1310-{next(_seq)}', password='x',
            company=self.company, role_legacy='responsable')
        self.api = _api(self.user)
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku=f'P-1310-{next(_seq)}',
            prix_vente=Decimal('1500'), quantite_stock=100)  # NOT NULL en base
        self.jour = aujourd_hui_local()

    def _chantier(self, statut=Installation.Statut.PLANIFIE, company=None, **kw):
        return Installation.objects.create(
            company=company or self.company, reference=f'ACHT1310-{next(_seq)}',
            statut=statut, **kw)

    def _get(self, route, api=None):
        r = (api or self.api).get(f'{BASE}{route}/')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        return r.data

    def test_cles_de_la_synthese_suivent_le_contrat(self):
        self._chantier()
        data = self._get('synthese')
        attendu = SYNTHESE['exemple']
        self.assertEqual(set(data), set(attendu))
        self.assertEqual([e['cle'] for e in data['par_etape']],
                         [e['cle'] for e in attendu['par_etape']])
        for e in data['par_etape']:
            self.assertEqual(set(e), set(attendu['par_etape'][0]))
        self.assertEqual(set(data['filtres']), set(attendu['filtres']))
        self.assertEqual(set(data['a_encaisser']), set(attendu['a_encaisser']))

    def test_vide_suit_exemple_vide(self):
        data = self._get('synthese')
        vide = SYNTHESE['exemple_vide']
        self.assertEqual(data['en_cours'], 0)
        self.assertEqual(data['retards'], vide['retards'])
        self.assertEqual(data['prets_a_poser'], vide['prets_a_poser'])
        self.assertEqual(data['a_encaisser'], vide['a_encaisser'])

    def test_compteurs_sur_tous_les_chantiers_pas_une_page(self):
        for _ in range(60):
            self._chantier()
        self._chantier(Installation.Statut.CLOTURE)
        data = self._get('synthese')
        par = {e['cle']: e['nombre'] for e in data['par_etape']}
        self.assertEqual(par['planifie'], 60)
        self.assertEqual(par['cloture'], 1)
        self.assertEqual(data['en_cours'], 60)
        self.assertEqual(data['en_cours'],
                         data['a_l_heure'] + data['en_retard'] + data['nb_a_regler'])

    def test_carte_fiche_et_aujourdhui_disent_le_meme_etat(self):
        """Pose dans 5 jours sans acompte : carte rouge « à régler », même état
        pour la fiche, et Aujourd'hui ne compte pas ce chantier « à l'heure ».
        Échoue sans la correction : ``a_l_heure`` valait ``en_cours`` moins les
        retards (2 ici) et ``nb_a_regler`` n'existait pas. Un chantier en
        retard, rouge lui aussi, n'est compté que dans les retards."""
        from apps.installations.carte_chantier import cartes_de_la_page, etat_de_la_fiche
        inst = self._chantier(date_pose_prevue=self.jour + timedelta(days=5))
        self._chantier()  # sans date : « à surveiller », donc à l'heure
        self._chantier(date_pose_prevue=self.jour - timedelta(days=2))  # en retard
        inst = Installation.objects.get(pk=inst.pk)
        carte = cartes_de_la_page([inst], self.user)[inst.pk]['etat_carte']
        self.assertEqual(carte['niveau'], 'a_regler')
        self.assertEqual(etat_de_la_fiche(inst, self.user), carte)
        for data in (self._get('synthese'), self._get('aujourdhui')['synthese']):
            self.assertEqual(
                (data['en_cours'], data['a_l_heure'], data['en_retard'], data['nb_a_regler']),
                (3, 1, 1, 1))

    def test_parts_de_en_cours_toutes_dites_et_leur_somme_juste(self):
        """« 13 dont 9 à l'heure et 1 en retard » : trois chantiers « à régler »
        n'étaient dits nulle part. Échoue sans la correction : pas de clé
        ``parts``. Un chantier en retard ET à régler n'est compté qu'une fois ;
        tous en retard, ``a_l_heure`` vaut 0, jamais moins."""
        def lire():
            data = self._get('synthese')
            self.assertEqual([(p['cle'], p['libelle']) for p in data['parts']],
                             [(p['cle'], p['libelle']) for p in SYNTHESE['exemple']['parts']])
            nombres = [p['nombre'] for p in data['parts']]
            self.assertEqual(sum(nombres), data['en_cours'])
            self.assertEqual(
                nombres, [data['a_l_heure'], data['nb_a_regler'], data['en_retard']])
            self.assertEqual(self._get('aujourdhui')['synthese']['parts'], data['parts'])
            return nombres
        self.assertEqual(lire(), [0, 0, 0])
        for _ in range(2):  # en retard, et rouge « à régler » sur la carte
            self._chantier(date_pose_prevue=self.jour - timedelta(days=2))
        self.assertEqual(lire(), [0, 0, 2])
        self._chantier(date_pose_prevue=self.jour + timedelta(days=5))  # sans acompte
        self._chantier()  # sans date
        self._chantier(Installation.Statut.CLOTURE)  # hors compte
        self.assertEqual(lire(), [1, 1, 2])

    def test_a_regler_dit_son_unite_chantiers_et_faits(self):
        """La tuile compte des CHANTIERS, le panneau liste des FAITS. Échoue
        sans la correction : ``a_regler_chantiers`` et ``a_regler_faits``
        n'existaient pas. Le chantier en retard a sa ligne (un fait) sans être
        un chantier « à régler »."""
        def lire():
            data = self._get('aujourdhui')
            retards = {r['installation_id'] for r in data['synthese']['retards']}
            chantiers = {x['installation_id'] for x in data['a_regler']
                         if (x.get('etat') or {}).get('niveau') == 'a_regler'
                         and x['installation_id'] not in retards}
            self.assertEqual(data['a_regler_chantiers'], len(chantiers))
            self.assertEqual(data['a_regler_chantiers'], data['synthese']['nb_a_regler'])
            self.assertEqual(data['a_regler_faits'], len(data['a_regler']))
            return data['a_regler_chantiers'], data['a_regler_faits']
        self.assertEqual(lire(), (0, 0))
        self._chantier(date_pose_prevue=self.jour + timedelta(days=5))  # sans acompte
        self._chantier(date_pose_prevue=self.jour - timedelta(days=3))  # en retard
        chantiers, faits = lire()
        self.assertEqual(chantiers, 1)
        self.assertGreater(faits, chantiers)

    def test_retard_est_la_regle_unique(self):
        hier = self.jour - timedelta(days=1)
        en_retard = self._chantier(date_pose_prevue=self.jour - timedelta(days=5),
                                   date_pose_fin_prevue=self.jour - timedelta(days=2))
        self._chantier(date_pose_prevue=self.jour - timedelta(days=5),
                       date_pose_fin_prevue=self.jour + timedelta(days=1))
        self._chantier(Installation.Statut.INSTALLE, date_pose_prevue=hier)
        self._chantier(date_pose_prevue=self.jour)
        self._chantier(date_pose_prevue=hier, annule=True)
        data = self._get('synthese')
        self.assertEqual(data['en_retard'], 1)
        self.assertEqual(data['retards'][0]['installation_id'], en_retard.pk)
        self.assertEqual(data['retards'][0]['jours_retard'], 2)
        self.assertEqual(data['retards'][0]['fin_prevue'],
                         (self.jour - timedelta(days=2)).isoformat())
        self.assertIsNone(data['retards'][0]['cause'])

    def test_annules_exclus_et_autre_societe_jamais_servie(self):
        self._chantier(annule=True)
        autre = _societe('acht1310b')
        self._chantier(company=autre)
        data = self._get('synthese')
        self.assertEqual(sum(e['nombre'] for e in data['par_etape']), 0)

    def test_materiel_manquant_et_badge(self):
        self._chantier(bom=[{'produit_id': self.produit.id, 'designation': 'P',
                             'quantite': 500}])
        self._chantier(bom=[{'produit_id': self.produit.id, 'designation': 'P',
                             'quantite': 5}])
        data = self._get('synthese')
        self.assertEqual(data['filtres']['materiel_manquant'], 1)
        self.assertEqual(data['badge_materiel'], 1)

    def test_badge_et_filtre_materiel_comptent_aussi_la_pose_en_cours(self):
        """Le badge et le filtre lisent ``chantiers_en_manque``, la source de
        l'écran Matériel. Échoue sans la correction : la carte d'un « En
        cours » disait « 1 article manque », le badge et le filtre 0."""
        bom = [{'produit_id': self.produit.id, 'designation': 'P', 'quantite': 500}]
        en_pose = self._chantier(Installation.Statut.EN_COURS, bom=bom)
        data = self._get('aujourdhui')
        self.assertEqual((data['synthese']['badge_materiel'],
                          data['synthese']['filtres']['materiel_manquant']), (1, 1))
        self.assertIn(('manque', en_pose.pk),
                      [(x['genre'], x['installation_id']) for x in data['a_regler']])
        self._chantier(bom=bom)
        data = self._get('synthese')
        self.assertEqual((data['badge_materiel'], data['filtres']['materiel_manquant']), (2, 2))
        # S5 — la clé que le filtre de l'écran lit, carte par carte : le même
        # compte que ``materiel_resume.manques``.
        from apps.installations.carte_chantier import cartes_de_la_page
        cartes = cartes_de_la_page(
            list(Installation.objects.filter(company=self.company)), self.user)
        self.assertEqual([bool(c['materiel_resume']['manques']) for c in cartes.values()],
                         [True, True])
        self.assertEqual(sum(c['materiel_manquant'] for c in cartes.values()),
                         data['filtres']['materiel_manquant'])
        self.assertIs(cartes[en_pose.pk]['materiel_manquant'], True)

    def test_a_encaisser_absent_sans_ventes_voir(self):
        from apps.roles.models import Role
        technicien = User.objects.create_user(
            username=f'acht1310-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Technicien'))
        self._chantier()
        data = self._get('synthese', _api(technicien))
        self.assertNotIn('a_encaisser', data)
        for e in data['par_etape']:
            self.assertIsNone(e['a_encaisser_ttc'])

    def test_aujourdhui_suit_le_contrat(self):
        self._chantier(date_pose_prevue=self.jour - timedelta(days=3))
        data = self._get('aujourdhui')
        attendu = AUJOURDHUI['exemple']
        self.assertEqual(set(data), set(attendu))
        self.assertEqual(set(data['synthese']), set(attendu['synthese']))
        self.assertEqual(set(data['equipes_sorties']), set(attendu['equipes_sorties']))
        self.assertEqual(data['meteo_a_risque'], [])
        genres = {a['genre'] for a in data['a_regler']}
        self.assertIn('retard', genres)
        for a in data['a_regler']:
            self.assertEqual(set(a), set(attendu['a_regler'][0]))

    def test_nombre_de_requetes_constant(self):
        def mesure(route):
            with CaptureQueriesContext(connection) as ctx:
                self._get(route)
            return len(ctx)
        self._chantier(bom=[{'produit_id': self.produit.id, 'designation': 'P', 'quantite': 1}])
        base = {r: mesure(r) for r in ('synthese', 'aujourdhui')}
        for _ in range(12):
            self._chantier(bom=[{'produit_id': self.produit.id, 'designation': 'P',
                                 'quantite': 1}],
                           date_pose_prevue=self.jour - timedelta(days=2))
        for r, n in base.items():
            self.assertEqual(mesure(r), n, r)

    def test_aujourdhui_pose_a_j1_et_intervention_sur_site(self):
        """CRITIQUE B2 — ``Intervention`` n'a pas de ``type`` : la vue lisait
        ``i.type`` / ``get_type_display`` (500 dès une intervention servie)."""
        from apps.installations.models import Equipe, Intervention
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        demain = self.jour + timedelta(days=1)
        inst = self._chantier(duree_pose_jours=3, site_ville='Fès',
                              date_pose_prevue=self.jour - timedelta(days=1))
        autre = self._chantier(site_ville='Fès')
        for chantier in (inst, autre):  # deux poses de la même équipe à J+1
            Intervention.objects.create(
                company=self.company, installation=chantier, type_intervention='pose',
                date_prevue=demain, equipe_ref=equipe)
        Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=self.jour, equipe_ref=equipe, statut='sur_site')
        data = self._get('aujourdhui')
        self.assertEqual(data['jours'][0]['date'], demain.isoformat())
        lignes = data['jours'][0]['lignes']
        self.assertEqual([li['libelle'] for li in lignes],
                         [f'{inst.reference}, jour 3', f'{autre.reference}, Pose'])
        self.assertEqual([(li['jour_rang'], li['jour_total']) for li in lignes],
                         [(3, 3), (None, None)])
        self.assertEqual([li['a_deplacer'] for li in lignes], [True, True])
        terrain = data['sur_le_terrain'][0]
        self.assertEqual(terrain['libelle'], 'Pose')
        self.assertEqual((terrain['jour'], terrain['jours_total']), (2, 3))
        self.assertEqual(terrain['statut'], 'sur_site')
        self.assertEqual(terrain['installation_id'], inst.pk)

    def test_jour_de_pose_regle_unique_avec_jour_sans_pose(self):
        """Critique C4 — même scénario que planning et « Ma journée » : pose
        prévue sur 3 jours dès J-2, poses J-2 et J (J-1 sans pose) → 2 sur 3
        (l'ancien calcul calendaire disait 3 sur 3)."""
        from apps.installations.models import Intervention
        inst = self._chantier(duree_pose_jours=3, date_pose_prevue=self.jour - timedelta(days=2))
        for jour, statut in ((self.jour - timedelta(days=2), 'terminee'), (self.jour, 'sur_site')):
            Intervention.objects.create(company=self.company, installation=inst,
                                        type_intervention='pose', date_prevue=jour, statut=statut)
        terrain = self._get('aujourdhui')['sur_le_terrain'][0]
        self.assertEqual((terrain['jour'], terrain['jours_total']), (2, 3))

    def test_accueil_et_fiche_disent_le_meme_jour_de_pose_autour_de_minuit(self):
        """Pose du 13 au 15 juillet. À 23 h 30 au Maroc le 14, « Aujourd'hui »
        et la fiche disent tous deux « jour 2 sur 3 » ; à 00 h 30 le 15, tous
        deux « jour 3 sur 3 »."""
        inst = self._chantier(Installation.Statut.EN_COURS, duree_pose_jours=3,
                              date_pose_prevue=datetime(2026, 7, 13).date())
        for jour in (13, 14, 15):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=datetime(2026, 7, jour).date(), statut='sur_site')
        api = APIClient()
        api.force_authenticate(self.user)
        for heure_utc, rang in ((22, 2), (23, 3)):
            instant = datetime(2026, 7, 14, heure_utc, 30, tzinfo=fuseau.utc)
            with self.subTest(rang=rang), \
                    mock.patch('django.utils.timezone.now', return_value=instant):
                terrain = self._get('aujourdhui', api)['sur_le_terrain']
                fiche = self._get(inst.pk, api)['equipe_pose']['jour']
                self.assertEqual([(t['jour'], t['jours_total']) for t in terrain], [(rang, 3)])
                self.assertEqual(fiche, {'n': rang, 'total': 3})

    def test_initiale_d_equipe_premiere_lettre_du_dernier_mot(self):
        """CRITIQUE I2 — « Équipe Hamza » → « H » (contrat
        ``chantiers_aujourdhui.json``), pas « É » ; nom blanc → ``None``."""
        from apps.installations.models import Equipe, Intervention
        from apps.installations.carte_chantier import initiale_equipe
        self.assertEqual(
            AUJOURDHUI['exemple']['equipes_sorties']['detail'][0]['initiale'],
            initiale_equipe(AUJOURDHUI['exemple']['equipes_sorties']['detail'][0]['nom']))
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        Equipe.objects.create(company=self.company, nom='   ')
        Intervention.objects.create(
            company=self.company, installation=self._chantier(), type_intervention='pose',
            date_prevue=self.jour, equipe_ref=equipe, statut='sur_site')
        data = self._get('aujourdhui')
        initiales = {d['nom']: d['initiale'] for d in data['equipes_sorties']['detail']}
        self.assertEqual(initiales['Équipe Hamza'], 'H')
        self.assertIsNone(initiales.get('   '))
        self.assertEqual(data['sur_le_terrain'][0]['initiale'], 'H')

    def test_aujourdhui_technicien_seul_compte_et_aujourd_hui_inclus(self):
        """Rejeu C9 — une pose du jour sans équipe (technicien seul) n'est
        jamais perdue : servie sous le nom du technicien dans « équipes
        sorties » et dans les jours (aujourd'hui inclus) ; check-in fait
        (``arrivee_site_le``) ⇒ sur le terrain, sur site."""
        from django.utils import timezone

        from apps.installations.models import Intervention
        tech = User.objects.create_user(
            username=f'acht1310-t-{next(_seq)}', password='x', company=self.company,
            first_name='Hamza', last_name='Alaoui', role_legacy='technicien')
        inst = self._chantier(site_ville='Fès', date_pose_prevue=self.jour)
        interv = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=self.jour, technicien=tech)
        data = self._get('aujourdhui')
        detail = {d['technicien_id']: d for d in data['equipes_sorties']['detail']}
        self.assertEqual(detail[tech.pk]['nom'], 'Hamza Alaoui')
        self.assertIsNone(detail[tech.pk]['equipe_id'])
        # Pas encore parti : dans le détail, pas dans le nombre d'équipes.
        self.assertEqual(data['equipes_sorties']['total'], 0)
        terrain = data['sur_le_terrain'][0]
        self.assertEqual((terrain['installation_id'], terrain['equipe'], terrain['statut']),
                         (inst.pk, 'Hamza Alaoui', 'pas_parti'))

        Intervention.objects.filter(pk=interv.pk).update(arrivee_site_le=timezone.now())
        data = self._get('aujourdhui')
        self.assertEqual((data['equipes_sorties']['sorties'], data['equipes_sorties']['total']), (0, 0))
        self.assertEqual(data['equipes_sorties']['detail'][0]['statut'], 'sur_site')
        terrain = data['sur_le_terrain'][0]
        self.assertEqual((terrain['installation_id'], terrain['equipe'], terrain['statut']),
                         (inst.pk, 'Hamza Alaoui', 'sur_site'))
        self.assertNotIn(inst.pk, [li['installation_id'] for j in data['jours']
                                   for li in j['lignes']])

        # Rejeu N5 — retour au dépôt noté après l'arrivée : l'équipe n'est
        # plus « sur site » (ni sortie), même si le statut n'a pas bougé.
        Intervention.objects.filter(pk=interv.pk).update(
            statut='sur_site', retour_depot_le=timezone.now())
        data = self._get('aujourdhui')
        self.assertEqual(data['equipes_sorties']['sorties'], 0)
        # ACHT1444 : arrivée puis retour = ligne « rentre », pas « rien ».
        self.assertEqual([t['statut'] for t in data['sur_le_terrain']], ['rentre'])
        self.assertEqual(data['equipes_sorties']['detail'][0]['statut'], 'rentre')
        self.assertEqual(data['jours'][0]['date'], self.jour.isoformat())
        ligne = data['jours'][0]['lignes'][0]
        self.assertEqual((ligne['installation_id'], ligne['equipe']), (inst.pk, 'Hamza Alaoui'))

    def test_intervention_arrivee_puis_rentree_est_rentre(self):
        """ACHT1444 — arrivée puis retour au dépôt sans changement de statut :
        ligne « rentre », pas comptée dans les sorties, équipe « rentre » avec
        l'heure réelle du retour, jamais « dispo »."""
        from datetime import timedelta

        from django.utils import timezone

        from apps.installations.models import Equipe, Intervention
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Omar')
        inst = self._chantier(site_ville='Fès', date_pose_prevue=self.jour)
        arrivee = timezone.localtime().replace(hour=8, minute=0)  # aujourd'hui, même lancé juste après minuit
        Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=self.jour, equipe_ref=equipe, statut='prete',
            arrivee_site_le=arrivee, retour_depot_le=arrivee + timedelta(minutes=5))
        data = self._get('aujourdhui')
        self.assertEqual([(t['installation_id'], t['statut']) for t in data['sur_le_terrain']],
                         [(inst.pk, 'rentre')])
        retour = timezone.localtime(arrivee + timedelta(minutes=5)).strftime('%H:%M')
        self.assertEqual(data['sur_le_terrain'][0]['depuis'], retour)
        self.assertEqual(data['equipes_sorties']['sorties'], 0)
        detail = data['equipes_sorties']['detail'][0]
        self.assertEqual((detail['statut'], detail['depuis'], detail['etat_libelle']),
                         ('rentre', retour, f'rentrée à {retour}'))

    def test_intervention_du_jour_pas_encore_partie_montree_avec_son_chantier(self):
        """Rejeu direct 4 F1 — un technicien avec une pose du jour à préparer
        (ou prête) n'est pas « sans chantier » : ligne sur le terrain avec son
        chantier et l'état ``pas_parti`` ; il ne compte pas dans les équipes
        sorties ; une équipe pas encore partie non plus."""
        from apps.installations.models import Equipe, Intervention
        tech = User.objects.create_user(
            username=f'acht1310-t-{next(_seq)}', password='x', company=self.company,
            first_name='Youssef', last_name='Technicien', role_legacy='technicien')
        inst = self._chantier(site_ville='Casablanca', date_pose_prevue=self.jour)
        Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=self.jour, technicien=tech, statut='a_preparer')
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        autre = self._chantier(site_ville='Rabat', date_pose_prevue=self.jour)
        Intervention.objects.create(
            company=self.company, installation=autre, type_intervention='pose',
            date_prevue=self.jour, equipe_ref=equipe, statut='prete')
        data = self._get('aujourdhui')
        terrain = {t['equipe']: t for t in data['sur_le_terrain']}
        self.assertEqual(set(terrain), {'Youssef Technicien', 'Équipe Karim'})
        self.assertEqual((terrain['Youssef Technicien']['installation_id'],
                          terrain['Youssef Technicien']['statut']), (inst.pk, 'pas_parti'))
        self.assertEqual(terrain['Youssef Technicien']['chantier'], 'Casablanca')
        self.assertEqual((terrain['Équipe Karim']['installation_id'],
                          terrain['Équipe Karim']['statut']), (autre.pk, 'pas_parti'))
        self.assertIsNone(terrain['Équipe Karim']['depuis'])
        for t in data['sur_le_terrain']:
            self.assertEqual(set(t), set(AUJOURDHUI['exemple']['sur_le_terrain'][0]))
        self.assertEqual(data['equipes_sorties']['sorties'], 0)
        self.assertEqual(data['equipes_sorties']['total'], 1)  # la seule équipe
        self.assertEqual([j for j in data['jours'] if j['date'] == self.jour.isoformat()], [])

        Intervention.objects.filter(installation=inst).update(statut='en_route')
        data = self._get('aujourdhui')
        self.assertEqual((data['equipes_sorties']['sorties'], data['equipes_sorties']['total']), (0, 1))
        terrain = {t['equipe']: t['statut'] for t in data['sur_le_terrain']}
        self.assertEqual(terrain, {'Youssef Technicien': 'en_route', 'Équipe Karim': 'pas_parti'})

    def test_manque_dit_sans_droit_de_commander(self):
        """Lot 2, cohérence 4 — Riad Fassi (2 articles manquent) n'était pas
        dans « À régler maintenant » pour qui n'a pas ``achats_commander`` : la
        ligne est dite, sans bouton. Le conflit d'équipe a sa propre ligne,
        il n'est plus redit dans celle-ci."""
        from types import SimpleNamespace as NS

        from apps.installations import synthese_chantiers as sc
        fassi = NS(pk=81, reference='CH-FASSI', client=None, site_ville='Fès',
                   statut=Installation.Statut.PLANIFIE)
        donnees = {'retards': [], '_manquants': [fassi]}
        for peut in (False, True):
            lignes = sc._a_regler(donnees, [fassi], {81: {'manques': 2}}, peut, self.jour)
            self.assertEqual(len(lignes), 1)
            self.assertEqual(lignes[0]['genre'], 'manque')
            self.assertEqual(lignes[0]['detail'], '2 articles manquent.')
            self.assertEqual(lignes[0]['geste'], 'commander_manques' if peut else None)
            self.assertEqual(bool(lignes[0]['bouton']), peut)
        seule = sc._a_regler(donnees, [fassi], {81: {'manques': 1}}, False, self.jour)
        self.assertEqual(seule[0]['detail'], '1 article manque.')

    def test_carte_terrain_memes_chiffres_que_ma_journee(self):
        """Lot 2, cohérence 5 — la carte « sur le terrain » servait
        ``checklist``/``photos``/``series`` à ``null`` quand « Ma journée »
        les donne pour la même intervention : une seule fonction
        (``journee_terrain.calculer_arrets``), en lot, requêtes constantes."""
        from apps.installations.journee_terrain import calculer_arrets
        from apps.installations.models import ChantierChecklistItem, Equipe, Intervention
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Usine')

        def pose_du_jour():
            inst = self._chantier(statut=Installation.Statut.EN_COURS,
                                  date_pose_prevue=self.jour)
            for n, fait in enumerate((True, False, False)):
                ChantierChecklistItem.objects.create(
                    company=self.company, installation=inst, cle=f'c{n}',
                    libelle=f'Point {n}', ordre=n, fait=fait)
            return Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=self.jour, equipe_ref=equipe, statut='sur_site')
        iv = pose_du_jour()
        self._get('aujourdhui')  # caches (type de contenu) chauds avant la mesure
        with CaptureQueriesContext(connection) as un:
            terrain = self._get('aujourdhui')['sur_le_terrain'][0]
        arret = calculer_arrets(self.company, [Intervention.objects.select_related(
            'installation').get(pk=iv.pk)])[iv.pk]
        self.assertEqual(terrain['checklist'], {'faits': 1, 'total': 3})
        self.assertEqual(terrain['checklist'], arret['checklist'])
        self.assertEqual(terrain['photos'], arret['bilan_du_jour']['photos'])
        self.assertEqual(terrain['photos'], 0)
        self.assertIsNone(terrain['series'])  # aucune série attendue : non mesuré
        for _ in range(4):
            pose_du_jour()
        with CaptureQueriesContext(connection) as cinq:
            self.assertEqual(len(self._get('aujourdhui')['sur_le_terrain']), 5)
        self.assertEqual(len(cinq), len(un))

    def test_prets_a_poser_jamais_un_chantier_deja_en_cours(self):
        """Lot 2, cohérence 2 — Usine et Al Kasbah, déjà sur le toit, étaient
        comptés « prêts à poser » : seuls les chantiers pas encore commencés
        (``selectors_lot.statuts_avant_pose``, la liste de « À placer »)
        entrent, même préparation complète."""
        from unittest import mock
        planifie = self._chantier(date_pose_prevue=self.jour)
        self._chantier(statut=Installation.Statut.EN_COURS, date_pose_prevue=self.jour)

        def toutes_pretes(chantiers, _user):
            return {c.pk: {'pret_a_poser': {'ok': True}} for c in chantiers}
        with mock.patch('apps.installations.prochaine_action.preparations_chantiers',
                        side_effect=toutes_pretes):
            data = self._get('synthese')
        self.assertEqual([c['installation_id'] for c in data['prets_a_poser']['chantiers']],
                         [planifie.pk])
        self.assertEqual(data['filtres']['prets_a_poser'], 1)

    def test_pret_a_poser_compte_la_confirmation_du_client_comme_la_fiche(self):
        """« Youssef Bennani » compté prêt alors que sa fiche dit « 4 sur 5 » :
        les quatre points servis sont acquis, le client n'a pas confirmé la
        date. Échoue sans la correction : la synthèse ne lisait que
        ``pret_a_poser.ok`` (1 au lieu de 0 avant la confirmation)."""
        from apps.installations.confirmation_pose import (
            confirmation_date_pose, enregistrer_reponse)
        from apps.installations.models_suivi_client import ReponseDatePose
        from apps.installations.tests_prochaine_action import (
            _acompte_paye, _chantier, _pose_avec_technicien)
        date = self.jour + timedelta(days=3)
        inst, devis, client = _chantier(self.company, self.user)
        _acompte_paye(self.company, devis, client)
        Installation.objects.filter(pk=inst.pk).update(date_pose_prevue=date)
        inst.refresh_from_db()
        _pose_avec_technicien(self.company, inst, date)

        def lire():
            fiche = self.api.get(f'{BASE}{inst.pk}/').data
            pret = fiche['pret_a_poser']   # les cinq points, servis par la fiche
            confirme = confirmation_date_pose(inst)['etat'] == 'confirmee'
            self.assertEqual(pret['points'][-1]['cle'], 'confirmation_client')
            self.assertEqual(pret['points'][-1]['ok'], confirme)
            pour = self._get('aujourdhui')['synthese']
            self.assertEqual(pour['filtres']['prets_a_poser'], pour['prets_a_poser']['nombre'])
            return (pret['nombre_ok'], pret['total'],
                    fiche['prochaine_action']['cle'],
                    [c['installation_id'] for c in pour['prets_a_poser']['chantiers']])
        self.assertEqual(lire(), (3, 5, 'confirmer_pose', []))  # sans liste de matériel
        enregistrer_reponse(inst, date, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)
        self.assertEqual(lire(), (4, 5, 'poser', [inst.pk]))
        # T7-5 — jamais « Matériel complet » sans liste de matériel.
        self.assertEqual(
            self._get('aujourdhui')['synthese']['prets_a_poser']['chantiers'][0]['resume'],
            'Liste du matériel à renseigner, acompte reçu, date et équipe fixées')

    def test_pose_du_jour_sans_equipe_en_tete_d_a_regler(self):
        """« Villa Idrissi », pose aujourd'hui sans équipe, n'était dite nulle
        part. Échoue sans la correction : aucune ligne ``pose_sans_equipe``.
        Date seule et intervention non affectée y sont, avant le retard ; une
        pose avec technicien, finie, ou de demain n'y est pas."""
        from apps.installations.models import Intervention
        self._chantier(date_pose_prevue=self.jour - timedelta(days=3))   # un retard
        date_seule = self._chantier(date_pose_prevue=self.jour, site_ville='Fès')
        non_affectee, affectee, finie = (self._chantier() for _ in range(3))
        self._chantier(date_pose_prevue=self.jour + timedelta(days=1))
        tech = User.objects.create_user(
            username=f'acht1310-t-{next(_seq)}', password='x', company=self.company,
            role_legacy='technicien')
        for inst, kw in ((non_affectee, {}), (affectee, {'technicien': tech}),
                         (affectee, {}), (finie, {'statut': 'terminee'})):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=self.jour, **kw)
        lignes = self._get('aujourdhui')['a_regler']
        attendu = AUJOURDHUI['exemple_ligne_pose_sans_equipe']
        self.assertEqual([(x['genre'], x['installation_id']) for x in lignes[:2]],
                         [('pose_sans_equipe', date_seule.pk),
                          ('pose_sans_equipe', non_affectee.pk)])
        self.assertEqual([x['genre'] for x in lignes].count('pose_sans_equipe'), 2)
        self.assertIn('retard', [x['genre'] for x in lignes[2:]])
        self.assertEqual(set(lignes[0]), set(attendu))
        for cle in ('detail', 'bouton', 'geste'):
            self.assertEqual(lignes[0][cle], attendu[cle])

    def test_journee_finie_sans_signature_de_la_securite(self):
        """D-CHL5-76 — échoue sans la correction : aucune ligne."""
        from apps.installations.models import SafetySignoff
        autre, retour = _societe('acht1310-secu'), datetime.now(fuseau.utc)
        sans, refermee, signee, _vieille, _en_cours, _ailleurs = ivs = [
            Intervention.objects.create(
                company=co, installation=self._chantier(company=co), type_intervention='pose',
                date_prevue=self.jour - timedelta(days=10), retour_depot_le=fin)
            for co, fin in ((self.company, retour),) * 3 + (
                (self.company, retour - timedelta(days=9)), (self.company, None), (autre, retour))]
        for i in ivs[1:3]:
            SafetySignoff.objects.create(company=self.company, intervention=i, signe=i is signee)
        lignes = [x for x in self._get('aujourdhui')['a_regler'] if x['genre'] == 'securite_non_signee']
        self.assertEqual({x['installation_id'] for x in lignes}, {sans.installation_id, refermee.installation_id})
        attendu = AUJOURDHUI['exemple_ligne_securite_non_signee']
        self.assertEqual({**lignes[0], **{k: attendu[k] for k in ('installation_id', 'reference', 'titre')}}, attendu)

    def test_conflits_de_la_semaine_identiques_au_planning(self):
        """« Hamza Chef » sur deux travaux le même jour : le Planning le dit,
        Aujourd'hui disait « Rien d'autre ne demande votre attention ». Échoue
        sans la correction : aucune ligne ``conflit``. Un conflit de personne
        et un d'équipe ont la MÊME identité dans les deux réponses ; le conflit
        d'une autre société n'est pas servi ; aucune requête par conflit."""
        from apps.installations.models import Equipe, Intervention
        hamza = User.objects.create_user(
            username=f'acht1310-h-{next(_seq)}', password='x', company=self.company,
            first_name='Hamza', last_name='Chef', role_legacy='technicien')
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        equipe.membres.set([hamza])

        def poser(company=self.company, **kw):
            return Intervention.objects.create(
                company=company, installation=self._chantier(company=company),
                type_intervention='controle', date_prevue=self.jour, **kw)

        def lire():
            lignes = [x for x in self._get('aujourdhui')['a_regler'] if x['genre'] == 'conflit']
            lundi = self.jour - timedelta(days=self.jour.weekday())
            r = self.api.get(f'{BASE}planning-semaine/', {'debut': lundi.isoformat()})
            self.assertEqual(r.status_code, 200, r.data)
            planning = [{k: v for k, v in c.items() if k not in ('remede', 'conflit_id')}
                        for c in r.data['conflits']]
            self.assertEqual([x['conflit'] for x in lignes], planning)
            # ``conflit_id`` : la même identité, servie des deux côtés.
            self.assertEqual([x['conflit_id'] for x in lignes],
                             [c['conflit_id'] for c in r.data['conflits']])
            return lignes
        seul, en_equipe = poser(technicien=hamza), poser(equipe_ref=equipe)
        ailleurs = _societe('acht1310c')
        autre = User.objects.create_user(
            username=f'acht1310-a-{next(_seq)}', password='x', company=ailleurs)
        for _ in range(2):
            poser(company=ailleurs, technicien=autre)
        lignes = lire()
        self.assertEqual(len(lignes), 1)
        attendu = AUJOURDHUI['exemple_ligne_conflit']
        self.assertEqual(set(lignes[0]), set(attendu))
        self.assertEqual(set(lignes[0]['conflit']), set(attendu['conflit']))
        self.assertEqual(lignes[0]['conflit'], {
            'date': self.jour.isoformat(), 'equipe_id': None, 'equipe_nom': 'Hamza Chef',
            'genre': 'personne', 'personnes': ['Hamza Chef'],
            'cartes': [seul.pk, en_equipe.pk]})
        self.assertEqual(lignes[0]['installation_id'], en_equipe.installation_id)
        self.assertEqual(lignes[0]['installation_ids'],
                         [seul.installation_id, en_equipe.installation_id])
        self.assertEqual(lignes[0]['detail'], "Conflit aujourd'hui : Hamza Chef aussi sur "
                                              f'{seul.installation.reference}.')
        with CaptureQueriesContext(connection) as un:
            self._get('aujourdhui')
        poser(equipe_ref=equipe)   # l'équipe est à son tour sur deux chantiers
        with CaptureQueriesContext(connection) as deux:
            self._get('aujourdhui')
        self.assertEqual(len(deux), len(un))
        self.assertEqual([x['conflit']['genre'] for x in lire()], ['equipe', 'personne'])
        # S6 — Équipe A sur deux chantiers, et Karim, l'un de ses membres, seul
        # sur l'un des deux : deux conflits au Planning. Échoue sans la
        # correction : Aujourd'hui retirait le second.
        Intervention.objects.filter(company=self.company).update(annulee=True)
        karim = User.objects.create_user(
            username=f'acht1310-k-{next(_seq)}', password='x', company=self.company,
            first_name='Karim', last_name='Poseur', role_legacy='technicien')
        equipe_a = Equipe.objects.create(company=self.company, nom='Équipe A')
        equipe_a.membres.set([karim])
        premiere = poser(equipe_ref=equipe_a)
        poser(equipe_ref=equipe_a)
        Intervention.objects.create(
            company=self.company, installation=premiere.installation,
            type_intervention='controle', date_prevue=self.jour, technicien=karim)
        self.assertEqual([(x['conflit']['genre'], x['conflit']['equipe_nom']) for x in lire()],
                         [('equipe', 'Équipe A'), ('personne', 'Karim Poseur')])

    def _equipe_et_deux_poses(self, date):
        """« Équipe Hamza » (un membre) en pose sur deux chantiers le jour dit."""
        from apps.installations.models import Equipe, Intervention
        chef = User.objects.create_user(
            username=f'chl5-c-{next(_seq)}', password='x', company=self.company,
            first_name='Hamza', last_name='Chef', role_legacy='technicien')
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        equipe.membres.set([chef])
        chantiers = [self._chantier(), self._chantier()]
        for inst in chantiers:
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=date, equipe_ref=equipe)
        return equipe, chef, chantiers

    def test_poses_en_conflit_dites_par_le_conflit_seul(self):
        """S6 — le chef a un travail à SON nom sur l'un des deux chantiers de
        son équipe : deux conflits, comme au Planning (égalité prouvée par
        ``test_conflits_de_la_semaine_identiques_au_planning``), jamais une
        ligne retirée ici seulement. Les poses « à déplacer » à cause de ces
        conflits n'ajoutent aucune ligne : le même fait n'est pas redit."""
        from apps.installations.models import Intervention
        equipe, chef, chantiers = self._equipe_et_deux_poses(self.jour + timedelta(days=1))
        Intervention.objects.create(
            company=self.company, installation=chantiers[0], type_intervention='controle',
            date_prevue=self.jour + timedelta(days=1), technicien=chef)
        lignes = self._get('aujourdhui')['a_regler']
        dites = [x for x in lignes if x['genre'] in ('conflit', 'pose_a_deplacer')]
        self.assertEqual([(x['genre'], x['conflit']['equipe_id']) for x in dites],
                         [('conflit', equipe.pk), ('conflit', None)])

    def test_m2_pose_et_controle_de_la_meme_equipe_a_deplacer_comme_le_conflit(self):
        """M2 — l'équipe est en pose chez l'un et en contrôle chez l'autre le
        même jour. Échoue sans la correction : la ligne ``conflit`` le disait,
        la pose des 7 jours restait ``a_deplacer`` faux (elle ne comptait que
        les poses et les raccordements). Le contrôle n'est jamais à déplacer."""
        from apps.installations.models import Intervention
        demain = self.jour + timedelta(days=1)
        _equipe, _chef, (pose, controle) = self._equipe_et_deux_poses(demain)
        Intervention.objects.filter(installation=controle).update(
            type_intervention='controle')
        data = self._get('aujourdhui')
        self.assertEqual([x['conflit']['genre'] for x in data['a_regler']
                          if x['genre'] == 'conflit'], ['equipe'])
        jour = next(j for j in data['jours'] if j['date'] == demain.isoformat())
        self.assertEqual({x['installation_id']: x['a_deplacer'] for x in jour['lignes']},
                         {pose.pk: True, controle.pk: False})

    def test_s4_deuxieme_journee_sans_affectation_garde_l_equipe_de_la_carte(self):
        """S4 — l'Équipe Hamza a posé hier, la journée d'aujourd'hui n'a pas
        d'affectation. Échoue sans la correction : la carte disait « Équipe
        Hamza » et Aujourd'hui « pose sans équipe » en tête d'« À régler ». Un
        chantier dont aucune pose n'a d'équipe reste dit sans équipe."""
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.models import Equipe, Intervention
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        suivi, sans = (self._chantier(statut) for statut in (
            Installation.Statut.EN_COURS, Installation.Statut.PLANIFIE))
        for inst, date, champs in (
                (suivi, self.jour - timedelta(days=1), {'equipe_ref': equipe, 'statut': 'terminee'}),
                (suivi, self.jour, {}), (sans, self.jour, {})):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=date, **champs)
        cartes = cartes_de_la_page(list(Installation.objects.filter(
            pk__in=[suivi.pk, sans.pk])), self.user)
        self.assertEqual(cartes[suivi.pk]['equipe_nom'], 'Équipe Hamza')
        self.assertIsNone(cartes[sans.pk]['equipe_nom'])
        data = self._get('aujourdhui')
        self.assertEqual([x['installation_id'] for x in data['a_regler']
                          if x['genre'] == 'pose_sans_equipe'], [sans.pk])
        lues = data['sur_le_terrain'] + [li for j in data['jours'] for li in j['lignes']]
        for inst in (suivi, sans):
            self.assertEqual({x['equipe'] for x in lues if x['installation_id'] == inst.pk},
                             {cartes[inst.pk]['equipe_nom']})

    def test_n3_equipe_heritee_sur_site_dans_toutes_les_sections(self):
        """N3 — la journée d'aujourd'hui, sans affectation, est sur site ;
        l'Équipe Hamza a posé hier. Échoue sans la correction : « sur le
        terrain » nommait l'équipe, « Équipes sorties » la disait « dispo »
        et comptait 0 sortie."""
        from apps.installations.models import Equipe, Intervention
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        inst = self._chantier(Installation.Statut.EN_COURS)
        for date, champs in (
                (self.jour - timedelta(days=1), {'equipe_ref': equipe, 'statut': 'terminee'}),
                (self.jour, {'statut': 'sur_site'})):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=date, **champs)
        data = self._get('aujourdhui')
        self.assertEqual([(x['equipe'], x['statut']) for x in data['sur_le_terrain']],
                         [('Équipe Hamza', 'sur_site')])
        sorties = data['equipes_sorties']
        self.assertEqual([(d['equipe_id'], d['statut']) for d in sorties['detail']],
                         [(equipe.pk, 'sur_site')])
        self.assertEqual((sorties['sorties'], sorties['total']), (1, 1))

    def test_n4_pose_heritee_d_une_equipe_absente_est_a_deplacer(self):
        """N4 — l'Équipe Karim est absente demain ; deux chantiers posent
        demain sans affectation, elle est l'équipe de leur pose encore sans
        date. Échoue sans la correction : la ligne des 7 jours nommait Karim
        avec ``a_deplacer`` faux, et « À régler » n'en disait rien. Une pose
        datée sans intervention suit la même règle."""
        from apps.installations.models import Intervention
        demain = self.jour + timedelta(days=1)
        equipe = ContratLot3SyntheseTests._equipe_absente(
            self, 'Équipe Karim', demain, demain, motif='véhicule au garage',
            type_indispo='arret')
        avec, sans = self._chantier(), self._chantier(date_pose_prevue=demain)
        for inst, champs in ((avec, {'equipe_ref': equipe}), (sans, {'equipe_ref': equipe}),
                             (avec, {'date_prevue': demain})):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose', **champs)
        data = self._get('aujourdhui')
        lignes = {x['installation_id']: x['detail'] for x in data['a_regler']
                  if x['genre'] == 'pose_a_deplacer'}
        self.assertEqual(set(lignes), {avec.pk, sans.pk})
        for detail in lignes.values():
            self.assertIn('à déplacer, Équipe Karim indisponible', detail)
        jour = next(j for j in data['jours'] if j['date'] == demain.isoformat())
        self.assertEqual({x['installation_id']: (x['equipe'], x['a_deplacer'])
                          for x in jour['lignes'] if x['installation_id']},
                         {avec.pk: ('Équipe Karim', True), sans.pk: ('Équipe Karim', True)})

    def test_conflit_apres_dimanche_dit_jusqu_a_j7(self):
        """L'ancien texte du manque de matériel voyait un conflit d'équipe
        jusqu'à J+7, la ligne ``conflit`` s'arrêtait au dimanche. Échoue sans
        la correction : à J+7, toujours après ce dimanche, aucune ligne. La
        date entière est dite, « jeudi » seul se lirait aujourd'hui."""
        from apps.installations import synthese_chantiers as sc
        date = self.jour + timedelta(days=7)
        self._equipe_et_deux_poses(date)
        lignes = [x for x in self._get('aujourdhui')['a_regler'] if x['genre'] == 'conflit']
        self.assertEqual([x['conflit']['date'] for x in lignes], [date.isoformat()])
        self.assertIn(f'Conflit {sc._libelle_jour(date).lower()} : Équipe Hamza',
                      lignes[0]['detail'])

    def test_pose_a_deplacer_dite_dans_a_regler(self):
        """Une pose « (à déplacer) » des 7 jours n'avait aucune ligne dans
        « À régler maintenant ». Échoue sans la correction : aucun genre
        ``pose_a_deplacer``. Équipe absente : une ligne par chantier (deux
        interventions ici), avec la raison ; un travail fini n'y est pas."""
        from apps.installations.models import Intervention
        demain = self.jour + timedelta(days=1)
        equipe = ContratLot3SyntheseTests._equipe_absente(
            self, 'Équipe Karim', demain, demain, motif='véhicule au garage', type_indispo='arret')
        inst, finie = self._chantier(), self._chantier()
        for chantier, genre, statut in ((inst, 'pose', 'a_preparer'),
                                        (inst, 'raccordement', 'a_preparer'),
                                        (finie, 'mise_en_service', 'terminee')):
            Intervention.objects.create(
                company=self.company, installation=chantier, type_intervention=genre,
                date_prevue=demain, equipe_ref=equipe, statut=statut)
        self._chantier(date_pose_prevue=self.jour - timedelta(days=3))   # un retard
        data = self._get('aujourdhui')
        genres = [x['genre'] for x in data['a_regler']]
        self.assertEqual(genres.count('pose_a_deplacer'), 1)
        self.assertLess(genres.index('pose_a_deplacer'), genres.index('retard'))
        ligne = data['a_regler'][genres.index('pose_a_deplacer')]
        attendu = AUJOURDHUI['exemple_ligne_pose_a_deplacer']
        self.assertEqual(set(ligne), set(attendu))
        self.assertEqual((ligne['installation_id'], ligne['bouton'], ligne['geste']),
                         (inst.pk, attendu['bouton'], attendu['geste']))
        self.assertTrue(ligne['detail'].endswith(
            'à déplacer, Équipe Karim indisponible : véhicule au garage.'), ligne['detail'])
        marquees = {x['installation_id'] for j in data['jours'] for x in j['lignes']
                    if x['a_deplacer']}
        self.assertEqual(marquees, {inst.pk})

    def test_pose_a_confirmer_dite_dans_a_regler(self):
        """Une pose des 7 jours que le client n'a pas confirmée n'avait aucune
        ligne. Échoue sans la correction : aucun genre ``pose_a_confirmer``.
        Même phrase et même geste que la « Prochaine action » de la fiche ; la
        ligne part dès que le client confirme."""
        from apps.installations.confirmation_pose import enregistrer_reponse
        from apps.installations.models_suivi_client import ReponseDatePose
        from apps.installations.tests_prochaine_action import (
            _acompte_paye, _chantier, _pose_avec_technicien)
        date = self.jour + timedelta(days=3)
        inst, devis, client = _chantier(self.company, self.user)
        _acompte_paye(self.company, devis, client)
        Installation.objects.filter(pk=inst.pk).update(date_pose_prevue=date)
        inst.refresh_from_db()
        _pose_avec_technicien(self.company, inst, date)

        def lire():
            return [x for x in self._get('aujourdhui')['a_regler']
                    if x['genre'] == 'pose_a_confirmer']
        lignes = lire()
        self.assertEqual([x['installation_id'] for x in lignes], [inst.pk])
        self.assertEqual(set(lignes[0]), set(AUJOURDHUI['exemple_ligne_pose_a_confirmer']))
        action = self.api.get(f'{BASE}{inst.pk}/').data['prochaine_action']
        self.assertEqual((lignes[0]['detail'], lignes[0]['geste']),
                         (action['detail'], action['geste']))
        enregistrer_reponse(inst, date, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)
        self.assertEqual(lire(), [])


class AEncaisserParTrancheTests(TestCase):
    """CRITIQUE I1, ACHT1991, ACHT1530 — un jalon prend SA tranche (clé, puis
    phase), jamais celle de même rang ; rien n'est deviné. Sans base : les
    tranches d'une vente sont données à ``_tranche_du_jalon``."""

    STANDARD = (('acompte', 'acompte'), ('materiel', 'intermediaire'), ('solde', 'solde'))

    def _cle(self, nature, phase, cles=STANDARD, prises=(), **kw):
        from apps.installations.synthese_chantiers import _tranche_du_jalon
        tranches = [{'cle': c, 'type': t} for c, t in cles]
        rang = _tranche_du_jalon(nature, phase, tranches, set(prises), **kw)
        return None if rang is None else tranches[rang]['cle']

    def test_chaque_jalon_prend_sa_tranche(self):
        """Avant ACHT1530 un jalon « intermediaire » ne trouvait jamais la clé
        ``materiel`` : la tranche matériel n'était jamais comptée."""
        self.assertEqual(self._cle('acompte', None), 'acompte')
        self.assertEqual(self._cle('solde', 'reception'), 'solde')
        self.assertEqual(self._cle('intermediaire', 'appro'), 'materiel')
        self.assertEqual(self._cle('intermediaire', None), 'materiel')

    def test_mise_en_service_par_sa_phase_meme_derniere_tranche(self):
        cles = (('commande', 'acompte'), ('livraison_materiel', 'intermediaire'),
                ('mise_en_service', 'solde'))
        self.assertEqual(self._cle('intermediaire', 'mes', cles), 'mise_en_service')
        self.assertEqual(self._cle('acompte', None, cles), 'commande')

    def test_jamais_la_tranche_d_une_autre_phase(self):
        """Un jalon de pose sans tranche de pose ne prend pas le matériel."""
        self.assertIsNone(self._cle('intermediaire', 'pose'))
        self.assertIsNone(self._cle('solde', 'reception', self.STANDARD[:2]))
        self.assertIsNone(self._cle('solde', 'reception', (('liberation_retenue', 'solde'),)))

    def test_une_tranche_prise_ne_l_est_plus(self):
        self.assertIsNone(self._cle('intermediaire', None, prises=(1,)))

    def test_la_cle_portee_par_le_jalon_decide_seule(self):
        """« À facturer » lit ``JalonProjet.cle_echeance`` : « À encaisser »
        désigne la même tranche. Échoue sans la correction : le jalon libre
        prenait la première intermédiaire, la livraison. Clé absente de la
        vente : la règle de la phase. Déjà prise : rien d'autre."""
        cles = (('livraison_materiel', 'intermediaire'), ('mise_en_service', 'intermediaire'))
        self.assertEqual(self._cle('intermediaire', None, cles, cle='mise_en_service'),
                         'mise_en_service')
        self.assertEqual(self._cle('intermediaire', None, cles, cle='inconnue'),
                         'livraison_materiel')
        self.assertIsNone(self._cle('intermediaire', None, cles, prises=(1,),
                                    cle='mise_en_service'))

    def test_statut_seul_ne_prend_jamais_une_tranche_par_son_type(self):
        """Déduite du statut, une tranche doit porter une clé connue : une
        intermédiaire au nom inconnu n'est pas supposée due. Échoue sans
        ``stricte`` : elle serait prise par son seul type."""
        cles = (('etude_execution', 'intermediaire'), ('solde', 'solde'))
        self.assertIsNone(self._cle('intermediaire', 'appro', cles, stricte=True))
        self.assertEqual(self._cle('solde', 'reception', cles, stricte=True), 'solde')


class ToutesTranchesExigiblesTests(TestCase):
    """ACHT1530 — « À encaisser » : toute tranche exigible et non payée,
    facturée ou non, sur de vraies ventes (échéancier 30 / 60 / 10)."""

    _chantier = SyntheseChantiersTests._chantier
    _get = SyntheseChantiersTests._get

    def setUp(self):
        SyntheseChantiersTests.setUp(self)
        self.inst, self.devis = self._vente()

    def _vente(self, company=None, statut=Installation.Statut.MATERIEL_COMMANDE):
        from apps.crm.models import Client
        from apps.ventes.models import Devis, LigneDevis
        company = company or self.company
        n = next(_seq)
        client = Client.objects.create(company=company, nom=f'Client {n}', prenom='ACHT1530')
        devis = Devis.objects.create(
            company=company, reference=f'DEV-ACHT1530-{n:04d}', client=client,
            statut=Devis.Statut.ACCEPTE, date_acceptation=self.jour, taux_tva=Decimal('20'))
        LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'))
        return self._chantier(statut, company=company, client=client, devis=devis), devis

    def _jalon(self, tranche, phase, inst=None):
        from apps.installations.models import JalonProjet
        inst = inst or self.inst
        return JalonProjet.objects.create(
            company=inst.company, installation=inst, phase=phase, libelle=phase or 'Libre',
            tranche_echeancier=tranche, atteint=True)

    def _facture(self, cle, nature, statut='emise'):
        """Facture de la tranche ``cle`` au montant de l'échéancier."""
        from apps.ventes.models import Facture
        e = self._echeance(cle)
        ttc = Decimal(e['montant_ttc'])
        ht = (ttc / Decimal('1.2')).quantize(Decimal('0.01'))
        return ttc, Facture.objects.create(
            company=self.company, reference=f'FAC-ACHT1530-{next(_seq):04d}', devis=self.devis,
            client=self.devis.client, type_facture=nature, statut=statut, cle_tranche=cle,
            libelle=f"{e['libelle']} 60 %", taux_tva=Decimal('20'),
            montant_ht=ht, montant_tva=ttc - ht, montant_ttc=ttc)

    def _tranches(self, api=None):
        return self._get('synthese', api)['a_encaisser']['tranches']

    def _echeance(self, cle):
        from apps.ventes.models import Devis
        from apps.ventes.selectors import etat_vente
        return next(x for x in etat_vente(Devis.objects.get(pk=self.devis.pk))['prochaines_echeances']
                    if x['cle'] == cle)

    def test_materiel_exigible_compte_avec_le_libelle_de_l_echeancier(self):
        """Échoue sans ACHT1530 : le jalon « intermediaire » ne trouvait pas
        la clé ``materiel`` et l'acompte sans jalon n'était pas compté."""
        self._jalon('intermediaire', 'appro')
        bloc = self._get('synthese')
        tranches = bloc['a_encaisser']['tranches']
        attendu = [self._echeance('acompte'), self._echeance('materiel')]
        self.assertEqual(tranches, [
            {'installation_id': self.inst.pk, 'cle': e['cle'], 'libelle': e['libelle'],
             'montant_ttc': f"{Decimal(e['montant_ttc']):.2f}"} for e in attendu])
        self.assertEqual(set(tranches[0]), set(SYNTHESE['exemple']['a_encaisser']['tranches'][0]))
        total = f"{sum(Decimal(e['montant_ttc']) for e in attendu):.2f}"
        self.assertEqual(bloc['a_encaisser']['montant_ttc'], total)
        self.assertEqual(bloc['a_encaisser']['nb_etapes'], 2)
        par = {e['cle']: e['a_encaisser_ttc'] for e in bloc['par_etape']}
        self.assertEqual(par['materiel_commande'], total)

    def test_mise_en_service_exigible_comptee(self):
        """Échoue sans ACHT1530 : aucune règle ne reliait la phase « mes » à
        sa tranche. L'état de la vente est simulé (échéancier C&I). La
        livraison est due aussi : le chantier est à « Matériel commandé »."""
        from unittest import mock
        self._jalon('intermediaire', 'mes')
        etat = {'factures': [], 'prochaines_echeances': [
            {'cle': 'livraison_materiel', 'libelle': 'Livraison du matériel',
             'type': 'intermediaire', 'montant_ttc': '5000.00'},
            {'cle': 'mise_en_service', 'libelle': 'Mise en service',
             'type': 'intermediaire', 'montant_ttc': '2000.00'}]}
        with mock.patch('apps.ventes.selectors.etat_vente_map',
                        return_value={self.devis.pk: etat}):
            self.assertEqual(self._tranches(), [
                {'installation_id': self.inst.pk, 'cle': 'livraison_materiel',
                 'libelle': 'Livraison du matériel', 'montant_ttc': '5000.00'},
                {'installation_id': self.inst.pk, 'cle': 'mise_en_service',
                 'libelle': 'Mise en service', 'montant_ttc': '2000.00'}])

    def test_facturee_impayee_comptee_puis_payee_absente(self):
        """Échoue sans ACHT1530 : une tranche facturée sortait du compte dès
        l'émission, payée ou non."""
        self._jalon('intermediaire', 'appro')
        ttc, facture = self._facture('materiel', 'intermediaire')
        materiel = [t for t in self._tranches() if t['cle'] == 'materiel']
        self.assertEqual(materiel, [{
            'installation_id': self.inst.pk, 'cle': 'materiel',
            'libelle': 'Livraison du matériel', 'montant_ttc': f'{ttc:.2f}'}])
        type(facture).objects.filter(pk=facture.pk).update(statut='payee')
        # Payée : absente, et le jalon ne prend pas une autre tranche.
        self.assertEqual([t['cle'] for t in self._tranches()], ['acompte'])

    def test_brouillon_compte_encore(self):
        self._jalon('intermediaire', 'appro')
        self._facture('materiel', 'intermediaire', statut='brouillon')
        self.assertEqual([t['cle'] for t in self._tranches()], ['acompte', 'materiel'])

    def test_meme_tranche_jamais_deux_fois(self):
        """Deux jalons pour la même tranche, un jalon d'acompte en plus de la
        règle sans jalon : une fois. (Un second chantier sur le même devis est
        interdit par ``installation_unique_devis_par_societe`` : cas sans objet.)"""
        self._jalon('acompte', 'etude')
        self._jalon('intermediaire', 'appro')
        self._jalon('intermediaire', None)
        self.assertEqual([t['cle'] for t in self._tranches()], ['acompte', 'materiel'])

    def test_jalon_non_atteint_et_chantier_cloture(self):
        """Un jalon défait ne rend rien exigible (le matériel l'est par le
        statut) ; un chantier clôturé garde TOUT ce qui lui reste dû, acompte
        compris (rejeu final, chantier 82), et le total est la somme des
        colonnes."""
        jalon = self._jalon('solde', 'reception')
        type(jalon).objects.filter(pk=jalon.pk).update(atteint=False)
        self.assertEqual([t['cle'] for t in self._tranches()], ['acompte', 'materiel'])
        type(jalon).objects.filter(pk=jalon.pk).update(atteint=True)
        Installation.objects.filter(pk=self.inst.pk).update(statut=Installation.Statut.CLOTURE)
        bloc = self._get('synthese')
        self.assertEqual([t['cle'] for t in bloc['a_encaisser']['tranches']],
                         ['acompte', 'materiel', 'solde'])
        self.assertEqual(Decimal(bloc['a_encaisser']['montant_ttc']), sum(
            Decimal(e['a_encaisser_ttc'] or 0) for e in bloc['par_etape']))
        self.assertEqual([x['installation_id'] for x in self._get('aujourdhui')['a_regler']
                          if x['genre'] == 'a_encaisser'], [self.inst.pk])
        # Sa ligne et sa fiche le disent aussi, au même montant, sans vert.
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.fil_chantier import _en_dh
        inst = Installation.objects.select_related('devis').get(pk=self.inst.pk)
        self.assertEqual(cartes_de_la_page([inst], self.user)[inst.pk]['etat_carte'], {
            'niveau': 'a_surveiller',
            'libelle': f"Clôturé, {_en_dh(bloc['a_encaisser']['montant_ttc'])} dus"})

    def test_statut_atteint_sans_jalon_rend_la_tranche_exigible(self):
        """Un chantier « à l'ancienne » (statut posé directement, aucun jalon)
        doit sa livraison dès « Matériel commandé ». Échoue sans la correction :
        seul l'acompte était dû. Rien n'est écrit ; avec le jalon, la même
        liste sans doublon ; statut pas atteint, chantier annulé ou devis non
        accepté : rien de plus."""
        from apps.installations.models import JalonProjet
        S = Installation.Statut
        du = self._echeance('materiel')
        self.assertIn({'installation_id': self.inst.pk, 'cle': 'materiel',
                       'libelle': du['libelle'],
                       'montant_ttc': f"{Decimal(du['montant_ttc']):.2f}"}, self._tranches())
        self.assertFalse(JalonProjet.objects.filter(installation=self.inst).exists())
        for statut, cles in ((S.SIGNE, ['acompte']),
                             (S.MATERIEL_COMMANDE, ['acompte', 'materiel']),
                             (S.EN_COURS, ['acompte', 'materiel']),
                             (S.INSTALLE, ['acompte', 'materiel']),
                             (S.RECEPTIONNE, ['acompte', 'materiel', 'solde'])):
            with self.subTest(statut=statut):
                Installation.objects.filter(pk=self.inst.pk).update(statut=statut)
                self.assertEqual([t['cle'] for t in self._tranches()], cles)
        self._jalon('intermediaire', 'appro')
        self._jalon('solde', 'reception')
        self.assertEqual([t['cle'] for t in self._tranches()], ['acompte', 'materiel', 'solde'])
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        self.assertEqual(self._tranches(), [])
        _inst, devis = self._vente()
        type(devis).objects.filter(pk=devis.pk).update(statut='envoye')
        self.assertEqual(self._tranches(), [])

    def test_chaque_chantier_compte_a_regler_a_sa_ligne_avec_les_mots_de_la_carte(self):
        """« 5 chantiers à régler », trois dans la liste. Échoue sans la
        correction : le compte lisait l'état de la carte, la liste les seuls
        manques et tranches dues ; une pose datée sans acompte ni tranche due
        (Bennani, Idrissi) n'avait aucune ligne. Mêmes chantiers, une ligne
        chacun, la phrase de la fiche ; un retard compte à part."""
        S = Installation.Statut
        bom = [{'produit_id': self.produit.id, 'designation': 'P', 'quantite': 500}]
        bientot, loin = (self.jour + timedelta(days=n) for n in (6, 69))
        vendu, _devis = self._vente(statut=S.PLANIFIE)
        Installation.objects.filter(pk=vendu.pk).update(date_pose_prevue=bientot)
        sans_ligne = [self._chantier(date_pose_prevue=bientot),
                      self._chantier(date_pose_prevue=loin)]
        manques = [self._chantier(date_pose_prevue=loin, bom=bom),
                   self._chantier(S.SIGNE, bom=bom), self._chantier(S.EN_COURS, bom=bom)]
        vendu_en_manque, _devis = self._vente(statut=S.PLANIFIE)
        Installation.objects.filter(pk=vendu_en_manque.pk).update(date_pose_prevue=loin, bom=bom)
        self._chantier()  # à surveiller
        self._chantier(date_pose_prevue=self.jour - timedelta(days=3), bom=bom)  # en retard
        comptes = {c.pk for c in (vendu, vendu_en_manque, *sans_ligne, *manques)}

        def lire(api=None):
            data = self._get('aujourdhui', api)
            retards = {r['installation_id'] for r in data['synthese']['retards']}
            lignes = [x for x in data['a_regler']
                      if (x.get('etat') or {}).get('niveau') == 'a_regler'
                      and x['installation_id'] not in retards]
            ids = [x['installation_id'] for x in lignes]
            self.assertEqual(len(ids), len(set(ids)))
            self.assertEqual(len(ids), data['synthese']['nb_a_regler'])
            return {x['installation_id']: x for x in lignes}
        lignes = lire()
        self.assertEqual(set(lignes), comptes)
        self.assertEqual(self._get('synthese')['nb_a_regler'], len(comptes))
        for pk, ligne in lignes.items():
            fiche = self.api.get(f'{BASE}{pk}/').data['etat_fiche']
            self.assertEqual(ligne['etat'], fiche)
            if ligne['genre'] != 'a_encaisser':  # elle détaille ses tranches
                self.assertIn(ligne['detail'], (fiche['libelle'], f"{fiche['libelle']}."))
        for inst in sans_ligne:
            self.assertEqual(set(lignes[inst.pk]), set(AUJOURDHUI['exemple_ligne_acompte_attendu']))
            self.assertEqual((lignes[inst.pk]['genre'], lignes[inst.pk]['geste']),
                             ('acompte_attendu', 'demander_acompte'))
        for inst in manques:
            self.assertEqual(set(lignes[inst.pk]), set(AUJOURDHUI['exemple_ligne_manque_a_regler']))
        # Sans droit aux ventes : le même compte, la même liste, aucun geste d'argent.
        for ligne in lire(_api(self._compte('installation_voir'))).values():
            self.assertNotIn(ligne['geste'], ('demander_acompte', 'facturer_etape'))

    def test_a_regler_une_ligne_par_chantier_meme_source(self):
        """Échoue sans ACHT1530 : « À régler » n'avait aucune ligne d'argent."""
        self._jalon('intermediaire', 'appro')
        lignes = [x for x in self._get('aujourdhui')['a_regler'] if x['genre'] == 'a_encaisser']
        self.assertEqual(len(lignes), 1)
        self.assertEqual(set(lignes[0]), set(AUJOURDHUI['exemple_ligne_a_encaisser']))
        self.assertEqual(lignes[0]['geste'], 'facturer_etape')
        for libelle in ('Acompte (', 'Livraison du matériel ('):
            self.assertIn(libelle, lignes[0]['detail'])

    def test_nombre_et_total_des_tranches_selon_le_droit_des_montants(self):
        """L'écran regroupe les tranches en une ligne : leur nombre et leur
        total sont servis, au bloc et sur la ligne « À régler » ; le total est
        ``null`` sans ``prix_vente_voir``. Échoue sans la correction : les clés
        ``nb_tranches`` et ``total_ttc`` n'existaient pas."""
        self._jalon('intermediaire', 'appro')
        total = f"{sum(Decimal(self._echeance(c)['montant_ttc']) for c in ('acompte', 'materiel')):.2f}"
        from apps.installations import synthese_chantiers as sc
        chantiers = Installation.objects.filter(company=self.company)
        for codes, attendu in ((('installation_voir', 'ventes_voir', 'prix_vente_voir'), total),
                               (('installation_voir', 'ventes_voir'), None)):
            with self.subTest(codes=codes):
                data = sc.aujourdhui(chantiers, self._compte(*codes), self.company, False)
                ligne = next(x for x in data['a_regler'] if x['genre'] == 'a_encaisser')
                for servi in (data['synthese']['a_encaisser'], ligne):
                    self.assertEqual((servi['nb_tranches'], servi['total_ttc']), (2, attendu))

    def _facture_libre(self, devis=None, **kw):
        """Facture émise et impayée de 3 600 TTC, hors échéancier par défaut."""
        from apps.ventes.models import Facture
        devis = devis or self.devis
        champs = {'type_facture': 'complete', 'statut': 'emise', 'montant_ht': Decimal('3000'),
                  'montant_tva': Decimal('600'), 'montant_ttc': Decimal('3600'), **kw}
        return Facture.objects.create(
            company=self.company, reference=f'FAC-S2-{next(_seq):04d}', devis=devis,
            client=devis.client, taux_tva=Decimal('20'), **champs)

    def _carte_ligne_et_bloc(self):
        """Les mêmes faits lus par la carte, « À régler » et « À encaisser »."""
        from apps.installations.carte_chantier import cartes_de_la_page
        carte = cartes_de_la_page(
            [Installation.objects.get(pk=self.inst.pk)], self.user)[self.inst.pk]['etat_carte']
        data = self._get('aujourdhui')
        lignes = [x for x in data['a_regler']
                  if x['genre'] == 'a_encaisser' and x['installation_id'] == self.inst.pk]
        return carte, lignes, data['synthese']['a_encaisser']

    def test_s2_solde_de_la_carte_toujours_dans_a_encaisser(self):
        """S2 — réceptionné, facturé en une facture complète, de BC ou
        consolidée, impayée. Échoue sans la correction : la carte disait
        « Solde à encaisser », Aujourd'hui n'avait aucune ligne et un total de
        0. La nature est celle de ``etat_vente`` (BC et consolidée sont
        substituées dans l'état réel de la vente, montants inchangés)."""
        from unittest import mock
        from apps.ventes import selectors as ventes
        lire = ventes.etat_vente_map
        facture = self._facture_libre(montant_ht=Decimal('10000'), montant_tva=Decimal('2000'),
                                      montant_ttc=Decimal('12000'))
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.RECEPTIONNE)
        for nature in ('complete', 'bc', 'consolidee'):
            def servir(*args, _nature=nature, **kw):
                etats = lire(*args, **kw)
                for etat in etats.values():
                    for f in etat['factures']:
                        f['nature'] = _nature
                return etats
            with self.subTest(nature=nature), mock.patch(
                    'apps.ventes.selectors.etat_vente_map', side_effect=servir):
                carte, lignes, bloc = self._carte_ligne_et_bloc()
                self.assertEqual(carte['libelle'], 'Solde à encaisser')
                self.assertEqual(len(lignes), 1)
                self.assertEqual(lignes[0]['total_ttc'], '12000.00')
                self.assertEqual(bloc['tranches'], [{
                    'installation_id': self.inst.pk, 'cle': 'solde', 'libelle': 'Solde',
                    'montant_ttc': '12000.00'}])
                self.assertEqual(bloc['total_ttc'], '12000.00')
        # Payée : la carte et Aujourd'hui se taisent ensemble.
        from apps.ventes.models import Paiement
        Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal('12000'),
            date_paiement=self.jour, mode='virement')
        type(facture).objects.filter(pk=facture.pk).update(statut='payee')
        carte, lignes, bloc = self._carte_ligne_et_bloc()
        self.assertNotIn('encaisser', carte['libelle'])
        self.assertEqual((lignes, bloc['tranches']), ([], []))

    def test_s2_facture_d_une_version_anterieure_comptee_une_fois(self):
        """S2 — l'acompte est facturé sur la V1, le chantier est sur la V2 qui
        la remplace. Échoue sans la correction : le total oubliait ces 3 600.
        Réceptionné, le total est tout le reste à payer de la vente ; avant,
        l'échéance pas encore exigible n'y est pas. Le chantier de la V1
        n'ajoute pas la même somme une seconde fois."""
        from apps.ventes.models import Devis
        from apps.ventes.selectors import etat_vente
        inst_v1, v1 = self._vente()
        self._facture_libre(v1, type_facture='acompte', cle_tranche='acompte', libelle='Acompte')
        Devis.objects.filter(pk=v1.pk).update(is_active=False, superseded_by=self.devis)
        etat = etat_vente(Devis.objects.get(pk=self.devis.pk))
        reste = Decimal(etat['reste_a_payer_ttc'])
        S = Installation.Statut
        a_venir = Decimal(self._echeance('solde')['montant_ttc'])
        for statut, attendu in ((S.INSTALLE, reste - a_venir), (S.RECEPTIONNE, reste)):
            with self.subTest(statut=statut):
                Installation.objects.filter(pk=self.inst.pk).update(statut=statut)
                Installation.objects.filter(pk=inst_v1.pk).update(annule=True)
                _carte, lignes, bloc = self._carte_ligne_et_bloc()
                self.assertEqual(len(lignes), 1)
                self.assertEqual(Decimal(bloc['total_ttc']), attendu)
                self.assertEqual(lignes[0]['total_ttc'], bloc['total_ttc'])
        Installation.objects.filter(pk=inst_v1.pk).update(
            annule=False, statut=S.RECEPTIONNE)
        bloc = self._get('synthese')['a_encaisser']
        self.assertEqual(Decimal(bloc['total_ttc']), reste)

    def test_s2_facture_complete_avant_la_reception(self):
        """S2 — chantier pas encore réceptionné, la facture complète est émise et
        impayée : elle est à encaisser. Échoue sans la correction : aucune
        tranche ne la nommait, donc aucune ligne. En brouillon : rien."""
        facture = self._facture_libre(montant_ht=Decimal('10000'), montant_tva=Decimal('2000'),
                                      montant_ttc=Decimal('12000'))
        _carte, lignes, bloc = self._carte_ligne_et_bloc()
        self.assertEqual((len(lignes), bloc['total_ttc']), (1, '12000.00'))
        type(facture).objects.filter(pk=facture.pk).update(statut='brouillon')
        self.assertNotIn('solde', [t['cle'] for t in self._tranches()])

    def _compte(self, *codes):
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom=f'ACHT1530 {next(_seq)}', permissions=list(codes))
        return User.objects.create_user(
            username=f'acht1530-{next(_seq)}', password='x', company=self.company, role=role)

    def test_sans_droit_aux_montants_aucun_montant(self):
        """``ventes_voir`` seul : les tranches, sans aucun montant (ni clé, ni
        texte d'« À régler ») ; sans ``ventes_voir`` : rien."""
        from apps.installations import synthese_chantiers as sc
        self._jalon('intermediaire', 'appro')
        chantiers = Installation.objects.filter(company=self.company)
        for codes, attendu in ((('installation_voir', 'ventes_voir'), 2),
                               (('installation_voir',), 0)):
            with self.subTest(codes=codes):
                compte = self._compte(*codes)
                servi = sc.tranches_a_encaisser(self.company, compte, chantiers)
                self.assertEqual([t['montant_ttc'] for t in servi.get(self.inst.pk, [])],
                                 [None] * attendu)
                donnees = sc.aujourdhui(chantiers, compte, self.company, False)
                lignes = [x for x in donnees['a_regler'] if x['genre'] == 'a_encaisser']
                self.assertEqual(len(lignes), 1 if attendu else 0)
                self.assertNotIn('DH', json.dumps(donnees['a_regler'], ensure_ascii=False))
                self.assertEqual('a_encaisser' in donnees['synthese'], bool(attendu))
                if attendu:
                    bloc = donnees['synthese']['a_encaisser']
                    self.assertIsNone(bloc['montant_ttc'])
                    self.assertEqual([t['montant_ttc'] for t in bloc['tranches']], [None, None])

    def test_autre_societe_rien(self):
        from apps.installations import synthese_chantiers as sc
        autre, _devis = self._vente(company=_societe('acht1530b'))
        self._jalon('intermediaire', 'appro', autre)
        self.assertNotIn(autre.pk, {t['installation_id'] for t in self._tranches()})
        self.assertEqual(sc.tranches_a_encaisser(self.company, self.user, [autre]), {})

    def test_nombre_de_requetes_constant(self):
        """Autant de requêtes pour sept ventes que pour une."""
        from apps.installations import synthese_chantiers as sc
        self._jalon('intermediaire', 'appro')
        self._facture('materiel', 'intermediaire')

        def mesure():
            chantiers = list(Installation.objects.filter(company=self.company)
                             .select_related('client', 'devis'))
            with CaptureQueriesContext(connection) as ctx:
                servi = sc.tranches_a_encaisser(self.company, self.user, chantiers)
            return len(servi), len(ctx)
        mesure()  # caches chauds
        nb, un = mesure()
        self.assertEqual(nb, 1)
        premier = self.devis
        for _ in range(6):
            inst, self.devis = self._vente()
            self._jalon('intermediaire', 'appro', inst)
            self._facture('materiel', 'intermediaire')
        self.devis = premier
        self.assertEqual(mesure(), (7, un))

    def test_nombre_de_requetes_constant_sans_jalon(self):
        """La tranche déduite du statut ne coûte aucune requête par vente.
        Échoue sans la correction : la livraison n'était pas dans la liste."""
        from apps.installations import synthese_chantiers as sc

        def mesure():
            chantiers = list(Installation.objects.filter(company=self.company)
                             .select_related('client', 'devis'))
            with CaptureQueriesContext(connection) as ctx:
                servi = sc.tranches_a_encaisser(self.company, self.user, chantiers)
            self.assertEqual({tuple(t['cle'] for t in lot) for lot in servi.values()},
                             {('acompte', 'materiel')})
            return len(servi), len(ctx)
        mesure()  # caches chauds
        nb, un = mesure()
        self.assertEqual(nb, 1)
        for _ in range(6):
            self._vente()
        self.assertEqual(mesure(), (7, un))


class ContratLot3SyntheseTests(TestCase):
    """Lot 3 — forme des clés ajoutées au contrat (ACHT1511, ACHT1904)."""
    setUp = SyntheseChantiersTests.setUp
    _chantier = SyntheseChantiersTests._chantier
    _get = SyntheseChantiersTests._get

    def test_forme_lot3_positions_et_clients_sans_nouvelle(self):
        self._chantier(site_ville='Fès', gps_lat=Decimal('34.033100'),
                       gps_lng=Decimal('-5.000300'))
        self._chantier(site_ville='Salé')
        data = self._get('synthese')
        attendu = SYNTHESE['exemple']
        self.assertEqual(set(data), set(attendu))
        self.assertEqual(len(data['positions']), 2)
        for p in data['positions']:
            self.assertEqual(set(p), set(attendu['positions'][0]))
        self.assertEqual(set(data['clients_sans_nouvelle']),
                         set(attendu['clients_sans_nouvelle']))
        self.assertEqual(data['clients_sans_nouvelle']['seuil_jours'], 7)
        vide = self._get('synthese', _api(User.objects.create_user(
            username=f'acht1310-v-{next(_seq)}', password='x',
            company=_societe('acht1310-vide'), role_legacy='responsable')))
        self.assertEqual(vide['positions'], SYNTHESE['exemple_vide']['positions'])
        self.assertEqual(vide['clients_sans_nouvelle'],
                         SYNTHESE['exemple_vide']['clients_sans_nouvelle'])

    def test_acht1511_position_servie_ou_null(self):
        """ACHT1511 — la position du site est servie en nombres ; une moitié
        de position (latitude seule) ou aucune → ``null`` les deux."""
        avec = self._chantier(site_ville='Fès', gps_lat=Decimal('34.033100'),
                              gps_lng=Decimal('-5.000300'))
        moitie = self._chantier(gps_lat=Decimal('33.5'))
        cloture = self._chantier(statut=Installation.Statut.CLOTURE,
                                 gps_lat=Decimal('33.5'), gps_lng=Decimal('-7.6'))
        par = {p['installation_id']: p for p in self._get('synthese')['positions']}
        self.assertEqual((par[avec.pk]['latitude'], par[avec.pk]['longitude']),
                         (34.0331, -5.0003))
        self.assertEqual((par[avec.pk]['ville'], par[avec.pk]['statut']), ('Fès', 'planifie'))
        self.assertEqual((par[moitie.pk]['latitude'], par[moitie.pk]['longitude']), (None, None))
        self.assertNotIn(cloture.pk, par)

    def _equipe_absente(self, nom, du, au, motif=None, type_indispo='conge'):
        from apps.installations.models import Equipe, IndisponibiliteRessource
        equipe = Equipe.objects.create(company=self.company, nom=nom)
        membres = [User.objects.create_user(
            username=f'acht1900-{next(_seq)}', password='x', company=self.company,
            role_legacy='normal') for _ in range(2)]
        equipe.membres.set(membres)
        for m in membres:
            IndisponibiliteRessource.objects.create(
                company=self.company, technicien=m, type_indispo=type_indispo,
                date_debut=du, date_fin=au, motif=motif)
        return equipe

    def test_acht1900_equipe_absente_dite_aujourdhui_avec_motif_et_fin(self):
        """ACHT1900 — l'équipe entièrement absente est servie ``indisponible``
        avec son motif et son « jusqu'au » ; les 7 jours portent sa ligne
        (``installation_id`` ``null``) ; une autre société ne lit rien."""
        apres = self.jour + timedelta(days=2)
        karim = self._equipe_absente('Équipe Karim', self.jour, apres,
                                     motif='véhicule au garage', type_indispo='arret')
        self._equipe_absente('Équipe Youssef', apres, apres)
        data = self._get('aujourdhui')
        attendu = AUJOURDHUI['exemple']
        detail = {d['nom']: d for d in data['equipes_sorties']['detail']}
        self.assertEqual(set(detail['Équipe Karim']), set(attendu['equipes_sorties']['detail'][0]))
        self.assertEqual(
            (detail['Équipe Karim']['equipe_id'], detail['Équipe Karim']['statut'],
             detail['Équipe Karim']['motif'], detail['Équipe Karim']['jusquau']),
            (karim.pk, 'indisponible', 'véhicule au garage', apres.isoformat()))
        self.assertEqual((detail['Équipe Youssef']['statut'], detail['Équipe Youssef']['motif']),
                         ('dispo', None))
        self.assertEqual(data['equipes_sorties']['sorties'], 0)
        lignes = {j['date']: j['lignes'] for j in data['jours']}
        self.assertEqual(len(lignes), 3)
        self.assertEqual(lignes[self.jour.isoformat()], [{
            'libelle': 'Équipe Karim indisponible : véhicule au garage',
            'installation_id': None, 'equipe': 'Équipe Karim', 'a_deplacer': False,
            'jour_rang': None, 'jour_total': None}])
        self.assertEqual([x['libelle'] for x in lignes[apres.isoformat()]],
                         ['Équipe Karim indisponible : véhicule au garage',
                          'Équipe Youssef en congé'])
        ailleurs = self._get('aujourdhui', _api(User.objects.create_user(
            username=f'acht1900-v-{next(_seq)}', password='x',
            company=_societe('acht1900-autre'), role_legacy='responsable')))
        self.assertEqual(ailleurs['jours'], [])
        self.assertEqual(ailleurs['equipes_sorties']['detail'], [])

    def test_acht1900_retard_porte_la_cause_quand_l_equipe_de_pose_etait_absente(self):
        """ACHT1900 — ``retards[].cause`` = le motif de l'absence de l'équipe
        de pose à la date de fin prévue ; ``null`` pour un autre retard."""
        from apps.installations.models import Intervention
        fin = self.jour - timedelta(days=2)
        equipe = self._equipe_absente('Équipe Karim', fin, fin, motif='véhicule au garage',
                                      type_indispo='arret')
        cause = self._chantier()
        Intervention.objects.create(
            company=self.company, installation=cause, type_intervention='pose',
            date_prevue=fin, equipe_ref=equipe)
        sans = self._chantier(date_pose_prevue=self.jour - timedelta(days=5),
                              date_pose_fin_prevue=self.jour - timedelta(days=3))
        par = {r['installation_id']: r for r in self._get('synthese')['retards']}
        self.assertEqual((par[cause.pk]['jours_retard'], par[cause.pk]['cause']),
                         (2, 'véhicule au garage'))
        self.assertIsNone(par[sans.pk]['cause'])

    def test_acht1901_meteo_a_risque_pour_un_travail_electrique_des_7_jours(self):
        """ACHT1901 — un raccordement de demain sous un vent annoncé au-dessus
        du seuil est servi dans ``meteo_a_risque`` (forme du contrat) ; un
        contrôle le même jour n'y entre pas ; sans prévision, liste vide."""
        from django.core.cache import cache
        from apps.installations import weather
        from apps.installations.models import Intervention
        demain = self.jour + timedelta(days=1)
        inst = self._chantier(site_ville='Fès', gps_lat=Decimal('34.033100'),
                              gps_lng=Decimal('-5.000300'))
        for type_intervention in ('raccordement', 'controle'):
            Intervention.objects.create(
                company=self.company, installation=inst,
                type_intervention=type_intervention, date_prevue=demain)
        self.assertEqual(self._get('aujourdhui')['meteo_a_risque'], [])
        cle = weather.cle_prevision(34.03, -5.0, demain)
        cache.set(cle, {'precipitation_mm': 0.0, 'windgusts_kmh': 55.0}, 60)
        self.addCleanup(cache.delete, cle)
        risques = self._get('aujourdhui')['meteo_a_risque']
        self.assertEqual(len(risques), 1)
        self.assertEqual(set(risques[0]), set(AUJOURDHUI['exemple']['meteo_a_risque'][0]))
        self.assertEqual(
            (risques[0]['jour'], risques[0]['ville'], risques[0]['installation_id'],
             risques[0]['nature'], risques[0]['causes']),
            (demain.isoformat(), 'Fès', inst.pk, 'electricite', ['vent']))
        self.assertTrue(risques[0]['texte'].startswith('Vent fort annoncé '))

    def _technicien(self, inst):
        from apps.roles.models import Role
        tech = User.objects.create_user(
            username=f'crit-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Technicien'))
        Installation.objects.filter(pk=inst.pk).update(technicien_responsable=tech)
        return tech

    def test_acht1901_meteo_a_risque_bureau_seulement_et_pas_sur_un_travail_fini(self):
        """Critique S1 et M1 — le rôle Technicien ne reçoit aucun risque météo
        (D-CHL5-2, bureau seulement) ; un raccordement terminé n'est plus « à
        revoir »."""
        from django.core.cache import cache
        from apps.installations import weather
        from apps.installations.models import Intervention
        demain = self.jour + timedelta(days=1)
        inst = self._chantier(site_ville='Fès', gps_lat=Decimal('34.033100'),
                              gps_lng=Decimal('-5.000300'))
        iv = Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='raccordement', date_prevue=demain)
        cle = weather.cle_prevision(34.03, -5.0, demain)
        cache.set(cle, {'precipitation_mm': 0.0, 'windgusts_kmh': 55.0}, 60)
        self.addCleanup(cache.delete, cle)
        self.assertEqual(len(self._get('aujourdhui')['meteo_a_risque']), 1)
        tech = self._technicien(inst)
        self.assertEqual(self._get('aujourdhui', _api(tech))['meteo_a_risque'], [])
        Intervention.objects.filter(pk=iv.pk).update(statut='terminee')
        self.assertEqual(self._get('aujourdhui')['meteo_a_risque'], [])

    def test_pose_datee_sans_intervention_dans_les_sept_jours(self):
        """Critique S5 — une pose datée par la seule ``date_pose_prevue`` (aucune
        intervention), que le Planning et le Matériel montrent, est aussi dans
        les 7 jours d'« Aujourd'hui » et dans sa météo à risque."""
        from django.core.cache import cache
        from apps.installations import weather
        jeudi = self.jour + timedelta(days=3)
        inst = self._chantier(site_ville='Fès', gps_lat=Decimal('34.033100'),
                              gps_lng=Decimal('-5.000300'), date_pose_prevue=jeudi)
        cle = weather.cle_prevision(34.03, -5.0, jeudi)
        cache.set(cle, {'precipitation_mm': 9.0, 'windgusts_kmh': 0.0}, 60)
        self.addCleanup(cache.delete, cle)
        data = self._get('aujourdhui')
        jour = next(j for j in data['jours'] if j['date'] == jeudi.isoformat())
        ligne = next(li for li in jour['lignes'] if li['installation_id'] == inst.pk)
        self.assertEqual(set(ligne), set(AUJOURDHUI['exemple']['jours'][0]['lignes'][0]))
        self.assertEqual((ligne['jour_rang'], ligne['jour_total']), (None, None))
        self.assertEqual((ligne['equipe'], ligne['a_deplacer']), (None, False))
        self.assertTrue(ligne['libelle'].endswith(', Pose'))
        self.assertEqual([r['installation_id'] for r in data['meteo_a_risque']], [inst.pk])

    def test_acht1904_donner_des_nouvelles_retire_la_ligne(self):
        """Critique S7 — « Donner des nouvelles » enregistre le geste au journal
        du chantier : la ligne « sans nouvelle » disparaît. Jamais le rôle
        Technicien (403) ; le chantier d'une autre société : 404."""
        from apps.installations.models import InstallationActivity
        muet = self._vieux_chantier(9, date_pose_prevue=self.jour + timedelta(days=20))
        self.assertIn(muet.pk, self._sans_nouvelle())
        url = f'{BASE}{muet.pk}/nouvelle-donnee/'
        tech = self._technicien(muet)
        self.assertEqual(_api(tech).post(url).status_code, 403)
        self.assertIn(muet.pk, self._sans_nouvelle())
        r = self.api.post(url)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data, {'installation_id': muet.pk,
                                  'derniere_nouvelle': self.jour.isoformat()})
        trace = InstallationActivity.objects.get(installation=muet, field='nouvelle_client')
        self.assertEqual((trace.user_id, trace.company_id), (self.user.pk, self.company.pk))
        self.assertNotIn(muet.pk, self._sans_nouvelle())
        self.assertEqual([x for x in self._get('aujourdhui')['a_regler']
                          if x['genre'] == 'client_sans_nouvelle'], [])
        ailleurs = self._chantier(company=_societe('s7-autre'))
        self.assertEqual(self.api.post(f'{BASE}{ailleurs.pk}/nouvelle-donnee/').status_code, 404)

    def _profil(self, nom):
        from apps.roles.models import Role
        return User.objects.create_user(
            username=f'auj2-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom))

    def test_nouvelle_donnee_par_profil_avec_les_roles_semes(self):
        """AUJ-2 — « Donner des nouvelles » par profil, avec les rôles que sème
        ``init_roles`` : Directeur et les deux responsables qui portent
        ``installation_gerer`` 201 ; Technicien 403 (la fiche est au bureau) ;
        les deux profils de vente, sans ce droit, 403 ; autre société 404. Les
        gardes disaient déjà cela : ce test fige la règle (le seul test existant
        passait par un compte hérité SANS rôle fin) et tomberait si une garde
        refusait un responsable de chantier."""
        inst = self._chantier()
        ailleurs = self._chantier(company=_societe('auj2-autre'))
        attendus = (('Directeur', 201), ('Responsable', 201), ('Technicien responsable', 201),
                    ('Technicien', 403), ('Commercial', 403), ('Commercial responsable', 403))
        for nom, attendu in attendus:
            with self.subTest(role=nom):
                compte = self._profil(nom)
                self.assertEqual('installation_gerer' in compte.role.permissions,
                                 not nom.startswith('Commercial'))
                # Portée restreinte : le chantier est le sien.
                Installation.objects.filter(pk=inst.pk).update(technicien_responsable=compte)
                r = _api(compte).post(f'{BASE}{inst.pk}/nouvelle-donnee/')
                self.assertEqual(r.status_code, attendu, r.data)
                if attendu == 201:
                    r = _api(compte).post(f'{BASE}{ailleurs.pk}/nouvelle-donnee/')
                    self.assertEqual(r.status_code, 404)

    def test_equipes_sorties_total_est_le_nombre_d_equipes(self):
        """« Équipes sorties : N sur 5 » pour TROIS équipes : deux techniciens
        seuls, pas partis, gonflaient le total (``len(detail)``). Le total est
        le nombre d'équipes actives ; un technicien seul, même sorti, ne s'y
        ajoute pas, ni à ``sorties`` ; il reste dans ``detail``."""
        from apps.installations.models import Equipe, Intervention
        for nom in ('Équipe Hamza', 'Équipe Karim', 'Équipe Youssef'):
            Equipe.objects.create(company=self.company, nom=nom)
        Equipe.objects.create(company=self.company, nom='Équipe dissoute', actif=False)
        Equipe.objects.create(company=_societe('auj-eq'), nom='Équipe ailleurs')
        seuls = [Intervention.objects.create(
            company=self.company, installation=self._chantier(), type_intervention='controle',
            date_prevue=self.jour, technicien=self._profil('Technicien'), statut='prete')
            for _ in range(2)]
        bloc = self._get('aujourdhui')['equipes_sorties']
        self.assertEqual((bloc['sorties'], bloc['total'], len(bloc['detail'])), (0, 3, 5))
        Intervention.objects.filter(pk=seuls[0].pk).update(statut='en_route')
        bloc = self._get('aujourdhui')['equipes_sorties']
        self.assertEqual((bloc['sorties'], bloc['total'], len(bloc['detail'])), (0, 3, 5))

    def test_equipier_non_designe_voit_son_equipe_sortie(self):
        """L'équipe est sur site, le chef est le technicien désigné : son
        équipier la voit sortie. Échoue sans la correction : seules les
        interventions dont il est le technicien étaient lues, son équipe était
        « dispo ». L'équipe d'un autre ne lui est pas montrée."""
        from apps.installations.models import Equipe, Intervention
        chef, equipier = self._profil('Technicien'), self._profil('Technicien')
        hamza = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        hamza.membres.set([chef, equipier])
        karim = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        for equipe, tech in ((hamza, chef), (karim, self._profil('Technicien'))):
            Intervention.objects.create(
                company=self.company, installation=self._chantier(), type_intervention='pose',
                date_prevue=self.jour, equipe_ref=equipe, technicien=tech, statut='sur_site')
        bloc = self._get('aujourdhui', _api(equipier))['equipes_sorties']
        self.assertEqual([(d['equipe_id'], d['statut']) for d in bloc['detail']],
                         [(hamza.pk, 'sur_site')])
        self.assertEqual((bloc['sorties'], bloc['total']), (1, 1))

    def test_equipe_d_un_autre_dite_en_lecture_partielle_sans_nommer_le_chantier(self):
        """Lot 5, D1 — l'équipe Karim pose aujourd'hui sur un chantier que ce
        technicien ne lit pas : il lisait « Pas de chantier aujourd'hui ». Sa
        ligne est dite en ``lecture_partielle``, comme au Planning, et rien de
        la réponse ne nomme le chantier. Une équipe d'un autre vraiment libre
        est dite pareil (rien n'est révélé) ; la sienne ne l'est pas ; le
        Responsable et le Directeur lisent tout, comme avant."""
        import json

        from django.core.serializers.json import DjangoJSONEncoder

        from apps.installations.models import Equipe, Intervention
        tech = self._profil('Technicien')
        karim, omar, sienne = (
            Equipe.objects.create(company=self.company, nom=nom)
            for nom in ('Équipe Karim', 'Équipe Omar', 'Équipe Hamza'))
        sienne.membres.set([tech])
        cache = self._chantier(site_ville='Ouarzazate')

        def pose(inst, equipe, date, **champs):
            return Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=date, equipe_ref=equipe, statut='prete', **champs)
        pose(cache, karim, self.jour)
        # Demain, il épaule les deux équipes : elles lui sont donc montrées.
        for equipe in (karim, omar):
            pose(self._chantier(), equipe, self.jour + timedelta(days=1), technicien=tech)
        data = self._get('aujourdhui', _api(tech))
        detail = {d['nom']: (d['statut'], d['etat_libelle'], d['lecture_partielle'])
                  for d in data['equipes_sorties']['detail']}
        self.assertEqual(detail, {'Équipe Karim': ('dispo', None, True),
                                  'Équipe Omar': ('dispo', None, True),
                                  'Équipe Hamza': ('dispo', None, False)})
        servi = json.dumps(data, cls=DjangoJSONEncoder, ensure_ascii=False)
        self.assertNotIn(cache.reference, servi)
        self.assertNotIn('Ouarzazate', servi)
        # La même équipe, la même réponse à son Planning.
        lundi = self.jour - timedelta(days=self.jour.weekday())
        r = _api(tech).get(f'{BASE}planning-semaine/', {'debut': lundi.isoformat()})
        self.assertEqual(r.status_code, 200, r.data)
        planning = {e['nom']: e['lecture_partielle'] for e in r.data['equipes']}
        self.assertEqual({nom: planning[nom] for nom in detail},
                         {nom: d[2] for nom, d in detail.items()})
        for role in ('Responsable', 'Directeur'):
            with self.subTest(role=role):
                data = self._get('aujourdhui', _api(self._profil(role)))
                self.assertFalse(any(d['lecture_partielle']
                                     for d in data['equipes_sorties']['detail']))
                self.assertIn(cache.pk, [t['installation_id'] for t in data['sur_le_terrain']])

    def test_a_deplacer_pose_et_raccordement_de_la_meme_equipe(self):
        """Une équipe attendue le même jour en pose chez l'un et en
        raccordement chez l'autre : les deux lignes sont « à déplacer ». Échoue
        sans la correction : seules les poses étaient comptées. Un contrôle
        n'est pas un travail à déplacer."""
        from apps.installations.models import Equipe, Intervention
        demain = self.jour + timedelta(days=1)
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        types = {}
        for type_intervention in ('pose', 'raccordement', 'controle'):
            inst = self._chantier()
            types[inst.pk] = type_intervention
            Intervention.objects.create(
                company=self.company, installation=inst, date_prevue=demain,
                type_intervention=type_intervention, equipe_ref=equipe)
        jour = next(j for j in self._get('aujourdhui')['jours']
                    if j['date'] == demain.isoformat())
        self.assertEqual(
            {types[x['installation_id']]: x['a_deplacer'] for x in jour['lignes']},
            {'pose': True, 'raccordement': True, 'controle': False})

    def _a_l_heure(self, heure, minute):
        """Fige l'heure lue par Aujourd'hui (le jour reste celui du test)."""
        from datetime import datetime, time
        from unittest import mock
        return mock.patch('apps.installations.synthese_chantiers._maintenant',
                          return_value=datetime.combine(self.jour, time(heure, minute)))

    def _instant(self, heure, minute):
        from datetime import datetime, time

        from django.utils import timezone
        return timezone.make_aware(datetime.combine(self.jour, time(heure, minute)))

    def _equipe_du_jour(self, nom, *interventions):
        """Une équipe et ses interventions du jour, une par jeu de champs."""
        from apps.installations.models import Equipe, Intervention
        equipe = Equipe.objects.create(company=self.company, nom=nom)
        for champs in interventions:
            Intervention.objects.create(
                company=self.company, installation=self._chantier(), type_intervention='pose',
                date_prevue=self.jour, equipe_ref=equipe, **champs)
        return equipe

    def test_equipes_sorties_disent_le_dernier_fait_reel(self):
        """À 12:48, chaque équipe dit son DERNIER fait réel, avec son heure.
        Échoue sans la correction : une équipe rentrée ou qui a terminé était
        « dispo » (l'écran disait « pas encore en route ») et ni ``depuis`` ni
        ``etat_libelle`` n'existaient. Un départ, une arrivée ou une fin sans
        heure notée : ``depuis`` ``null``, jamais une heure prévue."""
        from datetime import time
        h = self._instant
        cas = {
            'Équipe A': ([{'statut': 'prete', 'depart_depot_le': h(8, 40)}],
                         ('en_route', '08:40', 'en route depuis 08:40')),
            'Équipe B': ([{'statut': 'sur_site', 'depart_depot_le': h(7, 30),
                           'arrivee_site_le': h(8, 12), 'fenetre_debut': time(9, 0)}],
                         ('sur_site', '08:12', 'sur site depuis 08:12')),
            'Équipe C': ([{'statut': 'sur_site', 'depart_depot_le': h(7, 30),
                           'arrivee_site_le': h(8, 0), 'retour_depot_le': h(12, 10)}],
                         ('rentre', '12:10', 'rentrée à 12:10')),
            'Équipe C, horloges décalées': ([{'statut': 'sur_site', 'depart_depot_le': h(7, 30),
                                              'arrivee_site_le': h(8, 12), 'retour_depot_le': h(2, 37)}],
                                            ('rentre', '02:37', 'rentrée à 02:37')),
            'Équipe D': ([{'statut': 'terminee', 'arrivee_site_le': h(8, 0),
                           'retour_depot_le': h(11, 45), 'fenetre_debut': time(9, 0)}],
                         ('rentre', '11:45', 'rentrée à 11:45')),
            'Équipe E': ([{'statut': 'terminee', 'arrivee_site_le': h(8, 0)}],
                         ('terminee', None, 'travail terminé')),
            'Équipe F': ([{'statut': 'en_route'}], ('en_route', None, 'en route')),
            'Équipe G': ([{'statut': 'terminee', 'arrivee_site_le': h(8, 0),
                           'retour_depot_le': h(10, 5)},
                          {'statut': 'prete', 'fenetre_debut': time(14, 0)}],
                         ('dispo', None, 'rentrée à 10:05, attendue à 14:00')),
            'Équipe H': ([{'statut': 'terminee', 'arrivee_site_le': h(8, 0),
                           'retour_depot_le': h(10, 5)},
                          {'statut': 'prete', 'depart_depot_le': h(11, 0)}],
                         ('en_route', '11:00', 'en route depuis 11:00')),
            'Équipe I': ([], ('dispo', None, None)),
        }
        for nom, (interventions, _attendu) in cas.items():
            self._equipe_du_jour(nom, *interventions)
        with self._a_l_heure(12, 48):
            data = self._get('aujourdhui')
        bloc = data['equipes_sorties']
        servi = {d['nom']: (d['statut'], d['depuis'], d['etat_libelle']) for d in bloc['detail']}
        self.assertEqual(servi, {nom: attendu for nom, (_i, attendu) in cas.items()})
        self.assertEqual((bloc['sorties'], bloc['total']), (4, len(cas)))
        for d in bloc['detail']:
            self.assertEqual(set(d), set(AUJOURDHUI['exemple']['equipes_sorties']['detail'][0]))

    def test_heure_prevue_passee_n_est_plus_servie_comme_a_venir(self):
        """« Arrivée prévue à 09:00 » servie à 12:48 sans arrivée notée. Échoue
        sans la correction : ``arrivee_prevue`` rendait toujours le début de
        fenêtre. À venir, elle est servie ; passée, ``etat_libelle`` le dit."""
        from datetime import time
        self._equipe_du_jour('Équipe Omar', {'statut': 'prete', 'fenetre_debut': time(9, 0)})
        self._equipe_du_jour('Équipe Rachid', {
            'statut': 'en_route', 'depart_depot_le': self._instant(8, 30),
            'fenetre_debut': time(9, 0)})

        def lire(heure, minute):
            with self._a_l_heure(heure, minute):
                data = self._get('aujourdhui')
            terrain = {t['equipe']: (t['arrivee_prevue'], t['etat_libelle'])
                       for t in data['sur_le_terrain']}
            # La même phrase dans « Équipes sorties » et « Sur le terrain ».
            self.assertEqual({d['nom']: d['etat_libelle'] for d in data['equipes_sorties']['detail']},
                             {nom: phrase for nom, (_heure, phrase) in terrain.items()})
            return terrain
        self.assertEqual(lire(8, 45), {
            'Équipe Omar': ('09:00', 'attendue à 09:00'),
            'Équipe Rachid': ('09:00', 'en route depuis 08:30, attendue à 09:00')})
        self.assertEqual(lire(12, 48), {
            'Équipe Omar': (None, "attendue à 09:00, pas d'arrivée notée"),
            'Équipe Rachid': (
                None, "en route depuis 08:30, attendue à 09:00, pas d'arrivée notée")})

    def test_terrain_arrivee_prevue_et_reste_a_faire_servis(self):
        """Les clés étaient ``null`` en dur : ``arrivee_prevue`` vient de la
        fenêtre promise (``fenetre_debut``), ``a_faire`` des points restants de
        la check-list. Sans source : ``null``. ``client_prevenu_a`` reste
        ``null`` : aucun envoi n'est horodaté."""
        from datetime import time

        from apps.installations.models import ChantierChecklistItem, Intervention
        avec, sans, fini = self._chantier(), self._chantier(), self._chantier()
        for inst, faits in ((avec, (True, False, False)), (fini, (True,))):
            for n, fait in enumerate(faits):
                ChantierChecklistItem.objects.create(
                    company=self.company, installation=inst, cle=f'c{n}',
                    libelle=f'Point {n}', ordre=n, fait=fait)
        for inst, debut in ((avec, time(9, 20)), (sans, None), (fini, None)):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=self.jour, statut='en_route', fenetre_debut=debut)
        with self._a_l_heure(9, 0):
            terrain = self._get('aujourdhui')['sur_le_terrain']
        par = {t['installation_id']: (t['arrivee_prevue'], t['a_faire'], t['client_prevenu_a'])
               for t in terrain}
        self.assertEqual(par, {avec.pk: ('09:20', '2 points à faire', None),
                               sans.pk: (None, None, None), fini.pk: (None, None, None)})

    def test_sept_jours_disent_le_rang_du_jour_de_pose(self):
        """Maquette « Villa Bennani, pose » puis « Villa Bennani, jour 2 » : les
        lignes disaient « Pose » chaque jour, sans rang. Le rang suit la règle
        unique ``jour_sur_total`` ; un contrôle n'en a pas ; autant de requêtes
        pour quatre chantiers que pour un."""
        from apps.installations.models import Intervention

        def deux_jours():
            inst = self._chantier(duree_pose_jours=2)
            for n, nature in ((2, 'pose'), (3, 'pose'), (4, 'controle')):
                Intervention.objects.create(
                    company=self.company, installation=inst, type_intervention=nature,
                    date_prevue=self.jour + timedelta(days=n))
            return inst
        inst = deux_jours()
        self._get('aujourdhui')  # caches chauds
        with CaptureQueriesContext(connection) as un:
            jours = self._get('aujourdhui')['jours']
        lignes = [li for j in jours for li in j['lignes']]
        self.assertEqual([(li['jour_rang'], li['jour_total']) for li in lignes],
                         [(1, 2), (2, 2), (None, None)])
        self.assertEqual([li['libelle'] for li in lignes[:2]],
                         [f'{inst.reference}, Pose', f'{inst.reference}, jour 2'])
        for _ in range(3):
            deux_jours()
        with CaptureQueriesContext(connection) as quatre:
            self._get('aujourdhui')
        self.assertEqual(len(quatre), len(un))

    def _vieux_chantier(self, jours, **kw):
        """Chantier créé il y a ``jours`` jours (``date_creation`` est posée
        à l'enregistrement : on la recule en base)."""
        from django.utils import timezone
        c = self._chantier(**kw)
        Installation.objects.filter(pk=c.pk).update(
            date_creation=timezone.now() - timedelta(days=jours))
        return c

    def _sans_nouvelle(self):
        return {x['installation_id']: x
                for x in self._get('synthese')['clients_sans_nouvelle']['chantiers']}

    def test_acht1904_client_sans_nouvelle_depuis_7_jours_dit_dans_a_regler(self):
        """ACHT1904 — un chantier sans aucune nouvelle depuis 9 jours est servi
        dans la synthèse et dans « À régler » (forme du contrat) ; un chantier
        de 6 jours ou d'aujourd'hui n'y est pas ; un chantier en retard ET
        sans nouvelle a ses deux lignes, le retard d'abord. Échoue sans la
        correction : ``_a_regler`` sautait les chantiers en retard."""
        muet = self._vieux_chantier(9, site_ville='Berrechid',
                                    date_pose_prevue=self.jour + timedelta(days=20))
        recent = self._vieux_chantier(6)
        neuf = self._chantier()
        retard = self._vieux_chantier(30, date_pose_prevue=self.jour - timedelta(days=4))
        sans = self._sans_nouvelle()
        self.assertEqual(sans[muet.pk], {
            'installation_id': muet.pk, 'jours': 9,
            'derniere_nouvelle': (self.jour - timedelta(days=9)).isoformat()})
        self.assertNotIn(recent.pk, sans)
        self.assertNotIn(neuf.pk, sans)
        self.assertEqual(sans[retard.pk]['jours'], 30)
        lignes = self._get('aujourdhui')['a_regler']
        les_miennes = [x for x in lignes if x['genre'] == 'client_sans_nouvelle']
        self.assertEqual([x['installation_id'] for x in les_miennes], [retard.pk, muet.pk])
        attendu = next(x for x in AUJOURDHUI['exemple']['a_regler']
                       if x['genre'] == 'client_sans_nouvelle')
        self.assertEqual(set(les_miennes[1]), set(attendu))
        self.assertEqual(
            (les_miennes[1]['detail'], les_miennes[1]['bouton'], les_miennes[1]['geste']),
            ('Client sans nouvelle depuis 9 jours.', 'Donner des nouvelles', 'donner_nouvelles'))
        deux_faits = AUJOURDHUI['exemple_retard_et_sans_nouvelle']
        self.assertEqual(
            [(x['genre'], x['detail'], x['geste']) for x in lignes
             if x['installation_id'] == retard.pk],
            [('retard', 'En retard de 4 jours.', deux_faits[0]['geste']),
             ('client_sans_nouvelle', 'Client sans nouvelle depuis 30 jours.',
              deux_faits[1]['geste'])])

    def _lead(self):
        from apps.crm.models import Lead
        return Lead.objects.create(company=self.company, nom=f'Lead {next(_seq)}')

    def test_client_oppose_le_fait_reste_dit_sans_geste_de_contact(self):
        """Client opposé au contact : « À régler » dit toujours le retard et
        l'absence de nouvelle, sans offrir de lui écrire ; témoin inchangé."""
        oppose, temoin = self._lead(), self._lead()
        type(oppose).objects.filter(pk=oppose.pk).update(ne_plus_contacter=True)
        passee = self.jour - timedelta(days=4)
        attendus = {
            self._vieux_chantier(30, lead=oppose, date_pose_prevue=passee).pk: [
                ('retard', 'Replanifier', 'replanifier_prevenir'),
                ('client_sans_nouvelle', None, None)],
            self._vieux_chantier(30, lead=temoin, date_pose_prevue=passee).pk: [
                ('retard', 'Replanifier et prévenir', 'replanifier_prevenir'),
                ('client_sans_nouvelle', 'Donner des nouvelles', 'donner_nouvelles')]}
        lignes = self._get('aujourdhui')['a_regler']
        for pk, attendu in attendus.items():
            self.assertEqual([(x['genre'], x['bouton'], x['geste']) for x in lignes
                              if x['installation_id'] == pk], attendu)

    def _appel_note(self, lead, jours):
        from django.utils import timezone
        from apps.crm.models import LeadActivity
        a = LeadActivity.objects.create(
            company=self.company, lead=lead, kind='appel', outcome='joint')
        LeadActivity.objects.filter(pk=a.pk).update(
            created_at=timezone.now() - timedelta(days=jours))

    def test_acht1904_huit_jours_signale_aujourd_hui_et_sur_la_carte(self):
        """ACHT1904 (Given de la tâche) — deux chantiers actifs, l'un sans
        nouvelle depuis huit jours, l'autre avec un appel noté hier :
        Aujourd'hui ET la carte signalent le premier avec son nombre de jours,
        pas le second. Bornes : six jours, rien ; sept jours révolus, signalé ;
        chantier clôturé ou annulé, rien. Échoue sans la correction : la carte
        ne portait pas ``sans_nouvelle_jours``."""
        from apps.installations.carte_chantier import cartes_de_la_page
        huit = self._vieux_chantier(8)
        lead = self._lead()
        appele = self._vieux_chantier(8, lead=lead)
        self._appel_note(lead, 1)
        six, sept = self._vieux_chantier(6), self._vieux_chantier(7)
        clos = self._vieux_chantier(20, statut=Installation.Statut.CLOTURE)
        annule = self._vieux_chantier(20, annule=True)
        self.assertEqual(
            [(x['installation_id'], x['detail']) for x in self._get('aujourdhui')['a_regler']
             if x['genre'] == 'client_sans_nouvelle'],
            [(huit.pk, 'Client sans nouvelle depuis 8 jours.'),
             (sept.pk, 'Client sans nouvelle depuis 7 jours.')])
        cartes = cartes_de_la_page(
            Installation.objects.filter(company=self.company).select_related('devis'), self.user)
        self.assertEqual({pk: c['sans_nouvelle_jours'] for pk, c in cartes.items()},
                         {huit.pk: 8, sept.pk: 7, appele.pk: None, six.pk: None,
                          clos.pk: None, annule.pk: None})

    def test_acht1904_visite_technique_recente_vaut_nouvelle(self):
        """ACHT1904 (D-CHL5-5) — une visite technique réalisée il y a deux
        jours remet le compteur à zéro ; une visite seulement prévue, annulée, ou
        celle d'il y a dix jours, non. Ce test fige la règle : il tomberait si
        ``dernieres_nouvelles`` cessait de lire ``visites.VisiteTerrain``."""
        from django.utils import timezone
        from apps.visites.models import VisiteTerrain

        def visite(jours, statut=VisiteTerrain.Statut.TERMINEE):
            lead = self._lead()
            VisiteTerrain.objects.create(
                company=self.company, lead=lead, date_prevue=self.jour, statut=statut,
                date_realisee=(timezone.now() - timedelta(days=jours)
                               if jours is not None else None))
            return self._vieux_chantier(12, lead=lead)
        recente, prevue, ancienne = visite(2), visite(None, 'brouillon'), visite(10)
        annulee = visite(2, VisiteTerrain.Statut.ANNULEE)
        sans = self._sans_nouvelle()
        self.assertNotIn(recente.pk, sans)
        self.assertEqual([sans[c.pk]['jours'] for c in (prevue, ancienne, annulee)], [12, 10, 12])

    def test_acht1904_message_appel_joint_et_passage_d_etape_valent_nouvelle(self):
        """ACHT1904 — un WhatsApp noté au CRM, un appel où le client a été
        joint et un passage d'étape remettent le compteur à zéro ; un appel
        « non joint » non ; le CRM d'une autre société n'est jamais lu."""
        from django.utils import timezone
        from apps.crm.models import Lead, LeadActivity
        from apps.installations.models import InstallationActivity

        def chantier_avec_lead():
            lead = Lead.objects.create(company=self.company, nom=f'Lead {next(_seq)}')
            return self._vieux_chantier(12, lead=lead), lead

        def noter(lead, jours, company=None, **kw):
            a = LeadActivity.objects.create(company=company or self.company, lead=lead, **kw)
            LeadActivity.objects.filter(pk=a.pk).update(
                created_at=timezone.now() - timedelta(days=jours))

        whatsapp, lead = chantier_avec_lead()
        noter(lead, 2, kind='whatsapp')
        joint, lead = chantier_avec_lead()
        noter(lead, 3, kind='appel', outcome='joint')
        non_joint, lead = chantier_avec_lead()
        noter(lead, 1, kind='appel', outcome='non_joint')
        ailleurs, lead = chantier_avec_lead()
        noter(lead, 1, company=_societe('acht1904-autre'), kind='email')
        etape = self._vieux_chantier(12)
        InstallationActivity.objects.create(
            company=self.company, installation=etape, kind='modification', field='statut')
        sans = self._sans_nouvelle()
        self.assertEqual(set(sans) & {whatsapp.pk, joint.pk, etape.pk}, set())
        self.assertEqual((sans[non_joint.pk]['jours'], sans[ailleurs.pk]['jours']), (12, 12))

    def test_acht1904_nombre_de_requetes_constant(self):
        """ACHT1904 — la dernière nouvelle se lit EN LOT : autant de requêtes
        pour treize chantiers que pour un, lead et appel noté compris."""
        from apps.installations import synthese_chantiers as sc

        def suivi():
            lead = self._lead()
            self._appel_note(lead, 9)
            self._vieux_chantier(12, lead=lead)
        suivi()

        def mesure():
            chantiers = list(Installation.objects.filter(company=self.company)
                             .select_related('devis'))
            with CaptureQueriesContext(connection) as ctx:
                muets = sc.jours_sans_nouvelle(self.company, chantiers, self.jour)
            self.assertEqual(set(muets.values()), {9})
            return len(ctx)
        un = mesure()
        for _ in range(12):
            suivi()
        self.assertEqual(mesure(), un)
        self.assertEqual(sc.SEUIL_SANS_NOUVELLE_JOURS, 7)
