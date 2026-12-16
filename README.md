# STAAD Relaxation

A separate website for hypnotherapists, built from the *Relaxation Modules:
Practitioner Feasibility Review* (9 Dec 2026). It uses STAAD's design system,
but it has its own code, its own server and its own database schema, and it
does not connect to the STAAD app.

## What's in this version

This follows the review's "Recommended first version".

**Module 1, Sensory Descent (simplified)**
- Nature scene: the looping mountain video (with its own sound), a YouTube loop,
  or a drawn animated scene that works offline.
- Sound mixer (rain, waves, stream, wind, birds, crickets, warm tone),
  synthesised in the browser.
- Breath pacer that slows as the session deepens.
- Depth dial across four stages: alert, relaxed, deep, return. It changes the
  sound and the picture together.
- **Autopilot**: the planned session runs on its own timeline. While working,
  the therapist has four large buttons: **Deeper, Next stage, Body prompt,
  Ground / Stop**. Everything else is under *Advanced*.
- **Hold to speak** (or hold Space) dips the sound, for Zoom or Meet sessions.
- Grounding button: a one-press safety exit, with a script to read aloud.
- Automatic session log.

**Module 2, Guided Journeys (full)**
- Protocol library: progressive muscle relaxation, autogenic training and
  safe-place imagery, with scripts in English and Hindi.
- Session builder: reorder, remove or add blocks, and set the quiet after each.
- Recording studio: the therapist records each *standard* block once, and
  every client reuses it. Only the short *personal* parts (the client's name and
  safe place) are recorded per client.
- Live player with cue cards by default and an optional teleprompter. Blocks not
  yet recorded are spoken live.
- **Home practice audio**: the journey is mixed in the browser into one MP3 (an
  ordinary file keeps playing when an iPhone screen locks) and sent as a link.
  Clients open it on their phone with no account.

**Both modules**
- 0 to 10 stress rating before and after every session, and every home listen.
- The client screen shows the scene and breath pacer. Open it on a second display
  on the same computer, or send the client its link (`/screen/<code>`, or they
  type the 8-letter code at `/screen`) to open on their own laptop, tablet or
  TV. It follows the console live through a small relay on the server (a Durable
  Object, `ScreenRoom`). Only the screen state travels: no names or notes. Each
  therapist browser has its own link; "New link" retires the old one. On another
  device the screen plays the video's own sound and the console's nature-sound
  mix, following the mixer, depth, the dip while the therapist speaks, and
  grounding. A screen on the therapist's own computer stays silent (the console
  already plays the mix there).
  - **Voices, both ways, with no Zoom or Meet.** The console's *Your voice on the
    client's device* panel sends the therapist's microphone (after "Turn on mic")
    and, in journeys, the recorded blocks as they play, straight to every client
    screen open on another device. **Ask to hear the client** asks the client's
    screen for their microphone; the client allows it with a tap and can turn it
    off any time. All of it is WebRTC, peer to peer; the relay only carries the
    setup messages (kind `voice`). Nothing is recorded. Pausing a journey
    silences the recordings but not the mic. Use headphones on the console, and
    leave the mic off when the session is on Zoom or Meet.
  - **Different networks (TURN relay).** Two devices on different routers, mobile
    data or office Wi-Fi often cannot connect directly, so video and voice would
    only work on one network. With a Cloudflare Realtime TURN key, `/api/ice` hands
    each device short-lived relay credentials and the call relays through
    Cloudflare when needed. Create the key in the Cloudflare dashboard (Realtime →
    TURN Server → Create), then in `server/` run `npx wrangler secret put
    TURN_KEY_ID` and `npx wrangler secret put TURN_KEY_API_TOKEN`. Without a key
    the app falls back to STUN only; `/api/ice` reports `"relay": false`.
  - All screens play the video on one shared timeline, so two devices in a room
    don't echo: each device lines its clock up with the server (`/api/time`) and
    nudges its playback speed by a few percent to stay within about 30 ms.
  - The client taps **Tap to begin** once: browsers allow full screen and sound
    only after a tap on the page. The tap also keeps the device awake.
  - If the client leaves (another tab, sleep, a network drop, Esc), the screen
    restarts the video and reconnects when they come back, and offers "Back to
    full screen".
  - A small badge on the client screen shows **Live**, **Paused**, or
    **Reconnecting to your therapist…**: the relay tells each screen whether the
    console is connected. Leaving the session page ends the session on the client
    screen at once. If the console vanishes (tab closed, network lost) for 30
    seconds, the screen ends the session too, and picks up again if it comes back.
  - The therapist's voice is boosted and evened out (a compressor) on the client's
    device, and the nature sound and video dip to 30% while the voice is coming through.
  - **Your face while you speak.** The voice panel's *Show me* switch turns on the
    therapist's camera and sends it to every client device; it pops up on the client
    screen only while you hold to speak (or the mic is on). Straight device to device,
    not recorded.
  - When you ask for the client's camera or to hear them, their device starts it
    straight away: no extra tap in the app (the browser still asks its own permission
    the first time, and the client keeps a visible indicator and an off button).
  - The console can show the client's camera small, medium or large (the S / M / L
    buttons on the Client camera panel).
  - **Speak aloud (text-to-speech).** With the setup switch on, the quick lines and
    body prompts are read by the computer, on the console and on the client's screen,
    through the ported STAAD voice utility (`web/src/lib/voice/`). It uses the
    browser's own voices; an on-device neural voice (ZONOS3, `public/zonos3/`) is
    present but off by default and needs WebGPU and a ~1 GB model download.
