"""ACHT1924 / ACHT1981 — les jours dits au client par « Dernières nouvelles » :
jamais le seul jour d'un clic, et une pose passée garde ses faits datés.

Run :
    python manage.py test apps.installations.tests_nouvelles_client -v2
"""
from datetime import date, datetime, timedelta
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from apps.installations import tests_suivi_client
from apps.installations.models import Installation, Intervention, JalonProjet


class JourDeVisiteDitAuClientTests(SimpleTestCase):
    """ACHT1924 — le jour d'une visite technique dit au client : l'arrivée
    pointée, sinon le jour noté quand une date prévue le confirme ; jamais le
    seul jour du clic « faite »."""

    def _jour(self, prevue=None, arrivee=None):
        from apps.visites.selectors_delais import jour_de_visite_dit_au_client
        midi = timezone.make_aware(datetime(2026, 12, 10, 12))
        return jour_de_visite_dit_au_client(SimpleNamespace(
            date_prevue=prevue, arrivee_le=arrivee, date_realisee=midi))

    def test_sans_date_prevue_ni_arrivee_aucune_date(self):
        self.assertIsNone(self._jour())

    def test_arrivee_pointee_ou_jour_prevu_dit(self):
        arrivee = timezone.make_aware(datetime(2026, 12, 9, 10))
        self.assertEqual(self._jour(arrivee=arrivee), date(2026, 12, 9))
        self.assertEqual(self._jour(prevue=date(2026, 12, 10)), date(2026, 12, 10))
        self.assertIsNone(self._jour(prevue=date(2026, 12, 8)))


class DerniereVisiteDesLeadsTests(SimpleTestCase):
    """« Sans nouvelle depuis N jours » : une visite réalisée puis annulée ne
    vaut pas une nouvelle (la requête, lue sans base)."""

    def test_la_requete_ecarte_la_visite_annulee(self):
        from django.db.models.query import QuerySet

        from apps.visites.selectors_delais import dernieres_visites_par_lead
        lues = []

        def lire(qs):
            lues.append(str(qs.query))
            qs._result_cache = []
        with mock.patch.object(QuerySet, '_fetch_all', lire):
            self.assertEqual(dernieres_visites_par_lead(None, [1]), {})
        self.assertEqual(len(lues), 1)
        self.assertRegex(lues[0], r'NOT \(\S+"statut" = annulee\)')


class NouvellesApresLaPoseTests(SimpleTestCase):
    """ACHT1981 — la pose passée, « Dernières nouvelles » garde ses faits datés."""

    def test_une_pose_passee_garde_ses_nouvelles(self):
        from apps.installations.suivi_client import _etapes, nouvelles
        statut = Installation.Statut
        jour = timezone.localdate()
        signe, pose = jour - timedelta(days=30), jour - timedelta(days=1)
        for atteint in (statut.EN_COURS, statut.INSTALLE):
            with self.subTest(statut=atteint), mock.patch(
                    'apps.installations.jours_reels.dates_dites_au_client',
                    return_value={statut.SIGNE: (signe, None)}), mock.patch(
                    'apps.achats.selectors.date_materiel_recu_du_chantier', return_value=None):
                _, etapes = _etapes(Installation(statut=atteint), pose)
                self.assertEqual([(n['date'], n['texte']) for n in nouvelles(etapes)], [
                    (pose.isoformat(), 'La pose a commencé.'),
                    (signe.isoformat(), 'Votre devis est accepté.')])


