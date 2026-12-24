"""Libellés du document agricole ajoutés après le 27/10/2026 (session AGC).

Le catalogue commun ``i18n_labels.py`` ne grossit plus (guide des sessions
L3) : les nouvelles clés agricoles vivent ici, avec le même repli français que
``i18n_labels.libelle``. ``agricole/pages._t`` et ``agricole/onepage.py``
consultent ce catalogue d'abord, puis le catalogue commun.
"""

LIBELLES_AGRICOLE = {
    # AGC11 (D-AGC-6) — bloc argent non publiable mais dépense DÉCLARÉE : la
    # seule somme déclarée par le client, jamais une économie calculée, ni
    # une promesse sur le moment du chiffrage (le motif peut être un réglage
    # société, pas la visite — validation R3).
    "agr_depense_declaree_neutre": {
        "fr": "Votre dépense actuelle déclarée : {mad} par an.",
        "en": "Your declared current spending: {mad} per year.",
        "ar": "نفقتكم الحالية المصرّح بها: {mad} في السنة.",
    },
    # AGC12 — carte eau courte du une-page : « estimation » + heures + mois.
    "agr_op_eau_jour": {
        "fr": "Eau / jour", "en": "Water / day", "ar": "الماء / يوم",
    },
    "agr_op_heures_mois": {
        "fr": "{heures} h/j en {mois}", "en": "{heures} h/day in {mois}",
        "ar": "{heures} س/يوم في {mois}",
    },
    "agr_op_heures": {
        "fr": "{heures} h/j", "en": "{heures} h/day", "ar": "{heures} س/يوم",
    },
    # D-AMOT-7 = a (lot 69, M4) — page de garde, pompe sans courbe : le
    # volume DÉCLARÉ par le client et la règle (aucun volume calculé).
    "agr_hero_volume_declare_sans_courbe": {
        "fr": "Le volume que vous avez déclaré. Sans courbe constructeur "
              "de la pompe, nous n'imprimons aucun volume calculé.",
        "en": "The volume you declared. Without a manufacturer curve for "
              "the pump, we print no computed volume.",
        "ar": "الحجم الذي صرّحتم به. بدون منحنى المصنّع للمضخة، لا نطبع "
              "أي حجم محسوب.",
    },
    "agr_op_debit_declare": {
        "fr": "débit déclaré", "en": "declared flow", "ar": "صبيب مصرّح به",
    },
    # AGC13 — « HMT » du une-page traduit (EN « Head », AR).
    "agr_op_hmt": {
        "fr": "HMT", "en": "Head", "ar": "الارتفاع المانومتري",
    },
    # D-ACAL-113 (fondateur 25/11/2026) — devis FINAL (visite faite) : la
    # comparaison pompe / forage, sans « à vérifier à la visite ».
    "agr_controle_forage_depasse_final": {
        "fr": "Pompe {pompe} &gt; forage {forage}",
        "en": "Pump {pompe} &gt; borehole {forage}",
        "ar": "المضخة {pompe} &gt; الثقب {forage}",
    },
    # D-ACAL-112 / D-ACAL-118 (fondateur 25/11/2026) — les protections du kit
    # minimum restées SANS prix (absentes des lignes), dites « non incluses ».
    "agr_non_inclus_coffret_dc": {
        "fr": "le coffret de protection DC",
        "en": "the DC protection box",
        "ar": "علبة حماية التيار المستمر",
    },
    "agr_non_inclus_disjoncteur_ac": {
        "fr": "le disjoncteur AC variateur → pompe",
        "en": "the AC circuit breaker from drive to pump",
        "ar": "قاطع التيار المتناوب من المغير إلى المضخة",
    },
    "agr_non_inclus_parafoudre_ac": {
        "fr": "le parafoudre AC variateur → pompe",
        "en": "the AC surge arrester from drive to pump",
        "ar": "مانعة الصواعق للتيار المتناوب من المغير إلى المضخة",
    },
}


def a_la_cle(cle):
    """Vrai si ``cle`` appartient à ce catalogue."""
    return cle in LIBELLES_AGRICOLE


def libelle(cle, langue):
    """Le libellé ``cle`` dans ``langue`` (repli français) ; ``KeyError`` si
    la clé n'existe pas — comme ``i18n_labels.libelle``."""
    textes = LIBELLES_AGRICOLE[cle]
    return textes.get(langue) or textes["fr"]
