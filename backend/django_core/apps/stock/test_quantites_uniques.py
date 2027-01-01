"""Une seule formule par mot : en stock, promis, mis de côté, disponible,
en route, en brouillon (L5 Stock). La même lecture sur toutes les surfaces."""
import json
from datetime import date as date_
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import (
    Equipe, Installation, Intervention, SerieEntrepot, StockReservation,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES, SCOPE_TEAM
from apps.stock.models import (
    BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur, Produit, ProfilSaisonnier,
)
from apps.stock.models_gestes import PointAVerifier
from apps.stock.models_wms import BlocageQualite
from apps.stock.quantites import Quantites, etat_stock, quantites
from apps.stock.selectors_assistant import niveaux_stock
from apps.stock.selectors_negoce import atp_produit
from apps.stock.services import (
    available_quantity, forecast_produit, generer_bcf_reappro,
    is_low_stock_available, produits_a_reapprovisionner,
)
from authentication.models import Company

User = get_user_model()
PRODUITS = '/api/django/stock/produits/'


class Base(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='qu-co', slug='qu-co')
        role = Role.objects.create(company=self.company, nom='qu-role', permissions=[
            'stock_modifier', 'stock_voir', 'achats_commander', 'prix_achat_voir'])
        self.user = User.objects.create_user(
            username='qu-user', password='x', company=self.company, role=role,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.fournisseur = Fournisseur.objects.create(company=self.company, nom='Fourn QU')
        self.seq = 0

    def article(self, nom, stock, seuil, promis=0, cote=0, route=0, brouillon=0):
        from apps.stock.models import PrixFournisseur
        produit = Produit.objects.create(
            company=self.company, nom=nom, sku=nom, quantite_stock=stock,
            seuil_alerte=seuil, prix_vente=Decimal('10'), prix_achat=Decimal('5'))
        PrixFournisseur.objects.create(
            company=self.company, produit=produit, fournisseur=self.fournisseur,
            prix_achat=Decimal('5'))
        if promis:
            self.promettre(produit, promis)
        if cote:
            BlocageQualite.objects.create(company=self.company, produit=produit, quantite=cote)
        if route:
            self.commande(produit, route, BonCommandeFournisseur.Statut.ENVOYE)
        if brouillon:
            self.commande(produit, brouillon, BonCommandeFournisseur.Statut.BROUILLON)
        return produit

    def chantier(self, **champs):
        self.seq += 1
        return Installation.objects.create(
            company=self.company, reference=f'CH-QU-{self.seq:04d}', **champs)

    def promettre(self, produit, quantite, chantier=None):
        return StockReservation.objects.create(
            company=self.company, installation=chantier or self.chantier(),
            produit=produit, quantite=quantite, active=True, consomme=False)

    def commande(self, produit, quantite, statut, **champs):
        self.seq += 1
        bcf = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-QU-{self.seq:04d}',
            fournisseur=self.fournisseur, statut=statut, **champs)
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=bcf, produit=produit, quantite=quantite,
            prix_achat_unitaire=Decimal('5'))
        return bcf

    def fiche(self, produit):
        reponse = self.api.get(f'{PRODUITS}{produit.pk}/')
        self.assertEqual(reponse.status_code, 200)
        return reponse.data


class PariteSurTroisArticles(Base):
    """ASTK271 — liste, alerte, promesse, prévisionnel, proposition : un nombre."""

    def test_la_parite_sur_trois_articles(self):
        cas = [  # (stock, promis, mis de côté, seuil, disponible attendu)
            (20, 12, 5, 5, 3), (30, 0, 4, 40, 26), (8, 2, 6, 3, 0)]
        for rang, (stock, promis, cote, seuil, attendu) in enumerate(cas):
            produit = self.article(f'A{rang}', stock, seuil, promis=promis, cote=cote)
            fiche = self.fiche(produit)
            proposition = {b['produit_id']: b for b in produits_a_reapprovisionner(self.company)}
            assistant = {li['produit_id']: li for li in niveaux_stock(self.user, limite=50)[1]}
            lus = {
                'liste': fiche['quantite_disponible'],
                'mots': quantites(produit).disponible,
                'services': available_quantity(produit),
                'promesse': atp_produit(self.company, produit)['disponible_maintenant'],
                'previsionnel': forecast_produit(self.company, produit)['disponible'],
                'proposition': proposition[produit.pk]['disponible'],
                'assistant': assistant[produit.pk]['disponible'],
            }
            self.assertEqual(lus, dict.fromkeys(lus, attendu), produit.nom)
            self.assertTrue(fiche['is_low_stock_disponible'])
            self.assertTrue(is_low_stock_available(produit))
            self.assertTrue(assistant[produit.pk]['sous_seuil'])
            self.assertEqual(forecast_produit(self.company, produit)['solde_projete'], attendu)
            self.assertEqual(proposition[produit.pk]['quantite_suggeree'], seuil * 2 - attendu)
            self.assertEqual(fiche['quantite_suggeree'], seuil * 2 - attendu)


