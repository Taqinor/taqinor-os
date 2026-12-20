"""ACAL2059 (étape 1) — la commande à blanc ``acal_dryrun_pdf_lot10``.

Nouveau fichier car : la commande est neuve et aucun module ``test*dryrun*``
n'existe (plan, ACAL2059). Le builder et les deux rendus HTML sont doublés ;
les doublures HTML lisent la marque par le VRAI lecteur
(``ci.onepage.pdf_historique_lot10``). Mutants : retirer ``set_rollback`` / la
transaction ⇒ l'instantané bouge ; lister un signé ⇒ rouge ; ne pas retirer la
marque ⇒ liste vide.
"""
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from apps.ventes.models import Devis, DevisSignature
from apps.ventes.tests.test_l_niv_niveau import make_client, make_company, make_devis, make_user

MODULE = 'apps.ventes.management.commands.acal_dryrun_pdf_lot10'
MARQUE = {'regles_pdf_historique_lot10': True, 'facture_mensuelle': 900}


def faux_builder(devis, opts):
    """La charge utile, avec le VRAI drapeau de rendu du builder (``drapeau_pdf_lot10_rendu``)."""
    from apps.ventes.quote_engine.ci.onepage import drapeau_pdf_lot10_rendu
    if devis.reference.endswith('-B'):
        raise ValueError('illisible')
    data = {'etude': dict(devis.etude_params or {}), 'pdf_mode': opts.get('pdf_mode'),
            'client_addr': 'rue X', 'client_phone': '0600000000', 'client_city': 'Ville'}
    return {**data, **drapeau_pdf_lot10_rendu(devis, data)}


def _historique(data):
    from apps.ventes.quote_engine.ci.onepage import pdf_historique_lot10
    return pdf_historique_lot10(data.get('etude'), bool(data.get('pdf_lot10_neuf')))


def faux_une_page(data):
    """Adresse et téléphone par les vrais formats ; un montant identique des deux côtés."""
    from apps.ventes.quote_engine.ci.onepage import adresse, telephone
    hist = _historique(data)
    return (f'<p>adresse et téléphone : {adresse("rue X", "Ville", hist)}</p>'
            f'<p>{telephone("0600000000", None, hist)}</p><p>Total 12 500,00 MAD</p>')


def faux_agricole(data, neuf='<p>niveau 30 m, à confirmer</p>'):
    return '<ul>niveau 30 m</ul><ul>niveau</ul>' if _historique(data) else neuf


def faux_agricole_chiffre(data):
    return faux_agricole(data, neuf='<p>niveau 40 m, à confirmer</p>')


def builder_qui_ecrit(devis, opts):
    Devis.objects.filter(pk=devis.pk).update(etude_params={}, statut='brouillon')
    DevisSignature.objects.filter(company=devis.company).delete()
    return faux_builder(devis, opts)


