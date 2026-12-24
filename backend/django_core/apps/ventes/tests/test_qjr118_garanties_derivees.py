"""QJR118 — les garanties des PDF industriel et commercial se DÉRIVENT du devis.

Avant ce lot, ``industriel/trust.py`` et ``commercial/trust.py`` imprimaient des
durées LITTÉRALES (« 25 ans Performance panneaux · 5-10 ans Onduleurs · 10 ans
Installation ») alors que la source unique ``residential.theme`` (QRES5) porte
2 ans Installation / 10 ans Onduleur / 12 ans Panneaux / 30 ans Performance
à 87,4 %. L'engagement de pose imprimé était donc surévalué CINQ FOIS, et le
même document pouvait porter deux durées de performance contradictoires — ce
que le commentaire QRES5 de la source interdit explicitement.

Les trois paquets lisent désormais ``theme.warranties_for(d)``, qui dérive les
durées de la composition RÉELLE et OMET toute garantie non traçable.

Run (sans base de données) :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_qjr118_garanties_derivees -v 2
"""
import itertools
import random
import re
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase, TestCase

from apps.ventes.quote_engine.commercial import (
    render as c_render, renderer as c_renderer, sample_data as c_sample)
from apps.ventes.quote_engine.industriel import (
    render as i_render, renderer as i_renderer, sample_data as i_sample)
from apps.ventes.quote_engine.lignes_classement import garantie_imprimee
from apps.ventes.quote_engine.residential import theme
from apps.ventes.quote_engine.residential import trust as r_trust


_ENGINE = Path(__file__).resolve().parents[1] / "quote_engine"

# Composition COMPLÈTE portant ses durées catalogue structurées.
ITEMS_COMPLETS = [
    {"designation": "Panneau Canadian Solar TOPHiKu7 580W", "quantite": 12,
     "garantie_mois": 144, "garantie_production_mois": 360},
    {"designation": "Onduleur hybride Deye SUN-8K-SG05LP3", "quantite": 1,
     "garantie_mois": 120},
    {"designation": "Batterie lithium Deye BOS-B-Pack16-A3 16 kWh",
     "quantite": 1, "garantie_mois": 120},
]

# Composition SANS aucune durée saisie et sans le panneau par défaut : ni
# l'onduleur ni le panneau n'ont de garantie vérifiable → omission.
ITEMS_SANS_DUREE = [
    {"designation": "Panneau Longi Hi-MO 6 580W", "quantite": 12},
    {"designation": "Onduleur hybride Deye SUN-8K-SG05LP3", "quantite": 1},
]


def _fixture(sample_mod, renderer_mod, items):
    data = renderer_mod._augment(sample_mod.build())
    data["items"] = list(items)
    return data


def _cells(html, prefix):
    """[(valeur, libellé)] de la bande de garanties d'un PDF pro."""
    pat = (r'class="%s-warr-v">([^<]+)</div>\s*'
           r'<div class="%s-warr-l">([^<]+)<' % (prefix, prefix))
    return [(v.strip(), lab.strip()) for v, lab in re.findall(pat, html)]


def _residential_cells(data):
    """Même bande, côté résidentiel (page signature)."""
    ctx = {
        "d": data,
        "C": theme.C,
        "fmt": theme.fmt,
        "fonts": {"display": theme.FONT_DISPLAY, "serif": theme.FONT_SERIF,
                  "sans": theme.FONT_SANS},
        "ident": theme.company_identity(data),
    }
    html = r_trust.build(ctx)
    out = []
    for val, lab in re.findall(r'class="p3-gar-i"><b>([^<]+)</b> — ([^<]+)<',
                               html):
        out.append((val.strip(), lab.split(" (")[0].strip()))
    return out


class TestAucuneDureeLitterale(SimpleTestCase):
    """Plus une seule durée de garantie codée en dur dans les deux paquets."""

    #: Les trois cellules exactes que ce lot supprime.
    LITTERAUX = ("25 ans", "5-10 ans", "10 ans</div>")

    def _sources(self):
        for paquet in ("industriel", "commercial"):
            for path in sorted((_ENGINE / paquet).glob("*.py")):
                yield path, path.read_text(encoding="utf-8")

    def test_aucune_valeur_de_garantie_chiffree_en_dur(self):
        for path, src in self._sources():
            with self.subTest(fichier=path.name):
                self.assertFalse(
                    re.search(r'warr-v">\s*[-0-9]', src),
                    "%s code encore une durée de garantie en dur" % path.name)

    def test_les_litteraux_supprimes_ont_disparu(self):
        for path, src in self._sources():
            bande = [ligne for ligne in src.splitlines() if "warr-" in ligne]
            for lit in self.LITTERAUX:
                with self.subTest(fichier=path.name, litteral=lit):
                    self.assertFalse(
                        any(lit in ligne for ligne in bande),
                        "%s porte encore « %s »" % (path.name, lit))


class TestPariteTroisPaquets(SimpleTestCase):
    """Sur UNE MÊME fixture, les trois paquets affichent les mêmes durées."""

    def setUp(self):
        self.ind = _fixture(i_sample, i_renderer, ITEMS_COMPLETS)
        self.com = _fixture(c_sample, c_renderer, ITEMS_COMPLETS)
        self.attendu = [(f"{n} {u}", label)
                        for n, u, label, _sub in theme.warranties_for(self.ind)]

    def test_source_unique_non_vide(self):
        # Garde-fou du test lui-même : la fixture doit produire des garanties.
        self.assertIn(("2 ans", "Installation"), self.attendu)
        self.assertIn(("30 ans", "Performance"), self.attendu)

    def test_industriel_rend_les_garanties_derivees(self):
        cells = _cells(i_render.build_html(self.ind), "i3")
        self.assertEqual([c for c in cells if c[0] != "O&amp;M"], self.attendu)

    def test_commercial_rend_les_garanties_derivees(self):
        cells = _cells(c_render.build_html(self.com), "c3")
        self.assertEqual([c for c in cells if c[0] != "O&amp;M"], self.attendu)

    def test_residentiel_dit_la_meme_chose(self):
        self.assertEqual(_residential_cells(self.ind), self.attendu)

    def test_plus_aucune_promesse_de_pose_de_dix_ans(self):
        for html in (i_render.build_html(self.ind),
                     c_render.build_html(self.com)):
            bande = re.search(r'class="[ic]3-warr"(.+?)</div>\s*</div>',
                              html, re.S)
            self.assertIsNotNone(bande)
            self.assertNotIn("10 ans</div><div", bande.group(1)
                             .replace("\n", "").replace("  ", ""))
            self.assertIn("2 ans", bande.group(1))


