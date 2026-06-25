const energyMap = {
  low: { label: '低精力', short: '低', duration: 15, dot: 18, cls: 'energy-low' },
  mid: { label: '中等精力', short: '中', duration: 25, dot: 50, cls: 'energy-mid' },
  high: { label: '高精力', short: '高', duration: 45, dot: 82, cls: 'energy-high' }
};

const baseTasks = [
  { title: '整理今日课程笔记', energy: 'mid', source: '根据你的身份推荐', desc: '把课堂内容压缩成 5 条重点和 2 个待解决问题' },
  { title: '完成一组考试复习题', energy: 'high', source: '推荐给大学生', desc: '适合精力较高时处理，需要深度思考' },
  { title: '清理桌面与文件夹', energy: 'low', source: '恢复型任务', desc: '降低进入专注的阻力，适合低能量启动' },
  { title: '写一段项目总结草稿', energy: 'mid', source: '课程项目建议', desc: '先写粗糙版本，不追求完美' }
];

const defaultProfile = {
  role: '大学生',
  interests: ['学习效率', '笔记整理'],
  energy: 'mid',
  energyPercent: 50,
  ideas: []
};

let profile = loadProfile();
let selectedTask = null;
let selectedDuration = 25;
let focusTimerId = null;
let isPaused = false;
let pausedRemaining = 0;

function $(selector) { return document.querySelector(selector); }
function $all(selector) { return Array.from(document.querySelectorAll(selector)); }

function loadProfile() {
  try {
    return { ...defaultProfile, ...(JSON.parse(localStorage.getItem('flowstateProfile')) || {}) };
  } catch {
    return { ...defaultProfile };
  }
}

function saveProfile() {
  localStorage.setItem('flowstateProfile', JSON.stringify(profile));
}

function classifyIdea(text) {
  const value = text.trim();
  if (!value) return 'mid';
  if (/网页|代码|论文|复习|报告|开发|实现|设计|建模/.test(value)) return 'high';
  if (/整理|总结|纪录片|阅读|规划|笔记/.test(value)) return 'mid';
  if (/喝水|呼吸|散步|休息|冥想|收拾/.test(value)) return 'low';
  return value.length > 18 ? 'mid' : 'low';
}

function inferEnergy() {
  const hour = new Date().getHours();
  if (hour >= 22 || hour < 7) {
    return { energy: 'low', reason: '当前处于夜间或清晨，先安排低负担启动任务更稳妥。' };
  }
  if (hour >= 9 && hour <= 11) {
    return { energy: 'high', reason: '当前是上午高效时段，适合尝试一项深度任务。' };
  }
  if (hour >= 13 && hour <= 15) {
    return { energy: 'low', reason: '午后容易疲劳，轻量任务更容易进入状态。' };
  }
  return { energy: 'mid', reason: '当前时间段适合从 25 分钟左右的平衡任务开始。' };
}

function getTasks() {
  const fromIdeas = (profile.ideas || []).map(idea => ({
    title: idea.title,
    energy: idea.energy,
    source: '来自你的灵感池',
    desc: '系统从你的灵感池中提取，可在开始前修改精力值'
  }));
  return [...fromIdeas, ...baseTasks].sort((a, b) => {
    if (a.energy === profile.energy && b.energy !== profile.energy) return -1;
    if (a.energy !== profile.energy && b.energy === profile.energy) return 1;
    return 0;
  });
}

function formatTime(totalSeconds) {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function energyFromSlider(value) {
  if (value < 34) return 'low';
  if (value < 67) return 'mid';
  return 'high';
}

function drainByTaskEnergy(energy) {
  if (energy === 'high') return 35;
  if (energy === 'mid') return 22;
  return 12;
}

function clampEnergyPercent(value) {
  return Math.min(100, Math.max(5, Math.round(Number(value) || 50)));
}

function initOnboardingPage() {
  $all('#roleOptions .pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.role === profile.role);
    btn.addEventListener('click', () => {
      $all('#roleOptions .pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      profile.role = btn.dataset.role;
      saveProfile();
    });
  });

  $all('#interestOptions .tag').forEach(btn => {
    btn.classList.toggle('active', profile.interests.includes(btn.dataset.interest));
    btn.addEventListener('click', () => {
      btn.classList.toggle('active');
      profile.interests = $all('#interestOptions .tag.active').map(b => b.dataset.interest);
      saveProfile();
    });
  });

  $all('#energyChoices button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.energy === profile.energy);
    btn.addEventListener('click', () => {
      if (btn.dataset.energy === 'auto') {
        const result = inferEnergy();
        setEnergy(result.energy, `系统判断：${result.reason}`);
      } else {
        setEnergy(btn.dataset.energy, '你可以随时返回本页重新调整当前状态。');
      }
    });
  });

  setEnergy(profile.energy, '系统将优先推荐相同精力值的任务。');

  const energySliderInput = $('#energySlider');
  if (energySliderInput) {
    energySliderInput.addEventListener('input', event => {
      const sliderValue = Number(event.target.value);
      const energy = energyFromSlider(sliderValue);
      setEnergy(energy, '\u5df2\u6839\u636e\u6ed1\u5757\u4f4d\u7f6e\u8c03\u6574\u5f53\u524d\u72b6\u6001\u3002', sliderValue);
    });
  }

  $('#enterDashboardBtn').addEventListener('click', () => {
    saveProfile();
    window.location.href = 'dashboard.html';
  });
}

