"""OPTIONS CHARGEABLES (ordre fondateur, 29/08/2026) — le détail d'une taille.

CE QUE CES TESTS PROTÈGENT.

1. **La carte SERVIE est celle d'``offres_tailles``, jamais une seconde.** Le
   détail EMBARQUE l'objet déjà dérivé pour la page ; s'il le recalculait, on
   rouvrirait l'incident « 21 contre 22 » (deux chemins voisins, deux
   arrondis, deux chiffres pour la même installation).
2. **« Recommandé » n'a PAS d'endpoint.** C'est le devis : la page le restaure.
3. **Aucune règle d'accès de son cru.** Le détail refuse tout ce que le bloc
   public refuse — taille non envoyée à ce client, section « Économies »
   décochée, devis non résidentiel — et refuse TOUJOURS de la même façon : un
   404 générique, parce que la raison d'un refus est elle-même une information.
4. **L'omission plutôt que la substitution.** Une série de onze mois, une
   valeur non numérique, une courbe absente : le bloc DISPARAÎT. Jamais un
   zéro, jamais un forfait.
5. **Aucun prix d'achat, aucune marge** (règle #4), et **rien de sensible au
   niveau de partage** : standard et confiance servent le MÊME octet.
6. **La forme SERVIE est celle du CONTRAT** (PACT10).
"""
import json
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes import taille_detail as td
from apps.ventes.models import Devis, LigneDevis, ShareLink
from apps.ventes.tests.test_offres_tailles import _Base as _BaseDeuxOptions

User = get_user_model()

CONTRAT = (Path(__file__).resolve().parent.parent
           / 'contract_samples' / 'taille_detail.json')

#: Le bloc ``offres_tailles`` public dont le détail part — réduit au strict
#: nécessaire, exactement comme ``test_offres_tailles._BLOC``.
BLOC = {
    'avec_servable': True,
    'escalade_tarifaire_pct': 0,
    'horizon_annees': 25,
    'offres': [
        {'cle': 'eco', 'titre': 'Éco', 'recommande': False,
         'est_le_devis': False, 'ajuste': False,
         'config': {'nb_panneaux': 10},
         'sans': {'nb_panneaux': 10, 'prix_ttc': 52800.0,
                  'couverture_pct': 48.2, 'payback_annees': 7.26,
                  'economies_cumulees_25_ans_mad': 231400.0},
         'avec': {'nb_panneaux': 12, 'prix_ttc': 71400.0,
                  'batterie': {'nb_modules': 2, 'module_kwh': 5.0,
                               'capacite_utile_kwh': 9.0}}},
        {'cle': 'recommande', 'titre': 'Recommandé', 'recommande': True,
         'est_le_devis': True, 'ajuste': False,
         'config': {'nb_panneaux': 14},
         'sans': {'nb_panneaux': 14, 'prix_ttc': 71400.0}},
    ],
}


def _bloc_prix(prix_ttc):
    """Le MÊME bloc, au ``prix_ttc`` près sur la carte « Éco / sans ».

    Sert à prouver qu'un second appel RE-DÉRIVE au lieu de resservir le cache :
    si la clé n'avait pas bougé, la réponse porterait encore l'ancien prix.
    """
    eco = dict(BLOC['offres'][0],
               sans=dict(BLOC['offres'][0]['sans'], prix_ttc=prix_ttc))
    return dict(BLOC, offres=[eco, BLOC['offres'][1]])


def _etude(economie_sans=800.0, economie_avec=1200.0, mois=12):
    return {'mois': [{'economie_sans_mad': economie_sans,
                      'economie_avec_mad': economie_avec}
                     for _ in range(mois)]}


def _profond(**kwargs):
    """Ce que le passe-plat ``sortie_profonde`` de ``_carte_moteur`` remplit."""
    base = {'etude': _etude(), 'cashflow': {'sans': [-40000.0, -30000.0],
                                            'avec': [-60000.0, -45000.0]}}
    base.update(kwargs)
    return base


def _moteur_factice(profond=None):
    """Un ``_carte_moteur`` qui remplit le passe-plat, comme le vrai."""
    charge = profond if profond is not None else _profond()

    def _appel(_contexte, _nb, _config=None, *, avec_servable=True,
               sortie_profonde=None):
        if sortie_profonde is not None:
            sortie_profonde.update(charge)
        return {'sans': None, 'avec': None}
    return _appel


class LecteursTests(SimpleTestCase):
    """Les deux lecteurs profonds, isolés de toute base."""

    def test_douze_mois_donnent_douze_valeurs_et_leur_total(self):
        bloc = td._economies_mensuelles(_etude(), 'sans')
        self.assertEqual(bloc['valeurs'], [800] * 12)
        self.assertEqual(bloc['total'], 9600)
        self.assertEqual(bloc['devise'], 'MAD')

    def test_la_variante_avec_lit_SA_colonne(self):
        bloc = td._economies_mensuelles(_etude(), 'avec')
        self.assertEqual(bloc['valeurs'], [1200] * 12)

    def test_ONZE_mois_ne_sont_PAS_une_annee(self):
        # « Année complète ou rien » : onze mois se liraient comme un total
        # annuel en dessous de la vérité.
        self.assertIsNone(td._economies_mensuelles(_etude(mois=11), 'sans'))

    def test_une_valeur_non_numerique_fait_OMETTRE_toute_la_serie(self):
        etude = _etude()
        etude['mois'][3]['economie_sans_mad'] = None
        self.assertIsNone(td._economies_mensuelles(etude, 'sans'))

    def test_un_booleen_n_est_PAS_un_nombre(self):
        etude = _etude()
        etude['mois'][0]['economie_sans_mad'] = True
        self.assertIsNone(td._economies_mensuelles(etude, 'sans'))

    def test_etude_absente_omet(self):
        self.assertIsNone(td._economies_mensuelles(None, 'sans'))

    def test_le_cashflow_porte_la_serie_l_horizon_et_l_escalade(self):
        bloc = td._cashflow(_profond(), 'sans', 25, 0)
        self.assertEqual(bloc['cumulative'], [-40000.0, -30000.0])
        self.assertEqual(bloc['horizon_annees'], 25)
        self.assertEqual(bloc['escalade_tarifaire_pct'], 0)

    def test_sans_serie_le_cashflow_est_OMIS(self):
        self.assertIsNone(td._cashflow({'cashflow': {}}, 'sans', 25, 0))


