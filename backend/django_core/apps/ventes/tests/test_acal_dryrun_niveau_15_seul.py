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


def builder_drapeaux_qui_avale(devis, opts):
    """Comme ``builder_drapeaux_seuls``, mais B et D tentent une écriture et avalent l'erreur (comme le moteur)."""
    from django.db import transaction
    if not devis.reference.endswith('-A'):
        try:
            with transaction.atomic():
                Devis.objects.filter(pk=devis.pk).update(statut='brouillon')
        except Exception:  # noqa: BLE001 — imite le moteur
            pass
    return builder_drapeaux_seuls(devis, opts)


def faux_html(devis, data, options):
    """Doublure du HTML du document : écrit chaque valeur servie, jamais un drapeau ``regles_*``."""
    return ''.join(f'<p>{cle} : {valeur}</p>' for cle, valeur in sorted((data or {}).items())
                   if not str(cle).startswith(('regles_', '_')))


#: N1 : libellé du compte « même rendu ».
MEME_RENDU = ('même rendu (seuls des drapeaux internes regles_* bougent, aucun texte ni chiffre lu par le '
              'client ne change)')
#: Figure « texte du document » changée dans les deux documents, pas dans la page publique.
TEXTE_DEUX_DOCUMENTS = 'texte du document [seulement : document complet, une page]'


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

    def _jouer(self, *args, builder=faux_builder, html=faux_html):
        buf = StringIO()
        with mock.patch('apps.ventes.quote_engine.builder.build_quote_data', side_effect=builder) as faux, \
                mock.patch('apps.ventes.management.commands.acal_dryrun_niveau_15_seul.html_du_document',
                           side_effect=html), \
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

    def test_option_dry_run_seule_meme_liste_rien_d_ecrit(self):
        """ACAL2071 — ``--dry-run`` tapé seul : la même liste qu'à blanc par défaut, rien d'écrit."""
        avant = self._instantane()
        out, _ = self._jouer('--dry-run')
        self.assertEqual(out, self._jouer()[0])
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 3'))
        self.assertEqual(self._instantane(), avant)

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
        self.assertIn(f'devis {self.a.pk} (réf. DEV-ACAL2065-A, envoye, niveau 12) : roi_a [seulement : page '
                      f'publique], savings_method [seulement : page publique], {TEXTE_DEUX_DOCUMENTS}\n', out)
        # D-ACAL-243 : liste sans montant (ces lignes de valeurs étaient affirmées avant la reprise b).
        self.assertNotIn('7.0 -> 6.5', out)
        self.assertNotIn('<texte 7 car.>', out)
        self.assertIn(f'devis {self.d.pk} (réf. DEV-ACAL2065-D, expire, niveau 10) : aucune figure client\n', out)
        self.assertIn(f'devis {self.b.pk} (réf. DEV-ACAL2065-B, envoye, niveau 3) : rendu impossible\n', out)
        self.assertNotIn(f'devis {self.c.pk} ', out)
        self.assertIn(f'{MEME_RENDU} : 0\n', out)
        self.assertIn('changent par sortie : document complet 1, une page 1, page publique 1\n', out)
        self.assertIn('devis non évalués (impossible sans PVGIS, rendu impossible, rendu incomplet, non rendus) : 1 ; '
                      'la liste n\'est pas concluante pour eux\nLISTE NON VIDE : 3', out)
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 3'))

    def test_liste_donne_les_ids_a_relire(self):
        """F1 : la sortie à blanc donne les identifiants de la LISTE relue, prêts
        pour --appliquer --ids (toute la liste, puis ceux qui changent)."""
        out, _ = self._jouer()
        self.assertIn(f'pour monter toute la LISTE relue : --appliquer --ids {self.a.pk},{self.b.pk},'
                      f'{self.d.pk}\n', out)
        self.assertIn(f'pour ne monter que les devis qui changent : --appliquer --ids {self.a.pk}\n', out)
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 3'))

    def test_ids_et_limit(self):
        out, _ = self._jouer('--ids', str(self.c.pk))
        self.assertTrue(out.rstrip().endswith('LISTE VIDE'))
        out, faux = self._jouer('--limit', '1')
        self.assertIn('non rendus (--limit) : 2', out)
        self.assertEqual({appel.args[0].pk for appel in faux.call_args_list}, {self.a.pk})
        self.assertIn(f'devis {self.d.pk} (réf. DEV-ACAL2065-D, expire, niveau 10) : non rendu (--limit)', out)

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

    def test_drapeau_seul_meme_rendu_jamais_change(self):
        """N1 (réécrit le test B1 « tout drapeau = change », demandé par
        l'orchestrateur) : seul ce que le client LIT compte. Les drapeaux
        ``regles_*`` bougent pour les trois devis ; pour A, une valeur servie
        (``roi_a``) change aussi : A change par elle, jamais par un drapeau ;
        pour B et D, rien de lu ne change : ils sont rangés à part, « même
        rendu », comptés, identifiants imprimés, et restent dans la LISTE relue
        (mutant : drapeau compté comme figure ⇒ rouge)."""
        out, _ = self._jouer(builder=builder_drapeaux_seuls)
        self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 1 ; rendu impossible : 0', out)
        self.assertIn(f'{MEME_RENDU} : 2 (regles_0411_historique 2, regles_pose_reelle 2)\n', out)
        self.assertIn(f'devis {self.a.pk} (réf. DEV-ACAL2065-A, envoye, niveau 12) : '
                      f'roi_a [seulement : page publique], {TEXTE_DEUX_DOCUMENTS}\n', out)
        for devis, lettre, statut, niveau in ((self.b, 'B', 'envoye', 3), (self.d, 'D', 'expire', 10)):
            self.assertIn(f'  devis {devis.pk} (réf. DEV-ACAL2065-{lettre}, {statut}, niveau {niveau}) : même rendu '
                          '(drapeaux internes seuls : regles_0411_historique, regles_pose_reelle)\n', out)
        self.assertIn(f'{MEME_RENDU}, identifiants : 2\n'
                      f'  devis {self.b.pk} (réf. DEV-ACAL2065-B, envoye, niveau 3) : '
                      'regles_0411_historique, regles_pose_reelle\n'
                      f'  devis {self.d.pk} (réf. DEV-ACAL2065-D, expire, niveau 10) : '
                      'regles_0411_historique, regles_pose_reelle\n', out)
        self.assertIn(f'pour monter toute la LISTE relue : --appliquer --ids {self.a.pk},{self.b.pk},{self.d.pk}\n'
                      f'pour ne monter que les devis qui changent : --appliquer --ids {self.a.pk}\n'
                      'devis au même rendu (dans la LISTE relue, montés avec elle) : '
                      f'{self.b.pk},{self.d.pk}\n', out)
        self.assertNotIn('figures qui bougent (nombre de devis) : regles_', out)
        self.assertNotIn('non évalué', out)
        self.assertNotIn('NON CONCLUANTE', out)
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 3'))

    def test_rendu_incomplet_reste_liste_jamais_meme_rendu(self):
        """Un rendu qui a avalé une écriture n'est pas fiable : même si seuls
        des drapeaux bougent, le devis reste dans la LISTE (« rendu incomplet »),
        compté non évalué, jamais rangé dans « même rendu » ni oublié (mutants :
        drapeaux testés avant l'écriture avalée ⇒ rouge ; rendu incomplet hors
        du compte des non évalués ⇒ rouge)."""
        out, _ = self._jouer(builder=builder_drapeaux_qui_avale)
        self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 1 ; rendu impossible : 0 ; '
                      'impossible sans PVGIS : 0 ; rendu incomplet (écriture avalée) : 2', out)
        self.assertIn(f'{MEME_RENDU} : 0\n', out)
        self.assertNotIn('devis au même rendu', out)
        for devis, lettre, statut, niveau in ((self.b, 'B', 'envoye', 3), (self.d, 'D', 'expire', 10)):
            self.assertIn(f'  devis {devis.pk} (réf. DEV-ACAL2065-{lettre}, {statut}, niveau {niveau}) : '
                          'rendu incomplet\n', out)
            self.assertRegex(out, rf'rendu incomplet \(le moteur a tenté[^\n]*\n(  devis [^\n]*\n)*'
                                  rf'  devis {devis.pk} \(réf\. DEV-ACAL2065-{lettre}, [^\n]*'
                                  rf': \d+ écriture\(s\) tentée\(s\)\n')
        self.assertIn('devis non évalués (impossible sans PVGIS, rendu impossible, rendu incomplet, non rendus) : 2 ; '
                      'la liste n\'est pas concluante pour eux\nLISTE NON VIDE : 3', out)
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 3'))

    def test_meme_rendu_monte_avec_la_liste_relue(self):
        """N1 : un devis « même rendu » passé dans ``--ids`` avec ``--appliquer``
        monte comme les autres (la montée vise tous les envoyés et expirés de la
        liste relue)."""
        import shutil
        import tempfile
        dossier = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, dossier, True)
        out, _ = self._jouer(builder=builder_drapeaux_seuls)
        self.assertIn(f'devis au même rendu (dans la LISTE relue, montés avec elle) : {self.b.pk},{self.d.pk}\n', out)
        self._jouer('--appliquer', '--ids', f'{self.b.pk},{self.d.pk}', '--sauvegarde', f'{dossier}/s.json')
        niveaux = Devis.objects.filter(pk__in=(self.b.pk, self.d.pk)).values_list('regles_calcul', flat=True)
        self.assertEqual(sorted(niveaux), [15, 15])

    def test_drapeau_qui_change_une_valeur_rendue_compte_change(self):
        """N1 : un drapeau qui modifie ce que le client lit fait « changer » le
        devis par la valeur rendue, jamais par son nom : facture « après » et
        arrondi affiché (texte du document), mention de validité (page
        publique, ``validite.date_seule`` réel) ; même drapeau, rendu égal ⇒
        « même rendu » (mutant : texte du document non comparé ⇒ rouge)."""
        from apps.ventes.domain.regles_calcul import regles_au_moins

        def html_facture_apres(devis, data, options):  # comme ``_apres_annuel`` : lit regles_pose_reelle
            facture = data['facture_avant'] * (0.25 if data.get('regles_pose_reelle') else 0.4)
            return f'<p>Facture après : {facture:.0f} MAD/an</p>'

        def html_arrondi(devis, data, options):  # comme l'arrondi historique affiché
            montant = data['total_ttc']
            return f'<p>Total : {round(montant, -2) if data.get("regles_arrondi_historique") else montant:.2f}</p>'

        def builder(devis, opts):
            avant_15 = not regles_au_moins(devis, 15)
            return {'facture_avant': 12000, 'total_ttc': 54321.0, 'regles_pose_reelle': True if not avant_15 else None,
                    'regles_arrondi_historique': avant_15}
        for nom, html in (('facture après', html_facture_apres), ('arrondi', html_arrondi)):
            with self.subTest(nom):
                out, _ = self._jouer(builder=builder, html=html)
                self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 3 ; rendu impossible : 0', out)
                self.assertIn(f'devis {self.d.pk} (réf. DEV-ACAL2065-D, expire, niveau 10) : {TEXTE_DEUX_DOCUMENTS}\n',
                              out)
                self.assertIn(f'{MEME_RENDU} : 0\n', out)
        with self.subTest('même drapeau, rendu égal'):
            out, _ = self._jouer(builder=builder)  # le document n'écrit pas ce que le drapeau change
            self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 0 ; rendu impossible : 0', out)
            self.assertIn(f'{MEME_RENDU} : 3 (regles_arrondi_historique 3, regles_pose_reelle 3)\n', out)

        def builder_validite(convenu):
            def builder(devis, opts):
                return {'prod_kwh': 1000, 'validite_prix_convenu': convenu,
                        'regles_validite_historique': not regles_au_moins(devis, 15)}
            return builder
        with self.subTest('validité, rendu égal'):
            out, _ = self._jouer(builder=builder_validite(True))  # date seule de toute façon
            self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 0 ; rendu impossible : 0', out)
            self.assertIn(f'{MEME_RENDU} : 3 (regles_validite_historique 3)\n', out)
        with self.subTest('validité qui change'):
            out, _ = self._jouer(builder=builder_validite(False))  # la mention de validité change
            self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 3 ; rendu impossible : 0', out)
            self.assertIn(f'devis {self.d.pk} (réf. DEV-ACAL2065-D, expire, niveau 10) : '
                          'rendu_validite_date_seule [seulement : page publique]\n', out)
            self.assertIn(f'{MEME_RENDU} : 0\n', out)

    def test_trois_sorties_rendues_comparees_et_comptees(self):
        """B1 : document complet, format une page et page publique (options de
        ``_opts_quote_data_public`` du lien : jeton compris) sont rendus et
        comparés ; une figure qui ne change que dans une sortie est nommée avec
        elle, et chaque sortie est comptée (mutant : une sortie retirée ⇒ rouge)."""
        from apps.ventes.models import ShareLink
        lien = ShareLink.objects.create(company=self.co, devis=self.a)
        vus = []

        def builder_sorties(devis, opts):
            from apps.ventes.domain.regles_calcul import regles_au_moins
            vus.append(dict(opts))
            if devis.pk != self.a.pk:
                return {'prod_kwh': 1000}
            au_15 = regles_au_moins(devis, 15)
            return {'prod_kwh': 1000,
                    'roi_a': 6.5 if au_15 and opts.get('pdf_mode') == 'onepage' else 7.0,
                    'eco_a_ann': 2 if au_15 and opts.get('share_token') else 1}
        out, _ = self._jouer(builder=builder_sorties)
        self.assertIn({'pdf_mode': 'full'}, vus)
        self.assertIn({'pdf_mode': 'onepage'}, vus)
        self.assertIn({'pdf_mode': 'full', 'share_token': lien.token}, vus)
        self.assertIn('sorties comparées (valeurs rendues au client) : document complet, une page, page publique', out)
        self.assertIn('rendus comparés : 3 ; identiques : 2 ; changent : 1 ;', out)
        self.assertIn('changent par sortie : document complet 0, une page 1, page publique 1\n', out)
        self.assertIn(f'devis {self.a.pk} (réf. DEV-ACAL2065-A, envoye, niveau 12) : '
                      'eco_a_ann [seulement : page publique], texte du document [seulement : une page]\n', out)

    def test_liste_sans_montant_avec_reference(self):
        """D-ACAL-243 : la liste du niveau 15 ne porte que l'identifiant interne, la
        référence du devis (F6 : le fondateur relit la liste à l'écran), le statut,
        l'ancien niveau et le NOM des grandeurs qui changent ; ni valeur, ni écart,
        ni société, ni nom de client (mutant : montants imprimés ⇒ rouge ; F6 :
        référence retirée ⇒ rouge)."""
        import re

        def builder_montants(devis, opts):
            from apps.ventes.domain.regles_calcul import regles_au_moins
            if regles_au_moins(devis, 15):
                return {'cashflow_avec': [97531.75, 86420.125], 'eco_a_ann': 41234.75, 'prod_kwh': 1000}
            return {'cashflow_avec': [98765.25, 87654.5], 'eco_a_ann': 43210.5, 'prod_kwh': 1000}
        out, _ = self._jouer('--detail', builder=builder_montants)
        self.assertIn(f'  devis {self.a.pk} (réf. DEV-ACAL2065-A, envoye, niveau 12) : cashflow_avec [seulement : '
                      f'page publique], eco_a_ann [seulement : page publique], {TEXTE_DEUX_DOCUMENTS}\n', out)
        for valeur in ('97531', '86420', '98765', '87654', '41234', '43210', '-4,6', 'écart'):
            self.assertNotIn(valeur, out)
        for devis, lettre in ((self.a, 'A'), (self.b, 'B'), (self.d, 'D')):  # F6 : référence à l'écran
            self.assertIn(f'  devis {devis.pk} (réf. DEV-ACAL2065-{lettre}, ', out)
        self.assertNotIn('DEV-ACAL2065-S', out)  # signé : jamais listé
        self.assertNotIn('DEV-ACAL2065-C', out)  # déjà au niveau : jamais listé
        self.assertNotIn('société', out)
        self.assertNotIn('LNIV', out)  # aucun nom de client
        permis = ({str(d.pk) for d in (self.a, self.b, self.d, self.s, self.c)} | {'2065', '3', '10', '12', '14', '15'}
                  | {str(n) for n in range(10)})
        # F1 : les lignes prêtes à copier pour --ids sont fixées mot pour mot (identifiants seuls)...
        pieds = [ligne for ligne in out.splitlines() if ligne.startswith('pour ')]
        self.assertEqual(pieds, [f'pour monter toute la LISTE relue : --appliquer --ids {self.a.pk},{self.b.pk},'
                                 f'{self.d.pk}',
                                 f'pour ne monter que les devis qui changent : --appliquer --ids {self.a.pk},'
                                 f'{self.b.pk},{self.d.pk}'])
        # ... et tout le reste ne porte aucun nombre hors identifiant, niveau, comptes.
        reste = '\n'.join(ligne for ligne in out.splitlines() if ligne not in pieds)
        nombres = re.findall(r'\d+(?:[.,]\d+)?', reste)
        self.assertEqual([n for n in nombres if n not in permis], [])  # aucun nombre hors identifiant, niveau, comptes


