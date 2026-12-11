import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider } from "./context/AppContext";
import { AuthGate } from "./components/AuthGate";
import { AppShell } from "./components/AppShell";
import { QuotesPage } from "./pages/QuotesPage";
import { QuoteFormPage } from "./pages/QuoteFormPage";
import { QuoteDetailPage } from "./pages/QuoteDetailPage";
import { QuoteDocumentPage } from "./pages/QuoteDocumentPage";
import { ProfitCalculatorPage } from "./pages/ProfitCalculatorPage";
import { DataManagementPage } from "./pages/DataManagementPage";
import { CircuitsPage } from "./pages/CircuitsPage";
import { CircuitFormPage } from "./pages/CircuitFormPage";
import { CircuitDetailPage } from "./pages/CircuitDetailPage";
import { CustomerDetailPage } from "./pages/CustomerDetailPage";
import { RevenueSettlementPage } from "./pages/RevenueSettlementPage";
export default function App() {
  return (
    <AuthGate>
      <HashRouter>
        <AppProvider>
          <AppShell>
            <Routes>
              <Route path="/quotes" element={<QuotesPage />} />
              <Route path="/quotes/new" element={<QuoteFormPage />} />
              <Route path="/quotes/:id" element={<QuoteDetailPage />} />
              <Route path="/quotes/:id/edit" element={<QuoteFormPage />} />
              <Route
                path="/quotes/:id/documents/:version"
                element={<QuoteDocumentPage />}
              />
              <Route path="/simulator" element={<ProfitCalculatorPage />} />
              <Route path="/circuits" element={<CircuitsPage />} />
              <Route path="/circuits/new" element={<CircuitFormPage />} />
              <Route path="/circuits/:id" element={<CircuitDetailPage />} />
              <Route path="/circuits/:id/edit" element={<CircuitFormPage />} />
              <Route path="/revenue" element={<RevenueSettlementPage />} />
              <Route path="/customers/:id" element={<CustomerDetailPage />} />
              <Route path="/data" element={<DataManagementPage />} />
              {/* 첫 화면과 없는 주소는 견적 목록으로 보낸다 */}
              <Route path="*" element={<Navigate to="/quotes" replace />} />
            </Routes>
          </AppShell>
        </AppProvider>
      </HashRouter>
    </AuthGate>
  );
}
