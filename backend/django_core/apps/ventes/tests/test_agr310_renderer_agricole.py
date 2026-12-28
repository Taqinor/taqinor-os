"""AGR310 — renderer agricole de 3 pages (P1 eau et argent, P2 comment ça
marche, P3 équipement, prix, garanties) — rendu SEUL.

Deux étages :
  * HTML (aucune base, aucun WeasyPrint) : ``pages.build_html`` sur
    ``renderer._augment(data)`` — formalités, ancres ``figures``, absence de
    « None », d'ONEE, de CO₂, de batterie et des durées de
    ``theme.WARRANTIES`` ;
  * PDF réel (``@tag('pdf')``, WeasyPrint + PyMuPDF) : EXACTEMENT 3 pages, et
    aucun bloc de texte ne déborde sur la bande de pied (mesure du talon,
    patron ``residential.renderer._measure_page_slack``).
"""
import copy
import json
from pathlib import Path

from django.test import SimpleTestCase, tag

from apps.ventes.quote_engine.agricole import pages, renderer

try:  # PyMuPDF — dépendance du backend ; jamais requise à l'import
    import fitz
except Exception:  # pragma: no cover
    fitz = None

_CONTRATS = Path(__file__).resolve().parents[1] / 'contract_samples'

COURBE_OSP_30_8 = {'debits_m3h': [0, 12, 24, 30, 36, 39],
                   'hmt_m': [91, 85, 70, 60, 43, 34]}


def _bloc_agr3_public():
    bloc = json.loads((_CONTRATS / 'economie_pompage.json').read_text(
        encoding='utf-8'))['exemple']
    bloc.pop('vue_interne', None)
    return bloc


def _ligne(designation, qte, pu, **extra):
    it = {'designation': designation, 'marque': '', 'quantite': qte,
          'prix_unit_ht': pu, 'prix_unit_ttc': round(pu * 1.2, 2),
          'taux_tva': 20.0, 'role_pompage': None, 'courbe_pompe': None,
          'garantie_mois': None, 'garantie_production_mois': None,
          'ordre': 0}
    it.update(extra)
    return it


def _totaux(items):
    ht = round(sum(it['prix_unit_ht'] * it['quantite'] for it in items), 2)
    tva = round(ht * 0.2, 2)
    return {'ht_brut': ht, 'remise': 0.0, 'arrondi': 0.0, 'ht_net': ht,
            'tva': tva, 'ttc': round(ht + tva, 2)}


