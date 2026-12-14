import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { HistoryPanel } from "@/features/history/history-panel";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Assessment History",
  description: "Past CardioAI risk assessments.",
};
export const instant = false;

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ record?: string }>;
}) {
  await requireUser();
  const { record } = await searchParams;
  return (
    <div>
      <PageHeader
        title="Assessment History"
        description="A record of your previous assessments and their outcomes."
      />
      <HistoryPanel recordId={typeof record === "string" && record ? record : undefined} />
    </div>
  );
}
