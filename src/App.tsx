import type { SessionUser } from "@/lib/session";
import { canVisitRolePath, homeForRole } from "@/lib/sessionRouting";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom"

import { AppSidebar } from "@/components/layout/AppSidebar"
import { EmployeeSession } from "@/components/layout/EmployeeSession"
import { ManagerDashboard} from "@/pages/manager/managerDashboard.tsx";
import {Employees} from "@/pages/manager/employees.tsx";
import {ManagerSites} from "@/pages/manager/managerSites.tsx";
import {Schedules} from "@/pages/manager/schedules.tsx";
import {Payroll} from "@/pages/manager/payroll.tsx";
import {CreateEmployee} from "@/pages/manager/createEmployee.tsx";
import {CreateSitePage} from "@/pages/manager/createSite.tsx";
import {CreateSchedule} from "@/pages/manager/createSchedule.tsx";
import {EditSchedule} from "@/pages/manager/editSchedule.tsx";
import {EmployeeDetails} from "@/pages/manager/employeeDetails.tsx";
import {ManagerAttendance} from "@/pages/manager/managerAttendance.tsx";
import {SiteDetails} from "@/pages/manager/siteDetails.tsx";
import {MyWork} from "@/pages/cleaner/myWork.tsx";
import { CleanerDashboard } from "@/pages/cleaner/cleanerDashboard.tsx";
import {CleanerSites} from "@/pages/cleaner/sites.tsx";
import {CleanerSiteDetails} from "@/pages/cleaner/siteDetails.tsx";
import {MySchedule} from "@/pages/cleaner/schedule.tsx";
import {Profile} from "@/pages/Profile.tsx";
import { Opportunities } from "@/pages/cleaner/opportunities.tsx";
import { SiteNotes } from "@/pages/siteNotes";

function AppPages({ user }: { user: SessionUser }) {
    const location = useLocation();
    if (!canVisitRolePath(user.role, location.pathname)) return <Navigate to={homeForRole(user.role)} replace />;
    return (
        <>
            <div className="app-shell">
                <AppSidebar user={user} />

                <div className="app-content bg-slate-50">
                    <Routes>
                        <Route path="/manager/profile" element={<Profile role="MANAGER" />} />
                        <Route path="/cleaner/my-work" element={<MyWork />} />
                        <Route path="/cleaner/my-sites" element={<CleanerSites />} />
                        <Route path="/cleaner/my-sites/:siteId" element={<CleanerSiteDetails />} />
                        <Route path="/cleaner/my-sites/:siteId/notes" element={<SiteNotes kind="note" role={user.role} />} />
                        <Route path="/cleaner/my-sites/:siteId/issues" element={<SiteNotes kind="issue" role={user.role} />} />
                        <Route path="/manager/sites/:siteId/notes" element={<SiteNotes kind="note" role={user.role} />} />
                        <Route path="/manager/sites/:siteId/issues" element={<SiteNotes kind="issue" role={user.role} />} />
                        <Route
                            path="/manager/dashboard"
                            element={<ManagerDashboard />}
                        />

                        <Route
                            path="/manager/employees"
                            element={<Employees />}
                        />

                        <Route
                            path="/manager/employees/create"
                            element={<CreateEmployee/>}
                        />

                        <Route
                            path="/manager/employees/:cleanerId/attendance"
                            element={<ManagerAttendance />}
                        />
                        <Route
                            path="/manager/employees/:cleanerId"
                            element={<EmployeeDetails />}
                        />

                        <Route
                            path="/manager/sites"
                            element={<ManagerSites />}
                        />

                        <Route
                            path="/manager/sites/create"
                            element={<CreateSitePage />}
                        />

                        <Route
                            path="/manager/sites/:siteId/attendance"
                            element={<ManagerAttendance />}
                        />
                        <Route
                            path="/manager/sites/:siteId"
                            element={<SiteDetails />}
                        />

                        <Route
                            path="/manager/schedules"
                            element={<Schedules />}
                        />

                        <Route
                            path="/manager/schedules/create"
                            element={<CreateSchedule />}
                        />

                        <Route
                            path="/manager/schedules/:scheduleId/edit"
                            element={<EditSchedule />}
                        />

                        <Route
                            path="/manager/payroll"
                            element={<Payroll />}
                        />

                        <Route
                            path="/cleaner/dashboard"
                            element={<CleanerDashboard />}
                        />

                        <Route
                            path="/cleaner/schedule"
                            element={<MySchedule />}
                        />

                        <Route
                            path="/cleaner/opportunities"
                            element={<Opportunities />}
                        />

                        <Route
                            path="/cleaner/profile"
                            element={<Profile role="CLEANER" />}
                        />
                    <Route path="*" element={<Navigate to={homeForRole(user.role)} replace />} /></Routes>
                </div>

            </div>
        </>
    )
}

function App() {
    return <BrowserRouter><EmployeeSession>{(user) => <AppPages key={user.id} user={user} />}</EmployeeSession></BrowserRouter>;
}
export default App
