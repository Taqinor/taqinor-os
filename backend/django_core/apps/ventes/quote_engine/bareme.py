"""CJ2a — Barème BIDIRECTIONNEL kWh ⇄ MAD, ÉTALONNÉ SUR FACTURES RÉELLES.

ORDRE FONDATEUR (CJ2) : « the consumption curve should be derived from client
consumption, back-calculating the kwh he consumed looking at his bill and
tranches » et « don't forget the rent of compteur and media tax in both
calculators kwh→mad and mad→kwh ».

SOURCE PRIMAIRE : TROIS FACTURES RÉELLES du fondateur (SRM Casablanca-Settat,
BT DOMESTIQUE, même compteur, zone Nouaceur). Elles ne sont pas un « à
confirmer » de plus : elles PROUVENT le modèle, ligne à ligne, au centime.

  FACTURE A — n° 643769639 du 08/05/2026, période 22/03→21/04/2026, 30 jours,
              359 kWh, TVA 20 %.
              énergie 359 × 1,15142 HT = 413,36 → 496,03 TTC
              location compteur 18,28 HT → 21,94 TTC
              entretien branchement 15,00 HT → 18,00 TTC
              TPPAN 47,33 HT → 56,80 TTC
              TOTAL 592,77 TTC · en espèces 594,25 (timbre 0,25 %)
  FACTURE B — 20/12/2025, période 20/10→20/11/2025, 31 jours, 572 kWh, TVA 18 %.
  FACTURE C — 20/01/2026, période 20/11→19/12/2025, 29 jours, 432 kWh, TVA 18 %.

Le modèle codé ici REPRODUIT LA FACTURE A À 0,01 MAD PRÈS, total et timbre
compris (test ``test_bareme_factures_reelles``).

CE QUE LES FACTURES TRANCHENT (des questions qui traînaient « à confirmer ») :

* Le barème est bien SÉLECTIF : 359 kWh sont facturés EN ENTIER au prix de la
  tranche 5, pas tranche par tranche. Prouvé.
* La TPPAN est bien PROGRESSIVE (0,10 / 0,15 / 0,20), avec des BORNES
  PRORATISÉES AUX JOURS de la période — plus une inférence : 100 × 0,10 +
  100 × 0,15 + 159 × 0,20 = 56,80, exactement la ligne de la facture A.
* La TPPAN EST ASSUJETTIE À LA TVA : le barème 1996 produit le montant TTC, et
  le HT imprimé n'en est que la décomposition (TTC ÷ 1,20 = 47,33). L'inconnue
  est levée.
* Il y a DEUX lignes fixes, pas une : location du compteur ET entretien du
  branchement. La seconde manquait à toutes nos estimations.
* Le timbre de 0,25 % est bien un FRAIS DE MODE DE PAIEMENT (espèces) et non
  une composante du kWh : exclu du calcul, comme prévu.

CE QUE LES FACTURES ONT CORRIGÉ (journal des divergences, plus bas) : la
tranche 5 2026 vaut 1,381704 TTC. Le repo avait extrapolé le passage de TVA
18 → 20 % « à HT constant » et affichait 1,405116 (valeur HISTORIQUE, plus
nulle part dans l'ERP depuis D5) ; la facture A montre que c'est le TTC qui est
resté constant (le HT a été ABAISSÉ de 1,17094 à 1,15142). Deux factures le
prouvent sur la tranche 5 (A en 2026, C en 2025 : même TTC 1,3817).

PAS DE TROISIÈME IMPLÉMENTATION DU BARÈME. Ce module réutilise la mécanique
progressif/sélectif de ``pricing._monthly_bill_from_kwh`` et son type
``TrancheTable``.

PROPAGATION DE LA CORRECTION T5 — DÉCISION FONDATEUR D5 (29/08/2026). La
tranche 5 a longtemps vécu en plusieurs exemplaires : ce module portait SEUL la
valeur prouvée (1,381704) pendant que ``pricing.ONEE_TRANCHES`` et
``parametres.DEFAULT_RESIDENTIAL_TIERS`` gardaient l'extrapolation (1,405116) —
un même document pouvait donc valoriser le kWh de deux façons selon le modèle
d'économies qui gagnait. Le fondateur a tranché : TOUT LE PÉRIMÈTRE ERP
S'ALIGNE SUR LA VALEUR DE CE MODULE. ``pricing.ONEE_TRANCHES``,
``DEFAULT_RESIDENTIAL_TIERS`` et le miroir JS ``solar.js`` portent désormais
1,381704 ; ``test_tariff_drift_lock`` a été recalé sur la valeur corrigée. La
valeur de RÉFÉRENCE ci-dessous (TRANCHES_2026) n'a PAS bougé — c'est le reste
du dépôt qui l'a rejointe.

Fonctions PURES : aucun I/O, aucun ORM, aucun Django (comme ``pricing.py``).
"""
from __future__ import annotations

import datetime as _dt

from .pricing import (
    TrancheTable,
    _monthly_bill_from_kwh,
    _resolve_tranches,
    _selective_rule,
    _split_tranches,
)
# D-ENF-ARRONDI-PDF (30/10/2026) — l'arrondi AFFICHÉ, moitié vers le haut (niveau 6).
from .montants import arrondi_affichage

# ════════════════════════════════════════════════════════════════════════════
# 1. MILLÉSIMES — un barème par année de TVA, chacun avec sa PROVENANCE
# ════════════════════════════════════════════════════════════════════════════
# La TVA sur l'électricité suit la trajectoire de la loi de finances 2024 :
# 14 % → 16 % (2024) → 18 % (2025) → 20 % (2026). Les factures montrent que
# les lignes N'ONT PAS TOUTES LE MÊME TAUX à une date donnée (facture B,
# décembre 2025 : énergie 18 %, location du compteur 15 %, entretien 20 %) —
# d'où un taux PAR LIGNE et non un taux global.
#
# Un millésime est nécessaire pour deux raisons concrètes : reproduire une
# facture 2025 que le client présente, et savoir de quelle année vient chaque
# prix qu'on affiche.

