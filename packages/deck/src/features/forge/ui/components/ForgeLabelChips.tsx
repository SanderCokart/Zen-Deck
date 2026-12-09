import type { ForgeLabel } from "../../model/forge-labels";

/**
 * The GitHub/GitLab labels an issue or request page showed, drawn like the
 * custom tag chips on the same line, in the label's own colour. They are read
 * off the page, so they have no close key: change them on GitHub or GitLab.
 */
export function ForgeLabelChips({ labels }: { labels?: readonly ForgeLabel[] }) {
  if (!labels?.length) return null;
  return (
    <>
      {labels.map((label) => (
        <span
          key={label.name}
          class="zs-tag-chip"
          style={{ "--zs-tag-color": label.color ?? "var(--zs-ink-3)" }}
          data-testid="zen-forge-label"
          title={label.name}
        >
          <span class="min-w-0 truncate">{label.name}</span>
        </span>
      ))}
    </>
  );
}
