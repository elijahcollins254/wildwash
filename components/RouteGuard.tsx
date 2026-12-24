"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { RootState } from "../redux/store";
import { hasUserRole } from "@/lib/userRoles";

type RouteGuardProps = {
  children: React.ReactNode;
  requireAdmin?: boolean;
  requireRider?: boolean;
  requirePartner?: boolean;
  requireStaff?: boolean;
};

export default function RouteGuard({ children, requireAdmin = false, requireRider = false, requirePartner = false, requireStaff = false }: RouteGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const isLoading = useSelector((state: RootState) => state.auth.isLoading);
  const user = useSelector((state: RootState) => state.auth.user);
  const userRole = user?.role;
  const userRoles = user?.roles;
  const isSuperuser = user?.is_superuser;
  const isStaff = user?.is_staff === true;
  const isAdmin = hasUserRole(userRole, userRoles, 'admin') || isSuperuser === true;
  const [showError, setShowError] = useState(false);

  useEffect(() => {
    // Debug log
    console.log('RouteGuard State:', {
      isAuthenticated,
      isLoading,
      userRole,
      isSuperuser,
      requireAdmin,
      requireRider,
      requirePartner,
      requireStaff,
      isStaff,
      pathname
    });

    // Don't redirect while still loading auth state
    if (isLoading) {
      console.log('Still loading auth state, waiting...');
      return;
    }

    if (!isAuthenticated) {
      console.log('Not authenticated, redirecting...');
      // Redirect to login page
      if (requireRider) {
        router.push(`/rider-login?redirect=${pathname}`);
      } else {
        router.push('/login');
      }
      return;
    }

    // Check if user has the required role
    const staffRoles = ['staff', 'washer', 'folder', 'fumigator', 'rider'];
    const hasRequiredRole = 
      (requireAdmin && isAdmin) ||
      (requireRider && (hasUserRole(userRole, userRoles, 'rider') || isAdmin)) ||
      (requirePartner && (hasUserRole(userRole, userRoles, 'washer') || user?.staff_type === 'washer')) ||
      (requireStaff && (isAdmin || isStaff || staffRoles.some(role => hasUserRole(userRole, userRoles, role))));
    console.log('Role check:', { requireAdmin, requireRider, requirePartner, requireStaff, userRole, hasRequiredRole });

    if (requireAdmin || requireRider || requirePartner || requireStaff) {
      if (!hasRequiredRole) {
        console.log('Insufficient permissions, showing error...');
        setShowError(true);
        // Auto-redirect after showing error message
        const timer = setTimeout(() => {
          if (requireRider) {
            router.push('/rider-login');
          } else {
            router.push('/login');
          }
        }, 3000);
        return () => clearTimeout(timer);
      }
    }
  }, [isAuthenticated, isLoading, userRole, userRoles, user?.staff_type, isStaff, isSuperuser, isAdmin, requireAdmin, requireRider, requirePartner, requireStaff, router, pathname]);

  if (isLoading) {
    return null; // Return null while loading to avoid showing login page temporarily
  }

  if (!isAuthenticated) {
    return null;
  }

  if (
    (requireAdmin && !isAdmin) ||
    (requireRider && !hasUserRole(userRole, userRoles, 'rider') && !isAdmin) ||
    (requirePartner && !hasUserRole(userRole, userRoles, 'washer') && user?.staff_type !== 'washer') ||
    (requireStaff && !isAdmin && !isStaff && !['staff', 'washer', 'folder', 'fumigator', 'rider'].some(role => hasUserRole(userRole, userRoles, role)))
  ) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-white via-[#f8fafc] to-[#eef2ff] dark:from-[#071025] dark:via-[#041022] dark:to-[#011018]">
        <div className="max-w-md w-full p-8 bg-white dark:bg-slate-800 rounded-2xl shadow-lg">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-red-600 dark:text-red-500 mb-4">Access Denied</h2>
            <p className="text-slate-600 dark:text-slate-400 mb-4">
              {requireAdmin 
                ? "Sorry, this page is only accessible to administrators."
                : requireRider 
                ? "Sorry, this page is only accessible to riders and administrators."
                : requirePartner
                ? "Sorry, this page is only accessible to laundry partners."
                : "Sorry, this page is only accessible to staff members."}
              You will be redirected to the home page shortly.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}