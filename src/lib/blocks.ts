import { createClient } from "@supabase/supabase-js";

/**
 * Les personnes que je bloque ou qui me bloquent. Lu hors RLS : la table ne
 * montre a chacun que ses propres blocages. Ne jamais rendre cette liste au
 * navigateur, elle dirait a quelqu'un qu'il est bloque.
 */
export async function blockedEitherWay(userId: string): Promise<Set<string>> {
  const { data, error } = await createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
    .from("user_blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
  if (error) throw error;
  return new Set((data ?? []).map((row) => (row.blocker_id === userId ? row.blocked_id : row.blocker_id) as string));
}
