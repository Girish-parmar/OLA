/** Decoration for wide screens: an exercise book waiting for a name. */
export function BlankBook() {
  return (
    <div aria-hidden className="relative hidden h-72 w-56 lg:block">
      <div className="ruled-lines absolute inset-0 translate-x-6 rotate-6 rounded-card border border-line bg-surface" />
      <div className="absolute inset-0 -rotate-3 rounded-card border-l-16 border-l-label-ink/40 bg-cover-teal p-6">
        <div className="grid h-28 content-evenly rounded-control bg-label p-4 outline-1 -outline-offset-6 outline-label-ink/25">
          <span className="border-b border-label-ink/40" />
          <span className="border-b border-label-ink/40" />
          <span className="w-1/2 border-b border-label-ink/40" />
        </div>
      </div>
    </div>
  );
}
