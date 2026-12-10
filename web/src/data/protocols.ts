/* Module 2: the protocol library.

   A protocol is an ordered list of blocks. Most blocks are "standard": the
   therapist records each one once, per language, and it is reused for every
   client. "Personal" blocks are short and are recorded per client (their name,
   their safe place), so preparing a personalised journey takes minutes.

   Scripts use {name} and {safePlace}, filled in from the client's record.
   The Hindi text is a first draft: a therapist fluent in Hindi should review it
   before recording. */
import type { Lang, Stage } from '../lib/stages'
import type { VoiceLanguage } from '../lib/voice/staadVoice'
import { PMR_SPOKEN } from './pmrSpoken'

export type BlockGroup = 'common' | 'pmr' | 'autogenic' | 'safeplace'

export interface BlockDef {
  key: string
  title: string
  stage: Stage
  kind: 'standard' | 'personal'
  group: BlockGroup
  /** Silence (with the nature bed) after the narration, in seconds. */
  pauseAfterS: number
  /** Short cue card: what to cover, for therapists who improvise. */
  cue: Record<Lang, string[]>
  /** Full script, for recording and for the optional teleprompter. */
  script: Record<Lang, string>
  caution?: string
  /** A short silent clip for this step (web/public/videos/...). It loops on the
      client screen while the step is on; the voice or text-to-speech plays once. */
  video?: string
  /** The step as read aloud, per voice language (for text-to-speech). */
  spoken?: Partial<Record<VoiceLanguage, string>>
}

export interface ProtocolDef {
  key: string
  title: string
  titleHi: string
  summary: string
  basis: string
  blocks: string[]
}

export const GROUP_NAME: Record<BlockGroup, string> = {
  common: 'Shared by every protocol',
  pmr: 'Progressive muscle relaxation',
  autogenic: 'Autogenic training',
  safeplace: 'Safe-place imagery',
}

/* Progressive muscle relaxation: 25 short steps with a glowing ball of light
   that travels through the body. Each step has its own silent video clip
   (web/public/videos/pmr/step-NN.mp4), shown on a loop while the step is on. */
