import { ChevronDown, ChevronRight, ChevronUp, History, Home, LayoutList } from "lucide-react";
import { Link, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { listMySubscriptions } from "@/lib/subscriptions.functions";
import { PODCAST_CATEGORIES, categoryLabel } from "@/lib/categories";
import { useI18n } from "@/lib/i18n";
const avatarFallback = "/images/avatar-1.jpg";

const INITIAL_CATEGORY_COUNT = 8;
const INITIAL_SUBSCRIPTION_COUNT = 7;

export function SideNav({ open }: { open: boolean }) {
  return (
    <aside
      className={`${open ? "flex" : "hidden"} sticky top-16 h-[calc(100vh-4rem)] self-start scrollbar-slim w-60 shrink-0 flex-col gap-1 overflow-y-auto bg-sidebar px-3 py-4 text-sidebar-foreground lg:flex`}
    >
      <SideNavContent />
    </aside>
  );
}

/** Sidebar that hides below lg; pair with <MobileNavTrigger /> on the page. */
export function ResponsiveSideNav() {
  return (
    <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-56 shrink-0 self-start flex-col gap-1 overflow-y-auto bg-sidebar px-3 py-4 text-sidebar-foreground scrollbar-slim md:flex xl:w-60">
      <SideNavContent />
    </aside>
  );
}

export function SideNavContent({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const { isAuthenticated, loading } = useAuth();
  const { t, lang } = useI18n();
  const fetchSubscriptions = useServerFn(listMySubscriptions);
  const { data: subscriptions } = useQuery({
    queryKey: ["my-subscriptions"],
    queryFn: () => fetchSubscriptions(),
    enabled: !loading && isAuthenticated,
    retry: false,
  });
  const followed = subscriptions ?? [];
  const search = useSearch({ strict: false }) as { category?: string } | undefined;
  const activeCategory = search?.category;
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [showAllSubscriptions, setShowAllSubscriptions] = useState(false);
  const visibleSubscriptions = showAllSubscriptions
    ? followed
    : followed.slice(0, INITIAL_SUBSCRIPTION_COUNT);
  const visibleCategories = showAllCategories
    ? PODCAST_CATEGORIES
    : PODCAST_CATEGORIES.slice(0, INITIAL_CATEGORY_COUNT);

  return (
    <div className="flex min-h-full flex-col gap-1">
      <nav className="flex flex-col gap-1">
        <NavItem
          to="/"
          icon={<Home className="size-5" />}
          label={t("nav.home")}
          onNavigate={onNavigate}
        />
        <NavItem
          to="/history"
          icon={<History className="size-5" />}
          label={t("nav.history")}
          onNavigate={onNavigate}
        />
      </nav>

      {isAuthenticated && followed.length > 0 && (
        <>
          <hr className="my-4 border-sidebar-border" />

          <Link
            to="/subscriptions"
            onClick={onNavigate}
            className="mb-1 flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 transition-colors hover:bg-sidebar-accent"
          >
            <h2 className="font-display text-base font-semibold">{t("nav.subscriptions")}</h2>
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
          <ul className="flex flex-col gap-0.5">
            {visibleSubscriptions.map((p) => (
              <li key={p.creatorId}>
                <Link
                  to="/channel/$name"
                  params={{
                    name: p.channelHandle ? `@${p.channelHandle}` : encodeURIComponent(p.channelName),
                  }}
                  onClick={onNavigate}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-sidebar-accent"
                >
                  <img
                    src={p.channelAvatar ?? avatarFallback}
                    alt={p.channelName}
                    loading="lazy"
                    width={512}
                    height={512}
                    className="size-7 shrink-0 rounded-full object-cover"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">{p.channelName}</span>
                </Link>
              </li>
            ))}
            {followed.length > INITIAL_SUBSCRIPTION_COUNT && (
              <li>
                <button
                  type="button"
                  onClick={() => setShowAllSubscriptions((v) => !v)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                >
                  {showAllSubscriptions ? (
                    <ChevronUp className="size-4" />
                  ) : (
                    <ChevronDown className="size-4" />
                  )}
                  {showAllSubscriptions ? t("common.showLess") : t("common.showMore")}
                </button>
              </li>
            )}
          </ul>
        </>
      )}

      <hr className="my-4 border-sidebar-border" />

      <div className="flex items-center gap-2 px-3 pb-2">
        <LayoutList className="size-5 text-muted-foreground" />
        <h2 className="font-display text-base font-semibold">{t("nav.explore")}</h2>
      </div>
      <ul className="flex flex-col gap-0.5">
        {visibleCategories.map((cat) => {
          const active = activeCategory === cat;
          return (
            <li key={cat}>
              <Link
                to="/"
                search={{ category: cat }}
                state={() => ({ homeVisit: Math.random() }) as never}
                onClick={onNavigate}
                className={`block rounded-lg px-3 py-1.5 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground ${
                  active
                    ? "bg-sidebar-accent font-semibold text-sidebar-foreground"
                    : "text-muted-foreground"
                }`}
              >
                {categoryLabel(cat, lang)}
              </Link>
            </li>
          );
        })}
        {PODCAST_CATEGORIES.length > INITIAL_CATEGORY_COUNT && (
          <li>
            <button
              type="button"
              onClick={() => setShowAllCategories((v) => !v)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              {showAllCategories ? (
                <ChevronUp className="size-4" />
              ) : (
                <ChevronDown className="size-4" />
              )}
              {showAllCategories ? t("common.showLess") : t("common.showMore")}
            </button>
          </li>
        )}
      </ul>

      <div className="sticky bottom-0 z-10 mt-auto border-t border-sidebar-border bg-sidebar pt-4">
        <nav className="mt-2 flex flex-col items-start gap-1 px-3 text-sm text-muted-foreground">
          <Link
            to="/privacy"
            onClick={onNavigate}
            className="transition-colors hover:text-sidebar-foreground"
          >
            {t("footer.privacy")}
          </Link>
          <Link
            to="/terms"
            onClick={onNavigate}
            className="transition-colors hover:text-sidebar-foreground"
          >
            {t("footer.terms")}
          </Link>
        </nav>
        <div className="mt-2 px-3 text-xs leading-5 text-muted-foreground">
          <p>&copy; {new Date().getFullYear()} Vodsters.</p>
          <p>All rights reserved.</p>
        </div>
      </div>
    </div>
  );
}

function NavItem({
  icon,
  label,
  to,
  onNavigate,
}: {
  icon: React.ReactNode;
  label: string;
  to?: string;
  onNavigate?: (() => void) | undefined;
}) {
  const className = `flex items-center gap-4 rounded-lg px-3 py-2.5 text-base transition-colors hover:bg-sidebar-accent`;
  if (to) {
    return (
      <Link
        to={to}
        // A fresh state gives each click its own history entry (new home order).
        state={() => ({ homeVisit: Math.random() }) as never}
        onClick={onNavigate}
        className={className}
        activeOptions={{ exact: true }}
        activeProps={{ className: `${className} bg-sidebar-accent font-semibold` }}
      >
        {icon}
        {label}
      </Link>
    );
  }
  return (
    <button type="button" className={className}>
      {icon}
      {label}
    </button>
  );
}
