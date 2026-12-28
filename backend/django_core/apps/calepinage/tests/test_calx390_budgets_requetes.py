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

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.db.models import BigIntegerField, F, Func, Sum
from django.test.utils import CaptureQueriesContext

from apps.calepinage.models import Calepinage, CalepinageVersion
from apps.calepinage.services.fraicheur import NATURE_SIMULATION_PERIMEE
from apps.calepinage.services.jugement_simulation import ranger_nature
from apps.calepinage.services.variantes import creer_variante
from apps.calepinage.views.calepinages import CalepinageViewSet
from apps.crm.models import Client, Lead
from apps.roles.models import Role
from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from apps.visites.models import VisiteTerrain
from core.test_utils import AssertQueryBudgetMixin

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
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


def ranger_la_simulation_du_jour(pk):
    """L'en-tête que la simulation rangerait AUJOURD'HUI sur la ligne ``pk`` (empreinte ET parties, par la
    fonction de la simulation), sans la rejouer."""
    from apps.calepinage.services.electrique import CLE_SIMULATION, _entrees_de_simulation, parametres_societe
    from apps.calepinage.services.simulation import empreinte_et_parties

    ligne = Calepinage.objects.get(pk=pk)
    donnees, document, materiel, _ = _entrees_de_simulation(ligne)
    empreinte, parties = empreinte_et_parties(ligne, document=document, donnees=donnees, materiel=materiel,
                                              reglages=parametres_societe(ligne))
    ligne.resultat[CLE_SIMULATION].update(hash_entree=empreinte, parties=parties)
    Calepinage.objects.filter(pk=pk).update(resultat=ligne.resultat)
    return ligne


