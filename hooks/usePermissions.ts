import { useCallback, useMemo } from 'react';
import { useAuthStore } from '../store/authStore';

/**
 * Centralized permission hook backed by atomic Zustand selectors.
 * Replaces duplicated `hasPermission` helpers across tabs and screens.
 */
export function usePermissions() {
  const isOwner = useAuthStore(
    (s) => Boolean(s.user?.isOwner || (s.user as any)?.IsOwner)
  );
  const permissions = useAuthStore((s) => s.permissions);

  const permissionSet = useMemo(() => new Set(permissions), [permissions]);

  const hasPermission = useCallback(
    (action: string, resource: string) => {
      if (isOwner) return true;
      return permissionSet.has(`Permissions.${resource}.${action}`);
    },
    [isOwner, permissionSet]
  );

  const hasAnyPermission = useCallback(
    (required: string[]) => {
      if (isOwner) return true;
      return required.some((perm) => permissionSet.has(perm));
    },
    [isOwner, permissionSet]
  );

  return {
    isOwner,
    permissions,
    hasPermission,
    hasAnyPermission,
  };
}
