import { useQuery } from "@tanstack/react-query";
import founderBadge from "@/assets/founder-badge.png.asset.json";
import verifiedBadge from "@/assets/verified-badge.png.asset.json";
import { BADGE_ORDER, listAllBadges, type BadgeKind } from "@/lib/badges.functions";
import { cn } from "@/lib/utils";

const BADGE_META: Record<BadgeKind, { src: string; label: string }> = {
  founder: { src: founderBadge.url, label: "Founder" },
  verified: { src: verifiedBadge.url, label: "Verified" },
};

/** Shared cache of every granted badge, keyed by user id. */
export function useBadges() {
  const query = useQuery({
    queryKey: ["user-badges"],
    queryFn: () => listAllBadges(),
    staleTime: 5 * 60 * 1000,
  });
  return query.data ?? {};
}

export function BadgeIcons({
  badges,
  size = 14,
  className,
}: {
  badges: BadgeKind[];
  size?: number;
  className?: string | undefined;
}) {

  const ordered = BADGE_ORDER.filter((b) => badges.includes(b));
  if (ordered.length === 0) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)}>
      {ordered.map((badge) => (
        <img
          key={badge}
          src={BADGE_META[badge].src}
          alt={`${BADGE_META[badge].label} badge`}
          title={`${BADGE_META[badge].label}`}
          width={size}
          height={size}
          style={{ width: size, height: size }}
          className="inline-block object-contain"
        />
      ))}
    </span>
  );
}

/** Badges for a single user, fetched from the shared public badge cache. */
export function NameBadges({
  userId,
  size = 14,
  className,
}: {
  userId?: string | null | undefined;
  size?: number;
  className?: string | undefined;
}) {

  const badges = useBadges();
  if (!userId) return null;
  return <BadgeIcons badges={badges[userId] ?? []} size={size} className={className} />;
}
