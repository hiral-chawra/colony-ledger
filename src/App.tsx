import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ColonyProvider } from "@/context/ColonyContext";
import Index from "./pages/Index";
import Login from "./pages/Login";
import GetStarted from "./pages/GetStarted";
import PendingApproval from "./pages/PendingApproval";
import ResidentDashboard from "./pages/ResidentDashboard";
import SecretaryDashboard from "./pages/SecretaryDashboard";
import Ledger from "./pages/Ledger";
import Invoices from "./pages/Invoices";
import InvoiceDetail from "./pages/InvoiceDetail";
import Payments from "./pages/Payments";
import PaymentCheckout from "./pages/PaymentCheckout";
import AddExpense from "./pages/AddExpense";
import Announcements from "./pages/Announcements";
import Complaints from "./pages/Complaints";
import Donations from "./pages/Donations";
import VisitorManagement from "./pages/VisitorManagement";
import Events from "./pages/Events";
import Polls from "./pages/Polls";
import Meetings from "./pages/Meetings";
import DocumentVault from "./pages/DocumentVault";
import ManageResidents from "./pages/ManageResidents";
import Reports from "./pages/Reports";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ColonyProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/get-started" element={<GetStarted />} />
            <Route path="/pending-approval" element={<PendingApproval />} />
            <Route path="/dashboard" element={<ResidentDashboard />} />
            <Route path="/secretary" element={<SecretaryDashboard />} />
            <Route path="/ledger" element={<Ledger />} />
            <Route path="/invoices" element={<Invoices />} />
            <Route path="/invoice/:id" element={<InvoiceDetail />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/payment/:id" element={<PaymentCheckout />} />
            <Route path="/add-expense" element={<AddExpense />} />
            <Route path="/announcements" element={<Announcements />} />
            <Route path="/complaints" element={<Complaints />} />
            <Route path="/donations" element={<Donations />} />
            <Route path="/visitors" element={<VisitorManagement />} />
            <Route path="/events" element={<Events />} />
            <Route path="/polls" element={<Polls />} />
            <Route path="/meetings" element={<Meetings />} />
            <Route path="/documents" element={<DocumentVault />} />
            <Route path="/residents" element={<ManageResidents />} />
            <Route path="/reports" element={<Reports />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </ColonyProvider>
  </QueryClientProvider>
);

export default App;
