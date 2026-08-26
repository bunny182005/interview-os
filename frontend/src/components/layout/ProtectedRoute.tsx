import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { OnboardingTour } from "@/components/onboarding/OnboardingTour";

export function ProtectedRoute() {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return (
    <>
      <OnboardingTour />
      <Outlet />
    </>
  );
}
