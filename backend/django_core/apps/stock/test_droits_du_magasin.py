"""Sortir du stock est réservé au magasin (fondateur, 26/12/2026).

Le Magasinier sort, déplace et transfère. Le Technicien ne sort plus librement :
il charge et rend SON chantier. Ses pièces de dépannage, elles, sortent comme avant.
"""
import json
import re
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import Equipe, Installation, Intervention
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.sav.models import Ticket
from apps.stock.agent_actions import AJUSTER_STOCK
from apps.stock.chantiers_tus import taire
from apps.stock.droits_magasin import (
    REFUS_HORS_DE_SON_CHANTIER, REFUS_SORTIE_LIBRE, est_son_chantier,
    exiger_son_chantier,
)
from apps.stock.models import (
    ContactFournisseur, DocumentFournisseur, DossierOnboardingFournisseur,
    EmplacementStock, Fournisseur, LotEntrepot, MouvementStock, Produit, TransfertStock,
)
from apps.stock.services import create_sous_traitant
from apps.tiers.models import Tiers
from authentication.models import Company

User = get_user_model()
STOCK = '/api/django/stock'


class DroitsDuMagasinBase(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Dépôt', slug='droits-magasin')
        self.youssef = self._compte('youssef', 'Technicien')
        self.karim = self._compte('karim', 'Technicien')
        self.omar = self._compte('omar', 'Magasinier')
        self.produit = Produit.objects.create(
            company=self.company, nom='Rail', sku='RAIL-1', quantite_stock=20,
            prix_vente=Decimal('100'), prix_achat=Decimal('60'))
        self.depot = EmplacementStock.objects.create(
            company=self.company, nom='Dépôt', is_principal=True)
        self.camionnette = EmplacementStock.objects.create(
            company=self.company, nom='Camionnette')

    def _compte(self, nom, role):
        role, _ = Role.objects.get_or_create(
            company=self.company, nom=role, est_systeme=True,
            defaults={'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[role])})
        return User.objects.create_user(
            f'{nom}-magasin', password='x', company=self.company, role=role)

    def _post(self, compte, chemin, corps):
        api = APIClient()
        api.force_authenticate(compte)
        return api.post(f'{STOCK}/{chemin}/', corps, format='json')

    def _stock(self):
        self.produit.refresh_from_db()
        return self.produit.quantite_stock


class EcrituresPhysiquesTests(DroitsDuMagasinBase):
    def test_rebut_decoupe_et_entrepot_reserves_au_magasin(self):
        # Le Technicien porte `stock_mouvement` : il ne doit plus suffire.
        api = APIClient()
        api.force_authenticate(self.youssef)
        p = self.produit.pk
        for chemin in (f'produits/{p}/rebuter', 'produits/decoupes', 'mouvements-rebut',
                       'vagues-picking', 'consignations', 'taches-reappro-interne',
                       'casiers-a-reapprovisionner', 'retours-client', 'transferts/demander'):
            with self.subTest(chemin=chemin):
                reponse = self._post(self.youssef, chemin, {})
                self.assertEqual(reponse.status_code, 403, reponse.content)
                self.assertIn('réservé au magasin', str(reponse.data['detail']))
        self.assertEqual(
            api.get(f'{STOCK}/produits/{p}/emplacements/').status_code, 403)
        self.assertEqual(self._stock(), 20)


class PrixCachesAuMagasinierTests(DroitsDuMagasinBase):
    """Casse et découpe : le vrai rôle Magasinier ne lit jamais ce que ça coûte."""

    def setUp(self):
        super().setUp()
        Produit.objects.filter(pk=self.produit.pk).update(prix_achat=Decimal('61.37'))
        self.adil = self._compte('adil', 'Directeur')

    def _lu(self, compte, chemin):
        api = APIClient()
        api.force_authenticate(compte)
        reponse = api.get(f'{STOCK}/{chemin}')
        self.assertEqual(reponse.status_code, 200, f'{chemin} {reponse.content}')
        return reponse.content.decode()

    def test_ni_la_reponse_ni_les_lectures_ne_disent_le_cout(self):
        p = self.produit.pk
        gestes = (
            (f'produits/{p}/rebuter', {'quantite': 2, 'motif': 'casse'}, 201, {'valeur_perdue'}),
            ('mouvements-rebut', {'produit': p, 'quantite': 2, 'motif': 'casse'}, 201, {'valeur_perte'}),
            ('produits/decoupes', {'produit_source': p, 'quantite_consommee': 2, 'produit_cible': p,
                                   'quantite_produite': 2}, 200, {'valeur_transferee', 'cout_unitaire'}))
        for chemin, corps, statut, au_cout in gestes:
            for compte, voit in ((self.omar, False), (self.adil, True)):
                with self.subTest(chemin=chemin, voit=voit):
                    reponse = self._post(compte, chemin, corps)
                    self.assertEqual(reponse.status_code, statut, reponse.content)
                    self.assertEqual(au_cout & set(reponse.data), au_cout if voit else set())
                    self.assertEqual('61.37' in str(reponse.data) or '122.74' in str(reponse.data), voit)
        for chemin in ('mouvements-rebut/', 'mouvements/', 'journal/', f'produits/{p}/'):
            with self.subTest(lecture=chemin):
                lu = self._lu(self.omar, chemin)
                self.assertFalse([v for v in ('61.37', '122.74', 'valeur_perte') if v in lu], lu)

    def test_le_rejeu_d_un_autre_compte_ne_dit_pas_le_cout(self):
        for chemin, corps, cle in (
                (f'produits/{self.produit.pk}/rebuter', {'quantite': 1, 'motif': 'casse'}, 'valeur_perdue'),
                ('mouvements-rebut', {'produit': self.produit.pk, 'quantite': 1, 'motif': 'casse'}, 'valeur_perte')):
            servis = []
            for compte in (self.adil, self.omar):
                api = APIClient()
                api.force_authenticate(compte)
                servis.append(api.post(
                    f'{STOCK}/{chemin}/', corps, format='json', HTTP_IDEMPOTENCY_KEY='meme-cle'))
            self.assertEqual([r.status_code for r in servis], [201, 201])
            self.assertEqual([cle in r.data for r in servis], [True, False], chemin)
        self.assertEqual(self._stock(), 18)


class SortieLibreTests(DroitsDuMagasinBase):
    def _gestes(self):
        lot = LotEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_lot='L-1',
            quantite_recue=20, quantite_restante=20)
        transfert = TransfertStock.objects.create(
            company=self.company, produit=self.produit, source=self.depot,
            destination=self.camionnette, quantite=1, statut='demande')
        mouvement = {'produit': self.produit.pk, 'type_mouvement': 'sortie',
                     'quantite': 2}
        return (
            ('mouvements', mouvement, 201),
            ('scanner/mouvement', mouvement, 201),
            (f'lots-entrepot/{lot.pk}/sortir', {'quantite': 2}, 200),
            ('transferts', {
                'produit': self.produit.pk, 'source': self.depot.pk,
                'destination': self.camionnette.pk, 'quantite': 1}, 201),
            (f'transferts/{transfert.pk}/expedier', {}, 200),
            (f'transferts/{transfert.pk}/receptionner', {}, 200),
        )

    def test_le_technicien_ne_sort_plus_librement(self):
        for chemin, corps, _statut in self._gestes():
            with self.subTest(geste=chemin):
                reponse = self._post(self.youssef, chemin, corps)
                self.assertEqual(reponse.status_code, 403, reponse.content)
                self.assertEqual(reponse.data['detail'], REFUS_SORTIE_LIBRE)
                self.assertEqual(reponse.data['code'], 'droit_manquant')
        self.assertEqual(self._stock(), 20)
        self.assertFalse(MouvementStock.objects.exists())

    def test_le_magasinier_sort_et_deplace(self):
        for chemin, corps, statut in self._gestes():
            with self.subTest(geste=chemin):
                reponse = self._post(self.omar, chemin, corps)
                self.assertEqual(reponse.status_code, statut, reponse.content)
        self.assertEqual(self._stock(), 14)

    def test_deplacer_un_colis_est_un_geste_du_magasin(self):
        chemin = 'unites-logistiques/0/deplacer'
        self.assertEqual(self._post(self.youssef, chemin, {}).status_code, 403)
        self.assertEqual(self._post(self.omar, chemin, {}).status_code, 404)

    def test_l_assistant_demande_le_meme_droit_que_l_ecran(self):
        self.assertEqual(AJUSTER_STOCK.required_permission, 'stock_magasin')

    def test_les_pieces_de_depannage_du_technicien_sortent_comme_avant(self):
        ticket = Ticket.objects.create(
            company=self.company, reference='SAV-MAG-1', technicien_responsable=self.youssef,
            client=Client.objects.create(company=self.company, nom='Idrissi'),
            created_by=self.youssef)
        api = APIClient()
        api.force_authenticate(self.youssef)
        reponse = api.post(
            f'/api/django/sav/tickets/{ticket.pk}/pieces/',
            {'produit': self.produit.pk, 'quantite': 1, 'decrement': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(self._stock(), 19)


class PorteeDuTechnicienTests(DroitsDuMagasinBase):
    def _chantier(self, reference, technicien):
        chantier = Installation.objects.create(
            company=self.company, reference=reference, created_by=self.omar)
        equipe = Equipe.objects.create(company=self.company, nom=f'Équipe {reference}')
        equipe.membres.add(technicien)
        Intervention.objects.create(
            company=self.company, installation=chantier, type_intervention='pose',
            equipe_ref=equipe)
        return chantier

    def test_le_technicien_son_chantier_et_celui_d_un_autre(self):
        villa_idrissi = self._chantier('CH-IDRISSI', self.youssef)
        riad_fassi = self._chantier('CH-FASSI', self.karim)
        exiger_son_chantier(self.youssef, villa_idrissi)
        with self.assertRaises(PermissionDenied) as refus:
            exiger_son_chantier(self.youssef, riad_fassi)
        self.assertEqual(refus.exception.detail['detail'], REFUS_HORS_DE_SON_CHANTIER)
        self.assertTrue(est_son_chantier(self.karim, riad_fassi))
        for chantier in (villa_idrissi, riad_fassi):
            exiger_son_chantier(self.omar, chantier)

    def test_jamais_le_chantier_d_une_autre_societe(self):
        ailleurs = Installation.objects.create(
            company=Company.objects.create(nom='Autre', slug='droits-magasin-autre'),
            reference='CH-AILLEURS')
        for compte in (self.omar, self.youssef):
            with self.assertRaises(PermissionDenied):
                exiger_son_chantier(compte, ailleurs)


class FournisseurConnuBase(DroitsDuMagasinBase):
    COORDONNEES = {
        'email': 'atlas@example.com', 'telephone': '0522000000', 'adresse': '12 rue du Port',
        'contact_personne': 'M. Alami', 'rib': '011780000012345678901234'}

    def setUp(self):
        super().setUp()
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Atlas', **self.COORDONNEES)
        self.produit.fournisseur = self.fournisseur
        self.produit.save(update_fields=['fournisseur'])


class CoordonneesDuFournisseurTests(FournisseurConnuBase):
    """L'article nomme son fournisseur ; ses coordonnées suivent les achats."""

    def _fournisseurs_lus(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        fiche = api.get(f'{STOCK}/produits/{self.produit.pk}/')
        liste = api.get(f'{STOCK}/produits/')
        self.assertEqual((fiche.status_code, liste.status_code), (200, 200))
        return [fiche.json()['fournisseur'], liste.json()['results'][0]['fournisseur']]

    def test_sans_droit_d_achat_le_nom_seul(self):
        comptes = [self.youssef, self._compte('nadia', 'Commercial'),
                   self._compte('hind', 'Commercial responsable'), self._compte('lina', 'Viewer')]
        for compte in comptes:
            for lu in self._fournisseurs_lus(compte):
                with self.subTest(compte=compte.username):
                    self.assertEqual(lu, {'id': self.fournisseur.pk, 'nom': 'Atlas'})

    def test_qui_commande_receptionne_ou_tient_la_fiche_les_lit(self):
        comptes = [self.omar, self._compte('said', 'Technicien responsable'),
                   self._compte('rim', 'Responsable'), self._compte('salma', 'Directeur')]
        for compte in comptes:
            for lu in self._fournisseurs_lus(compte):
                with self.subTest(compte=compte.username):
                    attendu = dict(self.COORDONNEES)
                    if not compte.username.startswith('salma'):  # le RIB : à qui commande ou paie
                        del attendu['rib']
                    self.assertEqual({c: lu[c] for c in self.COORDONNEES if c in lu}, attendu)

    def test_article_sans_fournisseur(self):
        self.produit.fournisseur = None
        self.produit.save(update_fields=['fournisseur'])
        self.assertEqual(self._fournisseurs_lus(self.youssef), [None, None])


class RepertoireDesFournisseursTests(FournisseurConnuBase):
    """`fournisseurs/`, sa fiche et ses sous-routes : la même règle que l'article."""

    #: Ce que la liste et les choix affichent aujourd'hui ; rien de personnel.
    CLES_DE_CHOIX = {
        'id', 'nom', 'type', 'statut', 'statut_validation', 'categorie', 'categorie_nom',
        'is_archived', 'nb_produits', 'nb_bons_commande'}
    SECRETS = ('atlas@example.com', '0522000000', '12 rue du Port', 'Alami', '011780000012345678901234',
               '001234567000012', 'samir@example.com', '0661000000', 'REF-SECRETE', 'piece-secrete.pdf')

    def setUp(self):
        super().setUp()
        Fournisseur.objects.filter(pk=self.fournisseur.pk).update(ice='001234567000012')
        self.contact = ContactFournisseur.objects.create(
            company=self.company, fournisseur=self.fournisseur, nom='Samir',
            email='samir@example.com', telephone='0661000000')
        self.dossier = DossierOnboardingFournisseur.objects.create(
            company=self.company, fournisseur=self.fournisseur)
        self.pieces = {t: DocumentFournisseur.objects.create(
            company=self.company, dossier=self.dossier, type_document=t, reference='REF-SECRETE',
            note='REF-SECRETE', filename='piece-secrete.pdf') for t in ('ice', 'rib_certifie')}

    def _sans_achats(self):
        return [self.youssef, self._compte('nadia', 'Commercial'), self._compte('lina', 'Viewer'),
                self._compte('hind', 'Commercial responsable'), self._compte('omayma', 'Utilisateur')]

    def _get(self, compte, chemin):
        api = APIClient()
        api.force_authenticate(compte)
        return api.get(f'{STOCK}/{chemin}')

    def test_liste_et_fiche_sans_coordonnees(self):
        for compte in self._sans_achats():
            liste = self._get(compte, 'fournisseurs/').json()['results']
            fiche = self._get(compte, f'fournisseurs/{self.fournisseur.pk}/').json()
            for lu in (liste[0], fiche):
                with self.subTest(compte=compte.username):
                    self.assertEqual(set(lu), self.CLES_DE_CHOIX)
                    self.assertEqual((lu['nom'], lu['nb_produits'], lu['statut']), ('Atlas', 1, 'actif'))

    def test_aucune_sous_route_ne_les_dit(self):
        f = self.fournisseur.pk
        chemins = [f'fournisseurs/{f}/{r}/' for r in (
            'vue-360', 'performance', 'otif', 'onboarding', 'score-risque')] + [
            'fournisseurs/export-conformite/', 'fournisseurs/documents-expirants/',
            'contacts-fournisseur/', f'contacts-fournisseur/{self.contact.pk}/',
            'dossiers-onboarding-fournisseur/', 'documents-fournisseur/']
        servis = set()
        for compte in self._sans_achats():
            for chemin in chemins:
                with self.subTest(compte=compte.username, chemin=chemin):
                    reponse = self._get(compte, chemin)
                    self.assertIn(reponse.status_code, (200, 403), reponse.content)
                    lu = reponse.content.decode()
                    self.assertEqual([x for x in self.SECRETS if x in lu], [])
                    if reponse.status_code == 200:
                        servis.add(chemin)
        self.assertEqual(set(chemins) - servis, {c for c in chemins if 'contacts' in c})

    def test_la_piece_ne_se_telecharge_pas(self):
        chemin = f'documents-fournisseur/{self.pieces["ice"].pk}/telecharger/'
        self.assertEqual(self._get(self.youssef, chemin).status_code, 403)
        self.assertEqual(self._get(self.omar, chemin).status_code, 409)  # aucun fichier attaché

    def test_la_recherche_et_le_tri_ne_les_devinent_pas(self):
        for recherche, trouve in (('atlas@example', 0), ('Alami', 0), ('Atl', 1)):
            for compte, attendu in ((self.youssef, trouve), (self.omar, 1)):
                with self.subTest(recherche=recherche, compte=compte.username):
                    lu = self._get(compte, f'fournisseurs/?search={recherche}').json()
                    self.assertEqual(lu['count'], attendu)
        Fournisseur.objects.create(company=self.company, nom='Bahia', email='aaa@example.com')
        for compte, premier in ((self.youssef, 'Atlas'), (self.omar, 'Bahia')):
            lu = self._get(compte, 'fournisseurs/?ordering=email').json()['results']
            self.assertEqual(lu[0]['nom'], premier, compte.username)

    def test_qui_achete_lit_tout(self):
        fiche = self._get(self.omar, f'fournisseurs/{self.fournisseur.pk}/').json()
        self.assertEqual((fiche['telephone'], fiche['contacts'][0]['nom']), ('0522000000', 'Samir'))
        self.assertEqual(self._get(self.omar, 'contacts-fournisseur/').json()['count'], 1)


class CoordonneesBancairesTests(FournisseurConnuBase):
    """Le RIB d'un fournisseur : à qui commande ou paie, jamais au Magasinier."""

    RIB = FournisseurConnuBase.COORDONNEES['rib']

    def setUp(self):
        super().setUp()
        self.dossier = DossierOnboardingFournisseur.objects.create(
            company=self.company, fournisseur=self.fournisseur)
        self.pieces = {t: DocumentFournisseur.objects.create(
            company=self.company, dossier=self.dossier, type_document=t, reference=f'REF {t}',
            note=self.RIB, filename=f'{t}.pdf') for t in ('ice', 'rib_certifie')}
        self.sous_traitant = create_sous_traitant(
            company=self.company, nom='Terrasol', metier='terrassement', rib=self.RIB)
        self.tiers = Tiers.objects.create(
            company=self.company, nom='Atlas', rib=self.RIB, is_fournisseur=True)
        self.salma = self._compte('salma', 'Directeur')
        self.said = self._compte('said', 'Technicien responsable')

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def _chemins(self):
        f = self.fournisseur.pk
        return [f'{STOCK}/{r}/' for r in (
            'fournisseurs', f'fournisseurs/{f}', 'produits', f'produits/{self.produit.pk}',
            f'fournisseurs/{f}/vue-360')] + [
            '/api/django/installations/sous-traitants/',
            f'/api/django/installations/sous-traitants/{self.sous_traitant.pk}/',
            '/api/django/tiers/tiers/', f'/api/django/tiers/tiers/{self.tiers.pk}/']

    def test_le_rib_seulement_a_qui_commande_ou_paie(self):
        roles = ('Technicien', 'Commercial', 'Commercial responsable', 'Viewer', 'Utilisateur',
                 'Responsable', 'Admin Ventes', 'Administrateur')
        comptes = [(r, self._compte(f'c{i}', r)) for i, r in enumerate(roles)]
        comptes += [('Magasinier', self.omar), ('Directeur', self.salma), ('Technicien responsable', self.said)]
        for role, compte in comptes:
            for chemin in self._chemins():
                with self.subTest(role=role, chemin=chemin):
                    reponse = self._api(compte).get(chemin)
                    self.assertIn(reponse.status_code, (200, 403), reponse.content)
                    if role not in ('Directeur', 'Administrateur'):
                        self.assertNotIn(self.RIB, reponse.content.decode())
                    elif 'vue-360' not in chemin:
                        self.assertIn(self.RIB, reponse.content.decode())

    def test_le_rib_certifie_reste_ferme(self):
        ice, rib = self.pieces['ice'].pk, self.pieces['rib_certifie'].pk
        for compte, lue in ((self.omar, False), (self.said, False), (self.salma, True)):
            with self.subTest(compte=compte.username):
                lues = {d['id']: d for d in self._api(compte).get(
                    f'{STOCK}/documents-fournisseur/').json()['results']}
                self.assertEqual(lues[ice]['reference'], 'REF ice')
                for cle in ('reference', 'note', 'filename'):
                    self.assertEqual(cle in lues[rib], lue)
                statut = self._api(compte).get(
                    f'{STOCK}/documents-fournisseur/{rib}/telecharger/').status_code
                self.assertEqual(statut, 409 if lue else 403)

    def test_enregistrer_la_fiche_sans_voir_le_rib_ne_l_efface_pas(self):
        """L'écran renvoie un champ vide pour ce qu'il n'a pas reçu."""
        api = self._api(self._compte('rim', 'Responsable'))
        reponse = api.patch(f'{STOCK}/fournisseurs/{self.fournisseur.pk}/',
                            {'rib': None, 'telephone': '0533000000'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertNotIn('rib', reponse.json())
        self.fournisseur.refresh_from_db()
        self.assertEqual((self.fournisseur.rib, self.fournisseur.telephone), (self.RIB, '0533000000'))
        for chemin, objet in (
                (f'/api/django/installations/sous-traitants/{self.sous_traitant.pk}/', self.sous_traitant),
                (f'/api/django/tiers/tiers/{self.tiers.pk}/', self.tiers)):
            reponse = api.patch(chemin, {'rib': ''}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content)
            self.assertNotIn('rib', reponse.json())
            objet.refresh_from_db()
            self.assertEqual(objet.rib, self.RIB, chemin)

    def test_la_piece_bancaire_se_corrige_sans_se_devoiler(self):
        chemin = f'{STOCK}/documents-fournisseur/{self.pieces["rib_certifie"].pk}/'
        api = self._api(self._compte('rim', 'Responsable'))
        self.assertEqual(api.patch(chemin, {'type_document': 'assurance'}, format='json').status_code, 403)
        reponse = api.patch(chemin, {'note': '', 'date_expiration': '2030-01-01'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertNotIn(self.RIB, reponse.content.decode())
        piece = DocumentFournisseur.objects.get(pk=self.pieces['rib_certifie'].pk)
        self.assertEqual((piece.note, piece.type_document), (self.RIB, 'rib_certifie'))

    def test_qui_ne_lit_pas_le_rib_ne_l_ecrit_pas(self):
        api = self._api(self._compte('rim', 'Responsable'))
        autre = '999 888 777'
        st = '/api/django/installations/sous-traitants/'
        tiers = '/api/django/tiers/tiers/'
        piece = f'{STOCK}/documents-fournisseur/{self.pieces["rib_certifie"].pk}/'
        for methode, chemin, corps in (
                ('post', f'{STOCK}/fournisseurs/', {'nom': 'Neuf', 'rib': autre}),
                ('patch', f'{STOCK}/fournisseurs/{self.fournisseur.pk}/', {'rib': autre}),
                ('post', st, {'raison_sociale': 'Neuf', 'rib': autre}),
                ('patch', f'{st}{self.sous_traitant.pk}/', {'rib': autre}),
                ('post', tiers, {'nom': 'Neuf', 'is_fournisseur': True, 'rib': autre}),
                ('patch', f'{tiers}{self.tiers.pk}/', {'rib': autre}),
                ('patch', piece, {'note': autre}),
                ('post', f'{piece}televerser/', {})):
            with self.subTest(methode=methode, chemin=chemin):
                forme = 'multipart' if chemin.endswith('televerser/') else 'json'
                reponse = getattr(api, methode)(chemin, corps, format=forme)
                self.assertEqual(reponse.status_code, 403, reponse.content)
        for objet in (self.fournisseur, self.sous_traitant, self.tiers):
            objet.refresh_from_db()
            self.assertEqual(objet.rib, self.RIB)
        self.assertFalse(Fournisseur.objects.filter(nom='Neuf').exists())
        for chemin, corps in ((f'{STOCK}/fournisseurs/', {'nom': 'Sans', 'rib': ''}),
                              (st, {'raison_sociale': 'Sans ST', 'rib': ''}),
                              (tiers, {'nom': 'Client', 'is_client': True, 'rib': autre})):
            reponse = api.post(chemin, corps, format='json')
            self.assertEqual(reponse.status_code, 201, reponse.content)
        reponse = self._api(self.salma).patch(f'{tiers}{self.tiers.pk}/', {'rib': autre}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)

    def test_decocher_un_tiers_ne_devoile_pas_son_rib(self):
        chemin = f'/api/django/tiers/tiers/{self.tiers.pk}/'
        marques = {'is_fournisseur': False, 'is_soustraitant': False, 'is_client': True}
        for compte in (self._compte('rim', 'Responsable'), self.salma):
            with self.subTest(compte=compte.username):
                reponse = self._api(compte).patch(chemin, marques, format='json')
                self.assertEqual(reponse.status_code, 409, reponse.content)
        self.assertNotIn(self.RIB, self._api(self.omar).get(chemin).content.decode())
        reponse = self._api(self.salma).patch(chemin, {**marques, 'rib': ''}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.tiers.refresh_from_db()
        self.assertFalse(self.tiers.rib)

    def test_les_coordonnees_du_sous_traitant_aux_achats_et_aux_chantiers(self):
        self.sous_traitant.telephone = '0522000111'
        self.sous_traitant.email = 'pose@atlas.ma'
        self.sous_traitant.adresse = '3 rue des Poseurs'
        self.sous_traitant.save()
        chemins = ['/api/django/installations/sous-traitants/',
                   f'/api/django/installations/sous-traitants/{self.sous_traitant.pk}/']
        lecteurs = [self.salma, self.said, self.omar, self._compte('t', 'Technicien')]
        autres = [self._compte('u', 'Utilisateur'), self._compte('v', 'Viewer')]
        for compte in lecteurs + autres:
            for chemin in chemins:
                with self.subTest(compte=compte.username, chemin=chemin):
                    texte = self._api(compte).get(chemin).content.decode()
                    for valeur in ('0522000111', 'pose@atlas.ma', '3 rue des Poseurs'):
                        self.assertEqual(valeur in texte, compte in lecteurs, texte)

    def test_qui_paie_efface_encore_le_rib(self):
        self._api(self.salma).patch(
            f'{STOCK}/fournisseurs/{self.fournisseur.pk}/', {'rib': None}, format='json')
        self.fournisseur.refresh_from_db()
        self.assertFalse(self.fournisseur.rib)


class ChantierDUnAutreTests(DroitsDuMagasinBase):
    """ASTK352 — aucune lecture du Stock ne nomme à un technicien le chantier
    d'un collègue. La sonde lit TOUTES les routes GET du module : une route
    neuve qui le nommerait tombe ici."""

    NOM, REF, VILLE = 'Zqxnom', 'CHT-ZQX-0001', 'Zqxville'

    def setUp(self):
        from apps.installations.models import SerieEntrepot, StockReservation
        from apps.sav.models import Equipement
        from apps.stock.models import AlerteRappel, BonCommandeFournisseur, GesteStock, LigneGeste
        from apps.stock.models import LignePicking, PointAVerifier, RetourClient, VaguePicking
        super().setUp()
        soc, produit = {'company': self.company}, {'produit': self.produit}
        self.depot = EmplacementStock.objects.filter(is_principal=True, **soc).first()
        client = Client.objects.create(nom=self.NOM, prenom='Ali', **soc)
        self.chantier = Installation.objects.create(
            reference=self.REF, client=client, site_ville=self.VILLE, technicien_responsable=self.karim, **soc)
        ici = {'installation': self.chantier}
        StockReservation.objects.create(quantite=2, **soc, **produit, **ici)
        SerieEntrepot.objects.create(numero_serie='SN-1', statut='reserve', **soc, **produit, **ici)
        self.pose = Equipement.objects.create(numero_serie='SN-2', created_by=self.omar, **soc, **produit, **ici)
        lot = LotEntrepot.objects.create(numero_lot='LOT-1', quantite_restante=3, **soc, **produit)
        LignePicking.objects.create(
            vague=VaguePicking.objects.create(reference='V-1', **soc), lot=lot, quantite_demandee=1,
            **soc, **produit, **ici)
        AlerteRappel.objects.create(lot=lot, **soc, **produit)
        commande = BonCommandeFournisseur.objects.create(
            reference='BCF-1', fournisseur=Fournisseur.objects.create(nom='Atlas', **soc), statut='envoye',
            note=f'Besoin matériel — chantier {self.REF}', chantier_origine=self.chantier,
            chantier_livraison=self.chantier, **soc)
        commande.lignes.create(quantite=3, prix_achat_unitaire=Decimal('1'), **produit)
        for reference in (self.REF, f'RETOUR-{self.REF}', 'REC-1'):
            MouvementStock.objects.create(
                type_mouvement='sortie', quantite=1, quantite_avant=9, quantite_apres=8, reference=reference,
                note=f'Livraison directe chantier {self.REF} (BCF 1)', created_by=self.omar, **soc, **produit)
        TransfertStock.objects.create(
            source=self.depot, destination=self.camionnette, quantite=1,
            note=f'Posé au chantier {self.REF} : déjà sorti du stock', created_by=self.omar, **soc, **produit)
        geste = GesteStock.objects.create(
            type='chargement', reference='G-1', source=self.depot, destination=self.camionnette,
            created_by=self.omar, **soc, **ici)
        LigneGeste.objects.create(geste=geste, quantite=1, numeros_serie=['SN-1'], **produit)
        retour = RetourClient.objects.create(
            reference='RMA-1', client=client, chantier=self.chantier, motif=f'Rendu par {self.REF}.', **soc)
        self.assertEqual(retour.client_id, client.pk)
        PointAVerifier.objects.create(
            type=PointAVerifier.Type.TROP_RECU, message=f'Pour {self.NOM} {self.REF}', quantite=1,
            created_by=self.omar, **soc, **produit, **ici)

    def _routes(self):
        from apps.stock import urls

        def aller(motifs, avant=''):
            for motif in motifs:
                chemin = avant + str(motif.pattern)
                if hasattr(motif, 'url_patterns'):
                    yield from aller(motif.url_patterns, chemin)
                elif 'format' not in chemin:
                    yield re.sub(r'\(\?P<\w+>[^)]*\)|<[^>]+>', '{}', chemin).translate({ord(c): None for c in '^$\\'})
        return sorted({route.removesuffix('Z') for route in aller(urls.urlpatterns)})

    def _lire(self, compte):
        """``{route: texte}`` de ce que ``compte`` lit, avec les requêtes qui visent ce chantier."""
        api = APIClient()
        api.force_authenticate(compte)
        jour = timezone.localdate().isoformat()
        requetes = ('', f'?installation={self.chantier.pk}&numero=SN-1&serie=SN-2&date={jour}',
                    '?serie=SN-1', '?lot=LOT-1', f'?code=SYSTEME:{self.chantier.pk}', f'?code=EQUIP:{self.pose.pk}')
        lues, ids = {}, {}
        for route in self._routes():
            if route.count('{}') > 1:
                continue
            famille = route.split('/')[0]
            essais = ([route.replace('{}', str(pk)) for pk in ids.get(famille, [self.produit.pk])] if '{}' in route
                      else [route + q for q in requetes])
            for essai in essais:
                reponse = api.get(f'{STOCK}/{essai}')
                self.assertLess(reponse.status_code, 500, essai)
                if reponse.status_code != 200 or reponse.streaming:
                    continue
                lues[essai] = reponse.content.decode('utf-8', 'ignore')
                donnees = getattr(reponse, 'data', None)
                if essai == f'{famille}/' and isinstance(donnees, dict) and 'results' in donnees:
                    ids[famille] = [ligne['id'] for ligne in donnees['results'] if 'id' in ligne]
        return lues

    def _nomment(self, lues):
        return {re.sub(r'\d+|\?.*', '', essai) for essai, texte in lues.items()
                if any(mot in texte for mot in (self.NOM, self.REF, self.VILLE))}

    def test_aucune_route_ne_le_nomme_au_technicien_d_a_cote(self):
        lues = self._lire(self.youssef)
        self.assertEqual(self._nomment(lues), set())
        promis = json.loads(lues[f'produits/{self.produit.pk}/promis/'])['lignes']
        self.assertEqual(
            [(li['installation_id'], li['reference'], li['nom'], li['ville'], li['quantite'], li['numeros_serie'])
             for li in promis], [(None, None, 'un autre chantier', None, 2, ['SN-1'])])
        [bcf] = json.loads(lues['bons-commande-fournisseur/'])['results']
        self.assertEqual((bcf['chantier_origine'], bcf['chantier_livraison'], bcf['note']),
                         (None, None, 'Besoin matériel — un autre chantier'))
        api = APIClient()  # le miroir des Achats sert les mêmes vues : même règle
        api.force_authenticate(self.youssef)
        self.assertEqual(api.get('/api/django/achats/bons-commande-fournisseur/').data['results'][0], bcf)
        [rma] = json.loads(lues['retours-client/'])['results']
        self.assertEqual((rma['client'], rma['client_nom'], rma['chantier'], rma['motif']),
                         (None, None, None, 'Rendu par un autre chantier.'))
        [vague] = json.loads(lues['vagues-picking/'])['results']
        self.assertIsNone(vague['lignes'][0]['installation'])
        [impact] = [json.loads(texte) for route, texte in lues.items() if route.endswith('/impact/')]
        self.assertEqual([c['chantier_reference'] for c in impact['chantiers']], [None])  # compté, pas nommé
        [picking] = [a for a in json.loads(lues['produits/tracabilite/?lot=LOT-1'])['aval'] if a['type'] == 'picking']
        self.assertEqual((picking['chantier_id'], picking['chantier_reference']), (None, None))

    def test_le_sien_et_le_magasin_le_lisent_encore(self):
        for compte in (self.karim, self.omar):
            nommees = self._nomment(self._lire(compte))
            self.assertLessEqual({
                'produits//promis/', 'produits/tracabilite/', 'produits/tracer/', 'produits/resolve/', 'mouvements/',
                'transferts/', 'bons-commande-fournisseur/', 'alertes-rappel//impact/', 'series/frise/', 'journal/',
            }, nommees, compte.username)

    def test_une_note_ecrite_a_la_main_ne_nomme_que_le_sien(self):
        """Ponctuation, casse, références proches, plusieurs chantiers à la fois."""
        proche = Installation.objects.create(
            company=self.company, reference=f'{self.REF}0', technicien_responsable=self.youssef)
        notes = {
            f'Pour ({self.REF}).': 'Pour (un autre chantier).',
            f'{self.REF.lower()}, urgent': 'un autre chantier, urgent',
            f'Pour {proche.reference} et {self.REF}': f'Pour {proche.reference} et un autre chantier',
            f'Chantier {proche.reference}: complément': f'Chantier {proche.reference}: complément',
            f'Que le chantier {self.REF} : crochets du chantier {self.REF}.':
                'Qu’un autre chantier : crochets d’un autre chantier.',
            f'Au chantier {self.REF}, BL-{self.REF} reçu': 'À un autre chantier, BL d’un autre chantier reçu',
            f'Le BL-{self.REF}, puis les chantiers {self.REF} et {proche.reference}':
                f'Le BL d’un autre chantier, puis un autre chantier et {proche.reference}',
        }
        for note in notes:
            TransfertStock.objects.create(
                company=self.company, produit=self.produit, source=self.depot, destination=self.camionnette,
                quantite=1, note=note, created_by=self.omar)
        api = APIClient()
        api.force_authenticate(self.youssef)
        lues = {ligne['note'] for ligne in api.get(f'{STOCK}/transferts/').data['results']}
        self.assertLessEqual(set(notes.values()), lues)
        self.assertEqual(taire(self.company, self.omar, list(notes)), list(notes))

    def test_l_export_et_les_ecrans_du_depot_suivent_la_meme_regle(self):
        from apps.installations.models import Colis, DemandeTransfert
        from apps.stock.services import mouvements_export_rows
        lignes = mouvements_export_rows(MouvementStock.objects.filter(company=self.company))
        self.assertIn(self.REF, str(lignes))
        self.assertNotIn(self.REF, str(taire(self.company, self.youssef, lignes)))
        colis = Colis.objects.create(company=self.company, reference='COL-1', installation=self.chantier)
        DemandeTransfert.objects.create(
            company=self.company, reference='DT-1', produit=self.produit, quantite=1, motif=f'Pour {self.REF}',
            source=self.depot, destination=self.camionnette)
        api = APIClient()
        api.force_authenticate(self.youssef)
        self.assertEqual(api.get(f'/api/django/installations/colis/{colis.pk}/etiquette/').status_code, 404)
        for route in ('colis/', 'demandes-transfert/'):
            reponse = api.get(f'/api/django/installations/{route}')
            self.assertEqual(reponse.status_code, 200, route)
            self.assertNotIn(self.REF, reponse.content.decode(), route)
        self.assertIsNone(api.get('/api/django/installations/colis/').data['results'][0]['installation'])

    def test_un_refus_ecrit_par_un_autre_sur_sa_demande_ne_le_nomme_pas(self):
        from apps.installations.models import DemandeTransfert
        DemandeTransfert.objects.create(
            company=self.company, reference='DT-2', produit=self.produit, quantite=1, created_by=self.youssef,
            source=self.depot, destination=self.camionnette, motif_refus=f'Réservé pour {self.REF}')
        api = APIClient()
        api.force_authenticate(self.youssef)
        [demande] = api.get('/api/django/installations/demandes-transfert/').data['results']
        self.assertEqual(demande['motif_refus'], 'Réservé pour un autre chantier')

    def test_renvoyer_une_valeur_tue_n_efface_pas_la_vraie(self):
        from apps.installations.models import DemandeTransfert, SerieEntrepot
        serie = SerieEntrepot.objects.get(company=self.company, numero_serie='SN-1')
        demande = DemandeTransfert.objects.create(
            company=self.company, reference='DT-3', produit=self.produit, quantite=1,
            source=self.depot, destination=self.camionnette, motif=f'Pour {self.REF}')
        # Un compte qui écrit au registre sans lire tous les chantiers.
        role = Role.objects.create(company=self.company, nom='Écrit borné', permissions=[
            *dict(CANONICAL_SYSTEM_ROLES)['Technicien'], 'stock_modifier'])
        self.youssef.role, self.youssef.role_legacy = role, 'responsable'
        self.youssef.save()
        api = APIClient()
        api.force_authenticate(self.youssef)
        for chemin, champ, lien in ((f'series-entrepot/{serie.pk}/', 'installation', serie),
                                    (f'demandes-transfert/{demande.pk}/', 'motif', demande)):
            url = f'/api/django/installations/{chemin}'
            lu = api.get(url).data[champ]
            avant = getattr(lien, champ)
            self.assertNotEqual(lu, avant)
            reponse = api.patch(url, {champ: lu}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content)
            lien.refresh_from_db()
            self.assertEqual(getattr(lien, champ), avant, chemin)
        self.assertEqual(api.patch(f'/api/django/installations/demandes-transfert/{demande.pk}/',
                                   {'motif': 'Neuf'}, format='json').data['motif'], 'Neuf')


class JetonRefuseAvantLaRegleTests(TestCase):
    """La règle lit le compte à la sortie : quand la vue a refusé avant de
    l'authentifier (suffixe de format inconnu), un jeton refusé reste un refus,
    jamais une erreur du serveur (constat du fuzz de la file, 01/01/2027)."""

    def test_un_jeton_refuse_ne_rend_jamais_500(self):
        api = APIClient(raise_request_exception=False)
        api.credentials(HTTP_AUTHORIZATION='Bearer pas-un-jeton')
        for chemin in ('/api/django/stock/emplacements/0.5/',
                       '/api/django/installations/interventions/0.5/',
                       '/api/django/stock/emplacements/'):
            with self.subTest(chemin=chemin):
                self.assertIn(api.get(chemin).status_code, (401, 403, 404))


class VueSansSerialiseurTests(DroitsDuMagasinBase):
    """Une vue du routeur sans ``get_serializer`` (annuaire des sous-traitants)
    répond à OPTIONS : la règle ne lui en prête pas un (fuzz de la file, 01/01/2027)."""

    def test_options_ne_rend_pas_500(self):
        from apps.installations.views.soustraitant import SousTraitantViewSet
        from apps.stock.chantiers_tus import vue_qui_tait
        from apps.stock.views import ProduitViewSet
        self.assertFalse(hasattr(vue_qui_tait(SousTraitantViewSet), 'get_serializer'))
        self.assertTrue(hasattr(vue_qui_tait(ProduitViewSet), 'get_serializer'))
        api = APIClient(raise_request_exception=False)
        api.force_authenticate(self._compte('directeur', 'Administrateur'))
        for chemin in ('/api/django/installations/sous-traitants/', '/api/django/stock/produits/'):
            with self.subTest(chemin=chemin):
                self.assertEqual(api.options(chemin, {'raison_sociale': '0'}, format='json').status_code, 200)
