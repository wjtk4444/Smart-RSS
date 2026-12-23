# Smart RSS Columns

RSS reader for Firefox with three-column layout: feeds, articles, content.
Fork of [Smart RSS](https://github.com/SmartRSS/Smart-RSS) 2.23.2 (MIT, see [LICENSE.md](LICENSE.md)).

## Differences from Smart RSS 2.23.2

- new look, with proper light and dark themes instead of inverted colors
- YouTube: thumbnail (opens the video on YouTube), length, views and full description, with links, timestamps and hashtags
- Nyaa: size, category, seeders, leechers and downloads
- Steam: news with a picture, feeds named after games
- GitHub: files of releases with their sizes, avatars of owners as icons
- Hacker News: points, number of comments, link to the discussion, picture and summary of the article
- images and summaries downloaded from websites when the feed doesn't provide them
- new articles are always inserted in the right place of the list
- refreshing the reader doesn't close its tab
- channels of YouTube, repositories of GitHub, games on Steam, Nyaa and Hacker News can be added using ordinary addresses of their pages
- update interval displayed next to folders, and next to feeds that differ from their folder
- icons of feeds are verified, YouTube channels use their avatars
- articles stay read after their title or contents change

## Websites with dedicated support

Each one is a single file in `src/scripts/sites`, `index.js` there describes what it may contain.

## Build

Requires [Node.js](https://nodejs.org).

```
npm install
npm run build     # creates dist/smart-rss-columns-<version>.xpi
npm start         # starts Firefox with a clean profile and the extension loaded
npm run lint
```

## Install

**For testing:** open `about:debugging#/runtime/this-firefox`, choose *Load Temporary Add-on…*
and pick `src/manifest.json` or the `.xpi` file. It's removed when Firefox closes.

**Permanently:** regular Firefox only accepts signed extensions. Get the keys from
<https://addons.mozilla.org/developers/addon/api/key/> and run:

```
WEB_EXT_API_KEY=... WEB_EXT_API_SECRET=... npm run sign
```

The extension is not listed publicly, signed file appears in `dist`.
Increase `version` in `src/manifest.json` before signing again.

## Move data from Smart RSS

The extension has its own id, so it works next to the original one and doesn't touch its data.

1. Smart RSS → Options → Export/Import → export **SMART** (feeds, folders, articles) and **Settings**
2. Smart RSS Columns → Options → Export/Import → import both files, SMART first.
   The extension reloads after each import, so open Options again.
