"""CAL127 — le ratio DC/AC est publié AVEC la règle qui le juge.

Trois choses sont vérifiées, et la troisième est la plus importante :

1. la borne appliquée et SA SOURCE voyagent avec le ratio (marché > société >
   noyau) — aucune borne n'est écrite dans l'app, toutes sont lues ;
2. hors bornes, l'avertissement CITE la borne et sa source ;
3. la perte d'écrêtage n'est JAMAIS forfaitaire : sans série horaire (CAL135)
   elle vaut ``null`` et le résultat dit pourquoi.

Run :
    python manage.py test apps.calepinage.tests.test_elec_ratio_dc_ac -v2
"""
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.services.chaines import concevoir_par_pan
from apps.calepinage.services.electrique import (
    SOURCE_BORNE_CAPACITE, SOURCE_BORNE_DEVIS, SOURCE_BORNE_MARCHE,
    SOURCE_BORNE_SOCIETE, _bloc_ratio_dc_ac, _bornes_ratio,
    ecretage_depuis_serie, temperatures_site,
)
from core.electrique.onduleurs import BORNE_USUELLE_DC_AC, SEUIL_ALERTE_DC_AC

# Le MODULE, jamais la classe : l'importer par son nom la rejouerait ici.
from . import test_pret_a_envoyer as pret

MODULE = {
    'vmp_v': 41.5, 'voc_v': 49.6, 'isc_a': 18.4, 'imp_a': 17.1,
    'pmax_wc': 710.0, 'temp_coeff_voc_pct_c': -0.27,
    'temp_coeff_pmax_pct_c': -0.35,
}


def _onduleur(ac_kw, **fiche):
    return {'n_mppt': 2, 'mppt_v_min': 150.0, 'mppt_v_max': 800.0,
            'v_max_abs': 1000.0, 'i_max_mppt_a': 26.0, 'ac_kw': ac_kw,
            'phases': 3, **fiche}


def _conception(modules, ac_kw, designation='Onduleur d essai', role='', famille='', **fiche):
    layout = {'version': 2, 'zones': [
        {'label': 'PAN-A',
         'geometry': {'count': modules, 'azimuthDeg': 180.0,
                      'tiltDeg': 15.0}}]}
    return concevoir_par_pan(
        layout, module_specs=MODULE, onduleur_specs=_onduleur(ac_kw, **fiche),
        temperatures=temperatures_site(
            saisie={'temperature_min_c': -5.0, 'temperature_max_c': 70.0}),
        onduleur_designation=designation, onduleur_famille=(role, famille))


class BornesLuesTest(SimpleTestCase):
    """Aucune borne n'est écrite dans l'app : elles sont toutes lues."""

    def test_defaut_lu_sur_la_regle_du_devis(self):
        # ACAL1954 (D-ACAL-91) — la borne du MOTEUR DE DEVIS, lue par ventes.
        from apps.ventes.selectors_calepinage import borne_dc_ac_du_moteur_devis

        borne, alerte, source, detail = _bornes_ratio()

        self.assertEqual(borne, borne_dc_ac_du_moteur_devis())
        self.assertEqual(borne, BORNE_USUELLE_DC_AC)
        self.assertEqual(alerte, SEUIL_ALERTE_DC_AC)
        self.assertEqual(source, SOURCE_BORNE_DEVIS)
        # ACAL1540 — la source dite en phrase, jamais un nom de module du code.
        self.assertIn('1,35', detail)
        self.assertNotIn('core.electrique', detail)

    def test_parametre_societe_prime_sur_le_noyau(self):
        borne, _, source, _ = _bornes_ratio(
            parametres_societe={'ratio_dc_ac_max': 1.2})

        self.assertEqual(borne, 1.2)
        self.assertEqual(source, SOURCE_BORNE_SOCIETE)

    def test_exigence_de_marche_prime_sur_la_societe(self):
        borne, _, source, reference = _bornes_ratio(
            exigence_marche={'ratio_dc_ac_max': 1.0,
                             'reference': 'CPS lot 3 art. 12'},
            parametres_societe={'ratio_dc_ac_max': 1.2})

        self.assertEqual(borne, 1.0)
        self.assertEqual(source, SOURCE_BORNE_MARCHE)
        self.assertEqual(reference, 'CPS lot 3 art. 12')


