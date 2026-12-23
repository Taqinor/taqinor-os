"""CALX390 — les budgets de requêtes SQL du module calepinage.

``docs/query-budgets.yml`` est le contrat de perf par endpoint, rendu
opposable par ``scripts/check_query_budgets.py`` (un endpoint
``enforced: true`` sans test de budget qui référence son URL fait rougir le
job ``stage-names``). Ce fichier est CE test pour les trois endpoints du
module :

* ``/api/django/calepinage/calepinages/`` — la liste (``layout_stale`` /
  ``layout_nb_panneaux`` lus, ligne par ligne, sur le devis lié et ses
  lignes) ;
* ``/api/django/calepinage/calepinages/<pk>/`` — le détail agrégé (lead,
  client, devis, compteurs de versions et de variantes, contexte
  géographique, droits) ;
* ``/api/django/calepinage/calepinages/<pk>/resultat/`` — le résultat servi
  (pose, électrique, simulation persistée, fraîcheur).

Patron de la maison (``apps/crm/tests_yopsb13_lead_query_budget.py``) : le
compte est mesuré à 10 puis à 25 objets et ne doit PAS bouger (O(1), pas
O(n)), puis borné par le plafond ÉCRIT dans le manifeste — lu ICI dans
``docs/query-budgets.yml``, jamais recopié, pour que le test et le contrat ne
puissent pas diverger. Un témoin prouve que la garde MORD : sans le
``prefetch_related('devis__lignes')`` du chemin de la liste, le compte grandit
avec les lignes. (Sans le seul ``select_related('devis')``, ce même prefetch
charge les devis en UNE requête : le compte ne grandit pas, il prend une
requête de plus — c'est le plafond qui le voit.)

Le compte est pris en régime PERMANENT : une première requête « à blanc »
chauffe les caches de processus (types de contenu, réglages), comme le fait
YOPSB13 — sans elle, le premier appel porterait une requête unique que le
second n'a plus, et simulerait une croissance.

Run :
    python manage.py test apps.calepinage.tests.test_calx390_budgets_requetes -v2
"""
import json
import pathlib
import re
from decimal import Decimal
from unittest import mock

from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.calepinage.models import Calepinage, CalepinageVersion
from apps.calepinage.services.variantes import creer_variante
from apps.calepinage.views.calepinages import CalepinageViewSet
from apps.ventes.models import Devis, LigneDevis
from core.test_utils import AssertQueryBudgetMixin

from .test_api_liste import BaseApiCalepinage

#: Les trois chemins, ÉCRITS tels que le manifeste les déclare (la garde
#: ``check_query_budgets.py`` cherche ces chaînes dans ce fichier).
LISTE = '/api/django/calepinage/calepinages/'
DETAIL = '/api/django/calepinage/calepinages/<pk>/'
#: Lot 4 — la file « à traiter » (8 calepinages de 8 leads à conception rangée), mesurée :
#: 152, puis 122 quand la simulation est LUE sur le stocké (lane I4, résultat servi jamais calculé).
BUDGET_FILE_A_TRAITER = 122
RESULTAT = '/api/django/calepinage/calepinages/<pk>/resultat/'

#: Un document de pose minimal (schéma v2) : deux pans posés.
LAYOUT = {
    'version': 2,
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [
        {'id': 'a', 'label': 'PAN-A',
         'geometry': {'count': 12, 'azimuthDeg': 180.0, 'tiltDeg': 15.0}},
        {'id': 'b', 'label': 'PAN-B',
         'geometry': {'count': 7, 'azimuthDeg': 90.0, 'tiltDeg': 15.0}},
    ],
}


def _manifeste():
    ici = pathlib.Path(__file__).resolve()
    for parent in ici.parents:
        candidat = parent / 'docs' / 'query-budgets.yml'
        if candidat.exists():
            return candidat.read_text(encoding='utf-8')
    raise AssertionError('docs/query-budgets.yml introuvable — le contrat de '
                         'perf par endpoint.')


def budget_du_manifeste(chemin):
    """Le plafond ÉCRIT dans le manifeste pour ``chemin`` — et ``enforced``."""
    motif = re.compile(
        r'-\s+path:\s*' + re.escape(chemin) + r'\s*\n'
        r'\s+budget:\s*(\d+)\s*\n'
        r'\s+enforced:\s*(true|false)')
    trouve = motif.search(_manifeste())
    if trouve is None:
        raise AssertionError('Aucune entrée « %s » dans docs/query-budgets.yml '
                             '(path, budget, enforced — dans cet ordre).'
                             % chemin)
    return int(trouve.group(1)), trouve.group(2) == 'true'


def _url(modele, pk):
    return modele.replace('<pk>', str(pk))


#: Lane I4 — les huit dossiers de la file « simulée » : frais (simulation qui décrit encore le
#: document), périmé (empreinte stockée d'un autre document), jamais simulé, et un toit de 60
#: modules sur un onduleur de 10 kW.
CAS_FILE_SIMULEE = ('frais', 'perime', 'jamais', 'grand', 'frais', 'sans_resultat', 'perime', 'frais')


def semer_file_simulee(test, devis):
    """Lane I4 — huit calepinages de huit leads, chacun avec un document posé, une entrée
    électrique et (sauf « jamais » / « sans_resultat ») la simulation déposée par les VRAIS
    écrivains (``calepinage_simule_reel``). Matériel et réglages : les seams des livrables,
    posés pour toute la durée de l'essai ; températures : le TMY rejoué (aucun appel PVGIS)."""
    import copy

    from apps.calepinage.selectors import resultat_servi
    from apps.calepinage.services.electrique import CLE_SIMULATION, enregistrer_fournisseur_temperatures
    from apps.crm.models import Lead

    from .acal_livrables_helpers import LAYOUT_SIMULABLE, calepinage_simule_reel, patch_materiel
    from .test_acal_empreinte_simulation import _tmy_rejoue

    test.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
    seams = patch_materiel()
    seams.start()
    test.addCleanup(seams.stop)
    simule = calepinage_simule_reel()
    grand = copy.deepcopy(LAYOUT_SIMULABLE)
    grand['zones'][0]['geometry']['count'] = 60
    calepinages = []
    for rang, cas in enumerate(CAS_FILE_SIMULEE):
        resultat = {'sans_resultat': {}, 'jamais': {'entree_electrique': simule.resultat['entree_electrique']}}.get(
            cas, copy.deepcopy(simule.resultat))
        if cas == 'perime':
            resultat[CLE_SIMULATION]['hash_entree'] = 'e' * 64
        lead = Lead.objects.create(company=test.company, nom='Simulée %d' % rang)
        calepinage = Calepinage.objects.create(
            company=test.company, lead_id=lead.pk, devis=devis(), titre='Simulée %d' % rang,
            roof_layout=copy.deepcopy(grand if cas == 'grand' else LAYOUT_SIMULABLE), resultat=resultat)
        if cas in ('frais', 'grand'):  # la simulation décrit ENCORE ce document
            resultat[CLE_SIMULATION]['hash_entree'] = resultat_servi(calepinage)['hash_entree']
            Calepinage.objects.filter(pk=calepinage.pk).update(resultat=resultat)
        calepinages.append(calepinage)
    return calepinages


