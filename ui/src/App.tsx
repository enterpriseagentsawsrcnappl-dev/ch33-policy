import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { OverviewPage } from './pages/overview/OverviewPage';
import { ApiReferencePage } from './pages/developer/ApiReferencePage';
import { GlossaryPage } from './pages/knowledge/GlossaryPage';
import { AboutPage } from './pages/knowledge/AboutPage';
import { ToolsPage } from './pages/knowledge/ToolsPage';
import { CodeExplainerPage } from './pages/knowledge/CodeExplainerPage';
import { LearnPage } from './pages/learn/LearnPage';
import { NotFoundPage } from './pages/NotFoundPage';

/** Route table. Every left-menu item in AppShell has a route here. */
export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="reference" element={<ApiReferencePage />} />
        <Route path="kb/glossary" element={<GlossaryPage />} />
        <Route path="kb/about" element={<AboutPage />} />
        <Route path="kb/tools" element={<ToolsPage />} />
        <Route path="kb/code" element={<CodeExplainerPage />} />
        <Route path="learn" element={<LearnPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
