// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// «Вимова» (js/game-say.js): the microphone read on the audio thread. The old ScriptProcessor ran on the page's own thread
// and lost pieces of the take while a PDF page was busy (owner's 📋 report 2026-12-08: 7.8 s of reading, 4.3 s of audio,
// Azure heard none of the words). Blocks of 2048 samples are sent to the page as they fill.
class SayMicProcessor extends AudioWorkletProcessor {
    constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; }
    process(inputs) {
        const ch = inputs[0] && inputs[0][0];
        if (ch) {
            for (let i = 0; i < ch.length; i++) {
                this.buf[this.n++] = ch[i];
                if (this.n === this.buf.length) { this.port.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(2048); this.n = 0; }
            }
        }
        return true;
    }
}
registerProcessor('say-mic', SayMicProcessor);