#: Millésime appliqué par défaut (l'année en vigueur). 2027 est une
#: RECONDUCTION de 2026 (décision fondateur du 02/12/2026) : voir
#: :data:`MILLESIMES_RECONDUITS` plus bas — mêmes tranches, même TVA, mêmes
#: lignes fixes, même TPPAN ; aucun chiffre ne bouge.
MILLESIME_COURANT = 2027

# ── PRIX TTC PAR TRANCHE, AVEC PROVENANCE LIGNE À LIGNE ─────────────────────
# `PROVENANCE_TRANCHES` documente, pour CHAQUE tranche de CHAQUE millésime,
# d'où sort le nombre. « facture » = prouvé par une facture réelle ci-dessus.
# « extrapolé » = déduit d'une hypothèse, donc discutable — et signalé.
#
# HYPOTHÈSE EN CONFLIT, NON TRANCHÉE ICI (il faut une facture) :
#   · mécanisme OBSERVÉ (tranche 5, deux factures) : au changement de TVA, le
#     prix TTC reste CONSTANT et le HT est ajusté à la baisse ;
#   · mécanisme SUPPOSÉ par le repo (pricing.py) : le HT reste constant et le
#     TTC monte mécaniquement.
# Les deux ne peuvent pas être vrais en même temps. Pour les tranches sans
# facture 2026, on GARDE la valeur actuelle du repo (aucun chiffre ne bouge
# sans preuve) et on note l'alternative (journal des divergences).

#: Barème 2025 — TTC. Les tranches 5 et 6 sont PROUVÉES par les factures C et B.
TRANCHES_2025 = TrancheTable(
    [
        (100, 0.901000),    # extrapolé (repo) — aucune facture T1 2025
        (150, 1.073200),    # extrapolé (repo) — aucune facture T2 2025
        (200, 1.073200),    # extrapolé (repo) — aucune facture T3 2025
        (300, 1.167600),    # extrapolé (repo) — aucune facture T4 2025
        (500, 1.381709),    # PROUVÉ facture C : 1,17094 HT × 1,18
        (None, 1.595808),   # PROUVÉ facture B : 1,35238 HT × 1,18
    ],
    selective_threshold=150,
    boundary_tolerance=10,
)

#: Barème 2026 — TTC. SEULE la tranche 5 est prouvée ; elle CORRIGE le repo.
TRANCHES_2026 = TrancheTable(
    [
        (100, 0.916272),    # extrapolé (repo, HT constant) — non prouvé 2026
        (150, 1.091388),    # extrapolé (repo, HT constant) — non prouvé 2026
        (200, 1.091388),    # extrapolé (repo, HT constant) — non prouvé 2026
        (300, 1.187388),    # extrapolé (repo, HT constant) — non prouvé 2026
        (500, 1.381704),    # PROUVÉ facture A : 1,15142 HT × 1,20. Valeur de
                            # RÉFÉRENCE : depuis D5 (29/08/2026) tout l'ERP
                            # l'a rejointe (elle-même n'a jamais bougé).
        (None, 1.622856),   # CONFLIT — voir le journal des divergences
    ],
    selective_threshold=150,
    boundary_tolerance=10,
)

# JOURNAL DES DIVERGENCES avec ``pricing.ONEE_TRANCHES`` (AMOT47 : l'ancien
# tuple ``DIVERGENCES_PRICING`` n'avait AUCUN lecteur hors de ses tests — il se
# disait « rendu dans le bloc d'étude », ce qui était faux ; il devient ce
# commentaire daté, sans perte d'information) :
#   · T5 (311-510 kWh), millésime 2026 — 1,381704 côté moteur ET pricing :
#     PROPAGÉ (décision fondateur D5, 29/08/2026). Preuve : facture SRM
#     n° 643769639 du 08/05/2026 (359 kWh × 1,15142 HT = 413,36 HT / 496,03
#     TTC), corroborée par la facture du 20/01/2026 (TTC constant au passage
#     TVA 18 → 20 %).
#   · T6 (> 510 kWh), millésime 2026 — 1,622856 : CONFLIT NON TRANCHÉ. Aucune
#     facture T6 2026 ; le mécanisme prouvé sur T5 donnerait 1,5958. On garde
#     la valeur du repo — À TRANCHER sur la prochaine facture T6 2026.

#: Taux de TVA PAR LIGNE et par millésime — relevés sur les factures.
#: La TPPAN n'y figure pas : son barème produit directement un montant TTC
#: (prouvé facture A), le taux ne sert donc qu'à re-afficher son HT.
TVA_PAR_MILLESIME = {
    2026: {'energie': 0.20, 'location': 0.20, 'entretien': 0.20, 'tppan': 0.20},
    # Facture B (décembre 2025) : trois taux DIFFÉRENTS sur la même facture.
    2025: {'energie': 0.18, 'location': 0.15, 'entretien': 0.20, 'tppan': 0.18},
}

MILLESIMES = {
    2026: TRANCHES_2026,
    2025: TRANCHES_2025,
}

# ── MILLÉSIME 2027 : RECONDUCTION DE 2026 (fondateur, 02/12/2026) ───────────
# DÉCISION FONDATEUR 02/12/2026 (question interactive, garde AMOT74 rouge
# depuis le 01/12/2026) : « reconduire 2026 en 2027 » — si aucun nouveau tarif
# BT résidentiel n'est publié, l'année 2027 prend les MÊMES tranches et la
# MÊME TVA de 20 %, à confirmer sur la première facture SRM de 2027 ; aucun
# chiffre de devis ne bouge.
#
# VÉRIFICATION DES SOURCES (orchestrateur, 02/12/2026) : aucune décision
# publiée ne modifie le tarif BT résidentiel ni ses tranches pour 2027.
# L'ANRE prépare une réforme tarifaire GLOBALE annoncée pour une entrée en
# vigueur à partir du 1er mars 2027 :
#   · Le Matin, « Électricité : une refonte en profondeur des tarifs à
#     l'horizon 2027 » —
#     https://lematin.ma/economie/electricite-une-refonte-en-profondeur-des-tarifs-a-lhorizon-2027/319858
#   · Medias24, 22/12/2025 —
#     https://medias24.com/2025/12/22/reforme-de-la-tarification-de-lelectricite-de-lanre-vers-une-hausse-des-tarifs-en-2027-1601033/
# La trajectoire de TVA sur l'électricité (14 → 16 → 18 → 20 %) s'est achevée
# en 2026 (en-tête de cette section) : 20 % reconduit.
#
# RECONDUIT, À CONFIRMER SUR LA PREMIÈRE FACTURE SRM DE 2027. Les réserves de
# 2026 voyagent TELLES QUELLES avec la reconduction, rien n'est tranché par
# elle : T1-T4 extrapolées (HT constant, non prouvées), T5 PROUVÉE (facture A),
# T6 = 1,622856 en CONFLIT NON TRANCHÉ (le mécanisme prouvé sur T5 donnerait
# 1,5958 — journal des divergences ci-dessus), seuil TPPAN à 50 kWh/mois
# (décision du 30/08/2026), lignes fixes sourcées sur trois factures.
#
# MÊME OBJET, PAS UNE COPIE : ``MILLESIMES[2027]`` EST ``TRANCHES_2026`` — une
# correction de 2026 s'applique d'office à sa reconduction, jamais deux grilles
# qui divergent en silence. Les lignes fixes (CHARGE_*) et la TPPAN ne
# dépendent d'aucun millésime : elles sont reconduites par construction.
MILLESIMES[2027] = TRANCHES_2026
TVA_PAR_MILLESIME[2027] = dict(TVA_PAR_MILLESIME[2026])

