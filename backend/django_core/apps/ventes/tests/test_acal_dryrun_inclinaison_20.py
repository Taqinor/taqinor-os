"""ACAL2061 (étape 1) — la commande à blanc ``acal_dryrun_inclinaison_20``.

Nouveau fichier car : la commande est neuve et aucun module ``test*dryrun*``
n'existe (plan, ACAL2061). Le builder est doublé : il lit l'angle supposé
(``angle_suppose_du_devis``) comme le moteur, et tente une ÉCRITURE pour
prouver qu'aucune ne survit. Mutants : retirer ``set_rollback`` / la
transaction ⇒ l'instantané bouge ; lister un signé ⇒ rouge ; ne pas plier la
coupure ⇒ liste vide.
"""
from datetime import datetime, timedelta, timezone as dt_timezone
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from apps.ventes.domain.regles_calcul import RETRAIT_COUPURES_LE
from apps.ventes.models import Devis, DevisSignature
from apps.ventes.selectors_deploiement import oublier_instant_retrait_coupures
from apps.ventes.tests.test_l_niv_niveau import make_client, make_company, make_devis, make_user

ENVOI_AVANT_COUPURE = datetime(2026, 11, 20, 10, 0, tzinfo=dt_timezone.utc)


def faux_builder(devis, opts):
    """Produit en fonction de l'angle supposé, comme le moteur."""
    from apps.ventes.domain.regles_calcul import angle_suppose_du_devis
    if devis.reference.endswith('-B'):
        raise ValueError('illisible')
    return {'prod_kwh': 50 * angle_suppose_du_devis(devis), 'puissance_kwc': 5,
            'totaux_all': {'ttc': 1000}, 'avertissements_internes': ['interne']}


def builder_qui_ecrit(devis, opts):
    """Le rendu tente d'écrire (niveau, statut, signature) : rien ne doit survivre."""
    Devis.objects.filter(pk=devis.pk).update(regles_calcul=1, statut='brouillon')
    DevisSignature.objects.filter(company=devis.company).delete()
    return faux_builder(devis, opts)


def builder_qui_avale(devis, opts):
    """Tente une écriture, avale l'erreur éventuelle (comme ``TariffSettings.get``) puis rend."""
    from django.db import transaction
    try:
        with transaction.atomic():
            Devis.objects.filter(pk=devis.pk).update(statut='brouillon')
    except Exception:  # noqa: BLE001 — imite le moteur
        pass
    return faux_builder(devis, opts)


def angle_lu(devis):
    from apps.ventes.domain.regles_calcul import angle_suppose_du_devis
    return angle_suppose_du_devis(devis)


def builder_avant_nul(devis, opts):
    from apps.ventes.domain.regles_calcul import angle_suppose_du_devis
    return {'prod_kwh': 0 if angle_suppose_du_devis(devis) == 30 else 10}


def builder_sans_angle(devis, opts):
    """Figures indépendantes de l'angle : le rendu ne change pas."""
    return {'prod_kwh': 1500, 'puissance_kwc': 5}


