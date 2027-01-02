"""L5 Reporting (D9) — « Mes chiffres » : attribution à UNE personne, taux,
objectif du CRM, portée (un collègue hors portée → 403), requêtes bornées."""
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.crm.models import Lead, ObjectifCommercial, RelanceEtape
from apps.reporting.tests_regard_matin import BaseChiffres, contrat

URL = '/api/django/reporting/mes-chiffres/'
PERIODE = {'du': '2026-11-01', 'au': '2026-11-30'}
DEBUT, FIN = date(2026, 11, 1), date(2026, 11, 30)


class MesChiffresTests(BaseChiffres):
    def moi(self, user, chemin='', attendu=200, **params):
        return self.lire(user, chemin, attendu, url=URL, **{**PERIODE, **params})

    def cartes(self, user, **params):
        return {c['cle']: c for c in self.moi(user, **params)['chiffres']}

    def test_un_devis_compte_pour_une_seule_personne(self):
        """Responsable du lead, sinon auteur : le devis que j'écris sur le lead
        d'un collègue est à lui."""
        a_moi = Lead.objects.create(company=self.co, nom='A', owner=self.commercial)
        a_lui = Lead.objects.create(company=self.co, nom='B', owner=self.collegue)
        libre = Lead.objects.create(company=self.co, nom='C')
        self.devis('500', envoi=DEBUT, auteur=self.collegue, lead=a_moi)
        self.devis('1000', envoi=DEBUT, auteur=self.commercial, lead=a_lui)
        self.devis('2000', envoi=DEBUT, auteur=self.commercial, lead=libre)
        self.devis('4000', envoi=DEBUT, auteur=self.commercial)
        mien = self.cartes(self.commercial)['devis_envoyes']
        sien = self.cartes(self.collegue)['devis_envoyes']
        self.assertEqual((mien['nombre'], mien['montant']), (3, '6500.00'))
        self.assertEqual((sien['nombre'], sien['montant']), (1, '1000.00'))

    def test_meme_population_que_le_regard_du_matin(self):
        """Le devis que j'écris sur le lead d'un collègue est à lui, ici
        comme sur ma page du matin ; les parts s'additionnent."""
        a_lui = Lead.objects.create(company=self.co, nom='B', owner=self.collegue)
        self.devis('1000', statut='accepte', envoi=DEBUT, signe=FIN,
                   auteur=self.commercial, lead=a_lui)
        self.devis('50000', statut='accepte', envoi=DEBUT, signe=FIN,
                   auteur=self.commercial)
        for user, attendu in ((self.commercial, '50000.00'),
                              (self.collegue, '1000.00'),
                              (self.direction, '51000.00')):
            matin = {c['cle']: c for c in self.lire(user, **PERIODE)['chiffres']}
            for cle in ('devis_signes', 'devis_envoyes'):
                self.assertEqual(matin[cle]['montant'], attendu, (user, cle))
                if user != self.direction:
                    self.assertEqual(self.cartes(user)[cle]['montant'], attendu)

    def test_taux_numerateur_et_signes(self):
        """Le signé se compte à la signature ; le taux, sur les envoyés."""
        from apps.ventes.selectors import taux_acceptation_periode
        avant = DEBUT - timedelta(days=5)
        revision = self.devis('9000', statut='brouillon', auteur=self.commercial)
        signe = self.devis('1000', statut='accepte', envoi=DEBUT, signe=FIN,
                           auteur=self.commercial, superseded_by=revision, is_active=False)
        ancien = self.devis('500', statut='accepte', envoi=avant, signe=DEBUT,
                            auteur=self.commercial)
        for _ in range(2):
            self.devis('1500', envoi=FIN, auteur=self.commercial)
        cartes = self.cartes(self.commercial)
        self.assertEqual((cartes['devis_signes']['nombre'], cartes['devis_signes']['montant']),
                         (2, '1500.00'))
        taux = cartes['taux_signature']
        self.assertEqual((taux['pct'], taux['signes'], taux['envoyes']), (33.3, 1, 3))
        self.assertEqual(taux['pct'], taux_acceptation_periode(
            self.co, DEBUT, FIN, commercial_id=self.commercial.pk)['taux_pct'])
        self.assertEqual(taux['avant'], {'pct': 100.0, 'signes': 1, 'envoyes': 1})
        for cle, ids in (('devis_signes', {signe.pk, ancien.pk}), ('envoyes_signes', {signe.pk})):
            detail = self.assertDetailEgal(self.commercial, cle, url=URL, **PERIODE)
            self.assertEqual({li['id'] for li in detail['lignes']}, ids)

    def test_sans_envoi_pas_de_taux(self):
        cartes = self.cartes(self.commercial)
        self.assertEqual(cartes['devis_signes']['montant'], '0.00')
        self.assertIsNone(cartes['taux_signature']['pct'])

    def test_portee(self):
        self.devis('1500', envoi=DEBUT, auteur=self.collegue)
        pk = self.collegue.pk
        for refuse in (pk, self.etranger.pk, 999999):
            self.moi(self.commercial, attendu=403, commercial=refuse)
            self.moi(self.commercial, 'detail/', 403, chiffre='devis_envoyes', commercial=refuse)
        self.moi(self.direction, attendu=403, commercial=self.etranger.pk)
        self.moi(self.commercial, attendu=400, commercial='abc')
        corps = self.moi(self.direction, commercial=pk)
        self.assertEqual(corps['personne'], {'id': pk, 'nom': 'm_col', 'moi': False})
        self.assertEqual(corps['chiffres'][0]['montant'], '1500.00')
        self.assertEqual(corps['commerciaux'], [{'id': pk, 'nom': 'm_col'}])
        # Un commercial ne voit pas même le nom de son collègue.
        self.assertEqual(self.moi(self.commercial)['commerciaux'], [])

    def test_sans_droit_ou_sans_societe(self):
        for user in (self.technicien, self.rh):
            corps = self.moi(user)
            self.assertEqual((corps['chiffres'], corps['commerciaux']), ([], []))
            self.assertEqual(len(corps['absents']), 3)
            self.assertIsNone(corps['objectif'])
            self.assertIsNone(corps['relances'])
            self.moi(user, 'detail/', 403, chiffre='devis_signes')
        self.commercial.company = None
        self.commercial.save()
        self.moi(self.commercial, attendu=403)

    def test_objectif_en_ht_et_cible_ttc_a_ressaisir(self):
        """Le réalisé est le signé HT de la carte ; une cible déjà saisie, en
        TTC, n'est ni convertie ni comparée tant qu'elle n'est pas ressaisie."""
        self.assertIsNone(self.moi(self.commercial)['objectif'])
        commun = {'company': self.co, 'metric': 'ca_signe', 'period_year': 2026}
        ObjectifCommercial.objects.create(
            owner=self.collegue, period_type='month', period_month=11, cible=Decimal('7'), **commun)
        ObjectifCommercial.objects.create(
            owner=self.commercial, period_type='year', cible=Decimal('90000'), **commun)
        self.assertEqual(self.moi(self.commercial)['objectif']['cible'], '90000.00')
        lead = Lead.objects.create(company=self.co, nom='A', owner=self.commercial)
        self.devis('1000', statut='accepte', envoi=DEBUT, signe=FIN,
                   auteur=self.commercial, lead=lead)
        self.devis('500', statut='accepte', envoi=DEBUT, signe=FIN, auteur=self.commercial)
        ObjectifCommercial.objects.create(
            owner=self.commercial, period_type='month', period_month=11,
            cible=Decimal('3000'), **commun)
        objectif = self.moi(self.commercial)['objectif']
        attendu = {'du': '2026-11-01', 'au': '2026-11-30', 'cible': '3000.00',
                   'realise': '1500.00', 'base': 'HT'}
        self.assertEqual(objectif, {
            **attendu, 'cible_base': 'TTC', 'reste': None, 'pct': None})
        self.assertEqual(self.cartes(self.commercial)['devis_signes']['montant'],
                         objectif['realise'])
        with mock.patch.object(ObjectifCommercial, 'base_saisie', 'HT', create=True):
            self.assertEqual(self.moi(self.commercial)['objectif'], {
                **attendu, 'cible_base': 'HT', 'reste': '1500.00', 'pct': 50.0})

    def test_relances_de_la_personne(self):
        for owner, recul in ((self.commercial, 30), (self.commercial, 0), (self.collegue, 30)):
            lead = Lead.objects.create(company=self.co, nom='L', owner=owner)
            RelanceEtape.objects.create(
                company=self.co, lead=lead, due_date=self.jour - timedelta(days=recul),
                canal=RelanceEtape.Canal.values[0])
        attendu = {'en_retard': 1, 'aujourdhui': 1}
        self.assertEqual(self.moi(self.commercial)['relances'], attendu)
        self.assertEqual(self.moi(self.direction, commercial=self.commercial.pk)['relances'], attendu)

    def test_forme_du_contrat_sans_commission(self):
        exemple = contrat('mes_chiffres.json')['exemple']
        corps = self.moi(self.commercial)
        self.assertEqual(set(corps), set(exemple))
        for recu, attendu in zip(corps['chiffres'], exemple['chiffres']):
            self.assertEqual(set(recu), set(attendu))
        self.assertNotIn('commission', str(corps).lower())

    def test_requetes_constantes(self):
        def mesure():
            with CaptureQueriesContext(connection) as ctx:
                self.moi(self.commercial)
            return len(ctx.captured_queries)

        def lot(nombre):
            for _ in range(nombre):
                lead = Lead.objects.create(company=self.co, nom='L', owner=self.commercial)
                self.devis(envoi=DEBUT, lead=lead)
                self.devis(statut='accepte', envoi=DEBUT, signe=FIN, auteur=self.commercial)
        lot(2)
        mesure()
        avant = mesure()
        lot(8)
        self.assertLessEqual(mesure(), avant)
