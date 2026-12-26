"""ACHT1300 — la liste des chantiers sert ``equipe_nom``, ``equipe_initiale``
et ``materiel_resume`` (contrat ``chantiers_liste_carte.json``) sans requête de
plus par chantier. Nouveau fichier car : module neuf ``carte_chantier.py``.

Run :
    python manage.py test apps.installations.tests_carte_chantier -v2
"""
import ast
import datetime
import itertools
import json
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import (
    Equipe, Installation, Intervention, StockReservation)
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock.models import BonCommandeFournisseur, Fournisseur, Produit

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
CLES = ('equipe_nom', 'equipe_initiale', 'materiel_resume', 'livraison_prevue',
        'etat_carte', 'action', 'materiel_manquant', 'reserves_ouvertes',
        'series_onduleur', 'sans_nouvelle_jours', 'pompe_cv')
#: Clés du contrat déjà servies sous un AUTRE nom (jamais dupliquées).
ALIAS = {'ville': 'site_ville', 'type_libelle': 'type_installation_display',
         'puissance_kwc': 'puissance_installee_kwc'}
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantiers_liste_carte.json').read_text(encoding='utf-8'))


def _societe(prefixe):
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'{prefixe}-{n}', nom=f'{prefixe} {n}')


class CarteChantierTests(TestCase):
    def setUp(self):
        self.company = _societe('acht1300')
        self.user = User.objects.create_user(
            username=f'acht1300-{next(_seq)}', password='x',
            company=self.company, role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku=f'P-1300-{next(_seq)}',
            prix_vente=1500, quantite_stock=5)  # prix_vente : NOT NULL en base

    def _chantier(self, requis=3, statut=Installation.Statut.PLANIFIE,
                  company=None, bom=True):
        company = company or self.company
        return Installation.objects.create(
            company=company, reference=f'ACHT1300-{next(_seq)}', statut=statut,
            bom=[{'produit_id': self.produit.id, 'designation': 'Panneau',
                  'quantite': requis}] if bom else [])

    def _liste(self):
        r = self.api.get(BASE)
        self.assertEqual(r.status_code, 200)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        return {row['id']: row for row in rows}

    def test_les_trois_cles_suivent_le_contrat(self):
        inst = self._chantier()
        ligne = self._liste()[inst.pk]
        attendu = CONTRAT['exemple']
        for cle in CLES:
            self.assertIn(cle, ligne)
        self.assertEqual(set(ligne['materiel_resume']),
                         set(attendu['materiel_resume']))
        self.assertEqual(ligne['retard'].keys(), attendu['retard'].keys())

    def test_materiel_complet_manque_et_a_commander(self):
        complet = self._chantier(requis=3)
        manque = self._chantier(requis=8)
        lignes = self._liste()
        self.assertEqual(lignes[complet.pk]['materiel_resume']['etat'], 'complet')
        self.assertEqual(lignes[complet.pk]['materiel_resume']['libelle'], '1 / 1')
        resume = lignes[manque.pk]['materiel_resume']
        self.assertEqual((resume['etat'], resume['manques'], resume['lignes_ok']),
                         ('a_commander', 1, 0))

    def test_mat1_ligne_en_route_n_est_pas_comptee_prete(self):
        """MAT-1 — ROUGE sans la correction : une ligne couverte par un bon
        ENVOYÉ, pas encore reçue, était comptée prête (« 1 / 1 »)."""
        inst = self._chantier(requis=8)
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-MAT1-{next(_seq)}',
            fournisseur=Fournisseur.objects.create(company=self.company, nom='Atlas'),
            statut=BonCommandeFournisseur.Statut.ENVOYE, chantier_origine=inst)
        bon.lignes.create(produit=self.produit, quantite=3, prix_achat_unitaire=1)
        resume = self._liste()[inst.pk]['materiel_resume']
        self.assertEqual((resume['etat'], resume['libelle'], resume['manques']),
                         ('en_route', '0 / 1', 0))

    def test_prestation_hors_du_compte_carte_et_materiel(self):
        """Parité — la seule ligne « sans stock » est une prestation. ROUGE
        sans la correction : la carte et l'écran Matériel disaient « à
        commander », 1 sur 2, pour une ligne « Installation » qui ne se
        commande pas. Trois façons de la reconnaître : rôle déclaré, catégorie
        de type service, nature gelée dans la nomenclature. Un chantier qui
        n'a que des prestations n'a aucun article à compter : « à renseigner »
        sur les deux écrans (ROUGE sans la correction : « complet », 0 / 0)."""""
        from apps.stock.models import Categorie
        cat = Categorie.objects.create(
            company=self.company, nom='Main-d’œuvre', type_equipement='service')
        par_role, par_categorie, par_nature = (Produit.objects.create(
            company=self.company, nom=nom, sku=f'SRV-{next(_seq)}', prix_vente=3000,
            quantite_stock=0, **champs) for nom, champs in (
                ('Forfait A', {'role_devis': 'installation'}),
                ('Forfait B', {'categorie': cat}), ('Forfait C', {})))
        chantiers = []
        for produit, nature in ((par_role, None), (par_categorie, None),
                                (par_nature, 'service')):
            inst = self._chantier(requis=1)
            inst.bom = inst.bom + [{'produit_id': produit.id, 'designation': produit.nom,
                                    'quantite': 1, 'nature': nature}]
            inst.save(update_fields=['bom'])
            chantiers.append(inst)
        seule = self._chantier(bom=False)
        seule.bom = [{'produit_id': par_role.id, 'designation': 'Forfait A', 'quantite': 1}]
        seule.save(update_fields=['bom'])
        cartes = self._liste()
        r = self.api.get(f'{BASE}materiel/')
        self.assertEqual(r.status_code, 200, r.data)
        ecran = {c['installation_id']: c for c in r.data['chantiers']}
        for inst in chantiers:
            with self.subTest(prestation=inst.bom[1]['designation']):
                resume = cartes[inst.pk]['materiel_resume']
                self.assertEqual((resume['etat'], resume['libelle'], resume['manques']),
                                 ('complet', '1 / 1', 0))
                self.assertIs(cartes[inst.pk]['materiel_manquant'], False)
                ligne = ecran[inst.pk]
                self.assertEqual((ligne['etat'], ligne['articles_ok'], ligne['articles_total']),
                                 ('complet', 1, 1))
        ligne = ecran[seule.pk]
        self.assertIsNone(cartes[seule.pk]['materiel_resume'])
        self.assertEqual((ligne['etat'], ligne['articles_total'], ligne['manque']),
                         ('sans_nomenclature', None, []))
        # T10-2 — la fiche dit la même chose : ni coche, ni « Aucun matériel à livrer ».
        r = self.api.get(f'{BASE}{seule.pk}/')
        self.assertEqual(r.status_code, 200, r.data)
        point = next(p for p in r.data['pret_a_poser']['points'] if p['cle'] == 'materiel')
        self.assertEqual((point['ok'], point['libelle'], point['valeur']),
                         (False, 'Liste du matériel', 'à renseigner'))

    def test_installation_et_transport_en_accessoires_hors_du_compte(self):
        """Riad Fassi (5 articles dont 3 en stock, plus l'installation) et Omar
        Tazi (8 articles en stock, plus l'installation et le transport), avec
        les fiches du jeu de démonstration : catégorie « Accessoires », stock
        999, aucun rôle déclaré. ROUGE sans la correction : 4 / 6 et 10 / 10,
        les prestations comptées comme des articles prêts."""
        from apps.stock.models import Categorie
        accessoires = Categorie.objects.create(
            company=self.company, nom='Accessoires', type_equipement='accessoire')

        def ligne(nom, stock):
            produit = Produit.objects.create(
                company=self.company, nom=nom, sku=f'DEMO-{next(_seq)}', prix_vente=500,
                quantite_stock=stock, categorie=accessoires)
            return {'produit_id': produit.id, 'designation': nom, 'quantite': 1,
                    'nature': 'materiel'}
        installation, transport = ligne('Installation', 999), ligne('Transport', 999)
        riad, omar = self._chantier(bom=False), self._chantier(bom=False)
        riad.bom = [ligne(f'Kit {i}', 5 if i < 3 else 0) for i in range(5)] + [installation]
        omar.bom = [ligne(f'Pièce {i}', 5) for i in range(8)] + [installation, transport]
        for inst in (riad, omar):
            inst.save(update_fields=['bom'])
        cartes = self._liste()
        r = self.api.get(f'{BASE}materiel/')
        self.assertEqual(r.status_code, 200, r.data)
        ecran = {c['installation_id']: c for c in r.data['chantiers']}
        for inst, prets, total in ((riad, 3, 5), (omar, 8, 8)):
            with self.subTest(total=total):
                resume = cartes[inst.pk]['materiel_resume']
                self.assertEqual((resume['lignes_ok'], resume['lignes_total']), (prets, total))
                self.assertEqual((ecran[inst.pk]['articles_ok'],
                                  ecran[inst.pk]['articles_total']), (prets, total))

    def test_nomenclature_vide_est_null_et_installe_est_pose(self):
        vide = self._chantier(bom=False)
        pose = self._chantier(statut=Installation.Statut.INSTALLE)
        lignes = self._liste()
        self.assertIsNone(lignes[vide.pk]['materiel_resume'])
        self.assertEqual(lignes[pose.pk]['materiel_resume']['etat'], 'pose')

    def test_reservation_anterieure_d_un_autre_chantier_cree_un_manque(self):
        premier = self._chantier(requis=4)
        second = self._chantier(requis=4)
        StockReservation.objects.create(
            company=self.company, installation=premier, produit=self.produit,
            quantite=4)
        lignes = self._liste()
        self.assertEqual(lignes[premier.pk]['materiel_resume']['etat'], 'complet')
        self.assertEqual(lignes[second.pk]['materiel_resume']['manques'], 1)

    def test_equipe_nom_et_initiale_ou_null(self):
        avec = self._chantier()
        sans = self._chantier()
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        Intervention.objects.create(
            company=self.company, installation=avec, type_intervention='pose',
            equipe_ref=equipe)
        lignes = self._liste()
        self.assertEqual(lignes[avec.pk]['equipe_nom'], 'Équipe Hamza')
        self.assertEqual(lignes[avec.pk]['equipe_initiale'], 'H')
        self.assertIsNone(lignes[sans.pk]['equipe_nom'])
        self.assertIsNone(lignes[sans.pk]['equipe_initiale'])

    def test_pose_par_a_puis_visite_par_b_nomme_a_carte_et_fiche(self):
        """ACHT1423 — une seule définition : la carte et l'entête de la fiche
        nomment l'équipe de POSE (A), pas celle de la visite plus récente (B)."""
        from apps.installations.entete_chantier import equipe_pose
        inst = self._chantier()
        a = Equipe.objects.create(company=self.company, nom='Équipe Alpha')
        b = Equipe.objects.create(company=self.company, nom='Équipe Beta')
        Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            equipe_ref=a, date_prevue=datetime.date(2026, 12, 10))
        Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='controle', equipe_ref=b,
            date_prevue=datetime.date(2026, 12, 20))
        ligne = self._liste()[inst.pk]
        self.assertEqual((ligne['equipe_nom'], ligne['equipe_initiale']),
                         ('Équipe Alpha', 'A'))
        inst = Installation.objects.prefetch_related(
            'interventions__equipe_ref').get(pk=inst.pk)
        self.assertEqual(equipe_pose(inst)['equipe_nom'], 'Équipe Alpha')

    def test_sortie_partielle_meme_manque_que_l_ecran_materiel(self):
        """ACHT1424 — le déjà sorti est retranché : la carte et l'écran
        Matériel (``approvisionnement_chantier``) disent le même manque."""
        from apps.installations.models import InstallationActivity
        from apps.installations.selectors import approvisionnement_chantier
        inst = self._chantier(requis=8)  # stock 5 : manque 3 sans sortie
        carte = self._liste()[inst.pk]['materiel_resume']
        self.assertEqual((carte['manques'], carte['libelle']), (1, '0 / 1'))
        InstallationActivity.objects.create(
            company=self.company, installation=inst,
            kind=InstallationActivity.Kind.MODIFICATION,
            field='reservation_soldee_vente', old_value='FAC-1',
            new_value=f'{self.produit.id}:4')
        carte = self._liste()[inst.pk]['materiel_resume']
        ecran = approvisionnement_chantier(inst)['lignes']
        self.assertEqual(ecran[0]['deja_sorti'], 4)
        self.assertEqual(carte['manques'],
                         sum(1 for li in ecran if li['manque'] > 0))
        self.assertEqual((carte['manques'], carte['etat'], carte['libelle']),
                         (0, 'complet', '1 / 1'))

    def test_initiale_sans_le_mot_equipe_et_nom_vide(self):
        from apps.installations.carte_chantier import initiale_equipe
        self.assertEqual(initiale_equipe('Équipe Hamza'), 'H')
        self.assertEqual(initiale_equipe('equipe  karim'), 'K')
        self.assertEqual(initiale_equipe('Youssef'), 'Y')
        self.assertEqual(initiale_equipe('Équipe Ben Ali'), 'B')
        self.assertEqual(initiale_equipe('Karim Équipe'), 'K')
        self.assertIsNone(initiale_equipe('Équipe'))
        for vide in ('', '   ', None):
            self.assertIsNone(initiale_equipe(vide))

    def test_autre_societe_jamais_servie(self):
        autre = _societe('acht1300-autre')
        etranger = self._chantier(company=autre)
        self.assertNotIn(etranger.pk, self._liste())

    def test_le_detail_ne_porte_pas_les_cles_de_la_liste(self):
        inst = self._chantier()
        r = self.api.get(f'{BASE}{inst.pk}/')
        self.assertEqual(r.status_code, 200)
        # Les deux clés communes ont la même valeur au détail et à la liste.
        from apps.installations.serializers import _CLES_DETAIL_ET_LISTE
        ligne = self._liste()[inst.pk]
        for cle in CLES:
            if cle in _CLES_DETAIL_ET_LISTE:
                self.assertEqual(r.data[cle], ligne[cle], cle)
            else:
                self.assertNotIn(cle, r.data)

    def test_requetes_constantes_quel_que_soit_le_nombre_de_chantiers(self):
        """Mutant : une requête de stock ou de réservation par ligne ⇒ échec."""
        tables = (Produit._meta.db_table, StockReservation._meta.db_table,
                  'stock_ligneboncommandefournisseur',
                  BonCommandeFournisseur._meta.db_table)

        def compter():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.api.get(BASE).status_code, 200)
            return len([q for q in ctx.captured_queries
                        if any(t in q['sql'] for t in tables)])

        for _ in range(3):
            self._chantier(requis=8)  # manques ⇒ état et action calculés
        avec_3 = compter()
        for _ in range(7):
            self._chantier(requis=8)
        self.assertEqual(avec_3, compter())

    def test_peut_modifier_faux_ssi_le_patch_de_ce_chantier_est_refuse(self):
        """Le Technicien responsable LIT les chantiers de son équipe et ne modifie
        que ceux qu'il porte. ROUGE sans la portée : vrai partout, puis un 404."""
        def compte(nom):
            role, _ = Role.objects.get_or_create(company=self.company, nom=nom, defaults={
                'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[nom])})
            return User.objects.create_user(
                username=f'liste-{next(_seq)}', password='x', company=self.company, role=role)
        chef = compte('Technicien responsable')
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Portée')
        equipe.membres.add(chef)
        sien, bureau = self._chantier(), self._chantier()
        Installation.objects.filter(pk=sien.pk).update(created_by=chef)
        Installation.objects.filter(pk=bureau.pk).update(created_by=self.user)
        Intervention.objects.create(
            company=self.company, installation=bureau, created_by=self.user, equipe_ref=equipe,
            type_intervention=Intervention.Type.POSE, date_prevue=datetime.date.today())
        for user, attendu in ((compte('Directeur'), {sien.pk: True, bureau.pk: True}),
                              (chef, {sien.pk: True, bureau.pk: False}), (compte('Technicien'), {})):
            self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
            servis = {pk: ligne['peut_modifier'] for pk, ligne in self._liste().items()}
            self.assertEqual(servis, attendu)
            for pk, peut in servis.items():
                # Un corps refusé (400) après les droits : rien n'est écrit.
                code = self.api.patch(f'{BASE}{pk}/', {'date_pose_prevue': 'x'}, format='json').status_code
                self.assertIs(peut, code not in (403, 404), (user.role.nom, pk, code))

    def test_cles_du_contrat_servies_ou_sous_leur_alias(self):
        inst = self._chantier()
        ligne = self._liste()[inst.pk]
        for exemple in ('exemple', 'exemple_equipe_a_choisir_sans_materiel',
                        'exemple_manque', 'exemple_en_retard', 'exemple_pompage'):
            for cle in CONTRAT[exemple]:
                self.assertIn(ALIAS.get(cle, cle), ligne, (exemple, cle))
        self.assertEqual(set(ligne['etat_carte']), set(CONTRAT['exemple']['etat_carte']))
        # Le chantier en manque est créé AVANT de relire la liste (l'indice
        # s'évaluait après l'appel : KeyError).
        manque = self._chantier(requis=8)
        self.assertEqual(set(self._liste()[manque.pk]['action']),
                         set(CONTRAT['exemple_manque']['action']))

    def test_etat_carte_et_action_depuis_les_faits(self):
        futur = datetime.date.today() + datetime.timedelta(days=30)
        passe = datetime.date.today() - datetime.timedelta(days=10)
        complet = self._chantier(requis=3)
        Installation.objects.filter(pk=complet.pk).update(date_pose_prevue=futur)
        manque = self._chantier(requis=8)
        retard = self._chantier(requis=3)
        Installation.objects.filter(pk=retard.pk).update(date_pose_prevue=passe)
        annule = self._chantier(requis=8)
        Installation.objects.filter(pk=annule.pk).update(annule=True)
        lignes = self._liste()
        # Rejeu R5 : sans devis, aucun acompte reçu ⇒ jamais « tout va bien ».
        self.assertEqual(lignes[complet.pk]['etat_carte']['niveau'], 'a_regler')
        self.assertTrue(lignes[complet.pk]['etat_carte']['libelle'].startswith('Pose prévue le '))
        self.assertTrue(lignes[complet.pk]['etat_carte']['libelle'].endswith(', acompte non reçu'))
        self.assertIsNone(lignes[complet.pk]['action'])
        self.assertEqual(lignes[manque.pk]['etat_carte'],
                         {'niveau': 'a_regler', 'libelle': 'Acompte attendu, 1 article manque'})
        self.assertEqual(lignes[manque.pk]['action'],
                         {'libelle': 'Matériel à commander', 'geste': 'commander_manques'})
        self.assertEqual(lignes[retard.pk]['etat_carte']['niveau'], 'a_regler')
        self.assertTrue(lignes[retard.pk]['etat_carte']['libelle'].startswith('En retard de '))
        if annule.pk in lignes:
            self.assertIsNone(lignes[annule.pk]['etat_carte'])
            self.assertIsNone(lignes[annule.pk]['action'])

    def test_acht1949_la_liste_sert_le_cv_de_la_pompe_d_un_pompage(self):
        from apps.installations.tests_prochaine_action import _chantier
        inst, devis, _client = _chantier(self.company, self.user)
        devis.etude_params = {**(devis.etude_params or {}), 'pompe_cv': 7.5}
        devis.save(update_fields=['etude_params'])
        for genre, attendu in (('agricole', 7.5), ('residentiel', None)):
            Installation.objects.filter(pk=inst.pk).update(type_installation=genre)
            self.assertEqual(self._liste()[inst.pk]['pompe_cv'], attendu, genre)

    def test_livraison_prevue_du_bcf_envoye_seulement(self):
        inst = self._chantier()
        self.assertIsNone(self._liste()[inst.pk]['livraison_prevue'])
        fournisseur = Fournisseur.objects.create(company=self.company, nom='F 1300')
        for statut, jour in ((BonCommandeFournisseur.Statut.ENVOYE, 22),
                             (BonCommandeFournisseur.Statut.ENVOYE, 28),
                             (BonCommandeFournisseur.Statut.BROUILLON, 20)):
            BonCommandeFournisseur.objects.create(
                company=self.company, fournisseur=fournisseur, statut=statut,
                reference=f'BCF-1300-{next(_seq)}', chantier_origine=inst,
                date_livraison_prevue=datetime.date(2026, 12, jour))
        self.assertEqual(self._liste()[inst.pk]['livraison_prevue'], '2026-12-22')

    def test_retard_en_cours_dit_le_jour_de_reprise(self):
        """C5-4 (Hôtel Al Kasbah) — pose en cours, fin prévue dépassée de 2
        jours, journée planifiée à J+3 : la carte et la fiche disent la
        reprise. Aucune reprise dite sans journée à venir, ni quand une pose
        est prévue aujourd'hui même, ni pour une pose annulée."""
        from apps.installations.entete_chantier import _jour
        from apps.installations.models import Intervention
        from core.dates import aujourd_hui_local
        jour = aujourd_hui_local()

        def cree(*decalages, annulee=None):
            inst = self._chantier()
            Installation.objects.filter(pk=inst.pk).update(
                statut=Installation.Statut.EN_COURS,
                date_pose_prevue=jour - datetime.timedelta(days=4),
                date_pose_fin_prevue=jour - datetime.timedelta(days=2))
            for n in decalages:
                Intervention.objects.create(
                    company=self.company, installation=inst, type_intervention='pose',
                    date_prevue=jour + datetime.timedelta(days=n), annulee=n == annulee)
            return inst
        reprise = f'En retard de 2 jours, reprise le {_jour(jour + datetime.timedelta(days=3))}'
        for nom, inst, attendu in (
                ('à venir', cree(-4, -3, 3), reprise),
                ('rien à venir', cree(-4, -3), 'En retard de 2 jours'),
                ('pose du jour', cree(-4, 0, 3), 'En retard de 2 jours'),
                ('annulée', cree(-4, -3, 3, annulee=3), 'En retard de 2 jours')):
            with self.subTest(cas=nom):
                etat = {'niveau': 'a_regler', 'libelle': attendu}
                self.assertEqual(self._liste()[inst.pk]['etat_carte'], etat)
                self.assertEqual(self.api.get(f'{BASE}{inst.pk}/').data['etat_fiche'], etat)

    def test_carte_lit_acompte_et_equipe_de_la_pose_comme_la_fiche(self):
        """Rejeu R5 (Omar Tazi) — chantier signé posé au planning par un
        technicien, acompte non reçu : la carte ne dit plus « tout va bien »
        mais « acompte non reçu », comme la fiche ; l'équipe de la carte est
        celle de la pose (son technicien) ; acompte reçu : la date reste à
        confirmer avec le client, puis « tout va bien » une fois confirmée.
        Une ``date_pose_prevue`` restée après la pose (ancien J+7) n'est pas un
        « jour 2 sur 2 » introuvable."""
        from apps.installations.entete_chantier import _jour
        from apps.installations.selectors_lot import jours_de_pose_par_chantier
        from apps.installations.tests_prochaine_action import (
            _acompte_paye, _chantier, _pose_avec_technicien)
        inst, devis, client = _chantier(self.company, self.user)
        demain = datetime.date.today() + datetime.timedelta(days=1)
        pose = _pose_avec_technicien(self.company, inst, demain)
        Installation.objects.filter(pk=inst.pk).update(
            statut=Installation.Statut.SIGNE, date_pose_prevue=demain + datetime.timedelta(days=7))
        ligne = self._liste()[inst.pk]
        self.assertEqual(ligne['etat_carte'], {'niveau': 'a_regler',
                                               'libelle': f'Pose prévue le {_jour(demain)}, acompte non reçu'})
        self.assertEqual((ligne['equipe_nom'], ligne['equipe_initiale']), ('Karim Poseur', 'K'))
        fiche = self.api.get(f'{BASE}{inst.pk}/').data['pret_a_poser']
        self.assertFalse(next(p for p in fiche['points'] if p['cle'] == 'acompte')['ok'])
        self.assertEqual(jours_de_pose_par_chantier(self.company, [inst.pk])[inst.pk],
                         ([pose.date_prevue], None))
        _acompte_paye(self.company, devis, client)
        self.assertEqual(self._liste()[inst.pk]['etat_carte'], {
            'niveau': 'a_surveiller',
            'libelle': f'Pose prévue le {_jour(demain)}, à confirmer avec le client'})
        self._confirmer(inst, demain)
        self.assertEqual(self._liste()[inst.pk]['etat_carte']['niveau'], 'tout_va_bien')

    def _confirmer(self, inst, jour):
        from apps.installations.confirmation_pose import enregistrer_reponse
        from apps.installations.models import ReponseDatePose
        enregistrer_reponse(inst, jour, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)


class PhraseDEtatUtileTests(TestCase):
    """ACHT1512 — la carte dit l'étape utile, jamais le nom de sa colonne."""
    setUp = CarteChantierTests.setUp
    _chantier = CarteChantierTests._chantier
    _liste = CarteChantierTests._liste
    _confirmer = CarteChantierTests._confirmer

    def _pret(self, jour):
        """Pose datée, équipe, acompte, matériel complet, dossier en règle ;
        date de pose non confirmée par le client."""
        from apps.installations.tests_prochaine_action import (
            _acompte_paye, _chantier, _pose_avec_technicien)
        inst, devis, client = _chantier(self.company, self.user)
        _acompte_paye(self.company, devis, client)
        _pose_avec_technicien(self.company, inst, jour)
        Installation.objects.filter(pk=inst.pk).update(
            date_pose_prevue=jour, bom=[{'produit_id': self.produit.id, 'quantite': 1}])
        inst.refresh_from_db()
        return inst

    def test_pose_non_confirmee_jamais_tout_va_bien_et_meme_cle_que_la_fiche(self):
        """ACHT1902 — échoue sans la correction : la carte disait « Pose prévue
        le X », « tout va bien », clé « poser », quand la fiche du même
        chantier demandait de confirmer la pose."""
        from apps.installations.carte_chantier import (
            etape_utile, faits_des_chantiers, resumes_materiel)
        from apps.installations.date_de_pose import poses_retenues
        from apps.installations.entete_chantier import _jour
        aujourd_hui = timezone.localdate()
        demain = aujourd_hui + datetime.timedelta(days=1)
        inst = self._pret(demain)

        def verifier(cle, niveau, phrase):
            self.assertEqual(self._liste()[inst.pk]['etat_carte'],
                             {'niveau': niveau, 'libelle': phrase})
            faits = faits_des_chantiers(
                [inst], resumes_materiel([inst]), poses_retenues([inst], aujourd_hui),
                aujourd_hui)[inst.pk]
            self.assertEqual(faits['etat_materiel'], 'complet')
            self.assertEqual(etape_utile(inst, faits), (cle, niveau, phrase))
            fiche = self.api.get(f'{BASE}{inst.pk}/').data['prochaine_action']
            self.assertEqual(fiche['cle'], cle)
            # Matériel encore en route : la confirmation reste dite, et lui aussi.
            return etape_utile(inst, {**faits, 'etat_materiel': 'en_route'})
        pose = f'Pose prévue le {_jour(demain)}'
        attente = f'{pose}, à confirmer avec le client'
        self.assertEqual(
            verifier('confirmer_pose', 'a_surveiller', attente),
            ('confirmer_pose', 'a_surveiller', f'{attente}, matériel en route'))
        self._confirmer(inst, demain)
        self.assertEqual(verifier('poser', 'tout_va_bien', pose),
                         ('poser', 'a_surveiller', 'Matériel en route'))

    def test_prestations_a_zero_quatre_lecteurs_disent_complet(self):
        """Tout le matériel est en stock, deux prestations sont à 0 : l'une
        rangée dans une catégorie MATÉRIELLE avec son rôle déclaré, l'autre
        reconnue à son seul nom. ROUGE sans la correction : le besoin les
        comptait, « 2 articles en manque » et pose bloquée, quand la fiche
        disait prêt."""
        from apps.installations.selectors import approvisionnement_chantier
        from apps.installations.services import _gate_check_materiel
        from apps.stock.models import Categorie
        from apps.stock.services import compute_besoin_materiel
        inst = self._pret(timezone.localdate() + datetime.timedelta(days=1))
        accessoires = Categorie.objects.create(
            company=self.company, nom='Accessoires', type_equipement='accessoire')
        par_role, par_nom = (Produit.objects.create(
            company=self.company, nom=nom, sku=f'PRS-{next(_seq)}', prix_vente=500,
            quantite_stock=0, **champs) for nom, champs in (
                ('Forfait chantier', {'categorie': accessoires,
                                      'role_devis': 'installation'}),
                ('Transport', {})))
        inst.bom = inst.bom + [{'produit_id': p.id, 'designation': p.nom, 'quantite': 1}
                               for p in (par_role, par_nom)]
        inst.save(update_fields=['bom'])
        self.assertEqual([b['produit_id'] for b in compute_besoin_materiel(inst)],
                         [self.produit.id])
        resume = approvisionnement_chantier(inst)['resume']
        self.assertEqual((resume['nb_lignes'], resume['nb_manques']), (1, 0))
        self.assertIsNone(_gate_check_materiel(inst))
        fiche = self.api.get(f'{BASE}{inst.pk}/').data['prochaine_action']
        self.assertEqual(fiche['cle'], 'confirmer_pose')  # pas « Commander le matériel »
        carte = self._liste()[inst.pk]['materiel_resume']
        self.assertEqual((carte['etat'], carte['libelle'], carte['manques']),
                         ('complet', '1 / 1', 0))
        r = self.api.get(f'{BASE}materiel/')
        self.assertEqual(r.status_code, 200, r.data)
        ligne = next(c for c in r.data['chantiers'] if c['installation_id'] == inst.pk)
        self.assertEqual((ligne['etat'], ligne['articles_ok'], ligne['articles_total'],
                          ligne['manque']), ('complet', 1, 1, []))
        self.assertEqual(r.data['a_commander'], [])

    def test_premier_jour_de_pose_passe_jamais_tout_va_bien(self):
        """ROUGE sans la correction : pose prévue hier, fin prévue dans trois
        jours, chantier toujours « Planifié » ⇒ carte verte « Pose prévue le
        X ». Une fin dépassée reste dite d'abord : « En retard »."""
        from apps.installations.entete_chantier import _jour
        jour = timezone.localdate()
        hier = jour - datetime.timedelta(days=1)
        inst = self._pret(hier)

        def carte(fin):
            Installation.objects.filter(pk=inst.pk).update(date_pose_fin_prevue=fin)
            return self._liste()[inst.pk]['etat_carte']
        a_venir = jour + datetime.timedelta(days=3)
        self.assertEqual(carte(a_venir), {
            'niveau': 'a_surveiller',
            'libelle': f'Pose prévue le {_jour(hier)}, pas commencée'})
        # L'équipe a clos sa journée : dire « pas commencée » serait faux.
        Intervention.objects.filter(installation=inst).update(
            statut=Intervention.Statut.TERMINEE)
        self.assertEqual(carte(a_venir), {
            'niveau': 'a_surveiller',
            'libelle': f'Pose prévue le {_jour(hier)}, commencée, étape à passer en cours'})
        retard = carte(hier)
        self.assertEqual(retard['niveau'], 'a_regler')
        self.assertTrue(retard['libelle'].startswith('En retard de 1 jour'), retard)

    def test_confirmations_lues_en_lot(self):
        """ACHT1902 — mutant : une confirmation (réponse ou poses) lue par
        carte ⇒ le nombre de requêtes grandit ⇒ échec."""
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.models import ReponseDatePose
        demain = timezone.localdate() + datetime.timedelta(days=1)
        reponses, poses = (f'FROM "{m._meta.db_table}"' for m in (ReponseDatePose, Intervention))
        pks = []

        def compter(nombre):
            pks.extend(self._pret(demain).pk for _ in range(nombre))
            page = list(Installation.objects.filter(pk__in=pks).select_related('devis'))
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(len(cartes_de_la_page(page)), len(pks))
            return tuple(sum(1 for q in ctx.captured_queries if table in q['sql'])
                         for table in (reponses, poses))
        avec_2 = compter(2)
        self.assertEqual(avec_2[0], 1)
        self.assertEqual(avec_2, compter(4))

    def test_installe_meme_phrase_carte_aujourdhui_et_geste_de_la_fiche(self):
        """Les trois lecteurs : la carte, la ligne « À régler » d'Aujourd'hui
        (même phrase, une source) et la prochaine action de la fiche (même
        geste)."""
        inst = self._chantier(statut=Installation.Statut.INSTALLE)
        Installation.objects.filter(pk=inst.pk).update(
            date_pose_reelle=datetime.date.today() - datetime.timedelta(days=9))
        phrase = 'Installé depuis 9 jours, réception pas encore faite'
        self.assertEqual(self._liste()[inst.pk]['etat_carte'],
                         {'niveau': 'a_surveiller', 'libelle': phrase})
        auj = self.api.get(f'{BASE}aujourdhui/').data['a_regler']
        ligne = next(a for a in auj if a['genre'] == 'reception')
        self.assertEqual(ligne['detail'], f'{phrase}.')
        fiche = self.api.get(f'{BASE}{inst.pk}/').data['prochaine_action']
        self.assertEqual(fiche['cle'], 'fixer_reception')

    def _trois_lectures(self, pk, genre):
        """``(carte de la liste, fiche, ligne d'Aujourd'hui)``. La fiche lit le
        chantier RELU en base, jamais l'objet gardé en mémoire par le test."""
        from apps.installations.carte_chantier import etat_de_la_fiche
        carte = self._liste()[pk]['etat_carte']
        fiche = etat_de_la_fiche(Installation.objects.get(pk=pk), self.user)
        lignes = [a for a in self.api.get(f'{BASE}aujourdhui/').data['a_regler']
                  if a['genre'] == genre and a['installation_id'] == pk]
        self.assertEqual(len(lignes), 1)
        return carte, fiche, lignes[0]

    def test_manque_meme_phrase_carte_fiche_et_aujourdhui(self):
        """ACHT1512 — un manque de matériel : mêmes mots sur la carte, la fiche
        et la ligne d'Aujourd'hui. Échoue sans la correction : la ligne avait
        son propre texte, « 1 article manque. », quand la carte disait « 1
        article manque pour la pose du X », « Acompte reçu, matériel à
        commander » ou « Pose en cours, 1 article manque »."""
        from apps.installations.carte_chantier import phrase_finie
        from apps.installations.entete_chantier import _jour
        from apps.installations.tests_prochaine_action import _acompte_paye, _chantier
        inst, devis, client = _chantier(self.company, self.user)
        _acompte_paye(self.company, devis, client)
        jour = timezone.localdate() + datetime.timedelta(days=20)
        S = Installation.Statut
        for statut, date, phrase in (
                (S.PLANIFIE, jour, f'1 article manque pour la pose du {_jour(jour)}'),
                (S.PLANIFIE, None, 'Acompte reçu, matériel à commander'),
                (S.EN_COURS, None, 'Pose en cours, 1 article manque')):
            with self.subTest(phrase=phrase):
                Installation.objects.filter(pk=inst.pk).update(
                    statut=statut, date_pose_prevue=date,
                    bom=[{'produit_id': self.produit.id, 'quantite': 8}])
                carte, fiche, ligne = self._trois_lectures(inst.pk, 'manque')
                self.assertEqual(carte, {'niveau': 'a_regler', 'libelle': phrase})
                self.assertEqual(fiche, carte)
                self.assertEqual(ligne['detail'], phrase_finie(carte['libelle']))

    def test_manque_garde_son_fait_quand_la_carte_dit_un_retard(self):
        """ACHT1512 — la carte dit le plus urgent (le retard) ; la ligne du
        manque garde son fait, avec les mots de la carte. Échoue sans la
        correction : elle disait « 1 article manque. », sans la pose."""
        from apps.installations.carte_chantier import phrase_finie
        from apps.installations.entete_chantier import _jour
        from apps.installations.tests_prochaine_action import _acompte_paye, _chantier
        inst, devis, client = _chantier(self.company, self.user)
        _acompte_paye(self.company, devis, client)
        jour = timezone.localdate() - datetime.timedelta(days=4)
        Installation.objects.filter(pk=inst.pk).update(
            date_pose_prevue=jour, bom=[{'produit_id': self.produit.id, 'quantite': 8}])
        carte, fiche, ligne = self._trois_lectures(inst.pk, 'manque')
        self.assertEqual(carte, {'niveau': 'a_regler', 'libelle': 'En retard de 4 jours'})
        self.assertEqual(fiche, carte)
        self.assertEqual(ligne['detail'],
                         phrase_finie(f'1 article manque pour la pose du {_jour(jour)}'))

    def test_tranche_due_meme_phrase_carte_fiche_et_aujourdhui(self):
        """ACHT1512 — une tranche due : ``etat`` de la ligne d'Aujourd'hui =
        l'état de la carte et de la fiche, sans montant. Échoue sans la
        correction : la ligne n'avait pas d'``etat``, seulement son propre
        texte (« À encaisser : Acompte (…). »)."""
        inst, _devis, _client = self._receptionne()
        S = Installation.Statut
        for statut, phrase in ((S.RECEPTIONNE, 'Acompte à encaisser'),
                               (S.PLANIFIE, 'Acompte attendu')):
            with self.subTest(phrase=phrase):
                Installation.objects.filter(pk=inst.pk).update(
                    statut=statut, date_pose_prevue=None)
                carte, fiche, ligne = self._trois_lectures(inst.pk, 'a_encaisser')
                self.assertEqual(carte, {'niveau': 'a_surveiller', 'libelle': phrase})
                self.assertEqual(fiche, carte)
                self.assertEqual(ligne['etat'], carte)

    def test_signe_sans_date_dit_l_acompte_pas_la_colonne(self):
        inst = self._chantier(requis=3, statut=Installation.Statut.SIGNE)
        etat = self._liste()[inst.pk]['etat_carte']
        self.assertEqual(etat, {'niveau': 'a_surveiller', 'libelle': 'Acompte attendu'})
        fiche = self.api.get(f'{BASE}{inst.pk}/').data['prochaine_action']
        self.assertEqual(fiche['cle'], 'demander_acompte')

    def test_acompte_recu_matiere_a_commander_ou_date_a_fixer(self):
        from apps.installations.carte_chantier import etat_et_action
        manque = self._chantier(requis=8, statut=Installation.Statut.SIGNE)
        complet = self._chantier(requis=3, statut=Installation.Statut.SIGNE)
        faits = {'jour': datetime.date.today(), 'acompte': True, 'manques': 0,
                 'etat_materiel': 'complet', 'dossier_ok': True, 'dossier_detail': None,
                 'date': None, 'equipe': None}
        etat, action = etat_et_action(
            manque, None, {**faits, 'manques': 1, 'etat_materiel': 'a_commander'})
        self.assertEqual(etat, {'niveau': 'a_regler',
                                'libelle': 'Acompte reçu, matériel à commander'})
        self.assertEqual(action['geste'], 'commander_manques')
        etat, _action = etat_et_action(complet, None, faits)
        self.assertEqual(etat, {'niveau': 'a_surveiller',
                                'libelle': 'Acompte reçu, matériel complet : date de pose à fixer'})

    def test_m4_un_seul_point_final(self):
        """M4 — « … pour la pose du 28 déc.. ». Échoue sans la correction :
        chaque lecteur ajoutait un point après un mois abrégé. Toutes les
        lignes d'« À régler » et la fiche passent par ``phrase_finie`` ; le
        mois est figé à décembre, abrégé avec son point."""
        from apps.installations import carte_chantier as cc
        self.assertEqual(cc.phrase_finie('Pose du 28 déc.'), 'Pose du 28 déc.')
        self.assertEqual(cc.phrase_finie('Pose à dater'), 'Pose à dater.')
        jour = timezone.localdate() + datetime.timedelta(days=20)
        inst = self._chantier(requis=8)
        Installation.objects.filter(pk=inst.pk).update(date_pose_prevue=jour)
        phrase = '1 article manque pour la pose du 28 déc.'
        with mock.patch('apps.installations.synthese_chantiers.phrase_du_fait',
                        return_value=('a_regler', phrase)):
            _carte, _fiche, ligne = self._trois_lectures(inst.pk, 'manque')
        self.assertEqual(ligne['detail'], phrase)

    def test_s1_mise_en_service_datee_meme_phrase_et_meme_geste_partout(self):
        """S1, N9 — installé, mise en service datée : la carte et la fiche la
        disent, geste « ouvrir le planning », et rien n'est « à régler ».
        Échoue sans la correction : Aujourd'hui gardait une ligne « Fixer la
        réception » quand la carte disait « tout va bien ». Sans mise en
        service, la réception est dite partout, même phrase, même geste."""
        from apps.installations.carte_chantier import etat_de_la_fiche, phrase_finie
        from apps.installations.prochaine_action import preparation_chantier
        aujourd_hui = timezone.localdate()
        inst = self._chantier(statut=Installation.Statut.INSTALLE)
        Installation.objects.filter(pk=inst.pk).update(
            date_pose_reelle=aujourd_hui - datetime.timedelta(days=9))
        mes = Intervention.objects.create(
            company=self.company, installation=inst, date_prevue=aujourd_hui,
            type_intervention='mise_en_service')

        def geste_de_la_fiche():
            return preparation_chantier(
                Installation.objects.get(pk=inst.pk), self.user)['prochaine_action']['geste']
        for date in (aujourd_hui, aujourd_hui + datetime.timedelta(days=3)):
            with self.subTest(date=date):
                Intervention.objects.filter(pk=mes.pk).update(date_prevue=date)
                carte = self._liste()[inst.pk]['etat_carte']
                self.assertEqual(carte, etat_de_la_fiche(
                    Installation.objects.get(pk=inst.pk), self.user))
                self.assertEqual(carte['niveau'], 'tout_va_bien')
                self.assertTrue(carte['libelle'].startswith('Mise en service'), carte)
                self.assertEqual(geste_de_la_fiche(), 'ouvrir_planning')
                self.assertNotIn(('reception', inst.pk), [
                    (a['genre'], a['installation_id'])
                    for a in self.api.get(f'{BASE}aujourdhui/').data['a_regler']])
        Intervention.objects.filter(pk=mes.pk).update(annulee=True)
        carte, fiche, ligne = self._trois_lectures(inst.pk, 'reception')
        self.assertEqual(fiche, carte)
        self.assertEqual(carte['niveau'], 'a_surveiller')
        self.assertEqual(ligne['detail'], phrase_finie(carte['libelle']))
        self.assertEqual((geste_de_la_fiche(), ligne['geste']),
                         ('fixer_reception', 'fixer_reception'))

    def test_s3_date_de_pose_de_la_carte_est_celle_de_la_fiche(self):
        """S3 — pose de trois jours commencée avant-hier. Échoue sans la
        correction : la carte servait ``date_pose`` = aujourd'hui (la journée du
        jour) et la fiche ``date_debut`` = avant-hier. La journée du jour reste
        dite dans la phrase."""
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.entete_chantier import equipe_pose
        aujourd_hui = timezone.localdate()
        debut = aujourd_hui - datetime.timedelta(days=2)
        commencee, a_venir = (self._chantier(statut=statut, bom=False) for statut in (
            Installation.Statut.EN_COURS, Installation.Statut.PLANIFIE))
        Installation.objects.filter(pk=commencee.pk).update(
            date_pose_prevue=debut, duree_pose_jours=3)
        for n in range(3):
            Intervention.objects.create(
                company=self.company, installation=commencee, type_intervention='pose',
                date_prevue=debut + datetime.timedelta(days=n),
                arrivee_site_le=timezone.now() - datetime.timedelta(days=2 - n) if n < 2 else None,
                statut='terminee' if n < 2 else 'a_preparer')
        Installation.objects.filter(pk=a_venir.pk).update(
            date_pose_prevue=aujourd_hui + datetime.timedelta(days=5))
        page = list(Installation.objects.filter(pk__in=[commencee.pk, a_venir.pk]))
        cartes = cartes_de_la_page(page, self.user)
        for inst in page:
            servie = cartes[inst.pk]['date_pose']
            self.assertEqual(getattr(servie, 'isoformat', lambda: servie)(),
                             equipe_pose(inst)['date_debut'])
        self.assertEqual(str(cartes[commencee.pk]['date_pose']), debut.isoformat())
        self.assertEqual(cartes[commencee.pk]['etat_carte']['libelle'], 'Pose jour 3 sur 3')

    def test_date_de_pose_en_cours_est_le_debut_reel_pas_la_date_prevue(self):
        """Prévue J-5 sur trois jours, seule J-4 est faite : la carte de la
        liste et la fiche (en-tête et frise) disent J-4 (la page du client :
        ``tests_suivi_client``). Sans la correction : J-5, la date prévue."""
        jour = timezone.localdate()
        prevus = [jour - datetime.timedelta(days=n) for n in (5, 4, 3)]
        inst = self._chantier(statut=Installation.Statut.EN_COURS, bom=False)
        Installation.objects.filter(pk=inst.pk).update(
            date_pose_prevue=prevus[0], duree_pose_jours=3)
        for d in prevus:
            faite = d == prevus[1]
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=d,
                arrivee_site_le=timezone.now() - datetime.timedelta(days=4) if faite else None,
                statut='terminee' if faite else 'a_preparer')
        debut = prevus[1].isoformat()
        self.assertEqual(self._liste()[inst.pk]['date_pose'], debut)
        fiche = self.api.get(f'{BASE}{inst.pk}/').data
        self.assertEqual((fiche['date_pose'], fiche['equipe_pose']['date_debut']), (debut, debut))
        self.assertIs(fiche['equipe_pose']['commencee'], True)
        self.assertEqual(
            next(e['date'] for e in fiche['frise'] if e['cle'] == 'en_cours'), debut)

    def test_debuts_reels_de_pose_en_deux_requetes(self):
        """Lecture en lot : poses puis dates saisies, quel que soit le nombre de
        chantiers. Mutant : une lecture par chantier ⇒ plus de deux."""
        from apps.installations.selectors_lot import debuts_reels_de_pose
        hier = timezone.localdate() - datetime.timedelta(days=1)
        pks = [self._chantier(statut=Installation.Statut.EN_COURS, bom=False).pk
               for _ in range(4)]
        Intervention.objects.create(
            company=self.company, installation_id=pks[0], type_intervention='pose',
            date_prevue=hier, statut='sur_site',
            arrivee_site_le=timezone.now() - datetime.timedelta(days=1))
        with self.assertNumQueries(2):
            self.assertEqual(debuts_reels_de_pose(self.company.pk, pks), {pks[0]: hier})

    def _receptionne(self):
        """Chantier réceptionné dont le devis vaut 1 200 TTC."""
        from apps.installations.tests_prochaine_action import _receptionne_vendu
        return _receptionne_vendu(self.company, self.user)

    def test_receptionne_avec_reste_a_encaisser_ne_dit_pas_tout_va_bien(self):
        from apps.installations.models import Reserve
        du, _devis, _client = self._receptionne()  # rien n'est facturé
        reserve = self._chantier(statut=Installation.Statut.RECEPTIONNE)
        rien = self._chantier(statut=Installation.Statut.RECEPTIONNE)
        Reserve.objects.create(company=self.company, installation=reserve,
                               origine='reception', description='Goulotte à reprendre')
        lignes = self._liste()
        # La tranche due est nommée : l'acompte d'un devis accepté.
        # Lue dans la liste SERVIE (chantier relu en base), comme les deux autres.
        self.assertEqual(lignes[du.pk]['etat_carte'],
                         {'niveau': 'a_surveiller', 'libelle': 'Acompte à encaisser'})
        self.assertEqual(lignes[reserve.pk]['etat_carte'],
                         {'niveau': 'a_surveiller', 'libelle': '1 réserve ouverte'})
        self.assertEqual(lignes[rien.pk]['etat_carte'],
                         {'niveau': 'tout_va_bien', 'libelle': 'Réceptionné, chantier à clôturer'})

    def test_receptionne_facture_impaye_dit_solde_a_encaisser(self):
        """ACHT1512 — tout est facturé, rien n'est payé. Échoue sans la
        correction : la carte ne lisait que ce qui reste à FACTURER, donc
        disait « Réceptionné, chantier à clôturer ». Payé : elle le dit."""
        from apps.installations.tests_prochaine_action import _facture_tout, _payer
        inst, devis, client = self._receptionne()
        facture = _facture_tout(self.company, devis, client)
        self.assertEqual(self._liste()[inst.pk]['etat_carte'],
                         {'niveau': 'a_surveiller', 'libelle': 'Solde à encaisser'})
        _payer(self.company, facture)
        self.assertEqual(self._liste()[inst.pk]['etat_carte'],
                         {'niveau': 'tout_va_bien', 'libelle': 'Réceptionné, chantier à clôturer'})

    def test_reserve_retiree_ne_compte_plus(self):
        """ACHT1528 — une réserve retirée garde le statut « ouverte ». Échoue
        sans la correction : la carte disait encore « 1 réserve ouverte »."""
        from apps.installations.models import Reserve
        inst = self._chantier(statut=Installation.Statut.RECEPTIONNE)
        reserve = Reserve.objects.create(
            company=self.company, installation=inst, origine='reception',
            description='Saisie par erreur')
        self.assertEqual(self._liste()[inst.pk]['etat_carte']['libelle'], '1 réserve ouverte')
        Reserve.objects.filter(pk=reserve.pk).update(retiree_le=timezone.now())
        self.assertEqual(self._liste()[inst.pk]['etat_carte'],
                         {'niveau': 'tout_va_bien', 'libelle': 'Réceptionné, chantier à clôturer'})
        fiche = self.api.get(f'{BASE}{inst.pk}/').data['prochaine_action']
        self.assertEqual(fiche['libelle'], 'Clôturer le chantier')

    def test_dossier_en_lot_meme_verdict_que_la_lecture_par_chantier(self):
        """ACHT1512 — ``dossiers_en_lot`` double en lot la règle de
        ``compute_chantier_readiness`` : ce test échoue si l'une change sans
        l'autre (verdict ou mots)."""
        from django.apps import apps as django_apps

        from apps.installations.carte_chantier import dossiers_en_lot
        from apps.installations.services import compute_chantier_readiness
        from apps.installations.tests_prochaine_action import _chantier
        Dossier = django_apps.get_model('ventes', 'RegulatoryDossier')
        Regime = Installation.Regime8221
        regime = next(r for r in Regime if r != Regime.NON_CONCERNE)
        pks = [_chantier(self.company, self.user)[0].pk]
        for autre, saisie in [(r, s) for r in (regime, Regime.NON_CONCERNE)
                              for s in Installation.DossierStatut]:
            inst = _chantier(self.company, self.user)[0]
            Installation.objects.filter(pk=inst.pk).update(
                regime_8221=autre, dossier_statut=saisie)
            pks.append(inst.pk)
        dit = _chantier(self.company, self.user)[0]  # T7-4 : dit « non concerné »
        Installation.objects.filter(pk=dit.pk).update(
            regime_8221='non_concerne', dossier_statut='non_concerne',
            custom_data={'dossier_non_concerne': True})
        pks.append(dit.pk)
        for statut in Dossier.Statut:
            inst, devis, _client = _chantier(self.company, self.user)
            Dossier.objects.create(company=self.company, devis=devis, statut=statut)
            Installation.objects.filter(pk=inst.pk).update(regime_8221=regime)
            pks.append(inst.pk)
        chantiers = list(Installation.objects.filter(pk__in=pks))
        with self.assertNumQueries(1):
            lot = dossiers_en_lot(chantiers)
        for c in chantiers:
            check = next(k for k in compute_chantier_readiness(c)['checks']
                         if k['cle'] == 'dossier')
            self.assertEqual(lot[c.pk], (check['statut'] == 'ok', check['detail']), c.pk)
        self.assertEqual(lot[dit.pk], (True, 'Non concerné'))

    def test_argent_reserves_et_dossiers_lus_en_lot(self):
        """ACHT1512 — mutant : une facture, une réserve ou un dossier lu par
        carte ⇒ le nombre de requêtes grandit ⇒ échec."""
        from django.apps import apps as django_apps

        from apps.installations.models import Reserve
        from apps.installations.tests_prochaine_action import _chantier, _facture_tout
        regime = next(r for r in Installation.Regime8221
                      if r != Installation.Regime8221.NON_CONCERNE)
        tables = [f'FROM "{m._meta.db_table}"' for m in (
            Reserve, django_apps.get_model('ventes', 'RegulatoryDossier'),
            django_apps.get_model('facturation', 'Facture'),
            django_apps.get_model('facturation', 'Paiement'))]

        def ajouter():
            inst, devis, client = self._receptionne()
            _facture_tout(self.company, devis, client)
            Reserve.objects.create(company=self.company, installation=inst,
                                   origine='reception', description='À reprendre')
            avant = _chantier(self.company, self.user)[0]
            Installation.objects.filter(pk=avant.pk).update(regime_8221=regime)

        def compter():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.api.get(BASE).status_code, 200)
            return len([q for q in ctx.captured_queries
                        if any(t in q['sql'] for t in tables)])

        for _ in range(2):
            ajouter()
        avec_2 = compter()
        self.assertGreater(avec_2, 0)
        for _ in range(4):
            ajouter()
        self.assertEqual(avec_2, compter())

    def test_fiche_lit_l_etat_de_la_carte_jamais_a_l_heure_si_a_regler(self):
        """Omar Tazi — pose datée sans acompte : pas en retard, mais « à
        régler » sur la carte ; la fiche ne lisait que ``retard`` et disait
        « À l'heure ». Échoue sans ``etat_de_la_fiche``, la source commune."""
        from apps.installations.carte_chantier import etat_de_la_fiche
        bientot = timezone.localdate() + datetime.timedelta(days=5)
        en_retard = timezone.localdate() - datetime.timedelta(days=2)
        a_regler, tardif = self._chantier(), self._chantier()
        Installation.objects.filter(pk=a_regler.pk).update(date_pose_prevue=bientot)
        Installation.objects.filter(pk=tardif.pk).update(date_pose_prevue=en_retard)
        lignes = self._liste()
        self.assertFalse(lignes[a_regler.pk]['retard']['en_retard'])
        self.assertEqual(lignes[a_regler.pk]['etat_carte']['niveau'], 'a_regler')
        self.assertTrue(lignes[tardif.pk]['etat_carte']['libelle'].startswith('En retard de '))
        for pk in (a_regler.pk, tardif.pk):
            self.assertEqual(etat_de_la_fiche(Installation.objects.get(pk=pk), self.user),
                             lignes[pk]['etat_carte'])

    def _equipement(self, inst, nom, serie, **champs):
        from django.apps import apps as django_apps
        produit = Produit.objects.create(
            company=self.company, nom=nom, sku=f'E-1300-{next(_seq)}', prix_vente=100)
        return django_apps.get_model('sav', 'Equipement').objects.create(
            company=self.company, produit=produit, installation=inst,
            numero_serie=serie, **champs)

    def test_reserves_et_series_onduleur_a_tout_statut(self):
        """Échoue sans la correction : la carte ne servait ni l'un ni l'autre
        (les réserves n'étaient lues que pour un chantier réceptionné)."""
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.models import Reserve
        inst = self._chantier(statut=Installation.Statut.EN_COURS)
        vide = self._chantier()
        for retiree in (None, timezone.now()):
            Reserve.objects.create(
                company=self.company, installation=inst, origine='reception',
                description='Goulotte à reprendre', retiree_le=retiree)
        self._equipement(inst, 'Onduleur réseau 6 kW', 'SN-OND-1')
        self._equipement(inst, 'Onduleur réseau 5 kW', 'SN-OND-0', statut='remplace')
        self._equipement(inst, 'Panneau 580 W', 'SN-PAN-1')
        cartes = cartes_de_la_page([inst, vide], self.user)
        self.assertEqual(cartes[inst.pk]['reserves_ouvertes'], 1)
        self.assertEqual(cartes[inst.pk]['series_onduleur'], ['SN-OND-1'])
        self.assertEqual(cartes[vide.pk]['reserves_ouvertes'], 0)
        self.assertEqual(cartes[vide.pk]['series_onduleur'], [])

    def test_reserves_d_un_chantier_annule_non_mesurees(self):
        """ROUGE sans la correction : ``0`` était servi pour un chantier annulé
        dont les réserves ne sont pas lues ; l'absence se dit ``None``."""
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.models import Reserve
        inst = self._chantier()
        inst.annule = True
        inst.save(update_fields=['annule'])
        Reserve.objects.create(
            company=self.company, installation=inst, origine='reception',
            description='Goulotte à reprendre')
        self.assertIsNone(cartes_de_la_page([inst], self.user)[inst.pk]['reserves_ouvertes'])

    def test_s5_la_liste_sert_chaque_cle_calculee_par_la_carte(self):
        """S5 — ``cartes_de_la_page`` calculait ``materiel_manquant``,
        ``reserves_ouvertes``, ``series_onduleur`` et ``sans_nouvelle_jours``
        sans que la route les serve : l'écran gardait son ancienne règle
        (pastille 1, filtre 2). Échoue sans la correction : les quatre clés
        étaient absentes de la ligne. Même chantier, deux lecteurs, mêmes
        valeurs, clé par clé."""
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.models import Reserve
        manque, complet = self._chantier(requis=8), self._chantier()
        Reserve.objects.create(
            company=self.company, installation=complet, origine='reception',
            description='Goulotte à reprendre')
        self._equipement(complet, 'Onduleur réseau 6 kW', 'SN-OND-1')
        Installation.objects.filter(pk=complet.pk).update(
            date_creation=timezone.now() - datetime.timedelta(days=40))
        lignes = self._liste()
        cartes = cartes_de_la_page(
            list(Installation.objects.filter(pk__in=[manque.pk, complet.pk])), self.user)
        for pk, carte in cartes.items():
            for cle, valeur in carte.items():
                with self.subTest(pk=pk, cle=cle):
                    self.assertIn(cle, lignes[pk])
                    self.assertEqual(lignes[pk][cle], valeur)
        self.assertIs(lignes[manque.pk]['materiel_manquant'], True)
        self.assertIs(lignes[complet.pk]['materiel_manquant'], False)
        self.assertEqual(lignes[complet.pk]['reserves_ouvertes'], 1)
        self.assertEqual(lignes[complet.pk]['series_onduleur'], ['SN-OND-1'])

    def test_retard_et_client_sans_nouvelle_dits_ensemble(self):
        """ACHT1904 — un chantier en retard de trois jours dont le client est
        sans nouvelle depuis huit : ``etat_carte`` garde le retard, et
        ``sans_nouvelle_jours`` dit le second fait. Échoue sans la correction :
        la clé n'existait pas. Autant de requêtes pour sept cartes que pour
        une, et l'appel noté par une autre société ne compte pas."""
        from apps.crm.models import Lead, LeadActivity
        from apps.installations.carte_chantier import cartes_de_la_page

        def vieux(jours):
            inst = self._chantier(bom=False)
            lead = Lead.objects.create(company=self.company, nom=f'Lead {next(_seq)}')
            LeadActivity.objects.create(
                company=ailleurs, lead=lead, kind='appel', outcome='joint')
            Installation.objects.filter(pk=inst.pk).update(
                lead=lead,
                date_creation=timezone.now() - datetime.timedelta(days=jours),
                date_pose_prevue=timezone.localdate() - datetime.timedelta(days=3))
            return inst.pk

        def lire(*pks):
            page = list(Installation.objects.filter(pk__in=pks)
                        .select_related('devis').prefetch_related('interventions'))
            with CaptureQueriesContext(connection) as ctx:
                cartes = cartes_de_la_page(page, self.user)
            return cartes, len(ctx)
        ailleurs = _societe('acht1904-carte')
        premier = vieux(8)
        lire(premier)  # caches chauds
        cartes, une = lire(premier)
        self.assertEqual(cartes[premier]['etat_carte'],
                         {'niveau': 'a_regler', 'libelle': 'En retard de 3 jours'})
        self.assertEqual(cartes[premier]['sans_nouvelle_jours'], 8)
        cartes, sept = lire(premier, *(vieux(9) for _ in range(6)))
        self.assertEqual(sept, une)
        self.assertEqual(sorted(c['sans_nouvelle_jours'] for c in cartes.values()),
                         [8, 9, 9, 9, 9, 9, 9])

    def test_tranches_series_et_mises_en_service_lues_en_lot(self):
        """Mutant : une tranche due, une série ou une mise en service lue par
        carte ⇒ le nombre de requêtes grandit avec la page ⇒ échec."""
        from apps.installations.carte_chantier import cartes_de_la_page
        pks = []

        def ajouter():
            du = self._receptionne()[0]
            installe = self._chantier(statut=Installation.Statut.INSTALLE)
            Intervention.objects.create(
                company=self.company, installation=installe, date_prevue=timezone.localdate(),
                type_intervention='mise_en_service')
            self._equipement(installe, 'Onduleur réseau 6 kW', f'SN-{next(_seq)}')
            pks.extend([du.pk, installe.pk])

        def compter():
            # Interventions préchargées, comme la page de la vue.
            page = list(Installation.objects.filter(pk__in=pks)
                        .select_related('devis').prefetch_related('interventions'))
            with CaptureQueriesContext(connection) as ctx:
                cartes = cartes_de_la_page(page, self.user)
            dits = sorted({c['etat_carte']['libelle'] for c in cartes.values()})
            self.assertEqual(dits, ['Acompte à encaisser', "Mise en service aujourd'hui"])
            tables = ('"installations_intervention"', '"sav_equipement"',
                      '"installations_jalonprojet"')
            return [sum(1 for q in ctx.captured_queries if f'FROM {t}' in q['sql'])
                    for t in tables]
        ajouter()
        ajouter()
        avec_2 = compter()
        self.assertTrue(all(avec_2), avec_2)
        for _ in range(4):
            ajouter()
        self.assertEqual(avec_2, compter())

    def test_installe_dit_qui_fait_la_mise_en_service(self):
        """« Agdal », installé, mise en service datée avec son technicien et
        sans équipe : la carte ne nommait personne et « Date et équipe » disait
        « équipe à choisir ». Échoue sans la correction : ``equipe`` vaut
        ``None``. L'équipe de la pose passée, si elle existe, reste dite."""
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.models import Equipe
        demain = timezone.localdate() + datetime.timedelta(days=1)
        youssef = User.objects.create_user(
            username=f'mes-{next(_seq)}', password='x', company=self.company,
            first_name='Youssef', last_name='Alami')
        karim = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        seul, avec_pose = (self._chantier(statut=Installation.Statut.INSTALLE)
                           for _ in range(2))
        Intervention.objects.create(
            company=self.company, installation=avec_pose, type_intervention='pose',
            date_prevue=demain - datetime.timedelta(days=9), equipe_ref=karim,
            statut='terminee')
        for inst in (seul, avec_pose):
            Intervention.objects.create(
                company=self.company, installation=inst, date_prevue=demain,
                type_intervention='mise_en_service', technicien=youssef)
        cartes = cartes_de_la_page([seul, avec_pose], self.user)
        self.assertEqual(cartes[seul.pk]['equipe_nom'], 'Youssef Alami')
        self.assertEqual(cartes[avec_pose.pk]['equipe_nom'], 'Équipe Karim')

    def test_en_cours_dit_le_jour_de_pose(self):
        inst = self._chantier(statut=Installation.Statut.EN_COURS)
        aujourd_hui = datetime.date.today()
        Installation.objects.filter(pk=inst.pk).update(
            date_pose_prevue=aujourd_hui, duree_pose_jours=2)
        Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=aujourd_hui)
        self.assertEqual(self._liste()[inst.pk]['etat_carte'],
                         {'niveau': 'tout_va_bien', 'libelle': 'Pose jour 1 sur 2'})


