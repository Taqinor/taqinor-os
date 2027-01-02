"""Perf audit fix — LeadViewSet N+1 regression test.

Without select_related('owner', 'client') + prefetch_related('devis') on
LeadViewSet.queryset, listing N leads triggers extra per-row queries for:
  - client_nom (obj.client)
  - owner_nom/owner_poste/owner_avatar (obj.owner)
  - the `devis` SerializerMethodField (obj.devis.order_by(...))

Rather than pin an exact query count (fragile / a guess), this test proves
FLATNESS: the query count for listing 5 leads (each with an owner, a
resolved client, and one attached devis) must be IDENTICAL to the query
count for listing 10 such leads. Before the fix, each extra lead added ~2+
queries (one for `.client`, one for `.devis.order_by(...)`) so the count
would grow with row count. After the fix, select_related folds owner/client
into the base query and prefetch_related issues a constant number of extra
queries regardless of row count, so the two counts are equal.
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client, Lead
from apps.ventes.models import Devis

User = get_user_model()


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class TestLeadViewSetNPlusOne(TestCase):
    BASE = '/api/django/crm/leads/'

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='perf-n1-leads-co', defaults={'nom': 'Perf N1 Leads Co'})
        self.admin = User.objects.create_user(
            username='perf_n1_leads_admin', password='x',
            role_legacy='admin', company=self.company)
        self.owner = User.objects.create_user(
            username='perf_n1_leads_owner', password='x',
            role_legacy='responsable', company=self.company)
        self.api = _auth(self.admin)

    def _make_leads(self, n, offset=0):
        for i in range(offset, offset + n):
            client_obj = Client.objects.create(
                company=self.company, nom=f'Client{i}', prenom='Perf',
                email=f'perf-n1-lead-{i}@example.invalid')
            lead = Lead.objects.create(
                company=self.company, nom=f'Lead{i}', stage='NEW',
                owner=self.owner, client=client_obj,
            )
            Devis.objects.create(
                company=self.company, reference=f'DEV-PERFN1-{i:04d}',
                client=client_obj, lead=lead, statut=Devis.Statut.ENVOYE,
                taux_tva=Decimal('20'))

    def _list_query_count(self):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.api.get(self.BASE)
        self.assertEqual(resp.status_code, 200)
        return len(ctx.captured_queries), resp

    def test_liste_agricole_plate_et_garde_de_visite_identique(self):
        """ERR-APRF-LISTE-LEADS-POINT-EAU-N1 — la garde de visite du point d'eau
        coûtait une requête VisiteTerrain par lead agricole de la page."""
        from apps.visites.models import VisiteTerrain
        from apps.visites.visite_checklist import GABARIT_POINT_EAU

        def compter():
            with CaptureQueriesContext(connection) as ctx:
                r = self.api.get(self.BASE)
            self.assertEqual(r.status_code, 200)
            return r, sum('"visites_visiteterrain"' in q['sql'] or '"crm_visiteterrain"' in q['sql']
                          for q in ctx.captured_queries)

        def lead(i):
            return Lead.objects.create(
                company=self.company, nom=f'Ferme{i}', stage='NEW',
                type_installation='agricole')

        valide, vide = lead(0), lead(1)
        VisiteTerrain.objects.create(
            company=self.company, lead=valide, gabarit=GABARIT_POINT_EAU,
            statut=VisiteTerrain.Statut.VALIDEE)
        _, deux = compter()
        for i in range(2, 8):
            lead(i)
        rep, huit = compter()
        self.assertEqual(deux, huit)
        rangs = {x['id']: x['devis_auto']['visite_point_eau_avant_devis'] for x in rep.json()['results']}
        self.assertFalse(rangs[valide.id]['requise'])
        self.assertTrue(rangs[vide.id]['requise'])
        unitaire = self.api.get(f'{self.BASE}{vide.id}/').json()
        self.assertEqual(unitaire['devis_auto']['visite_point_eau_avant_devis'], rangs[vide.id])

    def test_list_query_count_flat_as_row_count_grows(self):
        # 5 leads, each with an owner + resolved client + one devis.
        self._make_leads(5)
        # Un premier appel NON mesuré amorce les caches transverses
        # (ContentType, permissions…) : sans lui, la toute première mesure
        # porte une requête de chauffe de plus et l'égalité stricte 5-vs-10
        # devient flaky (rouge CI observé : 13 vs 12 — le compte BAISSAIT).
        self._list_query_count()
        count_5, resp_5 = self._list_query_count()
        results_5 = (
            resp_5.data['results']
            if isinstance(resp_5.data, dict) and 'results' in resp_5.data
            else resp_5.data
        )
        self.assertEqual(len(results_5), 5)
        # Sanity: the serialized fields this fix targets are actually
        # present and populated (proves select_related/prefetch_related
        # wiring, not just that the endpoint returns 200).
        row = next(r for r in results_5 if r['nom'] == 'Lead0')
        self.assertIsNotNone(row['client_nom'])
        self.assertEqual(row['owner_nom'], self.owner.username)
        self.assertEqual(len(row['devis']), 1)

        # Double the rows (10 leads total), same shape (owner/client/devis).
        self._make_leads(5, offset=5)
        count_10, resp_10 = self._list_query_count()
        results_10 = (
            resp_10.data['results']
            if isinstance(resp_10.data, dict) and 'results' in resp_10.data
            else resp_10.data
        )
        self.assertEqual(len(results_10), 10)

        # The crux of the N+1 regression check: doubling the rows must NOT
        # increase the query count. Without select_related/prefetch_related,
        # each extra row adds queries for `.client` and `.devis`, so
        # count_10 > count_5. With the fix, count_10 == count_5.
        self.assertEqual(
            count_10, count_5,
            f"Query count grew from {count_5} (5 leads) to {count_10} "
            f"(10 leads) — N+1 regression on LeadViewSet.queryset "
            f"(missing select_related('owner','client')/"
            f"prefetch_related('devis'))."
        )


class TestLeadListeLignesProduitNPlusOne(TestCase):
    """ERR-PERF-CRM-N1 — rejeu APRF42 : la liste des leads montait 18 → 35 →
    72 requêtes à 5/25/50 lignes, une requête ``ventes_lignedevis`` PAR devis.
    Cause : ``prefetch_related('devis__lignes')`` sans le produit ;
    ``total_ttc`` → ``deux_options_declarees`` → ``lignes_avec_produit``
    retombait sur ``select_related('produit')`` dès qu'une ligne porte un
    produit (toute ligne réelle — le fixture de la classe d'au-dessus n'en
    avait aucune). Une V1 remplacée lisait en plus ``superseded_by.reference``.

    Test-du-test : remettre ``'devis__lignes'`` dans
    ``PREFETCH_DEVIS_LISTE_LEADS`` ⇒ +1 requête par lead, l'égalité tombe.
    """
    BASE = '/api/django/crm/leads/?page_size=50'

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='perf-n1-lignes-co', defaults={'nom': 'Perf N1 Lignes Co'})
        self.admin = User.objects.create_user(
            username='perf_n1_lignes_admin', password='x',
            role_legacy='admin', company=self.company)
        self.api = _auth(self.admin)
        self.n = 0

    def _leads(self, nombre):
        from apps.stock.models import Produit
        from apps.ventes.models import LigneDevis
        for _ in range(nombre):
            self.n += 1
            client_obj = Client.objects.create(
                company=self.company, nom=f'C{self.n}',
                email=f'perf-n1-lignes-{self.n}@example.invalid')
            lead = Lead.objects.create(
                company=self.company, nom=f'L{self.n}', stage='NEW',
                owner=self.admin, client=client_obj)
            v2 = Devis.objects.create(
                company=self.company, reference=f'DEV-N1L-{self.n:04d}-2',
                client=client_obj, lead=lead, statut=Devis.Statut.ENVOYE,
                taux_tva=Decimal('20'), version=2)
            Devis.objects.create(
                company=self.company, reference=f'DEV-N1L-{self.n:04d}-1',
                client=client_obj, lead=lead, statut=Devis.Statut.ENVOYE,
                taux_tva=Decimal('20'), version=1, is_active=False,
                superseded_by=v2)
            for nom, prix in (('Panneau 550 W', Decimal('1200')),
                              ('Onduleur réseau 5 kW', Decimal('9000'))):
                produit = Produit.objects.create(
                    company=self.company, nom=nom,
                    sku=f'N1L-{self.n}-{int(prix)}',
                    prix_vente=prix, quantite_stock=10)
                LigneDevis.objects.create(
                    devis=v2, produit=produit, designation=nom,
                    quantite=Decimal('2'), prix_unitaire=prix,
                    remise=Decimal('0'))

    def _mesure(self):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.api.get(self.BASE)
        self.assertEqual(resp.status_code, 200, resp.content)
        data = resp.data
        lignes = data['results'] if isinstance(data, dict) else data
        return len(ctx.captured_queries), lignes

    def test_requetes_plates_et_devis_identiques(self):
        from apps.crm.lead_devis_payload import lignes_devis_du_lead
        self._leads(5)
        self._mesure()  # échauffement des caches de processus
        a_5, lignes_5 = self._mesure()
        self.assertEqual(len(lignes_5), 5)
        self._leads(20)
        a_25, lignes_25 = self._mesure()
        self.assertEqual(len(lignes_25), 25)
        self.assertLessEqual(
            abs(a_25 - a_5), 1,
            f'liste des leads : {a_5} requêtes à 5 lignes, {a_25} à 25')
        # JSON identique à AVANT : l'oracle est le chemin unitaire d'origine
        # (lead relu SANS préchargement, contexte sans cartes).
        for ligne in lignes_25:
            lead = Lead.objects.get(pk=ligne['id'])
            self.assertEqual(ligne['devis'], lignes_devis_du_lead(lead, {}))
        remplaces = [d for ligne in lignes_25 for d in ligne['devis']
                     if d['superseded_by']]
        self.assertEqual(len(remplaces), 25)
        self.assertTrue(all(
            d['raison_non_modifiable'].startswith('Remplacé par')
            for d in remplaces))


class TestLeadListeEtudeParamsNonChargee(TestCase):
    """AOOM1/AOOM2 — la liste des leads ne charge NI l'``etude_params`` des
    devis NI un utilisateur par ligne, et rend le MÊME payload.

    Incident du 02/11/2026 (production) : ``?page_size=200`` chargeait les 225
    devis de la page avec leur ``etude_params`` entier — 39,3 Mio de JSON,
    jusqu'à 1,45 Mio pour un seul devis (étude horaire C&I) — décodés en
    ~123 Mio d'objets Python pour n'en lire que trois petits chemins, et
    payait en plus une requête ``authentication_customuser`` PAR LEAD
    (``updated_by_nom``/``archived_by_nom``) : 155 des 177 requêtes. Chaque
    requête laissait +254 Mio de RSS définitifs par worker ; le noyau a tué
    les workers 17 fois dans la journée.

    Test-du-test : retirer ``defer('etude_params')`` de
    ``ventes.selectors_listes.prefetch_devis_liste_leads`` ⇒ le JSON
    lourd est relu
    (``test_etude_params_jamais_chargee`` échoue sur le compte de colonnes
    chargées) ; retirer un chemin de ``ANNOTATION_PAR_CLE`` ⇒ une requête
    ``etude_params`` par devis (``test_requetes_plates``) ; retirer
    ``updated_by``/``archived_by`` du ``select_related`` ⇒ une requête
    utilisateur par lead (même test).
    """
    BASE = '/api/django/crm/leads/?page=1&page_size=50'

    #: Une étude VOLUMINEUSE, comme celles de la production (profil horaire).
    ETUDE_LOURDE = {
        'scenario': 'Avec batterie',
        'nombre_proprietes': 3,
        'resync_apres_envoi': {'date': '2026-10-30', 'par': 'reda'},
        # Un profil horaire, ce qui pèse réellement en production (744 h =
        # un mois ; la production en stocke 8 760, jusqu'à 1,45 Mio par devis).
        # La taille ne change RIEN aux assertions, qui portent sur le SQL émis.
        'profil_horaire': [round(i % 24 * 0.37, 3) for i in range(744)],
    }

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='aoom-etude-co', defaults={'nom': 'AOOM Etude Co'})
        self.admin = User.objects.create_user(
            username='aoom_admin', password='x', role_legacy='admin',
            company=self.company)
        self.autre = User.objects.create_user(
            username='aoom_modificateur', password='x', role_legacy='admin',
            company=self.company)
        self.api = _auth(self.admin)
        self.n = 0

    def _leads(self, nombre):
        from apps.stock.models import Produit
        from apps.ventes.models import LigneDevis
        for _ in range(nombre):
            self.n += 1
            client_obj = Client.objects.create(
                company=self.company, nom=f'C{self.n}',
                email=f'aoom-{self.n}@example.invalid')
            lead = Lead.objects.create(
                company=self.company, nom=f'L{self.n}', stage='NEW',
                owner=self.admin, client=client_obj,
                # AOOM2 — les deux FK utilisateur servies par le sérialiseur.
                updated_by=self.autre, archived_by=self.autre)
            devis = Devis.objects.create(
                company=self.company, reference=f'DEV-AOOM-{self.n:04d}',
                client=client_obj, lead=lead, statut=Devis.Statut.ENVOYE,
                taux_tva=Decimal('20'), version=1,
                etude_params=dict(self.ETUDE_LOURDE))
            produit = Produit.objects.create(
                company=self.company, nom='Panneau 550 W',
                sku=f'AOOM-{self.n}', prix_vente=Decimal('1200'),
                quantite_stock=10)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation='Panneau 550 W',
                quantite=Decimal('2'), prix_unitaire=Decimal('1200'),
                remise=Decimal('0'))

    def _mesure(self):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.api.get(self.BASE)
        self.assertEqual(resp.status_code, 200, resp.content)
        data = resp.data
        lignes = data['results'] if isinstance(data, dict) else data
        return ctx.captured_queries, lignes

    def test_requetes_plates(self):
        """5 puis 25 leads : le compte de requêtes ne bouge pas (±1)."""
        self._leads(5)
        self._mesure()  # échauffement des caches de processus
        requetes_5, lignes_5 = self._mesure()
        self.assertEqual(len(lignes_5), 5)
        self._leads(20)
        requetes_25, lignes_25 = self._mesure()
        self.assertEqual(len(lignes_25), 25)
        self.assertLessEqual(
            abs(len(requetes_25) - len(requetes_5)), 1,
            f'liste des leads : {len(requetes_5)} requêtes à 5 lignes, '
            f'{len(requetes_25)} à 25')

    def test_etude_params_jamais_chargee(self):
        """Aucune requête de la liste ne lit la colonne ``etude_params``."""
        self._leads(25)
        self._mesure()  # échauffement
        requetes, lignes = self._mesure()
        self.assertEqual(len(lignes), 25)
        fautives = [q['sql'] for q in requetes
                    if '"etude_params"' in q['sql']
                    and 'etude_params" ->' not in q['sql']
                    and "etude_params' ->" not in q['sql']]
        self.assertEqual(
            fautives, [],
            'la liste charge la colonne etude_params : '
            f'{fautives[:1]}')

    def test_payload_identique_au_chemin_non_optimise(self):
        """Le payload ``devis[]`` est celui du chemin SANS préchargement.

        L'oracle relit le lead SANS prefetch : aucune annotation n'est posée,
        donc ``cle_etude`` descend dans le JSON complet — exactement le code
        d'avant le correctif. Couvre ``scenario`` (option effective, donc
        ``total_ttc``), ``nombre_proprietes`` (multiplicateur ×N, donc
        ``total_ttc``) et ``resync_apres_envoi.date`` (``corrige_le``).
        """
        from apps.crm.lead_devis_payload import lignes_devis_du_lead
        self._leads(5)
        _, lignes = self._mesure()
        self.assertEqual(len(lignes), 5)
        for ligne in lignes:
            lead = Lead.objects.get(pk=ligne['id'])
            self.assertEqual(ligne['devis'], lignes_devis_du_lead(lead, {}))
        # Les trois chemins annotés sont bien EXERCÉS par ce payload.
        premier = lignes[0]['devis'][0]
        self.assertEqual(premier['corrige_le'], '2026-10-30')
        self.assertEqual(
            premier['total_ttc'],
            str(Lead.objects.get(pk=lignes[0]['id']).devis.first().total_ttc))
        # ×3 villas : le total porte le multiplicateur lu par annotation.
        # Dérivation : 2 × 1 200 = 2 400 HT → 2 880 TTC à 20 %, ramené
        # au palier de 100 MAD INFÉRIEUR *par villa* (ARRONDI-100,
        # décision fondateur 02/10/2026 — ``_absorber_arrondi``,
        # ROUND_FLOOR) = 2 800, puis ×3 villas = 8 400. Une annotation
        # qui retomberait à 1 villa rendrait 2 800,00 : c'est exactement
        # ce que cette ligne épingle.
        self.assertEqual(premier['total_ttc'], '8400.00')

    def test_noms_utilisateur_servis(self):
        """``updated_by_nom``/``archived_by_nom`` restent servis (jointure)."""
        self._leads(3)
        _, lignes = self._mesure()
        self.assertTrue(lignes)
        for ligne in lignes:
            self.assertEqual(ligne['updated_by_nom'], 'aoom_modificateur')
            self.assertEqual(ligne['archived_by_nom'], 'aoom_modificateur')


class TestLeadListeBudgetAbsoluRequetes(TestCase):
    """Rejeu live du 24/10/2026 (parcours commercial en navigateur, pile
    locale, copie anonymisée, société 4) : une page de 200 leads mettait 12 à
    35 s et ~400 requêtes — au-delà des 20 s du client
    (``frontend/src/api/axios.js``). Mesuré le 04/11/2026 sur la même copie
    (1 047 leads, 334 devis), en transaction annulée, ``CaptureQueriesContext``
    autour de ``GET /api/django/crm/leads/?page_size=200`` :

    * main du 02/11 09:39 (ERR-PERF-CRM-N1 sans AOOM) : 107 requêtes, 1,7 s
      à chaud (6,9 s à froid) — 88 lectures ``authentication_customuser``,
      une par lead (``updated_by_nom``/``archived_by_nom``), et 0,30 s pour
      les 134 devis chargés avec tout leur ``etude_params`` ;
    * main du 04/11 (+ AOOM1-4, + POINT-EAU-N1) : 19 requêtes, 0,6 s à chaud,
      et 19 aussi à 50 leads — plus aucune requête par lead ni par devis
      (lignes, produits, successeur, chantier, lien de partage, lectures et
      visite du point d'eau arrivent chacun en UNE requête par page).

    Les classes ci-dessus prouvent la PLATITUDE (5 vs 25 lignes) ; aucune ne
    borne le NOMBRE — 400 requêtes constantes passeraient. Ici le budget est
    ABSOLU : une page ne coûte jamais plus de requêtes qu'elle n'a de lignes
    (``BUDGET`` = 25 à 25 leads, et la MÊME borne à 50), sur la page la plus
    riche que sert la liste : deux devis par lead dont une V1 remplacée, un
    V2 à DEUX options déclarées (réseau + hybride + batterie sous « Les deux
    (Sans + Avec) » : ``total_ttc`` passe par la classification des lignes et
    lit ``produit.nom`` ligne par ligne), un chantier, un lien de partage
    déjà lu, des leads agricoles avec ou sans visite du point d'eau.

    Test-du-test : remettre ``'devis__lignes'`` à la place de
    ``'devis__lignes__produit'`` dans
    ``ventes.selectors_listes.prefetch_devis_liste_leads`` ⇒ une requête
    ``stock_produit`` par devis à deux options (+25 à 25 leads) ; retirer
    ``'updated_by'`` du ``select_related`` de ``LeadViewSet.queryset`` ⇒ une
    requête utilisateur par lead (+25). Les deux crèvent le budget.
    """
    BASE = '/api/django/crm/leads/'
    #: Une requête par lead de la page, préchargements compris. Mesuré : 19
    #: sur la copie anonymisée (04/11/2026), à 50 comme à 200 leads.
    BUDGET = 25

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='budget-liste-leads-co',
            defaults={'nom': 'Budget Liste Leads Co'})
        self.admin = User.objects.create_user(
            username='budget_liste_admin', password='x', role_legacy='admin',
            company=self.company)
        self.autre = User.objects.create_user(
            username='budget_liste_autre', password='x', role_legacy='admin',
            company=self.company)
        self.api = _auth(self.admin)
        self.n = 0
        self.avec_chantier, self.avec_visite, self.sans_visite = [], [], []

    def _leads(self, nombre):
        from datetime import timedelta

        from django.utils import timezone

        from apps.installations.models import Installation
        from apps.stock.models import Produit
        from apps.ventes.models import LigneDevis, ShareLink
        from apps.visites.models import VisiteTerrain
        from apps.visites.visite_checklist import GABARIT_POINT_EAU
        now = timezone.now()
        for _ in range(nombre):
            self.n += 1
            i = self.n
            client_obj = Client.objects.create(
                company=self.company, nom=f'C{i}',
                email=f'budget-liste-{i}@example.invalid')
            agricole = i % 5 == 0
            lead = Lead.objects.create(
                company=self.company, nom=f'L{i}', stage='NEW',
                owner=self.admin, client=client_obj,
                updated_by=self.autre, archived_by=self.autre,
                **({'type_installation': 'agricole'} if agricole else {}))
            # V1 d'abord (remplacée), V2 ensuite : la liste sert la plus
            # récente en tête, donc V2 puis V1.
            v1 = Devis.objects.create(
                company=self.company, reference=f'DEV-BUDGET-{i:04d}-1',
                client=client_obj, lead=lead, statut=Devis.Statut.ENVOYE,
                taux_tva=Decimal('20'), version=1, is_active=False)
            v2 = Devis.objects.create(
                company=self.company, reference=f'DEV-BUDGET-{i:04d}-2',
                client=client_obj, lead=lead, statut=Devis.Statut.ENVOYE,
                taux_tva=Decimal('20'), version=2,
                etude_params={'scenario': 'Les deux (Sans + Avec)',
                              'nombre_proprietes': 1,
                              'profil_horaire': [0.5] * 168})
            Devis.objects.filter(pk=v1.pk).update(superseded_by=v2)
            for nom, prix in (('Panneau 550 W', '1200'),
                              ('Onduleur réseau 5 kW', '9000'),
                              ('Onduleur hybride 5 kW', '12000'),
                              ('Batterie lithium 10 kWh', '15000')):
                produit = Produit.objects.create(
                    company=self.company, nom=nom, sku=f'BUDGET-{i}-{prix}',
                    prix_vente=Decimal(prix), quantite_stock=10)
                LigneDevis.objects.create(
                    devis=v2, produit=produit, designation=nom,
                    quantite=Decimal('2' if nom.startswith('Panneau') else '1'),
                    prix_unitaire=Decimal(prix), remise=Decimal('0'))
            ShareLink.objects.create(
                company=self.company, devis=v2, view_count=2,
                first_viewed_at=now - timedelta(days=1),
                last_viewed_at=now - timedelta(hours=2))
            if i % 5 == 1:
                Installation.objects.create(
                    company=self.company, reference=f'CH-BUDGET-{i}',
                    client=client_obj, devis=v2, lead=lead)
                self.avec_chantier.append(lead.id)
            if agricole and i % 10 == 0:
                VisiteTerrain.objects.create(
                    company=self.company, lead=lead,
                    gabarit=GABARIT_POINT_EAU,
                    statut=VisiteTerrain.Statut.VALIDEE)
                self.avec_visite.append(lead.id)
            elif agricole:
                self.sans_visite.append(lead.id)

    def _mesure(self, page_size):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.api.get(self.BASE, {'page_size': page_size})
        self.assertEqual(resp.status_code, 200, resp.content)
        data = resp.data
        lignes = data['results'] if isinstance(data, dict) else data
        return ctx.captured_queries, lignes

    def _verifier_budget(self, requetes, lignes):
        import collections
        import re
        par_table = collections.Counter()
        for q in requetes:
            m = re.search(r'FROM "([a-z_]+)"', q['sql'])
            par_table[m.group(1) if m else '?'] += 1
        self.assertLessEqual(
            len(requetes), self.BUDGET,
            f'liste des leads : {len(requetes)} requêtes pour {len(lignes)} '
            f'leads (budget {self.BUDGET}) — par table : '
            f'{dict(par_table.most_common())}')

    def test_budget_absolu_tient_a_25_et_50_leads(self):
        from apps.ventes.utils.options import deux_options_declarees
        self._leads(25)
        self._mesure(25)  # échauffement des caches de processus
        requetes_25, lignes_25 = self._mesure(25)
        self.assertEqual(len(lignes_25), 25)
        self._verifier_budget(requetes_25, lignes_25)
        # La page double (50 leads, 100 devis, 200 lignes) : MÊME borne.
        self._leads(25)
        requetes_50, lignes_50 = self._mesure(50)
        self.assertEqual(len(lignes_50), 50)
        self._verifier_budget(requetes_50, lignes_50)
        # La page est bien la plus riche : chaque chemin batché est EXERCÉ,
        # et le payload reste celui du contrat ``lead_devis_ligne.json``.
        par_id = {x['id']: x for x in lignes_50}
        v2, v1 = lignes_50[0]['devis']
        self.assertEqual((v2['version'], v1['version']), (2, 1))
        self.assertEqual(v1['superseded_by'], v2['id'])
        self.assertTrue(v1['raison_non_modifiable'].startswith('Remplacé par'))
        self.assertIsNotNone(v2['share_link'])
        self.assertEqual(v2['lecture']['nombre_vues'], 2)
        devis_v2 = Devis.objects.get(pk=v2['id'])  # oracle SANS préchargement
        self.assertTrue(deux_options_declarees(devis_v2))
        self.assertEqual(v2['total_ttc'], str(devis_v2.total_ttc))
        # Option AVEC (mise en avant, D9) et jamais la somme des deux paniers :
        # 2 × 1 200 + 12 000 + 15 000 = 29 400 HT → 35 280 TTC → palier de
        # 100 MAD inférieur (ARRONDI-100) = 35 200 ; la somme des deux
        # paniers vaudrait 46 000.
        self.assertEqual(v2['total_ttc'], '35200.00')
        # L5F-115 — la fiche du lead et celle du client servent les deux
        # totaux, ceux de la liste des devis (le moteur du document).
        from apps.ventes.serializers import DevisSerializer
        compare = DevisSerializer(devis_v2).data['comparaison_options']
        with CaptureQueriesContext(connection) as lectures:
            fiche = self.api.get(
                f"/api/django/crm/leads/{lignes_50[0]['id']}/").data
            dossier = self.api.get('/api/django/crm/clients/'
                                   f'{devis_v2.client_id}/documents/').data
        self.assertTrue(lectures.captured_queries)
        for ligne in (next(d for d in lu['devis'] if d['id'] == devis_v2.pk)
                      for lu in (fiche, dossier)):
            self.assertEqual(ligne['nb_options'], 2)
            self.assertEqual(
                [(o['cle'], float(o['total_ttc'])) for o in ligne['options']],
                [('sans_batterie', compare['sans']['ttc']),
                 ('avec_batterie', compare['avec']['ttc'])])
            self.assertEqual(ligne['options'][1]['total_ttc'], '35200.00')
        self.assertNotIn('options', v2)  # la liste ne les calcule pas
        for lead_id in self.avec_chantier:
            self.assertTrue(par_id[lead_id]['devis'][0]['chantier'])
        for lead_id in self.avec_visite:
            self.assertFalse(par_id[lead_id]['devis_auto'][
                'visite_point_eau_avant_devis']['requise'])
        for lead_id in self.sans_visite:
            self.assertTrue(par_id[lead_id]['devis_auto'][
                'visite_point_eau_avant_devis']['requise'])


class TestDoublonsBudget(TestCase):
    """L'atelier des doublons compte devis, activités et relances en lot : sur
    1 200 fiches en 400 groupes, 4 802 requêtes avant, 5 après."""

    def setUp(self):
        self.company = Company.objects.create(slug='doublons-budget', nom='D')
        self.api = _auth(User.objects.create_user(
            username='doublons_budget', password='x', role_legacy='admin',
            company=self.company))

    def _groupe(self, n):
        from apps.crm.models import LeadActivity, RelanceEtape
        from apps.ventes.models import Devis
        for rang in range(3):
            lead = Lead.objects.create(
                company=self.company, nom=f'Groupe {n}', prenom=f'P{rang}',
                telephone=f'+21266000{n:04d}')
            client_obj = Client.objects.create(
                company=self.company, nom=f'C{n}-{rang}',
                email=f'dbl-{n}-{rang}@example.invalid')
            Devis.objects.create(
                company=self.company, client=client_obj, lead=lead,
                reference=f'DEV-DBL-{n}-{rang}')
            LeadActivity.objects.filter(lead=lead).delete()
            for _ in range(rang):
                LeadActivity.objects.create(
                    company=self.company, lead=lead, kind='note', body='x')
            RelanceEtape.objects.filter(lead=lead).delete()
            for ordre, statut in enumerate(('a_faire', 'fait')):
                RelanceEtape.objects.create(
                    company=self.company, lead=lead, ordre=ordre,
                    canal='appel', statut=statut, cadence='generique',
                    libelle='Appeler', cle=f'dbl-{ordre}',
                    due_date=timezone.localdate())

    def _lire(self):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.api.get('/api/django/crm/leads/doublons/')
        self.assertEqual(resp.status_code, 200, resp.content)
        return len(ctx), resp.data

    def test_budget_constant_et_memes_nombres(self):
        self._groupe(1)
        self._lire()
        un, groupes = self._lire()
        self.assertEqual(len(groupes), 1)
        membres = {m['prenom']: m for m in groupes[0]['members']}
        self.assertEqual(
            [(membres[f'P{r}']['nb_devis'], membres[f'P{r}']['nb_activites'])
             for r in range(3)], [(1, 0), (1, 1), (1, 2)])
        absorbes = [m for m in groupes[0]['members']
                    if m['id'] != groupes[0]['suggested_survivor_id']]
        apercu = groupes[0]['merge_preview']
        self.assertEqual(
            (apercu['devis'], apercu['activites'], apercu['relances']),
            (2, sum(m['nb_activites'] for m in absorbes), 2))
        for n in range(2, 8):
            self._groupe(n)
        sept, groupes = self._lire()
        self.assertEqual(len(groupes), 7)
        self.assertEqual(sept, un)


class TestMesurerLecturesLeads(TestCase):
    """L5F-064 — la commande de mesure lit, ne nomme personne et n'écrit rien."""

    def setUp(self):
        self.company = Company.objects.create(slug='mesure-lectures', nom='M')
        User.objects.create_user(
            username='mesureur', password='x', role_legacy='admin',
            company=self.company)
        Lead.objects.create(company=self.company, nom='Nomsecret',
                            telephone='+212660000001')

    def _jouer(self, **options):
        from io import StringIO

        from django.core.management import call_command
        sortie = StringIO()
        call_command('mesurer_lectures_leads', utilisateur='mesureur',
                     essais=1, mots=['Nom'], stdout=sortie, **options)
        return sortie.getvalue()

    def test_mesure_sans_nommer(self):
        from unittest import mock

        from apps.crm.management.commands import mesurer_lectures_leads as cmd
        reel = cmd.lectures
        with mock.patch.object(cmd, 'lectures', lambda mots: [
                (n, a, p, 60000) for n, a, p, _ in reel(mots)]):
            sortie = self._jouer()
        self.assertIn('1 leads visibles', sortie)
        self.assertIn('Tous les seuils sont tenus.', sortie)
        self.assertNotIn('Nomsecret', sortie)

    def test_seuil_depasse_sort_en_erreur(self):
        from unittest import mock

        from django.core.management.base import CommandError

        from apps.crm.management.commands import mesurer_lectures_leads as cmd
        with mock.patch.object(cmd, 'SEUIL_RECHERCHE_MS', 0):
            with self.assertRaisesMessage(CommandError, 'recherche « Nom »'):
                self._jouer()


class TestLecturesDeLaFicheLegeres(TestCase):
    """Ouvrir une fiche ne ramène ni le dessin du toit ni les pièces techniques
    des devis, et n'écrit rien. Mesuré avec trois devis de 1,2 Mo : 2,0 s
    avant, 0,49 s après, pour les lectures de la fiche, hors client-match."""

    ANNEXES = ('historique', 'jalons-devis', 'points-contact', 'duplicates',
               'client-match', 'visites', 'references-proches')

    def setUp(self):
        self.company = Company.objects.create(slug='fiche-legere', nom='Fiche')
        self.admin = User.objects.create_user(
            username='fiche_legere', password='x', role_legacy='admin',
            company=self.company)
        self.api = _auth(self.admin)
        client_obj = Client.objects.create(
            company=self.company, nom='Essai', email='fiche@example.invalid')
        self.lead = Lead.objects.create(
            company=self.company, nom='Essai', stage='NEW', owner=self.admin,
            client=client_obj, email='fiche@example.invalid')
        for n in range(3):
            Devis.objects.create(
                company=self.company, reference=f'DEV-LEGER-{n}',
                client=client_obj, lead=self.lead, taux_tva=Decimal('20'),
                etude_params={'scenario': 'Avec batterie'},
                roof_layout={'points': [1, 2, 3]})
        self.base = f'/api/django/crm/leads/{self.lead.pk}/'

    def _lire(self, url):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.api.get(url)
        self.assertEqual(resp.status_code, 200, (url, resp.content))
        return resp, [q['sql'] for q in ctx.captured_queries]

    def test_aucun_bloc_lourd_et_aucune_ecriture(self):
        from apps.crm.models import QuestionnaireLien
        urls = [self.base, *(f'{self.base}{nom}/' for nom in self.ANNEXES),
                '/api/django/crm/leads/?page_size=50']
        for url in urls:
            _resp, requetes = self._lire(url)
            for sql in requetes:
                colonnes = sql.split(' FROM ')[0]
                for bloc in ('roof_layout', 'electrical_design',
                             'pdf_render_meta'):
                    self.assertNotIn(
                        f'"ventes_devis"."{bloc}"', colonnes, url)
                self.assertFalse(
                    sql.startswith(('INSERT', 'UPDATE', 'DELETE')), (url, sql))
        # Le lien du questionnaire ne naît que du POST de son dialogue.
        self.assertFalse(QuestionnaireLien.objects.exists())

    def test_les_annexes_ne_chargent_pas_les_devis_du_lead(self):
        for nom in self.ANNEXES:
            _resp, requetes = self._lire(f'{self.base}{nom}/')
            self.assertFalse(
                [s for s in requetes if '"ventes_devis"."etude_params"' in s],
                nom)

    def test_client_match_compte_toujours_les_devis(self):
        resp, _requetes = self._lire(f'{self.base}client-match/')
        self.assertEqual(
            [(c['nb_devis'], c['nb_chantiers']) for c in resp.data], [(3, 0)])

    def test_la_pastille_sert_le_devis_accepte_puis_le_plus_recent(self):
        from apps.ventes.models import Devis
        plus_recent = Devis.objects.filter(lead=self.lead).order_by(
            '-date_creation', '-id').first()
        servi = self._lire(self.base)[0].data['conception']['devis']
        self.assertEqual(servi['id'], plus_recent.pk)
        accepte = Devis.objects.filter(lead=self.lead).order_by(
            'date_creation', 'id').first()
        Devis.objects.filter(pk=accepte.pk).update(statut=Devis.Statut.ACCEPTE)
        from unittest import mock
        with mock.patch('apps.ventes.domain.scenario.puissance_kwc_du_devis',
                        side_effect=lambda d, **_: 7.87 if d.pk == accepte.pk else 14.3), \
                mock.patch('apps.ventes.selectors_calepinage._kwc_de_la_conception',
                           return_value=(14.3, True)):
            conception = self._lire(self.base)[0].data['conception']
        servi = conception['devis']
        self.assertEqual((servi['id'], servi['statut']), (accepte.pk, 'accepte'))
        # Le chiffre signé, pas celui du brouillon ni du recalcul.
        self.assertEqual((conception['kwc'], servi['kwc']), (7.87, 7.87))
        self.assertNotIn('estime', conception)

    def test_la_fiche_dit_qu_un_calcul_est_en_cours(self):
        from unittest import mock

        from apps.ventes.conception import receivers
        self.assertNotIn(
            'calcul_en_cours', self._lire(self.base)[0].data['conception'])
        with mock.patch('apps.ventes.tasks.task_relancer_conception.apply_async'), \
                self.captureOnCommitCallbacks(execute=True):
            resp = self.api.patch(
                self.base, {'facture_hiver': '1800'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertIs(
            self._lire(self.base)[0].data['conception']['calcul_en_cours'], True)
        receivers.oublier_relance(self.company.pk, lead_id=self.lead.pk)
        self.assertNotIn(
            'calcul_en_cours', self._lire(self.base)[0].data['conception'])
