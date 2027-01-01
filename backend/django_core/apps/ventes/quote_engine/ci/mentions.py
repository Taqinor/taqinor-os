"""CIQ305 — Mentions et hypothèses C&I : UNE table, sourcée et trilingue,
servie au PDF (``commercial/equip.py``, ``industriel/finance.py``, et les
couvertures en CIQ307) et à /proposition (``synthese_ci['hypotheses']``).

POURQUOI. La mention 82-21 était recopiée en dur dans les gabarits (« net des
frais réseau », « plafond en révision » — contredits par D-CIQ-4) au lieu de
lire ``MENTION_82_21`` ; la note « la pointe n'est sécurisée qu'avec un
stockage — non promise sans batterie » s'imprimait même quand l'offre servie
portait une batterie (C3-25) ; aucun document ne disait le tarif utilisé ni
sa source (C3-VB-02, C3-26, C3-27).

RÈGLES.
  * Les textes réglementaires (82-21, BT, art. 13) sont LUS dans
    ``constants_82_21`` (CIQ201) — jamais recopiés ici ; leurs versions
    anglaise et arabe sont des TRADUCTIONS de ces constantes (mêmes chiffres,
    aucun chiffre ajouté — règle F), à relire par Reda.
  * Le tarif cité est celui du bloc ``economie_ci`` servi (contrat CIQ11 :
    facture du client datée, sinon grille officielle étiquetée « repli »).
  * Jamais « heures les plus chères », jamais « puissance souscrite lissée ».
  * Module PUR : dict → liste, aucune base, aucun changement de statut
    (règle #4).

Forme d'une entrée (contrat ``proposal_data.json`` › ``synthese_ci``) :
``{cle, textes{fr, en, ar}, source, date}``.
"""
from __future__ import annotations

import re

from ..constants_82_21 import (
    ANRE_PERIODE,
    ANRE_TARIF_SOURCE,
    MENTION_82_21,
    MENTION_ART13,
    MENTION_BT,
    PLAFOND_INJECTION_SOURCE,
    mention_mt,
)
from ..lecture_pure import nombre_normalise
from ..montants import regles_avant_2710

LANGUES = ("fr", "en", "ar")

#: AMOT81 — l'origine du prix du kWh dite sur le document commercial quand
#: c'est la grille ONEE publiée ({date} : la date de la grille, jamais
#: inventée). AMOT88 — en mots du client : ni « repli », ni « capture »,
#: ni « non reconfirmée » ; la grille est datée sous une forme neutre.
#: Décision fondateur 26/10/2026 — sans « à confirmer sur votre facture »
#: (réserve interne, jamais imprimée au client).
TEXTES_TARIF_GRILLE = {
    "fr": "Tarif ONEE {tension}publié{date}.",
    "en": "Published ONEE {tension}tariff{date}.",
    "ar": "تعريفة المكتب الوطني {tension}المنشورة{date}.",
}
TEXTES_GRILLE_DATEE = {"fr": " (grille du {date})",
                       "en": " (tariff of {date})",
                       "ar": " (تعريفة بتاريخ {date})"}
#: Tension de la grille (``tarif.contrat`` : ``bt_*`` / ``mt_*``).
TEXTES_TENSION_GRILLE = {
    "bt": {"fr": "BT ", "en": "low-voltage ", "ar": "للجهد المنخفض "},
    "mt": {"fr": "MT ", "en": "medium-voltage ", "ar": "للجهد المتوسط "},
}

#: Date de la décision ANRE 04/26 (début de validité, ``ANRE_PERIODE``).
DATE_ANRE = ANRE_PERIODE[0].isoformat()

# ── Textes réglementaires : le français EST la constante (CIQ201) ───────────
TEXTES_82_21 = {
    "fr": MENTION_82_21,
    "en": ("ANRE surplus tariff (decision 04/26): 18 cDH/kWh off-peak, "
           "21 cDH/kWh peak, excl. VAT and system-services charge; legal cap "
           "20 % of annual production (law 82-21, art. 12); tariff fixed at "
           "the signature of the agreement, then indexed on the average "
           "general tariff"),
    "ar": ("تعريفة الفائض حسب الهيئة الوطنية لضبط الكهرباء (القرار 04/26): "
           "18 سنتيم درهم/كيلوواط ساعة خارج الذروة و21 سنتيم درهم/كيلوواط "
           "ساعة في الذروة، دون احتساب الرسوم وخدمات النظام؛ السقف القانوني "
           "20 % من الإنتاج السنوي (القانون 82-21، المادة 12)؛ تعريفة "
           "مثبتة عند توقيع الاتفاقية ثم مفهرسة على متوسط التعريفة العامة"),
}
TEXTES_BT = {
    "fr": MENTION_BT,
    "en": ("Surplus resale not open on low voltage to date — ANRE decision "
           "04/26; installation sized for self-consumption"),
    "ar": ("بيع الفائض غير مفتوح في الجهد المنخفض إلى حدود اليوم — قرار "
           "الهيئة الوطنية لضبط الكهرباء 04/26؛ المنشأة مصممة للاستهلاك "
           "الذاتي"),
}
TEXTES_ART13 = {
    "fr": MENTION_ART13,
    "en": ("System and distribution services charge provided for by art. 13 "
           "of law 82-21: not yet set by ANRE, not included"),
    "ar": ("مساهمة خدمات النظام والتوزيع المنصوص عليها في المادة 13 من "
           "القانون 82-21: لم تحددها الهيئة بعد، غير مدرجة"),
}

