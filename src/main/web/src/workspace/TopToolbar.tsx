import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronDown, Play } from 'lucide-react';
import { bridge } from '../bridge/EyeCodeBridge';
import type { RecentProject, RunState } from './protocol';
import ToolbarCoffee from './assets/tb-coffee.svg';
import ToolbarGitBranch from './assets/tb-git-branch.svg';
import ToolbarFolderOpen from './assets/tb-folder-open.svg';
import ToolbarRun from './assets/tb-run.svg';
import ToolbarDebug from './assets/tb-debug.svg';
import ToolbarStop from './assets/tb-stop.svg';
import ToolbarOptions from './assets/tb-options.svg';
import ToolbarSearch from './assets/tb-search.svg';
import ToolbarSettings from './assets/tb-settings.svg';
import ToolbarAccount from './assets/tb-account.svg';
import ToolbarMinimize from './assets/tb-minimize.svg';
import ToolbarMaximize from './assets/tb-maximize.svg';
import ToolbarClose from './assets/tb-close.svg';
import ToolbarMenu from './assets/tb-menu.svg';

type Props = {
  learnMode?: boolean;
  projectName?: string;
  projectPath?: string;
  branch?: string;
  recentProjects: RecentProject[];
  runState: RunState;
  runAvailable: boolean;
  lessonMainClass?: string;
  learnBack?: { label: string; disabled: boolean; onBack(): void };
  onOpenLearnDocumentation?(): void;
  challenge?: {
    className: string;
    operation: string | null;
    backLabel?: string;
    canRun: boolean;
    saved: boolean;
    onRun(): void;
    onStop(): void;
    onRestore(): void;
    onBack(): void;
  };
  onNewProject(): void;
  onOpenProject(): void;
  onNewFile(): void;
  onOpenRecentProject(path: string): void;
  onRemoveRecentProject(path: string): void;
  onWelcome?(): void;
  welcomeDisabled?: boolean;
  onRun(): void;
  onRerun(): void;
  onStop(): void;
  onSelectConfiguration(id: string): void;
  onOpenSearch(): void;
  onOpenSettings(): void;
  onWindowAction(action: 'windowMinimize' | 'windowToggleMaximize' | 'windowClose'): void;
};

