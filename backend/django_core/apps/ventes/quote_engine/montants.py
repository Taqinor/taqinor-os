"""Formateur monétaire UNIQUE du moteur de devis (QJR613).

Stdlib seulement (plus ``core.money``, stdlib lui aussi) : importable par le moteur legacy vendorisé comme par les
paquets premium (résidentiel / commercial / industriel), qui ne peuvent pas
importer ``generate_devis_premium`` (matplotlib au chargement).
"""
import contextlib
import contextvars
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

#: Décision fondateur 08/10/2026 (« nouveaux rendus seulement ») — vrai
#: pendant le rendu d'un devis envoyé AVANT les corrections du moteur
#: (``Devis.regles_calcul = 1`` → ``data['regles_calcul_origine']``) : les
#: formateurs AMOT24 / AMOT26 gardent alors leur format d'origine. Posé par
#: ``builder.build_quote_data`` et par chaque point d'entrée de rendu à partir
#: du dict de données (``poser_regles_origine``).
_REGLES_ORIGINE = contextvars.ContextVar('regles_calcul_origine',
                                         default=False)


#: CPDF (27/10/2026) — vrai pendant le rendu d'un devis C&I aux règles d'avant
#: le niveau 3 (``not regles_au_moins(devis, REGLES_CORRIGEES_2710)`` →
#: ``data['regles_avant_2710']``) : les corrections de CHIFFRE du PDF C&I
#: (option « avec » servie, retour au dixième, échéancier au reliquat…) ne
#: s'appliquent qu'aux nouveaux rendus ; le client relit ce qu'il a reçu.
_REGLES_AVANT_2710 = contextvars.ContextVar('regles_avant_2710', default=False)

#: D-ENF-ARRONDI-PDF (fondateur 30/10/2026) — vrai pendant le rendu d'un devis
#: envoyé avant le niveau 6 (``not regles_au_moins(devis, REGLES_ARRONDI_3010)``
#: → ``data['regles_arrondi_historique']``) : ``arrondi_affichage`` y garde
#: l'arrondi bancaire de ``round()`` que le client a reçu.
_ARRONDI_HISTORIQUE = contextvars.ContextVar('arrondi_historique', default=False)

#: AMOT126 (C-AMOT-VER4-040) — vrai pendant le rendu d'un devis avant le niveau 12
#: (``data['regles_0411_historique']``, AMOT123) : l'argent entier du une-page
#: C&I y garde ``fnum`` (au pair) que le client a reçu.
_REGLES_0411_HISTORIQUE = contextvars.ContextVar('regles_0411_historique', default=False)


def poser_regles_origine(valeur, avant_2710=False, arrondi_historique=None,
                         historique_0411=None):
    """Pose les drapeaux « règles d'origine » et « avant le niveau 3 » du
    rendu en cours (un devis aux règles d'origine est aussi avant le niveau 3 :
    le builder ne pose alors que ``regles_calcul_origine``).

    ``arrondi_historique`` (D-ENF-ARRONDI-PDF) : devis avant le niveau 6 —
    ``data['regles_arrondi_historique']``, que chaque renderer relaie (un devis
    aux règles d'origine l'est aussi)."""
    _REGLES_ORIGINE.set(bool(valeur))
    _REGLES_AVANT_2710.set(bool(avant_2710 or valeur))
    _ARRONDI_HISTORIQUE.set(bool(arrondi_historique or valeur))
    _REGLES_0411_HISTORIQUE.set(bool(historique_0411 or valeur))


def poser_regles_du_rendu(data):
    """AMOT126 — ``poser_regles_origine`` depuis les drapeaux d'un ``data`` du
    builder (règles d'origine, avant le niveau 3, arrondi avant le niveau 6,
    gabarits avant le niveau 12) : le relais UNIQUE du moteur legacy."""
    data = data if isinstance(data, dict) else {}
    poser_regles_origine(data.get("regles_calcul_origine"), avant_2710=data.get("regles_avant_2710"),
                         arrondi_historique=data.get("regles_arrondi_historique"),
                         historique_0411=data.get("regles_0411_historique"))


def regles_0411_historique():
    """Vrai pendant le rendu d'un devis avant le niveau 12 (AMOT126)."""
    return _REGLES_0411_HISTORIQUE.get()


