"""PV81 — la proposition client porte le schéma unifilaire (SVG, sans prix).

Deux garanties :

* le bloc n'existe QUE lorsque la conception électrique (PV41) a été faite —
  jamais une esquisse fabriquée à la volée pour remplir la page ;
* la charge utile publique reste sans AUCUN prix : le moteur électrique n'en
  connaît aucun, et le test le vérifie sur le SVG servi par le jeton.

Run :
    DB_NAME=erp_ventes python manage.py test \
        apps.ventes.tests.test_pv81_proposition_sld -v 2
"""
import datetime
import hashlib
import re
import uuid
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import Client as DjangoClient, TestCase

from apps.crm.models import Client
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis, DevisSignature, LigneDevis, ShareLink
from apps.ventes.public_views import (
    _conception_electrique_publique,
    _PUBLIC_CABLE,
    _PUBLIC_CHAINE,
    _PUBLIC_PROTECTION,
    _safe_sld_svg,
)
from authentication.models import Company

User = get_user_model()


class MontageDevisElectrique:
    """Montage PARTAGÉ (pas un TestCase) : un devis réel avec sa toiture, son
    panneau et son onduleur, plus les deux raccourcis « concevoir » et
    « jeton ». En faire un mixin plutôt qu'une classe parente évite qu'une
    sous-classe RE-JOUE les tests de l'autre."""

    def setUp(self):
        self.company = Company.objects.create(nom="Acme", slug="pv81-acme")
        self.crm_client = Client.objects.create(
            company=self.company, nom="Client PV81", email="pv81@example.com")
        self.devis = Devis.objects.create(
            company=self.company, reference="DV-PV81-1",
            client=self.crm_client,
            statut=Devis.Statut.ENVOYE,
            roof_layout={"_pans_geometry": [
                {"label": "Sud", "nb_panneaux": 14, "azimut_deg": 180,
                 "inclinaison_deg": 20}]})
        panneau = Produit.objects.create(
            company=self.company, nom="Panneau PV 550W mono",
            sku="PV81-PAN", prix_vente=Decimal("1234"),
            prix_achat=Decimal("789"), quantite_stock=100)
        onduleur = Produit.objects.create(
            company=self.company, nom="Onduleur réseau 10kW triphasé",
            sku="PV81-OND", prix_vente=Decimal("12345"),
            prix_achat=Decimal("9876"), quantite_stock=10)
        # PVFCH (fondateur 20/08/2026) — « never invent numbers » : un schéma
        # unifilaire ne se dessine QU'À PARTIR des fiches techniques du
        # matériel. Sans elles, ``rendre_schema_du_devis`` rend ``None``.
        FicheTechnique.objects.create(
            company=self.company, produit=panneau, type_fiche="module",
            pmax_wc=Decimal("550.00"), voc_v=Decimal("49.90"),
            isc_a=Decimal("14.02"), vmp_v=Decimal("41.80"),
            imp_a=Decimal("13.16"),
            temp_coeff_voc_pct_c=Decimal("-0.270"),
            temp_coeff_pmax_pct_c=Decimal("-0.350"))
        FicheTechnique.objects.create(
            company=self.company, produit=onduleur, type_fiche="onduleur",
            ond_ac_kw=Decimal("10.00"), ond_phases=3, ond_n_mppt=2,
            ond_mppt_v_min=Decimal("200.0"), ond_mppt_v_max=Decimal("950.0"),
            ond_v_max_abs=Decimal("1100.0"),
            ond_i_max_mppt_a=Decimal("26.0"),
            ond_rendement_euro_pct=Decimal("98.0"), ond_bat_aucune=True)
        LigneDevis.objects.create(
            devis=self.devis, produit=panneau,
            designation="Panneau PV 550W mono", quantite=14,
            prix_unitaire=Decimal("1234"))
        LigneDevis.objects.create(
            devis=self.devis, produit=onduleur,
            designation="Onduleur réseau 10kW triphasé", quantite=1,
            prix_unitaire=Decimal("12345"))

    def _concevoir(self):
        from apps.ventes.electrical_service import build_electrical_design
        return build_electrical_design(self.devis)

    def _token(self):
        jeton = str(uuid.uuid4())
        # L-NIV (24/08) : un lien NEUF vaut 'standard' (SLD/câbles dégradés) —
        # ces pins du dossier technique complet passent en 'confiance'.
        ShareLink.objects.create(
            company=self.company, devis=self.devis, token=jeton,
            niveau=ShareLink.NIVEAU_CONFIANCE)
        return jeton


