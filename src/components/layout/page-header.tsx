import * as React from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm leading-6 text-slate-600 sm:text-base dark:text-slate-300">{description}</p>
        )}
      </div>
      {children && <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">{children}</div>}
    </div>
  );
}
