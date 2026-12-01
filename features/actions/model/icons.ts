/**
 * Stroke icons for custom quick actions. Paths are Lucide-shaped (ISC) 24×24
 * viewBoxes, drawn with the shared `.zen-icon` stroke.
 */

export type IconPart =
  | { type: "path"; d: string }
  | { type: "circle"; cx: number; cy: number; r: number }
  | { type: "line"; x1: number; y1: number; x2: number; y2: number }
  | { type: "rect"; x: number; y: number; width: number; height: number; rx?: number }
  | { type: "polyline"; points: string }
  | { type: "polygon"; points: string }
  | { type: "ellipse"; cx: number; cy: number; rx: number; ry: number };

export interface ActionIcon {
  id: string;
  name: string;
  /** Extra words the picker matches, besides `name` and `id`. */
  keywords: string;
  parts: readonly IconPart[];
}

export const ACTION_ICONS: readonly ActionIcon[] = [
  {
    id: "clock",
    name: "Clock",
    keywords: "time timer hour",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "polyline", points: "12 6 12 12 16 14" },
    ],
  },
  {
    id: "timer",
    name: "Timer",
    keywords: "stopwatch countdown",
    parts: [
      { type: "line", x1: 10, y1: 2, x2: 14, y2: 2 },
      { type: "line", x1: 12, y1: 2, x2: 12, y2: 6 },
      { type: "circle", cx: 12, cy: 14, r: 8 },
    ],
  },
  {
    id: "alarm-clock",
    name: "Alarm",
    keywords: "clock wake morning",
    parts: [
      { type: "circle", cx: 12, cy: 13, r: 8 },
      { type: "path", d: "M12 9v4l2 2" },
      { type: "path", d: "M5 3 2 6" },
      { type: "path", d: "M19 3l3 3" },
      { type: "path", d: "m6.38 18.7-2.12 2.12" },
      { type: "path", d: "m17.64 18.67 2.12 2.12" },
    ],
  },
  {
    id: "hourglass",
    name: "Hourglass",
    keywords: "wait sand time",
    parts: [
      { type: "path", d: "M5 22h14" },
      { type: "path", d: "M5 2h14" },
      {
        type: "path",
        d: "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22",
      },
      { type: "path", d: "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" },
    ],
  },
  {
    id: "calendar",
    name: "Calendar",
    keywords: "date day tomorrow week",
    parts: [
      { type: "path", d: "M8 2v4" },
      { type: "path", d: "M16 2v4" },
      { type: "rect", x: 3, y: 4, width: 18, height: 18, rx: 2 },
      { type: "path", d: "M3 10h18" },
    ],
  },
  {
    id: "calendar-clock",
    name: "Calendar clock",
    keywords: "date time appointment",
    parts: [
      { type: "path", d: "M16 14v2.2l1.6 1" },
      { type: "path", d: "M16 2v4" },
      { type: "path", d: "M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5" },
      { type: "path", d: "M3 10h5" },
      { type: "path", d: "M8 2v4" },
      { type: "circle", cx: 16, cy: 16, r: 6 },
    ],
  },
  {
    id: "sun",
    name: "Sun",
    keywords: "morning day light",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 4 },
      { type: "path", d: "M12 2v2" },
      { type: "path", d: "M12 20v2" },
      { type: "path", d: "m4.93 4.93 1.41 1.41" },
      { type: "path", d: "m17.66 17.66 1.41 1.41" },
      { type: "path", d: "M2 12h2" },
      { type: "path", d: "M20 12h2" },
      { type: "path", d: "m6.34 17.66-1.41 1.41" },
      { type: "path", d: "m19.07 4.93-1.41 1.41" },
    ],
  },
  {
    id: "moon",
    name: "Moon",
    keywords: "night evening sleep",
    parts: [{ type: "path", d: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" }],
  },
  {
    id: "sunrise",
    name: "Sunrise",
    keywords: "morning dawn 7am",
    parts: [
      { type: "path", d: "M12 2v8" },
      { type: "path", d: "m4.93 10.93 1.41 1.41" },
      { type: "path", d: "M2 18h2" },
      { type: "path", d: "M20 18h2" },
      { type: "path", d: "m19.07 10.93-1.41 1.41" },
      { type: "path", d: "M22 22H2" },
      { type: "path", d: "m8 6 4-4 4 4" },
      { type: "path", d: "M16 18a4 4 0 0 0-8 0" },
    ],
  },
  {
    id: "coffee",
    name: "Coffee",
    keywords: "break mug drink",
    parts: [
      { type: "path", d: "M10 2v2" },
      { type: "path", d: "M14 2v2" },
      { type: "path", d: "M6 2v2" },
      {
        type: "path",
        d: "M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1",
      },
    ],
  },
  {
    id: "zap",
    name: "Zap",
    keywords: "lightning quick fast",
    parts: [
      {
        type: "path",
        d: "M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z",
      },
    ],
  },
  {
    id: "flame",
    name: "Flame",
    keywords: "fire hot now",
    parts: [
      {
        type: "path",
        d: "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z",
      },
    ],
  },
  {
    id: "bell",
    name: "Bell",
    keywords: "notify reminder alarm",
    parts: [
      { type: "path", d: "M10.268 21a2 2 0 0 0 3.464 0" },
      {
        type: "path",
        d: "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326",
      },
    ],
  },
  {
    id: "flag",
    name: "Flag",
    keywords: "mark status report",
    parts: [
      { type: "path", d: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" },
      { type: "line", x1: 4, y1: 22, x2: 4, y2: 15 },
    ],
  },
  {
    id: "star",
    name: "Star",
    keywords: "favourite favorite",
    parts: [
      {
        type: "path",
        d: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z",
      },
    ],
  },
  {
    id: "heart",
    name: "Heart",
    keywords: "love like",
    parts: [
      {
        type: "path",
        d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z",
      },
    ],
  },
  {
    id: "bookmark",
    name: "Bookmark",
    keywords: "save later",
    parts: [{ type: "path", d: "m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" }],
  },
  {
    id: "pin",
    name: "Pin",
    keywords: "keep stick",
    parts: [
      { type: "path", d: "M12 17v5" },
      {
        type: "path",
        d: "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z",
      },
    ],
  },
  {
    id: "copy",
    name: "Copy",
    keywords: "clipboard duplicate",
    parts: [
      { type: "rect", x: 9, y: 9, width: 13, height: 13, rx: 2 },
      { type: "path", d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" },
    ],
  },
  {
    id: "link",
    name: "Link",
    keywords: "url copy",
    parts: [
      { type: "path", d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" },
      { type: "path", d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" },
    ],
  },
  {
    id: "check",
    name: "Check",
    keywords: "done todo tick",
    parts: [{ type: "path", d: "M20 6 9 17l-5-5" }],
  },
  {
    id: "square-check",
    name: "Checkbox",
    keywords: "todo done",
    parts: [
      { type: "rect", x: 3, y: 3, width: 18, height: 18, rx: 2 },
      { type: "path", d: "m9 12 2 2 4-4" },
    ],
  },
  {
    id: "circle",
    name: "Circle",
    keywords: "status empty issue",
    parts: [{ type: "circle", cx: 12, cy: 12, r: 10 }],
  },
  {
    id: "circle-dot",
    name: "Circle dot",
    keywords: "status light issue github open",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "circle", cx: 12, cy: 12, r: 1 },
    ],
  },
  {
    id: "x",
    name: "Close",
    keywords: "close delete remove",
    parts: [
      { type: "path", d: "M18 6 6 18" },
      { type: "path", d: "m6 6 12 12" },
    ],
  },
  {
    id: "trash",
    name: "Trash",
    keywords: "delete close remove",
    parts: [
      { type: "path", d: "M3 6h18" },
      { type: "path", d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" },
      { type: "path", d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" },
    ],
  },
  {
    id: "play",
    name: "Play",
    keywords: "start go",
    parts: [{ type: "path", d: "m6 3 14 9-14 9z" }],
  },
  {
    id: "pause",
    name: "Pause",
    keywords: "stop wait",
    parts: [
      { type: "rect", x: 14, y: 4, width: 4, height: 16, rx: 1 },
      { type: "rect", x: 6, y: 4, width: 4, height: 16, rx: 1 },
    ],
  },
  {
    id: "mail",
    name: "Mail",
    keywords: "email message",
    parts: [
      { type: "path", d: "m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" },
      { type: "rect", x: 2, y: 4, width: 20, height: 16, rx: 2 },
    ],
  },
  {
    id: "phone",
    name: "Phone",
    keywords: "call",
    parts: [
      {
        type: "path",
        d: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z",
      },
    ],
  },
  {
    id: "message-square",
    name: "Message",
    keywords: "chat comment",
    parts: [{ type: "path", d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" }],
  },
  {
    id: "home",
    name: "Home",
    keywords: "house",
    parts: [
      { type: "path", d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" },
      {
        type: "path",
        d: "M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
      },
    ],
  },
  {
    id: "search",
    name: "Search",
    keywords: "find look",
    parts: [
      { type: "circle", cx: 11, cy: 11, r: 8 },
      { type: "path", d: "m21 21-4.3-4.3" },
    ],
  },
  {
    id: "folder",
    name: "Folder",
    keywords: "file group",
    parts: [
      {
        type: "path",
        d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z",
      },
    ],
  },
  {
    id: "globe",
    name: "Globe",
    keywords: "web world site",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "path", d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" },
      { type: "path", d: "M2 12h20" },
    ],
  },
  {
    id: "lock",
    name: "Lock",
    keywords: "secure private",
    parts: [
      { type: "rect", x: 3, y: 11, width: 18, height: 11, rx: 2 },
      { type: "path", d: "M7 11V7a5 5 0 0 1 10 0v4" },
    ],
  },
  {
    id: "unlock",
    name: "Unlock",
    keywords: "open",
    parts: [
      { type: "rect", x: 3, y: 11, width: 18, height: 11, rx: 2 },
      { type: "path", d: "M7 11V7a5 5 0 0 1 9.9-1" },
    ],
  },
  {
    id: "user",
    name: "User",
    keywords: "person people",
    parts: [
      { type: "circle", cx: 12, cy: 8, r: 5 },
      { type: "path", d: "M20 21a8 8 0 0 0-16 0" },
    ],
  },
  {
    id: "tag",
    name: "Tag",
    keywords: "label issue bug",
    parts: [
      {
        type: "path",
        d: "M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z",
      },
      { type: "circle", cx: 7.5, cy: 7.5, r: 0.5 },
    ],
  },
  {
    id: "plus",
    name: "Plus",
    keywords: "add new",
    parts: [
      { type: "path", d: "M5 12h14" },
      { type: "path", d: "M12 5v14" },
    ],
  },
  {
    id: "minus",
    name: "Minus",
    keywords: "remove",
    parts: [{ type: "path", d: "M5 12h14" }],
  },
  {
    id: "pencil",
    name: "Pencil",
    keywords: "edit write rename",
    parts: [
      {
        type: "path",
        d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
      },
      { type: "path", d: "m15 5 4 4" },
    ],
  },
  {
    id: "save",
    name: "Save",
    keywords: "disk download",
    parts: [
      {
        type: "path",
        d: "M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
      },
      { type: "path", d: "M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" },
      { type: "path", d: "M7 3v4a1 1 0 0 0 1 1h7" },
    ],
  },
  {
    id: "download",
    name: "Download",
    keywords: "save get",
    parts: [
      { type: "path", d: "M12 15V3" },
      { type: "path", d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" },
      { type: "path", d: "m7 10 5 5 5-5" },
    ],
  },
  {
    id: "refresh",
    name: "Refresh",
    keywords: "reload retry pipeline rerun",
    parts: [
      { type: "path", d: "M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" },
      { type: "path", d: "M3 3v5h5" },
      { type: "path", d: "M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" },
      { type: "path", d: "M16 16h5v5" },
    ],
  },
  {
    id: "eye",
    name: "Eye",
    keywords: "show view",
    parts: [
      {
        type: "path",
        d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
      },
      { type: "circle", cx: 12, cy: 12, r: 3 },
    ],
  },
  {
    id: "briefcase",
    name: "Briefcase",
    keywords: "work job",
    parts: [
      { type: "path", d: "M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" },
      { type: "rect", x: 2, y: 6, width: 20, height: 14, rx: 2 },
    ],
  },
  {
    id: "target",
    name: "Target",
    keywords: "goal aim",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "circle", cx: 12, cy: 12, r: 6 },
      { type: "circle", cx: 12, cy: 12, r: 2 },
    ],
  },
  {
    id: "gift",
    name: "Gift",
    keywords: "present",
    parts: [
      { type: "rect", x: 3, y: 8, width: 18, height: 4, rx: 1 },
      { type: "path", d: "M12 8v13" },
      { type: "path", d: "M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" },
      {
        type: "path",
        d: "M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5",
      },
    ],
  },
  {
    id: "shield",
    name: "Shield",
    keywords: "protect security",
    parts: [
      {
        type: "path",
        d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
      },
    ],
  },
  {
    id: "clipboard",
    name: "Clipboard",
    keywords: "copy list",
    parts: [
      { type: "rect", x: 8, y: 2, width: 8, height: 4, rx: 1 },
      {
        type: "path",
        d: "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2",
      },
    ],
  },
  {
    id: "list",
    name: "List",
    keywords: "todo items issue backlog",
    parts: [
      { type: "path", d: "M3 5h.01" },
      { type: "path", d: "M3 12h.01" },
      { type: "path", d: "M3 19h.01" },
      { type: "path", d: "M8 5h13" },
      { type: "path", d: "M8 12h13" },
      { type: "path", d: "M8 19h13" },
    ],
  },
  {
    id: "hash",
    name: "Hash",
    keywords: "number issue gitlab ticket",
    parts: [
      { type: "line", x1: 4, y1: 9, x2: 20, y2: 9 },
      { type: "line", x1: 4, y1: 15, x2: 20, y2: 15 },
      { type: "line", x1: 10, y1: 3, x2: 8, y2: 21 },
      { type: "line", x1: 16, y1: 3, x2: 14, y2: 21 },
    ],
  },
  {
    id: "bug",
    name: "Bug",
    keywords: "defect error issue insect",
    parts: [
      { type: "path", d: "m8 2 1.88 1.88" },
      { type: "path", d: "M14.12 3.88 16 2" },
      { type: "path", d: "M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" },
      {
        type: "path",
        d: "M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6",
      },
      { type: "path", d: "M12 20v-9" },
      { type: "path", d: "M6.53 9C4.6 8.8 3 7.1 3 5" },
      { type: "path", d: "M6 13H2" },
      { type: "path", d: "M3 21c0-2.1 1.7-3.9 3.8-4" },
      { type: "path", d: "M20.97 5c0 2.1-1.6 3.8-3.5 4" },
      { type: "path", d: "M22 13h-4" },
      { type: "path", d: "M17.2 17c2.1.1 3.8 1.9 3.8 4" },
    ],
  },
  {
    id: "workflow",
    name: "Pipeline",
    keywords: "workflow ci cd job stages gitlab github actions",
    parts: [
      { type: "rect", x: 3, y: 3, width: 8, height: 8, rx: 2 },
      { type: "path", d: "M7 11v4a2 2 0 0 0 2 2h4" },
      { type: "rect", x: 13, y: 13, width: 8, height: 8, rx: 2 },
    ],
  },
  {
    id: "git-branch",
    name: "Branch",
    keywords: "git branch pipeline",
    parts: [
      { type: "line", x1: 6, y1: 3, x2: 6, y2: 15 },
      { type: "circle", cx: 18, cy: 6, r: 3 },
      { type: "circle", cx: 6, cy: 18, r: 3 },
      { type: "path", d: "M18 9a9 9 0 0 1-9 9" },
    ],
  },
  {
    id: "git-merge",
    name: "Merge",
    keywords: "git merge request mr",
    parts: [
      { type: "circle", cx: 18, cy: 18, r: 3 },
      { type: "circle", cx: 6, cy: 6, r: 3 },
      { type: "path", d: "M6 21V9a9 9 0 0 0 9 9" },
    ],
  },
  {
    id: "git-pull-request",
    name: "Pull request",
    keywords: "git pr mr merge request review",
    parts: [
      { type: "circle", cx: 18, cy: 18, r: 3 },
      { type: "circle", cx: 6, cy: 6, r: 3 },
      { type: "path", d: "M13 6h3a2 2 0 0 1 2 2v7" },
      { type: "line", x1: 6, y1: 9, x2: 6, y2: 21 },
    ],
  },
  {
    id: "git-commit",
    name: "Commit",
    keywords: "git sha change",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 3 },
      { type: "line", x1: 3, y1: 12, x2: 9, y2: 12 },
      { type: "line", x1: 15, y1: 12, x2: 21, y2: 12 },
    ],
  },
  {
    id: "git-fork",
    name: "Fork",
    keywords: "git fork copy",
    parts: [
      { type: "circle", cx: 12, cy: 18, r: 3 },
      { type: "circle", cx: 6, cy: 6, r: 3 },
      { type: "circle", cx: 18, cy: 6, r: 3 },
      { type: "path", d: "M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9" },
      { type: "path", d: "M12 12v3" },
    ],
  },
  {
    id: "git-compare",
    name: "Compare",
    keywords: "git diff review",
    parts: [
      { type: "circle", cx: 18, cy: 18, r: 3 },
      { type: "circle", cx: 6, cy: 6, r: 3 },
      { type: "path", d: "M13 6h3a2 2 0 0 1 2 2v7" },
      { type: "path", d: "M11 18H8a2 2 0 0 1-2-2V9" },
    ],
  },
  {
    id: "kanban",
    name: "Kanban",
    keywords: "board issue columns backlog",
    parts: [
      { type: "path", d: "M6 5v11" },
      { type: "path", d: "M12 5v6" },
      { type: "path", d: "M18 5v14" },
    ],
  },
  {
    id: "ticket",
    name: "Ticket",
    keywords: "issue stub freshbooks work",
    parts: [
      {
        type: "path",
        d: "M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z",
      },
      { type: "path", d: "M13 5v2" },
      { type: "path", d: "M13 17v2" },
      { type: "path", d: "M13 11v2" },
    ],
  },
  {
    id: "circle-alert",
    name: "Alert",
    keywords: "warning issue incident",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "line", x1: 12, y1: 8, x2: 12, y2: 12 },
      { type: "line", x1: 12, y1: 16, x2: 12.01, y2: 16 },
    ],
  },
  {
    id: "triangle-alert",
    name: "Warning",
    keywords: "alert danger failed pipeline",
    parts: [
      {
        type: "path",
        d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
      },
      { type: "path", d: "M12 9v4" },
      { type: "path", d: "M12 17h.01" },
    ],
  },
  {
    id: "circle-check",
    name: "Done",
    keywords: "success passed pipeline complete",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "path", d: "m9 12 2 2 4-4" },
    ],
  },
  {
    id: "circle-x",
    name: "Failed",
    keywords: "error closed issue failed pipeline",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "path", d: "m15 9-6 6" },
      { type: "path", d: "m9 9 6 6" },
    ],
  },
  {
    id: "circle-help",
    name: "Help",
    keywords: "question unknown",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "path", d: "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" },
      { type: "path", d: "M12 17h.01" },
    ],
  },
  {
    id: "circle-play",
    name: "Run",
    keywords: "play pipeline job start",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "path", d: "m10 8 6 4-6 4z" },
    ],
  },
  {
    id: "circle-pause",
    name: "Hold",
    keywords: "pause pipeline wait",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "line", x1: 10, y1: 15, x2: 10, y2: 9 },
      { type: "line", x1: 14, y1: 15, x2: 14, y2: 9 },
    ],
  },
  {
    id: "wrench",
    name: "Wrench",
    keywords: "fix repair maintenance",
    parts: [
      {
        type: "path",
        d: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",
      },
    ],
  },
  {
    id: "rocket",
    name: "Rocket",
    keywords: "ship deploy release launch",
    parts: [
      {
        type: "path",
        d: "M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z",
      },
      {
        type: "path",
        d: "m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z",
      },
      { type: "path", d: "M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" },
      { type: "path", d: "M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" },
    ],
  },
  {
    id: "package",
    name: "Package",
    keywords: "release artifact version",
    parts: [
      {
        type: "path",
        d: "M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z",
      },
      { type: "path", d: "M12 22V12" },
      { type: "polyline", points: "3.29 7 12 12 20.71 7" },
      { type: "path", d: "m7.5 4.27 9 5.15" },
    ],
  },
  {
    id: "layers",
    name: "Layers",
    keywords: "stack stages pipeline",
    parts: [
      {
        type: "path",
        d: "M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z",
      },
      {
        type: "path",
        d: "M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12",
      },
      {
        type: "path",
        d: "M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17",
      },
    ],
  },
  {
    id: "terminal",
    name: "Terminal",
    keywords: "cli shell job log",
    parts: [
      { type: "polyline", points: "4 17 10 11 4 5" },
      { type: "line", x1: 12, y1: 19, x2: 20, y2: 19 },
    ],
  },
  {
    id: "code",
    name: "Code",
    keywords: "source develop",
    parts: [
      { type: "polyline", points: "16 18 22 12 16 6" },
      { type: "polyline", points: "8 6 2 12 8 18" },
    ],
  },
  {
    id: "file-code",
    name: "File code",
    keywords: "source snippet",
    parts: [
      { type: "path", d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l6 6v14a2 2 0 0 1-2 2z" },
      { type: "path", d: "M14 2v6h6" },
      { type: "path", d: "m10 13-2 2 2 2" },
      { type: "path", d: "m14 17 2-2-2-2" },
    ],
  },
  {
    id: "lightbulb",
    name: "Idea",
    keywords: "idea proposal feature",
    parts: [
      {
        type: "path",
        d: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5",
      },
      { type: "path", d: "M9 18h6" },
      { type: "path", d: "M10 22h4" },
    ],
  },
  {
    id: "milestone",
    name: "Milestone",
    keywords: "release goal issue",
    parts: [
      { type: "path", d: "M18 6H5a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h13l4-3.5L18 6Z" },
      { type: "path", d: "M12 13v8" },
      { type: "path", d: "M12 3v3" },
    ],
  },
  {
    id: "bot",
    name: "Bot",
    keywords: "ci robot automation",
    parts: [
      { type: "path", d: "M12 8V4H8" },
      { type: "rect", x: 4, y: 8, width: 16, height: 12, rx: 2 },
      { type: "path", d: "M2 14h2" },
      { type: "path", d: "M20 14h2" },
      { type: "path", d: "M15 13v2" },
      { type: "path", d: "M9 13v2" },
    ],
  },
  {
    id: "database",
    name: "Database",
    keywords: "data store",
    parts: [
      { type: "ellipse", cx: 12, cy: 5, rx: 9, ry: 3 },
      { type: "path", d: "M3 5V19A9 3 0 0 0 21 19V5" },
      { type: "path", d: "M3 12A9 3 0 0 0 21 12" },
    ],
  },
  {
    id: "cloud",
    name: "Cloud",
    keywords: "host deploy",
    parts: [{ type: "path", d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" }],
  },
  {
    id: "activity",
    name: "Activity",
    keywords: "status pulse pipeline health",
    parts: [
      {
        type: "path",
        d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",
      },
    ],
  },
  {
    id: "siren",
    name: "Siren",
    keywords: "incident alert oncall",
    parts: [
      { type: "path", d: "M7 18v-6a5 5 0 1 1 10 0v6" },
      { type: "path", d: "M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z" },
      { type: "path", d: "M21 12h1" },
      { type: "path", d: "M18.5 4.5 18 5" },
      { type: "path", d: "M2 12h1" },
      { type: "path", d: "M12 2v1" },
      { type: "path", d: "m4.929 4.929.707.707" },
      { type: "path", d: "M12 12v6" },
    ],
  },
  {
    id: "list-checks",
    name: "Checklist",
    keywords: "todo review qa",
    parts: [
      { type: "path", d: "m3 17 2 2 4-4" },
      { type: "path", d: "m3 7 2 2 4-4" },
      { type: "path", d: "M13 6h8" },
      { type: "path", d: "M13 12h8" },
      { type: "path", d: "M13 18h8" },
    ],
  },
  {
    id: "list-todo",
    name: "Task list",
    keywords: "todo issue tasks",
    parts: [
      { type: "rect", x: 3, y: 5, width: 6, height: 6, rx: 1 },
      { type: "path", d: "m3 17 2 2 4-4" },
      { type: "path", d: "M13 6h8" },
      { type: "path", d: "M13 12h8" },
      { type: "path", d: "M13 18h8" },
    ],
  },
  {
    id: "filter",
    name: "Filter",
    keywords: "narrow search label",
    parts: [{ type: "polygon", points: "22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" }],
  },
  {
    id: "sticky-note",
    name: "Note",
    keywords: "memo comment issue",
    parts: [
      { type: "path", d: "M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z" },
      { type: "path", d: "M15 3v4a2 2 0 0 0 2 2h4" },
    ],
  },
  {
    id: "repeat",
    name: "Repeat",
    keywords: "retry pipeline rerun loop",
    parts: [
      { type: "path", d: "m17 2 4 4-4 4" },
      { type: "path", d: "M3 11V9a4 4 0 0 1 4-4h14" },
      { type: "path", d: "m7 22-4-4 4-4" },
      { type: "path", d: "M21 13v2a4 4 0 0 1-4 4H3" },
    ],
  },
  {
    id: "ban",
    name: "Block",
    keywords: "blocked wontfix skip",
    parts: [
      { type: "circle", cx: 12, cy: 12, r: 10 },
      { type: "path", d: "m4.9 4.9 14.2 14.2" },
    ],
  },
  {
    id: "plug",
    name: "Plug",
    keywords: "hook integration",
    parts: [
      { type: "path", d: "M12 22v-5" },
      { type: "path", d: "M9 8V2" },
      { type: "path", d: "M15 8V2" },
      { type: "path", d: "M18 8v5a6 6 0 0 1-12 0V8Z" },
    ],
  },
  {
    id: "wifi",
    name: "Wifi",
    keywords: "network host",
    parts: [
      { type: "path", d: "M12 20h.01" },
      { type: "path", d: "M2 8.82a15 15 0 0 1 20 0" },
      { type: "path", d: "M5 12.859a10 10 0 0 1 14 0" },
      { type: "path", d: "M8.5 16.429a5 5 0 0 1 7 0" },
    ],
  },
  {
    id: "calendar-check",
    name: "Calendar check",
    keywords: "due date done tomorrow",
    parts: [
      { type: "path", d: "M8 2v4" },
      { type: "path", d: "M16 2v4" },
      { type: "rect", x: 3, y: 4, width: 18, height: 18, rx: 2 },
      { type: "path", d: "M3 10h18" },
      { type: "path", d: "m9 16 2 2 4-4" },
    ],
  },
];

export const DEFAULT_ACTION_ICON_ID = "clock";

const ICON_BY_ID = new Map(ACTION_ICONS.map((icon) => [icon.id, icon]));

export function actionIconById(id: string): ActionIcon {
  return ICON_BY_ID.get(id) ?? ICON_BY_ID.get(DEFAULT_ACTION_ICON_ID)!;
}

export function isActionIconId(id: string): boolean {
  return ICON_BY_ID.has(id);
}

/** Icons whose id, name or keywords contain every word in `query`. */
export function searchActionIcons(query: string): readonly ActionIcon[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ACTION_ICONS;
  return ACTION_ICONS.filter((icon) => {
    const haystack = `${icon.id} ${icon.name} ${icon.keywords}`.toLocaleLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
