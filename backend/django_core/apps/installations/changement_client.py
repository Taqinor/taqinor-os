"""D-CHL5-94 — ce qui suit quand le client d'un chantier est corrigé.

Lecture seule, montrée AVANT le geste. L'écriture reste le PATCH de la fiche
(``InstallationViewSet.perform_update``), qui déplace les partages et marque
ce qui est à réémettre : rien n'est décidé ici, on lit les mêmes règles
(D-CHL5-87) — ``documents_remis_au_client`` pour le portail,
``identite_client.autre_client`` pour les actes, la trace du client pour les
attestations. Le devis, le bon de commande et les factures portent LEUR client
et ne le suivent jamais : ils sont nommés, avec ce qu'il faut en faire. Un même
document n'a qu'UNE ligne : l'acte resté au nom d'un autre dit aussi qu'il passe
sur l'espace client du nouveau.
"""
from .documents_vente import LIBELLE_RECU
from .nom_client import nom_affiche_client
from .serializers_gel_cloture import acte_remis_au_client, documents_remis_au_client


def _nom(client):
    return (nom_affiche_client(client.prenom, client.nom) or None) if client else None


def _reste(piece, au_nom_de, a_faire):
    return {'piece': piece, 'au_nom_de': au_nom_de, 'a_faire': a_faire}


def _nom_acte(acte):
    from apps.documents.contrats import types as T
    return ' '.join(filter(None, (T.TITRES[acte.type], acte.reference)))


def _actes(chantier, nouveau):
    """``(brouillons, à réémettre, signés qui restent, documents qui passent,
    un acte nommé ailleurs passe-t-il)``. Un brouillon n'est
    figé au nom de personne : il se bâtit au nom du client du chantier. Un
    acte en vigueur est jugé une fois ``nouveau`` posé ; le client n'est posé
    que sur l'instance, le temps de poser la question à la règle, puis rendu."""
    from apps.documents.contrats import identite_client, types as T
    actes = list(chantier.actes_contractuels
                 .filter(statut__in=(T.BROUILLON, T.EMIS, T.SIGNE)).order_by('pk'))
    ancien, nom, emis, signes, suivent, passe = chantier.client, _nom(nouveau), [], [], [], False

    def au_nom_d_un_autre_que(client, acte):
        chantier.client = client
        try:
            return identite_client.autre_client(acte)
        finally:
            chantier.client = ancien

    for acte in actes:
        acte.chantier = chantier
        if acte.statut == T.BROUILLON:
            continue
        if not au_nom_d_un_autre_que(nouveau, acte):
            suivent.append(acte)
            continue
        remis = acte_remis_au_client(acte, ancien)
        passe = passe or remis
        if acte.statut == T.EMIS:
            emis.append(_nom_acte(acte) + (
                f" (passe sur l'espace client de {nom} en attendant)" if remis else ''))
            continue
        fige = acte.contenu['client']['nom_complet']
        signes.append(_reste(
            _nom_acte(acte), fige if au_nom_d_un_autre_que(ancien, acte) else _nom(ancien) or fige,
            'déjà signé, jamais réécrit'
            + (f", même s'il passe sur l'espace client de {nom}" if remis else '')
            + f' ; le Directeur peut le rouvrir pour le faire signer par {nom}'))
    return ([_nom_acte(a) for a in actes if a.statut == T.BROUILLON], emis, signes,
            documents_remis_au_client(chantier, ancien, suivent), passe)


def _reception_du_chantier(chantier, nouveau):
    """La réception signée SUR LE CHANTIER (``signer-client``, hors dossier
    contractuel) : elle reste à qui était client ce jour-là, lu au chatter."""
    if not chantier.signe_le:
        return []
    change = (chantier.activites
              .filter(field='client', created_at__gt=chantier.signe_le)
              .order_by('created_at', 'pk').first())
    signataire = change.old_value if change else _nom(chantier.client)
    if signataire == _nom(nouveau):
        return []
    return [_reste('Signature de réception', signataire or None,
                   'déjà signée sur le chantier, jamais réécrite ; à faire signer '
                   f'à nouveau par {_nom(nouveau)}, avec un motif')]


def _pieces_de_vente(chantier, nouveau):
    """Le devis, le bon de commande et les factures de la vente au nom d'un
    autre que ``nouveau`` : numéro et geste, JAMAIS un montant."""
    from apps.ventes.selectors import devis_de_la_societe, factures_de_la_vente
    from apps.ventes.selectors_portail import documents_du_chantier
    devis, commande, nom = chantier.devis, chantier.bon_commande, _nom(nouveau)
    signe = documents_du_chantier(chantier.devis_id, chantier.company)
    if signe:
        devis = devis_de_la_societe(signe['devis_id'], chantier.company)
    brouillon = f"encore en brouillon, à mettre au nom de {nom} avant de l'émettre"
    pieces = [('Devis', devis, f'à réviser au nom de {nom}'),
              ('Bon de commande', commande, f'à refaire au nom de {nom}, avec le devis révisé')]
    pieces += [('Facture', f, f'à refaire, par un avoir puis une nouvelle facture au nom de {nom}')
               for f in (factures_de_la_vente(devis) if devis else ())]
    restent = [_reste(f'{genre} {p.reference}', _nom(p.client),
                      brouillon if p.statut == 'brouillon' else a_faire)
               for genre, p, a_faire in pieces
               if p and p.client_id and p.client_id != nouveau.pk and p.statut != 'annule']
    payeur = signe['acompte_client'] if signe else None
    if payeur and payeur.pk != nouveau.pk:
        restent.append(_reste(LIBELLE_RECU, _nom(payeur),
                              "établi d'après la facture d'acompte, à refaire avec elle"))
    return restent


def _attestations_a_refaire(chantier, nouveau):
    """Les attestations établies au nom d'un autre que ``nouveau``. Sans trace
    du client, elle l'a été au nom de celui que le chantier quitte."""
    from apps.documents import builders
    from apps.ged.selectors import documents_par_source
    titres = []
    for cle, cfg in builders.ATTESTATION_TYPES.items():
        documents = documents_par_source(
            chantier.company, source_type=f'{builders.SOURCE_ATTESTATION}.{cle}',
            source_id=chantier.pk)
        if not documents:
            continue
        note = (documents[0].custom_data or {}).get(
            builders.CLIENT_DU_GEL_KEY, chantier.client_id)
        if note is not None and note != nouveau.pk:
            titres.append(cfg['titre'])
    return titres


def ce_qui_suit(chantier, nouveau):
    """Le contenu du dialogue (contrat ``chantier_changement_client.json``).
    Le client déjà en place ne fait rien suivre : listes vides."""
    brouillons, documents, a_reemettre, restent, passe = [], [], [], [], False
    if nouveau.pk != chantier.client_id:
        brouillons, emis, signes, documents, passe = _actes(chantier, nouveau)
        a_reemettre = emis + _attestations_a_refaire(chantier, nouveau)
        restent = (_pieces_de_vente(chantier, nouveau) + signes
                   + _reception_du_chantier(chantier, nouveau))
    return {
        'client_actuel': _nom(chantier.client),
        'client_nouveau': nom_affiche_client(nouveau.prenom, nouveau.nom),
        'brouillons': brouillons,
        'documents_deplaces': documents,
        'a_reemettre': a_reemettre,
        'restent': restent,
        'rien_ne_passe': not (brouillons or documents or passe),
    }
