import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type MutableRefObject, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronRight, File, Folder, FolderOpen, FolderPlus, RefreshCw } from 'lucide-react';
import type { ProjectNode, ProjectSnapshot, TreeReveal } from './protocol';
import { DockPane } from './DockPane';
import FigmaCoffee from './assets/figma-coffee.svg';

type Props = {
  project?: ProjectSnapshot;
  childrenByPath: Record<string, ProjectNode[]>;
  reveal?: TreeReveal;
  treeChangedPath?: string;
  treeRefreshRevision: number;
  onLoadChildren(path: string, force?: boolean): Promise<void>;
  onOpenFile(path: string): Promise<void>;
  onRefresh(paths: string[]): Promise<string[]>;
  onOperation(operation: ExplorerOperation, target: string, name?: string): Promise<ExplorerOperationResult>;
  onOpenProject(): void;
  onNewFile(): void;
  challengeRuntime?: ReactNode;
};

type ExplorerOperation = 'createFile' | 'createDirectory' | 'createJavaClass' | 'createPackage' | 'rename' | 'delete' | 'duplicate';
type ExplorerOperationResult = { path?: string; parent?: string; openFile?: boolean; ancestors?: string[] };
type ContextMenuState = { node: ProjectNode; x: number; y: number };
type DialogState = { operation: ExplorerOperation; node: ProjectNode };

