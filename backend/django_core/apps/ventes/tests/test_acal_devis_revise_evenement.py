"""ACAL91 (C-ACAL-115) — « Réviser » émet l'événement de domaine
``core.events.devis_revise(ancien, nouveau, user)`` APRÈS le commit, une fois,
en best-effort, sans toucher aucun statut (règle #4).

Source réelle : le bus synchrone ``core.events`` et ``reviser_devis`` réels
(aucun des deux n'est mocké ; seul un abonné de test est branché).
Test-du-test : retirer l'émission de ``reviser_devis`` rend le premier test
rouge (aucun appel reçu).

Run:
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_acal_devis_revise_evenement"
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.domain.revision import reviser_devis
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.tests import test_agr123_rafraichir_pompage as agricole
from apps.ventes.tests import test_ciq119_rafraichir_ci as industriel
from authentication.models import Company
from core import event_catalog
from core.events import devis_revise

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


class ReviserEmetDevisRevise(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='ACAL91 Co', slug='acal91-co')
        self.user = User.objects.create_user(
            username='acal91_resp', password='x', role_legacy='responsable',
            company=self.company)
        client = Client.objects.create(
            company=self.company, nom='Client', prenom='ACAL91',
            email='acal91@example.test', telephone='+212600009110')
        produit = Produit.objects.create(
            company=self.company, nom='Panneau Canadien Solar 710W',
            sku='ACAL91-PV', prix_vente=Decimal('1000'),
            prix_achat=Decimal('700'), quantite_stock=100)
        self.v1 = Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-91010',
            client=client, statut=Devis.Statut.ENVOYE,
            taux_tva=Decimal('20'), created_by=self.user)
        LigneDevis.objects.create(
            devis=self.v1, produit=produit, designation=produit.nom,
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        self.recus = []

    def _abonner(self, recepteur):
        devis_revise.connect(recepteur, weak=False,
                             dispatch_uid='acal91-test-%s' % id(recepteur))
        self.addCleanup(devis_revise.disconnect,
                        dispatch_uid='acal91-test-%s' % id(recepteur))

    def test_reviser_emet_devis_revise_une_fois_apres_commit(self):
        def _recepteur(sender, ancien, nouveau, user, **kwargs):
            self.recus.append((ancien.pk, nouveau.pk, user))

        self._abonner(_recepteur)
        with self.captureOnCommitCallbacks(execute=False) as rappels:
            v2 = reviser_devis(self.v1, user=self.user)
            # Rien n'est émis tant que la transaction n'a pas commité.
            self.assertEqual(self.recus, [])
        self.assertEqual(self.recus, [])
        for rappel in rappels:
            rappel()

        self.assertEqual(self.recus, [(self.v1.pk, v2.pk, self.user)])
        self.v1.refresh_from_db()
        # Règle #4 : le statut de la V1 n'est jamais écrit.
        self.assertEqual(self.v1.statut, Devis.Statut.ENVOYE)
        self.assertFalse(self.v1.is_active)
        self.assertEqual(self.v1.superseded_by_id, v2.pk)
        # Catalogué (NTPLT12) avec ses clés de payload.
        self.assertEqual(event_catalog.CATALOG['devis_revise']['payload'],
                         ['ancien', 'nouveau', 'user'])

    def test_abonne_en_echec_ne_casse_pas_la_revision(self):
        def _boum(sender, **kwargs):
            raise RuntimeError('abonné en panne')

        def _temoin(sender, ancien, nouveau, user, **kwargs):
            self.recus.append(nouveau.pk)

        self._abonner(_boum)
        self._abonner(_temoin)
        with self.captureOnCommitCallbacks(execute=True):
            v2 = reviser_devis(self.v1, user=self.user)

        self.assertTrue(Devis.objects.filter(pk=v2.pk).exists())
        self.assertEqual(self.recus, [v2.pk])
        self.v1.refresh_from_db()
        self.assertEqual(self.v1.statut, Devis.Statut.ENVOYE)
        self.assertFalse(self.v1.is_active)
        self.assertEqual(self.v1.superseded_by_id, v2.pk)


def espionner_etudes(test, journal, mesure=None):
    """R6-N1 — enveloppe (sans le remplacer) LE calcul des études appelé par
    le clonage ET par la révision : chaque appel inscrit ``('etudes', pk,
    force, mesure(devis))`` dans ``journal`` puis appelle la vraie fonction."""
    from unittest import mock

    from apps.ventes.domain import creation_clone, etudes, revision
    from apps.ventes.domain.etudes import rafraichir_etudes_du_devis as reelle

    def _espion(devis, **kwargs):
        journal.append(('etudes', devis.pk, kwargs.get('force'),
                        mesure(devis) if mesure else None))
        return reelle(devis, **kwargs)

    # R6-N1 (suite) — ``etudes`` aussi : le prix négocié l'importe à l'appel.
    for module in (creation_clone, revision, etudes):
        patch = mock.patch.object(module, 'rafraichir_etudes_du_devis',
                                  side_effect=_espion)
        patch.start()
        test.addCleanup(patch.stop)


def hors_transaction(test):
    """R6-N1 — rejoue le chemin de la vue « Réviser » (appel hors de toute
    transaction) sous un ``TestCase`` : la décision seule est forcée."""
    from unittest import mock

    from apps.ventes.domain import revision
    patch = mock.patch.object(revision, '_hors_transaction', return_value=True)
    patch.start()
    test.addCleanup(patch.stop)


def file_des_etudes(test):
    """Lot 69 (reviser-rapide) — la file du recalcul des révisions : rend la
    liste des jobs demandés, que :func:`jouer` exécute quand le test le veut."""
    from unittest import mock

    from django.core.cache import cache

    from apps.ventes.tasks import task_calculer_etudes_revision
    cache.clear()
    test.addCleanup(cache.clear)
    jobs = []
    patch = mock.patch.object(
        task_calculer_etudes_revision, 'apply_async',
        side_effect=lambda kwargs, **options: jobs.append(kwargs))
    patch.start()
    test.addCleanup(patch.stop)
    return jobs


def jouer(jobs):
    from apps.ventes.tasks import task_calculer_etudes_revision
    return [task_calculer_etudes_revision(**jobs.pop(0)) for _ in range(len(jobs))]


class EtudesDeLaRevision(TestCase):
    """R6-N1 — sans calepinage, les études de la V2 sont celles d'hier ; hors
    transaction (la vue), AUCUN calcul dans la requête : UN job, demandé APRÈS
    les abonnés de ``devis_revise`` (le calepinage y est re-lié)."""

    setUp = ReviserEmetDevisRevise.setUp
    _abonner = ReviserEmetDevisRevise._abonner

    def _etudier_v1(self):
        """R6-N1 (suite) — une V1 dont les études sont RÉELLES : lead à
        Casablanca (table de référence PVGIS, aucun accès réseau) avec une
        facture d'hiver, devis résidentiel, 10 × 710 W lisibles (même
        fixture que ``test_qx21_atomic_devis``, L-QA1)."""
        from apps.crm.models import Lead

        lead = Lead.objects.create(
            company=self.company, nom='Lead', prenom='R6N1',
            telephone='+212600009111', ville='Casablanca',
            facture_hiver=1800, ete_differente=False)
        Devis.objects.filter(pk=self.v1.pk).update(
            lead=lead, mode_installation='residentiel')
        self.v1.refresh_from_db()

    def _jumelle(self):
        """Une seconde V1, mêmes lignes, même lead, même marché et même étude
        (numéro voisin)."""
        jumelle = Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-91011',
            client=self.v1.client, statut=Devis.Statut.ENVOYE,
            taux_tva=Decimal('20'), created_by=self.user,
            lead=self.v1.lead, mode_installation=self.v1.mode_installation,
            etude_params=self.v1.etude_params)
        for ligne in self.v1.lignes.all():
            LigneDevis.objects.create(
                devis=jumelle, produit=ligne.produit,
                designation=ligne.designation, quantite=ligne.quantite,
                prix_unitaire=ligne.prix_unitaire, remise=ligne.remise)
        return jumelle

    def _abonne_temoin(self, journal):
        def _temoin(sender, ancien, nouveau, user, **kwargs):
            journal.append(('abonne', nouveau.pk))
        self._abonner(_temoin)

    def test_dans_une_transaction_un_seul_calcul_comme_hier(self):
        journal = []
        espionner_etudes(self, journal)
        self._abonne_temoin(journal)
        with self.captureOnCommitCallbacks(execute=True):
            v2 = reviser_devis(self.v1, user=self.user)
        self.assertEqual(journal, [('etudes', v2.pk, True, None),
                                   ('abonne', v2.pk)])

    def test_hors_transaction_un_seul_calcul_apres_les_abonnes(self):
        jobs = file_des_etudes(self)
        journal = []
        espionner_etudes(self, journal)
        self._abonne_temoin(journal)
        hors_transaction(self)
        with self.captureOnCommitCallbacks(execute=True):
            v2 = reviser_devis(self.v1, user=self.user)
        self.assertEqual(journal, [('abonne', v2.pk)])  # rien dans la requête
        self.assertEqual(jobs, [{'devis_id': v2.pk, 'forcer': True,
                                 'company_id': self.company.pk}])
        self.assertEqual(jouer(jobs), ['range'])
        self.assertEqual(journal, [('abonne', v2.pk),
                                   ('etudes', v2.pk, True, None)])

    def test_sans_calepinage_la_v2_porte_les_etudes_d_hier(self):
        """Mêmes études qu'une V2 révisée par le chemin d'hier (sous
        transaction, calcul dans le clonage), à l'octet. R6-N1 (suite) : sur
        des études RÉELLES (bloc horaire et dimensionnement calculés), plus
        sur deux études presque vides."""
        self._etudier_v1()
        jumelle = self._jumelle()
        with self.captureOnCommitCallbacks(execute=True):
            hier = reviser_devis(jumelle, user=self.user)
        hors_transaction(self)
        jobs = file_des_etudes(self)
        with self.captureOnCommitCallbacks(execute=True):
            v2 = reviser_devis(self.v1, user=self.user)
        self.assertEqual(jouer(jobs), ['range'])
        hier.refresh_from_db()
        v2.refresh_from_db()
        for cle in ('etude_horaire', 'dimensionnement'):
            self.assertIsNotNone((hier.etude_params or {}).get(cle), cle)
        self.assertEqual(v2.etude_params, hier.etude_params)

        def _lignes(devis):
            return list(devis.lignes.order_by('ordre', 'id').values_list(
                'designation', 'quantite', 'prix_unitaire', 'remise'))
        self.assertEqual(_lignes(v2), _lignes(hier))

    def test_modes_sans_calepinage(self):
        """R6-N1 (suite) — atelier, visite C&I : sans calepinage lié à la V1,
        le même journal que le chemin d'hier sous transaction. Prix négocié :
        AUCUN calcul par la révision (l'appelant calcule au prix négocié)."""
        from apps.ventes.domain import revision

        attendus = {
            revision.ETUDES_AVANT_ACCEPTATION: lambda v2: [('abonne', v2.pk)],
            revision.ETUDES_APRES_RECOMPOSITION: lambda v2: [
                ('etudes', v2.pk, True, None), ('abonne', v2.pk)],
            revision.ETUDES_PAR_L_APPELANT: lambda v2: [
                ('etudes', v2.pk, True, None), ('abonne', v2.pk)],
        }
        v1 = self.v1
        for mode, attendu in attendus.items():
            with self.subTest(mode=mode):
                journal = []
                espionner_etudes(self, journal)
                self._abonne_temoin(journal)
                with self.captureOnCommitCallbacks(execute=True):
                    v2 = reviser_devis(v1, user=self.user, etudes=mode)
                self.assertEqual(journal, attendu(v2))
            # La V2 envoyée devient la V1 du mode suivant (même chaîne).
            Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.ENVOYE)
            v1 = Devis.objects.get(pk=v2.pk)

    def test_avant_acceptation_meme_prix_memes_etudes_que_la_revision(self):
        """R6-N1 (suite) — le chemin du prix négocié (clonage sans calcul,
        puis UN calcul forcé de l'appelant) SANS changer le prix donne,
        à l'octet, les études réelles de la révision ordinaire."""
        from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
        from apps.ventes.domain.revision import ETUDES_AVANT_ACCEPTATION

        self._etudier_v1()
        jumelle = self._jumelle()
        with self.captureOnCommitCallbacks(execute=True):
            hier = reviser_devis(jumelle, user=self.user)
        with self.captureOnCommitCallbacks(execute=True):
            v2 = reviser_devis(self.v1, user=self.user,
                               etudes=ETUDES_AVANT_ACCEPTATION)
            rafraichir_etudes_du_devis(v2, force=True)
        hier.refresh_from_db()
        v2.refresh_from_db()
        self.assertIsNotNone((hier.etude_params or {}).get('etude_horaire'))
        self.assertEqual(v2.etude_params, hier.etude_params)

    def _v1_etudiee(self):
        """La V1 porte ses études réelles, comme un devis envoyé."""
        from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
        self._etudier_v1()
        rafraichir_etudes_du_devis(self.v1, force=True)
        self.v1.refresh_from_db()

    def _reviser_par_la_vue(self):
        hors_transaction(self)
        jobs = file_des_etudes(self)
        with self.captureOnCommitCallbacks(execute=True):
            v2 = reviser_devis(self.v1, user=self.user)
        return v2, jobs

    def test_etudes_de_la_v1_reprises_et_aucun_recalcul_si_a_jour(self):
        """Entrées inchangées : la V2 porte dès sa naissance les études de la
        V1, et le job n'en recalcule aucune (l'empreinte concorde)."""
        from unittest import mock

        from apps.ventes.domain.etudes_revision import recalcul_en_cours

        self._v1_etudiee()
        v2, jobs = self._reviser_par_la_vue()
        cles = ('etude_horaire', 'dimensionnement', 'profils_comparatifs')
        v2.refresh_from_db()
        for cle in cles:
            self.assertIsNotNone(v2.etude_params.get(cle), cle)
            self.assertEqual(v2.etude_params[cle], self.v1.etude_params[cle], cle)
        self.assertEqual([job['forcer'] for job in jobs], [False])
        self.assertTrue(recalcul_en_cours(v2.pk))
        avant, jeton = v2.etude_params, v2.updated_at
        with mock.patch('apps.ventes.domain.etudes.rafraichir_etude_horaire') as horaire, \
                mock.patch('apps.ventes.dimensionnement.recommander_taille') as tailles:
            self.assertEqual(jouer(jobs), ['range'])
        self.assertEqual((horaire.call_count, tailles.call_count), (0, 0))
        v2.refresh_from_db()
        self.assertEqual(v2.etude_params, avant)
        self.assertEqual(v2.updated_at, jeton)
        self.assertFalse(recalcul_en_cours(v2.pk))

    def test_etude_perimee_recalculee_par_le_job_sans_bouger_le_jeton(self):
        """Une facture corrigée depuis l'envoi : l'étude reprise est périmée,
        le job la recalcule ; l'écran ouvert sur la V2 garde son jeton et la
        V1 garde ses chiffres."""
        self._v1_etudiee()
        etudes_v1 = self.v1.etude_params
        type(self.v1.lead).objects.filter(pk=self.v1.lead_id).update(facture_hiver=2600)
        v2, jobs = self._reviser_par_la_vue()
        v2.refresh_from_db()
        jeton, reprise = v2.updated_at, v2.etude_params['etude_horaire']
        self.assertEqual(jouer(jobs), ['range'])
        v2.refresh_from_db()
        self.assertNotEqual(v2.etude_params['etude_horaire'], reprise)
        self.assertEqual(v2.updated_at, jeton)
        self.v1.refresh_from_db()
        self.assertEqual(self.v1.etude_params, etudes_v1)

    def test_saisie_du_vendeur_pendant_le_calcul_jamais_ecrasee(self):
        """Le vendeur enregistre pendant le premier calcul : rien n'est rangé
        par-dessus, le job repart du devis d'aujourd'hui."""
        from unittest import mock

        from apps.ventes.domain import etudes
        from apps.ventes.domain.etude_schema import ECRAN, ecrire

        self._v1_etudiee()
        v2, jobs = self._reviser_par_la_vue()
        reelle, passes = etudes.rafraichir_etudes_du_devis, []

        def _calcul(devis, **options):
            passes.append(devis.pk)
            if len(passes) == 1:
                ecrire(Devis.objects.get(pk=v2.pk), proprietaire=ECRAN,
                       scenario='Sans batterie')
            return reelle(devis, **options)
        with mock.patch.object(etudes, 'rafraichir_etudes_du_devis', side_effect=_calcul):
            self.assertEqual(jouer(jobs), ['range'])
        self.assertEqual(len(passes), 2)
        v2.refresh_from_db()
        self.assertEqual(v2.etude_params['scenario'], 'Sans batterie')
        self.assertIsNotNone(v2.etude_params.get('etude_horaire'))

    def test_v2_envoyee_avant_la_fin_du_job_termine_son_etude(self):
        """L'envoi ne fige pas l'étude périmée de la V1 : il termine le calcul,
        et le job n'écrit plus rien sur le devis envoyé."""
        from apps.ventes.domain.etudes_revision import terminer_avant_envoi

        self._v1_etudiee()
        type(self.v1.lead).objects.filter(pk=self.v1.lead_id).update(facture_hiver=2600)
        v2, jobs = self._reviser_par_la_vue()
        reprise = v2.etude_params['etude_horaire']
        envoyee = Devis.objects.get(pk=v2.pk)
        terminer_avant_envoi(envoyee)
        self.assertNotEqual(envoyee.etude_params['etude_horaire'], reprise)
        Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.ENVOYE)
        figee = Devis.objects.get(pk=v2.pk).etude_params
        self.assertEqual(jouer(jobs), ['sans_objet'])
        self.assertEqual(Devis.objects.get(pk=v2.pk).etude_params, figee)

    def _v2_perimee(self, facture=2600):
        """V2 devant une V1 étudiée, facture du lead changée depuis : le bloc
        repris est périmé. Rend ``(v2 relue, jobs)`` ; le cache est vidé (le
        marqueur perdu ne doit rien changer)."""
        from django.core.cache import cache

        from apps.stock.models import Produit
        onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau 8kW Huawei', sku='OND8',
            prix_vente=Decimal('14000'), prix_achat=Decimal('9000'), quantite_stock=5)
        LigneDevis.objects.create(
            devis=self.v1, produit=onduleur, designation=onduleur.nom,
            quantite=1, prix_unitaire=Decimal('14000'), remise=0)
        self._v1_etudiee()
        type(self.v1.lead).objects.filter(pk=self.v1.lead_id).update(facture_hiver=facture)
        v2, jobs = self._reviser_par_la_vue()
        cache.clear()
        return Devis.objects.get(pk=v2.pk), jobs

    def _economie(self, devis):
        bloc = (Devis.objects.get(pk=devis.pk).etude_params or {}).get('etude_horaire')
        return bloc and bloc['annuel']['economie_sans_mad']

    def _panne(self):
        from unittest import mock
        return mock.patch('apps.ventes.conception.etudes_lignes.blocs_horaires_des_lignes',
                          side_effect=RuntimeError('panne'))

    def _envoyer(self, devis):
        from apps.ventes.services import mark_devis_sent
        mark_devis_sent(devis=devis, user=self.user)

    def _api_et_rendus(self):
        """Le client HTTP du vendeur et le journal des économies que chaque
        rendu de document lit en base."""
        from unittest import mock

        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        rendus = []

        def _rendre(devis_id, opts=None, persist=True, **options):
            rendus.append(self._economie(Devis(pk=devis_id)))
            return 'cle.pdf'
        for cible, remplacant in (
                ('apps.ventes.quote_engine.generate_premium_devis_pdf', _rendre),
                ('apps.ventes.utils.pdf.download_pdf', lambda cle: b'%PDF')):
            patch = mock.patch(cible, side_effect=remplacant)
            patch.start()
            self.addCleanup(patch.stop)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        return api, rendus

    def test_d1_documents_du_brouillon_et_devis_envoye_disent_le_meme_chiffre(self):
        """PDF partagé, ``/proposal`` et PDF généré AVANT le job : l'étude
        d'aujourd'hui, celle que l'envoi fige ; le jeton d'édition ne bouge pas."""
        from apps.ventes.tasks import task_generate_devis_pdf
        v2, _jobs = self._v2_perimee()
        v1 = self._economie(self.v1)
        self.assertEqual(self._economie(v2), v1)
        api, rendus = self._api_et_rendus()
        url, perime = f'/api/django/ventes/devis/{v2.pk}/', v2.etude_params
        for rendre in (lambda: api.get(url + 'pdf-partage/'), lambda: api.get(url + 'proposal/'),
                       lambda: task_generate_devis_pdf(v2.pk, {'pdf_mode': 'onepage'})):
            Devis.objects.filter(pk=v2.pk).update(etude_params=perime)
            rendre()
        self.assertEqual(len(rendus), 3)
        self.assertEqual(len(set(rendus)), 1, rendus)
        self.assertNotEqual(rendus[0], v1)
        self.assertEqual(Devis.objects.get(pk=v2.pk).updated_at, v2.updated_at)
        self._envoyer(Devis.objects.get(pk=v2.pk))
        self.assertEqual(self._economie(v2), rendus[0])
        self.assertEqual(self._economie(self.v1), v1)

    def test_d1_apercu_interne_de_la_page_publique_recalcule(self):
        from apps.ventes.models import ShareLink
        from apps.ventes.public.noyau import _resolve_share_link_by_token
        v2, _jobs = self._v2_perimee()
        v1, lien = self._economie(v2), ShareLink.for_devis(v2)
        if not lien.token_interne:
            ShareLink.objects.filter(pk=lien.pk).update(token_interne='apercu-interne')
            lien.refresh_from_db()
        servi, via_interne = _resolve_share_link_by_token(lien.token_interne)
        self.assertTrue(via_interne)
        lu = servi.devis.etude_params['etude_horaire']['annuel']['economie_sans_mad']
        self.assertNotEqual(lu, v1)
        self.assertEqual(lu, self._economie(v2))

    def test_d2_job_en_echec_et_marqueur_perdu_l_envoi_recalcule(self):
        from unittest import mock

        from django.core.cache import cache

        from apps.ventes.domain import etudes
        v2, jobs = self._v2_perimee()
        v1 = self._economie(v2)
        with mock.patch.object(etudes, 'rafraichir_etudes_du_devis',
                               side_effect=RuntimeError('panne')):
            self.assertEqual(jouer(jobs), ['echec'])
        cache.clear()
        self._envoyer(Devis.objects.get(pk=v2.pk))
        self.assertIsNotNone(self._economie(v2))
        self.assertNotEqual(self._economie(v2), v1)

    def test_d3_moteur_en_echec_le_bloc_de_la_v1_ne_part_jamais(self):
        """À l'envoi comme au rendu : bloc retiré (repli « factures »), dit dans
        l'historique."""
        from apps.ventes.domain.etudes_revision import NOTE_RETIREE
        v2, jobs = self._v2_perimee()
        api, rendus = self._api_et_rendus()
        perime = v2.etude_params
        with self._panne():
            self.assertEqual(jouer(jobs), ['echec'])
            api.get(f'/api/django/ventes/devis/{v2.pk}/pdf-partage/')
            self.assertEqual(rendus, [None])
            Devis.objects.filter(pk=v2.pk).update(etude_params=perime)
            self._envoyer(Devis.objects.get(pk=v2.pk))
        envoye = Devis.objects.get(pk=v2.pk)
        self.assertEqual(envoye.statut, Devis.Statut.ENVOYE)
        self.assertNotIn('etude_horaire', envoye.etude_params)
        self.assertEqual(envoye.activites.filter(body=NOTE_RETIREE).count(), 2)

    def test_etude_devenue_incalculable_dite_dans_l_historique(self):
        from unittest import mock

        from apps.ventes.domain.etudes_revision import NOTE_INCALCULABLE
        v2, jobs = self._v2_perimee()
        with mock.patch('apps.ventes.etude_horaire.etude_horaire_pour_devis', return_value=None):
            self.assertEqual(jouer(jobs), ['range'])
        self.assertIsNone(self._economie(v2))
        self.assertTrue(v2.activites.filter(body=NOTE_INCALCULABLE).exists())

    def test_bandeau_etude_de_la_version_precedente_lu_par_empreinte(self):
        from apps.ventes.domain.etudes_revision import PHRASE_RECALCUL
        v2, jobs = self._v2_perimee()
        api, _rendus = self._api_et_rendus()
        url = f'/api/django/ventes/devis/{v2.pk}/'
        self.assertEqual(api.get(url).data['etude_en_recalcul'], PHRASE_RECALCUL)
        self.assertEqual(jouer(jobs), ['range'])
        self.assertEqual(api.get(url).data['etude_en_recalcul'], '')
        # Une facture changée ENSUITE : les chiffres sont ceux de la V2.
        type(self.v1.lead).objects.filter(pk=self.v1.lead_id).update(facture_hiver=3000)
        self.assertEqual(api.get(url).data['etude_en_recalcul'], '')

    def test_reponse_201_de_reviser_porte_les_etudes(self):
        """R6-N1 (suite), lot 69 — la vue « Réviser » (autocommit : son
        ``on_commit`` part tout de suite, rejoué ici) répond sans calculer : le
        corps 201 porte les études reprises de la V1 et ``recalcul_en_cours``."""
        from unittest import mock

        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        self._v1_etudiee()
        hors_transaction(self)
        jobs, journal = file_des_etudes(self), []
        espionner_etudes(self, journal)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        with mock.patch('django.db.transaction.on_commit',
                        side_effect=lambda rappel, *a, **k: rappel()):
            reponse = api.post(
                f'/api/django/ventes/devis/{self.v1.pk}/reviser/')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertNotEqual(reponse.data['id'], self.v1.pk)
        self.assertEqual((journal, len(jobs)), ([], 1))
        self.assertIs(reponse.data['recalcul_en_cours'], True)
        for cle in ('etude_horaire', 'dimensionnement'):
            self.assertIsNotNone(
                (reponse.data.get('etude_params') or {}).get(cle), cle)

    def test_etudes_en_echec_journalisees_revision_actee(self):
        from unittest import mock

        from apps.ventes.domain import etudes
        from apps.ventes.domain.etudes_revision import (
            NOTE_ECHEC, recalcul_en_cours)

        v2, jobs = self._reviser_par_la_vue()
        with mock.patch.object(etudes, 'rafraichir_etudes_du_devis',
                               side_effect=RuntimeError('PVGIS en panne')), \
                self.assertLogs('apps.ventes.services', 'ERROR') as sortie:
            self.assertEqual(jouer(jobs), ['echec'])
        self.assertTrue(any('R6-N1' in ligne for ligne in sortie.output),
                        sortie.output)
        # Dit dans l'historique de la V2 ; un envoi refera le calcul.
        self.assertTrue(v2.activites.filter(body=NOTE_ECHEC).exists())
        self.assertTrue(recalcul_en_cours(v2.pk))
        self.v1.refresh_from_db()
        self.assertFalse(self.v1.is_active)
        self.assertEqual(self.v1.superseded_by_id, v2.pk)
        self.assertEqual(self.v1.statut, Devis.Statut.ENVOYE)

    def _requetes(self, lire, *, sans=None):
        """Nombre de requêtes de ``lire`` ; ``sans`` : le contrôle de fraîcheur
        neutralisé (la lecture telle qu'elle était avant lui)."""
        from contextlib import nullcontext
        from unittest import mock

        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        neutre = mock.patch('apps.ventes.domain.etudes_revision.' + sans,
                            return_value='') if sans else nullcontext()
        with neutre, CaptureQueriesContext(connection) as lues:
            self.assertEqual(lire().status_code, 200)
        return len(lues)

    def test_budget_d_une_lecture_de_revision_a_jour(self):
        """Lot 69 — sur une V2 À JOUR, le contrôle de fraîcheur lit ses entrées
        une seule fois (il ajoutait plus de 30 requêtes par lecture) : les
        lignes, le calepinage, sa variante et le devis. Rien sur la V1 envoyée."""
        v2, jobs = self._v2_perimee()
        self.assertEqual(jouer(jobs), ['range'])
        api, _rendus = self._api_et_rendus()
        url = '/api/django/ventes/devis/%s/'

        def _surcout(pk, suite, controle):
            def lire():
                return api.get(url % pk + suite)
            lire()  # les réglages gardés par le processus sont lus ici
            return self._requetes(lire) - self._requetes(lire, sans=controle)
        self.assertEqual(_surcout(self.v1.pk, '', 'phrase_recalcul'), 0)
        self.assertLessEqual(_surcout(v2.pk, '', 'phrase_recalcul'), 5)
        self.assertLessEqual(_surcout(v2.pk, 'proposal/', 'assurer_etudes_a_jour'), 6)
        self.assertLessEqual(_surcout(v2.pk, 'pdf-partage/', 'assurer_etudes_a_jour'), 6)
        v1_lue = self._requetes(lambda: api.get(url % self.v1.pk))
        self.assertLessEqual(self._requetes(lambda: api.get(url % v2.pk)) - v1_lue, 10)

    def test_conception_servie_lue_une_fois_par_controle(self):
        """Lot 69 — l'ombrage et la pose servis par le calepinage (une vingtaine
        de requêtes chacun sur un devis relié) : une lecture pour tous les blocs."""
        from unittest import mock

        from apps.ventes.domain.etudes_revision import etudes_perimees
        v2, jobs = self._v2_perimee()
        self.assertEqual(jouer(jobs), ['range'])
        v2 = Devis.objects.get(pk=v2.pk)
        with mock.patch('apps.calepinage.selectors.ombrage_servi', return_value=None) as ombrage, \
                mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                           return_value=None) as pose:
            self.assertEqual(etudes_perimees(v2), [])
            self.assertEqual((ombrage.call_count, pose.call_count), (1, 1))
            # Rien ne survit au contrôle : le suivant relit le calepinage.
            etudes_perimees(v2)
            self.assertEqual((ombrage.call_count, pose.call_count), (2, 2))


