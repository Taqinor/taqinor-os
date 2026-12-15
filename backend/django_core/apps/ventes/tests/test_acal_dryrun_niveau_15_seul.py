"""ACAL2065 (étape 1) — la commande à blanc ``acal_dryrun_niveau_15_seul``.

Nouveau fichier car : la commande est neuve et aucun module de test d'une
commande de bascule du niveau n'existe (plan, ACAL2065). Le builder est
doublé : il lit le niveau par ``regles_au_moins`` comme le moteur. Mutants :
retirer ``set_rollback`` / la transaction ⇒ l'instantané bouge ; lister un
signé ⇒ rouge ; recalculer l'étude ⇒ ``rafraichir_etude_horaire_devis`` appelé ;
ne pas poser le niveau ⇒ aucune figure.
"""
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from apps.ventes.models import Devis, DevisSignature
from apps.ventes.tests.test_l_niv_niveau import make_client, make_company, make_devis, make_user


def faux_builder(devis, opts):
    from apps.ventes.domain.regles_calcul import regles_au_moins
    if devis.reference.endswith('-B'):
        raise ValueError('illisible')
    if devis.reference.endswith('-D'):
        return {'savings_method': 'mensuel', 'prod_kwh': 1000}
    au_15 = regles_au_moins(devis, 15)
    return {'savings_method': 'horaire' if au_15 else 'mensuel', 'prod_kwh': 1000,
            'roi_a': 6.5 if au_15 else 7.0}


def builder_qui_ecrit(devis, opts):
    Devis.objects.filter(pk=devis.pk).update(regles_calcul=15)
    DevisSignature.objects.filter(company=devis.company).delete()
    return faux_builder(devis, opts)


def builder_qui_veut_pvgis(devis, opts):
    from apps.parametres import pvgis_profils
    pvgis_profils._appel_pvgis('http://pvgis.invalide/test')  # refusé sans réseau : le moteur retomberait sur la table
    return faux_builder(devis, opts)


def builder_drapeaux_seuls(devis, opts):
    """Au niveau 15, seuls les drapeaux internes ``regles_*`` bougent ; aucun chiffre servi."""
    from apps.ventes.domain.regles_calcul import regles_au_moins
    au_15 = regles_au_moins(devis, 15)
    return {'prod_kwh': 1000, 'regles_pose_reelle': True if au_15 else None,
            'regles_0411_historique': not au_15,
            'roi_a': 6.5 if devis.reference.endswith('-A') and au_15 else 7.0}


