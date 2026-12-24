"""PACT10/PACT11 (« deux optimiseurs », lane P2-B, 25/08/2026) — clé
``paliers_batterie`` du payload public de la proposition (contrat
``apps/ventes/contract_samples/paliers_batterie.json``).

Source de vérité : ``apps.ventes.dimensionnement.echelle_paliers_batterie``
(lane P2-A, fichier disjoint, en cours de fold en parallèle). Cette lane
(P2-B) ne possède QUE la lecture pure côté ``public_views.py`` : import
paresseux + ``getattr`` défensif, jamais un chiffre inventé, jamais une
erreur si la fonction n'existe pas encore sur cette branche.

Fixtures calquées sur ``test_payload_dimensionnement_options.py`` /
``test_cj2b_economies_publiques.py`` : Casablanca est dans la table de
référence PVGIS, aucun accès réseau n'est nécessaire.
"""
import contextlib
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis, ShareLink
from apps.ventes.domain import ecretage_onduleur
from apps.ventes.public import payload_comparaison_pose, payload_onduleur
from apps.ventes.domain import comparaison_pose
from apps.ventes.public.payload_batterie import _echelle_paliers_batterie_publique

User = get_user_model()

_PALIER_EXEMPLE = {
    # Banque HOMOGÈNE (fondateur 26/08/2026) : jamais un mélange de calibres
    # sur un même palier — 15 kWh = TROIS modules 5 kWh, pas 1×10 + 1×5.
    # nb_modules/module_kwh (A1, revue adversariale Fable 26/08/2026, AJOUT
    # ADDITIF) généralisent nb_batteries_5/10 à tout calibre.
    'capacite_kwh': 15.0, 'nb_batteries_5': 3, 'nb_batteries_10': 0,
    'nb_modules': 3, 'module_kwh': 5.0,
    'nb_panneaux': 26, 'puissance_kwc': 18.46, 'prix_ttc': 148655.0,
    'economies_annuelles': 28088.0, 'payback_annees': 5.5,
    'remplissage_ok': True, 'retenu': True,
}
_CLES_CONTRAT_PALIER = frozenset(_PALIER_EXEMPLE)


# ═══════════════════════════════════════════════════════════════════════════
# 1. ``_echelle_paliers_batterie_publique`` — pur, aucune BD
# ═══════════════════════════════════════════════════════════════════════════

class EchelleaPaliersBatteriePubliqueTests(SimpleTestCase):
    def test_avec_ok_faux_renvoie_none_meme_residentiel(self):
        """L-VAR — une échelle de batterie n'a pas de sens sur une option que
        ce devis ne vend pas réellement."""
        with mock.patch('apps.ventes.dimensionnement.echelle_paliers_batterie',
                        return_value=[_PALIER_EXEMPLE], create=True):
            bloc = _echelle_paliers_batterie_publique(
                None, {'avec_ok': False}, True)
        self.assertIsNone(bloc)

    def test_non_residentiel_renvoie_none_meme_avec_ok_vrai(self):
        """Même discriminant que ``dimensionnement_options``/``is_residential``
        — un devis agricole/industriel/commercial n'a pas cette notion de
        palier de batterie domestique."""
        with mock.patch('apps.ventes.dimensionnement.echelle_paliers_batterie',
                        return_value=[_PALIER_EXEMPLE], create=True):
            bloc = _echelle_paliers_batterie_publique(
                None, {'avec_ok': True}, False)
        self.assertIsNone(bloc)

    def test_fonction_absente_cle_absente_jamais_une_erreur(self):
        """Recalage fold 25/08 — la lane P2-A a DEPUIS foldé sa fonction sur
        cette branche : l'absence se SIMULE désormais (attribut à ``None``,
        exactement ce que rend le ``getattr`` défensif quand la fonction
        manque). La garde reste épinglée : absente ⇒ ``None``, jamais lever."""
        with mock.patch(
                'apps.ventes.dimensionnement.echelle_paliers_batterie',
                new=None):
            bloc = _echelle_paliers_batterie_publique(
                None, {'avec_ok': True}, True)
        self.assertIsNone(bloc)

    def test_fonction_presente_liste_servie_telle_quelle(self):
        with mock.patch('apps.ventes.dimensionnement.echelle_paliers_batterie',
                        return_value=[_PALIER_EXEMPLE], create=True):
            bloc = _echelle_paliers_batterie_publique(
                None, {'avec_ok': True}, True)
        self.assertEqual(bloc, [_PALIER_EXEMPLE])

    def test_fonction_presente_liste_vide_servie_vide_pas_none(self):
        """Une liste VIDE (fonction présente, aucun palier dérivable) reste
        une VALEUR servie — jamais confondue avec « la lane P2-A est
        absente » (qui, elle, omet la clé)."""
        with mock.patch('apps.ventes.dimensionnement.echelle_paliers_batterie',
                        return_value=[], create=True):
            bloc = _echelle_paliers_batterie_publique(
                None, {'avec_ok': True}, True)
        self.assertEqual(bloc, [])
        self.assertIsNotNone(bloc)

    def test_fonction_qui_leve_renvoie_none_best_effort(self):
        """Un bloc additif ne fait jamais tomber la page client."""
        with mock.patch('apps.ventes.dimensionnement.echelle_paliers_batterie',
                        side_effect=RuntimeError('boom'), create=True):
            bloc = _echelle_paliers_batterie_publique(
                None, {'avec_ok': True}, True)
        self.assertIsNone(bloc)

    def test_forme_du_contrat_respectee_aucune_cle_ajoutee_ni_perdue(self):
        """Contrat ``apps/ventes/contract_samples/paliers_batterie.json`` —
        chaque entrée passe par cette fonction SANS mutation : les clés
        restent exactement celles du contrat."""
        with mock.patch('apps.ventes.dimensionnement.echelle_paliers_batterie',
                        return_value=[_PALIER_EXEMPLE], create=True):
            bloc = _echelle_paliers_batterie_publique(
                None, {'avec_ok': True}, True)
        self.assertEqual(set(bloc[0]), _CLES_CONTRAT_PALIER)

    def test_page_client_fige_le_champ_vendu_et_ancre_sur_le_ttc_avec(self):
        """Fondateur 04/12/2026 — la page client demande l'échelle avec le
        champ VENDU en plancher (``plancher_vendu``), prix ancré sur le TTC de
        l'option « avec » servi."""
        with mock.patch('apps.ventes.dimensionnement.echelle_paliers_batterie',
                        return_value=[_PALIER_EXEMPLE], create=True) as moteur:
            _echelle_paliers_batterie_publique(
                None, {'avec_ok': True, 'totaux_avec': {'ttc': 148655.0}},
                True)
        moteur.assert_called_once_with(
            None, plancher_vendu=True, ttc_offert=148655.0)

    def test_aucun_prix_achat_ni_marge_dans_le_rendu(self):
        """RULE #4 — même si le moteur en portait un par mégarde, cette
        fonction ne recopie que ce que la lane P2-A renvoie ; ce test épingle
        au moins que le contrat lui-même ne porte aucun champ de marge."""
        self.assertNotIn('prix_achat', _CLES_CONTRAT_PALIER)
        self.assertNotIn('marge', _CLES_CONTRAT_PALIER)


# ═══════════════════════════════════════════════════════════════════════════
# 2. Bout en bout — vrai pipeline (build_quote_data → proposal_data)
# ═══════════════════════════════════════════════════════════════════════════

class _PayloadBase(TestCase):
    """Fixture calquée sur ``test_payload_dimensionnement_options._PayloadBase``
    / ``test_cj2b_economies_publiques._CJ2bBase`` : société, lead Casablanca
    (facture réelle, table PVGIS — aucun réseau)."""

    LIGNES_DEUX_ONDULEURS = (
        ('Panneau Canadien Solar 710W', '14', '1166.67'),
        ('Onduleur réseau Huawei 10kW Monophasé', '1', '15000.00'),
        ('Onduleur hybride Deye 10kW Monophasé', '1', '23333.33'),
        ('Batterie Dyness 10 kWh', '1', '25000.00'),
    )

    def _company(self, slug):
        from authentication.models import Company
        company = Company.objects.get_or_create(
            slug=slug, defaults={'nom': slug})[0]
        User.objects.get_or_create(
            username=f'{slug}-user',
            defaults={'password': 'x', 'company': company})
        return company

    def _devis(self, slug, *, avec_batterie=True,
               scenario='Les deux (Sans + Avec)'):
        company = self._company(slug)
        client_obj = Client.objects.get_or_create(
            company=company, nom=f'Client {slug}', defaults={})[0]
        lead = Lead.objects.create(
            company=company, nom='Lead', prenom=slug,
            telephone='+212600000000', ville='Casablanca',
            facture_hiver=1800, ete_differente=False)
        etude_params = {'scenario': scenario} if scenario else {}
        devis = Devis.objects.create(
            company=company, reference=f'DEV-{slug.upper()}-01',
            client=client_obj, lead=lead, statut='envoye',
            taux_tva=Decimal('20'), mode_installation='residentiel',
            etude_params=etude_params)
        lignes = list(self.LIGNES_DEUX_ONDULEURS)
        if not avec_batterie:
            lignes = lignes[:2]   # panneau + onduleur réseau seulement
        for nom, qte, pu in lignes:
            produit = Produit.objects.create(
                company=company, nom=nom, prix_vente=pu, quantite_stock=50)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=nom,
                quantite=Decimal(qte), prix_unitaire=Decimal(pu),
                remise=Decimal('0'))
        return devis

    def _payload(self, devis, **share_link_kwargs):
        link = ShareLink.objects.create(
            company=devis.company, devis=devis, **share_link_kwargs)
        resp = APIClient().get(
            f'/api/django/public/proposal/{link.token}/data/')
        self.assertEqual(resp.status_code, 200)
        return resp.json()


class FonctionAbsentePayloadTests(_PayloadBase):
    """Bout en bout, fonction SIMULÉE ABSENTE (recalage fold 25/08 — P2-A a
    depuis foldé la vraie fonction : l'absence se rejoue par patch ``None``,
    la valeur exacte du ``getattr`` défensif) — le payload reste correct, la
    clé est simplement absente."""

    def test_cle_absente_du_payload_sans_erreur(self):
        devis = self._devis('pb-absent')
        with mock.patch(
                'apps.ventes.dimensionnement.echelle_paliers_batterie',
                new=None):
            p = self._payload(devis)
        self.assertNotIn('paliers_batterie', p)
        # Aucune régression des clés voisines déjà servies par PACT10.
        self.assertIn('dimensionnement_options', p)
        self.assertIn('variantes_servables', p)


