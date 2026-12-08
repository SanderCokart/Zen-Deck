import { actionIconById, type IconPart } from "@/features/actions/model/icons";
import { cn } from "@browser-deck/ui/cn";

function IconPartEl({ part }: { part: IconPart }) {
  switch (part.type) {
    case "path":
      return <path d={part.d} />;
    case "circle":
      return <circle cx={part.cx} cy={part.cy} r={part.r} />;
    case "line":
      return <line x1={part.x1} y1={part.y1} x2={part.x2} y2={part.y2} />;
    case "rect":
      return <rect x={part.x} y={part.y} width={part.width} height={part.height} rx={part.rx} />;
    case "polyline":
      return <polyline points={part.points} />;
    case "polygon":
      return <polygon points={part.points} />;
    case "ellipse":
      return <ellipse cx={part.cx} cy={part.cy} rx={part.rx} ry={part.ry} />;
  }
}

export function QuickActionIcon({ id, class: className }: { id: string; class?: string }) {
  const icon = actionIconById(id);
  return (
    <svg class={cn("zen-icon", className)} viewBox="0 0 24 24" aria-hidden="true">
      {icon.parts.map((part, index) => (
        <IconPartEl key={index} part={part} />
      ))}
    </svg>
  );
}