def data_complete(nb_lignes_extra=0, nb_options=1):
    """Charge utile ``build_quote_data`` d'un devis de pompage complet —
    valeurs de l'``exemple`` du contrat AGR2 (illustratives)."""
    items = [
        _ligne('Pompe immergée OSP 30/8 10 CV', 1, 15000.0,
               role_pompage='pompe', garantie_mois=36,
               courbe_pompe=copy.deepcopy(COURBE_OSP_30_8)),
        _ligne('VARIATEUR VEICHI SI23 7.5KW 380V', 1, 6000.0,
               role_pompage='variateur_pompage', garantie_mois=18),
        _ligne('Panneau mono 550W', 14, 1100.0),
        _ligne('Structures acier', 14, 375.0),
    ]
    for i in range(nb_lignes_extra):
        items.append(_ligne(f'Accessoire de pompage n°{i + 1}', 1, 250.0))
    options = [
        {'id': 90300 + i, 'designation': f'Option du kit n°{i + 1}',
         'quantite': 1.0, 'prix_unit_ht': 791.67, 'prix_unit_ttc': 950.0,
         'total_ht': 791.67, 'total_ttc': 950.0}
        for i in range(nb_options)]
    etude = {
        'mode_pompe': 'neuve',
        'besoin': {'mode': 'volume_declare', 'volume_m3_jour': 135,
                   'cultures': [], 'region': 'souss-massa'},
        'source': {'niveau_statique_m': 32, 'niveau_dynamique_m': 40,
                   'debit_exploitation_m3h': 36, 'profondeur_forage_m': 90,
                   'volume_reservoir_m3': None},
        'distance_champ_m': 25,
        'besoin_mensuel': {'m3_jour_mois': [135] * 12, 'nature': 'declare',
                           'source_et0': None},
        'production': {
            'm3_jour_mois': [140.3, 161.7, 186.0, 207.4, 219.6, 225.7,
                             228.8, 222.7, 201.3, 173.8, 146.4, 134.2],
            'source_irradiation': 'pvgis', 'mode': 'courbe'},
        'conception': {'mois_critique': 12},
        'champ': {'kwc': 7.7, 'nb_panneaux': 14},
        'ha_irrigables': {'valeur': None},
        # AMOT43 — la forme RÉELLE du producteur (``domain.pompage``).
        'provenance_pompage': {'entrees': {
            'volume_m3_jour': {'origine': 'lead', 'detail': 'client',
                               'date': '2026-09-12'},
            'niveau_dynamique_m': {'origine': 'lead',
                                   'detail': 'mesure_visite',
                                   'date': '2026-09-15'},
        }, '_empreinte': 'fixture'},
        'saisies_economie_pompage': {
            'energie_actuelle': {
                'valeur': 'butane',
                'provenance': {'origine': 'saisie', 'detail': None,
                               'date': '2026-09-12'}}},
        'pompe_cv': 10.2, 'pompe_kw': 7.5, 'hmt_m': 58.7,
        'debit_hmt_m3h': 30.5, 'm3_jour': 134.2, 'heures_pompage': 4.4,
        'champ_kwc': 7.7,
    }
    return {
        'ref': 'DEV-AGR310-01', 'date': '05/10/2026',
        'client_name': 'Ali Fellah', 'mode_installation': 'agricole',
        'pdf_mode': 'full', 'etude': etude, 'all_items': items,
        'sans_items': list(items), 'totaux_all': _totaux(items),
        'options_proposees': options,
        'payment_terms': {'acompte': 30, 'materiel': 60, 'solde': 10},
        'valid_until': '04/11/2026', 'entreprise': {'nom': 'Soleil Agri'},
        'site_url': 'soleil-agri.example', 'links': {},
        'langue_sortie': 'fr', '_economie_pompage': _bloc_agr3_public(),
    }


def data_minimale():
    """Pompe SANS courbe, aucune économie déclarée, culture inconnue."""
    d = data_complete()
    for it in d['all_items']:
        it['courbe_pompe'] = None
    d.pop('_economie_pompage')
    etude = d['etude']
    etude.pop('saisies_economie_pompage')
    etude['besoin'] = {'mode': 'fao', 'cultures': [], 'region': None,
                       'nature': 'agronomique_plein'}
    etude['besoin_mensuel'] = {'nature': 'agronomique_plein'}
    etude.pop('production')
    d['options_proposees'] = []
    return d


def html_de(data):
    return pages.build_html(renderer._augment(data))


