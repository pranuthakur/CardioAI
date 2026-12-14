import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ResultsView } from "@/features/results/results-view";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Results",
  description: "Heart disease risk prediction output from the CardioAI model.",
};
export const instant = false;

export default async function ResultsPage() {
  await requireUser();
  return (
    <div>
      <PageHeader
        title="Prediction Results"
        description="Model output for your most recent assessment. Results are estimates for education only."
      />
      <ResultsView />
    </div>
  );
}