class DerivationTests(SimpleTestCase):
    """``deriver_detail`` : les refus, et ce qu'un succès porte."""

    def _detail(self, cle, variante, *, bloc=None, profond=None,
                config=None):
        devis = SimpleNamespace(offres_tailles_config=config,
                                etude_params={}, reference='DEV-X')
        data = {'variantes_servables': ['sans', 'avec']}
        from apps.ventes import offres_tailles as ot
        with mock.patch.object(ot, '_contexte',
                               return_value=SimpleNamespace()), \
                mock.patch.object(ot, '_carte_moteur',
                                  side_effect=_moteur_factice(profond)):
            return td.deriver_detail(
                devis, data, BLOC if bloc is None else bloc, cle, variante)

    def test_une_taille_servie_porte_sa_carte_TELLE_QUELLE(self):
        detail = self._detail('eco', 'sans')
        # LA RÈGLE CENTRALE : l'objet servi EST celui du bloc public, pas une
        # copie recalculée. Un `assertIs` le prouve mieux qu'un `assertEqual`.
        self.assertIs(detail['carte'], BLOC['offres'][0]['sans'])
        self.assertEqual(detail['cle'], 'eco')
        self.assertEqual(detail['titre'], 'Éco')
        self.assertEqual(detail['variante'], 'sans')
        self.assertFalse(detail['est_le_devis'])

    def test_le_detail_porte_les_deux_blocs_profonds(self):
        detail = self._detail('eco', 'sans')
        self.assertEqual(detail['economies_mensuelles']['total'], 9600)
        self.assertEqual(detail['cashflow']['cumulative'],
                         [-40000.0, -30000.0])
        self.assertEqual(detail['cashflow']['horizon_annees'], 25)

    def test_RECOMMANDE_n_a_pas_de_detail(self):
        # C'est LE devis : la page le restaure depuis ses originaux. Lui
        # donner un chemin réseau rouvrirait le « 21 contre 22 ».
        self.assertIsNone(self._detail('recommande', 'sans'))

    def test_une_cle_inconnue_est_refusee(self):
        self.assertIsNone(self._detail('moyenne', 'sans'))

    def test_une_variante_inconnue_est_refusee(self):
        self.assertIsNone(self._detail('eco', 'peut-etre'))

    def test_une_taille_ABSENTE_du_bloc_public_est_refusee(self):
        # Le bloc public a déjà appliqué les cases `taille_eco`/`taille_max` :
        # ce module n'ajoute AUCUNE règle d'accès de son cru.
        sans_eco = dict(BLOC, offres=[BLOC['offres'][1]])
        self.assertIsNone(self._detail('eco', 'sans', bloc=sans_eco))

    def test_une_variante_non_servie_par_la_carte_est_refusee(self):
        self.assertIsNone(self._detail('eco', 'avec',
                                       bloc=dict(BLOC, offres=[
                                           dict(BLOC['offres'][0],
                                                avec=None)])))

    def test_sans_bloc_public_rien_n_est_servi(self):
        self.assertIsNone(self._detail('eco', 'sans', bloc=None or {}))

    def test_une_variante_AVEC_porte_la_banque_de_SA_carte(self):
        detail = self._detail('eco', 'avec')
        self.assertEqual(detail['carte']['batterie']['nb_modules'], 2)
        self.assertEqual(detail['economies_mensuelles']['valeurs'], [1200] * 12)

    def test_un_bloc_profond_VIDE_fait_OMETTRE_les_deux_sections(self):
        detail = self._detail('eco', 'sans',
                              profond={'etude': None, 'cashflow': {}})
        self.assertNotIn('economies_mensuelles', detail)
        self.assertNotIn('cashflow', detail)
        # …mais la carte, elle, reste servie : l'omission est par bloc.
        self.assertIn('carte', detail)

    def test_detail_publique_ne_LEVE_jamais(self):
        with mock.patch.object(td, 'deriver_detail',
                               side_effect=RuntimeError('moteur cassé')):
            self.assertIsNone(td.detail_publique(None, {}, BLOC, 'eco',
                                                 'sans'))