class FonctionPresentePayloadTests(_PayloadBase):
    """Bout en bout, AVEC la fonction P2-A mockée — prouve le câblage
    ``proposal_data`` -> ``_echelle_paliers_batterie_publique`` ->
    ``apps.ventes.dimensionnement.echelle_paliers_batterie``."""

    def _mock(self):
        return mock.patch(
            'apps.ventes.dimensionnement.echelle_paliers_batterie',
            return_value=[_PALIER_EXEMPLE], create=True)

    def test_residentiel_avec_ok_sert_la_liste_du_moteur(self):
        devis = self._devis('pb-servi')
        with self._mock():
            p = self._payload(devis)
        self.assertIn('paliers_batterie', p)
        self.assertEqual(p['paliers_batterie'], [_PALIER_EXEMPLE])
        self.assertEqual(set(p['paliers_batterie'][0]), _CLES_CONTRAT_PALIER)

    def test_avec_ok_faux_cle_absente_meme_fonction_presente(self):
        """Onduleur réseau seul (pas de ligne batterie) : ``avec_ok`` reste
        faux — la garde l'emporte même si la lane P2-A est déjà là."""
        devis = self._devis('pb-sansavec', avec_batterie=False, scenario=None)
        with self._mock():
            p = self._payload(devis)
        self.assertNotIn('paliers_batterie', p)

    def test_standard_et_confiance_servent_la_meme_echelle(self):
        """L-NIV — les tailles/prix ne se dégradent JAMAIS au niveau
        standard (seule la nomenclature détaillée le fait)."""
        devis = self._devis('pb-niveau')
        with self._mock():
            p_standard = self._payload(devis, niveau=ShareLink.NIVEAU_STANDARD)
        with self._mock():
            p_confiance = self._payload(devis, niveau=ShareLink.NIVEAU_CONFIANCE)
        self.assertIn('paliers_batterie', p_standard)
        self.assertIn('paliers_batterie', p_confiance)
        self.assertEqual(p_standard['paliers_batterie'],
                         p_confiance['paliers_batterie'])

    def test_aucune_regression_des_cles_voisines(self):
        """``dimensionnement_options``/``economies_mensuelles``/
        ``variantes_servables`` restent intactes, avec ou sans
        ``paliers_batterie`` posé à côté."""
        devis = self._devis('pb-regression')
        with self._mock():
            p_avec_mock = self._payload(devis)
        p_sans_mock = self._payload(devis)
        # Recalage fold 25/08 — `economies_mensuelles` n'est PAS servie sur
        # cette fixture (elle exige un ancrage éco réel, doctrine Z2/CJ2b) :
        # les voisines comparées sont celles que la fixture sert VRAIMENT.
        for cle in ('dimensionnement_options', 'courbes_journalieres',
                    'variantes_servables'):
            self.assertIn(cle, p_avec_mock)
            self.assertIn(cle, p_sans_mock)
            self.assertEqual(p_avec_mock[cle], p_sans_mock[cle])

    def test_aucun_prix_achat_ni_marge_dans_le_bloc_servi(self):
        devis = self._devis('pb-rule4')
        with self._mock():
            p = self._payload(devis)
        import json
        blob = json.dumps(p['paliers_batterie'])
        self.assertNotIn('prix_achat', blob)
        self.assertNotIn('marge', blob)


# ── Fondateur 04/12/2026 (D1/D3) — clé publique ``onduleur_ecretage`` (public/payload_onduleur.py).
# Tests PURS (sans base) : le bloc rangé est un dict, l'empreinte est doublée.

HISTOGRAMME = {'borne_kw': 10.0,
               'classes': [[0.0, 5.0, 4000.0], [5.0, 10.0, 9000.0], [10.0, 12.0, 3000.0]]}


def _option(pct, *, superieur=True, surcout=4200.0, gain=310.0):
    return {
        'onduleur': {'produit_id': 7, 'designation': 'Onduleur hybride Deye 10kW Monophasé',
                     'kw': 10.0, 'quantite': 1},
        'kwc_option': 11.44, 'kwc_calepinage': 11.44, 'histogramme': HISTOGRAMME,
        'vendu': {'pct': pct, 'kwh_an': 680.0, 'recupere_batterie_kwh': None},
        'au_champ': {'pct': pct, 'kwh_an': 680.0},
        'superieur': ({'produit_id': 8, 'designation': 'Onduleur hybride Deye 12kW Monophasé',
                       'kw': 12.0, 'prix_ttc': 30000.0, 'surcout_ttc': surcout,
                       'kwh_recuperes_an': 610.0, 'gain_mad_an': gain} if superieur else None),
    }


class OptionPubliqueTests(SimpleTestCase):

    def test_perte_sous_1_pct_ne_s_affiche_pas(self):
        entree = payload_onduleur.option_publique('sans', _option(0.4, superieur=False), 4.8)
        self.assertFalse(entree['afficher'])
        self.assertIsNone(entree['superieur'])
        self.assertFalse(entree['recommande'])

    def test_perte_de_1_pct_et_plus_montre_le_superieur(self):
        entree = payload_onduleur.option_publique('avec', _option(3.4), 6.2)
        self.assertTrue(entree['afficher'])
        self.assertEqual(entree['superieur'], {'designation': 'Onduleur hybride Deye 12kW Monophasé',
                                               'kw': 12.0, 'surcout_ttc': 4200.0})
        self.assertEqual(entree['gain_kwh_an'], 610.0)
        self.assertEqual(entree['vendu']['kw'], 10.0)
        # Jamais un identifiant produit ni un prix catalogue côté client.
        self.assertNotIn('produit_id', str(entree))
        self.assertNotIn('prix_ttc', entree['superieur'])

    def test_recommande_seulement_si_le_surcout_se_rembourse_plus_vite(self):
        lent = payload_onduleur.option_publique('avec', _option(3.4, surcout=4200.0, gain=310.0), 6.2)
        self.assertGreater(lent['payback_surcout_annees'], 6.2)
        self.assertFalse(lent['recommande'])
        rapide = payload_onduleur.option_publique('avec', _option(3.4, surcout=1000.0, gain=400.0), 6.2)
        self.assertLess(rapide['payback_surcout_annees'], 6.2)
        self.assertTrue(rapide['recommande'])
        sans_gain = payload_onduleur.option_publique('avec', _option(3.4, gain=None), 6.2)
        self.assertIsNone(sans_gain['payback_surcout_annees'])
        self.assertFalse(sans_gain['recommande'])


class FraicheurTests(SimpleTestCase):

    def _devis(self):
        return SimpleNamespace(reference='DEV-T', etude_params={ecretage_onduleur.CLE: {
            'empreinte': 'abc', 'options': {'avec': _option(3.4), 'sans': {'motif': 'aucun'}}}})

    def test_empreinte_perimee_rien_n_est_servi(self):
        with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='autre'):
            self.assertIsNone(payload_onduleur.onduleur_ecretage_public(self._devis(), {'roi_a': 6.2}))

    def test_empreinte_fraiche_sert_les_options_lisibles(self):
        with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='abc'):
            servi = payload_onduleur.onduleur_ecretage_public(self._devis(), {'roi_a': 6.2})
        self.assertEqual(set(servi), {'avec'})
        self.assertEqual(servi['avec']['payback_installation_annees'], 6.2)

    def test_ecretage_au_champ_simule_puis_mis_a_l_echelle(self):
        option = _option(3.4)
        self.assertEqual(ecretage_onduleur.ecretage_au_champ(option, 11.44)['pct'], 3.4)
        agrandi = ecretage_onduleur.ecretage_au_champ(option, 11.44 * 1.3)
        self.assertGreater(agrandi['pct'], ecretage_onduleur.ecretage_au_champ(option, 11.5)['pct'])
        self.assertIsNone(ecretage_onduleur.ecretage_au_champ({}, 11.44))


class EcretageFigeHorsBrouillonTests(SimpleTestCase):
    """Lot 69 (ecretage-fige) — prod 21/12 : une relance automatique a réécrit le bloc d'un devis ENVOYÉ.
    Un devis engagé garde ce que le client a reçu : ni calcul ni écriture hors BROUILLON."""

    def _ranger(self, statut, bloc):
        relu = mock.Mock(statut=statut, etude_params={ecretage_onduleur.CLE: {'empreinte': 'reçu'}})
        gestionnaire = mock.Mock()
        gestionnaire.select_for_update.return_value.filter.return_value.first.return_value = relu
        with mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(Devis, 'objects', gestionnaire), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value='recalcule'), \
                mock.patch('apps.ventes.domain.etude_schema.appliquer') as appliquer:
            rendu = ecretage_onduleur.ranger(5, bloc)
        return relu, appliquer, rendu

    def test_calcul_automatique_d_un_devis_envoye_ne_simule_ni_ne_range(self):
        for statut in (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE, Devis.Statut.REFUSE, Devis.Statut.EXPIRE):
            devis = SimpleNamespace(pk=5, company=None, statut=statut)
            with mock.patch('apps.calepinage.selectors_devis.empreinte_simulation_du_devis') as lu, \
                    mock.patch.object(ecretage_onduleur, 'ranger') as range_:
                self.assertIsNone(ecretage_onduleur.calculer_et_ranger(devis))
            lu.assert_not_called()
            range_.assert_not_called()

    def test_ranger_relit_le_statut_sous_verrou_et_ne_reecrit_pas_un_devis_envoye(self):
        relu, appliquer, rendu = self._ranger(Devis.Statut.ENVOYE, {'empreinte': 'recalcule'})
        self.assertIs(rendu, relu)
        appliquer.assert_not_called()
        relu.save.assert_not_called()
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], {'empreinte': 'reçu'})

    def test_un_brouillon_continue_d_etre_range(self):
        relu, appliquer, _ = self._ranger(Devis.Statut.BROUILLON, {'empreinte': 'recalcule'})
        appliquer.assert_called_once()
        relu.save.assert_called_once_with(update_fields=['etude_params'])


