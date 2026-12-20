# Liquid Glass WordPress Theme

A modern Liquid Glass WordPress theme powered by [`@tw527e/liquid-glass`](https://github.com/TW527E/liquid-glass) (compositor & shared-context WebGL edge refraction, SVG/CSS fallbacks, and an iPadOS-inspired magnetic pointer).

## Features

- **Liquid Glass refraction**: automatic engine selection (compositor on Chromium/Firefox, shared WebGL on Safari/mobile, SVG and CSS frosted-glass fallbacks).
- **iPadOS magnetic pointer**: smooth highlight, lift, hover, and text-beam pointer interactions with automatic `#wpadminbar` and native-control exclusions.
- **Same-document navigation with View Transitions**: replaces legacy jQuery-pjax. Links to the site's own pages fetch the next page and swap it in with a View Transition, so the wallpaper and glass stay alive and the browser never paints its own background between pages (Vivaldi does, for a few frames, on a full load). Admin, login, feeds, files, other sites and modified clicks load normally; full loads still cross-fade with `@view-transition`.
- **Seamless migration from Argon**:
  - Options renamed from `argon_*` to `liquid_glass_*` with a one-time non-destructive automatic migrator on theme switch/init.
  - Theme settings import accepts both `liquid_glass_*` and legacy Argon `argon_*` backup JSONs.
  - Existing shortcode tags, post meta keys, and the `shuoshuo` custom post type keep their original names.
- **CAPTCHA plugins**: works with [Simple CAPTCHA with Cloudflare Turnstile](https://wordpress.org/plugins/simple-cloudflare-turnstile/) on comments, login, registration and password reset. The router runs a plugin's per-page footer scripts (`wp_add_inline_script`, `wp_localize_script`) after each swap, so widgets render on pages reached without a reload. Comment and login forms post normally.
- **Footer credit**: the footer links the theme ([Liquid-Glass-WordPress-Theme](https://github.com/TW527E/Liquid-Glass-WordPress-Theme)) and the glass library ([liquid-glass](https://github.com/TW527E/liquid-glass)). *Appearance → Liquid Glass → Footer Credit Style* switches between full, compact and icon-only; removing the credit takes a template edit (`footer.php`).
- **Magazine home page**: the newest post (or the post marked **Sticky** in the editor) becomes a cover story with the title over its photo, with the next two stories beside it. Everything after that is a balanced waterfall: each card goes into the shortest column, photos keep their own shape (clamped between 4:5 and 16:10, never taller than most of a phone screen), and the last photo of a shorter column grows so all columns end on the same line. Archives and search use the waterfall alone. Without JavaScript the waterfall is a plain grid.
- **Calm cards**: a card shows the category, title, date, reading time, opening lines and up to three tags. The whole card opens the article; category and tag links stay separate.
- **Reading**: articles sit on a more opaque pane than the rest of the glass, with 17 px text. A cover photo that the article itself opens with is not shown twice. Hover a heading for a `#` that copies a link to that section. Printing an article leaves out the background, menus and comments.
- **Series**: *Posts → Series* groups posts that are read in order. Pick a series in the editor sidebar; the article then says "Part 2 of 5 in …" and ends with the full list and a *Next in series* button.
- **End of article**: an author card (avatar, name, bio and the *Author links* menu, taken from the Sidebar settings; *Appearance → Liquid Glass → Author Card After Posts* turns it off), related articles with thumbnails, and previous / next post.
- **Comments**: chat-bubble comments with relative times, a heart on every comment, author replies in the accent colour, long comments folded behind *Show more*, and an invitation instead of a blank when there are none yet. The form starts as a single message box; name, email and website unfold when the visitor starts typing (a returning commenter sees "Commenting as …" with a *Change* button). On the *Guestbook* page template the form comes first and the newest messages follow.
- **Dead ends lead somewhere**: the 404 page, an empty search and an empty archive suggest recent articles and popular tags.
- **Link previews**: posts get a description, Open Graph and X card tags (title, excerpt, cover photo) and `BlogPosting` structured data, so links pasted into Discord, LINE or X show a preview. The theme prints none of this when Yoast SEO, Rank Math, All in One SEO, SEOPress, The SEO Framework or Jetpack SEO is active (or when the `liquid_glass_disable_meta_tags` filter returns true). The site-wide description is the tagline (*Settings → General*), or Argon's old SEO description if the tagline is empty.
- **Editor matches the site**: the block editor uses the article's font size, line height and column width.
- **No telemetry**: removed legacy upstream analytics and update-checker calls.

## Installation

Download the theme from **Releases**, not from the green **Code → Download ZIP** button. The repository does not contain the built styles and scripts (`assets/dist`), so a source zip installs a theme without its CSS, JavaScript and glass maps.

### 1. Download the zip

1. Open the [latest release](https://github.com/TW527E/Liquid-Glass-WordPress-Theme/releases/latest).
2. Under **Assets**, download `liquid-glass-<version>.zip` (for example `liquid-glass-2.0.1.zip`). Do not download "Source code (zip)" or "Source code (tar.gz)": those are the same incomplete source files.
3. Keep the file zipped. WordPress unpacks it during the upload.

Every release is built by GitHub Actions ([`.github/workflows/release.yml`](.github/workflows/release.yml)) when the `Version:` line in `style.css` changes on `main`, so each zip matches the code of its tag.

### 2. Install it in WordPress

1. In the WordPress dashboard, go to **Appearance → Themes → Add New Theme → Upload Theme**.
2. Choose the zip and click **Install Now**.
3. Click **Live Preview** to check the site first, or **Activate** to switch to it.

Requirements: WordPress 6.2+ and PHP 8.0+.

### 3. Update to a newer version

Download the new release zip and upload it the same way. WordPress notices that a theme named `liquid-glass` is already installed and offers **Replace active with uploaded**; click it. Settings live in the database and are kept.

Without dashboard access (FTP, SFTP or a hosting file manager): unzip the file, then upload the `liquid-glass` folder to `wp-content/themes/`, replacing the old folder.

### Coming from Argon or Liquid Glass Argon Theme

The older *Liquid Glass Argon Theme* (1.x) also installs into `wp-content/themes/liquid-glass`, so the upload replaces it. Before you do:

- Back up the site (database and `wp-content`).
- Export the old theme settings if it offers an export. **Appearance → Liquid Glass → Backup & Argon Import** accepts Argon `argon_*` backup JSON.
- After switching, check **Appearance → Menus** and **Appearance → Widgets**: menu locations and widgets may need assigning again.

Options named `argon_*` are copied to `liquid_glass_*` automatically on the first load; the originals are left in place. Shortcodes, post meta and the `shuoshuo` post type keep their names, so existing posts need no changes.

Argon loaded Font Awesome 4.7 on every page, so menu titles such as `<i class="fa fa-home"></i> Home` and the Argon blocks' icons rely on it. **Appearance → Liquid Glass → Font Awesome Icons** loads a bundled copy; it is on by default for sites that came from Argon and off for new sites. With it off, the `<i class="fa …">` tags in menus are hidden.

### If the page looks unstyled after installing

- The theme was installed from a source zip: install the release zip instead.
- A page cache or CDN (for example Cloudflare) still serves pages from the old theme: purge the cache.

## Development

### Prerequisites

- Node.js 22+ & `pnpm`
- Docker & Docker Compose (for local WordPress development)

### Build frontend assets

```sh
pnpm install --frozen-lockfile
pnpm check   # TypeScript check
pnpm build   # Outputs assets/dist/liquid-glass-theme.{js,css} and assets/dist/maps/*
```

### Build the release zip yourself

```sh
pnpm install --frozen-lockfile
pnpm build
scripts/package-theme.sh   # → release/liquid-glass-<version>.zip
```

The script packs the committed files (`git archive HEAD`, so commit first) without the `export-ignore` development files, and adds `assets/dist` without source maps.

### Publish a release

1. Raise `Version:` in `style.css` (and `version` in `package.json`).
2. Merge to `main`. The Release workflow builds `liquid-glass-<version>.zip` and creates the `v<version>` release with it attached. A version with a hyphen (`2.1.0-beta.1`) becomes a pre-release.
3. If a run fails, fix it and use **Actions → Release → Run workflow**. A version that already has a release is skipped.

### Local WordPress with Docker

```sh
docker compose up -d --wait

# First-time setup (creates dev site at http://127.0.0.1:8080, admin / admin)
docker compose --profile cli run --rm wpcli core install \
  --url=http://127.0.0.1:8080 \
  --title="Liquid Glass Dev" \
  --admin_user=admin \
  --admin_password=admin \
  --admin_email=dev@example.com \
  --skip-email

docker compose --profile cli run --rm wpcli theme activate liquid-glass
```

## Credits

Liquid Glass started as a fork of [Argon](https://github.com/solstice23/argon-theme) by solstice23 (GPL-3.0) and has since been rebuilt; the Argon option migration, shortcodes and the `shuoshuo` post type keep it compatible with Argon sites.

The photos in `screenshot.png` are public domain (CC0) from Wikimedia Commons: [Saddle Mountain](https://commons.wikimedia.org/wiki/File:Saddle_Mountain_(Unsplash).jpg), [Alone in the unspoilt wilderness](https://commons.wikimedia.org/wiki/File:Alone_in_the_unspoilt_wilderness_(Unsplash).jpg), [Train window of the West Somerset Railway](https://commons.wikimedia.org/wiki/File:Train_window_of_the_West_Somerset_Railway_2025-07-27.jpg) and [Coffee Cup on Modern Table](https://commons.wikimedia.org/wiki/File:Coffee_Cup_on_Modern_Table.jpg). The blog, author and posts shown are made up for the preview.

## License

GNU General Public License v3.0 (see [LICENSE](./LICENSE)).
