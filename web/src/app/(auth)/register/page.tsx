import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { RegisterForm } from "@/components/forms";

export const metadata = { title: "Registrati" };

export default async function RegisterPage() {
  if (await getUser()) redirect("/");
  return (
    <>
      <h1 className="h1 mb-4">Crea il tuo account</h1>
      <RegisterForm />
      <p className="muted mt-4 text-center">
        Hai già un account?{" "}
        <Link className="text-indigo-600 hover:underline" href="/login">
          Accedi
        </Link>
      </p>
    </>
  );
}
