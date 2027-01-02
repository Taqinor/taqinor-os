"""L5 Reporting (D7, D8) — « Le regard du matin » : périodes, égalité de chaque
chiffre avec son propriétaire et avec ses lignes, droits et portée, requêtes
bornées. HTTP réel, données en base, aucun mock de calcul."""
import json
from datetime import date, datetime, timedelta, timezone as tz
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

from apps.crm.models import Client, Lead
from apps.installations.models import Installation
from apps.reporting.chiffres_periode import (
    arrondis_repartis, periode_de_comparaison,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    CANONICAL_SYSTEM_ROLES, COMMERCIAL_PERMISSIONS, TECHNICIEN_PERMISSIONS,
)
from apps.stock.models import Produit
from apps.ventes.models import (
    Avoir, Devis, Facture, LigneAvoir, LigneDevis, LigneFacture, Paiement,
)
from authentication.models import Company

User = get_user_model()

URL = '/api/django/reporting/regard-du-matin/'
CONTRATS = Path(__file__).resolve().parent / 'contract_samples'


def contrat(nom):
    return json.loads((CONTRATS / nom).read_text(encoding='utf-8'))


class BaseChiffres(TestCase):
    """Deux sociétés, les comptes des rôles, et de quoi poser des documents."""

    @classmethod
    def setUpTestData(cls):
        cls.co = Company.objects.create(nom='Matin Co', slug='matin-co')
        cls.autre_co = Company.objects.create(nom='Autre Co', slug='autre-co')
        cls.direction = cls.compte('m_dir', 'Directeur', dict(CANONICAL_SYSTEM_ROLES)['Directeur'])
        cls.commercial = cls.compte('m_com', 'Commercial', COMMERCIAL_PERMISSIONS)
        cls.collegue = cls.compte('m_col', 'Commercial 2', COMMERCIAL_PERMISSIONS)
        cls.technicien = cls.compte('m_tec', 'Technicien', TECHNICIEN_PERMISSIONS)
        cls.rh = cls.compte('m_rh', 'Paie seule', ['paie_voir'])
        cls.etranger = cls.compte(
            'm_etr', 'Directeur', dict(CANONICAL_SYSTEM_ROLES)['Directeur'], cls.autre_co)
        cls.cli = Client.objects.create(company=cls.co, nom='Ferme', telephone='0600000001')
        cls.produit = Produit.objects.create(
            company=cls.co, nom='Kit', sku='MATIN-P', prix_vente=Decimal('1000'), quantite_stock=0)
        cls.jour = timezone.localdate()

    @classmethod
    def compte(cls, nom, role, permissions, company=None):
        company = company or cls.co
        fiche = Role.objects.create(company=company, nom=role, permissions=list(permissions))
        return User.objects.create_user(username=nom, password='x', company=company, role=fiche)

    _n = 0

    @classmethod
    def ref(cls, prefixe):
        BaseChiffres._n += 1
        return f'{prefixe}-{BaseChiffres._n:04d}'

    def facture(self, ht='1000', emise=None, echeance=None, auteur=None, statut='emise', client=None):
        facture = Facture.objects.create(
            company=self.co, reference=self.ref('FAC'), client=client or self.cli,
            statut=statut, created_by=auteur)
        LigneFacture.objects.create(
            facture=facture, produit=self.produit, designation='Kit',
            quantite=Decimal('1'), prix_unitaire=Decimal(ht))
        emise = emise or self.jour
        Facture.objects.filter(pk=facture.pk).update(
            date_emission=emise, date_echeance=echeance or emise + timedelta(days=30), statut=statut)
        return Facture.objects.get(pk=facture.pk)

    def paiement(self, facture, montant, jour, **champs):
        """La saisie d'un paiement peut solder la facture : le statut et la
        date posés par le test sont remis ensuite."""
        champs.setdefault('mode', Paiement.Mode.VIREMENT)
        paiement = Paiement.objects.create(
            company=self.co, facture=facture, client=self.cli,
            montant=Decimal(montant), date_paiement=jour, **champs)
        if facture is not None:
            Facture.objects.filter(pk=facture.pk).update(statut=facture.statut)
        return paiement

    def devis(self, ht='1000', statut='envoye', envoi=None, signe=None, auteur=None,
              lead=None, validite=None, **champs):
        """Montants à TTC rond (500, 1000…) : un devis s'arrondit à la
        centaine TTC inférieure, et la carte hérite de cet arrondi."""
        devis = Devis.objects.create(
            company=self.co, reference=self.ref('DEV'), client=self.cli, statut=statut,
            created_by=auteur, lead=lead)
        LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Kit',
            quantite=Decimal('1'), prix_unitaire=Decimal(ht))
        if envoi is not None:
            envoi = datetime(envoi.year, envoi.month, envoi.day, 12, tzinfo=tz.utc)
        Devis.objects.filter(pk=devis.pk).update(
            statut=statut, date_envoi=envoi, date_acceptation=signe,
            date_validite=validite, **champs)
        return Devis.objects.get(pk=devis.pk)

    def lire(self, user, chemin='', attendu=200, url=URL, **params):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        reponse = api.get(url + chemin, params)
        self.assertEqual(reponse.status_code, attendu, getattr(reponse, 'data', None))
        return reponse.data

    def carte(self, user, cle, url=URL, **params):
        cartes = {c['cle']: c for c in self.lire(user, url=url, **params)['chiffres']}
        return cartes[cle]

    def assertDetailEgal(self, user, cle, url=URL, **params):
        """La liste ouverte = la carte, et la somme des lignes = le montant."""
        corps = self.lire(user, 'detail/', url=url, chiffre=cle, **params)
        self.assertEqual(corps['nombre'], len(corps['lignes']))
        if corps['montant'] is not None:
            self.assertEqual(sum(Decimal(li['montant']) for li in corps['lignes']),
                             Decimal(corps['montant']))
        return corps