const PMR_STEPS: [title: string, stage: Stage, en: string, hi: string][] = [
  ['Lie down comfortably', 'alert', 'Lie down comfortably on your back with your head slightly elevated, hands beside you and palms facing upwards.', 'पीठ के बल आराम से लेट जाइए, सिर थोड़ा ऊँचा रखिए, हाथ शरीर के बगल में और हथेलियाँ ऊपर की ओर।'],
  ['Eyes closed, breathe gently', 'alert', 'Close your eyes and breathe gently through your nose.', 'आँखें बंद कीजिए और नाक से धीरे-धीरे साँस लीजिए।'],
  ['The glowing yellow ball', 'relaxed', 'Visualize a small, glowing yellow ball of light.', 'रोशनी की एक छोटी, चमकती हुई पीली गेंद की कल्पना कीजिए।'],
  ['Right foot', 'relaxed', 'Move the ball to your right foot, clench your toes for 5 seconds, and relax.', 'गेंद को अपने दाहिने पैर में ले जाइए, पैर की उंगलियों को 5 सेकंड तक भींचिए, और ढीला छोड़ दीजिए।'],
  ['Right calf', 'relaxed', 'Move the ball to your right calf, flex your foot towards your face for 5 seconds, and relax.', 'गेंद को अपनी दाहिनी पिंडली में ले जाइए, पंजे को 5 सेकंड तक चेहरे की ओर मोड़िए, और ढीला छोड़ दीजिए।'],
  ['Right thigh', 'relaxed', 'Move the ball to your right thigh, contract your quadriceps and hamstrings for 5 seconds, and relax.', 'गेंद को अपनी दाहिनी जाँघ में ले जाइए, जाँघ के आगे और पीछे की मांसपेशियों को 5 सेकंड तक कसिए, और ढीला छोड़ दीजिए।'],
  ['Left foot', 'relaxed', 'Move the ball to your left foot, clench your toes for 5 seconds, and relax.', 'गेंद को अपने बाएँ पैर में ले जाइए, पैर की उंगलियों को 5 सेकंड तक भींचिए, और ढीला छोड़ दीजिए।'],
  ['Left calf', 'relaxed', 'Move the ball to your left calf, flex your foot towards your knee for 5 seconds, and relax.', 'गेंद को अपनी बाईं पिंडली में ले जाइए, पंजे को 5 सेकंड तक घुटने की ओर मोड़िए, और ढीला छोड़ दीजिए।'],
  ['Left thigh', 'relaxed', 'Move the ball to your left thigh, contract your quadriceps and hamstrings for 5 seconds, and relax.', 'गेंद को अपनी बाईं जाँघ में ले जाइए, जाँघ के आगे और पीछे की मांसपेशियों को 5 सेकंड तक कसिए, और ढीला छोड़ दीजिए।'],
  ['Pelvis', 'relaxed', 'Move the ball to your pelvis, press your lower back gently against the floor for 5 seconds, and relax.', 'गेंद को अपने पेल्विस (कूल्हों के बीच) में ले जाइए, कमर के निचले हिस्से को 5 सेकंड तक धीरे से ज़मीन पर दबाइए, और ढीला छोड़ दीजिए।'],
  ['Above the navel', 'relaxed', 'Move the ball above your navel, pull your belly button in and upwards for 5 seconds, and relax.', 'गेंद को नाभि के ऊपर ले जाइए, नाभि को 5 सेकंड तक अंदर और ऊपर की ओर खींचिए, और ढीला छोड़ दीजिए।'],
  ['Right palm', 'relaxed', 'Move the ball to your right palm, clench your fist for 5 seconds, and relax.', 'गेंद को अपनी दाहिनी हथेली में ले जाइए, 5 सेकंड तक मुट्ठी भींचिए, और ढीला छोड़ दीजिए।'],
  ['Right forearm', 'relaxed', 'Move the ball to your right forearm, squeeze an imaginary tennis ball for 5 seconds, and relax.', 'गेंद को अपनी दाहिनी कलाई के ऊपर वाले हिस्से (फ़ोरआर्म) में ले जाइए, 5 सेकंड तक एक काल्पनिक टेनिस बॉल को दबाइए, और ढीला छोड़ दीजिए।'],
  ['Right upper arm', 'relaxed', 'Move the ball to your right upper arm, squeeze an imaginary watermelon between your arms for 5 seconds, and relax.', 'गेंद को अपनी दाहिनी ऊपरी बाँह में ले जाइए, 5 सेकंड तक बाँह के बीच एक काल्पनिक तरबूज़ को दबाइए, और ढीला छोड़ दीजिए।'],
  ['Left palm', 'relaxed', 'Move the ball to your left palm, clench your fist for 5 seconds, and relax.', 'गेंद को अपनी बाईं हथेली में ले जाइए, 5 सेकंड तक मुट्ठी भींचिए, और ढीला छोड़ दीजिए।'],
  ['Left forearm', 'relaxed', 'Move the ball to your left forearm, squeeze an imaginary tennis ball for 5 seconds, and relax.', 'गेंद को अपनी बाईं कलाई के ऊपर वाले हिस्से (फ़ोरआर्म) में ले जाइए, 5 सेकंड तक एक काल्पनिक टेनिस बॉल को दबाइए, और ढीला छोड़ दीजिए।'],
  ['Left upper arm', 'relaxed', 'Move the ball to your left upper arm, squeeze an imaginary watermelon between your arms for 5 seconds, and relax.', 'गेंद को अपनी बाईं ऊपरी बाँह में ले जाइए, 5 सेकंड तक बाँह के बीच एक काल्पनिक तरबूज़ को दबाइए, और ढीला छोड़ दीजिए।'],
  ['Centre of the chest', 'deep', 'Move the ball to the centre of your chest, expand and tighten your chest for 5 seconds, and relax.', 'गेंद को छाती के बीच में ले जाइए, 5 सेकंड तक छाती को फुलाकर कसिए, और ढीला छोड़ दीजिए।'],
  ['Throat', 'deep', 'Move the ball to your throat, gently tense your neck muscles for 5 seconds, and relax.', 'गेंद को अपने गले में ले जाइए, 5 सेकंड तक गर्दन की मांसपेशियों को हल्का सा कसिए, और ढीला छोड़ दीजिए।'],
  ['Jaw and cheeks', 'deep', 'Move the ball behind your nose, tense your jaw and cheeks as if biting an apple for 5 seconds, and relax.', 'गेंद को नाक के पीछे ले जाइए, 5 सेकंड तक जबड़े और गालों को ऐसे कसिए जैसे सेब काट रहे हों, और ढीला छोड़ दीजिए।'],
  ['Between the eyebrows', 'deep', 'Move the ball between your eyebrows, scrunch your eyes, eyebrows and nose for 5 seconds, and relax.', 'गेंद को भौंहों के बीच ले जाइए, 5 सेकंड तक आँखें, भौंहें और नाक सिकोड़िए, और ढीला छोड़ दीजिए।'],
  ['Up to the crown', 'deep', 'Slowly move the ball towards the crown of your head while inhaling for 4 counts and exhaling for 4 counts.', 'चार गिनती तक साँस लेते हुए और चार गिनती तक छोड़ते हुए, गेंद को धीरे-धीरे सिर के सबसे ऊपरी हिस्से की ओर ले जाइए।'],
  ['The ball leaves', 'deep', 'Take a deep breath and visualize the yellow ball leaving through the crown of your head and disappearing.', 'एक गहरी साँस लीजिए और देखिए कि पीली गेंद सिर के ऊपर से बाहर निकलकर ग़ायब हो रही है।'],
  ['Heavy and soft', 'deep', 'Allow your entire body to become heavy, soft and completely relaxed.', 'अपने पूरे शरीर को भारी, नरम और पूरी तरह आरामदायक हो जाने दीजिए।'],
  ['Peace and stillness', 'deep', 'Continue breathing naturally, remain still and enjoy the feeling of peace and relaxation.', 'स्वाभाविक रूप से साँस लेते रहिए, स्थिर रहिए, और शांति और आराम के इस एहसास का आनंद लीजिए।'],
]

export const PMR_STEP_KEYS = PMR_STEPS.map((_, i) => `pmr.step${String(i + 1).padStart(2, '0')}`)