# ── Conventions du Groupe CIQ ───────────────────────────────────────────────
#: Convention 2 : la centrale réduit l'ÉNERGIE achetée, jamais la puissance.
TEXTES_PUISSANCE = {
    "fr": ("La centrale réduit l'énergie achetée ; la puissance souscrite et "
           "la prime fixe ne changent pas."),
    "en": ("The plant reduces the energy you buy; the subscribed power and "
           "the fixed charge do not change."),
    "ar": ("تقلص المحطة الطاقة المشتراة؛ القدرة المكتتبة والإتاوة الثابتة "
           "لا تتغيران."),
}
#: Note sur la pointe SANS batterie (texte des couvertures, C3-25). Fondateur
#: 27/10/2026 — un fait, jamais une réserve ; devis SANS option « avec ».
TEXTES_POINTE_SANS = {
    "fr": "Le soir et la nuit, votre consommation reste fournie par le réseau.",
    "en": "In the evening and at night, your consumption is still supplied by "
          "the grid.",
    "ar": "في المساء والليل، يظل استهلاككم مزودًا من الشبكة.",
}
#: Fondateur 27/10/2026 — même note quand le devis PORTE l'option « avec ».
TEXTES_POINTE_SANS_OPTION_AVEC = {
    "fr": ("Le soir et la nuit, votre consommation reste fournie par le "
           "réseau ; l'option avec batterie la couvre."),
    "en": ("In the evening and at night, your consumption is still supplied "
           "by the grid; the battery option covers it."),
    "ar": "في المساء والليل، يظل استهلاككم مزودًا من الشبكة؛ ويغطيه خيار البطارية.",
}
#: CPDF9 — l'option « avec » ne couvre qu'une PART du soir et de la nuit :
#: la part servie (restitution ÷ consommation hors production), en %.
TEXTES_POINTE_OPTION_AVEC_PART = {
    "fr": ("Le soir et la nuit, votre consommation reste fournie par le "
           "réseau ; l'option avec batterie en couvre {pct}\u00a0%."),
    "en": ("In the evening and at night, your consumption is still supplied "
           "by the grid; the battery option covers {pct}% of it."),
    "ar": ("في المساء والليل، يظل استهلاككم مزودًا من الشبكة؛ ويغطي خيار "
           "البطارية {pct}\u00a0% منه."),
}
#: CPDF9 — « la couvre » seulement à partir de cette part (décision prise
#: pour le fondateur, à revoir).
SEUIL_COUVRE_SOIR = 0.90
#: ``option_avec.batterie.besoin_nocturne_kwh`` est servi pour un jour MOYEN
#: de l'année (jours types pondérés) : × 365 = l'année.
JOURS_AN = 365
#: Note sur la pointe AVEC batterie que le moteur ne chiffre pas.
TEXTES_POINTE_AVEC_NON_CHIFFREE = {
    "fr": "Couverture du soir selon la capacité installée — non chiffrée.",
    "en": "Evening coverage depending on the installed capacity — not "
          "quantified.",
    "ar": "تغطية المساء حسب السعة المركبة — غير مقدرة بالأرقام.",
}
#: D-CIQ-5 — tant que la visite n'a pas eu lieu. Décision fondateur
#: 26/10/2026 — le devis C&I entier est dit préliminaire (bandeau imprimé
#: sur chaque document C&I, ``ci.couverture.bandeau_reserve``).
TEXTES_VISITE = {
    "fr": "Devis préliminaire — les prix pourront être ajustés après la "
          "visite technique.",
    "en": "Preliminary quote — prices may be adjusted after the technical "
          "site visit.",
    "ar": "عرض أولي — يمكن تعديل الأسعار بعد الزيارة التقنية.",
}
SOURCE_CONVENTION_2 = "conventions Groupe CIQ (convention 2)"
SOURCE_POINTE = "composition de l'offre servie (CIQ302)"
SOURCE_VISITE = "D-CIQ-5"
#: ADEV110 (ADEV77, D-ACI-1=b) — consommation extrapolée d'un relevé de n < 12
#: mois (hypothèse ``consommation`` de l'étude, source « relevé partiel (n mois) »).
TEXTES_CONSOMMATION_ESTIMEE = {
    "fr": "Consommation : estimation sur {n} mois relevés.",
    "en": "Consumption: estimate based on {n} metered months.",
    "ar": "الاستهلاك: تقدير على أساس {n} أشهر مسجلة.",
}
_RELEVE_PARTIEL = re.compile(r"relevé partiel \((\d+) mois\)")
#: Fondateur 24/11/2026 — consommation estimée depuis la puissance maximale
#: appelée (``domain.estimation_puissance_ci``) : dite au client comme le
#: relevé partiel, même entrée ``consommation_estimee``, même note de couverture.
TEXTES_CONSOMMATION_ESTIMEE_PUISSANCE = {
    "fr": "Consommation : estimation à partir de la puissance maximale déclarée ({kva} kVA).",
    "en": "Consumption: estimate based on the declared maximum power ({kva} kVA).",
    "ar": "الاستهلاك: تقدير على أساس القدرة القصوى المصرح بها ({kva} kVA).",
}
_PUISSANCE_MAX = re.compile(r"puissance maximale appelée ([\d ]+(?:,\d+)?) kVA")


def _dict(v):
    return v if isinstance(v, dict) else {}


def _entree(cle, textes, source, date=None):
    return {"cle": cle, "textes": dict(textes), "source": source,
            "date": date}


def texte(textes, langue="fr"):
    """Le texte d'une mention dans la langue du document (repli français)."""
    return textes.get(langue) or textes["fr"]


def texte_revente(langue="fr"):
    """La mention 82-21 imprimée sous une ligne d'injection (PDF)."""
    return texte(TEXTES_82_21, langue)


# ── AMOT40 (C-AMOT-049) — LES SIX mentions de revente, trilingues ──────────
# ``economie_ci.revente_ci`` sert SIX mentions (82-21, non garanti, second
# compteur, TSS, tarif arrêté, art. 13) en FRANÇAIS ; le PDF en anglais n'en
# imprimait que deux (« non garanti » perdu) et le commercial une seule. Le
# français EST la constante servie ; les versions en/ar sont des TRADUCTIONS
# (mêmes chiffres, aucun ajouté) — À RELIRE PAR LE FONDATEUR (patron CIQM22).
TEXTES_NON_GARANTI_EN_AR = {
    "en": ("Annual potential capped, not guaranteed: curtailment and "
           "shutdowns without compensation (law 82-21 art. 32)."),
    "ar": ("إمكانات سنوية محددة بسقف وغير مضمونة: تقليص وتوقفات دون تعويض "
           "(القانون 82-21، المادة 32)."),
}
TEXTES_SECOND_COMPTEUR_EN_AR = {
    "en": "Second meter for the self-generated energy required (ANRE 04/26 "
          "art. 9).",
    "ar": "يُشترط عداد ثانٍ للطاقة المنتجة ذاتياً (الهيئة 04/26، المادة 9).",
}
TEXTES_TSS_EN_AR = {
    "en": "Any system-services charge (TSS) on injected energy not deducted "
          "(ANRE 02/25 §4).",
    "ar": "رسوم خدمات النظام المحتملة على الطاقة المحقونة غير مخصومة "
          "(الهيئة 02/25، الفقرة 4).",
}
TEXTES_TARIF_ARRETE_EN_AR = {
    "en": ("Tariff fixed at the signature of the agreement then indexed on "
           "the average general tariff (ANRE 04/26 art. 10) — held constant "
           "here, no indexation assumed."),
    "ar": ("تعريفة مثبتة عند توقيع الاتفاقية ثم مفهرسة على متوسط التعريفة "
           "العامة (الهيئة 04/26، المادة 10) — ثابتة هنا، دون افتراض أي "
           "فهرسة."),
}


