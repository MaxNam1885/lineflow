import { HashRouter, Route, Routes } from "react-router-dom";
import { AppProvider } from "./context/AppContext";
import { AuthGate } from "./components/AuthGate";
import { AppShell } from "./components/AppShell";
import { DashboardPage } from "./pages/DashboardPage";
import { QuotesPage } from "./pages/QuotesPage";
import { QuoteFormPage } from "./pages/QuoteFormPage";
import { QuoteDetailPage } from "./pages/QuoteDetailPage";
import { ProfitCalculatorPage } from "./pages/ProfitCalculatorPage";
import { DataManagementPage } from "./pages/DataManagementPage";
import { TrackingPage } from "./pages/TrackingPage";
import { CircuitsPage } from "./pages/CircuitsPage";
import { CircuitFormPage } from "./pages/CircuitFormPage";
import { CircuitDetailPage } from "./pages/CircuitDetailPage";
import { CustomerDetailPage } from "./pages/CustomerDetailPage";
import { PipelinePage } from "./pages/PipelinePage";
import { QuoteAnalysisPage } from "./pages/QuoteAnalysisPage";
import { SurveyPage } from "./pages/SurveyPage";
import { SettlementPage } from "./pages/SettlementPage";
import { RevenueSettlementPage } from "./pages/RevenueSettlementPage";
import { TechRequestsPage } from "./pages/TechRequestsPage";
export default function App() {
  return (
    <AuthGate>
      <HashRouter>
        <AppProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/quotes" element={<QuotesPage />} />
              <Route path="/quotes/new" element={<QuoteFormPage />} />
              <Route path="/quotes/:id" element={<QuoteDetailPage />} />
              <Route path="/quotes/:id/edit" element={<QuoteFormPage />} />
              <Route path="/simulator" element={<ProfitCalculatorPage />} />
              <Route path="/data" element={<DataManagementPage />} />
              <Route path="/pipeline" element={<PipelinePage />} />
              <Route path="/quote-analysis" element={<QuoteAnalysisPage />} />
              <Route path="/surveys" element={<SurveyPage />} />
              <Route path="/tracking" element={<TrackingPage />} />
              <Route path="/circuits" element={<CircuitsPage />} />
              <Route path="/circuits/new" element={<CircuitFormPage />} />
              <Route path="/circuits/:id" element={<CircuitDetailPage />} />
              <Route path="/circuits/:id/edit" element={<CircuitFormPage />} />
              <Route path="/settlements" element={<SettlementPage />} />
              <Route path="/revenue" element={<RevenueSettlementPage />} />
              <Route path="/tech-requests" element={<TechRequestsPage />} />
              <Route path="/customers/:id" element={<CustomerDetailPage />} />
            </Routes>
          </AppShell>
        </AppProvider>
      </HashRouter>
    </AuthGate>
  );
}
