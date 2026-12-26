"""Nouveau fichier car : module neuf ``materiel_chantiers.py`` (ACHT1320).

``GET chantiers/materiel/`` : clés du contrat, aucune clé de prix, manque
compté depuis le besoin, bons ENVOYÉS seuls, nomenclature vide dite, fenêtre
bornée (nombre de requêtes), cloisonnement société.

Run :
    python manage.py test apps.installations.tests_materiel_chantiers -v2
"""
import json
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.installations import materiel_chantiers
from apps.installations.models import Installation
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock.models import (
    BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur, Produit,
)

User = get_user_model()
URL = '/api/django/installations/chantiers/materiel/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantiers_materiel.json').read_text(encoding='utf-8'))
PRIX = ('prix', 'marge', 'montant', 'cout')


def _cles(o):
    if isinstance(o, dict):
        for k, v in o.items():
            yield k
            yield from _cles(v)
    elif isinstance(o, list):
        for v in o:
            yield from _cles(v)


class MaterielChantiersTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Materiel', slug='materiel-1320')
        role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Administrateur']))
        self.admin = User.objects.create_user(
            username='admin-1320', password='x', company=self.company, role=role)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')
        self.four = Fournisseur.objects.create(company=self.company, nom='Atlas Elec')
        self.coffret = Produit.objects.create(
            company=self.company, nom='Coffret AC', sku='COF-1320',
            prix_vente=Decimal('900'), prix_achat=Decimal('500'),
            quantite_stock=0, fournisseur=self.four)
        self.cable = Produit.objects.create(
            company=self.company, nom='Câble 6', sku='CAB-1320',
            prix_vente=Decimal('10'), prix_achat=Decimal('5'), quantite_stock=100)
        self.demain = date.today() + timedelta(days=2)

    def _chantier(self, ref, bom, pose=None, statut=Installation.Statut.SIGNE):
        return Installation.objects.create(
            company=self.company, reference=ref, statut=statut,
            date_pose_prevue=pose, bom=bom)

    def _bom(self, coffret=1, cable=10):
        return [{'produit_id': self.coffret.id, 'designation': 'Coffret',
                 'quantite': float(coffret)},
                {'produit_id': self.cable.id, 'designation': 'Câble',
                 'quantite': float(cable)}]

    def _get(self):
        r = self.api.get(URL)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        return r.data

    def _cinq_lignes(self, ref, en_route=2, statut=Installation.Statut.SIGNE):
        """5 lignes au catalogue : les ``en_route`` dernières sont à stock nul,
        couvertes par un bon ENVOYÉ ; plus une ligne libre, jamais comptée."""
        produits = [Produit.objects.create(
            company=self.company, nom=f'{ref} article {i}', sku=f'{ref}-{i}',
            prix_vente=Decimal('10'), quantite_stock=0 if i >= 5 - en_route else 50)
            for i in range(5)]
        inst = self._chantier(
            ref, [{'produit_id': p.id, 'designation': p.nom, 'quantite': 2.0} for p in produits]
            + [{'produit_id': None, 'designation': 'Ligne libre', 'quantite': 1.0}], statut=statut)
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-{ref}', fournisseur=self.four,
            statut=BonCommandeFournisseur.Statut.ENVOYE, chantier_origine=inst)
        for p in produits[5 - en_route:]:
            LigneBonCommandeFournisseur.objects.create(
                bon_commande=bon, produit=p, quantite=2, prix_achat_unitaire=Decimal('5'))
        return inst

    def test_cles_du_contrat_aucun_prix_manque_compte_depuis_le_besoin(self):
        self._chantier('CH-M-1', self._bom(), pose=self.demain)
        data = self._get()
        self.assertEqual(set(data), set(CONTRAT['exemple']))
        self.assertEqual(set(data['chantiers'][0]), set(CONTRAT['exemple']['chantiers'][0]))
        self.assertEqual(set(data['a_commander'][0]), set(CONTRAT['exemple']['a_commander'][0]))
        for cle in _cles(data):
            self.assertFalse(any(p in cle for p in PRIX), cle)
        ch = data['chantiers'][0]
        self.assertEqual((ch['etat'], ch['geste']), ('a_commander', 'commander_manques'))
        self.assertEqual((ch['articles_ok'], ch['articles_total']), (1, 2))
        self.assertEqual(ch['manque'], [{'designation': 'Coffret AC', 'quantite': 1, 'unite': 'unité'}])
        self.assertEqual(data['manques_a_commander']['articles'], 1)
        self.assertEqual(data['a_commander'][0]['fournisseur_nom'], 'Atlas Elec')
        self.assertEqual(data['poses_7_jours']['avec_manque'], 1)

    def test_seul_un_bon_envoye_met_en_attente_de_livraison(self):
        c = self._chantier('CH-M-2', self._bom())
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-M-1', fournisseur=self.four,
            statut=BonCommandeFournisseur.Statut.BROUILLON, chantier_origine=c,
            date_livraison_prevue=date(2026, 12, 22))
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=bon, produit=self.coffret, quantite=1,
            prix_achat_unitaire=Decimal('500'))
        data = self._get()
        ch = data['chantiers'][0]
        # Le manque reste dit ; le geste mène au bon déjà préparé, il n'en refait pas un.
        self.assertEqual((ch['etat'], ch['ligne_etat'], ch['geste']),
                         ('a_commander', 'Commande au brouillon, à envoyer', 'envoyer_commande'))
        carte = self.api.get(f'/api/django/installations/chantiers/?search={c.reference}').data['results'][0]
        self.assertEqual(carte['action'], {'libelle': 'Commande à envoyer', 'geste': 'envoyer_commande'})
        self.assertTrue(carte['materiel_resume']['commande_prete'])
        self.assertEqual([(a['quantite'], a['au_brouillon']) for a in data['a_commander']], [(1, 1)])
        bon.statut = BonCommandeFournisseur.Statut.ENVOYE
        bon.save()
        data = self._get()
        self.assertEqual(data['chantiers'][0]['etat'], 'en_route')
        self.assertEqual(data['chantiers'][0]['livraison_prevue'], '2026-12-22')
        self.assertEqual(data['en_attente_livraison']['nombre'], 1)

    def test_en_attente_de_livraison_client_oppose_sans_geste_de_contact(self):
        """Client opposé au contact : l'attente est dite, « Donner des
        nouvelles » n'est pas offert ; opposition levée : il l'est."""
        from apps.crm.models import Lead
        lead = Lead.objects.create(
            company=self.company, nom='Opposé', ne_plus_contacter=True)
        c = self._chantier('CH-M-OPP', self._bom())
        Installation.objects.filter(pk=c.pk).update(lead=lead)
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-M-OPP', fournisseur=self.four,
            statut=BonCommandeFournisseur.Statut.ENVOYE, chantier_origine=c)
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=bon, produit=self.coffret, quantite=1,
            prix_achat_unitaire=Decimal('500'))
        ligne = self._get()['chantiers'][0]
        self.assertEqual((ligne['etat'], ligne['geste']), ('en_route', None))
        Lead.objects.filter(pk=lead.pk).update(ne_plus_contacter=False)
        ligne = self._get()['chantiers'][0]
        self.assertEqual((ligne['etat'], ligne['geste']), ('en_route', 'donner_nouvelles'))

    def test_nomenclature_vide_est_dite_pas_complete(self):
        self._chantier('CH-M-3', [], pose=self.demain)
        data = self._get()
        self.assertEqual(data['chantiers'][0]['etat'], 'sans_nomenclature')
        self.assertIsNone(data['chantiers'][0]['articles_total'])
        self.assertEqual(data['complets']['nombre'], 0)
        self.assertEqual(data['poses_7_jours']['prets'], 0)

    def test_complet_sans_acompte_n_est_pas_dit_pret_a_poser(self):
        """ACHT1425 — rejeu C6 : matériel complet et date fixée, mais la fiche
        dit « pas prêt » (aucun acompte) : l'écran Matériel ne dit pas « prêt
        à poser » et l'onglet Matériel du chantier rend le même verdict."""
        inst = self._chantier('CH-M-P', [{'produit_id': self.cable.id,
                                          'designation': 'Câble', 'quantite': 10.0}],
                              pose=self.demain)
        ligne = self._get()['chantiers'][0]
        fiche = self.api.get(f'/api/django/installations/chantiers/{inst.pk}/').data
        appro = self.api.get(
            f'/api/django/installations/chantiers/{inst.pk}/approvisionnement/').data
        self.assertEqual(ligne['etat'], 'complet')
        self.assertFalse(fiche['pret_a_poser']['ok'])
        self.assertEqual(appro['resume']['pret_a_poser'], fiche['pret_a_poser']['ok'])
        self.assertNotIn('prêt à poser', ligne['ligne_etat'])

    def test_inconnus_sont_null(self):
        self._chantier('CH-M-4', self._bom(coffret=0), statut=Installation.Statut.SIGNE)
        ch = self._get()['chantiers'][0]
        # Lot 2, cohérence 1 : sans devis, aucun acompte → pas « prêt à poser ».
        self.assertEqual((ch['etat'], ch['geste']), ('complet', None))
        self.assertEqual(ch['ligne_etat'], "Complet, attend l'acompte")
        for k in ('date_pose', 'equipe', 'livraison_prevue', 'note'):
            self.assertIsNone(ch[k], k)

    def test_deja_sur_chantier_jour_n_sur_m_regle_unique(self):
        """Lot 2, cohérence 7 — même scénario que la synthèse et « Ma
        journée » : pose sur 3 jours dès J-2, poses J-2 et J (J-1 sans pose)
        → 2 sur 3 par ``jour_sur_total`` (le calcul calendaire propre au
        Matériel disait autre chose, ou rien sans date de fin)."""
        from django.utils import timezone

        from apps.installations.models import Intervention
        today = timezone.localdate()
        inst = Installation.objects.create(
            company=self.company, reference='CH-M-C7', statut=Installation.Statut.EN_COURS,
            date_pose_prevue=today - timedelta(days=2), duree_pose_jours=3, bom=self._bom())
        for jour in (today - timedelta(days=2), today):
            Intervention.objects.create(company=self.company, installation=inst,
                                        type_intervention='pose', date_prevue=jour)
        pose = self._get()['deja_sur_chantier'][0]
        self.assertEqual((pose['jour'], pose['jours_total']), (2, 3))

    def test_jour_n_sur_m_a_23h30_le_meme_que_ma_journee(self):
        """23 h 30 au Maroc, fuseau actif du serveur déjà au lendemain : Matériel
        et « Ma journée » lisent le jour de Casablanca et disent « 2 sur 4 »."""
        from datetime import datetime, timezone as tz

        from django.utils import timezone

        from apps.installations.models import Intervention
        inst = Installation.objects.create(
            company=self.company, reference='CH-M-2330', statut=Installation.Statut.EN_COURS,
            date_pose_prevue=date(2026, 12, 21), duree_pose_jours=4, bom=self._bom())
        for n in range(4):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=date(2026, 12, 21 + n), technicien=self.admin)
        instant = datetime(2026, 12, 22, 23, 30, tzinfo=tz.utc)
        with mock.patch('core.dates.timezone.now', return_value=instant), \
                timezone.override('Asia/Tokyo'):
            materiel = self._get()
            journee = self.api.get('/api/django/installations/interventions/ma-tournee/').data
        pose = materiel['deja_sur_chantier'][0]
        self.assertEqual((materiel['date'], pose['jour'], pose['jours_total']),
                         ('2026-12-22', 2, 4))
        self.assertEqual((journee['date'], journee['stops'][0]['jour_chantier']),
                         ('2026-12-22', {'n': 2, 'total': 4}))

    def test_en_pose_sans_pose_ce_jour_dit_la_date_de_pose(self):
        """NEUF-5 (Kasbah) — ROUGE sur 78e4f5c : chantier en pose, poses à J-6
        (faite) et J+2, aucune aujourd'hui ⇒ « jour à dater ». S3 (tour 4) : la date
        est le premier jour de la pose commencée (J-6, ``date_pose_prevue``),
        la journée qui vient (J+2) est servie à part ; ROUGE sans la
        correction : ``date_pose`` = J+2 et pas de ``prochaine_journee``."""
        from django.utils import timezone

        from apps.installations.models import Intervention
        today = timezone.localdate()
        inst = Installation.objects.create(
            company=self.company, reference='CH-M-N5', statut=Installation.Statut.EN_COURS,
            date_pose_prevue=today - timedelta(days=6), bom=self._bom())
        for jour, statut in ((today - timedelta(days=6), 'terminee'),
                             (today + timedelta(days=2), 'a_preparer')):
            Intervention.objects.create(company=self.company, installation=inst,
                                        type_intervention='pose', date_prevue=jour,
                                        arrivee_site_le=(timezone.now() - timedelta(days=6)
                                                         if statut == 'terminee' else None),
                                        statut=statut)
        pose = self._get()['deja_sur_chantier'][0]
        self.assertEqual(set(pose), set(CONTRAT['exemple']['deja_sur_chantier'][0]))
        self.assertIsNone(pose['jour'])
        self.assertEqual(pose['date_pose'], (today - timedelta(days=6)).isoformat())
        self.assertEqual(pose['prochaine_journee'], (today + timedelta(days=2)).isoformat())

    def test_s3_date_de_pose_egale_a_celle_de_la_carte(self):
        """S3 / N5 — pose commencée à J-4, reprise à J+3 : la carte disait le
        premier jour, le Matériel la reprise. ROUGE sans la correction : les
        deux ``date_pose`` diffèrent."""
        from django.utils import timezone

        from core.dates import aujourd_hui_local
        from apps.installations.carte_chantier import cartes_de_la_page
        from apps.installations.models import Intervention
        jour = aujourd_hui_local()
        en_pose = self._chantier('CH-S3-P', self._bom(), pose=jour - timedelta(days=4),
                                 statut=Installation.Statut.EN_COURS)
        a_venir = self._chantier('CH-S3-V', self._bom(), pose=jour + timedelta(days=5))
        for n, statut in ((-4, 'terminee'), (3, 'a_preparer')):
            Intervention.objects.create(
                company=self.company, installation=en_pose, type_intervention='pose',
                date_prevue=jour + timedelta(days=n), statut=statut,
                arrivee_site_le=timezone.now() - timedelta(days=4) if n < 0 else None)
        data = self._get()
        servis = {c['installation_id']: (c['date_pose'], c['prochaine_journee'])
                  for c in data['chantiers'] + data['deja_sur_chantier']}
        cartes = cartes_de_la_page(
            list(Installation.objects.filter(pk__in=[en_pose.pk, a_venir.pk])), self.admin)
        for pk in (en_pose.pk, a_venir.pk):
            self.assertEqual(servis[pk][0], cartes[pk]['date_pose'])
        self.assertEqual(servis[en_pose.pk], ((jour - timedelta(days=4)).isoformat(),
                                              (jour + timedelta(days=3)).isoformat()))

    def test_n8_chaque_jour_de_pose_a_venir_est_compte(self):
        """N8 — pose de trois jours (J+1 → J+3) d'un chantier pas encore
        commencé. ROUGE sans la correction : seul J+1 était dans ``par_jour``."""
        from core.dates import aujourd_hui_local
        from apps.installations.models import Intervention
        jour = aujourd_hui_local()
        inst = self._chantier('CH-N8', self._bom(coffret=0), pose=jour + timedelta(days=1),
                              statut=Installation.Statut.PLANIFIE)
        for n in (1, 2, 3):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=jour + timedelta(days=n))
        poses = self._get()['poses_7_jours']
        self.assertEqual(poses['par_jour'], [
            {'date': (jour + timedelta(days=n)).isoformat(), 'etat': 'pret', 'manques': 0,
             'nb_poses': 1, 'nb_interventions': 1}
            for n in (1, 2, 3)])

    def test_n2b_prestation_ni_dans_les_manques_ni_a_commander(self):
        """N2b — prestations à stock nul sans catégorie ``service`` : l'une
        reconnue à son rôle déclaré, l'autre à sa désignation. ROUGE sans la
        correction : toutes deux étaient dans ``manque`` et ``a_commander``."""
        transport = Produit.objects.create(
            company=self.company, nom='Livraison sur site', sku='TRA-N2B',
            prix_vente=Decimal('500'), quantite_stock=0, role_devis='transport')
        pose = Produit.objects.create(
            company=self.company, nom='Installation', sku='INS-N2B',
            prix_vente=Decimal('3000'), quantite_stock=0)
        self._chantier('CH-N2B', self._bom() + [
            {'produit_id': transport.id, 'designation': 'Livraison', 'quantite': 1.0},
            {'produit_id': pose.id, 'designation': 'Installation', 'quantite': 1.0}],
            pose=self.demain)
        data = self._get()
        self.assertEqual([li['designation'] for li in data['chantiers'][0]['manque']],
                         ['Coffret AC'])
        self.assertEqual([li['produit_id'] for li in data['a_commander']], [self.coffret.id])
        self.assertEqual(data['manques_a_commander']['articles'], 1)

    def test_n2c_tout_deja_sorti_une_seule_phrase(self):
        """N2c — « Complet, rangé pour Équipe A » quand tout est déjà sorti du
        stock. ROUGE sans la correction : ``ligne_etat`` contredisait la liste à
        charger (``source`` = ``deja_sorti``). L'acompte attendu passe
        d'abord : ROUGE sans la correction, « déjà sorti » le masquait."""""
        from apps.installations.models import (
            Equipe, InstallationActivity, Intervention,
        )
        from apps.installations.services import _MARQUEUR_SOLDE_VENTE
        from apps.installations.tests_prochaine_action import (
            _acompte_paye, _chantier,
        )
        demain = date.today() + timedelta(days=1)
        inst, devis, client = _chantier(self.company, self.admin)
        inst.bom, inst.date_pose_prevue = self._bom(), demain
        inst.save(update_fields=['bom', 'date_pose_prevue'])
        for produit, quantite in ((self.coffret, 1), (self.cable, 10)):
            InstallationActivity.objects.create(
                company=self.company, installation=inst,
                kind=InstallationActivity.Kind.NOTE,
                field=_MARQUEUR_SOLDE_VENTE, new_value=f'{produit.id}:{quantite}')
        equipe = Equipe.objects.create(company=self.company, nom='Équipe A')
        Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=demain, equipe_ref=equipe)
        data = self._get()
        self.assertEqual(data['a_charger']['equipes'][0]['source'], 'deja_sorti')
        self.assertEqual(data['chantiers'][0]['ligne_etat'], "Complet, attend l'acompte")
        _acompte_paye(self.company, devis, client)
        data = self._get()
        self.assertEqual(data['a_charger']['equipes'][0]['source'], 'deja_sorti')
        self.assertEqual(data['chantiers'][0]['ligne_etat'], 'Complet, déjà sorti du stock')

    def test_a_charger_sans_ligne_de_service(self):
        """Lot 2, cohérence 8 — « installation et mise en service » (catégorie
        de type ``service``) ne figure pas dans « À charger demain matin », ni
        une ligne libre sans produit (N2b : ROUGE sans la correction, « Collier
        libre » était à charger) ; le câble y reste."""
        from django.utils import timezone

        from apps.installations.models import (
            InterventionPreparation, Intervention, PreparationMaterielLigne,
        )
        from apps.stock.models import Categorie
        cat = Categorie.objects.create(company=self.company, nom='Prestations',
                                       type_equipement='service')
        pose = Produit.objects.create(
            company=self.company, nom='Installation et mise en service', sku='SRV-1320',
            prix_vente=Decimal('3000'), quantite_stock=0, categorie=cat)
        inst = self._chantier('CH-M-C8', self._bom())
        iv = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=timezone.localdate() + timedelta(days=1))
        prep = InterventionPreparation.objects.create(company=self.company, intervention=iv)
        for i, (produit, designation) in enumerate(
                ((self.cable, 'Câble'), (pose, 'Installation et mise en service'),
                 (None, 'Collier libre'))):
            PreparationMaterielLigne.objects.create(
                company=self.company, preparation=prep, produit=produit,
                designation=designation, quantite_requise=1, ordre=i)
        lignes = self._get()['a_charger']['equipes'][0]['lignes']
        self.assertEqual([li['designation'] for li in lignes], ['Câble'])

    def test_complet_lit_les_manques_du_planning(self):
        """Lot 2, cohérence 1 — El Amrani / Boulangerie : le Matériel disait
        « prêt à poser dès qu'une date est fixée » quand « À placer » disait
        « Attend l'acompte ». Les deux lisent ``manques_avant_pose``."""
        from apps.installations.selectors_lot import manques_avant_pose
        inst = self._chantier('CH-M-C1', [])
        appro = {'lignes': [{'manque': 0, 'requis': 1, 'deja_sorti': 0, 'disponible': 1,
                             'designation': 'Câble', 'produit_id': self.cable.id}],
                 'bons_commande': [], 'resume': {'pret_a_poser': False}}

        def prep(acompte, dossier=True):
            return {'pret_a_poser': {'points': [
                {'cle': 'acompte', 'ok': acompte}, {'cle': 'materiel', 'ok': True},
                {'cle': 'dossier_82_21', 'ok': dossier}, {'cle': 'date_equipe', 'ok': False}]}}
        unite = lambda *a: 'u'  # noqa: E731
        sans = materiel_chantiers._evaluer(inst, appro, None, unite, None, prep(False))[0]
        self.assertEqual(manques_avant_pose(prep(False)), ['acompte'])
        self.assertEqual((sans['ligne_etat'], sans['geste']), ("Complet, attend l'acompte", None))
        dossier = materiel_chantiers._evaluer(inst, appro, None, unite, None,
                                              prep(True, False))[0]
        self.assertEqual((dossier['ligne_etat'], dossier['geste']),
                         ("Complet, prêt à poser dès qu'une date est fixée", 'fixer_date_pose'))
        pret = materiel_chantiers._evaluer(inst, appro, None, unite, None, prep(True))[0]
        self.assertEqual(manques_avant_pose(prep(True)), [])
        self.assertEqual((pret['ligne_etat'], pret['geste']),
                         ("Complet, prêt à poser dès qu'une date est fixée", 'fixer_date_pose'))

    def test_annule_et_autre_societe_exclus(self):
        c = self._chantier('CH-M-5', self._bom())
        c.annule = True
        c.save()
        autre = Company.objects.create(nom='Autre', slug='materiel-autre')
        Installation.objects.create(company=autre, reference='CH-X', bom=[])
        self.assertEqual(self._get()['chantiers'], [])

    def test_fenetre_bornee_requetes(self):
        """ACHT1927 — autant de requêtes pour 2 chantiers à venir et 1 en pose que
        pour 5 et 3, produits et bons distincts (ROUGE avant : jusqu'à 25 de plus
        par chantier était admis). La fenêtre plafonnée reste servie."""
        from apps.installations.models import ComponentSerial, Intervention

        def ajoute(a_venir, en_pose):
            for i in a_venir:
                self._cinq_lignes(f'CH-B-{i}', en_route=i % 3)
                self._chantier(f'CH-M-{i}', self._bom(coffret=1 + i), pose=self.demain)
            for i in en_pose:
                iv = Intervention.objects.create(
                    company=self.company, type_intervention='controle',
                    date_prevue=date.today() - timedelta(days=9),
                    installation=self._chantier(
                        f'CH-P-{i}', self._bom(), statut=Installation.Statut.EN_COURS))
                ComponentSerial.objects.create(
                    company=self.company, intervention=iv, produit=self.coffret,
                    designation='Coffret AC', numero_serie=f'SN-{i}')

        def mesure():
            with CaptureQueriesContext(connection) as ctx:
                data = self._get()
            return len(ctx), len(data['chantiers']), len(data['deja_sur_chantier'])

        ajoute((0, 1), (0,))
        self._get()  # caches de rôle et de type
        peu = mesure()
        ajoute((2, 3, 4), (1, 2))
        beaucoup = mesure()
        self.assertEqual((peu[1:], beaucoup[1:]), ((4, 1), (10, 3)))
        self.assertEqual(beaucoup[0], peu[0])
        with mock.patch.object(materiel_chantiers, 'PLAFOND_A_VENIR', 2):
            self.assertEqual(len(self._get()['chantiers']), 2)

    def test_lot_memes_valeurs_que_chantier_par_chantier(self):
        """ACHT1927 — les lectures en lot rendent, chantier par chantier, ce que
        rendent ``approvisionnement_chantier`` et ``serials_attendus_intervention``."""
        from apps.installations.approvisionnement_lot import (
            approvisionnements, series_en_lot,
        )
        from apps.installations.models import (
            ComponentSerial, Intervention, StockReservation,
        )
        from apps.installations.prochaine_action import preparations_chantiers
        from apps.installations.selectors import (
            approvisionnement_chantier, serials_attendus_intervention,
        )
        from apps.installations.services import _note_consommation_n14
        from apps.stock.models import MouvementStock, PrixFournisseur
        cher = Fournisseur.objects.create(company=self.company, nom='Cher')
        archive = Fournisseur.objects.create(company=self.company, nom='Archivé', is_archived=True)
        moins_cher = Fournisseur.objects.create(company=self.company, nom='Moins cher')
        for four, prix, fin in ((cher, 450, None), (moins_cher, 400, None), (archive, 10, None),
                                (self.four, 20, date.today() - timedelta(days=1))):
            PrixFournisseur.objects.create(
                company=self.company, produit=self.coffret, fournisseur=four,
                prix_achat=Decimal(prix), date_fin=fin)
        reserve = self._chantier('CH-L-1', self._bom(cable=60))
        apres = self._chantier('CH-L-2', self._bom(coffret=3, cable=70))
        revenu = self._chantier('CH-L-3', self._bom(coffret=2))
        for inst in (reserve, apres):
            StockReservation.objects.create(
                company=self.company, installation=inst, produit=self.cable, quantite=60)
        MouvementStock.objects.create(
            company=self.company, produit=self.coffret, quantite=1, quantite_avant=1,
            quantite_apres=0, type_mouvement=MouvementStock.TypeMouvement.SORTIE,
            reference=revenu.reference, note=_note_consommation_n14(revenu))
        chantiers = [reserve, apres, revenu, self._cinq_lignes('CH-L-4'), self._chantier('CH-L-5', [])]
        prep = preparations_chantiers(chantiers, self.admin)
        lot = approvisionnements(self.company, chantiers, prep)
        for inst in chantiers:
            seul = approvisionnement_chantier(inst, prep[inst.pk])
            du_lot = lot[inst.pk]
            self.assertEqual(len(du_lot['lignes']), len(seul['lignes']))
            for lue, attendue in zip(du_lot['lignes'], seul['lignes']):
                self.assertEqual(lue, {k: attendue[k] for k in lue})
            self.assertEqual(du_lot['resume'], {k: seul['resume'][k] for k in du_lot['resume']})
            self.assertEqual(materiel_chantiers._livraison(du_lot['bons_commande']),
                             materiel_chantiers._livraison(seul['bons_commande']))
        proposes = {li['produit_id']: li['fournisseur_nom'] for li in lot[apres.pk]['lignes']}
        self.assertEqual(proposes, {self.coffret.id: 'Moins cher', self.cable.id: None})
        # Ordre alphabétique, le même par les deux lectures (« â » se range après « o »).
        self.assertEqual([(li['produit_id'], li['deja_sorti']) for li in lot[revenu.pk]['lignes']],
                         [(self.coffret.id, 1), (self.cable.id, 0)])
        poses = {c.pk: Intervention.objects.create(
            company=self.company, installation=c, type_intervention='pose',
            date_prevue=date.today()) for c in chantiers}
        ComponentSerial.objects.create(
            company=self.company, intervention=poses[apres.pk], produit=self.coffret,
            designation='Coffret AC', numero_serie='SN-L')
        series = series_en_lot(self.company, chantiers, poses)
        for pk, iv in poses.items():
            s = serials_attendus_intervention(iv)
            self.assertEqual(series.get(pk), {'releves': s['nb_releves'], 'attendues': s['nb_attendus']}
                             if s['nb_attendus'] else None)

    def test_plafond_dit_par_tronque_et_a_charger_hors_plafond(self):
        """CRITIQUE I6 — quand un plafond coupe, ``tronque`` dit combien de
        chantiers sont servis sur combien (les compteurs portent sur les servis) ;
        sans coupure ``tronque`` = ``None``. Contrat : clé présente dans les
        exemples."""
        self.assertIn('tronque', CONTRAT['exemple'])
        self.assertIsNone(CONTRAT['exemple_vide']['tronque'])
        for i in range(3):
            self._chantier(f'CH-T-{i}', self._bom(), pose=self.demain)
        self.assertIsNone(self._get()['tronque'])
        with mock.patch.object(materiel_chantiers, 'PLAFOND_A_VENIR', 2):
            data = self._get()
        self.assertEqual(len(data['chantiers']), 2)
        self.assertEqual(data['tronque'], {'a_venir_servis': 2, 'a_venir_total': 3,
                                           'en_pose_servis': 0, 'en_pose_total': 0})
        self.assertEqual(set(data['tronque']), set(CONTRAT['exemple']['tronque']))

    def test_bandeau_et_liste_meme_fenetre_j7_incluse(self):
        """Rejeu C9 — une pose à J+7 est dans la liste ET dans le bandeau
        « poses des 7 jours » (aujourd'hui inclus) ; J+8 n'y est pas."""
        from core.dates import aujourd_hui_local
        jour = aujourd_hui_local()
        j7 = self._chantier('CH-J7', self._bom(), pose=jour + timedelta(days=7))
        self._chantier('CH-J8', self._bom(), pose=jour + timedelta(days=8))
        self._chantier('CH-J0', self._bom(), pose=jour)
        data = self._get()
        self.assertIn(j7.pk, [c['installation_id'] for c in data['chantiers']])
        self.assertEqual([j['date'] for j in data['poses_7_jours']['par_jour']],
                         [jour.isoformat(), (jour + timedelta(days=7)).isoformat()])
        self.assertEqual(data['poses_7_jours']['avec_manque'], 2)