def _table_revente():
    """``{texte français servi (sans point final): {fr, en, ar}}``."""
    from apps.ventes import economie_ci as _eco
    table = {
        MENTION_82_21: TEXTES_82_21,
        MENTION_ART13: TEXTES_ART13,
        _eco.MENTION_NON_GARANTI: dict(TEXTES_NON_GARANTI_EN_AR,
                                       fr=_eco.MENTION_NON_GARANTI),
        _eco.MENTION_SECOND_COMPTEUR: dict(TEXTES_SECOND_COMPTEUR_EN_AR,
                                           fr=_eco.MENTION_SECOND_COMPTEUR),
        _eco.MENTION_TSS: dict(TEXTES_TSS_EN_AR, fr=_eco.MENTION_TSS),
        _eco.MENTION_TARIF_ARRETE: dict(TEXTES_TARIF_ARRETE_EN_AR,
                                        fr=_eco.MENTION_TARIF_ARRETE),
    }
    return {cle.rstrip(". "): textes for cle, textes in table.items()}


def mentions_revente(mentions_servies, langue="fr"):
    """Chaque mention SERVIE par ``revente.mentions``, dans la langue du
    document (repli : le texte servi tel quel). Une mention par entrée,
    point final assuré ; français octet pour octet hors ponctuation."""
    table = _table_revente()
    sortie = []
    for brut in mentions_servies or []:
        if not brut:
            continue
        cle = str(brut).rstrip(". ")
        textes = table.get(cle)
        txt = texte(textes, langue) if textes else str(brut)
        txt = txt.rstrip()
        sortie.append(txt if txt.endswith(".") else txt + ".")
    return sortie


def _tension(data):
    etude_ci = _dict(_dict(data.get("etude")).get("etude_ci"))
    tension = _dict(_dict(etude_ci.get("entrees_resolues")).get(
        "tension")).get("valeur")
    if not isinstance(tension, str) or not tension.strip():
        # Sans moteur : la tension DÉCLARÉE à l'écran (une saisie) ; AMOT81 —
        # un brouillon auto C&I la porte sous ``tension``.
        tension = (_dict(data.get("etude")).get("tension_raccordement")
                   or _dict(data.get("etude")).get("tension"))
    if isinstance(tension, str) and tension.strip():
        return tension.strip().lower()
    contrat = str(_dict(_dict(data.get("economie_ci")).get("tarif")).get(
        "contrat") or "")
    if contrat == "mt_general":
        return "mt"
    if contrat.startswith("bt"):
        return "bt"
    return None


def _puissance_souscrite_declaree(data):
    etude_ci = _dict(_dict(data.get("etude")).get("etude_ci"))
    entree = _dict(etude_ci.get("entrees_resolues")).get(
        "puissance_souscrite_kva")
    valeur = _dict(entree).get("valeur") if isinstance(entree, dict) \
        else entree
    return valeur not in (None, "", 0)


def _mention_tarif(tarif):
    """Le tarif utilisé et sa source (contrat CIQ11), ou None."""
    origine = tarif.get("origine")
    postes = [p for p in tarif.get("tarifs_par_poste") or []
              if isinstance(p, dict)]
    date = next((p.get("releve_le") for p in postes if p.get("releve_le")),
                None)
    if origine == "declare_facture":
        textes = {
            "fr": "Prix du kWh : ceux de votre facture d'électricité.",
            "en": "kWh prices: those of your electricity bill.",
            "ar": "أثمنة الكيلوواط ساعة: تلك الواردة في فاتورة الكهرباء "
                  "الخاصة بكم.",
        }
    elif origine == "grille_officielle":
        textes = {
            "fr": ("Prix du kWh : tarif officiel ONEE publié, en attendant "
                   "la lecture de votre facture."),
            "en": ("kWh prices: published official ONEE tariff, until your "
                   "bill is read."),
            "ar": ("أثمنة الكيلوواط ساعة: التعريفة الرسمية المنشورة للمكتب "
                   "الوطني إلى حين قراءة فاتورتكم."),
        }
    else:
        return None
    source = tarif.get("mention") or (postes[0].get("source")
                                      if postes else None)
    return _entree("tarif", textes, source, date)


def mention_tarif_mt(tarif, mention_grille=None, langue=None):
    """AMOT81 — la source du prix du kWh MT imprimée avec l'argent :
    ``mention_grille`` (barème ONEE, ``MENTION_MT``) seulement quand la grille
    officielle est la source (ou sans bloc C&I) ; tarif lu sur la facture du
    client ⇒ « Prix du kWh : ceux de votre facture… » ; sinon rien.
    AMOT84 — défaut : ``MENTION_MT`` dans la langue du document."""
    if not isinstance(tarif, dict) or \
            tarif.get("origine") == "grille_officielle":
        return mention_mt(langue) if mention_grille is None else mention_grille
    entree = _mention_tarif(tarif)
    return texte(entree["textes"], langue) if entree else ""


def ligne_tarif_grille(tarif, langue=None):
    """AMOT81 / AMOT88 — « Tarif ONEE BT publié — à confirmer sur votre
    facture (grille du 16/02/2025). » quand la grille ONEE publiée est la
    source, sinon None. La date est celle de la ligne de grille
    (``releve_le``) ; la tension, celle du contrat servi (``bt_*`` /
    ``mt_*``, sinon rien)."""
    tarif = _dict(tarif)
    if tarif.get("origine") != "grille_officielle":
        return None
    postes = [p for p in tarif.get("tarifs_par_poste") or []
              if isinstance(p, dict)]
    releve = next((str(p["releve_le"]) for p in postes if p.get("releve_le")),
                  "")
    date = ""
    if len(releve) == 10 and releve[4] == releve[7] == "-":
        date = texte(TEXTES_GRILLE_DATEE, langue).format(
            date=f"{releve[8:]}/{releve[5:7]}/{releve[:4]}")
    tension = TEXTES_TENSION_GRILLE.get(
        str(tarif.get("contrat") or "")[:2])
    return texte(TEXTES_TARIF_GRILLE, langue).format(
        date=date, tension=texte(tension, langue) if tension else "")


#: AMOT91 — le prix du kWh lu sur la facture du client (valeur d'une rangée
#: « Prix du kWh » : sans le préfixe de la mention complète).
TEXTES_TARIF_FACTURE = {
    "fr": "ceux de votre facture d'électricité",
    "en": "those of your electricity bill",
    "ar": "تلك الواردة في فاتورة الكهرباء الخاصة بكم",
}