class EcretageServiTelQuelHorsBrouillonTests(SimpleTestCase):
    """Lot 69 (ecretage-servi) — prod 21/12 : calepinage re-simulé APRÈS l'envoi. Le bloc figé porte
    l'empreinte A, la simulation du moment donne B : la page du client garde le bloc qu'il a reçu."""

    def _devis(self, statut, bloc=True):
        params = {ecretage_onduleur.CLE: {'empreinte': 'A', 'options': {
            'avec': _option(3.4), 'sans': {'motif': 'aucun'}}}} if bloc else {}
        return SimpleNamespace(reference='DEV-T', statut=statut, etude_params=params)

    def _servi(self, devis):
        with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='B') as du_moment:
            return payload_onduleur.onduleur_ecretage_public(devis, {'roi_a': 6.2}), du_moment

    def test_devis_envoye_resimule_sert_le_bloc_range_tel_quel(self):
        attendu = payload_onduleur.option_publique('avec', _option(3.4), 6.2)
        for statut in (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE):
            servi, du_moment = self._servi(self._devis(statut))
            self.assertEqual(servi, {'avec': attendu})
            self.assertEqual(servi['avec']['perte_pct'], 3.4)
            du_moment.assert_not_called()  # aucune empreinte relue en direct hors brouillon

    def test_brouillon_resimule_ne_sert_rien(self):
        servi, du_moment = self._servi(self._devis(Devis.Statut.BROUILLON))
        self.assertIsNone(servi)
        du_moment.assert_called_once()

    def test_devis_envoye_sans_bloc_ne_sert_ni_ne_calcule_rien(self):
        with mock.patch.object(ecretage_onduleur, 'calculer_et_ranger') as calcul:
            servi, du_moment = self._servi(self._devis(Devis.Statut.ENVOYE, bloc=False))
        self.assertIsNone(servi)
        du_moment.assert_not_called()
        calcul.assert_not_called()


def _verrou(relu):
    """Le gestionnaire ``Devis.objects`` dont ``select_for_update().filter().first()`` rend ``relu``."""
    gestionnaire = mock.Mock()
    gestionnaire.select_for_update.return_value.filter.return_value.first.return_value = relu
    return gestionnaire


def _instant(iso):
    """Un instant UTC conscient (``iso`` sans fuseau)."""
    from datetime import datetime, timezone as fuseau

    return datetime.fromisoformat(iso).replace(tzinfo=fuseau.utc)


class EcretageFenetreNaissanceTests(SimpleTestCase):
    """Lot 69 (ecretage-envoi, réserve du vérificateur) — le drapeau ``{"naissance": true}`` restait À JAMAIS quand
    le job échouait ou ne tournait pas (``retry=False``) : une re-simulation des semaines plus tard faisait naître un
    bloc neuf sur un devis envoyé ou accepté. Le drapeau n'ouvre plus l'écriture que 30 min après sa pose, et le job
    en échec le retire."""

    POSE = '2026-12-21T10:00:00+00:00'

    def _engage(self, demandee_le=POSE, engagee='N'):
        drapeau = {'naissance': True, 'empreinte_engagee': engagee}
        if demandee_le is not None:
            drapeau['demandee_le'] = demandee_le
        return mock.Mock(pk=7, company=None, statut=Devis.Statut.ACCEPTE,
                         etude_params={ecretage_onduleur.CLE: drapeau})

    def _a(self, iso):
        return mock.patch.object(ecretage_onduleur, '_maintenant', return_value=_instant(iso))

    def _ranger_deux_fois(self, relu):
        drapeau = dict(relu.etude_params[ecretage_onduleur.CLE])
        with mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value='N'), \
                mock.patch.object(Devis, 'objects', _verrou(relu)):
            ecretage_onduleur.ranger(7, {'empreinte': 'N', 'options': {}}, drapeau)
            ecretage_onduleur.ranger(7, {'empreinte': 'Z', 'options': {}}, drapeau)

    def test_bloc_d_un_etat_perime_ne_nait_pas_et_laisse_le_drapeau_au_job_a_jour(self):
        # D1 : job A parti sur l'état S1 ; remise changée (S2) ; envoi (drapeau, dessin S2) ; A finit le premier.
        relu = self._engage(engagee='S2')
        drapeau = dict(relu.etude_params[ecretage_onduleur.CLE])
        with self._a('2026-12-21T10:10:00'), \
                mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value='S2'), \
                mock.patch.object(Devis, 'objects', _verrou(relu)):
            ecretage_onduleur.ranger(7, {'empreinte': 'S1', 'options': {}})  # job A, lu en brouillon
            ecretage_onduleur.ranger(7, {'empreinte': 'S1', 'options': {}}, drapeau)  # périmé même avec drapeau
            relu.save.assert_not_called()
            self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], drapeau)  # drapeau intact
            ecretage_onduleur.ranger(7, {'empreinte': 'S2', 'options': {}}, drapeau)  # job de l'envoi, à jour
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], {'empreinte': 'S2', 'options': {}})
        relu.save.assert_called_once_with(update_fields=['etude_params'])

    def test_drapeau_recent_permet_une_seule_ecriture(self):
        relu = self._engage()
        with self._a('2026-12-21T10:25:00'):
            self.assertTrue(ecretage_onduleur.naissance_attendue(relu))
            self._ranger_deux_fois(relu)
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], {'empreinte': 'N', 'options': {}})
        relu.save.assert_called_once_with(update_fields=['etude_params'])

    def test_drapeau_de_plus_de_trente_minutes_est_refuse(self):
        relu = self._engage()
        with self._a('2026-12-21T10:31:00'):
            self.assertFalse(ecretage_onduleur.naissance_attendue(relu))
            with mock.patch.object(ecretage_onduleur, '_calculer_bloc') as calcul:
                self.assertIsNone(ecretage_onduleur.calculer_et_ranger(relu))
            calcul.assert_not_called()
            self._ranger_deux_fois(relu)
        relu.save.assert_not_called()
        self.assertIsNone(ecretage_onduleur.bloc_frais(relu))  # et rien n'est servi au client

    def test_drapeau_sans_date_lisible_n_ouvre_rien(self):
        with self._a('2026-12-21T10:01:00'):
            self.assertFalse(ecretage_onduleur.naissance_attendue(self._engage(demandee_le=None)))
            self.assertFalse(ecretage_onduleur.naissance_attendue(self._engage(demandee_le='hier')))

    def _executer_en_echec(self, relu, empreintes=('N', 'N', 'N')):
        gestionnaire = _verrou(relu)
        gestionnaire.filter.return_value.first.return_value = relu
        with self._a('2026-12-21T10:10:00'), \
                mock.patch('django.core.cache.cache'), \
                mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', side_effect=list(empreintes)), \
                mock.patch.object(Devis, 'objects', gestionnaire), \
                mock.patch.object(ecretage_onduleur, '_calculer_bloc', side_effect=RuntimeError('soft time limit')), \
                self.assertLogs('apps.ventes.domain.ecretage_onduleur', level='WARNING') as journal, \
                self.assertRaises(RuntimeError):
            ecretage_onduleur.executer(7, 3)
        return journal

    def test_echec_de_la_tache_retire_le_drapeau(self):
        relu = self._engage()
        journal = self._executer_en_echec(relu)
        self.assertNotIn(ecretage_onduleur.CLE, relu.etude_params)  # le devis reste sans bloc
        relu.save.assert_called_once_with(update_fields=['etude_params'])
        self.assertIn('calcul en échec', '\n'.join(journal.output))

    def test_echec_d_un_vieux_job_laisse_le_drapeau_au_job_a_jour(self):
        # O1 : l'état a changé pendant le calcul du job qui échoue (S1 → S2) : le job à jour en file écrira.
        relu = self._engage()
        drapeau = dict(relu.etude_params[ecretage_onduleur.CLE])
        self._executer_en_echec(relu, empreintes=('N', 'N', 'S2'))
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], drapeau)
        relu.save.assert_not_called()

    def test_echec_de_la_tache_ne_touche_pas_un_bloc_ne(self):
        relu = self._engage()
        relu.statut = Devis.Statut.BROUILLON
        relu.etude_params = {ecretage_onduleur.CLE: {'empreinte': 'A', 'options': {}}}
        self._executer_en_echec(relu)
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], {'empreinte': 'A', 'options': {}})
        relu.save.assert_not_called()


def _ecrire_en_memoire(cible, *, proprietaire=None, **cles):
    cible.etude_params = dict(cible.etude_params, **cles)


