(() => {
  const key = 'studyfocus-today-tasks-v1';
  let tasks = [];
  let selected = null;
  let lastTimer = null;
  let lastSample = Date.now();
  let lastDay = day();
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    tasks = Array.isArray(saved.tasks) ? saved.tasks : [];
    selected = saved.selected || null;
  } catch (_) {}

  function day() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function save() { localStorage.setItem(key, JSON.stringify({ tasks, selected })); }
  function timerValue() {
    const text = document.querySelector('.timer')?.textContent.trim();
    if (!text || !/^\d{1,3}:\d{2}(?::\d{2})?$/.test(text)) return null;
    return text.split(':').reduce((n, part) => n * 60 + Number(part), 0);
  }
  function sample() {
    const now = Date.now();
    const current = timerValue();
    const task = tasks.find(t => t.id === selected && t.date === day() && !t.done);
    if (task && current !== null && lastTimer !== null) {
      const delta = Math.abs(current - lastTimer);
      const elapsed = (now - lastSample) / 1000;
      if (delta > 0 && delta <= elapsed + 2 && elapsed < 120) {
        task.seconds = (task.seconds || 0) + delta;
        save();
        updateTimes();
      }
    }
    lastTimer = current;
    lastSample = now;
    if (lastDay !== day()) { lastDay = day(); selected = null; save(); render(); }
  }
  function duration(seconds) {
    seconds = Math.floor(seconds || 0);
    return `${Math.floor(seconds / 3600)}g ${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}p ${String(seconds % 60).padStart(2, '0')}s`;
  }
  function updateTimes() {
    document.querySelectorAll('[data-sf-time]').forEach(el => {
      const task = tasks.find(t => t.id === el.dataset.sfTime);
      if (task) el.textContent = duration(task.seconds);
    });
  }
  function render() {
    const list = document.getElementById('sf-task-list');
    if (!list) return;
    list.replaceChildren();
    const today = tasks.filter(t => t.date === day());
    if (!today.length) {
      const empty = document.createElement('p');
      empty.className = 'sf-empty';
      empty.textContent = 'Thêm một việc để bắt đầu tập trung nhé.';
      list.append(empty);
    }
    for (const task of today) {
      const row = document.createElement('div');
      row.className = `sf-task${task.id === selected ? ' sf-selected' : ''}${task.done ? ' sf-done' : ''}`;
      const check = document.createElement('input');
      check.type = 'checkbox'; check.checked = task.done;
      check.setAttribute('aria-label', `Hoàn thành ${task.name}`);
      check.addEventListener('change', () => { sample(); task.done = check.checked; if (task.done && selected === task.id) selected = null; save(); render(); });
      const choose = document.createElement('button');
      choose.type = 'button'; choose.className = 'sf-choose';
      choose.disabled = task.done;
      choose.setAttribute('aria-pressed', String(task.id === selected));
      const name = document.createElement('span'); name.className = 'sf-name'; name.textContent = task.name;
      const time = document.createElement('small'); time.dataset.sfTime = task.id; time.textContent = duration(task.seconds);
      choose.append(name, time);
      choose.addEventListener('click', () => { sample(); selected = task.id === selected ? null : task.id; save(); render(); });
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'sf-delete'; remove.textContent = '×'; remove.setAttribute('aria-label', `Xóa ${task.name}`);
      remove.addEventListener('click', () => { sample(); tasks = tasks.filter(t => t.id !== task.id); if (selected === task.id) selected = null; save(); render(); });
      row.append(check, choose, remove); list.append(row);
    }
    document.getElementById('sf-task-status').textContent = selected && today.some(t => t.id === selected && !t.done)
      ? 'Đã chọn · Bấm Start trên đồng hồ để tính giờ' : 'Chọn một việc trước khi bấm Start';
  }
  function mount() {
    const onPage = /^\/pomodoro\/?$/.test(location.pathname);
    const existing = document.getElementById('sf-tasks-panel');
    if (!onPage) { if (existing) existing.remove(); lastTimer = null; return; }
    if (existing || !document.body) return;
    const panel = document.createElement('aside'); panel.id = 'sf-tasks-panel';
    panel.innerHTML = `<style>
      #sf-tasks-panel{position:fixed;z-index:40;right:2.2%;top:23%;width:min(280px,25vw);max-height:55vh;display:flex;flex-direction:column;box-sizing:border-box;padding:18px;border:1px solid rgba(255,255,255,.3);border-radius:18px;color:#fff;background:rgba(20,30,35,.42);backdrop-filter:blur(14px);box-shadow:0 12px 36px rgba(0,0,0,.15);font:14px system-ui,sans-serif}
      #sf-tasks-panel *{box-sizing:border-box} #sf-tasks-panel h2{font-size:17px;font-weight:700;margin:0 0 4px} #sf-tasks-panel .sf-sub{font-size:12px;opacity:.75;margin:0 0 14px} #sf-task-list{overflow:auto;min-height:0} .sf-empty{font-size:13px;opacity:.75;line-height:1.5} .sf-task{display:flex;align-items:center;gap:8px;border-radius:10px;padding:6px;margin:4px 0;background:rgba(255,255,255,.07)} .sf-task.sf-selected{background:rgba(255,255,255,.24);outline:1px solid rgba(255,255,255,.55)} .sf-task input{accent-color:#fff;flex:none} .sf-choose{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1;text-align:left;background:none;border:0;color:white;cursor:pointer;padding:2px} .sf-name{overflow-wrap:anywhere} .sf-choose small{opacity:.7;font-size:11px} .sf-done .sf-name{text-decoration:line-through;opacity:.6} .sf-delete{color:white;background:none;border:0;font-size:20px;cursor:pointer;padding:0 4px} #sf-task-form{display:flex;gap:6px;margin-top:12px} #sf-task-input{min-width:0;flex:1;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:rgba(0,0,0,.2);color:#fff;padding:8px;font:inherit} #sf-task-input::placeholder{color:rgba(255,255,255,.7)} #sf-task-form button{border:0;border-radius:8px;padding:0 11px;background:white;color:#263238;font-size:20px;cursor:pointer} #sf-task-status{font-size:11px;line-height:1.4;opacity:.75;margin:10px 0 0}
      @media(max-width:900px){#sf-tasks-panel{top:auto;bottom:75px;right:12px;width:230px;max-height:34vh;padding:12px}} @media(max-width:550px){#sf-tasks-panel{position:relative;top:auto;bottom:auto;right:auto;margin:20px auto 80px;width:calc(100% - 32px);max-height:300px}}
    </style><h2>Việc hôm nay</h2><p class="sf-sub">Tập trung từng việc một ✨</p><div id="sf-task-list"></div><form id="sf-task-form"><input id="sf-task-input" maxlength="120" placeholder="Thêm việc cần làm…" aria-label="Tên việc cần làm" required><button type="submit" aria-label="Thêm việc">+</button></form><p id="sf-task-status"></p>`;
    document.body.append(panel);
    panel.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      const input = panel.querySelector('input#sf-task-input');
      const name = input.value.trim();
      if (!name) return;
      tasks.push({ id: crypto.randomUUID(), name, date: day(), done: false, seconds: 0 });
      input.value = ''; save(); render(); input.focus();
    });
    render();
  }
  new MutationObserver(mount).observe(document, { childList: true, subtree: true });
  mount();
  setInterval(() => { mount(); sample(); }, 1000);
})();