class SourcesUniquesMaterielTests(TestCase):
    """Badge « Matériel » (S4) et équipe d'un chantier (M3)."""
    setUp = MaterielChantiersTests.setUp
    _chantier = MaterielChantiersTests._chantier
    _bom = MaterielChantiersTests._bom
    _get = MaterielChantiersTests._get

    def test_badge_materiel_une_seule_source_des_chantiers_en_manque(self):
        """S4 — le badge du menu et l'écran Matériel comptent les mêmes
        chantiers, pose en cours comprise : la carte d'un « En cours » dit
        « 1 article manque », le filtre et « À commander maintenant » aussi.
        ROUGE sans la correction : l'« En cours » en était absent."""
        from apps.installations.carte_chantier import resumes_materiel
        a_venir = self._chantier('CH-S4-V', self._bom())
        en_cours = self._chantier('CH-S4-C', self._bom(),
                                  statut=Installation.Statut.EN_COURS)
        complet = self._chantier('CH-S4-OK', self._bom(coffret=0))
        chantiers = [a_venir, en_cours, complet]
        materiel = resumes_materiel(chantiers)
        self.assertEqual([materiel[c.pk]['etat'] for c in chantiers],
                         ['a_commander', 'a_commander', 'complet'])
        with self.assertNumQueries(0):
            en_manque = materiel_chantiers.chantiers_en_manque(chantiers, materiel)
        self.assertEqual(en_manque, [a_venir, en_cours])
        manques = self._get()['manques_a_commander']
        self.assertEqual(manques['chantiers'], 2)
        self.assertCountEqual([m['installation_id'] for m in manques['par_chantier']],
                              [a_venir.pk, en_cours.pk])

    def test_equipe_jamais_celle_d_une_intervention_annulee(self):
        """M3 — en pose, la première intervention (équipe A) est annulée, la
        suivante (équipe B) tient : une pose de B nomme B, jamais A (ROUGE sans
        la correction M3 : « Équipe A »). M1 — un simple contrôle de B ne nomme
        personne, comme la fiche (ROUGE sans M1 : « Équipe B »)."""
        from apps.installations.models import Equipe, Intervention
        a = Equipe.objects.create(company=self.company, nom='Équipe A')
        b = Equipe.objects.create(company=self.company, nom='Équipe B')
        today = date.today()
        for ref, type_b in (('CH-M3-POSE', Intervention.Type.POSE),
                            ('CH-M3-AUTRE', Intervention.Type.CONTROLE)):
            inst = self._chantier(ref, self._bom(), statut=Installation.Statut.EN_COURS)
            Intervention.objects.create(
                company=self.company, installation=inst, equipe_ref=a, annulee=True,
                type_intervention=Intervention.Type.POSE,
                date_prevue=today - timedelta(days=5))
            Intervention.objects.create(
                company=self.company, installation=inst, equipe_ref=b,
                type_intervention=type_b, date_prevue=today - timedelta(days=3))
        self.assertEqual([c['equipe'] for c in self._get()['deja_sur_chantier']],
                         ['Équipe B', None])

    def test_m1_deja_sur_chantier_jamais_l_equipe_d_une_visite(self):
        """M1 — la pose du jour n'a personne, seule une VISITE porte une
        équipe : « déjà sur chantier » ne la nomme pas (la fiche dit « équipe à
        choisir »). ROUGE sans la correction : « Équipe B »."""
        from apps.installations.entete_chantier import equipe_du_chantier
        from apps.installations.models import Equipe, Intervention
        b = Equipe.objects.create(company=self.company, nom='Équipe B')
        today = date.today()
        inst = self._chantier('CH-M1', self._bom(), statut=Installation.Statut.EN_COURS)
        Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=Intervention.Type.POSE, date_prevue=today)
        Intervention.objects.create(
            company=self.company, installation=inst, equipe_ref=b,
            type_intervention=Intervention.Type.CONTROLE,
            date_prevue=today - timedelta(days=3))
        self.assertIsNone(equipe_du_chantier(inst))
        self.assertEqual([c['equipe'] for c in self._get()['deja_sur_chantier']], [None])

    def test_s4_meme_equipe_fiche_materiel_et_grille_du_planning(self):
        """S4 — jour 1 posé par l'Équipe A, jour 2 (aujourd'hui) et jour 3
        sans équipe ni technicien : la fonction de la carte et de la fiche, les
        chantiers du Matériel, « déjà sur chantier », « à charger » et la ligne
        de la grille disent la même équipe. ROUGE sans la correction : le
        Matériel disait « sans équipe » (``None``) et la grille rangeait les
        cartes sur « Sans équipe »."""
        from core.dates import aujourd_hui_local

        from apps.installations import planning_semaine
        from apps.installations.date_de_pose import poses_retenues
        from apps.installations.entete_chantier import equipes_des_chantiers
        from apps.installations.models import Equipe, Intervention
        a = Equipe.objects.create(company=self.company, nom='Équipe A')
        today = aujourd_hui_local()
        en_cours = self._chantier('CH-S4-EC', self._bom(), statut=Installation.Statut.EN_COURS)
        a_venir = self._chantier('CH-S4-AV', self._bom(), statut=Installation.Statut.PLANIFIE)
        for inst, n, equipe in ((en_cours, -1, a), (en_cours, 0, None), (en_cours, 1, None),
                                (a_venir, -1, a), (a_venir, 2, None)):
            Intervention.objects.create(
                company=self.company, installation=inst, equipe_ref=equipe,
                type_intervention=Intervention.Type.POSE,
                date_prevue=today + timedelta(days=n))
        chantiers = [en_cours, a_venir]
        communes = equipes_des_chantiers(chantiers, poses_retenues(chantiers))
        self.assertEqual(communes, {en_cours.pk: 'Équipe A', a_venir.pk: 'Équipe A'})

        data = self._get()
        self.assertEqual([(c['installation_id'], c['equipe']) for c in data['chantiers']],
                         [(a_venir.pk, 'Équipe A')])
        self.assertEqual(
            [(c['installation_id'], c['equipe']) for c in data['deja_sur_chantier']],
            [(en_cours.pk, 'Équipe A')])
        self.assertEqual(
            [(g['installation_id'], g['equipe_id'], g['equipe'])
             for g in data['a_charger']['equipes']],
            [(en_cours.pk, a.pk, 'Équipe A')])

        grille = planning_semaine.planning_semaine(
            self.company, Installation.objects.filter(company=self.company), self.admin,
            today - timedelta(days=1))
        self.assertEqual(
            {(e['equipe_id'], e['nom']) for e in grille['equipes']
             for j in e['jours'] for c in j['cartes']}, {(a.pk, 'Équipe A')})
        self.assertNotIn('Sans équipe', [e['nom'] for e in grille['equipes']])