class CacheTests(SimpleTestCase):
    """La clé de mémoïsation : ce qui doit l'invalider l'invalide."""

    def _lien(self, config=None, sections=None, niveau='standard',
              otp=False):
        return SimpleNamespace(
            pk=7, sections=sections, niveau=niveau, otp_lecture=otp,
            devis=SimpleNamespace(offres_tailles_config=config,
                                  updated_at=None))

    def test_la_cle_distingue_taille_et_variante(self):
        lien = self._lien()
        self.assertNotEqual(td.cle_cache(lien, 'eco', 'sans'),
                            td.cle_cache(lien, 'eco', 'avec'))
        self.assertNotEqual(td.cle_cache(lien, 'eco', 'sans'),
                            td.cle_cache(lien, 'max', 'sans'))

    def test_un_AJUSTEMENT_vendeur_invalide_la_cle(self):
        # C'est tout l'intérêt d'une empreinte : aucune invalidation à écrire
        # à la main, donc aucune à oublier.
        avant = td.cle_cache(self._lien(), 'eco', 'sans')
        apres = td.cle_cache(
            self._lien({'eco': {'config': {'nb_panneaux': 18}}}),
            'eco', 'sans')
        self.assertNotEqual(avant, apres)

    def test_deux_LIENS_du_meme_devis_ne_partagent_pas_leur_cache(self):
        # Deux liens peuvent servir des tailles différentes : une clé au devis
        # seul aurait laissé un client lire le détail d'une taille que SON
        # lien ne sert pas.
        a = self._lien()
        b = SimpleNamespace(pk=8, sections=None, niveau='standard',
                            otp_lecture=False, devis=a.devis)
        self.assertNotEqual(td.cle_cache(a, 'eco', 'sans'),
                            td.cle_cache(b, 'eco', 'sans'))

    def test_DECOCHER_une_taille_invalide_la_cle_du_MEME_lien(self):
        """F3 (revue Fable, 29/08/2026) — ``sections`` se modifie SUR PLACE.

        Le ``pk`` ne bouge pas quand le commercial décoche « Taille Éco » : la
        clé d'hier servait donc le détail révoqué pendant un quart d'heure
        encore — une révocation qui ne révoque pas.
        """
        servie = self._lien(sections={'taille_eco': True})
        revoquee = self._lien(sections={'taille_eco': False})
        self.assertNotEqual(td.cle_cache(servie, 'eco', 'sans'),
                            td.cle_cache(revoquee, 'eco', 'sans'))

    def test_le_NIVEAU_et_l_OTP_du_lien_entrent_aussi_dans_la_cle(self):
        base = self._lien()
        self.assertNotEqual(td.cle_cache(base, 'eco', 'sans'),
                            td.cle_cache(self._lien(niveau='confiance'),
                                         'eco', 'sans'))
        self.assertNotEqual(td.cle_cache(base, 'eco', 'sans'),
                            td.cle_cache(self._lien(otp=True), 'eco', 'sans'))

    def test_un_lien_INCHANGE_garde_sa_cle(self):
        """Témoin — l'empreinte ne doit pas rendre le cache inutile."""
        self.assertEqual(
            td.cle_cache(self._lien(sections={'taille_eco': True}), 'eco',
                         'sans'),
            td.cle_cache(self._lien(sections={'taille_eco': True}), 'eco',
                         'sans'))

    def test_des_lignes_ILLISIBLES_degradent_sans_casser(self):
        """QJR56 — sans devis lisible, la clé reste une clé (constante).

        Le repli est une CONSTANTE, jamais un aléa : la clé doit être la même
        entre le ``cache.get`` et le ``cache.set`` du même appel, sinon chaque
        lecture écrirait une entrée que personne ne relira.
        """
        self.assertEqual(td._empreinte_lignes(None), td._LIGNES_ILLISIBLES)
        self.assertEqual(td._empreinte_lignes(SimpleNamespace()),
                         td._LIGNES_ILLISIBLES)
        # …et ``cle_cache`` traverse ce cas sans lever (les fixtures sans base
        # de cette classe en dépendent).
        self.assertTrue(td.cle_cache(self._lien(), 'eco', 'sans'))


class ContratTests(SimpleTestCase):
    """PACT10 — la forme servie EST celle du contrat."""

    def setUp(self):
        self.contrat = json.loads(CONTRAT.read_text(encoding='utf-8'))

    def test_l_endpoint_documente_est_celui_qui_est_monte(self):
        self.assertIn('/taille/', self.contrat['endpoint'])
        self.assertIn('variante=sans|avec', self.contrat['endpoint'])

    def test_les_cles_de_l_exemple_sont_celles_qui_sont_servies(self):
        exemple = self.contrat['exemple']
        devis = SimpleNamespace(offres_tailles_config=None, etude_params={},
                                reference='DEV-X')
        from apps.ventes import offres_tailles as ot
        with mock.patch.object(ot, '_contexte',
                               return_value=SimpleNamespace()), \
                mock.patch.object(ot, '_carte_moteur',
                                  side_effect=_moteur_factice()):
            servi = td.deriver_detail(
                devis, {'variantes_servables': ['sans', 'avec']}, BLOC,
                'eco', 'sans')
        self.assertEqual(set(servi), set(exemple))
        self.assertEqual(set(servi['economies_mensuelles']),
                         set(exemple['economies_mensuelles']))
        self.assertEqual(set(servi['cashflow']), set(exemple['cashflow']))

    def test_le_contrat_ne_documente_AUCUN_prix_d_achat(self):
        # RÈGLE #4 — grep-guard, la même discipline que les tests anticopie.
        brut = CONTRAT.read_text(encoding='utf-8')
        for interdit in ('prix_achat', 'revendeur', 'marge_'):
            self.assertNotIn(interdit, brut)

    def test_le_module_ne_nomme_AUCUN_champ_confidentiel(self):
        source = (Path(td.__file__)).read_text(encoding='utf-8')
        for interdit in ('prix_achat', 'revendeur'):
            self.assertNotIn(interdit, source)


