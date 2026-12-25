"""MAJEUR1 — la pose que lit l'aperçu de l'écran de devis (``service.apercu_conception``).

La fiche du lead lit la conception rangée, calculée avec la pose de SON calepinage
(``service.relancer``). Un devis neuf ouvert depuis ce lead ne nomme aucun calepinage :
le serveur lit le même, par la même résolution (``calepinage_et_toit_du_lead``). La pose
fixe le nombre de panneaux et le module : dès que le vendeur en choisit d'autres, le
calcul suit SA saisie, sans la pose. Lecture seule."""

CODE_POSE_NON_SIMULEE = 'pose_pas_encore_simulee'
MESSAGE_POSE_NON_SIMULEE = ("La pose du calepinage de ce lead n'est pas encore simulée : ces chiffres sont "
                            "calculés sans elle.")


def calepinage_lu(lead, company, calepinage):
    """Le calepinage nommé par l'écran (déjà vérifié : ce lead, cette société), sinon le
    calepinage ouvert du lead, hors appel d'offres ; ``None`` sans lead enregistré."""
    if calepinage is not None:
        return calepinage
    from apps.ventes.conception.porte_calepinage import calepinage_et_toit_du_lead
    return calepinage_et_toit_du_lead(company, lead)[2]


def pose_a_lire(lead, company, calepinage, marche, imposes):
    """``(calepinage_id, imposes, souple)`` du calcul : le calepinage quand le matériel de
    l'écran est celui de sa pose (ou quand la pose ne fixe pas la taille : le compte de
    l'écran s'applique alors déjà), sinon ``None`` et la seule saisie du vendeur. Rien
    d'imposé : le matériel désigné à la main au calepinage, comme sur la fiche."""
    if calepinage is None:
        return None, imposes, False
    from apps.ventes.conception.moteur import pose_reelle
    from apps.ventes.conception.porte_calepinage import designations_du_calepinage

    if not imposes:
        designes = designations_du_calepinage(company, calepinage.pk, calepinage) or None
        return calepinage.pk, designes, designes is not None
    pose = pose_reelle(company, calepinage.pk, marche) if marche == 'residentiel' else None
    if pose is None or not (pose['a_la_main'] or pose['complete']):
        return calepinage.pk, imposes, False
    nombre, module = imposes.get('nb_panneaux'), imposes.get('panneau_produit_id')
    memes_panneaux = nombre is None or nombre == pose['nb_panneaux']
    de_la_pose = {pose['module_produit']} if pose.get('module_produit') else _modules_de_la_fiche(lead, company)
    if memes_panneaux and (module is None or not de_la_pose or module in de_la_pose):
        return calepinage.pk, imposes, False
    return None, imposes, False


def _modules_de_la_fiche(lead, company):
    """Pose sans module au catalogue : le module est celui que le moteur a choisi, lu sur la
    conception rangée du lead."""
    from apps.ventes.models import ConceptionLead

    version = (ConceptionLead.objects.filter(company=company, courante=True, lead_id=lead.pk)
               .only('valeurs').first() if lead.pk else None)
    valeurs = (version.valeurs if version is not None else None) or {}
    lus = {((table or {}).get('module_produit') or {}).get('valeur') for table in valeurs.values()}
    return lus - {None}


def sur_la_pose(resultat):
    """Les chiffres servis viennent-ils de la pose simulée du calepinage ?"""
    return resultat.pose_a_produire is not None and resultat.productible_pose is not None


def pose_non_simulee():
    """La supposition servie quand le calcul s'est fait sans la pose, pas encore simulée."""
    return {'code': CODE_POSE_NON_SIMULEE, 'champ': 'calepinage', 'valeur': None, 'source': 'defaut',
            'message': MESSAGE_POSE_NON_SIMULEE}