def arrondi_affichage(valeur, ndigits=None):
    """D-ENF-ARRONDI-PDF — le ``round()`` de l'argent AFFICHÉ par le moteur.

    Même signature et même type de retour que ``round`` (``int`` sans
    ``ndigits``, sinon le type de l'entrée : ``float`` ou ``Decimal``), mais
    MOITIÉ VERS LE HAUT par ``core.money.quantize_mad`` à la MÊME précision
    (``ndigits`` ≥ 0) : 12,5 → 13 (``round`` : 12), 12,505 → 12,51. Seules les
    valeurs exactement à moitié changent. Devis envoyé avant le niveau 6
    (``_ARRONDI_HISTORIQUE``) : ``round`` d'hier, au caractère près. Un entier
    (rien à arrondir), une entrée non finie ou non numérique suit ``round``
    (même valeur, mêmes exceptions qu'avant)."""
    if (_ARRONDI_HISTORIQUE.get() or isinstance(valeur, int)
            or not isinstance(valeur, (float, Decimal))):
        return round(valeur, ndigits)
    exact = valeur if isinstance(valeur, Decimal) else Decimal(str(valeur))
    if not exact.is_finite():
        return round(valeur, ndigits)
    # Même règle que ``core.money.quantize_mad`` (ce module reste stdlib seul).
    arrondi = exact.quantize(Decimal(1).scaleb(-(ndigits or 0)),
                             rounding=ROUND_HALF_UP)
    if ndigits is None:
        return int(arrondi)
    return arrondi if isinstance(valeur, Decimal) else float(arrondi)


def entier_annuel(valeur):
    """Lot 23 (economie-arrondi) — L'ENTIER imprimé d'une production annuelle
    (kWh) ou d'une économie annuelle (MAD) : ``round()`` Python, au pair le
    plus proche, le mode du bloc horaire du moteur (``pricing``,
    ``prod_kwh`` / ``eco_sans`` / ``eco_avec``). Jamais ``int()``, qui
    TRONQUE : 17 340,6 → 17 341 (``int`` : 17 340), 17 340,4 → 17 340.

    LA fonction partagée par la synchronisation du calepinage
    (``domain/etude_schema.cles_etude_du_layout``), la reprise de l'étude au
    rendu (``etude_chiffrage``) et le bloc horaire : un seul mode, un seul
    chiffre par valeur. Une entrée non numérique lève comme ``float()``."""
    return int(round(float(valeur)))


def reinitialiser_regles(*_args, task=None, **_kwargs):
    """Retire les deux drapeaux au DÉBUT d'une requête ou d'une tâche Celery
    (``ventes/receivers.py``). ``poser_regles_origine`` pose sans retirer — le
    builder les laisse posés pour les lecteurs de SON ``data`` (synthèse C&I
    de /proposition…) — : sans ce geste, un lecteur de la requête suivante du
    même thread (worker, runserver) héritait du devis précédent. Une tâche
    exécutée en ligne (``is_eager``) tourne DANS la requête : rien n'est retiré."""
    if getattr(getattr(task, 'request', None), 'is_eager', False):
        return
    _REGLES_ORIGINE.set(False)
    _REGLES_AVANT_2710.set(False)
    _ARRONDI_HISTORIQUE.set(False)
    _REGLES_0411_HISTORIQUE.set(False)


def regles_origine():
    """Vrai pendant le rendu d'un devis aux règles d'origine."""
    return _REGLES_ORIGINE.get()


def regles_avant_2710():
    """Vrai pendant le rendu d'un devis C&I aux règles d'avant le niveau 3."""
    return _REGLES_AVANT_2710.get()


#: AMOT101 (D-ACI-21=a) — vrai pendant le rendu d'un document C&I en anglais :
#: milliers « , », décimale « . » (« 484,992.48 », « 65.32 ») ; RPDF30 —
#: étendu au résidentiel en anglais ; FR, AR, agricole et devis aux règles
#: d'origine inchangés.
_FORMAT_ANGLAIS = contextvars.ContextVar('format_anglais', default=False)


@contextlib.contextmanager
def format_langue(data):
    """Le format des nombres du rendu de ``data`` (posé puis RETIRÉ)."""
    data = data if isinstance(data, dict) else {}
    anglais = (str(data.get('langue_sortie') or '').strip().lower()[:2] == 'en'
               and str(data.get('mode_installation') or '').strip().lower()
               in ('commercial', 'industriel', 'residentiel', 'résidentiel',
                   '')
               and not data.get('regles_calcul_origine'))
    jeton = _FORMAT_ANGLAIS.set(anglais)
    try:
        yield
    finally:
        _FORMAT_ANGLAIS.reset(jeton)


def format_anglais():
    """Vrai pendant le rendu d'un document C&I en anglais (AMOT101)."""
    return _FORMAT_ANGLAIS.get()


def decimale(texte):
    """« 0,5 » à la française, « 0.5 » dans un document C&I en anglais."""
    return texte if _FORMAT_ANGLAIS.get() else texte.replace(".", ",")