class TestOmissionPropre(SimpleTestCase):
    """Une garantie non traçable ne s'invente pas : elle s'omet."""

    def setUp(self):
        self.ind = _fixture(i_sample, i_renderer, ITEMS_SANS_DUREE)
        self.com = _fixture(c_sample, c_renderer, ITEMS_SANS_DUREE)

    def test_onduleur_et_panneaux_absents_sans_donnee_produit(self):
        for html, prefix in ((i_render.build_html(self.ind), "i3"),
                             (c_render.build_html(self.com), "c3")):
            labels = [lab for _v, lab in _cells(html, prefix)]
            self.assertIn("Installation", labels)
            self.assertNotIn("Onduleur", labels)
            self.assertNotIn("Panneaux", labels)
            self.assertNotIn("Performance", labels)

    def test_bande_entiere_omise_sans_aucune_garantie(self):
        with mock.patch.object(theme, "warranties_for", return_value=[]):
            html_i = i_render.build_html(self.ind)
            html_c = c_render.build_html(self.com)
        self.assertNotIn('class="i3-warr"', html_i)
        self.assertNotIn('class="c3-warr"', html_c)
        # …et la page reste rendue (signature toujours présente).
        self.assertIn("Bon pour accord", html_i)
        self.assertIn("Bon pour accord", html_c)


class TestSpl162GarantiesDesFichesApresScission(SimpleTestCase):
    """SPL162 — ``warranties_for`` lit ses prédicats dans ``lignes_classement``.

    Un import cassé y est AVALÉ (``except`` → constante ``WARRANTIES``) : sans
    ce test, un nettoyage F401 de ``builder`` aurait silencieusement remplacé
    les garanties des fiches par la constante sur chaque PDF."""

    def test_composition_panneau_onduleur_batterie_rend_les_fiches(self):
        d = {'items': [
            {'designation': 'Panneau Longi Hi-MO 585W', 'marque': 'Longi',
             '_produit_nom': 'Panneau Longi Hi-MO 585W',
             'garantie_mois': 180, 'garantie_production_mois': 300},
            {'designation': 'Onduleur hybride Deye 8kW', 'marque': 'Deye',
             '_produit_nom': 'Onduleur hybride Deye 8kW',
             'garantie_mois': 60},
            {'designation': 'Batterie Dyness 10 kWh', 'marque': 'Dyness',
             '_produit_nom': 'Batterie Dyness 10 kWh',
             'garantie_mois': 120},
        ]}
        bandes = theme.warranties_for(d)
        self.assertNotEqual(bandes, list(theme.WARRANTIES))
        par_libelle = {w[2]: w for w in bandes}
        self.assertEqual(par_libelle['Onduleur'][0], '5')
        self.assertEqual(par_libelle['Panneaux'][0], '15')
        self.assertEqual(par_libelle['Performance'][0], '25')
        self.assertEqual(par_libelle['Batterie'][0], '10')