def semer_file_simulee(test, devis):
    """Lane I4 — huit calepinages de huit leads, chacun avec un document posé, une entrée
    électrique et (sauf « jamais » / « sans_resultat ») la simulation déposée par les VRAIS
    écrivains (``calepinage_simule_reel``). Matériel et réglages : les seams des livrables,
    posés pour toute la durée de l'essai ; températures : le TMY rejoué (aucun appel PVGIS)."""
    import copy

    from apps.calepinage.services.electrique import CLE_SIMULATION, enregistrer_fournisseur_temperatures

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
            resultat[CLE_SIMULATION].update(hash_entree='e' * 64, parties={'pertes': 'e' * 64})
        lead = Lead.objects.create(company=test.company, nom='Simulée %d' % rang)
        calepinage = Calepinage.objects.create(
            company=test.company, lead_id=lead.pk, devis=devis(), titre='Simulée %d' % rang,
            roof_layout=copy.deepcopy(grand if cas == 'grand' else LAYOUT_SIMULABLE), resultat=resultat)
        if cas in ('frais', 'grand'):  # la simulation décrit ENCORE ce document
            calepinage.resultat = ranger_la_simulation_du_jour(calepinage.pk).resultat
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

    def test_le_count_de_la_page_vient_des_effectifs_sans_count_de_plus(self):
        self._semer_liste(3)
        Calepinage.objects.filter(pk=Calepinage.objects.order_by('pk').first().pk).update(
            devis=None, dernier_verdict={'a_regler': 0, 'bloquants': 0, 'empreinte': 'a' * 64})
        for suffixe, attendu in (('', 3), ('?statut=brouillon', 3), ('?statut=valide', 0),
                                 ('?etape_commerciale=pret_a_envoyer', 1),
                                 ('?statut=brouillon&etape_commerciale=brouillon', 2)):
            with CaptureQueriesContext(connection) as capture:
                donnees = self.api.get(LISTE + suffixe).data
            self.assertEqual((donnees['count'], len(donnees['results'])), (attendu, attendu), suffixe)
            self.assertEqual(donnees['compteurs_statut']['tous'], 3, suffixe)
            self.assertFalse([q for q in capture.captured_queries if 'COUNT(*)' in q['sql']], suffixe)
        page = self.api.get(LISTE + '?page_size=2&page=2').data
        self.assertEqual((page['count'], len(page['results'])), (3, 1))
        self.assertEqual(self.api.get(LISTE + '?page_size=2&page=3').status_code, 404)

    def test_le_pire_cas_page_simulee_et_produit_au_devis_tient_le_plafond(self):
        produit = Produit.objects.create(
            company=self.company, nom='Panneau témoin 710 W', sku='CALX390-PIRE',
            prix_achat=Decimal('1'), prix_vente=Decimal('1000'))

        def devis_avec_produit():
            devis = self._devis()
            LigneDevis.objects.filter(devis=devis).update(produit=produit)
            return devis

        for _ in range(3):
            semer_file_simulee(self, devis_avec_produit)
        _lire_liste(self)  # caches de processus
        cache.clear()
        lignes, capture = _lire_liste(self)
        self.assertEqual(len(lignes), 24)
        self.assertLessEqual(len(capture.captured_queries), budget_du_manifeste(LISTE)[0],
                             '\n'.join(q['sql'][:200] for q in capture.captured_queries))

    def test_une_page_de_50_lignes_tient_le_plafond_sans_composer_ni_mettre_en_file(self):
        """ACAL2173 — 50 lignes, une sur deux liée à un devis brouillon, des simulations à jour, périmées ou
        absentes : sous le plafond du manifeste, aucun devis composé, aucune tâche mise en file."""
        from celery import Celery
        from celery.app.task import Task

        from apps.calepinage.services import devis_apercu, equipements

        rang = []

        def un_sur_deux():
            rang.append(1)
            return self._devis() if len(rang) % 2 else None

        for _ in range(7):
            semer_file_simulee(self, un_sur_deux)
        fraiche = next(ligne for ligne in _lire_liste(self)[0] if ligne['production_kwh_an'])['id']
        self.assertTrue(ranger_nature(Calepinage.objects.get(pk=fraiche), NATURE_SIMULATION_PERIMEE))
        cache.clear()
        with mock.patch.object(Task, 'apply_async') as file_, mock.patch.object(Celery, 'send_task') as envoi, \
                mock.patch.object(devis_apercu, '_apercu_complet', wraps=devis_apercu._apercu_complet) as apercu, \
                mock.patch.object(equipements, 'composition_a_blanc',
                                  wraps=equipements.composition_a_blanc) as composition, \
                self.captureOnCommitCallbacks(execute=True), CaptureQueriesContext(connection) as capture:
            reponse = self.api.get(LISTE, {'page_size': 50})
        self.assertEqual(reponse.status_code, 200)
        lignes = reponse.data['results']
        self.assertEqual(len(lignes), 50)
        self.assertEqual(sum(1 for ligne in lignes if ligne['devis']), 25)
        natures = {ligne['production_nature'] for ligne in lignes}
        self.assertEqual(natures, {None, 'simulation_non_verifiee', 'simulation_perimee'})
        jugee = next(ligne for ligne in lignes if ligne['id'] == fraiche)  # verdict rangé, lu avec la ligne
        self.assertEqual((jugee['production_nature'], jugee['production_kwh_an']), ('simulation_perimee', None))
        self.assertEqual([espion.call_count for espion in (file_, envoi, apercu, composition)], [0, 0, 0, 0])
        self.assertLessEqual(len(capture.captured_queries), budget_du_manifeste(LISTE)[0])

    def test_lot90_la_page_de_50_coute_autant_a_300_dossiers_qu_a_60(self):
        """Lot 90, A45 (ACAL2173) — la page de 50 lignes ne coûte pas plus de requêtes quand la société grandit,
        sur aucune page, simulations anciennes (sans ``onduleur_retenu``) comprises."""
        modeles = semer_file_simulee(self, self._devis)
        for modele in modeles[:2]:
            modele.resultat.get('simulation', {}).pop('onduleur_retenu', None)

        def grossir(jusqu_a):
            manque = jusqu_a - Calepinage.objects.filter(company=self.company).count()
            Calepinage.objects.bulk_create([Calepinage(
                company=self.company, lead_id=modele.lead_id, titre='Copie %d' % rang, roof_layout=modele.roof_layout,
                devis=self._devis() if rang % 2 else None, resultat=modele.resultat)
                for rang, modele in ((rang, modeles[rang % len(modeles)]) for rang in range(manque))])

        def requetes(page):
            cache.clear()
            with CaptureQueriesContext(connection) as capture:
                reponse = self.api.get(LISTE, {'page_size': 50, 'page': page})
            self.assertEqual((reponse.status_code, len(reponse.data['results'])), (200, 50))
            return len(capture.captured_queries)
        grossir(60)
        requetes(1)  # caches de processus
        a_60 = requetes(1)
        grossir(300)
        a_300 = [requetes(page) for page in (1, 3, 6)]
        self.assertLessEqual(max(a_300), a_60)
        self.assertLessEqual(max(a_300), budget_du_manifeste(LISTE)[0])

    def test_lot90_cinquante_simulations_lourdes_ne_sont_ouvertes_qu_une_fois_chacune(self):
        """Lot 90, A5 (ACAL2173) — le nombre de requêtes était borné, pas leur COÛT : une seule requête
        décompressait douze fois la série horaire de chaque ligne simulée. Ce qui est lu sur le disque par la
        page (blocs de 8 Ko, mesurés par PostgreSQL) dit combien de fois chacun est ouvert. Ces simulations
        n'ont pas la clé ``onduleur_retenu`` (anciennes) : la liste ne compose rien pour elles non plus."""
        import random

        from apps.calepinage.services import devis_apercu

        hasard = random.Random(90)
        serie = [{'t': heure, 'p_kw': round(hasard.random() * 9, 4), 'g': round(hasard.random() * 900, 2)}
                 for heure in range(8760)]
        for rang in range(50):
            Calepinage.objects.create(
                company=self.company, lead_id=self.lead.pk, titre='Lourd %d' % rang, roof_layout=LAYOUT,
                layout_hash='%064d' % rang, resultat={
                    'production': {'total': {'p50_kwh': 12000 + rang, 'kwc': 13.5}, 'serie_horaire': serie},
                    'pose': {'total_modules': 19, 'kwc': 13.5},
                    'simulation': {'hash_entree': 'a' * 64, 'calcule_le': '2026-12-01T10:00:00Z'}})
        cache.clear()
        with mock.patch.object(devis_apercu, '_apercu_complet') as apercu, \
                CaptureQueriesContext(connection) as capture:
            reponse = self.api.get(LISTE, {'page_size': 50})
        apercu.assert_not_called()
        servies = {ligne['production_kwh_an'] for ligne in reponse.data['results']}
        self.assertEqual(servies, {12000 + rang for rang in range(50)})
        lus = 0
        ranges = Calepinage.objects.aggregate(
            octets=Sum(Func(F('resultat'), function='pg_column_size', output_field=BigIntegerField())))['octets'] / 8192
        with connection.cursor() as curseur:
            for requete in capture.captured_queries:
                if requete['sql'].startswith('SELECT') and 'resultat' in requete['sql']:
                    curseur.execute('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + requete['sql'])
                    plan = curseur.fetchone()[0]
                    plan = (json.loads(plan) if isinstance(plan, str) else plan)[0]['Plan']
                    lus += plan['Shared Hit Blocks'] + plan['Shared Read Blocks']
        self.assertGreater(ranges, 500)  # des résultats lourds, sinon la mesure ne dit rien
        self.assertGreater(lus, 0)
        # Une ouverture coûte environ 2,5 blocs par bloc rangé (données et index) ; la version d’avant : 14,6.
        self.assertLess(lus, 4 * ranges)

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
#: ``->`` / ``->>`` / ``#>``, ou par ``JSON_EXTRACT`` / ``JSON_TYPE`` sous SQLite : celles-là ne
#: transfèrent que la clé).
_RESULTAT_ENTIER = re.compile(r'(?<!JSON_EXTRACT\()(?<!JSON_TYPE\()"calepinage_calepinage"\."resultat"(?!\s*(?:->|#>))')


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

    def _lire_a_froid(self):
        """Le PREMIER affichage de la liste : aucun résumé de ligne en cache."""
        from django.core.cache import cache

        cache.clear()
        return _lire_liste(self)

    def test_a2_la_liste_simulee_ne_grandit_pas_avec_les_lignes(self):
        """Lot 73 (E1) — la LISTE des calepinages dont la simulation est rangée : même nombre de requêtes à 8 et
        à 16 lignes au premier affichage, une de moins au suivant (les documents ne sont plus lus), aucun champ
        lourd servi, les mêmes lignes à froid et à chaud (témoin : sans préchargement, le compte grandit)."""
        from apps.calepinage.services import lecture_liste

        semer_file_simulee(self, self._devis)
        _lire_liste(self)  # à blanc : caches de processus
        lignes_8, capture_8 = self._lire_a_froid()
        semer_file_simulee(self, self._devis)
        lignes_16, capture_16 = self._lire_a_froid()
        chaudes, capture_chaude = _lire_liste(self)
        self.assertLessEqual(len(capture_16.captured_queries), budget_du_manifeste(LISTE)[0])
        self.assertEqual((len(lignes_8), len(lignes_16)), (8, 16))
        natures = {ligne['production_nature'] for ligne in lignes_16}
        self.assertTrue({'simulation_non_verifiee', 'simulation_perimee'} <= natures, natures)
        for ligne in lignes_16:
            self.assertFalse({'resultat', 'roof_layout', 'custom_data'} & set(ligne), sorted(ligne))
        self.assertEqual(len(capture_16.captured_queries), len(capture_8.captured_queries))
        self.assertEqual(len(capture_chaude.captured_queries), len(capture_16.captured_queries) - 1)
        self.assertEqual(chaudes, lignes_16)
        self.assertEqual(_resultat_entier_charge(capture_16), 0)
        with mock.patch.object(lecture_liste, 'precharger_la_page'):  # mutant : rien de préchargé
            _sans, capture_sans = self._lire_a_froid()
        self.assertGreater(len(capture_sans.captured_queries), len(capture_16.captured_queries) + 8)

    def test_a3_une_saisie_ou_un_reglage_change_perime_la_ligne_a_la_lecture_suivante(self):
        """La liste compare les empreintes par partie rangées par la simulation à celles des saisies du jour : une
        perte, une entrée électrique, un onduleur désigné, un raccordement ou un réglage de la société changés se
        voient à la lecture SUIVANTE, sans attendre un cache, et la ligne n'est plus périmée quand la saisie revient."""
        from apps.calepinage.services import lecture_liste
        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.calepinage.services.raccordement import CLE_SAISIE

        from .acal_livrables_helpers import _reglages_du_cas

        calepinages = semer_file_simulee(self, self._devis)
        pk = calepinages[0].pk
        origine = Calepinage.objects.get(pk=pk)
        entree = origine.resultat[CLE_ENTREE]

        def nature():
            lignes, capture = _lire_liste(self)
            self.assertEqual(_resultat_entier_charge(capture), 0)
            return next(ligne['production_nature'] for ligne in lignes if ligne['id'] == pk)

        def reglages_changes(calepinage):
            reglages = _reglages_du_cas(calepinage)
            reglages['simulation'] = {**reglages['simulation'],
                                      'temoin_lot73': {'valeur': 1, 'source': 'essai', 'reference': ''}}
            return reglages

        self.assertEqual(nature(), lecture_liste.NATURE_SIMULATION_NON_VERIFIEE)
        for nom, change in {
                'pertes': {'pertes': [{'poste': 'salissure', 'valeur': 4.0}]},
                'electrique': {'resultat': {**origine.resultat, CLE_ENTREE: {**entree, 'temperature_min_c': -7.0}}},
                'onduleur': {'resultat': {**origine.resultat, CLE_ENTREE: {**entree, 'onduleur_produit': 987654}}},
                'raccordement': {'resultat': {**origine.resultat, CLE_SAISIE: {'cos_phi': 0.95}}}}.items():
            with self.subTest(nom):
                Calepinage.objects.filter(pk=pk).update(**change)
                self.assertEqual(nature(), NATURE_SIMULATION_PERIMEE)
                Calepinage.objects.filter(pk=pk).update(resultat=origine.resultat, pertes=origine.pertes)
                self.assertEqual(nature(), lecture_liste.NATURE_SIMULATION_NON_VERIFIEE)
        with mock.patch('apps.calepinage.services.electrique.parametres_societe', side_effect=reglages_changes):
            self.assertEqual(nature(), NATURE_SIMULATION_PERIMEE)

    def test_a4_la_ligne_perimee_par_la_pose_n_est_pas_jugee(self):
        """Lot 73 (E2) — une ligne déjà périmée par sa POSE (empreinte de pose rangée qui n'est plus celle du
        document) reste « simulation périmée » sans que ses parties soient comparées ; les autres le sont."""
        from apps.calepinage.services import lecture_liste
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE

        calepinages = semer_file_simulee(self, self._devis)
        frais = [c.pk for c, cas in zip(calepinages, CAS_FILE_SIMULEE) if cas == 'frais']
        posee_ailleurs = frais[-1]
        resultat = dict(Calepinage.objects.get(pk=posee_ailleurs).resultat, **{CLE_EMPREINTE_POSE: 'f' * 64})
        Calepinage.objects.filter(pk=posee_ailleurs).update(resultat=resultat, layout_hash='a' * 64)
        with mock.patch.object(lecture_liste, '_parties_du_jour', wraps=lecture_liste._parties_du_jour) as juge:
            lignes, _capture = _lire_liste(self)
        jugees = {appel.args[0].pk for appel in juge.call_args_list}
        self.assertEqual(jugees & set(frais), set(frais[:-1]))
        natures = {ligne['id']: ligne['production_nature'] for ligne in lignes}
        self.assertEqual([natures[pk] for pk in frais],
                         [lecture_liste.NATURE_SIMULATION_NON_VERIFIEE] * (len(frais) - 1)
                         + [NATURE_SIMULATION_PERIMEE])

    def _produits_reels(self, company, etiquette):
        """Un module et un onduleur RÉELS (produit + fiche technique) de ``company`` : ``{rôle: pk}``."""
        from apps.stock.models import FicheTechnique, Produit

        produits = {}
        for role, champs in (('module', {'vmp_v': 41.4, 'voc_v': 49.3, 'isc_a': 18.59, 'imp_a': 17.59,
                                         'pmax_wc': 710.0}),
                             ('onduleur', {'ond_n_mppt': 2, 'ond_mppt_v_min': 160.0, 'ond_mppt_v_max': 950.0,
                                           'ond_v_max_abs': 1100.0, 'ond_i_max_mppt_a': 26.0,
                                           'ond_ac_kw': 10.0, 'ond_phases': 3})):
            produit = Produit.objects.create(
                company=company, sku='LOT69-%s-%s' % (role, etiquette),
                nom='Témoin lot 69 %s %s' % (role, etiquette),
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

    def test_a5_le_premier_affichage_ne_compose_rien(self):
        """Au PREMIER affichage (cache vide), 8 puis 16 lignes SANS devis ni onduleur désigné, dont des leads à la
        conception rangée périmée : aucune composition, aucune empreinte de simulation du jour, aucun calcul mis en
        file, ni catalogue ni conception lus, et le même nombre de requêtes."""
        from apps.calepinage.services import devis_apercu, electrique
        from apps.crm.models import Lead

        from .test_acal_cible_lead import ranger_conception
        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(electrique.enregistrer_fournisseur_temperatures,
                        electrique.enregistrer_fournisseur_temperatures(_tmy_rejoue))
        produits = self._produits_reels(self.company, 'a5')

        def semer(etiquette):
            self._semer_libres(produits, 8, etiquette)
            for lead in Lead.objects.filter(company=self.company, nom__startswith='Réelle %s-' % etiquette)[:3]:
                ranger_conception(lead=lead, nb=19, watt=710)  # empreinte 'c' * 64 : périmée au jour

        def lire():
            with mock.patch.object(devis_apercu, '_apercu_complet') as compose, \
                    mock.patch.object(electrique, '_entrees_de_simulation') as empreinte, \
                    mock.patch('apps.ventes.conception.receivers.mettre_en_file') as file:
                lignes, capture = self._lire_a_froid()
            self.assertEqual((compose.call_count, empreinte.call_count, file.call_count), (0, 0, 0))
            return lignes, capture

        semer('a5-8')
        _lire_liste(self)  # à blanc : caches de processus
        lignes_8, capture_8 = lire()
        semer('a5-16')
        lignes_16, capture_16 = lire()
        self.assertLessEqual(len(capture_16.captured_queries), budget_du_manifeste(LISTE)[0])
        self.assertEqual((len(lignes_8), len(lignes_16)), (8, 16))
        self.assertEqual(len(capture_16.captured_queries), len(capture_8.captured_queries))
        for table in ('"stock_produit"', '"stock_fichetechnique"', '"ventes_conceptionlead"'):
            self.assertFalse([requete for requete in capture_16.captured_queries if table in requete['sql']], table)

    def test_a9_une_ecriture_se_voit_a_la_lecture_suivante(self):
        """R3 — le résumé rangé d'une ligne est tenu par l'empreinte de ce qu'il résume : une écriture du document,
        d'une ligne du devis lié ou de la pose simulée, même par ``update()`` (ni signal ni ``updated_at``), se voit
        à la lecture SUIVANTE ; sans écriture, le document n'est pas relu."""
        import copy

        from apps.calepinage.services import mesures

        self._semer_reelles(self._produits_reels(self.company, 'a9'), 2, 'a9')
        ligne, voisine = Calepinage.objects.filter(company=self.company).order_by('pk')

        def servie():
            with mock.patch.object(mesures, 'mesures_du_document', wraps=mesures.mesures_du_document) as lit:
                lignes, _capture = _lire_liste(self)
            return {servie['id']: servie for servie in lignes}, lit.call_count

        servie()
        avant, documents_lus = servie()
        self.assertEqual(documents_lus, 0)
        pose = copy.deepcopy(ligne.roof_layout)
        pose['zones'][0]['geometry']['count'] += 5
        Calepinage.objects.filter(pk=ligne.pk).update(roof_layout=pose)
        apres, _lus = servie()
        self.assertEqual(apres[ligne.pk]['layout_nb_panneaux'], avant[ligne.pk]['layout_nb_panneaux'] + 5)
        self.assertEqual(apres[voisine.pk], avant[voisine.pk])
        Devis.objects.filter(pk=voisine.devis_id).update(roof_layout=copy.deepcopy(voisine.roof_layout))
        poses = avant[voisine.pk]['layout_nb_panneaux']
        LigneDevis.objects.filter(devis_id=voisine.devis_id).update(quantite=Decimal(poses))
        accordee, _lus = servie()
        self.assertIs(accordee[voisine.pk]['layout_stale'], False)
        LigneDevis.objects.filter(devis_id=voisine.devis_id).update(quantite=Decimal(poses + 2))
        changee, _lus = servie()
        self.assertIs(changee[voisine.pk]['layout_stale'], True)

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
            lignes_8, capture_8 = self._lire_a_froid()
            semer('a20-deux')
            lignes_16, capture_16 = self._lire_a_froid()
        self.assertEqual((len(lignes_8), len(lignes_16), compose.call_count), (8, 16, 0))
        self.assertEqual({ligne['production_nature'] for ligne in lignes_16}, {'simulation_perimee'})
        self.assertEqual(len(capture_16.captured_queries), len(capture_8.captured_queries))

    def _semer_libres(self, produits, nombre, etiquette):
        """``nombre`` lignes réelles SANS devis lié ni onduleur désigné. Rend leurs pk, dans l'ordre des leads."""
        import copy

        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.crm.models import Lead

        self._semer_reelles(produits, nombre, etiquette)
        leads = Lead.objects.filter(company=self.company, nom__startswith='Réelle %s-' % etiquette).order_by('pk')
        lignes = list(Calepinage.objects.filter(company=self.company, lead_id__in=[lead.pk for lead in leads]))
        for ligne in lignes:
            resultat = copy.deepcopy(ligne.resultat)
            resultat[CLE_ENTREE] = {k: v for k, v in resultat[CLE_ENTREE].items() if k != 'onduleur_produit'}
            Calepinage.objects.filter(pk=ligne.pk).update(devis=None, resultat=resultat)
        return [ligne.pk for ligne in sorted(lignes, key=lambda ligne: ligne.lead_id)]

    def test_a19_la_vraie_simulation_range_l_onduleur_retenu_et_ses_entrees(self):
        """Le VRAI ``simuler_calepinage`` (seule la composition de l'aperçu est doublée : elle prend l'onduleur
        réel de la ligne) range dans l'en-tête l'onduleur retenu, celui du devis, l'empreinte de ses entrées,
        ``brouillon`` faux, et AUCUNE provenance (personne ne la lit). La liste sert alors le P50 rangé, non vérifié
        et daté, sans composer ; une perte changée ensuite le dit périmé, sans P50. Réglages : le mode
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
        with mock.patch('apps.calepinage.services.electrique.parametres_societe', side_effect=_reglages_du_cas), \
                mock.patch.object(devis_apercu, '_apercu_complet') as compose:
            (fraiche,), _capture = self._lire_a_froid()
            Calepinage.objects.filter(pk=pk).update(pertes=[{'poste': 'salissure', 'valeur': 4.0}])
            (changee,), _capture = _lire_liste(self)
        self.assertEqual(compose.call_count, 0)
        self.assertEqual((fraiche['production_nature'], fraiche['production_kwh_an'],
                          fraiche['production_calculee_le']),
                         ('simulation_non_verifiee', int(round(ligne.resultat['production']['total']['p50_kwh'])),
                          ligne.resultat[CLE_SIMULATION]['calcule_le']))
        self.assertEqual((changee['production_nature'], changee['production_kwh_an']), ('simulation_perimee', None))

    def test_a21_la_liste_repete_le_verdict_rendu_a_l_ouverture_du_dossier(self):
        """Fiche technique changée en masse (``update()``, aucun signal) : jusqu'à la passe de nuit la liste sert le
        P50 non vérifié avec sa date. Le dossier ouvert (``GET resultat/``, le vrai) dit la simulation périmée : la
        liste le répète, sans requête de plus, pour CETTE simulation, dans CETTE société ; la fiche revenue et le
        dossier rouvert lèvent le verdict, une
        nouvelle simulation n'en hérite pas, et une variante évaluée ne range rien."""
        from unittest.mock import patch

        from apps.calepinage.services import lecture_liste
        from apps.calepinage.services.electrique import CLE_SIMULATION, enregistrer_fournisseur_temperatures
        from apps.stock.models import FicheTechnique

        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        produits = self._produits_reels(self.company, 'a21')
        self._semer_reelles(produits, 1, 'a21')
        pk = Calepinage.objects.get(titre='Réelle 0').pk
        ranger_la_simulation_du_jour(pk)
        variante = creer_variante(Calepinage.objects.get(pk=pk), nom='V', roof_layout=LAYOUT, resultat={})
        p50 = int(round(Calepinage.objects.get(pk=pk).resultat['production']['total']['p50_kwh']))
        module = FicheTechnique.objects.filter(produit_id=produits['module'])

        def carte():
            (ligne,), capture = _lire_liste(self)
            return (ligne['production_nature'], ligne['production_kwh_an']), len(capture.captured_queries)

        def ouvrir(**parametres):
            reponse = self.api.get(_url(RESULTAT, pk), parametres)
            self.assertEqual(reponse.status_code, 200, reponse.data)
            return reponse.data['simulation_perimee']

        non_verifiee, perimee = ('simulation_non_verifiee', p50), ('simulation_perimee', None)
        self.assertFalse(ouvrir())
        self.assertEqual(carte()[0], non_verifiee)  # jugée à jour à l'instant, jamais promise pour la suite
        module.update(noct_c=Decimal('51'), temp_coeff_pmax_pct_c=Decimal('-0.45'))
        _servie, requetes = carte()
        self.assertEqual(_servie, non_verifiee)
        ouvrir(variante=variante.pk)
        self.assertEqual(carte()[0], non_verifiee)
        self.assertTrue(ouvrir())
        self.assertEqual(carte(), (perimee, requetes))
        with patch.object(lecture_liste, '_nature_jugee', return_value=None):  # mutant : verdict oublié
            self.assertEqual(carte()[0], non_verifiee)
        module.update(noct_c=None, temp_coeff_pmax_pct_c=None)
        self.assertFalse(ouvrir())
        self.assertEqual(carte()[0], non_verifiee)
        module.update(noct_c=Decimal('51'), temp_coeff_pmax_pct_c=Decimal('-0.45'))
        self.assertTrue(ouvrir())
        ligne = Calepinage.objects.get(pk=pk)
        ligne.resultat[CLE_SIMULATION]['calcule_le'] = '2026-12-01T08:00:00Z'  # simulée de nouveau
        Calepinage.objects.filter(pk=pk).update(resultat=ligne.resultat)
        self.assertEqual(carte()[0], non_verifiee)

    # ── Lot 73 — ce que la liste sert MAINTENANT après un changement qu'elle ne voit pas ────────
    def _ligne_simulee_du_jour(self, etiquette, produits=None, **du_lead):
        """Une ligne réelle SANS devis ni onduleur désigné, sur un catalogue que la composition RÉELLE classe,
        lead résidentiel monophasé sans batterie (sauf ``du_lead``), simulée sur les entrées du jour."""
        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures
        from apps.crm.models import Lead

        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        pk, = self._semer_libres(produits or _catalogue_composable(self.company, etiquette), 1, etiquette)
        lead = Lead.objects.filter(pk=Calepinage.objects.get(pk=pk).lead_id)
        lead.update(**{'raccordement': 'monophase', 'type_installation': 'residentiel',
                       'batterie_souhaitee': 'sans', **du_lead})
        self.assertFalse(self._ranger_et_ouvrir(pk))  # précondition : le dossier la dit à jour
        return pk, lead

    def _ouvrir_le_dossier(self, pk):
        reponse = self.api.get(_url(RESULTAT, pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data['simulation_perimee']

    def _ranger_et_ouvrir(self, pk):
        ranger_la_simulation_du_jour(pk)
        return self._ouvrir_le_dossier(pk)

    def _ecrire(self, ecriture):
        """Une écriture de production et le jugement qu'elle met en file, joué sur place. Rend les tâches parties."""
        from apps.calepinage.tasks import juger_simulations_calepinage

        parties = []

        def partir(kwargs=None, **_options):
            parties.append(kwargs)
            juger_simulations_calepinage(**kwargs)

        with mock.patch.object(juger_simulations_calepinage, 'apply_async', side_effect=partir), \
                self.captureOnCommitCallbacks(execute=True):
            ecriture()
        return parties

    def _carte(self, pk):
        """``(nature, P50, date)`` de la ligne : la lecture ne compose rien et ne met rien en file."""
        from apps.calepinage.services import devis_apercu
        from apps.calepinage.tasks import juger_simulations_calepinage

        with mock.patch.object(devis_apercu, '_apercu_complet') as compose, \
                mock.patch.object(juger_simulations_calepinage, 'apply_async') as jugement, \
                mock.patch('apps.ventes.conception.receivers.mettre_en_file') as relance:
            lignes, capture = _lire_liste(self)
        self.assertEqual((compose.call_count, jugement.call_count, relance.call_count), (0, 0, 0))
        self.assertLessEqual(len(capture.captured_queries), budget_du_manifeste(LISTE)[0])
        ligne = next(ligne for ligne in lignes if ligne['id'] == pk)
        return tuple(ligne[cle] for cle in ('production_nature', 'production_kwh_an', 'production_calculee_le'))

    def _perimee_des_l_ecriture(self, pk, ecriture):
        """D-ACAL-395 — avant : P50 rangé et daté. Après l'écriture, sans ouvrir le dossier : la ligne dit
        « périmée », sans P50 ni date, et c'est le verdict que l'ouverture rend. Mutant : jugement non rangé."""
        from apps.calepinage.services import lecture_liste
        from apps.calepinage.services.electrique import CLE_SIMULATION

        resultat = Calepinage.objects.get(pk=pk).resultat
        calcule_le = resultat[CLE_SIMULATION]['calcule_le']
        self.assertTrue(calcule_le)
        avant = ('simulation_non_verifiee', int(round(resultat['production']['total']['p50_kwh'])), calcule_le)
        self.assertEqual(self._carte(pk), avant)
        self.assertTrue(self._ecrire(ecriture), 'aucun jugement mis en file')
        self.assertEqual(self._carte(pk), ('simulation_perimee', None, None))
        with mock.patch.object(lecture_liste, '_nature_jugee', return_value=None):
            self.assertEqual(self._carte(pk), avant)
        self.assertTrue(self._ouvrir_le_dossier(pk))
        self.assertEqual(self._carte(pk), ('simulation_perimee', None, None))

    @staticmethod
    def _enregistrer(modele, filtre, **valeurs):
        """L'écriture d'un écran : ``save()`` (et son signal), pas ``update()``."""
        objet = modele.objects.get(**filtre)
        for nom, valeur in valeurs.items():
            setattr(objet, nom, valeur)
        objet.save()

    def test_a6_onduleur_repris_d_une_variante_la_ligne_reste_non_verifiee_et_datee(self):
        """Le marqueur « onduleur repris » ne change pas la saisie électrique que la liste compare : elle ne juge
        pas le matériel qui en découle (seam : la désignation dépend du marqueur, comme en production)."""
        import copy

        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.calepinage.services.variantes import CLE_ONDULEUR_REPRIS, onduleur_repris_valide

        from .acal_livrables_helpers import MATERIEL

        def materiel_selon_marqueur(company, donnees, calepinage=None, **_):
            materiel = copy.deepcopy(MATERIEL)
            if onduleur_repris_valide(getattr(calepinage, 'resultat', None)):
                materiel['designations'] = {**materiel['designations'], 'onduleur': 'Onduleur repris (témoin)'}
            return materiel

        pk = semer_file_simulee(self, self._devis)[0].pk
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', side_effect=materiel_selon_marqueur):
            resultat = Calepinage.objects.get(pk=pk).resultat
            resultat[CLE_ENTREE] = {**resultat[CLE_ENTREE], 'onduleur_produit': 7}
            Calepinage.objects.filter(pk=pk).update(resultat=resultat)
            self.assertFalse(self._ranger_et_ouvrir(pk))
            resultat = Calepinage.objects.get(pk=pk).resultat
            resultat[CLE_ONDULEUR_REPRIS] = {'onduleur_produit': 7, 'provenance': 'original'}
            Calepinage.objects.filter(pk=pk).update(resultat=resultat)
            self.assertEqual(self._carte(pk)[0], 'simulation_non_verifiee')
            self.assertTrue(self._ouvrir_le_dossier(pk))
            self.assertEqual(self._carte(pk), ('simulation_perimee', None, None))

    def test_a16_onduleur_archive_au_catalogue_la_ligne_se_dit_perimee(self):
        from apps.stock.models import Produit

        produits = _catalogue_composable(self.company, 'a16')
        pk, _lead = self._ligne_simulee_du_jour('a16', produits)
        self._perimee_des_l_ecriture(
            pk, lambda: self._enregistrer(Produit, {'pk': produits['onduleur']}, is_archived=True))

    def test_a18_lead_passe_en_triphase_la_ligne_se_dit_perimee(self):
        from apps.crm.models import Lead

        pk, lead = self._ligne_simulee_du_jour('a18')
        self._perimee_des_l_ecriture(
            pk, lambda: self._enregistrer(Lead, {'pk': lead.get().pk}, raccordement='triphase'))

    def test_batterie_videe_du_stock_la_ligne_se_dit_perimee(self):
        """Une batterie à 0 en stock sort du vivier (``ventes.domain.catalogue._batterie_en_stock``) : le devis à
        deux options, réseau et hybride, n'en garde qu'une et l'onduleur retenu change (composition doublée, elle
        lit le vrai stock)."""
        from apps.calepinage.services import devis_apercu
        from apps.stock.models import Produit

        produits = _catalogue_composable(self.company, 'stock')
        batterie = Produit.objects.create(
            company=self.company, nom='Batterie lithium 5 kWh stock', sku='C69-batterie-stock',
            prix_achat=Decimal('1'), prix_vente=Decimal('9000'), quantite_stock=3)

        def composer(_calepinage, _options, ids=False):
            options = [{'onduleur_produit': produits['onduleur']}]
            if Produit.objects.get(pk=batterie.pk).quantite_stock > 0:
                options.append({'onduleur_produit': produits['tri']})
            return {'source': 'composition', 'options': options}, None

        with mock.patch.object(devis_apercu, '_apercu_complet', side_effect=composer):
            pk, _lead = self._ligne_simulee_du_jour('stock', produits)
            self._perimee_des_l_ecriture(
                pk, lambda: self._enregistrer(Produit, {'pk': batterie.pk}, quantite_stock=0))

    def test_lead_a_la_corbeille_la_ligne_se_dit_perimee(self):
        """Un lead à la corbeille ne se compose plus : l'onduleur du devis disparaît du matériel jugé."""
        pk, lead = self._ligne_simulee_du_jour('corbeille')
        self._perimee_des_l_ecriture(pk, lead.get().soft_delete)

    def test_catalogue_change_la_ligne_se_dit_perimee(self):
        """L'onduleur retenu perd son prix de vente : la composition RÉELLE ne le propose plus."""
        from apps.stock.models import Produit

        produits = _catalogue_composable(self.company, 'cat')
        pk, _lead = self._ligne_simulee_du_jour('cat', produits)
        self._perimee_des_l_ecriture(
            pk, lambda: self._enregistrer(Produit, {'pk': produits['onduleur']}, prix_vente=Decimal('0')))

    def test_materiel_change_sur_la_fiche_la_ligne_se_dit_perimee(self):
        from apps.stock.models import FicheTechnique

        produits = _catalogue_composable(self.company, 'fiche')
        pk, _lead = self._ligne_simulee_du_jour('fiche', produits)
        self._perimee_des_l_ecriture(pk, lambda: self._enregistrer(
            FicheTechnique, {'produit_id': produits['onduleur']}, ond_rendement_euro_pct=Decimal('91')))

    def test_onduleur_inchange_la_ligne_garde_son_p50_et_un_mouvement_de_stock_ne_rejuge_rien(self):
        from apps.calepinage.services import jugement_simulation
        from apps.stock.models import Produit

        produits = _catalogue_composable(self.company, 'meme')
        pk, _lead = self._ligne_simulee_du_jour('meme', produits)
        avant = self._carte(pk)
        self.assertTrue(self._ecrire(
            lambda: self._enregistrer(Produit, {'pk': produits['tri']}, prix_vente=Decimal('15000'))))
        self.assertEqual((self._carte(pk), self._ouvrir_le_dossier(pk)), (avant, False))
        with mock.patch.object(jugement_simulation, 'juger', wraps=jugement_simulation.juger) as juge:
            self._ecrire(lambda: self._enregistrer(Produit, {'pk': produits['tri']}, quantite_stock=99))
            self.assertEqual(juge.call_count, 0)
        # l'onduleur archivé puis revenu : le verdict suit dans les deux sens
        self._ecrire(lambda: self._enregistrer(Produit, {'pk': produits['onduleur']}, is_archived=True))
        self.assertEqual(self._carte(pk)[0], 'simulation_perimee')
        self._ecrire(lambda: self._enregistrer(Produit, {'pk': produits['onduleur']}, is_archived=False))
        self.assertEqual(self._carte(pk), avant)

    def test_sans_simulation_ni_pour_une_autre_societe_rien_n_est_juge(self):
        from apps.calepinage.services import jugement_simulation
        from apps.stock.models import Produit

        produits = _catalogue_composable(self.company, 'nu')
        ailleurs = _catalogue_composable(self.autre, 'autre')
        pk, _lead = self._ligne_simulee_du_jour('nu', produits)
        self.assertEqual(self._ecrire(
            lambda: self._enregistrer(Produit, {'pk': ailleurs['onduleur']}, is_archived=True)), [])
        self.assertEqual(list(jugement_simulation.simulees(self.autre, calepinage_id=pk)), [])
        Calepinage.objects.filter(pk=pk).update(resultat={}, jugement_simulation=None)
        self._ecrire(lambda: self._enregistrer(Produit, {'pk': produits['onduleur']}, is_archived=True))
        self.assertIsNone(Calepinage.objects.get(pk=pk).jugement_simulation)
        self.assertEqual(self._carte(pk), (None, None, None))

    def test_la_reprise_est_a_blanc_par_defaut_puis_idempotente(self):
        from io import StringIO

        from django.core.management import call_command

        from apps.stock.models import Produit

        produits = _catalogue_composable(self.company, 'reprise')
        pk, _lead = self._ligne_simulee_du_jour('reprise', produits)
        Produit.objects.filter(pk=produits['onduleur']).update(is_archived=True)  # en masse : aucun signal
        Calepinage.objects.filter(pk=pk).update(jugement_simulation=None)
        avant = _valeurs(Calepinage.objects.get(pk=pk))

        def jouer(*options):
            sortie = StringIO()
            call_command('juger_simulations_rangees', '--company-id', str(self.company.pk), *options, stdout=sortie)
            return sortie.getvalue()

        ligne = '%s,%s,jamais jugée,simulation_perimee' % (self.company.pk, pk)
        self.assertIn(ligne, jouer())
        self.assertEqual(_valeurs(Calepinage.objects.get(pk=pk)), avant)
        self.assertEqual(self._carte(pk)[0], 'simulation_non_verifiee')
        self.assertIn(ligne, jouer('--appliquer'))
        self.assertEqual(self._carte(pk)[0], 'simulation_perimee')
        self.assertIn('0 verdict(s)', jouer('--appliquer'))
        apres = _valeurs(Calepinage.objects.get(pk=pk))
        apres['jugement_simulation'] = avant['jugement_simulation']
        self.assertEqual(apres, avant)  # ni résultat, ni date, ni version

    def test_lot93_dix_dossiers_la_reprise_rend_a_la_liste_le_verdict_du_dossier_ouvert(self):
        """Lot 93, P1 (ACAL2173) — l'état d'avant la mise en ligne : quatre dossiers périmés jamais jugés (la liste sert
        leur kWh), deux à jour jugés périmés à tort, deux à jour, deux jamais simulés. Après la reprise, la liste dit de
        chacun ce que le dossier dit à l'ouverture, sans kWh périmé, et n'écrit jamais « à jour »."""
        from io import StringIO

        from django.core.management import call_command

        from apps.calepinage.services.jugement_simulation import ranger_nature

        produits = _catalogue_composable(self.company, 'dix')
        dossiers = [self._ligne_simulee_du_jour('dix%d' % rang, produits) for rang in range(8)]
        jamais = self._semer_libres(produits, 2, 'dixnu')
        Calepinage.objects.filter(pk__in=jamais).update(resultat={}, jugement_simulation=None)
        for _pk, lead in dossiers[:4]:
            lead.update(raccordement='triphase')  # en masse : aucun signal, le verdict rangé reste l'ancien
        for pk, _lead in dossiers[4:6]:
            ranger_nature(Calepinage.objects.get(pk=pk), 'simulation_perimee')
        tous = [pk for pk, _lead in dossiers] + list(jamais)

        def liste():
            return {ligne['id']: (ligne['production_nature'], ligne['production_kwh_an'] is not None)
                    for ligne in _lire_liste(self)[0]}

        perimee, chiffree, vide = ('simulation_perimee', False), ('simulation_non_verifiee', True), (None, False)
        self.assertEqual([liste()[pk] for pk in tous], [chiffree] * 4 + [perimee] * 2 + [chiffree] * 2 + [vide] * 2)
        call_command('juger_simulations_rangees', '--company-id', str(self.company.pk), '--appliquer',
                     stdout=StringIO())
        servie = liste()
        self.assertEqual([servie[pk] for pk in tous], [perimee] * 4 + [chiffree] * 4 + [vide] * 2)
        self.assertEqual([bool(self._ouvrir_le_dossier(pk)) for pk in tous], [True] * 4 + [False] * 6)
        self.assertEqual(liste(), servie)  # ouvrir n'apprend plus rien à la liste

    def test_lot93_liste_et_resultat_rendent_le_meme_verdict(self):
        """Lot 93, G1 (ACAL2173) — même empreinte entière, mais un bloc rangé qui ne se lit plus comme le document (kWc
        arrondi autrement, compte de modules, empreinte de pose d'un ancien format) : le dossier dit « à jour », la
        liste disait « périmée » même après l'ouverture. Le verdict rangé l'emporte tant que rien n'est écrit."""
        def pose(**valeurs):
            return lambda resultat: resultat.update(pose=valeurs)

        def reglage(resultat):
            resultat['simulation']['parties']['reglages'] = 'autre'

        produits = _catalogue_composable(self.company, 'g1')
        cas = {'intact': (lambda resultat: None, False), 'kwc': (pose(kwc=999.99), False),
               'modules': (pose(total_modules=999), False),
               'empreinte de pose': (lambda r: r.update(empreinte_pose_simulee='ancien-format'), False),
               'version du calcul': (lambda r: r['simulation'].update(version_simulation='0', hash_entree='x'), True),
               'autre empreinte': (lambda r: r['simulation'].update(hash_entree='x'), True)}
        for rang, (nom, (changer, perimee)) in enumerate(cas.items()):
            with self.subTest(nom):
                pk, _lead = self._ligne_simulee_du_jour('g1%d' % rang, produits)
                resultat = Calepinage.objects.get(pk=pk).resultat
                changer(resultat)
                Calepinage.objects.filter(pk=pk).update(resultat=resultat, jugement_simulation=None)
                self.assertIs(bool(self._ouvrir_le_dossier(pk)), perimee)
                attendu = 'simulation_perimee' if perimee else 'simulation_non_verifiee'
                self.assertEqual(self._carte(pk)[0], attendu)
                self.assertIs(self._carte(pk)[1] is None, perimee)
        # Un verdict « à jour » ne couvre pas ce qui change après lui : réglage de la société, pose redessinée.
        pk, _lead = self._ligne_simulee_du_jour('g1fin', produits)
        resultat = Calepinage.objects.get(pk=pk).resultat
        reglage(resultat)
        Calepinage.objects.filter(pk=pk).update(resultat=resultat)
        self.assertEqual(self._carte(pk)[0], 'simulation_perimee')
        pk, _lead = self._ligne_simulee_du_jour('g1pose', produits)
        ligne = Calepinage.objects.get(pk=pk)
        ligne.resultat['empreinte_pose_simulee'] = 'pose-1'
        Calepinage.objects.filter(pk=pk).update(resultat=ligne.resultat, layout_hash='pose-1')
        self.assertFalse(self._ouvrir_le_dossier(pk))
        self.assertEqual(self._carte(pk)[0], 'simulation_non_verifiee')
        Calepinage.objects.filter(pk=pk).update(layout_hash='autre-pose')
        self.assertEqual(self._carte(pk)[0], 'simulation_perimee')

    def test_lot93_deux_nuits_coupees_couvrent_tous_les_dossiers(self):
        """Lot 93, N1 — la passe de nuit coupée par sa durée reprend APRÈS le dernier dossier vu : nuit 1 les premiers,
        nuit 2 les suivants, aucun oublié. Un dossier trop long est sauté sans revenir en tête ; une société qui prend
        toute la nuit n'empêche pas l'autre ; un jugement ciblé (un lead) ne déplace pas le repère."""
        from celery.exceptions import SoftTimeLimitExceeded

        from apps.calepinage.services import jugement_simulation as jugement
        from apps.calepinage.tasks import juger_simulations_calepinage
        from testkit.factories import CompanyFactory

        def semer(company, nombre):
            client = Client.objects.create(company=company, nom='N1')
            pks = [Calepinage.objects.create(company=company, client=client, titre='N1 %d' % rang).pk
                   for rang in range(nombre)]
            Calepinage.objects.filter(pk__in=pks).update(resultat={'simulation': {'hash_entree': 'n1'}})
            return pks

        autre = CompanyFactory()
        a, b, c, d, e = semer(self.company, 5)
        f, g = semer(autre, 2)
        vus = []

        def nuit(duree, **options):
            """Une passe que la borne de temps coupe après ``duree`` dossiers."""
            vus.clear()

            def nature(calepinage):
                if len(vus) >= duree:
                    raise SoftTimeLimitExceeded()
                vus.append(calepinage.pk)
                if calepinage.pk == b:
                    raise jugement.DossierTropLong()
                return 'a_jour'

            with mock.patch.object(jugement, '_nature_du_jour', nature), \
                    mock.patch.object(juger_simulations_calepinage, 'apply_async'):  # la suite en file s'est perdue
                try:
                    juger_simulations_calepinage(**options)
                except SoftTimeLimitExceeded:
                    pass
            return list(vus)

        cache.clear()
        self.addCleanup(cache.clear)
        self.assertEqual(nuit(3), [a, b, c])
        self.assertEqual(nuit(9), [f, g, d, e, a, b, c])  # l'autre société d'abord, puis la suite de la première
        cache.clear()
        seule = {'company_id': self.company.pk}
        self.assertEqual(nuit(3, **seule), [a, b, c])
        self.assertEqual(nuit(1, portee={'calepinage_id': a}, **seule), [a])
        self.assertEqual(nuit(3, **seule), [d, e, a])
        self.assertEqual(nuit(3, **seule), [b, c, d])

    def test_lot93_une_passe_coupee_finit_son_tour_sans_attendre_la_nuit(self):
        """Lot 93, I1 (ACAL2173) — une passe coupée par sa durée remet en file le RESTE de son tour, et lui seul :
        avant, les dossiers non atteints gardaient leur ancien verdict jusqu'à l'écriture ou la nuit suivante. Les
        sociétés que la nuit n'a pas commencées partent aussi. Une passe qui n'avance pas ne se relance pas."""
        from celery.exceptions import SoftTimeLimitExceeded

        from apps.calepinage.services import jugement_simulation as jugement
        from apps.calepinage.tasks import juger_simulations_calepinage
        from testkit.factories import CompanyFactory

        def semer(company, nombre):
            client = Client.objects.create(company=company, nom='I1')
            pks = [Calepinage.objects.create(company=company, client=client, titre='I1 %d' % rang).pk
                   for rang in range(nombre)]
            Calepinage.objects.filter(pk__in=pks).update(resultat={'simulation': {'hash_entree': 'i1'}})
            return pks

        def tout_jouer(duree, **options):
            """La passe et ses suites, chacune coupée après ``duree`` dossiers : ``(tâches, dossiers vus)``."""
            vus, en_file, tours = [], [options], []
            while en_file and len(tours) < 20:
                kwargs, faits = en_file.pop(0), []

                def nature(calepinage, faits=faits):
                    if len(faits) >= duree:
                        raise SoftTimeLimitExceeded()
                    faits.append(calepinage.pk)
                    return 'a_jour'

                with mock.patch.object(jugement, '_nature_du_jour', nature), mock.patch.object(
                        juger_simulations_calepinage, 'apply_async',
                        side_effect=lambda kwargs=None, **_: en_file.append(kwargs)):
                    juger_simulations_calepinage(**kwargs)
                tours.append(kwargs)
                vus += faits
            return tours, vus

        cache.clear()
        self.addCleanup(cache.clear)
        a, b, c, d, e = semer(self.company, 5)
        seule = {'company_id': self.company.pk}
        tours, vus = tout_jouer(2, **seule)
        self.assertEqual((len(tours), vus), (3, [a, b, c, d, e]))  # un tour, chaque dossier une fois
        self.assertEqual(tours[1], dict(seule, portee={'reste': 3}))
        self.assertEqual(len(tout_jouer(0, **seule)[0]), 1)
        f, g = semer(CompanyFactory(), 2)
        tours, vus = tout_jouer(2)
        self.assertEqual(sorted(vus), [a, b, c, d, e, f, g])

    def test_lot93_la_reprise_ne_met_rien_en_file_et_n_ecrit_que_le_verdict(self):
        """Lot 93 (ACAL2173) — ``juger_simulations_rangees`` : à blanc, aucune écriture en base ; ``--appliquer``
        n'écrit que la colonne du verdict, sans signal. Ni l'une ni l'autre ne met une tâche en file, même pour un
        lead dont la conception n'a jamais été calculée ou est à refaire. Rejouée, elle n'écrit plus rien."""
        from io import StringIO

        from django.core.management import call_command

        from apps.ventes.models import ConceptionLead

        produits = _catalogue_composable(self.company, 'file')
        dossiers = [self._ligne_simulee_du_jour('file%d' % rang, produits) for rang in range(3)]
        dossiers[0][1].update(raccordement='triphase')
        ConceptionLead.objects.filter(lead_id=dossiers[1][1].get().pk).delete()

        def jouer(*options):
            cache.clear()  # aucun jeton « déjà en file » ne masque une mise en file
            sortie = StringIO()
            # La relance d'une conception est coupée pendant les tests : c'est sa demande, à la source, qui est épiée.
            with mock.patch('celery.app.task.Task.apply_async') as tache, \
                    mock.patch('apps.ventes.conception.receivers.mettre_en_file') as relance, \
                    self.captureOnCommitCallbacks() as en_file, CaptureQueriesContext(connection) as lues:
                call_command('juger_simulations_rangees', '--company-id', str(self.company.pk), *options, stdout=sortie)
            tache.assert_not_called()
            relance.assert_not_called()
            self.assertEqual(en_file, [])
            return sortie.getvalue().splitlines(), [
                q['sql'] for q in lues.captured_queries if q['sql'].split(None, 1)[0] in ('INSERT', 'UPDATE', 'DELETE')]

        blanc, ecritures = jouer()
        self.assertEqual(ecritures, [])
        self.assertIn('à ranger (rien écrit)', blanc[-1])
        self.assertGreater(len(blanc), 2)
        applique, ecritures = jouer('--appliquer')
        self.assertEqual(applique[:-1], blanc[:-1])  # la liste à blanc dit exactement ce qui sera rangé
        self.assertTrue(ecritures)
        for sql in ecritures:
            self.assertRegex(sql, r'^UPDATE "calepinage_calepinage" SET "jugement_simulation" = .* WHERE ')
            self.assertEqual(sql.split(' WHERE ')[0].count('" = '), 1)
        self.assertEqual(jouer('--appliquer'), (['societe,calepinage,verdict_range,verdict_du_jour',
                                                 'total : 3 simulation(s) lue(s), 0 verdict(s) rangé(s)'], []))

    def test_lot93_la_commande_nomme_le_champ_qui_separe_la_liste_du_dossier(self):
        """Lot 93, I1 (ACAL2173) — ``comparer_verdicts_liste_resultat`` : seuls les dossiers en désaccord, les deux
        verdicts, le jugement que la liste relit et la partie de l'empreinte qui a changé. Aucune écriture, aucune
        tâche ; ``--ids`` borne la lecture ; un dossier ouvert ensuite n'est plus en désaccord."""
        import csv
        from io import StringIO

        from django.core.management import CommandError, call_command

        from apps.calepinage.services import simulation

        produits = _catalogue_composable(self.company, 'i1')
        accord, _lead = self._ligne_simulee_du_jour('i1a', produits)
        jamais, _lead = self._ligne_simulee_du_jour('i1b', produits)
        jugee, _lead = self._ligne_simulee_du_jour('i1c', produits)
        Calepinage.objects.filter(pk=jamais).update(jugement_simulation=None)
        for pk in (jamais, jugee):  # le matériel d'aujourd'hui n'est plus celui du calcul ; aucun signal n'est parti
            resultat = Calepinage.objects.get(pk=pk).resultat
            resultat['simulation']['parties']['materiel'] = 'autre'
            Calepinage.objects.filter(pk=pk).update(resultat=resultat)
        vrai = simulation.empreinte_et_parties

        def empreinte(calepinage, **lecture):
            du_jour, parties = vrai(calepinage, **lecture)
            return ('autre' if calepinage.pk in (jamais, jugee) else du_jour), parties

        def jouer(**options):
            sortie, fin = StringIO(), StringIO()
            with CaptureQueriesContext(connection) as capture, \
                    mock.patch.object(simulation, 'empreinte_et_parties', empreinte), \
                    mock.patch('celery.app.task.Task.apply_async') as en_file:
                call_command('comparer_verdicts_liste_resultat', company_id=self.company.pk, stdout=sortie, stderr=fin,
                             **options)
            en_file.assert_not_called()
            self.assertFalse([q['sql'] for q in capture.captured_queries
                              if q['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))])
            lues = csv.DictReader(StringIO(sortie.getvalue()))
            return {int(ligne['calepinage']): ligne for ligne in lues}, fin.getvalue()

        lignes, fin = jouer()
        self.assertEqual(set(lignes), {jamais, jugee})
        self.assertIn('3 simulation(s) lue(s), 2 désaccord(s), 0 erreur(s)', fin)
        for pk, range_ in ((jamais, 'jamais jugée'), (jugee, 'simulation_a_jour')):
            self.assertEqual((lignes[pk]['verdict_liste'], lignes[pk]['verdict_resultat'], lignes[pk]['jugement_range'],
                              lignes[pk]['champs_differents']),
                             ('simulation_non_verifiee', 'simulation_perimee', range_, 'materiel'))
            self.assertIn('périmée', lignes[pk]['motif'])
        self.assertEqual(set(jouer(ids=str(accord))[0]), set())
        with mock.patch.object(simulation, 'empreinte_et_parties', empreinte):
            self.assertTrue(self._ouvrir_le_dossier(jamais))
        self.assertEqual(set(jouer()[0]), {jugee})
        with self.assertRaises(CommandError):
            call_command('comparer_verdicts_liste_resultat', company_id=self.company.pk, ids='x')

    def test_la_passe_de_nuit_juge_ce_qu_une_ecriture_en_masse_a_change(self):
        from apps.calepinage.tasks import juger_simulations_calepinage
        from apps.stock.models import Produit

        produits = _catalogue_composable(self.company, 'nuit')
        pk, _lead = self._ligne_simulee_du_jour('nuit', produits)
        Produit.objects.filter(pk=produits['onduleur']).update(is_archived=True)
        self.assertEqual(juger_simulations_calepinage(), 1)
        self.assertEqual(self._carte(pk)[0], 'simulation_perimee')
        self.assertEqual(juger_simulations_calepinage(), 0)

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


class ListeRoleLimiteEnBaseTest(BaseApiCalepinage):
    """C108-3 — la liste d'un rôle à portée « ses dossiers » : mêmes dossiers
    qu'avant, une restriction en UNION, et un compte qui ignore la taille."""

    def setUp(self):
        super().setUp()
        role = Role.objects.create(company=self.company, nom='Commercial C108',
                                   permissions=list(COMMERCIAL_PERMISSIONS))
        compte = get_user_model().objects.create_user
        self.commercial = compte(username='c108-moi', password='x', company=self.company, role=role)
        self.collegue = compte(username='c108-collegue', password='x', company=self.company, role=role)
        self.api_commercial = self._client(self.commercial)

    def _lead(self, owner):
        return Lead.objects.create(company=self.company, nom='Lead C108', owner=owner)

    def _dossier(self, titre, **champs):
        champs.setdefault('company', self.company)
        return Calepinage.objects.create(titre=titre, **champs)

    def _semer_melange(self):
        moi, lui = self.commercial, self.collegue
        mon_client = Client.objects.create(company=self.company, nom='Client à moi', created_by=moi)
        son_client = Client.objects.create(company=self.company, nom='Client à lui', created_by=lui)
        visite = self._lead(lui)
        VisiteTerrain.objects.create(company=self.company, lead=visite, commercial=moi)
        siens = [
            self._dossier('mon lead', lead_id=self._lead(moi).pk),
            self._dossier('mon client sans lead', client=mon_client),
            self._dossier('responsable', lead_id=self._lead(lui).pk, responsable=moi),
            self._dossier('créé par moi', lead_id=self._lead(lui).pk, cree_par=moi),
            self._dossier('ma visite', lead_id=visite.pk),
        ]
        self._dossier('lead du collègue', lead_id=self._lead(lui).pk, cree_par=lui)
        self._dossier('lead du collègue, mon client', lead_id=self._lead(lui).pk, client=mon_client)
        self._dossier('client du collègue', client=son_client)
        self._dossier('autre société', company=self.autre, responsable=moi, cree_par=moi,
                      client=Client.objects.create(company=self.autre, nom='Ailleurs', created_by=moi))
        return {dossier.pk for dossier in siens}

    def _lire(self):
        with CaptureQueriesContext(connection) as capture:
            reponse = self.api_commercial.get(LISTE + '?page_size=100')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data, [q['sql'] for q in capture.captured_queries]

    def test_la_portee_ne_change_pas_d_un_dossier(self):
        attendus = self._semer_melange()
        donnees, _sql = self._lire()
        self.assertEqual({ligne['id'] for ligne in donnees['results']}, attendus)
        self.assertEqual(donnees['count'], len(attendus))

    def test_la_restriction_est_une_union(self):
        self._semer_melange()
        _donnees, sql = self._lire()
        self.assertTrue([q for q in sql if 'UNION' in q and 'calepinage' in q])

    def test_le_compte_de_requetes_ignore_la_taille_de_la_liste(self):
        self._semer_melange()
        self._lire()  # à blanc : caches de processus
        cache.clear()  # les deux mesures à froid : aucun résumé de ligne en cache
        _donnees, avant = self._lire()
        for _ in range(4):
            self._semer_melange_de_plus()
        cache.clear()
        donnees, apres = self._lire()
        self.assertEqual(donnees['count'], 25)
        self.assertEqual(len(avant), len(apres), '\n'.join(q[:200] for q in apres))

    def _semer_melange_de_plus(self):
        for _ in range(5):
            self._dossier('mon lead de plus', lead_id=self._lead(self.commercial).pk)
            self._dossier('lead du collègue de plus', lead_id=self._lead(self.collegue).pk)
