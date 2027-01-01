'use client';

import React from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import type { RootState } from '@/redux/store';
import { getStaffDashboardPath } from '@/lib/staffRoutes';
import { hasUserRole } from '@/lib/userRoles';
import { Handshake } from 'lucide-react';

export default function Footer() {
  const user = useSelector((state: RootState) => state.auth.user);
  const staffDashboardPath = getStaffDashboardPath(user?.role, user?.staff_type, user?.roles);
  const isStaff = user?.is_staff === true
    || user?.is_superuser === true
    || ['admin', 'staff', 'washer', 'folder', 'fumigator', 'rider'].some((role) =>
      hasUserRole(user?.role, user?.roles, role)
    );

  return (
    <footer className="bg-white dark:bg-[#071025] border-t border-slate-200 dark:border-slate-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row items-center">
          <div className="flex-1 hidden md:flex items-center gap-4">
            <Link href="/rider" className="text-sm text-slate-600 dark:text-slate-400 hover:underline">
              Rider
            </Link>
            <Link href={staffDashboardPath || "/login"} className="text-sm text-slate-600 dark:text-slate-400 hover:underline">
              Staff
            </Link>
            <Link href="/admin" className="text-sm text-slate-600 dark:text-slate-400 hover:underline">
              Admin
            </Link>
          </div>
          <div className="flex flex-shrink-0 flex-col items-center gap-2 text-sm text-slate-500 dark:text-slate-400 mb-4 md:mb-0">
            <span>© {new Date().getFullYear()} Wild Wash. All rights reserved.</span>
            <Link
              href="/partner"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              <Handshake size={18} aria-hidden="true" />
              Become A Partner
            </Link>
            <div className="flex flex-wrap justify-center gap-4">
              <Link href="/about" className="hover:underline">About</Link>
              <Link href="/contact" className="hover:underline">Contact</Link>
              {isStaff && <Link href="/employee-handbook" className="hover:underline">Employee Handbook</Link>}
              <Link href="/terms-of-service" className="hover:underline">Terms of Service</Link>
              <Link href="/privacy" className="hover:underline">Privacy</Link>
              <Link href="/delete-account" className="hover:underline">Request data or account deletion</Link>
            </div>
            <span>
              Engineered by{' '}
              <a href="https://cache.co.ke" target="_blank" rel="noopener noreferrer" className="hover:underline">
                Cache Industries
              </a>
            </span>
          </div>
          <div className="flex-1 hidden md:block"></div>
        </div>
      </div>
    </footer>
  );
}