class TestP9403UneSeuleDureeDeGarantie(SimpleTestCase):
    """P94-03 — PDF complet 25 ans, PDF une page 30 ans pour le même devis : le
    texte libre de la fiche contredisait sa durée structurée."""

    TEXTE = '12 ans produit · 30 ans performance linéaire (87,4 %)'

    def _item(self, statut, mois=144, production=300, texte=None, nom='Panneau Jinko 710W', **champs_devis):
        from decimal import Decimal
        from types import SimpleNamespace

        from apps.ventes.quote_engine.lignes_classement import _item_du_devis
        produit = SimpleNamespace(
            pk=5, nom=nom, marque='', description='',
            garantie=self.TEXTE if texte is None else texte, garantie_mois=mois,
            garantie_production_mois=production, fiche_technique=None)
        ligne = SimpleNamespace(
            designation=nom, produit=produit,
            quantite=Decimal('4'), prix_unitaire=Decimal('100'), remise=0,
            taux_tva=None)
        devis = SimpleNamespace(statut=statut, clauses_appliquees=[],
                                etude_params={}, date_envoi=None, pk=1, **champs_devis)
        return _item_du_devis(ligne, Decimal('20'), devis)

    def test_brouillon_le_texte_suit_la_duree_structuree(self):
        item = self._item('brouillon')
        self.assertEqual(item['garantie'],
                         '12 ans produit · 25 ans performance')
        performance = [w for w in theme.warranties_for({'items': [item]})
                       if w[2] == 'Performance']
        self.assertEqual(performance[0][0], '25')

    def test_duree_concordante_ou_absente_texte_intact(self):
        self.assertEqual(self._item('brouillon', production=360)['garantie'], self.TEXTE)
        self.assertEqual(self._item('brouillon', None, None)['garantie'], self.TEXTE)

    def test_seul_un_devis_accepte_ou_signe_avant_la_mise_en_service_garde_son_texte(self):
        """D-ACAL-181, D-ACAL-194 : la règle touche aussi un devis envoyé, refusé
        ou expiré, et un devis signé depuis qu'elle sert (son client a lu le
        nouveau texte) ; accepté ou signé avant, un devis garde son texte. Le jour
        même sans heure compte comme avant. Un devis agricole envoyé ne change pas."""
        from datetime import date, datetime, timedelta, timezone
        from types import SimpleNamespace

        neuf, instant = '12 ans produit · 25 ans performance', datetime(2026, 12, 20, 10, tzinfo=timezone.utc)

        def signe(heures, **champs):
            return {'signature': SimpleNamespace(signed_at=instant + timedelta(hours=heures)), **champs}
        jour = {'date_acceptation': date(2026, 12, 20)}
        cas = [(statut, {}, neuf) for statut in ('brouillon', 'envoye', 'refuse', 'expire')]
        cas += [
            ('accepte', {}, self.TEXTE), ('accepte', {'date_acceptation': date(2026, 12, 19)}, self.TEXTE),
            ('accepte', jour, self.TEXTE), ('accepte', {'date_acceptation': date(2026, 12, 21)}, neuf),
            ('accepte', signe(-1, **jour), self.TEXTE), ('accepte', signe(1, **jour), neuf),
            ('envoye', signe(-1), self.TEXTE), ('envoye', signe(1), neuf),
            *((statut, {'mode_installation': 'agricole'}, self.TEXTE)
              for statut in ('envoye', 'accepte', 'refuse', 'expire'))]
        for statut, champs, attendu in cas:
            with self.subTest(statut=statut, champs=champs), mock.patch(
                    'apps.ventes.selectors_deploiement._instant_en_service', return_value=instant):
                self.assertEqual(self._item(statut, **champs)['garantie'], attendu)

    #: R104-8 — des textes de fiche qui ne disent pas « 12 ans produit, 25 ans
    #: performance », la durée des champs structurés 144 / 300.
    TEXTES_EN_DESACCORD = (
        TEXTE, '12 ans produit, performance garantie 30 ans',
        '12 ans produit et performance 87 % à 30 ans',
        '12 ans produit, performance à 10 ans : 90 %, à 25 ans : 80 %',
        '12 ans produit, 30 ans production', '25 ans produit · 25 ans performance')

    def test_r104_8_la_duree_imprimee_est_celle_du_champ_structure(self):
        """Fiche d'un panneau 710 W à 25 ans (300 mois) : un devis NEUF imprime
        25 ans au tableau comme au badge, quel que soit le texte libre."""
        from apps.ventes.quote_engine import generate_devis_premium as G
        from apps.ventes.tests import _moteur_fixtures as F

        for nom in ('Panneau Canadian Solar 710W', 'Panneau Jinko 710W'):
            for texte in self.TEXTES_EN_DESACCORD:
                with self.subTest(nom=nom, texte=texte):
                    item = self._item('brouillon', texte=texte, nom=nom)
                    self.assertEqual(item['garantie'], '12 ans produit · 25 ans performance')
                    badges = [w[0] for w in theme.warranties_for({'items': [item]}) if w[2] == 'Performance']
                    self.assertEqual(badges, ['25'])
                    html = G.render_html_for(F.donnees_legacy(
                        pdf_mode='full', scenario='Sans batterie', sans_items=[item], avec_items=[]))
                    self.assertIn('12 ans produit · 25 ans performance', html)
                    self.assertNotRegex(html, r'(?i)30\s*ans\b[^<]*(performance|production)|performance garantie 30')
                    self.assertEqual(self._item('accepte', texte=texte, nom=nom)['garantie'], texte)
        onduleur = self._item('brouillon', 60, None, 'Garantie constructeur 10 ans', 'Onduleur hybride Deye 8kW')
        self.assertEqual(onduleur['garantie'], '5 ans')

    def test_le_champ_rempli_gagne_sur_un_texte_sans_n_ans(self):
        """D-ACAL-356 : une durée écrite autrement que « N ans » (anglais, en
        lettres, somme, arabe) ne l'emporte pas sur le champ rempli."""
        panneau, onduleur = 'Panneau Jinko 710W', 'Onduleur hybride Deye 8kW'
        for nom, mois, production, texte, attendu in (
                (panneau, 144, 300, '12 years product, 30 years performance', '12 ans produit · 25 ans performance'),
                (panneau, 144, 300, 'Garantie dix ans', '12 ans produit · 25 ans performance'),
                (panneau, 144, 300, 'Garantie du fabricant', '12 ans produit · 25 ans performance'),
                (panneau, None, 300, '30 years performance', '25 ans performance'),
                (panneau, 144, None, 'Garantie 10 ans', '12 ans produit'),
                (onduleur, 60, None, 'Garantie dix ans', '5 ans'), (onduleur, 60, None, '10 years warranty', '5 ans'),
                (onduleur, 60, None, 'Garantie 10 (dix) ans', '5 ans'), (onduleur, 60, None, '5+5 ans', '5 ans'),
                (onduleur, 60, None, '5 ans + 5 ans', '5 ans'), (onduleur, 60, None, 'ضمان 10 سنوات', '5 ans'),
                (onduleur, 60, None, 'Garantie 5 ans, extension 10 years', '5 ans')):
            for statut in ('brouillon', 'envoye'):
                with self.subTest(texte=texte, mois=mois, production=production, statut=statut):
                    self.assertEqual(self._item(statut, mois, production, texte, nom)['garantie'], attendu)

    def test_texte_d_accord_ou_champ_vide_intact(self):
        panneau, onduleur, batterie = 'Panneau Jinko 710W', 'Onduleur hybride Deye 8kW', 'Batterie Deye 16 kWh'
        for nom, mois, production, texte in (
                (panneau, 144, 360, self.TEXTE), (panneau, 144, None, self.TEXTE), (panneau, None, 360, self.TEXTE),
                (panneau, None, 300, 'Garantie 12 ans'), (panneau, 144, None, '30 years performance'),
                (onduleur, None, None, 'Garantie dix ans'), (onduleur, 60, None, ''),
                (onduleur, 60, None, 'Garantie constructeur 5 ans'), (onduleur, 60, None, 'Garantie 60 mois'),
                (batterie, 120, None, 'Garantie constructeur 10 ans (≥ 6000 cycles, EOL 70 %)'),
                (batterie, 120, None, 'Garantie 10 ans · 8 000 cycles (0,2C, 25 °C, DoD 95 %, fin de vie 70 %)')):
            with self.subTest(texte=texte, mois=mois, production=production):
                self.assertEqual(self._item('envoye', mois, production, texte, nom)['garantie'], texte)

    def test_un_champ_vide_garde_ce_que_le_texte_dit_de_l_autre_garantie(self):
        """D-ACAL-356 : un seul champ rempli, il remplace le morceau du texte qui
        parle de lui ; la garantie du champ vide reste imprimée telle quelle."""
        trente = 'Garantie produit 15 ans, performance 30 ans'
        for mois, production, texte, attendu in (
                (144, None, trente, '12 ans produit, performance 30 ans'),
                (144, None, 'Garantie produit : 10 ans ; performance : 30 ans',
                 '12 ans produit ; performance : 30 ans'),
                (144, None, '15 years product warranty, 30 years linear performance',
                 '12 ans produit, 30 years linear performance'),
                (144, None, '10 ans matériel, 25 ans rendement 80 %', '12 ans produit, 25 ans rendement 80 %'),
                (144, None, '10 ans matériel · performance 87,4 % à 30 ans (0,4 %/an, 25 °C)',
                 '12 ans produit · performance 87,4 % à 30 ans (0,4 %/an, 25 °C)'),
                (144, None, '10 ans matériel, 12 ans rendement', '12 ans produit, 12 ans rendement'),
                (144, None, 'Garantie constructeur 15 ans, performance 30 ans', '12 ans produit, performance 30 ans'),
                (144, None, '10 ans connecteurs, performance 30 ans', '10 ans connecteurs, performance 30 ans'),
                (144, None, 'Garantie produit 15 ans et performance 30 ans', '12 ans produit et performance 30 ans'),
                (144, None, 'Garantie produit 15 ans performance 30 ans', '12 ans produit performance 30 ans'),
                (None, 300, trente, 'Garantie produit 15 ans, 25 ans performance'),
                (None, 300, '15 ans produit, 30 ans production', '15 ans produit, 25 ans performance'),
                (None, 300, 'Garantie constructeur 15 ans, performance 30 ans',
                 'Garantie constructeur 15 ans, 25 ans performance'),
                (None, 300, '30 ans, performance linéaire', '25 ans performance'),
                (None, 360, '15 ans produit, performance à 10 ans : 90 %, à 25 ans : 80 %',
                 '15 ans produit, 30 ans performance')):
            for statut in ('brouillon', 'envoye'):
                with self.subTest(texte=texte, mois=mois, production=production, statut=statut):
                    self.assertEqual(self._item(statut, mois, production, texte)['garantie'], attendu)
                    self.assertEqual(self._item(statut, mois, production, attendu)['garantie'], attendu)

    #: Un seul champ rempli (texte, champ produit 144 seul, champ performance 300
    #: seul) ; ``None`` = le texte sort tel quel.
    PHRASES = (
        ('Garantie produit 15 ans et performance 30 ans',
         '12 ans produit et performance 30 ans', 'Garantie produit 15 ans et 25 ans performance'),
        ('Garantie 15 ans, puissance 30 ans',
         '12 ans produit, puissance 30 ans', 'Garantie 15 ans, 25 ans performance'),
        (TEXTE, None, '12 ans produit · 25 ans performance linéaire'),
        ('Garantie produit 15 ans / performance 30 ans',
         '12 ans produit / performance 30 ans', 'Garantie produit 15 ans / 25 ans performance'),
        ('GARANTIE PRODUIT 15 ANS ; PERFORMANCE 30 ANS',
         '12 ans produit ; PERFORMANCE 30 ANS', 'GARANTIE PRODUIT 15 ANS ; 25 ans performance'),
        ('Garantie produit 15 ans - performance 30 ans',
         '12 ans produit - performance 30 ans', 'Garantie produit 15 ans - 25 ans performance'),
        ('Produit 15 ans · Puissance 30 ans',
         '12 ans produit · Puissance 30 ans', 'Produit 15 ans · 25 ans performance'),
        ('Garantie produit 15 ans. Garantie de puissance 30 ans',
         '12 ans produit. Garantie de puissance 30 ans', 'Garantie produit 15 ans. 25 ans performance'),
        ('Garantie produit 15 ans performance 30 ans',
         '12 ans produit performance 30 ans', 'Garantie produit 15 ans 25 ans performance'),
        ('Garantie produit de 15 ans et garantie de performance de 30 ans',
         '12 ans produit et garantie de performance de 30 ans', 'Garantie produit de 15 ans et 25 ans performance'),
        ('Garantie constructeur 15 ans et production linéaire 30 ans',
         '12 ans produit et production linéaire 30 ans', 'Garantie constructeur 15 ans et 25 ans performance'),
        ('15 ans matériel (hors pose), 30 ans puissance',
         '12 ans produit, 30 ans puissance', '15 ans matériel (hors pose), 25 ans performance'),
        ('15 ans produit et 30 ans de performance linéaire (≥ 87,4 %)',
         '12 ans produit et 30 ans de performance linéaire (≥ 87,4 %)',
         '15 ans produit et 25 ans de performance linéaire'),
        ('Performance 30 ans et produit 15 ans',
         'Performance 30 ans et 12 ans produit', '25 ans performance et produit 15 ans'),
        ('15-year product warranty, 30-year power warranty',
         '12 ans produit, 30-year power warranty', '15-year product warranty, 25 ans performance'),
        ('15 ans produit · 10 ans connecteurs · 30 ans puissance',
         '12 ans produit · 10 ans connecteurs · 30 ans puissance',
         '15 ans produit · 10 ans connecteurs · 25 ans performance'),
        ('Garantie panneau 15 ans, rendement 80 % à 30 ans',
         '12 ans produit, rendement 80 % à 30 ans', 'Garantie panneau 15 ans, 25 ans performance'),
        ('Garantie constructeur 10 ans', '12 ans produit', None),
        ('Garantie 5 ans', '12 ans produit', None),
        # Une garantie d'un autre objet n'est ni celle du produit ni celle de la performance.
        ("Garantie fabricant main-d'œuvre 2 ans, performance 30 ans",
         None, "Garantie fabricant main-d'œuvre 2 ans, 25 ans performance"),
        ("Garantie fabricant main d'oeuvre 2 ans, performance 30 ans",
         None, "Garantie fabricant main d'oeuvre 2 ans, 25 ans performance"),
        ('Garantie constructeur connecteurs 10 ans, performance 30 ans',
         None, 'Garantie constructeur connecteurs 10 ans, 25 ans performance'),
        ("15 ans produit, 30 ans performance, main-d'œuvre 2 ans prise en charge 100 %",
         "12 ans produit, 30 ans performance, main-d'œuvre 2 ans prise en charge 100 %",
         "15 ans produit, 25 ans performance, main-d'œuvre 2 ans prise en charge 100 %"),
        ('15 ans produit, 30 ans performance, onduleur 10 ans rendement 98 %',
         '12 ans produit, 30 ans performance, onduleur 10 ans rendement 98 %',
         '15 ans produit, 25 ans performance, onduleur 10 ans rendement 98 %'),
        ('15 ans produit, 30 ans performance, puissance onduleur 10 ans',
         '12 ans produit, 30 ans performance, puissance onduleur 10 ans',
         '15 ans produit, 25 ans performance, puissance onduleur 10 ans'),
        # La garantie de performance écrite entre parenthèses reste.
        ('15 ans produit (30 ans à 87,4 %)',
         '12 ans produit (30 ans à 87,4 %)', '15 ans produit (25 ans performance)'),
        ('15 ans produit (87,4 % à 30 ans)',
         '12 ans produit (87,4 % à 30 ans)', '15 ans produit (25 ans performance)'),
        ('Garantie constructeur 15 ans (87,4 % à 30 ans)',
         '12 ans produit (87,4 % à 30 ans)', 'Garantie constructeur 15 ans (25 ans performance)'),
        ('Garantie produit 15 ans (puissance 87,4 % après 30 ans), connecteurs 10 ans',
         '12 ans produit (puissance 87,4 % après 30 ans), connecteurs 10 ans',
         'Garantie produit 15 ans (25 ans performance), connecteurs 10 ans'),
        # La page unique dit la durée du champ, comme le badge du PDF complet.
        ('Garantie (produit 15 ans, performance 30 ans)',
         'Garantie (12 ans produit, performance 30 ans)', 'Garantie (produit 15 ans, 25 ans performance)'),
        ('Garantie (15 ans produit, 30 ans performance)',
         'Garantie (12 ans produit, 30 ans performance)', 'Garantie (15 ans produit, 25 ans performance)'),
        ('Garantie produit 15 ans (connecteurs 10 ans)', '12 ans produit (connecteurs 10 ans)', None),
        ('Onduleur (produit 10 ans, performance 98 %)', None, None),
        # Dans le doute, rien n'est réécrit : objet entre parenthèses, objet inconnu, deux durées.
        ('Garantie 20 ans (structure)', None, None),
        ("Garantie 2 ans (main-d'œuvre), performance 30 ans",
         None, "Garantie 2 ans (main-d'œuvre), 25 ans performance"),
        ('Garantie fabricant boîte de jonction 10 ans, performance 30 ans',
         None, 'Garantie fabricant boîte de jonction 10 ans, 25 ans performance'),
        ('15 ans produit, 30 ans performance, remplacement 100 % pendant 2 ans',
         '12 ans produit, 30 ans performance, remplacement 100 % pendant 2 ans',
         '15 ans produit, 25 ans performance, remplacement 100 % pendant 2 ans'),
        ('Panneau haute puissance garanti 15 ans', None, None),
        ('Garantie 15 ans 98 % puissance 1ère année 87,4 % à 30 ans', None, None),
        ('Garantie 15 ans performance 30 ans', None, None), ('15/30 ans', None, None),
        ('15 / 30 ans produit / performance', None, None),
        ('Garantie 25 ans produit et performance', None, 'Garantie 25 ans produit et 25 ans performance'),
        ('Produit, 15 ans ; performance, 30 ans', None, None), ('Garantie 15 ans, garantie 30 ans', None, None),
        ('Garantie 15 ans, performance linéaire (87,4 %)', None, None))

    def test_un_seul_champ_rempli_ne_touche_que_sa_garantie(self):
        """D-ACAL-356 : la durée d'un champ ne s'imprime jamais sur l'autre
        garantie, et aucune garantie du champ vide ne disparaît."""
        for texte, produit_seul, performance_seule in self.PHRASES:
            for mois, production, attendu in (
                    (None, None, texte), (144, None, produit_seul or texte), (None, 300, performance_seule or texte),
                    (144, 300, '12 ans produit · 25 ans performance')):
                for statut in ('brouillon', 'envoye'):
                    with self.subTest(texte=texte, mois=mois, production=production, statut=statut):
                        self.assertEqual(self._item(statut, mois, production, texte)['garantie'], attendu)
                        # Relu après l'envoi, le texte figé ne bouge plus.
                        self.assertEqual(self._item(statut, mois, production, attendu)['garantie'], attendu)
                with self.subTest(texte=texte, garde='signé avant la règle, ou agricole envoyé'):
                    self.assertEqual(self._item('accepte', mois, production, texte)['garantie'], texte)
                    self.assertEqual(self._item('envoye', mois, production, texte, mode_installation='agricole')[
                        'garantie'], texte)

    PRODUIT = (
        'Garantie produit 15 ans', '15 ans produit', 'produit : 15 ans', '15 years product warranty', 'matériel 15 ans',
        'garantie constructeur 15 ans', '15 ans pièces', '15 ans produit (hors pose)', '15-year product')
    PERFORMANCE = (
        'performance 30 ans', '30 ans performance linéaire (87,4 %)', '30 ans de puissance garantie à 87,4 %',
        '87,4 % à 30 ans', '30 years linear power output', 'production linéaire 30 ans', 'rendement 80 % à 30 ans',
        'puissance ≥ 87,4 % après 30 ans')
    AUTRE_OBJET = (
        None, 'connecteurs 9 ans', "main-d'œuvre 9 ans", '9 ans structure', 'onduleur 9 ans (rendement 98 %)',
        'garantie fabricant connecteurs 9 ans', "9 ans main-d'œuvre prise en charge à 100 %",
        'matériel de fixation 9 ans')

    def test_aucune_garantie_perdue_aucune_duree_sur_le_mauvais_objet(self):
        """D-ACAL-356 : 4 000 phrases tirées (graine fixe) parmi 57 024 : une à trois
        garanties, neuf séparateurs, tous les ordres. Le texte sort tel quel, ou seule
        la garantie du champ rempli change ; relu, il ne bouge plus."""
        cas = [
            (separateur.join(dites[i] for i in ordre), dites, champ)
            for produit, performance, autre, separateur in itertools.product(
                self.PRODUIT, self.PERFORMANCE, self.AUTRE_OBJET,
                (', ', ' · ', ' ; ', ' et ', ' / ', ' - ', '. ', '\n', ' + '))
            for dites in [[produit, performance] + ([autre] if autre else [])]
            for ordre in itertools.permutations(range(len(dites))) for champ in (0, 1)]
        self.assertEqual(len(cas), 57024)
        reecrits = 0
        for texte, dites, champ in random.Random(356).sample(cas, 4000):
            durees, neuve = ((144, None), '12 ans') if champ == 0 else ((None, 300), '25 ans')
            imprimee = garantie_imprimee(texte, 'Panneau Jinko 710W', *durees)
            with self.subTest(texte=texte, durees=durees, imprimee=imprimee):
                self.assertEqual(garantie_imprimee(imprimee, 'Panneau Jinko 710W', *durees), imprimee)
                if imprimee == texte:
                    continue
                reecrits += 1
                for i, dite in enumerate(dites):
                    (self.assertNotIn if i == champ else self.assertIn)(dite, imprimee)
                self.assertEqual(len(re.findall(rf'\b{neuve}', imprimee)), 1)
        # Garder tous les textes tels quels ne suffit pas : la durée du champ doit sortir.
        self.assertGreater(reecrits, 3600)

    def test_la_page_unique_dit_la_duree_du_badge(self):
        """D-ACAL-356 : la page unique et le badge du PDF complet disent la même durée."""
        for texte in ('Garantie 20 ans (produit)', 'Garantie (15 ans produit, 30 ans performance)'):
            with self.subTest(texte=texte):
                item = self._item('brouillon', 144, None, texte)
                badges = theme.warranties_for({'deux_options': True, 'sans_items': [item], 'avec_items': [item]})
                self.assertEqual([b[0] for b in badges if b[2] == 'Panneaux'], ['12'])
                self.assertIn('12 ans produit', item['garantie'])

    def test_le_badge_onduleur_ne_lit_pas_le_texte_d_un_champ_rempli(self):
        """D-ACAL-356 : fiche à 6 mois, texte « 10 ans » : aucun badge « 10 ans »."""
        for statut in ('brouillon', 'envoye'):
            with self.subTest(statut=statut):
                item = self._item(statut, 6, None, 'Garantie 10 ans', 'Onduleur hybride Deye 8kW')
                badges = theme.warranties_for({'deux_options': True, 'sans_items': [item], 'avec_items': [item]})
                self.assertEqual(item['garantie'], '6 mois')
                self.assertFalse([b for b in badges if 'Onduleur' in b[2]])

    def test_les_cycles_d_une_batterie_restent_imprimes(self):
        """D-ACAL-356 : « 6 000 cycles » n'est pas une durée. La phrase réécrite
        depuis les champs les garde, et relue après l'envoi elle ne bouge plus."""
        deux = '10 ans produit · 10 ans performance'
        for mois, production, texte, attendu in (
                (120, 120, 'Garantie constructeur 10 ans · 6 000 cycles (0,2C, 25 °C, DoD 90 %)',
                 f'{deux} · 6 000 cycles (0,2C, 25 °C, DoD 90 %)'),
                (120, 120, 'Garantie constructeur 10 ans (≥ 6000 cycles, EOL 70 %)', f'{deux} · ≥ 6000 cycles'),
                (120, 120, "Garantie 10 ans, jusqu'à 6000-8000 cycles", f"{deux} · jusqu'à 6000-8000 cycles"),
                (120, 120, 'Garantie 5 ans · 6 000 cycles (ou 5 ans)', f'{deux} · 6 000 cycles'),
                (120, 120, 'Garantie 10 ans', deux),
                (120, None, 'Garantie 5 ans · 6 000 cycles', '10 ans · 6 000 cycles')):
            with self.subTest(texte=texte, production=production):
                imprimee = self._item('brouillon', mois, production, texte, 'Batterie Deye 16 kWh')['garantie']
                self.assertEqual(imprimee, attendu)
                for statut in ('envoye', 'accepte'):
                    self.assertEqual(
                        self._item(statut, mois, production, imprimee, 'Batterie Deye 16 kWh')['garantie'], attendu)

    def test_r104_8_champ_vide_le_texte_n_est_pas_lu(self):
        """Champs vides : texte et repli d'avant, aucune durée tirée du texte ;
        en pompage, aucune garantie (AGR305)."""
        from apps.ventes.quote_engine.agricole import garanties

        for texte in self.TEXTES_EN_DESACCORD:
            for nom, attendus in (('Panneau Canadian Solar 710W', ['30']), ('Panneau Jinko 710W', [])):
                with self.subTest(nom=nom, texte=texte):
                    item = self._item('brouillon', None, None, texte, nom)
                    self.assertEqual((item['garantie'], item['garantie_mois'], item['garantie_production_mois']),
                                     (texte, None, None))
                    self.assertEqual([w[0] for w in theme.warranties_for({'items': [item]})
                                      if w[2] == 'Performance'], attendus)
                    self.assertEqual(garanties.garanties_pompage([item]), [])
        batterie = 'Garantie 10 ans · 8 000 cycles (0,2C, 25 °C, DoD 95 %)'
        self.assertEqual(self._item('brouillon', 120, None, batterie, 'Batterie Deye 16 kWh')['garantie'], batterie)


