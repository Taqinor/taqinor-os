"""CALX330 — l'annexe « hypothèses, sources et omissions » du rapport.

Ce qui est prouvé ici :

* une perte ``source: null`` apparaît dans la table des hypothèses avec
  « source non renseignée » (le MÊME texte que ``note_calcul``) ; une
  source connue est traduite (glossaire partagé) ;
* la cascade prime sur la liste plate quand les deux existent (même
  préférence que la section ``pertes``, CALX300) ; une étape OMISE de la
  cascade n'entre PAS dans les hypothèses employées ;
* une grandeur OMISE (``entrees_exigees`` manquant à une section du
  contrat) apparaît dans la table « non calculé » avec le motif de la
  section propriétaire — le même texte qu'elle imprime déjà à sa place ;
* les deux tables sont DISJOINTES : aucune grandeur des deux à la fois ;
* aucun mot de montant dans le rendu ;
* dans le rapport assemblé, la section passe par ce rédacteur et sa
  feuille est posée dans le ``<head>``.

Run :
    cd backend/django_core
    python -m pytest apps/calepinage/tests/test_calx330_annexe_hypotheses.py -q
"""
import copy
import json
import pathlib
import re
import unittest
from html import escape
from types import SimpleNamespace

from apps.calepinage.services.rapport import (
    construire_rapport, html_de_rapport, sections_declarees,
)
from apps.calepinage.services.rapport.annexe_hypotheses import (
    SOURCE_NON_RENSEIGNEE, _grandeur_en_clair, html_de_section,
)

from apps.calepinage.services.rapport.champs_lisibles import champ_en_clair

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]

#: Mêmes jetons que ``test_calx297_rapport_etude.py`` (D5 — aucun montant
#: dans une pièce technique).
MOTS_DE_MONTANT = re.compile(
    r'(?<![\w-])(MAD|DH|prix|coût|cout|montant|remise|TTC|HT)(?![\w-])|€',
    re.IGNORECASE)


def _charger(nom):
    return json.loads((RACINE_APP / 'contract_samples' / f'{nom}.json')
                      .read_text(encoding='utf-8'))


RESULTAT = _charger('calepinage_resultat')
#: La cascade du contrat CALX141 — toute étape de test en est extraite,
#: JAMAIS un littéral de perte en dur (garde CAL238,
#: ``test_politique_pertes_pvgis.AucunePerteCacheeTest``).
CASCADE = _charger('calepinage_pertes_cascade')


def _etape_du_contrat(indice=0):
    """Une étape RÉELLE de la cascade du contrat, jamais un littéral en dur."""
    return copy.deepcopy(CASCADE['exemple']['cascade']['etapes'][indice])


def contexte(resultat, langue='fr'):
    motif = "L'annexe s'imprime toujours."
    section = {'code': 'hypotheses', 'motif_si_absent': motif}
    return {'resultat': resultat, 'langue': langue, 'section': section}


def table_employees(html):
    """Le fragment HTML avant le titre suivant — la table des hypothèses
    (ACAL313 : la table des coefficients de norme la suit)."""
    return html.split("Coefficients de la norme")[0]


def table_non_calcule(html):
    return html.split('Non calculé')[1]


class SourceNonRenseigneeTest(unittest.TestCase):
    def test_une_perte_sans_source_affiche_source_non_renseignee(self):
        resultat = {'cascade': None, 'pertes': [
            {'poste': 'availability',
             'libelle': 'Indisponibilité réseau et maintenance',
             'pct': 1.0, 'source': None}]}
        html = html_de_section(contexte(resultat))
        self.assertIn(SOURCE_NON_RENSEIGNEE, html)
        self.assertIn('Indisponibilité réseau et maintenance', html)
        self.assertIn('class="non-source"', html)

    def test_une_source_connue_est_traduite(self):
        resultat = {'cascade': None, 'pertes': [
            {'poste': 'shading', 'libelle': 'Ombrage proche', 'pct': 3.4,
             'source': 'mesure'}]}
        html = html_de_section(contexte(resultat))
        self.assertIn('mesure', html)
        self.assertNotIn(SOURCE_NON_RENSEIGNEE, html)