class RatioPublieTest(SimpleTestCase):
    """Le ratio publié porte sa borne, sa source et ses puissances."""

    def test_dans_les_bornes_aucun_avertissement(self):
        # 12 × 710 Wc = 8,52 kWc sur 10 kW AC → 0,85.
        bloc, messages = _bloc_ratio_dc_ac(_conception(12, 10.0))

        self.assertAlmostEqual(bloc['valeur'], 0.852, places=3)
        self.assertEqual(bloc['borne'], BORNE_USUELLE_DC_AC)
        self.assertEqual(bloc['borne_source'], SOURCE_BORNE_DEVIS)
        # ACAL1954 — la règle du devis JUGE (D-ACAL-91 remplace ACAL1538).
        self.assertIs(bloc['dans_bornes'], True)
        self.assertEqual(messages, ())

    def test_hors_bornes_l_avertissement_cite_la_borne_et_sa_source(self):
        # 24 × 710 Wc = 17,04 kWc sur 10 kW AC → 1,70.
        # ACAL1538 — seule une borne RÉGLÉE juge (ici la société).
        bloc, messages = _bloc_ratio_dc_ac(
            _conception(24, 10.0),
            parametres_societe={'ratio_dc_ac_max': 1.35,
                                'ratio_dc_ac_alerte': 1.5})

        self.assertFalse(bloc['dans_bornes'])
        texte = '\n'.join(messages)
        self.assertIn('1,35', texte)
        self.assertIn(SOURCE_BORNE_SOCIETE, texte)
        # Lot 22 (reprise restes, verdicts-R66p) — 1,70 dépasse la borne ET le seuil d'alerte : UN fait,
        # UN avertissement, celui de la borne (il cite la règle qui juge, sa référence et sa conséquence) ;
        # le seuil d'alerte reste publié au bloc (``seuil_alerte``).
        self.assertEqual(len(messages), 1, messages)
        self.assertNotIn("seuil d'alerte", texte)
        self.assertEqual(bloc['seuil_alerte'], 1.5)

    def test_au_dessus_du_seul_seuil_d_alerte_l_avertissement_d_alerte_reste(self):
        # Lot 22 (reprise restes) — sans avertissement de borne pour ce ratio, l'alerte reste dite.
        # 24 × 710 Wc = 17,04 kWc sur 10 kW → 1,70 : borne 2,0 respectée, alerte 1,5 dépassée.
        bloc, messages = _bloc_ratio_dc_ac(
            _conception(24, 10.0),
            parametres_societe={'ratio_dc_ac_max': 2.0, 'ratio_dc_ac_alerte': 1.5})

        self.assertTrue(bloc['dans_bornes'])
        self.assertEqual(len(messages), 1, messages)
        self.assertIn("seuil d'alerte", messages[0])

    def test_la_borne_societe_change_le_verdict_et_le_dit(self):
        bloc, messages = _bloc_ratio_dc_ac(
            _conception(12, 10.0),
            parametres_societe={'ratio_dc_ac_max': 0.80,
                                'reference': 'décision société 2026'})

        self.assertFalse(bloc['dans_bornes'])
        self.assertEqual(bloc['borne_source'], SOURCE_BORNE_SOCIETE)
        self.assertIn('décision société 2026', '\n'.join(messages))

    def test_sans_onduleur_evalue_le_ratio_est_null_jamais_zero(self):
        bloc, messages = _bloc_ratio_dc_ac(_conception(0, 10.0))

        self.assertIsNone(bloc['valeur'])
        self.assertIsNone(bloc['dans_bornes'])
        self.assertEqual(messages, ())


