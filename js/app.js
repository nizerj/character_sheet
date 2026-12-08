import {
  ABILITIES,
  DIFFICULTIES,
  PENALTY_SEVERITIES,
  WEEKDAYS,
  THEMES,
  SURFACE_STYLES,
  ACCENT_PRESETS,
  TITLE_TRACKS,
  getAbilityIconUrl,
  escapeHtml,
} from './constants.js';
import {
  loadState,
  normalizeState,
  saveState,
  saveSoundPref,
  createFreshState,
  addTask,
  updateTask,
  togglePinTask,
  moveTaskOrder,
  reorderTask,
  addRoutine,
  deleteRoutine,
  runRoutine,
  isSafeRoomActive,
  safeRoomDaysLeft,
  activateSafeRoom,
  deactivateSafeRoom,
  syncAndroidWidget,
  completeTask,
  deleteTask,
  deleteLogEntry,
  updateLogEntry,
  logPenalty,
  runAutoDecayCheck,
  recordBodySnapshot,
  incrementSkillMilestone,
  recordFocusSession,
  todayKey,
  addDaysKey,
  getWeekStartKey,
} from './state.js';
import {
  renderApp,
  renderBossesPage,
  renderShopPage,
  renderTrophiesPage,
  renderStatsPage,
  renderReportMarkup,
  showToast,
  spawnFloatingXp,
  triggerXpShimmer,
  hydrateStaticIcons,
} from './ui.js';
import { icon } from './icons.js';
import {
  setLanguage,
  saveLanguagePref,
  t,
  getSurfaceLabel,
  getAccentLabel,
  getDifficultyLabel,
  getAbilityShort,
} from './i18n.js';
import { addShopItem, deleteShopItem, redeemShopItem } from './shop.js';
import { generateDailyBounties, claimBounty } from './bounties.js';
import { exportCharacterCardPng } from './cardExport.js';
import {
  downloadJsonBackup,
  encodeBackupCode,
  decodeBackupCode,
  triggerEmailBackup,
  uploadBackupToDrive,
  restoreBackupFromDrive,
  hasActiveDriveSession,
  checkCloudBackupNewer,
} from './backup.js';
import {
  parseQuickLog,
  detectLearnableRelinkRule,
  learnSkillKeyword,
  buildWeeklyAutoPlan,
  getAdaptiveSuggestions,
  applyAdaptiveSuggestion,
  dismissAdaptiveSuggestion,
  checkAndUpdatePersonalRecords,
} from './smart.js';
import {
  isNativeAndroid,
  checkHealthConnectAvailability,
  requestHealthConnectPermissions,
  syncHealthConnect,
  applyHealthConnectData,
  disconnectHealthConnect,
} from './healthconnect.js';
import { evaluateAchievements, getBadgeUrl } from './achievements.js';
import {
  BOSS_TIERS,
  createBoss,
  damageBoss,
  toggleBossStep,
  applyTaskDamageToMatchingBosses,
  checkExpiredBosses,
  deleteBoss,
} from './bosses.js';
import {
  configureTimer,
  startTimer,
  pauseTimer,
  stopTimer,
  finishTimer,
  getTimerState,
  formatTime,
} from './timer.js';
import { buildWeeklyReport } from './analytics.js';
import { sfx, setAudioMuted, showCutIn } from './audio.js';
import { configureDailyReminder } from './notifications.js';

let state = loadState();
let activeTrackerTab = 'today';
let activePage = 'status';
let activeAchCategory = 'All';
let reviewPrevWeek = false;
let pendingAvatarDataUrl = undefined;
let editingSkillId = null;
let editingTaskId = null;
let editingLogId = null;
let pendingSkillImage = undefined;
let pendingLearnRule = null;
let currentAutoPlan = null;
let smartSyncChanges = 0;
let smartSyncTimer = null;
let briefingExpanded = false;
let selectedRadarAbility = null;
let abilityFilter = null;
let statusFocusMode = window.innerWidth <= 780 ? 'today' : 'full';
let qlDiffOverride = null;
let pendingConfirmAction = null;
let wizStep = 1;
let wizPhotoDataUrl = null;
let wizSkills = [];

setAudioMuted(state.settings?.soundEnabled === false);
setLanguage(state.settings?.language || 'en');

// Haptic feedback (Android Capacitor Haptics or Web Vibration API)
function haptic(kind = 'light') {
  try {
    const capH = window.Capacitor?.Plugins?.Haptics;
    if (capH) {
      if (kind === 'success') capH.notification?.({ type: 'SUCCESS' });
      else if (kind === 'warning') capH.notification?.({ type: 'WARNING' });
      else if (kind === 'medium') capH.impact?.({ style: 'MEDIUM' });
      else capH.impact?.({ style: 'LIGHT' });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const patterns = { light: 10, medium: 22, success: [18, 36, 28], warning: [28, 30] };
      navigator.vibrate(patterns[kind] || 10);
    }
  } catch {}
}

function openConfirmSheet({ title, message, okLabel = 'Confirm', onConfirm }) {
  pendingConfirmAction = onConfirm;
  document.getElementById('confirm-title').textContent = title || 'Confirm Action';
  document.getElementById('confirm-message').textContent = message || '';
  document.getElementById('btn-confirm-ok').textContent = okLabel;
  openModal('modal-confirm');
}

function deleteWithUndo(label, mutateFn) {
  const snapshot = JSON.stringify(state);
  const res = mutateFn();
  if (res === false || res === null) return;
  haptic('warning');
  refreshCurrentView();
  showToast(label, 'normal', {
    undoLabel: 'Undo',
    duration: 5500,
    onUndo: () => {
      state = normalizeState(JSON.parse(snapshot));
      saveState(state);
      haptic('light');
      refreshCurrentView();
      showToast('Restored!');
    },
  });
}

function closeActionPopover() {
  const pop = document.getElementById('action-popover');
  if (pop) {
    pop.style.display = 'none';
    pop.innerHTML = '';
  }
}

function positionPopover(pop, anchorEl) {
  const rect = anchorEl.getBoundingClientRect();
  pop.style.display = 'flex';
  const pw = pop.offsetWidth || 180;
  const ph = pop.offsetHeight || 160;
  let left = Math.min(window.innerWidth - pw - 10, Math.max(10, rect.right - pw));
  let top = rect.bottom + 6;
  if (top + ph > window.innerHeight - 16) {
    top = Math.max(10, rect.top - ph - 6);
  }
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function openTaskPopover(taskId, anchorEl) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  const pop = document.getElementById('action-popover');
  pop.innerHTML = `
    <button type="button" class="popover-item" data-pin-task="${task.id}">${icon('pin', 14)} ${task.pinned ? t('pop.unpin') : t('pop.pin')}</button>
    <button type="button" class="popover-item" data-edit-task="${task.id}">${icon('edit', 14)} ${t('pop.editTask')}</button>
    <button type="button" class="popover-item" data-move-task="${task.id}|-1">${icon('arrowUp', 14)} ${t('pop.moveUp')}</button>
    <button type="button" class="popover-item" data-move-task="${task.id}|1">${icon('arrowDown', 14)} ${t('pop.moveDown')}</button>
    <button type="button" class="popover-item danger" data-delete-task="${task.id}">${icon('trash', 14)} ${t('pop.deleteTask')}</button>
  `;
  positionPopover(pop, anchorEl);
}

function openSkillPopover(skillId, anchorEl) {
  const sk = state.skills.find(s => s.id === skillId);
  if (!sk) return;
  const pop = document.getElementById('action-popover');
  pop.innerHTML = `
    <button type="button" class="popover-item" data-pop-edit-skill="${sk.id}">${icon('edit', 14)} ${t('pop.editSkill')}</button>
    <button type="button" class="popover-item danger" data-delete-skill="${sk.id}">${icon('trash', 14)} ${t('pop.removeSkill')}</button>
  `;
  positionPopover(pop, anchorEl);
}

function setStatusFocusMode(mode) {
  statusFocusMode = mode;
  const grid = document.getElementById('view-status');
  if (grid) {
    if (mode === 'full') grid.removeAttribute('data-focus');
    else grid.setAttribute('data-focus', mode);
  }
  document.querySelectorAll('[data-status-focus]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.statusFocus === mode);
  });
}

function renderMoreSheet() {
  const grid = document.getElementById('more-sheet-grid');
  if (!grid) return;
  const items = [
    { page: 'shop', label: t('more.shop'), ic: 'shop' },
    { page: 'trophies', label: t('more.trophies'), ic: 'trophy' },
    { page: 'config', label: t('more.config'), ic: 'sliders' },
    { page: 'tutorial', label: t('more.guide'), ic: 'help' },
  ];
  grid.innerHTML = items
    .map(
      it => `
      <button type="button" class="more-sheet-tile ${activePage === it.page ? 'active' : ''}" data-more-dest="${it.page}">
        ${icon(it.ic, 24)}
        <span>${it.label}</span>
      </button>`
    )
    .join('');
}

function syncBodyModalState() {
  const anyOpen = document.querySelectorAll('.modal-backdrop.open').length > 0;
  document.body.classList.toggle('modal-open', anyOpen);
}

function openModal(id) {
  closeActionPopover();
  document.getElementById('mobile-fab-wrap')?.classList.remove('open');
  document.getElementById(id).classList.add('open');
  syncBodyModalState();
}

function closeAllModals() {
  closeActionPopover();
  const vid = document.getElementById('live-cam-video');
  if (vid && vid.srcObject) {
    try { vid.srcObject.getTracks().forEach(tr => tr.stop()); } catch {}
    vid.srcObject = null;
  }
  document.querySelectorAll('.modal-backdrop.open').forEach(el => {
    if (el.id === 'modal-setup' && !state.setupCompleted) return;
    el.classList.remove('open');
  });
  syncBodyModalState();
}

function refreshCurrentView() {
  const scrollY = window.scrollY;
  setAudioMuted(state.settings?.soundEnabled === false);
setLanguage(state.settings?.language || 'en');
  renderApp(state, activeTrackerTab, {
    briefingExpanded,
    selectedRadarAbility,
    abilityFilter,
  });
  setStatusFocusMode(statusFocusMode);
  if (activePage === 'bosses') renderBossesPage(state);
  else if (activePage === 'shop') renderShopPage(state);
  else if (activePage === 'trophies') renderTrophiesPage(state, activeAchCategory);
  else if (activePage === 'stats') renderStatsPage(state);
  else if (activePage === 'config') populateConfigPage();
  if (Math.abs(window.scrollY - scrollY) > 4) {
    window.scrollTo(0, scrollY);
  }
}

function checkAchievementsAndNotify() {
  const unlocked = evaluateAchievements(state);
  unlocked.forEach((ach, i) => {
    setTimeout(() => {
      sfx.achievement();
      showCutIn({
        kicker: 'ACHIEVEMENT UNLOCKED',
        title: ach.name,
        subtitle: ach.titleReward ? `${ach.desc} · Title Unlocked: "${ach.titleReward}"` : ach.desc,
        variant: 'gold',
        badgeUrl: getBadgeUrl(ach.id),
      });
    }, i * 300);
  });
  if (unlocked.length > 0 && activePage === 'trophies') {
    renderTrophiesPage(state, activeAchCategory);
  }
}

function handleXpCelebration(res, label) {
  triggerXpShimmer();
  if (res.balancedComboTriggered) {
    haptic('success');
    showToast(`BALANCED DAY COMBO! +${res.comboBonus} Bonus XP!`);
  }
  if (res.leveledUp) {
    haptic('success');
    sfx.levelUp();
    showCutIn({
      kicker: 'LEVEL UP',
      title: `LV. ${res.newLevel}`,
      subtitle: label || 'Your potential expands!',
      variant: 'gold',
    });
  }
  if (res.rankUps && res.rankUps.length > 0) {
    haptic('success');
    sfx.rankUp();
    showCutIn({
      kicker: 'RANK UP',
      title: res.rankUps[0],
      subtitle: res.rankUps.slice(1).join(' · ') || 'New stat tier reached!',
      variant: 'gold',
    });
  }
  checkAchievementsAndNotify();
}

function celebrateBrokenPrs(prRes) {
  if (!prRes || !Array.isArray(prRes.broken) || prRes.broken.length === 0) return;
  haptic('success');
  sfx.rankUp();
  const names = prRes.broken.map(b => b.label).join(' · ');
  showToast(`NEW PERSONAL RECORD! ${names} (+${prRes.bonusXp} XP · +${prRes.bonusGold} G)`);
}

function renderLearnRuleBanner() {
  const el = document.getElementById('smart-learn-banner');
  if (!el) return;
  if (!pendingLearnRule) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  el.style.display = 'flex';
  el.innerHTML = `
    <span>${icon('brain', 14)} Always auto-link <strong>"${escapeHtml(pendingLearnRule.keyword)}"</strong> → <strong>${escapeHtml(pendingLearnRule.skillName)}</strong>?</span>
    <div style="display:flex;gap:6px;">
      <button type="button" class="btn btn-sm btn-gold" data-learn-yes>Yes, Learn</button>
      <button type="button" class="btn btn-sm" data-learn-no>No</button>
    </div>
  `;
}

function openAutoPlanModal() {
  currentAutoPlan = buildWeeklyAutoPlan(state);
  const sumEl = document.getElementById('auto-plan-summary');
  sumEl.innerHTML = `Your lowest-momentum ability right now is <strong>${escapeHtml(currentAutoPlan.weakestAbility.label)}</strong>. Pick any suggested quest below to close the gap:`;
  const listEl = document.getElementById('auto-plan-list');
  listEl.innerHTML = currentAutoPlan.proposals
    .map((p, idx) => {
      const diff = DIFFICULTIES.find(d => d.id === p.difficultyId) || DIFFICULTIES[1];
      const recLabel =
        p.recurrence === 'goalpost'
          ? `Goalpost ${p.weeklyTarget}×/wk`
          : p.recurrence === 'spaced'
          ? `Every ${p.intervalDays}d`
          : 'One-Time';
      return `
        <div class="skill-item-wrap" style="padding:10px 12px;">
          <div class="skill-top-row" style="gap:10px;">
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:900;color:var(--text-bright);">${escapeHtml(p.title)}</div>
              <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${escapeHtml(p.reason)} · ${diff.label} · ${recLabel}</div>
            </div>
            <button type="button" class="btn btn-sm btn-gold" data-add-plan-idx="${idx}">+ Add</button>
          </div>
        </div>
      `;
    })
    .join('');
  openModal('modal-auto-plan');
}