export function TopToolbar({ learnMode = false, projectName, projectPath, branch, recentProjects, runState, runAvailable, lessonMainClass, learnBack, onOpenLearnDocumentation, challenge, onNewProject, onOpenProject, onNewFile, onOpenRecentProject, onRemoveRecentProject, onWelcome, welcomeDisabled, onRun, onRerun, onStop, onSelectConfiguration, onOpenSearch, onOpenSettings, onWindowAction }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const challengeMenu = useRef<HTMLDetailsElement>(null);
  const dragPointer = useRef<number | null>(null);
  useEffect(() => {
    const electron = window.electronAPI;
    if (!electron) return;
    void electron.isMaximized().then(setMaximized);
    return electron.onMaximizeChange(setMaximized);
  }, []);
  const otherRecentProjects = recentProjects.filter(project => project.path !== projectPath);
  const runClassName = challenge?.className ?? lessonMainClass;
  const challengeBackLabel = challenge?.backLabel ?? 'Voltar aos desafios';
  const challengeExitDisabled = challenge?.operation === 'saving' || challenge?.operation === 'restoring' || challenge?.operation === 'leaving';
  const startDrag = (event: React.PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button,a,input,select,textarea,summary,[role="button"],[role="tab"]')) return;
    dragPointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    bridge.emit('native', 'windowDragStart', { screenX: event.screenX, screenY: event.screenY });
  };
  const moveDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (dragPointer.current === event.pointerId) bridge.emit('native', 'windowDragMove', { screenX: event.screenX, screenY: event.screenY });
  };
  const endDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (dragPointer.current !== event.pointerId) return;
    dragPointer.current = null;
    bridge.emit('native', 'windowDragEnd', {});
  };
  return <header className="app-toolbar" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
    <div className="toolbar-brand">
      <div className="toolbar-menu">
        <button type="button" className="toolbar-icon" aria-label="Menu principal" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>
          <img src={ToolbarMenu} alt="" width={16} height={16} aria-hidden />
        </button>
        {menuOpen && <div className="toolbar-menu-popover">
          <button type="button" onClick={() => { setMenuOpen(false); onNewProject(); }}>Novo Projeto</button>
          <button type="button" onClick={() => { setMenuOpen(false); onOpenProject(); }}>Abrir Projeto</button>
          <button type="button" onClick={() => { setMenuOpen(false); onNewFile(); }}>Novo Arquivo Java</button>
          {challenge && <button type="button" disabled={challengeExitDisabled} onClick={() => { setMenuOpen(false); challenge.onBack(); }}>{challengeBackLabel}</button>}
          {onWelcome && <button type="button" disabled={welcomeDisabled} onClick={() => { setMenuOpen(false); onWelcome(); }}>Voltar à tela inicial</button>}
        </div>}
      </div>
      <div className="toolbar-brand-ec">
        <span>EC</span>
      </div>
      <div className="project-switcher-wrap">
        <button type="button" className="project-switcher" onClick={() => setSwitcherOpen(value => !value)} aria-expanded={switcherOpen}>
          <strong>{learnMode ? 'EyeCode Learn' : projectName || 'EyeCode Workspace'}</strong>
          <ChevronDown size={12} aria-hidden />
        </button>
        {switcherOpen && <div className="project-switcher-popover">
          {projectName && <div className="project-switcher-current"><strong>{projectName}</strong><span className="project-switcher-path">{projectPath}</span></div>}
          {otherRecentProjects.length > 0 && <div className="project-switcher-recent">
            <span>Projetos recentes</span>
            {otherRecentProjects.map(project => <div className="project-switcher-recent-row" key={project.path}>
              <button type="button" onClick={() => { setSwitcherOpen(false); onOpenRecentProject(project.path); }}>
                <strong>{project.name}</strong><small className="project-switcher-path">{project.path}</small>
              </button>
              <button type="button" aria-label={`Remover ${project.name} dos projetos recentes`} onClick={() => onRemoveRecentProject(project.path)}>Remover</button>
            </div>)}
          </div>}
          <div className="project-switcher-actions">
            <button type="button" onClick={() => { setSwitcherOpen(false); onNewProject(); }}>Novo Projeto</button>
            <button type="button" onClick={() => { setSwitcherOpen(false); onOpenProject(); }}>Abrir Projeto</button>
            {challenge && <button type="button" disabled={challengeExitDisabled} onClick={() => { setSwitcherOpen(false); challenge.onBack(); }}>{challengeBackLabel}</button>}
            {onWelcome && <button type="button" disabled={welcomeDisabled} onClick={() => { setSwitcherOpen(false); onWelcome(); }}>Voltar à tela inicial</button>}
          </div>
        </div>}
      </div>
      {!learnMode && (!challenge || branch) && <span className="toolbar-divider" aria-hidden="true" />}
      {!learnMode && (!challenge || branch) && <span className="toolbar-branch" title="Branch Git (indicador visual)">
        <img src={ToolbarGitBranch} alt="" width={14} height={14} aria-hidden />
        <span>{branch ?? 'main'}</span>
        <ChevronDown size={12} aria-hidden />
      </span>}
    </div>
    <div className="toolbar-run-group">
      {learnMode && <span className="toolbar-mode-indicator" aria-label="Modo Aprender">Aprender <span aria-hidden="true">⌄</span></span>}
      <div className="toolbar-config">
        <img src={ToolbarCoffee} alt="" width={14} height={14} aria-hidden />
        {runClassName ? <span className={challenge ? 'toolbar-challenge-config' : 'toolbar-lesson-config'} title={runClassName}>{runClassName}</span>
        : <select value={runState.selectedConfigurationId} onChange={event => onSelectConfiguration(event.target.value)}
          aria-label="Configuração de execução" disabled={!runState.configurations.length}>
          {runState.configurations.length === 0 && <option value="">Nenhuma configuração</option>}
          {runState.configurations.map(configuration => <option key={configuration.id} value={configuration.id}>
            {configuration.name}
          </option>)}
        </select>}
        {!runClassName && <ChevronDown size={12} aria-hidden />}
      </div>
      {challenge ? <button type="button" className="toolbar-run" onClick={challenge.onRun}
        disabled={!challenge.canRun || !!challenge.operation || runState.running}
        aria-label="Executar testes" title="Executar testes (Shift+F10)">
        <Play size={15} aria-hidden /><span className="toolbar-run-label">Run</span>
      </button> : <button type="button" className="toolbar-run" onClick={runState.running ? onRerun : onRun}
        disabled={runState.running ? !runState.rerunAvailable : !runAvailable}
        aria-label={runState.running ? learnMode ? 'Reexecutando...' : 'Rerun' : learnMode ? 'Executar' : 'Run'}
        title={runState.running ? 'Rerun' : 'Run'}>
        {learnMode ? <Play size={15} aria-hidden /> : <img src={runState.running ? ToolbarRun : ToolbarFolderOpen} alt="" width={15} height={15} aria-hidden />}
        <span className="toolbar-run-label">{runState.running ? learnMode ? 'Reexecutar' : 'Rerun' : learnMode ? 'Executar' : 'Run'}</span>
      </button>}
      {!learnMode && <button type="button" className="toolbar-icon" disabled aria-label="Debug" title="Debug (em breve)">
        <img src={ToolbarDebug} alt="" width={16} height={16} aria-hidden />
      </button>}
      <button type="button" className="toolbar-icon stop" onClick={runState.running ? onStop : challenge?.onStop ?? onStop}
        disabled={!runState.running && challenge?.operation !== 'running'} aria-label="Stop" title={challenge ? 'Interromper execução' : 'Stop'}>
        <img src={ToolbarStop} alt="" width={16} height={16} aria-hidden />
      </button>
      {challenge ? <details className="toolbar-challenge-options" ref={challengeMenu}>
        <summary className="toolbar-icon" aria-label="Opções do desafio" title="Opções do desafio">
          <img src={ToolbarOptions} alt="" width={16} height={16} aria-hidden />
        </summary>
        <div className="toolbar-menu-popover">
          {runAvailable && <button type="button" disabled={!!challenge.operation || runState.running} onClick={() => {
            challengeMenu.current?.removeAttribute('open');
            onRun();
          }}>Executar classe principal</button>}
          <button type="button" disabled={!!challenge.operation || runState.running} onClick={() => {
            challengeMenu.current?.removeAttribute('open');
            challenge.onRestore();
          }}>Restaurar código inicial</button>
        </div>
      </details> : !learnMode && <button type="button" className="toolbar-icon" disabled aria-label="Run options" title="Main class / JVM options (em breve)">
        <img src={ToolbarOptions} alt="" width={16} height={16} aria-hidden />
      </button>}
    </div>
    <div className="toolbar-actions">
      {learnBack && <button type="button" className="toolbar-learn-back" onClick={learnBack.onBack} disabled={learnBack.disabled}
        title={learnBack.label} aria-label={learnBack.label}><ArrowLeft size={15} aria-hidden="true" /><span>{learnBack.label}</span></button>}
      {learnMode && onOpenLearnDocumentation && <button type="button" className="toolbar-icon" onClick={onOpenLearnDocumentation}
        title="Documentação" aria-label="Documentação"><BookOpen size={16} aria-hidden="true" /></button>}
      {challenge ? <>
        <span className={`toolbar-challenge-save${challenge.saved ? ' is-saved' : ''}`} role="status">
          {challenge.saved ? 'Salvo' : 'Salvando…'}
        </span>
        {challenge.canRun && <kbd className="toolbar-challenge-shortcut">Shift F10</kbd>}
        <button type="button" className="toolbar-challenge-back" onClick={challenge.onBack}
          disabled={challengeExitDisabled} title={challengeBackLabel}>
          <ArrowLeft size={15} aria-hidden /><span>{challenge.operation === 'leaving' ? 'Voltando…' : challengeBackLabel}</span>
        </button>
      </> : <>
        <button type="button" className="toolbar-icon" onClick={onOpenSearch} aria-label="Busca">
        <img src={ToolbarSearch} alt="" width={16} height={16} aria-hidden />
      </button>
      <button type="button" className="toolbar-icon" disabled aria-label="Conta" title="Conta (em breve)">
        <img src={ToolbarAccount} alt="" width={16} height={16} aria-hidden />
      </button>
      <button type="button" className="toolbar-icon" onClick={onOpenSettings} aria-label="Configurações">
        <img src={ToolbarSettings} alt="" width={16} height={16} aria-hidden />
      </button>
      </>}
      <span className="toolbar-separator" />
      <div className="toolbar-window-controls">
        <button type="button" className="toolbar-icon" onClick={() => onWindowAction('windowMinimize')} aria-label="Minimizar">
          <img src={ToolbarMinimize} alt="" width={16} height={16} aria-hidden />
        </button>
        <button type="button" className="toolbar-icon" onClick={() => onWindowAction('windowToggleMaximize')} aria-label={maximized ? 'Restaurar' : 'Maximizar'}>
          <img src={maximized ? ToolbarMaximize : ToolbarMinimize} alt="" width={16} height={16} aria-hidden />
        </button>
        <button type="button" className="toolbar-icon window-close" onClick={() => onWindowAction('windowClose')} aria-label="Fechar">
          <img src={ToolbarClose} alt="" width={16} height={16} aria-hidden />
        </button>
      </div>
    </div>
  </header>;
}