class EcretageNaissanceJobAJourTests(SimpleTestCase):
    """Lot 69 (ecretage-envoi, contre-vérification D1-bis/Q5) — hors brouillon, le SEUL bloc qui naît est celui d'un
    job qui a lu le devis APRÈS son engagement, calculé sur le dessin que le devis portait à l'engagement."""

    def _a(self, iso):
        return mock.patch.object(ecretage_onduleur, '_maintenant', return_value=_instant(iso))

    def _envoye(self, engagee='E'):
        return mock.Mock(pk=7, company=None, statut=Devis.Statut.ENVOYE, etude_params={ecretage_onduleur.CLE: {
            'naissance': True, 'demandee_le': '2026-12-21T10:00:00+00:00', 'empreinte_engagee': engagee}})

    def _lu(self, relu, statut=None):
        """Ce que le job a LU (copie de l'état du moment)."""
        return SimpleNamespace(pk=7, company=None, statut=statut or relu.statut,
                               etude_params=dict(relu.etude_params))

    def _job(self, lu, relu, bloc, *, empreinte_du_moment='E', quand='2026-12-21T10:08:00'):
        with self._a(quand), \
                mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value=empreinte_du_moment), \
                mock.patch.object(ecretage_onduleur, '_calculer_bloc', return_value=bloc) as calcul, \
                mock.patch.object(Devis, 'objects', _verrou(relu)):
            ecretage_onduleur.calculer_et_ranger(lu)
        return calcul

    def test_job_parti_avant_un_changement_de_consommation_puis_envoi_n_ecrit_pas(self):
        # (1) A lit le brouillon (conso C1) ; conso → C2 (empreinte inchangée) ; envoi ; A finit le premier.
        relu = self._envoye()
        drapeau = dict(relu.etude_params[ecretage_onduleur.CLE])
        lu_a = SimpleNamespace(pk=7, company=None, statut=Devis.Statut.BROUILLON, etude_params={})
        self._job(lu_a, relu, {'empreinte': 'E', 'gain': 'C1'})
        relu.save.assert_not_called()
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], drapeau)
        self._job(self._lu(relu), relu, {'empreinte': 'E', 'gain': 'C2'})  # le job de l'envoi
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], {'empreinte': 'E', 'gain': 'C2'})
        relu.save.assert_called_once_with(update_fields=['etude_params'])

    def test_nouveau_dessin_cinq_minutes_apres_l_envoi_ne_range_rien(self):
        # (2) le dessin change à 10:05 (empreinte D2), le bloc n'est pas né : rien du nouveau dessin n'est rangé.
        relu = self._envoye()
        drapeau = dict(relu.etude_params[ecretage_onduleur.CLE])
        calcul = self._job(self._lu(relu), relu, {'empreinte': 'D2'}, empreinte_du_moment='D2',
                           quand='2026-12-21T10:05:00')
        calcul.assert_not_called()  # le job relancé par le dessin ne simule même pas
        with mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                self._a('2026-12-21T10:06:00'), mock.patch.object(Devis, 'objects', _verrou(relu)):
            ecretage_onduleur.ranger(7, {'empreinte': 'D2'}, drapeau)  # dessin changé PENDANT le calcul
        relu.save.assert_not_called()
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], drapeau)
        self.assertIsNone(ecretage_onduleur.bloc_frais(relu))

    def _naitre(self, devis, statut):
        bloc = {'empreinte': 'E', 'options': {}}
        devis.statut = statut  # la bascule qui suit, puis le commit
        self._job(self._lu(devis), devis, bloc)
        self._job(self._lu(devis), devis, {'empreinte': 'E', 'options': {'autre': 1}})  # second job : rien
        self.assertEqual(devis.etude_params[ecretage_onduleur.CLE], bloc)
        devis.save.assert_called_once_with(update_fields=['etude_params'])
        self.assertEqual(ecretage_onduleur.bloc_frais(devis), bloc)

    def test_cas_nominal_envoi_puis_job_le_bloc_nait_une_fois(self):
        # (3)
        from apps.ventes.domain import envoi
        devis = mock.Mock(pk=7, company_id=3, company=None, reference='DEV-N',
                          statut=Devis.Statut.BROUILLON, etude_params={})
        with self._a('2026-12-21T10:00:00'), \
                mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value='E'), \
                mock.patch('apps.calepinage.selectors_devis.empreinte_simulation_du_devis', return_value={}), \
                mock.patch('apps.ventes.domain.etude_schema.ecrire', side_effect=_ecrire_en_memoire), \
                mock.patch.object(ecretage_onduleur, 'mettre_en_file'):
            self.assertTrue(envoi._naissance_ecretage_demandee(devis))  # décidée en brouillon
            devis.statut = Devis.Statut.ENVOYE  # la bascule du gel
            envoi._poser_naissance_ecretage(devis, Devis.Statut.ENVOYE)  # posée en fin de gel
        self.assertEqual(devis.etude_params[ecretage_onduleur.CLE]['empreinte_engagee'], 'E')
        devis.statut = Devis.Statut.BROUILLON
        self._naitre(devis, Devis.Statut.ENVOYE)

    def test_acceptation_d_un_brouillon_meme_garantie(self):
        # (4) le gel de l'acceptation décide en brouillon et pose sur l'état accepté PROJETÉ
        from apps.ventes.domain import envoi
        devis = SimpleNamespace(pk=7, company_id=3, company=None, reference='DEV-A',
                                statut=Devis.Statut.BROUILLON, date_acceptation=None, etude_params={},
                                save=mock.Mock())
        lu_a_la_pose = []

        def empreinte_lue(d, conception=None):
            lu_a_la_pose.append((d.statut, d.date_acceptation))
            return 'E'

        with self._a('2026-12-21T10:00:00'), \
                mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', side_effect=empreinte_lue), \
                mock.patch('apps.calepinage.selectors_devis.empreinte_simulation_du_devis', return_value={}), \
                mock.patch('apps.ventes.domain.etude_schema.ecrire', side_effect=_ecrire_en_memoire), \
                mock.patch.object(ecretage_onduleur, 'mettre_en_file'):
            self.assertTrue(envoi._naissance_ecretage_demandee(devis))
            envoi._poser_naissance_ecretage(devis, Devis.Statut.ACCEPTE)
        from django.utils import timezone
        self.assertEqual(lu_a_la_pose, [(Devis.Statut.ACCEPTE, timezone.localdate())])
        self.assertEqual((devis.statut, devis.date_acceptation), (Devis.Statut.BROUILLON, None))  # rendu
        self.assertEqual(devis.etude_params[ecretage_onduleur.CLE]['empreinte_engagee'], 'E')
        devis = mock.Mock(pk=7, company_id=3, company=None, statut=Devis.Statut.BROUILLON,
                          etude_params=devis.etude_params)
        relu = self._envoye()
        self._job(SimpleNamespace(pk=7, company=None, statut=Devis.Statut.BROUILLON, etude_params={}),
                  relu, {'empreinte': 'E'})  # job lu en brouillon : n'écrit pas non plus à l'acceptation
        relu.save.assert_not_called()
        self._naitre(devis, Devis.Statut.ACCEPTE)


class EcretageEtatCoherentTests(SimpleTestCase):
    """Lot 69 (ecretage-envoi, troisième passe E1/E2) — un devis ENVOYÉ se corrige sur place (lignes, en-tête,
    étude) : un bloc calculé sur un état mêlé ou périmé ne naît jamais, un brouillon ne range pas un bloc mêlé,
    et l'empreinte couvre toutes les entrées du calcul (TVA, mode, consommation, modèle supérieur…)."""

    POSE = '2026-12-21T10:00:00+00:00'
    CONCEPTION = {'layout_hash': 'L', 'hash_simulation': 'S'}

    def _envoye(self):
        return mock.Mock(pk=7, company=None, statut=Devis.Statut.ENVOYE, etude_params={ecretage_onduleur.CLE: {
            'naissance': True, 'demandee_le': self.POSE, 'empreinte_engagee': 'E'}})

    def _brouillon(self):
        return mock.Mock(pk=7, company=None, statut=Devis.Statut.BROUILLON,
                         etude_params={ecretage_onduleur.CLE: {'empreinte': 'A', 'options': {}}})

    def _contexte(self, relu, **empreinte):
        pile = contextlib.ExitStack()
        pile.enter_context(mock.patch.object(ecretage_onduleur, '_maintenant',
                                             return_value=_instant('2026-12-21T10:05:00')))
        pile.enter_context(mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()))
        pile.enter_context(mock.patch.object(ecretage_onduleur, 'empreinte', **empreinte))
        pile.enter_context(mock.patch.object(Devis, 'objects', _verrou(relu)))
        return pile

    def _job_remise_corrigee_pendant_le_calcul(self, relu):
        """Le vrai ``_calculer_bloc`` : la remise est corrigée PENDANT la simulation de l'option."""
        lu = SimpleNamespace(pk=7, company=None, statut=relu.statut, etude_params=dict(relu.etude_params))
        etat = {'remise': '0.90'}

        def empreinte_du_moment(devis, conception=None):
            return 'E' if etat['remise'] == '0.90' else 'R'

        def simuler_l_option(*args, **kwargs):
            etat['remise'] = '0.85'  # la correction est enregistrée pendant la simulation
            return {'vendu': {'pct': 3.4}}

        with self._contexte(relu, side_effect=empreinte_du_moment), \
                mock.patch('apps.calepinage.selectors_devis.empreinte_simulation_du_devis',
                           return_value=self.CONCEPTION), \
                mock.patch.object(ecretage_onduleur, '_options_du_devis', return_value=('avec',)), \
                mock.patch.object(ecretage_onduleur, '_ecretage_option', side_effect=simuler_l_option):
            return ecretage_onduleur.calculer_et_ranger(lu)

    def test_remise_corrigee_pendant_le_calcul_devis_envoye_rien_n_est_range(self):
        relu = self._envoye()
        drapeau = dict(relu.etude_params[ecretage_onduleur.CLE])
        self.assertIsNone(self._job_remise_corrigee_pendant_le_calcul(relu))
        relu.save.assert_not_called()
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], drapeau)  # drapeau non consommé : il expire

    def test_remise_corrigee_pendant_le_calcul_brouillon_ce_job_ne_range_rien(self):
        relu = self._brouillon()
        self.assertIsNone(self._job_remise_corrigee_pendant_le_calcul(relu))
        relu.save.assert_not_called()
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], {'empreinte': 'A', 'options': {}})  # ni retiré

    def test_devis_envoye_corrige_avant_l_ecriture_ne_fait_rien_naitre(self):
        relu = self._envoye()
        drapeau = dict(relu.etude_params[ecretage_onduleur.CLE])
        with self._contexte(relu, return_value='R'):  # le devis relu sous verrou n'a plus le dessin engagé
            ecretage_onduleur.ranger(7, {'empreinte': 'E', 'options': {}}, drapeau)
        relu.save.assert_not_called()
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], drapeau)

    def test_brouillon_corrige_avant_l_ecriture_garde_son_bloc(self):
        relu = self._brouillon()
        with self._contexte(relu, return_value='R'):
            ecretage_onduleur.ranger(7, {'empreinte': 'E', 'options': {}})
        relu.save.assert_not_called()
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], {'empreinte': 'A', 'options': {}})

    def test_reparation_sur_un_etat_mele_est_refusee(self):
        devis = SimpleNamespace(pk=9, company_id=3, reference='DEV-E', statut=Devis.Statut.ENVOYE, etude_params={})
        mele = ecretage_onduleur.EtatChangePendantLeCalcul('devis 9 modifié')
        with mock.patch.object(ecretage_onduleur, '_signe_electroniquement', return_value=False), \
                mock.patch.object(ecretage_onduleur, '_calculer_bloc', side_effect=mele), \
                mock.patch('django.db.transaction.atomic') as atomic, \
                self.assertRaises(ecretage_onduleur.ReparationRefusee):
            ecretage_onduleur.reparer_engage(devis, appliquer=True)
        atomic.assert_not_called()

    def _empreinte(self, **change):
        valeurs = dict(taux_tva='20.00', mode_installation='residentiel', conso='C1', prix_superieur=30000.0)
        valeurs.update(change)
        devis = SimpleNamespace(pk=1, company=None, taux_tva=valeurs['taux_tva'],
                                mode_installation=valeurs['mode_installation'])
        vendu = {'produit_id': 4, 'designation': 'Onduleur hybride 10kW', 'kw': 10.0, 'quantite': 1,
                 'prix_unitaire': '20000.00', 'ttc_brut': 24000.0, 'hybride': True, 'triphase': False}
        with mock.patch.object(ecretage_onduleur, '_options_du_devis', return_value=('avec',)), \
                mock.patch.object(ecretage_onduleur, 'onduleur_de_l_option', return_value=vendu), \
                mock.patch.object(ecretage_onduleur, '_champ_de_l_option', return_value=(10, 550.0)), \
                mock.patch.object(ecretage_onduleur, 'onduleur_superieur', return_value={
                    'produit_id': 5, 'designation': 'Onduleur hybride 12kW', 'kw': 12.0,
                    'prix_ttc': valeurs['prix_superieur']}), \
                mock.patch('apps.ventes.domain.dimensionnement_devis.facteur_remise_du_devis', return_value=0.9), \
                mock.patch('apps.ventes.domain.dimensionnement_devis.capacite_batterie_des_lignes',
                           return_value=10.0), \
                mock.patch('apps.ventes.domain.etudes.puissances_etude_horaire', return_value=(5.5, None)), \
                mock.patch('apps.ventes.domain.entrees.empreinte_entrees_du_devis', return_value=valeurs['conso']):
            return ecretage_onduleur.empreinte(devis, self.CONCEPTION)

    def test_l_empreinte_couvre_tva_mode_consommation_et_modele_superieur(self):
        base = self._empreinte()
        self.assertEqual(base, self._empreinte())
        for change in ({'taux_tva': '10.00'}, {'mode_installation': 'agricole'}, {'conso': 'C2'},
                       {'prix_superieur': 31000.0}):
            with self.subTest(change=change):
                self.assertNotEqual(self._empreinte(**change), base)

    def test_relever_la_version_perime_un_brouillon_jamais_un_devis_engage(self):
        self.assertEqual(ecretage_onduleur.VERSION, 2)
        with mock.patch.object(ecretage_onduleur, 'VERSION', 1):
            v1 = self._empreinte()
        self.assertNotEqual(v1, self._empreinte())  # (a) le bloc v1 d'un brouillon n'est plus servi
        ancien = {'version': 1, 'empreinte': v1, 'options': {'avec': _option(3.4)}}
        attendu = {'avec': payload_onduleur.option_publique('avec', _option(3.4), 6.2)}
        for statut in (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE):  # (b) servi tel quel, rien n'est relu
            devis = SimpleNamespace(reference='DEV-V1', statut=statut,
                                    etude_params={ecretage_onduleur.CLE: dict(ancien)})
            with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='v2') as du_moment:
                self.assertEqual(ecretage_onduleur.bloc_frais(devis), ancien)
                self.assertEqual(payload_onduleur.onduleur_ecretage_public(devis, {'roi_a': 6.2}), attendu)
            du_moment.assert_not_called()
        brouillon = SimpleNamespace(reference='DEV-V1', statut=Devis.Statut.BROUILLON,
                                    etude_params={ecretage_onduleur.CLE: dict(ancien)})
        with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='v2'):
            self.assertIsNone(ecretage_onduleur.bloc_frais(brouillon))