#: Fin de validité de la reconduction 2027. La réforme ANRE est annoncée pour
#: le 1er mars 2027 : le tarif reconduit ne court donc PAS toute l'année en
#: silence. La garde ``scripts/check_echeances_reglementaires.py`` (AMOT74)
#: passe au rouge 30 jours avant cette date — re-sourcer le tarif BT
#: résidentiel (nouvelle grille publiée, ou nouvelle décision du fondateur)
#: AVANT la réforme annoncée.
MILLESIME_2027_RECONDUIT_VALABLE_JUSQUAU = _dt.date(2027, 2, 28)

#: Millésimes RECONDUITS : ``{année: {depuis, valable_jusquau, a_confirmer}}``.
#: Une année reconduite porte la grille et la TVA de son année d'origine ; un
#: lecteur qui affiche l'année d'un TAUX (``tarif_ci.tva_energie``) la nomme
#: sous son année d'origine, comme avant la reconduction — aucun texte ne
#: change. On retire l'entrée le jour où la grille 2027 est publiée.
MILLESIMES_RECONDUITS = {
    2027: {
        'depuis': 2026,
        'valable_jusquau': MILLESIME_2027_RECONDUIT_VALABLE_JUSQUAU,
        'a_confirmer': 'première facture SRM de 2027',
    },
}

# ── CHARGES FIXES MENSUELLES (HT) — relevées sur les trois factures ─────────
# Identiques sur les trois relevés (même compteur, même zone). Ce sont des
# DÉFAUTS SOURCÉS, pas des constantes universelles : une autre zone / un autre
# calibre de compteur peut différer, d'où le réglage société
# ``parametres.TariffSettings.redevance_compteur_mad_mois`` qui les remplace
# en bloc quand il est renseigné.
CHARGE_LOCATION_COMPTEUR_HT = 18.28    # « LOCATION DU COMPTEUR », 3 factures
CHARGE_ENTRETIEN_BRANCHEMENT_HT = 15.00  # « ENTRETIEN DU BRANCHEMENT », idem

CHARGES_FIXES_SOURCE = (
    'factures SRM Casablanca-Settat du fondateur (08/05/2026, 20/12/2025, '
    '20/01/2026) — location du compteur 18,28 HT + entretien du branchement '
    '15,00 HT ; montants identiques sur les trois relevés'
)

# ── TIMBRE ESPÈCES — DÉLIBÉRÉMENT HORS CALCUL ──────────────────────────────
# Facture A : 592,77 en virement/prélèvement, 594,25 en espèces — soit
# exactement +0,25 %. C'est un FRAIS DE MODE DE PAIEMENT, pas une composante
# du prix du kWh : l'inclure ferait dépendre l'économie solaire de la façon
# dont le client règle sa facture. Jamais appliqué par :func:`facture_mad` ;
# le taux (0,25 %) ne vit que dans le test qui reproduit la facture A
# (ENF15/AMOT75 : aucune constante publique sans lecteur de production).


# ════════════════════════════════════════════════════════════════════════════
# 2. TPPAN — taxe pour la promotion du paysage audiovisuel national
# ════════════════════════════════════════════════════════════════════════════
# Barème : article 16 du dahir n° 1-96-77 du 29/06/1996 (loi de finances
# n° 8-96), BO n° 4391 bis — texte relayé par la HACA. Plafond 100 MAD/mois
# corroboré par la page officielle Lydec.
#
# VÉRIFIÉ SUR FACTURE (A, 30 jours, 359 kWh) :
#     100 × 0,10 + 100 × 0,15 + 159 × 0,20 = 56,80 → ligne TPPAN = 56,80 TTC.
# Empilement PROGRESSIF et montant TTC : les deux étaient « inférés », ils sont
# maintenant PROUVÉS.
#
# BORNES PRORATISÉES AUX JOURS de la période de relevé (100 × j/30 et
# 200 × j/30) — c'est ce qui approche le mieux les périodes non standard :
#     facture B (31 j, 572 kWh) : calculé 98,90 · facturé 98,86 (écart 0,04)
#     facture C (29 j, 432 kWh) : calculé 71,90 · facturé 71,85 (écart 0,05)
# Sans proratisation l'écart serait de 0,45 à 0,54 — dix fois pire. Le résidu
# de ~0,05 MAD (0,05 %) est une convention d'arrondi du système de facturation
# que deux relevés ne suffisent pas à reconstituer ; il est MESURÉ, pas ignoré,
# et épinglé par les tests avec cette tolérance explicite.
#
# NOTE DE MODÉLISATION : nos mois sont CALENDAIRES (28/30/31 jours) alors que
# les relevés sont à cheval (22/03→21/04). C'est une approximation assumée :
# sur une année entière les jours se compensent exactement (365 = Σ des mois).
TPPAN_TRANCHES = (
    (100, 0.10),    # 0–100 kWh (proratisés) — art. 16, dahir 1-96-77
    (200, 0.15),    # 101–200 kWh (proratisés) — idem
    (None, 0.20),   # au-delà — idem
)