class PreferenceCascadeTest(unittest.TestCase):
    def test_la_cascade_prime_sur_la_liste_plate(self):
        etape = _etape_du_contrat()
        resultat = {
            'cascade': {'etapes': [etape]},
            'pertes': [{'poste': 'wiring', 'libelle': 'Pertes ohmiques',
                       'pct': 2.0, 'source': 'hypothese'}],
        }
        html = html_de_section(contexte(resultat))
        self.assertIn(etape['libelle'], table_employees(html))
        self.assertNotIn('Pertes ohmiques', html)

    def test_une_etape_omise_n_entre_pas_dans_les_hypotheses_employees(self):
        resultat = {'cascade': {'etapes': [
            {'etape': 'spectral', 'libelle': 'Correction spectrale',
             'perte_pct': None, 'source': None,
             'motif_omission': 'D-CALX 16 — toujours omis, jamais '
                               'forfaitisé.'}]}}
        html = html_de_section(contexte(resultat))
        self.assertNotIn('Correction spectrale', table_employees(html))

    def test_sans_cascade_ni_pertes_la_table_est_vide_mais_presente(self):
        html = html_de_section(contexte({}))
        self.assertIn('Hypothèses employées', html)
        self.assertEqual(table_employees(html).count('<tr'), 1)  # en-tête


class ReferenceEtDateTest(unittest.TestCase):
    def test_la_reference_est_imprimee_quand_elle_existe(self):
        etape = _etape_du_contrat()
        resultat = {'cascade': {'etapes': [etape]}}
        html = html_de_section(contexte(resultat))
        self.assertIn(etape['reference'], html)

    def test_sans_date_de_saisie_le_tiret_s_imprime(self):
        html = html_de_section(contexte({'cascade': None, 'pertes': [
            {'poste': 'wiring', 'libelle': 'Pertes ohmiques', 'pct': 2.0,
             'source': 'hypothese'}]}))
        self.assertIn('<td>—</td>', table_employees(html))

    def test_une_date_de_saisie_publiee_est_imprimee(self):
        html = html_de_section(contexte({'cascade': None, 'pertes': [
            {'poste': 'wiring', 'libelle': 'Pertes ohmiques', 'pct': 2.0,
             'source': 'saisie', 'date_saisie': '2026-09-01'}]}))
        self.assertIn('2026-09-01', html)


class ValeurTelleQueServieTest(unittest.TestCase):
    def test_aucun_arrondi(self):
        html = html_de_section(contexte({'cascade': None, 'pertes': [
            {'poste': 'x', 'libelle': 'X', 'pct': 3.456, 'source': 'mesure'}
        ]}))
        self.assertIn('3,456', html)


class NonCalculeTest(unittest.TestCase):
    def setUp(self):
        self.html = html_de_section(contexte(
            copy.deepcopy(RESULTAT['exemple_vide'])))
        self.non_calcule = table_non_calcule(self.html)

    def test_une_grandeur_omise_apparait_avec_le_motif_du_service(self):
        declarees = {s['code']: s for s in sections_declarees()}
        motif_production = declarees['production']['motif_si_absent']
        self.assertIn('<td>production annuelle P50 (kWh)</td>',
                      self.non_calcule)
        self.assertNotIn('production.total.p50_kwh', self.non_calcule)
        self.assertIn(escape(motif_production), self.non_calcule)

    def test_toutes_les_grandeurs_manquantes_sont_listees(self):
        # ACAL1716 : le document nomme la grandeur en clair, jamais par son
        # chemin de données.
        libelles = {
            'production.total.p50_kwh': 'production annuelle P50 (kWh)',
            'production.mensuel[]': 'production mois par mois',
            'ombrage.par_pan[]': 'ombrage pan par pan',
            'electrique.chainage': 'câblage des chaînes',
            'electrique.verdicts[]': 'verdicts électriques',
            'electrique.onduleurs[]': 'onduleurs retenus'}
        for chemin, libelle in libelles.items():
            with self.subTest(chemin=chemin):
                self.assertIn('<td>%s</td>' % escape(libelle),
                              self.non_calcule)
                self.assertNotIn(escape(chemin), self.non_calcule)

    def test_toute_grandeur_exigee_a_un_libelle(self):
        # Un chemin imprimé brut, ou « une donnée », parce que son libellé
        # manque est un défaut : chaque grandeur exigée a son intitulé.
        for section in sections_declarees():
            for chemin in section['entrees_exigees']:
                with self.subTest(chemin=chemin):
                    self.assertTrue(champ_en_clair(chemin))
                    self.assertNotEqual(_grandeur_en_clair(chemin),
                                        'une donnée')

    def test_un_resultat_complet_ne_publie_aucune_omission(self):
        # ACAL1626 — complet = aucune grandeur absente ET aucune étape omise
        # (l'exemple omet « spectral » : retiré ici) ; la table dit « aucune ».
        resultat = copy.deepcopy(RESULTAT['exemple'])
        for etape in resultat['cascade']['etapes']:
            etape['motif_omission'] = ''
        non_calcule = table_non_calcule(html_de_section(contexte(resultat)))
        self.assertEqual(non_calcule.count('<tr'), 2)  # en-tête + « aucune »
        self.assertIn('<td colspan="2">aucune</td>', non_calcule)

    def test_acal1626_chaque_etape_omise_une_ligne_au_motif_lisible(self):
        # Les étapes omises de la cascade (ici « spectral » de l'exemple,
        # plus deux copies d'une étape omise nommant une tâche) sont listées
        # UNE fois chacune, motif lisible. Mutant : ne lister que les
        # sections ⇒ aucune ligne d'étape.
        resultat = copy.deepcopy(RESULTAT['exemple'])
        omise = dict(_etape_du_contrat(), etape='lid', libelle='LID',
                     motif_omission='Non renseigné (CALX170).')
        resultat['cascade']['etapes'] += [omise, dict(omise)]
        non_calcule = table_non_calcule(html_de_section(contexte(resultat)))
        spectral = next(e for e in resultat['cascade']['etapes']
                        if e['etape'] == 'spectral')
        self.assertIn('<td>%s</td>' % escape(spectral['libelle']), non_calcule)
        self.assertEqual(non_calcule.count('<td>LID</td>'), 1)
        self.assertNotIn('CALX170', non_calcule)
        self.assertNotIn('aucune</td>', non_calcule)

    def test_l11_n1_un_pompage_sans_simulation_ne_reclame_ni_onduleur_ni_chaine(self):
        # Rejeu L11 N1 (cal 61) : le rapport d'un pompage sans simulation
        # omet les sections électrique et nomenclature (D-ACAL-178), mais
        # l'annexe relisait toutes les sections et imprimait « désignez le
        # module et l'onduleur dans l'onglet Électrique ». Mutant : annexe
        # sans le contexte pompage => la phrase de l'onduleur revient.
        declarees = {s['code']: s for s in sections_declarees()}
        ctx = dict(contexte(copy.deepcopy(RESULTAT['exemple_vide'])),
                   pompage=True, sans_simulation=True)
        non_calcule = table_non_calcule(html_de_section(ctx))
        for code in ('electrique', 'nomenclature', 'production'):
            with self.subTest(code=code):
                self.assertNotIn(escape(declarees[code]['motif_si_absent']),
                                 non_calcule)
        self.assertNotIn('onduleur', non_calcule.lower())
        # Une installation raccordée garde ses lignes.
        self.assertIn(escape(declarees['electrique']['motif_si_absent']),
                      self.non_calcule)


