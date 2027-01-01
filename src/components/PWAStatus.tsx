import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

const PWAStatus = () => {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisterError(error) {
      setRegistrationError(error instanceof Error ? error.message : String(error));
    },
  });

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const message = registrationError
    ? `Offline support could not start: ${registrationError}`
    : needRefresh
      ? "A Colony Ledger update is ready to install."
      : isOffline
        ? "You are offline. Cached app files are available; live data needs internet."
        : offlineReady
          ? "Colony Ledger is ready to open offline with cached app files."
          : null;

  if (!message) return null;

  const dismiss = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
    setRegistrationError(null);
  };

  const installUpdate = () => {
    void updateServiceWorker(true).catch((error: unknown) => {
      setRegistrationError(
        error instanceof Error ? error.message : String(error),
      );
    });
  };

  return (
    <div
      className="fixed inset-x-4 bottom-4 z-[100] mx-auto flex max-w-lg items-start gap-3 rounded-xl border border-border bg-background p-4 text-sm text-foreground shadow-lg"
      role="status"
      aria-live="polite"
    >
      <p className="flex-1">{message}</p>
      {needRefresh && (
        <button
          type="button"
          className="font-medium text-primary underline-offset-4 hover:underline"
          onClick={installUpdate}
        >
          Update
        </button>
      )}
      <button
        type="button"
        className="font-medium text-muted-foreground underline-offset-4 hover:underline"
        onClick={dismiss}
        aria-label="Dismiss notification"
      >
        Dismiss
      </button>
    </div>
  );
};

export default PWAStatus;
