import thumb1 from "@/assets/thumb-1.jpg";
import thumb2 from "@/assets/thumb-2.jpg";
import thumb3 from "@/assets/thumb-3.jpg";
import thumb4 from "@/assets/thumb-4.jpg";
import thumb5 from "@/assets/thumb-5.jpg";
import thumb6 from "@/assets/thumb-6.jpg";
import thumb7 from "@/assets/thumb-7.jpg";
import avatar1 from "@/assets/avatar-1.jpg";
import avatar2 from "@/assets/avatar-2.jpg";
import avatar3 from "@/assets/avatar-3.jpg";
import avatar4 from "@/assets/avatar-4.jpg";
import avatar5 from "@/assets/avatar-5.jpg";
import avatar6 from "@/assets/avatar-6.jpg";

export type Episode = {
  id: string;
  title: string;
  channel: string;
  channelHandle?: string | null;
  creatorId?: string | null;
  verified: boolean;
  views: string;
  posted: string;
  duration: string;
  thumbnail: string;
};

export type Podcaster = {
  id: string;
  name: string;
  avatar: string;
  hasNew: boolean;
};

export const podcasters: Podcaster[] = [
  { id: "chris", name: "Chris Williamson", avatar: avatar1, hasNew: true },
  { id: "jay", name: "Jay Shetty Podcast", avatar: avatar2, hasNew: false },
  { id: "mel", name: "Mel Robbins", avatar: avatar3, hasNew: false },
  { id: "jre", name: "PowerfulJRE", avatar: avatar4, hasNew: false },
  { id: "theo", name: "Theo Von", avatar: avatar5, hasNew: false },
  { id: "stoic", name: "Daily Stoic", avatar: avatar6, hasNew: true },
];

