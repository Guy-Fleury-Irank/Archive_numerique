(Le "Où on en est")

# Suivi des tâches
- [x] 1. Initialisation du projet (Next.js, Tailwind, Wrangler CLI)
- [x] 2. Création du schéma de base de données (D1) avec SQL
- [x] 3. Mise en place de l'authentification (JWT/D1-native)
- [x] 4. API CRUD pour les Utilisateurs et Rôles (Admin)
- [x] 5. API CRUD pour les Documents (Upload R2, métadonnées D1)
- [x] 6. Interface : Tableau de bord et formulaire d'archivage (2 clics)
- [x] 7. Interface : Moteur de recherche et filtres
- [x] 8. Logique de corbeille (rétention 2 mois)
- [x] 9. Mode PWA (Service Workers pour hors-ligne)

**Statut : 9/9 tâches terminées. L'application est fonctionnelle.**

## Correctifs (revue du 2026-12-04)

- Connexion JWT en HS256 (la signature EdDSA avec une clé texte échouait).
- Le middleware vérifie le jeton, plus seulement la présence du cookie.
- Liste, recherche, tableau de bord et corbeille utilisent la même colonne `est_supprime` et le même périmètre de confidentialité.
- Restauration réelle, purge au bout de 2 mois à l'ouverture de la corbeille, téléchargement du fichier.
- Les écrans envoient les paramètres attendus par l'API.
- Dossier virtuel optionnel à l'archivage.
- Route de test Supabase retirée (elle exposait des e-mails).

Non couvert : écran du journal d'audit, sauvegardes, édition d'un rôle déjà créé. Ces tables existent, il n'y a pas encore d'interface.