- Brainwave names (alpha, theta) appear only on the therapist's screen. The
  client sees "Relaxing", "Deeper" and so on.

**Left for later** (per the review): EEG headband, heart rate, and the full
17-feature console. (Phone vibration on Android and two-way voice are built in.)

> The Hindi scripts are first drafts. A Hindi-speaking therapist should review
> them before recording.

## No sign-in: public for now

There is no login. The site works as one built-in therapist, named by
`THERAPIST_NAME` in `server/wrangler.jsonc`. It is on the internet at a
workers.dev address with no protection, as chosen for now, so **anyone who has
the address can see every client's records.** Before real client data goes in,
put Cloudflare Access (free for up to 50 users) in front of it.

Client listen links (`/listen/<token>`) are meant to be opened without an
account, so any protection must let these paths through: `/listen/*`,
`/api/listen/*`, `/assets/*` and `/videos/*`. A therapist can turn any link off from the
client's page.

## Where it runs: Cloudflare Workers

Live at **https://staad-relaxation.consoles.workers.dev**

It runs as two Workers on the Cloudflare account, connected by a service binding:

| Worker | What it does |
|---|---|
| `staad-relaxation` (`web/`) | Serves the site from static assets and forwards `/api/*` to the API Worker. This is the only public address. |
| `staad-relaxation-api` (`server/`) | The API (Hono) and the client-screen relay (Durable Object `ScreenRoom`). It has no public address of its own. |

Storage:
- **Postgres (Neon)** holds clients, journeys, sessions, ratings and the list of
  recordings, in its own `relaxation` schema. It shares STAAD's second Neon
  database without touching STAAD's tables.
- **Workers KV** (`staad-relaxation-audio`) holds the audio itself: narration and
  home-practice MP3s, up to 25 MiB each (about 50 minutes of home audio). On the
  Workers Free plan, pushing audio through the database would exceed the
  per-request CPU limit. Each file is stored in 2 MiB pieces, so playing or
  seeking reads only the pieces needed. KV's Free plan allows 1,000 writes and
  1,000 deletes a day; one recording uses one of each, a home track one per
  2 MiB.
- **The background video** is served as static assets, cut into HLS pieces,
  because Workers serves files up to 25 MiB each.

Keys and settings:
- `DATABASE_URL` is a Worker secret on `staad-relaxation-api`
  (`cd server && npx wrangler secret put DATABASE_URL`).
- `THERAPIST_NAME` is a plain variable in `server/wrangler.jsonc`.
- `PUBLIC_URL` is needed only if the site moves to a custom domain while also
  being opened at another address; share links otherwise use the address the
  site is opened at.

## Deploy

```bash
npx wrangler login        # once
npm install
npm run deploy            # API Worker, then build + website Worker
```

If the database is new, or `server/src/schema.sql` changed, run
`npm run db:migrate` first (reads `DATABASE_URL` from `server/.dev.vars`).

## Local development

```bash
cp server/.dev.vars.example server/.dev.vars   # then set DATABASE_URL
npm run dev     # API in wrangler dev on :4300, site on http://localhost:5173
```

Local development uses the **live** database and the **live** audio store (the
KV binding is marked `remote`), so anything created locally appears on the live
site too.

## Docker (everything on one machine)

`docker compose up --build`, then open http://localhost:5173. This needs no
Cloudflare account and no Neon database:

- **db**: Postgres, kept in the `db-data` volume.
- **neon-proxy**: a Neon-compatible HTTP proxy, so the API's Neon driver can talk
  to plain Postgres. The API reaches it through `NEON_HTTP_ENDPOINT`.
- **migrate**: creates the tables, then exits.
- **api**: the API Worker under `wrangler dev --local`. KV (recordings, home audio)
  and the client-screen rooms are simulated and kept in the `wrangler-state` volume.
- **web**: Vite, forwarding `/api` to the api service.

Edits to `server/src` and `web/src` reload without a rebuild. A change to
`package.json` needs `docker compose up --build`. To test the client screen on
another device, open `http://<this computer's address>:5173/screen/<code>`.
Browsers allow the microphone and camera only on `localhost` or HTTPS. Over plain
`http://` the other device still hears the therapist, but the client's microphone and
camera need the deployed (HTTPS) site.
`docker compose down -v` deletes the data.

## The video

`web/public/videos/` is not in git (176 MB). To make it on another machine, from
the original file (the picture is copied untouched; the sound is brought down to
a background level):