class PeriodesTests(SimpleTestCase):
    def assertAvant(self, du, au, attendu, mode='avant', jour=date(2030, 1, 1)):
        def lu(texte):
            return date.fromisoformat(texte)
        self.assertEqual(periode_de_comparaison(lu(du), lu(au), mode, jour),
                         (lu(attendu[0]), lu(attendu[1])))

    def test_mois_entame_memes_jours_du_mois_precedent(self):
        self.assertAvant('2027-01-01', '2027-01-10', ('2026-12-01', '2026-12-10'))

    def test_mois_precedent_plus_court(self):
        self.assertAvant('2027-03-01', '2027-03-30', ('2027-02-01', '2027-02-28'))
        self.assertAvant('2028-03-01', '2028-03-30', ('2028-02-01', '2028-02-29'))

    def test_mois_entiers(self):
        self.assertAvant('2027-02-01', '2027-02-28', ('2027-01-01', '2027-01-31'))
        self.assertAvant('2027-01-01', '2027-03-31', ('2026-10-01', '2026-12-31'))

    def test_duree_libre(self):
        self.assertAvant('2027-01-05', '2027-01-11', ('2026-12-29', '2027-01-04'))

    def test_an_dernier_et_29_fevrier(self):
        self.assertAvant('2028-02-29', '2028-02-29', ('2027-02-28', '2027-02-28'), 'an')
        self.assertAvant('2025-02-01', '2025-02-28', ('2024-02-01', '2024-02-29'), 'an')
        self.assertAvant('2027-01-01', '2027-01-10', ('2026-01-01', '2026-01-10'), 'an')

    def test_mois_en_cours_demande_en_entier(self):
        """« Ce mois » jusqu'au 31 le 10 du mois : comparé à dix jours."""
        self.assertAvant('2027-01-01', '2027-01-31', ('2026-12-01', '2026-12-10'),
                         jour=date(2027, 1, 10))

    def test_aucune(self):
        self.assertIsNone(periode_de_comparaison(
            date(2027, 1, 1), date(2027, 1, 10), 'aucun', date(2027, 1, 10)))

    def test_lignes_arrondies_font_l_arrondi_du_total(self):
        tiers = [Decimal(100) / 3] * 3
        self.assertEqual(sum(arrondis_repartis(tiers)), Decimal('100.00'))
        self.assertEqual(arrondis_repartis([Decimal('10.01'), Decimal('3.10')]),
                         [Decimal('10.01'), Decimal('3.10')])