class ContratLot3MaterielTests(TestCase):
    """Lot 3 — ACHT1513 : forme de ``a_charger`` (une sortie de demain sans
    liste de chargement préparée est servie, chargée d'après la
    nomenclature)."""
    setUp = MaterielChantiersTests.setUp
    _chantier = MaterielChantiersTests._chantier
    _bom = MaterielChantiersTests._bom
    _get = MaterielChantiersTests._get

    def test_forme_lot3_a_charger_sert_la_sortie_de_demain_sans_liste(self):
        from apps.installations.models import Equipe, Intervention
        demain = date.today() + timedelta(days=1)
        inst = self._chantier('CH-M-L3', self._bom(), pose=demain,
                              statut=Installation.Statut.EN_COURS)
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        interv = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=demain, equipe_ref=equipe)
        groupes = self._get()['a_charger']['equipes']
        self.assertEqual(len(groupes), 1)
        g = groupes[0]
        self.assertEqual(set(g), set(CONTRAT['exemple']['a_charger']['equipes'][0]))
        self.assertEqual((g['installation_id'], g['intervention_id'], g['equipe'], g['lignes']),
                         (inst.pk, interv.pk, 'Équipe Hamza', [
                             {'designation': 'Coffret', 'quantite': 1, 'unite': 'unité',
                              'etat': 'manquant'},
                             {'designation': 'Câble', 'quantite': 10, 'unite': 'unité',
                              'etat': 'a_charger'}]))
        self.assertEqual(g['source'], 'nomenclature')
        self.assertEqual((g['jour_rang'], g['jour_total']), (1, 1))

    def test_acht1513_un_chantier_date_du_materiel_est_dans_la_grille_du_planning(self):
        """ACHT1513 — Villa Idrissi : datée dans le Matériel (« équipe à
        choisir »), elle est dans la grille du Planning à la même date ; et
        une pose datée demain sans intervention est dite dans « à charger »."""
        from apps.installations import planning_semaine
        demain = date.today() + timedelta(days=1)
        idrissi = self._chantier('CH-M-IDR', self._bom(coffret=0), pose=demain,
                                 statut=Installation.Statut.PLANIFIE)
        data = self._get()
        ligne = next(c for c in data['chantiers'] if c['installation_id'] == idrissi.pk)
        self.assertEqual((ligne['date_pose'], ligne['equipe']), (demain.isoformat(), None))
        lundi = demain - timedelta(days=demain.weekday())
        if demain.weekday() == 6:   # la grille va du lundi au samedi
            lundi = demain
        grille = planning_semaine.planning_semaine(
            self.company, Installation.objects.filter(company=self.company), self.admin, lundi)
        dans_la_grille = {(j['date'], c['installation_id']) for e in grille['equipes']
                          for j in e['jours'] for c in j['cartes']}
        self.assertIn((ligne['date_pose'], idrissi.pk), dans_la_grille)
        sortie = next(g for g in data['a_charger']['equipes']
                      if g['installation_id'] == idrissi.pk)
        self.assertEqual((sortie['equipe'], sortie['intervention_id'], sortie['lignes']),
                         (None, None, [{'designation': 'Câble', 'quantite': 10,
                                        'unite': 'unité', 'etat': 'a_charger'}]))

    def _technicien(self, username):
        """Rôle « Technicien » RÉEL : il porte ``records_scope_equipe`` (un
        rôle sans marqueur de portée voit tout et masquerait l'écart)."""
        role, _ = Role.objects.get_or_create(
            company=self.company, nom='Technicien',
            defaults={'permissions': list(dict(CANONICAL_SYSTEM_ROLES)['Technicien'])})
        return User.objects.create_user(username=username, password='x',
                                        company=self.company, role=role)

    def _get_en_tant_que(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        r = api.get(URL)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        return r.data

    def test_acht1513_technicien_lit_la_sortie_de_demain(self):
        """D-CHL5-10 tient : sans droit d'achat, ``{date, a_charger}`` seulement.
        Le technicien est affecté à l'INTERVENTION de demain sans être le
        responsable du chantier. Sans la correction : la portée « chantiers dont
        je suis responsable » écarte la sortie (``a_charger.equipes`` vide)."""
        from apps.installations.models import Equipe, Intervention
        tech = self._technicien('tech-1513')
        chef = self._technicien('chef-1513')
        demain = date.today() + timedelta(days=1)
        inst = self._chantier('CH-M-T', self._bom(), pose=demain,
                              statut=Installation.Statut.EN_COURS)
        inst.technicien_responsable = chef
        inst.save(update_fields=['technicien_responsable'])
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        interv = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=demain, equipe_ref=equipe, technicien=tech)
        data = self._get_en_tant_que(tech)
        self.assertEqual(set(data), {'date', 'a_charger'})
        self.assertEqual(
            [(g['installation_id'], g['intervention_id'])
             for g in data['a_charger']['equipes']],
            [(inst.pk, interv.pk)])

    def test_acht1513_technicien_ne_lit_pas_la_sortie_d_un_autre(self):
        """La portée ne s'élargit qu'à SES interventions : ni le chantier d'un
        autre technicien, ni l'autre équipe du chantier où il intervient. Sans
        la correction, sa propre sortie manque ; avec un élargissement au
        chantier entier, celle de l'autre équipe apparaîtrait."""
        from apps.installations.models import Equipe, Intervention
        tech = self._technicien('tech-1513b')
        autre = self._technicien('autre-1513b')
        demain = date.today() + timedelta(days=1)
        partage = self._chantier('CH-M-P', self._bom(), pose=demain,
                                 statut=Installation.Statut.EN_COURS)
        ailleurs = self._chantier('CH-M-A', self._bom(), pose=demain,
                                  statut=Installation.Statut.EN_COURS)
        a = Equipe.objects.create(company=self.company, nom='Équipe A')
        b = Equipe.objects.create(company=self.company, nom='Équipe B')
        mienne = Intervention.objects.create(
            company=self.company, installation=partage, type_intervention='pose',
            date_prevue=demain, equipe_ref=a, technicien=tech)
        for chantier in (partage, ailleurs):
            Intervention.objects.create(
                company=self.company, installation=chantier, type_intervention='pose',
                date_prevue=demain, equipe_ref=b, technicien=autre)
        groupes = self._get_en_tant_que(tech)['a_charger']['equipes']
        self.assertEqual([(g['installation_id'], g['intervention_id']) for g in groupes],
                         [(partage.pk, mienne.pk)])

    def test_acht1513_membre_de_l_equipe_lit_la_sortie_de_demain(self):
        """Simple membre de l'équipe de la pose : ni chef, ni ``technicien`` de
        l'intervention, ni responsable du chantier. Sans la correction : la
        portée des interventions ne connaît que ``technicien`` et
        ``created_by``, la sortie de SON équipe est écartée et l'écran dit
        « Aucune équipe ne sort demain »."""
        from apps.installations.models import Equipe, Intervention
        membre = self._technicien('membre-1513')
        chef = self._technicien('chef-1513c')
        demain = date.today() + timedelta(days=1)
        inst = self._chantier('CH-M-EQ', self._bom(), pose=demain,
                              statut=Installation.Statut.EN_COURS)
        inst.technicien_responsable = chef
        inst.save(update_fields=['technicien_responsable'])
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza', chef=chef)
        equipe.membres.add(membre)
        interv = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=demain, equipe_ref=equipe)
        groupes = self._get_en_tant_que(membre)['a_charger']['equipes']
        self.assertEqual([(g['installation_id'], g['intervention_id']) for g in groupes],
                         [(inst.pk, interv.pk)])

    def test_acht1513_membre_d_une_autre_equipe_ne_la_voit_pas(self):
        """Chaque membre ne lit que la sortie de SON équipe, même sur un chantier
        partagé. Sans la correction : les deux listes sont vides ; avec un
        élargissement au chantier entier, chacun lirait les deux équipes."""
        from apps.installations.models import Equipe, Intervention
        demain = date.today() + timedelta(days=1)
        inst = self._chantier('CH-M-2EQ', self._bom(), pose=demain,
                              statut=Installation.Statut.EN_COURS)
        lectures = []
        for nom, username in (('Équipe A', 'membre-a'), ('Équipe B', 'membre-b')):
            membre = self._technicien(username)
            equipe = Equipe.objects.create(company=self.company, nom=nom)
            equipe.membres.add(membre)
            interv = Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=demain, equipe_ref=equipe)
            lectures.append((membre, interv))
        for membre, interv in lectures:
            groupes = self._get_en_tant_que(membre)['a_charger']['equipes']
            self.assertEqual([g['intervention_id'] for g in groupes], [interv.pk])


