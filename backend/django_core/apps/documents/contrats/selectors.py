"""Lectures du dossier contractuel servies à l'écran (formes :
contract_samples/dossier_contractuel.json et acte_contractuel.json).

Aucune écriture ici, sauf la préparation idempotente du dossier à la première
lecture (un chantier ancien ou créé à la main obtient ses actes à la première
ouverture de l'onglet — conception § 5), qui passe par ``services``.
"""
from . import contenu as K
from . import ecarts_vente as E
from . import gabarits as G
from . import liens as L
from . import faits_chantier
from . import identite_client as IC
from . import types as T


def _iso_dt(valeur):
    if valeur is None:
        return None
    texte = valeur.isoformat()
    return texte[:-6] + 'Z' if texte.endswith('+00:00') else texte


#: Droits de l'utilisateur sur les gestes d'écriture (calculés par la vue
#: avec les MÊMES permissions que ses routes d'écriture) ; sans vue : tout.
DROITS_COMPLETS = {'ecrire': True, 'enregistrer_modele': True,
                   'voir_montants': True, 'passe_outre': True}


def _voit_montants(droits):
    return bool((droits or DROITS_COMPLETS).get('voir_montants', True))


def lisible(acte, voit_montants):
    """D-ACAL-165 — le RENDU de l'acte (contenu, aperçu, PDF, éditeur, lien
    remis au client) se sert à l'utilisateur : toujours pour qui voit les
    prix de vente ; sans ce droit, seulement un acte sans montant
    (``T.TYPES_A_MONTANTS``) ou qui a une version sans montant
    (``T.TYPES_SANS_MONTANT``, D-CHL5-18 : livraison et réception, servies
    alors dans cette version)."""
    return (bool(voit_montants) or acte.type not in T.TYPES_A_MONTANTS
            or acte.type in T.TYPES_SANS_MONTANT)


def servi_sans_montant(acte, voit_montants):
    """D-CHL5-18 — l'acte est-il servi (contenu, PDF, lien) dans sa
    version sans montant ? Toujours quand c'est la version en vigueur ;
    sinon pour qui ne voit pas les prix de vente."""
    return acte.type in T.TYPES_SANS_MONTANT and (
        bool(acte.sans_montant) or not voit_montants)


def _trop_tot(acte, droits):
    """Tour 5, F-9 — le PV de réception ne s'émet qu'à partir de l'étape
    « Installé » (ACHT1428, règle des chantiers, celle que la route applique) :
    pas de bouton « Émettre » avant. Seul le Directeur le garde : la route lui
    demande alors de confirmer son passe-outre, jamais une impasse."""
    if acte.type != T.RECEPTION or droits.get('passe_outre'):
        return False
    from apps.installations.regles_etape import raison_pv_reception_avant_installe
    return raison_pv_reception_avant_installe(acte.chantier) is not None


def _drapeaux(acte, lecture, actes_du_chantier, droits=None):
    """Les gestes possibles : état de l'acte ET droits de l'utilisateur —
    l'écran ne propose jamais un geste que le serveur refusera."""
    droits = droits or DROITS_COMPLETS
    # Rejeu direct 4 R2 : aucun geste annoncé sur un acte que
    # l'utilisateur ne peut pas lire (le serveur les refuse : 403).
    annule = (acte.chantier.annule or acte.statut == T.ANNULE
              or not droits.get('ecrire')
              or not lisible(acte, _voit_montants(droits)))
    jumelle = any(a.pk != acte.pk and a.type == T.LIVRAISON == acte.type
                  and a.statut in (T.EMIS, T.SIGNE) for a in actes_du_chantier)
    peut_emettre = False
    # D-CHL5-18 : sans les prix de vente, l'éditeur ne s'ouvre pas (il
    # réécrirait les articles de paiement de la version du bureau).
    modifiable = _voit_montants(droits)
    if (not annule and acte.statut == T.BROUILLON and not jumelle
            and not _trop_tot(acte, droits)):
        # La règle même de l'émission : l'écran ne propose jamais un geste
        # que le serveur refusera.
        from .services import motif_refus_emission
        peut_emettre = motif_refus_emission(acte, lecture,
                                            jumelle=False) is None
    return {
        'ecarte': jumelle,
        'peut_modifier': (not annule and modifiable
                          and acte.statut == T.BROUILLON),
        'peut_emettre': peut_emettre,
        'peut_signer': (not annule and acte.statut == T.EMIS
                        and acte.type != T.CLOTURE
                        and not IC.autre_client(acte)),
        'peut_rouvrir': not annule and acte.statut == T.EMIS,
        # Remettre l'acte au client (WhatsApp) : qui émet un acte le remet.
        'peut_envoyer': not annule and L.envoyable(acte),
    }