function scheduleSmartDriveSync({ force = false } = {}) {
  const b = state.settings?.backup;
  if (!b?.autoDriveSync || !b?.driveClientId || !hasActiveDriveSession()) return;
  smartSyncChanges++;
  if (!force && smartSyncChanges < 3) return;
  if (smartSyncTimer) clearTimeout(smartSyncTimer);
  smartSyncTimer = setTimeout(async () => {
    smartSyncTimer = null;
    try {
      await uploadBackupToDrive(state, b.driveClientId, { silent: true });
      smartSyncChanges = 0;
      state.settings.backup.lastBackupAt = new Date().toISOString();
      saveState(state, { preserveTimestamp: true });
      const statusEl = document.getElementById('drive-autosync-status');
      if (statusEl) statusEl.textContent = `✓ Auto-synced to Drive at ${new Date().toLocaleTimeString()}`;
    } catch {
      // Silent background sync never interrupts gameplay
    }
  }, 6000);
}

async function checkCloudSyncOnLaunch() {
  const b = state.settings?.backup;
  if (!b?.autoDriveSync || !b?.driveClientId) return;
  try {
    const newer = await checkCloudBackupNewer(state, b.driveClientId);
    if (!newer) return;
    const banner = document.getElementById('cloud-sync-banner');
    if (!banner) return;
    const when = new Date(newer.modifiedTime).toLocaleString();
    banner.style.display = 'flex';
    banner.innerHTML = `
      <span>☁ Newer cloud backup found on Google Drive (${escapeHtml(when)}).</span>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-sm btn-gold" data-cloud-pull>⬇ Pull Now</button>
        <button type="button" class="btn btn-sm" data-cloud-dismiss>Dismiss</button>
      </div>
    `;
  } catch {
    // Silent check if user isn't signed in on this browser session yet
  }
}