function setEnergy(energy, reason, sliderValue = energyMap[energy].dot) {
  const percent = clampEnergyPercent(sliderValue);
  profile.energy = energy;
  profile.energyPercent = percent;
  saveProfile();
  $all('#energyChoices button').forEach(btn => btn.classList.toggle('active', btn.dataset.energy === energy));
  const dot = $('#meterDot');
  if (dot) dot.style.left = `${percent}%`;
  const slider = $('#energySlider');
  if (slider && Number(slider.value) !== percent) slider.value = percent;
  const card = $('#autoCard');
  if (card) {
    card.innerHTML = `<strong>&#x5f53;&#x524d;&#x72b6;&#x6001;&#xff1a;${energyMap[energy].label} ? ${percent}%</strong><p>${reason}</p>`;
  }
}

function initDashboardPage() {
  $('#currentEnergyBadge').textContent = `当前：${energyMap[profile.energy].label}`;
  selectedTask = getTasks()[0];
  selectedDuration = energyMap[selectedTask.energy].duration;
  $('#durationInput').value = selectedDuration;
  renderTasks();
  renderIdeas();
  updateSelectedTaskBox();

  $('#ideaInput').addEventListener('input', event => {
    const energy = classifyIdea(event.target.value);
    $('#ideaEnergyPreview').textContent = `预计：${energyMap[energy].label}`;
  });

  $('#saveIdeaBtn').addEventListener('click', () => {
    const input = $('#ideaInput');
    const title = input.value.trim();
    if (!title) {
      input.focus();
      return;
    }
    const energy = classifyIdea(title);
    const idea = { title, energy };
    profile.ideas = [...(profile.ideas || []), idea];
    saveProfile();
    input.value = '';
    $('#ideaEnergyPreview').textContent = '预计：中等精力';
    selectedTask = { title, energy, source: '来自你的灵感池', desc: '系统从你的灵感池中提取，可在开始前修改精力值' };
    selectedDuration = energyMap[energy].duration;
    $('#durationInput').value = selectedDuration;
    renderIdeas();
    renderTasks();
    updateSelectedTaskBox();
  });

  $('#minusDuration').addEventListener('click', () => changeDuration(-1));
  $('#plusDuration').addEventListener('click', () => changeDuration(1));
  $('#durationInput').addEventListener('change', event => {
    selectedDuration = Math.min(90, Math.max(1, Number(event.target.value) || 25));
    event.target.value = selectedDuration;
    updateSelectedTaskBox();
  });
  $all('.quick-durations button').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedDuration = Number(btn.dataset.min);
      $('#durationInput').value = selectedDuration;
      $all('.quick-durations button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      updateSelectedTaskBox();
    });
  });

  $('#startFocusBtn').addEventListener('click', () => {
    const session = {
      task: selectedTask,
      durationMinutes: selectedDuration,
      totalSeconds: selectedDuration * 60,
      endAt: Date.now() + selectedDuration * 60 * 1000,
      startedAt: Date.now(),
      startEnergyPercent: clampEnergyPercent(profile.energyPercent ?? energyMap[profile.energy].dot),
      energyDrain: drainByTaskEnergy(selectedTask.energy),
      completed: false
    };
    localStorage.setItem('flowstateSession', JSON.stringify(session));
    window.location.href = 'focus.html';
  });
}

function renderTasks() {
  const list = $('#taskList');
  list.innerHTML = '';
  getTasks().slice(0, 6).forEach(task => {
    const card = document.createElement('article');
    card.className = 'task-card' + (selectedTask && selectedTask.title === task.title ? ' active' : '');
    card.innerHTML = `
      <strong>${task.title}</strong>
      <p class="muted">${task.desc}</p>
      <div class="task-meta">
        <span class="energy-badge ${energyMap[task.energy].cls}">${energyMap[task.energy].label}</span>
        <span class="source-badge">${task.source}</span>
      </div>`;
    card.addEventListener('click', () => {
      selectedTask = task;
      selectedDuration = energyMap[task.energy].duration;
      $('#durationInput').value = selectedDuration;
      renderTasks();
      updateSelectedTaskBox();
    });
    list.appendChild(card);
  });
}

function renderIdeas() {
  const stack = $('#ideaStack');
  stack.innerHTML = '';
  (profile.ideas || []).slice().reverse().forEach(idea => {
    const item = document.createElement('div');
    item.className = 'idea-item';
    item.innerHTML = `<strong>${idea.title}</strong><br><span class="muted">${energyMap[idea.energy].label} · 下次可作为灵感池任务推荐</span>`;
    stack.appendChild(item);
  });
}

