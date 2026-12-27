"""Le démarrage guidé : quatre étapes gardées, un import qui s'annule en entier.

Run :
    python manage.py test apps.stock.test_demarrage_guide -v 2
"""
import itertools
import json
import threading
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import TestCase, TransactionTestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import SessionComptage
from apps.installations.tests_verrous_du_chantier import attendre_qu_on_me_bloque, ensemble
from apps.roles.models import Role
from apps.stock import demarrage
from apps.stock.lieux import lieux_ouverts
from apps.stock.models import ContexteMouvement, EmplacementStock, MouvementStock, Produit, StockEmplacement
from apps.stock.models_gestes import ArticleImporte, EtapeDemarrage, ImportDemarrage
from apps.stock.services import record_stock_movement
from authentication.models import Company

User = get_user_model()
_seq = itertools.count(1)
URL = '/api/django/stock/demarrage/'
with open(Path(__file__).parent / 'contract_samples' / 'demarrage_guide.json', encoding='utf-8') as _f:
    CONTRAT = json.load(_f)
ROUTES = CONTRAT['autres_routes']
FICHIER = (
    'Nom,SKU,Prix vente,Quantité\n'
    'Panneau 710 W,PAN-JK-710,900,160\n'
    'Variateur 5,VAR-VE-55,4000,2\n'
    'Rail aluminium,STR-R42,120,240\n'
    'Rail aluminium 3,STR-R42,120,240\n'
    'Boulon,FIX-M10,1,0\n')


def cles(valeur):
    if isinstance(valeur, dict):
        return {k: cles(v) for k, v in valeur.items()}
    if isinstance(valeur, list) and valeur and isinstance(valeur[0], dict):
        return [cles(valeur[0])]
    return None