class EcretageNaissanceTests(SimpleTestCase):
    """Lot 69 (ecretage-reserves, réserve 1) — l'avenant négocié révise, met le calcul en file et ACCEPTE la
    version 2 dans la même transaction : le calcul tournait au commit sur un devis déjà accepté, et le gel
    rendait None. Le bloc d'un devis qui sort du brouillon sans bloc frais NAÎT une fois, jamais réécrit ensuite."""

    MARQUE = {ecretage_onduleur.CLE: {'naissance': True, 'demandee_le': '2026-12-21T10:00:00+00:00',
                                      'empreinte_engagee': 'N'}}

    def setUp(self):
        # Lot 69 (ecretage-envoi) : le drapeau n'ouvre l'écriture que 30 min — horloge figée 5 min après la pose.
        horloge = mock.patch.object(ecretage_onduleur, '_maintenant', return_value=_instant('2026-12-21T10:05:00'))
        horloge.start()
        self.addCleanup(horloge.stop)

    def _brouillon(self, params=None):
        return SimpleNamespace(pk=7, company_id=3, company=None, reference='DEV-T',
                               statut=Devis.Statut.BROUILLON, etude_params=dict(params or {}))

    def _preparer(self, devis, empreinte_du_moment='E', ecrire_leve=None):
        """Les deux temps du gel d'acceptation (``envoi.geler_document_engage``, ``acceptation=True``) :
        décision en brouillon, pose en fin de gel sur l'état accepté projeté."""
        from apps.ventes.domain import envoi
        with mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value=empreinte_du_moment), \
                mock.patch('apps.calepinage.selectors_devis.empreinte_simulation_du_devis', return_value={}), \
                mock.patch('apps.ventes.domain.etude_schema.ecrire', side_effect=ecrire_leve) as ecrire, \
                mock.patch.object(ecretage_onduleur, 'mettre_en_file') as en_file:
            if envoi._naissance_ecretage_demandee(devis):
                envoi._poser_naissance_ecretage(devis, Devis.Statut.ACCEPTE)
        return ecrire, en_file

    def test_l_acceptation_d_un_brouillon_passe_par_le_gel_qui_fait_naitre_le_bloc(self):
        from apps.ventes.domain import negociation
        devis = self._brouillon()
        with mock.patch.object(negociation, 'garde_vente_unique'), \
                mock.patch('apps.ventes.domain.envoi.geler_document_engage') as gel:
            negociation.preparer_acceptation(devis, user=None)
        gel.assert_called_once_with(devis, None, acceptation=True)

    def test_une_erreur_de_l_ecretage_ne_fait_jamais_tomber_l_acceptation(self):
        # O2 : même point de sauvegarde qu'à l'envoi ; l'erreur est journalisée, l'acceptation continue.
        devis = self._brouillon({'autre': 1})

        def ecrire_a_moitie(cible, *, proprietaire=None, **cles):
            cible.etude_params = dict(cible.etude_params, **cles)  # écriture faite en mémoire…
            raise RuntimeError('transaction aborted')  # … puis la base refuse

        with self.assertLogs('apps.ventes.services', level='WARNING') as journal:
            _, en_file = self._preparer(devis, ecrire_leve=ecrire_a_moitie)
        en_file.assert_not_called()
        self.assertEqual(devis.etude_params, {'autre': 1})  # la mémoire est rendue telle qu'avant
        self.assertIn('DEV-T', '\n'.join(journal.output))

    def test_acceptation_d_un_brouillon_sans_bloc_demande_la_naissance_du_bloc(self):
        ecrire, en_file = self._preparer(self._brouillon())
        ecrire.assert_called_once()
        marque = ecrire.call_args.kwargs[ecretage_onduleur.CLE]
        self.assertIs(marque['naissance'], True)
        self.assertNotIn('empreinte', marque)  # rien de servi tant que le bloc n'est pas né
        en_file.assert_called_once_with(7, 3)

    def test_acceptation_d_un_brouillon_au_bloc_perime_demande_aussi_la_naissance(self):
        ecrire, en_file = self._preparer(self._brouillon({ecretage_onduleur.CLE: {'empreinte': 'A'}}))
        ecrire.assert_called_once()
        en_file.assert_called_once_with(7, 3)

    def test_acceptation_d_un_brouillon_au_bloc_frais_ne_recalcule_rien(self):
        ecrire, en_file = self._preparer(self._brouillon({ecretage_onduleur.CLE: {'empreinte': 'E'}}))
        ecrire.assert_not_called()
        en_file.assert_not_called()

    def test_acceptation_d_un_devis_envoye_ne_touche_pas_au_bloc(self):
        devis = self._brouillon()
        devis.statut = Devis.Statut.ENVOYE
        from apps.ventes.domain import negociation
        with mock.patch.object(negociation, 'garde_vente_unique'), \
                mock.patch('apps.ventes.domain.etude_schema.ecrire') as ecrire, \
                mock.patch.object(ecretage_onduleur, 'mettre_en_file') as en_file:
            negociation.preparer_acceptation(devis, user=None)
        ecrire.assert_not_called()
        en_file.assert_not_called()

    def test_le_calcul_en_file_fait_naitre_le_bloc_d_un_devis_deja_accepte(self):
        devis = SimpleNamespace(pk=7, company=None, statut=Devis.Statut.ACCEPTE, etude_params=dict(self.MARQUE))
        with mock.patch.object(ecretage_onduleur, '_calculer_bloc', return_value={'empreinte': 'N'}), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value='N'), \
                mock.patch.object(ecretage_onduleur, 'ranger') as range_:
            self.assertEqual(ecretage_onduleur.calculer_et_ranger(devis), {'empreinte': 'N'})
        range_.assert_called_once_with(7, {'empreinte': 'N'}, self.MARQUE[ecretage_onduleur.CLE])

    def test_ranger_ecrit_sous_verrou_la_naissance_attendue_puis_plus_jamais(self):
        relu = mock.Mock(statut=Devis.Statut.ACCEPTE, etude_params=dict(self.MARQUE))
        drapeau = dict(self.MARQUE[ecretage_onduleur.CLE])
        with mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value='N'), \
                mock.patch.object(Devis, 'objects', _verrou(relu)):
            ecretage_onduleur.ranger(7, {'empreinte': 'N', 'options': {}}, drapeau)
            ecretage_onduleur.ranger(7, {'empreinte': 'Z', 'options': {}}, drapeau)  # né : figé
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE], {'empreinte': 'N', 'options': {}})
        relu.save.assert_called_once_with(update_fields=['etude_params'])

    def test_la_marque_de_naissance_n_est_jamais_servie(self):
        devis = SimpleNamespace(statut=Devis.Statut.ACCEPTE, etude_params=dict(self.MARQUE))
        self.assertIsNone(ecretage_onduleur.bloc_frais(devis))