const PMR_BLOCKS: BlockDef[] = PMR_STEPS.map(([title, stage, en, hi], i) => ({
  key: PMR_STEP_KEYS[i],
  title: `PMR ${i + 1} · ${title}`,
  stage,
  kind: 'standard',
  group: 'pmr',
  pauseAfterS: 4,
  cue: { en: [en], hi: [hi] },
  script: { en, hi },
  video: `/videos/pmr/step-${String(i + 1).padStart(2, '0')}.mp4`,
  spoken: {
    'en-IN': en,
    'hi-IN': hi,
    ...Object.fromEntries(Object.entries(PMR_SPOKEN).map(([code, lines]) => [code, lines![i]])),
  },
}))

const B: BlockDef[] = [
  /* ------------------------------------------------------------ shared */
  {
    key: 'personal.welcome',
    title: 'Welcome (with the client’s name)',
    stage: 'alert',
    kind: 'personal',
    group: 'common',
    pauseAfterS: 4,
    cue: {
      en: ['Greet by name', 'Comfortable position, body supported', 'Eyes close when ready'],
      hi: ['नाम लेकर अभिवादन', 'आरामदायक मुद्रा, शरीर को सहारा', 'तैयार हों तो आँखें बंद'],
    },
    script: {
      en: 'Hello {name}. This time is just for you, a time to rest. Find a position that feels comfortable, and let the chair or the bed hold the weight of your body. There is nothing you need to do right now. Whenever you are ready, let your eyes gently close.',
      hi: 'नमस्ते {name}। यह समय सिर्फ़ आपका है, आराम करने का समय। ऐसी मुद्रा में आ जाइए जो आपको आरामदायक लगे, और कुर्सी या बिस्तर को अपने शरीर का भार संभालने दीजिए। अभी आपको कुछ भी करने की ज़रूरत नहीं है। जब आप तैयार हों, धीरे से अपनी आँखें बंद कर लीजिए।',
    },
  },
  {
    key: 'common.settle',
    title: 'Settling in',
    stage: 'alert',
    kind: 'standard',
    group: 'common',
    pauseAfterS: 6,
    cue: {
      en: ['Notice the surface beneath you', 'Sounds become background', 'Nothing to do, nowhere to be'],
      hi: ['नीचे की सतह को महसूस करें', 'आवाज़ें पृष्ठभूमि बन जाएँ', 'कुछ करना नहीं, कहीं जाना नहीं'],
    },
    script: {
      en: 'Begin by noticing where your body is supported. Notice your back against the surface behind you, and your feet resting where they are. Notice the sounds around you, near and far, and let each one simply become part of the background. If thoughts come, that is fine. Let them come and let them go, like clouds passing across the sky. For now, there is nothing you need to do, and nowhere you need to be.',
      hi: 'शुरुआत कीजिए यह महसूस करके कि आपके शरीर को कहाँ-कहाँ सहारा मिल रहा है। अपनी पीठ को पीछे की सतह पर महसूस कीजिए, और अपने पैरों को, जहाँ वे टिके हैं। आसपास की आवाज़ों पर ध्यान दीजिए, पास की और दूर की, और हर आवाज़ को बस पृष्ठभूमि का हिस्सा बन जाने दीजिए। अगर विचार आएँ, तो कोई बात नहीं। उन्हें आने दीजिए और जाने दीजिए, जैसे आसमान में बादल गुज़रते हैं। अभी आपको कुछ भी करने की ज़रूरत नहीं है, और कहीं जाने की ज़रूरत नहीं है।',
    },
  },
  {
    key: 'common.breath',
    title: 'Slow breathing',
    stage: 'relaxed',
    kind: 'standard',
    group: 'common',
    pauseAfterS: 20,
    cue: {
      en: ['In through the nose, slowly', 'Out a little longer than in', 'Each out-breath softens the shoulders'],
      hi: ['नाक से धीरे साँस अंदर', 'साँस बाहर थोड़ी लंबी', 'हर साँस के साथ कंधे ढीले'],
    },
    script: {
      en: 'Now bring your attention to your breathing. Breathe in slowly through your nose… and breathe out, a little longer, a little slower. Again, breathe in… and let the breath flow out. There is no need to force anything. With every breath out, let your shoulders soften and drop a little. With every breath out, let go a little more. Just keep breathing like this, slow and easy, in your own rhythm.',
      hi: 'अब अपना ध्यान अपनी साँसों पर लाइए। नाक से धीरे-धीरे साँस अंदर लीजिए… और साँस बाहर छोड़िए, थोड़ा लंबा, थोड़ा धीमा। फिर से, साँस अंदर… और साँस को बाहर बह जाने दीजिए। कोई ज़ोर लगाने की ज़रूरत नहीं है। हर बार साँस छोड़ते हुए अपने कंधों को थोड़ा ढीला और नीचे होने दीजिए। हर बार साँस छोड़ते हुए थोड़ा और छोड़ दीजिए। बस इसी तरह साँस लेते रहिए, धीमे और आराम से, अपनी ही लय में।',
    },
  },
  {
    key: 'common.deepen',
    title: 'Deepening: ten steps down',
    stage: 'deep',
    kind: 'standard',
    group: 'common',
    pauseAfterS: 8,
    cue: {
      en: ['Ten steps down a gentle staircase', 'Each number, twice as relaxed', 'Reach the bottom: calm and safe'],
      hi: ['दस सीढ़ियाँ नीचे', 'हर गिनती के साथ दोगुना आराम', 'नीचे पहुँचकर: शांत और सुरक्षित'],
    },
    script: {
      en: 'Imagine a gentle staircase in front of you, with ten soft steps going down. In a moment I will count from ten down to one, and with each number you can take one step down and feel twice as relaxed. Ten… stepping down. Nine… letting go. Eight… deeper and deeper. Seven… six… the body heavy and calm. Five… four… drifting down. Three… two… almost there. And one. Now you are at the bottom of the stairs, calm, comfortable and safe.',
      hi: 'कल्पना कीजिए कि आपके सामने एक सीढ़ी है, जिसमें दस मुलायम सीढ़ियाँ नीचे की ओर जाती हैं। अभी मैं दस से एक तक उल्टी गिनती गिनूँगा/गिनूँगी, और हर गिनती के साथ आप एक सीढ़ी नीचे उतर सकते हैं और दोगुना आराम महसूस कर सकते हैं। दस… नीचे उतरते हुए। नौ… छोड़ते हुए। आठ… और गहरे, और गहरे। सात… छह… शरीर भारी और शांत। पाँच… चार… धीरे-धीरे नीचे। तीन… दो… लगभग पहुँच गए। और एक। अब आप सीढ़ियों के नीचे हैं, शांत, आराम में और सुरक्षित।',
    },
  },
  {
    key: 'common.anchor',
    title: 'Calm anchor: thumb and finger',
    stage: 'deep',
    kind: 'standard',
    group: 'common',
    pauseAfterS: 15,
    cue: {
      en: ['Press thumb and first finger together', 'Link the touch to this calm', 'Use it any time, anywhere'],
      hi: ['अंगूठा और पहली उंगली मिलाएँ', 'इस स्पर्श को इस शांति से जोड़ें', 'कभी भी, कहीं भी इस्तेमाल करें'],
    },
    script: {
      en: 'Now, gently press the tip of your thumb and the tip of your first finger together. Feel that small touch. And as you hold it, notice the calm you feel right now, in your body and in your breath. Let this touch and this calm become linked together. Hold it a little longer… and now let your fingers relax. Whenever you press your thumb and finger together like this, in daily life, this feeling of calm can return a little more easily each time.',
      hi: 'अब धीरे से अपने अंगूठे का सिरा और पहली उंगली का सिरा आपस में मिलाइए। उस छोटे से स्पर्श को महसूस कीजिए। और जब आप इसे थामे हुए हैं, तो उस शांति को महसूस कीजिए जो आप अभी अपने शरीर में और अपनी साँसों में महसूस कर रहे हैं। इस स्पर्श और इस शांति को आपस में जुड़ जाने दीजिए। थोड़ी देर और थामे रखिए… और अब अपनी उंगलियों को ढीला छोड़ दीजिए। रोज़मर्रा की ज़िंदगी में जब भी आप इस तरह अंगूठा और उंगली मिलाएँगे, यह शांति हर बार थोड़ी और आसानी से लौट सकती है।',
    },
  },
  {
    key: 'common.rest',
    title: 'Quiet rest',
    stage: 'deep',
    kind: 'standard',
    group: 'common',
    pauseAfterS: 60,
    cue: {
      en: ['A minute of quiet', 'Nothing to do but rest', 'I will speak again soon'],
      hi: ['एक मिनट की शांति', 'बस आराम करना है', 'मैं थोड़ी देर में फिर बोलूँगा/बोलूँगी'],
    },
    script: {
      en: 'For the next little while, I will be quiet, and you can simply rest. There is nothing to do and nothing to think about. Just rest, and enjoy this calm. I will speak again soon.',
      hi: 'अगले कुछ समय के लिए मैं चुप रहूँगा/रहूँगी, और आप बस आराम कर सकते हैं। कुछ करने की ज़रूरत नहीं, कुछ सोचने की ज़रूरत नहीं। बस आराम कीजिए, और इस शांति का आनंद लीजिए। मैं थोड़ी देर में फिर बोलूँगा/बोलूँगी।',
    },
  },
  {
    key: 'common.return',
    title: 'Coming back: count one to five',
    stage: 'return',
    kind: 'standard',
    group: 'common',
    pauseAfterS: 3,
    cue: {
      en: ['Count up from one to five', 'Energy returning, body waking', 'Five: eyes open, alert and refreshed'],
      hi: ['एक से पाँच तक गिनती', 'ऊर्जा लौट रही है, शरीर जाग रहा है', 'पाँच: आँखें खोलें, सजग और तरोताज़ा'],
    },
    script: {
      en: 'In a moment I will count from one up to five. With each number you will come back a little more, bringing this calm with you. One… beginning to come back. Two… noticing the room around you, the sounds, the surface beneath you. Three… moving your fingers and toes. Four… taking a deeper breath, feeling energy return. And five… opening your eyes, awake, alert and refreshed.',
      hi: 'अभी मैं एक से पाँच तक गिनती गिनूँगा/गिनूँगी। हर गिनती के साथ आप थोड़ा और वापस आएँगे, इस शांति को अपने साथ लेकर। एक… वापस आना शुरू करते हुए। दो… आसपास के कमरे को, आवाज़ों को, नीचे की सतह को महसूस करते हुए। तीन… अपनी उंगलियाँ और पैरों की उंगलियाँ हिलाते हुए। चार… एक गहरी साँस लेते हुए, ऊर्जा को लौटते महसूस करते हुए। और पाँच… आँखें खोलिए, जागे हुए, सजग और तरोताज़ा।',
    },
  },
  {
    key: 'personal.closing',
    title: 'Closing (with the client’s name)',
    stage: 'return',
    kind: 'personal',
    group: 'common',
    pauseAfterS: 2,
    cue: {
      en: ['Well done, by name', 'Take the calm into the day', 'Anchor is always there'],
      hi: ['नाम लेकर शाबाशी', 'शांति को दिन में साथ ले जाएँ', 'एंकर हमेशा आपके पास है'],
    },
    script: {
      en: 'Well done, {name}. Take a moment before you get up. Take this calm with you into the rest of your day, and remember that your anchor, thumb and finger together, is always with you.',
      hi: 'बहुत अच्छे, {name}। उठने से पहले एक पल रुकिए। इस शांति को अपने पूरे दिन में साथ ले जाइए, और याद रखिए कि आपका एंकर, अंगूठा और उंगली साथ मिलाना, हमेशा आपके पास है।',
    },
  },

  /* ------------------------------------------------- progressive muscle relaxation */
  ...PMR_BLOCKS,

  /* ------------------------------------------------- autogenic training */
  {
    key: 'ag.intro',
    title: 'Autogenic: how it works',
    stage: 'relaxed',
    kind: 'standard',
    group: 'autogenic',
    pauseAfterS: 3,
    cue: {
      en: ['Repeat each phrase silently', 'Passive attention: let it happen', 'No effort, no forcing'],
      hi: ['हर वाक्य मन में दोहराएँ', 'सहज ध्यान: होने दें', 'कोई ज़ोर नहीं, कोई ज़बरदस्ती नहीं'],
    },
    script: {
      en: 'I will now say some simple phrases. Repeat each one silently to yourself, slowly, and let your attention rest on that part of the body. You do not need to make anything happen. Just notice, and let it happen by itself.',
      hi: 'अब मैं कुछ सरल वाक्य बोलूँगा/बोलूँगी। हर वाक्य को धीरे-धीरे मन ही मन दोहराइए, और अपना ध्यान शरीर के उस हिस्से पर टिकने दीजिए। आपको कुछ भी ज़बरदस्ती करने की ज़रूरत नहीं है। बस महसूस कीजिए, और इसे अपने आप होने दीजिए।',
    },
  },
  {
    key: 'ag.heavy',
    title: 'Autogenic: heaviness',
    stage: 'relaxed',
    kind: 'standard',
    group: 'autogenic',
    pauseAfterS: 20,
    cue: {
      en: ['“My right arm is heavy” (×3)', '“My arms and legs are heavy”', '“I am completely calm”'],
      hi: ['“मेरी दाहिनी बाँह भारी है” (×3)', '“मेरे हाथ और पैर भारी हैं”', '“मैं पूरी तरह शांत हूँ”'],
    },
    script: {
      en: 'My right arm is heavy. … My right arm is heavy. … My right arm is heavy. … My left arm is heavy. … Both my arms are heavy. … My legs are heavy. … My arms and legs are heavy and relaxed. … I am completely calm.',
      hi: 'मेरी दाहिनी बाँह भारी है। … मेरी दाहिनी बाँह भारी है। … मेरी दाहिनी बाँह भारी है। … मेरी बाईं बाँह भारी है। … मेरी दोनों बाँहें भारी हैं। … मेरे पैर भारी हैं। … मेरे हाथ और पैर भारी और ढीले हैं। … मैं पूरी तरह शांत हूँ।',
    },
  },
  {
    key: 'ag.warm',
    title: 'Autogenic: warmth',
    stage: 'deep',
    kind: 'standard',
    group: 'autogenic',
    pauseAfterS: 20,
    cue: {
      en: ['“My right arm is warm” (×3)', '“My arms and legs are warm”', '“I am completely calm”'],
      hi: ['“मेरी दाहिनी बाँह गर्म है” (×3)', '“मेरे हाथ और पैर गर्म हैं”', '“मैं पूरी तरह शांत हूँ”'],
    },
    script: {
      en: 'My right arm is warm. … My right arm is warm. … My right arm is warm. … My left arm is warm. … My arms are warm. … My legs are warm. … My arms and legs are heavy and warm. … I am completely calm.',
      hi: 'मेरी दाहिनी बाँह गर्म है। … मेरी दाहिनी बाँह गर्म है। … मेरी दाहिनी बाँह गर्म है। … मेरी बाईं बाँह गर्म है। … मेरी बाँहें गर्म हैं। … मेरे पैर गर्म हैं। … मेरे हाथ और पैर भारी और गर्म हैं। … मैं पूरी तरह शांत हूँ।',
    },
  },
  {
    key: 'ag.heart',
    title: 'Autogenic: calm heartbeat',
    stage: 'deep',
    kind: 'standard',
    group: 'autogenic',
    pauseAfterS: 15,
    caution: 'Leave this block out for clients with heart conditions or health anxiety focused on the heart.',
    cue: {
      en: ['“My heartbeat is calm and regular” (×3)', 'Skip for heart conditions or cardiac anxiety'],
      hi: ['“मेरी धड़कन शांत और नियमित है” (×3)', 'हृदय रोग या दिल की चिंता हो तो छोड़ें'],
    },
    script: {
      en: 'My heartbeat is calm and regular. … My heartbeat is calm and regular. … My heartbeat is calm and regular. … I am completely calm.',
      hi: 'मेरी धड़कन शांत और नियमित है। … मेरी धड़कन शांत और नियमित है। … मेरी धड़कन शांत और नियमित है। … मैं पूरी तरह शांत हूँ।',
    },
  },
  {
    key: 'ag.breath',
    title: 'Autogenic: easy breathing',
    stage: 'deep',
    kind: 'standard',
    group: 'autogenic',
    pauseAfterS: 15,
    cue: {
      en: ['“My breathing is calm and easy” (×3)', '“It breathes me”'],
      hi: ['“मेरी साँस शांत और सहज है” (×3)', '“साँस अपने आप चल रही है”'],
    },
    script: {
      en: 'My breathing is calm and easy. … My breathing is calm and easy. … My breathing is calm and easy. … It breathes me. … I am completely calm.',
      hi: 'मेरी साँस शांत और सहज है। … मेरी साँस शांत और सहज है। … मेरी साँस शांत और सहज है। … साँस अपने आप चल रही है। … मैं पूरी तरह शांत हूँ।',
    },
  },
  {
    key: 'ag.solar',
    title: 'Autogenic: warm stomach',
    stage: 'deep',
    kind: 'standard',
    group: 'autogenic',
    pauseAfterS: 15,
    cue: {
      en: ['“My stomach area is warm” (×3)', 'Warmth spreading from the centre'],
      hi: ['“मेरे पेट का हिस्सा गर्म है” (×3)', 'बीच से फैलती गर्माहट'],
    },
    script: {
      en: 'My stomach area is warm. … My stomach area is warm. … My stomach area is warm. … Warmth spreads gently from the centre of my body. … I am completely calm.',
      hi: 'मेरे पेट का हिस्सा गर्म है। … मेरे पेट का हिस्सा गर्म है। … मेरे पेट का हिस्सा गर्म है। … गर्माहट धीरे-धीरे शरीर के बीच से फैल रही है। … मैं पूरी तरह शांत हूँ।',
    },
  },
  {
    key: 'ag.forehead',
    title: 'Autogenic: cool forehead',
    stage: 'deep',
    kind: 'standard',
    group: 'autogenic',
    pauseAfterS: 20,
    cue: {
      en: ['“My forehead is pleasantly cool” (×3)', 'Clear, calm mind'],
      hi: ['“मेरा माथा सुखद ठंडा है” (×3)', 'साफ़, शांत मन'],
    },
    script: {
      en: 'My forehead is pleasantly cool. … My forehead is pleasantly cool. … My forehead is pleasantly cool. … My mind is clear and calm. … I am completely calm.',
      hi: 'मेरा माथा सुखद रूप से ठंडा है। … मेरा माथा सुखद रूप से ठंडा है। … मेरा माथा सुखद रूप से ठंडा है। … मेरा मन साफ़ और शांत है। … मैं पूरी तरह शांत हूँ।',
    },
  },
  {
    key: 'ag.close',
    title: 'Autogenic: taking back',
    stage: 'return',
    kind: 'standard',
    group: 'autogenic',
    pauseAfterS: 3,
    cue: {
      en: ['“Arms firm”: bend and stretch the arms', '“Breathe deeply”', '“Eyes open”'],
      hi: ['“बाँहें मज़बूत”: बाँहें मोड़ें और फैलाएँ', '“गहरी साँस”', '“आँखें खोलें”'],
    },
    script: {
      en: 'Now we finish the exercise. Arms firm: bend your arms and stretch them firmly a few times. Breathe deeply. And eyes open. Take a moment to look around you, feeling calm, alert and refreshed.',
      hi: 'अब हम अभ्यास समाप्त करते हैं। बाँहें मज़बूत: अपनी बाँहों को मोड़िए और कुछ बार ज़ोर से फैलाइए। गहरी साँस लीजिए। और आँखें खोलिए। एक पल अपने आसपास देखिए, शांत, सजग और तरोताज़ा महसूस करते हुए।',
    },
  },

  /* ------------------------------------------------- safe-place imagery */
  {
    key: 'sp.intro',
    title: 'Safe place: arriving',
    stage: 'relaxed',
    kind: 'standard',
    group: 'safeplace',
    pauseAfterS: 6,
    cue: {
      en: ['Imagination takes you to a safe place', 'Real or imagined, entirely yours', 'Arrive slowly'],
      hi: ['कल्पना आपको सुरक्षित जगह ले जाए', 'असली या काल्पनिक, पूरी तरह आपकी', 'धीरे-धीरे पहुँचें'],
    },
    script: {
      en: 'Now let your imagination take you to a place where you feel completely safe and at ease. It may be a place you know, or a place you create right now. It belongs only to you, and nothing can disturb you there. Take your time, and let yourself arrive.',
      hi: 'अब अपनी कल्पना को आपको एक ऐसी जगह ले जाने दीजिए जहाँ आप पूरी तरह सुरक्षित और सहज महसूस करते हैं। यह कोई जगह हो सकती है जिसे आप जानते हैं, या कोई जगह जो आप अभी बना रहे हैं। यह सिर्फ़ आपकी है, और वहाँ कुछ भी आपको परेशान नहीं कर सकता। अपना समय लीजिए, और खुद को वहाँ पहुँचने दीजिए।',
    },
  },
  {
    key: 'personal.safeplace',
    title: 'Their safe place (in their words)',
    stage: 'deep',
    kind: 'personal',
    group: 'safeplace',
    pauseAfterS: 15,
    cue: {
      en: ['Name their place: {safePlace}', 'Use their own details', 'You are there now'],
      hi: ['उनकी जगह का नाम लें: {safePlace}', 'उनके अपने शब्द', 'आप अभी वहीं हैं'],
    },
    script: {
      en: 'You are there now, {name}. {safePlace}. Notice how it feels to be here. This is your place, calm and safe, and you can stay as long as you like.',
      hi: '{name}, आप अभी वहीं हैं। {safePlace}। महसूस कीजिए कि यहाँ होना कैसा लगता है। यह आपकी जगह है, शांत और सुरक्षित, और आप जितनी देर चाहें यहाँ रह सकते हैं।',
    },
  },
  {
    key: 'sp.senses',
    title: 'Safe place: the senses',
    stage: 'deep',
    kind: 'standard',
    group: 'safeplace',
    pauseAfterS: 20,
    cue: {
      en: ['What you see: colours, light', 'What you hear', 'What you feel: warmth, air, ground'],
      hi: ['क्या दिख रहा है: रंग, रोशनी', 'क्या सुनाई दे रहा है', 'क्या महसूस हो रहा है: गर्माहट, हवा, ज़मीन'],
    },
    script: {
      en: 'Look around your safe place. Notice the colours, and the quality of the light. … Now listen. What can you hear here? Perhaps sounds close by, perhaps sounds far away. … Now notice what you can feel: the temperature of the air on your skin, what is beneath you. … Perhaps there is a scent here too. Let every sense tell you: here, I am safe.',
      hi: 'अपनी सुरक्षित जगह में चारों ओर देखिए। रंगों पर ध्यान दीजिए, और रोशनी कैसी है। … अब सुनिए। यहाँ आपको क्या सुनाई दे रहा है? शायद पास की आवाज़ें, शायद दूर की। … अब महसूस कीजिए: त्वचा पर हवा का तापमान, आपके नीचे क्या है। … शायद यहाँ कोई ख़ुशबू भी हो। हर इंद्रिय को आपसे कहने दीजिए: यहाँ मैं सुरक्षित हूँ।',
    },
  },
  {
    key: 'sp.rest',
    title: 'Safe place: resting there',
    stage: 'deep',
    kind: 'standard',
    group: 'safeplace',
    pauseAfterS: 45,
    cue: {
      en: ['Rest in the safe place', 'Nothing can disturb you here', 'Quiet time'],
      hi: ['सुरक्षित जगह में आराम', 'यहाँ कुछ भी परेशान नहीं कर सकता', 'शांत समय'],
    },
    script: {
      en: 'Now simply rest in your safe place. Let the calm of this place soak into you, into every part of your body. Nothing can disturb you here. I will be quiet for a little while.',
      hi: 'अब बस अपनी सुरक्षित जगह में आराम कीजिए। इस जगह की शांति को अपने अंदर, अपने शरीर के हर हिस्से में समा जाने दीजिए। यहाँ कुछ भी आपको परेशान नहीं कर सकता। मैं थोड़ी देर के लिए चुप रहूँगा/रहूँगी।',
    },
  },
  {
    key: 'sp.leave',
    title: 'Safe place: leaving, and returning any time',
    stage: 'return',
    kind: 'standard',
    group: 'safeplace',
    pauseAfterS: 4,
    cue: {
      en: ['Time to leave, for now', 'You can return any time', 'The anchor brings it back'],
      hi: ['अभी के लिए जाने का समय', 'आप कभी भी लौट सकते हैं', 'एंकर इसे वापस लाता है'],
    },
    script: {
      en: 'In a moment it will be time to leave your safe place, for now. Know that it is always there, and you can return whenever you wish. Your anchor, thumb and finger together, can bring a little of this calm back to you, any time, anywhere.',
      hi: 'थोड़ी देर में अपनी सुरक्षित जगह से जाने का समय होगा, अभी के लिए। जान लीजिए कि यह हमेशा वहाँ है, और आप जब चाहें लौट सकते हैं। आपका एंकर, अंगूठा और उंगली साथ मिलाना, इस शांति का थोड़ा सा हिस्सा कभी भी, कहीं भी आपके पास वापस ला सकता है।',
    },
  },
]

