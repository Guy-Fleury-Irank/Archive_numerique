/**
 * Endpoint de test de connexion Supabase (/api/test/supabase).
 */

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET() {
  try {
    const supabase = createClient(
      process.env.SUPABASE_URL ?? "",
      process.env.SUPABASE_KEY ?? ""
    );

    // Test de connexion simple
    const { data, error } = await supabase.from("utilisateurs").select("id, email").limit(1);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message });
    }

    return NextResponse.json({
      ok: true,
      data,
      supabase_url: process.env.SUPABASE_URL,
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      error: err instanceof Error ? err.message : "unknown",
    });
  }
}
