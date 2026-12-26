"""Le journal du stock : une ligne par geste ou mouvement, sans aucun prix."""
import json
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from openpyxl import load_workbook
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import ComponentSerial, Installation, Intervention
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SELF
from apps.stock.models import (
    ContexteMouvement, EmplacementStock, GesteStock, LigneGeste, MouvementStock, PointAVerifier,
    Produit, ProfilLieu, TransfertStock,
)
from apps.stock.services_sortie import note_deja_sorti
from authentication.models import Company

User = get_user_model()
URL = '/api/django/stock/journal/'
ECHANTILLON = Path(__file__).parent / 'contract_samples' / 'journal_stock.json'


class JournalDuStockTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Journal Co', slug='journal-co')
        self.autre = Company.objects.create(nom='Voisine', slug='journal-voisine')
        self.magasinier = self._compte('magasinier', [
            'stock_voir', 'stock_mouvement', 'stock_magasin', 'achats_receptionner', 'installation_voir'])
        self.technicien = self._compte('technicien', ['stock_voir', 'installation_voir', SCOPE_SELF])
        self.depot = EmplacementStock.objects.create(company=self.company, nom='Dépôt principal', is_principal=True)
        self.camion = EmplacementStock.objects.create(company=self.company, nom='Camionnette Youssef')
        ProfilLieu.objects.create(company=self.company, emplacement=self.camion, est_camionnette=True)
        client = Client.objects.create(company=self.company, nom='Idrissi', prenom='Sami')
        self.chantier = Installation.objects.create(
            company=self.company, reference='CHT-202612-0009', client=client, site_ville='Mohammedia')
        self.articles = [Produit.objects.create(
            company=self.company, nom=f'Article {i}', sku=f'JRN-{i}', prix_achat='7531.17',
            prix_vente='9642.83', quantite_stock=50) for i in range(5)]

    def _compte(self, nom, permissions):
        role = Role.objects.create(company=self.company, nom=nom, permissions=permissions)
        return User.objects.create_user(
            username=f'journal-{nom}', password='x', company=self.company, role=role,
            first_name=nom.title())

    def _mouvement(self, type_mouvement, quantite, avant, apres, produit=None, **extra):
        extra.setdefault('created_by', self.magasinier)
        return MouvementStock.objects.create(
            company=self.company, produit=produit or self.articles[0], type_mouvement=type_mouvement,
            quantite=quantite, quantite_avant=avant, quantite_apres=apres, **extra)

    def _transfert(self, produit, **extra):
        extra.setdefault('created_by', self.magasinier)
        return TransfertStock.objects.create(
            company=self.company, produit=produit, source=self.depot, destination=self.camion,
            quantite=2, **extra)

    def _chargement(self, reference='CHG-1', par=None, chantier=True):
        par = par or self.magasinier
        geste = GesteStock.objects.create(
            company=self.company, type='chargement', reference=reference, source=self.depot,
            destination=self.camion, installation=self.chantier if chantier else None, created_by=par)
        for produit in self.articles:
            LigneGeste.objects.create(
                geste=geste, produit=produit, quantite=2,
                transfert=self._transfert(produit, created_by=par),
                reste_source=48, reste_destination=2, en_tout=50)
        return geste

    def _lire(self, user=None, **params):
        api = APIClient()
        api.force_authenticate(user or self.magasinier)
        reponse = api.get(URL, params)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def test_un_chargement_de_cinq_articles_tient_en_une_ligne(self):
        geste = self._chargement()
        LigneGeste.objects.filter(geste=geste, produit=self.articles[0]).update(numeros_serie=['SN-1', 'SN-2'])
        corps = self._lire()
        self.assertEqual(corps['count'], 1, corps)
        self.assertEqual([a['numeros_serie'] for a in corps['results'][0]['articles'][:2]], [['SN-1', 'SN-2'], []])
        ligne = corps['results'][0]
        self.assertEqual((ligne['cle'], ligne['genre'], ligne['deplace']), (f'geste-{geste.pk}', 'chargement', True))
        self.assertEqual(len(ligne['articles']), 5)
        self.assertEqual(ligne['articles'][0]['soldes'][1],
                         {'emplacement_id': self.camion.pk, 'nom': self.camion.nom, 'quantite': 2})
        self.assertEqual(ligne['installation']['nom'], 'Sami Idrissi')
        self.assertTrue(ligne['vers']['est_camionnette'])
        self.assertTrue(ligne['annulable'])

    def test_le_vidage_de_la_camionnette_se_lit_comme_la_pose(self):
        vidage = TransfertStock.objects.create(
            company=self.company, produit=self.articles[0], source=self.camion, destination=self.depot,
            quantite=3, statut=TransfertStock.Statut.RECU, note=note_deja_sorti(self.chantier),
            created_by=self.magasinier)
        for params in ({}, {'installation': self.chantier.pk}, {'genre': 'pose'}):
            with self.subTest(params=params):
                [ligne] = self._lire(**params)['results']
                self.assertEqual((ligne['cle'], ligne['genre']), (f'transfert-{vidage.pk}', 'pose'))
                self.assertEqual((ligne['deplace'], ligne['vers'], ligne['articles'][0]['quantite']), (False, None, -3))
                self.assertEqual(ligne['installation']['id'], self.chantier.pk)

    def test_une_pose_de_quantite_zero_ne_se_montre_pas(self):
        for quantite in (0, 2):
            self._mouvement('sortie', quantite, 50, 50 - quantite, reference=self.chantier.reference,
                            note=f'Consommation chantier {self.chantier.reference}')
        self._mouvement('ajustement', 0, 48, 48)
        corps = self._lire()
        self.assertEqual((corps['count'], [ligne['genre'] for ligne in corps['results']]), (2, ['ajustement', 'pose']))

    def test_numeros_de_serie_d_une_pose_quand_le_lien_est_certain(self):
        intervention = Intervention.objects.create(company=self.company, installation=self.chantier)
        for article, numero in ((self.articles[0], 'SN-A'), (self.articles[0], 'SN-B'), (self.articles[1], 'SN-C')):
            ComponentSerial.objects.create(
                company=self.company, intervention=intervention, produit=article, numero_serie=numero)
        note = f'Consommation réelle intervention {intervention.pk} ({self.chantier.reference})'
        commun = {'reference': self.chantier.reference, 'note': note}
        certaine = self._mouvement('sortie', 2, 50, 48, **commun)
        # Deux lieux pour le même article : on ne sait pas quel numéro vient d'où.
        partagees = [self._mouvement('sortie', 1, 50, 49, produit=self.articles[1], **commun) for _ in range(2)]
        lignes = {li['cle']: li['articles'][0]['numeros_serie'] for li in self._lire()['results']}
        self.assertEqual(lignes[f'mouvement-{certaine.pk}'], ['SN-A', 'SN-B'])
        self.assertEqual([lignes[f'mouvement-{m.pk}'] for m in partagees], [[], []])

    def test_genres_signes_annulation_et_a_verifier(self):
        entree = self._mouvement('entree', 4, 50, 54)
        casse = self._mouvement('rebut', 1, 54, 53)
        pose = self._mouvement('sortie', 3, 53, 50, reference=self.chantier.reference,
                               note=f'Consommation chantier {self.chantier.reference}')
        retour = self._mouvement('entree', 1, 50, 51, reference=f'RETOUR-{self.chantier.reference}')
        sortie = self._mouvement('sortie', 1, 51, 50)
        annulation = self._mouvement('entree', 1, 50, 51)
        ContexteMouvement.objects.create(company=self.company, mouvement=annulation, annulation_de=sortie)
        inventaire = self._mouvement('ajustement', 2, 51, 49, reference='INVENTAIRE-1')
        deplacement = self._transfert(self.articles[1])
        PointAVerifier.objects.create(
            company=self.company, type='sortie_au_dela', message='x', produit=self.articles[0], mouvement=casse)
        lignes = {li['cle']: li for li in self._lire()['results']}

        def lue(objet, prefixe='mouvement'):
            li = lignes[f'{prefixe}-{objet.pk}']
            return li['genre'], li['articles'][0]['quantite']

        self.assertEqual(lue(entree), ('entree', 4))
        self.assertEqual(lue(casse), ('casse', -1))
        self.assertEqual(lue(pose), ('pose', -3))
        self.assertEqual(lue(retour), ('retour', 1))
        self.assertEqual(lue(sortie), ('sortie', -1))
        self.assertEqual(lue(annulation), ('annulation', 1))
        self.assertEqual(lue(inventaire), ('ajustement', -2))
        self.assertEqual(lue(deplacement, 'transfert'), ('chargement', 2))
        annulee = lignes[f'mouvement-{sortie.pk}']
        self.assertEqual(annulee['annulee_par'], f'mouvement-{annulation.pk}')
        self.assertFalse(annulee['annulable'])
        self.assertEqual(lignes[f'mouvement-{annulation.pk}']['annule_ligne'], f'mouvement-{sortie.pk}')
        self.assertTrue(lignes[f'mouvement-{entree.pk}']['annulable'])
        self.assertFalse(lignes[f'mouvement-{inventaire.pk}']['annulable'])
        self.assertTrue(lignes[f'mouvement-{casse.pk}']['a_verifier'])
        self.assertFalse(lignes[f'mouvement-{entree.pk}']['a_verifier'])
        self.assertEqual(lignes[f'mouvement-{pose.pk}']['installation']['id'], self.chantier.pk)

    def test_filtres_pagination_et_refus(self):
        geste = self._chargement()
        sortie = self._mouvement('sortie', 1, 50, 49, note='saisie deux fois')
        cles = lambda **p: [li['cle'] for li in self._lire(**p)['results']]  # noqa: E731
        g, m = f'geste-{geste.pk}', f'mouvement-{sortie.pk}'
        self.assertEqual(cles(), [m, g])
        self.assertEqual(cles(genre='chargement'), [g])
        self.assertEqual(cles(genre='sortie'), [m])
        self.assertEqual(cles(genre='sortie,chargement'), [m, g])
        self.assertEqual(cles(produit=self.articles[4].pk), [g])
        self.assertEqual(cles(installation=self.chantier.pk), [g])
        self.assertEqual(cles(emplacement=self.camion.pk), [g])
        self.assertEqual(cles(emplacement=self.depot.pk), [m, g])
        self.assertEqual(cles(par=self.technicien.pk), [])
        self.assertEqual(cles(search='deux fois'), [m])
        self.assertEqual(cles(search='Article 3'), [g])
        self.assertEqual(cles(date_max='2000-01-01'), [])
        self.assertEqual(cles(date_min='2000-01-01'), [m, g])
        page = self._lire(page_size=1, page=2)
        self.assertEqual((page['count'], [li['cle'] for li in page['results']]), (2, [g]))
        api = APIClient()
        api.force_authenticate(self.magasinier)
        for nom, valeur in (('genre', 'vol'), ('genre', 'sortie,vol'), ('export', 'pdf'),
                            ('produit', 'abc'), ('date_min', '12/12'), ('par', '-1')):
            reponse = api.get(URL, {nom: valeur})
            self.assertEqual(reponse.status_code, 400, nom)
            self.assertIn(nom, reponse.json())

    def test_technicien_borne_et_societe_voisine(self):
        self._chargement()
        self._mouvement('entree', 4, 50, 54)
        sienne = self._mouvement('sortie', 1, 54, 53, created_by=self.technicien)
        MouvementStock.objects.create(
            company=self.autre, produit=Produit.objects.create(company=self.autre, nom='Ailleurs', prix_vente=1),
            type_mouvement='entree', quantite=1, quantite_avant=0, quantite_apres=1)
        self.assertEqual(self._lire()['count'], 3)
        self.assertEqual([li['cle'] for li in self._lire(self.technicien)['results']], [f'mouvement-{sienne.pk}'])
        self.chantier.technicien_responsable = self.technicien
        self.chantier.save(update_fields=['technicien_responsable'])
        self.assertEqual(self._lire(self.technicien)['count'], 2)

    def _comparer(self, attendu, recu, chemin):
        if isinstance(attendu, dict) and isinstance(recu, dict):
            self.assertEqual(set(recu), set(attendu), chemin)
            for cle, valeur in attendu.items():
                self._comparer(valeur, recu[cle], f'{chemin}.{cle}')
        elif isinstance(attendu, list) and isinstance(recu, list) and attendu:
            for element in recu:
                self._comparer(attendu[0], element, f'{chemin}[]')

    def test_forme_de_l_echantillon_et_aucun_prix(self):
        self._chargement()
        self._mouvement('sortie', 1, 50, 49)
        ContexteMouvement.objects.create(
            company=self.company, mouvement=self._mouvement('entree', 1, 49, 50),
            soldes=[{'emplacement_id': self.depot.pk, 'nom': 'Dépôt principal', 'quantite': 50}])
        corps = self._lire()
        attendu = json.loads(ECHANTILLON.read_text(encoding='utf-8'))['exemple']
        self._comparer(attendu, corps, 'journal')
        self.assertNotIn('7531', json.dumps(corps))
        self.assertNotIn('9642', json.dumps(corps))

    def test_export_excel_memes_filtres_sous_le_droit_stock_export(self):
        self._chargement()
        self._mouvement('sortie', 1, 50, 49, note='=1+1')
        api = APIClient()
        api.force_authenticate(self.magasinier)
        self.assertEqual(api.get(URL, {'export': 'xlsx'}).status_code, 403)
        api.force_authenticate(self._compte('exporteur', ['stock_voir', 'stock_export']))

        def lignes(**params):
            reponse = api.get(URL, {'export': 'xlsx', **params})
            self.assertEqual(reponse.status_code, 200, reponse.content)
            return list(load_workbook(BytesIO(reponse.content)).active.iter_rows(values_only=True))

        self.assertEqual(len(lignes()), 7)
        chargement = lignes(genre='chargement')
        self.assertEqual((len(chargement), chargement[1][1]), (6, 'Chargement'))
        contenu = ' '.join(str(c) for ligne in lignes() for c in ligne)
        self.assertNotIn('7531', contenu)
        self.assertNotIn('9642', contenu)
        with patch('apps.stock.views.journal.should_async_export', return_value=True):
            self.assertEqual(api.get(URL, {'export': 'xlsx'}).status_code, 400)

    def test_nombre_de_requetes_constant(self):
        def requetes():
            with CaptureQueriesContext(connection) as capture:
                self._lire(page_size=200)
            return len(capture)

        self._chargement()
        self._mouvement('entree', 1, 50, 51)
        self._transfert(self.articles[0])
        peu = requetes()
        for i in range(4):
            self._chargement(f'CHG-{i + 2}')
            self._mouvement('entree', 1, 50, 51)
            self._transfert(self.articles[i])
        self.assertEqual(requetes(), peu)
