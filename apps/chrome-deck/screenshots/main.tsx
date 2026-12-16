import { render } from "preact";
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import {
  createSearchSessionCache,
  SearchApp,
} from "@browser-deck/deck/features/search/ui/SearchApp";
import {
  CHROME_SEARCH_INTERACTION,
  CHROME_SETTINGS_CAPABILITIES,
} from "@browser-deck/deck/features/settings/model/complexity";
import { DisplaySettingsApp } from "@browser-deck/deck/features/settings/ui/DisplaySettingsApp";
import type { SearchLayout } from "@browser-deck/deck/features/search/ui/types";
import { TimerPopup } from "@browser-deck/deck/features/timers/ui/TimerPopup";
import type { OmnibarView } from "@browser-deck/deck/shared/messaging/protocol";
import { TabSidebar } from "@/features/sidebar/ui/TabSidebar";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import { installBrowserMock } from "@/screenshots/browser-mock";
import { displaySettingsFor, sceneFromSearch } from "@/screenshots/scenes";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";
import "@/features/sidebar/ui/sidebar.css";
import "@/screenshots/harness.css";

const scene = sceneFromSearch(window.location.search);
installBrowserMock(displaySettingsFor(scene, window.location.search), {
  missingShortcuts: scene.missingShortcuts,
});
document.documentElement.dataset.harnessScene = scene.id;

type FakeTab = { title: string; color: string; letter: string };

const DEFAULT_TABS: FakeTab[] = [
  { title: "Mail — Inbox", color: "#ea4335", letter: "M" },
  { title: "Improve tab search", color: "#3b82f6", letter: "I" },
  { title: "Architecture guide", color: "#22c55e", letter: "A" },
];

function LockIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
      style={{ flex: "none" }}
    >
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function DeckGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M3 9h18M9 21V9" />
    </svg>
  );
}

function PuzzleGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <path d="M9 3h6v5a2.5 2.5 0 1 0 0 5v8H9V4a2.5 2.5 0 1 0 0-5z" transform="rotate(90 12 12)" />
    </svg>
  );
}

/** A fake page behind the surface, so a shot reads as Chrome, not a bare page. */
function Article() {
  return (
    <div class="ccd-article" aria-hidden="true">
      <h1 class="ccd-h1">Architecture guide</h1>
      <p class="ccd-sub">How the deck is put together, and where each piece lives.</p>
      <div class="ccd-line" style={{ width: "100%" }} />
      <div class="ccd-line" style={{ width: "92%" }} />
      <div class="ccd-line" style={{ width: "97%" }} />
      <div class="ccd-line" style={{ width: "84%" }} />
      <h2 class="ccd-h2">The tab model</h2>
      <div class="ccd-line" style={{ width: "95%" }} />
      <div class="ccd-line" style={{ width: "88%" }} />
      <div class="ccd-code">
        <div class="ccd-line" style={{ width: "62%" }} />
        <div class="ccd-line" style={{ width: "81%" }} />
        <div class="ccd-line" style={{ width: "47%" }} />
      </div>
      <div class="ccd-line" style={{ width: "93%" }} />
      <div class="ccd-line" style={{ width: "79%" }} />
    </div>
  );
}