class EnRouteEtBrouillon(Base):
    """ASTK272 — un brouillon n'est pas en route et ne se commande pas deux fois."""

    def test_en_route_et_brouillon_servis_a_part(self):
        produit = self.article('Jinko', 10, 100, route=72, brouillon=10, cote=1)
        fiche = self.fiche(produit)
        self.assertEqual(
            (fiche['quantite_en_route'], fiche['quantite_en_commande'],
             fiche['quantite_en_brouillon'], fiche['quantite_mise_de_cote']),
            (72, 72, 10, 1))
        self.assertEqual([s['quantite_restante'] for s in fiche['bcf_sources_en_commande']], [72])
        self.assertEqual(fiche['quantite_suggeree'], 200 - 9 - 72 - 10)
        previsionnel = forecast_produit(self.company, produit)
        self.assertEqual(previsionnel['solde_projete'], 9 + 72)
        self.assertEqual(len(previsionnel['entrees_attendues']), 1)

    def test_la_source_en_route_dit_la_date_confirmee_du_fournisseur(self):
        import datetime
        produit = self.article('Huawei', 1, 2)
        confirmee = datetime.date(2027, 1, 12)
        self.commande(produit, 3, BonCommandeFournisseur.Statut.ENVOYE)
        self.commande(produit, 4, BonCommandeFournisseur.Statut.ENVOYE,
                      date_confirmee_fournisseur=confirmee)
        liste = self.api.get(PRODUITS, {'search': 'Huawei'}).data
        for servi in (self.fiche(produit), liste.get('results', liste)[0]):
            self.assertEqual(
                sorted((s['quantite_restante'], s['date_confirmee_fournisseur'])
                       for s in servi['bcf_sources_en_commande']),
                [(3, None), (4, confirmee)])

    def test_la_promesse_ne_lit_pas_un_brouillon(self):
        produit = self.article('Deye', 0, 1)
        import datetime
        demain = datetime.date.today() + datetime.timedelta(days=1)
        self.commande(produit, 5, BonCommandeFournisseur.Statut.BROUILLON,
                      date_confirmee_fournisseur=demain)
        self.assertIsNone(atp_produit(self.company, produit)['disponible_le'])

    def test_relancer_la_proposition_ne_double_pas(self):
        produit = self.article('Coffret', 0, 4)
        generer_bcf_reappro(self.company, self.user, self.fournisseur.pk)
        with self.assertRaises(ValueError):
            generer_bcf_reappro(self.company, self.user, self.fournisseur.pk)
        lignes = LigneBonCommandeFournisseur.objects.filter(produit=produit)
        self.assertEqual([li.quantite for li in lignes], [8])


