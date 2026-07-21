import { useCallback, useEffect, useRef, useState } from "react";
import {
  checkAppUpdate,
  prepareAppUpdate,
  restartAppAfterUpdate,
  type AppUpdateMetadata
} from "@/lib/tauri/commands";

const APP_UPDATE_CHECK_DELAY_MS = 1_500;

export type AppUpdateStatus =
  | "idle"
  | "checking"
  | "available"
  | "preparing"
  | "ready"
  | "restarting"
  | "error";

export type UseAppUpdaterResult = {
  status: AppUpdateStatus;
  update: AppUpdateMetadata | null;
  errorMessage: string;
  restart: () => Promise<void>;
  retry: () => Promise<void>;
  dismissError: () => void;
};

export function useAppUpdater(): UseAppUpdaterResult {
  const [status, setStatus] = useState<AppUpdateStatus>("idle");
  const [update, setUpdate] = useState<AppUpdateMetadata | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const checkStartedRef = useRef(false);
  const mountedRef = useRef(true);

  const prepare = useCallback(async (availableUpdate: AppUpdateMetadata) => {
    if (!mountedRef.current) {
      return;
    }

    setUpdate(availableUpdate);
    setStatus("preparing");

    const result = await prepareAppUpdate();
    if (!mountedRef.current) {
      return;
    }

    if (result.ok) {
      setUpdate(result.data);
      setErrorMessage("");
      setStatus("ready");
      return;
    }

    console.warn("[app-updater] prepare failed", result.error);
    setErrorMessage(result.error.message);
    setStatus("error");
  }, []);

  const retry = useCallback(async () => {
    if (!mountedRef.current) {
      return;
    }

    setStatus("checking");
    const result = await checkAppUpdate();
    if (!mountedRef.current) {
      return;
    }

    if (!result.ok) {
      console.warn("[app-updater] check failed", result.error);
      setErrorMessage(result.error.message);
      setStatus("error");
      return;
    }

    if (!result.data) {
      setUpdate(null);
      setErrorMessage("");
      setStatus("idle");
      return;
    }

    setUpdate(result.data);
    setErrorMessage("");
    setStatus("available");
    await prepare(result.data);
  }, [prepare]);

  const restart = useCallback(async () => {
    if (!update || status === "restarting") {
      return;
    }

    setStatus("restarting");
    const result = await restartAppAfterUpdate();
    if (!mountedRef.current || result.ok) {
      return;
    }

    console.warn("[app-updater] restart failed", result.error);
    setErrorMessage(result.error.message);
    setStatus("ready");
  }, [status, update]);

  const dismissError = useCallback(() => {
    setErrorMessage("");
    setStatus((currentStatus) => (currentStatus === "error" ? "idle" : currentStatus));
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    if (checkStartedRef.current) {
      return () => {
        mountedRef.current = false;
      };
    }

    const timeoutId = window.setTimeout(() => {
      checkStartedRef.current = true;
      void retry();
    }, APP_UPDATE_CHECK_DELAY_MS);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(timeoutId);
    };
  }, [retry]);

  return {
    status,
    update,
    errorMessage,
    restart,
    retry,
    dismissError
  };
}