class _RendusSansRecalcul:
    """Lot 69 — une V2 dont le calcul vient de passer est À JOUR : ses rendus
    ne le relancent pas, que l'étude existe ou qu'elle soit impossible."""

    _reviser_par_la_vue = EtudesDeLaRevision._reviser_par_la_vue
    _api_et_rendus = EtudesDeLaRevision._api_et_rendus
    _economie = EtudesDeLaRevision._economie

    def _v2_calculee(self, v1):
        """La V2 relue, son job passé ; ``self.calculs`` : ceux d'APRÈS lui."""
        Devis.objects.filter(pk=v1.pk).update(statut=Devis.Statut.ENVOYE)
        self.v1 = Devis.objects.get(pk=v1.pk)
        v2, jobs = self._reviser_par_la_vue()
        self.assertEqual(jouer(jobs), ['range'])
        self.calculs = []
        espionner_etudes(self, self.calculs)
        self.rendeur, _rendus = self._api_et_rendus()
        return Devis.objects.get(pk=v2.pk)

    def _trois_rendus(self, v2):
        """Le nombre de calculs lancés par trois ``/proposal/`` ; l'étude
        rangée n'y bouge pas quand il est nul."""
        self.calculs.clear()
        avant = Devis.objects.get(pk=v2.pk).etude_params
        for _ in range(3):
            reponse = self.rendeur.get(f'/api/django/ventes/devis/{v2.pk}/proposal/')
            self.assertEqual(reponse.status_code, 200)
        if not self.calculs:
            self.assertEqual(Devis.objects.get(pk=v2.pk).etude_params, avant)
        return len(self.calculs)


