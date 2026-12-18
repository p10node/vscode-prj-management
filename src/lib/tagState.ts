// Pure Node module (no vscode import) so it can be unit-tested.
import * as fs from 'node:fs';
import { writeJsonAtomic } from './storage';

/**
 * Open/closed state of the tag groups, as kept in its file.
 * Only the tags that differ from the default are listed, so the data stays as small as the user's tag list.
 * If this shape ever changes, use a new file name rather than reinterpreting old data.
 */
export interface TagStateData {
  /** State of every tag not in `except`: set by Expand All / Collapse All, open until then. */
  expanded: boolean;
  /** Tags opened or closed by hand to the opposite of `expanded`. */
  except: string[];
}

/** Open/closed state of the tag groups in the Saved view. */
export class TagState {
  private constructor(
    private expanded: boolean,
    private readonly except: Set<string>
  ) {}

  /** Read stored data. Missing or malformed data means "every tag open", the behaviour before state was kept. */
  static from(raw: unknown): TagState {
    const d = raw as Partial<Record<keyof TagStateData, unknown>> | null | undefined;
    const expanded = typeof d?.expanded === 'boolean' ? d.expanded : true;
    const except = Array.isArray(d?.except) ? d.except.filter((t): t is string => typeof t === 'string') : [];
    return new TagState(expanded, new Set(except));
  }

  clone(): TagState {
    return new TagState(this.expanded, new Set(this.except));
  }

  isExpanded(tag: string): boolean {
    return this.except.has(tag) ? !this.expanded : this.expanded;
  }

  /** Record one tag opened or closed by hand. Returns whether anything changed. */
  set(tag: string, expanded: boolean): boolean {
    if (this.isExpanded(tag) === expanded) return false;
    if (expanded === this.expanded) this.except.delete(tag);
    else this.except.add(tag);
    return true;
  }

  /**
   * Expand All / Collapse All: every tag, including tags created later.
   * This is also what keeps the data small: tags that were deleted are only forgotten here,
   * since a window cannot tell a deleted tag from one that another window's project list still has.
   */
  setAll(expanded: boolean): void {
    this.expanded = expanded;
    this.except.clear();
  }

  equals(other: TagState): boolean {
    return this.expanded === other.expanded && this.except.size === other.except.size && [...this.except].every((t) => other.except.has(t));
  }

  toJSON(): TagStateData {
    return { expanded: this.expanded, except: [...this.except].sort() };
  }
}

/**
 * Read the state file. A missing file is the default state (every tag open).
 * Returns undefined if the file cannot be read or parsed, so the caller keeps what it has
 * instead of springing every tag open over a passing error.
 */
export function loadTagState(file: string): TagState | undefined {
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT' ? TagState.from(undefined) : undefined;
  }
  try {
    return TagState.from(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

export function saveTagState(file: string, state: TagState): void {
  writeJsonAtomic(file, state.toJSON());
}
