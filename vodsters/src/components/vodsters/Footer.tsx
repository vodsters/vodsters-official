import { Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-border bg-background px-4 py-6 sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 sm:flex-row">
        <p className="text-sm text-muted-foreground">
          &copy; {new Date().getFullYear()} {t("footer.rights")}
        </p>
        <nav className="flex items-center gap-4 text-sm text-muted-foreground">
          <Link
            to="/privacy"
            className="transition-colors hover:text-foreground"
            activeProps={{ className: "text-foreground" }}
          >
            {t("footer.privacy")}
          </Link>
          <Link
            to="/terms"
            className="transition-colors hover:text-foreground"
            activeProps={{ className: "text-foreground" }}
          >
            {t("footer.terms")}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
