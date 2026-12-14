import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-md text-center">
        <CardContent className="space-y-4 p-10">
          <p className="text-5xl font-extrabold text-brand-700">404</p>
          <h1 className="text-xl font-semibold text-brand-950">Page not found</h1>
          <p className="text-sm text-slate-600">
            The page you&apos;re looking for doesn&apos;t exist or has been moved.
          </p>
          <Link href="/" className={buttonVariants()}>
            Back to CardioAI
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