function FakeChrome({
  children,
  tabs = DEFAULT_TABS,
  activeTitle = "Architecture guide",
  address = "docs.example.com/zen-deck/architecture",
  extensionActive = false,
}: {
  children: ComponentChildren;
  tabs?: FakeTab[];
  activeTitle?: string;
  address?: string;
  extensionActive?: boolean;
}) {
  return (
    <div class="ccd">
      <div class="ccd-tabs">
        {tabs.map((tab) => (
          <span
            key={tab.title}
            class="ccd-tab"
            data-active={tab.title === activeTitle || undefined}
            data-harness-tab
          >
            <span class="ccd-tab-icon" style={{ background: tab.color }}>
              {tab.letter}
            </span>
            <span class="ccd-tab-title">{tab.title}</span>
            <span class="ccd-tab-x">✕</span>
          </span>
        ))}
        <span class="ccd-plus">+</span>
        <span class="ccd-win" aria-hidden="true">
          <span>—</span>
          <span>▢</span>
          <span>✕</span>
        </span>
      </div>
      <div class="ccd-toolbar">
        <span class="ccd-nav">←</span>
        <span class="ccd-nav">→</span>
        <span class="ccd-nav">⟳</span>
        <span class="ccd-address">
          <LockIcon />
          <span>{address}</span>
        </span>
        <span class="ccd-tools" title="Extensions">
          <PuzzleGlyph />
        </span>
        <span class="ccd-tools" data-active={extensionActive || undefined} title="Chrome Deck">
          <DeckGlyph />
        </span>
        <span class="ccd-avatar" aria-hidden="true" />
      </div>
      <div class="ccd-body">{children}</div>
    </div>
  );
}

function OverlaySearch({
  layout,
  initialView,
}: {
  layout: SearchLayout;
  initialView?: OmnibarView;
}) {
  const [generation, setGeneration] = useState(0);
  return (
    <SearchApp
      key={generation}
      onClose={() => setGeneration((n) => n + 1)}
      pageJump={5}
      layout={layout}
      initialView={initialView}
      cache={createSearchSessionCache()}
      reveal={1}
      settingsCapabilities={CHROME_SETTINGS_CAPABILITIES}
      searchInteraction={CHROME_SEARCH_INTERACTION}
      {...(scene.missingShortcuts ? { requiredShortcuts: CHROME_REQUIRED_SHORTCUTS } : {})}
      playOpenTransitionSound={false}
    />
  );
}

function HarnessApp() {
  if (scene.surface === "settings") {
    // The same mount as entrypoints/settings (features/settings/ui/mount).
    return (
      <DisplaySettingsApp
        productName="Chrome Deck"
        wipeHint="Clears this extension's storage. Uninstalling does not, so onboarding would not run again."
        capabilities={CHROME_SETTINGS_CAPABILITIES}
      />
    );
  }
  if (scene.surface === "timer") {
    return (
      <FakeChrome>
        <div class="ccd-page">
          <div style={{ display: "flex", height: "100%", justifyContent: "flex-end", padding: "24px" }}>
            <div
              style={{
                // The real timer popup window is 920x720 (timers/background/popup).
                width: "920px",
                height: "720px",
                overflow: "hidden",
                borderRadius: "12px",
                border: "1px solid var(--ccd-line)",
                boxShadow: "0 18px 50px rgb(0 0 0 / 35%)",
              }}
              data-harness-card
            >
              <TimerPopup tabId={1} onClose={() => undefined} />
            </div>
          </div>
        </div>
      </FakeChrome>
    );
  }
  if (scene.surface === "sidebar") {
    return (
      <FakeChrome extensionActive>
        <div class="ccd-page">
          <Article />
        </div>
        <aside class="ccd-sidepanel" data-harness-sidebar>
          <TabSidebar />
        </aside>
      </FakeChrome>
    );
  }

  const layout = scene.layout ?? "overlay";
  const search = <OverlaySearch layout={layout} initialView={scene.initialView} />;
  if (layout === "popup") {
    return (
      <FakeChrome extensionActive>
        <div class="ccd-page">
          <Article />
          <div class="ccd-popup" data-harness-popup>
            {search}
          </div>
        </div>
      </FakeChrome>
    );
  }
  if (layout === "newtab") {
    return (
      <FakeChrome
        tabs={[{ title: "New Tab", color: "#5f6368", letter: "N" }]}
        activeTitle="New Tab"
        address="Search Google or type a URL"
      >
        <div class="ccd-page">{search}</div>
      </FakeChrome>
    );
  }

  return (
    <FakeChrome>
      <div class="ccd-page">
        <Article />
        <div class="ccd-overlaywrap">{search}</div>
      </div>
    </FakeChrome>
  );
}

const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing screenshot harness mount.");
}

render(<HarnessApp />, root);
