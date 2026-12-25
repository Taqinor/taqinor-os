"""Dossier contractuel — ce qu'un acte figé dit autrement que la vente
d'aujourd'hui (D-ACTR-1).

Un acte émis garde le prix, l'échéancier, le matériel et le devis lus à son émission. Quand
la vente change, ``services`` compare ici : un acte non signé redevient un
brouillon, un acte signé ne bouge jamais et demande un avenant. Lectures seulement."""
from . import types as T
from .gabarits import _d
from .rendu import composants as C

ECARTS = frozenset({'prix', 'echeancier', 'devis', 'systeme'})


def _materiel_change(figees, vives):
    """APOD80 — autre matériel ou autre quantité que ceux que l'acte imprime.
    La marque et les numéros de série se précisent en cours de chantier : ils
    ne sont pas un changement de la vente."""
    def lues(lignes):
        return sorted((str(lg.get('designation') or ''),
                       '' if lg.get('quantite') is None
                       else str(lg['quantite'])) for lg in lignes)
    return lues(figees) != lues(vives)


def _echeancier_change(figees, vives):
    """Autre nombre de tranches, ou autre montant sur une tranche qui n'est ni
    la dernière (elle porte le reste du prix) ni couverte par une facture :
    celle-ci porte le montant tapé de sa facture, ce n'est pas un changement
    de la vente (D-ACTR-14)."""
    return len(figees) != len(vives) or any(
        _d(figee.get('montant_ttc')) not in (
            vive['montant'], vive.get('montant_convenu'))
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
    # Acte ÉMIS seulement : un acte signé garde son matériel, sans avenant.
    lignes = (acte.contenu.get('systeme') or {}).get('lignes')
    if (lignes is not None and acte.statut == T.EMIS
            and _materiel_change(lignes, lecture.composants())):
        ecarts.add('systeme')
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


def avertissements_emis(acte, lecture):
    """La phrase d'une livraison ou d'une réception ÉMISE qui dit la vente
    mieux payée qu'elle ne l'est aujourd'hui (paiement rejeté, avoir annulé) :
    la signature reste permise (D-ACTR-13). Un paiement arrivé depuis ne dit
    rien. Seuls le payé et le reste dû se comparent, jamais ce qui est
    exigible à l'étape ; un contenu figé sans paiement ne dit rien."""
    if acte.type not in (T.LIVRAISON, T.RECEPTION):
        return []
    fige = (acte.contenu or {}).get('paiement') or {}
    regle, reste = _d(fige.get('total_regle')), _d(fige.get('reste_a_regler'))
    vente = lecture.vente() if regle is not None else None
    if vente is None:
        return []
    if regle > vente['paye']:
        return [f"Les paiements ont changé depuis l'émission : cet acte "
                f"compte {C.montant(regle)} réglés, l'ERP en enregistre "
                f"aujourd'hui {C.montant(vente['paye'])}. Régénérez-le avant "
                f"de le faire signer."]
    if reste is not None and vente['reste'] > reste:
        return [f"Le reste à régler a changé depuis l'émission : cet acte dit "
                f"{C.montant(reste)}, l'ERP en compte aujourd'hui "
                f"{C.montant(vente['reste'])}. Régénérez-le avant de le "
                f"faire signer."]
    return []
