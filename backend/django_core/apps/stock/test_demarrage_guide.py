"""Le démarrage guidé : quatre étapes gardées, un import qui s'annule en entier.

Run :
    python manage.py test apps.stock.test_demarrage_guide -v 2
"""
import itertools
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import SessionComptage
from apps.roles.models import Role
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
    'Nom,SKU,Prix de vente,Quantité\n'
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

    # ── Droits et sociétés ──────────────────────────────────────────────────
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
