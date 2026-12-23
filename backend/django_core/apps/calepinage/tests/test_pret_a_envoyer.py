"""ACAL857 — les contrôles de PORTE du « prêt à envoyer ? ».

Ce qui est prouvé ici (sans base : la VRAIE porte
``services/feu_vert.py::verifier_avant_publication`` est appelée, seules ses
lectures de base — option société, feu vert de la visite, approbation — sont
remplacées) :

* sans feu vert ⇒ ``visite_validee`` bloquant avec le message de la porte et
  ``approbation_a_jour`` « non évaluée » (jamais ``ok``) ;
* feu vert, approbation exigée et absente ⇒ ``approbation_a_jour`` bloquant ;
* options éteintes ⇒ ``ok`` « non exigé par votre société » ;
* ni lead ni devis ⇒ ``info`` ;
* simulation périmée ou jamais lancée ⇒ ``simulation_fraiche`` à régler ;
* devis lié : conception périmée à régler, kWh déclaré contredit bloquant ;
* chaque contrôle a la forme du contrat ``calepinage_pret_a_envoyer.json`` et
  son code est dans ``codes_produits`` ; la fonction ne lève jamais.

Run :
    python manage.py test apps.calepinage.tests.test_pret_a_envoyer -v2
"""
import json
import pathlib
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.services.feu_vert import (
    MESSAGES_APPROBATION, MESSAGES_FEU_VERT,
)
from apps.calepinage.services.pret_a_envoyer import controles_de_porte

from .test_api_liste import BaseApiCalepinage, url_detail

CONTRAT = json.loads(
    (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
     / 'calepinage_pret_a_envoyer.json').read_text(encoding='utf-8'))

FEU_VERT = 'apps.calepinage.services.feu_vert._option_active'
VISITE = 'apps.visites.selectors.visite_feu_vert'
EXIGEE = 'apps.calepinage.services.approbation.approbation_exigee'
APPROUVE = 'apps.calepinage.services.approbation.est_approuve'
PERIMEE = ('apps.calepinage.services.comparaison.'
           'simulation_perimee_du_calepinage')
PEREMPTION = 'apps.calepinage.serializers.peremption_du_calepinage'
KWH = 'apps.ventes.selectors_calepinage.refus_kwh_declare_du_devis'

SIMULATION = {'simulation': {'hash_entree': 'abc'}}
#: Rejeu L11 C5 — la grandeur et l'unité que toute phrase du ratio porte (écrite ici, pas importée).
RAPPORT = 'Rapport de puissance (kWc des panneaux ÷ kW de l’onduleur) : '
#: Une part d'ombrage servie, de l'essai (ce que l'étape « ombrage proche » a calculé).
OMBRAGE_ESSAI_PCT = 2.1


class _Societe:
    id = 7


class _Calepinage:
    def __init__(self, *, lead_id=3, devis=None, resultat=SIMULATION):
        self.pk = 1
        self.company = _Societe()
        self.lead_id = lead_id
        self.devis = devis
        self.resultat = resultat


class _Devis:
    lead_id = 3


class ControlesDePorteTest(SimpleTestCase):

    def _controles(self, calepinage, *, option=True, feu_vert=True,
                   exigee=True, approuve=True, perimee=False, servi=None):
        with mock.patch(SERVI, return_value=servi or {}),                 mock.patch(FEU_VERT, return_value=option), \
                mock.patch(VISITE, return_value=object() if feu_vert
                           else None), \
                mock.patch(EXIGEE, return_value=exigee), \
                mock.patch(APPROUVE, return_value=approuve), \
                mock.patch(PERIMEE, return_value=perimee):
            controles = controles_de_porte(calepinage)
        return {c['code']: c for c in controles}

    def test_forme_du_contrat_et_codes_produits(self):
        attendues = sorted(CONTRAT['exemple']['controles'][0])
        for controle in self._controles(_Calepinage()).values():
            self.assertEqual(sorted(controle), attendues)
            self.assertIn(controle['code'], CONTRAT['codes_produits'])
            self.assertIn(controle['etat'],
                          ('ok', 'info', 'a_regler', 'bloquant'))
            self.assertEqual(sorted(controle['cible']),
                             ['champ', 'etape', 'onglet'])

    def test_sans_feu_vert_bloquant_et_approbation_non_evaluee(self):
        controles = self._controles(_Calepinage(), feu_vert=False,
                                    approuve=False)
        visite = controles['visite_validee']
        self.assertEqual(visite['etat'], 'bloquant')
        self.assertEqual(visite['cause'], MESSAGES_FEU_VERT['devis'])
        self.assertEqual(visite['geste'], 'Faire valider la visite')
        approbation = controles['approbation_a_jour']
        self.assertEqual(approbation['etat'], 'info')
        self.assertEqual(approbation['valeur_texte'],
                         "Non évaluée tant que la visite n'est pas validée")

    def test_feu_vert_sans_approbation_bloquant(self):
        controles = self._controles(_Calepinage(), approuve=False)
        self.assertEqual(controles['visite_validee']['etat'], 'ok')
        approbation = controles['approbation_a_jour']
        self.assertEqual(approbation['etat'], 'bloquant')
        self.assertEqual(approbation['cause'], MESSAGES_APPROBATION['devis'])

    def test_options_eteintes_ok_non_exige(self):
        controles = self._controles(_Calepinage(), option=False,
                                    feu_vert=False, exigee=False,
                                    approuve=False)
        for code in ('visite_validee', 'approbation_a_jour'):
            self.assertEqual(controles[code]['etat'], 'ok', code)
            self.assertEqual(controles[code]['valeur_texte'],
                             'Non exigé par votre société', code)

    def test_sans_lead_ni_devis_info(self):
        controles = self._controles(_Calepinage(lead_id=None),
                                    feu_vert=False, approuve=False)
        for code in ('visite_validee', 'approbation_a_jour'):
            self.assertEqual(controles[code]['etat'], 'info', code)
            self.assertEqual(controles[code]['valeur_texte'],
                             'Sans lead : non applicable', code)

    def test_simulation_perimee_ou_jamais_lancee_a_regler(self):
        perimee = self._controles(_Calepinage(), perimee=True)
        self.assertEqual(perimee['simulation_fraiche']['etat'], 'a_regler')
        jamais = self._controles(_Calepinage(resultat=None))
        self.assertEqual(jamais['simulation_fraiche']['etat'], 'a_regler')
        fraiche = self._controles(_Calepinage())
        self.assertEqual(fraiche['simulation_fraiche']['etat'], 'ok')

    def test_simulation_perimee_dit_la_cause_servie_jamais_une_cause_devinee(self):
        """La cause est le ``motif`` servi par ``GET resultat/`` : réglage société PROUVÉ → il est nommé ;
        sans preuve → la phrase neutre ; jamais « dernière modification » ni « ne correspond plus à la conception »."""
        prouve = 'simulation périmée : un réglage de la société a changé depuis le calcul du 12/11/2026'
        c = self._controles(_Calepinage(), perimee=True, servi={'motif': prouve})['simulation_fraiche']
        self.assertEqual((c['etat'], c['valeur_texte'], c['geste']), ('a_regler', 'Périmée', 'Relancer la simulation'))
        self.assertEqual(c['cause'], prouve[:1].upper() + prouve[1:] + '.')
        neutre = self._controles(_Calepinage(), perimee=True, servi={'motif': ''})['simulation_fraiche']
        self.assertIn('le document ou un réglage de la société a changé', neutre['cause'])
        for texte in (c['valeur_texte'] + c['cause'], neutre['valeur_texte'] + neutre['cause']):
            self.assertNotIn('dernière modification', texte)
            self.assertNotIn('ne correspond plus', texte)

    def test_sans_devis_lie_verifie_a_la_creation(self):
        controles = self._controles(_Calepinage())
        for code in ('conception_perimee', 'kwh_declare'):
            self.assertEqual(controles[code]['etat'], 'info', code)
            self.assertEqual(controles[code]['valeur_texte'],
                             'Vérifié à la création du devis', code)

    def test_devis_lie_perime_et_kwh_contredit(self):
        refus = {'detail': 'Le kWh déclaré contredit les factures.',
                 'code': 'kwh_incoherent'}
        with mock.patch(PEREMPTION, return_value={'layout_stale': True}), \
                mock.patch(KWH, return_value=refus):
            controles = self._controles(_Calepinage(devis=_Devis()))
        self.assertEqual(controles['conception_perimee']['etat'], 'a_regler')
        self.assertEqual(controles['kwh_declare']['etat'], 'bloquant')
        self.assertEqual(controles['kwh_declare']['cause'], refus['detail'])

    def test_revision_perimee_ne_pretend_pas_etre_une_copie(self):
        """T4-X7-006 (relecture) — aucun fait servi ne prouve que les lignes d'une V2 sont encore la copie de la V1
        (resynchronisée puis périmée de nouveau, ou recomposée sur la conception) : la cause reste celle de toute
        version périmée, jamais « reprend les lignes de la V1 »."""
        class _V2(_Devis):
            version = 2
        with mock.patch(PEREMPTION, return_value={'layout_stale': True}), mock.patch(KWH, return_value=None):
            v2 = self._controles(_Calepinage(devis=_V2()))['conception_perimee']
        self.assertEqual(v2['cause'], 'La conception a changé depuis la dernière mise à jour du devis.')
        self.assertNotIn('reprend les lignes', v2['cause'])
        self.assertEqual(v2['geste'], 'Resynchroniser le devis')

    def test_devis_lie_a_jour(self):
        with mock.patch(PEREMPTION, return_value={'layout_stale': False}), \
                mock.patch(KWH, return_value=None):  # lot 50 : simulation périmée, dite À PART
            controles = self._controles(_Calepinage(devis=_Devis()), perimee=True)
        self.assertEqual({c: controles[c]['etat'] for c in ('conception_perimee', 'kwh_declare', 'simulation_fraiche')},
                         {'conception_perimee': 'ok', 'kwh_declare': 'ok', 'simulation_fraiche': 'a_regler'})


def _forme_du_contrat(test, controles):
    attendues = sorted(CONTRAT['exemple']['controles'][0])
    for controle in controles:
        test.assertEqual(sorted(controle), attendues)
        test.assertIn(controle['code'], CONTRAT['codes_produits'])
        test.assertIn(controle['etat'], ('ok', 'info', 'a_regler', 'bloquant'))


#: H3 — ``verdict_publiable`` n'est que ``_rapport_publication(...)[0]`` : le
#: producteur lit le rapport entier (son matériel sert aussi ACAL906).
PUBLIABLE = 'apps.calepinage.services.electrique._rapport_publication'
SERVI = 'apps.calepinage.selectors.resultat_servi'
TRONCONS = 'apps.calepinage.services.troncons.troncons_du_calepinage'