class ReceptionDiteAuPvSigneTests(SimpleTestCase):
    """« La réception est faite avec vous » : un PV signé, jamais une date."""

    def test_sans_pv_signe_la_phrase_ne_sort_pas(self):
        from apps.installations.suivi_client import nouvelles
        etapes = [{'cle': cle, 'libelle': cle, 'etat': 'faite', 'date': '2026-12-21'}
                  for cle in ('installe', 'receptionne')]
        mes, reception = ('Votre installation est mise en service.',
                          'La réception est faite avec vous.')
        self.assertEqual([n['texte'] for n in nouvelles(etapes)], [mes])
        self.assertEqual([n['texte'] for n in nouvelles(etapes, pv_signe=True)],
                         [reception, mes])

    def test_sans_pv_signe_l_etape_de_reception_n_a_pas_de_jour(self):
        """ZB-2 — la mise en service pose ``date_reception`` : l'étape ne la
        dit qu'au PV signé ; un jour prévu à venir reste dit « prévue »."""
        from apps.installations.suivi_client import _etapes
        statut = Installation.Statut
        jour = timezone.localdate()
        passe, futur = jour - timedelta(days=1), jour + timedelta(days=5)
        for pv, faits, date_dite, prevue_dite in (
                (False, (passe, None), None, False),
                (True, (passe, None), passe.isoformat(), False),
                (False, (None, passe), None, False),
                (False, (None, futur), None, True)):
            with self.subTest(pv=pv, faits=faits), mock.patch(
                    'apps.installations.jours_reels.dates_dites_au_client',
                    return_value={statut.RECEPTIONNE: faits}), mock.patch(
                    'apps.achats.selectors.date_materiel_recu_du_chantier', return_value=None), mock.patch(
                    'apps.installations.selectors_recette.pv_reception_signe', return_value=pv):
                _, etapes = _etapes(Installation(statut=statut.RECEPTIONNE))
                etape = next(e for e in etapes if e['cle'] == 'receptionne')
                self.assertEqual(etape['date'], date_dite)
                self.assertEqual('prévue le' in etape['libelle'], prevue_dite)