def fmt_centimes(v):
    """Montant au CENTIME à la française : 1 166,67.

    QJR122 — l'arrondi est aligné sur la chaîne canonique
    (``selectors._canonical_totaux`` quantifie en ``ROUND_HALF_UP`` au
    centime) : le formatage flottant de Python arrondit en mode BANQUIER,
    de sorte que le MÊME devis pouvait afficher deux nombres différents
    entre le PDF et l'échéancier / ``option_totaux``. On repasse par
    ``Decimal(str(v))`` — la représentation décimale courte, celle que la
    chaîne canonique aurait produite — avant de quantifier.
    """
    try:
        d = Decimal(str(v)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError, TypeError):
        return str(v)
    if _FORMAT_ANGLAIS.get():
        return f"{d:,.2f}"
    return f"{d:,.2f}".replace(",", " ").replace(".", ",")


def fmt_centimes_mad(v):
    """``fmt_centimes`` suffixé « MAD » — le format des lignes de total."""
    return fmt_centimes(v) + " MAD"


def pct_fr(v):
    """AMOT24 — UN pourcentage (remise, TVA) à la française : valeur EXACTE,
    virgule décimale, sans zéros inutiles — 2,5 ; 20 ; 7,25.

    Jamais ``int(x)`` (qui imprimait « −2 % » pour une remise de 2,5 %) ni
    le point anglais (« 2.5 »). Stdlib seulement.

    Règles d'origine (devis envoyé avant AMOT24) : le format d'hier,
    ``int(x)`` pour un entier, sinon la valeur telle quelle (« 2.5 »)."""
    if _REGLES_ORIGINE.get():
        try:
            return str(int(v)) if v == int(v) else str(v)
        except (TypeError, ValueError):
            return str(v)
    try:
        d = Decimal(str(v))
    except (InvalidOperation, ValueError, TypeError):
        return str(v)
    txt = format(d.normalize(), "f")
    if "." in txt:
        txt = txt.rstrip("0").rstrip(".")
    return decimale(txt)


def fmt_dirhams(v, sep="\u202f"):
    """AMOT26 — montant client ENTIER (au dirham) à la française, arrondi
    ROUND_HALF_UP (la règle de l'écran ``Intl``/``solar.js formatMoney`` et
    de la chaîne canonique) : 52 650,50 → « 52 651 ».

    LE formateur entier du moteur : ``round(float(x))`` arrondissait au PAIR
    (banquier), donc 52 650,5 → 52 650 au PDF contre 52 651 à l'écran.
    ``sep`` = séparateur de milliers (espace fine insécable par défaut).

    Règles d'origine (devis envoyé avant AMOT26) : l'arrondi d'hier
    (``round`` de Python)."""
    if _REGLES_ORIGINE.get():
        try:
            return f"{int(round(float(v))):,}".replace(",", sep)
        except (TypeError, ValueError):
            return str(v)
    try:
        d = Decimal(str(v)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError, TypeError):
        return str(v)
    return f"{int(d):,}".replace(",", "," if _FORMAT_ANGLAIS.get() else sep)


def pu_ht_remise(it):
    """AMOT45 — P.U. HT d'une ligne APRÈS remise globale (QJRREM :
    ``pu_ht_remise`` posé par le builder), le catalogue à défaut."""
    valeur = (it or {}).get("pu_ht_remise")
    if valeur is None:
        return float((it or {}).get("prix_unit_ht") or 0)
    return float(valeur)


def total_ht_remise(it):
    """AMOT45 — total HT d'une ligne APRÈS remise globale
    (``total_ht_remise`` du builder), P.U. catalogue × quantité à défaut."""
    valeur = (it or {}).get("total_ht_remise")
    if valeur is None:
        return float((it or {}).get("prix_unit_ht") or 0) * float(
            (it or {}).get("quantite") or 0)
    return float(valeur)


def lignes_remisees(items, *, catalogue_seul=False):
    """AMOT45 (C-AMOT-057) — LE helper unique de la remise ligne par ligne
    (extrait du résidentiel) : pour chaque item, ``(item, pu_catalogue,
    pu_remise, total_catalogue, total_remise, remisee)``. Σ ``total_remise``
    = Total HT de la chaîne (répartition du noyau, QJRREM) ; ``remisee`` dit
    si le catalogue doit être barré.

    ``catalogue_seul`` (devis envoyé avant AMOT45, ``regles_calcul = 1`` —
    décision fondateur 08/10/2026) : prix remisés = catalogue, rien de barré,
    l'affichage d'hier des pages agricole et équipements C&I."""
    sortie = []
    for it in items or []:
        pu_cat = float((it or {}).get("prix_unit_ht") or 0)
        qte = float((it or {}).get("quantite") or 0)
        if catalogue_seul:
            sortie.append((it, pu_cat, pu_cat, pu_cat * qte, pu_cat * qte,
                           False))
            continue
        pu_rem = pu_ht_remise(it)
        tot_rem = total_ht_remise(it)
        sortie.append((it, pu_cat, pu_rem, pu_cat * qte, tot_rem,
                       abs(pu_rem - pu_cat) > 0.004))
    return sortie
