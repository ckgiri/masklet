// Internal types shared by the pattern and number masks.

/** One edit made by the user, found by comparing the old and new text of the field. */
export interface Change {
  /** Start of the removed part, in the old formatted value. */
  start: number;
  /** End of the removed part, in the old formatted value. */
  end: number;
  /** Text that was typed or pasted in its place. */
  inserted: string;
  /** For deletions: which way the user deleted. */
  direction: 'backward' | 'forward';
}

/** State of a field before an edit. */
export interface EditState {
  raw: string;
  value: string;
}

/** The result of an edit: the new state and where the caret goes. */
export interface EditResult extends EditState {
  caret: number;
}

/** What a mask does internally. Each mask kind implements this. */
export interface Engine {
  readonly kind: 'pattern' | 'number';
  /** Reads any text (raw or already formatted) and returns the raw value used while editing. */
  parse(text: string): string;
  /** Builds the formatted value from a raw value. */
  render(raw: string): string;
  /** Turns the raw value used while editing into the public raw value. */
  clean(raw: string): string;
  /** `true` when every required character is there. */
  complete(raw: string): boolean;
  /** `true` when the value is complete and passes the mask's checks. */
  valid(raw: string): boolean;
  /** Applies one edit. Returns `null` to reject it (the field keeps its old value). */
  edit(state: EditState, change: Change): EditResult | null;
  /** Optional clean-up when the field loses focus. */
  blur?(raw: string): string;
}