class EncaisseTests(BaseChiffres):
    def test_argent_recu_sans_escompte_rejet_et_avance(self):
        """L'escompte n'est jamais encaissé. Le tableau Quote-to-Cash compte
        les mêmes paiements et ajoute encore l'escompte (12,50) : le seul
        écart admis entre les deux, à retirer avec L5F956."""
        du, au = date(2026, 12, 1), date(2026, 12, 31)
        mienne = self.facture(auteur=self.commercial, emise=du)
        autre = self.facture(auteur=self.collegue, emise=du)
        self.paiement(mienne, '300', du, escompte_montant=Decimal('12.50'))
        self.paiement(mienne, '200', au, statut=Paiement.Statut.REJETE)
        self.paiement(autre, '400', au)
        self.paiement(None, '150', au)
        periode = {'du': '2026-12-01', 'au': '2026-12-31'}
        for user, attendu, nombre in (
                (self.direction, '850.00', 3), (self.commercial, '300.00', 1)):
            with self.subTest(user=user.username):
                carte = self.carte(user, 'encaisse', **periode)
                self.assertEqual((carte['montant'], carte['nombre']), (attendu, nombre))
                tableau = self.lire(
                    user, url='/api/django/ventes/dashboard/',
                    start=periode['du'], end=periode['au'])
                self.assertEqual(Decimal(tableau['factures']['montant_encaisse']) - Decimal('12.50'),
                                 Decimal(attendu))
                detail = self.assertDetailEgal(user, 'encaisse', **periode)
                self.assertEqual(detail['montant'], attendu)
        cumul = self.lire(self.direction, **periode)['encaisse_cumule']['periode']
        self.assertEqual(cumul, [{'jour': '2026-12-01', 'cumul': '300.00'},
                                 {'jour': '2026-12-31', 'cumul': '850.00'}])

    def test_facture_de_decembre_payee_en_janvier(self):
        facture = self.facture(emise=date(2026, 12, 20))
        self.paiement(facture, '1000', date(2027, 1, 8))
        janvier = self.carte(self.direction, 'encaisse', du='2027-01-01', au='2027-01-10')
        self.assertEqual(janvier['montant'], '1000.00')
        self.assertEqual(janvier['avant'], {'nombre': 0, 'montant': '0.00'})
        decembre = self.carte(self.direction, 'encaisse', du='2026-12-01', au='2026-12-31')
        self.assertEqual((decembre['nombre'], decembre['montant']), (0, '0.00'))


class CreancesTests(BaseChiffres):
    def test_balance_agee_et_retard_d_un_seul_jour(self):
        from apps.reporting.balance_export import balance_agee_rows
        aujourdhui = timezone.now().date()
        voisin = Client.objects.create(company=self.co, nom='Atelier')
        retards = {0: '100', 1: '200', 30: '300', 31: '400', 61: '500', 91: '600'}
        for jours, ht in retards.items():
            self.facture(ht, emise=aujourdhui - timedelta(days=120),
                         echeance=aujourdhui - timedelta(days=jours),
                         client=voisin if jours == 1 else None)
        corps = self.lire(self.direction)
        carte = next(c for c in corps['chiffres'] if c['cle'] == 'a_encaisser')
        self.assertEqual(carte['nombre'], 6)
        self.assertEqual(float(carte['montant']), balance_agee_rows(self.direction)[-1][-1])
        self.assertEqual(carte['en_retard']['nombre'], 5)
        self.assertEqual([(t['cle'], t['nombre']) for t in corps['tranches']],
                         [('non_echu', 1), ('1_30', 2), ('31_60', 1), ('61_90', 1), ('90_plus', 1)])
        self.assertEqual(sum(Decimal(t['montant']) for t in corps['tranches']),
                         Decimal(carte['montant']))
        relancer = corps['qui_relancer']
        self.assertEqual(relancer['nb_clients'], 2)
        self.assertEqual(relancer['montant'], carte['en_retard']['montant'])
        self.assertEqual([(li['client'], li['jours_retard'], li['telephone'])
                          for li in relancer['lignes']],
                         [('Ferme', 91, '0600000001'), ('Atelier', 1, None)])
        for cle, attendu in (('a_encaisser', carte), ('en_retard', carte['en_retard'])):
            detail = self.assertDetailEgal(self.direction, cle)
            self.assertEqual((detail['nombre'], detail['montant']),
                             (attendu['nombre'], attendu['montant']))

    def test_telephone_masque_sans_le_droit(self):
        codes = [c for c in COMMERCIAL_PERMISSIONS if c != 'client_pii_voir']
        masque = self.compte('m_pii', 'Sans coordonnées', codes)
        hier = timezone.now().date() - timedelta(days=5)
        self.facture(auteur=masque, emise=hier, echeance=hier)
        ligne, = self.lire(masque)['qui_relancer']['lignes']
        self.assertIsNone(ligne['telephone'])


