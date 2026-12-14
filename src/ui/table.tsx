import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "./cn";

export function Table({ children, className, caption }: { children: ReactNode; className?: string; caption?: string }) {
  return (
    <div className={cn("relative overflow-x-auto rounded-lg border border-line", className)}>
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">{caption && <caption className="sr-only">{caption}</caption>}{children}</table>
    </div>
  );
}
export const THead = ({ children }: { children: ReactNode }) => <thead className="bg-surface-2 text-[12px] font-semibold text-muted"><tr>{children}</tr></thead>;
export const Th = ({ className, ...p }: ThHTMLAttributes<HTMLTableCellElement>) => <th scope="col" className={cn("px-3 py-2.5 font-semibold", className)} {...p} />;
export const Tr = ({ className, ...p }: HTMLAttributes<HTMLTableRowElement>) => <tr className={cn("border-t border-line-soft hover:bg-white/[0.03]", className)} {...p} />;
export const Td = ({ className, ...p }: TdHTMLAttributes<HTMLTableCellElement>) => <td className={cn("px-3 py-2.5 align-middle", className)} {...p} />;