class DemarrageTests(TestCase):
    def setUp(self):
        self.company, self.reda, self.api = self._societe()
        lieux_ouverts(self.company)

    def _societe(self):
        n = next(_seq)
        company = Company.objects.create(slug=f'demar-{n}', nom=f'Démarrage {n}')
        return (company, *self._compte(company, 'Directeur', [
            'stock_voir', 'stock_creer', 'stock_modifier', 'stock_magasin']))

    def _compte(self, company, role, droits):
        user = User.objects.create_user(
            username=f'demar-{next(_seq)}', password='x', company=company, first_name='Reda',
            role=Role.objects.create(company=company, nom=role, permissions=droits), role_legacy='responsable')
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return user, api

    def _envoyer(self, ecrire=True, texte=FICHIER, api=None, **entetes):
        fichier = SimpleUploadedFile('stock-depot.csv', texte.encode(), content_type='text/csv')
        return (api or self.api).post(
            f'{URL}import/', {'file': fichier, 'ecrire': 'true' if ecrire else 'false'},
            format='multipart', **entetes)

    def _importer(self, **options):
        r = self._envoyer(**options)
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()['import']

    def _annuler(self, pk, api=None, **entetes):
        return (api or self.api).post(f'{URL}imports/{pk}/annuler/', **entetes)

    def _etape(self, cle, etat, api=None):
        return (api or self.api).post(f'{URL}etapes/{cle}/', {'etat': etat}, format='json')

    def _article(self, sku):
        return Produit.objects.get(company=self.company, sku=sku)

    # ── Avancement ──────────────────────────────────────────────────────────
    def test_societe_sans_rien(self):
        r = self.api.get(URL)
        self.assertEqual(r.status_code, 200, r.content)
        corps = r.json()
        self.assertEqual([e['etat'] for e in corps['etapes']], ['a_faire'] * 4)
        self.assertEqual([e['titre'] for e in corps['etapes']],
                         [e['titre'] for e in CONTRAT['exemple']['etapes']])
        self.assertEqual((corps['imports'], corps['termine'], corps['importer']), ([], False, True))

    def test_lire_n_ecrit_rien_et_garde_l_etape(self):
        r = self._envoyer(ecrire=False)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {
            'fichier': 'stock-depot.csv', 'lus': 5, 'import': None, 'lignes_a_corriger': []})
        self.assertFalse(Produit.objects.filter(company=self.company).exists())
        etape = self.api.get(URL).json()['etapes'][0]
        self.assertEqual(cles(etape), cles(CONTRAT['exemple']['etapes'][0]))
        self.assertEqual((etape['etat'], etape['lus'], etape['commence']['par']), ('en_cours', 5, 'Reda'))
        self.assertTrue(etape['commence']['le'])

    def test_etape_finie_puis_relue(self):
        r = self._etape('lieux', 'fait')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(cles(r.json()), cles(ROUTES['etape']['exemple']))
        relue = self.api.get(URL).json()['etapes'][1]
        self.assertEqual(relue, r.json())
        self.assertEqual(relue['termine']['par'], 'Reda')
        self.assertEqual(self._etape('lieux', 'fait').json(), relue)
        self.assertIsNone(self._etape('lieux', 'en_cours').json()['termine'])

    def test_comptage_fini_quand_tous_les_lieux_le_sont(self):
        r = self._etape('comptage', 'fait')
        self.assertEqual(r.status_code, 409, r.content)
        lieux = list(EmplacementStock.objects.filter(company=self.company, archived=False))
        self.assertIn(lieux[0].nom, r.json()['detail'])
        self.assertFalse(EtapeDemarrage.objects.filter(company=self.company).exists())
        for lieu in lieux:
            SessionComptage.objects.create(
                company=self.company, reference=f'CYC-D-{next(_seq)}', emplacement=lieu, created_by=self.reda,
                statut=SessionComptage.Statut.TERMINE)
        self.assertEqual(self._etape('comptage', 'fait').status_code, 200)
        self.assertEqual({li['etat'] for li in self.api.get(URL).json()['comptage']}, {'fait'})

    def test_etape_mal_demandee(self):
        self.assertEqual(self._etape('autre', 'fait').status_code, 404)
        r = self._etape('lieux', 'peut-être')
        self.assertEqual(r.status_code, 400)
        self.assertIn('etat', r.json())

    # ── Import ──────────────────────────────────────────────────────────────
    def test_importer_conforme_au_contrat(self):
        r = self._envoyer()
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(cles(r.json()), cles(ROUTES['importer']['exemple']))
        fait = r.json()['import']
        self.assertEqual((fait['ecrits'], fait['a_corriger'], fait['annulable']), (4, 1, True))
        self.assertEqual([li['ligne'] for li in r.json()['lignes_a_corriger']], [4])
        self.assertEqual(ArticleImporte.objects.filter(lot=fait['id'], mouvement__isnull=False).count(), 3)
        self.assertNotIn('prix', json.dumps(self.api.get(URL).json()))

    def test_fichier_refuse_en_clair(self):
        for nom, contenu in (('stock.xlsx', b'pas un classeur'), ('stock.csv', b'')):
            r = self.api.post(f'{URL}import/', {
                'file': SimpleUploadedFile(nom, contenu), 'ecrire': 'true'}, format='multipart')
            self.assertEqual(r.status_code, 400, r.content)
            self.assertIn('file', r.json())
        self.assertFalse(ImportDemarrage.objects.exists())

    def test_rejeu_un_seul_import(self):
        premier = self._envoyer(HTTP_IDEMPOTENCY_KEY='demar-1')
        self.assertEqual(self._envoyer(HTTP_IDEMPOTENCY_KEY='demar-1').json(), premier.json())
        self.assertEqual(ImportDemarrage.objects.count(), 1)
        autre = self._envoyer(texte=FICHIER + 'Vis,V-1,1,5\n', HTTP_IDEMPOTENCY_KEY='demar-1')
        self.assertGreaterEqual(autre.status_code, 400)
        self.assertEqual(ImportDemarrage.objects.count(), 1)

    # ── Annulation ──────────────────────────────────────────────────────────
    def test_annuler_un_import(self):
        fait = self._importer()
        r = self._annuler(fait['id'], HTTP_IDEMPOTENCY_KEY='annul-1')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['retires'], 4)
        self.assertEqual(cles(r.json()), cles(ROUTES['annuler']['exemple']))
        articles = Produit.objects.filter(company=self.company)
        self.assertEqual(sorted(articles.values_list('is_archived', 'quantite_stock')), [(True, 0)] * 4)
        entrees = ArticleImporte.objects.filter(mouvement__isnull=False).values('mouvement')
        self.assertEqual(MouvementStock.objects.filter(pk__in=entrees).count(), 3)
        self.assertEqual(ContexteMouvement.objects.filter(annulation_de__in=entrees).count(), 3)
        self.assertEqual(self._annuler(fait['id'], HTTP_IDEMPOTENCY_KEY='annul-1').json(), r.json())
        self.assertEqual(self._annuler(fait['id']).status_code, 409)
        self.assertEqual(MouvementStock.objects.filter(company=self.company).count(), 6)
        self.assertEqual(self.api.get(URL).json()['imports'][0]['annule']['par'], 'Reda')

    def test_annuler_ne_compte_que_les_articles_retires_par_ce_geste(self):
        fait = self._importer()
        Produit.objects.filter(pk=self._article('FIX-M10').pk).update(is_archived=True)
        r = self._annuler(fait['id'])
        self.assertEqual((r.status_code, r.json()['retires']), (200, 3))

    def test_sans_droit_prix_la_colonne_prix_d_achat_n_est_pas_lue(self):
        user, api = self._compte(
            self.company, 'Commercial responsable', ['stock_voir', 'stock_creer', 'stock_magasin'])
        self.assertFalse(user.can_view_buy_prices)
        r = self._envoyer(api=api, texte="Nom,SKU,Prix de vente,Prix d'achat,Quantité\nOnd,ND-1,100,abc77.77,5\n")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.json()['import']['ecrits'], r.json()['lignes_a_corriger']), (1, []))
        self.assertNotIn('77.77', r.content.decode())
        self.assertEqual(self._article('ND-1').prix_achat, 0)

    def test_refuser_s_il_a_servi(self):
        fait = self._importer()
        rail = self._article('STR-R42')
        record_stock_movement(
            company=self.company, produit=rail, type_mouvement=MouvementStock.TypeMouvement.SORTIE, quantite=1,
            quantite_avant=240, quantite_apres=239, created_by=self.reda, reference='', note='pour un chantier')
        StockEmplacement.objects.create(
            company=self.company, produit=self._article('VAR-VE-55'), quantite=1,
            emplacement=EmplacementStock.objects.filter(company=self.company, is_principal=False).first())
        r = self._annuler(fait['id'])
        self.assertEqual(r.status_code, 409, r.content)
        # `error` : l'enveloppe commune à tous les refus.
        corps = {k: v for k, v in r.json().items() if k != 'error'}
        self.assertEqual(cles(corps), cles(ROUTES['annuler']['refus_409']))
        self.assertEqual(r.json()['detail'], ROUTES['annuler']['refus_409']['detail'])
        attendus = [{'id': rail.pk, 'nom': 'Rail aluminium'},
                    {'id': self._article('VAR-VE-55').pk, 'nom': 'Variateur 5'}]
        self.assertEqual(r.json()['articles'], attendus)
        self.assertFalse(Produit.objects.filter(company=self.company, is_archived=True).exists())
        self.assertEqual(self._article('PAN-JK-710').quantite_stock, 160)
        servi = self.api.get(URL).json()
        self.assertEqual(cles(servi), cles(CONTRAT['exemple']))
        self.assertEqual((servi['imports'][0]['servis'], servi['imports'][0]['annulable']), (attendus, False))

    def test_un_document_suffit_a_refuser(self):
        from apps.stock.models import KitComposant, KitProduit
        fait = self._importer()
        boulon = self._article('FIX-M10')
        kit = KitProduit.objects.create(company=self.company, nom='Fixation')
        KitComposant.objects.create(kit=kit, produit=boulon, quantite=1)
        r = self._annuler(fait['id'])
        self.assertEqual((r.status_code, r.json()['articles']), (409, [{'id': boulon.pk, 'nom': 'Boulon'}]))

    def test_la_trace_d_import_ne_retient_pas_l_article(self):
        from apps.stock.views.produit import _references_vivantes
        self._importer()
        self.assertEqual(_references_vivantes(self._article('FIX-M10')), {})
        self.assertNotIn('Article importé', str(_references_vivantes(self._article('PAN-JK-710'))))

    def test_un_brouillon_de_reception_suffit_a_refuser(self):
        from apps.stock.models import BonCommandeFournisseur, DetailReception, Fournisseur, ReceptionFournisseur
        fait = self._importer()
        boulon = self._article('FIX-M10')
        commande = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-D-1',
            fournisseur=Fournisseur.objects.create(company=self.company, nom='Solaire Sud'))
        reception = ReceptionFournisseur.objects.create(
            company=self.company, reference='REC-D-1', bon_commande=commande)
        DetailReception.objects.create(company=self.company, reception=reception, saisie={
            'autres': [{'produit': boulon.pk, 'quantite': 1}]})
        self.assertEqual(self._annuler(fait['id']).status_code, 409)

    # ── Réimporter après une annulation ─────────────────────────────────────
    def test_reimporter_reprend_les_articles_annules(self):
        premier = self._importer(texte=FICHIER + 'Vis sans référence,,3,7\n')
        numeros = set(Produit.objects.filter(company=self.company).values_list('pk', flat=True))
        self.assertEqual(self._annuler(premier['id']).status_code, 200)
        corrige = FICHIER.replace('Panneau 710 W,PAN-JK-710,900,160', 'Panneau 710,PAN-JK-710,950,150')
        r = self._envoyer(texte=corrige + 'Vis sans référence,,3,7\n')
        second = r.json()['import']
        self.assertEqual((second['ecrits'], second['a_corriger'], second['annulable']), (5, 1, True), r.json())
        articles = Produit.objects.filter(company=self.company)
        self.assertEqual(set(articles.values_list('pk', flat=True)), numeros)
        self.assertFalse(articles.filter(is_archived=True).exists())
        panneau = self._article('PAN-JK-710')
        self.assertEqual((panneau.nom, panneau.prix_vente, panneau.quantite_stock), ('Panneau 710', 950, 150))
        entree = ArticleImporte.objects.get(lot=second['id'], produit=panneau).mouvement
        self.assertEqual((entree.type_mouvement, entree.quantite, entree.quantite_avant), ('entree', 150, 0))
        self.assertIsNone(ArticleImporte.objects.get(lot=second['id'], produit=self._article('FIX-M10')).mouvement)
        # Et l'annulation reste possible, autant de fois qu'il le faut.
        self.assertEqual(self._annuler(second['id']).status_code, 200)
        self.assertEqual(self._importer()['ecrits'], 4)
        self.assertEqual(self._annuler(second['id']).status_code, 409)

    def test_reimporter_n_herite_pas_du_fichier_annule(self):
        premier = self._importer(texte='Nom,SKU,Prix vente,Marque\nRail,R-1,999,Erreur\n')
        self._annuler(premier['id'])
        self._importer(texte='Nom,SKU\nRail,R-1\n')
        self.assertEqual((self._article('R-1').prix_vente, self._article('R-1').marque), (0, None))

    def test_archive_a_la_main_reste_un_doublon(self):
        def raisons():
            r = self._envoyer(texte='Nom,SKU,Quantité\nBoulon,FIX-M10,4\n')
            self.assertEqual(r.json()['import']['ecrits'], 0)
            return [li['raison'] for li in r.json()['lignes_a_corriger']]

        premier = self._importer()
        self.assertEqual(raisons(), ['doublon (SKU existe)'])
        boulon = self._article('FIX-M10')

        def archiver(archive):
            boulon.refresh_from_db()
            boulon.is_archived = archive
            boulon.save(update_fields=['is_archived'])

        archiver(True)
        self.assertEqual(raisons(), ['doublon (SKU existe, article archivé)'])
        self.assertEqual(self._annuler(premier['id']).status_code, 200)
        self.assertEqual(raisons(), ['doublon (SKU existe, article archivé)'])
        # Annulé, repris à la main, puis archivé à la main : c'est un choix, on n'y touche pas.
        archiver(False)
        self._annuler(self._importer(texte='Nom,SKU\nVis,V-9\n')['id'])
        boulon = self._article('V-9')
        archiver(False)
        archiver(True)
        self.assertEqual([li['raison'] for li in self._envoyer(
            texte='Nom,SKU\nVis,V-9\n').json()['lignes_a_corriger']], ['doublon (SKU existe, article archivé)'])
        boulon = self._article('FIX-M10')
        archiver(True)
        self.assertEqual(raisons(), ['doublon (SKU existe, article archivé)'])
        self.assertTrue(self._article('FIX-M10').is_archived)

    def test_l_article_annule_d_une_autre_societe_n_est_pas_repris(self):
        self._annuler(self._importer()['id'])
        autre, _user, api = self._societe()
        self.assertEqual(self._importer(api=api)['ecrits'], 4)
        self.assertEqual(Produit.objects.filter(company=autre).count(), 4)
        self.assertEqual(Produit.objects.filter(company=self.company, is_archived=True).count(), 4)

    # ── Droits et sociétés ──────────────────────────────────────────────────
    # ── L'ancien écran ──────────────────────────────────────────────────────
    def _ancien(self, texte=FICHIER, **options):
        fichier = SimpleUploadedFile('liste-produits.csv', texte.encode(), content_type='text/csv')
        return self.api.post(
            '/api/django/imports/commit/', {'file': fichier, 'target': 'products', **options}, format='multipart')

    def test_l_import_de_l_ancien_ecran_s_annule(self):
        r = self._ancien()
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(sorted(r.json()), [
            'created', 'ecrasements', 'ecraser', 'job_id', 'mode', 'ok', 'refuses', 'skipped', 'statut', 'target',
            'total', 'updated'])
        self.assertEqual((r.json()['created'], r.json()['statut'], r.json()['total']), (4, 'partiel', 5))
        self.assertFalse(EtapeDemarrage.objects.filter(company=self.company).exists())
        fait, = self.api.get(URL).json()['imports']
        self.assertEqual(
            (fait['fichier'], fait['ecrits'], fait['a_corriger'], fait['annulable']),
            ('liste-produits.csv', 4, 1, True))
        r = self._annuler(fait['id'])
        self.assertEqual((r.status_code, r.json()['retires']), (200, 4), r.content)
        self.assertEqual(
            sorted(Produit.objects.filter(company=self.company).values_list('is_archived', 'quantite_stock')),
            [(True, 0)] * 4)
        self.assertEqual(MouvementStock.objects.filter(company=self.company).count(), 6)
        self.assertEqual(self._annuler(fait['id']).status_code, 409)
        # Aucune étape n'avait été posée : l'annulation n'en invente pas.
        self.assertFalse(EtapeDemarrage.objects.filter(company=self.company).exists())

    def test_annuler_un_import_de_l_ancien_ecran_garde_l_etape_finie_avant_lui(self):
        self._etape('articles', 'fait')
        self.assertEqual(self._ancien().status_code, 200)
        self.assertEqual(self._annuler(ImportDemarrage.objects.get().pk).status_code, 200)
        self.assertEqual(self.api.get(URL).json()['etapes'][0]['etat'], 'fait')

    def test_annuler_rouvre_l_etape_finie_sur_les_articles_retires(self):
        self.assertEqual(self._ancien().status_code, 200)
        self._etape('articles', 'fait')
        self.assertEqual(self._annuler(ImportDemarrage.objects.get().pk).status_code, 200)
        self.assertEqual(self.api.get(URL).json()['etapes'][0]['etat'], 'en_cours')

    def test_l_ancien_ecran_sans_rien_d_ecrit_ne_laisse_aucun_lot(self):
        r = self._ancien(rollback_on_error='true')
        self.assertEqual((r.status_code, r.json()['created'], r.json()['statut']), (200, 0, 'echec'), r.content)
        self.assertEqual(self._ancien(texte='Nom,SKU\n,X-1\n').json()['created'], 0)
        self.assertEqual(self._ancien(mode='upsert').status_code, 409)
        self.assertFalse(ImportDemarrage.objects.exists())
        self.assertFalse(ArticleImporte.objects.exists())
        self.assertFalse(Produit.objects.filter(company=self.company).exists())

    def test_autre_societe(self):
        fait = self._importer()
        _societe, _user, api = self._societe()
        self.assertEqual(self._annuler(fait['id'], api=api).status_code, 404)
        self.assertEqual(api.get(URL).json()['imports'], [])
        self.assertEqual(self._article('PAN-JK-710').quantite_stock, 160)

    def test_droits(self):
        fait = self._importer()
        _user, magasin = self._compte(self.company, 'Magasinier', ['stock_voir', 'stock_magasin'])
        vu = magasin.get(URL).json()
        self.assertEqual((vu['importer'], vu['avancer'], vu['imports'][0]['annulable']), (False, True, False))
        self.assertEqual(self._envoyer(api=magasin).status_code, 403)
        self.assertEqual(self._annuler(fait['id'], api=magasin).status_code, 403)
        self.assertEqual(self._etape('lieux', 'fait', api=magasin).status_code, 200)
        _user, commercial = self._compte(self.company, 'Commercial responsable', ['stock_voir', 'stock_creer'])
        self.assertEqual(self._annuler(fait['id'], api=commercial).status_code, 403)
        _user, lecteur = self._compte(self.company, 'Lecteur', ['stock_voir'])
        self.assertEqual(lecteur.get(URL).status_code, 200)
        self.assertEqual(self._etape('lieux', 'fait', api=lecteur).status_code, 403)

    def test_requetes_constantes(self):
        def requetes():
            with CaptureQueriesContext(connection) as vues:
                self.assertEqual(self.api.get(URL).status_code, 200)
            return len(vues)

        self._importer(texte='Nom,SKU,Quantité\nVis,V-0,3\n')
        avant = requetes()
        self._importer(texte='Nom,SKU,Quantité\n' + ''.join(f'Article {n},A-{n},5\n' for n in range(30)))
        self.assertEqual(requetes(), avant)
        self.assertLess(avant, 30)

    def test_annuler_soixante_articles(self):
        def cout(n, prefixe):
            fait = self._importer(texte='Nom,SKU,Quantité\n' + ''.join(
                f'Article {prefixe}{i},{prefixe}{i},5\n' for i in range(n)))
            with CaptureQueriesContext(connection) as vues:
                self.assertEqual(self._annuler(fait['id']).status_code, 200)
            return len(vues)

        petit, grand = cout(10, 'P-'), cout(60, 'G-')
        self.assertLessEqual((grand - petit) / 50, 10)


