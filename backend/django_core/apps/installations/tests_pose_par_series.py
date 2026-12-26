"""ACHT1984 (D-CHL5-64) — « Consommé » : la quantité des panneaux et des
onduleurs vient des numéros de série relevés. Sans base (le chemin réel est
dans ``tests_field_capture.TestConsommation``)."""
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from apps.installations import field_capture, field_sync, intervention_pdf, pose_par_series

ACTUELLE = 50  # l'intervention ouverte


def _series(n, intervention=ACTUELLE):
    return [{'intervention': intervention}] * n


def _ligne(pk=1, article=7, prevue=216, utilisee=0, source='saisie', **champs):
    return SimpleNamespace(**{
        'id': pk, 'pk': pk, 'produit_id': article, 'produit': None, 'designation': 'Panneau 710 W',
        'quantite_prevue': Decimal(prevue), 'quantite_utilisee': Decimal(utilisee),
        'quantite_source': source, 'variance': Decimal(utilisee) - Decimal(prevue),
        'justification': '', 'justification_memo_id': None, 'hors_nomenclature': False, **champs})


def _passage(intervention, quantite, source, produit=7):
    return {'consommation__intervention_id': intervention, 'produit_id': produit,
            'quantite_source': source, 't': Decimal(quantite)}


class CompteSansBaseTests(SimpleTestCase):
    def _quantites(self, series, passages=(), lignes=None):
        lignes = lignes or [_ligne()]
        return pose_par_series.quantites(lignes, {7: series}, passages)

    def test_96_series_donnent_96_sans_saisie(self):
        self.assertEqual(self._quantites(_series(96)), {1: 96})

    def test_une_serie_ajoutee_ou_retiree_change_la_quantite(self):
        self.assertEqual(self._quantites(_series(97)), {1: 97})
        self.assertEqual(self._quantites(_series(95)), {1: 95})

    def test_deuxieme_passage_ne_compte_que_les_series_relevees_depuis(self):
        premier = _passage(41, 96, 'series')
        self.assertEqual(self._quantites(_series(96, 41) + _series(120), [premier]), {1: 120})
        self.assertEqual(self._quantites(_series(96, 41), [premier]), {1: 0})
        # Une série retirée après la validation ne rend jamais une quantité négative.
        self.assertEqual(self._quantites(_series(90, 41), [premier]), {1: 0})

    def test_premier_passage_saisi_a_la_main(self):
        # 96 saisis sans numéro : les 120 relevés depuis comptent tous.
        self.assertEqual(self._quantites(_series(120), [_passage(41, 96, 'saisie')]), {1: 120})
        # 96 saisis dont 40 relevés : ces 40 sont déjà comptés.
        self.assertEqual(
            self._quantites(_series(40, 41) + _series(50), [_passage(41, 96, 'saisie')]), {1: 50})
        # Tout le chantier déjà sorti à la main : jamais une seconde sortie.
        self.assertEqual(self._quantites(_series(216), [_passage(41, 216, 'saisie')]), {1: 0})

    def test_plus_de_series_que_le_prevu_se_dit(self):
        self.assertEqual(self._quantites(_series(218)), {1: 218})

    def test_deux_lignes_d_un_article_se_partagent_les_series(self):
        lignes = [_ligne(1, prevue=100), _ligne(2, prevue=116)]
        self.assertEqual(self._quantites(_series(120), lignes=lignes), {1: 100, 2: 20})
        self.assertEqual(self._quantites(_series(220), lignes=lignes), {1: 100, 2: 120})

    def test_un_genre_sans_serie_reste_saisi(self):
        self.assertEqual(pose_par_series.quantites([_ligne()], {}, []), {})


class SuiviSansBaseTests(SimpleTestCase):
    """``suivre`` : ce qui s'écrit, et ce qui se dit."""

    def _suivre(self, ligne, series):
        cons = SimpleNamespace(pk=3, intervention=SimpleNamespace(installation=SimpleNamespace(pk=1)))
        with mock.patch.object(pose_par_series, '_lignes', return_value=[ligne]), \
                mock.patch.object(pose_par_series, '_passages_valides', return_value=[]), \
                mock.patch('apps.installations.selectors_lot.series_suivies', return_value=series), \
                mock.patch.object(pose_par_series, '_ecrire', return_value=1) as ecrire, \
                mock.patch('apps.installations.intervention_activity.log_note') as note:
            pose_par_series.suivre(cons)
        return [c.args[1:] for c in ecrire.call_args_list], [c.args[2] for c in note.call_args_list]

    def test_les_series_remplissent_la_ligne(self):
        self.assertEqual(self._suivre(_ligne(), {7: _series(96)}), ([(96, 'series')], []))

    def test_une_saisie_remplacee_laisse_une_trace(self):
        ecrits, notes = self._suivre(_ligne(utilisee=100), {7: _series(96)})
        self.assertEqual(ecrits, [(96, 'series')])
        self.assertEqual(len(notes), 1)
        self.assertIn('100', notes[0])
        self.assertIn('96', notes[0])

    def test_rien_ne_s_ecrit_quand_rien_ne_change(self):
        self.assertEqual(self._suivre(_ligne(utilisee=96, source='series'), {7: _series(96)}), ([], []))
        self.assertEqual(self._suivre(_ligne(utilisee=7), {}), ([], []))

    def test_plus_aucune_serie_la_ligne_redevient_a_saisir(self):
        self.assertEqual(
            self._suivre(_ligne(utilisee=96, source='series'), {}), ([(0, 'saisie')], []))


