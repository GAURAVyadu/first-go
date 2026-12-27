# First Go

A private speaking and storytelling coach. Tap once, talk, and see how your thoughts travelled: where you got stuck, looped back to the same idea, or took a side road.

- **Thought map**: every idea as a stop on a line, across Setup, Struggle, Turn, Result and Point
- **Story logic**: which steps are joined by “but” or “so”, what is at stake, what changed, and the key moment
- **Mind map**: the core idea in the middle, repeats and missing parts at a glance
- **Script builder**: answer six questions out loud, get a script, then practise it from full text to no notes
- **Tone line by line**: pitch, emphasis and speed on every word, and how each part of the story sounded
- **Study mode**: map a clip of a great talker and see it beside yours
- **One fix per take**, then go again and compare
- **Voice**: pace, pitch movement, loudness, line endings, smoothness, next to a speaker you choose
- **Drills** for repeating, wandering, freezing, fillers, rough voice and clarity

Free, installable, and works offline. All audio stays on the device. It runs two open models in the browser with [Transformers.js](https://github.com/huggingface/transformers.js): OpenAI Whisper (speech to text) and all-MiniLM-L6-v2 (meaning).

Plain HTML, CSS and JavaScript with no build step. `engine.js` listens, `hear.js` gets timed words, `flow.js` maps the thoughts, `story.js` reads the logic and builds scripts, `maps.js` draws, `worker.js` runs the models, `app.js` is the interface.