def ligne_tarif_client(tarif, langue=None):
    """AMOT88 — le prix du kWh en mots du client : la grille ONEE publiée et
    sa date (``ligne_tarif_grille``) ou « ceux de votre facture
    d'électricité » ; None sans tarif servi. Remplace la valeur interne
    « grille ONEE …, repli » d'``economie_ci.hypotheses``."""
    grille = ligne_tarif_grille(tarif, langue)
    if grille:
        return grille
    if _dict(tarif).get("origine") == "declare_facture":
        return texte(TEXTES_TARIF_FACTURE, langue)
    return None


def _batterie_servie(data):
    if data.get("avec_batterie_differee"):
        return False
    servie = data.get("option_servie")
    if servie == "avec":
        return True
    if servie == "sans":
        return False
    return bool(data.get("avec_ok") and not data.get("sans_ok"))


def texte_capacite(gabarit, nominal):
    """ADNV39 (D-ADNV-5) — ``gabarit`` sans « utiles » quand la capacité NOMINALE
    de la fiche est servie ; tel quel sinon (l'utile reste dit « utile »)."""
    if nominal:
        for avant, apres in (("kWh utiles", "kWh"), ("kWh usable battery", "kWh battery"),
                             ("usable kWh", "kWh"), ("بسعة مفيدة", "بسعة")):
            gabarit = gabarit.replace(avant, apres)
    return gabarit


#: Fondateur 26/10/2026 — la valeur de l'option « avec batterie » CHIFFRÉE
#: par le moteur C&I (``etude_ci.option_avec``) : des chiffres du moteur
#: seulement, jamais une promesse ni un « non chiffré ».
TEXTES_OPTION_AVEC = {
    "fr": ("Batterie de {cap} kWh utiles : {rest} kWh/an restitués le soir et "
           "la nuit, {eco} MAD HT d'économie par an avec l'option batterie."),
    "en": ("{cap} kWh usable battery: {rest} kWh/year delivered in the evening "
           "and at night, {eco} MAD excl. VAT saved per year with the battery "
           "option."),
    "ar": ("بطارية بسعة مفيدة {cap} كيلوواط ساعة: {rest} كيلوواط ساعة سنويًا "
           "تُستعاد في المساء والليل، و{eco} درهم دون احتساب الضريبة من التوفير "
           "سنويًا مع خيار البطارية."),
}

#: AMOT123 (C-AMOT-VER4-030) — base « ttc » (TVA non récupérable) : la même
#: phrase, l'économie de l'option en TTC.
TEXTES_OPTION_AVEC_TTC = {
    "fr": TEXTES_OPTION_AVEC["fr"].replace("MAD HT", "MAD TTC"),
    "en": TEXTES_OPTION_AVEC["en"].replace("MAD excl. VAT", "MAD incl. VAT"),
    "ar": TEXTES_OPTION_AVEC["ar"].replace("دون احتساب الضريبة", "مع احتساب الضريبة"),
}


def _nombre_langue(valeur, langue, decimales=0):
    texte_ = f"{valeur:,.{decimales}f}"
    if langue == "en":
        return texte_
    return texte_.replace(",", " ").replace(".", ",")


def valeur_option_avec(data):
    """``{economie_annuelle_mad, retour_simple_ans, capacite_utile_kwh,
    restitue_kwh_an, textes{fr,en,ar}}`` de l'option « avec batterie » C&I
    (``etude_ci.option_avec`` posé par le rafraîchisseur depuis les LIGNES),
    ou ``None`` quand le moteur ne la chiffre pas. CPDF2 — le retour est
    CELUI servi par l'étude (``option_avec.retour_simple_ans``), jamais un
    quotient recalculé ici ; absent ⇒ ``None`` (ligne omise)."""
    data = _dict(data)
    avec = _dict(_dict(_dict(data.get("etude")).get("etude_ci")).get("option_avec"))
    eco = nombre_normalise(avec.get("economie_annuelle_mad"))
    stock = _dict(_dict(avec.get("bilan")).get("batterie"))
    cap = nombre_normalise(stock.get("capacite_utile_kwh"))
    nominal = nombre_normalise(_dict(avec.get("batterie")).get("capacite_nominale_kwh"))
    rest = nombre_normalise(stock.get("restitue_kwh_an"))
    if not eco or eco <= 0 or not cap or rest is None:
        return None
    retour = nombre_normalise(avec.get("retour_simple_ans"))
    if regles_avant_2710():
        # Niveau de règles 3 — un devis envoyé garde le retour qu'il
        # imprimait : total HT net de l'option ÷ économie annuelle HT.
        totaux = (_dict(_dict(data.get("option_batterie")).get("totaux"))
                  or _dict(data.get("totaux_avec")))
        ht = nombre_normalise(totaux.get("ht_net"))
        retour = round(ht / eco, 1) if ht else None
    # AMOT123 — base « ttc » servie (niveau 12) : l'économie TTC de l'option.
    eco_ttc = (economie_ttc_option_avec(data) if _dict(data.get("economie_ci")).get("base") == "ttc"
               and not data.get("regles_0411_historique") else None)
    textes = {lg: texte_capacite(gabarit, nominal).format(
                  cap=_nombre_langue(nominal or cap, lg, 1), rest=_nombre_langue(rest, lg),
                  eco=_nombre_langue(eco_ttc or eco, lg))
              for lg, gabarit in (TEXTES_OPTION_AVEC_TTC if eco_ttc else TEXTES_OPTION_AVEC).items()}
    valeur = {"economie_annuelle_mad": round(eco, 2),
              "retour_simple_ans": retour if retour and retour > 0 else None,
              "capacite_utile_kwh": cap, "restitue_kwh_an": rest,
              "textes": textes}
    if nominal:
        valeur["capacite_nominale_kwh"] = nominal
    if eco_ttc:
        valeur["economie_annuelle_ttc_mad"] = round(eco_ttc, 2)
    valeur.update(non_rentable_option_avec(avec))
    return valeur