class VentesTests(BaseChiffres):
    du, au = date(2026, 11, 1), date(2026, 11, 30)
    periode = {'du': '2026-11-01', 'au': '2026-11-30'}

    def test_ca_net_d_avoirs(self):
        from apps.reporting.metriques_ca import ca_facture_ht_periode
        facture = self.facture('1000', emise=self.du, auteur=self.commercial)
        avoir = Avoir.objects.create(
            company=self.co, reference=self.ref('AV'), facture=facture, client=self.cli)
        LigneAvoir.objects.create(avoir=avoir, designation='Avoir', quantite=Decimal('1'),
                                  prix_unitaire=Decimal('250'))
        Avoir.objects.filter(pk=avoir.pk).update(date_emission=self.au)
        self.facture('333.33', emise=self.au, auteur=self.collegue)
        self.facture('77.77', emise=self.au, statut='brouillon')
        for user, attendu in ((self.direction, '1083.33'), (self.commercial, '750.00')):
            detail = self.assertDetailEgal(user, 'ca_facture', **self.periode)
            self.assertEqual(detail['montant'], attendu)
            self.assertEqual(Decimal(detail['montant']), ca_facture_ht_periode(
                self.co, self.du, self.au, user=user).quantize(Decimal('0.01')))
            self.assertEqual(self.carte(user, 'ca_facture', **self.periode)['montant'], attendu)

    def avoir(self, facture, ht, emis, **champs):
        avoir = Avoir.objects.create(
            company=self.co, reference=self.ref('AV'), facture=facture, client=self.cli, **champs)
        LigneAvoir.objects.create(avoir=avoir, designation='Avoir', quantite=Decimal('1'),
                                  prix_unitaire=Decimal(ht))
        Avoir.objects.filter(pk=avoir.pk).update(date_emission=emis)
        return avoir

    def test_un_avoir_baisse_son_mois_jamais_celui_de_sa_facture(self):
        decembre = {'du': '2026-12-01', 'au': '2026-12-31'}
        remisee = self.facture('1000', emise=self.du, auteur=self.commercial)
        annulee = self.facture('2000', emise=self.du, auteur=self.commercial)
        clos = self.carte(self.direction, 'ca_facture', **self.periode)
        self.assertEqual((clos['nombre'], clos['montant']), (2, '3000.00'))
        emis = date(2026, 12, 5)
        partiel = self.avoir(remisee, '250', emis)
        self.avoir(remisee, '70', emis, statut='annulee')
        self.avoir(annulee, '2000', emis)
        Facture.objects.filter(pk=annulee.pk).update(statut='annulee')
        self.facture('5000', emise=emis, statut='annulee')  # jamais émise : sans avoir
        for user in (self.direction, self.commercial):
            # Le mois clos n'a pas bougé, ni par l'avoir ni par l'annulation.
            self.assertEqual(self.carte(user, 'ca_facture', **self.periode)['montant'], '3000.00')
            detail = self.assertDetailEgal(user, 'ca_facture', **decembre)
            self.assertEqual((detail['nombre'], detail['montant']), (2, '-2250.00'))
        ligne = next(li for li in detail['lignes'] if li['id'] == partiel.pk)
        self.assertEqual((ligne['type'], ligne['montant'], ligne['lien_id'], ligne['date']),
                         ('avoir', '-250.00', remisee.pk, '2026-12-05'))
        self.assertEqual(self.carte(self.collegue, 'ca_facture', **decembre)['montant'], '0.00')

    def test_signe_reste_malgre_une_revision_plus_chere(self):
        from apps.reporting.metriques_ca import ca_signe_ht
        v2 = self.devis('9000', statut='brouillon', auteur=self.commercial)
        v1 = self.devis('1000', statut='accepte', envoi=self.du, signe=self.au,
                        auteur=self.commercial, superseded_by=v2, is_active=False)
        self.devis('500', statut='accepte', signe=self.au, auteur=self.collegue)
        detail = self.assertDetailEgal(self.commercial, 'devis_signes', **self.periode)
        self.assertEqual([li['id'] for li in detail['lignes']], [v1.pk])
        self.assertEqual(detail['montant'], '1000.00')
        for user in (self.direction, self.commercial):
            self.assertEqual(
                Decimal(self.carte(user, 'devis_signes', **self.periode)['montant']),
                ca_signe_ht(self.co, user, period=(self.du, self.au)))

    def test_envoyes_de_la_periode(self):
        self.devis('1500', envoi=self.du)
        self.devis('800', envoi=self.au + timedelta(days=1))
        detail = self.assertDetailEgal(self.direction, 'devis_envoyes', **self.periode)
        self.assertEqual((detail['nombre'], detail['montant']), (1, '1500.00'))
        self.assertEqual(detail['lignes'][0]['date'], '2026-11-01')

    def test_pipeline_et_devis_expirants(self):
        """Un devis expire à la FIN de son dernier jour ; un devis sans lead
        compte comme les autres."""
        def dans(jours):
            return self.jour + timedelta(days=jours)
        envoi = dans(-10)
        self.devis('50', envoi=envoi, validite=dans(-1))
        finit = self.devis('100', envoi=envoi, validite=self.jour)
        bientot = self.devis('200', envoi=envoi, validite=dans(7))
        self.devis('400', envoi=envoi, validite=dans(8))
        self.devis('800', statut='accepte', envoi=envoi, signe=self.jour, validite=dans(7))
        corps = self.lire(self.direction)
        pipeline = next(c for c in corps['chiffres'] if c['cle'] == 'pipeline')
        self.assertEqual(pipeline['nombre'], 3)
        self.assertEqual(Decimal(pipeline['montant']), sum(
            d.total_ttc for d in Devis.objects.filter(
                statut='envoye', date_validite__gte=self.jour)))
        self.assertEqual(self.assertDetailEgal(self.direction, 'pipeline')['montant'],
                         pipeline['montant'])
        expirants = corps['a_traiter']['devis_expirants']
        self.assertEqual([li['id'] for li in expirants['lignes']], [finit.pk, bientot.pk])
        self.assertEqual(expirants['nombre'], 2)
        self.assertEqual(expirants['lignes'][1]['expire_le'], dans(7).isoformat())