_LANGUES_DITES = {'fr': 'français', 'ar': 'arabe'}


def pdfs_non_ranges(acte, documents):
    """ACTR62 — une phrase par langue dont le PDF figé n'est pas dans la GED
    (dépôt raté, corbeille, ancienne version restée) ; elle part quand il est
    rangé. ``documents`` : ``services.documents_ged_des_actes`` (None : la GED
    n'a pas répondu)."""
    from .services import document_a_jour
    if documents is None or acte.statut not in (T.EMIS, T.SIGNE):
        return []
    phrases = []
    for langue in T.LANGUES:
        contenu = faits_chantier.contenu_fige(acte, langue)
        if contenu and not document_a_jour(
                documents.get((acte.pk, langue)), acte, contenu,
                avec_niveau=False):
            phrases.append(
                f"Le PDF {_LANGUES_DITES[langue]} n'est pas rangé dans les "
                f"documents du chantier : téléchargez l'acte pour le ranger "
                f'de nouveau.')
    return phrases


def resume_acte(acte, lecture, actes_du_chantier, *, documents,
                contenu_fr=None, droits=None):
    """Le résumé d'un acte (une ligne du dossier). ``documents`` : les PDF
    rangés des actes servis, lus en une fois par l'appelant."""
    document = (documents or {}).get((acte.pk, T.LANGUE_DEFAUT))
    drapeaux = _drapeaux(acte, lecture, actes_du_chantier, droits)
    voit = _voit_montants(droits)
    ouvert = lisible(acte, voit)
    sans_montant = servi_sans_montant(acte, voit)
    # Sans les prix de vente : seul le PDF rangé d'un acte en vigueur sans
    # montant se désigne (celui à montants reste caché en GED).
    pdf_dit = ouvert and (voit or acte.sans_montant)
    return {
        'id': acte.pk,
        'type': acte.type,
        'variante': acte.variante or '',
        'rang': T.RANGS[acte.type],
        # Le titre d'une tranche cite sa part de la vente : le titre seul.
        'titre': (T.TITRES[acte.type] if sans_montant and not voit
                  else K.titre_acte(acte.type, acte.variante,
                                    lecture.vente())),
        'reference': acte.reference,
        'statut': acte.statut,
        'version': acte.version,
        'personnalise': bool(acte.surcharges or acte.surcharges_ar),
        'ecarte': drapeaux['ecarte'],
        'emis_le': _iso_dt(acte.emis_le),
        'signe_le': _iso_dt(acte.signe_le),
        'signataire_nom': acte.signataire_nom or '',
        'mode_signature': acte.mode_signature or '',
        # Rejeu N1 : les avertissements chiffrent la vente (« … DH restent à
        # encaisser ») — aucun pour qui ne voit pas les prix de vente, sauf
        # l'étape du chantier (ACTR63), qui ne porte aucun montant et retient
        # celui qui fait signer un procès-verbal trop tôt.
        # ACTR62 : un PDF non rangé se dit à qui peut télécharger CET acte.
        # Établi au nom de l'ancien client : dit à tous, sans aucun montant.
        'avertissements': (
            IC.avertissement_autre_client(acte)
            + (K.avertissements(acte, contenu_fr, lecture) if voit
               else faits_chantier.avertissements_etape(acte) if ouvert
               else [])
            + (pdfs_non_ranges(acte, documents) if pdf_dit else [])),
        'peut_modifier': drapeaux['peut_modifier'],
        'peut_emettre': drapeaux['peut_emettre'],
        'peut_signer': drapeaux['peut_signer'],
        'peut_rouvrir': drapeaux['peut_rouvrir'],
        'peut_envoyer': drapeaux['peut_envoyer'],
        # D-ACAL-165 : l'écran ne propose ni aperçu, ni éditeur, ni geste sur
        # un acte que l'utilisateur ne peut pas lire ; son PDF figé en GED
        # n'est pas désigné non plus.
        'lisible': ouvert,
        # D-CHL5-18 : servi dans sa version sans montant (contenu, PDF, lien).
        'sans_montant': sans_montant,
        'document_ged_id': (document.pk if document is not None and pdf_dit
                            else None),
    }


