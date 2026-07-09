import { lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Library } from './pages/Library';
import { Reader } from './pages/Reader';
import { useApplyTheme } from './theme/useApplyTheme';

// Dev-only harnesses (AETHEL_SPEC.md Phase 2/4 verification). Lazy-loaded
// (not a static top-level import) so the `import()` call itself sits behind
// `import.meta.env.DEV`, which Vite's prod build statically folds to `false`
// — Rollup can then actually eliminate these modules (and their heavy
// pdfjs-dist/epubjs dependencies) from the production bundle. A plain
// conditional `{DEV && <StaticallyImportedComponent />}` does NOT achieve
// this: the static import at the top of the file still pulls the module
// (and its dependencies) into the bundle graph regardless of whether the
// JSX ever renders — verified via a rollup INEFFECTIVE_DYNAMIC_IMPORT
// warning surfaced from this exact mistake during Phase 8 polish.
const DevParseTest = import.meta.env.DEV
  ? lazy(() => import('./pages/DevParseTest').then((m) => ({ default: m.DevParseTest })))
  : null;
const DevTtsTest = import.meta.env.DEV
  ? lazy(() => import('./pages/DevTtsTest').then((m) => ({ default: m.DevTtsTest })))
  : null;

function App() {
  useApplyTheme();

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Library />} />
          <Route path="/read/:bookId" element={<Reader />} />
          {DevParseTest && <Route path="/dev/parse-test" element={<DevParseTest />} />}
          {DevTtsTest && <Route path="/dev/tts-test" element={<DevTtsTest />} />}
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