class SansPvSigneRienNeDitLaReceptionTests(SimpleTestCase):
    """Portail « Mes chantiers » et page de suivi : sans PV signé, ni date, ni
    jalon atteint, ni statut « Réceptionné » / « Clôturé », ni « tout est fait »
    (sans base)."""

    PV = 'apps.installations.selectors_recette.pv_reception_signe'
    DATES = 'apps.installations.jours_reels.dates_dites_au_client'

    def test_chantier_cloture_reste_a_faire_la_reception(self):
        from apps.installations.suivi_client import _etapes
        for pv, rang, etats in ((False, 6, ['en_cours', 'a_venir']), (True, 7, ['fait', 'fait'])):
            with self.subTest(pv=pv), mock.patch(self.DATES, return_value={}), mock.patch(
                    'apps.achats.selectors.date_materiel_recu_du_chantier', return_value=None), \
                    mock.patch(self.PV, return_value=pv):
                courante, etapes = _etapes(Installation(statut=Installation.Statut.CLOTURE))
                self.assertEqual(courante, rang)
                self.assertEqual([e['etat'] for e in etapes[-2:]], etats)

    def test_c3_un_jour_prevu_passe_n_est_redit_sur_aucune_etape(self):
        """Revue du 02/01/2027 : « Mise en service, prévue le 28 décembre » se lisait le 2 janvier."""
        from apps.installations.suivi_client import _etapes
        statut = Installation.Statut
        for prevue, dite in ((date(2026, 12, 28), False), (date(2027, 1, 2), True)):
            dates = {cle: (None, prevue) for cle in Installation.STATUT_ORDER}
            for atteint in Installation.STATUT_ORDER:
                with self.subTest(prevue=prevue, atteint=atteint), mock.patch(
                        'apps.installations.suivi_client.aujourd_hui_local', return_value=date(2027, 1, 2)), mock.patch(
                        'apps.installations.jours_reels.aujourd_hui_local', return_value=date(2027, 1, 2)), mock.patch(
                        self.DATES, return_value=dates), mock.patch(
                        'apps.achats.selectors.date_materiel_recu_du_chantier', return_value=None), mock.patch(
                        self.PV, return_value=True):
                    _, etapes = _etapes(Installation(statut=atteint))
                    self.assertEqual(any('prévue le' in e['libelle'] for e in etapes), dite)
                    self.assertEqual([e['cle'] for e in etapes if e['date_depassee']],
                                     [] if dite or atteint == statut.CLOTURE else [str(atteint)])

    def test_reception_provisoire_du_portail(self):
        from apps.installations.jours_reels import jour_de_reception_provisoire
        jour = timezone.localdate() - timedelta(days=3)
        dates = {Installation.Statut.RECEPTIONNE: (jour, None)}
        for pv, dit in ((False, None), (True, jour.isoformat())):
            with self.subTest(pv=pv), mock.patch(self.DATES, return_value=dates), \
                    mock.patch(self.PV, return_value=pv):
                self.assertEqual(jour_de_reception_provisoire(Installation()), dit)

    def test_jalon_reception_du_portail(self):
        """Publié par la synchronisation ou daté à la main au portail."""
        from apps.installations.jours_reels import jalons_dits_au_client
        statut = Installation.Statut
        jour = timezone.localdate()
        passe, futur = jour - timedelta(days=3), jour + timedelta(days=5)
        dates = {statut.MATERIEL_COMMANDE: (None, None), statut.INSTALLE: (None, None),
                 statut.RECEPTIONNE: (passe, futur)}
        for pv, interne, atteint, dit in (
                (False, passe, True, (False, None, True)),
                (True, passe, True, (True, passe, False)),
                (False, None, True, (False, None, True)),
                (True, None, True, (True, passe, False))):
            chantier = mock.MagicMock(pk=1, date_pose_prevue=None)
            chantier.jalons.filter.return_value.values_list.return_value = (
                [('reception', interne)] if interne else [])
            jalon = SimpleNamespace(cle_phase='reception', atteint=atteint,
                                    date_jalon=passe, libelle='Réception')
            with self.subTest(pv=pv, interne=interne), mock.patch.object(
                    Installation, 'objects') as chantiers, \
                    mock.patch(self.DATES, return_value=dates), mock.patch(self.PV, return_value=pv), \
                    mock.patch('apps.installations.jours_reels.jours_reels_de_pose', return_value={}), \
                    mock.patch('apps.installations.jours_reels.date_saisie', return_value=None), \
                    mock.patch('apps.installations.jours_reels._estampilles', return_value=set()):
                chantiers.filter.return_value.first.return_value = chantier
                (servi, libelle, date_dite), = jalons_dits_au_client('co', 1, [jalon])
                attendu_atteint, attendu_date, prevue = dit
                self.assertEqual((servi.atteint, date_dite), (attendu_atteint, attendu_date))
                if interne:
                    self.assertEqual('prévue le' in libelle, prevue, libelle)
                self.assertTrue(jalon.atteint)  # rien n'est écrit

    def test_prochain_jalon_reste_la_reception_sans_pv_signe(self):
        """ZF-5 — la carte « Prochain jalon » ne saute pas une réception cochée
        sans PV signé ; signée, il n'y a plus de prochain jalon."""
        from apps.installations.jours_reels import prochain_jalon_dit
        passe = timezone.localdate() - timedelta(days=3)
        jalons = [SimpleNamespace(cle_phase=cle, atteint=True, date_jalon=passe, libelle=libelle)
                  for cle, libelle in (('', 'Visite'), ('reception', 'Réception'))]
        chantier = mock.MagicMock(pk=1)
        chantier.jalons.filter.return_value.values_list.return_value = []
        for pv, dit in ((False, {'libelle': 'Réception', 'date_jalon': None}), (True, None)):
            with self.subTest(pv=pv), mock.patch.object(Installation, 'objects') as chantiers, \
                    mock.patch(self.PV, return_value=pv):
                chantiers.filter.return_value.first.return_value = chantier
                self.assertEqual(prochain_jalon_dit('co', 1, jalons), dit)
                a_venir = SimpleNamespace(cle_phase='', atteint=False, date_jalon=None, libelle='Pose')
                self.assertEqual(prochain_jalon_dit('co', 1, [a_venir, *jalons])['libelle'], 'Pose')

    def test_statut_dit_au_portail(self):
        from apps.installations.jours_reels import statut_dit_au_client
        statut = Installation.Statut
        for reel, pv, dit in ((statut.RECEPTIONNE, False, statut.INSTALLE),
                              (statut.CLOTURE, False, statut.INSTALLE),
                              (statut.CLOTURE, True, statut.CLOTURE),
                              (statut.EN_COURS, False, statut.EN_COURS)):
            with self.subTest(statut=reel, pv=pv), mock.patch(self.PV, return_value=pv):
                self.assertEqual(statut_dit_au_client(Installation(statut=reel)),
                                 {'statut': str(dit), 'statut_display': str(dit.label)})