export const BLOCKS: Record<string, BlockDef> = Object.fromEntries(B.map((b) => [b.key, b]))
export const BLOCK_LIST = B

export const PROTOCOLS: ProtocolDef[] = [
  {
    key: 'pmr',
    title: 'Progressive muscle relaxation',
    titleHi: 'प्रगतिशील मांसपेशी विश्राम',
    summary: 'A glowing ball of light travels through the body in 25 short steps: tense each part for 5 seconds, then let go. Each step has its own video.',
    basis: 'Jacobson’s tense-and-release, with ball-of-light imagery and paced breathing.',
    blocks: ['personal.welcome', ...PMR_STEP_KEYS, 'common.return', 'personal.closing'],
  },
  {
    key: 'autogenic',
    title: 'Autogenic training',
    titleHi: 'ऑटोजेनिक प्रशिक्षण',
    summary: 'Silent repetition of the standard formulas: heaviness, warmth, heartbeat, breathing, stomach, forehead.',
    basis: 'Schultz’s standard exercises with the traditional taking-back.',
    blocks: [
      'personal.welcome',
      'common.settle',
      'common.breath',
      'ag.intro',
      'ag.heavy',
      'ag.warm',
      'ag.heart',
      'ag.breath',
      'ag.solar',
      'ag.forehead',
      'common.anchor',
      'ag.close',
      'personal.closing',
    ],
  },
  {
    key: 'safeplace',
    title: 'Safe-place imagery',
    titleHi: 'सुरक्षित जगह की कल्पना',
    summary: 'Guided imagery into the client’s own safe place, deepened through the senses and linked to an anchor.',
    basis: 'Standard safe-place / calm-place resourcing.',
    blocks: [
      'personal.welcome',
      'common.settle',
      'common.breath',
      'common.deepen',
      'sp.intro',
      'personal.safeplace',
      'sp.senses',
      'sp.rest',
      'common.anchor',
      'sp.leave',
      'common.return',
      'personal.closing',
    ],
  },
]