class PropositionSldTest(MontageDevisElectrique, TestCase):
    def test_none_sans_conception_electrique(self):
        self.assertIsNone(self.devis.electrical_design)
        self.assertIsNone(_safe_sld_svg(self.devis))

    def test_svg_apres_conception(self):
        self._concevoir()
        svg = _safe_sld_svg(self.devis)
        self.assertIsNotNone(svg)
        self.assertTrue(svg.startswith('<svg'))
        self.assertTrue(svg.endswith('</svg>'))
        self.assertIn('Schéma unifilaire', svg)
        self.assertIn('Client PV81', svg)      # cartouche : son propre nom
        self.assertIn('DV-PV81-1', svg)

    def test_aucun_prix_dans_le_svg(self):
        self._concevoir()
        svg = _safe_sld_svg(self.devis)
        # Aucun vocabulaire monétaire (les coordonnées SVG, elles, sont des
        # nombres nus : on n'y cherche donc pas des chiffres au hasard mais
        # les MONTANTS tels qu'ils s'écriraient s'ils fuyaient).
        for interdit in ('prix', 'marge', 'mad', 'ttc', 'remise', 'total'):
            self.assertNotIn(interdit, svg.lower())
        for montant in ('1 234', '12 345', '1234,00', '12345,00',
                        '17 276', '29 621'):
            self.assertNotIn(montant, svg)

    def test_servi_par_le_jeton_public(self):
        self._concevoir()
        resp = DjangoClient().get(
            '/api/django/public/proposal/%s/data/' % self._token())
        self.assertEqual(resp.status_code, 200)
        self.assertIn('sld_svg', resp.json())
        self.assertIn('<svg', resp.json()['sld_svg'])

    def test_cle_toujours_presente_meme_sans_design(self):
        # Une clé absente forcerait la page publique à deviner : elle vaut
        # None, jamais rien.
        resp = DjangoClient().get(
            '/api/django/public/proposal/%s/data/' % self._token())
        self.assertEqual(resp.status_code, 200)
        charge = resp.json()
        self.assertIn('sld_svg', charge)
        self.assertIsNone(charge['sld_svg'])

    def test_lecture_pure_aucune_ecriture(self):
        self._concevoir()
        self.devis.refresh_from_db()
        statut, empreinte = self.devis.statut, self.devis.electrical_design_hash
        _safe_sld_svg(self.devis)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, statut)
        self.assertEqual(self.devis.electrical_design_hash, empreinte)
        self.assertEqual(self.devis.lignes.count(), 2)


