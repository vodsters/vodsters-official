# Vodsters Home

Build the home page of a web app called Vodsters, a platform for video podcasts. I'm attaching an image of the exact design and layout I want. Match the structure, layout, and dark theme as closely as possible.

General style:

Dark theme, near-black background, white text. Clean and modern, similar to YouTube's layout but this is for podcasts.

The logo says "Vodsters" in the top left.

Top bar (across the top):

Hamburger menu icon on the far left, next to the Vodsters logo.

A large search bar in the center with a microphone icon on the right side of it.

On the far right: an "+ Upload" button, a notifications (bell) icon, and a user/profile icon.

Left sidebar (vertical menu on the left):

"Home" and "History" links at the top, each with an icon.

A section titled "My Podcasters" listing several podcast channels, each with a small round profile picture and a name (use placeholder names like Chris Williamson, Jay Shetty Podcast, Mel Robbins, PowerfulJRE, Theo Von, Daily Stoic). Some have a small dot indicating new content.

A "Show more" expandable link below the list.

An "Explore" section at the bottom with a "Categories" link.

Main content area:

A "Recommended" section title.

A grid of podcast cards, roughly 4 across per row, multiple rows. Each card has: a thumbnail image, a title (up to two lines), the channel name with a small verified checkmark, and a line showing view count and how long ago it was posted (e.g. "233,339 views • 5 days ago").

Use placeholder thumbnail images and realistic placeholder podcast titles, channel names, view counts, and dates.

Right side feature panel:

A tall vertical panel on the right titled "Top 10 Podcasters Of The Week" showing one large featured podcaster image with a "Premium" badge in the corner. Use a placeholder image.

Important behavior (login gating):

Visitors can browse and explore this home page freely without logging in.

A login prompt should appear only when a user clicks on a video/podcast card, OR clicks the "+ Upload" button. In those two cases, show a login popup/modal that says "Sign in to continue" with a "Continue with Google" button. (For now, the button doesn't need to actually work, just show the popup, we'll connect real Google login later.)

Do not force login to view the home page.

For now, use placeholder/dummy data for all podcasts, channels, and images. Do not build real video upload or playback yet, this is just the home page design and the login popup behavior.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://vodsters-home-hub.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/57d685ce-3733-4a43-96d8-dc08bb51c759).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
