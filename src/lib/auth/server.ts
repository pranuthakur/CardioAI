import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";

export async function getCurrentUser() {
  let session;
  try {
    session = await auth.api.getSession({ headers: await headers() });
  } catch {
    // The auth provider error may contain SQL parameters including the
    // presented session token. Fail closed without propagating/logging it.
    return null;
  }
  if (!session) return null;
  return { id: session.user.id, name: session.user.name, email: session.user.email };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