class ControlesElectriquesTest(SimpleTestCase):
    """ACAL858 — l'état d'ACAL934 et les lignes servies, LUS."""

    def _controles(self, *, motifs=(), etat='pret', points=0, verdicts=(),
                   ratio=None, troncons=None, materiel=None, conception=None):
        from apps.calepinage.services.pret_a_envoyer import (
            controles_electriques,
        )

        publication = {'publiable': True, 'motifs': list(motifs),
                       'etat': etat, 'points': points}
        resultat = {'electrique': {'verdicts': list(verdicts)},
                    'ratio_dc_ac': ratio}
        with mock.patch(PUBLIABLE, return_value=(publication, conception, materiel)), \
                mock.patch(SERVI, return_value=resultat), \
                mock.patch(TRONCONS, return_value=troncons or {}):
            controles = controles_electriques(_Calepinage())
        _forme_du_contrat(self, controles)
        return {c['code']: c for c in controles}

    def test_sans_materiel_a_regler_jamais_ok(self):
        motifs = [{'code': 'FICHE_INCOMPLETE', 'statut': 'non_verifiable',
                   'libelle': 'onduleur : puissance AC', 'source': ''}]
        absent = "onduleur non désigné — désignez-le dans l'onglet Matériel électrique"
        controles = self._controles(motifs=motifs, etat='a_completer',
                                    points=1, materiel={'absents': (absent,)})
        self.assertEqual(controles['materiel_designe']['etat'], 'a_regler')
        # ACAL1704 — « Non désigné » : rien n'est choisi (le motif d'absence est la cause).
        self.assertEqual(controles['materiel_designe']['valeur_texte'],
                         'Non désigné')
        self.assertEqual(controles['materiel_designe']['cause'], absent)
        # ACAL2016 — le ratio n'est plus jugé ici : sans conception, il le dit.
        self.assertEqual(controles['ratio_dc_ac']['valeur_texte'],
                         'Non calculé : conception non calculée')
        verdict = controles['verdict_electrique']
        self.assertEqual(verdict['etat'], 'a_regler')
        # ACAL1539 : « À compléter » seul — le détail des motifs est au Verdict.
        self.assertEqual(verdict['valeur_texte'], 'À compléter')
        self.assertEqual(len(controles), 9)  # R5C-N3 : + courant_entree

    def test_materiel_designe_dit_la_conception_en_recalcul(self):
        """Lot 69 — « Matériel électrique désigné » lit la même source que le
        badge « en recalcul » (``equipements.conception_en_recalcul``) : une
        information, jamais un point à régler ; sinon « Désigné »."""
        self.assertEqual(
            self._controles(materiel={'absents': ()})['materiel_designe']['etat'], 'ok')
        with mock.patch('apps.calepinage.services.equipements.conception_en_recalcul',
                        return_value=True):
            controles = self._controles(materiel={'absents': ()})
        materiel = controles['materiel_designe']
        self.assertEqual(materiel['etat'], 'info')
        self.assertEqual(materiel['valeur_texte'], 'Désigné, conception en recalcul')

    def test_acal858_onduleur_du_calcul_est_propose_pas_designe(self):
        """ACAL858 — même parole que l'étape Électrique (« Onduleur à désigner ») : un onduleur qui ne vient pas d'un
        choix explicite est « Proposé par le calcul » (information, geste donné) ;
        explicite, ou sans onduleur : « Désigné »."""
        propose = self._controles(materiel={'absents': (), 'provenances': {'onduleur': 'moteur'}})
        materiel = propose['materiel_designe']
        self.assertEqual((materiel['etat'], materiel['valeur_texte']), ('info', 'Proposé par le calcul'))
        self.assertEqual(materiel['geste'], 'Désignez-le à l’étape Électrique pour le fixer')
        explicite = self._controles(materiel={'absents': (), 'provenances': {'onduleur': 'explicite'}})
        self.assertEqual((explicite['materiel_designe']['etat'], explicite['materiel_designe']['valeur_texte']),
                         ('ok', 'Désigné'))
        micro = self._controles(materiel={'absents': (), 'provenances': {'onduleur': None}})
        self.assertEqual(micro['materiel_designe']['etat'], 'ok')
        # Aucun niveau de blocage de plus : la synthèse électrique est celle d'un onduleur désigné.
        self.assertEqual(propose['verdict_electrique']['etat'], explicite['verdict_electrique']['etat'])

    def test_acal858_deux_orientations_sur_une_entree_a_regler(self):
        """C4 — un motif POLYSTRING (ou pans partageant une entrée) ⇒ « Une seule
        orientation par entrée » à régler, jamais ok ; le libellé est la cause."""
        for code in ('POLYSTRING', 'CH_PANS_PARTAGENT_UNE_ENTREE'):
            with self.subTest(code=code):
                libelle = 'deux orientations sur l’entrée 1'
                controles = self._controles(
                    motifs=[{'code': code, 'statut': 'alerte', 'libelle': libelle,
                             'source': ''}], materiel={'absents': ()})
                self.assertEqual(controles['orientation_mppt']['etat'], 'a_regler')
                self.assertEqual(controles['orientation_mppt']['cause'], libelle)

    def test_materiel_choisi_fiche_incomplete_dit_la_vraie_cause(self):
        """ACAL1704 — panneau ET onduleur choisis, fiche du module sans Vmp :
        « Fiche incomplète : <champ> du module » et le geste « Compléter la fiche
        du module », jamais « Non désigné » ; le ratio dit « fiche du module
        incomplète » (mutant : remettre la valeur fixe ⇒ échec)."""
        motifs = [{'code': 'FICHE_INCOMPLETE', 'statut': 'non_verifiable',
                   'libelle': 'module : tension au point de puissance maximale (Vmp)',
                   'source': 'fiche technique du matériel retenu'}]
        controles = self._controles(motifs=motifs, etat='a_completer', points=1,
                                    materiel={'absents': ()})
        materiel = controles['materiel_designe']
        self.assertEqual(materiel['etat'], 'a_regler')
        self.assertEqual(materiel['valeur_texte'], 'Fiche incomplète : tension au '
                         'point de puissance maximale (Vmp) du module')
        self.assertEqual(materiel['geste'], 'Compléter la fiche du module')
        self.assertEqual(materiel['cause'],
                         'module : tension au point de puissance maximale (Vmp)')
        self.assertEqual(controles['ratio_dc_ac']['valeur_texte'],
                         'Non calculé : conception non calculée')  # ACAL2016
        onduleur = [dict(motifs[0], libelle='onduleur : puissance AC')]
        controles = self._controles(motifs=onduleur, materiel={'absents': ()})
        self.assertEqual(controles['materiel_designe']['valeur_texte'],
                         'Fiche incomplète : puissance AC de l’onduleur')
        self.assertEqual(controles['materiel_designe']['geste'],
                         'Compléter la fiche de l’onduleur')
        self.assertEqual(controles['ratio_dc_ac']['valeur_texte'],
                         'Non calculé : conception non calculée')  # ACAL2016

    def test_resume_de_motifs_singulier_pluriel(self):
        # R3-10 : jamais « 1 point(s) » — « 1 point », « 2 points ».
        from apps.calepinage.services.pret_a_envoyer import _depuis_motifs

        un = [{'statut': 'alerte', 'libelle': 'Premier.'}]
        deux = un + [{'statut': 'alerte', 'libelle': 'Second.'}]
        self.assertEqual(_depuis_motifs('x', 'X', un, geste='g')['valeur_texte'], '1 point')
        self.assertEqual(_depuis_motifs('x', 'X', deux, geste='g')['valeur_texte'], '2 points')

    def test_etat_lu_jamais_recalcule(self):
        # Mutant : recalculer depuis les motifs ⇒ « pret » (aucun motif).
        controles = self._controles(etat='a_completer', points=3)
        self.assertEqual(controles['verdict_electrique']['etat'], 'a_regler')
        # ACAL1539 : aucun compte de motifs sur la ligne du dossier.
        self.assertEqual(controles['verdict_electrique']['valeur_texte'],
                         'À compléter')

    def test_bloquant_avec_n(self):
        controles = self._controles(etat='bloquant', points=2)
        self.assertEqual(controles['verdict_electrique']['etat'], 'bloquant')
        self.assertEqual(controles['verdict_electrique']['valeur_texte'],
                         'Bloquant : 2')
        self.assertEqual(self._controles()['verdict_electrique']['etat'], 'ok')

    def test_t4_u4_007_bloquant_sert_ses_points_et_le_geste(self):
        """T4-U4-007 — « Bloquant : N » sert ses N points : code, phrase du
        verdict, geste et l'onglet qui le règle ; « À compléter » sert les
        points à compléter ; un dossier prêt n'en sert aucun."""
        terre = {'code': 'TERRE_JUSTIFICATION_MANQUANTE', 'statut': 'bloquant',
                 'libelle': 'prise de terre non fournie au marché', 'source': 'NF C 15-100'}
        froid = {'code': 'voc_cold_under_vmax', 'statut': 'bloquant',
                 'libelle': 'Voc à froid 1 050 V au-dessus de 1 000 V', 'source': 'fiche'}
        omis = {'code': 'TRONCON_NON_CALCULABLE', 'statut': 'omis',
                'libelle': 'longueur du câble DC non saisie', 'source': ''}
        controles = self._controles(motifs=[terre, omis, froid], etat='bloquant', points=2)
        verdict = controles['verdict_electrique']
        # N4 : la terre est déjà portée par sa ligne « Terre et protections » : la synthèse ne la compte plus.
        self.assertEqual(controles['terre_protections']['etat'], 'bloquant')
        self.assertEqual(verdict['valeur_texte'], 'Bloquant : 1')
        self.assertEqual(verdict['points'], [
            {'code': 'voc_cold_under_vmax', 'phrase': froid['libelle'],
             'geste': 'Revoir les chaînes',
             'cible': {'etape': 'electrique', 'onglet': 'verdict-electrique', 'champ': ''}}])
        self.assertEqual(verdict['cause'], froid['libelle'])
        self.assertEqual(controles['terre_protections']['cause'], terre['libelle'])
        fiche = {'code': 'FICHE_INCOMPLETE', 'statut': 'non_verifiable',
                 'libelle': 'onduleur : puissance AC', 'source': ''}
        a_completer = self._controles(motifs=[fiche, omis], etat='a_completer', points=2,
                                      materiel={'absents': ()})['verdict_electrique']
        self.assertEqual([(p['code'], p['geste'], p['cible']['onglet']) for p in a_completer['points']], [
            ('FICHE_INCOMPLETE', 'Compléter la fiche de l’onduleur', 'materiel-electrique'),
            ('TRONCON_NON_CALCULABLE', 'Revoir les sections de câble', 'cheminement-cables')])
        self.assertEqual(self._controles()['verdict_electrique']['points'], [])

    # Forme SERVIE par la pile de revue (calepinage 78, 04/12/2026) : deux entrees MPPT en surcharge de courant + la
    # justification de terre manquante ; les verdicts servis portent ``courant_par_entree_mppt`` non conforme.
    _MOTIFS_78 = [
        {'code': 'CH_ISC_CUMULE_HORS_SPECIFICATION', 'statut': 'bloquant', 'source': 'fiche',
         'libelle': 'entrée MPPT 1 : 3 chaîne(s) en parallèle → Isc cumulé hors spécification'},
        {'code': 'CH_ISC_CUMULE_HORS_SPECIFICATION', 'statut': 'bloquant', 'source': 'fiche',
         'libelle': 'entrée MPPT 2 : 2 chaîne(s) en parallèle → Isc cumulé hors spécification'},
        {'code': 'TERRE_JUSTIFICATION_MANQUANTE', 'statut': 'bloquant', 'source': 'NF C 15-100',
         'libelle': 'prise de terre non fournie au marché : justification à cocher'}]
    _VERDICT_COURANT_78 = {
        'code': 'courant_par_entree_mppt', 'conforme': False, 'bloquant': True, 'source': 'fiche',
        'detail': '55,9 A au-dessus de la borne de fiche 22,0 A',
        'raison': "le courant de court-circuit des panneaux (55,9 A) dépasse ce que l'entrée accepte (22,0 A)"}

    def test_n4_la_synthese_du_dossier_ne_double_pas_ses_lignes_detail(self):
        """N4 (lot 11) — la ligne « Dossier électrique » SYNTHÉTISE les motifs que ``courant_entree`` et
        ``terre_protections`` détaillent déjà : tous couverts ⇒ elle n'est plus ni bloquante ni à régler (elle ne se
        compte pas en plus d'eux), et le compte ne garde que les points distincts à régler."""
        controles = self._controles(motifs=self._MOTIFS_78, etat='bloquant', points=3,
                                    verdicts=[self._VERDICT_COURANT_78])
        self.assertEqual(controles['courant_entree']['etat'], 'bloquant')
        self.assertEqual(controles['terre_protections']['etat'], 'bloquant')
        self.assertEqual(controles['verdict_electrique']['etat'], 'info')
        self.assertEqual(controles['verdict_electrique']['points'], [])
        comptes = [c['code'] for c in controles.values() if c['etat'] in ('bloquant', 'a_regler')]
        self.assertEqual(sorted(comptes), ['courant_entree', 'terre_protections'])

    def test_n4_un_point_non_detaille_ailleurs_reste_compte_par_le_dossier(self):
        """La synthèse garde SEULS les points qu'aucune autre ligne ne porte : jamais un point perdu."""
        autre = {'code': 'CODE_SANS_LIGNE_DETAIL', 'statut': 'bloquant', 'source': '',
                 'libelle': 'point propre au dossier'}
        controles = self._controles(motifs=[*self._MOTIFS_78, autre], etat='bloquant', points=4,
                                    verdicts=[self._VERDICT_COURANT_78])
        verdict = controles['verdict_electrique']
        self.assertEqual(verdict['etat'], 'bloquant')
        self.assertEqual([p['code'] for p in verdict['points']], ['CODE_SANS_LIGNE_DETAIL'])
        self.assertEqual(verdict['valeur_texte'], 'Bloquant : 1')

    def test_n4_aucun_point_detaille_ailleurs_garde_l_etat_du_dossier(self):
        """Sans motif servi à couvrir, la ligne garde l'état lu du dossier (jamais un « info » cachant un blocage)."""
        controles = self._controles(motifs=[], etat='bloquant', points=1)
        self.assertEqual(controles['verdict_electrique']['etat'], 'bloquant')

    def test_ratio_juge_par_la_regle_du_devis_jamais_bon_au_dessus(self):
        # ACAL1954 (D-ACAL-91) — 4,26 sur un onduleur réseau : « à régler », jamais « Bon ».
        # ACAL2016 : ce bloc jugé par le calepinage ne sert plus qu'au dossier d'appel d'offres.
        from apps.calepinage.services.pret_a_envoyer import _ratio_dc_ac

        ratio = {'valeur': 1.25, 'borne': 1.35, 'dans_bornes': True,
                 'borne_source': 'règle du devis', 'borne_reference': ''}
        controle = _ratio_dc_ac(ratio)
        self.assertEqual(controle['etat'], 'ok')
        self.assertEqual(controle['valeur_texte'], RAPPORT + '1,25 pour 1,35 au plus (règle du devis)')
        hors = dict(ratio, valeur=4.26, dans_bornes=False, borne_source='fourchette de la société')
        controle = _ratio_dc_ac(hors)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'], RAPPORT + '4,26 pour 1,35 au plus (fourchette de la société)')
        self.assertEqual(controle['seuil_source'], 'fourchette de la société')

    # ── ACAL2016 — le verdict RANGÉ par le moteur unique, lu tel quel ─────────
    def _verdicts(self, verdicts, *, ratio=None, note='', a_recalculer=False):
        with mock.patch('apps.calepinage.services.pret_a_envoyer._verdicts_de_la_conception',
                        return_value=(verdicts, note, a_recalculer)):
            return self._controles(ratio=ratio)['ratio_dc_ac']

    def test_e6_pose_d_un_autre_compte_la_ligne_dit_pour_quoi_elle_est_jugee(self):
        """Relecture E6 M4 — la pose (24) n'a pas le compte de la conception (35) : le verdict
        est celui de LA règle pour la pose, et la ligne le dit."""
        verdicts = {'ratio_dc_ac': {'conforme': True, 'valeur': 1.42, 'borne_source': 'règle du devis',
                                    'detail': '1,42 pour 1,50 au plus (règle du devis)'},
                    'capacite_hybride': None, 'longueur_chaine': None}
        note = 'jugé pour la pose : 24 panneaux — la conception du lead en compte 35'
        controle = self._verdicts(verdicts, note=note)
        self.assertEqual((controle['etat'], controle['valeur_texte']),
                         ('ok', RAPPORT + '1,42 pour 1,50 au plus (règle du devis) (%s)' % note))

    def test_l11_c5_la_phrase_servie_dit_la_grandeur_et_son_unite(self):
        """Rejeu L11 C5 — les écrans (Électrique, « Prêt à envoyer ? », Documents) lisent le
        ``valeur_texte`` de CE contrôle, bâti sur le ``detail`` RANGÉ par le moteur : jamais la
        ligne ``manque`` du parcours (le test du lot 11 ne passait que par elle). Une phrase
        rangée AVANT la correction est relue avec sa grandeur ; une phrase neuve la porte."""
        from apps.calepinage.services.ratio_devis import detail_ratio

        verdicts = {'ratio_dc_ac': {'conforme': False, 'valeur': 2.15, 'borne_source': 'règle du devis',
                                    'detail': '2,15 pour 1,35 au plus (règle du devis)'},
                    'capacite_hybride': None, 'longueur_chaine': None}
        controle = self._verdicts(verdicts, note='jugé pour la pose : 30 panneaux')
        self.assertEqual((controle['etat'], controle['valeur_texte']), ('a_regler', RAPPORT + (
            '2,15 pour 1,35 au plus (règle du devis) (jugé pour la pose : 30 panneaux)')))
        neuf = detail_ratio('2,15', False, (1.35, None, 'règle du devis', ''), valeur=2.15)
        self.assertEqual(neuf, RAPPORT + '2,15 pour 1,35 au plus (règle du devis)')
        self.assertEqual(self._verdicts(dict(verdicts, ratio_dc_ac=dict(verdicts['ratio_dc_ac'], detail=neuf)),
                                        note='')['valeur_texte'].count('Rapport de puissance'), 1)

    def test_e6_version_sans_verdicts_conception_a_recalculer_jamais_completer_la_fiche(self):
        """Relecture E6 m3 — une version rangée avant les verdicts : « conception à
        recalculer », aucun geste « Compléter la fiche » ; l'« autre option » non plus."""
        controle = self._verdicts(None, a_recalculer=True)
        self.assertEqual((controle['etat'], controle['valeur_texte']),
                         ('info', 'Non calculé : conception à recalculer'))
        self.assertFalse(controle.get('geste'))
        autre = self._verdicts({'ratio_dc_ac': None, 'capacite_hybride': None, 'longueur_chaine': None,
                                'non_calcule': "Conception électrique calculée pour l'autre option seulement "
                                               '(onduleur différent).'})
        self.assertEqual(autre['etat'], 'info')
        self.assertFalse(autre.get('geste'))

    def test_hybride_dans_sa_capacite_verdict_conforme_lu_jamais_1_50(self):
        hybride = {'ratio_dc_ac': {'conforme': True, 'valeur': 1.7, 'borne': 1.8,
                                   'borne_source': "capacité publiée de l'onduleur",
                                   'detail': "1,70 — dans la capacité publiée de l'onduleur (18 kWc)"},
                   'capacite_hybride': {'conforme': True, 'capacite_kwc': 18.0, 'puissance_kwc': 17.04,
                                        'detail': "17,04 kWc dans la capacité publiée de l'onduleur hybride"},
                   'longueur_chaine': {'conforme': True, 'longueurs': [12], 'longueur': 12, 'detail': ''}}
        # Mutant « rejuger localement » : le bloc du calepinage (1,70 hors de 1,35) serait « à régler ».
        local = {'valeur': 1.7, 'borne': 1.35, 'dans_bornes': False, 'borne_source': 'règle du devis',
                 'borne_reference': ''}
        controle = self._verdicts(hybride, ratio=local)
        self.assertEqual((controle['etat'], controle['valeur_texte']),
                         ('ok', RAPPORT + "1,70 — dans la capacité publiée de l'onduleur (18 kWc)"))
        self.assertNotIn('1,50', json.dumps(controle, ensure_ascii=False))

    def test_sans_conception_le_controle_le_dit(self):
        controle = self._verdicts(None, ratio={'valeur': 4.2, 'dans_bornes': False})
        self.assertEqual((controle['etat'], controle['valeur_texte']),
                         ('info', 'Non calculé : conception non calculée'))

    def test_verdict_non_calcule_dit_le_champ_et_ou_le_remplir(self):
        motif = ('« Tension Vmp » non renseigné(e) sur la fiche technique du module — '
                 'complétez la fiche technique du produit (Stock → Catalogue).')
        controle = self._verdicts({'ratio_dc_ac': None, 'capacite_hybride': None, 'longueur_chaine': None,
                                   'non_calcule': motif})
        self.assertEqual((controle['etat'], controle['valeur_texte'], controle['geste']),
                         ('a_regler', 'Non calculé : ' + motif, 'Compléter la fiche technique du produit'))
        self.assertEqual(controle['cible']['onglet'], 'materiel-electrique')

    def test_capacite_ou_longueur_non_conforme_a_regler_avec_la_cause(self):
        verdicts = {'ratio_dc_ac': {'conforme': True, 'valeur': 1.2, 'borne_source': 'règle du devis',
                                    'detail': '1,20 pour 1,35 au plus (règle du devis)'},
                    'capacite_hybride': None,
                    'longueur_chaine': {'conforme': False, 'longueurs': [30], 'longueur': 30,
                                        'detail': 'chaînes de 30 modules pas toutes dans la fenêtre'}}
        controle = self._verdicts(verdicts)
        self.assertEqual((controle['etat'], controle['cause']),
                         ('a_regler', 'chaînes de 30 modules pas toutes dans la fenêtre'))

    def test_ratio_hors_devis_deja_envoye_est_une_information(self):
        from apps.calepinage.services.pret_a_envoyer import _ratio_dc_ac

        hors = {'valeur': 4.26, 'borne': 1.35, 'dans_bornes': False,
                'borne_source': 'règle du devis', 'borne_reference': ''}
        controle = _ratio_dc_ac(hors, devis_recu=True)
        self.assertEqual(controle['etat'], 'info')
        self.assertIn('Écart avec le devis', controle['cause'])

    def test_ratio_sans_panneau_raccorde_dit_le_motif_du_verdict(self):
        """Reprise lot 22 — ratio nul parce qu'aucun panneau n'est raccordé à l'onduleur : la ligne reprend le motif
        du verdict, jamais « onduleur non désigné » ni « None » ni une valeur vide."""
        from apps.calepinage.services.chaines import MOTIF_RATIO_SANS_RACCORDEMENT
        from apps.calepinage.services.pret_a_envoyer import _ratio_dc_ac

        verdict = {'code': 'ratio_dc_ac', 'conforme': None, 'detail': MOTIF_RATIO_SANS_RACCORDEMENT}
        controle = _ratio_dc_ac({'valeur': None}, verdict=verdict)
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['valeur_texte'], 'Non calculé : aucun panneau raccordé à cet onduleur')
        self.assertNotIn('None', controle['valeur_texte'])
        self.assertNotIn('non désigné', controle['valeur_texte'])
        # Sans motif rangé, la raison de repli reste celle d'avant.
        repli = _ratio_dc_ac(None, verdict={'code': 'ratio_dc_ac', 'detail': ''})
        self.assertEqual(repli['valeur_texte'], 'Non calculé : onduleur non désigné')

    def test_tension_froid_valeur_et_temperature_servies(self):
        ligne = {'code': 'voc_cold_under_vmax', 'conforme': True,
                 'bloquant': True, 'source': 'fiche',
                 'detail': '343,0 V sous 600,0 V', 'temperature_c': -5.0,
                 'temperature_mention': ''}
        controle = self._controles(verdicts=[ligne])['tension_froid']
        self.assertEqual(controle['etat'], 'ok')
        self.assertIn('343,0 V sous 600,0 V', controle['valeur_texte'])
        self.assertIn('-5', controle['valeur_texte'])
        refuse = dict(ligne, conforme=False)
        self.assertEqual(self._controles(
            verdicts=[refuse])['tension_froid']['etat'], 'bloquant')

    def test_tension_chaud_quatre_jinko_sur_deye_5k_le_dit(self):
        """T4-U4-012 — 4 × Jinko 710 W en UNE chaîne sur le Deye 5 kW mono (fiches du
        ``seed_catalogue``) : la VRAIE conception (``concevoir_par_pan``) et ses VRAIS
        verdicts (``_verdicts_electriques``) ; Vmp à 70 °C = 4 × 35,3 = 141,4 V sous les
        150 V du bas de plage MPPT. La simulation retire ces heures (« Fenêtre MPPT ») :
        le contrôle doit le dire, jamais se taire (mutant : retirer ``_tension_chaud``
        ⇒ ``KeyError``)."""
        from apps.calepinage.services.chaines import concevoir_par_pan
        from apps.calepinage.services.electrique import (
            _verdicts_electriques, temperatures_site,
        )
        from apps.calepinage.services.pret_a_envoyer import GESTE_TENSION_CHAUD

        jinko = {'pmax_wc': 710.0, 'voc_v': 48.73, 'isc_a': 18.53, 'vmp_v': 40.65,
                 'imp_a': 17.47, 'temp_coeff_pmax_pct_c': -0.29,
                 'temp_coeff_voc_pct_c': -0.25}
        deye = {'n_mppt': 2, 'mppt_v_min': 150.0, 'mppt_v_max': 425.0,
                'v_max_abs': 500.0, 'i_max_mppt_a': 22.0, 'ac_kw': 5.0, 'phases': 1,
                'rendement_euro_pct': 96.5, 'v_demarrage_v': 125.0,
                'isc_max_mppt_a': 22.0}
        layout = {'version': 2, 'zones': [{'id': 'z1', 'label': 'PAN-1', 'geometry': {
            'count': 4, 'azimuthDeg': 180.0, 'tiltDeg': 15.0}}]}
        conception = concevoir_par_pan(
            layout, module_specs=jinko, onduleur_specs=deye,
            temperatures=temperatures_site(), module_designation='Panneau Jinko 710W',
            onduleur_designation='Onduleur hybride Deye 5kW Monophasé')
        self.assertEqual([c.nb_modules for c in conception.chaines], [4])
        verdicts = _verdicts_electriques(conception)
        controles = self._controles(verdicts=list(verdicts))
        self.assertEqual(controles['tension_froid']['etat'], 'ok')
        chaud = controles['tension_chaud']
        self.assertEqual(chaud['libelle'], 'Tension des chaînes par forte chaleur')
        self.assertEqual(chaud['etat'], 'a_regler')
        self.assertEqual(chaud['valeur_texte'],
                         'Par forte chaleur, la tension des panneaux (141,4 V) tombe sous la plage de '
                         'travail de cet onduleur (150,0 V)')  # R5C — plus de « borne de fiche »
        self.assertEqual(chaud['geste'], GESTE_TENSION_CHAUD)
        self.assertIn('trop courte', chaud['cause'])
        self.assertEqual(chaud['seuil_source'], 'fiche')

    def test_courant_entree_alerte_comptee_et_dite_en_mots_du_metier(self):
        """R5C-N3 — Huawei 5 kW, 8 panneaux : le verdict servi « courant par entrée » non conforme (alerte,
        non bloquant) n'était lu par aucun contrôle : « 7 bons » se taisait. Il est maintenant un contrôle
        à régler, dit avec la phrase servie (mutant : retirer ``_courant_entree`` ⇒ ``KeyError``)."""
        raison = ('le courant des panneaux (17,6 A) dépasse ce qu’une entrée de cet onduleur accepte (13,5 A)')
        ligne = {'code': 'courant_par_entree_mppt', 'conforme': False, 'bloquant': False, 'source': 'fiche',
                 'detail': '17,6 A au-dessus de la borne de fiche 13,5 A', 'raison': raison}
        controle = self._controles(verdicts=[ligne])['courant_entree']
        self.assertEqual((controle['etat'], controle['geste']), ('a_regler', 'Revoir les chaînes'))
        self.assertEqual(controle['valeur_texte'], raison[:1].upper() + raison[1:])
        self.assertNotIn('borne de fiche', controle['valeur_texte'])
        self.assertEqual(self._controles(verdicts=[dict(ligne, bloquant=True)])['courant_entree']['etat'], 'bloquant')
        ok = dict(ligne, conforme=True, raison=None, detail='10,0 A sous 13,5 A')
        self.assertEqual(self._controles(verdicts=[ok])['courant_entree']['etat'], 'ok')
        self.assertEqual(self._controles(verdicts=[dict(ok, conforme=None)])['courant_entree']['etat'], 'info')
        self.assertEqual(self._controles()['courant_entree']['valeur_texte'], 'Non évalué : chaînes non calculées')

    def test_micro_onduleurs_seuls_le_detail_servi_pas_une_fiche_incomplete(self):
        """Relecture — conception micro-onduleurs seuls : les verdicts de chaîne sont servis ``conforme: None`` avec
        ``detail = MOTIF_MICRO_SEUL`` ; la fiche n'est pas incomplète, aucun geste « Compléter la fiche »."""
        from apps.calepinage.services.chaines import MOTIF_MICRO_SEUL

        verdicts = [{'code': code, 'conforme': None, 'bloquant': False, 'source': None, 'detail': MOTIF_MICRO_SEUL}
                    for code in ('vmp_hot_over_mppt_min', 'courant_par_entree_mppt')]
        controles = self._controles(verdicts=verdicts)
        for code in ('tension_chaud', 'courant_entree'):
            with self.subTest(code=code):
                self.assertEqual((controles[code]['etat'], controles[code]['valeur_texte'], controles[code]['geste']),
                                 ('info', MOTIF_MICRO_SEUL, ''))

    def test_tension_chaud_borne_absente_non_calcule_jamais_vert(self):
        sans_borne = {'code': 'vmp_hot_over_mppt_min', 'conforme': None,
                      'bloquant': False, 'source': None, 'detail': 'borne non publiée',
                      'temperature_c': 70.0, 'temperature_mention': ''}
        controle = self._controles(verdicts=[sans_borne])['tension_chaud']
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['valeur_texte'], 'Non calculé : bas de la plage MPPT '
                         'manquant sur la fiche de l’onduleur')
        self.assertEqual(controle['geste'], 'Compléter la fiche de l’onduleur')
        dans = dict(sans_borne, conforme=True, source='fiche',
                    detail='171,8 V au-dessus de 150,0 V')
        self.assertEqual(self._controles(verdicts=[dans])['tension_chaud']['etat'], 'ok')
        self.assertEqual(self._controles()['tension_chaud']['valeur_texte'],
                         'Non évaluée : chaînes non calculées')

    def test_sans_chaine_les_trois_lignes_disent_la_cause(self):
        """ACAL2013 (D-ACAL-228) — aucune chaîne servie parce que l'onduleur de la
        conception est perdu, ou que sa fiche est incomplète : les lignes froid,
        chaud et courant disaient seulement « chaînes non calculées ». Elles
        NOMMENT maintenant la cause servie par le calcul et le geste qui la lève
        (mutant : ne plus passer ``pourquoi`` ⇒ ``cause`` vide, échec).

        Reprise (critique serveur-calepinage 2) : UN problème, UN point — la
        ligne « Matériel électrique désigné » porte le point et son lien ; les
        trois lignes restent « info » et y renvoient."""
        from types import SimpleNamespace

        from apps.calepinage.services.pret_a_envoyer import (
            CIBLE_MATERIEL, GESTE_RENVOI_MATERIEL)

        perdu = ("L'onduleur de la conception est introuvable ou archivé dans le catalogue — "
                 "désignez-le dans l'onglet Matériel électrique")
        incomplete = SimpleNamespace(resultat=None, alertes=(),
                                     manquantes=('onduleur : tension DC maximale (Vmax)',))
        cas = (({'absents': (perdu,)}, None, perdu),
               ({'absents': ()}, incomplete,
                'Fiche technique incomplète — onduleur : tension DC maximale (Vmax)'))
        for materiel, conception, cause in cas:
            controles = self._controles(materiel=materiel, conception=conception)
            for code in ('tension_froid', 'tension_chaud', 'courant_entree'):
                with self.subTest(code=code, cause=cause):
                    ligne = controles[code]
                    self.assertEqual(ligne['etat'], 'info')
                    self.assertIn('chaînes non calculées', ligne['valeur_texte'])
                    self.assertEqual((ligne['cause'], ligne['geste']),
                                     (cause, GESTE_RENVOI_MATERIEL))
                    self.assertEqual(ligne['cible'], CIBLE_MATERIEL)
        # Critique lot 24 (constat 2) — aucun module posé : la phrase décidée
        # (D-ACAL-169) et le lien vers l'étape Panneaux, jamais le Schéma.
        from apps.calepinage.services.pret_a_envoyer import CIBLE_PANNEAUX
        from apps.calepinage.services.sans_chaine import MOTIF_RIEN_A_RACCORDER

        rien = SimpleNamespace(resultat=None, manquantes=(),
                               alertes=('aucun module posé : il n’y a rien à chaîner',))
        controles = self._controles(materiel={'absents': ()}, conception=rien)
        for code in ('tension_froid', 'tension_chaud', 'courant_entree'):
            with self.subTest(code=code, cause='rien posé'):
                ligne = controles[code]
                self.assertEqual((ligne['cause'], ligne['geste'], ligne['cible']),
                                 (MOTIF_RIEN_A_RACCORDER, 'Poser les panneaux', CIBLE_PANNEAUX))
                self.assertNotIn('rien à chaîner', ligne['cause'])
        # Aucun motif nommé par le calcul : rien n'est inventé.
        muet = self._controles(materiel={'absents': ()})['tension_froid']
        self.assertEqual((muet['cause'], muet['geste'], muet['etat']), ('', '', 'info'))

    def test_chutes_et_terre_lues(self):
        troncons = {'verdicts': [{'conforme': False, 'bloquant': False,
                                  'detail': 'Chute 3,2 % pour 3 %'}],
                    'omissions': []}
        terre = [{'code': 'TERRE_OMISE', 'statut': 'omis',
                  'libelle': 'Terre non saisie', 'source': ''}]
        controles = self._controles(troncons=troncons, motifs=terre)
        self.assertEqual(controles['chutes_tension']['etat'], 'a_regler')
        self.assertEqual(controles['chutes_tension']['cause'],
                         'Chute 3,2 % pour 3 %')
        self.assertEqual(controles['terre_protections']['etat'], 'a_regler')
        self.assertEqual(controles['orientation_mppt']['etat'], 'ok')

    def test_chaque_controle_a_regler_porte_l_onglet_qui_le_regle(self):
        # ACAL1506 — « Régler » ouvre l'écran où le point se saisit, plus le
        # Schéma (mutant : remettre ``schema`` par défaut ⇒ échec).
        troncons = {'verdicts': [], 'omissions': [
            {'motif': 'Longueur du tronçon non saisie'}]}
        terre = [{'code': 'TERRE_OMISE', 'statut': 'omis',
                  'libelle': 'Terre non saisie', 'source': ''}]
        controles = self._controles(troncons=troncons, motifs=terre,
                                    etat='a_completer', points=2)
        attendus = {'verdict_electrique': 'verdict-electrique',
                    'chutes_tension': 'cheminement-cables',
                    'terre_protections': 'decisions-electriques'}
        for code, onglet in attendus.items():
            self.assertNotEqual(controles[code]['etat'], 'ok', code)
            self.assertEqual(controles[code]['cible'],
                             {'etape': 'electrique', 'onglet': onglet,
                              'champ': ''}, code)
        # Les contrôles sans écran de saisie propre restent au Schéma.
        self.assertEqual(controles['tension_froid']['cible']['onglet'],
                         'schema')


