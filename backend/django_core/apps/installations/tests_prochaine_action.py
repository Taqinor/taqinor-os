"""ACHT1001 — « Prêt à poser ? » et « Prochaine action » servis par le
serveur sur le DÉTAIL d'un chantier (``prochaine_action.py``), jamais en liste.

Run :
    python manage.py test apps.installations.tests_prochaine_action -v2
"""
import datetime
import itertools
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations.entete_chantier import _jour
from apps.installations.models import Installation
from apps.installations.prochaine_action import LISTE_A_RENSEIGNER
from apps.installations.services import create_installation_from_devis
from apps.stock.models import (
    BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur, Produit,
)
from apps.ventes.models import Devis, Facture, LigneDevis, Paiement

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
CONTRATS = Path(__file__).resolve().parent / 'contract_samples'


def _contrat(nom):
    return json.loads((CONTRATS / f'{nom}.json').read_text(encoding='utf-8'))


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _company():
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'acht1001-{n}', nom=f'ACHT1001 {n}')


def _jour_de_pose():
    """La date de pose de référence, À VENIR quel que soit le jour d'exécution :
    passée, la carte et la fiche diraient le retard (D-CHL5-6)."""
    return timezone.localdate() + datetime.timedelta(days=10)


def _chantier(company, user):
    """Chantier Planifié, dossier réseau approuvé, date fixée, sans matériel."""
    n = next(_seq)
    client = Client.objects.create(
        company=company, nom='Bennani', prenom='Youssef',
        email=f'acht1001-{company.id}-{n}@example.invalid')
    lead = Lead.objects.create(
        company=company, nom='Bennani', prenom='Youssef', stage='SIGNED')
    devis = Devis.objects.create(
        company=company, reference=f'DEV-1001-{company.id}-{n}', client=client,
        lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'))
    inst, _ = create_installation_from_devis(devis, user, company)
    Installation.objects.filter(pk=inst.pk).update(
        statut=Installation.Statut.PLANIFIE,
        date_pose_prevue=_jour_de_pose(),
        regime_8221=Installation.Regime8221.DECLARATION_BT,
        dossier_statut=Installation.DossierStatut.APPROUVE)
    inst.refresh_from_db()
    return inst, devis, client


def _acompte_paye(company, devis, client):
    facture = Facture.objects.create(
        company=company, devis=devis, client=client,
        type_facture=Facture.TypeFacture.ACOMPTE,
        statut=Facture.Statut.PAYEE, reference=f'FAC-1001-{next(_seq)}',
        montant_ttc=Decimal('1000'))
    Paiement.objects.create(
        company=company, facture=facture, montant=Decimal('1000'),
        date_paiement=facture.date_emission, mode='virement')


def _pose_avec_technicien(company, inst, jour=None):
    """Rejeu R2 — une intervention de pose datée, posée par un technicien
    nommé : la date ET l'équipe de « Date et équipe »."""
    from apps.installations.models import Intervention
    tech = User.objects.create_user(
        username=f'acht1001-poseur-{next(_seq)}', password='x', first_name='Karim',
        last_name='Poseur', role_legacy='technicien', company=company)
    return Intervention.objects.create(
        company=company, installation=inst, type_intervention='pose',
        date_prevue=jour or _jour_de_pose(), technicien=tech)


def _receptionne_vendu(company, user):
    """Chantier réceptionné dont le devis vaut 1 200 TTC, rien de facturé."""
    inst, devis, client = _chantier(company, user)
    produit = Produit.objects.create(
        company=company, nom='Panneau vendu', sku=f'S4-{next(_seq)}',
        prix_vente=Decimal('1000'), quantite_stock=5)
    LigneDevis.objects.create(
        devis=devis, produit=produit, designation='Panneau vendu',
        quantite=Decimal('1'), prix_unitaire=Decimal('1000'))
    Installation.objects.filter(pk=inst.pk).update(
        statut=Installation.Statut.RECEPTIONNE,
        bom=[{'produit_id': produit.id, 'quantite': 1}])
    return inst, devis, client


def _facture_tout(company, devis, client):
    """La facture complète du devis, émise et impayée."""
    return Facture.objects.create(
        company=company, devis=devis, client=client,
        type_facture=Facture.TypeFacture.COMPLETE, statut=Facture.Statut.EMISE,
        reference=f'FAC-S4-{next(_seq)}', montant_ht=Decimal('1000'),
        montant_tva=Decimal('200'), montant_ttc=Decimal('1200'))


def _payer(company, facture):
    Paiement.objects.create(
        company=company, facture=facture, montant=facture.montant_ttc,
        date_paiement=facture.date_emission, mode='virement')
    Facture.objects.filter(pk=facture.pk).update(statut=Facture.Statut.PAYEE)


COMPLEMENTS = ('entete', 'frise', 'etape_rang', 'etape_total', 'equipe_pose',
               'client_site', 'tickets_sav', 'equipements_parc', 'series_chantier',
               'attestations_a_reemettre')


def _point(pret, cle):
    return next(p for p in pret['points'] if p['cle'] == cle)


class ProchaineActionTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.user = User.objects.create_user(
            username=f'acht1001-{next(_seq)}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = _auth(self.user)
        self.inst, self.devis, self.client_ = _chantier(self.company, self.user)

    def _detail(self, api=None):
        r = (api or self.api).get(f'{BASE}{self.inst.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_fiche_synthese_et_planning_disent_la_meme_chose(self):
        """CRITIQUE I4 — une seule définition de « prêt à poser » : pour un même
        chantier, la fiche, la synthèse (« Prêts à poser ») et le planning
        (« À placer ») disent prêt / pas prêt, avec les mêmes manques."""
        def prepare(inst, devis, client, acompte, date):
            if acompte:
                _acompte_paye(self.company, devis, client)
            Installation.objects.filter(pk=inst.pk).update(
                date_pose_prevue=date,
                statut=(Installation.Statut.PLANIFIE if date
                        else Installation.Statut.SIGNE))
            return inst

        from apps.installations import confirmation_pose
        from apps.installations.models import ReponseDatePose
        jour = _jour_de_pose()
        pret = prepare(self.inst, self.devis, self.client_, True, jour)
        _pose_avec_technicien(self.company, pret, jour)
        # « Prêts à poser » exige aussi l'accord du client sur la date à venir.
        confirmation_pose.enregistrer_reponse(
            pret, jour, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)
        sans_acompte = prepare(*_chantier(self.company, self.user), False, jour)
        a_placer_pret = prepare(*_chantier(self.company, self.user), True, None)
        a_placer_non = prepare(*_chantier(self.company, self.user), False, None)

        fiche = {i.pk: self.api.get(f'{BASE}{i.pk}/').data['pret_a_poser']
                 for i in (pret, sans_acompte, a_placer_pret, a_placer_non)}
        synthese = self.api.get(f'{BASE}synthese/').data
        dans_synthese = {c['installation_id']
                         for c in synthese['prets_a_poser']['chantiers']}
        reponse = self.api.get(f'{BASE}planning-semaine/').data
        planning = reponse['a_placer']
        # RF-2 — un seul nombre : le Planning, la synthèse de la liste et celle
        # d'Aujourd'hui (les prêts datés et ceux à dater, une fois chacun).
        du_jour = self.api.get(f'{BASE}aujourdhui/').data['synthese']
        for source in (synthese, du_jour):
            union = {c['installation_id'] for cle in ('prets_a_poser', 'prets_a_dater')
                     for c in source[cle]['chantiers']}
            self.assertEqual(union, {pret.pk, a_placer_pret.pk})
        self.assertEqual(reponse['nb_prets_a_poser'], 2)
        self.assertEqual(len(planning), 2)
        par_id = {x['installation_id']: x for x in planning}

        for inst in (pret, sans_acompte, a_placer_pret, a_placer_non):
            self.assertEqual(fiche[inst.pk]['ok'], inst.pk in dans_synthese, inst.pk)
        self.assertEqual(dans_synthese, {pret.pk})
        self.assertEqual(synthese['filtres']['prets_a_poser'], 1)
        for inst in (a_placer_pret, a_placer_non):
            manques = [p['cle'] for p in fiche[inst.pk]['points']
                       if not p['ok'] and p['cle'] != 'date_equipe'
                       and p['valeur'] != LISTE_A_RENSEIGNER]  # T7-5
            self.assertEqual(par_id[inst.pk]['manques'], manques, inst.pk)
            self.assertEqual(par_id[inst.pk]['prete'], not manques, inst.pk)
        self.assertEqual(par_id[a_placer_non.pk]['manques'], ['acompte'])
        self.assertTrue(par_id[a_placer_pret.pk]['prete'])

        # P49-05 — le Technicien, simple MEMBRE de l'équipe de la pose (ni
        # responsable, ni technicien désigné) : le même nombre, non nul.
        from apps.installations.models import Equipe
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        role = Role.objects.create(
            company=self.company, nom='Technicien', permissions=list(TECHNICIEN_PERMISSIONS))
        membre = User.objects.create_user(
            username=f'acht1001-membre-{next(_seq)}', password='x',
            company=self.company, role=role)
        equipe = Equipe.objects.create(company=self.company, nom='Équipe P49')
        equipe.membres.add(membre)
        pret.interventions.update(equipe_ref=equipe)
        api = _auth(membre)
        for source in (api.get(f'{BASE}synthese/').data,
                       api.get(f'{BASE}aujourdhui/').data['synthese']):
            self.assertEqual({c['installation_id'] for cle in ('prets_a_poser', 'prets_a_dater')
                              for c in source[cle]['chantiers']}, {pret.pk})
        self.assertEqual(api.get(f'{BASE}planning-semaine/').data['nb_prets_a_poser'], 1)

    def test_onglet_materiel_et_fiche_meme_verdict(self):
        """ACHT1425 — l'onglet Matériel (``approvisionnement_chantier``) rend
        le verdict de la fiche : sans acompte, pas prêt des deux côtés (même
        avec un matériel sans manque) ; acompte reçu, prêt des deux côtés."""
        sans_acompte, _, _ = _chantier(self.company, self.user)
        _acompte_paye(self.company, self.devis, self.client_)
        _pose_avec_technicien(self.company, self.inst)
        for inst, attendu in ((self.inst, True), (sans_acompte, False)):
            fiche = self.api.get(f'{BASE}{inst.pk}/').data['pret_a_poser']
            r = self.api.get(f'{BASE}{inst.pk}/approvisionnement/')
            self.assertEqual(r.status_code, 200, r.data)
            resume = r.data['resume']
            self.assertEqual(fiche['ok'], attendu, inst.pk)
            self.assertEqual(resume['pret_a_poser'], fiche['ok'], inst.pk)
            self.assertEqual('Acompte non reçu' in resume['raisons'], not attendu)

    def _produit_en_rupture(self, nom):
        return Produit.objects.create(
            company=self.company, nom=nom, sku=f'C1-{next(_seq)}',
            prix_vente=Decimal('100'), quantite_stock=0)

    def test_nomenclature_vide_repli_devis_manques_jamais_pret(self):
        """Critique C1 — nomenclature gelée vide, devis lié dont deux
        articles manquent : la fiche lit le même repli que l'onglet Matériel,
        les deux disent « pas prêt », les manques pour raison."""
        _acompte_paye(self.company, self.devis, self.client_)
        for nom in ('Panneau C1', 'Onduleur C1'):
            LigneDevis.objects.create(
                devis=self.devis, produit=self._produit_en_rupture(nom),
                designation=nom, quantite=Decimal('2'),
                prix_unitaire=Decimal('100'))
        Installation.objects.filter(pk=self.inst.pk).update(bom=[])
        fiche = self._detail()['pret_a_poser']
        r = self.api.get(f'{BASE}{self.inst.pk}/approvisionnement/')
        self.assertEqual(r.status_code, 200, r.data)
        resume = r.data['resume']
        self.assertEqual(resume['nb_manques'], 2)
        self.assertIn('2 articles en manque', resume['raisons'])
        self.assertFalse(resume['pret_a_poser'])
        self.assertFalse(fiche['ok'])
        self.assertFalse(_point(fiche, 'materiel')['ok'])

    def test_installe_avec_manque_jamais_pret_a_l_onglet_materiel(self):
        """Critique C1 — chantier « Installé » (la fiche le dit « posé ») dont
        une ligne manque encore à l'onglet Matériel : jamais « prêt » avec une
        raison."""
        _acompte_paye(self.company, self.devis, self.client_)
        produit = self._produit_en_rupture('Batterie C1')
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.INSTALLE,
            bom=[{'produit_id': produit.id, 'designation': 'Batterie C1',
                  'quantite': 3}])
        r = self.api.get(f'{BASE}{self.inst.pk}/approvisionnement/')
        self.assertEqual(r.status_code, 200, r.data)
        resume = r.data['resume']
        self.assertGreater(resume['nb_manques'], 0)
        self.assertTrue(resume['raisons'])
        self.assertFalse(resume['pret_a_poser'])

    def test_acompte_absent_prochaine_action_demander_acompte(self):
        data = self._detail()
        pret = data['pret_a_poser']
        self.assertFalse(pret['ok'])
        self.assertFalse(_point(pret, 'acompte')['ok'])
        self.assertIsNone(_point(pret, 'acompte')['valeur'])
        self.assertEqual(data['prochaine_action']['cle'], 'demander_acompte')
        self.assertEqual(data['prochaine_action']['geste'], 'demander_acompte')
        self.assertEqual(data['prochaine_action']['libelle'], "Demander l'acompte")
        self.assertEqual(data['prochaine_action']['detail'],
                         f'Pose prévue le {_jour(_jour_de_pose())}, acompte non reçu.')

    def test_date_sans_equipe_pas_pret_a_poser(self):
        """Rejeu R2 (villa Idrissi) — une date (``date_pose_prevue``) sans
        intervention de pose ni équipe : « Date et équipe » n'est PAS acquis,
        la ligne dit « équipe à choisir », le chantier n'est ni prêt à la
        fiche, ni compté par la synthèse, et l'onglet Matériel le dit. Le
        responsable (créateur du chantier) n'est pas une équipe de pose."""
        _acompte_paye(self.company, self.devis, self.client_)
        data = self._detail()
        pret = data['pret_a_poser']
        self.assertEqual((pret['ok'], pret['nombre_ok']), (False, 2))
        self.assertFalse(_point(pret, 'date_equipe')['ok'])
        self.assertEqual(_point(pret, 'date_equipe')['valeur'], f'{_jour(_jour_de_pose())} · équipe à choisir')
        self.assertNotIn(self.user.username, _point(pret, 'date_equipe')['valeur'])
        self.assertEqual(data['prochaine_action']['libelle'], "Choisir l'équipe de pose")
        synthese = self.api.get(f'{BASE}synthese/').data
        self.assertNotIn(self.inst.pk, {c['installation_id']
                                        for c in synthese['prets_a_poser']['chantiers']})
        resume = self.api.get(f'{BASE}{self.inst.pk}/approvisionnement/').data['resume']
        self.assertFalse(resume['pret_a_poser'])
        self.assertIn('Équipe à choisir', resume['raisons'])

    def test_acompte_recu_tout_pret(self):
        _acompte_paye(self.company, self.devis, self.client_)
        _pose_avec_technicien(self.company, self.inst)
        from apps.installations import confirmation_pose
        from apps.installations.models import ReponseDatePose
        jour = _jour_de_pose()
        confirmation_pose.enregistrer_reponse(
            self.inst, jour, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)
        data = self._detail()
        pret = data['pret_a_poser']
        self.assertEqual((pret['ok'], pret['nombre_ok'], pret['total']), (True, 4, 5))
        # T7-5 — ce chantier n'a aucune liste de matériel : jamais une coche.
        self.assertEqual(_point(pret, 'materiel'), {
            'cle': 'materiel', 'ok': False, 'libelle': 'Liste du matériel',
            'valeur': 'à renseigner'})
        self.assertTrue(_point(pret, 'acompte')['ok'])
        self.assertEqual(_point(pret, 'acompte')['valeur'], '1000.00')
        self.assertEqual(_point(pret, 'date_equipe')['valeur'], f'{_jour(jour)} · Karim Poseur')
        # ACHT1902 — la date à venir est confirmée par le client : « poser ».
        self.assertEqual(data['prochaine_action']['cle'], 'poser')
        self.assertNotEqual(data['prochaine_action']['geste'], 'demander_acompte')

    def test_n1_dossier_reseau_sans_donnee_a_renseigner_jamais_un_vert(self):
        """Tour 5, N-1 — ROUGE sans la correction : « Non concerné » coché en
        vert quand l'Aperçu suggérait une déclaration. Le statut saisi, lui,
        fait foi quel que soit le régime. La pose de ``_chantier`` est à venir :
        passée, la carte dirait le retard, qui passe devant l'étape (règle de
        ``test_manque_garde_son_fait_quand_la_carte_dit_un_retard``)."""
        _acompte_paye(self.company, self.devis, self.client_)
        Regime, Statut = Installation.Regime8221, Installation.DossierStatut
        for regime, statut, ok, valeur in (
                (Regime.NON_CONCERNE, Statut.NON_CONCERNE, False, 'à renseigner'),
                (Regime.DECLARATION_BT, Statut.NON_CONCERNE, False, 'à renseigner'),
                # D-CHL5-99 — coché dès « Déposé », la valeur dit ce qui manque.
                (Regime.DECLARATION_BT, Statut.DEPOSE, True,
                 'déposé, pas encore approuvé'),
                (Regime.DECLARATION_BT, Statut.A_DEPOSER, False, 'à déposer'),
                (Regime.DECLARATION_BT, Statut.APPROUVE, True, 'Approuvé')):
            with self.subTest(regime=regime, statut=statut):
                Installation.objects.filter(pk=self.inst.pk).update(
                    puissance_installee_kwc=Decimal('6.96'), bom=[],
                    regime_8221=regime, dossier_statut=statut)
                data = self._detail()
                point = _point(data['pret_a_poser'], 'dossier_82_21')
                self.assertEqual((point['ok'], point['valeur']), (ok, valeur))
                action = data['prochaine_action']
                if valeur == 'à renseigner':
                    self.assertEqual(data['regime_suggere']['code'], 'declaration_bt')
                    self.assertEqual((action['cle'], action['libelle'], action['detail']),
                                     ('dossier_82_21', 'Renseigner le dossier réseau', None))
                    self.assertIn('dossier réseau à renseigner', data['etat_fiche']['libelle'])

    def test_sans_ventes_voir_valeur_acompte_masquee_et_aucun_geste_argent(self):
        call_command('init_roles', verbosity=0)
        from apps.roles.models import Role
        tech = User.objects.create_user(
            username=f'acht1001-tech-{next(_seq)}', password='x',
            company=self.company,
            role=Role.objects.get(company=self.company, nom='Technicien'))
        self.inst.technicien_responsable = tech
        self.inst.save(update_fields=['technicien_responsable'])
        data = self._detail(_auth(tech))
        self.assertIsNone(_point(data['pret_a_poser'], 'acompte')['valeur'])
        self.assertIsNone(data['prochaine_action']['geste'])
        _acompte_paye(self.company, self.devis, self.client_)
        data = self._detail(_auth(tech))
        self.assertTrue(_point(data['pret_a_poser'], 'acompte')['ok'])
        self.assertIsNone(_point(data['pret_a_poser'], 'acompte')['valeur'])

    def test_forme_du_contrat(self):
        contrat = _contrat('chantier_pret_a_poser')
        a_confirmer = contrat['exemple_client_a_confirmer']['pret_a_poser']['points']
        self.assertEqual([p['cle'] for p in self._detail()['pret_a_poser']['points']],
                         [p['cle'] for p in a_confirmer])
        # Les trois autres exemples n'ont rien à confirmer : sans date de pose.
        Installation.objects.filter(pk=self.inst.pk).update(date_pose_prevue=None)
        data = self._detail()
        for exemple in ('exemple', 'exemple_technicien_sans_ventes', 'exemple_vide'):
            attendu = contrat[exemple]
            self.assertEqual(set(data['pret_a_poser']), set(attendu['pret_a_poser']))
            self.assertEqual([p['cle'] for p in data['pret_a_poser']['points']],
                             [p['cle'] for p in attendu['pret_a_poser']['points']])
            for point in data['pret_a_poser']['points']:
                self.assertEqual(set(point), set(attendu['pret_a_poser']['points'][0]))
            self.assertEqual(set(data['prochaine_action']),
                             set(attendu['prochaine_action']))
        self.assertEqual(data['prochaine_action'], contrat['exemple_vide']['prochaine_action'])

    def test_la_liste_ne_porte_pas_ces_cles(self):
        r = self.api.get(BASE)
        self.assertEqual(r.status_code, 200)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        self.assertTrue(rows)
        for row in rows:
            self.assertNotIn('pret_a_poser', row)
            self.assertNotIn('prochaine_action', row)
            for cle in (*COMPLEMENTS, 'etat_fiche'):
                self.assertNotIn(cle, row)

    def test_autre_societe_404(self):
        autre = _company()
        intrus = User.objects.create_user(
            username=f'acht1001-x-{next(_seq)}', password='x',
            role_legacy='responsable', company=autre)
        r = _auth(intrus).get(f'{BASE}{self.inst.id}/')
        self.assertEqual(r.status_code, 404)


class CarteEtFicheMemeEtapeTests(TestCase):
    """ACHT1512 — la carte de la liste et la fiche disent la même étape : UNE
    décision (``carte_chantier.etape_utile``), un jeu de faits."""

    def setUp(self):
        self.company = _company()
        self.user = User.objects.create_user(
            username=f'acht1512-{next(_seq)}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = _auth(self.user)

    def _carte_et_fiche(self, inst, api=None):
        api = api or self.api
        r = api.get(BASE)
        self.assertEqual(r.status_code, 200, r.data)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        carte = next(x for x in rows if x['id'] == inst.pk)['etat_carte']
        r = api.get(f'{BASE}{inst.pk}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['etat_fiche'], carte)   # S1 : un seul état, partout
        return carte, r.data['prochaine_action']

    def test_etat_servi_par_la_fiche_est_celui_de_la_carte(self):
        """Omar Tazi : rouge sur la carte, « À l'heure » sur la fiche, qui ne
        recevait que ``retard``. Échoue sans la clé ``etat_fiche``."""
        bientot = timezone.localdate() + datetime.timedelta(days=5)
        passee = timezone.localdate() - datetime.timedelta(days=2)
        for date, en_retard, debut in ((bientot, False, 'Pose prévue le '),
                                       (passee, True, 'En retard de ')):
            inst = self._avant_pose(False, date_pose_prevue=date)
            with self.subTest(debut):
                self._carte_et_fiche(inst)   # carte == fiche
                data = self.api.get(f'{BASE}{inst.pk}/').data
                self.assertEqual(data['retard']['en_retard'], en_retard)
                self.assertEqual(data['etat_fiche']['niveau'], 'a_regler')
                self.assertTrue(data['etat_fiche']['libelle'].startswith(debut), data['etat_fiche'])
        annule = self._avant_pose(True, annule=True)
        self.assertIsNone(self.api.get(f'{BASE}{annule.pk}/').data['etat_fiche'])

    def _avant_pose(self, acompte, **champs):
        inst, devis, client = _chantier(self.company, self.user)
        if acompte:
            _acompte_paye(self.company, devis, client)
        champs = {'statut': Installation.Statut.SIGNE, 'date_pose_prevue': None, **champs}
        Installation.objects.filter(pk=inst.pk).update(**champs)
        return inst

    def test_prete_au_planning_est_pret_a_dater_dans_la_synthese(self):
        """« 0 prêt » sur Aujourd'hui alors que le Planning disait « Villa
        Idrissi, Prête ». Deux périmètres : « prête » du Planning = il ne
        manque que la date ; ``prets_a_poser`` exige date, équipe et accord du
        client. Échoue sans la correction : aucune clé ne nommait les premiers."""
        jour = timezone.localdate() + datetime.timedelta(days=5)
        a_dater = self._avant_pose(True)
        sans_acompte = self._avant_pose(False)
        a_poser = self._avant_pose(
            True, statut=Installation.Statut.PLANIFIE, date_pose_prevue=jour)
        _pose_avec_technicien(self.company, a_poser, jour)
        sans_equipe = self._avant_pose(
            True, statut=Installation.Statut.PLANIFIE, date_pose_prevue=jour)

        def lire():
            synthese = self.api.get(f'{BASE}synthese/').data
            placer = self.api.get(f'{BASE}planning-semaine/').data['a_placer']
            listes = []
            for cle in ('prets_a_dater', 'prets_a_poser'):
                ids = {c['installation_id'] for c in synthese[cle]['chantiers']}
                self.assertEqual(synthese[cle]['nombre'], len(ids))
                listes.append(ids)
            pretes = {x['installation_id'] for x in placer if x['prete']}
            self.assertEqual(pretes, listes[0])   # la parité, si et seulement si
            self.assertFalse(pretes & listes[1])
            for x in placer:
                self.assertEqual(x['prete_libelle'],
                                 'Prête, date de pose à fixer' if x['prete'] else None)
            return listes
        self.assertEqual(lire(), [{a_dater.pk}, set()])
        from apps.installations.confirmation_pose import enregistrer_reponse
        from apps.installations.models import ReponseDatePose
        enregistrer_reponse(
            a_poser, jour, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)
        self.assertEqual(lire(), [{a_dater.pk}, {a_poser.pk}])
        self.assertNotIn(sans_equipe.pk, set.union(*lire()))
        _acompte_paye(self.company, sans_acompte.devis, sans_acompte.client)
        self.assertEqual(lire()[0], {a_dater.pk, sans_acompte.pk})

    def test_dossier_reseau_avertit_sans_empecher_pret_partout(self):
        """« 0 chantier prêt » à l'accueil, « Villa Idrissi, Prête » au
        Planning, « attend le dossier réseau » ailleurs. Acompte reçu, rien à
        commander, dossier pas approuvé : prêt partout, l'avertissement servi à
        part. Échoue sans la correction : le dossier bloquait (``manques``,
        ``pret_a_poser.ok``) et mettait la pose datée « à régler »."""
        from apps.installations.confirmation_pose import enregistrer_reponse
        from apps.installations.models import ReponseDatePose
        S, Dossier = Installation.Statut, Installation.DossierStatut
        jour = timezone.localdate() + datetime.timedelta(days=6)

        def ids(bloc):
            return {c['installation_id']: c.get('avertissement_dossier') for c in bloc}
        for statut, court in ((Dossier.A_DEPOSER, 'non approuvé'),
                              (Dossier.NON_CONCERNE, 'à renseigner')):
            with self.subTest(statut=statut):
                inst = self._avant_pose(True, dossier_statut=statut)
                avertissement = f'Dossier réseau {court}'

                def lire():
                    auj = self.api.get(f'{BASE}aujourdhui/').data
                    synthese = auj['synthese']
                    planning = self.api.get(f'{BASE}planning-semaine/').data['a_placer']
                    carte, action = self._carte_et_fiche(inst)
                    self.assertEqual(carte['niveau'], 'a_surveiller')
                    self.assertTrue(carte['libelle'].endswith(f', dossier réseau {court}'), carte)
                    self.assertEqual(synthese['nb_a_regler'], 0)
                    pret = self.api.get(f'{BASE}{inst.pk}/').data['pret_a_poser']
                    self.assertFalse(_point(pret, 'dossier_82_21')['ok'])  # jamais un vert
                    return (ids(synthese['prets_a_dater']['chantiers']),
                            ids(synthese['prets_a_poser']['chantiers']),
                            {x['installation_id']: x for x in planning},
                            [x['genre'] for x in auj['a_regler'] if x['installation_id'] == inst.pk],
                            pret['ok'], action)

                # Sans date : prêt à dater, partout ; « Fixer la date de pose ».
                a_dater, a_poser, planning, _genres, ok, action = lire()
                self.assertEqual((a_dater, a_poser), ({inst.pk: avertissement}, {}))
                self.assertEqual((planning[inst.pk]['prete'], planning[inst.pk]['manques'],
                                  planning[inst.pk]['avertissement_dossier']),
                                 (True, [], avertissement))
                self.assertEqual((ok, action['cle'], action['geste'], action['detail']),
                                 (False, 'fixer_date_pose', 'fixer_date_pose',
                                  f'Attention : dossier réseau {court}.'))
                # Pose à J+6, équipe nommée : reste l'accord du client.
                Installation.objects.filter(pk=inst.pk).update(
                    statut=S.PLANIFIE, date_pose_prevue=jour)
                _pose_avec_technicien(self.company, inst, jour)
                a_dater, a_poser, planning, genres, ok, action = lire()
                self.assertEqual((a_dater, a_poser, planning), ({}, {}, {}))
                self.assertIn('pose_a_confirmer', genres)
                self.assertEqual((ok, action['cle']), (True, 'confirmer_pose'))
                # Accord noté : prêt à poser, l'avertissement reste dit.
                enregistrer_reponse(
                    inst, jour, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)
                a_dater, a_poser, _planning, genres, ok, action = lire()
                self.assertEqual((a_dater, a_poser), ({}, {inst.pk: avertissement}))
                self.assertNotIn('pose_a_confirmer', genres)
                self.assertEqual((ok, action['cle']), (True, 'dossier_82_21'))
                Installation.objects.filter(pk=inst.pk).update(annule=True)

    def test_parite_carte_fiche(self):
        """Échoue sans la correction : la carte ignorait le dossier 82-21, les
        factures impayées et la confirmation du client (« tout va bien » quand
        la fiche disait « confirmer la pose »), la fiche ignorait les factures
        impayées et les réserves ouvertes."""
        from apps.installations.models import Reserve
        S = Installation.Statut
        demain = timezone.localdate() + datetime.timedelta(days=1)
        mois = ('janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août',
                'sept.', 'oct.', 'nov.', 'déc.')
        jour = f'{demain.day} {mois[demain.month - 1]}'
        regime = next(r for r in Installation.Regime8221
                      if r != Installation.Regime8221.NON_CONCERNE)
        absent = Produit.objects.create(
            company=self.company, nom='Onduleur absent', sku=f'S4-{next(_seq)}',
            prix_vente=Decimal('100'), quantite_stock=0)
        pret = self._avant_pose(True, statut=S.PLANIFIE, date_pose_prevue=demain)
        _pose_avec_technicien(self.company, pret, demain)
        # ACHT1902 — « poser » suppose la date confirmée par le client ; sans
        # confirmation, carte et fiche disent « confirmer la pose ».
        from apps.installations import confirmation_pose
        from apps.installations.models import ReponseDatePose
        a_confirmer = self._avant_pose(True, statut=S.PLANIFIE, date_pose_prevue=demain)
        _pose_avec_technicien(self.company, a_confirmer, demain)
        confirmation_pose.enregistrer_reponse(
            pret, demain, canal=ReponseDatePose.Canal.TELEPHONE, par=self.user)
        impaye, devis, client = _receptionne_vendu(self.company, self.user)
        _facture_tout(self.company, devis, client)
        reserve, devis, client = _receptionne_vendu(self.company, self.user)
        _payer(self.company, _facture_tout(self.company, devis, client))
        Reserve.objects.create(company=self.company, installation=reserve,
                               origine='reception', description='Goulotte à reprendre')
        prepare = self._avant_pose(True, bom=[{'produit_id': absent.id, 'quantite': 2}])
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-S4-{next(_seq)}', chantier_origine=prepare,
            fournisseur=Fournisseur.objects.create(company=self.company, nom='Atlas Elec'))
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=bon, produit=absent, quantite=2, prix_achat_unitaire=Decimal('1'))
        cas = (
            ('matériel sur un bon au brouillon', prepare,
             'a_regler', 'Commande de matériel au brouillon, à envoyer',
             'envoyer_commande', 'Envoyer la commande de matériel'),
            ('acompte attendu', self._avant_pose(False),
             'a_surveiller', 'Acompte attendu',
             'demander_acompte', "Demander l'acompte"),
            ('acompte reçu sans matériel',
             self._avant_pose(True, bom=[{'produit_id': absent.id, 'quantite': 2}]),
             'a_regler', 'Acompte reçu, matériel à commander',
             'commander_manques', 'Commander le matériel manquant'),
            ('dossier 82-21 manquant',
             self._avant_pose(True, regime_8221=regime,
                              dossier_statut=Installation.DossierStatut.A_DEPOSER),
             'a_surveiller', 'Acompte reçu, date de pose à fixer, dossier réseau non approuvé',
             'fixer_date_pose', 'Fixer la date de pose'),
            ('pose à confirmer', a_confirmer, 'a_surveiller',
             f'Pose prévue le {jour}, à confirmer avec le client',
             'confirmer_pose', 'Confirmer la pose avec Youssef Bennani'),
            ('prêt à poser', pret, 'tout_va_bien', f'Pose prévue le {jour}',
             'poser', f'Poser le {jour}'),
            ('en cours', self._avant_pose(True, statut=S.EN_COURS, date_pose_prevue=demain),
             'tout_va_bien', 'Pose en cours', 'terminer_pose', 'Terminer la pose'),
            ('installé sans réception', self._avant_pose(True, statut=S.INSTALLE),
             'a_surveiller', 'Installé, réception pas encore faite',
             'fixer_reception', 'Fixer la réception avec le client'),
            ('solde facturé impayé', impaye, 'a_surveiller', 'Solde à encaisser',
             'facturer_etape', 'Solde à encaisser'),
            ('tout payé, réserve ouverte', reserve, 'a_surveiller', '1 réserve ouverte',
             'cloturer', 'Lever les réserves avant de clôturer'),
        )
        for nom, inst, niveau, phrase, cle, titre in cas:
            with self.subTest(nom):
                carte, fiche = self._carte_et_fiche(inst)
                self.assertEqual(carte, {'niveau': niveau, 'libelle': phrase})
                self.assertEqual(fiche['cle'], cle)
                if cle == 'terminer_pose':  # jamais « Écrire sur WhatsApp » pour finir une pose
                    self.assertIsNone(fiche['geste'])
                self.assertEqual(fiche['libelle'], titre)

    def _etat_et_action(self, inst, user):
        """Carte et fiche lues par leurs deux fonctions, pour ``user``."""
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.prochaine_action import preparation_chantier
        carte = cartes_de_la_page([Installation.objects.get(pk=inst.pk)], user)
        fiche = preparation_chantier(Installation.objects.get(pk=inst.pk), user)
        return carte[inst.pk]['etat_carte'], fiche['prochaine_action']

    def _facture_tranche(self, devis, client, cle, nature, statut):
        """La facture de la tranche ``cle``, au montant de l'échéancier."""
        from apps.ventes.selectors import etat_vente
        e = next(x for x in etat_vente(Devis.objects.get(pk=devis.pk))['prochaines_echeances']
                 if x['cle'] == cle)
        ttc = Decimal(e['montant_ttc'])
        ht = (ttc / Decimal('1.2')).quantize(Decimal('0.01'))
        return Facture.objects.create(
            company=self.company, devis=devis, client=client, type_facture=nature,
            statut=statut, reference=f'FAC-S4-{next(_seq)}', cle_tranche=cle,
            libelle=e['libelle'], taux_tva=Decimal('20'), montant_ht=ht,
            montant_tva=ttc - ht, montant_ttc=ttc)

    def test_livraison_due_carte_et_fiche_nomment_la_livraison_pas_le_solde(self):
        """École Al Manar — acompte payé, matériel commandé : l'échéance due
        est la livraison du matériel. Échoue sans la correction : sans jalon
        d'approvisionnement (chantier d'avant ces jalons), la carte disait
        « Solde à encaisser ». Le jalon posé ensuite ne change rien.
        Pas encore facturée : « à facturer » ; émise mais impayée : « à
        encaisser », même phrase des deux côtés. Sans
        ``ventes_voir`` : le mot général, aucune tranche nommée."""
        from apps.installations.models import JalonProjet
        from apps.roles.models import Role
        inst, devis, client = _receptionne_vendu(self.company, self.user)
        Type, Statut = Facture.TypeFacture, Facture.Statut
        self._facture_tranche(devis, client, 'acompte', Type.ACOMPTE, Statut.PAYEE)
        JalonProjet.objects.filter(installation=inst).delete()
        phrase = 'Livraison du matériel à facturer'
        for avec_jalon in (False, True):
            with self.subTest(avec_jalon=avec_jalon):
                if avec_jalon:
                    JalonProjet.objects.create(
                        company=self.company, installation=inst, phase='appro', libelle='Appro',
                        tranche_echeancier='intermediaire', atteint=True)
                carte, fiche = self._etat_et_action(inst, self.user)
                self.assertEqual(carte, {'niveau': 'a_surveiller', 'libelle': phrase})
                self.assertEqual(fiche, {
                    'cle': 'facturer_etape', 'libelle': 'Facturer : Livraison du matériel',
                    'detail': f'{phrase}.', 'geste': 'facturer_etape'})
        self._facture_tranche(devis, client, 'materiel', Type.INTERMEDIAIRE, Statut.EMISE)
        phrase = 'Livraison du matériel à encaisser'
        carte, fiche = self._etat_et_action(inst, self.user)
        self.assertEqual(carte, {'niveau': 'a_surveiller', 'libelle': phrase})
        self.assertEqual((fiche['libelle'], fiche['detail']), (phrase, None))
        sans_ventes = User.objects.create_user(
            username=f'acht1512-sv-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Sans ventes',
                                     permissions=['installation_voir']))
        carte, _fiche = self._etat_et_action(inst, sans_ventes)
        self.assertEqual(carte['libelle'], 'Solde à encaisser')

    def test_la_ligne_d_argent_d_aujourdhui_dit_comme_la_carte(self):
        """Réceptionné, acompte et livraison payés, solde au BROUILLON. Échoue
        sans la correction : la ligne écrivait « À encaisser : Solde », la
        carte « Solde à facturer ». Émis : les deux disent « à encaisser »."""
        inst, devis, client = _receptionne_vendu(self.company, self.user)
        Type, Statut = Facture.TypeFacture, Facture.Statut
        self._facture_tranche(devis, client, 'acompte', Type.ACOMPTE, Statut.PAYEE)
        self._facture_tranche(devis, client, 'materiel', Type.INTERMEDIAIRE, Statut.PAYEE)
        solde = self._facture_tranche(devis, client, 'solde', Type.SOLDE, Statut.BROUILLON)
        for geste, cles in (('à facturer', ['solde']), ('à encaisser', [])):
            with self.subTest(geste=geste):
                carte, _fiche = self._etat_et_action(inst, self.user)
                self.assertEqual(carte['libelle'], f'Solde {geste}')
                r = self.api.get(f'{BASE}aujourdhui/')
                self.assertEqual(r.status_code, 200, r.data)
                ligne, = [x for x in r.data['a_regler'] if x['genre'] == 'a_encaisser']
                self.assertEqual((ligne['etat'], ligne['cles_a_facturer']), (carte, cles))
                self.assertTrue(ligne['detail'].startswith(f'À{geste[1:]} : Solde ('), ligne['detail'])
            Facture.objects.filter(pk=solde.pk).update(statut=Statut.EMISE)

    def test_s7_sans_ventes_voir_la_fiche_ne_nomme_aucune_tranche(self):
        """S7 — rien n'est facturé, le compte n'a pas ``ventes_voir``. Échoue
        sans la correction : la carte disait « Solde à encaisser », la fiche
        « Facturer : Acompte » (première échéance prise à défaut). Avec le
        droit, les deux nomment la même tranche."""
        from apps.roles.models import Role
        inst, _devis, _client = _receptionne_vendu(self.company, self.user)
        sans_ventes = User.objects.create_user(
            username=f'acht1512-s7-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Sans ventes S7',
                                     permissions=['installation_voir']))
        carte, fiche = self._etat_et_action(inst, sans_ventes)
        self.assertEqual(carte['libelle'], 'Solde à encaisser')
        self.assertEqual((fiche['cle'], fiche['libelle'], fiche['detail']),
                         ('facturer_etape', carte['libelle'], None))
        carte, fiche = self._etat_et_action(inst, self.user)
        self.assertEqual((carte['libelle'], fiche['libelle']),
                         ('Acompte à facturer', 'Facturer : Acompte'))

    def test_solde_en_brouillon_carte_fiche_et_argent_disent_a_facturer(self):
        """Réceptionné, acompte et livraison payés, solde au BROUILLON : le
        bloc argent disait « Solde, à facturer » et la prochaine action
        « Solde à encaisser ». Échoue sans la correction. Émis : les deux
        disent « à encaisser » et le bloc argent n'a plus d'échéance."""
        from apps.installations.argent_chantier import argent_du_chantier
        inst, devis, client = _receptionne_vendu(self.company, self.user)
        Type, Statut = Facture.TypeFacture, Facture.Statut
        self._facture_tranche(devis, client, 'acompte', Type.ACOMPTE, Statut.PAYEE)
        self._facture_tranche(devis, client, 'materiel', Type.INTERMEDIAIRE, Statut.PAYEE)
        solde = self._facture_tranche(devis, client, 'solde', Type.SOLDE, Statut.BROUILLON)

        def lire():
            carte, fiche = self._etat_et_action(inst, self.user)
            argent = argent_du_chantier(Installation.objects.get(pk=inst.pk), self.user)
            return carte['libelle'], fiche['libelle'], fiche['detail'], argent['prochaine_echeance']
        carte, titre, detail, echeance = lire()
        self.assertEqual((carte, titre, detail),
                         ('Solde à facturer', 'Facturer : Solde', 'Solde à facturer.'))
        self.assertEqual((echeance['libelle'], echeance['a_facturer']), ('Solde', True))
        Facture.objects.filter(pk=solde.pk).update(statut=Statut.EMISE)
        self.assertEqual(lire(), ('Solde à encaisser', 'Solde à encaisser', None, None))

    def test_a_facturer_ou_a_encaisser_selon_la_facture_de_la_tranche_due(self):
        """La tranche due sans facture émise se facture ; émise et impayée,
        elle s'encaisse. Le titre et la phrase partent du même fait."""
        from apps.installations.prochaine_action import _prochaine
        inst = Installation(statut=Installation.Statut.RECEPTIONNE)
        faits = {'date': None, 'reste_a_payer': True, 'tranche_due': 'Livraison', 'tranche_due_cle': 'materiel',
                 'tranche_a_facturer': False}
        self.assertEqual(_prochaine(inst, faits, True)['libelle'], 'Livraison à encaisser')
        faits['tranche_a_facturer'] = True
        action = _prochaine(inst, faits, True)
        self.assertEqual((action['libelle'], action['detail']),
                         ('Facturer : Livraison', 'Livraison à facturer.'))

    def test_l_acompte_et_la_reception_disent_pourquoi(self):
        """La fiche dit la raison sous le titre, avec les faits de la carte :
        la même pour tous, donc jamais un montant. Échoue sans la correction :
        aucun détail sous « Demander l'acompte » ni « Fixer la réception »."""
        from apps.installations.prochaine_action import _prochaine
        S = Installation.Statut
        jour, il_y_a_8 = datetime.date(2026, 12, 24), datetime.date(2026, 12, 16)
        base = {'jour': jour, 'date': None, 'acompte': False, 'manques': 0, 'etat_materiel': None}
        for inst, faits, attendu in (
                (Installation(statut=S.SIGNE), {}, 'Acompte attendu.'),
                (Installation(statut=S.SIGNE), {'manques': 2}, 'Acompte attendu, 2 articles manquent.'),
                (Installation(statut=S.PLANIFIE), {'date': datetime.date(2026, 12, 28)},
                 'Pose prévue le 28 déc., acompte non reçu.'),
                (Installation(statut=S.INSTALLE), {}, 'Installé, réception pas encore faite.'),
                (Installation(statut=S.INSTALLE, date_pose_reelle=il_y_a_8), {},
                 'Installé depuis 8 jours, réception pas encore faite.'),
                (Installation(statut=S.INSTALLE, date_reception=jour), {}, 'Réception notée le 24 déc.')):
            with self.subTest(attendu):
                for montants in (True, False):
                    action = _prochaine(inst, {**base, **faits}, montants)
                    self.assertEqual(action['detail'], attendu)

    def test_mise_en_service_datee_dite_par_la_carte_et_la_fiche(self):
        """Agdal — chantier installé, mise en service prévue aujourd'hui.
        Échoue sans la correction : la carte disait « Installé, réception pas
        encore faite ». Plus tard : « prévue le X ». Annulée, terminée, passée
        ou déjà faite : la réception, comme avant."""
        from apps.installations.entete_chantier import _jour
        from apps.installations.models import Intervention
        aujourd_hui = timezone.localdate()
        dans_3_jours = aujourd_hui + datetime.timedelta(days=3)
        inst = self._avant_pose(True, statut=Installation.Statut.INSTALLE)
        mes = Intervention.objects.create(
            company=self.company, installation=inst, date_prevue=aujourd_hui,
            type_intervention=Intervention.Type.MISE_EN_SERVICE)

        def verifier(phrase, **champs):
            Intervention.objects.filter(pk=mes.pk).update(**champs)
            carte, fiche = self._carte_et_fiche(inst)
            self.assertEqual(carte, {'niveau': 'tout_va_bien', 'libelle': phrase})
            self.assertEqual(fiche, {'cle': 'mettre_en_service', 'libelle': phrase,
                                     'detail': None, 'geste': 'ouvrir_planning'})

        def verifier_reception():
            carte, fiche = self._carte_et_fiche(inst)
            self.assertEqual(carte['libelle'], 'Installé, réception pas encore faite')
            self.assertEqual(fiche['cle'], 'fixer_reception')
        verifier("Mise en service aujourd'hui")
        verifier(f'Mise en service prévue le {_jour(dans_3_jours)}', date_prevue=dans_3_jours)
        for champs in ({'annulee': True}, {'statut': Intervention.Statut.TERMINEE},
                       {'date_prevue': aujourd_hui - datetime.timedelta(days=1)}):
            with self.subTest(champs):
                avant = Intervention.objects.filter(pk=mes.pk).values(*champs).get()
                Intervention.objects.filter(pk=mes.pk).update(**champs)
                verifier_reception()
                Intervention.objects.filter(pk=mes.pk).update(**avant)
        Installation.objects.filter(pk=inst.pk).update(date_mise_en_service=aujourd_hui)
        verifier_reception()

    def _cle_de_la_carte(self, inst):
        """La clé d'action de la carte, avec les faits lus par sa page (la
        liste sert la phrase et le niveau, pas la clé)."""
        from unittest import mock

        from apps.installations import carte_chantier
        rendus = []
        etape_utile = carte_chantier.etape_utile

        def espion(chantier, faits):
            rendus.append(etape_utile(chantier, faits))
            return rendus[-1]
        with mock.patch.object(carte_chantier, 'etape_utile', espion):
            carte_chantier.cartes_de_la_page([Installation.objects.get(pk=inst.pk)])
        self.assertEqual(len(rendus), 1)
        return rendus[0][0]

    def test_pose_passee_carte_et_fiche_lisent_le_meme_fait(self):
        """Pose sur trois jours dont le premier est passé, chantier pas « En
        cours » : même décision (clé, niveau, phrase) pour la carte et la
        fiche. Échoue sans la correction : la fiche n'avait pas le fait
        ``pose_passee`` et décidait « tout va bien »."""
        from unittest import mock

        from apps.installations import carte_chantier
        from apps.installations.prochaine_action import preparation_chantier
        jour = timezone.localdate()
        hier, demain = (jour + datetime.timedelta(days=n) for n in (-1, 1))
        inst = self._avant_pose(
            True, statut=Installation.Statut.PLANIFIE, date_pose_prevue=hier)
        for d in (hier, jour, demain):
            _pose_avec_technicien(self.company, inst, d)
        rendus = []
        etape_utile = carte_chantier.etape_utile

        def espion(chantier, faits):
            rendus.append(etape_utile(chantier, faits))
            return rendus[-1]
        with mock.patch.object(carte_chantier, 'etape_utile', espion):
            carte_chantier.cartes_de_la_page(
                [Installation.objects.get(pk=inst.pk)], self.user)
            preparation_chantier(Installation.objects.get(pk=inst.pk), self.user)
        phrase = f'Pose prévue le {_jour(hier)}, pas commencée'
        self.assertEqual(rendus, [('poser', 'a_surveiller', phrase)] * 2)
        carte, fiche = self._carte_et_fiche(inst)
        self.assertEqual(carte, {'niveau': 'a_surveiller', 'libelle': phrase})
        self.assertEqual(fiche, {'cle': 'poser', 'libelle': f'Poser le {_jour(jour)}',
                                 'detail': None, 'geste': 'ouvrir_planning'})

    def test_pose_non_confirmee_carte_et_fiche_disent_confirmer_la_pose(self):
        """ACHT1902 — pose datée, équipe, acompte, matériel et dossier acquis,
        date NON confirmée : même clé des deux côtés. Échoue sans la
        correction : la carte rendait « poser », niveau « tout va bien »,
        quand la fiche disait « confirmer la pose ». Le client propose une
        autre date : toujours à confirmer. Confirmée : « poser » partout."""
        from apps.installations import confirmation_pose
        from apps.installations.entete_chantier import _jour
        from apps.installations.models import ReponseDatePose
        Canal = ReponseDatePose.Canal
        demain = timezone.localdate() + datetime.timedelta(days=1)
        autre = demain + datetime.timedelta(days=5)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau en stock', sku=f'S4-{next(_seq)}',
            prix_vente=Decimal('100'), quantite_stock=5)
        inst = self._avant_pose(
            True, statut=Installation.Statut.PLANIFIE, date_pose_prevue=demain,
            bom=[{'produit_id': produit.id, 'quantite': 1}])
        _pose_avec_technicien(self.company, inst, demain)

        def verifier(cle, niveau, phrase, detail):
            carte, fiche = self._carte_et_fiche(inst)
            self.assertEqual(carte, {'niveau': niveau, 'libelle': phrase})
            self.assertEqual(fiche['cle'], cle)
            self.assertEqual(self._cle_de_la_carte(inst), fiche['cle'])
            self.assertEqual(fiche['detail'], detail)
        self.assertTrue(self.api.get(f'{BASE}{inst.pk}/').data['pret_a_poser']['ok'])
        pose = f'Pose prévue le {_jour(demain)}'
        verifier('confirmer_pose', 'a_surveiller', f'{pose}, à confirmer avec le client',
                 'Tout est prêt de notre côté. '
                 f"Pose du {_jour(demain)} : le client n'a pas encore confirmé.")
        confirmation_pose.enregistrer_reponse(
            inst, demain, canal=Canal.LIEN_CLIENT, date_proposee=autre)
        verifier('confirmer_pose', 'a_surveiller',
                 f'{pose}, le client propose plutôt le {_jour(autre)}',
                 f'Pose du {_jour(demain)} : le client propose plutôt le {_jour(autre)}, '
                 'à confirmer avec lui.')
        confirmation_pose.enregistrer_reponse(
            inst, demain, canal=Canal.TELEPHONE, par=self.user)
        verifier('poser', 'tout_va_bien', pose, None)

    def _membre(self, nom):
        from apps.roles.models import Role
        return User.objects.create_user(
            username=f'acht1512-role-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom))

    def test_rappel_au_client_le_bureau_a_le_geste_et_la_route_le_technicien_ni_l_un_ni_l_autre(self):
        """Pose datée, client à confirmer : le geste WhatsApp est servi à qui
        la route ``lien-whatsapp`` répond, rôle par rôle. Échoue sans la
        correction : geste nul pour tous, route 403 au Responsable."""
        from apps.installations import confirmation_pose
        from apps.installations.models import ReponseDatePose
        call_command('init_roles', verbosity=0)
        demain = timezone.localdate() + datetime.timedelta(days=1)
        inst = self._avant_pose(
            True, statut=Installation.Statut.PLANIFIE, date_pose_prevue=demain,
            contact_site_telephone='0612345678')  # sans numéro, la route répond 409
        _pose_avec_technicien(self.company, inst, demain)
        tech = self._membre('Technicien')
        Installation.objects.filter(pk=inst.pk).update(technicien_responsable=tech)
        bureau = [self.api] + [_auth(self._membre(nom)) for nom in (
            'Directeur', 'Administrateur', 'Responsable')]

        def verifier(geste):
            for i, api in enumerate(bureau):
                with self.subTest(bureau=i, geste=geste):
                    _carte, fiche = self._carte_et_fiche(inst, api)
                    self.assertEqual((fiche['cle'], fiche['geste']), ('confirmer_pose', geste))
                    r = api.get(f'{BASE}{inst.pk}/lien-whatsapp/?message=Bonjour')
                    self.assertEqual(r.status_code, 200, r.content)
            _carte, fiche = self._carte_et_fiche(inst, _auth(tech))
            self.assertEqual((fiche['cle'], fiche['geste']), ('confirmer_pose', None))
            r = _auth(tech).get(f'{BASE}{inst.pk}/lien-whatsapp/?message=Bonjour')
            self.assertEqual(r.status_code, 403, r.content)
        verifier('envoyer_rappel_whatsapp')
        # La règle, pour les rôles qui ne lisent pas ce chantier.
        from apps.installations.permissions import peut_ecrire_au_client
        self.assertTrue(peut_ecrire_au_client(self._membre('Technicien responsable')))
        for nom in ('Technicien', 'Utilisateur', 'Viewer', 'Commercial'):
            self.assertFalse(peut_ecrire_au_client(self._membre(nom)), nom)
        self.assertFalse(peut_ecrire_au_client(None))
        # Le client propose une autre date : replanifier, pas rappeler l'ancienne.
        confirmation_pose.enregistrer_reponse(
            inst, demain, canal=ReponseDatePose.Canal.LIEN_CLIENT,
            date_proposee=demain + datetime.timedelta(days=5))
        verifier('replanifier_prevenir')

    def test_client_oppose_aucun_rappel_propose(self):
        """Client opposé au contact : la fiche ne propose plus le rappel que
        la route refuse ; s'il propose lui-même une date, le geste ouvre le
        planning, sans le prévenir. Le témoin est joué avant l'opposition."""
        from apps.installations import confirmation_pose
        from apps.installations.models import ReponseDatePose
        demain = timezone.localdate() + datetime.timedelta(days=1)
        inst = self._avant_pose(
            True, statut=Installation.Statut.PLANIFIE, date_pose_prevue=demain,
            contact_site_telephone='0612345678')
        _pose_avec_technicien(self.company, inst, demain)

        def verifier(geste, statut):
            _carte, fiche = self._carte_et_fiche(inst)
            self.assertEqual((fiche['cle'], fiche['geste']), ('confirmer_pose', geste))
            r = self.api.get(f'{BASE}{inst.pk}/lien-whatsapp/?message=Bonjour')
            self.assertEqual(r.status_code, statut, r.content)
        verifier('envoyer_rappel_whatsapp', 200)
        Lead.objects.filter(pk=inst.lead_id).update(ne_plus_contacter=True)
        verifier(None, 409)
        confirmation_pose.enregistrer_reponse(
            inst, demain, canal=ReponseDatePose.Canal.LIEN_CLIENT,
            date_proposee=demain + datetime.timedelta(days=5))
        verifier('ouvrir_planning', 409)

    def test_la_reponse_du_client_est_la_cinquieme_condition_pour_tous_les_roles(self):
        """« 4 sur 5 » au bureau ET au Technicien (qui lisait « 4 sur 4 »),
        avec les mêmes mots ; ``ok`` (prêt de notre côté) n'en dépend pas. La
        synthèse, elle, ne compte « prêt à poser » que les cinq conditions."""
        from apps.installations import confirmation_pose
        from apps.installations.entete_chantier import _jour
        from apps.installations.models import ReponseDatePose
        call_command('init_roles', verbosity=0)
        jour = timezone.localdate()
        demain, autre = (jour + datetime.timedelta(days=n) for n in (1, 6))
        inst = self._avant_pose(
            True, statut=Installation.Statut.PLANIFIE, date_pose_prevue=demain)
        _pose_avec_technicien(self.company, inst, demain)
        tech = self._membre('Technicien')
        Installation.objects.filter(pk=inst.pk).update(technicien_responsable=tech)

        def verifier(nombre_ok, ok, valeur):
            for api in (self.api, _auth(tech)):
                pret = api.get(f'{BASE}{inst.pk}/').data['pret_a_poser']
                self.assertEqual((pret['ok'], pret['nombre_ok'], pret['total']),
                                 (True, nombre_ok, 5))
                self.assertEqual(pret['points'][-1], {
                    'cle': 'confirmation_client', 'ok': ok,
                    'libelle': 'Le client a confirmé', 'valeur': valeur})
        verifier(3, False, None)  # sans liste de matériel (T7-5)
        contrat = _contrat('chantier_pret_a_poser')['exemple_client_a_confirmer']
        fiche = self.api.get(f'{BASE}{inst.pk}/').data
        self.assertEqual([p['cle'] for p in fiche['pret_a_poser']['points']],
                         [p['cle'] for p in contrat['pret_a_poser']['points']])
        for cle in ('cle', 'geste'):
            self.assertEqual(fiche['prochaine_action'][cle], contrat['prochaine_action'][cle])

        def dans_la_synthese():
            data = self.api.get(f'{BASE}synthese/').data['prets_a_poser']
            return inst.pk in {c['installation_id'] for c in data['chantiers']}
        self.assertFalse(dans_la_synthese())
        Canal = ReponseDatePose.Canal
        confirmation_pose.enregistrer_reponse(
            inst, demain, canal=Canal.LIEN_CLIENT, date_proposee=autre)
        verifier(3, False, f'propose le {_jour(autre)}')
        confirmation_pose.enregistrer_reponse(
            inst, demain, canal=Canal.TELEPHONE, par=self.user)
        verifier(4, True, f'au téléphone · {_jour(jour)}')
        self.assertTrue(dans_la_synthese())

    def test_une_seule_equipe_en_tete_dans_le_bloc_sur_la_carte_et_a_la_reception(self):
        """Chantier posé dont la pose n'a personne : l'en-tête disait « Équipe
        Youssef » et le bloc « équipe à choisir ». Avant la pose, l'équipe d'un
        simple contrôle n'est choisie nulle part."""
        from apps.installations.models import Equipe, Intervention
        S = Installation.Statut
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Youssef')
        jour = timezone.localdate() - datetime.timedelta(days=13)
        dit = _jour(jour)

        def lire(inst):
            fiche = self.api.get(f'{BASE}{inst.pk}/').data
            r = self.api.get(BASE)
            rows = r.data['results'] if isinstance(r.data, dict) else r.data
            reception = self.api.get(f'{BASE}{inst.pk}/reception/').data
            point = _point(fiche['pret_a_poser'], 'date_equipe')
            return ((fiche['equipe_pose'] or {}).get('equipe_nom'), point['valeur'], point['ok'],
                    next(x for x in rows if x['id'] == inst.pk)['equipe_nom'],
                    reception['equipe_nom'])
        nom = equipe.nom
        for libelle, statut, nature, attendu in (
                ('posé, équipe du contrôle', S.INSTALLE, 'controle',
                 (nom, f'{dit} · {nom}', True, nom, nom)),
                ('à poser, contrôle seul', S.PLANIFIE, 'controle',
                 (None, f'{dit} · équipe à choisir', False, None, None)),
                ('à poser, pose sans date avec équipe', S.PLANIFIE, 'pose',
                 (nom, f'{dit} · {nom}', True, nom, nom))):
            inst = self._avant_pose(True, statut=statut, date_pose_prevue=jour)
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention=nature,
                equipe_ref=equipe)
            with self.subTest(libelle):
                self.assertEqual(lire(inst), attendu)
        # Un technicien seul est nommé aussi en tête, pas seulement dans le bloc.
        inst = self._avant_pose(True, statut=S.PLANIFIE, date_pose_prevue=jour)
        _pose_avec_technicien(self.company, inst, jour)
        self.assertEqual(lire(inst), ('Karim Poseur', f'{dit} · Karim Poseur', True,
                                      'Karim Poseur', 'Karim Poseur'))

    def test_facture_impaye_le_mot_pour_tous_le_geste_pour_la_vente(self):
        """Un technicien sans ``ventes_voir`` lit « Solde à encaisser », sans
        montant ni bouton d'argent. Échoue sans la correction : la fiche
        disait « Clôturer le chantier » malgré la facture impayée."""
        call_command('init_roles', verbosity=0)
        from apps.roles.models import Role
        inst, devis, client = _receptionne_vendu(self.company, self.user)
        _facture_tout(self.company, devis, client)
        tech = User.objects.create_user(
            username=f'acht1512-tech-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom='Technicien'))
        Installation.objects.filter(pk=inst.pk).update(technicien_responsable=tech)
        attendu = {'cle': 'facturer_etape', 'libelle': 'Solde à encaisser', 'detail': None}
        for api, geste in ((self.api, 'facturer_etape'), (_auth(tech), None)):
            carte, fiche = self._carte_et_fiche(inst, api)
            self.assertEqual(carte, {'niveau': 'a_surveiller', 'libelle': 'Solde à encaisser'})
            self.assertEqual(fiche, {**attendu, 'geste': geste})


class ComplementsDetailTests(TestCase):
    """Compléments du détail servis par ``entete_chantier.py`` (contrat
    ``chantier_pret_a_poser.json``) : sources réelles, ``null`` sinon."""

    def setUp(self):
        self.company = _company()
        self.user = User.objects.create_user(
            username=f'acht1001-c-{next(_seq)}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = _auth(self.user)
        self.inst, self.devis, self.client_ = _chantier(self.company, self.user)

    def _detail(self, api=None):
        r = (api or self.api).get(f'{BASE}{self.inst.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_cles_servies_egales_au_contrat(self):
        contrat = _contrat('chantier_pret_a_poser')
        Installation.objects.filter(pk=self.inst.pk).update(
            date_pose_fin_prevue=_jour_de_pose() + datetime.timedelta(days=1))
        data = self._detail()
        for exemple in ('exemple', 'exemple_technicien_sans_ventes', 'exemple_vide'):
            attendu = contrat[exemple]
            self.assertLessEqual(set(attendu), set(data), exemple)
            for cle in ('entete', 'client_site', 'retard', 'etat_fiche', 'tickets_sav',
                        'equipements_parc', 'series_chantier'):
                self.assertEqual(set(data[cle]), set(attendu[cle]), (exemple, cle))
            for etape, modele in zip(data['frise'], attendu['frise']):
                self.assertEqual(set(etape), set(modele))
                self.assertEqual(etape['cle'], modele['cle'])
        self.assertEqual(set(data['equipe_pose']), set(contrat['exemple']['equipe_pose']))

    def test_frise_ici_rang_et_dates_reelles_ou_prevues(self):
        from apps.installations.models import InstallationActivity
        InstallationActivity.objects.create(
            company=self.company, installation=self.inst,
            kind=InstallationActivity.Kind.MODIFICATION, field='statut',
            old_value='Matériel commandé', new_value='Planifié')
        Installation.objects.filter(pk=self.inst.pk).update(
            date_signature=datetime.date(2026, 12, 1), date_materiel_commande=None)
        data = self._detail()
        frise = {e['cle']: e for e in data['frise']}
        self.assertEqual(list(frise), [str(s) for s in Installation.STATUT_ORDER])
        self.assertEqual([e['etat'] for e in data['frise']].count('ici'), 1)
        self.assertEqual((data['etape_rang'], data['etape_total']), (3, 7))
        self.assertEqual(frise['signe'], {'cle': 'signe', 'libelle': 'Signé', 'etat': 'fait',
                                          'date': '2026-12-01', 'mention': None})
        self.assertIsNone(frise['materiel_commande']['date'])  # aucune source
        self.assertEqual(frise['planifie']['etat'], 'ici')
        self.assertEqual(frise['planifie']['date'], timezone.localdate().isoformat())
        pose = _jour_de_pose()
        self.assertEqual(frise['en_cours']['date'], pose.isoformat())
        self.assertEqual(frise['en_cours']['mention'], f'prévu {_jour(pose)}')
        self.assertIsNone(frise['receptionne']['date'])
        # ACHT1510 — la condition des deux dernières étapes, sans date.
        self.assertEqual(frise['receptionne']['mention'], 'avec le client')
        self.assertEqual(frise['cloture']['mention'], 'tout est payé')

    def test_acht1520_signe_sans_source_ne_dit_jamais_la_creation(self):
        """ROUGE sans la correction : « Signé » portait la date de création du
        chantier."""
        Installation.objects.filter(pk=self.inst.pk).update(
            date_signature=None, date_creation=datetime.datetime(
                2026, 11, 30, 10, 0, tzinfo=datetime.timezone.utc))
        signe = self._detail()['frise'][0]
        self.assertEqual((signe['cle'], signe['date'], signe['mention']), ('signe', None, None))

    def test_frise_installe_jamais_avant_la_date_de_pose(self):
        """Rejeu R6 (fiche Kasbah) — une fin de pose antérieure à la date de
        pose retenue (pose replanifiée) n'est plus servie : « Installé prévu »
        lit la date de pose, et l'en-tête ne sert aucune fin."""
        pose = _jour_de_pose()
        Installation.objects.filter(pk=self.inst.pk).update(
            date_pose_fin_prevue=pose - datetime.timedelta(days=4))
        data = self._detail()
        installe = {e['cle']: e for e in data['frise']}['installe']
        self.assertEqual((installe['date'], installe['mention']),
                         (pose.isoformat(), f'prévu {_jour(pose)}'))
        self.assertEqual(data['equipe_pose']['date_debut'], pose.isoformat())
        self.assertIsNone(data['equipe_pose']['date_fin'])
        Installation.objects.filter(pk=self.inst.pk).update(
            date_pose_fin_prevue=pose + datetime.timedelta(days=3))
        data = self._detail()
        installe = {e['cle']: e for e in data['frise']}['installe']
        fin = pose + datetime.timedelta(days=3)
        self.assertEqual(installe['mention'], f'prévu {_jour(fin)}')
        self.assertEqual(data['equipe_pose']['date_fin'], fin.isoformat())

    def test_equipe_pose_de_l_intervention_de_pose(self):
        from apps.installations.models import Equipe, Intervention
        data = self._detail()
        pose = _jour_de_pose()
        self.assertEqual(data['equipe_pose'], {'equipe_nom': None, 'date_debut': pose.isoformat(),
                                               'date_fin': None, 'commencee': False, 'jour': None,
                                               'periode': None, 'par_intervention': False})
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            equipe_ref=equipe, date_prevue=pose)
        self.assertEqual(self._detail()['equipe_pose']['equipe_nom'], 'Équipe Hamza')
        Installation.objects.filter(pk=self.inst.pk).update(date_pose_prevue=None)
        Intervention.objects.filter(installation=self.inst).delete()
        self.assertIsNone(self._detail()['equipe_pose'])

    def test_pose_commencee_son_premier_jour_et_le_jour_de_la_carte(self):
        """Pose du 23 au 26, on est le 2e jour : la fiche servait la
        prochaine journée comme date de pose. Échoue sans la correction.
        Un jour sans pose : le début reste, aucun « jour N »."""
        from apps.installations.models import Intervention
        jour = timezone.localdate()
        j = [jour + datetime.timedelta(days=n) for n in (-1, 0, 1, 2)]
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.EN_COURS, date_pose_prevue=j[0], date_pose_fin_prevue=None)
        # L'arrivée du premier jour est pointée : c'est lui le début servi.
        poses = [Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            arrivee_site_le=timezone.now() - datetime.timedelta(days=1) if d == j[0] else None,
            date_prevue=d, statut='terminee' if d == j[0] else 'a_preparer') for d in j]

        def lire():
            data = self._detail()
            r = self.api.get(BASE)
            rows = r.data['results'] if isinstance(r.data, dict) else r.data
            carte = next(x for x in rows if x['id'] == self.inst.pk)['etat_carte']['libelle']
            reception = self.api.get(f'{BASE}{self.inst.pk}/reception/').data
            self.assertEqual(reception['date_pose'], data['equipe_pose']['date_debut'])
            self.assertEqual(data['date_pose'], data['equipe_pose']['date_debut'])
            self.assertEqual(next(x for x in rows if x['id'] == self.inst.pk)['date_pose'],
                             data['date_pose'])
            self.assertTrue(_point(data['pret_a_poser'], 'date_equipe')['valeur'].startswith(
                f'{j[0].day} '))
            return data['equipe_pose'], carte
        attendu = {'equipe_nom': None, 'date_debut': j[0].isoformat(),
                   'date_fin': j[3].isoformat(), 'commencee': True, 'periode': None,
                   'par_intervention': True}
        pose, carte = lire()
        self.assertEqual(pose, {**attendu, 'jour': {'n': 2, 'total': 4}})
        self.assertTrue(carte.startswith('Pose jour 2 sur 4'), carte)
        contrat = _contrat('chantier_pret_a_poser')['exemple_pose_commencee']['equipe_pose']
        self.assertEqual(set(pose), set(contrat))
        self.assertEqual(set(pose['jour']), set(contrat['jour']))
        Intervention.objects.filter(pk=poses[1].pk).delete()
        self.assertEqual(lire()[0], {**attendu, 'jour': None})

    def test_pose_finie_sur_trois_jours_une_seule_periode_partout(self):
        """Pose faite sur trois jours, chantier installé. Échoue sans la
        correction : l'en-tête et la carte disaient le dernier jour, la frise
        et le client le premier. Fin prévue plus tardive : jamais dite."""
        from apps.installations.models import Intervention
        from apps.installations.periode_pose import phrase_de_periode
        J = datetime.date
        self.assertEqual(phrase_de_periode(J(2026, 12, 10), J(2026, 12, 12)), 'pose du 10 au 12 déc.')
        self.assertEqual(phrase_de_periode(J(2026, 11, 30), J(2026, 12, 2)),
                         'pose du 30 nov. au 2 déc.')
        self.assertEqual(phrase_de_periode(J(2026, 12, 12), None), 'pose le 12 déc.')
        jour = timezone.localdate()
        jours = [jour - datetime.timedelta(days=n) for n in (12, 11, 10)]
        premier, dernier = jours[0].isoformat(), jours[2].isoformat()
        poses = [Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            arrivee_site_le=timezone.now() - (jour - d),
            date_prevue=d, statut='terminee') for d in jours]
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.INSTALLE, date_pose_prevue=jours[0], duree_pose_jours=2,
            date_pose_fin_prevue=jours[2] + datetime.timedelta(days=4), date_pose_reelle=jour)
        phrase = phrase_de_periode(jours[0], jours[2])
        fiche = self._detail()
        pose = fiche['equipe_pose']
        self.assertEqual((pose['date_debut'], pose['date_fin'], pose['periode'], pose['commencee']),
                         (premier, dernier, phrase, False))
        self.assertEqual(fiche['date_pose'], premier)
        etape = next(e for e in fiche['frise'] if e['cle'] == 'en_cours')
        self.assertEqual((etape['date'], etape['mention']),
                         (premier, f"jusqu'au {_jour(jours[2])}"))
        r = self.api.get(BASE)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        self.assertEqual(next(x for x in rows if x['id'] == self.inst.pk)['date_pose'], premier)
        reception = self.api.get(f'{BASE}{self.inst.pk}/reception/').data
        self.assertEqual((reception['date_pose'], reception['date_pose_fin']), (premier, dernier))
        jeton = poses[2].ensure_lien_client_token()
        public = APIClient().get(f'/api/django/public/installations/intervention/{jeton}/')
        self.assertEqual(public.status_code, 200, public.content)
        for client in (self.api.get(f'{BASE}{self.inst.pk}/suivi-client/').json(),
                       public.json()['suivi_client']):
            self.assertEqual(
                [client['pose'][c] for c in ('date_debut', 'date_fin', 'periode', 'duree_jours')],
                [premier, dernier, phrase, 3])
            self.assertEqual(next(e['date'] for e in client['etapes'] if e['cle'] == 'en_cours'),
                             premier)

    def test_m3_etape_en_cours_au_premier_jour_de_pose_partout(self):
        """M3 — pose commencée il y a trois jours, « En cours » cliqué
        aujourd'hui. Échoue sans la correction : la frise de la fiche datait
        l'étape du clic noté au journal, l'en-tête et la page du client du
        premier jour de pose. Installé ensuite, la date reste ; sans aucune
        pose datée, le clic n'est jamais une source."""
        from apps.installations.models import InstallationActivity, Intervention
        from apps.installations.suivi_client import suivi_client
        jour = timezone.localdate()
        premier = jour - datetime.timedelta(days=3)

        def poser(**champs):
            Installation.objects.filter(pk=self.inst.pk).update(**champs)

        def en_cours(etapes):
            return next(e['date'] for e in etapes if e['cle'] == 'en_cours')
        poser(statut=Installation.Statut.EN_COURS, date_pose_prevue=premier,
              date_pose_fin_prevue=None, date_materiel_commande=None,
              date_signature=premier - datetime.timedelta(days=20))
        for date, statut in ((premier, 'terminee'), (jour, 'a_preparer')):
            Intervention.objects.create(
                company=self.company, installation=self.inst, type_intervention='pose',
                arrivee_site_le=timezone.now() - (jour - date) if statut == 'terminee' else None,
                date_prevue=date, statut=statut)
        InstallationActivity.objects.create(
            company=self.company, installation=self.inst,
            kind=InstallationActivity.Kind.MODIFICATION, field='statut',
            new_value=str(Installation.Statut.EN_COURS.label))
        data = self._detail()
        client = suivi_client(Installation.objects.get(pk=self.inst.pk))
        self.assertEqual(
            [en_cours(data['frise']), data['equipe_pose']['date_debut'],
             client['pose']['date_debut'], en_cours(client['etapes'])],
            [premier.isoformat()] * 4)
        poser(statut=Installation.Statut.INSTALLE)
        client = suivi_client(Installation.objects.get(pk=self.inst.pk))
        self.assertEqual([en_cours(self._detail()['frise']), en_cours(client['etapes'])],
                         [premier.isoformat()] * 2)
        Intervention.objects.filter(installation=self.inst).delete()
        poser(statut=Installation.Statut.EN_COURS, date_pose_prevue=None)
        self.assertIsNone(en_cours(self._detail()['frise']))

    def test_signe_lit_l_acceptation_du_devis_sans_date_de_signature(self):
        Installation.objects.filter(pk=self.inst.pk).update(date_signature=None)
        Devis.objects.filter(pk=self.inst.devis_id).update(
            date_acceptation=datetime.date(2026, 11, 20))
        self.assertEqual(self._detail()['frise'][0]['date'], '2026-11-20')

    def test_entete_resume_materiel_depuis_la_nomenclature(self):
        from apps.stock.models import Categorie, Produit
        self.assertIsNone(self._detail()['entete']['resume_materiel'])  # bom vide
        cat_p = Categorie.objects.create(company=self.company, nom='PV', type_equipement='panneau')
        cat_o = Categorie.objects.create(company=self.company, nom='Ond', type_equipement='onduleur')
        panneau = Produit.objects.create(company=self.company, nom='Panneau', categorie=cat_p,
                                         sku=f'P-C-{next(_seq)}', prix_vente=Decimal('1500'))
        onduleur = Produit.objects.create(company=self.company, nom='Onduleur', categorie=cat_o,
                                          sku=f'O-C-{next(_seq)}', prix_vente=Decimal('9000'))
        Installation.objects.filter(pk=self.inst.pk).update(
            puissance_installee_kwc=Decimal('6.96'), site_ville='Casablanca',
            type_installation=Installation.TypeInstallation.RESIDENTIEL,
            bom=[{'produit_id': panneau.id, 'quantite': 12},
                 {'produit_id': onduleur.id, 'quantite': 1}])
        entete = self._detail()['entete']
        self.assertEqual(entete['resume_materiel'], '12 panneaux · 6,96 kWc · 1 onduleur')
        self.assertEqual((entete['ville'], entete['type_libelle']), ('Casablanca', 'Résidentiel'))
        self.assertEqual(entete['client'], 'Youssef Bennani')

    def test_acht1510_puissance_de_l_onduleur_lue_sur_sa_fiche(self):
        from apps.stock.models import Categorie, FicheTechnique, Produit
        cat = Categorie.objects.create(company=self.company, nom='Ond', type_equipement='onduleur')

        def onduleur(nom, kw=None):
            p = Produit.objects.create(company=self.company, nom=nom, categorie=cat,
                                       sku=f'KW-{next(_seq)}', prix_vente=Decimal('9000'))
            if kw is not None:
                FicheTechnique.objects.create(company=self.company, produit=p,
                                              type_fiche='onduleur', ond_ac_kw=Decimal(kw))
            return p

        def entete(*lignes):
            Installation.objects.filter(pk=self.inst.pk).update(
                puissance_installee_kwc=None,
                bom=[{'produit_id': p.id, 'quantite': q} for p, q in lignes])
            e = self._detail()['entete']
            return e['resume_materiel'], e['onduleur_kw']
        six, inconnu = onduleur('Onduleur A', '6'), onduleur('Onduleur B')
        self.assertEqual(entete((six, 1)), ('1 onduleur 6 kW', 6))
        self.assertEqual(entete((six, 2)), ('2 onduleurs 12 kW au total', 12))
        self.assertEqual(entete((six, 1), (inconnu, 1)), ('2 onduleurs', None))

    def test_entete_une_batterie_rangee_dans_onduleurs_n_est_pas_un_onduleur(self):
        """Rejeu C5 — le catalogue démo range « Batterie 5 kWh » dans la
        catégorie « Onduleurs » : le résumé classe par le RÔLE du produit
        (rôle déclaré, puis famille de catégorie, puis mots-clés — la règle du
        devis), jamais par la seule catégorie."""
        from apps.stock.models import Categorie, Produit
        cat_o = Categorie.objects.create(company=self.company, nom='Onduleurs',
                                         type_equipement='onduleur')

        def produit(nom, **kw):
            return Produit.objects.create(company=self.company, nom=nom, categorie=cat_o,
                                          sku=f'C5-{next(_seq)}', prix_vente=Decimal('100'), **kw)
        batterie = produit('Batterie 5 kWh')
        hybride = produit('Onduleur hybride 5 kW')
        declare = produit('Huawei SUN2000-5KTL', role_devis='onduleur_reseau')
        Installation.objects.filter(pk=self.inst.pk).update(
            bom=[{'produit_id': batterie.id, 'quantite': 2},
                 {'produit_id': hybride.id, 'quantite': 1},
                 {'produit_id': declare.id, 'quantite': 1}])
        self.assertEqual(self._detail()['entete']['resume_materiel'], '2 onduleurs')

    def test_client_site_telephone_seulement_avec_client_pii_voir(self):
        from apps.roles.models import Role
        Installation.objects.filter(pk=self.inst.pk).update(
            contact_site_telephone='+212600000000', site_adresse='14, rue des Orangers',
            site_ville='Casablanca', acces_instructions='Portail vert')
        site = self._detail()['client_site']
        self.assertEqual(site['telephone'], '+212600000000')
        self.assertEqual(site['adresse'], '14, rue des Orangers, Casablanca')
        self.assertEqual(site['acces'], 'Portail vert')
        self.assertTrue(site['itineraire_possible'])
        self.assertIsNone(site['suivi_par'])  # ACHT1410 : le lead n'a pas de commercial
        self.assertIsNone(site['suivi_par_telephone'])
        self.inst.refresh_from_db()
        # ACHT1410 — le commercial du lead lié est servi (nom complet).
        commercial = User.objects.create_user(
            username=f'acht1410-{next(_seq)}', password='x',
            company=self.company, first_name='Salma', last_name='Idrissi')
        Installation.objects.filter(pk=self.inst.pk).update(lead_id=self.devis.lead_id)
        Lead.objects.filter(pk=self.devis.lead_id).update(owner=commercial)
        self.assertEqual(self._detail()['client_site']['suivi_par'], 'Salma Idrissi')
        # ACHT1502 — son téléphone : null tant que le compte n'en porte pas.
        from apps.installations.entete_chantier import conseiller_du_chantier
        self.assertIsNone(self._detail()['client_site']['suivi_par_telephone'])
        User.objects.filter(pk=commercial.pk).update(phone_number='+212661000000')
        self.assertEqual(self._detail()['client_site']['suivi_par_telephone'], '+212661000000')
        self.inst.refresh_from_db()
        self.assertEqual(conseiller_du_chantier(self.inst), {
            'prenom': 'Salma', 'nom': 'Salma Idrissi', 'telephone': '+212661000000'})
        # D-CHL5-25 — un commercial sans prénom ni nom : son courriel, jamais l'identifiant.
        User.objects.filter(pk=commercial.pk).update(
            first_name='', last_name='', email='salma@example.invalid')
        self.assertEqual(self._detail()['client_site']['suivi_par'], 'salma@example.invalid')
        role = Role.objects.create(company=self.company, nom='Sans PII',
                                   permissions=['installation_voir'])
        sans = User.objects.create_user(
            username=f'acht1001-np-{next(_seq)}', password='x',
            company=self.company, role=role)
        self.inst.technicien_responsable = sans
        self.inst.save(update_fields=['technicien_responsable'])
        self.assertIsNone(self._detail(_auth(sans))['client_site']['telephone'])

    def test_acht1501_civilite_du_lead_servie_et_devant_le_nom(self):
        """ACHT1501 — la civilité vient du lead lié ; non saisie : ``null`` et
        le nom seul (jamais un genre supposé) ; jamais devant un simple
        contact du site ; ``salutation_client`` sert la page publique."""
        from apps.installations.entete_chantier import salutation_client
        Installation.objects.filter(pk=self.inst.pk).update(lead_id=self.devis.lead_id)
        site = self._detail()['client_site']
        self.assertIsNone(site['civilite'])
        self.assertEqual(site['nom'], 'Youssef Bennani')
        self.inst.refresh_from_db()
        self.assertEqual(salutation_client(self.inst)['appel'], 'Youssef')
        Lead.objects.filter(pk=self.devis.lead_id).update(civilite='M.')
        site = self._detail()['client_site']
        self.assertEqual((site['civilite'], site['nom']), ('M.', 'M. Youssef Bennani'))
        self.assertEqual(self._detail()['entete']['client'], 'Youssef Bennani')
        self.assertEqual(salutation_client(self.inst), {
            'civilite': 'M.', 'prenom': 'Youssef', 'nom': 'Bennani', 'appel': 'M. Bennani'})
        # Sans fiche client : le contact du site ne reçoit pas la civilité du lead.
        Installation.objects.filter(pk=self.inst.pk).update(
            client=None, contact_site_nom='Gardien Hassan')
        site = self._detail()['client_site']
        self.assertEqual((site['civilite'], site['nom']), ('M.', 'Gardien Hassan'))
        self.inst.refresh_from_db()
        self.assertIsNone(salutation_client(self.inst)['appel'])

    def test_peut_modifier_suit_la_regle_des_ecritures(self):
        """Rejeu N2 — ``peut_modifier`` (détail) dit si CE compte peut écrire
        CE chantier, par la règle même du PATCH : le responsable oui ; le
        technicien affecté lit la fiche (200) mais son PATCH répond 404 —
        la clé dit non, l'écran ne propose pas « Mettre à jour »."""
        from apps.installations.models import Intervention
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        self.assertIs(self._detail()['peut_modifier'], True)
        r = self.api.patch(f'{BASE}{self.inst.id}/', {'notes': 'ok'},
                           format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIs(r.data['peut_modifier'], True)
        role = Role.objects.create(company=self.company, nom='Technicien',
                                   permissions=list(TECHNICIEN_PERMISSIONS))
        tech = User.objects.create_user(
            username=f'acht1001-t-{next(_seq)}', password='x',
            company=self.company, role=role)
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user, technicien=tech)
        self.assertIs(self._detail(_auth(tech))['peut_modifier'], False)
        # ACHT1426 — le Technicien est refusé AVANT la recherche de l'objet :
        # 403 nommé (« Seul le bureau modifie la fiche du chantier. »).
        r = _auth(tech).patch(f'{BASE}{self.inst.id}/', {'notes': 'x'},
                              format='json')
        self.assertEqual(r.status_code, 403)
        # ACHT1432 — responsable du chantier : toujours pas de fiche, mais
        # les cases de terrain restent ouvertes (`peut_remplir`).
        self.inst.technicien_responsable = tech
        self.inst.save(update_fields=['technicien_responsable'])
        data = self._detail(_auth(tech))
        self.assertIs(data['peut_modifier'], False)
        self.assertIs(data['peut_remplir'], True)
        self.assertIs(self._detail()['peut_remplir'], True)
        rows = self.api.get(BASE).data
        rows = rows['results'] if isinstance(rows, dict) else rows
        # ACHT1426 — la LISTE sert `peut_modifier` (garde du compte seule),
        # jamais `peut_remplir` (calcul par chantier).
        self.assertIs(rows[0]['peut_modifier'], True)
        self.assertNotIn('peut_remplir', rows[0])
        rows = _auth(tech).get(BASE).data
        rows = rows['results'] if isinstance(rows, dict) else rows
        self.assertTrue(rows)
        self.assertEqual({r['peut_modifier'] for r in rows}, {False})


