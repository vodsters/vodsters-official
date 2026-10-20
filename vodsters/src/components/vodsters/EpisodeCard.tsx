import { Link } from "@tanstack/react-router";
import type { Episode } from "@/data/podcasts";
import { NameBadges } from "@/components/vodsters/NameBadges";

export function EpisodeCard({ episode }: { episode: Episode }) {
  return (
    <div className="group flex flex-col gap-2 text-left">
      <Link
        to="/watch/$id"
        params={{ id: episode.id }}
        className="relative block overflow-hidden bg-surface"
      >
        {episode.thumbnail ? (
          <img
            src={episode.thumbnail}
            alt={episode.title}
            loading="lazy"
            width={1024}
            height={576}
            className="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="aspect-video w-full bg-secondary" />
        )}
        {episode.duration && (
          <span className="absolute right-1.5 bottom-1.5 rounded-[4px] bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
            {episode.duration}
          </span>
        )}
      </Link>
      <Link to="/watch/$id" params={{ id: episode.id }}>
        <h3 className="line-clamp-2 text-sm leading-snug font-semibold text-foreground">
          {episode.title}
        </h3>
      </Link>
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <Link
          to="/channel/$name"
          params={{ name: episode.channelHandle ? `@${episode.channelHandle}` : episode.channel }}
          className="truncate hover:text-foreground"
        >
          {episode.channel}
        </Link>
        <NameBadges userId={episode.creatorId} size={13} />
      </div>
      <p className="text-xs text-muted-foreground">
        {episode.views} • {episode.posted}
      </p>
    </div>
  );
}
