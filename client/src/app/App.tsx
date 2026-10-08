import { Routes, Route } from 'react-router-dom';
import { Layout } from '../components/common/Layout';
import { ReportProvider } from '../context/ReportContext';
import { HomePage } from '../pages/HomePage';
import { CapturePage } from '../pages/CapturePage';
import { LocationPage } from '../pages/LocationPage';
import { AnalysisPage } from '../pages/AnalysisPage';
import { RoutingPage } from '../pages/RoutingPage';
import { ComplaintPage } from '../pages/ComplaintPage';
import { HandoffPage } from '../pages/HandoffPage';
import { ReferencePage } from '../pages/ReferencePage';
import { HistoryPage } from '../pages/HistoryPage';
import { SourcesPage } from '../pages/SourcesPage';
import { NotFoundPage } from '../pages/NotFoundPage';

/**
 * App router with ReportProvider context.
 */
export default function App() {
  return (
    <ReportProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/capture" element={<CapturePage />} />
          <Route path="/location" element={<LocationPage />} />
          <Route path="/analysis" element={<AnalysisPage />} />
          <Route path="/routing" element={<RoutingPage />} />
          <Route path="/complaint" element={<ComplaintPage />} />
          <Route path="/handoff" element={<HandoffPage />} />
          <Route path="/reference" element={<ReferencePage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/sources" element={<SourcesPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Layout>
    </ReportProvider>
  );
}
