import { ArrowLeft, Check, Globe, ListVideo, LogIn, LogOut, Plus, Search, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getUserAvatar, getUserName, useAuth } from "@/hooks/useAuth";
import { getMyChannelProfile } from "@/lib/channel-profile.functions";
import { NotificationsBell } from "@/components/vodsters/NotificationsBell";
import { useI18n, type Lang } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Switch } from "@/components/ui/switch";
import logoAsset from "@/assets/website-logo-mvp.png.asset.json";
import blackLogoAsset from "@/assets/website-logo-black-mvp.png.asset.json";

const LANGUAGES: { value: Lang; label: string }[] = [
  { value: "en", label: "English (EN)" },
  { value: "es", label: "Español (ES)" },
];

function LanguageSubMenu() {
  const { lang, setLang, t } = useI18n();
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Globe className="mr-2 size-4" />
        {t("top.language")}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {LANGUAGES.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onSelect={() => setLang(option.value)}
            className="justify-between"
          >
            {option.label}
            {lang === option.value && <Check className="ml-2 size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

function WhiteModeMenuItem() {
  const { whiteMode, setWhiteMode } = useTheme();
  const { t } = useI18n();

  return (
    <DropdownMenuItem
      onSelect={(event) => {
        event.preventDefault();
        setWhiteMode(!whiteMode);
      }}
      className="justify-between gap-3"
    >
      <span>{t("top.whiteMode")}</span>
      <span className="ml-auto text-xs font-medium text-muted-foreground">
        {whiteMode ? t("top.on") : t("top.off")}
      </span>
      <Switch
        checked={whiteMode}
        onCheckedChange={setWhiteMode}
        onClick={(event) => event.stopPropagation()}
        aria-label={t("top.whiteMode")}
      />
    </DropdownMenuItem>
  );
}

export function TopBar({
  onUpload,
  onSignIn,
  mobileNav,
}: {
  onUpload: () => void;
  onSignIn?: () => void;
  mobileNav?: React.ReactNode;
}) {
  const { user, isAuthenticated, signOut } = useAuth();
  const { t } = useI18n();
  const googleAvatar = getUserAvatar(user);
  const name = getUserName(user);
  const { data: myProfile } = useQuery({
    queryKey: ["my-channel-profile"],
    queryFn: () => getMyChannelProfile(),
    enabled: isAuthenticated,
  });
  const avatar = myProfile?.avatarUrl ?? googleAvatar;
  const displayName = myProfile?.displayName ?? name;

  const navigate = useNavigate();
  const urlQuery = useSearch({ strict: false }) as { q?: string };
  const [query, setQuery] = useState(urlQuery.q ?? "");
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setMobileSearchOpen(false);
    void navigate({ to: "/search", search: { q: trimmed } });
  };

  return (
    <header className="sticky top-0 z-40 flex h-16 w-full max-w-full items-center gap-2 bg-background px-2 sm:gap-3 sm:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2 md:flex-none">
        {mobileNav}
        <Link to="/" state={() => ({ homeVisit: Math.random() }) as never} className="flex min-w-0 items-center">
          <img
            src={logoAsset.url}
            alt="Vodsters"
            width={218}
            height={50}
            className="ml-1 h-7 w-auto min-w-0 max-w-full object-contain object-left sm:ml-2 sm:h-11 white:hidden"
          />
          <img
            src={blackLogoAsset.url}
            alt="Vodsters"
            width={880}
            height={364}
            className="ml-1 hidden h-7 w-auto min-w-0 max-w-full object-contain object-left sm:ml-2 sm:h-11 white:block"
          />
        </Link>
      </div>

      <div className="mx-auto hidden w-full max-w-xl items-center md:flex">
        <form
          className="flex w-full items-center gap-3 rounded-full border border-border bg-surface px-4 py-2 focus-within:border-ring"
          onSubmit={submitSearch}
        >
          <button
            type="submit"
            aria-label={t("top.search")}
            className="grid shrink-0 place-items-center text-muted-foreground transition-colors hover:text-foreground"
          >
            <Search className="size-4" />
          </button>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("top.searchPlaceholder")}
            aria-label={t("top.searchAria")}
            className="w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          
        </form>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-2">
        <button
          type="button"
          aria-label={t("top.search")}
          onClick={() => setMobileSearchOpen(true)}
          className="grid size-9 place-items-center rounded-full text-foreground transition-colors hover:bg-surface md:hidden"
        >
          <Search className="size-5" />
        </button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setWelcomeOpen(true)}
          className="h-9 rounded-full px-2.5 text-sm font-medium sm:px-3"
        >
          <span className="hidden sm:inline">{t("top.whatIsVodsters")}</span>
          <span className="sm:hidden">{t("top.aboutShort")}</span>
        </Button>
        <Button variant="upload" size="sm" onClick={onUpload} className="max-sm:size-9 max-sm:px-0">
          <Plus className="size-4" />
          <span className="hidden sm:inline">{t("top.upload")}</span>
        </Button>
        <NotificationsBell onSignIn={onSignIn} />


        {isAuthenticated ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t("top.accountMenu")}
                className="grid size-9 place-items-center overflow-hidden rounded-full bg-secondary text-secondary-foreground transition-colors hover:bg-accent"
              >
                {avatar ? (
                  <img
                    src={avatar}
                    alt={displayName}
                    width={36}
                    height={36}
                    referrerPolicy="no-referrer"
                    className="size-9 object-cover"
                  />
                ) : (
                  <span className="text-sm font-semibold">{displayName.charAt(0).toUpperCase()}</span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="truncate">{displayName}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link
                  to="/channel/$name"
                  params={{ name: myProfile ? `@${myProfile.handle}` : getUserName(user) }}
                  search={{}}
                >
                  <User className="mr-2 size-4" />
                  {t("top.myChannel")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/your-videos" search={{}}>
                  <ListVideo className="mr-2 size-4" />
                  {t("top.myVideos")}
                </Link>
              </DropdownMenuItem>
              <WhiteModeMenuItem />
              <LanguageSubMenu />
              <DropdownMenuItem onClick={() => void signOut()}>
                <LogOut className="mr-2 size-4" />
                {t("common.logOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t("top.accountMenu")}
                className="grid size-9 place-items-center rounded-full bg-secondary text-secondary-foreground transition-colors hover:bg-accent"
              >
                <User className="size-5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={onSignIn}>
                <LogIn className="mr-2 size-4" />
                {t("common.signIn")}
              </DropdownMenuItem>
              <WhiteModeMenuItem />
              <LanguageSubMenu />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {mobileSearchOpen && (
        <div className="absolute inset-0 z-50 flex items-center gap-2 bg-background px-2 md:hidden">
          <button
            type="button"
            aria-label={t("top.closeSearch")}
            onClick={() => setMobileSearchOpen(false)}
            className="grid size-10 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-surface"
          >
            <ArrowLeft className="size-5" />
          </button>
          <form
            className="flex min-w-0 flex-1 items-center gap-3 rounded-full border border-border bg-surface px-4 py-2 focus-within:border-ring"
            onSubmit={submitSearch}
          >
            <input
              type="search"
              autoFocus
              enterKeyHint="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setMobileSearchOpen(false);
              }}
              placeholder={t("top.searchPlaceholder")}
              aria-label={t("top.searchAria")}
              className="w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              aria-label={t("top.search")}
              className="grid shrink-0 place-items-center text-muted-foreground transition-colors hover:text-foreground"
            >
              <Search className="size-4" />
            </button>
          </form>
        </div>
      )}

      <Dialog open={welcomeOpen} onOpenChange={setWelcomeOpen}>
        <DialogContent className="max-w-xl gap-6 border-border bg-surface p-0 text-foreground">
          <DialogHeader className="px-6 pt-6 text-left">
            <DialogTitle className="text-xl font-semibold">{t("welcome.title")}</DialogTitle>
            <DialogDescription className="sr-only">{t("welcome.srDescription")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-6 text-sm leading-relaxed text-foreground">
            <p>{t("welcome.p1")}</p>
            <p>{t("welcome.p2")}</p>
            <p>{t("welcome.p3")}</p>
            <p>{t("welcome.p4")}</p>
            <p>
              {t("welcome.discord")}{" "}
              <a
                href="https://discord.gg/hWxAScRMtr"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2 transition-colors hover:opacity-80"
              >
                https://discord.gg/hWxAScRMtr
              </a>
            </p>
            <p className="text-right text-muted-foreground">{t("welcome.signature")}</p>
          </div>

          <div className="border-t border-border px-6 py-5 text-sm leading-relaxed text-foreground">
            <p>{t("welcome.contact")}</p>
            <p className="mt-1">santiago@vodsters.com</p>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