export function ProjectExplorer({ project, childrenByPath, reveal, treeChangedPath, treeRefreshRevision, onLoadChildren, onOpenFile, onRefresh, onOperation, onOpenProject, onNewFile, challengeRuntime }: Props) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set());
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(() => new Set());
  const [failedPaths, setFailedPaths] = useState<Set<string>>(() => new Set());
  const [selectedPath, setSelectedPath] = useState<string>();
  const loading = useRef(new Map<string, Promise<void>>());
  const nodeRefs = useRef(new Map<string, HTMLDivElement>());
  const handledReveal = useRef<string | undefined>(undefined);
  const children = useRef(childrenByPath);
  const openFile = useRef(onOpenFile);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>();
  const [dialog, setDialog] = useState<DialogState>();
  const [input, setInput] = useState('');

  useEffect(() => { children.current = childrenByPath; }, [childrenByPath]);
  useEffect(() => { openFile.current = onOpenFile; }, [onOpenFile]);

  useEffect(() => {
    if (!contextMenu && !dialog) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') { setContextMenu(undefined); setDialog(undefined); } };
    const outside = () => setContextMenu(undefined);
    window.addEventListener('keydown', close);
    window.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('keydown', close); window.removeEventListener('pointerdown', outside); };
  }, [contextMenu, dialog]);

  useEffect(() => {
    loading.current.clear();
    handledReveal.current = undefined;
    const preview = new URLSearchParams(window.location.search).has('preview-project');
    setExpandedPaths(project ? new Set(preview ? Object.keys(childrenByPath) : [project.root.path]) : new Set());
    setLoadingPaths(new Set());
    setFailedPaths(new Set());
    setSelectedPath(undefined);
  }, [project?.root.path]);

  const ensureChildren = useCallback((path: string, force = false): Promise<void> => {
    if (!force && children.current[path] !== undefined) return Promise.resolve();
    const current = loading.current.get(path);
    if (current) return current;
    setLoadingPaths(paths => new Set(paths).add(path));
    setFailedPaths(paths => { const next = new Set(paths); next.delete(path); return next; });
    const request = onLoadChildren(path, force).catch(() => {
      setFailedPaths(paths => new Set(paths).add(path));
    }).finally(() => {
      loading.current.delete(path);
      setLoadingPaths(paths => { const next = new Set(paths); next.delete(path); return next; });
    });
    loading.current.set(path, request);
    return request;
  }, [onLoadChildren]);

  useEffect(() => {
    if (project) void ensureChildren(project.root.path);
  }, [ensureChildren, project]);

  useEffect(() => {
    if (!treeChangedPath || !expandedPaths.has(treeChangedPath)) return;
    void ensureChildren(treeChangedPath, true);
  }, [ensureChildren, expandedPaths, treeChangedPath, treeRefreshRevision]);

  useEffect(() => {
    if (!project || !reveal) return;
    const key = `${project.root.path}:${reveal.targetPath}`;
    if (handledReveal.current === key) return;
    handledReveal.current = key;
    let cancelled = false;
    void (async () => {
      for (const path of [project.root.path, ...reveal.ancestors]) {
        if (cancelled) return;
        await ensureChildren(path);
        if (cancelled) return;
        setExpandedPaths(paths => new Set(paths).add(path));
      }
      if (cancelled) return;
      setSelectedPath(reveal.targetPath);
      await openFile.current(reveal.targetPath);
    })();
    return () => { cancelled = true; };
  }, [ensureChildren, project?.root.path, reveal?.targetPath, reveal?.ancestors.join('|')]);

  useEffect(() => {
    if (!selectedPath) return;
    nodeRefs.current.get(selectedPath)?.scrollIntoView({ block: 'nearest' });
  }, [childrenByPath, expandedPaths, selectedPath]);

  if (!project) return <DockPane paneId="explorer" className="project-explorer project-explorer-empty" label="Projeto" bodyClassName="project-explorer-body">
    <div className="empty-mark">EC</div>
    <h2>Nenhum projeto aberto</h2>
    <span>Abra um projeto Java para navegar e editar o código-fonte.</span>
    <button type="button" className="primary-action" onClick={onOpenProject}>Abrir Projeto</button>
    <button type="button" className="quiet-action" onClick={onNewFile}>Novo Arquivo</button>
  </DockPane>;

  const toggle = (node: ProjectNode) => {
    if (node.kind === 'file') {
      setSelectedPath(node.path);
      void openFile.current(node.path);
      return;
    }
    if (!expandedPaths.has(node.path)) {
      void ensureChildren(node.path);
      setExpandedPaths(paths => new Set(paths).add(node.path));
      return;
    }
    setExpandedPaths(paths => { const next = new Set(paths); next.delete(node.path); return next; });
  };

  return <DockPane paneId="explorer" className="project-explorer" label="Projeto" headerClassName="panel-heading" header={<>
      <span>Projeto</span>
      <div className="panel-heading-actions">
        <button type="button" onClick={challengeRuntime ? () => openDialog('createDirectory', project.root) : onNewFile}
          aria-label={challengeRuntime ? 'Nova pasta' : 'Novo arquivo'}><FolderPlus size={16} aria-hidden /></button>
        <button type="button" onClick={() => void refreshExpandedPaths()} aria-label="Atualizar projeto"><RefreshCw size={16} aria-hidden /></button>
      </div>
    </>} bodyClassName="project-explorer-body" footer={challengeRuntime} footerClassName="challenge-project-runtime">
    <div className="project-tree" role="tree">
      <TreeNode node={project.root} depth={0} childrenByPath={childrenByPath} expandedPaths={expandedPaths}
        loadingPaths={loadingPaths} failedPaths={failedPaths} selectedPath={selectedPath} onToggle={toggle} onContextMenu={showContextMenu} nodeRefs={nodeRefs} />
    </div>
    {renderOverlay()}
  </DockPane>;

  async function refreshExpandedPaths() {
    const paths = [...new Set([...Object.keys(childrenByPath), ...expandedPaths])];
    const validPaths = await onRefresh(paths);
    const valid = new Set(validPaths);
    setExpandedPaths(current => new Set([...current].filter(path => valid.has(path))));
    for (const path of paths.filter(path => valid.has(path)).sort((left, right) => left.length - right.length)) {
      await ensureChildren(path, true);
    }
  }

  function showContextMenu(node: ProjectNode, event: ReactMouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    setSelectedPath(node.path);
    setContextMenu({ node, x: Math.min(event.clientX, window.innerWidth - 224), y: Math.min(event.clientY, window.innerHeight - 290) });
  }

  function openDialog(operation: ExplorerOperation, node: ProjectNode) {
    setContextMenu(undefined);
    setInput(operation === 'rename' ? node.name : '');
    setDialog({ operation, node });
  }

  async function submitDialog() {
    if (!dialog) return;
    const target = targetFor(dialog.operation, dialog.node);
    try {
      const result = await onOperation(dialog.operation, target, dialog.operation === 'delete' ? undefined : input);
      setDialog(undefined);
      await revealMutation(result);
    } catch {
    }
  }

  async function runOperation(operation: ExplorerOperation, node: ProjectNode) {
    try {
      const result = await onOperation(operation, node.path);
      setContextMenu(undefined);
      await revealMutation(result);
    } catch {
    }
  }

  async function revealMutation(result: ExplorerOperationResult) {
    if (result.parent) await ensureChildren(result.parent, true);
    for (const path of result.ancestors ?? []) {
      await ensureChildren(path);
      setExpandedPaths(paths => new Set(paths).add(path));
    }
    if (result.path) {
      const path = result.path;
      setSelectedPath(path);
      if (result.openFile) await openFile.current(path);
      else setExpandedPaths(paths => new Set(paths).add(path));
    } else if (result.parent) {
      setSelectedPath(result.parent);
    }
  }

  function targetFor(operation: ExplorerOperation, node: ProjectNode): string {
    if ((operation === 'createFile' || operation === 'createDirectory' || operation === 'createJavaClass' || operation === 'createPackage') && node.kind === 'file') {
      return node.path.slice(0, Math.max(node.path.lastIndexOf('\\'), node.path.lastIndexOf('/')));
    }
    return node.path;
  }

  function renderOverlay() {
    const root = document.querySelector('.overlay-root');
    if (!root || (!contextMenu && !dialog)) return null;
    return createPortal(<>
      {contextMenu && <div className="explorer-context-menu" style={{ left: contextMenu.x, top: contextMenu.y }} onPointerDown={event => event.stopPropagation()}>
        {contextMenu.node.kind === 'file' ? <>
          <button type="button" onClick={() => { setContextMenu(undefined); setSelectedPath(contextMenu.node.path); void openFile.current(contextMenu.node.path); }}>Abrir</button>
          <hr />
          <button type="button" onClick={() => void runOperation('duplicate', contextMenu.node)}>Duplicar</button>
          <button type="button" onClick={() => openDialog('rename', contextMenu.node)}>Renomear</button>
          <button type="button" className="is-danger" onClick={() => openDialog('delete', contextMenu.node)}>Excluir</button>
        </> : <>
          <button type="button" onClick={() => openDialog('createJavaClass', contextMenu.node)}>Nova Classe Java</button>
          <button type="button" onClick={() => openDialog('createFile', contextMenu.node)}>Novo Arquivo</button>
          <button type="button" onClick={() => openDialog('createPackage', contextMenu.node)}>Novo Pacote</button>
          <button type="button" onClick={() => openDialog('createDirectory', contextMenu.node)}>Nova Pasta</button>
          <hr />
          <button type="button" onClick={() => { setContextMenu(undefined); void ensureChildren(contextMenu.node.path, true); }}>Atualizar</button>
          {contextMenu.node.kind !== 'project' && <><hr />
            <button type="button" onClick={() => openDialog('rename', contextMenu.node)}>Renomear</button>
            <button type="button" className="is-danger" onClick={() => openDialog('delete', contextMenu.node)}>Excluir</button>
          </>}
        </>}
      </div>}
      {dialog && <div className="explorer-dialog-backdrop" onPointerDown={() => setDialog(undefined)}>
        <form className="explorer-dialog" onPointerDown={event => event.stopPropagation()} onSubmit={event => { event.preventDefault(); void submitDialog(); }}>
          <strong>{dialogTitle(dialog.operation)}</strong>
          {dialog.operation === 'delete' ? <p>Excluir {dialog.node.name}{dialog.node.kind !== 'file' ? ' e todo o seu conteúdo' : ''}?</p> : <input autoFocus value={input} onChange={event => setInput(event.target.value)} placeholder={dialogPlaceholder(dialog.operation)} />}
          <div><button type="button" onClick={() => setDialog(undefined)}>Cancelar</button><button type="submit">{dialog.operation === 'delete' ? 'Excluir' : dialog.operation === 'rename' ? 'Renomear' : 'Criar'}</button></div>
        </form>
      </div>}
    </>, root);
  }
}