#: Jours de référence des bornes du barème TPPAN (un mois « plein »).
TPPAN_JOURS_REFERENCE = 30.0

#: Plafond mensuel de la TPPAN (MAD TTC) — art. 16 + page officielle Lydec.
#: NON proratisé faute d'observation : aucune des trois factures ne l'atteint
#: (la plus haute, 98,86 à 572 kWh, en approche sans le toucher).
TPPAN_PLAFOND_MAD_MOIS = 100.0

#: Seuil d'exonération (kWh/mois). DEUX sources officielles se contredisent :
#: le texte de 1996 dit ≤ 50 kWh, la page actuelle de Lydec dit ≤ 200 kWh
#: (relèvement rapporté « depuis 2012 », texte modificatif JAMAIS localisé).
#: Les trois factures du fondateur sont TOUTES au-dessus de 200 kWh : elles ne
#: départagent pas. Le seuil reste un PARAMÈTRE, jamais un chiffre en dur.
#:
#: QJR141 (audit QJR79, 30/08/2026) — 200 → 50, LE SEUIL PROUVÉ ET PRUDENT.
#: Le choix n'était pas neutre : il est ASYMÉTRIQUE. La facture AVANT solaire
#: est presque toujours > 200 kWh (le seuil n'y change rien), tandis que la
#: facture APRÈS solaire retombe souvent ENTRE 50 et 200 — exactement la plage
#: où le seuil décide. Retenir 200 mettait donc la TPPAN à zéro sur la seule
#: facture des deux où elle pesait, et GONFLAIT l'économie vendue (ordre de
#: grandeur dérivé à la main : +199 à +298 MAD/an). Trois raisons de trancher
#: à 50 :
#:   1. C'est le seuil du TEXTE LÉGAL (art. 16, dahir 1-96-77) — le MÊME texte
#:      dont ce module tire déjà les tranches et le plafond, et dont le calcul
#:      est vérifié AU CENTIME sur la facture SRM du 08/05/2026. Le relèvement
#:      à 200 n'est rapporté que par une page de régie dont le texte
#:      modificatif n'a jamais pu être produit : il n'est pas PROUVÉ.
#:   2. À 200 kWh, ce seuil crée une marche de 25,00 MAD (0 juste en dessous,
#:      100 × 0,10 + 100 × 0,15 juste au-dessus) — invraisemblable pour une taxe
#:      conçue en tranches progressives. À 50 kWh la marche vaut 5,00 MAD
#:      (50 × 0,10), cohérente avec la première tranche. (L'ancienne note de ce
#:      bloc écrivait « 35 MAD » : le chiffre ne se dérivait pas de
#:      :data:`TPPAN_TRANCHES` — il est recalculé ici, et épinglé par un test.)
#:   3. Entre deux lectures non départagées, la maison retient TOUJOURS celle
#:      qui MINORE l'économie annoncée, jamais celle qui la majore.
#: Une seule facture de petit consommateur (< 200 kWh/mois) trancherait pour
#: de bon — à demander. En attendant, la réserve VOYAGE avec le chiffre
#: (:data:`TPPAN_SOURCE`, propagé jusqu'au bloc de consommation estimée).
#: DÉCISION FONDATEUR 30/08/2026 (menu de décisions, Q3) : GARDER 50 —
#: confirmé tel quel, jusqu'au jour où une vraie facture < 200 kWh/mois
#: tranche définitivement. La question est CLOSE ; ne pas la re-poser.
TPPAN_EXONERATION_KWH_MOIS = 50.0

TPPAN_SOURCE = (
    'art. 16 dahir 1-96-77 (BO 4391 bis, relayé HACA) ; barème progressif, '
    'bornes proratisées aux jours et montant TTC VÉRIFIÉS sur la facture SRM '
    'du 08/05/2026 (56,80 MAD à 359 kWh sur 30 jours) ; seuil d\'exonération '
    'retenu à 50 kWh/mois (celui du texte de 1996) — une page de régie annonce '
    '200 kWh sans texte modificatif localisable, et aucune facture disponible '
    'ne départage : on retient la lecture prouvée, qui est aussi celle qui '
    'MINORE l\'économie annoncée'
)


def _num(valeur, defaut=0.0):
    """Flottant tolérant (illisible/``None`` → ``defaut``) — jamais d'exception."""
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return float(defaut)


def _num_strict(valeur, quoi):
    """QJR142 — flottant qui REFUSE l'illisible, au lieu de rendre 0,0.

    ``_num`` est le bon outil pour une grandeur dont 0 est un repli SENSÉ. Sur
    une grandeur MONÉTAIRE de contrôle (un plafond, une charge fixe), 0 n'est
    pas un repli : c'est une valeur qui change le résultat dans le sens du
    client — un plafond illisible ANNULE la taxe, une charge fixe illisible
    fabrique de la consommation. On lève plutôt que de publier ce nombre
    plausible.
    """
    try:
        return float(valeur)
    except (TypeError, ValueError):
        raise ValueError(
            '%s illisible (%r) : une grandeur monétaire ne retombe pas sur 0'
            % (quoi, valeur))


def _millesime_valide(millesime):
    """QJR142 — le millésime DEMANDÉ existe, ou on refuse de facturer.

    ``MILLESIMES.get(millesime) or ONEE_TRANCHES`` faisait tomber un millésime
    inconnu sur la grille 2026 — tranches ET taux de TVA — pendant que la
    sortie réémettait le millésime DEMANDÉ : la seule raison d'être du
    paramètre (« reproduire une facture 2025 que le client présente ») était
    mise en échec, en silence. Le ``or`` avalait en outre une table VIDE.
    """
    table = MILLESIMES.get(millesime)
    if not table:
        raise ValueError(
            'millésime %r inconnu du barème : aucune grille ne le décrit '
            '(millésimes disponibles : %s) — on refuse de le facturer avec '
            'la grille d\'une autre année'
            % (millesime, ', '.join(str(m) for m in sorted(MILLESIMES))))
    if millesime not in TVA_PAR_MILLESIME:
        raise ValueError(
            'millésime %r sans taux de TVA relevé : on refuse de le facturer '
            'avec les taux d\'une autre année' % (millesime,))
    return table