class EcretageNaissanceALEnvoiTests(SimpleTestCase):
    """Lot 69 (ecretage-envoi) — un devis ENVOYÉ pendant que son calcul d'écrêtage est encore en file (jusqu'à
    ~600 s) gardait à jamais un bloc absent ou périmé. Le gel de l'envoi, devis encore brouillon, demande la
    naissance du bloc : drapeau sans empreinte (rien de servi) et calcul en file ; aucune simulation dans l'envoi."""

    def _brouillon(self, params=None):
        return SimpleNamespace(pk=8, company_id=3, company=None, reference='DEV-ENV',
                               statut=Devis.Statut.BROUILLON, etude_params=dict(params or {}))

    def _envoyer(self, devis, *, empreinte_du_moment='E', simule=True, ecrire_leve=None):
        """Les deux temps du gel de l'envoi : décision en brouillon, pose en fin de gel."""
        from apps.ventes.domain import envoi

        def ecrire_en_memoire(cible, *, proprietaire=None, **cles):
            if ecrire_leve is not None:
                cible.etude_params = dict(cible.etude_params, **cles)  # écrit en mémoire, puis la base lève
                raise ecrire_leve
            cible.etude_params = dict(cible.etude_params, **cles)

        with mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()), \
                mock.patch.object(ecretage_onduleur, 'empreinte', return_value=empreinte_du_moment), \
                mock.patch('apps.calepinage.selectors_devis.empreinte_simulation_du_devis',
                           return_value={} if simule else None), \
                mock.patch.object(ecretage_onduleur, '_calculer_bloc') as calcul, \
                mock.patch('apps.ventes.domain.etude_schema.ecrire', side_effect=ecrire_en_memoire) as ecrire, \
                mock.patch.object(ecretage_onduleur, 'mettre_en_file') as en_file:
            if envoi._naissance_ecretage_demandee(devis):
                envoi._poser_naissance_ecretage(devis, Devis.Statut.ENVOYE)
        calcul.assert_not_called()  # jamais de simulation dans l'envoi
        return ecrire, en_file

    def test_envoi_pendant_le_calcul_en_file_demande_la_naissance_sans_rien_servir(self):
        devis = self._brouillon()
        ecrire, en_file = self._envoyer(devis)
        ecrire.assert_called_once()
        self.assertIs(devis.etude_params[ecretage_onduleur.CLE]['naissance'], True)
        self.assertNotIn('empreinte', devis.etude_params[ecretage_onduleur.CLE])
        en_file.assert_called_once_with(8, 3)
        devis.statut = Devis.Statut.ENVOYE  # la bascule qui suit le gel
        self.assertIsNone(ecretage_onduleur.bloc_frais(devis))
        self.assertIsNone(payload_onduleur.onduleur_ecretage_public(devis, {}))

    def test_envoi_d_un_bloc_perime_demande_aussi_la_naissance(self):
        devis = self._brouillon({ecretage_onduleur.CLE: {'empreinte': 'A', 'options': {'avec': _option(3.4)}}})
        _, en_file = self._envoyer(devis)
        self.assertTrue(ecretage_onduleur.naissance_attendue(devis))  # le bloc périmé n'est plus servi
        en_file.assert_called_once_with(8, 3)

    def test_envoi_d_un_bloc_frais_ne_recalcule_rien(self):
        bloc = {'empreinte': 'E', 'options': {'avec': _option(3.4)}}
        devis = self._brouillon({ecretage_onduleur.CLE: bloc})
        ecrire, en_file = self._envoyer(devis)
        ecrire.assert_not_called()
        en_file.assert_not_called()
        self.assertEqual(devis.etude_params[ecretage_onduleur.CLE], bloc)

    def test_envoi_sans_calepinage_simule_ne_pose_rien(self):
        # Le calcul ne naît que d'une simulation du calepinage : sans elle (marché sans calepinage), rien.
        devis = self._brouillon()
        ecrire, en_file = self._envoyer(devis, simule=False)
        ecrire.assert_not_called()
        en_file.assert_not_called()
        self.assertNotIn(ecretage_onduleur.CLE, devis.etude_params)

    def test_une_erreur_n_empeche_pas_l_envoi_et_est_journalisee(self):
        devis = self._brouillon()
        avant = devis.etude_params
        with self.assertLogs('apps.ventes.services', level='WARNING') as journal:
            _, en_file = self._envoyer(devis, ecrire_leve=RuntimeError('base indisponible'))
        self.assertIn('DEV-ENV', journal.output[0])
        self.assertIs(devis.etude_params, avant)  # la mémoire est rendue telle qu'elle était
        en_file.assert_not_called()


class EcretageEmpreinteStableALEngagementTests(SimpleTestCase):
    """Lot 69 (ecretage-envoi, F1) — l'``empreinte_engagee`` du drapeau est l'empreinte que le job relira sur
    le devis ENGAGÉ. Chaîne RÉELLE (ni ``empreinte``, ni ``empreinte_entrees_du_devis``, ni
    ``entrees_depuis_devis``, ni l'ombrage, ni la base, ni l'inclinaison simulés) : seules les lectures de base
    de données des feuilles sont doublées. Devis résidentiel, base de la pose servie, ombrage du calepinage
    servi : en brouillon l'ombrage est VIVANT (12 %), hors brouillon il est RANGÉ (ACON20 : ici aucun) et la
    base passe du calepinage à ``CLE_BASE_ENVOI`` — l'empreinte change à la bascule (mutant : drapeau posé
    avant la bascule ⇒ ``empreinte_engagee`` = celle du brouillon ⇒ rouge)."""

    SERVI = {'pertes_et_ombrage_inclus': True, 'kwh_kwc_annuel': 1650.0, 'kwh_kwc_mensuel': [137.5] * 12,
             'kwc_simule': 6.0, 'source': 'calepinage_enregistre'}

    def _devis(self):
        import datetime
        return SimpleNamespace(pk=41, company=SimpleNamespace(pk=3), company_id=3, reference='DEV-F1',
                               statut=Devis.Statut.BROUILLON, date_envoi=None, mode_installation='residentiel',
                               taux_tva=Decimal('20'), date_creation=datetime.date(2026, 12, 1),
                               etude_params={}, save=mock.Mock())

    @contextlib.contextmanager
    def _feuilles(self):
        from apps.ventes.domain import envoi, negociation

        def ecrire(cible, *, proprietaire=None, **cles):
            cible.etude_params = dict(cible.etude_params or {}, **cles)

        doublures = {
            'apps.calepinage.selectors_devis.empreinte_simulation_du_devis':
                {'return_value': {'layout_hash': 'L', 'hash_simulation': 'S'}},
            'apps.calepinage.selectors_devis.productible_pose_servi': {'return_value': dict(self.SERVI)},
            'apps.calepinage.selectors.ombrage_servi': {'return_value': {'global': 12.0}},
            'apps.ventes.domain.scenario.puissance_kwc_du_devis': {'return_value': 6.0},
            'apps.ventes.domain.entrees._reglages_tarifaires_de': {'return_value': (None, None)},
            'apps.ventes.etude_horaire.profil_conso_du_devis': {'return_value': ([300.0] * 12, 'factures', None)},
            'apps.crm.selectors.site_location_for_devis':
                {'return_value': {'site_ville': 'Casablanca', 'gps_lat': 33.57, 'gps_lng': -7.59}},
            'apps.crm.selectors.lead_du_devis': {'return_value': None},
            'apps.ventes.courbes_journalieres.occupation_du_devis': {'return_value': ('famille', 'defaut')},
            'apps.ventes.courbes_journalieres.equipements_du_devis': {'return_value': {}},
            'apps.ventes.domain.gammes.gamme_nom': {'return_value': ''},
            'apps.ventes.domain.etape_composer._mppt_paires_du_devis': {'return_value': None},
            'apps.ventes.horaire.productible_societe.productible_du_devis': {'return_value': None},
            'apps.ventes.domain.dimensionnement_devis.facteur_remise_du_devis': {'return_value': 1.0},
            'apps.ventes.domain.dimensionnement_devis.capacite_batterie_des_lignes': {'return_value': 0.0},
            'apps.ventes.domain.etudes.puissances_etude_horaire': {'return_value': (6.0, None)},
            'apps.ventes.domain.tarification.exiger_approbation_remise': {},
            'apps.ventes.electrical_service.synchroniser_batterie_avant_gel': {},
            'apps.ventes.horaire.batterie_servie.bilan_a_ranger_a_l_envoi': {'return_value': None},
            'apps.ventes.conceptions_options.figer_conceptions_des_options': {},
            'apps.ventes.conception.porte_calepinage.longueurs_de_cable_du_devis': {'return_value': None},
            'apps.ventes.utils.echeancier.figer_echeancier': {},
            'apps.ventes.domain.etude_schema.ecrire': {'side_effect': ecrire},
            'django.db.transaction.atomic': {'return_value': contextlib.nullcontext()},
        }
        with contextlib.ExitStack() as pile:
            for cible, options in doublures.items():
                pile.enter_context(mock.patch(cible, **options))
            for nom in ('refresh_marge_snapshot', 'figer_clauses_devis', 'figer_baremes_forfaits',
                        'figer_reglages_rendu', 'date_validite_credit', 'poser_validite_devis'):
                pile.enter_context(mock.patch.object(envoi, nom))
            pile.enter_context(mock.patch.object(negociation, 'garde_vente_unique'))
            pile.enter_context(mock.patch.object(ecretage_onduleur, '_options_du_devis', return_value=()))
            yield pile.enter_context(mock.patch.object(ecretage_onduleur, 'mettre_en_file'))

    def _drapeau(self, devis):
        drapeau = devis.etude_params.get(ecretage_onduleur.CLE)
        self.assertTrue(drapeau and drapeau.get(ecretage_onduleur.CLE_NAISSANCE), devis.etude_params)
        return drapeau[ecretage_onduleur.CLE_EMPREINTE_ENGAGEE]

    def test_l_envoi_pose_l_empreinte_que_le_job_relira_sur_le_devis_envoye(self):
        from apps.ventes.domain import envoi
        from apps.ventes.horaire.productible_pose import CLE_BASE_ENVOI
        devis = self._devis()
        with self._feuilles() as en_file:
            brouillon = ecretage_onduleur.empreinte(devis)
            envoi.geler_document_engage(devis, None, statut=Devis.Statut.ENVOYE)
            engagee = self._drapeau(devis)
            relu = SimpleNamespace(**{c: v for c, v in vars(devis).items() if c != 'save'})
            self.assertEqual(relu.statut, Devis.Statut.ENVOYE)
            self.assertIsNotNone(relu.etude_params.get(CLE_BASE_ENVOI))  # la base passe au rangement
            self.assertIsNotNone(engagee)
            self.assertEqual(ecretage_onduleur.empreinte(relu), engagee)
        self.assertNotEqual(engagee, brouillon)  # l'ombrage vivant du brouillon n'est plus lu une fois envoyé
        en_file.assert_called_once_with(41, 3)

    def test_l_acceptation_d_un_brouillon_pose_l_empreinte_que_le_job_relira_sur_le_devis_accepte(self):
        from django.utils import timezone

        from apps.ventes.domain import negociation
        devis = self._devis()
        with self._feuilles() as en_file:
            brouillon = ecretage_onduleur.empreinte(devis)
            negociation.preparer_acceptation(devis, user=None)
            engagee = self._drapeau(devis)
            self.assertEqual(devis.statut, Devis.Statut.BROUILLON)  # la projection est rendue
            # La bascule de ``cycle_vie.accept_devis`` (date du jour par défaut), puis la relecture du job.
            relu = SimpleNamespace(**{c: v for c, v in vars(devis).items() if c != 'save'})
            relu.statut, relu.date_acceptation = Devis.Statut.ACCEPTE, timezone.localdate()
            self.assertIsNotNone(engagee)
            self.assertEqual(ecretage_onduleur.empreinte(relu), engagee)
        self.assertNotEqual(engagee, brouillon)
        en_file.assert_called_once_with(41, 3)