class TableDeLHarmonisation(TestCase):
    """A2-HARMONISATION, table A1 : les douze articles et leur état."""

    def test_les_douze_articles(self):
        table = [  # nom, en stock, promis, mis de côté, seuil, en route, disponible, état
            ('Jinko', 148, 96, 0, 40, 72, 52, 'bon'),
            ('Huawei', 5, 4, 0, 3, 0, 1, 'a_commander'),
            ('Deye', 3, 1, 0, 2, 2, 2, 'bas_en_route'),
            ('Dyness', 8, 6, 0, 4, 0, 2, 'a_commander'),
            ('VEICHI', 3, 1, 0, 1, 0, 2, 'bon'),
            ('Coffret AC', 0, 2, 0, 4, 0, -2, 'a_commander'),
            ('Coffret DC', 9, 3, 0, 4, 0, 6, 'bon'),
            ('Câble', 640, 480, 0, 300, 0, 160, 'a_commander'),
            ('MC4', 320, 120, 0, 100, 0, 200, 'bon'),
            ('Rail', 210, 84, 0, 60, 0, 126, 'bon'),
            ('Crochet', 260, 140, 0, 150, 200, 120, 'bas_en_route'),
            ('Pompe OSP', 1, 1, 0, 1, 1, 0, 'bas_en_route'),
        ]
        for nom, stock, promis, cote, seuil, route, disponible, etat in table:
            mots = Quantites(stock, promis, cote, en_route=route)
            self.assertEqual((mots.disponible, etat_stock(mots, seuil)), (disponible, etat), nom)

    def test_sans_seuil_et_en_dessous_de_zero(self):
        self.assertEqual(etat_stock(Quantites(5, 0, 0), 0), 'seuil_a_definir')
        self.assertEqual(etat_stock(Quantites(0, 2, 0), 0), 'a_commander')
        self.assertEqual(etat_stock(Quantites(0, 2, 0, en_brouillon=9), 0), 'a_commander')
        self.assertEqual(etat_stock(Quantites(0, 2, 0, en_route=2), 0), 'bas_en_route')

    def test_ne_plus_prevenir(self):
        muet = dict(sans_seuil=True)
        self.assertEqual(etat_stock(Quantites(5, 0, 0, **muet), 0), 'bon')
        self.assertEqual(etat_stock(Quantites(1, 0, 0, **muet), 10), 'bon')
        self.assertEqual(etat_stock(Quantites(0, 2, 0, **muet), 10), 'a_commander')
        self.assertEqual(etat_stock(Quantites(0, 2, 0, en_route=2, **muet), 10), 'bas_en_route')


