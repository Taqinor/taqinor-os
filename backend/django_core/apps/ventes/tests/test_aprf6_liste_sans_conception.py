"""APRF6 (C-APRF-003) — la conception électrique (``electrical_design``) est
absente de la représentation LISTE des devis (``GET /ventes/devis/``) et
servie identique, octet pour octet, au détail (``GET /ventes/devis/<id>/``).

Test-du-test : remettre le champ en liste ⇒ ``test_liste_sans_conception``
échoue ; le retirer aussi du détail ⇒ ``test_detail_avec_conception``
échoue. Réponses HTTP réelles, aucun mock.
"""
import json
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client
from apps.ventes.models import Devis

User = get_user_model()
URL = '/api/django/ventes/devis/'

CONCEPTION = {
    'version': 1,
    'chaines': [{'mppt': 1, 'panneaux': 9, 'voc_v': 412.5}],
    'protections': {'dc': 'Fusible 15 A', 'ac': 'Disjoncteur 32 A'},
    'cables': [{'troncon': 'DC', 'section_mm2': 6, 'longueur_m': 25}],
}


class ListeSansConceptionTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='APRF6 SARL')
        self.user = User.objects.create_user(
            username='aprf6_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(user=self.user)
        client = Client.objects.create(
            company=self.company, nom='Client', prenom='APRF6')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-APRF6-0001', client=client,
            created_by=self.user, taux_tva=Decimal('20'),
            electrical_design=CONCEPTION,
            roof_layout={'result': {'panels': 9}})

    def _ligne_liste(self):
        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200)
        data = resp.data
        lignes = data.get('results', data) if isinstance(data, dict) else data
        return next(r for r in lignes if r['id'] == self.devis.pk)

    def test_liste_sans_conception(self):
        ligne = self._ligne_liste()
        self.assertNotIn('electrical_design', ligne)
        # T4-X4-005 — le calepinage ne voyage plus en liste : la ligne dit
        # seulement qu'il existe (DevisRow.jsx lit ``a_plan_toiture``).
        self.assertNotIn('roof_layout', ligne)
        self.assertTrue(ligne['a_plan_toiture'])

    def test_detail_avec_conception(self):
        resp = self.api.get('%s%s/' % (URL, self.devis.pk))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            json.dumps(resp.data['electrical_design'], sort_keys=True),
            json.dumps(CONCEPTION, sort_keys=True))

    def test_liste_puis_detail_conception_intacte(self):
        # CLAUSE PERSISTANCE — ouvrir le devis après la liste.
        self._ligne_liste()
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.electrical_design, CONCEPTION)
        resp = self.api.get('%s%s/' % (URL, self.devis.pk))
        self.assertEqual(resp.data['electrical_design'], CONCEPTION)


# ---------------------------------------------------------------------------
# T4-X4-005 (S2) — sur une copie de la production, la liste des devis servait
# 52 à 82 Ko PAR devis (25 devis = 2,0 Mo) : le bloc d'étude ``etude_params``
# (profil horaire de 8 760 valeurs, simulation), les lignes et le calepinage
# voyageaient sur chaque ligne de liste. La LISTE sert une forme légère ; le
# DÉTAIL (et ``?forme=complete``, envoyé par le seul dialogue « Signé ») garde
# la forme complète. Réponses HTTP réelles, comptage des requêtes réel.
# ---------------------------------------------------------------------------
def _etude_reelle(i):
    """Un bloc d'étude de la taille de ceux de la production (≈ 60 Ko)."""
    return {
        'recommended_option': 'Avec batterie',
        'gamme': {'nom': 'Essentielle'},
        'scenario': 'Avec batterie',
        'profil_horaire': [round(0.31 + ((h + i) % 24) / 97, 4)
                           for h in range(8760)],
        'simulation': {'mensuel': [
            {'mois': m, 'production_kwh': 612.5 + m, 'pertes_pct': 14.2}
            for m in range(1, 13)], 'p50': 7420.4, 'p90': 6890.1},
    }