class AcalNiveau15AppliquerTests(TestCase):
    """Décision du fondateur du 15/12/2026 : ``--appliquer`` monte au niveau 15
    les devis ENVOYÉS et EXPIRÉS seulement ; acceptés et refusés jamais ;
    brouillons hors de cette commande. Sauvegarde JSON et ``--retour-arriere``.
    Mutants : retirer le filtre de statut sous verrou ⇒
    ``test_statut_change_entre_le_tri_et_le_verrou`` rouge ; écrire sans
    ``--appliquer`` ⇒ ``test_defaut_n_ecrit_rien`` rouge ; écrire sans
    ``--ids`` ⇒ ``test_appliquer_exige_la_liste_relue`` rouge (F1)."""

    def setUp(self):
        import tempfile
        self.co, self.autre = make_company('acal2065w'), make_company('acal2065x')
        user, client = make_user(self.co), make_client(self.co)
        self.user, self.client_devis = user, client
        self.dev = {}
        for nom, statut in (('E', 'envoye'), ('X', 'expire'), ('A', 'accepte'), ('R', 'refuse'),
                            ('B', 'brouillon')):
            devis = make_devis(self.co, user, client, f'DEV-ACAL2065W-{nom}')
            Devis.objects.filter(pk=devis.pk).update(statut=statut, regles_calcul=12)
            self.dev[nom] = devis
        self.dev['S'] = make_devis(self.co, user, client, 'DEV-ACAL2065W-S')  # envoyé, signé
        Devis.objects.filter(pk=self.dev['S'].pk).update(regles_calcul=13)
        DevisSignature.objects.create(company=self.co, devis=self.dev['S'], signataire_nom='Signataire',
                                      consentement_explicite=True, signed_at=timezone.now())
        self.etranger = make_devis(self.autre, make_user(self.autre), make_client(self.autre),
                                   'DEV-ACAL2065X-E')
        Devis.objects.filter(pk=self.etranger.pk).update(regles_calcul=11)
        self.dossier = tempfile.mkdtemp()
        self.sauvegarde = f'{self.dossier}/sauvegarde.json'

    def tearDown(self):
        import shutil
        shutil.rmtree(self.dossier, ignore_errors=True)

    def _devis(self):
        return {d['id']: d for d in Devis.objects.order_by('pk').values()}

    def _activites(self):
        from apps.ventes.models import DevisActivity
        return list(DevisActivity.objects.order_by('pk').values('devis_id', 'field', 'old_value', 'new_value'))

    def _jouer(self, *args, company=None):
        buf = StringIO()
        # ``html_du_document`` doublé aussi : sinon le moteur réel reçoit un MagicMock et le garde
        # dans ses globales (``ETUDE``), ce qui fait tomber le golden legacy joué ensuite.
        with mock.patch('apps.ventes.quote_engine.builder.build_quote_data') as rendu, \
                mock.patch('apps.ventes.management.commands.acal_dryrun_niveau_15_seul.html_du_document',
                           side_effect=faux_html), \
                mock.patch('apps.ventes.domain.etudes.rafraichir_etude_horaire_devis') as recalcul:
            call_command('acal_dryrun_niveau_15_seul', '--company', str(company or self.co.pk),
                         *args, stdout=buf)
        if '--appliquer' in args or '--retour-arriere' in args:
            self.assertFalse(rendu.called)  # aucun rendu, aucun PDF
        self.assertFalse(recalcul.called)
        return buf.getvalue()

    def _liste_relue(self, noms='EX'):
        return ','.join(str(self.dev[n].pk) for n in noms)

    def _appliquer(self, *args, ids=None):
        """F1 : l'écriture est liée à la liste relue (--ids), ici E et X."""
        return self._jouer('--appliquer', '--sauvegarde', self.sauvegarde, '--ids', ids or self._liste_relue(),
                           *args)

    def _ramener(self, *args):
        """B2 : le retour arrière est à blanc par défaut ; il n'écrit qu'avec --appliquer (F1 : et --ids)."""
        return self._jouer('--retour-arriere', '--appliquer', '--sauvegarde', self.sauvegarde,
                           '--ids', self._liste_relue(), *args)

    def test_defaut_n_ecrit_rien(self):
        import os
        avant, journal = self._devis(), self._activites()
        out = self._jouer('--sauvegarde', self.sauvegarde)
        self.assertEqual(self._devis(), avant)
        self.assertEqual(self._activites(), journal)
        self.assertFalse(os.path.exists(self.sauvegarde))
        self.assertIn('statuts visés : envoye, expire', out)
        self.assertIn('statut non visé, jamais candidats : 3\n  par statut : accepte 1, brouillon 1, refuse 1', out)
        self.assertIn('candidats non signés : 2\n  par statut : envoye 1, expire 1', out)

    def test_statut_change_entre_le_tri_et_le_verrou(self):
        """T : le devis E est accepté ENTRE la relecture de la liste et le verrou
        de son écriture : il est sauté et nommé, rien n'est écrit pour lui (ni
        niveau, ni journal, ni montée dans la sauvegarde) ; X monte normalement.
        Mutant : retirer le filtre de statut sous verrou (``statut__in``) ⇒ rouge."""
        import json
        from apps.ventes.management.commands import acal_dryrun_niveau_15_seul as commande
        vrai = commande.monter_un_devis
        e, x = self.dev['E'].pk, self.dev['X'].pk

        def monter(devis, *args):
            if devis.pk == e:  # accepté entre-temps par le client
                Devis.objects.filter(pk=e).update(statut='accepte')
            return vrai(devis, *args)
        with mock.patch.object(commande, 'monter_un_devis', side_effect=monter):
            out = self._appliquer()
        self.assertIn(f'  devis {e} (envoye) : changé entre-temps, non touché\n', out)
        self.assertIn('devis montés au niveau 15 : 1\n', out)
        apres = self._devis()
        self.assertEqual((apres[e]['statut'], apres[e]['regles_calcul']), ('accepte', 12))
        self.assertEqual(apres[x]['regles_calcul'], 15)
        self.assertEqual([a['devis_id'] for a in self._activites()], [x])
        with open(self.sauvegarde, encoding='utf-8') as fichier:
            entrees = json.load(fichier)['devis']
        self.assertIsNone(entrees.get(str(e), {}).get('monte_le'))  # jamais marqué monté
        self.assertTrue(entrees[str(x)]['monte_le'])

    def test_seuls_envoye_et_expire_montent(self):
        avant = self._devis()
        out = self._appliquer()
        apres = self._devis()
        for nom in 'EX':
            pk = self.dev[nom].pk
            self.assertEqual(apres[pk]['regles_calcul'], 15)
            self.assertEqual({k: v for k, v in apres[pk].items() if k != 'regles_calcul'},
                             {k: v for k, v in avant[pk].items() if k != 'regles_calcul'})
        for nom in 'ARBS':
            self.assertEqual(apres[self.dev[nom].pk], avant[self.dev[nom].pk])  # intouchés, champ par champ
        self.assertIn('devis montés au niveau 15 : 2', out)
        self.assertEqual(sorted((a['devis_id'], a['field'], a['old_value'], a['new_value']) for a in self._activites()),
                         sorted((self.dev[n].pk, 'regles_calcul', '12', '15') for n in 'EX'))

    def test_appliquer_exige_la_liste_relue(self):
        """F1 : écrire (montée ou retour) exige --ids, la liste relue ; sans elle,
        refus clair et rien n'est écrit, aucun fichier créé."""
        import os
        from django.core.management.base import CommandError
        avant, journal = self._devis(), self._activites()
        for args in (('--appliquer',), ('--retour-arriere', '--appliquer')):
            with self.assertRaisesMessage(CommandError, 'Option --ids : obligatoire avec --appliquer'):
                self._jouer(*args, '--sauvegarde', self.sauvegarde)
        self.assertEqual(self._devis(), avant)
        self.assertEqual(self._activites(), journal)
        self.assertFalse(os.path.exists(self.sauvegarde))

    def test_liste_relue_refusee_si_un_devis_a_change_depuis(self):
        """F1 : un identifiant de la liste qui a changé depuis (statut, niveau,
        signature) ou n'est pas de la société : refus clair qui nomme chaque devis
        et dit pourquoi, en français simple ; RIEN n'est écrit, même pour les
        devis encore bons (mutant : sans le contrôle ⇒ écriture ⇒ rouge)."""
        import os
        from django.core.management.base import CommandError
        haut = make_devis(self.co, self.user, self.client_devis, 'DEV-ACAL2065W-H')
        Devis.objects.filter(pk=haut.pk).update(statut='envoye', regles_calcul=16)
        avant, journal = self._devis(), self._activites()
        ids = ','.join(str(pk) for pk in (self.dev['E'].pk, self.dev['X'].pk, self.dev['A'].pk, self.dev['R'].pk,
                                          self.dev['B'].pk, self.dev['S'].pk, haut.pk, self.etranger.pk))
        with self.assertRaises(CommandError) as refus:
            self._appliquer(ids=ids)
        message = str(refus.exception)
        self.assertIn("Liste --ids refusée : 6 devis ne peuvent pas monter. Rien n'a été écrit.", message)
        for attendu in (f'devis {self.dev["A"].pk} : statut « accepté » : seuls les devis envoyés et expirés montent',
                        f'devis {self.dev["R"].pk} : statut « refusé » : seuls les devis envoyés et expirés montent',
                        f'devis {self.dev["B"].pk} : statut « brouillon » : seuls les devis envoyés et expirés montent',
                        f'devis {self.dev["S"].pk} : signé électroniquement : un devis signé ne monte jamais',
                        f'devis {haut.pk} : déjà au niveau 16 : rien à monter',
                        f'devis {self.etranger.pk} : introuvable dans la société {self.co.pk}'):
            self.assertIn(attendu, message)
        self.assertNotIn(f'devis {self.dev["E"].pk} :', message)
        self.assertEqual(self._devis(), avant)
        self.assertEqual(self._activites(), journal)
        self.assertFalse(os.path.exists(self.sauvegarde))

    def test_accepte_refuse_et_brouillon_refuses_clairement(self):
        from django.core.management.base import CommandError
        avant = self._devis()
        for statuts, attendu in (('envoye,accepte', '« Accepté » et « Refusé » ne montent jamais'),
                                 ('refuse', '« Accepté » et « Refusé » ne montent jamais'),
                                 ('brouillon', 'brouillons ne sont pas montés'),
                                 ('inconnu', 'statut inconnu')):
            for mode in ((), ('--appliquer', '--sauvegarde', self.sauvegarde)):
                with self.assertRaisesMessage(CommandError, attendu):
                    self._jouer('--statuts', statuts, *mode)
        self.assertEqual(self._devis(), avant)

    def test_autre_societe_jamais_touchee(self):
        avant = self._devis()[self.etranger.pk]
        self._appliquer()
        self.assertEqual(self._devis()[self.etranger.pk], avant)
        from django.core.management.base import CommandError
        with self.assertRaisesMessage(CommandError, f'devis {self.etranger.pk} : introuvable dans la société '
                                                    f'{self.co.pk}'):
            self._jouer('--appliquer', '--sauvegarde', self.sauvegarde + '.x', '--ids', str(self.etranger.pk))
        self.assertEqual(self._devis()[self.etranger.pk], avant)  # --ids ne franchit pas la société

    def test_ecrire_exige_societe_et_sauvegarde(self):
        from django.core.management.base import CommandError
        avant = self._devis()
        with self.assertRaisesMessage(CommandError, 'Option --sauvegarde'):
            self._jouer('--appliquer')
        with self.assertRaisesMessage(CommandError, 'Option --company'):
            call_command('acal_dryrun_niveau_15_seul', '--appliquer', '--sauvegarde', self.sauvegarde,
                         stdout=StringIO())
        with mock.patch('core.checks.environnement_de_production', return_value=True):
            with self.assertRaisesMessage(CommandError, '--confirmer-production'):
                self._appliquer()
            with self.assertRaisesMessage(CommandError, '--confirmer-production'):
                self._ramener()
        self.assertEqual(self._devis(), avant)

    def test_sauvegarde_puis_retour_arriere_etat_identique(self):
        import json
        avant, journal = self._devis(), self._activites()
        self._appliquer()
        with open(self.sauvegarde, encoding='utf-8') as fichier:
            contenu = json.load(fichier)
        self.assertEqual(contenu['format'], 'acal2065-niveau-15/1')
        self.assertEqual(contenu['societe'], self.co.pk)
        self.assertEqual({int(pk): (e['regles_calcul'], e['statut']) for pk, e in contenu['devis'].items()},
                         {self.dev['E'].pk: (12, 'envoye'), self.dev['X'].pk: (12, 'expire')})
        out = self._ramener()
        self.assertIn('devis revenus à leur niveau d\'avant : 2', out)
        self.assertEqual(self._devis(), avant)  # champ par champ, toutes sociétés
        self.assertEqual(len(self._activites()), len(journal) + 4)  # montée + retour, journalisés
        out = self._ramener()
        self.assertIn('devis revenus à leur niveau d\'avant : 0', out)  # rejouable sans effet
        self.assertEqual(self._devis(), avant)

    def test_retour_arriere_a_blanc_par_defaut(self):
        """B2 (F4) : ``--retour-arriere`` seul est À BLANC : il dit qui reviendrait
        et à quel niveau, sans rien écrire (ni devis, ni chatter, ni fichier) ;
        il n'écrit qu'avec ``--appliquer`` (mutant : écrire à blanc ⇒ rouge)."""
        import os
        self._appliquer()
        avant, journal = self._devis(), self._activites()
        horodatage = os.stat(self.sauvegarde).st_mtime_ns
        for args in (('--retour-arriere',), ('--retour-arriere', '--sauvegarde', self.sauvegarde),
                     ('--dry-run', '--retour-arriere')):
            out = self._jouer(*args)
            self.assertTrue(out.startswith('ACAL2065 — RETOUR ARRIÈRE, À BLANC'), out)
            self.assertIn(f'  devis {self.dev["E"].pk} : niveau 15 -> 12\n', out)
            self.assertIn("devis qui reviendraient à leur niveau d'avant : 2\n", out)
            self.assertNotIn('devis revenus', out)
            self.assertEqual(self._devis(), avant)
            self.assertEqual(self._activites(), journal)
            self.assertEqual(os.stat(self.sauvegarde).st_mtime_ns, horodatage)
        out = self._ramener()
        self.assertIn("devis revenus à leur niveau d'avant : 2", out)

    def test_retour_arriere_relu_en_base_sans_le_fichier(self):
        """B2 (arbitrage de l'orchestrateur : commande, pas de migration) : l'ancien
        niveau est écrit EN BASE dans la même transaction que la montée (ligne de
        chatter : ancienne valeur) ; le retour arrière le relit sans le fichier.
        Seule la DERNIÈRE ligne de cette commande pour le devis compte : une
        ligne d'une autre origine (même champ) est ignorée, un devis déjà revenu
        ne revient pas deux fois, une autre société n'est jamais lue
        (mutant : relire le fichier au lieu de la base ⇒ rouge)."""
        import os
        from apps.ventes.models import DevisActivity
        avant = self._devis()
        self._appliquer()
        os.remove(self.sauvegarde)  # le conteneur redéployé a perdu le fichier
        e, x = self.dev['E'].pk, self.dev['X'].pk
        DevisActivity.objects.create(  # même champ, autre origine (resynchronisation) : jamais lue
            company=self.co, devis_id=e, kind=DevisActivity.Kind.MODIFICATION, field='regles_calcul',
            field_label='Règles de calcul', old_value='7', new_value='15',
            body='Règles courantes appliquées à la resynchronisation du brouillon.')
        DevisActivity.objects.create(  # une autre société qui recopierait le texte : jamais lue
            company=self.autre, devis_id=x, kind=DevisActivity.Kind.MODIFICATION, field='regles_calcul',
            field_label='Règles de calcul', old_value='3', new_value='15',
            body=DevisActivity.objects.filter(devis_id=x).first().body)
        out = self._jouer('--retour-arriere', '--appliquer', '--ids', self._liste_relue())
        self.assertIn("devis revenus à leur niveau d'avant : 2", out)
        self.assertIn(f'  devis {e} : niveau 15 -> 12\n', out)
        self.assertEqual(self._devis(), avant)  # champ par champ, toutes sociétés
        journal = self._activites()
        # déjà revenus : rien à écrire
        out = self._jouer('--retour-arriere', '--appliquer', '--ids', self._liste_relue())
        self.assertIn("devis revenus à leur niveau d'avant : 0", out)
        self.assertIn('déjà revenus à leur niveau d\'avant (rien à faire) : 2', out)
        self.assertEqual(self._activites(), journal)
        self.assertFalse(os.path.exists(self.sauvegarde))  # le retour n'a pas recréé de fichier

    def test_fichier_jamais_ecrase_et_ecart_avec_la_base_refuse(self):
        """B2 : le fichier JSON reste une copie en plus : une nouvelle montée après
        un retour garde l'ancienne entrée (``precedentes``) ; s'il ne dit pas le
        même ancien niveau que la base, le devis n'est pas touché et l'écart est
        dit (mutant : entrée remplacée ⇒ rouge)."""
        import json
        self._appliquer()
        self._ramener()
        self._appliquer()
        with open(self.sauvegarde, encoding='utf-8') as fichier:
            contenu = json.load(fichier)
        entree = contenu['devis'][str(self.dev['E'].pk)]
        self.assertEqual(entree['regles_calcul'], 12)
        self.assertIsNone(entree['retour_le'])
        self.assertEqual(len(entree['precedentes']), 1)
        self.assertTrue(entree['precedentes'][0]['retour_le'])
        entree['regles_calcul'] = 9  # le fichier ne dit plus ce que dit la base
        with open(self.sauvegarde, 'w', encoding='utf-8') as fichier:
            json.dump(contenu, fichier)
        avant = self._devis()[self.dev['E'].pk]
        out = self._ramener()
        self.assertIn(f'  devis {self.dev["E"].pk} : le fichier de sauvegarde dit niveau 9, le journal du devis '
                      'dit niveau 12 : non touché', out)
        self.assertEqual(self._devis()[self.dev['E'].pk], avant)

    def test_retour_arriere_ne_touche_pas_un_devis_change_depuis(self):
        self._appliquer()
        Devis.objects.filter(pk=self.dev['E'].pk).update(statut='accepte')
        Devis.objects.filter(pk=self.dev['X'].pk).update(regles_calcul=16)
        avant = self._devis()
        out = self._ramener()
        self.assertIn('devis revenus à leur niveau d\'avant : 0', out)
        self.assertEqual(self._devis(), avant)

    def test_retour_arriere_suit_envoye_expire_entre_montee_et_retour(self):
        """R1 : la tâche quotidienne (recouvrement) fait passer un envoyé à expiré ;
        envoyé <-> expiré entre la montée et le retour reste ramenable
        (mutant : refuser tout statut changé ⇒ rouge)."""
        self._appliquer()
        Devis.objects.filter(pk=self.dev['E'].pk).update(statut='expire')
        Devis.objects.filter(pk=self.dev['X'].pk).update(statut='envoye')
        avant = self._devis()
        out = self._ramener()
        self.assertIn('devis revenus à leur niveau d\'avant : 2', out)
        self.assertIn(f'  devis {self.dev["E"].pk} : niveau 15 -> 12', out)
        apres = self._devis()
        for nom, statut in (('E', 'expire'), ('X', 'envoye')):
            pk = self.dev[nom].pk
            self.assertEqual((apres[pk]['regles_calcul'], apres[pk]['statut']), (12, statut))
            self.assertEqual({k: v for k, v in apres[pk].items() if k != 'regles_calcul'},
                             {k: v for k, v in avant[pk].items() if k != 'regles_calcul'})

    def test_retour_arriere_refuse_en_clair_accepte_refuse_brouillon(self):
        """R1 : monté puis accepté, refusé ou repassé en brouillon ⇒ jamais ramené,
        refus en clair nommant le statut."""
        self._appliquer()
        for statut, libelle in (('accepte', 'accepté'), ('refuse', 'refusé'), ('brouillon', 'brouillon')):
            Devis.objects.filter(pk=self.dev['E'].pk).update(statut=statut)
            avant = self._devis()
            out = self._ramener()
            self.assertIn(f'  devis {self.dev["E"].pk} : statut « {libelle} » depuis la montée (envoye -> '
                          f'{statut}) : seuls envoyé et expiré reviennent, non touché', out)
            self.assertEqual(self._devis()[self.dev['E'].pk], avant[self.dev['E'].pk])
            self.assertEqual(self._devis()[self.dev['E'].pk]['regles_calcul'], 15)
        Devis.objects.filter(pk=self.dev['E'].pk).update(statut='envoye')  # signé depuis : jamais ramené
        DevisSignature.objects.create(company=self.co, devis=self.dev['E'], signataire_nom='Signataire',
                                      consentement_explicite=True, signed_at=timezone.now())
        out = self._ramener()
        self.assertIn(f'  devis {self.dev["E"].pk} : signé électroniquement depuis la montée, intouché', out)
        self.assertEqual(self._devis()[self.dev['E'].pk]['regles_calcul'], 15)

    def test_sauvegarde_existante_annoncee_en_clair_au_debut(self):
        """R3 : un fichier de sauvegarde déjà présent n'est jamais repris en silence :
        la première ligne après l'en-tête dit combien de devis il porte déjà montés,
        la date de la première montée et la société (mutant : sans l'annonce ⇒ rouge)."""
        import json
        out = self._appliquer()
        self.assertNotIn('existant repris', out)  # fichier neuf : rien à annoncer
        with open(self.sauvegarde, encoding='utf-8') as fichier:
            contenu = json.load(fichier)
        premiere = min(e['monte_le'] for e in contenu['devis'].values())
        from datetime import datetime, timezone as tz
        date = datetime.fromisoformat(premiere).astimezone(tz.utc).strftime('%d/%m/%Y à %H:%M UTC')
        annonce = (f'fichier de sauvegarde existant repris : {self.sauvegarde} ; 2 devis déjà montés, '
                   f'0 déjà revenus en arrière ; première montée le {date} ; société {self.co.pk}')
        lignes = self._appliquer().splitlines()
        self.assertTrue(lignes[0].startswith('ACAL2065 — ÉCRITURE'))
        self.assertEqual(lignes[1], annonce)
        Devis.objects.filter(pk=self.dev['X'].pk).update(regles_calcul=16)  # X ne reviendra pas
        lignes = self._ramener().splitlines()
        self.assertTrue(lignes[0].startswith('ACAL2065 — RETOUR ARRIÈRE'))
        self.assertEqual(lignes[1], annonce)
        lignes = self._appliquer(ids=self._liste_relue('E')).splitlines()  # F1 : X (16) n'est plus candidat
        self.assertEqual(lignes[1], annonce.replace('2 devis déjà montés, 0 déjà revenus',
                                                    '1 devis déjà montés, 1 déjà revenus'))

    def test_sauvegarde_d_une_autre_societe_ou_d_un_autre_format_refusee_en_clair(self):
        """R3 : refus en clair, rien n'est écrit, le fichier n'est pas touché."""
        import json
        from django.core.management.base import CommandError
        avant, journal = self._devis(), self._activites()
        cas = (
            ({'format': 'acal2065-niveau-15/1', 'niveau_cible': 15, 'societe': self.autre.pk, 'devis': {}},
             f'ce fichier est celui de la société {self.autre.pk}, pas de la société {self.co.pk}.'),
            ({'format': 'autre-commande/1', 'societe': self.co.pk, 'devis': {}},
             "n'est pas une sauvegarde de cette commande."),
            ([1, 2], "n'est pas une sauvegarde de cette commande."),
            (None, "n'est pas une sauvegarde lisible de cette commande."),
        )
        for contenu, attendu in cas:
            texte = 'pas du JSON {' if contenu is None else json.dumps(contenu)
            with open(self.sauvegarde, 'w', encoding='utf-8') as fichier:
                fichier.write(texte)
            for mode in ('--appliquer', '--retour-arriere'):  # F1 : --appliquer avec la liste relue
                with self.assertRaisesMessage(CommandError, attendu):
                    self._jouer(mode, '--sauvegarde', self.sauvegarde, '--ids', self._liste_relue())
                with self.assertRaisesMessage(CommandError, "Rien n'a été écrit."):
                    self._jouer(mode, '--sauvegarde', self.sauvegarde, '--ids', self._liste_relue())
            with open(self.sauvegarde, encoding='utf-8') as fichier:
                self.assertEqual(fichier.read(), texte)
        self.assertEqual(self._devis(), avant)
        self.assertEqual(self._activites(), journal)

    def test_second_passage_aucune_ecriture(self):
        import os
        self._appliquer()
        avant, journal = self._devis(), self._activites()
        horodatage = os.stat(self.sauvegarde).st_mtime_ns
        with open(self.sauvegarde, encoding='utf-8') as fichier:
            contenu = fichier.read()
        out = self._appliquer()
        self.assertIn('devis montés au niveau 15 : 0', out)
        self.assertEqual(self._devis(), avant)
        self.assertEqual(self._activites(), journal)
        self.assertEqual(os.stat(self.sauvegarde).st_mtime_ns, horodatage)
        with open(self.sauvegarde, encoding='utf-8') as fichier:
            self.assertEqual(fichier.read(), contenu)

    def test_passage_interrompu_se_reprend_sans_perdre_l_ancien_niveau(self):
        import json
        from apps.ventes.management.commands import acal_dryrun_niveau_15_seul as commande
        vraie = commande.monter_un_devis
        appels = []

        def coupe(*args, **kwargs):
            appels.append(1)
            if len(appels) == 2:
                raise KeyboardInterrupt('coupure')
            return vraie(*args, **kwargs)
        with mock.patch.object(commande, 'monter_un_devis', side_effect=coupe):
            with self.assertRaises(KeyboardInterrupt):
                self._appliquer()
        self.assertEqual(sorted(d['regles_calcul'] for d in Devis.objects.filter(
            pk__in=[self.dev['E'].pk, self.dev['X'].pk]).values()), [12, 15])
        out = self._appliquer()
        self.assertIn('devis montés au niveau 15 : 1', out)
        with open(self.sauvegarde, encoding='utf-8') as fichier:
            contenu = json.load(fichier)
        self.assertEqual({e['regles_calcul'] for e in contenu['devis'].values()}, {12})
        self.assertEqual(len(contenu['devis']), 2)

    def test_aucun_statut_ne_change(self):
        from django.core import mail
        statuts = dict(Devis.objects.values_list('pk', 'statut'))
        self._appliquer()
        self.assertEqual(dict(Devis.objects.values_list('pk', 'statut')), statuts)
        self._ramener()
        self.assertEqual(dict(Devis.objects.values_list('pk', 'statut')), statuts)
        self.assertEqual(mail.outbox, [])  # aucun envoi au client

    def _lignes(self):
        from apps.ventes.models import LigneDevis
        return list(LigneDevis.objects.order_by('pk').values())

    def test_seul_le_niveau_change_lignes_comprises_et_second_passage_le_dit(self):
        """Seule la colonne du niveau change : la ligne du devis champ par champ
        (PDF rangé, verrou, dates), chacune de ses lignes (quantités, prix,
        remises) ; la sortie dit chaque devis « niveau avant -> après » ; un
        second passage n'écrit rien et compte les deux devis déjà au niveau 15."""
        e, x = self.dev['E'].pk, self.dev['X'].pk
        avant, lignes = self._devis(), self._lignes()
        self.assertTrue(lignes)
        out = self._appliquer()
        self.assertIn(f'  devis {e} (envoye) : niveau 12 -> 15\n', out)
        self.assertIn(f'  devis {x} (expire) : niveau 12 -> 15\n', out)
        apres = self._devis()
        self.assertEqual(self._lignes(), lignes)
        for pk in avant:
            attendu = dict(avant[pk], regles_calcul=15) if pk in (e, x) else avant[pk]
            self.assertEqual(apres[pk], attendu)
        out = self._appliquer()
        self.assertIn('devis montés au niveau 15 : 0\n', out)
        self.assertIn('déjà au niveau 15 par cette commande (rien à faire) : 2\n', out)
        self.assertEqual(self._devis(), apres)
        self.assertEqual(self._lignes(), lignes)

    def _signes_autrement(self):
        """Quatre devis ENVOYÉS au niveau 12, signés autrement qu'en ligne :
        acceptation datée, nom de l'acceptant, signature archivée (vente
        dés-acceptée), bon de commande."""
        import datetime
        from apps.ventes.models import BonCommande
        from apps.ventes.models_preuves import DevisSignatureArchivee
        signes = {}
        for nom in 'PNVC':
            devis = make_devis(self.co, self.user, self.client_devis, f'DEV-ACAL2065W-{nom}')
            Devis.objects.filter(pk=devis.pk).update(statut='envoye', regles_calcul=12)
            signes[nom] = devis.pk
        Devis.objects.filter(pk=signes['P']).update(date_acceptation=datetime.date(2026, 12, 1))
        Devis.objects.filter(pk=signes['N']).update(accepte_par_nom='Acceptant')
        DevisSignatureArchivee.objects.create(company=self.co, devis_id=signes['V'], preuve={})
        BonCommande.objects.create(company=self.co, reference='BC-ACAL2065', devis_id=signes['C'],
                                   client=self.client_devis)
        return signes

    def test_signe_autrement_jamais_monte_ni_ramene(self):
        """Un devis envoyé mais signé autrement (acceptation notée, signature
        archivée, bon de commande) n'est jamais candidat à blanc, refuse la
        liste qui le contient, n'est pas monté s'il l'est devenu entre la
        relecture et le verrou, et n'est pas ramené s'il l'est devenu depuis."""
        from django.core.management.base import CommandError
        from apps.ventes.management.commands import acal_dryrun_niveau_15_seul as commande
        signes = self._signes_autrement()
        out = self._jouer()
        self.assertIn('candidats non signés : 2\n', out)
        self.assertIn('signés autrement (acceptation notée, signature archivée ou bon de commande), jamais '
                      'candidats (intouchés) : 4 (identifiants internes : '
                      + ', '.join(str(pk) for pk in sorted(signes.values())) + ')', out)
        avant, journal = self._devis(), self._activites()
        for nom, pk in signes.items():
            with self.subTest(nom=nom), self.assertRaisesMessage(CommandError, f'devis {pk} : signé'):
                self._appliquer(ids=str(pk))
        self.assertEqual(self._devis(), avant)
        self.assertEqual(self._activites(), journal)
        e, x = self.dev['E'].pk, self.dev['X'].pk
        vrai = commande.monter_un_devis

        def monter(devis, *args):
            if devis.pk == e:  # accepté par son nom entre la relecture et le verrou
                Devis.objects.filter(pk=e).update(accepte_par_nom='Acceptant')
            return vrai(devis, *args)
        with mock.patch.object(commande, 'monter_un_devis', side_effect=monter):
            out = self._appliquer()
        self.assertIn(f'  devis {e} (envoye) : changé entre-temps, non touché\n', out)
        self.assertEqual(Devis.objects.get(pk=e).regles_calcul, 12)
        self.assertEqual(Devis.objects.get(pk=x).regles_calcul, 15)
        Devis.objects.filter(pk=x).update(date_acceptation=timezone.now().date())
        out = self._jouer('--retour-arriere', '--appliquer', '--ids', str(x))
        self.assertIn(f'  devis {x} : signé autrement depuis la montée, intouché\n', out)
        self.assertEqual(Devis.objects.get(pk=x).regles_calcul, 15)

    def test_plafond_depasse_refus_sans_rien_ecrire(self):
        """D-ACAL-297 : au-delà du plafond (147 par défaut, ``--max``), la
        commande refuse à la montée comme au retour, avec un code de sortie non
        nul, et n'écrit RIEN (ni niveau, ni journal, ni fichier) ; à blanc, elle
        rend la liste et dit que rien ne pourra être écrit (lot 51, niveau 15)."""
        import os
        from django.core.management.base import CommandError
        avant, journal = self._devis(), self._activites()
        self.assertIn('rien ne pourra être écrit', self._jouer('--max', '1'))
        appels = (('--appliquer', '--sauvegarde', self.sauvegarde, '--ids', self._liste_relue(),
                   '--max', '1'),
                  ('--appliquer', '--sauvegarde', self.sauvegarde,
                   '--ids', ','.join(str(10 ** 6 + n) for n in range(148))))
        for args in appels:
            with self.subTest(args=args[:2]), self.assertRaises(CommandError) as refus:
                self._jouer(*args)
            self.assertIn("Rien n'a été écrit.", str(refus.exception))
            self.assertIn('plafond', str(refus.exception))
            self.assertNotEqual(refus.exception.returncode, 0)
        self.assertIn('148 devis', str(refus.exception))
        self.assertIn('plafond de 147', str(refus.exception))
        self.assertEqual(self._devis(), avant)
        self.assertEqual(self._activites(), journal)
        self.assertFalse(os.path.exists(self.sauvegarde))
        self.assertIn('devis montés au niveau 15 : 2', self._appliquer('--max', '2'))
        monte, journal = self._devis(), self._activites()
        for args in (('--max', '1'), ('--appliquer', '--ids', self._liste_relue(), '--max', '1')):
            with self.subTest(args=args), self.assertRaisesMessage(CommandError, 'plafond'):
                self._jouer('--retour-arriere', *args)
        self.assertEqual(self._devis(), monte)
        self.assertEqual(self._activites(), journal)
        self.assertIn("devis revenus à leur niveau d'avant : 2", self._ramener('--max', '2'))

    def test_max_au_dela_de_147_refuse_meme_demande(self):
        """Relecture lot 51, point 2 — D-ACAL-297 autorise 147 devis en tout : ``--max 500`` est
        refusé (à blanc comme à l'écriture), code non nul, rien d'écrit. Mutant : ``--max`` libre ⇒ rouge."""
        import os
        from django.core.management.base import CommandError
        avant, journal = self._devis(), self._activites()
        for args in (('--max', '500'), ('--appliquer', '--sauvegarde', self.sauvegarde, '--ids',
                                        self._liste_relue(), '--max', '148')):
            with self.subTest(args=args), self.assertRaises(CommandError) as refus:
                self._jouer(*args)
            self.assertIn('147', str(refus.exception))
            self.assertIn("Rien n'a été écrit.", str(refus.exception))
        self.assertEqual((self._devis(), self._activites()), (avant, journal))
        self.assertFalse(os.path.exists(self.sauvegarde))

    def test_plafond_compte_les_devis_deja_montes_toutes_societes(self):
        """Relecture lot 51, point 2 — plusieurs passages ne dépassent pas 147 au total : les devis
        déjà montés par la commande (toutes sociétés) comptent dans le plafond ; un devis de la liste
        déjà monté ne compte qu'une fois. Mutant : plafond sur la seule sélection ⇒ rouge."""
        from django.core.management.base import CommandError
        self.assertIn('devis montés au niveau 15 : 1', self._jouer(
            '--appliquer', '--sauvegarde', f'{self.dossier}/autre.json', '--ids', str(self.etranger.pk),
            '--max', '1', company=self.autre.pk))
        avant, journal = self._devis(), self._activites()
        a_blanc = self._jouer('--max', '2')
        self.assertIn('déjà montés par cette commande : 1', a_blanc)
        self.assertIn('rien ne pourra être écrit', a_blanc)
        with self.assertRaises(CommandError) as refus:
            self._appliquer('--max', '2')
        self.assertIn('déjà montés par cette commande : 1', str(refus.exception))
        self.assertEqual((self._devis(), self._activites()), (avant, journal))
        self.assertIn('devis montés au niveau 15 : 2', self._appliquer('--max', '3'))
        self.assertIn('rien à faire', self._appliquer('--max', '3'))  # E et X déjà montés : comptés une fois

    def test_trace_cite_la_decision_du_19_12(self):
        """Relecture lot 51, point 4 — la ligne d'historique de la montée cite la décision du
        fondateur du 19/12/2026 (147 devis au plus), en clair, sans numéro de décision."""
        from apps.ventes.models import DevisActivity
        self._appliquer()
        textes = set(DevisActivity.objects.filter(company=self.co).values_list('body', flat=True))
        self.assertEqual(len(textes), 1)
        self.assertIn('19/12/2026', textes.pop())

    def test_chatter_sans_code_interne_ni_nom_technique(self):
        """F3 : le commercial lit le chatter ; ni code interne (« ACAL2065 »), ni
        nom technique (``regles_calcul``, option ``--…``) dans le texte, à la
        montée comme au retour (mutant : texte d'avant ⇒ rouge)."""
        import re
        from apps.ventes.models import DevisActivity
        self._appliquer()
        self._ramener()
        textes = list(DevisActivity.objects.filter(company=self.co).values_list('body', flat=True))
        self.assertEqual(len(textes), 4)  # montée + retour de E et X
        for texte in textes:
            with self.subTest(texte=texte):
                self.assertTrue(texte)
                self.assertIsNone(re.search(r'[A-Z]{2,}-?\d+', texte))  # aucun code du type ACAL2065, D-ACAL-42
                self.assertIsNone(re.search(r'\w+_\w+', texte))  # aucun nom technique (regles_calcul…)
                self.assertNotIn('--', texte)
                self.assertNotIn('ACAL', texte)

    def test_dry_run_avec_appliquer_ou_retour_arriere_refuse_et_rien_n_est_ecrit(self):
        """Qui tape --dry-run se croit à blanc : combiné à --appliquer ou --retour-arriere,
        la commande refuse en clair et n'écrit rien (mutant : sans le refus ⇒ écriture ⇒ rouge)."""
        import os
        from django.core.management.base import CommandError
        avant, journal = self._devis(), self._activites()
        with self.assertRaisesMessage(CommandError, '--dry-run et --appliquer'):
            self._appliquer('--dry-run')
        self.assertEqual(self._devis(), avant)
        self.assertEqual(self._activites(), journal)
        self.assertFalse(os.path.exists(self.sauvegarde))
        self._appliquer()
        monte, journal = self._devis(), self._activites()
        with self.assertRaisesMessage(CommandError, '--dry-run et --retour-arriere'):
            self._jouer('--dry-run', '--retour-arriere', '--appliquer', '--sauvegarde', self.sauvegarde)
        self.assertEqual(self._devis(), monte)
        self.assertEqual(self._activites(), journal)

    def _troisieme_candidat(self):
        """E, X puis Y (envoyé, niveau 12) : X est le candidat du milieu."""
        devis = make_devis(self.co, self.user, self.client_devis, 'DEV-ACAL2065W-Y')
        Devis.objects.filter(pk=devis.pk).update(statut='envoye', regles_calcul=12)
        self.dev['Y'] = devis
        return self.dev['E'].pk, self.dev['X'].pk, devis.pk

    def _echec_pour(self, pk):
        """Fait lever l'écriture (après l'update, dans la transaction du devis) pour ``pk`` seulement."""
        from apps.ventes.management.commands import acal_dryrun_niveau_15_seul as commande
        vrai = commande._journaliser

        def journaliser(devis, *args):
            if devis.pk == pk:
                raise RuntimeError('panne provoquée')
            return vrai(devis, *args)
        return mock.patch.object(commande, '_journaliser', side_effect=journaliser)

    def test_echec_d_un_devis_isole_le_lot_continue_et_se_reprend(self):
        """Un devis qui échoue : sa transaction est annulée, la sauvegarde ne le dit
        pas monté, il est nommé, les autres montent, sortie non nulle ; relancer le
        reprend (mutant : sans l'isolement ⇒ le lot s'arrête ⇒ rouge)."""
        import json
        from django.core.management.base import CommandError
        e, x, y = self._troisieme_candidat()
        buf = StringIO()
        with self._echec_pour(x), self.assertRaisesMessage(CommandError, '1 devis en échec'):
            call_command('acal_dryrun_niveau_15_seul', '--company', str(self.co.pk), '--appliquer',
                         '--sauvegarde', self.sauvegarde, '--ids', f'{e},{x},{y}', stdout=buf)
        out = buf.getvalue()
        niveaux = dict(Devis.objects.filter(pk__in=[e, x, y]).values_list('pk', 'regles_calcul'))
        self.assertEqual(niveaux, {e: 15, x: 12, y: 15})  # rien d'à moitié écrit pour X
        self.assertEqual(sorted(a['devis_id'] for a in self._activites()), sorted([e, y]))
        with open(self.sauvegarde, encoding='utf-8') as fichier:
            entrees = json.load(fichier)['devis']
        self.assertIsNone(entrees[str(x)]['monte_le'])
        self.assertEqual(entrees[str(x)]['regles_calcul'], 12)
        self.assertIn(f'  devis {x} (expire) : ÉCHEC, rien n\'a été écrit pour ce devis (RuntimeError)', out)
        self.assertIn('devis montés au niveau 15 : 2', out)
        self.assertIn(f'devis en échec : 1 (identifiants internes : {x})', out)
        out = self._appliquer()  # reprise : le devis resté monte, les autres ne bougent plus
        self.assertIn('devis montés au niveau 15 : 1', out)
        self.assertEqual(Devis.objects.get(pk=x).regles_calcul, 15)
        self.assertNotIn('échec', out)
        # Retour arrière : même isolement
        buf = StringIO()
        with self._echec_pour(x), self.assertRaisesMessage(CommandError, '1 devis en échec'):
            call_command('acal_dryrun_niveau_15_seul', '--company', str(self.co.pk), '--retour-arriere',
                         '--appliquer', '--sauvegarde', self.sauvegarde, '--ids', f'{e},{x},{y}', stdout=buf)
        out = buf.getvalue()
        niveaux = dict(Devis.objects.filter(pk__in=[e, x, y]).values_list('pk', 'regles_calcul'))
        self.assertEqual(niveaux, {e: 12, x: 15, y: 12})
        self.assertIn(f'  devis {x} : ÉCHEC, rien n\'a été écrit pour ce devis (RuntimeError)', out)
        self.assertIn(f'devis en échec : 1 (identifiants internes : {x})', out)
        out = self._ramener()
        self.assertIn("devis revenus à leur niveau d'avant : 1", out)
        self.assertEqual(Devis.objects.get(pk=x).regles_calcul, 12)