def tppan_mad(kwh_mensuel, *, jours=TPPAN_JOURS_REFERENCE,
              exoneration_kwh=TPPAN_EXONERATION_KWH_MOIS,
              plafond_mad=TPPAN_PLAFOND_MAD_MOIS):
    """TPPAN TTC due sur une période de ``jours`` jours consommant ``kwh_mensuel``.

    Empilement PROGRESSIF de :data:`TPPAN_TRANCHES` sur la TOTALITÉ de la
    consommation, bornes proratisées aux jours, plafonné. Le résultat est un
    montant TTC (le barème 1996 produit directement le TTC — prouvé facture A).

    Monotone non décroissante en ``kwh_mensuel`` : propriété exigée par
    l'inversion, qui procède par dichotomie sur la facture TOTALE.
    """
    kwh = _num(kwh_mensuel)
    if kwh <= 0:
        return 0.0
    if exoneration_kwh is not None and kwh <= _num(exoneration_kwh):
        return 0.0

    ratio = _num(jours, TPPAN_JOURS_REFERENCE) / TPPAN_JOURS_REFERENCE
    if ratio <= 0:
        ratio = 1.0

    total = 0.0
    restant = kwh
    borne_basse = 0.0
    for plafond, prix in TPPAN_TRANCHES:
        if plafond is None:
            total += restant * prix
            break
        borne_haute = plafond * ratio
        tranche = min(restant, max(0.0, borne_haute - borne_basse))
        total += tranche * prix
        restant -= tranche
        borne_basse = borne_haute
        if restant <= 0:
            break
    if plafond_mad is not None:
        # QJR142 (f) — UN PLAFOND ILLISIBLE ANNULAIT LA TAXE. ``_num`` rendant
        # 0,0 sur une valeur illisible, ``min(total, 0.0)`` mettait la TPPAN à
        # zéro : un défaut de 0 sur un PLAFOND inverse le sens de la garde. On
        # lève plutôt que de publier une facture amputée.
        borne = _num_strict(plafond_mad, 'plafond TPPAN')
        if borne < 0:
            raise ValueError(
                'plafond TPPAN négatif (%r) : un plafond ne borne pas vers le '
                'bas' % (plafond_mad,))
        total = min(total, borne)
    return total


# ════════════════════════════════════════════════════════════════════════════
# 3. FACTURE : kWh → MAD
# ════════════════════════════════════════════════════════════════════════════

def charges_fixes_ttc(millesime=MILLESIME_COURANT):
    """Total TTC des DEUX lignes fixes (location compteur + entretien).

    Chaque ligne porte SON taux de TVA : en décembre 2025 la location était à
    15 % et l'entretien à 20 % SUR LA MÊME FACTURE — un taux global unique
    donnerait un montant faux.

    2026 : 18,28 × 1,20 + 15,00 × 1,20 = 39,94 MAD/mois.

    QJR142 (a) — un millésime inconnu ne retombe PLUS sur les taux 2026 :
    ``_millesime_valide`` lève. Facturer 2024 avec la TVA de 2026 tout en
    annonçant « 2024 » n'est pas une approximation, c'est un faux.
    """
    _millesime_valide(millesime)
    taux = TVA_PAR_MILLESIME[millesime]
    return (CHARGE_LOCATION_COMPTEUR_HT * (1.0 + taux['location'])
            + CHARGE_ENTRETIEN_BRANCHEMENT_HT * (1.0 + taux['entretien']))


def _tranches_effectives(tranches=None, millesime=MILLESIME_COURANT):
    """Table de tranches à employer — surcharge société, sinon millésime.

    Ne construit AUCUNE nouvelle grille : soit la surcharge société déjà
    résolue par l'appelant, soit le barème du millésime DEMANDÉ.

    QJR142 (a) — plus de repli muet. ``MILLESIMES.get(millesime) or
    ONEE_TRANCHES`` faisait facturer un millésime inconnu avec la grille 2026
    pendant que la sortie réémettait le millésime demandé ; le ``or`` avalait
    en prime une table VIDE. On lève désormais (voir
    :func:`_millesime_valide`).
    """
    if tranches is not None:
        table, _ = _resolve_tranches(None, tranches)
        if table is not None:
            return table
    return _millesime_valide(millesime)


def facture_mad(kwh_mensuel, *, jours=TPPAN_JOURS_REFERENCE,
                millesime=MILLESIME_COURANT, tranches=None,
                charges_fixes_mad=None, tppan=True,
                exoneration_kwh=TPPAN_EXONERATION_KWH_MOIS):
    """kWh/mois → facture mensuelle TTC DÉTAILLÉE (MAD), comme la vraie facture.

    Composantes rendues SÉPARÉMENT (jamais un total opaque), dans l'ordre où
    elles apparaissent sur la facture SRM ::

        {energie_mad, location_entretien_mad, tppan_mad, total_mad,
         charges_fixes_source, millesime, tppan_source}

    · ``energie_mad`` — mécanique progressif(≤150)/sélectif(>150, tolérance
      10 kWh) de ``pricing._monthly_bill_from_kwh``, appliquée au barème du
      millésime (prix déjà TTC, aucune TVA ajoutée).
    · ``location_entretien_mad`` — les DEUX lignes fixes (:func:`charges_fixes_ttc`),
      ou la valeur société quand ``charges_fixes_mad`` est fourni.
    · ``tppan_mad`` — :func:`tppan_mad`, bornes proratisées à ``jours``.

    Fonction pure. ``kwh_mensuel`` ≤ 0 ⇒ énergie et TPPAN nulles, mais les
    charges fixes RESTENT dues (c'est la réalité d'un abonnement).
    """
    kwh = _num(kwh_mensuel)
    table = _tranches_effectives(tranches, millesime)

    energie = _monthly_bill_from_kwh(kwh, table) if kwh > 0 else 0.0
    taxe = tppan_mad(kwh, jours=jours,
                     exoneration_kwh=exoneration_kwh) if tppan else 0.0

    if charges_fixes_mad is None:
        fixes = charges_fixes_ttc(millesime)
        source_fixes = CHARGES_FIXES_SOURCE
    else:
        # QJR142 (d) — UNE CHARGE FIXE ILLISIBLE FABRIQUAIT DE LA
        # CONSOMMATION. ``max(0.0, _num(...))`` rendait 0,0 sur une valeur
        # illisible OU négative, et la source annonçait quand même « réglage
        # société » : à l'inversion, les ~39,94 MAD de lignes fixes étaient
        # alors attribués à l'ÉNERGIE, soit ~29 kWh/mois fantômes. On lève.
        # Un ZÉRO EXPLICITE reste légitime (une société peut n'avoir aucune
        # ligne fixe) mais il le DIT, au lieu de se confondre avec l'illisible.
        fixes = _num_strict(charges_fixes_mad, 'charges fixes (réglage société)')
        if fixes < 0:
            raise ValueError(
                'charges fixes négatives (%r) : une ligne de facture ne se '
                'soustrait pas' % (charges_fixes_mad,))
        source_fixes = ('réglage société' if fixes > 0 else
                        'réglage société : aucune charge fixe déclarée '
                        '(0,00 MAD/mois)')

    return {
        'energie_mad': energie,
        'location_entretien_mad': fixes,
        'tppan_mad': taxe,
        'total_mad': energie + fixes + taxe,
        'charges_fixes_source': source_fixes,
        'millesime': millesime,
        'tppan_source': TPPAN_SOURCE if tppan else '',
    }