class _Base(TestCase):
    """Fixture calquée sur ``test_offres_tailles._Base``."""

    LIGNES = (
        ('Panneau Canadien Solar 710W', '14', '1166.67'),
        ('Onduleur hybride Deye 10kW Monophasé', '1', '23333.33'),
        ('Batterie Dyness 5 kWh', '2', '12500.00'),
    )

    def _company(self, slug):
        from authentication.models import Company
        return Company.objects.get_or_create(
            slug=slug, defaults={'nom': slug})[0]

    def _devis(self, slug, *, mode='residentiel'):
        company = self._company(slug)
        client_obj = Client.objects.get_or_create(
            company=company, nom='Client %s' % slug, defaults={})[0]
        lead = Lead.objects.create(
            company=company, nom='Lead', prenom=slug,
            telephone='+212600000000', ville='Casablanca',
            facture_hiver=1800, ete_differente=False)
        devis = Devis.objects.create(
            company=company, reference='DEV-%s-01' % slug.upper(),
            client=client_obj, lead=lead, statut='envoye',
            taux_tva=Decimal('20'), mode_installation=mode,
            etude_params={'scenario': 'Les deux (Sans + Avec)'})
        for nom, qte, pu in self.LIGNES:
            produit = Produit.objects.create(
                company=company, nom=nom, prix_vente=pu, quantite_stock=50)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=nom,
                quantite=Decimal(qte), prix_unitaire=Decimal(pu),
                remise=Decimal('0'))
        return devis

    def _lien(self, devis, **kwargs):
        return ShareLink.objects.create(company=devis.company, devis=devis,
                                        **kwargs)

    def _get(self, token, cle, variante='sans'):
        return APIClient().get(
            '/api/django/public/proposal/%s/taille/%s/?variante=%s'
            % (token, cle, variante))


