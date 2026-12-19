"""ACAL2060 (liste seulement) — la commande à blanc ``acal_dryrun_coupures_signature``.

Nouveau fichier car : aucun module de test n'existe pour cette commande (neuve,
ACAL2060, partie liste). Le classement est celui du moteur
(``regles_calcul._signe_electroniquement_avant_retrait``). Mutants : classer
avec ``<=`` au lieu de ``<`` ⇒ la signature posée à l'instant exact de
``RETRAIT_COUPURES_LE`` passe « avant » ⇒ rouge ; lister un non signé ⇒ rouge ;
laisser la commande écrire ⇒ l'instantané bouge.
"""
from datetime import timedelta
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.test import TestCase

from apps.ventes.domain.regles_calcul import RETRAIT_COUPURES_LE
from apps.ventes.models import Devis, DevisSignature
from apps.ventes.selectors_deploiement import oublier_instant_retrait_coupures
from apps.ventes.tests.test_l_niv_niveau import make_client, make_company, make_devis, make_user

SIGNATAIRE = 'SignataireACAL2060'


class AcalDryrunCoupuresSignatureTests(TestCase):
    def setUp(self):
        oublier_instant_retrait_coupures()
        self.addCleanup(oublier_instant_retrait_coupures)
        self.co, self.autre = make_company('acal2060'), make_company('acal2060x')
        user, client = make_user(self.co), make_client(self.co)
        self.av, self.ap, self.n1, self.n2 = (
            make_devis(self.co, user, client, f'DEV-ACAL2060-{n}') for n in ('AV', 'AP', 'N1', 'N2'))
        Devis.objects.filter(pk=self.n2.pk).update(statut='brouillon')
        self._signer(self.av, RETRAIT_COUPURES_LE - timedelta(minutes=1), cle='signes/av.pdf')
        self._signer(self.ap, RETRAIT_COUPURES_LE)  # l'instant exact : déjà « à partir de »
        user_x, client_x = make_user(self.autre), make_client(self.autre)
        self.x = make_devis(self.autre, user_x, client_x, 'DEV-ACAL2060-X')
        self._signer(self.x, RETRAIT_COUPURES_LE - timedelta(days=1))

    def _signer(self, devis, quand, cle=None):
        Devis.objects.filter(pk=devis.pk).update(statut='accepte')
        DevisSignature.objects.create(company=devis.company, devis=devis, signataire_nom=SIGNATAIRE,
                                      consentement_explicite=True, signed_at=quand, signed_pdf_key=cle)

    def _instantane(self):
        return (list(Devis.objects.order_by('pk').values()),
                list(DevisSignature.objects.order_by('pk').values()))

    def _jouer(self, *args, company=True):
        buf = StringIO()
        societe = ('--company', str(self.co.pk)) if company else ()
        call_command('acal_dryrun_coupures_signature', *societe, *args, stdout=buf)
        return buf.getvalue()

    def test_aucune_ligne_modifiee(self):
        avant = self._instantane()
        out = self._jouer()
        self.assertIn('lecture seule : ', out)
        self.assertEqual(self._instantane(), avant)

    def test_signes_avant_et_apres_classes_du_bon_cote(self):
        out = self._jouer()
        self.assertIn('signés AVANT la date (gardent l\'ancien rendu des coupures retirées) : 1\n'
                      f'  devis {self.av.pk} (réf. DEV-ACAL2060-AV, société {self.co.pk}, accepte) : '
                      'signé le 2026-12-05 23:59 ; avant la date ; instant réel : non posé ; '
                      'PDF signé archivé : oui\n', out)
        self.assertIn('signés À PARTIR de la date (rendu neuf) : 1\n'
                      f'  devis {self.ap.pk} (réf. DEV-ACAL2060-AP, société {self.co.pk}, accepte) : '
                      'signé le 2026-12-06 00:00 ; à partir de la date ; instant réel : non posé ; '
                      'PDF signé archivé : non\n', out)
        self.assertIn('instant réel du retrait des coupures 4 et 7 : non posé', out)

    def test_cas_limite_entre_la_date_et_l_instant_reel(self):
        reel = RETRAIT_COUPURES_LE + timedelta(days=2)
        with mock.patch('apps.ventes.domain.regles_calcul.instant_retrait_coupures_schema', return_value=reel):
            out = self._jouer()
        self.assertIn('instant réel du retrait des coupures 4 et 7 : 2026-12-08 00:00, heure de Casablanca', out)
        self.assertIn('à partir de la date ; instant réel : avant ;', out)
        self.assertTrue(out.rstrip().endswith(
            f"cas limite (signés à partir de la date mais avant l'instant réel) : 1 : {self.ap.pk}"))

    def test_non_signe_compte_jamais_liste(self):
        out = self._jouer()
        self.assertIn('non signés électroniquement (comptés, jamais listés) : 2\n'
                      '  par statut : brouillon 1, envoye 1\n', out)
        for devis in (self.n1, self.n2):
            self.assertNotIn(f'devis {devis.pk} ', out)

    def test_autre_societe_absente_avec_company(self):
        out = self._jouer()
        self.assertNotIn(f'devis {self.x.pk} ', out)
        self.assertNotIn('DEV-ACAL2060-X', out)
        tout = self._jouer(company=False)
        self.assertIn(f'devis {self.x.pk} (réf. DEV-ACAL2060-X, société {self.autre.pk}, accepte)', tout)

    def test_ni_montant_ni_nom(self):
        out = self._jouer()
        for interdit in (SIGNATAIRE, 'LNIV', '600000010', 'MAD', 'TTC', 'montant'):
            self.assertNotIn(interdit, out)
        for devis in Devis.objects.filter(company=self.co):
            for montant in (devis.total_ht, devis.total_ttc):
                self.assertTrue(montant)  # le jeu a bien des montants à ne pas imprimer
                self.assertNotIn(f'{montant}', out)
                self.assertNotIn(f' {montant:.0f} ', out)

    def test_option_dry_run_acceptee_sans_effet(self):
        avant = self._instantane()
        out = self._jouer('--dry-run')
        self.assertEqual(out, self._jouer())
        self.assertEqual(self._instantane(), avant)