class BudgetsRequetesCalepinageEnBaseTest(
        AssertQueryBudgetMixin, BaseApiCalepinage):
    """Les trois endpoints : O(1) en lignes, et sous le plafond du manifeste."""

    def setUp(self):
        super().setUp()
        from django.contrib.contenttypes.models import ContentType

        # Caches de processus chauffés AVANT toute mesure (voir l'en-tête).
        ContentType.objects.get_for_model(Calepinage)
        self._rang = 0

    # ── Fabrique ───────────────────────────────────────────────────────────
    def _devis(self):
        """Un devis de la société AVEC une ligne panneau : la péremption la
        lit, c'est donc elle qui doit être chargée d'avance par la liste."""
        self._rang += 1
        devis = Devis.objects.create(
            company=self.company, client=self.client_a, lead=self.lead,
            reference='CALX390-%04d' % self._rang, roof_layout=LAYOUT)
        LigneDevis.objects.create(
            devis=devis, designation='Panneau photovoltaïque 710 Wc',
            quantite=Decimal('19'), prix_unitaire=Decimal('1000'))
        return devis

    def _semer_liste(self, nombre):
        for _ in range(nombre):
            Calepinage.objects.create(
                company=self.company, lead_id=self.lead.pk,
                devis=self._devis(), titre='Toiture %d' % self._rang,
                roof_layout=LAYOUT, layout_hash='a' * 64)

    def _pivot(self):
        return Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, client=self.client_a,
            devis=self._devis(), titre='Pivot', roof_layout=LAYOUT,
            layout_hash='b' * 64)

    def _semer_lignes_du_pivot(self, pivot, nombre):
        """Les lignes LIÉES qu'un détail agrège : versions et variantes."""
        for _ in range(nombre):
            self._rang += 1
            CalepinageVersion.objects.create(
                company=self.company, calepinage=pivot,
                libelle='Version %d' % self._rang, roof_layout=LAYOUT,
                layout_hash='c' * 64)
            creer_variante(pivot, nom='Variante %d' % self._rang,
                           roof_layout=LAYOUT, resultat={'kwc': 8.6})

    def _compte(self, url):
        with CaptureQueriesContext(connection) as capture:
            reponse = self.api.get(url)
        self.assertEqual(reponse.status_code, 200, getattr(reponse, 'data',
                                                           None))
        return len(capture.captured_queries), reponse

    def _nombre_de_lignes(self, reponse):
        donnees = reponse.data
        return len(donnees['results'] if isinstance(donnees, dict)
                   and 'results' in donnees else donnees)

    # ── La liste ───────────────────────────────────────────────────────────
    def _croissance_liste(self):
        self._compte(LISTE)  # à blanc : régime permanent
        self._semer_liste(10)
        a_10, reponse = self._compte(LISTE)
        self.assertEqual(self._nombre_de_lignes(reponse), 10)
        self._semer_liste(15)
        a_25, reponse = self._compte(LISTE)
        self.assertEqual(self._nombre_de_lignes(reponse), 25)
        return a_10, a_25

    def test_la_liste_ne_grandit_pas_avec_les_lignes(self):
        a_10, a_25 = self._croissance_liste()
        self.assertEqual(
            a_10, a_25,
            'GET %s : %d requêtes à 10 lignes, %d à 25 — N+1. Vérifier le '
            "select_related('client', 'devis') du viewset et le "
            "prefetch_related('devis__lignes') de sa liste." % (
                LISTE, a_10, a_25))
        budget, gardee = budget_du_manifeste(LISTE)
        self.assertTrue(gardee)
        self.assertLessEqual(
            a_25, budget,
            'GET %s : %d requêtes mesurées, plafond %d dans '
            'docs/query-budgets.yml.' % (LISTE, a_25, budget))

    def test_la_liste_tient_son_plafond(self):
        budget, _gardee = budget_du_manifeste(LISTE)
        self._compte(LISTE)
        self._semer_liste(10)
        with self.assertMaxQueries(budget):
            reponse = self.api.get(LISTE)
        self.assertEqual(reponse.status_code, 200)

    def test_la_garde_mord_sans_le_prefetch_des_lignes(self):
        """Témoin : sans ``prefetch_related('devis__lignes')``, ça grandit."""
        def sans_prefetch(vue, queryset):
            return super(CalepinageViewSet, vue).filter_queryset(queryset)

        with mock.patch.object(CalepinageViewSet, 'filter_queryset',
                               sans_prefetch):
            a_10, a_25 = self._croissance_liste()
        self.assertGreater(a_25, a_10)

    # ── Le détail agrégé et le résultat servi ──────────────────────────────
    def _croissance_du_pivot(self, modele):
        pivot = self._pivot()
        url = _url(modele, pivot.pk)
        self._compte(url)  # à blanc : régime permanent
        self._semer_lignes_du_pivot(pivot, 10)
        a_10, _reponse = self._compte(url)
        self._semer_lignes_du_pivot(pivot, 15)
        a_25, reponse = self._compte(url)
        return a_10, a_25, reponse

    def test_le_detail_ne_grandit_pas_avec_versions_et_variantes(self):
        a_10, a_25, reponse = self._croissance_du_pivot(DETAIL)
        self.assertEqual(reponse.data['variantes']['total'], 25)
        self.assertEqual(reponse.data['versions']['total'], 25)
        self.assertEqual(
            a_10, a_25,
            'GET %s : %d requêtes à 10 versions/variantes, %d à 25 — N+1.'
            % (DETAIL, a_10, a_25))
        budget, gardee = budget_du_manifeste(DETAIL)
        self.assertTrue(gardee)
        self.assertLessEqual(
            a_25, budget,
            'GET %s : %d requêtes mesurées, plafond %d dans '
            'docs/query-budgets.yml.' % (DETAIL, a_25, budget))

    def test_le_resultat_ne_grandit_pas_avec_versions_et_variantes(self):
        a_10, a_25, _reponse = self._croissance_du_pivot(RESULTAT)
        self.assertEqual(
            a_10, a_25,
            'GET %s : %d requêtes à 10 versions/variantes, %d à 25 — N+1.'
            % (RESULTAT, a_10, a_25))
        budget, gardee = budget_du_manifeste(RESULTAT)
        self.assertTrue(gardee)
        self.assertLessEqual(
            a_25, budget,
            'GET %s : %d requêtes mesurées, plafond %d dans '
            'docs/query-budgets.yml.' % (RESULTAT, a_25, budget))

    def test_le_resultat_avec_une_conception_rangee_lue_une_fois(self):
        """Relecture E5 (coût des requêtes) — ``resultat/`` d'un lead qui porte une
        conception RANGÉE et un devis ENVOYÉ (bloc ``conception``, filet de péremption,
        écart du devis) : la conception courante n'est lue qu'UNE fois par requête et
        ne coûte que ses lectures propres (9 : version, filet ADEV140 = lead, catalogue,
        deux réglages ; module de la conception ; écart = devis, versions…). Mesuré le
        25/11 : 30 → 22 requêtes, contre 13 sans conception — au-delà du plafond du
        manifeste (15, mesuré sans conception) : décision laissée à l'orchestrateur
        (rapport de la lane E5-fix), budget NON relevé."""
        from django.core.cache import cache

        from apps.ventes import tasks
        from apps.ventes.selectors_conception import conception_courante as vraie

        from .test_acal_cible_lead import ranger_conception

        cache.clear()
        self.addCleanup(cache.clear)
        pivot = self._pivot()
        Devis.objects.filter(pk=pivot.devis_id).update(statut=Devis.Statut.ENVOYE)
        url = _url(RESULTAT, pivot.pk)
        with mock.patch.object(tasks.task_relancer_conception, 'apply_async'):  # jamais le courtier
            self._compte(url)  # à blanc
            sans, _reponse = self._compte(url)
            ranger_conception(lead=self.lead, nb=19, watt=710)
            self._compte(url)
            with mock.patch('apps.ventes.selectors_conception.conception_courante', wraps=vraie) as lue:
                avec, reponse = self._compte(url)
        self.assertEqual(reponse.data['conception']['production_annuelle_kwh'], round(19 * 710 * 1.6, 1))
        self.assertEqual(lue.call_count, 1)  # mutant « sans mémo de requête » : plusieurs lectures
        self.assertLessEqual(avec - sans, 9, 'GET %s : %d requêtes avec une conception rangée, %d sans.'
                             % (RESULTAT, avec, sans))

    def test_lot42_le_refus_de_la_conception_est_servi_sans_requete_de_plus(self):
        """Lot 42 (R42-1) — ``resultat/`` porte l'état PERSISTANT du refus de la conception courante
        (``conception_refusee`` = ``{champ, motif}``, ``null`` quand elle est complète), relu à chaque
        ouverture de page — plus seulement dans le résultat du job « Simuler ». Il se lit sur la version
        que la requête a déjà lue : autant de lectures de la conception, autant de requêtes."""
        from django.core.cache import cache

        from apps.calepinage.tasks import MOTIF_RELANCE_REFUSEE
        from apps.ventes import tasks
        from apps.ventes.selectors_conception import conception_courante as vraie

        from .test_acal_cible_lead import ranger_conception

        cache.clear()
        self.addCleanup(cache.clear)
        pivot = self._pivot()
        url = _url(RESULTAT, pivot.pk)
        with mock.patch.object(tasks.task_relancer_conception, 'apply_async'):  # jamais le courtier
            ranger_conception(lead=self.lead, nb=19, watt=710)
            self._compte(url)  # à blanc
            complete, reponse = self._compte(url)
            self.assertIn('conception_refusee', reponse.data)
            self.assertIsNone(reponse.data['conception_refusee'])
            ranger_conception(lead=self.lead, etat='refus', refus={
                'code': 'refus_moteur', 'champ': 'panneau_produit_id', 'message': 'Couple incompatible.'})
            self._compte(url)
            with mock.patch('apps.ventes.selectors_conception.conception_courante', wraps=vraie) as lue:
                refusee, reponse = self._compte(url)
        self.assertEqual(reponse.data['conception_refusee'], {
            'champ': 'panneau_produit_id', 'motif': MOTIF_RELANCE_REFUSEE % 'Couple incompatible.'})
        self.assertIsNone(reponse.data['conception'])
        self.assertEqual(lue.call_count, 1)
        self.assertLessEqual(refusee, complete, 'GET %s : %d requêtes avec une conception refusée, %d complète.'
                             % (RESULTAT, refusee, complete))
        contrat = pathlib.Path(__file__).resolve().parents[1] / 'contract_samples' / 'calepinage_resultat.json'
        exemple = json.loads(contrat.read_text(encoding='utf-8'))['lot42_conception_refusee']
        self.assertEqual(set(exemple['conception_refusee']), set(reponse.data['conception_refusee']))

    def test_detail_et_resultat_tiennent_leur_plafond(self):
        pivot = self._pivot()
        self._semer_lignes_du_pivot(pivot, 10)
        for modele in (DETAIL, RESULTAT):
            with self.subTest(endpoint=modele):
                url = _url(modele, pivot.pk)
                self._compte(url)  # à blanc
                budget, _gardee = budget_du_manifeste(modele)
                with self.assertMaxQueries(budget):
                    reponse = self.api.get(url)
                self.assertEqual(reponse.status_code, 200)

    def test_la_file_a_traiter_ne_calcule_rien_du_moteur(self):
        """Lot 4 (CI rouge du 25/11, api-fuzz : « Read timed out » sur ``a-traiter/?limite=19``) —
        LISTER ne calcule rien du moteur : ni empreinte des entrées (péremption ADEV140), ni
        relance en file, ni repli sur le devis reçu du lead. Mesuré avant le correctif, 8
        calepinages de 8 leads à conception rangée : 203 requêtes et 5 relances en file."""
        from django.core.cache import cache

        from apps.crm.models import Lead
        from apps.ventes import selectors_conception, tasks

        from .test_acal_cible_lead import ranger_conception

        cache.clear()
        self.addCleanup(cache.clear)
        for rang in range(8):
            lead = Lead.objects.create(company=self.company, nom='File %d' % rang)
            ranger_conception(lead=lead, nb=19, watt=710)
            Calepinage.objects.create(company=self.company, lead_id=lead.pk, devis=self._devis(),
                                      titre='File %d' % rang, roof_layout=LAYOUT, layout_hash='d' * 64)
        url = '/api/django/calepinage/calepinages/a-traiter/?limite=19'
        with mock.patch.object(tasks.task_relancer_conception, 'apply_async') as file, \
                mock.patch.object(selectors_conception, '_empreinte_des_entrees',
                                  wraps=selectors_conception._empreinte_des_entrees) as empreinte:
            self._compte(url)  # à blanc
            requetes, _reponse = self._compte(url)
        self.assertEqual((file.call_count, empreinte.call_count), (0, 0))  # mutant « péremption lue » : rouge
        self.assertLessEqual(requetes, BUDGET_FILE_A_TRAITER, 'GET a-traiter/ : %d requêtes' % requetes)

    def test_la_file_a_traiter_ne_sert_pas_le_resultat_entier(self):
        """Lane I4 — la file LIT la simulation stockée (empreinte déposée contre celle
        d'aujourd'hui, P50 stocké) : le résultat servi entier n'est jamais calculé."""
        from apps.calepinage.services import simulation

        semer_file_simulee(self, self._devis)
        interdit = AssertionError('la file a calculé le résultat servi entier')
        url = '/api/django/calepinage/calepinages/a-traiter/?limite=19'
        with mock.patch('apps.calepinage.selectors.resultat_servi', side_effect=interdit), \
                mock.patch('apps.calepinage.services.electrique.resultat_calepinage', side_effect=interdit), \
                mock.patch('apps.calepinage.services.electrique._simulation_servie', side_effect=interdit), \
                mock.patch.object(simulation, 'empreinte_simulation',
                                  wraps=simulation.empreinte_simulation) as empreinte:
            _requetes, reponse = self._compte(url)
        self.assertGreater(empreinte.call_count, 0)  # la fraîcheur a bien été jugée
        self.assertIn(['simulation_perimee'], [ligne['signaux'] for ligne in reponse.data['lignes']])

    def test_la_file_a_traiter_garde_les_signaux_du_resultat_servi(self):
        """Lane I4 — pour chaque dossier de la file simulée, les signaux coûteux lus sur le
        stocké sont CEUX que donnait le résultat servi entier, et la réponse est identique."""
        from apps.calepinage import selectors
        from apps.calepinage.services import assistant

        def avant(calepinage):
            servi = selectors.resultat_servi(calepinage) or {}
            return assistant._bloc_production(servi)[3] + assistant._bloc_electrique(calepinage)[1]

        semer_file_simulee(self, self._devis)
        vus = set()
        for calepinage in Calepinage.objects.filter(company=self.company, titre__startswith='Simulée'):
            servi = selectors.resultat_servi(calepinage)
            with self.subTest(calepinage=calepinage.titre):
                self.assertEqual(assistant._simulation_stockee(calepinage),
                                 {cle: servi[cle] for cle in ('simule', 'simulation_perimee')})
                self.assertEqual(sorted(assistant._signaux_couteux(calepinage)[0]), sorted(avant(calepinage)))
            vus.add((servi['simule'], servi['simulation_perimee']))
        self.assertEqual(vus, {(True, False), (False, True), (False, False)})  # frais, périmé, jamais
        url = '/api/django/calepinage/calepinages/a-traiter/?limite=19'
        apres = self.api.get(url).data
        with mock.patch.object(assistant, '_signaux_couteux', side_effect=lambda c: (avant(c), True)):
            self.assertEqual(self.api.get(url).data, apres)

    # ── Lane I4 — la file ne touche jamais le réseau (PVGIS TMY) ─────────────
    def _fournir_tmy(self, transport):
        """Branche le VRAI ``temperatures_tmy`` sur un client au transport injecté et au cache
        de processus PRIVÉ (un « worker ») ; le fournisseur précédent est rendu en fin d'essai."""
        import functools

        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures
        from apps.calepinage.services.temperatures_tmy import temperatures_tmy

        from .test_pvgis_serie import client

        precedent = enregistrer_fournisseur_temperatures(
            functools.partial(temperatures_tmy, client=client(transport)))
        self.addCleanup(enregistrer_fournisseur_temperatures, precedent)

    def _file_au_verdict_espionne(self, vus):
        """La file, le verdict électrique RÉEL calculé (et noté dans ``vus``) mais son signal
        forcé à « bloquant » : ce qui en sort dit si la file l'a tenu pour jugé."""
        from apps.calepinage.services import assistant

        vrai = assistant._bloc_electrique

        def espion(calepinage, variante=None):
            vus[calepinage.pk] = vrai(calepinage, variante)[0]
            return vus[calepinage.pk], ['bloquant_electrique']

        with mock.patch.object(assistant, '_bloc_electrique', side_effect=espion):
            _requetes, reponse = self._compte('/api/django/calepinage/calepinages/a-traiter/?limite=19')
        return reponse.data['lignes']

    def test_la_file_a_traiter_ne_touche_jamais_le_reseau(self):
        """(a) + (c) : année type absente du cache ⇒ aucune requête, ligne NON évaluée, aucun
        signal électrique, le signal de simulation (stocké) reste ; (d) hors de la file, le
        même manque interroge PVGIS comme aujourd'hui."""
        from django.core.cache import cache

        from .test_pvgis_serie import TransportEnregistre

        cache.clear()  # aucun point dans le cache PARTAGÉ (système)
        self.addCleanup(cache.clear)
        semer_file_simulee(self, self._devis)
        transport = TransportEnregistre(erreur=OSError('la file a appelé PVGIS'))
        self._fournir_tmy(transport)
        vus = {}
        with mock.patch('socket.getaddrinfo', side_effect=AssertionError('la file a touché le réseau')):
            lignes = self._file_au_verdict_espionne(vus)
        self.assertEqual(transport.appels, [])
        self.assertEqual(len(vus), 5)  # le verdict a été calculé pour les COUTEUX_MAX premiers…
        self.assertTrue(lignes)
        self.assertEqual([ligne['evalue'] for ligne in lignes], [False] * len(lignes))  # …mais pas jugé
        self.assertFalse([ligne for ligne in lignes if 'bloquant_electrique' in ligne['signaux']])
        self.assertIn(['simulation_perimee'], [ligne['signaux'] for ligne in lignes])
        _requetes, _reponse = self._compte(_url(RESULTAT, next(iter(vus))))
        self.assertTrue(transport.appels)  # (d) : le détail interroge PVGIS sur un manque

    def test_la_file_a_traiter_juge_sur_une_annee_type_en_cache(self):
        """(b) : l'année type EN CACHE est servie dans la file — la ligne est évaluée et son
        verdict électrique est celui calculé hors de la file. Deux « workers » : le point est
        demandé par l'un (cache de processus A) et la file tourne sur l'autre (cache B) — seul
        le cache PARTAGÉ (système) les relie."""
        from django.core.cache import cache

        from apps.calepinage.services import assistant

        from .test_pvgis_serie import TransportEnregistre, charger

        cache.clear()
        self.addCleanup(cache.clear)
        semer_file_simulee(self, self._devis)
        rejoue = TransportEnregistre(charger('tmy_casablanca.json'))
        self._fournir_tmy(rejoue)
        premiers = Calepinage.objects.filter(company=self.company).order_by('-updated_at', '-id')[:5]
        attendus = {calepinage.pk: assistant._bloc_electrique(calepinage)[0] for calepinage in premiers}
        self.assertEqual(len(rejoue.appels), 1)  # hors de la file : PVGIS (rejoué), mis en cache
        refus = TransportEnregistre(erreur=OSError('la file a appelé PVGIS'))
        self._fournir_tmy(refus)
        vus = {}
        lignes = self._file_au_verdict_espionne(vus)
        self.assertEqual((refus.appels, vus), ([], attendus))
        evaluees = [ligne for ligne in lignes if ligne['evalue']]
        self.assertEqual(sorted(ligne['calepinage'] for ligne in evaluees), sorted(attendus))
        self.assertTrue(all('bloquant_electrique' in ligne['signaux'] for ligne in evaluees))


