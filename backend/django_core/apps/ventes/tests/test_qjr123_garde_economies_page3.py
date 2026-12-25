"""QJR123 — la garde « aucune économie » couvre AUSSI la page 3.

``build_html`` posait ``_sans_economies = MASQUER_ECONOMIES or
PUISSANCE_INCONNUE`` et supprimait les deux graphes ; ``page1`` supprimait les
pastilles ROI. Mais ``_savings_method_html()`` et ``_hypotheses_html()``
n'avaient AUCUNE garde, et leur producteur les construit inconditionnellement
avec des NOMBRES (tarif MAD/kWh, « Production estimée ≈ N kWh par kWc et par
an »). Sur un dossier MOYENNE TENSION, les pages 1 et 2 omettent donc
scrupuleusement les économies — parce que les chiffres sont au barème BASSE
tension — et la page 3 imprimait juste après « COMMENT NOUS CALCULONS VOS
ÉCONOMIES » + « NOS HYPOTHÈSES » avec ce même tarif BT.

Sous-point : dans le modèle « estimation », ``approximatif=True`` mais
``exemple=None``, donc la mention d'estimation ne s'affichait jamais alors que
``SAVINGS_ESTIMATED`` est ingéré.

Run (sans base de données) :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_qjr123_garde_economies_page3 -v 2
"""
from django.test import SimpleTestCase

from apps.ventes.quote_engine import generate_devis_premium as moteur
from apps.ventes.tests import _moteur_fixtures as F


#: Textes que le builder produit AU BARÈME BASSE TENSION.
METHODE_BT = {
    "ligne_methode": ("Estimation : production annuelle × part autoconsommée "
                      "× tarif kWh (loi 82-21)."),
    "exemple": None,
    "approximatif": True,
}
HYPOTHESES_BT = {
    "titre": "Nos hypothèses",
    "items": [
        "Tarif électricité retenu : 1,42 MAD/kWh (barème national).",
        "Production estimée ≈ 1 620 kWh par kWc et par an.",
    ],
}


def _data(**surcharges):
    """Charge utile CANONIQUE (QJR162 : le moteur lève sans totaux canoniques)."""
    data = F.donnees_legacy(pdf_mode="full")
    data["savings_method"] = dict(METHODE_BT)
    data["hypotheses"] = dict(HYPOTHESES_BT)
    data.update(surcharges)
    return data


class TestDossierMT(SimpleTestCase):
    """Un dossier moyenne tension ne publie AUCUN chiffre du barème BT."""

    def setUp(self):
        self.html = moteur.render_html_for(_data(masquer_economies=True))

    def test_les_deux_blocs_de_la_page3_sont_omis(self):
        self.assertNotIn("Comment nous calculons vos", self.html)
        self.assertNotIn("Nos hypoth", self.html)

    def test_aucun_tarif_bt_dans_le_document(self):
        for chiffre in ("1,42 MAD/kWh", "1 620 kWh par kWc"):
            with self.subTest(chiffre=chiffre):
                self.assertNotIn(chiffre, self.html)

    def test_le_document_reste_rendu(self):
        self.assertGreaterEqual(self.html.count('class="page"'), 3)


class TestPuissanceInconnue(SimpleTestCase):
    """Même garde quand la puissance n'a aucun ancrage réel (M2)."""

    def test_les_deux_blocs_sont_omis(self):
        html = moteur.render_html_for(_data(puissance_inconnue=True))
        self.assertNotIn("Comment nous calculons vos", html)
        self.assertNotIn("Nos hypoth", html)


class TestDossierNormal(SimpleTestCase):
    """Hors garde, les deux blocs restent rendus à l'identique."""

    def setUp(self):
        self.html = moteur.render_html_for(_data())

    def test_les_deux_blocs_sont_rendus(self):
        self.assertIn("Comment nous calculons vos", self.html)
        self.assertIn("Nos hypoth", self.html)

    def test_les_hypotheses_portent_leurs_chiffres(self):
        self.assertIn("1,42 MAD/kWh", self.html)


class TestMentionEstimation(SimpleTestCase):
    """La mention d'estimation ne dépend plus de l'existence d'un exemple."""

    def test_mention_rendue_sans_exemple(self):
        html = moteur.render_html_for(_data())
        self.assertIn("(approximatif)", html)
        self.assertIn("Économies estimées", html)

    def test_mention_rendue_depuis_savings_estimated(self):
        data = _data(savings_estimated=True)
        data["savings_method"] = dict(METHODE_BT, approximatif=False)
        html = moteur.render_html_for(data)
        self.assertIn("(approximatif)", html)

    def test_aucune_mention_sur_un_calcul_exact(self):
        data = _data(savings_estimated=False)
        data["savings_method"] = dict(
            METHODE_BT, approximatif=False,
            exemple="Facture actuelle ≈ 18 000 MAD/an")
        html = moteur.render_html_for(data)
        self.assertIn("Facture actuelle", html)
        self.assertNotIn("(approximatif)", html)


