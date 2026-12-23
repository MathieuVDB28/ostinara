import AuthLayout from "@/app/(auth)/layout";

/** Le meme cadre que la connexion : c'est l'etape d'avant. */
export default function InvitationLayout({ children }: { children: React.ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}
