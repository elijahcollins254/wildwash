'use client';

import { signIn, signOut, getSession } from 'next-auth/react';
import { AppDispatch } from '@/redux/store';
import { setAuth, logout } from '@/redux/features/authSlice';
import { getStaffDashboardPath } from '@/lib/staffRoutes';
import { hasUserRole } from '@/lib/userRoles';

/**
 * Unified authentication helper using NextAuth for all auth methods
 * This consolidates Google OAuth and phone/password login into a single flow
 * 
 * Benefits:
 * - Single session source (NextAuth)
 * - Automatic cross-tab sync
 * - Faster (no CSRF token fetches, no manual localStorage)
 * - Better session persistence
 */

export interface UnifiedAuthResult {
  success: boolean;
  error?: string;
  redirectUrl?: string;
}

/**
 * Login with phone/password using NextAuth Credentials Provider
 * Much faster than handleLogin because:
 * 1. No CSRF token fetching
 * 2. No manual Redux dispatch
 * 3. NextAuth handles session persistence
 * 4. Session available immediately via useSession()
 */
export const phonePasswordLogin = async (
  phone: string,
  password: string,
  dispatch: AppDispatch,
  loginType: 'user' | 'admin' | 'rider' = 'user'
): Promise<UnifiedAuthResult> => {
  try {
    console.log(`[UnifiedAuth] Logging in ${loginType} with phone`);
    
    const providerId = `credentials-${loginType}`;
    
    // Build credentials with the correct field name for each provider
    // 'credentials-user' expects 'phoneNumber', others expect 'phone'
    const credentials = loginType === 'user'
      ? { phoneNumber: phone, password }
      : { phone, password };
    
    // Use NextAuth's signIn - this is MUCH faster than handleLogin
    const result = await signIn(providerId, {
      ...credentials,
      redirect: false,
    });

    if (result?.error) {
      console.error(`[UnifiedAuth] ${loginType} login error:`, result.error);
      return {
        success: false,
        error: result.error,
      };
    }

    if (!result?.ok) {
      console.error(`[UnifiedAuth] ${loginType} login failed - unknown error`);
      return {
        success: false,
        error: 'Login failed',
      };
    }

    // Get the fresh session with user data
    const session = await getSession();
    if (!session?.user) {
      console.error(`[UnifiedAuth] No session found after login`);
      return {
        success: false,
        error: 'Session not established',
      };
    }

    const user = session.user as any;
    console.log(`[UnifiedAuth] ${loginType} login successful, userId:`, user.id);

    // Update Redux with user data from NextAuth session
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
      profile_complete: user.profile_complete,
    };

    dispatch(setAuth({
      user: userData,
      token: user.token,
    }));

    // Determine redirect based on user role
    const role = user.role;
    const staffDashboardPath = getStaffDashboardPath(role, user.staff_type, user.roles);
    let redirectUrl = '/';

    if (userData.is_superuser || hasUserRole(role, user.roles, 'admin')) {
      redirectUrl = '/admin';
    } else if (staffDashboardPath) {
      redirectUrl = staffDashboardPath;
    } else if (hasUserRole(role, user.roles, 'rider')) {
      redirectUrl = '/rider';
    } else if (userData.is_staff || role === 'staff') {
      console.error('[UnifiedAuth] Staff account has no supported staff_type');
      redirectUrl = '/profile';
    }

    return {
      success: true,
      redirectUrl,
    };
  } catch (error: any) {
    console.error('[UnifiedAuth] Unexpected error:', error);
    return {
      success: false,
      error: error?.message || 'An error occurred during login',
    };
  }
};

/**
 * Start Google OAuth with a browser redirect. OAuth providers cannot complete
 * the consent flow through the fetch-based redirect:false path.
 */
export const googleLogin = async (callbackUrl = '/login'): Promise<void> => {
  console.log('[UnifiedAuth] Redirecting to Google login');
  await signIn('google', { callbackUrl });
};

/**
 * Unified logout - works for all auth methods
 */
export const unifiedLogout = async (dispatch: AppDispatch): Promise<void> => {
  try {
    console.log('[UnifiedAuth] Logging out');
    dispatch(logout());
    await signOut({ redirect: false });
    console.log('[UnifiedAuth] Logout successful');
  } catch (error: any) {
    console.error('[UnifiedAuth] Logout error:', error);
  }
};

/**
 * Sync NextAuth session to Redux state
 * Call this on app init and on session changes
 * This ensures Redux always reflects the current NextAuth session
 */
export const syncSessionToRedux = async (dispatch: AppDispatch): Promise<boolean> => {
  try {
    const session = await getSession();
    
    if (!session?.user) {
      console.log('[UnifiedAuth] No session found, clearing Redux auth');
      dispatch(logout());
      return false;
    }

    const user = session.user as any;
    console.log('[UnifiedAuth] Syncing session to Redux, userId:', user.id);
    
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
      profile_complete: user.profile_complete,
    };

    dispatch(setAuth({
      user: userData,
      token: user.token,
    }));

    return true;
  } catch (error: any) {
    console.error('[UnifiedAuth] Sync error:', error);
    return false;
  }
};
