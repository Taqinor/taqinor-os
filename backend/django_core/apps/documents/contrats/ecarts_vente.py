"""Dossier contractuel — ce qu'un acte figé dit autrement que la vente
d'aujourd'hui (D-ACTR-1).

Un acte émis garde le prix, l'échéancier et le devis lus à son émission. Quand
la vente change, ``services`` compare ici : un acte non signé redevient un
brouillon, un acte signé ne bouge jamais et demande un avenant. Lectures seulement."""
from . import types as T
from .gabarits import _d
from .rendu import composants as C

ECARTS = frozenset({'prix', 'echeancier', 'devis'})


def _echeancier_change(figees, vives):
    """Autre nombre de tranches, ou autre montant sur une tranche qui n'est ni
    la dernière (elle porte le reste du prix) ni couverte par une facture :
    celle-ci porte le montant tapé de sa facture, ce n'est pas un changement
    de la vente (D-ACTR-14)."""
    return len(figees) != len(vives) or any(
        _d(figee.get('montant_ttc')) != vive['montant']
        for figee, vive in zip(figees[:-1], vives)
        if not vive.get('couverte'))


def ecarts_de_vente(acte, lecture):
    """Ce que l'acte émis ou signé dit autrement que la vente du jour : un
    ensemble pris dans ``ECARTS``. Chantier sans devis : vide, il n'y a rien à
    comparer. Une section absente du contenu figé (version sans montant) ne se
    compare pas. Un acte ÉMIS sans contenu figé n'est jamais à jour."""
    vente = (lecture.vente() if acte.statut in (T.EMIS, T.SIGNE) else None)
    if vente is None:
        return set()
    if not acte.contenu:
        return set(ECARTS) if acte.statut == T.EMIS else set()
    ecarts = set()
    prix = _d((acte.contenu.get('prix') or {}).get('total_ttc'))
    if prix is not None and prix != vente['prix_ttc']:
        ecarts.add('prix')
    figees = acte.contenu.get('echeancier')
    if figees is not None and _echeancier_change(figees, vente['tranches']):
        ecarts.add('echeancier')
    devis = (acte.contenu.get('chantier') or {}).get('devis_reference')
    if devis and devis != (getattr(lecture.devis, 'reference', '') or ''):
        ecarts.add('devis')
    return ecarts


def vente_a_change(acte, lecture):
    """L'acte émis ou signé ne dit plus la vente d'aujourd'hui."""
    return bool(ecarts_de_vente(acte, lecture))


def avertissements_signe(acte, lecture):
    """La phrase du premier écart d'un acte SIGNÉ (prix, échéancier, devis) :
    il faut un avenant. Vide quand il dit toujours la vente du jour."""
    ecarts = ecarts_de_vente(acte, lecture)
    if 'prix' in ecarts:
        return [f"Cet acte signé dit "
                f"{C.montant(_d(acte.contenu['prix']['total_ttc']))} ; la "
                f"vente dit aujourd'hui "
                f"{C.montant(lecture.vente()['prix_ttc'])} : faites signer un "
                f"avenant."]
    if 'echeancier' in ecarts:
        return ["L'échéancier de la vente a changé depuis la signature de "
                "cet acte : faites signer un avenant."]
    if 'devis' in ecarts:
        return [f"Cet acte signé cite le devis "
                f"{acte.contenu['chantier']['devis_reference']} ; la vente "
                f"est aujourd'hui le devis "
                f"{getattr(lecture.devis, 'reference', '') or ''} : faites "
                f"signer un avenant."]
    return []
