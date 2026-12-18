import * as vscode from 'vscode';
import type { Project, ProjectRef } from './types';
import { TagState, loadTagState, saveTagState } from './tagState';

export const UNTAGGED = '(untagged)';

export type ProjectKind = 'project' | 'detected';

export class ProjectItem extends vscode.TreeItem {
  readonly project: ProjectRef;
  readonly kind: ProjectKind;

  constructor(project: ProjectRef, kind: ProjectKind, isCurrent: boolean) {
    super(project.name, vscode.TreeItemCollapsibleState.None);
    this.project = project;
    this.kind = kind;
    this.contextValue = kind;
    this.tooltip =
      `${project.name}\n${project.rootPath}` + (project.tags && project.tags.length ? `\nTags: ${project.tags.join(', ')}` : '');
    this.iconPath = new vscode.ThemeIcon(isCurrent ? 'root-folder-opened' : 'root-folder');
    this.command = { command: 'p10.open', title: 'Open Project', arguments: [this] };
  }
}

export class TagItem extends vscode.TreeItem {
  readonly tag: string;
  readonly generation: number;

  /**
   * @param generation part of the row's id. VS Code keeps a row's open state for as long as its id lives and
   * ignores `expanded` until then, so a new generation is how a new state is applied to a row already shown.
   */
  constructor(tag: string, count: number, expanded: boolean, generation: number) {
    super(tag, expanded ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
    this.tag = tag;
    this.generation = generation;
    // The prefix keeps a tag apart from a project of the same name in list mode (rows without an id are keyed by label).
    this.id = `tag:${generation}:${tag}`;
    this.description = String(count);
    this.contextValue = 'tag';
    this.iconPath = new vscode.ThemeIcon('tag');
  }
}

export type SavedNode = ProjectItem | TagItem;

export class SavedProvider implements vscode.TreeDataProvider<SavedNode> {
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;
  /** Which tags are open, shared by every window through `tagStateFile`. */
  private tagState: TagState;
  /** Per tag: the open state its row has in this window's tree under its current id. */
  private readonly shown = new Map<string, boolean>();
  /** Per tag: the generation in its row's id (see TagItem). */
  private readonly generation = new Map<string, number>();

  /**
   * @param getProjects sorted projects
   * @param isCurrent whether a project is the one open in this window
   * @param asTags whether to group by tag
   * @param tagStateFile file with the open/closed state of the tags, shared by all windows; call
   *   `reloadTagState` when it changes so this window follows what was done in another
   */
  constructor(
    private readonly getProjects: () => Project[],
    private readonly isCurrent: (p: ProjectRef) => boolean,
    private readonly asTags: () => boolean,
    private readonly tagStateFile: string
  ) {
    this.tagState = loadTagState(tagStateFile) ?? TagState.from(undefined);
  }

  refresh(): void {
    this.emitter.fire();
  }

  /** The state file changed, in this window or another: show what it holds. */
  reloadTagState(): void {
    const next = loadTagState(this.tagStateFile);
    if (!next || next.equals(this.tagState)) return; // unreadable, or this window's own write
    this.tagState = next;
    this.refresh();
  }

  /** Expand or collapse every tag at once, in every window. Tags that show up later start in the same state. */
  setTagsExpanded(expanded: boolean): void {
    this.updateTagState((s) => {
      s.setAll(expanded);
      return true;
    });
  }

  /** The user opened or closed a tag row in this window: share it with the other windows and the next ones. */
  rememberTag(row: TagItem, expanded: boolean): void {
    // A click on a row that a refresh has just replaced is still what the user wants, but it says nothing
    // about the new row: leave `shown` alone, so the next refresh gives the new row that state.
    if (row.generation === (this.generation.get(row.tag) ?? 0)) this.shown.set(row.tag, expanded);
    this.updateTagState((s) => s.set(row.tag, expanded));
  }

  private updateTagState(change: (s: TagState) => boolean): void {
    // Start from the file, not from this.tagState: another window may have written it since this one last read it.
    const next = loadTagState(this.tagStateFile) ?? this.tagState.clone();
    if (change(next)) {
      try {
        saveTagState(this.tagStateFile, next);
      } catch {
        // Only the sharing is lost: this window still applies the change. Not worth an error on every click.
      }
    }
    if (next.equals(this.tagState)) return;
    this.tagState = next;
    this.refresh();
  }

  /** Number of projects under each tag, untagged projects under UNTAGGED. */
  private tagCounts(projects: Project[]): Map<string, number> {
    const groups = new Map<string, number>();
    for (const p of projects) {
      const tags = p.tags.length ? p.tags : [UNTAGGED];
      for (const t of tags) groups.set(t, (groups.get(t) || 0) + 1);
    }
    return groups;
  }

  private tagItem(tag: string, count: number): TagItem {
    const expanded = this.tagState.isExpanded(tag);
    // The row VS Code has for this tag is in the other state (changed by another window, Expand/Collapse All,
    // or while the row was not shown): a new id is the only way to make VS Code take the new state.
    if (this.shown.has(tag) && this.shown.get(tag) !== expanded) this.generation.set(tag, (this.generation.get(tag) ?? 0) + 1);
    this.shown.set(tag, expanded);
    return new TagItem(tag, count, expanded, this.generation.get(tag) ?? 0);
  }

  getTreeItem(el: SavedNode): vscode.TreeItem {
    return el;
  }

  getChildren(el?: SavedNode): SavedNode[] {
    const projects = this.getProjects();
    const toItem = (p: Project) => new ProjectItem(p, 'project', this.isCurrent(p));
    if (!el) {
      if (!this.asTags()) return projects.map(toItem);
      return [...this.tagCounts(projects)].sort(([a], [b]) => a.localeCompare(b)).map(([t, n]) => this.tagItem(t, n));
    }
    if (el instanceof TagItem) {
      return projects
        .filter((p) => (el.tag === UNTAGGED ? p.tags.length === 0 : p.tags.includes(el.tag)))
        .map(toItem);
    }
    return [];
  }
}

export class DetectedProvider implements vscode.TreeDataProvider<ProjectItem> {
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;

  constructor(
    private readonly getDetected: () => ProjectRef[],
    private readonly isCurrent: (p: ProjectRef) => boolean
  ) {}

  refresh(): void {
    this.emitter.fire();
  }

  getTreeItem(el: ProjectItem): vscode.TreeItem {
    return el;
  }

  getChildren(el?: ProjectItem): ProjectItem[] {
    if (el) return [];
    return this.getDetected().map((p) => new ProjectItem(p, 'detected', this.isCurrent(p)));
  }
}