#: ACAL1703 — le registre des onglets de l'atelier, LU (jamais recopié) : ``cle`` de
#: chaque entrée d'``ONGLETS`` ; ``reglages`` est la route nommée ``/calepinage/reglages``
#: (``production/lienManque.js``).
REGISTRE_ONGLETS = ('frontend', 'src', 'features', 'calepinage', 'atelier', 'onglets.js')
ROUTES_NOMMEES = {'reglages'}


def _registre_onglets():
    """Le fichier du registre, cherché en remontant depuis ce test : la racine du dépôt
    n'est pas à la même profondeur dans le checkout complet de la CI et dans un montage
    du seul ``django_core`` (où le front n'existe pas : ``None``)."""
    for parent in pathlib.Path(__file__).resolve().parents:
        candidat = parent.joinpath(*REGISTRE_ONGLETS)
        if candidat.is_file():
            return candidat
    return None


def _cles_du_registre():
    import re

    return set(re.findall(r"\{ cle: '([^']+)'", _registre_onglets().read_text(encoding='utf-8')))


def _onglets_servis():
    """Toutes les ``cible.onglet`` que le service peut servir : ses constantes
    ``CIBLE_*``, l'onglet de chaque contrôle électrique et son défaut, et les
    cibles de « Un seul chiffre »."""
    from apps.calepinage.services import pret_a_envoyer as service

    cibles = [v for nom, v in vars(service).items()
              if nom.startswith('CIBLE_') and isinstance(v, dict)]
    cibles += [c for *_x, c in service._MOTIFS_UN_SEUL_CHIFFRE if c]
    onglets = {c['onglet'] for c in cibles if c['onglet']}
    onglets |= set(service._ONGLET_DU_CONTROLE.values())
    onglets.add(service._elec('x', 'X', 'ok', '')['cible']['onglet'])
    return onglets