class UnSeulVerdictTest(SimpleTestCase):
    """ACAL1538 / ACAL1954 — le bloc, le verdict CAL244 et « Prêt à envoyer ? »
    disent le MÊME statut, jugé par la règle du devis sans fourchette société
    (D-ACAL-91) : au-dessus ⇒ « à régler », jamais « Bon »."""

    def _trois(self, conception, **bornes):
        from apps.calepinage.services.electrique import _verdicts_electriques
        from apps.calepinage.services.pret_a_envoyer import _ratio_dc_ac

        bloc, messages = _bloc_ratio_dc_ac(conception, **bornes)
        verdict = next(v for v in _verdicts_electriques(
            conception, bornes_ratio=_bornes_ratio(**bornes))
            if v['code'] == 'ratio_dc_ac')
        return bloc, messages, verdict, _ratio_dc_ac(bloc)

    def test_sans_fourchette_la_regle_du_devis_juge_partout(self):
        # 60 × 710 Wc = 42,6 kWc sur 10 kW réseau → 4,26 : à régler aux trois endroits.
        bloc, messages, verdict, controle = self._trois(_conception(60, 10.0))
        self.assertIs(bloc['dans_bornes'], False)
        self.assertIs(verdict['conforme'], False)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertIn('4,26 pour 1,35 au plus (règle du devis)', verdict['detail'])
        self.assertEqual(controle['valeur_texte'], verdict['detail'])
        self.assertIn('1,35', '\n'.join(messages))
        # Lot 22 (reprise restes, verdicts-R66p) — 4,26 dépasse 1,35 et le seuil d'alerte : une phrase, pas deux.
        self.assertEqual([m for m in messages if 'ratio DC/AC' in m], list(messages))
        self.assertEqual(len(messages), 1, messages)
        bloc, messages, verdict, controle = self._trois(_conception(10, 10.0))  # 0,71
        self.assertIs(verdict['conforme'], True)
        self.assertEqual(controle['etat'], 'ok')
        self.assertEqual(messages, ())

    def test_hybride_juge_a_sa_capacite_publiee(self):
        # ACAL1954 (D-HYB-1) — hybride 20 kW publiant 40 kWc : 48 × 715 Wc ≈ 34,3 kWc.
        hybride = {'designation': 'Onduleur hybride Deye 20 kW', 'dc_max_kwc': 40.0}
        bloc, messages, verdict, controle = self._trois(_conception(48, 20.0, **hybride))
        self.assertIs(verdict['conforme'], True)
        self.assertEqual(bloc['borne_source'], SOURCE_BORNE_CAPACITE)
        self.assertIn("dans la capacité publiée de l'onduleur (fiche constructeur : 40 kWc au plus)",
                      verdict['detail'])
        self.assertEqual(controle['etat'], 'ok')
        self.assertNotIn("seuil d'alerte", '\n'.join(messages))
        self.assertGreater(bloc['valeur'], 1.35)  # la borne de ratio l'aurait refusé
        # Capacité publiée SOUS la puissance raccordée : au-delà, à régler.
        petite = int(bloc['puissance_dc_kwc']) - 1
        bloc, messages, verdict, controle = self._trois(_conception(
            48, 20.0, designation=hybride['designation'], dc_max_kwc=float(petite)))
        self.assertIs(verdict['conforme'], False)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertIn("au-delà de la capacité publiée de l'onduleur (fiche constructeur : %d kWc au plus)"
                      % petite, verdict['detail'])
        # ACAL1954 — 66 modules ≈ 41,2 kWc au-dessus des 40 kWc publiés : alerte (à régler).
        bloc, messages, verdict, controle = self._trois(_conception(66, 20.0, **hybride))
        self.assertGreater(bloc['puissance_dc_kwc'], 41.0)
        self.assertIs(verdict['conforme'], False)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertIn("au-delà de la capacité publiée de l'onduleur (fiche constructeur : 40 kWc au plus)",
                      verdict['detail'])

    def test_onduleur_reseau_et_fiche_sans_capacite_inchanges(self):
        from apps.calepinage.services.ratio_devis import MOTIF_HYBRIDE_SANS_CAPACITE

        for fiche, dit in (({'designation': 'Onduleur réseau 20 kW', 'dc_max_kwc': 40.0}, False),
                           ({'designation': 'Onduleur hybride 20 kW'}, True)):
            from apps.calepinage.services.pret_a_envoyer import _ratio_dc_ac

            bloc, messages, verdict, _c = self._trois(_conception(48, 20.0, **fiche))
            self.assertEqual(bloc['borne_source'], SOURCE_BORNE_DEVIS)
            self.assertIs(verdict['conforme'], False)  # 1,70 > 1,35
            # D-HYB-1 (lead 1742) — l'hybride sans capacité publiée : la phrase dit que la fiche
            # ne publie rien et nomme le champ ; jamais pour un onduleur réseau.
            controle = _ratio_dc_ac(bloc, verdict=verdict)  # comme ``controles_electriques``
            for texte in (verdict['detail'], controle['valeur_texte'], ' | '.join(messages)):
                self.assertEqual(MOTIF_HYBRIDE_SANS_CAPACITE in texte, dit, texte)

    def test_sous_le_seuil_bas_la_borne_franchie_est_dite_aux_deux_ecrans(self):
        """Rejeu T3-VAGUEC2 — « 0,99 pour 1,35 au plus (règle du devis) » était
        « à régler » sans raison dite. La règle du devis n'a PAS de borne basse
        (``borne_dc_ac_du_moteur_devis`` : un plafond) : sans seuil bas réglé,
        0,99 est bon ; avec le seuil bas de la société (profil de départ :
        1,00, PV*SOL), la phrase NOMME ce seuil franchi."""
        from apps.calepinage.services.electrique import _verdicts_electriques
        from apps.calepinage.services.pret_a_envoyer import _ratio_dc_ac

        conception = _conception(14, 10.0)  # 14 × 710 Wc = 9,94 kWc sur 10 kW → 0,99
        verdict = next(v for v in _verdicts_electriques(conception) if v['code'] == 'ratio_dc_ac')
        self.assertIs(verdict['conforme'], True)
        rapport = 'Rapport de puissance (kWc des panneaux ÷ kW de l’onduleur) : '  # rejeu L11 C5
        self.assertEqual(verdict['detail'], rapport + '0,99 pour 1,35 au plus (règle du devis)')
        seuil = 1.0
        reglages = {'seuil_bas_dc_ac': {'valeur': seuil, 'source': 'PV*SOL, Configuration check'}}
        bloc, _messages = _bloc_ratio_dc_ac(conception, reglages=reglages)
        verdict = next(v for v in _verdicts_electriques(conception, reglages=reglages)
                       if v['code'] == 'ratio_dc_ac')
        controle = _ratio_dc_ac(bloc, verdict=verdict)
        self.assertIs(bloc['dans_bornes'], False)
        self.assertIs(verdict['conforme'], False)
        self.assertEqual(verdict['detail'], rapport + "0,99, sous le seuil bas de 1,00 réglé par la société "
                         "(la règle du devis n'a pas de borne basse, 1,35 au plus)")
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'], verdict['detail'])

    def test_avec_fourchette_le_meme_statut_partout(self):
        bornes = {'parametres_societe': {'ratio_dc_ac_max': 1.2}}
        bloc, messages, verdict, controle = self._trois(
            _conception(24, 10.0), **bornes)
        self.assertFalse(bloc['dans_bornes'])
        self.assertIs(verdict['conforme'], False)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual('\n'.join(messages).count('1,20'), 1)
        bloc, _m, verdict, controle = self._trois(
            _conception(12, 10.0), **bornes)
        self.assertTrue(bloc['dans_bornes'])
        self.assertIs(verdict['conforme'], True)
        self.assertEqual(controle['etat'], 'ok')


