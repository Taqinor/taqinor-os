"""QJR410 — trois petits écarts de chiffre CLIENT sur le document, corrigés
ensemble parce qu'ils vivent dans le même bloc de rendu.

TESTS ROUGES D'ABORD, un par écart :

(a) **S8-F6** — ``_ref_total = total_sans if sans_ok else total_avec`` était
    clavé sur ``sans_ok``, et ``etude["payback"] = roi["roi_s"]`` câblé en dur
    sur le ROI « sans ». Sur un document dont l'option TITRÉE est « avec », la
    carte « Prix par kWc » et le payback décrivaient donc l'option SANS — un
    chiffre CLIENT qui décrit une offre que le document ne porte pas.

(b) **S8-F8** — le document arrondissait le prix unitaire remisé à 2 décimales
    AVANT de le multiplier par la quantité, puis alimentait le noyau monnaie
    avec ce PU déjà arrondi, là où ``Devis.total_ht`` appelle LE MÊME
    ``totaux()`` sur les lignes BRUTES : même fonction, deux entrées.

(c) **S8-F7** — ``domain.scenario.puissance_kwc_du_devis``, unique
    propriétaire déclaré du kWc d'un devis, SOMMAIT les lignes panneau des
    DEUX variantes : sur un devis à deux options aux champs PV divergents il
    stockait un compte de panneaux qui n'existe sur aucune des deux options.
    (Constat « low » : aucune surface client prouvée — aucun impact client
    n'est inventé ici.)

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_qjr410_chiffres_document"
"""
from decimal import Decimal

from django.test import TestCase

from apps.ventes.models import LigneDevis
from apps.ventes.quote_engine.builder import build_quote_data
from apps.ventes.tests._quote_engine_common import (
    DEUX_OPTIONS, make_client, make_company, make_devis, make_user,
)


LIGNES_DEUX_OPTIONS = [
    ('Onduleur réseau Huawei 10kW Triphasé', '1', '16666.67'),
    ('Onduleur hybride Deye 10kW Triphasé', '1', '23333.33'),
    ('Batterie Dyness 10 kWh', '1', '25000'),
    ('Panneau Canadian Solar 710W', '14', '1166.67'),
    ('Installation', '1', '5000'),
]

#: (b) — une ligne REMISÉE de quantité 3 : 999,99 × (1 − 7 %) = 929,9907, un
#: prix unitaire dont l'arrondi à 2 décimales change le total de la ligne.
LIGNE_REMISEE = [
    ('Onduleur réseau Huawei 10kW Triphasé', '1', '16666.67'),
    ('Optimiseur de puissance', '3', '999.99'),
    ('Panneau Canadian Solar 710W', '14', '1166.67'),
]

#: (c) — deux champs PV DIVERGENTS : 12 panneaux « sans », 16 « avec ».
LIGNES_VARIANTES = [
    ('Onduleur réseau Huawei 10kW Triphasé', '1', '16666.67', 'sans'),
    ('Onduleur hybride Deye 10kW Triphasé', '1', '23333.33', 'avec'),
    ('Batterie Dyness 10 kWh', '1', '25000', 'avec'),
    ('Panneau Canadian Solar 710W', '12', '1166.67', 'sans'),
    ('PV Panneau Canadian Solar 710W', '16', '1166.67', 'avec'),
    ('Installation', '1', '5000', ''),
]


class _Base(TestCase):

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self._seq = 0

    def _devis(self, lignes, etude_params=None, variantes=False):
        self._seq += 1
        devis = make_devis(
            self.company, self.user, self.client_obj,
            [ligne[:3] for ligne in lignes],
            reference='DEV-QJR410-%04d' % self._seq,
            etude_params=etude_params)
        if variantes:
            for ligne, source in zip(devis.lignes.order_by('id'), lignes):
                ligne.variante = source[3]
                ligne.save(update_fields=['variante'])
        return devis