# ════════════════════════════════════════════════════════════════════════════
# 4. INVERSION : MAD → kWh
# ════════════════════════════════════════════════════════════════════════════

#: QJR142 — borne haute de la dichotomie (kWh/mois). Au-delà, le montant
#: présenté ne décrit aucune consommation de ce barème : l'inversion le DIT
#: (``kwh_mensuel = None``) au lieu de rendre la borne elle-même.
_PLAFOND_DICHOTOMIE_KWH = 1e6


def kwh_depuis_facture_mad(total_mad, *, jours=TPPAN_JOURS_REFERENCE,
                           millesime=MILLESIME_COURANT, tranches=None,
                           charges_fixes_mad=None, tppan=True,
                           exoneration_kwh=TPPAN_EXONERATION_KWH_MOIS):
    """MAD/mois → kWh/mois : l'INVERSE EXACT de :func:`facture_mad`.

    MÉTHODE. La facture totale ``f(kWh) = énergie + fixes + TPPAN`` est
    monotone non décroissante (chaque composante l'est). On l'inverse par
    DICHOTOMIE sur ``f`` ELLE-MÊME — c'est le seul inverse correct d'une
    fonction DISCONTINUE, et il absorbe naturellement le fait que la TPPAN
    dépend elle aussi du kWh cherché : là où une soustraction préalable
    exigerait une itération de point fixe (« retirer la TPPAN, inverser,
    recalculer la TPPAN, recommencer »), la dichotomie résout le point fixe
    d'un seul coup, sans critère de convergence à régler ni biais résiduel.

    LES « TROUS » DU BARÈME SÉLECTIF. Au-delà de 150 kWh la facture SAUTE aux
    bornes de tranche : aucune consommation ne produit un montant tombé dans le
    saut. La dichotomie converge vers ``inf{ k : f(k) ≥ montant }``, donc un tel
    montant est résolu à la BORNE BASSE — le côté PRUDENT (moins de kWh ⇒
    système plus petit ⇒ économies annoncées plus petites, jamais l'inverse).
    Même règle que ``pricing._kwh_from_bill_bisect`` et que son miroir JS.

    Retourne ``{kwh_mensuel, energie_mad, location_entretien_mad, tppan_mad,
    charges_fixes_source, tppan_source}``. ``total_mad`` ≤ 0 ⇒ 0 kWh (jamais un
    chiffre fabriqué). Un montant qui ne couvre même pas les charges fixes rend
    0 kWh : aucune consommation ne peut produire une facture aussi basse.

    QJR142 (e) — ``kwh_mensuel`` vaut ``None`` quand le montant sort de la
    plage inversable (au-delà de :data:`_PLAFOND_DICHOTOMIE_KWH`) : la
    recherche rendait jusqu'ici ≈ 1 024 000 kWh/mois sans aucun drapeau.

    QJR141 — ``tppan_source`` est RENDU ici. Il l'était par :func:`facture_mad`
    et cette fonction le JETAIT, alors que c'est la seule chaîne qui porte la
    réserve sur le seuil d'exonération (deux sources officielles, une seule
    prouvée) : l'honnêteté du chiffre n'atteignait ni écran ni PDF.
    """
    montant = _num(total_mad)

    def _detail(kwh):
        return facture_mad(
            kwh, jours=jours, millesime=millesime, tranches=tranches,
            charges_fixes_mad=charges_fixes_mad, tppan=tppan,
            exoneration_kwh=exoneration_kwh)

    def _sortie(kwh, detail):
        return {
            'kwh_mensuel': kwh,
            'energie_mad': detail['energie_mad'],
            'location_entretien_mad': detail['location_entretien_mad'],
            'tppan_mad': detail['tppan_mad'],
            'charges_fixes_source': detail['charges_fixes_source'],
            'tppan_source': detail['tppan_source'],
        }

    if montant <= 0:
        return _sortie(0.0, _detail(0.0))

    plancher = _detail(0.0)
    if montant <= plancher['total_mad']:
        return _sortie(0.0, plancher)

    bas = 0.0
    haut = 1000.0
    while _detail(haut)['total_mad'] < montant and haut < _PLAFOND_DICHOTOMIE_KWH:
        haut *= 2
    # QJR142 (e) — LA DICHOTOMIE N'ABANDONNE PLUS EN SILENCE. Quand la borne
    # haute est atteinte sans que la facture rattrape le montant, la recherche
    # rendait ≈ 1 024 000 kWh/mois SANS AUCUN DRAPEAU — un nombre parfaitement
    # formé et parfaitement faux. On rend ``kwh_mensuel = None`` : « ce montant
    # ne correspond à aucune consommation de ce barème », que l'appelant peut
    # omettre plutôt que publier.
    if _detail(haut)['total_mad'] < montant:
        return _sortie(None, _detail(haut))
    for _ in range(60):
        milieu = (bas + haut) / 2
        if _detail(milieu)['total_mad'] < montant:
            bas = milieu
        else:
            haut = milieu
    kwh = round((bas + haut) / 2, 1)
    sortie = _sortie(kwh, _detail(kwh))
    saut = _montant_dans_un_saut(
        montant, kwh, sortie_total=_detail(kwh)['total_mad'],
        sous_mad=_detail(bas)['total_mad'], au_dessus_mad=_detail(haut)['total_mad'])
    if saut is not None:
        sortie['montant_dans_un_saut'] = saut
    return sortie


