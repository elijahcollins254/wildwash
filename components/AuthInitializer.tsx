"use client";

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useDispatch } from 'react-redux';
import { setAuth, finishInitialLoad, logout } from '@/redux/features/authSlice';
import { flushPendingCartAddEvents } from '@/lib/cartActivity';

/**
 * Unified AuthInitializer using NextAuth as the single source of truth
 * 
 * This component:
 * 1. Syncs NextAuth session to Redux state on load
 * 2. Listens for session changes (login/logout) from ANY tab
 * 3. Automatically handles both Google OAuth and phone/password logins
 * 
 * Benefits over old system:
 * - Single source of truth (NextAuth session)
 * - Automatic cross-tab sync
 * - No more manual localStorage validation
 * - Faster session restoration (NextAuth does it server-side)
 * - Works for all authentication methods uniformly
 */
export default function AuthInitializer() {
  const { data: session, status } = useSession();
  const dispatch = useDispatch();

  useEffect(() => {
    console.log('[AuthInitializer] Session status:', status, 'Has session:', !!session?.user);

    if (status === 'loading') {
      // NextAuth is still checking for an existing session
      // This happens on app load
      console.log('[AuthInitializer] NextAuth is loading session data...');
      return;
    }

    if (status === 'authenticated' && session?.user) {
      // Session is valid, sync it to Redux
      const user = session.user as any;
      console.log('[AuthInitializer] Session authenticated, syncing to Redux, userId:', user.id);
      
      const userData = {
        id: user.id,
        email: user.email,
        username: user.name,
        phone: user.phone,
        role: user.role,
        roles: user.roles,
        is_staff: user.is_staff,
        is_superuser: user.is_superuser,
        staff_type: user.staff_type,
      };

      dispatch(setAuth({
        user: userData,
        token: user.token,
      }));
      if (user.id !== undefined) void flushPendingCartAddEvents(user.id);
    } else if (status === 'unauthenticated') {
      // No session, make sure Redux is logged out too
      console.log('[AuthInitializer] No active session, clearing Redux auth');
      dispatch(logout());
    }

    // Mark initial load as complete
    dispatch(finishInitialLoad());
  }, [status, session, dispatch]);

  // NextAuth handles all the session management for us:
  // - It persists the JWT in HttpOnly cookies (if configured)
  // - It validates sessions server-side on app load
  // - It handles cross-tab sync via its sessionCallback
  // - It automatically refreshes tokens (if maxAge or updateAge is set)
  //
  // We just mirror that state to Redux for components that don't use useSession()

  return null;
}