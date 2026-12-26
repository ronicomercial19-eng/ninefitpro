import { useEffect, useState } from "react";
import { requiredRouteRoles } from "@/lib/routeRoles";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

interface PrivateRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

export const PrivateRoute: React.FC<PrivateRouteProps> = ({
  children,
  allowedRoles,
}) => {
  const {
    user,
    loading,
    profile,
    userRole,
    roleStatus,
    retryIdentity,
    logout,
  } = useAuth();
  const location = useLocation();
  const requiredRoles = requiredRouteRoles(location.pathname, allowedRoles);
  const [profileTimedOut, setProfileTimedOut] = useState(false);

  useEffect(() => {
    if (loading || !user || profile) {
      setProfileTimedOut(false);
      return;
    }
    const timeout = window.setTimeout(() => setProfileTimedOut(true), 10_000);
    return () => window.clearTimeout(timeout);
  }, [loading, user, profile]);

  if (
    roleStatus !== "error" &&
    (loading ||
      roleStatus === "loading" ||
      (user && !profile && !profileTimedOut))
  ) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-6" role="status">
        <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-card p-8 text-center">
          <p className="mb-5 text-xs font-bold tracking-[0.22em] text-primary">NINE CORE</p>
          <div className="animate-spin rounded-full h-9 w-9 border-2 border-white/10 border-t-[hsl(var(--primary))] mx-auto mb-5" aria-hidden="true" />
          <p className="text-sm text-white/75">
            {loading ? "Carregando…" : "Carregando perfil…"}
          </p>
        </div>
      </div>
    );
  }

  if (!user && roleStatus !== "error") return <Navigate to="/login" replace />;

  if (!profile || roleStatus === "error") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-6">
        <div className="max-w-sm text-center space-y-4">
          <h1 className="text-white text-xl font-semibold">
            Não foi possível carregar seu perfil
          </h1>
          <p className="text-slate-300 text-sm">
            Sua sessão existe, mas o perfil não respondeu. Tente novamente ou
            saia com segurança.
          </p>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() =>
                user ? void retryIdentity() : window.location.reload()
              }
              className="px-4 py-2 rounded bg-orange-500 text-black font-semibold"
            >
              Tentar novamente
            </button>
            <button
              onClick={() => void logout()}
              className="px-4 py-2 rounded border border-slate-600 text-white"
            >
              Sair
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (user?.is_anonymous || profile.is_active === false) return <Navigate to='/login' replace />;

  if (requiredRoles && (!userRole || !requiredRoles.includes(userRole))) {
    return (
      <Navigate
        to={
          ["professor", "trainer", "admin", "super_admin"].includes(
            userRole || "",
          )
            ? "/app"
            : "/9fit/os"
        }
        replace
      />
    );
  }

  return <>{children}</>;
};