class EcretageEmpreinteStableALEngagementBaseTests(TestCase):
    """Lot 69 (ecretage-envoi, F1) — la même garantie sur la base de données, chaîne entière : calepinage
    simulé et lié (accès solaire 0,9 ⇒ ombrage servi), niveau 15 (base de la pose servie), envoi puis
    acceptation d'un brouillon ; ``empreinte(devis relu) == empreinte_engagee``. Seuls la météo, le
    matériel du calepinage (doublures du module ``test_acal_ombrage_etude_devis``), le profil de
    consommation et la file sont doublés."""

    def setUp(self):
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.liens import lier_devis
        from apps.calepinage.tests.acal_livrables_helpers import patch_materiel
        from apps.calepinage.tests.test_acal_multi_pans import _ClientParOrientation, _layout, _zone
        from apps.calepinage.tests.test_api_liste import BaseApiCalepinage
        from apps.calepinage.tests.test_calx5_simulation import MATERIEL
        from apps.ventes.tests import test_acal_ombrage_etude_devis as ombrage
        for doublure in (ombrage._PATCH_TMY, ombrage._PATCH_PROD):
            doublure.start()
            self.addCleanup(doublure.stop)
        self._client = BaseApiCalepinage._client
        BaseApiCalepinage.setUp(self)
        self.devis = Devis.objects.create(company=self.company, client=self.client_a, lead=self.lead,
                                          reference='DEV-202612-F1')
        layout = _layout(_zone(1, 16, 90.0), _zone(2, 8, 270.0))
        for zone in layout['zones']:
            zone['geometry']['solarAccess'] = {
                'values': [0.9] * zone['geometry']['count'],
                'method': {'horizon': False, 'rangees': False, 'resolution': 'annuelle',
                           'description': 'Accès solaire annuel'},
                'assumptions': {'periode': 'annee'}, 'computedAt': '2026-10-01T10:00:00Z'}
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk,
                                                    titre='Ecretage F1', roof_layout=layout)
        lier_devis(self.calepinage, self.devis.pk)
        with patch_materiel():
            # La simulation par le module de l'ombrage (ACAL2018 : ventes n'importe pas la simulation).
            ombrage.simuler_calepinage(self.calepinage, client=_ClientParOrientation(), materiel=MATERIEL,
                                       enregistrer=True)
        self.calepinage.refresh_from_db()
        Devis.objects.filter(pk=self.devis.pk).update(regles_calcul=15, mode_installation='residentiel',
                                                      etude_params={})
        self.devis.refresh_from_db()
        ombrage.OmbrageEtudeDevisTest._simulation_complete(self)

    def _materiel_complet(self):  # emprunts sans hériter des tests de ``OmbrageEtudeDevisTest``
        from apps.ventes.tests import test_acal_ombrage_etude_devis as ombrage
        return ombrage.OmbrageEtudeDevisTest._materiel_complet(self)

    def _materiel_tolerance(self):
        from apps.ventes.tests import test_acal_ombrage_etude_devis as ombrage
        return ombrage.OmbrageEtudeDevisTest._materiel_tolerance(self)

    @contextlib.contextmanager
    def _chaine(self):
        # La lecture sous le MÊME matériel que la simulation de ``_simulation_complete`` (fiche avec la
        # tolérance du module) : sous ``patch_materiel`` l'empreinte de simulation diffère, le résultat est
        # tenu pour périmé et la base de production n'est pas servie (comme ACAL1237).
        with self._materiel_complet(), \
                mock.patch('apps.ventes.etude_horaire.profil_conso_du_devis',
                           return_value=([300.0] * 12, 'factures', None)), \
                mock.patch.object(ecretage_onduleur, 'mettre_en_file') as en_file:
            yield en_file

    def _engagee(self):
        drapeau = (self.devis.etude_params or {}).get(ecretage_onduleur.CLE) or {}
        self.assertTrue(drapeau.get(ecretage_onduleur.CLE_NAISSANCE), self.devis.etude_params)
        return drapeau.get(ecretage_onduleur.CLE_EMPREINTE_ENGAGEE)

    def test_l_envoi_pose_l_empreinte_du_devis_envoye_relu(self):
        from apps.calepinage.selectors import ombrage_servi
        from apps.ventes.domain.envoi import geler_document_engage
        from apps.ventes.horaire.productible_pose import base_de_production
        with self._chaine() as en_file:
            self.assertIsNotNone(base_de_production(self.devis))  # préconditions : base servie, ombrage servi
            self.assertIsNotNone(ombrage_servi(self.devis.pk, self.company))
            geler_document_engage(self.devis, self.user, statut=Devis.Statut.ENVOYE)
            self.devis.refresh_from_db()
            self.assertEqual(self.devis.statut, Devis.Statut.ENVOYE)
            engagee = self._engagee()
            self.assertIsNotNone(engagee)
            self.assertEqual(ecretage_onduleur.empreinte(self.devis), engagee)
        en_file.assert_called_once()

    def test_l_acceptation_d_un_brouillon_pose_l_empreinte_du_devis_accepte_relu(self):
        from django.utils import timezone

        from apps.ventes.domain.negociation import preparer_acceptation
        with self._chaine() as en_file:
            preparer_acceptation(self.devis, user=self.user)
            # La bascule de ``cycle_vie.accept_devis`` (date du jour par défaut).
            Devis.objects.filter(pk=self.devis.pk).update(statut=Devis.Statut.ACCEPTE,
                                                          date_acceptation=timezone.localdate())
            self.devis.refresh_from_db()
            engagee = self._engagee()
            self.assertIsNotNone(engagee)
            self.assertEqual(ecretage_onduleur.empreinte(self.devis), engagee)
        en_file.assert_called_once()


class EcretageReparationEngageTests(SimpleTestCase):
    """Lot 69 (ecretage-reserves, réserve 2) — règle fondateur du 03/12 : le gel par statut n'est jamais une
    impasse. ``calculer_ecretage_onduleur --reparer-engage <id>`` montre l'ancien et le nouveau bloc, n'écrit
    qu'avec ``--appliquer``, refuse un devis signé électroniquement et laisse une ligne au journal."""

    ANCIEN = {'empreinte': 'A', 'calcule_le': '2026-12-01', 'options': {'avec': _option(3.4)}}
    NOUVEAU = {'empreinte': 'B', 'calcule_le': '2026-12-21', 'options': {'avec': _option(1.2, surcout=900.0)}}

    def _engage(self, statut=Devis.Statut.ENVOYE):
        return SimpleNamespace(pk=9, company_id=3, reference='DEV-E', statut=statut,
                               etude_params={ecretage_onduleur.CLE: dict(self.ANCIEN)})

    def _reparer(self, devis, *, signe=False, appliquer=False, relu=None):
        with mock.patch.object(ecretage_onduleur, '_calculer_bloc', return_value=dict(self.NOUVEAU)) as calcul, \
                mock.patch.object(ecretage_onduleur, '_signe_electroniquement', return_value=signe), \
                mock.patch('django.db.transaction.atomic', return_value=contextlib.nullcontext()) as atomic, \
                mock.patch.object(Devis, 'objects', _verrou(relu)), \
                mock.patch('apps.ventes.activity.log_devis_note') as note, \
                mock.patch('core.passe_outre.tracer') as trace:
            rendu = ecretage_onduleur.reparer_engage(devis, appliquer=appliquer)
        return rendu, calcul, atomic, note, trace

    def test_sans_appliquer_rien_n_est_ecrit(self):
        (ancien, nouveau, ecrit), _, atomic, note, trace = self._reparer(self._engage())
        self.assertEqual((ancien['empreinte'], nouveau['empreinte'], ecrit), ('A', 'B', False))
        atomic.assert_not_called()
        note.assert_not_called()
        trace.assert_not_called()

    def test_appliquer_range_le_nouveau_bloc_et_l_inscrit_au_journal(self):
        relu = mock.Mock(statut=Devis.Statut.ACCEPTE, etude_params={ecretage_onduleur.CLE: dict(self.ANCIEN)})
        (_, _, ecrit), _, _, note, trace = self._reparer(self._engage(), appliquer=True, relu=relu)
        self.assertTrue(ecrit)
        self.assertEqual(relu.etude_params[ecretage_onduleur.CLE]['empreinte'], 'B')
        relu.save.assert_called_once_with(update_fields=['etude_params'])
        note.assert_called_once()
        self.assertIn('DEV-E', note.call_args.args[2])
        trace.assert_called_once()

    def test_un_devis_signe_electroniquement_est_refuse_sans_calcul(self):
        with mock.patch.object(ecretage_onduleur, '_calculer_bloc') as calcul, \
                mock.patch.object(ecretage_onduleur, '_signe_electroniquement', return_value=True), \
                mock.patch('django.db.transaction.atomic') as atomic, \
                self.assertRaises(ecretage_onduleur.ReparationRefusee):
            ecretage_onduleur.reparer_engage(self._engage(), appliquer=True)
        calcul.assert_not_called()
        atomic.assert_not_called()

    def test_un_brouillon_n_est_pas_une_reparation(self):
        with self.assertRaises(ecretage_onduleur.ReparationRefusee):
            self._reparer(self._engage(Devis.Statut.BROUILLON))

    def test_la_commande_montre_l_ancien_et_le_nouveau_bloc_sans_rien_ecrire(self):
        import io

        from django.core.management import call_command
        gestionnaire = mock.Mock()
        gestionnaire.filter.return_value.first.return_value = self._engage()
        sortie = io.StringIO()
        with mock.patch.object(Devis, 'objects', gestionnaire), \
                mock.patch.object(ecretage_onduleur, 'reparer_engage',
                                  return_value=(self.ANCIEN, self.NOUVEAU, False)) as reparer:
            call_command('calculer_ecretage_onduleur', '--reparer-engage', '9', stdout=sortie)
        self.assertFalse(reparer.call_args.kwargs['appliquer'])
        texte = sortie.getvalue()
        for attendu in ('3.4', '1.2', '680.0', 'Onduleur hybride Deye 12kW', '4200.0', '900.0', 'Rien écrit'):
            self.assertIn(attendu, texte)

    def test_la_commande_n_accepte_appliquer_qu_avec_une_reparation(self):
        from django.core.management import CommandError, call_command
        with self.assertRaises(CommandError):
            call_command('calculer_ecretage_onduleur', 'DEV-E', '--appliquer')


