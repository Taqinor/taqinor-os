"""F25 — un abonnement de rapport suit les droits de qui le REÇOIT.

Même règle que les rapports sauvegardés (``tests_f25_droits_destinataire``),
sur la chaîne ``RapportAbonnement``.
"""
from datetime import timedelta
from unittest import mock

from django.core import mail
from django.utils import timezone

from apps.notifications.models import Notification
from apps.reporting import rapport_abonnements as ab
from apps.reporting import scheduled_reports as sr
from apps.reporting.models import RapportAbonnement, RapportDefinition
from apps.reporting.tests_f25_droits_destinataire import (
    COMMERCIAL, LOCMEM, MAINTENANT, DroitsDestinataireBase,
)


@LOCMEM
class AbonnementDroitsTests(DroitsDestinataireBase):
    def _abonner(self, destinataires, owner=None, **kw):
        definition = RapportDefinition.objects.create(**{
            'company': self.company, 'owner': owner or self.patron,
            'titre': 'Prospects', 'dataset': 'crm_leads',
            'spec': {'select': ['nom', 'montant_estime']}, **kw})
        abonnement = RapportAbonnement.objects.create(
            company=self.company, rapport_def=definition, cron='0 6 * * *',
            destinataires=destinataires)
        mail.outbox.clear()
        self.statut = ab.executer_abonnement(abonnement, MAINTENANT)
        abonnement.refresh_from_db()
        return abonnement.dernier_detail

    def test_chaque_destinataire_recoit_sa_part(self):
        detail = self._abonner({
            'users': [self.patron.pk, self.amina.pk],
            'emails': ['compta@cabinet.ma']})
        self.assertEqual(self.statut, RapportAbonnement.Statut.OK)
        self.assertEqual(detail['destinataires'], 2)
        self.assertEqual(detail['non_envoyes'],
                         f'compta@cabinet.ma : {sr.MOTIF_INCONNUE}')
        avis = Notification.objects.get(recipient=self.patron)  # D16
        self.assertIn('Prospects', avis.title)
        self.assertIn(sr.MOTIF_INCONNUE, avis.body)
        self.assertIn('Prospect Badr', self._recu('patron@f25.ma'))
        self.assertIsNone(self._recu('compta@cabinet.ma'))
        recu = self._recu('amina@f25.ma')
        self.assertIn('Prospect Amina', recu)
        self.assertNotIn('Badr', recu)
        self.assertNotIn('77777', recu)
        self.assertEqual([len(m.to) for m in mail.outbox], [1, 1])

    def test_ecartes_nommes_avec_leur_motif(self):
        sans_droit = self._compte('stock', ['stock_voir', 'stock_modifier'])
        parti = self._compte('parti', COMMERCIAL, is_active=False)
        detail = self._abonner(
            {'users': [sans_droit.pk, parti.pk, self.amina.pk]})
        self.assertEqual(self.statut, RapportAbonnement.Statut.OK)
        self.assertEqual([m.to for m in mail.outbox], [['amina@f25.ma']])
        self.assertEqual(detail['destinataires'], 1)
        self.assertIn(f'stock@f25.ma : {sr.MOTIF_SANS_DROIT}', detail['detail'])
        self.assertIn(f'parti@f25.ma : {sr.MOTIF_DESACTIVE}', detail['detail'])

    def test_personne_ne_recoit_statut_erreur(self):
        detail = self._abonner({'users': [self.badr.pk]}, owner=self.amina)
        self.assertEqual(self.statut, RapportAbonnement.Statut.ERREUR)
        self.assertEqual(mail.outbox, [])
        self.assertIn(sr.MOTIF_PORTEES, detail['detail'])

    def test_jamais_plus_que_le_proprietaire(self):
        self._abonner({'users': [self.patron.pk]}, owner=self.amina)
        recu = self._recu('patron@f25.ma')
        self.assertIn('Prospect Amina', recu)
        self.assertNotIn('Badr', recu)

    def test_compte_d_une_autre_societe_a_la_meme_adresse(self):
        self._compte('ext', ['stock_voir'], company=self.autre,
                     email='compta@cabinet.ma', is_active=False)
        detail = self._abonner({'emails': ['compta@cabinet.ma']})
        self.assertEqual(self.statut, RapportAbonnement.Statut.ERREUR)
        self.assertEqual(mail.outbox, [])
        self.assertIn(sr.MOTIF_INCONNUE, detail['detail'])

    def test_envoi_interrompu_repris_sans_doublon(self):
        vrai = ab._envoyer

        def _arrete(*args, **kw):
            if mail.outbox:
                raise KeyboardInterrupt
            return vrai(*args, **kw)
        with self.assertRaises(KeyboardInterrupt), \
                mock.patch.object(ab, '_envoyer', _arrete):
            self._abonner({'users': [self.patron.pk, self.amina.pk]})
        premier = [m.to for m in mail.outbox]
        mail.outbox.clear()
        abonnement = RapportAbonnement.objects.get()
        self.assertEqual(ab.executer_abonnement(abonnement, MAINTENANT),
                         RapportAbonnement.Statut.OK)
        suite = [m.to for m in mail.outbox]
        self.assertEqual(sorted(premier + suite),
                         [['amina@f25.ma'], ['patron@f25.ma']])
        self.assertEqual(abonnement.dernier_detail['destinataires'], 2)
        self.assertNotIn('en_cours', abonnement.dernier_detail)

    def test_envoi_interrompu_repris_a_l_heure_suivante(self):
        with self.assertRaises(KeyboardInterrupt), \
                mock.patch.object(ab, '_envoyer', side_effect=KeyboardInterrupt):
            self._abonner({'users': [self.patron.pk]})
        plus_tard = MAINTENANT + timedelta(hours=1)
        abonnement = RapportAbonnement.objects.get()
        self.assertFalse(ab.est_du(abonnement, plus_tard))  # encore en train ?
        RapportAbonnement.objects.update(
            updated_at=timezone.now() - timedelta(minutes=50))
        abonnement.refresh_from_db()
        self.assertTrue(ab.est_du(abonnement, plus_tard))
        ab.executer_abonnement(abonnement, plus_tard)
        self.assertEqual([m.to for m in mail.outbox], [['patron@f25.ma']])
        self.assertFalse(ab.est_du(abonnement, plus_tard))

    def test_proprietaire_desactive_rien_ne_part(self):
        self.amina.is_active = False
        self.amina.save(update_fields=['is_active'])
        detail = self._abonner({'emails': ['compta@cabinet.ma']}, owner=self.amina)
        self.assertEqual(self.statut, RapportAbonnement.Statut.ERREUR)
        self.assertEqual(mail.outbox, [])
        self.assertEqual(detail['detail'], sr.CAUSE_PROPRIETAIRE_INACTIF)