function compressImageFile(file, maxSize = 320, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// =========================================================================
// PAGE SWITCHING
// =========================================================================
function closeMobileDrawer() {
  document.getElementById('mobile-drawer')?.classList.remove('open');
}

function switchPage(page) {
  activePage = page;
  closeActionPopover();
  document.getElementById('mobile-fab-wrap')?.classList.remove('open');
  ['status', 'bosses', 'shop', 'trophies', 'stats', 'config'].forEach(p => {
    const el = document.getElementById(`view-${p}`);
    if (!el) return;
    if (p === page) {
      el.style.display = p === 'status' ? 'grid' : 'block';
      el.classList.remove('view-animate');
      void el.offsetWidth;
      el.classList.add('view-animate');
    } else {
      el.style.display = 'none';
    }
  });
  document.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  const morePages = new Set(['shop', 'trophies', 'config']);
  document.querySelectorAll('[data-bnav]').forEach(b => {
    const target = b.dataset.bnav;
    b.classList.toggle('active', target === page || (target === 'more' && morePages.has(page)));
  });
  const mobLabel = document.getElementById('mobile-nav-label');
  if (mobLabel) mobLabel.textContent = page.toUpperCase();
  closeMobileDrawer();
  haptic('light');
  sfx.click();
  refreshCurrentView();
}

// =========================================================================
// SETUP & TUTORIAL WIZARD
// =========================================================================
function setWizardStep(step) {
  wizStep = step;
  [1, 2, 3].forEach(n => {
    document.getElementById(`wiz-step-${n}`).style.display = n === step ? 'block' : 'none';
    document.querySelector(`[data-wiz-ind="${n}"]`).classList.toggle('active', n === step);
  });
  document.getElementById('btn-wiz-back').style.visibility = step > 1 ? 'visible' : 'hidden';
  document.getElementById('btn-wiz-next').style.display = step < 3 ? 'inline-flex' : 'none';
  document.getElementById('btn-wiz-finish').style.display = step === 3 ? 'inline-flex' : 'none';
}

function renderWizSkills() {
  const box = document.getElementById('wiz-added-skills');
  if (wizSkills.length === 0) {
    box.innerHTML = `<span style="font-size:11.5px;color:var(--text-muted);">No skills selected yet (you can always add them later).</span>`;
    return;
  }
  box.innerHTML = wizSkills
    .map(
      (s, i) => `
      <span class="tag tag-skill" style="display:inline-flex;align-items:center;gap:6px;padding:4px 8px;font-size:11px;">
        <img class="chip-skill-icon" src="${getAbilityIconUrl(s.linkedAbility)}" alt="" style="margin-right:0;"/> ${escapeHtml(s.name)}
        <button type="button" data-wiz-rem-skill="${i}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:900;">✕</button>
      </span>
    `
    )
    .join('');
}

function openSetupWizard(tutorialOnly = false) {
  document.getElementById('btn-close-setup').style.display = state.setupCompleted ? 'inline-block' : 'none';
  document.getElementById('wiz-custom-skill-ab').innerHTML = ABILITIES.map(
    ab => `<option value="${ab.id}">${ab.label}</option>`
  ).join('');

  if (tutorialOnly) {
    document.getElementById('btn-wiz-finish').textContent = 'Got It ✓';
    setWizardStep(3);
  } else {
    wizPhotoDataUrl = state.profile.avatarDataUrl || null;
    wizSkills = [];
    document.getElementById('wiz-name').value = state.profile.name || '';
    document.getElementById('wiz-age').value = state.profile.age ?? '';
    document.getElementById('wiz-height').value = state.profile.heightCm ?? '';
    document.getElementById('wiz-weight').value = state.profile.weightKg ?? '';
    document.getElementById('wiz-goal').value = state.profile.goal || '';
    document.getElementById('wiz-pixelate').checked = Boolean(state.profile.pixelateAvatar);
    document.querySelectorAll('#wiz-skill-presets .chip-option').forEach(c => c.classList.remove('selected-gold'));
    renderWizSkills();
    document.getElementById('btn-wiz-finish').textContent = 'Start at Rank 1 ✦';
    setWizardStep(1);
  }
  openModal('modal-setup');
}

// =========================================================================
// POPULATE MODALS & CONFIG
// =========================================================================
function updateRecurrenceBoxes() {
  const mode = document.getElementById('task-recurrence').value;
  ['one_time', 'weekdays', 'spaced', 'goalpost'].forEach(m => {
    document.getElementById(`rec-opt-${m}`).style.display = m === mode ? 'block' : 'none';
  });
}

function populateTaskModal(taskId = null) {
  editingTaskId = taskId;
  const existing = taskId ? (state.tasks || []).find(t => t.id === taskId) : null;

  document.getElementById('task-modal-title').textContent = existing ? '✎ Edit Task / Habit' : '+ New Task / Habit';
  document.getElementById('btn-task-submit').textContent = existing ? 'Save Task' : 'Create Task';

  document.getElementById('task-title').value = existing ? existing.title : '';
  document.getElementById('task-difficulty').innerHTML = DIFFICULTIES.map(
    d => `<option value="${d.id}" ${(existing ? existing.difficulty : 'medium') === d.id ? 'selected' : ''}>${d.label} (+${d.xp} XP) — ${d.desc}</option>`
  ).join('');
  document.getElementById('task-recurrence').value = existing ? existing.recurrence : 'one_time';
  document.getElementById('task-scope').value = existing ? (existing.scope || 'today') : 'today';
  document.getElementById('task-due-date').value = existing ? (existing.dueDate || todayKey()) : todayKey();
  document.getElementById('task-interval').value = existing ? (existing.intervalDays || 2) : 2;
  document.getElementById('task-weekly-target').value = existing ? (existing.weeklyTarget || 4) : 4;

  const selDays = existing?.days || [];
  document.getElementById('task-weekday-chips').innerHTML = WEEKDAYS.map(
    w => `<button type="button" class="chip-option ${selDays.includes(w.idx) ? 'selected' : ''}" data-weekday="${w.idx}">${w.short}</button>`
  ).join('');

  const selAbs = existing?.abilities || [];
  document.getElementById('task-ability-chips').innerHTML = ABILITIES.map(
    ab => `<button type="button" class="chip-option ${selAbs.includes(ab.id) ? 'selected' : ''}" data-ability="${ab.id}">${ab.label}</button>`
  ).join('');

  const selSkills = existing?.skillIds || [];
  const skWrap = document.getElementById('task-skill-chips');
  skWrap.innerHTML =
    state.skills.length === 0
      ? `<span style="font-size:12px;color:var(--text-muted);">No skills added yet.</span>`
      : state.skills
          .map(
            sk =>
              `<button type="button" class="chip-option ${selSkills.includes(sk.id) ? 'selected-gold' : ''}" data-skill="${sk.id}"><img class="chip-skill-icon" src="${sk.iconImage || getAbilityIconUrl(sk.linkedAbility)}" alt=""/>${escapeHtml(sk.name)}</button>`
          )
          .join('');
  updateRecurrenceBoxes();
}

function populateSafeRoomModal() {
  const active = isSafeRoomActive(state);
  const passes = state.safeRoom?.passes ?? 2;
  const statusEl = document.getElementById('saferoom-modal-status');
  statusEl.innerHTML = active
    ? `<strong>🛡 ACTIVE</strong> — Decay frozen &amp; streak protected for <strong>${safeRoomDaysLeft(state)} more day(s)</strong> (until ${state.safeRoom.activeUntil}).<br/>Remaining Passes: <strong>${passes}</strong>`
    : `Safe Room is currently <strong>OFF</strong>.<br/>Available Recovery Passes: <strong style="color:var(--accent-gold);">${passes}</strong> (buy more in the Reward Shop for 200 G).`;
  document.getElementById('btn-saferoom-off').style.display = active ? 'inline-flex' : 'none';
  document.getElementById('btn-saferoom-activate').disabled = active || passes <= 0;
}

function populateRoutineModal() {
  document.getElementById('rtn-title').value = '';
  document.getElementById('rtn-difficulty').innerHTML = DIFFICULTIES.map(
    d => `<option value="${d.id}" ${d.id === 'medium' ? 'selected' : ''}>${d.label} (+${d.xp} XP)</option>`
  ).join('');
  document.getElementById('rtn-ability-chips').innerHTML = ABILITIES.map(
    ab => `<button type="button" class="chip-option" data-ability="${ab.id}">${ab.label}</button>`
  ).join('');
  document.getElementById('rtn-skill-chips').innerHTML =
    state.skills.length === 0
      ? `<span style="font-size:12px;color:var(--text-muted);">No skills added yet.</span>`
      : state.skills
          .map(sk => `<button type="button" class="chip-option" data-skill="${sk.id}"><img class="chip-skill-icon" src="${sk.iconImage || getAbilityIconUrl(sk.linkedAbility)}" alt=""/>${escapeHtml(sk.name)}</button>`)
          .join('');
}

function populatePenaltyModal() {
  document.getElementById('penalty-title').value = '';
  document.getElementById('penalty-severity').innerHTML = PENALTY_SEVERITIES.map(
    s => `<option value="${s.id}" ${s.id === 'moderate' ? 'selected' : ''}>${s.label}</option>`
  ).join('');
  document.getElementById('penalty-ability-chips').innerHTML = ABILITIES.map(
    ab => `<button type="button" class="chip-option" data-ability="${ab.id}">${ab.label}</button>`
  ).join('');
  const skWrap = document.getElementById('penalty-skill-chips');
  skWrap.innerHTML =
    state.skills.length === 0
      ? `<span style="font-size:12px;color:var(--text-muted);">No skills added yet.</span>`
      : state.skills
          .map(sk => `<button type="button" class="chip-option" data-skill="${sk.id}"><img class="chip-skill-icon" src="${sk.iconImage || getAbilityIconUrl(sk.linkedAbility)}" alt=""/>${escapeHtml(sk.name)}</button>`)
          .join('');
}

function renderSkillImgPreview(dataUrl, abilityId) {
  const img = document.getElementById('skill-icon-preview-img');
  if (img) {
    img.src = dataUrl || getAbilityIconUrl(abilityId || document.getElementById('skill-ability')?.value || 'productivity');
  }
}

function populateSkillModal(skillId = null) {
  editingSkillId = skillId;
  pendingSkillImage = undefined;
  document.getElementById('skill-ability').innerHTML = ABILITIES.map(
    ab => `<option value="${ab.id}">${ab.label}</option>`
  ).join('');
  document.getElementById('skill-icon-file').value = '';

  const sk = skillId ? state.skills.find(s => s.id === skillId) : null;
  if (sk) {
    document.getElementById('skill-modal-title').textContent = '✎ Edit Skill';
    document.getElementById('btn-skill-submit').textContent = 'Save Skill';
    document.getElementById('skill-name').value = sk.name;
    document.getElementById('skill-ability').value = sk.linkedAbility || 'productivity';
    document.getElementById('skill-keywords').value = sk.keywords || '';
    document.getElementById('skill-ms-label').value = sk.milestone?.label || '';
    document.getElementById('skill-ms-current').value = sk.milestone?.current ?? '';
    document.getElementById('skill-ms-target').value = sk.milestone?.target ?? '';
    document.getElementById('skill-ms-unit').value = sk.milestone?.unit || '';
    renderSkillImgPreview(sk.iconImage || null, sk.linkedAbility);
  } else {
    document.getElementById('skill-modal-title').textContent = '+ Add Skill';
    document.getElementById('btn-skill-submit').textContent = 'Add Skill';
    document.getElementById('skill-name').value = '';
    document.getElementById('skill-ability').value = 'productivity';
    document.getElementById('skill-keywords').value = '';
    document.getElementById('skill-ms-label').value = '';
    document.getElementById('skill-ms-current').value = '';
    document.getElementById('skill-ms-target').value = '';
    document.getElementById('skill-ms-unit').value = '';
    renderSkillImgPreview(null, 'productivity');
  }
}

function populateEditLogModal(logId) {
  editingLogId = logId;
  const entry = (state.logs || []).find(l => l.id === logId);
  if (!entry) return false;
  document.getElementById('edit-log-title').value = entry.title || '';

  const selAbs = entry.abilities || [];
  document.getElementById('edit-log-ability-chips').innerHTML = ABILITIES.map(
    ab => `<button type="button" class="chip-option ${selAbs.includes(ab.id) ? 'selected' : ''}" data-ability="${ab.id}">${ab.label}</button>`
  ).join('');

  const selSkills = entry.skillIds || [];
  const skWrap = document.getElementById('edit-log-skill-chips');
  skWrap.innerHTML =
    state.skills.length === 0
      ? `<span style="font-size:12px;color:var(--text-muted);">No skills added yet.</span>`
      : state.skills
          .map(
            sk =>
              `<button type="button" class="chip-option ${selSkills.includes(sk.id) ? 'selected-gold' : ''}" data-skill="${sk.id}"><img class="chip-skill-icon" src="${sk.iconImage || getAbilityIconUrl(sk.linkedAbility)}" alt=""/>${escapeHtml(sk.name)}</button>`
          )
          .join('');
  return true;
}

function populateBossModal() {
  document.getElementById('boss-title').value = '';
  document.getElementById('boss-tier').innerHTML = BOSS_TIERS.map(
    t => `<option value="${t.id}" ${t.id === 'boss' ? 'selected' : ''}>${t.label}</option>`
  ).join('');
  document.getElementById('boss-deadline').value = addDaysKey(todayKey(), 14);
  document.getElementById('boss-ability').innerHTML = ABILITIES.map(
    a => `<option value="${a.id}">${a.label}</option>`
  ).join('');
  document.getElementById('boss-skill').innerHTML =
    `<option value="">— None —</option>` +
    state.skills.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
  document.getElementById('boss-steps').value = '';
}

function populateTimerModal() {
  const ts = getTimerState();
  document.getElementById('timer-ability').innerHTML = ABILITIES.map(
    a => `<option value="${a.id}">${a.label}</option>`
  ).join('');
  document.getElementById('timer-skill').innerHTML =
    `<option value="">— None —</option>` +
    state.skills.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
  // Preserve current timer settings when reopening!
  document.getElementById('timer-label').value = ts.config.label || 'Deep Focus Session';
  document.getElementById('timer-minutes').value = ts.config.minutes || 25;
  document.getElementById('timer-ability').value = ts.config.abilityId || 'productivity';
  document.getElementById('timer-skill').value = ts.config.skillId || '';
  updateTimerUI(ts);
}

function updateTimerUI(ts) {
  const formatted = formatTime(ts.remainingSeconds);
  document.getElementById('timer-modal-clock').textContent = formatted;
  document.getElementById('timer-float-clock').textContent = formatted;
  document.getElementById('timer-float-label').textContent = ts.config.label || 'Focus';
  document.getElementById('btn-timer-start').textContent = ts.running ? '⏸ Pause' : '▶ Start';
  const modalOpen = document.getElementById('modal-timer').classList.contains('open');
  document.getElementById('timer-float').classList.toggle('visible', ts.running && !modalOpen);
}

function populateProfileModal() {
  const p = state.profile;
  pendingAvatarDataUrl = undefined;
  document.getElementById('prof-name').value = p.name || '';
  document.getElementById('prof-class').value = p.customClass || '';
  document.getElementById('prof-age').value = p.age ?? '';
  document.getElementById('prof-height').value = p.heightCm ?? '';
  document.getElementById('prof-weight').value = p.weightKg ?? '';
  document.getElementById('prof-goal').value = p.goal || '';
  document.getElementById('prof-pixelate').checked = Boolean(p.pixelateAvatar);
  document.getElementById('prof-photo-input').value = '';
}

function toHex(val, fallback) {
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback;
}

function populateConfigPage() {
  const curLang = state.settings.language || 'en';
  document.getElementById('btn-lang-en')?.classList.toggle('active', curLang === 'en');
  document.getElementById('btn-lang-pt')?.classList.toggle('active', curLang === 'pt');

  document.getElementById('theme-grid').innerHTML = THEMES.map(tItem => {
    const active = state.settings.theme === tItem.id ? 'active' : '';
    const swatches = tItem.swatches.map(c => `<span class="swatch" style="background:${c}"></span>`).join('');
    const modeTag = `<span class="theme-mode-pill ${tItem.mode === 'light' ? 'light' : ''}">${tItem.mode === 'light' ? t('cfg.light') : t('cfg.dark')}</span>`;
    return `
      <button type="button" class="theme-choice ${active}" data-theme-pick="${tItem.id}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
          <div class="t-name" style="margin:0;">${tItem.name}</div>
          ${modeTag}
        </div>
        <div class="t-desc">${tItem.desc}</div>
        <div class="swatch-row">${swatches}</div>
      </button>
    `;
  }).join('');

  const surfEl = document.getElementById('surface-style-group');
  if (surfEl) {
    const curSurf = state.settings.surfaceStyle || 'glass';
    surfEl.innerHTML = SURFACE_STYLES.map(
      s => `<button type="button" class="chip-option ${curSurf === s.id ? 'selected' : ''}" data-surface-pick="${s.id}">${getSurfaceLabel(s.id)}</button>`
    ).join('');
  }

  const accEl = document.getElementById('accent-presets-row');
  if (accEl) {
    const curP = (state.settings.customColors?.primary || '').toLowerCase();
    accEl.innerHTML = ACCENT_PRESETS.map(p => {
      const isSel = p.primary.toLowerCase() === curP;
      const dot = p.primary ? `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.primary};margin-right:5px;"></span>` : '';
      return `<button type="button" class="chip-option ${isSel ? 'selected-gold' : ''}" data-accent-preset="${p.id}">${dot}${getAccentLabel(p.id)}</button>`;
    }).join('');
  }

  document.getElementById('config-title-track').innerHTML = Object.values(TITLE_TRACKS)
    .map(tr => `<option value="${tr.id}" ${(state.settings.titleTrack || 'arcana') === tr.id ? 'selected' : ''}>${tr.label}</option>`)
    .join('');

  const styles = getComputedStyle(document.documentElement);
  document.getElementById('color-primary').value = toHex(state.settings.customColors.primary || styles.getPropertyValue('--accent-primary').trim(), '#7c6df7');
  document.getElementById('color-gold').value = toHex(state.settings.customColors.gold || styles.getPropertyValue('--accent-gold').trim(), '#f5c542');
  document.getElementById('color-radar').value = toHex(state.settings.customColors.radar || styles.getPropertyValue('--radar-stroke').trim(), '#a5b4fc');
  document.getElementById('setting-auto-decay').checked = Boolean(state.settings.autoDecayEnabled);
  document.getElementById('setting-sound').checked = state.settings.soundEnabled !== false;
  document.getElementById('setting-reminder').checked = Boolean(state.settings.reminderEnabled);
  document.getElementById('setting-reminder-time').value = state.settings.reminderTime || '20:00';
  const dens = state.settings.density || 'comfortable';
  document.getElementById('btn-density-comfortable')?.classList.toggle('active', dens === 'comfortable');
  document.getElementById('btn-density-compact')?.classList.toggle('active', dens === 'compact');
  const rmEl = document.getElementById('setting-reduced-motion');
  if (rmEl) rmEl.checked = Boolean(state.settings.reducedMotion);

  document.getElementById('grace-days-grid').innerHTML = ABILITIES.map(ab => {
    const val = state.settings.graceDays[ab.id] ?? ab.defaultGraceDays;
    return `
      <div>
        <label class="form-label" style="font-size:9.5px;text-align:center;">${ab.short} (d)</label>
        <input class="form-input" style="text-align:center;padding:6px 4px;" type="number" min="1" max="60" data-grace-ability="${ab.id}" value="${val}" />
      </div>
    `;
  }).join('');

  const b = state.settings.backup || {};
  document.getElementById('backup-email').value = b.email || '';
  document.getElementById('backup-drive-client').value = b.driveClientId || '';
  document.getElementById('setting-auto-drive-sync').checked = Boolean(b.autoDriveSync);
  const autoStatusEl = document.getElementById('drive-autosync-status');
  if (autoStatusEl) {
    autoStatusEl.textContent = b.autoDriveSync
      ? hasActiveDriveSession()
        ? '● Smart Auto-Sync armed for this session'
        : '○ Enabled — click Sign in & Sync once per session to arm background auto-upload'
      : '';
  }
  document.getElementById('last-backup-label').textContent = b.lastBackupAt
    ? `Last backup: ${new Date(b.lastBackupAt).toLocaleString()}`
    : 'No backup yet';

  const hcLabel = document.getElementById('hc-status-label');
  if (state.healthConnect?.connected && state.healthConnect?.lastSyncAt) {
    const modeTag = state.healthConnect.isSimulated ? 'Test Mode' : 'Live Synced';
    hcLabel.textContent = `${modeTag}: ${new Date(state.healthConnect.lastSyncAt).toLocaleTimeString()}`;
  } else if (isNativeAndroid()) {
    hcLabel.textContent = 'Android Ready (Not Connected)';
  } else {
    hcLabel.textContent = 'Android APK Only (Test Mode on PC)';
  }
}

function openReviewModal(prevWeek = false) {
  reviewPrevWeek = prevWeek;
  const rep = buildWeeklyReport(state, reviewPrevWeek);
  document.getElementById('review-modal-body').innerHTML = renderReportMarkup(rep);
  openModal('modal-review');
}

// =========================================================================
// EVENT BINDING
// =========================================================================
function bindEvents() {
  const openTask = () => { populateTaskModal(); openModal('modal-task'); };
  const openPenalty = () => { populatePenaltyModal(); openModal('modal-penalty'); };
  const openProfile = () => { populateProfileModal(); openModal('modal-profile'); };

  document.getElementById('btn-open-task').addEventListener('click', openTask);
  document.getElementById('btn-quick-task').addEventListener('click', openTask);
  document.getElementById('hud-gold').addEventListener('click', () => switchPage('shop'));
  document.getElementById('btn-open-saferoom').addEventListener('click', () => { populateSafeRoomModal(); openModal('modal-saferoom'); });
  document.getElementById('btn-open-routine').addEventListener('click', () => { populateRoutineModal(); openModal('modal-routine'); });
  document.getElementById('btn-open-auto-plan').addEventListener('click', openAutoPlanModal);
  document.getElementById('btn-stats-auto-plan').addEventListener('click', openAutoPlanModal);
  document.getElementById('btn-toggle-smart-sort').addEventListener('click', () => {
    const next = state.settings.smartSortEnabled === false;
    state.settings.smartSortEnabled = next;
    saveState(state);
    haptic('light');
    sfx.click();
    refreshCurrentView();
    showToast(next ? 'Time-of-Day Smart Sorting enabled' : 'Switched to Manual task order');
  });
  document.getElementById('btn-auto-plan-add-all').addEventListener('click', () => {
    if (!currentAutoPlan || !currentAutoPlan.proposals.length) return;
    currentAutoPlan.proposals.forEach(p => addTask(state, p));
    closeAllModals();
    haptic('medium');
    sfx.taskDone();
    refreshCurrentView();
    showToast(`Added ${currentAutoPlan.proposals.length} focus quests to your schedule!`);
  });

  // Custom In-App Confirm Sheet OK button
  document.getElementById('btn-confirm-ok').addEventListener('click', () => {
    const fn = pendingConfirmAction;
    pendingConfirmAction = null;
    closeAllModals();
    if (typeof fn === 'function') fn();
  });

  // Sticky Compact HUD on scroll
  const stickyHud = document.getElementById('sticky-hud');
  const topbarEl = document.getElementById('main-topbar');
  if (stickyHud && topbarEl && 'IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      entries => {
        const hidden = !entries[0].isIntersecting;
        stickyHud.classList.toggle('visible', hidden);
        stickyHud.setAttribute('aria-hidden', hidden ? 'false' : 'true');
      },
      { threshold: 0 }
    );
    obs.observe(topbarEl);
  }
  document.getElementById('sticky-gold')?.addEventListener('click', () => switchPage('shop'));

  // Language selector (English / Português)
  const applyLang = lang => {
    state.settings.language = lang;
    saveLanguagePref(lang);
    setLanguage(lang);
    saveState(state);
    haptic('light');
    sfx.click();
    refreshCurrentView();
    showToast(t('toast.langSwitched'));
  };
  document.getElementById('btn-lang-en')?.addEventListener('click', () => applyLang('en'));
  document.getElementById('btn-lang-pt')?.addEventListener('click', () => applyLang('pt'));

  // Density & Reduced Motion controls (CONFIG)
  document.getElementById('btn-density-comfortable')?.addEventListener('click', () => {
    state.settings.density = 'comfortable';
    saveState(state);
    refreshCurrentView();
    showToast('Density: Comfortable');
  });
  document.getElementById('btn-density-compact')?.addEventListener('click', () => {
    state.settings.density = 'compact';
    saveState(state);
    refreshCurrentView();
    showToast('Density: Compact');
  });
  document.getElementById('setting-reduced-motion')?.addEventListener('change', e => {
    state.settings.reducedMotion = e.target.checked;
    saveState(state);
    refreshCurrentView();
    showToast(e.target.checked ? 'Reduced motion enabled' : 'Full animations enabled');
  });

  // Mobile Bottom Nav & FAB Speed-Dial
  document.querySelectorAll('[data-bnav]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.bnav;
      if (target === 'more') {
        renderMoreSheet();
        openModal('modal-mobile-more');
      } else {
        switchPage(target);
      }
    });
  });

  document.getElementById('btn-mobile-fab')?.addEventListener('click', e => {
    e.stopPropagation();
    haptic('light');
    document.getElementById('mobile-fab-wrap')?.classList.toggle('open');
  });

  document.querySelectorAll('[data-fab-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('mobile-fab-wrap')?.classList.remove('open');
      haptic('light');
      const act = btn.dataset.fabAction;
      if (act === 'task') openTask();
      else if (act === 'focus') { populateTimerModal(); openModal('modal-timer'); }
      else if (act === 'penalty') openPenalty();
      else if (act === 'quicklog') {
        if (activePage !== 'status') switchPage('status');
        if (window.innerWidth <= 780) setStatusFocusMode('today');
        const input = document.getElementById('quick-log-input');
        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => input?.focus(), 200);
      }
    });
  });

  // Ctrl+K / Cmd+K Quick Log Command Bar shortcut + Escape closes popovers/FAB
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (activePage !== 'status') switchPage('status');
      if (statusFocusMode === 'character') setStatusFocusMode(window.innerWidth <= 780 ? 'today' : 'full');
      document.getElementById('quick-log-input')?.focus();
    } else if (e.key === 'Escape') {
      closeActionPopover();
      document.getElementById('mobile-fab-wrap')?.classList.remove('open');
    }
  });

  // Natural-Language Quick Log Command Bar (live clickable preview + 1-tap instant log)
  const qlInput = document.getElementById('quick-log-input');
  const qlPreview = document.getElementById('quick-log-preview');
  const renderQuickLogPreview = () => {
    const parsed = parseQuickLog(qlInput.value, state);
    if (!parsed) {
      qlPreview.style.display = 'none';
      qlDiffOverride = null;
      return;
    }
    const effectiveDiffId = qlDiffOverride || parsed.difficultyId;
    const diff = DIFFICULTIES.find(d => d.id === effectiveDiffId) || DIFFICULTIES[1];
    const absText = parsed.abilityIds.map(id => getAbilityShort(id)).join(', ');
    const skText = parsed.skillIds
      .map(id => state.skills.find(s => s.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    qlPreview.style.display = 'flex';
    qlPreview.innerHTML = `
      <button type="button" class="tag ${diff.tagClass} ql-chip-btn" id="btn-ql-cycle-diff" title="Click to change difficulty">${getDifficultyLabel(diff.id)} (+${diff.xp} XP)</button>
      <span class="tag tag-stat">+${escapeHtml(absText)}</span>
      ${skText ? `<span class="tag tag-skill">+${escapeHtml(skText)}</span>` : ''}
      <span style="margin-left:auto;font-size:10px;color:var(--text-muted);">${t('ql.enterToLog')}</span>
    `;
  };
  qlInput.addEventListener('input', () => {
    qlDiffOverride = null;
    renderQuickLogPreview();
  });
  qlPreview.addEventListener('click', e => {
    if (e.target.closest('#btn-ql-cycle-diff')) {
      const parsed = parseQuickLog(qlInput.value, state);
      const cur = qlDiffOverride || parsed?.difficultyId || 'medium';
      const idx = DIFFICULTIES.findIndex(d => d.id === cur);
      qlDiffOverride = DIFFICULTIES[(idx + 1) % DIFFICULTIES.length].id;
      haptic('light');
      renderQuickLogPreview();
    }
  });
  document.getElementById('quick-log-form').addEventListener('submit', e => {
    e.preventDefault();
    const parsed = parseQuickLog(qlInput.value, state);
    if (!parsed) return;
    const diffId = qlDiffOverride || parsed.difficultyId;
    const rect = qlInput.getBoundingClientRect();
    const res = applyXpGain(state, {
      title: parsed.title,
      difficultyId: diffId,
      abilityIds: parsed.abilityIds,
      skillIds: parsed.skillIds,
    });
    const bossHits = applyTaskDamageToMatchingBosses(state, parsed.abilityIds, parsed.skillIds, res.gainedTotalXp);
    const prRes = checkAndUpdatePersonalRecords(state, {
      distanceKm: parsed.inferredKm || 0,
      durationMinutes: parsed.inferredMinutes || 0,
      workoutMinutes: parsed.abilityIds.includes('fitness') ? parsed.inferredMinutes : 0,
      title: parsed.title,
      checkXpTotals: true,
    });
    qlInput.value = '';
    qlDiffOverride = null;
    qlPreview.style.display = 'none';
    haptic('medium');
    sfx.taskDone();
    spawnFloatingXp(`+${res.gainedTotalXp} XP`, rect.left + rect.width * 0.65, rect.top);
    refreshCurrentView();
    showToast(`Quick Logged "${parsed.title}" (+${res.gainedTotalXp} XP)`);
    bossHits.forEach(h => {
      if (h.defeated) {
        sfx.bossWin();
        showCutIn({ kicker: 'BOSS DEFEATED!', title: h.boss.title, subtitle: `+${h.rewardXp} Bonus XP`, variant: 'gold' });
      }
    });
    celebrateBrokenPrs(prRes);
    handleXpCelebration(res, parsed.title);
    scheduleSmartDriveSync();
  });

  // Swipe-to-Complete / Swipe-to-Edit & Drag-and-Drop Reordering on Task Cards
  const taskListEl = document.getElementById('task-list');
  let dragTaskId = null;

  taskListEl.addEventListener('dragstart', e => {
    const card = e.target.closest('.task-card[data-task-id]');
    if (!card) return;
    dragTaskId = card.dataset.taskId;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', dragTaskId); } catch {}
  });
  taskListEl.addEventListener('dragover', e => {
    if (!dragTaskId) return;
    const card = e.target.closest('.task-card[data-task-id]');
    if (!card || card.dataset.taskId === dragTaskId) return;
    e.preventDefault();
    taskListEl.querySelectorAll('.task-card.drag-over').forEach(c => c.classList.remove('drag-over'));
    card.classList.add('drag-over');
  });
  taskListEl.addEventListener('drop', e => {
    const card = e.target.closest('.task-card[data-task-id]');
    if (!card || !dragTaskId) return;
    e.preventDefault();
    const targetId = card.dataset.taskId;
    if (targetId && targetId !== dragTaskId) {
      if (activeTrackerTab === 'today' && state.settings.smartSortEnabled !== false) {
        state.settings.smartSortEnabled = false;
      }
      if (reorderTask(state, dragTaskId, targetId)) {
        haptic('light');
        sfx.click();
        refreshCurrentView();
      }
    }
    dragTaskId = null;
  });
  taskListEl.addEventListener('dragend', () => {
    dragTaskId = null;
    taskListEl.querySelectorAll('.task-card.dragging, .task-card.drag-over').forEach(c => {
      c.classList.remove('dragging', 'drag-over');
    });
  });

  // Touch Swipe (Right = Complete, Left = Edit) + Touch Drag Handle Reorder
  let swipeState = null;
  let touchDragId = null;
  taskListEl.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    const handle = e.target.closest('[data-drag-handle]');
    if (handle) {
      touchDragId = handle.dataset.dragHandle;
      handle.closest('.task-card')?.classList.add('dragging');
      haptic('light');
      return;
    }
    const card = e.target.closest('.task-card[data-task-id]');
    if (!card || e.target.closest('button')) return;
    swipeState = {
      id: card.dataset.taskId,
      card,
      bg: card.parentElement?.querySelector('.task-swipe-bg'),
      startX: e.touches[0].clientX,
      startY: e.touches[0].clientY,
      dx: 0,
      locked: false,
    };
  }, { passive: true });

  taskListEl.addEventListener('touchmove', e => {
    if (touchDragId) {
      e.preventDefault();
      const pt = e.touches[0];
      const under = document.elementFromPoint(pt.clientX, pt.clientY)?.closest('.task-card[data-task-id]');
      taskListEl.querySelectorAll('.task-card.drag-over').forEach(c => c.classList.remove('drag-over'));
      if (under && under.dataset.taskId !== touchDragId) under.classList.add('drag-over');
      return;
    }
    if (!swipeState) return;
    const dx = e.touches[0].clientX - swipeState.startX;
    const dy = e.touches[0].clientY - swipeState.startY;
    if (!swipeState.locked) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
        swipeState = null;
        return;
      }
      if (Math.abs(dx) > 12) {
        swipeState.locked = true;
        swipeState.card.classList.add('swiping');
      }
    }
    if (swipeState.locked) {
      swipeState.dx = Math.max(-110, Math.min(110, dx));
      swipeState.card.style.transform = `translateX(${swipeState.dx}px)`;
      if (swipeState.bg) {
        swipeState.bg.classList.toggle('swiping-right', swipeState.dx > 20);
        swipeState.bg.classList.toggle('swiping-left', swipeState.dx < -20);
      }
    }
  }, { passive: false });

  taskListEl.addEventListener('touchend', e => {
    if (touchDragId) {
      const over = taskListEl.querySelector('.task-card.drag-over');
      const targetId = over?.dataset.taskId;
      taskListEl.querySelectorAll('.task-card.dragging, .task-card.drag-over').forEach(c => {
        c.classList.remove('dragging', 'drag-over');
      });
      if (targetId && targetId !== touchDragId) {
        if (activeTrackerTab === 'today' && state.settings.smartSortEnabled !== false) {
          state.settings.smartSortEnabled = false;
        }
        if (reorderTask(state, touchDragId, targetId)) {
          haptic('medium');
          sfx.click();
          refreshCurrentView();
        }
      }
      touchDragId = null;
      return;
    }
    if (!swipeState) return;
    const { id, card, bg, dx } = swipeState;
    card.classList.remove('swiping');
    card.style.transform = '';
    bg?.classList.remove('swiping-right', 'swiping-left');
    swipeState = null;

    if (dx > 68) {
      const btn = card.querySelector('[data-complete-task]');
      if (btn && !btn.disabled) btn.click();
    } else if (dx < -68) {
      haptic('light');
      populateTaskModal(id);
      openModal('modal-task');
    }
  });
  document.getElementById('btn-open-shop-item').addEventListener('click', () => {
    document.getElementById('shop-item-name').value = '';
    document.getElementById('shop-item-cost').value = 100;
    document.getElementById('shop-item-desc').value = '';
    openModal('modal-shop-item');
  });
  document.getElementById('btn-export-card').addEventListener('click', async () => {
    sfx.click();
    showToast('Rendering Character Card PNG...');
    try {
      const fn = await exportCharacterCardPng(state);
      showToast(`📷 Exported ${fn}!`);
    } catch {
      showToast('Could not export card.', 'danger');
    }
  });
  document.getElementById('btn-reroll-bounties').addEventListener('click', () => {
    const res = generateDailyBounties(state, true);
    if (!res) { showToast('Daily free reroll already used.', 'danger'); return; }
    sfx.click();
    refreshCurrentView();
    showToast('🎯 Rolled 3 fresh Daily Bounties!');
  });
  document.getElementById('btn-saferoom-activate').addEventListener('click', () => {
    const days = Number(document.getElementById('saferoom-days').value) || 3;
    const res = activateSafeRoom(state, days);
    if (!res.ok) { showToast(res.error, 'danger'); return; }
    sfx.achievement();
    closeAllModals();
    refreshCurrentView();
    showToast(`🛡 Safe Room active for ${days} day(s)! Decay paused & streak protected.`);
  });
  document.getElementById('btn-saferoom-off').addEventListener('click', () => {
    deactivateSafeRoom(state);
    closeAllModals();
    refreshCurrentView();
    showToast('Safe Room deactivated — back in action!');
  });
  document.getElementById('form-routine').addEventListener('submit', e => {
    e.preventDefault();
    const title = document.getElementById('rtn-title').value.trim();
    const difficultyId = document.getElementById('rtn-difficulty').value;
    const abilityIds = [...document.querySelectorAll('#rtn-ability-chips .chip-option.selected')].map(c => c.dataset.ability);
    const skillIds = [...document.querySelectorAll('#rtn-skill-chips .chip-option.selected-gold')].map(c => c.dataset.skill);
    if (abilityIds.length === 0 && skillIds.length === 0) {
      showToast('Select at least one Ability or Skill.', 'danger');
      return;
    }
    addRoutine(state, { title, difficultyId, abilityIds, skillIds });
    closeAllModals();
    refreshCurrentView();
    showToast(`⚡ Added 1-tap routine: "${title}"`);
  });
  document.getElementById('form-shop-item').addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('shop-item-name').value.trim();
    const cost = Number(document.getElementById('shop-item-cost').value) || 100;
    const desc = document.getElementById('shop-item-desc').value.trim();
    if (!name) return;
    addShopItem(state, { name, cost, desc });
    closeAllModals();
    refreshCurrentView();
    showToast(`Added "${name}" (${cost} G) to Shop!`);
  });
  document.getElementById('btn-open-penalty').addEventListener('click', openPenalty);
  document.getElementById('btn-open-profile').addEventListener('click', openProfile);
  document.getElementById('avatar-container').addEventListener('click', openProfile);
  document.getElementById('btn-open-skill').addEventListener('click', () => { populateSkillModal(); openModal('modal-skill'); });
  document.getElementById('btn-open-boss').addEventListener('click', () => { populateBossModal(); openModal('modal-boss'); });
  document.getElementById('btn-open-timer').addEventListener('click', () => { populateTimerModal(); openModal('modal-timer'); });
  document.getElementById('btn-float-open').addEventListener('click', () => { populateTimerModal(); openModal('modal-timer'); });
  document.getElementById('btn-open-review').addEventListener('click', () => openReviewModal(false));
  document.getElementById('btn-review-toggle-week').addEventListener('click', () => openReviewModal(!reviewPrevWeek));
  document.getElementById('btn-open-tutorial').addEventListener('click', () => openSetupWizard(true));

  document.getElementById('btn-toggle-sound').addEventListener('click', () => {
    const next = state.settings.soundEnabled === false;
    state.settings.soundEnabled = next;
    saveSoundPref(next);
    setAudioMuted(!next);
    saveState(state);
    refreshCurrentView();
    if (next) sfx.click();
    showToast(next ? t('modal.soundOn') : t('modal.soundOff'));
  });

  document.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => switchPage(btn.dataset.page));
  });

  // Mobile Drawer Controls
  document.getElementById('btn-mobile-drawer')?.addEventListener('click', () => {
    sfx.click();
    document.getElementById('mobile-drawer').classList.add('open');
  });
  document.getElementById('btn-close-drawer')?.addEventListener('click', closeMobileDrawer);
  document.getElementById('mobile-drawer')?.addEventListener('click', e => {
    if (e.target.id === 'mobile-drawer') closeMobileDrawer();
  });

  document.querySelectorAll('[data-close-modal]').forEach(btn => btn.addEventListener('click', () => {
    closeAllModals();
    updateTimerUI(getTimerState());
  }));
  document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) {
        if (backdrop.id === 'modal-live-camera') {
          document.getElementById('btn-live-cam-close')?.click();
          return;
        }
        closeAllModals();
        updateTimerUI(getTimerState());
      }
    });
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeAllModals();
      updateTimerUI(getTimerState());
    }
  });

  document.getElementById('task-recurrence').addEventListener('change', updateRecurrenceBoxes);

  // Live-update clock preview when typing custom minutes while timer is stopped
  document.getElementById('timer-minutes').addEventListener('change', () => {
    const ts = getTimerState();
    if (!ts.running) {
      configureTimer({
        minutes: Number(document.getElementById('timer-minutes').value) || 25,
        label: document.getElementById('timer-label').value.trim() || 'Deep Focus',
        abilityId: document.getElementById('timer-ability').value,
        skillId: document.getElementById('timer-skill').value,
      });
      updateTimerUI(getTimerState());
    }
  });

  // --- FOCUS TIMER CONTROLS ---
  document.querySelectorAll('[data-timer-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.timerPreset);
      document.getElementById('timer-minutes').value = m;
      configureTimer({
        minutes: m,
        label: document.getElementById('timer-label').value.trim() || 'Deep Focus',
        abilityId: document.getElementById('timer-ability').value,
        skillId: document.getElementById('timer-skill').value,
      });
      updateTimerUI(getTimerState());
    });
  });

  const onTimerDone = info => {
    sfx.timerDone();
    const res = recordFocusSession(state, info);
    const hits = applyTaskDamageToMatchingBosses(state, [info.abilityId], info.skillId ? [info.skillId] : [], res.gainedTotalXp);
    const prRes = checkAndUpdatePersonalRecords(state, {
      focusMinutes: info.minutesCompleted,
      label: info.label,
      checkXpTotals: true,
    });
    refreshCurrentView();
    showToast(`⏱ Focus Complete (${info.minutesCompleted}m)! +${res.gainedTotalXp} XP`);
    hits.forEach(h => {
      if (h.defeated) {
        sfx.bossWin();
        showCutIn({ kicker: 'BOSS DEFEATED!', title: h.boss.title, subtitle: `+${h.rewardXp} Bonus XP`, variant: 'gold' });
      }
    });
    celebrateBrokenPrs(prRes);
    handleXpCelebration(res, 'Deep Focus Complete');
    scheduleSmartDriveSync();
  };

  document.getElementById('btn-timer-start').addEventListener('click', () => {
    const ts = getTimerState();
    if (ts.running) {
      pauseTimer();
      updateTimerUI(getTimerState());
    } else {
      if (ts.remainingSeconds === ts.totalSeconds) {
        configureTimer({
          minutes: Number(document.getElementById('timer-minutes').value) || 25,
          label: document.getElementById('timer-label').value.trim() || 'Deep Focus',
          abilityId: document.getElementById('timer-ability').value,
          skillId: document.getElementById('timer-skill').value,
        });
      }
      sfx.click();
      startTimer(updateTimerUI, onTimerDone);
    }
  });

  document.getElementById('btn-timer-stop').addEventListener('click', () => {
    stopTimer();
    updateTimerUI(getTimerState());
  });

  document.getElementById('btn-timer-finish-early').addEventListener('click', () => {
    const ts = getTimerState();
    if (ts.remainingSeconds === ts.totalSeconds) {
      showToast('Start the timer first!', 'danger');
      return;
    }
    finishTimer(false);
    closeAllModals();
  });

  // --- WIZARD RESTORE & NAVIGATION ---
  document.getElementById('btn-wiz-toggle-restore').addEventListener('click', () => {
    const panel = document.getElementById('wiz-restore-panel');
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });

  document.getElementById('wiz-import-json').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.profile || !parsed.abilities) throw new Error('Invalid');
        parsed.setupCompleted = true;
        state = normalizeState(parsed);
        saveState(state);
        document.getElementById('modal-setup').classList.remove('open');
      syncBodyModalState();
        syncBodyModalState();
        refreshCurrentView();
        showToast(`Welcome back, ${state.profile.name || 'Player'}! Backup restored.`);
      } catch {
        showToast('Invalid JSON backup file.', 'danger');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-wiz-restore-code').addEventListener('click', () => {
    const code = document.getElementById('wiz-restore-code').value.trim();
    if (!code) return;
    try {
      const parsed = decodeBackupCode(code);
      parsed.setupCompleted = true;
      state = normalizeState(parsed);
      saveState(state);
      document.getElementById('wiz-restore-code').value = '';
      document.getElementById('modal-setup').classList.remove('open');
      syncBodyModalState();
      refreshCurrentView();
      showToast(`Welcome back, ${state.profile.name || 'Player'}! Backup restored.`);
    } catch {
      showToast('Invalid backup code.', 'danger');
    }
  });

  document.getElementById('btn-wiz-next').addEventListener('click', () => { if (wizStep < 3) setWizardStep(wizStep + 1); });
  document.getElementById('btn-wiz-back').addEventListener('click', () => { if (wizStep > 1) setWizardStep(wizStep - 1); });

  document.getElementById('wiz-photo-input').addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      wizPhotoDataUrl = await compressImageFile(file);
      showToast('Photo uploaded!');
    } catch {
      showToast('Could not read photo.', 'danger');
    }
  });

  document.getElementById('btn-wiz-add-skill').addEventListener('click', () => {
    const name = document.getElementById('wiz-custom-skill').value.trim();
    const linkedAbility = document.getElementById('wiz-custom-skill-ab').value;
    if (!name) return;
    if (!wizSkills.some(s => s.name.toLowerCase() === name.toLowerCase())) {
      wizSkills.push({ name, icon: '✦', linkedAbility });
      renderWizSkills();
    }
    document.getElementById('wiz-custom-skill').value = '';
  });

  document.getElementById('btn-wiz-finish').addEventListener('click', () => {
    if (!state.setupCompleted) {
      state.profile.name = document.getElementById('wiz-name').value.trim() || 'Player';
      state.profile.age = Number(document.getElementById('wiz-age').value) || null;
      state.profile.heightCm = Number(document.getElementById('wiz-height').value) || null;
      state.profile.weightKg = Number(document.getElementById('wiz-weight').value) || null;
      state.profile.goal = document.getElementById('wiz-goal').value.trim() || 'Level up every day.';
      state.profile.pixelateAvatar = document.getElementById('wiz-pixelate').checked;
      if (wizPhotoDataUrl) state.profile.avatarDataUrl = wizPhotoDataUrl;
      if (state.profile.weightKg) recordBodySnapshot(state);

      wizSkills.forEach((s, idx) => {
        state.skills.push({
          id: 'sk_' + Date.now() + '_' + idx,
          name: s.name,
          icon: s.icon,
          linkedAbility: s.linkedAbility,
          xp: 0,
        });
      });

      state.setupCompleted = true;
      saveState(state);
      refreshCurrentView();
      checkAchievementsAndNotify();
      showToast(`Welcome, ${state.profile.name}! You start at LV.1 · Rank 1.`);
    }
    document.getElementById('modal-setup').classList.remove('open');
    syncBodyModalState();
  });

  // --- GLOBAL DELEGATED CLICKS ---
  document.body.addEventListener('click', e => {
    // Close open popovers & FAB when clicking outside them
    if (!e.target.closest('#action-popover') && !e.target.closest('[data-task-menu]') && !e.target.closest('[data-skill-menu]')) {
      closeActionPopover();
    }
    if (!e.target.closest('#mobile-fab-wrap')) {
      document.getElementById('mobile-fab-wrap')?.classList.remove('open');
    }

    // Collapsible Smart Briefing toggle
    if (e.target.closest('#btn-toggle-briefing')) {
      briefingExpanded = !briefingExpanded;
      haptic('light');
      refreshCurrentView();
      return;
    }

    // Status Focus Mode Switcher (Today / Character / Full)
    const focusBtn = e.target.closest('[data-status-focus]');
    if (focusBtn) {
      setStatusFocusMode(focusBtn.dataset.statusFocus);
      haptic('light');
      sfx.click();
      return;
    }

    // Interactive Radar Axis / Ability Mini click -> inspect & highlight
    const radarHit = e.target.closest('[data-radar-ability]');
    if (radarHit) {
      const abId = radarHit.dataset.radarAbility;
      selectedRadarAbility = selectedRadarAbility === abId ? null : abId;
      haptic('light');
      sfx.click();
      refreshCurrentView();
      return;
    }

    // Toggle Ability Filter on Tasks & Skills
    const filterToggle = e.target.closest('[data-toggle-ability-filter]');
    if (filterToggle) {
      const abId = filterToggle.dataset.toggleAbilityFilter;
      abilityFilter = abilityFilter === abId ? null : abId;
      haptic('light');
      sfx.click();
      refreshCurrentView();
      return;
    }
    if (e.target.closest('#btn-clear-ability-filter')) {
      abilityFilter = null;
      selectedRadarAbility = null;
      refreshCurrentView();
      return;
    }

    // Mobile "More" Bottom Sheet navigation
    const moreDest = e.target.closest('[data-more-dest]');
    if (moreDest) {
      const dest = moreDest.dataset.moreDest;
      closeAllModals();
      if (dest === 'tutorial') openSetupWizard(true);
      else switchPage(dest);
      return;
    }

    // Task & Skill ⋯ Action Popovers
    const taskMenuBtn = e.target.closest('[data-task-menu]');
    if (taskMenuBtn) {
      e.stopPropagation();
      haptic('light');
      openTaskPopover(taskMenuBtn.dataset.taskMenu, taskMenuBtn);
      return;
    }
    const skillMenuBtn = e.target.closest('[data-skill-menu]');
    if (skillMenuBtn) {
      e.stopPropagation();
      haptic('light');
      openSkillPopover(skillMenuBtn.dataset.skillMenu, skillMenuBtn);
      return;
    }
    const popEditSkill = e.target.closest('[data-pop-edit-skill]');
    if (popEditSkill) {
      closeActionPopover();
      populateSkillModal(popEditSkill.dataset.popEditSkill);
      openModal('modal-skill');
      return;
    }

    const presetBtn = e.target.closest('[data-preset-skill]');
    if (presetBtn) {
      const [name, linkedAbility] = presetBtn.dataset.presetSkill.split('|');
      const idx = wizSkills.findIndex(s => s.name === name);
      if (idx >= 0) { wizSkills.splice(idx, 1); presetBtn.classList.remove('selected-gold'); }
      else { wizSkills.push({ name, linkedAbility }); presetBtn.classList.add('selected-gold'); }
      renderWizSkills();
      return;
    }

    const wizRem = e.target.closest('[data-wiz-rem-skill]');
    if (wizRem) {
      const removed = wizSkills.splice(Number(wizRem.dataset.wizRemSkill), 1)[0];
      if (removed) {
        document.querySelectorAll('#wiz-skill-presets .chip-option').forEach(c => {
          if (c.dataset.presetSkill.startsWith(removed.name + '|')) c.classList.remove('selected-gold');
        });
      }
      renderWizSkills();
      return;
    }

    const dayPreset = e.target.closest('[data-day-preset]');
    if (dayPreset) {
      const p = dayPreset.dataset.dayPreset;
      const targetDays = p === 'weekdays' ? [1, 2, 3, 4, 5] : p === 'weekends' ? [6, 0] : [0, 1, 2, 3, 4, 5, 6];
      document.querySelectorAll('#task-weekday-chips .chip-option').forEach(c => {
        c.classList.toggle('selected', targetDays.includes(Number(c.dataset.weekday)));
      });
      return;
    }

    // Equip unlocked achievement title
    const equipBtn = e.target.closest('[data-equip-title]');
    if (equipBtn) {
      state.profile.customClass = equipBtn.dataset.equipTitle;
      saveState(state);
      sfx.click();
      refreshCurrentView();
      showToast(state.profile.customClass ? `Equipped title: "${state.profile.customClass}"` : 'Switched back to Auto Level Title');
      return;
    }

    // Achievement category filter
    const achCatBtn = e.target.closest('[data-ach-cat]');
    if (achCatBtn) {
      activeAchCategory = achCatBtn.dataset.achCat;
      renderTrophiesPage(state, activeAchCategory);
      return;
    }

    // Skill Milestone +Step increment
    const msBtn = e.target.closest('[data-ms-inc]');
    if (msBtn) {
      const res = incrementSkillMilestone(state, msBtn.dataset.msInc, Number(msBtn.dataset.msStep) || 1);
      if (res) {
        sfx.taskDone();
        refreshCurrentView();
        showToast(
          res.justCompleted
            ? `✦ MILESTONE COMPLETE! ${res.skillName} (${res.current}/${res.target}) · +${res.gainedTotalXp} XP!`
            : `${res.skillName} progress: ${res.current}/${res.target} (+${res.gainedTotalXp} XP)`
        );
        handleXpCelebration(res, res.skillName);
      }
      return;
    }

    // Boss Step Strike
    const bossStepBtn = e.target.closest('[data-boss-step]');
    if (bossStepBtn) {
      const [bossId, stepId] = bossStepBtn.dataset.bossStep.split('|');
      const res = toggleBossStep(state, bossId, stepId);
      if (res) {
        if (res.defeated) {
          sfx.bossWin();
          showCutIn({ kicker: 'BOSS DEFEATED!', title: res.boss.title, subtitle: `+${res.rewardXp} Bonus XP`, variant: 'gold' });
          if (res.xpResult) handleXpCelebration(res.xpResult, res.boss.title);
        } else {
          sfx.bossHit();
          showToast(`⚔️ Dealt −${res.dmg} HP to ${res.boss.title}!`);
          checkAchievementsAndNotify();
        }
        refreshCurrentView();
      }
      return;
    }

    // Boss Direct Strike
    const bossStrikeBtn = e.target.closest('[data-boss-strike]');
    if (bossStrikeBtn) {
      const [bossId, amt] = bossStrikeBtn.dataset.bossStrike.split('|');
      const res = damageBoss(state, bossId, Number(amt) || 60);
      if (res) {
        if (res.defeated) {
          sfx.bossWin();
          showCutIn({ kicker: 'BOSS DEFEATED!', title: res.boss.title, subtitle: `+${res.rewardXp} Bonus XP`, variant: 'gold' });
          if (res.xpResult) handleXpCelebration(res.xpResult, res.boss.title);
        } else {
          sfx.bossHit();
          showToast(`⚔️ Strike! −${res.dmg} HP on ${res.boss.title} (${res.boss.hp} HP left)`);
          checkAchievementsAndNotify();
        }
        refreshCurrentView();
      }
      return;
    }

    // Delete Boss (with 5.5s Undo!)
    const delBossBtn = e.target.closest('[data-delete-boss]');
    if (delBossBtn) {
      const b = state.bosses.find(x => x.id === delBossBtn.dataset.deleteBoss);
      deleteWithUndo(`Removed Boss "${b?.title || 'Boss'}"`, () => deleteBoss(state, delBossBtn.dataset.deleteBoss));
      return;
    }

    // Multi-select chip toggles
    const chip = e.target.closest('.chip-option');
    if (
      chip &&
      !chip.dataset.presetSkill &&
      !chip.dataset.equipTitle &&
      !chip.dataset.surfacePick &&
      !chip.dataset.accentPreset
    ) {
      if (chip.dataset.skill) chip.classList.toggle('selected-gold');
      else chip.classList.toggle('selected');
      return;
    }

    // Tracker tab switch (with smooth transition)
    const tabBtn = e.target.closest('[data-tracker-tab]');
    if (tabBtn) {
      activeTrackerTab = tabBtn.dataset.trackerTab;
      haptic('light');
      sfx.click();
      refreshCurrentView();
      const tl = document.getElementById('task-list');
      if (tl) {
        tl.classList.remove('view-animate');
        void tl.offsetWidth;
        tl.classList.add('view-animate');
      }
      return;
    }

    // Claim Daily Bounty
    const claimBty = e.target.closest('[data-claim-bounty]');
    if (claimBty) {
      const rect = claimBty.getBoundingClientRect();
      const res = claimBounty(state, claimBty.dataset.claimBounty);
      if (res) {
        haptic('medium');
        sfx.taskDone();
        spawnFloatingXp(`+${res.gainedTotalXp} XP`, rect.left + rect.width / 2, rect.top);
        refreshCurrentView();
        showToast(`Bounty claimed! +${res.gainedTotalXp} XP · +${res.goldEarned} G`);
        handleXpCelebration(res, res.bounty.title);
      }
      return;
    }

    // Delete or 1-Tap Run Quick Routine (with 5.5s Undo!)
    const delRtn = e.target.closest('[data-del-routine]');
    if (delRtn) {
      e.stopPropagation();
      const r = (state.routines || []).find(x => x.id === delRtn.dataset.delRoutine);
      deleteWithUndo(`Deleted routine "${r?.title || 'Routine'}"`, () => deleteRoutine(state, delRtn.dataset.delRoutine));
      return;
    }
    const runRtn = e.target.closest('[data-run-routine]');
    if (runRtn) {
      const rect = runRtn.getBoundingClientRect();
      const res = runRoutine(state, runRtn.dataset.runRoutine);
      if (res) {
        haptic('medium');
        sfx.taskDone();
        spawnFloatingXp(`+${res.gainedTotalXp} XP`, rect.left + rect.width / 2, rect.top);
        applyTaskDamageToMatchingBosses(state, res.routine.abilities, res.routine.skillIds, res.gainedTotalXp);
        refreshCurrentView();
        showToast(`${res.routine.title}: +${res.gainedTotalXp} XP · +${res.goldEarned} G`);
        handleXpCelebration(res, res.routine.title);
      }
      return;
    }

    // Shop Redeem & Delete (with 5.5s Undo!)
    const redeemBtn = e.target.closest('[data-redeem-shop]');
    if (redeemBtn) {
      const res = redeemShopItem(state, redeemBtn.dataset.redeemShop);
      if (!res.ok) { showToast(res.error, 'danger'); return; }
      haptic('success');
      sfx.achievement();
      refreshCurrentView();
      showToast(`Redeemed "${res.item.name}" (−${res.item.cost} G)!`);
      return;
    }
    const delShop = e.target.closest('[data-del-shop]');
    if (delShop) {
      const it = (state.shopItems || []).find(x => x.id === delShop.dataset.delShop);
      deleteWithUndo(`Removed "${it?.name || 'Reward'}" from Shop`, () => deleteShopItem(state, delShop.dataset.delShop));
      return;
    }

    // Task Pin, Edit & Reorder (from ⋯ Action Popover)
    const pinBtn = e.target.closest('[data-pin-task]');
    if (pinBtn) {
      closeActionPopover();
      const res = togglePinTask(state, pinBtn.dataset.pinTask);
      if (!res.ok && res.error) showToast(res.error, 'danger');
      else { haptic('light'); sfx.click(); refreshCurrentView(); }
      return;
    }
    const editTaskBtn = e.target.closest('[data-edit-task]');
    if (editTaskBtn) {
      closeActionPopover();
      populateTaskModal(editTaskBtn.dataset.editTask);
      openModal('modal-task');
      return;
    }
    const moveTaskBtn = e.target.closest('[data-move-task]');
    if (moveTaskBtn) {
      closeActionPopover();
      const [tid, dir] = moveTaskBtn.dataset.moveTask.split('|');
      let switchedManual = false;
      if (activeTrackerTab === 'today' && state.settings.smartSortEnabled !== false) {
        state.settings.smartSortEnabled = false;
        switchedManual = true;
      }
      if (moveTaskOrder(state, tid, Number(dir)) || switchedManual) {
        saveState(state);
        haptic('light');
        sfx.click();
        refreshCurrentView();
        if (switchedManual) showToast('Switched to Manual task order');
      }
      return;
    }

    // Smart Briefing: Safe Room quick shortcut
    if (e.target.closest('#btn-briefing-saferoom')) {
      populateSafeRoomModal();
      openModal('modal-saferoom');
      return;
    }

    // Adaptive Goalpost / Difficulty suggestions
    const applyAdaptBtn = e.target.closest('[data-apply-adaptive]');
    if (applyAdaptBtn) {
      const sig = getAdaptiveSuggestions(state).find(s => s.id === applyAdaptBtn.dataset.applyAdaptive);
      if (sig && applyAdaptiveSuggestion(state, sig)) {
        sfx.taskDone();
        refreshCurrentView();
        showToast(`✓ Applied: ${sig.title}`);
      }
      return;
    }
    const dismissAdaptBtn = e.target.closest('[data-dismiss-adaptive]');
    if (dismissAdaptBtn) {
      dismissAdaptiveSuggestion(state, dismissAdaptBtn.dataset.dismissAdaptive);
      refreshCurrentView();
      return;
    }

    // Smart Learn Rule banner (after re-linking a completed log entry)
    if (e.target.closest('[data-learn-yes]')) {
      if (pendingLearnRule) {
        learnSkillKeyword(state, pendingLearnRule.skillId, pendingLearnRule.keyword);
        showToast(`🧠 Learned! Future "${pendingLearnRule.keyword}" activities will auto-link to ${pendingLearnRule.skillName}.`);
        pendingLearnRule = null;
        renderLearnRuleBanner();
      }
      return;
    }
    if (e.target.closest('[data-learn-no]')) {
      pendingLearnRule = null;
      renderLearnRuleBanner();
      return;
    }

    // Weakest-Stat Weekly Auto-Planner: single task add
    const addPlanBtn = e.target.closest('[data-add-plan-idx]');
    if (addPlanBtn && currentAutoPlan) {
      const idx = Number(addPlanBtn.dataset.addPlanIdx);
      const proposal = currentAutoPlan.proposals[idx];
      if (proposal) {
        addTask(state, proposal);
        addPlanBtn.disabled = true;
        addPlanBtn.textContent = '✓ Added';
        sfx.taskDone();
        refreshCurrentView();
        showToast(`+ Added "${proposal.title}"`);
      }
      return;
    }

    // Cloud Sync Banner actions (pull newer Drive backup or dismiss)
    if (e.target.closest('[data-cloud-pull]')) {
      const clientId = state.settings?.backup?.driveClientId;
      if (clientId) {
        restoreBackupFromDrive(clientId, { silent: true })
          .catch(() => restoreBackupFromDrive(clientId, { silent: false }))
          .then(restored => {
            restored.setupCompleted = true;
            state = normalizeState(restored);
            saveState(state, { preserveTimestamp: true });
            document.getElementById('cloud-sync-banner').style.display = 'none';
            refreshCurrentView();
            showToast('☁ Pulled latest save from Google Drive!');
          })
          .catch(err => showToast(err.message || 'Could not pull cloud backup.', 'danger'));
      }
      return;
    }
    if (e.target.closest('[data-cloud-dismiss]')) {
      document.getElementById('cloud-sync-banner').style.display = 'none';
      return;
    }

    // Complete task (1-click or swipe right)
    const completeBtn = e.target.closest('[data-complete-task]');
    if (completeBtn) {
      const rect = completeBtn.getBoundingClientRect();
      const taskObj = state.tasks.find(t => t.id === completeBtn.dataset.completeTask);
      const res = completeTask(state, completeBtn.dataset.completeTask);
      if (!res) return;
      haptic('medium');
      sfx.taskDone();
      spawnFloatingXp(`+${res.gainedTotalXp} XP`, rect.left + 44, rect.top);
      if (res.goldEarned > 0) {
        setTimeout(() => spawnFloatingXp(`+${res.goldEarned} G`, rect.left + 84, rect.top + 8, true), 110);
      }

      // Deal automatic damage to any active Boss linked to the same ability or skill!
      const bossHits = taskObj
        ? applyTaskDamageToMatchingBosses(state, taskObj.abilities, taskObj.skillIds, res.gainedTotalXp)
        : [];
      const prRes = checkAndUpdatePersonalRecords(state, { checkXpTotals: true });

      refreshCurrentView();
      if (res.goalpostBonusTriggered) {
        showToast(`GOALPOST QUOTA REACHED! +${res.gainedTotalXp} XP (with Bonus!)`);
      } else {
        showToast(`+${res.gainedTotalXp} XP · ${res.taskTitle}`);
      }
      bossHits.forEach(h => {
        if (h.defeated) {
          sfx.bossWin();
          showCutIn({ kicker: 'BOSS DEFEATED!', title: h.boss.title, subtitle: `+${h.rewardXp} Bonus XP`, variant: 'gold' });
        } else {
          showToast(`−${h.dmg} HP dealt to Boss "${h.boss.title}"!`);
        }
      });
      celebrateBrokenPrs(prRes);
      handleXpCelebration(res, res.taskTitle);
      scheduleSmartDriveSync();
      return;
    }

    // Delete task (with 5.5s Undo!)
    const delTaskBtn = e.target.closest('[data-delete-task]');
    if (delTaskBtn) {
      closeActionPopover();
      const t = state.tasks.find(x => x.id === delTaskBtn.dataset.deleteTask);
      deleteWithUndo(`Deleted "${t?.title || 'Task'}"`, () => deleteTask(state, delTaskBtn.dataset.deleteTask));
      return;
    }

    // Edit completed log entry (re-link skills & abilities)
    const editLogBtn = e.target.closest('[data-edit-log]');
    if (editLogBtn) {
      if (populateEditLogModal(editLogBtn.dataset.editLog)) {
        openModal('modal-edit-log');
      }
      return;
    }

    // Delete log entry & reverse XP (with 5.5s Undo!)
    const delLogBtn = e.target.closest('[data-delete-log]');
    if (delLogBtn) {
      const entry = state.logs.find(x => x.id === delLogBtn.dataset.deleteLog);
      deleteWithUndo(`Removed log "${entry?.title || 'Entry'}" (XP reversed)`, () => deleteLogEntry(state, delLogBtn.dataset.deleteLog));
      return;
    }

    // Delete skill (with 5.5s Undo!)
    const delSkillBtn = e.target.closest('[data-delete-skill]');
    if (delSkillBtn) {
      closeActionPopover();
      const id = delSkillBtn.dataset.deleteSkill;
      const sk = state.skills.find(s => s.id === id);
      if (sk) {
        deleteWithUndo(`Removed skill "${sk.name}"`, () => {
          state.skills = state.skills.filter(s => s.id !== id);
          saveState(state);
          return true;
        });
      }
      return;
    }

    // Theme picker
    const themePick = e.target.closest('[data-theme-pick]');
    if (themePick) {
      state.settings.theme = themePick.dataset.themePick;
      saveState(state);
      haptic('light');
      sfx.click();
      refreshCurrentView();
      return;
    }

    // Surface style picker (Frosted Glass / Minimal Matte / Tactical Sharp)
    const surfPick = e.target.closest('[data-surface-pick]');
    if (surfPick) {
      state.settings.surfaceStyle = surfPick.dataset.surfacePick;
      saveState(state);
      haptic('light');
      sfx.click();
      refreshCurrentView();
      return;
    }

    // Quick Accent Preset remix
    const accentPick = e.target.closest('[data-accent-preset]');
    if (accentPick) {
      const preset = ACCENT_PRESETS.find(p => p.id === accentPick.dataset.accentPreset);
      if (preset) {
        state.settings.customColors = { primary: preset.primary, gold: preset.gold, radar: preset.radar };
        saveState(state);
        haptic('light');
        sfx.click();
        refreshCurrentView();
      }
      return;
    }
  });

  // Moon / Star toggle
  document.getElementById('btn-mode-moons').addEventListener('click', () => {
    state.settings.skillDisplay = 'moons';
    saveState(state);
    refreshCurrentView();
  });
  document.getElementById('btn-mode-stars').addEventListener('click', () => {
    state.settings.skillDisplay = 'stars';
    saveState(state);
    refreshCurrentView();
  });

  // Create New Task
  document.getElementById('form-task').addEventListener('submit', e => {
    e.preventDefault();
    const title = document.getElementById('task-title').value.trim();
    const difficultyId = document.getElementById('task-difficulty').value;
    const recurrence = document.getElementById('task-recurrence').value;
    const scope = document.getElementById('task-scope').value;
    const dueDate = document.getElementById('task-due-date').value || todayKey();
    const intervalDays = Number(document.getElementById('task-interval').value) || 2;
    const weeklyTarget = Number(document.getElementById('task-weekly-target').value) || 4;
    const days = [...document.querySelectorAll('#task-weekday-chips .chip-option.selected')].map(c => Number(c.dataset.weekday));
    const abilityIds = [...document.querySelectorAll('#task-ability-chips .chip-option.selected')].map(c => c.dataset.ability);
    const skillIds = [...document.querySelectorAll('#task-skill-chips .chip-option.selected-gold')].map(c => c.dataset.skill);

    if (recurrence === 'weekdays' && days.length === 0) {
      showToast('Select at least one day of the week.', 'danger');
      return;
    }
    if (abilityIds.length === 0 && skillIds.length === 0) {
      showToast('Select at least one Ability or Skill.', 'danger');
      return;
    }

    if (editingTaskId) {
      updateTask(state, editingTaskId, { title, difficultyId, recurrence, scope, dueDate, days, intervalDays, weeklyTarget, abilityIds, skillIds });
      editingTaskId = null;
      closeAllModals();
      refreshCurrentView();
      showToast(`Updated task: "${title}"`);
    } else {
      addTask(state, { title, difficultyId, recurrence, scope, dueDate, days, intervalDays, weeklyTarget, abilityIds, skillIds });
      closeAllModals();
      if (recurrence !== 'one_time' && activeTrackerTab === 'log') activeTrackerTab = 'today';
      refreshCurrentView();
      showToast(`Added task: "${title}"`);
    }
  });

  // Save Edited Log Entry & Re-Route XP (+ Smart Learning from Manual Re-Links!)
  document.getElementById('form-edit-log').addEventListener('submit', e => {
    e.preventDefault();
    if (!editingLogId) return;
    const existingLog = (state.logs || []).find(l => l.id === editingLogId);
    const oldSkillIds = [...(existingLog?.skillIds || [])];
    const oldTitle = existingLog?.title || '';

    const title = document.getElementById('edit-log-title').value.trim();
    const abilityIds = [...document.querySelectorAll('#edit-log-ability-chips .chip-option.selected')].map(c => c.dataset.ability);
    const skillIds = [...document.querySelectorAll('#edit-log-skill-chips .chip-option.selected-gold')].map(c => c.dataset.skill);

    if (abilityIds.length === 0 && skillIds.length === 0) {
      showToast('Select at least one Ability or Skill.', 'danger');
      return;
    }

    updateLogEntry(state, editingLogId, { title, abilityIds, skillIds });
    editingLogId = null;
    closeAllModals();
    sfx.click();

    const learnRule = detectLearnableRelinkRule(state, title || oldTitle, oldSkillIds, skillIds);
    if (learnRule) {
      pendingLearnRule = learnRule;
      renderLearnRuleBanner();
    }

    refreshCurrentView();
    checkAchievementsAndNotify();
    showToast('Log updated & XP re-routed cleanly!');
  });

  // Summon New Boss
  document.getElementById('form-boss').addEventListener('submit', e => {
    e.preventDefault();
    const title = document.getElementById('boss-title').value.trim();
    const tierId = document.getElementById('boss-tier').value;
    const deadline = document.getElementById('boss-deadline').value;
    const abilityId = document.getElementById('boss-ability').value;
    const skillId = document.getElementById('boss-skill').value;
    const steps = document.getElementById('boss-steps').value.split('\n');
    createBoss(state, { title, tierId, deadline, abilityId, skillId, steps });
    closeAllModals();
    sfx.bossHit();
    refreshCurrentView();
    showToast(`⚔️ Boss Summoned: "${title}"!`);
  });

  // Submit Penalty
  document.getElementById('form-penalty').addEventListener('submit', e => {
    e.preventDefault();
    const title = document.getElementById('penalty-title').value.trim();
    const severityId = document.getElementById('penalty-severity').value;
    const abilityIds = [...document.querySelectorAll('#penalty-ability-chips .chip-option.selected')].map(c => c.dataset.ability);
    const skillIds = [...document.querySelectorAll('#penalty-skill-chips .chip-option.selected-gold')].map(c => c.dataset.skill);

    if (abilityIds.length === 0 && skillIds.length === 0) {
      showToast('Select at least one affected Ability or Skill.', 'danger');
      return;
    }

    const res = logPenalty(state, { title, severityId, abilityIds, skillIds, auto: false });
    sfx.penalty();
    closeAllModals();
    refreshCurrentView();
    showToast(`−${res.penaltyXp} XP applied for "${title}"`, 'danger');
    if (res.rankDowns.length > 0) {
      showCutIn({ kicker: 'RANK DOWN', title: res.rankDowns[0], subtitle: title, variant: 'danger' });
    }
  });

  // Right-click (PC) & Long-press (Mobile) on Skill to Edit
  document.getElementById('skills-list').addEventListener('contextmenu', e => {
    const item = e.target.closest('[data-edit-skill]');
    if (!item || e.target.closest('[data-delete-skill]') || e.target.closest('[data-ms-inc]')) return;
    e.preventDefault();
    populateSkillModal(item.dataset.editSkill);
    openModal('modal-skill');
  });

  let longPressTimer = null;
  document.getElementById('skills-list').addEventListener('touchstart', e => {
    const item = e.target.closest('[data-edit-skill]');
    if (!item || e.target.closest('[data-delete-skill]') || e.target.closest('[data-ms-inc]')) return;
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      populateSkillModal(item.dataset.editSkill);
      openModal('modal-skill');
    }, 520);
  }, { passive: true });
  ['touchend', 'touchmove', 'touchcancel'].forEach(ev => {
    document.getElementById('skills-list').addEventListener(ev, () => {
      if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
    }, { passive: true });
  });

  document.getElementById('skill-ability').addEventListener('change', e => {
    const existingImg = editingSkillId ? state.skills.find(s => s.id === editingSkillId)?.iconImage : null;
    const activeCustom = pendingSkillImage !== undefined ? pendingSkillImage : existingImg;
    if (!activeCustom) renderSkillImgPreview(null, e.target.value);
  });

  document.getElementById('skill-icon-file').addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      pendingSkillImage = await compressImageFile(file, 64, 0.72);
      renderSkillImgPreview(pendingSkillImage);
    } catch {
      showToast('Could not read icon image.', 'danger');
    }
  });
  document.getElementById('btn-clear-skill-img').addEventListener('click', () => {
    pendingSkillImage = null;
    document.getElementById('skill-icon-file').value = '';
    renderSkillImgPreview(null, document.getElementById('skill-ability').value);
  });

  document.getElementById('form-skill').addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('skill-name').value.trim();
    const linkedAbility = document.getElementById('skill-ability').value;
    const keywords = document.getElementById('skill-keywords').value.trim();
    const msLabel = document.getElementById('skill-ms-label').value.trim();
    const msTarget = Number(document.getElementById('skill-ms-target').value) || 0;
    const msCurrent = Number(document.getElementById('skill-ms-current').value) || 0;
    const msUnit = document.getElementById('skill-ms-unit').value.trim();
    const milestone = msTarget > 0 ? { label: msLabel || 'Progress', current: msCurrent, target: msTarget, unit: msUnit } : null;
    if (!name) return;

    if (editingSkillId) {
      const sk = state.skills.find(s => s.id === editingSkillId);
      if (sk) {
        sk.name = name;
        sk.linkedAbility = linkedAbility;
        sk.keywords = keywords;
        sk.milestone = milestone;
        if (pendingSkillImage !== undefined) sk.iconImage = pendingSkillImage;
        saveState(state);
        closeAllModals();
        refreshCurrentView();
        showToast(`Updated skill: ${name}`);
      }
    } else {
      state.skills.push({
        id: 'sk_' + Date.now(),
        name,
        iconImage: pendingSkillImage || null,
        linkedAbility,
        keywords,
        milestone,
        xp: 0,
      });
      saveState(state);
      closeAllModals();
      refreshCurrentView();
      checkAchievementsAndNotify();
      showToast(`Added skill: ${name}`);
    }
  });

  // Profile Photo Upload & Save
  const handleProfilePhotoFile = async file => {
    if (!file) return;
    try {
      pendingAvatarDataUrl = await compressImageFile(file);
      showToast('Photo ready — click Save to apply!');
    } catch {
      showToast('Could not read image.', 'danger');
    }
  };
  document.getElementById('prof-photo-input').addEventListener('change', e => handleProfilePhotoFile(e.target.files?.[0]));
  document.getElementById('prof-photo-camera').addEventListener('change', e => handleProfilePhotoFile(e.target.files?.[0]));
  document.getElementById('wiz-photo-camera').addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      wizPhotoDataUrl = await compressImageFile(file);
      showToast('Photo captured!');
    } catch {
      showToast('Could not read photo.', 'danger');
    }
  });
  document.getElementById('skill-icon-camera').addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      pendingSkillImage = await compressImageFile(file, 64, 0.72);
      renderSkillImgPreview(pendingSkillImage);
    } catch {
      showToast('Could not read icon image.', 'danger');
    }
  });

  // Live In-App Camera Controller (with automatic fallback to Native Android Camera Intent)
  let liveCamStream = null;
  let liveCamTarget = 'profile';
  let liveCamFacing = 'user';

  function stopLiveCamera() {
    if (liveCamStream) {
      liveCamStream.getTracks().forEach(tr => tr.stop());
      liveCamStream = null;
    }
    const vid = document.getElementById('live-cam-video');
    if (vid) vid.srcObject = null;
    document.getElementById('modal-live-camera')?.classList.remove('open');
    syncBodyModalState();
  }

  async function startLiveCamera(target, facing = 'user') {
    liveCamTarget = target;
    liveCamFacing = facing;
    const fallbackInputId =
      target === 'wiz' ? 'wiz-photo-camera' : target === 'skill' ? 'skill-icon-camera' : 'prof-photo-camera';

    if (!navigator.mediaDevices?.getUserMedia) {
      document.getElementById(fallbackInputId)?.click();
      return;
    }
    try {
      if (liveCamStream) {
        liveCamStream.getTracks().forEach(tr => tr.stop());
        liveCamStream = null;
      }
      liveCamStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      const vid = document.getElementById('live-cam-video');
      vid.srcObject = liveCamStream;
      await vid.play().catch(() => {});
      document.getElementById('modal-live-camera').classList.add('open');
      syncBodyModalState();
    } catch {
      // Fallback cleanly to Android native camera capture intent if getUserMedia is blocked/unavailable
      stopLiveCamera();
      document.getElementById(fallbackInputId)?.click();
    }
  }

  document.querySelectorAll('[data-open-camera]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.openCamera;
      startLiveCamera(target, target === 'skill' ? 'environment' : 'user');
    });
  });

  document.getElementById('btn-live-cam-close')?.addEventListener('click', stopLiveCamera);
  document.getElementById('btn-live-cam-cancel')?.addEventListener('click', stopLiveCamera);
  document.getElementById('btn-live-cam-flip')?.addEventListener('click', () => {
    startLiveCamera(liveCamTarget, liveCamFacing === 'user' ? 'environment' : 'user');
  });
  document.getElementById('btn-live-cam-snap')?.addEventListener('click', () => {
    const vid = document.getElementById('live-cam-video');
    if (!vid || !vid.videoWidth || !vid.videoHeight) return;
    const size = liveCamTarget === 'skill' ? 64 : 320;
    const quality = liveCamTarget === 'skill' ? 0.75 : 0.85;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const vw = vid.videoWidth;
    const vh = vid.videoHeight;
    const side = Math.min(vw, vh);
    const sx = (vw - side) / 2;
    const sy = (vh - side) / 2;
    canvas.getContext('2d').drawImage(vid, sx, sy, side, side, 0, 0, size, size);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);

    if (liveCamTarget === 'wiz') {
      wizPhotoDataUrl = dataUrl;
      showToast('Photo captured!');
    } else if (liveCamTarget === 'skill') {
      pendingSkillImage = dataUrl;
      renderSkillImgPreview(pendingSkillImage);
      showToast('Skill icon captured!');
    } else {
      pendingAvatarDataUrl = dataUrl;
      showToast('Photo captured — click Save to apply!');
    }
    haptic('medium');
    stopLiveCamera();
  });

  document.getElementById('btn-reset-avatar').addEventListener('click', () => {
    pendingAvatarDataUrl = null;
    showToast('Switched to Pixel Avatar — click Save to apply.');
  });
  document.getElementById('form-profile').addEventListener('submit', e => {
    e.preventDefault();
    state.profile.name = document.getElementById('prof-name').value.trim() || 'Player';
    state.profile.customClass = document.getElementById('prof-class').value.trim();
    state.profile.age = Number(document.getElementById('prof-age').value) || null;
    state.profile.heightCm = Number(document.getElementById('prof-height').value) || null;
    state.profile.weightKg = Number(document.getElementById('prof-weight').value) || null;
    state.profile.goal = document.getElementById('prof-goal').value.trim();
    state.profile.pixelateAvatar = document.getElementById('prof-pixelate').checked;
    if (pendingAvatarDataUrl !== undefined) state.profile.avatarDataUrl = pendingAvatarDataUrl;
    if (state.profile.weightKg) recordBodySnapshot(state);
    saveState(state);
    closeAllModals();
    refreshCurrentView();
    checkAchievementsAndNotify();
    showToast('Profile saved!');
  });

  // Config Controls
  document.getElementById('config-title-track').addEventListener('change', e => {
    state.settings.titleTrack = e.target.value;
    saveState(state);
    refreshCurrentView();
    showToast('Level title progression updated!');
  });

  ['primary', 'gold', 'radar'].forEach(key => {
    document.getElementById(`color-${key}`).addEventListener('input', e => {
      state.settings.customColors[key] = e.target.value;
      saveState(state);
      renderApp(state, activeTrackerTab);
    });
  });
  document.getElementById('btn-reset-colors').addEventListener('click', () => {
    state.settings.customColors = { primary: '', gold: '', radar: '' };
    saveState(state);
    refreshCurrentView();
  });

  document.getElementById('setting-sound').addEventListener('change', e => {
    state.settings.soundEnabled = e.target.checked;
    saveSoundPref(e.target.checked);
    setAudioMuted(!e.target.checked);
    saveState(state);
    refreshCurrentView();
  });

  document.getElementById('btn-save-reminder').addEventListener('click', async () => {
    const enabled = document.getElementById('setting-reminder').checked;
    const timeStr = document.getElementById('setting-reminder-time').value || '20:00';
    state.settings.reminderEnabled = enabled;
    state.settings.reminderTime = timeStr;
    saveState(state);
    const res = await configureDailyReminder(enabled, timeStr);
    showToast(res.message, res.ok ? 'normal' : 'danger');
  });

  document.getElementById('setting-auto-decay').addEventListener('change', e => {
    state.settings.autoDecayEnabled = e.target.checked;
    saveState(state);
    renderApp(state, activeTrackerTab);
  });
  document.getElementById('grace-days-grid').addEventListener('change', e => {
    const abId = e.target.dataset?.graceAbility;
    if (!abId) return;
    state.settings.graceDays[abId] = Math.max(1, Math.min(60, Number(e.target.value) || 7));
    saveState(state);
    renderApp(state, activeTrackerTab);
  });

  // Health Connect Controls
  document.getElementById('btn-hc-connect').addEventListener('click', async () => {
    try {
      const avail = await checkHealthConnectAvailability();
      if (!avail.available) {
        showToast(avail.reason || 'Health Connect is available in the Android APK.', 'danger');
        return;
      }
      await requestHealthConnectPermissions();
      const summary = await syncHealthConnect(state, 7);
      refreshCurrentView();
      checkAchievementsAndNotify();
      showToast(`Health Connect linked! Imported ${summary.workoutsImported} workout(s).`);
    } catch (err) {
      showToast(err.message || 'Could not connect to Health Connect.', 'danger');
    }
  });

  document.getElementById('btn-hc-sync').addEventListener('click', async () => {
    try {
      const summary = await syncHealthConnect(state, 7);
      refreshCurrentView();
      checkAchievementsAndNotify();
      if (summary.brokenPrs?.length) {
        celebrateBrokenPrs({
          broken: summary.brokenPrs,
          bonusXp: summary.brokenPrs.length * 30,
          bonusGold: summary.brokenPrs.length * 15,
        });
      }
      scheduleSmartDriveSync({ force: true });
      const parts = [];
      if (summary.weightUpdated) parts.push(`Weight → ${summary.newWeightKg}kg`);
      if (summary.bodyFatPct) parts.push(`BF ${summary.bodyFatPct}%`);
      if (summary.lastSleepHours) parts.push(`Sleep ${summary.lastSleepHours}h`);
      if (summary.todaySteps) parts.push(`${summary.todaySteps.toLocaleString()} steps`);
      if (summary.workoutsImported > 0) parts.push(`+${summary.workoutsImported} workout(s)`);
      showToast(parts.length ? `Health Connect: ${parts.join(' · ')}` : 'Health Connect synced — already up to date!');
    } catch (err) {
      showToast(err.message || 'Install Android APK for live Health Connect sync.', 'danger');
    }
  });

  document.getElementById('btn-hc-simulate').addEventListener('click', () => {
    const summary = applyHealthConnectData(
      state,
      {
        latestWeightKg: state.profile.weightKg || 72.4,
        latestBodyFatPct: 14.8,
        lastSleepHours: 7.5,
        todaySteps: 8450,
        stepsSource: 'Samsung Health',
        todayDistanceKm: 5.4,
        workouts: [
          {
            id: 'sim_run_' + todayKey(),
            title: 'Morning Run',
            category: 'running',
            sourceApp: 'Samsung Health',
            distanceKm: 5.2,
            durationMinutes: 31,
            startTime: new Date().toISOString(),
            endTime: new Date().toISOString(),
          },
        ],
      },
      { simulated: true }
    );
    refreshCurrentView();
    checkAchievementsAndNotify();
    showToast(
      summary.workoutsImported > 0
        ? `Test Sync: Samsung Health 8,450 steps · 5.2 km Run · BF ${summary.bodyFatPct}% · Sleep 7.5h!`
        : `Test Sync updated (today's test run & step bonus already logged).`
    );
  });

  document.getElementById('btn-hc-disconnect').addEventListener('click', () => {
    disconnectHealthConnect(state);
    refreshCurrentView();
    showToast('Disconnected Health Connect & cleared synced body metrics.');
  });

  // Backups
  document.getElementById('backup-email').addEventListener('change', e => {
    state.settings.backup.email = e.target.value.trim();
    saveState(state);
  });
  document.getElementById('backup-drive-client').addEventListener('change', e => {
    state.settings.backup.driveClientId = e.target.value.trim();
    saveState(state);
  });
  document.getElementById('setting-auto-drive-sync').addEventListener('change', e => {
    state.settings.backup.autoDriveSync = e.target.checked;
    saveState(state);
    populateConfigPage();
    showToast(e.target.checked ? '☁ Smart Drive Auto-Sync enabled' : 'Smart Drive Auto-Sync disabled');
  });
  document.getElementById('btn-backup-email').addEventListener('click', () => {
    const email = document.getElementById('backup-email').value.trim();
    state.settings.backup.email = email;
    state.settings.backup.lastBackupAt = new Date().toISOString();
    saveState(state);
    const filename = triggerEmailBackup(state, email);
    refreshCurrentView();
    checkAchievementsAndNotify();
    showToast(`Downloaded ${filename} & opened email draft!`);
  });
  document.getElementById('btn-drive-quick').addEventListener('click', () => {
    const filename = downloadJsonBackup(state);
    state.settings.backup.lastBackupAt = new Date().toISOString();
    saveState(state);
    refreshCurrentView();
    checkAchievementsAndNotify();
    window.open('https://drive.google.com/drive/my-drive', '_blank', 'noopener');
    showToast(`Downloaded ${filename} — drop it into Google Drive!`);
  });
  document.getElementById('btn-drive-upload').addEventListener('click', async () => {
    const clientId = document.getElementById('backup-drive-client').value.trim();
    state.settings.backup.driveClientId = clientId;
    saveState(state);
    try {
      await uploadBackupToDrive(state, clientId);
      state.settings.backup.lastBackupAt = new Date().toISOString();
      saveState(state);
      refreshCurrentView();
      checkAchievementsAndNotify();
      showToast('☁ Synced backup to Google Drive!');
    } catch (err) {
      showToast(err.message || 'Drive sync failed.', 'danger');
    }
  });
  document.getElementById('btn-drive-restore').addEventListener('click', async () => {
    const clientId = document.getElementById('backup-drive-client').value.trim();
    try {
      const restored = await restoreBackupFromDrive(clientId);
      restored.setupCompleted = true;
      state = normalizeState(restored);
      saveState(state);
      refreshCurrentView();
      showToast('☁ Restored save from Google Drive!');
    } catch (err) {
      showToast(err.message || 'Drive restore failed.', 'danger');
    }
  });
  document.getElementById('btn-export-json').addEventListener('click', () => {
    const filename = downloadJsonBackup(state);
    state.settings.backup.lastBackupAt = new Date().toISOString();
    saveState(state);
    refreshCurrentView();
    checkAchievementsAndNotify();
    showToast(`Exported ${filename}`);
  });
  document.getElementById('btn-copy-code').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(encodeBackupCode(state));
      showToast('📋 Backup code copied to clipboard!');
    } catch {
      showToast('Could not copy to clipboard.', 'danger');
    }
  });
  document.getElementById('btn-restore-code').addEventListener('click', () => {
    const code = document.getElementById('restore-code-input').value.trim();
    if (!code) return;
    try {
      const restored = decodeBackupCode(code);
      restored.setupCompleted = true;
      state = normalizeState(restored);
      saveState(state);
      document.getElementById('restore-code-input').value = '';
      refreshCurrentView();
      showToast('Restored character from backup code!');
    } catch {
      showToast('Invalid backup code.', 'danger');
    }
  });
  document.getElementById('input-import-json').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.profile || !parsed.abilities) throw new Error('Invalid');
        parsed.setupCompleted = true;
        state = normalizeState(parsed);
        saveState(state);
        refreshCurrentView();
        showToast('Save imported!');
      } catch {
        showToast('Invalid JSON file.', 'danger');
      }
    };
    reader.readAsText(file);
  });
  document.getElementById('btn-fresh-start').addEventListener('click', () => {
    openConfirmSheet({
      title: 'Reset Character & Re-run Setup?',
      message: 'This will reset all stats, skills, bosses, trophies, and tasks back to Level 1 / Rank 1 while keeping your visual preferences.',
      okLabel: 'Reset Everything',
      onConfirm: () => {
        state = createFreshState(state.settings);
        saveState(state);
        switchPage('status');
        openSetupWizard(false);
      },
    });
  });
}