class ComparaisonPoseTests(SimpleTestCase):
    """Fondateur 05/12/2026 — panneaux × inclinaison : la ligne du devis reprend EXACTEMENT le haut de
    page ; les autres poses suivent leur rendement simulé et le TTC d'un panneau posé."""

    BLOC = {'version': comparaison_pose.VERSION, 'empreinte': 'e',
            'retenu': {'panneaux': 17, 'inclinaison_deg': 15.0}, 'ttc_par_panneau': 4950.0,
            'rendements': [{'inclinaison_deg': 15.0, 'kwh_kwc_an': 1700.0},
                           {'inclinaison_deg': 20.0, 'kwh_kwc_an': 1720.0}],
            'scenarios': [{'panneaux': 16, 'inclinaison_deg': 15.0}, {'panneaux': 15, 'inclinaison_deg': 20.0}]}
    DATA = {'avec_ok': True, 'recommended': 'Avec batterie', 'prod_kwh_avec': 18640.0, 'eco_a_ann': 13420.0,
            'total_avec': 141300.0, 'roi_a': 6.2, 'puissance_kwc': 10.71}

    def _servi(self, bloc=None, data=None, empreinte='e'):
        devis = SimpleNamespace(pk=1, etude_params={comparaison_pose.CLE: bloc or self.BLOC})
        with mock.patch.object(comparaison_pose, 'empreinte', return_value=empreinte):
            return payload_comparaison_pose.comparaison_pose_publique(devis, self.DATA if data is None else data)

    def test_ligne_retenue_egale_au_haut_de_page(self):
        servi = self._servi()
        retenu = servi['lignes'][0]
        self.assertTrue(retenu['retenu'])
        chiffres = ('production_kwh_an', 'economie_an', 'prix_ttc', 'retour_annees')
        self.assertEqual(tuple(retenu[c] for c in chiffres), (18640, 13420, 141300, 6.2))
        self.assertEqual(servi['option'], 'avec')

    def test_autres_poses_mises_a_l_echelle(self):
        seize, quinze = self._servi()['lignes'][1:]
        self.assertEqual(seize['prix_ttc'], 141300 - 4950)
        self.assertEqual(seize['production_kwh_an'], round(18640 * 16 / 17))
        self.assertEqual(quinze['production_kwh_an'], round(18640 * 15 * 1720 / (17 * 1700)))
        self.assertGreater(quinze['retour_annees'], 6.2)
        self.assertTrue(self._servi()['retenu_meilleur'])

    def test_empreinte_perimee_ou_chiffres_absents_rien(self):
        self.assertIsNone(self._servi(empreinte='autre'))
        self.assertIsNone(self._servi(data={'avec_ok': True, 'prod_kwh_avec': 0}))
        self.assertIsNone(self._servi(data={}))

    def test_calculer_refuse_sans_scenario_et_range_les_rendements_injectes(self):
        devis = SimpleNamespace(pk=1)
        with mock.patch.multiple(comparaison_pose, nombre_de_panneaux=mock.Mock(return_value=16),
                                 inclinaison_du_devis=mock.Mock(return_value=15.0),
                                 ttc_par_panneau=mock.Mock(return_value=4950.0), empreinte=mock.Mock(return_value='e')):
            self.assertIsInstance(comparaison_pose.calculer(devis, [(16, 15)]), str)
            self.assertIsInstance(comparaison_pose.calculer(devis, [(15, 20)], rendements={15.0: 1700.0}), str)
            bloc = comparaison_pose.calculer(devis, [(17, 15), (15, 20)], rendements={15.0: 1700.04, 20.0: 1720.0})
        self.assertEqual(bloc['retenu'], {'panneaux': 16, 'inclinaison_deg': 15.0})
        self.assertEqual(bloc['scenarios'], [{'panneaux': 17, 'inclinaison_deg': 15.0},
                                             {'panneaux': 15, 'inclinaison_deg': 20.0}])
        self.assertEqual(bloc['rendements'][0], {'inclinaison_deg': 15.0, 'kwh_kwc_an': 1700.0})


# ── Lot 69 (ecretage-liste) — commande ``lister_devis_ecretage_bouge`` : lecture seule, double contrôle.

class ListeDevisEcretageBougeTests(_PayloadBase):
    """La liste dit quel devis envoyé a vu son bloc recalculé après l'envoi (calepinage modifié depuis) et
    lequel est intact ; un accepté est listé à part ; aucune écriture, aucune tâche en file, aucun nom."""

    ENVOI = '2026-12-10T10:00:00+00:00'

    def _engage(self, company, client_obj, suffixe, *, statut='envoye', calcule_le):
        from django.utils.dateparse import parse_datetime
        bloc = {'version': 2, 'empreinte': 'E-%s' % suffixe, 'calcule_le': calcule_le, 'options': {'sans': {
            'au_champ': {'pct': 2.4, 'kwh_an': 410.0}, 'onduleur': {'kw': 5.0},
            'superieur': {'designation': 'Onduleur 6kW', 'kw': 6.0, 'surcout_ttc': 3000.0}}}}
        devis = Devis.objects.create(company=company, client=client_obj, reference='DEV-ECL-%s' % suffixe,
                                     statut=statut, taux_tva=Decimal('20'), mode_installation='residentiel',
                                     etude_params={ecretage_onduleur.CLE: bloc})
        Devis.objects.filter(pk=devis.pk).update(date_envoi=parse_datetime(self.ENVOI))
        return devis

    def test_modifie_apres_envoi_et_intact_sans_ecriture(self):
        import io

        from django.core.management import call_command
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from django.utils.dateparse import parse_datetime

        company = self._company('ecl-liste')
        client_obj = Client.objects.create(company=company, nom='Nom Confidentiel')
        intact = self._engage(company, client_obj, 'INTACT', calcule_le='2026-12-09T09:00:00+00:00')
        bouge = self._engage(company, client_obj, 'BOUGE', calcule_le='2026-12-15T08:00:00+00:00')
        signe = self._engage(company, client_obj, 'SIGNE', statut='accepte', calcule_le='2026-12-15T08:00:00+00:00')
        refuse = self._engage(company, client_obj, 'REFUSE', statut='refuse', calcule_le='2026-12-15T08:00:00+00:00')
        modifie = {intact.pk: '2026-12-08T10:00:00+00:00', bouge.pk: '2026-12-15T07:00:00+00:00',
                   signe.pk: '2026-12-15T07:00:00+00:00', refuse.pk: '2026-12-15T07:00:00+00:00'}

        def conception(devis_id, _company):
            return {'calepinage': SimpleNamespace(pk=100 + devis_id, updated_at=parse_datetime(modifie[devis_id])),
                    'variante': None}

        sortie = io.StringIO()
        with mock.patch('apps.calepinage.selectors.conception_du_devis', side_effect=conception), \
                mock.patch('apps.ventes.tasks.task_calculer_ecretage_onduleur.apply_async') as en_file, \
                CaptureQueriesContext(connection) as requetes, \
                self.captureOnCommitCallbacks(execute=True) as rappels:
            call_command('lister_devis_ecretage_bouge', '--company-id', str(company.pk), stdout=sortie)

        ecritures = [q['sql'] for q in requetes.captured_queries
                     if q['sql'].split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')]
        self.assertEqual(ecritures, [])
        self.assertEqual(rappels, [])  # rien de mis en file après commit (une TestCase ne les jouerait pas)
        en_file.assert_not_called()
        texte = sortie.getvalue()
        self.assertNotIn('Nom Confidentiel', texte)
        lignes = texte.strip().splitlines()
        import csv
        rangees = {r['reference']: r for r in csv.DictReader(lignes[:-1])}
        # signé puis refusé à part, en fin
        self.assertEqual(list(rangees), ['DEV-ECL-INTACT', 'DEV-ECL-BOUGE', 'DEV-ECL-SIGNE', 'DEV-ECL-REFUSE'])
        self.assertEqual(rangees['DEV-ECL-REFUSE']['portee'], 'refusé ou expiré, à part')
        self.assertEqual((rangees['DEV-ECL-INTACT']['recalcule_apres_envoi'],
                          rangees['DEV-ECL-INTACT']['calepinage_modifie_apres_envoi']), ('non', 'non'))
        self.assertTrue(rangees['DEV-ECL-INTACT']['etat_a_l_envoi'].startswith('bloc calculé avant'))
        self.assertEqual((rangees['DEV-ECL-BOUGE']['recalcule_apres_envoi'],
                          rangees['DEV-ECL-BOUGE']['calepinage_modifie_apres_envoi']), ('oui', 'oui'))
        self.assertTrue(rangees['DEV-ECL-BOUGE']['etat_a_l_envoi'].startswith("état à l'envoi inconnu"))
        self.assertIn('sans : 2.4 % (410.0 kWh/an), montré', rangees['DEV-ECL-BOUGE']['chiffres_aujourdhui'])
        self.assertEqual(rangees['DEV-ECL-SIGNE']['portee'], 'signé, hors de portée')
        self.assertEqual(lignes[-1], (
            "total : 2 devis envoyé(s) listé(s), dont 1 calepinage modifié après l'envoi, 1 bloc recalculé "
            "après l'envoi, 1 état à l'envoi inconnu ; 1 devis signé(s) ou accepté(s) listé(s) à part, "
            "hors de portée ; 1 devis refusé(s) ou expiré(s) listé(s) à part"))

    def test_vraie_lecture_du_calepinage_sans_ecriture(self):
        """``conception_du_devis`` NON simulé : les vraies requêtes du calepinage (devis sans calepinage
        lié) passent sous la même garde ; aucune écriture, aucun rappel après commit."""
        import csv
        import io

        from django.core.management import call_command
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        company = self._company('ecl-reel')
        client_obj = Client.objects.create(company=company, nom='Nom Confidentiel')
        self._engage(company, client_obj, 'SEUL', calcule_le='2026-12-15T08:00:00+00:00')
        sortie = io.StringIO()
        with CaptureQueriesContext(connection) as requetes, \
                self.captureOnCommitCallbacks(execute=True) as rappels:
            call_command('lister_devis_ecretage_bouge', '--company-id', str(company.pk), stdout=sortie)
        ecritures = [q['sql'] for q in requetes.captured_queries
                     if q['sql'].split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')]
        self.assertEqual((ecritures, rappels), ([], []))
        lignes = sortie.getvalue().strip().splitlines()
        (rangee,) = list(csv.DictReader(lignes[:-1]))
        self.assertEqual((rangee['reference'], rangee['portee'], rangee['calepinage']),
                         ('DEV-ECL-SEUL', 'à vérifier', ''))
        self.assertEqual(rangee['motif'], "aucune conception liée aujourd'hui")
        self.assertEqual(rangee['calepinage_modifie_apres_envoi'], '')
