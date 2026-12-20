/** Real mode only: sign-in is real, the films are not. Say so on every screen that shows them. */
export function DemoCatalogueBanner() {
  return (
    <p data-testid="demo-catalogue" className="border-b border-amber/30 bg-amber/10 px-4 py-1.5 text-center text-xs text-amber">
      <strong>Demo catalogue.</strong> These titles are sample data, not real IMAXX TV content.
    </p>
  );
}