class AcalDryrunPdfLot10Tests(TestCase):
    def setUp(self):
        self.co = make_company('acal2059')
        user, client = make_user(self.co), make_client(self.co)
        self.a, self.b, self.g, self.s, self.c = (
            make_devis(self.co, user, client, f'DEV-ACAL2059-{n}') for n in 'ABGSC')
        Devis.objects.filter(pk__in=[self.a.pk, self.b.pk, self.g.pk, self.s.pk]).update(etude_params=MARQUE)
        Devis.objects.filter(pk=self.c.pk).update(etude_params={'facture_mensuelle': 900})
        Devis.objects.filter(pk=self.g.pk).update(mode_installation='agricole')
        Devis.objects.filter(pk=self.s.pk).update(statut='accepte')
        DevisSignature.objects.create(company=self.co, devis=self.s, signataire_nom='Signataire',
                                      consentement_explicite=True, signed_at=timezone.now())

    def _instantane(self):
        return (list(Devis.objects.filter(company=self.co).order_by('pk').values()),
                list(DevisSignature.objects.filter(company=self.co).order_by('pk').values()))

    def _jouer(self, *args, builder=faux_builder, une_page=faux_une_page, agricole=faux_agricole):
        buf = StringIO()
        with mock.patch('apps.ventes.quote_engine.builder.build_quote_data', side_effect=builder) as faux, \
                mock.patch(f'{MODULE}.html_une_page', side_effect=une_page), \
                mock.patch(f'{MODULE}.html_agricole', side_effect=agricole):
            call_command('acal_dryrun_pdf_lot10', '--company', str(self.co.pk), *args, stdout=buf)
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
        self.assertIn('signés électroniquement, jamais candidats (intouchés) : 1\n  par statut : accepte 1', out)

    def test_compte_sur_un_petit_jeu(self):
        out, _ = self._jouer('--detail')
        self.assertIn('périmètre : 5 devis ; hors de la tâche : 1', out)
        self.assertIn('candidats non signés : 3\n  par statut : envoye 3', out)
        self.assertIn('rendus comparés : 3 ; identiques : 0 ; changent : 2 ; rendu impossible : 1', out)
        self.assertIn(f'devis {self.a.pk} (réf. DEV-ACAL2059-A, société {self.co.pk}, envoye, niveau 15) : '
                      'document une-page (adresse, téléphone)\n', out)
        self.assertIn(f'devis {self.g.pk} (réf. DEV-ACAL2059-G, société {self.co.pk}, envoye, niveau 15) : '
                      'document une-page (adresse, téléphone), '
                      "document agricole complet (liste du point d'eau)\n", out)
        self.assertIn(
            f'devis {self.b.pk} (réf. DEV-ACAL2059-B, société {self.co.pk}, envoye, niveau 15) : ValueError', out)
        self.assertIn("figures qui bougent (nombre de devis) : document une-page (adresse, téléphone) 2, "
                      "document agricole complet (liste du point d'eau) 1", out)
        self.assertNotIn(f'devis {self.c.pk} ', out)
        self.assertNotIn('rue X', out)  # jamais la donnée personnelle
        self.assertNotIn('0600000000', out)
        self.assertNotIn('reçus', out)  # ni le contenu du document
        self.assertNotIn('LNIV', out)  # ni le nom du client
        self.assertIn(f'  devis {self.a.pk} (réf. DEV-ACAL2059-A, société {self.co.pk}, envoye, niveau 15) : '
                      'texte seul\n', out)
        self.assertIn('au total : texte seul 2 devis ; chiffre changé 0 devis\n'
                      'TEXTE SEUL : aucun chiffre ne bouge, seuls le texte et la mise en page changent', out)
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 2'))

    def test_chiffre_change_dit_par_devis_et_au_total(self):
        """ACAL2059 (étape 2, la liste n'est appliquée sans être remontrée que si aucun chiffre ne
        bouge) — un nombre lu qui change est nommé « chiffre changé : avant -> après » pour son
        devis et compté au total ; le téléphone mis en forme n'est jamais un chiffre changé
        (mutant : ne plus écarter le téléphone ⇒ A « chiffre changé », rouge)."""
        out, _ = self._jouer(agricole=faux_agricole_chiffre)
        self.assertIn(f'  devis {self.a.pk} (réf. DEV-ACAL2059-A, société {self.co.pk}, envoye, niveau 15) : '
                      'texte seul\n', out)
        self.assertIn(f'  devis {self.g.pk} (réf. DEV-ACAL2059-G, société {self.co.pk}, envoye, niveau 15) : '
                      'chiffre changé : 30 -> 40\n', out)
        self.assertIn('au total : texte seul 1 devis ; chiffre changé 1 devis\n'
                      'CHIFFRE CHANGÉ dans 1 devis : la liste est à montrer avant tout retrait de la marque', out)
        self.assertNotIn('0600000000', out)

    def test_texte_seul_sous_reserve_si_un_devis_n_est_pas_evalue(self):
        """Relecture lot 51, point 3 — « texte seul » ne se conclut jamais sans réserve quand un devis
        est impossible, incomplet ou coupé par --limit. Mutant : verdict sur les seuls « changent » ⇒ rouge."""
        sans_reserve = 'TEXTE SEUL : aucun chiffre ne bouge, seuls le texte et la mise en page changent'
        out, _ = self._jouer()  # B : rendu impossible
        self.assertIn(sans_reserve + ' — SOUS RÉSERVE : 1 devis non évalué(s) (rendu impossible : 1) ; '
                      'aucune conclusion pour eux\n', out)
        out, _ = self._jouer('--limit', '1')
        self.assertIn('SOUS RÉSERVE : 2 devis non évalué(s) (non rendus (--limit) : 2)', out)
        out, _ = self._jouer('--ids', str(self.a.pk))  # tout évalué : verdict net
        self.assertIn(sans_reserve + '\n', out)

    def test_ids(self):
        out, _ = self._jouer('--ids', f'{self.c.pk},{self.s.pk}')
        self.assertIn('candidats non signés : 0', out)
        self.assertTrue(out.rstrip().endswith('LISTE VIDE'))

    def test_option_dry_run_acceptee_sans_effet(self):
        """ACAL2071 — ``--dry-run`` tapé : même liste, rien d'écrit (la commande est à blanc de toute façon)."""
        avant = self._instantane()
        out, _ = self._jouer('--dry-run')
        self.assertEqual(out, self._jouer()[0])
        self.assertTrue(out.rstrip().endswith('LISTE NON VIDE : 2'))
        self.assertEqual(self._instantane(), avant)

    def test_identique_compte_jamais_liste(self):
        """Clause « les devis inchangés sont COMPTÉS » : une-page identique avec ou
        sans la marque ⇒ A compté « identique », absent de la liste (mutant : un
        identique rangé avec ceux qui changent ⇒ rouge)."""
        out, _ = self._jouer(une_page=lambda data: '<p>toujours le même</p>')
        self.assertIn('rendus comparés : 3 ; identiques : 1 ; changent : 1 ; rendu impossible : 1', out)
        self.assertNotIn(f'devis {self.a.pk} (réf.', out)
        self.assertIn(f'devis {self.g.pk} (réf. DEV-ACAL2059-G', out)

    def test_autre_societe_jamais_lue_avec_company(self):
        """Multi-société : avec ``--company``, le devis marqué d'une autre société
        n'est ni compté, ni rendu, ni listé (mutant : filtre société retiré ⇒ rouge)."""
        autre = make_company('acal2059x')
        x = make_devis(autre, make_user(autre), make_client(autre), 'DEV-ACAL2059-X')
        Devis.objects.filter(pk=x.pk).update(etude_params=MARQUE)
        out, faux = self._jouer()
        self.assertIn('périmètre : 5 devis ; hors de la tâche : 1', out)
        self.assertNotIn('DEV-ACAL2059-X', out)
        self.assertNotIn(x.pk, {appel.args[0].pk for appel in faux.call_args_list})