class TestR1048GarantieFigeeALEnvoi(TestCase):
    """R104-8 — l'envoi fige la garantie que le brouillon imprimait."""

    def test_la_garantie_ne_change_pas_a_l_envoi_ni_apres(self):
        from apps.ventes.domain.envoi import figer_reglages_rendu
        from apps.ventes.models import Devis
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.tests._quote_engine_common import make_client, make_company, make_devis, make_user

        company = make_company()
        devis = make_devis(company, make_user(company), make_client(company), [
            ('Panneau Canadian Solar 710W', '10', '1272.73', '10'),
            ('Onduleur réseau Huawei 8kW', '1', '14000', '20')], reference='DEV-R1048-001')
        produit = devis.lignes.get(designation__startswith='Panneau').produit
        produit.garantie = '12 ans produit, performance garantie 30 ans'
        produit.garantie_mois, produit.garantie_production_mois = 144, 300
        produit.save()

        def imprimee():
            data = build_quote_data(Devis.objects.get(pk=devis.pk), {})
            textes = {i['garantie'] for i in data['sans_items'] if i['designation'].startswith('Panneau')}
            return textes, [w[0] for w in theme.warranties_for(data) if w[2] == 'Performance']
        attendue = ({'12 ans produit · 25 ans performance'}, ['25'])
        self.assertEqual(imprimee(), attendue)
        figer_reglages_rendu(devis)
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        type(produit).objects.filter(pk=produit.pk).update(garantie_production_mois=360)
        self.assertEqual(imprimee(), attendue)

    def test_le_client_signe_la_garantie_qu_il_a_lue(self):
        """D-ACAL-356 : signé depuis la mise en service, un devis envoyé avant ou
        après elle imprime après la signature les garanties qu'il imprimait
        avant, ligne ajoutée depuis l'envoi comprise ; signé avant, les anciennes."""
        from datetime import timedelta
        from decimal import Decimal

        from django.utils import timezone

        from apps.ventes import selectors_deploiement
        from apps.ventes.domain.cycle_vie import accept_devis
        from apps.ventes.domain.envoi import mark_devis_sent
        from apps.ventes.models import Devis, LigneDevis
        from apps.ventes.quote_engine import lignes_classement
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.tests._quote_engine_common import (
            make_client, make_company, make_devis, make_produit, make_user)
        from core.models import IdempotencyKey

        self.addCleanup(selectors_deploiement.oublier_instant_retrait_coupures)
        company = make_company()
        user, client = make_user(company), make_client(company)
        fiches = {'Panneau Jinko 710W': ('12 ans produit · 30 ans performance linéaire (87,4 %)', 144, 300),
                  'Onduleur réseau Huawei 8kW': ('Garantie constructeur 10 ans', 60, None),
                  'Batterie Dyness 10 kWh': ('Garantie 7 ans · 6 000 cycles', 120, None)}
        anciennes = {nom: fiche[0] for nom, fiche in fiches.items()}
        nouvelles = {'Panneau Jinko 710W': '12 ans produit · 25 ans performance',
                     'Onduleur réseau Huawei 8kW': '5 ans', 'Batterie Dyness 10 kWh': '10 ans · 6 000 cycles'}

        def garnir(produit):
            produit.garantie, produit.garantie_mois, produit.garantie_production_mois = fiches[produit.nom]
            produit.save()

        def imprimees(devis):
            data = build_quote_data(Devis.objects.get(pk=devis.pk), {})
            return {i['designation']: i['garantie'] for i in data['sans_items'] + data['avec_items']}

        def en_service(heures):
            selectors_deploiement.oublier_instant_retrait_coupures()
            IdempotencyKey.objects.update_or_create(cle='en-service:ventes.garantie_imprimee')
            IdempotencyKey.objects.filter(cle='en-service:ventes.garantie_imprimee').update(
                created_at=timezone.now() + timedelta(hours=heures))

        for rang, (envoye_avant, signe_avant) in enumerate(((True, False), (False, False), (True, True))):
            with self.subTest(envoye_avant=envoye_avant, signe_avant=signe_avant):
                en_service(1 if signe_avant else -1)
                devis = make_devis(company, user, client, [
                    ('Panneau Jinko 710W', '10', '1272.73', '10'),
                    ('Onduleur réseau Huawei 8kW', '1', '14000', '20')], reference=f'DEV-R1048-10{rang}')
                for ligne in devis.lignes.all():
                    garnir(ligne.produit)
                # Envoyé avant : l'envoi d'alors figeait le texte libre de la fiche.
                regle = (lambda texte, *_: texte) if envoye_avant else lignes_classement.garantie_imprimee
                with mock.patch.object(lignes_classement, 'garantie_imprimee', regle):
                    mark_devis_sent(devis=Devis.objects.get(pk=devis.pk), user=user)
                batterie = make_produit(company, 'Batterie Dyness 10 kWh', f'R1048-BAT-{rang}', '30000')
                garnir(batterie)
                LigneDevis.objects.create(
                    devis=devis, produit=batterie, designation=batterie.nom, quantite=Decimal('1'),
                    prix_unitaire=Decimal('30000'), remise=0, taux_tva=Decimal('20'))
                self.assertEqual(imprimees(devis), nouvelles)
                accept_devis(devis=Devis.objects.get(pk=devis.pk), user=None, nom='Client Test')
                self.assertEqual(Devis.objects.get(pk=devis.pk).statut, 'accepte')
                self.assertEqual(imprimees(devis), anciennes if signe_avant else nouvelles)


