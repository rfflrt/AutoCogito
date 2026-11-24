import {
  Activity, BookOpen, Calendar, FolderOpen, Gauge, MapPin, Network, PenLine, Search, Settings, Sparkles, Trophy, Users,
} from "lucide-react";

export const NAV = [
  { href: "/", label: "Dashboard", icon: Gauge, code: "01", key: "d" },
  { href: "/write", label: "Write", icon: PenLine, code: "02", key: "w" },
  { href: "/timeline", label: "Timeline", icon: BookOpen, code: "03", key: "t" },
  { href: "/calendar", label: "Calendar", icon: Calendar, code: "04", key: "c" },
  { href: "/collections", label: "Collections", icon: FolderOpen, code: "05", key: "o" },
  { href: "/search", label: "Search", icon: Search, code: "06", key: "s" },
  { href: "/people", label: "People", icon: Users, code: "07", key: "p" },
  { href: "/places", label: "Places", icon: MapPin, code: "08", key: "l" },
  { href: "/metrics", label: "Metrics", icon: Activity, code: "09", key: "m" },
  { href: "/insights", label: "Insights", icon: Sparkles, code: "10", key: "i" },
  { href: "/graph", label: "Graph", icon: Network, code: "11", key: "g" },
  { href: "/review", label: "Year review", icon: Trophy, code: "12", key: "y" },
  { href: "/settings", label: "Settings", icon: Settings, code: "13", key: "," },
];