class A_PrixKwcEtPaybackSuiventLOptionTitree(_Base):
    """(a) S8-F6."""

    ETUDE = dict(DEUX_OPTIONS, production_annuelle=14000,
                 economies_annuelles=20000)

    def test_le_payback_decrit_l_option_titree(self):
        """ROUGE AVANT : payback = total « sans » / économies, alors que le
        document titre l'option « avec »."""
        devis = self._devis(LIGNES_DEUX_OPTIONS, etude_params=self.ETUDE)
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        self.assertEqual(data['nb_options'], 2)
        # AMOT15 — le payback n'est plus le ratio LINÉAIRE total/économie : il
        # est le croisement de la courbe 25 ans de l'option titrée (« avec »).
        self.assertEqual(data['etude']['payback'], data['roi_a'])
        self.assertNotEqual(data['roi_a'], data['roi_s'])

    def test_le_prix_par_kwc_decrit_l_option_titree(self):
        devis = self._devis(LIGNES_DEUX_OPTIONS, etude_params=self.ETUDE)
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        kwc = data['puissance_kwc']
        self.assertTrue(kwc)
        self.assertEqual(data['etude']['prix_kwc'],
                         round(data['total_avec'] / kwc))


class B_LeTotalDuDocumentEgaleCeluiDuDevis(_Base):
    """(b) S8-F8 — même fonction, une seule entrée."""

    def setUp(self):
        super().setUp()
        self.devis = self._devis(LIGNE_REMISEE,
                                 etude_params={'scenario': 'Sans batterie'})
        LigneDevis.objects.filter(
            devis=self.devis,
            designation='Optimiseur de puissance').update(remise=Decimal('7'))
        self.devis.refresh_from_db()

    def test_le_document_et_le_devis_sont_d_accord_au_centime(self):
        """ROUGE AVANT : le PU remisé était arrondi à 2 décimales AVANT d'être
        multiplié par 3 — les deux totaux dérivaient."""
        data = build_quote_data(self.devis, {'pdf_mode': 'onepage'})
        document = Decimal(str(data['totaux_all']['ht_net']))
        devis_ht = Decimal(str(self.devis.total_ht))
        self.assertLessEqual(
            abs(document - devis_ht), Decimal('0.01'),
            'document %s != Devis.total_ht %s' % (document, devis_ht))

    def test_le_total_de_ligne_imprime_est_celui_qui_est_facture(self):
        data = build_quote_data(self.devis, {'pdf_mode': 'onepage'})
        ligne = [it for it in data['all_items']
                 if it['designation'] == 'Optimiseur de puissance'][0]
        exact = (Decimal('999.99') * Decimal('0.93') * Decimal('3'))
        imprime = (Decimal(str(ligne['prix_unit_ht']))
                   * Decimal(str(ligne['quantite'])))
        self.assertLessEqual(abs(imprime - exact), Decimal('0.01'))