class AcalNiveau15RenduReelTests(TestCase):
    """Reprise c — le VRAI rendu, aucun simulacre du moteur ni du rendu : la
    fonction de la page client ``/proposal`` (``build_quote_data`` avec
    ``_opts_quote_data_public`` du lien, ``public_views.py``) sur un devis
    ENVOYÉ au niveau 12 ancré sur 12 factures réelles. Monté par la commande,
    il rend et le moteur lit le niveau 15 (``regles_pose_reelle``) ; ramené par
    ``--retour-arriere``, il rend les MÊMES chiffres qu'à l'origine, champ par
    champ. Le réseau PVGIS est interdit (``pvgis_profils.sans_reseau``) et le
    test exige qu'aucun appel n'ait été refusé : ce rendu n'a besoin d'aucune
    donnée PVGIS, aucune fixture hors ligne n'entre en jeu. Temps figé
    (freezegun) pour les dates du document. Mutant : retour arrière sans
    écriture ⇒ rouge (niveau, puis ``regles_pose_reelle`` champ par champ)."""

    def setUp(self):
        import tempfile
        from apps.ventes.tests.test_adev50_cumul_25_ans_servi import devis_deux_options
        self.devis = devis_deux_options('acal2065r')  # envoyé, étude ancrée sur 12 factures
        Devis.objects.filter(pk=self.devis.pk).update(regles_calcul=12, date_envoi=timezone.now())
        self.dossier = tempfile.mkdtemp()
        self.addCleanup(__import__('shutil').rmtree, self.dossier, True)

    def _rendre(self):
        from apps.parametres import pvgis_profils
        from apps.ventes.models import ShareLink
        from apps.ventes.public_views import _opts_quote_data_public
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = Devis.objects.get(pk=self.devis.pk)
        lien = ShareLink.objects.filter(devis=devis).first() or ShareLink.objects.create(
            company=devis.company, devis=devis)
        with pvgis_profils.sans_reseau() as refus:
            rendu = build_quote_data(devis, _opts_quote_data_public(lien))
        self.assertEqual(refus, [])  # aucun appel PVGIS demandé : rien n'est venu d'un repli
        return rendu

    def _commande(self, *args):
        call_command('acal_dryrun_niveau_15_seul', '--company', str(self.devis.company_id), *args,
                     '--sauvegarde', f'{self.dossier}/sauvegarde.json', '--ids', str(self.devis.pk),
                     stdout=StringIO())

    def test_monte_puis_ramene_rend_les_memes_chiffres(self):
        from freezegun import freeze_time
        with freeze_time('2026-12-15T10:00:00+01:00'):
            origine = self._rendre()
            self.assertNotIn('regles_pose_reelle', origine)
            self.assertTrue(origine.get('cashflow_avec'))  # de vrais chiffres, pas un rendu vide
            self._commande('--appliquer')
            self.assertEqual(Devis.objects.get(pk=self.devis.pk).regles_calcul, 15)
            monte = self._rendre()
            self.assertIs(monte.get('regles_pose_reelle'), True)  # niveau 15 lu par le moteur
            self._commande('--retour-arriere', '--appliquer')
            self.assertEqual(Devis.objects.get(pk=self.devis.pk).regles_calcul, 12)
            ramene = self._rendre()
        self.assertEqual(sorted(ramene), sorted(origine))
        for cle in origine:
            with self.subTest(champ=cle):
                self.assertEqual(ramene[cle], origine[cle])

    def test_a_blanc_vrai_rendu_drapeaux_seuls_meme_rendu(self):
        """N1, vrai moteur (réécrit le test B1 qui comptait ce devis « change »
        par ``regles_pose_reelle``) : à blanc, ce devis envoyé au niveau 12 rend
        ses trois sorties ; le texte de ses deux documents et sa page publique,
        synthèse (facture « après ») comprise, sont les mêmes au niveau 15 :
        seuls des drapeaux internes bougent, il est « même rendu », jamais
        « change ». Les rendus comparés sont réels (texte non vide, référence
        lue, synthèse calculée). Rien n'est écrit."""
        from freezegun import freeze_time

        from apps.parametres import pvgis_profils
        from apps.ventes.management.commands import acal_dryrun_niveau_15_seul as commande
        self._rendre()  # lien public créé, comme la page client
        avant = list(Devis.objects.filter(pk=self.devis.pk).values())
        buf = StringIO()
        with freeze_time('2026-12-15T10:00:00+01:00'):
            call_command('acal_dryrun_niveau_15_seul', '--company', str(self.devis.company_id), stdout=buf)
            devis = Devis.objects.get(pk=self.devis.pk)
            with pvgis_profils.sans_reseau():
                sorties = {libelle: commande.rendre_sortie(devis, libelle, options)
                           for libelle, options in commande.options_des_sorties(devis)}
        out = buf.getvalue()
        self.assertEqual(list(Devis.objects.filter(pk=self.devis.pk).values()), avant)
        self.assertIn('rendus comparés : 1 ; identiques : 0 ; changent : 0 ; rendu impossible : 0 ; '
                      'impossible sans PVGIS : 0 ; rendu incomplet (écriture avalée) : 0', out)
        ligne = next(x for x in out.splitlines() if x.startswith(f'  devis {self.devis.pk} '))
        self.assertIn(': même rendu (drapeaux internes seuls : ', ligne)
        self.assertIn('regles_pose_reelle', ligne)
        self.assertIn(f'{MEME_RENDU} : 1 (', out)
        for libelle in commande.SORTIES[:2]:  # vrai texte de document, pas un rendu vide
            with self.subTest(libelle):
                _, texte = sorties[libelle]
                self.assertGreater(sum(texte.values()), 20)
                self.assertTrue(any(self.devis.reference in fragment for fragment in texte))
        valeurs, _ = sorties['page publique']
        self.assertTrue(valeurs['rendu_synthese'])  # facture « après » calculée, donc comparée