class SchemaRefuseUneConfigurationNonConformeTest(TestCase):
    """DEV-202608-0016 — le schéma ne DESSINE PAS un montage impossible.

    Le devis du fondateur : l'outil 3D a posé 25 Canadian Solar 710 Wc
    (Isc 18,59 A par chaîne) sur un Deye 5 kW monophasé dont chaque entrée MPPT
    admet 17 A en court-circuit. Le moteur répartissait 5 chaînes de 5 sur les
    2 entrées — « MPPT 1 · 3 chaînes », soit 55,8 A dans une entrée à 17 A — et
    le dessinait sans broncher, sur une pièce technique destinée au
    gestionnaire de réseau.

    Les fiches sont COMPLÈTES ici : le refus vient de la CONFORMITÉ, pas de
    PVFCH — et le test le prouve en vérifiant qu'aucune fiche ne manque.
    """

    def setUp(self):
        self.company = Company.objects.create(nom="Acme", slug="dev16-acme")
        self.crm_client = Client.objects.create(
            company=self.company, nom="Client DEV16",
            email="dev16@example.com")
        self.devis = Devis.objects.create(
            company=self.company, reference="DV-DEV16-1",
            client=self.crm_client,
            statut=Devis.Statut.ENVOYE,
            roof_layout={"_pans_geometry": [
                {"label": "Sud", "nb_panneaux": 25, "azimut_deg": 180,
                 "inclinaison_deg": 20}]})
        # Canadian Solar CS7N-710TB-AG — les valeurs du seeder (PAN-CS-710).
        panneau = Produit.objects.create(
            company=self.company, nom="Panneau Canadien Solar 710W",
            sku="DEV16-PAN", prix_vente=Decimal("1500"),
            prix_achat=Decimal("1100"), quantite_stock=100)
        # Deye SUN-5K-SG05LP1-EU — les chiffres du seeder (OND-H-DEY-5M) :
        # 13 A par entrée, 17 A d'Isc admissible.
        onduleur = Produit.objects.create(
            company=self.company, nom="Onduleur hybride Deye 5kW Monophasé",
            sku="DEV16-OND", prix_vente=Decimal("14000"),
            prix_achat=Decimal("11000"), quantite_stock=10)
        FicheTechnique.objects.create(
            company=self.company, produit=panneau, type_fiche="module",
            pmax_wc=Decimal("710.00"), voc_v=Decimal("48.30"),
            isc_a=Decimal("18.59"), vmp_v=Decimal("40.40"),
            imp_a=Decimal("17.59"),
            temp_coeff_voc_pct_c=Decimal("-0.250"),
            temp_coeff_pmax_pct_c=Decimal("-0.290"))
        FicheTechnique.objects.create(
            company=self.company, produit=onduleur, type_fiche="onduleur",
            ond_ac_kw=Decimal("5.00"), ond_phases=1, ond_n_mppt=2,
            ond_mppt_v_min=Decimal("125.0"), ond_mppt_v_max=Decimal("425.0"),
            ond_v_max_abs=Decimal("500.0"),
            ond_i_max_mppt_a=Decimal("13.0"),
            ond_isc_max_mppt_a=Decimal("17.0"),
            ond_v_demarrage_v=Decimal("125.0"),
            ond_bat_v_min=Decimal("40.0"), ond_bat_v_max=Decimal("60.0"))
        LigneDevis.objects.create(
            devis=self.devis, produit=panneau,
            designation="Panneau Canadien Solar 710W", quantite=25,
            prix_unitaire=Decimal("1500"))
        LigneDevis.objects.create(
            devis=self.devis, produit=onduleur,
            designation="Onduleur hybride Deye 5kW Monophasé", quantite=1,
            prix_unitaire=Decimal("14000"))

    def _concevoir(self):
        from apps.ventes.electrical_service import build_electrical_design
        return build_electrical_design(self.devis)

    def test_les_fiches_sont_completes_le_refus_n_est_pas_pvfch(self):
        from apps.ventes.electrical_service import fiches_manquantes_du_devis
        self.assertEqual(fiches_manquantes_du_devis(self.devis), [])

    def test_l_etude_porte_le_bloquant_avec_les_amperes_des_fiches(self):
        design = self._concevoir()
        bloquants = design['conformite']['bloquants']
        self.assertFalse(design['conformite']['conforme'])
        self.assertTrue(bloquants)
        joint = ' '.join(bloquants)
        self.assertIn('55,8 A', joint)      # 3 × 18,59 A sur l'entrée MPPT 1
        self.assertIn('17,0 A', joint)      # la borne PUBLIÉE de l'entrée

    def test_aucun_schema_pour_une_configuration_non_conforme(self):
        from apps.ventes.electrical_service import rendre_schema_du_devis
        self._concevoir()
        self.assertIsNone(rendre_schema_du_devis(self.devis))
        self.assertIsNone(_safe_sld_svg(self.devis))

    def test_le_motif_est_lisible_et_nomme_la_non_conformite(self):
        from apps.ventes.electrical_service import (
            motifs_non_conformite_du_devis)
        self._concevoir()
        motifs = motifs_non_conformite_du_devis(self.devis)
        self.assertTrue(motifs)
        self.assertTrue(motifs[0].startswith(
            'Configuration électrique non conforme :'), motifs[0])
        self.assertIn('17,0 A', ' '.join(motifs))

    def test_la_page_publique_n_affiche_aucun_schema(self):
        self._concevoir()
        jeton = str(uuid.uuid4())
        # L-NIV (24/08) : un lien NEUF vaut 'standard' (SLD/câbles dégradés) —
        # ces pins du dossier technique complet passent en 'confiance'.
        ShareLink.objects.create(
            company=self.company, devis=self.devis, token=jeton,
            niveau=ShareLink.NIVEAU_CONFIANCE)
        resp = DjangoClient().get(
            '/api/django/public/proposal/%s/data/' % jeton)
        self.assertEqual(resp.status_code, 200)
        charge = resp.json()
        self.assertIn('sld_svg', charge)
        self.assertIsNone(charge['sld_svg'])

    def test_le_refus_n_ecrit_ni_statut_ni_ligne(self):
        """Règle #4 — refuser un dessin ne touche pas le document."""
        self._concevoir()
        self.devis.refresh_from_db()
        statut = self.devis.statut
        from apps.ventes.electrical_service import rendre_schema_du_devis
        rendre_schema_du_devis(self.devis)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, statut)
        self.assertEqual(self.devis.lignes.count(), 2)