class CompteUniqueMaterielTests(TestCase):
    """MAT-1 — « Ferme Aït Lahcen » : 3/5 sur le Matériel, 5/5 sur la fiche."""
    setUp = MaterielChantiersTests.setUp
    _chantier = MaterielChantiersTests._chantier
    _bom = MaterielChantiersTests._bom
    _get = MaterielChantiersTests._get
    _cinq_lignes = MaterielChantiersTests._cinq_lignes

    def test_mat1_trois_recues_deux_en_route_meme_compte_partout(self):
        """ROUGE sans la correction : la carte servait ``lignes_ok`` = 5
        (« 5 / 5 ») quand l'écran Matériel servait 3 sur 5."""
        from apps.installations.carte_chantier import comptes_materiel, resumes_materiel
        inst = self._cinq_lignes('CH-AIT')
        self.assertEqual(comptes_materiel([inst])[inst.pk], {
            'total': 5, 'prets': 3, 'en_route': 2, 'manques': 0, 'etat': 'en_route',
            'commande_prete': False})
        ecran = self._get()['chantiers'][0]
        carte = resumes_materiel([inst])[inst.pk]
        self.assertEqual((ecran['articles_ok'], ecran['articles_total'], ecran['etat']),
                         (3, 5, 'en_route'))
        self.assertEqual((carte['lignes_ok'], carte['lignes_total'], carte['etat']),
                         (3, 5, 'en_route'))
        self.assertEqual((carte['manques'], carte['libelle']), (0, '3 / 5'))

    def test_mat1_l_ecran_lit_le_compte_unique(self):
        """ROUGE sans la correction : l'écran recomptait lui-même ses lignes."""
        inst = self._cinq_lignes('CH-SRC')
        faux = {'total': 9, 'prets': 4, 'en_route': 5, 'manques': 0, 'etat': 'en_route'}
        with mock.patch.object(materiel_chantiers, 'comptes_materiel',
                               return_value={inst.pk: faux}) as source:
            ecran = self._get()['chantiers'][0]
        self.assertEqual(source.call_count, 1)
        self.assertEqual((ecran['articles_ok'], ecran['articles_total']), (4, 9))

    def test_mat1_compte_en_requetes_constantes(self):
        """ROUGE sans la correction : ``comptes_materiel`` n'existait pas. Le
        compte se lit en lot, jamais une requête par chantier."""
        from apps.installations.carte_chantier import comptes_materiel
        chantiers = [self._cinq_lignes(f'CH-Q{i}') for i in range(4)]
        with CaptureQueriesContext(connection) as un:
            comptes_materiel(chantiers[:1])
        with CaptureQueriesContext(connection) as quatre:
            comptes = comptes_materiel(chantiers)
        self.assertEqual(len(un), len(quatre))
        self.assertEqual([c['prets'] for c in comptes.values()], [3, 3, 3, 3])

    def test_note_de_la_prochaine_livraison_a_venir(self):
        """ROUGE sans la correction : ``note`` valait toujours ``None``. Une
        livraison livrée, ou d'une autre société, ne parle pas."""
        from apps.installations.models import Livraison
        inst = self._cinq_lignes('CH-NOTE')
        jour = date.today()
        autre = Company.objects.create(nom='Autre', slug='materiel-note')
        for n, (societe, statut, quand, note) in enumerate((
                (self.company, 'livree', jour, 'déjà livrée'),
                (autre, 'planifiee', jour, 'autre société'),
                (self.company, 'planifiee', None, 'sans date'),
                (self.company, 'planifiee', jour + timedelta(days=5), 'plus tard'),
                (self.company, 'en_transit', jour + timedelta(days=1), 'électricité mardi'),
                (self.company, 'planifiee', jour, ''))):
            Livraison.objects.create(company=societe, installation=inst, statut=statut,
                                     reference=f'LIV-N-{n}', date_prevue=quand, note=note)
        self.assertEqual(self._get()['chantiers'][0]['note'], 'électricité mardi')

    def test_demande_soumise_du_chantier_en_pose(self):
        """ROUGE sans la correction : ``demande`` valait toujours ``None``.
        Seule une demande d'achat qui attend une décision est servie."""
        from apps.installations.models import DemandeAchat
        inst = self._cinq_lignes('CH-DEM', statut=Installation.Statut.EN_COURS)
        for n, (statut, archivee) in enumerate((
                ('brouillon', False), ('approuvee', False), ('soumise', True))):
            DemandeAchat.objects.create(
                company=self.company, chantier=inst, reference=f'DA-N-{n}',
                objet='À ne pas servir', statut=statut, archivee=archivee)
        self.assertIsNone(self._get()['deja_sur_chantier'][0]['demande'])
        DemandeAchat.objects.create(company=self.company, chantier=inst, reference='DA-OK',
                                    objet='3 crochets', statut='soumise')
        demande = self._get()['deja_sur_chantier'][0]['demande']
        self.assertEqual(demande, {'libelle': '3 crochets', 'designation': None,
                                   'quantite': None, 'unite': None})
        self.assertEqual(set(demande), set(
            CONTRAT['exemple']['deja_sur_chantier'][0]['demande']))

    def test_n6_demande_du_terrain_servie_a_part(self):
        """ROUGE sans la correction : rien ne servait la ligne demandée et la
        demande ne disait que l'objet « Besoin non prévu ». Mêmes objets que
        l'écran du technicien (``ManqueMateriel.jsx``) : une demande SOUMISE et
        une ligne à désignation libre. Le compte du badge ne bouge pas."""
        from apps.installations.models import DemandeAchat, DemandeAchatLigne
        inst = self._chantier('CH-N6', [], statut=Installation.Statut.EN_COURS)
        autre = Company.objects.create(nom='Autre', slug='materiel-n6')
        soumise = None
        for n, (societe, statut) in enumerate((
                (autre, 'soumise'), (self.company, 'approuvee'), (self.company, 'soumise'))):
            soumise = DemandeAchat.objects.create(
                company=societe, chantier=inst, reference=f'DA-N6-{n}', statut=statut,
                objet='Besoin non prévu — intervention #5')
            DemandeAchatLigne.objects.create(
                demande=soumise, designation='Crochets de toit', quantite=Decimal('3'),
                prix_estime=Decimal('12'))
        data = self._get()
        self.assertEqual(data['a_commander'], [])
        self.assertEqual(data['demandes_terrain'], [{
            'produit_id': None, 'designation': 'Crochets de toit', 'quantite': 3,
            'unite': 'u', 'fournisseur_nom': None, 'stock_total': None,
            'chantiers': [{'installation_id': inst.pk, 'client': None}],
            'origine': 'terrain', 'demande_id': soumise.pk}])
        self.assertEqual(set(data['demandes_terrain'][0]),
                         set(CONTRAT['exemple']['demandes_terrain'][0]))
        demande = data['deja_sur_chantier'][0]['demande']
        self.assertEqual((demande['designation'], demande['quantite']),
                         ('Crochets de toit', 3))
        self.assertEqual(data['manques_a_commander'],
                         {'articles': 0, 'chantiers': 0, 'par_chantier': []})
        for cle in _cles(data):
            self.assertFalse(any(p in cle for p in PRIX), cle)

    def test_n6_demandes_lues_en_une_requete(self):
        """Une requête pour 3 chantiers et leurs lignes, jamais une par ligne."""
        from apps.installations.models import DemandeAchat, DemandeAchatLigne
        ids = []
        for n in range(3):
            inst = self._chantier(f'CH-N6-{n}', [], statut=Installation.Statut.EN_COURS)
            da = DemandeAchat.objects.create(
                company=self.company, chantier=inst, reference=f'DA-Q-{n}',
                objet='Besoin', statut='soumise')
            for d in ('Crochets', 'Vis'):
                DemandeAchatLigne.objects.create(demande=da, designation=d, quantite=2)
            ids.append(inst.pk)
        with self.assertNumQueries(1):
            lues = materiel_chantiers._demandes_en_attente(self.company, ids)
        self.assertEqual([[li['designation'] for li in lues[i][0]['lignes']] for i in ids],
                         [['Crochets', 'Vis']] * 3)

    def test_n7_jours_de_pose_des_chantiers_en_cours(self):
        """ROUGE sans la correction : ``par_jour`` ne lisait que les chantiers
        à venir, donc aucun jour ici. Atlas (complet) pose de J-1 à J+2, Al
        Kasbah (coffret à stock nul) à J+2 : le jour passé n'y est pas, et le
        jour partagé dit le manque."""
        from core.dates import aujourd_hui_local
        from apps.installations.models import Intervention
        jour = aujourd_hui_local()
        atlas = self._chantier('CH-N7-A', [
            {'produit_id': self.cable.id, 'designation': 'Câble', 'quantite': 10.0}],
            statut=Installation.Statut.EN_COURS)
        kasbah = self._chantier('CH-N7-K', [
            {'produit_id': self.coffret.id, 'designation': 'Coffret', 'quantite': 1.0}],
            statut=Installation.Statut.EN_COURS)
        for inst, n in ((atlas, -1), (atlas, 0), (atlas, 1), (atlas, 2), (kasbah, 2)):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=jour + timedelta(days=n))
        poses = self._get()['poses_7_jours']
        self.assertEqual(poses['par_jour'], [
            {'date': (jour + timedelta(days=n)).isoformat(), 'etat': etat, 'manques': m,
             'nb_poses': nb, 'nb_interventions': nb}
            for n, etat, m, nb in ((0, 'pret', 0, 1), (1, 'pret', 0, 1), (2, 'manque', 1, 2))])
        self.assertEqual((poses['jours'], poses['prets'], poses['avec_manque']), (3, 2, 1))

    def test_bandeau_un_raccordement_avec_manque_n_est_pas_pret(self):
        """« Dim ✓ prêt » quand le Planning disait « Raccordement · 2 manquent ».
        ROUGE sans la correction : ``par_jour`` ne lisait que les poses, le jour
        du raccordement n'y était pas. J+5, sans intervention, n'est pas servi ;
        ni J+4 (contrôle d'un chantier sans nomenclature : rien à dire)."""
        from core.dates import aujourd_hui_local
        from apps.installations.models import Intervention
        jour = aujourd_hui_local()
        vis = Produit.objects.create(
            company=self.company, nom='Vis inox', sku='VIS-J3',
            prix_vente=Decimal('1'), prix_achat=Decimal('1'), quantite_stock=0)
        fassi = self._chantier('CH-RAC', self._bom() + [
            {'produit_id': vis.id, 'designation': 'Vis', 'quantite': 4.0}],
            statut=Installation.Statut.EN_COURS)
        vide = self._chantier('CH-CTL', [], statut=Installation.Statut.EN_COURS)
        for inst, type_iv, n in ((fassi, 'raccordement', 3), (vide, 'controle', 4)):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention=type_iv,
                date_prevue=jour + timedelta(days=n))
        j3 = (jour + timedelta(days=3)).isoformat()
        poses = self._get()['poses_7_jours']
        self.assertEqual(poses['par_jour'], [
            {'date': j3, 'etat': 'manque', 'manques': 2,
             'nb_poses': 0, 'nb_interventions': 1}])
        self.assertEqual((poses['jours'], poses['prets'], poses['avec_manque']), (1, 0, 1))
        lundi = jour + timedelta(days=3)
        lundi -= timedelta(days=lundi.weekday())
        r = self.api.get('/api/django/installations/chantiers/planning-semaine/'
                         f'?debut={lundi.isoformat()}')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        cartes = [c for ligne in r.data['equipes'] for j in ligne['jours']
                  if j['date'] == j3 for c in j['cartes']]
        self.assertEqual([(c['installation_id'], c['materiel_manques'], c['materiel_en_route'])
                          for c in cartes], [(fassi.pk, 2, None)])

    def test_bandeau_pose_et_raccordement_comptes_et_distingues(self):
        """``poses_7_jours`` compte toute intervention qui sort, sous un nom qui
        dit « pose ». ROUGE sans la correction : ni ``libelle``, ni
        ``nb_poses``, ni ``nb_interventions`` n'étaient servis."""
        from core.dates import aujourd_hui_local
        from apps.installations.models import Intervention
        jour = aujourd_hui_local() + timedelta(days=2)
        for ref, type_iv in (('CH-J-P', 'pose'), ('CH-J-R', 'raccordement')):
            Intervention.objects.create(
                company=self.company, type_intervention=type_iv, date_prevue=jour,
                installation=self._chantier(ref, self._bom(),
                                            statut=Installation.Statut.EN_COURS))
        poses = self._get()['poses_7_jours']
        self.assertEqual(
            [(j['date'], j['nb_poses'], j['nb_interventions']) for j in poses['par_jour']],
            [(jour.isoformat(), 1, 2)])
        self.assertEqual((poses['jours'], poses['libelle']), (1, "1 jour d'intervention"))

    def _complet_acompte_recu(self, ref, **champs):
        """Chantier signé, matériel complet, sans date, acompte encaissé."""
        from apps.crm.models import Client
        from apps.ventes.models import Devis, Facture, Paiement
        client = Client.objects.create(company=self.company, nom=ref)
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-{ref}', client=client,
            statut=Devis.Statut.ACCEPTE)
        facture = Facture.objects.create(
            company=self.company, reference=f'FAC-{ref}', client=client, devis=devis,
            statut=Facture.Statut.PAYEE, type_facture=Facture.TypeFacture.ACOMPTE,
            montant_ttc=Decimal('1000'))
        Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal('1000'),
            date_paiement=timezone.localdate(), mode=Paiement.Mode.VIREMENT)
        return Installation.objects.create(
            company=self.company, reference=ref, statut=Installation.Statut.SIGNE,
            client=client, devis=devis,
            bom=[{'produit_id': self.cable.id, 'designation': 'Câble', 'quantite': 10.0}],
            **champs)

    def test_dossier_non_approuve_avertit_sans_retirer_fixer_la_date(self):
        """Villa Idrissi « attend le dossier réseau » sans « Fixer la date ».
        ROUGE sans la correction : ``geste`` valait ``None``, la ligne disait
        l'attente du dossier et la clé ``avertissement`` n'existait pas."""
        depose = self._complet_acompte_recu(
            'CH-DOS-D', regime_8221=Installation.Regime8221.DECLARATION_BT,
            dossier_statut=Installation.DossierStatut.DEPOSE)
        libre = self._complet_acompte_recu(
            'CH-DOS-N', regime_8221=Installation.Regime8221.NON_CONCERNE,
            dossier_statut=Installation.DossierStatut.NON_CONCERNE,
            custom_data={'dossier_non_concerne': True})
        vide = self._complet_acompte_recu('CH-DOS-V')  # T7-4 : personne n'a répondu
        lignes = {c['installation_id']: c for c in self._get()['chantiers']}
        for inst in (depose, libre, vide):
            ligne = lignes[inst.pk]
            self.assertEqual(
                (ligne['etat'], ligne['ligne_etat'], ligne['geste']),
                ('complet', "Complet, prêt à poser dès qu'une date est fixée",
                 'fixer_date_pose'))
        self.assertEqual(lignes[depose.pk]['avertissement'],
                         'Dossier réseau (loi 82-21) déposé, pas encore approuvé')
        self.assertIsNone(lignes[libre.pk]['avertissement'])
        self.assertEqual(lignes[vide.pk]['avertissement'],
                         'Dossier réseau (loi 82-21) à renseigner')

    def test_t63_recherche_sans_prestations(self):
        """ROUGE sans la correction : « installation » rendait tous les
        chantiers, « transport » Omar Tazi, sans qu'aucune liste ne le montre."""
        pose = Produit.objects.create(
            company=self.company, nom='Installation', sku='T63-INS',
            prix_vente=Decimal('1'), quantite_stock=0, role_devis='installation')
        bom = [{'produit_id': self.cable.id, 'designation': 'Câble', 'quantite': 1.0},
               {'produit_id': pose.id, 'designation': 'Installation', 'quantite': 1.0},
               {'produit_id': self.coffret.id, 'designation': 'Forfait', 'quantite': 1.0, 'nature': 'service'},
               {'produit_id': None, 'designation': 'Transport', 'quantite': 1.0}]
        self._chantier('CH-T63-V', bom)
        self._chantier('CH-T63-P', bom, statut=Installation.Statut.EN_COURS)
        data = self._get()
        self.assertEqual(data['deja_sur_chantier'][0]['designations'], ['Câble'])
        self.assertEqual(data['chantiers'][0]['designations'], ['Câble', 'Câble 6'])

    def test_n14_designations_cle_de_recherche(self):
        """ROUGE sans la correction : pas de clé ``designations`` ; chercher
        « onduleur » ne trouvait que les chantiers où il MANQUE."""
        bom = [{'produit_id': self.cable.id, 'designation': 'Onduleur 10 kW', 'quantite': 1.0},
               {'produit_id': None, 'designation': 'Onduleur 10 kW', 'quantite': 1.0},
               {'produit_id': None, 'designation': 'Rails', 'quantite': 2.0}]
        self._chantier('CH-N14-V', bom)
        self._chantier('CH-N14-P', bom, statut=Installation.Statut.EN_COURS)
        data = self._get()
        self.assertEqual(data['deja_sur_chantier'][0]['designations'],
                         ['Onduleur 10 kW', 'Rails'])
        # À venir : le nom du catalogue s'y ajoute (celui des lignes « manque »).
        self.assertEqual(data['chantiers'][0]['designations'],
                         ['Onduleur 10 kW', 'Rails', 'Câble 6'])