export const PROTOCOL_BY_KEY = Object.fromEntries(PROTOCOLS.map((p) => [p.key, p]))

/** Fills in {name} and {safePlace}. Missing values become a visible placeholder. */
export function fillScript(text: string, vars: { name?: string; safePlace?: string }) {
  return text
    .replace(/\{name\}/g, vars.name?.trim() || '[name]')
    .replace(/\{safePlace\}/g, vars.safePlace?.trim() || '[safe place]')
}

/** A rough reading time for a script, for planning before anything is recorded. */
export function estimateSpeechS(text: string, lang: Lang) {
  const words = text.split(/\s+/).filter(Boolean).length
  const pauses = (text.match(/…/g) || []).length * 1.5
  return Math.round(words / (lang === 'hi' ? 1.9 : 2.1) + pauses)
}

/* Module 1: what the therapist can say when pressing "Body prompt". Body sense is
   carried by spoken prompts and the client's own anchor (no phone vibration). */
export const BODY_PROMPTS: Record<Lang, string[]> = {
  en: [
    'Notice the weight of your hands, resting.',
    'Let your jaw soften, teeth slightly apart.',
    'Feel the breath moving at your belly.',
    'Press thumb and finger together: your anchor.',
    'Notice warmth spreading down your arms.',
    'Let your feet feel heavy, and grounded.',
    'Let your shoulders sink a little lower.',
    'Notice the space between your eyebrows softening.',
  ],
  hi: [
    'अपने हाथों का भार महसूस कीजिए, आराम करते हुए।',
    'जबड़े को ढीला होने दीजिए, दाँत थोड़े अलग।',
    'पेट पर चलती साँस को महसूस कीजिए।',
    'अंगूठा और उंगली मिलाइए: आपका एंकर।',
    'बाँहों में नीचे फैलती गर्माहट महसूस कीजिए।',
    'पैरों को भारी और ज़मीन से जुड़ा महसूस कीजिए।',
    'कंधों को थोड़ा और नीचे बैठने दीजिए।',
    'भौंहों के बीच की जगह को नरम होते महसूस कीजिए।',
  ],
}