#: R2-07 — écart (MAD) entre les deux côtés de la dichotomie convergée au-delà
#: duquel la facture a SAUTÉ. Hors saut, après 60 itérations, les deux côtés
#: diffèrent de ~1e-12 MAD (pente ≤ ~2 MAD/kWh) ; le centime est la plus petite
#: unité d'une facture : rien de plus petit n'est un saut.
_SAUT_MIN_MAD = 0.01


def _montant_dans_un_saut(montant, kwh, *, sortie_total, sous_mad, au_dessus_mad):
    """R2-07 — le montant déclaré tombe-t-il dans un SAUT du barème ?

    La dichotomie résout un tel montant à la BORNE BASSE (le côté prudent,
    voir :func:`kwh_depuis_facture_mad`) : le calcul retient alors une facture
    PLUS BASSE que celle déclarée, puisque aucune consommation ne produit le
    montant déclaré. Règle du fondateur du 17/11/2026 : tout ce que le calcul
    transforme est DIT. On rend donc ``{montant_declare_mad,
    montant_retenu_mad, montant_au_dessus_du_saut_mad, kwh_mensuel}``, ou
    ``None`` hors saut (la sortie de l'inversion garde alors sa forme d'avant).
    Aucun chiffre ne change : on ne fait que nommer ceux déjà calculés.

    Le saut se lit sur les DEUX côtés de la dichotomie convergée (``sous_mad``,
    ``au_dessus_mad``), jamais sur la facture du kWh ARRONDI (``sortie_total``) :
    l'arrondi au dixième de kWh écarte à lui seul de quelques centimes.
    """
    if (au_dessus_mad - sous_mad <= _SAUT_MIN_MAD
            or montant - sortie_total <= _SAUT_MIN_MAD):
        return None
    return {
        'montant_declare_mad': arrondi_affichage(montant, 2),
        'montant_retenu_mad': arrondi_affichage(sortie_total, 2),
        'montant_au_dessus_du_saut_mad': arrondi_affichage(au_dessus_mad, 2),
        'kwh_mensuel': kwh,
    }


# ════════════════════════════════════════════════════════════════════════════
# 5. ÉCONOMIE — le modèle « deux factures », au MOIS
# ════════════════════════════════════════════════════════════════════════════

def economie_deux_factures_mad(kwh_avant, kwh_apres, *,
                               jours=TPPAN_JOURS_REFERENCE,
                               millesime=MILLESIME_COURANT, tranches=None,
                               charges_fixes_mad=None, tppan=True,
                               exoneration_kwh=TPPAN_EXONERATION_KWH_MOIS):
    """Économie MENSUELLE (MAD) = facture(avant) − facture(après).

    LE modèle « deux factures » du fondateur (18/08), appliqué au MOIS —
    l'unité des marches du barème : sur la grille SÉLECTIVE, redescendre sous
    une marche re-tarife TOUT le mois restant, ce qui vaut bien plus que les
    seuls kWh effacés. Jamais « kWh évités × prix moyen ».

    CE QUI S'ANNULE, CE QUI NE S'ANNULE PAS — et c'est ce qui rend le calcul
    honnête :
      · location du compteur + entretien du branchement : charges FIXES,
        identiques des deux côtés, donc STRICTEMENT SANS EFFET sur l'économie.
        Le client garde son abonnement même avec du solaire — le lui compter
        comme une économie serait un mensonge. Elles ne comptent QUE pour le
        back-calcul kWh↔MAD, qu'elles rendent plus juste.
      · TPPAN : elle SUIT le kWh, donc elle baisse avec la consommation et
        contribue RÉELLEMENT à l'économie.

    Résultat borné à ≥ 0 (le barème est monotone ; un négatif ne pourrait venir
    que d'un arrondi).
    """
    commun = {
        'jours': jours, 'millesime': millesime, 'tranches': tranches,
        'charges_fixes_mad': charges_fixes_mad, 'tppan': tppan,
        'exoneration_kwh': exoneration_kwh,
    }
    avant = facture_mad(kwh_avant, **commun)
    apres = facture_mad(kwh_apres, **commun)
    return {
        'facture_avant_mad': avant['total_mad'],
        'facture_apres_mad': apres['total_mad'],
        'economie_mad': max(0.0, avant['total_mad'] - apres['total_mad']),
    }


# ════════════════════════════════════════════════════════════════════════════
# 6. LA MARCHE — dans quelle tranche retombe le résiduel, et laquelle viser
# ════════════════════════════════════════════════════════════════════════════
# DIM2 (fondateur 24/08/2026). Sur la grille SÉLECTIVE, l'économie ne vient pas
# seulement des kWh effacés : elle vient de la MARCHE franchie — à 501 kWh tout
# le mois est facturé 1,6229, à 500 il l'est 1,3817. Le tableau de
# dimensionnement doit donc RENDRE VISIBLE où retombe la consommation résiduelle
# du client, et quelle marche il y a juste en dessous. Ces deux fonctions ne
# créent AUCUN chiffre : elles LISENT les bornes de la table déjà en vigueur
# (millésime ou surcharge société), avec la MÊME règle de tolérance que
# :func:`facture_mad`.


def _borne_txt(valeur):
    """« 210.0 » → « 210 » (une borne entière ne s'écrit pas avec un ,0)."""
    if valeur is None:
        return '∞'
    return str(int(valeur)) if float(valeur) == int(valeur) else ('%g' % valeur)


