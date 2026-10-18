import { Menu } from "lucide-react";
import { useState } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { SideNavContent } from "@/components/vodsters/SideNav";
import { useI18n } from "@/lib/i18n";

/** Hamburger menu that opens the sidebar as a drawer on mobile (hidden from md up). */
export function MobileNavTrigger({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={t("nav.openMenu")}
          className={`inline-flex size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface md:hidden ${className ?? ""}`}
        >
          <Menu className="size-6" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="scrollbar-slim w-72 overflow-y-auto bg-sidebar p-3 pt-10 text-sidebar-foreground"
      >
        <SideNavContent onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