class CiblesDuReglerTest(SimpleTestCase):
    """ACAL1703 — « Régler » mène toujours vers un écran qui existe."""

    def test_toute_cible_servie_est_un_onglet_du_registre_ou_une_route(self):
        # Mutant : remettre « materiel », « obstacles » ⇒ échec (clés absentes).
        # Aucun saut (ENF23) : sans le front (montage du seul ``django_core``) ce cas échoue et le dit.
        self.assertIsNotNone(_registre_onglets(), 'registre des onglets introuvable : front absent de ce montage')
        cles = _cles_du_registre()
        self.assertGreater(len(cles), 30)  # le registre est bien lu
        self.assertEqual(_onglets_servis() - cles - ROUTES_NOMMEES, set())

    def test_les_trois_cibles_menent_a_l_ecran_qui_porte_le_champ(self):
        from apps.calepinage.services import pret_a_envoyer as service

        self.assertEqual(service.CIBLE_MATERIEL['onglet'], 'materiel-electrique')
        self.assertEqual((service.CIBLE_OBSTACLES['etape'], service.CIBLE_OBSTACLES['onglet']),
                         ('toit', 'pente'))
        self.assertEqual(service.CIBLE_PERTES['onglet'], 'reglages')


DOSSIERS = 'apps.calepinage.services.reglementaire.dossiers_du_calepinage'


class ControlesDuResultatTest(SimpleTestCase):
    """ACAL859 — écart PVGIS, ombrage, pièces : aucun seuil codé."""

    def _controles(self, *, validation=None, cascade=None, dossiers=(),
                   consommation=None, roof_layout=None):
        from apps.calepinage.services.pret_a_envoyer import (
            controles_du_resultat,
        )

        resultat = {'validation': validation, 'cascade': cascade,
                    'consommation': consommation}
        calepinage = _Calepinage()
        calepinage.roof_layout = roof_layout
        with mock.patch(SERVI, return_value=resultat), \
                mock.patch(DOSSIERS, return_value={'dossiers': list(dossiers)}):
            controles = controles_du_resultat(calepinage)
        _forme_du_contrat(self, controles)
        return {c['code']: c for c in controles}

    def test_ecart_hors_tolerance_saisie_a_regler(self):
        validation = {'ecart_pct': 7.2, 'verdict': 'hors_tolerance',
                      'tolerance_pct': 5.0, 'tolerance_source': 'société',
                      'avertissement': 'Écart de 7,2 % hors tolérance.'}
        ecart = self._controles(validation=validation)['ecart_pvgis']
        self.assertEqual(ecart['etat'], 'a_regler')
        self.assertIn('7,2', ecart['valeur_texte'])
        self.assertEqual(ecart['seuil_source'], 'société')
        dedans = dict(validation, verdict='dans_la_tolerance')
        self.assertEqual(self._controles(
            validation=dedans)['ecart_pvgis']['etat'], 'ok')

    def test_sans_tolerance_info(self):
        # Mutant : un seuil codé de 5 % rangerait 7,2 % en « à régler ».
        validation = {'ecart_pct': 7.2, 'verdict': None,
                      'tolerance_pct': None, 'motif': 'aucune tolérance'}
        ecart = self._controles(validation=validation)['ecart_pvgis']
        self.assertEqual(ecart['etat'], 'info')
        self.assertIsNone(ecart['seuil_source'])

    def test_dossier_incomplet_pieces_nommees(self):
        dossier = {'statut': 'incomplet', 'pieces': [
            {'intitule': 'Plan de masse', 'obligatoire': True,
             'etat': 'a_completer'},
            {'intitule': 'Photo', 'obligatoire': False, 'etat': 'manquante'},
            {'intitule': 'Schéma', 'obligatoire': True, 'etat': 'fournie'}]}
        pieces = self._controles(dossiers=[dossier])['dossier_pieces']
        self.assertEqual(pieces['etat'], 'a_regler')
        self.assertEqual(pieces['valeur_texte'], '1 pièce(s) à fournir')
        self.assertEqual(pieces['cause'], 'Plan de masse')
        self.assertEqual(self._controles()['dossier_pieces']['etat'], 'ok')

    def test_ombrage_omis_a_regler_avec_motif(self):
        cascade = {'etapes': [{'etape': 'ombrage_proche',
                               'motif_omission': 'Aucun obstacle relevé.'}]}
        ombrage = self._controles(cascade=cascade)['ombrage_chiffre']
        self.assertEqual(ombrage['etat'], 'a_regler')
        self.assertEqual(ombrage['cause'], 'Aucun obstacle relevé.')
        cascade = {'etapes': [{
            'etape': 'ombrage_proche',
            'motif_omission': 'Omis. Champ manquant : « ombrage.shading12x24 ».'}]}
        cause = self._controles(cascade=cascade)['ombrage_chiffre']['cause']
        self.assertNotIn('ombrage.shading12x24', cause)
        self.assertIn("matrice d'ombrage", cause)
        calcule = {'etapes': [{'etape': 'ombrage_proche',
                               'motif_omission': '',
                               'perte_pct': OMBRAGE_ESSAI_PCT}]}
        self.assertEqual(self._controles(
            cascade=calcule)['ombrage_chiffre']['etat'], 'ok')
        self.assertEqual(self._controles()['ombrage_chiffre']['etat'], 'info')
        self.assertEqual(self._controles()['hypotheses_conso']['etat'], 'info')

    # Lot 69 (arrêt) — une table d'accès calculée pour une autre pose n'est
    # pas comptée par la simulation : le devis ne part pas sans le dire.
    @staticmethod
    def _pan(nom, valeurs, panneaux):
        geometrie = {'solarAccess': {'values': [1.0] * valeurs}}
        if panneaux is not None:
            geometrie['panels'] = [{'id': i} for i in range(panneaux)]
        return {'id': nom.lower(), 'label': nom, 'geometry': geometrie}

    CALCULE = {'etapes': [{'etape': 'ombrage_proche', 'motif_omission': '',
                           'perte_pct': OMBRAGE_ESSAI_PCT}]}

    def test_lot69_table_perimee_bloque_et_nomme_le_pan(self):
        layout = {'zones': [self._pan('Sud', 4, 4), self._pan('Est', 2, 12)]}
        ombrage = self._controles(cascade=self.CALCULE,
                                  roof_layout=layout)['ombrage_chiffre']
        # Même une cascade « calculée » ne couvre pas une table périmée.
        self.assertEqual(ombrage['etat'], 'bloquant')
        self.assertEqual(ombrage['valeur_texte'], 'À recalculer')
        self.assertEqual(ombrage['cause'], (
            "L'ombrage du pan « Est » date d'avant un changement de panneaux : "
            "rouvrez le toit et relancez le calcul d'ombrage avant d'envoyer"))
        self.assertEqual(ombrage['cible']['etape'], 'panneaux')
        self.assertTrue(ombrage['geste'])

    def test_lot69_plusieurs_pans_perimes_tous_nommes(self):
        layout = {'zones': [self._pan('Sud', 3, 4), self._pan('Est', 2, 12)]}
        cause = self._controles(roof_layout=layout)['ombrage_chiffre']['cause']
        self.assertTrue(cause.startswith(
            "L'ombrage des pans « Sud », « Est » date d'avant"))

    def test_lot69_table_a_jour_aucun_controle_nouveau(self):
        # Mutant : comparer à une longueur fixe, ou lire un document sans
        # ``panels`` comme périmé, bloquerait ici.
        a_jour = {'zones': [self._pan('Sud', 4, 4), self._pan('Est', 3, None)]}
        avec = self._controles(cascade=self.CALCULE, roof_layout=a_jour)
        sans = self._controles(cascade=self.CALCULE)
        self.assertEqual(avec, sans)
        self.assertEqual(avec['ombrage_chiffre']['etat'], 'ok')

    def test_lot69_obstacles_sans_table_ni_matrice_a_regler(self):
        # Cas limite : un pan qui porte des obstacles et aucune table d'accès.
        # Sans matrice d'ombrage, l'étape réelle s'omet et le contrôle dit
        # « à régler » — jamais « calculé ».
        from apps.calepinage.services.chaine_pertes import appliquer_chaine

        layout = {'zones': [{'id': 'sud', 'label': 'Sud', 'geometry': {},
                             'obstacles': [{'type': 'cheminee',
                                            'heightM': 1.2}]}]}
        serie = {'pas_minutes': 60, 'colonne_energie': 'p_w', 'points': [
            {'annee': 2020, 'mois': 6, 'jour': 21, 'heure': 12,
             'gb_i_w_m2': 800.0, 'gd_i_w_m2': 150.0, 'gr_i_w_m2': 50.0,
             'gi_w_m2': 1000.0, 'p_w': 4000.0}]}
        _, cascade = appliquer_chaine(serie, {'ombrage': {'layout': layout}})
        ombrage = self._controles(cascade=cascade,
                                  roof_layout=layout)['ombrage_chiffre']
        self.assertEqual(ombrage['etat'], 'a_regler')
        self.assertEqual(ombrage['valeur_texte'], 'Omis')
        self.assertTrue(ombrage['cause'])


#: Un pan carré d'environ 9 m × 11 m (sommets [lng, lat]).
PAN_A = [[-7.5900, 33.5700], [-7.5899, 33.5700], [-7.5899, 33.5701],
         [-7.5900, 33.5701]]


class _Document:
    def __init__(self, zones):
        self.roof_layout = {'zones': zones}


class ObstacleHorsPanTest(SimpleTestCase):
    """ACAL863 — dedans ou dehors, aucune distance écrite."""

    def _controle(self, *obstacles, vertices=PAN_A):
        from apps.calepinage.services.pret_a_envoyer import (
            controle_obstacle_hors_pan,
        )

        zone = {'id': 'a', 'label': 'A', 'vertices': vertices,
                'obstacles': list(obstacles)}
        controle = controle_obstacle_hors_pan(_Document([zone]))
        _forme_du_contrat(self, [controle])
        return controle

    def test_rectangle_dont_un_coin_depasse(self):
        # Centre DEDANS (1 m du bord nord), 4 m nord-sud : le coin sort.
        # Mutant « le seul centre » ⇒ ok, échec.
        cheminee = {'type': 'cheminee', 'centerLat': 33.57009,
                    'centerLng': -7.58995, 'lengthM': 4.0, 'widthM': 1.0}
        controle = self._controle(cheminee)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'],
                         'Cheminée / souche dépasse du pan A')
        # ACAL1971 — le geste nomme l'obstacle et le pan.
        self.assertEqual(controle['geste'],
                         "Sélectionnez l'obstacle « Cheminée / souche » "
                         'et ramenez-le dans le pan A')
        self.assertNotRegex(controle['valeur_texte'], r'\d')

    def test_pan_deja_nomme_pan_aucun_mot_double(self):
        # T4-B4-012 — « dépasse du pan Pan Sud » : un pan dont le nom dit
        # déjà « Pan » n'est pas re-préfixé.
        from apps.calepinage.services.pret_a_envoyer import (
            controle_obstacle_hors_pan,
        )

        cheminee = {'type': 'cheminee', 'centerLat': 33.57009,
                    'centerLng': -7.58995, 'lengthM': 4.0, 'widthM': 1.0}
        zone = {'id': 'a', 'label': 'Pan Sud', 'vertices': PAN_A,
                'obstacles': [cheminee]}
        controle = controle_obstacle_hors_pan(_Document([zone]))
        self.assertEqual(controle['valeur_texte'],
                         'Cheminée / souche dépasse du pan Sud')

    def test_document_ancien_l_obstacle_est_juge_au_pan_de_son_centre(self):
        """Rangé au pan A, centré dans le pan B : c'est B qui le juge et qui est nommé, sans réécrire le
        document. Un pan verrouillé ne reçoit rien ; centre hors de tout pan : le pan le plus proche."""
        import copy

        from apps.calepinage.services.pret_a_envoyer import (
            controle_obstacle_hors_pan,
        )

        pan_b = [[lng + 0.0002, lat] for lng, lat in PAN_A]
        # (est du pan B, nord-sud m, B verrouillé, texte attendu ou None quand tout va bien).
        cas = ((-7.58975, 2.0, False, None),
               (-7.58975, 40.0, False, 'Cheminée / souche dépasse du pan B'),
               (-7.58975, 2.0, True, 'Cheminée / souche dépasse du pan A'),
               (-7.58982, 2.0, False, 'Cheminée / souche dépasse du pan B'),
               (-7.58988, 2.0, False, 'Cheminée / souche dépasse du pan A'))
        for lng, nord_sud, verrouille, attendu in cas:
            with self.subTest(lng=lng, nord_sud=nord_sud, verrouille=verrouille):
                document = _Document([
                    {'id': 'a', 'label': 'A', 'vertices': PAN_A, 'obstacles': [
                        {'id': 'o1', 'type': 'cheminee', 'centerLat': 33.57005,
                         'centerLng': lng, 'lengthM': nord_sud, 'widthM': 1.0}]},
                    {'id': 'b', 'label': 'B', 'vertices': pan_b, 'verrouille': verrouille}])
                avant = copy.deepcopy(document.roof_layout)
                controle = controle_obstacle_hors_pan(document)
                self.assertEqual(controle['etat'], 'a_regler' if attendu else 'ok')
                if attendu:
                    self.assertEqual(controle['valeur_texte'], attendu)
                    self.assertIn('dans le %s' % attendu[-5:], controle['geste'])
                    self.assertEqual(controle['cible']['champ'], 'o1')
                self.assertEqual(document.roof_layout, avant)

    def test_polygone_a_cheval_sur_la_rive(self):
        lucarne = {'type': 'chien_assis', 'forme': 'polygone', 'contour': [
            [-7.59002, 33.57003], [-7.58998, 33.57003],
            [-7.58998, 33.57006]]}
        controle = self._controle(lucarne)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertIn('lucarne dépasse du pan A', controle['valeur_texte'])

    def test_cible_porte_l_id_stable_de_l_obstacle_fautif(self):
        # ACAL1971 — `cible.champ` = `id` de l'obstacle (jamais son rang) ; le
        # PREMIER fautif, même placé après un obstacle correct. Mutant : champ
        # vide ou rang « 1 » => echec.
        dedans = {'id': 'obs-ok', 'type': 'ventilation', 'centerLat': 33.57005,
                  'centerLng': -7.58995, 'lengthM': 2.0, 'widthM': 2.0}
        cheminee = {'id': 'obs-cheminee', 'type': 'cheminee',
                    'centerLat': 33.57009, 'centerLng': -7.58995,
                    'lengthM': 4.0, 'widthM': 1.0}
        controle = self._controle(dedans, cheminee)
        self.assertEqual(controle['cible'], {
            'etape': 'toit', 'onglet': 'pente', 'champ': 'obs-cheminee'})
        # Sans `id` : champ vide ; la constante partagee n'est pas mutee.
        sans_id = {k: v for k, v in cheminee.items() if k != 'id'}
        self.assertEqual(self._controle(sans_id)['cible']['champ'], '')
        from apps.calepinage.services.pret_a_envoyer import CIBLE_OBSTACLES
        self.assertEqual(CIBLE_OBSTACLES['champ'], '')
        # Tout est dans le pan : aucun obstacle vise.
        self.assertEqual(self._controle(dedans)['cible']['champ'], '')

    def test_obstacle_dans_le_pan_ok(self):
        dedans = {'type': 'ventilation', 'centerLat': 33.57005,
                  'centerLng': -7.58995, 'lengthM': 2.0, 'widthM': 2.0}
        disque = {'type': 'antenne', 'forme': 'cercle', 'rayonM': 1.0,
                  'centerLat': 33.57005, 'centerLng': -7.58995}
        self.assertEqual(self._controle(dedans, disque)['etat'], 'ok')

    def test_acal863_disque_qui_depasse_a_regler_sans_chiffre(self):
        """ACAL863 : un disque dont le pourtour sort du pan est « a_regler », sans aucun chiffre."""
        disque = {'type': 'antenne', 'forme': 'cercle', 'rayonM': 2.0,
                  'centerLat': 33.57009, 'centerLng': -7.58995}
        controle = self._controle(disque)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertTrue(controle['valeur_texte'].endswith('dépasse du pan A'))
        self.assertNotRegex(controle['valeur_texte'], r'\d')

    def test_contour_absent_info(self):
        dedans = {'type': 'ventilation', 'centerLat': 33.57005,
                  'centerLng': -7.58995, 'lengthM': 2.0, 'widthM': 2.0}
        self.assertEqual(self._controle(dedans, vertices=[])['etat'], 'info')
        sans_dimension = {'centerLat': 33.57005, 'centerLng': -7.58995}
        self.assertEqual(self._controle(sans_dimension)['etat'], 'info')