def _actes(chantier):
    from ..models import ActeContractuel
    return list(ActeContractuel.objects.filter(
        company=chantier.company, chantier=chantier).order_by('id'))


def _ordre(acte):
    variantes = {'': 0, T.RESTE_A_REGLER: 0, T.TRANCHE_REGLEE: 1}
    return (T.RANGS[acte.type], variantes.get(acte.variante, 2), acte.pk)


def _prochaine_action(chantier, actes, vente, lecture):
    """Le premier acte non terminé dans l'ordre des rangs ; None quand tout
    est fait, sans devis ou chantier annulé. Un contrat signé que la vente
    d'aujourd'hui dément demande un avenant avant tout le reste."""
    if chantier.annule or vente is None:
        return None
    for rang in (1, 2, 3, 4):
        groupe = [a for a in actes if T.RANGS[a.type] == rang
                  and a.statut != T.ANNULE]
        if not groupe:
            continue
        if rang == 1:
            perime = next((a for a in groupe if a.statut == T.SIGNE
                           and E.vente_a_change(a, lecture)), None)
            if perime is not None:
                return {'acte_id': perime.pk, 'type': perime.type,
                        'libelle': 'Faire signer un avenant au contrat'}
        termines = (T.EMIS, T.SIGNE) if rang == 4 else (T.SIGNE,)
        if any(a.statut in termines for a in groupe):
            continue
        emis = next((a for a in groupe if a.statut == T.EMIS), None)
        acte = emis or groupe[0]
        if rang == 1:
            libelle = ('Faire signer le contrat' if emis
                       else 'Envoyer et faire signer le contrat')
        elif rang == 2:
            libelle = 'Faire signer la livraison du matériel'
        elif rang == 3:
            libelle = 'Faire signer la réception des travaux'
        elif (K.reste_du(vente) or 0) > 0:
            libelle = ('Solde non réglé : enregistrez le paiement avant de '
                       'remettre le quitus')
        else:
            libelle = 'Remettre le quitus et le certificat de garantie'
        return {'acte_id': acte.pk, 'type': acte.type, 'libelle': libelle}
    return None


def dossier_du_chantier(chantier, user=None, *, droits=None):
    """Le dossier contractuel d'un chantier (forme de
    ``dossier_contractuel.json``) ; prépare les cinq actes s'ils manquent."""
    from .services import documents_ged_des_actes, preparer_dossier
    if not chantier.annule:
        preparer_dossier(chantier, user)
    actes = sorted(_actes(chantier), key=_ordre)
    lecture = K.Lecture(chantier)
    vente = lecture.vente()
    client = K._bloc_client(chantier)
    devis = getattr(chantier, 'devis', None)
    chiffre = vente is not None and _voit_montants(droits)
    documents = documents_ged_des_actes(actes)
    return {
        'chantier': {
            'id': chantier.pk,
            'reference': chantier.reference or '',
            'annule': bool(chantier.annule),
            'devis_id': getattr(devis, 'pk', None),
            'devis_reference': getattr(devis, 'reference', '') or '',
        },
        'client': client['nom_complet'],
        # Rejeu N1 : sans le droit des prix de vente (technicien), aucun
        # montant — les clés restent, à null (lecteurs : « — »).
        'prix_ttc': K._s(vente['prix_ttc']) if chiffre else None,
        'regle_ttc': K._s(vente['paye']) if chiffre else None,
        'reste_ttc': K._s(K.reste_du(vente)) if chiffre else None,
        'prochaine_action': _prochaine_action(chantier, actes, vente,
                                              lecture),
        'actes': [resume_acte(a, lecture, actes, documents=documents,
                              droits=droits) for a in actes],
    }


