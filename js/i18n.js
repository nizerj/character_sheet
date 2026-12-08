// Bilingual i18n module — English (en) & Português (pt)

const LANG_PREF_KEY = 'life_sheet_lang_pref';

let currentLang = 'en';

export function getSavedLanguagePref() {
  try {
    const v = localStorage.getItem(LANG_PREF_KEY);
    if (v === 'en' || v === 'pt') return v;
  } catch {}
  return null;
}

export function saveLanguagePref(lang) {
  const clean = lang === 'pt' ? 'pt' : 'en';
  currentLang = clean;
  try {
    localStorage.setItem(LANG_PREF_KEY, clean);
  } catch {}
  return clean;
}

export function setLanguage(lang) {
  currentLang = lang === 'pt' ? 'pt' : 'en';
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('lang', currentLang === 'pt' ? 'pt-BR' : 'en');
  }
  return currentLang;
}

export function getLanguage() {
  return currentLang;
}

const ABILITY_I18N = {
  academics:    { en: { label: 'Academics', short: 'ACA' },    pt: { label: 'Acadêmico', short: 'ACA' } },
  culture:      { en: { label: 'Culture', short: 'CUL' },      pt: { label: 'Cultura', short: 'CUL' } },
  fitness:      { en: { label: 'Fitness', short: 'FIT' },      pt: { label: 'Físico', short: 'FIS' } },
  charisma:     { en: { label: 'Charisma', short: 'CHA' },     pt: { label: 'Carisma', short: 'CAR' } },
  productivity: { en: { label: 'Productivity', short: 'PRD' }, pt: { label: 'Produtividade', short: 'PRD' } },
};

const DIFF_I18N = {
  trivial: { en: 'Trivial', pt: 'Trivial' },
  easy:    { en: 'Easy',    pt: 'Fácil' },
  medium:  { en: 'Medium',  pt: 'Médio' },
  hard:    { en: 'Hard',    pt: 'Difícil' },
  heroic:  { en: 'Heroic',  pt: 'Heroico' },
};

const DAY_NAMES = {
  en: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
  pt: ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'],
};

const SURFACE_I18N = {
  glass: { en: 'Frosted Glass', pt: 'Vidro Fosco' },
  flat:  { en: 'Minimal Matte', pt: 'Fosco Minimalista' },
  sharp: { en: 'Tactical Sharp', pt: 'Afiado Tático' },
};

const ACCENT_I18N = {
  default: { en: 'Theme Default', pt: 'Padrão do Tema' },
  cobalt:  { en: 'Cobalt',  pt: 'Cobalto' },
  emerald: { en: 'Emerald', pt: 'Esmeralda' },
  coral:   { en: 'Coral',   pt: 'Coral' },
  cyan:    { en: 'Cyan',    pt: 'Ciano' },
  violet:  { en: 'Violet',  pt: 'Violeta' },
};