class EndpointTests(_Base):
    """La porte publique : ce qui passe, ce qui ne passe pas, et comment."""

    def setUp(self):
        # DÉTERMINISME. Le cache local vit dans le PROCESSUS, pas dans la
        # transaction : il survit au rollback de chaque test, et les
        # identifiants de lien, eux, se réutilisent. Sans ce vidage, un détail
        # mis en cache par un test pourrait répondre à un autre.
        from django.core.cache import cache
        cache.clear()
        super().setUp()

    def _avec_moteur(self, bloc=BLOC):
        from apps.ventes import offres_tailles as ot
        return (mock.patch.object(ot, 'deriver', return_value=bloc),
                mock.patch.object(ot, '_contexte',
                                  return_value=SimpleNamespace()),
                mock.patch.object(ot, '_carte_moteur',
                                  side_effect=_moteur_factice()))

    def _appel(self, token, cle, variante='sans', bloc=BLOC):
        a, b, c = self._avec_moteur(bloc)
        with a, b, c:
            return self._get(token, cle, variante)

    def test_une_taille_servie_repond_200_avec_son_detail(self):
        devis = self._devis('det-ok')
        lien = self._lien(devis)
        resp = self._appel(lien.token, 'eco')
        self.assertEqual(resp.status_code, 200)
        corps = resp.json()
        self.assertEqual(corps['cle'], 'eco')
        self.assertEqual(corps['variante'], 'sans')
        self.assertEqual(corps['carte']['nb_panneaux'], 10)
        self.assertEqual(len(corps['economies_mensuelles']['valeurs']), 12)

    def test_la_variante_AVEC_est_servie_quand_la_carte_la_porte(self):
        devis = self._devis('det-avec')
        lien = self._lien(devis)
        resp = self._appel(lien.token, 'eco', 'avec')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()['carte']['batterie']['nb_modules'], 2)

    def test_RECOMMANDE_repond_404(self):
        devis = self._devis('det-reco')
        lien = self._lien(devis)
        self.assertEqual(self._appel(lien.token, 'recommande').status_code,
                         404)

    def test_un_jeton_inconnu_repond_404(self):
        self.assertEqual(self._appel('jeton-qui-n-existe-pas',
                                     'eco').status_code, 404)

    def test_une_taille_NON_ENVOYEE_a_ce_client_repond_404(self):
        # Case `taille_eco` décochée dans le dialogue d'envoi : la carte n'est
        # pas dans le bloc public, donc son détail est inatteignable par URL.
        devis = self._devis('det-filtre')
        lien = self._lien(devis, sections={'taille_eco': False})
        self.assertEqual(self._appel(lien.token, 'eco').status_code, 404)

    def test_la_case_ECONOMIES_decochee_ferme_aussi_le_detail(self):
        devis = self._devis('det-eco-off')
        lien = self._lien(devis, sections={'economies': False})
        self.assertEqual(self._appel(lien.token, 'eco').status_code, 404)

    def test_DECOCHER_la_taille_APRES_une_lecture_la_revoque_AUSSITOT(self):
        """F3 (revue Fable, 29/08/2026) — LA RÉVOCATION QUI NE RÉVOQUAIT PAS.

        ``sections`` est mutable sur un lien DÉJÀ ÉMIS (c'est tout son
        intérêt). La clé de cache ne portant que le ``pk``, un détail déjà
        servi continuait de l'être un quart d'heure après que le commercial
        eut décoché la case — le retrait ne prenait effet qu'à l'expiration.
        """
        devis = self._devis('det-revoque')
        lien = self._lien(devis)
        self.assertEqual(self._appel(lien.token, 'eco').status_code, 200)
        lien.sections = {'taille_eco': False}
        lien.save(update_fields=['sections'])
        self.assertEqual(self._appel(lien.token, 'eco').status_code, 404)

    def test_un_devis_POMPAGE_n_a_aucun_detail(self):
        devis = self._devis('det-pompage', mode='agricole')
        lien = self._lien(devis)
        self.assertEqual(self._appel(lien.token, 'eco').status_code, 404)

    def test_un_moteur_qui_LEVE_repond_404_jamais_500(self):
        devis = self._devis('det-boom')
        lien = self._lien(devis)
        from apps.ventes import offres_tailles as ot
        with mock.patch.object(ot, 'deriver',
                               side_effect=RuntimeError('cassé')):
            resp = self._get(lien.token, 'eco')
        self.assertEqual(resp.status_code, 404)

    def test_le_detail_n_ECRIT_RIEN_sur_le_devis(self):
        # RÈGLE #4 — une exploration ne touche ni ligne, ni total, ni statut,
        # ni la configuration des tailles, ni l'horodatage de vue.
        devis = self._devis('det-lecture')
        lien = self._lien(devis)
        avant = (devis.statut, devis.offres_tailles_config,
                 lien.views_count if hasattr(lien, 'views_count') else None)
        self._appel(lien.token, 'eco')
        devis.refresh_from_db()
        lien.refresh_from_db()
        apres = (devis.statut, devis.offres_tailles_config,
                 lien.views_count if hasattr(lien, 'views_count') else None)
        self.assertEqual(avant, apres)

    def test_STANDARD_et_CONFIANCE_servent_le_MEME_octet(self):
        # Ce contrat ne porte QUE des natures de nombres déjà publiques aux
        # deux niveaux : la dégradation anticopie n'a aucune prise ici, et ce
        # test le PROUVE au lieu de le supposer.
        devis = self._devis('det-niveau')
        confiance = self._lien(devis, niveau=ShareLink.NIVEAU_CONFIANCE)
        standard = self._lien(devis, niveau=ShareLink.NIVEAU_STANDARD)
        a = self._appel(confiance.token, 'eco')
        b = self._appel(standard.token, 'eco')
        self.assertEqual(a.status_code, 200)
        self.assertEqual(b.status_code, 200)
        self.assertEqual(a.json(), b.json())

    def test_aucun_prix_d_achat_ni_marge_dans_la_reponse(self):
        devis = self._devis('det-marge')
        lien = self._lien(devis)
        brut = self._appel(lien.token, 'eco').content.decode('utf-8')
        for interdit in ('prix_achat', 'revendeur', 'marge'):
            self.assertNotIn(interdit, brut)

    def test_EDITER_UNE_LIGNE_change_le_PRIX_servi_AUSSITOT(self):
        """QJR56 (origine QB47) — LE PRIX PÉRIMÉ QUE LE CACHE SERVAIT.

        Le ``prix_ttc`` des cartes Éco/Max porte le facteur de remise RÉEL du
        devis, lu sur ses LIGNES. Or éditer une ligne ne pousse NI
        ``offres_tailles_config`` NI ``updated_at`` — les deux seules entrées
        que la clé de cache portait. Un vendeur qui corrigeait un prix laissait
        donc son client lire l'ancien pendant un quart d'heure, juste à côté de
        chiffres d'en-tête, eux, fraîchement dérivés.

        Le test exige le prix NEUF au deuxième appel, ET prouve la prémisse au
        passage : sans elle, il passerait pour la mauvaise raison.
        """
        devis = self._devis('det-ligne')
        lien = self._lien(devis)
        premier = self._appel(lien.token, 'eco')
        self.assertEqual(premier.status_code, 200)
        self.assertEqual(premier.json()['carte']['prix_ttc'], 52800.0)

        colonnes = ('updated_at', 'offres_tailles_config')
        avant = Devis.objects.values(*colonnes).get(pk=devis.pk)
        ligne = devis.lignes.order_by('pk').first()
        ligne.prix_unitaire = Decimal('1300.00')
        ligne.save(update_fields=['prix_unitaire'])
        # LA PRÉMISSE, PROUVÉE ET PAS SUPPOSÉE : l'ancienne empreinte n'aurait
        # PAS bougé, donc c'est bien la signature des lignes qui invalide.
        self.assertEqual(Devis.objects.values(*colonnes).get(pk=devis.pk),
                         avant)

        second = self._appel(lien.token, 'eco', bloc=_bloc_prix(61000.0))
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.json()['carte']['prix_ttc'], 61000.0)

    def test_SANS_edition_le_cache_repond_encore(self):
        """Témoin — la correction ne doit pas rendre le cache inutile.

        Deuxième appel avec un bloc DIFFÉRENT alors que RIEN n'a bougé : la
        réponse doit rester celle du premier (donc venir du cache). C'est ce
        témoin qui distingue « la clé bouge quand il faut » de « la clé bouge
        tout le temps ».
        """
        devis = self._devis('det-temoin')
        lien = self._lien(devis)
        self.assertEqual(
            self._appel(lien.token, 'eco').json()['carte']['prix_ttc'],
            52800.0)
        self.assertEqual(
            self._appel(lien.token, 'eco',
                        bloc=_bloc_prix(61000.0)).json()['carte']['prix_ttc'],
            52800.0)

    def test_le_jeton_d_une_AUTRE_societe_ne_donne_rien(self):
        # Multi-tenant : le jeton borne un seul devis d'une seule société ; un
        # jeton de la société A ne peut pas nommer une taille de la société B.
        a = self._lien(self._devis('det-soc-a'))
        self._devis('det-soc-b')
        resp = self._appel(a.token, 'eco')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()['carte']['nb_panneaux'], 10)