class NouvellesSurLaPageTests(TestCase):
    """La page publique, sur le jeu de données de ``SuiviClientTests``."""

    setUp = tests_suivi_client.SuiviClientTests.setUp
    _user = tests_suivi_client.SuiviClientTests._user
    _public = tests_suivi_client.SuiviClientTests._public
    _pose_passee = tests_suivi_client.SuiviClientTests._pose_passee
    _page = tests_suivi_client.SuiviClientTests._page

    def test_une_pose_passee_garde_ses_nouvelles(self):
        """ACHT1981 — toutes les journées faites, la dernière à J-3 : le bloc
        garde ses faits datés, chantier « En cours » puis « Installé »."""
        prevus, journees = self._pose_passee(Installation.Statut.EN_COURS)
        for n, journee in zip((5, 4, 3), journees):
            Intervention.objects.filter(pk=journee.pk).update(
                statut=Intervention.Statut.TERMINEE,
                arrivee_site_le=timezone.now() - timedelta(days=n))
        for statut in (Installation.Statut.EN_COURS, Installation.Statut.INSTALLE):
            Installation.objects.filter(pk=self.inst.pk).update(statut=statut)
            corps, etape, textes = self._page()
            self.assertEqual(etape['date'], prevus[0].isoformat(), statut)
            self.assertEqual(textes, ['La pose a commencé.', 'Votre matériel est commandé.',
                                      # « accepté » : ce devis n'a pas de signature en ligne ;
                                      # « signé » est réservé à celle-ci (rapports/ecrans.md, lot 5).
                                      'Votre devis est accepté.'], statut)

    def test_mise_en_service_saisie_seule_ne_dit_pas_la_reception(self):
        """Date de mise en service tapée, chantier réceptionné, aucun PV : le
        client lit la mise en service, pas la réception ; le PV signé la dit."""
        jour = timezone.localdate() - timedelta(days=3)
        chantier = Installation.objects.filter(pk=self.inst.pk)
        chantier.update(statut=Installation.Statut.RECEPTIONNE,
                        date_mise_en_service=jour, date_reception=jour, signe_le=None)
        textes = self._page()[2]
        self.assertIn('Votre installation est mise en service.', textes)
        self.assertNotIn('La réception est faite avec vous.', textes)
        self.assertIsNone(self._reception_servie()['date'])  # ZB-2
        chantier.update(signe_le=timezone.now() - timedelta(days=3))
        self.assertIn('La réception est faite avec vous.', self._page()[2])
        self.assertEqual(self._reception_servie()['date'], jour.isoformat())

    def _reception_servie(self):
        etapes = self._public().json()['suivi_client']['etapes']
        return next(e for e in etapes if e['cle'] == 'receptionne')

    def test_sans_pv_signe_un_jour_prevu_depasse_n_est_pas_redit(self):
        """ZB-2 — réception planifiée hier, sans PV : « Réception avec vous »
        nue ; un jour à venir reste dit « prévue »."""
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.RECEPTIONNE, date_reception=None, signe_le=None)
        for ecart, suite in ((-1, False), (5, True)):
            jour = timezone.localdate() + timedelta(days=ecart)
            JalonProjet.objects.update_or_create(
                installation=self.inst, phase='reception', defaults={
                    'company': self.company, 'libelle': 'Réception', 'date_cible': jour})
            servie = self._reception_servie()
            self.assertIsNone(servie['date'], ecart)
            self.assertEqual('prévue le' in servie['libelle'], suite, servie['libelle'])

    def test_visite_technique_faite_dans_les_nouvelles_sinon_omise(self):
        from apps.visites.models import VisiteTerrain
        types = [n['type'] for n in self._public().json()['suivi_client']['nouvelles']]
        self.assertNotIn('visite', types)
        self.assertTrue(self.inst.lead_id)
        faite = VisiteTerrain.objects.create(
            company=self.company, lead_id=self.inst.lead_id,
            statut=VisiteTerrain.Statut.VALIDEE, date_realisee=timezone.now())
        VisiteTerrain.objects.create(  # annulée : jamais dite au client
            company=self.company, lead_id=self.inst.lead_id,
            statut=VisiteTerrain.Statut.ANNULEE, date_realisee=timezone.now())
        # ACHT1924 : ni date prévue ni arrivée pointée, seul le jour du clic
        # est connu : il n'est pas dit au client.
        types = [n['type'] for n in self._public().json()['suivi_client']['nouvelles']]
        self.assertNotIn('visite', types)
        VisiteTerrain.objects.filter(pk=faite.pk).update(arrivee_le=timezone.now())
        visites = [n for n in self._public().json()['suivi_client']['nouvelles']
                   if n['type'] == 'visite']
        self.assertEqual(len(visites), 1)
        self.assertEqual(visites[0]['texte'], 'La visite technique est faite.')
        self.assertEqual(visites[0]['date'], timezone.localdate().isoformat())