class Agr310HtmlTests(SimpleTestCase):

    def test_formalites_et_ancres_presentes(self):
        html = html_de(data_complete())
        self.assertIn('data-formalite="declaration_8221"', html)
        self.assertIn('data-formalite="prelevement_3615"', html)
        self.assertIn('loi 82-21', html.lower())
        self.assertIn('36-15', html)
        for cle in ('pompe_hmt_m', 'pompe_debit_m3h', 'pompe_volume_m3_jour',
                    'sous_total_ht', 'total_ht', 'tva', 'total_ttc'):
            with self.subTest(cle=cle):
                self.assertIn(f'"{cle}', html)

    def test_aucune_mecanique_residentielle(self):
        html = html_de(data_complete())
        for interdit in ('ONEE', 'CO₂', 'CO2', 'atterie', '87,4',
                         'garantie fabricant', "main-d'œuvre"):
            with self.subTest(interdit=interdit):
                self.assertNotIn(interdit, html)

    def test_garanties_des_fiches_et_argent_present(self):
        html = html_de(data_complete())
        self.assertIn('Garantie constructeur de la pompe : 3 ans', html)
        self.assertIn('Garantie constructeur du variateur : 18 mois', html)
        self.assertIn('Votre argent', html)
        self.assertIn("L'aide FDA éventuelle n'est pas comptée", html)
        self.assertIn('à volume pompé égal', html)

    def test_agc11_depense_declaree_quand_l_argent_n_est_pas_publiable(self):
        """AGC11 (D-AGC-6) — rendu réel R1 (15 CV existante, butane déclaré) :
        bloc argent non publiable ⇒ page 1 VIDE d'argent. Désormais une ligne
        neutre dit la seule dépense DÉCLARÉE (``depense_actuelle.annuelle_mad``)
        — jamais une économie, un retour, ni « chiffrée après la visite » (le
        motif ici est un réglage société). Non calculée (saisie manquante) ou
        mois du calendrier non confirmés (AGQ18) ⇒ rien. Mutants : ne plus
        lire ``depense_actuelle`` / ignorer le motif calendrier ⇒ rouge."""
        from apps.ventes.economie_pompage import MOTIF_MOIS_CALENDRIER
        d = data_complete()
        bloc = d['_economie_pompage']
        bloc['publiable_client'] = False
        bloc['motifs_non_publiable'] = ['barème des charges solaires non saisi']
        bloc['depense_actuelle'] = dict(bloc.get('depense_actuelle') or {},
                                        annuelle_mad=21000.0)
        html = html_de(d)
        self.assertIn('data-agc-depense-declaree', html)
        self.assertIn('21', html.split('data-agc-depense-declaree')[1][:200])
        self.assertNotIn('chiffrée après la visite', html)
        self.assertNotIn('Économie nette', html)
        bloc['motifs_non_publiable'].append(MOTIF_MOIS_CALENDRIER)
        self.assertNotIn('data-agc-depense-declaree', html_de(d))
        bloc['motifs_non_publiable'].remove(MOTIF_MOIS_CALENDRIER)
        bloc['statut'] = 'omis'
        self.assertNotIn('data-agc-depense-declaree', html_de(d))
        # Bloc publiable : le vrai bloc argent, jamais la ligne neutre.
        self.assertNotIn('data-agc-depense-declaree', html_de(data_complete()))

    def test_fixture_minimale_sans_none_avec_motifs(self):
        html = html_de(data_minimale())
        self.assertNotIn('None', html)
        self.assertNotIn('Votre argent', html)
        self.assertIn('Courbe constructeur non disponible', html)
        self.assertIn('culture ou région inconnue', html)

    def test_trois_pages_dans_le_html(self):
        html = html_de(data_complete())
        self.assertEqual(html.count('<div class="page">'), 3)
        self.assertIn('Page 1 / 3', html)
        self.assertIn('Page 3 / 3', html)

    def test_unsupported_sans_ligne_ni_totaux(self):
        d = data_complete()
        d['all_items'] = []
        with self.assertRaises(renderer.Unsupported):
            renderer._augment(d)
        d = data_complete()
        d['totaux_all'] = {}
        with self.assertRaises(renderer.Unsupported):
            renderer._augment(d)

    def test_is_agricole(self):
        class _D:
            mode_installation = 'Agricole '
        self.assertTrue(renderer.is_agricole(_D(), {'pdf_mode': 'full'}))
        self.assertFalse(renderer.is_agricole(_D(), {'pdf_mode': 'onepage'}))
        _D.mode_installation = 'residentiel'
        self.assertFalse(renderer.is_agricole(_D(), {'pdf_mode': 'full'}))


