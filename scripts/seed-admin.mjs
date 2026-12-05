/**
 * Crée le premier compte administrateur si la table est vide.
 *
 * Variables : SUPABASE_URL, SUPABASE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD.
 * Optionnel : ADMIN_NOM, ADMIN_PRENOM.
 *
 *   node scripts/seed-admin.mjs
 */

import bcrypt from "bcryptjs";

const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_KEY;
const email = process.env.ADMIN_EMAIL?.trim();
const password = process.env.ADMIN_PASSWORD;
const nom = process.env.ADMIN_NOM?.trim() || "Admin";
const prenom = process.env.ADMIN_PRENOM?.trim() || "Ambassade";

if (!url || !key || !email || !password) {
  console.error("Definir SUPABASE_URL, SUPABASE_KEY, ADMIN_EMAIL et ADMIN_PASSWORD.");
  process.exit(1);
}

const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
  Prefer: "return=representation",
};

const comptes = await fetch(`${url}/rest/v1/utilisateurs?select=id&limit=1`, { headers });
if (!comptes.ok) {
  console.error("Lecture des comptes impossible :", await comptes.text());
  process.exit(1);
}
const dejaLa = await comptes.json();
if (Array.isArray(dejaLa) && dejaLa.length > 0) {
  console.log("Des comptes existent deja. Rien n'a ete cree.");
  process.exit(0);
}

const roles = await fetch(`${url}/rest/v1/roles?nom=eq.ADMINISTRATEUR&select=id&limit=1`, { headers });
const liste = await roles.json();
const roleId = Array.isArray(liste) ? liste[0]?.id : null;
if (!roleId) {
  console.error("Role administrateur introuvable. Appliquez d'abord migrations/0002_supabase_schema.sql.");
  process.exit(1);
}

const empreinte = await bcrypt.hash(password, 12);
const creation = await fetch(`${url}/rest/v1/utilisateurs`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    nom,
    prenom,
    email,
    mot_de_passe: empreinte,
    role_id: roleId,
    actif: 1,
  }),
});

if (!creation.ok) {
  console.error("Creation du compte impossible :", await creation.text());
  process.exit(1);
}

console.log(`Compte administrateur cree pour ${email}.`);