#: D-HYB-5 (fondateur 17/11/2026) — l'onduleur hybride gardé pour la banque
#: maximale, dit au client quand un plus petit suffirait au départ (phrase
#: française approuvée par le fondateur). Clés : 1 appareil / plusieurs.
TEXTES_EXTENSION_ONDULEUR = {
    "retenu": {
        "fr": ("Onduleur hybride {kw} kW retenu pour l'extension",
               "{n} onduleurs hybrides de {kw} kW retenus pour l'extension"),
        "en": ("{kw} kW hybrid inverter selected for expansion",
               "{n} × {kw} kW hybrid inverters selected for expansion"),
        "ar": ("تم اختيار عاكس هجين بقدرة {kw} كيلوواط للتوسعة",
               "تم اختيار {n} عواكس هجينة بقدرة {kw} كيلوواط للتوسعة"),
    },
    "batteries": {
        "fr": " : l'installation peut recevoir jusqu'à {max} batteries ({ajout} à ajouter plus tard). ",
        "en": ": the installation can take up to {max} batteries ({ajout} to add later). ",
        "ar": ": يمكن للمنشأة استيعاب ما يصل إلى {max} بطاريات ({ajout} تُضاف لاحقًا). ",
    },
    "suffisant": {
        "fr": ("Un onduleur de {kw} kW suffirait pour l'installation de départ.",
               "{n} onduleurs de {kw} kW suffiraient pour l'installation de départ."),
        "en": ("A {kw} kW inverter would be enough for the initial installation.",
               "{n} × {kw} kW inverters would be enough for the initial installation."),
        "ar": ("عاكس بقدرة {kw} كيلوواط يكفي للمنشأة الأولية.",
               "{n} عواكس بقدرة {kw} كيلوواط تكفي للمنشأة الأولية."),
    },
}


def _texte_appareils(cle, langue, kw, n):
    seul, plusieurs = TEXTES_EXTENSION_ONDULEUR[cle][langue]
    kw_txt = _nombre_langue(kw, langue, 0 if float(kw).is_integer() else 1)
    return (seul if n == 1 else plusieurs).format(kw=kw_txt, n=n)


def extension_option_avec(data):
    """D-HYB-5 — ``{textes{fr,en,ar}, retenu_kw, suffisant_kw, batteries_max,
    batteries_a_ajouter}`` quand l'étude sert ``option_avec.onduleur_extension``
    (moins de batteries chiffrées que la banque maximale ET un onduleur plus
    petit suffirait), ``None`` sinon (anciens devis, banque complète, même
    onduleur : rien d'imprimé). Des faits SERVIS seulement : kW par appareil,
    nombre d'appareils, banque maximale, batteries chiffrées."""
    avec = _dict(_dict(_dict(_dict(data).get("etude")).get("etude_ci")).get("option_avec"))
    ext = _dict(avec.get("onduleur_extension"))
    retenu, suffisant = _dict(ext.get("retenu")), _dict(ext.get("suffisant"))
    kw_r, kw_s = nombre_normalise(retenu.get("kw_ac")), nombre_normalise(suffisant.get("kw_ac"))
    n_r, n_s = nombre_normalise(retenu.get("quantite")), nombre_normalise(suffisant.get("quantite"))
    maxi = nombre_normalise(ext.get("batteries_max"))
    chiffrees = nombre_normalise(_dict(avec.get("batterie")).get("quantite"))
    if not (kw_r and kw_s and n_r and n_s and maxi and chiffrees) or maxi <= chiffrees:
        return None
    ajout = int(maxi - chiffrees)
    textes = {lg: (_texte_appareils("retenu", lg, kw_r, int(n_r))
                   + TEXTES_EXTENSION_ONDULEUR["batteries"][lg].format(max=int(maxi), ajout=ajout)
                   + _texte_appareils("suffisant", lg, kw_s, int(n_s)))
              for lg in ("fr", "en", "ar")}
    return {"textes": textes, "retenu_kw": kw_r, "suffisant_kw": kw_s,
            "batteries_max": int(maxi), "batteries_a_ajouter": ajout}


#: Fondateur 19/11/2026 — « démarrer avec une seule batterie » (case de
#: l'écran) : le système à UNE batterie que le calculateur compose (panneaux
#: de CE système, onduleur gardé pour la banque) et son prix, sous l'option
#: « avec batterie ». Phrase française du fondateur ; ``{prix}`` = TTC, HT
#: quand la base du document est HT. Clés : (singulier, pluriel).
TEXTES_DEPART_UNE_BATTERIE = {
    "debut": {
        "fr": "Pour démarrer avec une seule batterie : {n} {panneaux} ({kwc} kWc) et 1 batterie "
              "de {kwh} kWh utiles — {prix} MAD {base}{remise}.",
        "en": "To start with a single battery: {n} {panneaux} ({kwc} kWp) and 1 battery of "
              "{kwh} usable kWh — {prix} MAD {base}{remise}.",
        "ar": "للبدء ببطارية واحدة فقط: {n} {panneaux} ({kwc} كيلوواط ذروة) وبطارية واحدة "
              "بسعة مفيدة {kwh} كيلوواط ساعة — {prix} درهم {base}{remise}.",
    },
    # Fondateur 19/11/2026 — la remise du devis est comprise dans ce prix : dit.
    "remise": {"fr": " (remise comprise)", "en": " (discount included)", "ar": " (شامل الخصم)"},
    # Arabe : 3 à 10 ⇒ pluriel, 11 et plus ⇒ singulier (tamyiz) — 3e forme.
    "panneaux": {"fr": ("panneau", "panneaux"), "en": ("panel", "panels"),
                 "ar": ("لوح شمسي", "ألواح شمسية", "لوحًا شمسيًا")},
    "base": {"TTC": {"fr": "TTC", "en": "incl. VAT", "ar": "مع احتساب الضريبة"},
             "HT": {"fr": "HT", "en": "excl. VAT", "ar": "دون احتساب الضريبة"}},
    "suite": {
        "fr": (" La seconde batterie pourra être ajoutée ensuite : l'onduleur est déjà prévu pour.",
               " Les {m} autres batteries pourront être ajoutées ensuite : l'onduleur est déjà "
               "prévu pour."),
        "en": (" The second battery can be added later: the inverter is already sized for it.",
               " The other {m} batteries can be added later: the inverter is already sized "
               "for them."),
        # Arabe : 2 ⇒ duel (3e forme), 3 à 10 ⇒ pluriel, 11 et plus ⇒ singulier (4e).
        "ar": (" يمكن إضافة البطارية الثانية لاحقًا: العاكس مُهيّأ لها مسبقًا.",
               " يمكن إضافة {m} بطاريات أخرى لاحقًا: العاكس مُهيّأ لها مسبقًا.",
               " يمكن إضافة بطاريتين أخريين لاحقًا: العاكس مُهيّأ لهما مسبقًا.",
               " يمكن إضافة {m} بطارية أخرى لاحقًا: العاكس مُهيّأ لها مسبقًا."),
    },
}


