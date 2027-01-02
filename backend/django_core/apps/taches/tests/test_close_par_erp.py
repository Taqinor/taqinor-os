"""TT-74 (D-PP-29) — une tâche née d'une suggestion de l'ERP se ferme quand sa fiche avance seule
(reference/regles.md §9 « Close par l'ERP »).

Les événements de devis et de chantier sont émis sur le vrai bus ; chaque test relit les lignes STOCKÉES."""
import datetime
from types import SimpleNamespace

from django.contrib.contenttypes.models import ContentType
from django.utils import timezone

from apps.taches import receivers
from apps.taches.choix import RaisonClotureErp, Source, StatutSuggestion, StatutTache
from apps.taches.models.erp import SuggestionTache
from apps.taches.models.gestes import GesteAnnulable
from apps.taches.models.rythme import ReglagesRythme
from apps.taches.models.taches import Tache
from apps.taches.services.erp import accepter_suggestion
from apps.taches.services.gestes import annuler_geste
from apps.taches.services.purge import purger
from apps.taches.services.taches import rouvrir_tache
from apps.taches.tests import fabriques
from apps.taches.tests.test_suggestions import _Base, _Rattache
from core.events import chantier_annule, chantier_receptionne, devis_acceptation_annulee, devis_expired, devis_refused


class _Avec(_Base):
    def _ajoutee(self, compte=None):
        """La suggestion du compte, ajoutée : sa tâche."""
        compte = compte or self.commercial
        suggestion = self._de(compte).get(statut=StatutSuggestion.PROPOSEE)
        pk, _geste = accepter_suggestion(compte, suggestion.pk)
        return Tache.objects.get(pk=pk)

    def _refuser(self, devis=None):
        devis_refused.send(sender=self.Devis, devis=devis or self.devis, user=self.commercial, motif_refus='prix')

    def _annuler_chantier(self, **champs):
        installation = SimpleNamespace(**{'pk': 4242, 'company_id': self.a.pk, 'lead_id': self.lead.pk,
                                          'devis_id': self.devis.pk, **champs})
        receivers.suggerer_sur_chantier_annule(sender=None, installation=installation)
        receivers.fermer_sur_chantier_annule(sender=None, installation=installation)

    def _visite(self):
        ReglagesRythme.objects.filter(proprietaire=self.commercial).update(
            familles_suggestions=['visite_validee', 'devis_accepte'])
        receivers.suggerer_sur_visite_validee(
            sender=None, visite=SimpleNamespace(pk=88, company_id=self.a.pk), lead_id=self.lead.pk)
        return self._ajoutee()

    def assertClose(self, tache, raison):
        tache.refresh_from_db()
        self.assertEqual((tache.statut, tache.clos_par_erp, tache.annule_le is not None),
                         (StatutTache.ANNULE, raison, True))

    def assertOuverte(self, tache):
        tache.refresh_from_db()
        self.assertEqual((tache.statut, tache.clos_par_erp), (StatutTache.A_FAIRE, ''))