function updateSelectedTaskBox() {
  $('#selectedTaskBox').innerHTML = `
    <span class="mini-label">当前任务</span>
    <strong>${selectedTask.title}</strong>
    <em>${energyMap[selectedTask.energy].label} · 本次 ${selectedDuration} 分钟</em>`;
}

function changeDuration(delta) {
  selectedDuration = Math.min(90, Math.max(1, Number($('#durationInput').value) + delta));
  $('#durationInput').value = selectedDuration;
  updateSelectedTaskBox();
}

function initFocusPage() {
  let session = readSession();
  if (!session) {
    session = {
      task: baseTasks[0],
      durationMinutes: 25,
      totalSeconds: 25 * 60,
      endAt: Date.now() + 25 * 60 * 1000,
      startedAt: Date.now(),
      startEnergyPercent: clampEnergyPercent(profile.energyPercent ?? energyMap[profile.energy].dot),
      energyDrain: drainByTaskEnergy(baseTasks[0].energy),
      completed: false
    };
    localStorage.setItem('flowstateSession', JSON.stringify(session));
  }

  $('#focusTaskName').textContent = session.task.title;
  updatePauseButton(false);
  tickFocus();
  focusTimerId = setInterval(tickFocus, 1000);

  $('#pauseBtn').addEventListener('click', () => {
    if (!isPaused) {
      isPaused = true;
      pausedRemaining = Math.max(0, Math.ceil((session.endAt - Date.now()) / 1000));
      clearInterval(focusTimerId);
      updatePauseButton(true);
    } else {
      isPaused = false;
      session = readSession();
      session.endAt = Date.now() + pausedRemaining * 1000;
      localStorage.setItem('flowstateSession', JSON.stringify(session));
      updatePauseButton(false);
      tickFocus();
      focusTimerId = setInterval(tickFocus, 1000);
    }
  });
}

function updatePauseButton(paused) {
  const btn = $('#pauseBtn');
  const icon = $('#pauseIcon');
  if (!btn || !icon) return;
  if (paused) {
    icon.innerHTML = '<polygon class="play-triangle" points="8,5 19,12 8,19"></polygon>';
    btn.setAttribute('aria-label', 'Resume focus');
    btn.setAttribute('title', 'Resume');
    btn.classList.add('is-paused');
  } else {
    icon.innerHTML = '<rect class="pause-bar" x="7" y="5" width="3.8" height="14" rx="1.5"></rect><rect class="pause-bar" x="13.2" y="5" width="3.8" height="14" rx="1.5"></rect>';
    btn.setAttribute('aria-label', 'Pause focus');
    btn.setAttribute('title', 'Pause');
    btn.classList.remove('is-paused');
  }
}

function readSession() {
  try {
    return JSON.parse(localStorage.getItem('flowstateSession'));
  } catch {
    return null;
  }
}

function tickFocus() {
  const session = readSession();
  if (!session) return;
  const remaining = Math.max(0, Math.ceil((session.endAt - Date.now()) / 1000));
  const total = Math.max(1, Number(session.totalSeconds || session.durationMinutes * 60));
  const progress = Math.min(1, Math.max(0, (total - remaining) / total));

  const startEnergy = clampEnergyPercent(session.startEnergyPercent ?? profile.energyPercent ?? energyMap[profile.energy].dot);
  const drain = Number(session.energyDrain ?? drainByTaskEnergy(session.task?.energy));
  const currentEnergy = clampEnergyPercent(startEnergy - drain * progress);

  $('#timerText').textContent = formatTime(remaining);
  setRing(progress, currentEnergy);

  if (remaining <= 0) {
    completeSession(session);
  }
}

function setRing(progress, batteryPercent) {
  const total = 553;
  const ring = $('#ringLine');
  if (ring) ring.style.strokeDashoffset = String(total * (1 - progress));
  const battery = $('#focusBattery');
  if (battery) {
    const fill = clampEnergyPercent(batteryPercent);
    battery.style.height = `${fill}%`;
    battery.style.marginTop = `${100 - fill}%`;
  }
}

function completeSession(session) {
  clearInterval(focusTimerId);
  const startEnergy = clampEnergyPercent(session.startEnergyPercent ?? profile.energyPercent ?? energyMap[profile.energy].dot);
  const drain = Number(session.energyDrain ?? drainByTaskEnergy(session.task?.energy));
  session.finalEnergyPercent = clampEnergyPercent(startEnergy - drain);
  session.completed = true;
  session.completedAt = Date.now();
  localStorage.setItem('flowstateSession', JSON.stringify(session));
  window.location.href = 'completion.html';
}

function initCompletionPage() {
  const session = readSession();
  if (session && session.task) {
    $('#completionText').textContent = `“${session.task.title}” 已完成。系统会记录本次任务精力值和完成反馈，用于下次更准确地推荐。`;
  }
}

const page = document.body.dataset.page;
if (page === 'onboarding') initOnboardingPage();
if (page === 'dashboard') initDashboardPage();
if (page === 'focus') initFocusPage();
if (page === 'completion') initCompletionPage();
