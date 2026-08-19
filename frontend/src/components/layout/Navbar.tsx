import { Link, useNavigate } from "react-router-dom";
import { Brain, LogOut } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { Button } from "@/components/ui/Button";

export function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 border-b border-base-700/60 bg-base-950/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link to={user ? "/dashboard" : "/"} className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500/15 text-accent-400">
            <Brain className="h-4.5 w-4.5" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">InterviewOS</span>
        </Link>

        {user ? (
          <div className="flex items-center gap-4">
            <Link to="/dashboard" className="text-sm text-slate-300 hover:text-white transition-colors">
              Dashboard
            </Link>
            <Link to="/resume" className="text-sm text-slate-300 hover:text-white transition-colors">
              Resume
            </Link>
            <span className="text-sm text-slate-500">{user.full_name}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                logout();
                navigate("/login");
              }}
            >
              <LogOut className="h-4 w-4" /> Log out
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm text-slate-300 hover:text-white transition-colors">
              Log in
            </Link>
            <Link to="/register">
              <Button size="sm">Get started</Button>
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