class CloseParLErpTests(_Avec):
    def test_devis_refuse_ferme_la_tache_nee_de_ce_devis_et_annuler_la_rend(self):
        self._accepter()
        tache = self._ajoutee()
        self._refuser()
        self.assertClose(tache, RaisonClotureErp.DEVIS_REFUSE)
        geste = GesteAnnulable.objects.filter(proprietaire=self.commercial).latest('pk')
        self.assertEqual(geste.message, "Close par l'ERP : devis refusé")
        annuler_geste(self.commercial, geste.pk)
        self.assertOuverte(tache)

    def test_devis_expire(self):
        self._accepter()
        tache = self._ajoutee()
        devis_expired.send(sender=self.Devis, devis=self.devis, ancien_statut='envoye')
        self.assertClose(tache, RaisonClotureErp.DEVIS_EXPIRE)

    def test_devis_accepte_ferme_preparer_le_devis(self):
        tache = self._visite()
        self._accepter(self._devis('DEV-TT74-0002', lead=self.lead))
        self.assertClose(tache, RaisonClotureErp.DEVIS_ACCEPTE)
        # la suggestion née de CETTE acceptation reste proposée
        self.assertEqual(self._de(self.commercial).get(famille='devis_accepte').statut, StatutSuggestion.PROPOSEE)

    def test_un_devis_plus_ancien_que_la_visite_ne_ferme_pas_preparer_le_devis(self):
        tache = self._visite()
        self.Devis.objects.filter(pk=self.devis.pk).update(
            date_creation=timezone.now() - datetime.timedelta(days=30))
        self.devis.refresh_from_db()
        devis_expired.send(sender=self.Devis, devis=self.devis, ancien_statut='envoye')
        self.assertOuverte(tache)

    def test_chantier_annule_ferme_preparer_le_chantier_et_l_avis_pas_la_question_qu_il_pose(self):
        self._accepter()
        preparer = self._ajoutee()
        receivers.suggerer_sur_chantier_receptionne(
            sender=None, installation=SimpleNamespace(pk=4242, company_id=self.a.pk, lead_id=self.lead.pk))
        avis = self._ajoutee()
        self._annuler_chantier()
        self.assertClose(preparer, RaisonClotureErp.CHANTIER_ANNULE)
        self.assertClose(avis, RaisonClotureErp.CHANTIER_ANNULE)
        comprendre = self._ajoutee()
        self._annuler_chantier()  # le même événement rejoué
        self.assertOuverte(comprendre)

    def _annuler_acceptation(self):
        devis_acceptation_annulee.send(sender=self.Devis, devis=self.devis, user=self.commercial,
                                       option_acceptee='', date_acceptation=None, motif='test')

    def _receptionner(self, **champs):
        chantier = SimpleNamespace(**{'pk': 4242, 'company_id': self.a.pk, 'lead_id': self.lead.pk,
                                      'devis_id': self.devis.pk, **champs})
        receivers.suggerer_sur_chantier_receptionne(sender=None, installation=chantier)
        receivers.fermer_sur_chantier_receptionne(sender=None, installation=chantier)

    def test_acceptation_annulee_ferme_preparer_le_chantier_avec_sa_raison_rien_n_est_efface(self):
        self._accepter()
        tache = self._ajoutee()
        self._annuler_acceptation()
        self.assertClose(tache, RaisonClotureErp.ACCEPTATION_ANNULEE)
        geste = GesteAnnulable.objects.filter(proprietaire=self.commercial).latest('pk')
        self.assertEqual(geste.message, "Close par l'ERP : acceptation du devis annulée")
        annuler_geste(self.commercial, geste.pk)
        self.assertOuverte(tache)

    def test_devis_accepte_de_nouveau_rouvre_la_meme_tache_jamais_une_seconde(self):
        """Annulé, accepté, annulé de nouveau : une seule tâche, toujours suivie par l'ERP."""
        self._accepter()
        tache = self._ajoutee()
        self._annuler_acceptation()
        self._accepter()
        self.assertOuverte(tache)
        geste = GesteAnnulable.objects.filter(proprietaire=self.commercial).latest('pk')
        self.assertEqual(geste.message, "Rouverte par l'ERP : devis accepté de nouveau")
        self.assertEqual(self._de(self.commercial).get().statut, StatutSuggestion.ACCEPTEE)
        self._annuler_acceptation()
        self.assertClose(tache, RaisonClotureErp.ACCEPTATION_ANNULEE)
        self.assertEqual(Tache.objects.filter(proprietaire=self.commercial).count(), 1)

    def test_devis_accepte_de_nouveau_laisse_la_tache_faite_abandonnee_ou_supprimee(self):
        self._accepter()
        tache = self._ajoutee()
        for champs in ({'statut': StatutTache.FAIT, 'fait_le': timezone.now()},
                       {'statut': StatutTache.ANNULE, 'annule_le': timezone.now(), 'fait_le': None},
                       {'is_deleted': True, 'clos_par_erp': RaisonClotureErp.ACCEPTATION_ANNULEE}):
            with self.subTest(champs=list(champs)):
                Tache.all_objects.filter(pk=tache.pk).update(**champs)
                avant = Tache.all_objects.filter(pk=tache.pk).values('statut', 'is_deleted', 'clos_par_erp').get()
                self._annuler_acceptation()
                self._accepter()
                self.assertEqual(
                    Tache.all_objects.filter(pk=tache.pk).values('statut', 'is_deleted', 'clos_par_erp').get(), avant)
                self.assertEqual(self._de(self.commercial).get().statut, StatutSuggestion.ACCEPTEE)

    def test_une_suggestion_pas_encore_ajoutee_est_retiree_par_la_meme_avancee(self):
        for avance in (self._receptionner, self._annuler_chantier, self._refuser):
            with self.subTest(avance=avance.__name__):
                SuggestionTache.objects.all().delete()
                self._accepter()
                avance()
                self.assertEqual(self._de(self.commercial).get(famille='devis_accepte').statut,
                                 StatutSuggestion.RETIREE)

    def test_chantier_receptionne_ferme_preparer_le_chantier_et_laisse_l_avis(self):
        self._accepter()
        tache = self._ajoutee()
        self._receptionner()
        self.assertClose(tache, RaisonClotureErp.CHANTIER_RECEPTIONNE)
        avis = self._ajoutee()
        self.assertIn('avis', avis.titre)
        self._receptionner()  # le même événement rejoué
        self.assertOuverte(avis)

    def test_chantier_receptionne_sans_devis_ou_d_une_autre_societe_ne_ferme_rien(self):
        self._accepter()
        tache = self._ajoutee()
        self._receptionner(devis_id=None)
        self._receptionner(company_id=self.b.pk)
        self.assertOuverte(tache)

    def test_les_abonnes_ecoutent_bien_le_bus(self):
        for signal, nom in ((devis_acceptation_annulee, 'taches.fermer_sur_acceptation_annulee'),
                            (chantier_receptionne, 'taches.fermer_sur_chantier_receptionne')):
            self.assertIn(nom, [cle[0] for cle, *_ in signal.receivers])

    def test_une_tache_ecrite_a_la_main_ne_bouge_pas(self):
        main = fabriques.tache(self.commercial, titre='Rappeler Karim')
        Tache.objects.filter(pk=main.pk).update(
            content_type=ContentType.objects.get_by_natural_key('ventes', 'devis'), object_id=self.devis.pk)
        self._refuser()
        self.assertOuverte(main)

    def test_une_tache_deja_faite_ou_d_un_autre_devis_ne_bouge_pas(self):
        self._accepter()
        faite = self._ajoutee()
        autre_devis = self._devis('DEV-TT74-0003', lead=self.lead)
        self._accepter(autre_devis)
        autre = self._ajoutee()
        Tache.objects.filter(pk=faite.pk).update(statut=StatutTache.FAIT, fait_le=timezone.now())
        self._refuser()
        faite.refresh_from_db()
        self.assertEqual((faite.statut, faite.clos_par_erp), (StatutTache.FAIT, ''))
        self.assertOuverte(autre)

    def test_rouvrir_efface_la_raison(self):
        self._accepter()
        tache = self._ajoutee()
        self._refuser()
        rouvrir_tache(self.commercial, tache.pk)
        self.assertOuverte(tache)

    def test_une_suggestion_ajoutee_survit_a_la_purge_tant_que_sa_tache_est_ouverte(self):
        """La purge des 30 jours ne doit pas couper le lien entre la tâche et son événement."""
        self._accepter()
        tache = self._ajoutee()
        vieux = timezone.now() - datetime.timedelta(days=60)
        SuggestionTache.objects.update(created_at=vieux)
        purger(self.a.pk, timezone.localdate())
        self._refuser()
        self.assertClose(tache, RaisonClotureErp.DEVIS_REFUSE)
        purger(self.a.pk, timezone.localdate())
        self.assertFalse(SuggestionTache.objects.exists())

    def test_la_base_pose_un_defaut(self):
        self.assertEqual(Tache._meta.get_field('clos_par_erp').db_default, '')

    def test_abonnes_sur_le_bus(self):
        for signal, uid in ((devis_refused, 'taches.fermer_sur_devis_refuse'),
                            (devis_expired, 'taches.fermer_sur_devis_expire'),
                            (chantier_annule, 'taches.fermer_sur_chantier_annule')):
            with self.subTest(uid=uid):
                self.assertIn(uid, {entree[0][0] for entree in signal.receivers})


class CompteRattacheTests(_Rattache, _Avec):
    def test_sa_tache_se_ferme_aussi(self):
        compte = self._rattache()
        tache = Tache.objects.create(company=self.a, proprietaire=compte, titre='x', source=Source.SUGGESTION)
        self._accepter()
        SuggestionTache.objects.filter(proprietaire=compte).update(statut=StatutSuggestion.ACCEPTEE, tache=tache)
        self._refuser()
        self.assertClose(tache, RaisonClotureErp.DEVIS_REFUSE)
