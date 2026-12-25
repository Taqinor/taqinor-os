"""PV82 — KPI « conçu vs vendu » (Ventes) pour le hub fédéré (ARC40).

Trois tuiles, dérivées UNIQUEMENT de ce que le devis porte déjà — aucun
recalcul solaire, aucune nouvelle donnée :

  * **kWc conçus** — somme du kWc de tout devis qui porte un layout 3D
    finalisé (``Devis.roof_layout`` non nul, Q1/Q5). C'est la puissance
    RÉELLEMENT dessinée par un commercial, pas une estimation de simulateur.
  * **kWc signés** — même somme, restreinte aux devis ``statut='accepte'``.
  * **Taux de conversion des devis conçus** — signés / conçus (en %), CALCULÉ
    à chaque appel, jamais saisi.

PVUNI (fondateur, 18/08/2026) — le kWc d'un devis suit désormais EXACTEMENT
la même priorité que ``quote_engine/builder.py`` (``build_quote_data``,
réparé par l'incident DEV-202608-0007) : les LIGNES du devis d'abord
(``puissance_panneaux_lignes`` — LA MÊME fonction que le PDF/la page, jamais
une seconde dérivation), et le kWc du calepinage (``roof_layout.result.kwc``)
seulement en repli quand le devis ne porte AUCUNE ligne panneau. Cette tuile
lisait auparavant ``etude_params.puissance_kwc`` EN PREMIER — exactement la
valeur que la création depuis calepinage y recopie (base 720 W constante
roofPro, potentiellement différente du panneau réellement vendu) : le résidu
exact de l'incident, côté KPI. ``etude_params.puissance_kwc`` ne reste qu'un
DERNIER repli, pour les rares devis dont le layout stocké ne porte lui-même
aucun ``kwc`` exploitable. Un devis avec layout mais sans kWc résoluble d'
aucun des trois côtés est ignoré (il ne compterait ni pour conçu ni pour
signé — mieux qu'une fausse valeur zéro).

ADEV40 (D-ADEV-4 = (a)) — le kWc compté est celui du PROJET : les lignes, le
calepinage et l'étude décrivent UNE villa, ``nombre_proprietes`` en donne le ×N
(même échelle que le total ×N et ``prix_par_kwc``). Le multiplicateur reste ici :
``puissance_kwc_du_devis`` alimente le cache d'une villa lu par le moteur.

**Aucun prix, aucune marge, aucun ``prix_achat`` ne transite ici** (règle
générateur-only de ``Produit.prix_achat``) : ce module ne lit que les lignes
du devis, ``Devis.roof_layout``, ``Devis.etude_params`` et ``Devis.statut``.
"""
from __future__ import annotations

from .multivilla import nombre_proprietes

__all__ = ['kwc_concu_devis', 'kpi_ventes']


def kwc_concu_devis(devis):
    """kWc du PROJET d'un devis « conçu » (layout 3D finalisé), ×N villas, ou
    ``None`` si irrésoluble (ADEV40 ; N = 1 : valeur inchangée)."""
    kwc = _kwc_concu_une_villa(devis)
    if kwc is None:
        return None
    n = nombre_proprietes(devis)
    return kwc if n == 1 else round(kwc * n, 2)


def _kwc_concu_une_villa(devis):
    """kWc d'UNE villa, ou ``None`` si irrésoluble.

    PVUNI — même priorité que ``quote_engine/builder.py`` (``build_quote_data``) :
    les LIGNES d'abord (``puissance_panneaux_lignes``), le kWc du calepinage
    en repli quand le devis ne porte aucune ligne panneau, et
    ``etude_params.puissance_kwc`` en tout dernier repli.
    """
    # ACAL273 — la règle du kWc VENDU est écrite UNE fois
    # (``scenario.puissance_kwc_du_devis``) ; plus de dérivation recodée ici.
    from .domain.scenario import puissance_kwc_du_devis

    vendu = puissance_kwc_du_devis(devis)
    if vendu:
        return round(float(vendu), 2)

    roof_layout = devis.roof_layout
    if isinstance(roof_layout, dict):
        resultat = roof_layout.get('result') or {}
        kwc = resultat.get('kwc')
        if kwc:
            return float(kwc)

    etude = devis.etude_params or {}
    kwc = etude.get('puissance_kwc')
    if kwc:
        return float(kwc)
    return None


def kpi_ventes(company):
    """Tuiles KPI « conçu vs vendu » du domaine Ventes pour le hub fédéré (ARC40).

    Contrat de tuile : ``{id, label, valeur, unite?}``. Le hub
    (``apps/reporting/reports.py::kpi_federes``) résout ce callable par son
    chemin dotted déclaré dans ``apps/ventes/platform.py`` — il n'importe
    AUCUN modèle d'``apps.ventes`` avant l'appel.
    """
    from .models import Devis
    from .selectors import devis_en_jeu, devis_signes_en_vigueur

    # PVUNI — ``prefetch_related`` évite un aller-retour DB par devis pour
    # ``kwc_concu_devis`` (lignes-d'abord) : la fiche technique du produit est
    # jointe dès ici, comme ``build_quote_data`` (PV11).
    def _liste_kwc(qs):
        lus = qs.filter(roof_layout__isnull=False).only(
            'etude_params', 'roof_layout').prefetch_related(
                'lignes__produit__fiche_technique')
        return [k for k in map(kwc_concu_devis, lus) if k is not None]

    # ADEV9 — la V1 d'une révision ne compte pas ses kWc conçus deux fois.
    kwc_concus = _liste_kwc(devis_en_jeu(Devis.objects.filter(company=company)))
    # ADEV116 — signés : la vente en vigueur (V1 tant que V2 n'est pas acceptée).
    kwc_signes = _liste_kwc(devis_signes_en_vigueur(company))

    nb_concus = len(kwc_concus)
    nb_signes = len(kwc_signes)
    taux_conversion = round(nb_signes / nb_concus * 100, 2) if nb_concus else 0.0

    return [
        {'id': 'ventes_kwc_concus', 'label': 'kWc conçus',
         'valeur': round(sum(kwc_concus), 2), 'unite': 'kWc'},
        {'id': 'ventes_kwc_signes', 'label': 'kWc signés',
         'valeur': round(sum(kwc_signes), 2), 'unite': 'kWc'},
        {'id': 'ventes_taux_conversion_concus',
         'label': 'Taux de conversion des devis conçus',
         'valeur': taux_conversion, 'unite': '%'},
    ]