class DevisFinalAgricole(SimpleTestCase):
    """Fondateur 19/11/2026 — « Devis final » (visite faite) : le document
    agricole ne dit plus « à confirmer par la visite » ni l'étape visite."""

    MOTS = ("confirmer par la visite", "Visite du point d")

    def _html(self, final):
        d = data_complete()
        d['etude']['hmt_composantes'] = None
        d['etude'].pop('provenance_pompage', None)
        if final:
            d['devis_final'] = True
        return html_de(d)

    def test_sans_la_case_le_document_d_hier(self):
        html = self._html(False)
        for mot in self.MOTS:
            self.assertIn(mot, html, mot)

    def test_devis_final_plus_de_visite(self):
        html = self._html(True)
        for mot in self.MOTS:
            self.assertNotIn(mot, html, mot)


class ControleForageDevisFinalD113(SimpleTestCase):
    """D-ACAL-113 — devis FINAL (visite faite) : la comparaison pompe / forage
    reste, « à vérifier à la visite » part ; nouveaux rendus seulement
    (``phrases_pdf_2511``) ; sans la case, la phrase d'hier."""

    def _html(self, **extra):
        d = data_complete()
        d['etude']['source']['debit_exploitation_m3h'] = 25
        d.update(extra)
        return html_de(d)

    def test_devis_final_nouveau_rendu_le_fait_sans_reserve(self):
        html = self._html(devis_final=True, phrases_pdf_2511=True)
        self.assertIn("Pompe 30,5 m³/h &gt; forage 25 m³/h", html)
        self.assertNotIn("à vérifier à la visite", html)

    def test_sans_case_ou_envoye_avant_la_phrase_d_hier(self):
        for extra in ({'phrases_pdf_2511': True}, {'devis_final': True}):
            self.assertIn("Pompe 30,5 m³/h &gt; forage 25 m³/h : à vérifier à la visite",
                          self._html(**extra))


class PoseEtProtectionsD112(SimpleTestCase):
    """D-ACAL-112 — le PDF ne promet « et protections » que si le devis en
    vend ; les protections sans prix sont dites « Non inclus » par leur nom.
    Nouveaux rendus seulement (``phrases_pdf_2511``)."""

    def _html(self, **extra):
        d = data_complete()
        d['etude']['kit'] = {'inclus': [
            {'cle': cle, 'role_pompage': role, 'produit': None,
             'designation': cle, 'quantite': 1, 'prix_connu': False}
            for cle, role in (('coffret_dc', 'protection_dc'),
                              ('disjoncteur_ac', 'protection_ac'),
                              ('parafoudre_ac', 'protection_ac'))],
            'options': [], 'non_inclus': ['forage', 'genie_civil']}
        d.update(extra)
        return html_de(d)

    def test_nouveau_rendu_sans_ligne_de_protection(self):
        html = self._html(phrases_pdf_2511=True)
        self.assertIn('Pose : pompe, variateur et champ solaire.', html)
        self.assertNotIn('champ solaire et protections', html)
        for nom in ('le coffret de protection DC',
                    'le disjoncteur AC variateur → pompe',
                    'le parafoudre AC variateur → pompe'):
            self.assertIn(nom, html)
        self.assertNotIn('coffret dc', html)

    def test_envoye_avant_la_coupure_la_phrase_d_hier(self):
        self.assertIn('Pose : pompe, variateur, champ solaire et protections.',
                      self._html())