class ChampBienAuDelaDeLOnduleurTest(SimpleTestCase):
    """P100-06 — la ligne « ratio DC/AC » de « Prêt à envoyer ? » (mêmes aides de lecture
    que ``test_pret_a_envoyer.ControlesElectriquesTest``)."""

    _controles = pret.ControlesElectriquesTest._controles
    _verdicts = pret.ControlesElectriquesTest._verdicts

    # Le bloc SERVI d'un champ de 250 panneaux de 710 W face à un onduleur de 28 kW.
    _RATIO_P100 = {'valeur': 6.34, 'borne': 1.35, 'dans_bornes': False, 'borne_source': 'règle du devis',
                   'borne_reference': '', 'seuil_alerte': 1.5, 'puissance_dc_kwc': 177.5, 'puissance_ac_kw': 28.0}

    def test_p100_06_un_ratio_bien_au_dela_de_l_usage_bloque_et_dit_le_champ(self):
        """P100-06 — quoi que dise la conception rangée (absente, jugée sur un autre nombre
        d'onduleurs, à régler), un champ de 177,5 kWc pour 28 kW est BLOQUANT, en clair."""
        juge = {'ratio_dc_ac': {'conforme': True, 'valeur': 1.27, 'borne_source': 'règle du devis',
                                'detail': '1,27 pour 1,35 au plus (règle du devis)'},
                'capacite_hybride': None, 'longueur_chaine': None}
        hors = dict(juge, ratio_dc_ac=dict(juge['ratio_dc_ac'], conforme=False, valeur=6.34,
                                           detail='6,34 pour 1,35 au plus (règle du devis)'))
        for verdicts in (None, juge, hors):
            with self.subTest(verdicts=verdicts):
                controle = self._verdicts(verdicts, ratio=self._RATIO_P100)
                self.assertEqual((controle['etat'], controle['valeur_texte']), ('bloquant', (
                    'Champ de 177,5 kWc pour 28,0 kW d’onduleur : ratio 6,34, bien au-delà de l’usage '
                    '(1,35 au plus, règle du devis)')))
                self.assertEqual(controle['geste'], 'Prendre un onduleur plus puissant ou plusieurs onduleurs')
                self.assertEqual(controle['seuil_source'], 'règle du devis')

    def test_p100_06_le_parcours_guide_dit_le_champ_meme_avec_une_autre_cause(self):
        """Une chaîne hors plage donne une ``cause`` au contrôle : l'étape Électrique, qui montre
        la cause seule, garde quand même la phrase du champ, en bloquant."""
        from apps.calepinage.services.parcours_guide import regrouper_manque

        controle = self._verdicts({
            'ratio_dc_ac': {'conforme': False, 'valeur': 6.34, 'borne_source': 'règle du devis',
                            'detail': '6,34 pour 1,35 au plus (règle du devis)'},
            'capacite_hybride': None,
            'longueur_chaine': {'conforme': False, 'detail': 'chaînes de 22 panneaux pour 20 au plus'}},
            ratio=self._RATIO_P100)
        ligne, = regrouper_manque([], controles_electriques=[controle])
        self.assertEqual(ligne['gravite'], 'bloquant')
        self.assertIn('Champ de 177,5 kWc pour 28,0 kW d’onduleur : ratio 6,34', ligne['message'])
        self.assertIn('chaînes de 22 panneaux pour 20 au plus', ligne['message'])

    def test_p100_06_entre_la_borne_et_le_seuil_d_alerte_rien_ne_bloque(self):
        """1,42 (sous le seuil d'alerte 1,50) garde l'état d'avant ; le seuil RÉGLÉ par la société décide."""
        proche = dict(self._RATIO_P100, valeur=1.42, puissance_dc_kwc=39.8)
        self.assertEqual(self._verdicts(None, ratio=proche)['etat'], 'info')
        self.assertEqual(self._verdicts(None, ratio=dict(proche, seuil_alerte=1.4))['etat'], 'bloquant')
        self.assertEqual(self._verdicts(None, ratio=dict(self._RATIO_P100, seuil_alerte=7.0))['etat'], 'info')
        # Une fiche de capacité publiée tenue (D-HYB-1) reste conforme, quel que soit le chiffre.
        self.assertEqual(self._verdicts(None, ratio=dict(self._RATIO_P100, dans_bornes=True))['etat'], 'info')

    def test_p100_06_un_devis_deja_recu_n_est_qu_informe(self):
        """Le client a déjà ce devis : la phrase est dite, jamais un blocage."""
        with mock.patch('apps.calepinage.services.devis_retenu.conception_du_devis_lie',
                        return_value={'recu': True}):
            controle = self._verdicts(None, ratio=self._RATIO_P100)
        self.assertEqual(controle['etat'], 'info')
        self.assertIn('ratio 6,34, bien au-delà de l’usage', controle['valeur_texte'])


