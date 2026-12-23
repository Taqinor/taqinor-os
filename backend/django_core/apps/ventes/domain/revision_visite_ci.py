"""CORC2 — le devis C&I RÉVISÉ APRÈS LA VISITE TECHNIQUE (27/10/2026).

Le devis automatique C&I est un devis PRÉLIMINAIRE (fondateur 26/10/2026 :
câble DC = 2 × chaînes × 30 m, câble AC = 10 m par onduleur (17/11/2026), toit inconnu =
toit plat lesté ; « les prix pourront être ajustés après la visite
technique »). Une fois la visite C&I VALIDÉE, ses mesures (longueurs de
cheminement, couverture, surface, pente, charge admissible, tension,
puissance souscrite) entrent dans l'étude (``etude_ci_visite._couche_visite``) —
mais le rafraîchisseur n'écrit jamais de LIGNES (règle CIQ119). Ce service
est le geste qui manquait : il RECOMPOSE les lignes C&I avec les mesures.

* brouillon → recomposé SUR PLACE (même référence) ;
* envoyé / accepté / refusé / expiré → ``revision.reviser_devis`` crée la
  V+1 (brouillon), puis elle est recomposée : la V1 garde ce que le client a
  reçu ;
* la TAILLE vendue (kWc de l'offre réseau) est gardée — la visite ajuste
  quantités, longueurs, pose et prix, jamais la puissance proposée ; un
  devis « avec batterie » SEULE (CORC10) garde le kWc de SES lignes (panneaux
  ajoutés pour la batterie compris) et sa banque : l'option « avec » est
  recomposée à cette taille (``option_imposee_des_lignes``), jamais
  redimensionnée comme une offre réseau ;
* tout le geste tient dans UNE transaction : un refus n'écrit rien (pas de
  V+1 orpheline) ;
* les réglages de LIGNES de la version d'avant (prix négociés, lignes
  ajoutées ou retirées à la main) sont REMPLACÉS par la recomposition —
  ``lignes_changees`` les montre au vendeur ;
* aucun statut n'est écrit (règle #4) ; la remise globale et l'en-tête sont
  intouchés.

Contrat : ``contract_samples/devis_revise_visite.json`` (CSV consomme).
"""
import logging
from decimal import Decimal

logger = logging.getLogger(__name__)

MODES_CI = ('commercial', 'industriel')
MESSAGE_PAS_CI = ("Seul un devis commercial ou industriel se révise après la "
                  "visite technique commerce et industrie.")
MESSAGE_SANS_VISITE = ("Aucune visite technique commerce et industrie validée sur ce lead : "
                       "validez la visite (bureau d'études) avant de préparer "
                       "le devis révisé.")
MESSAGE_INACTIF = ("Ce devis a été remplacé ou archivé : révisez sa version "
                   "en vigueur.")
MESSAGE_AVEC_SEULE = ("Option « avec batterie » illisible sur les lignes (onduleur "
                      "hybride ou batterie absents) : ajustez ses lignes à la main.")
MESSAGE_SANS_TAILLE = ("Puissance du devis illisible (panneaux sans puissance) : "
                       "recomposition impossible sans redimensionner.")
MESSAGE_SANS_LEAD = ("Ce devis n'est rattaché à aucun lead : la visite "
                     "technique ne peut pas être lue.")


class RevisionVisiteError(Exception):
    """Refus nommé : ``message`` (français, au vendeur) + ``champ``."""

    def __init__(self, message, champ):
        super().__init__(message)
        self.message = message
        self.champ = champ


def _cle_ligne(designation, variante):
    return ((designation or '').strip(), variante or '')


def _photo_lignes(devis):
    """``{(désignation, variante): (quantité, prix unitaire)}`` des lignes
    produit du devis (sections et notes exclues)."""
    photo = {}
    for ligne in devis.lignes.all():
        if getattr(ligne, 'type_ligne', 'produit') != 'produit':
            continue
        cle = _cle_ligne(ligne.designation, getattr(ligne, 'variante', ''))
        quantite, prix = photo.get(cle, (Decimal('0'), ligne.prix_unitaire))
        photo[cle] = (quantite + Decimal(str(ligne.quantite or 0)), ligne.prix_unitaire)
    return photo


