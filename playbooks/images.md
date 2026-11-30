# Making images

## Rule 1: AI never writes Arabic text
Generate the photo or illustration **without text**, then put text on top with the real font (Readex Pro) using the templates. AI-drawn Arabic comes out garbled.

## Templates (Espresso style)
Source: `docs/style-guide/index.html`. Example render: `assets/brand/cover-template-example.html` (HTML → PNG with Playwright, 1080×1920).
| Use | Size | Ground |
|---|---|---|
| Story: coffee fact, question box, glossary | 1080×1920 | bean `#4A2A20` |
| Story: quiz, this-or-that, true/false | 1080×1920 | sunflower `#FFC425` |
| Feed post | 1080×1350 | bean |
| X image | 1600×900 | bean |
| Video cover (TikTok/Reels/Spotlight) | 1080×1920 | photo + dark gradient at the bottom |
Every design has one highlighted word or number in yellow (never a price), and the mascot with the wordmark at the bottom center.

## Photos (Higgsfield, gpt_image_2_6, quality high, 2k)
Base prompt (add the subject):
> [SUBJECT] on dark walnut wood, warm low amber light, soft steam, espresso-brown palette, one sunflower-yellow accent, shallow depth of field, cozy specialty café mood. Subject in the upper half; lower 40% calm and empty for a headline. No people, no hands, no text, no letters, no logos. Vertical 9:16.

Cost about 2 credits each. Check `higgsfield account status` before a big batch.

## Mascot
- Stickers (transparent): `assets/mascot/`, covering hello, QR phone, sleepy, celebrate, thinking, pointing (new café), running.
- New pose: gpt_image_2_6 + reference `assets/brand/mascot-original.png` + `--background transparent`. The prompt must say: same character and style, entirely yellow with a cream belly, no back spikes, no green, no circle, no text.
- Never recolor or redraw the mascot by hand. Never put it on the sage circle except in the official logo.

## Partner cafés
Use the café's real photos when it provides them (better than AI). Use AI only for mood shots, never fake versions of a real café.