class Renderer(SimpleTestCase):
    """AGQ30 (C-AGQ-028, D-AGQ-11, D-AGR-10) — « Étapes suivantes » sans
    délai chiffré, mise en service mesurée, entretien, acompte après FDA."""

    def test_etapes_suivantes_sans_delai_chiffre(self):
        import re
        for langue in ('fr', 'en', 'ar'):
            d = data_complete()
            d['langue_sortie'] = langue
            aug = renderer._augment(d)
            html = pages.build_html(aug)
            p1, _p2, p3 = html.split('<div class="page">')[1:4]
            etapes = aug['synthese']['etapes_suivantes']
            with self.subTest(langue=langue):
                self.assertEqual(len(etapes), 5)
                for e in etapes:
                    self.assertIn(e['textes'][langue], p1)
                texte = re.sub(r'<style>.*?</style>', ' ', html, flags=re.S)
                texte = re.sub(r'data:[^"\')]+', ' ', texte)
                texte = re.sub(r'<[^>]+>', ' ', texte)
                self.assertIsNone(re.search(
                    r'\b\d+\s*(jours?|semaines?|days?|weeks?|يوم|أيام|أسبوع)',
                    texte, flags=re.I))
        html = pages.build_html(renderer._augment(data_complete()))
        p1, _p2, p3 = html.split('<div class="page">')[1:4]
        self.assertIn('Étapes suivantes', p1)
        self.assertIn('débit et HMT mesurés, écart affiché contre ce devis',
                      p1)
        # D-AGQ-14 — dossier remis et formation à la mise en service.
        self.assertIn('formation à l', p1)
        self.assertIn('Entretien : nettoyage des panneaux et contrôle '
                      'annuel (contrat en option)', p1)
        self.assertIn("après l'accord FDA si vous demandez l'aide", p3)


class RendererPages23(SimpleTestCase):
    """AGQ32 (C-AGQ-030) — pages 2 et 3 lisibles."""

    def test_tva_ventilee_par_taux(self):
        d = data_complete()
        d['totaux_all']['tva_par_taux'] = [
            {'taux': 10.0, 'montant': 2100.0, 'ht_net': 21000.0},
            {'taux': 20.0, 'montant': 4130.0, 'ht_net': 20650.0}]
        p3 = pages.build_html(renderer._augment(d)).split(
            '<div class="page">')[3]
        from apps.ventes.quote_engine.montants import fmt_centimes
        self.assertIn('TVA (10 %)', p3)
        self.assertIn('TVA (20 %)', p3)
        self.assertIn(f'{fmt_centimes(2100.0)} MAD', p3)
        self.assertIn(f'{fmt_centimes(4130.0)} MAD', p3)
        self.assertEqual(p3.count('data-figure="tva_taux"'), 2)
        # Un seul taux : la ligne unique d'hier.
        p3 = pages.build_html(renderer._augment(data_complete())).split(
            '<div class="page">')[3]
        self.assertNotIn('tva_taux', p3)

    def test_barres_valeurs_et_mois_sans_besoin(self):
        d = data_complete()
        d['etude']['besoin_mensuel']['m3_jour_mois'] = (
            [0, 0] + [135] * 8 + [0, 0])
        p2 = pages.build_html(renderer._augment(d)).split(
            '<div class="page">')[2]
        self.assertIn('data-mois-sans-besoin="1"', p2)
        self.assertEqual(p2.count('data-mois-sans-besoin='), 4)
        self.assertIn('eau disponible', p2)
        self.assertIn('>228,8<', p2)  # valeur livrée de juillet
        self.assertIn('>135<', p2)

    def test_schema_deux_lignes_et_distance_libellee(self):
        p2 = pages.build_html(renderer._augment(data_complete())).split(
            '<div class="page">')[2]
        self.assertIn('Distance champ → coffret 25 m', p2)
        self.assertIn('data-ligne="eau"', p2)
        self.assertIn('data-ligne="energie"', p2)

    def test_aucune_phrase_de_reference_vide(self):
        d = data_complete()
        d['include_note_calcul'] = True
        annexe = pages.build_html(renderer._augment(d)).split(
            '<div class="page">')[4]
        self.assertNotIn('Aucune référence', annexe)
        self.assertNotIn('Références de la société', annexe)