class HybrideParRoleEtFicheTest(SimpleTestCase):
    """D-HYB-1 (fondateur 24/11/2026 : « un produit se reconnaît à son rôle et à sa fiche
    avant son nom ») — l'hybride est reconnu par son RÔLE, puis par le port batterie de sa
    FICHE, et par le mot de sa désignation en dernier seulement. Ici, aucun nom ne dit
    « hybride » : avant, ces onduleurs étaient jugés à la borne 1,35."""

    NOM = 'Deye SUN-20K-SG01HP3-EU-AM2'  # référence constructeur, sans le mot « hybride »

    def test_les_trois_rangs(self):
        from core.electrique.onduleurs import est_onduleur_hybride

        self.assertTrue(est_onduleur_hybride(self.NOM, role='onduleur_hybride'))
        self.assertFalse(est_onduleur_hybride('Onduleur hybride 20 kW', role='onduleur_reseau'))
        self.assertTrue(est_onduleur_hybride(self.NOM, ports_batterie_kw=(None, 25.0)))
        self.assertFalse(est_onduleur_hybride(self.NOM, role='', ports_batterie_kw=(None, 0)))
        self.assertTrue(est_onduleur_hybride('Onduleur hybride 20 kW', role='batterie'))  # le nom, en dernier

    def test_role_et_fiche_jugent_avant_le_nom_aux_trois_endroits(self):
        for jeu in ({'role': 'onduleur_hybride'}, {'bat_max_charge_kw': 25.0}):
            bloc, messages, verdict, controle = UnSeulVerdictTest._trois(
                self, _conception(48, 20.0, designation=self.NOM, dc_max_kwc=40.0, **jeu))
            self.assertEqual(bloc['borne_source'], SOURCE_BORNE_CAPACITE, jeu)
            self.assertIs(verdict['conforme'], True, jeu)
            self.assertEqual(controle['etat'], 'ok', jeu)
            self.assertNotIn("seuil d'alerte", ' | '.join(messages), jeu)
        # Un rôle d'onduleur RÉSEAU déclaré l'emporte sur le mot du nom.
        bloc, _m, verdict, _c = UnSeulVerdictTest._trois(self, _conception(
            48, 20.0, designation='Onduleur hybride 20 kW', role='onduleur_reseau', dc_max_kwc=40.0))
        self.assertEqual((bloc['borne_source'], verdict['conforme']), (SOURCE_BORNE_DEVIS, False))

    def test_famille_lue_sur_le_produit_deja_lu(self):
        from types import SimpleNamespace

        from apps.calepinage.services.ratio_devis import famille_de_l_onduleur

        self.assertEqual(famille_de_l_onduleur(SimpleNamespace(role_devis='onduleur_hybride', nom=self.NOM)),
                         ('onduleur_hybride', ''))
        self.assertEqual(famille_de_l_onduleur(SimpleNamespace(role_devis='', nom=self.NOM)), ('', ''))
        self.assertEqual(famille_de_l_onduleur(SimpleNamespace(role_devis='inconnu', nom='Onduleur off-grid 5 kW')),
                         ('', 'onduleur_offgrid'))
        self.assertEqual(famille_de_l_onduleur(SimpleNamespace(role_devis='', nom='Micro-onduleur 800W')),
                         ('', 'micro_onduleur'))
        self.assertEqual(famille_de_l_onduleur(None), ('', ''))

    def test_port_batterie_d_une_autre_famille_n_est_pas_hybride(self):
        """Relecture : un onduleur-chargeur hors réseau ou un micro-onduleur, sans rôle
        déclaré, qui publie un port batterie, n'est PAS hybride ; un Deye sans rôle dont le
        nom ne dit pas « hybride » mais qui publie un port batterie l'est toujours."""
        from apps.calepinage.services.equipements import autre_famille_d_onduleur as autre_famille_d_onduleur_par_nom
        from core.electrique.onduleurs import est_onduleur_hybride

        for nom in ('Onduleur off-grid Growatt SPF 5000', 'Micro-onduleur Hoymiles 800W'):
            famille = autre_famille_d_onduleur_par_nom(nom)
            self.assertTrue(famille, nom)
            self.assertFalse(est_onduleur_hybride(nom, ports_batterie_kw=(25.0,), autre_famille_par_nom=famille))
            bloc, _m, verdict, _c = UnSeulVerdictTest._trois(self, _conception(
                48, 20.0, designation=nom, famille=famille, dc_max_kwc=40.0, bat_max_charge_kw=25.0))
            self.assertEqual((bloc['borne_source'], verdict['conforme']), (SOURCE_BORNE_DEVIS, False), nom)
        self.assertEqual(autre_famille_d_onduleur_par_nom(self.NOM), '')
        bloc, _m, verdict, _c = UnSeulVerdictTest._trois(self, _conception(
            48, 20.0, designation=self.NOM, famille='', dc_max_kwc=40.0, bat_max_decharge_kw=25.0))
        self.assertEqual((bloc['borne_source'], verdict['conforme']), (SOURCE_BORNE_CAPACITE, True))

    # Relecture lot 6 (cliquet ACAL1009) : la comparaison avec le moteur de devis et la porte
    # du moteur (pose sur un autre onduleur) vivent côté ventes, dans
    # apps/ventes/tests/test_pv41_conception_electrique.py::VerdictHybrideCalepinageDevisTest.


