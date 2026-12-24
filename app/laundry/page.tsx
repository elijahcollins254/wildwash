"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import LaundryOrdersPage from "./LaundryOrdersPage";
import { hasUserRole, isLaundryPartnerRole } from "@/lib/userRoles";
import type { RootState } from "@/redux/store";

export default function LaundryPage() {
  const router = useRouter();
  const isLoading = useSelector((state: RootState) => state.auth.isLoading);
  const user = useSelector((state: RootState) => state.auth.user);
  const isAdmin = hasUserRole(user?.role, user?.roles, "admin") || user?.is_superuser === true;
  const isRider = hasUserRole(user?.role, user?.roles, "rider");
  const isPartner = isLaundryPartnerRole(user?.role, user?.roles, user?.staff_type);

  useEffect(() => {
    if (isLoading || !user || isAdmin) return;
    if (isRider) {
      router.replace("/laundry/rider");
    } else if (isPartner) {
      router.replace("/laundry/partner");
    }
  }, [isAdmin, isLoading, isPartner, isRider, router, user]);

  if (!isLoading && user && !isAdmin && (isRider || isPartner)) return null;
  return <LaundryOrdersPage view="manager" />;
}