const DICT = {
  en: {
    // Nav & topbar
    'nav.status': 'STATUS',
    'nav.bosses': 'BOSSES',
    'nav.shop': 'SHOP',
    'nav.trophies': 'TROPHIES',
    'nav.stats': 'STATS',
    'nav.config': 'CONFIG',
    'bnav.status': 'Status',
    'bnav.bosses': 'Bosses',
    'bnav.stats': 'Stats',
    'bnav.more': 'More',
    'more.title': 'More Destinations',
    'more.shop': 'Reward Shop',
    'more.trophies': 'Trophies',
    'more.config': 'Settings',
    'more.guide': 'Guide',
    'btn.newTask': '+ Task',
    'btn.focus': 'Focus',
    'btn.setback': 'Setback',
    'btn.rest': 'Rest',
    'btn.card': 'Card',
    'btn.camera': 'Camera',
    'btn.edit': 'Edit',
    'btn.addSkill': '+ Skill',
    'btn.reroll': 'Reroll',
    'btn.rerolled': 'Rerolled',
    'btn.smart': 'Smart',
    'btn.manual': 'Manual',
    'btn.plan': 'Plan',
    'btn.routine': '+ Routine',
    'btn.add': '+ Add',
    'btn.log': 'Log',
    'btn.claim': 'Claim',
    'btn.redeem': 'Redeem',
    'btn.cancel': 'Cancel',
    'btn.close': 'Close',
    'btn.save': 'Save',
    'btn.undo': 'Undo',
    'btn.open': 'Open',
    'btn.summonBoss': '+ Summon Boss',
    'btn.newReward': '+ New Reward',
    'btn.weeklyReport': 'Weekly Report',
    'btn.suggestFocus': 'Suggest Focus',
    'btn.resetColors': 'Reset Colors',
    'btn.saveReminder': 'Save Reminder',
    'btn.freshStart': 'Reset & Re-run Setup',
    'btn.hcConnect': 'Connect Health Connect',
    'btn.hcSync': 'Sync Now',
    'btn.hcSim': 'Test Sync',
    'btn.hcDisconnect': 'Disconnect',
    'btn.emailBackup': 'Email Backup',
    'btn.driveQuick': 'Download & Open Drive',
    'btn.driveUpload': 'Sign in & Sync',
    'btn.driveRestore': 'Sign in & Restore',
    'btn.exportJson': 'Export JSON',
    'btn.importJson': 'Import JSON',
    'btn.copyCode': 'Copy Code',
    'btn.restore': 'Restore',
    'btn.addAllSuggested': '+ Add All Suggested',
    'btn.moons': 'Moons',
    'btn.stars': 'Stars',

    // Focus switcher & tracker tabs
    'focus.today': 'Today',
    'focus.character': 'Character',
    'focus.full': 'Full View',
    'tab.today': 'Today',
    'tab.week': 'Week',
    'tab.recurring': 'Recurring',
    'tab.log': 'Log',

    // Card titles & subtitles
    'card.profile': 'Profile',
    'card.statusDecay': 'Status & Decay',
    'card.socialStats': 'Social Stats',
    'card.tapAxis': 'TAP AXIS TO INSPECT',
    'card.skills': 'Skills',
    'card.bounties': 'Daily Bounties',
    'card.tasks': 'Tasks & Schedule',
    'card.bosses': 'Boss Fights · Deadlines & Major Goals',
    'card.bossesNote': 'Turn major exams, projects, or deadlines into Bosses with HP bars. Completing linked tasks or checking off prep steps deals damage — beat the Boss before the deadline for massive XP!',
    'card.shop': 'Reward Shop · Spend Earned Gold',
    'card.shopNote': 'Every completed task, Focus session, Daily Bounty, and Boss Fight drops Gold (G). Spend it here on guilt-free real-life rewards or extra Safe Room Recovery Passes.',
    'card.redemptions': 'Recent Redemptions',
    'card.trophies': 'Achievements & Pixel Badges',
    'card.heatmap': '16-Week Activity Heatmap',
    'card.bodyChart': 'Weight & Body Fat Trend',
    'card.prs': 'Personal Records (PRs)',
    'card.prBonus': '+30 XP ON NEW PR',
    'card.xpChart': 'XP Gained · Last 14 Days',
    'card.weekPreview': 'Current Week Preview',
    'card.smartInsights': 'Smart Insights & Readiness',
    'card.visualTheme': 'Visual Theme & Colors',
    'card.decayReset': 'Decay & Reset',
    'card.hc': 'Health Connect (Samsung Health, Scale & Hevy)',
    'card.backup': 'Backup & Multi-Device Sync (Optional)',

    // Vitals & Profile
    'vital.age': 'Age',
    'vital.height': 'Height',
    'vital.weight': 'Weight',
    'profile.mainGoal': 'Main Goal',
    'profile.defaultGoal': 'Set your main goal in Edit Profile.',
    'profile.newPlayer': 'New Player',
    'profile.changePhoto': 'Change\nPhoto',
    'profile.avgRank': 'AVG RANK {val} / 5',
    'profile.bmiMax': 'MAX FITNESS: RANK {rank}',
    'profile.bmiEmpty': 'Add height & weight to unlock scientific Fitness Rank 5 calibration.',

    // Status pills & Briefing
    'status.safeRoom': 'SAFE ROOM ACTIVE ({days}d left)',
    'status.decayPaused': 'DECAY PAUSED',
    'status.streak': '{n}-DAY STREAK',
    'status.best': 'BEST: {n}d',
    'status.comboDone': 'BALANCED DAY COMBO',
    'status.comboProg': 'COMBO PROGRESS',
    'status.wellRested': 'WELL-RESTED ({h}h)',
    'status.fatigued': 'FATIGUED ({h}h sleep)',
    'status.restUp': 'REST UP',
    'status.fitCap': 'FITNESS CAP (RANK {rank})',
    'status.decayRisk': '{ab} DECAY RISK',
    'status.daysLeft': '{d}d left',
    'status.allStable': 'ALL STATS STABLE',
    'status.ready': 'READY',
    'briefing.readiness': 'READINESS {score}% · {label}',
    'briefing.alertOne': '1 alert',
    'briefing.alertMany': '{n} alerts',
    'briefing.activateSafeRoom': 'Activate Safe Room',
    'readiness.peak': 'PEAK FORM',
    'readiness.good': 'STEADY',
    'readiness.caution': 'FATIGUED',
    'readiness.recovery': 'RECOVERY NEEDED',
    'readiness.safe': 'SAFE ROOM',

    // Radar & Filter
    'radar.filterBtn': 'Filter Tasks & Skills',
    'radar.clearFilter': 'Clear Filter',
    'radar.filtering': 'Filtering:',
    'radar.maxRank': 'MAX RANK',
    'radar.xpToNext': '{xp} XP to Rank {rank}',
    'radar.trainedToday': 'Last trained today',
    'radar.trainedAgo': 'Last trained {d}d ago',

    // Quick Log & Popover & FAB
    'ql.placeholder': 'Quick log: "ran 5k cardio", "studied calc 90m hard"...',
    'ql.enterToLog': 'Enter to log',
    'swipe.complete': 'Complete',
    'swipe.edit': 'Edit',
    'pop.pin': 'Pin Top Priority',
    'pop.unpin': 'Unpin Priority',
    'pop.editTask': 'Edit Task',
    'pop.moveUp': 'Move Up',
    'pop.moveDown': 'Move Down',
    'pop.deleteTask': 'Delete Task',
    'pop.editSkill': 'Edit Skill & Keywords',
    'pop.removeSkill': 'Remove Skill',
    'fab.newTask': 'New Task',
    'fab.quickLog': 'Quick Log',
    'fab.focus': 'Focus Timer',
    'fab.setback': 'Setback',

    // Config labels
    'cfg.language': 'Language / Idioma',
    'cfg.selectTheme': 'Select Theme (Dark & Light)',
    'cfg.surfaceStyle': 'Surface Style',
    'cfg.titleTrack': 'Level Title Progression',
    'cfg.accentRemix': 'Accent Remix & Live Color Pickers',
    'cfg.densityMotion': 'Interface Density & Motion',
    'cfg.spacing': 'Layout spacing',
    'cfg.comfortable': 'Comfortable',
    'cfg.compact': 'Compact',
    'cfg.reducedMotion': 'Reduce motion & UI animations',
    'cfg.audioReminders': 'Audio & Daily Reminders',
    'cfg.enableSound': 'Enable RPG UI sound effects & fanfares',
    'cfg.dailyReminder': 'Daily check-in reminder at',
    'cfg.autoDecay': 'Automatically deduct XP when an ability is neglected past its grace period',
    'cfg.gracePeriod': 'Inactivity Grace Period (Days per Ability)',
    'cfg.freshPrompt': 'Want to start over from Level 1 / Rank 1?',
    'cfg.dark': 'Dark',
    'cfg.light': 'Light',
    'cfg.emailBackup': 'Email Backup',
    'cfg.driveBackup': 'Google Drive Backup',
    'cfg.localBackup': 'Local File & Quick Transfer Code',
    'cfg.autoDriveSync': 'Smart Auto-Sync (auto-upload after Health Connect sync or 3+ tasks & alert if cloud is newer)',

    // Stats & PRs & Trophies
    'stats.streak': 'Current Streak',
    'stats.focusTime': 'Focus Time',
    'stats.bossesSlain': 'Bosses Slain',
    'stats.trophies': 'Trophies',
    'pr.steps': 'Best Steps Day',
    'pr.run': 'Longest Run',
    'pr.pace': 'Fastest Pace',
    'pr.workout': 'Longest Workout',
    'pr.focus': 'Longest Focus',
    'pr.dayXp': 'Best Single Day',
    'pr.weekXp': 'Best Week',
    'ach.unlocked': '{n} / {total} UNLOCKED',
    'ach.titlesBar': 'Unlocked Equippable Titles (Click to Equip)',
    'ach.autoTitle': 'Auto Level Title',

    // Empty states & Logs
    'empty.skills': 'No skills tracked yet. Click <strong>+ Skill</strong> to add Python, classes, books, or workouts.',
    'empty.skillsFiltered': 'No skills linked to this ability yet. Click <strong>+ Skill</strong> or clear the filter.',
    'empty.tasksToday': 'No tasks scheduled for today. Click <strong>+ Add</strong> to add daily, weekly, or recurring tasks!',
    'empty.tasksWeek': 'Nothing scheduled for this week yet.',
    'empty.tasksRecurring': 'No recurring tasks yet. Try adding a Weekday, Spaced, or Weekly Goalpost habit!',
    'empty.logs': 'No history yet. Complete a task or log a setback to start your chronicle.',
    'empty.bosses': 'No active Boss Fights. Click <strong>+ Summon Boss</strong> to turn an exam, big project, or deadline into a Boss with an HP bar!',
    'empty.redemptions': 'No rewards redeemed yet. Earn Gold by completing tasks & Bosses!',
    'log.completed': 'Completed',
    'log.penalty': 'Penalty',
    'log.autoDecay': 'Auto Decay',
    'rel.today': 'Today',
    'rel.yesterday': 'Yesterday',
    'rel.daysAgo': '{d}d ago',

    // Modal Titles
    'modal.autoPlan': 'Weakest-Stat Weekly Auto-Planner',
    'modal.editLog': 'Edit Completed Log Entry',
    'modal.confirm': 'Confirm Action',
    'modal.soundOn': 'Sound effects ON',
    'modal.soundOff': 'Sound effects muted',
    'toast.langSwitched': 'Language set to English',
  },

  pt: {
    // Nav & topbar
    'nav.status': 'STATUS',
    'nav.bosses': 'CHEFES',
    'nav.shop': 'LOJA',
    'nav.trophies': 'TROFÉUS',
    'nav.stats': 'STATS',
    'nav.config': 'CONFIG',
    'bnav.status': 'Status',
    'bnav.bosses': 'Chefes',
    'bnav.stats': 'Stats',
    'bnav.more': 'Mais',
    'more.title': 'Mais Seções',
    'more.shop': 'Loja de Prêmios',
    'more.trophies': 'Troféus',
    'more.config': 'Configurações',
    'more.guide': 'Guia',
    'btn.newTask': '+ Tarefa',
    'btn.focus': 'Foco',
    'btn.setback': 'Revés',
    'btn.rest': 'Descanso',
    'btn.card': 'Cartão',
    'btn.camera': 'Câmera',
    'btn.edit': 'Editar',
    'btn.addSkill': '+ Skill',
    'btn.reroll': 'Trocar',
    'btn.rerolled': 'Trocado',
    'btn.smart': 'Inteligente',
    'btn.manual': 'Manual',
    'btn.plan': 'Plano',
    'btn.routine': '+ Rotina',
    'btn.add': '+ Nova',
    'btn.log': 'Lançar',
    'btn.claim': 'Resgatar',
    'btn.redeem': 'Resgatar',
    'btn.cancel': 'Cancelar',
    'btn.close': 'Fechar',
    'btn.save': 'Salvar',
    'btn.undo': 'Desfazer',
    'btn.open': 'Abrir',
    'btn.summonBoss': '+ Invocar Chefe',
    'btn.newReward': '+ Novo Prêmio',
    'btn.weeklyReport': 'Relatório Semanal',
    'btn.suggestFocus': 'Sugerir Foco',
    'btn.resetColors': 'Resetar Cores',
    'btn.saveReminder': 'Salvar Lembrete',
    'btn.freshStart': 'Resetar e Refazer Setup',
    'btn.hcConnect': 'Conectar Health Connect',
    'btn.hcSync': 'Sincronizar',
    'btn.hcSim': 'Testar Sync',
    'btn.hcDisconnect': 'Desconectar',
    'btn.emailBackup': 'Backup por Email',
    'btn.driveQuick': 'Baixar e Abrir Drive',
    'btn.driveUpload': 'Entrar e Salvar',
    'btn.driveRestore': 'Entrar e Restaurar',
    'btn.exportJson': 'Exportar JSON',
    'btn.importJson': 'Importar JSON',
    'btn.copyCode': 'Copiar Código',
    'btn.restore': 'Restaurar',
    'btn.addAllSuggested': '+ Adicionar Todas',
    'btn.moons': 'Luas',
    'btn.stars': 'Estrelas',

    // Focus switcher & tracker tabs
    'focus.today': 'Hoje',
    'focus.character': 'Personagem',
    'focus.full': 'Completo',
    'tab.today': 'Hoje',
    'tab.week': 'Semana',
    'tab.recurring': 'Recorrentes',
    'tab.log': 'Histórico',

    // Card titles & subtitles
    'card.profile': 'Perfil',
    'card.statusDecay': 'Status e Declínio',
    'card.socialStats': 'Atributos',
    'card.tapAxis': 'TOQUE NO EIXO PARA VER',
    'card.skills': 'Habilidades',
    'card.bounties': 'Missões Diárias',
    'card.tasks': 'Tarefas e Agenda',
    'card.bosses': 'Chefes · Prazos e Grandes Metas',
    'card.bossesNote': 'Transforme provas, projetos ou prazos em Chefes com barra de HP. Concluir tarefas ligadas ou etapas de preparo causa dano — vença antes do prazo para ganhar muito XP!',
    'card.shop': 'Loja de Prêmios · Gaste seu Ouro',
    'card.shopNote': 'Cada tarefa concluída, sessão de Foco, Missão Diária ou Chefe derrotado gera Ouro (G). Troque aqui por recompensas reais sem culpa ou passes extras de Safe Room.',
    'card.redemptions': 'Resgates Recentes',
    'card.trophies': 'Conquistas e Insígnias',
    'card.heatmap': 'Mapa de Atividade · 16 Semanas',
    'card.bodyChart': 'Evolução de Peso e Gordura',
    'card.prs': 'Recordes Pessoais (PRs)',
    'card.prBonus': '+30 XP POR NOVO PR',
    'card.xpChart': 'XP Ganho · Últimos 14 Dias',
    'card.weekPreview': 'Resumo da Semana Atual',
    'card.smartInsights': 'Insights e Prontidão',
    'card.visualTheme': 'Tema Visual e Idioma',
    'card.decayReset': 'Declínio e Reset',
    'card.hc': 'Health Connect (Samsung Health, Balança e Hevy)',
    'card.backup': 'Backup e Sincronização (Opcional)',

    // Vitals & Profile
    'vital.age': 'Idade',
    'vital.height': 'Altura',
    'vital.weight': 'Peso',
    'profile.mainGoal': 'Objetivo Principal',
    'profile.defaultGoal': 'Defina seu objetivo principal em Editar Perfil.',
    'profile.newPlayer': 'Novo Jogador',
    'profile.changePhoto': 'Trocar\nFoto',
    'profile.avgRank': 'RANK MÉDIO {val} / 5',
    'profile.bmiMax': 'MÁX. FÍSICO: RANK {rank}',
    'profile.bmiEmpty': 'Adicione altura e peso para calibrar o limite científico de Rank 5 em Físico.',

    // Status pills & Briefing
    'status.safeRoom': 'SAFE ROOM ATIVO ({days}d rest.)',
    'status.decayPaused': 'DECLÍNIO PAUSADO',
    'status.streak': 'SEQUÊNCIA DE {n} DIAS',
    'status.best': 'RECORDE: {n}d',
    'status.comboDone': 'COMBO DIA EQUILIBRADO',
    'status.comboProg': 'PROGRESSO DO COMBO',
    'status.wellRested': 'BEM DESCANSADO ({h}h)',
    'status.fatigued': 'FADIGADO ({h}h sono)',
    'status.restUp': 'DESCANSE',
    'status.fitCap': 'LIMITE FÍSICO (RANK {rank})',
    'status.decayRisk': 'RISCO DE DECLÍNIO ({ab})',
    'status.daysLeft': '{d}d rest.',
    'status.allStable': 'ATRIBUTOS ESTÁVEIS',
    'status.ready': 'PRONTO',
    'briefing.readiness': 'PRONTIDÃO {score}% · {label}',
    'briefing.alertOne': '1 alerta',
    'briefing.alertMany': '{n} alertas',
    'briefing.activateSafeRoom': 'Ativar Safe Room',
    'readiness.peak': 'FORMA MÁXIMA',
    'readiness.good': 'ESTÁVEL',
    'readiness.caution': 'FADIGADO',
    'readiness.recovery': 'PRECISA DESCANSAR',
    'readiness.safe': 'SAFE ROOM',

    // Radar & Filter
    'radar.filterBtn': 'Filtrar Tarefas e Skills',
    'radar.clearFilter': 'Limpar Filtro',
    'radar.filtering': 'Filtrando:',
    'radar.maxRank': 'RANK MÁXIMO',
    'radar.xpToNext': '{xp} XP para Rank {rank}',
    'radar.trainedToday': 'Treinado hoje',
    'radar.trainedAgo': 'Último treino há {d}d',

    // Quick Log & Popover & FAB
    'ql.placeholder': 'Registro rápido: "corri 5k cardio", "estudei cálculo 90m difícil"...',
    'ql.enterToLog': 'Enter para lançar',
    'swipe.complete': 'Concluir',
    'swipe.edit': 'Editar',
    'pop.pin': 'Fixar Prioridade',
    'pop.unpin': 'Desafixar Prioridade',
    'pop.editTask': 'Editar Tarefa',
    'pop.moveUp': 'Subir',
    'pop.moveDown': 'Descer',
    'pop.deleteTask': 'Excluir Tarefa',
    'pop.editSkill': 'Editar Skill e Palavras-Chave',
    'pop.removeSkill': 'Remover Skill',
    'fab.newTask': 'Nova Tarefa',
    'fab.quickLog': 'Registro Rápido',
    'fab.focus': 'Timer de Foco',
    'fab.setback': 'Registrar Revés',

    // Config labels
    'cfg.language': 'Idioma / Language',
    'cfg.selectTheme': 'Escolher Tema (Escuro e Claro)',
    'cfg.surfaceStyle': 'Estilo de Superfície',
    'cfg.titleTrack': 'Progressão de Títulos',
    'cfg.accentRemix': 'Cores de Destaque e Seletor ao Vivo',
    'cfg.densityMotion': 'Densidade da Interface e Animações',
    'cfg.spacing': 'Espaçamento do layout',
    'cfg.comfortable': 'Confortável',
    'cfg.compact': 'Compacto',
    'cfg.reducedMotion': 'Reduzir animações e movimentos',
    'cfg.audioReminders': 'Áudio e Lembretes Diários',
    'cfg.enableSound': 'Ativar efeitos sonoros e fanfarras RPG',
    'cfg.dailyReminder': 'Lembrete diário às',
    'cfg.autoDecay': 'Deduzir XP automaticamente quando um atributo passar do período de carência',
    'cfg.gracePeriod': 'Período de Carência (Dias por Atributo)',
    'cfg.freshPrompt': 'Quer recomeçar do Nível 1 / Rank 1?',
    'cfg.dark': 'Escuro',
    'cfg.light': 'Claro',
    'cfg.emailBackup': 'Backup por Email',
    'cfg.driveBackup': 'Backup no Google Drive',
    'cfg.localBackup': 'Arquivo Local e Código Rápido',
    'cfg.autoDriveSync': 'Auto-Sync Inteligente (salva após Health Connect ou 3+ tarefas e avisa se a nuvem for mais recente)',

    // Stats & PRs & Trophies
    'stats.streak': 'Sequência Atual',
    'stats.focusTime': 'Tempo em Foco',
    'stats.bossesSlain': 'Chefes Vencidos',
    'stats.trophies': 'Troféus',
    'pr.steps': 'Recorde de Passos',
    'pr.run': 'Maior Corrida',
    'pr.pace': 'Melhor Pace',
    'pr.workout': 'Treino Mais Longo',
    'pr.focus': 'Maior Foco',
    'pr.dayXp': 'Melhor Dia de XP',
    'pr.weekXp': 'Melhor Semana',
    'ach.unlocked': '{n} / {total} DESBLOQUEADAS',
    'ach.titlesBar': 'Títulos Desbloqueados (Toque para Equipar)',
    'ach.autoTitle': 'Título Automático do Nível',

    // Empty states & Logs
    'empty.skills': 'Nenhuma habilidade ainda. Clique em <strong>+ Skill</strong> para adicionar treinos, estudos ou projetos.',
    'empty.skillsFiltered': 'Nenhuma habilidade ligada a este atributo ainda. Clique em <strong>+ Skill</strong> ou limpe o filtro.',
    'empty.tasksToday': 'Nenhuma tarefa para hoje. Clique em <strong>+ Nova</strong> para adicionar hábitos ou metas!',
    'empty.tasksWeek': 'Nada agendado para esta semana ainda.',
    'empty.tasksRecurring': 'Nenhuma tarefa recorrente ainda. Experimente criar uma meta semanal ou intervalo espaçado!',
    'empty.logs': 'Sem histórico ainda. Conclua uma tarefa ou registre uma atividade para começar.',
    'empty.bosses': 'Nenhum Chefe ativo. Clique em <strong>+ Invocar Chefe</strong> para transformar uma prova ou projeto em um Chefe com HP!',
    'empty.redemptions': 'Nenhum prêmio resgatado ainda. Ganhe Ouro concluindo tarefas e vencendo Chefes!',
    'log.completed': 'Concluído',
    'log.penalty': 'Revés',
    'log.autoDecay': 'Declínio Auto',
    'rel.today': 'Hoje',
    'rel.yesterday': 'Ontem',
    'rel.daysAgo': 'há {d}d',

    // Modal Titles
    'modal.autoPlan': 'Planejador Semanal Inteligente',
    'modal.editLog': 'Editar Registro Concluído',
    'modal.confirm': 'Confirmar Ação',
    'modal.soundOn': 'Efeitos sonoros ATIVADOS',
    'modal.soundOff': 'Efeitos sonoros no mudo',
    'toast.langSwitched': 'Idioma alterado para Português',
  },
};