def detail_acte(acte, langue='fr', *, droits=None):
    """Le détail d'un acte dans une langue (résumé + contenu)."""
    from .services import documents_ged_des_actes
    lecture = K.Lecture(acte.chantier)
    actes = _actes(acte.chantier)
    contenu = K.contenu_de(acte, langue, lecture)
    contenu_fr = contenu if langue == 'fr' else None
    detail = resume_acte(acte, lecture, actes, contenu_fr=contenu_fr,
                         documents=documents_ged_des_actes([acte]),
                         droits=droits)
    detail.update({
        'peut_enregistrer_modele': bool(
            (droits or DROITS_COMPLETS).get('enregistrer_modele')),
        'chantier': {'id': acte.chantier_id,
                     'reference': acte.chantier.reference or ''},
        # Les seuls avertissements du geste qui vient d'être fait : la vue
        # les pose (``views_contrats._detail``) ; rien à la lecture.
        'avertissements_geste': [],
        'langue': langue,
        'langues': list(T.LANGUES),
        'sections_personnalisees': K.sections_personnalisees(acte, langue),
        'articles_personnalises': K.articles_personnalises(acte, langue),
        'sections_modifiables': G.sections_modifiables(acte.type, langue),
        'garanties_du_contrat': K.origine_des_garanties(acte, lecture),
        # D-ACAL-165 : la réponse d'un geste permis (émettre, signer…) à qui
        # ne lit pas l'acte ne porte pas son contenu chiffré.
        'contenu': ((K.sans_montant(contenu) if detail['sans_montant']
                     else contenu) if detail['lisible'] else None),
    })
    return detail


def acte_de_la_societe(company, pk):
    """L'acte ``pk`` de la société ``company`` (ou None) — la portée de rôle
    est appliquée ensuite par la vue, sur le chantier."""
    from ..models import ActeContractuel
    if company is None:
        return None
    return (ActeContractuel.objects
            .select_related('chantier', 'chantier__devis', 'chantier__client',
                            'chantier__company')
            .filter(company=company, pk=pk).first())


def acte_du_lien_public(acte_id, version):
    """L'acte que nomme un jeton de lien public DÉJÀ vérifié
    (``liens.lire_jeton`` : signé par ce serveur pour cet acte, non expiré),
    ou None s'il ne se remet plus au client (rouvert, annulé, chantier
    annulé, supprimé) ou s'il n'est plus dans la ``version`` pour laquelle
    le lien a été préparé (régénéré, rouvert puis ré-émis : ACTR33). Sans
    société à filtrer : le jeton ne désigne qu'un acte, et l'appelant est un
    client sans compte."""
    from ..models import ActeContractuel
    acte = (ActeContractuel.objects
            .select_related('chantier', 'chantier__client', 'chantier__company')
            .filter(pk=acte_id).first())
    if acte is None or acte.version != version or not L.envoyable(acte):
        return None
    return acte


#: Le titre imprimé en tête du PDF de chaque acte (clé de ``rendu/libelles``).
_TITRES_IMPRIMES = {T.CONTRAT: 'h1_contrat', T.LIVRAISON: 'h1_livraison',
                    T.RECEPTION: 'h1_reception', T.CLOTURE: 'h1_cloture'}


def etat_public(acte, langue, sans_montant=False):
    """Ce que la page publique affiche autour du PDF de l'acte, dans la
    langue du lien (forme : contract_samples/acte_public.json). Lecture
    pure, depuis le contenu FIGÉ : rien du chantier vivant, rien d'interne.

    ``empreinte`` : celle du document que le client lit — le contenu figé
    tant que l'acte est émis, puis celle que la preuve a gardée à la
    signature (le contenu porte ensuite la signature). ``sans_montant`` :
    lien remis sans montant (D-CHL5-18) — l'empreinte est celle de la
    version sans montant que la page affiche."""
    from .rendu.libelles import libelle
    from .services import contenu_du_lien, empreinte
    contenu = contenu_du_lien(acte, langue, sans_montant)
    societe = contenu.get('societe') or {}
    client = contenu.get('client') or {}
    cle = 'empreinte_sha256_ar' if langue == 'ar' else 'empreinte_sha256'
    lue = ((acte.preuve or {}).get(cle) or '' if acte.statut == T.SIGNE
           else empreinte(contenu))
    return {
        'type': acte.type,
        'titre': (contenu.get('titre')
                  or libelle(_TITRES_IMPRIMES[acte.type], langue)),
        'reference': acte.reference,
        'version': acte.version,
        'langue': langue,
        'statut': acte.statut,
        'societe': societe.get('nom_court') or societe.get('nom') or '',
        'client': client.get('nom_complet') or '',
        'signable': L.signable_a_distance(acte),
        'empreinte': lue,
        'signe_le': _iso_dt(acte.signe_le),
        'signataire_nom': acte.signataire_nom or '',
        'mode_signature': acte.mode_signature or '',
    }