class DroitsParProfilMaterielTests(TestCase):
    """MAT-6 (D-CHL5-10) — rôles RÉELLEMENT semés par ``init_roles``."""

    def setUp(self):
        from django.core.management import call_command

        from apps.crm.models import Client
        from apps.ventes.models import Devis
        self.company = Company.objects.create(nom='MAT6', slug='mat6')
        self.autre = Company.objects.create(nom='MAT6 B', slug='mat6-b')
        call_command('init_roles', verbosity=0)
        self.commercial = self._compte('Commercial', 'com-mat6')
        self.collegue = self._compte('Commercial', 'com2-mat6')
        self.demain = date.today() + timedelta(days=1)

        def chantier(societe, auteur, ref):
            client = Client.objects.create(company=societe, nom=ref, prenom='Client',
                                           email=f'{ref.lower()}@example.invalid')
            devis = Devis.objects.create(company=societe, reference=f'DEV-{ref}', client=client,
                                         created_by=auteur, mode_installation='residentiel')
            return Installation.objects.create(
                company=societe, reference=ref, devis=devis, client=client,
                statut=Installation.Statut.PLANIFIE, date_pose_prevue=self.demain)
        self.sien = chantier(self.company, self.commercial, 'MAT6-1')
        self.pas_sien = chantier(self.company, self.collegue, 'MAT6-2')
        self.ailleurs = chantier(self.autre, self._compte('Commercial', 'comb-mat6', self.autre),
                                 'MAT6-B')

    def _compte(self, nom, username, societe=None):
        societe = societe or self.company
        return User.objects.create_user(
            username=username, password='x', company=societe,
            role=Role.objects.get(company=societe, nom=nom))

    def _lire(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        r = api.get(URL)
        self.assertEqual(r.status_code, 200, (user.role.nom, getattr(r, 'data', None)))
        for cle in _cles(r.data):
            self.assertFalse(any(p in cle for p in PRIX), cle)
        return r.data

    def _sorties(self, data):
        return {g['installation_id'] for g in data['a_charger']['equipes']}

    def test_mat6_commercial_lit_a_charger_de_ses_ventes_seulement(self):
        """ROUGE sans la correction : 403 (``LectureDeLEtatSeulement``) ; et,
        la garde seule ouverte, une liste vide (il n'est responsable technique
        d'aucun chantier). Une intervention posée à son nom sur le chantier
        d'un collègue n'élargit pas sa portée."""
        from apps.installations.models import Intervention
        Intervention.objects.create(
            company=self.company, installation=self.pas_sien, type_intervention='pose',
            date_prevue=self.demain, created_by=self.commercial)
        data = self._lire(self.commercial)
        self.assertEqual(set(data), {'date', 'a_charger'})
        self.assertEqual(self._sorties(data), {self.sien.pk})

    def test_mat6_commercial_responsable_lit_a_charger_de_la_societe(self):
        data = self._lire(self._compte('Commercial responsable', 'cr-mat6'))
        self.assertEqual(set(data), {'date', 'a_charger'})
        self.assertEqual(self._sorties(data), {self.sien.pk, self.pas_sien.pk})

    def test_mat6_technicien_a_charger_seulement(self):
        data = self._lire(self._compte('Technicien', 'tech-mat6'))
        self.assertEqual(set(data), {'date', 'a_charger'})
        self.assertEqual(self._sorties(data), set())

    def test_mat6_directeur_et_responsable_gardent_la_vue_entiere(self):
        for nom in ('Directeur', 'Responsable'):
            with self.subTest(role=nom):
                data = self._lire(self._compte(nom, f'{nom.lower()}-mat6'))
                self.assertEqual(set(data), set(CONTRAT['exemple']))
                self.assertEqual({c['installation_id'] for c in data['chantiers']},
                                 {self.sien.pk, self.pas_sien.pk})

    def test_mat6_autre_societe_ne_lit_que_la_sienne(self):
        data = self._lire(self._compte('Directeur', 'dirb-mat6', self.autre))
        self.assertEqual([c['installation_id'] for c in data['chantiers']], [self.ailleurs.pk])

    def test_mat6_les_autres_lectures_restent_fermees_au_commercial(self):
        """La garde ne s'ouvre QUE pour la route Matériel."""
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.commercial)}')
        for route in ('synthese/', 'aujourdhui/', 'planning-semaine/',
                      f'{self.sien.pk}/approvisionnement/'):
            with self.subTest(route=route):
                r = api.get(URL.replace('materiel/', route))
                self.assertEqual(r.status_code, 403)