# ── Lot 25 — une lecture SQL (et un décodage du ``resultat``) par calepinage et par lecture ──
def _lignes_chargees(capture):
    """Les chargements d'une LIGNE de calepinage (colonne ``resultat`` lue, donc décodée)
    parmi les requêtes capturées — une variante ``select_related('calepinage')`` comprise."""
    return sum(1 for requete in capture.captured_queries
               if '"calepinage_calepinage"."resultat"' in requete['sql'].split(' FROM ')[0])


#: Lot 73 (E2) — la colonne ``resultat`` ENTIÈRE dans le SELECT (pas une clé extraite par
#: ``->`` / ``->>`` / ``#>`` : celles-là ne transfèrent que la clé).
_RESULTAT_ENTIER = re.compile(r'"calepinage_calepinage"\."resultat"(?!\s*(?:->|#>))')


def _resultat_entier_charge(capture):
    """Les requêtes capturées qui transfèrent (et font décoder) le ``resultat`` ENTIER d'un calepinage."""
    return sum(1 for requete in capture.captured_queries
               if _RESULTAT_ENTIER.search(requete['sql'].split(' FROM ')[0]))


def _lire_liste(test):
    """``(lignes servies, capture)`` d'un ``GET`` de la liste des calepinages."""
    with CaptureQueriesContext(connection) as capture:
        reponse = test.api.get(LISTE)
    test.assertEqual(reponse.status_code, 200, getattr(reponse, 'data', None))
    donnees = reponse.data
    lignes = donnees['results'] if isinstance(donnees, dict) and 'results' in donnees else donnees
    return sorted((dict(ligne) for ligne in lignes), key=lambda ligne: ligne['id']), capture


def _valeurs(calepinage):
    return {champ.attname: getattr(calepinage, champ.attname) for champ in Calepinage._meta.concrete_fields}


def _sans_memoire():
    """Le mutant « sans mémo » : chaque lecture repart de la base, comme avant le lot 25."""
    return mock.patch('apps.calepinage.selectors._memoire', return_value=None)


def _catalogue_composable(company, etiquette):
    """Un catalogue que la composition RÉELLE classe (``ventes.domain.catalogue.classer_produit``) : un panneau 710 W,
    un onduleur réseau monophasé 8 kW et un triphasé 10 kW, prix de vente, stock et fiche : ``{rôle: pk}``."""
    from apps.stock.models import FicheTechnique, Produit

    onduleur = dict(type_fiche='onduleur', ond_n_mppt=2, ond_mppt_v_min=Decimal('125'), ond_bat_aucune=True,
                    ond_mppt_v_max=Decimal('800'), ond_v_max_abs=Decimal('1000'), ond_v_demarrage_v=Decimal('125'),
                    ond_rendement_euro_pct=Decimal('97'), ond_i_max_mppt_a=Decimal('25'),
                    ond_isc_max_mppt_a=Decimal('32'))
    produits = {}
    for role, nom, fiche in (
            ('module', 'Panneau Canadien Solar 710W', dict(
                type_fiche='module', noct_c=Decimal('45'), temp_coeff_voc_pct_c=Decimal('-0.27'),
                pmax_wc=Decimal('710'),
                temp_coeff_pmax_pct_c=Decimal('-0.35'), voc_v=Decimal('48.3'), vmp_v=Decimal('40.4'),
                isc_a=Decimal('18.59'), imp_a=Decimal('17.59'))),
            ('onduleur', 'Onduleur réseau 8kW Monophasé', dict(onduleur, ond_phases=1, ond_ac_kw=Decimal('8'))),
            ('tri', 'Onduleur réseau 10kW Triphasé', dict(onduleur, ond_phases=3, ond_ac_kw=Decimal('10')))):
        produit = Produit.objects.create(
            company=company, nom='%s %s' % (nom, etiquette), sku='C69-%s-%s' % (role, etiquette),
            prix_achat=Decimal('1'), prix_vente=Decimal('12000'), quantite_stock=100)
        FicheTechnique.objects.create(company=company, produit=produit, **fiche)
        produits[role] = produit.pk
    return produits