class HtmlSansWeasy(SimpleTestCase):
    """AGQ37 (C-AGQ-035) — garde du document agricole AU PALIER PAR-MERGE
    (aucun WeasyPrint, aucune base) : les gardes PDF sont nocturnes. Le
    marqueur de page du gabarit est ``<div class="page">`` (cadre partagé
    ``residential.theme``)."""

    INTERDITS = ('prix_achat', 'docs/', 'backend/', 'None', '{', '}')
    DELAI = r'\b\d+\s*(jours?|semaines?|days?|weeks?|يوم|أيام|أسبوع)'

    def _texte(self, html):
        import re
        html = re.sub(r'<style>.*?</style>', ' ', html, flags=re.S)
        html = re.sub(r'data:[^"\')]+', ' ', html)
        return re.sub(r'<[^>]+>', ' ', html)

    def test_trois_sections_et_aucune_cle_interne(self):
        import re
        for langue in ('fr', 'en', 'ar'):
            for annexe, attendu in ((False, 3), (True, 4)):
                d = data_complete(nb_options=2)
                d['langue_sortie'] = langue
                d['include_note_calcul'] = annexe
                for it in d['all_items'] + d['options_proposees']:
                    it['prix_achat'] = 4321.0
                html = pages.build_html(renderer._augment(d))
                texte = self._texte(html)
                with self.subTest(langue=langue, annexe=annexe):
                    self.assertEqual(html.count('<div class="page">'),
                                     attendu)
                    self.assertIn(f'{attendu} / {attendu}', texte)
                    for interdit in self.INTERDITS:
                        self.assertNotIn(interdit, texte)
                    self.assertNotIn('4321', texte)
                    self.assertNotIn('4 321', texte)
                    self.assertIsNone(re.search(self.DELAI, texte, re.I))


class HeroVolumeDeclareSansCourbe(SimpleTestCase):
    """D-AMOT-7 = a (lot 69, M4) — page de garde d'une pompe SANS courbe et
    sans m³/jour calculé : le volume DÉCLARÉ par le client (pastille
    « estimation · débit déclaré par vous »), jamais « non calculé » à côté ;
    sans volume déclaré, « non calculé » comme hier ; pompe à courbe,
    inchangé. Mutant : ne plus lire le volume déclaré ⇒ rouge."""

    NON_CALCULE = 'non calculé : à confirmer par la visite'

    def _data(self, courbe=False, volume=80):
        d = data_complete()
        if not courbe:
            for it in d['all_items']:
                it['courbe_pompe'] = None
        etude = d['etude']
        for cle in ('m3_jour', 'heures_pompage', 'production'):
            etude.pop(cle)
        etude['besoin']['volume_m3_jour'] = volume
        if volume is None:
            etude['provenance_pompage']['entrees'].pop('volume_m3_jour')
        return d

    def _p1(self, d, langue='fr'):
        d['langue_sortie'] = langue
        aug = renderer._augment(d)
        # La règle nocturne DOC_POMPAGE_M3_SANS_COURBE lit ce m³/jour : il
        # reste None (rien de calculé), elle ne signale donc rien.
        self.assertIsNone(aug['synthese']['eau']['m3_jour'])
        return pages.build_html(aug).split('<div class="page">')[1]

    def test_sans_courbe_volume_declare_en_page_de_garde(self):
        p1 = self._p1(self._data())
        self.assertIn('data-volume-declare', p1)
        self.assertIn("80 <small>m³ d'eau par jour</small>", p1)
        self.assertIn('estimation · débit déclaré par vous', p1)
        self.assertIn("nous n'imprimons aucun volume calculé", p1)
        self.assertNotIn('non calculé', p1)
        self.assertEqual(p1.count('<div class="ag-hero"'), 1)

    def test_sans_courbe_volume_declare_trois_langues(self):
        for langue, mot in (('en', 'flow rate declared by you'),
                            ('ar', 'صبيب صرّحتم به')):
            with self.subTest(langue=langue):
                p1 = self._p1(self._data(), langue)
                self.assertIn('data-volume-declare', p1)
                self.assertIn(mot, p1)
                self.assertNotIn('not computed', p1)

    def test_sans_courbe_ni_volume_declare_non_calcule(self):
        p1 = self._p1(self._data(volume=None))
        self.assertIn(self.NON_CALCULE, p1)
        self.assertNotIn('data-volume-declare', p1)
        self.assertNotIn('débit déclaré par vous', p1)

    def test_pompe_a_courbe_inchangee(self):
        p1 = self._p1(self._data(courbe=True))
        self.assertIn(self.NON_CALCULE, p1)
        self.assertNotIn('data-volume-declare', p1)
        p1 = pages.build_html(renderer._augment(data_complete())).split(
            '<div class="page">')[1]
        self.assertIn('134,2', p1)
        self.assertNotIn('data-volume-declare', p1)