class ConceptionElectriquePubliqueTest(MontageDevisElectrique, TestCase):
    """Décision fondateur 2026-08-18 — LE DÉTAIL ÉLECTRIQUE EST EXPOSÉ AU CLIENT.

    Le client paie « Tableau De Protection AC/DC » et « Accessoires » sans
    jamais savoir ce qu'il y a dedans. Le bloc `conception_electrique` de la
    charge utile publique le lui dit — chaînes, organes nominatifs avec leurs
    calibres, sections et longueurs de câble — et RIEN d'autre.

    Trois garanties, exactement celles demandées :
      1. le bloc apparaît quand l'étude électrique existe ;
      2. il est absent (None) sinon — jamais une composition fabriquée ;
      3. aucun champ hors liste blanche ne franchit la frontière publique.

    Réutilise le montage de PropositionSldTest (même devis, même jeton).
    """

    #: Ce qui ne doit JAMAIS sortir : nomenclature d'achat, paramètres du
    #: calcul, verdicts d'ingénierie, tensions de chaîne, chute de tension.
    INTERDITS_RACINE = ('bom', 'parametres', 'conformite',
                        'ratio_dc_ac', 'ratio_ac_dc', 'note')

    def test_absent_sans_conception_electrique(self):
        self.assertIsNone(self.devis.electrical_design)
        self.assertIsNone(_conception_electrique_publique(self.devis))

    def test_present_apres_conception(self):
        self._concevoir()
        bloc = _conception_electrique_publique(self.devis)
        self.assertIsNotNone(bloc)
        # RECALÉ le 24/08/2026 (L-1V) : le payload sort désormais PRÉ-ROUTÉ.
        # Aux trois clés d'origine s'ajoutent les groupes AC/DC/communs
        # décidés par le MOTEUR (`Protection.cote`). L'assertion d'avant
        # épinglait l'époque où la page rangeait elle-même chaque organe en
        # cherchant « dc » dans sa désignation — l'heuristique qui a fait
        # disparaître tout le côté continu de la fiche du client le jour où
        # l'anticopie a fusionné les lignes du kit.
        self.assertEqual(
            set(bloc), {'chaines', 'protections', 'protections_dc',
                        'protections_ac', 'protections_communes', 'cables'})
        # Les clés sont TOUJOURS là (une page qui ferait `.map()` sur
        # `undefined` planterait), et l'étude dit au moins quelque chose.
        for cle in ('chaines', 'protections', 'protections_dc',
                    'protections_ac', 'protections_communes', 'cables'):
            self.assertIsInstance(bloc[cle], list)
        self.assertTrue(any(bloc.values()), 'bloc public entièrement vide')

    def test_aucun_champ_hors_liste_blanche(self):
        self._concevoir()
        bloc = _conception_electrique_publique(self.devis)
        interne = self.devis.electrical_design
        # (a) rien de l'étude interne ne s'invite à la racine du bloc public…
        for cle in self.INTERDITS_RACINE:
            self.assertNotIn(cle, bloc, f"« {cle} » ne doit pas être publié")
        # …et ces clés existent BIEN dans le contrat interne : le test prouve
        # donc un retrait, pas une absence de départ.
        self.assertIn('bom', interne)
        self.assertIn('parametres', interne)
        # (b) chaque élément est projeté sur SA liste blanche, clé par clé.
        for chaine in bloc['chaines']:
            self.assertTrue(set(chaine) <= set(_PUBLIC_CHAINE), chaine)
        for cle in ('protections', 'protections_dc', 'protections_ac',
                    'protections_communes'):
            for organe in bloc[cle]:
                self.assertTrue(set(organe) <= set(_PUBLIC_PROTECTION), organe)
        # Le `cote` posé par le moteur reste INTERNE : le client lit des
        # groupes déjà routés, jamais le champ qui a servi à les router.
        for organe in bloc['protections']:
            self.assertNotIn('cote', organe)
        for cable in bloc['cables']:
            self.assertTrue(set(cable) <= set(_PUBLIC_CABLE), cable)
        # (c) les grandeurs d'ingénierie par élément restent côté vendeur.
        for chaine in bloc['chaines']:
            for cle in ('vmp_froid_v', 'voc_froid_v', 'vmp_chaud_v', 'conforme'):
                self.assertNotIn(cle, chaine)
        for cable in bloc['cables']:
            self.assertNotIn('chute_pct', cable)

    def test_aucun_prix_dans_le_bloc_public(self):
        self._concevoir()
        texte = str(_conception_electrique_publique(self.devis)).lower()
        for interdit in ('prix', 'marge', 'mad', 'ttc', 'remise', 'total',
                         'achat'):
            self.assertNotIn(interdit, texte)
        # Les montants du devis, tels qu'ils s'écriraient s'ils fuyaient.
        for montant in ('1234', '12345', '1 234', '12 345'):
            self.assertNotIn(montant, texte)

    def test_servi_par_le_jeton_public(self):
        self._concevoir()
        resp = DjangoClient().get(
            '/api/django/public/proposal/%s/data/' % self._token())
        self.assertEqual(resp.status_code, 200)
        bloc = resp.json()['conception_electrique']
        self.assertIsNotNone(bloc)
        # RECALÉ le 24/08/2026 (L-1V) — cf. `test_present_apres_conception`.
        self.assertEqual(
            set(bloc), {'chaines', 'protections', 'protections_dc',
                        'protections_ac', 'protections_communes', 'cables'})

    def test_cle_toujours_presente_meme_sans_design(self):
        # Une clé absente forcerait la page publique à deviner : elle vaut
        # None, jamais rien.
        resp = DjangoClient().get(
            '/api/django/public/proposal/%s/data/' % self._token())
        self.assertEqual(resp.status_code, 200)
        charge = resp.json()
        self.assertIn('conception_electrique', charge)
        self.assertIsNone(charge['conception_electrique'])

    def test_valeur_absente_omise_jamais_un_zero(self):
        # Le contrat interne peut porter un None (grandeur non calculée) : la
        # clé DISPARAÎT du bloc public plutôt que de valoir 0 — la page web
        # applique la règle dure « valeur absente ⇒ rien affiché ».
        self._concevoir()
        design = dict(self.devis.electrical_design)
        design['cables'] = [{'liaison': 'Chaîne 1 → coffret DC',
                             'longueur_m': None, 'section_mm2': 6,
                             'chute_pct': 0.62}]
        self.devis.electrical_design = design
        self.devis.save(update_fields=['electrical_design'])
        cable = _conception_electrique_publique(self.devis)['cables'][0]
        self.assertEqual(cable, {'liaison': 'Chaîne 1 → coffret DC',
                                 'section_mm2': 6})

    def test_lecture_pure_aucune_ecriture_du_bloc_public(self):
        self._concevoir()
        self.devis.refresh_from_db()
        statut, empreinte = self.devis.statut, self.devis.electrical_design_hash
        _conception_electrique_publique(self.devis)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, statut)
        self.assertEqual(self.devis.electrical_design_hash, empreinte)
        self.assertEqual(self.devis.lignes.count(), 2)