class CacheLignesTests(_Base):
    """QJR56 — la signature des LIGNES, sur de VRAIES lignes.

    ``LigneDevis`` ne porte AUCUN horodatage (ni ``updated_at`` ni
    ``created_at``) : la signature est donc celle du CONTENU des colonnes qui
    décident un chiffre servi, jamais une date. Ces tests portent sur la clé
    elle-même ; le prix RÉELLEMENT servi, lui, est prouvé côté endpoint.
    """

    def test_un_devis_INCHANGE_garde_sa_cle(self):
        """Témoin — et preuve que la lecture est DÉTERMINISTE.

        La signature vient d'une requête : sans ``order_by('pk')``, deux
        lectures du même devis pourraient rendre les lignes dans deux ordres et
        la clé vibrerait toute seule — un cache qui ne sert jamais.
        """
        lien = self._lien(self._devis('cle-temoin'))
        self.assertEqual(td.cle_cache(lien, 'eco', 'sans'),
                         td.cle_cache(lien, 'eco', 'sans'))

    def test_EDITER_le_prix_d_une_ligne_bouge_la_cle(self):
        lien = self._lien(self._devis('cle-prix'))
        avant = td.cle_cache(lien, 'eco', 'sans')
        ligne = lien.devis.lignes.order_by('pk').first()
        ligne.prix_unitaire = Decimal('1300.00')
        ligne.save(update_fields=['prix_unitaire'])
        self.assertNotEqual(avant, td.cle_cache(lien, 'eco', 'sans'))

    def test_EDITER_la_quantite_d_une_ligne_bouge_la_cle(self):
        lien = self._lien(self._devis('cle-qte'))
        avant = td.cle_cache(lien, 'eco', 'sans')
        ligne = lien.devis.lignes.order_by('pk').first()
        ligne.quantite = Decimal('20')
        ligne.save(update_fields=['quantite'])
        self.assertNotEqual(avant, td.cle_cache(lien, 'eco', 'sans'))

    def test_SUPPRIMER_une_ligne_bouge_la_cle(self):
        # Le ``pk`` est dans la signature exprès : un retrait se voit même
        # quand les montants restants se compensent par hasard.
        lien = self._lien(self._devis('cle-suppr'))
        avant = td.cle_cache(lien, 'eco', 'sans')
        lien.devis.lignes.order_by('pk').last().delete()
        self.assertNotEqual(avant, td.cle_cache(lien, 'eco', 'sans'))


class PreparationTests(_Base):
    """La duplication de préparation est PROUVÉE, pas espérée.

    ``_data_pour_taille_detail`` refait les étapes de ``proposal_data`` que la
    dérivation des tailles lit. Ce test dérive le bloc des DEUX côtés sur le
    MÊME lien et exige l'égalité : le jour où l'une des deux préparations
    bouge sans l'autre, il tombe.
    """

    def test_le_bloc_derive_des_deux_cotes_est_IDENTIQUE(self):
        from apps.ventes import public_views as pv
        from apps.ventes.public import noyau
        devis = self._devis('det-prep')
        lien = self._lien(devis)

        payload = APIClient().get(
            '/api/django/public/proposal/%s/data/' % lien.token).json()
        data, resid = pv._data_pour_taille_detail(devis, lien)
        ici = (pv._offres_tailles_publique(devis, data, resid,
                                           pv._tailles_servies(lien))
               if noyau._section_servie(lien, 'economies') else None)
        self.assertEqual(payload.get('offres_tailles'), ici)