class AcompteEnLotTests(TestCase):
    """ACHT1991 — l'« acompte attendu » lu une fois pour toute la liste :
    même verdict que la lecture par devis, requêtes CONSTANTES."""

    def setUp(self):
        self.company = _company()
        self.user = User.objects.create_user(
            username=f'acht1991-{next(_seq)}', password='x',
            role_legacy='responsable', company=self.company)

    def _requetes(self, devis):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from apps.ventes.selectors import acomptes_payes_par_devis
        frais = list(Devis.objects.filter(pk__in=[d.pk for d in devis]))
        with CaptureQueriesContext(connection) as ctx:
            out = acomptes_payes_par_devis(frais)
        return out, len(ctx.captured_queries)

    def test_meme_verdict_que_par_devis_et_requetes_constantes(self):
        from apps.ventes.selectors import acompte_paye_pour_devis
        lots = [_chantier(self.company, self.user) for _ in range(3)]
        _acompte_paye(self.company, lots[0][1], lots[0][2])
        devis = [d for _, d, _ in lots]
        out, n_trois = self._requetes(devis)
        for d in devis:
            self.assertEqual(out[d.pk], acompte_paye_pour_devis(d.pk, self.company.pk))
        self.assertEqual([out[d.pk] for d in devis], [True, False, False])
        _, n_un = self._requetes(devis[:1])
        self.assertEqual(n_trois, n_un)

    def test_echeances_servent_le_type_de_facture(self):
        from apps.ventes.selectors import etat_vente
        _, devis, _ = _chantier(self.company, self.user)
        types = {str(v) for v in Facture.TypeFacture.values}
        for e in etat_vente(devis, self.user)['prochaines_echeances']:
            self.assertIn('type', e)
            self.assertIn(e['type'], types)