def base_document_ht(data):
    """La base d'argent du document est-elle HT (TVA récupérable déclarée) ?
    ``synthese.argent.base`` (comme ``options_cote._ligne_prix``), à défaut
    ``economie_ci.base`` du builder."""
    data = _dict(data)
    synthese = _dict(data.get("com_synthese") or data.get("ind_synthese"))
    base = _dict(synthese.get("argent")).get("base") or _dict(data.get("economie_ci")).get("base")
    return base == "ht"


def valeurs_depart_une_batterie(data):
    """``{n, kwc, kwh, nominal, prix, m, base}`` LUS sur le bloc
    ``etude_ci.depart_une_batterie`` (calculé par le serveur,
    ``domain.depart_une_batterie_ci``), ``None`` quand il est absent ou
    incomplet — rien n'est recalculé ici."""
    data = _dict(data)
    bloc = _dict(_dict(_dict(data.get("etude")).get("etude_ci")).get("depart_une_batterie"))
    base = "HT" if base_document_ht(data) else "TTC"
    valeurs = {"n": nombre_normalise(bloc.get("nb_panneaux")), "kwc": nombre_normalise(bloc.get("kwc")),
               "kwh": nombre_normalise(bloc.get("capacite_utile_kwh")),
               "prix": nombre_normalise(bloc.get("total_ht" if base == "HT" else "total_ttc")),
               "m": nombre_normalise(bloc.get("batteries_ensuite"))}
    if nombre_normalise(bloc.get("nb_batteries")) != 1 or any(
            not v or v <= 0 for v in valeurs.values()):
        return None
    return dict(valeurs, n=int(valeurs["n"]), m=int(valeurs["m"]), base=base,
                nominal=nombre_normalise(bloc.get("capacite_nominale_kwh")),
                remise=bloc.get("remise_comprise") is True)


def gabarits_depart_une_batterie(lg, n, m, base, remise=False, nominal=None):
    """``(début, suite)`` de la phrase dans la langue ``lg`` (accords faits :
    1 panneau / N panneaux, « la seconde » / « les M autres »)."""
    t = TEXTES_DEPART_UNE_BATTERIE
    formes = t["panneaux"][lg]
    panneaux = formes[0] if n == 1 else formes[2] if lg == "ar" and n >= 11 else formes[1]
    suites = t["suite"][lg]
    rang = 0 if m == 1 else 1
    if lg == "ar" and m == 2:
        rang = 2
    elif lg == "ar" and m >= 11:
        rang = 3
    debut = texte_capacite(t["debut"][lg], nominal).replace("{panneaux}", panneaux) \
        .replace("{base}", t["base"][base][lg]) \
        .replace("{remise}", t["remise"][lg] if remise else "")
    return debut, suites[rang]


def depart_une_batterie_option_avec(data):
    """``{textes{fr,en,ar}, nb_panneaux, kwc, capacite_utile_kwh, prix_mad,
    base, batteries_ensuite}`` de la phrase « démarrer avec une seule
    batterie », ``None`` sans bloc servi (case décochée, refus) : la page
    client la lit, le PDF l'imprime (``blocs.phrase_depart_une_batterie``)."""
    v = valeurs_depart_une_batterie(data)
    if v is None:
        return None

    def court(valeur, lg, decimales):
        texte_ = _nombre_langue(valeur, lg, decimales)
        sep = "." if lg == "en" else ","
        return texte_.rstrip("0").rstrip(sep) if sep in texte_ else texte_

    textes = {}
    for lg in LANGUES:
        debut, suite = gabarits_depart_une_batterie(lg, v["n"], v["m"], v["base"], v["remise"],
                                                    v["nominal"])
        textes[lg] = debut.format(n=v["n"], kwc=court(v["kwc"], lg, 2),
                                  kwh=court(v["nominal"] or v["kwh"], lg, 2),
                                  prix=_nombre_langue(v["prix"], lg, 0 if float(v["prix"]).is_integer()
                                                      else 2)) \
            + suite.format(m=v["m"])
    return {"textes": textes, "nb_panneaux": v["n"], "kwc": v["kwc"],
            "capacite_utile_kwh": v["kwh"], "prix_mad": v["prix"], "base": v["base"].lower(),
            "batteries_ensuite": v["m"]}


def economie_ttc_option_avec(data):
    """AMOT115 — l'économie de l'année 1 TTC SERVIE de l'option « avec
    batterie » (``etude_ci.option_avec.economie_ci.economie_annee1``), jamais
    recalculée ; ``None`` quand le bloc ne la porte pas."""
    avec = _dict(_dict(_dict(_dict(data).get("etude")).get("etude_ci")).get("option_avec"))
    eco = _dict(_dict(avec.get("economie_ci")).get("economie_annee1"))
    ttc = nombre_normalise(eco.get("total_mad_ttc"))
    return ttc if ttc and ttc > 0 else None


def non_rentable_option_avec(avec):
    """D-CI-BATTERIE-NON-RENTABLE (fondateur 30/10/2026) — clés ADDITIVES
    de la valeur chiffrée quand l'étude (niveau 5) marque l'option « avec »
    ``batterie_rentable: false`` : ``{batterie_rentable, retour_marginal_ans,
    horizon_annees, textes_badge{fr,en,ar}, textes_non_rentable{fr,en,ar}}``
    (le retour du supplément, remplacement batterie inclus, tel que l'étude
    le sert) ; ``{}`` sinon (batterie rentable ou devis d'un niveau
    antérieur : rien ne change)."""
    from ..i18n_labels_ci import LIBELLES_CI
    avec = _dict(avec)
    motif = _dict(avec.get("motif_non_rentable"))
    n = nombre_normalise(motif.get("retour_marginal_ans"))
    h = nombre_normalise(motif.get("horizon_annees"))
    if avec.get("batterie_rentable") is not False or not n or not h:
        return {}
    # Niveau 13 — remplacement de la batterie NON compté dans ce retour : la
    # ligne ne le dit plus « inclus » (``motif.remplacement_inclus`` servi).
    ligne = LIBELLES_CI["ci_opt_non_rentable_ligne_sans" if motif.get("remplacement_inclus") is False
                        else "ci_opt_non_rentable_ligne"]
    return {"batterie_rentable": False, "retour_marginal_ans": n,
            "horizon_annees": int(h),
            "textes_badge": dict(LIBELLES_CI["ci_opt_non_rentable"]),
            "textes_non_rentable": {
                lg: gabarit.format(n=_nombre_langue(n, lg, 1), h=int(h))
                for lg, gabarit in ligne.items()}}