class TablesDisjointesTest(unittest.TestCase):
    def test_aucune_grandeur_dans_les_deux_tables_a_la_fois(self):
        resultat = copy.deepcopy(RESULTAT['exemple'])
        # On retire une grandeur exigée : elle doit apparaître SEULEMENT
        # dans « non calculé », jamais dans « hypothèses employées ».
        del resultat['production']['total']['p50_kwh']
        html = html_de_section(contexte(resultat))
        employees, non_calcule = (table_employees(html),
                                  table_non_calcule(html))
        self.assertIn('<td>production annuelle P50 (kWh)</td>', non_calcule)
        self.assertNotIn('production annuelle P50 (kWh)', employees)
        # Et un poste RÉELLEMENT employé (la cascade) reste seulement dans
        # la première table.
        self.assertIn('Irradiation sur le plan des modules', employees)
        self.assertNotIn('Irradiation sur le plan des modules', non_calcule)


class AucunMontantTest(unittest.TestCase):
    def test_aucun_mot_de_montant(self):
        for cle in ('exemple', 'exemple_vide'):
            with self.subTest(resultat=cle):
                html = html_de_section(
                    contexte(copy.deepcopy(RESULTAT[cle])))
                texte = re.sub(r'<[^>]+>', ' ', html)
                self.assertIsNone(MOTS_DE_MONTANT.search(texte),
                                  MOTS_DE_MONTANT.search(texte))


class LimitesConnuesTest(unittest.TestCase):
    """ACAL751 — la liste servie par la simulation (ACAL749), jamais recalculée."""

    LIMITES = CASCADE['exemple']['cascade']['limites_connues']

    def _html(self, langue, limites=LIMITES):
        cascade = {'etapes': [_etape_du_contrat()]}
        if limites is not None:
            cascade['limites_connues'] = copy.deepcopy(limites)
        return html_de_section(contexte({'cascade': cascade}, langue))

    def test_en_francais_la_liste_du_texte_fr(self):
        html = self._html('fr')
        self.assertIn('Limites connues de la simulation', html)
        self.assertEqual(len(self.LIMITES), 4)
        for limite in self.LIMITES:
            self.assertIn('<li>%s</li>' % escape(limite['texte_fr']), html)
            self.assertNotIn(escape(limite['texte_en']), html)

    def test_en_anglais_la_liste_du_texte_en(self):
        html = self._html('en')
        self.assertIn('Known limitations of the simulation', html)
        for limite in self.LIMITES:
            self.assertIn('<li>%s</li>' % escape(limite['texte_en']), html)
            self.assertNotIn(escape(limite['texte_fr']), html)

    def test_sans_limites_le_titre_et_la_mention(self):
        html = self._html('fr', limites=None)
        self.assertIn('Limites connues de la simulation', html)
        self.assertIn('aucune limite déclarée par cette version', html)
        self.assertNotIn('<li>', html)
        # Les étapes non comptées restent imprimées.
        self.assertIn('Non calculé', html)


