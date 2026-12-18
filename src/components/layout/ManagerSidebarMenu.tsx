import { AppNavigationMenu } from "./AppNavigationMenu"
import { SignOutButton } from "./SignOutButton"

import {
    LayoutDashboard,
    Users,
    Building2,
    CalendarDays,
    FileText,
    User,
} from "lucide-react"


const items = [
    {
        title: "Dashboard",
        url: "/manager/dashboard",
        icon: LayoutDashboard,
    },
    {
        title: "Employees",
        url: "/manager/employees",
        icon: Users,
    },
    {
        title: "Sites",
        url: "/manager/sites",
        icon: Building2,
    },
    {
        title: "Schedules",
        url: "/manager/schedules",
        icon: CalendarDays,
    },
    {
        title: "Payroll",
        url: "/manager/payroll",
        icon: FileText,
    },
    {
        title: "Profile",
        url: "/manager/profile",
        icon: User,
    },
]


export function ManagerSidebarMenu() {
    return <AppNavigationMenu items={items} trailingAction={<SignOutButton />} />
}
