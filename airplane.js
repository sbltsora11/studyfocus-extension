(() => {
  let audioContext;
  let volume;
  let playing = false;

  function startSound() {
    if (!audioContext) {
      audioContext = new AudioContext();
      const buffer = audioContext.createBuffer(2, audioContext.sampleRate * 3, audioContext.sampleRate);
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const data = buffer.getChannelData(channel);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      const noise = audioContext.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = audioContext.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      volume = audioContext.createGain();
      volume.gain.value = 0.15;
      noise.connect(filter).connect(volume).connect(audioContext.destination);
      noise.start();
    }
    return audioContext.resume();
  }

  function addControls() {
    if (!/^\/pomodoro\/?$/.test(location.pathname)) return;
    const airplane = document.querySelector('[title="Airplane Cabin"]');
    if (!airplane || document.getElementById('studyfocus-airplane-extension')) return;

    const controls = document.createElement('div');
    controls.id = 'studyfocus-airplane-extension';
    controls.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px;color:white;font:12px sans-serif';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '✈️ Phát tiếng máy bay';
    button.style.cssText = 'cursor:pointer;padding:6px 8px;border:1px solid white;border-radius:6px;background:rgba(0,0,0,.4);color:white';
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '0.3';
    slider.step = '0.01';
    slider.value = '0.15';
    slider.setAttribute('aria-label', 'Âm lượng tiếng máy bay');
    slider.style.width = '100px';
    slider.addEventListener('input', () => { if (volume) volume.gain.value = Number(slider.value); });
    button.addEventListener('click', async () => {
      if (playing) {
        await audioContext.suspend();
        playing = false;
        button.textContent = '✈️ Phát tiếng máy bay';
      } else {
        await startSound();
        volume.gain.value = Number(slider.value);
        playing = true;
        button.textContent = '⏸ Dừng tiếng máy bay';
      }
    });
    controls.append(button, slider);
    airplane.insertAdjacentElement('afterend', controls);
  }

  new MutationObserver(addControls).observe(document, { childList: true, subtree: true });
  addControls();
})();
