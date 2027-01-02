import { Clock } from "lucide-react";
import Link from "next/link";
import { buttonClass, EmptyState } from "@/ui";

/** Shown in real mode wherever the real API has nothing to offer yet. */
export function FeatureSoon({ name }: { name: string }) {
  return (
    <div className="w-full px-4 pb-16 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5" data-testid="coming-soon-feature">
      <h1 className="mb-6 text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">{name}</h1>
      <div className="max-w-xl">
      <EmptyState icon={<Clock className="size-8" />} title="This feature is coming soon" action={<Link href="/" className={buttonClass()}>Back to home</Link>}>
        {name} is not available yet. You can keep browsing the catalogue.
      </EmptyState>
      </div>
    </div>
  );
}