class TestVnt37GarantiesDeLaVente(SimpleTestCase):
    """VNT37 — ``utils/garanties.garanties_de_la_vente`` : les garanties de la
    facture sont celles de la bande du PDF devis du MÊME marché, en texte
    seul ; ``[]`` sans ligne et sur erreur (jamais les constantes)."""

    #: Panneaux Canadian Solar 144/360, onduleur Deye 120, batterie SANS durée.
    ITEMS = [
        {"designation": "Panneau Canadian Solar TOPHiKu7 580W",
         "marque": "Canadian Solar", "quantite": 12,
         "garantie_mois": 144, "garantie_production_mois": 360},
        {"designation": "Onduleur hybride Deye SUN-8K-SG05LP3",
         "marque": "Deye", "quantite": 1, "garantie_mois": 120},
        {"designation": "Batterie lithium Deye BOS-B-Pack16-A3 16 kWh",
         "marque": "Deye", "quantite": 1},
    ]
    #: Pompe + variateur (rôle pompage AGR7), durées structurées.
    ITEMS_POMPAGE = [
        {"designation": "Pompe immergée OSP 30-5", "quantite": 1,
         "role_pompage": "pompe", "garantie_mois": 24},
        {"designation": "Variateur VEICHI SI23 4 kW", "quantite": 1,
         "role_pompage": "variateur_pompage", "garantie_mois": 18},
    ]

    def _g(self, items, mode="residentiel", langue="fr"):
        from apps.ventes.utils.garanties import garanties_des_items
        return garanties_des_items(items, mode, langue)

    def test_residentiel_durees_des_fiches(self):
        g = self._g(self.ITEMS)
        self.assertEqual(
            [(x["designation"], x["duree"], x["detail"]) for x in g],
            [("Installation", "2 ans", ""), ("Onduleur", "10 ans", ""),
             ("Panneaux", "12 ans", ""),
             ("Performance", "30 ans", "87,4 % garanti")])
        self.assertNotIn("Batterie", [x["designation"] for x in g])
        self.assertNotIn("TAQINOR", repr(g))

    def test_arabe_texte_seul(self):
        g = self._g(self.ITEMS, langue="ar")
        self.assertEqual(len(g), 4)
        self.assertNotIn("<span", repr(g))
        self.assertNotIn("Onduleur", repr(g))
        self.assertIn("سنوات", g[1]["duree"])

    def test_sans_lignes_liste_vide(self):
        from apps.ventes.utils.garanties import garanties_de_la_vente
        self.assertEqual(self._g([]), [])
        self.assertEqual(self._g([], mode="agricole"), [])
        self.assertEqual(garanties_de_la_vente(None), [])

    def test_exception_liste_vide_jamais_les_constantes(self):
        with mock.patch.object(theme, "warranties_for",
                               side_effect=RuntimeError("boom")):
            self.assertEqual(self._g(self.ITEMS), [])
        with mock.patch("importlib.import_module",
                        side_effect=ImportError("cassé")):
            self.assertEqual(self._g(self.ITEMS), [])

    def test_agricole_liste_de_garanties_pompage(self):
        from apps.ventes.quote_engine.agricole.garanties import (
            garanties_pompage)
        g = self._g(self.ITEMS_POMPAGE, mode="agricole")
        attendu = garanties_pompage(self.ITEMS_POMPAGE)
        self.assertEqual(len(g), 2)
        self.assertEqual([x["texte"] for x in g],
                         [a["libelle"] for a in attendu])
        noms = " ".join(x["designation"] for x in g)
        self.assertNotIn("Onduleur", noms)
        self.assertNotIn("Installation", noms)
        self.assertEqual((g[0]["designation"], g[0]["duree"]),
                         ("Garantie constructeur de la pompe", "2 ans"))
        self.assertEqual(g[1]["duree"], "18 mois")

    def test_parite_bande_devis_residentiel_et_ci(self):
        data = _fixture(i_sample, i_renderer, self.ITEMS)
        attendu = [(x["duree"], x["designation"]) for x in self._g(self.ITEMS)]
        self.assertEqual(attendu, _residential_cells(data))
        cells = _cells(i_render.build_html(data), "i3")
        self.assertEqual(attendu, [c for c in cells if c[0] != "O&amp;M"])
        com = _fixture(c_sample, c_renderer, self.ITEMS)
        cells = _cells(c_render.build_html(com), "c3")
        self.assertEqual(attendu, [c for c in cells if c[0] != "O&amp;M"])

    def test_parite_bande_devis_agricole(self):
        from apps.ventes.quote_engine.agricole import pages
        from apps.ventes.quote_engine.agricole.garanties import (
            garanties_pompage)
        for lg in ("fr", "ar"):
            with self.subTest(langue=lg):
                html = pages._garanties(
                    {"garanties": garanties_pompage(self.ITEMS_POMPAGE)}, lg)
                bande = re.findall(r'class="ag-li">([^<]+)<', html)
                g = self._g(self.ITEMS_POMPAGE, mode="agricole", langue=lg)
                self.assertEqual([x["texte"] for x in g], bande)

    def test_garanties_de_la_vente_lit_l_option_retenue(self):
        from types import SimpleNamespace

        from apps.ventes.utils.garanties import garanties_de_la_vente
        lignes = [SimpleNamespace(
            designation=it["designation"], prix_unitaire=100, quantite=1,
            remise=0, taux_tva=20, ordre=0, role_devis=None,
            produit=SimpleNamespace(
                nom=it["designation"], marque=it["marque"], description="",
                garantie="", garantie_mois=it.get("garantie_mois"),
                garantie_production_mois=it.get("garantie_production_mois"),
                role_pompage=None, courbe_pompe=None))
            for it in self.ITEMS]
        devis = SimpleNamespace(taux_tva=20, mode_installation="residentiel")
        with mock.patch("apps.ventes.utils.options.option_lines",
                        return_value=lignes):
            g = garanties_de_la_vente(devis)
        self.assertEqual([x["designation"] for x in g],
                         ["Installation", "Onduleur", "Panneaux",
                          "Performance"])