export const episodes: Episode[] = [
  {
    id: "e1",
    title: "Top Doctor Drops Health Bombshell | The Daily Beast Podcast",
    channel: "Sunny",
    verified: true,
    views: "233,339 views",
    duration: "1:18:04",
    posted: "5 days ago",
    thumbnail: thumb1,
  },
  {
    id: "e2",
    title: "Locked Out with Jake Johnson | Soder Podcast | EP 143",
    channel: "KyoukuNaKira",
    verified: true,
    views: "3,712,354 views",
    duration: "52:41",
    posted: "2 years ago",
    thumbnail: thumb3,
  },
  {
    id: "e3",
    title: "Do Hard Things - Podcast",
    channel: "Bert Porter",
    verified: false,
    views: "4,539,438 views",
    duration: "1:05:23",
    posted: "3 years ago",
    thumbnail: thumb2,
  },
  {
    id: "e4",
    title: "LOVING YOURSELF: SELF-LOVE & VALIDATION | NOT SORRY POD…",
    channel: "Typhlosion4President",
    verified: false,
    views: "430,151 views",
    duration: "47:12",
    posted: "3 days ago",
    thumbnail: thumb4,
  },
  {
    id: "e5",
    title: "Stavros Halkias: 'I Don't Want the President on My Podcast'",
    channel: "ToonFirst.com",
    verified: false,
    views: "4,691,747 views",
    duration: "59:30",
    posted: "8 months ago",
    thumbnail: thumb6,
  },
  {
    id: "e6",
    title: "Trick Of All Trades: Chasing Growth, Not Clout",
    channel: "Alan Becker",
    verified: true,
    views: "23,741,742 views",
    duration: "1:42:15",
    posted: "2 months ago",
    thumbnail: thumb5,
  },
  {
    id: "e7",
    title: "I'm Begging You To Allow Yourself To Become Wealthy",
    channel: "CarltonTheRedHoodieBoy",
    verified: false,
    views: "8,579,438 views",
    duration: "38:56",
    posted: "3 years ago",
    thumbnail: thumb4,
  },
  {
    id: "e8",
    title: "(NEW!) The Emergency Interview Before The Verdict Arrives …",
    channel: "packattack04082",
    verified: true,
    views: "161,771 views",
    duration: "1:10:47",
    posted: "5 days ago",
    thumbnail: thumb5,
  },
  {
    id: "e9",
    title: "I've Waited Until Now To Tell The Whole Truth (Custody…)",
    channel: "AFGuidesHD",
    verified: true,
    views: "179,203 views",
    duration: "44:09",
    posted: "1 year ago",
    thumbnail: thumb7,
  },
  {
    id: "e10",
    title: "Our Most Requested Guest… | Shut Up I'm Talking Podcast EP. 101",
    channel: "Just For Fun",
    verified: false,
    views: "8,947,126 views",
    duration: "58:22",
    posted: "8 months ago",
    thumbnail: thumb6,
  },
  {
    id: "e11",
    title: "How A Global Network Operates | Aimen Dean | FO550",
    channel: "Markiplier",
    verified: true,
    views: "824,312 views",
    duration: "1:26:34",
    posted: "2 years ago",
    thumbnail: thumb2,
  },
  {
    id: "e12",
    title: "If You Feel Overwhelmed, Stressed, or Stuck, Listen to This",
    channel: "Ricardo Cruz Torres",
    verified: true,
    views: "3,762,408 views",
    duration: "49:51",
    posted: "9 months ago",
    thumbnail: thumb7,
  },
  {
    id: "e13",
    title: "The 2-Hour Rule That Changed How I Work Forever",
    channel: "Deep Dive",
    verified: true,
    views: "1,204,556 views",
    duration: "1:02:18",
    posted: "2 weeks ago",
    thumbnail: thumb1,
  },
  {
    id: "e14",
    title: "We Interviewed a Astronaut About Sleeping in Space",
    channel: "The Midnight Mic",
    verified: false,
    views: "956,011 views",
    duration: "55:47",
    posted: "1 week ago",
    thumbnail: thumb3,
  },
  {
    id: "e15",
    title: "Why Nobody Trusts the News Anymore | Full Conversation",
    channel: "Modern Wisdom",
    verified: true,
    views: "6,318,902 views",
    duration: "1:34:22",
    posted: "4 days ago",
    thumbnail: thumb5,
  },
  {
    id: "e16",
    title: "I Tried Monastic Silence for 30 Days. Here's What Happened",
    channel: "Daily Stoic",
    verified: true,
    views: "2,487,330 views",
    duration: "41:05",
    posted: "3 weeks ago",
    thumbnail: thumb6,
  },
  {
    id: "e17",
    title: "The Comedy Special That Almost Never Aired",
    channel: "The Laugh Track",
    verified: false,
    views: "712,845 views",
    duration: "1:11:39",
    posted: "6 days ago",
    thumbnail: thumb4,
  },
  {
    id: "e18",
    title: "Training Like an Olympian for 90 Days | Episode 88",
    channel: "Huberman Lab",
    verified: true,
    views: "9,102,664 views",
    duration: "2:07:54",
    posted: "1 month ago",
    thumbnail: thumb2,
  },
  {
    id: "e19",
    title: "How to Build a Business With Zero Investors",
    channel: "The Tim Ferriss Show",
    verified: true,
    views: "1,845,219 views",
    duration: "58:12",
    posted: "5 days ago",
    thumbnail: thumb7,
  },
  {
    id: "e20",
    title: "AI, Consciousness, and the Future of Humanity",
    channel: "Lex Fridman Podcast",
    verified: true,
    views: "12,530,781 views",
    duration: "3:15:40",
    posted: "2 days ago",
    thumbnail: thumb6,
  },
];


export type MyPodcast = {
  id: string;
  title: string;
  thumbnail: string;
  duration: string;
  visibility: "Public" | "Unlisted" | "Private";
  date: string;
  views: number;
  comments: number;
};

export const myPodcasts: MyPodcast[] = [
  {
    id: "m1",
    title: "Join vodsters.com waitlist!",
    thumbnail: thumb1,
    duration: "1:47",
    visibility: "Unlisted",
    date: "Aug 26, 2026",
    views: 6,
    comments: 0,
  },
  {
    id: "m2",
    title: "Cómo 5 Hombres Robaron $100.000.000 en 3 Minutos",
    thumbnail: thumb3,
    duration: "13:06",
    visibility: "Private",
    date: "Aug 17, 2026",
    views: 122,
    comments: 0,
  },
  {
    id: "m3",
    title: "The Studio Setup That Doubled Our Listens",
    thumbnail: thumb5,
    duration: "24:11",
    visibility: "Public",
    date: "Aug 2, 2026",
    views: 4318,
    comments: 27,
  },
];
