import { cn } from "@browser-deck/ui/cn";

/** A tab's favicon, or a neutral square when it has none. */
export function Favicon({ src, class: className }: { src?: string; class?: string }) {
  return src ? (
    <img src={src} class={cn("size-4 shrink-0", className)} alt="" />
  ) : (
    <span class={cn("size-4 shrink-0 rounded bg-zinc-600", className)} />
  );
}
