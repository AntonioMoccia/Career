import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { LoginForm } from "@/components/forms";

export const metadata = { title: "Accedi" };

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return (
    <>
      <h1 className="h1 mb-4">Accedi</h1>
      <LoginForm />
      <p className="muted mt-4 text-center">
        Non hai un account?{" "}
        <Link className="text-indigo-600 hover:underline" href="/register">
          Registrati
        </Link>
      </p>
    </>
  );
}