class TestSourceUniqueDeLaGarde(SimpleTestCase):
    """Une seule définition, partagée par les graphes et la page 3."""

    def test_la_garde_suit_les_deux_drapeaux(self):
        anciens = (moteur.MASQUER_ECONOMIES, moteur.PUISSANCE_INCONNUE,
                   moteur.ECONOMIES_SANS_ANCRAGE)
        try:
            # Les trois drapeaux sont des globales du moteur : un test antérieur du même
            # processus peut avoir laissé le troisième vrai (PR 1725, paquet 4).
            moteur.MASQUER_ECONOMIES = moteur.PUISSANCE_INCONNUE = False
            moteur.ECONOMIES_SANS_ANCRAGE = False
            self.assertFalse(moteur._sans_economies_publiees())
            moteur.MASQUER_ECONOMIES = True
            self.assertTrue(moteur._sans_economies_publiees())
            moteur.MASQUER_ECONOMIES = False
            moteur.PUISSANCE_INCONNUE = True
            self.assertTrue(moteur._sans_economies_publiees())
            moteur.PUISSANCE_INCONNUE = False
            moteur.ECONOMIES_SANS_ANCRAGE = True
            self.assertTrue(moteur._sans_economies_publiees())
        finally:
            (moteur.MASQUER_ECONOMIES, moteur.PUISSANCE_INCONNUE,
             moteur.ECONOMIES_SANS_ANCRAGE) = anciens


#: Une étude résidentielle qui porte une économie et un retour (cas 43-H).
ETUDE_CHIFFREE = {"production_annuelle": "9 120", "economies_annuelles": "11 449",
                  "payback": "6,2"}
#: Ce que le client lisait sans aucune consommation connue (règle 5, D-ACAL-45).
TEXTES_ECONOMIE = ("conomies estim", "conomies mensuelles", "Retour",
                   "Comment nous calculons", "MAD/an", "11 449", "conomies annuelles")


def _etude(**surcharges):
    """Brouillon résidentiel de niveau 15, format complet AVEC l'étude, SANS
    facture ni consommation (tarif de repli) — puis les surcharges."""
    data = _data(include_etude=True, etude=dict(ETUDE_CHIFFREE),
                 savings_estimated=True, regles_pose_reelle=True)
    for cle in ("factures_reelles", "conso_annuelle_kwh"):
        data.pop(cle, None)
    data.update(surcharges)
    return data


def _texte(html):
    import html as H
    import re
    return H.unescape(re.sub(r"<[^>]+>", " ", html)).replace("\xa0", " ")


class TestEtudeSansConsommation(SimpleTestCase):
    """20/12/2026 (règle 5, ACAL1220, D-ACAL-45) — le PDF avec l'étude imprimait
    « ÉCONOMIES ESTIMÉES / AN 11 449 MAD – 14 324 MAD » et le graphique
    mensuel sans aucune consommation connue. Plus aucune économie, aucun
    retour ni texte qui en dérive ; avec une consommation, tout est rendu.
    Mutant : retirer ``ECONOMIES_SANS_ANCRAGE`` de ``_sans_economies_publiees``
    ⇒ ``test_aucune_economie_sans_consommation`` échoue."""

    def test_aucune_economie_sans_consommation(self):
        html = moteur.render_html_for(_etude())
        self.assertTrue(moteur.ECONOMIES_SANS_ANCRAGE)
        texte = _texte(html)
        for motif in TEXTES_ECONOMIE:
            self.assertNotIn(motif, texte, motif)
        self.assertIn("9 120", texte)  # la production reste dite

    def test_avec_une_consommation_tout_est_rendu(self):
        texte = _texte(moteur.render_html_for(_etude(conso_annuelle_kwh=6000)))
        self.assertFalse(moteur.ECONOMIES_SANS_ANCRAGE)
        for motif in ("conomies estim", "conomies mensuelles", "11 449",
                      "Comment nous calculons"):
            self.assertIn(motif, texte, motif)

    def test_avant_le_niveau_15_rien_ne_change(self):
        """Le drapeau suit la règle du format une page (niveau 15 ou devis
        marqué « sans économie ») : un rendu d'avant reste celui d'avant."""
        texte = _texte(moteur.render_html_for(_etude(regles_pose_reelle=False)))
        self.assertIn("11 449", texte)
