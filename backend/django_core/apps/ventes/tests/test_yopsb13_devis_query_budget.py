"""YOPSB13 / SCA43 / APRF5 — budget de requêtes sur GET /api/django/ventes/devis/.

Garde de RÉGRESSION N+1 : le nombre de requêtes ne doit PAS grandir avec le
nombre de devis listés (page de 10 puis de 25 devis).

Historique : SCA43 avait dé-skippé puis RE-SKIPPÉ ce module — chaque ligne de
liste faisait un passage moteur (``display_totals``) qui ré-interrogeait ses
lignes, PLUS un second ``build_quote_data`` complet pour la carte A/B des devis
à deux options (``get_comparaison_options``). APRF3 a ouvert le chemin
« totaux seuls » (lignes servies depuis le préchargement, aucune lecture
d'affiche / révision / ShareLink), APRF4 a complété le préchargement du
viewset, et APRF5 fait passer chaque ligne par UN SEUL passage moteur :
``DevisSerializer._display`` mémoïse le ``data`` et la carte A/B le relit (elle
RESTE servie en liste — ``DevisRow.jsx`` la lit). Le skip est retiré.

Page MIXTE : devis mono-option, devis à deux options, devis facturés, aucun
lien de partage (un GET de liste ne doit en écrire aucun — AMOT13).

Test-du-test : remettre ``@unittest.skip`` ⇒ APRF27 rougit ; retirer la
mémoïsation de ``data`` ⇒ la page à 25 fait un second ``build_quote_data``
par devis à deux options et ``test_query_count_does_not_grow_with_row_count``
échoue.
"""
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis, Facture, LigneDevis
from core.test_utils import AssertQueryBudgetMixin

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')
DEVIS_URL = '/api/django/ventes/devis/'
DEUX_OPTIONS = {'scenario': 'Les deux (Sans + Avec)'}

MONO = [('Panneau mono 550W', '12', '1100'),
        ('Onduleur réseau 5kW', '1', '11700')]
DEUX = MONO + [('Onduleur hybride 5kW', '1', '15000'),
               ('Batterie 5 kWh', '1', '14000')]
# ERR-PERF-DEVIS-LISTE-CI-N1 — (désignation, quantité, P.U. HT, famille) : sans
# rôle déclaré, chaque ligne C&I devait lire ``produit.categorie``.
LIGNES_MONO = [('Panneau mono 710W', '100', '1000', 'panneau'),
               ('Onduleur réseau 50kW Triphasé', '1', '20000', 'onduleur')]
LIGNES_DEUX = LIGNES_MONO + [
    ('Onduleur hybride 50kW Triphasé', '1', '30000', 'onduleur'),
    ('Batterie 50 kWh', '1', '50000', 'batterie')]
LIGNES_POMPAGE = [('Pompe immergée 4 kW', '1', '20000', 'pompe'),
                  ('Panneau mono 550W', '10', '1000', 'panneau')]
# Lot 24 — une pose servie au contrat ACAL996 pour les 71 kWc de LIGNES_MONO
# (même forme que ``test_acal_ombrage_etude_devis._SERVI_POSE``).
SERVI_POSE = {
    'perime': False, 'motif': '', 'kwc_simule': 71.0,
    'kwh_kwc_annuel': 1388.4, 'pertes_et_ombrage_inclus': True,
    'kwh_kwc_mensuel': [75.2, 85.6, 115.3, 130.4, 148.9, 155.1, 160.2, 149.6,
                        122.8, 101.5, 77.4, 66.4]}


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _ecritures(ctx):
    return [q['sql'] for q in ctx.captured_queries
            if q['sql'].lstrip().upper().startswith(
                ('INSERT', 'UPDATE', 'DELETE'))]