class TestCe2e4GarantieOnduleurParOption(SimpleTestCase):
    """CE2E4 — boulangerie : Huawei (« Garantie constructeur 10 ans » sur la
    fiche, ``garantie_mois`` vide) sans batterie, Deye 60 mois avec : une
    ligne par option, jamais « 5 ans Onduleur » pris sur la Deye."""

    HUAWEI = {'designation': 'Onduleur réseau Huawei 20kW Triphasé',
              'garantie': 'Garantie constructeur 10 ans', 'garantie_mois': None}
    DEYE = {'designation': 'Onduleur hybride Deye SUN-20K-SG05LP3',
            'garantie': '', 'garantie_mois': 60}

    def _onduleurs(self, huawei=None, **extra):
        d = dict({'deux_options': True, 'sans_items': [huawei or self.HUAWEI],
                  'avec_items': [self.DEYE]}, **extra)
        return {w[2]: w[0] for w in theme.warranties_for(d) if 'Onduleur' in w[2]}

    def test_une_ligne_par_option_lue_sur_chaque_fiche(self):
        self.assertEqual(self._onduleurs(), {'Onduleur (option 1)': '10',
                                             'Onduleur (option 2)': '5'})

    def test_option_sans_duree_omise_jamais_celle_de_l_autre(self):
        self.assertEqual(self._onduleurs(huawei=dict(self.HUAWEI, garantie='')),
                         {'Onduleur (option 2)': '5'})

    def test_devis_envoye_avant_le_27_10_garde_sa_bande(self):
        self.assertEqual(self._onduleurs(regles_avant_2710=True), {'Onduleur': '5'})
