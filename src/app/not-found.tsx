import { NotFoundContent } from "@/components/layout/not-found-content";

/** Une adresse qui n'existe pas, ou `notFound()` hors de l'app. */
export default function NotFound() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl">
      <NotFoundContent />
    </main>
  );
}