class C_LeKwcStockeEstCeluiDUneOption(_Base):
    """(c) S8-F7."""

    def test_le_kwc_n_est_pas_la_somme_des_deux_variantes(self):
        """ROUGE AVANT : 12 + 16 = 28 panneaux, un compte qui n'existe sur
        aucune des deux options."""
        from apps.ventes.domain.scenario import puissance_kwc_du_devis
        devis = self._devis(LIGNES_VARIANTES,
                            etude_params=dict(DEUX_OPTIONS), variantes=True)
        kwc = puissance_kwc_du_devis(devis)
        self.assertIsNotNone(kwc)
        # L'option AVEC porte 16 panneaux × 710 W = 11,36 kWc.
        self.assertEqual(kwc, round(16 * 710 / 1000, 2))

    def test_le_kwc_servi_au_crm_est_celui_de_l_option_acceptee(self):
        """Accepté « sans » : 12 panneaux ; accepté « avec » : 16. Non accepté,
        l'option mise en avant. Le kWc du document ne bouge jamais."""
        from apps.crm.models import Lead
        from apps.ventes.domain.scenario import puissance_kwc_du_devis
        from apps.ventes.selectors import conception_pour_lead
        lead = Lead.objects.create(company=self.company, nom='Deux options')
        devis = self._devis(LIGNES_VARIANTES,
                            etude_params=dict(DEUX_OPTIONS), variantes=True)
        devis.lead = lead
        document = build_quote_data(devis, {'pdf_mode': 'full'})['puissance_kwc']
        for statut, option, panneaux in (
                ('envoye', '', 16), ('accepte', 'sans_batterie', 12),
                ('accepte', 'avec_batterie', 16)):
            with self.subTest(statut=statut, option=option):
                devis.statut, devis.option_acceptee = statut, option
                devis.save(update_fields=['lead', 'statut', 'option_acceptee'])
                servi = conception_pour_lead(lead, self.company)['devis']
                self.assertEqual(
                    (servi['id'], servi['kwc']),
                    (devis.pk, round(panneaux * 710 / 1000, 2)))
                self.assertEqual(puissance_kwc_du_devis(devis),
                                 round(16 * 710 / 1000, 2))
                self.assertEqual(
                    build_quote_data(devis, {'pdf_mode': 'full'})['puissance_kwc'],
                    document)

    def _lead_signe(self, option='sans_batterie'):
        """Un lead signé à deux options, puis un brouillon plus récent, plus
        grand et plus cher, et une conception recalculée sur ce brouillon."""
        import copy
        import json
        from pathlib import Path

        from apps.crm.models import Lead
        from apps.ventes.models import ConceptionLead
        lead = Lead.objects.create(company=self.company, nom='Signé')
        horaire = {'annuel': {
            'production_kwh': 13000, 'economie_sans_mad': 9000, 'economie_avec_mad': 12000,
            'consommation_kwh': 15000, 'taux_autoconso_sans': 0.5, 'taux_autoconso_avec': 0.8,
            'couverture_sans': 0.4, 'couverture_avec': 0.7}, 'mois': []}
        signe = self._devis(LIGNES_VARIANTES, variantes=True, etude_params=dict(
            DEUX_OPTIONS, etude_horaire=horaire, etude_horaire_sans=horaire))
        brouillon = self._devis(LIGNES_DEUX_OPTIONS[:3] + [
            ('Panneau Canadian Solar 710W', '40', '1166.67')], etude_params=dict(DEUX_OPTIONS))
        signe.statut, signe.option_acceptee, signe.lead = 'accepte', option, lead
        signe.save(update_fields=['statut', 'option_acceptee', 'lead'])
        brouillon.lead = lead
        brouillon.save(update_fields=['lead'])
        contrat = Path(__file__).resolve().parents[1] / 'contract_samples' / 'conception_lead.json'
        ex = copy.deepcopy(json.loads(contrat.read_text(encoding='utf-8'))['exemple'])
        for table in ex['valeurs'].values():
            table['nb_panneaux']['valeur'], table['puissance_kwc']['valeur'] = 40, 28.4
        ConceptionLead.objects.create(
            company=self.company, lead=lead, version=3, courante=True, **{cle: ex[cle] for cle in (
                'etat', 'marche', 'option_retenue', 'valeurs', 'blocs', 'suppositions', 'entrees_utilisees',
                'empreinte', 'niveau_regles', 'version_moteur', 'declencheur')})
        return lead, signe, brouillon

    def _lire(self, chemin):
        from rest_framework.test import APIClient
        api = APIClient()
        api.force_authenticate(self.user)
        reponse = api.get('/api/django/' + chemin)
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.json()

    def test_la_route_conception_sert_le_devis_accepte_et_son_option(self):
        """Lead signé : jamais le brouillon plus récent ni la version recalculée ; une seule option, la sienne."""
        from apps.ventes.models import ConceptionLead
        from apps.ventes.utils.options import option_totaux
        for option, cle, panneaux, economie in (
                ('sans_batterie', 'sans', 12, 9000), ('avec_batterie', 'avec', 16, 12000)):
            with self.subTest(option=option):
                lead, signe, _brouillon = self._lead_signe(option)
                rangee = ConceptionLead.objects.filter(lead=lead).values().get()
                lue = self._lire('ventes/conception/%d/' % lead.pk)
                self.assertEqual((list(lue['valeurs']), lue['option_retenue'], lue['perimee']), ([cle], cle, False))
                table, kwc = lue['valeurs'][cle], round(panneaux * 710 / 1000, 2)
                ttc = float(option_totaux(signe, option)['ttc'])
                self.assertEqual((table['nb_panneaux']['valeur'], table['puissance_kwc']['valeur']), (panneaux, kwc))
                self.assertEqual(table['economies_annuelles']['valeur'], economie)
                self.assertEqual(lue['payback_devis'], {'devis_ref': signe.reference, 'motif': None})
                self.assertAlmostEqual(table['payback']['investissement'], ttc, places=2)
                self.assertGreater(table['payback']['valeur'], 0)
                self.assertEqual(lue['devis_accepte'], {
                    'id': signe.pk, 'reference': signe.reference, 'option': cle, 'kwc': kwc,
                    'total_ttc': '%.2f' % ttc})
                self.assertIn(signe.reference, lue['declencheur']['raison'])
                self.assertEqual(ConceptionLead.objects.filter(lead=lead).values().get(), rangee)

    def test_la_route_conception_d_un_lead_non_signe_garde_la_version_calculee(self):
        lead, signe, brouillon = self._lead_signe()
        signe.statut, signe.option_acceptee = 'refuse', ''
        signe.save(update_fields=['statut', 'option_acceptee'])
        lue = self._lire('ventes/conception/%d/' % lead.pk)
        self.assertNotIn('devis_accepte', lue)
        self.assertEqual(lue['valeurs']['avec']['nb_panneaux']['valeur'], 40)
        self.assertEqual(lue['payback_devis']['devis_ref'], brouillon.reference)

    def test_un_devis_de_pompage_accepte_sert_sa_pompe_et_son_eau(self):
        lead, _signe, _brouillon = self._lead_signe()
        pompage = self._devis([('Panneau Canadian Solar 710W', '10', '1166.67'), ('Pompe immergée 3 kW', '1', '9000')],
                              etude_params={'m3_jour': 30.0})
        pompe = pompage.lignes.order_by('id').last().produit
        pompe.role_pompage = 'pompe'
        pompe.save(update_fields=['role_pompage'])
        pompage.lead, pompage.statut, pompage.mode_installation = lead, 'accepte', 'agricole'
        pompage.save(update_fields=['lead', 'statut', 'mode_installation'])
        lue = self._lire('ventes/conception/%d/' % lead.pk)
        table = lue['valeurs']['sans']
        self.assertEqual((lue['marche'], lue['devis_accepte']['id']), ('agricole', pompage.pk))
        self.assertEqual([table[c]['valeur'] for c in ('nb_panneaux', 'puissance_kwc', 'm3_jour')], [10, 7.1, 30.0])
        self.assertEqual(table['pompe']['valeur'], {'produit': pompe.pk, 'nom': pompe.nom})

    def test_un_refus_recalcule_apres_la_signature_n_efface_pas_le_devis_accepte(self):
        from apps.ventes.models import ConceptionLead
        lead, _signe, _brouillon = self._lead_signe()
        ConceptionLead.objects.filter(lead=lead).update(
            etat='refus', valeurs={}, blocs={}, option_retenue='',
            refus={'code': 'x', 'champ': 'ville', 'message': 'Ville inconnue.'})
        lue = self._lire('ventes/conception/%d/' % lead.pk)
        self.assertEqual((lue['etat'], lue['refus']), ('complet', None))
        self.assertEqual(lue['valeurs']['sans']['nb_panneaux']['valeur'], 12)

    def test_la_fiche_et_la_liste_servent_le_devis_accepte_et_son_option(self):
        from apps.ventes.utils.options import option_totaux
        lead, signe, _brouillon = self._lead_signe()
        ttc = '%.2f' % option_totaux(signe, 'sans_batterie')['ttc']
        fiche = self._lire('crm/leads/%d/' % lead.pk)
        kwc = round(12 * 710 / 1000, 2)
        self.assertEqual((fiche['conception']['kwc'], fiche['conception']['devis']['id'],
                          fiche['conception']['devis']['kwc']), (kwc, signe.pk, kwc))
        liste = self._lire('crm/leads/')
        ligne = next(x for x in liste.get('results', liste) if x['id'] == lead.pk)
        for nom, servi in (('fiche', fiche), ('liste', ligne)):
            with self.subTest(route=nom):
                retenus = [d for d in servi['devis'] if d['retenu']]
                self.assertEqual([(d['id'], d['total_ttc']) for d in retenus], [(signe.pk, ttc)])

    def test_la_liste_des_devis_du_lead_sert_le_montant_de_l_option_acceptee(self):
        from apps.ventes.utils.options import option_totaux
        lead, signe, _brouillon = self._lead_signe()
        lue = self._lire('ventes/devis/?lead=%d' % lead.pk)
        ligne = next(x for x in lue.get('results', lue) if x['id'] == signe.pk)
        self.assertEqual('%.2f' % float(ligne['total_ttc']),
                         '%.2f' % option_totaux(signe, 'sans_batterie')['ttc'])

    def test_le_devis_servi_suit_la_regle_unique_du_devis_retenu(self):
        """L5F-284 — ni refusé ni remplacé, même plus récents."""
        from apps.crm.models import Lead
        from apps.ventes.models import Devis
        from apps.ventes.selectors import conception_pour_lead
        lead = Lead.objects.create(company=self.company, nom='Un seul retenu')
        garde, refuse, remplace = (
            self._devis(LIGNES_VARIANTES[:1]) for _ in range(3))
        Devis.objects.filter(pk=garde.pk).update(lead=lead, statut='envoye')
        Devis.objects.filter(pk=refuse.pk).update(lead=lead, statut='refuse')
        Devis.objects.filter(pk=remplace.pk).update(
            lead=lead, statut='envoye', is_active=False)
        self.assertEqual(
            conception_pour_lead(lead, self.company)['devis']['id'], garde.pk)
        Devis.objects.filter(pk=garde.pk).update(statut='refuse')
        self.assertIsNone(conception_pour_lead(lead, self.company)['devis'])


