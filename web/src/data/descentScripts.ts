/* Module 1 content for the console: scripts for the teleprompter, and the short
   lines behind the quick buttons.

   DRAFTS for therapist review, like the Hindi translations: the wording follows
   common hypnotherapy practice but has not been checked by a clinician.

   Teleprompter marks:  /  short pause (about 1.5 s)   //  long pause (about 3 s)
                        *word*  stress this word
   The long scripts are English only for now; the short lines have Hindi drafts. */
import type { Lang } from '../lib/stages'

export type ScriptKind = 'induction' | 'task' | 'deepener' | 'return'

export interface Script {
  key: string
  kind: ScriptKind
  title: string
  note: string
  /** Show the eye-fixation point on the client screen while this script runs. */
  fixation?: boolean
  text: string
}

export const SCRIPTS: Script[] = [
  {
    key: 'eyeFixation',
    kind: 'induction',
    title: 'Eye fixation',
    note: 'Shows the glowing point on the client screen. Fade it at “eyelids heavy”.',
    fixation: true,
    text: `Find the small *glowing point* / just above your eyes. / Rest your gaze there, / without straining. //
Keep looking at that point, / and notice how still / your eyes can become. / Breathing slowly. //
As you keep watching, / your eyelids may begin to feel *heavier*, / a little heavier with every breath. / That's fine. //
The point may blur, / or flicker, / or seem to move. / Whatever happens is right. //
Your eyelids are growing *heavy*, / so heavy / that soon they want to close. //
And when they are ready, / let them close. / *Now*. / That's it. //
Let a wave of relaxation / roll down from your eyelids, / through your face, / your neck, / your shoulders. //`,
  },
  {
    key: 'progressive',
    kind: 'induction',
    title: 'Progressive relaxation',
    note: 'Slow and gentle; good for first sessions and anxious clients.',
    text: `Let your attention settle / on the top of your *head*. / Notice any tightness there, / and let it soften. //
Down through your *forehead*, / smooth and wide. / Your eyes, / resting. / Your jaw, / loose, / teeth slightly apart. //
Down into your *neck* and *shoulders*. / Let them drop, / just a little lower. //
Down your *arms*, / to your elbows, / your wrists, / your hands, / heavy and warm. //
Your *chest* / rising and falling / on its own. / Your belly, / soft. //
Down through your *hips*, / your thighs, / your knees, / your calves, / to your *feet*, / resting on the floor. //
Your whole body / *heavy*, / supported, / at ease. //`,
  },
  {
    key: 'rapid',
    kind: 'induction',
    title: 'Rapid (Elman-style)',
    note: 'Fast and direct. Check the client is comfortable with a quicker approach.',
    text: `Take a deep breath / and hold it for a moment. / Now let it out, / and let your eyes *close*. //
Relax the muscles around your eyes / so completely / that they just *won't* work. / When you know they're that relaxed, / test them, / and find they stay closed. / Good. Stop testing. //
Now let that same relaxation / flow *down* through your whole body, / from the top of your head / to the tips of your toes. //
In a moment / I'll ask you to open your eyes, / and close them again, / and you'll go *ten times deeper*. / Open your eyes. / Close them. / *Deeper*. //
Once more. / Open your eyes. / Close them. / And *twice as deep*. //`,
  },
  {
    key: 'breathLed',
    kind: 'induction',
    title: 'Breath-led',
    note: 'Follows the breath pacer; no eye work. Good for online sessions.',
    text: `Let your eyes rest on the *circle*. / As it grows, / breathe in. / As it shrinks, / let the breath go. //
There's nothing to force. / The circle is slow, / and your breath can be slow too. //
Each out-breath / a little *longer* / than the in-breath. / Letting go / a little more / each time you breathe out. //
When you're ready, / let your eyes close, / and keep following the breath / on your own. //
In… / and out. / *Softer*. / *Slower*. / *Deeper*. //`,
  },
  {
    key: 'countDown',
    kind: 'task',
    title: 'Count down from 100',
    note: 'A conscious-mind task: the numbers fade as the client relaxes.',
    text: `In a moment / I'll ask you to count *backwards*, / out loud, / slowly, / from one hundred. //
After each number, / say “*deeper relaxed*”, / and let the numbers / become harder to hold on to. //
Begin now. / One hundred, / deeper relaxed. //
Ninety-nine, / deeper relaxed. / Let them fade. //
Ninety-eight… / let them *go*. / That's right. / Let them disappear completely. //`,
  },
  {
    key: 'countBreaths',
    kind: 'task',
    title: 'Count breaths, ten to one',
    note: 'A quiet task the client does silently.',
    text: `Silently, / count your out-breaths, / from *ten* / down to one. //
Ten… / nine… / each number / a step further down. //
If you lose the count, / that's fine. / Simply let it go, / and drift. //
Eight… / seven… / six… / *deeper* with each one. //`,
  },
  {
    key: 'staircase',
    kind: 'deepener',
    title: 'Staircase deepener',
    note: 'Pair with the Deeper button on each step.',
    text: `Imagine a *staircase* / of ten soft steps, / leading down / to a peaceful place. //
With each step, / you'll go twice as deep. / Ten, / stepping down. / Nine, / *deeper*. //
Eight… / seven… / six… / halfway down, / and more relaxed than before. //
Five… / four… / three… / two… / and *one*. / Resting / at the bottom of the stairs. //`,
  },
  {
    key: 'countUp',
    kind: 'return',
    title: 'Return: count up one to five',
    note: 'Use with Next stage → Return.',
    text: `In a moment / I'll count from *one* to *five*. / At five / your eyes will open, / and you'll feel refreshed / and alert. //
One, / energy returning to your body. / Two, / fingers and toes moving. //
Three, / taking a deeper breath. / Four, / almost there, / feeling good. //
*Five*. / Eyes open, / wide awake, / refreshed. //`,
  },
]