def part_soir_option_avec(data):
    """CPDF9 — la part (0-1) de la consommation du soir et de la nuit que
    l'option « avec batterie » couvre : restitution annuelle de la batterie
    (``option_avec.bilan.batterie.restitue_kwh_an``) ÷ consommation hors
    production solaire (``option_avec.batterie.besoin_nocturne_kwh``, jour
    moyen, × 365), plafonnée à 1 ; ``None`` quand l'une manque."""
    etude_ci = _dict(_dict(_dict(data).get("etude")).get("etude_ci"))
    avec = _dict(etude_ci.get("option_avec"))
    rest = nombre_normalise(_dict(_dict(avec.get("bilan")).get(
        "batterie")).get("restitue_kwh_an"))
    besoin = nombre_normalise(_dict(avec.get("batterie")).get(
        "besoin_nocturne_kwh"))
    if rest is not None and rest > 0 and besoin and besoin > 0:
        return min(1.0, rest / (besoin * JOURS_AN))
    # Critique Fable 28/10 — besoin nocturne non servi : aucun repli sur les
    # taux de couverture globaux (l'option avec ajoute aussi des panneaux de
    # jour) ; la phrase est dite sans sa seconde moitié.
    return None


def _textes_pointe_option_avec(data):
    """CPDF9 — « … la couvre. » seulement à ≥ 90 % ; sinon « … en couvre
    N %. » ; part non servie ⇒ la phrase sans sa seconde moitié."""
    if regles_avant_2710():  # niveau 3 : la phrase d'un devis envoyé
        return TEXTES_POINTE_SANS_OPTION_AVEC
    part = part_soir_option_avec(data)
    if part is None or round(part * 100) <= 0:
        return TEXTES_POINTE_SANS
    if part >= SEUIL_COUVRE_SOIR:
        return TEXTES_POINTE_SANS_OPTION_AVEC
    pct = round(part * 100)
    return {lg: gabarit.format(pct=pct)
            for lg, gabarit in TEXTES_POINTE_OPTION_AVEC_PART.items()}


def _mention_pointe(data):
    if not _batterie_servie(data):
        # L'offre réseau d'un devis À DEUX options (``option_batterie`` servi
        # par le builder) renvoie à l'option « avec » ; sinon la phrase seule.
        textes = (_textes_pointe_option_avec(data)
                  if isinstance(data.get("option_batterie"), dict)
                  and not data.get("avec_batterie_differee")
                  else TEXTES_POINTE_SANS)
        return _entree("pointe", textes, SOURCE_POINTE)
    # Batterie servie : SEULEMENT ce que le moteur chiffre (un texte qu'il
    # sert), sinon « non chiffrée » — jamais une promesse.
    chiffre = (_dict(data.get("option_batterie")).get("valeur_chiffree")
               or valeur_option_avec(data))
    if isinstance(chiffre, dict) and isinstance(chiffre.get("textes"), dict) \
            and chiffre["textes"].get("fr"):
        return _entree("pointe", chiffre["textes"], "moteur C&I",
                       chiffre.get("date"))
    return _entree("pointe", TEXTES_POINTE_AVEC_NON_CHIFFREE, SOURCE_POINTE)


def _mention_consommation_estimee(data):
    """ADEV110 — « estimation sur n mois relevés » quand l'étude a retenu un
    relevé partiel (``etude.etude_ci.hypotheses``) ; 24/11/2026 — « estimation
    à partir de la puissance maximale déclarée » quand elle vient de la
    puissance maximale appelée ; sinon ``None``."""
    etude_ci = _dict(_dict(data.get("etude")).get("etude_ci"))
    for h in etude_ci.get("hypotheses") or []:
        h = _dict(h)
        if h.get("cle") != "consommation" or h.get("statut") != "estimation":
            continue
        trouve = _RELEVE_PARTIEL.search(str(h.get("source") or ""))
        if trouve:
            n = int(trouve.group(1))
            return _entree("consommation_estimee", {
                k: v.format(n=n) for k, v in TEXTES_CONSOMMATION_ESTIMEE.items()}, h["source"])
        puissance = _PUISSANCE_MAX.search(str(h.get("source") or ""))
        if puissance:
            kva = puissance.group(1).strip()
            return _entree("consommation_estimee", {
                k: v.format(kva=kva) for k, v in TEXTES_CONSOMMATION_ESTIMEE_PUISSANCE.items()},
                "puissance maximale appelée déclarée (%s kVA)" % kva)
    return None


def mentions_ci(data, *, sous_reserve=False):
    """Les phrases client C&I d'un devis (liste ordonnée, forme du contrat).

    ``data`` : la charge utile de ``build_quote_data`` ; ``sous_reserve`` :
    ``statut_etude`` dit « estimation sous réserve de visite » (CIQ303).
    """
    data = data if isinstance(data, dict) else {}
    economie = _dict(data.get("economie_ci"))
    sortie = []
    tarif = _mention_tarif(_dict(economie.get("tarif")))
    if tarif is not None:
        sortie.append(tarif)
    tension = _tension(data)
    mt = tension in ("mt", "ht")
    if mt:
        revente = _dict(economie.get("revente"))
        # CIQ129 — la valeur de l'injection est celle du moteur C&I
        # (``economie_ci.revente``), jamais une clé d'étude écran v1.
        injection = nombre_normalise(revente.get("valeur_mad_an"))
        if revente.get("statut") == "calculee" or (injection or 0) > 0:
            sortie.append(_entree(
                "revente", TEXTES_82_21,
                f"{ANRE_TARIF_SOURCE} ; {PLAFOND_INJECTION_SOURCE}",
                DATE_ANRE))
    elif tension == "bt":
        sortie.append(_entree("revente_bt", TEXTES_BT,
                              "décision ANRE n° 04/26", DATE_ANRE))
    sortie.append(_entree("contribution_art13", TEXTES_ART13,
                          "loi 82-21, art. 13"))
    if mt or _puissance_souscrite_declaree(data):
        sortie.append(_entree("puissance_souscrite", TEXTES_PUISSANCE,
                              SOURCE_CONVENTION_2))
    sortie.append(_mention_pointe(data))
    estimee = _mention_consommation_estimee(data)
    if estimee is not None:
        sortie.append(estimee)
    if sous_reserve and not data.get("devis_final"):
        sortie.append(_entree("visite", TEXTES_VISITE, SOURCE_VISITE))
    return sortie