class AChargerSansPreparationTests(TestCase):
    """« À charger demain matin » d'une pose sans préparation : la nomenclature
    du chantier, moins le déjà sorti, sans les prestations."""
    setUp = MaterielChantiersTests.setUp
    _chantier = MaterielChantiersTests._chantier
    _get = MaterielChantiersTests._get
    _technicien = ContratLot3MaterielTests._technicien
    _get_en_tant_que = ContratLot3MaterielTests._get_en_tant_que

    def _pose_de_demain(self, ref, technicien=None):
        """Chantier signé, pose demain par une équipe, sans préparation. La
        nomenclature porte une prestation au catalogue (catégorie ``service``),
        une prestation en ligne libre (nature gelée) et un câble dont 4 sur 10
        sont déjà sortis."""
        from apps.installations.models import (
            Equipe, InstallationActivity, Intervention,
        )
        from apps.installations.services import _MARQUEUR_SOLDE_VENTE
        from apps.stock.models import Categorie
        cat, _ = Categorie.objects.get_or_create(
            company=self.company, nom='Prestations',
            defaults={'type_equipement': 'service'})
        srv, _ = Produit.objects.get_or_create(
            company=self.company, sku='SRV-DEM', defaults={
                'nom': 'Installation', 'prix_vente': Decimal('3000'),
                'quantite_stock': 0, 'categorie': cat})
        demain = date.today() + timedelta(days=1)
        inst = self._chantier(ref, [
            {'produit_id': self.cable.id, 'designation': 'Câble', 'quantite': 10.0},
            {'produit_id': srv.id, 'designation': 'Installation', 'quantite': 1.0},
            {'produit_id': None, 'designation': 'Transport', 'quantite': 1.0,
             'nature': 'service'},
            {'produit_id': None, 'designation': 'Collier libre', 'quantite': 2.0},
        ], pose=demain)
        InstallationActivity.objects.create(
            company=self.company, installation=inst,
            kind=InstallationActivity.Kind.NOTE,
            field=_MARQUEUR_SOLDE_VENTE, new_value=f'{self.cable.id}:4')
        equipe = Equipe.objects.create(company=self.company, nom=f'Équipe {ref}')
        interv = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            date_prevue=demain, equipe_ref=equipe, technicien=technicien)
        return inst, interv

    ATTENDU = [{'designation': 'Câble', 'quantite': 6, 'unite': 'unité',
                'etat': 'a_charger'}]

    def test_pose_sans_preparation_charge_la_nomenclature_restant_a_sortir(self):
        """ROUGE sans la correction : ``lignes`` vide et pas de ``source``."""
        self._pose_de_demain('CH-AC-1')
        groupe = self._get()['a_charger']['equipes'][0]
        self.assertEqual(groupe['source'], 'nomenclature')
        self.assertEqual(groupe['lignes'], self.ATTENDU)

    def test_pose_preparee_garde_sa_liste_et_le_dit(self):
        """ROUGE sans la correction : pas de clé ``source``. La liste préparée
        l'emporte sur la nomenclature ; la prestation reste exclue."""
        from apps.installations.models import (
            InterventionPreparation, PreparationMaterielLigne,
        )
        inst, interv = self._pose_de_demain('CH-AC-2')
        prep = InterventionPreparation.objects.create(
            company=self.company, intervention=interv)
        srv = Produit.objects.get(company=self.company, sku='SRV-DEM')
        for i, (produit, designation) in enumerate(
                ((self.cable, 'Câble préparé'), (srv, 'Installation'))):
            PreparationMaterielLigne.objects.create(
                company=self.company, preparation=prep, produit=produit,
                designation=designation, quantite_requise=3, ordre=i)
        groupe = self._get()['a_charger']['equipes'][0]
        self.assertEqual(groupe['source'], 'preparation')
        self.assertEqual(groupe['lignes'], [
            {'designation': 'Câble préparé', 'quantite': 3, 'unite': 'unité',
             'etat': 'a_charger'}])

    def test_pose_preparee_ne_recharge_pas_ce_qui_est_deja_parti(self):
        """Rejeu final, Atlas (73) : la préparation du jour recopie toute la
        nomenclature ; seul le reste se charge, ici et dans « Ma journée ».
        ROUGE sans la correction : 10, le total du devis."""
        from apps.installations.journee_terrain import demain as journee_de_demain
        from apps.installations.models import (
            InterventionPreparation, PreparationMaterielLigne,
        )
        tech = self._technicien('tech-reste')
        inst, interv = self._pose_de_demain('CH-AC-9', technicien=tech)
        prep = InterventionPreparation.objects.create(company=self.company, intervention=interv)
        PreparationMaterielLigne.objects.create(
            company=self.company, preparation=prep, produit=self.cable,
            designation='Câble', quantite_requise=10)
        groupe = self._get()['a_charger']['equipes'][0]
        self.assertEqual((groupe['source'], groupe['lignes']), ('preparation', self.ATTENDU))
        lu = journee_de_demain(self.company, tech, date.today())
        self.assertEqual([(li['designation'], li['quantite']) for li in lu['a_charger']], [('Câble', 6)])
        self.assertEqual(lu['a_charger_source'], 'preparation')

    def test_a_charger_sans_preparation_requetes_constantes(self):
        """Lecture en lot : autant de requêtes pour 1 sortie que pour 3."""
        demain = date.today() + timedelta(days=1)
        base = (Installation.objects.filter(company=self.company)
                .select_related('client', 'company', 'devis', 'technicien_responsable'))

        def _mesure():
            with CaptureQueriesContext(connection) as ctx:
                bloc = materiel_chantiers._a_charger(
                    self.company, self.admin, demain, base.all())
            return len(ctx.captured_queries), bloc['equipes']

        self._pose_de_demain('CH-AC-3')
        une, equipes = _mesure()
        self.assertEqual(len(equipes), 1)
        self._pose_de_demain('CH-AC-4')
        self._pose_de_demain('CH-AC-5')
        trois, equipes = _mesure()
        self.assertEqual([g['lignes'] for g in equipes], [self.ATTENDU] * 3)
        self.assertEqual(trois, une)

    def test_n2a_article_hors_stock_dit_manquant_liste_preparee(self):
        """N2a — un article à stock nul était « à charger » sans mention. ROUGE
        sans la correction : pas de clé ``etat``. La ligne libre préparée n'est
        jamais à charger (N2b)."""
        from apps.installations.models import (
            InterventionPreparation, PreparationMaterielLigne,
        )
        _inst, interv = self._pose_de_demain('CH-AC-8')
        prep = InterventionPreparation.objects.create(
            company=self.company, intervention=interv)
        for i, (produit, designation) in enumerate(
                ((self.coffret, 'Coffret'), (self.cable, 'Câble'), (None, 'Collier'))):
            PreparationMaterielLigne.objects.create(
                company=self.company, preparation=prep, produit=produit,
                designation=designation, quantite_requise=1, ordre=i)
        lignes = self._get()['a_charger']['equipes'][0]['lignes']
        self.assertEqual([(li['designation'], li['etat']) for li in lignes],
                         [('Coffret', 'manquant'), ('Câble', 'a_charger')])
        self.assertEqual(set(lignes[0]), set(
            CONTRAT['exemple']['a_charger']['equipes'][0]['lignes'][0]))

    def test_technicien_lit_les_memes_lignes_dans_sa_portee(self):
        """ROUGE sans la correction : ``lignes`` vide. La sortie d'un autre
        chantier reste hors de sa portée."""
        tech = self._technicien('tech-ac')
        inst, _ = self._pose_de_demain('CH-AC-6', technicien=tech)
        self._pose_de_demain('CH-AC-7')
        equipes = self._get_en_tant_que(tech)['a_charger']['equipes']
        self.assertEqual(
            [(g['installation_id'], g['source'], g['lignes']) for g in equipes],
            [(inst.pk, 'nomenclature', self.ATTENDU)])

    def _pose_en_cours(self, ref, bom, sortis):
        """Chantier EN COURS, pose de quatre jours (hier → après-demain) par une
        équipe, aucune préparation ; ``sortis`` = ``{produit_id: quantité}``."""
        from apps.installations.models import (
            Equipe, InstallationActivity, Intervention,
        )
        from apps.installations.services import _MARQUEUR_SOLDE_VENTE
        hier = date.today() - timedelta(days=1)
        inst = self._chantier(ref, bom, pose=hier, statut=Installation.Statut.EN_COURS)
        for pid, quantite in sortis.items():
            InstallationActivity.objects.create(
                company=self.company, installation=inst,
                kind=InstallationActivity.Kind.NOTE,
                field=_MARQUEUR_SOLDE_VENTE, new_value=f'{pid}:{quantite}')
        equipe = Equipe.objects.create(company=self.company, nom=f'Équipe {ref}')
        for n in range(4):
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=hier + timedelta(days=n), equipe_ref=equipe)
        return inst

    def test_n1_pose_de_demain_tout_deja_sorti_le_dit(self):
        """Reproduit « Usine Atlas Plast » de la pile de revue (verdict du tour
        3) : chantier EN COURS, pose jour 3 sur 4 demain, aucune liste préparée,
        toute la nomenclature déjà sortie du stock (ici par le marqueur de
        solde-vente ; l'origine exacte de la sortie dans la pile n'est pas dans
        le dépôt). ROUGE sans la correction : ``lignes`` vide avec ``source`` =
        ``nomenclature``, donc l'écran écrivait « liste à préparer »."""
        self._pose_en_cours('CH-N1-A', MaterielChantiersTests._bom(self),
                            {self.coffret.id: 1, self.cable.id: 10})
        groupe = self._get()['a_charger']['equipes'][0]
        self.assertEqual((groupe['jour_rang'], groupe['jour_total']), (3, 4))
        self.assertEqual((groupe['source'], groupe['lignes']), ('deja_sorti', []))
        self.assertEqual(set(groupe), set(CONTRAT['exemple']['a_charger']['equipes'][0]))

    def test_n1_pose_en_cours_partiellement_sortie_sert_le_reste(self):
        """Garde : le reste à sortir est servi, et une nomenclature vide n'est
        jamais dite « déjà sortie »."""
        partiel = self._pose_en_cours('CH-N1-B', MaterielChantiersTests._bom(self),
                                      {self.coffret.id: 1, self.cable.id: 4})
        vide = self._pose_en_cours('CH-N1-C', [], {})
        lus = {g['installation_id']: (g['source'], g['lignes'])
               for g in self._get()['a_charger']['equipes']}
        self.assertEqual(lus[partiel.pk], ('nomenclature', [
            {'designation': 'Câble', 'quantite': 6, 'unite': 'unité',
             'etat': 'a_charger'}]))
        self.assertEqual(lus[vide.pk], ('a_renseigner', []))

    def test_installation_en_accessoires_ni_a_charger_ni_a_preparer(self):
        """« Installation et mise en service » rangée dans « Accessoires » sans
        rôle déclaré, comme dans le jeu de démonstration. ROUGE sans la
        correction : « 1 à charger » à l'écran Matériel et sur la feuille
        imprimée (même réponse), et proposée au technicien par la préparation,
        qui gardait aussi la ligne libre « Transport »."""
        from apps.installations import field_services
        from apps.installations.models import Intervention
        from apps.stock.models import Categorie
        accessoires = Categorie.objects.create(
            company=self.company, nom='Accessoires', type_equipement='accessoire')
        pose, kit = (Produit.objects.create(
            company=self.company, nom=nom, sku=sku, prix_vente=Decimal('3000'),
            quantite_stock=99, categorie=accessoires) for nom, sku in (
                ('Installation et mise en service', 'INST-ACC'),
                ('Kit fixation toiture', 'FIX-ACC')))
        inst = self._pose_en_cours('CH-ACC', [
            {'produit_id': pose.id, 'designation': pose.nom, 'quantite': 1.0,
             'nature': 'materiel'},
            {'produit_id': kit.id, 'designation': kit.nom, 'quantite': 2.0,
             'nature': 'materiel'},
            {'produit_id': None, 'designation': 'Transport', 'quantite': 1.0},
            {'produit_id': None, 'designation': 'Collier libre', 'quantite': 1.0}], {})
        lignes = self._get()['a_charger']['equipes'][0]['lignes']
        self.assertEqual([li['designation'] for li in lignes], ['Kit fixation toiture'])
        prep = field_services.ensure_preparation(
            Intervention.objects.filter(installation=inst).order_by('date_prevue').first())
        self.assertEqual(set(prep.materiel.values_list('designation', flat=True)),
                         {'Kit fixation toiture', 'Collier libre'})

    def test_prestation_declaree_par_role_hors_du_camion(self):
        """ROUGE sans la correction : « Installation × 1 » était à charger quand
        sa catégorie n'est pas une prestation, même avec le rôle DÉCLARÉ."""
        pose = Produit.objects.create(
            company=self.company, nom='Installation', sku='INST-ROLE',
            prix_vente=Decimal('3000'), role_devis='installation')
        self._pose_en_cours('CH-ROLE', [
            {'produit_id': pose.id, 'designation': 'Installation', 'quantite': 1.0},
            {'produit_id': self.cable.id, 'designation': 'Câble', 'quantite': 2.0}], {})
        lignes = self._get()['a_charger']['equipes'][0]['lignes']
        self.assertEqual([li['designation'] for li in lignes], ['Câble'])