class DeuxAnnulationsTests(TransactionTestCase):
    """Le même import annulé au même moment, depuis deux connexions."""
    _societe, _compte = DemarrageTests._societe, DemarrageTests._compte
    _envoyer, _importer = DemarrageTests._envoyer, DemarrageTests._importer

    def test_une_seule_passe(self):
        DemarrageTests.setUp(self)
        fait = self._importer()
        self.api.get(URL)  # les routes se chargent hors de la course
        tenu, vraie = threading.Event(), demarrage.articles_qui_ont_servi

        def lente(*args):
            if not tenu.is_set():
                tenu.set()
                attendre_qu_on_me_bloque()
            return vraie(*args)

        def annuler(attendre):
            api = APIClient(raise_request_exception=False)
            api.force_authenticate(self.reda)
            if attendre:
                tenu.wait(30)
            r = api.post(f"{URL}imports/{fait['id']}/annuler/")
            return r.status_code, r.json().get('detail', '')

        with mock.patch.object(demarrage, 'articles_qui_ont_servi', lente):
            premier, second = ensemble(lambda: annuler(False), lambda: annuler(True))
        self.assertEqual((premier[0], second[0]), (200, 409), (premier, second))
        self.assertIn('déjà annulé', second[1])
        self.assertEqual(MouvementStock.objects.filter(company=self.company).count(), 6)
        self.assertEqual(set(Produit.objects.values_list('quantite_stock', 'is_archived')), {(0, True)})