export const SCRIPT_BY_KEY: Record<string, Script> = Object.fromEntries(SCRIPTS.map((s) => [s.key, s]))
export const SCRIPT_KIND_LABEL: Record<ScriptKind, string> = {
  induction: 'Inductions',
  task: 'Conscious-mind tasks',
  deepener: 'Deepeners',
  return: 'Return',
}

/** Kinesthetic quick buttons: each shows a line to say, and can pulse the client's phone. */
export const KINESTHETIC: { key: string; label: string; text: Record<Lang, string> }[] = [
  { key: 'heavy', label: 'Heaviness', text: { en: 'Your arms and legs are growing heavy, sinking down.', hi: 'आपकी बाँहें और पैर भारी हो रहे हैं, नीचे धँसते हुए।' } },
  { key: 'warm', label: 'Warmth', text: { en: 'A gentle warmth spreads through your hands.', hi: 'एक हल्की गर्माहट आपके हाथों में फैल रही है।' } },
  { key: 'support', label: 'Chair support', text: { en: 'Feel the chair holding you completely. Nothing to do.', hi: 'महसूस कीजिए कि कुर्सी आपको पूरी तरह संभाले हुए है। कुछ करना नहीं है।' } },
  { key: 'cool', label: 'Cool forehead', text: { en: 'Your forehead feels cool and smooth, like a soft breeze.', hi: 'आपका माथा ठंडा और शांत है, जैसे हल्की हवा।' } },
]

/** The V/A/K sense strip: prompts by sense, so no sense is left out for long. */
export type Sense = 'see' | 'hear' | 'feel'
export const SENSES: { key: Sense; label: string; lines: Record<Lang, string[]> }[] = [
  {
    key: 'see',
    label: 'See',
    lines: {
      en: ['Notice the colours around you, soft and clear.', 'See the light changing, slowly.', 'Picture the path ahead, gently lit.'],
      hi: ['अपने आसपास के रंगों को देखिए, कोमल और साफ़।', 'रोशनी को धीरे-धीरे बदलते देखिए।', 'आगे का रास्ता देखिए, हल्की रोशनी में।'],
    },
  },
  {
    key: 'hear',
    label: 'Hear',
    lines: {
      en: ['Listen to the water, near and far.', 'Notice the quiet between the sounds.', 'Let my voice drift with you, wherever you go.'],
      hi: ['पानी की आवाज़ सुनिए, पास और दूर।', 'आवाज़ों के बीच की शांति को सुनिए।', 'मेरी आवाज़ को अपने साथ बहने दीजिए।'],
    },
  },
  {
    key: 'feel',
    label: 'Feel',
    lines: {
      en: ['Feel the air on your skin.', 'Notice where your body touches the chair.', 'Feel each breath soften your chest.'],
      hi: ['अपनी त्वचा पर हवा महसूस कीजिए।', 'जहाँ शरीर कुर्सी को छूता है, उसे महसूस कीजिए।', 'हर साँस के साथ सीने को नरम होते महसूस कीजिए।'],
    },
  },
]
export const SENSE_NUDGE_S = 5 * 60