/** Module 1 cue cards per stage, short, for therapists who improvise. */
export const STAGE_CUES: Record<Stage, Record<Lang, string[]>> = {
  alert: {
    en: ['Welcome, get comfortable', 'Notice the scene and the sounds', 'Follow the circle: in… and out'],
    hi: ['स्वागत, आराम से बैठें', 'दृश्य और आवाज़ों पर ध्यान', 'घेरे के साथ: अंदर… और बाहर'],
  },
  relaxed: {
    en: ['Eyes close when ready', 'Out-breath longer than in-breath', 'Body heavier with each breath'],
    hi: ['तैयार हों तो आँखें बंद', 'साँस छोड़ना लंबा', 'हर साँस के साथ शरीर भारी'],
  },
  deep: {
    en: ['Drifting deeper, sounds far away', 'Use the anchor: thumb and finger', 'Quiet: let them rest'],
    hi: ['और गहरे, आवाज़ें दूर', 'एंकर: अंगूठा और उंगली', 'शांति: आराम करने दें'],
  },
  return: {
    en: ['Count up one to five', 'Fingers and toes moving', 'Eyes open, refreshed'],
    hi: ['एक से पाँच तक गिनती', 'उंगलियाँ हिलाएँ', 'आँखें खोलें, तरोताज़ा'],
  },
}

/** Spoken when the therapist presses Ground (one-press safety exit). */
export const GROUNDING_SCRIPT: Record<Lang, string[]> = {
  en: [
    'You are safe. You are here, in this room.',
    'Feel your feet on the floor. Press them down.',
    'Open your eyes when you are ready. Look around and name three things you can see.',
    'Take a slow breath. Well done.',
  ],
  hi: [
    'आप सुरक्षित हैं। आप यहीं हैं, इस कमरे में।',
    'अपने पैरों को ज़मीन पर महसूस कीजिए। उन्हें नीचे दबाइए।',
    'जब तैयार हों, आँखें खोलिए। चारों ओर देखिए और तीन चीज़ों के नाम लीजिए जो आपको दिख रही हैं।',
    'एक धीमी साँस लीजिए। बहुत अच्छे।',
  ],
}
