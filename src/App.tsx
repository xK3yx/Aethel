import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Library } from './pages/Library';
import { Reader } from './pages/Reader';
import { useApplyTheme } from './theme/useApplyTheme';
// Dev-only harnesses (AETHEL_SPEC.md Phase 2/4 verification). Only referenced
// behind `import.meta.env.DEV` below, so Vite's prod build statically folds
// that condition to false and tree-shakes these modules out of dist/.
import { DevParseTest } from './pages/DevParseTest';
import { DevTtsTest } from './pages/DevTtsTest';

function App() {
  useApplyTheme();

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Library />} />
          <Route path="/read/:bookId" element={<Reader />} />
          {import.meta.env.DEV && <Route path="/dev/parse-test" element={<DevParseTest />} />}
          {import.meta.env.DEV && <Route path="/dev/tts-test" element={<DevTtsTest />} />}
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
