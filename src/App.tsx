import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ColonyProvider } from "@/context/ColonyContext";
import PWAStatus from "@/components/PWAStatus";
import { ProtectedRoute } from "@/components/ProtectedRoute";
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
        <PWAStatus />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/get-started" element={<GetStarted />} />
            <Route path="/pending-approval" element={<PendingApproval />} />
            <Route path="/dashboard" element={<ProtectedRoute allowedRoles={["resident", "committee", "treasurer"]}><ResidentDashboard /></ProtectedRoute>} />
            <Route path="/secretary" element={<ProtectedRoute allowedRoles={["committee", "treasurer"]}><SecretaryDashboard /></ProtectedRoute>} />
            <Route path="/ledger" element={<ProtectedRoute requiredPermission="view_finances"><Ledger /></ProtectedRoute>} />
            <Route path="/invoices" element={<ProtectedRoute requiredPermission="view_finances"><Invoices /></ProtectedRoute>} />
            <Route path="/invoice/:id" element={<ProtectedRoute requiredPermission="view_finances"><InvoiceDetail /></ProtectedRoute>} />
            <Route path="/payments" element={<ProtectedRoute requiredPermission="view_finances"><Payments /></ProtectedRoute>} />
            <Route path="/payment/:id" element={<ProtectedRoute requiredPermission="view_finances"><PaymentCheckout /></ProtectedRoute>} />
            <Route path="/add-expense" element={<ProtectedRoute requiredPermission="add_expense"><AddExpense /></ProtectedRoute>} />
            <Route path="/announcements" element={<ProtectedRoute allowedRoles={["resident", "committee", "treasurer"]}><Announcements /></ProtectedRoute>} />
            <Route path="/complaints" element={<ProtectedRoute allowedRoles={["resident", "committee", "treasurer"]}><Complaints /></ProtectedRoute>} />
            <Route path="/donations" element={<ProtectedRoute allowedRoles={["resident", "committee", "treasurer"]}><Donations /></ProtectedRoute>} />
            <Route path="/visitors" element={<ProtectedRoute><VisitorManagement /></ProtectedRoute>} />
            <Route path="/events" element={<ProtectedRoute allowedRoles={["resident", "committee", "treasurer"]}><Events /></ProtectedRoute>} />
            <Route path="/polls" element={<ProtectedRoute allowedRoles={["resident", "committee", "treasurer"]}><Polls /></ProtectedRoute>} />
            <Route path="/meetings" element={<ProtectedRoute allowedRoles={["resident", "committee", "treasurer"]}><Meetings /></ProtectedRoute>} />
            <Route path="/documents" element={<ProtectedRoute allowedRoles={["resident", "committee", "treasurer"]}><DocumentVault /></ProtectedRoute>} />
            <Route path="/residents" element={<ProtectedRoute requiredPermission="manage_residents"><ManageResidents /></ProtectedRoute>} />
            <Route path="/reports" element={<ProtectedRoute requiredPermission="view_finances"><Reports /></ProtectedRoute>} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </ColonyProvider>
  </QueryClientProvider>
);

export default App;