// =========================================================================
// STARTUP + SERVICE WORKER
// =========================================================================
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

hydrateStaticIcons();
bindEvents();
const decayEvents = runAutoDecayCheck(state);
const expiredBosses = checkExpiredBosses(state);
refreshCurrentView();
syncAndroidWidget(state);

// --- ANDROID HARDWARE BACK BUTTON (GO TO STATUS FIRST, DOUBLE-TAP TO EXIT) ---
const capApp = window.Capacitor?.Plugins?.App;
if (capApp?.addListener) {
  let lastBackPress = 0;
  capApp.addListener('backButton', () => {
    const drawerOpen = document.getElementById('mobile-drawer')?.classList.contains('open');
    if (drawerOpen) { closeMobileDrawer(); return; }

    const openModals = [...document.querySelectorAll('.modal-backdrop.open')];
    if (openModals.length > 0) {
      if (state.setupCompleted) closeAllModals();
      return;
    }

    if (activePage !== 'status') {
      switchPage('status');
      return;
    }

    const now = Date.now();
    if (now - lastBackPress < 2200) {
      capApp.exitApp();
    } else {
      lastBackPress = now;
      showToast('Press Back again to exit');
    }
  });
}

// --- ANDROID HOME SCREEN WIDGET & SHORTCUT DEEP-LINKS ---
function checkWidgetLaunchAction() {
  const wb = window.Capacitor?.Plugins?.WidgetBridge;
  if (!wb?.consumeLaunchAction) return;
  wb.consumeLaunchAction()
    .then(res => {
      if (!state.setupCompleted) return;
      if (res?.action === 'new-task') {
        populateTaskModal();
        openModal('modal-task');
      } else if (res?.action === 'focus') {
        populateTimerModal();
        openModal('modal-timer');
      }
    })
    .catch(() => {});
}
checkWidgetLaunchAction();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkWidgetLaunchAction();
});