class AcalNiveau15EmpreinteTests(TestCase):
    """R2 (choix le plus sûr, À CONFIRMER PAR LE FONDATEUR) — le niveau de
    règles entre dans l'empreinte visible (``modifiabilite.empreinte_visible``,
    clé ``regles``) : une page client lue au niveau 12, puis le devis monté à 15
    par la commande, l'acceptation avec l'ancienne empreinte reçoit le refus
    EXISTANT 409 ``empreinte_perimee`` (« rechargez la page ») et rien n'est
    écrit ; relue, elle réussit. Conséquence assumée : l'empreinte de TOUS les
    devis change une fois au déploiement (une page ouverte à ce moment reçoit
    ce refus une fois). La preuve de signature (``DevisSignature.content_hash``,
    ``verifier_contenu``) ne dépend pas de cette empreinte. Mutant : retirer la
    clé ``regles`` ⇒ rouge. Même devis que ADEV51 (lecture et acceptation
    publiques réelles)."""

    def setUp(self):
        import tempfile
        from apps.ventes.tests.test_adev51_empreinte_signature import EmpreinteSignatureTests
        EmpreinteSignatureTests.setUp(self)
        Devis.objects.filter(pk=self.devis.pk).update(regles_calcul=12)
        self.dossier = tempfile.mkdtemp()
        self.addCleanup(__import__('shutil').rmtree, self.dossier, True)

    def _lire(self):
        from apps.ventes.tests.test_adev51_empreinte_signature import EmpreinteSignatureTests
        return EmpreinteSignatureTests._lire(self)

    def _signer(self, empreinte=None):
        from apps.ventes.tests.test_adev51_empreinte_signature import EmpreinteSignatureTests
        return EmpreinteSignatureTests._signer(self, empreinte)

    def _refus_existant_rien_ecrit(self, resp):
        from apps.ventes.domain.modifiabilite import EMPREINTE_PERIMEE
        from apps.ventes.tests.test_adev51_empreinte_signature import EmpreinteSignatureTests
        EmpreinteSignatureTests._assert_rien_ecrit(self, resp)  # 409, contrat mot pour mot, rien d'écrit
        self.assertEqual(resp.data['detail'], EMPREINTE_PERIMEE)
        self.assertIn('rechargez la page', resp.data['detail'])

    def _commande(self, *args):
        call_command('acal_dryrun_niveau_15_seul', '--company', str(self.company.pk), *args,
                     '--sauvegarde', f'{self.dossier}/sauvegarde.json', '--ids', str(self.devis.pk),
                     stdout=StringIO())

    def _niveau(self):
        return Devis.objects.get(pk=self.devis.pk).regles_calcul

    def test_page_lue_au_12_montee_a_15_refus_puis_relue_acceptee(self):
        lue_12 = self._lire()['empreinte_contenu']
        self._commande('--appliquer')
        self.assertEqual(self._niveau(), 15)
        self._refus_existant_rien_ecrit(self._signer(lue_12))  # (i) anciens chiffres jamais acceptés
        lue_15 = self._lire()['empreinte_contenu']
        self.assertNotEqual(lue_15, lue_12)
        resp = self._signer(lue_15)  # (ii) après rechargement : acceptée
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(Devis.objects.get(pk=self.devis.pk).statut, Devis.Statut.ACCEPTE)
        signature = DevisSignature.objects.get(devis=self.devis)
        intacte, _version = signature.verifier_contenu()
        self.assertIs(intacte, True)  # la preuve de signature reste vérifiable

    def test_page_lue_au_15_retour_arriere_refus_puis_relue_acceptee(self):
        self._commande('--appliquer')
        lue_15 = self._lire()['empreinte_contenu']
        self._commande('--retour-arriere', '--appliquer')
        self.assertEqual(self._niveau(), 12)
        self._refus_existant_rien_ecrit(self._signer(lue_15))
        resp = self._signer(self._lire()['empreinte_contenu'])
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_devis_jamais_monte_empreinte_stable_changee_une_fois_au_deploiement(self):
        """(iii) Même contenu, jamais monté : l'empreinte est stable d'une lecture
        à l'autre et la page sert celle de l'acceptation ; elle n'est PAS celle
        d'avant R2 (clé ``regles`` ajoutée) : changement unique au déploiement."""
        import hashlib
        import json
        from apps.ventes.domain.modifiabilite import empreinte_contenu_signable, empreinte_visible
        contenu = empreinte_visible(self.devis)
        self.assertEqual(contenu['regles'], 12)
        lue = self._lire()['empreinte_contenu']
        self.assertEqual(lue, empreinte_contenu_signable(self.devis))
        self.assertEqual(self._lire()['empreinte_contenu'], lue)
        sans_niveau = json.dumps({c: v for c, v in contenu.items() if c != 'regles'},
                                 sort_keys=True, ensure_ascii=False, default=str)
        self.assertNotEqual(lue, hashlib.sha256(sans_niveau.encode('utf-8')).hexdigest())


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