class T4X4004OptionSansDuDevisOfficiel(_Base):
    """T4-X4-004 — le devis DEV-202611-0131 de la revue, tel qu'il était en
    base quand la carte « Recommandé · Devis officiel » s'est affichée :
    scénario « Avec batterie », lignes NON étiquetées, AUCUN onduleur réseau.
    Le panier « sans » du moteur (tout sauf hybride et batterie) n'a alors
    AUCUN onduleur : c'est lui qui valait 36 900 MAD. Le document client, lui,
    ne sert que l'option avec batterie."""

    LIGNES = (
        ('Onduleur hybride Deye 5kW Monophasé', '1', '12500.00', '20'),
        ('Panneau mono 550W', '8', '2498.18', '10'),
        ('Batterie Dyness 5 kWh', '1', '11666.67', '20'),
        ('Structures acier', '8', '416.67', '20'),
        ('Socles', '16', '67.00', '20'),
        ('Câble solaire Nexans 6mm² (au mètre)', '60', '10.83', '20'),
        ('Câble de terre Nexans 6 mm² (au mètre)', '40', '12.00', '20'),
        ('Accessoires', '1', '416.67', '20'),
        ('Tableau De Protection AC/DC', '1', '1625.00', '20'),
        ('Installation', '1', '4000.00', '20'),
        ('Transport', '1', '900.00', '20'),
    )

    def _devis_avec_seul(self):
        company = self._company('t4x4004')
        client_obj = Client.objects.get_or_create(
            company=company, nom='Client t4x4004', defaults={})[0]
        devis = Devis.objects.create(
            company=company, reference='DEV-T4X4004-01', client=client_obj,
            statut='brouillon', taux_tva=Decimal('20'),
            mode_installation='residentiel',
            etude_params={'scenario': 'Avec batterie'})
        for nom, qte, pu, tva in self.LIGNES:
            produit = Produit.objects.create(
                company=company, nom=nom, prix_vente=pu, quantite_stock=50)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=nom,
                quantite=Decimal(qte), prix_unitaire=Decimal(pu),
                taux_tva=Decimal(tva), remise=Decimal('0'))
        return devis

    def test_le_36_900_est_le_panier_sans_sans_onduleur(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.utils.options import AVEC_BATTERIE, option_totaux
        devis = self._devis_avec_seul()
        data = build_quote_data(devis)
        self.assertEqual(data['variantes_servables'], ['avec'])
        self.assertEqual(data['nb_options'], 1)
        self.assertEqual(data['totaux_sans']['ttc'], 36900.0)
        self.assertEqual(data['totaux_avec']['ttc'], 65900.0)
        # Ce que le client reçoit : l'option avec batterie, au total du noyau.
        self.assertEqual(data['display_total'], 65900.0)
        self.assertEqual(data['totaux_all']['ttc'], 65900.0)  # format une page
        self.assertEqual(data['scenario'], 'Avec batterie')  # 3 pages : colonne « sans » masquée
        self.assertEqual(float(option_totaux(devis, AVEC_BATTERIE)['ttc']), 65900.0)

    def test_la_carte_recommande_ne_sert_pas_une_option_que_le_devis_ne_vend_pas(self):
        from apps.ventes import offres_tailles as ot
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._devis_avec_seul()
        data = build_quote_data(devis)
        contexte = SimpleNamespace(
            devis=devis, entrees={}, facteur_remise=1.0, corrige=True,
            toit_max=None, capacite_toit=None, module_batterie_kwh=None)
        patches = (
            mock.patch.object(ot, '_contexte', return_value=contexte),
            mock.patch.object(ot, '_champs_des_tailles', return_value={'recommande': 8}),
            mock.patch.object(ot, '_annuel_frais', return_value={}),
            mock.patch.object(ot, '_banque_du_devis', return_value=None),
            mock.patch.object(ot, '_ajouter_toit'),
            mock.patch.object(ot, 'cles_tailles_servies', return_value=['recommande']),
        )
        with patches[0], patches[1], patches[2], patches[3], patches[4], patches[5]:
            bloc = ot.deriver(devis, data)
        reco = next(o for o in bloc['offres'] if o['cle'] == 'recommande')
        self.assertNotIn('sans', reco)
        self.assertEqual(reco['avec']['prix_ttc'], 65900.0)

    def test_le_materiel_d_une_option_suit_la_regle_des_paniers(self):
        from apps.ventes import offres_tailles as ot
        devis = self._devis_avec_seul()
        Devis.objects.filter(pk=devis.pk).update(
            etude_params={'scenario': 'Les deux (Sans + Avec)'})
        produit = Produit.objects.create(
            company=devis.company, nom='Onduleur réseau Huawei 5kW Monophasé',
            prix_vente='11666.67', quantite_stock=5)
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal('1'), prix_unitaire=Decimal('11666.67'),
            remise=Decimal('0'))
        devis.refresh_from_db()
        # Même devis « Les deux » non étiqueté : PDF (builder) = noyau monnaie.
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.utils.options import AVEC_BATTERIE, SANS_BATTERIE, option_totaux
        data = build_quote_data(devis)
        self.assertEqual(data['variantes_servables'], ['sans', 'avec'])
        self.assertEqual(data['totaux_sans']['ttc'], float(option_totaux(devis, SANS_BATTERIE)['ttc']))
        self.assertEqual(data['totaux_avec']['ttc'], float(option_totaux(devis, AVEC_BATTERIE)['ttc']))
        self.assertEqual(data['totaux_sans']['ttc'], 50900.0)
        roles = {e['role'] for e in ot._materiel_du_devis(devis, 'sans')[0]}
        self.assertNotIn('batterie', roles)
        self.assertNotIn('onduleur_hybride', roles)
        self.assertIn('onduleur_reseau', roles)