MESURES = 'apps.calepinage.services.mesures.mesures_du_document'


def _pan(nom, modules, motif='', kwc=None):
    return {'pan': nom, 'kind': 'toit', 'modules': modules, 'kwc': kwc,
            'motif': motif}


class PansVidesTest(SimpleTestCase):
    """ACAL864 — nom du pan et motif lus de ``mesures_du_document``."""

    def _controle(self, pans):
        from apps.calepinage.services.pret_a_envoyer import controle_pans_vides

        with mock.patch(MESURES, return_value={'pans': pans}):
            controle = controle_pans_vides(_Document([]))
        _forme_du_contrat(self, [controle])
        return controle

    def test_pan_vide_a_cote_d_un_pan_garni_est_une_information(self):
        """ACAL1734 (T4-X5-006) — pose sur le pan sud : info sans geste qui dit où est la pose ; relue, identique."""
        pans = [_pan('Pan sud', 8), _pan('Pan nord', 0, 'non pavé')]
        controle = self._controle(pans)
        self.assertEqual((controle['etat'], controle['valeur_texte'], controle['geste']),
                         ('info', 'Le pan nord n’a pas de panneau (la pose est sur le pan sud)', ''))
        self.assertEqual(self._controle(pans), controle)

    def test_aucun_pan_garni_reste_a_regler(self):
        controle = self._controle([_pan('B', 0, 'non pavé'),
                                   _pan('C', 0, 'non pavé')])
        self.assertEqual(controle['etat'], 'a_regler')
        nomme = self._controle([_pan('A', 8), _pan('C', 2), _pan('Pan nord', 0, 'non pavé')])
        self.assertEqual(nomme['valeur_texte'],  # jamais « pan Pan nord »
                         'Le pan nord n’a pas de panneau (la pose est sur le pan A et le pan C)')
        # ACAL1734 — toit entièrement vide : « Poser les panneaux », jamais le
        # jargon interne « non pavé ».
        self.assertEqual(controle['valeur_texte'],
                         'aucun panneau posé : le pan B et le pan C sont vides')
        self.assertNotIn('non pavé', controle['valeur_texte'])
        self.assertEqual(controle['geste'], 'Poser les panneaux')

    def test_tous_garnis_ok_et_sans_pan_info(self):
        # Hors pompage, « sans pan » reste une information (règle ACAL864 inchangée).
        with mock.patch(EST_POMPAGE, return_value=False):
            self.assertEqual(self._controle([_pan('A', 8)])['etat'], 'ok')
            self.assertEqual(self._controle([])['etat'], 'info')

    def test_pompage_sans_aucun_panneau_pose_a_regler(self):
        """Décision fondateur 05/12/2026 — un devis de pompage sans panneau posé
        n'est pas prêt à envoyer : à régler, motif en français, champ pointé."""
        with mock.patch(EST_POMPAGE, return_value=True):
            controle = self._controle([])
            self.assertEqual(controle['etat'], 'a_regler')
            self.assertEqual(controle['code'], 'pans_vides')
            self.assertIn('aucun panneau posé', controle['valeur_texte'])
            self.assertEqual(controle['geste'], 'Poser les panneaux')
            self.assertEqual(controle['cible']['etape'], 'panneaux')
            # Un pan dessiné mais garni reste ok ; un pan vide reste à régler.
            self.assertEqual(self._controle([_pan('A', 8)])['etat'], 'ok')
            self.assertEqual(
                self._controle([_pan('B', 0, 'non pavé')])['etat'], 'a_regler')

    def test_pompage_sans_pan_mais_modules_comptes_reste_info(self):
        # Ancien document sans pans mais compté à la racine : des panneaux existent.
        from apps.calepinage.services.pret_a_envoyer import controle_pans_vides

        with mock.patch(EST_POMPAGE, return_value=True), \
                mock.patch(MESURES, return_value={'pans': [], 'modules': 12}):
            controle = controle_pans_vides(_Document([]))
        self.assertEqual(controle['etat'], 'info')


class _Layout:
    def __init__(self, kwc):
        self.roof_layout = {'result': {'kwc': kwc}, 'panelWatt': 720}


class KwcCoherentTest(SimpleTestCase):
    """ACAL862 — ``result.kwc`` contre « modules × Wc de la fiche »."""

    def _controle(self, annonce, fiche):
        from apps.calepinage.services.pret_a_envoyer import (
            controle_kwc_coherent,
        )

        with mock.patch(MESURES, return_value={'kwc': fiche, 'pans': []}):
            controle = controle_kwc_coherent(_Layout(annonce))
        _forme_du_contrat(self, [controle])
        return controle

    def test_ecart_nomme_les_deux_valeurs(self):
        # 182 × 710 Wc = 129,22 kWc ; le document garde 182 × 720 Wc.
        controle = self._controle(131.04, 182 * 710 / 1000)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'],
                         'le résumé enregistré du calepinage annonce 131,04 kWc, la fiche des '
                         'modules donne 129,22 kWc')
        self.assertEqual(controle['geste'], 'Enregistrer le calepinage')

    def test_egalite_ok(self):
        self.assertEqual(self._controle(129.22, 129.2200001)['etat'], 'ok')

    def test_module_sans_puissance_info(self):
        self.assertEqual(self._controle(131.04, None)['etat'], 'info')
        self.assertEqual(self._controle(None, 129.22)['etat'], 'info')

    # Les cas suivants lisent un VRAI document : ``mesures_du_document`` et ``pans_du_document`` ne sont
    # pas remplacés. ``result.kwc`` est le résumé du TOIT seul (contrat écrit) ; le champ au sol vit dans
    # ``poseSurfaces``. Le chiffre servi est le TOTAL DU SITE : celui de l'en-tête de l'atelier
    # (``surfacePose.js::totalPose`` = somme des ``zones[].geometry.kwc`` + modules × ``moduleWc`` des surfaces).
    @staticmethod
    def _document(result_kwc, *, toit=True, sol=True, wc_sol=710):
        zones = [{'id': 'z1', 'label': 'Toit', 'geometry': {
            'count': 6, 'kwc': 4.26, 'moduleId': 'm710'}}] if toit else []
        surfaces = [{'id': 's1', 'kind': 'sol', 'moduleWc': wc_sol, 'tiltDeg': 20, 'rowAzimuthDeg': 180,
                     'engine': {'modules': 40}}] if sol else []
        return {'version': 2, 'panelWatt': 710, 'modules': [{'id': 'm710', 'pmaxWc': 710}],
                'result': {'panels': 6 if toit else 0, 'kwc': result_kwc}, 'zones': zones,
                'poseSurfaces': surfaces}

    def _controle_du_document(self, layout):
        from apps.calepinage.services.pret_a_envoyer import (
            controle_kwc_coherent,
        )

        calepinage = _Layout(0)
        calepinage.roof_layout = layout
        controle = controle_kwc_coherent(calepinage)
        _forme_du_contrat(self, [controle])
        return controle

    def test_toit_et_champ_au_sol_coherents_affichent_le_total_du_site(self):
        # 4,26 kWc de toit + 40 × 710 Wc de champ au sol = 32,66 kWc : le chiffre de l'en-tête, pas le toit seul.
        controle = self._controle_du_document(self._document(4.26))
        self.assertEqual(controle['etat'], 'ok')
        self.assertEqual(controle['valeur_texte'], '32,66 kWc')

    def test_champ_au_sol_seul_affiche_sa_puissance_jamais_zero(self):
        # Aucun pan de toit (cas normal après « Enregistrer » sur un pan unique) : ``result.kwc`` vaut 0.
        controle = self._controle_du_document(self._document(0, toit=False))
        self.assertEqual(controle['etat'], 'ok')
        self.assertEqual(controle['valeur_texte'], '28,40 kWc')

    def test_ecart_du_toit_reste_a_regler_et_dit_d_ou_vient_chaque_nombre(self):
        controle = self._controle_du_document(self._document(4.5))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(
            controle['valeur_texte'],
            'le résumé enregistré du calepinage annonce 32,90 kWc au total (toit 4,50 + surfaces de pose 28,40), '
            'la fiche des modules donne 32,66 kWc (toit 4,26 + surfaces de pose 28,40)')
        self.assertEqual(controle['geste'], 'Enregistrer le calepinage')

    def test_ecart_du_sol_reste_a_regler(self):
        # Le champ au sol déjà compté dans ``result.kwc`` (toit 4,26 + sol 28,40) : le sol serait compté deux fois.
        controle = self._controle_du_document(self._document(4.26 + 28.4))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(
            controle['valeur_texte'],
            'le résumé enregistré du calepinage annonce 61,06 kWc au total (toit 32,66 + surfaces de pose 28,40), '
            'la fiche des modules donne 32,66 kWc (toit 4,26 + surfaces de pose 28,40)')

    def test_champ_au_sol_sans_puissance_de_module_non_verifiable(self):
        controle = self._controle_du_document(self._document(4.26, wc_sol=None))
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['valeur_texte'], 'Non vérifiable')


LEAD = 'apps.crm.selectors.get_company_lead'
#: ACAL2012 — la cible se lit sur la conception rangée (plus ``cible_depuis_lead``).
CIBLE = 'apps.calepinage.services.devis_retenu.cible_de_la_conception'


def _cible(motif_code=None, refus=None):
    return {'panneaux': None if refus else 10, 'panel_watt': 710, 'kwc': None,
            'source': 'factures', 'refus': refus, 'motif_code': motif_code}


class TailleSansFactureTest(SimpleTestCase):
    """ACAL861 — la condition de ``devis.taille_non_dimensionnee``, lue."""

    def _controle(self, cible, *, kwc=131.04, lead_id=3):
        from apps.calepinage.services.pret_a_envoyer import (
            controle_taille_sans_facture,
        )

        calepinage = _Calepinage(lead_id=lead_id)
        # Le document n'a AUCUN bloc ``consumption`` (lead avec facture).
        calepinage.roof_layout = {'zones': []}
        with mock.patch(LEAD, return_value=object()), \
                mock.patch(CIBLE, return_value=cible), \
                mock.patch(MESURES, return_value={'kwc': kwc, 'pans': []}):
            controle = controle_taille_sans_facture(calepinage)
        _forme_du_contrat(self, [controle])
        return controle

    def test_lead_sans_facture_ni_taille_a_regler(self):
        controle = self._controle(_cible('facture_absente', 'Facture absente.'))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'], 'le toit est rempli : 131,04 kWc')
        self.assertEqual(controle['geste'], 'Saisir la facture')
        self.assertEqual(controle['cible']['champ'], 'facture')

    def test_lead_avec_facture_sans_consumption_ok(self):
        # Mutant « absence de consumption.courbe24 » ⇒ orange ici, échec.
        self.assertEqual(self._controle(_cible())['etat'], 'ok')

    def test_libelle_dit_ce_qui_est_verifie(self):
        # ACAL1332 (D-ACAL-77) : plus de « dimensionnée » pour une taille que rien n'a comparée.
        controle = self._controle(_cible())
        self.assertEqual(controle['libelle'], 'Facture ou taille souhaitée renseignée')
        self.assertNotIn('imensionn', controle['libelle'] + controle['valeur_texte'])

    def test_autre_refus_ne_pose_pas_la_question(self):
        ci = _cible(None, 'Lead commercial/industriel : étude C&I.')
        self.assertEqual(self._controle(ci)['etat'], 'ok')

    def test_sans_facture_ni_taille_aucun_balayage_reponse_identique(self):
        """ACAL1342 — un lead résidentiel sans facture ni taille souhaitée : la réponse
        est celle du moteur (« facture absente »), sans lancer ``cible_depuis_lead`` ;
        dès qu'un champ dimensionnant est rempli, le moteur tranche comme avant."""
        from types import SimpleNamespace

        from apps.calepinage.services.pret_a_envoyer import controle_taille_sans_facture

        attendu = self._controle(_cible('facture_absente', 'Facture absente.'))
        vide = dict(type_installation='residentiel', facture_hiver=None, facture_ete='',
                    conso_mensuelle_kwh=None, taille_souhaitee_kwc=None)
        for lead, appels in ((SimpleNamespace(**vide), 0),
                             (SimpleNamespace(**dict(vide, facture_hiver=900)), 1),
                             (SimpleNamespace(**dict(vide, type_installation='commercial')), 1)):
            calepinage = _Calepinage(lead_id=3)
            calepinage.roof_layout = {'zones': []}
            with mock.patch(LEAD, return_value=lead), \
                    mock.patch(CIBLE, return_value=_cible('facture_absente', 'Facture absente.')) as balayage, \
                    mock.patch(MESURES, return_value={'kwc': 131.04, 'pans': []}):
                controle = controle_taille_sans_facture(calepinage)
            self.assertEqual(balayage.call_count, appels, lead)
            self.assertEqual(controle, attendu)

    def test_puissance_inconnue_info_et_sans_lead(self):
        self.assertEqual(self._controle(_cible('facture_absente', 'x'),
                                        kwc=None)['etat'], 'info')
        self.assertEqual(self._controle(None, lead_id=None)['etat'],
                         'a_regler')


HYPOTHESES = 'apps.calepinage.services.hypotheses_toit.avertissements_hypotheses'


def _ctrl(code, etat):
    from apps.calepinage.services.pret_a_envoyer import _controle

    return _controle(code, code, etat, '')


ANNONCEE = 'apps.ventes.selectors_calepinage.production_annoncee_du_devis'
REFUS_BATTERIE = 'apps.ventes.selectors_calepinage.refus_batterie_du_devis'


class _DevisPose:
    pk = 41