```bash
ffmpeg -i IMG_9688.MP4 -c:v copy -c:a aac -b:a 128k \
  -af "loudnorm=I=-23:TP=-2:LRA=11" -movflags +faststart web/video-source/mountains.mp4
mkdir -p web/public/videos/mountains
ffmpeg -i web/video-source/mountains.mp4 -c copy -f hls -hls_time 6 -hls_playlist_type vod \
  -hls_segment_filename 'web/public/videos/mountains/s%03d.ts' web/public/videos/mountains/index.m3u8
```

Safari plays HLS natively; other browsers use hls.js, which is loaded only when
needed. To add another video, cut it the same way into its own folder and add
it to `LOCAL_VIDEOS` in `web/src/lib/backdrop.ts`. The scene picker is one list: each
scene is a video with its paired nature sound (the YouTube link and the "video's
own sound" switch are under Advanced).

Four more videos (`stream`, `ocean`, `forest`, `night-sky`) are the first 10
minutes of YouTube nature videos (4hXYRXaJdtk, oiOXMy2BV68, eNUpTV9BGac,
GwDLhTRkdPg), cut down to 1080p H.264 at 8 Mbit/s with the same sound levelling:

```bash
ffmpeg -hwaccel vaapi -hwaccel_output_format vaapi -i SOURCE.mp4 -t 600 \
  -vf "scale_vaapi=w=1920:h=1080:format=nv12" -c:v h264_vaapi -profile:v high \
  -b:v 8M -maxrate 12M -bufsize 16M -g 60 -c:a aac -b:a 128k -ar 48000 \
  -af "loudnorm=I=-23:TP=-2:LRA=11" -movflags +faststart web/video-source/forest.mp4
```

then cut into HLS pieces as above. Each belongs to a nature sound (`scene` in
`LOCAL_VIDEOS`): while a video is showing, picking that sound switches to its
video, and picking the video picks its sound. They belong to their YouTube
creators: replace them with licensed footage before wider use.

### Progressive muscle relaxation step clips

The PMR protocol is 8 short steps in plain words. Each step loops a silent clip cut
from YouTube _1h-zizAGsc (YOGABODY, "Guided Meditation (20 min) - Progressive Muscle
Relaxation"), at the part that works on the same muscles. The clips are
`web/public/videos/pmr/step-01.mp4` … `step-25.mp4`; steps 1 to 8 use clips 1, 4, 11,
12, 18, 21, 24 and 25 (`PMR_CLIPS` in `web/src/data/protocols.ts`). Keep the others:
journeys saved earlier may still point at them.

The footage belongs to its creator: get permission, or replace it with licensed or
your own footage, before wider use. Public domain / CC0 nature clips for the same 8
steps are in `web/public/videos/pmr-nature/` (`CREDITS.txt` there lists each source).

### Autogenic training step clips

Each of the 13 autogenic steps shows its own silent nature clip,
`web/public/videos/autogenic/step-01.mp4` … `step-13.mp4` (set by `clips` on the protocol
in `web/src/data/protocols.ts`). All are CC0 footage from Wikimedia Commons, chosen to
suit each formula (a rock face for heaviness, sunlight for warmth, fresh snow for the
cool forehead); `CREDITS.txt` in that folder lists each source. They are made the same
way as the safe-place clips below.

### Safe-place imagery video

Each safe-place step loops a silent clip, `web/public/videos/safeplace-guided/step-01.mp4`
… `step-12.mp4`, cut from YouTube LomAPbJ6Huk (yoginimelbourne, "Grounding meditation |
Safe place visualisation") where its narration reaches the same point. Start/end in
seconds: 1 19.5–93, 2 94–121, 3 121–180, 4 180–204, 5 204–265, 6 265–290, 7 290–393,
8 393–473, 9 504–587, 10 587–612, 11 612–705, 12 706–733.4 (the creator's title and
credits are left out). The step names are set by `titles` on the protocol, so the
shared steps keep their names in the other protocols. The footage belongs to its
creator: get permission, or use your own or licensed footage, before wider use.

The earlier nature clips, one per step, are still in `web/public/videos/safeplace/`
(`step-01.mp4` … `step-12.mp4`): steps reworded in saved journeys may point at them.
All are public domain or CC0 footage from Wikimedia Commons;
`web/public/videos/safeplace/CREDITS.txt` lists each source page. To remake one from
the downloaded original (at most 30 s, no sound):

```bash
ffmpeg -i SOURCE.webm -t 20 -an   -vf "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30"   -c:v libx264 -preset slow -crf 31 -maxrate 2M -bufsize 4M -pix_fmt yuv420p   -movflags +faststart web/public/videos/safeplace/step-02.mp4
```

## Layout

```
server/   API Worker (Hono, Neon HTTP driver, KV). src/schema.sql, src/routes/*
web/      Vite + React + Tailwind
  src/audio/      nature-sound engine, recorder, offline mix + MP3 worker
  src/data/       protocols, scripts (EN/HI), cue cards, grounding script
  src/pages/      DescentPage (Module 1), Journey* (Module 2), ScreenPage, ListenPage
  src/styles/     STAAD design system (copied from STAAD's frontend)
  worker.ts       website Worker: assets + /api forwarding
```
