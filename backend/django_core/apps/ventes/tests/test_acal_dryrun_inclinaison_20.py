"""ACAL2061 (étape 1) — la commande à blanc ``acal_dryrun_inclinaison_20``.

Nouveau fichier car : la commande est neuve et aucun module ``test*dryrun*``
n'existe (plan, ACAL2061). Le builder est doublé : il lit l'angle supposé
(``angle_suppose_du_devis``) comme le moteur, et tente une ÉCRITURE pour
prouver qu'aucune ne survit. Mutants : retirer ``set_rollback`` / la
transaction ⇒ l'instantané bouge ; lister un signé ⇒ rouge ; ne pas plier la
coupure ⇒ liste vide.
"""
from datetime import datetime, timezone as dt_timezone
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from apps.ventes.models import Devis, DevisSignature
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


def builder_avant_nul(devis, opts):
    from apps.ventes.domain.regles_calcul import angle_suppose_du_devis
    return {'prod_kwh': 0 if angle_suppose_du_devis(devis) == 30 else 10}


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
        # le devis figure dans la section « rendu incomplet » (jamais dans la LISTE des changements)
        self.assertRegex(
            out, rf'rendu incomplet \(le moteur a tenté[^\n]*\n  devis {self.a.pk} \(réf\. DEV-ACAL2061-A, '
                 rf'société {self.co.pk}, envoye, niveau 14\) : \d+ écriture\(s\) tentée\(s\)')
        self.assertIn('changent : 0', out)