class AcalDryrunNiveau15SeulTests(TestCase):
    def setUp(self):
        self.co = make_company('acal2065')
        user, client = make_user(self.co), make_client(self.co)
        self.a, self.b, self.d, self.s, self.c = (
            make_devis(self.co, user, client, f'DEV-ACAL2065-{n}') for n in 'ABDSC')
        for devis, niveau in ((self.a, 12), (self.b, 3), (self.d, 10), (self.s, 14)):
            Devis.objects.filter(pk=devis.pk).update(regles_calcul=niveau)
        Devis.objects.filter(pk=self.d.pk).update(statut='expire')
        Devis.objects.filter(pk=self.s.pk).update(statut='accepte')
        DevisSignature.objects.create(company=self.co, devis=self.s, signataire_nom='Signataire',
                                      consentement_explicite=True, signed_at=timezone.now())

    def _instantane(self):
        return (list(Devis.objects.filter(company=self.co).order_by('pk').values()),
                list(DevisSignature.objects.filter(company=self.co).order_by('pk').values()))

    def _jouer(self, *args, builder=faux_builder):
        buf = StringIO()
        with mock.patch('apps.ventes.quote_engine.builder.build_quote_data', side_effect=builder) as faux, \
                mock.patch('apps.ventes.domain.etudes.rafraichir_etude_horaire_devis') as recalcul:
            call_command('acal_dryrun_niveau_15_seul', '--company', str(self.co.pk), *args, stdout=buf)
        self.assertFalse(recalcul.called)  # niveau seul : l'étude n'est jamais recalculée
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
        self.assertIn('périmètre : 5 devis ; déjà au niveau 15 ou plus : 1', out)
        self.assertIn('candidats non signés : 3\n  par statut : envoye 2, expire 1\n'
                      '  par niveau de règles : niveau 3 : 1, niveau 10 : 1, niveau 12 : 1', out)
        self.assertIn('rendus comparés : 3 ; identiques : 1 ; changent : 1 ; rendu impossible : 1', out)
        self.assertIn(f'devis {self.a.pk} (réf. DEV-ACAL2065-A, société {self.co.pk}, envoye, niveau 12) : '
                      'roi_a, savings_method\n', out)
        self.assertIn('      roi_a : 7.0 -> 6.5', out)
        self.assertIn('      savings_method : <texte 7 car.> -> <texte 7 car.>', out)
        self.assertIn(f'devis {self.d.pk} (réf. DEV-ACAL2065-D, société {self.co.pk}, expire, niveau 10) : '
                      'aucune figure client\n', out)
        self.assertIn(f'devis {self.b.pk} (réf. DEV-ACAL2065-B, société {self.co.pk}, envoye, niveau 3) : '
                      'rendu impossible\n', out)
        self.assertNotIn(f'devis {self.c.pk} ', out)
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 3'))

    def test_ids_et_limit(self):
        out, _ = self._jouer('--ids', str(self.c.pk))
        self.assertTrue(out.rstrip().endswith('LISTE VIDE'))
        out, faux = self._jouer('--limit', '1')
        self.assertIn('non rendus (--limit) : 2', out)
        self.assertEqual({appel.args[0].pk for appel in faux.call_args_list}, {self.a.pk})
        self.assertIn(f'devis {self.d.pk} (réf. DEV-ACAL2065-D, société {self.co.pk}, expire, niveau 10) : '
                      'non rendu (--limit)', out)

    def test_defaut_sans_reseau_compte_a_part_et_option_reseau_l_autorise(self):
        with mock.patch('apps.parametres.pvgis_profils.urllib.request.urlopen', side_effect=OSError('x')) as urlopen:
            out, _ = self._jouer(builder=builder_qui_veut_pvgis)
            urlopen.assert_not_called()
            self.assertIn('impossible sans PVGIS : 3', out)
            self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 0 ; rendu impossible : 0 ; '
                          'impossible sans PVGIS : 3', out)
            out, _ = self._jouer('--reseau', builder=builder_qui_veut_pvgis)
            self.assertTrue(urlopen.called)
            self.assertIn('impossible sans PVGIS : 0', out)

    def test_drapeaux_regles_seuls_comptes_a_part(self):
        """Les drapeaux internes ``regles_*`` ne font jamais « changer » un devis :
        un devis où seuls eux bougent est compté à part, en clair, ni changé ni non
        évalué (mutant : drapeaux comptés comme figures ⇒ rouge)."""
        out, _ = self._jouer(builder=builder_drapeaux_seuls)
        self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 1 ; rendu impossible : 0', out)
        self.assertIn('seuls des drapeaux internes regles_* bougent, aucun chiffre servi ne change : 2', out)
        self.assertIn('figures qui bougent (nombre de devis) : roi_a 1\n', out)
        self.assertIn(
            f'devis {self.a.pk} (réf. DEV-ACAL2065-A, société {self.co.pk}, envoye, niveau 12) : roi_a\n', out)
        self.assertIn(f'devis {self.b.pk} (réf. DEV-ACAL2065-B, société {self.co.pk}, envoye, niveau 3) : '
                      'aucun chiffre servi ne change (seuls des drapeaux internes regles_* bougent)\n', out)
        self.assertNotIn('non évalué', out)
        self.assertNotIn('NON CONCLUANTE', out)
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 3'))


class AcalDryrunEcartsNiveau15Tests(TestCase):
    def test_acal1000_niveau_15_etend_aux_panneaux_au_kwc_et_au_ttc(self):
        """ACAL1000 — ``--niveau 15`` liste aussi les écarts des panneaux, du kWc, de l'économie A et du TTC."""
        co = make_company('acal1000b')
        user, client = make_user(co), make_client(co)
        devis = make_devis(co, user, client, 'DEV-ACAL1000-P')
        Devis.objects.filter(pk=devis.pk).update(
            statut='brouillon', date_envoi=None, etude_params={'etude_horaire': {'prod': 1000}}, regles_calcul=14)

        def faux_rafraichir(devis, force=False):
            devis.etude_params = {'etude_horaire': {'prod': 900}}
            devis.save(update_fields=['etude_params'])

        def builder_suivant_l_etude(devis, opts):
            apres = devis.etude_params['etude_horaire']['prod'] == 900
            return {'prod_kwh': 1000, 'eco_a_ann': 3000 if apres else 3300, 'puissance_kwc': 5.0 if apres else 5.5,
                    'nb_panneaux': 9 if apres else 10, 'totaux_all': {'ttc': 45000 if apres else 50000}}
        buf = StringIO()
        with mock.patch('apps.ventes.quote_engine.builder.build_quote_data', builder_suivant_l_etude), \
                mock.patch('apps.ventes.domain.etudes.rafraichir_etude_horaire_devis', faux_rafraichir):
            call_command('regles_calcul_ecarts_dryrun', '--niveau', '15', '--company', str(co.pk), stdout=buf)
        out = buf.getvalue()
        self.assertIn('DEV-ACAL1000-P, brouillon, oui, nb_panneaux, 10, 9, -1', out)
        self.assertIn('DEV-ACAL1000-P, brouillon, oui, totaux_all.ttc, 50000, 45000, -5000', out)
        self.assertIn('DEV-ACAL1000-P, brouillon, oui, eco_a_ann, 3300, 3000, -300', out)
        self.assertIn('DEV-ACAL1000-P, brouillon, oui, puissance_kwc, 5.5, 5.0, -0.5', out)
        self.assertNotIn('prod_kwh,', out)
        self.assertIn('TOTAL nb_panneaux : -1.0', out)
        self.assertIn('TOTAL totaux_all.ttc : -5000.0', out)
