import { WalletCards } from "lucide-react";

export function BrandHeader({ subtitle }: { subtitle: string }) {
  return (
    <div className="bg-hero text-hero-foreground rounded-b-[32px] px-6 pt-[calc(3.5rem+env(safe-area-inset-top))] pb-14">
      <div className="mx-auto max-w-sm">
        <div className="flex size-13 items-center justify-center rounded-2xl bg-white/15">
          <WalletCards className="size-7" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-[32px] font-bold tracking-tight">Moneyhub</h1>
        <p className="mt-1.5 text-[15px] leading-snug opacity-90">{subtitle}</p>
      </div>
    </div>
  );
}