type TreeNodeProps = {
  node: ProjectNode;
  depth: number;
  childrenByPath: Record<string, ProjectNode[]>;
  expandedPaths: Set<string>;
  loadingPaths: Set<string>;
  failedPaths: Set<string>;
  selectedPath?: string;
  onToggle(node: ProjectNode): void;
  onContextMenu(node: ProjectNode, event: ReactMouseEvent<HTMLButtonElement>): void;
  nodeRefs: MutableRefObject<Map<string, HTMLDivElement>>;
};

function TreeNode({ node, depth, childrenByPath, expandedPaths, loadingPaths, failedPaths, selectedPath, onToggle, onContextMenu, nodeRefs }: TreeNodeProps) {
  const directory = node.kind !== 'file';
  const expanded = expandedPaths.has(node.path);
  const children = childrenByPath[node.path];
  return <div className="tree-node" role="treeitem" aria-expanded={directory ? expanded : undefined}
    ref={element => { if (element) nodeRefs.current.set(node.path, element); else nodeRefs.current.delete(node.path); }}>
    <button type="button" className={`tree-row tree-${node.kind}${selectedPath === node.path ? ' is-selected' : ''}`}
      onClick={() => onToggle(node)} style={{ paddingLeft: `${10 + depth * 16}px` }}
      onContextMenu={event => onContextMenu(node, event)}
      aria-busy={loadingPaths.has(node.path)} aria-invalid={failedPaths.has(node.path)}>
      <span className="tree-chevron">{directory && node.hasChildren
        ? (expanded ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />)
        : null}</span>
      {treeIcon(node, expanded)}
      <span className="tree-label">{node.name}</span>
    </button>
    {directory && expanded && children?.map(child => <TreeNode key={child.path} node={child} depth={depth + 1}
      childrenByPath={childrenByPath} expandedPaths={expandedPaths} loadingPaths={loadingPaths} failedPaths={failedPaths}
      selectedPath={selectedPath} onToggle={onToggle} onContextMenu={onContextMenu} nodeRefs={nodeRefs} />)}
  </div>;
}

function dialogTitle(operation: ExplorerOperation): string {
  return ({ createJavaClass: 'Nova Classe Java', createFile: 'Novo Arquivo', createPackage: 'Novo Pacote', createDirectory: 'Nova Pasta', rename: 'Renomear', delete: 'Excluir', duplicate: 'Duplicar' })[operation];
}

function dialogPlaceholder(operation: ExplorerOperation): string {
  return ({ createJavaClass: 'Nome da classe', createFile: 'Nome do arquivo', createPackage: 'com.example.feature', createDirectory: 'Nome da pasta', rename: 'Novo nome', delete: '', duplicate: '' })[operation];
}

function treeIcon(node: ProjectNode, expanded: boolean) {
  if (node.kind === 'file') {
    return node.name.endsWith('.java')
      ? <img src={FigmaCoffee} alt="" className="tree-icon" />
      : <File size={14} aria-hidden className="tree-icon" />;
  }
  return expanded
    ? <FolderOpen size={14} aria-hidden className="tree-icon" />
    : <Folder size={14} aria-hidden className="tree-icon" />;
}
