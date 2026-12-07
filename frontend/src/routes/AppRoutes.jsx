import { Route, Routes } from 'react-router-dom'
import AdminLayout from '../layouts/AdminLayout.jsx'
import CitizenLayout from '../layouts/CitizenLayout.jsx'
import OfficerLayout from '../layouts/OfficerLayout.jsx'
import PublicLayout from '../layouts/PublicLayout.jsx'
import ChangePasswordPage from '../pages/auth/ChangePasswordPage.jsx'
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage.jsx'
import LoginPage from '../pages/auth/LoginPage.jsx'
import RegisterPage from '../pages/auth/RegisterPage.jsx'
import AdminDashboard from '../pages/admin/AdminDashboard.jsx'
import AdminComplaintsPage from '../pages/admin/AdminComplaintsPage.jsx'
import AdminComplaintDetailPage from '../pages/admin/AdminComplaintDetailPage.jsx'
import AdminAssetsPage from '../pages/admin/AdminAssetsPage.jsx'
import AdminParkingZonesPage from '../pages/admin/AdminParkingZonesPage.jsx'
import AdminOptimizationPage from '../pages/admin/AdminOptimizationPage.jsx'
import AdminAnalyticsPage from '../pages/admin/AdminAnalyticsPage.jsx'
import AdminUsersPage from '../pages/admin/AdminUsersPage.jsx'
import AdminOfficersPage from '../pages/admin/AdminOfficersPage.jsx'
import AdminDepartmentsPage from '../pages/admin/AdminDepartmentsPage.jsx'
import AdminEscalationsPage from '../pages/admin/AdminEscalationsPage.jsx'
import AdminAiPage from '../pages/admin/AdminAiPage.jsx'
import AdminAuditPage from '../pages/admin/AdminAuditPage.jsx'
import CityGisPage from '../pages/gis/CityGisPage.jsx'
import CitizenDashboard from '../pages/citizen/CitizenDashboard.jsx'
import ComplaintsPage from '../pages/citizen/ComplaintsPage.jsx'
import ComplaintDetailPage from '../pages/citizen/ComplaintDetailPage.jsx'
import NewComplaintPage from '../pages/citizen/NewComplaintPage.jsx'
import NotificationsPage from '../pages/citizen/NotificationsPage.jsx'
import StreetLightsPage from '../pages/citizen/StreetLightsPage.jsx'
import GardensPage from '../pages/citizen/GardensPage.jsx'
import ParkingPage from '../pages/citizen/ParkingPage.jsx'
import SafetyPage from '../pages/citizen/SafetyPage.jsx'
import SafetyConsolePage from '../pages/safety/SafetyConsolePage.jsx'
import OfficerDashboard from '../pages/officer/OfficerDashboard.jsx'
import OfficerTasksPage from '../pages/officer/OfficerTasksPage.jsx'
import OfficerTaskDetailPage from '../pages/officer/OfficerTaskDetailPage.jsx'
import OfficerHistoryPage from '../pages/officer/OfficerHistoryPage.jsx'
import LandingPage from '../pages/public/LandingPage.jsx'
import PlaceholderPage, { DynamicAdminPlaceholder } from '../pages/PlaceholderPage.jsx'
import { AdminRoute, AnyRoleRoute, CitizenRoute, OfficerRoute } from './RoleRoute.jsx'

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      <Route element={<AnyRoleRoute />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />
      </Route>

      <Route element={<CitizenRoute />}>
        <Route element={<CitizenLayout />}>
          <Route path="/citizen" element={<CitizenDashboard />} />
          <Route path="/citizen/complaints" element={<ComplaintsPage />} />
          <Route path="/citizen/complaints/new" element={<NewComplaintPage />} />
          <Route
            path="/citizen/complaints/:complaintId"
            element={<ComplaintDetailPage />}
          />
          <Route path="/citizen/street-lights" element={<StreetLightsPage />} />
          <Route path="/citizen/gardens" element={<GardensPage />} />
          <Route path="/citizen/parking" element={<ParkingPage />} />
          <Route path="/citizen/safety" element={<SafetyPage />} />
          <Route path="/citizen/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route element={<OfficerRoute />}>
        <Route element={<OfficerLayout />}>
          <Route path="/officer" element={<OfficerDashboard />} />
          <Route path="/officer/tasks" element={<OfficerTasksPage />} />
          <Route
            path="/officer/tasks/:complaintId"
            element={<OfficerTaskDetailPage />}
          />
          <Route path="/officer/safety" element={<SafetyConsolePage />} />
          <Route path="/officer/map" element={<CityGisPage />} />
          <Route path="/officer/history" element={<OfficerHistoryPage />} />
        </Route>
      </Route>

      <Route element={<AdminRoute />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/complaints" element={<AdminComplaintsPage />} />
          <Route
            path="/admin/complaints/:complaintId"
            element={<AdminComplaintDetailPage />}
          />
          <Route path="/admin/assets" element={<AdminAssetsPage />} />
          <Route path="/admin/parking-zones" element={<AdminParkingZonesPage />} />
          <Route path="/admin/map" element={<CityGisPage />} />
          <Route path="/admin/safety" element={<SafetyConsolePage />} />
          <Route path="/admin/optimization" element={<AdminOptimizationPage />} />
          <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/officers" element={<AdminOfficersPage />} />
          <Route path="/admin/departments" element={<AdminDepartmentsPage />} />
          <Route path="/admin/escalations" element={<AdminEscalationsPage />} />
          <Route path="/admin/ai" element={<AdminAiPage />} />
          <Route path="/admin/audit" element={<AdminAuditPage />} />
          <Route path="/admin/:section" element={<DynamicAdminPlaceholder />} />
        </Route>
      </Route>

      <Route
        path="/forbidden"
        element={
          <PlaceholderPage
            title="Access denied"
            description="Your account does not have permission to view that page."
          />
        }
      />
      <Route
        path="*"
        element={
          <PlaceholderPage
            title="Page not found"
            description="The requested route does not exist."
          />
        }
      />
    </Routes>
  )
}
