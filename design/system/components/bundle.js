/* @ds-bundle: {"format":4,"namespace":"Worldbuilding","components":[{"name":"Button"},{"name":"Input"},{"name":"Dialog"},{"name":"Sidebar"},{"name":"EntryHeader"},{"name":"FieldList"},{"name":"RelationList"},{"name":"SuggestionList"},{"name":"TypeTag"},{"name":"EntryLink"},{"name":"CertaintyMark"},{"name":"TimeSpan"},{"name":"Keycap"},{"name":"Icon"}]} */
var __wb = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: !0 });
  }, __copyProps = (to, from, except, desc) => {
    if (from && typeof from == "object" || typeof from == "function")
      for (let key of __getOwnPropNames(from))
        !__hasOwnProp.call(to, key) && key !== except && __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: !0 }), mod);

  // index.jsx
  var index_exports = {};
  __export(index_exports, {
    Button: () => Button,
    CertaintyMark: () => CertaintyMark,
    Dialog: () => Dialog,
    EntryHeader: () => EntryHeader,
    EntryLink: () => EntryLink,
    FieldList: () => FieldList,
    Icon: () => Icon,
    Input: () => Input,
    Keycap: () => Keycap,
    RelationList: () => RelationList,
    Sidebar: () => Sidebar,
    SuggestionList: () => SuggestionList,
    TimeSpan: () => TimeSpan,
    TypeTag: () => TypeTag
  });

  // icons.js
  var ICONS = {
    character: '<circle cx="12" cy="8" r="5" /> <path d="M20 21a8 8 0 0 0-16 0" />',
    "life-form": '<path d="m10 16 1.5 1.5" /> <path d="m14 8-1.5-1.5" /> <path d="M15 2c-1.798 1.998-2.518 3.995-2.807 5.993" /> <path d="m16.5 10.5 1 1" /> <path d="m17 6-2.891-2.891" /> <path d="M2 15c6.667-6 13.333 0 20-6" /> <path d="m20 9 .891.891" /> <path d="M3.109 14.109 4 15" /> <path d="m6.5 12.5 1 1" /> <path d="m7 18 2.891 2.891" /> <path d="M9 22c1.798-1.998 2.518-3.995 2.807-5.993" />',
    place: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" /> <circle cx="12" cy="10" r="3" />',
    organization: '<path d="M18 21a8 8 0 0 0-16 0" /> <circle cx="10" cy="8" r="5" /> <path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" />',
    state: '<path d="M10 18v-7" /> <path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z" /> <path d="M14 18v-7" /> <path d="M18 18v-7" /> <path d="M3 22h18" /> <path d="M6 18v-7" />',
    event: '<path d="M5 22h14" /> <path d="M5 2h14" /> <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" /> <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />',
    vehicle: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" /> <circle cx="7" cy="17" r="2" /> <path d="M9 17h6" /> <circle cx="17" cy="17" r="2" />',
    item: '<path d="M10.5 3 8 9l4 13 4-13-2.5-6" /> <path d="M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z" /> <path d="M2 9h20" />',
    technology: '<path d="M11 10.27 7 3.34" /> <path d="m11 13.73-4 6.93" /> <path d="M12 22v-2" /> <path d="M12 2v2" /> <path d="M14 12h8" /> <path d="m17 20.66-1-1.73" /> <path d="m17 3.34-1 1.73" /> <path d="M2 12h2" /> <path d="m20.66 17-1.73-1" /> <path d="m20.66 7-1.73 1" /> <path d="m3.34 17 1.73-1" /> <path d="m3.34 7 1.73 1" /> <circle cx="12" cy="12" r="2" /> <circle cx="12" cy="12" r="8" />',
    culture: '<path d="M10 11h.01" /> <path d="M14 6h.01" /> <path d="M18 6h.01" /> <path d="M6.5 13.1h.01" /> <path d="M22 5c0 9-4 12-6 12s-6-3-6-12c0-2 2-3 6-3s6 1 6 3" /> <path d="M17.4 9.9c-.8.8-2 .8-2.8 0" /> <path d="M10.1 7.1C9 7.2 7.7 7.7 6 8.6c-3.5 2-4.7 3.9-3.7 5.6 4.5 7.8 9.5 8.4 11.2 7.4.9-.5 1.9-2.1 1.9-4.7" /> <path d="M9.1 16.5c.3-1.1 1.4-1.7 2.4-1.4" />',
    concept: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /> <path d="M9 18h6" /> <path d="M10 22h4" />',
    note: '<path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z" /> <path d="M15 3v5a1 1 0 0 0 1 1h5" />',
    search: '<path d="m21 21-4.34-4.34" /> <circle cx="11" cy="11" r="8" />',
    plus: '<path d="M5 12h14" /> <path d="M12 5v14" />',
    "chevron-right": '<path d="m9 18 6-6-6-6" />',
    "chevron-down": '<path d="m6 9 6 6 6-6" />',
    trash: '<path d="M10 11v6" /> <path d="M14 11v6" /> <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /> <path d="M3 6h18" /> <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />',
    settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" /> <circle cx="12" cy="12" r="3" />',
    x: '<path d="M18 6 6 18" /> <path d="m6 6 12 12" />',
    more: '<circle cx="12" cy="12" r="1" /> <circle cx="19" cy="12" r="1" /> <circle cx="5" cy="12" r="1" />',
    world: '<circle cx="12" cy="12" r="10" /> <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /> <path d="M2 12h20" />',
    link: '<path d="M9 17H7A5 5 0 0 1 7 7h2" /> <path d="M15 7h2a5 5 0 1 1 0 10h-2" /> <line x1="8" x2="16" y1="12" y2="12" />',
    enter: '<path d="M20 4v7a4 4 0 0 1-4 4H4" /> <path d="m9 10-5 5 5 5" />',
    up: '<path d="m5 12 7-7 7 7" /> <path d="M12 19V5" />',
    star: "<path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z\" />",
    "star-filled": "<path fill=\"currentColor\" d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z\" />",
    "panel-left": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" /> <path d=\"M9 3v18\" />",
    "panel-right": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" /> <path d=\"M15 3v18\" />",
    feather: "<path d=\"M14.086 18.412A2 2 0 0112.67 19H5v-7.672a2 2 0 01.586-1.414L11.75 3.75a6 6 0 118.49 8.49z\" /> <path d=\"M16 8 2 22\" /> <path d=\"M17.488 15H9\" />",
    "chevrons-down-up": "<path d=\"m7 20 5-5 5 5\" /> <path d=\"m7 4 5 5 5-5\" />",
    "chevrons-up-down": "<path d=\"m7 15 5 5 5-5\" /> <path d=\"m7 9 5-5 5 5\" />",
    ring: "<circle cx=\"12\" cy=\"15\" r=\"6.5\" /> <path d=\"M9.5 5.5 12 3l2.5 2.5L12 8z\" />",
    down: '<path d="M12 5v14" /> <path d="m19 12-7 7-7-7" />'
  };

  // index.jsx
  var React = window.React, cx = (...a) => a.filter(Boolean).join(" ");
  function Icon({ name, size = 16, className, title }) {
    let inner = ICONS[name];
    return inner ? /* @__PURE__ */ React.createElement(
      "svg",
      {
        className: cx("wb-icon", className),
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.5 * 24 / size,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": title ? void 0 : !0,
        role: title ? "img" : void 0,
        dangerouslySetInnerHTML: { __html: (title ? `<title>${title}</title>` : "") + inner }
      }
    ) : null;
  }
  function Keycap({ children }) {
    return /* @__PURE__ */ React.createElement("kbd", { className: "wb-keycap text-caption" }, children);
  }
  function TypeTag({ type, label, variant = "tag" }) {
    let icon = /* @__PURE__ */ React.createElement("span", { className: "wb-type-icon", style: { color: `var(--type-${type})` } }, /* @__PURE__ */ React.createElement(Icon, { name: type }));
    return variant === "icon" ? /* @__PURE__ */ React.createElement("span", { className: "wb-type-only", title: label }, icon) : /* @__PURE__ */ React.createElement("span", { className: "wb-type-tag text-caption" }, icon, /* @__PURE__ */ React.createElement("span", null, label));
  }
  function EntryLink({ type, name, href = "#", onClick }) {
    return /* @__PURE__ */ React.createElement("a", { className: "wb-entry-link", href, onClick }, /* @__PURE__ */ React.createElement("span", { className: "wb-type-icon", style: { color: `var(--type-${type})` } }, /* @__PURE__ */ React.createElement(Icon, { name: type, size: 14 })), /* @__PURE__ */ React.createElement("span", { className: "wb-entry-link-name" }, name));
  }
  function CertaintyMark({ certainty = "confirmed", label, showLabel }) {
    let show = showLabel != null ? showLabel : certainty !== "confirmed";
    return /* @__PURE__ */ React.createElement("span", { className: cx("wb-certainty", "wb-certainty-" + certainty), title: label }, /* @__PURE__ */ React.createElement("svg", { className: "wb-certainty-line", width: "20", height: "8", viewBox: "0 0 20 8", "aria-hidden": "true" }, /* @__PURE__ */ React.createElement("line", { x1: "1", y1: "4", x2: "19", y2: "4" })), show && /* @__PURE__ */ React.createElement("span", { className: "wb-certainty-label text-caption" }, label));
  }
  function Button({ variant = "secondary", size = "md", icon, iconOnly, children, className, ...rest }) {
    return /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        ...rest,
        className: cx("wb-btn", "text-ui-strong", "wb-btn-" + variant, size === "sm" && "wb-btn-sm", iconOnly && "wb-btn-icon", className),
        "aria-label": iconOnly ? rest["aria-label"] || children : void 0
      },
      icon && /* @__PURE__ */ React.createElement(Icon, { name: icon }),
      !iconOnly && children && /* @__PURE__ */ React.createElement("span", null, children)
    );
  }
  function Input({ label, hint, error, icon, shortcut, id, size = "md", className, ...rest }) {
    let iid = id || "wb-in-" + Math.random().toString(36).slice(2, 8);
    return /* @__PURE__ */ React.createElement("div", { className: cx("wb-field", error && "wb-field-error", className) }, label && /* @__PURE__ */ React.createElement("label", { className: "wb-field-label text-label", htmlFor: iid }, label), /* @__PURE__ */ React.createElement("div", { className: cx("wb-input", "text-ui", size === "sm" && "wb-input-sm") }, icon && /* @__PURE__ */ React.createElement("span", { className: "wb-input-icon" }, /* @__PURE__ */ React.createElement(Icon, { name: icon })), /* @__PURE__ */ React.createElement("input", { id: iid, "aria-invalid": error ? !0 : void 0, ...rest }), shortcut && /* @__PURE__ */ React.createElement("span", { className: "wb-input-keys" }, shortcut.map((k) => /* @__PURE__ */ React.createElement(Keycap, { key: k }, k)))), (error || hint) && /* @__PURE__ */ React.createElement("div", { className: cx("text-caption", error ? "wb-field-error-text" : "wb-field-hint") }, error || hint));
  }
  function Dialog({ title, children, actions, width }) {
    return /* @__PURE__ */ React.createElement("div", { className: "wb-scrim" }, /* @__PURE__ */ React.createElement("div", { className: "wb-dialog", role: "dialog", "aria-modal": "true", "aria-label": title, style: width ? { width } : void 0 }, /* @__PURE__ */ React.createElement("h2", { className: "wb-dialog-title text-title" }, title), /* @__PURE__ */ React.createElement("div", { className: "wb-dialog-body text-ui" }, children), actions && /* @__PURE__ */ React.createElement("div", { className: "wb-dialog-actions" }, actions)));
  }
  function Sidebar({ world, search, favorites, sections = [], footer = [] }) {
    return /* @__PURE__ */ React.createElement("nav", { className: "wb-sidebar text-ui", "aria-label": world == null ? void 0 : world.label }, /* @__PURE__ */ React.createElement("div", { className: "wb-sidebar-top" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "wb-world text-ui-strong" }, /* @__PURE__ */ React.createElement("span", { className: "wb-world-name" }, world == null ? void 0 : world.name), /* @__PURE__ */ React.createElement(Icon, { name: "chevron-down" })), search && /* @__PURE__ */ React.createElement(Input, { size: "sm", icon: "search", placeholder: search.placeholder, shortcut: search.shortcut, "aria-label": search.placeholder })), /* @__PURE__ */ React.createElement("div", { className: "wb-sidebar-sections wb-scroll" }, favorites && favorites.items && favorites.items.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "wb-side-section wb-side-favorites" }, /* @__PURE__ */ React.createElement("div", { className: "wb-side-row wb-side-fav-head" }, /* @__PURE__ */ React.createElement("span", { className: "wb-side-icon" }, /* @__PURE__ */ React.createElement(Icon, { name: "star" })), /* @__PURE__ */ React.createElement("span", { className: "wb-side-label text-label" }, favorites.label)), favorites.items.map((e) => /* @__PURE__ */ React.createElement("a", { href: "#", key: e.name, className: cx("wb-side-row", "wb-side-fav", e.selected && "is-selected"), "aria-current": e.selected ? "page" : void 0 }, /* @__PURE__ */ React.createElement("span", { className: "wb-type-icon", style: { color: `var(--type-${e.type})` } }, /* @__PURE__ */ React.createElement(Icon, { name: e.type })), /* @__PURE__ */ React.createElement("span", { className: "wb-side-label" }, e.name)))), sections.map((s) => /* @__PURE__ */ React.createElement("div", { className: "wb-side-section", key: s.type }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "wb-side-row wb-side-head", "aria-expanded": !!s.expanded }, /* @__PURE__ */ React.createElement("span", { className: "wb-type-icon", style: { color: `var(--type-${s.type})` } }, /* @__PURE__ */ React.createElement(Icon, { name: s.type })), /* @__PURE__ */ React.createElement("span", { className: "wb-side-label" }, s.label), /* @__PURE__ */ React.createElement("span", { className: "wb-side-count text-caption" }, s.count)), s.expanded && (s.entries || []).map((e) => /* @__PURE__ */ React.createElement("a", { href: "#", key: e.name, className: cx("wb-side-row", "wb-side-entry", e.selected && "is-selected"), "aria-current": e.selected ? "page" : void 0 }, /* @__PURE__ */ React.createElement("span", { className: "wb-side-label" }, e.name)))))), /* @__PURE__ */ React.createElement("div", { className: "wb-sidebar-foot" }, footer.map((f) => /* @__PURE__ */ React.createElement("button", { type: "button", className: "wb-side-row", key: f.label }, /* @__PURE__ */ React.createElement("span", { className: "wb-side-icon" }, /* @__PURE__ */ React.createElement(Icon, { name: f.icon })), /* @__PURE__ */ React.createElement("span", { className: "wb-side-label" }, f.label)))));
  }
  function EntryHeader({ type, typeLabel, name, aliasesLabel, aliases = [], meta, actions }) {
    return /* @__PURE__ */ React.createElement("header", { className: "wb-entry-head" }, /* @__PURE__ */ React.createElement("div", { className: "wb-entry-head-top" }, /* @__PURE__ */ React.createElement(TypeTag, { type, label: typeLabel }), /* @__PURE__ */ React.createElement("div", { className: "wb-entry-head-actions" }, actions)), /* @__PURE__ */ React.createElement("h1", { className: "wb-entry-title text-entry-title" }, name), aliases.length > 0 && /* @__PURE__ */ React.createElement("p", { className: "wb-entry-aliases text-ui" }, /* @__PURE__ */ React.createElement("span", null, aliasesLabel), " ", aliases.join(", ")), meta && /* @__PURE__ */ React.createElement("p", { className: "wb-entry-meta text-caption" }, meta));
  }
  function FieldValue({ f }) {
    return f.kind === "reference" ? /* @__PURE__ */ React.createElement("span", { className: "wb-ref-list" }, f.refs.map((r) => /* @__PURE__ */ React.createElement(EntryLink, { key: r.name, ...r }))) : f.kind === "date" ? /* @__PURE__ */ React.createElement("span", { className: cx("wb-date", f.uncertain && "wb-date-uncertain") }, f.value) : f.kind === "number" ? /* @__PURE__ */ React.createElement("span", { className: "wb-number" }, f.value) : f.empty ? /* @__PURE__ */ React.createElement("span", { className: "wb-field-empty" }, f.value) : /* @__PURE__ */ React.createElement("span", null, f.value);
  }
  function FieldList({ title, fields = [], addLabel }) {
    return /* @__PURE__ */ React.createElement("section", { className: "wb-fields text-ui" }, title && /* @__PURE__ */ React.createElement("h2", { className: "wb-section-title text-section" }, title), /* @__PURE__ */ React.createElement("dl", { className: "wb-field-rows" }, fields.map((f) => /* @__PURE__ */ React.createElement("div", { className: "wb-field-row", key: f.label }, /* @__PURE__ */ React.createElement("dt", { className: "wb-field-name" }, f.label), /* @__PURE__ */ React.createElement("dd", { className: "wb-field-value" }, /* @__PURE__ */ React.createElement(FieldValue, { f }))))), addLabel && /* @__PURE__ */ React.createElement(Button, { variant: "ghost", size: "sm", icon: "plus", className: "wb-add-row" }, addLabel));
  }
  function RelationList({ title, groups = [], addLabel }) {
    return /* @__PURE__ */ React.createElement("section", { className: "wb-relations text-ui" }, title && /* @__PURE__ */ React.createElement("h2", { className: "wb-section-title text-section" }, title), groups.map((g) => /* @__PURE__ */ React.createElement("div", { className: "wb-rel-group", key: g.label }, /* @__PURE__ */ React.createElement("h3", { className: "wb-rel-label text-label" }, g.label), /* @__PURE__ */ React.createElement("ul", { className: "wb-rel-items" }, g.items.map((it) => /* @__PURE__ */ React.createElement("li", { className: "wb-rel-item", key: it.entry.name }, /* @__PURE__ */ React.createElement(CertaintyMark, { certainty: it.certainty, label: it.certaintyLabel, showLabel: !1 }), /* @__PURE__ */ React.createElement(EntryLink, { ...it.entry }), it.certainty && it.certainty !== "confirmed" && /* @__PURE__ */ React.createElement("span", { className: "wb-rel-cert text-caption wb-certainty-text-" + it.certainty }, it.certaintyLabel), it.span && /* @__PURE__ */ React.createElement("span", { className: cx("wb-rel-span", "text-caption", it.spanUncertain && "wb-date-uncertain") }, it.span)))))), addLabel && /* @__PURE__ */ React.createElement(Button, { variant: "ghost", size: "sm", icon: "plus", className: "wb-add-row" }, addLabel));
  }
  function highlight(text, q) {
    if (!q) return text;
    let i = text.toLowerCase().indexOf(q.toLowerCase());
    return i < 0 ? text : [text.slice(0, i), /* @__PURE__ */ React.createElement("mark", { key: "m" }, text.slice(i, i + q.length)), text.slice(i + q.length)];
  }
  function SuggestionList({ query, items = [], activeIndex = 0, createLabel, hints = [], label }) {
    return /* @__PURE__ */ React.createElement("div", { className: "wb-suggest text-ui", role: "listbox", "aria-label": label }, /* @__PURE__ */ React.createElement("ul", { className: "wb-suggest-items" }, items.map((it, i) => /* @__PURE__ */ React.createElement("li", { key: it.name, role: "option", "aria-selected": i === activeIndex, className: cx("wb-suggest-item", i === activeIndex && "is-active") }, /* @__PURE__ */ React.createElement("span", { className: "wb-type-icon", style: { color: `var(--type-${it.type})` } }, /* @__PURE__ */ React.createElement(Icon, { name: it.type })), /* @__PURE__ */ React.createElement("span", { className: "wb-suggest-name" }, highlight(it.name, it.matchedAlias ? "" : query)), it.matchedAlias && /* @__PURE__ */ React.createElement("span", { className: "wb-suggest-alias text-caption" }, highlight(it.matchedAlias, query)), /* @__PURE__ */ React.createElement("span", { className: "wb-suggest-type text-caption" }, it.typeLabel)))), createLabel && /* @__PURE__ */ React.createElement("div", { className: "wb-suggest-create", role: "option", "aria-selected": activeIndex === items.length }, /* @__PURE__ */ React.createElement("span", { className: "wb-side-icon" }, /* @__PURE__ */ React.createElement(Icon, { name: "plus" })), /* @__PURE__ */ React.createElement("span", null, createLabel)), hints.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "wb-suggest-hints text-caption" }, hints.map((h) => /* @__PURE__ */ React.createElement("span", { key: h.label, className: "wb-hint" }, h.keys.map((k) => /* @__PURE__ */ React.createElement(Keycap, { key: k }, k)), /* @__PURE__ */ React.createElement("span", null, h.label)))));
  }
  function TimeSpan({ label, dateText, range = [0, 100], start, end, startFuzz = 0, endFuzz = 0, startBound = "known", endBound = "known", point, pointKnown = !0 }) {
    let [min, max] = range, x = (v) => Math.max(0, Math.min(240, (v - min) / (max - min) * 240)), pid = "wb-hatch-" + Math.random().toString(36).slice(2, 8), parts = [];
    if (point != null)
      startFuzz && parts.push(/* @__PURE__ */ React.createElement("rect", { key: "f", className: "wb-ts-fuzz", x: x(point - startFuzz), y: "3", width: x(point + startFuzz) - x(point - startFuzz), height: "10", rx: "2", fill: `url(#${pid})` })), pointKnown && parts.push(/* @__PURE__ */ React.createElement("rect", { key: "p", className: "wb-ts-point", x: x(point) - 2, y: "1", width: "4", height: "14", rx: "2" }));
    else {
      let s0 = startBound === "open" ? 0 : x(start - startFuzz), s1 = startBound === "open" ? 0 : x(start), e1 = endBound === "open" ? 230 : x(end), e2 = endBound === "open" ? 230 : x(end + endFuzz);
      s1 > s0 && parts.push(/* @__PURE__ */ React.createElement("rect", { key: "sf", x: s0, y: "3", width: s1 - s0, height: "10", fill: `url(#${pid})`, className: "wb-ts-fuzz" })), parts.push(/* @__PURE__ */ React.createElement("rect", { key: "core", className: cx("wb-ts-core", endBound === "open" && "is-open"), x: s1, y: "3", width: Math.max(2, e1 - s1), height: "10", rx: "2" })), e2 > e1 && parts.push(/* @__PURE__ */ React.createElement("rect", { key: "ef", x: e1, y: "3", width: e2 - e1, height: "10", fill: `url(#${pid})`, className: "wb-ts-fuzz" })), startBound === "unknown" && parts.push(/* @__PURE__ */ React.createElement("line", { key: "su", className: "wb-ts-edge", x1: s0, x2: s0, y1: "0", y2: "16" })), endBound === "unknown" && parts.push(/* @__PURE__ */ React.createElement("line", { key: "eu", className: "wb-ts-edge", x1: e2, x2: e2, y1: "0", y2: "16" })), endBound === "open" && parts.push(/* @__PURE__ */ React.createElement("path", { key: "eo", className: "wb-ts-open", d: "M233 3 L239 8 L233 13" }));
    }
    return /* @__PURE__ */ React.createElement("div", { className: "wb-ts text-ui" }, /* @__PURE__ */ React.createElement("span", { className: "wb-ts-label" }, label), /* @__PURE__ */ React.createElement("svg", { className: "wb-ts-bar", width: 240, height: 16, viewBox: "0 0 240 16", "aria-hidden": "true" }, /* @__PURE__ */ React.createElement("defs", null, /* @__PURE__ */ React.createElement("pattern", { id: pid, width: "4", height: "4", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, /* @__PURE__ */ React.createElement("rect", { width: "1.5", height: "4", className: "wb-ts-hatch" }))), /* @__PURE__ */ React.createElement("line", { className: "wb-ts-axis", x1: "0", x2: 240, y1: "8", y2: "8" }), parts), /* @__PURE__ */ React.createElement("span", { className: "wb-ts-date text-caption" }, dateText));
  }
  return __toCommonJS(index_exports);
})();
window.Worldbuilding = Object.assign(window.Worldbuilding || {}, __wb);
