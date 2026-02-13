document.addEventListener("DOMContentLoaded", function (event) {

    // 1. init audio context
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // adding global gain
    const globalGain = audioCtx.createGain();
    globalGain.gain.setValueAtTime(0.3, audioCtx.currentTime); // was .8
    globalGain.connect(audioCtx.destination);

    // adding control state for synth mode/modulation
    let currentSynthMode = 'additive';
    let modulationValue = 100;
    let lfoRateValue = 2.0;

    // adding event listeners for synth mode/modulation controls
    const modeSelector = document.getElementById('synthMode');
    const modKnob = document.getElementById('modKnob');
    const lfoKnob = document.getElementById('lfoRate');

    if(modeSelector) {
        modeSelector.addEventListener('change', (e) => {
            currentSynthMode = e.target.value;
            console.log("Mode set to: ", currentSynthMode); // for debugging
        });
    }

    if(modKnob) {
        modKnob.addEventListener('input', (e) => {
            modulationValue = parseFloat(e.target.value);
        });
    }

    if(lfoKnob) {
        lfoKnob.addEventListener('input', (e) => {
            lfoRateValue = parseFloat(e.target.value);
        });
    }

    // 2. map keys to frequencies (from assignment)
    const keyboardFrequencyMap = {
        '90': 261.625565300598634,  //Z - C
        '83': 277.182630976872096, //S - C#
        '88': 293.664767917407560,  //X - D
        '68': 311.126983722080910, //D - D#
        '67': 329.627556912869929,  //C - E
        '86': 349.228231433003884,  //V - F
        '71': 369.994422711634398, //G - F#
        '66': 391.995435981749294,  //B - G
        '72': 415.304697579945138, //H - G#
        '78': 440.000000000000000,  //N - A
        '74': 466.163761518089916, //J - A#
        '77': 493.883301256124111,  //M - B
        '81': 523.251130601197269,  //Q - C
        '50': 554.365261953744192, //2 - C#
        '87': 587.329535834815120,  //W - D
        '51': 622.253967444161821, //3 - D#
        '69': 659.255113825739859,  //E - E
        '82': 698.456462866007768,  //R - F
        '53': 739.988845423268797, //5 - F#
        '84': 783.990871963498588,  //T - G
        '54': 830.609395159890277, //6 - G#
        '89': 880.000000000000000,  //Y - A
        '55': 932.327523036179832, //7 - A#
        '85': 987.766602512248223,  //U - B
    };

    // 3. keep track of active oscillators to stop them later
    const activeOscillators = {};

    // adding the "extra step" - convert hex color (#ff0000) to RGB number
    // this is the helper function
    function hexToRgb(hex) {
        const bigint = parseInt(hex.replace('#', ''), 16);
        const r = (bigint >> 16) & 255;
        const g = (bigint >> 8) & 255;
        const b = bigint & 255;
        return { r, g, b };
    }

    // 4. play a note (updating for ADSR/polyphony)
    function playNote(key) {
        if (audioCtx.state === 'suspended') audioCtx.resume(); // added for ADSR/polyphony

        // const osc = audioCtx.createOscillator();
        const freq = keyboardFrequencyMap[key]; // get frequency for converter

        // voice gain -- handles the ADSR for this specific note
        const voiceGain = audioCtx.createGain();
        voiceGain.connect(globalGain);
        
        const oscillators = [];

        // mode switching
        if (currentSynthMode === 'additive') {
            // additive: stack 3 sine waves
            const ratios = [1, 2, 3];
            ratios.forEach((ratio, index) => {
                const osc = audioCtx.createOscillator();
                const oscGain = audioCtx.createGain();

                const detune = (index * modulationValue);

                osc.frequency.value = (freq * ratio) + detune;
                oscGain.gain.value = 0.3 / (index + 1);

                osc.connect(oscGain);
                oscGain.connect(voiceGain);

                osc.start();
                oscillators.push(osc);
            });
        } else if (currentSynthMode === 'am') {
            // AM
            const carrier = audioCtx.createOscillator();
            const modulator = audioCtx.createOscillator();
            const modGain = audioCtx.createGain();
            const carrierGain = audioCtx.createGain();

            carrier.frequency.value = freq;
            modulator.frequency.value = modulationValue;

            modGain.gain.value = 0.5;
            carrierGain.gain.value = 0.5;

            modulator.connect(modGain);
            modGain.connect(carrierGain.gain);

            carrier.connect(carrierGain);
            carrierGain.connect(voiceGain);

            carrier.start();
            modulator.start();
            oscillators.push(carrier, modulator);

        } else if (currentSynthMode === 'fm') {
            // FM
            const carrier = audioCtx.createOscillator();
            const modulator = audioCtx.createOscillator();
            const modIndex = audioCtx.createGain();

            carrier.frequency.value = freq;
            modulator.frequency.value = modulationValue; // controlled by slider
            modIndex.gain.value = 1000; 

            modulator.connect(modIndex);
            modIndex.connect(carrier.frequency);

            carrier.connect(voiceGain);

            carrier.start();
            modulator.start();
            oscillators.push(carrier, modulator);
        }

        // LFO
        const lfo = audioCtx.createOscillator();
        const lfoDepth = audioCtx.createGain();

        lfo.frequency.value = lfoRateValue; // slider
        lfoDepth.gain.value = 15; // wobbly amount

        lfo.connect(lfoDepth);

        // LFO to main carrier
        if (oscillators.length > 0) {
            lfoDepth.connect(oscillators[0].frequency);
        }

        lfo.start();
        oscillators.push(lfo); // add to array so it stops w note stop

        // envelope (ADSR)
        voiceGain.gain.setValueAtTime(0, audioCtx.currentTime);
        voiceGain.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 0.05);

        // visualization (background color)
        const startHex = document.getElementById('startColor').value;
        const endHex = document.getElementById('endColor').value;
        const startRGB = hexToRgb(startHex);
        const endRGB = hexToRgb(endHex);

        const minFreq = 261.625565300598634; // C4
        const maxFreq = 987.766602512248223; // B5
        let ratio = (freq - minFreq) / (maxFreq - minFreq);
        if (ratio < 0) ratio = 0;
        if (ratio > 1) ratio = 1;

        const r = Math.round(startRGB.r + (endRGB.r - startRGB.r) * ratio);
        const g = Math.round(startRGB.g + (endRGB.g - startRGB.g) * ratio);
        const b = Math.round(startRGB.b + (endRGB.b - startRGB.b) * ratio);

        document.body.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
        const brightness = Math.round(((parseInt(r) * 299) + (parseInt(g) * 587) + (parseInt(b) * 114)) / 1000);
        document.body.style.color = (brightness > 125) ? 'black' : 'white';

        // store active note
        activeOscillators[key] = {
            oscillators: oscillators,
            gain: voiceGain
        };
    }

    // 5. handle key down
    function keyDown(event) {
        // get the key code
        const key = (event.detail || event.which).toString();
        // play only if mapped
        if (keyboardFrequencyMap[key] && !activeOscillators[key]) {
            playNote(key);
        }
    }

    // 6. handle key up
    function keyUp(event) {
        const key = (event.detail || event.which).toString();
        const note = activeOscillators[key];

        // stop osc if exists AND adding release envelope
        if (keyboardFrequencyMap[key] && note) {
            const now = audioCtx.currentTime;
            const releaseTime = 0.2;

            // release envelope
            note.gain.gain.cancelScheduledValues(now); // cancel unfinished attack ramps
            note.gain.gain.setValueAtTime(note.gain.gain.value, now); // lock current val, stops popping(?)
            note.gain.gain.exponentialRampToValueAtTime(0.001, now + releaseTime); // fade exponentially to near-0
            
            // stop oscillators
            note.oscillators.forEach(osc => {
                osc.stop(now + releaseTime + 0.05);
            });

            delete activeOscillators[key];
        }
    }

    // 7. event listeners
    window.addEventListener('keydown', keyDown, false);
    window.addEventListener('keyup', keyUp, false);
});