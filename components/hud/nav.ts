import {
  Activity, BookOpen, Calendar, Gauge, MapPin, Network, PenLine, Search, Settings, Sparkles, Trophy, Users,
} from "lucide-react";

export const NAV = [
  { href: "/", label: "Dashboard", icon: Gauge, code: "01" },
  { href: "/write", label: "Write", icon: PenLine, code: "02" },
  { href: "/timeline", label: "Timeline", icon: BookOpen, code: "03" },
  { href: "/calendar", label: "Calendar", icon: Calendar, code: "04" },
  { href: "/search", label: "Search", icon: Search, code: "05" },
  { href: "/people", label: "People", icon: Users, code: "06" },
  { href: "/places", label: "Places", icon: MapPin, code: "07" },
  { href: "/metrics", label: "Metrics", icon: Activity, code: "08" },
  { href: "/insights", label: "Insights", icon: Sparkles, code: "09" },
  { href: "/graph", label: "Graph", icon: Network, code: "10" },
  { href: "/review", label: "Year review", icon: Trophy, code: "11" },
  { href: "/settings", label: "Settings", icon: Settings, code: "12" },
];