def _diff(avant, apres):
    """Lignes changées, en clair pour le vendeur : ``{designation, variante,
    avant, apres}`` où avant/apres = ``{quantite, prix_unitaire_ht}`` ou
    ``None`` (ligne ajoutée / retirée)."""
    def forme(valeur):
        if valeur is None:
            return None
        return {'quantite': str(valeur[0]), 'prix_unitaire_ht': str(valeur[1])}
    changees = []
    for cle in sorted(set(avant) | set(apres)):
        if avant.get(cle) != apres.get(cle):
            changees.append({'designation': cle[0], 'variante': cle[1],
                             'avant': forme(avant.get(cle)),
                             'apres': forme(apres.get(cle))})
    return changees


def _mesures_utilisees(etude):
    """Les entrées que la visite a fournies : ``{cle, valeur, provenance}``."""
    return [{'cle': cle, 'valeur': entree.get('valeur'), 'provenance': entree.get('provenance')}
            for cle, entree in sorted((etude.get('entrees_resolues') or {}).items())
            if ((entree or {}).get('provenance') or {}).get('origine') == 'mesure_visite']


def reviser_devis_apres_visite(devis, *, user=None):
    """CORC2 — recompose le devis C&I avec les mesures de la visite validée.

    Rend ``{devis, cree, lignes_changees, mesures_utilisees, alertes}`` ;
    lève :class:`RevisionVisiteError` (refus nommé) ou laisse passer
    ``revision.RevisionError`` (version déjà remplacée)."""
    from django.db import transaction

    from apps.visites.selectors import releve_ci_pour_lead

    from .etude_ci import (CLE_OPTION_AVEC, CLE_TAILLE_CREATION, entrees_pour_etude_params, etudier_ci,
                           lignes_du_devis_ci, lire_catalogue_ci, provenance_lignes_du_devis,
                           refus_devis_auto_ci)
    from .etude_ci_batterie import lignes_des_options, option_imposee_des_lignes
    from .etude_schema import ECRAN, ecrire
    from apps.ventes.utils.echeancier import EcheancierIncoherent

    from .etudes import puissances_etude_horaire
    from .modifiabilite import rebaser_echeancier, ttc_du_devis
    from .pipeline import (MODE_ECRIRE, MODE_RAFRAICHIR, ORIGINE_AUTO,
                           IntentionDevis, appliquer)
    from .revision import (ETUDES_PAR_L_APPELANT,
                           relier_calepinage_de_la_revision, reviser_devis)
    from .scenario import (SCENARIO_AVEC_BATTERIE, SCENARIO_LES_DEUX,
                           SCENARIO_SANS_BATTERIE)

    mode = (getattr(devis, 'mode_installation', '') or '').lower()
    if mode not in MODES_CI:
        raise RevisionVisiteError(MESSAGE_PAS_CI, 'mode_installation')
    lead = getattr(devis, 'lead', None)
    if lead is None:
        raise RevisionVisiteError(MESSAGE_SANS_LEAD, 'lead')
    if not releve_ci_pour_lead(lead):
        raise RevisionVisiteError(MESSAGE_SANS_VISITE, 'visite')

    if not getattr(devis, 'is_active', True):
        raise RevisionVisiteError(MESSAGE_INACTIF, 'devis')
    kwc_avec, kwc_sans = puissances_etude_horaire(devis)
    taille = kwc_sans or kwc_avec
    if not taille:
        raise RevisionVisiteError(MESSAGE_SANS_TAILLE, 'taille')
    imposee = None
    if (getattr(devis, 'etude_params', None) or {}).get('scenario') == SCENARIO_AVEC_BATTERIE:
        # CORC10 — le kWc des lignes « avec » inclut les panneaux ajoutés pour
        # la batterie : l'option est recomposée à CETTE taille et à sa banque,
        # jamais comme une offre réseau (qui grossirait la vente).
        imposee = option_imposee_des_lignes(list(devis.lignes.all()),
                                            lire_catalogue_ci(devis.company), kwc_avec)
        if imposee is None:
            raise RevisionVisiteError(MESSAGE_AVEC_SEULE, 'scenario')
        imposee['recomposer'] = True

    cree = devis.statut != 'brouillon'
    company = devis.company
    # Fable pré-merge (27/10) : UNE transaction pour tout le geste — un refus
    # (prix à renseigner, PVGIS indisponible…) après ``reviser_devis`` ne
    # laisse jamais une V1 remplacée par une V2 non recomposée.
    with transaction.atomic():
        # R6-N1 (suite) — ``ETUDES_PAR_L_APPELANT`` : le rafraîchissement forcé
        # ci-dessous, après le commit, est LE calcul de la V+1 re-liée ; la
        # révision n'en refait pas un au commit (hier : deux calculs forcés
        # d'affilée, mêmes entrées).
        cible = (reviser_devis(devis, user=user, etudes=ETUDES_PAR_L_APPELANT)
                 if cree else devis)
        ttc_avant = ttc_du_devis(cible)  # AGNR77 — TTC lu AVANT la recomposition
        etude = etudier_ci(company, {'mode': mode, 'taille_explicite_kwc': taille},
                           devis=cible, lead=lead, option_avec_imposee=imposee,
                           provenance_corps=provenance_lignes_du_devis(),
                           # ACAL1226 — taille du verdict de création : « calculée à la création ».
                           verdict_creation=(getattr(devis, 'etude_params', None) or {}).get(CLE_TAILLE_CREATION))
        refus = refus_devis_auto_ci(etude)
        if refus:
            raise RevisionVisiteError(*refus)
        if imposee is not None:
            lignes = lignes_du_devis_ci((etude.get(CLE_OPTION_AVEC) or {}).get('composition'))
            scenario = SCENARIO_AVEC_BATTERIE
        else:
            lignes, scenario = lignes_des_options(etude, lead)
        if not any(ligne['produit_id'] for ligne in lignes):
            raise RevisionVisiteError('Aucun article commerce et industrie chiffré à composer.', 'composition')

        avant = _photo_lignes(cible)
        composition = [
            {'produit': ligne['produit_id'], 'designation': ligne['designation'],
             'quantite': str(ligne['quantite']), 'prix_unitaire': str(ligne['prix_unitaire']),
             'ordre': ordre,
             **({'variante': ligne['variante']} if ligne.get('variante') else {})}
            for ordre, ligne in enumerate(lignes)]
        entrees = entrees_pour_etude_params(etude.get('entrees_resolues'))
        if scenario:
            entrees['scenario'] = scenario
            if scenario == SCENARIO_LES_DEUX:
                entrees['recommended_option'] = SCENARIO_SANS_BATTERIE
        ecrire(cible, proprietaire=ECRAN, **entrees)
        appliquer(cible, IntentionDevis(
            origine=ORIGINE_AUTO, mode=MODE_ECRIRE, company=company, user=user,
            lead=lead, mode_installation=mode, composition=composition))
        try:  # AGNR77 — LA règle d'AGNR49 au nouveau TTC ; refus ⇒ rien d'écrit
            rebaser_echeancier(cible, ttc_avant=ttc_avant)
        except EcheancierIncoherent as exc:
            raise RevisionVisiteError(str(exc), 'echeancier')
        if cree:
            # R6-N1 (suite) — la composition est faite (la visite l'a lue sans
            # calepinage, comme hier) : le calepinage de la V1 passe à la V+1
            # AVANT le rafraîchissement ci-dessous, quel que soit le contexte
            # transactionnel de l'appelant ; l'abonné du commit n'écrit rien.
            relier_calepinage_de_la_revision(devis, cible, user=user)
    appliquer(cible, IntentionDevis(
        origine=ORIGINE_AUTO, mode=MODE_RAFRAICHIR, company=company, user=user,
        lead=lead, mode_installation=mode, force_etudes=True))
    cible.refresh_from_db()
    alertes = [dict(a) for a in etude.get('alertes') or []
               if a.get('niveau') in ('alerte', 'bloquant')]
    logger.info('Devis C&I %s révisé après visite (%s)', cible.reference,
                'V+1' if cree else 'sur place')
    return {'devis': cible, 'cree': cree,
            'lignes_changees': _diff(avant, _photo_lignes(cible)),
            'mesures_utilisees': _mesures_utilisees(etude), 'alertes': alertes}