def pages_et_debordements(pdf_bytes):
    """``(nb_pages, [(page, y1_mm, footer_top_mm)])`` — un bloc de texte qui
    commence au-dessus de la bande de pied (13 mm) et finit dedans déborde."""
    doc = fitz.open(stream=pdf_bytes, filetype='pdf')
    debords = []
    for i, page in enumerate(doc):
        mm = page.rect.height / 297.0
        footer_top = page.rect.height - 13.0 * mm
        for b in page.get_text('blocks'):
            if b[1] < footer_top - 0.5 * mm and b[3] > footer_top + 0.5 * mm:
                debords.append((i + 1, round(b[3] / mm, 1),
                                round(footer_top / mm, 1)))
    n = len(doc)
    doc.close()
    return n, debords


class Acal2147SansProductionTests(SimpleTestCase):

    def test_acal2147_le_document_agricole_n_imprime_aucune_production(self):
        """ACAL2147 — la ligne ne vise pas l'agricole : son document dit des m³, jamais une production en kWh, qui
        pourrait contredire le rapport d'étude (``figures.production_imprimee`` : ``None``)."""
        import re

        from apps.ventes.quote_engine.agricole.pages import build_html
        from apps.ventes.quote_engine.figures import production_imprimee

        data = data_complete()
        texte = re.sub('(?s)<style.*?</style>|<[^>]+>', ' ', build_html(renderer._augment(dict(data))))
        self.assertIn('m³', texte)
        self.assertNotRegex(texte, r'(?i)[kM]Wh')
        self.assertIsNone(production_imprimee(dict(data, mode_installation='agricole', prod_kwh=15606)))


@tag('pdf')
class Agr310PdfReelTests(SimpleTestCase):

    def setUp(self):
        if fitz is None:  # pragma: no cover
            self.skipTest('PyMuPDF absent')

    def _verifier(self, data):
        n, debords = pages_et_debordements(renderer.render_pdf_bytes(data))
        self.assertEqual(n, 3)
        self.assertEqual(debords, [], 'contenu sous la bande de pied')

    def test_fixture_complete_trois_pages(self):
        self._verifier(data_complete())

    def test_fixture_minimale_trois_pages(self):
        self._verifier(data_minimale())

    def test_douze_lignes_six_options_trois_pages(self):
        self._verifier(data_complete(nb_lignes_extra=8, nb_options=6))


class Agr310PdfLongFusionTests(SimpleTestCase):
    """ATST26 (C-ATST-014) — NON tagué, sans saut (PyMuPDF et WeasyPrint sont
    dans requirements.txt) : la tenue en 3 pages d'un devis LONG repose sur la
    boucle densité → regroupement de ``render_pdf_bytes`` ; seul un PDF réel
    voit une page physique de trop. Joué à chaque fusion."""

    def test_quarante_lignes_trois_pages_sans_debord(self):
        pdf = renderer.render_pdf_bytes(data_complete(nb_lignes_extra=40))
        self.assertEqual(pages_et_debordements(pdf), (3, []))
        doc = fitz.open(stream=pdf, filetype='pdf')
        page3 = doc[2].get_text()
        doc.close()
        self.assertIn('TTC', page3)
        self.assertIn('BON POUR ACCORD', page3.upper())