# ── CIQ344 — décarbonation : CBAM seulement quand il s'applique ─────────────
# Le règlement (UE) 2023/956 (art. 7.1, annexe II) ne compte les émissions
# INDIRECTES — celles de l'électricité consommée — que pour le ciment et les
# engrais ; pour le fer, l'acier, l'aluminium et l'hydrogène, seules les
# émissions DIRECTES comptent. La phrase CBAM n'est donc imprimée que si le
# client a DÉCLARÉ exporter vers l'UE (``export_ue_declare``, CIQ1) ET que
# son activité déclarée (``secteur_industriel``) est le ciment ou les
# engrais. Jamais « traçabilité », jamais un tonnage de CO₂ sans le facteur
# réseau sourcé RÉGLÉ par la société (AGRM27 ; AMOT100 : ``co2_evite``),
# aucun mécanisme de certificat promis (W5-24).

#: Référence réglementaire imprimée avec la phrase CBAM.
SOURCE_CBAM = "Règlement (UE) 2023/956 du 10 mai 2023, annexe II"
DATE_CBAM = "2023-05-10"
#: Activités (déclarées en texte libre, sans accents) visées par l'annexe II
#: pour les émissions de l'électricité : ciment et engrais.
SECTEURS_CBAM_ELECTRICITE = ("ciment", "clinker", "engrais", "ammoniac",
                             "uree", "acide nitrique", "fertilis")

TEXTES_CBAM = {
    "fr": ("Vous exportez du ciment ou des engrais vers l'Union européenne : "
           "pour ces produits, le mécanisme d'ajustement carbone aux "
           "frontières (CBAM) compte aussi les émissions de l'électricité "
           "consommée — " + SOURCE_CBAM + "."),
    "en": ("You export cement or fertilisers to the European Union: for "
           "these goods, the carbon border adjustment mechanism (CBAM) also "
           "counts the emissions of the electricity consumed — Regulation "
           "(EU) 2023/956 of 10 May 2023, Annex II."),
    "ar": ("تصدرون الإسمنت أو الأسمدة إلى الاتحاد الأوروبي: بالنسبة لهذه "
           "المنتجات، تحتسب آلية تعديل الكربون على الحدود (CBAM) أيضا "
           "انبعاثات الكهرباء المستهلكة — اللائحة (الاتحاد الأوروبي) "
           "2023/956 المؤرخة في 10 ماي 2023، الملحق الثاني."),
}
TEXTES_DECARBONATION = {
    "fr": ("Vos clients vous demandent de plus en plus le bilan carbone de "
           "votre électricité : une part produite par le soleil sur votre "
           "site est un élément de réponse."),
    "en": ("Your customers increasingly ask for the carbon footprint of your "
           "electricity: a share produced by the sun on your site is part of "
           "the answer."),
    "ar": ("يطلب منكم زبناؤكم بشكل متزايد البصمة الكربونية لكهربائكم: جزء "
           "منتج بالطاقة الشمسية في موقعكم عنصر من عناصر الجواب."),
}


def _sans_accents(texte):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", texte)
                   if unicodedata.category(c) != "Mn").lower()


def _declare_lead(data, colonne):
    """La valeur DÉCLARÉE d'une colonne du lead (CIQ405 :
    ``_entrees_ci_lead`` › ``entrees`` / ``informations``), ou None."""
    lead = _dict(data.get("_entrees_ci_lead"))
    for groupe in ("entrees", "informations"):
        for entree in lead.get(groupe) or []:
            if isinstance(entree, dict) and entree.get("colonne") == colonne:
                return entree.get("valeur")
    return None


def cle_mention_tva(data, base):
    """AMOT95 — la clé de la mention TVA de la page 1, lue sur le statut
    DÉCLARÉ : base ``ht`` (« oui ») ⇒ économies en HT ; base ``deux`` ⇒ HT
    et TTC, « inconnue » quand le client a répondu « ne sait pas » (entrée
    résolue de l'étude, sinon colonne du lead) ; autre base ⇒ None."""
    if base not in ("ht", "deux"):
        return None
    if base == "ht":
        return "ci_tva_declaree_ht"
    entree = _dict(_dict(_dict(_dict(data).get("etude")).get("etude_ci")).get(
        "entrees_resolues")).get("tva_recuperable")
    valeur = entree.get("valeur") if isinstance(entree, dict) else entree
    valeur = valeur or _declare_lead(_dict(data), "tva_recuperable")
    if str(valeur or "").strip().lower() in ("inconnu", "ne_sait_pas"):
        return "ci_tva_inconnue"
    return "ci_tva_non_declaree"


def co2_evite(data):
    """AMOT100 (D-ACI-19=a) — ``{t_an, kwh_an, facteur_g_kwh, source, date}``
    : kWh évités (autoconsommés + injectés valorisés, bilan du moteur C&I) ×
    facteur RÉGLÉ par la société (``data['facteur_co2_reseau']``), en tonnes
    au dixième ; None sans facteur réglé ou sans bilan (jamais un défaut)."""
    data = _dict(data)
    facteur = _dict(data.get("facteur_co2_reseau"))
    g_kwh = nombre_normalise(facteur.get("g_kwh"))
    bilan = _dict(_dict(_dict(data.get("etude")).get("etude_ci")).get("bilan"))
    auto = nombre_normalise(bilan.get("autoconso_kwh"))
    if not g_kwh or not str(facteur.get("source") or "").strip() or not auto:
        return None
    kwh = auto + (nombre_normalise(bilan.get("injecte_valorise_kwh")) or 0)
    return {"t_an": round(kwh * g_kwh / 1e6, 1), "kwh_an": round(kwh),
            "facteur_g_kwh": g_kwh, "source": str(facteur["source"]).strip(),
            "date": facteur.get("date")}


def decarbonation_ci(data):
    """``{cbam, textes{fr,en,ar}}`` (contrat ``proposal_data.json`` ›
    ``synthese_ci.decarbonation``) : la phrase CBAM sourcée SEULEMENT pour un
    exportateur UE déclaré de ciment ou d'engrais, sinon la phrase générique
    sur le bilan carbone demandé par les clients."""
    data = data if isinstance(data, dict) else {}
    export = str(_declare_lead(data, "export_ue_declare") or "").strip()
    secteur = _declare_lead(data, "secteur_industriel")
    cbam = (export.lower() == "oui" and isinstance(secteur, str)
            and any(mot in _sans_accents(secteur)
                    for mot in SECTEURS_CBAM_ELECTRICITE))
    return {"cbam": cbam,
            "textes": dict(TEXTES_CBAM if cbam else TEXTES_DECARBONATION)}