class DevisListQueryBudgetTests(AssertQueryBudgetMixin, TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Budget Devis SARL')
        self.user = User.objects.create_user(
            username='budget_devis_user', password='x', role_legacy='admin',
            company=self.company)
        self.api = _api(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Budget',
            email='budget@example.com', telephone='+212600000002')
        # Les singletons de config société (profil, modèles de documents,
        # barème) sont créés à la PREMIÈRE lecture : posés ici pour mesurer ce
        # qu'une liste coûte À CHAQUE affichage, pas l'amorçage d'une société.
        from apps.parametres.models import CompanyProfile, TariffSettings
        from apps.parametres.models_documents import DocumentTemplates
        CompanyProfile.get(company=self.company)
        DocumentTemplates.get(company=self.company)
        TariffSettings.get(company=self.company)

    def _seed_devis(self, count, start=0, acceptes=False):
        """Page MIXTE : 1 sur 2 à deux options, 1 sur 3 facturé ;
        ``acceptes`` (VNT68) : 1 sur 4 ACCEPTÉ sans facture directe (la vente
        qui cherche ses factures de BC / consolidées)."""
        for i in range(start, start + count):
            deux = bool(i % 2)
            accepte = acceptes and i % 4 == 1
            devis = Devis.objects.create(
                company=self.company, reference=f'DEV-{MONTH}-{i:04d}',
                client=self.client_obj, created_by=self.user,
                taux_tva=Decimal('20'),
                statut=(Devis.Statut.ACCEPTE if accepte
                        else Devis.Statut.BROUILLON),
                etude_params=dict(DEUX_OPTIONS) if deux else None)
            for j, (desig, qte, pu) in enumerate(DEUX if deux else MONO):
                produit = Produit.objects.create(
                    company=self.company, nom=desig, sku=f'{i}-{j}-{desig}',
                    prix_vente=Decimal(pu), prix_achat=Decimal('1'),
                    quantite_stock=100)
                LigneDevis.objects.create(
                    devis=devis, produit=produit, designation=desig,
                    quantite=Decimal(qte), prix_unitaire=Decimal(pu),
                    remise=Decimal('0'))
            if i % 3 == 0:
                Facture.objects.create(
                    company=self.company, reference=f'FAC-{MONTH}-{i:04d}',
                    devis=devis, client=self.client_obj,
                    statut=Facture.Statut.EMISE, montant_ht=Decimal('100'),
                    montant_tva=Decimal('20'), montant_ttc=Decimal('120'),
                    created_by=self.user)

    def _devis_simple(self, reference, **champs):
        devis = Devis.objects.create(
            company=self.company, reference=reference,
            client=self.client_obj, created_by=self.user,
            taux_tva=Decimal('20'), statut=Devis.Statut.ACCEPTE, **champs)
        produit = Produit.objects.create(
            company=self.company, nom='Kit', sku=f'KIT-{reference}',
            prix_vente=Decimal('10000'), prix_achat=Decimal('1'),
            quantite_stock=100)
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation='Kit PV',
            quantite=Decimal('1'), prix_unitaire=Decimal('10000'),
            remise=Decimal('0'))
        return devis

    def _facture(self, reference, **champs):
        return Facture.objects.create(
            company=self.company, reference=reference,
            client=self.client_obj, statut=Facture.Statut.EMISE,
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'), created_by=self.user, **champs)

    def _seed_ventes(self):
        """VNT68 — les quatre portes d'une vente, servies par la liste :
        chaîne de révision V1 → V2 (facture émise sur la V1), vente facturée
        par son BON DE COMMANDE, vente facturée par une CONSOLIDÉE."""
        from apps.ventes.models import BonCommande
        from apps.ventes.models_facturation import FactureSource
        v1 = self._devis_simple(f'DEV-{MONTH}-V681')
        v2 = self._devis_simple(f'DEV-{MONTH}-V682', version=2,
                                version_parent=v1)
        Devis.objects.filter(pk=v1.pk).update(is_active=False,
                                              superseded_by=v2)
        self._facture(f'FAC-{MONTH}-V681', devis=v1)
        par_bc = self._devis_simple(f'DEV-{MONTH}-V683')
        bc = BonCommande.objects.create(
            company=self.company, reference=f'BC-{MONTH}-V683',
            devis=par_bc, client=self.client_obj,
            statut=BonCommande.Statut.CONFIRME)
        self._facture(f'FAC-{MONTH}-V683', bon_commande=bc)
        conso = self._devis_simple(f'DEV-{MONTH}-V684')
        facture = self._facture(f'FAC-{MONTH}-V684')
        FactureSource.objects.create(company=self.company, facture=facture,
                                     devis=conso,
                                     sous_total_ht=Decimal('1000'))
        return v2, par_bc, conso

    def _get_liste(self):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.api.get(DEVIS_URL, {'page_size': 100})
        self.assertEqual(resp.status_code, 200)
        return resp, ctx

    @staticmethod
    def _lignes(resp):
        data = resp.data
        return data.get('results', data) if isinstance(data, dict) else data

    def test_query_count_does_not_grow_with_row_count(self):
        self._seed_devis(10)
        resp_10, ctx_10 = self._get_liste()
        self.assertEqual(len(self._lignes(resp_10)), 10)

        self._seed_devis(15, start=10)  # total 25
        resp_25, ctx_25 = self._get_liste()
        self.assertEqual(len(self._lignes(resp_25)), 25)

        self.assertEqual(
            len(ctx_10.captured_queries), len(ctx_25.captured_queries),
            'Le nombre de requêtes a grandi avec le nombre de devis (N+1) — '
            'vérifier le préchargement de DevisViewSet.queryset et le passage '
            'moteur UNIQUE de DevisSerializer._display.')
        # CLAUSE PERSISTANCE n/a — une lecture n'écrit rien (aucun ShareLink).
        self.assertEqual(_ecritures(ctx_25), [])

    def test_ventes_en_lot_requetes_constantes(self):
        """VNT68 — ``vente`` (et ``solde``) d'UNE page se lisent en lot :
        chaîne de révision, BC et consolidée comprises, la page de 25 coûte
        exactement ce que coûte la page de 10 (un accepté sur quatre)."""
        self._seed_ventes()
        self._seed_devis(10, acceptes=True)
        resp_10, ctx_10 = self._get_liste()
        self._seed_devis(15, start=10, acceptes=True)
        resp_25, ctx_25 = self._get_liste()
        self.assertEqual(len(self._lignes(resp_25)),
                         len(self._lignes(resp_10)) + 15)
        self.assertEqual(
            len(ctx_10.captured_queries), len(ctx_25.captured_queries),
            'VNT68 — le nombre de requêtes a grandi avec le nombre de devis '
            '(vente / solde lus ligne par ligne au lieu du lot de la page).')
        # Plafond DÉRIVÉ du plan de requêtes (23 mesurées par APRF5 + ~21
        # requêtes fixes du lot, marge comprise — docs/query-budgets.yml).
        self.assertLessEqual(len(ctx_25.captured_queries), 60)
        self.assertEqual(_ecritures(ctx_25), [])

    def test_vente_liste_egale_detail_et_lecture_unitaire(self):
        """VNT68 — ``vente`` est servie en liste ET au détail, identique à
        ``etat_vente`` lu devis par devis ; ``solde`` reste celui de
        ``solde_devis`` (mêmes clés, toutes en texte)."""
        from apps.ventes.utils.echeancier import solde_devis
        from apps.ventes.vente_facturation import etat_vente
        v2, par_bc, conso = self._seed_ventes()
        self._seed_devis(4, acceptes=True)
        resp, _ctx = self._get_liste()
        lignes = {r['id']: r for r in self._lignes(resp)}
        for devis in Devis.objects.filter(company=self.company):
            ligne = lignes[devis.pk]
            attendu = etat_vente(Devis.objects.get(pk=devis.pk), self.user)
            self.assertEqual(ligne['vente'], attendu, devis.reference)
            self.assertEqual(ligne['solde'], {
                k: str(v) for k, v in solde_devis(
                    Devis.objects.get(pk=devis.pk)).items()})
            detail = self.api.get('%s%s/' % (DEVIS_URL, devis.pk))
            self.assertEqual(detail.data['vente'], ligne['vente'])
            self.assertEqual(detail.data['solde'], ligne['solde'])
        self.assertEqual(lignes[par_bc.pk]['vente']['emis_ttc'], '1200.00')
        self.assertEqual(lignes[conso.pk]['vente']['emis_ttc'], '1200.00')
        self.assertEqual(
            [v['id'] for v in lignes[v2.pk]['vente']['versions']],
            [v2.version_parent_id, v2.pk])

    def test_query_count_stays_within_fixed_budget(self):
        # Plafond absolu calé sur le coût O(1) mesuré par SCA43 (~32 requêtes
        # à 10 devis), marge de régression comprise. Le test de CROISSANCE
        # ci-dessus est la garde N+1 AUTORITAIRE.
        self._seed_devis(10)
        with self.assertMaxQueries(40):
            resp = self.api.get(DEVIS_URL)
        self.assertEqual(resp.status_code, 200)

    def _seed_agricoles(self, count, start=0):
        """ERR-PERF-DEVIS-LISTE-AGRICOLE-N1 — devis AGRICOLES avec lead et
        saisies d'économie de pompage (le chemin qui coûtait ≈ 11 requêtes
        par ligne : règle FDA, délai SAV, économie de pompage)."""
        import json
        from pathlib import Path
        from apps.crm.models import Lead
        saisies = json.loads(
            (Path(__file__).resolve().parent.parent / 'contract_samples'
             / 'economie_pompage.json').read_text(encoding='utf-8')
        )['saisies_economie_pompage']['exemple']
        for i in range(start, start + count):
            lead = Lead.objects.create(
                company=self.company, nom='Agri', prenom=f'Lead {i}',
                telephone=f'+2126110{i:05d}', ville='Taroudant')
            devis = Devis.objects.create(
                company=self.company, reference=f'DEV-{MONTH}-A{i:03d}',
                client=self.client_obj, lead=lead, created_by=self.user,
                taux_tva=Decimal('20'), statut=Devis.Statut.BROUILLON,
                mode_installation='agricole',
                etude_params={'saisies_economie_pompage': saisies})
            for j, (desig, qte, pu) in enumerate(
                    [('Pompe immergée 4 kW', '1', '18000'),
                     ('Panneau mono 550W', '10', '1100')]):
                produit = Produit.objects.create(
                    company=self.company, nom=desig, sku=f'A{i}-{j}',
                    prix_vente=Decimal(pu), prix_achat=Decimal('1'),
                    quantite_stock=100)
                LigneDevis.objects.create(
                    devis=devis, produit=produit, designation=desig,
                    quantite=Decimal(qte), prix_unitaire=Decimal(pu),
                    remise=Decimal('0'))

    def test_devis_agricoles_pente_nulle(self):
        """ERR-PERF-DEVIS-LISTE-AGRICOLE-N1 — la liste ne calcule ni
        l'économie de pompage ni les réglages FDA / SAV (aucune clé de la
        liste ne les lit) : 5 puis 20 devis agricoles, pente 0 ± 1 ; le
        total affiché reste celui du moteur complet (règle #4)."""
        from apps.ventes.quote_engine.builder import build_quote_data
        self._seed_agricoles(5)
        resp_5, ctx_5 = self._get_liste()
        self._seed_agricoles(15, start=5)
        resp_20, ctx_20 = self._get_liste()
        self.assertEqual(len(self._lignes(resp_20)), 20)
        self.assertLessEqual(
            abs(len(ctx_20.captured_queries) - len(ctx_5.captured_queries)),
            1, 'Devis agricoles : le nombre de requêtes a grandi avec le '
               'nombre de lignes (économie de pompage calculée en liste ?).')
        self.assertEqual(_ecritures(ctx_20), [])
        for ligne in self._lignes(resp_20)[:3]:
            complet = build_quote_data(Devis.objects.get(pk=ligne['id']),
                                       {'pdf_mode': 'onepage'})
            self.assertEqual(ligne['total_affiche'], complet['display_total'])

    def _devis_chiffre(self, rang, mode, lignes, *, deux=False, envoye=False,
                       etude=None, lead=False):
        """ERR-PERF-DEVIS-LISTE-CI-N1 — un devis réel : client propre, lead
        propre, produits CATÉGORISÉS (``produit.categorie`` est ce que le
        chemin C&I relisait par ligne), TVA de ligne explicite ; ``envoye`` =
        envoyé aux règles d'origine (il garde ce que le client a reçu)."""
        from apps.crm.models import Lead
        from apps.stock.models import Categorie
        client = Client.objects.create(
            company=self.company, nom='Client', prenom=f'Figures {rang}',
            email=f'figures{rang}@example.com',
            telephone=f'+2126130{rang:05d}')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-C{rang:03d}',
            client=client, created_by=self.user, taux_tva=Decimal('20'),
            lead=(Lead.objects.create(
                company=self.company, nom='Pro', prenom=f'Lead {rang}',
                telephone=f'+2126120{rang:05d}', ville='Casablanca')
                if lead else None),
            statut=(Devis.Statut.ENVOYE if envoye
                    else Devis.Statut.BROUILLON),
            mode_installation=mode,
            etude_params={**(etude or {}), **(DEUX_OPTIONS if deux else {})})
        if envoye:
            Devis.objects.filter(pk=devis.pk).update(regles_calcul=1)
        for j, (desig, qte, pu, famille) in enumerate(lignes):
            categorie, _ = Categorie.objects.get_or_create(
                company=self.company, nom=f'Famille {famille}',
                defaults={'type_equipement': famille})
            produit = Produit.objects.create(
                company=self.company, nom=desig, sku=f'C{rang}-{j}',
                prix_vente=Decimal(pu), prix_achat=Decimal('1'),
                quantite_stock=100, categorie=categorie)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=desig,
                quantite=Decimal(qte), prix_unitaire=Decimal(pu),
                remise=Decimal('0'), taux_tva=Decimal('20'))
        return devis

    @staticmethod
    def _etude_ci(mode):
        """L'aperçu C&I du contrat, comme le rafraîchisseur le stocke."""
        import json
        from pathlib import Path
        contrat = json.loads(
            (Path(__file__).resolve().parent.parent / 'contract_samples'
             / 'etude_ci_preview.json').read_text(encoding='utf-8'))
        return {'mode': mode, 'tension': 'bt', 'etude_ci': contrat['exemple']}

    def _seed_ci(self, count, start=0):
        """Les 8 combinaisons mode × options × statut dès 8 lignes."""
        for i in range(start, start + count):
            mode = ('commercial', 'industriel')[i & 1]
            deux, envoye = bool(i & 2), bool(i & 4)
            self._devis_chiffre(
                i, mode, LIGNES_DEUX if deux else LIGNES_MONO, deux=deux,
                envoye=envoye, etude=self._etude_ci(mode), lead=True)

    def test_devis_ci_requetes_constantes_n_3n(self):
        """ERR-PERF-DEVIS-LISTE-CI-N1 — 8 puis 24 devis C&I (commercial et
        industriel, une ou deux options, brouillon et envoyé) : même nombre de
        requêtes, aucune relecture de ``stock_categorie``, aucune écriture.
        Le premier GET est à blanc (mémos de processus).

        Test-du-test : retirer ``and not _totaux_seuls`` de ``chiffrer_etude``
        ⇒ profil, barème et catégories sont relus par devis et par ligne."""
        self._seed_ci(8)
        self._get_liste()
        _resp, ctx_n = self._get_liste()
        self._seed_ci(16, start=8)
        resp_3n, ctx_3n = self._get_liste()
        self.assertEqual(len(self._lignes(resp_3n)), 24)
        self.assertEqual(
            len(ctx_n.captured_queries), len(ctx_3n.captured_queries),
            'Devis C&I : le nombre de requêtes a grandi avec le nombre de '
            'lignes (bloc C&I calculé en liste ?).')
        self.assertEqual(
            [q['sql'] for q in ctx_3n.captured_queries
             if '"stock_categorie"' in q['sql']], [])
        self.assertEqual(_ecritures(ctx_3n), [])

    def _comparer_au_document(self, ligne):
        """La ligne de liste = le chemin DOCUMENT (``build_quote_data`` sans
        ``_totaux_seuls``, que le correctif ne touche pas) : total, nombre
        d'options, carte A/B au centime. ACAL2085 (option a) : la liste ne
        calcule pas le retour, son ``roi`` vaut ``None`` (le détail le sert)."""
        from apps.ventes.quote_engine.builder import build_quote_data
        data = build_quote_data(Devis.objects.get(pk=ligne['id']),
                                {'pdf_mode': 'onepage'})
        total = data.get('display_total_multi')
        self.assertEqual(ligne['total_affiche'],
                         data['display_total'] if total is None else total)
        self.assertEqual(ligne['nb_options'], data['nb_options'])
        if data['nb_options'] != 2:
            self.assertIsNone(ligne['comparaison_options'])
            return data
        carte = ligne['comparaison_options']
        for cote, cle in (('sans', 'totaux_sans'), ('avec', 'totaux_avec')):
            for champ in ('ttc', 'ht_net', 'remise'):
                self.assertEqual(carte[cote][champ], data[cle].get(champ))
        self.assertIsNone(carte['roi'])
        return data

    #: Le retour que le DÉTAIL sert (et la liste ne sert plus : option a).
    CHAMPS_RETOUR = ('prod_kwh', 'prod_kwh_sans', 'prod_kwh_avec',
                     'eco_s_ann', 'eco_a_ann', 'roi_s', 'roi_a')

    def test_figures_de_liste_inchangees_tous_marches(self):
        """ERR-PERF-DEVIS-LISTE-CI-N1 (règle #4) — résidentiel, commercial,
        industriel, agricole, chacun en brouillon et envoyé : les figures de
        la liste sont celles du document ET les totaux calculés à la main
        (HT × 1,20, multiples de 100 : aucun arrondi n'y touche)."""
        from apps.ventes.quote_engine.builder import display_totals
        saisies = {'saisies_economie_pompage': self._saisies_pompage()}
        cas = []
        for envoye in (False, True):
            base = len(cas) * 10
            cas += [
                (self._devis_chiffre(base + 1, 'residentiel', LIGNES_MONO,
                                     envoye=envoye), 144000.0, None),
                (self._devis_chiffre(base + 2, 'residentiel', LIGNES_DEUX,
                                     deux=True, envoye=envoye),
                 None, (144000.0, 216000.0)),
                (self._devis_chiffre(base + 3, 'commercial', LIGNES_MONO,
                                     envoye=envoye, lead=True,
                                     etude=self._etude_ci('commercial')),
                 144000.0, None),
                (self._devis_chiffre(base + 4, 'industriel', LIGNES_DEUX,
                                     deux=True, envoye=envoye, lead=True,
                                     etude=self._etude_ci('industriel')),
                 None, (144000.0, 216000.0)),
                (self._devis_chiffre(base + 5, 'agricole', LIGNES_POMPAGE,
                                     envoye=envoye, lead=True, etude=saisies),
                 36000.0, None),
            ]
        resp, _ctx = self._get_liste()
        lignes = {r['id']: r for r in self._lignes(resp)}
        self.assertEqual(len(lignes), len(cas))
        for devis, total, options in cas:
            with self.subTest(devis=devis.reference,
                              mode=devis.mode_installation,
                              statut=devis.statut):
                ligne = lignes[devis.pk]
                data = self._comparer_au_document(ligne)
                if total is not None:
                    self.assertEqual(ligne['total_affiche'], total)
                else:
                    carte = ligne['comparaison_options']
                    self.assertEqual(
                        (carte['sans']['ttc'], carte['avec']['ttc']), options)
                    self.assertIn(ligne['total_affiche'], options)
                # Le moteur a bien répondu (pas le repli léger), et seul le
                # chemin de liste saute le bloc C&I : le document le garde.
                donnees = {}
                display_totals(Devis.objects.get(pk=devis.pk), donnees=donnees)
                self.assertTrue(donnees)
                self.assertNotIn('economie_ci', donnees)
                if devis.mode_installation in ('commercial', 'industriel'):
                    self.assertIn('economie_ci', data)

    @staticmethod
    def _saisies_pompage():
        import json
        from pathlib import Path
        return json.loads(
            (Path(__file__).resolve().parent.parent / 'contract_samples'
             / 'economie_pompage.json').read_text(encoding='utf-8')
        )['saisies_economie_pompage']['exemple']

    def test_carte_ab_en_liste(self):
        """La carte A/B reste servie EN LISTE, mêmes valeurs qu'au détail, sauf
        ``roi`` (ACAL2085, option a) : ``None`` en liste, au détail les nombres
        du document (``build_quote_data``)."""
        from apps.ventes.quote_engine.builder import build_quote_data
        self._seed_devis(6)
        resp, _ctx = self._get_liste()
        lignes = self._lignes(resp)
        deux = [r for r in lignes if r.get('nb_options') == 2]
        self.assertTrue(deux)
        for ligne in lignes:
            detail = self.api.get('%s%s/' % (DEVIS_URL, ligne['id']))
            self.assertEqual(detail.status_code, 200)
            self.assertEqual(ligne['total_affiche'],
                             detail.data['total_affiche'])
            self.assertEqual(ligne['nb_options'], detail.data['nb_options'])
            carte = detail.data['comparaison_options']
            if carte is None:
                self.assertIsNone(ligne['comparaison_options'])
                continue
            self.assertEqual(ligne['comparaison_options'], dict(carte, roi=None))
            data = build_quote_data(Devis.objects.get(pk=ligne['id']),
                                    {'pdf_mode': 'onepage'})
            for champ in self.CHAMPS_RETOUR:
                self.assertEqual(carte['roi'][champ], data.get(champ), champ)
            # La puissance de CHAQUE option, celle du document : l'écran n'a
            # plus à additionner les panneaux des deux.
            for option in ('sans', 'avec'):
                self.assertEqual(
                    carte[option]['kwc'],
                    data[f'puissance_kwc_{option}'] or data['puissance_kwc'])
        for ligne in deux:
            carte = ligne['comparaison_options']
            self.assertIsNotNone(carte['sans']['ttc'])
            self.assertIsNotNone(carte['avec']['ttc'])

    def test_liste_mono_option_ne_relit_pas_la_pose(self):
        """Lot 24 (liste des devis) — à UNE option, le chemin de liste
        (``display_totals`` → ``_totaux_seuls``) ne relit plus la pose du
        calepinage (``productible_pose_servi`` → ``resultat_servi`` →
        ``resultat_calepinage``) : aucun total n'en dépend. ACAL2085 (option
        a) : à DEUX options non plus (la liste sert ``roi = None``). Les
        figures de liste restent celles du document au centime : devis avec
        pose, à deux options, sans calepinage.

        Test-du-test : ``etude_chiffrage.liste_sans_roi`` rendu inerte ⇒ le
        devis à deux options est lu pendant la liste."""
        from apps.ventes.quote_engine.builder import display_totals
        pose = self._devis_chiffre(41, 'residentiel', LIGNES_MONO)
        deux = self._devis_chiffre(42, 'residentiel', LIGNES_DEUX, deux=True)
        nu = self._devis_chiffre(43, 'residentiel', LIGNES_MONO)
        avec_calepinage = {pose.pk, deux.pk}
        lus = []

        def _servi(devis_id, *_args, **_kwargs):
            lus.append(devis_id)
            return dict(SERVI_POSE) if devis_id in avec_calepinage else None

        with mock.patch('apps.calepinage.selectors_devis.'
                        'productible_pose_servi', side_effect=_servi):
            resp, _ctx = self._get_liste()
            lus_en_liste = list(lus)
            lignes = {r['id']: r for r in self._lignes(resp)}
            for devis in (pose, nu):
                donnees = {}
                display_totals(Devis.objects.get(pk=devis.pk), donnees=donnees)
                self.assertTrue(donnees, 'moteur en échec : repli léger')
            lus_en_liste += lus[len(lus_en_liste):]
            del lus[:]
            documents = {devis.pk: self._comparer_au_document(lignes[devis.pk])
                         for devis in (pose, deux, nu)}
        # (b) la liste ne relit pas la pose d'un devis à une option…
        self.assertNotIn(pose.pk, lus_en_liste)
        self.assertNotIn(nu.pk, lus_en_liste)
        # … ni à deux options (ACAL2085, option a : ``roi`` vaut ``None``).
        self.assertNotIn(deux.pk, lus_en_liste)
        # (c) le document complet la relit.
        self.assertIn(pose.pk, lus)
        # (a) parité : ``_comparer_au_document`` ci-dessus, plus les totaux
        # posés à la main (HT × 1,20, multiples de 100).
        self.assertEqual(lignes[pose.pk]['total_affiche'], 144000.0)
        self.assertEqual(lignes[nu.pk]['total_affiche'], 144000.0)
        carte = lignes[deux.pk]['comparaison_options']
        self.assertEqual((carte['sans']['ttc'], carte['avec']['ttc']),
                         (144000.0, 216000.0))
        # La pose change bien le document (sinon ce test ne prouve rien) :
        # mêmes lignes, production différente avec et sans calepinage.
        self.assertNotEqual(documents[pose.pk]['prod_kwh'],
                            documents[nu.pk]['prod_kwh'])

    @staticmethod
    def _lignes_calepinage(ctx):
        """Lot 25 — requêtes qui CHARGENT une ligne ``calepinage_calepinage``
        (sa colonne ``resultat`` dans la clause SELECT ; un ``Exists`` de
        l'annotation du viewset ne la charge pas)."""
        return sum(1 for q in ctx.captured_queries
                   if '"calepinage_calepinage"."resultat"'
                   in q['sql'].split(' FROM ')[0])

    def test_liste_lit_chaque_calepinage_une_fois_par_page(self):
        """Lot 25 (liste des devis, suite) — ``DevisViewSet.list`` ouvre
        ``calepinage.selectors.lignes_lues_une_fois`` autour de TOUTE la page
        (GET, lecture seule) : un devis ou un calepinage déjà lu pendant la
        page n'est plus relu en base. Page : devis à deux options dont deux
        PARTAGENT un calepinage (le second par une variante), un à deux
        options avec son propre calepinage, un à deux options sans
        calepinage, des mono-option. Bornes : lignes chargées au plus celles
        de la même page SANS le bloc de page, au plus 3 par devis listé ;
        valeurs servies identiques avec et sans le bloc ; rien ne survit à la
        requête (une seconde page relit autant, mémoire vide après) ; aucune
        écriture.

        Test-du-test : retirer le bloc de ``DevisViewSet.list`` ⇒ le
        sélecteur n'est plus ouvert par la page (``ouvertures`` vide)."""
        import contextlib
        from apps.calepinage import selectors as cal_selectors
        from apps.calepinage.models import Calepinage, CalepinageVariante
        deux = [self._devis_chiffre(71 + i, 'residentiel', LIGNES_DEUX,
                                    deux=True) for i in range(4)]
        monos = [self._devis_chiffre(81 + i, 'residentiel', LIGNES_MONO)
                 for i in range(2)]
        partage = Calepinage.objects.create(
            company=self.company, client=deux[0].client, devis=deux[0],
            titre='Lot25 partagé')
        CalepinageVariante.objects.create(
            company=self.company, calepinage=partage, nom='Option B',
            devis=deux[1])
        Calepinage.objects.create(
            company=self.company, client=deux[2].client, devis=deux[2],
            titre='Lot25 propre')
        Calepinage.objects.create(
            company=self.company, client=monos[0].client, devis=monos[0],
            titre='Lot25 mono')
        # Le partage est réel : le devis B lit le calepinage de A.
        self.assertEqual(
            cal_selectors.calepinage_du_devis(deux[1].pk, self.company).pk,
            partage.pk)

        with mock.patch.object(cal_selectors, 'lignes_lues_une_fois',
                               side_effect=contextlib.nullcontext):
            sans, ctx_sans = self._get_liste()

        vrai = cal_selectors.lignes_lues_une_fois
        ouvertures = []

        def _espion():
            ouvertures.append(cal_selectors._memoire() is None)
            return vrai()

        with mock.patch.object(cal_selectors, 'lignes_lues_une_fois',
                               side_effect=_espion):
            avec, ctx_avec = self._get_liste()
        self.assertTrue(ouvertures, 'la page n\'ouvre pas le bloc')
        self.assertTrue(ouvertures[0], 'le bloc de page est le plus extérieur')
        self.assertIsNone(cal_selectors._memoire())
        self.assertEqual(_ecritures(ctx_avec), [])

        lignes_avec = self._lignes(avec)
        self.assertEqual(len(lignes_avec), len(deux) + len(monos))
        self.assertEqual(lignes_avec, self._lignes(sans))
        charges_avec = self._lignes_calepinage(ctx_avec)
        # ACAL2085 (option a) — la liste ne relit plus la pose : aucun
        # ``resultat`` de calepinage chargé, avec ou sans le bloc de page.
        self.assertEqual(charges_avec, 0)
        self.assertLessEqual(charges_avec, self._lignes_calepinage(ctx_sans))

        # Rien ne survit d'une requête à l'autre : la page suivante relit.
        encore, ctx_encore = self._get_liste()
        self.assertEqual(self._lignes(encore), lignes_avec)
        self.assertEqual(self._lignes_calepinage(ctx_encore), charges_avec)
        self.assertIsNone(cal_selectors._memoire())