class LigneSuivieSansBaseTests(SimpleTestCase):
    def test_justification(self):
        """Une pose en plusieurs passages est normale ; un dépassement s'explique."""
        for utilisee, source, attendu in (
                (96, 'series', False), (218, 'series', True), (96, 'saisie', True), (216, 'saisie', False)):
            with self.subTest(utilisee=utilisee, source=source):
                self.assertIs(field_capture.ligne_needs_justification(
                    _ligne(utilisee=utilisee, source=source)), attendu)

    def _op(self, ligne, **payload):
        ligne.save = mock.Mock()
        cons = SimpleNamespace(valide=False, lignes=mock.Mock(
            filter=lambda **k: SimpleNamespace(first=lambda: ligne)))
        with mock.patch.object(field_sync, '_intervention'), \
                mock.patch.object(field_capture, 'ensure_consommation', return_value=cons), \
                mock.patch('apps.offlinesync.conflicts.detecter', return_value=False), \
                mock.patch.object(field_sync.texte_libre, 'ecrire', return_value=True), \
                mock.patch('apps.installations.auteurs_textes.noter_retouche'):
            return field_sync._h_consommation_ligne(None, None, {'ligne': 1, **payload})

    def test_saisie_hors_ligne_sur_une_ligne_suivie_revient_en_conflit(self):
        ligne = _ligne(utilisee=96, source='series')
        with self.assertRaises(field_sync.FieldOpConflit) as refus:
            self._op(ligne, quantite_utilisee='100', justification='deux de plus')
        self.assertIn('numéros de série', refus.exception.detail)
        self.assertEqual(refus.exception.valeur_serveur, {'ligne': 1, 'quantite_utilisee': '96'})
        ligne.save.assert_not_called()
        self.assertEqual(ligne.quantite_utilisee, 96)

    def test_quantite_egale_ou_justification_seule_acceptee(self):
        self.assertEqual(
            self._op(_ligne(utilisee=96, source='series'), quantite_utilisee='96'),
            {'ligne': 1, 'quantite_utilisee': '96', 'quantite_source': 'series'})
        ligne = _ligne(utilisee=218, source='series')
        self._op(ligne, justification='deux de rechange')
        self.assertEqual(ligne.justification, 'deux de rechange')

    def test_saisie_en_ligne_refusee_au_champ(self):
        from core.conflit_etat import ConflitEtat
        ligne = _ligne(utilisee=96, source='series')
        with self.assertRaises(ConflitEtat) as refus:
            pose_par_series.quantite_acceptee(ligne, Decimal('100'))
        self.assertIn('numéros de série', str(refus.exception.detail['quantite_utilisee']))
        self.assertEqual(pose_par_series.quantite_acceptee(ligne, Decimal('96')), 96)
        self.assertEqual(pose_par_series.quantite_acceptee(_ligne(), Decimal('100')), 100)

    def test_ligne_saisie_inchangee(self):
        self.assertEqual(self._op(_ligne(), quantite_utilisee='3')['quantite_utilisee'], '3')

    def test_meme_quantite_sur_les_trois_lectures(self):
        """Bureau, page du client, compte rendu : la quantité validée, telle quelle."""
        produit = SimpleNamespace(pk=7, nom='Panneau 710 W', role_devis='panneau', categorie=None)
        ligne = _ligne(utilisee=96, source='series', produit=produit)
        iv = SimpleNamespace(installation=SimpleNamespace(bom=[]), consommation=SimpleNamespace(
            valide=True, lignes=SimpleNamespace(select_related=lambda *a: [ligne])))
        with mock.patch('apps.installations.selectors_lot.poses_au_plus', return_value={7: 95}):
            for public in (True, False):
                servi = intervention_pdf._consommation_payload(iv, public=public)
                self.assertEqual([li['quantite_utilisee'] for li in servi], [96])

    def test_un_appareil_sans_numero_s_ajoute_avec_une_justification(self):
        """D-CHL5-86 — refus au champ sans texte ; un article non compté sur
        ses séries s'ajoute comme avant."""
        from rest_framework.exceptions import ValidationError
        suivi = True
        cons = SimpleNamespace(lignes=mock.Mock(
            filter=lambda **k: SimpleNamespace(exists=lambda: suivi)))
        with self.assertRaises(ValidationError) as refus:
            pose_par_series.justification_exigee(cons, object(), '  ')
        self.assertIn('Justification obligatoire', str(refus.exception.detail['justification']))
        self.assertEqual(
            pose_par_series.justification_exigee(cons, object(), 'étiquette arrachée'), 'étiquette arrachée')
        pose_par_series.justification_exigee(cons, None, '')
        suivi = False
        pose_par_series.justification_exigee(cons, object(), '')

    def test_sans_numero_dit_au_client_en_un_seul_nombre(self):
        """96 numéros et 2 appareils sans numéro : le client lit 98, le bureau
        lit les deux lignes et la justification."""
        produit = SimpleNamespace(pk=7, nom='Panneau 710 W', role_devis='panneau', categorie=None)
        lignes = [_ligne(utilisee=96, source='series', produit=produit),
                  _ligne(2, prevue=0, utilisee=2, produit=produit, hors_nomenclature=True,
                         justification='étiquette arrachée')]
        iv = SimpleNamespace(installation=SimpleNamespace(bom=[]), consommation=SimpleNamespace(
            valide=True, lignes=SimpleNamespace(select_related=lambda *a: lignes)))
        with mock.patch('apps.installations.selectors_lot.poses_au_plus', return_value={7: 96}):
            client = intervention_pdf._consommation_payload(iv, public=True)
            bureau = intervention_pdf._consommation_payload(iv)
        self.assertEqual([li['quantite_utilisee'] for li in client], [98])
        self.assertEqual([li['quantite_utilisee'] for li in bureau], [96, 2])
        self.assertEqual(bureau[1]['justification'], 'étiquette arrachée')
