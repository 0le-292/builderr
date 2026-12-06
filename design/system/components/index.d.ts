import type * as React from 'react';

/** Base type keys. Custom types pass the key of the base type they build on. */
export type BaseType = 'character' | 'life-form' | 'place' | 'organization' | 'state' | 'event' | 'vehicle' | 'item' | 'technology' | 'culture' | 'concept' | 'note';
export type Certainty = 'confirmed' | 'rumor' | 'disputed';
export type IconName = BaseType | 'search' | 'plus' | 'chevron-right' | 'chevron-down' | 'trash' | 'settings' | 'x' | 'more' | 'world' | 'link' | 'enter' | 'up' | 'down'
  | 'star' | 'star-filled' | 'panel-left' | 'panel-right' | 'feather' | 'ring' | 'chevrons-down-up' | 'chevrons-up-down';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: once per view, the action the view is for. secondary: default. ghost: inline and toolbar actions. danger: confirming a destructive action, only inside a Dialog. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  icon?: IconName;
  /** Square button with only the icon; pass aria-label. */
  iconOnly?: boolean;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  hint?: string;
  /** Replaces the hint and colours the border. Says what to do, not only what is wrong. */
  error?: string;
  icon?: IconName;
  /** Keys shown as keycaps at the end, e.g. ['Ctrl', 'K']. */
  shortcut?: string[];
  size?: 'sm' | 'md';
}
export declare function Input(props: InputProps): React.ReactElement;

export interface DialogProps {
  title: string;
  children?: React.ReactNode;
  /** Buttons, cancel first, the confirming action last. */
  actions?: React.ReactNode;
  width?: string;
}
export declare function Dialog(props: DialogProps): React.ReactElement;

export interface SidebarSection { type: BaseType; label: string; count: number; expanded?: boolean; entries?: { name: string; selected?: boolean }[] }
export interface SidebarProps {
  world: { name: string; label: string };
  search?: { placeholder: string; shortcut?: string[] };
  /** The current author's favorites, shown first. Hidden when items is empty. */
  favorites?: { label: string; items: { type: BaseType; name: string; selected?: boolean }[] };
  sections: SidebarSection[];
  footer?: { icon: IconName; label: string }[];
}
export declare function Sidebar(props: SidebarProps): React.ReactElement;

export interface EntryHeaderProps {
  type: BaseType;
  /** Name of the entry type as shown, e.g. 'Planet' for a custom type on Place. */
  typeLabel: string;
  name: string;
  aliasesLabel?: string;
  aliases?: string[];
  meta?: string;
  actions?: React.ReactNode;
}
export declare function EntryHeader(props: EntryHeaderProps): React.ReactElement;

export interface FieldItem {
  label: string;
  kind?: 'text' | 'number' | 'date' | 'reference';
  value?: string;
  /** For dates with precision circa, between, before or after. */
  uncertain?: boolean;
  empty?: boolean;
  refs?: { type: BaseType; name: string; href?: string }[];
}
export interface FieldListProps { title?: string; fields: FieldItem[]; addLabel?: string }
export declare function FieldList(props: FieldListProps): React.ReactElement;

export interface RelationItem {
  entry: { type: BaseType; name: string; href?: string };
  certainty?: Certainty;
  certaintyLabel?: string;
  /** Formatted time span, e.g. '50181 – 50199 GZ'. */
  span?: string;
  spanUncertain?: boolean;
}
export interface RelationListProps {
  title?: string;
  /** One group per relation type, labelled from this entry's side ('Child of'). */
  groups: { label: string; items: RelationItem[] }[];
  addLabel?: string;
}
export declare function RelationList(props: RelationListProps): React.ReactElement;

export interface SuggestionItem { type: BaseType; typeLabel: string; name: string; matchedAlias?: string }
export interface SuggestionListProps {
  label: string;
  /** Text typed after @ or [[, highlighted in the results. */
  query: string;
  items: SuggestionItem[];
  activeIndex?: number;
  createLabel?: string;
  hints?: { keys: string[]; label: string }[];
}
export declare function SuggestionList(props: SuggestionListProps): React.ReactElement;

export interface TypeTagProps { type: BaseType; label: string; variant?: 'tag' | 'icon' }
export declare function TypeTag(props: TypeTagProps): React.ReactElement;

export interface EntryLinkProps { type: BaseType; name: string; href?: string; onClick?: React.MouseEventHandler }
export declare function EntryLink(props: EntryLinkProps): React.ReactElement;

export interface CertaintyMarkProps { certainty?: Certainty; label: string; showLabel?: boolean }
export declare function CertaintyMark(props: CertaintyMarkProps): React.ReactElement;

export interface TimeSpanProps {
  label: string;
  /** The formatted date, always shown next to the bar. */
  dateText: string;
  /** Visible world years [from, to]. */
  range: [number, number];
  start?: number; end?: number;
  /** Years of uncertainty before start / after end (circa, before, after). */
  startFuzz?: number; endFuzz?: number;
  startBound?: 'known' | 'open' | 'unknown';
  endBound?: 'known' | 'open' | 'unknown';
  /** A single date instead of a span. */
  point?: number;
  /** false for 'between': only the uncertain range is drawn. */
  pointKnown?: boolean;
}
export declare function TimeSpan(props: TimeSpanProps): React.ReactElement;

export declare function Keycap(props: { children: React.ReactNode }): React.ReactElement;
export declare function Icon(props: { name: IconName; size?: number; title?: string; className?: string }): React.ReactElement;

declare global {
  interface Window {
    Worldbuilding: {
      Button: typeof Button; Input: typeof Input; Dialog: typeof Dialog; Sidebar: typeof Sidebar; EntryHeader: typeof EntryHeader;
      FieldList: typeof FieldList; RelationList: typeof RelationList; SuggestionList: typeof SuggestionList; TypeTag: typeof TypeTag;
      EntryLink: typeof EntryLink; CertaintyMark: typeof CertaintyMark; TimeSpan: typeof TimeSpan; Keycap: typeof Keycap; Icon: typeof Icon;
    };
  }
}