class LignesLuesUneFoisTest(AssertQueryBudgetMixin, BaseApiCalepinage):
    """Lot 25 — ``selectors.lignes_lues_une_fois`` : dans une lecture, la ligne d'un calepinage
    n'est chargée (et son ``resultat`` décodé) qu'UNE fois ; rien ne survit au bloc, la société
    est dans chaque clé, un enregistrement vide la mémoire. Appelants de production :
    ``apps/ventes/horaire/productible_pose.py:150`` et ``apps/ventes/domain/pompage_pose.py:72``
    (``productible_pose_servi``), ``services/assistant.py:246`` (``resultat_servi``)."""

    _devis = BudgetsRequetesCalepinageEnBaseTest._devis
    _pivot = BudgetsRequetesCalepinageEnBaseTest._pivot

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from apps.ventes import tasks

        self._rang = 0
        cache.clear()
        self.addCleanup(cache.clear)
        relance = mock.patch.object(tasks.task_relancer_conception, 'apply_async')  # jamais le courtier
        relance.start()
        self.addCleanup(relance.stop)

    def _productible(self, devis_id):
        from apps.calepinage.selectors_devis import productible_pose_servi
        from apps.ventes.coherence.registre import TOLERANCES

        return productible_pose_servi(devis_id, self.company,
                                      tolerance_kwc_ratio=TOLERANCES['kwc_calepinage_ratio'])

    def _lectures(self, devis_id, nombre):
        """``nombre`` lectures du productible posé dans UNE lecture englobante (la page qui
        sert plusieurs devis) : ``(chargements de ligne, rendus)``."""
        from apps.calepinage.selectors import lignes_lues_une_fois

        with CaptureQueriesContext(connection) as capture, lignes_lues_une_fois():
            rendus = [self._productible(devis_id) for _ in range(nombre)]
        return _lignes_chargees(capture), rendus

    def test_a_une_seule_requete_pour_n_lectures_du_meme_calepinage(self):
        from apps.calepinage.selectors import calepinage_detail, calepinage_du_devis, lignes_lues_une_fois

        pivot = self._pivot()
        with lignes_lues_une_fois():
            with self.assertNumQueries(1):
                self.assertEqual(calepinage_du_devis(pivot.devis_id, self.company).pk, pivot.pk)
            with self.assertNumQueries(0):  # constant : ni la recherche ni la ligne relues
                for _ in range(5):
                    self.assertEqual(calepinage_du_devis(pivot.devis_id, self.company).pk, pivot.pk)
                    self.assertEqual(calepinage_detail(pivot.pk, self.company).pk, pivot.pk)
        # Le chemin de production : N lectures du productible posé, même nombre de lignes chargées.
        une, _rendus = self._lectures(pivot.devis_id, 1)
        trois, _rendus = self._lectures(pivot.devis_id, 3)
        self.assertEqual(trois, une)
        with _sans_memoire():  # mutant : la ligne relue à CHAQUE lecture
            self.assertGreaterEqual(self._lectures(pivot.devis_id, 3)[0], 3 * une)

    def test_a2_la_liste_simulee_ne_grandit_pas_avec_les_lignes(self):
        """Lot 73 (E1) — la LISTE des calepinages dont la simulation est rangée (le jugement
        « à jour » du lot 69 par ligne) : même nombre de requêtes à 8 et à 16 lignes, le
        ``resultat`` jamais rechargé ligne par ligne, aucun champ lourd servi, et les valeurs
        de la carte identiques sans le préchargement (témoin : sans lui, le compte grandit)."""
        from apps.calepinage.services import lecture_liste

        def lire():
            with CaptureQueriesContext(connection) as capture:
                reponse = self.api.get(LISTE)
            self.assertEqual(reponse.status_code, 200, getattr(reponse, 'data', None))
            donnees = reponse.data
            lignes = donnees['results'] if isinstance(donnees, dict) and 'results' in donnees else donnees
            return [dict(ligne) for ligne in lignes], capture

        semer_file_simulee(self, self._devis)
        lire()  # à blanc : caches de processus
        lignes_8, capture_8 = lire()
        semer_file_simulee(self, self._devis)
        lignes_16, capture_16 = lire()
        self.assertEqual((len(lignes_8), len(lignes_16)), (8, 16))
        natures = {ligne['production_nature'] for ligne in lignes_16}
        self.assertTrue({'simulation', 'simulation_perimee'} <= natures, natures)
        for ligne in lignes_16:
            self.assertFalse({'resultat', 'roof_layout', 'custom_data'} & set(ligne), sorted(ligne))
        self.assertEqual(_lignes_chargees(capture_16), _lignes_chargees(capture_8))
        self.assertEqual(len(capture_16.captured_queries), len(capture_8.captured_queries))
        with mock.patch.object(lecture_liste, 'precharger_la_page'):  # mutant : rien de préchargé
            sans, capture_sans = lire()
        self.assertEqual(sorted(sans, key=lambda x: x['id']), sorted(lignes_16, key=lambda x: x['id']))
        self.assertGreater(len(capture_sans.captured_queries), len(capture_16.captured_queries))

    def test_a3_le_jugement_ne_lit_que_les_cles_du_resultat_qu_il_juge(self):
        """Lot 73 (E2) — le jugement « simulation à jour » de la liste ne transfère plus le
        ``resultat`` ENTIER (série horaire) des lignes jugées : seules les clés qu'il lit
        (``lecture_liste._cles_lues_par_le_jugement``) sont extraites en SQL. Le verdict de chaque
        ligne est STRICTEMENT celui de la lecture d'avant (``resultat`` entier, sans préchargement)
        sur une ligne à jour, puis périmée par le matériel, puis par les réglages."""
        import contextlib
        import copy

        from apps.calepinage.services import lecture_liste

        from .acal_livrables_helpers import MATERIEL, _reglages_du_cas

        calepinages = semer_file_simulee(self, self._devis)
        frais = sorted(c.pk for c, cas in zip(calepinages, CAS_FILE_SIMULEE) if cas == 'frais')
        _lire_liste(self)  # à blanc : caches de processus
        materiel = copy.deepcopy(MATERIEL)
        materiel['designations'] = {**materiel['designations'], 'module': 'Module changé (témoin lot 73)'}

        def reglages_changes(calepinage):
            reglages = _reglages_du_cas(calepinage)
            reglages['simulation'] = {**reglages['simulation'],
                                      'temoin_lot73': {'valeur': 1, 'source': 'essai', 'reference': ''}}
            return reglages

        cas = {
            'a_jour': ((), lecture_liste.NATURE_SIMULATION),
            'materiel': ((mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                                     return_value=materiel),), lecture_liste.NATURE_SIMULATION_PERIMEE),
            'reglages': ((mock.patch('apps.calepinage.services.electrique.parametres_societe',
                                     side_effect=reglages_changes),), lecture_liste.NATURE_SIMULATION_PERIMEE),
        }
        for nom, (seams, nature) in cas.items():
            with contextlib.ExitStack() as pile:
                for seam in seams:
                    pile.enter_context(seam)
                nouvelles, capture = _lire_liste(self)
                with mock.patch.object(lecture_liste, 'precharger_la_page'):  # la lecture d'avant
                    anciennes, capture_ancienne = _lire_liste(self)
            self.assertEqual(nouvelles, anciennes, nom)
            servies = {ligne['id']: ligne for ligne in nouvelles}
            self.assertEqual({servies[pk]['production_nature'] for pk in frais}, {nature}, nom)
            self.assertEqual(_resultat_entier_charge(capture), 0, nom)
            self.assertGreater(_resultat_entier_charge(capture_ancienne), 0, nom)  # témoin : l'entier, à la ligne

    def test_a4_la_ligne_perimee_par_la_pose_n_est_pas_prechargee(self):
        """Lot 73 (E2) — une ligne déjà périmée par sa POSE (empreinte de pose rangée qui n'est plus
        celle du document) n'est jamais jugée : le préchargement ne lit pas son ``resultat``, et
        sa carte reste « simulation périmée ». Les autres lignes fraîches restent préchargées."""
        from apps.calepinage.selectors import page_de_liste
        from apps.calepinage.services import lecture_liste
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE

        calepinages = semer_file_simulee(self, self._devis)
        frais = sorted(c.pk for c, cas in zip(calepinages, CAS_FILE_SIMULEE) if cas == 'frais')
        posee_ailleurs = frais[-1]
        ligne = Calepinage.objects.get(pk=posee_ailleurs)
        resultat = dict(ligne.resultat, **{CLE_EMPREINTE_POSE: 'f' * 64})
        Calepinage.objects.filter(pk=posee_ailleurs).update(resultat=resultat)
        with page_de_liste():
            lignes = {ligne.pk: ligne for ligne in lecture_liste.annoter(
                Calepinage.objects.filter(company=self.company, pk__in=frais)).defer('resultat')}
            lecture_liste.precharger_la_page(list(lignes.values()), self.company)
            prechargees = {pk for pk, ligne in lignes.items()
                           if hasattr(ligne, lecture_liste._ATTR_RESULTAT_JUGE)}
            self.assertEqual(prechargees, set(frais) - {posee_ailleurs})
            self.assertEqual(lecture_liste.production_servie(lignes[posee_ailleurs]),
                             (None, lecture_liste.NATURE_SIMULATION_PERIMEE))
            self.assertIn('resultat', lignes[posee_ailleurs].get_deferred_fields())  # jamais chargé
            for pk in prechargees:
                self.assertEqual(lecture_liste.production_servie(lignes[pk])[1], lecture_liste.NATURE_SIMULATION)

    #: Lot 69 (liste des calepinages) — requêtes AJOUTÉES par ligne jugée quand le matériel est RÉEL.
    #: Compte par lecture du chemin ``_simulation_a_jour`` -> ``electrique._entrees_de_simulation`` ->
    #: ``resoudre_materiel`` pour une ligne dont l'entrée DÉSIGNE module et onduleur (``_semer_reelles``) ;
    #: ``ROLES_MATERIEL`` compte aussi l'OPTIMISEUR, que la fixture ne désigne pas : une fois par ligne,
    #: ``materiel_retenu`` -> ``materiel_de_la_conception`` -> ``devis_retenu._lire_conception`` ->
    #: ``conception_ou_calcul(company, lead_id)`` : hors mémo de page (un lead par ligne), 1 requête sur
    #: ``ventes_conceptionlead`` (``conception_courante``, ``.first()``) ; sans version rangée la conception
    #: est ``None`` : ni ``option_que_le_devis_porte`` ni ``_produit_actif`` ne sont atteints, et
    #: ``onduleur_du_devis`` rend ``None`` sans requête (onduleur désigné). Le reste ne coûte rien par ligne :
    #: ``get_produit_scoped`` et ``specs_for_produit`` passent par ``produits_de_page`` (mémo de page), les
    #: autres lectures portent sur le document ou un produit déjà lu. Soit 1 requête par ligne ajoutée
    #: (``ventes_conceptionlead``, jamais ``stock_*``), + 1 de marge (un compte exact casserait au moindre
    #: ajout légitime) : le RESTE DE LENTEUR est cette lecture du lead par ligne (voir le rapport du lot).
    #: Le mutant « sans mémo » ajoute 4 requêtes ``stock_*`` par ligne : ``test_a9`` le prouve.
    _REQUETES_PAR_LIGNE_MATERIEL_REEL = 2

    def _produits_reels(self, company, etiquette, nom_onduleur='onduleur'):
        """Un module et un onduleur RÉELS (produit + fiche technique) de ``company`` : ``{rôle: pk}``.
        ``nom_onduleur`` : « onduleur réseau » le fait entrer au vivier de la composition (``classer_produit``)."""
        from apps.stock.models import FicheTechnique, Produit

        produits = {}
        for role, champs in (('module', {'vmp_v': 41.4, 'voc_v': 49.3, 'isc_a': 18.59, 'imp_a': 17.59,
                                         'pmax_wc': 710.0}),
                             ('onduleur', {'ond_n_mppt': 2, 'ond_mppt_v_min': 160.0, 'ond_mppt_v_max': 950.0,
                                           'ond_v_max_abs': 1100.0, 'ond_i_max_mppt_a': 26.0,
                                           'ond_ac_kw': 10.0, 'ond_phases': 3})):
            produit = Produit.objects.create(
                company=company, sku='LOT69-%s-%s' % (role, etiquette),
                nom='Témoin lot 69 %s %s' % (nom_onduleur if role == 'onduleur' else role, etiquette),
                prix_achat=Decimal('999'), prix_vente=Decimal('1500'), quantite_stock=1)
            FicheTechnique.objects.create(company=company, produit=produit, type_fiche=role, **champs)
            produits[role] = produit.pk
        return produits

    def _semer_reelles(self, produits, nombre, etiquette):
        """``nombre`` calepinages simulés (un lead chacun) qui désignent tous le MÊME module et le MÊME onduleur."""
        import copy

        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.crm.models import Lead

        from .acal_livrables_helpers import LAYOUT_SIMULABLE, calepinage_simule_reel

        simule = calepinage_simule_reel()
        for rang in range(nombre):
            resultat = copy.deepcopy(simule.resultat)
            resultat[CLE_ENTREE] = {**resultat[CLE_ENTREE], 'module_produit': produits['module'],
                                    'onduleur_produit': produits['onduleur']}
            lead = Lead.objects.create(company=self.company, nom='Réelle %s-%d' % (etiquette, rang))
            Calepinage.objects.create(
                company=self.company, lead_id=lead.pk, devis=self._devis(), titre='Réelle %d' % rang,
                roof_layout=copy.deepcopy(LAYOUT_SIMULABLE), resultat=resultat)

    @staticmethod
    def _requetes_du_catalogue(capture):
        """Les requêtes capturées qui lisent un produit ou sa fiche technique."""
        return sum(1 for requete in capture.captured_queries
                   if '"stock_produit"' in requete['sql'] or '"stock_fichetechnique"' in requete['sql'])

    def test_a5_liste_jugee_sur_materiel_reel_croissance_bornee(self):
        """Lot 73 (E2) — témoin SANS ``patch_materiel`` : le jugement « à jour » lit le VRAI
        matériel du catalogue (produits et fiches en base). À 8 puis 16 lignes jugées, le
        ``resultat`` entier n'est jamais transféré et la croissance du nombre de requêtes reste
        bornée par ``_REQUETES_PAR_LIGNE_MATERIEL_REEL`` par ligne ajoutée (voir sa note)."""
        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures

        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        produits = self._produits_reels(self.company, 'a5')
        self._semer_reelles(produits, 8, 'a5-8')
        _lire_liste(self)  # à blanc : caches de processus
        lignes_8, capture_8 = _lire_liste(self)
        self._semer_reelles(produits, 8, 'a5-16')
        lignes_16, capture_16 = _lire_liste(self)
        self.assertEqual((len(lignes_8), len(lignes_16)), (8, 16))
        self.assertTrue(self._requetes_du_catalogue(capture_16),
                        'le jugement doit lire le catalogue réel (sinon le témoin ne mesure rien)')
        self.assertEqual((_resultat_entier_charge(capture_8), _resultat_entier_charge(capture_16)), (0, 0))
        croissance = len(capture_16.captured_queries) - len(capture_8.captured_queries)
        self.assertLessEqual(croissance, 8 * self._REQUETES_PAR_LIGNE_MATERIEL_REEL,
                             '%d requêtes de plus pour 8 lignes' % croissance)

    def test_a9_le_catalogue_est_lu_une_fois_par_page_pas_une_fois_par_ligne(self):
        """Lot 69 — 8 puis 16 lignes qui partagent le MÊME module et le MÊME onduleur : le nombre de
        requêtes sur le catalogue (tables ``stock_produit`` et ``stock_fichetechnique`` seules : la lecture
        de la conception du lead par ligne, sur ``ventes_conceptionlead``, ne compte pas ici) est ÉGAL
        (celui de la page, pas des lignes) ; mutant « sans mémo de page » : il grandit avec les lignes."""
        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures

        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        produits = self._produits_reels(self.company, 'a9')
        self._semer_reelles(produits, 8, 'a9-8')
        _lire_liste(self)  # à blanc : caches de processus
        lignes_8, capture_8 = _lire_liste(self)
        self._semer_reelles(produits, 8, 'a9-16')
        lignes_16, capture_16 = _lire_liste(self)
        self.assertEqual((len(lignes_8), len(lignes_16)), (8, 16))
        catalogue_8, catalogue_16 = self._requetes_du_catalogue(capture_8), self._requetes_du_catalogue(capture_16)
        self.assertGreater(catalogue_8, 0, 'le jugement doit lire le catalogue réel')
        self.assertEqual(catalogue_16, catalogue_8)
        self.assertLessEqual(catalogue_16, 8)  # module + onduleur : produit et fiche (2 requêtes chacun au plus)
        with mock.patch('apps.calepinage.selectors.lu_pour_la_page', side_effect=lambda cle, lire: lire()):
            _lignes, capture_sans = _lire_liste(self)  # mutant : lu à chaque ligne
        self.assertGreater(self._requetes_du_catalogue(capture_sans), catalogue_16)

    def test_a10_le_memo_de_page_ne_traverse_pas_deux_societes(self):
        """Lot 69 — la société est dans chaque clé : le produit et la fiche lus pour une société ne
        sont jamais servis à une autre, dans le même bloc de page ; rien ne survit au bloc."""
        from apps.calepinage.selectors import page_de_liste
        from apps.calepinage.services import produits_de_page
        chez_nous = self._produits_reels(self.company, 'a10-nous')
        chez_la_voisine = self._produits_reels(self.autre, 'a10-autre')
        with page_de_liste():
            produit = produits_de_page.get_produit_scoped(self.company, chez_nous['module'])
            self.assertEqual(produit.pk, chez_nous['module'])
            self.assertEqual(produits_de_page.specs_for_produit(produit).get('pmax_wc'), 710.0)
            # le produit de l'autre société, demandé « en tant que » nous : introuvable, jamais servi du mémo
            self.assertIsNone(produits_de_page.get_produit_scoped(self.autre, chez_nous['module']))
            self.assertIsNone(produits_de_page.get_produit_scoped(self.company, chez_la_voisine['module']))
            voisin = produits_de_page.get_produit_scoped(self.autre, chez_la_voisine['module'])
            self.assertEqual((voisin.pk, voisin.company_id), (chez_la_voisine['module'], self.autre.pk))
            with self.assertNumQueries(0):  # relu du mémo, société par société
                self.assertEqual(produits_de_page.get_produit_scoped(self.company, chez_nous['module']).pk,
                                 chez_nous['module'])
                self.assertEqual(produits_de_page.get_produit_scoped(self.autre, chez_la_voisine['module']).pk,
                                 chez_la_voisine['module'])
        with self.assertNumQueries(2):  # hors du bloc : rien ne survit, la base est relue à chaque appel
            for _ in range(2):
                self.assertEqual(produits_de_page.get_produit_scoped(self.company, chez_nous['module']).pk,
                                 chez_nous['module'])

    def test_a11_hors_de_la_liste_le_catalogue_est_relu_a_chaque_appel(self):
        """Lot 69 — le détail d'un calepinage (hors ``page_de_liste``) lit comme avant : deux appels de
        ``resoudre_materiel`` relisent chacun le catalogue (aucun mémo de module ni de processus)."""
        from apps.calepinage.services.electrique import entree_stockee, resoudre_materiel

        produits = self._produits_reels(self.company, 'a11')
        self._semer_reelles(produits, 1, 'a11')
        calepinage = Calepinage.objects.filter(company=self.company).latest('pk')
        entree = entree_stockee(calepinage)
        with mock.patch('apps.calepinage.services.electrique.materiel_de_la_conception', return_value={}):
            resoudre_materiel(self.company, entree, calepinage=calepinage)  # à blanc : caches de processus
            with CaptureQueriesContext(connection) as premiere:
                lu = resoudre_materiel(self.company, entree, calepinage=calepinage)
            with CaptureQueriesContext(connection) as seconde:
                resoudre_materiel(self.company, entree, calepinage=calepinage)
        self.assertEqual((lu['produits']['module'], lu['produits']['onduleur']),
                         (produits['module'], produits['onduleur']))
        self.assertGreater(self._requetes_du_catalogue(premiere), 0)
        self.assertEqual(self._requetes_du_catalogue(seconde), self._requetes_du_catalogue(premiere))

    @staticmethod
    def _lectures_de_conception(capture):
        """Les lectures de la version COURANTE à la forme du contrat : ``conception_courante`` (une par lead)
        ou ``versions_courantes_des_leads`` (une par page), les seules qui joignent la société
        (``select_related('company')``). La relance du filet (``receivers.mettre_en_file``) relit la version
        sans jointure : elle ne compte pas ici."""
        return sum(1 for requete in capture.captured_queries
                   if 'FROM "ventes_conceptionlead" INNER JOIN' in requete['sql'])

    def test_a12_la_conception_des_leads_est_lue_une_fois_par_page(self):
        """Lot 69 — 8 puis 16 lignes jugées, chacune avec son lead et la conception COURANTE de ce lead, lue
        pour le rôle optimiseur que l'entrée ne désigne pas (note de ``_REQUETES_PAR_LIGNE_MATERIEL_REEL``).
        Bornes par lecture : ``produits_de_page.conception_de_la_page`` lit les versions de tous les leads de la
        page en UNE requête jointe, donc le même nombre à 8 et à 16 lignes ; le mutant « la page ne sert rien »
        relit par ``conception_courante`` une version par lead, soit 16 au lieu d'une (au moins 15 de plus).
        Les lignes servies sont identiques à l'octet."""
        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures
        from apps.crm.models import Lead

        from .test_acal_cible_lead import ranger_conception
        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        produits = self._produits_reels(self.company, 'a12')

        def semer(etiquette):
            self._semer_reelles(produits, 8, etiquette)
            for lead in Lead.objects.filter(company=self.company, nom__startswith='Réelle %s-' % etiquette):
                ranger_conception(lead=lead, nb=19, watt=710)

        semer('a12-8')
        _lire_liste(self)  # à blanc : caches de processus
        lignes_8, capture_8 = _lire_liste(self)
        semer('a12-16')
        lignes_16, capture_16 = _lire_liste(self)
        self.assertEqual((len(lignes_8), len(lignes_16)), (8, 16))
        avec = self._lectures_de_conception(capture_16)
        self.assertGreaterEqual(avec, 1, 'la conception doit être lue (sinon le témoin ne mesure rien)')
        self.assertEqual(self._lectures_de_conception(capture_8), avec)
        with mock.patch('apps.calepinage.services.produits_de_page.conception_de_la_page', return_value=None):
            lignes_sans, capture_sans = _lire_liste(self)  # mutant : une lecture par lead
        self.assertGreaterEqual(self._lectures_de_conception(capture_sans), avec + 15)
        self.assertEqual(lignes_sans, lignes_16)

    def test_a13_la_liste_ne_met_jamais_un_calcul_en_file(self):
        """Lot 69 (liste sans aperçu) — un ``GET`` de liste reste une lecture : sur une page dont les conceptions
        rangées sont PÉRIMÉES (empreinte d'entrées ``c…c`` ≠ celle du jour : le filet ADEV140 relancerait) et dont
        des leads n'ont AUCUNE version (le premier calcul partirait en file), ``receivers.mettre_en_file`` n'est
        jamais appelé. Mutant « jugement sans son bloc » (``jugement_de_liste`` neutre) : la relance part ; les
        lignes servies sont identiques à l'octet dans les deux cas (rien du moteur n'entre dans le verdict)."""
        import contextlib

        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures
        from apps.crm.models import Lead

        from .test_acal_cible_lead import ranger_conception
        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        self._semer_reelles(self._produits_reels(self.company, 'a13'), 6, 'a13')
        for lead in Lead.objects.filter(company=self.company, nom__startswith='Réelle a13-')[:3]:
            ranger_conception(lead=lead, nb=19, watt=710)  # empreinte 'c' * 64 : périmée au jour
        file = mock.patch('apps.ventes.conception.receivers.mettre_en_file', return_value='lancee')
        with file as relance:
            lignes, _capture = _lire_liste(self)
        self.assertEqual(len(lignes), 6)
        self.assertEqual(relance.call_count, 0, relance.call_args_list)
        with file as relance, mock.patch('apps.calepinage.services.devis_retenu.jugement_de_liste',
                                         contextlib.nullcontext):
            lignes_mutant, _capture = _lire_liste(self)
        self.assertGreater(relance.call_count, 0, 'le mutant doit relancer (sinon le témoin ne mesure rien)')
        self.assertEqual(lignes_mutant, lignes)

    def test_a14_la_composition_a_blanc_ne_sert_que_les_lignes_qui_en_dependent(self):
        """Lot 69 (liste sans aperçu) — CONSTAT, verdict inchangé. L'onduleur que « Générer le devis » prendrait
        (``devis_apercu.onduleur_du_devis`` → ``_apercu_complet``) entre dans la part ``materiel`` de l'empreinte
        de simulation ; un résultat d'avant ``devis_apercu.CLE_ONDULEUR_RETENU`` (celui-ci) ne le range pas : le
        jugement exact d'une ligne SANS devis lié et SANS onduleur désigné à la main exige donc sa composition. Bornes :
        devis lié ou onduleur désigné ⇒ 0 composition ; sans l'un ni l'autre ⇒ au plus UNE par ligne (mémo
        ``_onduleur_du_devis`` partagé par ``materiel_retenu`` et ``designation_retenue``), jamais deux."""
        import copy

        from apps.calepinage.services import devis_apercu
        from apps.calepinage.services.electrique import CLE_ENTREE, enregistrer_fournisseur_temperatures

        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        produits = self._produits_reels(self.company, 'a14')
        self._semer_reelles(produits, 3, 'a14-lie')  # devis lié, onduleur désigné
        espion = mock.patch.object(devis_apercu, '_apercu_complet', wraps=devis_apercu._apercu_complet)
        with espion as compose:
            lignes, _capture = _lire_liste(self)
        self.assertEqual((len(lignes), compose.call_count), (3, 0))
        libres = Calepinage.objects.filter(company=self.company, titre__startswith='Réelle')[:2]
        for ligne in libres:  # sans devis lié, l'onduleur de l'entrée retiré : la composition le décide
            resultat = copy.deepcopy(ligne.resultat)
            resultat[CLE_ENTREE] = {k: v for k, v in resultat[CLE_ENTREE].items() if k != 'onduleur_produit'}
            Calepinage.objects.filter(pk=ligne.pk).update(devis=None, resultat=resultat)
        with espion as compose:
            lignes, _capture = _lire_liste(self)
        self.assertEqual(len(lignes), 3)
        self.assertTrue(0 < compose.call_count <= 2, compose.call_count)  # le constat : une par ligne libre
        self.assertEqual(len({appel.args[0].pk for appel in compose.call_args_list}), compose.call_count)

    def test_a20_les_lignes_d_une_ancienne_version_ne_se_recomposent_pas(self):
        """P93-02 — simulations rangées sous une version antérieure, sans empreinte de pose, sans devis ni onduleur
        désigné : périmées sans composition, et le nombre de requêtes de la liste ne dépend pas de leur nombre."""
        from apps.calepinage.services import devis_apercu
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE
        from apps.calepinage.services.electrique import CLE_SIMULATION

        produits = self._produits_reels(self.company, 'a20')

        def semer(etiquette):
            for pk in self._semer_libres(produits, 8, etiquette):
                resultat = Calepinage.objects.get(pk=pk).resultat
                resultat[CLE_SIMULATION]['version_simulation'] = 'sim-0'
                resultat.pop(CLE_EMPREINTE_POSE, None)
                Calepinage.objects.filter(pk=pk).update(resultat=resultat)

        semer('a20-un')
        _lire_liste(self)  # à blanc : caches de processus
        with mock.patch.object(devis_apercu, '_apercu_complet', wraps=devis_apercu._apercu_complet) as compose:
            lignes_8, capture_8 = _lire_liste(self)
            semer('a20-deux')
            lignes_16, capture_16 = _lire_liste(self)
        self.assertEqual((len(lignes_8), len(lignes_16), compose.call_count), (8, 16, 0))
        self.assertEqual({ligne['production_nature'] for ligne in lignes_16}, {'simulation_perimee'})
        self.assertEqual(len(capture_16.captured_queries), len(capture_8.captured_queries))

    def _semer_libres(self, produits, nombre, etiquette, *, garder_onduleur=False):
        """``nombre`` lignes réelles SANS devis lié ; sans ``garder_onduleur``, l'onduleur de l'entrée retiré (la
        composition le décide) ; avec, il reste désigné à la main. Rend leurs pk, dans l'ordre des leads."""
        import copy

        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.crm.models import Lead

        self._semer_reelles(produits, nombre, etiquette)
        leads = Lead.objects.filter(company=self.company, nom__startswith='Réelle %s-' % etiquette).order_by('pk')
        lignes = list(Calepinage.objects.filter(company=self.company, lead_id__in=[lead.pk for lead in leads]))
        for ligne in lignes:
            resultat = copy.deepcopy(ligne.resultat)
            if not garder_onduleur:
                resultat[CLE_ENTREE] = {k: v for k, v in resultat[CLE_ENTREE].items() if k != 'onduleur_produit'}
            Calepinage.objects.filter(pk=ligne.pk).update(devis=None, resultat=resultat)
        return [ligne.pk for ligne in sorted(lignes, key=lambda ligne: ligne.lead_id)]

    @staticmethod
    def _ranger_l_onduleur(pk, devis, *, a_jour=False):
        """L'en-tête que la simulation range (``devis_apercu.onduleur_retenu_a_ranger``, l'écrivain : mémo de
        l'onduleur du devis posé par le calcul quand ``devis`` n'est pas ``None``) sur la ligne ``pk`` ; ``a_jour`` :
        son empreinte est celle du jour, lue comme la FICHE la lit (composition comprise)."""
        from apps.calepinage.services import devis_apercu
        from apps.calepinage.services.electrique import CLE_SIMULATION, empreinte_simulation_du_jour

        ligne = Calepinage.objects.get(pk=pk)
        if devis is not None:
            ligne.__dict__['_onduleur_du_devis'] = (devis_apercu._cle_de_l_onduleur_du_devis(ligne), devis)
        range_ = devis_apercu.onduleur_retenu_a_ranger(
            ligne, None, {'produits': {'onduleur': devis}, 'provenances': {'onduleur': 'moteur'}})
        resultat = ligne.resultat
        resultat[CLE_SIMULATION].update(range_)
        if a_jour:
            resultat[CLE_SIMULATION]['hash_entree'] = empreinte_simulation_du_jour(Calepinage.objects.get(pk=pk))
        Calepinage.objects.filter(pk=pk).update(resultat=resultat)
        return range_[devis_apercu.CLE_ONDULEUR_RETENU]

    def test_a15_une_page_de_50_lignes_a_l_onduleur_range_ne_compose_jamais(self):
        """Liste sans composition — 25 puis 50 lignes (une page) SANS devis lié ni onduleur désigné, dont la
        simulation a RANGÉ l'onduleur retenu (``devis_apercu.CLE_ONDULEUR_RETENU``) : ZÉRO composition à blanc,
        le catalogue lu le même nombre de fois à 25 et à 50 lignes (l'onduleur rangé vérifié actif une fois par
        page), la croissance totale bornée comme a5. Témoin « clé ignorée » : la composition revient."""
        from apps.calepinage.services import devis_apercu
        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures

        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        produits = self._produits_reels(self.company, 'a15')
        for pk in self._semer_libres(produits, 25, 'a15-25'):
            range_ = self._ranger_l_onduleur(pk, produits['onduleur'])
        self.assertEqual((range_['devis'], range_['produit'], range_['brouillon'], 'provenance' in range_),
                         (produits['onduleur'], produits['onduleur'], False, False))
        self.assertTrue(range_['entrees'])
        espion = mock.patch.object(devis_apercu, '_apercu_complet', wraps=devis_apercu._apercu_complet)
        _lire_liste(self)  # à blanc : caches de processus
        with espion as compose_25:
            lignes_25, capture_25 = _lire_liste(self)
        for pk in self._semer_libres(produits, 25, 'a15-50'):
            self._ranger_l_onduleur(pk, produits['onduleur'])
        with espion as compose_50:
            lignes_50, capture_50 = _lire_liste(self)
        self.assertEqual((len(lignes_25), len(lignes_50)), (25, 50))
        self.assertEqual((compose_25.call_count, compose_50.call_count), (0, 0))
        self.assertEqual(self._requetes_du_catalogue(capture_50), self._requetes_du_catalogue(capture_25))
        for table in ('"crm_lead"', '"ventes_parametresgammes"', '"ventes_devis"'):  # lead, marques, brouillons
            self.assertEqual(*(sum(table in requete['sql'] for requete in capture.captured_queries)
                               for capture in (capture_25, capture_50)), table)
        croissance = len(capture_50.captured_queries) - len(capture_25.captured_queries)
        self.assertLessEqual(croissance, 25 * self._REQUETES_PAR_LIGNE_MATERIEL_REEL, croissance)
        with espion as temoin, mock.patch.object(devis_apercu, '_onduleur_range_pour_la_liste', return_value=None):
            _lire_liste(self)
        self.assertTrue(0 < temoin.call_count <= 50, temoin.call_count)

    def test_a16_liste_et_fiche_jugent_pareil_avec_l_onduleur_range(self):
        """Liste sans composition — parité liste / fiche sur quatre lignes à l'onduleur RANGÉ : à jour, pose
        changée (60 modules), onduleur rangé archivé au catalogue, onduleur désigné à la main. La fiche juge
        comme ``GET resultat/`` (empreinte du jour HORS du bloc de liste : la composition à chaque lecture). La
        composition (doublée : elle prend l'onduleur de la ligne tant qu'il est actif) ne sert AUCUNE ligne tant que
        le catalogue ne bouge pas ; un onduleur archivé change le vivier de la société, donc l'empreinte des entrées
        de chaque ligne que la composition décide (61855f7c1e, voulu) : la ligne à jour et celle à l'onduleur archivé
        recomposent, jamais la pose changée ni l'onduleur désigné à la main. Hors parité, documenté : une fiche
        technique changée qui ferait retenir un AUTRE onduleur (``devis_apercu._onduleur_range_pour_la_liste``)."""
        import copy

        from apps.calepinage.services import devis_apercu, lecture_liste
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE
        from apps.calepinage.services.electrique import (CLE_SIMULATION, empreinte_simulation_du_jour,
                                                         enregistrer_fournisseur_temperatures)
        from apps.stock.models import Produit
        from apps.ventes.services import layout_hash

        from .acal_livrables_helpers import LAYOUT_SIMULABLE
        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        lignes, choisis = {}, {}
        for cas in ('a_jour', 'pose_changee', 'onduleur_archive', 'designe_a_la_main'):
            produits = self._produits_reels(self.company, 'a16' + cas, nom_onduleur='onduleur réseau')
            pk, = self._semer_libres(produits, 1, 'a16' + cas, garder_onduleur=cas == 'designe_a_la_main')
            lignes[cas], choisis[pk] = pk, produits['onduleur']

        def composer(calepinage, _options, ids=False):
            onduleur = choisis.get(calepinage.pk)
            actif = Produit.objects.filter(pk=onduleur, is_archived=False).exists()
            return {'source': 'composition', 'options': [{'onduleur_produit': onduleur if actif else None}]}, None

        composition = mock.patch.object(devis_apercu, '_apercu_complet', side_effect=composer)
        with composition:
            for cas, pk in lignes.items():
                self._ranger_l_onduleur(pk, None if cas == 'designe_a_la_main' else choisis[pk], a_jour=True)
        pose = copy.deepcopy(LAYOUT_SIMULABLE)
        pose['zones'][0]['geometry']['count'] = 60
        # Comme en production : la simulation range l'empreinte de la pose simulée, l'écrivain du calepinage remet
        # ``layout_hash`` à jour avec la pose ; la liste sait alors la ligne périmée sans rien composer.
        changee = Calepinage.objects.get(pk=lignes['pose_changee'])
        Calepinage.objects.filter(pk=changee.pk).update(
            roof_layout=pose, layout_hash=layout_hash(pose),
            resultat={**changee.resultat, CLE_EMPREINTE_POSE: layout_hash(LAYOUT_SIMULABLE)})
        with composition as compose:
            _lire_liste(self)
        self.assertEqual(compose.call_count, 0, compose.call_args_list)  # catalogue inchangé : l'onduleur rangé sert
        Produit.objects.filter(pk=choisis[lignes['onduleur_archive']]).update(is_archived=True)
        with composition as compose:
            servies, _capture = _lire_liste(self)
        liste = {ligne['id']: ligne['production_nature'] for ligne in servies}
        with composition:
            fiche = {pk: lecture_liste.NATURE_SIMULATION
                     if empreinte_simulation_du_jour(Calepinage.objects.get(pk=pk))
                     == Calepinage.objects.get(pk=pk).resultat[CLE_SIMULATION]['hash_entree']
                     else lecture_liste.NATURE_SIMULATION_PERIMEE for pk in lignes.values()}
        self.assertEqual(liste, fiche)
        self.assertEqual((liste[lignes['a_jour']], liste[lignes['designe_a_la_main']], liste[lignes['pose_changee']]),
                         ('simulation', 'simulation', 'simulation_perimee'))
        self.assertEqual({appel.args[0].pk for appel in compose.call_args_list},
                         {lignes['a_jour'], lignes['onduleur_archive']})

    def test_a18_liste_et_fiche_jugent_pareil_quand_le_lead_ou_un_brouillon_change(self):
        """Suite de a16, avec la composition RÉELLE (jamais doublée) : l'en-tête rangé comme la simulation le range
        (l'onduleur du devis lu par la vraie composition), puis le lead passe avec batterie, de mono en tri, change
        de type d'installation, ou un brouillon réutilisable du lead apparaît à l'empreinte de la pose. La liste juge
        chaque ligne comme la fiche, et ne recompose QUE les quatre lignes changées (le témoin garde l'onduleur
        rangé). Catalogue que la composition classe : l'onduleur rangé n'est jamais nul, et un verdict au moins
        diffère du témoin."""
        from apps.calepinage.services import devis_apercu, lecture_liste
        from apps.calepinage.services.electrique import (CLE_SIMULATION, empreinte_simulation_du_jour,
                                                         enregistrer_fournisseur_temperatures)
        from apps.crm.models import Lead
        from apps.ventes.services import layout_hash

        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        cas = ('temoin', 'batterie', 'mono_tri', 'type_installation', 'brouillon')
        lignes = dict(zip(cas, self._semer_libres(_catalogue_composable(self.company, 'a18'), len(cas), 'a18')))
        Lead.objects.filter(pk__in=Calepinage.objects.filter(pk__in=lignes.values()).values('lead_id')).update(
            raccordement='monophase', type_installation='residentiel', batterie_souhaitee='sans')
        for pk in lignes.values():
            ligne = Calepinage.objects.get(pk=pk)
            range_ = devis_apercu.onduleur_retenu_a_ranger(
                ligne, None, {'produits': {'onduleur': devis_apercu.onduleur_du_devis(ligne)}})
            self.assertIsNotNone(range_[devis_apercu.CLE_ONDULEUR_RETENU]['devis'], pk)
            ligne.resultat[CLE_SIMULATION].update(range_)
            ligne.resultat[CLE_SIMULATION]['hash_entree'] = empreinte_simulation_du_jour(ligne)
            Calepinage.objects.filter(pk=pk).update(resultat=ligne.resultat)
        leads = {cas: Calepinage.objects.get(pk=pk).lead_id for cas, pk in lignes.items()}
        Lead.objects.filter(pk=leads['batterie']).update(batterie_souhaitee='avec')
        Lead.objects.filter(pk=leads['mono_tri']).update(raccordement='triphase')
        Lead.objects.filter(pk=leads['type_installation']).update(type_installation='commercial')
        ligne = Calepinage.objects.get(pk=lignes['brouillon'])
        Devis.objects.create(company=self.company, client=self.client_a, lead_id=ligne.lead_id,
                             reference='CALX390-A18', roof_layout=ligne.roof_layout, statut=Devis.Statut.BROUILLON,
                             layout_hash=ligne.layout_hash or layout_hash(ligne.roof_layout))
        espion = mock.patch.object(devis_apercu, '_apercu_complet', wraps=devis_apercu._apercu_complet)
        with espion as compose:
            servies, _capture = _lire_liste(self)
        liste = {ligne['id']: ligne['production_nature'] for ligne in servies if ligne['id'] in lignes.values()}
        fiche = {pk: lecture_liste.NATURE_SIMULATION
                 if empreinte_simulation_du_jour(Calepinage.objects.get(pk=pk))
                 == Calepinage.objects.get(pk=pk).resultat[CLE_SIMULATION]['hash_entree']
                 else lecture_liste.NATURE_SIMULATION_PERIMEE for pk in lignes.values()}
        self.assertEqual(liste, fiche)
        self.assertEqual(liste[lignes['temoin']], lecture_liste.NATURE_SIMULATION)
        self.assertTrue(any(liste[pk] != liste[lignes['temoin']] for pk in lignes.values()), liste)
        self.assertEqual({appel.args[0].pk for appel in compose.call_args_list},
                         {pk for cas, pk in lignes.items() if cas != 'temoin'})

    def test_a19_la_vraie_simulation_range_l_onduleur_retenu_et_ses_entrees(self):
        """Le VRAI ``simuler_calepinage`` (seule la composition de l'aperçu est doublée : elle prend l'onduleur
        réel de la ligne) range dans l'en-tête l'onduleur retenu, celui du devis, l'empreinte de ses entrées telle
        que la liste la recalcule, ``brouillon`` faux, et AUCUNE provenance (personne ne la lit). Réglages : le mode
        météo saisi du cas (``_reglages_du_cas``), sans lui la simulation refuse ; le matériel reste réel."""
        from apps.calepinage.services import devis_apercu
        from apps.calepinage.services.electrique import CLE_SIMULATION, enregistrer_fournisseur_temperatures
        from apps.calepinage.services.simulation import simuler_calepinage

        from .acal_livrables_helpers import _reglages_du_cas
        from .test_acal_empreinte_simulation import _tmy_rejoue
        from .test_calx5_simulation import _ClientRejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        produits = self._produits_reels(self.company, 'a19')
        pk, = self._semer_libres(produits, 1, 'a19')
        composition = {'source': 'composition', 'options': [{'onduleur_produit': produits['onduleur']}]}
        with mock.patch.object(devis_apercu, '_apercu_complet', return_value=(composition, None)), \
                mock.patch('apps.calepinage.services.electrique.parametres_societe', side_effect=_reglages_du_cas):
            simuler_calepinage(Calepinage.objects.get(pk=pk), client=_ClientRejoue(), enregistrer=True)
        ligne = Calepinage.objects.get(pk=pk)
        range_ = ligne.resultat[CLE_SIMULATION][devis_apercu.CLE_ONDULEUR_RETENU]
        self.assertEqual((range_['produit'], range_['devis'], range_['brouillon'], 'provenance' in range_),
                         (produits['onduleur'], produits['onduleur'], False, False))
        self.assertEqual(range_['entrees'], devis_apercu._empreinte_des_entrees_onduleur(ligne))

    # ── Témoins par clé de ``_cles_lues_par_le_jugement`` (Lot 73, E2) ──────────────────────────
    def _semer_frais_sous_marqueur(self):
        """Les lignes « frais » de la file, l'entrée portant un ``onduleur_produit`` (SANS marqueur
        ``onduleur_repris``), leur empreinte rangée recalculée sous le seam « matériel selon marqueur » :
        ``(pks frais, seam)``. Le seam imite ``equipements.designation_retenue`` : l'onduleur du matériel
        résolu dépend de ``variantes.onduleur_repris_valide`` (le matériel réel lit la base, absente ici)."""
        import copy

        from apps.calepinage.selectors import resultat_servi
        from apps.calepinage.services.electrique import CLE_ENTREE, CLE_SIMULATION
        from apps.calepinage.services.variantes import onduleur_repris_valide

        from .acal_livrables_helpers import MATERIEL

        def materiel_selon_marqueur(company, donnees, calepinage=None, **_):
            materiel = copy.deepcopy(MATERIEL)
            if onduleur_repris_valide(getattr(calepinage, 'resultat', None)):
                materiel['designations'] = {**materiel['designations'], 'onduleur': 'Onduleur repris (témoin)'}
            return materiel

        seam = mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                          side_effect=materiel_selon_marqueur)
        calepinages = semer_file_simulee(self, self._devis)
        frais = sorted(c.pk for c, cas in zip(calepinages, CAS_FILE_SIMULEE) if cas == 'frais')
        with seam:
            for pk in frais:
                ligne = Calepinage.objects.get(pk=pk)
                resultat = copy.deepcopy(ligne.resultat)
                resultat[CLE_ENTREE] = {**resultat[CLE_ENTREE], 'onduleur_produit': 7}
                Calepinage.objects.filter(pk=pk).update(resultat=resultat)
                ligne.resultat = resultat
                resultat[CLE_SIMULATION]['hash_entree'] = resultat_servi(ligne)['hash_entree']
                Calepinage.objects.filter(pk=pk).update(resultat=resultat)
        return frais, seam

    def _temoin_cle_du_jugement(self, ajout):
        """La clé ajoutée au ``resultat`` des lignes fraîches change leur verdict : la liste (jugement sur
        les seules clés lues) rend la MÊME carte que la lecture d'avant (``resultat`` entier), « périmée »."""
        import contextlib

        from apps.calepinage.services import lecture_liste

        frais, seam = self._semer_frais_sous_marqueur()
        with contextlib.ExitStack() as pile:
            pile.enter_context(seam)
            _lire_liste(self)  # à blanc : caches de processus
            avant, _capture = _lire_liste(self)
            self.assertEqual({ligne['production_nature'] for ligne in avant if ligne['id'] in frais},
                             {lecture_liste.NATURE_SIMULATION}, 'précondition : les lignes fraîches sont à jour')
            for pk in frais:
                ligne = Calepinage.objects.get(pk=pk)
                Calepinage.objects.filter(pk=pk).update(resultat={**ligne.resultat, **ajout(ligne.resultat)})
            nouvelles, capture = _lire_liste(self)
            with mock.patch.object(lecture_liste, 'precharger_la_page'):  # la lecture d'avant
                anciennes, _capture = _lire_liste(self)
        self.assertEqual(nouvelles, anciennes)
        self.assertEqual({ligne['production_nature'] for ligne in nouvelles if ligne['id'] in frais},
                         {lecture_liste.NATURE_SIMULATION_PERIMEE})
        self.assertEqual(_resultat_entier_charge(capture), 0)
        return frais

    def test_a6_temoin_onduleur_repris_la_liste_juge_comme_la_lecture_entiere(self):
        """Lot 73 (E2) — l'onduleur REPRIS d'une variante (``onduleur_repris``) change le matériel jugé :
        retirer cette clé de ``_cles_lues_par_le_jugement`` rendrait la carte « à jour » ici, « périmée »
        à la lecture entière."""
        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.calepinage.services.variantes import CLE_ONDULEUR_REPRIS

        self._temoin_cle_du_jugement(lambda resultat: {CLE_ONDULEUR_REPRIS: {
            'onduleur_produit': resultat[CLE_ENTREE]['onduleur_produit'], 'provenance': 'original'}})

    def test_a7_temoin_raccordement_saisi_la_liste_juge_comme_la_lecture_entiere(self):
        """Lot 73 (E2) — un raccordement saisi à la main (``raccordement_saisie``) entre dans l'empreinte :
        retirer cette clé de la liste rendrait la carte « à jour » ici, « périmée » à la lecture entière."""
        from apps.calepinage.services.raccordement import CLE_SAISIE

        self._temoin_cle_du_jugement(lambda resultat: {CLE_SAISIE: {'cos_phi': 0.95}})

    def test_a8_la_liste_des_cles_lues_est_exactement_celles_des_trois_lecteurs(self):
        """Lot 73 (E2) — ``_cles_lues_par_le_jugement`` = les trois clés lues par ``electrique.entree_stockee``,
        ``variantes.onduleur_repris_valide`` et ``raccordement.saisie_du_calepinage`` ; par comportement, un
        ``resultat`` réduit à ces trois clés donne le même jugement que l'entier (à jour, onduleur repris,
        raccordement saisi)."""
        import copy

        from apps.calepinage.services import lecture_liste
        from apps.calepinage.services.electrique import CLE_ENTREE, CLE_SIMULATION
        from apps.calepinage.services.raccordement import CLE_SAISIE
        from apps.calepinage.services.variantes import CLE_ONDULEUR_REPRIS

        cles = lecture_liste._cles_lues_par_le_jugement()
        self.assertEqual(sorted(cles), sorted(('entree_electrique', 'onduleur_repris', 'raccordement_saisie')))
        self.assertEqual(sorted(cles), sorted((CLE_ENTREE, CLE_ONDULEUR_REPRIS, CLE_SAISIE)))
        frais, seam = self._semer_frais_sous_marqueur()
        ligne = Calepinage.objects.get(pk=frais[0])
        variantes = {
            'a_jour': {},
            'onduleur_repris': {CLE_ONDULEUR_REPRIS: {
                'onduleur_produit': ligne.resultat[CLE_ENTREE]['onduleur_produit']}},
            'raccordement': {CLE_SAISIE: {'cos_phi': 0.95}},
        }
        jugements = {}
        with seam:
            for nom, ajout in variantes.items():
                entier = copy.copy(ligne)
                entier.resultat = {**ligne.resultat, **ajout}
                reduit = copy.copy(ligne)
                reduit.resultat = {cle: entier.resultat[cle] for cle in cles if cle in entier.resultat}
                for porteur in (entier, reduit):
                    setattr(porteur, lecture_liste._ATTR_HASH_SIMULATION, ligne.resultat[CLE_SIMULATION]['hash_entree'])
                jugements[nom] = (lecture_liste._simulation_a_jour(entier), lecture_liste._simulation_a_jour(reduit))
        self.assertEqual(jugements, {'a_jour': (True, True), 'onduleur_repris': (False, False),
                                     'raccordement': (False, False)})

    def test_b_les_lectures_rendent_les_valeurs_de_l_appel_sans_memo(self):
        from apps.calepinage.selectors import calepinage_detail, lignes_lues_une_fois, resultat_servi

        calepinages = semer_file_simulee(self, self._devis)

        def lire(calepinage):
            return (_valeurs(calepinage_detail(calepinage.pk, self.company)),
                    resultat_servi(calepinage), self._productible(calepinage.devis_id))

        simules = set()
        for calepinage in calepinages:
            with _sans_memoire():
                attendu = lire(calepinage)
            with self.subTest(calepinage=calepinage.titre), lignes_lues_une_fois():
                self.assertEqual([lire(calepinage), lire(calepinage)], [attendu, attendu])
            simules.add(attendu[1]['simule'])
        self.assertEqual(simules, {True, False})  # des résultats simulés ET non simulés comparés

    def test_c_la_memoire_ne_fuit_ni_hors_du_bloc_ni_d_une_societe_a_l_autre(self):
        from apps.calepinage import selectors

        pivot = self._pivot()
        voisin = Calepinage.objects.create(company=self.autre, lead_id=999, titre='Chez la voisine',
                                           roof_layout=LAYOUT, layout_hash='e' * 64)
        with selectors.lignes_lues_une_fois():
            selectors.calepinage_detail(pivot.pk, self.company)
            with self.assertNumQueries(1):  # la clé porte la société : jamais servie à la voisine
                self.assertIsNone(selectors.calepinage_detail(pivot.pk, self.autre))
            self.assertIsNone(selectors.calepinage_detail(voisin.pk, self.company))
            self.assertEqual(selectors.calepinage_detail(voisin.pk, self.autre).pk, voisin.pk)
            self.assertIsNone(selectors.calepinage_du_devis(pivot.devis_id, self.autre))
            with selectors.lignes_lues_une_fois(), self.assertNumQueries(0):  # imbriqué : la même mémoire
                selectors.calepinage_detail(pivot.pk, self.company)
        self.assertIsNone(selectors._memoire())  # rien ne survit au bloc (requête HTTP, tâche)
        with selectors.lignes_lues_une_fois(), self.assertNumQueries(1):
            selectors.calepinage_detail(pivot.pk, self.company)

    def test_d_un_enregistrement_pendant_la_lecture_vide_la_memoire(self):
        """Le bloc n'est ouvert que par des lectures PURES (``resultat_servi``,
        ``productible_pose_servi``) ; un ``save`` pendant le bloc (l'écrivain du ``resultat``,
        ``services/resultat.py``, enregistre par ``save``) vide la mémoire."""
        from apps.calepinage import selectors

        pivot = self._pivot()
        with selectors.lignes_lues_une_fois():
            premiere = selectors.calepinage_detail(pivot.pk, self.company)
            premiere.titre = 'Retouché en mémoire'  # chaque appelant a SA copie
            self.assertEqual(selectors.calepinage_detail(pivot.pk, self.company).titre, 'Pivot')
            premiere.save(update_fields=['titre'])
            with self.assertNumQueries(1):
                self.assertEqual(selectors.calepinage_detail(pivot.pk, self.company).titre,
                                 'Retouché en mémoire')
            creer_variante(pivot, nom='Variante lot 25', roof_layout=LAYOUT, resultat={})
            with self.assertNumQueries(1):  # une variante enregistrée vide aussi la mémoire
                selectors.calepinage_detail(pivot.pk, self.company)

    def test_l_empreinte_de_la_conception_ne_relit_plus_la_ligne(self):
        """Lot 25, point 2 — ``_empreinte_des_entrees`` (``ventes/selectors_conception.py``)
        d'une conception portée par le calepinage (``version.calepinage_id``, sans lead) ne
        reçoit pas la ligne déjà lue : ``_porteur``, ``designations_du_calepinage`` et
        ``consommation_imposee`` la redemandent chacun à ``calepinage_de_societe`` (un
        chargement et un décodage du ``resultat`` chacun). Sous ``resultat_servi`` : une
        seule ligne chargée, la même réponse, la même vérification de péremption."""
        from apps.calepinage.selectors import resultat_servi
        from apps.ventes import selectors_conception

        from .test_acal_cible_lead import ranger_conception

        pivot = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self._devis(), titre='Sans lead',
            roof_layout=LAYOUT, layout_hash='b' * 64)
        ranger_conception(calepinage=pivot, nb=19, watt=710)

        def mesurer():
            # Une lecture = une instance neuve, comme chaque requête de production : la
            # conception lue est mémorisée SUR l'instance (``devis_retenu._lire_conception``,
            # ``_MEMOIRE_CONCEPTION``), relue sur la même instance elle ne rappellerait plus
            # ``conception_courante`` ni ``_perimee`` (``selectors_conception.py:91``).
            lu = Calepinage.objects.get(pk=pivot.pk)
            with mock.patch.object(selectors_conception, '_empreinte_des_entrees',
                                   wraps=selectors_conception._empreinte_des_entrees) as empreinte, \
                    CaptureQueriesContext(connection) as capture:
                servi = resultat_servi(lu)
            return empreinte.call_count, _lignes_chargees(capture), servi

        with _sans_memoire():
            appels_avant, avant, attendu = mesurer()
        appels, apres, servi = mesurer()
        self.assertEqual(servi, attendu)
        self.assertGreaterEqual(appels, 1)  # la péremption a bien été vérifiée…
        self.assertEqual(appels, appels_avant)  # …autant de fois : le contrôle n'est pas allégé
        # Depuis la suite du lot 25, ``_empreinte_des_entrees`` lit elle-même la ligne une fois
        # (le mutant « relue par chaque porte » : ``test_m`` ci-dessous) ; le mémo n'ajoute rien.
        self.assertLessEqual(apres, avant)
        self.assertLessEqual(apres, 1)

    def test_m_l_empreinte_lit_la_ligne_une_fois_sans_le_bloc(self):
        """Suite du lot 25, point 2 — hors de tout ``lignes_lues_une_fois`` (le chemin de la
        liste des devis via ``_perimee``, ``ventes/selectors_conception.py``),
        ``_empreinte_des_entrees`` d'une version portée par ``calepinage_id`` demande la ligne
        UNE fois à ``calepinage_de_societe`` et la passe à ``_porteur``,
        ``designations_du_calepinage`` et ``consommation_imposee``. Mutant « avant » (la
        première lecture rend ``None`` : chaque porte relit comme avant) : au moins deux
        relectures, la même empreinte."""
        from apps.ventes import selectors_calepinage
        from apps.ventes.selectors_conception import _empreinte_des_entrees

        from .test_acal_cible_lead import ranger_conception

        pivot = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self._devis(), titre='Sans lead',
            roof_layout=LAYOUT, layout_hash='b' * 64)
        version = ranger_conception(calepinage=pivot, nb=19, watt=710)
        self.assertIsNone(version.lead_id)
        reel = selectors_calepinage.calepinage_de_societe

        def empreinte(side_effect):
            with mock.patch.object(selectors_calepinage, 'calepinage_de_societe',
                                   side_effect=side_effect) as porte, \
                    CaptureQueriesContext(connection) as capture:
                try:
                    rendu = ('empreinte', _empreinte_des_entrees(version))
                except ValueError as erreur:  # ``_perimee`` la dit « illisible » : la même des deux côtés
                    rendu = ('refus', str(erreur))
            return porte.call_count, _lignes_chargees(capture), rendu

        appels, lignes, rendu = empreinte(reel)
        premiere = []

        def avant(calepinage_id, company):
            if not premiere:
                premiere.append(calepinage_id)
                return None
            return reel(calepinage_id, company)

        appels_avant, lignes_avant, rendu_avant = empreinte(avant)
        self.assertEqual(rendu, rendu_avant)
        self.assertEqual(appels, 1)
        self.assertLessEqual(lignes, 1)
        # La lecture écartée, puis _porteur et les désignations (le relevé, selon les règles) relisent.
        self.assertGreaterEqual(appels_avant, 3)
        self.assertGreaterEqual(lignes_avant, lignes + 1)