class DroitsTests(BaseChiffres):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        for statut, annule in (('signe', False), ('en_cours', False), ('receptionne', False),
                               ('cloture', False), ('en_cours', True)):
            chantier = Installation.objects.create(
                company=cls.co, reference=cls.ref('CH'), client=cls.cli,
                technicien_responsable=cls.technicien)
            Installation.objects.filter(pk=chantier.pk).update(statut=statut, annule=annule)

    def test_direction_lit_tout(self):
        corps = self.lire(self.direction)
        self.assertEqual(corps['portee'], 'societe')
        self.assertEqual(corps['absents'], [])
        self.assertEqual([c['cle'] for c in corps['chiffres']], [
            'devis_signes', 'ca_facture', 'devis_envoyes', 'pipeline', 'encaisse',
            'a_encaisser', 'chantiers_en_cours'])
        self.assertEqual(corps['chiffres'][-1]['nombre'], 2)
        self.assertEqual(self.assertDetailEgal(self.direction, 'chantiers_en_cours')['nombre'], 2)

    def test_forme_du_contrat(self):
        exemple = contrat('regard_matin.json')
        corps = self.lire(self.direction)
        self.assertEqual(set(corps), set(exemple['exemple']))
        for recu, attendu in zip(corps['chiffres'], exemple['exemple']['chiffres']):
            self.assertEqual(set(recu), set(attendu), recu['cle'])
        for bloc in ('a_traiter', 'qui_relancer', 'encaisse_cumule'):
            self.assertEqual(set(corps[bloc]), set(exemple['exemple'][bloc]))
        self.facture(emise=self.jour)
        detail = self.lire(self.direction, 'detail/', chiffre='ca_facture')
        modele = exemple['detail']['exemple']
        self.assertEqual(set(detail), set(modele))
        self.assertEqual(set(detail['lignes'][0]), set(modele['lignes'][0]))

    def test_commercial_ne_lit_que_le_sien(self):
        lead = Lead.objects.create(company=self.co, nom='L', owner=self.commercial)
        hier = self.jour - timedelta(days=1)
        for auteur in (self.commercial, self.collegue):
            facture = self.facture('1000', auteur=auteur, echeance=hier)
            self.paiement(facture, '100', self.jour)
            self.devis('1000', envoi=self.jour, auteur=auteur)
            self.devis('1000', statut='accepte', envoi=self.jour, signe=self.jour, auteur=auteur)
        # Le devis d'un collègue sur SON lead est à lui aussi.
        partage = self.devis('50', envoi=self.jour, auteur=self.collegue, lead=lead)
        corps = self.lire(self.commercial)
        self.assertEqual(corps['portee'], 'soi')
        nombres = {c['cle']: c['nombre'] for c in corps['chiffres']}
        self.assertEqual(nombres, {
            'devis_signes': 1, 'ca_facture': 1, 'devis_envoyes': 3, 'pipeline': 2,
            'encaisse': 1, 'a_encaisser': 1})
        self.assertEqual(corps['absents'], [
            {'cle': 'chantiers_en_cours', 'motif': 'Votre rôle ne lit pas les chantiers.'}])
        self.lire(self.commercial, 'detail/', 403, chiffre='chantiers_en_cours')
        ids = {li['id'] for li in self.lire(
            self.commercial, 'detail/', chiffre='devis_envoyes')['lignes']}
        self.assertEqual(ids, set(Devis.objects.filter(
            created_by=self.commercial).values_list('pk', flat=True)) | {partage.pk})

    def test_sans_droit_ventes_aucun_montant(self):
        self.facture('1000')
        self.devis('1000', envoi=self.jour)
        argent = ['devis_signes', 'ca_facture', 'devis_envoyes', 'pipeline', 'encaisse',
                  'a_encaisser']
        for user, lus in ((self.technicien, ['chantiers_en_cours']), (self.rh, [])):
            with self.subTest(user=user.username):
                corps = self.lire(user)
                self.assertEqual([c['cle'] for c in corps['chiffres']], lus)
                self.assertEqual([a['cle'] for a in corps['absents']][:6], argent)
                for bloc in ('encaisse_cumule', 'tranches', 'qui_relancer'):
                    self.assertIsNone(corps[bloc])
                self.assertIsNone(corps['a_traiter']['devis_expirants'])
                self.assertIsNone(corps['a_traiter']['relances'])
                for cle in argent + ['en_retard']:
                    self.lire(user, 'detail/', 403, chiffre=cle)
        self.assertEqual(self.carte(self.technicien, 'chantiers_en_cours')['nombre'], 2)
        self.lire(self.rh, 'detail/', 403, chiffre='chantiers_en_cours')

    def test_autre_societe_et_compte_sans_societe(self):
        self.facture('1000')
        self.devis('1000', envoi=self.jour)
        self.assertEqual({c['nombre'] for c in self.lire(self.etranger)['chiffres']}, {0})
        self.assertEqual(
            self.lire(self.etranger, 'detail/', chiffre='a_encaisser')['lignes'], [])
        racine = User.objects.create_superuser(username='m_racine', password='x')
        User.objects.filter(pk=racine.pk).update(company=None)
        racine.refresh_from_db()
        self.lire(racine, attendu=403)
        self.lire(racine, 'detail/', 403, chiffre='a_encaisser')

    def test_anonyme_refuse(self):
        self.assertIn(APIClient().get(URL).status_code, (401, 403))

    def test_approbations_et_relances(self):
        from apps.automation.models import AutomationApproval
        from apps.crm.models import RelanceEtape
        AutomationApproval.objects.create(company=self.co, description='Remise de 12 %')
        AutomationApproval.objects.create(company=self.autre_co, description='Ailleurs')
        for owner in (self.commercial, self.collegue):
            lead = Lead.objects.create(company=self.co, nom='L', owner=owner)
            RelanceEtape.objects.create(
                company=self.co, lead=lead, due_date=self.jour - timedelta(days=30),
                canal=RelanceEtape.Canal.values[0])
        traiter = self.lire(self.commercial)['a_traiter']
        self.assertEqual(traiter['approbations']['nombre'], 1)
        ligne, = traiter['approbations']['lignes']
        self.assertEqual((ligne['source'], ligne['titre']), ('automation', 'Remise de 12 %'))
        self.assertNotIn('montant', ligne)
        self.assertEqual(traiter['relances'], {'en_retard': 1})
        self.assertEqual(self.lire(self.direction)['a_traiter']['relances'], {'en_retard': 2})


