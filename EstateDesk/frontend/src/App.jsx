import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminRoute } from './components/AdminRoute';
import { Footer } from './components/Footer';
import { LoadingSpinner } from './components/LoadingSpinner';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { CompareProvider } from './context/CompareContext';
import { ShortlistProvider } from './context/ShortlistContext';
import { ToastProvider } from './context/ToastContext';
import { HomePage } from './pages/HomePage';

const PropertiesPage = lazy(() =>
  import('./pages/PropertiesPage').then((m) => ({ default: m.PropertiesPage }))
);
const PropertyDetailsPage = lazy(() =>
  import('./pages/PropertyDetailsPage').then((m) => ({ default: m.PropertyDetailsPage }))
);
const ShortlistPage = lazy(() =>
  import('./pages/ShortlistPage').then((m) => ({ default: m.ShortlistPage }))
);
const ComparePage = lazy(() =>
  import('./pages/ComparePage').then((m) => ({ default: m.ComparePage }))
);
const EmiCalculatorPage = lazy(() =>
  import('./pages/EmiCalculatorPage').then((m) => ({ default: m.EmiCalculatorPage }))
);
const EnquiriesPage = lazy(() =>
  import('./pages/EnquiriesPage').then((m) => ({ default: m.EnquiriesPage }))
);
const SubmitPropertyPage = lazy(() =>
  import('./pages/SubmitPropertyPage').then((m) => ({ default: m.SubmitPropertyPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const UserDashboardPage = lazy(() =>
  import('./pages/UserDashboardPage').then((m) => ({ default: m.UserDashboardPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const ImportManagementPage = lazy(() =>
  import('./pages/admin/ImportManagementPage').then((m) => ({ default: m.ImportManagementPage }))
);
const AddPropertyPage = lazy(() =>
  import('./pages/AddPropertyPage').then((m) => ({ default: m.AddPropertyPage }))
);
const EditPropertyPage = lazy(() =>
  import('./pages/EditPropertyPage').then((m) => ({ default: m.EditPropertyPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ShortlistProvider>
          <CompareProvider>
            <BrowserRouter>
              <div className="flex min-h-screen flex-col bg-[#F8F6F1] text-[#181A1C]">
                <Navbar />
                <main className="flex-1">
                  <RouteErrorBoundary>
                    <Suspense fallback={<LoadingSpinner label="Loading page..." fullScreen />}>
                      <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/properties" element={<PropertiesPage />} />
                      <Route
                        path="/properties/new"
                        element={
                          <ProtectedRoute>
                            <SubmitPropertyPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/properties/:id/edit"
                        element={
                          <ProtectedRoute>
                            <EditPropertyPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route path="/properties/:id" element={<PropertyDetailsPage />} />
                      <Route path="/shortlist" element={<ShortlistPage />} />
                      <Route path="/compare" element={<ComparePage />} />
                      <Route path="/emi-calculator" element={<EmiCalculatorPage />} />
                      <Route
                        path="/enquiries"
                        element={
                          <ProtectedRoute>
                            <EnquiriesPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route path="/register" element={<RegisterPage />} />
                      <Route path="/login" element={<LoginPage />} />

                      <Route
                        path="/dashboard"
                        element={
                          <ProtectedRoute>
                            <UserDashboardPage />
                          </ProtectedRoute>
                        }
                      />

                      <Route
                        path="/admin"
                        element={
                          <AdminRoute>
                            <AdminDashboardPage />
                          </AdminRoute>
                        }
                      />
                      <Route
                        path="/admin/imports"
                        element={
                          <AdminRoute>
                            <ImportManagementPage />
                          </AdminRoute>
                        }
                      />
                      <Route
                        path="/admin/properties/new"
                        element={
                          <AdminRoute>
                            <AddPropertyPage />
                          </AdminRoute>
                        }
                      />
                      <Route
                        path="/admin/properties/:id/edit"
                        element={
                          <AdminRoute>
                            <EditPropertyPage />
                          </AdminRoute>
                        }
                      />

                      <Route path="*" element={<NotFoundPage />} />
                      </Routes>
                    </Suspense>
                  </RouteErrorBoundary>
                </main>
                <Footer />
              </div>
            </BrowserRouter>
          </CompareProvider>
        </ShortlistProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