def _tranche(rang, basse, haute, prix, regime):
    """Descripteur d'une tranche — forme unique, JSON-sérialisable."""
    if haute is None:
        libelle = '> %s kWh/mois' % _borne_txt(basse)
    else:
        libelle = '%s-%s kWh/mois' % (_borne_txt(basse), _borne_txt(haute))
    return {
        'rang': rang,
        'libelle': libelle,
        'borne_basse_kwh': round(float(basse), 1),
        'borne_haute_kwh': None if haute is None else round(float(haute), 1),
        'prix_mad_kwh': arrondi_affichage(float(prix), 6),
        'regime': regime,
    }


def tranche_du_kwh_mensuel(kwh_mensuel, *, millesime=MILLESIME_COURANT,
                           tranches=None):
    """DIM2 — LA TRANCHE du barème où retombe une consommation mensuelle.

    Les bornes rendues sont les bornes EFFECTIVES, tolérance comprise : au-delà
    du seuil sélectif, la source officielle accorde « une tolérance de
    dépassement de 10 kWh/mois pour chaque tranche », d'où les bornes 210/310/510
    que :func:`~apps.ventes.quote_engine.pricing._monthly_bill_from_kwh` applique
    RÉELLEMENT. Réutiliser sa règle (``_selective_rule`` / ``_split_tranches``)
    plutôt que la réécrire est le seul moyen que la tranche AFFICHÉE soit celle
    qui FACTURE.

    Renvoie ``{rang, libelle, borne_basse_kwh, borne_haute_kwh, prix_mad_kwh,
    regime}`` — ``regime`` valant ``'progressif'`` ou ``'selectif'`` — ou
    ``None`` pour une consommation nulle (aucune tranche n'est atteinte).
    """
    kwh = _num(kwh_mensuel)
    if kwh <= 0:
        return None
    table = _tranches_effectives(tranches, millesime)
    paires = list(table)
    if not paires:
        return None

    regle = _selective_rule(table)
    if regle is None:
        basse = 0.0
        for rang, (plafond, prix) in enumerate(paires, start=1):
            haute = None if plafond is None else float(plafond)
            if haute is None or kwh <= haute:
                return _tranche(rang, basse, haute, prix, 'progressif')
            basse = haute
        # Table close (aucune bande ouverte) : au-delà du dernier plafond, la
        # dernière bande reste celle qui tarife — on la NOMME plutôt que de
        # rendre None, sinon le tableau perdrait sa colonne pour les gros
        # consommateurs.
        return _tranche(len(paires), basse, None, paires[-1][1], 'progressif')

    seuil, tol = regle
    prog, sel = _split_tranches(table, seuil)
    if kwh <= seuil:
        basse = 0.0
        for rang, (plafond, prix) in enumerate(prog, start=1):
            haute = float(plafond)
            if kwh <= haute:
                return _tranche(rang, basse, haute, prix, 'progressif')
            basse = haute
        # QJR142 (b) — PLUS DE CHUTE DANS LA BOUCLE SÉLECTIVE. Quand le seuil
        # sélectif dépasse le dernier plafond progressif (saisie parfaitement
        # possible : ``TariffSettings.selective_threshold_kwh`` est éditable),
        # aucune bande progressive ne contenait ``kwh`` et l'exécution
        # continuait dans la boucle sélective avec ``basse = seuil`` — donc une
        # tranche dont la borne BASSE est SUPÉRIEURE à la consommation du
        # client, et un ``libelle`` client-facing qui le dit. Aucune tranche ne
        # décrit cette consommation : on rend ``None``, la colonne s'omet.
        return None
    basse = float(seuil)
    for decalage, (plafond, prix) in enumerate(sel, start=1):
        haute = None if plafond is None else float(plafond) + tol
        if haute is None or kwh <= haute:
            return _tranche(len(prog) + decalage, basse, haute, prix,
                            'selectif')
        basse = haute
    return None


def falaise_sous_kwh_mensuel(kwh_mensuel, *, millesime=MILLESIME_COURANT,
                             tranches=None):
    """DIM2 — LA MARCHE juste en dessous d'une consommation mensuelle.

    « Descendre sous 500 kWh/mois » n'est pas un chiffre inventé : 500 est le
    PLAFOND NOMINAL de la tranche T5 dans la table en vigueur, et repasser
    dessous re-tarife TOUT le mois (1,6229 → 1,3817 en 2026). Cette fonction
    NOMME cette marche pour n'importe quel client, sans jamais coder « 500 » :
    elle rend le plafond NOMINAL de la tranche immédiatement inférieure à celle
    du client.

    Pourquoi le plafond NOMINAL (500) et non l'effectif (510) : la tolérance est
    une faveur du distributeur, pas une garantie qu'on peut vendre. Viser 500
    fait tomber la facture dans la tranche basse À COUP SÛR ; viser 510 en
    dépendrait. On promet moins que ce qu'on obtiendra, jamais l'inverse.

    QJR142 (c) — IL N'Y A DE MARCHE QU'EN ZONE SÉLECTIVE. En zone PROGRESSIVE,
    descendre sous une borne ne re-tarife RIEN : seuls les kWh au-delà de la
    borne changent de prix, et la facture varie continûment. Cette fonction
    nommait pourtant une « marche » là aussi, contre sa propre docstring — un
    objectif vendu au client (« descendez sous X ») qui ne lui ferait gagner
    aucune re-tarification. On rend désormais ``None`` hors régime sélectif.

    Renvoie ``{cible_kwh_mois, tranche_actuelle, tranche_visee}``, ou ``None``
    quand le client est déjà dans la tranche la plus basse (aucune marche à
    franchir), quand il est en zone progressive (aucune marche n'existe), ou
    quand la consommation est nulle.
    """
    actuelle = tranche_du_kwh_mensuel(kwh_mensuel, millesime=millesime,
                                      tranches=tranches)
    if actuelle is None or actuelle['rang'] <= 1:
        return None
    if actuelle.get('regime') != 'selectif':
        return None
    table = _tranches_effectives(tranches, millesime)
    paires = list(table)
    plafond_dessous = paires[actuelle['rang'] - 2][0]
    if plafond_dessous is None or float(plafond_dessous) <= 0:
        return None
    cible = float(plafond_dessous)
    return {
        'cible_kwh_mois': round(cible, 1),
        'tranche_actuelle': actuelle,
        'tranche_visee': tranche_du_kwh_mensuel(
            cible, millesime=millesime, tranches=tranches),
    }