class PromisCompteursEtTri(Base):
    def cles(self, valeur):
        if isinstance(valeur, dict):
            return {k: self.cles(v) for k, v in valeur.items()}
        if isinstance(valeur, list):
            return [self.cles(valeur[0])] if valeur else []
        return None

    def echantillon(self):
        chemin = Path(__file__).parent / 'contract_samples' / 'promis_et_compteurs.json'
        return json.loads(chemin.read_text(encoding='utf-8'))

    def test_promis_a(self):
        produit = self.article('Onduleur', 9, 1)
        autre = User.objects.create_user(
            username='qu-autre', password='x', company=self.company, role_legacy='normal',
            role=Role.objects.create(company=self.company, nom='qu-lecteur',
                                     permissions=['stock_voir', SCOPE_TEAM]))
        sans_date = self.chantier(technicien_responsable=self.user)
        date = self.chantier(technicien_responsable=autre, date_pose_prevue=date_(2030, 1, 5),
                             site_ville='Mohammedia')
        self.promettre(produit, 1, sans_date)
        self.promettre(produit, 3, date)
        SerieEntrepot.objects.create(
            company=self.company, produit=produit, numero_serie='NS-1', installation=date,
            statut=SerieEntrepot.Statut.RESERVE)

        rendu = self.api.get(f'{PRODUITS}{produit.pk}/promis/').json()
        self.assertEqual(self.cles(rendu), self.cles(self.echantillon()['exemple']))
        self.assertEqual((rendu['produit_id'], rendu['total']), (produit.pk, 4))
        self.assertEqual(
            [(li['installation_id'], li['quantite'], li['ville'], li['numeros_serie'])
             for li in rendu['lignes']],
            [(date.pk, 3, 'Mohammedia', ['NS-1']), (sans_date.pk, 1, None, [])])

        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(autre)}')
        lignes = api.get(f'{PRODUITS}{produit.pk}/promis/').json()['lignes']
        # ASTK352 — le chantier d'un autre reste compté, sans être désigné.
        self.assertEqual([(li['installation_id'], li['votre_chantier'], li['quantite']) for li in lignes],
                         [(date.pk, True, 3), (None, False, 1)])

    def _votre_chantier(self, produit, compte):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(compte)}')
        lignes = api.get(f'{PRODUITS}{produit.pk}/promis/').json()['lignes']
        return {li['installation_id'] for li in lignes if li['votre_chantier']}

    def test_votre_chantier_est_celui_ou_le_compte_travaille(self):
        """Rôles livrés : lire tous les chantiers ne les rend pas siens."""
        comptes = {}
        for cle, nom in (('omar', 'Magasinier'), ('youssef', 'Technicien'),
                         ('karim', 'Technicien'), ('directrice', 'Directeur')):
            role, _ = Role.objects.get_or_create(
                company=self.company, nom=nom, est_systeme=True,
                defaults={'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[nom])})
            comptes[cle] = User.objects.create_user(
                username=f'qu-{cle}', password='x', company=self.company, role=role)
        produit = self.article('Onduleur', 9, 1)
        responsable = self.chantier(technicien_responsable=comptes['youssef'])
        en_equipe = self.chantier(technicien_responsable=comptes['karim'])
        annule = self.chantier(technicien_responsable=comptes['karim'])
        equipe = Equipe.objects.create(company=self.company, nom='Équipe QU')
        equipe.membres.add(comptes['youssef'])
        for chantier, annulee in ((en_equipe, False), (annule, True)):
            Intervention.objects.create(
                company=self.company, installation=chantier, equipe_ref=equipe, annulee=annulee)
        for chantier in (responsable, en_equipe, annule):
            self.promettre(produit, 1, chantier)

        lus = {cle: self._votre_chantier(produit, compte) for cle, compte in comptes.items()}
        self.assertEqual(lus, {
            'omar': set(), 'directrice': set(),
            'youssef': {responsable.pk, en_equipe.pk}, 'karim': {en_equipe.pk, annule.pk}})

    def test_promis_d_une_autre_societe_introuvable(self):
        ailleurs = Company.objects.create(nom='qu-b', slug='qu-b')
        produit = Produit.objects.create(company=ailleurs, nom='x', sku='x', prix_vente=1)
        self.assertEqual(self.api.get(f'{PRODUITS}{produit.pk}/promis/').status_code, 404)

    def test_les_compteurs_portent_sur_toute_la_liste(self):
        for i in range(55):
            self.article(f'Bon {i:02d}', 10, 1)
        court = self.article('Court', 0, 2)
        attendu = self.article('Attendu', 0, 2, route=5)
        BonCommandeFournisseur.objects.filter(lignes__produit=attendu).update(
            date_livraison_prevue=date_(2020, 1, 1))
        self.article('Sans seuil', 3, 0)
        PointAVerifier.objects.create(
            company=self.company, produit=court, type=PointAVerifier.Type.TROP_RECU, message='m')

        rendu = self.api.get(f'{PRODUITS}compteurs/').json()
        self.assertEqual(self.cles(rendu),
                         self.cles(self.echantillon()['compteurs']['reponse_200']))
        self.assertEqual(rendu, {
            'total': 58, 'a_commander': 1, 'bas_en_route': 1, 'en_retard': 1, 'bon': 55,
            'seuil_a_definir': 1, 'a_verifier': 1})
        liste = self.api.get(PRODUITS, {'etat': 'bon'}).json()
        self.assertEqual(liste['count'], 55)
        liste = self.api.get(PRODUITS, {'etat': 'a_commander'}).json()
        self.assertEqual([p['id'] for p in liste['results']], [court.pk])
        self.assertEqual(self.api.get(PRODUITS, {'etat': 'faux'}).status_code, 400)

    def test_le_tri_par_disponible(self):
        a = self.article('A', 10, 1, promis=9)
        b = self.article('B', 5, 1)
        c = self.article('C', 4, 1, cote=2)
        monte = self.api.get(PRODUITS, {'ordering': 'disponible'}).json()['results']
        self.assertEqual([p['id'] for p in monte], [a.pk, c.pk, b.pk])
        descend = self.api.get(PRODUITS, {'ordering': '-disponible'}).json()['results']
        self.assertEqual([p['id'] for p in descend], [b.pk, c.pk, a.pk])

    def _cinq_etats(self, suffixe=''):
        retard = self.article(f'Retard{suffixe}', 0, 4, route=10)
        BonCommandeFournisseur.objects.filter(lignes__produit=retard).update(
            date_livraison_prevue=date_(2020, 1, 1))
        return [retard, self.article(f'Commander B{suffixe}', 0, 4), self.article(f'Commander A{suffixe}', 1, 4),
                self.article(f'Route{suffixe}', 0, 4, route=10), self.article(f'Regler{suffixe}', 3, 0),
                self.article(f'Bon{suffixe}', 9, 1)]

    def test_les_tris_annonces_sont_ceux_de_la_vue(self):
        from apps.stock.views.produit import ProduitViewSet
        from apps.stock.views.promis import CHAMPS_DE_TRI
        self.assertEqual(tuple(ProduitViewSet.ordering_fields), CHAMPS_DE_TRI)

    def test_le_tri_par_urgence(self):
        retard, b, a, route, regler, bon = self._cinq_etats()

        def noms(**params):
            return [p['nom'] for p in self.api.get(PRODUITS, params).json()['results']]

        attendu = [p.nom for p in (retard, a, b, route, regler, bon)]
        self.assertEqual(noms(ordering='urgence'), attendu)
        self.assertEqual(noms(ordering='-urgence'), [p.nom for p in (bon, regler, route, a, b, retard)])
        self.assertEqual(noms(ordering='urgence', page_size=4) + noms(ordering='urgence', page_size=4, page=2),
                         attendu)
        self.assertEqual(noms(ordering='urgence', etat='a_commander'), [a.nom, b.nom])

    def test_le_tri_par_urgence_en_requetes_constantes(self):
        def compter():
            with CaptureQueriesContext(connection) as requetes:
                self.assertEqual(self.api.get(PRODUITS, {'ordering': 'urgence'}).status_code, 200)
            return len(requetes)

        self._cinq_etats()
        compter()
        peu = compter()
        for i in range(3):
            self._cinq_etats(f' {i}')
        self.assertEqual(compter(), peu)


class Prestations(Base):
    """Une prestation n'est pas un article suivi : ni état, ni seuil, ni commande."""

    def test_hors_propositions_etats_compteurs_et_seuils(self):
        self.article('Installation', 999, 1000)
        transport = self.article('Transport', 0, 5)
        rail = self.article('Rail', 0, 5)
        from apps.stock.services import produits_a_reapprovisionner
        self.assertEqual([p['produit_id'] for p in produits_a_reapprovisionner(self.company)], [rail.pk])
        fiche = self.fiche(transport)
        self.assertEqual((fiche['etat_stock'], fiche['quantite_suggeree'], fiche['is_low_stock']), (None, 0, False))
        compteurs = self.api.get(f'{PRODUITS}compteurs/').data
        self.assertEqual((compteurs['total'], compteurs['a_commander']), (1, 1))
        seuils = self.api.get('/api/django/stock/seuils/').data['results']
        self.assertEqual([a['produit_id'] for a in seuils], [rail.pk])
        tries = self.api.get(f'{PRODUITS}?ordering=urgence').data['results']
        self.assertEqual(tries[0]['id'], rail.pk)


class SeuilsAReglerEtProposes(Base):
    """``GET seuils/`` : à définir, proposé d'après les chantiers, ou muet."""

    def _lire(self, filtres=''):
        resp = self.api.get(f'/api/django/stock/seuils/{filtres}')
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp.json()

    def test_profil_saisonnier_en_cours_fait_le_seuil_servi(self):
        article = self.article('Pompe', 0, 0)
        ProfilSaisonnier.objects.create(
            company=self.company, produit=article, mois_debut=1, mois_fin=12, seuil_min=9)
        ligne = self._lire()['results'][0]
        self.assertEqual((ligne['seuil'], ligne['etat'], ligne['proposition']), (9, 'a_commander', None))
        # La liste, la fiche et les compteurs lisent ce même seuil, pas le 0 écrit.
        self.assertEqual(self.api.get(PRODUITS).json()['results'][0]['etat_stock'], 'a_commander')
        self.assertEqual(self.fiche(article)['etat_stock'], 'a_commander')
        compteurs = self.api.get(f'{PRODUITS}compteurs/').json()
        self.assertEqual((compteurs['a_commander'], compteurs['seuil_a_definir']), (1, 0))

    def test_sans_seuil_n_est_pas_bon(self):
        cable = self.article('Câble', 640, 0, promis=480)
        self.article('Rail', 210, 0)
        corps = self._lire()
        servis = {a['produit_id']: a for a in corps['results']}
        self.assertEqual(corps['count'], 2)
        ligne = servis[cable.pk]
        self.assertEqual((ligne['seuil'], ligne['etat']), (None, 'seuil_a_definir'))
        self.assertEqual(ligne['proposition']['valeur'], 480)
        self.assertIn("d'après vos chantiers signés", ligne['proposition']['origine'])
        rail = next(a for a in corps['results'] if a['produit_id'] != cable.pk)
        self.assertEqual(rail['proposition'], {'valeur': None, 'origine': 'à vous de dire'})

    def test_ne_plus_prevenir_est_ecrit_et_relu(self):
        coffret = self.article('Coffret', 2, 0)
        resp = self.api.patch(f'/api/django/stock/produits/{coffret.pk}/', {'sans_seuil': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        ligne, = self._lire()['results']
        self.assertEqual((ligne['ne_plus_prevenir'], ligne['seuil'], ligne['proposition']), (True, None, None))

    def test_forme_de_l_echantillon_et_societe(self):
        self.article('Câble', 640, 0, promis=480)
        Produit.objects.create(
            company=Company.objects.create(nom='voisine', slug='voisine-seuils'),
            nom='Voisin', sku='V-1', prix_vente=Decimal('1'))
        corps = self._lire()
        chemin = Path(__file__).resolve().parent / 'contract_samples' / 'seuils_stock.json'
        exemple = json.loads(chemin.read_text(encoding='utf-8'))['exemple']
        self.assertEqual(corps['count'], 1)
        self.assertEqual(set(corps), set(exemple))
        self.assertEqual(set(corps['results'][0]), set(exemple['results'][0]))
        self.assertEqual(set(corps['results'][0]['proposition']), set(exemple['results'][0]['proposition']))

    def test_pagine_comme_les_autres_listes(self):
        for rang in range(3):
            self.article(f'Art {rang}', 1, 0, promis=2)
        corps = self._lire('?page_size=2')
        self.assertEqual(set(corps), {'count', 'next', 'previous', 'results'})
        self.assertEqual((corps['count'], len(corps['results']), corps['previous']), (3, 2, None))
        self.assertIn('page=2', corps['next'])
        self.assertEqual([a['nom'] for a in self._lire('?page_size=2&page=2')['results']], ['Art 2'])
        self.assertEqual(self.api.get('/api/django/stock/seuils/?page_size=abc').status_code, 400)
        self.assertEqual(self.api.get('/api/django/stock/seuils/?page=9').status_code, 404)

    def test_requetes_constantes_de_3_a_30_lignes(self):
        def mesurer(nombre):
            for rang in range(Produit.objects.filter(company=self.company).count(), nombre):
                self.article(f'Art {rang:02d}', 1, rang % 2, promis=2, cote=1, route=1)
            with CaptureQueriesContext(connection) as requetes:
                corps = self._lire()
            self.assertEqual(len(corps['results']), nombre)
            return len(requetes)

        self.assertEqual(mesurer(3), mesurer(30))

    def test_ne_plus_prevenir_n_est_pas_stock_bas_dans_l_explorateur(self):
        from apps.stock.bi_datasets import produits_queryset
        bas = self.article('Bas', 1, 5)
        muet = self.article('Muet', 1, 5)
        self.api.patch(f'/api/django/stock/produits/{muet.pk}/', {'sans_seuil': True}, format='json')
        lus = dict(produits_queryset(self.company, self.user).values_list('pk', 'est_low_stock'))
        self.assertEqual((lus[bas.pk], lus[muet.pk]), (True, False))


class MisDeCotePourUnChantierTests(Base):
    """Le disponible lu pour un chantier retire aussi le « mis de côté » ; la
    promesse du chantier lui-même n'est toujours pas retirée."""

    def test_les_lectures_chantier_retirent_le_mis_de_cote(self):
        from apps.installations.approvisionnement_lot import approvisionnements
        from apps.installations.carte_chantier import comptes_materiel
        from apps.installations.field_services import ensure_preparation
        from apps.stock.services import compute_besoin_materiel

        produit = self.article('Rail', stock=10, seuil=0, cote=4)
        chantier = self.chantier(bom=[
            {'produit_id': produit.pk, 'designation': 'Rail', 'quantite': 8}])
        self.promettre(produit, 8, chantier)

        besoin, = compute_besoin_materiel(chantier)
        self.assertEqual((besoin['disponible'], besoin['manque']), (6, 2))
        ligne, = approvisionnements(self.company, [chantier], {chantier.pk: None})[
            chantier.pk]['lignes']
        self.assertEqual((ligne['disponible'], ligne['manque']), (6, 2))
        self.assertEqual(comptes_materiel([chantier])[chantier.pk]['manques'], 1)
        intervention = Intervention.objects.create(
            company=self.company, installation=chantier)
        preparation = ensure_preparation(intervention)
        self.assertEqual([li.quantite_manquante for li in preparation.materiel.all()], [2])