class ListeLegereT4X4005Tests(TestCase):
    """Le budget : une page de 25 devis pèse moins de 100 Ko, avec un nombre
    de requêtes qui ne grandit pas avec le nombre de devis."""

    def setUp(self):
        from apps.ventes.models import LigneDevis
        self.company = Company.objects.create(nom='T4X4005 SARL')
        self.admin = User.objects.create_user(
            username='t4x4005_admin', password='x', role_legacy='admin',
            company=self.company)
        self.commercial = User.objects.create_user(
            username='t4x4005_com', password='x', role_legacy='commercial',
            company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(user=self.admin)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Benali', prenom='Karim')
        self.autre_client = Client.objects.create(
            company=self.company, nom='Zerouali', prenom='Nadia')
        self._ligne = LigneDevis
        self.n = 0

    def _creer(self, nombre, client=None, created_by=None, **extra):
        crees = []
        for _ in range(nombre):
            self.n += 1
            d = Devis.objects.create(
                company=self.company, reference='DEV-T4X4-%04d' % self.n,
                client=client or self.client_obj,
                created_by=created_by or self.admin,
                taux_tva=Decimal('20'), etude_params=_etude_reelle(self.n),
                roof_layout={'version': 1, 'zones': [
                    {'id': 'z%d' % k, 'vertices': [[k, k + 0.5]] * 40}
                    for k in range(6)]},
                electrical_design=CONCEPTION, marge_snapshot=Decimal('23.5'),
                **extra)
            for k in range(12):
                self._ligne.objects.create(
                    devis=d, designation='Panneau 580 Wc %d' % k,
                    quantite=Decimal('2'), prix_unitaire=Decimal('1450'))
            crees.append(d)
        return crees

    def _page(self, api=None, **params):
        params.setdefault('page_size', 25)
        resp = (api or self.api).get(URL, params)
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        return resp

    def test_page_de_25_sous_100_ko(self):
        self._creer(25)
        complete = self._page(forme='complete')
        legere = self._page()
        self.assertEqual(len(legere.json()['results']), 25)
        print('\nT4-X4-005 octets page 25 : complete=%d legere=%d' % (
            len(complete.content), len(legere.content)))
        self.assertLess(len(legere.content), 100_000)

    def test_nombre_de_requetes_constant_et_borne(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        self._creer(5)
        self._page()  # premier appel : profils et réglages créés une fois
        with CaptureQueriesContext(connection) as a_cinq:
            self._page()
        self._creer(20)
        with CaptureQueriesContext(connection) as a_25:
            self._page()
        print('\nT4-X4-005 requetes : 5 devis=%d 25 devis=%d' % (
            len(a_cinq.captured_queries), len(a_25.captured_queries)))
        self.assertEqual(len(a_cinq.captured_queries),
                         len(a_25.captured_queries))
        self.assertLessEqual(len(a_25.captured_queries), 40)

    def _versions(self, statut):
        """ADNV34 — V1 remplacée par sa V2, toutes deux au statut ``statut``."""
        (v1, v2) = self._creer(2, statut=statut)
        Devis.objects.filter(pk=v2.pk).update(version=2)
        Devis.objects.filter(pk=v1.pk).update(is_active=False, superseded_by=v2)
        return v1, v2

    def _ids_assistant(self, **params):
        resp = self.api.get(URL + 'assistant-liste/', params)
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        ids = {ligne['devis_id'] for ligne in resp.data['lignes']}
        self.assertEqual(resp.data['total'], len(ids))
        return ids

    def test_assistant_liste_meme_devis_que_l_ecran(self):
        from datetime import timedelta
        from django.utils import timezone
        _, envoye_v2 = self._versions(Devis.Statut.ENVOYE)
        _, accepte_v2 = self._versions(Devis.Statut.ACCEPTE)
        (perime,) = self._creer(
            1, statut=Devis.Statut.ENVOYE,
            date_validite=timezone.localdate() - timedelta(days=3))
        for statut, attendus in (('envoye', {envoye_v2.pk}),
                                 ('accepte', {accepte_v2.pk}),
                                 ('expire', {perime.pk})):
            with self.subTest(statut=statut):
                ecran = {ligne['id'] for ligne in self._page(
                    statut_effectif=statut, actifs=1).json()['results']}
                self.assertEqual(ecran, attendus)
                self.assertEqual(self._ids_assistant(statut=statut), ecran)

    def test_assistant_liste_sans_statut_ignore_la_version_remplacee(self):
        v1, v2 = self._versions(Devis.Statut.ENVOYE)
        self.assertEqual(self._ids_assistant(), {v2.pk})
        self.assertEqual(self._ids_assistant(q=v1.reference), set())

    def test_forme_legere_dit_ce_que_la_ligne_montre(self):
        self._creer(1)
        ligne = self._page().json()['results'][0]
        for lourd in ('etude_params', 'lignes', 'roof_layout',
                      'pdf_render_meta', 'offres_tailles_config', 'overrides',
                      'clauses_appliquees', 'custom_data', 'electrical_design'):
            self.assertNotIn(lourd, ligne)
        self.assertTrue(ligne['detail_partiel'])
        self.assertTrue(ligne['a_plan_toiture'])
        self.assertEqual(ligne['etude_resume'], {
            'recommended_option': 'Avec batterie', 'gamme_nom': 'Essentielle',
            'a_etude': True})
        for lu in ('reference', 'client_nom', 'statut', 'total_affiche',
                   'nb_options', 'solde', 'vente', 'is_expired',
                   'date_expiration', 'bon_commande_etat', 'factures_liees',
                   'chantier', 'comparaison_options', 'modifiable',
                   'echeancier', 'mode_installation', 'is_active'):
            self.assertIn(lu, ligne)

    def _lead_relance(self, **extra):
        """Un lead et deux touches ouvertes : la plus proche est l'appel."""
        from datetime import date

        from apps.crm.models import Lead, RelanceEtape
        lead = Lead.objects.create(company=self.company, nom='Benali', owner=self.admin, **extra)
        RelanceEtape.objects.filter(lead=lead).delete()
        for ordre, (canal, jour) in enumerate((('whatsapp', 9), ('appel', 5))):
            RelanceEtape.objects.create(company=self.company, lead=lead, cadence='test', ordre=ordre,
                                        canal=canal, due_date=date(2027, 3, jour))
        return lead

    def test_lot8_le_detail_dit_les_panneaux_et_la_suite_prevue(self):
        (d,) = self._creer(1, lead=self._lead_relance())
        detail = self.api.get('%s%s/' % (URL, d.pk)).json()
        self.assertEqual(detail['composition_panneaux'],
                         {'groupes': [{'nombre': 24, 'watt': 580}], 'kwc': 13.92})
        self.assertEqual(detail['suite_prevue'], {'canal': 'appel', 'date': '2027-03-05'})
        # La liste ne les calcule jamais ; sa forme complète les dit « non lus ».
        ligne = self._page().json()['results'][0]
        self.assertNotIn('composition_panneaux', ligne)
        self.assertNotIn('suite_prevue', ligne)
        complete = self._page(forme='complete').json()['results'][0]
        self.assertIsNone(complete['composition_panneaux'])
        self.assertIsNone(complete['suite_prevue'])

    def test_lot8_les_panneaux_sont_ceux_de_l_option_signee(self):
        from decimal import Decimal

        from apps.ventes.models import LigneDevis
        (d,) = self._creer(1)
        d.lignes.all().delete()
        for nom, quantite, variante in (
                ('Panneau solaire 550W', 22, 'sans'), ('Panneau solaire 550W', 26, 'avec'),
                ('Onduleur réseau 12kW', 1, 'sans'), ('Onduleur hybride 12kW', 1, 'avec'),
                ('Batterie 10 kWh', 1, 'avec')):
            LigneDevis.objects.create(devis=d, designation=nom, quantite=quantite, variante=variante,
                                      prix_unitaire=Decimal('100'))
        for option, attendu in (('sans_batterie', (22, 12.1)), ('avec_batterie', (26, 14.3))):
            type(d).objects.filter(pk=d.pk).update(statut='accepte', option_acceptee=option)
            lu = self.api.get('%s%s/' % (URL, d.pk)).json()['composition_panneaux']
            self.assertEqual(lu, {'groupes': [{'nombre': attendu[0], 'watt': 550}], 'kwc': attendu[1]})

    def test_lot8_plusieurs_devis_d_un_coup_ne_calculent_pas_l_apercu(self):
        (d,) = self._creer(1, lead=self._lead_relance())
        for rendu in self.api.get('%s%s/variantes/' % (URL, d.pk)).json():
            self.assertEqual([rendu[c] for c in ('composition_panneaux', 'suite_prevue', 'ligne_de_liste')], [None] * 3)

    def test_lot8_le_detail_porte_la_meme_rangee_que_la_liste(self):
        from apps.ventes.serializers_onglets import ChampsOngletsMixin
        (d,) = self._creer(1, lead=self._lead_relance(ville='Agadir'))
        ligne = self._page().json()['results'][0]
        rangee = self.api.get('%s%s/' % (URL, d.pk)).json()['ligne_de_liste']
        self.assertEqual(rangee['ville'], 'Agadir')
        self.assertEqual(set(rangee), set(ChampsOngletsMixin().fields))
        self.assertEqual(rangee, {cle: ligne[cle] for cle in rangee})
        self.assertNotIn('ligne_de_liste', ligne)

    def test_lot8_sans_donnee_rien_n_est_invente(self):
        (d,) = self._creer(1)
        d.lignes.all().delete()
        detail = self.api.get('%s%s/' % (URL, d.pk)).json()
        self.assertIsNone(detail['composition_panneaux'])
        self.assertIsNone(detail['suite_prevue'])

    def test_lot8_la_suite_respecte_societe_droit_et_portee(self):
        from apps.roles.models import Role
        from apps.ventes.serializers_apercu import suite_prevue
        (d,) = self._creer(1, lead=self._lead_relance())
        self.assertIsNotNone(suite_prevue(d, self.admin))

        def utilisateur(nom, permissions, company=self.company):
            role = Role.objects.create(company=company, nom=nom, permissions=permissions)
            return User.objects.create_user(username='lot8_' + nom, password='x', company=company, role=role)
        ailleurs = Company.objects.create(nom='Lot 8 ailleurs')
        self.assertIsNone(suite_prevue(d, utilisateur('ailleurs', ['ventes_voir', 'crm_voir'], ailleurs)))
        self.assertIsNone(suite_prevue(d, utilisateur('sans_crm', ['ventes_voir'])))
        # Le lead appartient à l'administrateur : hors de la portée « le mien seulement ».
        self.assertIsNone(suite_prevue(d, utilisateur('le_mien', ['ventes_voir', 'crm_voir', 'records_scope_soi'])))

    def test_detail_et_forme_complete_gardent_tout(self):
        (d,) = self._creer(1)
        detail = self.api.get('%s%s/' % (URL, d.pk)).json()
        self.assertEqual(detail['etude_params'], d.etude_params)
        self.assertEqual(len(detail['lignes']), 12)
        complete = self._page(forme='complete').json()['results'][0]
        self.assertEqual(len(complete['lignes']), 12)
        self.assertEqual(complete['etude_params'], d.etude_params)
        self.assertEqual(self.api.get(URL, {'forme': 'abc'}).status_code, 400)

    def test_marge_masquee_au_commercial(self):
        self._creer(1, created_by=self.commercial)
        api_com = APIClient()
        api_com.force_authenticate(user=self.commercial)
        resp = self._page(api=api_com)
        self.assertIsNone(resp.json()['results'][0]['marge_snapshot'])
        self.assertNotIn('prix_achat', resp.content.decode())
        ligne_admin = self._page().json()['results'][0]
        self.assertEqual(ligne_admin['marge_snapshot'], '23.50')

    def test_recherche_filtres_et_compte_par_le_serveur(self):
        from datetime import timedelta
        from django.utils import timezone
        jour = timezone.localdate()
        self._creer(1)
        (zero,) = self._creer(1, client=self.autre_client)
        (expire,) = self._creer(1, statut=Devis.Statut.ENVOYE,
                                date_validite=jour - timedelta(days=3))
        (envoye,) = self._creer(1, statut=Devis.Statut.ENVOYE,
                                date_validite=jour + timedelta(days=3))
        (remplace,) = self._creer(1, is_active=False)
        (du_com,) = self._creer(1, created_by=self.commercial)

        def ids(**p):
            data = self._page(**p).json()
            return {r['id'] for r in data['results']}, data['count']

        self.assertEqual(ids(q='zeroua')[0], {zero.pk})
        self.assertEqual(ids(q=zero.reference.lower())[0], {zero.pk})
        self.assertEqual(ids(statut_effectif='expire')[0], {expire.pk})
        self.assertEqual(ids(statut_effectif='envoye')[0], {envoye.pk})
        self.assertNotIn(remplace.pk, ids(actifs='1')[0])
        self.assertIn(remplace.pk, ids()[0])
        self.assertEqual(ids(auteurs=str(self.commercial.pk))[0], {du_com.pk})
        self.assertEqual(ids(page_size=2)[1], 6)
        self.assertEqual(len(ids(page_size=2)[0]), 2)
        self.assertEqual(self.api.get(URL, {'auteurs': 'x'}).status_code, 400)
        self.assertEqual(
            self.api.get(URL, {'statut_effectif': 'zz'}).status_code, 400)

    def test_p95_04_la_recherche_montre_l_accepte_en_cours_de_revision(self):
        """P95-04 — un devis accepté révisé reste trouvable tant que sa version 2
        n'est pas acceptée ; hors recherche, la liste ne change pas."""
        (v2,) = self._creer(1)
        (v1,) = self._creer(1, statut=Devis.Statut.ACCEPTE, is_active=False, superseded_by=v2)
        (brouillon_remplace,) = self._creer(1, is_active=False, superseded_by=v2)

        def ids(**p):
            return {r['id'] for r in self._page(actifs='1', **p).json()['results']}

        self.assertEqual(ids(q=v1.reference), {v1.pk})
        self.assertEqual(ids(q=brouillon_remplace.reference), set())
        self.assertNotIn(v1.pk, ids())
        v2.statut = Devis.Statut.ACCEPTE
        v2.save(update_fields=['statut'])
        self.assertEqual(ids(q=v1.reference), set())

    # ADEV162 — le total affiché RANGÉ sur le devis (cache de ``display_totals``
    # + empreinte de ce dont il a été calculé) remplace le cache de 6 h.
    def _synthese_espionnee(self):
        from unittest import mock
        from apps.ventes.quote_engine import builder
        from django.core.cache import cache
        from apps.ventes import scheduled
        cache.delete('ventes:totaux_a_ranger:%s' % self.company.pk)
        with mock.patch.object(builder, 'display_totals', wraps=builder.display_totals) as espion, \
                mock.patch.object(scheduled.ranger_totaux_affiches_planifie, 'apply_async') as demande:
            data = self.api.get(URL + 'synthese/').json()
        self.derniere_demande = demande.call_count
        return data, espion.call_count

    def _colonne(self):
        """La somme de la colonne « Total TTC » : la règle de la colonne,
        ``display_totals``, recalculée de zéro sur chaque devis en jeu."""
        from decimal import Decimal
        from core.money import quantize_mad
        from apps.ventes.quote_engine.builder import display_totals
        total = sum((Decimal(str(display_totals(d)['total'] or 0))
                     for d in Devis.objects.filter(company=self.company, is_active=True)),
                    Decimal('0'))
        return float(quantize_mad(total))

    def test_synthese_200_devis_cache_vide_sans_moteur_par_devis(self):
        """ADEV162 / lot 42 (S3-4) — 200 devis dont AUCUN total n'est rangé : la lecture ne rappelle
        JAMAIS le moteur (0 appel, requêtes bornées, moins de 2 s), sert les bons montants, dit
        (``totaux_a_jour`` faux, 200 en attente) et demande UNE fois le rangement en tâche de fond ;
        une fois rangés : mêmes totaux que la colonne, à jour, plus aucune demande."""
        import time
        from io import StringIO
        from django.core.cache import cache
        from django.core.management import call_command
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        for _ in range(200):
            self.n += 1
            d = Devis.objects.create(
                company=self.company, reference='DEV-ADEV162-%04d' % self.n,
                client=self.client_obj, created_by=self.admin,
                taux_tva=Decimal('20'), etude_params=_etude_reelle(self.n))
            for k in range(2):
                self._ligne.objects.create(
                    devis=d, designation='Panneau 580 Wc %d' % k,
                    quantite=Decimal('2'), prix_unitaire=Decimal('1450') + self.n)
        cache.clear()
        debut = time.perf_counter()
        with CaptureQueriesContext(connection) as requetes_perimees:
            perime, avant = self._synthese_espionnee()
        froid_sans_range = time.perf_counter() - debut
        self.assertEqual((avant, self.derniere_demande), (0, 1))
        self.assertLessEqual(len(requetes_perimees.captured_queries), 14)
        self.assertLess(froid_sans_range, 2.0)
        self.assertEqual((perime['totaux_a_jour'], perime['totaux_en_attente']), (False, 200))
        # Lot 7 (G3) — le montant vient du noyau : déjà juste, jamais zéro ni périmé.
        self.assertEqual(perime['par_statut']['brouillon'], {'count': 200, 'total': self._colonne()})
        call_command('ranger_totaux_affiches', stdout=StringIO())
        cache.clear()
        debut = time.perf_counter()
        with CaptureQueriesContext(connection) as requetes:
            data, appels = self._synthese_espionnee()
        print('\nADEV162 synthese 200 devis : sans rangement=%.2f s (%d moteur) '
              'range=%.2f s (%d moteur, %d requetes) — mesure indicative' % (
                  froid_sans_range, avant, time.perf_counter() - debut, appels,
                  len(requetes.captured_queries)))
        self.assertEqual((appels, self.derniere_demande), (0, 0))
        self.assertEqual((data['totaux_a_jour'], data['totaux_en_attente']), (True, 0))
        self.assertLessEqual(len(requetes.captured_queries), 14)
        self.assertEqual(data['par_statut']['brouillon']['count'], 200)
        self.assertEqual(data['par_statut']['brouillon']['total'], self._colonne())

    def test_un_deploiement_du_moteur_perime_les_totaux_ranges(self):
        """ADEV162 (relecture) — le CODE est dans l'empreinte : des sources du
        total qui changent (un correctif du moteur déployé) et aucun total
        rangé n'est plus à jour : la lecture les sert tels quels en le DISANT (lot 42, S3-4 : elle
        ne recalcule plus), le balayage les range à nouveau."""
        from unittest import mock
        from apps.ventes import selectors_listes
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        self._creer(2)
        self.assertEqual(ranger_totaux_affiches(Devis.objects.all()), 2)
        self.assertEqual(self._synthese_espionnee()[1], 0)
        with mock.patch.object(selectors_listes, 'empreinte_du_code', return_value='correctif'):
            data, appels = self._synthese_espionnee()
            self.assertEqual((appels, self.derniere_demande), (0, 1))
            self.assertEqual((data['totaux_a_jour'], data['totaux_en_attente']), (False, 2))
            self.assertEqual(data['par_statut']['brouillon']['total'], self._colonne())
            self.assertEqual(ranger_totaux_affiches(Devis.objects.all()), 2)
            self.assertTrue(self._synthese_espionnee()[0]['totaux_a_jour'])
        # Les sources réelles : tout apps/ventes (moteur, options, arrondis) et core.
        fichiers = {f.replace('\\', '/') for f in selectors_listes.fichiers_du_total()}
        for module in ('apps/ventes/quote_engine/builder.py', 'apps/ventes/utils/options.py',
                       'apps/ventes/domain/noyau_totaux.py', 'apps/ventes/domain/argent.py',
                       'apps/ventes/quote_engine/lignes_classement.py', 'apps/ventes/multivilla.py',
                       'apps/ventes/quote_engine/montants.py', 'core/money.py'):
            self.assertTrue(any(f.endswith(module) for f in fichiers), module)

    def test_total_de_repli_jamais_range(self):
        """ADEV162 (relecture) / lot 42 (S3-4) — moteur en échec : ``display_totals`` rend un total
        de REPLI ; il n'est jamais compté comme rangé, mais il est gardé SOUS SA MARQUE : la lecture
        le sert (c'est celui de la colonne) sans rappeler le moteur, et chaque balayage le retente."""
        from unittest import mock
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        from apps.ventes.quote_engine import builder
        from apps.ventes.selectors_listes import REPLI
        (d,) = self._creer(1)
        with mock.patch.object(builder, 'build_quote_data', side_effect=RuntimeError('moteur')):
            self.assertEqual(ranger_totaux_affiches(Devis.objects.filter(pk=d.pk)), 0)
            d.refresh_from_db()
            self.assertTrue(d.total_affiche_empreinte.startswith(REPLI))
            data, appels = self._synthese_espionnee()
            self.assertEqual((appels, data['totaux_a_jour']), (0, True))
            self.assertEqual(data['par_statut']['brouillon']['total'], self._colonne())
        self.assertEqual(ranger_totaux_affiches(Devis.objects.filter(pk=d.pk)), 1)  # moteur revenu
        d.refresh_from_db()
        self.assertFalse(d.total_affiche_empreinte.startswith(REPLI))

    def test_balayage_sans_changement_ne_charge_pas_les_etudes(self):
        """ADEV162 (relecture) — rien n'a bougé : le balayage ne lit que la
        forme légère (aucun relu complet, aucun moteur), en requêtes bornées."""
        from unittest import mock
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from apps.ventes import selectors_listes
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        self._creer(5)
        ranger_totaux_affiches(Devis.objects.all())
        with mock.patch.object(selectors_listes, 'devis_pour_les_totaux',
                               wraps=selectors_listes.devis_pour_les_totaux) as lecture, \
                CaptureQueriesContext(connection) as requetes:
            self.assertEqual(ranger_totaux_affiches(Devis.objects.all()), 0)
        self.assertEqual([c.kwargs.get('leger') for c in lecture.call_args_list], [True])
        self.assertLessEqual(len(requetes.captured_queries), 6)

    def test_mouvement_de_stock_ne_perime_pas_le_total(self):
        """ADEV162 (relecture) — une colonne de stock du produit (quantité,
        verrou, horodatage) bouge : le total rangé reste servi ; son prix de
        vente bouge : il est recalculé."""
        from apps.stock.models import Produit
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        (d,) = self._creer(1)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau 580', sku='ADEV162-S',
            prix_vente=Decimal('1450'), prix_achat=Decimal('1'), quantite_stock=10)
        self._ligne.objects.filter(devis=d).update(produit=produit)
        ranger_totaux_affiches(Devis.objects.filter(pk=d.pk))
        produit.quantite_stock = 3
        produit.save(update_fields=['quantite_stock'])
        Produit.objects.filter(pk=produit.pk).update(seuil_alerte=2, prix_achat=Decimal('2'))
        self.assertTrue(self._synthese_espionnee()[0]['totaux_a_jour'])
        Produit.objects.filter(pk=produit.pk).update(prix_vente=Decimal('1500'))
        self.assertEqual(self._synthese_espionnee()[0]['totaux_en_attente'], 1)

    def test_total_range_jamais_servi_perime(self):
        """ADEV162 — Persistance : chaque écriture qui contourne ``save()``
        (``update()`` sur le devis, une ligne, le produit, le client, le
        profil société) change l'empreinte. Lot 42 (S3-4) : la lecture ne recalcule plus ; le total
        rangé périmé n'est jamais servi SANS LE DIRE (``totaux_a_jour`` faux, rangement demandé), et
        la carte égale la colonne dès le rangement."""
        from apps.crm.models import Client as ClientModele
        from apps.parametres.models import CompanyProfile
        from apps.stock.models import Produit
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        (d,) = self._creer(1)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau 580', sku='ADEV162-P',
            prix_vente=Decimal('1450'), prix_achat=Decimal('1'), quantite_stock=10)
        self._ligne.objects.filter(pk=d.lignes.first().pk).update(produit=produit)
        profil = CompanyProfile.get(self.company)
        ecritures = [
            lambda: Devis.objects.filter(pk=d.pk).update(remise_globale=Decimal('7')),
            lambda: self._ligne.objects.filter(devis=d).update(prix_unitaire=Decimal('999')),
            lambda: Produit.objects.filter(pk=produit.pk).update(nom='Batterie lithium 5 kWh'),
            lambda: ClientModele.objects.filter(pk=self.client_obj.pk).update(nom='Benali II'),
            lambda: CompanyProfile.objects.filter(pk=profil.pk).update(
                quote_validity_days=(profil.quote_validity_days or 30) + 5),
            lambda: Devis.objects.filter(pk=d.pk).update(statut=Devis.Statut.ENVOYE),
        ]
        for ecrire in ecritures:
            self.assertEqual(ranger_totaux_affiches(Devis.objects.filter(pk=d.pk)), 1)
            data, appels = self._synthese_espionnee()
            self.assertEqual((appels, data['totaux_a_jour']), (0, True))  # rangé et concordant : servi
            (cellule,) = [v for v in data['par_statut'].values() if v['count']]
            self.assertEqual(cellule['total'], self._colonne())
            ecrire()
            data, appels = self._synthese_espionnee()
            # empreinte changée : dit en cours de mise à jour, jamais recalculé à la lecture
            self.assertEqual((appels, data['totaux_a_jour'], data['totaux_en_attente'], self.derniere_demande),
                             (0, False, 1, 1))
        # Un GET n'écrit jamais : le devis lu périmé reste à ranger.
        self.assertEqual(ranger_totaux_affiches(Devis.objects.filter(pk=d.pk)), 1)

    def test_total_range_ecrit_apres_l_ecriture_du_devis(self):
        """ADEV162 — l'écrivain : ``finaliser_caches`` (édition, lignes) range
        après le commit ; le balayage planifié range un devis dont le statut a
        changé. Un devis envoyé ne voit bouger ni statut ni ``updated_at``,
        et les colonnes rangées ne sont servies ni en liste ni au détail."""
        from apps.ventes.domain.pipeline import finaliser_caches
        from apps.ventes.scheduled import ranger_totaux_affiches_planifie
        (d,) = self._creer(1)
        with self.captureOnCommitCallbacks(execute=True):
            finaliser_caches(d)
        self.assertEqual(self._synthese_espionnee()[1], 0)
        Devis.objects.filter(pk=d.pk).update(statut=Devis.Statut.ENVOYE)
        d.refresh_from_db()
        avant = (d.statut, d.updated_at, d.total_ttc)
        self.assertEqual(ranger_totaux_affiches_planifie(), 1)
        self.assertEqual(ranger_totaux_affiches_planifie(), 0)  # idempotent
        d.refresh_from_db()
        self.assertEqual((d.statut, d.updated_at, d.total_ttc), avant)
        data, appels = self._synthese_espionnee()
        self.assertEqual(appels, 0)
        self.assertEqual(data['par_statut']['envoye']['total'], self._colonne())
        ligne = self._page().json()['results'][0]
        detail = self.api.get('%s%s/' % (URL, d.pk)).json()
        for cle in ('total_affiche_range', 'total_affiche_empreinte'):
            self.assertNotIn(cle, ligne)
            self.assertNotIn(cle, detail)

    def test_balayage_planifie_ignore_les_societes_suspendues(self):
        """ADEV162/AUD415 — le balayage planifié ne range que les devis des
        sociétés actives : un tenant suspendu n'est plus balayé."""
        from apps.ventes.scheduled import ranger_totaux_affiches_planifie
        (d,) = self._creer(1)
        Company.objects.filter(pk=self.company.pk).update(actif=False)
        self.assertEqual(ranger_totaux_affiches_planifie(), 0)
        d.refresh_from_db()
        self.assertIsNone(d.total_affiche_range)
        Company.objects.filter(pk=self.company.pk).update(actif=True)
        self.assertEqual(ranger_totaux_affiches_planifie(), 1)

    def _devis_espionne(self):
        """Un devis résidentiel à lead (étude sans ville figée : la branche
        qui lit le lead) et lignes à produits, relu par le jeu de la synthèse ;
        ``display_totals`` y est joué sous un relevé des colonnes du lead et
        des produits qu'il lit, et des fichiers source qu'il exécute."""
        import sys
        from apps.crm.models import Lead
        from apps.stock.models import Produit
        from apps.ventes.quote_engine.builder import display_totals
        from apps.ventes.selectors_listes import devis_pour_les_totaux
        lead = Lead.objects.create(company=self.company, nom='Espion', ville='Casablanca')
        (d,) = self._creer(1, lead=lead)
        for k, lg in enumerate(d.lignes.all()[:3]):
            lg.produit = Produit.objects.create(
                company=self.company, nom='Panneau 580 Wc %d' % k, sku='ESP-%d' % k,
                prix_vente=Decimal('1450'), prix_achat=Decimal('900'), quantite_stock=7)
            lg.save()
        devis = devis_pour_les_totaux(Devis.objects.filter(pk=d.pk)).get()
        lus = {'lead': set(), 'produit': set()}

        class Espion:
            def __init__(self, cible, cle):
                object.__setattr__(self, '_c', (cible, cle))

            def __getattr__(self, nom):
                cible, cle = object.__getattribute__(self, '_c')
                lus[cle].add(nom)
                return getattr(cible, nom)
        devis._state.fields_cache['lead'] = Espion(devis.lead, 'lead')
        for lg in devis.lignes.all():
            if lg.produit_id:
                lg._state.fields_cache['produit'] = Espion(lg.produit, 'produit')
        fichiers = set()
        sys.setprofile(lambda f, ev, a: fichiers.add(f.f_code.co_filename) if ev == 'call' else None)
        try:
            donnees = {}
            display_totals(devis, lignes_prechargees=True, donnees=donnees)
        finally:
            sys.setprofile(None)
        self.assertTrue(donnees)  # le moteur a vraiment tourné (pas le repli)
        return lus, fichiers

    #: Les colonnes de ``stock.Produit`` connues au 25/11/2026 : une colonne
    #: NOUVELLE fait échouer ce test — la décider (hachée par défaut, ou mise
    #: dans ``PRODUIT_HORS_EMPREINTE`` si le total ne la lit pas).
    COLONNES_PRODUIT = frozenset({
        'id', 'company_id', 'nom', 'sku', 'prix_achat', 'prix_vente', 'quantite_stock',
        'seuil_alerte', 'categorie_id', 'fournisseur_id', 'tva', 'is_archived', 'role_devis',
        'classe_danger', 'marque', 'description', 'garantie', 'photo_id', 'garantie_mois',
        'garantie_production_mois', 'prix_fixe_ht', 'prix_par_panneau_ht', 'pompe_cv', 'hmt_m',
        'pompe_kw', 'tension_v', 'courbe_pompe', 'role_pompage', 'type_pompe', 'alimentation',
        'courbe_source', 'courbe_frequence_hz', 'role_ci', 'type_pose', 'delai_appro_jours',
        'paliers_prix_vente', 'date_creation', 'date_mise_a_jour', 'custom_data',
        'quantite_reappro_cible', 'louable', 'tarif_location_jour', 'tarif_location_semaine',
        'tarif_location_mois', 'suivi_serie', 'code_barres', 'unite_stock', 'unite_id', 'code_sh',
        'pays_origine', 'politique_facturation_achat', 'est_recurrent', 'periodicite_defaut',
        'avertissement_vente', 'avertissement_bloquant', 'lock_version', 'entite_id',
        'debit_m3j',
        # D-ACAL-169 (26/11/2026) — décidée HORS empreinte (``PRODUIT_HORS_EMPREINTE``) :
        # le total d'un devis existant lit le panneau de ses lignes, jamais le désigné.
        'panneau_par_defaut'})

    def test_empreinte_couvre_ce_que_le_total_lit(self):
        """ADEV162 (relecture) — relevé sur un vrai passage du moteur : aucune
        colonne du produit lue n'est hors empreinte, les colonnes lues du lead
        sont celles hachées, et chaque fichier du dépôt exécuté est dans les
        sources de l'empreinte du code (hors journal d'audit, qui ne calcule
        rien)."""
        import os
        from django.conf import settings
        from apps.stock.models import Produit
        from apps.ventes import selectors_listes as sl
        lus, fichiers = self._devis_espionne()
        colonnes = {f.attname for f in Produit._meta.concrete_fields}
        self.assertEqual(colonnes - self.COLONNES_PRODUIT, set(), 'colonne de Produit à décider')
        lus_produit = {c[:-3] if c.endswith('_id') else c for c in lus['produit']}
        self.assertEqual(lus_produit & {c[:-3] if c.endswith('_id') else c
                                        for c in sl.PRODUIT_HORS_EMPREINTE}, set())
        self.assertLessEqual(lus['lead'] - {'pk', 'id'}, set(sl.LEAD_LU_PAR_LE_TOTAL))
        racine = os.path.normcase(str(settings.BASE_DIR))
        couverts = {os.path.normcase(f) for f in sl.fichiers_du_total()}
        hors = sorted(f for f in fichiers if os.path.normcase(f).startswith(racine)
                      and os.path.normcase(f) not in couverts
                      and not os.path.normcase(f).startswith(os.path.join(racine, 'apps', 'audit'))
                      and os.sep + 'tests' + os.sep not in f)
        self.assertEqual(hors, [])

    def test_synthese_nombre_de_requetes_constant(self):
        """Les cartes par statut : pas de requête par devis (5 devis = 50)."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from django.core.cache import cache
        self._creer(5)
        self.api.get(URL + 'synthese/')  # premier appel : réglages créés
        cache.clear()  # à froid : le budget vaut aussi sans totaux mémorisés
        with CaptureQueriesContext(connection) as a_cinq:
            self.api.get(URL + 'synthese/')
        self._creer(45)
        cache.clear()
        with CaptureQueriesContext(connection) as a_50:
            self.api.get(URL + 'synthese/')
        print('\nSYNTHESE requetes : 5 devis=%d 50 devis=%d' % (
            len(a_cinq.captured_queries), len(a_50.captured_queries)))
        self.assertEqual(len(a_cinq.captured_queries),
                         len(a_50.captured_queries))

    def test_synthese_compte_toute_la_portee(self):
        from datetime import timedelta
        from django.utils import timezone
        jour = timezone.localdate()
        self._creer(2)
        self._creer(1, statut=Devis.Statut.ENVOYE,
                    date_validite=jour - timedelta(days=3))
        (bientot,) = self._creer(1, statut=Devis.Statut.ENVOYE,
                                 date_validite=jour + timedelta(days=3))
        self._creer(1, statut=Devis.Statut.ACCEPTE,
                    option_acceptee='avec_batterie')
        self._creer(1, is_active=False)
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        ranger_totaux_affiches(Devis.objects.all())  # en production : après chaque écriture du devis
        resp = self.api.get(URL + 'synthese/')
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        s = resp.json()
        self.assertEqual(s['total'], 6)
        self.assertEqual(s['remplaces'], 1)
        self.assertEqual(s['par_statut']['brouillon']['count'], 2)
        self.assertEqual(s['par_statut']['expire']['count'], 1)
        self.assertEqual(s['par_statut']['envoye']['count'], 1)
        self.assertEqual(s['par_statut']['accepte']['count'], 1)
        self.assertEqual(s['a_relancer'], [
            {'id': bientot.pk, 'reference': bientot.reference}])
        self.assertEqual(s['batterie'], {'avec': 1, 'sans': 0})
        # Le total d'argent est celui que la liste affiche (total_affiche).
        ligne = self._page(statut_effectif='accepte').json()['results'][0]
        self.assertAlmostEqual(
            s['par_statut']['accepte']['total'], float(ligne['total_affiche']))
        # Portée du rôle : la synthèse compte ce que la liste montre à ce rôle.
        self._creer(1, created_by=self.commercial)
        api_com = APIClient()
        api_com.force_authenticate(user=self.commercial)
        self.assertEqual(api_com.get(URL + 'synthese/').json()['total'],
                         self._page(api=api_com).json()['count'])


# ---------------------------------------------------------------------------
# Lot 7 (V-F-03, V-F-04, V-F-12, V-E-07, V-E-08, V-E-17) — les onglets de la
# liste comptés par le serveur, le tri sur toutes les pages, le total de la vue
# et les vieux brouillons rangés. Contrat : ``contract_samples/devis_onglets.json``
# et ``devis_ranger_brouillons.json``.
# ---------------------------------------------------------------------------
ONGLETS = ('tous', 'a_envoyer', 'jamais_ouverts', 'ouverts_sans_reponse',
           'expirent_bientot', 'acceptes_a_facturer')


class _BaseOnglets(TestCase):
    def setUp(self):
        from unittest import mock
        from django.utils import timezone
        from apps.ventes import scheduled
        patch = mock.patch.object(
            scheduled.ranger_totaux_affiches_planifie, 'apply_async')
        self.demande = patch.start()
        self.addCleanup(patch.stop)
        self.maintenant = timezone.now()
        self.jour = timezone.localdate()
        self.company = Company.objects.create(nom='LOT7 SARL', slug='lot7')
        self.admin = self._compte('lot7_admin', 'admin')
        self.api = self._api(self.admin)
        self.client_a = Client.objects.create(
            company=self.company, nom='Alaoui')
        self.client_b = Client.objects.create(
            company=self.company, nom='berrada')
        self.n = 0

    def _compte(self, nom, palier, company=None, permissions=None):
        from apps.roles.models import Role
        company = company or self.company
        role = None
        if permissions is not None:
            role = Role.objects.create(company=company, nom='Rôle %s' % nom,
                                       permissions=list(permissions))
        return User.objects.create_user(
            username=nom, password='x', role_legacy=palier, role=role,
            company=company)

    def _api(self, user):
        api = APIClient()
        api.force_authenticate(user=user)
        return api

    def _devis(self, client=None, *, touche_il_y_a=0, prix=None, auteur=None,
               **extra):
        from apps.ventes.models import LigneDevis
        self.n += 1
        client = client or self.client_a
        d = Devis.objects.create(
            company=client.company, reference='DEV-LOT7-%04d' % self.n,
            client=client, created_by=auteur or self.admin,
            taux_tva=Decimal('20'), **extra)
        if prix is not None:
            LigneDevis.objects.create(
                devis=d, designation='Panneau 580 Wc',
                quantite=Decimal('1'), prix_unitaire=Decimal(prix))
        self._toucher(d, touche_il_y_a)
        return d

    def _toucher(self, devis, jours):
        from datetime import timedelta
        Devis.all_objects.filter(pk=devis.pk).update(
            updated_at=self.maintenant - timedelta(days=jours))

    def _ouvrir(self, devis, il_y_a=1):
        from datetime import timedelta
        from apps.ventes.models import ShareLink
        lien = ShareLink.for_devis(devis)
        vu = self.maintenant - timedelta(days=il_y_a)
        ShareLink.objects.filter(pk=lien.pk).update(
            first_viewed_at=vu, last_viewed_at=vu, view_count=1)

    def _dans(self, jours):
        from datetime import timedelta
        return self.jour + timedelta(days=jours)

    def _liste(self, api=None, **params):
        params.setdefault('page_size', 100)
        resp = (api or self.api).get(URL, params)
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        return resp.json()

    def _ids(self, api=None, **params):
        return [r['id'] for r in self._liste(api, **params)['results']]

    def _onglets(self, api=None, **params):
        resp = (api or self.api).get(URL + 'onglets/', params)
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        return resp.json()

    def _ranger(self, ids, ranger=True, api=None, attendu=200):
        resp = (api or self.api).post(
            URL + 'ranger-brouillons/',
            {'ids': [getattr(i, 'pk', i) for i in ids], 'ranger': ranger},
            format='json')
        self.assertEqual(resp.status_code, attendu, getattr(resp, 'data', resp))
        return resp.json()

    def _jeu(self):
        """Un devis par cas ; rend ``{nom: devis}``."""
        from apps.ventes.models import Facture
        st = Devis.Statut
        a, b = self.client_a, self.client_b
        jeu = {
            'brouillon_a': self._devis(a),
            'brouillon_b': self._devis(b),
            'vieux': self._devis(a, touche_il_y_a=40),
            'range': self._devis(b, touche_il_y_a=50),
            'brouillon_expire': self._devis(a, date_validite=self._dans(-2)),
            'jamais': self._devis(a, statut=st.ENVOYE, date_validite=self._dans(20)),
            'ouvert': self._devis(b, statut=st.ENVOYE, date_validite=self._dans(3)),
            'ouvert_expire': self._devis(b, statut=st.ENVOYE,
                                         date_validite=self._dans(-1)),
            'remplace': self._devis(a, statut=st.ENVOYE, is_active=False,
                                    date_validite=self._dans(3)),
            'a_facturer': self._devis(a, statut=st.ACCEPTE,
                                      date_acceptation=self._dans(-10)),
            'accepte_hier': self._devis(a, statut=st.ACCEPTE,
                                        date_acceptation=self._dans(-1)),
            'facture': self._devis(b, statut=st.ACCEPTE,
                                   date_acceptation=self._dans(-10)),
            'refuse': self._devis(b, statut=st.REFUSE),
        }
        self._ouvrir(jeu['ouvert'])
        self._ouvrir(jeu['ouvert_expire'])
        Facture.objects.create(
            company=self.company, reference='FAC-LOT7-1', client=b,
            devis=jeu['facture'], statut=Facture.Statut.EMISE)
        Devis.objects.filter(pk=jeu['range'].pk).update(range_le=self.maintenant)
        return jeu


class OngletsDevisTests(_BaseOnglets):
    """V-F-03 — le nombre d'un onglet EST le ``count`` de la liste qu'il ouvre."""

    def test_chaque_onglet_rend_ses_devis(self):
        jeu = self._jeu()
        attendus = {
            'a_envoyer': {'brouillon_a', 'brouillon_b', 'vieux', 'range'},
            'jamais_ouverts': {'jamais', 'remplace'},
            'ouverts_sans_reponse': {'ouvert'},
            'expirent_bientot': {'ouvert'},
            'acceptes_a_facturer': {'a_facturer'},
        }
        noms = {d.pk: nom for nom, d in jeu.items()}
        for onglet, attendu in attendus.items():
            with self.subTest(onglet=onglet):
                self.assertEqual({noms[i] for i in self._ids(onglet=onglet)}, attendu)
        self.assertEqual(
            {noms[i] for i in self._ids(onglet='a_envoyer', brouillons='recents')},
            {'brouillon_a', 'brouillon_b'})

    def test_le_nombre_de_chaque_onglet_est_le_count_de_la_liste(self):
        jeu = self._jeu()
        filtres = [
            {}, {'brouillons': 'recents'}, {'brouillons': 'vieux'}, {'brouillons': 'ranges'},
            {'actifs': '1', 'brouillons': 'recents'}, {'q': 'alaoui'},
            {'q': jeu['vieux'].reference, 'brouillons': 'recents'},
            {'client': self.client_b.pk}, {'client': self.client_a.pk, 'q': 'DEV-LOT7'},
            {'statut_effectif': 'envoye'}, {'auteurs': str(self.admin.pk)},
            {'corriges_non_relus': '1'}, {'client': 999999},
        ]
        for filtre in filtres:
            rep = self._onglets(**filtre)
            self.assertEqual([o['cle'] for o in rep['onglets']], list(ONGLETS))
            for o in rep['onglets']:
                with self.subTest(filtre=filtre, onglet=o['cle']):
                    onglet = {} if o['cle'] == 'tous' else {'onglet': o['cle']}
                    liste = self._liste(**filtre, **onglet)
                    self.assertEqual(o['nombre'], liste['count'])
                    vue = self._onglets(**filtre, **onglet)
                    self.assertEqual(vue['vue']['nombre'], liste['count'])
                    # Les nombres des onglets ne dépendent pas de celui qui est ouvert.
                    self.assertEqual(vue['onglets'], rep['onglets'])

    def test_les_lecteurs_d_aujourd_hui_recoivent_le_meme_jeu_et_le_meme_ordre(self):
        """Sans paramètre neuf : tous les devis, l'ordre du modèle, brouillons compris."""
        jeu = self._jeu()
        attendu = list(Devis.objects.filter(company=self.company).order_by(
            *Devis._meta.ordering, '-pk').values_list('pk', flat=True))
        self.assertEqual(len(attendu), len(jeu))
        self.assertEqual(self._ids(), attendu)
        complete = self._liste(forme='complete')['results']
        self.assertEqual([r['id'] for r in complete], attendu)
        self.assertNotIn('range_le', complete[0])
        fiche = self.api.get('%s%s/' % (URL, jeu['range'].pk)).json()
        self.assertNotIn('range_le', fiche)

    def test_une_valeur_inconnue_est_refusee_et_nommee(self):
        for nom, valeur in (('onglet', 'zz'), ('onglet', 'tous '), ('brouillons', 'zz'),
                            ('client', 'abc'), ('client', ''), ('corriges_non_relus', '0'),
                            ('tri', 'prix'), ('statut_effectif', 'zz')):
            with self.subTest(param=nom, valeur=valeur):
                for url in (URL, URL + 'onglets/'):
                    resp = self.api.get(url, {nom: valeur})
                    self.assertEqual(resp.status_code, 400)
                    self.assertIn(nom, json.dumps(resp.json()))

    def test_le_filtre_client_ne_montre_que_ses_devis(self):
        jeu = self._jeu()
        siens = {d.pk for d in jeu.values() if d.client_id == self.client_b.pk}
        self.assertEqual(set(self._ids(client=self.client_b.pk)), siens)
        rep = self._onglets(client=self.client_b.pk)
        self.assertEqual(rep['client'], {'id': self.client_b.pk, 'nom': 'berrada'})
        self.assertEqual(rep['brouillons_ranges'], 1)
        self.assertEqual(rep['vieux_brouillons'], 0)
        self.assertIsNone(self._onglets()['client'])

    def test_portee_du_role_de_la_societe_et_du_portail(self):
        from apps.roles import permissions_registre as registre
        jeu = self._jeu()
        vendeur = self._compte('lot7_vendeur', 'responsable', permissions=[
            'ventes_voir', 'ventes_creer', 'ventes_modifier', registre.SCOPE_SELF])
        sien = self._devis(self.client_a, auteur=vendeur)
        api = self._api(vendeur)
        rep = self._onglets(api)
        self.assertEqual(rep['vue']['nombre'], 1)
        self.assertEqual(rep['vieux_brouillons'], 0)
        self.assertEqual(self._ids(api), [sien.pk])
        # Un client dont il ne voit aucun devis n'est pas nommé.
        self.assertIsNone(self._onglets(api, client=self.client_b.pk)['client'])

        autre = Company.objects.create(nom='LOT7 AUTRE', slug='lot7-autre')
        api_autre = self._api(self._compte('lot7_autre', 'admin', company=autre))
        rep = self._onglets(api_autre, client=self.client_a.pk)
        self.assertEqual({o['nombre'] for o in rep['onglets']}, {0})
        self.assertIsNone(rep['client'])
        self.assertEqual(self._ids(api_autre, client=self.client_a.pk), [])

        from apps.ventes.tests.test_aud143_devis_brouillon_portail import make_portal_user
        portail = self._api(make_portal_user(self.company, 'lot7_portail', self.client_a.pk))
        rep = portail.get(URL + 'onglets/')
        liste = portail.get(URL)
        self.assertEqual(rep.status_code, liste.status_code)
        if rep.status_code == 200:
            self.assertEqual(rep.json()['vue']['nombre'], liste.json()['count'])
            self.assertEqual(rep.json()['vieux_brouillons'], 0)
        refus = portail.post(URL + 'ranger-brouillons/',
                             {'ids': [jeu['vieux'].pk], 'ranger': True}, format='json')
        self.assertEqual(refus.status_code, 403)

    def test_le_devis_d_exemple_n_est_jamais_compte(self):
        from core.numbering import PREFIXE_EXEMPLE
        self._devis()
        exemple = self._devis(touche_il_y_a=60)
        Devis.all_objects.filter(pk=exemple.pk).update(
            reference='%sLOT7-1' % PREFIXE_EXEMPLE)
        rep = self._onglets()
        self.assertEqual((rep['vue']['nombre'], rep['vieux_brouillons']), (1, 0))
        self.assertEqual(self._ranger([exemple])['ignores'],
                         [{'id': exemple.pk, 'reference': '', 'raison': 'Devis introuvable.'}])

    def test_corrige_non_relu(self):
        """V-F-12 — envoyé, corrigé après l'envoi, pas rouvert depuis par le client."""
        from datetime import timedelta

        def corrige(il_y_a, **extra):
            extra.setdefault('statut', Devis.Statut.ENVOYE)
            quand = (self.maintenant - timedelta(days=il_y_a)).isoformat()
            return self._devis(etude_params={'resync_apres_envoi': {'date': quand}}, **extra)
        jamais_lu = corrige(2)
        lu_avant = corrige(2)
        self._ouvrir(lu_avant, il_y_a=5)
        relu = corrige(2)
        self._ouvrir(relu, il_y_a=1)
        corrige(2, statut=Devis.Statut.BROUILLON)
        self._devis(statut=Devis.Statut.ENVOYE)
        for abime in (True, {'date': 'hier'}, {'date': '2026-99-99T00:00:00'}, {}):
            self._devis(statut=Devis.Statut.ENVOYE, etude_params={'resync_apres_envoi': abime})
        self.assertEqual(set(self._ids(corriges_non_relus='1')), {jamais_lu.pk, lu_avant.pk})
        self.assertEqual(self._onglets()['corriges_non_relus'], 2)
        drapeaux = {r['id']: r['corrige_non_relu'] for r in self._liste()['results']}
        self.assertEqual({i for i, v in drapeaux.items() if v}, {jamais_lu.pk, lu_avant.pk})

    def test_la_ligne_dit_ce_que_les_onglets_comptent(self):
        jeu = self._jeu()
        lignes = {r['id']: r for r in self._liste()['results']}

        def vrais(champ):
            return {nom for nom, d in jeu.items() if lignes[d.pk][champ] is True}
        self.assertEqual(vrais('vieux_brouillon'), {'vieux'})
        self.assertEqual(vrais('a_facturer'), {'a_facturer'})
        self.assertEqual(vrais('expire_bientot'), {'ouvert'})
        for champ in ('vieux_brouillon', 'a_facturer', 'expire_bientot', 'corrige_non_relu'):
            self.assertTrue(all(isinstance(r[champ], bool) for r in lignes.values()), champ)
        self.assertEqual({nom for nom, d in jeu.items() if lignes[d.pk]['range_le']}, {'range'})
        ligne = lignes[jeu['vieux'].pk]
        self.assertEqual(ligne['ville'], '')
        self.assertEqual(ligne['date_modification'], ligne['updated_at'])

    def test_la_ville_est_celle_du_lead(self):
        from apps.crm.models import Lead
        lead = Lead.objects.create(company=self.company, nom='Alaoui', ville='Settat')
        d = self._devis(lead=lead)
        self.assertEqual(self._liste()['results'][0]['ville'], 'Settat')
        self.assertEqual(self._liste()['results'][0]['id'], d.pk)

    def test_la_ligne_servie_hors_de_la_liste_dit_pareil(self):
        """Sans les annotations de la vue, les mêmes prédicats sont relus."""
        from apps.ventes.serializers import DevisListeSerializer
        jeu = self._jeu()
        lignes = {r['id']: r for r in self._liste()['results']}
        for nom in ('vieux', 'range', 'ouvert', 'a_facturer'):
            nue = DevisListeSerializer(Devis.objects.get(pk=jeu[nom].pk)).data
            for champ in ('vieux_brouillon', 'a_facturer', 'expire_bientot', 'corrige_non_relu'):
                self.assertEqual(nue[champ], lignes[jeu[nom].pk][champ], (nom, champ))
            self.assertEqual(bool(nue['range_le']), bool(lignes[jeu[nom].pk]['range_le']))

    def test_total_de_toute_la_vue_sur_plus_d_une_page(self):
        """V-E-17 — le total additionne la vue entière, pas la page."""
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        for i in range(7):
            self._devis(self.client_a if i % 2 else self.client_b, prix='%d.35' % (1000 + 37 * i))
        ranger_totaux_affiches(Devis.objects.all())
        for filtre in ({}, {'client': self.client_a.pk}, {'onglet': 'a_envoyer', 'q': 'berrada'}):
            with self.subTest(filtre=filtre):
                lignes, page = [], 1
                while True:
                    data = self._liste(page=page, page_size=2, **filtre)
                    lignes += data['results']
                    if not data['next']:
                        break
                    page += 1
                self.assertGreater(len(lignes), 2)
                vue = self._onglets(**filtre)['vue']
                self.assertEqual(vue['nombre'], len(lignes))
                self.assertAlmostEqual(
                    vue['total_ttc'],
                    float(sum(Decimal(str(r['total_affiche'])) for r in lignes)), places=2)
                self.assertEqual((vue['totaux_a_jour'], vue['totaux_en_attente']), (True, 0))

    def test_un_total_pas_encore_range_est_juste_et_demande(self):
        from django.core.cache import cache
        cache.delete('ventes:totaux_a_ranger:%s' % self.company.pk)
        self._devis(prix='1000')
        vue = self._onglets()['vue']
        self.assertEqual(vue, {'nombre': 1, 'total_ttc': 1200.0,
                               'totaux_a_jour': False, 'totaux_en_attente': 1})
        self.assertEqual(self.demande.call_count, 1)

    def test_tri_sur_toutes_les_pages(self):
        """V-E-08 — l'ordre est celui de toute la vue, page après page."""
        devis = []
        for i, (client, prix, age) in enumerate([
                (self.client_b, '300', 3), (self.client_a, None, 9), (self.client_b, '100', 1),
                (self.client_a, '200', 7), (self.client_a, '200', 5)]):
            d = self._devis(client, touche_il_y_a=age, prix=prix)
            Devis.objects.filter(pk=d.pk).update(
                date_creation=self.maintenant.replace(year=2020 + i))
            devis.append(d.pk)
        b300, a_sans, b100, a200, a200bis = devis
        attendus = {
            'client': [a_sans, a200, a200bis, b300, b100],
            '-client': [b100, b300, a200bis, a200, a_sans],
            'date_creation': devis, '-date_creation': devis[::-1],
            'modification': [a_sans, a200, a200bis, b300, b100],
            '-modification': [b100, b300, a200bis, a200, a_sans],
            'total': [a_sans, b100, a200, a200bis, b300],
            '-total': [b300, a200bis, a200, b100, a_sans],
        }
        for tri, attendu in attendus.items():
            with self.subTest(tri=tri):
                recu = []
                for page in (1, 2, 3):
                    recu += self._ids(tri=tri, page=page, page_size=2)
                self.assertEqual(recu, attendu)

    def test_requetes_constantes_de_la_liste_et_des_onglets(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        params = {'brouillons': 'recents', 'tri': '-total', 'page_size': 50}

        def compter():
            with CaptureQueriesContext(connection) as liste:
                self.assertEqual(self.api.get(URL, params).status_code, 200)
            with CaptureQueriesContext(connection) as onglets:
                self._onglets(brouillons='recents')
            return len(liste), len(onglets)
        for _ in range(3):
            self._devis(prix='1000')
        compter()
        a_trois = compter()
        for _ in range(20):
            self._devis(prix='1000')
        a_23 = compter()
        print('\nLOT7 requetes liste/onglets : 3 devis=%s 23 devis=%s' % (a_trois, a_23))
        self.assertEqual(a_trois, a_23)
        self.assertLessEqual(a_23[0], 40)
        self.assertLessEqual(a_23[1], 16)

    def test_lire_les_onglets_n_ecrit_rien(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        self._jeu()
        self._onglets()
        with CaptureQueriesContext(connection) as requetes:
            self._onglets(brouillons='recents')
        ecritures = [r['sql'] for r in requetes.captured_queries
                     if r['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]
        self.assertEqual(ecritures, [])


class MontantEnGrandTests(_BaseOnglets):
    """Revue du 02/01/2027 (G1 à G4, M1, M2) — une seule quantité : le montant que la ligne montre en
    grand (``total_affiche``) est celui du total de la vue, du tri et des cartes, même quand aucun
    total rangé n'est à jour (copie neuve de la production, déploiement du matin)."""

    def _deux_options(self, base, **extra):
        from apps.ventes.models import LigneDevis
        extra.setdefault('etude_params', {'scenario': 'Les deux (Sans + Avec)'})
        d = self._devis(**extra)
        LigneDevis.objects.bulk_create([
            LigneDevis(devis=d, designation=nom, quantite=Decimal(q), prix_unitaire=Decimal(prix),
                       taux_tva=Decimal('20'))
            for nom, q, prix in (('Panneau solaire 550W', 10, base), ('Onduleur réseau 5kW', 1, 9000),
                                 ('Onduleur hybride 5kW', 1, 14000), ('Batterie lithium 5 kWh', 1, 16000))])
        return d

    def _jeu_de_montants(self):
        """Aucun total rangé à jour : absents, ou rangés d'avant et faux."""
        st = Devis.Statut
        a_envoyer = self._dans(20)
        jeu = {
            'signe_avec': self._deux_options(1100, statut=st.ACCEPTE, option_acceptee='avec_batterie'),
            'signe_sans': self._deux_options(1200, statut=st.ACCEPTE, option_acceptee='sans_batterie'),
            'envoye': self._deux_options(1300, statut=st.ENVOYE, date_validite=a_envoyer),
            'envoye_industriel': self._deux_options(
                1400, statut=st.ENVOYE, date_validite=a_envoyer, mode_installation='industriel'),
            'trois_villas': self._deux_options(
                1000, statut=st.ENVOYE, date_validite=a_envoyer,
                etude_params={'scenario': 'Les deux (Sans + Avec)', 'nombre_proprietes': 3}),
            'refuse': self._devis(prix='52350', statut=st.REFUSE),
            'remise': self._devis(prix='61000', remise_globale=Decimal('5')),
            'zero': self._devis(),
        }
        Devis.objects.filter(pk__in=[jeu['envoye'].pk, jeu['refuse'].pk, jeu['signe_avec'].pk]).update(
            total_affiche_range='999999', total_affiche_empreinte='perimee')
        return jeu

    def test_g1_la_ligne_et_le_panneau_disent_l_option_signee(self):
        jeu = self._jeu_de_montants()
        lignes = {r['id']: r for r in self._liste()['results']}
        for nom, option in (('signe_avec', 'avec'), ('signe_sans', 'sans')):
            detail = self.api.get('%s%s/' % (URL, jeu[nom].pk)).json()
            for r in (lignes[jeu[nom].pk], detail):
                self.assertEqual(r['nb_options'], 2)
                self.assertEqual(r['option_acceptee'], option + '_batterie')
                self.assertEqual(r['total_affiche'], r['comparaison_options'][option]['ttc'])
                self.assertNotEqual(r['comparaison_options']['sans']['ttc'], r['comparaison_options']['avec']['ttc'])

    def test_g2_g3_le_total_est_la_somme_des_montants_en_grand(self):
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        self._jeu_de_montants()
        filtres = [{}, {'statut_effectif': 'refuse'}, {'statut_effectif': 'envoye'}, {'statut_effectif': 'accepte'},
                   {'onglet': 'jamais_ouverts'}, {'brouillons': 'recents', 'actifs': '1'}]

        def comparer(a_jour):
            for filtre in filtres:
                with self.subTest(filtre=filtre, a_jour=a_jour):
                    lignes = self._liste(**filtre)['results']
                    self.assertGreater(len(lignes), 0)
                    vue = self._onglets(**filtre)['vue']
                    somme = float(sum(Decimal(str(r['total_affiche'])) for r in lignes))
                    self.assertGreater(somme, 0)
                    self.assertAlmostEqual(vue['total_ttc'], somme, places=2)
                    self.assertEqual(vue['totaux_a_jour'], a_jour)
        comparer(False)
        ranger_totaux_affiches(Devis.objects.all())
        comparer(True)

    def test_g4_le_tri_suit_le_montant_en_grand(self):
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        jeu = self._jeu_de_montants()
        for range_avant in (False, True):
            if range_avant:
                ranger_totaux_affiches(Devis.objects.all())
            for tri in ('total', '-total'):
                with self.subTest(tri=tri, range_avant=range_avant):
                    lignes = []
                    for page in (1, 2, 3):
                        lignes += self._liste(tri=tri, page=page, page_size=3)['results']
                    montants = [Decimal(str(r['total_affiche'])) for r in lignes]
                    self.assertEqual(len(montants), len(jeu))
                    self.assertEqual(montants, sorted(montants, reverse=tri == '-total'))
                    self.assertEqual(lignes[0 if tri == 'total' else -1]['id'], jeu['zero'].pk)

    def test_requetes_constantes_quand_aucun_total_n_est_a_jour(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        figes = [{'type': 'reglages_figes', 'produits': {}}]

        def creer(n):
            for _ in range(n):
                self._deux_options(1300, statut=Devis.Statut.ENVOYE, date_validite=self._dans(20),
                                   clauses_appliquees=figes)
                self._deux_options(1100, statut=Devis.Statut.ACCEPTE, option_acceptee='avec_batterie')

        def compter():
            nombres = []
            for url, params in ((URL + 'onglets/', {}), (URL + 'synthese/', {}),
                                (URL, {'tri': 'total', 'page_size': 2})):
                with CaptureQueriesContext(connection) as requetes:
                    self.assertEqual(self.api.get(url, params).status_code, 200)
                nombres.append(len(requetes))
            return nombres
        creer(1)
        compter()
        a_deux = compter()
        creer(12)
        self.assertEqual(compter(), a_deux)

    def test_m1_m2_les_cartes_comptent_les_devis_de_la_liste(self):
        jeu = self._jeu_de_montants()
        self._devis(prix='500', touche_il_y_a=60, date_validite=self._dans(-5))  # vieux, expiré
        range_ = self._devis(prix='600', touche_il_y_a=60, date_validite=self._dans(-5))
        self._ranger([range_])
        self._devis(prix='700', date_validite=self._dans(-5))  # brouillon récent, expiré
        self._deux_options(900, statut=Devis.Statut.ACCEPTE, option_acceptee='sans_batterie', is_active=False)
        cartes = self.api.get(URL + 'synthese/').json()
        for statut, carte in cartes['par_statut'].items():
            with self.subTest(statut=statut):
                liste = self._liste(statut_effectif=statut, actifs='1', brouillons='recents')
                self.assertEqual(carte['count'], liste['count'])
                self.assertAlmostEqual(
                    carte['total'], float(sum(Decimal(str(r['total_affiche'])) for r in liste['results'])), places=2)
        self.assertEqual(cartes['par_statut']['expire']['count'], 1)
        self.assertEqual(cartes['par_statut']['accepte']['count'], 2)
        self.assertEqual(cartes['batterie'], {'avec': 1, 'sans': 1})
        self.assertEqual(jeu['signe_avec'].statut, 'accepte')

    def test_g3_un_rangement_interrompu_garde_ce_qui_est_fait(self):
        """La tâche a 540 s : si le calcul de tout le stock dépasse, ce qui est fait reste écrit et le
        passage suivant reprend la suite."""
        from unittest import mock

        from apps.ventes import selectors_listes as sl
        from apps.ventes.domain import etudes
        for i in range(5):
            self._devis(prix='%d' % (1000 + i))
        vrai, appels = sl.totaux_du_moteur, []

        class Arret(Exception):
            pass

        def calcul(qs, cles):
            appels.append(list(cles))
            if len(appels) > 1:
                raise Arret
            return vrai(qs, cles)
        with mock.patch.object(sl, 'PAQUET_DE_TOTAUX', 2), mock.patch.object(sl, 'totaux_du_moteur', calcul):
            with self.assertRaises(Arret):
                etudes.ranger_totaux_affiches(Devis.objects.all())
        faits = list(Devis.objects.filter(total_affiche_range__isnull=False).order_by('-pk')
                     .values_list('pk', flat=True))
        self.assertEqual(faits, list(Devis.objects.order_by('-pk').values_list('pk', flat=True)[:2]))
        self.assertEqual(etudes.ranger_totaux_affiches(Devis.objects.all()), 3)

    def test_g3_le_balayage_s_arrete_avant_sa_limite(self):
        import time
        from unittest import mock

        from apps.ventes import selectors_listes as sl
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        for i in range(5):
            self._devis(prix='%d' % (1000 + i))
        with mock.patch.object(sl, 'PAQUET_DE_TOTAUX', 2):
            self.assertEqual(ranger_totaux_affiches(Devis.objects.all(), echeance=time.monotonic() - 1), 2)
            self.assertEqual(ranger_totaux_affiches(Devis.objects.all(), echeance=time.monotonic() + 60), 3)

    def test_g3_modifier_la_note_du_devis_range_son_total(self):
        from apps.ventes.selectors_listes import (
            devis_pour_les_totaux, profil_pour_les_totaux, total_range_valide)
        d = self._devis(prix='1000')
        with self.captureOnCommitCallbacks(execute=True):
            rep = self.api.patch('%s%s/' % (URL, d.pk), {'note': 'Passer par la cour'}, format='json')
        self.assertEqual(rep.status_code, 200, rep.data)
        lu = devis_pour_les_totaux(Devis.objects.filter(pk=d.pk)).get()
        self.assertEqual(total_range_valide(lu, profil_pour_les_totaux(self.company)), Decimal('1200.00'))


class RangerBrouillonsTests(_BaseOnglets):
    """V-F-04 / D-VENTES-3 — un vieux brouillon sort de la vue de départ, se
    retrouve par le filtre et par sa référence, et rien n'est supprimé."""

    def test_vieux_brouillon_cache_montre_et_retrouve_par_sa_reference(self):
        from datetime import timedelta
        recent = self._devis(touche_il_y_a=29)
        vieux = self._devis(touche_il_y_a=31)
        limite = self._devis(touche_il_y_a=30)
        envoye = self._devis(touche_il_y_a=90, statut=Devis.Statut.ENVOYE)
        vieux_ids = {vieux.pk, limite.pk}
        self.assertEqual(set(self._ids(brouillons='recents')), {recent.pk, envoye.pk})
        self.assertEqual(set(self._ids(brouillons='vieux')), vieux_ids)
        self.assertEqual(self._ids(brouillons='recents', q=vieux.reference), [vieux.pk])
        self.assertEqual(set(self._ids(brouillons='recents', q='   ')), {recent.pk, envoye.pk})
        self.assertEqual(len(self._ids()), 4)
        rep = self._onglets(brouillons='recents', q=recent.reference, onglet='a_envoyer')
        self.assertEqual((rep['vieux_brouillons'], rep['brouillons_ranges']), (2, 0))
        # Un brouillon sans date de modification (colonne nullable) se juge à sa création.
        Devis.objects.filter(pk=recent.pk).update(
            updated_at=None, date_creation=self.maintenant - timedelta(days=45))
        self.assertIn(recent.pk, self._ids(brouillons='vieux'))

    def test_ranger_puis_remettre(self):
        from apps.ventes.models import DevisActivity
        vieux = self._devis(touche_il_y_a=40, prix='1000')
        avant = Devis.objects.get(pk=vieux.pk)
        self.assertEqual(self._ranger([vieux]),
                         {'ranges': 1, 'ids': [vieux.pk], 'ignores': []})
        apres = Devis.objects.get(pk=vieux.pk)
        self.assertEqual((apres.statut, apres.updated_at, apres.lignes.count(), apres.is_active),
                         (avant.statut, avant.updated_at, 1, True))
        self.assertIsNotNone(apres.range_le)
        self.assertEqual(self._ids(brouillons='ranges'), [vieux.pk])
        self.assertEqual(self._ids(brouillons='vieux'), [])
        self.assertEqual(self._ids(brouillons='recents'), [])
        self.assertEqual(self._ids(brouillons='recents', q=vieux.reference), [vieux.pk])
        self.assertEqual(self._ids(), [vieux.pk])
        self.assertEqual(self._onglets()['brouillons_ranges'], 1)
        self.assertEqual(self._ranger([vieux])['ignores'][0]['raison'],
                         'Ce brouillon est déjà rangé.')
        self.assertEqual(self._ranger([vieux], ranger=False),
                         {'ranges': 1, 'ids': [vieux.pk], 'ignores': []})
        self.assertEqual(self._ids(brouillons='ranges'), [])
        self.assertEqual(self._ids(brouillons='vieux'), [vieux.pk])
        self.assertEqual(self._ranger([vieux], ranger=False)['ignores'][0]['raison'],
                         "Ce brouillon n'est pas rangé.")
        traces = DevisActivity.objects.filter(devis=vieux, field='rangement').order_by('pk')
        self.assertEqual([t.user_id for t in traces], [self.admin.pk] * 2)
        self.assertEqual({t.company_id for t in traces}, {self.company.pk})

    def test_retoucher_un_brouillon_range_le_ramene(self):
        vieux = self._devis(touche_il_y_a=40)
        self._ranger([vieux])
        resp = self.api.patch('%s%s/' % (URL, vieux.pk), {'note': 'Repris'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._ids(brouillons='recents'), [vieux.pk])
        self.assertEqual(self._ids(brouillons='ranges'), [])
        ligne = self._liste()['results'][0]
        self.assertIsNone(ligne['range_le'])
        self.assertFalse(ligne['vieux_brouillon'])

    def test_approuver_la_remise_ou_creer_un_lot_ramene_le_brouillon(self):
        for action, corps, attendu in (('approuver-remise', {}, 200),
                                       ('lots', {'nom_lot': 'Site A'}, 201)):
            with self.subTest(action=action):
                vieux = self._devis(touche_il_y_a=40)
                self._ranger([vieux])
                resp = self.api.post('%s%s/%s/' % (URL, vieux.pk, action), corps, format='json')
                self.assertEqual(resp.status_code, attendu, resp.data)
                self.assertIn(vieux.pk, self._ids(brouillons='recents'))

    def test_seul_un_vieux_brouillon_est_range(self):
        recent = self._devis(touche_il_y_a=3)
        vieux = self._devis(touche_il_y_a=40)
        ecartes = [self._devis(touche_il_y_a=90, statut=s) for s in (
            Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE, Devis.Statut.REFUSE)]
        avant = Devis.all_objects.count()
        rep = self._ranger([ecartes[0], vieux, recent, *ecartes[1:], vieux])
        self.assertEqual((rep['ranges'], rep['ids']), (1, [vieux.pk]))
        raisons = {i['id']: (i['reference'], i['raison']) for i in rep['ignores']}
        pas_brouillon = "Ce devis n'est pas un brouillon."
        self.assertEqual(raisons, {
            recent.pk: (recent.reference, 'Ce brouillon a été modifié il y a moins de 30 jours.'),
            **{d.pk: (d.reference, pas_brouillon) for d in ecartes}})
        self.assertEqual(Devis.all_objects.count(), avant)
        self.assertEqual(
            list(Devis.objects.filter(range_le__isnull=False).values_list('pk', flat=True)),
            [vieux.pk])

    def test_hors_de_sa_portee_rien_n_est_range_ni_nomme(self):
        from apps.roles import permissions_registre as registre
        a_moi = self._devis(touche_il_y_a=40)
        autre = Company.objects.create(nom='LOT7 AUTRE', slug='lot7-autre')
        etranger = self._devis(Client.objects.create(company=autre, nom='Tazi'), touche_il_y_a=40,
                               auteur=self._compte('lot7_autre', 'admin', company=autre))
        vendeur = self._compte('lot7_vendeur', 'responsable', permissions=[
            'ventes_voir', 'ventes_modifier', registre.SCOPE_SELF])
        sien = self._devis(touche_il_y_a=40, auteur=vendeur)
        rep = self._ranger([a_moi, etranger, sien, 987654], api=self._api(vendeur))
        self.assertEqual(rep['ids'], [sien.pk])
        self.assertEqual(rep['ignores'], [
            {'id': i, 'reference': '', 'raison': 'Devis introuvable.'}
            for i in (a_moi.pk, etranger.pk, 987654)])
        self.assertEqual(Devis.objects.filter(range_le__isnull=False).count(), 1)
        lecteur = self._compte('lot7_lecteur', 'responsable', permissions=['ventes_voir'])
        self._ranger([a_moi], api=self._api(lecteur), attendu=403)

    def test_corps_refuse(self):
        d = self._devis(touche_il_y_a=40)
        for corps in ({}, {'ids': [], 'ranger': True}, {'ids': ['x'], 'ranger': True},
                      {'ids': [d.pk]}, {'ids': [d.pk], 'ranger': 'peut-etre'},
                      {'ids': list(range(1, 502)), 'ranger': True}):
            with self.subTest(corps=str(corps)[:60]):
                resp = self.api.post(URL + 'ranger-brouillons/', corps, format='json')
                self.assertEqual(resp.status_code, 400)
        self.assertEqual(Devis.objects.filter(range_le__isnull=False).count(), 0)

    def test_requetes_constantes_par_lot(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        def compter(nombre):
            lot = [self._devis(touche_il_y_a=40) for _ in range(nombre)]
            with CaptureQueriesContext(connection) as requetes:
                self.assertEqual(self._ranger(lot)['ranges'], nombre)
            return len(requetes)
        compter(1)
        self.assertEqual(compter(2), compter(20))

    def test_ranger_ne_perime_pas_le_total_et_ne_suit_pas_une_copie(self):
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        vieux = self._devis(touche_il_y_a=40, prix='1000')
        ranger_totaux_affiches(Devis.objects.all())
        self._toucher(vieux, 40)
        self.assertTrue(self._onglets()['vue']['totaux_a_jour'])
        self._ranger([vieux])
        self.assertTrue(self._onglets()['vue']['totaux_a_jour'])
        for geste in ('dupliquer', 'dupliquer-variante'):
            resp = self.api.post('%s%s/%s/' % (URL, vieux.pk, geste), {}, format='json')
            self.assertIn(resp.status_code, (200, 201), (geste, resp.data))
        copies = Devis.objects.exclude(pk=vieux.pk)
        self.assertGreaterEqual(copies.count(), 2)
        self.assertEqual(copies.filter(range_le__isnull=False).count(), 0)
