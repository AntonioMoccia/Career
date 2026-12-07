import { requireUser } from "@/lib/auth";
import { companyNames } from "@/lib/queries";
import { ApplicationForm, ImportForm } from "@/components/forms";

export const metadata = { title: "Nuova candidatura" };

export default async function NewApplicationPage() {
  const user = await requireUser();
  const names = await companyNames(user.id);
  return (
    <div className="space-y-4">
      <h1 className="h1">Nuova candidatura</h1>
      <div className="card">
        <h2 className="h2 mb-3">Dal link dell&apos;annuncio</h2>
        <ImportForm />
      </div>
      <div className="card">
        <h2 className="h2 mb-3">A mano</h2>
        <ApplicationForm companies={names} />
      </div>
    </div>
  );
}