class RendusAgricoles(_RendusSansRecalcul, agricole._Base):

    def test_trois_rendus_d_une_v2_agricole_a_jour_zero_recalcul(self):
        v1 = self.devis(etude=dict(agricole.ENTREES))
        agricole.rafraichir_etudes_du_devis(v1, force=True)
        v2 = self._v2_calculee(v1)
        self.assertEqual(v2.etude_params['pompe_kw'], 5.5)
        self.assertEqual(self._trois_rendus(v2), 0)

    def test_job_jamais_passe_le_premier_rendu_calcule_seul(self):
        """Le marqueur et le job perdus : l'étude pompage manque, le premier
        rendu la calcule, les suivants la relisent."""
        from apps.ventes.domain.etudes import etude_params_pour_copie
        v2 = self._v2_calculee(self.devis(etude=dict(agricole.ENTREES)))
        Devis.objects.filter(pk=v2.pk).update(etude_params=etude_params_pour_copie(
            v2.etude_params))
        self.assertEqual(self._trois_rendus(v2), 1)
        self.assertEqual(Devis.objects.get(pk=v2.pk).etude_params['pompe_kw'], 5.5)


class RendusIndustriels(_RendusSansRecalcul, industriel._Base):

    def test_trois_rendus_d_une_v2_a_jour_zero_recalcul(self):
        v2 = self._v2_calculee(self._devis())
        self.assertIsNotNone(v2.etude_params.get('etude_ci'))
        self.assertEqual(self._trois_rendus(v2), 0)

    def test_etude_impossible_non_relancee_par_les_rendus(self):
        """PVGIS muet : aucun rendu ne le rappelle ; une saisie sur le devis ou
        sur la fiche du lead, et l'envoi, refont le calcul."""
        from apps.crm.models import Lead
        from apps.ventes.domain.etudes_revision import terminer_avant_envoi
        lead = Lead.objects.create(company=self.co, nom='Usine CIQ119')
        v1 = self._devis()
        Devis.objects.filter(pk=v1.pk).update(lead=lead)
        self.production.side_effect, self.production.return_value = None, None
        v2 = self._v2_calculee(v1)
        self.assertIsNone(v2.etude_params.get('etude_ci'))
        self.assertEqual(self._trois_rendus(v2), 0)
        lead.save()
        self.assertEqual(self._trois_rendus(v2), 1)
        Devis.objects.get(pk=v2.pk).save()
        self.assertEqual(self._trois_rendus(v2), 1)
        # PVGIS répond de nouveau : l'envoi ne tient aucun compte de l'essai raté.
        self.production.side_effect = industriel._production_casablanca
        self.calculs.clear()
        envoyee = Devis.objects.get(pk=v2.pk)
        terminer_avant_envoi(envoyee)
        self.assertEqual(len(self.calculs), 1)
        self.assertIsNotNone(envoyee.etude_params.get('etude_ci'))