class ManqueDejaPrepareTests(SimpleTestCase):
    """« À régler maintenant » : tout tient déjà sur un bon au brouillon."""

    def test_le_geste_envoie_le_bon_sans_en_refaire_un(self):
        from types import SimpleNamespace as NS

        from apps.installations import synthese_chantiers as sc
        fassi = NS(pk=81, reference='CH-FASSI', client=None, site_ville='Fès',
                   statut=Installation.Statut.PLANIFIE)
        prete, = sc._a_regler({'retards': [], '_manquants': [fassi]}, [fassi],
                              {81: {'manques': 2, 'commande_prete': True}}, True, datetime.date(2026, 12, 26))
        self.assertEqual((prete['bouton'], prete['geste'], prete['detail']), (
            'Envoyer la commande', 'envoyer_commande', 'Commande de matériel au brouillon, à envoyer.'))


class LigneArgentSansBaseTests(SimpleTestCase):
    """Les mots de la ligne d'argent d'Aujourd'hui, sans base."""

    def _ligne(self, a_emettre):
        from apps.installations.synthese_chantiers import _ligne_argent
        chantier = Installation(pk=7, reference='CHT-7', statut=Installation.Statut.RECEPTIONNE)
        tranches = [{'cle': 'solde', 'libelle': 'Solde', 'montant_ttc': '10000.00'},
                    {'cle': 'materiel', 'libelle': 'Livraison', 'montant_ttc': None}]
        ligne = _ligne_argent(chantier, tranches, {}, a_emettre)
        detail = ligne['detail'].replace('\u202f', ' ').replace('\xa0', ' ')
        return detail, ligne['etat']['libelle'], ligne['cles_a_facturer']

    def test_chaque_tranche_dans_ses_mots(self):
        self.assertEqual(self._ligne(()), (
            'À encaisser : Solde (10 000 DH), Livraison.', 'Solde à encaisser', []))
        self.assertEqual(self._ligne({'solde', 'materiel'}), (
            'À facturer : Solde (10 000 DH), Livraison.', 'Solde à facturer', ['solde', 'materiel']))
        self.assertEqual(self._ligne({'solde'}), (
            'À encaisser : Livraison. À facturer : Solde (10 000 DH).', 'Solde à facturer', ['solde']))