if (!state.setupCompleted) {
  openSetupWizard(false);
} else {
  if (decayEvents.length > 0) {
    const summary = decayEvents.map(d => `${d.ability} (−${d.loss} XP)`).join(', ');
    showToast(`▼ Auto-Decay triggered: ${summary}`, 'danger');
  }
  if (expiredBosses.length > 0) {
    expiredBosses.forEach(f => showToast(`💀 Boss Missed Deadline: ${f.boss.title} (−${f.penaltyXp} XP)`, 'danger'));
  }

  // Auto-show Weekly Review once per new week if there was activity last week
  const curWeek = getWeekStartKey();
  if (state.stats && state.stats.lastReviewWeek !== curWeek) {
    const prevRep = buildWeeklyReport(state, true);
    state.stats.lastReviewWeek = curWeek;
    saveState(state);
    if (prevRep.tasksDone > 0) {
      setTimeout(() => openReviewModal(true), 700);
    }
  }

  // Check if Google Drive has a newer cloud backup (silent, non-intrusive)
  checkCloudSyncOnLaunch();

  // Auto-sync Health Connect on launch & app resume
  if (isNativeAndroid() && state.healthConnect?.connected) {
    const runSilentHcSync = () => {
      syncHealthConnect(state, 7)
        .then(s => {
          if (s.weightUpdated || s.workoutsImported > 0 || s.stepBonusAwarded || s.brokenPrs?.length) {
            refreshCurrentView();
            checkAchievementsAndNotify();
            if (s.brokenPrs?.length) {
              celebrateBrokenPrs({
                broken: s.brokenPrs,
                bonusXp: s.brokenPrs.length * 30,
                bonusGold: s.brokenPrs.length * 15,
              });
            }
            scheduleSmartDriveSync({ force: true });
            const parts = [];
            if (s.weightUpdated) parts.push(`Weight → ${s.newWeightKg}kg`);
            if (s.workoutsImported > 0) parts.push(`+${s.workoutsImported} workout(s)`);
            if (s.stepBonusAwarded) parts.push('8K+ Steps Bonus!');
            if (parts.length) showToast(`Health Connect synced: ${parts.join(' · ')}`);
          }
        })
        .catch(() => {});
    };
    runSilentHcSync();

    let lastResumeSync = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastResumeSync > 30000) {
        lastResumeSync = Date.now();
        runSilentHcSync();
      }
    });
  }
}