export function t(key, vars = {}) {
  const dict = DICT[currentLang] || DICT.en;
  let str = dict[key] ?? DICT.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

export function getAbilityLabel(id) {
  return ABILITY_I18N[id]?.[currentLang]?.label || ABILITY_I18N[id]?.en?.label || id;
}

export function getAbilityShort(id) {
  return ABILITY_I18N[id]?.[currentLang]?.short || ABILITY_I18N[id]?.en?.short || id;
}

export function getDifficultyLabel(id) {
  return DIFF_I18N[id]?.[currentLang] || DIFF_I18N[id]?.en || id;
}

export function getDayShortName(dayIndex) {
  return (DAY_NAMES[currentLang] || DAY_NAMES.en)[dayIndex] || '';
}

export function getSurfaceLabel(id) {
  return SURFACE_I18N[id]?.[currentLang] || SURFACE_I18N[id]?.en || id;
}

export function getAccentLabel(id) {
  return ACCENT_I18N[id]?.[currentLang] || ACCENT_I18N[id]?.en || id;
}

export function applyStaticTranslations() {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('lang', currentLang === 'pt' ? 'pt-BR' : 'en');
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    if (!key) return;
    el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.dataset.i18nPlaceholder;
    if (!key) return;
    el.placeholder = t(key);
  });
}
