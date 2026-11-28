import * as React from "react";

/**
 * Hook for checking whether the component has unmounted.
 * Useful for not setting state after unmount.
 */
export const useGetIsMounted = () => {
  const ref = React.useRef(false);
  React.useEffect(() => {
    ref.current = true;
    return () => {
      ref.current = false;
    };
  }, []);
  return React.useCallback(() => ref.current, []);
};