class RechercheParSerieTests(TestCase):
    """« Tous les chantiers » : ``SN-ATLAS-0001``, relevé sur l'intervention de
    pose, ne ramenait aucun chantier (la recherche ne lisait que le parc du
    SAV). Tout passe par la route ``?serie=``."""
    setUp = CarteChantierTests.setUp
    _chantier = CarteChantierTests._chantier
    _equipement = PhraseDEtatUtileTests._equipement

    def _releve(self, inst, serie, nom='Onduleur réseau 6 kW', annulee=False, **champs):
        from apps.installations.models import ComponentSerial
        produit = Produit.objects.create(
            company=inst.company, nom=nom, sku=f'R-1300-{next(_seq)}', prix_vente=100)
        interv = Intervention.objects.create(
            company=inst.company, installation=inst, type_intervention='pose',
            annulee=annulee, **champs)
        ComponentSerial.objects.create(
            company=inst.company, intervention=interv, produit=produit, numero_serie=serie)
        return interv

    def _chercher(self, api=None, **params):
        r = (api or self.api).get(BASE, params)
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def _ids(self, serie, api=None):
        return sorted(ligne['id'] for ligne in self._chercher(api, serie=serie)['results'])

    def _compte(self, permissions, **champs):
        from apps.roles.models import Role
        n = next(_seq)
        role = Role.objects.create(
            company=self.company, nom=f'serie-{n}', permissions=permissions, **champs)
        user = User.objects.create_user(
            username=f'serie-{n}', password='x', company=self.company,
            role_legacy='normal', role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return user, api

    def test_numero_releve_ou_au_parc_ramene_son_chantier_seul(self):
        """Échoue sans la correction : ``serie`` était inconnu de la route, la
        liste entière revenait quel que soit le numéro."""
        releve, parc, autre = (self._chantier() for _ in range(3))
        self._releve(releve, 'SN-ATLAS-0001')
        self._releve(releve, 'SN-ATLAS-0002')  # deux numéros : une seule ligne
        self._equipement(parc, 'Onduleur réseau 5 kW', 'SN-PARC-77')
        self._releve(autre, 'SN-RIF-0001')
        ailleurs = self._chantier(company=_societe('serie-ailleurs'))
        self._releve(ailleurs, 'SN-ATLAS-0009')
        for serie, attendu in (('SN-ATLAS-0001', [releve.pk]), ('atlas-00', [releve.pk]),
                               (' parc-7 ', [parc.pk]), ('sn-zzz', [])):
            with self.subTest(serie=serie):
                self.assertEqual(self._ids(serie), attendu)
        corps = self._chercher(serie='atlas-00')
        self.assertEqual(corps['count'], 1)
        self.assertIs(corps['serie_ignoree'], False)
        self.assertEqual(set(corps), set(CONTRAT['exemple_recherche_serie']))

    def test_serie_vide_ne_filtre_pas_et_ne_dit_rien(self):
        """Mutant : filtrer sur un fragment vide ⇒ le chantier sans série sort
        de la liste ⇒ échec."""
        pks = sorted(self._chantier().pk for _ in range(2))
        for params in ({}, {'serie': ''}, {'serie': '   '}):
            with self.subTest(params=params):
                corps = self._chercher(**params)
                self.assertEqual(sorted(li['id'] for li in corps['results']), pks)
                self.assertNotIn('serie_ignoree', corps)

    def test_intervention_annulee_et_materiel_sorti_du_parc_ne_comptent_pas(self):
        """Mutant : lire les relevés d'une intervention annulée, ou un
        équipement remplacé ou au rebut ⇒ échec."""
        inst = self._chantier()
        self._releve(inst, 'SN-ANNULEE-1', annulee=True)
        self._equipement(inst, 'Onduleur réseau 5 kW', 'SN-REMPLACE-1', statut='remplace')
        self._equipement(inst, 'Onduleur réseau 5 kW', 'SN-REBUT-1', mis_au_rebut=True)
        for serie in ('SN-ANNULEE-1', 'SN-REMPLACE-1', 'SN-REBUT-1'):
            with self.subTest(serie=serie):
                self.assertEqual(self._ids(serie), [])

    def test_technicien_hors_du_chantier_ne_le_recoit_pas(self):
        """Mutant : filtrer la société au lieu de la portée du compte ⇒ le
        technicien non affecté reçoit le chantier ⇒ échec."""
        from apps.roles.permissions_registre import SCOPE_TEAM
        droits = ['installation_voir', 'intervention_gerer', SCOPE_TEAM]
        affecte, api_affecte = self._compte(droits)
        _, api_dehors = self._compte(droits)
        inst = self._chantier()
        self._releve(inst, 'SN-ATLAS-0001', technicien=affecte)
        self.assertEqual(self._ids('SN-ATLAS-0001', api_affecte), [inst.pk])
        corps = self._chercher(api_dehors, serie='SN-ATLAS-0001')
        self.assertEqual((corps['count'], corps['serie_ignoree']), (0, False))

    def test_sans_le_droit_liste_entiere_et_aucun_oracle(self):
        """Mutant : filtrer pour un compte sans code ``installations`` ⇒ la
        liste dépend du numéro essayé ⇒ échec. Admin Ventes voit tous les
        chantiers mais pas les séries relevées, ni en filtre ni sur la carte."""
        from apps.roles.permissions_registre import PERIMETRE_VENTES
        _, admin_ventes = self._compte(['ventes_voir'], perimetre=PERIMETRE_VENTES)
        _, commercial = self._compte(['ventes_voir'])
        inst, autre = self._chantier(), self._chantier()
        self._releve(inst, 'SN-ATLAS-0001')
        for nom, api, pks in (('admin_ventes', admin_ventes, sorted([inst.pk, autre.pk])),
                              ('commercial', commercial, None)):
            with self.subTest(nom):
                sans = dict(self._chercher(api))
                trouve = dict(self._chercher(api, serie='SN-ATLAS-0001'))
                rate = dict(self._chercher(api, serie='SN-INCONNU'))
                self.assertIs(trouve.pop('serie_ignoree'), True)
                self.assertIs(rate.pop('serie_ignoree'), True)
                self.assertEqual(trouve, rate)
                self.assertEqual(trouve, sans)
                self.assertNotIn('ATLAS', json.dumps(trouve, default=str))
                if pks is not None:
                    self.assertEqual(sorted(li['id'] for li in sans['results']), pks)

    def test_la_carte_dit_l_onduleur_que_le_filtre_trouve(self):
        """Échoue sans la correction : ``series_onduleur`` ne lisait que le
        parc. Un numéro déjà au parc n'est dit qu'une fois ; un onduleur
        remplacé ne revient pas par son ancien relevé ; un panneau n'est pas un
        onduleur."""
        inst = self._chantier()
        self._equipement(inst, 'Onduleur réseau 5 kW', 'SN-PARC-1')
        self._equipement(inst, 'Onduleur réseau 5 kW', 'SN-VIEUX-1', statut='remplace')
        for serie in ('sn-parc-1', 'SN-VIEUX-1', 'SN-ATLAS-0001'):
            self._releve(inst, serie)
        self._releve(inst, 'SN-ANNULEE-1', annulee=True)
        self._releve(inst, 'SN-PAN-1', nom='Panneau 580 W')
        ligne, = self._chercher(serie='SN-ATLAS-0001')['results']
        self.assertEqual(ligne['series_onduleur'], ['SN-PARC-1', 'SN-ATLAS-0001'])

    def test_requetes_constantes_quelle_que_soit_la_liste(self):
        """Mutant : une lecture des séries par chantier (filtre ou carte) ⇒ le
        nombre de requêtes sur les deux tables de séries grandit ⇒ échec."""
        def ajouter():
            inst = self._chantier()
            self._releve(inst, f'SN-ATLAS-{next(_seq)}')
            self._equipement(inst, 'Onduleur réseau 5 kW', f'SN-PARC-{next(_seq)}')

        def compter(attendu):
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(len(self._ids('atlas')), attendu)
            return [sum(1 for q in ctx.captured_queries if table in q['sql'])
                    for table in ('"installations_componentserial"', '"sav_equipement"')]
        ajouter()
        ajouter()
        avec_2 = compter(2)
        self.assertTrue(all(avec_2), avec_2)
        for _ in range(4):
            ajouter()
        self.assertEqual(avec_2, compter(6))


class ConflitDEquipeTests(TestCase):
    """RF-3 — le conflit d'équipe dit par Aujourd'hui et le Planning était tu
    par la carte et par la fiche (« tout va bien »). Tout passe par les routes."""
    setUp = CarteChantierTests.setUp
    _chantier = CarteChantierTests._chantier
    _liste = CarteChantierTests._liste
    _compte = RechercheParSerieTests._compte

    def _paire(self, equipe=None, dans=1, company=None, **champs):
        """Deux chantiers, la même équipe le même jour."""
        company = company or self.company
        equipe = equipe or Equipe.objects.create(company=company, nom=f'Équipe {next(_seq)}')
        chantiers = [self._chantier(company=company) for _ in range(2)]
        for c in chantiers:
            Intervention.objects.create(
                company=company, installation=c, type_intervention='controle',
                equipe_ref=equipe, date_prevue=timezone.localdate() + datetime.timedelta(days=dans),
                **champs)
        return equipe, chantiers

    @staticmethod
    def _demain():
        jours = ('lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche')
        return jours[(timezone.localdate() + datetime.timedelta(days=1)).weekday()]

    def _aujourdhui(self, api=None):
        r = (api or self.api).get(f'{BASE}aujourdhui/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data, [x for x in r.data['a_regler'] if x['genre'] == 'conflit']

    def test_la_carte_la_fiche_et_aujourdhui_disent_le_meme_conflit(self):
        """ROUGE sans la correction : la carte et la fiche n'en disaient rien,
        et le chantier était compté « à l'heure »."""
        equipe, (a, b) = self._paire()
        libre = self._chantier()
        liste = self._liste()
        for chantier, autre in ((a, b), (b, a)):
            with self.subTest(chantier=chantier.reference):
                phrase = f'Conflit {self._demain()} : {equipe.nom} aussi sur {autre.reference}'
                etat = {'niveau': 'a_regler', 'libelle': phrase}
                fiche = self.api.get(f'{BASE}{chantier.pk}/').data
                self.assertEqual(liste[chantier.pk]['etat_carte'], etat)
                self.assertEqual(fiche['etat_fiche'], etat)
                action = fiche['prochaine_action']
                self.assertEqual((action['cle'], action['geste'], action['detail']),
                                 ('regler_conflit', 'ouvrir_planning', f'{phrase}.'))
                # Delta 9 (D4) : le planning s'ouvre sur la semaine de CE jour.
                self.assertEqual(action['jour'], str(timezone.localdate() + datetime.timedelta(days=1)))
        self.assertNotIn('Conflit', liste[libre.pk]['etat_carte']['libelle'])
        accueil, (ligne,) = self._aujourdhui()   # UNE ligne pour les deux
        self.assertEqual(set(ligne['installation_ids']), {a.pk, b.pk})
        self.assertIn(ligne['detail'].rstrip('.'),
                      {liste[c.pk]['etat_carte']['libelle'] for c in (a, b)})
        self.assertEqual([x['genre'] for x in accueil['a_regler']
                          if 'Conflit' in (x['detail'] or '')], ['conflit'])
        synthese = accueil['synthese']
        self.assertEqual(synthese['nb_a_regler'], sum(
            1 for c in liste.values() if c['etat_carte']['niveau'] == 'a_regler'))
        self.assertEqual(sum(p['nombre'] for p in synthese['parts']), synthese['en_cours'])

    def test_le_retard_passe_devant_et_le_conflit_reste_dit(self):
        _equipe, (a, _b) = self._paire()
        Installation.objects.filter(pk=a.pk).update(
            date_pose_prevue=timezone.localdate() - datetime.timedelta(days=4),
            date_pose_fin_prevue=timezone.localdate() - datetime.timedelta(days=3))
        carte = self._liste()[a.pk]
        fiche = self.api.get(f'{BASE}{a.pk}/').data
        self.assertEqual(fiche['etat_fiche'], carte['etat_carte'])
        self.assertIs(carte['retard']['en_retard'], True)
        self.assertNotIn('Conflit', carte['etat_carte']['libelle'])
        self.assertEqual(len(self._aujourdhui()[1]), 1)

    def test_ni_hors_fenetre_ni_annulee_ni_cloture_ni_autre_societe(self):
        """Mutants : fenêtre retirée, annulées relues, société non filtrée."""
        muets = [*self._paire(dans=8)[1], *self._paire(annulee=True)[1]]
        _equipe, (clos, ouvert) = self._paire()
        Installation.objects.filter(pk=clos.pk).update(statut=Installation.Statut.CLOTURE)
        self._paire(company=_societe('rf3-ailleurs'))
        liste = self._liste()
        for c in (*muets, clos):
            self.assertNotIn('Conflit', liste[c.pk]['etat_carte']['libelle'])
        self.assertIn('Conflit', liste[ouvert.pk]['etat_carte']['libelle'])

    def test_compte_borne_le_chantier_cache_n_est_pas_nomme(self):
        """Mutant : nommer sans lire la portée ⇒ la référence de l'autre
        chantier sort chez qui n'a pas le droit de l'ouvrir."""
        from apps.roles.permissions_registre import SCOPE_SELF
        user, api = self._compte(['installation_voir', SCOPE_SELF])
        equipe, (sien, cache) = self._paire()
        Installation.objects.filter(pk=sien.pk).update(technicien_responsable=user)
        r = api.get(BASE)
        ligne, = r.data['results'] if isinstance(r.data, dict) else r.data
        phrase = f'Conflit {self._demain()} : {equipe.nom} aussi sur un autre chantier'
        self.assertEqual((ligne['id'], ligne['etat_carte']['libelle']), (sien.pk, phrase))
        accueil, (dite,) = self._aujourdhui(api)
        self.assertEqual((dite['detail'], dite['installation_ids']), (f'{phrase}.', [sien.pk]))
        self.assertEqual(accueil['synthese']['nb_a_regler'], 1)
        for corps in (r, api.get(f'{BASE}{sien.pk}/'), api.get(f'{BASE}aujourdhui/')):
            self.assertNotIn(cache.reference, corps.content.decode('utf-8'))

    def test_requetes_constantes_sur_la_liste(self):
        """Mutant : une lecture des conflits par chantier ⇒ la table des
        interventions est lue plus souvent quand la liste grandit ⇒ échec."""
        def compter(conflits):
            with CaptureQueriesContext(connection) as ctx:
                dits = [c for c in self._liste().values()
                        if 'Conflit' in c['etat_carte']['libelle']]
            self.assertEqual(len(dits), 2 * conflits)
            return [sum(1 for q in ctx.captured_queries if f'FROM "{t}"' in q['sql'])
                    for t in ('installations_intervention', 'installations_equipe')]
        self._paire()
        un = compter(1)
        self.assertTrue(un[0], un)
        for _ in range(4):
            self._paire()
        self.assertEqual(compter(5), un)


def _lectures_directes(source):
    """Les lignes de ``source`` qui ouvrent le modèle d'une AUTRE app :
    ``get_model`` hors ``installations``, ou import de ``apps.<app>.models*``."""
    fautes = []
    for noeud in ast.walk(ast.parse(source)):
        if isinstance(noeud, ast.Call):
            nom = getattr(noeud.func, 'attr', getattr(noeud.func, 'id', None))
            cible = noeud.args[0] if noeud.args else None
            app = cible.value if isinstance(cible, ast.Constant) else None
            if nom == 'get_model' and str(app).split('.')[0] != 'installations':
                fautes.append((noeud.lineno, f'get_model({app!r})'))
            continue
        if isinstance(noeud, ast.Attribute) and noeud.attr == 'related_model':
            fautes.append((noeud.lineno, 'related_model'))
            continue
        if isinstance(noeud, ast.Import):
            modules = [a.name for a in noeud.names]
        elif isinstance(noeud, ast.ImportFrom) and not noeud.level:
            modules = [f'{noeud.module}.{a.name}' for a in noeud.names]
        else:
            continue
        for module in modules:
            bouts = module.split('.')
            if (bouts[0] == 'apps' and len(bouts) > 2 and bouts[1] != 'installations'
                    and bouts[2].startswith('models')):
                fautes.append((noeud.lineno, module))
    return fautes


class ClotureAvecResteDuTests(SimpleTestCase):
    """Un chantier clôturé qui doit encore n'est jamais vert."""

    def _faits(self, reste, voit):
        from apps.installations.carte_chantier import _solde_du_cloture, etape_utile
        clos = Installation(pk=9, statut=Installation.Statut.CLOTURE)
        return etape_utile(clos, _solde_du_cloture({'reste_a_payer_ttc': reste}, voit))

    def test_seuls_les_clotures_d_un_devis_accepte_sont_lus(self):
        from apps.installations.carte_chantier import _clotures_vendus
        statuts = Installation.Statut

        def chantier(pk, statut=statuts.CLOTURE, annule=False, devis='accepte', societe=1):
            return SimpleNamespace(pk=pk, statut=statut, annule=annule, company_id=1, devis_id=5,
                                   devis=SimpleNamespace(company_id=societe, statut=devis))
        lus = _clotures_vendus([
            chantier(1), chantier(2, statut=statuts.RECEPTIONNE), chantier(3, annule=True),
            chantier(4, devis='refuse'), chantier(5, societe=2)])
        self.assertEqual([c.pk for c in lus], [1])

    def test_le_reste_du_se_dit_montant_selon_le_droit(self):
        self.assertEqual(self._faits('4800.00', True), (None, 'a_surveiller', 'Clôturé, 4 800 DH dus'))
        self.assertEqual(self._faits('4800.00', False), (None, 'a_surveiller', 'Clôturé, reste dû'))
        self.assertEqual(self._faits('0.00', True), (None, 'tout_va_bien', 'Clôturé'))


class PuissanceDuPompageTests(SimpleTestCase):
    """ACHT1949 — un pompage se dit en CV, celui que l'étude du devis connaît."""

    def _cv(self, etude, genre='agricole', societe=1):
        from apps.installations.carte_chantier import pompe_cv
        return pompe_cv(SimpleNamespace(
            type_installation=genre, company_id=1,
            devis=SimpleNamespace(company_id=societe, etude_params=etude)))

    def test_cv_connu_sinon_rien_jamais_tire_des_panneaux(self):
        self.assertEqual(self._cv({'pompe_cv': 7.5, 'puissance_kwc': 8.8}), 7.5)
        for etude in (None, {}, {'pompe_cv': None}, {'pompe_cv': 0}, {'pompe_cv': True},
                      {'puissance_kwc': 8.8, 'champ_kwc': 8.8, 'pompe_kw': 5.5}):
            self.assertIsNone(self._cv(etude), etude)

    def test_autre_type_autre_societe_ou_sans_devis_rien(self):
        from apps.installations.carte_chantier import pompe_cv
        self.assertIsNone(self._cv({'pompe_cv': 7.5}, genre='industriel'))
        self.assertIsNone(self._cv({'pompe_cv': 7.5}, societe=2))
        self.assertIsNone(pompe_cv(SimpleNamespace(
            type_installation='agricole', company_id=1, devis=None)))


class FrontiereDesLecturesTests(SimpleTestCase):
    """ACHT1983 — ces écrans lisent le stock, les achats, la vente, le SAV et
    les visites par les sélecteurs de ces apps, jamais par leurs modèles."""
    MODULES = ('argent_chantier', 'carte_chantier', 'planning_semaine',
               'synthese_chantiers', 'approvisionnement_lot')
    #: Mêmes interdits, sauf l'import des modèles du SOCLE (réglages,
    #: notifications, pièces jointes), qui n'est pas une frontière de métier.
    MODULES_AVEC_SOCLE = ('entete_chantier', 'selectors', 'tasks')
    SOCLE = ('apps.parametres.', 'apps.notifications.', 'apps.records.')

    def test_aucun_modele_d_une_autre_app(self):
        dossier = Path(__file__).resolve().parent
        for module in self.MODULES:
            with self.subTest(module=module):
                source = (dossier / f'{module}.py').read_text(encoding='utf-8')
                self.assertEqual(_lectures_directes(source), [])
        for module in self.MODULES_AVEC_SOCLE:
            with self.subTest(module=module):
                source = (dossier / f'{module}.py').read_text(encoding='utf-8')
                self.assertEqual([faute for faute in _lectures_directes(source)
                                  if not faute[1].startswith(self.SOCLE)], [])

    def test_aucun_fichier_du_module_n_ouvre_un_modele_d_un_autre_metier(self):
        """Tout le module, hors tests et migrations ; seul le socle est permis."""
        dossier = Path(__file__).resolve().parent
        fautes, lus = [], 0
        for chemin in sorted(dossier.rglob('*.py')):
            relatif = chemin.relative_to(dossier)
            if 'migrations' in relatif.parts or relatif.parts[0].startswith('test'):
                continue
            lus += 1
            fautes += [(str(relatif), *faute) for faute
                       in _lectures_directes(chemin.read_text(encoding='utf-8'))
                       if not faute[1].startswith(self.SOCLE)]
        self.assertGreater(lus, 100)
        self.assertEqual(fautes, [])

    def test_la_garde_voit_les_deux_facons_d_ouvrir_un_modele(self):
        for ligne in ("apps.get_model('sav', 'Equipement')",
                      "get_model('sav.Equipement')", 'apps.get_model(app, nom)',
                      'from apps.sav.models import Equipement',
                      'from apps.stock import models', 'import apps.stock.models_wms',
                      "X._meta.get_field('devis').related_model.objects"):
            self.assertTrue(_lectures_directes(ligne), ligne)
        for ligne in ("apps.get_model('installations', 'Livraison')",
                      'from .models import Installation',
                      'from apps.sav.selectors_chantier import equipements_du_parc'):
            self.assertEqual(_lectures_directes(ligne), [], ligne)

    def test_les_series_de_la_carte_viennent_du_selecteur_du_sav(self):
        """Hors service ou d'une autre société : jamais sur la carte."""
        from apps.installations.carte_chantier import _series_onduleur

        def equipement(numero, societe=7):
            return SimpleNamespace(installation_id=1, company_id=societe,
                                   numero_serie=numero, produit='onduleur')
        with mock.patch('apps.sav.selectors_chantier.equipements_a_numero_de_serie',
                        create=True, return_value=[
                            (equipement('A-1'), True), (equipement('A-2'), False),
                            (equipement('A-3', societe=8), True)]) as lecture, \
                mock.patch('apps.installations.entete_chantier._genre', side_effect=str), \
                mock.patch('apps.installations.recherche_serie.lit_les_series',
                           return_value=False):
            series = _series_onduleur([SimpleNamespace(pk=1, company_id=7)])
        self.assertEqual(series, {1: ['A-1']})
        lecture.assert_called_once_with({7}, {1: 7})
