import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export default async function HomePage() {
  const store = await cookies();
  if (store.get("access_token")?.value) {
    redirect("/dashboard");
  }
  redirect("/login");
}
