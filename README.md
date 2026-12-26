# First Go

A private speaking and storytelling coach. Tap once, talk, and see how your thoughts travelled: where you got stuck, looped back to the same idea, or took a side road.

- **Thought map**: every idea as a stop on a line, across Setup, Struggle, Turn, Result and Point
- **One fix per take**, then go again and compare
- **Voice**: pace, pitch movement, loudness, line endings, smoothness, next to a speaker you choose
- **Drills** for repeating, wandering, freezing, fillers, rough voice and clarity

Free, installable, and works offline. All audio stays on the device. It runs two open models in the browser with [Transformers.js](https://github.com/huggingface/transformers.js): OpenAI Whisper (speech to text) and all-MiniLM-L6-v2 (meaning).

Plain HTML, CSS and JavaScript with no build step. `engine.js` listens, `flow.js` maps the thoughts, `worker.js` runs the models, `app.js` is the interface.