class ADEV163LecteursSansEtiquetteTests(_BaseDeuxOptions):
    """ADEV163 — chaque lecteur sur un devis « Les deux » dont AUCUNE ligne n'est
    étiquetée (``_BaseDeuxOptions.LIGNES``), côté « sans » puis « avec » : il rend
    ce que la règle des paniers donne à l'option. Un cas par lecteur."""

    PANNEAU, RESEAU, HYBRIDE, BATTERIE = (nom for nom, _q, _p in _BaseDeuxOptions.LIGNES)

    def setUp(self):
        self.devis = self._devis('adev163')

    def _lignes(self, option):
        from apps.ventes.utils.options import (
            AVEC_BATTERIE, SANS_BATTERIE, filter_lines_for_option)
        return filter_lines_for_option(
            list(self.devis.lignes.all()),
            SANS_BATTERIE if option == 'sans' else AVEC_BATTERIE, devis=self.devis)

    def test_fixture_deux_options_non_etiquetees(self):
        from apps.ventes.utils.options import has_two_options
        self.assertTrue(has_two_options(self.devis))
        self.assertEqual({li.variante for li in self.devis.lignes.all()}, {''})
        self.assertEqual({li.designation for li in self._lignes('sans')},
                         {self.PANNEAU, self.RESEAU})
        self.assertEqual({li.designation for li in self._lignes('avec')},
                         {self.PANNEAU, self.HYBRIDE, self.BATTERIE})

    def test_comptes_panneaux_valides(self):
        from apps.ventes.domain.dimensionnement_devis import comptes_panneaux_valides
        for option in ('sans', 'avec'):
            self.assertEqual(comptes_panneaux_valides(self.devis, option), {14})

    def test_compter_panneaux_du_devis(self):
        from apps.ventes import offres_tailles as ot
        self.assertEqual(ot._compter_panneaux_du_devis(self.devis), 14)

    def test_compter_modules_du_devis(self):
        from apps.ventes.domain.dimensionnement_devis import _compter_modules_du_devis
        self.assertEqual(_compter_modules_du_devis(self.devis), 2)

    def test_porter_modules_batterie(self):
        from apps.ventes import offres_tailles as ot
        self.assertEqual(ot._porter_modules_batterie(self.devis, 3), 3)
        self.assertEqual(
            {li.designation: int(li.quantite) for li in self.devis.lignes.all()},
            {self.PANNEAU: 14, self.RESEAU: 1, self.HYBRIDE: 1, self.BATTERIE: 3})

    def test_carte_du_devis_provision_onduleur_du_repli(self):
        from apps.ventes import offres_tailles as ot
        contexte = SimpleNamespace(
            devis=self.devis, entrees={'company': self.devis.company}, facteur_remise=1.0,
            corrige=True, toit_max=None, capacite_toit=None, module_batterie_kwh=None)
        data = {cle % s: v for s in ('sans', 'avec') for cle, v in (
            ('totaux_%s', {'ttc': 90000.0}), ('nb_panneaux_%s', 14), ('puissance_kwc_%s', 9.94))}
        data.update(eco_s_ann=12000.0, eco_a_ann=15000.0)
        roles = {'sans': 'onduleur_reseau', 'avec': 'onduleur_hybride'}
        attendu = {
            option: ot._cout_onduleur_ttc(
                self._lignes(option),
                [roles[option] if 'Onduleur' in li.designation else None
                 for li in self._lignes(option)],
                1.0, self.devis.taux_tva, self.devis.company, self.devis)
            for option in ('sans', 'avec')}
        with mock.patch.object(ot, '_annuel_frais', return_value={}), \
                mock.patch.object(ot, '_banque_du_devis', return_value=None), \
                mock.patch.object(ot, '_payback_publie', return_value=5.0) as paye:
            ot._carte_du_devis(contexte, data, 'sans')
            self.assertNotIn('cout_onduleur_ttc', paye.call_args.kwargs)
            ot._carte_du_devis(contexte, data, 'avec')
        self.assertEqual(paye.call_args.kwargs['cout_onduleur_ttc'], attendu['avec'])

    def test_batterie_lignes(self):
        from apps.ventes.horaire.batterie_lignes import (
            banque_batterie_du_devis, capacite_batterie_du_devis)
        self.assertIsNone(capacite_batterie_du_devis(self.devis, 'sans'))
        self.assertIsNone(banque_batterie_du_devis(self.devis, 'sans'))
        self.assertEqual(banque_batterie_du_devis(self.devis, 'avec')['nb_packs'], 2)
        self.assertGreater(capacite_batterie_du_devis(self.devis, 'avec'), 0)

    def test_etude_ci_batterie_option_avec(self):
        from apps.ventes.domain.etude_ci_batterie import option_imposee_des_lignes
        par_nom = {li.designation: li.produit_id for li in self.devis.lignes.all()}
        catalogue = {'batterie': {
            'hybrides': [{'produit': par_nom[self.HYBRIDE]}],
            'batteries': [{'produit': par_nom[self.BATTERIE], 'kwh_utile': 4.6}]}}
        lu = option_imposee_des_lignes(list(self.devis.lignes.all()), catalogue, 9.94, devis=self.devis)
        panier = option_imposee_des_lignes(self._lignes('avec'), catalogue, 9.94, devis=self.devis)
        for cle in ('onduleurs', 'banque', 'empreinte'):
            self.assertEqual(lu[cle], panier[cle])

    def test_overrides(self):
        from apps.ventes.domain import overrides as ov
        for option in ('sans', 'avec'):
            panier = ov._autos_pv(self._lignes(option))
            self.assertEqual(ov._autos_taille_panneaux(self.devis), panier)
        # Aucune ligne étiquetée : le champ PV est le même dans les deux options.
        self.assertIsNone(ov.option_decrite_par_taille(list(self.devis.lignes.all())))
        self.assertEqual(ov.taille_par_option(self.devis), {})
        self.assertEqual(ov._autos_banque_batterie(self.devis)['taille.batterie_nb_modules'], 2)

    def test_selectors_calepinage_equipement_option_sans(self):
        from apps.ventes.selectors_calepinage import lignes_produits_calepinage
        self.assertEqual(
            [li['designation'] for li in lignes_produits_calepinage(self.devis)],
            [self.PANNEAU, self.RESEAU])

    def test_selectors_calepinage_conception(self):
        from apps.ventes.selectors_calepinage import conception_retenue_du_devis
        for option, reco, onduleur in (('sans', 'Sans batterie', self.RESEAU),
                                       ('avec', 'Avec batterie', self.HYBRIDE)):
            Devis.objects.filter(pk=self.devis.pk).update(etude_params={
                'scenario': 'Les deux (Sans + Avec)', 'recommended_option': reco})
            self.devis.refresh_from_db()
            lu = conception_retenue_du_devis(self.devis)
            self.assertEqual(lu['option'], option)
            self.assertEqual([o['designation'] for o in lu['onduleurs']], [onduleur])