class UnSeulChiffreTest(SimpleTestCase):
    """ACAL1171 — le chiffre que le PDF du devis imprimera : la pose ou la ville."""

    def _controle(self, lu, *, devis=_DevisPose(), refus=None):
        from apps.calepinage.services.pret_a_envoyer import (
            controle_un_seul_chiffre)

        with mock.patch(ANNONCEE, return_value=lu) as lecture, \
                mock.patch(REFUS_BATTERIE, return_value=refus):
            controle = controle_un_seul_chiffre(_Calepinage(devis=devis))
        _forme_du_contrat(self, [controle])
        self.assertNotEqual(controle['etat'], 'bloquant')
        return controle, lecture

    @staticmethod
    def _lu(motif='', *, servie=False, regles=True, signe=False, apres=False):
        # ``apres`` : clé ``cree_apres_le_niveau`` du bloc de ventes (ACAL2055).
        return {'regles_a_jour': regles, 'servie': servie, 'motif': motif,
                'signe': signe, 'cree_apres_le_niveau': apres}

    def test_base_servie_ok_et_lecture_bornee_societe(self):
        controle, lecture = self._controle(self._lu(servie=True))
        self.assertEqual(controle['etat'], 'ok')
        self.assertEqual(controle['valeur_texte'],
                         'Le devis imprimera la production de cette pose')
        lecture.assert_called_once()
        self.assertEqual(lecture.call_args.args[0], 41)
        self.assertEqual(lecture.call_args.args[1].id, 7)

    def test_lot69_batterie_non_lue_a_regler_non_bloquant_avec_la_cause(self):
        # D-ACAL-311 : production servie, mais le brouillon n'a pas lu la batterie
        # du calepinage → à régler, la cause de ventes est rendue telle quelle.
        refus = {'cause': 'le devis n’a pas pu lire la batterie du calepinage : '
                          'relancer la simulation du calepinage du devis',
                 'geste': 'x'}
        with mock.patch(REFUS_BATTERIE, return_value=refus) as lu_refus:
            from apps.calepinage.services.pret_a_envoyer import (
                controle_un_seul_chiffre)
            with mock.patch(ANNONCEE, return_value=self._lu(servie=True)):
                controle = controle_un_seul_chiffre(_Calepinage(devis=_DevisPose()))
        _forme_du_contrat(self, [controle])
        self.assertEqual(controle['code'], 'un_seul_chiffre')
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['cause'], refus['cause'])
        self.assertTrue(controle['geste'])
        self.assertEqual(lu_refus.call_args.args[0], 41)
        self.assertEqual(lu_refus.call_args.args[1].id, 7)
        # Sans refus : la ligne reste « ok ». Production à régler : elle passe d'abord.
        self.assertEqual(self._controle(self._lu(servie=True))[0]['etat'], 'ok')
        lu = self._lu('simulation absente')
        self.assertEqual(self._controle(lu, refus=refus)[0]['cause'], 'simulation absente')

    def test_base_servie_mais_incomplete_reste_a_regler(self):
        # D-ACAL-310 : le motif « incomplète » (féminin) ne contient pas « incomplet » :
        # la ligne se lit sur le fait ``incomplete`` du sélecteur, pas sur un mot.
        lu = self._lu('production du rapport d\u2019étude retenue, simulation '
                      'incomplète (borne haute) : 2 pertes non renseignées',
                      servie=True)
        lu['incomplete'] = True
        controle, _ = self._controle(lu)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['geste'], 'Renseigner les 2 pertes manquantes')
        self.assertEqual(controle['cible']['onglet'], 'reglages')

    def test_simulation_absente_a_lancer(self):
        for motif in ('aucune simulation du calepinage',
                      'aucun calepinage lié'):
            controle, _ = self._controle(self._lu(motif))
            self.assertEqual(controle['etat'], 'a_regler', motif)
            self.assertEqual(controle['geste'], 'Lancer la simulation')
            self.assertEqual(controle['cause'], motif)

    def test_simulation_perimee_a_relancer(self):
        motif = 'la conception a changé depuis la simulation'
        controle, _ = self._controle(self._lu(motif))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['geste'], 'Relancer la simulation')
        self.assertEqual(controle['cause'], motif)

    def test_resultat_incomplet_nomme_les_pertes_a_renseigner(self):
        controle, _ = self._controle(self._lu(
            'résultat incomplet : 3 pertes non renseignées'))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['geste'], 'Renseigner les 3 pertes manquantes')
        self.assertEqual(controle['cible']['onglet'], 'reglages')
        controle, _ = self._controle(self._lu(
            'résultat du calepinage incomplet'))
        self.assertEqual(controle['geste'], 'Renseigner les pertes manquantes')

    def test_motif_incomplete_au_feminin_non_servi_renseigne_les_pertes(self):
        controle, _ = self._controle(self._lu(
            'simulation incompl\u00e8te : 2 pertes non renseign\u00e9es'))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['geste'], 'Renseigner les 2 pertes manquantes')
        self.assertEqual(controle['cible']['onglet'], 'reglages')

    def test_kwc_du_devis_different_a_resynchroniser(self):
        for motif in ('lignes du devis différentes du calepinage',
                      'Conception modifiée depuis le devis : '
                      'resynchronisez le devis.'):
            controle, _ = self._controle(self._lu(motif))
            self.assertEqual(controle['etat'], 'a_regler', motif)
            self.assertEqual(controle['geste'], 'Resynchroniser le devis')

    def test_agricole_le_motif_du_resolveur_est_rendu_tel_quel(self):
        motif = 'un pan sans inclinaison ou orientation lisible'
        controle, _ = self._controle(self._lu(motif))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['cause'], motif)

    def test_acal1709_devis_recent_a_regles_anciennes_a_resynchroniser(self):
        lu = self._lu('la conception a changé depuis la simulation', regles=False, apres=True)  # simulation périmée
        controle, _ = self._controle(lu)
        self.assertEqual((controle['etat'], controle['geste'], controle['cible']['etape'], controle['valeur_texte']),
                         ('a_regler', 'Resynchroniser le devis', 'documents',
                          'Le devis retombera sur le standard de la ville'))
        self.assertIn('21/11', controle['cause'])
        relu, lecture = self._controle(lu)  # relire : recalculé à chaque lecture, identique
        self.assertEqual((relu, lecture.call_count), (controle, 1))

    def test_acal2056_devis_signe_info_sans_geste_non_signe_garde_le_geste(self):
        """ACAL2056 (D-ACAL-223) — signé ⇒ ``info``, la phrase décidée, aucun
        geste ; le même devis non signé garde « Resynchroniser le devis ».
        Mutant : ne pas lire ``signe`` ⇒ ``a_regler`` avec geste ⇒ rouge."""
        phrase = ('Ce devis est signé : il garde la production standard de la '
                  'ville, il ne sera pas modifié.')
        cas_signes = (self._lu('base de la ville', regles=False, signe=True,
                               apres=True),
                      self._lu('lignes du devis différentes du calepinage',
                               signe=True, apres=True),
                      self._lu('Conception modifiée depuis le devis : '
                               'resynchronisez le devis.', signe=True,
                               apres=True))
        for lu in cas_signes:
            controle, _ = self._controle(lu)
            self.assertEqual(controle['etat'], 'info', lu)
            self.assertEqual(controle['geste'], '', lu)
            self.assertEqual(controle['valeur_texte'], phrase, lu)
        for lu in cas_signes:
            controle, _ = self._controle(dict(lu, signe=False))
            self.assertEqual(controle['etat'], 'a_regler', lu)
            self.assertEqual(controle['geste'], 'Resynchroniser le devis', lu)
        # Signé et servi : la pose est imprimée, la ligne reste verte.
        controle, _ = self._controle(self._lu(servie=True, signe=True))
        self.assertEqual(controle['etat'], 'ok')

    def test_info_sans_verdict_ni_geste(self):
        controle, _ = self._controle(
            self._lu('règles d’avant le 21/11', regles=False, apres=False))
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['geste'], '')
        cas = (self._lu('règles d’avant le 21/11', regles=False),
               self._lu('marché non résidentiel'),
               self._lu('aucune base rangée au bloc horaire'),
               self._lu('calepinage illisible'), None)
        for lu in cas:
            controle, _ = self._controle(lu)
            self.assertEqual(controle['etat'], 'info', lu)
            self.assertEqual(controle['geste'], '', lu)

    def test_sans_devis_lie_info_et_aucune_lecture(self):
        controle, lecture = self._controle(self._lu(servie=True), devis=None)
        self.assertEqual(controle['etat'], 'info')
        lecture.assert_not_called()


COMPATIBILITE = 'apps.ventes.selectors.compatibilite_du_materiel'
MATERIEL = 'apps.calepinage.services.electrique.resoudre_materiel'
EQUIPEMENTS = 'apps.calepinage.services.equipements.equipements_du_calepinage'
CONCEPTION_LIEE = 'apps.calepinage.services.devis_retenu.conception_du_devis_lie'