class EcretageTest(SimpleTestCase):
    """La perte d'écrêtage se calcule heure par heure, ou pas du tout."""

    def test_sans_serie_horaire_null_et_la_raison(self):
        bloc, _ = _bloc_ratio_dc_ac(_conception(24, 10.0))

        self.assertIsNone(bloc['ecretage_pct'])
        self.assertIn('CAL135', bloc['ecretage_methode'])
        # Ce qui EST dérivable des puissances est publié, lui.
        self.assertAlmostEqual(bloc['dc_au_dessus_de_l_ac_kwc'], 7.04,
                               places=2)

    def test_avec_serie_la_perte_est_calculee(self):
        # 3 heures : 12 kW, 8 kW, 4 kW sur 10 kW AC → 2 kW perdus sur 24.
        perte = ecretage_depuis_serie([12.0, 8.0, 4.0], 10.0)

        self.assertAlmostEqual(perte, 100.0 * 2.0 / 24.0, places=3)

    def test_serie_sous_la_capacite_ac_ne_perd_rien(self):
        self.assertEqual(ecretage_depuis_serie([4.0, 6.0], 10.0), 0.0)

    def test_puissance_ac_inconnue_ne_produit_aucun_chiffre(self):
        self.assertIsNone(ecretage_depuis_serie([12.0, 8.0], 0.0))


