"""« Aujourd'hui » du Stock en une lecture (L5 Stock)."""
import json
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

from django.db import connection
from django.utils import timezone
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import (
    DemandeAchat, DemandeAchatLigne, Equipe, Installation, Intervention, SessionComptage, ComptageLigne)
from apps.roles.models import Role
from apps.roles.permissions_registre import MAGASINIER_PERMISSIONS, SCOPE_SELF, TECHNICIEN_PERMISSIONS
from apps.stock.models import (
    BonCommandeFournisseur, ConditionnementProduit, ContexteMouvement, EmplacementStock,
    Fournisseur, GesteStock, LigneBonCommandeFournisseur,
    LigneGeste, PointAVerifier, PreparationChargement, PrixFournisseur, Produit, ProfilLieu,
    PropositionEcartee)
from apps.stock.services import produits_a_reapprovisionner, record_stock_movement
from apps.stock.utils.pdf_fournisseur import build_bcf_context
from apps.ventes.utils.pdf import _render_html
from authentication.models import Company, CustomUser as User
from core.dates import aujourd_hui_local

ECHANTILLON = Path(__file__).parent / 'contract_samples' / 'aujourdhui_stock.json'
URL = '/api/django/stock/aujourdhui/'


class TestAujourdhuiDuStock(TestCase):
    def setUp(self):
        self.jour = aujourd_hui_local()
        self.company = Company.objects.create(nom='Aujourdhui', slug='aujourdhui')
        self.gerant = self._compte('gerant', [
            'roles_gerer', 'stock_voir', 'stock_magasin', 'achats_commander', 'achats_receptionner',
            'installation_voir'])
        self.magasinier = self._compte('magasinier', [
            'stock_voir', 'stock_mouvement', 'stock_magasin', 'achats_receptionner', 'installation_voir'])
        self.technicien = self._compte('technicien', ['stock_voir', 'installation_voir', SCOPE_SELF])
        self.depot = EmplacementStock.objects.create(company=self.company, nom='Dépôt principal', is_principal=True)
        self.camion = EmplacementStock.objects.create(company=self.company, nom='Camionnette Youssef')
        self.equipe = Equipe.objects.create(company=self.company, nom='Youssef')
        self.equipe.membres.add(self.technicien)
        ProfilLieu.objects.create(
            company=self.company, emplacement=self.camion, est_camionnette=True, equipe=self.equipe)
        self.fournisseur = Fournisseur.objects.create(company=self.company, nom='Atlas Solaire')
        self.rail = self._article('Rail', 'AJ-RAIL', stock=1, seuil=3)
        PrixFournisseur.objects.create(
            company=self.company, produit=self.rail, fournisseur=self.fournisseur, prix_achat='6420.19',
            delai_livraison_jours=2)
        self.coffret = self._article('Coffret', 'AJ-COF', stock=0, seuil=0)
        self.cable = self._article('Cable', 'AJ-CAB', stock=1, seuil=3)
        self.panneau = self._article('Panneau', 'AJ-PAN', stock=40, seuil=0)
        self._commandes()
        self._chantiers()

    def _compte(self, nom, permissions):
        role = Role.objects.create(company=self.company, nom=nom, permissions=permissions)
        return User.objects.create_user(
            username=f'aujourdhui-{nom}', password='x', company=self.company, role=role, first_name=nom.title())

    def _article(self, nom, sku, stock, seuil):
        return Produit.objects.create(
            company=self.company, nom=nom, sku=sku, quantite_stock=stock, seuil_alerte=seuil,
            prix_achat='7531.17', prix_vente='9642.83')

    def _bon(self, reference, produit, quantite, statut='envoye', **extra):
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference=reference, fournisseur=self.fournisseur, statut=statut, **extra)
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=bon, produit=produit, quantite=quantite, prix_achat_unitaire='6420.19')
        return bon

    def _commandes(self):
        self.en_retard = self._bon(
            'CF-RETARD', self.panneau, 10, date_livraison_prevue=self.jour - timedelta(days=4))
        self._bon('CF-JOUR', self.panneau, 72, date_confirmee_fournisseur=self.jour)
        self._bon('CF-CABLE', self.cable, 50, date_livraison_prevue=self.jour + timedelta(days=3))

    def _chantier(self, reference, nom, statut, bom):
        client = Client.objects.create(company=self.company, nom=nom)
        return Installation.objects.create(
            company=self.company, reference=reference, client=client, site_ville='Fès', statut=statut, bom=bom)

    def _sortie(self, chantier, jour, genre):
        return Intervention.objects.create(
            company=self.company, installation=chantier, type_intervention=genre, date_prevue=jour,
            equipe_ref=self.equipe)

    def _chantiers(self):
        demain = self.jour + timedelta(days=1)
        bom = [{'produit_id': p.pk, 'designation': p.nom, 'quantite': 1} for p in (self.coffret, self.panneau)]
        self.a_poser = self._chantier('CHT-AJ-1', 'Fassi', Installation.Statut.PLANIFIE, bom)
        self._sortie(self.a_poser, demain, Intervention.Type.POSE)
        PreparationChargement.objects.create(
            company=self.company, installation=self.a_poser, produit=self.panneau, par=self.magasinier)
        depannage = self._chantier('CHT-AJ-2', 'Atlas', Installation.Statut.EN_COURS, [])
        self._sortie(depannage, self.jour, Intervention.Type.DEPANNAGE)
        self.commence = depannage
        geste = GesteStock.objects.create(
            company=self.company, type='chargement', reference='CHG-AJ', source=self.depot,
            destination=self.camion, installation=depannage, created_by=self.magasinier)
        LigneGeste.objects.create(geste=geste, produit=self.rail, quantite=6)
        demande = DemandeAchat.objects.create(
            company=self.company, reference='DA-AJ', objet='Il manque du rail', chantier=self.a_poser,
            statut=DemandeAchat.Statut.SOUMISE, created_by=self.magasinier)
        DemandeAchatLigne.objects.create(demande=demande, produit=self.rail, quantite=4)
        session = SessionComptage.objects.create(
            company=self.company, reference='CYC-AJ', intitule='Allée B', emplacement=self.depot,
            statut=SessionComptage.Statut.EN_COURS, created_by=self.magasinier)
        ComptageLigne.objects.create(
            session=session, produit=self.rail, quantite_theorique=1, quantite_comptee=0, compte=True)
        ComptageLigne.objects.create(session=session, produit=self.cable, quantite_theorique=1)
        PointAVerifier.objects.create(
            company=self.company, type='sortie_au_dela', message='Sortie au-delà.', produit=self.rail,
            quantite=1, emplacement=self.depot, installation=self.a_poser, created_by=self.magasinier)

    def _lire(self, user=None):
        client = APIClient()
        client.force_authenticate(user=user or self.gerant)
        reponse = client.get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def test_le_gerant_lit_toutes_les_sections(self):
        corps = self._lire()
        self.assertEqual(corps['sections_en_erreur'], [])
        self.assertEqual([(c['reference'], c['jours_de_retard']) for c in corps['en_retard']], [('CF-RETARD', 4)])
        self.assertEqual([c['reference'] for c in corps['livraisons']], ['CF-JOUR', 'CF-CABLE'])
        fournisseur = corps['a_commander']['fournisseurs'][0]
        self.assertEqual((fournisseur['nom'], fournisseur['delai_jours']), ('Atlas Solaire', 2))
        article = fournisseur['articles'][0]
        self.assertEqual(
            (article['produit_id'], article['quantite'], article['raison'], article['regle_quantite']),
            (self.rail.pk, 5, '1 disponible, seuil 3, 0 en route', 'On vise 6 : deux fois le seuil.'))
        self.assertEqual(corps['a_commander']['bas_mais_en_route'], [
            {'produit_id': self.cable.pk, 'nom': 'Cable', 'nom_court': 'Cable'}])
        charge = corps['a_charger'][0]
        self.assertEqual(
            (charge['equipe'], charge['articles_total'], charge['articles_prets'], charge['charge']),
            ('Youssef', 2, 1, False))
        self.assertEqual(
            [(m['produit_id'], m['commande'], m['au_plus_tot']) for m in charge['manque']],
            [(self.coffret.pk, 'non', None)])
        self.assertEqual([(s['installation_id'], s['genre']) for s in corps['sans_chargement']],
                         [(self.commence.pk, 'Dépannage')])
        rendre = corps['a_rendre'][0]
        self.assertEqual((rendre['equipe'], rendre['articles'][0]['quantite']), ('Youssef', 6))
        self.assertEqual(corps['comptages'][0]['ecarts'], 1)
        self.assertEqual(corps['comptage_initial'], {'comptes': 1, 'total': 4, 'fini': False})
        self.assertEqual(corps['a_verifier']['total'], 1)
        demande = corps['demandes'][0]
        self.assertEqual(
            (demande['deja_compris'], demande['statut'], demande['statut_libelle']), (True, 'soumise', 'Soumise'))
        self.assertTrue(corps['droits']['appliquer_un_ecart'])

    def test_magasinier_et_technicien_sans_les_sections_interdites(self):
        corps = self._lire(self.magasinier)
        self.assertIsNone(corps['a_commander'])
        self.assertIsNone(corps['demandes'][0]['deja_compris'])
        self.assertFalse(corps['droits']['commander'])
        self.assertFalse(corps['droits']['appliquer_un_ecart'])
        corps = self._lire(self.technicien)
        for cle in ('comptage_initial', 'en_retard', 'livraisons', 'a_commander', 'comptages', 'a_verifier'):
            self.assertIsNone(corps[cle], cle)
        self.assertEqual(corps['sections_en_erreur'], [])
        self.assertEqual(corps['demandes'], [])  # la seule demande n'est pas la sienne
        DemandeAchat.objects.filter(company=self.company).update(created_by=self.technicien)
        self.assertEqual([d['statut_libelle'] for d in self._lire(self.technicien)['demandes']], ['Soumise'])
        siennes = DemandeAchat.objects.filter(company=self.company)
        siennes.update(statut=DemandeAchat.Statut.REFUSEE)
        ligne = siennes.get().lignes.first()
        ligne.pk, ligne.produit, ligne.designation = None, None, 'Deux colliers de 32'
        ligne.save()
        demande, = self._lire(self.technicien)['demandes']
        self.assertEqual((demande['statut'], demande['texte']), ('refusee', 'Deux colliers de 32'))
        self.assertEqual(self._lire(self.magasinier)['demandes'], [])  # le bureau : les seules soumises
        siennes.update(date_creation=timezone.now() - timedelta(days=15))
        self.assertEqual(self._lire(self.technicien)['demandes'], [])
        self.assertEqual([c['installation']['id'] for c in corps['a_charger']], [self.a_poser.pk])

    def _comparer(self, attendu, recu, chemin):
        if isinstance(attendu, dict) and isinstance(recu, dict):
            self.assertEqual(set(recu), set(attendu), chemin)
            for cle, valeur in attendu.items():
                self._comparer(valeur, recu[cle], f'{chemin}.{cle}')
        elif isinstance(attendu, list) and isinstance(recu, list) and attendu:
            for element in recu:
                self._comparer(attendu[0], element, f'{chemin}[]')

    def test_chaque_chargement_de_l_echantillon_dit_son_jour(self):
        echantillon = json.loads(ECHANTILLON.read_text(encoding='utf-8'))['exemple']
        for element in echantillon['a_charger']:
            self.assertIn(element.get('jour'), ('en_retard', 'aujourdhui', 'demain'), element['installation'])

    def test_forme_de_l_echantillon_et_aucun_prix(self):
        self._bon('CF-BROUILLON', self.coffret, 2, statut='brouillon')
        corps = self._lire()
        self._comparer(json.loads(ECHANTILLON.read_text(encoding='utf-8'))['exemple'], corps, 'aujourdhui')
        for prix in ('7531', '9642', '6420'):
            self.assertNotIn(prix, json.dumps(corps))

    def _proposition(self, rang):
        """Une proposition avec conditionnement, une écartée, un bas mais en route."""
        for genre in ('A', 'E'):
            produit = self._article(f'{genre}{rang:02d}', f'AJ-{genre}-{rang}', stock=1, seuil=3)
            PrixFournisseur.objects.create(
                company=self.company, produit=produit, fournisseur=self.fournisseur, prix_achat='5')
            ConditionnementProduit.objects.create(
                company=self.company, produit=produit, nom='Boîte de 10', facteur=10)
        PropositionEcartee.objects.create(
            company=self.company, produit=produit, disponible=1, quantite=10, ecartee_le=timezone.now())
        self._bon(f'CF-R{rang:02d}', self._article(f'R{rang:02d}', f'AJ-R-{rang}', stock=1, seuil=3), 50)

    def _charge(self, ref, jour, produit, genre=Intervention.Type.POSE):
        bom = [{'produit_id': produit.pk, 'designation': produit.nom, 'quantite': 2}]
        chantier = self._chantier(ref, ref, Installation.Statut.PLANIFIE, bom)
        self._sortie(chantier, jour, genre)
        return chantier

    def _geste(self, chantier, ref, camion):
        geste = GesteStock.objects.create(
            company=self.company, type='chargement', reference=ref, source=self.depot,
            destination=camion, installation=chantier, created_by=self.magasinier)
        LigneGeste.objects.create(geste=geste, produit=self.rail, quantite=1)

    def _dimensions(self, rang):
        """Un de plus sur chaque dimension de l'écran, sans proposition de plus."""
        demain = self.jour + timedelta(days=1)
        article = self._article(f'D{rang:02d}', f'AJ-D-{rang}', stock=0, seuil=0)
        # Chantiers chargés demain ET posés aujourd'hui : les deux journées lisent.
        charge = self._charge(f'D-DEM-{rang}', demain, article)
        self._charge(f'D-JOUR-{rang}', self.jour, article)
        # Des poses passées : avec intervention, et datée seule.
        self._charge(f'D-RET-{rang}', self.jour - timedelta(days=2), article)
        self._pose(f'D-DATE-{rang}', self.jour - timedelta(days=3), intervention=False)
        partiel = self._pose(f'D-PART-{rang}', self.jour)
        self._charger(self.magasinier, partiel, [(self.panneau, 1)])
        PreparationChargement.objects.create(
            company=self.company, installation=charge, produit=article, par=self.magasinier)
        self._sortie(charge, demain, Intervention.Type.POSE)  # une intervention de plus
        self._sortie(self._chantier(f'D-SANS-{rang}', 'S', Installation.Statut.EN_COURS, []),
                     self.jour, Intervention.Type.DEPANNAGE)
        # Une ligne de nomenclature et une ligne de commande de plus sur les mêmes.
        self.a_poser.bom = [*self.a_poser.bom, {'produit_id': article.pk, 'designation': article.nom, 'quantite': 1}]
        self.a_poser.save()
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=self.en_retard, produit=article, quantite=5, prix_achat_unitaire='5')
        # Une camionnette, son équipe, et un chantier commencé à rendre.
        equipe = Equipe.objects.create(company=self.company, nom=f'eq{rang}')
        camion = EmplacementStock.objects.create(company=self.company, nom=f'cam{rang}')
        ProfilLieu.objects.create(company=self.company, emplacement=camion, est_camionnette=True, equipe=equipe)
        self._geste(self._chantier(f'D-REN-{rang}', 'R', Installation.Statut.EN_COURS, []), f'D-G{rang}', camion)
        # Une livraison et un retard.
        self._bon(f'D-L{rang}', article, 5, date_livraison_prevue=demain)
        self._bon(f'D-T{rang}', article, 5, date_livraison_prevue=self.jour - timedelta(days=2))
        demande = DemandeAchat.objects.create(
            company=self.company, reference=f'D-DA{rang}', objet='x', chantier=charge,
            statut=DemandeAchat.Statut.SOUMISE, created_by=self.magasinier)
        DemandeAchatLigne.objects.create(demande=demande, produit=article, quantite=4)
        session = SessionComptage.objects.create(
            company=self.company, reference=f'D-CY{rang}', intitule='z', emplacement=self.depot,
            statut=SessionComptage.Statut.EN_COURS, created_by=self.magasinier)
        ComptageLigne.objects.create(session=session, produit=article, quantite_theorique=1)
        PointAVerifier.objects.create(
            company=self.company, type='sortie_au_dela', message='m', produit=article, quantite=1,
            emplacement=self.depot, installation=charge, created_by=self.magasinier)

    def test_requetes_constantes_de_3_a_30_sur_chaque_dimension(self):
        def mesurer(depuis, nombre):
            for rang in range(depuis, nombre):
                self._proposition(rang)
                self._dimensions(rang)
            with CaptureQueriesContext(connection) as requetes:
                corps = self._lire()
            section = corps['a_commander']
            proposes = [a for f in section['fournisseurs'] for a in f['articles']]
            self.assertEqual(corps['sections_en_erreur'], [])
            self.assertEqual(sum(1 for a in proposes if a['conditionnement']), nombre)
            self.assertEqual(len(section['ecartees']), nombre)
            self.assertEqual(len(section['bas_mais_en_route']), nombre + 1)  # le câble du jeu d'essai
            # Sans les points de reprise de la transaction de test.
            return [r['sql'] for r in requetes if 'SAVEPOINT' not in r['sql']]

        peu, beaucoup = mesurer(0, 3), mesurer(3, 30)
        self.assertEqual(len(peu), len(beaucoup))
        # 81 depuis les poses en retard à charger (une lecture de plus, constante).
        self.assertLess(len(beaucoup), 85)

    def _pose(self, ref, jour, quantite=2, intervention=True, statut=Installation.Statut.PLANIFIE):
        """Un chantier de panneaux, posé le ``jour`` : avec son intervention, ou daté seul."""
        bom = [{'produit_id': self.panneau.pk, 'designation': self.panneau.nom, 'quantite': quantite},
               {'produit_id': self.rail.pk, 'designation': self.rail.nom, 'quantite': 1}]
        chantier = self._chantier(ref, ref, statut, bom)
        if intervention:
            self._sortie(chantier, jour, Intervention.Type.POSE)
        else:
            chantier.date_pose_prevue = jour
            chantier.save()
        return chantier

    def _charger(self, user, chantier, articles):
        client = APIClient()
        client.force_authenticate(user=user)
        reponse = client.post('/api/django/stock/gestes/charger/', {
            'destination': self.camion.pk, 'installation': chantier.pk,
            'lignes': [{'produit': p.pk, 'quantite': q} for p, q in articles]}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)

    def _a_charger(self, user):
        corps = self._lire(user)
        self.assertEqual(corps['sections_en_erreur'], [])
        return [(c['installation']['reference'], c['jour'], c['articles_total'], c['charge'])
                for c in corps['a_charger']]

    def test_tout_ce_qui_n_est_pas_charge_est_a_l_accueil_retard_d_abord(self):
        magasinier = self._compte('role-magasinier', MAGASINIER_PERMISSIONS)
        hier = self.jour - timedelta(days=1)
        self.a_poser.delete()
        self.rail.quantite_stock = 10
        self.rail.save()
        self._pose('POSE-JOUR', self.jour)
        self._pose('DATE-JOUR', self.jour, intervention=False)
        self._pose('DATE-HIER', hier, intervention=False)
        self._pose('POSE-AVANT', hier - timedelta(days=1))
        self._pose('POSE-DEMAIN', self.jour + timedelta(days=1))
        partiel = self._pose('PARTIEL', self.jour)
        self._charger(magasinier, partiel, [(self.panneau, 2)])
        entier = self._pose('ENTIER', self.jour)
        self._charger(magasinier, entier, [(self.panneau, 2), (self.rail, 1)])
        for ref, jour in (('ENTIER-DEMAIN', self.jour + timedelta(days=1)), ('ENTIER-HIER', hier)):
            self._charger(magasinier, self._pose(ref, jour), [(self.panneau, 2), (self.rail, 1)])
        self._pose('INSTALLE', hier, statut=Installation.Statut.INSTALLE)
        annule = self._pose('ANNULE', self.jour)
        annule.annule = True
        annule.save()
        dite = self._pose('POSE-DITE', hier)
        self._charger(magasinier, dite, [(self.panneau, 1)])
        self.panneau.refresh_from_db()
        pose = record_stock_movement(
            company=self.company, produit=self.panneau, type_mouvement='sortie', quantite=1,
            quantite_avant=self.panneau.quantite_stock, quantite_apres=self.panneau.quantite_stock - 1,
            reference=dite.reference, note='Posé', created_by=magasinier, emplacement_source=self.camion)
        ContexteMouvement.objects.create(
            company=self.company, mouvement=pose, installation=dite, emplacement=self.camion)

        # « Déjà chargé » : reste à l'accueil pour aujourd'hui et demain, pas en retard.
        self.assertEqual(self._a_charger(magasinier), [
            ('POSE-AVANT', 'en_retard', 2, False), ('DATE-HIER', 'en_retard', 2, False),
            ('POSE-JOUR', 'aujourdhui', 2, False), ('PARTIEL', 'aujourdhui', 1, False),
            ('ENTIER', 'aujourdhui', 0, True), ('DATE-JOUR', 'aujourdhui', 2, False),
            ('POSE-DEMAIN', 'demain', 2, False), ('ENTIER-DEMAIN', 'demain', 0, True)])

    def test_un_vieux_chantier_deja_pose_n_est_jamais_en_retard(self):
        # Posés avant ce lot : aucun geste de camionnette.
        magasinier = self._compte('role-magasinier', MAGASINIER_PERMISSIONS)
        vieux = self.jour - timedelta(days=200)
        self.a_poser.delete()
        self._pose('VIEUX-INSTALLE', vieux, statut=Installation.Statut.INSTALLE)
        self._pose('VIEUX-DATE', vieux, intervention=False, statut=Installation.Statut.INSTALLE)
        self._pose('VIEUX-EN-COURS', vieux, statut=Installation.Statut.EN_COURS)
        for ref, statut in (('VIEUX-TERMINEE', Intervention.Statut.TERMINEE),
                            ('VIEUX-VALIDEE', Intervention.Statut.VALIDEE)):
            chantier = self._pose(ref, vieux)
            Intervention.objects.filter(installation=chantier).update(statut=statut)

        self.assertEqual(self._a_charger(magasinier), [])

    def test_le_technicien_ne_lit_a_charger_que_ses_chantiers(self):
        technicien = self._compte('role-technicien', TECHNICIEN_PERMISSIONS)
        self.equipe.membres.add(technicien)
        hier = self.jour - timedelta(days=1)
        self.a_poser.delete()
        self._pose('A-MOI-RETARD', hier)
        self._pose('A-MOI-JOUR', self.jour)
        autre = Equipe.objects.create(company=self.company, nom='Karim')
        for ref, jour in (('AUTRE-RETARD', hier), ('AUTRE-JOUR', self.jour)):
            chantier = self._pose(ref, jour)
            Intervention.objects.filter(installation=chantier).update(equipe_ref=autre)
        self.assertEqual([c[:2] for c in self._a_charger(technicien)], [
            ('A-MOI-RETARD', 'en_retard'), ('A-MOI-JOUR', 'aujourdhui')])

    def test_une_ligne_comptee_compte_sans_ecart_et_sans_fermer_la_feuille(self):
        session = SessionComptage.objects.get(reference='CYC-AJ')
        ComptageLigne.objects.filter(session=session, produit=self.cable).update(quantite_comptee=1, compte=True)
        autre = SessionComptage.objects.create(
            company=self.company, reference='CYC-AJ2', emplacement=self.camion,
            statut=SessionComptage.Statut.EN_COURS)
        for produit, compte in ((self.coffret, True), (self.panneau, False)):
            ComptageLigne.objects.create(  # saisie depuis la case « compté » : elle a son heure
                session=autre, produit=produit, quantite_theorique=4, quantite_comptee=4, compte=compte,
                compte_le=timezone.now())
        self.assertEqual(self._lire()['comptage_initial'], {'comptes': 3, 'total': 4, 'fini': False})

    def test_un_ecart_deja_applique_n_est_plus_a_valider(self):
        session = SessionComptage.objects.get(reference='CYC-AJ')
        ComptageLigne.objects.create(  # écart déjà appliqué
            session=session, produit=self.coffret, quantite_theorique=5, quantite_comptee=2, compte=True,
            applique_le=timezone.now())
        ComptageLigne.objects.create(  # sans écart
            session=session, produit=self.panneau, quantite_theorique=40, quantite_comptee=40, compte=True)
        servi = self._lire()['comptages'][0]
        self.assertEqual((servi['comptes'], servi['total'], servi['ecarts']), (3, 4, 1))

    def test_les_services_ne_sont_pas_dans_le_comptage_initial(self):
        self._article('Installation', 'AJ-INST', stock=999, seuil=0)
        self._article('Transport', 'AJ-TRANS', stock=999, seuil=0)
        self.assertEqual(self._lire()['comptage_initial']['total'], 4)

    def test_une_section_en_panne_ne_prive_pas_des_autres(self):
        def casser(company):
            Produit.objects.filter(colonne_absente=1).count()

        with patch('apps.stock.selectors_aujourdhui_achats.en_retard', casser), \
                self.assertLogs('apps.stock.selectors_aujourdhui', 'ERROR'):
            corps = self._lire()
        self.assertEqual(corps['sections_en_erreur'], ['en_retard'])
        self.assertIsNone(corps['en_retard'])
        self.assertEqual(len(corps['livraisons']), 2)

    def test_sans_tarif_le_fournisseur_habituel_sans_prix(self):
        habituel = Fournisseur.objects.create(company=self.company, nom='Habituel')
        vis = self._article('Vis', 'AJ-VIS', stock=0, seuil=3)
        Produit.objects.filter(pk=vis.pk).update(fournisseur=habituel)
        for nom, etat in (('Ferme', {'is_archived': True}), ('Bloque', {'statut': 'bloque_commandes'})):
            ecarte = Fournisseur.objects.create(company=self.company, nom=nom, **etat)
            produit = self._article(f'Clou {nom}', f'AJ-{nom}', stock=0, seuil=3)
            Produit.objects.filter(pk=produit.pk).update(fournisseur=ecarte)
            if 'statut' in etat:  # même avec un tarif, un fournisseur bloqué ne compte pas
                PrixFournisseur.objects.create(
                    company=self.company, produit=produit, fournisseur=ecarte, prix_achat='5')
        section = self._lire()['a_commander']
        groupes = {f['nom']: [a['produit_id'] for a in f['articles']] for f in section['fournisseurs']}
        self.assertEqual(groupes, {'Atlas Solaire': [self.rail.pk], 'Habituel': [vis.pk]})
        self.assertEqual(sorted(a['nom'] for a in section['sans_fournisseur']), ['Clou Bloque', 'Clou Ferme'])
        besoin, = [b for b in produits_a_reapprovisionner(self.company) if b['produit_id'] == vis.pk]
        self.assertEqual((besoin['fournisseur_id'], besoin['prix_achat']), (habituel.pk, None))

        client = APIClient()
        client.force_authenticate(user=User.objects.create_user(
            username='aujourdhui-admin', password='x', company=self.company, role_legacy='admin'))
        reponse = client.post('/api/django/stock/produits/generer-bcf-reappro/',
                              {'fournisseur_id': habituel.pk}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        bon = BonCommandeFournisseur.objects.get(pk=reponse.json()['bon_commande_id'])
        self.assertEqual(bon.fournisseur_id, habituel.pk)
        ligne = bon.lignes.get(produit=vis)
        self.assertEqual(ligne.prix_achat_unitaire, 0)  # à renseigner, pas le prix du catalogue
        contexte = build_bcf_context(bon)
        html = _render_html('bon_commande_fournisseur.html', contexte)
        self.assertIn('prix à renseigner', html)
