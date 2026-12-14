import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/server";
import { getDb } from "@/db";
import { user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { AccountSettings } from "@/components/account/account-settings";

export const metadata: Metadata = { title: "Account" };
export const instant = false;

export default async function AccountPage() {
  const user = await requireUser();
  const database = getDb();
  if (!database) throw new Error("Account storage is unavailable.");
  const rows = await database.select({ createdAt: userTable.createdAt }).from(userTable).where(eq(userTable.id, user.id)).limit(1);
  if (!rows[0]) return null;
  return <AccountSettings initialUser={{ name: user.name, email: user.email, createdAt: rows[0].createdAt.toISOString() }} />;
}