class NonRegressionMonoOptionNonRemise(_Base):
    """Un devis mono-option non remisé est inchangé sur les trois axes."""

    def setUp(self):
        super().setUp()
        self.devis = self._devis(
            [('Onduleur réseau Huawei 10kW Triphasé', '1', '16000'),
             ('Panneau Canadian Solar 710W', '14', '1200'),
             ('Installation', '1', '5000')],
            etude_params={'scenario': 'Sans batterie',
                          'production_annuelle': 14000,
                          'economies_annuelles': 20000})

    def test_les_trois_axes_sont_inchanges(self):
        from apps.ventes.domain.scenario import puissance_kwc_du_devis
        data = build_quote_data(self.devis, {'pdf_mode': 'onepage'})
        self.assertEqual(data['nb_options'], 1)
        # (a) mono-option « sans » : la branche titrée EST « sans ».
        # AMOT15 — croisement de la courbe de l'option « sans » (plus le
        # ratio linéaire total/économie).
        self.assertEqual(data['etude']['payback'], data['roi_s'])
        # (b) aucune remise ⇒ prix unitaires entiers, totaux inchangés.
        document = Decimal(str(data['totaux_all']['ht_net']))
        self.assertLessEqual(
            abs(document - Decimal(str(self.devis.total_ht))),
            Decimal('0.01'))
        # (c) une seule option ⇒ aucun filtre, kWc des lignes.
        self.assertEqual(puissance_kwc_du_devis(self.devis),
                         round(14 * 710 / 1000, 2))