class RatioServiParResultatTest(SimpleTestCase):
    """ACAL1538 — par la route réelle (``resultat_calepinage``) : le bloc ``ratio_dc_ac`` et
    le verdict ``ratio_dc_ac`` de l'étape Électrique jugent avec LES MÊMES bornes, celles du
    marché saisies dans l'entrée (19 × 710 Wc sur 10 kW ≈ 1,35)."""

    def test_la_borne_du_marche_juge_le_bloc_et_le_verdict_pareil(self):
        from apps.calepinage.services.electrique import enregistrer_entree, resultat_calepinage
        from apps.calepinage.tests.test_calx70_resultat_sert_la_simulation import (
            LAYOUT, MATERIEL, _Calepinage,
        )

        for borne, attendu in ((0.5, False), (9.0, True)):
            calepinage = _Calepinage(LAYOUT)
            enregistrer_entree(calepinage, {'exigence_marche': {
                'ratio_dc_ac_max': borne, 'reference': 'CPS du dossier'}})
            servi = resultat_calepinage(calepinage, materiel=MATERIEL)
            verdict = next(v for v in servi['electrique']['verdicts'] if v['code'] == 'ratio_dc_ac')
            self.assertEqual(servi['ratio_dc_ac']['borne_source'], SOURCE_BORNE_MARCHE, borne)
            self.assertIs(servi['ratio_dc_ac']['dans_bornes'], attendu, borne)
            self.assertIs(verdict['conforme'], attendu, borne)