class AcalNiveau15SansOnduleurTests(TestCase):
    """Un devis envoyé sans onduleur (le VRAI moteur refuse son document à
    options) au milieu de deux autres : à blanc, il est nommé « écarté », les
    deux autres sont rendus, il est compté et jamais proposé à --appliquer ;
    passé dans --ids, --appliquer le refuse en clair sans rien écrire. Mutant :
    l'exception relancée ⇒ la liste s'arrête ⇒ rouge."""

    def setUp(self):
        import tempfile
        from apps.parametres.models_tariff import TariffSettings
        from apps.ventes.models import LigneDevis
        self.co = make_company('acal2065o')
        TariffSettings.get(self.co)  # réglages présents : le rendu n'a rien à créer
        user, client = make_user(self.co), make_client(self.co)
        self.e, self.x, self.y = (make_devis(self.co, user, client, f'DEV-ACAL2065O-{n}') for n in 'EXY')
        Devis.objects.filter(pk__in=[self.e.pk, self.x.pk, self.y.pk]).update(regles_calcul=12)
        LigneDevis.objects.filter(devis=self.x, designation__startswith='Onduleur').delete()
        self.dossier = tempfile.mkdtemp()
        self.addCleanup(__import__('shutil').rmtree, self.dossier, True)

    def test_a_blanc_ecarte_nomme_compte_et_jamais_propose(self):
        buf = StringIO()
        call_command('acal_dryrun_niveau_15_seul', '--company', str(self.co.pk), stdout=buf)
        out = buf.getvalue()
        self.assertIn(f"  devis {self.x.pk} (réf. DEV-ACAL2065O-X, envoye, niveau 12) : écarté : aucune option ne "
                      "contient d'onduleur, le document à options ne se rend pas\n", out)
        self.assertIn('rendus comparés : 3 ;', out)
        self.assertIn('rendu impossible : 1 ;', out)
        self.assertIn("devis écartés (aucune option ne contient d'onduleur) : 1\n", out)
        self.assertNotIn('ValueError', out)
        self.assertNotIn('Client', out)  # aucun nom de client
        for ligne in out.splitlines():
            if '--appliquer --ids' in ligne:
                ids = ligne.rsplit(' ', 1)[1].split(',')
                self.assertNotIn(str(self.x.pk), ids)
        self.assertIn(f'pour monter toute la LISTE relue : --appliquer --ids {self.e.pk},{self.y.pk}\n', out)

    def test_a_blanc_au_dela_du_plafond_liste_complete_rien_ne_pourra_etre_ecrit(self):
        """Lot 51, niveau 15 (copie : 161 devis pour un plafond de 147) — à blanc, la commande rend
        TOUJOURS la liste complète, puis dit « au-delà du plafond : rien ne pourra être écrit » ; seul
        --appliquer est bloqué. Le plafond se compte sur la liste à écrire, sans les écartés : 3
        candidats dont 1 écarté sous un plafond de 2 ⇒ aucun dépassement. Mutants : refus à blanc ⇒
        rouge ; plafond sur les candidats ⇒ rouge."""
        def a_blanc(plafond):
            buf = StringIO()
            call_command('acal_dryrun_niveau_15_seul', '--company', str(self.co.pk), '--max', plafond, stdout=buf)
            return buf.getvalue()
        avant = list(Devis.objects.filter(company=self.co).order_by('pk').values())
        out = a_blanc('1')
        self.assertIn(f'pour monter toute la LISTE relue : --appliquer --ids {self.e.pk},{self.y.pk}\n', out)
        self.assertIn('au-delà du plafond : 2 devis à écrire (déjà montés par cette commande : 0) pour un plafond '
                      'de 1 ; rien ne pourra être écrit', out)
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 2'))
        self.assertNotIn('au-delà du plafond', a_blanc('2'))  # l'écarté ne compte pas
        self.assertEqual(list(Devis.objects.filter(company=self.co).order_by('pk').values()), avant)

    def test_marche_non_renseigne_reste_dans_la_liste(self):
        """Lot 51, niveau 15, point 2 — aucun filtre sur le marché : un devis envoyé dont le marché
        n'est pas renseigné est candidat et listé comme les autres (jamais retiré du compte).
        Mutant : exclure le marché vide ⇒ rouge."""
        Devis.objects.filter(pk=self.y.pk).update(mode_installation='')
        buf = StringIO()
        call_command('acal_dryrun_niveau_15_seul', '--company', str(self.co.pk), stdout=buf)
        self.assertIn(f'pour monter toute la LISTE relue : --appliquer --ids {self.e.pk},{self.y.pk}\n',
                      buf.getvalue())

    def test_appliquer_refuse_un_ecarte_sans_rien_ecrire(self):
        from django.core.management.base import CommandError
        avant = list(Devis.objects.filter(company=self.co).order_by('pk').values())
        sauvegarde = f'{self.dossier}/sauvegarde.json'
        with self.assertRaises(CommandError) as refus:
            call_command('acal_dryrun_niveau_15_seul', '--company', str(self.co.pk), '--appliquer',
                         '--sauvegarde', sauvegarde, '--ids', f'{self.e.pk},{self.x.pk},{self.y.pk}',
                         stdout=StringIO())
        texte = str(refus.exception)
        self.assertIn(f"devis {self.x.pk} : écarté : aucune option ne contient d'onduleur", texte)
        self.assertIn("Rien n'a été écrit.", texte)
        self.assertNotIn('ValueError', texte)
        self.assertEqual(list(Devis.objects.filter(company=self.co).order_by('pk').values()), avant)
        self.assertFalse(__import__('os').path.exists(sauvegarde))