def _cles_du_contrat_schema_electrique():
    """Toutes les clés (à toute profondeur) des exemples du contrat
    ``schema_electrique.json`` : la liste blanche de la charge publique."""
    import json
    import pathlib

    chemin = (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
              / 'schema_electrique.json')
    contrat = json.loads(chemin.read_text(encoding='utf-8'))
    cles = set()

    def parcourir(valeur):
        if isinstance(valeur, dict):
            cles.update(valeur)
            for v in valeur.values():
                parcourir(v)
        elif isinstance(valeur, list):
            for v in valeur:
                parcourir(v)

    for nom in ('exemple', 'exemple_standard', 'exemple_champ_sans_repartition'):
        parcourir(contrat[nom])
    return cles


class SchemaElectriquePubliqueTest(MontageDevisElectrique, TestCase):
    """SCHEL-B3 (lot 6) — la clé additive ``schema_electrique`` de la page
    client : un document par option publiée, aucune clé hors contrat, aucun
    prix, ``prix_achat`` jamais ; absente quand la case « Schéma unifilaire »
    est décochée ; aucune écriture (empreinte rangée intacte)."""

    def _charge(self, **lien):
        jeton = str(uuid.uuid4())
        ShareLink.objects.create(company=self.company, devis=self.devis,
                                 token=jeton, **lien)
        resp = DjangoClient().get('/api/django/public/proposal/%s/data/' % jeton)
        self.assertEqual(resp.status_code, 200)
        return resp.json()

    def test_un_document_sous_la_cle_de_l_option_publiee(self):
        from core.electrique.schema_electrique import CLES_DOCUMENT
        self._concevoir()
        charge = self._charge(niveau=ShareLink.NIVEAU_CONFIANCE)
        options = charge['schema_electrique']['options']
        self.assertEqual(set(options), {'sans_batterie', 'avec_batterie'})
        self.assertIsNone(options['avec_batterie'])      # mono-option réseau
        doc = options['sans_batterie']
        self.assertEqual(tuple(doc), CLES_DOCUMENT)
        self.assertEqual(doc['source'], 'conception_devis')
        self.assertEqual(doc['panneaux']['nombre'], 14)
        self.assertEqual(sum(c['nb_panneaux'] for c in doc['chaines']), 14)
        self.assertEqual(doc['onduleurs'][0]['nombre'], 1)
        self.assertIsNone(doc['batterie'])
        self.assertFalse(doc['calibres_masques'])

    def test_le_fichier_a_envoyer_porte_le_schema_de_la_page(self):
        """Fondateur 03/12/2026 — ``GET devis/<id>/schema-unifilaire/
        ?destinataire=client`` (le schéma à envoyer au client qui ne le trouve
        pas) : SANS simulacre, son enveloppe EST celle que la page sert au lien
        que le client tient, aux deux niveaux ; rien à envoyer tant qu'aucune
        étude n'est rangée — et la page se prépare sans erreur dans tous les cas."""
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient

        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username="pv81_vendeur", password="x",
            role_legacy="responsable", company=self.company))
        url = ("/api/django/ventes/devis/%s/schema-unifilaire/"
               "?destinataire=client&format=" % self.devis.id)
        with self.assertNoLogs('apps.ventes.diagram_views', level='WARNING'):
            vide = api.get(url + "pdf")
            self.assertEqual(vide.status_code, 404)
            self.assertIn("Aucun schéma électrique à envoyer", vide.json()["detail"])
            self._concevoir()
            for niveau in (ShareLink.NIVEAU_CONFIANCE, ShareLink.NIVEAU_STANDARD):
                ShareLink.objects.filter(devis=self.devis).delete()
                page = self._charge(niveau=niveau)['schema_electrique']
                fichier = api.get(url + "json")
                self.assertEqual(fichier.status_code, 200)
                self.assertEqual(fichier.json()['schema_electrique'], page)
                self.assertTrue(fichier.json()['svg'].startswith('<svg'))
                self.assertEqual(
                    page['options']['sans_batterie']['calibres_masques'],
                    niveau == ShareLink.NIVEAU_STANDARD)
            # La case « Schéma » décochée retire le schéma de la PAGE, pas du
            # fichier : ici c'est le vendeur qui choisit de l'envoyer.
            ShareLink.objects.filter(devis=self.devis).delete()
            self.assertNotIn('schema_electrique', self._charge(
                niveau=ShareLink.NIVEAU_STANDARD, sections={'sld': False}))
            self.assertEqual(
                api.get(url + "json").json()['schema_electrique'], page)

    def test_aucune_cle_hors_contrat_aucun_prix(self):
        self._concevoir()
        bloc = self._charge(niveau=ShareLink.NIVEAU_CONFIANCE)['schema_electrique']
        permises = _cles_du_contrat_schema_electrique()
        servies = set()

        def parcourir(valeur):
            if isinstance(valeur, dict):
                servies.update(valeur)
                for v in valeur.values():
                    parcourir(v)
            elif isinstance(valeur, list):
                for v in valeur:
                    parcourir(v)

        parcourir(bloc)
        self.assertEqual(servies - permises, set())
        texte = str(bloc).lower()
        for interdit in ('prix', 'marge', 'achat', 'mad', 'ttc', 'remise', 'total'):
            self.assertNotIn(interdit, texte)
        for montant in ('1234', '12345', '9876', '789'):
            self.assertNotIn(montant, texte)

    def test_niveau_standard_calibres_masques(self):
        self._concevoir()
        doc = self._charge(niveau=ShareLink.NIVEAU_STANDARD)[
            'schema_electrique']['options']['sans_batterie']
        self.assertTrue(doc['calibres_masques'])
        for coffret in (doc['coffret_dc'], doc['coffret_ac']):
            for organe in (coffret or {}).get('organes') or ():
                self.assertIsNone(organe['calibre'])
        self.assertIsNone(doc['liaisons']['ac']['section_mm2'])

    def test_absente_quand_la_case_schema_est_decochee(self):
        self._concevoir()
        charge = self._charge(niveau=ShareLink.NIVEAU_CONFIANCE,
                              sections={'sld': False})
        self.assertNotIn('schema_electrique', charge)

    def test_lecture_pure_empreinte_rangee_intacte(self):
        self._concevoir()
        self.devis.refresh_from_db()
        avant = (self.devis.statut, self.devis.electrical_design,
                 self.devis.electrical_design_hash)
        self._charge(niveau=ShareLink.NIVEAU_CONFIANCE)
        self.devis.refresh_from_db()
        self.assertEqual((self.devis.statut, self.devis.electrical_design,
                          self.devis.electrical_design_hash), avant)
        self.assertEqual(self.devis.lignes.count(), 2)


