/* What the officer approves on the New Rules page is the firm's own data. The
   tests, the officer's files and the helper's base list use the hand-checked
   data only, so an approval can never make a test fail or hide a mistake. */
export const withoutApprovals = {
  name: "without-approvals",
  setup(b) {
    b.onLoad({ filter: /[\\/]approved-rules\.json$/ }, () => ({ contents: "[]", loader: "json" }));
  },
};

/** The helper bundles the calendar by itself. In a test it finds esbuild in this project. */
export const esbuildFromHere = {
  name: "esbuild-from-here",
  setup(b) {
    b.onResolve({ filter: /^esbuild$/ }, () => ({ path: import.meta.resolve("esbuild"), external: true }));
  },
};