class ParametresTests(BaseChiffres):
    def test_dates_illisibles_et_periode_inversee(self):
        for nom, valeur in (('du', '2027-13-01'), ('au', 'hier'), ('du', '0001-01-01'),
                            ('comparer', 'demain')):
            self.assertIn(nom, self.lire(self.direction, attendu=400, **{nom: valeur}))
            self.assertIn(nom, self.lire(self.direction, 'detail/', 400,
                                         chiffre='encaisse', **{nom: valeur}))
        self.lire(self.direction, attendu=409, du='2027-01-10', au='2027-01-01')

    def test_chiffre_inconnu(self):
        self.assertIn('chiffre', self.lire(self.direction, 'detail/', 400, chiffre='marge'))
        self.assertIn('chiffre', self.lire(self.direction, 'detail/', 400))

    def test_premier_du_mois_sans_rien(self):
        with mock.patch('apps.reporting.chiffres_periode.aujourd_hui_local',
                        return_value=date(2027, 3, 1)):
            corps = self.lire(self.direction)
        self.assertEqual(corps['periode'], {'du': '2027-03-01', 'au': '2027-03-01'})
        self.assertEqual(corps['comparaison'], {'du': '2027-02-01', 'au': '2027-02-01'})
        for carte in corps['chiffres']:
            self.assertEqual(carte['nombre'], 0)
            self.assertIn(carte['montant'], ('0.00', None))
        self.assertEqual(corps['encaisse_cumule'], {'periode': [], 'avant': []})
        self.assertEqual(corps['qui_relancer'],
                         {'nb_clients': 0, 'montant': '0.00', 'lignes': []})

    def test_sans_comparaison(self):
        corps = self.lire(self.direction, comparer='aucun')
        self.assertIsNone(corps['comparaison'])
        self.assertEqual({c['avant'] for c in corps['chiffres']}, {None})

    def test_chaque_tranche_ouvre_ses_factures(self):
        for retard in (-5, 1, 30, 31, 91):
            self.facture('100', emise=self.jour - timedelta(days=120),
                         echeance=self.jour - timedelta(days=retard))
        tranches = self.lire(self.direction)['tranches']
        self.assertEqual([t['nombre'] for t in tranches], [1, 2, 1, 0, 1])
        for tranche in tranches:
            corps = self.lire(self.direction, 'detail/',
                              chiffre='retard_' + tranche['cle'])
            self.assertEqual((corps['nombre'], corps['montant'], len(corps['lignes'])),
                             (tranche['nombre'], tranche['montant'], tranche['nombre']))

    def test_detail_borne_le_dit(self):
        for _ in range(3):
            self.facture('100')
        with mock.patch('apps.reporting.chiffres_periode.LIGNES_MAX', 2):
            corps = self.lire(self.direction, 'detail/', chiffre='ca_facture')
        self.assertEqual((corps['coupe'], corps['nombre'], corps['montant'], len(corps['lignes'])),
                         (3, 3, '300.00', 2))


class RequetesTests(BaseChiffres):
    def _lot(self, nombre):
        for _ in range(nombre):
            client = Client.objects.create(company=self.co, nom='C')
            facture = self.facture(emise=self.jour, client=client,
                                   echeance=self.jour - timedelta(days=3))
            self.paiement(facture, '100', self.jour)
            self.devis(envoi=self.jour, validite=self.jour + timedelta(days=3))
            self.devis(envoi=self.jour)
            self.devis(statut='accepte', envoi=self.jour, signe=self.jour)
            Installation.objects.create(company=self.co, reference=self.ref('CH'), client=client)

    def _mesure(self, chemin='', **params):
        with CaptureQueriesContext(connection) as ctx:
            self.lire(self.direction, chemin, **params)
        return len(ctx.captured_queries)

    def test_constantes(self):
        self._lot(2)
        self._mesure()
        page = self._mesure()
        details = {cle: self._mesure('detail/', chiffre=cle)
                   for cle in ('encaisse', 'ca_facture', 'devis_signes', 'pipeline', 'en_retard')}
        self._lot(8)
        self.assertLessEqual(self._mesure(), page)
        for cle, avant in details.items():
            self.assertLessEqual(self._mesure('detail/', chiffre=cle), avant, cle)