class SansBaseTests(SimpleTestCase):
    """Verdict 10 — règles pures, sans base."""

    def test_un_manque_en_pose_compte_comme_un_manque_a_venir(self):
        from types import SimpleNamespace as N
        statuts = Installation.Statut
        a_commander = {'etat': 'a_commander'}
        chantiers = [N(pk=pk, statut=statut, annule=False) for pk, statut in enumerate(
            (statuts.SIGNE, statuts.EN_COURS, statuts.CLOTURE, statuts.EN_COURS), 1)]
        self.assertEqual([c.pk for c in materiel_chantiers.chantiers_en_manque(
            chantiers, {1: a_commander, 2: a_commander, 3: a_commander, 4: {'etat': 'complet'}})],
            [1, 2])

    def test_acht1927_lignes_du_besoin(self):
        from types import SimpleNamespace as N
        from apps.installations.approvisionnement_lot import lignes_du_besoin
        produits = {
            1: N(nom='Onduleur', fournisseur_id=7, fournisseur=N(nom='Atlas'), quantite_stock=4),
            2: N(nom='câble', fournisseur_id=7, fournisseur=N(nom='Atlas'), quantite_stock=0),
            3: N(nom='Rail', fournisseur_id=None, fournisseur=None, quantite_stock=0)}
        lignes = lignes_du_besoin(
            {1: (10, 2, 3, 1, 0), 2: (5, 0, 0, 9, 0), 3: (1, 4, 0, 0, 0)}, produits, {2: 'Moins cher'})
        self.assertEqual(
            [(li['designation'], li['manque'], li['fournisseur_nom'], li['stock_total'])
             for li in lignes],
            [('câble', 0, 'Moins cher', 0), ('Onduleur', 4, 'Atlas', 4), ('Rail', 0, None, 0)])

    def test_t63_designations_sans_prestation(self):
        from types import SimpleNamespace as N
        from apps.stock import selectors_prestation as source
        cable = N(nom='Câble 6', role_devis='accessoires', categorie=None)
        pose = N(nom='Pose', role_devis='installation', categorie=None)
        inst = N(bom=[{'produit_id': 1, 'designation': 'Câble', 'quantite': 1},
                      {'produit_id': 2, 'designation': 'Installation', 'quantite': 1},
                      {'produit_id': 3, 'designation': 'Forfait', 'quantite': 1, 'nature': 'service'},
                      {'produit_id': None, 'designation': 'Transport', 'quantite': 1},
                      {'produit_id': None, 'designation': 'Rails', 'quantite': 1}])
        with mock.patch.object(source, 'est_prestation', wraps=source.est_prestation) as regle:
            lues = materiel_chantiers._designations(
                inst, [{'designation': 'Câble 6'}], {1: cable, 2: pose})
        self.assertEqual(lues, ['Câble', 'Rails', 'Câble 6'])
        self.assertEqual(regle.call_count, 5)  # LA règle du stock, pas une copie

    def test_seul_ce_qui_sort_du_stock_est_annonce(self):
        """Ni une prestation, ni une ligne hors catalogue, ni ce que la vente a
        déjà sorti ; borné au stock en main."""
        from types import SimpleNamespace as N
        from apps.installations import field_capture

        def ligne(pk, stock, qte, applique=False):
            return N(id=pk, produit_id=pk, produit=N(quantite_stock=Decimal(stock)) if pk else None,
                     quantite_utilisee=Decimal(qte), stock_applique=applique)
        lignes = [ligne(1, 50, 12), ligne(2, 4, 5), ligne(3, 9, 1), ligne(4, 9, 3), ligne(None, 0, 2),
                  ligne(5, 9, 0), ligne(6, 0, 2), ligne(7, 9, 2, applique=True)]
        cons = N(valide=False, intervention=N(installation=N(company_id=1, bom=[])),
                 lignes=N(select_related=lambda *_a: N(all=lambda: lignes)))
        deja = {'cumul': {4: Decimal(0)}, 'sorti': {4: Decimal(3)}}
        with mock.patch.object(field_capture, '_deja_sorti_vente', return_value=deja), mock.patch(
                'apps.installations.carte_chantier.prestations_parmi', return_value={3}) as regle:
            self.assertEqual(field_capture.sorties_prevues(cons), [
                {'ligne': 1, 'quantite': Decimal(12)}, {'ligne': 2, 'quantite': Decimal(4)}])
            self.assertEqual(field_capture.produits_sortis(
                cons.intervention.installation, {1: Decimal(12), 3: Decimal(1), 4: Decimal(0)}), {1})
            regle.assert_called_with(cons.intervention.installation, {1, 3})
            cons.valide = True
            self.assertEqual(field_capture.sorties_prevues(cons), [])

    def test_l_installation_ne_compte_que_ce_qui_sort_du_stock(self):
        """« N référence(s) sortie(s) du stock » : ni stock vide, ni prestation ;
        deux réservations d'un produit : une référence. Une prestation
        n'écrit aucun mouvement, même avec un stock saisi."""
        import contextlib
        from types import SimpleNamespace as N
        from apps.installations import services
        chantier = N(pk=1, company=None, company_id=1, reference='CH-1', bom=[])
        stock = {1: 50, 2: 0, 3: 9}

        def resa(pid, qte):
            return mock.Mock(produit_id=pid, quantite=Decimal(qte), consomme=False)
        lignes = [resa(1, 12), resa(1, 3), resa(2, 5), resa(3, 1), resa(1, 0)]
        with mock.patch('django.db.transaction.atomic', contextlib.nullcontext), mock.patch.object(
                services.StockReservation, 'objects') as resas, mock.patch(
                'apps.stock.selectors.lock_produit',
                side_effect=lambda pid: N(sku=f'P{pid}', nom='', quantite_stock=Decimal(stock[pid]))), mock.patch(
                'apps.stock.services.record_stock_movement') as sortie, mock.patch(
                'apps.stock.bilan_chantier.reste_charge', return_value={}), mock.patch(
                'apps.stock.services_sortie.noter_contexte'), mock.patch(
                'apps.stock.services_sortie.verrouiller_les_articles_du_chantier'), mock.patch(
                'apps.installations.sortie_quarantaine.sortie_hors_quarantaine',
                side_effect=lambda _c, _p, main, voulu: (min(main, voulu), 0)), mock.patch(
                'apps.installations.activity.log_note') as note, mock.patch(
                'apps.installations.carte_chantier.prestations_parmi', return_value={3}):
            resas.select_for_update.return_value.filter.return_value.select_related.return_value = lignes
            self.assertEqual(services.consume_reservations(chantier, None), 1)
        self.assertEqual([a.kwargs['quantite'] for a in sortie.call_args_list],
                         [Decimal(12), Decimal(3), Decimal(0)])
        self.assertTrue(all(ligne.consomme for ligne in lignes))
        note.assert_called_once()   # le manque du produit 2, dit à part

    def test_t10_2_une_seule_tournure(self):
        def phrase(valeur, ok=False):
            return materiel_chantiers._avertissement_dossier({'pret_a_poser': {'points': [
                {'cle': 'dossier_82_21', 'ok': ok, 'valeur': valeur}]}})
        debut = 'Dossier réseau (loi 82-21) '
        self.assertEqual(
            [phrase(v) for v in ('à renseigner', 'à déposer', 'déposé, pas encore approuvé', 'refusé', None)],
            [debut + s for s in ('à renseigner', 'à déposer', 'déposé, pas encore approuvé',
                                 'refusé', 'non approuvé')])
        self.assertIsNone(phrase('Non concerné', ok=True))
