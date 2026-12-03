/**
 * Page d'accueil — redirection vers le tableau de bord.
 *
 * La page d'accueil initiale a été déplacée vers /dashboard.
 * Cette page redirige automatiquement les visiteurs vers le tableau de bord.
 */

import { redirect } from "next/navigation";

export default function Page() {
  redirect("/dashboard");
}