/** The subconscious window: imagery that works best at Deep (7 to 10 on the dial). */
export const IMAGERY: { key: string; label: string; text: Record<Lang, string> }[] = [
  { key: 'safePlace', label: 'Safe place', text: { en: 'Find yourself in a place where you feel completely safe. Notice everything about it.', hi: 'ऐसी जगह पर खुद को पाइए जहाँ आप पूरी तरह सुरक्षित महसूस करते हैं। उसकी हर बात को महसूस कीजिए।' } },
  { key: 'light', label: 'Healing light', text: { en: 'A soft light moves through you, easing whatever needs easing.', hi: 'एक कोमल रोशनी आपके भीतर से गुज़र रही है, जो भी हल्का होना चाहिए उसे हल्का करती हुई।' } },
  { key: 'future', label: 'Future self', text: { en: 'Picture yourself a few weeks from now, calm and at ease. What do you notice?', hi: 'कुछ हफ़्तों बाद के खुद को देखिए, शांत और सहज। आप क्या देखते हैं?' } },
  { key: 'release', label: 'Letting go', text: { en: 'Let whatever you no longer need float away, like a leaf on the water.', hi: 'जिसकी अब ज़रूरत नहीं, उसे पानी पर पत्ते की तरह बह जाने दीजिए।' } },
  { key: 'anchor', label: 'Anchor', text: { en: 'Press thumb and finger together, and keep this calm with you.', hi: 'अंगूठा और उंगली मिलाइए, और इस शांति को अपने साथ रखिए।' } },
]

/** Fractionation: what to say while the scene brightens, and as it deepens again. */
export const FRACTIONATION_LINES: Record<Lang, [string, string]> = {
  en: ['Open your eyes for a moment…', '…and close them now, going twice as deep.'],
  hi: ['एक पल के लिए आँखें खोलिए…', '…और अब बंद कीजिए, दोगुना गहरे जाते हुए।'],
}

/** The conscious debrief, asked after re-alerting. Answers go into the session notes. */
export const DEBRIEF: { key: string; q: Record<Lang, string> }[] = [
  { key: 'body', q: { en: 'What did you notice in your body?', hi: 'आपने अपने शरीर में क्या महसूस किया?' } },
  { key: 'image', q: { en: 'What image, sound or moment stood out?', hi: 'कौन-सी छवि, आवाज़ या पल सबसे अलग लगा?' } },
  { key: 'take', q: { en: 'What would you like to take with you today?', hi: 'आज आप अपने साथ क्या ले जाना चाहेंगे?' } },
]

/* ---------------------------------------------------------- teleprompter */

export type Token = { word: string; bold: boolean; pause: 0 | 1 | 2; line: number }

/** Split a script into words with their pauses and stress, line by line. */
export function tokenize(text: string): Token[] {
  const out: Token[] = []
  text.split('\n').forEach((raw, line) => {
    for (const part of raw.split(/\s+/).filter(Boolean)) {
      if (part === '//' || part === '/') {
        if (out.length) out[out.length - 1].pause = Math.max(out[out.length - 1].pause, part === '//' ? 2 : 1) as 1 | 2
        continue
      }
      const bold = /^\*.*\*[.,;:!?…]*$/.test(part)
      out.push({ word: bold ? part.replace(/\*/g, '') : part, bold, pause: 0, line })
    }
  })
  return out
}

export const PAUSE_S = [0, 1.5, 3]