class ChampBienAuDelaDeLOnduleurTest(SimpleTestCase):
    """P100-06 — le contrôle « ratio » de « Prêt à envoyer » devant un champ bien trop grand."""

    def _controle(self, verdicts, *, ratio):
        from apps.calepinage.tests import test_pret_a_envoyer

        return test_pret_a_envoyer.ControlesElectriquesTest._verdicts(
            test_pret_a_envoyer.ControlesElectriquesTest(), verdicts, ratio=ratio)

    # Le bloc SERVI d'un champ de 250 panneaux de 710 W face à un onduleur de 28 kW.
    _RATIO_P100 = {'valeur': 6.34, 'borne': 1.35, 'dans_bornes': False, 'borne_source': 'règle du devis',
                   'borne_reference': '', 'seuil_alerte': 1.5, 'puissance_dc_kwc': 177.5, 'puissance_ac_kw': 28.0}

    def test_p100_06_un_ratio_bien_au_dela_de_l_usage_bloque_et_dit_le_champ(self):
        """P100-06 — quoi que dise la conception rangée (absente, jugée sur un autre nombre
        d'onduleurs, à régler), un champ de 177,5 kWc pour 28 kW est BLOQUANT, en clair."""
        juge = {'ratio_dc_ac': {'conforme': True, 'valeur': 1.27, 'borne_source': 'règle du devis',
                                'detail': '1,27 pour 1,35 au plus (règle du devis)'},
                'capacite_hybride': None, 'longueur_chaine': None}
        hors = dict(juge, ratio_dc_ac=dict(juge['ratio_dc_ac'], conforme=False, valeur=6.34,
                                           detail='6,34 pour 1,35 au plus (règle du devis)'))
        for verdicts in (None, juge, hors):
            with self.subTest(verdicts=verdicts):
                controle = self._controle(verdicts, ratio=self._RATIO_P100)
                self.assertEqual((controle['etat'], controle['valeur_texte']), ('bloquant', (
                    'Champ de 177,5 kWc pour 28,0 kW d’onduleur : ratio 6,34, bien au-delà de l’usage '
                    '(1,35 au plus, règle du devis)')))
                self.assertEqual(controle['geste'], 'Prendre un onduleur plus puissant ou plusieurs onduleurs')
                self.assertEqual(controle['seuil_source'], 'règle du devis')

    def test_p100_06_le_parcours_guide_dit_le_champ_meme_avec_une_autre_cause(self):
        """Une chaîne hors plage donne une ``cause`` au contrôle : l'étape Électrique, qui montre
        la cause seule, garde quand même la phrase du champ, en bloquant."""
        from apps.calepinage.services.parcours_guide import regrouper_manque

        controle = self._controle({
            'ratio_dc_ac': {'conforme': False, 'valeur': 6.34, 'borne_source': 'règle du devis',
                            'detail': '6,34 pour 1,35 au plus (règle du devis)'},
            'capacite_hybride': None,
            'longueur_chaine': {'conforme': False, 'detail': 'chaînes de 22 panneaux pour 20 au plus'}},
            ratio=self._RATIO_P100)
        ligne, = regrouper_manque([], controles_electriques=[controle])
        self.assertEqual(ligne['gravite'], 'bloquant')
        self.assertIn('Champ de 177,5 kWc pour 28,0 kW d’onduleur : ratio 6,34', ligne['message'])
        self.assertIn('chaînes de 22 panneaux pour 20 au plus', ligne['message'])

    def test_p100_06_entre_la_borne_et_le_seuil_d_alerte_rien_ne_bloque(self):
        """1,42 (sous le seuil d'alerte 1,50) garde l'état d'avant ; le seuil RÉGLÉ par la société décide."""
        proche = dict(self._RATIO_P100, valeur=1.42, puissance_dc_kwc=39.8)
        self.assertEqual(self._controle(None, ratio=proche)['etat'], 'info')
        self.assertEqual(self._controle(None, ratio=dict(proche, seuil_alerte=1.4))['etat'], 'bloquant')
        self.assertEqual(self._controle(None, ratio=dict(self._RATIO_P100, seuil_alerte=7.0))['etat'], 'info')
        # Une fiche de capacité publiée tenue (D-HYB-1) reste conforme, quel que soit le chiffre.
        self.assertEqual(self._controle(None, ratio=dict(self._RATIO_P100, dans_bornes=True))['etat'], 'info')

    def test_p100_06_un_devis_deja_recu_n_est_qu_informe(self):
        """Le client a déjà ce devis : la phrase est dite, jamais un blocage."""
        with mock.patch('apps.calepinage.services.devis_retenu.conception_du_devis_lie',
                        return_value={'recu': True}):
            controle = self._controle(None, ratio=self._RATIO_P100)
        self.assertEqual(controle['etat'], 'info')
        self.assertIn('ratio 6,34, bien au-delà de l’usage', controle['valeur_texte'])