class AcalDryrunInclinaison20Tests(TestCase):
    def setUp(self):
        self.co = make_company('acal2061')
        user, client = make_user(self.co), make_client(self.co)
        self.a, self.b, self.s, self.c = (make_devis(self.co, user, client, f'DEV-ACAL2061-{n}') for n in 'ABSC')
        Devis.objects.filter(pk__in=[self.a.pk, self.b.pk, self.s.pk]).update(
            regles_calcul=14, date_envoi=ENVOI_AVANT_COUPURE)
        Devis.objects.filter(pk=self.s.pk).update(statut='accepte')
        DevisSignature.objects.create(company=self.co, devis=self.s, signataire_nom='Signataire',
                                      consentement_explicite=True, signed_at=timezone.now())

    def _instantane(self):
        return (list(Devis.objects.filter(company=self.co).order_by('pk').values()),
                list(DevisSignature.objects.filter(company=self.co).order_by('pk').values()))

    def _jouer(self, *args, builder=faux_builder):
        buf = StringIO()
        with mock.patch('apps.ventes.quote_engine.builder.build_quote_data', side_effect=builder) as faux:
            call_command('acal_dryrun_inclinaison_20', '--company', str(self.co.pk), *args, stdout=buf)
        return buf.getvalue(), faux

    def test_aucune_ligne_modifiee(self):
        avant = self._instantane()
        self._jouer('--detail')
        self.assertEqual(self._instantane(), avant)
        _, faux = self._jouer(builder=builder_qui_ecrit)
        self.assertTrue(faux.called)
        self.assertEqual(self._instantane(), avant)  # l'écriture tentée par le rendu n'a pas survécu

    def test_signe_jamais_candidat_ni_rendu(self):
        out, faux = self._jouer()
        self.assertNotIn(f'devis {self.s.pk} ', out)
        self.assertNotIn(self.s.pk, {appel.args[0].pk for appel in faux.call_args_list})
        self.assertIn('signés électroniquement, jamais candidats (intouchés) : 1\n  par statut : accepte 1\n'
                      '  par niveau de règles : niveau 14 : 1', out)

    def test_compte_sur_un_petit_jeu(self):
        out, _ = self._jouer('--detail')
        self.assertIn('périmètre : 4 devis ; hors de la tâche : 1', out)
        self.assertIn('candidats non signés : 2\n  par statut : envoye 2\n  par niveau de règles : niveau 14 : 2', out)
        self.assertIn('rendus comparés : 2 ; identiques : 0 ; changent : 1 ; rendu impossible : 1', out)
        self.assertIn(
            f'devis {self.a.pk} (réf. DEV-ACAL2061-A, société {self.co.pk}, envoye, niveau 14) : prod_kwh\n', out)
        self.assertIn('      prod_kwh : 1500 -> 1000', out)
        self.assertIn(
            f'devis {self.b.pk} (réf. DEV-ACAL2061-B, société {self.co.pk}, envoye, niveau 14) : ValueError', out)
        self.assertNotIn(f'devis {self.c.pk} ', out)
        self.assertNotIn('avertissements_internes', out)
        self.assertNotIn('LNIV', out)  # aucun nom de client
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 1'))

    def test_ids_et_limit(self):
        out, _ = self._jouer('--ids', str(self.c.pk))
        self.assertIn('candidats non signés : 0', out)
        self.assertTrue(out.rstrip().endswith('LISTE VIDE'))
        out, faux = self._jouer('--limit', '1')
        self.assertIn('non rendus (--limit) : 1', out)
        self.assertEqual({appel.args[0].pk for appel in faux.call_args_list}, {self.a.pk})

    def test_avant_apres_et_ecart_par_defaut(self):
        out, _ = self._jouer()  # sans --detail
        self.assertIn('      prod_kwh : 1500 -> 1000 (écart -33,3 %)', out)

    def test_avant_nul_pas_de_division(self):
        out, _ = self._jouer(builder=builder_avant_nul)
        self.assertIn('      prod_kwh : 0 -> 10 (avant nul : écart en % non calculable)', out)

    def test_ecriture_avalee_comptee_rendu_incomplet(self):
        out, _ = self._jouer(builder=builder_qui_avale)
        self.assertIn('rendu incomplet (écriture avalée) : 1', out)
        # Assertion rendue (retirée pendant une reprise) : le devis reste DANS LA LISTE, avec son motif
        # (mutant : liste par défaut sans les rendus incomplets ⇒ rouge).
        self.assertIn(
            f'devis {self.a.pk} (réf. DEV-ACAL2061-A, société {self.co.pk}, envoye, niveau 14) : rendu incomplet\n',
            out)
        # ... et aussi dans sa section « rendu incomplet », avec le nombre d'écritures tentées
        self.assertRegex(
            out, rf'rendu incomplet \(le moteur a tenté[^\n]*\n  devis {self.a.pk} \(réf\. DEV-ACAL2061-A, '
                 rf'société {self.co.pk}, envoye, niveau 14\) : \d+ écriture\(s\) tentée\(s\)')
        self.assertIn('changent : 0', out)
        # compté « non évalué » (A incomplet, B illisible), jamais oublié du verdict
        self.assertIn('devis non évalués (impossible sans PVGIS, rendu impossible, rendu incomplet, '
                      'non rendus) : 2 ; la liste n\'est pas concluante pour eux\nLISTE NON VIDE : 1', out)

    def test_liste_vide_jamais_dite_si_des_devis_ne_sont_pas_evalues(self):
        """Rendu impossible ou non rendu (--limit) : la liste vide ne prouve rien,
        le verdict le dit et compte les devis non évalués (mutant : l'ancien
        verdict « LISTE VIDE » ⇒ rouge)."""
        out, _ = self._jouer('--ids', str(self.b.pk))  # rendu impossible
        self.assertFalse(out.rstrip().endswith('LISTE VIDE'))
        self.assertTrue(out.rstrip().endswith(
            'LISTE NON CONCLUANTE : aucun devis listé, mais 1 devis non évalué(s) ; la liste n\'est pas concluante'))
        out, _ = self._jouer('--limit', '0')  # aucun rendu
        self.assertTrue(out.rstrip().endswith(
            'LISTE NON CONCLUANTE : aucun devis listé, mais 2 devis non évalué(s) ; la liste n\'est pas concluante'))
        out, _ = self._jouer('--detail')  # liste non vide : le défaut d'évaluation est dit avant le verdict
        self.assertIn('devis non évalués (impossible sans PVGIS, rendu impossible, rendu incomplet, '
                      'non rendus) : 1 ; la liste n\'est pas concluante pour eux\nLISTE NON VIDE : 1', out)
        out, _ = self._jouer('--ids', str(self.c.pk))  # aucun candidat : la liste vide est concluante
        self.assertTrue(out.rstrip().endswith('LISTE VIDE'))

    def test_option_dry_run_acceptee_sans_effet(self):
        """``--dry-run`` est accepté, comme ``acal_dryrun_capacite`` : la commande est à blanc de toute façon."""
        avant = self._instantane()
        out, _ = self._jouer('--dry-run')
        self.assertEqual(out, self._jouer()[0])
        self.assertEqual(self._instantane(), avant)

    def test_ids_non_numerique_et_societe_inconnue_refuses_en_clair(self):
        """Un identifiant non numérique ou une société inconnue : refus clair en
        français, jamais une trace d'erreur ni une « LISTE VIDE » trompeuse."""
        from django.core.management.base import CommandError
        from apps.ventes.models import Devis as Modele
        with self.assertRaisesMessage(CommandError, "identifiants de devis (--ids) : « abc » n'est pas un nombre"):
            self._jouer('--ids', f'{self.a.pk},abc')
        inconnue = (Modele._meta.get_field('company').related_model.objects.order_by('-pk').first().pk) + 1000
        with self.assertRaisesMessage(
                CommandError, f'société (--company) : aucune société ne porte l\'identifiant {inconnue}'):
            call_command('acal_dryrun_inclinaison_20', '--company', str(inconnue), stdout=StringIO())

    def test_identique_compte_jamais_liste(self):
        """Clause « les devis inchangés sont COMPTÉS » : figures indépendantes de
        l'angle ⇒ A compté « identique », absent de la liste, liste vide concluante
        (mutant : un identique rangé avec ceux qui changent ⇒ rouge)."""
        out, _ = self._jouer('--ids', str(self.a.pk), builder=builder_sans_angle)
        self.assertIn('rendus comparés : 1 ; identiques : 1 ; changent : 0', out)
        self.assertNotIn(f'devis {self.a.pk} (réf.', out)
        self.assertTrue(out.rstrip().endswith('LISTE VIDE'))

    def test_autre_societe_jamais_lue_avec_company(self):
        """Multi-société : avec ``--company``, le candidat d'une autre société n'est
        ni compté, ni rendu, ni listé (mutant : filtre société retiré ⇒ rouge)."""
        autre = make_company('acal2061x')
        x = make_devis(autre, make_user(autre), make_client(autre), 'DEV-ACAL2061-X')
        Devis.objects.filter(pk=x.pk).update(regles_calcul=14, date_envoi=ENVOI_AVANT_COUPURE)
        out, faux = self._jouer()
        self.assertIn('périmètre : 4 devis ; hors de la tâche : 1', out)
        self.assertNotIn('DEV-ACAL2061-X', out)
        self.assertNotIn(x.pk, {appel.args[0].pk for appel in faux.call_args_list})

    # ── ACAL2061, étape 2 (D-ACAL-298 : la coupure se plie si l'écart de la liste ne dépasse pas 2 %) ──
    def test_ecart_en_pourcentage_par_devis_et_au_total(self):
        """L'écart se lit d'un coup d'œil : par devis (le plus grand, en %) et au total de la liste
        (somme avant -> somme après, par figure), puis le seuil de 2 % dit en clair."""
        out, _ = self._jouer()
        self.assertIn('ÉCART EN % PAR DEVIS (le plus grand écart de ses figures) :\n'
                      f'  devis {self.a.pk} (réf. DEV-ACAL2061-A, société {self.co.pk}, envoye, niveau 14) : '
                      '-33,3 % (prod_kwh)\n', out)
        self.assertIn('ÉCART EN % AU TOTAL DE LA LISTE (somme avant -> somme après, par figure) :\n'
                      '  prod_kwh : 1500 -> 1000 (écart -33,3 %)\n', out)
        self.assertIn('plus grand écart d\'un devis : 33,3 % ; il dépasse 2 % : la liste est à montrer '
                      'au fondateur avant de plier la coupure', out)
        faible = lambda devis, opts: {'prod_kwh': 1000 + angle_lu(devis)}  # noqa: E731
        out, _ = self._jouer('--ids', str(self.a.pk), builder=faible)
        self.assertIn('  prod_kwh : 1030 -> 1020 (écart -1,0 %)\n', out)
        self.assertIn('plus grand écart d\'un devis : 1,0 % ; il ne dépasse pas 2 %', out)

    def test_verdict_sous_reserve_si_un_devis_n_est_pas_evalue(self):
        """Relecture lot 51, point 3 — « ne dépasse pas 2 % » ne se conclut jamais sans réserve quand
        un devis est impossible ou coupé par --limit : le verdict le dit et compte ces devis.
        Mutant : verdict sur les seuls « changent » ⇒ rouge."""
        def faible(devis, opts):
            if devis.reference.endswith('-B'):
                raise ValueError('illisible')
            return {'prod_kwh': 1000 + angle_lu(devis)}
        out, _ = self._jouer(builder=faible)  # B : rendu impossible
        self.assertIn("plus grand écart d'un devis : 1,0 % ; il ne dépasse pas 2 % parmi les devis comparés — "
                      'SOUS RÉSERVE : 1 devis non évalué(s) (rendu impossible : 1) ; aucune conclusion pour eux\n',
                      out)
        out, _ = self._jouer('--limit', '1', builder=faible)  # B coupé par --limit
        self.assertIn('SOUS RÉSERVE : 1 devis non évalué(s) (non rendus (--limit) : 1)', out)
        out, _ = self._jouer('--ids', str(self.a.pk), builder=faible)  # tout évalué : verdict net
        self.assertIn("plus grand écart d'un devis : 1,0 % ; il ne dépasse pas 2 %\n", out)

    def test_devis_sans_onduleur_dit_ecarte_puis_continue(self):
        """Le VRAI moteur refuse le document à options d'un devis sans onduleur : la commande le dit
        en clair pour ce devis, continue avec les suivants et compte les écartés à la fin."""
        from apps.parametres.models_tariff import TariffSettings
        from apps.ventes.models import LigneDevis
        TariffSettings.get(self.co)
        LigneDevis.objects.filter(devis=self.b, designation__startswith='Onduleur').delete()
        buf = StringIO()
        call_command('acal_dryrun_inclinaison_20', '--ids', f'{self.b.pk},{self.a.pk}', stdout=buf)
        out = buf.getvalue()
        self.assertIn(f'  devis {self.b.pk} (réf. DEV-ACAL2061-B, société {self.co.pk}, envoye, niveau 14) : '
                      "écarté : aucune option ne contient d'onduleur, le document à options ne se rend pas\n", out)
        self.assertIn('rendus comparés : 2 ;', out)  # le suivant (A) a bien été rendu
        self.assertIn("devis écartés (aucune option ne contient d'onduleur) : 1\n", out)
        self.assertNotIn('ValueError', out)

    def test_la_liste_compare_30_a_20_quel_que_soit_l_instant(self):
        """Coupure pliée et instant posé : A suppose déjà 20° en service, la liste compare
        pourtant toujours l'avant (30°) à l'après (20°) ; un signé reste hors liste."""
        from apps.ventes.domain import regles_calcul
        with mock.patch.object(regles_calcul, 'instant_retrait_inclinaison_20', return_value=timezone.now()):
            self.assertEqual(regles_calcul.angle_suppose_du_devis(Devis.objects.get(pk=self.a.pk)), 20)
            self.assertEqual(regles_calcul.angle_suppose_du_devis(Devis.objects.get(pk=self.s.pk)), 30)
            out, _ = self._jouer()
        self.assertIn('      prod_kwh : 1500 -> 1000 (écart -33,3 %)', out)
        self.assertIn('candidats non signés : 2', out)

    def test_un_seul_rendu_quand_l_angle_suppose_n_est_pas_lu(self):
        """Coût : un rendu qui ne lit jamais l'angle supposé ne dépend pas de l'inclinaison :
        un seul rendu, compté identique ; sinon avant, après, et un témoin seulement si
        quelque chose bouge (mutant : toujours trois rendus ⇒ rouge)."""
        out, faux = self._jouer('--ids', str(self.a.pk), builder=builder_sans_angle)
        self.assertEqual(faux.call_count, 1)
        self.assertIn('identiques : 1', out)
        _, faux = self._jouer('--ids', str(self.a.pk))
        self.assertEqual(faux.call_count, 3)

    def test_instant_du_retrait_lu_sur_sa_propre_cle_jamais_celle_du_lot_22(self):
        """L'instant du retrait de la coupure n° 11 est posé au déploiement sous une clé PROPRE :
        l'instant du lot 22 (déjà passé) n'ouvre rien ; jamais une date écrite dans le code."""
        from core.models import IdempotencyKey

        from apps.ventes import selectors_deploiement as sd
        from apps.ventes.domain.regles_calcul import instant_retrait_inclinaison_20 as lu
        oublier_instant_retrait_coupures()
        self.addCleanup(oublier_instant_retrait_coupures)
        self.assertIsNone(lu())
        IdempotencyKey.objects.create(cle=sd.CLE_RETRAIT_COUPURES)
        self.assertIsNone(lu())
        sd.marquer_mise_en_service()  # un processus serveur de ce code pose les clés absentes
        pose = datetime(2026, 12, 21, 7, 0, tzinfo=dt_timezone.utc)
        self.assertEqual(IdempotencyKey.objects.filter(cle=sd.CLE_INCLINAISON_20).update(created_at=pose), 1)
        self.assertEqual(lu(), pose)


# ACAL2060 (liste seulement) — la commande à blanc ``acal_dryrun_coupures_signature``,
# rangée ici (module voisin des listes à blanc des coupures) : check_test_placement
# refuse un module neuf tant qu'aucune tâche cochée ne le cite. Le classement est
# celui du moteur (``regles_calcul._signe_electroniquement_avant_retrait``).
# Mutants : classer avec ``<=`` au lieu de ``<`` ⇒ la signature posée à l'instant
# exact de ``RETRAIT_COUPURES_LE`` passe « avant » ⇒ rouge ; lister un non signé
# ⇒ rouge ; laisser la commande écrire ⇒ l'instantané bouge.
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