class DevisSigneGardeSonDessinTest(MontageDevisElectrique, TestCase):
    """P102-12 a rendu entiers les textes du schéma unifilaire. Le dessin est
    recalculé à chaque lecture : un devis déjà signé garde, à l'octet, celui
    qu'il a signé. Montage : 14 panneaux et un onduleur hybride sans batterie,
    le cas où la page du client affiche ``sld_svg``."""

    #: sha256 du SVG rendu par le code d'avant P102-12 (``fad68a2562~1``) pour
    #: ce montage (``annexe`` : devis créé en novembre, autre date au
    #: cartouche). Une référence d'archive : elle ne se refige pas.
    DESSIN_SIGNE = {
        ShareLink.NIVEAU_CONFIANCE: "b9633526658fe190edd7df7fd24f388647147c5872a1284ba6b8828f232bb59d",
        "annexe": "08d2682233bd559d845185f6c5e2b0c4899dacceffa78610b56a72ee3cf90c16",
        ShareLink.NIVEAU_STANDARD: "585003ec253e6bb19c1a594600bfd095b211e0f0295261b96ebeffd48e71b98b",
    }

    def setUp(self):
        super().setUp()
        nom = "Onduleur hybride Deye 10kW Triphasé"
        Produit.objects.filter(sku="PV81-OND").update(nom=nom)
        FicheTechnique.objects.filter(type_fiche="onduleur").update(
            ond_bat_aucune=False, ond_bat_v_min=Decimal("40"), ond_bat_v_max=Decimal("60"))
        LigneDevis.objects.filter(devis=self.devis, quantite=1).update(designation=nom)
        self.devis = Devis.objects.get(pk=self.devis.pk)
        self._concevoir()

    #: Doublure de l'instant de mise en service des textes entiers.
    INSTANT = datetime.datetime(2026, 12, 20, 9, tzinfo=datetime.timezone.utc)

    def _en_service(self):
        return mock.patch(
            "apps.ventes.selectors_deploiement.instant_schema_textes_entiers", return_value=self.INSTANT)

    def _dates(self, envoi, *, signe_le=None, **champs):
        """Le devis envoyé le jour ``envoi`` ; signé électroniquement si ``signe_le``."""
        utc = datetime.timezone.utc
        envoi = datetime.datetime(*envoi, 10, tzinfo=utc)
        if signe_le:
            champs.update(statut=Devis.Statut.ACCEPTE, date_acceptation=datetime.date(*signe_le))
            DevisSignature.objects.create(
                company=self.company, devis=self.devis, signataire_nom="Client PV81",
                consentement_explicite=True, signed_at=datetime.datetime(*signe_le, 10, tzinfo=utc))
        Devis.objects.filter(pk=self.devis.pk).update(date_envoi=envoi, date_creation=envoi, **champs)
        self.devis = Devis.objects.get(pk=self.devis.pk)

    def _page(self, niveau=ShareLink.NIVEAU_CONFIANCE):
        ShareLink.objects.filter(devis=self.devis).delete()
        jeton = self._token()
        ShareLink.objects.filter(token=jeton).update(niveau=niveau)
        resp = DjangoClient().get("/api/django/public/proposal/%s/data/" % jeton)
        self.assertEqual(resp.status_code, 200)
        return resp.json()["sld_svg"]

    def _annexe(self):
        from apps.ventes.quote_engine.builder import build_quote_data
        return build_quote_data(self.devis, {"include_annexe_technique": True})["sld_svg"]

    def _coupes(self, svg):
        return [t for t in re.findall(r"<text[^>]*>([^<]*)</text>", svg) if t.endswith("…")]

    def _assert_dessin_signe(self, svg, reference):
        self.assertTrue(self._coupes(svg), "le dessin signé porte ses textes coupés")
        self.assertEqual(hashlib.sha256(svg.encode()).hexdigest(), self.DESSIN_SIGNE[reference])

    def test_la_page_d_un_devis_signe_garde_le_dessin_signe(self):
        """Envoyé et signé en décembre, règles de calcul courantes."""
        self._dates((2026, 12, 15), signe_le=(2026, 12, 17))
        for niveau in (ShareLink.NIVEAU_CONFIANCE, ShareLink.NIVEAU_STANDARD):
            with self.subTest(niveau=niveau):
                self._assert_dessin_signe(self._page(niveau), niveau)

    def test_l_annexe_d_un_devis_signe_garde_le_dessin_signe(self):
        """Envoyé avant la coupure du schéma en blocs et signé avant son
        retrait : l'annexe du PDF imprime encore cette planche."""
        self._dates((2026, 12, 15), signe_le=(2026, 12, 17))
        self.assertNotIn("Schéma unifilaire", self._annexe())
        DevisSignature.objects.filter(devis=self.devis).delete()
        self._dates((2026, 11, 10), signe_le=(2026, 11, 12), regles_calcul=14)
        self._assert_dessin_signe(self._annexe(), "annexe")

    def test_un_devis_accepte_a_la_main_garde_aussi_son_dessin(self):
        """Accepté sans signature électronique, avant la mise en service."""
        self._dates((2026, 12, 15), statut=Devis.Statut.ACCEPTE, date_acceptation=datetime.date(2026, 12, 17))
        with self._en_service():
            self._assert_dessin_signe(self._page(), ShareLink.NIVEAU_CONFIANCE)

    def test_accepte_a_la_main_le_jour_de_la_mise_en_service(self):
        """L'acceptation à la main n'a pas d'heure : le jour même garde
        l'ancien dessin, le lendemain prend celui du jour."""
        accepte = {"statut": Devis.Statut.ACCEPTE}
        with self._en_service():
            self._dates((2026, 12, 15), date_acceptation=datetime.date(2026, 12, 20), **accepte)
            self._assert_dessin_signe(self._page(), ShareLink.NIVEAU_CONFIANCE)
            self._dates((2026, 12, 15), date_acceptation=datetime.date(2026, 12, 21), **accepte)
            svg = self._page()
        self.assertIn("<svg", svg)
        self.assertEqual(self._coupes(svg), [])

    def test_signe_le_jour_de_la_mise_en_service_l_heure_decide(self):
        """La signature électronique a une heure (10 h) : c'est elle qui compte."""
        self._dates((2026, 12, 15), signe_le=(2026, 12, 20))
        with self._en_service():
            self.assertEqual(self._coupes(self._page()), [])
        DevisSignature.objects.filter(devis=self.devis).update(signed_at=self.INSTANT - datetime.timedelta(hours=1))
        self.devis = Devis.objects.get(pk=self.devis.pk)
        with self._en_service():
            self._assert_dessin_signe(self._page(), ShareLink.NIVEAU_CONFIANCE)

    def test_les_autres_regles_lisent_toujours_le_jour_meme_comme_apres(self):
        """Toit plat et une page sans économie : la veille compte comme avant,
        le jour même comme après."""
        from apps.ventes.domain.regles_calcul import accepte_ou_signe_avant_retrait, toit_plat_ouvert
        from apps.ventes.quote_engine.ci.onepage import drapeau_une_page_sans_economie
        accepte = {"statut": Devis.Statut.ACCEPTE, "regles_calcul": 14}
        for jour, apres in ((5, False), (6, True)):
            with self.subTest(regle="toit plat", jour=jour):
                self._dates((2026, 11, 10), date_acceptation=datetime.date(2026, 12, jour), **accepte)
                self.assertIs(toit_plat_ouvert(self.devis), apres)
        for jour, apres in ((19, False), (20, True)):
            self._dates((2026, 11, 10), date_acceptation=datetime.date(2026, 12, jour), **accepte)
            with self.subTest(regle="une page", jour=jour), mock.patch(
                    "apps.ventes.selectors_deploiement.instant_une_page_sans_economie", return_value=self.INSTANT):
                self.assertIs(accepte_ou_signe_avant_retrait(self.devis, self.INSTANT), not apres)
                self.assertIs(bool(drapeau_une_page_sans_economie(
                    self.devis, {"pdf_mode": "onepage", "savings_estimated": True})), apres)

    def test_un_devis_envoye_non_signe_prend_le_dessin_du_jour(self):
        self._dates((2026, 12, 15), statut=Devis.Statut.ENVOYE)
        with self._en_service():
            svg = self._page()
        self.assertIn("<svg", svg)
        self.assertEqual(self._coupes(svg), [])

    def test_signe_apres_la_mise_en_service_le_dessin_ne_revient_pas(self):
        """Le client a lu les textes entiers : signer ne les recoupe pas."""
        self._dates((2026, 12, 15), statut=Devis.Statut.ENVOYE)
        with self._en_service():
            lu = self._page()
            self._dates((2026, 12, 15), signe_le=(2026, 12, 21))
            self.assertEqual(self._page(), lu)
        self.assertEqual(self._coupes(lu), [])

    def test_relie_a_un_calepinage_le_devis_signe_garde_son_dessin(self):
        from apps.calepinage.models import Calepinage
        Calepinage.objects.create(
            company=self.company, devis=self.devis, client=self.crm_client, titre="PV81",
            roof_layout={"version": 2, "zones": []})
        self._dates((2026, 11, 10), signe_le=(2026, 11, 12), regles_calcul=14)
        with self._en_service():
            self._assert_dessin_signe(self._annexe(), "annexe")
            self._assert_dessin_signe(self._page(), "annexe")

    def test_le_pdf_signe_stocke_est_remis_sans_etre_refait(self):
        """« Télécharger » compare les données du jour à celles du fichier
        stocké : le dessin signé n'a pas bougé, le fichier est remis tel quel."""
        from apps.ventes.quote_engine import clean_pdf_options
        from apps.ventes.quote_engine.builder import build_quote_data, empreinte_donnees_pdf
        self._dates((2026, 11, 10), signe_le=(2026, 11, 12), regles_calcul=14)
        options = clean_pdf_options({"include_annexe_technique": True})
        donnees = build_quote_data(
            self.devis, dict(options, _embed_roof_render=True, _embed_calepinage_planche=True))
        self._assert_dessin_signe(donnees["sld_svg"], "annexe")
        cle = "devis/%s/signe.pdf" % self.company.pk
        Devis.objects.filter(pk=self.devis.pk).update(
            fichier_pdf=cle, pdf_render_meta={"options": options, "empreinte": empreinte_donnees_pdf(donnees)})
        from rest_framework.test import APIClient
        api = APIClient()
        api.force_authenticate(User.objects.create_user(
            username="pv81-resp", password="x", role_legacy="responsable", company=self.company))
        with self._en_service(), \
                mock.patch("apps.ventes.quote_engine.builder.generate_premium_devis_pdf",
                           return_value="refait.pdf") as refait, \
                mock.patch("apps.ventes.utils.pdf.download_pdf", return_value=b"%PDF-1.4 signe") as lecture:
            resp = api.get("/api/django/ventes/devis/%s/telecharger-pdf/" % self.devis.pk)
        self.assertEqual(resp.status_code, 200)
        refait.assert_not_called()
        lecture.assert_called_once_with(cle)

    def test_l_instant_lu_est_pose_par_la_mise_en_service(self):
        from apps.ventes import selectors_deploiement as deploiement
        self.addCleanup(deploiement.oublier_instant_retrait_coupures)
        deploiement.oublier_instant_retrait_coupures()
        self.assertIsNone(deploiement.instant_schema_textes_entiers())
        deploiement.marquer_mise_en_service()
        self.assertIsNotNone(deploiement.instant_schema_textes_entiers())