class AucuneCleBruteDansLesCoefficientsTest(unittest.TestCase):
    """ACAL1716 — garde de classe : chaque coefficient que l'annexe peut imprimer a un libellé en mots."""

    def _html_servi(self):
        from apps.calepinage.services.norme import coefficients_publies
        servis, _ = coefficients_publies(None)  # la forme réellement servie dans resultat['norme']
        resultat = {'norme': {'applicable': True, 'coefficients': servis}}
        return servis, html_de_section(contexte(resultat))

    def test_toute_cle_imprimable_sort_en_mots(self):
        from apps.calepinage.services.norme import COEFFICIENTS
        servis, html = self._html_servi()
        from apps.calepinage.services.rapport.annexe_hypotheses import LIBELLES_COEFFICIENTS
        self.assertEqual(set(servis), {c[0] for c in COEFFICIENTS})
        self.assertFalse(set(servis) - set(LIBELLES_COEFFICIENTS), 'clé publiée sans libellé en mots')
        for cle in servis:
            self.assertNotIn(cle, html, 'clé brute imprimée : %s' % cle)
        for cle in ('chute_ac_cible_pct', 'coeff_isc_dimensionnement', 'section_min_dc_mm2'):
            self.assertIn(cle, servis)

    def test_une_cle_inconnue_ne_sort_jamais_brute(self):
        resultat = {'norme': {'applicable': True, 'coefficients': {
            'coeff_inventé_xyz': {'valeur': 1.5, 'reference': 'r', 'source': 'societe'}}}}
        self.assertNotIn('coeff_inventé_xyz', html_de_section(contexte(resultat)))


class AnnexeEnAnglaisTest(unittest.TestCase):
    """ACAL380 — les titres, en-têtes et libellés fixes de l'annexe suivent la
    langue du rapport ; les textes que le calcul a rédigés (motifs, intitulés
    de grandeur) restent servis tels quels."""

    FRANCAIS = ('Hypothèses employées', 'Coefficients de la norme',
                'Non calculé', 'Grandeur', 'Valeur', 'Unité',
                'Date de saisie', 'Motif', 'Référence',
                'aucune norme électrique applicable')

    def test_les_titres_et_en_tetes_sont_en_anglais(self):
        html = html_de_section(contexte(
            copy.deepcopy(RESULTAT['exemple']), langue='en'))
        for francais in self.FRANCAIS:
            with self.subTest(francais=francais):
                self.assertNotIn(francais, html)
        for anglais in ('Assumptions used', 'Electrical standard coefficients',
                        'Not calculated', 'Quantity', 'Value', 'Unit',
                        'Entry date', 'Reason', 'Reference',
                        'no applicable electrical standard'):
            with self.subTest(anglais=anglais):
                self.assertIn(anglais, html)

    def test_une_grandeur_sans_libelle_se_dit_en_anglais(self):
        self.assertEqual(_grandeur_en_clair('x.y_z', 'en'), 'a data item')
        self.assertEqual(_grandeur_en_clair('x.y_z', 'fr'), 'une donnée')

    def test_le_francais_est_inchange(self):
        html = html_de_section(contexte(
            copy.deepcopy(RESULTAT['exemple_vide']), langue='fr'))
        for francais in ('Hypothèses employées',
                         'Coefficients de la norme électrique',
                         'Non calculé', '<th>Grandeur</th>',
                         '<th>Date de saisie</th>', '<th>Motif</th>'):
            with self.subTest(francais=francais):
                self.assertIn(francais, html)


class DansLeRapportTest(unittest.TestCase):
    def test_la_section_passe_par_ce_redacteur_et_sa_feuille_est_en_tete(self):
        rapport = construire_rapport(
            SimpleNamespace(company=None, client_id=None, lead_id=None,
                            titre='Villa', resultat=None, pk=None),
            resultat=copy.deepcopy(RESULTAT['exemple']),
            site={}, identite={}, styles={})
        html = html_de_rapport(rapport)
        section = re.search(r'<section class="section-rapport" '
                            r'data-section="hypotheses">.*?</section>',
                            html, re.S).group(0)
        self.assertIn('annexe-hypotheses', section)
        self.assertIn('.annexe-hypotheses td', html.split('</head>')[0])
        self.assertNotIn('<style>', html.split('</head>')[1])


if __name__ == '__main__':  # pragma: no cover
    unittest.main()