class CompatibiliteTest(SimpleTestCase):
    """ACAL906 — le verdict de ventes (ACAL901), relayé : le pire des deux."""

    def _controle(self, servi, *, produits=None, batterie=None, verdicts=(),
                  devis_id=None):
        """``verdicts`` : les verdicts électriques SERVIS de la pose
        (``GET resultat/`` → ``electrique.verdicts``) ; vide = aucune pose.
        ``devis_id`` : le devis lié (critique lot22, F2)."""
        from apps.calepinage.services.pret_a_envoyer import (
            controle_compatibilite)

        calepinage = _Calepinage()
        calepinage.devis_id = devis_id
        calepinage.resultat = {'entree_electrique': {
            'batterie': {'produit': batterie}} if batterie else {}}
        materiel = {'produits': produits or {'module': 11, 'onduleur': 12},
                    'absents': ('onduleur non désigné',)}
        resultat = {'electrique': {'verdicts': list(verdicts)}} if verdicts else {}
        with mock.patch(MATERIEL, return_value=materiel), \
                mock.patch(SERVI, return_value=resultat), \
                mock.patch(EQUIPEMENTS, return_value={}):
            with mock.patch(COMPATIBILITE, return_value=servi) as lecture:
                controle = controle_compatibilite(calepinage)
        _forme_du_contrat(self, [controle])
        return controle, lecture

    @staticmethod
    def _servi(statut, raisons=(), batterie=None):
        return {'panneau_onduleur': {'statut': statut,
                                     'raisons': list(raisons)},
                'batterie_onduleur': batterie}

    def test_incompatible_a_regler_avec_les_raisons_servies(self):
        controle, lecture = self._controle(self._servi(
            'incompatible', ['Voc à froid au-dessus du maximum']))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'], 'Incompatible')
        self.assertEqual(controle['cause'], 'Voc à froid au-dessus du maximum')
        self.assertEqual(controle['geste'], 'Revoir le choix du matériel')
        self.assertEqual(lecture.call_args.args[:2], (11, 12))

    def test_reserve_a_regler_avec_les_raisons_d_alerte(self):
        controle, _ = self._controle(self._servi('reserve', ['écrêtage']))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['cause'], 'écrêtage')

    def test_compatible_ok(self):
        controle, _ = self._controle(self._servi('compatible'))
        self.assertEqual(controle['etat'], 'ok')
        self.assertEqual(controle['geste'], '')

    def test_inconnu_info_avec_les_champs_manquants(self):
        controle, _ = self._controle(self._servi(
            'inconnu', ['complétez la fiche : Vmax onduleur']))
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['valeur_texte'], 'Non vérifiable')
        self.assertIn('Vmax onduleur', controle['cause'])

    def test_le_pire_des_deux_verdicts_l_emporte(self):
        batterie = {'statut': 'incompatible', 'raisons': ['tension hors plage']}
        controle, lecture = self._controle(
            self._servi('compatible', batterie=batterie), batterie=21)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['cause'], 'tension hors plage')
        self.assertEqual(lecture.call_args.args[3], 21)
        controle, _ = self._controle(self._servi(
            'inconnu', ['fiche vide'],
            batterie={'statut': 'compatible', 'raisons': []}))
        self.assertEqual(controle['etat'], 'info')

    def test_materiel_non_designe_info_sans_lecture(self):
        controle, lecture = self._controle(
            self._servi('compatible'), produits={'module': 11})
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['cause'], 'onduleur non désigné')
        lecture.assert_not_called()

    # ── Rejeu R59 (obs. 1) — une pose RÉELLE est jugée sur elle-même : la carte
    # LIT les verdicts électriques servis de la pose, jamais la configuration
    # supposée par le balayage de ventes (8 panneaux à −5 °C quand la pose en
    # compte 23 à 4,2 °C).
    @staticmethod
    def _ligne(code, conforme, *, bloquant=False, raison=None, detail='',
               temperature_c=None, source='fiche'):
        return {'code': code, 'libelle': code, 'conforme': conforme,
                'bloquant': bloquant, 'source': source, 'detail': detail,
                'raison': raison, 'temperature_c': temperature_c}

    def _pose_saine(self, **remplacees):
        lignes = {code: self._ligne(code, True) for code in (
            'voc_cold_under_vmax', 'vmp_cold_under_mppt_max',
            'vmp_hot_over_mppt_min', 'courant_par_entree_mppt')}
        lignes.update(remplacees)
        return list(lignes.values()) + [self._ligne('ratio_dc_ac', False)]

    def test_acal2145_alerte_propre_et_refus_bloquant_de_ligne_incompatible(self):
        """Rejeu du 21/12 (ACAL2145 bis) — tension par grand froid et courant d'entrée BLOQUANTS (portés par
        leurs lignes), plus une simple alerte propre (haut de la plage MPPT) : la carte dit « Incompatible »,
        comme le refus du devis, jamais « Compatible sous réserve ». Mutant « statut des seuls refus propres »
        ⇒ rouge."""
        voc = self._ligne('voc_cold_under_vmax', False, bloquant=True,
                          raison='la tension par grand froid dépasse le maximum de l’onduleur')
        courant = self._ligne('courant_par_entree_mppt', False, bloquant=True,
                              raison='le courant des panneaux dépasse l’entrée de l’onduleur')
        alerte = self._ligne('vmp_cold_under_mppt_max', False,
                             raison='la tension par grand froid sort du haut de la plage')
        controle, _ = self._controle(
            self._servi('reserve', ['configuration supposée']),
            verdicts=self._pose_saine(voc_cold_under_vmax=voc, courant_par_entree_mppt=courant,
                                      vmp_cold_under_mppt_max=alerte))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'], 'Incompatible')
        self.assertIn('grand froid dépasse le maximum', controle['cause'])
        self.assertNotIn('configuration supposée', controle['cause'])

    def test_pose_reelle_bloquante_incompatible_sur_la_pose(self):
        # Le seul verdict de chaîne qu'aucune ligne de détail ne porte (le haut
        # de la plage MPPT par grand froid) : la carte le compte elle-même.
        mppt = self._ligne('vmp_cold_under_mppt_max', False, bloquant=True,
                           raison='la tension des panneaux par grand froid '
                                  'dépasse le haut de la plage de l’onduleur',
                           temperature_c=4.2)
        controle, lecture = self._controle(
            self._servi('reserve', ['écrêtage supposé']),
            verdicts=self._pose_saine(vmp_cold_under_mppt_max=mppt),
            devis_id=41)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'], 'Incompatible')
        self.assertEqual(controle['cause'],
                         'Pose relue : La tension des panneaux par grand froid '
                         'dépasse le haut de la plage de l’onduleur, à 4,2 °C')
        self.assertNotIn('supposé', controle['cause'])
        self.assertEqual(controle['geste'], 'Revoir le choix du matériel')
        self.assertEqual(lecture.call_args.args[:2], (11, 12))
        # La pose refuse d'elle-même : le devis n'est pas interrogé.
        self.assertEqual(lecture.call_args.kwargs, {})

    def test_refus_porte_par_une_ligne_de_detail_la_carte_y_renvoie(self):
        """Critique lot22 (F1) — un refus de chaîne qu'une ligne de contrôle
        porte déjà (courant d'entrée, grand froid, forte chaleur) : la carte
        passe en information et nomme cette ligne, en mots ; un seul point."""
        courant = self._ligne('courant_par_entree_mppt', False,
                              raison='le courant des panneaux dépasse ce '
                                     'qu’une entrée de cet onduleur accepte')
        controle, _ = self._controle(
            self._servi('incompatible', ['fenêtre supposée']),
            verdicts=self._pose_saine(courant_par_entree_mppt=courant))
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['valeur_texte'],
                         'Voir « Courant des panneaux face à l’entrée de l’onduleur »')
        self.assertEqual(controle['cause'],
                         'Pose relue : Le courant des panneaux dépasse ce '
                         'qu’une entrée de cet onduleur accepte — ce point est '
                         'compté sur la ligne « Courant des panneaux face à '
                         'l’entrée de l’onduleur »')
        self.assertNotIn('supposée', controle['cause'])
        voc = self._ligne('voc_cold_under_vmax', False,
                          raison='la tension des panneaux par grand froid '
                                 'dépasse ce que l’onduleur admet',
                          temperature_c=4.2)
        chaud = self._ligne('vmp_hot_over_mppt_min', False,
                            raison='la chaîne passe sous le bas de la plage')
        controle, _ = self._controle(
            self._servi('compatible'),
            verdicts=self._pose_saine(voc_cold_under_vmax=voc,
                                      vmp_hot_over_mppt_min=chaud))
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['valeur_texte'],
                         'Voir « Tension des chaînes par grand froid » et '
                         '« Tension des chaînes par forte chaleur »')
        self.assertIn('à 4,2 °C', controle['cause'])
        self.assertIn('sur les lignes « Tension des chaînes par grand froid »',
                      controle['cause'])

    def test_lot70_refus_bloquants_de_ligne_seuls_incompatible_comme_le_devis(self):
        """Lot 70 (R5, B1) — tension par grand froid et courant d'entrée BLOQUANTS, portés par leurs lignes, et
        AUCUN autre refus : la carte dit « Incompatible » (à régler), cite les chiffres de la pose et renvoie aux
        lignes — le même prédicat que la garde du devis (``refus_du_couple_sur_la_pose`` : tout refus bloquant),
        jamais « Voir … » en information. Mutant « seuls les refus propres font Incompatible » ⇒ rouge."""
        voc = self._ligne('voc_cold_under_vmax', False, bloquant=True,
                          raison='la tension à vide des chaînes, 51,3 V, dépasse les 40,0 V admis',
                          temperature_c=-5.0)
        courant = self._ligne('courant_par_entree_mppt', False, bloquant=True,
                              raison='le courant des panneaux, 111,5 A, dépasse les 22,0 A d’une entrée')
        controle, _ = self._controle(
            self._servi('reserve', ['configuration supposée']),
            verdicts=self._pose_saine(voc_cold_under_vmax=voc, courant_par_entree_mppt=courant))
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'], 'Incompatible')
        for chiffre in ('51,3 V', '40,0 V', '111,5 A', '22,0 A'):
            self.assertIn(chiffre, controle['cause'])
        self.assertNotIn('configuration supposée', controle['cause'])

    def test_pose_reelle_conforme_mais_le_devis_refusera_le_couple(self):
        """Critique lot22 (F2) — la carte ne dit JAMAIS « Compatible » quand la
        génération du devis refusera ce couple : elle reste à régler et dit les
        deux faits, la raison du devis et où la régler."""
        from apps.calepinage.services.pret_a_envoyer import CIBLE_MATERIEL

        refus = 'le courant des panneaux dépasse ce qu’une entrée accepte'
        servi = {**self._servi('incompatible', ['fenêtre supposée']),
                 'refus_au_devis': refus}
        controle, lecture = self._controle(
            servi, verdicts=self._pose_saine(), devis_id=41)
        self.assertEqual(lecture.call_args.kwargs, {'devis_id': 41})
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertNotEqual(controle['valeur_texte'], 'Compatible')
        self.assertEqual(controle['valeur_texte'], 'Le devis refusera ce couple')
        self.assertEqual(
            controle['cause'],
            'La pose relue respecte les limites de l’onduleur, mais le devis '
            'refusera ce couple panneau / onduleur : ' + refus + '. Pour le '
            'régler : choisir un autre module ou remplacer l’onduleur dans le '
            'devis, puis resynchroniser')
        self.assertEqual(controle['geste'], 'Revoir le choix du matériel')
        self.assertEqual(controle['cible'], CIBLE_MATERIEL)
        # Le devis lié laisse passer le couple : la pose fait foi.
        controle, _ = self._controle(
            {**self._servi('incompatible', ['fenêtre supposée']),
             'refus_au_devis': None},
            verdicts=self._pose_saine(), devis_id=41)
        self.assertEqual((controle['etat'], controle['valeur_texte'],
                          controle['cause']), ('ok', 'Compatible', ''))
        # Sans devis lié, aucun devis à générer : rien n'est demandé à ventes.
        controle, lecture = self._controle(
            self._servi('incompatible', ['fenêtre supposée']),
            verdicts=self._pose_saine())
        self.assertEqual(lecture.call_args.kwargs, {})
        self.assertEqual(controle['valeur_texte'], 'Compatible')

    def test_refus_du_devis_sur_un_point_deja_porte_reste_une_information(self):
        """F1 + F2 — le refus du devis s'ajoute au renvoi, sans second point."""
        courant = self._ligne('courant_par_entree_mppt', False,
                              raison='le courant dépasse l’entrée')
        servi = {**self._servi('incompatible'), 'refus_au_devis': 'courant'}
        controle, lecture = self._controle(
            servi, verdicts=self._pose_saine(courant_par_entree_mppt=courant),
            devis_id=41)
        self.assertEqual(lecture.call_args.kwargs, {'devis_id': 41})
        self.assertEqual(controle['etat'], 'info')
        self.assertTrue(controle['cause'].endswith(
            ' ; et le devis refusera ce couple panneau / onduleur : courant'))

    def test_borne_absente_fiche_incomplete_jamais_compatible(self):
        """Obs. 2 — une borne absente n'est JAMAIS remplacée pour conclure :
        « Fiche incomplète », le champ nommé en clair, le geste et le lien."""
        from apps.calepinage.services.pret_a_envoyer import CIBLE_MATERIEL

        manque = self._ligne('voc_cold_under_vmax', None, bloquant=True,
                             source=None, detail='borne non publiée')
        controle, _ = self._controle(
            self._servi('compatible'),
            verdicts=self._pose_saine(voc_cold_under_vmax=manque))
        self.assertEqual(controle['etat'], 'info')
        self.assertEqual(controle['valeur_texte'], 'Fiche incomplète')
        self.assertIn('tension DC maximale absolue', controle['cause'])
        self.assertEqual(controle['geste'], 'Compléter la fiche de l’onduleur')
        self.assertEqual(controle['cible'], CIBLE_MATERIEL)

    def test_sans_pose_ou_micro_seul_le_verdict_de_ventes_reste(self):
        from apps.calepinage.services.chaines import MOTIF_MICRO_SEUL

        micro = [self._ligne(code, None, source=None, detail=MOTIF_MICRO_SEUL)
                 for code in ('voc_cold_under_vmax', 'courant_par_entree_mppt')]
        for verdicts in ((), micro):
            with self.subTest(verdicts=bool(verdicts)):
                controle, _ = self._controle(
                    self._servi('reserve', ['écrêtage supposé']),
                    verdicts=verdicts)
                self.assertEqual(controle['valeur_texte'],
                                 'Compatible sous réserve')
                self.assertEqual(controle['cause'], 'écrêtage supposé')


class UnPointParProblemeTest(SimpleTestCase):
    """Critique lot22 (F1, F2) — par ``agreger`` (le compte que lisent le rail,
    la pastille, l'assistant et le devis via ``points_a_regler``) : un problème
    de chaîne ajoute UN point, jamais deux (ligne de détail + carte)."""

    _ligne = staticmethod(CompatibiliteTest._ligne)
    _pose_saine = CompatibiliteTest._pose_saine
    _servi = staticmethod(CompatibiliteTest._servi)

    def _lu(self, verdicts, servi, *, devis_id=None, absents=()):
        from apps.calepinage.services.pret_a_envoyer import (
            PRODUCTEURS_ELECTRIQUE, agreger)

        calepinage = _Calepinage()
        calepinage.devis_id = devis_id
        publication = {'publiable': True, 'motifs': [], 'etat': 'pret', 'points': 0}
        materiel = {'absents': tuple(absents), 'produits': {'module': 11, 'onduleur': 12}}
        resultat = {'electrique': {'verdicts': list(verdicts)}, 'ratio_dc_ac': None}
        with mock.patch(PUBLIABLE, return_value=(publication, None, materiel)), \
                mock.patch(SERVI, return_value=resultat), \
                mock.patch(TRONCONS, return_value={}), \
                mock.patch(CONCEPTION_LIEE, return_value=None), \
                mock.patch(EQUIPEMENTS, return_value={}), \
                mock.patch(COMPATIBILITE, return_value=servi):
            lu = agreger(calepinage, PRODUCTEURS_ELECTRIQUE, etape='electrique')
        return lu['nombre_a_regler'] + lu['nombre_bloquants'], {
            c['code']: c for c in lu['controles']}

    def test_un_refus_de_chaine_compte_un_point_pas_deux(self):
        servi = self._servi('incompatible', ['fenêtre supposée'])
        sain, controles = self._lu(self._pose_saine(), servi)
        self.assertEqual(controles['compatibilite_equipements']['etat'], 'ok')
        for code, ligne_de_detail in (
                ('courant_par_entree_mppt', 'courant_entree'),
                ('voc_cold_under_vmax', 'tension_froid'),
                ('vmp_hot_over_mppt_min', 'tension_chaud')):
            with self.subTest(code=code):
                refus = self._ligne(code, False, raison='refus de la pose')
                compte, controles = self._lu(
                    self._pose_saine(**{code: refus}), servi)
                self.assertEqual(compte, sain + 1)  # 1 point, pas 2
                self.assertEqual(controles[ligne_de_detail]['etat'], 'a_regler')
                self.assertEqual(
                    controles['compatibilite_equipements']['etat'], 'info')

    def test_onduleur_non_designe_compte_un_point_pas_quatre(self):
        """Reprise ACAL2013 (critique serveur-calepinage 2) — onduleur non
        désigné, aucune chaîne servie : « Matériel électrique désigné » porte UN
        point ; froid, chaud et courant restent « info » et y renvoient (avant :
        +4 au compte pour un seul geste)."""
        from apps.calepinage.services.pret_a_envoyer import GESTE_RENVOI_MATERIEL

        servi = self._servi('compatible')
        sain, _ = self._lu(self._pose_saine(), servi)
        compte, controles = self._lu((), servi, absents=('onduleur non désigné',))
        self.assertEqual(controles['materiel_designe']['etat'], 'a_regler')
        sans_chaine = ('tension_froid', 'tension_chaud', 'courant_entree')
        for code in sans_chaine:
            with self.subTest(code=code):
                self.assertEqual(controles[code]['etat'], 'info')
                self.assertEqual(controles[code]['geste'], GESTE_RENVOI_MATERIEL)
        _, sains = self._lu(self._pose_saine(), servi)

        def points(lignes):
            return {code for code, c in lignes.items()
                    if c['etat'] in ('a_regler', 'bloquant')}

        # Le seul point de plus est « Matériel électrique désigné ».
        self.assertEqual(points(controles) - points(sains), {'materiel_designe'})
        self.assertEqual(compte - sain, len(points(controles)) - len(points(sains)))

    def test_pose_saine_refusee_au_devis_compte_un_point(self):
        servi = self._servi('compatible')
        sain, _ = self._lu(self._pose_saine(), servi, devis_id=41)
        compte, controles = self._lu(
            self._pose_saine(),
            {**servi, 'refus_au_devis': 'le couple sort des bornes'}, devis_id=41)
        self.assertEqual(compte, sain + 1)
        self.assertEqual(controles['compatibilite_equipements']['valeur_texte'],
                         'Le devis refusera ce couple')


class AgregatTest(SimpleTestCase):
    """ACAL860 — l'agrégat : forme du contrat, tri, ``pret``, codes."""

    def test_tout_vert_pret_vrai(self):
        from apps.calepinage.services.pret_a_envoyer import agreger

        servi = agreger(_Calepinage(), [
            lambda c: [_ctrl('visite_validee', 'ok')],
            lambda c: _ctrl('pans_vides', 'ok')])
        self.assertEqual(sorted(servi), sorted(CONTRAT['exemple_vide']))
        self.assertEqual((servi['pret'], servi['nombre_bloquants'],
                          servi['nombre_a_regler']), (True, 0, 0))

    def test_bloquant_en_tete_et_pret_faux(self):
        # Mutant : retirer le tri ⇒ « ok » reste en tête, échec.
        from apps.calepinage.services.pret_a_envoyer import agreger

        servi = agreger(_Calepinage(), [
            lambda c: [_ctrl('visite_validee', 'ok'),
                       _ctrl('ratio_dc_ac', 'info')],
            lambda c: _ctrl('pans_vides', 'a_regler'),
            lambda c: _ctrl('kwh_declare', 'bloquant')])
        self.assertFalse(servi['pret'])
        self.assertEqual([c['etat'] for c in servi['controles']],
                         ['bloquant', 'a_regler', 'info', 'ok'])
        self.assertEqual((servi['nombre_bloquants'],
                          servi['nombre_a_regler']), (1, 1))

    def test_pente_non_confirmee_a_regler(self):
        from apps.calepinage.services.pret_a_envoyer import (
            controle_pentes_confirmees,
        )

        message = "Pan « A » : la pente (22°) n'a jamais été confirmée."
        with mock.patch(HYPOTHESES, return_value=[message]):
            controle = controle_pentes_confirmees(_Document([]))
        _forme_du_contrat(self, [controle])
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['cause'], message)
        self.assertEqual(controle['cible']['onglet'], 'pente')
        with mock.patch(HYPOTHESES, return_value=[]):
            self.assertEqual(controle_pentes_confirmees(
                _Document([]))['etat'], 'ok')

    @staticmethod
    def _lectures_remplacees(materiel=None):
        """Les lectures de base de tous les producteurs, remplacées."""
        from contextlib import ExitStack

        publication = {'publiable': True, 'motifs': [], 'etat': 'pret',
                       'points': 0}
        pile = ExitStack()
        for cible, valeur in (
                (FEU_VERT, False), (VISITE, None), (APPROUVE, False),
                (EXIGEE, False), (PERIMEE, False),
                (PUBLIABLE, (publication, None, materiel)), (SERVI, {}),
                (TRONCONS, {}), (DOSSIERS, {'dossiers': []}),
                (MESURES, {'kwc': None, 'pans': []}), (LEAD, object()),
                (CIBLE, _cible()), (HYPOTHESES, []),
                # ACAL2013 — le matériel par défaut vient de la conception (lue en base).
                ('apps.calepinage.services.electrique.materiel_de_la_conception', {})):
            pile.enter_context(mock.patch(cible, return_value=valeur))
        return pile

    def test_codes_produits_exactement_ceux_du_contrat(self):
        from apps.calepinage.views.pret_a_envoyer import PRODUCTEURS
        from apps.calepinage.services.pret_a_envoyer import agreger

        calepinage = _Calepinage()
        calepinage.roof_layout = {'zones': []}
        with self._lectures_remplacees():
            servi = agreger(calepinage, PRODUCTEURS)
        _forme_du_contrat(self, servi['controles'])
        codes = [c['code'] for c in servi['controles']]
        self.assertEqual(sorted(codes), sorted(CONTRAT['codes_produits']))
        self.assertFalse(set(codes) & set(CONTRAT['codes_reserves']))

    def test_une_lecture_calcule_une_fois_les_entrees_partagees(self):
        # H3 — mutant : retirer ``_partage`` ⇒ ``resultat_servi`` lu deux fois
        # (électrique + résultat) et le matériel résolu deux fois : échec.
        from apps.calepinage import selectors
        from apps.calepinage.services import electrique
        from apps.calepinage.services import pret_a_envoyer as service
        from apps.calepinage.views.pret_a_envoyer import PRODUCTEURS

        calepinage = _Calepinage()
        calepinage.roof_layout = {'zones': []}
        materiel = {'produits': {}, 'absents': ('module non désigné',)}
        with self._lectures_remplacees(materiel), \
                mock.patch(MATERIEL) as resolution:
            servi = service.agreger(calepinage, PRODUCTEURS)
            self.assertEqual(selectors.resultat_servi.call_count, 1)
            self.assertEqual(electrique._rapport_publication.call_count, 1)
            resolution.assert_not_called()
            compat = next(c for c in servi['controles']
                          if c['code'] == 'compatibilite_equipements')
            self.assertEqual(compat['cause'], 'module non désigné')
            # Hors ``agreger`` : aucune mémoire, chaque appel relit.
            service.controles_du_resultat(calepinage)
            service.controles_du_resultat(calepinage)
            self.assertEqual(selectors.resultat_servi.call_count, 3)
        self.assertIsNone(service._LECTURE.get())

    def test_filtre_par_etape_couvre_le_rangement_de_l_ecran(self):
        # H3 — ``?etape=`` : chaque code que l'écran range dans une étape
        # (``etape_du_code`` du contrat, que ``PretAEnvoyer.helpers.js`` doit
        # égaler : ``PretAEnvoyer.test.jsx``) est produit par un producteur de
        # CETTE étape ; l'Électrique ne paie ni porte ni taille.
        from apps.calepinage.services.pret_a_envoyer import (
            agreger, controle_taille_sans_facture, controles_de_porte,
        )
        from apps.calepinage.views.pret_a_envoyer import (
            PRODUCTEURS, PRODUCTEURS_PAR_ETAPE,
        )

        self.assertFalse({controle_taille_sans_facture, controles_de_porte}
                         & set(PRODUCTEURS_PAR_ETAPE['electrique']))
        ecran = CONTRAT['etape_du_code']
        self.assertEqual(sorted(ecran), sorted(CONTRAT['codes_produits']))
        calepinage = _Calepinage()
        calepinage.roof_layout = {'zones': []}
        with self._lectures_remplacees():
            for etape, producteurs in PRODUCTEURS_PAR_ETAPE.items():
                self.assertTrue(set(producteurs) <= set(PRODUCTEURS))
                rendus = {c['code'] for c in agreger(
                    calepinage, producteurs)['controles']}
                attendus = {c for c, e in ecran.items() if e == etape}
                self.assertTrue(attendus <= rendus, (etape, attendus - rendus))


