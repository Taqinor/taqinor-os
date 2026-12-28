"""ACAL194 (C-ACAL-004) — la cible d'un calepinage SANS devis vient du lead.

Ce qui est prouvé ici :

* un lead avec facture d'hiver et ville : ``cible`` = le MÊME nombre de
  panneaux que le devis automatique (``build_devis_auto``) pour ce lead,
  ``source: 'factures'`` — plus de bouchon CAL147 rendant ``None`` ;
* ``taille_souhaitee_kwc`` est SOUVERAINE (``source: 'lead'``) ;
* sans facture, le motif du moteur est NOMMÉ (``cible.refus`` et
  avertissement), jamais une puissance devinée ;
* un devis lié garde ``source: 'devis'`` ;
* lecture pure : deux GET rendent la même cible, rien n'est écrit.

Run :
    python manage.py test apps.calepinage.tests.test_acal_cible_lead -v2
"""
from decimal import Decimal
from unittest import mock

from django.test import SimpleTestCase, TestCase

from apps.calepinage.models import Calepinage
from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.tests import test_conception_lead as fabriques

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_api_liste import BaseApiCalepinage, url_detail


def url_contexte(pk):
    return f'{url_detail(pk)}design-context/'


class CibleDuLeadTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        # Catalogue minimal (mêmes désignations que seed_catalogue).
        for nom, sku, prix in (
                ('Panneau Jinko 550W', 'A194-PAN', 1100),
                ('Onduleur réseau Huawei 5kW Monophasé', 'A194-ONDR', 14000),
                ('Onduleur hybride Deye 5kW Monophasé', 'A194-ONDH', 17000),
                ('Batterie Dyness 5 kWh', 'A194-BAT', 17000)):
            Produit.objects.create(
                company=self.company, nom=nom, sku=sku,
                prix_vente=Decimal(prix), prix_achat=Decimal('1'),
                quantite_stock=100)

    def _lead(self, **extra):
        extra.setdefault('ville', 'Casablanca')
        extra.setdefault('email', 'cible194@example.com')
        return Lead.objects.create(company=self.company, nom='Cible',
                                   prenom='194', **extra)

    def _calepinage(self, lead, **extra):
        return Calepinage.objects.create(
            company=self.company, lead_id=lead.pk, titre='Cible 194',
            **extra)

    def _contexte(self, calepinage):
        reponse = self.api.get(url_contexte(calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_cible_du_lead_egale_la_taille_du_devis_auto(self):
        from apps.ventes.services import build_devis_auto, relancer

        lead = self._lead(facture_hiver=Decimal('1800'))
        # ACAL2012 — la conception rangée par l'écrivain unique, puis lue par l'atelier.
        relancer(lead, company=self.company, declencheur={'origine': 'manuel', 'champs': []})
        cible = self._contexte(self._calepinage(lead))['cible']
        self.assertIsNotNone(cible)
        self.assertEqual(cible['source'], 'factures')
        self.assertIsNone(cible['refus'])

        devis = build_devis_auto(lead=lead, user=self.user,
                                 company=self.company)
        # Même lecture que ``ventes/tests/test_devis_auto`` : la ligne
        # panneau du devis automatique — celle de l'OPTION que la conception
        # retient (deux options aux champs divergents depuis le 03/12/2026 :
        # 11 panneaux « sans », 15 « avec » ; la première ligne est « sans »).
        panneaux_devis = int(next(
            li for li in devis.lignes.all()
            if 'Panneau' in li.designation and li.variante in ('', cible['option'])).quantite)
        self.assertGreater(panneaux_devis, 0)
        self.assertEqual(cible['panneaux'], panneaux_devis)
        self.assertEqual(cible['kwc'],
                         round(cible['panneaux'] * cible['panel_watt']
                               / 1000, 2))

    def test_lot60_le_module_inscrit_par_la_pose_ne_change_pas_la_recommandation(self):
        """Lot 60 (rejeu 26, lead 4023) — enregistrer inscrit aussi le module du calepinage (``module_designe``,
        source ``calepinage``) : ce n'est pas une entrée du lead. Mutant « seule la pose mise à part » ⇒ rouge."""
        self.test_lot59_couvrir_la_facture_ne_bouge_pas_quand_la_pose_est_enregistree(module_inscrit=True)

    def test_lot59_couvrir_la_facture_ne_bouge_pas_quand_la_pose_est_enregistree(self, module_inscrit=False):
        """Lot 59 (lane n) — lead neuf, toit à cheminée : « Couvrir la facture » recommande N, l'utilisateur pose et
        enregistre N, la relance de la pose (moteur réel, D-ACAL-97) range une conception qui suit la pose. Avant :
        la cible relue devenait le dimensionnement de CETTE conception, refait sur la production de la pose ombrée
        et pour l'option que la pose fait retenir (8 → 7 ici, 6 → 3 sur l'écran) — même facture, même toit, même
        module. La recommandation reste celle des factures, mêmes entrées avant le clic, après, à la réouverture.
        Mutant « la cible relue dans ``blocs.dimensionnement`` de la conception posée » ⇒ rouge (7)."""
        from unittest import mock

        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.selectors_conception import conception_courante
        from apps.ventes.services import relancer

        lead = self._lead(facture_hiver=Decimal('900'))
        with self.captureOnCommitCallbacks(execute=True):
            relancer(lead, company=self.company, declencheur={'origine': 'manuel', 'champs': []})
        calepinage = self._calepinage(lead)
        designe = {'panneau_produit_id': Produit.objects.get(company=self.company, sku='A194-PAN').pk}
        avant = self.api.get(f'{url_detail(calepinage.pk)}cible-factures/').data['cible_factures']
        nombre, kwc = avant['panneaux'], avant['kwc']
        self.assertGreater(nombre, 0)
        # La pose enregistrée : N panneaux, une cheminée ombre le pan (le quart de la production perdu).
        p50 = round(kwc * 1650 * 0.75, 1)
        mensuel = [0.06, 0.065, 0.08, 0.09, 0.1, 0.1, 0.105, 0.1, 0.09, 0.08, 0.06, 0.07]
        Calepinage.objects.filter(pk=calepinage.pk).update(
            layout_hash='c' * 64,
            roof_layout={'version': 2, 'panelWatt': 550, 'zones': [{'id': 'zA', 'label': 'zA', 'geometry': {
                'count': nombre, 'kwc': kwc, 'azimuthDeg': 180.0, 'tiltDeg': 25.0}}]},
            resultat={'pose': {'total_modules': nombre, 'kwc': kwc},
                      'production': {'total': {'kwc': kwc, 'p50_kwh': p50, 'complete': True},
                                     'hors_chaine': {'modules': 0, 'p50_kwh': 0},
                                     'mensuel': [{'p50_kwh': round(p50 * m, 1)} for m in mensuel]}})
        pose = {'nb_panneaux': nombre, 'kwc': None, 'complete': True, 'a_la_main': False,
                'empreinte_pose': 'c' * 64, 'manquants': [], 'module_produit': None}

        def servi(lu, variante=None):
            return dict(Calepinage.objects.get(pk=lu.pk).resultat, simule=True, simulation_perimee=False,
                        calcule_le='2026-12-01T10:00:00+01:00', cascade={})

        with mock.patch.object(P, 'pose_du_calepinage', return_value=pose), \
                mock.patch.object(P, 'designations_du_calepinage', return_value=designe if module_inscrit else {}), \
                mock.patch('apps.calepinage.selectors_devis.resultat_servi', side_effect=servi), \
                self.captureOnCommitCallbacks(execute=True):
            relancer(lead, company=self.company, forcer=True, calepinage_id=calepinage.pk,
                     declencheur={'origine': 'pose_enregistree', 'champs': []})
        rouvert = Calepinage.objects.get(pk=calepinage.pk)
        conception = conception_courante(self.company, lead.pk)
        self.assertEqual(conception['entrees_utilisees']['pose']['valeur'], nombre)  # la pose suit bien la conception
        self.assertEqual('module_designe' in conception['entrees_utilisees'], module_inscrit)
        apres = self.api.get(f'{url_detail(rouvert.pk)}cible-factures/').data['cible_factures']
        self.assertEqual((apres['panneaux'], apres['kwc']), (nombre, kwc))
        cible = self._contexte(rouvert)['cible']
        self.assertEqual((cible['panneaux'], cible['kwc'], cible['source']), (nombre, kwc, 'factures'))

    def test_taille_souhaitee_souveraine(self):
        lead = self._lead(facture_hiver=Decimal('1800'),
                          taille_souhaitee_kwc=Decimal('6.5'))
        ranger_conception(lead=lead, nb=10, watt=710)  # ACAL2012 — la conception rangée
        cible = self._contexte(self._calepinage(lead))['cible']
        self.assertEqual(cible['source'], 'lead')
        # plafond(6 500 / 710) = 10 — la conversion du devis automatique.
        self.assertEqual(cible['panneaux'], 10)
        self.assertEqual(cible['panel_watt'], 710)
        self.assertIsNone(cible['refus'])

    def test_sans_facture_le_motif_est_nomme(self):
        lead = self._lead()
        contexte = self._contexte(self._calepinage(lead))
        cible = contexte['cible']
        self.assertIsNotNone(cible)
        self.assertIsNone(cible['panneaux'])
        self.assertTrue(cible['refus'])
        # ACAL965 — le refus n'est servi qu'une fois : dans `cible.refus`, jamais répété dans `avertissements`.
        self.assertFalse([a for a in contexte['avertissements']
                          if 'Cible de puissance non calculée' in a or cible['refus'] in a])
        self.assertNotIn('Aucune cible de puissance connue : renseignez-la, '
                         'ou rattachez un devis.',
                         contexte['avertissements'])

    def test_devis_lie_ne_donne_plus_la_cible(self):
        # ACAL2012 — un devis lié n'est plus la source : la conception du lead l'est.
        lead = self._lead(facture_hiver=Decimal('1800'))
        ranger_conception(lead=lead, nb=12)
        client = Client.objects.create(company=self.company, nom='Client 194')
        devis = Devis.objects.create(company=self.company, client=client,
                                     lead=lead, reference='DEV-202610-1940')
        cible = self._contexte(self._calepinage(lead, devis=devis))['cible']
        self.assertEqual((cible['source'], cible['panneaux']), ('factures', 12))
        self.assertIsNone(cible['refus'])

    def test_lecture_pure_et_stable(self):
        from apps.ventes.models import ConceptionLead

        lead = self._lead(facture_hiver=Decimal('1800'))
        ranger_conception(lead=lead, nb=12)
        calepinage = self._calepinage(lead)
        avant = (calepinage.roof_layout, calepinage.updated_at)
        premiere = self._contexte(calepinage)['cible']
        seconde = self._contexte(calepinage)['cible']
        self.assertEqual(premiere, seconde)
        calepinage.refresh_from_db()
        self.assertEqual((calepinage.roof_layout, calepinage.updated_at),
                         avant)
        self.assertFalse(Devis.objects.filter(lead=lead).exists())
        self.assertEqual(ConceptionLead.objects.filter(lead=lead).count(), 1)


def _valeurs(nb, watt=550, onduleur=None, longueur=None, module=None, ratio=None, module_produit=None,
             kwc=None):
    """La table §2 d'UNE option (contrat ``conception_lead.json``), valeurs posées."""
    def v(valeur, unite=None, source='moteur'):
        return {'valeur': valeur, 'unite': unite, 'source': source}
    onduleurs = [onduleur] if onduleur else []
    kwc = kwc if kwc is not None else round(nb * watt / 1000, 2)
    return {'nb_panneaux': v(nb, 'panneaux'), 'puissance_kwc': v(kwc, 'kWc'),
            'module': v(module or 'Panneau Jinko %sW' % watt), 'onduleurs': v(onduleurs),
            'nombre_onduleurs': v(sum(o['quantite'] for o in onduleurs), 'onduleurs'),
            'chaines': v({'nombre': 1, 'longueurs': [longueur], 'longueur': longueur} if longueur else None),
            'ratio_dc_ac': v(ratio), 'production_annuelle': v(round(nb * watt * 1.6, 1), 'kWh/an'),
            'module_produit': v(module_produit), 'batterie_produit': v(None),
            'onduleur_produit': v(onduleurs[0]['produit'] if onduleurs else None)}


def ranger_conception(*, lead=None, calepinage=None, nb=10, etat='complet', refus=None, option='sans',
                      avec=None, par_avec=None, raison='remplissage', marche='residentiel', pose=None,
                      dimensionnement=None, source_pose='impose', **par_option):
    """ACAL2012 — une version COURANTE de la conception rangée par l'écrivain du modèle
    (``ConceptionLead.ranger``), valeurs posées : la fabrique des tests du calepinage. ACAL1900 — ``pose`` : le
    compte d'une pose enregistrée, rangé comme ``dire_l_impose`` (``source_pose`` : ``impose`` ajustée à la main,
    ``pose`` complète) ; ``dimensionnement`` : le
    bloc ``blocs.dimensionnement`` (taille des factures) de la version."""
    from apps.ventes.models import ConceptionLead

    valeurs = {} if etat != 'complet' else {'sans': _valeurs(nb, **par_option)}
    if etat == 'complet' and avec is not None:
        valeurs['avec'] = _valeurs(avec, **dict(par_option, **(par_avec or {})))
    entrees = {}
    if pose:
        for table in valeurs.values():
            if table['nb_panneaux']['valeur'] == pose:
                table['nb_panneaux']['source'] = table['puissance_kwc']['source'] = source_pose
        entrees['pose'] = {'valeur': pose, 'source': 'calepinage'}
    porteur = ({'lead': lead} if lead is not None
               else {'calepinage_id': calepinage.pk, 'company': calepinage.company})
    return ConceptionLead.ranger(
        **porteur, etat=etat, refus=refus, marche=marche,
        option_retenue=option if etat == 'complet' else '', valeurs=valeurs,
        blocs={'dimensionnement': dimensionnement} if dimensionnement else {},
        entrees_utilisees=entrees, suppositions=[], empreinte='c' * 64, empreinte_pose='',
        niveau_regles=14, version_moteur='moteur-unique-1',
        declencheur={'raison': raison, 'champs': [], 'origine': 'remplissage'})


class CibleDeLaConceptionTest(BaseApiCalepinage):
    """ACAL2012 (C4-E5, D-ACAL-97) — la cible de l'atelier est la conception COURANTE :
    jamais celle d'un devis envoyé, la même avec ou sans devis, celle du porteur
    calepinage sans lead, un refus NOMMÉ sans conception possible. Lecture pure."""

    _lead, _calepinage, _contexte = CibleDuLeadTest._lead, CibleDuLeadTest._calepinage, CibleDuLeadTest._contexte

    def _cibles(self, calepinage):
        """``(cible du design-context, réponse de GET cible-factures/)``."""
        reponse = self.api.get(f'{url_detail(calepinage.pk)}cible-factures/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return self._contexte(calepinage)['cible'], reponse.data

    def test_devis_envoye_a_35_conception_a_48_la_cible_vaut_48(self):
        lead = self._lead(facture_hiver=Decimal('2400'))
        ranger_conception(lead=lead, nb=35)
        ranger_conception(lead=lead, nb=48)  # facture d'hiver modifiée : version 2, courante
        client = Client.objects.create(company=self.company, nom='Client 2012')
        devis = Devis.objects.create(company=self.company, client=client, lead=lead,
                                     reference='DEV-202611-2012', statut=Devis.Statut.ENVOYE)
        cible, factures = self._cibles(self._calepinage(lead, devis=devis))
        self.assertEqual((cible['panneaux'], cible['kwc'], cible['panel_watt']), (48, 26.4, 550))
        self.assertEqual((cible['source'], cible['option'], cible['refus']), ('factures', 'sans', None))
        couverture = {'valeur': None, 'unite': '%', 'etat': 'omis',
                      'motif': 'Aucune simulation à jour : lancez la simulation.'}
        self.assertEqual(factures, {'cible_factures': {'panneaux': 48, 'kwc': 26.4, 'module_wc': 550.0, 'version': 2,
                                                       'raison': 'remplissage', 'couverture_pct': couverture},
                                    'refus': '', 'refus_code': '', 'prix_manquants': [],
                                    'refus_champ': '', 'refus_objet': '',
                                    'calcul_en_cours': False,
                                    'couverture_devis': None})

    def test_e9_version_et_raison_de_la_conception_servies(self):
        """Lane E9 — la carte « Couvrir la facture » ne change jamais ses chiffres en silence : la cible du
        design-context (conception OUVERTE) et ``cible-factures/`` (relue) servent la version et la raison
        (``declencheur.raison``) de la conception courante ; sans conception complète, ``None``.
        Mutant « version retirée de la cible » ⇒ rouge."""
        lead = self._lead(facture_hiver=Decimal('2400'))
        raison = 'Recalculé le 25/11 à 10 h 05 : matériel désigné à l’atelier : Module 550 Wc / Onduleur 8 kW'
        ranger_conception(lead=lead, nb=20)
        ranger_conception(lead=lead, nb=24, raison=raison)
        calepinage = self._calepinage(lead)
        cible, factures = self._cibles(calepinage)
        self.assertEqual((cible['version'], cible['raison']), (2, raison))
        self.assertEqual((factures['cible_factures']['version'], factures['cible_factures']['raison']), (2, raison))
        refuse = self._lead(facture_hiver=Decimal('2400'))
        ranger_conception(lead=refuse, etat='refus', refus={'code': 'x', 'message': 'Refus nommé.'})
        cible_refus, _factures = self._cibles(self._calepinage(refuse))
        self.assertEqual((cible_refus['version'], cible_refus['raison']), (None, None))

    def test_lot22_le_watt_du_module_n_est_jamais_un_quotient_d_arrondi(self):
        """Lot 22 (R51 D1) — 3 panneaux de 715 W font 2,145 kWc, rangés 2,15 : la cible portait 2150 ÷ 3 = 717 W, un
        module qui n'existe pas (fausse alerte « n'est pas celui de la conception » sous le module 715 W). Le watt
        servi est celui que la conception LIT : la désignation de sa ligne module, ou la fiche de son produit."""
        lead = self._lead(facture_hiver=Decimal('2400'))
        ranger_conception(lead=lead, nb=3, watt=715, kwc=2.15, module='Panneau Canadien Solar 715W')
        cible, factures = self._cibles(self._calepinage(lead))
        self.assertEqual((cible['panneaux'], cible['kwc'], cible['panel_watt']), (3, 2.15, 715))
        self.assertEqual(factures['cible_factures']['module_wc'], 715.0)

    def test_lot22_le_watt_de_la_fiche_du_produit_prime_sur_la_designation(self):
        from apps.stock.models import FicheTechnique

        produit = Produit.objects.create(company=self.company, nom='Module maison', sku='L22-MOD',
                                         prix_vente=Decimal('1100'), prix_achat=Decimal('1'), quantite_stock=10)
        FicheTechnique.objects.create(company=self.company, produit=produit, type_fiche='module', pmax_wc=715)
        lead = self._lead(facture_hiver=Decimal('2400'))
        ranger_conception(lead=lead, nb=5, kwc=3.58, module='Module maison', module_produit=produit.pk)
        cible, _factures = self._cibles(self._calepinage(lead))
        self.assertEqual((cible['panneaux'], cible['kwc'], cible['panel_watt']), (5, 3.58, 715))

    def test_lot22_watt_inconnu_la_cible_ne_dit_aucun_watt(self):
        """Ni désignation lisible ni fiche : le watt est ABSENT (``None``), jamais kWc ÷ panneaux — l'atelier ne
        compare alors le module posé à aucun chiffre inventé."""
        lead = self._lead(facture_hiver=Decimal('2400'))
        ranger_conception(lead=lead, nb=3, kwc=2.15, module='Module sans puissance écrite')
        cible, factures = self._cibles(self._calepinage(lead))
        self.assertEqual((cible['panneaux'], cible['kwc'], cible['panel_watt']), (3, 2.15, None))
        self.assertIsNone(factures['cible_factures']['module_wc'])

    def test_acal1900_la_pose_enregistree_ne_devient_jamais_la_cible_des_factures(self):
        """ACAL1900 (rejeu R75) — 16 panneaux de 710 W posés et enregistrés : la relance (D-ACAL-97, voulue) impose
        16 à la conception ; les factures dimensionnent 8 × 715 W = 5,72 kWc. La cible « Factures du lead » reste 8
        (5,72 kWc comptés en 710 W : 8 panneaux, 5,68 kWc), jamais 16 ; ``panneaux_selon_watt`` aussi. Mutant
        « nb_panneaux de la conception servi tel quel » ⇒ rouge (16)."""
        from apps.calepinage.services.modules_stock import _tailles_selon_watt

        lead = self._lead(facture_hiver=Decimal('2400'))
        dimensionnement = {'recommandation': {'panneaux': 8, 'kwc': 5.72},
                           'recommandation_avec': {'panneaux': 12, 'kwc': 8.58}}
        ranger_conception(lead=lead, nb=16, watt=710, pose=16, dimensionnement=dimensionnement)
        calepinage = self._calepinage(lead)
        cible, factures = self._cibles(calepinage)
        self.assertEqual((cible['panneaux'], cible['kwc'], cible['panel_watt']), (8, 5.68, 710))
        self.assertEqual((factures['cible_factures']['panneaux'], factures['cible_factures']['kwc']), (8, 5.68))
        entree = {'module': {'pmaxWc': 710}}
        self.assertEqual(_tailles_selon_watt(Calepinage.objects.get(pk=calepinage.pk), [entree]),
                         {'panneaux_selon_watt': {'710': 8}, 'kwc_selon_watt': {'710': 5.68}})
        # L'option avec batterie : son propre optimum des factures.
        avec = self._lead(facture_hiver=Decimal('2400'), email='cible1900@example.com')
        ranger_conception(lead=avec, nb=10, avec=16, option='avec', watt=710, pose=16,
                          dimensionnement=dimensionnement)
        cible_avec, _factures = self._cibles(self._calepinage(avec))
        self.assertEqual((cible_avec['panneaux'], cible_avec['option']), (12, 'avec'))
        # Sans pose imposée, la conception telle quelle (le dimensionnement rangé n'est pas relu).
        libre = self._lead(facture_hiver=Decimal('2400'), email='cible1900b@example.com')
        ranger_conception(lead=libre, nb=9, watt=710, dimensionnement=dimensionnement)
        cible_libre, _factures = self._cibles(self._calepinage(libre))
        self.assertEqual(cible_libre['panneaux'], 9)

    def test_rejeu18_une_pose_complete_n_est_jamais_la_cible_des_factures(self):
        """Rejeu 18 (calepinages 2294 et 2295) — pose COMPLÈTE, non ajustée : la conception range la source ``pose``
        (décision du 18/12/2026), pas ``impose``. Après un devis de 15 panneaux, « Couvrir la facture » disait 15
        panneaux « Factures du lead » au lieu de 8, puis suivait chaque pose. Sans dimensionnement rangé : refus
        nommé. Mutant « seule la source ``impose`` est reconnue » ⇒ rouge (15)."""
        from apps.calepinage.services.devis_retenu import REFUS_FACTURES_NON_DIMENSIONNEES

        lead = self._lead(facture_hiver=Decimal('2400'))
        ranger_conception(lead=lead, nb=15, watt=710, pose=15, source_pose='pose',
                          dimensionnement={'recommandation': {'panneaux': 8, 'kwc': 5.72}})
        cible, factures = self._cibles(self._calepinage(lead))
        self.assertEqual((cible['panneaux'], cible['kwc'], cible['source']), (8, 5.68, 'factures'))
        self.assertEqual((factures['cible_factures']['panneaux'], factures['cible_factures']['kwc']), (8, 5.68))
        sans = self._lead(facture_hiver=Decimal('2400'), email='cible18@example.com')
        ranger_conception(lead=sans, nb=15, watt=710, pose=15, source_pose='pose')
        cible_sans, _factures = self._cibles(self._calepinage(sans))
        self.assertEqual((cible_sans['panneaux'], cible_sans['refus']), (None, REFUS_FACTURES_NON_DIMENSIONNEES))

    def test_lot22_pose_a_la_main_sans_facture_jamais_la_pose_comme_taille_des_factures(self):
        """Lot 22 (reprise ACAL1900, critique R75 point 4) — lead SANS facture ni taille souhaitée, 16 panneaux posés à
        la main et enregistrés : la conception suit la pose (D-ACAL-97) mais ne range aucun dimensionnement (aucune
        consommation). La cible n'est ni 16 ni étiquetée « factures » : refus nommé qui dit le champ de la fiche à
        remplir, ``motif_code`` ``facture_absente`` (la question de taille ACAL922 revient), aucune taille par module.
        Un lead AVEC facture sans dimensionnement rangé : refus nommé aussi, sans la question de taille.
        Mutant « la pose servie faute de bloc » (l'ancien ``except`` → ``return panneaux, kwc``) ⇒ rouge (16)."""
        from apps.calepinage.services.devis import taille_non_dimensionnee
        from apps.calepinage.services.devis_retenu import (CODE_FACTURES_NON_DIMENSIONNEES,
                                                           REFUS_FACTURES_NON_DIMENSIONNEES, REFUS_POSE_SANS_FACTURE)
        from apps.calepinage.services.modules_stock import _tailles_selon_watt
        from apps.ventes.services import MOTIF_FACTURE_ABSENTE

        lead = self._lead()
        ranger_conception(lead=lead, nb=16, watt=710, pose=16)
        calepinage = self._calepinage(lead)
        cible, factures = self._cibles(calepinage)
        self.assertEqual((cible['panneaux'], cible['kwc'], cible['source']), (None, None, None))
        self.assertEqual((cible['refus'], cible['option']), (REFUS_POSE_SANS_FACTURE, 'sans'))
        self.assertIn('facture d\'électricité d\'hiver', cible['refus'])
        self.assertEqual(factures, {'cible_factures': None, 'refus': REFUS_POSE_SANS_FACTURE, 'refus_code': '',
                                    'prix_manquants': [], 'refus_champ': '', 'refus_objet': '',
                                    'calcul_en_cours': False,
                                    'couverture_devis': None})
        self.assertEqual(taille_non_dimensionnee(calepinage), {'refus': REFUS_POSE_SANS_FACTURE})
        from apps.calepinage.services.devis_retenu import cible_de_la_conception
        self.assertEqual(cible_de_la_conception(Calepinage.objects.get(pk=calepinage.pk))['motif_code'],
                         MOTIF_FACTURE_ABSENTE)
        self.assertEqual(_tailles_selon_watt(Calepinage.objects.get(pk=calepinage.pk), [{'module': {'pmaxWc': 710}}]),
                         {'panneaux_selon_watt': {}, 'kwc_selon_watt': {}})
        # Un lead avec facture dont la conception (pose imposée) ne range aucun dimensionnement : aucune cible, dit.
        facture = self._lead(facture_hiver=Decimal('2400'), email='cible1900c@example.com')
        ranger_conception(lead=facture, nb=16, watt=710, pose=16)
        avec_facture = self._calepinage(facture)
        cible_f, factures_f = self._cibles(avec_facture)
        self.assertEqual((cible_f['panneaux'], cible_f['source'], cible_f['refus']),
                         (None, None, REFUS_FACTURES_NON_DIMENSIONNEES))
        self.assertIsNone(factures_f['cible_factures'])
        self.assertEqual(cible_de_la_conception(Calepinage.objects.get(pk=avec_facture.pk))['motif_code'],
                         CODE_FACTURES_NON_DIMENSIONNEES)
        self.assertIsNone(taille_non_dimensionnee(avec_facture))

    def test_lot43_destination_du_refus_de_materiel(self):
        """Lot 43 — un refus nommant le panneau ou l'onduleur mène à l'étape Électrique ; tout autre cas, ``None``."""
        from unittest import mock

        from apps.calepinage.services.devis_retenu import cible_de_la_conception

        lead = self._lead(facture_hiver=Decimal('2400'))
        calepinage = self._calepinage(lead)

        def refuse(champ):
            refus = {'message': 'Refus.', 'code': 'refus_moteur'}
            if champ:
                refus['champ'] = champ
            with mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage',
                            return_value={'etat': 'refuse', 'refus': refus}):
                return cible_de_la_conception(calepinage)

        for champ in ('panneau_produit_id', 'onduleur_produit_id', 'module_produit', 'onduleur_produit'):
            cible = refuse(champ)
            self.assertEqual((cible['destination'], cible['motif_code']), ('materiel_electrique', 'refus_moteur'))
        self.assertIsNone(refuse('facture_hiver')['destination'])
        self.assertIsNone(refuse(None)['destination'])
        ranger_conception(lead=lead, nb=12)
        self.assertIsNone(cible_de_la_conception(Calepinage.objects.get(pk=calepinage.pk))['destination'])

    def test_sans_devis_la_conception_du_lead(self):
        lead = self._lead(facture_hiver=Decimal('2400'))
        ranger_conception(lead=lead, nb=20, avec=24, option='avec')
        cible, _factures = self._cibles(self._calepinage(lead))
        self.assertEqual((cible['panneaux'], cible['option'], cible['batterie']), (24, 'avec', True))

    def test_taille_souhaitee_dite_lead(self):
        lead = self._lead(taille_souhaitee_kwc=Decimal('6.5'))
        ranger_conception(lead=lead, nb=12)
        cible, factures = self._cibles(self._calepinage(lead))
        self.assertEqual((cible['source'], cible['panneaux']), ('lead', 12))
        self.assertIsNone(factures['cible_factures'])

    def test_sans_lead_la_conception_du_calepinage(self):
        """Relecture E5 m1/m2 — sans lead, la taille vient de la conception DU CALEPINAGE
        (source ``conception``) : jamais « factures du lead », aucune question de taille
        à la génération du devis (« aucune facture ne dimensionne » ne s'applique pas)."""
        from apps.calepinage.services.devis import _garde_taille, taille_non_dimensionnee

        client = Client.objects.create(company=self.company, nom='Client sans lead 2012')
        calepinage = Calepinage.objects.create(company=self.company, client=client, titre='Sans lead 2012')
        ranger_conception(calepinage=calepinage, nb=16)
        cible, factures = self._cibles(calepinage)
        self.assertEqual((cible['panneaux'], cible['source']), (16, 'conception'))  # mutant : 'factures'
        self.assertEqual(factures, {'cible_factures': None, 'refus': '', 'refus_code': '',
                                    'prix_manquants': [], 'refus_champ': '', 'refus_objet': '',
                                    'calcul_en_cours': False,
                                    'couverture_devis': None})
        self.assertIsNone(taille_non_dimensionnee(calepinage))
        self.assertIsNone(_garde_taille(None, calepinage, False))  # aucune 409 confirmation_taille
        nu = Calepinage.objects.create(company=self.company, client=client, titre='Sans lead ni conception')
        self.assertEqual(taille_non_dimensionnee(nu),
                         {'refus': 'Calepinage sans lead : aucune facture ne dimensionne le système.'})

    def test_m5_sans_conception_la_batterie_suit_le_souhait_du_lead(self):
        """Relecture E5 m5 — sans conception complète (absente, en calcul, refusée), ``batterie``
        reflète ``lead.batterie_souhaitee`` ; une conception complète dit son option."""
        from unittest import mock

        from django.core.cache import cache

        from apps.ventes import tasks

        cache.clear()
        self.addCleanup(cache.clear)
        lead = self._lead(facture_hiver=Decimal('1800'), batterie_souhaitee='avec')
        calepinage = self._calepinage(lead)
        with mock.patch.object(tasks.task_relancer_conception, 'apply_async'):
            self.assertTrue(self._contexte(calepinage)['cible']['batterie'])  # mutant « forcé False »
        ranger_conception(lead=lead, etat='refus', refus={'code': 'x', 'champ': 'ville', 'message': 'Lieu.'})
        self.assertTrue(self._contexte(self._calepinage(lead))['cible']['batterie'])
        ranger_conception(lead=lead, nb=12, option='sans')
        self.assertFalse(self._contexte(self._calepinage(lead))['cible']['batterie'])

    def test_conception_refusee_rend_le_refus_nomme(self):
        lead = self._lead()
        ranger_conception(lead=lead, etat='refus', refus={
            'code': 'refus_moteur', 'champ': 'facture_hiver',
            'message': 'Moteur unique : facture hiver du lead absente (ACAL2012).'})
        calepinage = self._calepinage(lead)
        cible, factures = self._cibles(calepinage)
        self.assertIsNone(cible['panneaux'])
        self.assertEqual(cible['refus'], 'Moteur unique : facture hiver du lead absente (ACAL2012).')
        # Le refus nomme le champ de la fiche du lead à corriger.
        self.assertEqual(factures, {'cible_factures': None, 'refus': cible['refus'], 'refus_code': '',
                                    'prix_manquants': [], 'refus_champ': 'facture_hiver',
                                    'refus_objet': 'le champ « Facture mensuelle (MAD/mois) » de la fiche du lead',
                                    'calcul_en_cours': False,
                                    'couverture_devis': None})
        from apps.calepinage.services.devis import taille_non_dimensionnee
        self.assertEqual(taille_non_dimensionnee(calepinage), {'refus': cible['refus']})
        # Lot 42 (R42-2) — la cible SERVIE porte le code du refus : le bandeau de la fiche mène au bon écran
        # (le matériel électrique pour un couple incompatible, la fiche du lead pour une facture absente).
        from apps.ventes.services import MOTIF_FACTURE_ABSENTE
        self.assertEqual(cible['motif_code'], MOTIF_FACTURE_ABSENTE)
        ranger_conception(lead=lead, etat='refus', refus={
            'code': 'couple_incompatible', 'champ': 'panneau_produit_id', 'message': 'Couple incompatible.'})
        self.assertEqual(self._contexte(self._calepinage(lead))['cible']['motif_code'], 'couple_incompatible')
        ranger_conception(lead=lead, nb=12)
        self.assertIsNone(self._contexte(self._calepinage(lead))['cible']['motif_code'])

    def test_conception_absente_refus_nomme_jamais_une_taille(self):
        """Relecture E5 B1 — sans version rangée, la lecture met le premier calcul en
        file et dit « en cours » ; la file en panne, la phrase dit quoi faire."""
        from unittest import mock

        from django.core.cache import cache

        from apps.calepinage.services.devis_retenu import REFUS_CONCEPTION_EN_COURS
        from apps.ventes import tasks

        cache.clear()
        self.addCleanup(cache.clear)
        lead = self._lead(facture_hiver=Decimal('1800'))
        calepinage = self._calepinage(lead)
        with mock.patch.object(tasks.task_relancer_conception, 'apply_async') as en_file:
            cible, factures = self._cibles(calepinage)
        self.assertEqual(en_file.call_count, 1)
        self.assertEqual((cible['panneaux'], cible['refus'], cible['calcul_en_cours']),
                         (None, REFUS_CONCEPTION_EN_COURS, True))
        self.assertEqual((factures['cible_factures'], factures['calcul_en_cours']), (None, True))
        cache.clear()
        with mock.patch.object(tasks.task_relancer_conception, 'apply_async', side_effect=OSError('courtier')), \
                self.assertLogs('apps.ventes.conception.receivers', level='WARNING'):
            cible, factures = self._cibles(calepinage)
        self.assertIsNone(cible['panneaux'])
        self.assertIn('Conception du lead pas encore calculée', cible['refus'])
        self.assertIn('à partir de sa fiche', cible['refus'])
        self.assertNotIn('moteur', cible['refus'])
        self.assertFalse(cible['calcul_en_cours'])
        self.assertIsNone(factures['cible_factures'])

    def test_acal1268_lead_de_pompage_cible_le_champ_du_devis_agricole(self):
        """D-ACAL-66 (outil_pose) — la pose d'un lead de pompage est bornée au champ du devis
        agricole (même mécanisme que la cible vendue) ; sans devis agricole, le refus nommé reste."""
        from apps.calepinage.services.devis_retenu import REFUS_AGRICOLE

        lead = self._lead(type_installation='agricole')
        ranger_conception(lead=lead, etat='refus', marche='agricole',
                          refus={'code': 'agricole', 'champ': 'type_installation', 'message': 'Pompage.'})
        calepinage = self._calepinage(lead)
        sans_devis = self._contexte(calepinage)['cible']
        self.assertEqual((sans_devis['panneaux'], sans_devis['refus']), (None, REFUS_AGRICOLE))
        client = Client.objects.create(company=self.company, nom='Client 1268')
        devis = Devis.objects.create(company=self.company, client=client, lead=lead, reference='DEV-202611-1268',
                                     mode_installation=Devis.ModeInstallation.AGRICOLE)
        # Cette classe n'a pas le catalogue de ``CibleDuLeadTest`` : le panneau du devis est créé ici.
        panneau = Produit.objects.create(company=self.company, nom='Panneau Jinko 550W', sku='A1268-PAN',
                                         prix_vente=Decimal('1100'), prix_achat=Decimal('1'), quantite_stock=100)
        LigneDevis.objects.create(devis=devis, produit=panneau,
                                  designation='Panneau Jinko 550W', quantite=Decimal(7), prix_unitaire=Decimal('1100'))
        # La pompe NOMMÉE est celle de la ligne du devis, sans aucun prix.
        pompe = Produit.objects.create(company=self.company, nom='Pompe immergée 5,5 CV', sku='A1268-POM',
                                       prix_vente=Decimal('9000'), prix_achat=Decimal('1'), quantite_stock=1,
                                       pompe_kw=Decimal('4'))
        LigneDevis.objects.create(devis=devis, produit=pompe, designation='Pompe immergée 5,5 CV',
                                  quantite=Decimal(1), prix_unitaire=Decimal('9000'))
        contexte = self._contexte(calepinage)
        self.assertEqual(contexte['pompe_devis'], {
            'devis': {'id': devis.pk, 'reference': 'DEV-202611-1268'}, 'produit': pompe.pk,
            'designation': 'Pompe immergée 5,5 CV', 'pompe_kw': 4.0})
        cible = contexte['cible']
        self.assertEqual((cible['panneaux'], cible['source'], cible['refus']), (7, 'devis', None))
        self.assertEqual(cible['panel_watt'], 550)
        self.assertEqual(cible['devis_agricole'], {'id': devis.pk, 'reference': 'DEV-202611-1268'})
        # Un brouillon agricole VIDE plus récent ne masque pas le devis plus ancien qui porte des panneaux.
        Devis.objects.create(company=self.company, client=client, lead=lead, reference='DEV-202611-1269',
                             mode_installation=Devis.ModeInstallation.AGRICOLE)
        self.assertEqual(self._contexte(calepinage)['cible']['devis_agricole']['id'], devis.pk)
        self.assertIsNone(sans_devis['devis_agricole'])
        # MÊME critère que le refus serveur : la fiche du lead, pas la conception rangée.
        self.assertIs(self._contexte(calepinage)['devis_agricole_requis'], True)
        ranger_conception(lead=lead, etat='refus', marche='residentiel',
                          refus={'code': 'facture', 'champ': 'facture_hiver', 'message': 'Facture.'})
        perimee = self._contexte(calepinage)
        self.assertIs(perimee['devis_agricole_requis'], True)
        self.assertEqual(perimee['cible']['devis_agricole']['id'], devis.pk)
        ranger_conception(lead=lead, etat='refus', marche='agricole',
                          refus={'code': 'agricole', 'champ': 'type_installation', 'message': 'Pompage.'})
        # Lot 8, relecture finale (D-ACAL-106) — un Technicien (sa visite, aucun code ``ventes_*``) reçoit
        # le même champ de panneaux, un devis agricole qui existe sans être nommé ni lié. Mutant « sans
        # _sans_devis_nomme » ⇒ rouge.
        from django.contrib.auth import get_user_model

        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        from apps.visites.models import VisiteTerrain

        role = Role.objects.create(company=self.company, nom='A1268 Technicien',
                                   permissions=list(TECHNICIEN_PERMISSIONS))
        tech = get_user_model().objects.create_user(username='a1268-tech', password='x', company=self.company,
                                                    role=role)
        VisiteTerrain.objects.create(company=self.company, lead=lead, commercial=tech)
        reponse = self._client(tech).get(url_contexte(calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        lu = reponse.data['cible']
        self.assertEqual((lu['panneaux'], lu['source'], lu['devis_agricole']),
                         (7, 'devis', {'id': None, 'reference': None}))
        self.assertIsNone(reponse.data['pompe_devis'])
        # Le droit d'ENREGISTRER est servi : le Technicien relève, il ne modifie pas la conception.
        self.assertEqual(reponse.data['permissions'], {'peut_modifier': False, 'peut_relever': True})
        self.assertEqual(self._contexte(calepinage)['permissions'], {'peut_modifier': True, 'peut_relever': True})
        self.assertNotIn('DEV-202611-1268', str(reponse.data['cible']))


class OptionRetenueTest(SimpleTestCase):
    """Lot 69 — la seule lecture de l'option retenue : l'option et SES valeurs, jamais celles d'une autre."""

    def test_l_option_et_ses_valeurs(self):
        from apps.calepinage.services.devis_retenu import option_retenue

        conception = {'option_retenue': 'avec',
                      'valeurs': {'sans': {'nb_panneaux': {'valeur': 10}},
                                  'avec': {'nb_panneaux': {'valeur': 14}}}}
        self.assertEqual(option_retenue(conception), ('avec', {'nb_panneaux': {'valeur': 14}}))

    def test_sans_conception_ni_valeurs_rien_d_invente(self):
        from apps.calepinage.services.devis_retenu import option_retenue

        self.assertEqual(option_retenue(None), (None, {}))
        self.assertEqual(option_retenue({'option_retenue': 'sans', 'valeurs': None}), ('sans', {}))
        self.assertEqual(option_retenue({'option_retenue': 'avec', 'valeurs': {'sans': {'x': 1}}}), ('avec', {}))

    def test_majeur1d_les_ecrans_ne_disent_jamais_retenue_une_batterie_non_livrable(self):
        """MAJEUR1d — la cible et les Résultats (``calepinage`` transmis) lisent le verdict de la fiche du lead ;
        une batterie que le vendeur a écrite dans la pose reste, et le schéma du devis (sans ``calepinage``) aussi."""
        from types import SimpleNamespace as N
        from unittest import mock

        from apps.calepinage.services.devis_retenu import bloc_conception, option_retenue

        table = {o: {'nb_panneaux': {'valeur': n}, 'production_annuelle': {'valeur': n * 900}}
                 for o, n in (('sans', 10), ('avec', 14))}
        conception = {'etat': 'complet', 'option_retenue': 'avec', 'valeurs': table,
                      'livrabilite': {'option': 'sans', 'avec': {'livrable': False}}}

        def pose(scenario=None):
            return N(pk=1, company=None, lead_id=None, roof_layout={'scenario': scenario} if scenario else {})

        self.assertEqual(option_retenue(conception, pose()), ('sans', table['sans']))
        self.assertEqual(option_retenue(conception, pose('batterie')), ('avec', table['avec']))
        self.assertEqual(option_retenue(conception), ('avec', table['avec']))
        seule = dict(conception, valeurs={'avec': table['avec']}, livrabilite={'option': None, 'avec': {}})
        self.assertEqual(option_retenue(seule, pose()), (None, table['avec']))
        with mock.patch.multiple('apps.calepinage.services.devis_retenu',
                                 conception_du_calepinage=lambda c: conception, _devis_envoye_lie=lambda c: None,
                                 _phrases_des_designations=lambda c: []), \
                mock.patch.multiple('apps.calepinage.services.equipements', devis_lie_et_pose=lambda c: None,
                                    conception_en_recalcul=lambda c, d: False):
            servi = bloc_conception(pose())
        self.assertEqual((servi['option'], servi['nb_panneaux'], servi['production_annuelle_kwh']), ('sans', 10, 9000))


class CarteConceptionDuLeadTest(
        fabriques._emprunt(fabriques.PoseReelleTests, 'KWH_KWC', '_servi', '_pose', '_calculer'),
        fabriques._emprunt(fabriques.FigeageDevisAutoTests, *fabriques._FABRIQUES), TestCase):
    """ACAL2147 (D-ACAL-310) — la carte « Conception » de la fiche du lead. Fabriques EMPRUNTÉES une à une à
    ``test_conception_lead`` (au mur, C20), jamais héritées : aucun de ses tests n'est rejoué ici."""

    def test_acal2147_la_carte_du_lead_annonce_la_production_du_rapport_d_etude(self):
        """``production_annuelle`` de l'option retenue, au kWh : le contrat RÉEL de la pose passe par le vrai
        moteur, simulation complète ou non. Mutant : arrondir un mois ⇒ rouge."""
        from apps.calepinage.selectors_devis import contrat_depuis_servi
        from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111 as niveau

        company, lead = self._cas('res_facture_dirhams')
        temoin, _l, _s = self._calculer(company, lead, niveau=niveau, calepinage_id=None)
        avant = temoin.valeurs[temoin.option_retenue]
        kwc, nb = avant['puissance_kwc']['valeur'], avant['nb_panneaux']['valeur']
        p50 = 8065.3
        for complete in (True, False):
            production = {'total': {'kwc': kwc, 'p50_kwh': p50, 'complete': complete},
                          'mensuel': [{'mois': m, 'p50_kwh': p50 * m / 78} for m in range(1, 13)]}
            servi = contrat_depuis_servi({'simule': True, 'production': production}, kwc, tolerance_kwc_ratio=0.02)
            with self.subTest(complete=complete), mock.patch.object(self, '_servi', return_value=servi):
                resultat, _l, _s = self._calculer(company, lead, niveau=niveau, pose=self._pose(nb))
                carte = resultat.valeurs[resultat.option_retenue]['production_annuelle']
                self.assertEqual((round(carte['valeur']), carte['source']), (round(p50), 'pose'))
