import { Clock } from "lucide-react";
import Link from "next/link";
import { buttonClass, EmptyState } from "@/ui";

/** Shown in real mode wherever the real API has nothing to offer yet. */
export function FeatureSoon({ name }: { name: string }) {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16" data-testid="coming-soon-feature">
      <h1 className="mb-6 text-center text-[32px] font-bold leading-tight tracking-[-1px]">{name}</h1>
      <EmptyState icon={<Clock className="size-8" />} title="This feature is coming soon" action={<Link href="/" className={buttonClass()}>Back to home</Link>}>
        {name} is not available yet. You can keep browsing the catalogue.
      </EmptyState>
    </div>
  );
}
