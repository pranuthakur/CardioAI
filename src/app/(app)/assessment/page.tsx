import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Disclaimer } from "@/components/layout/disclaimer";
import { AssessmentForm } from "@/features/assessment/assessment-form";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Risk Assessment",
  description: "Enter structured health inputs for a heart disease risk evaluation.",
};
export const instant = false;

export default async function AssessmentPage() {
  await requireUser();
  return (
    <div>
      <PageHeader
        title="Risk Assessment"
        description="Enter your health measurements below. All fields are required unless marked optional, and values are validated before submission."
      />
      <Disclaimer variant="banner" />
      <AssessmentForm />
      <Card className="mt-6">
        <CardContent className="p-4 text-xs leading-relaxed text-slate-500">
          Only enter real measurements you are comfortable sharing. Do not enter data for
          another person without their knowledge. See{" "}
          <a href="/privacy" className="font-medium text-brand-700 underline-offset-2 hover:underline">
            Privacy &amp; Safety
          </a>{" "}
          for how this data is handled.
        </CardContent>
      </Card>
    </div>
  );
}