class UneFoisParLectureTest(SimpleTestCase):
    """H5 — ``une_fois_par_lecture`` : calculé une fois PAR LECTURE, jamais hors."""

    def _decoree(self, appels):
        from apps.calepinage.services.pret_a_envoyer import une_fois_par_lecture

        @une_fois_par_lecture('essai')
        def calcul(calepinage, *, layout=None):
            appels.append((calepinage, layout))
            if getattr(calepinage, 'leve', False):
                raise ValueError('refus')
            return {'pk': calepinage.pk, 'layout': layout}
        return calcul

    def test_hors_lecture_chaque_appel_calcule(self):
        appels = []
        calcul = self._decoree(appels)
        calepinage = _Calepinage()
        calcul(calepinage)
        calcul(calepinage)
        self.assertEqual(len(appels), 2)

    def test_dans_une_lecture_une_fois_par_cle_puis_memoire_retiree(self):
        # Mutant : retirer la mémoire ⇒ 4 calculs pour la même instance, échec.
        from apps.calepinage.services import pret_a_envoyer as service

        appels = []
        calcul = self._decoree(appels)
        meme, autre_instance = _Calepinage(), _Calepinage()  # même pk
        rendus = []

        def producteur(calepinage):
            rendus.append(calcul(calepinage))
            rendus.append(calcul(calepinage))
            calcul(autre_instance)  # autre instance ⇒ autre clé
            calcul(calepinage, layout={'zones': []})  # option ⇒ recalcul
            calcul(calepinage, layout={'zones': []})
            return _ctrl('pans_vides', 'ok')

        service.agreger(meme, [producteur, producteur])
        self.assertIs(rendus[0], rendus[1])
        self.assertIs(rendus[0], rendus[2])
        self.assertEqual([a[0] for a in appels].count(meme), 5)  # 1 + 2×2 à options
        self.assertEqual([a[0] for a in appels].count(autre_instance), 1)
        self.assertIsNone(service._LECTURE.get())
        calcul(meme)  # après la lecture : plus rien de gardé
        self.assertEqual([a[0] for a in appels].count(meme), 6)

    def test_document_rebranche_change_la_cle_et_refus_releve_chaque_fois(self):
        from apps.calepinage.services import pret_a_envoyer as service

        appels = []
        calcul = self._decoree(appels)
        calepinage = _Calepinage()
        calepinage.roof_layout = {'zones': []}
        leve = _Calepinage()
        leve.leve = True

        def producteur(c):
            calcul(c)
            c.roof_layout = {'zones': [{'id': 'A'}]}  # rebranché en mémoire
            calcul(c)
            for _ in range(2):
                with self.assertRaises(ValueError):
                    calcul(leve)
            return _ctrl('pans_vides', 'ok')

        service.agreger(calepinage, [producteur])
        self.assertEqual([a[0] for a in appels].count(calepinage), 2)
        self.assertEqual([a[0] for a in appels].count(leve), 1)  # relevé 2×

    def test_les_deux_fonctions_chaudes_sont_decorees(self):
        from apps.calepinage.services import electrique, equipements

        for fonction in (electrique.conception_du_calepinage,
                         equipements.equipements_du_calepinage):
            self.assertTrue(hasattr(fonction, '__wrapped__'), fonction)


class PretAEnvoyerRouteTest(BaseApiCalepinage):
    """ACAL860 — la route : société bornée, lecture seule (base requise)."""

    def test_autre_societe_404_et_lecture_sans_ecriture(self):
        from apps.calepinage.models import Calepinage

        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL860')
        url = f'{url_detail(calepinage.pk)}pret-a-envoyer/'
        self.assertEqual(self.api_autre.get(url).status_code, 404)
        avant = Calepinage.objects.get(pk=calepinage.pk).updated_at
        reponse = self.api.get(url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(sorted(reponse.data), sorted(CONTRAT['exemple']))
        self.assertIsNone(reponse.data['etape'])
        self.assertEqual(Calepinage.objects.get(pk=calepinage.pk)
                         .updated_at, avant)

    def test_filtre_etape_et_etape_inconnue_400(self):
        # H3 — ``?etape=electrique`` : les seuls contrôles électriques.
        from apps.calepinage.models import Calepinage

        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-H3-ETAPE')
        url = f'{url_detail(calepinage.pk)}pret-a-envoyer/'
        reponse = self.api.get(url, {'etape': 'electrique'})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['etape'], 'electrique')
        codes = {c['code'] for c in reponse.data['controles']}
        self.assertIn('verdict_electrique', codes)
        self.assertNotIn('taille_sans_facture', codes)
        self.assertNotIn('visite_validee', codes)
        inconnue = self.api.get(url, {'etape': 'plafond_x'})
        self.assertEqual(inconnue.status_code, 400)
        # Lot 22 (refus en clair) — la phrase dit les étapes admises (seul
        # moyen, pour un client d'API, de corriger l'appel : l'écran n'envoie
        # que des étapes fixes), sans recopier la valeur reçue ni nom de clé.
        texte = inconnue.data['etape']
        texte = texte[0] if isinstance(texte, list) else texte
        self.assertIn('electrique', texte)
        self.assertNotIn('plafond', texte)
        self.assertNotRegex(texte, r'[a-z]+_[a-z_]+')
        self.assertNotRegex(texte, r'\bNone\b|\bnull\b')

    def test_conception_et_equipements_calcules_une_fois_par_lecture(self):
        # H5 — mutant : retirer ``une_fois_par_lecture`` ⇒ la conception
        # calculée 4-5 fois et les équipements 5-7 fois par lecture : échec.
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services import electrique, equipements

        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-H5-UNE-FOIS')
        url = f'{url_detail(calepinage.pk)}pret-a-envoyer/'
        conception = electrique.conception_du_calepinage
        agregat = equipements.equipements_du_calepinage
        with mock.patch.object(conception, '__wrapped__',
                               wraps=conception.__wrapped__) as calculs, \
                mock.patch.object(agregat, '__wrapped__',
                                  wraps=agregat.__wrapped__) as lectures:
            self.assertEqual(self.api.get(url).status_code, 200)
            premiere = (calculs.call_count, lectures.call_count)
            self.assertLessEqual(max(premiere), 1)
            self.assertEqual(self.api.get(url).status_code, 200)
            # une lecture neuve recalcule : rien n'est gardé d'une requête à l'autre
            self.assertEqual((calculs.call_count, lectures.call_count),
                             (2 * premiere[0], 2 * premiere[1]))

    def test_acal2055_un_seul_chiffre_selon_la_creation_du_devis_par_la_route(self):
        """ACAL2055 — chemin de production, sans doublure : devis à règles
        d'avant le niveau, créé après le 21/11 ⇒ ``a_regler`` avec geste ;
        créé avant ⇒ ``info`` sans geste."""
        from datetime import datetime, timezone as fuseau

        from apps.calepinage.models import Calepinage
        from apps.ventes.models import Devis

        for jour, etat, geste in ((22, 'a_regler', 'Resynchroniser le devis'),
                                  (20, 'info', '')):
            devis = Devis.objects.create(
                company=self.company, client=self.client_a,
                reference=f'DEV-202611-20{jour}')
            Devis.objects.filter(pk=devis.pk).update(
                regles_calcul=14,
                date_creation=datetime(2026, 11, jour, 12, tzinfo=fuseau.utc))
            calepinage = Calepinage.objects.create(
                company=self.company, client=self.client_a, devis=devis,
                titre=f'QA-ACAL2055-{jour}')
            reponse = self.api.get(
                f'{url_detail(calepinage.pk)}pret-a-envoyer/')
            self.assertEqual(reponse.status_code, 200, reponse.data)
            ligne = next(c for c in reponse.data['controles']
                         if c['code'] == 'un_seul_chiffre')
            self.assertEqual((ligne['etat'], ligne['geste']), (etat, geste), jour)

    def test_la_lecture_complete_range_son_verdict_le_filtre_non(self):
        """ACAL1333 — verdict rangé par la lecture complète seule, idempotent,
        sans toucher ``updated_at``."""
        from apps.calepinage.models import Calepinage

        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL1333',
            layout_hash='a' * 64)
        url = f'{url_detail(calepinage.pk)}pret-a-envoyer/'
        avant = calepinage.updated_at
        self.assertEqual(self.api.get(url, {'etape': 'electrique'}).status_code, 200)
        self.assertIsNone(Calepinage.objects.get(pk=calepinage.pk).dernier_verdict)

        reponse = self.api.get(url)

        self.assertEqual(reponse.status_code, 200, reponse.data)
        rangee = Calepinage.objects.get(pk=calepinage.pk)
        verdict = rangee.dernier_verdict
        self.assertEqual(
            (verdict['a_regler'], verdict['bloquants'], verdict['empreinte']),
            (reponse.data['nombre_a_regler'], reponse.data['nombre_bloquants'], 'a' * 64))
        self.assertTrue(verdict['lu_le'])
        self.assertEqual(rangee.updated_at, avant)
        # Relire le même document : aucune réécriture (même date de lecture).
        self.assertEqual(self.api.get(url).status_code, 200)
        self.assertEqual(Calepinage.objects.get(pk=calepinage.pk).dernier_verdict, verdict)

    def test_acal1709_devis_cree_apres_le_21_11_ligne_a_regler_par_la_route(self):
        """ACAL1709 — chemin de production : la VUE ``pret-a-envoyer/`` sur un
        devis RÉEL en base, resté aux règles d'avant le niveau 15 (sélecteur
        ventes réel, rien de remplacé). Créé après le 21/11 ⇒ la ligne « Un seul
        chiffre de production » est ``a_regler`` avec « Resynchroniser le
        devis » (jamais une ligne grise sans geste) ; créé le 21/11 ⇒ ``info``.
        Rien n'est écrit sur le devis."""
        from datetime import datetime, timezone as tz

        from apps.calepinage.models import Calepinage
        from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111
        from apps.ventes.models import Devis

        devis = Devis.objects.create(
            company=self.company, client=self.client_a,
            reference='DEV-QA-ACAL1709', statut='brouillon',
            regles_calcul=REGLES_POSE_REELLE_2111 - 1)
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis,
            titre='QA-ACAL1709')
        url = f'{url_detail(calepinage.pk)}pret-a-envoyer/'

        def _ligne(cree_le):
            Devis.objects.filter(pk=devis.pk).update(date_creation=cree_le)
            avant = Devis.objects.filter(pk=devis.pk).values().get()
            reponse = self.api.get(url)
            self.assertEqual(reponse.status_code, 200, reponse.data)
            self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(), avant)
            lignes = [c for c in reponse.data['controles']
                      if c['code'] == 'un_seul_chiffre']
            self.assertEqual(len(lignes), 1, reponse.data['controles'])
            return lignes[0]

        recent = _ligne(datetime(2026, 11, 22, 12, 0, tzinfo=tz.utc))
        self.assertEqual(recent['etat'], 'a_regler', recent)
        self.assertEqual(recent['geste'], 'Resynchroniser le devis')
        self.assertEqual(recent['cible']['etape'], 'documents')
        self.assertIn('21/11', recent['cause'])
        ancien = _ligne(datetime(2026, 11, 21, 12, 0, tzinfo=tz.utc))
        self.assertEqual(ancien['etat'], 'info', ancien)
        self.assertEqual(ancien['geste'], '')


EST_POMPAGE = 'apps.calepinage.services.rapport.est_pompage'


class PompageSansOnduleurNiSimulationTest(SimpleTestCase):
    """Lot 11 — un pompage n'a ni onduleur ni simulation de production : le
    parcours « prêt à envoyer » ne les demande pas (le variateur n'est pas un
    onduleur). Les autres calepinages gardent leurs contrôles."""

    def test_porte_sans_simulation_pour_un_pompage(self):
        from apps.calepinage.services import pret_a_envoyer as m

        with mock.patch.object(m, '_portes', return_value=[]), \
                mock.patch.object(m, '_devis_lie', return_value=[]):
            with mock.patch(EST_POMPAGE, return_value=True):
                codes = [c['code'] for c in controles_de_porte(_Calepinage(resultat=None))]
            self.assertNotIn('simulation_fraiche', codes)
            with mock.patch(EST_POMPAGE, return_value=False):
                codes = [c['code'] for c in controles_de_porte(_Calepinage(resultat=None))]
            self.assertIn('simulation_fraiche', codes)

    def test_aucun_controle_onduleur_ni_production_pour_un_pompage(self):
        from apps.calepinage.services import pret_a_envoyer as m

        with mock.patch(EST_POMPAGE, return_value=True):
            self.assertEqual(m.controles_electriques(_Calepinage()), [])
            self.assertEqual(m.controle_compatibilite(_Calepinage()), [])
            self.assertEqual(m.controle_un_seul_chiffre(_Calepinage()), [])
            with mock.patch(DOSSIERS, return_value={'dossiers': []}):
                codes = [c['code'] for c in m.controles_du_resultat(_Calepinage())]
        self.assertEqual(codes, ['dossier_pieces'])
